import React from 'react';
import { ChevronLeft, ChevronRight, X, Route } from 'lucide-react';
import { DebugHop } from '../services/requestDebugger';

interface RequestDebuggerBarProps {
  isActive: boolean;
  hops: DebugHop[];
  currentIndex: number;
  onPrev: () => void;
  onNext: () => void;
  onClose: () => void;
}

export const RequestDebuggerBar: React.FC<RequestDebuggerBarProps> = ({
  isActive,
  hops,
  currentIndex,
  onPrev,
  onNext,
  onClose,
}) => {
  if (!isActive || hops.length === 0) return null;

  const hop = hops[currentIndex] || hops[0];

  return (
    <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 bg-slate-900 text-white border border-slate-700 shadow-2xl rounded-2xl px-4 py-3 flex flex-wrap items-center gap-4 max-w-[95vw] animate-in fade-in slide-in-from-bottom-2 duration-150">
      <div className="flex items-center gap-2">
        <div className="w-7 h-7 rounded-lg bg-indigo-600 flex items-center justify-center">
          <Route className="w-4 h-4 text-white" />
        </div>
        <div>
          <div className="text-[11px] font-black text-indigo-300 uppercase tracking-wide">
            Hop {hop.step} of {hops.length} • {hop.label}
          </div>
          <div className="text-[11px] text-slate-300">
            <span className="font-semibold text-white">{hop.protocol}</span> • {hop.authCheck} •{' '}
            <span className="text-emerald-400 font-bold">+{hop.hopP95Ms}ms (Total {hop.cumulativeP95Ms}ms P95)</span>
          </div>
          <div className="text-[10px] text-amber-300">On failure: {hop.failureFallback}</div>
        </div>
      </div>

      <div className="flex items-center gap-1.5 ml-auto">
        <button
          type="button"
          onClick={onPrev}
          disabled={currentIndex <= 0}
          className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 cursor-pointer"
          title="Previous Hop"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={onNext}
          disabled={currentIndex >= hops.length - 1}
          className="p-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 cursor-pointer"
          title="Next Hop"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={onClose}
          className="p-1.5 rounded-lg bg-slate-800 hover:bg-rose-600 text-slate-300 hover:text-white cursor-pointer"
          title="Exit Request Debugger"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
