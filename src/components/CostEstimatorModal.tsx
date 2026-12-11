import React, { useState, useEffect, useMemo } from 'react';
import {
  Coins,
  Copy,
  Check,
  Download,
  X,
  Sparkles,
  Server,
  Globe,
  Laptop,
  Layers,
  Filter,
  Plus,
  Minus,
  RotateCcw,
  BarChart3,
  Network,
  Cloud,
} from 'lucide-react';
import {
  estimateDiagramCost,
  calculateDeterministicCost,
  CostEstimateResult,
  CloudProvider,
  InfraScopeType,
  WorkloadScale,
  CommitmentModel,
  CostCategory,
  WORKLOAD_SCALES,
  COMMITMENT_MODELS,
} from '../services/costEstimator';
import { extractTopologyFromXml } from '../services/architectureAuditor';

interface CostEstimatorModalProps {
  isOpen: boolean;
  onClose: () => void;
  xml: string;
  onGetLatestXml?: () => Promise<string>;
}

export const CostEstimatorModal: React.FC<CostEstimatorModalProps> = ({
  isOpen,
  onClose,
  xml,
  onGetLatestXml,
}) => {
  const [provider, setProvider] = useState<CloudProvider>('aws');
  const [region, setRegion] = useState<string>('us-east-1');
  const [scale, setScale] = useState<WorkloadScale>('prod');
  const [commitment, setCommitment] = useState<CommitmentModel>('on_demand');
  const [activeTab, setActiveTab] = useState<'breakdown' | 'finops'>('breakdown');
  const [scopeFilter, setScopeFilter] = useState<'all' | InfraScopeType>('all');
  const [categoryFilter, setCategoryFilter] = useState<'all' | CostCategory>('all');
  const [quantityOverrides, setQuantityOverrides] = useState<Record<string, number>>({});
  const [isLoading, setIsLoading] = useState(false);
  const [estimate, setEstimate] = useState<CostEstimateResult | null>(null);
  const [copied, setCopied] = useState(false);

  const loadCostEstimate = async (
    p: CloudProvider,
    r: string,
    s: WorkloadScale,
    c: CommitmentModel
  ) => {
    setIsLoading(true);
    try {
      const activeXml = onGetLatestXml ? (await onGetLatestXml()) || xml : xml;
      const res = await estimateDiagramCost(activeXml, p, r, s, c);
      setEstimate(res);
      setQuantityOverrides({});
    } catch (err) {
      console.error('Failed to estimate cost with AI, falling back to deterministic catalog:', err);
      try {
        const activeXml = onGetLatestXml ? (await onGetLatestXml()) || xml : xml;
        const fallbackRes = calculateDeterministicCost(
          extractTopologyFromXml(activeXml),
          p,
          r,
          s,
          c
        );
        setEstimate(fallbackRes);
        setQuantityOverrides({});
      } catch (innerErr) {
        console.error('Deterministic fallback also encountered error:', innerErr);
      }
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      loadCostEstimate(provider, region, scale, commitment);
    }
  }, [isOpen, provider, region, scale, commitment]);

  // Reactive items with interactive quantity overrides
  const effectiveLineItems = useMemo(() => {
    if (!estimate) return [];
    return estimate.lineItems.map((item) => {
      const overriddenQty = quantityOverrides[item.id];
      const qty = overriddenQty !== undefined ? overriddenQty : (item.quantity || 1);
      const isCloudInfra = item.infraScope === 'cloud_infra';
      const unitCost = item.monthlyCost > 0 ? item.monthlyCost : (item.baseMonthlyCost || 0);
      const effectiveMonthlyCost =
        isCloudInfra ? Math.round(unitCost * qty * 100) / 100 : 0;
      return {
        ...item,
        quantity: qty,
        effectiveMonthlyCost,
        unitCost,
      };
    });
  }, [estimate, quantityOverrides]);

  // Reactive cloud monthly and annual totals
  const effectiveMonthlyTotal = useMemo(() => {
    const sum = effectiveLineItems
      .filter((i) => i.infraScope === 'cloud_infra')
      .reduce((acc, i) => acc + i.effectiveMonthlyCost, 0);
    const rounded = Math.round(sum * 100) / 100;
    if (rounded === 0 && estimate?.monthlyTotal && estimate.monthlyTotal > 0) {
      return estimate.monthlyTotal;
    }
    return rounded;
  }, [effectiveLineItems, estimate]);

  const effectiveAnnualTotal = useMemo(() => {
    return Math.round(effectiveMonthlyTotal * 12 * 100) / 100;
  }, [effectiveMonthlyTotal]);

  // Reactive category spend breakdown
  const effectiveCategoryBreakdown = useMemo(() => {
    if (!estimate) return [];
    const catMap = new Map<CostCategory, { total: number; count: number; color: string }>();

    effectiveLineItems
      .filter((i) => i.infraScope === 'cloud_infra')
      .forEach((item) => {
        const existing = catMap.get(item.category) || {
          total: 0,
          count: 0,
          color:
            item.category === 'Compute'
              ? '#3b82f6'
              : item.category === 'Database'
              ? '#10b981'
              : item.category === 'Storage'
              ? '#f59e0b'
              : item.category === 'Networking'
              ? '#8b5cf6'
              : item.category === 'Caching & Queues'
              ? '#6366f1'
              : '#ec4899',
        };
        existing.total += item.effectiveMonthlyCost;
        existing.count += 1;
        catMap.set(item.category, existing);
      });

    return Array.from(catMap.entries()).map(([category, data]) => ({
      category,
      monthlyTotal: Math.round(data.total * 100) / 100,
      percentage:
        effectiveMonthlyTotal > 0
          ? Math.round((data.total / effectiveMonthlyTotal) * 100)
          : 0,
      color: data.color,
      itemCount: data.count,
    }));
  }, [effectiveLineItems, effectiveMonthlyTotal, estimate]);

  const totalSavings =
    estimate?.savingsTips?.reduce((acc, tip) => acc + tip.estimatedMonthlySavings, 0) || 0;

  const filteredItems = effectiveLineItems.filter((item) => {
    if (scopeFilter !== 'all' && item.infraScope !== scopeFilter) return false;
    if (categoryFilter !== 'all' && item.category !== categoryFilter) return false;
    return true;
  });

  const handleQuantityChange = (itemId: string, delta: number) => {
    setQuantityOverrides((prev) => {
      const current = prev[itemId] !== undefined ? prev[itemId] : 1;
      const next = Math.max(1, Math.min(99, current + delta));
      return { ...prev, [itemId]: next };
    });
  };

  const handleResetQuantities = () => {
    setQuantityOverrides({});
  };

  const hasQuantityOverrides = Object.keys(quantityOverrides).length > 0;

  const handleCopyMarkdown = () => {
    if (!estimate) return;
    let md = `# Cloud Cost & FinOps Estimate (${estimate.provider.toUpperCase()} - ${estimate.region})\n\n`;
    md += `**Workload Scale:** ${WORKLOAD_SCALES[scale].label} (${WORKLOAD_SCALES[scale].badge})\n`;
    md += `**Commitment Model:** ${COMMITMENT_MODELS[commitment].label}\n`;
    md += `**Monthly Estimated Cloud Run-Rate:** $${effectiveMonthlyTotal.toFixed(2)} USD\n`;
    md += `**Annual Projected Cloud Spend:** $${effectiveAnnualTotal.toFixed(2)} USD\n`;
    md += `**Identified FinOps Monthly Savings:** -$${totalSavings.toFixed(2)} USD\n\n`;

    md += `### Architecture Scope Breakdown\n`;
    md += `- **Billable Cloud Infrastructure:** ${estimate.scopeBreakdown.cloudInfraCount} resources ($${effectiveMonthlyTotal.toFixed(2)}/mo)\n`;
    md += `- **External 3rd-Party SaaS / Vendors:** ${estimate.scopeBreakdown.externalSaasCount} platforms (Billed externally via vendor contracts)\n`;
    md += `- **Client Touchpoints:** ${estimate.scopeBreakdown.clientDeviceCount} runtimes (Executes on end-user hardware at $0 cloud compute)\n`;
    if (estimate.scopeBreakdown.logicalBoundaryCount > 0) {
      md += `- **Logical Boundaries:** ${estimate.scopeBreakdown.logicalBoundaryCount} grouping containers ($0)\n`;
    }

    if (estimate.dataTransferAllowance) {
      md += `\n### Hidden Cost Allowance (Data Transfer & NAT Gateway)\n`;
      md += `- **Estimated Inter-AZ & NAT Traffic:** ~${estimate.dataTransferAllowance.estimatedGb} GB/mo ($${estimate.dataTransferAllowance.monthlyCost.toFixed(2)}/mo allowance across ${estimate.dataTransferAllowance.interConnectionsCount} cross-component links)\n`;
    }

    md += `\n## Resource Line-Item Breakdown\n\n`;
    md += `| Component | Scope | Cloud Service | Sizing / Tier | Qty | Unit Cost | Monthly Total | Notes |\n`;
    md += `| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |\n`;
    effectiveLineItems.forEach((item) => {
      const costStr =
        item.infraScope === 'cloud_infra'
          ? `$${item.effectiveMonthlyCost.toFixed(2)}`
          : '$0.00 (Out of Cloud Scope)';
      const unitStr =
        item.infraScope === 'cloud_infra' ? `$${item.unitCost.toFixed(2)}` : '$0.00';
      md += `| ${item.componentName} | ${item.infraScope} | ${item.cloudService} | ${item.instanceTypeOrTier} | ${item.quantity} | ${unitStr} | ${costStr} | ${item.notes} |\n`;
    });

    md += `\n## FinOps Optimization Opportunities\n\n`;
    estimate.savingsTips.forEach((tip) => {
      md += `### 💡 ${tip.title} (Save ~$${tip.estimatedMonthlySavings}/mo)\n`;
      md += `- **Difficulty:** ${tip.difficulty}\n`;
      md += `- **Action:** ${tip.description}\n\n`;
    });

    navigator.clipboard.writeText(md);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownloadCsv = () => {
    if (!estimate) return;
    const headers = [
      'Component',
      'Scope',
      'Provider',
      'Cloud Service',
      'Sizing / Tier',
      'Category',
      'Quantity',
      'Unit Cost (USD)',
      'Monthly Cost (USD)',
      'Scale',
      'Commitment',
      'Notes',
    ];

    const rows = effectiveLineItems.map((item) => [
      `"${item.componentName.replace(/"/g, '""')}"`,
      `"${item.infraScope}"`,
      `"${estimate.provider.toUpperCase()}"`,
      `"${item.cloudService.replace(/"/g, '""')}"`,
      `"${item.instanceTypeOrTier.replace(/"/g, '""')}"`,
      `"${item.category}"`,
      item.quantity,
      item.infraScope === 'cloud_infra' ? item.unitCost.toFixed(2) : '0.00',
      item.infraScope === 'cloud_infra' ? item.effectiveMonthlyCost.toFixed(2) : '0.00',
      `"${scale}"`,
      `"${commitment}"`,
      `"${(item.notes || '').replace(/"/g, '""')}"`,
    ]);

    const csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `cloud_cost_estimate_${estimate.provider}_${scale}_${new Date()
      .toISOString()
      .slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadReport = () => {
    if (!estimate) return;
    let md = `# Cloud Cost & FinOps Estimate (${estimate.provider.toUpperCase()} - ${estimate.region})\n\n`;
    md += `**Workload Scale:** ${WORKLOAD_SCALES[scale].label} (${WORKLOAD_SCALES[scale].badge})\n`;
    md += `**Commitment Model:** ${COMMITMENT_MODELS[commitment].label}\n`;
    md += `**Monthly Estimated Cloud Run-Rate:** $${effectiveMonthlyTotal.toFixed(2)} USD\n`;
    md += `**Annual Projected Cloud Spend:** $${effectiveAnnualTotal.toFixed(2)} USD\n\n`;

    md += `### Architecture Scope Breakdown\n`;
    md += `- **Billable Cloud Infrastructure:** ${estimate.scopeBreakdown.cloudInfraCount} resources ($${effectiveMonthlyTotal.toFixed(2)}/mo)\n`;
    md += `- **External 3rd-Party SaaS / Vendors:** ${estimate.scopeBreakdown.externalSaasCount} platforms (Vendor contract billed)\n`;
    md += `- **Client Touchpoints:** ${estimate.scopeBreakdown.clientDeviceCount} endpoints (Zero cloud compute)\n\n`;

    if (estimate.dataTransferAllowance) {
      md += `### Hidden Cost Allowance (Data Transfer & NAT Gateway)\n`;
      md += `- **Estimated Inter-AZ & NAT Traffic:** ~${estimate.dataTransferAllowance.estimatedGb} GB/mo ($${estimate.dataTransferAllowance.monthlyCost.toFixed(2)}/mo across ${estimate.dataTransferAllowance.interConnectionsCount} linkages)\n\n`;
    }

    md += `| Component | Scope | Cloud Service | Sizing / Tier | Qty | Unit Cost | Monthly Total | Notes |\n`;
    md += `| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |\n`;
    effectiveLineItems.forEach((item) => {
      const costStr =
        item.infraScope === 'cloud_infra'
          ? `$${item.effectiveMonthlyCost.toFixed(2)}`
          : '$0.00 (Out of Cloud Scope)';
      const unitStr =
        item.infraScope === 'cloud_infra' ? `$${item.unitCost.toFixed(2)}` : '$0.00';
      md += `| ${item.componentName} | ${item.infraScope} | ${item.cloudService} | ${item.instanceTypeOrTier} | ${item.quantity} | ${unitStr} | ${costStr} | ${item.notes} |\n`;
    });

    md += `\n## FinOps Optimization Opportunities\n\n`;
    estimate.savingsTips.forEach((tip) => {
      md += `### 💡 ${tip.title} (Save ~$${tip.estimatedMonthlySavings}/mo)\n${tip.description}\n\n`;
    });

    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `cloud_cost_estimate_${estimate.provider}_${new Date().toISOString().slice(0, 10)}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-xs z-50 flex items-center justify-center p-3 animate-in fade-in duration-150">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-6xl w-full h-[90vh] max-h-[90vh] overflow-hidden flex flex-col">
        {/* Compact Header */}
        <div className="px-5 py-3 border-b border-slate-100 flex items-center justify-between bg-slate-50 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-lg bg-gradient-to-tr from-emerald-600 to-teal-500 text-white flex items-center justify-center shadow-xs">
              <Coins className="w-3.5 h-3.5" />
            </div>
            <div className="flex items-baseline gap-2">
              <h3 className="text-sm font-bold text-slate-900 leading-tight">
                Cloud Cost &amp; FinOps Estimator
              </h3>
              <span className="text-[9.5px] font-semibold px-2 py-0.2 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200">
                FinOps Engine v2.0
              </span>
              <span className="hidden sm:inline text-[11px] text-slate-400">
                • Hyperscaler pricing, sizing presets &amp; what-if model
              </span>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 2-Column Main Workspace */}
        <div className="flex-1 min-h-0 flex overflow-hidden">
          {/* ================= LEFT SIDEBAR: Controls, KPIs & Arbitrage ================= */}
          <div className="w-80 sm:w-88 md:w-92 shrink-0 border-r border-slate-200 bg-slate-50/70 p-3.5 flex flex-col gap-3 overflow-y-auto">
            {/* 1. Cloud Provider & Region */}
            <div className="bg-white p-2.5 rounded-xl border border-slate-200 shadow-2xs space-y-2">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Cloud Provider &amp; Region
              </div>
              <div className="grid grid-cols-3 gap-1 bg-slate-100/90 p-0.5 rounded-lg border border-slate-200">
                {[
                  { id: 'aws', label: 'AWS' },
                  { id: 'gcp', label: 'GCP' },
                  { id: 'azure', label: 'Azure' },
                ].map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setProvider(p.id as CloudProvider)}
                    className={`py-1 text-center rounded-md font-semibold text-xs transition-all ${
                      provider === p.id
                        ? 'bg-white text-slate-900 shadow-2xs font-bold'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              <select
                value={region}
                onChange={(e) => setRegion(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2 py-1 text-slate-800 font-medium focus:outline-none focus:ring-1 focus:ring-emerald-500 text-xs"
              >
                <option value="us-east-1">us-east-1 (N. Virginia)</option>
                <option value="us-west-2">us-west-2 (Oregon)</option>
                <option value="eu-west-1">eu-west-1 (Ireland)</option>
                <option value="ap-south-1">ap-south-1 (Mumbai)</option>
                <option value="ap-southeast-1">ap-southeast-1 (Singapore)</option>
              </select>
            </div>

            {/* 2. Sizing Presets & Commitment Model */}
            <div className="bg-white p-2.5 rounded-xl border border-slate-200 shadow-2xs space-y-2">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Workload Sizing Scale
              </div>
              <div className="grid grid-cols-3 gap-1 bg-slate-100/90 p-0.5 rounded-lg border border-slate-200">
                {(['dev', 'prod', 'peak'] as WorkloadScale[]).map((s) => {
                  const conf = WORKLOAD_SCALES[s];
                  return (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setScale(s)}
                      title={conf.description}
                      className={`py-1 text-center rounded-md text-[10.5px] font-semibold transition-all ${
                        scale === s
                          ? 'bg-emerald-600 text-white shadow-2xs font-bold'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {s === 'dev' ? 'Dev (0.28x)' : s === 'prod' ? 'Prod (1.0x)' : 'Peak (2.75x)'}
                    </button>
                  );
                })}
              </div>

              <div className="pt-1 border-t border-slate-100">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                  Commitment Model
                </div>
                <div className="grid grid-cols-2 gap-1">
                  {(['on_demand', 'savings_1yr', 'savings_3yr', 'spot'] as CommitmentModel[]).map((c) => {
                    const conf = COMMITMENT_MODELS[c];
                    const isSelected = commitment === c;
                    return (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setCommitment(c)}
                        title={conf.description}
                        className={`px-1.5 py-1 text-left rounded-md text-[10px] font-semibold border transition-all truncate ${
                          isSelected
                            ? 'bg-slate-800 text-white border-slate-900 shadow-2xs'
                            : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300'
                        }`}
                      >
                        {c === 'on_demand'
                          ? 'On-Demand (100%)'
                          : c === 'savings_1yr'
                          ? '1-Yr Savings (-32%)'
                          : c === 'savings_3yr'
                          ? '3-Yr Savings (-52%)'
                          : 'Spot Fleet (-65%)'}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* 3. Spend Summary KPIs */}
            <div className="bg-gradient-to-tr from-emerald-500/10 via-teal-500/10 to-blue-500/10 p-3 rounded-xl border border-emerald-200 shadow-2xs space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Estimated Run-Rate
                </span>
                {hasQuantityOverrides && (
                  <span className="text-[9px] px-1.5 py-0.2 bg-amber-100 text-amber-800 font-bold rounded">
                    Adjusted
                  </span>
                )}
              </div>

              <div className="flex items-baseline justify-between">
                <div>
                  <div className="text-2xl font-black text-slate-900 leading-tight">
                    ${effectiveMonthlyTotal.toFixed(2)}
                    <span className="text-xs font-semibold text-slate-500"> /mo</span>
                  </div>
                  <div className="text-[10.5px] text-slate-500 font-mono mt-0.5">
                    ${effectiveAnnualTotal.toFixed(2)} /year
                  </div>
                </div>

                <div className="text-right">
                  <div className="text-sm font-extrabold text-emerald-700">
                    -${totalSavings.toFixed(0)}
                    <span className="text-[9.5px] font-normal text-emerald-600">/mo</span>
                  </div>
                  <div className="text-[9.5px] text-emerald-600 font-medium">
                    {effectiveMonthlyTotal > 0
                      ? Math.round((totalSavings / (effectiveMonthlyTotal + totalSavings)) * 100)
                      : 0}% potential savings
                  </div>
                </div>
              </div>

              <div className="pt-2 border-t border-emerald-200/60 flex items-center justify-between text-[10px] text-slate-600">
                <span className="flex items-center gap-1 font-medium">
                  <Network className="w-3 h-3 text-purple-600" />
                  <span>Inter-AZ Data &amp; NAT:</span>
                </span>
                <span className="font-bold text-slate-900 font-mono">
                  ${estimate?.dataTransferAllowance?.monthlyCost.toFixed(2) || '0.00'}/mo
                </span>
              </div>
            </div>

            {/* 4. Multi-Cloud Arbitrage Comparison */}
            {estimate?.multiCloudComparison && estimate.multiCloudComparison.length > 0 && (
              <div className="bg-white p-2.5 rounded-xl border border-slate-200 shadow-2xs space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1">
                    <Cloud className="w-3 h-3 text-blue-600" />
                    <span>Multi-Cloud Arbitrage</span>
                  </span>
                  <span className="text-[9px] text-slate-400">Click to switch</span>
                </div>
                <div className="space-y-1">
                  {estimate.multiCloudComparison.map((comp) => {
                    const isCurrent = provider === comp.provider;
                    return (
                      <button
                        key={comp.provider}
                        type="button"
                        onClick={() => setProvider(comp.provider)}
                        className={`w-full px-2 py-1.5 rounded-lg text-left border transition-all flex items-center justify-between ${
                          isCurrent
                            ? 'bg-blue-50/70 border-blue-400 ring-1 ring-blue-300'
                            : 'bg-white border-slate-200 hover:border-slate-300 hover:bg-slate-50'
                        }`}
                      >
                        <div>
                          <div className="font-bold text-[11px] text-slate-800 flex items-center gap-1">
                            <span>{comp.provider === 'aws' ? 'AWS' : comp.provider === 'gcp' ? 'GCP' : 'Azure'}</span>
                            {comp.isLowest && (
                              <span className="px-1 py-0.2 rounded bg-emerald-100 text-emerald-800 font-bold text-[8.5px]">
                                Lowest 🏆
                              </span>
                            )}
                          </div>
                          <div className="text-[9.5px] text-slate-400 font-mono">
                            ${comp.annualTotal.toFixed(0)}/yr
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="font-black text-xs text-slate-900 font-mono">
                            ${comp.monthlyTotal.toFixed(2)}
                          </div>
                          <span className="text-[9px] text-slate-500 font-medium">
                            {isCurrent
                              ? 'Active'
                              : comp.diffPercentVsSelected > 0
                              ? `+${comp.diffPercentVsSelected}%`
                              : `${comp.diffPercentVsSelected}%`}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* 5. Category Spend Stacked Bar */}
            {effectiveCategoryBreakdown.length > 0 && (
              <div className="bg-white p-2.5 rounded-xl border border-slate-200 shadow-2xs space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1">
                    <BarChart3 className="w-3 h-3 text-slate-500" />
                    <span>Category Breakdown</span>
                  </span>
                  {categoryFilter !== 'all' && (
                    <button
                      type="button"
                      onClick={() => setCategoryFilter('all')}
                      className="text-[9.5px] text-blue-600 hover:underline font-semibold"
                    >
                      Clear Filter
                    </button>
                  )}
                </div>

                <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden flex shadow-inner">
                  {effectiveCategoryBreakdown.map((cat) => (
                    <div
                      key={cat.category}
                      style={{
                        width: `${cat.percentage}%`,
                        backgroundColor: cat.color,
                      }}
                      title={`${cat.category}: $${cat.monthlyTotal.toFixed(2)} (${cat.percentage}%)`}
                      className="h-full transition-all duration-300 cursor-pointer hover:opacity-85"
                      onClick={() => setCategoryFilter(categoryFilter === cat.category ? 'all' : cat.category)}
                    />
                  ))}
                </div>

                <div className="grid grid-cols-2 gap-1 text-[9.5px] pt-0.5">
                  {effectiveCategoryBreakdown.map((cat) => {
                    const isSelected = categoryFilter === cat.category;
                    return (
                      <button
                        key={cat.category}
                        type="button"
                        onClick={() =>
                          setCategoryFilter(categoryFilter === cat.category ? 'all' : cat.category)
                        }
                        className={`flex items-center justify-between px-1.5 py-0.5 rounded border transition-all text-left ${
                          isSelected
                            ? 'bg-slate-100 font-bold border-slate-400 text-slate-900'
                            : 'border-slate-100 text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        <span className="flex items-center gap-1 truncate">
                          <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: cat.color }} />
                          <span className="truncate">{cat.category}</span>
                        </span>
                        <span className="font-mono text-slate-700 shrink-0">${cat.monthlyTotal.toFixed(0)}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* ================= RIGHT MAIN PANE: Table & Full Height Line Items ================= */}
          <div className="flex-1 min-w-0 flex flex-col bg-white overflow-hidden">
            {/* Top Bar: Scope Breakdown Pills & Filter Tabs */}
            <div className="px-4 py-2 bg-slate-100/70 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 shrink-0 text-xs">
              {/* Scope Breakdown Badges */}
              {estimate && (
                <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200 font-semibold text-[10px]">
                    <Server className="w-3 h-3 text-blue-600" />
                    <span>{estimate.scopeBreakdown?.cloudInfraCount || 0} Cloud Infra (${effectiveMonthlyTotal.toFixed(2)}/mo)</span>
                  </span>
                  {(estimate.scopeBreakdown?.externalSaasCount || 0) > 0 && (
                    <span
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-purple-50 text-purple-700 border border-purple-200 font-semibold text-[10px]"
                      title="Billed under vendor SaaS contract"
                    >
                      <Globe className="w-3 h-3 text-purple-600" />
                      <span>{estimate.scopeBreakdown.externalSaasCount} External SaaS ($0 Cloud Bill)</span>
                    </span>
                  )}
                  {(estimate.scopeBreakdown?.clientDeviceCount || 0) > 0 && (
                    <span
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold text-[10px]"
                      title="Runs on user hardware (zero cloud compute cost)"
                    >
                      <Laptop className="w-3 h-3 text-emerald-600" />
                      <span>{estimate.scopeBreakdown.clientDeviceCount} Client Touchpoints ($0 Compute)</span>
                    </span>
                  )}
                  {(estimate.scopeBreakdown?.logicalBoundaryCount || 0) > 0 && (
                    <span
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-200 text-slate-600 border border-slate-300 font-semibold text-[10px]"
                      title="Virtual organization boundaries"
                    >
                      <Layers className="w-3 h-3 text-slate-500" />
                      <span>{estimate.scopeBreakdown.logicalBoundaryCount} Boundaries ($0)</span>
                    </span>
                  )}
                </div>
              )}

              {/* Scope Filter Tabs & Reset */}
              <div className="flex items-center gap-1 text-[10px]">
                <Filter className="w-3 h-3 text-slate-400 mr-0.5" />
                <button
                  type="button"
                  onClick={() => setScopeFilter('all')}
                  className={`px-2 py-0.5 rounded font-medium transition-all ${
                    scopeFilter === 'all'
                      ? 'bg-slate-800 text-white shadow-2xs font-bold'
                      : 'text-slate-600 hover:text-slate-900 bg-white border border-slate-200'
                  }`}
                >
                  All ({effectiveLineItems.length})
                </button>
                <button
                  type="button"
                  onClick={() => setScopeFilter('cloud_infra')}
                  className={`px-2 py-0.5 rounded font-medium transition-all ${
                    scopeFilter === 'cloud_infra'
                      ? 'bg-blue-600 text-white shadow-2xs font-bold'
                      : 'text-slate-600 hover:text-slate-900 bg-white border border-slate-200'
                  }`}
                >
                  Cloud Infra ({estimate?.scopeBreakdown?.cloudInfraCount || 0})
                </button>
                {(estimate?.scopeBreakdown?.externalSaasCount || 0) > 0 && (
                  <button
                    type="button"
                    onClick={() => setScopeFilter('external_saas')}
                    className={`px-2 py-0.5 rounded font-medium transition-all ${
                      scopeFilter === 'external_saas'
                        ? 'bg-purple-600 text-white shadow-2xs font-bold'
                        : 'text-slate-600 hover:text-slate-900 bg-white border border-slate-200'
                    }`}
                  >
                    SaaS ({estimate?.scopeBreakdown?.externalSaasCount || 0})
                  </button>
                )}
                {(estimate?.scopeBreakdown?.clientDeviceCount || 0) > 0 && (
                  <button
                    type="button"
                    onClick={() => setScopeFilter('client_device')}
                    className={`px-2 py-0.5 rounded font-medium transition-all ${
                      scopeFilter === 'client_device'
                        ? 'bg-emerald-600 text-white shadow-2xs font-bold'
                        : 'text-slate-600 hover:text-slate-900 bg-white border border-slate-200'
                    }`}
                  >
                    Client ({estimate?.scopeBreakdown?.clientDeviceCount || 0})
                  </button>
                )}

                {hasQuantityOverrides && (
                  <button
                    type="button"
                    onClick={handleResetQuantities}
                    className="flex items-center gap-1 text-[10px] text-amber-700 hover:text-amber-800 bg-amber-50 px-2 py-0.5 rounded border border-amber-200 transition-colors ml-1 font-semibold"
                  >
                    <RotateCcw className="w-2.5 h-2.5" />
                    <span>Reset Quantities</span>
                  </button>
                )}
              </div>
            </div>

            {/* Sub-tabs: Resource Line Items vs FinOps Tips */}
            <div className="flex items-center px-4 border-b border-slate-100 bg-white gap-4 text-xs font-semibold shrink-0">
              <button
                type="button"
                onClick={() => setActiveTab('breakdown')}
                className={`py-2 border-b-2 transition-colors ${
                  activeTab === 'breakdown'
                    ? 'border-emerald-600 text-emerald-700 font-bold'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                Resource Line Items ({filteredItems.length})
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('finops')}
                className={`py-2 border-b-2 transition-colors flex items-center gap-1 ${
                  activeTab === 'finops'
                    ? 'border-emerald-600 text-emerald-700 font-bold'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
                <span>FinOps Optimization Tips ({estimate?.savingsTips?.length || 0})</span>
              </button>
            </div>

            {/* Table / Content Body (Generous Vertical Height) */}
            <div className="flex-1 min-h-0 overflow-y-auto p-4 bg-slate-50/50">
              {isLoading ? (
                <div className="h-full flex flex-col items-center justify-center space-y-3 py-16">
                  <div className="w-8 h-8 border-3 border-emerald-600 border-t-transparent rounded-full animate-spin" />
                  <p className="text-xs text-slate-600 font-semibold">
                    Estimating cloud pricing &amp; sizing across {provider.toUpperCase()} catalog...
                  </p>
                </div>
              ) : activeTab === 'breakdown' ? (
                /* Line Items Table with full visibility */
                <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-2xs">
                  <table className="w-full text-left text-[11px]">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase text-[9px] tracking-wider sticky top-0 z-10 shadow-2xs">
                      <tr>
                        <th className="py-2.5 px-3">Diagram Component</th>
                        <th className="py-2.5 px-2">Scope</th>
                        <th className="py-2.5 px-3">Service / Role</th>
                        <th className="py-2.5 px-2">Sizing / Tier</th>
                        <th className="py-2.5 px-2 text-center">Qty</th>
                        <th className="py-2.5 px-2 text-right">Unit Price</th>
                        <th className="py-2.5 px-3 text-right">Monthly Total</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-slate-800">
                      {filteredItems.map((item) => (
                        <tr key={item.id} className="hover:bg-slate-50/80 transition-colors">
                          {/* Component Name & Notes */}
                          <td className="py-2 px-3">
                            <div className="font-semibold text-slate-900">{item.componentName}</div>
                            {item.notes && (
                              <div className="text-[10px] text-slate-400 mt-0.5 leading-snug">
                                {item.notes}
                              </div>
                            )}
                          </td>

                          {/* Scope Badge */}
                          <td className="py-2 px-2 whitespace-nowrap">
                            {item.infraScope === 'cloud_infra' ? (
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-blue-50 border border-blue-200 text-blue-700 text-[9px] font-bold">
                                <Server className="w-2.5 h-2.5" />
                                <span>Cloud</span>
                              </span>
                            ) : item.infraScope === 'external_saas' ? (
                              <span
                                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-purple-50 border border-purple-200 text-purple-700 text-[9px] font-bold"
                                title="Billed under vendor SaaS contract"
                              >
                                <Globe className="w-2.5 h-2.5" />
                                <span>SaaS</span>
                              </span>
                            ) : item.infraScope === 'client_device' ? (
                              <span
                                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-700 text-[9px] font-bold"
                                title="Runs on end-user hardware at $0 compute cost"
                              >
                                <Laptop className="w-2.5 h-2.5" />
                                <span>Client</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-slate-600 text-[9px] font-bold">
                                <Layers className="w-2.5 h-2.5" />
                                <span>Group</span>
                              </span>
                            )}
                          </td>

                          {/* Mapped Service */}
                          <td className="py-2 px-3 text-slate-700 font-medium">
                            <div>{item.cloudService}</div>
                            <span className="text-[9px] text-slate-400">{item.category}</span>
                          </td>

                          {/* Sizing / Tier */}
                          <td className="py-2 px-2 font-mono text-[10px] text-slate-600">
                            {item.instanceTypeOrTier}
                          </td>

                          {/* Quantity Stepper (What-If Sizing) */}
                          <td className="py-2 px-2 text-center whitespace-nowrap">
                            {item.infraScope === 'cloud_infra' ? (
                              <div className="inline-flex items-center border border-slate-200 rounded-md bg-white overflow-hidden shadow-2xs">
                                <button
                                  type="button"
                                  onClick={() => handleQuantityChange(item.id, -1)}
                                  disabled={(item.quantity || 1) <= 1}
                                  className="px-1.5 py-0.5 text-slate-500 hover:bg-slate-100 disabled:opacity-30 disabled:cursor-not-allowed"
                                  title="Decrease instance count"
                                >
                                  <Minus className="w-2.5 h-2.5" />
                                </button>
                                <span className="px-2 py-0.5 font-bold font-mono text-[11px] text-slate-800 min-w-[20px] text-center">
                                  {item.quantity || 1}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleQuantityChange(item.id, 1)}
                                  disabled={(item.quantity || 1) >= 99}
                                  className="px-1.5 py-0.5 text-slate-500 hover:bg-slate-100 disabled:opacity-30 disabled:cursor-not-allowed"
                                  title="Increase instance count"
                                >
                                  <Plus className="w-2.5 h-2.5" />
                                </button>
                              </div>
                            ) : (
                              <span className="text-slate-300 font-mono text-[10px]">-</span>
                            )}
                          </td>

                          {/* Unit Price */}
                          <td className="py-2 px-2 text-right font-mono text-slate-500 text-[10.5px]">
                            {item.infraScope === 'cloud_infra' ? `$${item.unitCost.toFixed(2)}` : '-'}
                          </td>

                          {/* Monthly Total */}
                          <td className="py-2 px-3 text-right">
                            {item.infraScope === 'cloud_infra' ? (
                              <span className="font-bold text-slate-900 font-mono text-[11px]">
                                ${item.effectiveMonthlyCost.toFixed(2)}
                              </span>
                            ) : item.infraScope === 'external_saas' ? (
                              <div className="flex flex-col items-end">
                                <span className="font-mono text-slate-400 font-semibold text-[11px]">
                                  $0.00
                                </span>
                                <span className="text-[9px] text-purple-600 font-medium">
                                  Vendor Contract
                                </span>
                              </div>
                            ) : item.infraScope === 'client_device' ? (
                              <div className="flex flex-col items-end">
                                <span className="font-mono text-slate-400 font-semibold text-[11px]">
                                  $0.00
                                </span>
                                <span className="text-[9px] text-emerald-600 font-medium">
                                  User Device
                                </span>
                              </div>
                            ) : (
                              <div className="flex flex-col items-end">
                                <span className="font-mono text-slate-400 font-semibold text-[11px]">
                                  $0.00
                                </span>
                                <span className="text-[9px] text-slate-400 font-medium">Virtual</span>
                              </div>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                /* FinOps Optimization Tips */
                <div className="space-y-3">
                  {estimate?.savingsTips.map((tip) => (
                    <div
                      key={tip.id}
                      className="bg-white p-4 rounded-xl border border-emerald-200/80 shadow-2xs space-y-2 hover:border-emerald-300 transition-all"
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <div className="w-6 h-6 rounded-lg bg-emerald-100 text-emerald-800 flex items-center justify-center font-bold text-xs">
                            💡
                          </div>
                          <h4 className="font-bold text-xs text-slate-900">{tip.title}</h4>
                        </div>
                        <span className="px-2 py-0.5 bg-emerald-100 text-emerald-800 rounded-full font-bold text-[11px] border border-emerald-200">
                          Save ~${tip.estimatedMonthlySavings}/mo
                        </span>
                      </div>

                      <p className="text-[11px] text-slate-600 leading-relaxed pl-8">
                        {tip.description}
                      </p>

                      <div className="pl-8 pt-1 flex items-center gap-2 text-[10px]">
                        <span className="text-slate-400 font-semibold uppercase">Effort:</span>
                        <span className="px-1.5 py-0.2 rounded bg-slate-100 border border-slate-200 text-slate-700 font-medium">
                          {tip.difficulty}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="px-5 py-2.5 border-t border-slate-100 bg-white flex flex-wrap items-center justify-between gap-2 text-xs shrink-0">
              <span className="text-[10px] text-slate-400">
                *Pricing based on {estimate?.provider.toUpperCase() || 'AWS'} retail catalog,{' '}
                {WORKLOAD_SCALES[scale].badge}, {COMMITMENT_MODELS[commitment].badge}.
              </span>
              <div className="flex items-center gap-2">
                <button
                  onClick={handleCopyMarkdown}
                  disabled={isLoading || !estimate}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold transition-colors disabled:opacity-50"
                >
                  {copied ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>{copied ? 'Copied' : 'Copy Markdown'}</span>
                </button>
                <button
                  onClick={handleDownloadCsv}
                  disabled={isLoading || !estimate}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold transition-colors disabled:opacity-50"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download CSV</span>
                </button>
                <button
                  onClick={handleDownloadReport}
                  disabled={isLoading || !estimate}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold shadow-2xs transition-colors disabled:opacity-50"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download Report (.md)</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
