import { extractTopologyFromXml, ParsedTopology } from './architectureAuditor';
import { resolveApiCredentials, buildGeminiUrlAndHeaders } from './apiKeyService';

export type CloudProvider = 'aws' | 'gcp' | 'azure';

export type InfraScopeType = 'cloud_infra' | 'external_saas' | 'client_device' | 'logical_boundary';

export type WorkloadScale = 'dev' | 'prod' | 'peak';

export type CommitmentModel = 'on_demand' | 'savings_1yr' | 'savings_3yr' | 'spot';

export type CostCategory =
  | 'Compute'
  | 'Database'
  | 'Storage'
  | 'Networking'
  | 'Caching & Queues'
  | 'Security & Observability'
  | 'External SaaS'
  | 'Client Runtime';

export interface WorkloadScaleConfig {
  id: WorkloadScale;
  label: string;
  multiplier: number;
  description: string;
  badge: string;
}

export const WORKLOAD_SCALES: Record<WorkloadScale, WorkloadScaleConfig> = {
  dev: {
    id: 'dev',
    label: 'Dev / Sandbox',
    multiplier: 0.28,
    description: 'Single AZ, scale-to-zero compute, minimal DB tier for non-prod environments',
    badge: '0.28x Dev Scale',
  },
  prod: {
    id: 'prod',
    label: 'Production Standard',
    multiplier: 1.0,
    description: 'Multi-AZ high availability, 2-4 tasks, continuous steady state production',
    badge: '1.0x Production',
  },
  peak: {
    id: 'peak',
    label: 'High-Scale Peak (Event / Matchday)',
    multiplier: 2.75,
    description: 'Autoscaling container fleets, 10x IOPS, read replicas, heavy CDN edge caching',
    badge: '2.75x Peak Burst',
  },
};

export interface CommitmentConfig {
  id: CommitmentModel;
  label: string;
  discountFactor: number;
  description: string;
  badge: string;
}

export const COMMITMENT_MODELS: Record<CommitmentModel, CommitmentConfig> = {
  on_demand: {
    id: 'on_demand',
    label: 'On-Demand (List Price)',
    discountFactor: 1.0,
    description: 'Standard pay-as-you-go cloud retail rates without long-term commitment',
    badge: '100% On-Demand',
  },
  savings_1yr: {
    id: 'savings_1yr',
    label: '1-Year Savings Plan / RI',
    discountFactor: 0.68, // 32% discount
    description: '1-Year steady-state commitment for compute instances & managed databases',
    badge: 'Save 32%',
  },
  savings_3yr: {
    id: 'savings_3yr',
    label: '3-Year Savings Plan / RI',
    discountFactor: 0.48, // 52% discount
    description: '3-Year enterprise commitment for maximum core infrastructure discounts',
    badge: 'Save 52%',
  },
  spot: {
    id: 'spot',
    label: 'Spot / Preemptible Fleet',
    discountFactor: 0.35, // 65% discount
    description: 'Excess cloud capacity for async workers, queues, and stateless containers',
    badge: 'Save 65%',
  },
};

export interface CostLineItem {
  id: string;
  componentName: string;
  cloudService: string;
  instanceTypeOrTier: string;
  monthlyCost: number;
  category: CostCategory;
  infraScope: InfraScopeType;
  notes: string;
  quantity?: number;
  baseMonthlyCost?: number;
}

export interface FinOpsSavingTip {
  id: string;
  title: string;
  description: string;
  estimatedMonthlySavings: number;
  difficulty: 'Easy (Config)' | 'Medium (Refactor)' | 'Advanced (Architectural)';
}

export interface ScopeBreakdown {
  cloudInfraCount: number;
  externalSaasCount: number;
  clientDeviceCount: number;
  logicalBoundaryCount: number;
  totalNodes: number;
}

export interface CategorySpendItem {
  category: CostCategory;
  monthlyTotal: number;
  percentage: number;
  color: string;
  itemCount: number;
}

export interface MultiCloudEstimate {
  provider: CloudProvider;
  name: string;
  monthlyTotal: number;
  annualTotal: number;
  diffPercentVsSelected: number;
  isLowest: boolean;
  highlight: string;
}

export interface DataTransferEstimate {
  estimatedGb: number;
  monthlyCost: number;
  interConnectionsCount: number;
  notes: string;
}

export interface CostEstimateResult {
  provider: CloudProvider;
  region: string;
  scale: WorkloadScale;
  commitment: CommitmentModel;
  currency: string;
  monthlyTotal: number;
  annualTotal: number;
  onDemandBaselineMonthly: number;
  commitmentSavingsMonthly: number;
  lineItems: CostLineItem[];
  savingsTips: FinOpsSavingTip[];
  summary: string;
  scopeBreakdown: ScopeBreakdown;
  categoryBreakdown: CategorySpendItem[];
  multiCloudComparison: MultiCloudEstimate[];
  dataTransferEstimate: DataTransferEstimate;
  dataTransferAllowance?: DataTransferEstimate;
}

