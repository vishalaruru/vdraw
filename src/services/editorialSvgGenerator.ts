import { extractTopologyFromXml, ParsedTopologyNode } from './architectureAuditor';
import { calculateArchitectureSla } from './slaLatencyCalculator';

export type EditorialTheme = 'editorial-light' | 'executive-dark' | 'warm-paper';

export interface EditorialSvgOptions {
  theme?: EditorialTheme;
  title?: string;
  subtitle?: string;
  highlightCriticalPath?: boolean;
}

export interface EditorialSvgResult {
  svg: string;
  title: string;
  pattern: string;
  nodeCount: number;
  edgeCount: number;
  compositeAvailability: number;
  slaTier: string;
}

interface ThemeTokens {
  bg: string;
  canvasBorder: string;
  headerBg: string;
  headerBorder: string;
  headerText: string;
  headerMuted: string;
  nodeBg: string;
  nodeBorder: string;
  nodeText: string;
  nodeMuted: string;
  nodeTypeBg: string;
  nodeTypeText: string;
  accent: string;
  accentBg: string;
  accentBorder: string;
  accentText: string;
  edgeColor: string;
  edgeLabelBg: string;
  edgeLabelText: string;
  gridDot: string;
}

const THEME_PALETTES: Record<EditorialTheme, ThemeTokens> = {
  'editorial-light': {
    bg: '#ffffff',
    canvasBorder: '#e4e4e7',
    headerBg: '#fafafa',
    headerBorder: '#e4e4e7',
    headerText: '#18181b',
    headerMuted: '#71717a',
    nodeBg: '#ffffff',
    nodeBorder: '#e4e4e7',
    nodeText: '#18181b',
    nodeMuted: '#71717a',
    nodeTypeBg: '#f4f4f5',
    nodeTypeText: '#52525b',
    accent: '#ea580c', // Coral / Burnt Tangerine (diagram-design hallmark)
    accentBg: '#fff7ed',
    accentBorder: '#fdba74',
    accentText: '#c2410c',
    edgeColor: '#a1a1aa',
    edgeLabelBg: '#f4f4f5',
    edgeLabelText: '#52525b',
    gridDot: '#f4f4f5',
  },
  'executive-dark': {
    bg: '#09090b',
    canvasBorder: '#27272a',
    headerBg: '#18181b',
    headerBorder: '#27272a',
    headerText: '#f4f4f5',
    headerMuted: '#a1a1aa',
    nodeBg: '#121215',
    nodeBorder: '#27272a',
    nodeText: '#fafafa',
    nodeMuted: '#a1a1aa',
    nodeTypeBg: '#27272a',
    nodeTypeText: '#d4d4d8',
    accent: '#f59e0b', // Electric Amber
    accentBg: '#271f0c',
    accentBorder: '#b45309',
    accentText: '#fbbf24',
    edgeColor: '#52525b',
    edgeLabelBg: '#18181b',
    edgeLabelText: '#a1a1aa',
    gridDot: '#18181b',
  },
  'warm-paper': {
    bg: '#fbfaf8',
    canvasBorder: '#e7e5e4',
    headerBg: '#f5f5f4',
    headerBorder: '#e7e5e4',
    headerText: '#292524',
    headerMuted: '#78716c',
    nodeBg: '#ffffff',
    nodeBorder: '#e7e5e4',
    nodeText: '#292524',
    nodeMuted: '#78716c',
    nodeTypeBg: '#f5f5f4',
    nodeTypeText: '#57534e',
    accent: '#c2410c', // Terracotta
    accentBg: '#fef6ee',
    accentBorder: '#ea580c',
    accentText: '#9a3412',
    edgeColor: '#a8a29e',
    edgeLabelBg: '#f5f5f4',
    edgeLabelText: '#57534e',
    gridDot: '#f0ede8',
  },
};

interface PlacedNode {
  node: ParsedTopologyNode;
  col: number;
  row: number;
  x: number;
  y: number;
  w: number;
  h: number;
  isFocal: boolean;
}

