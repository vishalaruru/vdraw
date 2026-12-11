import { ExtractedDiagram, ThemePreset } from '../types/diagram';
import { synthesizeDrawioXml } from './diagramSynthesizer';
import { parseDrawioXmlToDiagram } from './diagramXmlParser';
import { beautifyDiagramXml } from './diagramBeautifier';
import { beautifyIconsInXml } from './iconBeautifier';
import {
  autoNumberFlowSteps,
  clearFlowStepLabels,
  attachStepBadgeToEdge,
} from './flowStepLabels';
import { repairAndParseJson } from './jsonRepair';
import { resolveApiCredentials, buildGeminiUrlAndHeaders } from './apiKeyService';

/**
 * Clean HTML formatting, non-breaking spaces, and XML entities from label.
 */
function cleanLabel(raw: string): string {
  if (!raw) return '';
  return raw
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function escapeXml(str: string): string {
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

interface ParsedVertex {
  id: string;
  label: string;
  rawVal: string;
  style: string;
  x: number;
  y: number;
  width: number;
  height: number;
  isContainer: boolean;
}

interface ParsedEdge {
  id: string;
  source: string;
  target: string;
  label: string;
}

/**
 * Parse all mxCell vertices and edges directly from the raw XML.
 */
function parseRawCells(xml: string): { vertices: ParsedVertex[]; edges: ParsedEdge[] } {
  const vertices: ParsedVertex[] = [];
  const edges: ParsedEdge[] = [];
  const cellRegex = /<mxCell\s+([^>]+)>(?:[\s\S]*?<mxGeometry\s+([^>]+)>[\s\S]*?<\/mxCell>|)/g;
  let m: RegExpExecArray | null;

  while ((m = cellRegex.exec(xml)) !== null) {
    const attrs = m[1];
    const idMatch = attrs.match(/id="([^"]+)"/);
    if (!idMatch) continue;
    const id = idMatch[1];
    if (id === '0' || id === '1') continue;

    const valMatch = attrs.match(/value="([^"]*)"/);
    const rawVal = valMatch ? valMatch[1] : '';
    const label = cleanLabel(rawVal);
    const styleMatch = attrs.match(/style="([^"]*)"/);
    const style = styleMatch ? styleMatch[1] : '';

    if (attrs.includes('vertex="1"')) {
      const isContainer =
        style.includes('swimlane') ||
        style.includes('verticalAlign=top') ||
        label.includes('EU Central') ||
        label.includes('BACKEND SERVICES');

      let x = 100, y = 100, width = 140, height = 70;
      if (m[2]) {
        const geoAttrs = m[2];
        const xm = geoAttrs.match(/x="([^"]+)"/);
        const ym = geoAttrs.match(/y="([^"]+)"/);
        const wm = geoAttrs.match(/width="([^"]+)"/);
        const hm = geoAttrs.match(/height="([^"]+)"/);
        if (xm) x = parseFloat(xm[1]);
        if (ym) y = parseFloat(ym[1]);
        if (wm) width = parseFloat(wm[1]);
        if (hm) height = parseFloat(hm[1]);
      }
      vertices.push({ id, label, rawVal, style, x, y, width, height, isContainer });
    } else if (attrs.includes('edge="1"')) {
      const srcMatch = attrs.match(/source="([^"]+)"/);
      const tgtMatch = attrs.match(/target="([^"]+)"/);
      if (srcMatch && tgtMatch) {
        edges.push({ id, source: srcMatch[1], target: tgtMatch[1], label });
      }
    }
  }
  return { vertices, edges };
}

/**
 * Fuzzy find a node matching user query with zero disruption.
 */