/**
 * Classifies whether an architectural component represents in-scope billable cloud infrastructure,
 * an external third-party SaaS platform, an end-user client device, or a logical grouping container.
 */
export function classifyInfraScope(label: string, isContainer?: boolean): InfraScopeType {
  const l = (label || '').toLowerCase().trim();

  // 1. Explicit Virtual Networking / Organizational Boundaries ($0 hardware cost)
  if (
    /\b(vpc|subnet|dmz|availability zone|az\b|security boundary|k8s namespace|namespace|cluster boundary|enclave|network boundary|logical boundary|boundary|virtual network)\b/i.test(l)
  ) {
    return 'logical_boundary';
  }

  // 2. Client-Side Runtime / Consumer Endpoints ($0 internal cloud hosting compute)
  if (
    /\b(ios|android|roku|apple tv|smart tv|mobile app|tablet|client|browser|end user|fe & web|lrd|html5|frontend device|touchpoint|user interface|ui app)\b/i.test(l)
  ) {
    return 'client_device';
  }

  // 3. External 3rd-Party SaaS / Vendor Platforms (Billed externally via vendor contracts, $0 cloud hosting invoice)
  if (
    /\b(evergent|snowflake|salesforce|stripe|paypal|adyen|twilio|auth0|okta|datadog|newrelic|pagerduty|launchdarkly|mixpanel|braze|segment|hubspot|zendesk|external|third-party|3rd party|vendor|saas|partner api)\b/i.test(l)
  ) {
    return 'external_saas';
  }

  // 4. If tagged as a layout container without infrastructure keywords
  if (
    isContainer &&
    !/\b(cluster|eks|ecs|k8s|kubernetes|service|database|db|rds|dynamo|cache|redis|queue|kafka|server|lambda|api|topic|gateway|waf|subscriptions|offers)\b/i.test(l)
  ) {
    return 'logical_boundary';
  }

  // 5. Default: In-scope billable Cloud Infrastructure
  return 'cloud_infra';
}

/**
 * Normalizes any scope string returned from Gemini or heuristics into a canonical InfraScopeType
 */
export function normalizeScope(
  scopeRaw: string | undefined,
  label: string,
  isContainer?: boolean
): InfraScopeType {
  const deterministic = classifyInfraScope(label, isContainer);
  if (
    deterministic === 'external_saas' ||
    deterministic === 'client_device' ||
    deterministic === 'logical_boundary'
  ) {
    return deterministic;
  }

  const s = String(scopeRaw || '').toLowerCase().trim().replace(/[-_\s]+/g, '_');
  if (s === 'external_saas' || s.includes('saas') || s.includes('vendor') || s.includes('third_party') || s.includes('external')) {
    return 'external_saas';
  }
  if (s === 'client_device' || s.includes('client') || s.includes('device') || s.includes('mobile') || s.includes('browser') || s.includes('frontend')) {
    return 'client_device';
  }
  if (s === 'logical_boundary' || s.includes('boundary') || s.includes('vpc') || s.includes('subnet') || s.includes('enclave')) {
    return 'logical_boundary';
  }

  return 'cloud_infra';
}

