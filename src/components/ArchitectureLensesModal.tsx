import React, { useState, useMemo, useEffect } from 'react';
import {
  X,
  Sparkles,
  Check,
  Copy,
  Download,
  Plus,
  Layers,
  Boxes,
  Server,
  Component,
  FileCode,
  Database,
  Table,
  Workflow,
  GitCommit,
  Radio,
  RefreshCw,
  Share2,
  Footprints,
  Cloud,
  Network,
  GitPullRequest,
  ShieldAlert,
  ShieldCheck,
  Key,
  Activity,
  Flame,
  Eye,
  Code2,
  ExternalLink,
} from 'lucide-react';
import {
  ALL_LENS_DEFINITIONS,
  generateArchitectureLens,
  generateFullWorkbookXml,
} from '../services/architectureLensEngine';
import { LensDomain, LensId, LensGenerationResult } from '../types/architectureLens';
import { MermaidViewer } from './MermaidViewer';

interface ArchitectureLensesModalProps {
  isOpen: boolean;
  onClose: () => void;
  xml: string;
  initialLensId?: LensId;
  onApplyToCanvas?: (title: string, xml: string) => void;
  onOpenInNewTab: (title: string, xml: string) => void;
  onAppendPage?: (title: string, xml: string) => void;
}

const DOMAIN_FILTERS: { id: LensDomain | 'all'; label: string; count: number }[] = [
  { id: 'all', label: 'All 20 Lenses', count: 21 },
  { id: 'system', label: 'System & Code', count: 4 },
  { id: 'data', label: 'Data & Storage', count: 4 },
  { id: 'runtime', label: 'Runtime Behavior', count: 5 },
  { id: 'infra', label: 'Infra & Network', count: 4 },
  { id: 'security', label: 'Security & Trust', count: 2 },
  { id: 'ops', label: 'Operations & SRE', count: 2 },
];

const PHASE_FILTERS: { id: string; label: string; count: number }[] = [
  { id: 'all', label: 'All Phases', count: 21 },
  { id: 'Phase 1: Kickoff', label: 'Phase 1: Kickoff', count: 4 },
  { id: 'Phase 2: Build', label: 'Phase 2: Detailed Design & Build', count: 8 },
  { id: 'Phase 3: Infra & Security', label: 'Phase 3: Infra & Security', count: 4 },
  { id: 'Phase 4: Operations', label: 'Phase 4: Pre-Launch & Ops', count: 5 },
];

