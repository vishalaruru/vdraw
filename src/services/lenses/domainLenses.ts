import { LensId, LensGenerationResult } from '../../types/architectureLens';
import { parseDrawioXmlToDiagram } from '../diagramXmlParser';
import { sanitizeAndHealXml } from '../xmlSanitizer';
import { ALL_LENS_DEFINITIONS } from './lensDefinitions';
import { classifyNodes, wrapInMxfile } from './lensUtils';

/**
 * 4. Generic Domain Lenses Generator for all 20 lenses
 */
export function generateGenericDomainLens(lensId: LensId, rawXml: string): LensGenerationResult {
  const extracted = parseDrawioXmlToDiagram(rawXml);
  const def = ALL_LENS_DEFINITIONS.find((l) => l.id === lensId) || ALL_LENS_DEFINITIONS[0];
  const { actors, ingresses, services, topics, databases } = classifyNodes(extracted.nodes);

  const cleanMmd = (s: string) => s.replace(/[[\]"<>]/g, '').trim();
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  const primaryActor = cleanMmd(actors[0]?.label || 'End User / Subscriber');
  const primaryIngress = cleanMmd(ingresses[0]?.label || 'API Gateway / ALB');
  const primaryService = cleanMmd(services[0]?.label || 'Core Microservice');
  const secondaryService = services[1]?.label ? cleanMmd(services[1].label) : null;
  const primaryDb = cleanMmd(databases[0]?.label || 'DynamoDB Table');
  const secondaryDb = databases[1]?.label ? cleanMmd(databases[1].label) : null;
  const primaryTopic = cleanMmd(topics[0]?.label || 'AWS MSK Kafka');

  let mermaidCode = '';

  switch (lensId) {
    case 'c4_component':
      mermaidCode = `flowchart TD
  subgraph Service_Boundary["${primaryService} [Component Boundary]"]
    ctrl["<b>OfferController</b><br/><i>[REST Controller]</i><br/>Exposes /v1/action"]
    auth["<b>AuthInterceptor</b><br/><i>[Security Filter]</i><br/>Validates JWT claims"]
    biz["<b>${primaryService}Core</b><br/><i>[Domain Service]</i><br/>Executes business rules & ML scores"]
    repo["<b>${primaryDb}Repository</b><br/><i>[Data Adapter]</i><br/>Client wrapper"]
    eventPub["<b>${primaryTopic}Publisher</b><br/><i>[Messaging Adapter]</i><br/>Outbox publisher"]
  end

  subgraph Dependencies["External Infrastructure"]
    db[("<b>${primaryDb}</b><br/><i>[State Store]</i>")]
    kafka[["<b>${primaryTopic}</b><br/><i>[Event Stream]</i>"]]
  end

  ctrl -->|HTTP Request| auth
  auth -->|Authorize| biz
  biz -->|Query / Persist| repo
  biz -->|Publish Event| eventPub
  repo -->|AWS SDK (Port 443)| db
  eventPub -->|TCP 9092| kafka`;
      break;

    case 'domain_model':
      mermaidCode = `classDiagram
  class User {
    +UUID id
    +String email
    +SubscriptionTier tier
    +login()
    +upgradeTier()
  }
  class Offer {
    +UUID id
    +String title
    +Float discount
    +Date expiresAt
    +isValid()
  }
  class Subscription {
    +UUID id
    +UUID userId
    +SubscriptionStatus status
    +Date nextBillingDate
    +renew()
    +cancel()
  }
  class Payment {
    +UUID id
    +UUID subscriptionId
    +Decimal amount
    +String status
    +charge()
    +refund()
  }
  User "1" --> "many" Offer : receives
  User "1" --> "1" Subscription : holds
  Subscription "1" --> "many" Payment : generates`;
      break;

    case 'dfd':
      mermaidCode = `flowchart TD
  subgraph External_Entities["External Entities"]
    E1["[User / Subscriber]"]
    E2["[Billing SaaS Provider]"]
  end

  subgraph Processes["Processes"]
    P1(("1.0 Ingest Request"))
    P2(("2.0 Calculate Offers"))
    P3(("3.0 Process Order"))
  end

  subgraph Stores["Data Stores"]
    D1[("D1: User Profile Store")]
    D2[("D2: Order Ledger Store")]
  end

  E1 -->|User Credentials| P1
  P1 -->|User ID| D1
  D1 -->|Profile State| P2
  P2 -->|Personalized Offers| E1
  E1 -->|Selected Offer| P3
  P3 -->|Payment Auth| E2
  P3 -->|Transaction Record| D2`;
      break;

    case 'erd_schema':
      mermaidCode = `erDiagram
  USER ||--o{ SUBSCRIPTION : holds
  USER ||--o{ OFFER_REDEMPTION : redeems
  SUBSCRIPTION ||--o{ INVOICE : generates

  USER {
    string id PK
    string email
    string country_code
    datetime created_at
  }
  SUBSCRIPTION {
    string id PK
    string user_id FK
    string plan_id
    string status
    datetime current_period_end
  }
  OFFER_REDEMPTION {
    string id PK
    string user_id FK
    string offer_id
    string promo_code
    datetime redeemed_at
  }
  INVOICE {
    string id PK
    string subscription_id FK
    decimal amount
    string currency
    string status
  }`;
      break;

    case 'dynamodb_patterns':
      mermaidCode = `flowchart TD
  subgraph Access_Patterns["Single-Table Access Patterns"]
    Q1["Query 1: Get User Profile<br/><code>PK: USER#&lt;id&gt; | SK: METADATA</code>"]
    Q2["Query 2: List User Subscriptions<br/><code>PK: USER#&lt;id&gt; | SK: SUB#&lt;id&gt;</code>"]
    Q3["Query 3: GSI1 Lookup by Email<br/><code>GSI1-PK: EMAIL#&lt;email&gt; | GSI1-SK: USER#&lt;id&gt;</code>"]
  end

  subgraph DynamoTable["DAZN Core DynamoDB Table"]
    table[("<b>DAZN_Production_Table</b><br/>Billing Mode: PAY_PER_REQUEST<br/>VPC Gateway Endpoint (Sub-10ms)")]
  end

  Q1 -->|sub-5ms GetItem| table
  Q2 -->|sub-10ms Query begins_with| table
  Q3 -->|sub-10ms GSI1 Query| table`;
      break;

    case 'data_lineage':
      mermaidCode = `flowchart LR
  subgraph Ingestion["1. Real-time Ingestion"]
    kafka["${primaryTopic}"]
    firehose["Kinesis Firehose"]
  end

  subgraph Lake["2. Raw S3 Lakehouse"]
    s3_raw[("S3 Raw Parquet<br/>Bucket")]
  end

  subgraph Processing["3. Transformation"]
    spark["Spark / EMR Jobs"]
    dbt["dbt Transformation"]
  end

  subgraph Serving["4. Serving Marts"]
    snowflake[("Snowflake Data Mart")]
    looker["Looker Dashboards"]
  end

  kafka --> firehose --> s3_raw --> spark --> dbt --> snowflake --> looker`;
      break;

    case 'event_driven':
      mermaidCode = `flowchart LR
  subgraph Producers["Event Producers"]
    web["Web / Mobile API"]
    billing["Billing Service"]
  end

  subgraph Kafka["AWS MSK Kafka Cluster"]
    t1[["offer-views-topic<br/>Partitions: 12"]]
    t2[["order-events-topic<br/>Partitions: 24"]]
    dlq[["orders-dlq<br/>Retention: 14 Days"]]
  end

  subgraph Consumers["Consumer Groups"]
    c1["Targeting Engine"]
    c2["Analytics Worker"]
    c3["Notification Worker"]
  end

  web -->|Publish| t1
  billing -->|Publish| t2
  t1 --> c1
  t2 --> c2
  t2 --> c3
  t2 -.->|Failures| dlq`;
      break;

    case 'state_machine':
      mermaidCode = `stateDiagram-v2
  [*] --> CREATED
  CREATED --> TRIAL : Auto-Activate Trial
  CREATED --> ACTIVE : Payment Verified
  TRIAL --> ACTIVE : First Billing Success
  ACTIVE --> PAST_DUE : Payment Failed
  PAST_DUE --> ACTIVE : Dunning Retry Success
  PAST_DUE --> CANCELLED : Max Retries Exceeded
  ACTIVE --> CANCELLED : User Cancels
  CANCELLED --> [*]`;
      break;

    case 'api_map':
      mermaidCode = `flowchart LR
  subgraph Public_Endpoints["Public REST API v1"]
    e1["<code>GET /v1/offers</code><br/>Auth: Bearer JWT<br/>Rate: 2000 req/s"]
    e2["<code>POST /v1/checkout</code><br/>Auth: Scope orders:write<br/>Idempotency: Yes"]
    e3["<code>GET /v1/stream/token</code><br/>Auth: Entitlement Token<br/>Rate: 5000 req/s"]
  end

  subgraph Services["Internal Services"]
    offerSrv["Offer Service"]
    orderSrv["Order Service"]
    streamSrv["Playback Token Service"]
  end

  e1 --> offerSrv
  e2 --> orderSrv
  e3 --> streamSrv`;
      break;

    case 'user_flow':
      mermaidCode = `flowchart TD
  start(["Launch App"]) --> login{"Logged In?"}
  login -- No --> authScreen["Show Login / Signup"]
  login -- Yes --> home["Home Screen / Live Feeds"]
  authScreen --> home
  home --> select["Select Event or Offer"]
  select --> checkEntitlement{"Active Subscription?"}
  checkEntitlement -- Yes --> playStream["▶️ Play Live Stream"]
  checkEntitlement -- No --> paywall["Show Subscription Paywall"]
  paywall --> checkout["1-Click Purchase"]
  checkout --> playStream`;
      break;

    case 'cloud_topology':
      mermaidCode = `flowchart TD
  r53["Route 53 DNS"] --> cf["CloudFront CDN + WAF"]
  cf --> apigw["${primaryIngress}"]

  subgraph VPC["AWS VPC (10.0.0.0/16) - Multi-AZ"]
    subgraph Public_Subnet["Public Subnet (10.0.1.0/24)"]
      nat["NAT Gateway"]
    end
    subgraph App_Subnet["Private App Subnet (10.0.10.0/24)"]
      ecs["${primaryService} (ECS Fargate)"]
      lambda["${secondaryService ? `${secondaryService} (Worker / Lambda)` : 'Lambda Functions'}"]
    end
    subgraph DB_Subnet["Isolated Database Subnet (10.0.20.0/24)"]
      aurora[("${secondaryDb ? `${secondaryDb} (Multi-AZ)` : 'Aurora PostgreSQL Multi-AZ'}")]
      dynamo[("${primaryDb} (VPC Endpoint)")]
    end
  end

  apigw --> ecs
  apigw --> lambda
  ecs --> aurora
  ecs --> dynamo`;
      break;

    case 'network_routing':
      mermaidCode = `flowchart TD
  subgraph Ingress_Layer["Edge Ingress (0.0.0.0/0)"]
    igw["Internet Gateway"] --> alb["${primaryIngress} (Port 443)"]
  end

  subgraph Private_App["Private App Tier (10.0.10.0/24)"]
    alb -->|Security Group: TCP 8080| ecs["${primaryService} [ECS Cluster]"]
    ecs -->|Egress to Internet| nat["NAT Gateway (10.0.1.50)"]
  end

  subgraph DB_Tier["Database Tier (10.0.20.0/24)"]
    ecs -->|Security Group: TCP 5432| rds[("${primaryDb}")]
    ecs -->|Security Group: TCP 9092| msk[["${primaryTopic}"]]
  end`;
      break;

    case 'cicd_pipeline':
      mermaidCode = `flowchart LR
  subgraph Stage1["1. Commit & Lint"]
    git["Git Push main"] --> lint["ESLint & TypeCheck"]
  end

  subgraph Stage2["2. Security & SAST"]
    lint --> wiz["Wiz CLI Security Scan"]
    wiz --> secrets["Secrets & CVE Scan"]
  end

  subgraph Stage3["3. Build & Artifacts"]
    secrets --> docker["Docker Build & Push to ECR"]
    docker --> s3["Sync S3 Frontend Assets"]
  end

  subgraph Stage4["4. Deploy & Invalidate"]
    s3 --> canary["${primaryService} Canary (10% -> 100%)"]
    canary --> cf["CloudFront Cache Invalidation"]
  end`;
      break;

    case 'dr_failover':
      mermaidCode = `flowchart TD
  dns["Route 53 Latency / Failover Routing"]

  subgraph Region_Primary["Primary Region: eu-west-1 (Active)"]
    alb1["${primaryIngress} (Primary)"]
    ecs1["${primaryService} (Active)"]
    db1[("${primaryDb} (Writer)")]
  end

  subgraph Region_Standby["Standby Region: eu-central-1 (Warm Standby)"]
    alb2["${primaryIngress} (Standby)"]
    ecs2["${primaryService} (Scaled Min 2)"]
    db2[("${primaryDb} (Replica)")]
  end

  dns -->|Active 100% Traffic| alb1
  dns -.->|Automated Failover on Unhealthy| alb2
  alb1 --> ecs1 --> db1
  alb2 --> ecs2 --> db2
  db1 -->|Replication Latency < 1s| db2`;
      break;

    case 'threat_model':
      mermaidCode = `flowchart TD
  subgraph Untrusted_Zone["Zone 0: Untrusted Public Internet"]
    attacker["Threat Actor / Botnet"]
  end

  subgraph DMZ_Zone["Zone 1: Perimeter DMZ (Trust Boundary 1)"]
    waf["AWS WAFv2 (DDoS, SQLi, Rate Limit)"]
    alb["${primaryIngress} (TLS 1.3 Termination)"]
  end

  subgraph Private_Zone["Zone 2: Private Network (Trust Boundary 2)"]
    api["${primaryService} (mTLS / JWT Verification)"]
    db[("${primaryDb} (KMS Customer Managed Key)")]
  end

  attacker -.->|Spoofing / DDoS Attack| waf
  waf -->|Inspected Traffic| alb
  alb -->|Sanitized Requests| api
  api -->|Encrypted SQL Query| db`;
      break;

    case 'auth_flow':
      mermaidCode = `sequenceDiagram
  autonumber
  actor User as ${primaryActor}
  participant App as Client (SPA / Mobile)
  participant Auth0 as Identity Provider (OIDC / OAuth 2.1)
  participant API as ${primaryIngress} / ${primaryService}

  User->>App: Click 'Login'
  App->>Auth0: Redirect to /authorize (PKCE challenge)
  User->>Auth0: Submit Credentials + MFA
  Auth0-->>App: Authorization Code
  App->>Auth0: Exchange Code + PKCE Verifier for Tokens
  Auth0-->>App: Return ID Token & JWT Access Token
  App->>+API: GET /v1/protected (Bearer Access Token)
  Note over API: Verify JWT Signature (RS256) & Scopes
  API-->>-App: 200 OK Protected User Data`;
      break;

    case 'observability':
      mermaidCode = `flowchart TD
  subgraph Services["Instrumented Microservices"]
    srv1["${primaryService} (OTel SDK)"]
    srv2["${secondaryService || 'Billing Service'} (OTel SDK)"]
  end

  subgraph Telemetry["OpenTelemetry Pipeline"]
    collector["OTel Collector DaemonSet"]
  end

  subgraph Backends["Observability Backends"]
    tempo["Distributed Traces (Tempo / X-Ray)"]
    prom["Prometheus Metrics (CloudWatch)"]
    loki["Loki / OpenSearch Logs"]
    pd["PagerDuty / Slack Alerts"]
  end

  srv1 -->|W3C Traceparent| srv2
  srv1 -->|gRPC OTLP| collector
  srv2 -->|gRPC OTLP| collector
  collector --> tempo
  collector --> prom
  collector --> loki
  prom -->|Alert Thresholds| pd`;
      break;

    case 'blast_radius':
      mermaidCode = `flowchart TD
  subgraph Healthy_Zone["Healthy Core Services"]
    web["${primaryActor}"]
    apigw["${primaryIngress}"]
    stream["Live Video Engine (ISOLATED)"]
  end

  subgraph Degraded_Zone["Graceful Degradation Zone"]
    offer["${primaryService}"]
    cache["Local Fallback Cache (ACTIVE)"]
  end

  subgraph Outage_Zone["Outage Zone (Blast Radius Contained)"]
    kafka["${primaryTopic} (DOWN)"]
    db["Third-Party SaaS (DOWN)"]
  end

  web --> apigw
  apigw --> stream
  apigw --> offer
  offer -.->|Circuit Breaker OPEN| db
  offer -->|Serve Stale Offers| cache
  offer -.->|Buffer to Disk| kafka`;
      break;

    default:
      mermaidCode = `flowchart TD
  A["[${def.name}]"] --> B["Active Topology Model"]`;
  }

  // Draw.io Generic Domain XML Builder - 1:1 EXACT PARITY WITH MERMAID
  let cellId = 2;
  const drawioCells: string[] = [];

  switch (lensId) {
    case 'c4_component': {
      const boundId = cellId++;
      drawioCells.push(`
        <mxCell id="${boundId}" value="&lt;b&gt;${esc(primaryService)}&lt;/b&gt;&lt;br/&gt;&lt;font style=&quot;font-size: 10px; color: #475569;&quot;&gt;[Component Boundary]&lt;/font&gt;" style="swimlane;whiteSpace=wrap;html=1;startSize=28;fillColor=#F8FAFC;strokeColor=#0284C7;strokeWidth=2;dashed=1;arcSize=4;rounded=1;fontColor=#0F172A;align=left;spacingLeft=16;" vertex="1" parent="1">
          <mxGeometry x="60" y="60" width="660" height="380" as="geometry" />
        </mxCell>
      `);
      const ctrlId = cellId++;
      drawioCells.push(`
        <mxCell id="${ctrlId}" value="&lt;b&gt;OfferController&lt;/b&gt;&lt;br/&gt;&lt;font style=&quot;font-size: 10px;&quot;&gt;[REST Controller]&lt;br/&gt;Exposes /v1/action&lt;/font&gt;" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#0284C7;strokeColor=#0369A1;fontColor=#ffffff;arcSize=8;shadow=1;" vertex="1" parent="1">
          <mxGeometry x="90" y="120" width="170" height="70" as="geometry" />
        </mxCell>
      `);
      const authId = cellId++;
      drawioCells.push(`
        <mxCell id="${authId}" value="&lt;b&gt;AuthInterceptor&lt;/b&gt;&lt;br/&gt;&lt;font style=&quot;font-size: 10px;&quot;&gt;[Security Filter]&lt;br/&gt;Validates JWT claims&lt;/font&gt;" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#6366F1;strokeColor=#4F46E5;fontColor=#ffffff;arcSize=8;shadow=1;" vertex="1" parent="1">
          <mxGeometry x="90" y="240" width="170" height="70" as="geometry" />
        </mxCell>
      `);
      const bizId = cellId++;
      drawioCells.push(`
        <mxCell id="${bizId}" value="&lt;b&gt;${esc(primaryService)} Core&lt;/b&gt;&lt;br/&gt;&lt;font style=&quot;font-size: 10px;&quot;&gt;[Domain Service]&lt;br/&gt;Business rules &amp; ML scores&lt;/font&gt;" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#0F766E;strokeColor=#115E59;fontColor=#ffffff;arcSize=8;shadow=1;" vertex="1" parent="1">
          <mxGeometry x="300" y="180" width="180" height="75" as="geometry" />
        </mxCell>
      `);
      const repoId = cellId++;
      drawioCells.push(`
        <mxCell id="${repoId}" value="&lt;b&gt;${esc(primaryDb)} Repo&lt;/b&gt;&lt;br/&gt;&lt;font style=&quot;font-size: 10px;&quot;&gt;[Data Adapter]&lt;br/&gt;Client wrapper&lt;/font&gt;" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#D97706;strokeColor=#B45309;fontColor=#ffffff;arcSize=8;shadow=1;" vertex="1" parent="1">
          <mxGeometry x="510" y="120" width="170" height="70" as="geometry" />
        </mxCell>
      `);
      const pubId = cellId++;
      drawioCells.push(`
        <mxCell id="${pubId}" value="&lt;b&gt;${esc(primaryTopic)} Pub&lt;/b&gt;&lt;br/&gt;&lt;font style=&quot;font-size: 10px;&quot;&gt;[Messaging Adapter]&lt;br/&gt;Outbox publisher&lt;/font&gt;" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#8B5CF6;strokeColor=#7C3AED;fontColor=#ffffff;arcSize=8;shadow=1;" vertex="1" parent="1">
          <mxGeometry x="510" y="240" width="170" height="70" as="geometry" />
        </mxCell>
      `);
      const depBoundId = cellId++;
      drawioCells.push(`
        <mxCell id="${depBoundId}" value="&lt;b&gt;External Infrastructure&lt;/b&gt;" style="swimlane;whiteSpace=wrap;html=1;startSize=28;fillColor=#F8FAFC;strokeColor=#64748B;strokeWidth=2;dashed=1;arcSize=4;rounded=1;fontColor=#0F172A;align=left;spacingLeft=16;" vertex="1" parent="1">
          <mxGeometry x="760" y="60" width="260" height="380" as="geometry" />
        </mxCell>
      `);
      const dbId = cellId++;
      drawioCells.push(`
        <mxCell id="${dbId}" value="&lt;b&gt;${esc(primaryDb)}&lt;/b&gt;&lt;br/&gt;&lt;font style=&quot;font-size: 10px;&quot;&gt;[State Store]&lt;/font&gt;" style="shape=cylinder3;whiteSpace=wrap;html=1;boundedLbl=1;backgroundOutline=1;size=10;fillColor=#F59E0B;strokeColor=#D97706;fontColor=#000000;shadow=1;" vertex="1" parent="1">
          <mxGeometry x="800" y="115" width="180" height="80" as="geometry" />
        </mxCell>
      `);
      const kafkaId = cellId++;
      drawioCells.push(`
        <mxCell id="${kafkaId}" value="&lt;b&gt;${esc(primaryTopic)}&lt;/b&gt;&lt;br/&gt;&lt;font style=&quot;font-size: 10px;&quot;&gt;[Event Stream]&lt;/font&gt;" style="shape=process;whiteSpace=wrap;html=1;backgroundOutline=1;fillColor=#C084FC;strokeColor=#9333EA;fontColor=#ffffff;shadow=1;" vertex="1" parent="1">
          <mxGeometry x="800" y="240" width="180" height="70" as="geometry" />
        </mxCell>
      `);
      drawioCells.push(`
        <mxCell id="${cellId++}" value="HTTP Request" style="edgeStyle=orthogonalEdgeStyle;rounded=1;strokeColor=#0284C7;strokeWidth=1.5;fontSize=10;" edge="1" parent="1" source="${ctrlId}" target="${authId}"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="${cellId++}" value="Authorize" style="edgeStyle=orthogonalEdgeStyle;rounded=1;strokeColor=#0284C7;strokeWidth=1.5;fontSize=10;" edge="1" parent="1" source="${authId}" target="${bizId}"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="${cellId++}" value="Query / Persist" style="edgeStyle=orthogonalEdgeStyle;rounded=1;strokeColor=#0284C7;strokeWidth=1.5;fontSize=10;" edge="1" parent="1" source="${bizId}" target="${repoId}"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="${cellId++}" value="Publish Event" style="edgeStyle=orthogonalEdgeStyle;rounded=1;strokeColor=#8B5CF6;strokeWidth=1.5;fontSize=10;" edge="1" parent="1" source="${bizId}" target="${pubId}"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="${cellId++}" value="AWS SDK (Port 443)" style="edgeStyle=orthogonalEdgeStyle;rounded=1;strokeColor=#D97706;strokeWidth=2;fontSize=10;" edge="1" parent="1" source="${repoId}" target="${dbId}"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="${cellId++}" value="TCP 9092" style="edgeStyle=orthogonalEdgeStyle;rounded=1;strokeColor=#8B5CF6;strokeWidth=2;fontSize=10;" edge="1" parent="1" source="${pubId}" target="${kafkaId}"><mxGeometry relative="1" as="geometry"/></mxCell>
      `);
      break;
    }

    case 'domain_model': {
      const u1 = cellId++;
      drawioCells.push(`
        <mxCell id="${u1}" value="&lt;b&gt;&lt;font color=&quot;#ffffff&quot;&gt;User&lt;/font&gt;&lt;/b&gt;&lt;hr style=&quot;margin: 4px 0;&quot;/&gt;&lt;font color=&quot;#0F172A&quot;&gt;+ id: UUID [PK]&lt;br/&gt;+ email: String&lt;br/&gt;+ tier: SubscriptionTier&lt;hr style=&quot;margin: 4px 0;&quot;/&gt;+ login()&lt;br/&gt;+ upgradeTier()&lt;/font&gt;" style="swimlane;fontStyle=1;align=center;verticalAlign=top;childLayout=stackLayout;horizontal=1;startSize=28;horizontalStack=0;collapsible=1;marginBottom=0;whiteSpace=wrap;html=1;fillColor=#1E293B;swimlaneFillColor=#FFFFFF;strokeColor=#0F172A;fontColor=#0F172A;rounded=1;arcSize=6;shadow=1;" vertex="1" parent="1">
          <mxGeometry x="80" y="80" width="260" height="180" as="geometry" />
        </mxCell>
      `);
      const s1 = cellId++;
      drawioCells.push(`
        <mxCell id="${s1}" value="&lt;b&gt;&lt;font color=&quot;#ffffff&quot;&gt;Subscription&lt;/font&gt;&lt;/b&gt;&lt;hr style=&quot;margin: 4px 0;&quot;/&gt;&lt;font color=&quot;#0F172A&quot;&gt;+ id: UUID [PK]&lt;br/&gt;+ userId: UUID [FK]&lt;br/&gt;+ status: SubscriptionStatus&lt;br/&gt;+ nextBillingDate: Date&lt;hr style=&quot;margin: 4px 0;&quot;/&gt;+ renew()&lt;br/&gt;+ cancel()&lt;/font&gt;" style="swimlane;fontStyle=1;align=center;verticalAlign=top;childLayout=stackLayout;horizontal=1;startSize=28;horizontalStack=0;collapsible=1;marginBottom=0;whiteSpace=wrap;html=1;fillColor=#1E293B;swimlaneFillColor=#FFFFFF;strokeColor=#0F172A;fontColor=#0F172A;rounded=1;arcSize=6;shadow=1;" vertex="1" parent="1">
          <mxGeometry x="420" y="80" width="260" height="180" as="geometry" />
        </mxCell>
      `);
      const o1 = cellId++;
      drawioCells.push(`
        <mxCell id="${o1}" value="&lt;b&gt;&lt;font color=&quot;#ffffff&quot;&gt;Offer&lt;/font&gt;&lt;/b&gt;&lt;hr style=&quot;margin: 4px 0;&quot;/&gt;&lt;font color=&quot;#0F172A&quot;&gt;+ id: UUID [PK]&lt;br/&gt;+ title: String&lt;br/&gt;+ discount: Float&lt;br/&gt;+ expiresAt: Date&lt;hr style=&quot;margin: 4px 0;&quot;/&gt;+ isValid()&lt;/font&gt;" style="swimlane;fontStyle=1;align=center;verticalAlign=top;childLayout=stackLayout;horizontal=1;startSize=28;horizontalStack=0;collapsible=1;marginBottom=0;whiteSpace=wrap;html=1;fillColor=#1E293B;swimlaneFillColor=#FFFFFF;strokeColor=#0F172A;fontColor=#0F172A;rounded=1;arcSize=6;shadow=1;" vertex="1" parent="1">
          <mxGeometry x="80" y="320" width="260" height="180" as="geometry" />
        </mxCell>
      `);
      const p1 = cellId++;
      drawioCells.push(`
        <mxCell id="${p1}" value="&lt;b&gt;&lt;font color=&quot;#ffffff&quot;&gt;Payment&lt;/font&gt;&lt;/b&gt;&lt;hr style=&quot;margin: 4px 0;&quot;/&gt;&lt;font color=&quot;#0F172A&quot;&gt;+ id: UUID [PK]&lt;br/&gt;+ subscriptionId: UUID [FK]&lt;br/&gt;+ amount: Decimal&lt;br/&gt;+ status: String&lt;hr style=&quot;margin: 4px 0;&quot;/&gt;+ charge()&lt;br/&gt;+ refund()&lt;/font&gt;" style="swimlane;fontStyle=1;align=center;verticalAlign=top;childLayout=stackLayout;horizontal=1;startSize=28;horizontalStack=0;collapsible=1;marginBottom=0;whiteSpace=wrap;html=1;fillColor=#1E293B;swimlaneFillColor=#FFFFFF;strokeColor=#0F172A;fontColor=#0F172A;rounded=1;arcSize=6;shadow=1;" vertex="1" parent="1">
          <mxGeometry x="420" y="320" width="260" height="180" as="geometry" />
        </mxCell>
      `);
      drawioCells.push(`
        <mxCell id="${cellId++}" value="1 holds 1" style="edgeStyle=orthogonalEdgeStyle;rounded=1;strokeColor=#475569;strokeWidth=2;fontSize=10;" edge="1" parent="1" source="${u1}" target="${s1}"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="${cellId++}" value="1 receives many" style="edgeStyle=orthogonalEdgeStyle;rounded=1;strokeColor=#475569;strokeWidth=2;fontSize=10;" edge="1" parent="1" source="${u1}" target="${o1}"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="${cellId++}" value="1 generates many" style="edgeStyle=orthogonalEdgeStyle;rounded=1;strokeColor=#475569;strokeWidth=2;fontSize=10;" edge="1" parent="1" source="${s1}" target="${p1}"><mxGeometry relative="1" as="geometry"/></mxCell>
      `);
      break;
    }

    case 'dfd': {
      // 1. External Entities Swimlane
      const extBoundId = cellId++;
      drawioCells.push(`
        <mxCell id="${extBoundId}" value="&lt;b&gt;External Entities&lt;/b&gt;" style="swimlane;whiteSpace=wrap;html=1;startSize=28;fillColor=#F8FAFC;strokeColor=#64748B;strokeWidth=1.5;dashed=1;rounded=1;arcSize=4;fontColor=#0F172A;align=left;spacingLeft=16;" vertex="1" parent="1">
          <mxGeometry x="60" y="50" width="960" height="120" as="geometry" />
        </mxCell>
      `);
      const e1 = cellId++;
      drawioCells.push(`
        <mxCell id="${e1}" value="&lt;b&gt;[User / Subscriber]&lt;/b&gt;&lt;br/&gt;&lt;font style=&quot;font-size: 10px; color: #64748B;&quot;&gt;External Entity&lt;/font&gt;" style="whiteSpace=wrap;html=1;fillColor=#F1F5F9;strokeColor=#64748B;fontColor=#0F172A;rounded=0;strokeWidth=2;shadow=1;" vertex="1" parent="1">
          <mxGeometry x="100" y="85" width="180" height="65" as="geometry" />
        </mxCell>
      `);
      const e2 = cellId++;
      drawioCells.push(`
        <mxCell id="${e2}" value="&lt;b&gt;[Billing SaaS Provider]&lt;/b&gt;&lt;br/&gt;&lt;font style=&quot;font-size: 10px; color: #64748B;&quot;&gt;External Entity&lt;/font&gt;" style="whiteSpace=wrap;html=1;fillColor=#F1F5F9;strokeColor=#64748B;fontColor=#0F172A;rounded=0;strokeWidth=2;shadow=1;" vertex="1" parent="1">
          <mxGeometry x="800" y="85" width="180" height="65" as="geometry" />
        </mxCell>
      `);

      // 2. Processes Swimlane
      const procBoundId = cellId++;
      drawioCells.push(`
        <mxCell id="${procBoundId}" value="&lt;b&gt;Processes&lt;/b&gt;" style="swimlane;whiteSpace=wrap;html=1;startSize=28;fillColor=#F8FAFC;strokeColor=#2563EB;strokeWidth=1.5;dashed=1;rounded=1;arcSize=4;fontColor=#0F172A;align=left;spacingLeft=16;" vertex="1" parent="1">
          <mxGeometry x="60" y="200" width="960" height="140" as="geometry" />
        </mxCell>
      `);
      const p1 = cellId++;
      drawioCells.push(`
        <mxCell id="${p1}" value="&lt;b&gt;1.0&lt;/b&gt;&lt;br/&gt;Ingest Request" style="ellipse;whiteSpace=wrap;html=1;fillColor=#DBEAFE;strokeColor=#2563EB;fontColor=#1E3A8A;strokeWidth=2;shadow=1;" vertex="1" parent="1">
          <mxGeometry x="120" y="225" width="150" height="90" as="geometry" />
        </mxCell>
      `);
      const p2 = cellId++;
      drawioCells.push(`
        <mxCell id="${p2}" value="&lt;b&gt;2.0&lt;/b&gt;&lt;br/&gt;Calculate Offers" style="ellipse;whiteSpace=wrap;html=1;fillColor=#DBEAFE;strokeColor=#2563EB;fontColor=#1E3A8A;strokeWidth=2;shadow=1;" vertex="1" parent="1">
          <mxGeometry x="465" y="225" width="150" height="90" as="geometry" />
        </mxCell>
      `);
      const p3 = cellId++;
      drawioCells.push(`
        <mxCell id="${p3}" value="&lt;b&gt;3.0&lt;/b&gt;&lt;br/&gt;Process Order" style="ellipse;whiteSpace=wrap;html=1;fillColor=#DBEAFE;strokeColor=#2563EB;fontColor=#1E3A8A;strokeWidth=2;shadow=1;" vertex="1" parent="1">
          <mxGeometry x="810" y="225" width="150" height="90" as="geometry" />
        </mxCell>
      `);

      // 3. Data Stores Swimlane
      const storeBoundId = cellId++;
      drawioCells.push(`
        <mxCell id="${storeBoundId}" value="&lt;b&gt;Data Stores&lt;/b&gt;" style="swimlane;whiteSpace=wrap;html=1;startSize=28;fillColor=#F8FAFC;strokeColor=#D97706;strokeWidth=1.5;dashed=1;rounded=1;arcSize=4;fontColor=#0F172A;align=left;spacingLeft=16;" vertex="1" parent="1">
          <mxGeometry x="60" y="370" width="960" height="140" as="geometry" />
        </mxCell>
      `);
      const d1 = cellId++;
      drawioCells.push(`
        <mxCell id="${d1}" value="&lt;b&gt;D1: User Profile Store&lt;/b&gt;" style="shape=cylinder3;whiteSpace=wrap;html=1;boundedLbl=1;backgroundOutline=1;size=10;fillColor=#FEF3C7;strokeColor=#D97706;fontColor=#78350F;shadow=1;" vertex="1" parent="1">
          <mxGeometry x="280" y="405" width="200" height="80" as="geometry" />
        </mxCell>
      `);
      const d2 = cellId++;
      drawioCells.push(`
        <mxCell id="${d2}" value="&lt;b&gt;D2: Order Ledger Store&lt;/b&gt;" style="shape=cylinder3;whiteSpace=wrap;html=1;boundedLbl=1;backgroundOutline=1;size=10;fillColor=#FEF3C7;strokeColor=#D97706;fontColor=#78350F;shadow=1;" vertex="1" parent="1">
          <mxGeometry x="660" y="405" width="200" height="80" as="geometry" />
        </mxCell>
      `);

      // Connecting Edges (Exact 1:1 with Mermaid)
      drawioCells.push(`
        <mxCell id="${cellId++}" value="User Credentials" style="edgeStyle=orthogonalEdgeStyle;rounded=1;strokeColor=#2563EB;strokeWidth=1.5;fontSize=10;" edge="1" parent="1" source="${e1}" target="${p1}"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="${cellId++}" value="User ID" style="edgeStyle=orthogonalEdgeStyle;rounded=1;strokeColor=#2563EB;strokeWidth=1.5;fontSize=10;" edge="1" parent="1" source="${p1}" target="${d1}"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="${cellId++}" value="Profile State" style="edgeStyle=orthogonalEdgeStyle;rounded=1;strokeColor=#D97706;strokeWidth=1.5;fontSize=10;" edge="1" parent="1" source="${d1}" target="${p2}"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="${cellId++}" value="Personalized Offers" style="edgeStyle=orthogonalEdgeStyle;rounded=1;strokeColor=#2563EB;strokeWidth=1.5;fontSize=10;" edge="1" parent="1" source="${p2}" target="${e1}"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="${cellId++}" value="Selected Offer" style="edgeStyle=orthogonalEdgeStyle;rounded=1;strokeColor=#2563EB;strokeWidth=1.5;fontSize=10;" edge="1" parent="1" source="${e1}" target="${p3}"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="${cellId++}" value="Payment Auth" style="edgeStyle=orthogonalEdgeStyle;rounded=1;strokeColor=#2563EB;strokeWidth=1.5;fontSize=10;" edge="1" parent="1" source="${p3}" target="${e2}"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="${cellId++}" value="Transaction Record" style="edgeStyle=orthogonalEdgeStyle;rounded=1;strokeColor=#D97706;strokeWidth=1.5;fontSize=10;" edge="1" parent="1" source="${p3}" target="${d2}"><mxGeometry relative="1" as="geometry"/></mxCell>
      `);
      break;
    }

    case 'erd_schema': {
      const t1 = cellId++;
      drawioCells.push(`
        <mxCell id="${t1}" value="&lt;b&gt;&lt;font color=&quot;#ffffff&quot;&gt;USER&lt;/font&gt;&lt;/b&gt;&lt;hr style=&quot;margin: 4px 0;&quot;/&gt;&lt;font color=&quot;#0F172A&quot;&gt;+ id: UUID [PK]&lt;br/&gt;+ email: VARCHAR(255)&lt;br/&gt;+ country_code: VARCHAR(2)&lt;br/&gt;+ created_at: TIMESTAMP&lt;/font&gt;" style="swimlane;fontStyle=1;align=center;verticalAlign=top;childLayout=stackLayout;horizontal=1;startSize=28;horizontalStack=0;collapsible=1;marginBottom=0;whiteSpace=wrap;html=1;fillColor=#1E293B;swimlaneFillColor=#FFFFFF;strokeColor=#0F172A;fontColor=#0F172A;rounded=1;arcSize=6;shadow=1;" vertex="1" parent="1">
          <mxGeometry x="80" y="80" width="260" height="180" as="geometry" />
        </mxCell>
      `);
      const t2 = cellId++;
      drawioCells.push(`
        <mxCell id="${t2}" value="&lt;b&gt;&lt;font color=&quot;#ffffff&quot;&gt;SUBSCRIPTION&lt;/font&gt;&lt;/b&gt;&lt;hr style=&quot;margin: 4px 0;&quot;/&gt;&lt;font color=&quot;#0F172A&quot;&gt;+ id: UUID [PK]&lt;br/&gt;+ user_id: UUID [FK]&lt;br/&gt;+ plan_id: VARCHAR(64)&lt;br/&gt;+ status: VARCHAR(32)&lt;br/&gt;+ current_period_end: TIMESTAMP&lt;/font&gt;" style="swimlane;fontStyle=1;align=center;verticalAlign=top;childLayout=stackLayout;horizontal=1;startSize=28;horizontalStack=0;collapsible=1;marginBottom=0;whiteSpace=wrap;html=1;fillColor=#1E293B;swimlaneFillColor=#FFFFFF;strokeColor=#0F172A;fontColor=#0F172A;rounded=1;arcSize=6;shadow=1;" vertex="1" parent="1">
          <mxGeometry x="440" y="80" width="270" height="190" as="geometry" />
        </mxCell>
      `);
      const t3 = cellId++;
      drawioCells.push(`
        <mxCell id="${t3}" value="&lt;b&gt;&lt;font color=&quot;#ffffff&quot;&gt;OFFER_REDEMPTION&lt;/font&gt;&lt;/b&gt;&lt;hr style=&quot;margin: 4px 0;&quot;/&gt;&lt;font color=&quot;#0F172A&quot;&gt;+ id: UUID [PK]&lt;br/&gt;+ user_id: UUID [FK]&lt;br/&gt;+ offer_id: UUID&lt;br/&gt;+ promo_code: VARCHAR(32)&lt;br/&gt;+ redeemed_at: TIMESTAMP&lt;/font&gt;" style="swimlane;fontStyle=1;align=center;verticalAlign=top;childLayout=stackLayout;horizontal=1;startSize=28;horizontalStack=0;collapsible=1;marginBottom=0;whiteSpace=wrap;html=1;fillColor=#1E293B;swimlaneFillColor=#FFFFFF;strokeColor=#0F172A;fontColor=#0F172A;rounded=1;arcSize=6;shadow=1;" vertex="1" parent="1">
          <mxGeometry x="80" y="340" width="260" height="190" as="geometry" />
        </mxCell>
      `);
      const t4 = cellId++;
      drawioCells.push(`
        <mxCell id="${t4}" value="&lt;b&gt;&lt;font color=&quot;#ffffff&quot;&gt;INVOICE&lt;/font&gt;&lt;/b&gt;&lt;hr style=&quot;margin: 4px 0;&quot;/&gt;&lt;font color=&quot;#0F172A&quot;&gt;+ id: UUID [PK]&lt;br/&gt;+ subscription_id: UUID [FK]&lt;br/&gt;+ amount: DECIMAL(10,2)&lt;br/&gt;+ currency: VARCHAR(3)&lt;br/&gt;+ status: VARCHAR(32)&lt;/font&gt;" style="swimlane;fontStyle=1;align=center;verticalAlign=top;childLayout=stackLayout;horizontal=1;startSize=28;horizontalStack=0;collapsible=1;marginBottom=0;whiteSpace=wrap;html=1;fillColor=#1E293B;swimlaneFillColor=#FFFFFF;strokeColor=#0F172A;fontColor=#0F172A;rounded=1;arcSize=6;shadow=1;" vertex="1" parent="1">
          <mxGeometry x="440" y="340" width="270" height="190" as="geometry" />
        </mxCell>
      `);
      drawioCells.push(`
        <mxCell id="${cellId++}" value="holds" style="endArrow=ERmany;startArrow=ERone;html=1;strokeColor=#475569;strokeWidth=2;fontSize=10;" edge="1" parent="1" source="${t1}" target="${t2}"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="${cellId++}" value="redeems" style="endArrow=ERmany;startArrow=ERone;html=1;strokeColor=#475569;strokeWidth=2;fontSize=10;" edge="1" parent="1" source="${t1}" target="${t3}"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="${cellId++}" value="generates" style="endArrow=ERmany;startArrow=ERone;html=1;strokeColor=#475569;strokeWidth=2;fontSize=10;" edge="1" parent="1" source="${t2}" target="${t4}"><mxGeometry relative="1" as="geometry"/></mxCell>
      `);
      break;
    }

    case 'dynamodb_patterns': {
      // 1. Single-Table Access Patterns Subgraph
      const apBoundId = cellId++;
      drawioCells.push(`
        <mxCell id="${apBoundId}" value="&lt;b&gt;Single-Table Access Patterns&lt;/b&gt;" style="swimlane;whiteSpace=wrap;html=1;startSize=28;fillColor=#F8FAFC;strokeColor=#0284C7;strokeWidth=1.5;dashed=1;rounded=1;arcSize=4;fontColor=#0F172A;align=left;spacingLeft=16;" vertex="1" parent="1">
          <mxGeometry x="60" y="60" width="380" height="420" as="geometry" />
        </mxCell>
      `);
      const q1 = cellId++;
      drawioCells.push(`
        <mxCell id="${q1}" value="&lt;b&gt;Query 1: Get User Profile&lt;/b&gt;&lt;br/&gt;&lt;font style=&quot;font-size: 10px; color: #0284C7;&quot;&gt;PK: USER#&amp;lt;id&amp;gt; | SK: METADATA&lt;/font&gt;" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#FFFFFF;strokeColor=#0284C7;fontColor=#0F172A;shadow=1;" vertex="1" parent="1">
          <mxGeometry x="85" y="110" width="330" height="80" as="geometry" />
        </mxCell>
      `);
      const q2 = cellId++;
      drawioCells.push(`
        <mxCell id="${q2}" value="&lt;b&gt;Query 2: List User Subscriptions&lt;/b&gt;&lt;br/&gt;&lt;font style=&quot;font-size: 10px; color: #0284C7;&quot;&gt;PK: USER#&amp;lt;id&amp;gt; | SK: SUB#&amp;lt;id&amp;gt;&lt;/font&gt;" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#FFFFFF;strokeColor=#0284C7;fontColor=#0F172A;shadow=1;" vertex="1" parent="1">
          <mxGeometry x="85" y="220" width="330" height="80" as="geometry" />
        </mxCell>
      `);
      const q3 = cellId++;
      drawioCells.push(`
        <mxCell id="${q3}" value="&lt;b&gt;Query 3: GSI1 Lookup by Email&lt;/b&gt;&lt;br/&gt;&lt;font style=&quot;font-size: 10px; color: #0284C7;&quot;&gt;GSI1-PK: EMAIL#&amp;lt;email&amp;gt; | GSI1-SK: USER#&amp;lt;id&amp;gt;&lt;/font&gt;" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#FFFFFF;strokeColor=#0284C7;fontColor=#0F172A;shadow=1;" vertex="1" parent="1">
          <mxGeometry x="85" y="330" width="330" height="80" as="geometry" />
        </mxCell>
      `);

      // 2. DynamoTable Subgraph
      const tableBoundId = cellId++;
      drawioCells.push(`
        <mxCell id="${tableBoundId}" value="&lt;b&gt;DAZN Core DynamoDB Table&lt;/b&gt;" style="swimlane;whiteSpace=wrap;html=1;startSize=28;fillColor=#FFFBEB;strokeColor=#D97706;strokeWidth=1.5;dashed=1;rounded=1;arcSize=4;fontColor=#78350F;align=left;spacingLeft=16;" vertex="1" parent="1">
          <mxGeometry x="480" y="60" width="500" height="420" as="geometry" />
        </mxCell>
      `);
      const tableCard = cellId++;
      drawioCells.push(`
        <mxCell id="${tableCard}" value="&lt;b&gt;DAZN_Production_Table&lt;/b&gt;&lt;br/&gt;&lt;font style=&quot;font-size: 10px; color: #64748B;&quot;&gt;Billing Mode: PAY_PER_REQUEST | Sub-10ms Gateway Endpoint&lt;/font&gt;" style="swimlane;whiteSpace=wrap;html=1;startSize=26;fillColor=#FFFFFF;strokeColor=#D97706;strokeWidth=2;rounded=1;arcSize=4;fontColor=#78350F;align=left;spacingLeft=12;" vertex="1" parent="1">
          <mxGeometry x="510" y="105" width="440" height="350" as="geometry" />
        </mxCell>
      `);
      const row1 = cellId++;
      drawioCells.push(`
        <mxCell id="${row1}" value="&lt;b&gt;User Profile Item Collection&lt;/b&gt;&lt;br/&gt;&lt;font style=&quot;font-size: 10px; color: #475569;&quot;&gt;PK: USER#&amp;lt;userId&amp;gt; | SK: METADATA&lt;/font&gt;" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#FEF3C7;strokeColor=#D97706;fontColor=#78350F;shadow=1;" vertex="1" parent="1">
          <mxGeometry x="530" y="155" width="400" height="65" as="geometry" />
        </mxCell>
      `);
      const row2 = cellId++;
      drawioCells.push(`
        <mxCell id="${row2}" value="&lt;b&gt;Subscription Item Collection&lt;/b&gt;&lt;br/&gt;&lt;font style=&quot;font-size: 10px; color: #475569;&quot;&gt;PK: USER#&amp;lt;userId&amp;gt; | SK: SUB#&amp;lt;subscriptionId&amp;gt;&lt;/font&gt;" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#FEF3C7;strokeColor=#D97706;fontColor=#78350F;shadow=1;" vertex="1" parent="1">
          <mxGeometry x="530" y="245" width="400" height="65" as="geometry" />
        </mxCell>
      `);
      const row3 = cellId++;
      drawioCells.push(`
        <mxCell id="${row3}" value="&lt;b&gt;GSI1 Email Index Collection&lt;/b&gt;&lt;br/&gt;&lt;font style=&quot;font-size: 10px; color: #475569;&quot;&gt;GSI1-PK: EMAIL#&amp;lt;email&amp;gt; | GSI1-SK: USER#&amp;lt;userId&amp;gt;&lt;/font&gt;" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#FEF3C7;strokeColor=#D97706;fontColor=#78350F;shadow=1;" vertex="1" parent="1">
          <mxGeometry x="530" y="335" width="400" height="65" as="geometry" />
        </mxCell>
      `);

      // Connecting Edges
      drawioCells.push(`
        <mxCell id="${cellId++}" value="sub-5ms GetItem" style="edgeStyle=orthogonalEdgeStyle;rounded=1;strokeColor=#059669;strokeWidth=2;fontSize=10;" edge="1" parent="1" source="${q1}" target="${row1}"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="${cellId++}" value="sub-10ms Query begins_with" style="edgeStyle=orthogonalEdgeStyle;rounded=1;strokeColor=#059669;strokeWidth=2;fontSize=10;" edge="1" parent="1" source="${q2}" target="${row2}"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="${cellId++}" value="sub-10ms GSI1 Query" style="edgeStyle=orthogonalEdgeStyle;rounded=1;strokeColor=#059669;strokeWidth=2;fontSize=10;" edge="1" parent="1" source="${q3}" target="${row3}"><mxGeometry relative="1" as="geometry"/></mxCell>
      `);
      break;
    }

    case 'data_lineage': {
      // 1. Ingestion Subgraph
      const ingBound = cellId++;
      drawioCells.push(`
        <mxCell id="${ingBound}" value="&lt;b&gt;1. Real-time Ingestion&lt;/b&gt;" style="swimlane;whiteSpace=wrap;html=1;startSize=26;fillColor=#F8FAFC;strokeColor=#8B5CF6;strokeWidth=1.5;dashed=1;rounded=1;arcSize=4;fontColor=#0F172A;align=left;spacingLeft=12;" vertex="1" parent="1">
          <mxGeometry x="60" y="80" width="220" height="280" as="geometry" />
        </mxCell>
      `);
      const s1 = cellId++;
      drawioCells.push(`
        <mxCell id="${s1}" value="&lt;b&gt;${esc(primaryTopic)}&lt;/b&gt;" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#8B5CF6;strokeColor=#7C3AED;fontColor=#ffffff;shadow=1;" vertex="1" parent="1">
          <mxGeometry x="85" y="130" width="170" height="65" as="geometry" />
        </mxCell>
      `);
      const s2 = cellId++;
      drawioCells.push(`
        <mxCell id="${s2}" value="&lt;b&gt;Kinesis Firehose&lt;/b&gt;" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#0284C7;strokeColor=#0369A1;fontColor=#ffffff;shadow=1;" vertex="1" parent="1">
          <mxGeometry x="85" y="240" width="170" height="65" as="geometry" />
        </mxCell>
      `);

      // 2. Lake Subgraph
      const lakeBound = cellId++;
      drawioCells.push(`
        <mxCell id="${lakeBound}" value="&lt;b&gt;2. Raw S3 Lakehouse&lt;/b&gt;" style="swimlane;whiteSpace=wrap;html=1;startSize=26;fillColor=#F8FAFC;strokeColor=#D97706;strokeWidth=1.5;dashed=1;rounded=1;arcSize=4;fontColor=#0F172A;align=left;spacingLeft=12;" vertex="1" parent="1">
          <mxGeometry x="310" y="80" width="200" height="280" as="geometry" />
        </mxCell>
      `);
      const s3 = cellId++;
      drawioCells.push(`
        <mxCell id="${s3}" value="&lt;b&gt;S3 Raw Parquet&lt;/b&gt;&lt;br/&gt;Bucket" style="shape=cylinder3;whiteSpace=wrap;html=1;boundedLbl=1;backgroundOutline=1;size=10;fillColor=#FEF3C7;strokeColor=#D97706;fontColor=#78350F;shadow=1;" vertex="1" parent="1">
          <mxGeometry x="335" y="180" width="150" height="85" as="geometry" />
        </mxCell>
      `);

      // 3. Transformation Subgraph
      const procBound = cellId++;
      drawioCells.push(`
        <mxCell id="${procBound}" value="&lt;b&gt;3. Transformation&lt;/b&gt;" style="swimlane;whiteSpace=wrap;html=1;startSize=26;fillColor=#F8FAFC;strokeColor=#0F766E;strokeWidth=1.5;dashed=1;rounded=1;arcSize=4;fontColor=#0F172A;align=left;spacingLeft=12;" vertex="1" parent="1">
          <mxGeometry x="540" y="80" width="220" height="280" as="geometry" />
        </mxCell>
      `);
      const s4 = cellId++;
      drawioCells.push(`
        <mxCell id="${s4}" value="&lt;b&gt;Spark / EMR Jobs&lt;/b&gt;" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#0F766E;strokeColor=#115E59;fontColor=#ffffff;shadow=1;" vertex="1" parent="1">
          <mxGeometry x="565" y="130" width="170" height="65" as="geometry" />
        </mxCell>
      `);
      const s5 = cellId++;
      drawioCells.push(`
        <mxCell id="${s5}" value="&lt;b&gt;dbt Transformation&lt;/b&gt;" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#0F766E;strokeColor=#115E59;fontColor=#ffffff;shadow=1;" vertex="1" parent="1">
          <mxGeometry x="565" y="240" width="170" height="65" as="geometry" />
        </mxCell>
      `);

      // 4. Serving Marts Subgraph
      const serveBound = cellId++;
      drawioCells.push(`
        <mxCell id="${serveBound}" value="&lt;b&gt;4. Serving Marts&lt;/b&gt;" style="swimlane;whiteSpace=wrap;html=1;startSize=26;fillColor=#F8FAFC;strokeColor=#2563EB;strokeWidth=1.5;dashed=1;rounded=1;arcSize=4;fontColor=#0F172A;align=left;spacingLeft=12;" vertex="1" parent="1">
          <mxGeometry x="790" y="80" width="220" height="280" as="geometry" />
        </mxCell>
      `);
      const s6 = cellId++;
      drawioCells.push(`
        <mxCell id="${s6}" value="&lt;b&gt;Snowflake Data Mart&lt;/b&gt;" style="shape=cylinder3;whiteSpace=wrap;html=1;boundedLbl=1;backgroundOutline=1;size=10;fillColor=#DBEAFE;strokeColor=#2563EB;fontColor=#1E3A8A;shadow=1;" vertex="1" parent="1">
          <mxGeometry x="815" y="130" width="170" height="80" as="geometry" />
        </mxCell>
      `);
      const s7 = cellId++;
      drawioCells.push(`
        <mxCell id="${s7}" value="&lt;b&gt;Looker Dashboards&lt;/b&gt;" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#1E293B;strokeColor=#0F172A;fontColor=#ffffff;shadow=1;" vertex="1" parent="1">
          <mxGeometry x="815" y="240" width="170" height="65" as="geometry" />
        </mxCell>
      `);

      // Connecting Edges
      drawioCells.push(`
        <mxCell id="${cellId++}" style="edgeStyle=orthogonalEdgeStyle;rounded=1;strokeColor=#8B5CF6;strokeWidth=2;" edge="1" parent="1" source="${s1}" target="${s2}"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="${cellId++}" style="edgeStyle=orthogonalEdgeStyle;rounded=1;strokeColor=#0284C7;strokeWidth=2;" edge="1" parent="1" source="${s2}" target="${s3}"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="${cellId++}" style="edgeStyle=orthogonalEdgeStyle;rounded=1;strokeColor=#D97706;strokeWidth=2;" edge="1" parent="1" source="${s3}" target="${s4}"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="${cellId++}" style="edgeStyle=orthogonalEdgeStyle;rounded=1;strokeColor=#0F766E;strokeWidth=2;" edge="1" parent="1" source="${s4}" target="${s5}"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="${cellId++}" style="edgeStyle=orthogonalEdgeStyle;rounded=1;strokeColor=#0F766E;strokeWidth=2;" edge="1" parent="1" source="${s5}" target="${s6}"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="${cellId++}" style="edgeStyle=orthogonalEdgeStyle;rounded=1;strokeColor=#2563EB;strokeWidth=2;" edge="1" parent="1" source="${s6}" target="${s7}"><mxGeometry relative="1" as="geometry"/></mxCell>
      `);
      break;
    }

    case 'event_driven': {
      // 1. Producers Subgraph
      const prodBound = cellId++;
      drawioCells.push(`
        <mxCell id="${prodBound}" value="&lt;b&gt;Event Producers&lt;/b&gt;" style="swimlane;whiteSpace=wrap;html=1;startSize=26;fillColor=#F8FAFC;strokeColor=#0284C7;strokeWidth=1.5;dashed=1;rounded=1;arcSize=4;fontColor=#0F172A;align=left;spacingLeft=12;" vertex="1" parent="1">
          <mxGeometry x="60" y="60" width="220" height="380" as="geometry" />
        </mxCell>
      `);
      const p1 = cellId++;
      drawioCells.push(`
        <mxCell id="${p1}" value="&lt;b&gt;Web / Mobile API&lt;/b&gt;" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#0284C7;strokeColor=#0369A1;fontColor=#ffffff;shadow=1;" vertex="1" parent="1">
          <mxGeometry x="85" y="120" width="170" height="65" as="geometry" />
        </mxCell>
      `);
      const p2 = cellId++;
      drawioCells.push(`
        <mxCell id="${p2}" value="&lt;b&gt;Billing Service&lt;/b&gt;" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#0284C7;strokeColor=#0369A1;fontColor=#ffffff;shadow=1;" vertex="1" parent="1">
          <mxGeometry x="85" y="260" width="170" height="65" as="geometry" />
        </mxCell>
      `);

      // 2. Kafka Subgraph
      const kafkaBound = cellId++;
      drawioCells.push(`
        <mxCell id="${kafkaBound}" value="&lt;b&gt;AWS MSK Kafka Cluster&lt;/b&gt;" style="swimlane;whiteSpace=wrap;html=1;startSize=26;fillColor=#FAF5FF;strokeColor=#9333EA;strokeWidth=1.5;dashed=1;rounded=1;arcSize=4;fontColor=#581C87;align=left;spacingLeft=12;" vertex="1" parent="1">
          <mxGeometry x="310" y="60" width="320" height="380" as="geometry" />
        </mxCell>
      `);
      const t1 = cellId++;
      drawioCells.push(`
        <mxCell id="${t1}" value="&lt;b&gt;offer-views-topic&lt;/b&gt;&lt;br/&gt;Partitions: 12" style="shape=process;whiteSpace=wrap;html=1;backgroundOutline=1;fillColor=#C084FC;strokeColor=#9333EA;fontColor=#ffffff;shadow=1;" vertex="1" parent="1">
          <mxGeometry x="340" y="110" width="260" height="60" as="geometry" />
        </mxCell>
      `);
      const t2 = cellId++;
      drawioCells.push(`
        <mxCell id="${t2}" value="&lt;b&gt;order-events-topic&lt;/b&gt;&lt;br/&gt;Partitions: 24" style="shape=process;whiteSpace=wrap;html=1;backgroundOutline=1;fillColor=#C084FC;strokeColor=#9333EA;fontColor=#ffffff;shadow=1;" vertex="1" parent="1">
          <mxGeometry x="340" y="200" width="260" height="60" as="geometry" />
        </mxCell>
      `);
      const dlq = cellId++;
      drawioCells.push(`
        <mxCell id="${dlq}" value="&lt;b&gt;orders-dlq&lt;/b&gt;&lt;br/&gt;Retention: 14 Days" style="shape=process;whiteSpace=wrap;html=1;backgroundOutline=1;fillColor=#FCA5A5;strokeColor=#DC2626;fontColor=#7F1D1D;shadow=1;" vertex="1" parent="1">
          <mxGeometry x="340" y="310" width="260" height="60" as="geometry" />
        </mxCell>
      `);

      // 3. Consumers Subgraph
      const conBound = cellId++;
      drawioCells.push(`
        <mxCell id="${conBound}" value="&lt;b&gt;Consumer Groups&lt;/b&gt;" style="swimlane;whiteSpace=wrap;html=1;startSize=26;fillColor=#F8FAFC;strokeColor=#0F766E;strokeWidth=1.5;dashed=1;rounded=1;arcSize=4;fontColor=#0F172A;align=left;spacingLeft=12;" vertex="1" parent="1">
          <mxGeometry x="660" y="60" width="250" height="380" as="geometry" />
        </mxCell>
      `);
      const c1 = cellId++;
      drawioCells.push(`
        <mxCell id="${c1}" value="&lt;b&gt;Targeting Engine&lt;/b&gt;" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#0F766E;strokeColor=#115E59;fontColor=#ffffff;shadow=1;" vertex="1" parent="1">
          <mxGeometry x="690" y="110" width="190" height="60" as="geometry" />
        </mxCell>
      `);
      const c2 = cellId++;
      drawioCells.push(`
        <mxCell id="${c2}" value="&lt;b&gt;Analytics Worker&lt;/b&gt;" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#0F766E;strokeColor=#115E59;fontColor=#ffffff;shadow=1;" vertex="1" parent="1">
          <mxGeometry x="690" y="200" width="190" height="60" as="geometry" />
        </mxCell>
      `);
      const c3 = cellId++;
      drawioCells.push(`
        <mxCell id="${c3}" value="&lt;b&gt;Notification Worker&lt;/b&gt;" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#0F766E;strokeColor=#115E59;fontColor=#ffffff;shadow=1;" vertex="1" parent="1">
          <mxGeometry x="690" y="310" width="190" height="60" as="geometry" />
        </mxCell>
      `);

      // Connecting Edges
      drawioCells.push(`
        <mxCell id="${cellId++}" value="Publish" style="edgeStyle=orthogonalEdgeStyle;rounded=1;strokeColor=#0284C7;strokeWidth=2;" edge="1" parent="1" source="${p1}" target="${t1}"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="${cellId++}" value="Publish" style="edgeStyle=orthogonalEdgeStyle;rounded=1;strokeColor=#0284C7;strokeWidth=2;" edge="1" parent="1" source="${p2}" target="${t2}"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="${cellId++}" style="edgeStyle=orthogonalEdgeStyle;rounded=1;strokeColor=#0F766E;strokeWidth=1.5;" edge="1" parent="1" source="${t1}" target="${c1}"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="${cellId++}" style="edgeStyle=orthogonalEdgeStyle;rounded=1;strokeColor=#0F766E;strokeWidth=1.5;" edge="1" parent="1" source="${t2}" target="${c2}"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="${cellId++}" style="edgeStyle=orthogonalEdgeStyle;rounded=1;strokeColor=#0F766E;strokeWidth=1.5;" edge="1" parent="1" source="${t2}" target="${c3}"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="${cellId++}" value="Failures" style="edgeStyle=orthogonalEdgeStyle;rounded=1;strokeColor=#DC2626;strokeWidth=1.5;dashed=1;" edge="1" parent="1" source="${t2}" target="${dlq}"><mxGeometry relative="1" as="geometry"/></mxCell>
      `);
      break;
    }

    case 'state_machine': {
      const s0 = cellId++;
      drawioCells.push(`
        <mxCell id="${s0}" value="" style="ellipse;fillColor=#0F172A;strokeColor=none;" vertex="1" parent="1">
          <mxGeometry x="60" y="165" width="30" height="30" as="geometry" />
        </mxCell>
      `);
      const s1 = cellId++;
      drawioCells.push(`
        <mxCell id="${s1}" value="&lt;b&gt;CREATED&lt;/b&gt;" style="rounded=1;arcSize=50;whiteSpace=wrap;html=1;fillColor=#F8FAFC;strokeColor=#475569;fontColor=#0F172A;strokeWidth=2;shadow=1;" vertex="1" parent="1">
          <mxGeometry x="140" y="150" width="130" height="60" as="geometry" />
        </mxCell>
      `);
      const s2 = cellId++;
      drawioCells.push(`
        <mxCell id="${s2}" value="&lt;b&gt;TRIAL&lt;/b&gt;" style="rounded=1;arcSize=50;whiteSpace=wrap;html=1;fillColor=#EFF6FF;strokeColor=#2563EB;fontColor=#1E3A8A;strokeWidth=2;shadow=1;" vertex="1" parent="1">
          <mxGeometry x="340" y="80" width="140" height="60" as="geometry" />
        </mxCell>
      `);
      const s3 = cellId++;
      drawioCells.push(`
        <mxCell id="${s3}" value="&lt;b&gt;ACTIVE&lt;/b&gt;" style="rounded=1;arcSize=50;whiteSpace=wrap;html=1;fillColor=#ECFDF5;strokeColor=#059669;fontColor=#065F46;strokeWidth=2;shadow=1;" vertex="1" parent="1">
          <mxGeometry x="550" y="150" width="140" height="60" as="geometry" />
        </mxCell>
      `);
      const s4 = cellId++;
      drawioCells.push(`
        <mxCell id="${s4}" value="&lt;b&gt;PAST_DUE&lt;/b&gt;" style="rounded=1;arcSize=50;whiteSpace=wrap;html=1;fillColor=#FFFBEB;strokeColor=#D97706;fontColor=#78350F;strokeWidth=2;shadow=1;" vertex="1" parent="1">
          <mxGeometry x="550" y="280" width="140" height="60" as="geometry" />
        </mxCell>
      `);
      const s5 = cellId++;
      drawioCells.push(`
        <mxCell id="${s5}" value="&lt;b&gt;CANCELLED&lt;/b&gt;" style="rounded=1;arcSize=50;whiteSpace=wrap;html=1;fillColor=#FEF2F2;strokeColor=#DC2626;fontColor=#991B1B;strokeWidth=2;shadow=1;" vertex="1" parent="1">
          <mxGeometry x="770" y="150" width="130" height="60" as="geometry" />
        </mxCell>
      `);
      const s6 = cellId++;
      drawioCells.push(`
        <mxCell id="${s6}" value="" style="ellipse;shape=doubleEllipse;fillColor=#0F172A;strokeColor=#475569;strokeWidth=2;" vertex="1" parent="1">
          <mxGeometry x="950" y="165" width="30" height="30" as="geometry" />
        </mxCell>
      `);
      drawioCells.push(`
        <mxCell id="${cellId++}" style="edgeStyle=orthogonalEdgeStyle;rounded=1;strokeColor=#475569;strokeWidth=1.5;" edge="1" parent="1" source="${s0}" target="${s1}"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="${cellId++}" value="Auto-Activate Trial" style="edgeStyle=orthogonalEdgeStyle;rounded=1;strokeColor=#2563EB;strokeWidth=1.5;fontSize=10;" edge="1" parent="1" source="${s1}" target="${s2}"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="${cellId++}" value="Payment Verified" style="edgeStyle=orthogonalEdgeStyle;rounded=1;strokeColor=#059669;strokeWidth=1.5;fontSize=10;" edge="1" parent="1" source="${s1}" target="${s3}"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="${cellId++}" value="First Billing Success" style="edgeStyle=orthogonalEdgeStyle;rounded=1;strokeColor=#059669;strokeWidth=1.5;fontSize=10;" edge="1" parent="1" source="${s2}" target="${s3}"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="${cellId++}" value="Payment Failed" style="edgeStyle=orthogonalEdgeStyle;rounded=1;strokeColor=#D97706;strokeWidth=1.5;fontSize=10;" edge="1" parent="1" source="${s3}" target="${s4}"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="${cellId++}" value="Dunning Retry Success" style="edgeStyle=orthogonalEdgeStyle;rounded=1;strokeColor=#059669;strokeWidth=1.5;fontSize=10;" edge="1" parent="1" source="${s4}" target="${s3}"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="${cellId++}" value="Max Retries Exceeded" style="edgeStyle=orthogonalEdgeStyle;rounded=1;strokeColor=#DC2626;strokeWidth=1.5;fontSize=10;" edge="1" parent="1" source="${s4}" target="${s5}"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="${cellId++}" value="User Cancels" style="edgeStyle=orthogonalEdgeStyle;rounded=1;strokeColor=#DC2626;strokeWidth=1.5;fontSize=10;" edge="1" parent="1" source="${s3}" target="${s5}"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="${cellId++}" style="edgeStyle=orthogonalEdgeStyle;rounded=1;strokeColor=#475569;strokeWidth=1.5;" edge="1" parent="1" source="${s5}" target="${s6}"><mxGeometry relative="1" as="geometry"/></mxCell>
      `);
      break;
    }

    case 'api_map': {
      // 1. Endpoints Subgraph
      const epBound = cellId++;
      drawioCells.push(`
        <mxCell id="${epBound}" value="&lt;b&gt;Public REST API v1&lt;/b&gt;" style="swimlane;whiteSpace=wrap;html=1;startSize=26;fillColor=#F8FAFC;strokeColor=#0284C7;strokeWidth=1.5;dashed=1;rounded=1;arcSize=4;fontColor=#0F172A;align=left;spacingLeft=12;" vertex="1" parent="1">
          <mxGeometry x="80" y="60" width="380" height="360" as="geometry" />
        </mxCell>
      `);
      const e1 = cellId++;
      drawioCells.push(`
        <mxCell id="${e1}" value="&lt;b&gt;GET /v1/offers&lt;/b&gt;&lt;br/&gt;Auth: Bearer JWT | Rate: 2000 req/s" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#FFFFFF;strokeColor=#0284C7;fontColor=#0F172A;shadow=1;" vertex="1" parent="1">
          <mxGeometry x="110" y="110" width="320" height="60" as="geometry" />
        </mxCell>
      `);
      const e2 = cellId++;
      drawioCells.push(`
        <mxCell id="${e2}" value="&lt;b&gt;POST /v1/checkout&lt;/b&gt;&lt;br/&gt;Auth: Scope orders:write | Idempotent" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#FFFFFF;strokeColor=#0284C7;fontColor=#0F172A;shadow=1;" vertex="1" parent="1">
          <mxGeometry x="110" y="200" width="320" height="60" as="geometry" />
        </mxCell>
      `);
      const e3 = cellId++;
      drawioCells.push(`
        <mxCell id="${e3}" value="&lt;b&gt;GET /v1/stream/token&lt;/b&gt;&lt;br/&gt;Auth: Entitlement Token | Rate: 5000 req/s" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#FFFFFF;strokeColor=#0284C7;fontColor=#0F172A;shadow=1;" vertex="1" parent="1">
          <mxGeometry x="110" y="290" width="320" height="60" as="geometry" />
        </mxCell>
      `);

      // 2. Services Subgraph
      const srvBound = cellId++;
      drawioCells.push(`
        <mxCell id="${srvBound}" value="&lt;b&gt;Internal Services&lt;/b&gt;" style="swimlane;whiteSpace=wrap;html=1;startSize=26;fillColor=#F8FAFC;strokeColor=#0F766E;strokeWidth=1.5;dashed=1;rounded=1;arcSize=4;fontColor=#0F172A;align=left;spacingLeft=12;" vertex="1" parent="1">
          <mxGeometry x="520" y="60" width="340" height="360" as="geometry" />
        </mxCell>
      `);
      const s1 = cellId++;
      drawioCells.push(`
        <mxCell id="${s1}" value="&lt;b&gt;Offer Service&lt;/b&gt;" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#0F766E;strokeColor=#115E59;fontColor=#ffffff;shadow=1;" vertex="1" parent="1">
          <mxGeometry x="550" y="110" width="280" height="60" as="geometry" />
        </mxCell>
      `);
      const s2 = cellId++;
      drawioCells.push(`
        <mxCell id="${s2}" value="&lt;b&gt;Order Service&lt;/b&gt;" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#0F766E;strokeColor=#115E59;fontColor=#ffffff;shadow=1;" vertex="1" parent="1">
          <mxGeometry x="550" y="200" width="280" height="60" as="geometry" />
        </mxCell>
      `);
      const s3 = cellId++;
      drawioCells.push(`
        <mxCell id="${s3}" value="&lt;b&gt;Playback Token Service&lt;/b&gt;" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#0F766E;strokeColor=#115E59;fontColor=#ffffff;shadow=1;" vertex="1" parent="1">
          <mxGeometry x="550" y="290" width="280" height="60" as="geometry" />
        </mxCell>
      `);

      // Connecting Edges
      drawioCells.push(`
        <mxCell id="${cellId++}" style="edgeStyle=orthogonalEdgeStyle;rounded=1;strokeColor=#0284C7;strokeWidth=2;" edge="1" parent="1" source="${e1}" target="${s1}"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="${cellId++}" style="edgeStyle=orthogonalEdgeStyle;rounded=1;strokeColor=#0284C7;strokeWidth=2;" edge="1" parent="1" source="${e2}" target="${s2}"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="${cellId++}" style="edgeStyle=orthogonalEdgeStyle;rounded=1;strokeColor=#0284C7;strokeWidth=2;" edge="1" parent="1" source="${e3}" target="${s3}"><mxGeometry relative="1" as="geometry"/></mxCell>
      `);
      break;
    }

    case 'user_flow': {
      const stepStart = cellId++;
      drawioCells.push(`
        <mxCell id="${stepStart}" value="&lt;b&gt;Launch App&lt;/b&gt;" style="rounded=1;arcSize=50;whiteSpace=wrap;html=1;fillColor=#2563EB;strokeColor=#1D4ED8;fontColor=#ffffff;shadow=1;" vertex="1" parent="1">
          <mxGeometry x="60" y="170" width="120" height="50" as="geometry" />
        </mxCell>
      `);
      const condLogin = cellId++;
      drawioCells.push(`
        <mxCell id="${condLogin}" value="Logged In?" style="rhombus;whiteSpace=wrap;html=1;fillColor=#FEF3C7;strokeColor=#D97706;fontColor=#78350F;shadow=1;" vertex="1" parent="1">
          <mxGeometry x="220" y="155" width="100" height="80" as="geometry" />
        </mxCell>
      `);
      const screenAuth = cellId++;
      drawioCells.push(`
        <mxCell id="${screenAuth}" value="&lt;b&gt;Show Login / Signup&lt;/b&gt;" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#EFF6FF;strokeColor=#2563EB;fontColor=#1E3A8A;shadow=1;" vertex="1" parent="1">
          <mxGeometry x="360" y="60" width="150" height="60" as="geometry" />
        </mxCell>
      `);
      const screenHome = cellId++;
      drawioCells.push(`
        <mxCell id="${screenHome}" value="&lt;b&gt;Home Screen&lt;/b&gt;&lt;br/&gt;Live Feeds" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#F8FAFC;strokeColor=#475569;fontColor=#0F172A;shadow=1;" vertex="1" parent="1">
          <mxGeometry x="360" y="240" width="160" height="60" as="geometry" />
        </mxCell>
      `);
      const screenSelect = cellId++;
      drawioCells.push(`
        <mxCell id="${screenSelect}" value="&lt;b&gt;Select Event or Offer&lt;/b&gt;" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#F8FAFC;strokeColor=#475569;fontColor=#0F172A;shadow=1;" vertex="1" parent="1">
          <mxGeometry x="560" y="240" width="160" height="60" as="geometry" />
        </mxCell>
      `);
      const condEnt = cellId++;
      drawioCells.push(`
        <mxCell id="${condEnt}" value="Active Subscription?" style="rhombus;whiteSpace=wrap;html=1;fillColor=#FEF3C7;strokeColor=#D97706;fontColor=#78350F;shadow=1;" vertex="1" parent="1">
          <mxGeometry x="760" y="225" width="120" height="90" as="geometry" />
        </mxCell>
      `);
      const screenPaywall = cellId++;
      drawioCells.push(`
        <mxCell id="${screenPaywall}" value="&lt;b&gt;Show Subscription&lt;/b&gt;&lt;br/&gt;Paywall" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#FFFBEB;strokeColor=#D97706;fontColor=#78350F;shadow=1;" vertex="1" parent="1">
          <mxGeometry x="740" y="360" width="160" height="60" as="geometry" />
        </mxCell>
      `);
      const screenCheckout = cellId++;
      drawioCells.push(`
        <mxCell id="${screenCheckout}" value="&lt;b&gt;1-Click Purchase&lt;/b&gt;" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#ECFDF5;strokeColor=#059669;fontColor=#065F46;shadow=1;" vertex="1" parent="1">
          <mxGeometry x="940" y="360" width="150" height="60" as="geometry" />
        </mxCell>
      `);
      const screenStream = cellId++;
      drawioCells.push(`
        <mxCell id="${screenStream}" value="&lt;b&gt;▶️ Play Live Stream&lt;/b&gt;" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#059669;strokeColor=#047857;fontColor=#ffffff;shadow=1;" vertex="1" parent="1">
          <mxGeometry x="940" y="240" width="150" height="60" as="geometry" />
        </mxCell>
      `);

      // Connecting Edges (Matching Mermaid 1:1)
      drawioCells.push(`
        <mxCell id="${cellId++}" style="edgeStyle=orthogonalEdgeStyle;rounded=1;strokeColor=#2563EB;strokeWidth=1.5;" edge="1" parent="1" source="${stepStart}" target="${condLogin}"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="${cellId++}" value="No" style="edgeStyle=orthogonalEdgeStyle;rounded=1;strokeColor=#DC2626;strokeWidth=1.5;" edge="1" parent="1" source="${condLogin}" target="${screenAuth}"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="${cellId++}" value="Yes" style="edgeStyle=orthogonalEdgeStyle;rounded=1;strokeColor=#059669;strokeWidth=1.5;" edge="1" parent="1" source="${condLogin}" target="${screenHome}"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="${cellId++}" style="edgeStyle=orthogonalEdgeStyle;rounded=1;strokeColor=#2563EB;strokeWidth=1.5;" edge="1" parent="1" source="${screenAuth}" target="${screenHome}"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="${cellId++}" style="edgeStyle=orthogonalEdgeStyle;rounded=1;strokeColor=#475569;strokeWidth=1.5;" edge="1" parent="1" source="${screenHome}" target="${screenSelect}"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="${cellId++}" style="edgeStyle=orthogonalEdgeStyle;rounded=1;strokeColor=#475569;strokeWidth=1.5;" edge="1" parent="1" source="${screenSelect}" target="${condEnt}"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="${cellId++}" value="Yes" style="edgeStyle=orthogonalEdgeStyle;rounded=1;strokeColor=#059669;strokeWidth=2;" edge="1" parent="1" source="${condEnt}" target="${screenStream}"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="${cellId++}" value="No" style="edgeStyle=orthogonalEdgeStyle;rounded=1;strokeColor=#D97706;strokeWidth=1.5;" edge="1" parent="1" source="${condEnt}" target="${screenPaywall}"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="${cellId++}" style="edgeStyle=orthogonalEdgeStyle;rounded=1;strokeColor=#059669;strokeWidth=1.5;" edge="1" parent="1" source="${screenPaywall}" target="${screenCheckout}"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="${cellId++}" style="edgeStyle=orthogonalEdgeStyle;rounded=1;strokeColor=#059669;strokeWidth=2;" edge="1" parent="1" source="${screenCheckout}" target="${screenStream}"><mxGeometry relative="1" as="geometry"/></mxCell>
      `);
      break;
    }

    case 'cloud_topology': {
      // 1. External Ingress Nodes
      const r53 = cellId++;
      drawioCells.push(`
        <mxCell id="${r53}" value="&lt;b&gt;Route 53 DNS&lt;/b&gt;" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#1E293B;strokeColor=#0F172A;fontColor=#ffffff;shadow=1;" vertex="1" parent="1">
          <mxGeometry x="40" y="90" width="160" height="60" as="geometry" />
        </mxCell>
      `);
      const cf = cellId++;
      drawioCells.push(`
        <mxCell id="${cf}" value="&lt;b&gt;CloudFront CDN + WAF&lt;/b&gt;" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#1E293B;strokeColor=#0F172A;fontColor=#ffffff;shadow=1;" vertex="1" parent="1">
          <mxGeometry x="240" y="90" width="180" height="60" as="geometry" />
        </mxCell>
      `);
      const apigw = cellId++;
      drawioCells.push(`
        <mxCell id="${apigw}" value="&lt;b&gt;${esc(primaryIngress)}&lt;/b&gt;" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#0284C7;strokeColor=#0369A1;fontColor=#ffffff;shadow=1;" vertex="1" parent="1">
          <mxGeometry x="460" y="90" width="220" height="60" as="geometry" />
        </mxCell>
      `);

      // 2. VPC Boundary
      const vpc = cellId++;
      drawioCells.push(`
        <mxCell id="${vpc}" value="&lt;b&gt;AWS VPC (10.0.0.0/16) - Multi-AZ&lt;/b&gt;" style="swimlane;whiteSpace=wrap;html=1;startSize=26;fillColor=#F8FAFC;strokeColor=#0284C7;strokeWidth=2;dashed=1;rounded=1;arcSize=4;fontColor=#0F172A;align=left;spacingLeft=12;" vertex="1" parent="1">
          <mxGeometry x="40" y="190" width="1020" height="400" as="geometry" />
        </mxCell>
      `);

      // 3. Subnets
      const pubSub = cellId++;
      drawioCells.push(`
        <mxCell id="${pubSub}" value="&lt;b&gt;Public Subnet (10.0.1.0/24)&lt;/b&gt;" style="swimlane;whiteSpace=wrap;html=1;startSize=24;fillColor=#FFFFFF;strokeColor=#64748B;strokeWidth=1;dashed=1;rounded=1;fontColor=#334155;align=left;spacingLeft=10;" vertex="1" parent="1">
          <mxGeometry x="60" y="230" width="220" height="340" as="geometry" />
        </mxCell>
      `);
      const nat = cellId++;
      drawioCells.push(`
        <mxCell id="${nat}" value="&lt;b&gt;NAT Gateway&lt;/b&gt;" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#64748B;strokeColor=#475569;fontColor=#ffffff;shadow=1;" vertex="1" parent="1">
          <mxGeometry x="80" y="340" width="180" height="60" as="geometry" />
        </mxCell>
      `);

      const appSub = cellId++;
      drawioCells.push(`
        <mxCell id="${appSub}" value="&lt;b&gt;Private App Subnet (10.0.10.0/24)&lt;/b&gt;" style="swimlane;whiteSpace=wrap;html=1;startSize=24;fillColor=#FFFFFF;strokeColor=#D97706;strokeWidth=1;dashed=1;rounded=1;fontColor=#78350F;align=left;spacingLeft=10;" vertex="1" parent="1">
          <mxGeometry x="310" y="230" width="320" height="340" as="geometry" />
        </mxCell>
      `);
      const ecs = cellId++;
      drawioCells.push(`
        <mxCell id="${ecs}" value="&lt;b&gt;${esc(primaryService)}&lt;/b&gt;&lt;br/&gt;ECS Fargate Tasks" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#D97706;strokeColor=#B45309;fontColor=#ffffff;shadow=1;" vertex="1" parent="1">
          <mxGeometry x="330" y="280" width="280" height="60" as="geometry" />
        </mxCell>
      `);
      const lambda = cellId++;
      drawioCells.push(`
        <mxCell id="${lambda}" value="&lt;b&gt;${esc(secondaryService || 'Lambda Functions')}&lt;/b&gt;&lt;br/&gt;Serverless Workers" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#D97706;strokeColor=#B45309;fontColor=#ffffff;shadow=1;" vertex="1" parent="1">
          <mxGeometry x="330" y="390" width="280" height="60" as="geometry" />
        </mxCell>
      `);

      const dbSub = cellId++;
      drawioCells.push(`
        <mxCell id="${dbSub}" value="&lt;b&gt;Isolated Database Subnet (10.0.20.0/24)&lt;/b&gt;" style="swimlane;whiteSpace=wrap;html=1;startSize=24;fillColor=#FFFFFF;strokeColor=#0F766E;strokeWidth=1;dashed=1;rounded=1;fontColor=#065F46;align=left;spacingLeft=10;" vertex="1" parent="1">
          <mxGeometry x="660" y="230" width="370" height="340" as="geometry" />
        </mxCell>
      `);
      const aurora = cellId++;
      drawioCells.push(`
        <mxCell id="${aurora}" value="&lt;b&gt;${esc(secondaryDb || 'Aurora PostgreSQL')}&lt;/b&gt;&lt;br/&gt;Multi-AZ Cluster" style="shape=cylinder3;whiteSpace=wrap;html=1;boundedLbl=1;backgroundOutline=1;size=10;fillColor=#0F766E;strokeColor=#115E59;fontColor=#ffffff;shadow=1;" vertex="1" parent="1">
          <mxGeometry x="690" y="275" width="310" height="75" as="geometry" />
        </mxCell>
      `);
      const dynamo = cellId++;
      drawioCells.push(`
        <mxCell id="${dynamo}" value="&lt;b&gt;${esc(primaryDb)}&lt;/b&gt;&lt;br/&gt;VPC Gateway Endpoint" style="shape=cylinder3;whiteSpace=wrap;html=1;boundedLbl=1;backgroundOutline=1;size=10;fillColor=#0F766E;strokeColor=#115E59;fontColor=#ffffff;shadow=1;" vertex="1" parent="1">
          <mxGeometry x="690" y="385" width="310" height="75" as="geometry" />
        </mxCell>
      `);

      // Connecting Edges
      drawioCells.push(`
        <mxCell id="${cellId++}" style="edgeStyle=orthogonalEdgeStyle;rounded=1;strokeColor=#1E293B;strokeWidth=2;" edge="1" parent="1" source="${r53}" target="${cf}"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="${cellId++}" style="edgeStyle=orthogonalEdgeStyle;rounded=1;strokeColor=#1E293B;strokeWidth=2;" edge="1" parent="1" source="${cf}" target="${apigw}"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="${cellId++}" style="edgeStyle=orthogonalEdgeStyle;rounded=1;strokeColor=#0284C7;strokeWidth=2;" edge="1" parent="1" source="${apigw}" target="${ecs}"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="${cellId++}" style="edgeStyle=orthogonalEdgeStyle;rounded=1;strokeColor=#0284C7;strokeWidth=2;" edge="1" parent="1" source="${apigw}" target="${lambda}"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="${cellId++}" style="edgeStyle=orthogonalEdgeStyle;rounded=1;strokeColor=#0F766E;strokeWidth=2;" edge="1" parent="1" source="${ecs}" target="${aurora}"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="${cellId++}" style="edgeStyle=orthogonalEdgeStyle;rounded=1;strokeColor=#0F766E;strokeWidth=2;" edge="1" parent="1" source="${ecs}" target="${dynamo}"><mxGeometry relative="1" as="geometry"/></mxCell>
      `);
      break;
    }

    case 'network_routing': {
      // 1. Ingress Layer
      const ingBound = cellId++;
      drawioCells.push(`
        <mxCell id="${ingBound}" value="&lt;b&gt;Edge Ingress (0.0.0.0/0)&lt;/b&gt;" style="swimlane;whiteSpace=wrap;html=1;startSize=26;fillColor=#F8FAFC;strokeColor=#0284C7;strokeWidth=1.5;dashed=1;rounded=1;arcSize=4;fontColor=#0F172A;align=left;spacingLeft=12;" vertex="1" parent="1">
          <mxGeometry x="60" y="60" width="260" height="360" as="geometry" />
        </mxCell>
      `);
      const igw = cellId++;
      drawioCells.push(`
        <mxCell id="${igw}" value="&lt;b&gt;Internet Gateway&lt;/b&gt;" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#0284C7;strokeColor=#0369A1;fontColor=#ffffff;shadow=1;" vertex="1" parent="1">
          <mxGeometry x="90" y="110" width="200" height="70" as="geometry" />
        </mxCell>
      `);
      const alb = cellId++;
      drawioCells.push(`
        <mxCell id="${alb}" value="&lt;b&gt;${esc(primaryIngress)}&lt;/b&gt;&lt;br/&gt;Port 443 Ingress" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#0284C7;strokeColor=#0369A1;fontColor=#ffffff;shadow=1;" vertex="1" parent="1">
          <mxGeometry x="90" y="240" width="200" height="70" as="geometry" />
        </mxCell>
      `);

      // 2. Private App Tier
      const appBound = cellId++;
      drawioCells.push(`
        <mxCell id="${appBound}" value="&lt;b&gt;Private App Tier (10.0.10.0/24)&lt;/b&gt;" style="swimlane;whiteSpace=wrap;html=1;startSize=26;fillColor=#F8FAFC;strokeColor=#0F766E;strokeWidth=1.5;dashed=1;rounded=1;arcSize=4;fontColor=#0F172A;align=left;spacingLeft=12;" vertex="1" parent="1">
          <mxGeometry x="360" y="60" width="280" height="360" as="geometry" />
        </mxCell>
      `);
      const ecs = cellId++;
      drawioCells.push(`
        <mxCell id="${ecs}" value="&lt;b&gt;${esc(primaryService)}&lt;/b&gt;&lt;br/&gt;ECS Compute Cluster" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#0F766E;strokeColor=#115E59;fontColor=#ffffff;shadow=1;" vertex="1" parent="1">
          <mxGeometry x="390" y="130" width="220" height="70" as="geometry" />
        </mxCell>
      `);
      const nat = cellId++;
      drawioCells.push(`
        <mxCell id="${nat}" value="&lt;b&gt;NAT Gateway (10.0.1.50)&lt;/b&gt;" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#64748B;strokeColor=#475569;fontColor=#ffffff;shadow=1;" vertex="1" parent="1">
          <mxGeometry x="390" y="260" width="220" height="70" as="geometry" />
        </mxCell>
      `);

      // 3. Database Tier
      const dbBound = cellId++;
      drawioCells.push(`
        <mxCell id="${dbBound}" value="&lt;b&gt;Database Tier (10.0.20.0/24)&lt;/b&gt;" style="swimlane;whiteSpace=wrap;html=1;startSize=26;fillColor=#F8FAFC;strokeColor=#D97706;strokeWidth=1.5;dashed=1;rounded=1;arcSize=4;fontColor=#0F172A;align=left;spacingLeft=12;" vertex="1" parent="1">
          <mxGeometry x="680" y="60" width="280" height="360" as="geometry" />
        </mxCell>
      `);
      const rds = cellId++;
      drawioCells.push(`
        <mxCell id="${rds}" value="&lt;b&gt;${esc(primaryDb)}&lt;/b&gt;&lt;br/&gt;Storage Engine" style="shape=cylinder3;whiteSpace=wrap;html=1;boundedLbl=1;backgroundOutline=1;size=10;fillColor=#0F766E;strokeColor=#115E59;fontColor=#ffffff;shadow=1;" vertex="1" parent="1">
          <mxGeometry x="710" y="125" width="220" height="80" as="geometry" />
        </mxCell>
      `);
      const msk = cellId++;
      drawioCells.push(`
        <mxCell id="${msk}" value="&lt;b&gt;${esc(primaryTopic)}&lt;/b&gt;&lt;br/&gt;Event Brokers" style="shape=process;whiteSpace=wrap;html=1;backgroundOutline=1;fillColor=#8B5CF6;strokeColor=#7C3AED;fontColor=#ffffff;shadow=1;" vertex="1" parent="1">
          <mxGeometry x="710" y="260" width="220" height="70" as="geometry" />
        </mxCell>
      `);

      // Connecting Edges (Matching Mermaid 1:1)
      drawioCells.push(`
        <mxCell id="${cellId++}" style="edgeStyle=orthogonalEdgeStyle;rounded=1;strokeColor=#0284C7;strokeWidth=2;" edge="1" parent="1" source="${igw}" target="${alb}"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="${cellId++}" value="SG: TCP 8080" style="edgeStyle=orthogonalEdgeStyle;rounded=1;strokeColor=#0F766E;strokeWidth=2;fontSize=10;" edge="1" parent="1" source="${alb}" target="${ecs}"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="${cellId++}" value="Egress to Internet" style="edgeStyle=orthogonalEdgeStyle;rounded=1;strokeColor=#64748B;strokeWidth=1.5;dashed=1;fontSize=10;" edge="1" parent="1" source="${ecs}" target="${nat}"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="${cellId++}" value="SG: TCP 5432" style="edgeStyle=orthogonalEdgeStyle;rounded=1;strokeColor=#0F766E;strokeWidth=2;fontSize=10;" edge="1" parent="1" source="${ecs}" target="${rds}"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="${cellId++}" value="SG: TCP 9092" style="edgeStyle=orthogonalEdgeStyle;rounded=1;strokeColor=#8B5CF6;strokeWidth=2;fontSize=10;" edge="1" parent="1" source="${ecs}" target="${msk}"><mxGeometry relative="1" as="geometry"/></mxCell>
      `);
      break;
    }

    case 'cicd_pipeline': {
      // 4 Stages Subgraphs
      const st1Bound = cellId++;
      drawioCells.push(`
        <mxCell id="${st1Bound}" value="&lt;b&gt;1. Commit &amp; Lint&lt;/b&gt;" style="swimlane;whiteSpace=wrap;html=1;startSize=26;fillColor=#F8FAFC;strokeColor=#1E293B;strokeWidth=1.5;dashed=1;rounded=1;arcSize=4;fontColor=#0F172A;align=left;spacingLeft=12;" vertex="1" parent="1">
          <mxGeometry x="60" y="80" width="210" height="280" as="geometry" />
        </mxCell>
      `);
      const git = cellId++;
      drawioCells.push(`
        <mxCell id="${git}" value="&lt;b&gt;Git Push main&lt;/b&gt;" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#1E293B;strokeColor=#0F172A;fontColor=#ffffff;shadow=1;" vertex="1" parent="1">
          <mxGeometry x="80" y="130" width="170" height="65" as="geometry" />
        </mxCell>
      `);
      const lint = cellId++;
      drawioCells.push(`
        <mxCell id="${lint}" value="&lt;b&gt;ESLint &amp; TypeCheck&lt;/b&gt;" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#1E293B;strokeColor=#0F172A;fontColor=#ffffff;shadow=1;" vertex="1" parent="1">
          <mxGeometry x="80" y="240" width="170" height="65" as="geometry" />
        </mxCell>
      `);

      const st2Bound = cellId++;
      drawioCells.push(`
        <mxCell id="${st2Bound}" value="&lt;b&gt;2. Security &amp; SAST&lt;/b&gt;" style="swimlane;whiteSpace=wrap;html=1;startSize=26;fillColor=#F8FAFC;strokeColor=#6366F1;strokeWidth=1.5;dashed=1;rounded=1;arcSize=4;fontColor=#0F172A;align=left;spacingLeft=12;" vertex="1" parent="1">
          <mxGeometry x="300" y="80" width="210" height="280" as="geometry" />
        </mxCell>
      `);
      const wiz = cellId++;
      drawioCells.push(`
        <mxCell id="${wiz}" value="&lt;b&gt;Wiz CLI Security Scan&lt;/b&gt;" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#6366F1;strokeColor=#4F46E5;fontColor=#ffffff;shadow=1;" vertex="1" parent="1">
          <mxGeometry x="320" y="130" width="170" height="65" as="geometry" />
        </mxCell>
      `);
      const secrets = cellId++;
      drawioCells.push(`
        <mxCell id="${secrets}" value="&lt;b&gt;Secrets &amp; CVE Scan&lt;/b&gt;" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#6366F1;strokeColor=#4F46E5;fontColor=#ffffff;shadow=1;" vertex="1" parent="1">
          <mxGeometry x="320" y="240" width="170" height="65" as="geometry" />
        </mxCell>
      `);

      const st3Bound = cellId++;
      drawioCells.push(`
        <mxCell id="${st3Bound}" value="&lt;b&gt;3. Build &amp; Artifacts&lt;/b&gt;" style="swimlane;whiteSpace=wrap;html=1;startSize=26;fillColor=#F8FAFC;strokeColor=#0284C7;strokeWidth=1.5;dashed=1;rounded=1;arcSize=4;fontColor=#0F172A;align=left;spacingLeft=12;" vertex="1" parent="1">
          <mxGeometry x="540" y="80" width="220" height="280" as="geometry" />
        </mxCell>
      `);
      const docker = cellId++;
      drawioCells.push(`
        <mxCell id="${docker}" value="&lt;b&gt;Docker Build &amp; Push&lt;/b&gt;&lt;br/&gt;Amazon ECR" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#0284C7;strokeColor=#0369A1;fontColor=#ffffff;shadow=1;" vertex="1" parent="1">
          <mxGeometry x="560" y="130" width="180" height="65" as="geometry" />
        </mxCell>
      `);
      const s3 = cellId++;
      drawioCells.push(`
        <mxCell id="${s3}" value="&lt;b&gt;Sync S3 Assets&lt;/b&gt;&lt;br/&gt;Frontend Build" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#0284C7;strokeColor=#0369A1;fontColor=#ffffff;shadow=1;" vertex="1" parent="1">
          <mxGeometry x="560" y="240" width="180" height="65" as="geometry" />
        </mxCell>
      `);

      const st4Bound = cellId++;
      drawioCells.push(`
        <mxCell id="${st4Bound}" value="&lt;b&gt;4. Deploy &amp; Invalidate&lt;/b&gt;" style="swimlane;whiteSpace=wrap;html=1;startSize=26;fillColor=#F8FAFC;strokeColor=#059669;strokeWidth=1.5;dashed=1;rounded=1;arcSize=4;fontColor=#0F172A;align=left;spacingLeft=12;" vertex="1" parent="1">
          <mxGeometry x="790" y="80" width="220" height="280" as="geometry" />
        </mxCell>
      `);
      const canary = cellId++;
      drawioCells.push(`
        <mxCell id="${canary}" value="&lt;b&gt;${esc(primaryService)} Canary&lt;/b&gt;&lt;br/&gt;10% -&gt; 100% Rollout" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#059669;strokeColor=#047857;fontColor=#ffffff;shadow=1;" vertex="1" parent="1">
          <mxGeometry x="810" y="130" width="180" height="65" as="geometry" />
        </mxCell>
      `);
      const cf = cellId++;
      drawioCells.push(`
        <mxCell id="${cf}" value="&lt;b&gt;CloudFront Cache&lt;/b&gt;&lt;br/&gt;Invalidation" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#059669;strokeColor=#047857;fontColor=#ffffff;shadow=1;" vertex="1" parent="1">
          <mxGeometry x="810" y="240" width="180" height="65" as="geometry" />
        </mxCell>
      `);

      // Connecting Edges
      drawioCells.push(`
        <mxCell id="${cellId++}" style="edgeStyle=orthogonalEdgeStyle;rounded=1;strokeColor=#1E293B;strokeWidth=2;" edge="1" parent="1" source="${git}" target="${lint}"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="${cellId++}" style="edgeStyle=orthogonalEdgeStyle;rounded=1;strokeColor=#6366F1;strokeWidth=2;" edge="1" parent="1" source="${lint}" target="${wiz}"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="${cellId++}" style="edgeStyle=orthogonalEdgeStyle;rounded=1;strokeColor=#6366F1;strokeWidth=2;" edge="1" parent="1" source="${wiz}" target="${secrets}"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="${cellId++}" style="edgeStyle=orthogonalEdgeStyle;rounded=1;strokeColor=#0284C7;strokeWidth=2;" edge="1" parent="1" source="${secrets}" target="${docker}"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="${cellId++}" style="edgeStyle=orthogonalEdgeStyle;rounded=1;strokeColor=#0284C7;strokeWidth=2;" edge="1" parent="1" source="${docker}" target="${s3}"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="${cellId++}" style="edgeStyle=orthogonalEdgeStyle;rounded=1;strokeColor=#059669;strokeWidth=2;" edge="1" parent="1" source="${s3}" target="${canary}"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="${cellId++}" style="edgeStyle=orthogonalEdgeStyle;rounded=1;strokeColor=#059669;strokeWidth=2;" edge="1" parent="1" source="${canary}" target="${cf}"><mxGeometry relative="1" as="geometry"/></mxCell>
      `);
      break;
    }

    case 'dr_failover': {
      const dns = cellId++;
      drawioCells.push(`
        <mxCell id="${dns}" value="&lt;b&gt;Route 53 Latency / Failover Routing&lt;/b&gt;" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#1E293B;strokeColor=#0F172A;fontColor=#ffffff;shadow=1;" vertex="1" parent="1">
          <mxGeometry x="370" y="40" width="300" height="65" as="geometry" />
        </mxCell>
      `);

      // 1. Primary Region
      const pReg = cellId++;
      drawioCells.push(`
        <mxCell id="${pReg}" value="&lt;b&gt;Primary Region: eu-west-1 (Active)&lt;/b&gt;" style="swimlane;whiteSpace=wrap;html=1;startSize=26;fillColor=#ECFDF5;strokeColor=#059669;strokeWidth=2;rounded=1;arcSize=4;fontColor=#065F46;align=left;spacingLeft=12;" vertex="1" parent="1">
          <mxGeometry x="60" y="140" width="450" height="380" as="geometry" />
        </mxCell>
      `);
      const alb1 = cellId++;
      drawioCells.push(`
        <mxCell id="${alb1}" value="&lt;b&gt;${esc(primaryIngress)} (Primary)&lt;/b&gt;" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#0284C7;strokeColor=#0369A1;fontColor=#ffffff;shadow=1;" vertex="1" parent="1">
          <mxGeometry x="90" y="200" width="180" height="60" as="geometry" />
        </mxCell>
      `);
      const ecs1 = cellId++;
      drawioCells.push(`
        <mxCell id="${ecs1}" value="&lt;b&gt;${esc(primaryService)} (Active)&lt;/b&gt;" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#059669;strokeColor=#047857;fontColor=#ffffff;shadow=1;" vertex="1" parent="1">
          <mxGeometry x="90" y="290" width="180" height="60" as="geometry" />
        </mxCell>
      `);
      const db1 = cellId++;
      drawioCells.push(`
        <mxCell id="${db1}" value="&lt;b&gt;${esc(primaryDb)} (Writer)&lt;/b&gt;" style="shape=cylinder3;whiteSpace=wrap;html=1;boundedLbl=1;backgroundOutline=1;size=10;fillColor=#0F766E;strokeColor=#115E59;fontColor=#ffffff;shadow=1;" vertex="1" parent="1">
          <mxGeometry x="90" y="380" width="200" height="80" as="geometry" />
        </mxCell>
      `);

      // 2. Standby Region
      const sReg = cellId++;
      drawioCells.push(`
        <mxCell id="${sReg}" value="&lt;b&gt;Standby Region: eu-central-1 (Warm Standby)&lt;/b&gt;" style="swimlane;whiteSpace=wrap;html=1;startSize=26;fillColor=#FFFBEB;strokeColor=#D97706;strokeWidth=2;dashed=1;rounded=1;arcSize=4;fontColor=#78350F;align=left;spacingLeft=12;" vertex="1" parent="1">
          <mxGeometry x="550" y="140" width="450" height="380" as="geometry" />
        </mxCell>
      `);
      const alb2 = cellId++;
      drawioCells.push(`
        <mxCell id="${alb2}" value="&lt;b&gt;${esc(primaryIngress)} (Standby)&lt;/b&gt;" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#64748B;strokeColor=#475569;fontColor=#ffffff;shadow=1;" vertex="1" parent="1">
          <mxGeometry x="580" y="200" width="180" height="60" as="geometry" />
        </mxCell>
      `);
      const ecs2 = cellId++;
      drawioCells.push(`
        <mxCell id="${ecs2}" value="&lt;b&gt;${esc(primaryService)} (Scaled Min 2)&lt;/b&gt;" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#D97706;strokeColor=#B45309;fontColor=#ffffff;shadow=1;" vertex="1" parent="1">
          <mxGeometry x="580" y="290" width="180" height="60" as="geometry" />
        </mxCell>
      `);
      const db2 = cellId++;
      drawioCells.push(`
        <mxCell id="${db2}" value="&lt;b&gt;${esc(primaryDb)} (Replica)&lt;/b&gt;&lt;br/&gt;Global DB" style="shape=cylinder3;whiteSpace=wrap;html=1;boundedLbl=1;backgroundOutline=1;size=10;fillColor=#0F766E;strokeColor=#115E59;fontColor=#ffffff;shadow=1;" vertex="1" parent="1">
          <mxGeometry x="580" y="380" width="220" height="80" as="geometry" />
        </mxCell>
      `);

      // Connecting Edges (Matching Mermaid 1:1)
      drawioCells.push(`
        <mxCell id="${cellId++}" value="Active 100% Traffic" style="edgeStyle=orthogonalEdgeStyle;rounded=1;strokeColor=#059669;strokeWidth=2;fontSize=10;" edge="1" parent="1" source="${dns}" target="${alb1}"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="${cellId++}" value="Automated Failover on Unhealthy" style="edgeStyle=orthogonalEdgeStyle;rounded=1;strokeColor=#D97706;strokeWidth=2;dashed=1;fontSize=10;" edge="1" parent="1" source="${dns}" target="${alb2}"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="${cellId++}" style="edgeStyle=orthogonalEdgeStyle;rounded=1;strokeColor=#059669;strokeWidth=2;" edge="1" parent="1" source="${alb1}" target="${ecs1}"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="${cellId++}" style="edgeStyle=orthogonalEdgeStyle;rounded=1;strokeColor=#059669;strokeWidth=2;" edge="1" parent="1" source="${ecs1}" target="${db1}"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="${cellId++}" style="edgeStyle=orthogonalEdgeStyle;rounded=1;strokeColor=#D97706;strokeWidth=1.5;" edge="1" parent="1" source="${alb2}" target="${ecs2}"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="${cellId++}" style="edgeStyle=orthogonalEdgeStyle;rounded=1;strokeColor=#D97706;strokeWidth=1.5;" edge="1" parent="1" source="${ecs2}" target="${db2}"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="${cellId++}" value="Replication Latency &lt; 1s" style="edgeStyle=orthogonalEdgeStyle;rounded=1;strokeColor=#0284C7;strokeWidth=2;fontSize=10;" edge="1" parent="1" source="${db1}" target="${db2}"><mxGeometry relative="1" as="geometry"/></mxCell>
      `);
      break;
    }

    case 'threat_model': {
      // 3 Zones Subgraphs
      const z0Bound = cellId++;
      drawioCells.push(`
        <mxCell id="${z0Bound}" value="&lt;b&gt;Zone 0: Untrusted Public Internet&lt;/b&gt;" style="swimlane;whiteSpace=wrap;html=1;startSize=26;fillColor=#FEF2F2;strokeColor=#DC2626;strokeWidth=1.5;dashed=1;rounded=1;arcSize=4;fontColor=#991B1B;align=left;spacingLeft=12;" vertex="1" parent="1">
          <mxGeometry x="60" y="60" width="260" height="380" as="geometry" />
        </mxCell>
      `);
      const attacker = cellId++;
      drawioCells.push(`
        <mxCell id="${attacker}" value="&lt;b&gt;Threat Actor / Botnet&lt;/b&gt;" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#DC2626;strokeColor=#B91C1C;fontColor=#ffffff;shadow=1;" vertex="1" parent="1">
          <mxGeometry x="90" y="190" width="200" height="75" as="geometry" />
        </mxCell>
      `);

      const z1Bound = cellId++;
      drawioCells.push(`
        <mxCell id="${z1Bound}" value="&lt;b&gt;Zone 1: Perimeter DMZ (Trust Boundary 1)&lt;/b&gt;" style="swimlane;whiteSpace=wrap;html=1;startSize=26;fillColor=#FFFBEB;strokeColor=#D97706;strokeWidth=1.5;dashed=1;rounded=1;arcSize=4;fontColor=#78350F;align=left;spacingLeft=12;" vertex="1" parent="1">
          <mxGeometry x="360" y="60" width="280" height="380" as="geometry" />
        </mxCell>
      `);
      const waf = cellId++;
      drawioCells.push(`
        <mxCell id="${waf}" value="&lt;b&gt;AWS WAFv2&lt;/b&gt;&lt;br/&gt;DDoS, SQLi, Rate Limit" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#D97706;strokeColor=#B45309;fontColor=#ffffff;shadow=1;" vertex="1" parent="1">
          <mxGeometry x="390" y="130" width="220" height="70" as="geometry" />
        </mxCell>
      `);
      const alb = cellId++;
      drawioCells.push(`
        <mxCell id="${alb}" value="&lt;b&gt;${esc(primaryIngress)}&lt;/b&gt;&lt;br/&gt;TLS 1.3 Termination" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#0284C7;strokeColor=#0369A1;fontColor=#ffffff;shadow=1;" vertex="1" parent="1">
          <mxGeometry x="390" y="260" width="220" height="70" as="geometry" />
        </mxCell>
      `);

      const z2Bound = cellId++;
      drawioCells.push(`
        <mxCell id="${z2Bound}" value="&lt;b&gt;Zone 2: Private Network (Trust Boundary 2)&lt;/b&gt;" style="swimlane;whiteSpace=wrap;html=1;startSize=26;fillColor=#F8FAFC;strokeColor=#0F766E;strokeWidth=1.5;dashed=1;rounded=1;arcSize=4;fontColor=#0F172A;align=left;spacingLeft=12;" vertex="1" parent="1">
          <mxGeometry x="680" y="60" width="280" height="380" as="geometry" />
        </mxCell>
      `);
      const api = cellId++;
      drawioCells.push(`
        <mxCell id="${api}" value="&lt;b&gt;${esc(primaryService)}&lt;/b&gt;&lt;br/&gt;mTLS / JWT Verification" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#0F766E;strokeColor=#115E59;fontColor=#ffffff;shadow=1;" vertex="1" parent="1">
          <mxGeometry x="710" y="130" width="220" height="70" as="geometry" />
        </mxCell>
      `);
      const db = cellId++;
      drawioCells.push(`
        <mxCell id="${db}" value="&lt;b&gt;${esc(primaryDb)}&lt;/b&gt;&lt;br/&gt;KMS Customer Managed Key" style="shape=cylinder3;whiteSpace=wrap;html=1;boundedLbl=1;backgroundOutline=1;size=10;fillColor=#059669;strokeColor=#047857;fontColor=#ffffff;shadow=1;" vertex="1" parent="1">
          <mxGeometry x="710" y="260" width="220" height="80" as="geometry" />
        </mxCell>
      `);

      // Connecting Edges (Matching Mermaid 1:1)
      drawioCells.push(`
        <mxCell id="${cellId++}" value="Spoofing / DDoS Attack" style="edgeStyle=orthogonalEdgeStyle;rounded=1;strokeColor=#DC2626;strokeWidth=2;dashed=1;fontSize=10;" edge="1" parent="1" source="${attacker}" target="${waf}"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="${cellId++}" value="Inspected Traffic" style="edgeStyle=orthogonalEdgeStyle;rounded=1;strokeColor=#0284C7;strokeWidth=2;fontSize=10;" edge="1" parent="1" source="${waf}" target="${alb}"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="${cellId++}" value="Sanitized Requests" style="edgeStyle=orthogonalEdgeStyle;rounded=1;strokeColor=#0F766E;strokeWidth=2;fontSize=10;" edge="1" parent="1" source="${alb}" target="${api}"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="${cellId++}" value="Encrypted SQL Query" style="edgeStyle=orthogonalEdgeStyle;rounded=1;strokeColor=#059669;strokeWidth=2;fontSize=10;" edge="1" parent="1" source="${api}" target="${db}"><mxGeometry relative="1" as="geometry"/></mxCell>
      `);
      break;
    }

    case 'auth_flow': {
      const lifelines = [
        { id: 'User', label: primaryActor, x: 80 },
        { id: 'App', label: 'Client (SPA / Mobile)', x: 320 },
        { id: 'Auth0', label: 'Identity Provider (OIDC / OAuth 2.1)', x: 560 },
        { id: 'API', label: `${primaryIngress} / ${primaryService}`, x: 800 },
      ];

      lifelines.forEach((ll) => {
        drawioCells.push(`
          <mxCell id="${cellId++}" value="&lt;b&gt;${esc(ll.label)}&lt;/b&gt;" style="shape=umlLifeline;perimeter=lifelinePerimeter;whiteSpace=wrap;html=1;container=1;collapsible=0;recursiveResize=0;outlineConnect=0;fillColor=#F8FAFC;strokeColor=#475569;fontColor=#0F172A;" vertex="1" parent="1">
            <mxGeometry x="${ll.x}" y="80" width="160" height="490" as="geometry" />
          </mxCell>
        `);
      });

      // 8 Sequence steps + Note matching Mermaid 1:1
      drawioCells.push(`
        <mxCell id="${cellId++}" value="1. Click 'Login'" style="html=1;verticalAlign=bottom;endArrow=block;rounded=0;strokeColor=#08427B;strokeWidth=2;fontSize=10;" edge="1" parent="1">
          <mxGeometry relative="1" as="geometry"><mxPoint x="160" y="130" as="sourcePoint"/><mxPoint x="400" y="130" as="targetPoint"/></mxGeometry>
        </mxCell>
        <mxCell id="${cellId++}" value="2. Redirect to /authorize (PKCE challenge)" style="html=1;verticalAlign=bottom;endArrow=block;rounded=0;strokeColor=#6366F1;strokeWidth=2;fontSize=10;" edge="1" parent="1">
          <mxGeometry relative="1" as="geometry"><mxPoint x="400" y="175" as="sourcePoint"/><mxPoint x="640" y="175" as="targetPoint"/></mxGeometry>
        </mxCell>
        <mxCell id="${cellId++}" value="3. Submit Credentials + MFA" style="html=1;verticalAlign=bottom;endArrow=block;rounded=0;strokeColor=#08427B;strokeWidth=2;fontSize=10;" edge="1" parent="1">
          <mxGeometry relative="1" as="geometry"><mxPoint x="160" y="220" as="sourcePoint"/><mxPoint x="640" y="220" as="targetPoint"/></mxGeometry>
        </mxCell>
        <mxCell id="${cellId++}" value="4. Authorization Code" style="html=1;verticalAlign=bottom;endArrow=open;dashed=1;endSize=8;rounded=0;strokeColor=#6366F1;strokeWidth=1.5;fontSize=10;" edge="1" parent="1">
          <mxGeometry relative="1" as="geometry"><mxPoint x="640" y="265" as="sourcePoint"/><mxPoint x="400" y="265" as="targetPoint"/></mxGeometry>
        </mxCell>
        <mxCell id="${cellId++}" value="5. Exchange Code + PKCE Verifier for Tokens" style="html=1;verticalAlign=bottom;endArrow=block;rounded=0;strokeColor=#6366F1;strokeWidth=2;fontSize=10;" edge="1" parent="1">
          <mxGeometry relative="1" as="geometry"><mxPoint x="400" y="310" as="sourcePoint"/><mxPoint x="640" y="310" as="targetPoint"/></mxGeometry>
        </mxCell>
        <mxCell id="${cellId++}" value="6. Return ID Token &amp; Access Token" style="html=1;verticalAlign=bottom;endArrow=open;dashed=1;endSize=8;rounded=0;strokeColor=#6366F1;strokeWidth=1.5;fontSize=10;" edge="1" parent="1">
          <mxGeometry relative="1" as="geometry"><mxPoint x="640" y="355" as="sourcePoint"/><mxPoint x="400" y="355" as="targetPoint"/></mxGeometry>
        </mxCell>
        <mxCell id="${cellId++}" value="7. GET /v1/protected (Bearer Access Token)" style="html=1;verticalAlign=bottom;endArrow=block;rounded=0;strokeColor=#059669;strokeWidth=2;fontSize=10;" edge="1" parent="1">
          <mxGeometry relative="1" as="geometry"><mxPoint x="400" y="400" as="sourcePoint"/><mxPoint x="880" y="400" as="targetPoint"/></mxGeometry>
        </mxCell>
        <mxCell id="${cellId++}" value="Verify JWT Signature (RS256) &amp; Scopes" style="shape=note;whiteSpace=wrap;html=1;backgroundOutline=1;darkOpacity=0.05;fillColor=#FFFBEB;strokeColor=#D97706;fontColor=#92400E;fontSize=9;size=10;" vertex="1" parent="1">
          <mxGeometry x="780" y="435" width="200" height="35" as="geometry" />
        </mxCell>
        <mxCell id="${cellId++}" value="8. 200 OK Protected User Data" style="html=1;verticalAlign=bottom;endArrow=open;dashed=1;endSize=8;rounded=0;strokeColor=#059669;strokeWidth=2;fontSize=10;" edge="1" parent="1">
          <mxGeometry relative="1" as="geometry"><mxPoint x="880" y="495" as="sourcePoint"/><mxPoint x="400" y="495" as="targetPoint"/></mxGeometry>
        </mxCell>
      `);
      break;
    }

    case 'observability': {
      // 1. Services Subgraph
      const srvBound = cellId++;
      drawioCells.push(`
        <mxCell id="${srvBound}" value="&lt;b&gt;Instrumented Microservices&lt;/b&gt;" style="swimlane;whiteSpace=wrap;html=1;startSize=26;fillColor=#F8FAFC;strokeColor=#0284C7;strokeWidth=1.5;dashed=1;rounded=1;arcSize=4;fontColor=#0F172A;align=left;spacingLeft=12;" vertex="1" parent="1">
          <mxGeometry x="60" y="60" width="260" height="380" as="geometry" />
        </mxCell>
      `);
      const srv1 = cellId++;
      drawioCells.push(`
        <mxCell id="${srv1}" value="&lt;b&gt;${esc(primaryService)}&lt;/b&gt;&lt;br/&gt;OTel SDK" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#0284C7;strokeColor=#0369A1;fontColor=#ffffff;shadow=1;" vertex="1" parent="1">
          <mxGeometry x="90" y="130" width="200" height="70" as="geometry" />
        </mxCell>
      `);
      const srv2 = cellId++;
      drawioCells.push(`
        <mxCell id="${srv2}" value="&lt;b&gt;${esc(secondaryService || 'Billing Service')}&lt;/b&gt;&lt;br/&gt;OTel SDK" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#0284C7;strokeColor=#0369A1;fontColor=#ffffff;shadow=1;" vertex="1" parent="1">
          <mxGeometry x="90" y="260" width="200" height="70" as="geometry" />
        </mxCell>
      `);

      // 2. Telemetry Subgraph
      const telBound = cellId++;
      drawioCells.push(`
        <mxCell id="${telBound}" value="&lt;b&gt;OpenTelemetry Pipeline&lt;/b&gt;" style="swimlane;whiteSpace=wrap;html=1;startSize=26;fillColor=#F8FAFC;strokeColor=#0F766E;strokeWidth=1.5;dashed=1;rounded=1;arcSize=4;fontColor=#0F172A;align=left;spacingLeft=12;" vertex="1" parent="1">
          <mxGeometry x="360" y="60" width="260" height="380" as="geometry" />
        </mxCell>
      `);
      const collector = cellId++;
      drawioCells.push(`
        <mxCell id="${collector}" value="&lt;b&gt;OTel Collector&lt;/b&gt;&lt;br/&gt;DaemonSet" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#0F766E;strokeColor=#115E59;fontColor=#ffffff;shadow=1;" vertex="1" parent="1">
          <mxGeometry x="390" y="190" width="200" height="80" as="geometry" />
        </mxCell>
      `);

      // 3. Backends Subgraph
      const backBound = cellId++;
      drawioCells.push(`
        <mxCell id="${backBound}" value="&lt;b&gt;Observability Backends&lt;/b&gt;" style="swimlane;whiteSpace=wrap;html=1;startSize=26;fillColor=#F8FAFC;strokeColor=#D97706;strokeWidth=1.5;dashed=1;rounded=1;arcSize=4;fontColor=#0F172A;align=left;spacingLeft=12;" vertex="1" parent="1">
          <mxGeometry x="660" y="60" width="320" height="440" as="geometry" />
        </mxCell>
      `);
      const tempo = cellId++;
      drawioCells.push(`
        <mxCell id="${tempo}" value="&lt;b&gt;Distributed Traces&lt;/b&gt;&lt;br/&gt;Tempo / X-Ray" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#0F766E;strokeColor=#115E59;fontColor=#ffffff;shadow=1;" vertex="1" parent="1">
          <mxGeometry x="690" y="100" width="220" height="60" as="geometry" />
        </mxCell>
      `);
      const prom = cellId++;
      drawioCells.push(`
        <mxCell id="${prom}" value="&lt;b&gt;Prometheus Metrics&lt;/b&gt;&lt;br/&gt;CloudWatch" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#D97706;strokeColor=#B45309;fontColor=#ffffff;shadow=1;" vertex="1" parent="1">
          <mxGeometry x="690" y="180" width="220" height="60" as="geometry" />
        </mxCell>
      `);
      const loki = cellId++;
      drawioCells.push(`
        <mxCell id="${loki}" value="&lt;b&gt;Loki / OpenSearch Logs&lt;/b&gt;" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#2563EB;strokeColor=#1D4ED8;fontColor=#ffffff;shadow=1;" vertex="1" parent="1">
          <mxGeometry x="690" y="260" width="220" height="60" as="geometry" />
        </mxCell>
      `);
      const pd = cellId++;
      drawioCells.push(`
        <mxCell id="${pd}" value="&lt;b&gt;PagerDuty / Slack Alerts&lt;/b&gt;" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#DC2626;strokeColor=#B91C1C;fontColor=#ffffff;shadow=1;" vertex="1" parent="1">
          <mxGeometry x="690" y="350" width="220" height="60" as="geometry" />
        </mxCell>
      `);

      // Connecting Edges (Matching Mermaid 1:1)
      drawioCells.push(`
        <mxCell id="${cellId++}" value="W3C Traceparent" style="edgeStyle=orthogonalEdgeStyle;rounded=1;strokeColor=#0284C7;strokeWidth=1.5;fontSize=10;" edge="1" parent="1" source="${srv1}" target="${srv2}"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="${cellId++}" value="gRPC OTLP" style="edgeStyle=orthogonalEdgeStyle;rounded=1;strokeColor=#0284C7;strokeWidth=2;fontSize=10;" edge="1" parent="1" source="${srv1}" target="${collector}"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="${cellId++}" value="gRPC OTLP" style="edgeStyle=orthogonalEdgeStyle;rounded=1;strokeColor=#0284C7;strokeWidth=2;fontSize=10;" edge="1" parent="1" source="${srv2}" target="${collector}"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="${cellId++}" style="edgeStyle=orthogonalEdgeStyle;rounded=1;strokeColor=#0F766E;strokeWidth=2;" edge="1" parent="1" source="${collector}" target="${tempo}"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="${cellId++}" style="edgeStyle=orthogonalEdgeStyle;rounded=1;strokeColor=#D97706;strokeWidth=2;" edge="1" parent="1" source="${collector}" target="${prom}"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="${cellId++}" style="edgeStyle=orthogonalEdgeStyle;rounded=1;strokeColor=#2563EB;strokeWidth=2;" edge="1" parent="1" source="${collector}" target="${loki}"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="${cellId++}" value="Alert Thresholds" style="edgeStyle=orthogonalEdgeStyle;rounded=1;strokeColor=#DC2626;strokeWidth=2;fontSize=10;" edge="1" parent="1" source="${prom}" target="${pd}"><mxGeometry relative="1" as="geometry"/></mxCell>
      `);
      break;
    }

    case 'blast_radius': {
      // 3 Zones Subgraphs
      const hBound = cellId++;
      drawioCells.push(`
        <mxCell id="${hBound}" value="&lt;b&gt;Healthy Core Services&lt;/b&gt;" style="swimlane;whiteSpace=wrap;html=1;startSize=26;fillColor=#ECFDF5;strokeColor=#059669;strokeWidth=1.5;dashed=1;rounded=1;arcSize=4;fontColor=#065F46;align=left;spacingLeft=12;" vertex="1" parent="1">
          <mxGeometry x="60" y="60" width="280" height="400" as="geometry" />
        </mxCell>
      `);
      const web = cellId++;
      drawioCells.push(`
        <mxCell id="${web}" value="&lt;b&gt;${esc(primaryActor)}&lt;/b&gt;" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#0284C7;strokeColor=#0369A1;fontColor=#ffffff;shadow=1;" vertex="1" parent="1">
          <mxGeometry x="90" y="110" width="220" height="60" as="geometry" />
        </mxCell>
      `);
      const apigw = cellId++;
      drawioCells.push(`
        <mxCell id="${apigw}" value="&lt;b&gt;${esc(primaryIngress)}&lt;/b&gt;" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#0284C7;strokeColor=#0369A1;fontColor=#ffffff;shadow=1;" vertex="1" parent="1">
          <mxGeometry x="90" y="200" width="220" height="60" as="geometry" />
        </mxCell>
      `);
      const stream = cellId++;
      drawioCells.push(`
        <mxCell id="${stream}" value="&lt;b&gt;Live Video Engine&lt;/b&gt;&lt;br/&gt;ISOLATED" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#059669;strokeColor=#047857;fontColor=#ffffff;shadow=1;" vertex="1" parent="1">
          <mxGeometry x="90" y="300" width="220" height="65" as="geometry" />
        </mxCell>
      `);

      const degBound = cellId++;
      drawioCells.push(`
        <mxCell id="${degBound}" value="&lt;b&gt;Graceful Degradation Zone&lt;/b&gt;" style="swimlane;whiteSpace=wrap;html=1;startSize=26;fillColor=#FFFBEB;strokeColor=#D97706;strokeWidth=1.5;dashed=1;rounded=1;arcSize=4;fontColor=#78350F;align=left;spacingLeft=12;" vertex="1" parent="1">
          <mxGeometry x="380" y="60" width="280" height="400" as="geometry" />
        </mxCell>
      `);
      const offer = cellId++;
      drawioCells.push(`
        <mxCell id="${offer}" value="&lt;b&gt;${esc(primaryService)}&lt;/b&gt;" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#D97706;strokeColor=#B45309;fontColor=#ffffff;shadow=1;" vertex="1" parent="1">
          <mxGeometry x="410" y="150" width="220" height="70" as="geometry" />
        </mxCell>
      `);
      const cache = cellId++;
      drawioCells.push(`
        <mxCell id="${cache}" value="&lt;b&gt;Local Fallback Cache&lt;/b&gt;&lt;br/&gt;ACTIVE" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#F8FAFC;strokeColor=#475569;fontColor=#0F172A;strokeWidth=2;shadow=1;" vertex="1" parent="1">
          <mxGeometry x="410" y="280" width="220" height="70" as="geometry" />
        </mxCell>
      `);

      const outBound = cellId++;
      drawioCells.push(`
        <mxCell id="${outBound}" value="&lt;b&gt;Outage Zone (Blast Radius Contained)&lt;/b&gt;" style="swimlane;whiteSpace=wrap;html=1;startSize=26;fillColor=#FEF2F2;strokeColor=#DC2626;strokeWidth=1.5;dashed=1;rounded=1;arcSize=4;fontColor=#991B1B;align=left;spacingLeft=12;" vertex="1" parent="1">
          <mxGeometry x="700" y="60" width="280" height="400" as="geometry" />
        </mxCell>
      `);
      const db = cellId++;
      drawioCells.push(`
        <mxCell id="${db}" value="&lt;b&gt;External SaaS / Partner API&lt;/b&gt;&lt;br/&gt;DOWN (504 Timeout)" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#DC2626;strokeColor=#B91C1C;fontColor=#ffffff;shadow=1;" vertex="1" parent="1">
          <mxGeometry x="730" y="150" width="220" height="70" as="geometry" />
        </mxCell>
      `);
      const kafka = cellId++;
      drawioCells.push(`
        <mxCell id="${kafka}" value="&lt;b&gt;${esc(primaryTopic)}&lt;/b&gt;&lt;br/&gt;DOWN" style="shape=process;whiteSpace=wrap;html=1;backgroundOutline=1;fillColor=#DC2626;strokeColor=#B91C1C;fontColor=#ffffff;shadow=1;" vertex="1" parent="1">
          <mxGeometry x="730" y="280" width="220" height="70" as="geometry" />
        </mxCell>
      `);

      // Connecting Edges (Matching Mermaid 1:1)
      drawioCells.push(`
        <mxCell id="${cellId++}" style="edgeStyle=orthogonalEdgeStyle;rounded=1;strokeColor=#0284C7;strokeWidth=2;" edge="1" parent="1" source="${web}" target="${apigw}"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="${cellId++}" style="edgeStyle=orthogonalEdgeStyle;rounded=1;strokeColor=#059669;strokeWidth=2;" edge="1" parent="1" source="${apigw}" target="${stream}"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="${cellId++}" style="edgeStyle=orthogonalEdgeStyle;rounded=1;strokeColor=#0284C7;strokeWidth=2;" edge="1" parent="1" source="${apigw}" target="${offer}"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="${cellId++}" value="Circuit Breaker OPEN" style="edgeStyle=orthogonalEdgeStyle;rounded=1;strokeColor=#DC2626;strokeWidth=2;dashed=1;fontSize=10;" edge="1" parent="1" source="${offer}" target="${db}"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="${cellId++}" value="Serve Stale Offers" style="edgeStyle=orthogonalEdgeStyle;rounded=1;strokeColor=#059669;strokeWidth=2;fontSize=10;" edge="1" parent="1" source="${offer}" target="${cache}"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="${cellId++}" value="Buffer to Disk" style="edgeStyle=orthogonalEdgeStyle;rounded=1;strokeColor=#DC2626;strokeWidth=1.5;dashed=1;fontSize=10;" edge="1" parent="1" source="${offer}" target="${kafka}"><mxGeometry relative="1" as="geometry"/></mxCell>
      `);
      break;
    }

    default: {
      const dNode = cellId++;
      drawioCells.push(`
        <mxCell id="${dNode}" value="&lt;b&gt;${def.name}&lt;/b&gt;&lt;br/&gt;${def.domainLabel} Lens" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#2563EB;strokeColor=#1D4ED8;fontColor=#ffffff;shadow=1;" vertex="1" parent="1">
          <mxGeometry x="100" y="100" width="240" height="80" as="geometry" />
        </mxCell>
      `);
      break;
    }
  }

  const drawioXml = sanitizeAndHealXml(
    wrapInMxfile(def.name, drawioCells.join('\n')),
    false
  );

  return {
    lensId,
    title: def.name,
    summary: `${def.name} generated according to ${def.standard} (${def.phase}).`,
    drawioXml,
    mermaidCode,
    stats: {
      nodeCount: Math.max(drawioCells.length, extracted.nodes.length, 4),
      edgeCount: Math.max(extracted.edges.length, 4),
    },
  };
}