export function generateEditorialSvg(
  xml: string,
  options?: EditorialSvgOptions
): EditorialSvgResult {
  const topology = extractTopologyFromXml(xml);
  const sla = calculateArchitectureSla(topology);
  const themeKey = options?.theme || 'editorial-light';
  const tokens = THEME_PALETTES[themeKey] || THEME_PALETTES['editorial-light'];

  // Filter out pure container groups to focus on active architectural blocks
  const activeNodes = topology.nodes.filter(
    (n) => !n.isContainer && n.label.trim().length > 0
  );
  const displayNodes = activeNodes.length > 0 ? activeNodes : topology.nodes;

  const title =
    options?.title ||
    (displayNodes.length > 0
      ? `${displayNodes[0].label.replace(/[^a-zA-Z0-9 ]/g, '')} Enterprise Cloud Architecture`
      : 'Enterprise System Architecture');

  // Categorize nodes into 5 horizontal tiers (columns)
  // Col 0: Client & Entry (Clients, Web, Mobile, Users)
  // Col 1: Edge & Gateways (WAF, CloudFront, ALB, API Gateway)
  // Col 2: Core Compute (Microservices, EKS, Lambda, APIs)
  // Col 3: Storage & Messaging (Postgres, Dynamo, Redis, Kafka, SQS)
  // Col 4: Analytics & Sinks (Snowflake, BigQuery, Datadog, S3)
  const columns: ParsedTopologyNode[][] = [[], [], [], [], []];

  displayNodes.forEach((n) => {
    const l = n.label.toLowerCase();
    const t = n.type.toLowerCase();

    if (t === 'client' || l.includes('client') || l.includes('user') || l.includes('browser') || l.includes('mobile') || l.includes('app') || l.includes('frontend')) {
      columns[0].push(n);
    } else if (t === 'perimeter' || t === 'gateway' || l.includes('waf') || l.includes('gateway') || l.includes('alb') || l.includes('nlb') || l.includes('cdn') || l.includes('cloudfront') || l.includes('ingress')) {
      columns[1].push(n);
    } else if (t === 'database' || t === 'cache' || t === 'queue' || t === 'dlq' || l.includes('db') || l.includes('postgres') || l.includes('mysql') || l.includes('redis') || l.includes('dynamo') || l.includes('kafka') || l.includes('sqs')) {
      columns[3].push(n);
    } else if (l.includes('analytics') || l.includes('snowflake') || l.includes('lake') || l.includes('bigquery') || l.includes('datadog') || l.includes('cloudwatch') || l.includes('sink') || l.includes('s3') || l.includes('bucket')) {
      columns[4].push(n);
    } else {
      // Core compute
      columns[2].push(n);
    }
  });

  // Re-balance: if any column has 0 elements, condense
  const populatedCols = columns.map((col, idx) => ({ idx, nodes: col })).filter((c) => c.nodes.length > 0);
  const effectiveColCount = Math.max(populatedCols.length, 1);

  // Geometric layout parameters adhering to 4px grid (diagram-design)
  const nodeWidth = 200;
  const nodeHeight = 72;
  const colSpacing = 88;
  const rowSpacing = 36;
  const paddingX = 48;
  const headerHeight = 110;
  const footerHeight = 50;

  const maxRows = Math.max(...populatedCols.map((c) => c.nodes.length), 1);
  const canvasWidth = paddingX * 2 + effectiveColCount * nodeWidth + (effectiveColCount - 1) * colSpacing;
  const canvasHeight = headerHeight + maxRows * nodeHeight + (maxRows - 1) * rowSpacing + footerHeight + 48;

  // Place nodes on grid
  const nodePlacementMap = new Map<string, PlacedNode>();

  populatedCols.forEach((colGroup, colIndex) => {
    const x = paddingX + colIndex * (nodeWidth + colSpacing);
    const count = colGroup.nodes.length;
    // Vertically center columns with fewer items
    const colTotalHeight = count * nodeHeight + (count - 1) * rowSpacing;
    const availableHeight = maxRows * nodeHeight + (maxRows - 1) * rowSpacing;
    const startY = headerHeight + 24 + (availableHeight - colTotalHeight) / 2;

    colGroup.nodes.forEach((node, rowIndex) => {
      const y = startY + rowIndex * (nodeHeight + rowSpacing);
      // In diagram-design, focal accent is strictly limited to 1 or 2 core nodes
      const isFocal =
        colIndex === Math.floor(effectiveColCount / 2) && rowIndex === 0;

      const placed: PlacedNode = {
        node,
        col: colIndex,
        row: rowIndex,
        x,
        y,
        w: nodeWidth,
        h: nodeHeight,
        isFocal,
      };
      nodePlacementMap.set(node.id, placed);
      nodePlacementMap.set(node.label, placed);
    });
  });

  // Generate SVG Edges
  let edgePathsSvg = '';
  const renderedEdges = new Set<string>();

  topology.edges.forEach((edge) => {
    const src = nodePlacementMap.get(edge.source);
    const tgt = nodePlacementMap.get(edge.target);

    if (src && tgt && src.node.id !== tgt.node.id) {
      const edgeKey = `${src.node.id}->${tgt.node.id}`;
      if (renderedEdges.has(edgeKey)) return;
      renderedEdges.add(edgeKey);

      let x1 = 0;
      let y1 = 0;
      let x2 = 0;
      let y2 = 0;

      if (src.x < tgt.x) {
        // Left to right
        x1 = src.x + src.w;
        y1 = src.y + src.h / 2;
        x2 = tgt.x;
        y2 = tgt.y + tgt.h / 2;
      } else if (src.x > tgt.x) {
        // Right to left
        x1 = src.x;
        y1 = src.y + src.h / 2;
        x2 = tgt.x + tgt.w;
        y2 = tgt.y + tgt.h / 2;
      } else {
        // Same column (vertical)
        x1 = src.x + src.w / 2;
        y1 = src.y + src.h;
        x2 = tgt.x + tgt.w / 2;
        y2 = tgt.y;
      }

      // Smooth orthogonal / cubic bezier path without drop shadows
      const dx = Math.abs(x2 - x1) / 2;
      const pathD =
        src.col !== tgt.col
          ? `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`
          : `M ${x1} ${y1} L ${x2} ${y2}`;

      const cleanLabel = edge.label ? edge.label.replace(/<[^>]*>/g, '').trim() : '';

      edgePathsSvg += `
        <g class="diagram-edge">
          <path d="${pathD}" fill="none" stroke="${tokens.edgeColor}" stroke-width="1.25" stroke-dasharray="${src.col === tgt.col ? '4,4' : 'none'}" marker-end="url(#arrow-${themeKey})" />
          ${
            cleanLabel
              ? `
            <g transform="translate(${(x1 + x2) / 2}, ${(y1 + y2) / 2})">
              <rect x="-35" y="-10" width="70" height="20" rx="4" fill="${tokens.edgeLabelBg}" stroke="${tokens.canvasBorder}" stroke-width="0.75" />
              <text x="0" y="3.5" text-anchor="middle" font-family="ui-monospace, monospace" font-size="9" font-weight="600" fill="${tokens.edgeLabelText}">
                ${escapeXml(cleanLabel.slice(0, 14))}
              </text>
            </g>
          `
              : ''
          }
        </g>
      `;
    }
  });

  // Generate SVG Nodes
  let nodesSvg = '';
  nodePlacementMap.forEach((placed) => {
    const isFocal = placed.isFocal;
    const bg = isFocal ? tokens.accentBg : tokens.nodeBg;
    const border = isFocal ? tokens.accentBorder : tokens.nodeBorder;
    const textColor = isFocal ? tokens.accentText : tokens.nodeText;
    const typeLabel = placed.node.type ? placed.node.type.toUpperCase() : 'SERVICE';

    nodesSvg += `
      <g class="diagram-node" transform="translate(${placed.x}, ${placed.y})">
        <!-- Node Box: strictly NO drop shadow, clean hairline border -->
        <rect x="0" y="0" width="${placed.w}" height="${placed.h}" rx="6" fill="${bg}" stroke="${border}" stroke-width="${isFocal ? '1.5' : '1'}" />
        
        <!-- Subtle Top Identity Notch -->
        ${
          isFocal
            ? `<rect x="0" y="0" width="${placed.w}" height="3" rx="1.5" fill="${tokens.accent}" />`
            : ''
        }

        <!-- Type Tag Badge -->
        <rect x="12" y="12" width="${Math.min(typeLabel.length * 7 + 10, 80)}" height="15" rx="3" fill="${isFocal ? tokens.accentBorder + '30' : tokens.nodeTypeBg}" />
        <text x="17" y="23" font-family="ui-monospace, monospace" font-size="8.5" font-weight="700" letter-spacing="0.5" fill="${isFocal ? tokens.accent : tokens.nodeTypeText}">
          ${escapeXml(typeLabel)}
        </text>

        <!-- Node Label -->
        <text x="12" y="48" font-family="system-ui, -apple-system, sans-serif" font-size="12.5" font-weight="600" fill="${textColor}">
          ${escapeXml(placed.node.label.slice(0, 22))}
        </text>

        <!-- Status Dot / Metric indicator -->
        <circle cx="${placed.w - 16}" cy="20" r="3.5" fill="${isFocal ? tokens.accent : '#22c55e'}" />
      </g>
    `;
  });

  // Header and Footer Section
  const pattern = displayNodes.length >= 6 ? 'Event-Driven Microservices Grid' : 'Decoupled Cloud Service Mesh';
  const availabilityPct = sla.overallCompositeAvailability;
  const slaTier = sla.slaTier;

  const fullSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${canvasWidth} ${canvasHeight}" width="${canvasWidth}" height="${canvasHeight}">
    <defs>
      <!-- Arrowhead marker -->
      <marker id="arrow-${themeKey}" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
        <path d="M 0 1.5 L 8 5 L 0 8.5 z" fill="${tokens.edgeColor}" />
      </marker>
      <!-- Dot grid pattern -->
      <pattern id="grid-dots-${themeKey}" x="0" y="0" width="24" height="24" patternUnits="userSpaceOnUse">
        <circle cx="2" cy="2" r="1" fill="${tokens.gridDot}" />
      </pattern>
    </defs>

    <!-- Canvas Background -->
    <rect width="${canvasWidth}" height="${canvasHeight}" fill="${tokens.bg}" rx="12" stroke="${tokens.canvasBorder}" stroke-width="1" />
    <rect width="${canvasWidth}" height="${canvasHeight}" fill="url(#grid-dots-${themeKey})" rx="12" />

    <!-- Editorial Header (diagram-design style) -->
    <g transform="translate(${paddingX}, 28)">
      <!-- Category Tag -->
      <text x="0" y="0" font-family="ui-monospace, monospace" font-size="10" font-weight="700" letter-spacing="1.2" fill="${tokens.accent}">
        [ SYSTEM TOPOLOGY SPECIFICATION • EDITORIAL CARD ]
      </text>

      <!-- Main Headline -->
      <text x="0" y="26" font-family="system-ui, -apple-system, sans-serif" font-size="20" font-weight="700" fill="${tokens.headerText}">
        ${escapeXml(title)}
      </text>

      <!-- Subtitle & System Metric Badges -->
      <g transform="translate(0, 48)">
        <text x="0" y="0" font-family="system-ui, -apple-system, sans-serif" font-size="11.5" fill="${tokens.headerMuted}">
          Pattern: ${escapeXml(pattern)}  •  Nodes: ${displayNodes.length}  •  Connections: ${topology.edges.length}
        </text>

        <!-- Right-aligned SLA Pill -->
        <g transform="translate(${canvasWidth - paddingX * 2 - 180}, -14)">
          <rect width="180" height="24" rx="12" fill="${tokens.headerBg}" stroke="${tokens.headerBorder}" stroke-width="1" />
          <circle cx="12" cy="12" r="3.5" fill="#22c55e" />
          <text x="22" y="15.5" font-family="ui-monospace, monospace" font-size="10" font-weight="600" fill="${tokens.headerText}">
            SLA: ${availabilityPct}% (${slaTier})
          </text>
        </g>
      </g>

      <!-- Hairline Header Separator -->
      <line x1="0" y1="62" x2="${canvasWidth - paddingX * 2}" y2="62" stroke="${tokens.headerBorder}" stroke-width="1" />
    </g>

    <!-- Edges Layer -->
    <g class="edges-layer">
      ${edgePathsSvg}
    </g>

    <!-- Nodes Layer -->
    <g class="nodes-layer">
      ${nodesSvg}
    </g>

    <!-- Editorial Footer -->
    <g transform="translate(${paddingX}, ${canvasHeight - 20})">
      <line x1="0" y1="-12" x2="${canvasWidth - paddingX * 2}" y2="-12" stroke="${tokens.canvasBorder}" stroke-width="0.75" />
      <text x="0" y="0" font-family="ui-monospace, monospace" font-size="9" font-weight="500" fill="${tokens.headerMuted}">
        VISH.AL INTELLIGENT ARCHITECTURE STUDIO • EDITORIAL SYSTEM DESIGN SPECIFICATION
      </text>
      <text x="${canvasWidth - paddingX * 2}" y="0" text-anchor="end" font-family="ui-monospace, monospace" font-size="9" font-weight="600" fill="${tokens.accent}">
        ZERO-TRUST COMPLIANT • REPRODUCIBLE
      </text>
    </g>
  </svg>`;

  return {
    svg: fullSvg,
    title,
    pattern,
    nodeCount: displayNodes.length,
    edgeCount: topology.edges.length,
    compositeAvailability: availabilityPct,
    slaTier,
  };
}

function escapeXml(unsafe: string): string {
  return unsafe
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}
