import { extractFlowStepAnnotations } from './flowStepLabels';

export type SimulationMode = 'nominal' | 'cache_hit' | 'surge';
export type FlowRate = 'low' | 'medium' | 'high';

export interface CustomEdgeMetric {
  edgeId?: string;
  sourceId: string;
  targetId: string;
  sourceLabel: string;
  targetLabel: string;
  rps: string; // e.g. "150 rps", "4.8k rps"
  latency: string; // e.g. "12ms", "1.4s"
  errorRate: string; // e.g. "0.01%", "2.5%"
  intensity: FlowRate; // 'low' | 'medium' | 'high'
  customBadgeText?: string;
  isUserModified?: boolean; // Set to true when explicitly customized by the user
}

export interface FlowPathDefinition {
  id: string;
  name: string;
  description: string;
  nodeIds: string[];
  edgeIds?: string[];
  intensity: FlowRate;
  isCustom?: boolean;
}

export interface SurgeBottleneckFinding {
  edgeId: string;
  sourceId: string;
  targetId: string;
  sourceLabel: string;
  targetLabel: string;
  severity: 'critical' | 'high' | 'medium';
  upstreamRps: string;
  targetCapacityRps: string;
  expectedFailure: string;
  mitigation: string;
}

export interface TrafficSimulationOptions {
  mode?: SimulationMode;
  selectedNodeId?: string; // If provided, selectively traces flows touching this node
  flowRate?: FlowRate;
  showBadges?: boolean;
  customMetrics?: Record<string, CustomEdgeMetric>;
  activeFlow?: FlowPathDefinition;
  isWhatIfSurge?: boolean; // When true, highlights surge bottleneck failure paths in warning crimson
  enablePackets?: boolean;
}

export const FLOW_RATE_COLORS: Record<FlowRate, string> = {
  low: '#10b981', // emerald green (gentle flow)
  medium: '#06b6d4', // cyan (steady cached throughput)
  high: '#f97316', // orange (burst surge / high traffic)
};

export const FLOW_RATE_WIDTHS: Record<FlowRate, number> = {
  low: 2,
  medium: 2.8,
  high: 3.5,
};

/**
 * Safely updates or removes style key-value pairs in an mxGraph style string.
 * Completely eliminates regex replacement bugs, duplicate keys, and syntax corruption.
 */
export function setCellStyleAttributes(
  style: string,
  attrs: Record<string, string | number | null | undefined>
): string {
  const parts = (style || '')
    .split(';')
    .map((s) => s.trim())
    .filter(Boolean);

  const styleMap = new Map<string, string>();
  for (const part of parts) {
    const eqIdx = part.indexOf('=');
    if (eqIdx >= 0) {
      styleMap.set(part.substring(0, eqIdx).trim(), part.substring(eqIdx + 1).trim());
    } else {
      styleMap.set(part, '');
    }
  }

  for (const [k, v] of Object.entries(attrs)) {
    if (v === null || v === undefined) {
      styleMap.delete(k);
    } else {
      styleMap.set(k, String(v));
    }
  }

  const result: string[] = [];
  for (const [k, v] of styleMap.entries()) {
    result.push(v !== '' ? `${k}=${v}` : k);
  }
  return result.join(';') + (result.length > 0 ? ';' : '');
}

/**
 * Standard global traffic simulation (retained for 100% backward compatibility).
 */
export function enableTrafficSimulation(
  xml: string,
  mode: SimulationMode = 'nominal'
): string {
  return applyAdvancedTrafficSimulation(xml, { mode });
}

/**
 * Advanced Traffic Simulator:
 * Supports:
 * 1. Global Simulation Modes (Nominal, Cache-Hit, Surge)
 * 2. Selective Node Click-to-Trace (animates only upstream/downstream flows for a chosen node)
 * 3. Flow Rate Segregation (Low / Medium / High RPS)
 * 4. User-customized live Edge Latency & RPS Badges
 * 5. Flow-Specific presentation highlighting
 */