// Standard Baseline Cloud Pricing Catalogs (Normalized across AWS / GCP / Azure)
const BASELINE_CATALOG: Record<CloudProvider, Record<string, { service: string; tier: string; cost: number; category: CostCategory }>> = {
  aws: {
    perimeter: { service: 'AWS WAF v2 + CloudFront', tier: 'Global Edge + Core Rules', cost: 28.00, category: 'Security & Observability' },
    gateway: { service: 'Application Load Balancer (ALB)', tier: 'Standard (1 ALB + 15 LCU)', cost: 24.50, category: 'Networking' },
    client: { service: 'CloudFront CDN Hosting / S3 Website', tier: 'Edge Distribution (100GB Out)', cost: 8.50, category: 'Networking' },
    service: { service: 'AWS ECS Fargate / EKS', tier: '2 vCPU, 4GB RAM (2 Tasks)', cost: 58.40, category: 'Compute' },
    database: { service: 'Amazon RDS PostgreSQL (Multi-AZ)', tier: 'db.r6g.large (2 vCPU, 16GB, 100GB gp3)', cost: 182.50, category: 'Database' },
    cache: { service: 'Amazon ElastiCache Redis', tier: 'cache.t4g.medium (2 Nodes Multi-AZ)', cost: 48.20, category: 'Caching & Queues' },
    queue: { service: 'Amazon SQS + SNS', tier: 'Standard + FIFO (10M requests/mo)', cost: 4.80, category: 'Caching & Queues' },
    dlq: { service: 'Amazon SQS Dead-Letter Queue', tier: 'Standard SQS Storage', cost: 1.20, category: 'Caching & Queues' },
    object_storage: { service: 'Amazon S3 Standard', tier: '500 GB Storage + Lifecycle', cost: 11.50, category: 'Storage' },
    auth: { service: 'AWS Cognito User Pools', tier: 'Up to 25,000 MAU', cost: 15.00, category: 'Security & Observability' },
    telemetry: { service: 'Amazon CloudWatch + X-Ray', tier: 'Logs Ingestion + Metrics Alarms', cost: 18.00, category: 'Security & Observability' },
    secret_vault: { service: 'AWS Secrets Manager + KMS', tier: '10 Secrets + Customer Managed Key', cost: 5.00, category: 'Security & Observability' },
    vpc_endpoint: { service: 'AWS PrivateLink VPC Endpoints', tier: '2 Interface Endpoints (S3/ECR)', cost: 14.40, category: 'Networking' },
    connection_pool: { service: 'Amazon RDS Proxy', tier: 'Managed Database Connection Multiplexer', cost: 21.60, category: 'Database' },
    circuit_breaker: { service: 'AWS App Mesh / Envoy Proxy', tier: 'Service Mesh Control Plane', cost: 12.00, category: 'Compute' },
  },
  gcp: {
    perimeter: { service: 'Google Cloud Armor + Cloud CDN', tier: 'Edge Security Policy', cost: 24.00, category: 'Security & Observability' },
    gateway: { service: 'Google Cloud Load Balancing', tier: 'Global External HTTPS LB', cost: 22.00, category: 'Networking' },
    client: { service: 'Firebase / Cloud Storage Static', tier: 'CDN Edge Delivery', cost: 7.50, category: 'Networking' },
    service: { service: 'Google Cloud Run / GKE Autopilot', tier: '2 vCPU, 4GB RAM (Scale-to-Zero)', cost: 46.20, category: 'Compute' },
    database: { service: 'Google Cloud SQL PostgreSQL (HA)', tier: 'db-custom-2-15360 (High Availability)', cost: 168.00, category: 'Database' },
    cache: { service: 'Google Cloud Memorystore Redis', tier: 'Standard Tier (5 GB High Availability)', cost: 44.00, category: 'Caching & Queues' },
    queue: { service: 'Google Cloud Pub/Sub', tier: 'Standard Message Ingestion (50GB)', cost: 5.00, category: 'Caching & Queues' },
    dlq: { service: 'Google Cloud Pub/Sub Dead-Letter Topic', tier: 'Storage & Retries', cost: 1.00, category: 'Caching & Queues' },
    object_storage: { service: 'Google Cloud Storage', tier: 'Standard Storage (500 GB)', cost: 10.00, category: 'Storage' },
    auth: { service: 'Google Identity Platform', tier: 'OAuth2 / OIDC Auth', cost: 12.00, category: 'Security & Observability' },
    telemetry: { service: 'Google Cloud Operations (Stackdriver)', tier: 'Logs & Metrics Ingestion', cost: 16.00, category: 'Security & Observability' },
    secret_vault: { service: 'Google Secret Manager', tier: '10 Secrets + KMS Encryption', cost: 4.50, category: 'Security & Observability' },
    vpc_endpoint: { service: 'Private Service Connect', tier: 'Internal Google APIs Endpoint', cost: 12.00, category: 'Networking' },
    connection_pool: { service: 'Cloud SQL Auth Proxy / PgBouncer', tier: 'Connection Pooling Container', cost: 14.00, category: 'Database' },
    circuit_breaker: { service: 'Traffic Director / Istio Mesh', tier: 'Managed Envoy Control Plane', cost: 10.00, category: 'Compute' },
  },
  azure: {
    perimeter: { service: 'Azure Front Door + WAF', tier: 'Standard Profile + Managed Rules', cost: 35.00, category: 'Security & Observability' },
    gateway: { service: 'Azure Application Gateway', tier: 'Standard v2 (1 Instance)', cost: 26.50, category: 'Networking' },
    client: { service: 'Azure Static Web Apps', tier: 'Standard Plan', cost: 9.00, category: 'Networking' },
    service: { service: 'Azure Container Apps / AKS', tier: '2 vCPU, 4GB RAM Dedicated', cost: 54.00, category: 'Compute' },
    database: { service: 'Azure Database for PostgreSQL Flexible', tier: 'General Purpose (D2s_v5, Zone-Redundant)', cost: 174.00, category: 'Database' },
    cache: { service: 'Azure Cache for Redis', tier: 'Standard C1 (1 GB High Availability)', cost: 49.50, category: 'Caching & Queues' },
    queue: { service: 'Azure Service Bus', tier: 'Standard Messaging Tier', cost: 10.00, category: 'Caching & Queues' },
    dlq: { service: 'Azure Service Bus Dead-Letter Queue', tier: 'Included in Service Bus', cost: 0.50, category: 'Caching & Queues' },
    object_storage: { service: 'Azure Blob Storage', tier: 'Hot Tier LRS (500 GB)', cost: 10.50, category: 'Storage' },
    auth: { service: 'Microsoft Entra External ID', tier: 'Up to 25k MAU', cost: 16.00, category: 'Security & Observability' },
    telemetry: { service: 'Azure Monitor & Application Insights', tier: '5GB Daily Data Ingestion', cost: 19.00, category: 'Security & Observability' },
    secret_vault: { service: 'Azure Key Vault', tier: 'Standard HSM Key Vault', cost: 4.00, category: 'Security & Observability' },
    vpc_endpoint: { service: 'Azure Private Endpoint', tier: 'PrivateLink Service Attachment', cost: 11.00, category: 'Networking' },
    connection_pool: { service: 'PgBouncer / Azure Flex Proxy', tier: 'Multiplexing Buffer', cost: 15.00, category: 'Database' },
    circuit_breaker: { service: 'Azure Open Service Mesh', tier: 'Managed Envoy Sidecars', cost: 12.00, category: 'Compute' },
  },
};

