/**
 * Latency, SLA & Availability Calculator for DATK — Dazn Architect's Tool Kit
 * Computes composite system uptime, downtime budgets, P50/P95/P99 latencies, and critical paths.
 */

import { ParsedTopology } from './architectureAuditor';

export type LatencyIndicatorType = 'aws_infra' | 'external' | 'edge_cdn' | 'compute_app';

export interface LatencyIndicatorInfo {
  type: LatencyIndicatorType;
  label: string; // "AWS Infra" | "External (3rd-Party)" | "Edge / CDN" | "In-VPC Compute"
  shortCode: string; // "AWS" | "EXTERNAL" | "EDGE" | "COMPUTE"
  badgeClass: string;
  icon: string;
  tooltip: string;
}

export interface IndicatorLatencyBreakdown {
  type: LatencyIndicatorType;
  label: string;
  totalP95Ms: number;
  percentage: number;
  hopCount: number;
  badgeClass: string;
  icon: string;
}

export interface ComponentSlaProfile {
  name: string;
  category: 'dns_cdn' | 'load_balancer' | 'api_gateway' | 'compute' | 'database' | 'cache' | 'queue' | 'auth_external' | 'storage';
  availabilityPct: number; // e.g. 99.99
  latencyP50Ms: number;
  latencyP95Ms: number;
  latencyP99Ms: number;
  isAsyncQueue?: boolean;
  // Rationality & Benchmark Provenance
  isThirdParty?: boolean;
  networkScope: 'in_vpc' | 'public_wan' | 'edge_cdn';
  benchmarkSource: string;
  latencyRationale: string;
  // Explicit Indicator Attribution
  indicator: LatencyIndicatorInfo;
}

export interface PathHop {
  nodeId: string;
  label: string;
  category: string;
  availabilityPct: number;
  latencyP50Ms: number;
  latencyP95Ms: number;
  latencyP99Ms: number;
  isBottleneck?: boolean;
  isThirdParty?: boolean;
  networkScope: 'in_vpc' | 'public_wan' | 'edge_cdn';
  benchmarkSource: string;
  latencyRationale: string;
  indicator: LatencyIndicatorInfo;
}

export interface CriticalPathResult {
  pathHops: PathHop[];
  totalP50Ms: number;
  totalP95Ms: number;
  totalP99Ms: number;
  probabilisticP95Ms: number;
  compositeAvailabilityPct: number;
}

export interface SlaCalculationReport {
  overallCompositeAvailability: number; // e.g. 99.85
  allowedDowntimeYear: string;
  allowedDowntimeMonth: string;
  allowedDowntimeDay: string;
  slaTier: 'Three Nines (99.9%)' | 'Four Nines (99.99%)' | 'Two Nines (99%)' | 'Sub-Optimal (<99%)';
  meetsTarget4Nines: boolean;
  criticalPath: CriticalPathResult;
  allComponents: {
    id: string;
    label: string;
    profile: ComponentSlaProfile;
  }[];
  bottleneckNode?: {
    label: string;
    latencyMs: number;
    reason: string;
  };
  recommendations: string[];
  indicatorBreakdown: IndicatorLatencyBreakdown[];
  methodology: {
    p50Explanation: string;
    p95WorstCaseExplanation: string;
    p95ProbabilisticExplanation: string;
    thirdPartyRationale: string;
  };
}

export function getLatencyIndicator(
  scope: 'in_vpc' | 'public_wan' | 'edge_cdn',
  isThirdParty?: boolean,
  category?: string
): LatencyIndicatorInfo {
  if (isThirdParty || scope === 'public_wan') {
    return {
      type: 'external',
      label: 'External (3rd-Party)',
      shortCode: 'EXTERNAL',
      badgeClass: 'bg-purple-100 text-purple-800 border-purple-300',
      icon: '🌐',
      tooltip: 'External third-party SaaS running over public internet WAN routes (outside AWS VPC)',
    };
  }
  if (scope === 'edge_cdn') {
    return {
      type: 'edge_cdn',
      label: 'Edge / CDN',
      shortCode: 'EDGE',
      badgeClass: 'bg-blue-100 text-blue-800 border-blue-300',
      icon: '⚡',
      tooltip: 'Global Anycast Edge CDN Point of Presence terminating TLS close to user',
    };
  }
  if (category === 'compute') {
    return {
      type: 'compute_app',
      label: 'In-VPC Compute',
      shortCode: 'COMPUTE',
      badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-300',
      icon: '⚙️',
      tooltip: 'Private VPC microservice application runtime (ECS / EKS / Lambda)',
    };
  }
  return {
    type: 'aws_infra',
    label: 'AWS Infra',
    shortCode: 'AWS',
    badgeClass: 'bg-amber-100 text-amber-800 border-amber-300',
    icon: '☁️',
    tooltip: 'Managed AWS Cloud Infrastructure (Database, Storage, Cache, Gateway, Queue)',
  };
}

