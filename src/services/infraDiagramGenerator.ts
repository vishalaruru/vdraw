import { extractTopologyFromXml, ParsedTopologyNode } from './architectureAuditor';
import { analyzeArchitectureTopology } from './architectureExplainer';
import { resolveApiCredentials, buildGeminiUrlAndHeaders } from './apiKeyService';
import { sanitizeAndHealXml, isXmlWellFormed, replaceGenericBoxesWithAwsStencils, ensureLabelsBelowIcons } from './xmlSanitizer';

export type InfraCloudProvider = 'AWS' | 'GCP' | 'Azure' | 'Kubernetes';

export type InfraPattern = 'multi-az-vpc' | 'serverless' | 'hybrid-k8s';

export interface GenerateInfraOptions {
  provider?: InfraCloudProvider;
  pattern?: InfraPattern;
  region?: string;
  customPrompt?: string;
  apiKey?: string;
}

export interface GenerateInfraResult {
  xml: string;
  title: string;
  provider: InfraCloudProvider;
  pattern: InfraPattern;
  region: string;
  summary: string;
  componentCount: number;
  subnetCount: number;
  isAiEnhanced: boolean;
}

interface StencilMapping {
  style: string;
  width: number;
  height: number;
  labelPrefix?: string;
}

const AWS_ICON_BASE =
  'sketch=0;outlineConnect=0;fontColor=#232F3E;gradientColor=none;fillColor=#232F3E;strokeColor=none;dashed=0;verticalLabelPosition=bottom;verticalAlign=top;align=center;html=1;fontSize=11;fontStyle=0;aspect=fixed;shape=mxgraph.aws4.resourceIcon;';

const AWS_STENCILS: Record<string, StencilMapping> = {
  dns: {
    style: `${AWS_ICON_BASE}resIcon=mxgraph.aws4.route_53;`,
    width: 50,
    height: 50,
  },
  cdn: {
    style: `${AWS_ICON_BASE}resIcon=mxgraph.aws4.cloudfront;`,
    width: 50,
    height: 50,
  },
  waf: {
    style: `${AWS_ICON_BASE}resIcon=mxgraph.aws4.waf;`,
    width: 50,
    height: 50,
  },
  gateway: {
    style: `${AWS_ICON_BASE}resIcon=mxgraph.aws4.api_gateway;`,
    width: 50,
    height: 50,
  },
  alb: {
    style: `${AWS_ICON_BASE}resIcon=mxgraph.aws4.elastic_load_balancing;`,
    width: 50,
    height: 50,
  },
  compute: {
    style: `${AWS_ICON_BASE}resIcon=mxgraph.aws4.ecs;`,
    width: 50,
    height: 50,
  },
  ecs: {
    style: `${AWS_ICON_BASE}resIcon=mxgraph.aws4.ecs;`,
    width: 50,
    height: 50,
  },
  lambda: {
    style: `${AWS_ICON_BASE}resIcon=mxgraph.aws4.lambda;`,
    width: 50,
    height: 50,
  },
  kafka: {
    style: `${AWS_ICON_BASE}resIcon=mxgraph.aws4.managed_streaming_for_kafka;`,
    width: 50,
    height: 50,
  },
  sns: {
    style: `${AWS_ICON_BASE}resIcon=mxgraph.aws4.sns;`,
    width: 50,
    height: 50,
  },
  database_relational: {
    style: `${AWS_ICON_BASE}resIcon=mxgraph.aws4.rds;`,
    width: 50,
    height: 50,
  },
  database_nosql: {
    style: `${AWS_ICON_BASE}resIcon=mxgraph.aws4.dynamodb;`,
    width: 50,
    height: 50,
  },
  cache: {
    style: `${AWS_ICON_BASE}resIcon=mxgraph.aws4.elasticache;`,
    width: 50,
    height: 50,
  },
  analytics: {
    style: `${AWS_ICON_BASE}resIcon=mxgraph.aws4.redshift;`,
    width: 50,
    height: 50,
  },
  saas: {
    style: `${AWS_ICON_BASE}resIcon=mxgraph.aws4.appflow;`,
    width: 50,
    height: 50,
  },
  queue: {
    style: `${AWS_ICON_BASE}resIcon=mxgraph.aws4.sqs;`,
    width: 50,
    height: 50,
  },
  dlq: {
    style: `${AWS_ICON_BASE}resIcon=mxgraph.aws4.sqs;`,
    width: 50,
    height: 50,
  },
  storage: {
    style: `${AWS_ICON_BASE}resIcon=mxgraph.aws4.s3;`,
    width: 50,
    height: 50,
  },
  telemetry: {
    style: `${AWS_ICON_BASE}resIcon=mxgraph.aws4.cloudwatch_2;`,
    width: 50,
    height: 50,
  },
  auth: {
    style: `${AWS_ICON_BASE}resIcon=mxgraph.aws4.cognito;`,
    width: 50,
    height: 50,
  },
  client: {
    style: `${AWS_ICON_BASE}resIcon=mxgraph.aws4.workspaces_thin_client;`,
    width: 50,
    height: 50,
  },
};

const GCP_STENCILS: Record<string, StencilMapping> = {
  dns: { style: 'shape=mxgraph.gcp2.cloud_dns;fillColor=#4285F4;strokeColor=none;verticalLabelPosition=bottom;verticalAlign=top;align=center;html=1;spacingTop=6;', width: 50, height: 50 },
  cdn: { style: 'shape=mxgraph.gcp2.cloud_cdn;fillColor=#4285F4;strokeColor=none;verticalLabelPosition=bottom;verticalAlign=top;align=center;html=1;spacingTop=6;', width: 50, height: 50 },
  waf: { style: 'shape=mxgraph.gcp2.cloud_armor;fillColor=#4285F4;strokeColor=none;verticalLabelPosition=bottom;verticalAlign=top;align=center;html=1;spacingTop=6;', width: 50, height: 50 },
  gateway: { style: 'shape=mxgraph.gcp2.api_gateway;fillColor=#4285F4;strokeColor=none;verticalLabelPosition=bottom;verticalAlign=top;align=center;html=1;spacingTop=6;', width: 50, height: 50 },
  alb: { style: 'shape=mxgraph.gcp2.cloud_load_balancing;fillColor=#4285F4;strokeColor=none;verticalLabelPosition=bottom;verticalAlign=top;align=center;html=1;spacingTop=6;', width: 50, height: 50 },
  compute: { style: 'shape=mxgraph.gcp2.google_kubernetes_engine;fillColor=#4285F4;strokeColor=none;verticalLabelPosition=bottom;verticalAlign=top;align=center;html=1;spacingTop=6;', width: 50, height: 50 },
  ecs: { style: 'shape=mxgraph.gcp2.cloud_run;fillColor=#4285F4;strokeColor=none;verticalLabelPosition=bottom;verticalAlign=top;align=center;html=1;spacingTop=6;', width: 50, height: 50 },
  lambda: { style: 'shape=mxgraph.gcp2.cloud_functions;fillColor=#4285F4;strokeColor=none;verticalLabelPosition=bottom;verticalAlign=top;align=center;html=1;spacingTop=6;', width: 50, height: 50 },
  kafka: { style: 'shape=mxgraph.gcp2.cloud_pubsub;fillColor=#4285F4;strokeColor=none;verticalLabelPosition=bottom;verticalAlign=top;align=center;html=1;spacingTop=6;', width: 50, height: 50 },
  sns: { style: 'shape=mxgraph.gcp2.cloud_pubsub;fillColor=#4285F4;strokeColor=none;verticalLabelPosition=bottom;verticalAlign=top;align=center;html=1;spacingTop=6;', width: 50, height: 50 },
  database_relational: { style: 'shape=mxgraph.gcp2.cloud_sql;fillColor=#4285F4;strokeColor=none;verticalLabelPosition=bottom;verticalAlign=top;align=center;html=1;spacingTop=6;', width: 50, height: 50 },
  database_nosql: { style: 'shape=mxgraph.gcp2.cloud_firestore;fillColor=#4285F4;strokeColor=none;verticalLabelPosition=bottom;verticalAlign=top;align=center;html=1;spacingTop=6;', width: 50, height: 50 },
  cache: { style: 'shape=mxgraph.gcp2.memorystore;fillColor=#4285F4;strokeColor=none;verticalLabelPosition=bottom;verticalAlign=top;align=center;html=1;spacingTop=6;', width: 50, height: 50 },
  analytics: { style: 'shape=mxgraph.gcp2.bigquery;fillColor=#4285F4;strokeColor=none;verticalLabelPosition=bottom;verticalAlign=top;align=center;html=1;spacingTop=6;', width: 50, height: 50 },
  saas: { style: 'shape=mxgraph.gcp2.integration_connectors;fillColor=#4285F4;strokeColor=none;verticalLabelPosition=bottom;verticalAlign=top;align=center;html=1;spacingTop=6;', width: 50, height: 50 },
  queue: { style: 'shape=mxgraph.gcp2.cloud_pubsub;fillColor=#4285F4;strokeColor=none;verticalLabelPosition=bottom;verticalAlign=top;align=center;html=1;spacingTop=6;', width: 50, height: 50 },
  storage: { style: 'shape=mxgraph.gcp2.cloud_storage;fillColor=#4285F4;strokeColor=none;verticalLabelPosition=bottom;verticalAlign=top;align=center;html=1;spacingTop=6;', width: 50, height: 50 },
  telemetry: { style: 'shape=mxgraph.gcp2.cloud_monitoring;fillColor=#4285F4;strokeColor=none;verticalLabelPosition=bottom;verticalAlign=top;align=center;html=1;spacingTop=6;', width: 50, height: 50 },
  client: { style: 'shape=mxgraph.gcp2.user;fillColor=#4285F4;strokeColor=none;verticalLabelPosition=bottom;verticalAlign=top;align=center;html=1;spacingTop=6;', width: 50, height: 50 },
};

