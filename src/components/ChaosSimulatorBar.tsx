import React, { useState, useRef, useEffect } from 'react';
import {
  Flame,
  Square,
  AlertOctagon,
  CheckCircle2,
  AlertTriangle,
  GripVertical,
  ChevronDown,
  ChevronUp,
  Info,
  Wrench,
  Copy,
  Check,
} from 'lucide-react';
import { BlastRadiusResult } from '../services/chaosSimulator';
import { ParsedTopologyNode } from '../services/architectureAuditor';

interface ChaosSimulatorBarProps {
  isActive: boolean;
  nodes: ParsedTopologyNode[];
  selectedNodeId: string;
  result: BlastRadiusResult | null;
  onSelectNode: (nodeId: string) => void;
  onStop: () => void;
}

export const ChaosSimulatorBar: React.FC<ChaosSimulatorBarProps> = ({
  isActive,
  nodes,
  selectedNodeId,
  result,
  onSelectNode,
  onStop,
}) => {
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [showDetails, setShowDetails] = useState(false);
  const [detailsTab, setDetailsTab] = useState<'impacted' | 'resilient' | 'mitigation'>('impacted');
  const [copied, setCopied] = useState(false);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const dragStartRef = useRef<{ mouseX: number; mouseY: number; elemX: number; elemY: number } | null>(null);

  useEffect(() => {
    if (!isActive) {
      setPos(null);
      setShowDetails(false);
    }
  }, [isActive]);

  const handleMouseDown = (e: React.MouseEvent) => {
    if (e.button !== 0) return;
    const target = e.target as HTMLElement;
    if (target.closest('select, button, a, input, option, textarea')) return;

    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();

    dragStartRef.current = {
      mouseX: e.clientX,
      mouseY: e.clientY,
      elemX: rect.left,
      elemY: rect.top,
    };
    setIsDragging(true);

    const handleMouseMove = (moveEvent: MouseEvent) => {
      if (!dragStartRef.current) return;
      const dx = moveEvent.clientX - dragStartRef.current.mouseX;
      const dy = moveEvent.clientY - dragStartRef.current.mouseY;
      const newX = Math.max(12, Math.min(window.innerWidth - 300, dragStartRef.current.elemX + dx));
      const newY = Math.max(12, Math.min(window.innerHeight - 100, dragStartRef.current.elemY + dy));
      setPos({ x: newX, y: newY });
    };

    const handleMouseUp = () => {
      dragStartRef.current = null;
      setIsDragging(false);
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
  };

  if (!isActive) return null;

  // Filter out any empty, non-standard, or container entries for clean dropdown display
  const validNodes = nodes.filter(
    (n) => !n.isContainer && n.type !== 'container' && (n.label || '').trim().length > 0
  );

  const containerStyle: React.CSSProperties = pos
    ? {
        position: 'fixed',
        left: `${pos.x}px`,
        top: `${pos.y}px`,
        transform: 'none',
        maxWidth: 'calc(100vw - 32px)',
        zIndex: 50,
      }
    : {
        position: 'fixed',
        top: '52px',
        left: '50%',
        transform: 'translateX(-50%)',
        maxWidth: 'calc(100vw - 32px)',
        zIndex: 40,
      };

  const handleCopyReport = () => {
    if (!result) return;
    const reportText = `[CHAOS SIMULATOR BLAST RADIUS REPORT]
Target Outage: ${result.failedNode.label} (${result.failedNode.type})
Criticality: ${result.criticality} (${result.impactPercentage}% System Impact)
Summary: ${result.summary}

ROOT CAUSE & WHY:
${result.rootCauseAnalysis}

IMPACTED DOWNSTREAMS & DEPENDENCIES (${result.impactedDetails.length}):
${result.impactedDetails.map((d, i) => `${i + 1}. [${d.label}] (${d.type}) — ${d.impactCategory}: ${d.reason}`).join('\n')}

SAFE / RESILIENT NODES (${result.resilientDetails.length}):
${result.resilientDetails.map((r, i) => `${i + 1}. [${r.label}] (${r.type}) — ${r.reason}`).join('\n')}

RECOMMENDED SRE MITIGATION:
${result.mitigationSteps.map((m, i) => `${i + 1}. ${m}`).join('\n')}`;

    navigator.clipboard.writeText(reportText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div
      ref={containerRef}
      style={containerStyle}
      className={`bg-slate-900/95 backdrop-blur-md text-white rounded-2xl shadow-2xl border border-rose-500/50 animate-in slide-in-from-top-3 duration-200 text-xs shrink-0 select-none overflow-hidden ${
        showDetails ? 'w-[740px] max-w-[95vw]' : 'w-auto max-w-[95vw]'
      } ${isDragging ? 'ring-2 ring-rose-400' : ''}`}
    >
      {/* Top Floating Control Bar */}
      <div className="px-3 py-2 flex items-center gap-2.5 w-full overflow-x-auto scrollbar-thin scrollbar-thumb-slate-700/80">
        {/* Drag Grip Handle */}
        <div
          onMouseDown={handleMouseDown}
          className="text-slate-500 hover:text-slate-300 transition-colors cursor-grab active:cursor-grabbing p-1 shrink-0"
          title="Click and drag to reposition widget"
        >
          <GripVertical className="w-4 h-4" />
        </div>

        {/* Title & Live Status */}
        <div
          onMouseDown={handleMouseDown}
          className="flex items-center gap-2 shrink-0 cursor-grab active:cursor-grabbing"
          title="Click and drag to reposition widget"
        >
          <div className="w-6 h-6 rounded-lg bg-rose-600 text-white flex items-center justify-center animate-pulse shrink-0">
            <Flame className="w-3.5 h-3.5 fill-white" />
          </div>
          <div className="leading-tight shrink-0">
            <span className="font-bold text-[11px] text-rose-300 flex items-center gap-1">
              <span>Chaos Simulator</span>
            </span>
            <div className="text-[9px] text-slate-400">Blast radius analysis</div>
          </div>
        </div>

        <div className="hidden sm:block h-5 w-[1px] bg-slate-700 shrink-0" />

        {/* Target Selector */}
        <div className="flex items-center gap-1.5 shrink-0">
          <span className="text-[11px] text-slate-400 font-semibold shrink-0">Target:</span>
          <select
            value={selectedNodeId}
            onChange={(e) => onSelectNode(e.target.value)}
            className="w-32 sm:w-40 bg-slate-800 border border-slate-700 text-white text-xs rounded-lg px-2 py-1 focus:outline-none focus:ring-2 focus:ring-rose-500 font-medium truncate shrink-0 cursor-pointer"
            title={validNodes.find((n) => n.id === selectedNodeId)?.label || 'Select crash target'}
          >
            {validNodes.map((n) => {
              const clean = (n.label || '').replace(/[\r\n\t]+/g, ' ').trim();
              const truncated = clean.length > 20 ? clean.slice(0, 18) + '…' : clean;
              return (
                <option key={n.id} value={n.id} title={`${clean} (${n.type})`}>
                  {truncated} ({n.type})
                </option>
              );
            })}
          </select>
        </div>

        {/* Metrics Banner */}
        {result && (
          <div className="flex items-center gap-2 text-[11px] bg-slate-800/90 px-2.5 py-1 rounded-xl border border-slate-700 shrink-0">
            <div className="flex items-center gap-1 shrink-0">
              <span className="text-slate-400">Impact:</span>
              <span
                className={`font-black ${
                  result.impactPercentage > 60
                    ? 'text-rose-400'
                    : result.impactPercentage > 30
                    ? 'text-amber-400'
                    : 'text-emerald-400'
                }`}
              >
                {result.impactPercentage}%
              </span>
            </div>

            <div className="flex items-center gap-1 text-rose-400 font-semibold shrink-0" title={`${result.failedNodes.length} Failed`}>
              <AlertOctagon className="w-3.5 h-3.5" />
              <span>{result.failedNodes.length} Fail</span>
            </div>

            <div className="flex items-center gap-1 text-amber-400 font-semibold shrink-0" title={`${result.degradedNodes.length} Degraded`}>
              <AlertTriangle className="w-3.5 h-3.5" />
              <span>{result.degradedNodes.length} Degr</span>
            </div>

            <div className="flex items-center gap-1 text-emerald-400 font-semibold shrink-0" title={`${result.resilientNodes.length} Resilient`}>
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>{result.resilientNodes.length} Safe</span>
            </div>
          </div>
        )}

        {/* Right Side: Why & Downstreams and Exit Button */}
        {result && (
          <button
            type="button"
            onClick={() => setShowDetails(!showDetails)}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold transition-all shrink-0 ml-auto cursor-pointer ${
              showDetails
                ? 'bg-rose-600 text-white shadow-md'
                : 'bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 border border-rose-500/40'
            }`}
            title="Inspect why this outage propagates and what downstreams are impacted"
          >
            <span>Why &amp; Downstreams</span>
            <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-rose-950 text-rose-200 border border-rose-700">
              {result.impactedDetails.length}
            </span>
            {showDetails ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
        )}

        {/* Stop Button */}
        <button
          type="button"
          onClick={onStop}
          className="flex items-center gap-1 px-2.5 py-1 bg-slate-700 hover:bg-slate-600 active:bg-slate-800 text-white rounded-lg text-xs font-bold transition-colors shrink-0 cursor-pointer"
          title="Exit Chaos Simulation and restore original styling"
        >
          <Square className="w-3 h-3 fill-white" />
          <span>Exit</span>
        </button>
      </div>

      {/* Expanded Details Panel: Why & Impacted Downstreams */}
      {showDetails && result && (
        <div className="border-t border-slate-800 bg-slate-950/90 p-4 rounded-b-2xl space-y-3.5 max-h-[70vh] overflow-y-auto cursor-default">
          {/* Header & Sub-Tabs */}
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
            <div>
              <div className="flex items-center gap-2">
                <span className="font-bold text-sm text-white">Outage Root Cause &amp; Downstream Impact</span>
                <span
                  className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full border ${
                    result.criticality === 'Critical'
                      ? 'bg-rose-500/20 text-rose-300 border-rose-500/50'
                      : result.criticality === 'Moderate'
                      ? 'bg-amber-500/20 text-amber-300 border-amber-500/50'
                      : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/50'
                  }`}
                >
                  {result.criticality.toUpperCase()} SEVERITY
                </span>
              </div>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Target: <strong className="text-rose-300">{result.failedNode.label}</strong> &bull; Total System Blast Radius: <strong className="text-white">{result.impactPercentage}%</strong>
              </p>
            </div>

            <div className="flex items-center gap-1.5 w-full sm:w-auto">
              <div className="flex items-center bg-slate-900 rounded-lg p-0.5 border border-slate-800">
                <button
                  type="button"
                  onClick={() => setDetailsTab('impacted')}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
                    detailsTab === 'impacted'
                      ? 'bg-rose-600 text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Impacted ({result.impactedDetails.length})
                </button>
                <button
                  type="button"
                  onClick={() => setDetailsTab('resilient')}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
                    detailsTab === 'resilient'
                      ? 'bg-emerald-600 text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Safe ({result.resilientDetails.length})
                </button>
                <button
                  type="button"
                  onClick={() => setDetailsTab('mitigation')}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
                    detailsTab === 'mitigation'
                      ? 'bg-indigo-600 text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Mitigation
                </button>
              </div>

              <button
                type="button"
                onClick={handleCopyReport}
                className="px-2 py-1 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg text-[11px] font-medium border border-slate-700 flex items-center gap-1 cursor-pointer ml-auto sm:ml-0"
                title="Copy failure mode report to clipboard"
              >
                {copied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3 text-slate-400" />}
                <span>{copied ? 'Copied' : 'Copy'}</span>
              </button>
            </div>
          </div>

          {/* Root Cause Banner (Why) */}
          <div className="bg-rose-950/40 border border-rose-500/30 rounded-xl p-3 space-y-1">
            <div className="flex items-center gap-1.5 text-xs font-bold text-rose-300">
              <Info className="w-4 h-4 text-rose-400 shrink-0" />
              <span>Why is this happening? (Causal Failure Propagation)</span>
            </div>
            <p className="text-[11.5px] text-slate-300 leading-relaxed font-normal">
              {result.rootCauseAnalysis}
            </p>
          </div>

          {/* Tab 1: Impacted Downstreams List */}
          {detailsTab === 'impacted' && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-[11px] text-slate-400 font-semibold px-1">
                <span>Direct &amp; Cascading Dependencies</span>
                <span>{result.impactedDetails.length} node(s) compromised</span>
              </div>

              {result.impactedDetails.length === 0 ? (
                <div className="p-4 rounded-xl bg-slate-900 border border-slate-800 text-center text-slate-400 text-xs">
                  No downstream or dependent components were impacted by this outage!
                </div>
              ) : (
                <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                  {result.impactedDetails.map((item, idx) => (
                    <div
                      key={idx}
                      className="p-2.5 rounded-xl bg-slate-900/90 border border-slate-800/80 hover:border-rose-500/40 transition-colors space-y-1.5"
                    >
                      <div className="flex items-center justify-between flex-wrap gap-1.5">
                        <div className="flex items-center gap-2">
                          <span className="w-2 h-2 rounded-full bg-rose-500 animate-ping" />
                          <span className="font-bold text-xs text-white">{item.label}</span>
                          <span className="text-[10px] px-1.5 py-0.2 rounded bg-slate-800 text-slate-400 border border-slate-700">
                            {item.type}
                          </span>
                        </div>

                        <div className="flex items-center gap-1.5 text-[10px]">
                          <span
                            className={`px-2 py-0.2 rounded-full font-bold border ${
                              item.severity === 'Critical'
                                ? 'bg-rose-500/20 text-rose-300 border-rose-500/40'
                                : 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                            }`}
                          >
                            {item.impactCategory}
                          </span>
                          <span className="text-slate-500 font-mono">Hop {item.hopDistance}</span>
                        </div>
                      </div>

                      <p className="text-[11px] text-slate-300 leading-relaxed font-normal pl-4 border-l-2 border-rose-500/30">
                        {item.reason}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Tab 2: Resilient Nodes */}
          {detailsTab === 'resilient' && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-[11px] text-slate-400 font-semibold px-1">
                <span>Resilient &amp; Decoupled Components</span>
                <span className="text-emerald-400">{result.resilientDetails.length} node(s) safe</span>
              </div>

              <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                {result.resilientDetails.map((item, idx) => (
                  <div
                    key={idx}
                    className="p-2.5 rounded-xl bg-slate-900/90 border border-slate-800/80 space-y-1"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                        <span className="font-bold text-xs text-white">{item.label}</span>
                        <span className="text-[10px] px-1.5 py-0.2 rounded bg-slate-800 text-slate-400 border border-slate-700">
                          {item.type}
                        </span>
                      </div>
                      <span className="text-[10px] text-emerald-400 font-bold bg-emerald-500/10 px-2 py-0.2 rounded border border-emerald-500/30">
                        Safe
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400 leading-relaxed pl-5 font-normal">
                      {item.reason}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Tab 3: Mitigation Plan */}
          {detailsTab === 'mitigation' && (
            <div className="space-y-2.5">
              <div className="flex items-center gap-1.5 text-xs font-bold text-indigo-300">
                <Wrench className="w-4 h-4 text-indigo-400" />
                <span>SRE &amp; Architectural Mitigation Recommendations</span>
              </div>

              <div className="space-y-2">
                {result.mitigationSteps.map((step, idx) => (
                  <div key={idx} className="flex items-start gap-2.5 p-2.5 rounded-xl bg-slate-900 border border-slate-800">
                    <div className="w-5 h-5 rounded-full bg-indigo-600 text-white flex items-center justify-center text-[10px] font-bold shrink-0 mt-0.5">
                      {idx + 1}
                    </div>
                    <p className="text-[11.5px] text-slate-300 leading-relaxed font-normal">{step}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};