import { DiagramTab } from '../types/features';
import { extractTopologyFromXml, ParsedTopologyNode } from './architectureAuditor';
import { classifyNodeInfraRole } from './infraDiagramGenerator';

export interface InfraDetectionResult {
  hasInfra: boolean;
  infraXml?: string;
  infraTabTitle?: string;
  infraTabId?: string;
  source: 'current' | 'tab' | 'page' | 'none';
  logicalXml?: string;
  logicalTabTitle?: string;
}

export interface GenerateTerraformOptions {
  xml: string;
  infraXml?: string;
  tabs?: DiagramTab[];
  activeTabId?: string;
  sourceMode?: 'infra' | 'active' | 'auto';
  region?: string;
  environment?: string;
}

/**
 * Checks if a given Draw.io XML contains cloud infrastructure elements
 * (VPCs, Subnets, AWS/GCP/Azure resource icons, or cloud security groups).
 */
export function isInfraDiagramXml(xml: string): boolean {
  if (!xml || xml.length < 100) return false;

  return (
    xml.includes('shape=mxgraph.aws4.') ||
    xml.includes('resIcon=mxgraph.aws4.') ||
    xml.includes('shape=mxgraph.gcp2.') ||
    xml.includes('shape=mxgraph.azure.') ||
    xml.includes('Production VPC') ||
    xml.includes('Public Ingress Subnet') ||
    xml.includes('Private Application Subnet') ||
    xml.includes('Isolated Database Subnet') ||
    /Subnet|VPC|Availability Zone|Cloud Region/i.test(xml)
  );
}

/**
 * Detects whether an infrastructure diagram exists in the current canvas,
 * another workspace tab, or another diagram page.
 */
export function detectInfrastructureDiagram(
  currentXml: string,
  tabs?: DiagramTab[],
  activeTabId?: string
): InfraDetectionResult {
  // 1. Check if current active diagram is already an infra diagram
  if (isInfraDiagramXml(currentXml)) {
    // Look for a logical architecture tab if available
    let logicalXml: string | undefined;
    let logicalTabTitle: string | undefined;
    if (tabs && tabs.length > 1) {
      const logTab = tabs.find((t) => t.id !== activeTabId && !isInfraDiagramXml(t.xml));
      if (logTab) {
        logicalXml = logTab.xml;
        logicalTabTitle = logTab.title;
      }
    }

    return {
      hasInfra: true,
      infraXml: currentXml,
      infraTabTitle: 'Active Canvas (Infrastructure)',
      infraTabId: activeTabId,
      source: 'current',
      logicalXml,
      logicalTabTitle,
    };
  }

  // 2. Check workspace tabs for an infrastructure diagram tab
  if (tabs && tabs.length > 0) {
    const infraTab = tabs.find((t) => {
      if (t.id === activeTabId) return false;
      const titleLower = t.title.toLowerCase();
      return (
        titleLower.includes('infra') ||
        titleLower.includes('aws') ||
        titleLower.includes('vpc') ||
        isInfraDiagramXml(t.xml)
      );
    });

    if (infraTab) {
      const activeTab = tabs.find((t) => t.id === activeTabId);
      return {
        hasInfra: true,
        infraXml: infraTab.xml,
        infraTabTitle: infraTab.title,
        infraTabId: infraTab.id,
        source: 'tab',
        logicalXml: currentXml,
        logicalTabTitle: activeTab?.title || 'Logical Architecture',
      };
    }
  }

  // 3. Check for multiple <diagram> pages inside currentXml
  const diagramRegex = /<diagram[\s\S]*?<\/diagram>/gi;
  const diagrams = currentXml.match(diagramRegex);
  if (diagrams && diagrams.length > 1) {
    for (const d of diagrams) {
      if (isInfraDiagramXml(d) || /name="[^"]*infra[^"]*"/i.test(d)) {
        const nameMatch = d.match(/name="([^"]*)"/i);
        const title = nameMatch ? nameMatch[1] : 'Infrastructure Page';
        return {
          hasInfra: true,
          infraXml: d,
          infraTabTitle: title,
          source: 'page',
          logicalXml: currentXml,
          logicalTabTitle: 'Primary Page',
        };
      }
    }
  }

  return {
    hasInfra: false,
    source: 'none',
    logicalXml: currentXml,
  };
}

function sanitizeIdentifier(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 36) || 'resource';
}

function extractRegion(xml: string, defaultRegion: string = 'eu-west-1'): string {
  const match = xml.match(/\b(eu-west-[1-3]|us-east-[1-2]|us-west-[1-2]|ap-southeast-[1-2]|ap-northeast-[1-2])\b/i);
  return match ? match[1].toLowerCase() : defaultRegion;
}

