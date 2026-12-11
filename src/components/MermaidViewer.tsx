import React, { useState, useEffect, useRef } from 'react';
import { sanitizeSvg } from '../services/htmlSanitizer';
import {
  Code2,
  Eye,
  Copy,
  Check,
  Download,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Sparkles,
  AlertCircle,
  Palette,
  Image as ImageIcon,
} from 'lucide-react';
import { renderMermaid, THEMES } from 'beautiful-mermaid';

export interface MermaidViewerProps {
  code: string;
  className?: string;
  initialTheme?: string;
  initialMode?: 'diagram' | 'code';
  title?: string;
  height?: string;
}

const THEME_OPTIONS = [
  { id: 'zinc-light', label: 'Zinc Light', isDark: false },
  { id: 'github-light', label: 'GitHub Light', isDark: false },
  { id: 'catppuccin-latte', label: 'Warm Latte', isDark: false },
  { id: 'solarized-light', label: 'Solarized Light', isDark: false },
  { id: 'zinc-dark', label: 'Zinc Dark', isDark: true },
  { id: 'github-dark', label: 'GitHub Dark', isDark: true },
  { id: 'tokyo-night', label: 'Tokyo Night', isDark: true },
  { id: 'dracula', label: 'Dracula', isDark: true },
  { id: 'one-dark', label: 'One Dark', isDark: true },
];

