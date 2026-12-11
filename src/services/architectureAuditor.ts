import { parseDrawioXmlToDiagram } from './diagramXmlParser';
import { deduplicateXmlAttributes } from './xmlSanitizer';

export interface PillarScores {
  security: number;
  reliability: number;
  solidPrinciples: number;
  performance: number;
  operations: number;
}

export interface SecurityFinding {
  id: string;
  ruleId: string;
  severity: 'critical' | 'warning' | 'info' | 'good';
  category:
    | 'Security & Zero-Trust'
    | 'SOLID Principles'
    | 'Reliability (SPOF)'
    | 'Well-Architected'
    | 'Performance & Scale';
  pillar: 'Security' | 'Reliability' | 'SOLID' | 'Performance' | 'Operations';
  title: string;
  description: string;
  recommendation: string;
  affectedComponents: string[];
  nominalGap?: string;
}

export interface ArchitectureAuditResult {
  overallScore: number; // 0 to 100
  nominalStatus:
    | 'Nominal Enterprise Standard'
    | 'Sub-Nominal (Moderate Gaps)'
    | 'Critical Architectural Deficiencies';
  summary: string;
  pillarScores: PillarScores;
  findings: SecurityFinding[];
}

export interface ParsedTopologyNode {
  id: string;
  label: string;
  type: string;
  isContainer?: boolean;
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  rawStyle?: string;
}

export interface ParsedTopologyEdge {
  source: string;
  target: string;
  label: string;
}

export interface ParsedTopology {
  nodes: ParsedTopologyNode[];
  edges: ParsedTopologyEdge[];
}

export function extractTopologyFromXml(xml: string): ParsedTopology {
  const parsed = parseDrawioXmlToDiagram(xml);
  return {
    nodes: parsed.nodes.map((n) => {
      const isContainer =
        n.shape === 'container' ||
        (n.width >= 450 &&
          n.height >= 260 &&
          !/\b(kafka|queue|database|db|rds|dynamo|service|api|cache|redis|topic|bus)\b/i.test(
            n.label
          )) ||
        /\b(vpc|subnet|dmz|availability zone|network boundary|security boundary|virtual container)\b/i.test(
          n.label
        );
      return {
        id: n.id,
        label: n.label,
        type: isContainer ? 'container' : classifyNodeType(n.label),
        isContainer,
        x: n.x,
        y: n.y,
        width: n.width,
        height: n.height,
        rawStyle: n.rawStyle,
      };
    }),
    edges: parsed.edges.map((e) => ({
      source: e.source,
      target: e.target,
      label: e.label || '',
    })),
  };
}

function classifyNodeType(label: string): string {
  const l = label.toLowerCase();
  if (
    l.includes('waf') ||
    l.includes('cloudflare') ||
    l.includes('shield') ||
    l.includes('firewall')
  )
    return 'perimeter';
  if (
    l.includes('gateway') ||
    l.includes('alb') ||
    l.includes('nlb') ||
    l.includes('load balancer') ||
    l.includes('kong') ||
    l.includes('apigee') ||
    l.includes('cloudfront') ||
    l.includes('cdn')
  )
    return 'gateway';
  if (
    l.includes('client') ||
    l.includes('user') ||
    l.includes('browser') ||
    l.includes('mobile') ||
    l.includes('web app') ||
    l.includes('frontend') ||
    l.includes('smart tv') ||
    l.includes('ios') ||
    l.includes('android')
  )
    return 'client';
  if (
    l.includes('snowflake') ||
    l.includes('redshift') ||
    l.includes('bigquery') ||
    l.includes('clickhouse') ||
    l.includes('databricks') ||
    l.includes('data warehouse') ||
    l.includes('data lake')
  )
    return 'warehouse';
  if (
    l.includes('db') ||
    l.includes('database') ||
    l.includes('postgres') ||
    l.includes('mysql') ||
    l.includes('mongo') ||
    l.includes('rds') ||
    l.includes('aurora') ||
    l.includes('dynamo') ||
    l.includes('spanner') ||
    l.includes('cosmos') ||
    l.includes('replica') ||
    l.includes('standby')
  )
    return 'database';
  if (
    l.includes('dlq') ||
    l.includes('dead letter') ||
    l.includes('dead-letter') ||
    l.includes('poison')
  )
    return 'dlq';
  if (
    l.includes('queue') ||
    l.includes('kafka') ||
    l.includes('sqs') ||
    l.includes('sns') ||
    l.includes('rabbit') ||
    l.includes('eventbridge') ||
    l.includes('pubsub') ||
    l.includes('kinesis')
  )
    return 'queue';
  if (
    l.includes('cache') ||
    l.includes('redis') ||
    l.includes('memcached') ||
    l.includes('elasticache') ||
    l.includes('dax')
  )
    return 'cache';
  if (
    l.includes('proxy') ||
    l.includes('pgbouncer') ||
    l.includes('connection pool') ||
    l.includes('rds proxy')
  )
    return 'connection_pool';
  if (
    l.includes('circuit breaker') ||
    l.includes('breaker') ||
    l.includes('resilience') ||
    l.includes('mesh') ||
    l.includes('istio') ||
    l.includes('envoy')
  )
    return 'circuit_breaker';
  if (
    l.includes('privatelink') ||
    l.includes('vpc endpoint') ||
    l.includes('private link') ||
    l.includes('private subnet') ||
    l.includes('vpc') ||
    l.includes('transit gateway')
  )
    return 'vpc_endpoint';
  if (
    l.includes('s3') ||
    l.includes('bucket') ||
    l.includes('blob') ||
    l.includes('gcs') ||
    l.includes('object storage')
  )
    return 'object_storage';
  if (
    l.includes('auth') ||
    l.includes('cognito') ||
    l.includes('keycloak') ||
    l.includes('iam') ||
    l.includes('okta') ||
    l.includes('oidc') ||
    l.includes('oauth')
  )
    return 'auth';
  if (
    l.includes('monitor') ||
    l.includes('cloudwatch') ||
    l.includes('grafana') ||
    l.includes('datadog') ||
    l.includes('prometheus') ||
    l.includes('opentelemetry') ||
    l.includes('otel') ||
    l.includes('splunk') ||
    l.includes('new relic') ||
    l.includes('sentry')
  )
    return 'telemetry';
  return 'service';
}