function findNode(vertices: ParsedVertex[], search: string): ParsedVertex | undefined {
  if (!search) return undefined;
  const rawClean = search.toLowerCase().replace(/['"“”‘’]/g, '').trim();
  const searchClean = rawClean
    .replace(/\.{2,}|…/g, ' ')
    .replace(/[^\w\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!searchClean) return undefined;

  // 1. Exact match on raw label or clean label
  const exact = vertices.find(
    (v) => v.label.toLowerCase() === searchClean || v.rawVal.toLowerCase() === rawClean
  );
  if (exact) return exact;

  // 2. Substring match
  const sub = vertices.find(
    (v) => v.label.toLowerCase().includes(searchClean) || searchClean.includes(v.label.toLowerCase())
  );
  if (sub) return sub;

  // 3. Token match
  const searchTokens = searchClean.split(/\s+/).filter((t) => t.length > 1);
  if (searchTokens.length > 0) {
    let bestNode: ParsedVertex | undefined;
    let maxMatchCount = 0;

    for (const v of vertices) {
      const vTokens = new Set(
        v.label.toLowerCase().replace(/[^\w\s]/g, ' ').split(/\s+/).filter(Boolean)
      );
      let matches = 0;
      for (const st of searchTokens) {
        if (vTokens.has(st) || Array.from(vTokens).some((vt) => vt.startsWith(st) || st.startsWith(vt))) {
          matches++;
        }
      }
      if (matches === searchTokens.length && matches > maxMatchCount) {
        bestNode = v;
        maxMatchCount = matches;
      }
    }
    if (bestNode) return bestNode;

    for (const v of vertices) {
      const vTokens = new Set(
        v.label.toLowerCase().replace(/[^\w\s]/g, ' ').split(/\s+/).filter(Boolean)
      );
      for (const st of searchTokens) {
        if (st.length >= 3 && (vTokens.has(st) || Array.from(vTokens).some((vt) => vt.startsWith(st)))) {
          return v;
        }
      }
    }
  }

  return undefined;
}

interface SurgicalEditResult {
  handled: boolean;
  xml: string;
  explanation: string;
}

/**
 * SURGICAL IN-PLACE XML MODIFIER:
 * Directly updates only the targeted <mxCell> elements inside the raw XML string.
 * Preserves 100% of all other node positions, dimensions, styles, containers, colors, and connected edges.
 */
function applySurgicalXmlEdit(currentXml: string, instruction: string): SurgicalEditResult {
  const instr = instruction.trim();
  const { vertices, edges } = parseRawCells(currentXml);

  // 1. INTENT: RENAME (e.g. "Rename Pre MEL Parser to Ingest Parser", "Change name of X to Y", "Relabel X as Y")
  const renameMatch = /(?:rename|relabel|change(?:\s+the)?\s+name\s+of|change|update\s+label\s+of)\s+(?:node\s+|the\s+node\s+)?['"]?(.+?)['"]?\s+(?:to|as|into)\s+['"]?(.+?)['"]?$/i.exec(instr);
  if (renameMatch) {
    const targetName = renameMatch[1].trim();
    const newName = renameMatch[2].trim();
    const node = findNode(vertices, targetName);

    if (node) {
      const oldName = node.label;
      const tagRegex = new RegExp(`(<mxCell\\s+[^>]*id="${node.id}"[^>]*)value="[^"]*"([^>]*>)`);
      const updatedXml = currentXml.replace(tagRegex, `$1value="${escapeXml(newName)}"$2`);
      return {
        handled: true,
        xml: updatedXml,
        explanation: `Renamed '${oldName}' to '${newName}' (preserved coordinates & styling).`,
      };
    }
  }

  // 2. INTENT: REMOVE / DELETE (e.g. "Remove legacy parser", "Delete Redis", "Cut X")
  const removeMatch = /(?:remove|delete|drop|cut)\s+(?:node\s+|the\s+node\s+)?['"]?(.+?)['"]?$/i.exec(instr);
  if (removeMatch) {
    const targetName = removeMatch[1].trim();
    const node = findNode(vertices, targetName);

    if (node) {
      const pairedRegex = new RegExp(`\\s*<mxCell\\s+[^>]*id="${node.id}"[^>]*>[\\s\\S]*?<\\/mxCell>`, 'g');
      let updatedXml = currentXml.replace(pairedRegex, '');
      const singleRegex = new RegExp(`\\s*<mxCell\\s+[^>]*id="${node.id}"[^>]*\\/>`, 'g');
      updatedXml = updatedXml.replace(singleRegex, '');

      // Remove any edges touching this node
      const edgeSourceRegex = new RegExp(`\\s*<mxCell\\s+[^>]*source="${node.id}"[^>]*>(?:[\\s\\S]*?<\\/mxCell>)?`, 'g');
      const edgeTargetRegex = new RegExp(`\\s*<mxCell\\s+[^>]*target="${node.id}"[^>]*>(?:[\\s\\S]*?<\\/mxCell>)?`, 'g');
      updatedXml = updatedXml.replace(edgeSourceRegex, '').replace(edgeTargetRegex, '');

      return {
        handled: true,
        xml: updatedXml,
        explanation: `Removed '${node.label}' and its connected flows (kept remaining layout intact).`,
      };
    }
  }

  // 3. INTENT: REPLACE / SWAP (e.g. "Replace MySQL with PostgreSQL")
  const replaceMatch = /(?:replace|swap)\s+(?:node\s+|the\s+node\s+)?['"]?(.+?)['"]?\s+with\s+['"]?(.+?)['"]?$/i.exec(instr);
  if (replaceMatch) {
    const oldName = replaceMatch[1].trim();
    const newName = replaceMatch[2].trim();
    const node = findNode(vertices, oldName);

    if (node) {
      const tagRegex = new RegExp(`(<mxCell\\s+[^>]*id="${node.id}"[^>]*)value="[^"]*"([^>]*>)`);
      const updatedXml = currentXml.replace(tagRegex, `$1value="${escapeXml(newName)}"$2`);
      return {
        handled: true,
        xml: updatedXml,
        explanation: `Replaced '${node.label}' with '${newName}'.`,
      };
    }
  }

  // 4. INTENT: MOVE DIRECTIONAL (e.g. "Move DCMS down", "Move X up by 80px")
  const moveDirectionMatch = /(?:move|shift)\s+(?:node\s+|the\s+node\s+)?['"]?(.+?)['"]?\s+(up|down|left|right)(?:\s+by\s+(\d+)(?:px)?)?$/i.exec(instr);
  if (moveDirectionMatch) {
    const targetName = moveDirectionMatch[1].trim();
    const direction = moveDirectionMatch[2].toLowerCase();
    const amount = moveDirectionMatch[3] ? parseInt(moveDirectionMatch[3], 10) : 80;

    const node = findNode(vertices, targetName);
    if (node) {
      let newX = node.x;
      let newY = node.y;
      if (direction === 'up') newY = Math.max(20, node.y - amount);
      else if (direction === 'down') newY = node.y + amount;
      else if (direction === 'left') newX = Math.max(20, node.x - amount);
      else if (direction === 'right') newX = node.x + amount;

      const geoBlockRegex = new RegExp(`(<mxCell\\s+[^>]*id="${node.id}"[^>]*>[\\s\\S]*?<mxGeometry\\s+)[^>]+(>[\\s\\S]*?<\\/mxCell>)`);
      const updatedXml = currentXml.replace(geoBlockRegex, `$1x="${newX}" y="${newY}" width="${node.width}" height="${node.height}" as="geometry"$2`);
      return {
        handled: true,
        xml: updatedXml,
        explanation: `Moved '${node.label}' ${direction} by ${amount}px.`,
      };
    }
  }

  // 5. INTENT: MOVE RELATIVE (e.g. "Move Ingest below Producers", "Move X above Y", "Move X after Y")
  const moveRelativeMatch = /(?:move|shift|relocate)\s+(?:node\s+|the\s+node\s+)?['"]?(.+?)['"]?\s+(below|above|after|before|to\s+the\s+right\s+of|to\s+the\s+left\s+of)\s+['"]?(.+?)['"]?$/i.exec(instr);
  if (moveRelativeMatch) {
    const targetName = moveRelativeMatch[1].trim();
    const position = moveRelativeMatch[2].toLowerCase();
    const anchorName = moveRelativeMatch[3].trim();

    const node = findNode(vertices, targetName);
    const anchor = findNode(vertices, anchorName);

    if (node && anchor) {
      let newX = node.x;
      let newY = node.y;

      if (position.includes('below')) {
        newX = anchor.x;
        newY = anchor.y + anchor.height + 50;
      } else if (position.includes('above')) {
        newX = anchor.x;
        newY = Math.max(20, anchor.y - node.height - 50);
      } else if (position.includes('after') || position.includes('right')) {
        newX = anchor.x + anchor.width + 80;
        newY = anchor.y;
      } else if (position.includes('before') || position.includes('left')) {
        newX = Math.max(20, anchor.x - node.width - 80);
        newY = anchor.y;
      }

      const geoBlockRegex = new RegExp(`(<mxCell\\s+[^>]*id="${node.id}"[^>]*>[\\s\\S]*?<mxGeometry\\s+)[^>]+(>[\\s\\S]*?<\\/mxCell>)`);
      const updatedXml = currentXml.replace(geoBlockRegex, `$1x="${newX}" y="${newY}" width="${node.width}" height="${node.height}" as="geometry"$2`);
      return {
        handled: true,
        xml: updatedXml,
        explanation: `Moved '${node.label}' ${position} '${anchor.label}'.`,
      };
    }
  }

  // 6. INTENT: REVERSE ARROW (e.g. "Reverse arrow between Web and Credentials", "Flip arrow from A to B")
  const reverseMatch = /(?:reverse|flip|invert)\s+(?:arrow|edge|connection|direction)?\s*(?:between|from)?\s*['"]?(.+?)['"]?\s+(?:and|to)\s+['"]?(.+?)['"]?$/i.exec(instr);
  if (reverseMatch) {
    const name1 = reverseMatch[1].trim();
    const name2 = reverseMatch[2].trim();
    const node1 = findNode(vertices, name1);
    const node2 = findNode(vertices, name2);
    if (node1 && node2) {
      const edge = edges.find(
        (e) => (e.source === node1.id && e.target === node2.id) || (e.source === node2.id && e.target === node1.id)
      );
      if (edge) {
        const edgeTagRegex = new RegExp(`(<mxCell\\s+[^>]*id="${edge.id}"[^>]*source=")${edge.source}("[^>]*target=")${edge.target}("[^>]*>)`);
        const updatedXml = currentXml.replace(edgeTagRegex, `$1${edge.target}$2${edge.source}$3`);
        const newSourceNode = edge.source === node1.id ? node2 : node1;
        const newTargetNode = edge.source === node1.id ? node1 : node2;
        return {
          handled: true,
          xml: updatedXml,
          explanation: `Reversed arrow: now points from '${newSourceNode.label}' ➔ '${newTargetNode.label}'.`,
        };
      }
    }
  }

  // 7. INTENT: CONNECT (e.g. "Connect DCMS to Dots Stream", "Wire A to B via gRPC")
  const connectMatch = /(?:connect|wire|link)\s+(?:node\s+|the\s+node\s+)?['"]?(.+?)['"]?\s+to\s+['"]?(.+?)['"]?(?:\s+(?:via|with\s+label)\s+['"]?(.+?)['"]?)?$/i.exec(instr);
  if (connectMatch) {
    const sName = connectMatch[1].trim();
    const tName = connectMatch[2].trim();
    const edgeLabel = connectMatch[3]?.trim() || '';

    const sNode = findNode(vertices, sName);
    const tNode = findNode(vertices, tName);

    if (sNode && tNode) {
      const edgeId = `edge_${Date.now()}`;
      const labelAttr = edgeLabel ? `value="${escapeXml(edgeLabel)}"` : 'value=""';
      const newEdgeXml = `
        <mxCell id="${edgeId}" ${labelAttr} style="edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;jettySize=auto;html=1;" edge="1" parent="1" source="${sNode.id}" target="${tNode.id}">
          <mxGeometry relative="1" as="geometry" />
        </mxCell>`;

      const updatedXml = currentXml.replace('</root>', `${newEdgeXml}\n      </root>`);
      return {
        handled: true,
        xml: updatedXml,
        explanation: edgeLabel
          ? `Connected '${sNode.label}' ➔ '${tNode.label}' via "${edgeLabel}".`
          : `Connected '${sNode.label}' ➔ '${tNode.label}'.`,
      };
    }
  }

  // 8. INTENT: INSERT BETWEEN (e.g. "Add Catalog between Ingest and CMS")
  const betweenMatch = /(?:add|insert|create)\s+(?:a\s+|an\s+|node\s+)?['"]?(.+?)['"]?\s+between\s+['"]?(.+?)['"]?\s+and\s+['"]?(.+?)['"]?$/i.exec(instr);
  if (betweenMatch) {
    const newNodeName = betweenMatch[1].trim().replace(/^['"]|['"]$/g, '');
    const sourceName = betweenMatch[2].trim();
    const targetName = betweenMatch[3].trim();

    const sNode = findNode(vertices, sourceName);
    const tNode = findNode(vertices, targetName);

    if (sNode && tNode) {
      const newNodeId = `node_${Date.now()}`;
      const midX = Math.round((sNode.x + tNode.x) / 2);
      const midY = Math.round((sNode.y + tNode.y) / 2);
      const styleToUse = sNode.style || 'rounded=1;whiteSpace=wrap;html=1;fillColor=#DAE8FC;strokeColor=#6C8EBF;fontColor=#000000;';

      const newCellXml = `
        <mxCell id="${newNodeId}" value="${escapeXml(newNodeName)}" style="${styleToUse}" vertex="1" parent="1">
          <mxGeometry x="${midX}" y="${midY}" width="${sNode.width}" height="${sNode.height}" as="geometry" />
        </mxCell>`;

      // Find direct edge if any
      const directEdge = edges.find(
        (e) => (e.source === sNode.id && e.target === tNode.id) || (e.source === tNode.id && e.target === sNode.id)
      );

      let cleanXml = currentXml;
      if (directEdge) {
        const edgeRegex = new RegExp(`\\s*<mxCell\\s+[^>]*id="${directEdge.id}"[^>]*>(?:[\\s\\S]*?<\\/mxCell>)?`, 'g');
        cleanXml = cleanXml.replace(edgeRegex, '');
      }

      const e1Id = `edge_${Date.now()}_1`;
      const e2Id = `edge_${Date.now()}_2`;
      const edgesXml = `
        <mxCell id="${e1Id}" value="" style="edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;jettySize=auto;html=1;" edge="1" parent="1" source="${sNode.id}" target="${newNodeId}">
          <mxGeometry relative="1" as="geometry" />
        </mxCell>
        <mxCell id="${e2Id}" value="" style="edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;jettySize=auto;html=1;" edge="1" parent="1" source="${newNodeId}" target="${tNode.id}">
          <mxGeometry relative="1" as="geometry" />
        </mxCell>`;

      const updatedXml = cleanXml.replace('</root>', `${newCellXml}${edgesXml}\n      </root>`);
      return {
        handled: true,
        xml: updatedXml,
        explanation: `Inserted '${newNodeName}' between '${sNode.label}' and '${tNode.label}'.`,
      };
    }
  }

  // 9. INTENT: ADD / INSERT (e.g. "Add Redis below Habit", "Insert Config next to MFL", "Add Web before Gateway")
  const addMatch = /(?:add|insert|create)\s+(?:a\s+|an\s+|node\s+)?['"]?(.+?)['"]?(?:\s+(below|above|after|before|to|in\s+front\s+of|next\s+to|under|right\s+of|left\s+of)\s+['"]?(.+?)['"]?)?$/i.exec(instr);
  if (addMatch) {
    const newNodeName = addMatch[1].trim().replace(/^['"]|['"]$/g, '');
    const position = addMatch[2]?.toLowerCase() || 'after';
    const rawAnchorName = addMatch[3]?.trim();

    const nonContainers = vertices.filter((v) => !v.isContainer);
    let anchor: ParsedVertex | undefined;
    if (rawAnchorName) {
      anchor = findNode(vertices, rawAnchorName);
    }
    if (!anchor && nonContainers.length > 0) {
      anchor = nonContainers[nonContainers.length - 1];
    }

    let ax = 500, ay = 300, aw = 140, ah = 70;
    if (anchor) {
      ax = anchor.x;
      ay = anchor.y;
      aw = anchor.width;
      ah = anchor.height;
    }

    let nx = ax + aw + 80;
    let ny = ay;

    if (position === 'below' || position === 'under') {
      nx = ax;
      ny = ay + ah + 60;
    } else if (position === 'above' || position === 'top of') {
      nx = ax;
      ny = Math.max(20, ay - 110);
    } else if (position === 'before' || position === 'in front of' || position === 'left of') {
      nx = Math.max(20, ax - 220);
      ny = ay;
    } else if (position === 'to') {
      if (ax >= 220) {
        nx = ax - 220;
        ny = ay;
      } else {
        nx = ax;
        ny = Math.max(20, ay - 110);
      }
    }

    const newId = `node_${Date.now()}`;
    const styleToUse = anchor?.style || 'rounded=1;whiteSpace=wrap;html=1;fillColor=#DAE8FC;strokeColor=#6C8EBF;fontColor=#000000;';

    const newCellXml = `
        <mxCell id="${newId}" value="${escapeXml(newNodeName)}" style="${styleToUse}" vertex="1" parent="1">
          <mxGeometry x="${nx}" y="${ny}" width="${aw}" height="${ah}" as="geometry" />
        </mxCell>`;

    let newEdgeXml = '';
    if (anchor) {
      const isPointingToAnchor =
        position === 'to' ||
        position === 'before' ||
        position === 'in front of' ||
        position === 'left of' ||
        position === 'above' ||
        position === 'top of';

      const sId = isPointingToAnchor ? newId : anchor.id;
      const tId = isPointingToAnchor ? anchor.id : newId;
      const edgeId = `edge_${Date.now()}`;

      newEdgeXml = `
        <mxCell id="${edgeId}" value="" style="edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;jettySize=auto;html=1;" edge="1" parent="1" source="${sId}" target="${tId}">
          <mxGeometry relative="1" as="geometry" />
        </mxCell>`;
    }

    const updatedXml = currentXml.replace('</root>', `${newCellXml}${newEdgeXml}\n      </root>`);
    return {
      handled: true,
      xml: updatedXml,
      explanation: anchor
        ? `Added '${newNodeName}' relative to '${anchor.label}' (kept all existing nodes & colors intact).`
        : `Added '${newNodeName}'.`,
    };
  }

  return {
    handled: false,
    xml: currentXml,
    explanation: '',
  };
}

export async function modifyDiagramWithCopilot(
  currentXml: string,
  userInstruction: string,
  theme: ThemePreset = 'modern-indigo',
  apiKey?: string
): Promise<{ diagram: ExtractedDiagram; xml: string; explanation: string }> {
  const trimmedInstr = userInstruction.trim();

  // 1. Check for layout shortcuts (Align, Distribute, Beautify)
  const alignMatch = /align\s+(left|center|right|top|middle|bottom)/i.exec(trimmedInstr);
  if (alignMatch) {
    const alignMode = `align-${alignMatch[1].toLowerCase()}` as any;
    const beautified = await beautifyDiagramXml(currentXml, { mode: alignMode });
    return {
      diagram: beautified.diagram,
      xml: beautified.xml,
      explanation: `Aligned all components to ${alignMatch[1].toLowerCase()}.`,
    };
  }

  const distributeMatch = /distribute\s+(horizontally|vertically)/i.exec(trimmedInstr);
  if (distributeMatch) {
    const distMode = `distribute-${distributeMatch[1].toLowerCase() === 'horizontally' ? 'horizontal' : 'vertical'}` as any;
    const beautified = await beautifyDiagramXml(currentXml, { mode: distMode });
    return {
      diagram: beautified.diagram,
      xml: beautified.xml,
      explanation: `Equidistantly distributed shapes ${distributeMatch[1].toLowerCase()}.`,
    };
  }

  if (/^(?:auto-?align|beautify|clean\s+layout)$/i.test(trimmedInstr)) {
    const beautified = await beautifyDiagramXml(currentXml, { mode: 'smart-beautify' });
    return {
      diagram: beautified.diagram,
      xml: beautified.xml,
      explanation: 'Optimized diagram alignment and eliminated node overlaps.',
    };
  }

  // 2. Check for Icon Beautifier intent
  if (/(?:icon\s*beautify|apply\s*(?:aws|cloud|infra)?\s*icons?|beautify\s*icons?|replace\s*(?:with\s*)?(?:official\s*)?icons?)/i.test(trimmedInstr)) {
    const iconResult = beautifyIconsInXml(currentXml);
    const updatedDiagram = parseDrawioXmlToDiagram(iconResult.xml);
    return {
      diagram: updatedDiagram,
      xml: iconResult.xml,
      explanation: iconResult.updatedCount > 0
        ? `Upgraded ${iconResult.updatedCount} component${iconResult.updatedCount > 1 ? 's' : ''} to official cloud & database stencil icons without altering arrows or layout.`
        : 'Scanned diagram: all components already match their official cloud shapes or no new infra nodes were detected.',
    };
  }

  // 2.5 Check for Data Flow Step Labels intent
  if (/^(?:auto-?number|number)\s+(?:the\s+)?(?:data\s+)?flow(?:\s+steps?)?$/i.test(trimmedInstr) || /^add\s+step\s+labels?$/i.test(trimmedInstr)) {
    const usePill = /\bpill/i.test(trimmedInstr);
    const res = autoNumberFlowSteps(currentXml, { styleKind: usePill ? 'pill' : 'circle', color: 'blue' });
    return {
      diagram: parseDrawioXmlToDiagram(res.xml),
      xml: res.xml,
      explanation: res.stepCount > 0
        ? `Auto-numbered ${res.stepCount} data flow step${res.stepCount > 1 ? 's' : ''} along diagram arrows.`
        : 'No connected arrows found to number.',
    };
  }

  if (/^(?:clear|remove|delete|hide)\s+(?:all\s+)?(?:flow\s+)?step\s+labels?$/i.test(trimmedInstr)) {
    const res = clearFlowStepLabels(currentXml);
    return {
      diagram: parseDrawioXmlToDiagram(res.xml),
      xml: res.xml,
      explanation: res.removedCount > 0
        ? `Removed ${res.removedCount} data flow step label${res.removedCount > 1 ? 's' : ''}.`
        : 'No flow step labels were found on the canvas.',
    };
  }

  const labelStepMatch = /(?:label|mark)\s+(?:flow\s+)?(?:from\s+)?['"]?(.+?)['"]?\s+to\s+['"]?(.+?)['"]?\s+(?:as\s+)?step\s+([0-9]+[a-z]?)(?:\s*[:\-•]?\s*\(?([^)]+)\)?)?$/i.exec(trimmedInstr);
  if (labelStepMatch) {
    const srcName = labelStepMatch[1].trim();
    const tgtName = labelStepMatch[2].trim();
    const stepNum = labelStepMatch[3].trim();
    const desc = labelStepMatch[4]?.trim() || '';
    const { vertices, edges } = parseRawCells(currentXml);
    const sNode = findNode(vertices, srcName);
    const tNode = findNode(vertices, tgtName);
    if (sNode && tNode) {
      const edge = edges.find((e) => e.source === sNode.id && e.target === tNode.id);
      if (edge) {
        const updatedXml = attachStepBadgeToEdge(currentXml, {
          edgeId: edge.id,
          stepNumber: stepNum,
          description: desc,
          styleKind: desc ? 'pill' : 'circle',
          color: 'blue',
        });
        return {
          diagram: parseDrawioXmlToDiagram(updatedXml),
          xml: updatedXml,
          explanation: `Labeled flow '${sNode.label} ➔ ${tNode.label}' as Step ${stepNum}${desc ? ` (${desc})` : ''}.`,
        };
      }
    }
  }

  // 3. PRIORITY: SURGICAL IN-PLACE XML EDIT
  // For renames, deletes, moves, connects, and additions, directly patch the XML
  // so existing nodes, containers, colors, and coordinates remain 100% untouched.
  const surgical = applySurgicalXmlEdit(currentXml, trimmedInstr);
  if (surgical.handled) {
    const diagram = parseDrawioXmlToDiagram(surgical.xml);
    return {
      diagram,
      xml: surgical.xml,
      explanation: surgical.explanation,
    };
  }

  // 4. Underspecified command guidance
  if (/^(?:rename|relabel)\s*(?:node|the\s+node)?$/i.test(trimmedInstr)) {
    return {
      diagram: parseDrawioXmlToDiagram(currentXml),
      xml: currentXml,
      explanation: "Please specify the node and new name (e.g. 'Rename Pre MEL Parser to Ingest Parser').",
    };
  }
  if (/^(?:move|shift)\s*(?:node|the\s+node)?$/i.test(trimmedInstr)) {
    return {
      diagram: parseDrawioXmlToDiagram(currentXml),
      xml: currentXml,
      explanation: "Please specify which node to move (e.g. 'Move Ingest below Producers' or 'Move DCMS down by 80px').",
    };
  }
  if (/^(?:delete|remove)\s*(?:node|the\s+node)?$/i.test(trimmedInstr)) {
    return {
      diagram: parseDrawioXmlToDiagram(currentXml),
      xml: currentXml,
      explanation: "Please specify which node to remove (e.g. 'Delete Redis' or 'Remove legacy parser').",
    };
  }
  if (/^(?:connect|wire|link)\s*(?:node|the\s+node)?$/i.test(trimmedInstr)) {
    return {
      diagram: parseDrawioXmlToDiagram(currentXml),
      xml: currentXml,
      explanation: "Please specify source and target (e.g. 'Connect Media Availability API to FIBA Mapper API').",
    };
  }
  if (/^(?:add|insert)\s*(?:node|the\s+node)?$/i.test(trimmedInstr)) {
    return {
      diagram: parseDrawioXmlToDiagram(currentXml),
      xml: currentXml,
      explanation: "Please specify the new node and position (e.g. 'Add Config below MFL Service').",
    };
  }

  // 5. AI LLM fallback for complex natural language queries
  const existingDiagram = parseDrawioXmlToDiagram(currentXml);
  const { key: keyToUse, proxyUrl, hasCredentials } = await resolveApiCredentials(apiKey);

  if (!hasCredentials) {
    return {
      diagram: existingDiagram,
      xml: currentXml,
      explanation: `Could not interpret instruction "${userInstruction}". Try: "Rename [A] to [B]", "Move [A] down", "Delete [A]", "Add [X] below [Y]", or "Connect [A] to [B]".`,
    };
  }

  const candidateModels = [
    'gemini-flash-lite-latest',
    'gemini-3-flash-preview',
    'gemini-3.5-flash',
  ];

  const contextPayload = {
    existingNodesCount: existingDiagram.nodes.length,
    existingNodes: existingDiagram.nodes.map((n) => ({
      id: n.id,
      label: n.label,
      shape: n.shape,
      x: n.x,
      y: n.y,
      width: n.width,
      height: n.height,
    })),
    existingEdges: existingDiagram.edges.map((e) => {
      const sNode = existingDiagram.nodes.find((n) => n.id === e.source);
      const tNode = existingDiagram.nodes.find((n) => n.id === e.target);
      return {
        id: e.id,
        sourceId: e.source,
        sourceLabel: sNode?.label || e.source,
        targetId: e.target,
        targetLabel: tNode?.label || e.target,
        label: e.label || '',
      };
    }),
    userEditInstruction: userInstruction,
  };

  const COPILOT_SYSTEM_INSTRUCTIONS = `You are a Principal Architecture Copilot for draw.io (Vdraw).
You receive the CURRENT DIAGRAM state as a structured list of components (nodes) and connections (edges), plus a natural language user instruction.

Apply the edit with precision. Return strictly valid JSON:
{
  "explanation": "Brief description of the change",
  "nodes": [{ "id": "id", "label": "Label", "shape": "rectangle", "x": 100, "y": 100, "width": 140, "height": 70, "fillColor": "#EEF2FF", "strokeColor": "#6366F1" }],
  "edges": [{ "id": "edge_id", "source": "node_1", "target": "node_2", "label": "" }]
}`;

  for (const model of candidateModels) {
    try {
      const { url, headers } = buildGeminiUrlAndHeaders(model, keyToUse, proxyUrl);
      const response = await fetch(url, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          contents: [
            {
              role: 'user',
              parts: [
                { text: COPILOT_SYSTEM_INSTRUCTIONS },
                { text: JSON.stringify(contextPayload, null, 2) },
              ],
            },
          ],
          generationConfig: {
            temperature: 0.1,
            responseMimeType: 'application/json',
            maxOutputTokens: 16384,
          },
        }),
        signal: AbortSignal.timeout(60000),
      });

      if (!response.ok) continue;

      const data = await response.json();
      const raw = data?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!raw) continue;

      const parsed: ExtractedDiagram & { explanation?: string } = repairAndParseJson<
        ExtractedDiagram & { explanation?: string }
      >(raw);

      // Re-stitch any existing nodes that were dropped
      const newLabels = new Set(parsed.nodes.map((n) => n.label.toLowerCase()));
      for (const oldNode of existingDiagram.nodes) {
        if (!newLabels.has(oldNode.label.toLowerCase())) {
          parsed.nodes.push(oldNode);
        }
      }

      // Re-stitch edges
      const existingEdgeSet = new Set(parsed.edges.map((e) => `${e.source}->${e.target}`));
      for (const oldEdge of existingDiagram.edges) {
        if (!existingEdgeSet.has(`${oldEdge.source}->${oldEdge.target}`)) {
          parsed.edges.push(oldEdge);
        }
      }

      const xml = synthesizeDrawioXml(parsed, theme);
      return {
        diagram: parsed,
        xml,
        explanation: parsed.explanation || 'Applied modifications.',
      };
    } catch {
      // Try next model
    }
  }

  return {
    diagram: existingDiagram,
    xml: currentXml,
    explanation: `Could not interpret instruction "${userInstruction}". Try: "Rename [A] to [B]", "Move [A] down", "Delete [A]", "Add [X] below [Y]", or "Connect [A] to [B]".`,
  };
}
