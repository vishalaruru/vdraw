import { extractTopologyFromXml } from './architectureAuditor';
import { calculateDeterministicCost } from './costEstimator';
import { calculateArchitectureSla, inferComponentSlaProfile } from './slaLatencyCalculator';

export type HeatmapMode = 'cost' | 'latency' | 'security';
export type HeatmapTier = 'low' | 'medium' | 'high';

export interface NodeHeatmapScore {
  nodeId: string;
  label: string;
  tier: HeatmapTier;
  metricLabel: string;
  reason: string;
}

export interface CanvasHeatmapResult {
  mode: HeatmapMode;
  scores: NodeHeatmapScore[];
  summary: string;
  legend: {
    low: string;
    medium: string;
    high: string;
  };
  heatmapXml: string;
}

const TIER_STYLES: Record<HeatmapTier, string> = {
  low: 'fillColor=#dcfce7;strokeColor=#16a34a;strokeWidth=2;fontColor=#166534;',
  medium: 'fillColor=#fef3c7;strokeColor=#d97706;strokeWidth=2.5;fontColor=#92400e;',
  high: 'fillColor=#fee2e2;strokeColor=#dc2626;strokeWidth=3.5;fontColor=#991b1b;',
};

export function generateCanvasHeatmap(xml: string, mode: HeatmapMode): CanvasHeatmapResult {
  const topology = extractTopologyFromXml(xml);
  const candidateNodes = topology.nodes.filter(
    (n) => !n.isContainer && n.type !== 'container' && n.label.trim().length > 0
  );

  const scores: NodeHeatmapScore[] = [];

  if (mode === 'cost') {
    const costReport = calculateDeterministicCost(topology, 'aws', 'eu-west-1', 'prod', 'on_demand', true);
    const costByNodeId = new Map<string, number>();
    costReport.lineItems.forEach((item) => {
      // Line item ids follow `cost_${idx}_${n.id}`
      const match = item.id.match(/^cost_\d+_(.+)$/);
      if (match) {
        costByNodeId.set(match[1], item.monthlyCost);
      }
    });

    candidateNodes.forEach((n) => {
      const monthlyCost = costByNodeId.get(n.id) ?? 0;
      let tier: HeatmapTier = 'low';
      if (monthlyCost >= 300) tier = 'high';
      else if (monthlyCost >= 100) tier = 'medium';

      scores.push({
        nodeId: n.id,
        label: n.label,
        tier,
        metricLabel: `$${Math.round(monthlyCost)}/mo`,
        reason:
          monthlyCost === 0
            ? 'No direct cloud hosting bill ($0 boundary / client / SaaS)'
            : `Estimated ~$${Math.round(monthlyCost)}/mo in eu-west-1 (prod)`,
      });
    });

    const heatmapXml = applyHeatmapStyling(xml, scores);
    const highCount = scores.filter((s) => s.tier === 'high').length;
    return {
      mode,
      scores,
      summary: `FinOps Heatmap: ~$${Math.round(costReport.monthlyTotal)}/mo total across ${scores.length} components (${highCount} high-spend).`,
      legend: {
        low: '< $100/mo',
        medium: '$100–$299/mo',
        high: '$300+/mo',
      },
      heatmapXml,
    };
  }

  if (mode === 'latency') {
    const slaReport = calculateArchitectureSla(topology);
    const criticalIds = new Set(slaReport.criticalPath.pathHops.map((h) => h.nodeId));

    candidateNodes.forEach((n) => {
      const profile = inferComponentSlaProfile(n.label, n.type);
      const isCritical = criticalIds.has(n.id);
      const isExternalWan =
        profile.isThirdParty ||
        n.type === 'external' ||
        /\b(evergent|salesforce|stripe|paypal|adyen|twilio|auth0|okta|partner|saas|external|3rd party|third-party)\b/i.test(n.label);
      let tier: HeatmapTier = 'low';
      if (profile.latencyP95Ms >= 50 || isExternalWan) {
        tier = 'high';
      } else if (profile.latencyP95Ms >= 20 || isCritical) {
        tier = 'medium';
      }

      scores.push({
        nodeId: n.id,
        label: n.label,
        tier,
        metricLabel: `${profile.latencyP95Ms}ms P95`,
        reason: isCritical
          ? `On critical path (${profile.latencyP95Ms}ms P95, ${profile.availabilityPct}% SLA)`
          : `${profile.latencyP95Ms}ms P95 (${profile.availabilityPct}% SLA)`,
      });
    });

    const heatmapXml = applyHeatmapStyling(xml, scores);
    const highCount = scores.filter((s) => s.tier === 'high').length;
    return {
      mode,
      scores,
      summary: `Latency Heatmap: ${slaReport.criticalPath.totalP95Ms}ms critical-path P95 (${highCount} bottleneck/WAN node(s)).`,
      legend: {
        low: '< 20ms P95',
        medium: '20–49ms / Critical Path',
        high: '50ms+ / External WAN',
      },
      heatmapXml,
    };
  }

  // mode === 'security'
  candidateNodes.forEach((n) => {
    const l = n.label.toLowerCase();
    let tier: HeatmapTier = 'low';
    let metricLabel = 'Compliant';
    let reason = 'Internal component with no obvious exposure flags';

    if (/(http:\/\/|0\.0\.0\.0\/0|unencrypted|plaintext|no auth|public db|open port)/i.test(l)) {
      tier = 'high';
      metricLabel = 'Critical Risk';
      reason = 'Explicit insecure pattern detected (plaintext / unencrypted / open access)';
    } else if (n.type === 'database' || n.type === 'storage') {
      if (/(kms|encrypt|tls|ssl|private|vpc)/i.test(l)) {
        tier = 'low';
        metricLabel = 'Encrypted';
        reason = 'Encryption / private isolation indicator present';
      } else {
        tier = 'medium';
        metricLabel = 'Verify KMS';
        reason = 'Datastore should specify KMS encryption at rest & private subnet isolation';
      }
    } else if (n.type === 'gateway' || n.type === 'perimeter') {
      if (/(waf|tls|mtls|oauth|oidc|jwt|auth)/i.test(l)) {
        tier = 'low';
        metricLabel = 'Protected';
        reason = 'Edge security / TLS / Auth indicator present';
      } else {
        tier = 'medium';
        metricLabel = 'Add WAF/TLS';
        reason = 'Public edge component should explicitly enforce WAF & TLS 1.3';
      }
    } else if (n.type === 'external') {
      tier = 'medium';
      metricLabel = '3rd-Party WAN';
      reason = 'External SaaS trust boundary — enforce mTLS / OAuth2 & circuit breaker';
    }

    scores.push({
      nodeId: n.id,
      label: n.label,
      tier,
      metricLabel,
      reason,
    });
  });

  const heatmapXml = applyHeatmapStyling(xml, scores);
  const highCount = scores.filter((s) => s.tier === 'high').length;
  const medCount = scores.filter((s) => s.tier === 'medium').length;
  return {
    mode,
    scores,
    summary: `Security Heatmap: ${highCount} critical risk(s), ${medCount} review warning(s) across ${scores.length} nodes.`,
    legend: {
      low: 'Protected / Internal',
      medium: 'Needs Review (WAF/KMS)',
      high: 'Critical Exposure',
    },
    heatmapXml,
  };
}

export function applyHeatmapStyling(xml: string, scores: NodeHeatmapScore[]): string {
  const scoreById = new Map<string, NodeHeatmapScore>();
  scores.forEach((s) => scoreById.set(s.nodeId, s));

  return xml.replace(
    /(<mxCell[^>]*\bid="([^"]+)"[^>]*\bstyle=")([^"]*)(")/g,
    (whole, prefix, id, style, suffix) => {
      const score = scoreById.get(id);
      if (!score) {
        return whole;
      }

      let cleanStyle = style
        .replace(/fillColor=[^;]+;?/g, '')
        .replace(/strokeColor=[^;]+;?/g, '')
        .replace(/strokeWidth=[^;]+;?/g, '')
        .replace(/fontColor=[^;]+;?/g, '');

      if (!cleanStyle.endsWith(';') && cleanStyle.length > 0) {
        cleanStyle += ';';
      }

      return `${prefix}${cleanStyle}${TIER_STYLES[score.tier]}${suffix}`;
    }
  );
}