function isMultiAzOrManagedHaDb(label: string, rawStyle?: string): boolean {
  const l = label.toLowerCase();
  const s = (rawStyle || '').toLowerCase();
  return (
    l.includes('multi-az') ||
    l.includes('multi az') ||
    l.includes('multiaz') ||
    l.includes('cluster') ||
    l.includes('replica') ||
    l.includes('standby') ||
    l.includes('failover') ||
    l.includes('aurora') ||
    l.includes('dynamo') ||
    l.includes('spanner') ||
    l.includes('cosmos') ||
    l.includes('firestore') ||
    l.includes('global') ||
    /\bha\b/.test(l) ||
    s.includes('multi_az') ||
    s.includes('multiaz') ||
    s.includes('cluster') ||
    s.includes('aurora') ||
    s.includes('dynamo') ||
    s.includes('database_cluster')
  );
}

function isRdbmsDatabase(label: string): boolean {
  const l = label.toLowerCase();
  return (
    l.includes('postgres') ||
    l.includes('mysql') ||
    l.includes('rds') ||
    l.includes('aurora') ||
    l.includes('mariadb') ||
    l.includes('oracle') ||
    l.includes('sql server') ||
    l.includes('mssql')
  );
}

function hasVpcOrNetworkBoundary(nodes: ParsedTopologyNode[]): boolean {
  return nodes.some((n) => {
    const l = n.label.toLowerCase();
    return (
      n.type === 'vpc_endpoint' ||
      /\b(vpc|private\s*subnet|isolated\s*subnet|security\s*group|network\s*boundary|dmz|privatelink|private\s*link|transit\s*gateway)\b/i.test(
        l
      )
    );
  });
}

/**
 * Deterministic, 100% Rule-Based Architecture Security, Reliability, Performance,
 * SOLID & Operational Excellence Audit Engine.
 *
 * Guarantees:
 * - Identical diagram XML ALWAYS produces the exact same score and findings.
 * - After Auto-Fix remediation, re-running always produces a strictly consistent, higher score.
 */
export async function auditArchitectureDiagram(
  xml: string,
  _apiKey?: string
): Promise<ArchitectureAuditResult> {
  const topology = extractTopologyFromXml(xml);
  return runDeterministicLocalAudit(topology);
}

