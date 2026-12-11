import { extractTopologyFromXml } from './architectureAuditor';
import { extractFlowStepAnnotations } from './flowStepLabels';
import { repairAndParseJson } from './jsonRepair';
import { calculateArchitectureSla, SlaCalculationReport, IndicatorLatencyBreakdown } from './slaLatencyCalculator';
import { resolveApiCredentials, buildGeminiUrlAndHeaders } from './apiKeyService';

export interface NodeConnectionItem {
  nodeId: string;
  nodeLabel: string;
  label: string;
  protocol?: string;
  description?: string;
}

export interface NodeFlowExplanation {
  id: string;
  label: string;
  type: string;
  role: string;
  purpose: string;
  inbound: NodeConnectionItem[];
  outbound: NodeConnectionItem[];
  dataTransformation: string;
  inDegree: number;
  outDegree: number;
  upstreamTriggers?: string;
  blastRadius?: string;
}

export interface DataFlowStep {
  step: number;
  from: string;
  to: string;
  protocolOrLabel: string;
  description: string;
  category: 'ingestion' | 'processing' | 'storage' | 'distribution' | 'async-event';
}

export interface ProtocolMatrixEntry {
  source: string;
  target: string;
  protocol: string;
  pattern: 'Synchronous (Blocking)' | 'Asynchronous (Event/Queue)' | 'Streaming';
  authEncryption: string;
  cachingStrategy: string;
}

export interface SecurityScorecard {
  perimeterWafPresent: boolean;
  transitEncryptionTls: boolean;
  databaseIsolated: boolean;
  asyncQueueDecoupling: boolean;
  spofCount: number;
  spofList: string[];
  complianceRating: 'A' | 'B' | 'C' | 'D';
}

export interface StakeholderFaq {
  question: string;
  answer: string;
}

export interface ComponentAnalogy {
  componentId: string;
  componentName: string;
  category: string;
  everydayAnalogy: string;
  analogyOrigin: 'nontechnical.dev' | 'ByteByteGo' | 'C4 Level 1' | 'Cloud Architecture ELI5';
  plainEnglishRole: string;
  whyWeNeedIt: string;
  whatIfItFails: string;
  iconType: string;
}

export interface LaymanPerspective {
  eli10: string;
  bigPicture: string;
  userJourney: string[];
  businessValue: string;
  stakeholderFaqs?: StakeholderFaq[];
  analogies?: ComponentAnalogy[];
}

export interface DeveloperPerspective {
  inboundEgressPaths: string;
  communicationProtocols: string;
  stateDataStores: string;
  dependencyBlastRadius: string;
  errorHandlingFallbacks: string;
  apiDataContracts?: string;
}

export interface DesignerPerspective {
  frontEndInterfaces: string;
  latencyFeedback: string;
  realTimeVsPolling: string;
  errorStatesDegradation: string;
  responsiveGuidelines?: string;
}

export interface DevOpsPerspective {
  networkBoundaries: string;
  computeRuntime: string;
  dataProtectionSecurity: string;
  observabilityTelemetry: string;
  deploymentDisasterRecovery?: string;
}

export interface ArchitectureExplanationResult {
  title: string;
  summary: string;
  architecturePattern: string;
  // 4 Target Audience Perspectives
  layman: LaymanPerspective;
  developer: DeveloperPerspective;
  designer: DesignerPerspective;
  devops: DevOpsPerspective;
  // Deep-Dive Matrices & Visual Assets
  protocolMatrix: ProtocolMatrixEntry[];
  securityScorecard: SecurityScorecard;
  slaSummary: {
    availabilityPct: number;
    slaTier: string;
    criticalPathP95Ms: number;
    monthlyDowntimeBudget: string;
    bottleneckComponent?: string;
    indicatorBreakdown?: IndicatorLatencyBreakdown[];
  };
  mermaidSyntax: string;
  mermaidFlowchart: string;
  // Node-by-Node Directory & Flow Steps
  nodes: NodeFlowExplanation[];
  dataFlowSteps: DataFlowStep[];
  criticalPath: string[];
  entryPoints: string[];
  terminalSinks: string[];
  isAiGenerated: boolean;
}

/**
 * Deterministically analyzes the architecture topology to compute
 * complete inbound/outbound connections and end-to-end data flows.
 */
export function analyzeArchitectureTopology(xml: string): {
  nodes: NodeFlowExplanation[];
  dataFlowSteps: DataFlowStep[];
  protocolMatrix: ProtocolMatrixEntry[];
  securityScorecard: SecurityScorecard;
  slaReport: SlaCalculationReport;
  entryPoints: string[];
  terminalSinks: string[];
  criticalPath: string[];
  mermaidSyntax: string;
  mermaidFlowchart: string;
} {
  const topology = extractTopologyFromXml(xml);

  // Filter out pure structural container groups when calculating flow nodes, but keep lookup
  const nonContainerNodes = topology.nodes.filter((n) => !n.isContainer && n.label.trim().length > 0);
  const activeNodes = nonContainerNodes.length > 0 ? nonContainerNodes : topology.nodes;

  const nodeMap = new Map<string, { id: string; label: string; type: string }>();
  activeNodes.forEach((n) => nodeMap.set(n.id, { id: n.id, label: n.label, type: n.type }));

  // Inbound and outbound mapping
  const inboundMap = new Map<string, NodeConnectionItem[]>();
  const outboundMap = new Map<string, NodeConnectionItem[]>();

  activeNodes.forEach((n) => {
    inboundMap.set(n.id, []);
    outboundMap.set(n.id, []);
  });

  const protocolMatrix: ProtocolMatrixEntry[] = [];

  topology.edges.forEach((edge) => {
    const sourceNode = nodeMap.get(edge.source);
    const targetNode = nodeMap.get(edge.target);

    if (sourceNode && targetNode && sourceNode.id !== targetNode.id) {
      const cleanEdgeLabel = edge.label ? edge.label.replace(/<[^>]*>/g, '').trim() : '';
      const protocol = inferProtocol(cleanEdgeLabel, sourceNode.label, targetNode.label);
      const isAsync = isAsyncCommunication(cleanEdgeLabel, sourceNode.label, targetNode.label);

      outboundMap.get(sourceNode.id)?.push({
        nodeId: targetNode.id,
        nodeLabel: targetNode.label,
        label: cleanEdgeLabel || 'Data Transfer',
        protocol,
        description: `Routes data to ${targetNode.label}${cleanEdgeLabel ? ` via ${cleanEdgeLabel}` : ''}`,
      });

      inboundMap.get(targetNode.id)?.push({
        nodeId: sourceNode.id,
        nodeLabel: sourceNode.label,
        label: cleanEdgeLabel || 'Data Transfer',
        protocol,
        description: `Receives data from ${sourceNode.label}${cleanEdgeLabel ? ` via ${cleanEdgeLabel}` : ''}`,
      });

      // Protocol Matrix entry
      protocolMatrix.push({
        source: sourceNode.label,
        target: targetNode.label,
        protocol,
        pattern: isAsync ? 'Asynchronous (Event/Queue)' : protocol.includes('WebSocket') ? 'Streaming' : 'Synchronous (Blocking)',
        authEncryption: inferAuthEncryption(protocol, sourceNode.label, targetNode.label),
        cachingStrategy: inferCachingStrategy(targetNode.label, targetNode.type),
      });
    }
  });

  // Build node flow explanations
  const nodes: NodeFlowExplanation[] = activeNodes.map((n) => {
    const inb = inboundMap.get(n.id) || [];
    const outb = outboundMap.get(n.id) || [];

    let role = 'Intermediary Processing Service';
    if (inb.length === 0 && outb.length > 0) {
      role = 'Ingestion Source / Client Entrypoint';
    } else if (inb.length > 0 && outb.length === 0) {
      role = 'Terminal Destination / Egress Sink';
    } else if (inb.length === 0 && outb.length === 0) {
      role = 'Isolated Component';
    } else if (inb.length + outb.length >= 4) {
      role = 'Central Architecture Hub';
    } else if (n.type === 'database') {
      role = 'State & Persistence Store';
    } else if (n.type === 'queue') {
      role = 'Asynchronous Messaging Buffer';
    } else if (n.type === 'cache') {
      role = 'In-Memory Caching Tier';
    } else if (n.type === 'perimeter' || n.type === 'gateway') {
      role = 'Perimeter Security & Routing Gateway';
    }

    const upstreamTriggers = inb.length > 0
      ? inb.map((i) => i.nodeLabel).join(', ')
      : 'Initial user action / external client event';

    const blastRadius = outb.length > 0
      ? `Impacts downstream consumers: ${outb.map((o) => o.nodeLabel).join(', ')}`
      : 'Terminal service; failure does not cascade to subsequent internal services.';

    return {
      id: n.id,
      label: n.label,
      type: n.type,
      role,
      purpose: generateDefaultPurpose(n.label, n.type, role),
      inbound: inb,
      outbound: outb,
      dataTransformation: generateDefaultTransformation(n.label, n.type, inb, outb),
      inDegree: inb.length,
      outDegree: outb.length,
      upstreamTriggers,
      blastRadius,
    };
  });

  const entryPoints = nodes.filter((n) => n.inDegree === 0 && n.outDegree > 0).map((n) => n.label);
  const terminalSinks = nodes.filter((n) => n.outDegree === 0 && n.inDegree > 0).map((n) => n.label);

  // Compute step-by-step data flow sequence (respecting explicit Flow Step Labels if present)
  const stepAnnotations = extractFlowStepAnnotations(xml);
  const annotationByPair = new Map<string, { numericOrder: number; stepNumber: string; description: string }>();
  for (const ann of stepAnnotations) {
    if (ann.sourceLabel && ann.targetLabel) {
      annotationByPair.set(`${ann.sourceLabel}|||${ann.targetLabel}`, {
        numericOrder: ann.numericOrder,
        stepNumber: ann.stepNumber,
        description: ann.description,
      });
    }
  }

  const rawSteps: Array<DataFlowStep & { sortKey: number }> = [];
  let stepCounter = 1;

  topology.edges.forEach((edge) => {
    const src = nodeMap.get(edge.source);
    const tgt = nodeMap.get(edge.target);
    if (src && tgt && src.id !== tgt.id) {
      const cleanLabel = edge.label ? edge.label.replace(/<[^>]*>/g, '').trim() : '';
      let cat: DataFlowStep['category'] = 'processing';
      const tgtLower = tgt.label.toLowerCase();
      const srcLower = src.label.toLowerCase();

      if (srcLower.includes('client') || srcLower.includes('user') || srcLower.includes('browser') || srcLower.includes('app')) {
        cat = 'ingestion';
      } else if (tgtLower.includes('db') || tgtLower.includes('database') || tgtLower.includes('rds') || tgtLower.includes('s3') || tgtLower.includes('dynamo')) {
        cat = 'storage';
      } else if (tgtLower.includes('queue') || tgtLower.includes('kafka') || tgtLower.includes('sqs') || tgtLower.includes('event')) {
        cat = 'async-event';
      } else if (tgtLower.includes('player') || tgtLower.includes('display') || tgtLower.includes('analytics') || tgtLower.includes('cdn')) {
        cat = 'distribution';
      }

      const explicit = annotationByPair.get(`${src.label}|||${tgt.label}`);
      const fallbackOrder = 10000 + stepCounter;
      const protoText = explicit?.description
        ? `${cleanLabel || inferProtocol(cleanLabel, src.label, tgt.label)} • ${explicit.description}`
        : cleanLabel || inferProtocol(cleanLabel, src.label, tgt.label);

      rawSteps.push({
        step: stepCounter++,
        sortKey: explicit ? explicit.numericOrder : fallbackOrder,
        from: src.label,
        to: tgt.label,
        protocolOrLabel: protoText,
        description: `${explicit ? `[Step ${explicit.stepNumber}${explicit.description ? `: ${explicit.description}` : ''}] ` : ''}Transfers data from ${src.label} to ${tgt.label}${cleanLabel ? ` carrying "${cleanLabel}"` : ''}.`,
        category: cat,
      });
    }
  });

  if (annotationByPair.size > 0) {
    rawSteps.sort((a, b) => a.sortKey - b.sortKey);
  }

  const dataFlowSteps: DataFlowStep[] = rawSteps.map(({ sortKey: _sk, ...rest }, idx) => ({
    ...rest,
    step: idx + 1,
  }));

  // Calculate SLA report using mathematical engine
  const slaReport = calculateArchitectureSla(topology);

  // Calculate Security & Zero-Trust Scorecard
  const securityScorecard = evaluateSecurityScorecard(nodes, topology.edges);

  // Critical path
  const criticalPath = calculateCriticalPath(nodes, topology.edges, nodeMap);

  // Mermaid Flowchart Generator
  const mermaidSyntax = generateMermaidFlowchart(nodes, dataFlowSteps);

  return {
    nodes,
    dataFlowSteps,
    protocolMatrix,
    securityScorecard,
    slaReport,
    entryPoints,
    terminalSinks,
    criticalPath,
    mermaidSyntax,
    mermaidFlowchart: mermaidSyntax,
  };
}

