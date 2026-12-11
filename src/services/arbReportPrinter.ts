import { extractTopologyFromXml } from './architectureAuditor';
import { calculateDeterministicCost } from './costEstimator';
import { calculateArchitectureSla } from './slaLatencyCalculator';
import { generateMadrDocument } from './madrGenerator';
import { generateCanvasHeatmap } from './canvasHeatmap';

function escHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function buildArbSignOffHtml(xml: string): string {
  const topology = extractTopologyFromXml(xml);
  const cost = calculateDeterministicCost(topology, 'aws', 'eu-west-1', 'prod', 'on_demand', true);
  const sla = calculateArchitectureSla(topology);
  const sec = generateCanvasHeatmap(xml, 'security');
  const madr = generateMadrDocument(xml);

  const components = topology.nodes.filter((n) => !n.isContainer && n.type !== 'container');

  const componentRows = components
    .map(
      (c) =>
        `<tr><td><strong>${escHtml(c.label)}</strong></td><td>${escHtml(c.type)}</td></tr>`
    )
    .join('');

  const adrBlocks = madr.records
    .map(
      (r) => `
      <div class="adr-card">
        <div class="adr-head"><span>${escHtml(r.id)}: ${escHtml(r.title)}</span><span class="badge">${escHtml(r.status)}</span></div>
        <p>${escHtml(r.context)}</p>
        <p><strong>Outcome:</strong> ${escHtml(r.outcome)}</p>
      </div>`
    )
    .join('');

  const secWarnCount = sec.scores.filter((s) => s.tier !== 'low').length;

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>ARB Sign-Off Pack — ${escHtml(madr.systemTitle)}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #0f172a; max-width: 960px; margin: 32px auto; padding: 0 24px; line-height: 1.5; }
    header { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 2px solid #e2e8f0; padding-bottom: 16px; margin-bottom: 24px; }
    h1 { margin: 0; font-size: 22px; }
    .meta { font-size: 12px; color: #64748b; }
    .kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin-bottom: 24px; }
    .kpi { border: 1px solid #e2e8f0; border-radius: 10px; padding: 12px 14px; background: #f8fafc; }
    .kpi-label { font-size: 11px; text-transform: uppercase; color: #64748b; font-weight: 700; }
    .kpi-val { font-size: 20px; font-weight: 800; margin-top: 4px; }
    h2 { font-size: 15px; margin: 24px 0 10px; border-left: 4px solid #4f46e5; padding-left: 10px; }
    table { width: 100%; border-collapse: collapse; font-size: 13px; margin-bottom: 20px; }
    th, td { text-align: left; padding: 8px 10px; border-bottom: 1px solid #e2e8f0; }
    th { background: #f1f5f9; font-size: 11px; text-transform: uppercase; color: #475569; }
    .adr-card { border: 1px solid #e2e8f0; border-radius: 10px; padding: 12px 14px; margin-bottom: 12px; background: #ffffff; }
    .adr-head { display: flex; justify-content: space-between; font-weight: 700; margin-bottom: 6px; }
    .badge { font-size: 11px; background: #ecfdf5; color: #047857; padding: 2px 8px; border-radius: 999px; border: 1px solid #a7f3d0; }
    @media print { .no-print { display: none; } body { margin: 12px; } }
  </style>
</head>
<body>
  <header>
    <div>
      <h1>Architecture Review Board (ARB) Sign-Off 1-Pager</h1>
      <div class="meta">${escHtml(madr.systemTitle)} • Generated ${escHtml(madr.generatedAt)}</div>
    </div>
    <button class="no-print" onclick="window.print()" style="padding:8px 14px;background:#4f46e5;color:#fff;border:none;border-radius:8px;font-weight:700;cursor:pointer;">Print / Save PDF</button>
  </header>

  <div class="kpis">
    <div class="kpi"><div class="kpi-label">Components</div><div class="kpi-val">${components.length}</div></div>
    <div class="kpi"><div class="kpi-label">Est. AWS Spend</div><div class="kpi-val">$${Math.round(cost.monthlyTotal)}/mo</div></div>
    <div class="kpi"><div class="kpi-label">Composite SLA</div><div class="kpi-val">${sla.overallCompositeAvailability}%</div></div>
    <div class="kpi"><div class="kpi-label">Critical P95 / Sec</div><div class="kpi-val">${sla.criticalPath.totalP95Ms}ms / ${secWarnCount} warn</div></div>
  </div>

  <h2>Component Inventory</h2>
  <table>
    <thead><tr><th>Component</th><th>Classification</th></tr></thead>
    <tbody>${componentRows || '<tr><td colspan="2">No components detected.</td></tr>'}</tbody>
  </table>

  <h2>Architecture Decision Records (MADR)</h2>
  ${adrBlocks}
  <script>window.addEventListener('load', function () { setTimeout(function () { try { window.print(); } catch (e) {} }, 250); });</script>
</body>
</html>`;
}

export function openArbSignOffPrintWindow(xml: string): boolean {
  const html = buildArbSignOffHtml(xml);
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const win = window.open(url, '_blank');
  if (win) {
    win.focus();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    return true;
  }
  URL.revokeObjectURL(url);

  // Fallback if popup blocker prevents window.open: print via hidden iframe
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.srcdoc = html;
  iframe.onload = () => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } finally {
      setTimeout(() => iframe.remove(), 2000);
    }
  };
  document.body.appendChild(iframe);
  return true;
}
