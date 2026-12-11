import React from 'react';
import { DollarSign, Zap, ShieldCheck, X } from 'lucide-react';
import { CanvasHeatmapResult, HeatmapMode } from '../services/canvasHeatmap';

interface HeatmapOverlayBarProps {
  isActive: boolean;
  mode: HeatmapMode | null;
  result: CanvasHeatmapResult | null;
  onSelectMode: (mode: HeatmapMode) => void;
  onClear: () => void;
}

export const HeatmapOverlayBar: React.FC<HeatmapOverlayBarProps> = ({
  isActive,
  mode,
  result,
  onSelectMode,
  onClear,
}) => {
  if (!isActive || !mode || !result) return null;

  const modes: { id: HeatmapMode; label: string; icon: React.ReactNode }[] = [
    { id: 'cost', label: 'FinOps Cost', icon: <DollarSign className="w-3.5 h-3.5" /> },
    { id: 'latency', label: 'P95 Latency', icon: <Zap className="w-3.5 h-3.5" /> },
    { id: 'security', label: 'Security', icon: <ShieldCheck className="w-3.5 h-3.5" /> },
  ];

  return (
    <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 bg-white/95 backdrop-blur-md border border-slate-200 shadow-2xl rounded-2xl px-4 py-2.5 flex flex-wrap items-center gap-3 max-w-[95vw] animate-in fade-in slide-in-from-bottom-2 duration-150">
      {/* Mode Switcher */}
      <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl">
        {modes.map((m) => (
          <button
            key={m.id}
            type="button"
            onClick={() => onSelectMode(m.id)}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
              mode === m.id
                ? 'bg-slate-900 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-white/70'
            }`}
          >
            {m.icon}
            <span>{m.label}</span>
          </button>
        ))}
      </div>

      {/* Color Legend */}
      <div className="flex items-center gap-2.5 text-[10.5px] font-semibold text-slate-700 border-l border-slate-200 pl-3">
        <span className="flex items-center gap-1">
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 border border-emerald-700 inline-block" />
          {result.legend.low}
        </span>
        <span className="flex items-center gap-1">
          <span className="w-2.5 h-2.5 rounded-full bg-amber-400 border border-amber-600 inline-block" />
          {result.legend.medium}
        </span>
        <span className="flex items-center gap-1">
          <span className="w-2.5 h-2.5 rounded-full bg-rose-500 border border-rose-700 inline-block" />
          {result.legend.high}
        </span>
      </div>

      {/* Summary */}
      <div className="hidden lg:block text-[11px] text-slate-500 border-l border-slate-200 pl-3 max-w-xs truncate" title={result.summary}>
        {result.summary}
      </div>

      {/* Clear / Restore Button */}
      <button
        type="button"
        onClick={onClear}
        className="ml-auto flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-slate-100 hover:bg-rose-50 text-slate-700 hover:text-rose-700 border border-slate-200 hover:border-rose-200 transition-colors cursor-pointer"
        title="Restore original diagram colors"
      >
        <X className="w-3.5 h-3.5" />
        <span>Clear</span>
      </button>
    </div>
  );
};