export function runDeterministicLocalAudit(
  topology: ParsedTopology
): ArchitectureAuditResult {
  if (topology.nodes.length === 0) {
    return {
      overallScore: 100,
      nominalStatus: 'Nominal Enterprise Standard',
      summary:
        'Canvas is empty. Add architecture components and connections to run a rule-based Security, Reliability & SOLID audit.',
      pillarScores: {
        security: 100,
        reliability: 100,
        solidPrinciples: 100,
        performance: 100,
        operations: 100,
      },
      findings: [],
    };
  }

  const findings: SecurityFinding[] = [];

  // Track per-pillar deductions for exact, deterministic pillarScores
  const deductions = {
    security: 0,
    reliability: 0,
    solidPrinciples: 0,
    performance: 0,
    operations: 0,
  };

  const nodeById = new Map(topology.nodes.map((n) => [n.id, n]));
  const nodeTypes = new Set(topology.nodes.map((n) => n.type));

  const clientNodes = topology.nodes.filter((n) => n.type === 'client');
  const serviceNodes = topology.nodes.filter((n) => n.type === 'service');
  const dbNodes = topology.nodes.filter((n) => n.type === 'database');
  const warehouseNodes = topology.nodes.filter((n) => n.type === 'warehouse');
  const storageNodes = topology.nodes.filter((n) => n.type === 'object_storage');

  const hasClientIngress = clientNodes.length > 0;
  const hasWaf = nodeTypes.has('perimeter');
  const hasGateway = nodeTypes.has('gateway');
  const hasQueue = nodeTypes.has('queue');
  const hasDlq = nodeTypes.has('dlq');
  const hasCache = nodeTypes.has('cache');
  const hasDb = dbNodes.length > 0;
  const hasAuth = nodeTypes.has('auth');
  const hasVpcIsolation = hasVpcOrNetworkBoundary(topology.nodes);
  const hasCircuitBreaker = nodeTypes.has('circuit_breaker');
  const hasConnectionPool = nodeTypes.has('connection_pool');
  const hasTelemetry = nodeTypes.has('telemetry');

  // ── RULE 1: [SEC-DB-01] Direct Client-to-Database Exposure ──────────────────
  const directDbEdges = topology.edges.filter((e) => {
    const src = nodeById.get(e.source);
    const tgt = nodeById.get(e.target);
    return (
      src?.type === 'client' &&
      (tgt?.type === 'database' || tgt?.type === 'warehouse' || tgt?.type === 'object_storage')
    );
  });
  if (directDbEdges.length > 0) {
    deductions.security += 25;
    const affected = Array.from(
      new Set(
        directDbEdges.flatMap((e) => [
          nodeById.get(e.source)?.label || e.source,
          nodeById.get(e.target)?.label || e.target,
        ])
      )
    );
    findings.push({
      id: 'f_sec_direct_db',
      ruleId: 'SEC-DB-01',
      severity: 'critical',
      category: 'Security & Zero-Trust',
      pillar: 'Security',
      title: 'Direct Client-to-Data Store Exposure',
      description: `Client component connects directly to a backend data store (${affected.join(' ➔ ')}) without an intermediate API Gateway or Service tier.`,
      recommendation:
        'Route all client requests through an API Gateway and authenticated backend microservice; isolate databases in private subnets.',
      affectedComponents: affected,
      nominalGap:
        'Zero-Trust architecture prohibits direct client-to-database network paths.',
    });
  }

  // ── RULE 2: [SEC-WAF-01] Public Perimeter Defense (ONLY when public/client ingress exists!) ──
  // Internal backend/data pipelines (e.g. Snowflake -> S3) do NOT need a WAF!
  if (hasClientIngress && !hasWaf) {
    deductions.security += hasGateway ? 10 : 18;
    findings.push({
      id: 'f_sec_waf',
      ruleId: 'SEC-WAF-01',
      severity: hasGateway ? 'warning' : 'critical',
      category: 'Security & Zero-Trust',
      pillar: 'Security',
      title: 'Missing Perimeter WAF on Public Ingress',
      description:
        'Public client traffic enters the architecture without a Web Application Firewall (AWS WAF / Cloudflare) for Layer 7 OWASP filtering and DDoS rate-limiting.',
      recommendation:
        'Place AWS WAF v2 or Cloudflare in front of your public ingress / API Gateway with OWASP Core Rules and rate limiting.',
      affectedComponents: clientNodes.map((n) => n.label),
      nominalGap:
        'Nominal public-facing architectures enforce Layer 7 perimeter inspection and DDoS mitigation.',
    });
  }

  // ── RULE 3: [SEC-IAM-01] Zero-Trust Identity & Access Management ───────────
  // Trigger when there is client ingress or multiple services, and no Auth/IdP or Gateway
  if ((hasClientIngress || serviceNodes.length >= 2) && !hasAuth && !hasGateway) {
    deductions.security += 12;
    findings.push({
      id: 'f_sec_iam',
      ruleId: 'SEC-IAM-01',
      severity: 'warning',
      category: 'Security & Zero-Trust',
      pillar: 'Security',
      title: 'Missing Identity & Access Management (IAM / IdP)',
      description:
        'The architecture does not depict an Identity Provider (OAuth2, OIDC, Cognito, Auth0, Okta) or API Gateway for token validation.',
      recommendation:
        'Incorporate an Identity Provider (e.g., AWS Cognito, Auth0, Okta, or IAM) to enforce Zero-Trust JWT/OIDC verification.',
      affectedComponents: (clientNodes.length > 0 ? clientNodes : serviceNodes)
        .slice(0, 4)
        .map((n) => n.label),
      nominalGap:
        'Zero-Trust requires centralized authentication and cryptographically signed token validation.',
    });
  }

  // ── RULE 4: [SEC-NET-01] VPC / Private Network Isolation ───────────────────
  // Recognizes VPC containers, Private Subnets, Security Groups, and PrivateLink!
  if (!hasVpcIsolation && (hasDb || warehouseNodes.length > 0 || storageNodes.length > 0)) {
    deductions.security += 10;
    findings.push({
      id: 'f_sec_net',
      ruleId: 'SEC-NET-01',
      severity: 'warning',
      category: 'Security & Zero-Trust',
      pillar: 'Security',
      title: 'Missing VPC / Private Subnet Isolation',
      description:
        'Data stores or backend services are not enclosed in a VPC / Private Subnet boundary or connected via PrivateLink / VPC Endpoints.',
      recommendation:
        'Enclose backend compute and data tiers inside a VPC / Private Subnet boundary or route storage/warehouse traffic over AWS PrivateLink.',
      affectedComponents: [...dbNodes, ...warehouseNodes, ...storageNodes]
        .slice(0, 4)
        .map((n) => n.label),
      nominalGap:
        'Cloud network best practices require private subnets for databases and internal traffic over PrivateLink.',
    });
  }

  // ── RULE 5: [SEC-ENC-01] Unencrypted / Plaintext Edge Protocols ────────────
  const insecureEdges = topology.edges.filter((e) =>
    /\b(http:\/\/|ftp\b|telnet\b|plaintext|unencrypted)\b/i.test(e.label || '')
  );
  if (insecureEdges.length > 0) {
    deductions.security += 12;
    findings.push({
      id: 'f_sec_tls',
      ruleId: 'SEC-ENC-01',
      severity: 'critical',
      category: 'Security & Zero-Trust',
      pillar: 'Security',
      title: 'Plaintext / Unencrypted Protocol Detected',
      description: `Detected unencrypted transport label (${insecureEdges.map((e) => `"${e.label}"`).join(', ')}) on network connections.`,
      recommendation:
        'Enforce TLS 1.3 (HTTPS) or mutual TLS (mTLS) across all external and internal service-to-service links.',
      affectedComponents: insecureEdges.map(
        (e) =>
          `${nodeById.get(e.source)?.label || e.source} ➔ ${nodeById.get(e.target)?.label || e.target}`
      ),
      nominalGap: 'Zero-Trust mandates encryption in transit (TLS 1.2+/mTLS) everywhere.',
    });
  }

  // ── RULE 6: [REL-SPOF-01] Single Point of Failure on OLTP Databases ────────
  // Recognizes Multi-AZ, Cluster, Replica, Standby, Aurora, DynamoDB, or 2+ DB nodes!
  const singleAzDbs = dbNodes.filter((n) => !isMultiAzOrManagedHaDb(n.label, n.rawStyle));
  if (hasDb && dbNodes.length === 1 && singleAzDbs.length === 1) {
    deductions.reliability += 14;
    findings.push({
      id: 'f_rel_spof',
      ruleId: 'REL-SPOF-01',
      severity: 'warning',
      category: 'Reliability (SPOF)',
      pillar: 'Reliability',
      title: 'Potential Single Point of Failure (Single-AZ Database)',
      description: `Database "${singleAzDbs[0].label}" does not indicate Multi-AZ standby, cluster replication, or automated failover.`,
      recommendation:
        'Use a Multi-AZ DB Cluster / Read Replica / Standby (or label your DB as Multi-AZ) to eliminate single-zone outage risk.',
      affectedComponents: [singleAzDbs[0].label],
      nominalGap:
        'Well-Architected Reliability requires Multi-AZ fault tolerance with automated failover.',
    });
  }

  // ── RULE 7: [REL-DLQ-01] Dead-Letter Queue on Async Message Brokers ────────
  if (hasQueue && !hasDlq) {
    deductions.reliability += 10;
    findings.push({
      id: 'f_rel_dlq',
      ruleId: 'REL-DLQ-01',
      severity: 'warning',
      category: 'Reliability (SPOF)',
      pillar: 'Reliability',
      title: 'Missing Dead-Letter Queue (DLQ) on Async Broker',
      description:
        'Asynchronous queues/streams exist without a Dead-Letter Queue (DLQ) for poison-message isolation and retry triage.',
      recommendation:
        'Configure a DLQ with a redrive policy (e.g., maxReceiveCount=3) and alerting on DLQ depth.',
      affectedComponents: topology.nodes
        .filter((n) => n.type === 'queue')
        .map((n) => n.label),
      nominalGap:
        'Event-driven architectures require DLQs to prevent poison pills from crashing consumers.',
    });
  }

  // ── RULE 8: [REL-CB-01] Circuit Breakers on Multi-Service Chains ───────────
  if (!hasCircuitBreaker && serviceNodes.length >= 4) {
    deductions.reliability += 10;
    findings.push({
      id: 'f_rel_cb',
      ruleId: 'REL-CB-01',
      severity: 'warning',
      category: 'Reliability (SPOF)',
      pillar: 'Reliability',
      title: 'Missing Circuit Breaker & Cascading Failure Protection',
      description:
        'Multiple chained microservices lack circuit breaker / service-mesh fault isolation, risking cascading timeouts under partial degradation.',
      recommendation:
        'Add Circuit Breakers (Resilience4j, Envoy, or Istio) with explicit timeouts and graceful fallback responses.',
      affectedComponents: serviceNodes.slice(0, 4).map((n) => n.label),
      nominalGap:
        'Well-Architected Reliability requires bulkheads and fast-failing circuit breakers.',
    });
  }

  // ── RULE 9: [PERF-POOL-01] RDBMS Connection Pooling ────────────────────────
  const rdbmsNodes = dbNodes.filter((n) => isRdbmsDatabase(n.label));
  if (rdbmsNodes.length > 0 && !hasConnectionPool && serviceNodes.length >= 3) {
    deductions.performance += 10;
    findings.push({
      id: 'f_perf_pool',
      ruleId: 'PERF-POOL-01',
      severity: 'warning',
      category: 'Performance & Scale',
      pillar: 'Performance',
      title: 'Missing Database Connection Pooling (RDS Proxy / PgBouncer)',
      description:
        'Multiple autoscaling microservices connect directly to a relational database, risking connection exhaustion during traffic bursts.',
      recommendation:
        'Place AWS RDS Proxy or PgBouncer in front of relational databases to multiplex connections.',
      affectedComponents: rdbmsNodes.map((n) => n.label),
      nominalGap:
        'Managed connection pooling prevents ephemeral container scale-outs from exhausting DB sockets.',
    });
  }

  // ── RULE 10: [PERF-CACHE-01] In-Memory Caching for OLTP Databases ──────────
  // Only applies to client-facing OLTP read workloads (NOT internal async batch/event pipelines)
  if (hasDb && hasClientIngress && serviceNodes.length >= 2 && !hasCache) {
    deductions.performance += 12;
    findings.push({
      id: 'f_perf_cache',
      ruleId: 'PERF-CACHE-01',
      severity: 'warning',
      category: 'Performance & Scale',
      pillar: 'Performance',
      title: 'Unbuffered Database Read Pathway',
      description:
        'Application services query the transactional database directly without an in-memory cache layer (Redis / Memcached).',
      recommendation:
        'Introduce ElastiCache Redis or Memcached with a Cache-Aside pattern to offload hot reads and protect database CPU.',
      affectedComponents: dbNodes.map((n) => n.label),
      nominalGap:
        'High-throughput OLTP systems offload repetitive reads to sub-millisecond in-memory caches.',
    });
  }

  // ── RULE 11: [SOLID-DIP-01] Async Decoupling on Complex Service Graphs ─────
  if (!hasQueue && serviceNodes.length >= 4) {
    deductions.solidPrinciples += 14;
    findings.push({
      id: 'f_solid_dip',
      ruleId: 'SOLID-DIP-01',
      severity: 'warning',
      category: 'SOLID Principles',
      pillar: 'SOLID',
      title: 'Synchronous Temporal Coupling (DIP Violation)',
      description:
        '4+ microservices communicate purely synchronously point-to-point without an asynchronous event bus or queue.',
      recommendation:
        'Introduce an asynchronous message broker (SQS, Kafka, EventBridge) to decouple publishers from downstream consumers.',
      affectedComponents: serviceNodes.slice(0, 4).map((n) => n.label),
      nominalGap:
        'SOLID Dependency Inversion relies on event abstractions rather than tight synchronous coupling.',
    });
  }

  // ── RULE 12: [OPS-OBS-01] Centralized Observability & Telemetry ────────────
  if (!hasTelemetry && topology.nodes.length >= 3) {
    deductions.operations += 12;
    findings.push({
      id: 'f_ops_telemetry',
      ruleId: 'OPS-OBS-01',
      severity: 'info',
      category: 'Well-Architected',
      pillar: 'Operations',
      title: 'Absence of Centralized Observability & Telemetry',
      description:
        'No distributed tracing, centralized logging, or metrics collector (CloudWatch, Datadog, OpenTelemetry, Prometheus) is depicted.',
      recommendation:
        'Add OpenTelemetry / CloudWatch / Datadog observability across service boundaries with SLO alerting.',
      affectedComponents: ['All Services'],
      nominalGap:
        'Well-Architected Operational Excellence requires distributed tracing and automated SLO alerts.',
    });
  }

  // ── POSITIVE FINDINGS (Strengths Recognized on Canvas) ─────────────────────
  if (hasVpcIsolation) {
    findings.push({
      id: 'f_good_vpc',
      ruleId: 'SEC-NET-OK',
      severity: 'good',
      category: 'Security & Zero-Trust',
      pillar: 'Security',
      title: 'VPC / Private Network Boundary Configured',
      description:
        'Architecture explicitly depicts VPC / Private Subnet / PrivateLink isolation around internal resources.',
      recommendation: 'Maintain least-privilege Security Groups and Network ACLs.',
      affectedComponents: topology.nodes
        .filter(
          (n) =>
            n.type === 'vpc_endpoint' ||
            /\b(vpc|subnet|privatelink|network boundary)\b/i.test(n.label)
        )
        .map((n) => n.label),
    });
  }

  if (hasDb && singleAzDbs.length === 0) {
    findings.push({
      id: 'f_good_db_ha',
      ruleId: 'REL-SPOF-OK',
      severity: 'good',
      category: 'Reliability (SPOF)',
      pillar: 'Reliability',
      title: 'High-Availability / Multi-AZ Database Topology',
      description:
        'Database tier indicates Multi-AZ clustering, replicas, or managed cloud HA redundancy.',
      recommendation: 'Periodically test automated failover and point-in-time recovery.',
      affectedComponents: dbNodes.map((n) => n.label),
    });
  }

  if (hasWaf) {
    findings.push({
      id: 'f_good_waf',
      ruleId: 'SEC-WAF-OK',
      severity: 'good',
      category: 'Security & Zero-Trust',
      pillar: 'Security',
      title: 'Perimeter WAF Protection Active',
      description: 'Layer 7 WAF / Firewall guards public ingress against OWASP exploits and DDoS.',
      recommendation: 'Keep managed rule groups updated and enable bot control.',
      affectedComponents: topology.nodes
        .filter((n) => n.type === 'perimeter')
        .map((n) => n.label),
    });
  }

  if (hasGateway) {
    findings.push({
      id: 'f_good_gw',
      ruleId: 'SEC-GW-OK',
      severity: 'good',
      category: 'Security & Zero-Trust',
      pillar: 'Security',
      title: 'API Gateway Ingress Decoupling',
      description:
        'API Gateway / Load Balancer abstracts internal topology and centralizes routing.',
      recommendation: 'Enforce rate-limiting quotas and JWT validation at the gateway tier.',
      affectedComponents: topology.nodes
        .filter((n) => n.type === 'gateway')
        .map((n) => n.label),
    });
  }

  if (hasDlq) {
    findings.push({
      id: 'f_good_dlq',
      ruleId: 'REL-DLQ-OK',
      severity: 'good',
      category: 'Reliability (SPOF)',
      pillar: 'Reliability',
      title: 'Dead-Letter Queue Isolation Configured',
      description:
        'Poison-pill message routing is established, protecting consumers from crash loops.',
      recommendation: 'Configure alerts whenever messages land in the DLQ.',
      affectedComponents: topology.nodes
        .filter((n) => n.type === 'dlq')
        .map((n) => n.label),
    });
  }

  if (hasTelemetry) {
    findings.push({
      id: 'f_good_obs',
      ruleId: 'OPS-OBS-OK',
      severity: 'good',
      category: 'Well-Architected',
      pillar: 'Operations',
      title: 'Centralized Observability & Telemetry Present',
      description: 'Monitoring, logging, or tracing telemetry is integrated into the topology.',
      recommendation: 'Ensure W3C traceparent headers propagate across async queues.',
      affectedComponents: topology.nodes
        .filter((n) => n.type === 'telemetry')
        .map((n) => n.label),
    });
  }

  // Deterministic Pillar Scores (100 minus exact deductions, floored at 20)
  const pillarScores: PillarScores = {
    security: Math.max(20, 100 - deductions.security),
    reliability: Math.max(20, 100 - deductions.reliability),
    solidPrinciples: Math.max(20, 100 - deductions.solidPrinciples),
    performance: Math.max(20, 100 - deductions.performance),
    operations: Math.max(20, 100 - deductions.operations),
  };

  // Weighted deterministic overall score matching pillar deductions
  const totalDeduction =
    deductions.security +
    deductions.reliability +
    deductions.solidPrinciples +
    deductions.performance +
    deductions.operations;

  const finalScore = Math.max(15, Math.min(100, 100 - totalDeduction));

  let nominalStatus: ArchitectureAuditResult['nominalStatus'] =
    'Nominal Enterprise Standard';
  if (finalScore < 65) nominalStatus = 'Critical Architectural Deficiencies';
  else if (finalScore < 85) nominalStatus = 'Sub-Nominal (Moderate Gaps)';

  const issueCount = findings.filter((f) => f.severity !== 'good').length;
  const strengthCount = findings.filter((f) => f.severity === 'good').length;

  return {
    overallScore: finalScore,
    nominalStatus,
    summary: `Deterministic rule-based assessment across ${topology.nodes.length} components: ${issueCount} improvement gap${issueCount === 1 ? '' : 's'} and ${strengthCount} verified best-practice control${strengthCount === 1 ? '' : 's'}. Overall posture: ${nominalStatus}.`,
    pillarScores,
    findings,
  };
}