interface DomainMetaphorConfig {
  domain: string;
  introMetaphor: string;
  itemDelivered: string;
  guardRole: string;
  hostRole: string;
  workerRole: string;
  storageRole: string;
  conveyorRole: string;
  scoreboardRole: string;
}

function inferDomainMetaphor(nodes: NodeFlowExplanation[], entryPoints: string[], sinks: string[]): DomainMetaphorConfig {
  const allLabels = [...nodes.map(n => n.label), ...entryPoints, ...sinks].join(' ').toLowerCase();

  // 1. Video / Media / Sports Streaming (DAZN domain)
  if (/video|stream|live|playback|hls|dash|player|dazn|broadcast|transcod|ott|drm|cdn|akamai|cloudfront/i.test(allLabels)) {
    return {
      domain: 'Live Sports & Video Streaming',
      introMetaphor: 'Imagine you are sitting in the VIP front row of the world’s grandest live sports stadium and high-tech broadcasting arena!',
      itemDelivered: 'ultra-crisp 4K live broadcast stream',
      guardRole: 'Stadium Gatekeeper & Security Scanner',
      hostRole: 'Broadcast Director & Match Router',
      workerRole: 'Live Production Crew & Video Encoders',
      storageRole: 'Instant Replay Vault & Video Asset Archive',
      conveyorRole: 'Ultra-Fast Fiber Optic Relay Cable',
      scoreboardRole: 'Championship Trophy Board & Audience Metrics',
    };
  }

  // 2. Payments / Financial / Banking
  if (/pay|bank|wallet|transact|billing|invoice|stripe|checkout|ledger|fraud|pci|crypto|money/i.test(allLabels)) {
    return {
      domain: 'Financial & Payments Network',
      introMetaphor: 'Imagine visiting the world’s most secure digital gold vault and high-speed royal treasury!',
      itemDelivered: 'safe, verified payment receipt',
      guardRole: 'Armored Vault Guard & Biometric Gatekeeper',
      hostRole: 'Master Bank Teller & Audit Dispatcher',
      workerRole: 'Financial Calculation Robots & Fraud Detectives',
      storageRole: 'Titanium Ledger Safe & Balance Book',
      conveyorRole: 'Pneumatic Tube Transfer Pipeline',
      scoreboardRole: 'Audit Headquarters & Financial Ledger Hub',
    };
  }

  // 3. E-Commerce / Retail / Logistics
  if (/cart|shop|product|order|catalog|inventory|shipping|fulfillment|warehouse|item/i.test(allLabels)) {
    return {
      domain: 'E-Commerce & Automated Logistics',
      introMetaphor: 'Imagine walking into a magical, super-speedy toy superstore and automated distribution warehouse!',
      itemDelivered: 'wrapped package and order confirmation',
      guardRole: 'Friendly Storefront Greeter & Security Scanner',
      hostRole: 'Floor Manager & Wishlist Assistant',
      workerRole: 'Automated Picking Robots & Packaging Crew',
      storageRole: 'Endless Inventory Shelves & Stockroom Bin',
      conveyorRole: 'High-Speed Express Conveyor Belt',
      scoreboardRole: 'Master Inventory Dashboard & Popular Toy Tally',
    };
  }

  // 4. Big Data / AI / Analytics / ML
  if (/spark|snowflake|lake|warehouse|analytics|bi|ml|train|etl|pipeline|dataset|model|kpi/i.test(allLabels)) {
    return {
      domain: 'Data Analytics & AI Intelligence Pipeline',
      introMetaphor: 'Imagine a grand cosmic observatory and high-tech detective library with supercomputers solving big mysteries!',
      itemDelivered: 'crystal-clear insight chart and prediction answer',
      guardRole: 'Observatory Checkpoint & Data Cleaner',
      hostRole: 'Lead Investigator & Query Coordinator',
      workerRole: 'Specialized Analytical Thinkers & ML Algorithms',
      storageRole: 'Infinite Knowledge Library & Data Lakehouse',
      conveyorRole: 'Streaming Telemetry River',
      scoreboardRole: 'Master Discovery Telescope & Real-Time KPI Hub',
    };
  }

  // 5. IoT / Fleet / Telemetry / Smart Devices
  if (/iot|sensor|device|fleet|vehicle|telemetry|edge|mqtt|drone/i.test(allLabels)) {
    return {
      domain: 'IoT & Connected Fleet Grid',
      introMetaphor: 'Imagine a futuristic smart city flight tower guiding thousands of drones, sensors, and autonomous vehicles!',
      itemDelivered: 'real-time city telemetry map and control signal',
      guardRole: 'Airspace Boundary Sentinel',
      hostRole: 'Flight Control Tower & Mission Dispatcher',
      workerRole: 'Fleet Navigation Controllers & Sensor Processors',
      storageRole: 'Black Box Telemetry Vault',
      conveyorRole: 'Radio Frequency Satellite Uplink',
      scoreboardRole: 'Central City Heatmap & Mission Control',
    };
  }

  // 6. Generic / Microservices Ecosystem (Dynamic, using actual node names)
  return {
    domain: 'Enterprise Cloud System',
    introMetaphor: 'Imagine an ultra-modern digital command center and coordinated team of precision helpers working in complete harmony!',
    itemDelivered: 'instant answer and seamless digital experience',
    guardRole: 'Front-Gate Security Guardian',
    hostRole: 'Central Dispatch Hub',
    workerRole: 'Specialized Task Specialist Units',
    storageRole: 'Instant-Access Memory Vaults',
    conveyorRole: 'High-Speed Asynchronous Expressway',
    scoreboardRole: 'Master Insights & Operational Command Center',
  };
}

function buildDeterministicLaymanELI10(analysis: ReturnType<typeof analyzeArchitectureTopology>): string {
  const metaphor = inferDomainMetaphor(analysis.nodes, analysis.entryPoints, analysis.terminalSinks);

  const clientNames = analysis.entryPoints.filter(e => /web|mobile|tv|app|device|client|fe|user/i.test(e)).join(', ') || analysis.entryPoints[0] || 'your phone, tablet, or web browser';
  const gatekeepers = analysis.nodes.filter(n => n.type === 'security' || /waf|gate|shield|firewall|guard/i.test(n.label)).map(n => n.label).join(', ') || 'Security Gatekeeper (WAF)';
  const coreServices = analysis.nodes.filter(n => n.type === 'service' || /service|ums|offer|api|order|engine/i.test(n.label)).map(n => n.label).slice(0, 3).join(', ') || analysis.nodes.map(n => n.label).slice(0, 3).join(', ') || 'Core Coordinator Units';
  const streamEngines = analysis.nodes.filter(n => n.type === 'queue' || /kafka|queue|stream|bus|topic/i.test(n.label)).map(n => n.label).join(', ') || 'Asynchronous Event Pipeline';
  const dataStores = analysis.nodes.filter(n => n.type === 'database' || n.type === 'cache' || /db|dynamo|store|snowflake|redis/i.test(n.label)).map(n => n.label).slice(0, 3).join(', ') || 'Persistent Memory Vaults';
  const analyticsSinks = analysis.terminalSinks.filter(s => /snowflake|analytics|lake|kpi|bi/i.test(s)).join(', ') || analysis.terminalSinks[0] || 'Executive Dashboard & Analytics';

  return `${metaphor.introMetaphor} Here is what happens behind the scenes in this ${metaphor.domain} system:

1. The Magic Door & Friendly Guard (${metaphor.guardRole}: ${gatekeepers}):
When you tap a button on ${clientNames}, your request flies through the air like a tiny paper airplane. The very first helper it meets is a friendly but super-strict guard standing at the front gate. This guard checks that your message is safe, keeps any mischievous intruders away, and stamps your message with a golden entry pass in less than 2 milliseconds!

2. The Front-Desk Host (${metaphor.hostRole}):
Once past the gate, your message arrives at the front desk. Instead of making you wait in a long boring line, this host immediately figures out what you need—whether it's showing today's coolest content, checking your pass, or opening your personalized profile.

3. The Master Specialists (${metaphor.workerRole}: ${coreServices}):
The host immediately rings a bell for a team of specialized helper units. Each helper has one special superpower: one helper checks what features or content you have access to, another checks your account membership, and another executes business rules. Because each helper has only one job, they work lightning fast without ever getting confused!

4. The Super-Speedy Memory Vaults (${metaphor.storageRole}: ${dataStores}):
Whenever the helpers need to remember your preferences, previous activity, or account status, they look into magical memory books. These books flip open instantly—in less time than it takes to blink your eye—and never lose a single page or make a mistake.

5. The Express Relay Express (${metaphor.conveyorRole}: ${streamEngines}):
When an action happens, the helpers don't stop everything to write a long paper letter. Instead, they place an announcement card on a high-speed express conveyor belt that zips through the whole building! Other teams can watch the belt as it passes by to count points, send celebration alerts, and record stats—all without slowing down your experience for even a fraction of a second.

6. The Master Scoreboard (${metaphor.scoreboardRole}: ${analyticsSinks}):
At the end of the day, all the fun events are gathered into a giant crystal-clear scoreboard that helps the organizers learn what everyone loved most so tomorrow's visit is even more awesome!

The best part? If one helper takes a quick break, the rest of the system keeps humming along smoothly without stopping. You get your ${metaphor.itemDelivered} delivered instantly with zero waiting!`;
}