/**
 * Generates production-grade, modular Terraform HCL.
 * If an infrastructure diagram exists (in active canvas or in tabs),
 * it synthesizes the full multi-tier cloud infrastructure blueprint.
 */
export function generateProductionTerraform(options: GenerateTerraformOptions): string {
  const { xml, tabs, activeTabId, sourceMode = 'auto' } = options;

  // 1. Detect infrastructure diagram
  const detection = detectInfrastructureDiagram(xml, tabs, activeTabId);
  const useInfra =
    sourceMode === 'infra' ||
    (sourceMode === 'auto' && detection.hasInfra) ||
    Boolean(options.infraXml);

  const targetXml =
    (useInfra && (options.infraXml || detection.infraXml)) || xml;

  // Extract topology from target XML
  const topology = extractTopologyFromXml(targetXml);

  // If logical XML is also available and distinct, merge logical node names
  if (detection.logicalXml && detection.logicalXml !== targetXml) {
    const logicalTopology = extractTopologyFromXml(detection.logicalXml);
    // Combine unique nodes that might not be in the physical infra diagram
    for (const lNode of logicalTopology.nodes) {
      if (!lNode.isContainer && lNode.label.trim().length > 0) {
        const exists = topology.nodes.some(
          (n) => n.label.toLowerCase() === lNode.label.toLowerCase()
        );
        if (!exists) {
          topology.nodes.push(lNode);
        }
      }
    }
  }

  const activeNodes = topology.nodes.filter(
    (n) => !n.isContainer && n.label.trim().length > 0
  );
  const nodesToProcess = activeNodes.length > 0 ? activeNodes : topology.nodes;

  if (nodesToProcess.length === 0) {
    return `# No architecture components detected to generate Terraform.`;
  }

  const region = options.region || extractRegion(targetXml, 'eu-west-1');
  const env = options.environment || 'production';

  // Categorize components into infrastructure roles
  const categorized = {
    clients: [] as ParsedTopologyNode[],
    lambdas: [] as ParsedTopologyNode[],
    ecs: [] as ParsedTopologyNode[],
    kafkas: [] as ParsedTopologyNode[],
    sns: [] as ParsedTopologyNode[],
    queues: [] as ParsedTopologyNode[],
    dlqs: [] as ParsedTopologyNode[],
    dynamodbs: [] as ParsedTopologyNode[],
    relationalDbs: [] as ParsedTopologyNode[],
    redisCaches: [] as ParsedTopologyNode[],
    analytics: [] as ParsedTopologyNode[],
    saas: [] as ParsedTopologyNode[],
    storages: [] as ParsedTopologyNode[],
    gateways: [] as ParsedTopologyNode[],
    albs: [] as ParsedTopologyNode[],
  };

  nodesToProcess.forEach((node) => {
    const role = classifyNodeInfraRole(node);
    if (role === 'client') categorized.clients.push(node);
    else if (role === 'lambda') categorized.lambdas.push(node);
    else if (role === 'ecs') categorized.ecs.push(node);
    else if (role === 'kafka') categorized.kafkas.push(node);
    else if (role === 'sns') categorized.sns.push(node);
    else if (role === 'dlq') categorized.dlqs.push(node);
    else if (role === 'queue') categorized.queues.push(node);
    else if (role === 'database_nosql') categorized.dynamodbs.push(node);
    else if (role === 'database_relational') categorized.relationalDbs.push(node);
    else if (role === 'cache') categorized.redisCaches.push(node);
    else if (role === 'analytics') categorized.analytics.push(node);
    else if (role === 'saas') categorized.saas.push(node);
    else if (role === 'storage') categorized.storages.push(node);
    else if (role === 'gateway') categorized.gateways.push(node);
    else if (role === 'alb') categorized.albs.push(node);
    else {
      // Default container microservice
      categorized.ecs.push(node);
    }
  });

  const hasLambda = categorized.lambdas.length > 0;
  const hasEcs = categorized.ecs.length > 0;
  const hasKafka = categorized.kafkas.length > 0;
  const hasSns = categorized.sns.length > 0;
  const hasDynamo = categorized.dynamodbs.length > 0;
  const hasRds = categorized.relationalDbs.length > 0;
  const hasRedis = categorized.redisCaches.length > 0;
  const hasSaas = categorized.saas.length > 0;
  const hasStorage = categorized.storages.length > 0;
  const hasAnalytics = categorized.analytics.length > 0;

  // Build Terraform HCL
  let tf = `# ==============================================================================
# TERRAFORM INFRASTRUCTURE AS CODE (AWS PRODUCTION BLUEPRINT)
# Synthesized by DATK Architecture Studio
${useInfra ? `# Based on: Cloud Infrastructure Diagram (${detection.infraTabTitle || 'AWS Multi-AZ VPC'})` : '# Based on: Logical Architecture Topology'}
# Target Region: ${region} | Environment: ${env}
# ==============================================================================

terraform {
  required_version = ">= 1.5.0"
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.30"
    }
  }
}