const REGIONAL_MULTIPLIERS: Record<string, number> = {
  'us-east-1': 1.0, // Baseline US East
  'us-west-2': 1.02,
  'eu-west-1': 1.08,
  'ap-south-1': 0.92, // Mumbai discount
  'ap-southeast-1': 1.05,
};

const CATEGORY_COLORS: Record<CostCategory, string> = {
  Compute: '#3b82f6', // blue-500
  Database: '#6366f1', // indigo-500
  Storage: '#f59e0b', // amber-500
  Networking: '#06b6d4', // cyan-500
  'Caching & Queues': '#10b981', // emerald-500
  'Security & Observability': '#f43f5e', // rose-500
  'External SaaS': '#a855f7', // purple-500
  'Client Runtime': '#14b8a6', // teal-500
};

export async function estimateDiagramCost(
  xml: string,
  provider: CloudProvider = 'aws',
  region: string = 'us-east-1',
  scale: WorkloadScale = 'prod',
  commitment: CommitmentModel = 'on_demand',
  apiKey?: string
): Promise<CostEstimateResult> {
  const topology = extractTopologyFromXml(xml);
  const scaleConfig = WORKLOAD_SCALES[scale];
  const commitConfig = COMMITMENT_MODELS[commitment];

  let keyToUse = '';
  let proxyUrl = '';
  try {
    const creds = await resolveApiCredentials(apiKey);
    keyToUse = creds.key;
    proxyUrl = creds.proxyUrl;
  } catch {
    // Return deterministic estimate if no API key is available
    return calculateDeterministicCost(topology, provider, region, scale, commitment);
  }

  // If no credentials or proxy, immediately return deterministic estimate with zero delay
  if (!keyToUse.trim() && !proxyUrl) {
    return calculateDeterministicCost(topology, provider, region, scale, commitment);
  }

  // If Gemini API is accessible, request enhanced live FinOps breakdown
  const candidateModels = [
    'gemini-3-flash-preview',
    'gemini-3.1-flash-lite',
    'gemini-3.5-flash',
  ];

  const COST_PROMPT = `You are a Principal Cloud FinOps Specialist and Certified Solutions Architect for ${provider.toUpperCase()}.
Analyze this software architecture topology (${topology.nodes.length} nodes, ${topology.edges.length} connections).
Target Region: ${region}
Workload Scale Preset: ${scaleConfig.label} (${scaleConfig.description})
Pricing Commitment: ${commitConfig.label} (${commitConfig.badge})

CRITICAL ARCHITECTURE FINOPS BOUNDARY INSTRUCTIONS:
Architecture diagrams depict both internal billable cloud infrastructure and external/client touchpoints. You MUST accurately classify each component's "infraScope":
1. "cloud_infra": In-scope provisioned cloud resources (ECS, EKS, RDS, SQS, S3, DynamoDB, Kafka, ALB, WAF, etc.) that appear on your ${provider.toUpperCase()} cloud hosting invoice. Provide realistic monthlyCost.
2. "external_saas": External 3rd-party vendor SaaS (e.g. Evergent, Snowflake, Stripe, Twilio, Datadog). Assign monthlyCost: 0.00 because these are billed via external vendor contracts, not your ${provider.toUpperCase()} cloud hosting invoice. Set category to "External SaaS" and notes to explain vendor billing.
3. "client_device": Client-side endpoints (iOS, Android, Roku, Smart TV, Web SPAs, mobile apps). Assign monthlyCost: 0.00 because compute runs on consumer hardware. Set category to "Client Runtime".
4. "logical_boundary": Structural groupings (VPC, Subnet, DMZ, Cluster Boundary). Assign monthlyCost: 0.00.

The "monthlyTotal" must strictly be the sum of "cloud_infra" resources only!

Component Nodes:
${topology.nodes.map((n) => `- [${n.label}] (Type: ${n.type}, Inferred Scope: ${classifyInfraScope(n.label, n.isContainer)})`).join('\n')}

Connections:
${topology.edges.map((e) => `- ${e.source} -> ${e.target} (${e.label || 'standard'})`).join('\n')}

Provide realistic component-level sizing, monthly cost in USD, and 3 actionable FinOps cost-optimization recommendations.
Return strictly a valid JSON object matching:
{
  "provider": "${provider}",
  "region": "${region}",
  "currency": "USD",
  "monthlyTotal": 482.50,
  "annualTotal": 5790.00,
  "summary": "Concise summary of architecture expenditure drivers, noting billable cloud resources vs external/client touchpoints.",
  "scopeBreakdown": {
    "cloudInfraCount": 8,
    "externalSaasCount": 2,
    "clientDeviceCount": 1,
    "logicalBoundaryCount": 1,
    "totalNodes": 12
  },
  "lineItems": [
    {
      "id": "item_1",
      "componentName": "Primary PostgreSQL",
      "cloudService": "Amazon RDS PostgreSQL (Multi-AZ)",
      "instanceTypeOrTier": "db.r6g.large (2 vCPU, 16GB)",
      "monthlyCost": 182.50,
      "category": "Database",
      "infraScope": "cloud_infra",
      "notes": "Includes Multi-AZ synchronous standby"
    },
    {
      "id": "item_2",
      "componentName": "Evergent",
      "cloudService": "External Subscriber Management Platform",
      "instanceTypeOrTier": "Third-Party SaaS Subscription",
      "monthlyCost": 0.00,
      "category": "External SaaS",
      "infraScope": "external_saas",
      "notes": "Billed externally under vendor SaaS contract (excluded from cloud infra invoice)"
    }
  ],
  "savingsTips": [
    {
      "id": "tip_1",
      "title": "Adopt Aurora Serverless v2 for Non-Peak Autoscaling",
      "description": "Switching provisioned RDS to Aurora Serverless v2 enables scaling down to 0.5 ACU during idle off-hours.",
      "estimatedMonthlySavings": 65.00,
      "difficulty": "Medium (Refactor)"
    }
  ]
}
Do NOT include markdown backticks or conversational text.`;

  for (const model of candidateModels) {
    try {
      const { url, headers } = buildGeminiUrlAndHeaders(model, keyToUse, proxyUrl);
      const response = await fetch(url, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          contents: [
            {
              role: 'user',
              parts: [{ text: COST_PROMPT }],
            },
          ],
          generationConfig: {
            temperature: 0.1,
            responseMimeType: 'application/json',
          },
        }),
      });

      if (!response.ok) continue;
      const data = await response.json();
      const raw = data?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!raw) continue;

      const parsed = JSON.parse(raw) as CostEstimateResult;
      if (parsed.monthlyTotal !== undefined && parsed.lineItems?.length > 0) {
        const catalog = BASELINE_CATALOG[provider];
        const regionalMultiplier = REGIONAL_MULTIPLIERS[region] || 1.0;

        // Calibrate line items with verified infraScope & base costs
        parsed.lineItems = parsed.lineItems.map((item) => {
          const scope = normalizeScope(item.infraScope, item.componentName);
          let baseCost = item.monthlyCost || 0;

          if (scope === 'cloud_infra' && baseCost <= 0) {
            const compName = (item.componentName || '').toLowerCase();
            const fallbackNode = topology.nodes.find((n) => (n.label || '').toLowerCase() === compName);
            const typeKey = (fallbackNode?.type && fallbackNode.type in catalog) ? fallbackNode.type : 'service';
            const catEntry = catalog[typeKey] || catalog.service;
            baseCost = catEntry.cost * regionalMultiplier;
          }

          const effectiveCost = scope === 'cloud_infra'
            ? Math.round(baseCost * scaleConfig.multiplier * commitConfig.discountFactor * 100) / 100
            : 0;

          return {
            ...item,
            infraScope: scope,
            baseMonthlyCost: baseCost,
            monthlyCost: effectiveCost,
            quantity: 1,
          };
        });

        // Add hidden Data Transfer & NAT Gateway allowance
        const dataTransfer = calculateDataTransferAllowance(topology, scale);
        parsed.lineItems.push({
          id: 'item_data_transfer',
          componentName: 'Inter-AZ Traffic & NAT Gateway Allowance',
          cloudService: `${provider.toUpperCase()} Cross-AZ Transit & NAT Data Processing`,
          instanceTypeOrTier: `Est. ${dataTransfer.estimatedGb} GB/mo egress & transit`,
          monthlyCost: dataTransfer.monthlyCost,
          category: 'Networking',
          infraScope: 'cloud_infra',
          notes: dataTransfer.notes,
          quantity: 1,
          baseMonthlyCost: dataTransfer.monthlyCost,
        });

        const cloudItems = parsed.lineItems.filter((i) => i.infraScope === 'cloud_infra');
        const onDemandBaseline = Math.round(
          cloudItems.reduce((acc, item) => acc + (item.baseMonthlyCost || item.monthlyCost) * scaleConfig.multiplier, 0) * 100
        ) / 100;

        parsed.monthlyTotal = Math.round(cloudItems.reduce((acc, item) => acc + item.monthlyCost, 0) * 100) / 100;
        parsed.annualTotal = Math.round(parsed.monthlyTotal * 12 * 100) / 100;
        parsed.onDemandBaselineMonthly = onDemandBaseline;
        parsed.commitmentSavingsMonthly = Math.max(0, Math.round((onDemandBaseline - parsed.monthlyTotal) * 100) / 100);

        parsed.scale = scale;
        parsed.commitment = commitment;

        parsed.scopeBreakdown = {
          cloudInfraCount: cloudItems.length,
          externalSaasCount: parsed.lineItems.filter((i) => i.infraScope === 'external_saas').length,
          clientDeviceCount: parsed.lineItems.filter((i) => i.infraScope === 'client_device').length,
          logicalBoundaryCount: parsed.lineItems.filter((i) => i.infraScope === 'logical_boundary').length,
          totalNodes: parsed.lineItems.length,
        };

        parsed.categoryBreakdown = calculateCategoryBreakdown(parsed.lineItems, parsed.monthlyTotal);
        parsed.multiCloudComparison = calculateMultiCloudComparison(topology, region, scale, commitment, provider);
        parsed.dataTransferEstimate = dataTransfer;
        parsed.dataTransferAllowance = dataTransfer;

        return parsed;
      }
    } catch {
      // Fallback to deterministic catalog
    }
  }

  // Deterministic Catalog Estimator Fallback
  return calculateDeterministicCost(topology, provider, region, scale, commitment);
}

