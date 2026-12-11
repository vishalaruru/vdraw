/**
 * Shareable Interactive HTML Standalone Generator for DATK — Dazn Architect's Tool Kit
 * Generates a self-contained, zero-dependency HTML file with pan, zoom, dark mode, search,
 * component inspector, animated packet flow, and presentation walkthrough mode.
 */

import { ParsedTopology } from './architectureAuditor';
import { SlaCalculationReport } from './slaLatencyCalculator';
import { DATK_LOGO_BASE64 } from './logoBase64';
import { SNOWFLAKE_LOGO_BASE64 } from './snowflakeLogoBase64';
import { FlowPathDefinition } from './trafficSimulator';

export interface GenerateStandaloneHtmlOptions {
  title: string;
  svgContent: string;
  topology: ParsedTopology;
  slaReport?: SlaCalculationReport;
  presentationFlows?: FlowPathDefinition[];
  isPresentationMode?: boolean;
  enablePacketAnimation?: boolean;
}

/**
 * Sanitizes and normalizes exported SVG:
 * 1. Strips dark/black background-color inline styles from <svg>
 * 2. Removes any hardcoded full-canvas dark or black rect fills
 * 3. Normalizes component node fills to clean light cards (#ffffff with slate border #cbd5e1)
 * 4. Normalizes text for crisp readability in light and dark mode
 * 5. Replaces broken Snowflake images with the official verified vector logo
 */
