import React, { useState, useEffect, useMemo } from 'react';
import {
  Network,
  X,
  Copy,
  Check,
  RefreshCw,
  Search,
  ArrowRight,
  Database,
  Layers,
  Zap,
  ShieldCheck,
  Server,
  Activity,
  Sparkles,
  Users,
  Code2,
  Palette,
  CloudCog,
  Radio,
  Clock,
  AlertTriangle,
  Terminal,
  Download,
  Printer,
  FileText,
  CheckCircle2,
  XCircle,
  GitBranch,
  ChevronRight,
  ShieldAlert,
  HelpCircle,
  BookOpen,
} from 'lucide-react';
import {
  explainArchitecture,
  ArchitectureExplanationResult,
  NodeFlowExplanation,
  generateExecutiveHtmlReport,
} from '../services/architectureExplainer';
import { MermaidViewer } from './MermaidViewer';

interface ExplainArchitectureModalProps {
  isOpen: boolean;
  onClose: () => void;
  xml: string;
}

type AudienceTab =
  | 'layman'
  | 'developer'
  | 'designer'
  | 'devops'
  | 'protocols'
  | 'nodes'
  | 'steps'
  | 'mermaid';

export const ExplainArchitectureModal: React.FC<ExplainArchitectureModalProps> = ({
  isOpen,
  onClose,
  xml,
}) => {
  const [activeTab, setActiveTab] = useState<AudienceTab>('layman');
  const [isLoading, setIsLoading] = useState(false);
  const [result, setResult] = useState<ArchitectureExplanationResult | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [nodeFilter, setNodeFilter] = useState<'all' | 'entry' | 'processing' | 'database' | 'sink'>('all');
  const [copiedMd, setCopiedMd] = useState(false);
  const [selectedNode, setSelectedNode] = useState<NodeFlowExplanation | null>(null);
  const [showMermaidCode, setShowMermaidCode] = useState(false);

  const fetchExplanation = async () => {
    setIsLoading(true);
    try {
      const res = await explainArchitecture(xml);
      setResult(res);
      if (res.nodes.length > 0 && !selectedNode) {
        setSelectedNode(res.nodes[0]);
      }
    } catch (err) {
      console.error('Failed to explain architecture:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      setResult(null);
      fetchExplanation();
    }
  }, [isOpen, xml]);

  const filteredNodes = useMemo(() => {
    if (!result) return [];
    return result.nodes.filter((node) => {
      const matchesSearch =
        node.label.toLowerCase().includes(searchTerm.toLowerCase()) ||
        node.role.toLowerCase().includes(searchTerm.toLowerCase()) ||
        node.purpose.toLowerCase().includes(searchTerm.toLowerCase());

      if (!matchesSearch) return false;

      if (nodeFilter === 'entry') return node.inDegree === 0 && node.outDegree > 0;
      if (nodeFilter === 'sink') return node.outDegree === 0 && node.inDegree > 0;
      if (nodeFilter === 'database') return node.type === 'database' || node.type === 'cache';
      if (nodeFilter === 'processing') return node.inDegree > 0 && node.outDegree > 0;

      return true;
    });
  }, [result, searchTerm, nodeFilter]);

  if (!isOpen) return null;

  const buildMarkdownReport = (): string => {
    if (!result) return '';
    return `# ${result.title}
**Architectural Pattern:** ${result.architecturePattern}
**Composite Availability:** ${result.slaSummary.availabilityPct}% (${result.slaSummary.slaTier})
**Summary:** ${result.summary}

---

## 1. High-Level Overview (For Laymen & Non-Technical Stakeholders)
### 🎒 Explain Like I'm 10 (ELI10)
${result.layman.eli10}

### 👔 The Big Picture (Executive Overview)
${result.layman.bigPicture}

### 🗺️ The User Journey (Step-by-Step Experience)
${result.layman.userJourney.map((step) => `${step}`).join('\n')}

### 📈 Business Value, ROI & Strategic Advantage
${result.layman.businessValue}

${result.layman.stakeholderFaqs && result.layman.stakeholderFaqs.length > 0 ? `### 💬 Executive Stakeholder FAQs
${result.layman.stakeholderFaqs.map((faq) => `**Q: ${faq.question}**\n${faq.answer}\n`).join('\n')}` : ''}

---

## 2. Implementation & Application Flow (For Software Developers)
### Inbound & Egress Paths
${result.developer.inboundEgressPaths}

### Communication Patterns & Protocols
${result.developer.communicationProtocols}

### State & Data Stores
${result.developer.stateDataStores}

### Dependency & Blast Radius
${result.developer.dependencyBlastRadius}

### Error Handling & Fallbacks
${result.developer.errorHandlingFallbacks}

${result.developer.apiDataContracts ? `### API Data Contracts & Schema Standards
${result.developer.apiDataContracts}
` : ''}
### Inter-Service Protocol Matrix
| Source | Target | Protocol | Pattern | Auth & Encryption | Caching |
|---|---|---|---|---|---|
${result.protocolMatrix
  .map(
    (p) =>
      `| ${p.source} | ${p.target} | ${p.protocol} | ${p.pattern} | ${p.authEncryption} | ${p.cachingStrategy} |`
  )
  .join('\n')}

---

## 3. User Experience & Interface Touchpoints (For UI/UX Designers)
### Front-End Interfaces & Entry Points
${result.designer.frontEndInterfaces}

### Latency & State Feedback
${result.designer.latencyFeedback}

### Real-Time vs. Polling UI Updates
${result.designer.realTimeVsPolling}

### Error States & Graceful Degradation
${result.designer.errorStatesDegradation}

${result.designer.responsiveGuidelines ? `### Responsive Viewports & Accessibility Guidelines
${result.designer.responsiveGuidelines}
` : ''}
---

## 4. Infrastructure, Reliability & Security (For DevOps & Cloud Engineers)
### Network Boundaries & Isolation
${result.devops.networkBoundaries}

### Hosting & Compute Runtime
${result.devops.computeRuntime}

### Data Protection & Compliance
${result.devops.dataProtectionSecurity}

### Observability & Telemetry
${result.devops.observabilityTelemetry}

${result.devops.deploymentDisasterRecovery ? `### Progressive Delivery & Disaster Recovery
${result.devops.deploymentDisasterRecovery}
` : ''}

### Security Scorecard
- **Compliance Grade:** ${result.securityScorecard.complianceRating}
- **Perimeter WAF:** ${result.securityScorecard.perimeterWafPresent ? 'Enabled' : 'Missing'}
- **In-Transit Encryption:** ${result.securityScorecard.transitEncryptionTls ? 'Enforced' : 'Unencrypted'}
- **Database Isolation:** ${result.securityScorecard.databaseIsolated ? 'Isolated' : 'Public/Exposed'}
- **Async Decoupling:** ${result.securityScorecard.asyncQueueDecoupling ? 'Present' : 'Synchronous Blocking'}
- **Single Points of Failure (${result.securityScorecard.spofCount}):** ${
      result.securityScorecard.spofList.length > 0
        ? result.securityScorecard.spofList.join(', ')
        : 'None identified'
    }

---

## 5. Mermaid Architecture Topology
\`\`\`mermaid
${result.mermaidFlowchart}
\`\`\`

---

## 6. Step-by-Step Sequential Data Flow
${result.dataFlowSteps
  .map(
    (s) =>
      `${s.step}. **${s.from}** ➔ **${s.to}** (\`${s.protocolOrLabel}\`): ${s.description}`
  )
  .join('\n')}
`;
  };

  const handleCopyMarkdown = () => {
    const md = buildMarkdownReport();
    navigator.clipboard.writeText(md);
    setCopiedMd(true);
    setTimeout(() => setCopiedMd(false), 2000);
  };

  const handleDownloadMarkdown = () => {
    const md = buildMarkdownReport();
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `architecture-explanation-${Date.now()}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportHtml = () => {
    if (!result) return;
    const html = generateExecutiveHtmlReport(result);
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `architecture-executive-brief-${Date.now()}.html`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handlePrintPdf = () => {
    if (!result) return;
    // Use an isolated hidden iframe to print the executive HTML report directly.
    // This completely avoids window.print() capturing the main window, dark backdrop overlay,
    // and canvas iframe which causes the canvas to turn black.
    const html = generateExecutiveHtmlReport(result);
    const printFrame = document.createElement('iframe');
    printFrame.style.position = 'fixed';
    printFrame.style.right = '0';
    printFrame.style.bottom = '0';
    printFrame.style.width = '0';
    printFrame.style.height = '0';
    printFrame.style.border = '0';
    document.body.appendChild(printFrame);

    const doc = printFrame.contentWindow?.document;
    if (doc) {
      doc.open();
      doc.write(html);
      doc.close();
      printFrame.contentWindow?.focus();
      setTimeout(() => {
        printFrame.contentWindow?.print();
        setTimeout(() => {
          if (document.body.contains(printFrame)) {
            document.body.removeChild(printFrame);
          }
        }, 2000);
      }, 300);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="bg-white border border-slate-200/90 shadow-2xl rounded-2xl w-full max-w-6xl h-[92vh] flex flex-col overflow-hidden animate-in zoom-in-95 duration-150">
        
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between shrink-0 bg-gradient-to-r from-orange-50/70 via-amber-50/40 to-white">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-orange-500 to-amber-500 text-white flex items-center justify-center shadow-md">
              <Network className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-slate-900">Explain Architecture</h2>
                {result?.isAiGenerated ? (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-gradient-to-r from-orange-500 to-amber-500 text-white flex items-center gap-1 shadow-2xs">
                    <Sparkles className="w-2.5 h-2.5" />
                    AI Multi-Audience Engine
                  </span>
                ) : (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 text-slate-700 border border-slate-200">
                    Deterministic Topology Analysis
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500">
                Multi-perspective breakdown for Laymen, Software Developers, UI/UX Designers &amp; DevOps
              </p>
            </div>
          </div>

          {/* Action Toolbar */}
          <div className="flex items-center gap-1.5 flex-wrap justify-end">
            {/* Copy Markdown */}
            <button
              type="button"
              onClick={handleCopyMarkdown}
              disabled={!result || isLoading}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer disabled:opacity-50"
              title="Copy markdown report to clipboard"
            >
              {copiedMd ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                  <span className="text-emerald-700 font-bold">Copied!</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 text-slate-500" />
                  <span>Copy MD</span>
                </>
              )}
            </button>

            {/* Download MD */}
            <button
              type="button"
              onClick={handleDownloadMarkdown}
              disabled={!result || isLoading}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer disabled:opacity-50"
              title="Download architecture explanation as a Markdown file"
            >
              <Download className="w-3.5 h-3.5 text-slate-500" />
              <span>.md</span>
            </button>

            {/* Export Standalone HTML Brief */}
            <button
              type="button"
              onClick={handleExportHtml}
              disabled={!result || isLoading}
              className="px-2.5 py-1.5 rounded-lg bg-orange-50 border border-orange-200 text-orange-700 hover:bg-orange-100 text-xs font-bold flex items-center gap-1 transition-colors cursor-pointer disabled:opacity-50"
              title="Export publication-ready standalone HTML executive brief"
            >
              <FileText className="w-3.5 h-3.5 text-orange-600" />
              <span>HTML Brief</span>
            </button>

            {/* Print / PDF */}
            <button
              type="button"
              onClick={handlePrintPdf}
              disabled={!result || isLoading}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer disabled:opacity-50"
              title="Print or export as PDF"
            >
              <Printer className="w-3.5 h-3.5 text-slate-500" />
              <span>PDF</span>
            </button>

            {/* Re-analyze */}
            <button
              type="button"
              onClick={fetchExplanation}
              disabled={isLoading}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer disabled:opacity-50"
              title="Re-analyze active architecture"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-slate-500 ${isLoading ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Refresh</span>
            </button>

            {/* Close */}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer ml-1"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Executive Metrics Bar */}
        {result && !isLoading && result.nodes.length > 0 && (
          <div className="px-6 py-2 bg-slate-50/80 border-b border-slate-200/60 flex items-center justify-between text-xs overflow-x-auto gap-4">
            <div className="flex items-center gap-4 shrink-0">
              <div className="flex items-center gap-1.5">
                <span className="text-slate-400 font-medium">Pattern:</span>
                <span className="font-bold text-slate-800 bg-white px-2 py-0.5 rounded border border-slate-200/70">
                  {result.architecturePattern}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="text-slate-400 font-medium">Availability:</span>
                <span className="font-bold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded border border-indigo-200/60">
                  {result.slaSummary.availabilityPct}% ({result.slaSummary.slaTier})
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="text-slate-400 font-medium">P95 Latency:</span>
                <span className="font-bold text-slate-800 bg-white px-2 py-0.5 rounded border border-slate-200/70">
                  ~{result.slaSummary.criticalPathP95Ms} ms
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="text-slate-400 font-medium">Security Grade:</span>
                <span
                  className={`font-black px-2 py-0.5 rounded border ${
                    result.securityScorecard.complianceRating === 'A'
                      ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                      : result.securityScorecard.complianceRating === 'B'
                      ? 'bg-blue-50 text-blue-800 border-blue-200'
                      : result.securityScorecard.complianceRating === 'C'
                      ? 'bg-amber-50 text-amber-800 border-amber-200'
                      : 'bg-rose-50 text-rose-800 border-rose-200'
                  }`}
                >
                  Grade {result.securityScorecard.complianceRating}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setShowMermaidCode(!showMermaidCode)}
                className="text-[11px] font-semibold text-orange-600 hover:text-orange-700 flex items-center gap-1 cursor-pointer"
              >
                <GitBranch className="w-3.5 h-3.5" />
                <span>{showMermaidCode ? 'Hide Mermaid DSL' : 'View Mermaid Flow'}</span>
              </button>
            </div>
          </div>
        )}

        {/* Mermaid Collapsible Drawer */}
        {showMermaidCode && result?.mermaidFlowchart && (
          <div className="p-4 bg-slate-900 border-b border-slate-800 text-slate-200 shrink-0 transition-all">
            <MermaidViewer
              code={result.mermaidFlowchart}
              height="320px"
              title="Mermaid Flowchart Specification"
              initialTheme="tokyo-night"
            />
          </div>
        )}

        {/* 7 Interactive Perspective Tabs */}
        <div className="px-6 border-b border-slate-100 flex items-center justify-between bg-white overflow-x-auto">
          <div className="flex items-center gap-1">
            {/* 1. Layman Tab */}
            <button
              type="button"
              onClick={() => setActiveTab('layman')}
              className={`px-3.5 py-3 text-xs font-bold border-b-2 transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                activeTab === 'layman'
                  ? 'border-orange-500 text-orange-600'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>👔 Layman &amp; Stakeholder</span>
            </button>

            {/* 2. Developer Tab */}
            <button
              type="button"
              onClick={() => setActiveTab('developer')}
              className={`px-3.5 py-3 text-xs font-bold border-b-2 transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                activeTab === 'developer'
                  ? 'border-orange-500 text-orange-600'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <Code2 className="w-3.5 h-3.5" />
              <span>💻 Software Developer</span>
            </button>

            {/* 3. UI/UX Designer Tab */}
            <button
              type="button"
              onClick={() => setActiveTab('designer')}
              className={`px-3.5 py-3 text-xs font-bold border-b-2 transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                activeTab === 'designer'
                  ? 'border-orange-500 text-orange-600'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <Palette className="w-3.5 h-3.5" />
              <span>🎨 UI/UX Designer</span>
            </button>

            {/* 4. DevOps Tab */}
            <button
              type="button"
              onClick={() => setActiveTab('devops')}
              className={`px-3.5 py-3 text-xs font-bold border-b-2 transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                activeTab === 'devops'
                  ? 'border-orange-500 text-orange-600'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <CloudCog className="w-3.5 h-3.5" />
              <span>🚀 DevOps &amp; Cloud</span>
            </button>

            {/* 5. Protocol Matrix Tab */}
            <button
              type="button"
              onClick={() => setActiveTab('protocols')}
              className={`px-3.5 py-3 text-xs font-bold border-b-2 transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                activeTab === 'protocols'
                  ? 'border-orange-500 text-orange-600'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <Radio className="w-3.5 h-3.5" />
              <span>🔌 Protocol Matrix</span>
              {result && (
                <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-slate-100 text-slate-600 border border-slate-200">
                  {result.protocolMatrix.length}
                </span>
              )}
            </button>

            {/* 6. Inbound & Outbound Directory Tab */}
            <button
              type="button"
              onClick={() => setActiveTab('nodes')}
              className={`px-3.5 py-3 text-xs font-bold border-b-2 transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                activeTab === 'nodes'
                  ? 'border-orange-500 text-orange-600'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <Server className="w-3.5 h-3.5" />
              <span>🏛️ Node I/O Directory</span>
              {result && (
                <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-slate-200/80 text-slate-700">
                  {result.nodes.length}
                </span>
              )}
            </button>

            {/* 7. Data Flow Steps Tab */}
            <button
              type="button"
              onClick={() => setActiveTab('steps')}
              className={`px-3.5 py-3 text-xs font-bold border-b-2 transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                activeTab === 'steps'
                  ? 'border-orange-500 text-orange-600'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <Activity className="w-3.5 h-3.5" />
              <span>⚡ Data Flow Hops</span>
              {result && (
                <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-slate-200/80 text-slate-700">
                  {result.dataFlowSteps.length}
                </span>
              )}
            </button>

            {/* 8. Visual Mermaid Flowchart Tab */}
            <button
              type="button"
              onClick={() => setActiveTab('mermaid')}
              className={`px-3.5 py-3 text-xs font-bold border-b-2 transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                activeTab === 'mermaid'
                  ? 'border-orange-500 text-orange-600'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <GitBranch className="w-3.5 h-3.5" />
              <span>🧜‍♀️ Visual Mermaid</span>
            </button>
          </div>
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-6 bg-slate-50/30">
          {isLoading ? (
            <div className="h-full flex flex-col items-center justify-center space-y-4 py-20">
              <div className="relative">
                <div className="w-16 h-16 rounded-2xl bg-orange-500/10 border border-orange-200 flex items-center justify-center animate-pulse">
                  <Network className="w-8 h-8 text-orange-600 animate-spin" />
                </div>
                <Sparkles className="w-5 h-5 text-amber-500 absolute -top-1 -right-1 animate-ping" />
              </div>
              <div className="text-center">
                <h3 className="text-sm font-bold text-slate-800">Synthesizing Role-Based Architecture Perspectives...</h3>
                <p className="text-xs text-slate-500 mt-1 max-w-sm">
                  Generating tailored explanations for Layman, Developer, UI/UX Designer, and DevOps roles with protocol matrices and SLA profiles.
                </p>
              </div>
            </div>
          ) : !result || result.nodes.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-20 px-4 text-center max-w-md mx-auto">
              <div className="w-16 h-16 rounded-2xl bg-amber-50 text-amber-500 border border-amber-200 flex items-center justify-center mb-4 shadow-sm">
                <Network className="w-8 h-8 opacity-70" />
              </div>
              <h3 className="text-base font-bold text-slate-800">Canvas is Empty</h3>
              <p className="text-xs text-slate-500 mt-1.5 mb-6 leading-relaxed">
                No architecture components or connectors were detected on the canvas. Add components from the sidebar, draw your architecture, or open a sample diagram to generate multi-perspective explanations (ELI10, Developer, Designer, DevOps) and SLA metrics.
              </p>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 bg-orange-500 hover:bg-orange-600 text-white rounded-xl text-xs font-bold transition-all shadow-sm cursor-pointer"
              >
                Close &amp; Draw on Canvas
              </button>
            </div>
          ) : activeTab === 'layman' ? (
            /* TAB 1: LAYMAN & NON-TECHNICAL STAKEHOLDERS */
            <div className="space-y-6 max-w-4xl mx-auto">
              <div className="bg-gradient-to-br from-orange-50/60 via-amber-50/30 to-white rounded-xl p-5 border border-orange-200/70 shadow-xs">
                <div className="flex items-center gap-2 mb-2">
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-orange-600 text-white uppercase tracking-wider">
                    {result.architecturePattern}
                  </span>
                  <span className="text-xs font-semibold text-slate-500">
                    Non-Technical Overview
                  </span>
                </div>
                <h3 className="text-base font-bold text-slate-900 mb-1">{result.title}</h3>
                <p className="text-xs leading-relaxed text-slate-700">{result.summary}</p>
              </div>

              {/* 🎒 EXPLAIN LIKE I'M 10 (ELI10) */}
              <div className="bg-gradient-to-br from-amber-50 via-orange-50/40 to-white rounded-2xl p-6 border-2 border-amber-300 shadow-sm space-y-3">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div className="flex items-center gap-2">
                    <span className="px-3 py-1 rounded-full text-xs font-black bg-amber-500 text-white uppercase tracking-wider shadow-xs flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5" />
                      🎒 Explain Like I'm 10 (ELI10)
                    </span>
                    <span className="text-xs font-bold text-amber-900">
                      Story-based explanation using everyday analogies
                    </span>
                  </div>
                  <span className="text-[11px] text-amber-700 font-medium bg-amber-100/70 px-2.5 py-0.5 rounded-md border border-amber-200">
                    Kid &amp; Executive Friendly
                  </span>
                </div>
                <p className="text-xs sm:text-[13px] text-slate-800 leading-relaxed font-normal whitespace-pre-line pt-2 border-t border-amber-200/60">
                  {result.layman.eli10}
                </p>
              </div>

              {/* 📖 PLAIN-ENGLISH JARGON BUSTER (EVERYDAY REAL-WORLD ANALOGIES) */}
              {result.layman.analogies && result.layman.analogies.length > 0 && (
                <div className="bg-white rounded-2xl p-6 border-2 border-indigo-200/80 shadow-sm space-y-4">
                  <div className="flex items-center justify-between flex-wrap gap-2 border-b border-indigo-100 pb-3">
                    <div className="flex items-center gap-2">
                      <span className="px-3 py-1 rounded-full text-xs font-black bg-indigo-600 text-white uppercase tracking-wider shadow-xs flex items-center gap-1.5">
                        <BookOpen className="w-3.5 h-3.5" />
                        📖 Plain-English Jargon Buster
                      </span>
                      <span className="text-xs font-bold text-indigo-950">
                        Every system component translated into real-world analogies
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-[10.5px] text-slate-500 font-mono bg-indigo-50 border border-indigo-100 px-2.5 py-0.5 rounded-full">
                        Powered by nontechnical.dev &amp; ByteByteGo
                      </span>
                      <span className="text-xs font-semibold text-indigo-700 bg-indigo-100/60 px-2.5 py-0.5 rounded-md">
                        {result.layman.analogies.length} Components
                      </span>
                    </div>
                  </div>

                  {/* Grid of Analogy Cards */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 pt-1">
                    {result.layman.analogies.map((item, idx) => (
                      <div
                        key={idx}
                        className="p-4 rounded-xl border border-slate-200 bg-slate-50/60 hover:bg-white hover:border-indigo-300 hover:shadow-xs transition-all flex flex-col justify-between"
                      >
                        <div className="space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-slate-900 text-xs flex items-center gap-1.5">
                              <span className="w-2 h-2 rounded-full bg-indigo-500" />
                              {item.componentName}
                            </span>
                            <span className="text-[10px] font-semibold text-slate-500 bg-white border border-slate-200 px-2 py-0.5 rounded-md">
                              {item.category}
                            </span>
                          </div>

                          <div className="bg-indigo-50/70 border border-indigo-100 rounded-lg p-2.5">
                            <span className="text-[11px] font-extrabold text-indigo-900 block mb-0.5">
                              🍽️ {item.everydayAnalogy}
                            </span>
                            <p className="text-[11.5px] text-slate-700 leading-snug">
                              {item.plainEnglishRole}
                            </p>
                          </div>
                        </div>

                        <div className="mt-3 pt-2.5 border-t border-slate-200/80 grid grid-cols-1 gap-1.5 text-[11px]">
                          <div>
                            <span className="font-bold text-emerald-700">Why we need it: </span>
                            <span className="text-slate-600">{item.whyWeNeedIt}</span>
                          </div>
                          <div>
                            <span className="font-bold text-rose-700">What if it fails: </span>
                            <span className="text-slate-600">{item.whatIfItFails}</span>
                          </div>
                          <div className="flex items-center justify-end pt-1">
                            <span className="text-[9.5px] font-mono text-slate-400">
                              Framework: {item.analogyOrigin}
                            </span>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* The Big Picture (Executive Overview) */}
              <div className="p-5 rounded-xl border border-slate-200 bg-white shadow-2xs space-y-3">
                <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-900 uppercase tracking-wider">
                    <Users className="w-4 h-4 text-orange-500" />
                    <span>The Big Picture (Executive Architectural Overview)</span>
                  </div>
                  <span className="text-[10.5px] font-semibold text-slate-400 bg-slate-50 px-2 py-0.5 rounded">
                    Comprehensive Narrative
                  </span>
                </div>
                <p className="text-xs sm:text-[12.5px] text-slate-700 leading-relaxed font-normal whitespace-pre-line">
                  {result.layman.bigPicture}
                </p>
              </div>

              {/* The User Journey */}
              <div className="p-5 rounded-xl border border-slate-200 bg-white shadow-2xs space-y-3">
                <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-900 uppercase tracking-wider">
                    <Zap className="w-4 h-4 text-amber-500" />
                    <span>The User Journey (Step-by-Step Experience)</span>
                  </div>
                  <span className="text-[10.5px] font-semibold text-slate-400 bg-slate-50 px-2 py-0.5 rounded">
                    {result.layman.userJourney.length} Stages
                  </span>
                </div>
                <div className="space-y-2.5">
                  {result.layman.userJourney.map((step, idx) => (
                    <div key={idx} className="flex items-start gap-3 p-3.5 rounded-lg bg-slate-50/90 border border-slate-200/70 hover:border-orange-200 transition-colors">
                      <div className="w-6 h-6 rounded-full bg-orange-500 text-white flex items-center justify-center text-xs font-bold shrink-0 mt-0.5 shadow-2xs">
                        {idx + 1}
                      </div>
                      <p className="text-xs sm:text-[12px] text-slate-700 leading-relaxed">{step}</p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Business Value & Strategic ROI */}
              <div className="p-5 rounded-xl border border-emerald-200 bg-emerald-50/40 shadow-2xs space-y-3">
                <div className="flex items-center justify-between border-b border-emerald-200/60 pb-2.5">
                  <div className="flex items-center gap-2 text-xs font-bold text-emerald-900 uppercase tracking-wider">
                    <ShieldCheck className="w-4 h-4 text-emerald-600" />
                    <span>Business Value, ROI &amp; Strategic Advantage</span>
                  </div>
                  <span className="text-[10.5px] font-bold text-emerald-700 bg-emerald-100/80 px-2 py-0.5 rounded border border-emerald-200">
                    Executive Brief
                  </span>
                </div>
                <p className="text-xs sm:text-[12.5px] text-emerald-950 leading-relaxed font-normal whitespace-pre-line">
                  {result.layman.businessValue}
                </p>
              </div>

              {/* Executive Stakeholder FAQs */}
              {result.layman.stakeholderFaqs && result.layman.stakeholderFaqs.length > 0 && (
                <div className="p-5 rounded-xl border border-slate-200 bg-white shadow-2xs space-y-3">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                    <div className="flex items-center gap-2 text-xs font-bold text-slate-900 uppercase tracking-wider">
                      <HelpCircle className="w-4 h-4 text-indigo-500" />
                      <span>Executive Stakeholder FAQs (Key Answers for Leadership)</span>
                    </div>
                    <span className="text-[10.5px] font-semibold text-slate-400 bg-slate-50 px-2 py-0.5 rounded">
                      C-Level &amp; VP Guide
                    </span>
                  </div>
                  <div className="space-y-3">
                    {result.layman.stakeholderFaqs.map((faq, idx) => (
                      <div key={idx} className="p-3.5 rounded-lg bg-slate-50/80 border border-slate-200/80 space-y-1.5">
                        <div className="text-xs font-bold text-slate-900 flex items-start gap-2">
                          <span className="w-4 h-4 rounded-full bg-indigo-100 text-indigo-700 text-[10px] font-extrabold flex items-center justify-center shrink-0 mt-0.5">Q</span>
                          <span>{faq.question}</span>
                        </div>
                        <p className="text-xs text-slate-600 leading-relaxed pl-6 font-normal">
                          {faq.answer}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : activeTab === 'developer' ? (
            /* TAB 2: SOFTWARE DEVELOPER */
            <div className="space-y-6 max-w-4xl mx-auto">
              <div className="bg-slate-900 text-white p-5 rounded-xl shadow-xs space-y-2">
                <div className="flex items-center gap-2 text-xs text-emerald-400 font-mono">
                  <Terminal className="w-4 h-4" />
                  <span>Developer Technical Specification</span>
                </div>
                <h3 className="text-sm font-bold">{result.title} — Application Flow</h3>
                <p className="text-xs text-slate-300 leading-relaxed">{result.summary}</p>
              </div>

              {/* Inbound & Egress Paths */}
              <div className="p-4 rounded-xl border border-slate-200 bg-white shadow-2xs space-y-2">
                <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                  <ArrowRight className="w-4 h-4 text-orange-500" />
                  Inbound &amp; Egress Paths
                </h4>
                <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-line">{result.developer.inboundEgressPaths}</p>
              </div>

              {/* Communication Patterns & Protocols */}
              <div className="p-4 rounded-xl border border-slate-200 bg-white shadow-2xs space-y-2">
                <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                  <Radio className="w-4 h-4 text-indigo-500" />
                  Communication Patterns &amp; Protocols (Sync vs Async)
                </h4>
                <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-line">{result.developer.communicationProtocols}</p>
              </div>

              {/* State & Data Stores */}
              <div className="p-4 rounded-xl border border-slate-200 bg-white shadow-2xs space-y-2">
                <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                  <Database className="w-4 h-4 text-purple-500" />
                  State, Caching Strategies &amp; Persistence Guarantees
                </h4>
                <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-line">{result.developer.stateDataStores}</p>
              </div>

              {/* Dependency & Blast Radius */}
              <div className="p-4 rounded-xl border border-slate-200 bg-white shadow-2xs space-y-2">
                <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 text-rose-500" />
                  Dependency Triggers &amp; Critical Failure Blast Radius
                </h4>
                <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-line">{result.developer.dependencyBlastRadius}</p>
              </div>

              {/* Error Handling & Fallbacks */}
              <div className="p-4 rounded-xl border border-slate-200 bg-white shadow-2xs space-y-2">
                <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-emerald-500" />
                  Error Handling, Retries, Circuit Breakers &amp; DLQs
                </h4>
                <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-line">{result.developer.errorHandlingFallbacks}</p>
              </div>

              {/* API Contracts & Schemas */}
              {result.developer.apiDataContracts && (
                <div className="p-4 rounded-xl border border-slate-200 bg-white shadow-2xs space-y-2">
                  <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                    <Code2 className="w-4 h-4 text-cyan-600" />
                    API Contracts, Event Schemas &amp; Distributed Tracing
                  </h4>
                  <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-line">{result.developer.apiDataContracts}</p>
                </div>
              )}
            </div>
          ) : activeTab === 'designer' ? (
            /* TAB 3: UI/UX DESIGNER */
            <div className="space-y-6 max-w-4xl mx-auto">
              <div className="bg-gradient-to-br from-indigo-50/70 via-purple-50/40 to-white rounded-xl p-5 border border-indigo-200 shadow-xs space-y-2">
                <div className="flex items-center gap-2 text-xs font-bold text-indigo-700">
                  <Palette className="w-4 h-4" />
                  <span>UI/UX Architecture &amp; User Touchpoint Analysis</span>
                </div>
                <h3 className="text-sm font-bold text-slate-900">{result.title}</h3>
                <p className="text-xs text-slate-700 leading-relaxed">
                  Design guidelines for perceived latency, optimistic UI states, push updates, and graceful error degradation.
                </p>
              </div>

              {/* Front-End Interfaces & Entry Points */}
              <div className="p-4 rounded-xl border border-slate-200 bg-white shadow-2xs space-y-2">
                <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                  <Layers className="w-4 h-4 text-indigo-500" />
                  Front-End Interfaces &amp; Client Touchpoints
                </h4>
                <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-line">{result.designer.frontEndInterfaces}</p>
              </div>

              {/* Latency & State Feedback */}
              <div className="p-4 rounded-xl border border-slate-200 bg-white shadow-2xs space-y-2">
                <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                  <Clock className="w-4 h-4 text-amber-500" />
                  Latency &amp; State Feedback (Optimistic UI &amp; Skeleton Loaders)
                </h4>
                <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-line">{result.designer.latencyFeedback}</p>
              </div>

              {/* Real-Time vs. Polling UI Updates */}
              <div className="p-4 rounded-xl border border-slate-200 bg-white shadow-2xs space-y-2">
                <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                  <Radio className="w-4 h-4 text-emerald-500" />
                  Real-Time Push (WebSockets/SSE) vs. Polling Updates
                </h4>
                <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-line">{result.designer.realTimeVsPolling}</p>
              </div>

              {/* Error States & Graceful Degradation */}
              <div className="p-4 rounded-xl border border-slate-200 bg-white shadow-2xs space-y-2">
                <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 text-rose-500" />
                  Error States, Network Timeouts &amp; Graceful Degradation
                </h4>
                <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-line">{result.designer.errorStatesDegradation}</p>
              </div>

              {/* Responsive & Accessibility Guidelines */}
              {result.designer.responsiveGuidelines && (
                <div className="p-4 rounded-xl border border-slate-200 bg-white shadow-2xs space-y-2">
                  <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-purple-600" />
                    Responsive Viewports &amp; Accessibility (WCAG AAA)
                  </h4>
                  <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-line">{result.designer.responsiveGuidelines}</p>
                </div>
              )}
            </div>
          ) : activeTab === 'devops' ? (
            /* TAB 4: DEVOPS & CLOUD ENGINEER */
            <div className="space-y-6 max-w-4xl mx-auto">
              <div className="bg-gradient-to-br from-cyan-50/70 via-blue-50/40 to-white rounded-xl p-5 border border-cyan-200 shadow-xs space-y-2">
                <div className="flex items-center gap-2 text-xs font-bold text-cyan-800">
                  <CloudCog className="w-4 h-4" />
                  <span>DevOps, Cloud Infrastructure &amp; Security Engineering</span>
                </div>
                <h3 className="text-sm font-bold text-slate-900">{result.title}</h3>
                <p className="text-xs text-slate-700 leading-relaxed">
                  Infrastructure topology, VPC isolation, compute runtimes, encryption standards, and observability frameworks.
                </p>
              </div>

              {/* Zero-Trust & Cloud Security Scorecard */}
              <div className="p-5 rounded-xl border border-slate-200 bg-white shadow-2xs space-y-4">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-5 h-5 text-emerald-600" />
                    <div>
                      <h4 className="text-xs font-bold text-slate-900">Zero-Trust &amp; Cloud Security Scorecard</h4>
                      <p className="text-[11px] text-slate-500">Continuous posture audit against enterprise baseline</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-slate-500">Security Rating:</span>
                    <span
                      className={`text-xs font-black px-2.5 py-0.5 rounded-full border ${
                        result.securityScorecard.complianceRating === 'A'
                          ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                          : result.securityScorecard.complianceRating === 'B'
                          ? 'bg-blue-100 text-blue-800 border-blue-300'
                          : result.securityScorecard.complianceRating === 'C'
                          ? 'bg-amber-100 text-amber-800 border-amber-300'
                          : 'bg-rose-100 text-rose-800 border-rose-300'
                      }`}
                    >
                      GRADE {result.securityScorecard.complianceRating}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="p-3 rounded-lg border border-slate-200 flex items-center justify-between">
                    <span className="text-slate-700 font-medium">Perimeter WAF / Reverse Proxy</span>
                    {result.securityScorecard.perimeterWafPresent ? (
                      <span className="flex items-center gap-1 text-emerald-600 font-bold">
                        <CheckCircle2 className="w-4 h-4" /> Enforced
                      </span>
                    ) : (
                      <span className="flex items-center gap-1 text-amber-600 font-bold">
                        <AlertTriangle className="w-4 h-4" /> Not Detected
                      </span>
                    )}
                  </div>

                  <div className="p-3 rounded-lg border border-slate-200 flex items-center justify-between">
                    <span className="text-slate-700 font-medium">In-Transit Encryption (TLS/mTLS)</span>
                    {result.securityScorecard.transitEncryptionTls ? (
                      <span className="flex items-center gap-1 text-emerald-600 font-bold">
                        <CheckCircle2 className="w-4 h-4" /> Enforced
                      </span>
                    ) : (
                      <span className="flex items-center gap-1 text-rose-600 font-bold">
                        <XCircle className="w-4 h-4" /> Plaintext Risk
                      </span>
                    )}
                  </div>

                  <div className="p-3 rounded-lg border border-slate-200 flex items-center justify-between">
                    <span className="text-slate-700 font-medium">Database Tier Isolation</span>
                    {result.securityScorecard.databaseIsolated ? (
                      <span className="flex items-center gap-1 text-emerald-600 font-bold">
                        <CheckCircle2 className="w-4 h-4" /> Private Subnet
                      </span>
                    ) : (
                      <span className="flex items-center gap-1 text-amber-600 font-bold">
                        <AlertTriangle className="w-4 h-4" /> Check Exposure
                      </span>
                    )}
                  </div>

                  <div className="p-3 rounded-lg border border-slate-200 flex items-center justify-between">
                    <span className="text-slate-700 font-medium">Asynchronous Decoupling</span>
                    {result.securityScorecard.asyncQueueDecoupling ? (
                      <span className="flex items-center gap-1 text-emerald-600 font-bold">
                        <CheckCircle2 className="w-4 h-4" /> Queued / Kafka
                      </span>
                    ) : (
                      <span className="flex items-center gap-1 text-slate-500 font-bold">
                        <span>Sync Blocking</span>
                      </span>
                    )}
                  </div>
                </div>

                {/* SPOF Banner */}
                {result.securityScorecard.spofCount > 0 ? (
                  <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-900 space-y-1">
                    <div className="font-bold flex items-center gap-1.5 text-rose-950">
                      <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0" />
                      <span>{result.securityScorecard.spofCount} Single Point(s) of Failure Detected</span>
                    </div>
                    <p className="text-[11px] text-rose-800">
                      The following components lack redundant failover paths: {result.securityScorecard.spofList.join(', ')}. Recommend multi-AZ active-passive or clustering.
                    </p>
                  </div>
                ) : (
                  <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>No single points of failure detected in primary data routing.</span>
                  </div>
                )}
              </div>

              {/* SLA & Downtime Budget Profile */}
              <div className="p-5 rounded-xl border border-slate-200 bg-white shadow-2xs space-y-3">
                <div className="flex items-center gap-2 text-xs font-bold text-indigo-700 uppercase tracking-wider">
                  <Activity className="w-4 h-4 text-indigo-600" />
                  <span>Composite SLA &amp; Reliability Profile</span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="p-3 rounded-lg bg-slate-50 border border-slate-200/80">
                    <div className="text-[10px] text-slate-500 uppercase font-semibold">Availability</div>
                    <div className="text-lg font-black text-indigo-700 mt-0.5">{result.slaSummary.availabilityPct}%</div>
                    <div className="text-[10px] text-slate-400">{result.slaSummary.slaTier}</div>
                  </div>
                  <div className="p-3 rounded-lg bg-slate-50 border border-slate-200/80">
                    <div className="text-[10px] text-slate-500 uppercase font-semibold">Monthly Downtime</div>
                    <div className="text-lg font-black text-slate-800 mt-0.5">{result.slaSummary.monthlyDowntimeBudget}</div>
                    <div className="text-[10px] text-slate-400">Error budget allowance</div>
                  </div>
                  <div className="p-3 rounded-lg bg-slate-50 border border-slate-200/80">
                    <div className="text-[10px] text-slate-500 uppercase font-semibold">Critical Path P95</div>
                    <div className="text-lg font-black text-slate-800 mt-0.5">{result.slaSummary.criticalPathP95Ms} ms</div>
                    <div className="text-[10px] text-slate-400">Estimated worst-case</div>
                  </div>
                  <div className="p-3 rounded-lg bg-slate-50 border border-slate-200/80">
                    <div className="text-[10px] text-slate-500 uppercase font-semibold">Total Nodes</div>
                    <div className="text-lg font-black text-slate-800 mt-0.5">{result.nodes.length}</div>
                    <div className="text-[10px] text-slate-400">{result.entryPoints.length} in / {result.terminalSinks.length} out</div>
                  </div>
                </div>

                {/* Latency Origin Attribution Indicators */}
                {result.slaSummary.indicatorBreakdown && result.slaSummary.indicatorBreakdown.length > 0 && (
                  <div className="pt-2.5 border-t border-slate-100 flex flex-wrap items-center gap-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      Origin Attribution:
                    </span>
                    {result.slaSummary.indicatorBreakdown.map((item) => (
                      <span
                        key={item.type}
                        className={`px-2.5 py-0.5 rounded-md text-[10.5px] font-bold border flex items-center gap-1 shadow-2xs ${item.badgeClass}`}
                      >
                        <span>{item.icon}</span>
                        <span>{item.label}:</span>
                        <span>{item.totalP95Ms} ms</span>
                        <span className="opacity-75">({item.percentage}%)</span>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {/* Network Boundaries & Isolation */}
              <div className="p-4 rounded-xl border border-slate-200 bg-white shadow-2xs space-y-2">
                <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-blue-500" />
                  Network Boundaries, VPCs, Subnets &amp; Ingress Points
                </h4>
                <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-line">{result.devops.networkBoundaries}</p>
              </div>

              {/* Hosting & Compute Runtime */}
              <div className="p-4 rounded-xl border border-slate-200 bg-white shadow-2xs space-y-2">
                <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                  <Server className="w-4 h-4 text-indigo-500" />
                  Hosting Paradigms, Containers (K8s/ECS) &amp; Auto-Scaling
                </h4>
                <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-line">{result.devops.computeRuntime}</p>
              </div>

              {/* Data Protection & Compliance */}
              <div className="p-4 rounded-xl border border-slate-200 bg-white shadow-2xs space-y-2">
                <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                  <Database className="w-4 h-4 text-emerald-500" />
                  Data Protection, Encryption (TLS/KMS) &amp; Least-Privilege IAM
                </h4>
                <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-line">{result.devops.dataProtectionSecurity}</p>
              </div>

              {/* Observability & Telemetry */}
              <div className="p-4 rounded-xl border border-slate-200 bg-white shadow-2xs space-y-2">
                <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                  <Activity className="w-4 h-4 text-amber-500" />
                  Observability, Distributed Tracing &amp; Health Probes
                </h4>
                <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-line">{result.devops.observabilityTelemetry}</p>
              </div>

              {/* Progressive Delivery & Disaster Recovery */}
              {result.devops.deploymentDisasterRecovery && (
                <div className="p-4 rounded-xl border border-slate-200 bg-white shadow-2xs space-y-2">
                  <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                    <RefreshCw className="w-4 h-4 text-emerald-500" />
                    Progressive Delivery (Canary/Blue-Green) &amp; Disaster Recovery
                  </h4>
                  <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-line">{result.devops.deploymentDisasterRecovery}</p>
                </div>
              )}
            </div>
          ) : activeTab === 'protocols' ? (
            /* TAB 5: PROTOCOL & INTEGRATION MATRIX */
            <div className="space-y-4 max-w-5xl mx-auto">
              <div className="bg-slate-50/70 p-3.5 rounded-xl border border-slate-200 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2">
                <div>
                  <h4 className="text-xs font-bold text-slate-800">Inter-Service Communication &amp; Protocol Matrix</h4>
                  <p className="text-[11px] text-slate-500">
                    Comprehensive transport protocols, integration styles, encryption and caching policies
                  </p>
                </div>
                <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200">
                  {result.protocolMatrix.length} Link(s) Profiled
                </span>
              </div>

              <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-2xs">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50/80 border-b border-slate-200 text-slate-600 font-semibold text-[11px]">
                        <th className="py-2.5 px-3">Source Node</th>
                        <th className="py-2.5 px-3">Target Node</th>
                        <th className="py-2.5 px-3">Protocol</th>
                        <th className="py-2.5 px-3">Pattern</th>
                        <th className="py-2.5 px-3">Auth / Encryption</th>
                        <th className="py-2.5 px-3">Caching Strategy</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {result.protocolMatrix.map((item, idx) => (
                        <tr key={idx} className="hover:bg-slate-50/70 transition-colors">
                          <td className="py-2.5 px-3 font-bold text-slate-900">{item.source}</td>
                          <td className="py-2.5 px-3 font-bold text-slate-900">{item.target}</td>
                          <td className="py-2.5 px-3">
                            <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-semibold border border-slate-200">
                              {item.protocol}
                            </span>
                          </td>
                          <td className="py-2.5 px-3">
                            <span
                              className={`text-[10px] font-semibold px-2 py-0.5 rounded ${
                                item.pattern.includes('Asynchronous')
                                  ? 'bg-purple-50 text-purple-700 border border-purple-200'
                                  : item.pattern.includes('Streaming')
                                  ? 'bg-blue-50 text-blue-700 border border-blue-200'
                                  : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              }`}
                            >
                              {item.pattern}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-slate-600">{item.authEncryption}</td>
                          <td className="py-2.5 px-3 text-slate-500 italic">{item.cachingStrategy}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          ) : activeTab === 'nodes' ? (
            /* TAB 6: NODE I/O DIRECTORY + DEEP-DIVE DRAWER */
            <div className="flex flex-col lg:flex-row gap-4 max-w-6xl mx-auto">
              {/* Nodes Column */}
              <div className="flex-1 space-y-4">
                <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-white p-3 rounded-xl border border-slate-200/80">
                  <div className="relative w-full sm:w-64">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      placeholder="Search components or roles..."
                      className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-hidden focus:ring-1 focus:ring-orange-400 focus:bg-white"
                    />
                  </div>

                  <div className="flex items-center gap-1 w-full sm:w-auto overflow-x-auto pb-1 sm:pb-0">
                    <button
                      type="button"
                      onClick={() => setNodeFilter('all')}
                      className={`px-2.5 py-1 rounded-md text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                        nodeFilter === 'all'
                          ? 'bg-orange-500 text-white'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      All ({result.nodes.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setNodeFilter('entry')}
                      className={`px-2.5 py-1 rounded-md text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                        nodeFilter === 'entry'
                          ? 'bg-orange-500 text-white'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      Entry ({result.entryPoints.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setNodeFilter('processing')}
                      className={`px-2.5 py-1 rounded-md text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                        nodeFilter === 'processing'
                          ? 'bg-orange-500 text-white'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      Processing ({result.nodes.filter((n) => n.inDegree > 0 && n.outDegree > 0).length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setNodeFilter('database')}
                      className={`px-2.5 py-1 rounded-md text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                        nodeFilter === 'database'
                          ? 'bg-orange-500 text-white'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      DB ({result.nodes.filter((n) => n.type === 'database' || n.type === 'cache').length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setNodeFilter('sink')}
                      className={`px-2.5 py-1 rounded-md text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                        nodeFilter === 'sink'
                          ? 'bg-orange-500 text-white'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      Sinks ({result.terminalSinks.length})
                    </button>
                  </div>
                </div>

                {/* Nodes List */}
                <div className="grid grid-cols-1 gap-3">
                  {filteredNodes.map((node) => {
                    const isSelected = selectedNode?.id === node.id;
                    return (
                      <div
                        key={node.id}
                        onClick={() => setSelectedNode(node)}
                        className={`p-4 rounded-xl border cursor-pointer transition-all ${
                          isSelected
                            ? 'border-orange-500 bg-orange-50/20 shadow-md ring-1 ring-orange-400'
                            : 'border-slate-200 bg-white shadow-2xs hover:border-slate-300'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-sm text-slate-900">{node.label}</span>
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 text-slate-600 border border-slate-200">
                              {node.role}
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5 text-xs">
                            <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 font-semibold border border-emerald-200/60">
                              In: {node.inDegree}
                            </span>
                            <span className="px-2 py-0.5 rounded bg-blue-50 text-blue-700 font-semibold border border-blue-200/60">
                              Out: {node.outDegree}
                            </span>
                            <ChevronRight className={`w-4 h-4 text-slate-400 transition-transform ${isSelected ? 'rotate-90 text-orange-500' : ''}`} />
                          </div>
                        </div>

                        <p className="text-xs text-slate-600 mt-2 line-clamp-2">{node.purpose}</p>

                        <div className="flex items-center justify-between text-[11px] text-slate-400 pt-2 mt-2 border-t border-slate-50">
                          <span>{node.inbound.length} Inbound Feeds &bull; {node.outbound.length} Outbound Targets</span>
                          <span className="text-orange-600 font-semibold hover:underline">Click for Deep Dive &rarr;</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Node-Level Deep-Dive Slide-Over Drawer */}
              {selectedNode && (
                <div className="w-full lg:w-96 bg-white border border-slate-200 rounded-xl p-5 shadow-lg space-y-4 shrink-0 self-start sticky top-2 animate-in slide-in-from-right-4 duration-200">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                    <div>
                      <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400">Component Profile</span>
                      <h3 className="text-base font-bold text-slate-900">{selectedNode.label}</h3>
                    </div>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-orange-100 text-orange-800">
                      {selectedNode.type}
                    </span>
                  </div>

                  <div>
                    <div className="text-[11px] font-bold text-slate-700 uppercase mb-1">Role &amp; Primary Purpose</div>
                    <p className="text-xs text-slate-600 leading-relaxed bg-slate-50 p-2.5 rounded-lg border border-slate-200/60">
                      {selectedNode.purpose}
                    </p>
                  </div>

                  {/* Inbound Details */}
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-bold text-emerald-700 flex items-center justify-between">
                      <span>⬅️ Inbound Feeders ({selectedNode.inbound.length})</span>
                      <span className="text-[10px] text-slate-400">Upstream sources</span>
                    </div>
                    {selectedNode.inbound.length > 0 ? (
                      <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                        {selectedNode.inbound.map((inb, i) => (
                          <div key={i} className="text-xs p-2 rounded-lg bg-emerald-50/40 border border-emerald-200/70">
                            <div className="flex items-center justify-between">
                              <span className="font-bold text-slate-900">{inb.nodeLabel}</span>
                              <span className="font-mono text-[9px] px-1.5 py-0.2 rounded bg-white text-emerald-800 border border-emerald-200">
                                {inb.label}
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-500 mt-0.5">{inb.description}</div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="text-xs text-slate-400 italic bg-slate-50 p-2 rounded">
                        No upstream feeders (Ingestion Entrypoint)
                      </div>
                    )}
                  </div>

                  {/* Outbound Details */}
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-bold text-blue-700 flex items-center justify-between">
                      <span>➡️ Outbound Targets ({selectedNode.outbound.length})</span>
                      <span className="text-[10px] text-slate-400">Downstream receivers</span>
                    </div>
                    {selectedNode.outbound.length > 0 ? (
                      <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                        {selectedNode.outbound.map((outb, i) => (
                          <div key={i} className="text-xs p-2 rounded-lg bg-blue-50/40 border border-blue-200/70">
                            <div className="flex items-center justify-between">
                              <span className="font-bold text-slate-900">{outb.nodeLabel}</span>
                              <span className="font-mono text-[9px] px-1.5 py-0.2 rounded bg-white text-blue-800 border border-blue-200">
                                {outb.label}
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-500 mt-0.5">{outb.description}</div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="text-xs text-slate-400 italic bg-slate-50 p-2 rounded">
                        No downstream targets (Terminal Egress Sink)
                      </div>
                    )}
                  </div>

                  {/* Upstream & Blast Radius */}
                  <div className="space-y-2 pt-2 border-t border-slate-100 text-xs">
                    {selectedNode.upstreamTriggers && (
                      <div className="bg-slate-50 p-2.5 rounded-lg border border-slate-200">
                        <strong className="text-slate-800 block text-[11px]">Direct Upstream Trigger:</strong>
                        <span className="text-slate-600 text-[11px]">{selectedNode.upstreamTriggers}</span>
                      </div>
                    )}
                    {selectedNode.blastRadius && (
                      <div className="bg-rose-50/60 p-2.5 rounded-lg border border-rose-200 text-rose-900">
                        <strong className="text-rose-950 block text-[11px]">Critical Blast Radius:</strong>
                        <span className="text-rose-800 text-[11px]">{selectedNode.blastRadius}</span>
                      </div>
                    )}
                    {selectedNode.dataTransformation && (
                      <div className="bg-amber-50/60 p-2.5 rounded-lg border border-amber-200 text-amber-900">
                        <strong className="text-amber-950 block text-[11px]">Data Transformation:</strong>
                        <span className="text-amber-800 text-[11px]">{selectedNode.dataTransformation}</span>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          ) : activeTab === 'steps' ? (
            /* TAB 7: DATA FLOW HOPS */
            <div className="space-y-4 max-w-4xl mx-auto">
              <div className="bg-slate-50/70 p-3.5 rounded-xl border border-slate-200 flex items-center justify-between">
                <div>
                  <h4 className="text-xs font-bold text-slate-800">Sequential Data Flow Hops</h4>
                  <p className="text-[11px] text-slate-500">
                    Step-by-step propagation of payloads, events, and RPC calls across components
                  </p>
                </div>
                <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-orange-100 text-orange-800">
                  {result.dataFlowSteps.length} Hops Total
                </span>
              </div>

              <div className="space-y-2.5">
                {result.dataFlowSteps.map((step) => {
                  const categoryBadgeColor =
                    step.category === 'ingestion'
                      ? 'bg-orange-50 text-orange-700 border-orange-200'
                      : step.category === 'storage'
                      ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                      : step.category === 'async-event'
                      ? 'bg-purple-50 text-purple-700 border-purple-200'
                      : step.category === 'distribution'
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : 'bg-slate-100 text-slate-700 border-slate-200';

                  return (
                    <div
                      key={step.step}
                      className="p-3.5 rounded-xl border border-slate-200 bg-white hover:border-orange-200 transition-colors flex items-start gap-3.5"
                    >
                      <div className="w-7 h-7 rounded-full bg-slate-100 border border-slate-200 flex items-center justify-center text-xs font-bold text-slate-700 shrink-0">
                        {step.step}
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2 mb-1">
                          <span className="font-bold text-xs text-slate-900">{step.from}</span>
                          <ArrowRight className="w-3.5 h-3.5 text-orange-500 shrink-0" />
                          <span className="font-bold text-xs text-slate-900">{step.to}</span>
                          <span className="px-2 py-0.2 rounded font-mono text-[10px] bg-slate-100 text-slate-700">
                            {step.protocolOrLabel}
                          </span>
                          <span className={`px-2 py-0.2 rounded text-[10px] font-semibold border ${categoryBadgeColor}`}>
                            {step.category}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600">{step.description}</p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : activeTab === 'mermaid' ? (
            /* TAB 8: BEAUTIFUL MERMAID VIEWER */
            <div className="max-w-5xl mx-auto space-y-4">
              <div className="bg-slate-50/70 p-3.5 rounded-xl border border-slate-200 flex items-center justify-between">
                <div>
                  <h4 className="text-xs font-bold text-slate-800">Interactive Mermaid Architecture Flowchart</h4>
                  <p className="text-[11px] text-slate-500">
                    Compiled directly from Draw.io topology graph via beautiful-mermaid with theme switching and SVG export
                  </p>
                </div>
                <span className="text-[10px] text-purple-700 font-mono bg-purple-50 border border-purple-200 px-2.5 py-0.5 rounded-full font-bold">
                  Zero DOM Dependency • Pure SVG
                </span>
              </div>

              <MermaidViewer
                code={result.mermaidFlowchart}
                height="540px"
                initialTheme="zinc-light"
                title="System Topology Flowchart"
              />
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
};