export function calculateDeterministicCost(
  topology: ParsedTopology,
  provider: CloudProvider,
  region: string,
  scale: WorkloadScale = 'prod',
  commitment: CommitmentModel = 'on_demand',
  skipMultiCloud: boolean = false
): CostEstimateResult {
  const nodes = topology.nodes;
  const regionalMultiplier = REGIONAL_MULTIPLIERS[region] || 1.0;
  const scaleConfig = WORKLOAD_SCALES[scale];
  const commitConfig = COMMITMENT_MODELS[commitment];
  const catalog = BASELINE_CATALOG[provider];
  const lineItems: CostLineItem[] = [];

  const countedTypes = new Map<string, number>();

  nodes.forEach((n, idx) => {
    const scope = classifyInfraScope(n.label, n.isContainer);

    if (scope === 'logical_boundary') {
      lineItems.push({
        id: `cost_${idx}_${n.id}`,
        componentName: n.label,
        cloudService: 'Logical Container / Virtual Boundary',
        instanceTypeOrTier: 'Virtual Enclosure ($0)',
        monthlyCost: 0,
        baseMonthlyCost: 0,
        category: 'Networking',
        infraScope: 'logical_boundary',
        notes: 'Logical organizational boundary ($0 hardware provisioning cost)',
        quantity: 1,
      });
      return;
    }

    if (scope === 'client_device') {
      lineItems.push({
        id: `cost_${idx}_${n.id}`,
        componentName: n.label,
        cloudService: 'Client Device / User Endpoint',
        instanceTypeOrTier: 'End-User Hardware Runtime',
        monthlyCost: 0,
        baseMonthlyCost: 0,
        category: 'Client Runtime',
        infraScope: 'client_device',
        notes: 'Executes on consumer client hardware; zero cloud compute hosting cost',
        quantity: 1,
      });
      return;
    }

    if (scope === 'external_saas') {
      lineItems.push({
        id: `cost_${idx}_${n.id}`,
        componentName: n.label,
        cloudService: 'External 3rd-Party SaaS / Partner API',
        instanceTypeOrTier: 'Vendor Subscription / Enterprise Contract',
        monthlyCost: 0,
        baseMonthlyCost: 0,
        category: 'External SaaS',
        infraScope: 'external_saas',
        notes: 'Billed via external vendor subscription or per-transaction contract, not cloud infra',
        quantity: 1,
      });
      return;
    }

    // In-Scope Cloud Infrastructure
    const typeKey = n.type in catalog ? n.type : 'service';
    const entry = catalog[typeKey] || catalog.service;
    const count = (countedTypes.get(typeKey) || 0) + 1;
    countedTypes.set(typeKey, count);

    // Apply incremental discount for multiple similar nodes (e.g. read replicas or clustered services)
    const discountFactor = count > 1 ? 0.85 : 1.0;
    const baseCost = Math.round(entry.cost * regionalMultiplier * discountFactor * 100) / 100;
    const effectiveCost = Math.round(baseCost * scaleConfig.multiplier * commitConfig.discountFactor * 100) / 100;

    lineItems.push({
      id: `cost_${idx}_${n.id}`,
      componentName: n.label,
      cloudService: entry.service,
      instanceTypeOrTier: entry.tier,
      monthlyCost: effectiveCost,
      baseMonthlyCost: baseCost,
      category: entry.category,
      infraScope: 'cloud_infra',
      notes: count > 1 ? `Cluster member #${count} (15% bulk reserved discount)` : 'Primary provisioned baseline',
      quantity: 1,
    });
  });

  // Add hidden Data Transfer & NAT Gateway allowance
  const dataTransfer = calculateDataTransferAllowance(topology, scale);
  lineItems.push({
    id: 'item_data_transfer',
    componentName: 'Inter-AZ Traffic & NAT Gateway Allowance',
    cloudService: `${provider.toUpperCase()} Cross-AZ Transit & NAT Data Processing`,
    instanceTypeOrTier: `Est. ${dataTransfer.estimatedGb} GB/mo egress & transit`,
    monthlyCost: dataTransfer.monthlyCost,
    baseMonthlyCost: dataTransfer.monthlyCost,
    category: 'Networking',
    infraScope: 'cloud_infra',
    notes: dataTransfer.notes,
    quantity: 1,
  });

  const cloudInfraItems = lineItems.filter((i) => i.infraScope === 'cloud_infra');
  const onDemandBaseline = Math.round(
    cloudInfraItems.reduce((acc, item) => acc + (item.baseMonthlyCost || item.monthlyCost) * scaleConfig.multiplier, 0) * 100
  ) / 100;

  const monthlyTotal = Math.round(cloudInfraItems.reduce((acc, item) => acc + item.monthlyCost, 0) * 100) / 100;
  const annualTotal = Math.round(monthlyTotal * 12 * 100) / 100;
  const commitmentSavingsMonthly = Math.max(0, Math.round((onDemandBaseline - monthlyTotal) * 100) / 100);

  const scopeBreakdown: ScopeBreakdown = {
    cloudInfraCount: cloudInfraItems.length,
    externalSaasCount: lineItems.filter((i) => i.infraScope === 'external_saas').length,
    clientDeviceCount: lineItems.filter((i) => i.infraScope === 'client_device').length,
    logicalBoundaryCount: lineItems.filter((i) => i.infraScope === 'logical_boundary').length,
    totalNodes: lineItems.length,
  };

  const savingsTips: FinOpsSavingTip[] = [];

  // Generate intelligent FinOps recommendations based on component composition
  if (nodes.some((n) => n.type === 'database')) {
    savingsTips.push({
      id: 'tip_db_serverless',
      title: 'Transition Stateful Database to Serverless Auto-Pause',
      description: 'Switching provisioned 24/7 DB instances to Aurora Serverless v2 or Cloud SQL Serverless auto-scales down compute during nighttime and off-peak hours.',
      estimatedMonthlySavings: Math.round(monthlyTotal * 0.22),
      difficulty: 'Medium (Refactor)',
    });
  }

  if (nodes.some((n) => n.type === 'service')) {
    savingsTips.push({
      id: 'tip_compute_savings_plan',
      title: 'Commit to 1-Year Compute Savings Plans (32% Discount)',
      description: 'Applying 1-year No-Upfront Compute Savings Plans on steady-state containers or VMs reduces hourly compute rates by up to 32%.',
      estimatedMonthlySavings: Math.round(monthlyTotal * 0.18),
      difficulty: 'Easy (Config)',
    });
  }

  if (nodes.some((n) => n.type === 'cache')) {
    savingsTips.push({
      id: 'tip_cache_offload',
      title: 'Increase Cache TTL to Lower Database IOPS & CPU Sizing',
      description: 'Extending Redis key TTL by 15 minutes offloads 35% of repetitive read queries, permitting down-sizing the primary database tier.',
      estimatedMonthlySavings: Math.round(monthlyTotal * 0.12),
      difficulty: 'Easy (Config)',
    });
  }

  const categoryBreakdown = calculateCategoryBreakdown(lineItems, monthlyTotal);
  const multiCloudComparison = skipMultiCloud
    ? []
    : calculateMultiCloudComparison(topology, region, scale, commitment, provider);

  const externalCountText =
    scopeBreakdown.externalSaasCount > 0 ? ` + ${scopeBreakdown.externalSaasCount} external SaaS (vendor contracts)` : '';
  const clientCountText =
    scopeBreakdown.clientDeviceCount > 0 ? ` + ${scopeBreakdown.clientDeviceCount} client devices` : '';

  return {
    provider,
    region,
    scale,
    commitment,
    currency: 'USD',
    monthlyTotal,
    annualTotal,
    onDemandBaselineMonthly: onDemandBaseline,
    commitmentSavingsMonthly,
    lineItems,
    savingsTips,
    scopeBreakdown,
    categoryBreakdown,
    multiCloudComparison,
    dataTransferEstimate: dataTransfer,
    dataTransferAllowance: dataTransfer,
    summary: `Estimated ${provider.toUpperCase()} architecture run-rate in ${region}: $${monthlyTotal.toFixed(2)}/mo ($${annualTotal.toFixed(2)}/yr) under ${scaleConfig.label} with ${commitConfig.label} across ${scopeBreakdown.cloudInfraCount} billable cloud resources${externalCountText}${clientCountText}. Potential FinOps savings of up to $${savingsTips.reduce((a, b) => a + b.estimatedMonthlySavings, 0)}/mo identified.`,
  };
}