function sanitizeSvgForViewer(rawSvg: string): string {
  if (!rawSvg) return '';

  let sanitized = rawSvg;

  // 1. Remove background / background-color inline styles from <svg ... style="...">
  sanitized = sanitized.replace(
    /(<svg\b[^>]*\bstyle=")([^"]*)(")/gi,
    (_, prefix, style, suffix) => {
      const cleanStyle = style
        .replace(/background(?:-color)?\s*:\s*[^;]+;?/gi, '')
        .trim();
      return `${prefix}${cleanStyle}${suffix}`;
    }
  );

  // 2. Remove full-canvas dark/black rect fills
  sanitized = sanitized.replace(
    /<rect\b([^>]*?)\bfill="(?:#000000|#000|black|rgb\(0,0,0\)|rgb\(24,24,27\)|#18181b|#111827|#2a2a2a|#0f172a)"([^>]*?)\/?>/gi,
    (match, p1, p2) => {
      const full = `${p1} ${p2}`;
      const isFullWidth = /width="(?:100%|[89]\d{2,}|\d{4,})"/i.test(full);
      const isFullHeight = /height="(?:100%|[5-9]\d{2,}|\d{4,})"/i.test(full);
      if (isFullWidth || isFullHeight) {
        return '';
      }
      return match;
    }
  );

  // 3. Normalize component node card fills (large rects only, keeping small icon rects & vector paths intact)
  sanitized = sanitized.replace(
    /(<rect\b[^>]*?)\bfill="(?:#000000|#000|black|#111827|#18181b|#1e293b|#2a2a2a)"([^>]*?)(class="[^"]*")?([^>]*?>)/gi,
    (match, p1, p2, pClass, p3) => {
      const full = `${p1} ${p2} ${p3}`;
      // Only normalize large container cards (width >= 60 and height >= 30), not small icon shapes
      const widthMatch = /width=["'](\d+(?:\.\d+)?)["']/.exec(full);
      const heightMatch = /height=["'](\d+(?:\.\d+)?)["']/.exec(full);
      if (widthMatch && heightMatch) {
        const w = parseFloat(widthMatch[1]);
        const h = parseFloat(heightMatch[1]);
        if (w < 60 || h < 30) {
          return match; // Keep small icon rects intact
        }
      }
      if (pClass) {
        return match.replace(pClass, 'class="datk-card-shape"');
      }
      return `${p1} fill="#ffffff" stroke="#cbd5e1" class="datk-card-shape"${p2}${p3}`;
    }
  );

  // 4. Invert white text in light mode to high-contrast dark slate (#0f172a)
  sanitized = sanitized.replace(
    /(<text\b[^>]*?)\bfill="(?:#ffffff|#fff|white|rgb\(255,255,255\))"([^>]*?>)/gi,
    '$1fill="#0f172a"$2'
  );

  sanitized = sanitized.replace(
    /(style="[^"]*?color:\s*)(?:#ffffff|#fff|white|rgb\(255,\s*255,\s*255\))([^"]*?")/gi,
    '$1#0f172a$2'
  );

  // 5. Replace broken Snowflake images with the official verified vector logo
  sanitized = sanitized.replace(
    /(<(?:image|img)\b[^>]*?(?:href|xlink:href)=["'])[^"']*snowflake[^"']*(["'][^>]*?>)/gi,
    `$1${SNOWFLAKE_LOGO_BASE64}$2`
  );

  // 6. Fix comma data URIs to base64 (Draw.io style: data:image/png,<base64> -> data:image/png;base64,<base64>)
  sanitized = sanitized.replace(
    /(<(?:image|img)\b[^>]*?(?:href|xlink:href)=["'])data:image\/([^;,]+),([^"'>]+)(["'][^>]*?>)/gi,
    (match, p1, mimeType, rawData, p2) => {
      if (mimeType.includes(';base64')) return match;
      return `${p1}data:image/${mimeType};base64,${rawData.trim()}${p2}`;
    }
  );

  // 7. Ensure SVG <image> provides both href and xlink:href for universal browser compatibility
  sanitized = sanitized.replace(
    /<image\b([^>]*?)(?:xlink:href|href)=(["'])([^"']+)\2([^>]*?>)/gi,
    (match, prefix, quote, url, suffix) => {
      if ((prefix.includes('href=') || suffix.includes('href=')) &&
          (prefix.includes('xlink:href=') || suffix.includes('xlink:href='))) {
        return match;
      }
      return `<image ${prefix.trim()} href=${quote}${url}${quote} xlink:href=${quote}${url}${quote} ${suffix.trim()}`;
    }
  );

  return sanitized;
}

export function generateStandaloneInteractiveHtml(options: GenerateStandaloneHtmlOptions): string {
  const {
    title,
    svgContent,
    topology,
    slaReport,
    presentationFlows = [],
    isPresentationMode = false,
    enablePacketAnimation = true,
  } = options;

  const nodesJson = JSON.stringify(topology.nodes);
  const edgesJson = JSON.stringify(topology.edges);
  const flowsJson = JSON.stringify(presentationFlows);
  const generatedDate = new Date().toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });

  const cleanedSvg = sanitizeSvgForViewer(svgContent);

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtml(title)} — vish.al Interactive Architecture</title>
  <style>
    :root {
      --bg: #f8fafc;
      --surface: #ffffff;
      --text: #0f172a;
      --text-muted: #64748b;
      --border: #e2e8f0;
      --primary: #f08705;
      --primary-hover: #d97706;
      --accent: #6366f1;
      --canvas-bg: #ffffff;
      --dot-color: #e2e8f0;
    }
    [data-theme="dark"] {
      --bg: #090d16;
      --surface: #111827;
      --text: #f8fafc;
      --text-muted: #94a3b8;
      --border: #1f2937;
      --primary: #f59e0b;
      --primary-hover: #fbbf24;
      --accent: #818cf8;
      --canvas-bg: #090d16;
      --dot-color: #1e293b;
    }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      background: var(--bg);
      color: var(--text);
      height: 100vh;
      overflow: hidden;
      display: flex;
      flex-direction: column;
      user-select: none;
    }
    header {
      height: 64px;
      background: var(--surface);
      border-bottom: 1px solid var(--border);
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 0 20px;
      z-index: 20;
    }
    .brand-group {
      display: flex;
      align-items: center;
      gap: 14px;
    }
    .brand-logo-container {
      display: flex;
      align-items: center;
      gap: 10px;
      text-decoration: none;
    }
    .logo-emblem {
      width: 40px;
      height: 40px;
      background: #000000;
      border-radius: 9px;
      border: 1px solid #1e293b;
      display: flex;
      align-items: center;
      justify-content: center;
      overflow: hidden;
      box-shadow: 0 2px 8px rgba(0, 0, 0, 0.12);
      flex-shrink: 0;
    }
    .logo-emblem img {
      width: 100%;
      height: 100%;
      object-fit: contain;
    }
    .brand-text-block {
      display: flex;
      flex-direction: column;
      justify-content: center;
    }
    .brand-title {
      font-size: 18px;
      font-weight: 900;
      letter-spacing: -0.5px;
      color: var(--text);
      line-height: 1;
      display: flex;
      align-items: center;
    }
    .sparkle-icon {
      position: relative;
      top: -4px;
      margin-left: 2px;
      color: var(--text);
      display: inline-flex;
    }
    .brand-subtitle {
      font-size: 8.5px;
      font-weight: 800;
      letter-spacing: 0.6px;
      text-transform: uppercase;
      color: var(--text-muted);
      margin-top: 3px;
      line-height: 1;
    }
    .divider {
      width: 1px;
      height: 28px;
      background: var(--border);
      margin: 0 4px;
    }
    .doc-title {
      font-size: 13.5px;
      font-weight: 700;
      color: var(--text);
      max-width: 260px;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .badge {
      font-size: 11px;
      padding: 3px 9px;
      border-radius: 12px;
      background: rgba(240, 135, 5, 0.12);
      color: var(--primary);
      font-weight: 600;
    }
    .actions-group {
      display: flex;
      align-items: center;
      gap: 10px;
    }
    .search-input {
      background: var(--bg);
      border: 1px solid var(--border);
      border-radius: 6px;
      padding: 7px 12px;
      font-size: 12px;
      color: var(--text);
      outline: none;
      width: 180px;
      transition: all 0.2s;
    }
    .search-input:focus {
      border-color: var(--primary);
      width: 220px;
    }
    .btn {
      background: var(--surface);
      border: 1px solid var(--border);
      color: var(--text);
      padding: 7px 12px;
      border-radius: 6px;
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      transition: all 0.15s;
    }
    .btn:hover { background: var(--border); }
    .btn-primary {
      background: var(--primary);
      color: white;
      border-color: var(--primary);
    }
    .btn-primary:hover { background: var(--primary-hover); }
    .btn-pres {
      background: linear-gradient(135deg, #f59e0b 0%, #ea580c 100%);
      color: white;
      border: none;
      box-shadow: 0 2px 8px rgba(245, 158, 11, 0.25);
    }
    .btn-pres:hover {
      filter: brightness(1.1);
    }
    
    #viewport {
      flex: 1;
      position: relative;
      overflow: hidden;
      cursor: grab;
      background-color: var(--canvas-bg);
      background-image: radial-gradient(var(--dot-color) 1.2px, transparent 1.2px);
      background-size: 24px 24px;
      transition: background-color 0.2s ease;
    }
    #viewport.dragging { cursor: grabbing; }
    #canvas-container {
      position: absolute;
      top: 0;
      left: 0;
      transform-origin: 0 0;
      will-change: transform;
      background-color: var(--canvas-bg);
      border-radius: 8px;
    }
    #canvas-container svg {
      display: block;
      background-color: var(--canvas-bg) !important;
      border-radius: 8px;
      filter: drop-shadow(0 10px 25px rgba(0, 0, 0, 0.05));
    }
    #packet-canvas {
      position: absolute;
      top: 0;
      left: 0;
      pointer-events: none;
      z-index: 12;
    }

    /* Enterprise component card shapes */
    .datk-card-shape {
      fill: #ffffff !important;
      stroke: #cbd5e1 !important;
      stroke-width: 1.5px;
      transition: fill 0.2s ease, stroke 0.2s ease;
    }
    [data-theme="dark"] #canvas-container {
      background-color: #090d16;
    }
    [data-theme="dark"] #canvas-container svg {
      background-color: #090d16 !important;
      filter: drop-shadow(0 10px 25px rgba(0, 0, 0, 0.5));
    }
    [data-theme="dark"] #canvas-container svg .datk-card-shape,
    [data-theme="dark"] #canvas-container svg rect[fill="#ffffff"],
    [data-theme="dark"] #canvas-container svg ellipse[fill="#ffffff"] {
      fill: #1e293b !important;
      stroke: #334155 !important;
    }
    [data-theme="dark"] #canvas-container svg text[fill="#0f172a"],
    [data-theme="dark"] #canvas-container svg text[fill="#000000"],
    [data-theme="dark"] #canvas-container svg text[fill="#000"] {
      fill: #f8fafc !important;
    }
    [data-theme="dark"] #canvas-container svg path[stroke="#000000"],
    [data-theme="dark"] #canvas-container svg path[stroke="#333333"] {
      stroke: #94a3b8 !important;
    }

    .floating-controls {
      position: absolute;
      bottom: 24px;
      right: 24px;
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 8px;
      display: flex;
      flex-direction: column;
      box-shadow: 0 4px 20px rgba(0, 0, 0, 0.08);
      overflow: hidden;
      z-index: 15;
    }
    .control-btn {
      width: 38px;
      height: 38px;
      border: none;
      background: transparent;
      color: var(--text);
      font-size: 16px;
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
      border-bottom: 1px solid var(--border);
    }
    .control-btn:last-child { border-bottom: none; }
    .control-btn:hover { background: var(--bg); }

    /* Side Inspector Drawer */
    #inspector {
      position: absolute;
      top: 0;
      right: -360px;
      width: 340px;
      height: 100%;
      background: var(--surface);
      border-left: 1px solid var(--border);
      box-shadow: -4px 0 25px rgba(0, 0, 0, 0.1);
      transition: right 0.25s cubic-bezier(0.4, 0, 0.2, 1);
      z-index: 30;
      display: flex;
      flex-direction: column;
    }
    #inspector.open { right: 0; }
    .inspector-header {
      padding: 16px;
      border-bottom: 1px solid var(--border);
      display: flex;
      align-items: center;
      justify-content: space-between;
    }
    .inspector-body {
      padding: 16px;
      overflow-y: auto;
      flex: 1;
      font-size: 13px;
    }
    .info-card {
      background: var(--bg);
      border: 1px solid var(--border);
      border-radius: 8px;
      padding: 12px;
      margin-bottom: 12px;
    }
    .info-label {
      font-size: 11px;
      text-transform: uppercase;
      font-weight: 700;
      color: var(--text-muted);
      margin-bottom: 4px;
    }
    .info-value {
      font-weight: 600;
      color: var(--text);
    }

    /* Presentation Walkthrough Player HUD & Narrative */
    #presentation-hud {
      position: absolute;
      top: 20px;
      left: 50%;
      transform: translateX(-50%);
      background: rgba(15, 23, 42, 0.94);
      backdrop-filter: blur(12px);
      border: 1px solid rgba(51, 65, 85, 0.8);
      border-radius: 18px;
      color: #ffffff;
      padding: 8px 18px;
      display: none;
      align-items: center;
      gap: 16px;
      z-index: 40;
      box-shadow: 0 10px 30px rgba(0, 0, 0, 0.35);
      animation: slideInDown 0.25s ease-out;
    }
    #presentation-hud.active {
      display: flex;
    }
    .pres-badge {
      font-size: 11px;
      font-weight: 800;
      color: #f59e0b;
      display: flex;
      align-items: center;
      gap: 6px;
    }
    .pres-step-badge {
      font-size: 10px;
      background: #334155;
      padding: 2px 7px;
      border-radius: 10px;
      font-weight: 700;
      color: #cbd5e1;
    }
    .pres-title-block {
      display: flex;
      flex-direction: column;
      max-width: 280px;
    }
    .pres-slide-title {
      font-size: 12.5px;
      font-weight: 700;
      color: #ffffff;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .pres-slide-category {
      font-size: 10px;
      color: #94a3b8;
    }
    .pres-controls {
      display: flex;
      align-items: center;
      gap: 6px;
    }
    .pres-btn {
      background: #1e293b;
      color: #ffffff;
      border: 1px solid #334155;
      padding: 5px 10px;
      border-radius: 8px;
      font-size: 11px;
      font-weight: 600;
      cursor: pointer;
      transition: all 0.15s;
    }
    .pres-btn:hover {
      background: #334155;
    }
    .pres-btn-accent {
      background: #f59e0b;
      color: #0f172a;
      border-color: #f59e0b;
      font-weight: 800;
    }
    .pres-btn-accent:hover {
      background: #fbbf24;
    }
    .pres-btn-exit {
      background: transparent;
      border-color: transparent;
      color: #94a3b8;
    }
    .pres-btn-exit:hover {
      background: rgba(239, 68, 68, 0.2);
      color: #ef4444;
    }

    #presentation-narrative {
      position: absolute;
      bottom: 24px;
      left: 50%;
      transform: translateX(-50%);
      background: rgba(15, 23, 42, 0.94);
      backdrop-filter: blur(12px);
      border: 1px solid rgba(51, 65, 85, 0.8);
      border-radius: 16px;
      color: #ffffff;
      padding: 14px 20px;
      max-width: 680px;
      width: calc(100% - 48px);
      display: none;
      flex-direction: column;
      gap: 8px;
      z-index: 40;
      box-shadow: 0 10px 30px rgba(0, 0, 0, 0.35);
      animation: slideInUp 0.25s ease-out;
    }
    #presentation-narrative.active {
      display: flex;
    }
    .narrative-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
    }
    .narrative-tag {
      font-size: 10px;
      text-transform: uppercase;
      font-weight: 800;
      letter-spacing: 0.5px;
      color: #f59e0b;
    }
    .narrative-components-count {
      font-size: 11px;
      color: #94a3b8;
    }
    .narrative-text {
      font-size: 13px;
      line-height: 1.55;
      color: #e2e8f0;
    }
    .narrative-stage-pill {
      font-size: 10px;
      font-weight: 800;
      letter-spacing: 0.6px;
      padding: 3px 8px;
      border-radius: 6px;
      background: rgba(245, 158, 11, 0.2);
      color: #f59e0b;
      border: 1px solid rgba(245, 158, 11, 0.4);
      text-transform: uppercase;
    }
    .narrative-metrics {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin: 4px 0;
    }
    .narrative-metric-badge {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      font-size: 11px;
      font-weight: 600;
      padding: 3px 9px;
      border-radius: 6px;
      background: rgba(30, 41, 59, 0.85);
      border: 1px solid rgba(71, 85, 105, 0.6);
      color: #93c5fd;
    }
    .narrative-metric-badge strong {
      color: #f8fafc;
    }
    .narrative-chips {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      margin-top: 4px;
    }
    .narrative-chip {
      background: #1e293b;
      border: 1px solid #334155;
      color: #cbd5e1;
      padding: 3px 9px;
      border-radius: 6px;
      font-size: 11px;
      font-weight: 600;
      cursor: pointer;
      transition: all 0.15s;
    }
    .narrative-chip:hover {
      background: #334155;
      color: #ffffff;
      border-color: #06b6d4;
    }

    /* Presentation Walkthrough Dimming & Spotlight */
    .pres-dimmed {
      opacity: 0.12 !important;
      filter: grayscale(90%) opacity(40%);
      transition: opacity 0.35s ease, filter 0.35s ease;
      pointer-events: none;
    }
    .pres-highlighted {
      opacity: 1 !important;
      filter: drop-shadow(0 0 14px rgba(6, 182, 212, 0.45));
      transition: opacity 0.35s ease, filter 0.35s ease;
    }
    .search-dimmed {
      opacity: 0.22 !important;
      filter: grayscale(70%);
      transition: opacity 0.25s ease;
    }

    /* Highlight layers */
    #search-highlight-layer {
      position: absolute;
      top: 0;
      left: 0;
      width: 100%;
      height: 100%;
      pointer-events: none;
      z-index: 14;
    }
    .highlight-marker {
      position: absolute;
      border: 3px solid #f08705;
      background: rgba(240, 135, 5, 0.22);
      border-radius: 8px;
      box-shadow: 0 0 22px rgba(240, 135, 5, 0.95);
      animation: pulseHighlightMarker 1.6s infinite ease-in-out;
      pointer-events: none;
      box-sizing: border-box;
    }
    .pres-spotlight-marker {
      position: absolute;
      border: 3.5px solid #06b6d4;
      background: rgba(6, 182, 212, 0.18);
      border-radius: 10px;
      box-shadow: 0 0 25px rgba(6, 182, 212, 0.85);
      pointer-events: none;
      box-sizing: border-box;
    }

    @keyframes slideInDown {
      from { transform: translate(-50%, -20px); opacity: 0; }
      to { transform: translate(-50%, 0); opacity: 1; }
    }
    @keyframes slideInUp {
      from { transform: translate(-50%, 20px); opacity: 0; }
      to { transform: translate(-50%, 0); opacity: 1; }
    }
    @keyframes pulseHighlightMarker {
      0%, 100% { transform: scale(1); box-shadow: 0 0 20px rgba(240, 135, 5, 0.9); }
      50% { transform: scale(1.04); box-shadow: 0 0 32px rgba(240, 135, 5, 1); }
    }
  </style>
