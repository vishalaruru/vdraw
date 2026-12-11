import React, { useRef, useState, useEffect, useMemo } from 'react';
import {
  Upload,
  Sparkles,
  Download,
  Image as ImageIcon,
  RotateCcw,
  Check,
  Trash2,
  History,
  Wand2,
  Undo2,
  Redo2,
  ShieldCheck,
  Radar,
  FileText,
  Activity,
  Command,
  Plus,
  Coins,
  Flame,
  TrendingUp,
  Presentation,
  Table,
  FileInput,
  FileOutput,
  MessagesSquare,
  ChevronDown,
  Layers,
  GitCommit,
  FileCode,
  Timer,
  Globe,
  LayoutGrid,
  MoveHorizontal,
  MoveVertical,
  AlignLeft,
  AlignCenter,
  AlignRight,
  ArrowRight,
  Network,
  Bot,
  PenTool,
  StickyNote,
  Settings,
  Server,
  Cloud,
  ListOrdered,
} from 'lucide-react';
import { DrawioEditor, DrawioEditorHandle } from './components/DrawioEditor';
import { ImageToDiagramModal } from './components/ImageToDiagramModal';
import { PromptToDiagramModal } from './components/PromptToDiagramModal';
import { ReversePromptModal } from './components/ReversePromptModal';
import { ExplainArchitectureModal } from './components/ExplainArchitectureModal';
import { AskArchitectureModal } from './components/AskArchitectureModal';
import { ExportCodeModal } from './components/ExportCodeModal';
import { VersionHistoryModal } from './components/VersionHistoryModal';
import { WorkspaceTabs } from './components/WorkspaceTabs';
import { ArchitectureAuditDrawer } from './components/ArchitectureAuditDrawer';
import { DiagramCopilotBar } from './components/DiagramCopilotBar';
import { TechSpecModal } from './components/TechSpecModal';
import { TrafficSimulatorBar } from './components/TrafficSimulatorBar';
import { ReverseIacModal } from './components/ReverseIacModal';
import { CostEstimatorModal } from './components/CostEstimatorModal';
import { ChaosSimulatorBar } from './components/ChaosSimulatorBar';
import { ThreatModelModal } from './components/ThreatModelModal';
import { SqlToErdModal } from './components/SqlToErdModal';
import { PresentationModeOverlay } from './components/PresentationModeOverlay';
import { CommandPaletteModal, CommandItem } from './components/CommandPaletteModal';
import { SlaLatencyModal } from './components/SlaLatencyModal';
import { IconBeautifierModal } from './components/IconBeautifierModal';
import { EditorialSvgModal } from './components/EditorialSvgModal';
import { GenerateInfraModal } from './components/GenerateInfraModal';
import { ArchitectureLensesModal } from './components/ArchitectureLensesModal';
import { HeatmapOverlayBar } from './components/HeatmapOverlayBar';
import { generateCanvasHeatmap, CanvasHeatmapResult, HeatmapMode } from './services/canvasHeatmap';
import { MadrModal } from './components/MadrModal';
import { WhatIfScaleModal } from './components/WhatIfScaleModal';
import { PatternInjectorModal } from './components/PatternInjectorModal';
import { RequestDebuggerBar } from './components/RequestDebuggerBar';
import { injectArchitecturalPattern, PatternId } from './services/patternInjector';
import { traceRequestHops, highlightDebugHopXml, DebugHop } from './services/requestDebugger';
import { LensId } from './types/architectureLens';
import { WorkshopSubMenu } from './components/WorkshopSubMenu';
import { SettingsModal } from './components/SettingsModal';
import { FlowLabelsModal } from './components/FlowLabelsModal';
import { autoNumberFlowSteps, clearFlowStepLabels } from './services/flowStepLabels';
import { SETTINGS_OPEN_EVENT } from './services/apiKeyService';
import { APP_LOGO_BASE64 } from './services/logoBase64';
import { injectStickyNoteIntoCurrentXml, StickyNoteColor, STICKY_COLORS } from './services/stickyNotes';
import { FreeDrawOverlay } from './components/FreeDrawOverlay';
import { clearDiagramCache } from './services/diagramCache';
import { beautifyDiagramXml, LayoutOptions } from './services/diagramBeautifier';
import { detectIconMatches, beautifyIconsInXml, searchWebIcons, IconMatchItem } from './services/iconBeautifier';
import { combineDiagramPages } from './services/infraDiagramGenerator';
import { sanitizeAndHealXml } from './services/xmlSanitizer';
import { saveDiagramVersion, getAllVersions } from './services/versionHistory';
import { auditArchitectureDiagram, ArchitectureAuditResult, SecurityFinding, extractTopologyFromXml, applySurgicalAuditAutoFix } from './services/architectureAuditor';
import { generateTechSpecDocument } from './services/docGenerator';
import { modifyDiagramWithCopilot } from './services/diagramCopilot';
import {
  disableTrafficSimulation,
  applyAdvancedTrafficSimulation,
  evaluateSurgeBottlenecks,
  extractDiagramFlows,
  SimulationMode,
  FlowRate,
  CustomEdgeMetric,
} from './services/trafficSimulator';
import { simulateBlastRadius, applyChaosStyling, resetChaosStyling, BlastRadiusResult } from './services/chaosSimulator';
import { applyPresentationSpotlight, applyPresentationFlowSpotlight } from './services/presentationSpotlight';
import { calculateArchitectureSla, SlaCalculationReport } from './services/slaLatencyCalculator';
import { generateStandaloneInteractiveHtml } from './services/standaloneHtmlGenerator';
import { DiagramTab, DiagramVersionSnapshot } from './types/features';

const DEFAULT_BLANK_XML = `<mxfile host="Electron" version="24.0.0">
  <diagram name="Page-1" id="page-1">
    <mxGraphModel dx="1600" dy="1000" grid="1" gridSize="10" guides="1" tooltips="1" connect="1" arrows="1" fold="1" page="0" pageScale="1" pageWidth="0" pageHeight="0" background="#ffffff" scrollbars="1">
      <root>
        <mxCell id="0" />
        <mxCell id="1" parent="0" />
      </root>
    </mxGraphModel>
  </diagram>
</mxfile>`;