/**
 * Calculates Hidden Cost: Inter-AZ Data Transfer and NAT Gateway traffic allowance
 */
export function calculateDataTransferAllowance(
  topology: ParsedTopology,
  scale: WorkloadScale
): DataTransferEstimate {
  const edgeCount = topology.edges.length || 4;
  const gbPerEdge = scale === 'dev' ? 15 : scale === 'peak' ? 180 : 45;
  const estimatedGb = Math.max(120, edgeCount * gbPerEdge);

  // AWS/GCP/Azure standard data transit processing: ~$0.045/GB NAT Gateway + $0.01/GB cross-AZ
  const natAndCrossAzRate = 0.055;
  const monthlyCost = Math.round(estimatedGb * natAndCrossAzRate * 100) / 100;

  return {
    estimatedGb,
    monthlyCost,
    interConnectionsCount: edgeCount,
    notes: `Derived from ${edgeCount} inter-component communication paths crossing subnets/AZs ($0.045/GB NAT + $0.01/GB inter-AZ transit).`,
  };
}

/**
 * Groups and computes the spend distribution across architectural categories
 */
export function calculateCategoryBreakdown(
  lineItems: CostLineItem[],
  monthlyTotal: number
): CategorySpendItem[] {
  const map = new Map<CostCategory, { total: number; count: number }>();

  lineItems.forEach((item) => {
    if (item.infraScope !== 'cloud_infra') return;
    const curr = map.get(item.category) || { total: 0, count: 0 };
    curr.total += item.monthlyCost;
    curr.count += 1;
    map.set(item.category, curr);
  });

  const safeTotal = Math.max(monthlyTotal, 1);
  const result: CategorySpendItem[] = [];

  map.forEach((val, cat) => {
    const rounded = Math.round(val.total * 100) / 100;
    const pct = Math.round((rounded / safeTotal) * 100);
    result.push({
      category: cat,
      monthlyTotal: rounded,
      percentage: pct,
      color: CATEGORY_COLORS[cat] || '#64748b',
      itemCount: val.count,
    });
  });

  return result.sort((a, b) => b.monthlyTotal - a.monthlyTotal);
}