export const ArchitectureLensesModal: React.FC<ArchitectureLensesModalProps> = ({
  isOpen,
  onClose,
  xml,
  initialLensId = 'data_lineage',
  onApplyToCanvas,
  onOpenInNewTab,
  onAppendPage,
}) => {
  const [filterMode, setFilterMode] = useState<'domain' | 'phase'>('phase');
  const [selectedDomain, setSelectedDomain] = useState<LensDomain | 'all'>('all');
  const [selectedPhase, setSelectedPhase] = useState<string>('Phase 4: Operations');
  const [selectedLensId, setSelectedLensId] = useState<LensId>(initialLensId);
  const [previewTab, setPreviewTab] = useState<'mermaid' | 'xml'>('mermaid');
  const [result, setResult] = useState<LensGenerationResult | null>(null);
  const [isCopied, setIsCopied] = useState(false);

  useEffect(() => {
    if (initialLensId) {
      setSelectedLensId(initialLensId);
      const def = ALL_LENS_DEFINITIONS.find((l) => l.id === initialLensId);
      if (def) {
        setSelectedPhase(def.phase);
      }
    }
  }, [initialLensId]);

  // Generate the lens whenever selectedLensId or xml changes
  useEffect(() => {
    if (!isOpen) return;
    try {
      const generated = generateArchitectureLens(selectedLensId, xml);
      setResult(generated);
    } catch (err) {
      console.error('Failed to generate architecture lens:', err);
    }
  }, [isOpen, selectedLensId, xml]);

  const filteredLenses = useMemo(() => {
    if (filterMode === 'phase') {
      if (selectedPhase === 'all') return ALL_LENS_DEFINITIONS;
      return ALL_LENS_DEFINITIONS.filter((l) => l.phase === selectedPhase);
    }
    if (selectedDomain === 'all') return ALL_LENS_DEFINITIONS;
    return ALL_LENS_DEFINITIONS.filter((l) => l.domain === selectedDomain);
  }, [filterMode, selectedPhase, selectedDomain]);

  const activeLensDef = useMemo(() => {
    return ALL_LENS_DEFINITIONS.find((l) => l.id === selectedLensId) || ALL_LENS_DEFINITIONS[0];
  }, [selectedLensId]);

  if (!isOpen) return null;

  const handleCopy = () => {
    if (!result) return;
    const content = previewTab === 'mermaid' ? result.mermaidCode : result.drawioXml;
    navigator.clipboard.writeText(content);
    setIsCopied(true);
    setTimeout(() => setIsCopied(false), 2000);
  };

  const handleDownload = () => {
    if (!result) return;
    if (previewTab === 'mermaid') {
      const blob = new Blob([result.mermaidCode], { type: 'text/plain' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${selectedLensId}-architecture.mmd`;
      a.click();
      URL.revokeObjectURL(url);
    } else {
      const blob = new Blob([result.drawioXml], { type: 'application/xml' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${selectedLensId}-architecture.drawio`;
      a.click();
      URL.revokeObjectURL(url);
    }
  };

  const renderLensIcon = (iconName: string) => {
    const props = { className: 'w-4 h-4' };
    switch (iconName) {
      case 'Boxes': return <Boxes {...props} />;
      case 'Server': return <Server {...props} />;
      case 'Component': return <Component {...props} />;
      case 'FileCode': return <FileCode {...props} />;
      case 'Database': return <Database {...props} />;
      case 'Table': return <Table {...props} />;
      case 'Layers': return <Layers {...props} />;
      case 'Workflow': return <Workflow {...props} />;
      case 'GitCommit': return <GitCommit {...props} />;
      case 'Radio': return <Radio {...props} />;
      case 'RefreshCw': return <RefreshCw {...props} />;
      case 'Share2': return <Share2 {...props} />;
      case 'Footprints': return <Footprints {...props} />;
      case 'Cloud': return <Cloud {...props} />;
      case 'Network': return <Network {...props} />;
      case 'GitPullRequest': return <GitPullRequest {...props} />;
      case 'ShieldAlert': return <ShieldAlert {...props} />;
      case 'ShieldCheck': return <ShieldCheck {...props} />;
      case 'Key': return <Key {...props} />;
      case 'Activity': return <Activity {...props} />;
      case 'Flame': return <Flame {...props} />;
      default: return <Boxes {...props} />;
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 select-none animate-in fade-in duration-150">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-6xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between bg-gradient-to-r from-slate-50 via-indigo-50/30 to-purple-50/20 shrink-0">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-gradient-to-tr from-indigo-600 via-indigo-500 to-purple-600 text-white flex items-center justify-center shadow-md shadow-indigo-500/20">
              <Sparkles className="w-5 h-5 animate-pulse" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-black tracking-tight text-slate-900">
                  Architecture Lens Studio
                </h2>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-indigo-100 text-indigo-700 border border-indigo-200">
                  20 Enterprise Lenses
                </span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                  All 4 Phases LIVE (20 Lenses Complete)
                </span>
              </div>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Project your architecture across 6 core engineering domains without redrawing.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                const workbookXml = generateFullWorkbookXml(xml);
                const blob = new Blob([workbookXml], { type: 'application/xml' });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = 'datk-21-lenses-workbook.drawio';
                a.click();
                URL.revokeObjectURL(url);
              }}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white shadow-xs transition-colors cursor-pointer"
              title="Download all 21 Architecture Lenses in one multi-page .drawio workbook"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Export 21-Page .drawio</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Dual Filter Bar: Switcher + Filter Pills */}
        <div className="px-5 py-2 border-b border-slate-100 bg-slate-50/70 flex items-center gap-2 overflow-x-auto shrink-0 no-scrollbar">
          {/* Mode Switcher */}
          <div className="flex items-center p-0.5 bg-slate-200/80 rounded-lg shrink-0">
            <button
              type="button"
              onClick={() => setFilterMode('phase')}
              className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-all cursor-pointer ${
                filterMode === 'phase'
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              By Phase
            </button>
            <button
              type="button"
              onClick={() => setFilterMode('domain')}
              className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-all cursor-pointer ${
                filterMode === 'domain'
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              By Domain
            </button>
          </div>

          <div className="h-4 w-px bg-slate-200 shrink-0" />

          {/* Filter Pills */}
          {filterMode === 'phase'
            ? PHASE_FILTERS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setSelectedPhase(p.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-all cursor-pointer flex items-center gap-1.5 ${
                    selectedPhase === p.id
                      ? 'bg-indigo-600 text-white shadow-xs'
                      : 'bg-white hover:bg-slate-100 text-slate-600 border border-slate-200'
                  }`}
                >
                  <span>{p.label}</span>
                  <span
                    className={`px-1.5 py-0.2 rounded-full text-[10px] ${
                      selectedPhase === p.id
                        ? 'bg-indigo-700 text-white'
                        : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {p.count}
                  </span>
                </button>
              ))
            : DOMAIN_FILTERS.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => setSelectedDomain(d.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-all cursor-pointer flex items-center gap-1.5 ${
                    selectedDomain === d.id
                      ? 'bg-indigo-600 text-white shadow-xs'
                      : 'bg-white hover:bg-slate-100 text-slate-600 border border-slate-200'
                  }`}
                >
                  <span>{d.label}</span>
                  <span
                    className={`px-1.5 py-0.2 rounded-full text-[10px] ${
                      selectedDomain === d.id
                        ? 'bg-indigo-700 text-white'
                        : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {d.count}
                  </span>
                </button>
              ))}
        </div>

        {/* Main Body: Lens Picker (Left) + Live Multi-Engine Preview (Right) */}
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-slate-100 overflow-hidden">
          {/* Left Column: Lens Selector Grid (5 Cols) */}
          <div className="lg:col-span-5 p-3 overflow-y-auto max-h-[580px] space-y-2">
            <div className="text-[10.5px] font-bold uppercase tracking-wider text-slate-400 px-1 flex items-center justify-between">
              <span>Select Architecture Lens</span>
              <span>{filteredLenses.length} Available</span>
            </div>

            <div className="space-y-1.5">
              {filteredLenses.map((lens) => {
                const isSelected = lens.id === selectedLensId;
                const isImplemented = lens.status === 'active';

                return (
                  <button
                    key={lens.id}
                    type="button"
                    onClick={() => setSelectedLensId(lens.id)}
                    className={`w-full text-left p-2.5 rounded-xl border transition-all cursor-pointer flex items-start gap-3 ${
                      isSelected
                        ? 'bg-gradient-to-r from-indigo-50/90 to-purple-50/60 border-indigo-400 shadow-xs ring-1 ring-indigo-200'
                        : 'bg-white hover:bg-slate-50 border-slate-200/90'
                    }`}
                  >
                    <div
                      className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
                        isSelected
                          ? 'bg-indigo-600 text-white shadow-xs'
                          : 'bg-slate-100 text-slate-600 border border-slate-200'
                      }`}
                    >
                      {renderLensIcon(lens.icon)}
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-1.5">
                        <span className={`text-xs font-bold truncate ${
                          isSelected ? 'text-indigo-950 font-black' : 'text-slate-800'
                        }`}>
                          {lens.name}
                        </span>
                        {isImplemented ? (
                          <span className="px-1.5 py-0.2 rounded text-[9px] font-extrabold bg-emerald-100 text-emerald-800 shrink-0">
                            LIVE
                          </span>
                        ) : (
                          <span className="px-1.5 py-0.2 rounded text-[9px] font-bold bg-slate-100 text-slate-500 shrink-0">
                            {lens.phase.split(':')[0]}
                          </span>
                        )}
                      </div>

                      <p className="text-[11px] text-slate-500 line-clamp-1 mt-0.5">
                        {lens.description}
                      </p>

                      <div className="flex items-center gap-2 mt-1">
                        <span className="text-[9.5px] font-medium text-slate-400">
                          {lens.standard}
                        </span>
                        <span className="text-slate-300">•</span>
                        <span className="text-[9.5px] font-semibold text-indigo-600">
                          {lens.domainLabel}
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right Column: Multi-Engine Preview & Action Bar (7 Cols) */}
          <div className="lg:col-span-7 flex flex-col min-h-0 bg-slate-50/30 overflow-hidden">
            {/* Preview Sub-Header */}
            <div className="px-4 py-2.5 border-b border-slate-200 bg-white flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2">
                <span className="text-xs font-extrabold text-slate-900">
                  {activeLensDef.name}
                </span>
                <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                  {activeLensDef.standard}
                </span>
              </div>

              <div className="flex items-center gap-2">
                {onApplyToCanvas && (
                  <button
                    type="button"
                    onClick={() => {
                      if (result) {
                        onApplyToCanvas(activeLensDef.name, result.drawioXml);
                        onClose();
                      }
                    }}
                    className="flex items-center gap-1.5 px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs transition-all cursor-pointer"
                    title="Load this diagram directly onto your active canvas"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Apply to Canvas</span>
                  </button>
                )}

                {/* View Toggle: Mermaid vs Raw Draw.io XML */}
                <div className="flex items-center p-0.5 bg-slate-100 rounded-lg border border-slate-200">
                <button
                  type="button"
                  onClick={() => setPreviewTab('mermaid')}
                  className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-bold transition-all cursor-pointer ${
                    previewTab === 'mermaid'
                      ? 'bg-white text-indigo-700 shadow-2xs font-extrabold'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>Mermaid</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewTab('xml')}
                  className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-bold transition-all cursor-pointer ${
                    previewTab === 'xml'
                      ? 'bg-white text-indigo-700 shadow-2xs font-extrabold'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Code2 className="w-3.5 h-3.5" />
                  <span>Draw.io XML</span>
                </button>
              </div>
            </div>
          </div>

            {/* Preview Display Area */}
            <div className="flex-1 min-h-0 p-3 overflow-y-auto">
              {result ? (
                previewTab === 'mermaid' ? (
                  <div className="h-full flex flex-col">
                    <MermaidViewer
                      code={result.mermaidCode}
                      height="380px"
                      title={result.title}
                      initialTheme="zinc-light"
                    />
                    <div className="mt-2 text-[11px] text-slate-500 bg-white p-2.5 rounded-xl border border-slate-200">
                      <strong>Summary:</strong> {result.summary}
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2 h-full flex flex-col">
                    <div className="text-[11px] font-mono text-slate-600 bg-slate-900 text-slate-200 p-3 rounded-xl overflow-x-auto max-h-[380px] text-xs leading-relaxed">
                      <pre>{result.drawioXml}</pre>
                    </div>
                    <div className="text-[11px] text-slate-500 bg-white p-2.5 rounded-xl border border-slate-200">
                      <strong>Summary:</strong> {result.summary}
                    </div>
                  </div>
                )
              ) : (
                <div className="h-full flex flex-col items-center justify-center text-slate-400 p-8 text-center">
                  <Sparkles className="w-8 h-8 text-indigo-400 animate-spin mb-2" />
                  <p className="text-sm font-semibold text-slate-600">Generating Architecture Lens...</p>
                </div>
              )}
            </div>

            {/* Bottom Actions Bar */}
            <div className="p-3 border-t border-slate-200 bg-white flex flex-wrap items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopy}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-semibold transition-all cursor-pointer"
                >
                  {isCopied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{isCopied ? 'Copied!' : 'Copy Code'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownload}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-semibold transition-all cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download</span>
                </button>
              </div>

              <div className="flex items-center gap-2">
                {onApplyToCanvas && (
                  <button
                    type="button"
                    onClick={() => {
                      if (result) {
                        onApplyToCanvas(activeLensDef.name, result.drawioXml);
                        onClose();
                      }
                    }}
                    className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm transition-all cursor-pointer"
                    title="Load this diagram directly onto your active canvas"
                  >
                    <Check className="w-4 h-4" />
                    <span>Apply to Canvas</span>
                  </button>
                )}

                {onAppendPage && (
                  <button
                    type="button"
                    onClick={() => {
                      if (result) {
                        onAppendPage(activeLensDef.name, result.drawioXml);
                        onClose();
                      }
                    }}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-bold transition-all cursor-pointer"
                    title="Append as a new page inside current .drawio file"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Append Page</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    if (result) {
                      onOpenInNewTab(activeLensDef.name, result.drawioXml);
                      onClose();
                    }
                  }}
                  className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-700 hover:to-purple-700 text-white text-xs font-extrabold shadow-sm transition-all cursor-pointer"
                  title="Open this lens as an independent workspace tab"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add as New Tab</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
