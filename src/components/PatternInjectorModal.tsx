import React, { useMemo } from 'react';
import { X, PlusCircle, CheckCircle2 } from 'lucide-react';
import { detectMissingPatterns, PatternId } from '../services/patternInjector';

interface PatternInjectorModalProps {
  isOpen: boolean;
  onClose: () => void;
  xml: string;
  onInjectPattern: (patternId: PatternId) => void;
}

export const PatternInjectorModal: React.FC<PatternInjectorModalProps> = ({
  isOpen,
  onClose,
  xml,
  onInjectPattern,
}) => {
  const suggestions = useMemo(() => {
    if (!isOpen) return [];
    return detectMissingPatterns(xml);
  }, [isOpen, xml]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-150">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between bg-slate-50">
          <div>
            <h2 className="text-base font-black text-slate-900">1-Click Architectural Pattern Injectors</h2>
            <p className="text-[11px] text-slate-500">
              Detects missing resilience &amp; security building blocks and inserts them onto your canvas.
            </p>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-3">
          {suggestions.length === 0 ? (
            <div className="p-6 text-center rounded-xl bg-emerald-50 border border-emerald-200 space-y-1.5">
              <CheckCircle2 className="w-7 h-7 text-emerald-600 mx-auto" />
              <div className="text-sm font-bold text-emerald-900">No missing core patterns detected!</div>
              <div className="text-xs text-emerald-700">
                Your canvas already covers edge WAF, DLQ buffering, and caching—or add edge/queue/DB nodes first.
              </div>
            </div>
          ) : (
            suggestions.map((s) => (
              <div
                key={s.id}
                className="p-3.5 rounded-xl border border-slate-200 bg-white flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-slate-900">{s.title}</span>
                    <span className="px-1.5 py-0.5 rounded text-[9px] font-extrabold bg-indigo-50 text-indigo-700 border border-indigo-200">
                      {s.category}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-0.5">{s.description}</p>
                </div>
                <button
                  type="button"
                  onClick={() => onInjectPattern(s.id)}
                  className="shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white shadow-xs cursor-pointer"
                >
                  <PlusCircle className="w-3.5 h-3.5" />
                  <span>Inject</span>
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
