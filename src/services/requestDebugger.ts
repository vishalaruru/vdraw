import { extractTopologyFromXml, ParsedTopologyNode } from './architectureAuditor';
import { inferComponentSlaProfile } from './slaLatencyCalculator';

export interface DebugHop {
  step: number;
  nodeId: string;
  label: string;
  type: string;
  protocol: string;
  authCheck: string;
  hopP95Ms: number;
  cumulativeP95Ms: number;
  failureFallback: string;
}

export interface RequestTraceResult {
  hops: DebugHop[];
  totalP95Ms: number;
}

export function traceRequestHops(xml: string): RequestTraceResult {
  const topology = extractTopologyFromXml(xml);
  const nodes = topology.nodes.filter((n) => !n.isContainer && n.type !== 'container');
  if (nodes.length === 0) {
    return { hops: [], totalP95Ms: 0 };
  }

  const nodeMap = new Map<string, ParsedTopologyNode>();
  nodes.forEach((n) => nodeMap.set(n.id, n));

  const outgoing = new Map<string, { target: string; label: string }[]>();
  const inDegree = new Map<string, number>();
  nodes.forEach((n) => inDegree.set(n.id, 0));

  topology.edges.forEach((e) => {
    if (!nodeMap.has(e.source) || !nodeMap.has(e.target)) return;
    if (!outgoing.has(e.source)) outgoing.set(e.source, []);
    outgoing.get(e.source)!.push({ target: e.target, label: e.label });
    inDegree.set(e.target, (inDegree.get(e.target) || 0) + 1);
  });

  // Start at actor/client/gateway or any root with inDegree 0
  const startNode =
    nodes.find((n) => (inDegree.get(n.id) || 0) === 0 && (n.type === 'actor' || n.type === 'gateway')) ||
    nodes.find((n) => (inDegree.get(n.id) || 0) === 0) ||
    nodes[0];

  // BFS/DFS ordered walk (bounded to avoid cycles)
  const visited = new Set<string>();
  const ordered: { node: ParsedTopologyNode; viaEdge: string }[] = [];
  const queue: { id: string; viaEdge: string }[] = [{ id: startNode.id, viaEdge: 'HTTPS / Entry' }];

  while (queue.length > 0 && ordered.length < 15) {
    const curr = queue.shift()!;
    if (visited.has(curr.id)) continue;
    visited.add(curr.id);
    const node = nodeMap.get(curr.id);
    if (!node) continue;
    ordered.push({ node, viaEdge: curr.viaEdge });

    const nextEdges = outgoing.get(curr.id) || [];
    nextEdges.forEach((edge) => {
      if (!visited.has(edge.target)) {
        queue.push({ id: edge.target, viaEdge: edge.label || 'Internal RPC' });
      }
    });
  }

  let cumulative = 0;
  const hops: DebugHop[] = ordered.map(({ node, viaEdge }, idx) => {
    const profile = inferComponentSlaProfile(node.label, node.type);
    cumulative += profile.latencyP95Ms;
    const l = node.label.toLowerCase();

    let authCheck = 'Internal mTLS / IAM Role';
    if (node.type === 'actor' || /user|client|browser|ios|android/i.test(l)) {
      authCheck = 'OAuth 2.1 PKCE + Bearer JWT';
    } else if (node.type === 'gateway' || /gateway|alb|waf/i.test(l)) {
      authCheck = 'TLS 1.3 Termination + RS256 JWT Check';
    } else if (node.type === 'database' || /dynamo|aurora|postgres|rds/i.test(l)) {
      authCheck = 'VPC Private Endpoint + IAM / KMS';
    } else if (/evergent|stripe|partner|external/i.test(l)) {
      authCheck = 'OAuth Client Credentials + Mutual TLS';
    }

    let failureFallback = 'Return 503 with exponential backoff retry';
    if (node.type === 'database') {
      failureFallback = 'Serve stale read from cache or fail-over to Multi-AZ replica';
    } else if (node.type === 'queue' || /kafka|sqs/i.test(l)) {
      failureFallback = 'Buffer locally & route poison pills to Dead Letter Queue (DLQ)';
    } else if (/evergent|stripe|partner|external/i.test(l)) {
      failureFallback = 'Trip Circuit Breaker OPEN & degrade gracefully';
    }

    return {
      step: idx + 1,
      nodeId: node.id,
      label: node.label,
      type: node.type,
      protocol: viaEdge || 'HTTPS / gRPC',
      authCheck,
      hopP95Ms: profile.latencyP95Ms,
      cumulativeP95Ms: cumulative,
      failureFallback,
    };
  });

  return { hops, totalP95Ms: cumulative };
}

export function highlightDebugHopXml(xml: string, activeNodeId: string): string {
  return xml.replace(
    /(<mxCell[^>]*\bid="([^"]+)"[^>]*\bstyle=")([^"]*)(")/g,
    (whole, prefix, id, style, suffix) => {
      if (id !== activeNodeId) return whole;
      let cleanStyle = style
        .replace(/strokeColor=[^;]+;?/g, '')
        .replace(/strokeWidth=[^;]+;?/g, '');
      if (!cleanStyle.endsWith(';') && cleanStyle.length > 0) cleanStyle += ';';
      return `${prefix}${cleanStyle}strokeColor=#4F46E5;strokeWidth=4;${suffix}`;
    }
  );
}
