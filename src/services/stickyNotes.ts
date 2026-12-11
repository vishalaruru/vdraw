export interface StickyNoteColor {
  id: string;
  name: string;
  fillColor: string;
  strokeColor: string;
  fontColor: string;
  badgeBg: string;
}

export const STICKY_COLORS: StickyNoteColor[] = [
  {
    id: 'yellow',
    name: 'Classic Yellow',
    fillColor: '#fef08a',
    strokeColor: '#eab308',
    fontColor: '#713f12',
    badgeBg: 'bg-yellow-300',
  },
  {
    id: 'green',
    name: 'Mint Green',
    fillColor: '#bbf7d0',
    strokeColor: '#22c55e',
    fontColor: '#14532d',
    badgeBg: 'bg-emerald-300',
  },
  {
    id: 'blue',
    name: 'Sky Blue',
    fillColor: '#bae6fd',
    strokeColor: '#0ea5e9',
    fontColor: '#0c4a6e',
    badgeBg: 'bg-sky-300',
  },
  {
    id: 'purple',
    name: 'Lavender Purple',
    fillColor: '#e9d5ff',
    strokeColor: '#a855f7',
    fontColor: '#581c87',
    badgeBg: 'bg-purple-300',
  },
  {
    id: 'peach',
    name: 'Warm Peach',
    fillColor: '#fed7aa',
    strokeColor: '#f97316',
    fontColor: '#7c2d12',
    badgeBg: 'bg-orange-300',
  },
  {
    id: 'rose',
    name: 'Soft Rose',
    fillColor: '#fbcfe8',
    strokeColor: '#ec4899',
    fontColor: '#831843',
    badgeBg: 'bg-pink-300',
  },
];

let stickyCounter = 0;

/**
 * Inserts zero-width break opportunities into long unbroken words (e.g. hashes, continuous test strings, URLs)
 * so that SVG and HTML text engines wrap them cleanly inside the container bounds.
 */
export function insertSoftBreaks(str: string, maxLen = 16): string {
  return str.replace(new RegExp(`([^\\s\\n]{${maxLen}})`, 'g'), '$1\u200B');
}

/**
 * Builds the exact mxGraph style for a realistic folded sticky note
 * with strict word-wrapping, overflow containment, and padded boundaries.
 */
export function getStickyNoteStyle(color: StickyNoteColor): string {
  return [
    'shape=note',
    'whiteSpace=wrap',
    'html=1',
    'overflow=hidden',
    'size=16',
    'dropShadow=1',
    'align=left',
    'verticalAlign=top',
    'spacing=10',
    'spacingTop=10',
    'spacingRight=22',
    'spacingLeft=10',
    'spacingBottom=10',
    'fontFamily=Architects Daughter, Comic Sans MS, cursive, sans-serif',
    'fontSize=12',
    `fillColor=${color.fillColor}`,
    `strokeColor=${color.strokeColor}`,
    `fontColor=${color.fontColor}`,
    'strokeWidth=1.5',
    'rounded=0',
  ].join(';');
}

export interface InjectStickyNoteResult {
  updatedXml: string;
  cellId: string;
  singleCellXml: string;
}

/**
 * Injects a new Sticky Note cell directly into the active diagram XML's <root>,
 * ensuring it lives inside the CURRENT diagram canvas and exports cleanly.
 */