variable "aws_region" {
  type        = string
  default     = "${region}"
  description = "Primary AWS region for deployment"
}

variable "environment" {
  type        = string
  default     = "${env}"
  description = "Target deployment environment"
}

provider "aws" {
  region = var.aws_region
  default_tags {
    tags = {
      Environment = var.environment
      ManagedBy   = "Terraform"
      Project     = "DATK Architecture Engine"
    }
  }
}

data "aws_availability_zones" "available" {
  state = "available"
}

# ==============================================================================
# SECTION 1: NETWORK TOPOLOGY & MULTI-AZ VPC
# ==============================================================================

resource "aws_vpc" "main" {
  cidr_block           = "10.0.0.0/16"
  enable_dns_hostnames = true
  enable_dns_support   = true

  tags = {
    Name = "production-vpc-10.0.0.0_16"
    Tier = "Network Perimeter"
  }
}

resource "aws_internet_gateway" "igw" {
  vpc_id = aws_vpc.main.id

  tags = {
    Name = "production-igw"
  }
}

# Public Ingress Subnets (Multi-AZ for ALB, API Gateway & NAT)
resource "aws_subnet" "public_1" {
  vpc_id                  = aws_vpc.main.id
  cidr_block              = "10.0.1.0/24"
  availability_zone       = data.aws_availability_zones.available.names[0]
  map_public_ip_on_launch = true

  tags = {
    Name = "public-ingress-10.0.1.0_24-az1"
    Tier = "Public Ingress"
  }
}

resource "aws_subnet" "public_2" {
  vpc_id                  = aws_vpc.main.id
  cidr_block              = "10.0.2.0/24"
  availability_zone       = data.aws_availability_zones.available.names[1]
  map_public_ip_on_launch = true

  tags = {
    Name = "public-ingress-10.0.2.0_24-az2"
    Tier = "Public Ingress"
  }
}

resource "aws_eip" "nat" {
  domain = "vpc"
  tags   = { Name = "nat-eip" }
}

resource "aws_nat_gateway" "nat" {
  allocation_id = aws_eip.nat.id
  subnet_id     = aws_subnet.public_1.id
  tags          = { Name = "production-nat-gw" }

  depends_on = [aws_internet_gateway.igw]
}

# Private Application Subnets (Multi-AZ for Compute & Event Stream)
resource "aws_subnet" "private_app_1" {
  vpc_id            = aws_vpc.main.id
  cidr_block        = "10.0.10.0/24"
  availability_zone = data.aws_availability_zones.available.names[0]

  tags = {
    Name = "private-app-10.0.10.0_24-az1"
    Tier = "Application Compute"
  }
}

resource "aws_subnet" "private_app_2" {
  vpc_id            = aws_vpc.main.id
  cidr_block        = "10.0.11.0/24"
  availability_zone = data.aws_availability_zones.available.names[1]

  tags = {
    Name = "private-app-10.0.11.0_24-az2"
    Tier = "Application Compute"
  }
}

# Isolated Database Subnets (Multi-AZ for Data Persistence Tier)
resource "aws_subnet" "isolated_db_1" {
  vpc_id            = aws_vpc.main.id
  cidr_block        = "10.0.20.0/24"
  availability_zone = data.aws_availability_zones.available.names[0]

  tags = {
    Name = "isolated-db-10.0.20.0_24-az1"
    Tier = "Data Persistence"
  }
}

resource "aws_subnet" "isolated_db_2" {
  vpc_id            = aws_vpc.main.id
  cidr_block        = "10.0.21.0/24"
  availability_zone = data.aws_availability_zones.available.names[1]

  tags = {
    Name = "isolated-db-10.0.21.0_24-az2"
    Tier = "Data Persistence"
  }
}

# Routing Tables & Associations
resource "aws_route_table" "public" {
  vpc_id = aws_vpc.main.id

  route {
    cidr_block = "0.0.0.0/0"
    gateway_id = aws_internet_gateway.igw.id
  }

  tags = { Name = "public-route-table" }
}