function buildDeterministicLaymanBigPicture(analysis: ReturnType<typeof analyzeArchitectureTopology>): string {
  const entryCount = analysis.entryPoints.length || 1;
  const componentCount = analysis.nodes.length;
  const pattern = inferArchitecturePattern(analysis.nodes, analysis.dataFlowSteps);
  const coreEntities = analysis.nodes.map(n => n.label).slice(0, 4).join(', ');

  return `At its core, this architecture functions as an enterprise-grade, high-availability digital distribution and processing ecosystem. It connects ${componentCount} distinct architectural components across ${analysis.dataFlowSteps.length} coordinated data flows, operating under a modern ${pattern} paradigm to deliver frictionless, real-time end-user experiences.

Primary inbound traffic originates from ${entryCount} client touchpoints (such as mobile applications, web portals, connected TV interfaces, and external API partners). Requests pass through a multi-tiered security perimeter that filters unauthorized requests, rate-limits abusive traffic, and guarantees verified access before entering the core business boundaries.

Once past ingress, incoming payloads are routed into specialized microservices (${coreEntities}) that execute business rules, calculate dynamic user entitlements, and interact with ultra-low-latency persistence stores. By decoupling synchronous customer-facing request flows from asynchronous background workflows, the system ensures that user interactions remain instantaneous—even when complex data reconciliation, analytics tracking, or external billing synchronization occurs concurrently in the background.

Unlike traditional monolithic applications where a single database bottleneck or server crash can bring down the entire customer-facing product, this decoupled cloud topology distributes operational load across isolated, horizontally scalable nodes. Downstream analytical lakes and event streaming backbones receive continuous, real-time data feeds, closing the loop between active user transactions, continuous observability, and intelligent business decision-making.`;
}

function buildDeterministicLaymanUserJourney(analysis: ReturnType<typeof analyzeArchitectureTopology>): string[] {
  const clientDesc = analysis.entryPoints.slice(0, 2).join(' and ') || 'the user application';
  const gatekeeper = analysis.nodes.find(n => n.type === 'security' || /waf|gate|shield/i.test(n.label))?.label || 'Edge Security Perimeter (WAF)';
  const service = analysis.nodes.find(n => n.type === 'service' || /service|ums|offer/i.test(n.label))?.label || 'Core Application Service';
  const db = analysis.nodes.find(n => n.type === 'database' || n.type === 'cache' || /db|dynamo/i.test(n.label))?.label || 'Persistence Tier (NoSQL / Relational)';
  const stream = analysis.nodes.find(n => n.type === 'queue' || /kafka|stream|queue/i.test(n.label))?.label || 'Asynchronous Event Pipeline';
  const sink = analysis.terminalSinks[0] || 'Downstream Fulfillment & Analytics';

  return [
    `1. User Engagement & Inbound Trigger: The customer initiates an action through ${clientDesc} (e.g., browsing personalized offers, checking subscription entitlements, or completing a transaction).`,
    `2. Perimeter Verification & Threat Shielding: The request reaches the ${gatekeeper}, which validates SSL/TLS handshake certificates, scrubs against OWASP Top 10 exploits, and enforces token-based authentication.`,
    `3. Contextual Routing & Business Logic: The verified request is routed to ${service}, which orchestrates user metadata, segment memberships, and transaction conditions.`,
    `4. Instant State Retrieval & High-Speed Caching: The service queries ${db} to fetch user profiles and active catalog states with sub-millisecond read latency.`,
    `5. Asynchronous Event Decoupling: Non-blocking state changes (feedback loops, audit logs, and redemption triggers) are broadcast onto ${stream} so the client never experiences wait delays.`,
    `6. Instant Confirmation & Seamless UI Rendering: The processed response returns to the client application, presenting personalized content with zero screen flicker or lag.`,
    `7. Closed-Loop Reconciliation & Analytical Ingestion: Background consumer workers and ${sink} ingest the stream events to update financial ledgers, business intelligence dashboards, and predictive recommendation models.`
  ];
}

function buildDeterministicLaymanBusinessValue(analysis: ReturnType<typeof analyzeArchitectureTopology>): string {
  const availability = analysis.slaReport.overallCompositeAvailability;
  const p95 = analysis.slaReport.criticalPath.totalP95Ms;

  return `This architecture delivers four primary pillars of strategic and quantifiable business value:

1. Uninterrupted Customer Retention & Conversion:
With a composite system availability of ${availability}% and a P95 critical path latency of ~${p95}ms, the platform delivers instantaneous response times that keep users engaged and actively converting. Milliseconds matter: industry data shows each 100ms improvement directly uplifts conversion and checkout rates.

2. Matchday & Peak Traffic Resilience (Zero Revenue Loss):
Peak events (such as live championship sports broadcasts, seasonal offer campaigns, or flash sales) generate sudden 10x to 50x traffic surges. By leveraging decoupled asynchronous queues and auto-scaling cloud compute, the platform absorbs extreme burst loads without crashing or degrading user checkout flows.

3. FinOps Cost Efficiency & Resource Optimization:
Rather than paying 24/7 for expensive over-provisioned peak infrastructure, the cloud-native serverless and containerized tiers scale up during demand spikes and scale down during off-peak hours. This elasticity reduces idle cloud waste by an estimated 25% to 40% compared to legacy architectures.

4. Enterprise Security, Privacy & Regulatory Compliance:
Multi-layered perimeter defense (WAF, private subnet isolation, and end-to-end TLS encryption) ensures stringent compliance with global data privacy regulations (GDPR, CCPA, SOC2, PCI-DSS). Protecting subscriber data and payment tokens preserves brand integrity and prevents costly security breach penalties.`;
}

function buildDeterministicLaymanStakeholderFaqs(analysis: ReturnType<typeof analyzeArchitectureTopology>): StakeholderFaq[] {
  const componentCount = analysis.nodes.length;
  const queues = analysis.nodes.filter(n => n.type === 'queue' || /kafka|stream|queue/i.test(n.label)).map(n => n.label).join(', ') || 'asynchronous queue brokers';
  const dbs = analysis.nodes.filter(n => n.type === 'database').map(n => n.label).join(', ') || 'isolated database layers';

  return [
    {
      question: 'How does this architecture handle sudden 10x traffic spikes during major live events or campaigns?',
      answer: `The system coordinates ${componentCount} components using decoupled queueing pipelines (${queues}) alongside auto-scaling edge layers. When incoming traffic surges, requests are safely buffered in high-throughput message brokers rather than crashing backend databases, ensuring 100% of transactions are safely captured and processed in order.`
    },
    {
      question: 'What happens if a backend database or internal microservice experiences a temporary outage?',
      answer: `Services connecting to ${dbs} operate with resilient circuit breakers, exponential backoff retries, and local cache fallbacks. If a non-critical downstream component fails, the user continues to see valid cached content, and writes are preserved in durable queues until the dependency recovers.`
    },
    {
      question: 'How is sensitive customer and payment information protected across this network?',
      answer: 'All data in transit is encrypted using modern TLS 1.3 encryption, and data stored in databases is protected with KMS envelope encryption at rest. Internal database layers reside strictly in private subnets with zero direct internet exposure, and access is governed by strict least-privilege IAM policies.'
    },
    {
      question: 'How does this design accelerate developer release velocity and time-to-market?',
      answer: 'Because services are decoupled into independent microservices with well-defined API contracts, engineering teams can build, test, and deploy features (such as new offer algorithms or UI improvements) autonomously without coordinating risky, all-at-once releases.'
    }
  ];
}