export function applyAdvancedTrafficSimulation(
  xml: string,
  options: TrafficSimulationOptions
): string {
  if (!xml || (!xml.includes('<mxGraphModel') && !xml.includes('<diagram'))) {
    return xml;
  }

  const {
    mode = 'nominal',
    selectedNodeId,
    flowRate,
    showBadges = false,
    customMetrics = {},
    activeFlow,
    isWhatIfSurge = false,
  } = options;

  const parser = new DOMParser();
  const doc = parser.parseFromString(xml, 'text/xml');
  const allCells = Array.from(doc.querySelectorAll('mxCell'));
  const edgeCells = allCells.filter((c) => c.getAttribute('edge') === '1');
  const nodeCells = allCells.filter((c) => {
    const id = c.getAttribute('id') || '';
    const style = c.getAttribute('style') || '';
    return (
      c.getAttribute('vertex') === '1' &&
      id !== '0' &&
      id !== '1' &&
      !id.startsWith('datk_step_') &&
      !style.includes('datkStepBadge=1')
    );
  });

  // If What-If Surge Bottlenecks mode is active, evaluate bottlenecks
  const bottleneckFindings = isWhatIfSurge
    ? evaluateSurgeBottlenecks(xml, customMetrics)
    : [];
  const bottleneckEdgeSet = new Set(
    bottleneckFindings.map((b) => b.edgeId || `${b.sourceId}->${b.targetId}`)
  );

  const nodeLabelMap = new Map<string, string>();
  for (const node of nodeCells) {
    const id = node.getAttribute('id') || '';
    const rawVal =
      node.getAttribute('value') ||
      node.getAttribute('label') ||
      node.parentElement?.getAttribute('label') ||
      '';
    const clean = rawVal
      .replace(/<[^>]*>/g, '')
      .replace(/&#xa;/g, ' ')
      .replace(/[\r\n\t]+/g, ' ')
      .trim();
    nodeLabelMap.set(id, clean || 'Service');
  }

  // Determine active edge IDs if filtering by node or active flow
  let activeEdgeSet: Set<string> | null = null;

  if (activeFlow && activeFlow.nodeIds.length > 0) {
    activeEdgeSet = new Set<string>();
    const flowNodeSet = new Set(activeFlow.nodeIds);
    for (const edge of edgeCells) {
      const src = edge.getAttribute('source') || '';
      const tgt = edge.getAttribute('target') || '';
      const edgeId = edge.getAttribute('id') || '';
      if (flowNodeSet.has(src) && flowNodeSet.has(tgt)) {
        activeEdgeSet.add(edgeId);
      }
    }
  } else if (selectedNodeId && selectedNodeId !== 'all') {
    activeEdgeSet = new Set<string>();
    for (const edge of edgeCells) {
      const src = edge.getAttribute('source') || '';
      const tgt = edge.getAttribute('target') || '';
      const edgeId = edge.getAttribute('id') || '';
      if (src === selectedNodeId || tgt === selectedNodeId) {
        activeEdgeSet.add(edgeId);
      }
    }
  }

  // Compute active base color and width from flowRate or mode:
  // nominal / low -> #10b981 (emerald green)
  // cache_hit / medium -> #06b6d4 (cyan)
  // surge / high -> #f97316 (orange)
  const modeColors: Record<SimulationMode, string> = {
    nominal: '#10b981',
    cache_hit: '#06b6d4',
    surge: '#f97316',
  };
  const modeWidths: Record<SimulationMode, number> = {
    nominal: 2.0,
    cache_hit: 2.8,
    surge: 3.5,
  };

  const effectiveRate: FlowRate =
    flowRate || (mode === 'surge' ? 'high' : mode === 'cache_hit' ? 'medium' : 'low');
  const baseColor = FLOW_RATE_COLORS[effectiveRate] || modeColors[mode] || '#06b6d4';
  const baseWidth = FLOW_RATE_WIDTHS[effectiveRate] || modeWidths[mode] || 2.8;

  for (const edge of edgeCells) {
    const edgeId = edge.getAttribute('id') || '';
    const src = edge.getAttribute('source') || '';
    const tgt = edge.getAttribute('target') || '';
    const style = edge.getAttribute('style') || '';
    const metricKey = `${src}->${tgt}`;
    const custom = customMetrics[metricKey] || customMetrics[edgeId];

    // Determine if this edge is active in the current trace
    const isActiveEdge = activeEdgeSet === null || activeEdgeSet.has(edgeId);

    // Save original stroke color and width if not already preserved
    if (!edge.hasAttribute('data-orig-stroke')) {
      const origStrokeMatch = /strokeColor=([^;]+)/.exec(style);
      if (origStrokeMatch) {
        edge.setAttribute('data-orig-stroke', origStrokeMatch[1]);
      }
    }
    if (!edge.hasAttribute('data-orig-width')) {
      const origWidthMatch = /strokeWidth=([^;]+)/.exec(style);
      if (origWidthMatch) {
        edge.setAttribute('data-orig-width', origWidthMatch[1]);
      }
    }

    if (isActiveEdge) {
      // Check if this edge is flagged as a What-If Surge bottleneck
      const isBottleneck =
        isWhatIfSurge &&
        (bottleneckEdgeSet.has(edgeId) || bottleneckEdgeSet.has(metricKey));

      if (isBottleneck) {
        const finding = bottleneckFindings.find(
          (b) => b.edgeId === edgeId || `${b.sourceId}->${b.targetId}` === metricKey
        );
        // Saturated crimson alert color #ef4444, thick 4px pulsing stroke
        const bottleneckStyle = setCellStyleAttributes(style, {
          flowAnimation: 1,
          strokeColor: '#ef4444',
          strokeWidth: 4,
          opacity: 100,
        });
        edge.setAttribute('style', bottleneckStyle);

        if (showBadges || isWhatIfSurge) {
          if (!edge.hasAttribute('data-orig-val')) {
            edge.setAttribute('data-orig-val', edge.getAttribute('value') || '');
          }
          edge.setAttribute(
            'value',
            `[ ⚠️ BOTTLENECK: ${finding?.upstreamRps || '10k rps'} -> ${finding?.targetCapacityRps || '250 rps'} ]`
          );
        }
        continue;
      }

      // Determine color & width:
      // If user explicitly customized this edge, use custom intensity; otherwise use active baseColor / baseWidth
      const isCustomizedByUser = Boolean(custom?.isUserModified && custom?.intensity);
      const edgeColor = isCustomizedByUser
        ? FLOW_RATE_COLORS[custom!.intensity!]
        : baseColor;
      const edgeWidth = isCustomizedByUser
        ? FLOW_RATE_WIDTHS[custom!.intensity!]
        : baseWidth;

      const newStyle = setCellStyleAttributes(style, {
        flowAnimation: 1,
        strokeColor: edgeColor,
        strokeWidth: edgeWidth,
        opacity: 100,
      });
      edge.setAttribute('style', newStyle);

      // Apply live badge text if requested
      if (showBadges) {
        // Preserve original value if not already saved
        if (!edge.hasAttribute('data-orig-val')) {
          edge.setAttribute('data-orig-val', edge.getAttribute('value') || '');
        }

        const rps =
          custom?.rps ||
          (effectiveRate === 'high' ? '10k rps' : effectiveRate === 'medium' ? '1.2k rps' : '150 rps');
        const latency =
          custom?.latency ||
          (effectiveRate === 'high' ? '120ms' : effectiveRate === 'medium' ? '8ms' : '18ms');
        const badge = custom?.customBadgeText || `[ ${rps} • ${latency} ]`;

        edge.setAttribute('value', badge);
      }
    } else {
      // Dim inactive edges and strip flowAnimation so only the traced flow animates
      const dimmedStyle = setCellStyleAttributes(style, {
        flowAnimation: null,
        opacity: 20,
        strokeColor: '#94a3b8',
        strokeWidth: 1.5,
      });
      edge.setAttribute('style', dimmedStyle);
    }
  }

  const serializer = new XMLSerializer();
  return serializer.serializeToString(doc);
}

/**
 * Strips flowAnimation, restores original edge labels and styles cleanly.
 */
export function disableTrafficSimulation(xml: string): string {
  if (!xml || (!xml.includes('<mxGraphModel') && !xml.includes('<diagram'))) {
    return xml;
  }

  const parser = new DOMParser();
  const doc = parser.parseFromString(xml, 'text/xml');
  const edgeCells = Array.from(doc.querySelectorAll('mxCell[edge="1"]'));

  for (const edge of edgeCells) {
    const style = edge.getAttribute('style') || '';
    const origStroke = edge.getAttribute('data-orig-stroke');
    const origWidth = edge.getAttribute('data-orig-width');

    const cleanStyle = setCellStyleAttributes(style, {
      flowAnimation: null,
      strokeColor: origStroke || null,
      strokeWidth: origWidth || null,
      opacity: null,
    });
    edge.setAttribute('style', cleanStyle);

    if (edge.hasAttribute('data-orig-stroke')) edge.removeAttribute('data-orig-stroke');
    if (edge.hasAttribute('data-orig-width')) edge.removeAttribute('data-orig-width');

    // Restore original edge label if badges were applied
    if (edge.hasAttribute('data-orig-val')) {
      const origVal = edge.getAttribute('data-orig-val') || '';
      edge.setAttribute('value', origVal);
      edge.removeAttribute('data-orig-val');
    }
  }

  const serializer = new XMLSerializer();
  return serializer.serializeToString(doc);
}

/**
 * Extracts distinct architectural flows from the diagram topology.
 * Identifies:
 * 1. Client Ingress & Edge Routing
 * 2. Core Transactional & Microservice Processing
 * 3. Asynchronous Queue & Event Streaming
 * 4. Data Warehouse & Analytics Feedback
 */
export function extractDiagramFlows(xml: string): FlowPathDefinition[] {
  if (!xml || (!xml.includes('<mxGraphModel') && !xml.includes('<diagram'))) {
    return [];
  }

  const parser = new DOMParser();
  const doc = parser.parseFromString(xml, 'text/xml');
  const allCells = Array.from(doc.querySelectorAll('mxCell'));
  const edgeCells = allCells.filter((c) => c.getAttribute('edge') === '1');
  const nodeCells = allCells.filter((c) => {
    const id = c.getAttribute('id') || '';
    const style = c.getAttribute('style') || '';
    return (
      c.getAttribute('vertex') === '1' &&
      id !== '0' &&
      id !== '1' &&
      !id.startsWith('datk_step_') &&
      !style.includes('datkStepBadge=1')
    );
  });

  const nodeMap = new Map<string, { id: string; label: string; style: string }>();
  for (const node of nodeCells) {
    const id = node.getAttribute('id') || '';
    const rawVal =
      node.getAttribute('value') ||
      node.getAttribute('label') ||
      node.parentElement?.getAttribute('label') ||
      '';
    const clean = rawVal
      .replace(/<[^>]*>/g, '')
      .replace(/&#xa;/g, ' ')
      .replace(/[\r\n\t]+/g, ' ')
      .trim();
    nodeMap.set(id, {
      id,
      label: clean || 'Service',
      style: node.getAttribute('style') || '',
    });
  }

  const flows: FlowPathDefinition[] = [];

  // 0. Explicit Flow Step Labels Sequence (grouped by Flow Color if multiple independent flows exist)
  const stepAnnotations = extractFlowStepAnnotations(xml).filter((a) => Boolean(a.edgeId));
  if (stepAnnotations.length > 0) {
    const edgeById = new Map(edgeCells.map((e) => [e.getAttribute('id') || '', e]));
    const groups = new Map<string, typeof stepAnnotations>();
    for (const ann of stepAnnotations) {
      const key = ann.flowColor || 'blue';
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key)!.push(ann);
    }

    let groupIndex = 1;
    for (const [colorKey, groupAnns] of groups.entries()) {
      const labeledEdgeIds: string[] = [];
      const labeledNodeIds: string[] = [];
      const seenNodes = new Set<string>();

      for (const ann of groupAnns) {
        if (!ann.edgeId) continue;
        const edge = edgeById.get(ann.edgeId);
        if (!edge) continue;
        labeledEdgeIds.push(ann.edgeId);
        const src = edge.getAttribute('source') || '';
        const tgt = edge.getAttribute('target') || '';
        if (src && !seenNodes.has(src)) {
          seenNodes.add(src);
          labeledNodeIds.push(src);
        }
        if (tgt && !seenNodes.has(tgt)) {
          seenNodes.add(tgt);
          labeledNodeIds.push(tgt);
        }
      }

      if (labeledEdgeIds.length > 0) {
        flows.push({
          id: `flow_labeled_${colorKey}_${groupIndex}`,
          name:
            groups.size > 1
              ? `Labeled Flow ${groupIndex} (Steps 1 → ${groupAnns.length})`
              : `Labeled Data Flow (Steps 1 → ${groupAnns.length})`,
          description: groupAnns
            .slice(0, 5)
            .map((a) => `${a.stepNumber}. ${a.sourceLabel || ''} → ${a.targetLabel || ''}`)
            .join(' | '),
          nodeIds: labeledNodeIds,
          edgeIds: labeledEdgeIds,
          intensity: 'high',
        });
        groupIndex++;
      }
    }
  }

  // 1. Ingress & Edge Traffic Flow
  const ingressNodeIds: string[] = [];
  for (const [id, n] of nodeMap.entries()) {
    const l = n.label.toLowerCase();
    if (
      l.includes('client') ||
      l.includes('browser') ||
      l.includes('web') ||
      l.includes('waf') ||
      l.includes('gateway') ||
      l.includes('ingress') ||
      l.includes('mobile') ||
      l.includes('portal')
    ) {
      ingressNodeIds.push(id);
    }
  }

  if (ingressNodeIds.length > 0) {
    // Add direct targets of ingress nodes
    const extendedIngress = new Set(ingressNodeIds);
    for (const edge of edgeCells) {
      const src = edge.getAttribute('source') || '';
      const tgt = edge.getAttribute('target') || '';
      if (ingressNodeIds.includes(src) && nodeMap.has(tgt)) {
        extendedIngress.add(tgt);
      }
    }
    flows.push({
      id: 'flow_ingress',
      name: 'Client Ingress & Edge Security Flow',
      description: 'Incoming user requests traversing perimeter firewalls, API Gateways, and ingress proxies.',
      nodeIds: Array.from(extendedIngress),
      intensity: 'high',
    });
  }

  // 2. Core Service & Data Storage Flow
  const dbNodeIds: string[] = [];
  for (const [id, n] of nodeMap.entries()) {
    const l = n.label.toLowerCase();
    if (
      l.includes('dynamo') ||
      l.includes('postgres') ||
      l.includes('database') ||
      l.includes('db') ||
      l.includes('rds') ||
      l.includes('mongo') ||
      l.includes('redis') ||
      l.includes('cache')
    ) {
      dbNodeIds.push(id);
    }
  }

  if (dbNodeIds.length > 0) {
    const serviceDbFlow = new Set(dbNodeIds);
    for (const edge of edgeCells) {
      const src = edge.getAttribute('source') || '';
      const tgt = edge.getAttribute('target') || '';
      if (dbNodeIds.includes(tgt) && nodeMap.has(src)) {
        serviceDbFlow.add(src);
      }
    }
    flows.push({
      id: 'flow_service_db',
      name: 'Transactional Service & Database Flow',
      description: 'Synchronous service invocation and persistent database read/write queries.',
      nodeIds: Array.from(serviceDbFlow),
      intensity: 'medium',
    });
  }

  // 3. Asynchronous Queue & Event Pipeline
  const queueNodeIds: string[] = [];
  for (const [id, n] of nodeMap.entries()) {
    const l = n.label.toLowerCase();
    if (
      l.includes('kafka') ||
      l.includes('sqs') ||
      l.includes('topic') ||
      l.includes('queue') ||
      l.includes('eventbridge') ||
      l.includes('pubsub') ||
      l.includes('bus')
    ) {
      queueNodeIds.push(id);
    }
  }

  if (queueNodeIds.length > 0) {
    const asyncFlow = new Set(queueNodeIds);
    for (const edge of edgeCells) {
      const src = edge.getAttribute('source') || '';
      const tgt = edge.getAttribute('target') || '';
      if (queueNodeIds.includes(src) || queueNodeIds.includes(tgt)) {
        if (nodeMap.has(src)) asyncFlow.add(src);
        if (nodeMap.has(tgt)) asyncFlow.add(tgt);
      }
    }
    flows.push({
      id: 'flow_async_events',
      name: 'Asynchronous Event Streaming Pipeline',
      description: 'Decoupled event publishing to topics, streaming buffers, and message queues.',
      nodeIds: Array.from(asyncFlow),
      intensity: 'high',
    });
  }

  // 4. Analytics & Reporting / Feedback Flow
  const analyticsNodeIds: string[] = [];
  for (const [id, n] of nodeMap.entries()) {
    const l = n.label.toLowerCase();
    if (
      l.includes('snowflake') ||
      l.includes('bigquery') ||
      l.includes('analytics') ||
      l.includes('feedback') ||
      l.includes('crystal') ||
      l.includes('redemption')
    ) {
      analyticsNodeIds.push(id);
    }
  }

  if (analyticsNodeIds.length > 0) {
    const analyticsFlow = new Set(analyticsNodeIds);
    for (const edge of edgeCells) {
      const src = edge.getAttribute('source') || '';
      const tgt = edge.getAttribute('target') || '';
      if (analyticsNodeIds.includes(tgt) && nodeMap.has(src)) {
        analyticsFlow.add(src);
      }
    }
    flows.push({
      id: 'flow_analytics',
      name: 'Analytics & Redemption Feedback Loop',
      description: 'Downstream data synchronization, metrics aggregation, and data warehouse analytics.',
      nodeIds: Array.from(analyticsFlow),
      intensity: 'low',
    });
  }

  return flows;
}

/**
 * Extracts all connected node-to-node edges from the diagram for metric customization.
 */
export function extractDiagramEdgesForMetrics(
  xml: string
): CustomEdgeMetric[] {
  if (!xml || (!xml.includes('<mxGraphModel') && !xml.includes('<diagram'))) {
    return [];
  }

  const parser = new DOMParser();
  const doc = parser.parseFromString(xml, 'text/xml');
  const allCells = Array.from(doc.querySelectorAll('mxCell'));
  const edgeCells = allCells.filter((c) => c.getAttribute('edge') === '1');
  const nodeCells = allCells.filter((c) => {
    const id = c.getAttribute('id') || '';
    const style = c.getAttribute('style') || '';
    return (
      c.getAttribute('vertex') === '1' &&
      id !== '0' &&
      id !== '1' &&
      !id.startsWith('datk_step_') &&
      !style.includes('datkStepBadge=1')
    );
  });

  const nodeMap = new Map<string, string>();
  for (const node of nodeCells) {
    const id = node.getAttribute('id') || '';
    const rawVal =
      node.getAttribute('value') ||
      node.getAttribute('label') ||
      node.parentElement?.getAttribute('label') ||
      '';
    const clean = rawVal
      .replace(/<[^>]*>/g, '')
      .replace(/&#xa;/g, ' ')
      .replace(/[\r\n\t]+/g, ' ')
      .trim();
    nodeMap.set(id, clean || 'Component');
  }

  const result: CustomEdgeMetric[] = [];
  for (const edge of edgeCells) {
    const edgeId = edge.getAttribute('id') || '';
    const src = edge.getAttribute('source') || '';
    const tgt = edge.getAttribute('target') || '';
    if (!src || !tgt) continue;

    const srcLabel = nodeMap.get(src) || src;
    const tgtLabel = nodeMap.get(tgt) || tgt;

    // Sensible defaults based on component names (user can edit 100% of these)
    let defaultRps = '500 rps';
    let defaultLatency = '16ms';
    let defaultIntensity: FlowRate = 'medium';

    const tgtLower = tgtLabel.toLowerCase();
    if (tgtLower.includes('cache') || tgtLower.includes('redis')) {
      defaultRps = '2.5k rps';
      defaultLatency = '3ms';
      defaultIntensity = 'medium';
    } else if (tgtLower.includes('dynamo') || tgtLower.includes('postgres') || tgtLower.includes('db')) {
      defaultRps = '1.8k rps';
      defaultLatency = '14ms';
      defaultIntensity = 'medium';
    } else if (tgtLower.includes('kafka') || tgtLower.includes('queue') || tgtLower.includes('topic')) {
      defaultRps = '8.5k rps';
      defaultLatency = '2ms';
      defaultIntensity = 'high';
    } else if (tgtLower.includes('snowflake') || tgtLower.includes('bigquery')) {
      defaultRps = '80 rps';
      defaultLatency = '450ms';
      defaultIntensity = 'low';
    }

    result.push({
      edgeId,
      sourceId: src,
      targetId: tgt,
      sourceLabel: srcLabel,
      targetLabel: tgtLabel,
      rps: defaultRps,
      latency: defaultLatency,
      errorRate: '0.01%',
      intensity: defaultIntensity,
    });
  }

  return result;
}

/**
 * Scenario-based What-If Surge Bottleneck Analyzer:
 * Detects upstream high-load traffic (>5k-10k RPS) pushing into un-cached, un-buffered, or rate-limited downstream targets.
 */
export function evaluateSurgeBottlenecks(
  xml: string,
  customMetrics: Record<string, CustomEdgeMetric> = {}
): SurgeBottleneckFinding[] {
  if (!xml || (!xml.includes('<mxGraphModel') && !xml.includes('<diagram'))) {
    return [];
  }

  const parser = new DOMParser();
  const doc = parser.parseFromString(xml, 'text/xml');
  const allCells = Array.from(doc.querySelectorAll('mxCell'));
  const edgeCells = allCells.filter((c) => c.getAttribute('edge') === '1');
  const nodeCells = allCells.filter((c) => {
    const id = c.getAttribute('id') || '';
    const style = c.getAttribute('style') || '';
    return (
      c.getAttribute('vertex') === '1' &&
      id !== '0' &&
      id !== '1' &&
      !id.startsWith('datk_step_') &&
      !style.includes('datkStepBadge=1')
    );
  });

  const nodeLabelMap = new Map<string, string>();
  for (const node of nodeCells) {
    const id = node.getAttribute('id') || '';
    const rawVal =
      node.getAttribute('value') ||
      node.getAttribute('label') ||
      node.parentElement?.getAttribute('label') ||
      '';
    const clean = rawVal
      .replace(/<[^>]*>/g, '')
      .replace(/&#xa;/g, ' ')
      .replace(/[\r\n\t]+/g, ' ')
      .trim();
    nodeLabelMap.set(id, clean || 'Component');
  }

  const findings: SurgeBottleneckFinding[] = [];

  for (const edge of edgeCells) {
    const edgeId = edge.getAttribute('id') || '';
    const src = edge.getAttribute('source') || '';
    const tgt = edge.getAttribute('target') || '';
    if (!src || !tgt) continue;

    const srcLabel = nodeLabelMap.get(src) || src;
    const tgtLabel = nodeLabelMap.get(tgt) || tgt;
    const srcLower = srcLabel.toLowerCase();
    const tgtLower = tgtLabel.toLowerCase();

    const metricKey = `${src}->${tgt}`;
    const custom = customMetrics[metricKey] || customMetrics[edgeId];

    // Case 1: Synchronous Writes Direct to Analytical Column Warehouse (Snowflake, BigQuery)
    if (
      tgtLower.includes('snowflake') ||
      tgtLower.includes('bigquery') ||
      tgtLower.includes('redshift') ||
      tgtLower.includes('synapse')
    ) {
      findings.push({
        edgeId,
        sourceId: src,
        targetId: tgt,
        sourceLabel: srcLabel,
        targetLabel: tgtLabel,
        severity: 'critical',
        upstreamRps: custom?.rps || '10,000 rps',
        targetCapacityRps: '120 rps max batch',
        expectedFailure: 'Columnar Warehouse lock contention, table micro-partition write stalls & 504 timeouts',
        mitigation: 'Decouple sync write with an asynchronous Kafka topic or Amazon SQS queue before batch ingestion',
      });
      continue;
    }

    // Case 2: Uncached Stateful Database Saturation under 10k RPS Surge
    const isDb =
      tgtLower.includes('database') ||
      tgtLower.includes('dynamo') ||
      tgtLower.includes('postgres') ||
      tgtLower.includes('mysql') ||
      tgtLower.includes('aurora') ||
      tgtLower.includes('mongodb');
    const isCacheOrQueue =
      srcLower.includes('cache') ||
      srcLower.includes('redis') ||
      srcLower.includes('memcached') ||
      srcLower.includes('dax') ||
      srcLower.includes('queue') ||
      srcLower.includes('kafka');

    if (isDb && !isCacheOrQueue) {
      findings.push({
        edgeId,
        sourceId: src,
        targetId: tgt,
        sourceLabel: srcLabel,
        targetLabel: tgtLabel,
        severity: 'critical',
        upstreamRps: custom?.rps || '10,000 rps',
        targetCapacityRps: '1,500 rps provisioned capacity',
        expectedFailure: 'Connection pool exhaustion, database worker thread starvation, and cascading 504 timeouts',
        mitigation: 'Insert a Redis / ElastiCache read-through cache layer and an RDS Proxy connection pooler',
      });
      continue;
    }

    // Case 3: Rate-Limited Third-Party or External Sync Service
    if (
      tgtLower.includes('payment') ||
      tgtLower.includes('stripe') ||
      tgtLower.includes('salesforce') ||
      tgtLower.includes('notification') ||
      tgtLower.includes('billing')
    ) {
      findings.push({
        edgeId,
        sourceId: src,
        targetId: tgt,
        sourceLabel: srcLabel,
        targetLabel: tgtLabel,
        severity: 'high',
        upstreamRps: custom?.rps || '10,000 rps',
        targetCapacityRps: '250 rps rate limit',
        expectedFailure: 'External HTTP 429 Too Many Requests rate-limiting and blocking caller thread pool',
        mitigation: 'Wrap synchronous call in an SQS buffer with circuit breaker and Dead Letter Queue (DLQ)',
      });
      continue;
    }

    // Case 4: User Explicitly Set High Latency
    if (custom?.isUserModified) {
      const latVal = parseInt(custom.latency, 10);
      if (latVal > 100) {
        findings.push({
          edgeId,
          sourceId: src,
          targetId: tgt,
          sourceLabel: srcLabel,
          targetLabel: tgtLabel,
          severity: 'medium',
          upstreamRps: custom.rps,
          targetCapacityRps: 'Elevated Latency Barrier',
          expectedFailure: `p99 latency spikes to ${custom.latency} under sustained high throughput`,
          mitigation: 'Scale consumer worker replica count or implement request hedging',
        });
      }
    }
  }

  return findings;
}
