import React, { useState, useMemo, useEffect } from 'react';
import {
  X,
  ListOrdered,
  Sparkles,
  Trash2,
  Plus,
  ArrowRight,
  CircleDot,
  Tag,
  CheckCircle2,
  ArrowUp,
  ArrowDown,
  GitBranch,
  RefreshCw,
} from 'lucide-react';
import {
  StepBadgeStyle,
  FlowColorTheme,
  FLOW_COLOR_PALETTES,
  FLOW_GROUP_COLORS,
  FlowSequencerRow,
  getDiagramConnections,
  getDiagramEntryNodeCandidates,
  autoNumberFlowSteps,
  clearFlowStepLabels,
  addStandaloneStepBadge,
  buildFlowSequencerRows,
  rippleRenumberFlowGroup,
  moveSequencerRow,
  changeSequencerRowFlowGroup,
  applyFlowSequencerRows,
} from '../services/flowStepLabels';

interface FlowLabelsModalProps {
  isOpen: boolean;
  onClose: () => void;
  xml: string;
  onApplyXml: (newXml: string, toastMessage: string) => void;
}

const COLOR_ORDER: FlowColorTheme[] = ['blue', 'purple', 'emerald', 'orange', 'rose'];

export const FlowLabelsModal: React.FC<FlowLabelsModalProps> = ({
  isOpen,
  onClose,
  xml,
  onApplyXml,
}) => {
  const [activeTab, setActiveTab] = useState<'sequencer' | 'standalone'>('sequencer');
  const [styleKind, setStyleKind] = useState<StepBadgeStyle>('circle');
  const [color, setColor] = useState<FlowColorTheme>('blue');
  const [startNodeId, setStartNodeId] = useState<string>('');
  const [restartPerFlow, setRestartPerFlow] = useState<boolean>(true);
  const [autoRipple, setAutoRipple] = useState<boolean>(true);

  // Sequencer rows state
  const [rows, setRows] = useState<FlowSequencerRow[]>([]);

  // Standalone badge dropper state
  const [stepNumber, setStepNumber] = useState('1');
  const [description, setDescription] = useState('');

  const connections = useMemo(() => (isOpen ? getDiagramConnections(xml) : []), [isOpen, xml]);
  const entryCandidates = useMemo(
    () => (isOpen ? getDiagramEntryNodeCandidates(xml) : []),
    [isOpen, xml]
  );

  // Sync sequencer rows whenever modal opens or xml changes
  useEffect(() => {
    if (isOpen) {
      setRows(buildFlowSequencerRows(xml));
    }
  }, [isOpen, xml]);

  if (!isOpen) return null;

  const existingBadgeCount = connections.filter((c) => Boolean(c.existingStep)).length;
  const includedCount = rows.filter((r) => r.included).length;

  const handleAutoNumber = () => {
    const res = autoNumberFlowSteps(xml, {
      styleKind,
      color,
      includeEdgeLabel: styleKind === 'pill',
      startNodeId: startNodeId || undefined,
      restartPerFlow,
    });
    if (res.stepCount === 0) {
      onApplyXml(xml, 'No connected arrows found on canvas to number.');
      return;
    }
    onApplyXml(
      res.xml,
      restartPerFlow && res.flowCount > 1
        ? `Auto-numbered ${res.stepCount} steps across ${res.flowCount} independent flows (each starting at 1) ✓`
        : `Auto-numbered ${res.stepCount} data flow step${res.stepCount > 1 ? 's' : ''} ✓`
    );
  };

  const handleClearAll = () => {
    const res = clearFlowStepLabels(xml);
    if (res.removedCount === 0) {
      onApplyXml(xml, 'No flow step labels found to clear.');
      return;
    }
    onApplyXml(
      res.xml,
      `Cleared ${res.removedCount} flow step label${res.removedCount > 1 ? 's' : ''} ✓`
    );
  };

  const handleRowStepChange = (edgeId: string, newVal: string) => {
    if (autoRipple) {
      setRows((prev) => rippleRenumberFlowGroup(prev, edgeId, newVal));
    } else {
      setRows((prev) =>
        prev.map((r) => (r.edgeId === edgeId ? { ...r, stepNumber: newVal } : r))
      );
    }
  };

  const handleRowMove = (edgeId: string, dir: 'up' | 'down') => {
    setRows((prev) => moveSequencerRow(prev, edgeId, dir));
  };

  const handleRowFlowGroupChange = (edgeId: string, newGroup: number) => {
    setRows((prev) => changeSequencerRowFlowGroup(prev, edgeId, newGroup));
  };

  const handleRowDescChange = (edgeId: string, newDesc: string) => {
    setRows((prev) =>
      prev.map((r) => (r.edgeId === edgeId ? { ...r, description: newDesc } : r))
    );
  };

  const handleRowToggleInclude = (edgeId: string) => {
    setRows((prev) =>
      prev.map((r) => {
        if (r.edgeId !== edgeId) return r;
        const nextInc = !r.included;
        const groupCount = prev.filter((x) => x.included && x.flowGroup === r.flowGroup).length;
        return {
          ...r,
          included: nextInc,
          stepNumber: nextInc && !r.stepNumber ? String(groupCount + 1) : r.stepNumber,
        };
      })
    );
  };

  const handleApplySequence = () => {
    const hasDescriptions = rows.some((r) => r.included && r.description.trim().length > 0);
    const effectiveStyle: StepBadgeStyle =
      styleKind === 'pill' || hasDescriptions ? styleKind : 'circle';
    const res = applyFlowSequencerRows(xml, rows, effectiveStyle);
    onApplyXml(
      res.xml,
      `Applied ${res.appliedCount} flow step label${res.appliedCount === 1 ? '' : 's'} to canvas ✓`
    );
  };

  // Standalone Badge Dropper helpers
  const palette = FLOW_COLOR_PALETTES[color];
  const effectiveManualStyle: StepBadgeStyle =
    description.trim().length > 0 ? 'pill' : styleKind;
  const previewText =
    effectiveManualStyle === 'pill' && description.trim()
      ? `${stepNumber.trim() || '1'} • ${description.trim()}`
      : stepNumber.trim() || '1';

  const handleAddStandaloneBadge = () => {
    const cleanStep = stepNumber.trim() || '1';
    const updated = addStandaloneStepBadge(xml, {
      stepNumber: cleanStep,
      description,
      styleKind: effectiveManualStyle,
      color,
    });
    onApplyXml(updated, `Dropped standalone Step "${previewText}" badge onto canvas ✓`);

    const numeric = parseInt(cleanStep, 10);
    if (!Number.isNaN(numeric) && String(numeric) === cleanStep) {
      setStepNumber(String(numeric + 1));
    }
    setDescription('');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-900/55 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="bg-white border border-slate-200 shadow-2xl rounded-2xl w-full max-w-4xl overflow-hidden flex flex-col max-h-[92vh] animate-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between bg-gradient-to-r from-blue-50/70 via-indigo-50/40 to-white shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-blue-600 to-indigo-600 text-white flex items-center justify-center shadow-sm">
              <ListOrdered className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900">Data Flow Step Labels</h2>
              <p className="text-[11px] text-slate-500">
                Multi-flow numbering, auto-ripple re-sequencing &amp; native Draw.io badges
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode Tabs */}
        <div className="px-5 border-b border-slate-100 flex items-center justify-between bg-white shrink-0">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setActiveTab('sequencer')}
              className={`px-3.5 py-2.5 text-xs font-bold border-b-2 transition-colors flex items-center gap-1.5 cursor-pointer ${
                activeTab === 'sequencer'
                  ? 'border-blue-600 text-blue-700'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <GitBranch className="w-3.5 h-3.5" />
              <span>Multi-Flow Sequencer ({connections.length} arrows)</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('standalone')}
              className={`px-3.5 py-2.5 text-xs font-bold border-b-2 transition-colors flex items-center gap-1.5 cursor-pointer ${
                activeTab === 'standalone'
                  ? 'border-blue-600 text-blue-700'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Drop Standalone Badge</span>
            </button>
          </div>

          {/* Global Badge Style Toggle */}
          <div className="flex items-center gap-1.5 py-1.5">
            <button
              type="button"
              onClick={() => setStyleKind('circle')}
              className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold flex items-center gap-1 cursor-pointer ${
                styleKind === 'circle'
                  ? 'bg-blue-50 border-blue-500 text-blue-700'
                  : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
              <CircleDot className="w-3 h-3" />
              <span>Circles</span>
            </button>
            <button
              type="button"
              onClick={() => setStyleKind('pill')}
              className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold flex items-center gap-1 cursor-pointer ${
                styleKind === 'pill'
                  ? 'bg-blue-50 border-blue-500 text-blue-700'
                  : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
              <Tag className="w-3 h-3" />
              <span>Pills</span>
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-4 flex-1">
          {activeTab === 'sequencer' ? (
            <>
              {/* Auto-Number Control Bar */}
              <div className="p-3.5 rounded-xl bg-gradient-to-br from-blue-50/70 via-indigo-50/40 to-white border border-blue-200/80 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-blue-600" />
                    Auto-Number Data Flows
                  </h3>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setRestartPerFlow(true)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer transition-colors ${
                        restartPerFlow
                          ? 'bg-blue-600 text-white border-blue-600'
                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      Restart at 1 per Flow
                    </button>
                    <button
                      type="button"
                      onClick={() => setRestartPerFlow(false)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer transition-colors ${
                        !restartPerFlow
                          ? 'bg-blue-600 text-white border-blue-600'
                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      Single Sequence (1..N)
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <div className="flex-1 min-w-[200px]">
                    <select
                      value={startNodeId}
                      onChange={(e) => setStartNodeId(e.target.value)}
                      className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30 text-slate-800 font-medium"
                    >
                      <option value="">Start From: Auto-Detect Entry Points</option>
                      {entryCandidates.map((n) => (
                        <option key={n.id} value={n.id}>
                          Start From: {n.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <button
                    type="button"
                    onClick={handleAutoNumber}
                    disabled={connections.length === 0}
                    className="px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <ListOrdered className="w-3.5 h-3.5" />
                    <span>Auto-Number</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleClearAll}
                    className="px-3 py-1.5 rounded-lg bg-white hover:bg-rose-50 text-rose-600 border border-rose-200 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Clear{existingBadgeCount > 0 ? ` (${existingBadgeCount})` : ''}</span>
                  </button>
                </div>
              </div>

              {/* Editable Multi-Flow Sequencer Table */}
              <div className="border border-slate-200 rounded-xl overflow-hidden bg-white">
                <div className="px-3.5 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-slate-800">
                      Flow Sequence Editor
                    </span>
                    <span className="text-[11px] text-slate-500">
                      Edit any Step # or use ▲/▼ — remaining steps shift automatically
                    </span>
                  </div>
                  <label className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={autoRipple}
                      onChange={(e) => setAutoRipple(e.target.checked)}
                      className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                    />
                    <RefreshCw className="w-3 h-3 text-blue-600" />
                    <span>Auto-Ripple Re-number</span>
                  </label>
                </div>

                {rows.length === 0 ? (
                  <div className="p-8 text-center text-xs text-slate-500">
                    No connected arrows found on the canvas. Connect components with arrows or use{' '}
                    <strong>Drop Standalone Badge</strong> to place freeform numbers.
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100 max-h-[340px] overflow-y-auto">
                    {rows.map((row) => {
                      const fgColor =
                        FLOW_GROUP_COLORS[(row.flowGroup - 1) % FLOW_GROUP_COLORS.length];
                      const fgPalette = FLOW_COLOR_PALETTES[fgColor];
                      return (
                        <div
                          key={row.edgeId}
                          className={`px-3 py-2 flex flex-wrap sm:flex-nowrap items-center gap-2 text-xs transition-colors ${
                            row.included ? 'bg-white hover:bg-slate-50/70' : 'bg-slate-50/60 opacity-55'
                          }`}
                        >
                          {/* Include toggle */}
                          <input
                            type="checkbox"
                            checked={row.included}
                            onChange={() => handleRowToggleInclude(row.edgeId)}
                            title="Include this arrow in flow numbering"
                            className="rounded border-slate-300 text-blue-600 cursor-pointer shrink-0"
                          />

                          {/* Flow Group Selector (with Color Dot) */}
                          <div className="flex items-center gap-1 shrink-0">
                            <span
                              className="w-2.5 h-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: fgPalette.fillColor }}
                            />
                            <select
                              value={row.flowGroup}
                              onChange={(e) =>
                                handleRowFlowGroupChange(row.edgeId, Number(e.target.value))
                              }
                              className="px-1.5 py-1 text-[11px] font-semibold bg-slate-50 border border-slate-200 rounded-md text-slate-700 cursor-pointer"
                            >
                              {[1, 2, 3, 4, 5].map((g) => (
                                <option key={g} value={g}>
                                  Flow {g}
                                </option>
                              ))}
                            </select>
                          </div>

                          {/* Editable Step # */}
                          <input
                            type="text"
                            value={row.stepNumber}
                            disabled={!row.included}
                            onChange={(e) => handleRowStepChange(row.edgeId, e.target.value)}
                            className="w-12 px-1.5 py-1 text-center text-xs font-bold rounded-md border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500 disabled:bg-slate-100 shrink-0"
                            title="Change step number (auto-ripples remaining steps in this flow)"
                          />

                          {/* Source -> Target */}
                          <div className="flex-1 min-w-[160px] truncate font-medium text-slate-800 flex items-center gap-1">
                            <span className="truncate">{row.sourceLabel}</span>
                            <ArrowRight className="w-3 h-3 text-slate-400 shrink-0" />
                            <span className="truncate">{row.targetLabel}</span>
                          </div>

                          {/* Short Description (for Pill badges) */}
                          <input
                            type="text"
                            value={row.description}
                            disabled={!row.included}
                            onChange={(e) => handleRowDescChange(row.edgeId, e.target.value)}
                            placeholder="Optional label (e.g. Auth)"
                            className="w-36 px-2 py-1 text-[11px] bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500/30 disabled:bg-slate-100 shrink-0"
                          />

                          {/* Reorder Buttons */}
                          <div className="flex items-center gap-0.5 shrink-0">
                            <button
                              type="button"
                              disabled={!row.included}
                              onClick={() => handleRowMove(row.edgeId, 'up')}
                              title="Move step earlier"
                              className="p-1 rounded hover:bg-slate-200 text-slate-500 disabled:opacity-30 cursor-pointer"
                            >
                              <ArrowUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={!row.included}
                              onClick={() => handleRowMove(row.edgeId, 'down')}
                              title="Move step later"
                              className="p-1 rounded hover:bg-slate-200 text-slate-500 disabled:opacity-30 cursor-pointer"
                            >
                              <ArrowDown className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          ) : (
            /* Tab 2: Drop Standalone Badge */
            <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-xs font-bold text-slate-900">
                    Drop Standalone Step Badge on Canvas
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Place draggable numbered markers directly on nodes, regions, or open space.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-semibold text-slate-400 uppercase">Preview:</span>
                  <span
                    style={{
                      backgroundColor: palette.fillColor,
                      color: palette.fontColor,
                    }}
                    className={`inline-flex items-center justify-center font-bold text-[11px] shadow-xs border-2 border-white ${
                      effectiveManualStyle === 'circle'
                        ? 'w-6 h-6 rounded-full'
                        : 'px-2.5 py-0.5 rounded-full'
                    }`}
                  >
                    {previewText}
                  </span>
                </div>
              </div>

              {/* Flow Color Picker */}
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-bold text-slate-500 uppercase mr-1">Color:</span>
                {COLOR_ORDER.map((c) => {
                  const p = FLOW_COLOR_PALETTES[c];
                  const active = color === c;
                  return (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setColor(c)}
                      title={p.label}
                      className={`w-7 h-7 rounded-full ${p.previewBg} text-white flex items-center justify-center cursor-pointer transition-transform ${
                        active ? 'ring-2 ring-offset-2 ring-slate-800 scale-110' : 'opacity-80 hover:opacity-100'
                      }`}
                    >
                      {active ? <CheckCircle2 className="w-3.5 h-3.5" /> : ''}
                    </button>
                  );
                })}
              </div>

              {/* Quick 1-10 Step Picker */}
              <div className="flex flex-wrap items-center gap-1.5">
                {['1', '2', '3', '4', '5', '6', '7', '8', '9', '10'].map((num) => (
                  <button
                    key={num}
                    type="button"
                    onClick={() => setStepNumber(num)}
                    className={`w-7 h-7 rounded-full text-xs font-bold border transition-all cursor-pointer ${
                      stepNumber === num
                        ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                        : 'bg-white text-slate-700 border-slate-200 hover:border-slate-400'
                    }`}
                  >
                    {num}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                    Step #
                  </label>
                  <input
                    type="text"
                    value={stepNumber}
                    onChange={(e) => setStepNumber(e.target.value)}
                    placeholder="1, 2a..."
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30 font-semibold"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                    Short Description (Optional)
                  </label>
                  <input
                    type="text"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="e.g. Auth Check, Cache Lookup"
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                  />
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleAddStandaloneBadge}
                  className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Drop Badge on Canvas</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Footer for Sequencer Tab */}
        {activeTab === 'sequencer' && rows.length > 0 && (
          <div className="px-5 py-3 border-t border-slate-100 bg-slate-50/80 flex items-center justify-between shrink-0">
            <span className="text-[11px] text-slate-500">
              {includedCount} of {rows.length} arrow{rows.length === 1 ? '' : 's'} selected for labeling
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer"
              >
                Close
              </button>
              <button
                type="button"
                onClick={handleApplySequence}
                className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-1.5 shadow-xs cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                <span>Apply Sequence to Canvas</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
