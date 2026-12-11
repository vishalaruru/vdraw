import { DiagramNode } from '../../types/diagram';

export interface ArchitectureClassification {
  actors: DiagramNode[];
  ingresses: DiagramNode[];
  services: DiagramNode[];
  topics: DiagramNode[];
  databases: DiagramNode[];
  externals: DiagramNode[];
}

export function classifyNodes(nodes: DiagramNode[]): ArchitectureClassification {
  const actors: DiagramNode[] = [];
  const ingresses: DiagramNode[] = [];
  const services: DiagramNode[] = [];
  const topics: DiagramNode[] = [];
  const databases: DiagramNode[] = [];
  const externals: DiagramNode[] = [];

  for (const node of nodes) {
    const rawLabel = node.label || '';
    // Skip boundary / tier / cluster / container swimlanes so they don't become microservices
    const isContainer =
      node.shape === 'container' ||
      /boundary|tier|cluster|vpc|subnet|cloud platform|storage & persistence|event streaming|application microservices/i.test(rawLabel);
    if (isContainer) continue;

    // Clean label: remove bracketed subtitles like [Container: ...] or [Single-Page App ...], HTML tags, etc.
    let cleanLabel = rawLabel
      .replace(/<[^>]*>/g, '')
      .replace(/\[[^\]]*\]/g, '')
      .replace(/\s+/g, ' ')
      .trim();

    if (!cleanLabel) {
      cleanLabel = rawLabel.split('\n')[0].replace(/<[^>]*>/g, '').trim() || 'Component';
    }

    const cleanNode: DiagramNode = { ...node, label: cleanLabel };
    const l = cleanLabel.toLowerCase();
    const s = cleanNode.shape;

    if (
      s === 'actor' ||
      l.includes('user') ||
      l.includes('client') ||
      l.includes('browser') ||
      l.includes('ios') ||
      l.includes('android') ||
      l.includes('customer') ||
      l.includes('fe -') ||
      l.includes('frontend')
    ) {
      actors.push(cleanNode);
    } else if (
      l.includes('gateway') ||
      l.includes('route 53') ||
      l.includes('route53') ||
      l.includes('dns') ||
      l.includes('alb') ||
      l.includes('load balancer') ||
      l.includes('waf') ||
      l.includes('cloudfront') ||
      l.includes('cdn') ||
      l.includes('ingress')
    ) {
      ingresses.push(cleanNode);
    } else if (
      l.includes('kafka') ||
      l.includes('topic') ||
      l.includes('sqs') ||
      l.includes('sns') ||
      l.includes('eventbridge') ||
      l.includes('queue') ||
      l.includes('event') ||
      l.includes('stream')
    ) {
      topics.push(cleanNode);
    } else if (
      s === 'cylinder' ||
      l.includes('db') ||
      l.includes('database') ||
      l.includes('dynamo') ||
      l.includes('aurora') ||
      l.includes('postgres') ||
      l.includes('mysql') ||
      l.includes('snowflake') ||
      l.includes('redis') ||
      l.includes('cache') ||
      l.includes('s3')
    ) {
      databases.push(cleanNode);
    } else if (
      l.includes('stripe') ||
      l.includes('evergent') ||
      l.includes('paypal') ||
      l.includes('salesforce') ||
      l.includes('auth0') ||
      l.includes('okta') ||
      l.includes('vendor') ||
      l.includes('saas') ||
      l.includes('third party') ||
      l.includes('external')
    ) {
      externals.push(cleanNode);
    } else {
      services.push(cleanNode);
    }
  }

  if (actors.length === 0) {
    actors.push({
      id: 'actor_default',
      label: 'End User / Subscriber',
      shape: 'actor',
      x: 100,
      y: 100,
      width: 60,
      height: 80,
    });
  }
  if (services.length === 0 && ingresses.length === 0) {
    services.push({
      id: 'service_default',
      label: 'Core Application Service',
      shape: 'rounded',
      x: 350,
      y: 100,
      width: 140,
      height: 60,
    });
  }

  return { actors, ingresses, services, topics, databases, externals };
}

/**
 * 1. C4 Level 1 (System Context) - Flowchart TD (Beautiful Mermaid Compatible)
 */
export function wrapInMxfile(title: string, cellsXml: string): string {
  const cleanTitle = (title || 'Architecture Lens').replace(/[<>&"']/g, '');
  const diagramId = 'lens_' + Math.random().toString(36).substring(2, 9);
  return `<mxfile host="Electron" modified="${new Date().toISOString()}" agent="DATK/ArchitectureLens" version="24.0.0">
  <diagram name="${cleanTitle}" id="${diagramId}">
    <mxGraphModel dx="1600" dy="1000" grid="1" gridSize="10" guides="1" tooltips="1" connect="1" arrows="1" fold="1" page="0" pageScale="1" pageWidth="0" pageHeight="0" background="#ffffff" scrollbars="1">
      <root>
        <mxCell id="0" />
        <mxCell id="1" parent="0" />
${cellsXml}
      </root>
    </mxGraphModel>
  </diagram>
</mxfile>`;
}