/**
 * SURGICAL ARCHITECTURE AUTO-FIX ENGINE
 * Directly inserts or updates the exact remediation control in XML so that
 * re-running the deterministic audit immediately recognizes the fix and yields
 * the exact same consistent improved score!
 */
export function applySurgicalAuditAutoFix(
  currentXml: string,
  finding: SecurityFinding
): { xml: string; explanation: string } {
  const cleanLabel = (raw: string) => {
    if (!raw) return '';
    return raw.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
  };

  const escapeXml = (str: string) => {
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  };

  const vertices: Array<{
    id: string;
    label: string;
    style: string;
    x: number;
    y: number;
    width: number;
    height: number;
    isContainer: boolean;
  }> = [];

  const edges: Array<{ id: string; source: string; target: string; label: string }> = [];

  const cellRegex =
    /<mxCell\s+([^>]+)>(?:[\s\S]*?<mxGeometry\s+([^>]+)>[\s\S]*?<\/mxCell>|)/g;
  let m: RegExpExecArray | null;
  while ((m = cellRegex.exec(currentXml)) !== null) {
    const attrs = m[1];
    const idMatch = attrs.match(/id="([^"]+)"/);
    if (!idMatch) continue;
    const id = idMatch[1];
    if (id === '0' || id === '1') continue;

    const valMatch = attrs.match(/value="([^"]*)"/);
    const rawVal = valMatch ? valMatch[1] : '';
    const label = cleanLabel(rawVal);
    const styleMatch = attrs.match(/style="([^"]*)"/);
    const style = styleMatch ? styleMatch[1] : '';

    if (attrs.includes('edge="1"')) {
      const srcMatch = attrs.match(/source="([^"]+)"/);
      const tgtMatch = attrs.match(/target="([^"]+)"/);
      edges.push({
        id,
        source: srcMatch ? srcMatch[1] : '',
        target: tgtMatch ? tgtMatch[1] : '',
        label,
      });
      continue;
    }

    const geoStr = m[2] || '';
    const xMatch = geoStr.match(/x="([^"]+)"/);
    const yMatch = geoStr.match(/y="([^"]+)"/);
    const wMatch = geoStr.match(/width="([^"]+)"/);
    const hMatch = geoStr.match(/height="([^"]+)"/);

    const x = xMatch ? parseFloat(xMatch[1]) : 0;
    const y = yMatch ? parseFloat(yMatch[1]) : 0;
    const width = wMatch ? parseFloat(wMatch[1]) : 120;
    const height = hMatch ? parseFloat(hMatch[1]) : 60;
    const isContainer =
      (width >= 450 && height >= 260) ||
      /swimlane|container=1/i.test(style) ||
      /\b(vpc|subnet|dmz|network boundary)\b/i.test(label);

    vertices.push({ id, label, style, x, y, width, height, isContainer });
  }

  const nonContainers = vertices.filter((v) => !v.isContainer);
  if (nonContainers.length === 0) {
    return { xml: currentXml, explanation: 'Canvas has no components to remediate.' };
  }

  const rule = (finding.ruleId || '').toUpperCase();

  // Special clean remediation for REL-SPOF-01: upgrade DB label to "(Multi-AZ)" OR add Standby Replica
  if (rule.includes('SPOF')) {
    const dbTarget = nonContainers.find(
      (v) =>
        classifyNodeType(v.label) === 'database' && !isMultiAzOrManagedHaDb(v.label)
    );
    if (dbTarget) {
      const newLabel = `${dbTarget.label} (Multi-AZ Cluster)`;
      const tagRegex = new RegExp(
        `(<mxCell\\s+[^>]*id="${dbTarget.id}"[^>]*)value="[^"]*"([^>]*>)`
      );
      const updatedXml = currentXml.replace(
        tagRegex,
        `$1value="${escapeXml(newLabel)}"$2`
      );
      return {
        xml: deduplicateXmlAttributes(updatedXml),
        explanation: `Upgraded '${dbTarget.label}' to '${newLabel}' for Multi-AZ high availability.`,
      };
    }
  }

  // Special clean remediation for SEC-ENC-01: upgrade http:// -> https:// on edge labels
  if (rule.includes('ENC')) {
    const updatedXml = currentXml.replace(/http:\/\//gi, 'https:// (TLS 1.3) ');
    return {
      xml: deduplicateXmlAttributes(updatedXml),
      explanation: 'Upgraded plaintext HTTP transport labels to HTTPS (TLS 1.3).',
    };
  }

  let remLabel = 'AWS WAF v2';
  let remStyle =
    'shape=mxgraph.aws4.waf;fillColor=#E7157B;strokeColor=none;verticalLabelPosition=bottom;verticalAlign=top;align=center;html=1;fontColor=#0F172A;';
  let width = 64;
  let height = 64;
  let placement: 'splice' | 'adjacent' = 'splice';

  if (rule.includes('WAF')) {
    remLabel = 'AWS WAF v2';
    remStyle =
      'shape=mxgraph.aws4.waf;fillColor=#E7157B;strokeColor=none;verticalLabelPosition=bottom;verticalAlign=top;align=center;html=1;fontColor=#0F172A;';
    placement = 'splice';
  } else if (rule.includes('IAM')) {
    remLabel = 'AWS Cognito IdP (Auth)';
    remStyle =
      'shape=mxgraph.aws4.cognito;fillColor=#E7157B;strokeColor=none;verticalLabelPosition=bottom;verticalAlign=top;align=center;html=1;fontColor=#0F172A;';
    placement = 'splice';
  } else if (rule.includes('DB-01')) {
    remLabel = 'API Gateway';
    remStyle =
      'shape=mxgraph.aws4.api_gateway;fillColor=#E7157B;strokeColor=none;verticalLabelPosition=bottom;verticalAlign=top;align=center;html=1;fontColor=#0F172A;';
    placement = 'splice';
  } else if (rule.includes('DLQ')) {
    remLabel = 'SQS Dead-Letter Queue (DLQ)';
    remStyle =
      'shape=mxgraph.aws4.sqs;fillColor=#E7157B;strokeColor=none;verticalLabelPosition=bottom;verticalAlign=top;align=center;html=1;fontColor=#0F172A;';
    placement = 'adjacent';
  } else if (rule.includes('CACHE')) {
    remLabel = 'ElastiCache Redis';
    remStyle =
      'shape=mxgraph.aws4.elasticache;fillColor=#3B48CC;strokeColor=none;verticalLabelPosition=bottom;verticalAlign=top;align=center;html=1;fontColor=#0F172A;';
    placement = 'adjacent';
  } else if (rule.includes('POOL')) {
    remLabel = 'AWS RDS Proxy';
    remStyle =
      'shape=mxgraph.aws4.rds;fillColor=#3B48CC;strokeColor=none;verticalLabelPosition=bottom;verticalAlign=top;align=center;html=1;fontColor=#0F172A;';
    placement = 'splice';
  } else if (rule.includes('CB')) {
    remLabel = 'Envoy Circuit Breaker';
    remStyle =
      'rounded=1;whiteSpace=wrap;html=1;fillColor=#FEF3C7;strokeColor=#F59E0B;fontColor=#92400E;fontStyle=1;';
    width = 120;
    height = 55;
    placement = 'splice';
  } else if (rule.includes('DIP') || rule.includes('QUEUE')) {
    remLabel = 'Amazon SQS Queue';
    remStyle =
      'shape=mxgraph.aws4.sqs;fillColor=#E7157B;strokeColor=none;verticalLabelPosition=bottom;verticalAlign=top;align=center;html=1;fontColor=#0F172A;';
    placement = 'splice';
  } else if (rule.includes('NET')) {
    remLabel = 'VPC PrivateLink Endpoint';
    remStyle =
      'rounded=1;whiteSpace=wrap;html=1;fillColor=#E0F2FE;strokeColor=#0284C7;fontColor=#0369A1;fontStyle=1;';
    width = 130;
    height = 55;
    placement = 'splice';
  } else if (rule.includes('OBS')) {
    remLabel = 'CloudWatch & OpenTelemetry';
    remStyle =
      'shape=mxgraph.aws4.cloudwatch;fillColor=#E7157B;strokeColor=none;verticalLabelPosition=bottom;verticalAlign=top;align=center;html=1;fontColor=#0F172A;';
    placement = 'adjacent';
  }

  let targetNode: (typeof nonContainers)[0] | undefined;
  for (const aff of finding.affectedComponents || []) {
    const cleanAff = aff.toLowerCase().trim();
    targetNode = nonContainers.find(
      (v) =>
        v.label.toLowerCase().includes(cleanAff) ||
        cleanAff.includes(v.label.toLowerCase())
    );
    if (targetNode) break;
  }
  if (!targetNode) {
    targetNode = nonContainers[0];
  }

  const newId = `remediation_${Date.now()}`;
  let cleanXml = currentXml;
  let newNodesXml = '';
  let newEdgesXml = '';

  if (placement === 'splice') {
    const inEdge = edges.find((e) => e.target === targetNode!.id);
    const outEdge = edges.find((e) => e.source === targetNode!.id);
    const spliceEdge = rule.includes('WAF') || rule.includes('DB-01') ? outEdge || inEdge : inEdge;

    if (spliceEdge) {
      const srcVertex = vertices.find((v) => v.id === spliceEdge.source);
      const tgtVertex = vertices.find((v) => v.id === spliceEdge.target);
      const edgeRegex = new RegExp(
        `\\s*<mxCell\\s+[^>]*id="${spliceEdge.id}"[^>]*>(?:[\\s\\S]*?<\\/mxCell>)?`,
        'g'
      );
      cleanXml = cleanXml.replace(edgeRegex, '');

      const sx = srcVertex ? srcVertex.x : targetNode.x - 140;
      const sy = srcVertex ? srcVertex.y : targetNode.y;
      const tx = tgtVertex ? tgtVertex.x : targetNode.x;
      const ty = tgtVertex ? tgtVertex.y : targetNode.y;
      const nx = Math.round((sx + tx) / 2);
      const ny = Math.round((sy + ty) / 2);

      newNodesXml = `
        <mxCell id="${newId}" value="${escapeXml(remLabel)}" style="${remStyle}" vertex="1" parent="1">
          <mxGeometry x="${nx}" y="${ny}" width="${width}" height="${height}" as="geometry" />
        </mxCell>`;

      const e1Id = `edge_${Date.now()}_1`;
      const e2Id = `edge_${Date.now()}_2`;
      newEdgesXml = `
        <mxCell id="${e1Id}" value="${escapeXml(spliceEdge.label || '')}" style="edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;jettySize=auto;html=1;" edge="1" parent="1" source="${spliceEdge.source}" target="${newId}">
          <mxGeometry relative="1" as="geometry" />
        </mxCell>
        <mxCell id="${e2Id}" value="" style="edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;jettySize=auto;html=1;" edge="1" parent="1" source="${newId}" target="${spliceEdge.target}">
          <mxGeometry relative="1" as="geometry" />
        </mxCell>`;
    } else {
      const nx = Math.max(30, targetNode.x - width - 60);
      const ny = targetNode.y;
      newNodesXml = `
        <mxCell id="${newId}" value="${escapeXml(remLabel)}" style="${remStyle}" vertex="1" parent="1">
          <mxGeometry x="${nx}" y="${ny}" width="${width}" height="${height}" as="geometry" />
        </mxCell>`;
      const edgeId = `edge_${Date.now()}`;
      newEdgesXml = `
        <mxCell id="${edgeId}" value="" style="edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;jettySize=auto;html=1;" edge="1" parent="1" source="${newId}" target="${targetNode.id}">
          <mxGeometry relative="1" as="geometry" />
        </mxCell>`;
    }
  } else {
    const nx = targetNode.x;
    const ny = targetNode.y + targetNode.height + 60;
    newNodesXml = `
      <mxCell id="${newId}" value="${escapeXml(remLabel)}" style="${remStyle}" vertex="1" parent="1">
        <mxGeometry x="${nx}" y="${ny}" width="${width}" height="${height}" as="geometry" />
      </mxCell>`;
    const edgeId = `edge_${Date.now()}`;
    const edgeLabel = rule.includes('DLQ')
      ? 'DLQ Redrive'
      : rule.includes('OBS')
      ? 'Telemetry'
      : 'Cache / Sync';
    newEdgesXml = `
      <mxCell id="${edgeId}" value="${edgeLabel}" style="edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;jettySize=auto;html=1;dashed=1;" edge="1" parent="1" source="${targetNode.id}" target="${newId}">
        <mxGeometry relative="1" as="geometry" />
      </mxCell>`;
  }

  const updatedXml = deduplicateXmlAttributes(
    cleanXml.replace('</root>', `${newNodesXml}${newEdgesXml}\n      </root>`)
  );
  return {
    xml: updatedXml,
    explanation: `Surgically applied '${remLabel}' for '${targetNode.label}' (100% consistent with deterministic audit rules).`,
  };
}