const AZURE_STENCILS: Record<string, StencilMapping> = {
  dns: { style: 'shape=mxgraph.azure.dns;fillColor=#0078D4;strokeColor=none;verticalLabelPosition=bottom;verticalAlign=top;align=center;html=1;spacingTop=6;', width: 50, height: 50 },
  cdn: { style: 'shape=mxgraph.azure.content_delivery_network;fillColor=#0078D4;strokeColor=none;verticalLabelPosition=bottom;verticalAlign=top;align=center;html=1;spacingTop=6;', width: 50, height: 50 },
  waf: { style: 'shape=mxgraph.azure.web_app;fillColor=#0078D4;strokeColor=none;verticalLabelPosition=bottom;verticalAlign=top;align=center;html=1;spacingTop=6;', width: 50, height: 50 },
  gateway: { style: 'shape=mxgraph.azure.api_management;fillColor=#0078D4;strokeColor=none;verticalLabelPosition=bottom;verticalAlign=top;align=center;html=1;spacingTop=6;', width: 50, height: 50 },
  alb: { style: 'shape=mxgraph.azure.azure_load_balancer;fillColor=#0078D4;strokeColor=none;verticalLabelPosition=bottom;verticalAlign=top;align=center;html=1;spacingTop=6;', width: 50, height: 50 },
  compute: { style: 'shape=mxgraph.azure.aks;fillColor=#0078D4;strokeColor=none;verticalLabelPosition=bottom;verticalAlign=top;align=center;html=1;spacingTop=6;', width: 50, height: 50 },
  ecs: { style: 'shape=mxgraph.azure.container_instances;fillColor=#0078D4;strokeColor=none;verticalLabelPosition=bottom;verticalAlign=top;align=center;html=1;spacingTop=6;', width: 50, height: 50 },
  lambda: { style: 'shape=mxgraph.azure.function_apps;fillColor=#0078D4;strokeColor=none;verticalLabelPosition=bottom;verticalAlign=top;align=center;html=1;spacingTop=6;', width: 50, height: 50 },
  kafka: { style: 'shape=mxgraph.azure.event_hubs;fillColor=#0078D4;strokeColor=none;verticalLabelPosition=bottom;verticalAlign=top;align=center;html=1;spacingTop=6;', width: 50, height: 50 },
  sns: { style: 'shape=mxgraph.azure.event_grid;fillColor=#0078D4;strokeColor=none;verticalLabelPosition=bottom;verticalAlign=top;align=center;html=1;spacingTop=6;', width: 50, height: 50 },
  database_relational: { style: 'shape=mxgraph.azure.sql_database_sql_azure;fillColor=#0078D4;strokeColor=none;verticalLabelPosition=bottom;verticalAlign=top;align=center;html=1;spacingTop=6;', width: 50, height: 50 },
  database_nosql: { style: 'shape=mxgraph.azure.azure_cosmos_db;fillColor=#0078D4;strokeColor=none;verticalLabelPosition=bottom;verticalAlign=top;align=center;html=1;spacingTop=6;', width: 50, height: 50 },
  cache: { style: 'shape=mxgraph.azure.redis_cache;fillColor=#0078D4;strokeColor=none;verticalLabelPosition=bottom;verticalAlign=top;align=center;html=1;spacingTop=6;', width: 50, height: 50 },
  analytics: { style: 'shape=mxgraph.azure.azure_synapse_analytics;fillColor=#0078D4;strokeColor=none;verticalLabelPosition=bottom;verticalAlign=top;align=center;html=1;spacingTop=6;', width: 50, height: 50 },
  saas: { style: 'shape=mxgraph.azure.logic_apps;fillColor=#0078D4;strokeColor=none;verticalLabelPosition=bottom;verticalAlign=top;align=center;html=1;spacingTop=6;', width: 50, height: 50 },
  queue: { style: 'shape=mxgraph.azure.service_bus;fillColor=#0078D4;strokeColor=none;verticalLabelPosition=bottom;verticalAlign=top;align=center;html=1;spacingTop=6;', width: 50, height: 50 },
  storage: { style: 'shape=mxgraph.azure.storage_blob;fillColor=#0078D4;strokeColor=none;verticalLabelPosition=bottom;verticalAlign=top;align=center;html=1;spacingTop=6;', width: 50, height: 50 },
  telemetry: { style: 'shape=mxgraph.azure.application_insights;fillColor=#0078D4;strokeColor=none;verticalLabelPosition=bottom;verticalAlign=top;align=center;html=1;spacingTop=6;', width: 50, height: 50 },
  client: { style: 'shape=mxgraph.azure.user;fillColor=#0078D4;strokeColor=none;verticalLabelPosition=bottom;verticalAlign=top;align=center;html=1;spacingTop=6;', width: 50, height: 50 },
};