resource "aws_route_table_association" "public_1" {
  subnet_id      = aws_subnet.public_1.id
  route_table_id = aws_route_table.public.id
}

resource "aws_route_table_association" "public_2" {
  subnet_id      = aws_subnet.public_2.id
  route_table_id = aws_route_table.public.id
}

resource "aws_route_table" "private" {
  vpc_id = aws_vpc.main.id

  route {
    cidr_block     = "0.0.0.0/0"
    nat_gateway_id = aws_nat_gateway.nat.id
  }

  tags = { Name = "private-app-route-table" }
}

resource "aws_route_table_association" "private_app_1" {
  subnet_id      = aws_subnet.private_app_1.id
  route_table_id = aws_route_table.private.id
}

resource "aws_route_table_association" "private_app_2" {
  subnet_id      = aws_subnet.private_app_2.id
  route_table_id = aws_route_table.private.id
}

# ==============================================================================
# SECTION 2: SECURITY GROUPS (Least-Privilege Security Perimeter)
# ==============================================================================

resource "aws_security_group" "ingress_sg" {
  name        = "production-ingress-sg"
  description = "Allows incoming HTTPS traffic from CloudFront & Edge"
  vpc_id      = aws_vpc.main.id

  ingress {
    description = "HTTPS :443 from Internet"
    from_port   = 443
    to_port     = 443
    protocol    = "tcp"
    cidr_blocks = ["0.0.0.0/0"]
  }

  egress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }

  tags = { Name = "ingress-perimeter-sg" }
}

resource "aws_security_group" "app_sg" {
  name        = "production-app-sg"
  description = "Allows traffic only from Ingress tier into application services"
  vpc_id      = aws_vpc.main.id

  ingress {
    description     = "Inbound from Ingress Load Balancer"
    from_port       = 8080
    to_port         = 8080
    protocol        = "tcp"
    security_groups = [aws_security_group.ingress_sg.id]
  }

  egress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }

  tags = { Name = "application-compute-sg" }
}

resource "aws_security_group" "database_sg" {
  name        = "production-database-sg"
  description = "Allows database connections strictly from Application tier"
  vpc_id      = aws_vpc.main.id

  ingress {
    description     = "PostgreSQL / Aurora from App tier"
    from_port       = 5432
    to_port         = 5432
    protocol        = "tcp"
    security_groups = [aws_security_group.app_sg.id]
  }

  ingress {
    description     = "Redis Cache from App tier"
    from_port       = 6379
    to_port         = 6379
    protocol        = "tcp"
    security_groups = [aws_security_group.app_sg.id]
  }

  egress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }

  tags = { Name = "isolated-database-sg" }
}

# ==============================================================================
# SECTION 3: EDGE INGRESS PERIMETER (Route 53, CloudFront & AWS WAF)
# ==============================================================================

resource "aws_wafv2_web_acl" "main" {
  name        = "production-waf-ruleset"
  description = "Enterprise WAF with OWASP Core Rules & Rate Limiting"
  scope       = "REGIONAL"

  default_action {
    allow {}
  }

  rule {
    name     = "AWSManagedRulesCommonRuleSet"
    priority = 1

    override_action {
      none {}
    }

    statement {
      managed_rule_group_statement {
        name        = "AWSManagedRulesCommonRuleSet"
        vendor_name = "AWS"
      }
    }

    visibility_config {
      cloudwatch_metrics_enabled = true
      metric_name                = "CommonRuleSetMetrics"
      sampled_requests_enabled   = true
    }
  }

  visibility_config {
    cloudwatch_metrics_enabled = true
    metric_name                = "ProductionWafMetric"
    sampled_requests_enabled   = true
  }
}

resource "aws_route53_zone" "primary" {
  name = "api.enterprise.domain"
  tags = { Name = "primary-dns-zone" }
}
\n`;

  // Serverless Lambda Functions & API Gateway Tier
  if (hasLambda) {
    tf += `# ==============================================================================
# SECTION 4: SERVERLESS COMPUTE & API GATEWAY (Lambda Proxy Ingress)
# Ingress: Route 53 -> CloudFront/WAF -> API Gateway -> Lambda Functions
# ==============================================================================

resource "aws_apigatewayv2_api" "http_api" {
  name          = "production-http-api-gateway"
  protocol_type = "HTTP"

  cors_configuration {
    allow_origins = ["*"]
    allow_methods = ["GET", "POST", "PUT", "DELETE", "OPTIONS"]
    allow_headers = ["Content-Type", "Authorization", "X-Amz-Date"]
  }

  tags = {
    Name = "Amazon API Gateway (REST)"
    Tier = "Public Ingress"
  }
}

