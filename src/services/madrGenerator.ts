import { extractTopologyFromXml } from './architectureAuditor';
import { calculateDeterministicCost } from './costEstimator';
import { calculateArchitectureSla } from './slaLatencyCalculator';
import { generateCanvasHeatmap } from './canvasHeatmap';

export interface MadrOption {
  name: string;
  chosen: boolean;
  pros: string[];
  cons: string[];
}

export interface MadrRecord {
  id: string;
  title: string;
  status: 'Accepted' | 'Proposed';
  date: string;
  context: string;
  decisionDrivers: string[];
  options: MadrOption[];
  outcome: string;
  positiveConsequences: string[];
  negativeConsequences: string[];
}

export interface MadrReport {
  systemTitle: string;
  generatedAt: string;
  metrics: {
    componentCount: number;
    monthlyCostUsd: number;
    compositeSlaPct: number;
    criticalP95Ms: number;
    securityWarnings: number;
  };
  records: MadrRecord[];
  markdown: string;
}

export function generateMadrDocument(xml: string): MadrReport {
  const topology = extractTopologyFromXml(xml);
  const cost = calculateDeterministicCost(topology, 'aws', 'eu-west-1', 'prod', 'on_demand', true);
  const sla = calculateArchitectureSla(topology);
  const sec = generateCanvasHeatmap(xml, 'security');

  const today = new Date().toISOString().slice(0, 10);
  const components = topology.nodes.filter((n) => !n.isContainer && n.type !== 'container');
  const labels = components.map((n) => n.label.toLowerCase());
  const hasKeyword = (re: RegExp) => labels.some((l) => re.test(l));

  const securityWarnings = sec.scores.filter((s) => s.tier !== 'low').length;
  const monthlyCostUsd = Math.round(cost.monthlyTotal);
  const criticalP95Ms = sla.criticalPath.totalP95Ms;
  const compositeSlaPct = sla.overallCompositeAvailability;

  const records: MadrRecord[] = [];
  let seq = 1;
  const nextId = () => `ADR-${String(seq++).padStart(3, '0')}`;

  // 1. Storage Engine ADR (DynamoDB / Aurora / RDS / Redis)
  if (hasKeyword(/dynamo|aurora|postgres|mysql|rds|mongo|redis|cache/)) {
    const usesDynamo = hasKeyword(/dynamo/);
    const usesRelational = hasKeyword(/aurora|postgres|mysql|rds/);
    const usesCache = hasKeyword(/redis|elasticache|cache/);

    records.push({
      id: nextId(),
      title: usesDynamo
        ? 'Single-Table NoSQL Persistence with Amazon DynamoDB'
        : usesRelational
          ? 'Managed Relational Persistence with Aurora / RDS'
          : 'In-Memory Caching Tier for Read Offload',
      status: 'Accepted',
      date: today,
      context: `The architecture includes ${components.length} active components with an end-to-end P95 target of ${criticalP95Ms}ms and a composite SLA of ${compositeSlaPct}%.`,
      decisionDrivers: [
        `Maintain sub-20ms datastore tail latency within ${criticalP95Ms}ms P95 budget`,
        `Keep total AWS monthly run-rate predictable (~$${monthlyCostUsd}/mo current estimate)`,
        'Support horizontal scaling during live traffic spikes without manual sharding',
      ],
      options: [
        {
          name: 'Amazon DynamoDB (Single-Table + VPC Gateway Endpoint)',
          chosen: usesDynamo,
          pros: ['Predictable single-digit ms P95 at any scale', 'Zero VPC NAT egress cost via Gateway Endpoint'],
          cons: ['Requires upfront access-pattern modeling (PK/SK/GSI)', 'No ad-hoc SQL joins'],
        },
        {
          name: 'Amazon Aurora PostgreSQL (Multi-AZ)',
          chosen: !usesDynamo && usesRelational,
          pros: ['Full ACID transactions and relational joins', 'Familiar SQL tooling & BI compatibility'],
          cons: ['Connection pooling required under serverless/burst load', 'Higher baseline Multi-AZ cost'],
        },
        {
          name: 'ElastiCache Redis Cache-Aside',
          chosen: !usesDynamo && !usesRelational && usesCache,
          pros: ['Sub-millisecond read latency', 'Shields primary datastore from hot-key spikes'],
          cons: ['Requires cache invalidation strategy and TTL discipline'],
        },
      ],
      outcome: usesDynamo
        ? 'Adopt Amazon DynamoDB with VPC Gateway Endpoint for deterministic low-latency key-value and GSI queries.'
        : usesRelational
          ? 'Adopt Multi-AZ Aurora PostgreSQL with connection pooling and KMS encryption at rest.'
          : 'Adopt in-memory Redis cache-aside in front of persistent storage.',
      positiveConsequences: [
        `Supports ${compositeSlaPct}% composite availability target.`,
        'Eliminates self-managed database patching and failover orchestration.',
      ],
      negativeConsequences: [
        `Contributes to ~$${monthlyCostUsd}/mo total infrastructure spend.`,
        usesDynamo
          ? 'Schema changes require careful GSI planning and migration backfills.'
          : 'Requires Multi-AZ failover testing and connection pool tuning.',
      ],
    });
  }

  // 2. Async Messaging / Event-Driven ADR (Kafka / MSK / SQS / SNS / EventBridge)
  if (hasKeyword(/kafka|msk|sqs|sns|eventbridge|queue|topic|stream/)) {
    const usesKafka = hasKeyword(/kafka|msk/);
    records.push({
      id: nextId(),
      title: usesKafka
        ? 'Event-Driven Decoupling via Apache Kafka / Amazon MSK'
        : 'Asynchronous Queue Buffering via Managed AWS Messaging (SQS/SNS)',
      status: 'Accepted',
      date: today,
      context: `Synchronous service-to-service chains risk cascading failures during downstream slowdowns or partner API outages.`,
      decisionDrivers: [
        'Isolate blast radius between producers and downstream consumers',
        'Buffer burst event traffic without dropping mutations',
        `Preserve ${criticalP95Ms}ms synchronous P95 latency on user-facing paths`,
      ],
      options: [
        {
          name: 'Apache Kafka / Amazon MSK',
          chosen: usesKafka,
          pros: ['High-throughput ordered event log with replayability', 'Supports multiple independent consumer groups'],
          cons: ['Higher operational & broker cost than serverless queues', 'Requires partition key and DLQ strategy'],
        },
        {
          name: 'Amazon SQS + SNS + DLQ',
          chosen: !usesKafka,
          pros: ['Zero broker management and pay-per-request pricing', 'Built-in Dead Letter Queue (DLQ) redrive'],
          cons: ['No long-term log replay without S3/EventBridge archive'],
        },
      ],
      outcome: usesKafka
        ? 'Use Amazon MSK (Kafka) for high-throughput event streaming with dedicated consumer groups and DLQ handling.'
        : 'Use managed SQS/SNS queues with Dead Letter Queues for resilient asynchronous decoupling.',
      positiveConsequences: [
        'Prevents upstream thread exhaustion when downstream dependencies degrade.',
        'Enables independent scaling and deployment of event consumers.',
      ],
      negativeConsequences: [
        'Introduces eventual consistency; consumers must be idempotent.',
        'Requires consumer-lag and DLQ depth alerting.',
      ],
    });
  }

  // 3. Edge Security & Trust Boundary ADR (WAF / API Gateway / Auth)
  if (hasKeyword(/gateway|alb|cloudfront|waf|auth|oidc|oauth|cognito/) || securityWarnings > 0) {
    const hasWaf = hasKeyword(/waf/);
    records.push({
      id: nextId(),
      title: 'Zero-Trust Edge Ingress, TLS 1.3 Termination & Token AuthN/AuthZ',
      status: hasWaf && securityWarnings === 0 ? 'Accepted' : 'Proposed',
      date: today,
      context: `Security posture scan detected ${securityWarnings} review item(s) across ${components.length} components.`,
      decisionDrivers: [
        'Protect origin microservices from L7 DDoS, SQLi, and credential stuffing',
        'Enforce OAuth 2.1 / OIDC JWT verification before business logic execution',
        'Keep internal compute and datastores in isolated private subnets',
      ],
      options: [
        {
          name: 'CloudFront + AWS WAFv2 + API Gateway / ALB (TLS 1.3)',
          chosen: true,
          pros: ['Blocks malicious L7 traffic at the edge before compute scaling', 'Centralizes rate limiting and JWT validation'],
          cons: ['Adds ~5–15ms edge hop and WAF rule tuning overhead'],
        },
        {
          name: 'Direct Service Exposure with In-App Auth Only',
          chosen: false,
          pros: ['Fewer edge hops'],
          cons: ['Exposes application compute directly to volumetric L7 attacks'],
        },
      ],
      outcome: 'Enforce edge WAFv2 + TLS 1.3 termination at API Gateway/ALB, with RS256 JWT validation and private-subnet isolation.',
      positiveConsequences: [
        'Reduces attack surface and enforces uniform authentication policies.',
      ],
      negativeConsequences: [
        securityWarnings > 0
          ? `${securityWarnings} component(s) currently require explicit WAF/KMS/mTLS annotations.`
          : 'Requires automated WAF rule testing to avoid false positives.',
      ],
    });
  }

  // Fallback ADR if diagram is minimal
  if (records.length === 0) {
    records.push({
      id: nextId(),
      title: 'Modular Service Boundary & Observability Baseline',
      status: 'Proposed',
      date: today,
      context: `Initial architecture canvas with ${components.length} component(s), estimated at ~$${monthlyCostUsd}/mo and ${compositeSlaPct}% composite SLA.`,
      decisionDrivers: [
        'Establish clear service ownership and failure isolation',
        'Maintain predictable FinOps spend and sub-100ms P95 latency',
      ],
      options: [
        {
          name: 'Managed Cloud-Native Services (ECS/Lambda + Managed Data)',
          chosen: true,
          pros: ['Fast delivery and low operational toil', 'Native IAM & CloudWatch integration'],
          cons: ['Requires explicit VPC/subnet and FinOps tagging discipline'],
        },
      ],
      outcome: 'Standardize on managed cloud-native compute and persistence with OpenTelemetry tracing.',
      positiveConsequences: ['Accelerates time-to-production with built-in resilience.'],
      negativeConsequences: ['Requires periodic FinOps & Well-Architected reviews.'],
    });
  }

  const systemTitle = topology.nodes[0]?.label ? `${topology.nodes[0].label} Architecture` : 'System Architecture';

  const markdownLines: string[] = [
    `# Architecture Decision Records (MADR 3.0) — ${systemTitle}`,
    ``,
    `> **Generated**: ${today} | **Components**: ${components.length} | **Est. Spend**: ~$${monthlyCostUsd}/mo | **Composite SLA**: ${compositeSlaPct}% | **Critical P95**: ${criticalP95Ms}ms`,
    ``,
  ];

  records.forEach((rec) => {
    markdownLines.push(`## ${rec.id}: ${rec.title}`);
    markdownLines.push(`* **Status**: ${rec.status}`);
    markdownLines.push(`* **Date**: ${rec.date}`);
    markdownLines.push(``);
    markdownLines.push(`### Context and Problem Statement`);
    markdownLines.push(rec.context);
    markdownLines.push(``);
    markdownLines.push(`### Decision Drivers`);
    rec.decisionDrivers.forEach((d) => markdownLines.push(`* ${d}`));
    markdownLines.push(``);
    markdownLines.push(`### Considered Options`);
    rec.options.forEach((opt) => {
      markdownLines.push(`* **${opt.name}** ${opt.chosen ? '*(Chosen)*' : ''}`);
      opt.pros.forEach((p) => markdownLines.push(`  * Good, because ${p}`));
      opt.cons.forEach((c) => markdownLines.push(`  * Bad, because ${c}`));
    });
    markdownLines.push(``);
    markdownLines.push(`### Decision Outcome`);
    markdownLines.push(rec.outcome);
    markdownLines.push(``);
    markdownLines.push(`#### Consequences`);
    rec.positiveConsequences.forEach((p) => markdownLines.push(`* **Positive**: ${p}`));
    rec.negativeConsequences.forEach((n) => markdownLines.push(`* **Negative / Risk**: ${n}`));
    markdownLines.push(``);
    markdownLines.push(`---`);
    markdownLines.push(``);
  });

  return {
    systemTitle,
    generatedAt: today,
    metrics: {
      componentCount: components.length,
      monthlyCostUsd,
      compositeSlaPct,
      criticalP95Ms,
      securityWarnings,
    },
    records,
    markdown: markdownLines.join('\n'),
  };
}
