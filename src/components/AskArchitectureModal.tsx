import React, { useState, useEffect, useRef } from 'react';
import {
  ShieldCheck,
  X,
  Send,
  Bot,
  User,
  Sparkles,
  RefreshCw,
  Trash2,
  AlertTriangle,
  Copy,
  Check,
  PanelRightClose,
  Maximize2,
  Route,
  Flame,
  ArrowRight,
  Layers,
} from 'lucide-react';
import {
  askArchitecture,
  getSuggestedQuestions,
  ChatMessage,
} from '../services/architectureQA';
import { analyzeArchitectureTopology } from '../services/architectureExplainer';

interface AskArchitectureModalProps {
  isOpen: boolean;
  onClose: () => void;
  xml: string;
}

export const AskArchitectureModal: React.FC<AskArchitectureModalProps> = ({
  isOpen,
  onClose,
  xml,
}) => {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputQuestion, setInputQuestion] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [suggestedQuestions, setSuggestedQuestions] = useState<string[]>([]);
  const [selectedNode, setSelectedNode] = useState<string>('');
  const [copiedThread, setCopiedThread] = useState(false);

  // Feature 1: Docked Mode Toggle (Dock to right drawer vs Centered modal)
  const [isDocked, setIsDocked] = useState(false);

  // Feature 3: Path Tracer Tool State
  const [isPathTracerOpen, setIsPathTracerOpen] = useState(false);
  const [tracerSource, setTracerSource] = useState('');
  const [tracerTarget, setTracerTarget] = useState('');

  // Feature 5: Failure Simulator Tool State
  const [isFailureSimulatorOpen, setIsFailureSimulatorOpen] = useState(false);
  const [failureTargetNode, setFailureTargetNode] = useState('');

  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Extract topology components
  const topology = React.useMemo(() => {
    if (!xml) return { nodes: [], dataFlowSteps: [], entryPoints: [], terminalSinks: [] };
    return analyzeArchitectureTopology(xml);
  }, [xml]);

  // Initialize suggestions and welcome message on open
  useEffect(() => {
    if (isOpen) {
      const suggestions = getSuggestedQuestions(xml);
      setSuggestedQuestions(suggestions);

      if (messages.length === 0) {
        setMessages([
          {
            id: 'initial_greeting',
            role: 'assistant',
            content: `👋 Hello! I am the **vish.al Architecture Specialist**, bounded strictly to this active architecture diagram (${topology.nodes.length} components, ${topology.dataFlowSteps.length} connections).

Ask me anything regarding:
- 📥 **Inbound & Outbound Connections**: Pick any node to inspect all incoming sources and outgoing targets.
- 🗺️ **End-to-End Data Flows**: Trace paths between any two services.
- 💥 **"What-If" Outage Simulations**: Quantify cascading blast radius if a component experiences downtime.
- 🛡️ **Perimeter & Security Boundaries**: Uncover ingress gateways, DB boundaries, and caching tiers.

*Strict Guardrails Active: I only answer questions related to this architecture.*`,
            timestamp: Date.now(),
          },
        ]);
      }
    }
  }, [isOpen, xml]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isLoading]);

  if (!isOpen) return null;

  const handleSend = async (questionText?: string) => {
    const q = (questionText || inputQuestion).trim();
    if (!q || isLoading) return;

    const userMsg: ChatMessage = {
      id: `user_${Date.now()}`,
      role: 'user',
      content: q,
      timestamp: Date.now(),
    };

    setMessages((prev) => [...prev, userMsg]);
    setInputQuestion('');
    setIsLoading(true);

    try {
      const res = await askArchitecture(xml, q, messages);
      const assistantMsg: ChatMessage = {
        id: `assistant_${Date.now()}`,
        role: 'assistant',
        content: res.answer,
        timestamp: Date.now(),
        isGuardrailRefusal: res.isGuardrailRefusal,
        nodeCard: res.nodeCard,
        pathTrace: res.pathTrace,
        failureSimulation: res.failureSimulation,
      };
      setMessages((prev) => [...prev, assistantMsg]);
    } catch (err) {
      console.error(err);
      setMessages((prev) => [
        ...prev,
        {
          id: `error_${Date.now()}`,
          role: 'assistant',
          content: 'An error occurred while analyzing the architecture. Please try asking again.',
          timestamp: Date.now(),
        },
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleSelectNode = (nodeName: string) => {
    if (!nodeName) return;
    setSelectedNode(nodeName);
    handleSend(`Explain the inbound and outbound connections and data flows for "${nodeName}"`);
  };

  // Feature 3: Path Tracer Execution
  const handleExecutePathTrace = () => {
    if (!tracerSource || !tracerTarget) return;
    setIsPathTracerOpen(false);
    handleSend(`Trace the data flow path from "${tracerSource}" to "${tracerTarget}"`);
  };

  // Feature 5: Failure Simulation Execution
  const handleExecuteFailureSimulation = () => {
    if (!failureTargetNode) return;
    setIsFailureSimulatorOpen(false);
    handleSend(`What happens if "${failureTargetNode}" experiences an outage? (Simulate Blast Radius)`);
  };

  // Feature 7: Copy Q&A Thread as Markdown
  const handleCopyThread = () => {
    const threadMd = messages
      .map((m) => `### ${m.role === 'user' ? '👤 Architect' : '🤖 Architecture Specialist'}\n${m.content}`)
      .join('\n\n---\n\n');

    navigator.clipboard.writeText(threadMd);
    setCopiedThread(true);
    setTimeout(() => setCopiedThread(false), 2000);
  };

  const handleClearHistory = () => {
    setMessages([]);
    setSelectedNode('');
  };

  // Container styling for Docked vs Centered Modal
  const containerClasses = isDocked
    ? 'fixed top-0 right-0 h-full w-full sm:w-[480px] md:w-[520px] bg-white border-l border-slate-200/90 shadow-2xl z-40 flex flex-col animate-in slide-in-from-right duration-200'
    : 'bg-white border border-slate-200/90 shadow-2xl rounded-2xl w-full max-w-4xl h-[88vh] flex flex-col overflow-hidden animate-in zoom-in-95 duration-150';

  const backdropWrapperClasses = isDocked
    ? 'pointer-events-none' // In docked mode, let clicks pass through to canvas!
    : 'fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200';

  return (
    <div className={backdropWrapperClasses}>
      <div className={`${containerClasses} pointer-events-auto`}>
        {/* Header */}
        <div className="px-5 py-3 border-b border-slate-100 flex items-center justify-between shrink-0 bg-gradient-to-r from-orange-50/70 via-amber-50/40 to-white">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-orange-500 to-amber-500 text-white flex items-center justify-center shadow-md shrink-0">
              <Bot className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-bold text-slate-900">Ask Architecture</h2>
                <span className="px-1.5 py-0.2 rounded-full text-[9px] font-extrabold bg-emerald-100 text-emerald-800 border border-emerald-200 flex items-center gap-1">
                  <ShieldCheck className="w-2.5 h-2.5 text-emerald-600" />
                  Guardrailed
                </span>
              </div>
              <p className="text-[11px] text-slate-500">
                Component I/O, Data Flows &amp; Blast Radius
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {/* Feature 7: Copy Q&A */}
            <button
              type="button"
              onClick={handleCopyThread}
              title="Copy Q&A thread as Markdown notes"
              className="p-1.5 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer"
            >
              {copiedThread ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
            </button>

            {/* Feature 1: Dock / Undock Toggle */}
            <button
              type="button"
              onClick={() => setIsDocked(!isDocked)}
              title={isDocked ? 'Switch to Centered Dialog' : 'Dock to Right (Canvas stays interactive)'}
              className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                isDocked
                  ? 'bg-orange-100 text-orange-700 font-semibold'
                  : 'text-slate-500 hover:text-slate-800 hover:bg-slate-100'
              }`}
            >
              {isDocked ? <Maximize2 className="w-4 h-4" /> : <PanelRightClose className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={handleClearHistory}
              title="Clear conversation"
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Quick Tools Action Bar */}
        <div className="px-5 py-2 bg-slate-50 border-b border-slate-200/70 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-1.5">
            {/* Quick Node Selector Dropdown */}
            {topology.nodes.length > 0 && (
              <select
                value={selectedNode}
                onChange={(e) => handleSelectNode(e.target.value)}
                className="text-[11px] border border-slate-200 rounded-md px-2 py-1 bg-white text-slate-700 font-medium focus:ring-1 focus:ring-orange-400 focus:outline-hidden cursor-pointer max-w-[170px] truncate"
              >
                <option value="">🔍 Inspect Node I/O...</option>
                {topology.nodes.map((n) => (
                  <option key={n.id} value={n.label}>
                    {n.label} ({n.inDegree} in, {n.outDegree} out)
                  </option>
                ))}
              </select>
            )}

            {/* Feature 3: Path Tracer Tool Button */}
            <button
              type="button"
              onClick={() => {
                setIsPathTracerOpen(!isPathTracerOpen);
                setIsFailureSimulatorOpen(false);
              }}
              className={`px-2 py-1 rounded text-[11px] font-semibold border flex items-center gap-1 transition-colors cursor-pointer ${
                isPathTracerOpen
                  ? 'bg-indigo-600 text-white border-transparent'
                  : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Route className="w-3 h-3 text-indigo-500" />
              <span>Trace Path</span>
            </button>

            {/* Feature 5: Failure Simulator Tool Button */}
            <button
              type="button"
              onClick={() => {
                setIsFailureSimulatorOpen(!isFailureSimulatorOpen);
                setIsPathTracerOpen(false);
              }}
              className={`px-2 py-1 rounded text-[11px] font-semibold border flex items-center gap-1 transition-colors cursor-pointer ${
                isFailureSimulatorOpen
                  ? 'bg-rose-600 text-white border-transparent'
                  : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Flame className="w-3 h-3 text-rose-500" />
              <span>What-If Outage</span>
            </button>
          </div>

          <span className="text-[10px] text-slate-400 font-medium">
            {topology.nodes.length} nodes &bull; {topology.dataFlowSteps.length} flows
          </span>
        </div>

        {/* Feature 3: Path Tracer Drawer / Panel */}
        {isPathTracerOpen && (
          <div className="p-3 bg-indigo-50/80 border-b border-indigo-200 text-xs space-y-2 animate-in slide-in-from-top-2 duration-150">
            <div className="flex items-center justify-between text-indigo-900 font-bold">
              <span className="flex items-center gap-1.5">
                <Route className="w-3.5 h-3.5 text-indigo-600" />
                Trace Data Flow Path Across Components
              </span>
              <button
                type="button"
                onClick={() => setIsPathTracerOpen(false)}
                className="text-indigo-400 hover:text-indigo-700"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="flex flex-col sm:flex-row items-center gap-2">
              <select
                value={tracerSource}
                onChange={(e) => setTracerSource(e.target.value)}
                className="w-full sm:w-1/2 p-1.5 rounded border border-indigo-200 bg-white text-xs text-slate-800"
              >
                <option value="">Select Ingress / Source...</option>
                {topology.nodes.map((n) => (
                  <option key={n.id} value={n.label}>
                    {n.label}
                  </option>
                ))}
              </select>

              <ArrowRight className="w-4 h-4 text-indigo-400 shrink-0 hidden sm:block" />

              <select
                value={tracerTarget}
                onChange={(e) => setTracerTarget(e.target.value)}
                className="w-full sm:w-1/2 p-1.5 rounded border border-indigo-200 bg-white text-xs text-slate-800"
              >
                <option value="">Select Target / Sink...</option>
                {topology.nodes.map((n) => (
                  <option key={n.id} value={n.label}>
                    {n.label}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={handleExecutePathTrace}
                disabled={!tracerSource || !tracerTarget || tracerSource === tracerTarget}
                className="w-full sm:w-auto px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold rounded text-xs transition-colors disabled:opacity-50 shrink-0 cursor-pointer"
              >
                Trace Flow
              </button>
            </div>
          </div>
        )}

        {/* Feature 5: Failure Simulator Drawer / Panel */}
        {isFailureSimulatorOpen && (
          <div className="p-3 bg-rose-50/80 border-b border-rose-200 text-xs space-y-2 animate-in slide-in-from-top-2 duration-150">
            <div className="flex items-center justify-between text-rose-900 font-bold">
              <span className="flex items-center gap-1.5">
                <Flame className="w-3.5 h-3.5 text-rose-600" />
                "What-If" Outage &amp; Blast Radius Simulation
              </span>
              <button
                type="button"
                onClick={() => setIsFailureSimulatorOpen(false)}
                className="text-rose-400 hover:text-rose-700"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="flex items-center gap-2">
              <select
                value={failureTargetNode}
                onChange={(e) => setFailureTargetNode(e.target.value)}
                className="flex-1 p-1.5 rounded border border-rose-200 bg-white text-xs text-slate-800"
              >
                <option value="">Select Component to inject failure...</option>
                {topology.nodes.map((n) => (
                  <option key={n.id} value={n.label}>
                    {n.label} ({n.outDegree} downstream dependents)
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={handleExecuteFailureSimulation}
                disabled={!failureTargetNode}
                className="px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white font-semibold rounded text-xs transition-colors disabled:opacity-50 shrink-0 cursor-pointer"
              >
                Simulate Outage
              </button>
            </div>
          </div>
        )}

        {/* Chat Messages Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3.5 bg-slate-50/40">
          {messages.map((msg) => {
            const isUser = msg.role === 'user';
            return (
              <div
                key={msg.id}
                className={`flex gap-2.5 ${isUser ? 'justify-end' : 'justify-start'}`}
              >
                {!isUser && (
                  <div
                    className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 text-white shadow-xs mt-0.5 ${
                      msg.isGuardrailRefusal
                        ? 'bg-amber-600'
                        : 'bg-gradient-to-tr from-orange-500 to-amber-500'
                    }`}
                  >
                    {msg.isGuardrailRefusal ? (
                      <AlertTriangle className="w-3.5 h-3.5" />
                    ) : (
                      <Bot className="w-3.5 h-3.5" />
                    )}
                  </div>
                )}

                <div
                  className={`max-w-[88%] rounded-2xl px-4 py-3 text-xs leading-relaxed shadow-2xs space-y-2.5 ${
                    isUser
                      ? 'bg-gradient-to-r from-orange-500 to-amber-500 text-white font-medium rounded-br-none'
                      : msg.isGuardrailRefusal
                      ? 'bg-amber-50/90 border border-amber-200/90 text-amber-950 rounded-bl-none'
                      : 'bg-white border border-slate-200/80 text-slate-800 rounded-bl-none'
                  }`}
                >
                  {/* Markdown prose */}
                  <div className="whitespace-pre-wrap space-y-1.5">
                    {formatMarkdownMessage(msg.content)}
                  </div>

                  {/* Feature 4: Interactive Component Card in Chat */}
                  {msg.nodeCard && (
                    <div className="mt-2.5 pt-2.5 border-t border-slate-100 bg-slate-50/80 p-3 rounded-xl border space-y-2 text-slate-800">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-xs text-slate-900 flex items-center gap-1.5">
                          <Layers className="w-3.5 h-3.5 text-orange-500" />
                          {msg.nodeCard.label}
                        </span>
                        <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-white border border-slate-200 text-slate-600">
                          {msg.nodeCard.role}
                        </span>
                      </div>

                      {/* Inbound Pills */}
                      <div className="space-y-1">
                        <div className="text-[10px] font-bold text-emerald-700 uppercase tracking-wider">
                          ⬅️ Inbound Feeds ({msg.nodeCard.inbound.length}):
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {msg.nodeCard.inbound.length > 0 ? (
                            msg.nodeCard.inbound.map((inb, i) => (
                              <button
                                key={i}
                                type="button"
                                onClick={() => handleSend(`What feeds "${inb.nodeLabel}" into "${msg.nodeCard?.label}"?`)}
                                className="px-2 py-0.5 rounded text-[10px] bg-white border border-emerald-200 text-emerald-800 hover:bg-emerald-50 transition-colors cursor-pointer font-medium"
                              >
                                {inb.nodeLabel} ({inb.label})
                              </button>
                            ))
                          ) : (
                            <span className="text-[10px] text-slate-400 italic">No inbound (Ingress entrypoint)</span>
                          )}
                        </div>
                      </div>

                      {/* Outbound Pills */}
                      <div className="space-y-1">
                        <div className="text-[10px] font-bold text-blue-700 uppercase tracking-wider">
                          ➡️ Outbound Targets ({msg.nodeCard.outbound.length}):
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {msg.nodeCard.outbound.length > 0 ? (
                            msg.nodeCard.outbound.map((outb, i) => (
                              <button
                                key={i}
                                type="button"
                                onClick={() => handleSend(`What does "${msg.nodeCard?.label}" send to "${outb.nodeLabel}"?`)}
                                className="px-2 py-0.5 rounded text-[10px] bg-white border border-blue-200 text-blue-800 hover:bg-blue-50 transition-colors cursor-pointer font-medium"
                              >
                                {outb.nodeLabel} ({outb.label})
                              </button>
                            ))
                          ) : (
                            <span className="text-[10px] text-slate-400 italic">No outbound (Terminal sink)</span>
                          )}
                        </div>
                      </div>

                      {/* Blast Radius Quick Action */}
                      <div className="pt-1 flex items-center justify-between border-t border-slate-200/60">
                        <button
                          type="button"
                          onClick={() => handleSend(`What happens if "${msg.nodeCard?.label}" fails?`)}
                          className="text-[10px] font-semibold text-rose-600 hover:text-rose-800 flex items-center gap-1 cursor-pointer"
                        >
                          <Flame className="w-3 h-3 text-rose-500" />
                          Simulate Failure Blast Radius
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Feature 3: Path Trace Card */}
                  {msg.pathTrace && msg.pathTrace.found && (
                    <div className="mt-2.5 pt-2 border-t border-slate-100 bg-indigo-50/60 p-3 rounded-xl border border-indigo-200/80 space-y-1.5 text-slate-800">
                      <div className="text-[11px] font-bold text-indigo-900 flex items-center gap-1.5">
                        <Route className="w-3.5 h-3.5 text-indigo-600" />
                        Path Trajectory ({msg.pathTrace.totalHops} hops)
                      </div>
                      <div className="flex flex-wrap items-center gap-1 text-[11px]">
                        <span className="px-2 py-0.5 rounded bg-white font-bold border border-indigo-200">
                          {msg.pathTrace.source}
                        </span>
                        {msg.pathTrace.hops.map((hop, hIdx) => (
                          <React.Fragment key={hIdx}>
                            <ArrowRight className="w-3 h-3 text-indigo-500 shrink-0" />
                            <span className="px-2 py-0.5 rounded bg-white font-semibold border border-indigo-200 text-indigo-900">
                              {hop.to}
                            </span>
                          </React.Fragment>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Feature 5: Failure Simulation Card */}
                  {msg.failureSimulation && (
                    <div className="mt-2.5 pt-2 border-t border-slate-100 bg-rose-50/60 p-3 rounded-xl border border-rose-200/80 space-y-1.5 text-slate-800">
                      <div className="text-[11px] font-bold text-rose-900 flex items-center justify-between">
                        <span className="flex items-center gap-1.5">
                          <Flame className="w-3.5 h-3.5 text-rose-600" />
                          Impact Radius: {msg.failureSimulation.blastRadiusPercentage}% of system
                        </span>
                        <span className={`px-2 py-0.2 rounded text-[9px] font-extrabold ${
                          msg.failureSimulation.severity === 'CRITICAL'
                            ? 'bg-rose-600 text-white'
                            : msg.failureSimulation.severity === 'HIGH'
                            ? 'bg-orange-500 text-white'
                            : 'bg-amber-100 text-amber-800'
                        }`}>
                          {msg.failureSimulation.severity}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-600 leading-relaxed">
                        {msg.failureSimulation.mitigationAdvice}
                      </p>
                    </div>
                  )}
                </div>

                {isUser && (
                  <div className="w-7 h-7 rounded-lg bg-slate-800 text-white flex items-center justify-center shrink-0 shadow-xs mt-0.5">
                    <User className="w-3.5 h-3.5" />
                  </div>
                )}
              </div>
            );
          })}

          {isLoading && (
            <div className="flex gap-2.5 justify-start items-center">
              <div className="w-7 h-7 rounded-lg bg-gradient-to-tr from-orange-500 to-amber-500 text-white flex items-center justify-center shrink-0 shadow-xs">
                <Bot className="w-3.5 h-3.5 animate-pulse" />
              </div>
              <div className="bg-white border border-slate-200 rounded-2xl px-3.5 py-2 shadow-2xs flex items-center gap-2 text-xs text-slate-500">
                <RefreshCw className="w-3 h-3 text-orange-500 animate-spin" />
                <span>Tracing topology &amp; verifying guardrails...</span>
              </div>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* Suggested Question Chips */}
        {suggestedQuestions.length > 0 && (
          <div className="px-4 py-2 bg-white border-t border-slate-100 flex items-center gap-1.5 overflow-x-auto shrink-0">
            <span className="text-[9px] font-bold uppercase tracking-wider text-slate-400 shrink-0 flex items-center gap-1">
              <Sparkles className="w-2.5 h-2.5 text-amber-500" />
              Suggested:
            </span>
            {suggestedQuestions.map((q, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => handleSend(q)}
                disabled={isLoading}
                className="px-2.5 py-0.5 rounded-full text-[10px] bg-slate-100 hover:bg-orange-50 hover:text-orange-700 hover:border-orange-200 border border-slate-200/70 text-slate-700 whitespace-nowrap transition-colors cursor-pointer disabled:opacity-50"
              >
                {q}
              </button>
            ))}
          </div>
        )}

        {/* Input Bar */}
        <div className="p-3 sm:p-4 border-t border-slate-200/80 bg-white shrink-0">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSend();
            }}
            className="flex items-center gap-2"
          >
            <div className="relative flex-1">
              <textarea
                value={inputQuestion}
                onChange={(e) => setInputQuestion(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Ask about node I/O, trace data flows, or simulate component failures..."
                rows={1}
                disabled={isLoading}
                className="w-full pl-3.5 pr-10 py-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-orange-400/50 resize-none"
              />
              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[10px] text-slate-400 hidden sm:inline">
                Enter ↵
              </span>
            </div>

            <button
              type="submit"
              disabled={!inputQuestion.trim() || isLoading}
              className="p-2.5 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 text-white font-semibold shadow-md hover:from-orange-600 hover:to-amber-600 disabled:opacity-40 transition-all cursor-pointer shrink-0"
              title="Send question"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};

// Formats Markdown in chat messages into clean React elements
function formatMarkdownMessage(text: string): React.ReactNode {
  const lines = text.split('\n');
  return lines.map((line, i) => {
    // Headers
    if (line.startsWith('### ')) {
      return (
        <h4 key={i} className="font-bold text-xs text-slate-900 mt-2 mb-1">
          {line.replace('### ', '')}
        </h4>
      );
    }
    if (line.startsWith('#### ')) {
      return (
        <h5 key={i} className="font-bold text-[11px] text-slate-800 mt-1 mb-0.5">
          {line.replace('#### ', '')}
        </h5>
      );
    }

    // Bullet points
    if (line.startsWith('- ') || line.startsWith('* ')) {
      const content = line.replace(/^[-*]\s+/, '');
      return (
        <div key={i} className="flex items-start gap-1.5 ml-1">
          <span className="text-orange-500 text-xs mt-0.5">&bull;</span>
          <span className="text-xs">{parseInlineMarkdown(content)}</span>
        </div>
      );
    }

    // Empty lines
    if (!line.trim()) {
      return <div key={i} className="h-1" />;
    }

    return (
      <p key={i} className="text-xs">
        {parseInlineMarkdown(line)}
      </p>
    );
  });
}

function parseInlineMarkdown(text: string): React.ReactNode {
  // Regex to detect bold (**text**) and code (`code`)
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);

  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong key={idx} className="font-bold">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`')) {
      return (
        <code key={idx} className="px-1 py-0.2 rounded font-mono text-[11px] bg-slate-100 text-slate-800">
          {part.slice(1, -1)}
        </code>
      );
    }
    return part;
  });
}