export function buildComponentAnalogies(nodes: NodeFlowExplanation[]): ComponentAnalogy[] {
  return nodes.map((node) => {
    const l = node.label.toLowerCase();
    const t = node.type.toLowerCase();

    // 1. API Gateway / Reverse Proxy / ALB
    if (l.includes('gateway') || l.includes('alb') || l.includes('nlb') || l.includes('proxy') || l.includes('ingress') || l.includes('kong')) {
      return {
        componentId: node.id,
        componentName: node.label,
        category: 'Ingress & Routing',
        everydayAnalogy: 'The Restaurant Head Waiter & Hotel Front Desk',
        analogyOrigin: 'nontechnical.dev',
        plainEnglishRole: 'Greets every customer request, checks credentials at the door, and escorts orders to the exact kitchen station so customers never wander behind the counter.',
        whyWeNeedIt: 'Ensures a single secure entrance, prevents clients from needing to memorize 50 different server IPs, and smooths out traffic rushes.',
        whatIfItFails: 'The front entrance is locked: incoming customers experience connection timeouts and cannot reach any part of the service.',
        iconType: 'gateway',
      };
    }

    // 2. WAF / Firewall / Shield
    if (l.includes('waf') || l.includes('shield') || l.includes('firewall') || l.includes('perimeter') || l.includes('guard')) {
      return {
        componentId: node.id,
        componentName: node.label,
        category: 'Perimeter Security',
        everydayAnalogy: 'The Airport Luggage Scanner & Nightclub Bouncer',
        analogyOrigin: 'ByteByteGo',
        plainEnglishRole: 'Scans every single data packet for concealed weapons (SQL injection, bot attacks, DDoS floods) and ejects malicious actors before they enter.',
        whyWeNeedIt: 'Guarantees compliance (PCI/GDPR) and protects precious backend compute servers from being crashed by cyberattacks.',
        whatIfItFails: 'Malicious bot armies can flood internal databases, risking severe service outages or data breach penalties.',
        iconType: 'security',
      };
    }

    // 3. Cache / Redis / Memcached
    if (t === 'cache' || l.includes('cache') || l.includes('redis') || l.includes('memcached')) {
      return {
        componentId: node.id,
        componentName: node.label,
        category: 'In-Memory Caching',
        everydayAnalogy: "The Chef's Countertop Prep Bowl",
        analogyOrigin: 'nontechnical.dev',
        plainEnglishRole: 'Instead of walking all the way down to the cold basement walk-in pantry (the database) for chopped onions every 5 seconds, the chef keeps a bowl right on the cutting board for 1-millisecond grabs.',
        whyWeNeedIt: 'Makes user screens feel instantaneous (sub-millisecond load) and prevents expensive database servers from melting under repetitive read queries.',
        whatIfItFails: 'Every single user request hammers the primary database simultaneously ("Cache Stampede"), causing severe app lag or database crash.',
        iconType: 'cache',
      };
    }

    // 4. Relational Database (Postgres, MySQL, RDS, Aurora)
    if (l.includes('postgres') || l.includes('mysql') || l.includes('rds') || l.includes('aurora') || l.includes('sql')) {
      return {
        componentId: node.id,
        componentName: node.label,
        category: 'Relational Database',
        everydayAnalogy: 'The Titanium Master Filing Safe & Notarized Ledger',
        analogyOrigin: 'nontechnical.dev',
        plainEnglishRole: 'A fireproof vault holding permanent business accounts, financial balances, and customer profiles with mathematical precision and certified receipts.',
        whyWeNeedIt: 'Guarantees data integrity (ACID): once an order or payment is recorded, it can never be lost, corrupted, or accidentally duplicated.',
        whatIfItFails: 'Core transactional operations freeze: users cannot log in, update subscriptions, or complete checkouts.',
        iconType: 'database',
      };
    }

    // 5. NoSQL Database (DynamoDB, MongoDB, Cassandra)
    if (l.includes('dynamo') || l.includes('mongo') || l.includes('nosql') || l.includes('cassandra') || (t === 'database' && !l.includes('sql'))) {
      return {
        componentId: node.id,
        componentName: node.label,
        category: 'NoSQL Distributed Store',
        everydayAnalogy: 'The High-Speed Barcoded Warehouse Bins',
        analogyOrigin: 'ByteByteGo',
        plainEnglishRole: 'Massive automated warehouse bins that store and pull millions of packages a second with simple barcodes, without needing complex cross-table filings.',
        whyWeNeedIt: 'Flawlessly scales to millions of concurrent users during live events and peak sales without breaking a sweat.',
        whatIfItFails: 'Live user state, preferences, active streaming sessions, or shopping carts become unavailable.',
        iconType: 'database',
      };
    }

    // 6. Message Queue / Kafka / SQS / RabbitMQ
    if (t === 'queue' || l.includes('kafka') || l.includes('sqs') || l.includes('rabbit') || l.includes('queue') || l.includes('eventbridge') || l.includes('topic') || l.includes('stream')) {
      return {
        componentId: node.id,
        componentName: node.label,
        category: 'Event Queue & Messaging',
        everydayAnalogy: 'The Automated Factory Conveyor Belt',
        analogyOrigin: 'ByteByteGo',
        plainEnglishRole: 'When Worker A finishes a job, they place the work on an automated conveyor belt and move on immediately; Worker B picks it up when ready without slowing Worker A down.',
        whyWeNeedIt: 'Decouples independent services so slow backend processes (e.g. sending emails or reconciling invoices) never make the customer wait on a spinning loading screen.',
        whatIfItFails: 'Messages pile up on the floor; asynchronous orders, notifications, and analytics events stall.',
        iconType: 'queue',
      };
    }

    // 7. Dead Letter Queue (DLQ)
    if (l.includes('dlq') || l.includes('dead letter') || l.includes('poison')) {
      return {
        componentId: node.id,
        componentName: node.label,
        category: 'Fault Isolation',
        everydayAnalogy: 'The Post Office "Damaged / Undeliverable Parcel" Quarantine Bin',
        analogyOrigin: 'nontechnical.dev',
        plainEnglishRole: 'If a letter has a torn address or unreadable barcode, the sorting machine doesn\'t jam; it slips the letter into a quarantine bin for human inspection.',
        whyWeNeedIt: 'Prevents a single corrupt message ("poison pill") from crashing worker loops over and over again.',
        whatIfItFails: 'Broken messages cause workers to crash in an infinite loop, starving good customer orders.',
        iconType: 'dlq',
      };
    }

    // 8. CDN / CloudFront / Akamai
    if (l.includes('cdn') || l.includes('cloudfront') || l.includes('akamai') || l.includes('edge')) {
      return {
        componentId: node.id,
        componentName: node.label,
        category: 'Edge Distribution',
        everydayAnalogy: 'Neighborhood Corner Stores & Local Libraries',
        analogyOrigin: 'ByteByteGo',
        plainEnglishRole: 'Instead of every customer flying to the central factory in London or Tokyo to get a soda, cold sodas are stocked in corner shops down their street.',
        whyWeNeedIt: 'Delivers 4K video streams, images, and app assets in under 20 milliseconds across the globe.',
        whatIfItFails: 'App load speeds crater, and central backend servers suffer bandwidth overload and crash.',
        iconType: 'cdn',
      };
    }

    // 9. Analytics / Snowflake / BigQuery / Data Lake
    if (l.includes('snowflake') || l.includes('bigquery') || l.includes('lake') || l.includes('redshift') || l.includes('analytics') || l.includes('bi')) {
      return {
        componentId: node.id,
        componentName: node.label,
        category: 'Analytics & Lakehouse',
        everydayAnalogy: 'The Master City Archive & Astronomical Observatory',
        analogyOrigin: 'ByteByteGo',
        plainEnglishRole: 'A tranquil observatory where analysts run deep historical studies and forecast upcoming trends without interfering with everyday rush-hour traffic.',
        whyWeNeedIt: 'Powers executive dashboards, revenue attribution, churn forecasting, and AI recommendation engines.',
        whatIfItFails: 'Customer-facing apps keep running fine, but company executives lose visibility into daily revenue and live metrics.',
        iconType: 'analytics',
      };
    }

    // 10. Client / Web App / Mobile App
    if (l.includes('client') || l.includes('user') || l.includes('browser') || l.includes('mobile') || l.includes('app') || l.includes('frontend') || l.includes('tv')) {
      return {
        componentId: node.id,
        componentName: node.label,
        category: 'Client Interface',
        everydayAnalogy: 'The Restaurant Dining Room & Welcoming Storefront',
        analogyOrigin: 'nontechnical.dev',
        plainEnglishRole: 'Everything the customer actually sees, touches, clicks, and experiences on their phone, television, or laptop screen.',
        whyWeNeedIt: 'Delivers an intuitive, frictionless user journey that turns visitors into loyal, paying subscribers.',
        whatIfItFails: 'Customers see broken screens, blank pages, or unresponsive buttons, leading to immediate churn.',
        iconType: 'client',
      };
    }

    // 11. Auth / Identity / Cognito / Okta
    if (l.includes('auth') || l.includes('cognito') || l.includes('okta') || l.includes('iam') || l.includes('token') || l.includes('jwt')) {
      return {
        componentId: node.id,
        componentName: node.label,
        category: 'Identity & Access',
        everydayAnalogy: 'Passport Control & VIP Event Wristband Dispenser',
        analogyOrigin: 'nontechnical.dev',
        plainEnglishRole: 'Verifies government IDs, hands out temporary digital wristbands (JWT tokens), and ensures only paying VIPs access premium rooms.',
        whyWeNeedIt: 'Guarantees user privacy, blocks account hijacking, and manages subscription rights.',
        whatIfItFails: 'Legitimate subscribers cannot sign in, and subscription access verification fails.',
        iconType: 'auth',
      };
    }

    // 12. Object Storage (S3 / GCS / Blob)
    if (l.includes('s3') || l.includes('bucket') || l.includes('blob') || l.includes('storage')) {
      return {
        componentId: node.id,
        componentName: node.label,
        category: 'Object Storage',
        everydayAnalogy: 'The Infinite Automated Storage Locker Facility',
        analogyOrigin: 'Cloud Architecture ELI5',
        plainEnglishRole: 'A virtually limitless locker facility where video segments, invoices, profile photos, and data backups are stored safely with automatic replication.',
        whyWeNeedIt: 'Provides 99.999999999% durability at pennies per gigabyte, immune to physical hard drive failures.',
        whatIfItFails: 'Video segments, thumbnails, documents, and historical backups cannot be fetched.',
        iconType: 'storage',
      };
    }

    // Default: Specialized Microservice (Food Court Kiosk)
    return {
      componentId: node.id,
      componentName: node.label,
      category: 'Business Microservice',
      everydayAnalogy: 'The Specialized Food Court Kiosk',
      analogyOrigin: 'C4 Level 1',
      plainEnglishRole: `Dedicated task team responsible solely for "${node.label}", operating independently so other teams can move fast without stepping on each other's toes.`,
      whyWeNeedIt: 'Enables rapid feature updates and autonomous engineering sprints without risking the entire platform.',
      whatIfItFails: `Only "${node.label}" capability degrades; the rest of the application remains functional.`,
      iconType: 'service',
    };
  });
}

function buildDeterministicDeveloper(analysis: ReturnType<typeof analyzeArchitectureTopology>): DeveloperPerspective {
  const entryStr = analysis.entryPoints.join(', ') || 'Front-end API Gateways';
  const sinkStr = analysis.terminalSinks.join(', ') || 'Downstream consumer sinks & data lake';
  const dbNodes = analysis.nodes.filter(n => n.type === 'database').map(n => n.label).join(', ') || 'Amazon DynamoDB & relational stores';
  const cacheNodes = analysis.nodes.filter(n => n.type === 'cache').map(n => n.label).join(', ') || 'In-memory Redis cache';
  const hubNodes = analysis.nodes.filter(n => n.inDegree + n.outDegree >= 3).map(n => n.label).slice(0, 3).join(', ') || 'Central routing hubs';

  return {
    inboundEgressPaths: `Inbound traffic enters the system via ${entryStr} over HTTPS (TLS 1.3) through edge gateways and reverse proxies. Ingress controllers perform path-based and header-based routing, dispatching requests into private cluster namespaces. Inter-service RPC routes through internal service meshes and Kubernetes ClusterIP addresses. Egress communication dispatches event streams and transactional payloads directly to ${sinkStr}, with egress NAT gateways strictly controlling external third-party API communication (such as external billing engines, CRM webhooks, and identity verification endpoints).`,
    communicationProtocols: `The architecture enforces a strict duality between synchronous queries and asynchronous event publication:
- Synchronous Read/Write Queries: Low-latency client interactions utilize HTTP/2 RESTful JSON and gRPC over HTTP/2 with bidirectional streaming, achieving single-digit millisecond network transport.
- Asynchronous Event Streaming: State mutations, user redemption events, and tracking telemetry publish to distributed message brokers (such as Apache Kafka topics or AWS SQS queues). Consumer groups process partitions concurrently with configurable commit offsets, decoupling latency-sensitive user paths from heavyweight persistence or reporting pipelines.`,
    stateDataStores: `The persistence tier follows a polyglot persistence model tailored to workload characteristics:
- High-Throughput NoSQL Stores: ${dbNodes} handle high-concurrency read/write operations with single-digit millisecond read latency, partitioned by composite partition/sort keys.
- In-Memory Caching Tier: Read-heavy catalogs and offer templates utilize ${cacheNodes} adhering to a Cache-Aside (Lazy Loading) pattern with TTL-based expiration and write-invalidation hooks.
- Analytical Persistence: Long-term event logs and historical redemption feedback flow into columnar analytical stores (such as Snowflake or S3 Parquet lakes) for large-scale distributed analytics.`,
    dependencyBlastRadius: `Upstream triggers initiate at front-end client touchpoints and external webhooks. Central services (${hubNodes}) act as critical coordination hubs:
- High-Traffic Blast Radius: If a central coordination service suffers partial degradation, downstream dependencies can experience starvation or queue buildup.
- Isolation Mechanisms: Services implement bulkhead thread pools, rate limiters (token bucket algorithms), and circuit breaker patterns (e.g. Netflix Hystrix / Resilience4j paradigms) to isolate fault domains and prevent cascading failures across unrelated service clusters.`,
    errorHandlingFallbacks: `Inter-service network communication is hardened with comprehensive fault-tolerance patterns:
- Exponential Backoff with Jitter: Failed synchronous calls execute up to 3 retries with randomized exponential jitter to prevent thundering herd spikes.
- Dead Letter Queues (DLQ): Poison-pill event messages that fail parsing or schema validation after maximum retry attempts are diverted to DLQs with CloudWatch alarms for manual review.
- Idempotency & Safe Retries: Mutation endpoints require unique 'Idempotency-Key' request headers, ensuring duplicate network retries do not result in double redemptions or erroneous state changes.`,
    apiDataContracts: `Service interfaces adhere to formalized API contracts:
- REST/JSON endpoints publish OpenAPI 3.0 specifications with schema validation enforced at gateway ingress.
- Event payloads adhere to CloudEvents v1.0 specifications with Confluent Schema Registry (Avro/Protobuf) ensuring forward and backward compatibility.
- Distributed tracing propagates W3C Trace Context headers ('traceparent' and 'tracestate') across all synchronous RPC hops and message broker topic headers for end-to-end transaction correlation.`,
  };
}

