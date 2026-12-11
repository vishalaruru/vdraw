import React, { useState, useMemo } from 'react';
import {
  X,
  Sparkles,
  Cloud,
  Layers,
  Plus,
  FileCode,
} from 'lucide-react';
import {
  generateCloudInfraDiagram,
  compileDeterministicInfraDiagram,
  InfraCloudProvider,
  InfraPattern,
} from '../services/infraDiagramGenerator';
import { analyzeArchitectureTopology } from '../services/architectureExplainer';

interface GenerateInfraModalProps {
  isOpen: boolean;
  onClose: () => void;
  xml: string;
  onOpenInNewTab: (title: string, xml: string) => void;
  onReplaceCanvas: (xml: string) => void;
  onAppendPage?: (title: string, xml: string) => void;
}

export const GenerateInfraModal: React.FC<GenerateInfraModalProps> = ({
  isOpen,
  onClose,
  xml,
  onOpenInNewTab,
  onReplaceCanvas,
  onAppendPage,
}) => {
  const [provider, setProvider] = useState<InfraCloudProvider>('AWS');
  const [pattern, setPattern] = useState<InfraPattern>('multi-az-vpc');
  const [region, setRegion] = useState('eu-west-1');
  const [destination, setDestination] = useState<'new-tab' | 'new-page' | 'replace'>('new-tab');
  const [customPrompt, setCustomPrompt] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);

  // Extract topology metrics for the reference card
  const analysis = useMemo(() => {
    if (!xml || xml.length < 150) return null;
    try {
      return analyzeArchitectureTopology(xml);
    } catch (e) {
      console.warn('Failed to analyze topology:', e);
      return null;
    }
  }, [xml]);

  if (!isOpen) return null;

  const handleGenerate = async () => {
    setIsGenerating(true);
    try {
      const res = await generateCloudInfraDiagram(xml, {
        provider,
        pattern,
        region,
        customPrompt: customPrompt.trim() || undefined,
      });

      if (destination === 'new-tab') {
        onOpenInNewTab(res.title, res.xml);
        onClose();
      } else if (destination === 'replace') {
        onReplaceCanvas(res.xml);
        onClose();
      } else if (destination === 'new-page' && onAppendPage) {
        onAppendPage(res.title, res.xml);
        onClose();
      } else {
        // Fallback to new tab
        onOpenInNewTab(res.title, res.xml);
        onClose();
      }
    } catch (err) {
      console.error('Failed to generate infra diagram:', err);
      // Fallback to deterministic
      const fallback = compileDeterministicInfraDiagram(xml, { provider, pattern, region });
      onOpenInNewTab(fallback.title, fallback.xml);
      onClose();
    } finally {
      setIsGenerating(false);
    }
  };

  const PROVIDER_OPTIONS: { id: InfraCloudProvider; label: string; iconColor: string; description: string }[] = [
    {
      id: 'AWS',
      label: 'Amazon Web Services (AWS)',
      iconColor: '#FF9900',
      description: 'VPC, Route53, CloudFront, ALB, EKS/ECS, RDS Multi-AZ & S3',
    },
    {
      id: 'GCP',
      label: 'Google Cloud Platform (GCP)',
      iconColor: '#4285F4',
      description: 'VPC Network, Cloud Armor, Cloud Load Balancing, GKE, Cloud SQL',
    },
    {
      id: 'Azure',
      label: 'Microsoft Azure',
      iconColor: '#0078D4',
      description: 'VNet, Azure Front Door, Application Gateway, AKS, Azure SQL',
    },
    {
      id: 'Kubernetes',
      label: 'Kubernetes Cloud-Native',
      iconColor: '#326CE5',
      description: 'Ingress Controller, Namespaces, Deployments, StatefulSets & PVCs',
    },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="bg-white border border-slate-200/90 shadow-2xl rounded-2xl w-full max-w-3xl overflow-hidden flex flex-col max-h-[92vh] animate-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between shrink-0 bg-gradient-to-r from-blue-50/70 via-indigo-50/40 to-white">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-blue-600 to-indigo-600 text-white flex items-center justify-center shadow-md">
              <Cloud className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-slate-900">
                  Generate Cloud Infrastructure Diagram
                </h2>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-indigo-100 text-indigo-800 border border-indigo-200">
                  next-ai-draw-io inspired
                </span>
              </div>
              <p className="text-xs text-slate-500">
                Transforms active logical architecture into production-grade Cloud VPC &amp; Subnets
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 overflow-y-auto space-y-5 flex-1">
          {/* Reference Understanding Card (from Explain Architecture) */}
          <div className="p-4 rounded-xl border border-indigo-100 bg-indigo-50/40 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-900 flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-indigo-600" />
                Semantic Architecture Reference
              </span>
              <span className="text-[10px] font-mono text-indigo-600 bg-white px-2 py-0.5 rounded-md border border-indigo-200">
                Powered by Explain Architecture Engine
              </span>
            </div>

            {analysis ? (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1 text-xs">
                <div className="bg-white p-2.5 rounded-lg border border-slate-200">
                  <span className="text-[10px] text-slate-400 block font-semibold">COMPONENTS</span>
                  <span className="font-bold text-slate-800 text-sm">{analysis.nodes.length} Nodes</span>
                </div>
                <div className="bg-white p-2.5 rounded-lg border border-slate-200">
                  <span className="text-[10px] text-slate-400 block font-semibold">DATA FLOWS</span>
                  <span className="font-bold text-slate-800 text-sm">{analysis.dataFlowSteps.length} Hops</span>
                </div>
                <div className="bg-white p-2.5 rounded-lg border border-slate-200">
                  <span className="text-[10px] text-slate-400 block font-semibold">COMPOSITE SLA</span>
                  <span className="font-bold text-emerald-600 text-sm">{analysis.slaReport.overallCompositeAvailability}%</span>
                </div>
                <div className="bg-white p-2.5 rounded-lg border border-slate-200">
                  <span className="text-[10px] text-slate-400 block font-semibold">ENTRYPOINTS</span>
                  <span className="font-bold text-orange-600 text-sm truncate block" title={analysis.entryPoints.join(', ')}>
                    {analysis.entryPoints[0] || 'Client Apps'}
                  </span>
                </div>
              </div>
            ) : (
              <p className="text-xs text-slate-600">
                Active canvas topology will be analyzed to automatically map all microservices, databases, queues, and gateways into appropriate cloud infrastructure tiers.
              </p>
            )}
          </div>

          {/* 1. Cloud Provider Selection */}
          <div className="space-y-2">
            <label className="text-xs font-bold text-slate-800 block">
              1. Target Cloud Provider &amp; Icon Library
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {PROVIDER_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setProvider(opt.id);
                    if (opt.id === 'AWS') setRegion('eu-west-1');
                    else if (opt.id === 'GCP') setRegion('europe-west1');
                    else if (opt.id === 'Azure') setRegion('westeurope');
                    else setRegion('cluster-prod');
                  }}
                  className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex items-start gap-3 ${
                    provider === opt.id
                      ? 'border-indigo-600 bg-indigo-50/50 shadow-xs ring-1 ring-indigo-500'
                      : 'border-slate-200 bg-white hover:bg-slate-50'
                  }`}
                >
                  <div
                    style={{ backgroundColor: opt.iconColor + '20', color: opt.iconColor }}
                    className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 font-bold text-xs"
                  >
                    {opt.id.slice(0, 3)}
                  </div>
                  <div>
                    <div className="text-xs font-bold text-slate-900">{opt.label}</div>
                    <div className="text-[11px] text-slate-500 leading-snug">{opt.description}</div>
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* 2. Architecture Pattern & Region */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-800 block">
                2. Infrastructure Architecture Pattern
              </label>
              <select
                value={pattern}
                onChange={(e) => setPattern(e.target.value as InfraPattern)}
                className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 cursor-pointer"
              >
                <option value="multi-az-vpc">Multi-AZ High Availability VPC (3-Tier Subnets)</option>
                <option value="serverless">Serverless Event-Driven Grid (Lambda/API Gateway/Dynamo)</option>
                <option value="hybrid-k8s">Managed Kubernetes Cluster (EKS/GKE with Ingress)</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-800 block">
                Region / Cluster Scope
              </label>
              <input
                type="text"
                value={region}
                onChange={(e) => setRegion(e.target.value)}
                placeholder="e.g. eu-west-1, us-east-1"
                className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-mono text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
              />
            </div>
          </div>

          {/* 3. Destination Target */}
          <div className="space-y-2">
            <label className="text-xs font-bold text-slate-800 block">
              3. Generation Destination
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
              <button
                type="button"
                onClick={() => setDestination('new-tab')}
                className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                  destination === 'new-tab'
                    ? 'border-indigo-600 bg-indigo-50/50 ring-1 ring-indigo-500 font-bold text-indigo-900'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center gap-1.5 mb-1 text-indigo-700">
                  <Plus className="w-4 h-4" />
                  <span>Open in New Tab</span>
                </div>
                <p className="text-[11px] font-normal text-slate-500">
                  Keeps your logical architecture safe in Tab 1 and opens cloud infra in Tab 2.
                </p>
              </button>

              <button
                type="button"
                onClick={() => setDestination('new-page')}
                className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                  destination === 'new-page'
                    ? 'border-indigo-600 bg-indigo-50/50 ring-1 ring-indigo-500 font-bold text-indigo-900'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center gap-1.5 mb-1 text-indigo-700">
                  <FileCode className="w-4 h-4" />
                  <span>New Page in Diagram</span>
                </div>
                <p className="text-[11px] font-normal text-slate-500">
                  Appends as Page-2 inside the same Draw.io diagram file.
                </p>
              </button>

              <button
                type="button"
                onClick={() => setDestination('replace')}
                className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                  destination === 'replace'
                    ? 'border-indigo-600 bg-indigo-50/50 ring-1 ring-indigo-500 font-bold text-indigo-900'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center gap-1.5 mb-1 text-indigo-700">
                  <Layers className="w-4 h-4" />
                  <span>Replace Canvas</span>
                </div>
                <p className="text-[11px] font-normal text-slate-500">
                  Overwrites the current canvas directly with the new infrastructure blueprint.
                </p>
              </button>
            </div>
          </div>

          {/* 4. Optional Custom Prompt Directives */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-slate-800">
                4. Custom Architecture Requirements (Optional)
              </label>
              <span className="text-[10.5px] text-slate-400">
                e.g. &quot;Add cross-region S3 replication and CloudWatch alarms&quot;
              </span>
            </div>
            <textarea
              value={customPrompt}
              onChange={(e) => setCustomPrompt(e.target.value)}
              placeholder="e.g. Size for 500k RPS with Amazon Aurora PostgreSQL Multi-AZ and Redis Cluster..."
              rows={2}
              className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 resize-none"
            />
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 border-t border-slate-100 bg-slate-50 flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <span className="w-2 h-2 rounded-full bg-emerald-500" />
            <span>Guaranteed valid Draw.io XML with official cloud stencils</span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={isGenerating}
              className="px-3.5 py-1.5 border border-slate-200 hover:bg-slate-100 text-slate-700 rounded-xl text-xs font-semibold transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleGenerate}
              disabled={isGenerating}
              className="px-4 py-2 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white rounded-xl text-xs font-bold flex items-center gap-2 shadow-xs transition-all cursor-pointer disabled:opacity-50"
            >
              {isGenerating ? (
                <>
                  <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  <span>Synthesizing Cloud Infrastructure...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  <span>Generate {provider} Infrastructure Diagram</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
