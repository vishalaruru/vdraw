import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  X,
  Presentation,
  Shield,
  Server,
  Database,
  Layers,
  Zap,
  Play,
  Pause,
  CheckCircle2,
  Maximize2,
  Workflow,
  Sliders,
  Plus,
  Trash2,
  Check,
  Activity,
  Download,
} from 'lucide-react';
import { extractTopologyFromXml } from '../services/architectureAuditor';
import {
  extractDiagramFlows,
  FlowPathDefinition,
  FlowRate,
  FLOW_RATE_COLORS,
} from '../services/trafficSimulator';

export interface Slide {
  id: string;
  stepNumber: number;
  title: string;
  category: string;
  icon: React.ReactNode;
  narrative: string;
  components: string[];
  nodeIds: string[];
  isOverview?: boolean;
  isFlow?: boolean;
  flowIntensity?: FlowRate;
}

interface PresentationModeOverlayProps {
  isActive: boolean;
  xml: string;
  onClose: () => void;
  onFocusComponents?: (
    nodeIds: string[],
    isOverview?: boolean,
    flowIntensity?: FlowRate,
    isFlow?: boolean
  ) => void;
  onExportPresentation?: () => void;
}

export const PresentationModeOverlay: React.FC<PresentationModeOverlayProps> = ({
  isActive,
  xml,
  onClose,
  onFocusComponents,
  onExportPresentation,
}) => {
  const [currentSlideIdx, setCurrentSlideIdx] = useState(0);
  const [isAutoplaying, setIsAutoplaying] = useState(false);
  const [viewMode, setViewMode] = useState<'flows' | 'components'>('flows');
  const [isManagingFlows, setIsManagingFlows] = useState(false);
  const autoplayTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const topology = useMemo(() => extractTopologyFromXml(xml), [xml]);
  const autoFlows = useMemo(() => extractDiagramFlows(xml), [xml]);

  // User-customizable flows state
  const [customFlows, setCustomFlows] = useState<FlowPathDefinition[]>([]);
  const [isCreatingNewFlow, setIsCreatingNewFlow] = useState(false);
  const [newFlowName, setNewFlowName] = useState('');
  const [newFlowDesc, setNewFlowDesc] = useState('');
  const [newFlowIntensity, setNewFlowIntensity] = useState<FlowRate>('medium');
  const [newFlowNodeIds, setNewFlowNodeIds] = useState<Set<string>>(new Set());

  // Initialize customFlows with detected autoFlows on mount or XML change
  useEffect(() => {
    if (autoFlows.length > 0 && customFlows.length === 0) {
      setCustomFlows(autoFlows);
    }
  }, [autoFlows]);

  const activeFlowsList = customFlows.length > 0 ? customFlows : autoFlows;

  // Determine diagram archetype: is this an ERD/Database diagram, Cloud Infra, or General Flowchart?
  const diagramArchetype = useMemo(() => {
    const isErd =
      xml.includes('shape=table') ||
      xml.includes('erd_') ||
      topology.nodes.some(
        (n) =>
          n.label.toLowerCase().includes('table') ||
          n.label.toLowerCase().includes('user') ||
          n.label.toLowerCase().includes('order') ||
          n.label.toLowerCase().includes('payment')
      );
    if (isErd) return 'erd';

    const isCloud = topology.nodes.some(
      (n) =>
        n.type === 'gateway' ||
        n.type === 'perimeter' ||
        n.type === 'service' ||
        n.type === 'queue' ||
        n.type === 'database'
    );
    if (isCloud) return 'cloud';

    return 'general';
  }, [xml, topology]);

  // Construct automated logical presentation walkthrough adapted to viewMode
  const slides: Slide[] = useMemo(() => {
    const list: Slide[] = [];
    const allNodes = topology.nodes;

    if (allNodes.length === 0) {
      list.push({
        id: 'slide_empty',
        stepNumber: 1,
        title: 'Empty Canvas Walkthrough',
        category: 'Overview',
        icon: <Layers className="w-5 h-5 text-indigo-400" />,
        narrative: 'Your canvas is currently blank. Add components to begin the presentation.',
        components: [],
        nodeIds: [],
        isOverview: true,
      });
      return list;
    }

    // --- 1. FLOW-BASED PRESENTATION WALKTHROUGHS ---
    if (viewMode === 'flows' && activeFlowsList.length > 0) {
      // Slide 1: Executive Overview
      list.push({
        id: 'flow_slide_overview',
        stepNumber: 1,
        title: 'Executive Architecture Overview',
        category: 'Full System Topology',
        icon: <Layers className="w-5 h-5 text-indigo-400" />,
        narrative: `Distributed system topology coordinating ${allNodes.length} nodes across ${activeFlowsList.length} distinct request, transactional, and event streaming flows.`,
        components: allNodes.map((n) => cleanLabel(n.label)),
        nodeIds: allNodes.map((n) => n.id),
        isOverview: true,
        isFlow: false,
      });

      // Subsequent Slides: Each customized / detected flow
      activeFlowsList.forEach((flow, idx) => {
        const participatingNodes = allNodes.filter((n) => flow.nodeIds.includes(n.id));
        list.push({
          id: `flow_slide_${flow.id || idx}`,
          stepNumber: list.length + 1,
          title: flow.name,
          category: `Flow Walkthrough (${flow.intensity.toUpperCase()} Rate)`,
          icon: <Workflow className="w-5 h-5 text-cyan-400" />,
          narrative: flow.description || `Isolated request flow connecting ${participatingNodes.length} components.`,
          components: participatingNodes.map((n) => cleanLabel(n.label)),
          nodeIds: flow.nodeIds,
          isOverview: false,
          isFlow: true,
          flowIntensity: flow.intensity,
        });
      });

      return list;
    }

    // --- 2. COMPONENT TIERS PRESENTATION (Original behavior) ---
    if (diagramArchetype === 'erd') {
      list.push({
        id: 'erd_overview',
        stepNumber: 1,
        title: 'Database Schema & Entity Model',
        category: 'Data Architecture',
        icon: <Database className="w-5 h-5 text-amber-400" />,
        narrative: `Relational domain schema containing ${allNodes.length} data entities and primary foreign key associations.`,
        components: allNodes.map((n) => cleanLabel(n.label)),
        nodeIds: allNodes.map((n) => n.id),
        isOverview: true,
      });
    } else {
      // Cloud or General Architecture
      list.push({
        id: 'slide_overview',
        stepNumber: 1,
        title: 'Executive Architecture Overview',
        category: 'System Topology',
        icon: <Layers className="w-5 h-5 text-indigo-400" />,
        narrative: `End-to-end distributed system topology comprising ${allNodes.length} distributed nodes and ${topology.edges.length} networked communication flows.`,
        components: allNodes.map((n) => cleanLabel(n.label)),
        nodeIds: allNodes.map((n) => n.id),
        isOverview: true,
      });

      const ingressNodes = allNodes.filter(
        (n) => n.type === 'client' || n.type === 'perimeter' || n.type === 'gateway'
      );
      if (ingressNodes.length > 0) {
        list.push({
          id: 'slide_ingress',
          stepNumber: list.length + 1,
          title: 'Perimeter Defense & Ingress Gateway',
          category: 'Edge & Ingress Tier',
          icon: <Shield className="w-5 h-5 text-rose-400" />,
          narrative:
            'Public ingress perimeter with rate-limiting, WAF inspection, and TLS termination before routing to internal services.',
          components: ingressNodes.map((n) => cleanLabel(n.label)),
          nodeIds: ingressNodes.map((n) => n.id),
        });
      }

      const computeNodes = allNodes.filter(
        (n) => n.type === 'service' || n.type === 'auth' || n.type === 'circuit_breaker'
      );
      if (computeNodes.length > 0) {
        list.push({
          id: 'slide_compute',
          stepNumber: list.length + 1,
          title: 'Core Business Logic & Microservices',
          category: 'Compute Tier',
          icon: <Server className="w-5 h-5 text-blue-400" />,
          narrative:
            'Containerised stateless microservices managing business rules, validation, and domain orchestrations.',
          components: computeNodes.map((n) => cleanLabel(n.label)),
          nodeIds: computeNodes.map((n) => n.id),
        });
      }

      const eventNodes = allNodes.filter((n) => n.type === 'queue' || n.type === 'dlq');
      if (eventNodes.length > 0) {
        list.push({
          id: 'slide_events',
          stepNumber: list.length + 1,
          title: 'Asynchronous Event-Driven Messaging',
          category: 'Messaging Tier',
          icon: <Zap className="w-5 h-5 text-amber-400" />,
          narrative:
            'Decoupled message brokers and streaming buses handling peak loads with reliable delivery and DLQ fallback.',
          components: eventNodes.map((n) => cleanLabel(n.label)),
          nodeIds: eventNodes.map((n) => n.id),
        });
      }

      const stateNodes = allNodes.filter(
        (n) =>
          n.type === 'database' ||
          n.type === 'cache' ||
          n.type === 'object_storage' ||
          n.type === 'connection_pool'
      );
      if (stateNodes.length > 0) {
        list.push({
          id: 'slide_data',
          stepNumber: list.length + 1,
          title: 'Stateful Persistence & In-Memory Caching',
          category: 'Storage Tier',
          icon: <Database className="w-5 h-5 text-emerald-400" />,
          narrative:
            'Low-latency in-memory caching shields multi-AZ relational databases and durable object storage buckets.',
          components: stateNodes.map((n) => cleanLabel(n.label)),
          nodeIds: stateNodes.map((n) => n.id),
        });
      }
    }

    return list;
  }, [topology, diagramArchetype, viewMode, activeFlowsList]);

  const activeSlide = slides[currentSlideIdx] || slides[0];

  // Dispatch canvas spotlight event whenever the active slide changes
  useEffect(() => {
    if (isActive && activeSlide && onFocusComponents) {
      onFocusComponents(
        activeSlide.nodeIds,
        activeSlide.isOverview,
        activeSlide.flowIntensity,
        activeSlide.isFlow
      );
    }
  }, [isActive, currentSlideIdx, activeSlide, onFocusComponents]);

  // Autoplay functionality (advances every 6 seconds)
  useEffect(() => {
    if (isAutoplaying && isActive) {
      autoplayTimerRef.current = setInterval(() => {
        setCurrentSlideIdx((prev) => {
          if (prev >= slides.length - 1) {
            setIsAutoplaying(false);
            return prev;
          }
          return prev + 1;
        });
      }, 6000);
    } else {
      if (autoplayTimerRef.current) clearInterval(autoplayTimerRef.current);
    }

    return () => {
      if (autoplayTimerRef.current) clearInterval(autoplayTimerRef.current);
    };
  }, [isAutoplaying, isActive, slides.length]);

  // Keyboard navigation (Left, Right, Escape, Space)
  useEffect(() => {
    if (!isActive) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight' || e.key === 'Space') {
        e.preventDefault();
        setCurrentSlideIdx((prev) => Math.min(slides.length - 1, prev + 1));
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setCurrentSlideIdx((prev) => Math.max(0, prev - 1));
      } else if (e.key === 'Escape') {
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isActive, slides.length, onClose]);

  const handleToggleNodeInNewFlow = (id: string) => {
    setNewFlowNodeIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleSaveNewFlow = () => {
    if (!newFlowName.trim()) return;
    const newFlow: FlowPathDefinition = {
      id: `custom_flow_${Date.now()}`,
      name: newFlowName.trim(),
      description: newFlowDesc.trim() || `Custom presentation flow connecting ${newFlowNodeIds.size} components.`,
      nodeIds: Array.from(newFlowNodeIds),
      intensity: newFlowIntensity,
      isCustom: true,
    };
    setCustomFlows((prev) => [...prev, newFlow]);
    setIsCreatingNewFlow(false);
    setNewFlowName('');
    setNewFlowDesc('');
    setNewFlowNodeIds(new Set());
    setViewMode('flows');
  };

  const handleDeleteFlow = (flowId: string) => {
    setCustomFlows((prev) => prev.filter((f) => f.id !== flowId));
  };

  if (!isActive || !activeSlide) return null;

  return (
    <>
      {/* Top Floating Presenter Control HUD */}
      <div className="fixed top-4 left-1/2 -translate-x-1/2 bg-slate-900/95 backdrop-blur-md text-white px-5 py-2 rounded-2xl shadow-2xl border border-slate-700/80 z-50 flex items-center gap-3.5 text-xs animate-in slide-in-from-top-3 duration-200 max-w-[calc(100vw-32px)] overflow-x-auto">
        <div className="flex items-center gap-2 font-bold text-amber-400 shrink-0">
          <Presentation className="w-4 h-4 text-amber-400" />
          <span>Walkthrough Mode</span>
        </div>

        <div className="h-4 w-[1px] bg-slate-700 shrink-0" />

        {/* View Mode Switcher: Flow Walkthroughs vs Component Tiers */}
        <div className="flex items-center gap-1 bg-slate-800 p-0.5 rounded-lg border border-slate-700 shrink-0">
          <button
            type="button"
            onClick={() => {
              setViewMode('flows');
              setCurrentSlideIdx(0);
            }}
            className={`flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold transition-all cursor-pointer ${
              viewMode === 'flows'
                ? 'bg-amber-500 text-slate-900 shadow-xs'
                : 'text-slate-400 hover:text-white'
            }`}
            title="Present flow by flow with animated traffic streams"
          >
            <Workflow className="w-3.5 h-3.5" />
            <span>Flows ({activeFlowsList.length})</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setViewMode('components');
              setCurrentSlideIdx(0);
            }}
            className={`flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold transition-all cursor-pointer ${
              viewMode === 'components'
                ? 'bg-amber-500 text-slate-900 shadow-xs'
                : 'text-slate-400 hover:text-white'
            }`}
            title="Present architectural tiers"
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Tiers</span>
          </button>
        </div>

        {/* Manage / Create Custom Flows button */}
        <button
          type="button"
          onClick={() => setIsManagingFlows(true)}
          className="flex items-center gap-1 px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-amber-300 rounded-lg text-[11px] font-medium border border-slate-700 cursor-pointer transition-colors shrink-0"
          title="Select or create custom flows for your presentation"
        >
          <Sliders className="w-3.5 h-3.5" />
          <span>Manage Flows</span>
        </button>

        <div className="h-4 w-[1px] bg-slate-700 shrink-0" />

        {/* Progress dots */}
        <div className="flex items-center gap-1.5 shrink-0">
          {slides.map((_, i) => (
            <button
              key={i}
              type="button"
              onClick={() => setCurrentSlideIdx(i)}
              className={`h-2 rounded-full transition-all cursor-pointer ${
                i === currentSlideIdx ? 'w-6 bg-amber-400' : 'w-2 bg-slate-700 hover:bg-slate-500'
              }`}
              title={`Jump to Slide ${i + 1}`}
            />
          ))}
        </div>

        <span className="text-slate-300 font-mono text-[11px] font-semibold shrink-0">
          {currentSlideIdx + 1} / {slides.length}
        </span>

        <div className="h-4 w-[1px] bg-slate-700 shrink-0" />

        {/* Autoplay toggle */}
        <button
          type="button"
          onClick={() => setIsAutoplaying(!isAutoplaying)}
          className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer shrink-0 ${
            isAutoplaying
              ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
              : 'text-slate-400 hover:text-white hover:bg-slate-800'
          }`}
          title={isAutoplaying ? 'Pause Autoplay' : 'Start Autoplay (6s interval)'}
        >
          {isAutoplaying ? (
            <>
              <Pause className="w-3.5 h-3.5" />
              <span>Playing</span>
            </>
          ) : (
            <>
              <Play className="w-3.5 h-3.5" />
              <span>Autoplay</span>
            </>
          )}
        </button>

        {/* Fullscreen button */}
        <button
          type="button"
          onClick={() => {
            if (!document.fullscreenElement) {
              document.documentElement.requestFullscreen().catch(() => {});
            } else {
              document.exitFullscreen().catch(() => {});
            }
          }}
          className="p-1 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors cursor-pointer shrink-0"
          title="Toggle Fullscreen"
        >
          <Maximize2 className="w-3.5 h-3.5" />
        </button>

        {/* Export Presentation HTML button */}
        {onExportPresentation && (
          <button
            type="button"
            onClick={onExportPresentation}
            className="flex items-center gap-1.5 px-3 py-1 bg-amber-500 hover:bg-amber-600 text-slate-900 rounded-lg text-[11px] font-bold shadow-xs transition-colors shrink-0 cursor-pointer ml-1"
            title="Export this presentation as an offline, interactive standalone HTML slide deck"
          >
            <Download className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Export HTML</span>
          </button>
        )}

        {/* Close button */}
        <button
          type="button"
          onClick={onClose}
          className="p-1 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors ml-1 cursor-pointer shrink-0"
          title="Exit Presentation Mode (ESC)"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Bottom Floating Presenter Deck */}
      <div className="fixed bottom-6 left-1/2 -translate-x-1/2 w-[92vw] max-w-3xl bg-slate-900/95 backdrop-blur-md text-white border border-slate-700/80 rounded-2xl shadow-2xl z-50 p-4 space-y-3 animate-in slide-in-from-bottom-4 duration-200">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-slate-800 border border-slate-700 flex items-center justify-center shadow-xs">
              {activeSlide.icon}
            </div>
            <div>
              <div className="text-[10px] font-bold uppercase tracking-wider text-amber-400 flex items-center gap-1.5">
                <span>{activeSlide.category}</span>
                {activeSlide.isOverview && (
                  <span className="bg-amber-400/20 text-amber-300 text-[9px] px-1.5 py-0.2 rounded font-mono">
                    ALL NODES
                  </span>
                )}
                {activeSlide.isFlow && (
                  <span className="bg-cyan-400/20 text-cyan-300 text-[9px] px-1.5 py-0.2 rounded font-mono flex items-center gap-1">
                    <Activity className="w-2.5 h-2.5 animate-pulse" />
                    LIVE ANIMATED FLOW
                  </span>
                )}
              </div>
              <h3 className="text-base font-bold text-white leading-tight">
                {activeSlide.title}
              </h3>
            </div>
          </div>

          {/* Navigation Controls */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={currentSlideIdx === 0}
              onClick={() => setCurrentSlideIdx((prev) => Math.max(0, prev - 1))}
              className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white disabled:opacity-30 transition-colors border border-slate-700 shadow-xs cursor-pointer"
              title="Previous Slide (←)"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              disabled={currentSlideIdx === slides.length - 1}
              onClick={() => setCurrentSlideIdx((prev) => Math.min(slides.length - 1, prev + 1))}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-900 font-bold text-xs disabled:opacity-30 transition-colors shadow-xs cursor-pointer"
              title="Next Slide (→ / Space)"
            >
              <span>Next</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Narrative & Speaker Walkthrough Notes */}
        <p className="text-xs text-slate-300 leading-relaxed bg-slate-800/60 p-3 rounded-xl border border-slate-700/50">
          {activeSlide.narrative}
        </p>

        {/* Focused Component Badges */}
        <div className="flex flex-wrap items-center gap-1.5 pt-0.5 text-[11px]">
          <span className="text-slate-400 font-semibold uppercase text-[10px]">
            {activeSlide.isFlow ? 'Flow Nodes:' : 'Spotlight Components:'}
          </span>
          {activeSlide.components.slice(0, 8).map((c, idx) => (
            <span
              key={idx}
              className="px-2 py-0.5 rounded-full bg-slate-800 border border-slate-700 text-slate-200 font-medium flex items-center gap-1"
            >
              <CheckCircle2 className="w-3 h-3 text-amber-400" />
              <span>{c}</span>
            </span>
          ))}
          {activeSlide.components.length > 8 && (
            <span className="text-[10px] text-slate-400 font-mono">
              +{activeSlide.components.length - 8} more
            </span>
          )}
        </div>
      </div>

      {/* Manage & Create Flows Modal */}
      {isManagingFlows && (
        <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="bg-slate-900 text-white rounded-2xl shadow-2xl border border-slate-700 w-full max-w-2xl max-h-[85vh] flex flex-col overflow-hidden animate-in zoom-in-95 duration-150">
            {/* Header */}
            <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between bg-slate-800/60">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-cyan-500/20 text-cyan-400 border border-cyan-500/30 flex items-center justify-center">
                  <Workflow className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-white flex items-center gap-2">
                    <span>Presentation Flow Customization</span>
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Define, create, or reorder the exact flows highlighted during your presentation
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsManagingFlows(false);
                  setIsCreatingNewFlow(false);
                }}
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Flows List or Create New Flow Form */}
            <div className="p-5 overflow-y-auto flex-1 space-y-4">
              {!isCreatingNewFlow ? (
                <>
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-300">
                      Configured Presentation Flows ({activeFlowsList.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => setIsCreatingNewFlow(true)}
                      className="flex items-center gap-1.5 px-3 py-1.5 bg-amber-500 hover:bg-amber-600 text-slate-900 rounded-xl text-xs font-bold transition-all cursor-pointer shadow-xs"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Create Custom Flow</span>
                    </button>
                  </div>

                  <div className="space-y-2.5">
                    {activeFlowsList.map((flow, idx) => (
                      <div
                        key={flow.id || idx}
                        className="p-3 bg-slate-800/70 border border-slate-700 rounded-xl space-y-2"
                      >
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-bold text-white">{flow.name}</span>
                            <span
                              className="px-2 py-0.2 rounded text-[10px] font-bold text-white uppercase shadow-2xs"
                              style={{ backgroundColor: FLOW_RATE_COLORS[flow.intensity] }}
                            >
                              {flow.intensity} rate
                            </span>
                          </div>

                          <div className="flex items-center gap-2">
                            {flow.isCustom && (
                              <button
                                type="button"
                                onClick={() => handleDeleteFlow(flow.id)}
                                className="p-1 text-rose-400 hover:text-rose-300 hover:bg-rose-500/20 rounded cursor-pointer transition-colors"
                                title="Delete Custom Flow"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>

                        <p className="text-[11px] text-slate-300">{flow.description}</p>

                        <div className="flex flex-wrap items-center gap-1 pt-1 text-[10px] text-slate-400">
                          <span className="font-semibold text-slate-500">Participating Nodes ({flow.nodeIds.length}):</span>
                          {flow.nodeIds.map((nid) => {
                            const n = topology.nodes.find((item) => item.id === nid);
                            return (
                              <span
                                key={nid}
                                className="px-1.5 py-0.5 bg-slate-900 text-slate-200 rounded border border-slate-700"
                              >
                                {n ? cleanLabel(n.label) : nid}
                              </span>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              ) : (
                /* Create New Flow Form */
                <div className="space-y-3.5">
                  <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                    <span className="text-xs font-bold text-amber-400 flex items-center gap-1.5">
                      <Plus className="w-3.5 h-3.5" />
                      <span>New Presentation Flow</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setIsCreatingNewFlow(false)}
                      className="text-xs text-slate-400 hover:text-white cursor-pointer"
                    >
                      Back to list
                    </button>
                  </div>

                  <div>
                    <label className="text-[11px] text-slate-400 block mb-1">Flow Name:</label>
                    <input
                      type="text"
                      value={newFlowName}
                      onChange={(e) => setNewFlowName(e.target.value)}
                      placeholder="e.g. User Offer Redemption Feedback Loop"
                      className="w-full px-3 py-1.5 bg-slate-800 border border-slate-700 rounded-xl text-xs text-white focus:outline-none focus:border-amber-400"
                    />
                  </div>

                  <div>
                    <label className="text-[11px] text-slate-400 block mb-1">Speaker Narrative Description:</label>
                    <textarea
                      rows={2}
                      value={newFlowDesc}
                      onChange={(e) => setNewFlowDesc(e.target.value)}
                      placeholder="Explain what happens in this flow during your presentation..."
                      className="w-full px-3 py-1.5 bg-slate-800 border border-slate-700 rounded-xl text-xs text-white focus:outline-none focus:border-amber-400 resize-none"
                    />
                  </div>

                  <div>
                    <label className="text-[11px] text-slate-400 block mb-1">Simulation Rate Intensity:</label>
                    <div className="flex items-center gap-2">
                      {(['low', 'medium', 'high'] as FlowRate[]).map((rate) => (
                        <button
                          key={rate}
                          type="button"
                          onClick={() => setNewFlowIntensity(rate)}
                          className={`px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                            newFlowIntensity === rate
                              ? 'text-white shadow-xs'
                              : 'bg-slate-800 text-slate-400 hover:text-slate-200 border border-slate-700'
                          }`}
                          style={{
                            backgroundColor: newFlowIntensity === rate ? FLOW_RATE_COLORS[rate] : undefined,
                          }}
                        >
                          {rate.toUpperCase()} (
                          {rate === 'low' ? '50 rps' : rate === 'medium' ? '1k rps' : '10k rps'})
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="text-[11px] text-slate-400 block mb-1">
                      Select Participating Diagram Components ({newFlowNodeIds.size} selected):
                    </label>
                    <div className="grid grid-cols-2 gap-1.5 max-h-48 overflow-y-auto p-2 bg-slate-800/60 rounded-xl border border-slate-700">
                      {topology.nodes.map((n) => {
                        const isSelected = newFlowNodeIds.has(n.id);
                        return (
                          <button
                            key={n.id}
                            type="button"
                            onClick={() => handleToggleNodeInNewFlow(n.id)}
                            className={`p-2 rounded-lg text-left text-xs flex items-center justify-between gap-1.5 cursor-pointer transition-colors ${
                              isSelected
                                ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                                : 'bg-slate-800 text-slate-300 hover:bg-slate-700/80 border border-slate-700'
                            }`}
                          >
                            <span className="truncate">{cleanLabel(n.label)}</span>
                            {isSelected && <Check className="w-3.5 h-3.5 text-amber-400 shrink-0" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="px-6 py-3 border-t border-slate-800 bg-slate-800/40 flex items-center justify-between">
              <span className="text-[11px] text-slate-400">
                Flows highlight their exact components and animate traffic streams during walkthrough.
              </span>
              <div className="flex items-center gap-2">
                {isCreatingNewFlow ? (
                  <>
                    <button
                      type="button"
                      onClick={() => setIsCreatingNewFlow(false)}
                      className="px-3 py-1.5 border border-slate-700 hover:bg-slate-800 text-slate-300 rounded-xl text-xs font-semibold cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={!newFlowName.trim() || newFlowNodeIds.size === 0}
                      onClick={handleSaveNewFlow}
                      className="px-4 py-1.5 bg-amber-500 hover:bg-amber-600 disabled:opacity-40 text-slate-900 rounded-xl text-xs font-bold shadow-md transition-all cursor-pointer"
                    >
                      Save Flow
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => setIsManagingFlows(false)}
                    className="px-4 py-1.5 bg-amber-500 hover:bg-amber-600 text-slate-900 rounded-xl text-xs font-bold shadow-md transition-all cursor-pointer"
                  >
                    Done
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

function cleanLabel(raw: string): string {
  if (!raw) return 'Component';
  const stripped = raw.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
  const firstLine = stripped.split(/[\n\r]+/)[0] || '';
  return firstLine.slice(0, 24) || 'Component';
}
