import React, { useState, useMemo, useEffect } from 'react';
import {
  Activity,
  Square,
  Network,
  Tag,
  Sliders,
  X,
  Check,
  Gauge,
  ArrowRight,
  AlertTriangle,
  Zap,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import {
  SimulationMode,
  FlowRate,
  CustomEdgeMetric,
  SurgeBottleneckFinding,
  extractDiagramEdgesForMetrics,
} from '../services/trafficSimulator';

interface TrafficSimulatorBarProps {
  isActive: boolean;
  mode: SimulationMode;
  onModeChange: (mode: SimulationMode) => void;
  onStop: () => void;
  nodes?: Array<{ id: string; label: string }>;
  selectedNodeId?: string;
  onSelectNode?: (nodeId: string) => void;
  flowRate?: FlowRate;
  onFlowRateChange?: (rate: FlowRate) => void;
  showBadges?: boolean;
  onToggleBadges?: () => void;
  customMetrics?: Record<string, CustomEdgeMetric>;
  onUpdateMetrics?: (metrics: Record<string, CustomEdgeMetric>) => void;
  xml?: string;
  isWhatIfSurge?: boolean;
  onToggleWhatIfSurge?: () => void;
  enablePackets?: boolean;
  onTogglePackets?: () => void;
  bottlenecks?: SurgeBottleneckFinding[];
}

export const TrafficSimulatorBar: React.FC<TrafficSimulatorBarProps> = ({
  isActive,
  mode,
  onModeChange,
  onStop,
  nodes = [],
  selectedNodeId = 'all',
  onSelectNode,
  flowRate = 'medium',
  onFlowRateChange,
  showBadges = false,
  onToggleBadges,
  customMetrics = {},
  onUpdateMetrics,
  xml = '',
  isWhatIfSurge = false,
  onToggleWhatIfSurge,
  enablePackets = true,
  onTogglePackets,
  bottlenecks = [],
}) => {
  const [isEditingMetrics, setIsEditingMetrics] = useState(false);
  const [isBottlenecksExpanded, setIsBottlenecksExpanded] = useState(true);
  const [localMetrics, setLocalMetrics] = useState<Record<string, CustomEdgeMetric>>(customMetrics);

  // Sync metrics when customMetrics or XML changes
  useEffect(() => {
    if (Object.keys(customMetrics).length > 0) {
      setLocalMetrics(customMetrics);
    } else if (xml) {
      const extracted = extractDiagramEdgesForMetrics(xml);
      const dict: Record<string, CustomEdgeMetric> = {};
      for (const m of extracted) {
        dict[`${m.sourceId}->${m.targetId}`] = m;
      }
      setLocalMetrics(dict);
    }
  }, [customMetrics, xml]);

  const metricList = useMemo(() => {
    return Object.values(localMetrics);
  }, [localMetrics]);

  if (!isActive) return null;

  const handleMetricFieldChange = (
    key: string,
    field: keyof CustomEdgeMetric,
    value: string
  ) => {
    setLocalMetrics((prev) => ({
      ...prev,
      [key]: {
        ...prev[key],
        [field]: value,
        isUserModified: true,
      },
    }));
  };

  const handleSaveMetrics = () => {
    if (onUpdateMetrics) {
      onUpdateMetrics(localMetrics);
    }
    setIsEditingMetrics(false);
  };

  return (
    <>
      <div className="fixed top-12 left-1/2 -translate-x-1/2 bg-slate-900/95 backdrop-blur-md text-white px-4 py-2 rounded-full shadow-2xl border border-slate-700/80 z-40 flex items-center gap-3 animate-in slide-in-from-top-3 duration-200 text-xs max-w-[calc(100vw-32px)] overflow-x-auto scrollbar-thin scrollbar-thumb-slate-700/80">
        {/* Live Pulsing Dot & Title */}
        <div className="flex items-center gap-2 font-bold tracking-tight shrink-0">
          <span className="relative flex h-2.5 w-2.5">
            <span
              className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${
                mode === 'nominal'
                  ? 'bg-emerald-400'
                  : mode === 'cache_hit'
                  ? 'bg-cyan-400'
                  : 'bg-orange-400'
              }`}
            />
            <span
              className={`relative inline-flex rounded-full h-2.5 w-2.5 ${
                mode === 'nominal'
                  ? 'bg-emerald-500'
                  : mode === 'cache_hit'
                  ? 'bg-cyan-500'
                  : 'bg-orange-500'
              }`}
            />
          </span>
          <span className="text-[12px] text-slate-100 flex items-center gap-1">
            <Activity className="w-3.5 h-3.5 text-emerald-400" />
            <span className="hidden sm:inline">Traffic Simulation Active</span>
            <span className="sm:hidden">Simulating</span>
          </span>
        </div>

        <div className="h-4 w-[1px] bg-slate-700 shrink-0" />

        {/* Global Traffic Modes (Retained 100% as-is) */}
        <div className="flex items-center gap-1 bg-slate-800/80 p-0.5 rounded-full border border-slate-700 shrink-0">
          <button
            type="button"
            onClick={() => onModeChange('nominal')}
            className={`px-2.5 py-1 rounded-full text-[11px] font-semibold transition-all cursor-pointer ${
              mode === 'nominal' && selectedNodeId === 'all'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'text-slate-400 hover:text-white'
            }`}
            title="Normal production workload with healthy baseline flow"
          >
            Nominal (100 rps)
          </button>

          <button
            type="button"
            onClick={() => onModeChange('cache_hit')}
            className={`px-2.5 py-1 rounded-full text-[11px] font-semibold transition-all cursor-pointer ${
              mode === 'cache_hit' && selectedNodeId === 'all'
                ? 'bg-cyan-600 text-white shadow-xs'
                : 'text-slate-400 hover:text-white'
            }`}
            title="High-throughput cached traffic served by Edge CDN & In-Memory Redis"
          >
            Cache-Hit (1k rps)
          </button>

          <button
            type="button"
            onClick={() => onModeChange('surge')}
            className={`px-2.5 py-1 rounded-full text-[11px] font-semibold transition-all cursor-pointer ${
              mode === 'surge' && selectedNodeId === 'all'
                ? 'bg-orange-600 text-white shadow-xs'
                : 'text-slate-400 hover:text-white'
            }`}
            title="Extreme burst surge stressing critical service & database paths"
          >
            Surge (10k rps)
          </button>
        </div>

        <div className="h-4 w-[1px] bg-slate-700 shrink-0" />

        {/* Node Trace Selector (Selective Click-to-Trace) */}
        {onSelectNode && nodes.length > 0 && (
          <div className="flex items-center gap-1.5 shrink-0 bg-slate-800/80 px-2 py-0.5 rounded-full border border-slate-700 text-[11px]">
            <Network className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
            <span className="text-slate-400 font-medium">Trace:</span>
            <select
              value={selectedNodeId}
              onChange={(e) => onSelectNode(e.target.value)}
              className="bg-slate-900 text-slate-100 rounded-md px-2 py-0.5 text-[11px] border border-slate-600 focus:outline-none focus:ring-1 focus:ring-indigo-400 cursor-pointer max-w-[140px] truncate"
            >
              <option value="all">All Flows (Global)</option>
              {nodes.map((n) => (
                <option key={n.id} value={n.id}>
                  {n.label}
                </option>
              ))}
            </select>

            {/* Rate Segregation for Selected Flow */}
            {selectedNodeId !== 'all' && onFlowRateChange && (
              <div className="flex items-center gap-0.5 bg-slate-900 p-0.5 rounded-md border border-slate-700 ml-1">
                <button
                  type="button"
                  onClick={() => onFlowRateChange('low')}
                  className={`px-1.5 py-0.5 rounded text-[10px] font-semibold cursor-pointer ${
                    flowRate === 'low'
                      ? 'bg-emerald-600 text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                  title="Low traffic rate (50 rps)"
                >
                  Low
                </button>
                <button
                  type="button"
                  onClick={() => onFlowRateChange('medium')}
                  className={`px-1.5 py-0.5 rounded text-[10px] font-semibold cursor-pointer ${
                    flowRate === 'medium'
                      ? 'bg-cyan-600 text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                  title="Medium rate (1k rps)"
                >
                  Med
                </button>
                <button
                  type="button"
                  onClick={() => onFlowRateChange('high')}
                  className={`px-1.5 py-0.5 rounded text-[10px] font-semibold cursor-pointer ${
                    flowRate === 'high'
                      ? 'bg-orange-600 text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                  title="High surge rate (10k rps)"
                >
                  High
                </button>
              </div>
            )}
          </div>
        )}

        <div className="h-4 w-[1px] bg-slate-700 shrink-0" />

        {/* What-If Surge Bottlenecks Scenario Button */}
        {onToggleWhatIfSurge && (
          <button
            type="button"
            onClick={onToggleWhatIfSurge}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold transition-all cursor-pointer border ${
              isWhatIfSurge
                ? 'bg-rose-500/20 text-rose-300 border-rose-500/60 shadow-xs'
                : 'bg-slate-800/80 text-slate-300 hover:text-white border-slate-700'
            }`}
            title="Scenario: Test 10k RPS burst surge against bottlenecks & unbuffered queues"
          >
            <AlertTriangle className={`w-3.5 h-3.5 ${isWhatIfSurge ? 'text-rose-400 animate-pulse' : 'text-amber-400'}`} />
            <span>What-If Surge {isWhatIfSurge && bottlenecks.length > 0 ? `(${bottlenecks.length} Saturated)` : ''}</span>
          </button>
        )}

        {/* Animated Packets Toggle */}
        {onTogglePackets && (
          <button
            type="button"
            onClick={onTogglePackets}
            className={`flex items-center gap-1 px-2 py-1 rounded-full text-[11px] font-semibold transition-all cursor-pointer border ${
              enablePackets
                ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/50'
                : 'bg-slate-800/80 text-slate-400 hover:text-white border-slate-700'
            }`}
            title="Toggle animated moving packet particles along connection lines"
          >
            <Zap className={`w-3 h-3 ${enablePackets ? 'text-cyan-400' : 'text-slate-400'}`} />
            <span>Packets {enablePackets ? 'ON' : 'OFF'}</span>
          </button>
        )}

        <div className="h-4 w-[1px] bg-slate-700 shrink-0" />

        {/* Live Badges Toggle & Edit Button */}
        <div className="flex items-center gap-1 shrink-0">
          {onToggleBadges && (
            <button
              type="button"
              onClick={onToggleBadges}
              className={`flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold transition-all cursor-pointer border ${
                showBadges
                  ? 'bg-indigo-600 text-white border-indigo-500 shadow-xs'
                  : 'bg-slate-800/80 text-slate-300 hover:text-white border-slate-700'
              }`}
              title="Toggle live [ RPS • Latency ] badges on active connections"
            >
              <Tag className="w-3 h-3" />
              <span>Badges {showBadges ? 'ON' : 'OFF'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setIsEditingMetrics(true)}
            className="flex items-center gap-1 px-2 py-1 bg-slate-800/80 hover:bg-slate-700/80 text-slate-300 hover:text-white rounded-full text-[11px] font-medium border border-slate-700 transition-all cursor-pointer"
            title="Customize latency, RPS, and flow intensity numbers"
          >
            <Sliders className="w-3 h-3 text-amber-400" />
            <span className="hidden sm:inline">Edit Metrics</span>
          </button>
        </div>

        <div className="h-4 w-[1px] bg-slate-700 shrink-0" />

        {/* Stop Button */}
        <button
          type="button"
          onClick={onStop}
          className="flex items-center gap-1 px-3 py-1 bg-rose-600 hover:bg-rose-700 active:bg-rose-800 text-white rounded-full text-[11px] font-bold shadow-xs transition-colors shrink-0 cursor-pointer"
        >
          <Square className="w-3 h-3 fill-white" />
          <span>Stop</span>
        </button>
      </div>

      {/* Floating What-If Surge Bottlenecks Analysis Drawer */}
      {isWhatIfSurge && bottlenecks && bottlenecks.length > 0 && (
        <div className="fixed bottom-18 left-1/2 -translate-x-1/2 z-50 w-full max-w-xl bg-slate-900/95 backdrop-blur-md rounded-2xl shadow-2xl border border-rose-500/40 text-white overflow-hidden animate-in slide-in-from-bottom-2 duration-200">
          <div
            onClick={() => setIsBottlenecksExpanded(!isBottlenecksExpanded)}
            className="px-4 py-2 bg-rose-950/40 border-b border-rose-500/30 flex items-center justify-between cursor-pointer hover:bg-rose-950/60 transition-colors"
          >
            <div className="flex items-center gap-2">
              <span className="p-1 rounded-lg bg-rose-500/20 text-rose-400 border border-rose-500/40">
                <AlertTriangle className="w-3.5 h-3.5" />
              </span>
              <span className="text-xs font-bold text-rose-200">
                What-If Surge Analysis: {bottlenecks.length} Saturated Bottleneck{bottlenecks.length > 1 ? 's' : ''}
              </span>
            </div>
            <div className="flex items-center gap-2 text-slate-400 text-xs">
              <span className="text-[10px] uppercase font-bold text-rose-400">10k RPS Burst</span>
              {isBottlenecksExpanded ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
            </div>
          </div>

          {isBottlenecksExpanded && (
            <div className="p-3 space-y-2.5 max-h-52 overflow-y-auto text-xs divide-y divide-slate-800/80">
              {bottlenecks.map((b, i) => (
                <div key={b.edgeId || i} className="pt-2 first:pt-0 space-y-1">
                  <div className="flex items-center justify-between font-semibold">
                    <span className="text-slate-200 flex items-center gap-1.5">
                      <span className="text-indigo-400">{b.sourceLabel}</span>
                      <ArrowRight className="w-3 h-3 text-slate-500" />
                      <span className="text-rose-400">{b.targetLabel}</span>
                    </span>
                    <span className="px-1.5 py-0.2 rounded text-[10px] font-bold uppercase bg-rose-500/20 text-rose-300 border border-rose-500/40">
                      {b.severity}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-300">
                    <strong className="text-rose-300">Failure Mode:</strong> {b.expectedFailure} ({b.upstreamRps} vs {b.targetCapacityRps})
                  </div>
                  <div className="text-[11px] text-emerald-300/90 flex items-center gap-1 bg-emerald-950/30 p-1.5 rounded-lg border border-emerald-800/40">
                    <Check className="w-3 h-3 text-emerald-400 shrink-0" />
                    <span><strong>Mitigation:</strong> {b.mitigation}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Edit Flow Metrics & Badges Modal */}
      {isEditingMetrics && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="bg-slate-900 text-white rounded-2xl shadow-2xl border border-slate-700 w-full max-w-2xl max-h-[85vh] flex flex-col overflow-hidden animate-in zoom-in-95 duration-150">
            {/* Header */}
            <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between bg-slate-800/60">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-amber-500/20 text-amber-400 border border-amber-500/30 flex items-center justify-center">
                  <Gauge className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-white flex items-center gap-2">
                    <span>Customize Flow Metrics & Badges</span>
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Manually define exact throughput (RPS), p99 latency, and flow intensity for every path
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsEditingMetrics(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Flow Paths List */}
            <div className="p-5 overflow-y-auto flex-1 divide-y divide-slate-800/80 space-y-3">
              {metricList.length === 0 ? (
                <div className="text-center py-8 text-slate-400 text-xs">
                  No active connector edges detected on the current diagram canvas.
                </div>
              ) : (
                metricList.map((m) => {
                  const key = `${m.sourceId}->${m.targetId}`;
                  return (
                    <div key={key} className="pt-3 first:pt-0 space-y-2">
                      {/* Connection Labels */}
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-1.5 font-bold text-slate-200 truncate">
                          <span className="text-indigo-400 truncate max-w-[180px]">{m.sourceLabel}</span>
                          <ArrowRight className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                          <span className="text-emerald-400 truncate max-w-[180px]">{m.targetLabel}</span>
                        </div>

                        {/* Intensity selector */}
                        <div className="flex items-center gap-1 bg-slate-800 px-1.5 py-0.5 rounded-lg border border-slate-700 shrink-0">
                          {(['low', 'medium', 'high'] as FlowRate[]).map((rate) => (
                            <button
                              key={rate}
                              type="button"
                              onClick={() => handleMetricFieldChange(key, 'intensity', rate)}
                              className={`px-2 py-0.5 rounded text-[10px] font-bold cursor-pointer transition-colors ${
                                m.intensity === rate
                                  ? rate === 'low'
                                    ? 'bg-emerald-600 text-white'
                                    : rate === 'medium'
                                    ? 'bg-cyan-600 text-white'
                                    : 'bg-orange-600 text-white'
                                  : 'text-slate-400 hover:text-slate-200'
                              }`}
                            >
                              {rate.toUpperCase()}
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Metric Inputs */}
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
                        <div>
                          <label className="text-[10px] text-slate-400 block mb-0.5">Throughput (RPS):</label>
                          <input
                            type="text"
                            value={m.rps}
                            onChange={(e) => handleMetricFieldChange(key, 'rps', e.target.value)}
                            placeholder="e.g. 2.4k rps"
                            className="w-full px-2.5 py-1 bg-slate-800 border border-slate-700 rounded-lg text-xs text-white focus:outline-none focus:border-amber-400"
                          />
                        </div>

                        <div>
                          <label className="text-[10px] text-slate-400 block mb-0.5">p99 Latency:</label>
                          <input
                            type="text"
                            value={m.latency}
                            onChange={(e) => handleMetricFieldChange(key, 'latency', e.target.value)}
                            placeholder="e.g. 14ms"
                            className="w-full px-2.5 py-1 bg-slate-800 border border-slate-700 rounded-lg text-xs text-white focus:outline-none focus:border-amber-400"
                          />
                        </div>

                        <div className="col-span-2 sm:col-span-1">
                          <label className="text-[10px] text-slate-400 block mb-0.5">Custom Badge Text (opt):</label>
                          <input
                            type="text"
                            value={m.customBadgeText || ''}
                            onChange={(e) => handleMetricFieldChange(key, 'customBadgeText', e.target.value)}
                            placeholder="[ 5k rps • 12ms ]"
                            className="w-full px-2.5 py-1 bg-slate-800 border border-slate-700 rounded-lg text-xs text-white focus:outline-none focus:border-amber-400"
                          />
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Footer */}
            <div className="px-6 py-3 border-t border-slate-800 bg-slate-800/40 flex items-center justify-between">
              <span className="text-[11px] text-slate-400">All numbers are 100% user-customized.</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsEditingMetrics(false)}
                  className="px-3 py-1.5 border border-slate-700 hover:bg-slate-800 text-slate-300 rounded-xl text-xs font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSaveMetrics}
                  className="px-4 py-1.5 bg-amber-500 hover:bg-amber-600 text-slate-900 rounded-xl text-xs font-bold shadow-md transition-all cursor-pointer flex items-center gap-1.5"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Apply Metrics to Diagram</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