export function injectStickyNoteIntoCurrentXml(
  currentXml: string,
  color: StickyNoteColor,
  text: string = 'Note: Double-click to write review feedback...'
): InjectStickyNoteResult {
  stickyCounter++;
  const cellId = `sticky_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;

  // Smart placement: find existing node positions to place sticky note conveniently adjacent
  let targetX = 320;
  let targetY = 160;

  try {
    const geoRegex = /<mxGeometry[^>]*\bx="(\d+)"[^>]*\by="(\d+)"/g;
    let match;
    let minX = Infinity;
    let minY = Infinity;
    let count = 0;

    while ((match = geoRegex.exec(currentXml)) !== null) {
      const x = parseInt(match[1], 10);
      const y = parseInt(match[2], 10);
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      count++;
    }

    if (count > 0 && isFinite(minX) && isFinite(minY)) {
      // Place near top-left of diagram but slightly offset, staggered
      targetX = Math.max(40, minX + 20 + (stickyCounter % 5) * 35);
      targetY = Math.max(40, minY - 150 + (stickyCounter % 5) * 25);
    } else {
      targetX = 260 + (stickyCounter % 6) * 35;
      targetY = 180 + (stickyCounter % 6) * 30;
    }
  } catch {
    targetX = 260 + (stickyCounter % 6) * 35;
    targetY = 180 + (stickyCounter % 6) * 30;
  }

  const rawLines = text.split('\n');
  let estimatedLines = 0;
  for (const line of rawLines) {
    // Each line in a ~190px sticky note holds ~18-22 chars at 12px
    estimatedLines += Math.max(1, Math.ceil((line.trim().length || 1) / 20));
  }
  const maxLineLen = Math.max(...rawLines.map((l) => l.length), 0);
  const noteWidth = Math.max(180, Math.min(260, maxLineLen > 24 ? 200 : 180));
  const noteHeight = Math.max(150, Math.min(360, estimatedLines * 20 + 36));

  const style = getStickyNoteStyle(color);

  // 1. Insert zero-width spaces into continuous unbroken words (>16 chars)
  const safeText = insertSoftBreaks(text.trim() || 'Note: Double-click to write review feedback...');

  // 2. XML escape text and replace line breaks with &lt;br/&gt;
  const escapedInner = safeText
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/\n/g, '&lt;br/&gt;');

  // 3. Wrap in a CSS-styled container that forces word-break and prevents mxGraph from collapsing
  const htmlValue = `&lt;div style=&quot;box-sizing:border-box;width:100%;max-width:100%;word-break:break-word;overflow-wrap:anywhere;white-space:normal;background-color:rgba(0,0,0,0);line-height:1.35;font-family:Architects Daughter, Comic Sans MS, cursive, sans-serif;font-size:12px;color:${color.fontColor};&quot;&gt;${escapedInner}&lt;/div&gt;`;

  const stickyCellXml = `        <mxCell id="${cellId}" value="${htmlValue}" style="${style}" vertex="1" parent="1">
          <mxGeometry x="${targetX}" y="${targetY}" width="${noteWidth}" height="${noteHeight}" as="geometry" />
        </mxCell>`;

  // Extract active diagram name and id to keep tabs identical when merging
  const diagMatch = /<diagram\s+name="([^"]*)"\s+id="([^"]*)"/i.exec(currentXml);
  const diagramName = diagMatch ? diagMatch[1] : 'Infinite-Canvas';
  const diagramId = diagMatch ? diagMatch[2] : 'infinite-page';

  const singleCellXml = `<mxfile host="Electron" version="24.0.0">
  <diagram name="${diagramName}" id="${diagramId}">
    <mxGraphModel dx="1600" dy="1000" grid="1" gridSize="10" guides="1" page="0">
      <root>
        <mxCell id="0" />
        <mxCell id="1" parent="0" />
${stickyCellXml}
      </root>
    </mxGraphModel>
  </diagram>
</mxfile>`;

  if (currentXml.includes('</root>')) {
    const updatedXml = currentXml.replace('</root>', `${stickyCellXml}\n      </root>`);
    return { updatedXml, cellId, singleCellXml };
  }

  // Fallback if empty root
  const baseXml = `<mxfile host="Electron" version="24.0.0">
  <diagram name="${diagramName}" id="${diagramId}">
    <mxGraphModel dx="1600" dy="1000" grid="1" gridSize="10" guides="1" page="0">
      <root>
        <mxCell id="0" />
        <mxCell id="1" parent="0" />
${stickyCellXml}
      </root>
    </mxGraphModel>
  </diagram>
</mxfile>`;
  return { updatedXml: baseXml, cellId, singleCellXml };
}
