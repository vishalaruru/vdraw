import React, { useMemo, useState } from 'react';
import { X, TrendingUp, AlertTriangle } from 'lucide-react';
import { simulateScaleWhatIf } from '../services/whatIfSimulator';

interface WhatIfScaleModalProps {
  isOpen: boolean;
  onClose: () => void;
  xml: string;
}

export const WhatIfScaleModal: React.FC<WhatIfScaleModalProps> = ({ isOpen, onClose, xml }) => {
  const [multiplier, setMultiplier] = useState<number>(5);

  const report = useMemo(() => {
    if (!isOpen) return null;
    return simulateScaleWhatIf(xml, multiplier);
  }, [isOpen, xml, multiplier]);

  if (!isOpen || !report) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-150">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-3xl max-h-[88vh] flex flex-col overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between bg-gradient-to-r from-slate-50 via-amber-50/40 to-rose-50/30">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-xl bg-amber-600 text-white flex items-center justify-center shadow-sm">
              <TrendingUp className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-black text-slate-900">Match-Day / 10x Traffic What-If Simulator</h2>
              <p className="text-[11px] text-slate-500">
                Stateless client-side capacity, cost &amp; P95 latency stress model
              </p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4">
          {/* Scale Slider */}
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-700">Traffic Scale Multiplier</span>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-black bg-slate-900 text-white">
                {multiplier}x Load
              </span>
            </div>
            <input
              type="range"
              min={1}
              max={15}
              step={1}
              value={multiplier}
              onChange={(e) => setMultiplier(Number(e.target.value))}
              className="w-full accent-amber-600 cursor-pointer"
            />
            <div className="flex justify-between text-[10px] text-slate-400 font-semibold">
              <span>1x (Baseline)</span>
              <span>5x (Peak Evening)</span>
              <span>10x (Live Match Event)</span>
              <span>15x (Extreme Surge)</span>
            </div>
          </div>

          {/* KPI Strip */}
          <div className="grid grid-cols-3 gap-3">
            <div className="p-3 rounded-xl border border-slate-200 bg-white">
              <div className="text-[10px] font-bold uppercase text-slate-400">Projected Spend</div>
              <div className="text-lg font-black text-slate-900 mt-0.5">
                ${report.scaledMonthlyCostUsd}/mo
              </div>
              <div className="text-[11px] text-slate-500">Base: ${report.baseMonthlyCostUsd}/mo</div>
            </div>
            <div className="p-3 rounded-xl border border-slate-200 bg-white">
              <div className="text-[10px] font-bold uppercase text-slate-400">Projected P95 Latency</div>
              <div className="text-lg font-black text-slate-900 mt-0.5">{report.scaledP95Ms}ms</div>
              <div className="text-[11px] text-slate-500">Base: {report.baseP95Ms}ms</div>
            </div>
            <div className="p-3 rounded-xl border border-slate-200 bg-white">
              <div className="text-[10px] font-bold uppercase text-slate-400">Saturation Risks</div>
              <div className={`text-lg font-black mt-0.5 ${report.saturatedCount > 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
                {report.saturatedCount} Saturated
              </div>
              <div className="text-[11px] text-slate-500">{report.warningCount} Warning(s)</div>
            </div>
          </div>

          {/* Node Impacts */}
          <div className="space-y-2">
            {report.nodeImpacts.map((n) => (
              <div key={n.nodeId} className="p-3 rounded-xl border border-slate-200 flex items-center justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-bold text-slate-900 truncate">{n.label}</div>
                  <div className="text-[11px] text-slate-500 truncate">{n.bottleneckNote}</div>
                </div>
                <div className="w-32 shrink-0">
                  <div className="flex justify-between text-[10px] font-bold mb-1">
                    <span>{n.utilizationPct}% Util</span>
                    <span>{n.scaledP95Ms}ms</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className={`h-full ${
                        n.status === 'saturated'
                          ? 'bg-rose-500'
                          : n.status === 'warning'
                            ? 'bg-amber-500'
                            : 'bg-emerald-500'
                      }`}
                      style={{ width: `${n.utilizationPct}%` }}
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>

          {report.recommendations.length > 0 && (
            <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 space-y-1">
              <div className="flex items-center gap-1.5 text-xs font-bold text-amber-900">
                <AlertTriangle className="w-4 h-4 text-amber-600" />
                <span>Scale Recommendations ({multiplier}x)</span>
              </div>
              {report.recommendations.map((r, i) => (
                <div key={i} className="text-xs text-amber-800">• {r}</div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
