import React, { useState, useMemo, useEffect } from 'react';
import { Code2, Copy, Check, X, FileTerminal, Box, Download, Layers, ShieldCheck } from 'lucide-react';
import { generateMermaidJs, generateDockerCompose } from '../services/codeGenerators';
import { generateProductionTerraform, detectInfrastructureDiagram } from '../services/terraformGenerator';
import { MermaidViewer } from './MermaidViewer';
import { DiagramTab } from '../types/features';

interface ExportCodeModalProps {
  isOpen: boolean;
  onClose: () => void;
  xml: string;
  tabs?: DiagramTab[];
  activeTabId?: string;
}

export const ExportCodeModal: React.FC<ExportCodeModalProps> = ({
  isOpen,
  onClose,
  xml,
  tabs,
  activeTabId,
}) => {
  const [activeTab, setActiveTab] = useState<'mermaid' | 'terraform' | 'docker'>('terraform');
  const [copied, setCopied] = useState(false);
  const [sourceMode, setSourceMode] = useState<'infra' | 'active'>('infra');

  // Detect whether an infrastructure diagram exists in current canvas or workspace tabs
  const detection = useMemo(() => {
    return detectInfrastructureDiagram(xml, tabs, activeTabId);
  }, [xml, tabs, activeTabId]);

  // Default to infra mode if infra exists, else active canvas
  useEffect(() => {
    if (detection.hasInfra) {
      setSourceMode('infra');
    } else {
      setSourceMode('active');
    }
  }, [detection.hasInfra]);

  if (!isOpen) return null;

  const targetXml =
    sourceMode === 'infra' && detection.infraXml ? detection.infraXml : xml;

  const getCode = () => {
    switch (activeTab) {
      case 'mermaid':
        return generateMermaidJs(targetXml);
      case 'terraform':
        return generateProductionTerraform({
          xml,
          infraXml: detection.infraXml,
          tabs,
          activeTabId,
          sourceMode: detection.hasInfra ? sourceMode : 'active',
        });
      case 'docker':
        return generateDockerCompose(targetXml);
    }
  };

  const codeContent = getCode();

  const handleCopy = () => {
    navigator.clipboard.writeText(codeContent);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownload = () => {
    const filename =
      activeTab === 'terraform'
        ? 'main.tf'
        : activeTab === 'docker'
        ? 'docker-compose.yml'
        : 'diagram.mmd';
    const mime =
      activeTab === 'terraform'
        ? 'text/plain;charset=utf-8'
        : activeTab === 'docker'
        ? 'application/x-yaml;charset=utf-8'
        : 'text/vnd.mermaid;charset=utf-8';

    const blob = new Blob([codeContent], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  };

  return (
    <div className="fixed inset-0 bg-black/45 backdrop-blur-xs z-50 flex items-center justify-center p-4 animate-in fade-in duration-150">
      <div className="bg-white rounded-xl shadow-2xl border border-slate-200 max-w-4xl w-full overflow-hidden flex flex-col max-h-[88vh]">
        {/* Header */}
        <div className="px-5 py-3 border-b border-slate-100 flex items-center justify-between bg-slate-50">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-indigo-600 text-white flex items-center justify-center">
              <Code2 className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-[13px] font-bold text-slate-900 leading-tight">
                Export to Infrastructure &amp; Code
              </h3>
              <p className="text-[11px] text-slate-500">
                Transform architecture and cloud infrastructure into production Terraform HCL, Mermaid.js, or Docker Compose
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded text-slate-400 hover:text-slate-700 hover:bg-slate-200 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tab Switcher */}
        <div className="flex border-b border-slate-100 bg-slate-50/50 px-4 pt-2 gap-2 text-[12px] items-center justify-between">
          <div className="flex gap-2">
            <button
              onClick={() => setActiveTab('terraform')}
              className={`flex items-center gap-1.5 px-3 py-1.5 font-semibold rounded-t-lg transition-colors border-b-2 cursor-pointer ${
                activeTab === 'terraform'
                  ? 'border-indigo-600 text-indigo-700 bg-white'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <FileTerminal className="w-3.5 h-3.5 text-indigo-600" />
              <span>Terraform (IaC)</span>
              {detection.hasInfra && (
                <span className="text-[9px] px-1.5 py-0.2 bg-emerald-100 text-emerald-700 font-bold rounded-full">
                  Infra Linked
                </span>
              )}
            </button>

            <button
              onClick={() => setActiveTab('mermaid')}
              className={`flex items-center gap-1.5 px-3 py-1.5 font-semibold rounded-t-lg transition-colors border-b-2 cursor-pointer ${
                activeTab === 'mermaid'
                  ? 'border-indigo-600 text-indigo-700 bg-white'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <Code2 className="w-3.5 h-3.5" />
              <span>Mermaid.js (Visual Viewer)</span>
            </button>

            <button
              onClick={() => setActiveTab('docker')}
              className={`flex items-center gap-1.5 px-3 py-1.5 font-semibold rounded-t-lg transition-colors border-b-2 cursor-pointer ${
                activeTab === 'docker'
                  ? 'border-indigo-600 text-indigo-700 bg-white'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <Box className="w-3.5 h-3.5" />
              <span>Docker Compose</span>
            </button>
          </div>

          <div className="flex items-center gap-2 pb-1.5">
            <button
              onClick={handleDownload}
              className="flex items-center gap-1 px-2.5 py-1 bg-white hover:bg-slate-100 text-slate-700 rounded text-[11px] font-medium border border-slate-200 shadow-2xs transition-colors cursor-pointer"
              title={`Download ${activeTab === 'terraform' ? 'main.tf' : activeTab === 'docker' ? 'docker-compose.yml' : 'diagram.mmd'}`}
            >
              <Download className="w-3 h-3 text-slate-500" />
              <span>Download {activeTab === 'terraform' ? 'main.tf' : 'File'}</span>
            </button>
            <button
              onClick={handleCopy}
              className="flex items-center gap-1 px-2.5 py-1 bg-indigo-600 hover:bg-indigo-700 text-white rounded text-[11px] font-medium transition-colors shadow-2xs cursor-pointer"
            >
              {copied ? <Check className="w-3 h-3 text-white" /> : <Copy className="w-3 h-3 text-white" />}
              <span>{copied ? 'Copied!' : 'Copy Code'}</span>
            </button>
          </div>
        </div>

        {/* Infrastructure Diagram Banner & Source Selector (When Infra Exists) */}
        {detection.hasInfra && activeTab === 'terraform' && (
          <div className="bg-emerald-50/90 border-b border-emerald-100 px-4 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <div className="flex items-center gap-2 text-emerald-900">
              <span className="flex h-2 w-2 relative">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-600"></span>
              </span>
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
              <span className="font-semibold text-emerald-950">
                Considering Cloud Infrastructure:
              </span>
              <span className="font-mono bg-emerald-100 px-1.5 py-0.5 rounded text-emerald-800 font-medium">
                {detection.infraTabTitle || 'AWS Infrastructure Diagram'}
              </span>
              <span className="text-emerald-700 hidden md:inline text-[10px]">
                (Multi-AZ VPC, Subnets, Gateways, Route 53, WAF, MSK Kafka, DynamoDB, RDS Multi-AZ)
              </span>
            </div>

            <div className="flex items-center gap-1 bg-white border border-emerald-200 rounded p-0.5 text-[10px]">
              <button
                onClick={() => setSourceMode('infra')}
                className={`flex items-center gap-1 px-2 py-0.5 rounded font-medium transition-colors cursor-pointer ${
                  sourceMode === 'infra'
                    ? 'bg-emerald-600 text-white shadow-2xs font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Layers className="w-3 h-3" />
                <span>Infra Diagram (Recommended)</span>
              </button>
              <button
                onClick={() => setSourceMode('active')}
                className={`px-2 py-0.5 rounded font-medium transition-colors cursor-pointer ${
                  sourceMode === 'active'
                    ? 'bg-slate-700 text-white shadow-2xs font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <span>Active Tab Only</span>
              </button>
            </div>
          </div>
        )}

        {/* Content Box */}
        {activeTab === 'mermaid' ? (
          <div className="p-4 bg-slate-100/60 overflow-hidden flex-1">
            <MermaidViewer code={codeContent} height="420px" initialTheme="zinc-light" />
          </div>
        ) : (
          <div className="flex-1 p-4 overflow-y-auto bg-slate-900 text-slate-200 relative group font-mono text-[11px] leading-relaxed min-h-[380px]">
            <pre className="overflow-x-auto whitespace-pre-wrap">{codeContent}</pre>
          </div>
        )}

        {/* Footer */}
        <div className="px-5 py-2.5 border-t border-slate-100 bg-slate-50 flex items-center justify-between text-[11px] text-slate-500">
          <div className="flex items-center gap-1.5">
            {activeTab === 'terraform' && detection.hasInfra ? (
              <span>✓ Generated from live Cloud Infrastructure diagram. Includes complete VPC, subnets, ingress &amp; databases.</span>
            ) : (
              <span>Ready to paste directly into README.md or your repository.</span>
            )}
          </div>
          <button
            onClick={onClose}
            className="px-3 py-1 bg-slate-200 hover:bg-slate-300 text-slate-800 rounded font-medium text-[12px] cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};