const K8S_STENCILS: Record<string, StencilMapping> = {
  dns: { style: 'shape=mxgraph.kubernetes.dns;fillColor=#326CE5;strokeColor=none;verticalLabelPosition=bottom;verticalAlign=top;align=center;html=1;spacingTop=6;', width: 50, height: 50 },
  gateway: { style: 'shape=mxgraph.kubernetes.ing;fillColor=#326CE5;strokeColor=none;verticalLabelPosition=bottom;verticalAlign=top;align=center;html=1;spacingTop=6;', width: 50, height: 50 },
  alb: { style: 'shape=mxgraph.kubernetes.svc;fillColor=#326CE5;strokeColor=none;verticalLabelPosition=bottom;verticalAlign=top;align=center;html=1;spacingTop=6;', width: 50, height: 50 },
  compute: { style: 'shape=mxgraph.kubernetes.deploy;fillColor=#326CE5;strokeColor=none;verticalLabelPosition=bottom;verticalAlign=top;align=center;html=1;spacingTop=6;', width: 50, height: 50 },
  ecs: { style: 'shape=mxgraph.kubernetes.deploy;fillColor=#326CE5;strokeColor=none;verticalLabelPosition=bottom;verticalAlign=top;align=center;html=1;spacingTop=6;', width: 50, height: 50 },
  lambda: { style: 'shape=mxgraph.kubernetes.cronjob;fillColor=#326CE5;strokeColor=none;verticalLabelPosition=bottom;verticalAlign=top;align=center;html=1;spacingTop=6;', width: 50, height: 50 },
  database_relational: { style: 'shape=mxgraph.kubernetes.statefulset;fillColor=#326CE5;strokeColor=none;verticalLabelPosition=bottom;verticalAlign=top;align=center;html=1;spacingTop=6;', width: 50, height: 50 },
  database_nosql: { style: 'shape=mxgraph.kubernetes.vol;fillColor=#326CE5;strokeColor=none;verticalLabelPosition=bottom;verticalAlign=top;align=center;html=1;spacingTop=6;', width: 50, height: 50 },
  cache: { style: 'shape=mxgraph.kubernetes.pod;fillColor=#326CE5;strokeColor=none;verticalLabelPosition=bottom;verticalAlign=top;align=center;html=1;spacingTop=6;', width: 50, height: 50 },
  queue: { style: 'shape=mxgraph.kubernetes.job;fillColor=#326CE5;strokeColor=none;verticalLabelPosition=bottom;verticalAlign=top;align=center;html=1;spacingTop=6;', width: 50, height: 50 },
  storage: { style: 'shape=mxgraph.kubernetes.pv;fillColor=#326CE5;strokeColor=none;verticalLabelPosition=bottom;verticalAlign=top;align=center;html=1;spacingTop=6;', width: 50, height: 50 },
  client: { style: 'shape=mxgraph.kubernetes.user;fillColor=#326CE5;strokeColor=none;verticalLabelPosition=bottom;verticalAlign=top;align=center;html=1;spacingTop=6;', width: 50, height: 50 },
};

function getStencil(
  role: string,
  provider: InfraCloudProvider
): StencilMapping {
  const dictionary =
    provider === 'AWS'
      ? AWS_STENCILS
      : provider === 'GCP'
      ? GCP_STENCILS
      : provider === 'Azure'
      ? AZURE_STENCILS
      : K8S_STENCILS;

  return dictionary[role] || dictionary['compute'] || AWS_STENCILS['compute'];
}

export function classifyNodeInfraRole(n: ParsedTopologyNode): string {
  const l = n.label.toLowerCase();
  const t = (n.type || '').toLowerCase();

  // DNS & Perimeter
  if (l.includes('route53') || l.includes('route 53') || l.includes('dns')) return 'dns';
  if (l.includes('cloudfront') || l.includes('cdn') || l.includes('akamai')) return 'cdn';
  if (l.includes('waf') || l.includes('shield') || l.includes('firewall') || l.includes('armor')) return 'waf';

  // Ingress Gateways & Load Balancers
  if (l.includes('api gateway') || l.includes('apigateway') || l.includes('api_gateway') || l.includes('kong') || l.includes('gateway')) return 'gateway';
  if (l.includes('alb') || l.includes('nlb') || l.includes('balancer') || l.includes('load balancer')) return 'alb';

  // Databases & Stores (Must check before generic compute terms)
  if (l.includes('redis') || l.includes('elasticache') || l.includes('memcached') || t === 'cache') return 'cache';
  if (
    l.includes('dynamo') ||
    l.includes('nosql') ||
    l.includes('documentdb') ||
    l.includes('cassandra') ||
    l.includes('template store') ||
    l.includes('user targeting') ||
    l.includes('personalized offers')
  ) {
    return 'database_nosql';
  }
  if (
    l.includes('postgres') ||
    l.includes('aurora') ||
    l.includes('mysql') ||
    l.includes('rds') ||
    l.includes('sql') ||
    t === 'database'
  ) {
    return 'database_relational';
  }

  // Analytics & Data Warehouse
  if (
    l.includes('snowflake') ||
    l.includes('redshift') ||
    l.includes('warehouse') ||
    l.includes('analytics') ||
    l.includes('clickhouse') ||
    l.includes('bigquery') ||
    l.includes('athena') ||
    l.includes('databricks')
  ) {
    return 'analytics';
  }

  // S3 Storage
  if (l.includes('s3') || l.includes('bucket') || l.includes('blob') || l.includes('storage') || t === 'object_storage') return 'storage';

  // Kafka / MSK Streaming
  if (
    l.includes('kafka') ||
    l.includes('msk') ||
    l.includes('kinesis') ||
    l.includes('event stream') ||
    l.includes('eventstream') ||
    l.includes('offer targeting')
  ) {
    return 'kafka';
  }

  // SNS Topics
  if (l.includes('sns') || l.includes('topic') || l.includes('notification') || l.includes('billing')) {
    return 'sns';
  }

  // SQS & DLQ
  if (l.includes('dlq') || l.includes('dead letter') || l.includes('dead-letter')) return 'dlq';
  if (l.includes('sqs') || l.includes('queue') || l.includes('rabbit') || l.includes('eventbridge') || t === 'queue') return 'queue';

  // External SaaS & Billing Integration (Evergent, Stripe, etc.)
  if (
    l.includes('evergent') ||
    l.includes('stripe') ||
    l.includes('saas') ||
    l.includes('partner') ||
    l.includes('salesforce') ||
    l.includes('external') ||
    l.includes('third party') ||
    l.includes('third-party')
  ) {
    return 'saas';
  }

  // Serverless Lambda Functions
  if (
    l.includes('lambda') ||
    l.includes('serverless') ||
    l.includes('function') ||
    l.includes('handler') ||
    l.includes('trigger') ||
    l.includes('bioffer') ||
    l.includes('fetch offer') ||
    (l.includes('personaliz') && !l.includes('dynamo') && !l.includes('store') && !l.includes('db')) ||
    t === 'lambda' ||
    t === 'serverless'
  ) {
    return 'lambda';
  }
  if (l.includes('s3') || l.includes('bucket') || l.includes('blob') || l.includes('storage') || t === 'object_storage') return 'storage';

  // Telemetry & Monitoring
  if (l.includes('cloudwatch') || l.includes('datadog') || l.includes('prometheus') || l.includes('grafana') || t === 'telemetry') return 'telemetry';

  // Auth & Identity
  if (l.includes('cognito') || l.includes('auth') || l.includes('okta') || l.includes('iam') || t === 'auth') return 'auth';

  // Frontend Clients
  if (
    l.includes('client') ||
    l.includes('user') ||
    l.includes('browser') ||
    l.includes('mobile') ||
    l.includes('app') ||
    l.includes('web') ||
    l.includes('ios') ||
    l.includes('android') ||
    l.includes('html5') ||
    l.includes('fe -') ||
    l.includes('frontend') ||
    t === 'client'
  ) {
    return 'client';
  }

  // Default Backend Containers
  return 'ecs';
}