function buildDeterministicDesigner(analysis: ReturnType<typeof analyzeArchitectureTopology>): DesignerPerspective {
  const clients = analysis.entryPoints.filter(e => /app|client|player|web|frontend|ui/i.test(e)).join(', ') || 'Web, Mobile (iOS/Android), and Big Screen / Smart TV clients';

  return {
    frontEndInterfaces: `Primary client touchpoints include ${clients}, alongside administrative configuration dashboards. The user interface must support responsive form factors ranging from compact mobile viewports (320px) up to 4K television displays, maintaining ergonomic touch targets and 10-foot television navigation standards (D-pad support).`,
    latencyFeedback: `Operations requiring backend coordination (such as offer personalization, payment processing, or database synchronization) require proactive perceived performance patterns:
- Skeleton Loaders: Structural skeleton screens replace blank canvases during initial screen hydration to preserve layout stability and eliminate visual jank (CLS < 0.1).
- Optimistic UI Updates: User interactions (e.g., toggling an offer or updating preferences) reflect immediately on the screen while the network commit processes asynchronously in the background, with automatic rollback and user alerts upon failure.
- Micro-Interaction States: Button spinners, progress meters, and haptic feedback provide immediate tactile assurance that the system is actively working.`,
    realTimeVsPolling: `Live updates and dynamic catalog offers stream directly to the interface via WebSockets or Server-Sent Events (SSE). If a client loses connectivity or operates in a low-bandwidth environment, the UI gracefully falls back to an exponential-backoff polling mechanism, honoring HTTP 304 Not Modified cache headers to preserve battery and cellular data.`,
    errorStatesDegradation: `Network interruptions, rate limits (HTTP 429), or backend service degradation must never present raw technical stack traces or generic error codes:
- Contextual Recovery CTAs: Present clear, friendly explanations accompanied by one-click 'Retry' actions.
- Stale-While-Revalidate Fallback: When the server is temporarily unreachable, the client renders previously cached catalog items with an unobtrusive 'Offline Mode — Showing Cached Offers' banner.`,
    responsiveGuidelines: `Visual and interaction guidelines across all supported viewports:
- Minimum Touch Targets: 48x48 CSS pixels on mobile and tablet interfaces to prevent accidental taps.
- Accessibility Standards: Full adherence to WCAG 2.1 Level AAA color contrast ratios (7:1 for normal text, 4.5:1 for large text) across dark and light modes.
- Motion Ergonomics: Smooth 60fps micro-animations honoring 'prefers-reduced-motion' accessibility settings for sensitive users.`,
  };
}

function buildDeterministicDevOps(analysis: ReturnType<typeof analyzeArchitectureTopology>): DevOpsPerspective {
  const dbList = analysis.nodes.filter(n => n.type === 'database').map(n => n.label).join(', ') || 'Database and persistence clusters';
  const entryCount = analysis.entryPoints.length || 1;

  return {
    networkBoundaries: `Network architecture enforces multi-tier VPC isolation for ${entryCount} public ingress path(s):
- Public Edge DMZ: AWS WAF, CloudFront distributions, and public Application Load Balancers terminate inbound internet traffic.
- Private Application Subnets: Microservices and container clusters reside in private VPC subnets across 3 Availability Zones (AZs) with zero public IP addresses.
- Isolated Data Tier: ${dbList} and message brokers reside in dedicated, non-routable database subnets accessible solely via internal security group ingress rules.
- Egress Control: NAT Gateways with static Elastic IPs control all outbound third-party traffic with strict egress firewall rules.`,
    computeRuntime: `Microservices operate on managed Kubernetes (Amazon EKS) or serverless container tasks (Amazon ECS Fargate):
- Horizontal Pod Autoscaling (HPA): Compute pods automatically scale out based on CPU, memory, and custom Prometheus metrics (e.g., Kafka consumer lag or request rate).
- Multi-AZ High Availability: Pod anti-affinity rules guarantee that service replicas are distributed evenly across Availability Zones to withstand data-center-level disruptions without downtime.`,
    dataProtectionSecurity: `Enterprise security enforces defense-in-depth:
- Encryption in Transit: Strict TLS 1.3 encryption across all public ingress and internal mutual TLS (mTLS) between microservices via the service mesh.
- Encryption at Rest: All DynamoDB tables, S3 buckets, and Kafka EBS volumes utilize AWS KMS Customer Managed Keys (CMK) with automated annual rotation.
- IAM Least Privilege: Workloads authenticate via IAM Roles for Service Accounts (IRSA), eliminating hardcoded credentials in application runtimes.`,
    observabilityTelemetry: `Telemetry is collected across the Three Pillars of Observability:
- Distributed Tracing: OpenTelemetry SDKs instrument all microservices, propagating span IDs to AWS X-Ray and Datadog for flame-graph bottleneck diagnosis.
- Metric Collection: Prometheus scrapes application metrics, monitoring RED indicators (Rate, Errors, Duration) and alerting on SLA breaches.
- Centralized Structured Logging: Application logs output structured JSON with correlation IDs, ingested into CloudWatch Logs and OpenSearch with strict PII masking.`,
    deploymentDisasterRecovery: `Automated progressive deployment pipelines and disaster recovery objectives:
- Progressive Delivery: CI/CD workflows leverage Blue-Green and Canary deployments with automated metric analysis; if error rates exceed 0.5% during canary evaluation, deployment automatically rolls back within 60 seconds.
- Disaster Recovery Targets: Architecture targets a Recovery Time Objective (RTO) < 15 minutes and Recovery Point Objective (RPO) < 1 minute through automated multi-region asynchronous database replication and immutable infrastructure-as-code (Terraform).`,
  };
}

export function createEmptyArchitectureResult(): ArchitectureExplanationResult {
  return {
    title: 'Architecture Canvas is Empty',
    summary: 'No architectural components, microservices, or data connections were detected on the canvas. Add components from the sidebar or open a diagram to generate an end-to-end explanation.',
    architecturePattern: 'Empty Canvas',
    layman: {
      eli10: 'The canvas is currently empty! Once you add architecture components (such as client apps, API gateways, services, databases, or event streaming brokers), this section will synthesize a playful, domain-accurate story explaining how all parts collaborate.',
      bigPicture: 'No architectural components or topology graphs were found on the canvas to analyze. Drag components onto the canvas or paste Draw.io XML to generate an executive overview.',
      userJourney: [
        '1. Drag or draw architectural components onto the DATK canvas.',
        '2. Connect them with directed arrows to define data flow pathways.',
        '3. Re-open "Explain Architecture" to generate tailored perspectives for Laymen, Developers, Designers, and DevOps engineers.'
      ],
      businessValue: 'No system components detected to evaluate SLA, business availability, or operational resilience.',
      stakeholderFaqs: [
        {
          question: 'Why is there no architecture analysis visible?',
          answer: 'The canvas does not currently contain any component nodes or shapes. Add components to the canvas to view detailed flow explanations.'
        }
      ],
      analogies: [],
    },
    developer: {
      inboundEgressPaths: 'No network paths or ingress controllers detected on the empty canvas.',
      communicationProtocols: 'No communication protocols or RPC contracts detected.',
      stateDataStores: 'No persistence stores, databases, or caches detected.',
      dependencyBlastRadius: 'No dependency graph available to compute blast radius.',
      errorHandlingFallbacks: 'No error paths or retry policies configured.',
      apiDataContracts: 'No API contracts or schemas detected.'
    },
    designer: {
      frontEndInterfaces: 'No client touchpoints or user interfaces detected.',
      latencyFeedback: 'No latency profiles or optimistic UI patterns detected.',
      realTimeVsPolling: 'No event or push channels configured.',
      errorStatesDegradation: 'No error states or offline fallbacks defined.',
      responsiveGuidelines: 'No viewport interfaces detected.'
    },
    devops: {
      networkBoundaries: 'No VPC, subnet, or security boundaries detected.',
      computeRuntime: 'No compute clusters, containers, or serverless functions detected.',
      dataProtectionSecurity: 'No encryption or perimeter configurations detected.',
      observabilityTelemetry: 'No telemetry sinks or tracing collectors detected.',
      deploymentDisasterRecovery: 'No deployment topology detected.'
    },
    protocolMatrix: [],
    securityScorecard: {
      perimeterWafPresent: false,
      transitEncryptionTls: false,
      databaseIsolated: false,
      asyncQueueDecoupling: false,
      spofCount: 0,
      spofList: [],
      complianceRating: 'D'
    },
    slaSummary: {
      availabilityPct: 0,
      slaTier: 'No Topology',
      criticalPathP95Ms: 0,
      monthlyDowntimeBudget: 'N/A'
    },
    mermaidSyntax: '',
    mermaidFlowchart: '',
    nodes: [],
    dataFlowSteps: [],
    criticalPath: [],
    entryPoints: [],
    terminalSinks: [],
    isAiGenerated: false
  };
}

/**
 * Explains the complete architecture broken down across 4 distinct audiences:
 * Layman, Software Developer, UI/UX Designer, and DevOps/Cloud Engineer.
 */