export const MermaidViewer: React.FC<MermaidViewerProps> = ({
  code,
  className = '',
  initialTheme = 'zinc-light',
  initialMode = 'diagram',
  title,
  height = '420px',
}) => {
  const [mode, setMode] = useState<'diagram' | 'code'>(initialMode);
  const [theme, setTheme] = useState<string>(initialTheme);
  const [svgHtml, setSvgHtml] = useState<string>('');
  const [error, setError] = useState<string | null>(null);
  const [zoom, setZoom] = useState<number>(1);
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedSvg, setCopiedSvg] = useState(false);
  const [isRendering, setIsRendering] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const currentThemeConfig = THEME_OPTIONS.find((t) => t.id === theme) || THEME_OPTIONS[0];

  useEffect(() => {
    let isCancelled = false;
    if (!code || !code.trim()) {
      setSvgHtml('');
      setError(null);
      return;
    }

    const render = async () => {
      setIsRendering(true);
      setError(null);
      try {
        // Ensure proper newlines
        const cleanCode = code.trim();
        const themeColors = THEMES[theme] || THEMES['zinc-light'] || {};
        const svg = await renderMermaid(cleanCode, {
          ...themeColors,
          font: 'Plus Jakarta Sans, Inter, -apple-system, sans-serif',
        });
        if (!isCancelled) {
          setSvgHtml(svg);
          setError(null);
        }
      } catch (err: any) {
        if (!isCancelled) {
          console.warn('Failed to render beautiful-mermaid:', err);
          setError(err?.message || 'Syntax error in Mermaid specification.');
        }
      } finally {
        if (!isCancelled) {
          setIsRendering(false);
        }
      }
    };

    render();
    return () => {
      isCancelled = true;
    };
  }, [code, theme]);

  const handleCopyCode = () => {
    navigator.clipboard.writeText(code);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  const handleCopySvg = () => {
    if (!svgHtml) return;
    navigator.clipboard.writeText(svgHtml);
    setCopiedSvg(true);
    setTimeout(() => setCopiedSvg(false), 2000);
  };

  const handleDownloadSvg = () => {
    if (!svgHtml) return;
    const blob = new Blob([svgHtml], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mermaid-diagram-${Date.now()}.svg`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleDownloadPng = () => {
    if (!svgHtml) return;
    try {
      const img = new Image();
      const svgBlob = new Blob([svgHtml], { type: 'image/svg+xml;charset=utf-8' });
      const url = URL.createObjectURL(svgBlob);

      img.onload = () => {
        const canvas = document.createElement('canvas');
        const scale = 2; // High-res 2x
        canvas.width = (img.width || 800) * scale;
        canvas.height = (img.height || 600) * scale;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.scale(scale, scale);
          if (currentThemeConfig.isDark) {
            ctx.fillStyle = '#09090b';
            ctx.fillRect(0, 0, canvas.width, canvas.height);
          } else {
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, canvas.width, canvas.height);
          }
          ctx.drawImage(img, 0, 0);
          const pngUrl = canvas.toDataURL('image/png');
          const a = document.createElement('a');
          a.href = pngUrl;
          a.download = `mermaid-diagram-${Date.now()}.png`;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
        }
        URL.revokeObjectURL(url);
      };
      img.src = url;
    } catch (err) {
      console.error('PNG export failed', err);
    }
  };

  const handleZoomIn = () => setZoom((z) => Math.min(z + 0.2, 3));
  const handleZoomOut = () => setZoom((z) => Math.max(z - 0.2, 0.4));
  const handleResetZoom = () => setZoom(1);

  return (
    <div
      className={`rounded-xl border border-slate-200 overflow-hidden flex flex-col bg-white shadow-xs ${className}`}
    >
      {/* Viewer Header / Toolbar */}
      <div className="px-3.5 py-2 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-3 text-xs flex-wrap">
        {/* Left: Mode Toggle & Title */}
        <div className="flex items-center gap-2">
          {title && <span className="font-semibold text-slate-800 mr-1">{title}</span>}

          <div className="flex items-center bg-slate-200/80 p-0.5 rounded-lg">
            <button
              type="button"
              onClick={() => setMode('diagram')}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md font-semibold text-[11px] transition-all cursor-pointer ${
                mode === 'diagram'
                  ? 'bg-white text-orange-600 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
              <span>Visual Diagram</span>
            </button>
            <button
              type="button"
              onClick={() => setMode('code')}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md font-semibold text-[11px] transition-all cursor-pointer ${
                mode === 'code'
                  ? 'bg-white text-orange-600 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Code2 className="w-3.5 h-3.5" />
              <span>Mermaid Code</span>
            </button>
          </div>

          <span className="text-[10px] text-slate-600 flex items-center gap-1 bg-white px-2 py-0.5 rounded-full border border-slate-200">
            <Sparkles className="w-3 h-3 text-purple-500" />
            beautiful-mermaid
          </span>
        </div>

        {/* Right: Theme Selector & Action Controls */}
        <div className="flex items-center gap-1.5 flex-wrap">
          {mode === 'diagram' && (
            <>
              {/* Theme Dropdown */}
              <div className="flex items-center gap-1 bg-white border border-slate-200 rounded-lg px-2 py-0.5 text-[11px]">
                <Palette className="w-3 h-3 text-slate-500" />
                <select
                  value={theme}
                  onChange={(e) => setTheme(e.target.value)}
                  className="bg-transparent text-slate-700 font-medium focus:outline-none cursor-pointer text-[11px] pr-1"
                >
                  {THEME_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              {/* Zoom Controls */}
              <div className="flex items-center bg-white border border-slate-200 rounded-lg p-0.5">
                <button
                  type="button"
                  onClick={handleZoomOut}
                  title="Zoom Out"
                  className="p-1 hover:bg-slate-100 rounded text-slate-600 cursor-pointer"
                >
                  <ZoomOut className="w-3.5 h-3.5" />
                </button>
                <span className="px-1.5 text-[10px] font-mono text-slate-500 min-w-10 text-center">
                  {Math.round(zoom * 100)}%
                </span>
                <button
                  type="button"
                  onClick={handleZoomIn}
                  title="Zoom In"
                  className="p-1 hover:bg-slate-100 rounded text-slate-600 cursor-pointer"
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={handleResetZoom}
                  title="Reset Zoom"
                  className="p-1 hover:bg-slate-100 rounded text-slate-600 cursor-pointer border-l border-slate-100 ml-0.5"
                >
                  <RotateCcw className="w-3 h-3" />
                </button>
              </div>

              {/* Export SVG / PNG */}
              <button
                type="button"
                onClick={handleDownloadSvg}
                disabled={!svgHtml}
                title="Download as Vector SVG"
                className="flex items-center gap-1 px-2 py-1 bg-white hover:bg-slate-100 text-slate-700 rounded-lg border border-slate-200 text-[11px] font-medium transition-colors cursor-pointer disabled:opacity-50"
              >
                <Download className="w-3 h-3 text-slate-500" />
                <span>SVG</span>
              </button>

              <button
                type="button"
                onClick={handleDownloadPng}
                disabled={!svgHtml}
                title="Download as High-Res PNG"
                className="flex items-center gap-1 px-2 py-1 bg-white hover:bg-slate-100 text-slate-700 rounded-lg border border-slate-200 text-[11px] font-medium transition-colors cursor-pointer disabled:opacity-50"
              >
                <ImageIcon className="w-3 h-3 text-slate-500" />
                <span>PNG</span>
              </button>
            </>
          )}

          {/* Copy Code Button */}
          <button
            type="button"
            onClick={mode === 'diagram' ? handleCopySvg : handleCopyCode}
            title={mode === 'diagram' ? 'Copy SVG vector code' : 'Copy Mermaid syntax'}
            className="flex items-center gap-1 px-2 py-1 bg-white hover:bg-slate-100 text-slate-700 rounded-lg border border-slate-200 text-[11px] font-medium transition-colors cursor-pointer"
          >
            {mode === 'diagram' ? (
              copiedSvg ? (
                <>
                  <Check className="w-3 h-3 text-emerald-600" />
                  <span className="text-emerald-700 font-bold">Copied SVG</span>
                </>
              ) : (
                <>
                  <Copy className="w-3 h-3 text-slate-500" />
                  <span>Copy SVG</span>
                </>
              )
            ) : copiedCode ? (
              <>
                <Check className="w-3 h-3 text-emerald-600" />
                <span className="text-emerald-700 font-bold">Copied Code</span>
              </>
            ) : (
              <>
                <Copy className="w-3 h-3 text-slate-500" />
                <span>Copy Code</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Viewer Canvas Area */}
      <div
        ref={containerRef}
        style={{ height }}
        className={`relative overflow-auto flex items-center justify-center p-4 transition-colors ${
          currentThemeConfig.isDark ? 'bg-slate-950 text-slate-100' : 'bg-slate-50/70 text-slate-900'
        }`}
      >
        {mode === 'diagram' ? (
          error ? (
            <div className="p-6 bg-rose-50 border border-rose-200 rounded-xl text-rose-800 max-w-md text-center">
              <AlertCircle className="w-8 h-8 text-rose-500 mx-auto mb-2" />
              <h4 className="font-bold text-sm mb-1">Mermaid Render Error</h4>
              <p className="text-xs text-rose-600 mb-3">{error}</p>
              <button
                type="button"
                onClick={() => setMode('code')}
                className="px-3 py-1.5 bg-rose-600 text-white rounded-lg text-xs font-semibold hover:bg-rose-700 transition-colors"
              >
                Inspect Mermaid Code
              </button>
            </div>
          ) : isRendering ? (
            <div className="flex flex-col items-center justify-center gap-2 text-slate-400">
              <div className="w-6 h-6 border-2 border-orange-500 border-t-transparent rounded-full animate-spin" />
              <span className="text-xs">Rendering diagram with beautiful-mermaid...</span>
            </div>
          ) : svgHtml ? (
            <div
              style={{
                transform: `scale(${zoom})`,
                transformOrigin: 'center center',
                transition: 'transform 0.15s ease-out',
              }}
              className="w-full h-full flex items-center justify-center max-w-full max-h-full overflow-visible select-none"
              dangerouslySetInnerHTML={{ __html: sanitizeSvg(svgHtml) }}
            />
          ) : (
            <span className="text-xs text-slate-400">No diagram to display</span>
          )
        ) : (
          <div className="w-full h-full p-4 font-mono text-xs leading-relaxed overflow-auto select-all">
            <pre className={currentThemeConfig.isDark ? 'text-slate-300' : 'text-slate-800'}>
              {code}
            </pre>
          </div>
        )}
      </div>
    </div>
  );
};
