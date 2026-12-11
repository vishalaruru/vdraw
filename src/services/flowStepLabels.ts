/**
 * Data Flow Step Labels Service for DATK
 *
 * Creates, auto-numbers, attaches, and removes native Draw.io step badges
 * (`1`, `2`, `3` circles or `1 • Action` pills) directly in mxGraph XML so they
 * travel with arrows, export cleanly to .drawio/PNG/SVG/Interactive HTML, and
 * can be read by Explain Architecture, Presentation Mode, and Conversational Draw.
 */

export type StepBadgeStyle = 'circle' | 'pill';
export type FlowColorTheme = 'blue' | 'orange' | 'purple' | 'emerald' | 'rose';

export interface FlowColorPalette {
  id: FlowColorTheme;
  label: string;
  fillColor: string;
  strokeColor: string;
  fontColor: string;
  previewBg: string;
}

export const FLOW_COLOR_PALETTES: Record<FlowColorTheme, FlowColorPalette> = {
  blue: {
    id: 'blue',
    label: 'Primary Flow (Blue)',
    fillColor: '#2563EB',
    strokeColor: '#1D4ED8',
    fontColor: '#FFFFFF',
    previewBg: 'bg-blue-600',
  },
  orange: {
    id: 'orange',
    label: 'Highlight (Orange)',
    fillColor: '#EA580C',
    strokeColor: '#C2410C',
    fontColor: '#FFFFFF',
    previewBg: 'bg-orange-600',
  },
  purple: {
    id: 'purple',
    label: 'Async / Event (Purple)',
    fillColor: '#7C3AED',
    strokeColor: '#6D28D9',
    fontColor: '#FFFFFF',
    previewBg: 'bg-violet-600',
  },
  emerald: {
    id: 'emerald',
    label: 'Success / Data (Green)',
    fillColor: '#059669',
    strokeColor: '#047857',
    fontColor: '#FFFFFF',
    previewBg: 'bg-emerald-600',
  },
  rose: {
    id: 'rose',
    label: 'Alert / Fallback (Red)',
    fillColor: '#E11D48',
    strokeColor: '#BE123C',
    fontColor: '#FFFFFF',
    previewBg: 'bg-rose-600',
  },
};

export const FLOW_GROUP_COLORS: FlowColorTheme[] = [
  'blue',
  'purple',
  'emerald',
  'orange',
  'rose',
];

export interface DiagramConnectionInfo {
  edgeId: string;
  sourceId: string;
  sourceLabel: string;
  targetId: string;
  targetLabel: string;
  edgeLabel: string;
  existingStep?: string;
}

export interface FlowStepAnnotation {
  id: string;
  stepNumber: string;
  numericOrder: number;
  description: string;
  edgeId?: string;
  sourceLabel?: string;
  targetLabel?: string;
  flowColor?: FlowColorTheme;
}

export interface FlowSequencerRow {
  edgeId: string;
  sourceLabel: string;
  targetLabel: string;
  edgeLabel: string;
  flowGroup: number; // 1..5
  stepNumber: string;
  description: string;
  included: boolean;
}