export function inferComponentSlaProfile(label: string, type: string = ''): ComponentSlaProfile {
  const text = (label + ' ' + type).toLowerCase();

  // 1. DNS & CDN
  if (text.includes('route53') || text.includes('dns') || text.includes('cloud dns')) {
    return {
      name: 'Route53 / Anycast DNS',
      category: 'dns_cdn',
      availabilityPct: 100.0,
      latencyP50Ms: 5,
      latencyP95Ms: 12,
      latencyP99Ms: 20,
      isThirdParty: false,
      networkScope: 'edge_cdn',
      benchmarkSource: 'AWS Route53 100% SLA & Anycast Edge Telemetry',
      latencyRationale: 'Geographic Anycast PoP resolution (3-12ms) with local ISP caching',
      indicator: getLatencyIndicator('edge_cdn', false, 'dns_cdn'),
    };
  }
  if (text.includes('cloudfront') || text.includes('cdn') || text.includes('akamai') || text.includes('fastly')) {
    return {
      name: 'Edge CDN (CloudFront / Akamai)',
      category: 'dns_cdn',
      availabilityPct: 99.9,
      latencyP50Ms: 12,
      latencyP95Ms: 35,
      latencyP99Ms: 65,
      isThirdParty: false,
      networkScope: 'edge_cdn',
      benchmarkSource: 'Cloudflare Radar & AWS CloudFront Global Edge Latency Benchmarks',
      latencyRationale: 'Edge TLS 1.3 termination + cached asset delivery or origin TCP keep-alive',
      indicator: getLatencyIndicator('edge_cdn', false, 'dns_cdn'),
    };
  }

  // 2. Load Balancers
  if (text.includes('alb') || text.includes('load balancer') || text.includes('nlb') || text.includes('elb') || text.includes('ingress')) {
    return {
      name: 'Application Load Balancer (ALB)',
      category: 'load_balancer',
      availabilityPct: 99.99,
      latencyP50Ms: 3,
      latencyP95Ms: 8,
      latencyP99Ms: 15,
      isThirdParty: false,
      networkScope: 'in_vpc',
      benchmarkSource: 'AWS ELB Performance Whitepaper & Envoy Proxy Ingress Benchmarks',
      latencyRationale: 'L4/L7 flow multiplexing & target group health-check dispatch within AWS hypervisor fabric',
      indicator: getLatencyIndicator('in_vpc', false, 'load_balancer'),
    };
  }

  // 3. API Gateway
  if (text.includes('api gateway') || text.includes('apigateway') || text.includes('kong') || text.includes('apigee') || text.includes('gateway')) {
    return {
      name: 'API Gateway (Kong / AWS API GW)',
      category: 'api_gateway',
      availabilityPct: 99.95,
      latencyP50Ms: 8,
      latencyP95Ms: 22,
      latencyP99Ms: 45,
      isThirdParty: false,
      networkScope: 'in_vpc',
      benchmarkSource: 'AWS API Gateway Performance SLA & Kong Gateway Benchmarks',
      latencyRationale: 'JWT signature verification, rate-limit token bucket check & upstream route matching',
      indicator: getLatencyIndicator('in_vpc', false, 'api_gateway'),
    };
  }

  // 4. In-Memory Cache
  if (text.includes('redis') || text.includes('memcached') || text.includes('elasticache') || text.includes('cache')) {
    return {
      name: 'In-Memory Cache (Redis / ElastiCache)',
      category: 'cache',
      availabilityPct: 99.99,
      latencyP50Ms: 1.5,
      latencyP95Ms: 3.5,
      latencyP99Ms: 8,
      isThirdParty: false,
      networkScope: 'in_vpc',
      benchmarkSource: 'AWS ElastiCache Redis Sub-Millisecond Benchmark & Redis Enterprise Labs',
      latencyRationale: 'Sub-millisecond single-threaded in-memory RAM hash lookup via VPC TCP (<1.5ms)',
      indicator: getLatencyIndicator('in_vpc', false, 'cache'),
    };
  }

  // 5. Databases
  if (text.includes('dynamodb') || text.includes('firestore') || text.includes('cosmos') || text.includes('nosql')) {
    return {
      name: 'NoSQL Database (DynamoDB / Cosmos)',
      category: 'database',
      availabilityPct: 99.999,
      latencyP50Ms: 5,
      latencyP95Ms: 12,
      latencyP99Ms: 25,
      isThirdParty: false,
      networkScope: 'in_vpc',
      benchmarkSource: 'AWS DynamoDB Single-Digit Millisecond Service SLA',
      latencyRationale: 'SSD partition key direct b-tree seek with single-digit millisecond SLA guarantee',
      indicator: getLatencyIndicator('in_vpc', false, 'database'),
    };
  }
  if (text.includes('aurora') || text.includes('spanner')) {
    return {
      name: 'Aurora Multi-AZ Distributed DB',
      category: 'database',
      availabilityPct: 99.99,
      latencyP50Ms: 8,
      latencyP95Ms: 20,
      latencyP99Ms: 40,
      isThirdParty: false,
      networkScope: 'in_vpc',
      benchmarkSource: 'AWS Aurora Storage Engine Whitepaper (6-way Quorum Replication)',
      latencyRationale: 'Quorum distributed log write across 3 AZs with SSD buffer cache read',
      indicator: getLatencyIndicator('in_vpc', false, 'database'),
    };
  }
  if (text.includes('rds') || text.includes('postgres') || text.includes('mysql') || text.includes('sql') || text.includes('database') || text.includes('db')) {
    return {
      name: 'Relational Database (RDS PostgreSQL / MySQL)',
      category: 'database',
      availabilityPct: 99.95,
      latencyP50Ms: 15,
      latencyP95Ms: 38,
      latencyP99Ms: 75,
      isThirdParty: false,
      networkScope: 'in_vpc',
      benchmarkSource: 'AWS RDS Performance Insights & Sysbench OLTP Standard Benchmarks',
      latencyRationale: 'VPC TCP connection + query parsing + shared buffer pool / EBS gp3 index seek (15-38ms)',
      indicator: getLatencyIndicator('in_vpc', false, 'database'),
    };
  }

  // 6. Object Storage
  if (text.includes('s3') || text.includes('bucket') || text.includes('blob') || text.includes('gcs')) {
    return {
      name: 'Object Storage (Amazon S3)',
      category: 'storage',
      availabilityPct: 99.99,
      latencyP50Ms: 20,
      latencyP95Ms: 50,
      latencyP99Ms: 90,
      isThirdParty: false,
      networkScope: 'in_vpc',
      benchmarkSource: 'Amazon S3 Standard Performance Guidelines & TTFB Telemetry',
      latencyRationale: 'HTTPS REST multipart stream initiation with erasure-coded cross-facility replication',
      indicator: getLatencyIndicator('in_vpc', false, 'storage'),
    };
  }

  // 7. Asynchronous Message Queues
  if (text.includes('sqs') || text.includes('queue') || text.includes('pubsub') || text.includes('sns') || text.includes('eventbridge')) {
    return {
      name: 'Message Queue (SQS / EventBridge)',
      category: 'queue',
      availabilityPct: 99.99,
      latencyP50Ms: 2,
      latencyP95Ms: 5,
      latencyP99Ms: 10,
      isAsyncQueue: true,
      isThirdParty: false,
      networkScope: 'in_vpc',
      benchmarkSource: 'AWS SQS Service Limits & Decoupled Asynchronous SLA',
      latencyRationale: 'Fast non-blocking enqueue acknowledgement; downstream processing is decoupled asynchronously',
      indicator: getLatencyIndicator('in_vpc', false, 'queue'),
    };
  }
  if (text.includes('kafka') || text.includes('msk') || text.includes('kinesis') || text.includes('rabbitmq')) {
    return {
      name: 'Streaming Bus (Kafka / Amazon MSK)',
      category: 'queue',
      availabilityPct: 99.95,
      latencyP50Ms: 6,
      latencyP95Ms: 16,
      latencyP99Ms: 30,
      isAsyncQueue: true,
      isThirdParty: false,
      networkScope: 'in_vpc',
      benchmarkSource: 'Apache Kafka Production Latency Benchmark (Confluent Enterprise)',
      latencyRationale: 'Zero-copy sequential append to partition commit-log with in-sync replica ACK',
      indicator: getLatencyIndicator('in_vpc', false, 'queue'),
    };
  }

  // 8. Compute / Microservices
  if (text.includes('lambda') || text.includes('serverless') || text.includes('cloud function')) {
    return {
      name: 'Serverless Compute (AWS Lambda)',
      category: 'compute',
      availabilityPct: 99.95,
      latencyP50Ms: 35,
      latencyP95Ms: 95,
      latencyP99Ms: 220,
      isThirdParty: false,
      networkScope: 'in_vpc',
      benchmarkSource: 'Datadog State of Serverless Report & AWS Lambda Telemetry Benchmarks',
      latencyRationale: 'Warm Firecracker microVM execution (35ms median). Tail P95 includes concurrency contention & init overhead',
      indicator: getLatencyIndicator('in_vpc', false, 'compute'),
    };
  }
  if (text.includes('ecs') || text.includes('eks') || text.includes('k8s') || text.includes('kubernetes') || text.includes('docker') || text.includes('service') || text.includes('microservice') || text.includes('api')) {
    return {
      name: 'Container Microservice (ECS / EKS)',
      category: 'compute',
      availabilityPct: 99.99,
      latencyP50Ms: 20,
      latencyP95Ms: 45,
      latencyP99Ms: 85,
      isThirdParty: false,
      networkScope: 'in_vpc',
      benchmarkSource: 'CNCF Kubernetes Performance Benchmark & AWS ECS Microservice Telemetry',
      latencyRationale: 'Intra-VPC gRPC/HTTP-2 dispatch + Node/Go/Java enterprise business logic execution (20-45ms)',
      indicator: getLatencyIndicator('in_vpc', false, 'compute'),
    };
  }
  if (text.includes('ec2') || text.includes('vm') || text.includes('compute')) {
    return {
      name: 'Virtual Machine (EC2 Instance)',
      category: 'compute',
      availabilityPct: 99.95,
      latencyP50Ms: 25,
      latencyP95Ms: 55,
      latencyP99Ms: 110,
      isThirdParty: false,
      networkScope: 'in_vpc',
      benchmarkSource: 'AWS EC2 Nitro System Performance Whitepaper',
      latencyRationale: 'Nitro hypervisor hardware acceleration with dedicated network bandwidth allocation',
      indicator: getLatencyIndicator('in_vpc', false, 'compute'),
    };
  }

  // 9. Third-Party SaaS & External Providers
  if (
    text.includes('auth0') ||
    text.includes('cognito') ||
    text.includes('stripe') ||
    text.includes('payment') ||
    text.includes('third party') ||
    text.includes('external') ||
    text.includes('saas') ||
    text.includes('twilio') ||
    text.includes('sendgrid') ||
    text.includes('supplier') ||
    text.includes('vendor') ||
    text.includes('partner') ||
    text.includes('webhook')
  ) {
    return {
      name: 'Third-Party SaaS API (External WAN)',
      category: 'auth_external',
      availabilityPct: 99.9,
      latencyP50Ms: 65,
      latencyP95Ms: 160,
      latencyP99Ms: 340,
      isThirdParty: true,
      networkScope: 'public_wan',
      benchmarkSource: 'Cloudflare Radar Global WAN Telemetry & Stripe/Auth0 Status SLA Benchmarks',
      latencyRationale: 'Public Internet WAN RTT (35-50ms) + TLS 1.3 Handshake (15-25ms) + External SaaS Multi-Tenant Processing (15-85ms)',
      indicator: getLatencyIndicator('public_wan', true, 'auth_external'),
    };
  }

  // Default internal enterprise service
  return {
    name: 'Enterprise Service (Internal)',
    category: 'compute',
    availabilityPct: 99.9,
    latencyP50Ms: 18,
    latencyP95Ms: 40,
    latencyP99Ms: 80,
    isThirdParty: false,
    networkScope: 'in_vpc',
    benchmarkSource: 'Enterprise Internal Microservice Empirical Benchmark',
    latencyRationale: 'Standard VPC intra-service roundtrip + application controller processing',
    indicator: getLatencyIndicator('in_vpc', false, 'compute'),
  };
}