/**
 * Computes side-by-side cost arbitrage across AWS, GCP, and Azure for this exact diagram
 */
export function calculateMultiCloudComparison(
  topology: ParsedTopology,
  region: string,
  scale: WorkloadScale,
  commitment: CommitmentModel,
  activeProvider: CloudProvider
): MultiCloudEstimate[] {
  const providers: { id: CloudProvider; name: string; highlight: string }[] = [
    { id: 'aws', name: 'Amazon Web Services (AWS)', highlight: 'Mature managed services & multi-AZ ecosystem' },
    { id: 'gcp', name: 'Google Cloud Platform (GCP)', highlight: 'Cost-effective Cloud Run serverless & BigQuery scaling' },
    { id: 'azure', name: 'Microsoft Azure', highlight: 'Enterprise agreement bundling & Hybrid Benefit savings' },
  ];

  const results = providers.map((p) => {
    // Pass skipMultiCloud = true to prevent infinite recursion
    const est = calculateDeterministicCost(topology, p.id, region, scale, commitment, true);
    return {
      provider: p.id,
      name: p.name,
      monthlyTotal: est.monthlyTotal,
      annualTotal: est.annualTotal,
      diffPercentVsSelected: 0,
      isLowest: false,
      highlight: p.highlight,
    };
  });

  const activeEstimate = results.find((r) => r.provider === activeProvider);
  const activeMonthly = activeEstimate?.monthlyTotal || 1;

  // Find lowest
  let minTotal = Infinity;
  results.forEach((r) => {
    if (r.monthlyTotal < minTotal) {
      minTotal = r.monthlyTotal;
    }
  });

  results.forEach((r) => {
    r.isLowest = r.monthlyTotal === minTotal;
    r.diffPercentVsSelected = Math.round(((r.monthlyTotal - activeMonthly) / activeMonthly) * 100);
  });

  return results;
}