function escapeXml(unsafe: string): string {
  return unsafe
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/**
 * Deterministically constructs a production-grade Cloud Infrastructure Diagram in Draw.io XML
 * using the extracted semantic topology from Explain Architecture as reference.
 */
export function compileDeterministicInfraDiagram(
  sourceXml: string,
  options?: GenerateInfraOptions
): GenerateInfraResult {
  const topology = extractTopologyFromXml(sourceXml);
  const analysis = analyzeArchitectureTopology(sourceXml);
  const provider = options?.provider || 'AWS';
  const pattern = options?.pattern || 'multi-az-vpc';
  const region = options?.region || (provider === 'AWS' ? 'eu-west-1' : provider === 'GCP' ? 'europe-west1' : 'westeurope');

  // Filter active nodes
  const activeNodes = topology.nodes.filter(
    (n) => !n.isContainer && n.label.trim().length > 0
  );
  const displayNodes = activeNodes.length > 0 ? activeNodes : topology.nodes;

  // Title calculation
  const baseTitle = displayNodes[0]?.label?.replace(/[^a-zA-Z0-9 ]/g, '') || 'Enterprise Platform';
  const title = `${provider} Infrastructure: ${baseTitle} (${region})`;

  // Categorize nodes into infrastructure tiers
  const externalClients: ParsedTopologyNode[] = [];
  const lambdaNodes: ParsedTopologyNode[] = [];
  const ecsNodes: ParsedTopologyNode[] = [];
  const kafkaNodes: ParsedTopologyNode[] = [];
  const snsNodes: ParsedTopologyNode[] = [];
  const queueNodes: ParsedTopologyNode[] = [];
  const saasNodes: ParsedTopologyNode[] = [];
  const dbNodes: ParsedTopologyNode[] = [];
  const storageNodes: ParsedTopologyNode[] = [];

  displayNodes.forEach((node) => {
    const role = classifyNodeInfraRole(node);

    if (role === 'client') {
      externalClients.push(node);
    } else if (role === 'lambda') {
      lambdaNodes.push(node);
    } else if (role === 'kafka') {
      kafkaNodes.push(node);
    } else if (role === 'sns') {
      snsNodes.push(node);
    } else if (role === 'queue' || role === 'dlq') {
      queueNodes.push(node);
    } else if (role === 'saas') {
      saasNodes.push(node);
    } else if (role === 'database_relational' || role === 'database_nosql' || role === 'cache' || role === 'analytics') {
      dbNodes.push(node);
    } else if (role === 'storage' || role === 'telemetry') {
      storageNodes.push(node);
    } else if (role !== 'dns' && role !== 'cdn' && role !== 'waf' && role !== 'gateway' && role !== 'alb') {
      ecsNodes.push(node);
    }
  });

  // Ensure default client if none detected
  if (externalClients.length === 0) {
    externalClients.push({
      id: 'client_fe',
      label: 'Clients (Web / iOS / Android)',
      type: 'client',
    });
  }

  // Ensure at least one service exists
  if (lambdaNodes.length === 0 && ecsNodes.length === 0) {
    ecsNodes.push({
      id: 'backend_core',
      label: 'Core Application Service',
      type: 'service',
    });
  }

  let nextCellId = 200;
  const getCellId = () => `c_${nextCellId++}`;
  const nodeCellIdMap = new Map<string, string>();
  let xmlCells = '';

  // 1. Root Cells (0 and 1)
  xmlCells += `  <mxCell id="0" />\n  <mxCell id="1" parent="0" />\n`;

  // 2. External Clients (Outside Cloud Boundary, left side)
  const clientX = 40;
  const clientY = 240;
  let firstClientId = '';
  externalClients.forEach((client, idx) => {
    const cid = getCellId();
    if (idx === 0) firstClientId = cid;
    nodeCellIdMap.set(client.id, cid);
    nodeCellIdMap.set(client.label, cid);
    const stencil = getStencil('client', provider);

    xmlCells += `  <mxCell id="${cid}" value="${escapeXml(client.label)}" style="${stencil.style}" vertex="1" parent="1">
    <mxGeometry x="${clientX}" y="${clientY + idx * 110}" width="${stencil.width}" height="${stencil.height}" as="geometry" />
  </mxCell>\n`;
  });

  // 3. Cloud Region Boundary Container
  const cloudId = getCellId();
  const cloudTitle = `${provider} Cloud Region (${region})`;
  xmlCells += `  <mxCell id="${cloudId}" value="${escapeXml(cloudTitle)}" style="verticalAlign=top;align=left;spacingLeft=30;fontStyle=1;fontSize=13;fontFamily=Helvetica;strokeColor=#232F3E;fillColor=none;strokeWidth=2;dashed=0;whiteSpace=wrap;html=1;" vertex="1" parent="1">
    <mxGeometry x="230" y="40" width="1860" height="1060" as="geometry" />
  </mxCell>\n`;

  // 4. Edge Perimeter (Route 53, CloudFront, WAF)
  const edgeContainerId = getCellId();
  xmlCells += `  <mxCell id="${edgeContainerId}" value="Edge Services &amp; Global Acceleration" style="verticalAlign=top;align=left;spacingLeft=15;fontStyle=1;fontSize=11;strokeColor=#8C4FFF;fillColor=none;dashed=1;whiteSpace=wrap;html=1;" vertex="1" parent="1">
    <mxGeometry x="270" y="75" width="1780" height="110" as="geometry" />
  </mxCell>\n`;

  // Place Route 53
  const route53Id = getCellId();
  const r53Stencil = getStencil('dns', provider);
  xmlCells += `  <mxCell id="${route53Id}" value="Amazon Route 53 (DNS)" style="${r53Stencil.style}" vertex="1" parent="1">
    <mxGeometry x="340" y="105" width="${r53Stencil.width}" height="${r53Stencil.height}" as="geometry" />
  </mxCell>\n`;

  // Place CloudFront
  const cloudfrontId = getCellId();
  const cfStencil = getStencil('cdn', provider);
  xmlCells += `  <mxCell id="${cloudfrontId}" value="Amazon CloudFront (CDN)" style="${cfStencil.style}" vertex="1" parent="1">
    <mxGeometry x="580" y="105" width="${cfStencil.width}" height="${cfStencil.height}" as="geometry" />
  </mxCell>\n`;

  // Place AWS WAF
  const wafId = getCellId();
  const wafStencil = getStencil('waf', provider);
  xmlCells += `  <mxCell id="${wafId}" value="AWS WAF &amp; Shield" style="${wafStencil.style}" vertex="1" parent="1">
    <mxGeometry x="820" y="105" width="${wafStencil.width}" height="${wafStencil.height}" as="geometry" />
  </mxCell>\n`;

  // 5. VPC Container (10.0.0.0/16)
  const vpcId = getCellId();
  const vpcTitle = `Production VPC (10.0.0.0/16) - Multi-AZ Security Perimeter`;
  xmlCells += `  <mxCell id="${vpcId}" value="${escapeXml(vpcTitle)}" style="verticalAlign=top;align=left;spacingLeft=20;fontStyle=1;fontSize=12;strokeColor=#0073BB;fillColor=none;dashed=1;strokeWidth=1.5;whiteSpace=wrap;html=1;" vertex="1" parent="1">
    <mxGeometry x="270" y="210" width="1780" height="860" as="geometry" />
  </mxCell>\n`;

  // 6. Public Ingress Subnet Tier (10.0.1.0/24)
  const pubSubnetId = getCellId();
  xmlCells += `  <mxCell id="${pubSubnetId}" value="Public Ingress Subnet (10.0.1.0/24) - API Gateway, Load Balancer &amp; NAT" style="verticalAlign=top;align=left;spacingLeft=15;fontStyle=1;fontSize=11;strokeColor=#248814;fillColor=#F2FBF0;opacity=45;dashed=1;whiteSpace=wrap;html=1;" vertex="1" parent="1">
    <mxGeometry x="310" y="245" width="1700" height="120" as="geometry" />
  </mxCell>\n`;

  // Internet Gateway & NAT
  const igwId = getCellId();
  xmlCells += `  <mxCell id="${igwId}" value="Internet Gateway &amp; NAT" style="shape=mxgraph.aws4.internet_gateway;fillColor=#248814;strokeColor=none;verticalLabelPosition=bottom;verticalAlign=top;align=center;html=1;spacingTop=6;fontFamily=Helvetica;fontSize=11;fontColor=#232F3E;" vertex="1" parent="1">
    <mxGeometry x="350" y="275" width="50" height="50" as="geometry" />
  </mxCell>\n`;

  // Conditional Ingress: API Gateway (if Lambda exists)
  let apiGatewayId = '';
  if (lambdaNodes.length > 0) {
    apiGatewayId = getCellId();
    const gwStencil = getStencil('gateway', provider);
    xmlCells += `  <mxCell id="${apiGatewayId}" value="Amazon API Gateway (REST)" style="${gwStencil.style}" vertex="1" parent="1">
    <mxGeometry x="580" y="275" width="${gwStencil.width}" height="${gwStencil.height}" as="geometry" />
  </mxCell>\n`;
  }

  // Conditional Ingress: ALB (if ECS exists)
  let albId = '';
  if (ecsNodes.length > 0) {
    albId = getCellId();
    const albStencil = getStencil('alb', provider);
    xmlCells += `  <mxCell id="${albId}" value="Application Load Balancer (ALB)" style="${albStencil.style}" vertex="1" parent="1">
    <mxGeometry x="880" y="275" width="${albStencil.width}" height="${albStencil.height}" as="geometry" />
  </mxCell>\n`;
  }

  // Observability: CloudWatch in Public/Management tier
  const cwId = getCellId();
  const cwStencil = getStencil('telemetry', provider);
  xmlCells += `  <mxCell id="${cwId}" value="Amazon CloudWatch &amp; X-Ray" style="${cwStencil.style}" vertex="1" parent="1">
    <mxGeometry x="1560" y="275" width="${cwStencil.width}" height="${cwStencil.height}" as="geometry" />
  </mxCell>\n`;

  // 7. Private Application Subnet (Multi-AZ 10.0.10.0/24)
  const privSubnetId = getCellId();
  xmlCells += `  <mxCell id="${privSubnetId}" value="Private Application Subnet (Multi-AZ: 10.0.10.0/24 &amp; 10.0.11.0/24) - Compute &amp; Event Stream" style="verticalAlign=top;align=left;spacingLeft=15;fontStyle=1;fontSize=11;strokeColor=#0073BB;fillColor=#EEF6FC;opacity=45;dashed=1;whiteSpace=wrap;html=1;" vertex="1" parent="1">
    <mxGeometry x="310" y="390" width="1700" height="310" as="geometry" />
  </mxCell>\n`;

  // Row 1: Lambda Functions & ECS Services (y=430)
  const firstLambdaIdList: string[] = [];
  lambdaNodes.forEach((node, idx) => {
    const lid = getCellId();
    nodeCellIdMap.set(node.id, lid);
    nodeCellIdMap.set(node.label, lid);
    firstLambdaIdList.push(lid);
    const stencil = getStencil('lambda', provider);
    const xPos = 350 + idx * 190;

    xmlCells += `  <mxCell id="${lid}" value="${escapeXml(node.label)}" style="${stencil.style}" vertex="1" parent="1">
    <mxGeometry x="${xPos}" y="430" width="${stencil.width}" height="${stencil.height}" as="geometry" />
  </mxCell>\n`;
  });

  const firstEcsIdList: string[] = [];
  const ecsStartX = 350 + lambdaNodes.length * 190 + (lambdaNodes.length > 0 ? 50 : 0);
  ecsNodes.forEach((node, idx) => {
    const eid = getCellId();
    nodeCellIdMap.set(node.id, eid);
    nodeCellIdMap.set(node.label, eid);
    firstEcsIdList.push(eid);
    const stencil = getStencil('ecs', provider);
    const xPos = ecsStartX + idx * 210;

    xmlCells += `  <mxCell id="${eid}" value="${escapeXml(node.label)}" style="${stencil.style}" vertex="1" parent="1">
    <mxGeometry x="${xPos}" y="430" width="${stencil.width}" height="${stencil.height}" as="geometry" />
  </mxCell>\n`;
  });

  // Row 2: Event Streaming, Messaging & SaaS (y=570)
  let row2X = 350;

  // Amazon MSK (Kafka)
  const kafkaIdList: string[] = [];
  kafkaNodes.forEach((node) => {
    const kid = getCellId();
    nodeCellIdMap.set(node.id, kid);
    nodeCellIdMap.set(node.label, kid);
    kafkaIdList.push(kid);
    const stencil = getStencil('kafka', provider);

    xmlCells += `  <mxCell id="${kid}" value="${escapeXml(node.label)}" style="${stencil.style}" vertex="1" parent="1">
    <mxGeometry x="${row2X}" y="570" width="${stencil.width}" height="${stencil.height}" as="geometry" />
  </mxCell>\n`;
    row2X += 240;
  });

  // Amazon SNS
  const snsIdList: string[] = [];
  snsNodes.forEach((node) => {
    const sid = getCellId();
    nodeCellIdMap.set(node.id, sid);
    nodeCellIdMap.set(node.label, sid);
    snsIdList.push(sid);
    const stencil = getStencil('sns', provider);

    xmlCells += `  <mxCell id="${sid}" value="${escapeXml(node.label)}" style="${stencil.style}" vertex="1" parent="1">
    <mxGeometry x="${row2X}" y="570" width="${stencil.width}" height="${stencil.height}" as="geometry" />
  </mxCell>\n`;
    row2X += 240;
  });

  // External SaaS (Evergent, Stripe) via AppFlow / PrivateLink
  const saasIdList: string[] = [];
  saasNodes.forEach((node) => {
    const said = getCellId();
    nodeCellIdMap.set(node.id, said);
    nodeCellIdMap.set(node.label, said);
    saasIdList.push(said);
    const stencil = getStencil('saas', provider);

    xmlCells += `  <mxCell id="${said}" value="${escapeXml(node.label)} (PrivateLink)" style="${stencil.style}" vertex="1" parent="1">
    <mxGeometry x="${row2X}" y="570" width="${stencil.width}" height="${stencil.height}" as="geometry" />
  </mxCell>\n`;
    row2X += 260;
  });

  // SQS / DLQ
  queueNodes.forEach((node) => {
    const qid = getCellId();
    nodeCellIdMap.set(node.id, qid);
    nodeCellIdMap.set(node.label, qid);
    const isDlq = node.label.toLowerCase().includes('dlq') || node.label.toLowerCase().includes('dead');
    const stencil = getStencil(isDlq ? 'dlq' : 'queue', provider);

    xmlCells += `  <mxCell id="${qid}" value="${escapeXml(node.label)}" style="${stencil.style}" vertex="1" parent="1">
    <mxGeometry x="${row2X}" y="570" width="${stencil.width}" height="${stencil.height}" as="geometry" />
  </mxCell>\n`;
    row2X += 220;
  });

  // 8. Isolated Database Subnet (Multi-AZ 10.0.20.0/24)
  const dbSubnetId = getCellId();
  xmlCells += `  <mxCell id="${dbSubnetId}" value="Isolated Database Subnet (Multi-AZ: 10.0.20.0/24 &amp; 10.0.21.0/24) - Data Persistence Tier" style="verticalAlign=top;align=left;spacingLeft=15;fontStyle=1;fontSize=11;strokeColor=#2E27AD;fillColor=#F1F0FD;opacity=45;dashed=1;whiteSpace=wrap;html=1;" vertex="1" parent="1">
    <mxGeometry x="310" y="730" width="1700" height="170" as="geometry" />
  </mxCell>\n`;

  // Render Databases
  let dbX = 350;
  dbNodes.forEach((dbNode) => {
    const role = classifyNodeInfraRole(dbNode);
    const dbid1 = getCellId();
    nodeCellIdMap.set(dbNode.id, dbid1);
    nodeCellIdMap.set(dbNode.label, dbid1);
    const stencil = getStencil(role, provider);

    xmlCells += `  <mxCell id="${dbid1}" value="${escapeXml(dbNode.label)}" style="${stencil.style}" vertex="1" parent="1">
    <mxGeometry x="${dbX}" y="780" width="${stencil.width}" height="${stencil.height}" as="geometry" />
  </mxCell>\n`;

    // If relational database (RDS Aurora), generate Multi-AZ Standby with sync replication
    if (role === 'database_relational') {
      const dbid2 = getCellId();
      const standbyX = dbX + 220;
      xmlCells += `  <mxCell id="${dbid2}" value="${escapeXml(dbNode.label)} (Multi-AZ Standby)" style="${stencil.style};opacity=80;" vertex="1" parent="1">
    <mxGeometry x="${standbyX}" y="780" width="${stencil.width}" height="${stencil.height}" as="geometry" />
  </mxCell>\n`;

      const repEdgeId = getCellId();
      xmlCells += `  <mxCell id="${repEdgeId}" value="Multi-AZ Sync" style="edgeStyle=orthogonalEdgeStyle;rounded=1;dashed=1;strokeColor=#2E27AD;strokeWidth=1.5;fontColor=#2E27AD;fontSize=9;" edge="1" source="${dbid1}" target="${dbid2}" parent="1">
    <mxGeometry relative="1" as="geometry" />
  </mxCell>\n`;
      dbX += 260;
    }

    dbX += 260;
  });

  // 9. Storage / S3 Nodes
  storageNodes.forEach((sNode, idx) => {
    const sid = getCellId();
    nodeCellIdMap.set(sNode.id, sid);
    nodeCellIdMap.set(sNode.label, sid);
    const stencil = getStencil('storage', provider);

    xmlCells += `  <mxCell id="${sid}" value="${escapeXml(sNode.label)}" style="${stencil.style}" vertex="1" parent="1">
    <mxGeometry x="${dbX + idx * 220}" y="780" width="${stencil.width}" height="${stencil.height}" as="geometry" />
  </mxCell>\n`;
  });

  // 10. Ingress & Routing Connectors (Strict Production Patterns)
  // Step 1: External Client -> Route 53
  if (firstClientId) {
    const e1 = getCellId();
    xmlCells += `  <mxCell id="${e1}" value="1. DNS Query (Latency-based)" style="edgeStyle=orthogonalEdgeStyle;rounded=1;strokeColor=#8C4FFF;strokeWidth=2;fontColor=#8C4FFF;fontSize=10;" edge="1" source="${firstClientId}" target="${route53Id}" parent="1">
    <mxGeometry relative="1" as="geometry" />
  </mxCell>\n`;
  }

  // Step 2: Route 53 -> CloudFront (CDN)
  const e2 = getCellId();
  xmlCells += `  <mxCell id="${e2}" value="2. Resolve to Edge" style="edgeStyle=orthogonalEdgeStyle;rounded=1;strokeColor=#8C4FFF;strokeWidth=2;fontColor=#8C4FFF;fontSize=10;" edge="1" source="${route53Id}" target="${cloudfrontId}" parent="1">
    <mxGeometry relative="1" as="geometry" />
  </mxCell>\n`;

  // CloudFront -> WAF
  const eWaf = getCellId();
  xmlCells += `  <mxCell id="${eWaf}" value="Inspect L7 &amp; DDoS" style="edgeStyle=orthogonalEdgeStyle;rounded=1;strokeColor=#E7157B;strokeWidth=1.75;fontColor=#E7157B;fontSize=9;" edge="1" source="${cloudfrontId}" target="${wafId}" parent="1">
    <mxGeometry relative="1" as="geometry" />
  </mxCell>\n`;

  // Step 3 & 4 for Lambda: CloudFront -> API Gateway -> Lambda Functions
  if (apiGatewayId) {
    const eGw = getCellId();
    xmlCells += `  <mxCell id="${eGw}" value="3a. HTTPS REST Ingress" style="edgeStyle=orthogonalEdgeStyle;rounded=1;strokeColor=#E7157B;strokeWidth=2;fontColor=#E7157B;fontSize=10;" edge="1" source="${cloudfrontId}" target="${apiGatewayId}" parent="1">
    <mxGeometry relative="1" as="geometry" />
  </mxCell>\n`;

    firstLambdaIdList.forEach((lid, idx) => {
      const eLam = getCellId();
      xmlCells += `  <mxCell id="${eLam}" value="${idx === 0 ? '4a. Lambda Proxy (SigV4)' : ''}" style="edgeStyle=orthogonalEdgeStyle;rounded=1;strokeColor=#ED7100;strokeWidth=1.75;fontColor=#ED7100;fontSize=9;" edge="1" source="${apiGatewayId}" target="${lid}" parent="1">
    <mxGeometry relative="1" as="geometry" />
  </mxCell>\n`;
    });
  }

  // Step 3 & 4 for Containers: CloudFront -> ALB -> ECS Services
  if (albId) {
    const eAlb = getCellId();
    xmlCells += `  <mxCell id="${eAlb}" value="3b. HTTPS :443 Forward" style="edgeStyle=orthogonalEdgeStyle;rounded=1;strokeColor=#8C4FFF;strokeWidth=2;fontColor=#8C4FFF;fontSize=10;" edge="1" source="${cloudfrontId}" target="${albId}" parent="1">
    <mxGeometry relative="1" as="geometry" />
  </mxCell>\n`;

    firstEcsIdList.forEach((eid, idx) => {
      const eEcs = getCellId();
      xmlCells += `  <mxCell id="${eEcs}" value="${idx === 0 ? '4b. Target Group (HTTP/gRPC)' : ''}" style="edgeStyle=orthogonalEdgeStyle;rounded=1;strokeColor=#ED7100;strokeWidth=1.75;fontColor=#ED7100;fontSize=9;" edge="1" source="${albId}" target="${eid}" parent="1">
    <mxGeometry relative="1" as="geometry" />
  </mxCell>\n`;
    });
  }

  // Inter-tier Connectors: Compute -> Kafka (MSK)
  if (kafkaIdList.length > 0) {
    const producerId = firstLambdaIdList[0] || firstEcsIdList[0];
    if (producerId) {
      const eKafkaProd = getCellId();
      xmlCells += `  <mxCell id="${eKafkaProd}" value="Produce Event" style="edgeStyle=orthogonalEdgeStyle;rounded=1;strokeColor=#E7157B;strokeWidth=1.75;fontColor=#E7157B;fontSize=9;" edge="1" source="${producerId}" target="${kafkaIdList[0]}" parent="1">
    <mxGeometry relative="1" as="geometry" />
  </mxCell>\n`;
    }
    const consumerId = firstEcsIdList[firstEcsIdList.length - 1] || firstLambdaIdList[firstLambdaIdList.length - 1];
    if (consumerId && consumerId !== producerId) {
      const eKafkaCons = getCellId();
      xmlCells += `  <mxCell id="${eKafkaCons}" value="Consume Partition" style="edgeStyle=orthogonalEdgeStyle;rounded=1;strokeColor=#E7157B;strokeWidth=1.75;fontColor=#E7157B;fontSize=9;" edge="1" source="${kafkaIdList[0]}" target="${consumerId}" parent="1">
    <mxGeometry relative="1" as="geometry" />
  </mxCell>\n`;
    }
  }

  // Inter-tier Connectors: Compute -> SNS
  if (snsIdList.length > 0) {
    const publisherId = firstEcsIdList[0] || firstLambdaIdList[0];
    if (publisherId) {
      const eSns = getCellId();
      xmlCells += `  <mxCell id="${eSns}" value="Publish Notification" style="edgeStyle=orthogonalEdgeStyle;rounded=1;strokeColor=#E7157B;strokeWidth=1.75;fontColor=#E7157B;fontSize=9;" edge="1" source="${publisherId}" target="${snsIdList[0]}" parent="1">
    <mxGeometry relative="1" as="geometry" />
  </mxCell>\n`;
    }
  }

  // Inter-tier Connectors: Compute -> SaaS (AppFlow / PrivateLink)
  if (saasIdList.length > 0) {
    const compId = firstEcsIdList[0] || firstLambdaIdList[0];
    if (compId) {
      const eSaas = getCellId();
      xmlCells += `  <mxCell id="${eSaas}" value="PrivateLink / REST API :443" style="edgeStyle=orthogonalEdgeStyle;rounded=1;strokeColor=#8C4FFF;strokeWidth=1.75;fontColor=#8C4FFF;fontSize=9;" edge="1" source="${compId}" target="${saasIdList[0]}" parent="1">
    <mxGeometry relative="1" as="geometry" />
  </mxCell>\n`;
    }
  }

  // Inter-tier Connectors: Compute -> Databases
  if (dbNodes.length > 0) {
    dbNodes.forEach((dbNode) => {
      const targetId = nodeCellIdMap.get(dbNode.id);
      const role = classifyNodeInfraRole(dbNode);
      const sourceId = role === 'database_nosql'
        ? (firstLambdaIdList[0] || firstEcsIdList[0])
        : (firstEcsIdList[0] || firstLambdaIdList[0]);

      if (sourceId && targetId) {
        const eDb = getCellId();
        const label = role === 'database_nosql' ? 'IAM SigV4 (Gateway Endpoint)' : role === 'cache' ? 'Sub-ms Read/Write' : 'SQL :5432';
        xmlCells += `  <mxCell id="${eDb}" value="${label}" style="edgeStyle=orthogonalEdgeStyle;rounded=1;strokeColor=#3B48CC;strokeWidth=1.5;fontColor=#3B48CC;fontSize=9;" edge="1" source="${sourceId}" target="${targetId}" parent="1">
    <mxGeometry relative="1" as="geometry" />
  </mxCell>\n`;
      }
    });
  }

  // Preserve any semantic connections from source topology
  topology.edges.forEach((edge) => {
    const srcId = nodeCellIdMap.get(edge.source);
    const tgtId = nodeCellIdMap.get(edge.target);
    if (srcId && tgtId && srcId !== tgtId) {
      const edgeId = getCellId();
      let cleanLabel = edge.label ? edge.label.replace(/<[^>]*>/g, '').trim() : '';
      if (cleanLabel.length > 50) {
        cleanLabel = cleanLabel.slice(0, 47) + '...';
      }
      xmlCells += `  <mxCell id="${edgeId}" value="${escapeXml(cleanLabel)}" style="edgeStyle=orthogonalEdgeStyle;rounded=1;strokeColor=#64748B;strokeWidth=1.5;fontSize=9;fontColor=#475569;whiteSpace=wrap;labelBackgroundColor=#ffffff;labelBorderColor=none;" edge="1" source="${srcId}" target="${tgtId}" parent="1">
    <mxGeometry relative="1" as="geometry" />
  </mxCell>\n`;
    }
  });

  const fullXml = `<mxfile host="Electron" version="24.0.0">
  <diagram name="${escapeXml(title)}" id="infra_diagram_${Date.now()}">
    <mxGraphModel dx="1400" dy="900" grid="1" gridSize="10" guides="1" tooltips="1" connect="1" arrows="1" fold="1" page="1" pageScale="1" pageWidth="2400" pageHeight="1200" background="#FFFFFF" math="0" shadow="0">
      <root>
${xmlCells}      </root>
    </mxGraphModel>
  </diagram>
</mxfile>`;

  const totalComponents =
    externalClients.length +
    3 + // Route53, CloudFront, WAF
    (apiGatewayId ? 1 : 0) +
    (albId ? 1 : 0) +
    2 + // IGW & CloudWatch
    lambdaNodes.length +
    ecsNodes.length +
    kafkaNodes.length +
    snsNodes.length +
    saasNodes.length +
    queueNodes.length +
    dbNodes.length +
    storageNodes.length;

  const summary = `Generated production-ready ${provider} Cloud Infrastructure Diagram with ${totalComponents} verified AWS resources across 3 security tiers: Public Ingress Subnet (10.0.1.0/24), Private App Subnet (10.0.10.0/24 Multi-AZ), and Isolated Database Subnet (10.0.20.0/24). Ingress paths: Route 53 -> CloudFront/WAF -> API Gateway -> Lambda and ALB -> ECS. Messaging: Amazon MSK (Kafka) & Amazon SNS. Critical path: ${analysis.criticalPath.join(' -> ') || 'End-to-end'}.`;

  const safeXml = sanitizeAndHealXml(fullXml, true);

  return {
    xml: safeXml,
    title,
    provider,
    pattern,
    region,
    summary,
    componentCount: totalComponents,
    subnetCount: 3,
    isAiEnhanced: false,
  };
}

/**
 * AI-Augmented Infrastructure Generator (inspired by next-ai-draw-io).
 * If API credentials are configured, sends prompt to Gemini with specialized
 * Draw.io mxGraphModel XML rules, defaulting gracefully to deterministic compiler upon failure.
 */
export async function generateCloudInfraDiagram(
  sourceXml: string,
  options?: GenerateInfraOptions
): Promise<GenerateInfraResult> {
  const provider = options?.provider || 'AWS';
  const pattern = options?.pattern || 'multi-az-vpc';
  const region = options?.region || (provider === 'AWS' ? 'eu-west-1' : provider === 'GCP' ? 'europe-west1' : 'westeurope');

  // 1. Analyze semantic topology using Explain Architecture
  const analysis = analyzeArchitectureTopology(sourceXml);

  // 2. Check for AI credentials
  const { key: keyToUse, proxyUrl, hasCredentials } = await resolveApiCredentials(options?.apiKey);

  if (!hasCredentials) {
    // Zero-downtime offline fallback: use deterministic compiler
    return compileDeterministicInfraDiagram(sourceXml, options);
  }

  // 3. AI Augmentation via Gemini
  try {
    const candidateModels = [
      'gemini-flash-lite-latest',
      'gemini-3-flash-preview',
      'gemini-3.5-flash',
    ];

    const systemPrompt = `You are an expert Principal AWS Solutions Architect specializing in Draw.io diagram synthesis.
Your job is to convert a logical software architecture topology into an authentic, production-grade ${provider} Cloud Infrastructure Diagram in Draw.io XML (<mxfile> format).

CRITICAL ARCHITECTURE & INGRESS RULES:
1. INGRESS ROUTING FOR LAMBDA (Serverless):
   - External Client -> Amazon Route 53 (DNS) -> Amazon CloudFront & AWS WAF -> Amazon API Gateway -> AWS Lambda Function.
   - When Lambda is used, it MUST ALWAYS be fronted by Amazon API Gateway and Amazon Route 53!

2. INGRESS ROUTING FOR CONTAINERS/SERVICES (ECS):
   - External Client -> Amazon Route 53 (DNS) -> Amazon CloudFront & AWS WAF -> Application Load Balancer (ALB) -> Amazon ECS Tasks.
   - For a service or microservice, route MUST ALWAYS be ECS -> ALB -> CloudFront/WAF -> Route 53.

3. EVENT STREAMING & MESSAGING:
   - For Kafka: MUST use Amazon MSK (Managed Streaming for Apache Kafka) with shape "shape=mxgraph.aws4.managed_streaming_for_kafka;fillColor=#E7157B;". NEVER draw a generic colored box!
   - For SNS: MUST use Amazon SNS with shape "shape=mxgraph.aws4.sns;fillColor=#E7157B;".
   - For SQS: MUST use Amazon SQS with shape "shape=mxgraph.aws4.sqs;fillColor=#E7157B;".

4. EXTERNAL SAAS & BILLING PARTNERS (e.g. Evergent, Stripe, Salesforce):
   - MUST use AWS AppFlow / AWS PrivateLink stencil (shape=mxgraph.aws4.appflow;fillColor=#8C4FFF;). NEVER use a generic solid rectangle!

5. DATABASE & STORAGE TIER:
   - DynamoDB: shape=mxgraph.aws4.dynamodb;fillColor=#3B48CC;
   - RDS Aurora: shape=mxgraph.aws4.rds;fillColor=#3B48CC; with Multi-AZ Sync Replication.
   - ElastiCache Redis: shape=mxgraph.aws4.elasticache;fillColor=#3B48CC;
   - Snowflake / Redshift: shape=mxgraph.aws4.redshift;fillColor=#3B48CC;

6. ZERO GENERIC RECTANGULAR BOXES:
   - DO NOT output plain rectangles, rounded rectangles, or solid colored boxes!
   - EVERY single service node MUST use official AWS Draw.io stencils (shape=mxgraph.aws4.*).

7. LABELS STRICTLY BELOW LOGOS:
   - For EVERY icon node, you MUST include in its style:
     "verticalLabelPosition=bottom;verticalAlign=top;align=center;html=1;spacingTop=6;fontFamily=Helvetica;fontSize=11;fontColor=#232F3E;"
   - NEVER place labels on top of or inside the icons!
   - Dimensions for all AWS icon nodes MUST be width="50" height="50".

8. SUBNET ENCLOSURES:
   - Enclose resources in proper dashed container groups:
     - Public Subnet (10.0.1.0/24) for ALB, API Gateway, NAT Gateway.
     - Private App Subnet (Multi-AZ 10.0.10.0/24) for Lambda, ECS, MSK, SNS, AppFlow.
     - Isolated Database Subnet (Multi-AZ 10.0.20.0/24) for DynamoDB, RDS, Redis, Snowflake.

Output strictly valid Draw.io XML (<mxfile>...</mxfile>) with NO markdown code fences or conversational text.`;

    const userMessage = `Transform the following architecture topology into a physical ${provider} infrastructure diagram:
Topology:
- Entry Points: ${analysis.entryPoints.join(', ')}
- Components: ${analysis.nodes.map((n) => `${n.label} (${n.type})`).join(', ')}
- Data Flows: ${analysis.dataFlowSteps.map((s) => `${s.from} -> ${s.to} [${s.protocolOrLabel}]`).join(', ')}
- Critical Path: ${analysis.criticalPath.join(' -> ')}
- SLA: ${analysis.slaReport.overallCompositeAvailability}% (${analysis.slaReport.slaTier})
${options?.customPrompt ? `Additional Instructions: ${options.customPrompt}` : ''}

Output strictly valid Draw.io XML:`;

    for (const model of candidateModels) {
      try {
        const { url, headers } = buildGeminiUrlAndHeaders(model, keyToUse, proxyUrl);
        const res = await fetch(url, {
          method: 'POST',
          headers,
          body: JSON.stringify({
            contents: [
              {
                role: 'user',
                parts: [{ text: `${systemPrompt}\n\n${userMessage}` }],
              },
            ],
            generationConfig: {
              temperature: 0.1,
              maxOutputTokens: 8192,
            },
          }),
        });

        if (res.ok) {
          const data = await res.json();
          const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
          const cleanedXml = rawText
            .replace(/```xml/gi, '')
            .replace(/```/g, '')
            .trim();

          if (cleanedXml.includes('<mxfile') && cleanedXml.includes('</mxfile>')) {
            // Heal XML with strict AWS stencils & labels below icons
            let healedXml = sanitizeAndHealXml(cleanedXml, true);
            healedXml = replaceGenericBoxesWithAwsStencils(healedXml);
            healedXml = ensureLabelsBelowIcons(healedXml);

            if (isXmlWellFormed(healedXml)) {
              return {
                xml: healedXml,
                title: `${provider} Infra: ${analysis.nodes[0]?.label || 'Architecture'} (${region})`,
                provider,
                pattern,
                region,
                summary: `AI synthesized ${provider} Cloud Infrastructure Blueprint based on active diagram topology.`,
                componentCount: analysis.nodes.length,
                subnetCount: 3,
                isAiEnhanced: true,
              };
            } else {
              console.warn('AI generated XML has syntax/parser errors, falling back to deterministic compiler');
            }
          }
        }
      } catch (e) {
        console.warn(`Model ${model} failed, trying next...`, e);
      }
    }
  } catch (err) {
    console.warn('AI infra synthesis failed, falling back to deterministic compiler:', err);
  }

  // Fallback to deterministic compiler
  return compileDeterministicInfraDiagram(sourceXml, options);
}

/**
 * Combines an existing Draw.io diagram XML with a new page diagram XML,
 * producing a valid multi-page <mxfile> document for Draw.io.
 */
export function combineDiagramPages(baseXml: string, newPageTitle: string, newPageXml: string): string {
  const diagramRegex = /<diagram[\s\S]*?<\/diagram>/gi;
  const baseDiagrams: string[] = Array.from(baseXml.match(diagramRegex) || []);

  const newDiagrams = newPageXml.match(diagramRegex);
  const newPageId = 'page_' + Math.random().toString(36).substring(2, 9);
  let newDiagramTag = '';

  if (newDiagrams && newDiagrams.length > 0) {
    const escapedTitle = newPageTitle.replace(/"/g, '&quot;');
    newDiagramTag = newDiagrams[0].replace(/<diagram([^>]*)>/i, (_match, attrs) => {
      const cleanAttrs = attrs
        .replace(/\bname="[^"]*"/gi, '')
        .replace(/\bid="[^"]*"/gi, '');
      return `<diagram name="${escapedTitle}" id="${newPageId}"${cleanAttrs}>`;
    });
  } else {
    const modelMatch = newPageXml.match(/<mxGraphModel[\s\S]*?<\/mxGraphModel>/i);
    const model = modelMatch ? modelMatch[0] : '';
    const escapedTitle = newPageTitle.replace(/"/g, '&quot;');
    newDiagramTag = `<diagram name="${escapedTitle}" id="${newPageId}">${model}</diagram>`;
  }

  if (baseDiagrams.length === 0) {
    const baseModelMatch = baseXml.match(/<mxGraphModel[\s\S]*?<\/mxGraphModel>/i);
    if (baseModelMatch) {
      baseDiagrams.push(`<diagram name="Logical Architecture" id="page_logical">${baseModelMatch[0]}</diagram>`);
    } else {
      baseDiagrams.push(`<diagram name="Logical Architecture" id="page_logical"><mxGraphModel dx="1600" dy="1000" grid="1" gridSize="10" guides="1" page="0"><root><mxCell id="0"/><mxCell id="1" parent="0"/></root></mxGraphModel></diagram>`);
    }
  }

  const combined = `<mxfile host="Electron" version="24.0.0">\n  ${baseDiagrams.join('\n  ')}\n  ${newDiagramTag}\n</mxfile>`;
  return sanitizeAndHealXml(combined, true);
}