resource "aws_apigatewayv2_stage" "default" {
  api_id      = aws_apigatewayv2_api.http_api.id
  name        = "$default"
  auto_deploy = true

  access_log_settings {
    destination_arn = aws_cloudwatch_log_group.api_gw_logs.arn
    format          = "$context.identity.sourceIp - - [$context.requestTime] \\"$context.httpMethod $context.routeKey $context.protocol\\" $context.status $context.responseLength $context.requestId"
  }
}

resource "aws_cloudwatch_log_group" "api_gw_logs" {
  name              = "/aws/apigateway/production-http-api"
  retention_in_days = 30
}

resource "aws_iam_role" "lambda_exec" {
  name = "production-lambda-vpc-exec-role"

  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Action    = "sts:AssumeRole"
      Effect    = "Allow"
      Principal = { Service = "lambda.amazonaws.com" }
    }]
  })
}

resource "aws_iam_role_policy_attachment" "lambda_vpc" {
  role       = aws_iam_role.lambda_exec.name
  policy_arn = "arn:aws:iam::aws:policy/service-role/AWSLambdaVPCAccessExecutionRole"
}
\n`;

    categorized.lambdas.forEach((node) => {
      const id = sanitizeIdentifier(node.label || node.id);
      tf += `# Lambda: ${node.label}
resource "aws_lambda_function" "${id}" {
  function_name = "${id}"
  handler       = "index.handler"
  runtime       = "nodejs20.x"
  role          = aws_iam_role.lambda_exec.arn
  timeout       = 15
  memory_size   = 512

  vpc_config {
    subnet_ids         = [aws_subnet.private_app_1.id, aws_subnet.private_app_2.id]
    security_group_ids = [aws_security_group.app_sg.id]
  }

  environment {
    variables = {
      NODE_ENV    = var.environment
      SERVICE_NAME = "${node.label}"
    }
  }

  tags = {
    Name = "${node.label}"
    Tier = "Application Compute"
  }
}

resource "aws_apigatewayv2_integration" "${id}" {
  api_id           = aws_apigatewayv2_api.http_api.id
  integration_type = "AWS_PROXY"
  integration_uri  = aws_lambda_function.${id}.invoke_arn
}

resource "aws_apigatewayv2_route" "${id}" {
  api_id    = aws_apigatewayv2_api.http_api.id
  route_key = "ANY /${id}"
  target    = "integrations/\${aws_apigatewayv2_integration.${id}.id}"
}

resource "aws_lambda_permission" "${id}" {
  statement_id  = "AllowAPIGatewayInvoke_${id}"
  action        = "lambda:InvokeFunction"
  function_name = aws_lambda_function.${id}.function_name
  principal     = "apigateway.amazonaws.com"
  source_arn    = "\${aws_apigatewayv2_api.http_api.execution_arn}/*/*"
}
\n`;
    });
  }

  // Container Microservices Tier (ECS & ALB)
  if (hasEcs) {
    tf += `# ==============================================================================
# SECTION 5: CONTAINER SERVICES & APPLICATION LOAD BALANCER (ECS Fargate)
# Ingress: Route 53 -> CloudFront/WAF -> ALB -> Amazon ECS Tasks
# ==============================================================================

resource "aws_lb" "alb" {
  name               = "production-ingress-alb"
  internal           = false
  load_balancer_type = "application"
  security_groups    = [aws_security_group.ingress_sg.id]
  subnets            = [aws_subnet.public_1.id, aws_subnet.public_2.id]

  tags = {
    Name = "Application Load Balancer (ALB)"
    Tier = "Public Ingress"
  }
}

resource "aws_lb_target_group" "app_tg" {
  name        = "production-ecs-target-group"
  port        = 8080
  protocol    = "HTTP"
  vpc_id      = aws_vpc.main.id
  target_type = "ip"

  health_check {
    path                = "/health"
    healthy_threshold   = 3
    unhealthy_threshold = 2
    timeout             = 5
    interval            = 15
  }
}

resource "aws_lb_listener" "http" {
  load_balancer_arn = aws_lb.alb.arn
  port              = 80
  protocol          = "HTTP"

  default_action {
    type             = "forward"
    target_group_arn = aws_lb_target_group.app_tg.arn
  }
}