function formatDowntimeDuration(seconds: number): string {
  if (seconds < 60) return `${Math.round(seconds)} seconds`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ${Math.round(seconds % 60)}s`;
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.round((seconds % 3600) / 60);
  if (hours < 24) return `${hours}h ${minutes}m`;
  const days = Math.floor(hours / 24);
  const remHours = hours % 24;
  return `${days}d ${remHours}h`;
}

export function calculateArchitectureSla(topology: ParsedTopology): SlaCalculationReport {
  const { nodes, edges } = topology;

  if (nodes.length === 0) {
    return {
      overallCompositeAvailability: 99.99,
      allowedDowntimeYear: '52m 36s',
      allowedDowntimeMonth: '4m 23s',
      allowedDowntimeDay: '8.6s',
      slaTier: 'Four Nines (99.99%)',
      meetsTarget4Nines: true,
      criticalPath: {
        pathHops: [],
        totalP50Ms: 0,
        totalP95Ms: 0,
        totalP99Ms: 0,
        probabilisticP95Ms: 0,
        compositeAvailabilityPct: 99.99,
      },
      allComponents: [],
      recommendations: ['Add architectural components to calculate end-to-end composite availability and latency.'],
      indicatorBreakdown: [],
      methodology: {
        p50Explanation: 'Sum of median execution durations across active synchronous critical-path components.',
        p95WorstCaseExplanation: 'Conservative serial peak estimate: Assumes simultaneous tail events.',
        p95ProbabilisticExplanation: 'Realistic central-limit estimate derived via root-sum-square variance aggregation.',
        thirdPartyRationale: 'External SaaS APIs traverse public internet WAN routes outside private VPCs.',
      },
    };
  }

  const allComponents = nodes.map((n) => ({
    id: n.id,
    label: n.label || 'Component',
    profile: inferComponentSlaProfile(n.label, n.type),
  }));

  // Build Adjacency Graph
  const adj = new Map<string, string[]>();
  const inDegree = new Map<string, number>();

  nodes.forEach((n) => {
    adj.set(n.id, []);
    inDegree.set(n.id, 0);
  });

  edges.forEach((e) => {
    if (adj.has(e.source) && adj.has(e.target)) {
      adj.get(e.source)!.push(e.target);
      inDegree.set(e.target, (inDegree.get(e.target) || 0) + 1);
    }
  });

  // Find root nodes (inDegree === 0, or user/client, or first node)
  let rootNodes = nodes.filter((n) => (inDegree.get(n.id) || 0) === 0);
  if (rootNodes.length === 0) rootNodes = [nodes[0]];

  // Find Longest Critical Path by Latency (DFS)
  let bestPath: string[] = [];
  let maxLatency = -1;

  function dfs(currId: string, currentPath: string[], currentLatency: number) {
    const nextList = adj.get(currId) || [];
    if (nextList.length === 0 || currentPath.length > 8) {
      if (currentLatency > maxLatency) {
        maxLatency = currentLatency;
        bestPath = [...currentPath];
      }
      return;
    }
    for (const nextId of nextList) {
      if (!currentPath.includes(nextId)) {
        const nextComp = allComponents.find((c) => c.id === nextId);
        const addedLatency = nextComp ? nextComp.profile.latencyP95Ms : 20;
        dfs(nextId, [...currentPath, nextId], currentLatency + addedLatency);
      }
    }
  }

  rootNodes.forEach((root) => {
    const rootComp = allComponents.find((c) => c.id === root.id);
    const initLatency = rootComp ? rootComp.profile.latencyP95Ms : 10;
    dfs(root.id, [root.id], initLatency);
  });

  if (bestPath.length === 0) {
    bestPath = nodes.slice(0, Math.min(nodes.length, 5)).map((n) => n.id);
  }

  // Construct Critical Path Hops
  let totalP50 = 0;
  let totalP95 = 0;
  let totalP99 = 0;
  let pathProductAvailability = 1.0;

  const pathHops: PathHop[] = bestPath.map((nodeId) => {
    const comp = allComponents.find((c) => c.id === nodeId);
    const profile = comp ? comp.profile : inferComponentSlaProfile('Service');
    const label = comp ? comp.label : 'Node';

    totalP50 += profile.latencyP50Ms;
    totalP95 += profile.latencyP95Ms;
    totalP99 += profile.latencyP99Ms;

    pathProductAvailability *= profile.availabilityPct / 100.0;

    return {
      nodeId,
      label,
      category: profile.category,
      availabilityPct: profile.availabilityPct,
      latencyP50Ms: profile.latencyP50Ms,
      latencyP95Ms: profile.latencyP95Ms,
      latencyP99Ms: profile.latencyP99Ms,
      isThirdParty: profile.isThirdParty,
      networkScope: profile.networkScope,
      benchmarkSource: profile.benchmarkSource,
      latencyRationale: profile.latencyRationale,
      indicator: profile.indicator,
    };
  });

  // Calculate Latency Attribution by Indicator (External vs AWS Infra vs Compute vs Edge)
  const indicatorMap: Record<LatencyIndicatorType, { label: string; totalP95Ms: number; hopCount: number; badgeClass: string; icon: string }> = {
    external: { label: 'External (3rd-Party)', totalP95Ms: 0, hopCount: 0, badgeClass: 'bg-purple-100 text-purple-800 border-purple-300', icon: '🌐' },
    aws_infra: { label: 'AWS Infra', totalP95Ms: 0, hopCount: 0, badgeClass: 'bg-amber-100 text-amber-800 border-amber-300', icon: '☁️' },
    compute_app: { label: 'In-VPC Compute', totalP95Ms: 0, hopCount: 0, badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-300', icon: '⚙️' },
    edge_cdn: { label: 'Edge / CDN', totalP95Ms: 0, hopCount: 0, badgeClass: 'bg-blue-100 text-blue-800 border-blue-300', icon: '⚡' },
  };

  pathHops.forEach((h) => {
    const indType = h.indicator?.type || 'aws_infra';
    if (indicatorMap[indType]) {
      indicatorMap[indType].totalP95Ms += h.latencyP95Ms;
      indicatorMap[indType].hopCount += 1;
    }
  });

  const indicatorBreakdown: IndicatorLatencyBreakdown[] = Object.entries(indicatorMap)
    .filter(([_, data]) => data.hopCount > 0)
    .map(([type, data]) => ({
      type: type as LatencyIndicatorType,
      label: data.label,
      totalP95Ms: data.totalP95Ms,
      percentage: totalP95 > 0 ? Math.round((data.totalP95Ms / totalP95) * 100) : 0,
      hopCount: data.hopCount,
      badgeClass: data.badgeClass,
      icon: data.icon,
    }))
    .sort((a, b) => b.totalP95Ms - a.totalP95Ms);

  // Calculate Statistically Grounded Probabilistic P95
  // (Central Limit / Root-Sum-Square variance modeling)
  const sigmaSquares = pathHops.reduce((sum, h) => {
    const sigma = Math.max(1, (h.latencyP95Ms - h.latencyP50Ms) / 1.645);
    return sum + sigma * sigma;
  }, 0);
  const totalSigma = Math.sqrt(sigmaSquares);
  const probabilisticP95Ms = Math.round(totalP50 + 1.645 * totalSigma);

  // Identify Bottleneck
  let highestLatency = -1;
  let bottleneckHop: PathHop | null = null;
  for (const h of pathHops) {
    if (h.latencyP95Ms > highestLatency) {
      highestLatency = h.latencyP95Ms;
      bottleneckHop = h;
    }
  }

  if (bottleneckHop) {
    bottleneckHop.isBottleneck = true;
  }

  // Calculate Overall Composite Availability
  // Series product of distinct component tiers in request path
  const compositeAvailability = Math.max(90.0, Math.min(99.999, pathProductAvailability * 100));

  // Compute allowed downtime
  const unavailRatio = (100 - compositeAvailability) / 100;
  const downtimeSecsYear = unavailRatio * 365.25 * 24 * 3600;
  const downtimeSecsMonth = downtimeSecsYear / 12;
  const downtimeSecsDay = downtimeSecsYear / 365.25;

  let slaTier: SlaCalculationReport['slaTier'] = 'Three Nines (99.9%)';
  if (compositeAvailability >= 99.99) slaTier = 'Four Nines (99.99%)';
  else if (compositeAvailability >= 99.9) slaTier = 'Three Nines (99.9%)';
  else if (compositeAvailability >= 99.0) slaTier = 'Two Nines (99%)';
  else slaTier = 'Sub-Optimal (<99%)';

  // Recommendations
  const recommendations: string[] = [];
  if (bottleneckHop) {
    recommendations.push(
      `Optimize ${bottleneckHop.label} (${highestLatency}ms P95, ${bottleneckHop.networkScope.replace('_', ' ').toUpperCase()}): ${
        bottleneckHop.isThirdParty
          ? 'Decouple via asynchronous webhooks/queues to remove public WAN delay from the critical user path.'
          : 'Add in-memory caching or horizontal replicas to reduce tail latency.'
      }`
    );
  }
  if (compositeAvailability < 99.95) {
    recommendations.push(
      'Composite SLA is below 99.95%: Convert synchronous serial calls to asynchronous message queues (SQS / Kafka) to decouple failure domains.'
    );
  }
  const hasDb = allComponents.some((c) => c.profile.category === 'database');
  const hasCache = allComponents.some((c) => c.profile.category === 'cache');
  if (hasDb && !hasCache) {
    recommendations.push(
      'Add Redis / ElastiCache layer: In-memory caching reduces direct database read load by up to 85% and cuts P95 latency by ~20ms.'
    );
  }
  const hasCdn = allComponents.some((c) => c.profile.category === 'dns_cdn');
  if (!hasCdn && nodes.length > 2) {
    recommendations.push(
      'Introduce Edge CDN (CloudFront): Terminate TLS at the edge to accelerate global user requests and lower origin compute load.'
    );
  }

  return {
    overallCompositeAvailability: parseFloat(compositeAvailability.toFixed(3)),
    allowedDowntimeYear: formatDowntimeDuration(downtimeSecsYear),
    allowedDowntimeMonth: formatDowntimeDuration(downtimeSecsMonth),
    allowedDowntimeDay: formatDowntimeDuration(downtimeSecsDay),
    slaTier,
    meetsTarget4Nines: compositeAvailability >= 99.99,
    criticalPath: {
      pathHops,
      totalP50Ms: totalP50,
      totalP95Ms: totalP95,
      totalP99Ms: totalP99,
      probabilisticP95Ms,
      compositeAvailabilityPct: parseFloat(compositeAvailability.toFixed(3)),
    },
    allComponents,
    bottleneckNode: bottleneckHop
      ? {
          label: bottleneckHop.label,
          latencyMs: highestLatency,
          reason: `Consumes ${Math.round((highestLatency / Math.max(1, totalP95)) * 100)}% of total request path duration (${bottleneckHop.benchmarkSource})`,
        }
      : undefined,
    recommendations,
    indicatorBreakdown,
    methodology: {
      p50Explanation: `Sum of median service runtimes across synchronous path (${totalP50}ms).`,
      p95WorstCaseExplanation: `Conservative serial worst-case (${totalP95}ms): Assumes every hop suffers its 95th-percentile tail delay simultaneously.`,
      p95ProbabilisticExplanation: `Realistic statistical P95 (~${probabilisticP95Ms}ms): Uses Central Limit root-sum-square variance across independent latency distributions.`,
      thirdPartyRationale:
        'Third-party external nodes (Auth0, Stripe, external SaaS) execute across the public WAN internet, incurring WAN DNS, TLS negotiation, and external vendor processing.',
    },
  };
}