function cleanLabelText(raw: string): string {
  if (!raw) return '';
  return raw
    .replace(/<[^>]*>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#xa;/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function getCellLabel(cell: Element): string {
  const val = cell.getAttribute('value');
  if (val !== null && val !== '') return cleanLabelText(val);
  const parent = cell.parentElement;
  if (parent && (parent.tagName === 'object' || parent.tagName === 'UserObject')) {
    return cleanLabelText(parent.getAttribute('label') || '');
  }
  return '';
}

function getCellId(cell: Element): string {
  const id = cell.getAttribute('id');
  if (id) return id;
  const parent = cell.parentElement;
  if (parent && (parent.tagName === 'object' || parent.tagName === 'UserObject')) {
    return parent.getAttribute('id') || '';
  }
  return '';
}

function parseStepSortKey(stepStr: string): number {
  const match = /^(\d+)([a-z])?/i.exec(stepStr.trim());
  if (!match) return Number.MAX_SAFE_INTEGER;
  const base = parseInt(match[1], 10);
  const sub = match[2] ? (match[2].toLowerCase().charCodeAt(0) - 96) / 100 : 0;
  return base + sub;
}

function parseBadgeValue(rawValue: string): { stepNumber: string; description: string } {
  const clean = cleanLabelText(rawValue);
  // Matches "1 • Auth Check", "2a - Publish", "1: Validate", or just "1"
  const match = /^([0-9]+[a-z]?)(?:\s*[•:\-–—]\s*|\s+)(.+)$/i.exec(clean);
  if (match) {
    return { stepNumber: match[1], description: match[2].trim() };
  }
  const numOnly = /^([0-9]+[a-z]?)$/i.exec(clean);
  if (numOnly) {
    return { stepNumber: numOnly[1], description: '' };
  }
  return { stepNumber: clean, description: '' };
}

function isStepBadgeCell(cell: Element): boolean {
  const id = getCellId(cell);
  const style = cell.getAttribute('style') || '';
  return id.startsWith('datk_step_') || style.includes('datkStepBadge=1');
}

export function detectFlowColorFromStyle(style: string): FlowColorTheme {
  const fillMatch = /\bfillColor=([^;]+)/i.exec(style || '');
  const fill = (fillMatch ? fillMatch[1] : '').toUpperCase();
  for (const theme of Object.values(FLOW_COLOR_PALETTES)) {
    if (theme.fillColor.toUpperCase() === fill) {
      return theme.id;
    }
  }
  return 'blue';
}

/**
 * Returns non-container nodes that have at least one outgoing or incoming edge,
 * so the user can choose a custom starting node for Auto-Numbering.
 */
export function getDiagramEntryNodeCandidates(
  xml: string
): Array<{ id: string; label: string }> {
  const parsed = parseXmlDocument(xml);
  if (!parsed) return [];
  const { doc } = parsed;

  const allCells = Array.from(doc.querySelectorAll('mxCell'));
  const connectedIds = new Set<string>();
  for (const c of allCells) {
    if (c.getAttribute('edge') === '1') {
      const s = c.getAttribute('source');
      const t = c.getAttribute('target');
      if (s) connectedIds.add(s);
      if (t) connectedIds.add(t);
    }
  }

  const results: Array<{ id: string; label: string; x: number }> = [];
  for (const c of allCells) {
    const id = getCellId(c);
    if (!id || id === '0' || id === '1' || isStepBadgeCell(c)) continue;
    if (c.getAttribute('vertex') !== '1') continue;
    if (!connectedIds.has(id)) continue;

    const style = c.getAttribute('style') || '';
    const geo = c.querySelector('mxGeometry');
    const w = parseFloat(geo?.getAttribute('width') || '120');
    const h = parseFloat(geo?.getAttribute('height') || '60');
    const x = parseFloat(geo?.getAttribute('x') || '0');
    const isContainer =
      style.includes('swimlane') ||
      style.includes('container=1') ||
      (w >= 450 && h >= 260);
    if (isContainer) continue;

    results.push({ id, label: getCellLabel(c) || id, x });
  }

  return results
    .sort((a, b) => a.x - b.x || a.label.localeCompare(b.label))
    .map(({ id, label }) => ({ id, label }));
}

function buildBadgeStyle(
  styleKind: StepBadgeStyle,
  color: FlowColorTheme
): string {
  const palette = FLOW_COLOR_PALETTES[color] || FLOW_COLOR_PALETTES.blue;
  if (styleKind === 'circle') {
    return `ellipse;whiteSpace=wrap;html=1;aspect=fixed;fillColor=${palette.fillColor};strokeColor=#FFFFFF;strokeWidth=2;fontColor=${palette.fontColor};fontStyle=1;fontSize=11;shadow=1;datkStepBadge=1;`;
  }
  return `rounded=1;arcSize=50;whiteSpace=wrap;html=1;fillColor=${palette.fillColor};strokeColor=#FFFFFF;strokeWidth=1.5;fontColor=${palette.fontColor};fontStyle=1;fontSize=10;spacingLeft=6;spacingRight=6;shadow=1;datkStepBadge=1;`;
}

function formatBadgeValue(
  stepNumber: string,
  description: string | undefined,
  styleKind: StepBadgeStyle
): string {
  const cleanStep = stepNumber.trim() || '1';
  const cleanDesc = (description || '').trim();
  if (styleKind === 'pill' && cleanDesc) {
    return `${cleanStep} • ${cleanDesc}`;
  }
  return cleanStep;
}

function computeBadgeDimensions(
  displayValue: string,
  styleKind: StepBadgeStyle
): { width: number; height: number } {
  if (styleKind === 'circle') {
    const size = displayValue.length > 2 ? 28 : 24;
    return { width: size, height: size };
  }
  const estimatedWidth = Math.max(46, Math.min(220, displayValue.length * 6.8 + 20));
  return { width: Math.round(estimatedWidth), height: 22 };
}

function parseXmlDocument(xml: string): { doc: Document; root: Element } | null {
  if (!xml || !xml.includes('<root')) return null;
  const parser = new DOMParser();
  const doc = parser.parseFromString(xml, 'text/xml');
  if (doc.querySelector('parsererror')) return null;
  const root = doc.querySelector('root');
  if (!root) return null;
  return { doc, root };
}

function serializeXmlDocument(doc: Document): string {
  return new XMLSerializer().serializeToString(doc);
}

/**
 * Lists all edges in the diagram with human-readable source/target labels
 * and any existing attached step badge.
 */
export function getDiagramConnections(xml: string): DiagramConnectionInfo[] {
  const parsed = parseXmlDocument(xml);
  if (!parsed) return [];
  const { doc } = parsed;

  const allCells = Array.from(doc.querySelectorAll('mxCell'));
  const nodeLabels = new Map<string, string>();
  const badgeByParentEdge = new Map<string, string>();

  for (const cell of allCells) {
    const id = getCellId(cell);
    if (!id || id === '0' || id === '1') continue;

    if (isStepBadgeCell(cell)) {
      const parentId = cell.getAttribute('parent') || '';
      if (parentId && parentId !== '1') {
        badgeByParentEdge.set(parentId, cleanLabelText(cell.getAttribute('value') || ''));
      }
      continue;
    }

    if (cell.getAttribute('vertex') === '1') {
      nodeLabels.set(id, getCellLabel(cell) || id);
    }
  }

  const connections: DiagramConnectionInfo[] = [];
  for (const cell of allCells) {
    if (cell.getAttribute('edge') !== '1') continue;
    const edgeId = getCellId(cell);
    const sourceId = cell.getAttribute('source') || '';
    const targetId = cell.getAttribute('target') || '';
    if (!edgeId || !sourceId || !targetId) continue;

    connections.push({
      edgeId,
      sourceId,
      sourceLabel: nodeLabels.get(sourceId) || sourceId,
      targetId,
      targetLabel: nodeLabels.get(targetId) || targetId,
      edgeLabel: getCellLabel(cell),
      existingStep: badgeByParentEdge.get(edgeId),
    });
  }

  return connections;
}

/**
 * Removes all DATK Flow Step Badges from the XML without altering user nodes or edges.
 */
export function clearFlowStepLabels(xml: string): { xml: string; removedCount: number } {
  const parsed = parseXmlDocument(xml);
  if (!parsed) return { xml, removedCount: 0 };
  const { doc } = parsed;

  const allCells = Array.from(doc.querySelectorAll('mxCell'));
  let removedCount = 0;

  for (const cell of allCells) {
    if (isStepBadgeCell(cell)) {
      const parent = cell.parentElement;
      if (parent && (parent.tagName === 'object' || parent.tagName === 'UserObject')) {
        parent.remove();
      } else {
        cell.remove();
      }
      removedCount++;
    }
  }

  return {
    xml: removedCount > 0 ? serializeXmlDocument(doc) : xml,
    removedCount,
  };
}

interface GraphEdgeInfo {
  id: string;
  source: string;
  target: string;
  label: string;
}

interface GraphVertexInfo {
  id: string;
  label: string;
  x: number;
  y: number;
  isContainer: boolean;
}

function extractGraphForSequencing(doc: Document): {
  vertices: Map<string, GraphVertexInfo>;
  edges: GraphEdgeInfo[];
} {
  const allCells = Array.from(doc.querySelectorAll('mxCell'));
  const vertices = new Map<string, GraphVertexInfo>();
  const edges: GraphEdgeInfo[] = [];

  for (const cell of allCells) {
    const id = getCellId(cell);
    if (!id || id === '0' || id === '1' || isStepBadgeCell(cell)) continue;

    if (cell.getAttribute('vertex') === '1') {
      const style = cell.getAttribute('style') || '';
      const geo = cell.querySelector('mxGeometry');
      const x = parseFloat(geo?.getAttribute('x') || '0');
      const y = parseFloat(geo?.getAttribute('y') || '0');
      const w = parseFloat(geo?.getAttribute('width') || '120');
      const h = parseFloat(geo?.getAttribute('height') || '60');
      const label = getCellLabel(cell);
      const isContainer =
        style.includes('swimlane') ||
        style.includes('container=1') ||
        (w >= 450 && h >= 260);
      vertices.set(id, { id, label: label || id, x, y, isContainer });
    } else if (cell.getAttribute('edge') === '1') {
      const source = cell.getAttribute('source') || '';
      const target = cell.getAttribute('target') || '';
      if (source && target) {
        edges.push({ id, source, target, label: getCellLabel(cell) });
      }
    }
  }
  return { vertices, edges };
}

function orderEdgesBfs(
  vertices: Map<string, GraphVertexInfo>,
  edgesSubset: GraphEdgeInfo[],
  preferredStartNodeId?: string
): GraphEdgeInfo[] {
  if (edgesSubset.length === 0) return [];

  const inDegree = new Map<string, number>();
  const outEdges = new Map<string, GraphEdgeInfo[]>();
  const activeNodeIds = new Set<string>();

  for (const e of edgesSubset) {
    activeNodeIds.add(e.source);
    activeNodeIds.add(e.target);
    inDegree.set(e.target, (inDegree.get(e.target) || 0) + 1);
    if (!outEdges.has(e.source)) outEdges.set(e.source, []);
    outEdges.get(e.source)!.push(e);
  }

  const ingressRegex =
    /\b(client|user|browser|web|mobile|app|waf|gateway|ingress|portal|tv|player|frontend|fe)\b/i;

  const entryNodes = Array.from(activeNodeIds)
    .map((id) => vertices.get(id))
    .filter(
      (v): v is GraphVertexInfo =>
        Boolean(v) &&
        !v!.isContainer &&
        (inDegree.get(v!.id) || 0) === 0 &&
        (outEdges.get(v!.id)?.length || 0) > 0
    )
    .sort((a, b) => {
      const aScore = ingressRegex.test(a.label) ? 0 : 1;
      const bScore = ingressRegex.test(b.label) ? 0 : 1;
      if (aScore !== bScore) return aScore - bScore;
      return a.x - b.x || a.y - b.y;
    });

  const startQueue: string[] = [];
  if (preferredStartNodeId && activeNodeIds.has(preferredStartNodeId)) {
    startQueue.push(preferredStartNodeId);
  }
  for (const en of entryNodes) {
    if (!startQueue.includes(en.id)) startQueue.push(en.id);
  }
  if (startQueue.length === 0) {
    const fallback = Array.from(activeNodeIds)
      .map((id) => vertices.get(id))
      .filter((v): v is GraphVertexInfo => Boolean(v) && (outEdges.get(v!.id)?.length || 0) > 0)
      .sort((a, b) => a.x - b.x || a.y - b.y);
    if (fallback.length > 0) startQueue.push(fallback[0].id);
  }

  const orderedEdges: GraphEdgeInfo[] = [];
  const visitedEdgeIds = new Set<string>();
  const visitedNodes = new Set<string>(startQueue);
  const queue = [...startQueue];

  while (queue.length > 0) {
    const curr = queue.shift()!;
    const outgoing = (outEdges.get(curr) || []).slice().sort((a, b) => {
      const ta = vertices.get(a.target);
      const tb = vertices.get(b.target);
      return (ta?.y || 0) - (tb?.y || 0) || (ta?.x || 0) - (tb?.x || 0);
    });

    for (const edge of outgoing) {
      if (!visitedEdgeIds.has(edge.id)) {
        visitedEdgeIds.add(edge.id);
        orderedEdges.push(edge);
      }
      if (!visitedNodes.has(edge.target)) {
        visitedNodes.add(edge.target);
        queue.push(edge.target);
      }
    }
  }

  for (const edge of edgesSubset) {
    if (!visitedEdgeIds.has(edge.id)) {
      visitedEdgeIds.add(edge.id);
      orderedEdges.push(edge);
    }
  }

  return orderedEdges;
}

/**
 * Splits edges into weakly connected sub-graphs (independent flows not linked to each other).
 */
function partitionIndependentFlows(
  vertices: Map<string, GraphVertexInfo>,
  edges: GraphEdgeInfo[],
  preferredStartNodeId?: string
): GraphEdgeInfo[][] {
  if (edges.length === 0) return [];

  const adj = new Map<string, Set<string>>();
  for (const e of edges) {
    if (!adj.has(e.source)) adj.set(e.source, new Set());
    if (!adj.has(e.target)) adj.set(e.target, new Set());
    adj.get(e.source)!.add(e.target);
    adj.get(e.target)!.add(e.source);
  }

  const visitedNodes = new Set<string>();
  const components: { edges: GraphEdgeInfo[]; minX: number; hasPreferred: boolean }[] = [];

  for (const e of edges) {
    if (visitedNodes.has(e.source)) continue;
    const compNodes = new Set<string>();
    const q = [e.source];
    visitedNodes.add(e.source);
    compNodes.add(e.source);

    while (q.length > 0) {
      const curr = q.shift()!;
      for (const nb of adj.get(curr) || []) {
        if (!visitedNodes.has(nb)) {
          visitedNodes.add(nb);
          compNodes.add(nb);
          q.push(nb);
        }
      }
    }

    const compEdges = edges.filter((ed) => compNodes.has(ed.source) || compNodes.has(ed.target));
    const minX = Math.min(
      ...Array.from(compNodes).map((id) => vertices.get(id)?.x ?? Number.MAX_SAFE_INTEGER)
    );
    const hasPreferred = preferredStartNodeId ? compNodes.has(preferredStartNodeId) : false;
    components.push({ edges: compEdges, minX, hasPreferred });
  }

  components.sort((a, b) => {
    if (a.hasPreferred !== b.hasPreferred) return a.hasPreferred ? -1 : 1;
    return a.minX - b.minX;
  });

  return components.map((c) => c.edges);
}

function appendEdgeBadgeElement(
  doc: Document,
  root: Element,
  edgeId: string,
  stepNumber: string,
  description: string | undefined,
  styleKind: StepBadgeStyle,
  color: FlowColorTheme,
  uniqueSuffix: string
): void {
  const displayValue = formatBadgeValue(stepNumber, description, styleKind);
  const { width, height } = computeBadgeDimensions(displayValue, styleKind);

  const cell = doc.createElement('mxCell');
  cell.setAttribute('id', `datk_step_${uniqueSuffix}`);
  cell.setAttribute('value', displayValue);
  cell.setAttribute('style', buildBadgeStyle(styleKind, color));
  cell.setAttribute('vertex', '1');
  cell.setAttribute('parent', edgeId);

  const geo = doc.createElement('mxGeometry');
  geo.setAttribute('x', '0');
  geo.setAttribute('y', '0');
  geo.setAttribute('width', String(width));
  geo.setAttribute('height', String(height));
  geo.setAttribute('relative', '1');
  geo.setAttribute('as', 'geometry');

  const offset = doc.createElement('mxPoint');
  offset.setAttribute('x', String(-Math.round(width / 2)));
  offset.setAttribute('y', String(-Math.round(height / 2)));
  offset.setAttribute('as', 'offset');

  geo.appendChild(offset);
  cell.appendChild(geo);
  root.appendChild(cell);
}

/**
 * Auto-numbers directed edges in topological / BFS order from entry points (or a chosen start node)
 * and attaches native Draw.io relative="1" child badges onto each edge.
 * Supports restarting at 1 per independent flow!
 */
export function autoNumberFlowSteps(
  xml: string,
  options: {
    styleKind?: StepBadgeStyle;
    color?: FlowColorTheme;
    includeEdgeLabel?: boolean;
    startNodeId?: string;
    restartPerFlow?: boolean;
  } = {}
): { xml: string; stepCount: number; flowCount: number } {
  const styleKind = options.styleKind || 'circle';
  const defaultColor = options.color || 'blue';
  const includeEdgeLabel = options.includeEdgeLabel ?? true;
  const restartPerFlow = options.restartPerFlow ?? true;

  // Clear existing step badges first so re-numbering is idempotent
  const cleared = clearFlowStepLabels(xml);
  const parsed = parseXmlDocument(cleared.xml);
  if (!parsed) return { xml, stepCount: 0, flowCount: 0 };
  const { doc, root } = parsed;

  const { vertices, edges } = extractGraphForSequencing(doc);
  if (edges.length === 0) {
    return { xml: cleared.xml, stepCount: 0, flowCount: 0 };
  }

  const timestamp = Date.now();
  let totalSteps = 0;

  if (restartPerFlow) {
    const components = partitionIndependentFlows(vertices, edges, options.startNodeId);
    components.forEach((compEdges, compIdx) => {
      const flowColor: FlowColorTheme =
        components.length === 1
          ? defaultColor
          : FLOW_GROUP_COLORS[compIdx % FLOW_GROUP_COLORS.length];
      const ordered = orderEdgesBfs(vertices, compEdges, options.startNodeId);

      ordered.forEach((edge, idx) => {
        const stepNum = String(idx + 1);
        const shortDesc =
          includeEdgeLabel && edge.label
            ? edge.label.length > 22
              ? `${edge.label.slice(0, 20)}…`
              : edge.label
            : '';
        appendEdgeBadgeElement(
          doc,
          root,
          edge.id,
          stepNum,
          shortDesc,
          styleKind,
          flowColor,
          `${timestamp}_f${compIdx + 1}_${idx + 1}`
        );
        totalSteps++;
      });
    });

    return {
      xml: serializeXmlDocument(doc),
      stepCount: totalSteps,
      flowCount: components.length,
    };
  }

  // Single continuous sequence (1..N)
  const orderedEdges = orderEdgesBfs(vertices, edges, options.startNodeId);
  orderedEdges.forEach((edge, idx) => {
    const stepNum = String(idx + 1);
    const shortDesc =
      includeEdgeLabel && edge.label
        ? edge.label.length > 22
          ? `${edge.label.slice(0, 20)}…`
          : edge.label
        : '';
    appendEdgeBadgeElement(
      doc,
      root,
      edge.id,
      stepNum,
      shortDesc,
      styleKind,
      defaultColor,
      `${timestamp}_${idx + 1}`
    );
    totalSteps++;
  });

  return {
    xml: serializeXmlDocument(doc),
    stepCount: totalSteps,
    flowCount: 1,
  };
}

/**
 * Builds an editable Flow Sequencer list from the current diagram XML.
 * Reads existing step badges if present, or pre-computes smart multi-flow sequences.
 */
export function buildFlowSequencerRows(xml: string): FlowSequencerRow[] {
  const parsed = parseXmlDocument(xml);
  if (!parsed) return [];
  const { doc } = parsed;

  const { vertices, edges } = extractGraphForSequencing(doc);
  if (edges.length === 0) return [];

  // Map existing edge-attached step badges
  const badgeByEdge = new Map<
    string,
    { stepNumber: string; description: string; flowGroup: number }
  >();
  for (const cell of Array.from(doc.querySelectorAll('mxCell'))) {
    if (!isStepBadgeCell(cell)) continue;
    const parentId = cell.getAttribute('parent') || '';
    if (!parentId || parentId === '1') continue;
    const { stepNumber, description } = parseBadgeValue(cell.getAttribute('value') || '');
    const color = detectFlowColorFromStyle(cell.getAttribute('style') || '');
    const fgIdx = FLOW_GROUP_COLORS.indexOf(color);
    badgeByEdge.set(parentId, {
      stepNumber: stepNumber || '1',
      description,
      flowGroup: fgIdx >= 0 ? fgIdx + 1 : 1,
    });
  }

  const hasExistingBadges = badgeByEdge.size > 0;
  const rows: FlowSequencerRow[] = [];

  if (hasExistingBadges) {
    // Group existing badged edges by (flowGroup, numericOrder), then unbadged edges
    for (const e of edges) {
      const existing = badgeByEdge.get(e.id);
      rows.push({
        edgeId: e.id,
        sourceLabel: vertices.get(e.source)?.label || e.source,
        targetLabel: vertices.get(e.target)?.label || e.target,
        edgeLabel: e.label,
        flowGroup: existing ? existing.flowGroup : 1,
        stepNumber: existing ? existing.stepNumber : '',
        description: existing ? existing.description : e.label,
        included: Boolean(existing),
      });
    }
    return rows.sort((a, b) => {
      if (a.included !== b.included) return a.included ? -1 : 1;
      if (a.flowGroup !== b.flowGroup) return a.flowGroup - b.flowGroup;
      return parseStepSortKey(a.stepNumber) - parseStepSortKey(b.stepNumber);
    });
  }

  // No badges yet: pre-populate cleanly using multi-flow partitioning
  const components = partitionIndependentFlows(vertices, edges);
  components.forEach((compEdges, compIdx) => {
    const fg = (compIdx % FLOW_GROUP_COLORS.length) + 1;
    const ordered = orderEdgesBfs(vertices, compEdges);
    ordered.forEach((e, idx) => {
      rows.push({
        edgeId: e.id,
        sourceLabel: vertices.get(e.source)?.label || e.source,
        targetLabel: vertices.get(e.target)?.label || e.target,
        edgeLabel: e.label,
        flowGroup: fg,
        stepNumber: String(idx + 1),
        description: e.label,
        included: true,
      });
    });
  });

  return rows;
}

/**
 * Re-sequences all included rows in a Flow Group cleanly 1..N,
 * keeping their current relative order.
 */
function resequenceGroup(rows: FlowSequencerRow[], flowGroup: number): FlowSequencerRow[] {
  let counter = 1;
  return rows.map((r) => {
    if (r.included && r.flowGroup === flowGroup) {
      return { ...r, stepNumber: String(counter++) };
    }
    return r;
  });
}

/**
 * Auto-Ripple Renumbering:
 * When the user changes one row's step number (e.g. changes Step 5 -> 2),
 * moves that row to position 2 inside its Flow Group and ripples all remaining
 * steps in that group (2->3, 3->4, ..., 14) automatically!
 */
export function rippleRenumberFlowGroup(
  rows: FlowSequencerRow[],
  targetEdgeId: string,
  newStepInput: string
): FlowSequencerRow[] {
  const target = rows.find((r) => r.edgeId === targetEdgeId);
  if (!target) return rows;

  const parsedNum = parseInt(newStepInput.trim(), 10);
  if (Number.isNaN(parsedNum) || parsedNum < 1) {
    // Allow non-numeric/custom input (e.g. "2a") without rippling
    return rows.map((r) =>
      r.edgeId === targetEdgeId ? { ...r, stepNumber: newStepInput } : r
    );
  }

  const fg = target.flowGroup;
  const groupRows = rows.filter((r) => r.included && r.flowGroup === fg);
  const otherRows = rows.filter((r) => !(r.included && r.flowGroup === fg));

  const withoutTarget = groupRows.filter((r) => r.edgeId !== targetEdgeId);
  const insertIdx = Math.max(0, Math.min(withoutTarget.length, parsedNum - 1));
  withoutTarget.splice(insertIdx, 0, { ...target, included: true });

  const renumberedGroup = withoutTarget.map((r, idx) => ({
    ...r,
    stepNumber: String(idx + 1),
  }));

  return [...otherRows, ...renumberedGroup].sort((a, b) => {
    if (a.included !== b.included) return a.included ? -1 : 1;
    if (a.flowGroup !== b.flowGroup) return a.flowGroup - b.flowGroup;
    return parseStepSortKey(a.stepNumber) - parseStepSortKey(b.stepNumber);
  });
}

/**
 * Moves a row up or down within its Flow Group and automatically ripples step numbers 1..N.
 */
export function moveSequencerRow(
  rows: FlowSequencerRow[],
  edgeId: string,
  direction: 'up' | 'down'
): FlowSequencerRow[] {
  const target = rows.find((r) => r.edgeId === edgeId);
  if (!target || !target.included) return rows;

  const fg = target.flowGroup;
  const groupRows = rows.filter((r) => r.included && r.flowGroup === fg);
  const otherRows = rows.filter((r) => !(r.included && r.flowGroup === fg));

  const idx = groupRows.findIndex((r) => r.edgeId === edgeId);
  const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
  if (idx < 0 || swapIdx < 0 || swapIdx >= groupRows.length) return rows;

  const copy = [...groupRows];
  [copy[idx], copy[swapIdx]] = [copy[swapIdx], copy[idx]];

  const renumbered = copy.map((r, i) => ({ ...r, stepNumber: String(i + 1) }));
  return [...otherRows, ...renumbered].sort((a, b) => {
    if (a.included !== b.included) return a.included ? -1 : 1;
    if (a.flowGroup !== b.flowGroup) return a.flowGroup - b.flowGroup;
    return parseStepSortKey(a.stepNumber) - parseStepSortKey(b.stepNumber);
  });
}

/**
 * Moves a row into a different Flow Group (e.g. Flow 1 -> Flow 2) and re-numbers both groups from 1.
 */
export function changeSequencerRowFlowGroup(
  rows: FlowSequencerRow[],
  edgeId: string,
  newFlowGroup: number
): FlowSequencerRow[] {
  const target = rows.find((r) => r.edgeId === edgeId);
  if (!target) return rows;
  const oldFlowGroup = target.flowGroup;
  if (oldFlowGroup === newFlowGroup) return rows;

  const newGroupCount = rows.filter(
    (r) => r.included && r.flowGroup === newFlowGroup
  ).length;

  let updated = rows.map((r) =>
    r.edgeId === edgeId
      ? {
          ...r,
          flowGroup: newFlowGroup,
          included: true,
          stepNumber: String(newGroupCount + 1),
        }
      : r
  );

  updated = resequenceGroup(updated, oldFlowGroup);
  updated = resequenceGroup(updated, newFlowGroup);

  return updated.sort((a, b) => {
    if (a.included !== b.included) return a.included ? -1 : 1;
    if (a.flowGroup !== b.flowGroup) return a.flowGroup - b.flowGroup;
    return parseStepSortKey(a.stepNumber) - parseStepSortKey(b.stepNumber);
  });
}

/**
 * Stamps all included Flow Sequencer rows onto their respective edges in the XML,
 * replacing previous edge-attached step badges while preserving standalone canvas badges.
 */
export function applyFlowSequencerRows(
  xml: string,
  rows: FlowSequencerRow[],
  styleKind: StepBadgeStyle
): { xml: string; appliedCount: number } {
  const parsed = parseXmlDocument(xml);
  if (!parsed) return { xml, appliedCount: 0 };
  const { doc, root } = parsed;

  // Remove existing edge-attached step badges (preserve standalone parent="1" badges)
  for (const cell of Array.from(doc.querySelectorAll('mxCell'))) {
    if (isStepBadgeCell(cell) && cell.getAttribute('parent') !== '1') {
      cell.remove();
    }
  }

  const timestamp = Date.now();
  let appliedCount = 0;

  for (const row of rows) {
    if (!row.included) continue;
    const color =
      FLOW_GROUP_COLORS[(Math.max(1, row.flowGroup) - 1) % FLOW_GROUP_COLORS.length];
    const stepNum = row.stepNumber.trim() || String(appliedCount + 1);
    appendEdgeBadgeElement(
      doc,
      root,
      row.edgeId,
      stepNum,
      row.description,
      styleKind,
      color,
      `${timestamp}_seq_${appliedCount + 1}`
    );
    appliedCount++;
  }

  return {
    xml: serializeXmlDocument(doc),
    appliedCount,
  };
}

/**
 * Attaches (or replaces) a custom step badge directly onto a specific edge.
 */
export function attachStepBadgeToEdge(
  xml: string,
  options: {
    edgeId: string;
    stepNumber: string;
    description?: string;
    styleKind?: StepBadgeStyle;
    color?: FlowColorTheme;
  }
): string {
  const parsed = parseXmlDocument(xml);
  if (!parsed) return xml;
  const { doc, root } = parsed;

  const styleKind = options.styleKind || 'circle';
  const color = options.color || 'blue';

  // Remove any existing step badge on this edge
  const allCells = Array.from(doc.querySelectorAll('mxCell'));
  for (const cell of allCells) {
    if (isStepBadgeCell(cell) && cell.getAttribute('parent') === options.edgeId) {
      cell.remove();
    }
  }

  const displayValue = formatBadgeValue(options.stepNumber, options.description, styleKind);
  const { width, height } = computeBadgeDimensions(displayValue, styleKind);

  const cell = doc.createElement('mxCell');
  cell.setAttribute('id', `datk_step_${Date.now()}`);
  cell.setAttribute('value', displayValue);
  cell.setAttribute('style', buildBadgeStyle(styleKind, color));
  cell.setAttribute('vertex', '1');
  cell.setAttribute('parent', options.edgeId);

  const geo = doc.createElement('mxGeometry');
  geo.setAttribute('x', '0');
  geo.setAttribute('y', '0');
  geo.setAttribute('width', String(width));
  geo.setAttribute('height', String(height));
  geo.setAttribute('relative', '1');
  geo.setAttribute('as', 'geometry');

  const offset = doc.createElement('mxPoint');
  offset.setAttribute('x', String(-Math.round(width / 2)));
  offset.setAttribute('y', String(-Math.round(height / 2)));
  offset.setAttribute('as', 'offset');

  geo.appendChild(offset);
  cell.appendChild(geo);
  root.appendChild(cell);

  return serializeXmlDocument(doc);
}

/**
 * Drops a standalone draggable step badge onto the canvas (parent="1").
 */
export function addStandaloneStepBadge(
  xml: string,
  options: {
    stepNumber: string;
    description?: string;
    styleKind?: StepBadgeStyle;
    color?: FlowColorTheme;
    x?: number;
    y?: number;
  }
): string {
  const parsed = parseXmlDocument(xml);
  if (!parsed) return xml;
  const { doc, root } = parsed;

  const styleKind = options.styleKind || 'circle';
  const color = options.color || 'blue';
  const displayValue = formatBadgeValue(options.stepNumber, options.description, styleKind);
  const { width, height } = computeBadgeDimensions(displayValue, styleKind);

  // Count existing standalone step badges to stagger placement cleanly
  const existingStandalone = Array.from(doc.querySelectorAll('mxCell')).filter(
    (c) => isStepBadgeCell(c) && c.getAttribute('parent') === '1'
  ).length;

  const x = options.x ?? 80 + (existingStandalone % 6) * 44;
  const y = options.y ?? 60 + Math.floor(existingStandalone / 6) * 38;

  const cell = doc.createElement('mxCell');
  cell.setAttribute('id', `datk_step_${Date.now()}`);
  cell.setAttribute('value', displayValue);
  cell.setAttribute('style', buildBadgeStyle(styleKind, color));
  cell.setAttribute('vertex', '1');
  cell.setAttribute('parent', '1');

  const geo = doc.createElement('mxGeometry');
  geo.setAttribute('x', String(x));
  geo.setAttribute('y', String(y));
  geo.setAttribute('width', String(width));
  geo.setAttribute('height', String(height));
  geo.setAttribute('as', 'geometry');

  cell.appendChild(geo);
  root.appendChild(cell);

  return serializeXmlDocument(doc);
}

/**
 * Extracts all user/auto-placed step annotations from XML, sorted by step number.
 * Used by Explain Architecture, Presentation Mode, and Conversational Draw.
 */
export function extractFlowStepAnnotations(xml: string): FlowStepAnnotation[] {
  const parsed = parseXmlDocument(xml);
  if (!parsed) return [];
  const { doc } = parsed;

  const allCells = Array.from(doc.querySelectorAll('mxCell'));
  const nodeLabels = new Map<string, string>();
  const edgeMap = new Map<string, { source: string; target: string }>();

  for (const cell of allCells) {
    const id = getCellId(cell);
    if (!id || id === '0' || id === '1' || isStepBadgeCell(cell)) continue;
    if (cell.getAttribute('vertex') === '1') {
      nodeLabels.set(id, getCellLabel(cell) || id);
    } else if (cell.getAttribute('edge') === '1') {
      edgeMap.set(id, {
        source: cell.getAttribute('source') || '',
        target: cell.getAttribute('target') || '',
      });
    }
  }

  const annotations: FlowStepAnnotation[] = [];
  for (const cell of allCells) {
    if (!isStepBadgeCell(cell)) continue;
    const id = getCellId(cell);
    const parentId = cell.getAttribute('parent') || '';
    const { stepNumber, description } = parseBadgeValue(cell.getAttribute('value') || '');
    const edgeInfo = edgeMap.get(parentId);

    annotations.push({
      id,
      stepNumber,
      numericOrder: parseStepSortKey(stepNumber),
      description,
      edgeId: edgeInfo ? parentId : undefined,
      sourceLabel: edgeInfo ? nodeLabels.get(edgeInfo.source) : undefined,
      targetLabel: edgeInfo ? nodeLabels.get(edgeInfo.target) : undefined,
      flowColor: detectFlowColorFromStyle(cell.getAttribute('style') || ''),
    });
  }

  return annotations.sort((a, b) => a.numericOrder - b.numericOrder);
}
