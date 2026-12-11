import { extractTopologyFromXml } from './architectureAuditor';

export type PatternId = 'add_waf' | 'add_dlq' | 'add_redis_cache';

export interface MissingPatternSuggestion {
  id: PatternId;
  title: string;
  category: 'Security' | 'Resilience' | 'Performance';
  description: string;
  targetNodeLabel: string;
}

export function detectMissingPatterns(xml: string): MissingPatternSuggestion[] {
  const topology = extractTopologyFromXml(xml);
  const nodes = topology.nodes.filter((n) => !n.isContainer && n.type !== 'container');
  const suggestions: MissingPatternSuggestion[] = [];

  const hasWaf = nodes.some((n) => /\bwaf(?:v2)?\b/i.test(n.label));
  const edgeNode = nodes.find((n) => n.type === 'gateway' || n.type === 'perimeter' || /api gateway|alb|load balancer/i.test(n.label));
  if (!hasWaf && edgeNode) {
    suggestions.push({
      id: 'add_waf',
      title: 'Insert AWS WAFv2 Edge Shield',
      category: 'Security',
      description: `Protects [${edgeNode.label}] against L7 DDoS, SQLi, and rate-limit abuse.`,
      targetNodeLabel: edgeNode.label,
    });
  }

  const hasDlq = nodes.some((n) => /\bdlq\b|dead letter/i.test(n.label));
  const queueNode = nodes.find((n) => n.type === 'queue' || /kafka|msk|sqs|sns|topic/i.test(n.label));
  if (!hasDlq && queueNode) {
    suggestions.push({
      id: 'add_dlq',
      title: 'Attach Dead Letter Queue (DLQ)',
      category: 'Resilience',
      description: `Captures poison-pill messages failing processing from [${queueNode.label}].`,
      targetNodeLabel: queueNode.label,
    });
  }

  const hasCache = nodes.some((n) => /redis|elasticache|memcached|cache/i.test(n.label));
  const dbNode = nodes.find((n) => n.type === 'database' || /aurora|postgres|mysql|rds|dynamo/i.test(n.label));
  if (!hasCache && dbNode) {
    suggestions.push({
      id: 'add_redis_cache',
      title: 'Add ElastiCache Redis Cache-Aside',
      category: 'Performance',
      description: `Offloads hot read queries from [${dbNode.label}] and cuts P95 latency.`,
      targetNodeLabel: dbNode.label,
    });
  }

  return suggestions;
}

export function injectArchitecturalPattern(
  xml: string,
  patternId: PatternId
): { xml: string; addedLabel: string } {
  const topology = extractTopologyFromXml(xml);
  const nodes = topology.nodes.filter((n) => !n.isContainer && n.type !== 'container');

  // Find max numeric mxCell id to avoid collisions
  const idMatches = Array.from(xml.matchAll(/\bid="(\d+)"/g)).map((m) => Number(m[1]));
  let nextId = (idMatches.length > 0 ? Math.max(...idMatches) : 100) + 1;

  let target = nodes[0];
  let newLabel = 'Component';
  let style = 'rounded=1;whiteSpace=wrap;html=1;fillColor=#0284C7;strokeColor=#0369A1;fontColor=#ffffff;shadow=1;';
  let edgeLabel = 'Protected Flow';
  let edgeColor = '#0284C7';
  let dx = -210;
  let dy = 0;

  if (patternId === 'add_waf') {
    target =
      nodes.find((n) => n.type === 'gateway' || n.type === 'perimeter' || /api gateway|alb/i.test(n.label)) ||
      nodes[0];
    newLabel = 'AWS WAFv2&lt;br/&gt;&lt;i&gt;[DDoS &amp; SQLi Shield]&lt;/i&gt;';
    style = 'rounded=1;whiteSpace=wrap;html=1;fillColor=#D97706;strokeColor=#B45309;fontColor=#ffffff;shadow=1;';
    edgeLabel = 'Inspected HTTPS';
    edgeColor = '#D97706';
    dx = -210;
    dy = 0;
  } else if (patternId === 'add_dlq') {
    target =
      nodes.find((n) => n.type === 'queue' || /kafka|msk|sqs|sns|topic/i.test(n.label)) ||
      nodes[0];
    newLabel = 'Dead Letter Queue (DLQ)&lt;br/&gt;&lt;i&gt;[Retention: 14 Days]&lt;/i&gt;';
    style = 'shape=process;whiteSpace=wrap;html=1;backgroundOutline=1;fillColor=#DC2626;strokeColor=#B91C1C;fontColor=#ffffff;shadow=1;';
    edgeLabel = 'Failed Retries';
    edgeColor = '#DC2626';
    dx = 0;
    dy = 130;
  } else {
    target =
      nodes.find((n) => n.type === 'database' || /aurora|postgres|mysql|rds|dynamo/i.test(n.label)) ||
      nodes[0];
    newLabel = 'ElastiCache Redis&lt;br/&gt;&lt;i&gt;[Sub-ms Cache-Aside]&lt;/i&gt;';
    style = 'shape=cylinder3;whiteSpace=wrap;html=1;boundedLbl=1;backgroundOutline=1;size=10;fillColor=#059669;strokeColor=#047857;fontColor=#ffffff;shadow=1;';
    edgeLabel = 'Cache Miss';
    edgeColor = '#059669';
    dx = -210;
    dy = 110;
  }

  if (!target) {
    return { xml, addedLabel: 'No target node found' };
  }

  const x = Math.max(20, (target.x ?? 260) + dx);
  const y = Math.max(20, (target.y ?? 120) + dy);
  const nodeId = nextId++;
  const edgeId = nextId++;

  const newCells = `
        <mxCell id="${nodeId}" value="&lt;b&gt;${newLabel}&lt;/b&gt;" style="${style}" vertex="1" parent="1">
          <mxGeometry x="${x}" y="${y}" width="170" height="65" as="geometry" />
        </mxCell>
        <mxCell id="${edgeId}" value="${edgeLabel}" style="edgeStyle=orthogonalEdgeStyle;rounded=1;strokeColor=${edgeColor};strokeWidth=2;fontSize=10;" edge="1" parent="1" source="${patternId === 'add_dlq' ? target.id : nodeId}" target="${patternId === 'add_dlq' ? nodeId : target.id}">
          <mxGeometry relative="1" as="geometry" />
        </mxCell>`;

  const updatedXml = xml.replace('</root>', `${newCells}\n      </root>`);
  return {
    xml: updatedXml,
    addedLabel: newLabel.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim(),
  };
}