resource "aws_ecs_cluster" "main" {
  name = "production-ecs-cluster"

  setting {
    name  = "containerInsights"
    value = "enabled"
  }
}
\n`;

    categorized.ecs.forEach((node) => {
      const id = sanitizeIdentifier(node.label || node.id);
      tf += `# ECS Service: ${node.label}
resource "aws_ecs_task_definition" "${id}" {
  family                   = "${id}"
  network_mode             = "awsvpc"
  requires_compatibilities = ["FARGATE"]
  cpu                      = "256"
  memory                   = "512"

  container_definitions = jsonencode([{
    name      = "${id}"
    image     = "public.ecr.aws/ecs-sample-image/amazon-ecs-sample:latest"
    essential = true
    portMappings = [{
      containerPort = 8080
      hostPort      = 8080
    }]
    logConfiguration = {
      logDriver = "awslogs"
      options = {
        awslogs-group         = "/ecs/${id}"
        awslogs-region        = var.aws_region
        awslogs-stream-prefix = "ecs"
      }
    }
  }])
}

resource "aws_cloudwatch_log_group" "ecs_${id}" {
  name              = "/ecs/${id}"
  retention_in_days = 30
}

resource "aws_ecs_service" "${id}" {
  name            = "${id}-service"
  cluster         = aws_ecs_cluster.main.id
  task_definition = aws_ecs_task_definition.${id}.arn
  desired_count   = 2
  launch_type     = "FARGATE"

  network_configuration {
    subnets         = [aws_subnet.private_app_1.id, aws_subnet.private_app_2.id]
    security_groups = [aws_security_group.app_sg.id]
  }

  load_balancer {
    target_group_arn = aws_lb_target_group.app_tg.arn
    container_name   = "${id}"
    container_port   = 8080
  }
}
\n`;
    });
  }

  // Messaging & Event Streaming (MSK Kafka, SNS, SQS)
  if (hasKafka || hasSns || categorized.queues.length > 0 || categorized.dlqs.length > 0) {
    tf += `# ==============================================================================
# SECTION 6: EVENT STREAMING & ASYNCHRONOUS MESSAGING TIER
# Amazon MSK (Managed Kafka), Amazon SNS Topics & Amazon SQS Queues
# ==============================================================================
\n`;

    if (hasKafka) {
      categorized.kafkas.forEach((node) => {
        const id = sanitizeIdentifier(node.label || node.id);
        tf += `# Amazon MSK (Managed Streaming for Apache Kafka): ${node.label}
resource "aws_security_group" "msk_sg" {
  name        = "${id}-msk-sg"
  description = "Security group for Amazon MSK cluster"
  vpc_id      = aws_vpc.main.id

  ingress {
    description     = "Kafka TLS from Application Compute"
    from_port       = 9094
    to_port         = 9094
    protocol        = "tcp"
    security_groups = [aws_security_group.app_sg.id]
  }

  egress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }
}

resource "aws_msk_cluster" "${id}" {
  cluster_name           = "${id}-cluster"
  kafka_version          = "3.5.1"
  number_of_broker_nodes = 2

  broker_node_group_info {
    instance_type   = "kafka.t3.small"
    client_subnets  = [aws_subnet.private_app_1.id, aws_subnet.private_app_2.id]
    security_groups = [aws_security_group.msk_sg.id]
  }

  encryption_info {
    encryption_in_transit {
      client_broker = "TLS"
      in_cluster    = true
    }
  }

  tags = {
    Name = "${node.label}"
    Tier = "Event Stream"
  }
}
\n`;
      });
    }

    if (hasSns) {
      categorized.sns.forEach((node) => {
        const id = sanitizeIdentifier(node.label || node.id);
        tf += `# Amazon SNS Topic: ${node.label}
resource "aws_sns_topic" "${id}" {
  name = "${id}-topic"

  tags = {
    Name = "${node.label}"
    Tier = "Messaging"
  }
}
\n`;
      });
    }

    if (categorized.dlqs.length > 0) {
      categorized.dlqs.forEach((node) => {
        const id = sanitizeIdentifier(node.label || node.id);
        tf += `# Dead-Letter Queue (DLQ): ${node.label}
resource "aws_sqs_queue" "${id}" {
  name                      = "${id}-dlq"
  message_retention_seconds = 1209600 # 14 days
}
\n`;
      });
    }

    if (categorized.queues.length > 0) {
      categorized.queues.forEach((node) => {
        const id = sanitizeIdentifier(node.label || node.id);
        tf += `# Amazon SQS Queue: ${node.label}
