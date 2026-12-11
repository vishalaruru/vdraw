import React, { useState, useMemo } from 'react';
import { sanitizeSvg } from '../services/htmlSanitizer';
import {
  X,
  Download,
  Copy,
  Check,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Sparkles,
  Image as ImageIcon,
  FileCode,
} from 'lucide-react';
import {
  generateEditorialSvg,
  EditorialTheme,
  EditorialSvgResult,
} from '../services/editorialSvgGenerator';

interface EditorialSvgModalProps {
  isOpen: boolean;
  onClose: () => void;
  xml: string;
}

export const EditorialSvgModal: React.FC<EditorialSvgModalProps> = ({
  isOpen,
  onClose,
  xml,
}) => {
  const [theme, setTheme] = useState<EditorialTheme>('editorial-light');
  const [zoom, setZoom] = useState(1);
  const [copiedSvg, setCopiedSvg] = useState(false);
  const [copiedHtml, setCopiedHtml] = useState(false);

  const result: EditorialSvgResult = useMemo(() => {
    return generateEditorialSvg(xml, { theme });
  }, [xml, theme]);

  if (!isOpen) return null;

  const handleCopySvg = () => {
    navigator.clipboard.writeText(result.svg);
    setCopiedSvg(true);
    setTimeout(() => setCopiedSvg(false), 2000);
  };

  const handleCopyHtmlEmbed = () => {
    const html = `<div style="max-width: 100%; overflow: auto;">\n${result.svg}\n</div>`;
    navigator.clipboard.writeText(html);
    setCopiedHtml(true);
    setTimeout(() => setCopiedHtml(false), 2000);
  };

  const handleDownloadSvg = () => {
    const blob = new Blob([result.svg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${result.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-editorial.svg`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleDownloadPng = () => {
    try {
      const img = new Image();
      const svgBlob = new Blob([result.svg], { type: 'image/svg+xml;charset=utf-8' });
      const url = URL.createObjectURL(svgBlob);

      img.onload = () => {
        const canvas = document.createElement('canvas');
        const scale = 2; // 2x Retina resolution
        canvas.width = (img.width || 1200) * scale;
        canvas.height = (img.height || 750) * scale;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.scale(scale, scale);
          ctx.drawImage(img, 0, 0);
          const pngUrl = canvas.toDataURL('image/png');
          const a = document.createElement('a');
          a.href = pngUrl;
          a.download = `${result.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-editorial.png`;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
        }
        URL.revokeObjectURL(url);
      };
      img.src = url;
    } catch (err) {
      console.error('Failed to export PNG', err);
    }
  };

  const handleZoomIn = () => setZoom((z) => Math.min(z + 0.15, 2.5));
  const handleZoomOut = () => setZoom((z) => Math.max(z - 0.15, 0.4));
  const handleResetZoom = () => setZoom(1);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="bg-white border border-slate-200/90 shadow-2xl rounded-2xl w-full max-w-6xl h-[92vh] flex flex-col overflow-hidden animate-in zoom-in-95 duration-150">
        
        {/* Header */}
        <div className="px-6 py-3.5 border-b border-slate-100 flex items-center justify-between shrink-0 bg-gradient-to-r from-amber-50/60 via-orange-50/30 to-white">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-amber-500 to-orange-500 text-white flex items-center justify-center shadow-md">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-slate-900">
                  Editorial Architecture Card
                </h2>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-orange-100 text-orange-800 border border-orange-200">
                  diagram-design aesthetic
                </span>
              </div>
              <p className="text-xs text-slate-500">
                Publication-ready editorial SVG card • Zero drop shadows • Hairline borders • Focused accent
              </p>
            </div>
          </div>

          {/* Action Toolbar */}
          <div className="flex items-center gap-2 flex-wrap">
            {/* Theme Selector */}
            <div className="flex items-center bg-slate-100 p-0.5 rounded-lg border border-slate-200 text-xs">
              <button
                type="button"
                onClick={() => setTheme('editorial-light')}
                className={`px-2.5 py-1 rounded-md font-semibold text-[11px] transition-all cursor-pointer ${
                  theme === 'editorial-light'
                    ? 'bg-white text-orange-600 shadow-2xs font-bold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Editorial Light
              </button>
              <button
                type="button"
                onClick={() => setTheme('executive-dark')}
                className={`px-2.5 py-1 rounded-md font-semibold text-[11px] transition-all cursor-pointer ${
                  theme === 'executive-dark'
                    ? 'bg-white text-orange-600 shadow-2xs font-bold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Executive Dark
              </button>
              <button
                type="button"
                onClick={() => setTheme('warm-paper')}
                className={`px-2.5 py-1 rounded-md font-semibold text-[11px] transition-all cursor-pointer ${
                  theme === 'warm-paper'
                    ? 'bg-white text-orange-600 shadow-2xs font-bold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Warm Paper
              </button>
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

            {/* Copy SVG */}
            <button
              type="button"
              onClick={handleCopySvg}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer"
            >
              {copiedSvg ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                  <span className="text-emerald-700 font-bold">Copied SVG</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 text-slate-500" />
                  <span>Copy SVG</span>
                </>
              )}
            </button>

            {/* Download SVG */}
            <button
              type="button"
              onClick={handleDownloadSvg}
              className="px-3 py-1.5 rounded-lg bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer shadow-xs"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download SVG</span>
            </button>

            {/* Download PNG */}
            <button
              type="button"
              onClick={handleDownloadPng}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer"
            >
              <ImageIcon className="w-3.5 h-3.5 text-slate-500" />
              <span>PNG (2x)</span>
            </button>

            {/* Close */}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors ml-1"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* System Summary Bar */}
        <div className="px-6 py-2.5 bg-slate-50 border-b border-slate-100 flex items-center justify-between text-xs text-slate-600 flex-wrap gap-2">
          <div className="flex items-center gap-3">
            <span className="font-semibold text-slate-900">{result.title}</span>
            <span className="text-slate-300">•</span>
            <span className="font-mono text-[11px] text-slate-600">{result.pattern}</span>
            <span className="text-slate-300">•</span>
            <span className="text-[11px] text-emerald-700 font-bold">
              Composite SLA: {result.compositeAvailability}% ({result.slaTier})
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopyHtmlEmbed}
              className="text-[11px] font-semibold text-orange-600 hover:text-orange-700 flex items-center gap-1 cursor-pointer"
            >
              <FileCode className="w-3.5 h-3.5" />
              <span>{copiedHtml ? 'Copied HTML!' : 'Copy HTML Embed'}</span>
            </button>
          </div>
        </div>

        {/* Main Canvas Preview Area */}
        <div
          className={`flex-1 overflow-auto flex items-center justify-center p-8 transition-colors ${
            theme === 'executive-dark'
              ? 'bg-slate-950'
              : theme === 'warm-paper'
              ? 'bg-[#f5f2ec]'
              : 'bg-slate-100/70'
          }`}
        >
          <div
            style={{
              transform: `scale(${zoom})`,
              transformOrigin: 'center center',
              transition: 'transform 0.15s ease-out',
            }}
            className="flex items-center justify-center max-w-full max-h-full overflow-visible select-none shadow-xl rounded-xl"
            dangerouslySetInnerHTML={{ __html: sanitizeSvg(result.svg) }}
          />
        </div>

        {/* Footer Notes: Design System Standards */}
        <div className="px-6 py-2.5 border-t border-slate-100 bg-white flex items-center justify-between text-[11px] text-slate-500">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-orange-500" />
            <span>
              <strong>Design System:</strong> Based on Cathryn Lavery&apos;s editorial design rules: hairline borders, 4px grid, single focal accent, and zero drop shadows.
            </span>
          </div>
          <span className="font-mono text-[10px] text-slate-400">
            {result.nodeCount} Nodes • {result.edgeCount} Edges
          </span>
        </div>
      </div>
    </div>
  );
};
