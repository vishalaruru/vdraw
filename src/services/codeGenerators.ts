import { generateProductionTerraform, GenerateTerraformOptions } from './terraformGenerator';

export interface ParsedDiagramData {
  nodes: { id: string; label: string; shape?: string }[];
  edges: { source: string; target: string; label?: string }[];
}

export function parseXmlBasic(xml: string): ParsedDiagramData {
  const nodes: { id: string; label: string; shape?: string }[] = [];
  const edges: { source: string; target: string; label?: string }[] = [];

  const vertexRegex = /<mxCell[^>]*\bid="([^"]+)"[^>]*\bvalue="([^"]*)"[^>]*\bvertex="1"[^>]*>/g;
  let match;
  while ((match = vertexRegex.exec(xml)) !== null) {
    if (match[1] !== '0' && match[1] !== '1') {
      const cleanLabel = match[2].replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#xa;/g, ' ').replace(/\n/g, ' ');
      nodes.push({ id: match[1], label: cleanLabel || match[1] });
    }
  }

  const edgeRegex = /<mxCell[^>]*\bid="([^"]+)"[^>]*(?:\bvalue="([^"]*)")?[^>]*\bedge="1"[^>]*\bsource="([^"]+)"[^>]*\btarget="([^"]+)"/g;
  while ((match = edgeRegex.exec(xml)) !== null) {
    edges.push({
      source: match[3],
      target: match[4],
      label: match[2] || '',
    });
  }

  return { nodes, edges };
}

export function generateMermaidJs(xml: string): string {
  const { nodes, edges } = parseXmlBasic(xml);
  if (nodes.length === 0) return 'graph TD\n  Empty["(Empty Diagram)"]';

  let code = 'graph TD\n';
  const sanitize = (str: string) => str.replace(/[^a-zA-Z0-9_]/g, '_');

  for (const n of nodes) {
    const safeId = sanitize(n.id);
    const safeLabel = n.label.replace(/"/g, "'");
    code += `  ${safeId}["${safeLabel}"]\n`;
  }

  for (const e of edges) {
    const s = sanitize(e.source);
    const t = sanitize(e.target);
    if (e.label) {
      code += `  ${s} -->|"${e.label}"| ${t}\n`;
    } else {
      code += `  ${s} --> ${t}\n`;
    }
  }

  return code;
}

export function generateTerraform(xml: string, options?: Partial<GenerateTerraformOptions>): string {
  return generateProductionTerraform({ xml, ...options });
}

export function generateDockerCompose(xml: string): string {
  const { nodes } = parseXmlBasic(xml);
  if (nodes.length === 0) return '# No components found';

  let dc = `version: '3.8'\nservices:\n`;
  const sanitize = (str: string) => str.toLowerCase().replace(/[^a-z0-9_]/g, '_');

  let portCounter = 8080;
  for (const n of nodes) {
    const name = sanitize(n.label || n.id);
    const l = n.label.toLowerCase();

    if (l.includes('postgres') || l.includes('sql')) {
      dc += `  ${name}:\n    image: postgres:16-alpine\n    environment:\n      POSTGRES_DB: app_db\n      POSTGRES_PASSWORD: secret\n    ports:\n      - "5432:5432"\n\n`;
    } else if (l.includes('redis') || l.includes('cache')) {
      dc += `  ${name}:\n    image: redis:7-alpine\n    ports:\n      - "6379:6379"\n\n`;
    } else if (l.includes('kafka')) {
      dc += `  ${name}:\n    image: bitnami/kafka:latest\n    environment:\n      KAFKA_CFG_NODE_ID: 0\n      KAFKA_CFG_PROCESS_ROLES: controller,broker\n    ports:\n      - "9092:9092"\n\n`;
    } else {
      dc += `  ${name}:\n    build: .\n    container_name: ${name}\n    ports:\n      - "${portCounter}:${portCounter}"\n    environment:\n      NODE_ENV: production\n\n`;
      portCounter++;
    }
  }

  return dc;
}