</head>
<body>
  <header>
    <div class="brand-group">
      <div class="brand-logo-container" title="vish.al — Intelligent Architecture Studio">
        <div class="logo-emblem">
          <img src="${DATK_LOGO_BASE64}" alt="vish.al Logo" />
        </div>
        <div class="brand-text-block">
          <div class="brand-title">
            <span>vish<span style="color:#f08705;">.al</span></span>
            <span class="sparkle-icon">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor">
                <path d="M12 2L14.5 9.5L22 12L14.5 14.5L12 22L9.5 14.5L2 12L9.5 9.5L12 2Z" />
              </svg>
            </span>
          </div>
          <div class="brand-subtitle">Intelligent Architecture Studio</div>
        </div>
      </div>

      <div class="divider"></div>
      <div class="doc-title">${escapeHtml(title)}</div>
      <div class="badge">${topology.nodes.length} Components</div>
      ${slaReport ? `<div class="badge" style="background: rgba(16, 185, 129, 0.12); color: #059669;">${slaReport.overallCompositeAvailability}% SLA</div>` : ''}
    </div>

    <div class="actions-group">
      <button class="btn btn-pres" id="toggle-pres-btn">🎬 Presentation Mode</button>
      <button class="btn" id="toggle-packets-btn">⚡ Packets: ON</button>
      <input type="text" id="search-box" class="search-input" placeholder="Search architecture...">
      <button class="btn" id="theme-btn">🌙 Dark Mode</button>
      <button class="btn" id="fit-btn">⛶ Fit View</button>
      <button class="btn btn-primary" id="download-btn">⬇ Export SVG</button>
    </div>
  </header>

  <div id="viewport">
    <div id="canvas-container">
      ${cleanedSvg}
      <canvas id="packet-canvas"></canvas>
      <div id="search-highlight-layer"></div>
    </div>

    <!-- Presentation Mode Top HUD -->
    <div id="presentation-hud">
      <div class="pres-brand">
        <span class="pres-badge">🎬 Walkthrough</span>
        <span id="pres-step-badge" class="pres-step-badge">Slide 1 / 1</span>
      </div>
      <div class="pres-title-block">
        <span id="pres-slide-title" class="pres-slide-title">Overview</span>
        <span id="pres-slide-category" class="pres-slide-category">System Architecture</span>
      </div>
      <div class="pres-controls">
        <button id="pres-prev-btn" class="pres-btn" title="Previous Slide (Left Arrow)">◀ Prev</button>
        <button id="pres-play-btn" class="pres-btn pres-btn-accent" title="Play/Pause Autoplay (Space)">▶ Play</button>
        <button id="pres-next-btn" class="pres-btn" title="Next Slide (Right Arrow)">Next ▶</button>
        <button id="pres-exit-btn" class="pres-btn pres-btn-exit" title="Exit Presentation Mode">✕ Exit</button>
      </div>
    </div>

    <!-- Presentation Mode Bottom Speaker Narrative -->
    <div id="presentation-narrative">
      <div class="narrative-header">
        <div style="display: flex; align-items: center; gap: 8px;">
          <span id="narrative-stage-pill" class="narrative-stage-pill">OVERVIEW</span>
          <span id="narrative-tag" class="narrative-tag">Executive Speaker Brief</span>
        </div>
        <span id="narrative-components-count" class="narrative-components-count">Components</span>
      </div>
      <p id="narrative-text" class="narrative-text">Architecture walkthrough narrative...</p>
      <div id="narrative-metrics" class="narrative-metrics"></div>
      <div id="narrative-chips" class="narrative-chips"></div>
    </div>

    <div class="floating-controls">
      <button class="control-btn" id="zoom-in" title="Zoom In">+</button>
      <button class="control-btn" id="zoom-out" title="Zoom Out">−</button>
      <button class="control-btn" id="zoom-reset" title="Reset (100%)">1:1</button>
    </div>

    <!-- Component Inspector Drawer -->
    <div id="inspector">
      <div class="inspector-header">
        <h3 id="insp-title" style="font-size: 14px; font-weight: 800;">Component Details</h3>
        <button id="close-inspector" style="background: none; border: none; font-size: 18px; cursor: pointer; color: var(--text-muted);">&times;</button>
      </div>
      <div class="inspector-body">
        <div class="info-card">
          <div class="info-label">Name / Label</div>
          <div class="info-value" id="insp-name">—</div>
        </div>
        <div class="info-card">
          <div class="info-label">Inferred Architecture Tier</div>
          <div class="info-value" id="insp-type">—</div>
        </div>
        <div class="info-card">
          <div class="info-label">Connected Connections</div>
          <div class="info-value" id="insp-connections">—</div>
        </div>
        <div class="info-card">
          <div class="info-label">Diagram Source</div>
          <div class="info-value" style="font-size: 11px; color: var(--text-muted);">
            Generated with vish.al (Intelligent Architecture Studio) on ${generatedDate}
          </div>
        </div>
      </div>
    </div>
  </div>

  <script>
    const nodes = ${nodesJson};
    const edges = ${edgesJson};
    const rawFlows = ${flowsJson};

    // Pan & Zoom Engine
    const viewport = document.getElementById('viewport');
    const container = document.getElementById('canvas-container');
    let scale = 1;
    let translateX = 50;
    let translateY = 50;
    let isDragging = false;
    let startX = 0;
    let startY = 0;

    function applyTransform() {
      container.style.transform = 'translate(' + translateX + 'px, ' + translateY + 'px) scale(' + scale + ')';
    }

    viewport.addEventListener('mousedown', (e) => {
      if (e.target.closest('#inspector') || e.target.closest('.floating-controls') || e.target.closest('#presentation-hud') || e.target.closest('#presentation-narrative')) return;
      isDragging = true;
      startX = e.clientX - translateX;
      startY = e.clientY - translateY;
      viewport.classList.add('dragging');
    });

    window.addEventListener('mousemove', (e) => {
      if (!isDragging) return;
      translateX = e.clientX - startX;
      translateY = e.clientY - startY;
      applyTransform();
    });

    window.addEventListener('mouseup', () => {
      isDragging = false;
      viewport.classList.remove('dragging');
    });

    viewport.addEventListener('wheel', (e) => {
      e.preventDefault();
      const zoomFactor = e.deltaY < 0 ? 1.15 : 0.85;
      const rect = viewport.getBoundingClientRect();
      const mouseX = e.clientX - rect.left;
      const mouseY = e.clientY - rect.top;

      const newScale = Math.min(Math.max(scale * zoomFactor, 0.15), 5.0);
      translateX = mouseX - (mouseX - translateX) * (newScale / scale);
      translateY = mouseY - (mouseY - translateY) * (newScale / scale);
      scale = newScale;
      applyTransform();
    }, { passive: false });

    document.getElementById('zoom-in').onclick = () => { scale = Math.min(scale * 1.25, 5); applyTransform(); };
    document.getElementById('zoom-out').onclick = () => { scale = Math.max(scale / 1.25, 0.15); applyTransform(); };
    document.getElementById('zoom-reset').onclick = () => { scale = 1; translateX = 50; translateY = 50; applyTransform(); };

    function fitView() {
      const svg = container.querySelector('svg');
      if (!svg) return;
      const svgRect = svg.getBoundingClientRect();
      const vpRect = viewport.getBoundingClientRect();
      const padding = 60;
      const baseW = svg.viewBox?.baseVal?.width || (svgRect.width / scale) || 1200;
      const baseH = svg.viewBox?.baseVal?.height || (svgRect.height / scale) || 800;
      const scaleX = (vpRect.width - padding * 2) / baseW;
      const scaleY = (vpRect.height - padding * 2) / baseH;
      scale = Math.min(scaleX, scaleY, 1.2);
      translateX = (vpRect.width - baseW * scale) / 2;
      translateY = (vpRect.height - baseH * scale) / 2;
      applyTransform();
    }
    document.getElementById('fit-btn').onclick = fitView;
    window.addEventListener('load', fitView);

    // Theme Toggle
    const themeBtn = document.getElementById('theme-btn');
    let isDark = false;
    themeBtn.onclick = () => {
      isDark = !isDark;
      document.documentElement.setAttribute('data-theme', isDark ? 'dark' : 'light');
      themeBtn.textContent = isDark ? '☀️ Light Mode' : '🌙 Dark Mode';
    };

    // Component Inspector
    const inspector = document.getElementById('inspector');
    const inspName = document.getElementById('insp-name');
    const inspType = document.getElementById('insp-type');
    const inspConnections = document.getElementById('insp-connections');
    document.getElementById('close-inspector').onclick = () => inspector.classList.remove('open');

    // Diagram Cell Structure Helpers
    function getDiagramLayer() {
      const svg = container.querySelector('svg');
      if (!svg) return null;
      const allG = Array.from(svg.querySelectorAll('g'));
      let maxG = svg;
      let maxCount = 0;
      for (const g of allG) {
        if (g.closest('foreignObject')) continue;
        if (g.children.length > maxCount) {
          maxCount = g.children.length;
          maxG = g;
        }
      }
      return maxG;
    }

    function getAllCellElements() {
      const layer = getDiagramLayer();
      return layer ? Array.from(layer.children) : [];
    }

    function findCellContainer(el) {
      if (!el) return null;
      const allCells = getAllCellElements();
      let curr = el;
      while (curr && curr !== container && curr.tagName?.toLowerCase() !== 'svg') {
        if (allCells.includes(curr)) {
          return curr;
        }
        curr = curr.parentElement;
      }
      for (const c of allCells) {
        if (c.contains(el)) return c;
      }
      return el.closest('g') || el;
    }

    function getCellBoundingBox(cell) {
      if (!cell) return null;
      const primaryShapes = Array.from(cell.querySelectorAll('rect, image, ellipse, circle'));
      let bestRect = null;
      let maxArea = 0;
      for (const s of primaryShapes) {
        const b = s.getBoundingClientRect();
        const area = b.width * b.height;
        if (area > maxArea && b.width > 15 && b.height > 15) {
          maxArea = area;
          bestRect = b;
        }
      }
      if (bestRect) return bestRect;

      const paths = Array.from(cell.querySelectorAll('path'));
      for (const p of paths) {
        const b = p.getBoundingClientRect();
        const area = b.width * b.height;
        if (area > maxArea && b.width > 20 && b.height > 20) {
          maxArea = area;
          bestRect = b;
        }
      }
      if (bestRect) return bestRect;

      const txt = cell.querySelector('foreignObject div, foreignObject span, text');
      if (txt) {
        const tb = txt.getBoundingClientRect();
        if (tb.width > 10 && tb.height > 5) return tb;
      }
      return cell.getBoundingClientRect();
    }

    function normText(s) {
      return (s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    }

    function getCellForNode(node) {
      if (!node) return null;
      const label = (node.label || '').trim();
      const normLabel = normText(label);
      const id = node.id;
      if (id) {
        try {
          const byId = container.querySelector('[id="' + id + '"], [data-cell-id="' + id + '"]');
          if (byId) return findCellContainer(byId);
        } catch (e) {}
      }
      if (normLabel) {
        // Try exact match on data-cell-id with slug
        const slug = normLabel.replace(/\\s+/g, '_');
        const byCellId = container.querySelector('[data-cell-id="' + slug + '"]');
        if (byCellId) return findCellContainer(byCellId);

        const textNodes = container.querySelectorAll('foreignObject div, foreignObject span, foreignObject p, text');
        // Priority 1: Exact normalized match
        for (const t of textNodes) {
          const nTxt = normText(t.textContent);
          if (nTxt && nTxt === normLabel) {
            const cell = findCellContainer(t);
            if (cell) return cell;
          }
        }
        // Priority 2: One contains the other (only if substantial length)
        for (const t of textNodes) {
          const nTxt = normText(t.textContent);
          if (nTxt && nTxt.length >= 4) {
            if (nTxt.includes(normLabel) || (normLabel.includes(nTxt) && nTxt.length >= 8)) {
              const cell = findCellContainer(t);
              if (cell) return cell;
            }
          }
        }
        // Priority 3: Known brand images (Snowflake, DynamoDB, WAF, Kafka)
        const images = container.querySelectorAll('image');
        for (const img of images) {
          const href = (img.getAttribute('href') || img.getAttribute('xlink:href') || '').toLowerCase();
          if (
            (normLabel.includes('snowflake') && href.includes('snowflake')) ||
            (normLabel.includes('dynamo') && href.includes('dynamo')) ||
            (normLabel.includes('waf') && href.includes('waf')) ||
            (normLabel.includes('kafka') && href.includes('kafka'))
          ) {
            return findCellContainer(img);
          }
        }
      }
      return null;
    }

    // Node Click Inspection
    container.querySelectorAll('g, text, div, rect, path, image').forEach((el) => {
      let label = el.textContent?.trim() || '';
      if (!label && el.tagName?.toLowerCase() === 'image') {
        const href = (el.getAttribute('href') || el.getAttribute('xlink:href') || '').toLowerCase();
        if (href.includes('snowflake')) label = 'Snowflake';
        else {
          const cellGroup = findCellContainer(el);
          label = cellGroup ? cellGroup.textContent?.trim() || '' : '';
        }
      }
      if (!label || label.length < 2) return;
      el.style.cursor = 'pointer';
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        const clean = label.toLowerCase();
        const matched = nodes.find(n => n.label && (n.label.toLowerCase().includes(clean) || clean.includes(n.label.toLowerCase()))) || {
          label: label || 'Component',
          type: 'Cloud Component',
          id: el.id || 'comp'
        };
        inspName.textContent = matched.label;
        inspType.textContent = matched.type || 'Infrastructure Node';
        const connected = edges.filter(ed => ed.source === matched.id || ed.target === matched.id);
        inspConnections.textContent = connected.length + ' connected dependencies';
        inspector.classList.add('open');
      });
    });

    // ========================================================
    // FEATURE 1: SEARCH & HIGHLIGHT ENGINE (ROBUST & PRECISE)
    // ========================================================
    const searchBox = document.getElementById('search-box');
    const highlightLayer = document.getElementById('search-highlight-layer');

    function clearSearchHighlights() {
      highlightLayer.innerHTML = '';
      const allCells = getAllCellElements();
      allCells.forEach(c => c.classList.remove('search-dimmed'));
    }

    searchBox.addEventListener('input', (e) => {
      const q = e.target.value.toLowerCase().trim();
      clearSearchHighlights();
      if (!q) return;

      const normQ = normText(q);
      const contRect = container.getBoundingClientRect();
      const allCells = getAllCellElements();
      const matchedCells = new Set();

      nodes.forEach(n => {
        const nLabelNorm = normText(n.label);
        const nTypeNorm = normText(n.type);
        if ((nLabelNorm && nLabelNorm.includes(normQ)) || (nTypeNorm && nTypeNorm.includes(normQ))) {
          const cell = getCellForNode(n);
          if (cell) matchedCells.add(cell);
        }
      });

      container.querySelectorAll('text, foreignObject div, foreignObject span, foreignObject p').forEach(el => {
        const raw = el.textContent || '';
        const norm = normText(raw);
        if (norm && norm.includes(normQ)) {
          if (raw.length > 35 && normQ.length <= 4) return;
          const cell = findCellContainer(el);
          if (cell) matchedCells.add(cell);
        }
      });

      container.querySelectorAll('image').forEach(img => {
        const href = (img.getAttribute('href') || img.getAttribute('xlink:href') || '').toLowerCase();
        if (href.includes(q)) {
          const cell = findCellContainer(img);
          if (cell) matchedCells.add(cell);
        }
      });

      if (matchedCells.size === 0) return;

      allCells.forEach(c => {
        if (!matchedCells.has(c)) {
          c.classList.add('search-dimmed');
        }
      });

      matchedCells.forEach(cell => {
        const b = getCellBoundingBox(cell);
        if (b && b.width > 2 && b.height > 2 && b.width < contRect.width * 0.85) {
          const left = (b.left - contRect.left) / scale;
          const top = (b.top - contRect.top) / scale;
          const width = b.width / scale;
          const height = b.height / scale;

          const marker = document.createElement('div');
          marker.className = 'highlight-marker';
          marker.style.left = (left - 6) + 'px';
          marker.style.top = (top - 6) + 'px';
          marker.style.width = (width + 12) + 'px';
          marker.style.height = (height + 12) + 'px';
          highlightLayer.appendChild(marker);
        }
      });
    });

    searchBox.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        const firstMarker = highlightLayer.querySelector('.highlight-marker');
        if (firstMarker) {
          const mLeft = parseFloat(firstMarker.style.left) + parseFloat(firstMarker.style.width) / 2;
          const mTop = parseFloat(firstMarker.style.top) + parseFloat(firstMarker.style.height) / 2;
          const vpRect = viewport.getBoundingClientRect();
          scale = 1.15;
          translateX = (vpRect.width / 2) - (mLeft * scale);
          translateY = (vpRect.height / 2) - (mTop * scale);
          applyTransform();
        }
      } else if (e.key === 'Escape') {
        searchBox.value = '';
        clearSearchHighlights();
        searchBox.blur();
      }
    });

    // Export SVG
    document.getElementById('download-btn').onclick = () => {
      const svg = container.querySelector('svg');
      if (!svg) return;
      const blob = new Blob([svg.outerHTML], { type: 'image/svg+xml;charset=utf-8' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = '${escapeHtml(title.toLowerCase().replace(/[^a-z0-9]+/g, '-'))}.svg';
      a.click();
    };

    // ========================================================
    // FEATURE 2: ANIMATED PACKET FLOW (CALM & 30 FPS THROTTLED)
    // ========================================================
    const packetCanvas = document.getElementById('packet-canvas');
    let packetCtx = null;
    let packetAnimationActive = ${enablePacketAnimation ? 'true' : 'false'};
    let packetPaths = [];
    let packetFrameId = null;
    let lastPacketTime = 0;
    const TARGET_FPS = 30;
    const FRAME_INTERVAL = 1000 / TARGET_FPS; // ~33.3ms

    function initPacketCanvas() {
      const svg = container.querySelector('svg');
      if (!svg || !packetCanvas) return;
      const svgRect = svg.getBoundingClientRect();
      const w = svg.viewBox?.baseVal?.width || (svgRect.width / scale) || 1600;
      const h = svg.viewBox?.baseVal?.height || (svgRect.height / scale) || 1000;
      packetCanvas.width = w;
      packetCanvas.height = h;
      packetCanvas.style.width = w + 'px';
      packetCanvas.style.height = h + 'px';
      packetCtx = packetCanvas.getContext('2d');

      packetPaths = [];
      svg.querySelectorAll('path').forEach(p => {
        try {
          const len = p.getTotalLength();
          if (len > 35) {
            const stroke = p.getAttribute('stroke') || p.style.stroke || '#06b6d4';
            let color = '#06b6d4';
            let speed = 1.0;
            if (stroke.includes('249') || stroke.includes('f97316')) {
              color = '#f97316';
              speed = 1.4;
            } else if (stroke.includes('16') || stroke.includes('10b981')) {
              color = '#10b981';
              speed = 0.75;
            } else if (stroke.includes('239') || stroke.includes('ef4444')) {
              color = '#ef4444';
              speed = 1.6;
            }

            packetPaths.push({
              pathEl: p,
              length: len,
              color: color,
              particles: [
                { offset: 0, speed: speed },
                { offset: 0.5, speed: speed }
              ]
            });
          }
        } catch (e) {}
      });
    }

    function renderPacketParticles(timestamp) {
      if (!packetAnimationActive) return;
      packetFrameId = requestAnimationFrame(renderPacketParticles);
      if (!packetCtx) return;

      const elapsed = timestamp - lastPacketTime;
      if (elapsed < FRAME_INTERVAL) return;
      lastPacketTime = timestamp - (elapsed % FRAME_INTERVAL);

      packetCtx.clearRect(0, 0, packetCanvas.width, packetCanvas.height);

      packetPaths.forEach(item => {
        item.particles.forEach(pt => {
          pt.offset = (pt.offset + (0.0022 * pt.speed)) % 1;
          const dist = pt.offset * item.length;
          try {
            const ptCoord = item.pathEl.getPointAtLength(dist);
            packetCtx.save();
            packetCtx.beginPath();
            packetCtx.arc(ptCoord.x, ptCoord.y, 4, 0, Math.PI * 2);
            packetCtx.fillStyle = item.color;
            packetCtx.shadowColor = item.color;
            packetCtx.shadowBlur = 8;
            packetCtx.fill();
            packetCtx.restore();
          } catch (e) {}
        });
      });
    }

    const togglePacketsBtn = document.getElementById('toggle-packets-btn');
    togglePacketsBtn.onclick = () => {
      packetAnimationActive = !packetAnimationActive;
      togglePacketsBtn.textContent = packetAnimationActive ? '⚡ Packets: ON' : '⚡ Packets: OFF';
      togglePacketsBtn.style.color = packetAnimationActive ? '#059669' : '#94a3b8';
      if (packetAnimationActive) {
        initPacketCanvas();
        lastPacketTime = performance.now();
        renderPacketParticles(performance.now());
      } else {
        if (packetFrameId) cancelAnimationFrame(packetFrameId);
        if (packetCtx) packetCtx.clearRect(0, 0, packetCanvas.width, packetCanvas.height);
      }
    };

    setTimeout(() => {
      initPacketCanvas();
      if (packetAnimationActive) {
        lastPacketTime = performance.now();
        renderPacketParticles(performance.now());
      }
    }, 250);

    // ========================================================
    // FEATURE 3: PROFESSIONAL PRESENTATION WALKTHROUGH ENGINE
    // ========================================================
    const presHud = document.getElementById('presentation-hud');
    const presNarrative = document.getElementById('presentation-narrative');
    const togglePresBtn = document.getElementById('toggle-pres-btn');
    const presTitle = document.getElementById('pres-slide-title');
    const presCat = document.getElementById('pres-slide-category');
    const presStep = document.getElementById('pres-step-badge');
    const narrativeStagePill = document.getElementById('narrative-stage-pill');
    const narrativeText = document.getElementById('narrative-text');
    const narrativeCount = document.getElementById('narrative-components-count');
    const narrativeMetrics = document.getElementById('narrative-metrics');
    const narrativeChips = document.getElementById('narrative-chips');
    const presPlayBtn = document.getElementById('pres-play-btn');

    let isPresActive = ${isPresentationMode ? 'true' : 'false'};
    let currentSlide = 0;
    let isAutoplaying = false;
    let autoplayTimer = null;

    function buildPresentationSlides() {
      const list = [];
      
      // Slide 1: Executive Architectural Overview (Pristine, no spotlight dimming)
      list.push({
        title: 'Executive Architecture Overview',
        category: 'Enterprise Topology Overview',
        stage: 'OVERVIEW',
        narrative: 'Executive architecture briefing coordinating ' + nodes.length + ' active components across edge perimeter defense, compute microservices, stateful persistence, and event streaming pipelines.',
        nodeIds: nodes.map(n => n.id),
        components: nodes.map(n => n.label),
        metrics: [
          { icon: '🎯', label: 'Availability', value: '${slaReport?.overallCompositeAvailability || '99.9'}% SLA' },
          { icon: '🧩', label: 'Topology', value: nodes.length + ' Components' },
          { icon: '🌐', label: 'Architecture', value: 'Cloud-Native Multi-AZ' }
        ],
        isOverview: true
      });

      // Filter and enrich existing flows or synthesize 4 architectural tiers
      const validCustomFlows = (rawFlows || []).filter(f => f.nodeIds && f.nodeIds.length > 0 && f.nodeIds.length < nodes.length);

      if (validCustomFlows.length > 0) {
        validCustomFlows.forEach((f, idx) => {
          const comps = nodes.filter(n => f.nodeIds.includes(n.id)).map(n => n.label);
          const intensity = (f.intensity || 'medium').toUpperCase();
          list.push({
            title: f.name || ('Flow ' + (idx + 1)),
            category: intensity + ' Criticality Flow',
            stage: 'STAGE ' + (idx + 1) + ' OF ' + validCustomFlows.length,
            narrative: f.description || ('Targeted architectural flow coordinating ' + f.nodeIds.length + ' components with active traffic propagation.'),
            nodeIds: f.nodeIds,
            components: comps,
            metrics: [
              { icon: '⚡', label: 'Traffic Profile', value: intensity + ' RPS' },
              { icon: '🛡️', label: 'Resilience', value: 'Multi-AZ Redundancy' },
              { icon: '⏱️', label: 'P99 Target', value: intensity === 'HIGH' ? '< 35ms' : '< 15ms' }
            ],
            isOverview: false
          });
        });
      } else {
        // Synthesize 4 clean, distinct architectural tier flows
        const ingress = nodes.filter(n => /client|browser|web|waf|gateway|ingress|mobile|portal|alb/i.test(n.label));
        if (ingress.length > 0) {
          list.push({
            title: 'Perimeter Defense & Ingress Gateway',
            category: 'Stage 1: Edge & Perimeter Tier',
            stage: 'STAGE 1 OF 4',
            narrative: 'Perimeter security inspection, rate limiting, and SSL termination. Shields internal services against DDoS attacks, bot scrapers, and malicious payloads before forwarding clean traffic.',
            nodeIds: ingress.map(n => n.id),
            components: ingress.map(n => n.label),
            metrics: [
              { icon: '🛡️', label: 'Perimeter WAF', value: 'AWS WAF / Shield' },
              { icon: '⚡', label: 'Ingress Latency', value: '< 5ms P99' },
              { icon: '🔒', label: 'Security Model', value: 'Zero-Trust DMZ' }
            ],
            isOverview: false
          });
        }

        const compute = nodes.filter(n => /service|api|app|worker|compute|ums|offer/i.test(n.label) && !/database|db|dynamo|postgres|sql|kafka|topic/i.test(n.label));
        if (compute.length > 0) {
          list.push({
            title: 'Transactional Services & Core Domain Logic',
            category: 'Stage 2: Compute & Business Tier',
            stage: 'STAGE 2 OF 4',
            narrative: 'Stateless transactional microservices executing core domain rules, user offer personalization, partner integrations, and business logic orchestrations.',
            nodeIds: compute.map(n => n.id),
            components: compute.map(n => n.label),
            metrics: [
              { icon: '⚙️', label: 'Compute Engine', value: 'Stateless Pods (EKS)' },
              { icon: '⚡', label: 'Service Latency', value: '18–35ms P99' },
              { icon: '📈', label: 'Scaling', value: 'Horizontal Pod Autoscaler' }
            ],
            isOverview: false
          });
        }

        const storage = nodes.filter(n => /database|db|dynamo|postgres|sql|cache|redis|snowflake/i.test(n.label));
        if (storage.length > 0) {
          list.push({
            title: 'Stateful Persistence & Ultra-Low Latency Cache',
            category: 'Stage 3: Persistence & Analytics Tier',
            stage: 'STAGE 3 OF 4',
            narrative: 'High-throughput, single-digit millisecond persistence for user targeting and transactional states, paired with long-term analytical warehousing.',
            nodeIds: storage.map(n => n.id),
            components: storage.map(n => n.label),
            metrics: [
              { icon: '💾', label: 'Storage Engine', value: 'DynamoDB & Snowflake' },
              { icon: '⚡', label: 'Read Latency', value: '< 4ms Single-Digit' },
              { icon: '💎', label: 'Durability', value: '99.999999999% SLA' }
            ],
            isOverview: false
          });
        }

        const asyncMessaging = nodes.filter(n => /kafka|topic|queue|sqs|eventbridge|pubsub|bus|billing|subscription/i.test(n.label));
        if (asyncMessaging.length > 0) {
          list.push({
            title: 'Asynchronous Event Streaming & Messaging Pipeline',
            category: 'Stage 4: Event-Driven Messaging Tier',
            stage: 'STAGE 4 OF 4',
            narrative: 'Decoupled publish-subscribe messaging pipeline handling asynchronous offer redemption events, billing notifications, and downstream analytical consumers without blocking synchronous user paths.',
            nodeIds: asyncMessaging.map(n => n.id),
            components: asyncMessaging.map(n => n.label),
            metrics: [
              { icon: '📬', label: 'Streaming Protocol', value: 'Partitioned Kafka Topics' },
              { icon: '🚀', label: 'Throughput', value: '50,000 msg/s' },
              { icon: '🔄', label: 'Delivery Model', value: 'At-Least-Once Delivery' }
            ],
            isOverview: false
          });
        }
      }
      return list;
    }

    const slidesList = buildPresentationSlides();

    function renderSlide(idx) {
      if (idx < 0 || idx >= slidesList.length) return;
      currentSlide = idx;
      const s = slidesList[currentSlide];

      presTitle.textContent = s.title;
      presCat.textContent = s.category;
      presStep.textContent = 'Slide ' + (currentSlide + 1) + ' / ' + slidesList.length;

      narrativeStagePill.textContent = s.stage || ('SLIDE ' + (currentSlide + 1));
      narrativeText.textContent = s.narrative;
      narrativeCount.textContent = s.components.length + ' active components';

      // Render Metrics Row
      narrativeMetrics.replaceChildren();
      if (s.metrics && s.metrics.length > 0) {
        s.metrics.forEach(m => {
          const badge = document.createElement('div');
          badge.className = 'narrative-metric-badge';
          const iconSpan = document.createElement('span');
          iconSpan.textContent = m.icon || '📌';
          const labelSpan = document.createElement('span');
          labelSpan.textContent = m.label + ':';
          const valueStrong = document.createElement('strong');
          valueStrong.textContent = m.value;
          badge.append(iconSpan, document.createTextNode(' '), labelSpan, document.createTextNode(' '), valueStrong);
          narrativeMetrics.appendChild(badge);
        });
      }

      // Render Component Chips
      narrativeChips.replaceChildren();
      s.components.forEach(c => {
        const chip = document.createElement('span');
        chip.className = 'narrative-chip';
        chip.textContent = c;
        chip.title = 'Click to inspect ' + c;
        chip.onclick = () => {
          const node = nodes.find(n => n.label.toLowerCase() === c.toLowerCase());
          if (node) {
            const cell = getCellForNode(node);
            if (cell) {
              const b = cell.getBoundingClientRect();
              const contRect = container.getBoundingClientRect();
              const mLeft = (b.left - contRect.left) / scale + (b.width / scale) / 2;
              const mTop = (b.top - contRect.top) / scale + (b.height / scale) / 2;
              const vpRect = viewport.getBoundingClientRect();
              scale = 1.25;
              translateX = (vpRect.width / 2) - (mLeft * scale);
              translateY = (vpRect.height / 2) - (mTop * scale);
              applyTransform();
            }
          }
        };
        narrativeChips.appendChild(chip);
      });

      // Clear previous highlight markers
      highlightLayer.innerHTML = '';
      const allCells = getAllCellElements();

      if (s.isOverview) {
        // Executive Overview: Pristine full diagram without dimming or marker boxes
        allCells.forEach(c => {
          c.classList.remove('pres-dimmed');
          c.classList.remove('pres-highlighted');
        });
      } else {
        // Specific Flow / Stage Slide: Spotlight active components and dim everything else
        const contRect = container.getBoundingClientRect();
        const activeCells = new Set();

        s.components.forEach(compName => {
          const node = nodes.find(n => n.label.toLowerCase() === compName.toLowerCase()) || { label: compName, id: '' };
          const cell = getCellForNode(node);
          if (cell) activeCells.add(cell);
        });

        // Apply dimming / spotlight classes
        allCells.forEach(cell => {
          if (activeCells.has(cell)) {
            cell.classList.remove('pres-dimmed');
            cell.classList.add('pres-highlighted');
          } else {
            cell.classList.remove('pres-highlighted');
            cell.classList.add('pres-dimmed');
          }
        });

        // Draw elegant glowing spotlight borders on active components
        activeCells.forEach(cell => {
          const b = getCellBoundingBox(cell);
          if (b && b.width > 2 && b.height > 2 && b.width < contRect.width * 0.85) {
            const left = (b.left - contRect.left) / scale;
            const top = (b.top - contRect.top) / scale;
            const width = b.width / scale;
            const height = b.height / scale;

            const marker = document.createElement('div');
            marker.className = 'pres-spotlight-marker';
            marker.style.left = (left - 8) + 'px';
            marker.style.top = (top - 8) + 'px';
            marker.style.width = (width + 16) + 'px';
            marker.style.height = (height + 16) + 'px';
            highlightLayer.appendChild(marker);
          }
        });
      }
    }

    function togglePresentationMode(active) {
      isPresActive = active;
      if (isPresActive) {
        presHud.classList.add('active');
        presNarrative.classList.add('active');
        togglePresBtn.textContent = '✕ Exit Presentation';
        renderSlide(currentSlide);
      } else {
        presHud.classList.remove('active');
        presNarrative.classList.remove('active');
        togglePresBtn.textContent = '🎬 Presentation Mode';
        highlightLayer.innerHTML = '';
        const allCells = getAllCellElements();
        allCells.forEach(c => {
          c.classList.remove('pres-dimmed');
          c.classList.remove('pres-highlighted');
        });
        if (isAutoplaying) stopAutoplay();
      }
    }

    function startAutoplay() {
      isAutoplaying = true;
      presPlayBtn.textContent = '❚❚ Pause';
      presPlayBtn.classList.remove('pres-btn-accent');
      autoplayTimer = setInterval(() => {
        currentSlide = (currentSlide + 1) % slidesList.length;
        renderSlide(currentSlide);
      }, 7000);
    }

    function stopAutoplay() {
      isAutoplaying = false;
      presPlayBtn.textContent = '▶ Play';
      presPlayBtn.classList.add('pres-btn-accent');
      if (autoplayTimer) clearInterval(autoplayTimer);
      autoplayTimer = null;
    }

    document.getElementById('pres-next-btn').onclick = () => {
      renderSlide((currentSlide + 1) % slidesList.length);
    };
    document.getElementById('pres-prev-btn').onclick = () => {
      renderSlide((currentSlide - 1 + slidesList.length) % slidesList.length);
    };
    presPlayBtn.onclick = () => {
      if (isAutoplaying) stopAutoplay();
      else startAutoplay();
    };
    document.getElementById('pres-exit-btn').onclick = () => togglePresentationMode(false);
    togglePresBtn.onclick = () => togglePresentationMode(!isPresActive);

    // Keyboard Shortcuts for Presentation
    window.addEventListener('keydown', (e) => {
      if (!isPresActive) return;
      if (e.key === 'ArrowRight' || e.key === 'PageDown') {
        renderSlide((currentSlide + 1) % slidesList.length);
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        renderSlide((currentSlide - 1 + slidesList.length) % slidesList.length);
      } else if (e.key === ' ') {
        e.preventDefault();
        if (isAutoplaying) stopAutoplay();
        else startAutoplay();
      } else if (e.key === 'Escape') {
        togglePresentationMode(false);
      }
    });

    if (isPresActive) {
      setTimeout(() => togglePresentationMode(true), 150);
    }

    setTimeout(fitView, 120);
  </script>
</body>
</html>`;
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}
