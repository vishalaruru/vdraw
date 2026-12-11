import { extractTopologyFromXml } from './architectureAuditor';
import { calculateDeterministicCost } from './costEstimator';
import { calculateArchitectureSla, inferComponentSlaProfile } from './slaLatencyCalculator';

export interface NodeScaleImpact {
  nodeId: string;
  label: string;
  type: string;
  baseCostUsd: number;
  scaledCostUsd: number;
  baseP95Ms: number;
  scaledP95Ms: number;
  utilizationPct: number;
  status: 'healthy' | 'warning' | 'saturated';
  bottleneckNote: string;
}

export interface WhatIfScaleReport {
  multiplier: number;
  baseMonthlyCostUsd: number;
  scaledMonthlyCostUsd: number;
  baseP95Ms: number;
  scaledP95Ms: number;
  saturatedCount: number;
  warningCount: number;
  nodeImpacts: NodeScaleImpact[];
  recommendations: string[];
}

export function simulateScaleWhatIf(xml: string, multiplier: number): WhatIfScaleReport {
  const safeMultiplier = Math.max(1, Math.min(20, multiplier));
  const topology = extractTopologyFromXml(xml);
  const baseCost = calculateDeterministicCost(topology, 'aws', 'eu-west-1', 'prod', 'on_demand', true);
  const baseSla = calculateArchitectureSla(topology);

  const costByNodeId = new Map<string, number>();
  baseCost.lineItems.forEach((item) => {
    const match = item.id.match(/^cost_\d+_(.+)$/);
    if (match) costByNodeId.set(match[1], item.monthlyCost);
  });

  const nodes = topology.nodes.filter((n) => !n.isContainer && n.type !== 'container');
  const hasCache = nodes.some((n) => /redis|cache|elasticache|cloudfront|cdn/i.test(n.label));
  const hasQueue = nodes.some((n) => /kafka|msk|sqs|sns|queue/i.test(n.label));

  const nodeImpacts: NodeScaleImpact[] = [];
  const recommendations = new Set<string>();

  nodes.forEach((n) => {
    const baseNodeCost = costByNodeId.get(n.id) ?? 0;
    const profile = inferComponentSlaProfile(n.label, n.type);
    const l = n.label.toLowerCase();

    // Fixed-cost / boundary items scale less than compute/egress/serverless
    const isFixedBoundary = baseNodeCost === 0;
    const costElasticity = isFixedBoundary
      ? 0
      : /dynamo|lambda|sqs|apigw|api gateway|cloudfront/i.test(l)
        ? 0.85
        : /aurora|rds|postgres|mysql|kafka|msk/i.test(l)
          ? 0.45
          : 0.65;

    const scaledCostUsd = isFixedBoundary
      ? 0
      : Math.round(baseNodeCost * (1 + (safeMultiplier - 1) * costElasticity));

    // Utilization & queuing pressure model
    let baseUtil = 28;
    let saturationFactor = 1.0;

    if (/aurora|rds|postgres|mysql/i.test(l) && !hasCache) {
      baseUtil = 40;
      saturationFactor = 1.35;
    } else if (/dynamo|cloudfront|cdn|waf/i.test(l)) {
      baseUtil = 18;
      saturationFactor = 0.55;
    } else if (/kafka|msk|sqs/i.test(l)) {
      baseUtil = 22;
      saturationFactor = 0.7;
    } else if (/evergent|stripe|partner|external|saas/i.test(l)) {
      baseUtil = 35;
      saturationFactor = 1.4;
    }

    const utilizationPct = Math.min(100, Math.round(baseUtil * (1 + (safeMultiplier - 1) * 0.28 * saturationFactor)));
    const latencyAmplifier =
      utilizationPct >= 85 ? 1 + (utilizationPct - 75) * 0.06 : utilizationPct >= 65 ? 1.15 : 1.0;
    const scaledP95Ms = Math.round(profile.latencyP95Ms * latencyAmplifier);

    let status: NodeScaleImpact['status'] = 'healthy';
    let bottleneckNote = 'Scales smoothly within headroom';

    if (utilizationPct >= 85) {
      status = 'saturated';
      if (/aurora|rds|postgres|mysql/i.test(l)) {
        bottleneckNote = 'Connection pool & write IOPS saturation risk at peak';
        recommendations.add(`Add RDS Proxy / Read Replica or Redis cache-aside in front of [${n.label}].`);
      } else if (/evergent|stripe|partner|external|saas/i.test(l)) {
        bottleneckNote = '3rd-party rate limit / 429 throttling risk under burst';
        recommendations.add(`Wrap [${n.label}] with a Circuit Breaker and async queue buffer.`);
      } else {
        bottleneckNote = 'High compute/concurrency pressure; enable HPA / Auto-Scaling';
        recommendations.add(`Configure target-tracking Auto Scaling & multi-AZ spread for [${n.label}].`);
      }
    } else if (utilizationPct >= 65) {
      status = 'warning';
      bottleneckNote = 'Approaching 70%+ capacity; monitor P95 tail latency';
    }

    nodeImpacts.push({
      nodeId: n.id,
      label: n.label,
      type: n.type,
      baseCostUsd: Math.round(baseNodeCost),
      scaledCostUsd,
      baseP95Ms: profile.latencyP95Ms,
      scaledP95Ms,
      utilizationPct,
      status,
      bottleneckNote,
    });
  });

  if (safeMultiplier >= 5 && !hasCache) {
    recommendations.add('At 5x+ traffic, adding a Redis / CloudFront cache tier reduces DB load by ~60%.');
  }
  if (safeMultiplier >= 5 && !hasQueue) {
    recommendations.add('Introduce SQS/Kafka buffering for non-blocking mutations during match-day spikes.');
  }

  const baseMonthlyCostUsd = Math.round(baseCost.monthlyTotal);
  const scaledMonthlyCostUsd = Math.max(
    baseMonthlyCostUsd,
    nodeImpacts.reduce((acc, n) => acc + n.scaledCostUsd, 0)
  );

  const avgAmplifier =
    nodeImpacts.length > 0
      ? nodeImpacts.reduce((acc, n) => acc + n.scaledP95Ms / Math.max(1, n.baseP95Ms), 0) / nodeImpacts.length
      : 1;
  const scaledP95Ms = Math.round(baseSla.criticalPath.totalP95Ms * avgAmplifier);

  return {
    multiplier: safeMultiplier,
    baseMonthlyCostUsd,
    scaledMonthlyCostUsd,
    baseP95Ms: baseSla.criticalPath.totalP95Ms,
    scaledP95Ms,
    saturatedCount: nodeImpacts.filter((n) => n.status === 'saturated').length,
    warningCount: nodeImpacts.filter((n) => n.status === 'warning').length,
    nodeImpacts,
    recommendations: Array.from(recommendations),
  };
}