export const App: React.FC = () => {
  const editorRef = useRef<DrawioEditorHandle>(null);

  // Tabs state (#6)
  const [tabs, setTabs] = useState<DiagramTab[]>(() => {
    try {
      const saved = localStorage.getItem('vdraw_workspace_tabs_v1');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch (e) {
      console.error('Failed to parse saved tabs', e);
    }
    return [
      {
        id: 'tab_default',
        title: 'Untitled Diagram',
        xml: DEFAULT_BLANK_XML,
        modifiedAt: Date.now(),
      },
    ];
  });

  const [activeTabId, setActiveTabId] = useState<string>(() => {
    try {
      const savedActiveId = localStorage.getItem('vdraw_active_tab_id_v1');
      if (savedActiveId && tabs.some((t) => t.id === savedActiveId)) {
        return savedActiveId;
      }
    } catch (e) {
      console.error('Failed to read active tab id', e);
    }
    return tabs[0]?.id || 'tab_default';
  });

  // Current XML initialized from active tab
  const [currentXml, setCurrentXml] = useState<string>(() => {
    const active = tabs.find((t) => t.id === activeTabId);
    return active?.xml || DEFAULT_BLANK_XML;
  });

  // Modals state
  const [isImageModalOpen, setIsImageModalOpen] = useState(false);
  const [isPromptModalOpen, setIsPromptModalOpen] = useState(false); // #1
  const [isReversePromptOpen, setIsReversePromptOpen] = useState(false); // Reverse Prompt
  const [isExplainModalOpen, setIsExplainModalOpen] = useState(false); // Explain Architecture (Flow & IO)
  const [isAskModalOpen, setIsAskModalOpen] = useState(false); // Ask Architecture (Guardrailed Q&A)
  const [isExportCodeOpen, setIsExportCodeOpen] = useState(false); // #3
  const [isVersionHistoryOpen, setIsVersionHistoryOpen] = useState(false); // #4

  // Advanced Architecture Features (#1, #2, #6)
  const [isAuditDrawerOpen, setIsAuditDrawerOpen] = useState(false);
  const [auditResult, setAuditResult] = useState<ArchitectureAuditResult | null>(null);
  const [isAuditing, setIsAuditing] = useState(false);

  const [isCopilotBarOpen, setIsCopilotBarOpen] = useState(false);

  const [isTechSpecOpen, setIsTechSpecOpen] = useState(false);
  const [techSpecDoc, setTechSpecDoc] = useState('');
  const [isGeneratingSpec, setIsGeneratingSpec] = useState(false);

  // Efficiency Features: Reverse IaC, Command Palette, Traffic Simulation, Cost Estimator
  const [isReverseIacOpen, setIsReverseIacOpen] = useState(false);
  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState(false);
  const [isSimulatingTraffic, setIsSimulatingTraffic] = useState(false);
  const [simulationMode, setSimulationMode] = useState<SimulationMode>('nominal');
  const [trafficSimBaseXml, setTrafficSimBaseXml] = useState<string>('');
  const [trafficSelectedNodeId, setTrafficSelectedNodeId] = useState<string>('all');
  const [trafficFlowRate, setTrafficFlowRate] = useState<FlowRate>('medium');
  const [trafficShowBadges, setTrafficShowBadges] = useState(false);
  const [trafficCustomMetrics, setTrafficCustomMetrics] = useState<Record<string, CustomEdgeMetric>>({});
  const [trafficIsWhatIfSurge, setTrafficIsWhatIfSurge] = useState(false);
  const [trafficEnablePackets, setTrafficEnablePackets] = useState(true);
  const [isCostModalOpen, setIsCostModalOpen] = useState(false);

  // Advanced Engineering Features: Chaos Blast Radius, Threat Model, SQL ERD, Presentation Mode (#1, #2, #3, #5)
  const [isChaosActive, setIsChaosActive] = useState(false);
  const [chaosTargetNodeId, setChaosTargetNodeId] = useState('');
  const [chaosResult, setChaosResult] = useState<BlastRadiusResult | null>(null);
  const [isThreatModelOpen, setIsThreatModelOpen] = useState(false);
  const [isSqlErdOpen, setIsSqlErdOpen] = useState(false);
  const [isPresentationActive, setIsPresentationActive] = useState(false);
  const [presentationBaseXml, setPresentationBaseXml] = useState<string>('');
  const [isSlaModalOpen, setIsSlaModalOpen] = useState(false);
  const [slaReport, setSlaReport] = useState<SlaCalculationReport | null>(null);
  const [isExportingHtml, setIsExportingHtml] = useState(false);
  const [isEditorialSvgOpen, setIsEditorialSvgOpen] = useState(false);
  const [isGenerateInfraOpen, setIsGenerateInfraOpen] = useState(false);
  // Architecture Lenses Studio (20 Engineering Diagrams)
  const [isLensesModalOpen, setIsLensesModalOpen] = useState(false);
  const [selectedLensId, setSelectedLensId] = useState<LensId>('c4_context');
  // Conditional Canvas Heatmaps
  const [activeHeatmapMode, setActiveHeatmapMode] = useState<HeatmapMode | null>(null);
  const [heatmapBaseXml, setHeatmapBaseXml] = useState<string | null>(null);
  const [heatmapResult, setHeatmapResult] = useState<CanvasHeatmapResult | null>(null);
  // Stateless MADR, What-If Scale, Pattern Injectors & Request Debugger
  const [isMadrOpen, setIsMadrOpen] = useState(false);
  const [isWhatIfOpen, setIsWhatIfOpen] = useState(false);
  const [isFlowLabelsModalOpen, setIsFlowLabelsModalOpen] = useState(false);
  const [isPatternInjectorOpen, setIsPatternInjectorOpen] = useState(false);
  const [debugHops, setDebugHops] = useState<DebugHop[]>([]);
  const [debugHopIndex, setDebugHopIndex] = useState(0);
  const [debugBaseXml, setDebugBaseXml] = useState<string | null>(null);
  // Icon Beautifier Feature
  const [isIconModalOpen, setIsIconModalOpen] = useState(false);
  const [isSearchingWebIcons, setIsSearchingWebIcons] = useState(false);
  const [isRefreshingIcons, setIsRefreshingIcons] = useState(false);
  const [detectedIconMatches, setDetectedIconMatches] = useState<IconMatchItem[]>([]);
  const [openSubMenu, setOpenSubMenu] = useState<'ai' | 'align' | 'simulate' | 'security' | 'lenses' | 'export' | 'workshop' | null>(null);
  const subMenuRef = useRef<HTMLDivElement>(null);

  // Settings & Credentials Modal state
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [settingsReason, setSettingsReason] = useState<string | undefined>(undefined);

  // Excalidraw-inspired Features: Free Draw, Sticky Notes, Meeting Timer
  const [isFreeDrawActive, setIsFreeDrawActive] = useState(false);

  const handleAddStickyNote = async (color: StickyNoteColor, customText?: string) => {
    let latestXml = currentXml;
    try {
      const exportedXml = await editorRef.current?.getCurrentXml();
      if (exportedXml && exportedXml.includes('<root>')) {
        latestXml = exportedXml;
      }
    } catch (err) {
      console.warn('Failed to retrieve latest XML, falling back to currentXml', err);
    }

    const { updatedXml } = injectStickyNoteIntoCurrentXml(
      latestXml,
      color,
      customText || 'Note: Double-click to write review feedback...'
    );
    setCurrentXml(updatedXml);
    editorRef.current?.loadXml(updatedXml);
    showToast(`Added ${color.name} Sticky Note to diagram ✓`);
  };

  // Close sub-menus when clicking outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (subMenuRef.current && !subMenuRef.current.contains(e.target as Node)) {
        setOpenSubMenu(null);
      }
    };
    if (openSubMenu) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [openSubMenu]);

  const [undoStack, setUndoStack] = useState<string[]>([]);
  const [redoStack, setRedoStack] = useState<string[]>([]);
  const [isBeautifying, setIsBeautifying] = useState(false); // #2
  const [versions, setVersions] = useState<DiagramVersionSnapshot[]>([]);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  // Sync tabs and active tab to localStorage
  useEffect(() => {
    localStorage.setItem('vdraw_workspace_tabs_v1', JSON.stringify(tabs));
  }, [tabs]);

  useEffect(() => {
    localStorage.setItem('vdraw_active_tab_id_v1', activeTabId);
  }, [activeTabId]);

  // Alert user before refreshing / leaving to prevent accidental loss
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
      return '';
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, []);

  // Load versions
  useEffect(() => {
    setVersions(getAllVersions());
  }, []);

  // Auto-collapse ACC Portal side navigation on mount and adjust iframe layout
  useEffect(() => {
    const toggleNav = () => {
      try {
        localStorage.setItem('navPinned', 'false');
        localStorage.setItem('sidebar_collapsed', 'true');
        localStorage.setItem('acc_nav_expanded', 'false');

        const accNav = document.getElementById('acc-nav') || document.querySelector('[id*="acc-nav"]');
        if (!accNav) {
          window.dispatchEvent(new Event('resize'));
          return;
        }

        const buttons = Array.from(accNav.querySelectorAll('button'));
        const topButtons = buttons.filter((b) => {
          const rect = b.getBoundingClientRect();
          return rect.top < 150;
        });

        let toggleBtn = topButtons.find((btn) => {
          const ariaLabel = (btn.getAttribute('aria-label') || '').toLowerCase();
          const title = (btn.getAttribute('title') || '').toLowerCase();
          const testId = (btn.getAttribute('data-testid') || '').toLowerCase();
          const className = (btn.className || '').toString().toLowerCase();
          return (
            ariaLabel.includes('toggle') ||
            ariaLabel.includes('collapse') ||
            ariaLabel.includes('minimize') ||
            ariaLabel.includes('sidebar') ||
            ariaLabel.includes('navigation') ||
            ariaLabel.includes('menu') ||
            title.includes('collapse') ||
            title.includes('toggle') ||
            testId.includes('collapse') ||
            testId.includes('toggle') ||
            className.includes('toggle') ||
            className.includes('collapse')
          );
        }) || topButtons[topButtons.length - 1] || buttons[0];

        if (toggleBtn) {
          const isExpanded = accNav.getAttribute('aria-expanded') === 'true' || accNav.clientWidth > 120;
          if (isExpanded) {
            toggleBtn.click();
          } else {
            toggleBtn.click();
            setTimeout(() => {
              toggleBtn.click();
            }, 150);
          }
        }
      } catch (err) {
        console.warn('Failed to toggle nav:', err);
      }
    };

    const t1 = setTimeout(toggleNav, 200);
    const t2 = setTimeout(toggleNav, 700);
    const t3 = setTimeout(() => {
      window.dispatchEvent(new Event('resize'));
    }, 1200);

    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
    };
  }, []);

  const handleXmlChange = (xml: string) => {
    setCurrentXml(xml);
    setTabs((prev) => {
      const updated = prev.map((t) =>
        t.id === activeTabId ? { ...t, xml, modifiedAt: Date.now() } : t
      );
      localStorage.setItem('vdraw_workspace_tabs_v1', JSON.stringify(updated));
      return updated;
    });
  };

  // Rename tab
  const handleRenameTab = (id: string, newTitle: string) => {
    setTabs((prev) => {
      const updated = prev.map((t) => (t.id === id ? { ...t, title: newTitle } : t));
      localStorage.setItem('vdraw_workspace_tabs_v1', JSON.stringify(updated));
      return updated;
    });
    showToast(`Renamed tab to "${newTitle}" ✓`);
  };

  // Handle Switching Tabs (#6) - with live diagram preservation
  const handleSelectTab = async (id: string) => {
    if (id === activeTabId) return;

    // 1. Save the current active tab's live canvas diagram before switching
    const currentDiagramXml = (await editorRef.current?.getCurrentXml()) || currentXml;
    setTabs((prev) => {
      const updated = prev.map((t) =>
        t.id === activeTabId ? { ...t, xml: currentDiagramXml, modifiedAt: Date.now() } : t
      );
      localStorage.setItem('vdraw_workspace_tabs_v1', JSON.stringify(updated));
      return updated;
    });

    // 2. Switch to target tab and load its saved diagram
    const target = tabs.find((t) => t.id === id);
    if (!target) return;
    setActiveTabId(id);
    editorRef.current?.loadXml(target.xml);
    setCurrentXml(target.xml);
  };

  const handleNewTab = async () => {
    // 1. Save the current active tab's live diagram before creating a new tab
    const currentDiagramXml = (await editorRef.current?.getCurrentXml()) || currentXml;
    const newId = 'tab_' + Date.now().toString(36);
    const newTab: DiagramTab = {
      id: newId,
      title: `Diagram ${tabs.length + 1}`,
      xml: DEFAULT_BLANK_XML,
      modifiedAt: Date.now(),
    };
    setTabs((prev) => {
      const updated = prev.map((t) =>
        t.id === activeTabId ? { ...t, xml: currentDiagramXml, modifiedAt: Date.now() } : t
      );
      const withNew = [...updated, newTab];
      localStorage.setItem('vdraw_workspace_tabs_v1', JSON.stringify(withNew));
      return withNew;
    });
    setActiveTabId(newId);
    editorRef.current?.loadXml(DEFAULT_BLANK_XML);
    setCurrentXml(DEFAULT_BLANK_XML);
    showToast(`Created ${newTab.title}`);
  };

  const handleCloseTab = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (tabs.length === 1) return;
    const remaining = tabs.filter((t) => t.id !== id);
    setTabs(remaining);
    localStorage.setItem('vdraw_workspace_tabs_v1', JSON.stringify(remaining));
    if (activeTabId === id) {
      const next = remaining[remaining.length - 1];
      setActiveTabId(next.id);
      editorRef.current?.loadXml(next.xml);
      setCurrentXml(next.xml);
    }
  };

  // Open generated cloud infrastructure in a brand-new tab without losing the original canvas
  const handleOpenInfraInNewTab = async (title: string, xml: string) => {
    const cleanXml = sanitizeAndHealXml(xml, false);

    // 1. Fetch live diagram from the active canvas to guarantee the main canvas is preserved
    const currentDiagramXml = (await editorRef.current?.getCurrentXml()) || currentXml;

    // 2. Save a safety snapshot of the main canvas
    pushUndoState(currentDiagramXml);
    saveDiagramVersion(activeTabId, currentDiagramXml, 'Before Infra Diagram Generation');
    setVersions(getAllVersions());

    // 3. Create the new tab for the infrastructure diagram
    const newId = 'tab_' + Date.now().toString(36);
    const newTab: DiagramTab = {
      id: newId,
      title,
      xml: cleanXml,
      modifiedAt: Date.now(),
    };

    // 4. Update tabs: save the current diagram into active tab, and append the new tab
    setTabs((prev) => {
      const updated = prev.map((t) =>
        t.id === activeTabId ? { ...t, xml: currentDiagramXml, modifiedAt: Date.now() } : t
      );
      const withNew = [...updated, newTab];
      localStorage.setItem('vdraw_workspace_tabs_v1', JSON.stringify(withNew));
      return withNew;
    });

    // 5. Switch to the new tab and load the infrastructure diagram
    setActiveTabId(newId);
    editorRef.current?.loadXml(cleanXml);
    setCurrentXml(cleanXml);
    showToast(`Created new tab "${title}" - Main architecture preserved in Tab 1 ✓`);
  };

  // Append generated infrastructure as an additional page inside the active Draw.io document
  const handleAppendInfraPage = async (title: string, newPageXml: string) => {
    try {
      const currentDiagramXml = (await editorRef.current?.getCurrentXml()) || currentXml;

      // Save a safety snapshot
      pushUndoState(currentDiagramXml);
      saveDiagramVersion(activeTabId, currentDiagramXml, 'Before Infra Page Append');
      setVersions(getAllVersions());

      const multiPageXml = combineDiagramPages(currentDiagramXml, title, newPageXml);
      const cleanXml = sanitizeAndHealXml(multiPageXml, true);
      setCurrentXml(cleanXml);
      editorRef.current?.loadXml(cleanXml);

      // Save multi-page XML in current tab
      setTabs((prev) => {
        const updated = prev.map((t) =>
          t.id === activeTabId ? { ...t, xml: cleanXml, modifiedAt: Date.now() } : t
        );
        localStorage.setItem('vdraw_workspace_tabs_v1', JSON.stringify(updated));
        return updated;
      });
      showToast(`Appended "${title}" as Page 2 in Draw.io document ✓`);
    } catch (e) {
      console.warn('Failed to combine pages, falling back to new tab', e);
      handleOpenInfraInNewTab(title, newPageXml);
    }
  };

  // Push state to undo history
  const pushUndoState = (xml: string) => {
    setUndoStack((prev) => [...prev.slice(-20), xml]);
    setRedoStack([]); // Clear redo upon new action
  };

  // Insert Diagram (From Image AI or Prompt AI)
  const handleInsertDiagram = (xml: string, mode: 'replace' | 'merge' = 'replace') => {
    const cleanXml = sanitizeAndHealXml(xml);
    pushUndoState(currentXml);

    // Save version snapshot before applying (#4)
    saveDiagramVersion(activeTabId, currentXml, 'Before AI Import');
    setVersions(getAllVersions());

    if (mode === 'replace') {
      editorRef.current?.loadXml(cleanXml);
      setCurrentXml(cleanXml);
      showToast('Rendered diagram on canvas');
    } else {
      editorRef.current?.appendXml(cleanXml);
      showToast('Appended diagram below');
    }
  };

  // AI Beautifier & Auto-Layout (#2)
  const handleBeautifyCanvas = async (
    mode: LayoutOptions['mode'] = 'smart-beautify',
    label = 'Auto-Align & Beautify'
  ) => {
    try {
      const xmlToProcess = (await editorRef.current?.getCurrentXml()) || currentXml;
      if (!xmlToProcess || xmlToProcess.length < 200) {
        showToast('Canvas is empty');
        return;
      }

      pushUndoState(xmlToProcess);

      setIsBeautifying(true);
      showToast(`Applying ${label}...`);

      // Save version snapshot before layout change
      saveDiagramVersion(activeTabId, xmlToProcess, `Before ${label}`);
      setVersions(getAllVersions());

      const { xml: cleanedXml } = await beautifyDiagramXml(xmlToProcess, { mode });
      editorRef.current?.loadXml(cleanedXml);
      setCurrentXml(cleanedXml);
      showToast(`${label} applied cleanly!`);
    } catch (err) {
      console.error(err);
      showToast(err instanceof Error ? err.message : 'Layout failed');
    } finally {
      setIsBeautifying(false);
    }
  };

  // Icon Beautifier Handlers (Official Cloud & Infra Stencils)
  const handleInstantIconBeautify = async () => {
    try {
      const xmlToProcess = (await editorRef.current?.getCurrentXml()) || currentXml;
      if (!xmlToProcess || xmlToProcess.length < 200) {
        showToast('Canvas is empty');
        return;
      }

      pushUndoState(xmlToProcess);
      saveDiagramVersion(activeTabId, xmlToProcess, 'Before Icon Beautify');
      setVersions(getAllVersions());

      const result = beautifyIconsInXml(xmlToProcess);
      if (result.updatedCount === 0) {
        showToast('No new cloud/infra components to upgrade');
        return;
      }

      editorRef.current?.loadXml(result.xml);
      setCurrentXml(result.xml);
      showToast(`Icon Beautify: Upgraded ${result.updatedCount} component${result.updatedCount > 1 ? 's' : ''} to official cloud icons!`);
    } catch (err) {
      console.error(err);
      showToast('Failed to apply icon beautification');
    }
  };

  const handleOpenIconModal = async () => {
    try {
      const xmlToProcess = (await editorRef.current?.getCurrentXml()) || currentXml;
      if (!xmlToProcess || xmlToProcess.length < 200) {
        showToast('Canvas is empty');
        return;
      }

      const matches = detectIconMatches(xmlToProcess);
      setDetectedIconMatches(matches);
      setIsIconModalOpen(true);
    } catch (err) {
      console.error(err);
      showToast('Error scanning components for icons');
    }
  };

  const handleSearchWebIcons = async () => {
    try {
      setIsSearchingWebIcons(true);
      const xmlToProcess = (await editorRef.current?.getCurrentXml()) || currentXml;
      const webMatches = await searchWebIcons(xmlToProcess, detectedIconMatches);
      if (webMatches.length === 0) {
        showToast('No additional 3rd-party or SaaS brand logos detected');
        return;
      }

      setDetectedIconMatches((prev) => {
        const existingIds = new Set(prev.map((m) => m.id));
        const newItems = webMatches.filter((m) => !existingIds.has(m.id));
        return [...prev, ...newItems];
      });
      showToast(`Discovered ${webMatches.length} 3rd-party vendor / web icons!`);
    } catch (err) {
      console.error(err);
      showToast('Error searching web for brand logos');
    } finally {
      setIsSearchingWebIcons(false);
    }
  };

  const handleRefreshIconMatches = async (includeMapped: boolean = false) => {
    try {
      setIsRefreshingIcons(true);
      const xmlToProcess = (await editorRef.current?.getCurrentXml()) || currentXml;
      if (!xmlToProcess || xmlToProcess.length < 200) {
        showToast('Canvas is empty');
        return;
      }
      const matches = detectIconMatches(xmlToProcess, {
        forceRescan: true,
        includeMapped,
      });
      setDetectedIconMatches(matches);
      showToast(`Scanned diagram: found ${matches.length} component${matches.length === 1 ? '' : 's'}`);
    } catch (err) {
      console.error(err);
      showToast('Error refreshing icon scan');
    } finally {
      setIsRefreshingIcons(false);
    }
  };

  const handleApplySelectedIcons = async (selectedIds: string[], customMatches?: IconMatchItem[]) => {
    try {
      const xmlToProcess = (await editorRef.current?.getCurrentXml()) || currentXml;
      pushUndoState(xmlToProcess);
      saveDiagramVersion(activeTabId, xmlToProcess, 'Before Icon Beautify');
      setVersions(getAllVersions());

      const matchesToUse = customMatches && customMatches.length > 0 ? customMatches : detectedIconMatches;
      const result = beautifyIconsInXml(xmlToProcess, selectedIds, matchesToUse);
      editorRef.current?.loadXml(result.xml);
      setCurrentXml(result.xml);
      showToast(`Applied official icons to ${result.updatedCount} component${result.updatedCount > 1 ? 's' : ''}!`);
    } catch (err) {
      console.error(err);
      showToast('Failed to apply selected icons');
    }
  };

  // 1-Click Undo Handler
  const handleUndo = () => {
    if (undoStack.length === 0) {
      showToast('Nothing to undo');
      return;
    }
    const previous = undoStack[undoStack.length - 1];
    setUndoStack((prev) => prev.slice(0, prev.length - 1));
    setRedoStack((prev) => [...prev, currentXml]);

    editorRef.current?.loadXml(previous);
    setCurrentXml(previous);
    showToast('Undo: Reverted changes');
  };

  // 1-Click Redo Handler
  const handleRedo = () => {
    if (redoStack.length === 0) {
      showToast('Nothing to redo');
      return;
    }
    const next = redoStack[redoStack.length - 1];
    setRedoStack((prev) => prev.slice(0, prev.length - 1));
    setUndoStack((prev) => [...prev, currentXml]);

    editorRef.current?.loadXml(next);
    setCurrentXml(next);
    showToast('Redo: Restored changes');
  };

  const handleExportXml = async () => {
    try {
      const xml = (await editorRef.current?.getCurrentXml()) || currentXml;
      const activeTab = tabs.find((t) => t.id === activeTabId);
      const cleanTitle = (activeTab?.title || 'vdraw').trim().replace(/[^a-zA-Z0-9_-]/g, '_') || 'vdraw';
      const filename = `${cleanTitle}-${new Date().toISOString().slice(0, 10)}.drawio`;
      const blob = new Blob([xml], { type: 'application/xml;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      showToast(`Downloaded ${filename} to your Downloads folder! ✓`);
    } catch (err) {
      console.error(err);
      showToast('Failed to export XML');
    }
  };

  const handleExportFormat = (format: 'png' | 'svg') => {
    const activeTab = tabs.find((t) => t.id === activeTabId);
    const cleanTitle = (activeTab?.title || 'vdraw').trim().replace(/[^a-zA-Z0-9_-]/g, '_') || 'vdraw';
    const filename = `${cleanTitle}-${new Date().toISOString().slice(0, 10)}.${format}`;
    showToast(`Generating high-resolution ${format.toUpperCase()}...`);
    editorRef.current?.exportDiagram(format, filename);
  };

  // Feature #2: Latency, SLA & Availability Calculator
  const handleOpenSlaCalculator = async () => {
    try {
      const xmlToProcess = (await editorRef.current?.getCurrentXml()) || currentXml;
      const topology = extractTopologyFromXml(xmlToProcess);
      const report = calculateArchitectureSla(topology);
      setSlaReport(report);
      setIsSlaModalOpen(true);
    } catch (err) {
      console.error('Failed to calculate SLA', err);
      showToast('Error calculating SLA and latency profile');
    }
  };

  // Feature #4: Shareable Interactive Standalone HTML Export
  const handleExportStandaloneHtml = async () => {
    setIsExportingHtml(true);
    showToast('Generating standalone interactive architecture viewer...');
    try {
      const xmlToProcess = (await editorRef.current?.getCurrentXml()) || currentXml;
      const topology = extractTopologyFromXml(xmlToProcess);
      const sla = calculateArchitectureSla(topology);
      const svg = (await editorRef.current?.getSvgData()) || '';
      const flows = extractDiagramFlows(xmlToProcess);
      const activeTab = tabs.find((t) => t.id === activeTabId);
      const title = activeTab?.title || 'Architecture Diagram';

      const html = generateStandaloneInteractiveHtml({
        title,
        svgContent:
          svg ||
          `<svg width="900" height="600" viewBox="0 0 900 600" xmlns="http://www.w3.org/2000/svg"><rect width="900" height="600" fill="#f8fafc" rx="12"/><text x="450" y="300" text-anchor="middle" font-family="-apple-system, sans-serif" font-weight="bold" font-size="22" fill="#334155">${title}</text></svg>`,
        topology,
        slaReport: sla,
        presentationFlows: flows,
      });

      const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-interactive.html`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      showToast(`Exported standalone interactive HTML: "${a.download}" ✓`);
    } catch (err) {
      console.error('Failed to export interactive HTML', err);
      showToast('Error generating interactive HTML export');
    } finally {
      setIsExportingHtml(false);
    }
  };

  // Feature: Export Standalone Interactive Presentation HTML Deck
  const handleExportPresentationHtml = async () => {
    setIsExportingHtml(true);
    showToast('Generating Standalone Interactive Presentation HTML...');
    try {
      const xmlToProcess = (await editorRef.current?.getCurrentXml()) || currentXml;
      const topology = extractTopologyFromXml(xmlToProcess);
      const sla = calculateArchitectureSla(topology);
      const svg = (await editorRef.current?.getSvgData()) || '';
      const flows = extractDiagramFlows(xmlToProcess);
      const activeTab = tabs.find((t) => t.id === activeTabId);
      const title = activeTab?.title || 'Architecture Walkthrough';

      const html = generateStandaloneInteractiveHtml({
        title: `${title} — Presentation Deck`,
        svgContent:
          svg ||
          `<svg width="900" height="600" viewBox="0 0 900 600" xmlns="http://www.w3.org/2000/svg"><rect width="900" height="600" fill="#090d16" rx="12"/><text x="450" y="300" text-anchor="middle" font-family="-apple-system, sans-serif" font-weight="bold" font-size="22" fill="#f8fafc">${title}</text></svg>`,
        topology,
        slaReport: sla,
        presentationFlows: flows,
        isPresentationMode: true,
        enablePacketAnimation: true,
      });

      const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-presentation.html`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      showToast(`Exported Standalone Presentation HTML: "${a.download}" ✓`);
    } catch (err) {
      console.error('Failed to export presentation HTML', err);
      showToast('Error generating presentation HTML export');
    } finally {
      setIsExportingHtml(false);
    }
  };

  const handleClearCanvas = () => {
    if (confirm('Clear canvas?')) {
      saveDiagramVersion(activeTabId, currentXml, 'Before Canvas Clear');
      setVersions(getAllVersions());
      editorRef.current?.loadXml(DEFAULT_BLANK_XML);
      setCurrentXml(DEFAULT_BLANK_XML);
      showToast('Canvas cleared');
    }
  };

  const handleClearCache = () => {
    const count = clearDiagramCache();
    showToast(`Cleared ${count} cached diagram(s)`);
  };

  // Feature #1: Architecture Security & Resilience Audit
  const handleAuditDiagram = async () => {
    try {
      const xmlToProcess = (await editorRef.current?.getCurrentXml()) || currentXml;
      if (!xmlToProcess || xmlToProcess.length < 200) {
        showToast('Canvas is empty');
        return;
      }
      setIsAuditing(true);
      setIsAuditDrawerOpen(true);
      const result = await auditArchitectureDiagram(xmlToProcess);
      setAuditResult(result);
      showToast(`Audit complete: Score ${result.overallScore}/100`);
    } catch (err) {
      console.error(err);
      showToast('Audit failed');
    } finally {
      setIsAuditing(false);
    }
  };

  // Feature #2: Diagram Copilot Apply
  const handleCopilotApply = (newXml: string, summary: string) => {
    pushUndoState(currentXml);
    saveDiagramVersion(activeTabId, currentXml, `Copilot: ${summary.slice(0, 30)}`);
    setVersions(getAllVersions());
    editorRef.current?.loadXml(newXml);
    setCurrentXml(newXml);
    showToast(`Copilot applied: ${summary}`);
  };

  // Feature #6: Tech Spec & ADR Document Generator
  const handleGenerateTechSpec = async () => {
    try {
      const xmlToProcess = (await editorRef.current?.getCurrentXml()) || currentXml;
      if (!xmlToProcess || xmlToProcess.length < 200) {
        showToast('Canvas is empty');
        return;
      }
      setIsGeneratingSpec(true);
      setIsTechSpecOpen(true);
      const doc = await generateTechSpecDocument(xmlToProcess);
      setTechSpecDoc(doc);
      showToast('Architecture Spec & ADR generated!');
    } catch (err) {
      console.error(err);
      showToast('Failed to generate spec');
    } finally {
      setIsGeneratingSpec(false);
    }
  };

  // Feature #1: Auto-Fix Finding in Audit Drawer (Surgical In-Place Remediation)
  const handleAutoFixAuditFinding = async (finding: SecurityFinding) => {
    try {
      const xmlToProcess = (await editorRef.current?.getCurrentXml()) || currentXml;
      showToast(`Auto-fixing ${finding.title}...`);

      // 1. First attempt surgical in-place auto-fix (zero layout repainting, zero color alterations)
      const surgicalFix = applySurgicalAuditAutoFix(xmlToProcess, finding);
      let newXml = surgicalFix.xml;
      let explanation = surgicalFix.explanation;

      // 2. Fallback to Copilot only if surgical edit was not applicable
      if (newXml === xmlToProcess) {
        const prompt = `Auto-fix architecture finding: ${finding.title}. Remediate: ${finding.recommendation}. Affected components: ${finding.affectedComponents.join(', ')}. Ensure the new component is inserted and cleanly connected without crossing lines.`;
        const copilotRes = await modifyDiagramWithCopilot(xmlToProcess, prompt);
        newXml = copilotRes.xml;
        explanation = copilotRes.explanation;
      }

      pushUndoState(currentXml);
      saveDiagramVersion(activeTabId, currentXml, `Auto-Fix: ${finding.title}`);
      setVersions(getAllVersions());
      editorRef.current?.loadXml(newXml);
      setCurrentXml(newXml);
      showToast(`Auto-Fix applied: ${explanation.slice(0, 50)}`);

      // Automatically re-run deterministic rule-based audit on fixed architecture
      setIsAuditing(true);
      const updatedAudit = await auditArchitectureDiagram(newXml);
      setAuditResult(updatedAudit);
      setIsAuditing(false);
    } catch (err) {
      console.error(err);
      showToast('Auto-Fix failed');
      setIsAuditing(false);
    }
  };

  // Data Flow Step Labels (Auto-Number, Manual Badge, Clear)
  const handleApplyFlowLabelsXml = (newXml: string, message: string) => {
    if (newXml && newXml !== currentXml) {
      setUndoStack((prev) => [...prev.slice(-20), currentXml]);
      setRedoStack([]);
      setCurrentXml(newXml);
      editorRef.current?.loadXml(newXml);
    }
    showToast(message);
  };

  const handleQuickAutoNumberFlowSteps = async () => {
    const activeXml = (await editorRef.current?.getCurrentXml()) || currentXml;
    const res = autoNumberFlowSteps(activeXml, { styleKind: 'circle', color: 'blue' });
    if (res.stepCount === 0) {
      showToast('No connected arrows found on canvas to number.');
      return;
    }
    handleApplyFlowLabelsXml(
      res.xml,
      `Auto-numbered ${res.stepCount} data flow step${res.stepCount > 1 ? 's' : ''} ✓`
    );
  };

  const handleQuickClearFlowStepLabels = async () => {
    const activeXml = (await editorRef.current?.getCurrentXml()) || currentXml;
    const res = clearFlowStepLabels(activeXml);
    if (res.removedCount === 0) {
      showToast('No flow step labels found to clear.');
      return;
    }
    handleApplyFlowLabelsXml(
      res.xml,
      `Cleared ${res.removedCount} flow step label${res.removedCount > 1 ? 's' : ''} ✓`
    );
  };

  // Feature #6: Traffic Flow Simulator
  const handleToggleTrafficSimulation = async (
    targetMode?: SimulationMode,
    targetNodeId?: string,
    targetRate?: FlowRate,
    toggleBadges?: boolean,
    newMetrics?: Record<string, CustomEdgeMetric>,
    toggleWhatIfSurge?: boolean
  ) => {
    let baseXml = trafficSimBaseXml;
    if (!baseXml) {
      baseXml = (await editorRef.current?.getCurrentXml()) || currentXml;
      if (!baseXml || baseXml.length < 200) {
        showToast('Canvas is empty');
        return;
      }
      setTrafficSimBaseXml(baseXml);
    }

    if (
      isSimulatingTraffic &&
      targetMode === undefined &&
      targetNodeId === undefined &&
      targetRate === undefined &&
      toggleBadges === undefined &&
      newMetrics === undefined &&
      toggleWhatIfSurge === undefined
    ) {
      handleStopTrafficSimulation();
      return;
    }

    // Synchronize mode and rate seamlessly
    let m = simulationMode;
    let rate = trafficFlowRate;

    if (targetMode !== undefined) {
      m = targetMode;
      rate = targetMode === 'surge' ? 'high' : targetMode === 'cache_hit' ? 'medium' : 'low';
    } else if (targetRate !== undefined) {
      rate = targetRate;
      m = targetRate === 'high' ? 'surge' : targetRate === 'medium' ? 'cache_hit' : 'nominal';
    }

    const nId = targetNodeId !== undefined ? targetNodeId : trafficSelectedNodeId;
    const badges = toggleBadges !== undefined ? toggleBadges : trafficShowBadges;
    const metrics = newMetrics !== undefined ? newMetrics : trafficCustomMetrics;
    const whatIf = toggleWhatIfSurge !== undefined ? toggleWhatIfSurge : trafficIsWhatIfSurge;

    setSimulationMode(m);
    setTrafficFlowRate(rate);
    if (targetNodeId !== undefined) setTrafficSelectedNodeId(nId);
    if (toggleBadges !== undefined) setTrafficShowBadges(badges);
    if (newMetrics !== undefined) setTrafficCustomMetrics(metrics);
    if (toggleWhatIfSurge !== undefined) setTrafficIsWhatIfSurge(whatIf);

    const animatedXml = applyAdvancedTrafficSimulation(baseXml, {
      mode: m,
      selectedNodeId: nId,
      flowRate: rate,
      showBadges: badges,
      customMetrics: metrics,
      isWhatIfSurge: whatIf,
      enablePackets: trafficEnablePackets,
    });

    editorRef.current?.loadXml(animatedXml);
    setCurrentXml(animatedXml);
    setIsSimulatingTraffic(true);
    if (toggleWhatIfSurge) {
      showToast('What-If Surge: Analyzing downstream throughput bottlenecks...');
    } else if (nId && nId !== 'all') {
      showToast(`Tracing isolated flow for selected component`);
    } else {
      showToast(`Simulating ${m.toUpperCase()} traffic flow (${rate.toUpperCase()} rate)`);
    }
  };

  const handleStopTrafficSimulation = async () => {
    const baseToRestore = trafficSimBaseXml || (await editorRef.current?.getCurrentXml()) || currentXml;
    const cleanXml = disableTrafficSimulation(baseToRestore);
    editorRef.current?.loadXml(cleanXml);
    setCurrentXml(cleanXml);
    setIsSimulatingTraffic(false);
    setTrafficSimBaseXml('');
    setTrafficSelectedNodeId('all');
    setTrafficIsWhatIfSurge(false);
    showToast('Traffic simulation stopped');
  };

  const surgeBottlenecks = useMemo(() => {
    if (!trafficIsWhatIfSurge) return [];
    return evaluateSurgeBottlenecks(trafficSimBaseXml || currentXml, trafficCustomMetrics);
  }, [trafficIsWhatIfSurge, trafficSimBaseXml, currentXml, trafficCustomMetrics]);

  // Feature #1: Chaos Engineering Blast Radius
  const topologyNodes = useMemo(() => {
    const topo = extractTopologyFromXml(currentXml);
    return topo.nodes.filter(
      (n) => !n.isContainer && n.type !== 'container' && n.label.trim().length > 0
    );
  }, [currentXml]);

  const handleStartChaos = async (targetId?: string) => {
    const xmlToProcess = (await editorRef.current?.getCurrentXml()) || currentXml;
    const allNodes = extractTopologyFromXml(xmlToProcess).nodes;
    const candidateNodes = allNodes.filter(
      (n) => !n.isContainer && n.type !== 'container' && n.label.trim().length > 0
    );
    if (candidateNodes.length === 0) {
      showToast('Canvas has no components to test');
      return;
    }

    const target =
      targetId ||
      candidateNodes.find((n) => n.type === 'database')?.id ||
      candidateNodes.find((n) => n.type === 'service')?.id ||
      candidateNodes[0].id;
    setChaosTargetNodeId(target);

    try {
      const result = simulateBlastRadius(xmlToProcess, target);
      setChaosResult(result);
      const chaosXml = applyChaosStyling(xmlToProcess, result);
      editorRef.current?.loadXml(chaosXml);
      setCurrentXml(chaosXml);
      setIsChaosActive(true);
      showToast(`Chaos Injected: [${result.failedNode.label}] Outage!`);
    } catch (err) {
      console.error(err);
      showToast('Chaos simulation failed');
    }
  };

  const handleSelectChaosTarget = async (nodeId: string) => {
    setChaosTargetNodeId(nodeId);
    handleStartChaos(nodeId);
  };

  const handleStopChaos = async () => {
    const xmlToProcess = (await editorRef.current?.getCurrentXml()) || currentXml;
    const cleanXml = resetChaosStyling(xmlToProcess);
    editorRef.current?.loadXml(cleanXml);
    setCurrentXml(cleanXml);
    setIsChaosActive(false);
    setChaosResult(null);
    showToast('Chaos Monkey stopped. System restored.');
  };

  // Conditional Canvas Heatmaps (Cost / Latency / Security)
  const handleApplyHeatmap = async (mode: HeatmapMode) => {
    const baseXml = heatmapBaseXml || (await editorRef.current?.getCurrentXml()) || currentXml;
    if (!baseXml || baseXml.length < 150) {
      showToast('Canvas is empty. Add components to view a heatmap.');
      return;
    }
    const result = generateCanvasHeatmap(baseXml, mode);
    if (result.scores.length === 0) {
      showToast('No scorable components found on canvas.');
      return;
    }
    if (!heatmapBaseXml) {
      setHeatmapBaseXml(baseXml);
    }
    setActiveHeatmapMode(mode);
    setHeatmapResult(result);
    editorRef.current?.loadXml(result.heatmapXml);
    setCurrentXml(result.heatmapXml);
    showToast(result.summary);
  };

  const handleClearHeatmap = () => {
    if (heatmapBaseXml) {
      editorRef.current?.loadXml(heatmapBaseXml);
      setCurrentXml(heatmapBaseXml);
    }
    setActiveHeatmapMode(null);
    setHeatmapBaseXml(null);
    setHeatmapResult(null);
    showToast('Heatmap cleared. Original diagram colors restored.');
  };

  // 1-Click Architectural Pattern Injector
  const handleInjectPattern = async (patternId: PatternId) => {
    const baseXml = (await editorRef.current?.getCurrentXml()) || currentXml;
    pushUndoState(baseXml);
    const { xml: updated, addedLabel } = injectArchitecturalPattern(baseXml, patternId);
    editorRef.current?.loadXml(updated);
    setCurrentXml(updated);
    setTabs((prev) => {
      const next = prev.map((t) => (t.id === activeTabId ? { ...t, xml: updated, modifiedAt: Date.now() } : t));
      localStorage.setItem('vdraw_workspace_tabs_v1', JSON.stringify(next));
      return next;
    });
    setIsPatternInjectorOpen(false);
    showToast(`Injected [${addedLabel}] onto canvas ✓`);
  };

  // Step-by-Step Request Debugger
  const handleStartRequestDebugger = async () => {
    const baseXml = (await editorRef.current?.getCurrentXml()) || currentXml;
    const trace = traceRequestHops(baseXml);
    if (trace.hops.length === 0) {
      showToast('Canvas has no components to trace.');
      return;
    }
    setDebugBaseXml(baseXml);
    setDebugHops(trace.hops);
    setDebugHopIndex(0);
    const highlighted = highlightDebugHopXml(baseXml, trace.hops[0].nodeId);
    editorRef.current?.loadXml(highlighted);
    setCurrentXml(highlighted);
    showToast(`Request Debugger started (${trace.hops.length} hops, ${trace.totalP95Ms}ms P95)`);
  };

  const handleStepRequestDebugger = (nextIdx: number) => {
    if (!debugBaseXml || nextIdx < 0 || nextIdx >= debugHops.length) return;
    setDebugHopIndex(nextIdx);
    const highlighted = highlightDebugHopXml(debugBaseXml, debugHops[nextIdx].nodeId);
    editorRef.current?.loadXml(highlighted);
    setCurrentXml(highlighted);
  };

  const handleStopRequestDebugger = () => {
    if (debugBaseXml) {
      editorRef.current?.loadXml(debugBaseXml);
      setCurrentXml(debugBaseXml);
    }
    setDebugHops([]);
    setDebugHopIndex(0);
    setDebugBaseXml(null);
    showToast('Exited Request Debugger.');
  };

  // Feature #5: Presentation & Architecture Walkthrough Mode
  const handleStartPresentation = async () => {
    let xmlToProcess = currentXml;
    if (!xmlToProcess || xmlToProcess.length < 200) {
      xmlToProcess = (await editorRef.current?.getCurrentXml()) || currentXml;
    }
    if (!xmlToProcess || xmlToProcess.length < 150) {
      showToast('Canvas is empty. Add components to present.');
      return;
    }
    setPresentationBaseXml(xmlToProcess);
    setIsPresentationActive(true);
    showToast('Starting Architecture Walkthrough Mode');
  };

  const handlePresentationFocus = (
    nodeIds: string[],
    isOverview?: boolean,
    flowIntensity?: FlowRate,
    isFlow?: boolean
  ) => {
    const base = presentationBaseXml || currentXml;
    if (!base || base.length < 50) return;
    let spotlightXml: string;
    if (isFlow) {
      spotlightXml = applyPresentationFlowSpotlight(base, nodeIds, flowIntensity || 'medium', isOverview);
    } else {
      spotlightXml = applyPresentationSpotlight(base, nodeIds, isOverview);
    }
    editorRef.current?.loadXml(spotlightXml);
  };

  const handleStopPresentation = async () => {
    if (presentationBaseXml) {
      editorRef.current?.loadXml(presentationBaseXml);
      setCurrentXml(presentationBaseXml);
      setPresentationBaseXml('');
    }
    setIsPresentationActive(false);
    showToast('Exited Walkthrough Mode. Canvas restored.');
  };

  // Listen for programmatic requests to open the Settings & Credentials modal
  useEffect(() => {
    const handleOpenSettings = (e: Event) => {
      const customEvent = e as CustomEvent<{ reason?: string }>;
      setSettingsReason(customEvent.detail?.reason);
      setIsSettingsOpen(true);
    };
    window.addEventListener(SETTINGS_OPEN_EVENT, handleOpenSettings);
    return () => window.removeEventListener(SETTINGS_OPEN_EVENT, handleOpenSettings);
  }, []);

  // Global Keyboard Shortcuts (Cmd+K, Cmd+S, Cmd+Z, Cmd+Shift+Z) (#2)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      const isInput =
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);

      // Cmd+K / Ctrl+K
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsCommandPaletteOpen((prev) => !prev);
        return;
      }

      // Cmd+S / Ctrl+S (Save .drawio)
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        handleExportXml();
        return;
      }

      if (isInput) return;

      // Cmd+Shift+Z / Cmd+Y (Redo)
      if (
        (e.metaKey || e.ctrlKey) &&
        ((e.shiftKey && e.key.toLowerCase() === 'z') || e.key.toLowerCase() === 'y')
      ) {
        e.preventDefault();
        handleRedo();
        return;
      }

      // Cmd+Z (Undo)
      if ((e.metaKey || e.ctrlKey) && !e.shiftKey && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        handleUndo();
        return;
      }

      // Cmd+L (Architecture Lenses Studio)
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'l') {
        e.preventDefault();
        setIsLensesModalOpen(true);
        return;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [currentXml, undoStack, redoStack, activeTabId]);

  // Command Palette Items (#2)
  const commandItems: CommandItem[] = useMemo(() => [
    {
      id: 'cmd_ai_settings',
      title: 'AI Settings & Credentials',
      subtitle: 'Configure Google Gemini API key or team proxy with client-side AES-256-GCM encryption',
      category: 'AI & Analysis',
      icon: <Settings className="w-4 h-4 text-amber-500" />,
      action: () => setIsSettingsOpen(true),
    },
    {
      id: 'cmd_explain_architecture',
      title: 'Explain Architecture',
      subtitle: 'Analyze end-to-end data flow and inbound/outbound dependencies of each node',
      category: 'AI & Analysis',
      icon: <Network className="w-4 h-4 text-orange-500" />,
      action: () => setIsExplainModalOpen(true),
    },
    {
      id: 'cmd_ask_architecture',
      title: 'Ask Architecture (Guardrailed Q&A)',
      subtitle: 'Interactive Q&A bounded strictly to architecture components and data flows',
      category: 'AI & Analysis',
      icon: <Bot className="w-4 h-4 text-emerald-500" />,
      action: () => setIsAskModalOpen(true),
    },
    {
      id: 'cmd_reverse_prompt',
      title: 'Architecture → AI Prompt (Reverse Prompt)',
      subtitle: 'Extract reproducible AI prompt, RFC specification & Mermaid flow from canvas',
      category: 'AI & Analysis',
      icon: <Sparkles className="w-4 h-4 text-purple-600" />,
      action: () => setIsReversePromptOpen(true),
    },
    {
      id: 'cmd_audit',
      title: 'Run Security & SOLID Audit',
      subtitle: 'Zero-Trust, SPOF, and Well-Architected Framework Linter',
      category: 'AI & Analysis',
      icon: <ShieldCheck className="w-4 h-4 text-rose-500" />,
      action: handleAuditDiagram,
    },
    {
      id: 'cmd_cost_estimate',
      title: 'Estimate Cloud Cost & FinOps Savings',
      subtitle: 'AWS, GCP, Azure retail pricing breakdown & budget optimization',
      category: 'AI & Analysis',
      icon: <Coins className="w-4 h-4 text-emerald-500" />,
      action: async () => {
        const xml = (await editorRef.current?.getCurrentXml()) || currentXml;
        setCurrentXml(xml);
        setIsCostModalOpen(true);
      },
    },
    {
      id: 'cmd_chaos_simulation',
      title: 'Chaos Monkey & Blast Radius Simulator',
      subtitle: 'Inject component outages to test cascading failure resilience',
      category: 'Simulation & IaC',
      icon: <Flame className="w-4 h-4 text-rose-500" />,
      action: () => handleStartChaos(),
    },
    {
      id: 'cmd_threat_model',
      title: 'STRIDE Threat Modeling & Attack Surface',
      subtitle: 'Analyze Spoofing, Tampering, Info Disclosure, and DoS vectors',
      category: 'AI & Analysis',
      icon: <Radar className="w-4 h-4 text-purple-600" />,
      action: () => setIsThreatModelOpen(true),
    },
    {
      id: 'cmd_presentation_mode',
      title: 'Interactive Presentation Walkthrough',
      subtitle: 'Step-by-step architecture presentation slide deck',
      category: 'Documentation',
      icon: <Presentation className="w-4 h-4 text-amber-500" />,
      action: () => handleStartPresentation(),
    },
    {
      id: 'cmd_free_draw',
      title: 'Freehand Drawing & Laser Pointer (Excalidraw Mode)',
      subtitle: 'Sketch, annotate, and highlight freely over the canvas or guide audience with laser pointer',
      category: 'Documentation',
      icon: <PenTool className="w-4 h-4 text-indigo-500" />,
      action: () => setIsFreeDrawActive((prev) => !prev),
    },
    {
      id: 'cmd_sticky_note',
      title: 'Drop Sticky Note',
      subtitle: 'Add color-coded architecture review notes and comments to the canvas',
      category: 'Documentation',
      icon: <StickyNote className="w-4 h-4 text-amber-500" />,
      action: () => handleAddStickyNote(STICKY_COLORS[0]),
    },
    {
      id: 'cmd_sql_erd',
      title: 'Database Schema to ERD Visualizer',
      subtitle: 'Import SQL DDL or Prisma schema into Entity Relationship Diagrams',
      category: 'Simulation & IaC',
      icon: <Table className="w-4 h-4 text-emerald-500" />,
      action: () => setIsSqlErdOpen(true),
    },
    {
      id: 'cmd_sla_latency',
      title: 'Latency, SLA & Availability Calculator',
      subtitle: 'Calculate composite uptime, downtime budget & critical latency bottlenecks',
      category: 'AI & Analysis',
      icon: <Timer className="w-4 h-4 text-teal-500" />,
      action: handleOpenSlaCalculator,
    },
    {
      id: 'cmd_export_html',
      title: 'Export Standalone Interactive HTML',
      subtitle: 'Self-contained offline viewer with pan, zoom, search & inspector',
      category: 'Documentation',
      icon: <Globe className="w-4 h-4 text-orange-500" />,
      action: handleExportStandaloneHtml,
    },
    {
      id: 'cmd_export_presentation',
      title: 'Export Standalone Interactive Presentation HTML Deck',
      subtitle: 'Self-contained offline presentation slide deck with packet animations & speaker notes',
      category: 'Documentation',
      icon: <Presentation className="w-4 h-4 text-amber-500" />,
      action: handleExportPresentationHtml,
    },
    {
      id: 'cmd_editorial_svg',
      title: 'Editorial Architecture Card (diagram-design)',
      subtitle: 'Generate publication-ready editorial SVG with hairline borders and zero drop shadows',
      category: 'Documentation',
      icon: <Sparkles className="w-4 h-4 text-orange-500" />,
      action: () => setIsEditorialSvgOpen(true),
    },
    {
      id: 'cmd_autofix_flow',
      title: 'Simulate Request Traffic Flow',
      subtitle: 'Live animated SVG pulse visualization across components',
      category: 'Simulation & IaC',
      icon: <Activity className="w-4 h-4 text-emerald-500" />,
      action: () => handleToggleTrafficSimulation(),
    },
    {
      id: 'cmd_flow_labels',
      title: 'Data Flow Step Labels (Auto-Number & Badges)',
      subtitle: 'Attach 1, 2, 3 circles or pill labels to arrows and canvas',
      category: 'Simulation & IaC',
      icon: <ListOrdered className="w-4 h-4 text-blue-600" />,
      action: async () => {
        const xml = (await editorRef.current?.getCurrentXml()) || currentXml;
        setCurrentXml(xml);
        setIsFlowLabelsModalOpen(true);
      },
    },
    {
      id: 'cmd_auto_number_steps',
      title: 'Auto-Number Flow Steps (1-Click)',
      subtitle: 'Automatically number data flow arrows from entry points to sinks',
      category: 'Simulation & IaC',
      icon: <ListOrdered className="w-4 h-4 text-indigo-600" />,
      action: () => handleQuickAutoNumberFlowSteps(),
    },
    {
      id: 'cmd_clear_step_labels',
      title: 'Clear Flow Step Labels',
      subtitle: 'Remove all numbered step badges from canvas',
      category: 'Simulation & IaC',
      icon: <Trash2 className="w-4 h-4 text-rose-500" />,
      action: () => handleQuickClearFlowStepLabels(),
    },
    {
      id: 'cmd_reverse_iac',
      title: 'Reverse IaC: Code to Architecture Diagram',
      subtitle: 'Import Terraform HCL, Docker Compose, or Kubernetes YAML',
      category: 'Simulation & IaC',
      icon: <FileInput className="w-4 h-4 text-[#f08705]" />,
      action: () => setIsReverseIacOpen(true),
    },
    {
      id: 'cmd_architecture_lenses',
      title: 'Architecture Lens Studio (20 Diagrams)',
      subtitle: 'Project active diagram into C4 Level 1/2, Sequence, ERD, Network, or Threat Model',
      category: 'Architecture Lenses',
      shortcut: '⌘L',
      icon: <Sparkles className="w-4 h-4 text-indigo-500" />,
      action: async () => {
        const xml = (await editorRef.current?.getCurrentXml()) || currentXml;
        setCurrentXml(xml);
        setIsLensesModalOpen(true);
      },
    },
    {
      id: 'cmd_generate_infra',
      title: 'Generate Cloud Infrastructure (AWS / GCP / Azure)',
      subtitle: 'Compile logical architecture into production cloud infrastructure with VPC, Multi-AZ & subnets',
      category: 'Simulation & IaC',
      icon: <Server className="w-4 h-4 text-orange-500" />,
      action: async () => {
        const xml = (await editorRef.current?.getCurrentXml()) || currentXml;
        setCurrentXml(xml);
        setIsGenerateInfraOpen(true);
      },
    },
    {
      id: 'cmd_conversational_draw',
      title: 'Conversational Draw (Chat to Edit)',
      subtitle: 'Modify & evolve architecture diagram using natural language',
      category: 'AI & Analysis',
      icon: <MessagesSquare className="w-4 h-4 text-amber-500" />,
      action: () => setIsCopilotBarOpen((prev) => !prev),
    },
    {
      id: 'cmd_beautify',
      title: 'Auto-Align & Clean Layout',
      subtitle: 'Enforce orthogonal routing & neat spacing',
      category: 'AI & Analysis',
      icon: <Sparkles className="w-4 h-4 text-indigo-500" />,
      action: handleBeautifyCanvas,
    },
    {
      id: 'cmd_icon_beautify_instant',
      title: 'Icon Beautifier: Instant Auto-Upgrade',
      subtitle: 'Detect & replace generic boxes with official AWS, GCP, Azure, K8s & DB icons',
      category: 'AI & Analysis',
      icon: <Sparkles className="w-4 h-4 text-purple-500" />,
      action: handleInstantIconBeautify,
    },
    {
      id: 'cmd_icon_beautify_preview',
      title: 'Icon Beautifier: Preview & Select Icons',
      subtitle: 'Review matched cloud components and toggle selections before applying',
      category: 'AI & Analysis',
      icon: <Layers className="w-4 h-4 text-indigo-500" />,
      action: handleOpenIconModal,
    },
    {
      id: 'cmd_tech_spec',
      title: 'Generate Architecture Spec & ADR',
      subtitle: 'Export markdown documentation for Notion, Confluence, and GitHub',
      category: 'Documentation',
      icon: <FileText className="w-4 h-4 text-indigo-500" />,
      action: handleGenerateTechSpec,
    },
    {
      id: 'cmd_prompt',
      title: 'Prompt to Architecture',
      subtitle: 'Generate full architecture flowcharts from text descriptions',
      category: 'AI & Analysis',
      icon: <Wand2 className="w-4 h-4 text-[#f08705]" />,
      action: () => setIsPromptModalOpen(true),
    },
    {
      id: 'cmd_upload',
      title: 'Upload Diagram Image / Screenshot',
      subtitle: 'Vision AI extracts shapes and connectors',
      category: 'AI & Analysis',
      icon: <Upload className="w-4 h-4 text-indigo-500" />,
      action: () => setIsImageModalOpen(true),
    },
    {
      id: 'cmd_export_code',
      title: 'Export to Terraform & Mermaid.js',
      subtitle: 'Generate Infrastructure as Code (HCL & Compose)',
      category: 'Simulation & IaC',
      icon: <FileOutput className="w-4 h-4 text-indigo-500" />,
      action: () => setIsExportCodeOpen(true),
    },
    {
      id: 'cmd_history',
      title: 'Version & Revision History',
      subtitle: 'Restore previous diagram snapshots',
      category: 'History',
      icon: <History className="w-4 h-4 text-emerald-500" />,
      action: () => setIsVersionHistoryOpen(true),
    },
    {
      id: 'cmd_save',
      title: 'Save .drawio File',
      subtitle: 'Download XML diagram file',
      category: 'Canvas & Export',
      shortcut: '⌘S',
      icon: <Download className="w-4 h-4 text-slate-700" />,
      action: handleExportXml,
    },
    {
      id: 'cmd_png',
      title: 'Export High-Resolution PNG',
      subtitle: 'Download 2x retina PNG to Downloads folder',
      category: 'Canvas & Export',
      icon: <ImageIcon className="w-4 h-4 text-slate-700" />,
      action: () => handleExportFormat('png'),
    },
    {
      id: 'cmd_new_tab',
      title: 'Create New Diagram Tab',
      subtitle: 'Open an independent boundless canvas tab',
      category: 'Canvas & Export',
      icon: <Plus className="w-4 h-4 text-[#f08705]" />,
      action: handleNewTab,
    },
    {
      id: 'cmd_undo',
      title: 'Undo Last Action',
      subtitle: 'Revert last change',
      category: 'Canvas & Export',
      shortcut: '⌘Z',
      icon: <Undo2 className="w-4 h-4 text-amber-600" />,
      action: handleUndo,
    },
    {
      id: 'cmd_redo',
      title: 'Redo Undone Action',
      subtitle: 'Re-apply changes',
      category: 'Canvas & Export',
      shortcut: '⇧⌘Z',
      icon: <Redo2 className="w-4 h-4 text-emerald-600" />,
      action: handleRedo,
    },
    {
      id: 'cmd_clear_cache',
      title: 'Clear AI Cache',
      subtitle: 'Wipe cached SHA-256 vision hashes',
      category: 'Canvas & Export',
      icon: <Trash2 className="w-4 h-4 text-rose-500" />,
      action: handleClearCache,
    },
    {
      id: 'cmd_clear_canvas',
      title: 'Clear Canvas',
      subtitle: 'Reset active diagram to blank',
      category: 'Canvas & Export',
      icon: <RotateCcw className="w-4 h-4 text-rose-500" />,
      action: handleClearCanvas,
    },
  ], [currentXml, isSimulatingTraffic, simulationMode, activeTabId]);

  return (
    <div
      style={{
        height: '100vh',
        maxHeight: '100vh',
        width: '100%',
      }}
      className="flex flex-col flex-1 h-screen w-full overflow-hidden bg-[#fbfbfb] font-sans antialiased text-[#333333]"
    >
      {/* Top Professional Header Bar */}
      <header
        style={{ height: '64px', minHeight: '64px', display: 'flex', alignItems: 'center' }}
        className={`h-16 bg-[#fbfbfb] border-b border-[#e5e5e5] px-3 flex items-center justify-between relative z-30 select-none shrink-0 transition-all duration-300 ${
          isPresentationActive ? 'hidden' : ''
        }`}
      >
        {/* Left: vish.al Prominent Brand Logo + Integrated Workspace Tabs */}
        <div className="flex items-center gap-2.5 min-w-0 shrink-0">
          {/* Prominent Brand Logo */}
          <div className="flex items-center gap-2.5 cursor-pointer group select-none shrink-0" title="vish.al — Intelligent Architecture Studio">
            <div className="h-12 w-auto p-1 bg-[#101012] rounded-xl border border-slate-800 shadow-xs flex items-center justify-center overflow-hidden shrink-0">
              <img
                src="/logo.jpg"
                onError={(e) => { (e.currentTarget as HTMLImageElement).src = APP_LOGO_BASE64; }}
                alt="vish.al"
                className="h-full w-auto max-h-[44px] object-contain transition-transform group-hover:scale-105"
              />
            </div>
            <div className="flex flex-col justify-center">
              <div className="flex items-center text-xl font-black tracking-tight text-slate-900 leading-none">
                <span>vish</span>
                <span className="text-[#f08705] flex items-center">
                  .al
                  <span className="relative flex items-center justify-center ml-1">
                    <Sparkles className="w-3.5 h-3.5 text-[#f08705] animate-pulse drop-shadow-[0_0_8px_rgba(240,135,5,0.7)]" />
                    <span className="absolute -top-0.5 -right-0.5 w-1.5 h-1.5 rounded-full bg-amber-400 animate-ping" />
                  </span>
                </span>
              </div>
              <span className="hidden xl:inline text-[9px] font-bold text-slate-400 tracking-wider uppercase mt-0.5 leading-tight whitespace-nowrap">
                Intelligent Architecture Studio
              </span>
            </div>
          </div>

          <div className="w-[1px] h-8 bg-slate-200 mx-0.5 hidden sm:block shrink-0" />

          {/* Integrated Workspace Tabs (Renamable & Persistent) */}
          <WorkspaceTabs
            tabs={tabs}
            activeTabId={activeTabId}
            onSelectTab={handleSelectTab}
            onNewTab={handleNewTab}
            onCloseTab={handleCloseTab}
            onRenameTab={handleRenameTab}
            className="max-w-[130px] sm:max-w-[170px] xl:max-w-[240px]"
          />

          {/* Real-time Auto-save Badge */}
          <div
            className="hidden lg:flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200/80 text-[10px] font-semibold text-emerald-700 select-none shadow-2xs shrink-0"
            title="Auto-saved to local browser storage in real time"
          >
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
            <span className="hidden xl:inline">Auto-saved</span>
          </div>
        </div>

        {/* Right: Grouped Sub-Menus & Actions */}
        <div ref={subMenuRef} className="flex items-center gap-1 xl:gap-1.5 text-[11px] shrink-0 relative z-30">
          {/* Undo Button */}
          {undoStack.length > 0 && (
            <button
              type="button"
              onClick={handleUndo}
              title="Undo last change (⌘Z)"
              className="flex items-center gap-1 p-1.5 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 rounded-[5px] text-[11px] font-semibold transition-all animate-in fade-in duration-150 cursor-pointer"
            >
              <Undo2 className="w-3.5 h-3.5 text-amber-600" />
            </button>
          )}

          {/* Redo Button */}
          {redoStack.length > 0 && (
            <button
              type="button"
              onClick={handleRedo}
              title="Redo undone change (⇧⌘Z)"
              className="flex items-center gap-1 p-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-[5px] text-[11px] font-semibold transition-all animate-in fade-in duration-150 cursor-pointer"
            >
              <Redo2 className="w-3.5 h-3.5 text-emerald-600" />
            </button>
          )}

          {/* Group 1: AI (Upload, Conversational, Prompt) with gif/motion */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setOpenSubMenu(openSubMenu === 'ai' ? null : 'ai')}
              className={`relative flex items-center gap-1 px-2 py-1 rounded-[5px] text-[11px] font-bold transition-all border cursor-pointer ${openSubMenu === 'ai'
                  ? 'bg-gradient-to-r from-orange-500 to-amber-500 text-white border-transparent shadow-xs ring-1 ring-orange-300'
                  : 'bg-gradient-to-r from-orange-50 via-amber-50/60 to-indigo-50/60 hover:from-orange-100 hover:to-indigo-100 text-slate-800 border-orange-200/90 shadow-2xs'
                }`}
              title="AI Studio: Vision Upload, Prompt to Architecture, Conversational Draw"
            >
              <div className="relative flex items-center justify-center">
                <Sparkles className={`w-3.5 h-3.5 ${openSubMenu === 'ai' ? 'text-white' : 'text-[#f08705]'} animate-pulse`} />
                <span className="absolute -top-1 -right-1 flex h-1.5 w-1.5">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-orange-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-orange-500"></span>
                </span>
              </div>
              <span className="tracking-tight">AI</span>
              <ChevronDown
                className={`w-3 h-3 transition-transform duration-150 ${openSubMenu === 'ai' ? 'rotate-180 text-white' : 'text-slate-400'
                  }`}
              />
            </button>

            {openSubMenu === 'ai' && (
              <div className="absolute right-0 mt-1.5 w-80 bg-white/95 backdrop-blur-md rounded-xl border border-slate-200 shadow-2xl py-1.5 z-50 animate-in fade-in zoom-in-95 duration-100">
                <div className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400 border-b border-slate-100 flex items-center justify-between">
                  <span>vish.al Generative Engine</span>
                  <span className="px-1.5 py-0.2 rounded text-[9px] font-extrabold bg-gradient-to-r from-orange-500 to-amber-500 text-white">
                    v2.0
                  </span>
                </div>

                {/* 1. Upload Diagram Image with scanning laser motion */}
                <button
                  type="button"
                  onClick={() => {
                    setOpenSubMenu(null);
                    setIsImageModalOpen(true);
                  }}
                  className="w-full text-left px-3 py-2.5 flex items-center gap-3 hover:bg-orange-50/70 transition-colors group cursor-pointer"
                >
                  <div className="relative w-9 h-9 rounded-lg bg-orange-500/10 border border-orange-200 flex items-center justify-center shrink-0 overflow-hidden group-hover:scale-105 transition-transform">
                    <Upload className="w-4 h-4 text-orange-600" />
                    {/* Animated scanning laser motion */}
                    <div className="absolute inset-x-0 h-0.5 bg-gradient-to-r from-transparent via-orange-500 to-transparent animate-scan-line" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[12px] font-bold text-slate-800 group-hover:text-orange-700">
                        Upload Diagram Image
                      </span>
                      <span className="px-1.5 py-0.2 text-[9px] font-semibold bg-orange-100 text-orange-700 rounded">
                        Vision
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 truncate">
                      Whiteboard sketch or architecture screenshot to nodes
                    </div>
                  </div>
                </button>

                {/* 2. Prompt to Architecture with glowing wand motion */}
                <button
                  type="button"
                  onClick={() => {
                    setOpenSubMenu(null);
                    setIsPromptModalOpen(true);
                  }}
                  className="w-full text-left px-3 py-2.5 flex items-center gap-3 hover:bg-amber-50/70 transition-colors group cursor-pointer"
                >
                  <div className="relative w-9 h-9 rounded-lg bg-amber-500/10 border border-amber-200 flex items-center justify-center shrink-0 overflow-hidden group-hover:scale-105 transition-transform">
                    <Wand2 className="w-4 h-4 text-amber-600 animate-ai-glow" />
                    <Sparkles className="w-2.5 h-2.5 text-amber-500 absolute top-1 right-1 animate-ping" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[12px] font-bold text-slate-800 group-hover:text-amber-700">
                        Prompt to Architecture
                      </span>
                      <span className="px-1.5 py-0.2 text-[9px] font-semibold bg-amber-100 text-amber-700 rounded">
                        GenAI
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 truncate">
                      Generate cloud topologies from natural language
                    </div>
                  </div>
                </button>

                {/* 3. Conversational Draw with soundwave audio motion */}
                <button
                  type="button"
                  onClick={() => {
                    setOpenSubMenu(null);
                    setIsCopilotBarOpen((prev) => !prev);
                  }}
                  className={`w-full text-left px-3 py-2.5 flex items-center gap-3 transition-colors group cursor-pointer ${isCopilotBarOpen ? 'bg-indigo-50/80 hover:bg-indigo-100/70' : 'hover:bg-indigo-50/70'
                    }`}
                >
                  <div className="relative w-9 h-9 rounded-lg bg-indigo-500/10 border border-indigo-200 flex items-center justify-center shrink-0 overflow-hidden group-hover:scale-105 transition-transform">
                    <MessagesSquare className="w-4 h-4 text-indigo-600" />
                    {/* Animated soundwave bars */}
                    <div className="absolute bottom-1 right-1 flex items-end gap-0.5 h-2.5">
                      <span className="w-0.5 bg-indigo-500 rounded-full animate-soundwave-1" />
                      <span className="w-0.5 bg-indigo-500 rounded-full animate-soundwave-2" />
                      <span className="w-0.5 bg-indigo-500 rounded-full animate-soundwave-3" />
                    </div>
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[12px] font-bold text-slate-800 group-hover:text-indigo-700">
                          Conversational Draw
                        </span>
                        <span className="px-1.5 py-0.2 text-[9px] font-semibold bg-indigo-100 text-indigo-700 rounded">
                          Chat
                        </span>
                      </div>
                      {isCopilotBarOpen && (
                        <span className="px-1.5 py-0.2 text-[9px] font-extrabold bg-indigo-600 text-white rounded">
                          OPEN
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-500 truncate">
                      Evolve & refactor components via interactive dialogue
                    </div>
                  </div>
                </button>

                {/* 4. Architecture to AI Prompt (Reverse Prompt) */}
                <button
                  type="button"
                  onClick={() => {
                    setOpenSubMenu(null);
                    setIsReversePromptOpen(true);
                  }}
                  className="w-full text-left px-3 py-2.5 flex items-center gap-3 hover:bg-purple-50/70 transition-colors group cursor-pointer border-t border-slate-100/80"
                >
                  <div className="relative w-9 h-9 rounded-lg bg-purple-500/10 border border-purple-200 flex items-center justify-center shrink-0 overflow-hidden group-hover:scale-105 transition-transform">
                    <Sparkles className="w-4 h-4 text-purple-600" />
                    <div className="absolute inset-0 bg-purple-400/10 animate-ping rounded-lg pointer-events-none" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[12px] font-bold text-slate-800 group-hover:text-purple-700">
                        Architecture → AI Prompt
                      </span>
                      <span className="px-1.5 py-0.2 text-[9px] font-semibold bg-purple-100 text-purple-700 rounded">
                        Reverse AI
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 truncate">
                      Extract reproducible prompt & RFC spec from canvas
                    </div>
                  </div>
                </button>

                {/* 5. Explain Architecture with flow & IO insights */}
                <button
                  type="button"
                  onClick={() => {
                    setOpenSubMenu(null);
                    setIsExplainModalOpen(true);
                  }}
                  className="w-full text-left px-3 py-2.5 flex items-center gap-3 hover:bg-orange-50/70 transition-colors group cursor-pointer border-t border-slate-100/80"
                >
                  <div className="relative w-9 h-9 rounded-lg bg-orange-500/10 border border-orange-200 flex items-center justify-center shrink-0 overflow-hidden group-hover:scale-105 transition-transform">
                    <Network className="w-4 h-4 text-orange-600" />
                    <div className="absolute inset-x-0 h-0.5 bg-gradient-to-r from-transparent via-orange-400 to-transparent animate-scan-line" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[12px] font-bold text-slate-800 group-hover:text-orange-700">
                        Explain Architecture
                      </span>
                      <span className="px-1.5 py-0.2 text-[9px] font-semibold bg-orange-100 text-orange-700 rounded">
                        Flow &amp; IO
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 truncate">
                      End-to-end data flow &amp; complete node inbound/outbound map
                    </div>
                  </div>
                </button>

                {/* 6. Ask Architecture with strict guardrailed Q&A */}
                <button
                  type="button"
                  onClick={() => {
                    setOpenSubMenu(null);
                    setIsAskModalOpen(true);
                  }}
                  className="w-full text-left px-3 py-2.5 flex items-center gap-3 hover:bg-emerald-50/70 transition-colors group cursor-pointer border-t border-slate-100/80"
                >
                  <div className="relative w-9 h-9 rounded-lg bg-emerald-500/10 border border-emerald-200 flex items-center justify-center shrink-0 overflow-hidden group-hover:scale-105 transition-transform">
                    <Bot className="w-4 h-4 text-emerald-600" />
                    <ShieldCheck className="w-2.5 h-2.5 text-emerald-500 absolute top-1 right-1" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[12px] font-bold text-slate-800 group-hover:text-emerald-700">
                        Ask Architecture
                      </span>
                      <span className="px-1.5 py-0.2 text-[9px] font-semibold bg-emerald-100 text-emerald-700 rounded">
                        Guardrailed
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 truncate">
                      Ask anything about nodes, inbound/outbound &amp; data flows
                    </div>
                  </div>
                </button>
              </div>
            )}
          </div>

          {/* Group 2: Design (Layout, Align, Icons, Patterns & ERD) */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setOpenSubMenu(openSubMenu === 'align' ? null : 'align')}
              className={`flex items-center gap-1 px-2 py-1 rounded-[5px] text-[11px] font-semibold transition-all border cursor-pointer ${openSubMenu === 'align'
                  ? 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white border-transparent shadow-xs ring-1 ring-emerald-300'
                  : 'bg-gradient-to-r from-emerald-50 via-teal-50/80 to-green-50/80 hover:from-emerald-100 hover:to-teal-100 text-emerald-900 border-emerald-200/90 shadow-2xs'
                }`}
              title="Design: Auto-Align, Icons, Pattern Injectors & ERD"
            >
              <LayoutGrid className={`w-3.5 h-3.5 ${openSubMenu === 'align' ? 'text-white' : 'text-emerald-600'}`} />
              <span>Design</span>
              <ChevronDown
                className={`w-3 h-3 transition-transform duration-150 ${openSubMenu === 'align' ? 'rotate-180 text-white' : 'text-emerald-700/60'
                  }`}
              />
            </button>

            {openSubMenu === 'align' && (
              <div className="absolute right-0 mt-1.5 w-76 bg-white/95 backdrop-blur-md rounded-xl border border-slate-200 shadow-xl py-1.5 z-50 animate-in fade-in zoom-in-95 duration-100">
                <div className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400 border-b border-slate-100">
                  Draw.io Arrange, Align & Layout
                </div>

                {/* 1. Auto-Align & Deconflict */}
                <button
                  type="button"
                  disabled={isBeautifying}
                  onClick={() => {
                    setOpenSubMenu(null);
                    handleBeautifyCanvas('smart-beautify', 'Auto-Align & Beautify');
                  }}
                  className="w-full text-left px-3 py-2 flex items-center gap-2.5 hover:bg-emerald-50/70 transition-colors group cursor-pointer disabled:opacity-50"
                >
                  <div className="w-7 h-7 rounded-lg bg-emerald-50 text-emerald-600 border border-emerald-100 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                    <Sparkles className="w-4 h-4 text-emerald-600" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-[12px] font-semibold text-slate-800 group-hover:text-emerald-700">
                      {isBeautifying ? 'Aligning Layout...' : 'Auto-Align & Beautify'}
                    </div>
                    <div className="text-[11px] text-slate-500 truncate">
                      Deconflict overlaps, balance columns & snap grid
                    </div>
                  </div>
                </button>

                {/* 2. Hierarchical Flow (Left-to-Right) */}
                <button
                  type="button"
                  disabled={isBeautifying}
                  onClick={() => {
                    setOpenSubMenu(null);
                    handleBeautifyCanvas('flow-left-to-right', 'Left-to-Right Flow');
                  }}
                  className="w-full text-left px-3 py-1.5 flex items-center gap-2.5 hover:bg-emerald-50/70 transition-colors group cursor-pointer disabled:opacity-50"
                >
                  <div className="w-7 h-7 rounded-lg bg-blue-50 text-blue-600 border border-blue-100 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                    <ArrowRight className="w-4 h-4 text-blue-600" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-[12px] font-semibold text-slate-800 group-hover:text-blue-700">
                      Horizontal Flow (Left ➔ Right)
                    </div>
                    <div className="text-[11px] text-slate-500 truncate">
                      Sugiyama DAG layered columns (Draw.io Layout)
                    </div>
                  </div>
                </button>

                {/* 3. Hierarchical Flow (Top-to-Bottom) */}
                <button
                  type="button"
                  disabled={isBeautifying}
                  onClick={() => {
                    setOpenSubMenu(null);
                    handleBeautifyCanvas('flow-top-to-bottom', 'Top-to-Bottom Flow');
                  }}
                  className="w-full text-left px-3 py-1.5 flex items-center gap-2.5 hover:bg-emerald-50/70 transition-colors group cursor-pointer disabled:opacity-50"
                >
                  <div className="w-7 h-7 rounded-lg bg-indigo-50 text-indigo-600 border border-indigo-100 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                    <LayoutGrid className="w-4 h-4 text-indigo-600" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-[12px] font-semibold text-slate-800 group-hover:text-indigo-700">
                      Vertical Flow (Top ➔ Bottom)
                    </div>
                    <div className="text-[11px] text-slate-500 truncate">
                      Sequential top-down hierarchical ranks
                    </div>
                  </div>
                </button>

                <div className="px-3 pt-2 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400 border-t border-slate-100 mt-1">
                  Equidistant Spacing (Distribute)
                </div>

                {/* 4. Distribute Horizontally */}
                <button
                  type="button"
                  disabled={isBeautifying}
                  onClick={() => {
                    setOpenSubMenu(null);
                    handleBeautifyCanvas('distribute-horizontal', 'Distribute Horizontally');
                  }}
                  className="w-full text-left px-3 py-1.5 flex items-center gap-2.5 hover:bg-slate-50 transition-colors group cursor-pointer disabled:opacity-50"
                >
                  <MoveHorizontal className="w-4 h-4 text-slate-500 group-hover:text-slate-800 ml-1.5" />
                  <span className="text-[12px] font-medium text-slate-700 group-hover:text-slate-900">
                    Distribute Horizontally
                  </span>
                </button>

                {/* 5. Distribute Vertically */}
                <button
                  type="button"
                  disabled={isBeautifying}
                  onClick={() => {
                    setOpenSubMenu(null);
                    handleBeautifyCanvas('distribute-vertical', 'Distribute Vertically');
                  }}
                  className="w-full text-left px-3 py-1.5 flex items-center gap-2.5 hover:bg-slate-50 transition-colors group cursor-pointer disabled:opacity-50"
                >
                  <MoveVertical className="w-4 h-4 text-slate-500 group-hover:text-slate-800 ml-1.5" />
                  <span className="text-[12px] font-medium text-slate-700 group-hover:text-slate-900">
                    Distribute Vertically
                  </span>
                </button>

                <div className="px-3 pt-2 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400 border-t border-slate-100 mt-1">
                  Quick Align
                </div>

                {/* 6. Align Rows */}
                <div className="px-3 py-1 grid grid-cols-3 gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      setOpenSubMenu(null);
                      handleBeautifyCanvas('align-left', 'Align Left');
                    }}
                    className="px-2 py-1 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded text-[11px] font-medium text-slate-700 flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <AlignLeft className="w-3 h-3" />
                    Left
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setOpenSubMenu(null);
                      handleBeautifyCanvas('align-center', 'Align Center');
                    }}
                    className="px-2 py-1 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded text-[11px] font-medium text-slate-700 flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <AlignCenter className="w-3 h-3" />
                    Center
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setOpenSubMenu(null);
                      handleBeautifyCanvas('align-right', 'Align Right');
                    }}
                    className="px-2 py-1 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded text-[11px] font-medium text-slate-700 flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <AlignRight className="w-3 h-3" />
                    Right
                  </button>
                </div>

                <div className="px-3 py-1 grid grid-cols-3 gap-1 pb-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setOpenSubMenu(null);
                      handleBeautifyCanvas('align-top', 'Align Top');
                    }}
                    className="px-2 py-1 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded text-[11px] font-medium text-slate-700 flex items-center justify-center cursor-pointer"
                  >
                    Top
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setOpenSubMenu(null);
                      handleBeautifyCanvas('align-middle', 'Align Middle');
                    }}
                    className="px-2 py-1 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded text-[11px] font-medium text-slate-700 flex items-center justify-center cursor-pointer"
                  >
                    Middle
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setOpenSubMenu(null);
                      handleBeautifyCanvas('align-bottom', 'Align Bottom');
                    }}
                    className="px-2 py-1 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded text-[11px] font-medium text-slate-700 flex items-center justify-center cursor-pointer"
                  >
                    Bottom
                  </button>
                </div>

                <div className="border-t border-slate-100 pt-1">
                  <div className="px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Icons, Patterns &amp; Data
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setOpenSubMenu(null);
                      handleInstantIconBeautify();
                    }}
                    className="w-full text-left px-3 py-1.5 flex items-center gap-2.5 hover:bg-purple-50/70 transition-colors group cursor-pointer"
                  >
                    <Sparkles className="w-4 h-4 text-purple-600 ml-1" />
                    <div className="flex-1 min-w-0">
                      <div className="text-[12px] font-semibold text-slate-800 group-hover:text-purple-700">Instant Icon Beautify</div>
                      <div className="text-[10px] text-slate-500 truncate">Upgrade AWS, K8s &amp; DB shapes</div>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setOpenSubMenu(null);
                      handleOpenIconModal();
                    }}
                    className="w-full text-left px-3 py-1.5 flex items-center gap-2.5 hover:bg-indigo-50/70 transition-colors group cursor-pointer"
                  >
                    <Layers className="w-4 h-4 text-indigo-600 ml-1" />
                    <div className="flex-1 min-w-0">
                      <div className="text-[12px] font-semibold text-slate-800 group-hover:text-indigo-700">Preview &amp; Select Icons...</div>
                      <div className="text-[10px] text-slate-500 truncate">Customize icon matches before applying</div>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      setOpenSubMenu(null);
                      const xml = (await editorRef.current?.getCurrentXml()) || currentXml;
                      setCurrentXml(xml);
                      setIsPatternInjectorOpen(true);
                    }}
                    className="w-full text-left px-3 py-1.5 flex items-center gap-2.5 hover:bg-teal-50/70 transition-colors group cursor-pointer"
                  >
                    <Plus className="w-4 h-4 text-teal-600 ml-1" />
                    <div className="flex-1 min-w-0">
                      <div className="text-[12px] font-semibold text-slate-800 group-hover:text-teal-700">Pattern Injectors</div>
                      <div className="text-[10px] text-slate-500 truncate">1-click insert WAF, DLQ or Redis Cache</div>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setOpenSubMenu(null);
                      setIsSqlErdOpen(true);
                    }}
                    className="w-full text-left px-3 py-1.5 flex items-center gap-2.5 hover:bg-emerald-50/70 transition-colors group cursor-pointer"
                  >
                    <Table className="w-4 h-4 text-emerald-600 ml-1" />
                    <div className="flex-1 min-w-0">
                      <div className="text-[12px] font-semibold text-slate-800 group-hover:text-emerald-700">SQL / Prisma to ERD</div>
                      <div className="text-[10px] text-slate-500 truncate">Database tables &amp; relationships visualizer</div>
                    </div>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Group 3: Security & Resilience */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setOpenSubMenu(openSubMenu === 'security' ? null : 'security')}
              className={`flex items-center gap-1 px-2 py-1 rounded-[5px] text-[11px] font-semibold transition-all border cursor-pointer ${openSubMenu === 'security'
                  ? 'bg-gradient-to-r from-rose-600 to-pink-600 text-white border-transparent shadow-xs ring-1 ring-rose-300'
                  : isChaosActive
                    ? 'bg-gradient-to-r from-rose-600 to-red-600 text-white border-rose-700 shadow-xs animate-pulse font-semibold'
                    : 'bg-gradient-to-r from-rose-50 via-pink-50/80 to-red-50/80 hover:from-rose-100 hover:to-pink-100 text-rose-900 border-rose-200/90 shadow-2xs'
                }`}
              title="Security & Resilience (Audit, Threats, Chaos)"
            >
              <ShieldCheck className={`w-3.5 h-3.5 ${openSubMenu === 'security' || isChaosActive ? 'text-white' : 'text-rose-500'}`} />
              <span className="hidden xl:inline">Security &amp; Infra</span>
              <span className="xl:hidden">Security</span>
              {isChaosActive && (
                <span className="w-1.5 h-1.5 rounded-full bg-white animate-ping" />
              )}
              <ChevronDown
                className={`w-3 h-3 transition-transform duration-150 ${openSubMenu === 'security' ? 'rotate-180 text-white' : 'text-rose-700/60'
                  }`}
              />
            </button>

            {openSubMenu === 'security' && (
              <div className="absolute right-0 mt-1.5 w-72 bg-white/95 backdrop-blur-md rounded-xl border border-slate-200 shadow-xl py-1.5 z-50 animate-in fade-in zoom-in-95 duration-100">
                <div className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400 border-b border-slate-100">
                  Security, Resilience &amp; Cloud IaC
                </div>

                {/* 1. Security & SOLID Audit */}
                <button
                  type="button"
                  onClick={() => {
                    setOpenSubMenu(null);
                    handleAuditDiagram();
                  }}
                  className="w-full text-left px-3 py-2 flex items-center gap-2.5 hover:bg-rose-50/70 transition-colors group cursor-pointer"
                >
                  <div className="w-7 h-7 rounded-lg bg-rose-50 text-rose-600 border border-rose-100 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                    <ShieldCheck className="w-4 h-4 text-rose-500" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-[12px] font-semibold text-slate-800 group-hover:text-rose-700">Security & SOLID Audit</div>
                    <div className="text-[11px] text-slate-500 truncate">Zero-trust, SPOF & Well-Architected review</div>
                  </div>
                </button>

                {/* 2. STRIDE Threat Model */}
                <button
                  type="button"
                  onClick={() => {
                    setOpenSubMenu(null);
                    setIsThreatModelOpen(true);
                  }}
                  className="w-full text-left px-3 py-2 flex items-center gap-2.5 hover:bg-purple-50/70 transition-colors group cursor-pointer"
                >
                  <div className="w-7 h-7 rounded-lg bg-purple-50 text-purple-600 border border-purple-100 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                    <Radar className="w-4 h-4 text-purple-600" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-[12px] font-semibold text-slate-800 group-hover:text-purple-700">STRIDE Threat Model</div>
                    <div className="text-[11px] text-slate-500 truncate">Attack surface vectors & countermeasures</div>
                  </div>
                </button>

                {/* 3. Chaos Simulator */}
                <button
                  type="button"
                  onClick={() => {
                    setOpenSubMenu(null);
                    if (isChaosActive) {
                      handleStopChaos();
                    } else {
                      handleStartChaos();
                    }
                  }}
                  className={`w-full text-left px-3 py-2 flex items-center gap-2.5 transition-colors group cursor-pointer ${isChaosActive ? 'bg-rose-50 hover:bg-rose-100/70' : 'hover:bg-amber-50/70'
                    }`}
                >
                  <div className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform ${isChaosActive ? 'bg-rose-600 text-white' : 'bg-amber-50 text-amber-600 border border-amber-100'
                    }`}>
                    <Flame className={`w-4 h-4 ${isChaosActive ? 'text-white animate-bounce' : 'text-amber-600'}`} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between">
                      <span className={`text-[12px] font-semibold ${isChaosActive ? 'text-rose-700' : 'text-slate-800 group-hover:text-amber-700'}`}>
                        Chaos Simulator
                      </span>
                      {isChaosActive && (
                        <span className="px-1.5 py-0.2 rounded text-[9px] font-extrabold bg-rose-600 text-white">
                          ACTIVE
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-500 truncate">Inject failures & test blast radius</div>
                  </div>
                </button>

                <div className="border-t border-slate-100 mt-1 pt-1">
                  <div className="px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Infrastructure &amp; IaC
                  </div>

                  <button
                    type="button"
                    onClick={async () => {
                      setOpenSubMenu(null);
                      const xml = (await editorRef.current?.getCurrentXml()) || currentXml;
                      setCurrentXml(xml);
                      setTabs((prev) => {
                        const updated = prev.map((t) =>
                          t.id === activeTabId ? { ...t, xml, modifiedAt: Date.now() } : t
                        );
                        localStorage.setItem('vdraw_workspace_tabs_v1', JSON.stringify(updated));
                        return updated;
                      });
                      setIsGenerateInfraOpen(true);
                    }}
                    className="w-full text-left px-3 py-1.5 flex items-center gap-2.5 hover:bg-orange-50/70 transition-colors group cursor-pointer"
                  >
                    <Cloud className="w-4 h-4 text-orange-600 ml-1" />
                    <div className="flex-1 min-w-0">
                      <div className="text-[12px] font-semibold text-slate-800 group-hover:text-orange-700">Cloud Infrastructure (AWS)</div>
                      <div className="text-[10px] text-slate-500 truncate">Route 53, ALB, ECS, Lambda, MSK &amp; Subnets</div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setOpenSubMenu(null);
                      setIsReverseIacOpen(true);
                    }}
                    className="w-full text-left px-3 py-1.5 flex items-center gap-2.5 hover:bg-amber-50/70 transition-colors group cursor-pointer"
                  >
                    <FileInput className="w-4 h-4 text-amber-600 ml-1" />
                    <div className="flex-1 min-w-0">
                      <div className="text-[12px] font-semibold text-slate-800 group-hover:text-amber-700">Import IaC</div>
                      <div className="text-[10px] text-slate-500 truncate">Reverse Terraform, Compose, K8s to diagram</div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={async () => {
                      setOpenSubMenu(null);
                      const xml = (await editorRef.current?.getCurrentXml()) || currentXml;
                      setCurrentXml(xml);
                      setIsExportCodeOpen(true);
                    }}
                    className="w-full text-left px-3 py-1.5 flex items-center gap-2.5 hover:bg-indigo-50/70 transition-colors group cursor-pointer"
                  >
                    <FileOutput className="w-4 h-4 text-indigo-600 ml-1" />
                    <div className="flex-1 min-w-0">
                      <div className="text-[12px] font-semibold text-slate-800 group-hover:text-indigo-700">Export IaC &amp; Code</div>
                      <div className="text-[10px] text-slate-500 truncate">Terraform HCL, Mermaid.js &amp; Compose</div>
                    </div>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Group 4.5: Architecture Lenses (20 Diagrams Suite) */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setOpenSubMenu(openSubMenu === 'lenses' ? null : 'lenses')}
              className={`flex items-center gap-1 px-2 py-1 rounded-[5px] text-[11px] font-bold transition-all border cursor-pointer ${
                openSubMenu === 'lenses'
                  ? 'bg-gradient-to-r from-indigo-600 to-purple-600 text-white border-transparent shadow-xs ring-1 ring-indigo-300'
                  : 'bg-gradient-to-r from-indigo-50 via-purple-50/70 to-blue-50/70 hover:from-indigo-100 hover:to-purple-100 text-indigo-950 border-indigo-200/90 shadow-2xs'
              }`}
              title="Architecture Lenses: 20 Engineering Views across 6 Domains"
            >
              <Sparkles className={`w-3.5 h-3.5 ${openSubMenu === 'lenses' ? 'text-white' : 'text-indigo-600'}`} />
              <span className="hidden xl:inline">Lenses</span>
              <span className="xl:hidden">Lenses</span>
              <span className={`px-1 py-0.2 rounded text-[8.5px] font-extrabold hidden xl:inline ${
                openSubMenu === 'lenses' ? 'bg-white/20 text-white' : 'bg-indigo-100 text-indigo-700'
              }`}>
                20
              </span>
              <ChevronDown
                className={`w-3 h-3 transition-transform duration-150 ${
                  openSubMenu === 'lenses' ? 'rotate-180 text-white' : 'text-indigo-700/60'
                }`}
              />
            </button>

            {openSubMenu === 'lenses' && (
              <div className="absolute right-0 mt-1.5 w-78 bg-white/95 backdrop-blur-md rounded-xl border border-slate-200 shadow-xl py-1.5 z-50 animate-in fade-in zoom-in-95 duration-100">
                <div className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400 border-b border-slate-100 flex items-center justify-between">
                  <span>20 Architecture Lenses</span>
                  <span className="px-1.5 py-0.2 rounded text-[9px] font-extrabold bg-indigo-100 text-indigo-700">
                    6 Domains
                  </span>
                </div>

                {/* 1. Open Full 20-Lens Studio */}
                <button
                  type="button"
                  onClick={async () => {
                    setOpenSubMenu(null);
                    const xml = (await editorRef.current?.getCurrentXml()) || currentXml;
                    setCurrentXml(xml);
                    setSelectedLensId('c4_context');
                    setIsLensesModalOpen(true);
                  }}
                  className="w-full text-left px-3 py-2 flex items-center gap-2.5 hover:bg-indigo-50/70 transition-colors group cursor-pointer"
                >
                  <div className="w-7 h-7 rounded-lg bg-indigo-600 text-white flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform shadow-xs">
                    <Sparkles className="w-4 h-4 text-white" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-[12px] font-bold text-slate-900 group-hover:text-indigo-700 flex items-center gap-1.5">
                      Open 20-Lens Studio
                      <span className="px-1 py-0.2 rounded text-[8.5px] font-extrabold bg-purple-100 text-purple-800">
                        Suite
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 truncate">
                      Full interactive matrix across all 6 domains
                    </div>
                  </div>
                </button>

                <div className="px-3 pt-2 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400 border-t border-slate-100 mt-1">
                  Phase 1: Alignment &amp; Runtime Lenses
                </div>

                {/* 2. C4 Level 1: System Context */}
                <button
                  type="button"
                  onClick={async () => {
                    setOpenSubMenu(null);
                    const xml = (await editorRef.current?.getCurrentXml()) || currentXml;
                    setCurrentXml(xml);
                    setSelectedLensId('c4_context');
                    setIsLensesModalOpen(true);
                  }}
                  className="w-full text-left px-3 py-1.5 flex items-center gap-2.5 hover:bg-slate-50 transition-colors group cursor-pointer"
                >
                  <div className="w-6 h-6 rounded-md bg-blue-50 text-blue-600 border border-blue-100 flex items-center justify-center shrink-0">
                    <Layers className="w-3.5 h-3.5" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-[11.5px] font-semibold text-slate-800 group-hover:text-blue-700">
                      System Context (C4 Level 1)
                    </div>
                    <div className="text-[10px] text-slate-500 truncate">
                      Actors, System boundary &amp; external SaaS
                    </div>
                  </div>
                </button>

                {/* 3. C4 Level 2: Container Architecture */}
                <button
                  type="button"
                  onClick={async () => {
                    setOpenSubMenu(null);
                    const xml = (await editorRef.current?.getCurrentXml()) || currentXml;
                    setCurrentXml(xml);
                    setSelectedLensId('c4_container');
                    setIsLensesModalOpen(true);
                  }}
                  className="w-full text-left px-3 py-1.5 flex items-center gap-2.5 hover:bg-slate-50 transition-colors group cursor-pointer"
                >
                  <div className="w-6 h-6 rounded-md bg-indigo-50 text-indigo-600 border border-indigo-100 flex items-center justify-center shrink-0">
                    <Server className="w-3.5 h-3.5" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-[11.5px] font-semibold text-slate-800 group-hover:text-indigo-700">
                      Container Architecture (C4 Level 2)
                    </div>
                    <div className="text-[10px] text-slate-500 truncate">
                      APIs, microservices, Kafka, databases &amp; protocols
                    </div>
                  </div>
                </button>

                {/* 4. Dynamic Sequence Diagram */}
                <button
                  type="button"
                  onClick={async () => {
                    setOpenSubMenu(null);
                    const xml = (await editorRef.current?.getCurrentXml()) || currentXml;
                    setCurrentXml(xml);
                    setSelectedLensId('sequence');
                    setIsLensesModalOpen(true);
                  }}
                  className="w-full text-left px-3 py-1.5 flex items-center gap-2.5 hover:bg-slate-50 transition-colors group cursor-pointer"
                >
                  <div className="w-6 h-6 rounded-md bg-purple-50 text-purple-600 border border-purple-100 flex items-center justify-center shrink-0">
                    <GitCommit className="w-3.5 h-3.5" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-[11.5px] font-semibold text-slate-800 group-hover:text-purple-700">
                      Dynamic Sequence Diagram
                    </div>
                    <div className="text-[10px] text-slate-500 truncate">
                      Traced call lifecycle, timeouts &amp; retries
                    </div>
                  </div>
                </button>
              </div>
            )}
          </div>

          {/* Group 5: Simulate & Cost (Heatmaps, Traffic, 10x What-If, Debugger, FinOps, SLA) */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setOpenSubMenu(openSubMenu === 'simulate' ? null : 'simulate')}
              className={`flex items-center gap-1 px-2 py-1 rounded-[5px] text-[11px] font-semibold transition-all border cursor-pointer ${
                openSubMenu === 'simulate'
                  ? 'bg-gradient-to-r from-amber-600 to-orange-600 text-white border-transparent shadow-xs ring-1 ring-amber-300'
                  : isSimulatingTraffic || activeHeatmapMode || debugHops.length > 0
                    ? 'bg-gradient-to-r from-amber-500 to-orange-500 text-white border-amber-600 shadow-xs animate-pulse'
                    : 'bg-gradient-to-r from-amber-50 via-orange-50/80 to-yellow-50/80 hover:from-amber-100 hover:to-orange-100 text-amber-900 border-amber-200/90 shadow-2xs'
              }`}
              title="Simulate & Cost: Heatmaps, Traffic, 10x What-If, Debugger, FinOps & SLA"
            >
              <TrendingUp className={`w-3.5 h-3.5 ${openSubMenu === 'simulate' || isSimulatingTraffic || activeHeatmapMode || debugHops.length > 0 ? 'text-white' : 'text-amber-600'}`} />
              <span>Simulate</span>
              <ChevronDown
                className={`w-3 h-3 transition-transform duration-150 ${openSubMenu === 'simulate' ? 'rotate-180 text-white' : 'text-amber-700/60'}`}
              />
            </button>

            {openSubMenu === 'simulate' && (
              <div className="absolute right-0 mt-1.5 w-72 bg-white/95 backdrop-blur-md rounded-xl border border-slate-200 shadow-xl py-1.5 z-50 animate-in fade-in zoom-in-95 duration-100">
                <div className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400 border-b border-slate-100">
                  Simulate, Cost &amp; Runtime Analysis
                </div>

                {/* Canvas Heatmaps */}
                <button
                  type="button"
                  onClick={() => {
                    setOpenSubMenu(null);
                    if (activeHeatmapMode) handleClearHeatmap();
                    else handleApplyHeatmap('cost');
                  }}
                  className="w-full text-left px-3 py-2 flex items-center gap-2.5 hover:bg-amber-50/70 transition-colors group cursor-pointer"
                >
                  <div className="w-7 h-7 rounded-lg bg-amber-50 text-amber-600 border border-amber-100 flex items-center justify-center shrink-0">
                    <Flame className="w-4 h-4 text-amber-600" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-[12px] font-semibold text-slate-800 group-hover:text-amber-700 flex items-center justify-between">
                      <span>Canvas Heatmaps</span>
                      {activeHeatmapMode && (
                        <span className="px-1.5 py-0.5 rounded text-[9px] font-extrabold bg-amber-100 text-amber-800">ACTIVE</span>
                      )}
                    </div>
                    <div className="text-[10px] text-slate-500 truncate">Cost, P95 latency &amp; security overlays</div>
                  </div>
                </button>

                {/* Simulate Traffic Flow */}
                <button
                  type="button"
                  onClick={() => {
                    setOpenSubMenu(null);
                    handleToggleTrafficSimulation();
                  }}
                  className="w-full text-left px-3 py-2 flex items-center gap-2.5 hover:bg-emerald-50/70 transition-colors group cursor-pointer"
                >
                  <div className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${isSimulatingTraffic ? 'bg-emerald-600 text-white' : 'bg-emerald-50 text-emerald-600 border border-emerald-100'}`}>
                    <Activity className="w-4 h-4" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-[12px] font-semibold text-slate-800 group-hover:text-emerald-700 flex items-center justify-between">
                      <span>Simulate Traffic Flow</span>
                      {isSimulatingTraffic && (
                        <span className="px-1.5 py-0.5 rounded text-[9px] font-extrabold bg-emerald-600 text-white">ACTIVE</span>
                      )}
                    </div>
                    <div className="text-[10px] text-slate-500 truncate">Animate live packet requests along edges</div>
                  </div>
                </button>

                {/* Data Flow Step Labels */}
                <div className="border-t border-slate-100 mt-1 pt-1">
                  <button
                    type="button"
                    onClick={async () => {
                      setOpenSubMenu(null);
                      const xml = (await editorRef.current?.getCurrentXml()) || currentXml;
                      setCurrentXml(xml);
                      setIsFlowLabelsModalOpen(true);
                    }}
                    className="w-full text-left px-3 py-2 flex items-center gap-2.5 hover:bg-blue-50/70 transition-colors group cursor-pointer"
                  >
                    <div className="w-7 h-7 rounded-lg bg-blue-50 text-blue-600 border border-blue-100 flex items-center justify-center shrink-0">
                      <ListOrdered className="w-4 h-4 text-blue-600" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-[12px] font-semibold text-slate-800 group-hover:text-blue-700 flex items-center justify-between">
                        <span>Data Flow Step Labels...</span>
                        <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-blue-100 text-blue-700">NEW</span>
                      </div>
                      <div className="text-[10px] text-slate-500 truncate">1, 2, 3 circles, pills &amp; edge sequencer</div>
                    </div>
                  </button>
                  <div className="px-3 pb-1.5 flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setOpenSubMenu(null);
                        handleQuickAutoNumberFlowSteps();
                      }}
                      className="flex-1 px-2 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 rounded text-[10px] font-semibold cursor-pointer transition-colors"
                    >
                      Auto-Number
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setOpenSubMenu(null);
                        handleQuickClearFlowStepLabels();
                      }}
                      className="px-2 py-1 bg-slate-50 hover:bg-rose-50 text-slate-600 hover:text-rose-600 border border-slate-200 hover:border-rose-200 rounded text-[10px] font-semibold cursor-pointer transition-colors"
                    >
                      Clear Labels
                    </button>
                  </div>
                </div>

                {/* 10x What-If Scale Slider */}
                <button
                  type="button"
                  onClick={async () => {
                    setOpenSubMenu(null);
                    const xml = (await editorRef.current?.getCurrentXml()) || currentXml;
                    setCurrentXml(xml);
                    setIsWhatIfOpen(true);
                  }}
                  className="w-full text-left px-3 py-2 flex items-center gap-2.5 hover:bg-rose-50/70 transition-colors group cursor-pointer"
                >
                  <div className="w-7 h-7 rounded-lg bg-rose-50 text-rose-600 border border-rose-100 flex items-center justify-center shrink-0">
                    <TrendingUp className="w-4 h-4 text-rose-600" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-[12px] font-semibold text-slate-800 group-hover:text-rose-700">10x What-If Scale Slider</div>
                    <div className="text-[10px] text-slate-500 truncate">Stress-test cost, saturation &amp; P95 at peak load</div>
                  </div>
                </button>

                {/* Request Hop Debugger */}
                <button
                  type="button"
                  onClick={() => {
                    setOpenSubMenu(null);
                    if (debugHops.length > 0) handleStopRequestDebugger();
                    else handleStartRequestDebugger();
                  }}
                  className="w-full text-left px-3 py-2 flex items-center gap-2.5 hover:bg-violet-50/70 transition-colors group cursor-pointer"
                >
                  <div className="w-7 h-7 rounded-lg bg-violet-50 text-violet-600 border border-violet-100 flex items-center justify-center shrink-0">
                    <Activity className="w-4 h-4 text-violet-600" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-[12px] font-semibold text-slate-800 group-hover:text-violet-700">Request Hop Debugger</div>
                    <div className="text-[10px] text-slate-500 truncate">Step-by-step protocol, auth &amp; P95 trace</div>
                  </div>
                </button>

                {/* Cloud Cost & FinOps */}
                <button
                  type="button"
                  onClick={async () => {
                    setOpenSubMenu(null);
                    const xml = (await editorRef.current?.getCurrentXml()) || currentXml;
                    setCurrentXml(xml);
                    setIsCostModalOpen(true);
                  }}
                  className="w-full text-left px-3 py-2 flex items-center gap-2.5 hover:bg-emerald-50/70 transition-colors group cursor-pointer border-t border-slate-100"
                >
                  <div className="w-7 h-7 rounded-lg bg-emerald-50 text-emerald-600 border border-emerald-100 flex items-center justify-center shrink-0">
                    <Coins className="w-4 h-4 text-emerald-600" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-[12px] font-semibold text-slate-800 group-hover:text-emerald-700">Cloud Cost &amp; FinOps</div>
                    <div className="text-[10px] text-slate-500 truncate">AWS, GCP &amp; Azure pricing breakdown</div>
                  </div>
                </button>

                {/* Latency & SLA */}
                <button
                  type="button"
                  onClick={() => {
                    setOpenSubMenu(null);
                    handleOpenSlaCalculator();
                  }}
                  className="w-full text-left px-3 py-2 flex items-center gap-2.5 hover:bg-teal-50/70 transition-colors group cursor-pointer"
                >
                  <div className="w-7 h-7 rounded-lg bg-teal-50 text-teal-600 border border-teal-100 flex items-center justify-center shrink-0">
                    <Timer className="w-4 h-4 text-teal-600" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[12px] font-semibold text-slate-800 group-hover:text-teal-700">Latency &amp; SLA</span>
                      <span className="px-1.5 py-0.2 text-[9px] font-bold bg-teal-100 text-teal-800 rounded">99.99%</span>
                    </div>
                    <div className="text-[10px] text-slate-500 truncate">Composite availability, P95 &amp; bottleneck tracer</div>
                  </div>
                </button>
              </div>
            )}
          </div>

          {/* Group: Review & Workshop Studio (Sticky Notes, Free Draw, Timer) */}
          <WorkshopSubMenu
            isOpen={openSubMenu === 'workshop'}
            onToggle={() => setOpenSubMenu(openSubMenu === 'workshop' ? null : 'workshop')}
            onClose={() => setOpenSubMenu(null)}
            onAddStickyNote={handleAddStickyNote}
            isFreeDrawActive={isFreeDrawActive}
            onToggleFreeDraw={() => {
              setIsFreeDrawActive(!isFreeDrawActive);
              if (!isFreeDrawActive) {
                showToast('✏️ Free Draw Mode active! (V: Select, P: Pen, H: Highlighter, K: Laser, Esc: Exit)');
              }
            }}
            onToast={showToast}
          />

          {/* Group 6: Docs & Export */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setOpenSubMenu(openSubMenu === 'export' ? null : 'export')}
              className={`flex items-center gap-1 px-2 py-1 rounded-[5px] text-[11px] font-semibold transition-all border cursor-pointer ${openSubMenu === 'export'
                  ? 'bg-slate-800 text-white border-transparent shadow-xs ring-1 ring-slate-400'
                  : 'bg-gradient-to-r from-slate-100 via-gray-100/90 to-zinc-100 hover:from-slate-200 hover:to-gray-200 text-slate-800 border-slate-300/80 shadow-2xs'
                }`}
              title="Docs & Export (MADR, Tech Spec, History, Present, Save)"
            >
              <Download className={`w-3.5 h-3.5 ${openSubMenu === 'export' ? 'text-white' : 'text-slate-700'}`} />
              <span className="hidden xl:inline">Docs &amp; Export</span>
              <span className="xl:hidden">Export</span>
              <ChevronDown
                className={`w-3 h-3 transition-transform duration-150 ${openSubMenu === 'export' ? 'rotate-180 text-white' : 'text-slate-500'
                  }`}
              />
            </button>

            {openSubMenu === 'export' && (
              <div className="absolute right-0 mt-1.5 w-72 bg-white/95 backdrop-blur-md rounded-xl border border-slate-200 shadow-xl py-1.5 z-50 animate-in fade-in zoom-in-95 duration-100">
                <div className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400 border-b border-slate-100">
                  Docs, Review &amp; History
                </div>

                <button
                  type="button"
                  onClick={async () => {
                    setOpenSubMenu(null);
                    const xml = (await editorRef.current?.getCurrentXml()) || currentXml;
                    setCurrentXml(xml);
                    setIsMadrOpen(true);
                  }}
                  className="w-full text-left px-3 py-1.5 flex items-center gap-2.5 hover:bg-indigo-50/70 transition-colors group cursor-pointer"
                >
                  <FileText className="w-4 h-4 text-indigo-600 ml-1" />
                  <div className="flex-1 min-w-0">
                    <div className="text-[12px] font-semibold text-slate-800 group-hover:text-indigo-700">MADR 3.0 &amp; ARB Sign-Off</div>
                    <div className="text-[10px] text-slate-500 truncate">Stateless ADR records &amp; printable PDF 1-pager</div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setOpenSubMenu(null);
                    handleGenerateTechSpec();
                  }}
                  className="w-full text-left px-3 py-1.5 flex items-center gap-2.5 hover:bg-blue-50/70 transition-colors group cursor-pointer"
                >
                  <FileText className="w-4 h-4 text-blue-600 ml-1" />
                  <div className="flex-1 min-w-0">
                    <div className="text-[12px] font-semibold text-slate-800 group-hover:text-blue-700">Architecture Spec &amp; ADR</div>
                    <div className="text-[10px] text-slate-500 truncate">Generate full system technical specification</div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setOpenSubMenu(null);
                    handleStartPresentation();
                  }}
                  className="w-full text-left px-3 py-1.5 flex items-center gap-2.5 hover:bg-blue-50/70 transition-colors group cursor-pointer"
                >
                  <Presentation className="w-4 h-4 text-blue-600 ml-1" />
                  <div className="flex-1 min-w-0">
                    <div className="text-[12px] font-semibold text-slate-800 group-hover:text-blue-700">Presentation Mode</div>
                    <div className="text-[10px] text-slate-500 truncate">Architecture spotlight &amp; slide tour</div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setOpenSubMenu(null);
                    setVersions(getAllVersions());
                    setIsVersionHistoryOpen(true);
                  }}
                  className="w-full text-left px-3 py-1.5 flex items-center gap-2.5 hover:bg-slate-100 transition-colors group cursor-pointer"
                >
                  <History className="w-4 h-4 text-slate-600 ml-1" />
                  <div className="flex-1 min-w-0">
                    <div className="text-[12px] font-semibold text-slate-800 group-hover:text-slate-900">Revision History</div>
                    <div className="text-[10px] text-slate-500 truncate">Time-travel restore &amp; snapshot versions</div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setOpenSubMenu(null);
                    setIsCommandPaletteOpen(true);
                  }}
                  className="w-full text-left px-3 py-1.5 flex items-center gap-2.5 hover:bg-amber-50/70 transition-colors group cursor-pointer"
                >
                  <Command className="w-4 h-4 text-amber-600 ml-1" />
                  <div className="flex-1 min-w-0 flex items-center justify-between">
                    <span className="text-[12px] font-semibold text-slate-800 group-hover:text-amber-700">Command Palette</span>
                    <span className="px-1.5 py-0.2 rounded font-mono text-[9px] font-bold bg-slate-100 text-slate-600 border border-slate-200">⌘K</span>
                  </div>
                </button>

                <div className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400 border-t border-b border-slate-100 mt-1">
                  Save &amp; Export Diagram
                </div>

                {/* 1. Save .drawio */}
                <button
                  type="button"
                  onClick={() => {
                    setOpenSubMenu(null);
                    handleExportXml();
                  }}
                  className="w-full text-left px-3 py-2 flex items-center gap-2.5 hover:bg-slate-100 transition-colors group cursor-pointer"
                >
                  <div className="w-7 h-7 rounded-lg bg-slate-100 text-slate-700 border border-slate-200 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                    <Download className="w-4 h-4 text-slate-700" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-[12px] font-semibold text-slate-800 group-hover:text-slate-900">
                      Save .drawio
                    </div>
                    <div className="text-[11px] text-slate-500 truncate">
                      Editable source file format
                    </div>
                  </div>
                </button>

                {/* 2. PNG */}
                <button
                  type="button"
                  onClick={() => {
                    setOpenSubMenu(null);
                    handleExportFormat('png');
                  }}
                  className="w-full text-left px-3 py-2 flex items-center gap-2.5 hover:bg-slate-100 transition-colors group cursor-pointer"
                >
                  <div className="w-7 h-7 rounded-lg bg-slate-100 text-slate-700 border border-slate-200 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                    <ImageIcon className="w-4 h-4 text-slate-700" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-[12px] font-semibold text-slate-800 group-hover:text-slate-900">
                      Export PNG
                    </div>
                    <div className="text-[11px] text-slate-500 truncate">
                      High-resolution 2x raster image
                    </div>
                  </div>
                </button>

                {/* 3. SVG */}
                <button
                  type="button"
                  onClick={() => {
                    setOpenSubMenu(null);
                    handleExportFormat('svg');
                  }}
                  className="w-full text-left px-3 py-2 flex items-center gap-2.5 hover:bg-slate-100 transition-colors group cursor-pointer"
                >
                  <div className="w-7 h-7 rounded-lg bg-slate-100 text-slate-700 border border-slate-200 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                    <FileCode className="w-4 h-4 text-slate-700" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-[12px] font-semibold text-slate-800 group-hover:text-slate-900">
                      Export SVG
                    </div>
                    <div className="text-[11px] text-slate-500 truncate">
                      Vector graphics for docs and web
                    </div>
                  </div>
                </button>

                {/* 4. Standalone Interactive HTML Export */}
                <button
                  type="button"
                  disabled={isExportingHtml}
                  onClick={() => {
                    setOpenSubMenu(null);
                    handleExportStandaloneHtml();
                  }}
                  className="w-full text-left px-3 py-2 flex items-center gap-2.5 hover:bg-orange-50/70 transition-colors group cursor-pointer disabled:opacity-50"
                >
                  <div className="w-7 h-7 rounded-lg bg-orange-50 text-orange-600 border border-orange-100 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                    <Globe className="w-4 h-4 text-orange-600" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[12px] font-semibold text-slate-800 group-hover:text-orange-700">
                        {isExportingHtml ? 'Generating...' : 'Interactive HTML'}
                      </span>
                      <span className="px-1.5 py-0.2 text-[9px] font-bold bg-orange-100 text-orange-800 rounded">
                        Shareable
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 truncate">
                      Offline viewer with pan, zoom & inspector
                    </div>
                  </div>
                </button>

                {/* 5. Editorial Architecture SVG Card (diagram-design) */}
                <button
                  type="button"
                  onClick={() => {
                    setOpenSubMenu(null);
                    setIsEditorialSvgOpen(true);
                  }}
                  className="w-full text-left px-3 py-2 flex items-center gap-2.5 hover:bg-orange-50/70 transition-colors group cursor-pointer"
                >
                  <div className="w-7 h-7 rounded-lg bg-orange-50 text-orange-600 border border-orange-200 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                    <Sparkles className="w-4 h-4 text-orange-600" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[12px] font-semibold text-slate-800 group-hover:text-orange-700">
                        Editorial SVG Card
                      </span>
                      <span className="px-1.5 py-0.2 text-[9px] font-bold bg-purple-100 text-purple-800 rounded">
                        diagram-design
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 truncate">
                      Publication &amp; pitch-deck card with hairline borders
                    </div>
                  </div>
                </button>

                {/* Canvas utilities divider */}
                <div className="my-1 border-t border-slate-100" />

                <div className="flex items-center justify-between px-3 py-1">
                  <button
                    type="button"
                    onClick={() => {
                      setOpenSubMenu(null);
                      handleClearCache();
                    }}
                    title="Clear Diagram Cache"
                    className="flex items-center gap-1 text-[11px] text-slate-500 hover:text-rose-600 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3 text-rose-500" />
                    <span>Clear Cache</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setOpenSubMenu(null);
                      handleClearCanvas();
                    }}
                    title="Clear Canvas"
                    className="flex items-center gap-1 text-[11px] text-slate-500 hover:text-rose-600 transition-colors cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3 text-rose-500" />
                    <span>Clear Canvas</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Settings & Credentials */}
          <button
            type="button"
            onClick={() => setIsSettingsOpen(true)}
            className="flex items-center gap-1 px-2 py-1 rounded-[5px] text-[11px] font-semibold transition-all border cursor-pointer bg-gradient-to-r from-zinc-100 via-gray-100/90 to-slate-100 hover:from-zinc-200 hover:to-slate-200 text-zinc-700 border-zinc-300/80 shadow-2xs"
            title="AI Settings & Credentials (API Key & Proxy)"
          >
            <Settings className="w-3.5 h-3.5 text-zinc-600" />
            <span className="hidden xl:inline">Settings</span>
          </button>
        </div>
      </header>

      {/* Main Draw.io Editor Canvas */}
      <main
        style={{
          flex: '1 1 0%',
          display: 'flex',
          flexDirection: 'column',
          position: 'relative',
          width: '100%',
          height: 'calc(100vh - 64px)',
          minHeight: 'calc(100vh - 64px)',
          overflow: 'hidden',
        }}
        className="flex-1 relative overflow-hidden min-h-0 w-full h-[calc(100vh-64px)] flex flex-col"
      >
        <DrawioEditor
          ref={editorRef}
          initialXml={currentXml}
          onXmlChange={handleXmlChange}
          onExportSuccess={(_, filename) => {
            showToast(`Downloaded ${filename} to your Downloads folder! ✓`);
          }}
        />

        {/* Feature #3: Excalidraw-inspired Freehand Drawing, Highlighter & Laser Pointer Overlay */}
        <FreeDrawOverlay
          isActive={isFreeDrawActive}
          onOpen={() => setIsFreeDrawActive(true)}
          onClose={() => setIsFreeDrawActive(false)}
          onToast={showToast}
        />
      </main>

      {/* Image-to-Diagram Upload Modal */}
      <ImageToDiagramModal
        isOpen={isImageModalOpen}
        onClose={() => setIsImageModalOpen(false)}
        onInsertDiagram={handleInsertDiagram}
      />

      {/* Feature #1: Prompt to Diagram Modal */}
      <PromptToDiagramModal
        isOpen={isPromptModalOpen}
        onClose={() => setIsPromptModalOpen(false)}
        onInsertDiagram={handleInsertDiagram}
      />

      {/* Feature: Architecture to AI Prompt (Reverse Prompt) */}
      <ReversePromptModal
        isOpen={isReversePromptOpen}
        onClose={() => setIsReversePromptOpen(false)}
        xml={currentXml}
        onInsertDiagram={(xml, mode) => handleInsertDiagram(xml, mode)}
      />

      {/* Feature: Explain Architecture (Flow & IO) Modal */}
      <ExplainArchitectureModal
        isOpen={isExplainModalOpen}
        onClose={() => setIsExplainModalOpen(false)}
        xml={currentXml}
      />

      {/* Feature: Ask Architecture (Guardrailed Q&A) Modal */}
      <AskArchitectureModal
        isOpen={isAskModalOpen}
        onClose={() => setIsAskModalOpen(false)}
        xml={currentXml}
      />

      {/* Feature #3: Export Code Modal */}
      <ExportCodeModal
        isOpen={isExportCodeOpen}
        onClose={() => setIsExportCodeOpen(false)}
        xml={currentXml}
        tabs={tabs}
        activeTabId={activeTabId}
      />

      {/* Editorial Architecture SVG Modal (diagram-design) */}
      <EditorialSvgModal
        isOpen={isEditorialSvgOpen}
        onClose={() => setIsEditorialSvgOpen(false)}
        xml={currentXml}
      />

      {/* Cloud Infrastructure Generator Modal (next-ai-draw-io inspired) */}
      <GenerateInfraModal
        isOpen={isGenerateInfraOpen}
        onClose={() => setIsGenerateInfraOpen(false)}
        xml={currentXml}
        onOpenInNewTab={handleOpenInfraInNewTab}
        onReplaceCanvas={async (xml) => {
          const currentDiagramXml = (await editorRef.current?.getCurrentXml()) || currentXml;
          pushUndoState(currentDiagramXml);
          saveDiagramVersion(activeTabId, currentDiagramXml, 'Before Canvas Replace');
          setVersions(getAllVersions());

          const clean = sanitizeAndHealXml(xml, true);
          editorRef.current?.loadXml(clean);
          setCurrentXml(clean);
          setTabs((prev) => {
            const updated = prev.map((t) =>
              t.id === activeTabId ? { ...t, xml: clean, modifiedAt: Date.now() } : t
            );
            localStorage.setItem('vdraw_workspace_tabs_v1', JSON.stringify(updated));
            return updated;
          });
          showToast('Updated canvas with cloud infrastructure diagram ✓');
        }}
        onAppendPage={handleAppendInfraPage}
      />

      {/* Architecture Lenses Studio Modal (20 Diagrams Suite) */}
      <ArchitectureLensesModal
        isOpen={isLensesModalOpen}
        onClose={() => setIsLensesModalOpen(false)}
        xml={currentXml}
        initialLensId={selectedLensId}
        onApplyToCanvas={async (title, lensXml) => {
          const currentDiagramXml = (await editorRef.current?.getCurrentXml()) || currentXml;
          pushUndoState(currentDiagramXml);
          saveDiagramVersion(activeTabId, currentDiagramXml, `Before Lens: ${title}`);
          setVersions(getAllVersions());

          const clean = sanitizeAndHealXml(lensXml, false);
          editorRef.current?.loadXml(clean);
          setCurrentXml(clean);
          setTabs((prev) => {
            const updated = prev.map((t) =>
              t.id === activeTabId ? { ...t, xml: clean, modifiedAt: Date.now() } : t
            );
            localStorage.setItem('vdraw_workspace_tabs_v1', JSON.stringify(updated));
            return updated;
          });
          showToast(`Applied ${title} directly to canvas ✓`);
        }}
        onOpenInNewTab={handleOpenInfraInNewTab}
        onAppendPage={handleAppendInfraPage}
      />

      {/* Feature #4: Version History Modal */}
      <VersionHistoryModal
        isOpen={isVersionHistoryOpen}
        onClose={() => setIsVersionHistoryOpen(false)}
        versions={versions}
        onRestoreVersion={(xml) => {
          editorRef.current?.loadXml(xml);
          setCurrentXml(xml);
          showToast('Restored diagram version snapshot');
        }}
        onRefreshVersions={() => setVersions(getAllVersions())}
      />

      {/* Feature #1: Architecture Security Audit Drawer */}
      <ArchitectureAuditDrawer
        isOpen={isAuditDrawerOpen}
        onClose={() => setIsAuditDrawerOpen(false)}
        auditResult={auditResult}
        isLoading={isAuditing}
        onAutoFix={handleAutoFixAuditFinding}
      />

      {/* Feature #2: Interactive Architecture Copilot Command Bar */}
      <DiagramCopilotBar
        isOpen={isCopilotBarOpen}
        onClose={() => setIsCopilotBarOpen(false)}
        currentXml={currentXml}
        onGetLatestXml={async () => (await editorRef.current?.getCurrentXml()) || currentXml}
        onApplyChanges={handleCopilotApply}
      />

      {/* Feature #6: Architecture Tech Spec & ADR Modal */}
      <TechSpecModal
        isOpen={isTechSpecOpen}
        onClose={() => setIsTechSpecOpen(false)}
        markdownDoc={techSpecDoc}
        isLoading={isGeneratingSpec}
      />

      {/* Feature #6: Traffic Flow Simulator Floating Control */}
      <TrafficSimulatorBar
        isActive={isSimulatingTraffic}
        mode={simulationMode}
        onModeChange={(m) => handleToggleTrafficSimulation(m)}
        onStop={handleStopTrafficSimulation}
        nodes={topologyNodes}
        selectedNodeId={trafficSelectedNodeId}
        onSelectNode={(nodeId) => handleToggleTrafficSimulation(undefined, nodeId)}
        flowRate={trafficFlowRate}
        onFlowRateChange={(rate) => handleToggleTrafficSimulation(undefined, undefined, rate)}
        showBadges={trafficShowBadges}
        onToggleBadges={() => handleToggleTrafficSimulation(undefined, undefined, undefined, !trafficShowBadges)}
        customMetrics={trafficCustomMetrics}
        onUpdateMetrics={(metrics) => handleToggleTrafficSimulation(undefined, undefined, undefined, undefined, metrics)}
        xml={trafficSimBaseXml || currentXml}
        isWhatIfSurge={trafficIsWhatIfSurge}
        onToggleWhatIfSurge={() => handleToggleTrafficSimulation(undefined, undefined, undefined, undefined, undefined, !trafficIsWhatIfSurge)}
        enablePackets={trafficEnablePackets}
        onTogglePackets={() => setTrafficEnablePackets(!trafficEnablePackets)}
        bottlenecks={surgeBottlenecks}
      />

      {/* Feature #4: Reverse IaC Modal */}
      <ReverseIacModal
        isOpen={isReverseIacOpen}
        onClose={() => setIsReverseIacOpen(false)}
        onInsertDiagram={handleInsertDiagram}
      />

      {/* Feature #2: Command Palette Modal */}
      <CommandPaletteModal
        isOpen={isCommandPaletteOpen}
        onClose={() => setIsCommandPaletteOpen(false)}
        commands={commandItems}
      />

      {/* Cloud Cost & FinOps Estimator Modal */}
      <CostEstimatorModal
        isOpen={isCostModalOpen}
        onClose={() => setIsCostModalOpen(false)}
        xml={currentXml}
        onGetLatestXml={async () => (await editorRef.current?.getCurrentXml()) || currentXml}
      />

      {/* Icon Beautifier Preview & Select Modal */}
      <IconBeautifierModal
        isOpen={isIconModalOpen}
        matches={detectedIconMatches}
        onClose={() => setIsIconModalOpen(false)}
        onApply={handleApplySelectedIcons}
        onSearchWeb={handleSearchWebIcons}
        isSearchingWeb={isSearchingWebIcons}
        onRefresh={handleRefreshIconMatches}
        isRefreshing={isRefreshingIcons}
      />

      {/* Feature #1: Chaos Engineering Blast Radius Floating Control */}
      <ChaosSimulatorBar
        isActive={isChaosActive}
        nodes={topologyNodes}
        selectedNodeId={chaosTargetNodeId}
        result={chaosResult}
        onSelectNode={handleSelectChaosTarget}
        onStop={handleStopChaos}
      />

      {/* Conditional Canvas Heatmaps Floating Bar */}
      <HeatmapOverlayBar
        isActive={activeHeatmapMode !== null}
        mode={activeHeatmapMode}
        result={heatmapResult}
        onSelectMode={handleApplyHeatmap}
        onClear={handleClearHeatmap}
      />

      {/* Stateless MADR 3.0 & ARB Sign-Off Modal */}
      <MadrModal
        isOpen={isMadrOpen}
        onClose={() => setIsMadrOpen(false)}
        xml={currentXml}
      />

      {/* Match-Day / 10x Traffic What-If Scale Modal */}
      <WhatIfScaleModal
        isOpen={isWhatIfOpen}
        onClose={() => setIsWhatIfOpen(false)}
        xml={currentXml}
      />

      {/* 1-Click Architectural Pattern Injectors Modal */}
      <PatternInjectorModal
        isOpen={isPatternInjectorOpen}
        onClose={() => setIsPatternInjectorOpen(false)}
        xml={currentXml}
        onInjectPattern={handleInjectPattern}
      />

      {/* Step-by-Step Request Hop Debugger Bar */}
      <RequestDebuggerBar
        isActive={debugHops.length > 0}
        hops={debugHops}
        currentIndex={debugHopIndex}
        onPrev={() => handleStepRequestDebugger(debugHopIndex - 1)}
        onNext={() => handleStepRequestDebugger(debugHopIndex + 1)}
        onClose={handleStopRequestDebugger}
      />

      {/* Feature #2: STRIDE Threat Modeling Modal */}
      <ThreatModelModal
        isOpen={isThreatModelOpen}
        onClose={() => setIsThreatModelOpen(false)}
        xml={currentXml}
      />

      {/* Feature #3: SQL DDL / Prisma to ERD Visualizer Modal */}
      <SqlToErdModal
        isOpen={isSqlErdOpen}
        onClose={() => setIsSqlErdOpen(false)}
        onInsertDiagram={handleInsertDiagram}
      />

      {/* Feature #5: Presentation & Architecture Walkthrough Mode Overlay */}
      <PresentationModeOverlay
        isActive={isPresentationActive}
        xml={presentationBaseXml || currentXml}
        onClose={handleStopPresentation}
        onFocusComponents={handlePresentationFocus}
        onExportPresentation={handleExportPresentationHtml}
      />

      {/* Feature #2: Latency, SLA & Availability Calculator Modal */}
      {slaReport && (
        <SlaLatencyModal
          isOpen={isSlaModalOpen}
          onClose={() => setIsSlaModalOpen(false)}
          report={slaReport}
        />
      )}

      {/* Data Flow Step Labels Modal */}
      <FlowLabelsModal
        isOpen={isFlowLabelsModalOpen}
        onClose={() => setIsFlowLabelsModalOpen(false)}
        xml={currentXml}
        onApplyXml={handleApplyFlowLabelsXml}
      />

      {/* AI Settings & Credentials Modal */}
      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => {
          setIsSettingsOpen(false);
          setSettingsReason(undefined);
        }}
        reason={settingsReason}
        onSaved={() => showToast('AI credentials securely encrypted and saved!')}
      />

      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-4 right-4 z-50 flex items-center gap-2 px-3 py-2 bg-[#2a2a2a] text-white text-[12px] font-medium rounded-md shadow-lg border border-[#3a3a3a] animate-in fade-in slide-in-from-bottom-1 duration-150">
          <Check className="w-3.5 h-3.5 text-emerald-400" />
          <span>{toastMessage}</span>
        </div>
      )}
    </div>
  );
};
