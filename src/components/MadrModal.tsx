import React, { useMemo, useState } from 'react';
import { X, FileText, Copy, Check, Download, Printer } from 'lucide-react';
import { generateMadrDocument } from '../services/madrGenerator';
import { openArbSignOffPrintWindow } from '../services/arbReportPrinter';

interface MadrModalProps {
  isOpen: boolean;
  onClose: () => void;
  xml: string;
}

export const MadrModal: React.FC<MadrModalProps> = ({ isOpen, onClose, xml }) => {
  const [viewMode, setViewMode] = useState<'cards' | 'markdown'>('cards');
  const [copied, setCopied] = useState(false);

  const report = useMemo(() => {
    if (!isOpen) return null;
    return generateMadrDocument(xml);
  }, [isOpen, xml]);

  if (!isOpen || !report) return null;

  const handleCopy = () => {
    navigator.clipboard.writeText(report.markdown);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownload = () => {
    const blob = new Blob([report.markdown], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ADR-${report.generatedAt}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-150">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-4xl max-h-[88vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between bg-gradient-to-r from-slate-50 via-indigo-50/40 to-blue-50/30">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center shadow-sm">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-black text-slate-900">Stateless MADR 3.0 &amp; ARB Sign-Off</h2>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                  {report.records.length} Decisions
                </span>
              </div>
              <p className="text-[11px] text-slate-500">
                ~${report.metrics.monthlyCostUsd}/mo • {report.metrics.compositeSlaPct}% Composite SLA • {report.metrics.criticalP95Ms}ms Critical P95
              </p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Toolbar */}
        <div className="px-5 py-2.5 border-b border-slate-100 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1 bg-slate-200/80 p-0.5 rounded-lg">
            <button
              type="button"
              onClick={() => setViewMode('cards')}
              className={`px-3 py-1 rounded-md text-xs font-bold cursor-pointer ${
                viewMode === 'cards' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              Decision Cards
            </button>
            <button
              type="button"
              onClick={() => setViewMode('markdown')}
              className={`px-3 py-1 rounded-md text-xs font-bold cursor-pointer ${
                viewMode === 'markdown' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              Raw MADR Markdown
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => openArbSignOffPrintWindow(xml)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white shadow-xs cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>ARB Sign-Off PDF / Print</span>
            </button>
            <button
              type="button"
              onClick={handleCopy}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'Copied' : 'Copy MD'}</span>
            </button>
            <button
              type="button"
              onClick={handleDownload}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download .md</span>
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto flex-1 space-y-4">
          {viewMode === 'markdown' ? (
            <pre className="p-4 rounded-xl bg-slate-900 text-slate-100 text-xs font-mono whitespace-pre-wrap leading-relaxed">
              {report.markdown}
            </pre>
          ) : (
            report.records.map((rec) => (
              <div key={rec.id} className="border border-slate-200 rounded-xl p-4 bg-white shadow-2xs space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-slate-900">
                    {rec.id}: {rec.title}
                  </h3>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${
                      rec.status === 'Accepted'
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-amber-50 text-amber-700 border-amber-200'
                    }`}
                  >
                    {rec.status}
                  </span>
                </div>
                <p className="text-xs text-slate-600">{rec.context}</p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                  <div className="bg-slate-50 rounded-lg p-3 border border-slate-100">
                    <div className="font-bold text-slate-700 mb-1">Considered Options</div>
                    <ul className="space-y-1 text-slate-600">
                      {rec.options.map((opt) => (
                        <li key={opt.name}>
                          <span className={opt.chosen ? 'font-bold text-indigo-700' : ''}>
                            {opt.chosen ? '✓ ' : '• '}
                            {opt.name}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div className="bg-slate-50 rounded-lg p-3 border border-slate-100">
                    <div className="font-bold text-slate-700 mb-1">Outcome &amp; Consequences</div>
                    <p className="text-slate-700 mb-1.5">{rec.outcome}</p>
                    {rec.negativeConsequences.map((n, idx) => (
                      <div key={idx} className="text-[11px] text-amber-700">
                        ⚠ {n}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