resource "aws_sqs_queue" "${id}" {
  name                      = "${id}-queue"
  message_retention_seconds = 86400

  tags = {
    Name = "${node.label}"
  }
}
\n`;
      });
    }
  }

  // Data Persistence Tier (DynamoDB, RDS Aurora, Redis Cache, Redshift)
  if (hasDynamo || hasRds || hasRedis || hasAnalytics || hasStorage) {
    tf += `# ==============================================================================
# SECTION 7: DATA PERSISTENCE & ANALYTICS TIER (Multi-AZ Isolation)
# ==============================================================================
\n`;

    if (hasDynamo) {
      categorized.dynamodbs.forEach((node) => {
        const id = sanitizeIdentifier(node.label || node.id);
        tf += `# Amazon DynamoDB: ${node.label}
resource "aws_dynamodb_table" "${id}" {
  name         = "${id}"
  billing_mode = "PAY_PER_REQUEST"
  hash_key     = "id"

  attribute {
    name = "id"
    type = "S"
  }

  point_in_time_recovery {
    enabled = true
  }

  server_side_encryption {
    enabled = true
  }

  tags = {
    Name = "${node.label}"
    Tier = "Data Persistence"
  }
}
\n`;
      });

      tf += `# DynamoDB VPC Gateway Endpoint (keeps traffic on AWS internal backbone)
resource "aws_vpc_endpoint" "dynamodb" {
  vpc_id          = aws_vpc.main.id
  service_name    = "com.amazonaws.\${var.aws_region}.dynamodb"
  route_table_ids = [aws_route_table.private.id]

  tags = { Name = "dynamodb-gateway-endpoint" }
}
\n`;
    }

    if (hasRds) {
      tf += `# RDS Subnet Group spanning Isolated Database Subnets (Multi-AZ)
resource "aws_db_subnet_group" "rds" {
  name       = "production-isolated-db-subnet-group"
  subnet_ids = [aws_subnet.isolated_db_1.id, aws_subnet.isolated_db_2.id]

  tags = { Name = "production-db-subnets" }
}
\n`;

      categorized.relationalDbs.forEach((node) => {
        const id = sanitizeIdentifier(node.label || node.id);
        tf += `# Amazon Aurora PostgreSQL Multi-AZ Cluster: ${node.label}
resource "aws_rds_cluster" "${id}" {
  cluster_identifier      = "${id}-cluster"
  engine                  = "aurora-postgresql"
  engine_version          = "15.3"
  database_name           = "app_${id}"
  master_username         = "dbadmin"
  master_password         = "ChangeMeInProduction123!"
  db_subnet_group_name    = aws_db_subnet_group.rds.name
  vpc_security_group_ids  = [aws_security_group.database_sg.id]
  skip_final_snapshot     = true
  storage_encrypted       = true
  backup_retention_period = 7

  tags = {
    Name = "${node.label}"
    Tier = "Data Persistence"
  }
}

# Multi-AZ Primary Instance
resource "aws_rds_cluster_instance" "${id}_primary" {
  identifier         = "${id}-instance-1"
  cluster_identifier = aws_rds_cluster.${id}.id
  instance_class     = "db.r6g.large"
  engine             = aws_rds_cluster.${id}.engine
  engine_version     = aws_rds_cluster.${id}.engine_version
}

# Multi-AZ Synchronous Standby Replica
resource "aws_rds_cluster_instance" "${id}_standby" {
  identifier         = "${id}-instance-2"
  cluster_identifier = aws_rds_cluster.${id}.id
  instance_class     = "db.r6g.large"
  engine             = aws_rds_cluster.${id}.engine
  engine_version     = aws_rds_cluster.${id}.engine_version
}
\n`;
      });
    }

    if (hasRedis) {
      tf += `# ElastiCache Subnet Group
resource "aws_elasticache_subnet_group" "redis" {
  name       = "production-redis-subnet-group"
  subnet_ids = [aws_subnet.isolated_db_1.id, aws_subnet.isolated_db_2.id]
}

resource "aws_elasticache_replication_group" "redis" {
  replication_group_id       = "production-redis-cache"
  description                = "Multi-AZ Redis replication group for sub-millisecond caching"
  node_type                  = "cache.t4g.small"
  num_cache_clusters         = 2
  automatic_failover_enabled = true
  subnet_group_name          = aws_elasticache_subnet_group.redis.name
  security_group_ids         = [aws_security_group.database_sg.id]
  at_rest_encryption_enabled = true
  transit_encryption_enabled = true
}
\n`;
    }

    if (hasAnalytics) {
      categorized.analytics.forEach((node) => {
        const id = sanitizeIdentifier(node.label || node.id);
        tf += `# Analytics & Data Warehouse: ${node.label}