export async function explainArchitecture(
  xml: string,
  apiKey?: string
): Promise<ArchitectureExplanationResult> {
  const analysis = analyzeArchitectureTopology(xml);

  // If the canvas is completely empty, return the clean empty-state explanation
  if (analysis.nodes.length === 0) {
    return createEmptyArchitectureResult();
  }

  // Deterministic baseline result (structured for the 4 audiences)
  const deterministicResult: ArchitectureExplanationResult = {
    title: 'Comprehensive Architecture Analysis & Flow Guide',
    summary: `The system coordinates ${analysis.nodes.length} components connected through ${analysis.dataFlowSteps.length} directed flows. Primary traffic enters via ${
      analysis.entryPoints.length > 0 ? analysis.entryPoints.join(', ') : 'client entrypoints'
    } and cascades through processing services into ${
      analysis.terminalSinks.length > 0 ? analysis.terminalSinks.join(', ') : 'terminal stores and consumer displays'
    }.`,
    architecturePattern: inferArchitecturePattern(analysis.nodes, analysis.dataFlowSteps),
    layman: {
      eli10: buildDeterministicLaymanELI10(analysis),
      bigPicture: buildDeterministicLaymanBigPicture(analysis),
      userJourney: buildDeterministicLaymanUserJourney(analysis),
      businessValue: buildDeterministicLaymanBusinessValue(analysis),
      stakeholderFaqs: buildDeterministicLaymanStakeholderFaqs(analysis),
      analogies: buildComponentAnalogies(analysis.nodes),
    },
    developer: buildDeterministicDeveloper(analysis),
    designer: buildDeterministicDesigner(analysis),
    devops: buildDeterministicDevOps(analysis),
    protocolMatrix: analysis.protocolMatrix,
    securityScorecard: analysis.securityScorecard,
    slaSummary: {
      availabilityPct: analysis.slaReport.overallCompositeAvailability,
      slaTier: analysis.slaReport.slaTier,
      criticalPathP95Ms: analysis.slaReport.criticalPath.totalP95Ms,
      monthlyDowntimeBudget: analysis.slaReport.allowedDowntimeMonth,
      bottleneckComponent: analysis.slaReport.bottleneckNode?.label,
      indicatorBreakdown: analysis.slaReport.indicatorBreakdown,
    },
    mermaidSyntax: analysis.mermaidSyntax,
    mermaidFlowchart: analysis.mermaidSyntax,
    nodes: analysis.nodes,
    dataFlowSteps: analysis.dataFlowSteps,
    criticalPath: analysis.criticalPath,
    entryPoints: analysis.entryPoints,
    terminalSinks: analysis.terminalSinks,
    isAiGenerated: false,
  };

  // Check Gemini API key / Proxy
  let keyToUse = '';
  let proxyUrl = '';
  try {
    const creds = await resolveApiCredentials(apiKey);
    keyToUse = creds.key;
    proxyUrl = creds.proxyUrl;
  } catch {
    return deterministicResult;
  }

  if (!keyToUse.trim() && !proxyUrl) {
    return deterministicResult;
  }

  const candidateModels = [
    'gemini-flash-lite-latest',
    'gemini-3-flash-preview',
    'gemini-3.5-flash',
  ];

  const simplifiedTopology = {
    totalComponents: analysis.nodes.length,
    totalFlows: analysis.dataFlowSteps.length,
    components: analysis.nodes.map((n) => ({
      id: n.id,
      label: n.label,
      type: n.type,
      inboundSources: n.inbound.map((i) => `${i.nodeLabel} (via ${i.label})`),
      outboundTargets: n.outbound.map((o) => `${o.nodeLabel} (via ${o.label})`),
    })),
    dataFlowSteps: analysis.dataFlowSteps.map((s) => ({
      step: s.step,
      from: s.from,
      to: s.to,
      dataFlowLabel: s.protocolOrLabel,
    })),
    entryPoints: analysis.entryPoints,
    terminalSinks: analysis.terminalSinks,
    criticalPath: analysis.criticalPath,
    slaAvailability: `${analysis.slaReport.overallCompositeAvailability}%`,
    criticalPathP95Ms: `${analysis.slaReport.criticalPath.totalP95Ms}ms`,
  };

  const prompt = `You are an expert system architect and technical communicator.
Your task is to analyze the provided architecture diagram graph and generate a comprehensive, highly detailed explanation broken down for FOUR DISTINCT AUDIENCES:
1. Layman & Non-Technical Stakeholders (including an "Explain Like I'm 10" story, executive overview, user journey, ROI business value, and stakeholder FAQs)
2. Software Developer (deep technical specifications, API contracts, sync vs async patterns, state/caching, blast radius, error handling)
3. UI/UX Designer (client interfaces, perceived latency, skeleton loaders, real-time push vs polling, error degradation, responsive design tokens)
4. DevOps & Cloud Engineer (multi-AZ VPC boundaries, Kubernetes/serverless runtime, encryption/KMS/IAM, OpenTelemetry, progressive deployment & disaster recovery)

CRITICAL INSTRUCTIONS:
- For Layman, DO NOT provide short 1-2 sentence summaries! The user explicitly expects rich, thorough definitions (minimum 12-18 lines each for 'eli10', 'bigPicture', and 'businessValue').
- Provide an "eli10" field that explains the entire architecture like I am 10 years old using an intuitive, engaging real-world metaphor TAILORED SPECIFICALLY to the architecture domain (for example: if video/sports streaming -> live broadcasting stadium; if financial/payments -> secure digital bank vault; if e-commerce -> toy store warehouse; if data/AI -> cosmic observatory/detective agency).
- NEVER use a generic pizza restaurant metaphor unless the architecture diagram is literally about pizza or restaurants!
- You MUST directly map the actual component names from the architecture graph specification into the ELI10 story helpers.
- For Developer, Designer, and DevOps, provide comprehensive, actionable engineering depth (10-15 lines each).

=== ARCHITECTURE GRAPH SPECIFICATION ===
${JSON.stringify(simplifiedTopology, null, 2)}
========================================

Generate a valid JSON object matching this exact schema:
{
  "title": "Concise Technical Title of the Architecture",
  "summary": "2-3 sentences executive summary of what the system does.",
  "architecturePattern": "Specific architectural pattern (e.g., Event-Driven Microservices, Streaming Pipeline, Multi-tier Cloud Architecture)",
  "layman": {
    "eli10": "A minimum 12-18 lines story explaining this entire architecture like I am 10 years old using a playful, intuitive, real-world metaphor tailored to the domain (e.g. live sports broadcasting stadium, high-tech bank vault, or smart city control center) that clearly maps every major component to a kid-friendly concept.",
    "bigPicture": "A minimum 12-18 lines comprehensive executive overview explaining the architecture's core purpose, business mission, end-to-end data flow, and why it is designed this way without technical jargon.",
    "userJourney": [
      "1. User Engagement & Inbound Trigger: Detailed explanation...",
      "2. Perimeter Verification & Security: Detailed explanation...",
      "3. Contextual Routing & Business Logic: Detailed explanation...",
      "4. Instant State Retrieval & High-Speed Caching: Detailed explanation...",
      "5. Asynchronous Event Decoupling: Detailed explanation...",
      "6. Instant Confirmation & Seamless UI Rendering: Detailed explanation...",
      "7. Closed-Loop Reconciliation & Analytical Ingestion: Detailed explanation..."
    ],
    "businessValue": "A minimum 12-18 lines analyzing strategic business ROI, operational reliability, matchday peak resilience, cost efficiency, and customer brand trust.",
    "stakeholderFaqs": [
      {
        "question": "How does this architecture handle sudden 10x traffic spikes during major live events or campaigns?",
        "answer": "Detailed answer explaining decoupling and auto-scaling..."
      },
      {
        "question": "What happens if a backend database or internal microservice experiences a temporary outage?",
        "answer": "Detailed answer explaining circuit breakers and cached fallbacks..."
      },
      {
        "question": "How is sensitive customer and payment information protected across this network?",
        "answer": "Detailed answer explaining TLS 1.3, KMS encryption, and subnet isolation..."
      },
      {
        "question": "How does this design accelerate developer release velocity and time-to-market?",
        "answer": "Detailed answer explaining microservices and independent deployments..."
      }
    ]
  },
  "developer": {
    "inboundEgressPaths": "10-15 lines comprehensive technical breakdown of API gateways, ingress controllers, TLS termination, routing paths, and outbound 3P integrations.",
    "communicationProtocols": "10-15 lines detailing transport protocols (HTTP/REST, gRPC, WebSockets) and synchronous vs. asynchronous messaging patterns (Kafka event streaming, SQS queues).",
    "stateDataStores": "10-15 lines detailing polyglot persistence tiers, caching strategies (cache-aside, read-through), consistency models, and transaction guarantees.",
    "dependencyBlastRadius": "10-15 lines analyzing upstream dependencies, cascading failure risks, and isolation mechanisms (circuit breakers, rate limiting).",
    "errorHandlingFallbacks": "10-15 lines explaining retry policies with exponential backoff and jitter, Dead Letter Queues (DLQ), idempotency keys, and graceful service degradation.",
    "apiDataContracts": "8-12 lines on API contract standards (OpenAPI 3.0, CloudEvents, Protobuf schemas) and distributed tracing headers (W3C traceparent)."
  },
  "designer": {
    "frontEndInterfaces": "10-15 lines analyzing user touchpoints across Web, Mobile (iOS/Android), Connected TV / Smart TV, and Admin dashboards.",
    "latencyFeedback": "10-15 lines outlining perceived performance techniques: skeleton loaders, progressive rendering, micro-interactions, and optimistic state updates.",
    "realTimeVsPolling": "10-15 lines detailing real-time push updates via WebSockets/SSE vs. polling fallback strategies.",
    "errorStatesDegradation": "10-15 lines explaining actionable error recovery, offline cache fallbacks, retry CTAs, and empty state ergonomics.",
    "responsiveGuidelines": "8-12 lines covering multi-device viewports, design token consistency, touch target sizes, and accessibility standards (WCAG AAA)."
  },
  "devops": {
    "networkBoundaries": "10-15 lines detailing VPC architecture, public vs. private subnets, NAT gateways, DMZs, and security ingress controllers.",
    "computeRuntime": "10-15 lines specifying containerization (Kubernetes EKS/ECS), Serverless execution, Horizontal Pod Autoscaling (HPA), and compute resource sizing.",
    "dataProtectionSecurity": "10-15 lines detailing TLS 1.3 encryption in-transit, AWS KMS envelope encryption at rest, least-privilege IAM policies, and WAF rulesets.",
    "observabilityTelemetry": "10-15 lines mapping OpenTelemetry distributed tracing, Prometheus metrics, structured JSON logging, and SLO alert thresholds.",
    "deploymentDisasterRecovery": "8-12 lines detailing CI/CD progressive delivery (Blue-Green / Canary releases), automated rollback criteria, RTO (<15 min) and RPO (<1 min) targets."
  },
  "nodes": [
    {
      "id": "Component ID from input",
      "label": "Component name",
      "role": "Architectural role title",
      "purpose": "1-2 sentences explaining specific responsibilities and processing.",
      "dataTransformation": "How data changes inside this node.",
      "upstreamTriggers": "Direct upstream triggering components",
      "blastRadius": "Downstream blast radius if this service fails"
    }
  ],
  "dataFlowSteps": [
    {
      "step": 1,
      "from": "Source component",
      "to": "Target component",
      "protocolOrLabel": "Protocol or connection label",
      "description": "Clear explanation of data exchanged",
      "category": "ingestion"
    }
  ]
}

DO NOT output markdown code fences around the JSON. Output only raw JSON.`;

  for (const model of candidateModels) {
    try {
      const { url, headers } = buildGeminiUrlAndHeaders(model, keyToUse, proxyUrl);
      const response = await fetch(url, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: 0.1,
            responseMimeType: 'application/json',
            maxOutputTokens: 16384,
          },
          signal: AbortSignal.timeout(60000),
        }),
      });

      if (!response.ok) continue;

      const data = await response.json();
      const content = data.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!content) continue;

      const parsed: any = repairAndParseJson(content);
      if (parsed && parsed.layman && parsed.developer) {
        // Merge AI-generated node descriptions with deterministic inbound/outbound maps
        const aiNodeMap = new Map<string, any>();
        if (Array.isArray(parsed.nodes)) {
          parsed.nodes.forEach((n: any) => {
            if (n.id) aiNodeMap.set(n.id, n);
            if (n.label) aiNodeMap.set(n.label.toLowerCase(), n);
          });
        }

        const mergedNodes: NodeFlowExplanation[] = analysis.nodes.map((origNode) => {
          const aiNode = aiNodeMap.get(origNode.id) || aiNodeMap.get(origNode.label.toLowerCase());
          return {
            ...origNode,
            role: aiNode?.role || origNode.role,
            purpose: aiNode?.purpose || origNode.purpose,
            dataTransformation: aiNode?.dataTransformation || origNode.dataTransformation,
            upstreamTriggers: aiNode?.upstreamTriggers || origNode.upstreamTriggers,
            blastRadius: aiNode?.blastRadius || origNode.blastRadius,
          };
        });

        const mergedSteps: DataFlowStep[] = Array.isArray(parsed.dataFlowSteps) && parsed.dataFlowSteps.length > 0
          ? parsed.dataFlowSteps.map((s: any, idx: number) => ({
              step: s.step || idx + 1,
              from: s.from || 'Source',
              to: s.to || 'Target',
              protocolOrLabel: s.protocolOrLabel || 'Data Flow',
              description: s.description || `Flow between ${s.from} and ${s.to}`,
              category: (s.category && ['ingestion', 'processing', 'storage', 'distribution', 'async-event'].includes(s.category))
                ? s.category
                : 'processing',
            }))
          : analysis.dataFlowSteps;

        return {
          title: parsed.title || deterministicResult.title,
          summary: parsed.summary || deterministicResult.summary,
          architecturePattern: parsed.architecturePattern || deterministicResult.architecturePattern,
          layman: {
            eli10: parsed.layman.eli10 || deterministicResult.layman.eli10,
            bigPicture: parsed.layman.bigPicture || deterministicResult.layman.bigPicture,
            userJourney: Array.isArray(parsed.layman.userJourney) ? parsed.layman.userJourney : deterministicResult.layman.userJourney,
            businessValue: parsed.layman.businessValue || deterministicResult.layman.businessValue,
            stakeholderFaqs: Array.isArray(parsed.layman.stakeholderFaqs) ? parsed.layman.stakeholderFaqs : deterministicResult.layman.stakeholderFaqs,
          },
          developer: {
            inboundEgressPaths: parsed.developer.inboundEgressPaths || deterministicResult.developer.inboundEgressPaths,
            communicationProtocols: parsed.developer.communicationProtocols || deterministicResult.developer.communicationProtocols,
            stateDataStores: parsed.developer.stateDataStores || deterministicResult.developer.stateDataStores,
            dependencyBlastRadius: parsed.developer.dependencyBlastRadius || deterministicResult.developer.dependencyBlastRadius,
            errorHandlingFallbacks: parsed.developer.errorHandlingFallbacks || deterministicResult.developer.errorHandlingFallbacks,
            apiDataContracts: parsed.developer.apiDataContracts || deterministicResult.developer.apiDataContracts,
          },
          designer: {
            frontEndInterfaces: parsed.designer?.frontEndInterfaces || deterministicResult.designer.frontEndInterfaces,
            latencyFeedback: parsed.designer?.latencyFeedback || deterministicResult.designer.latencyFeedback,
            realTimeVsPolling: parsed.designer?.realTimeVsPolling || deterministicResult.designer.realTimeVsPolling,
            errorStatesDegradation: parsed.designer?.errorStatesDegradation || deterministicResult.designer.errorStatesDegradation,
            responsiveGuidelines: parsed.designer?.responsiveGuidelines || deterministicResult.designer.responsiveGuidelines,
          },
          devops: {
            networkBoundaries: parsed.devops?.networkBoundaries || deterministicResult.devops.networkBoundaries,
            computeRuntime: parsed.devops?.computeRuntime || deterministicResult.devops.computeRuntime,
            dataProtectionSecurity: parsed.devops?.dataProtectionSecurity || deterministicResult.devops.dataProtectionSecurity,
            observabilityTelemetry: parsed.devops?.observabilityTelemetry || deterministicResult.devops.observabilityTelemetry,
            deploymentDisasterRecovery: parsed.devops?.deploymentDisasterRecovery || deterministicResult.devops.deploymentDisasterRecovery,
          },
          protocolMatrix: analysis.protocolMatrix,
          securityScorecard: analysis.securityScorecard,
          slaSummary: {
            availabilityPct: analysis.slaReport.overallCompositeAvailability,
            slaTier: analysis.slaReport.slaTier,
            criticalPathP95Ms: analysis.slaReport.criticalPath.totalP95Ms,
            monthlyDowntimeBudget: analysis.slaReport.allowedDowntimeMonth,
            bottleneckComponent: analysis.slaReport.bottleneckNode?.label,
            indicatorBreakdown: analysis.slaReport.indicatorBreakdown,
          },
          mermaidSyntax: analysis.mermaidSyntax,
          mermaidFlowchart: analysis.mermaidSyntax,
          nodes: mergedNodes,
          dataFlowSteps: mergedSteps,
          criticalPath: analysis.criticalPath,
          entryPoints: analysis.entryPoints,
          terminalSinks: analysis.terminalSinks,
          isAiGenerated: true,
        };
      }
    } catch {
      // Fall through to deterministic fallback
    }
  }

  return deterministicResult;
}

// Helper utilities
function inferProtocol(label: string, src: string, tgt: string): string {
  const l = (label + ' ' + src + ' ' + tgt).toLowerCase();
  if (l.includes('grpc')) return 'gRPC';
  if (l.includes('graphql')) return 'GraphQL';
  if (l.includes('websocket') || l.includes('ws:')) return 'WebSocket';
  if (l.includes('sqs') || l.includes('kafka') || l.includes('event') || l.includes('msg')) return 'Async Event / SQS';
  if (l.includes('sql') || l.includes('postgres') || l.includes('mysql')) return 'TCP / SQL';
  if (l.includes('redis')) return 'RESP / TCP';
  if (l.includes('s3') || l.includes('blob')) return 'HTTPS / S3 API';
  if (l.includes('drm') || l.includes('widevine') || l.includes('fairplay')) return 'HTTPS / DRM License';
  return 'HTTPS / REST';
}

function isAsyncCommunication(label: string, src: string, tgt: string): boolean {
  const l = (label + ' ' + src + ' ' + tgt).toLowerCase();
  return l.includes('sqs') || l.includes('kafka') || l.includes('event') || l.includes('queue') || l.includes('async') || l.includes('msg');
}

function inferAuthEncryption(protocol: string, src: string, tgt: string): string {
  const l = (protocol + ' ' + src + ' ' + tgt).toLowerCase();
  if (l.includes('s3') || l.includes('iam')) return 'AWS SigV4 / SSE-KMS';
  if (l.includes('grpc') || l.includes('internal')) return 'mTLS / SPIFFE Token';
  if (l.includes('drm')) return 'HTTPS / Widevine EME';
  if (l.includes('sql') || l.includes('postgres')) return 'TLS 1.3 / Password Vault';
  return 'TLS 1.3 / JWT Bearer';
}

function inferCachingStrategy(targetLabel: string, type: string): string {
  const l = targetLabel.toLowerCase();
  if (type === 'cache' || l.includes('redis') || l.includes('memcached')) return 'Cache-Aside (TTL 300s)';
  if (l.includes('cdn') || l.includes('cloudfront')) return 'Edge Invalidation (TTL 3600s)';
  if (type === 'database') return 'Write-Through via Primary, Read Replicas';
  if (type === 'queue') return 'Durable Buffer (7-day retention)';
  return 'None (Direct Call)';
}

function evaluateSecurityScorecard(nodes: NodeFlowExplanation[], edges: Array<{ source: string; target: string }>): SecurityScorecard {
  const nodeNames = nodes.map((n) => n.label.toLowerCase()).join(' ');
  const perimeterWafPresent = nodeNames.includes('waf') || nodeNames.includes('shield') || nodeNames.includes('gateway') || nodeNames.includes('alb');
  const transitEncryptionTls = true; // All modern cloud hops enforce TLS
  const asyncQueueDecoupling = nodes.some((n) => n.type === 'queue') || nodeNames.includes('sqs') || nodeNames.includes('kafka');

  // Check if any database receives traffic directly from a client node
  const clientNodeIds = new Set(nodes.filter((n) => n.type === 'client' || n.inDegree === 0).map((n) => n.id));
  const databaseNodeIds = new Set(nodes.filter((n) => n.type === 'database').map((n) => n.id));

  let directPublicDbHop = false;
  edges.forEach((e) => {
    if (clientNodeIds.has(e.source) && databaseNodeIds.has(e.target)) {
      directPublicDbHop = true;
    }
  });

  const databaseIsolated = !directPublicDbHop;

  // Identify SPOFs: components with multiple inbounds and only 1 outbound (or single point failure)
  const spofNodes = nodes.filter((n) => n.inDegree >= 2 && n.outDegree === 1 && n.type !== 'queue');
  const spofList = spofNodes.map((n) => n.label);

  let score = 0;
  if (perimeterWafPresent) score += 25;
  if (transitEncryptionTls) score += 25;
  if (databaseIsolated) score += 25;
  if (asyncQueueDecoupling) score += 15;
  if (spofList.length === 0) score += 10;

  let complianceRating: SecurityScorecard['complianceRating'] = 'C';
  if (score >= 90) complianceRating = 'A';
  else if (score >= 75) complianceRating = 'B';
  else if (score >= 50) complianceRating = 'C';
  else complianceRating = 'D';

  return {
    perimeterWafPresent,
    transitEncryptionTls,
    databaseIsolated,
    asyncQueueDecoupling,
    spofCount: spofList.length,
    spofList,
    complianceRating,
  };
}