resource "aws_redshiftserverless_namespace" "${id}" {
  namespace_name      = "${id}-analytics"
  admin_username      = "adminuser"
  admin_user_password = "ChangeMeAdminPassword123!"
  db_name             = "analytics"

  tags = {
    Name = "${node.label}"
    Tier = "Analytics"
  }
}
\n`;
      });
    }

    if (hasStorage) {
      categorized.storages.forEach((node) => {
        const id = sanitizeIdentifier(node.label || node.id);
        tf += `# Amazon S3 Storage Bucket: ${node.label}
resource "aws_s3_bucket" "${id}" {
  bucket        = "${id}-production-data"
  force_destroy = false

  tags = {
    Name = "${node.label}"
    Tier = "Object Storage"
  }
}

resource "aws_s3_bucket_server_side_encryption_configuration" "${id}" {
  bucket = aws_s3_bucket.${id}.id

  rule {
    apply_server_side_encryption_by_default {
      sse_algorithm = "AES256"
    }
  }
}
\n`;
      });
    }
  }

  // External SaaS & Billing Integration (AppFlow / PrivateLink)
  if (hasSaas) {
    tf += `# ==============================================================================
# SECTION 8: EXTERNAL SAAS & PARTNER INTEGRATION (AppFlow / PrivateLink)
# ==============================================================================
\n`;
    categorized.saas.forEach((node) => {
      const id = sanitizeIdentifier(node.label || node.id);
      tf += `# External SaaS Integration: ${node.label}
resource "aws_security_group" "${id}_sg" {
  name        = "${id}-endpoint-sg"
  description = "Security group for ${node.label} VPC PrivateLink endpoint"
  vpc_id      = aws_vpc.main.id

  ingress {
    from_port       = 443
    to_port         = 443
    protocol        = "tcp"
    security_groups = [aws_security_group.app_sg.id]
  }
}

# AWS AppFlow integration flow for SaaS synchronization
resource "aws_appflow_flow" "${id}" {
  name = "${id}-data-sync"

  source_flow_config {
    connector_type = "CustomConnector"
    source_connector_properties {
      custom_connector {
        entity_name = "${node.label}"
      }
    }
  }

  destination_flow_config {
    connector_type = "S3"
    destination_connector_properties {
      s3 {
        bucket_name = "production-saas-audit-logs"
      }
    }
  }

  trigger_config {
    trigger_type = "OnDemand"
  }

  tags = {
    Name = "${node.label}"
    Tier = "SaaS Integration"
  }
}
\n`;
    });
  }

  // Outputs
  tf += `# ==============================================================================
# SECTION 9: TERRAFORM OUTPUTS
# ==============================================================================

output "vpc_id" {
  value       = aws_vpc.main.id
  description = "Production VPC ID"
}

output "public_subnet_ids" {
  value       = [aws_subnet.public_1.id, aws_subnet.public_2.id]
  description = "Public ingress subnet IDs"
}

output "private_app_subnet_ids" {
  value       = [aws_subnet.private_app_1.id, aws_subnet.private_app_2.id]
  description = "Private application subnet IDs"
}
`;

  if (hasLambda) {
    tf += `
output "api_gateway_endpoint" {
  value       = aws_apigatewayv2_api.http_api.api_endpoint
  description = "Public API Gateway REST endpoint URL"
}
`;
  }

  if (hasEcs) {
    tf += `
output "alb_dns_name" {
  value       = aws_lb.alb.dns_name
  description = "Public Application Load Balancer DNS name"
}
`;
  }

  if (hasKafka) {
    categorized.kafkas.forEach((node) => {
      const id = sanitizeIdentifier(node.label || node.id);
      tf += `
output "msk_${id}_bootstrap_brokers" {
  value       = aws_msk_cluster.${id}.bootstrap_brokers_tls
  description = "Amazon MSK TLS connection string for brokers"
}
`;
    });
  }

  if (hasRds) {
    categorized.relationalDbs.forEach((node) => {
      const id = sanitizeIdentifier(node.label || node.id);
      tf += `
output "rds_${id}_endpoint" {
  value       = aws_rds_cluster.${id}.endpoint
  description = "Aurora Cluster primary read/write endpoint"
}

output "rds_${id}_reader_endpoint" {
  value       = aws_rds_cluster.${id}.reader_endpoint
  description = "Aurora Cluster multi-AZ read-only replica endpoint"
}
`;
    });
  }

  return tf;
}