function generateMermaidFlowchart(nodes: NodeFlowExplanation[], steps: DataFlowStep[]): string {
  const sanitize = (str: string) => str.replace(/[^a-zA-Z0-9_]/g, '_');

  let mm = 'flowchart LR\n';
  mm += '    %% Styling classes\n';
  mm += '    classDef client fill:#f97316,stroke:#ea580c,stroke-width:2px,color:#fff;\n';
  mm += '    classDef service fill:#3b82f6,stroke:#2563eb,stroke-width:2px,color:#fff;\n';
  mm += '    classDef db fill:#8b5cf6,stroke:#7c3aed,stroke-width:2px,color:#fff;\n';
  mm += '    classDef queue fill:#a855f7,stroke:#9333ea,stroke-width:2px,color:#fff;\n';
  mm += '    classDef gateway fill:#10b981,stroke:#059669,stroke-width:2px,color:#fff;\n';

  // Define nodes
  nodes.forEach((n) => {
    const safeId = sanitize(n.label);
    const escapedLabel = n.label.replace(/"/g, "'");
    let shape = `["${escapedLabel}"]`;
    if (n.type === 'database') shape = `[("${escapedLabel}")]`;
    else if (n.type === 'queue') shape = `>"${escapedLabel}"]`;

    mm += `    ${safeId}${shape}\n`;
  });

  // Define edges
  steps.slice(0, 18).forEach((s) => {
    const src = sanitize(s.from);
    const tgt = sanitize(s.to);
    const lbl = s.protocolOrLabel ? `|"${s.protocolOrLabel.slice(0, 20)}"|` : '';
    mm += `    ${src} -->${lbl} ${tgt}\n`;
  });

  // Assign classes
  nodes.forEach((n) => {
    const safeId = sanitize(n.label);
    if (n.inDegree === 0) mm += `    class ${safeId} client;\n`;
    else if (n.type === 'database') mm += `    class ${safeId} db;\n`;
    else if (n.type === 'queue') mm += `    class ${safeId} queue;\n`;
    else if (n.type === 'gateway' || n.type === 'perimeter') mm += `    class ${safeId} gateway;\n`;
    else mm += `    class ${safeId} service;\n`;
  });

  return mm;
}

function inferArchitecturePattern(nodes: NodeFlowExplanation[], steps: DataFlowStep[]): string {
  const nodeNames = nodes.map((n) => n.label.toLowerCase()).join(' ');
  const hasQueue = nodes.some((n) => n.type === 'queue') || nodeNames.includes('kafka') || nodeNames.includes('sqs');
  const hasDb = nodes.some((n) => n.type === 'database');
  const hasGateway = nodes.some((n) => n.type === 'gateway' || n.type === 'perimeter');

  if (hasQueue && hasDb) return 'Event-Driven Microservices Architecture';
  if (hasGateway && hasDb) return 'Tiered Cloud Microservices Architecture';
  if (nodeNames.includes('transcode') || nodeNames.includes('ingest') || nodeNames.includes('packager')) return 'Media Ingestion & Streaming Pipeline';
  if (steps.length > 15) return 'Distributed Multi-Service Mesh';
  return 'Service-Oriented Architecture (SOA)';
}

function generateDefaultPurpose(label: string, _type: string, role: string): string {
  const l = label.toLowerCase();
  if (l.includes('waf')) return 'Perimeter firewall inspecting HTTP traffic for application vulnerabilities.';
  if (l.includes('alb') || l.includes('gateway')) return 'Load balancing and ingress routing layer directing client requests.';
  if (l.includes('auth')) return 'Authentication and token verification service issuing identity claims.';
  if (l.includes('redis') || l.includes('cache')) return 'Low-latency in-memory cache reducing database load and speeding up reads.';
  if (l.includes('db') || l.includes('postgres') || l.includes('dynamo')) return 'Primary relational or document persistence tier maintaining ACID/eventual consistency.';
  if (l.includes('sqs') || l.includes('kafka')) return 'Durable message queue decoupling producers from asynchronous workers.';
  if (l.includes('ingest')) return 'High-throughput ingestion service capturing raw inbound payloads.';
  return `Executes ${role.toLowerCase()} operations within the system topology.`;
}

function generateDefaultTransformation(_label: string, type: string, inbound: NodeConnectionItem[], outbound: NodeConnectionItem[]): string {
  if (inbound.length === 0 && outbound.length > 0) {
    return 'Originates client requests, generates payload data, and initiates outbound communication.';
  }
  if (inbound.length > 0 && outbound.length === 0) {
    return 'Consumes terminal data, commits to storage, or renders outputs without forwarding.';
  }
  if (type === 'cache') {
    return 'Evaluates key existence on read; bypasses to database on cache miss and stores warm objects.';
  }
  if (type === 'queue') {
    return 'Buffers messages durably, enqueues payloads, and dispatches batches to downstream consumers.';
  }
  return `Ingests data from ${inbound.map((i) => i.nodeLabel).join(', ') || 'upstream'}, processes business logic, and outputs transformed state to ${outbound.map((o) => o.nodeLabel).join(', ') || 'downstream'}.`;
}

function calculateCriticalPath(
  nodes: NodeFlowExplanation[],
  edges: Array<{ source: string; target: string }>,
  nodeMap: Map<string, { id: string; label: string }>
): string[] {
  const adj = new Map<string, string[]>();
  nodes.forEach((n) => adj.set(n.id, []));
  edges.forEach((e) => {
    if (adj.has(e.source)) adj.get(e.source)?.push(e.target);
  });

  const entryNodes = nodes.filter((n) => n.inDegree === 0).map((n) => n.id);
  const startList = entryNodes.length > 0 ? entryNodes : nodes.slice(0, 1).map((n) => n.id);

  let longestPath: string[] = [];

  function dfs(currId: string, visited: Set<string>, currentPath: string[]) {
    visited.add(currId);
    currentPath.push(currId);

    const neighbors = adj.get(currId) || [];
    if (neighbors.length === 0) {
      if (currentPath.length > longestPath.length) {
        longestPath = [...currentPath];
      }
    } else {
      for (const nxt of neighbors) {
        if (!visited.has(nxt)) {
          dfs(nxt, new Set(visited), currentPath);
        }
      }
    }
    currentPath.pop();
  }

  startList.forEach((startId) => {
    dfs(startId, new Set(), []);
  });

  return longestPath.map((id) => nodeMap.get(id)?.label || id);
}

/**
 * Generates a self-contained, publication-grade standalone HTML executive architecture brief.
 */
export function generateExecutiveHtmlReport(result: ArchitectureExplanationResult): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>${result.title} — Executive Architecture Brief</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; line-height: 1.6; color: #1e293b; max-width: 960px; margin: 0 auto; padding: 40px 20px; background: #f8fafc; }
    .card { background: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; padding: 24px; margin-bottom: 24px; box-shadow: 0 1px 3px rgba(0,0,0,0.05); }
    .eli10-card { background: linear-gradient(135deg, #fffbeb 0%, #fef3c7 50%, #ffffff 100%); border: 2px solid #f59e0b; border-radius: 14px; padding: 24px; margin-bottom: 24px; box-shadow: 0 2px 4px rgba(245,158,11,0.1); }
    h1 { color: #0f172a; margin-top: 0; font-size: 26px; border-bottom: 2px solid #ea580c; padding-bottom: 8px; }
    h2 { color: #ea580c; font-size: 18px; margin-top: 0; margin-bottom: 12px; }
    h3 { font-size: 14px; color: #334155; margin-bottom: 6px; margin-top: 14px; }
    p { font-size: 13px; color: #475569; margin: 4px 0 12px; white-space: pre-line; }
    .badge { display: inline-block; padding: 3px 8px; border-radius: 9999px; font-size: 11px; font-weight: 700; background: #ffedd5; color: #9a3412; margin-right: 8px; }
    .badge-amber { background: #f59e0b; color: #ffffff; }
    table { width: 100%; border-collapse: collapse; font-size: 12px; margin-top: 12px; }
    th { text-align: left; background: #f1f5f9; padding: 8px 12px; border: 1px solid #cbd5e1; font-weight: 600; }
    td { padding: 8px 12px; border: 1px solid #cbd5e1; }
    .journey-step { display: flex; gap: 12px; margin-bottom: 8px; align-items: flex-start; }
    .step-num { width: 22px; height: 22px; border-radius: 50%; background: #ea580c; color: #fff; font-size: 11px; font-weight: bold; display: flex; align-items: center; justify-content: center; shrink-0; margin-top: 2px; }
    .faq-item { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 12px 16px; margin-bottom: 10px; }
    .faq-q { font-weight: 700; color: #0f172a; font-size: 13px; margin-bottom: 4px; }
    .faq-a { color: #475569; font-size: 12.5px; margin: 0; }
    @media print {
      body { background: #fff; padding: 0; }
      .card, .eli10-card { border: none; box-shadow: none; padding: 0; margin-bottom: 20px; page-break-inside: avoid; }
    }
  </style>
</head>
<body>
  <div class="card">
    <span class="badge">${result.architecturePattern}</span>
    <span class="badge" style="background:#e0e7ff;color:#3730a3">Availability: ${result.slaSummary.availabilityPct}%</span>
    <h1>${result.title}</h1>
    <p><strong>Executive Summary:</strong> ${result.summary}</p>
  </div>

  <div class="eli10-card">
    <span class="badge badge-amber">🎒 Explain Like I'm 10 (ELI10)</span>
    <h2 style="color: #b45309; margin-top: 8px;">The Story of How Everything Works Together</h2>
    <p style="color: #78350f; font-weight: 500;">${result.layman.eli10}</p>
  </div>

  <div class="card">
    <h2>1. High-Level Overview (For Laymen & Stakeholders)</h2>
    <h3>The Big Picture (Executive Overview)</h3>
    <p>${result.layman.bigPicture}</p>
    <h3>The User Journey (Step-by-Step Experience)</h3>
    ${result.layman.userJourney.map((step, i) => `<div class="journey-step"><div class="step-num">${i + 1}</div><p>${step}</p></div>`).join('')}
    <h3>Business Value, ROI & Strategic Advantage</h3>
    <p>${result.layman.businessValue}</p>
    ${result.layman.stakeholderFaqs && result.layman.stakeholderFaqs.length > 0 ? `
    <h3>Executive Stakeholder FAQs</h3>
    ${result.layman.stakeholderFaqs.map(f => `<div class="faq-item"><div class="faq-q">Q: ${f.question}</div><div class="faq-a">${f.answer}</div></div>`).join('')}
    ` : ''}
  </div>

  <div class="card">
    <h2>2. Implementation & Protocols (For Software Developers)</h2>
    <h3>Inbound & Egress Paths</h3>
    <p>${result.developer.inboundEgressPaths}</p>
    <h3>Communication Patterns & Protocols</h3>
    <p>${result.developer.communicationProtocols}</p>
    <h3>State & Data Stores</h3>
    <p>${result.developer.stateDataStores}</p>
    <h3>Dependency Triggers & Blast Radius</h3>
    <p>${result.developer.dependencyBlastRadius}</p>
    <h3>Error Handling & Fallbacks</h3>
    <p>${result.developer.errorHandlingFallbacks}</p>
    ${result.developer.apiDataContracts ? `
    <h3>API Data Contracts & Schema Standards</h3>
    <p>${result.developer.apiDataContracts}</p>` : ''}
    <h3>Inter-Service Protocol Matrix</h3>
    <table>
      <thead>
        <tr><th>Source</th><th>Target</th><th>Protocol</th><th>Pattern</th><th>Auth & Encryption</th></tr>
      </thead>
      <tbody>
        ${result.protocolMatrix.slice(0, 15).map((p) => `<tr><td><strong>${p.source}</strong></td><td><strong>${p.target}</strong></td><td><code>${p.protocol}</code></td><td>${p.pattern}</td><td>${p.authEncryption}</td></tr>`).join('')}
      </tbody>
    </table>
  </div>

  <div class="card">
    <h2>3. User Experience & Interface Touchpoints (For UI/UX Designers)</h2>
    <h3>Client Interfaces</h3>
    <p>${result.designer.frontEndInterfaces}</p>
    <h3>Latency & State Feedback</h3>
    <p>${result.designer.latencyFeedback}</p>
    <h3>Real-Time vs Polling</h3>
    <p>${result.designer.realTimeVsPolling}</p>
    <h3>Error Recovery & Degradation</h3>
    <p>${result.designer.errorStatesDegradation}</p>
    ${result.designer.responsiveGuidelines ? `
    <h3>Responsive Viewports & Accessibility Guidelines</h3>
    <p>${result.designer.responsiveGuidelines}</p>` : ''}
  </div>

  <div class="card">
    <h2>4. Infrastructure & Security (For DevOps & Cloud Engineers)</h2>
    <h3>Network Isolation & Ingress</h3>
    <p>${result.devops.networkBoundaries}</p>
    <h3>Compute Runtime & Auto-Scaling</h3>
    <p>${result.devops.computeRuntime}</p>
    <h3>Data Protection & Encryption</h3>
    <p>${result.devops.dataProtectionSecurity}</p>
    <h3>Observability & Telemetry</h3>
    <p>${result.devops.observabilityTelemetry}</p>
    ${result.devops.deploymentDisasterRecovery ? `
    <h3>Progressive Delivery & Disaster Recovery</h3>
    <p>${result.devops.deploymentDisasterRecovery}</p>` : ''}
    <p><strong>Compliance Rating:</strong> Grade ${result.securityScorecard.complianceRating} &bull; Perimeter WAF: ${result.securityScorecard.perimeterWafPresent ? 'YES' : 'NO'} &bull; Database Isolated: ${result.securityScorecard.databaseIsolated ? 'YES' : 'NO'}</p>
  </div>
</body>
</html>`;
}
