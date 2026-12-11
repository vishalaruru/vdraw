import { LensGenerationResult } from '../../types/architectureLens';
import { parseDrawioXmlToDiagram } from '../diagramXmlParser';
import { sanitizeAndHealXml } from '../xmlSanitizer';
import { classifyNodes, wrapInMxfile } from './lensUtils';

export function generateC4ContextLens(rawXml: string): LensGenerationResult {
  const extracted = parseDrawioXmlToDiagram(rawXml);
  const { actors, externals } = classifyNodes(extracted.nodes);

  const systemName = 'DAZN Core Platform';
  const systemDescription = 'High-concurrency streaming, subscription billing & real-time offer targeting';

  let mermaid = `flowchart TD\n`;
  mermaid += `  subgraph Enterprise_Boundary["🏢 DAZN Enterprise System"]\n`;
  mermaid += `    coreSystem["<b>${systemName}</b><br/><i>[Software System]</i><br/>${systemDescription}"]\n`;
  mermaid += `  end\n\n`;

  mermaid += `  subgraph Actors["👤 Users & Personas"]\n`;
  actors.forEach((a, i) => {
    const id = `actor_${i + 1}`;
    const cleanLabel = a.label.replace(/"/g, "'");
    mermaid += `    ${id}["<b>${cleanLabel}</b><br/><i>[Person]</i><br/>End User & Customer"]\n`;
  });
  mermaid += `  end\n\n`;

  mermaid += `  subgraph External["☁️ External Systems & SaaS"]\n`;
  if (externals.length > 0) {
    externals.forEach((ext, i) => {
      const id = `ext_${i + 1}`;
      const cleanLabel = ext.label.replace(/"/g, "'");
      mermaid += `    ${id}["<b>${cleanLabel}</b><br/><i>[External System]</i><br/>Third-party partner API"]\n`;
    });
  } else {
    mermaid += `    ext_billing["<b>Payment Gateway</b><br/><i>[Evergent / Stripe]</i><br/>Billing & Subscription Reconciliation"]\n`;
    mermaid += `    ext_cdn["<b>Global Edge CDN</b><br/><i>[CloudFront / Fastly]</i><br/>HLS/DASH Video Distribution"]\n`;
  }
  mermaid += `  end\n\n`;

  actors.forEach((_, i) => {
    mermaid += `  actor_${i + 1} -->|"Streams content & requests offers<br/>[HTTPS / JSON]"| coreSystem\n`;
  });

  if (externals.length > 0) {
    externals.forEach((_, i) => {
      mermaid += `  coreSystem -->|"Syncs accounts & transactions<br/>[REST / OAuth 2.0]"| ext_${i + 1}\n`;
    });
  } else {
    mermaid += `  coreSystem -->|"Executes recurring billing<br/>[HTTPS / REST]"| ext_billing\n`;
    mermaid += `  coreSystem -->|"Distributes video chunks<br/>[HLS / DASH]"| ext_cdn\n`;
  }

  // Draw.io C4 XML
  let cellId = 2;
  const drawioCells: string[] = [];
  let actorY = 120;
  const actorIds: number[] = [];
  actors.forEach((a) => {
    const cleanLabel = a.label.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const aId = cellId++;
    actorIds.push(aId);
    drawioCells.push(`
      <mxCell id="${aId}" value="&lt;b&gt;${cleanLabel}&lt;/b&gt;&lt;br&gt;&lt;font style=&quot;font-size: 10px; color: #555555;&quot;&gt;[Person]&lt;br&gt;End User &amp; Customer&lt;/font&gt;" style="html=1;whiteSpace=wrap;fillColor=#08427B;strokeColor=#052E56;fontColor=#ffffff;shape=mxgraph.c4.person;align=center;verticalAlign=bottom;spacingTop=6;" vertex="1" parent="1">
        <mxGeometry x="80" y="${actorY}" width="160" height="120" as="geometry" />
      </mxCell>
    `);
    actorY += 160;
  });

  const systemBoxId = cellId++;
  drawioCells.push(`
    <mxCell id="${systemBoxId}" value="&lt;b&gt;${systemName}&lt;/b&gt;&lt;br&gt;&lt;font style=&quot;font-size: 11px; color: #ffffff;&quot;&gt;[Software System]&lt;br&gt;${systemDescription}&lt;/font&gt;" style="html=1;whiteSpace=wrap;fillColor=#1168BD;strokeColor=#0B4884;fontColor=#ffffff;rounded=1;arcSize=8;align=center;verticalAlign=middle;spacing=12;shadow=1;" vertex="1" parent="1">
      <mxGeometry x="360" y="100" width="340" height="240" as="geometry" />
    </mxCell>
  `);

  // Draw External Systems on the right
  let extY = 120;
  const targetExternals = externals.length > 0 ? externals : [
    { label: 'Payment Gateway (Evergent / Stripe)' },
    { label: 'Global Edge CDN (CloudFront / Fastly)' },
  ];

  targetExternals.forEach((ext) => {
    const cleanLabel = ext.label.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const extId = cellId++;
    drawioCells.push(`
      <mxCell id="${extId}" value="&lt;b&gt;${cleanLabel}&lt;/b&gt;&lt;br&gt;&lt;font style=&quot;font-size: 10px; color: #ffffff;&quot;&gt;[External System]&lt;br&gt;Third-party integration&lt;/font&gt;" style="html=1;whiteSpace=wrap;fillColor=#686868;strokeColor=#484848;fontColor=#ffffff;rounded=1;arcSize=8;align=center;verticalAlign=middle;spacing=10;shadow=1;" vertex="1" parent="1">
        <mxGeometry x="820" y="${extY}" width="200" height="100" as="geometry" />
      </mxCell>
    `);

    // Edge from system to external
    drawioCells.push(`
      <mxCell id="${cellId++}" value="REST API / HTTPS" style="edgeStyle=orthogonalEdgeStyle;rounded=1;orthogonalLoop=1;jettySize=auto;html=1;strokeColor=#1168BD;strokeWidth=2;fontColor=#333333;fontSize=10;" edge="1" parent="1" source="${systemBoxId}" target="${extId}">
        <mxGeometry relative="1" as="geometry" />
      </mxCell>
    `);
    extY += 150;
  });

  // Edge from first actor to system
  const primaryActorId = actorIds[0] || 2;
  drawioCells.push(`
    <mxCell id="${cellId++}" value="Streams video &amp; requests offers&lt;br&gt;[HTTPS]" style="edgeStyle=orthogonalEdgeStyle;rounded=1;orthogonalLoop=1;jettySize=auto;html=1;strokeColor=#08427B;strokeWidth=2;fontColor=#333333;fontSize=10;" edge="1" parent="1" source="${primaryActorId}" target="${systemBoxId}">
      <mxGeometry relative="1" as="geometry" />
    </mxCell>
  `);

  const drawioXml = sanitizeAndHealXml(
    wrapInMxfile(`C4 Level 1: System Context (${systemName})`, drawioCells.join('\n')),
    false
  );

  return {
    lensId: 'c4_context',
    title: `C4 Level 1: System Context (${systemName})`,
    summary: `Synthesized C4 Level 1 System Context diagram showing system boundary, ${actors.length} user personas, and external integrations.`,
    drawioXml,
    mermaidCode: mermaid,
    stats: {
      nodeCount: actors.length + 1 + (externals.length || 2),
      edgeCount: actors.length + (externals.length || 2),
      boundaryCount: 1,
    },
  };
}

/**
 * 2. C4 Level 2 (Container Architecture) - Flowchart TD (Beautiful Mermaid Compatible)
 */
export function generateC4ContainerLens(rawXml: string): LensGenerationResult {
  const extracted = parseDrawioXmlToDiagram(rawXml);
  const { actors, ingresses, services, topics, databases, externals } = classifyNodes(extracted.nodes);

  const actorLabel = actors[0]?.label || 'Client Device / User';
  const ingressLabel = ingresses[0]?.label || 'API Gateway (Edge Ingress)';
  const serviceList = services.length > 0 ? services : [{ label: 'Offer Targeting Engine' }, { label: 'User Profile Service' }];
  const topicList = topics.length > 0 ? topics : [{ label: 'Kafka: user-events.v1' }];
  const dbList = databases.length > 0 ? databases : [{ label: 'DynamoDB / Cache Store' }];
  const extList = externals.length > 0 ? externals : [{ label: 'Evergent Payment Gateway' }];

  const cleanMmd = (s: string) => s.replace(/[[\]"]/g, '').trim();
  const actorClean = cleanMmd(actorLabel);
  const ingressClean = cleanMmd(ingressLabel);

  let mermaid = `flowchart TD\n`;
  mermaid += `  client["📱 ${actorClean}<br/><i>(Mobile / Browser Client)</i>"]\n`;
  mermaid += `  subgraph Cloud_Platform["DAZN Core Architecture Boundary (AWS Cloud)"]\n`;
  mermaid += `    apigw["🌐 ${ingressClean}<br/><i>(API Gateway / Ingress)</i>"]\n`;
  mermaid += `    subgraph Services_Cluster["Application Microservices Tier"]\n`;
  serviceList.forEach((s, idx) => {
    mermaid += `      srv_${idx}["⚙️ ${cleanMmd(s.label)}<br/><i>(ECS Fargate Microservice)</i>"]\n`;
  });
  mermaid += `    end\n`;
  mermaid += `    subgraph Async_Tier["Event Streaming Tier"]\n`;
  topicList.forEach((t, idx) => {
    mermaid += `      top_${idx}[["📬 ${cleanMmd(t.label)}<br/><i>(Amazon MSK Kafka Topic)</i>"]]\n`;
  });
  mermaid += `    end\n`;
  mermaid += `    subgraph Data_Tier["Storage & Persistence Tier"]\n`;
  dbList.forEach((d, idx) => {
    mermaid += `      db_${idx}[("💾 ${cleanMmd(d.label)}<br/><i>(DynamoDB / Aurora Multi-AZ)</i>")]\n`;
  });
  mermaid += `    end\n`;
  mermaid += `  end\n`;
  extList.forEach((e, idx) => {
    mermaid += `  ext_${idx}["☁️ ${cleanMmd(e.label)}<br/><i>(Third-Party SaaS)</i>"]\n`;
  });
  mermaid += `\n`;
  mermaid += `  client -->|HTTPS / TLS 1.3| apigw\n`;
  mermaid += `  apigw -->|gRPC / Internal mTLS| srv_0\n`;
  mermaid += `  srv_0 -->|Async Publish TCP 9092| top_0\n`;
  mermaid += `  srv_0 -->|Key-Value Query sub-10ms| db_0\n`;
  if (extList.length > 0) {
    mermaid += `  srv_0 -->|REST API Call| ext_0\n`;
  }

  // Draw.io Container XML matching the Mermaid flowchart TD layout:
  let cellId = 2;
  const drawioCells: string[] = [];

  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  // 1. Client / Frontend (centered at top)
  const clientBoxId = cellId++;
  drawioCells.push(`
    <mxCell id="${clientBoxId}" value="&lt;b&gt;${esc(actorLabel)}&lt;/b&gt;&lt;br/&gt;&lt;font style=&quot;font-size: 10px; color: #E0E7FF;&quot;&gt;[Single-Page App / iOS / Android]&lt;br/&gt;React Native &amp; TS Client&lt;/font&gt;" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#1168BD;strokeColor=#0B4884;fontColor=#ffffff;arcSize=8;shadow=1;align=center;verticalAlign=middle;" vertex="1" parent="1">
      <mxGeometry x="380" y="40" width="320" height="70" as="geometry" />
    </mxCell>
  `);

  // 2. Cloud Platform Boundary (AWS Cloud)
  const boundaryId = cellId++;
  drawioCells.push(`
    <mxCell id="${boundaryId}" value="&lt;b&gt;DAZN Core Architecture Boundary [AWS Cloud]&lt;/b&gt;&lt;br/&gt;&lt;font style=&quot;font-size: 10px; color: #475569;&quot;&gt;[VPC: 10.0.0.0/16 | Multi-AZ eu-west-1]&lt;/font&gt;" style="swimlane;whiteSpace=wrap;html=1;startSize=28;fillColor=#F8FAFC;strokeColor=#475569;strokeWidth=2;dashed=1;arcSize=4;rounded=1;fontColor=#0F172A;fontStyle=1;collapsible=0;align=left;spacingLeft=16;" vertex="1" parent="1">
      <mxGeometry x="80" y="160" width="920" height="580" as="geometry" />
    </mxCell>
  `);

  // 3. API Gateway / Ingress (inside Cloud Platform boundary)
  const ingressBoxId = cellId++;
  drawioCells.push(`
    <mxCell id="${ingressBoxId}" value="&lt;b&gt;${esc(ingressLabel)}&lt;/b&gt;&lt;br/&gt;&lt;font style=&quot;font-size: 10px; color: #E0F2FE;&quot;&gt;[Container: API Gateway / Ingress]&lt;br/&gt;TLS 1.3 Termination &amp; WAF&lt;/font&gt;" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#0284C7;strokeColor=#0369A1;fontColor=#ffffff;arcSize=8;shadow=1;align=center;verticalAlign=middle;" vertex="1" parent="1">
      <mxGeometry x="380" y="220" width="320" height="65" as="geometry" />
    </mxCell>
  `);

  // 4. Application Microservices Tier (subgraph container)
  const srvTierId = cellId++;
  drawioCells.push(`
    <mxCell id="${srvTierId}" value="&lt;b&gt;Application Microservices Tier&lt;/b&gt;" style="swimlane;whiteSpace=wrap;html=1;startSize=24;fillColor=#F1F5F9;strokeColor=#94A3B8;strokeWidth=1.5;dashed=1;rounded=1;arcSize=4;fontColor=#334155;fontStyle=1;collapsible=0;align=left;spacingLeft=16;" vertex="1" parent="1">
      <mxGeometry x="120" y="320" width="840" height="110" as="geometry" />
    </mxCell>
  `);

  const firstSrv = serviceList[0]?.label || 'Offer Targeting Engine';
  const firstSrvId = cellId++;
  drawioCells.push(`
    <mxCell id="${firstSrvId}" value="&lt;b&gt;${esc(firstSrv)}&lt;/b&gt;&lt;br/&gt;&lt;font style=&quot;font-size: 10px; color: #CCFBF1;&quot;&gt;[Container: ECS Fargate Microservice]&lt;br/&gt;Offer Evaluation Logic&lt;/font&gt;" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#0F766E;strokeColor=#115E59;fontColor=#ffffff;arcSize=8;shadow=1;align=center;verticalAlign=middle;" vertex="1" parent="1">
      <mxGeometry x="380" y="355" width="320" height="60" as="geometry" />
    </mxCell>
  `);

  // 5. Storage & Persistence Tier (subgraph container, left)
  const dbTierId = cellId++;
  drawioCells.push(`
    <mxCell id="${dbTierId}" value="&lt;b&gt;Storage &amp; Persistence Tier&lt;/b&gt;" style="swimlane;whiteSpace=wrap;html=1;startSize=24;fillColor=#F1F5F9;strokeColor=#94A3B8;strokeWidth=1.5;dashed=1;rounded=1;arcSize=4;fontColor=#334155;fontStyle=1;collapsible=0;align=left;spacingLeft=16;" vertex="1" parent="1">
      <mxGeometry x="120" y="470" width="400" height="230" as="geometry" />
    </mxCell>
  `);

  const dbLabel = dbList[0]?.label || 'DynamoDB / Aurora Multi-AZ';
  const dbBoxId = cellId++;
  drawioCells.push(`
    <mxCell id="${dbBoxId}" value="&lt;b&gt;${esc(dbLabel)}&lt;/b&gt;&lt;br/&gt;&lt;font style=&quot;font-size: 10px; color: #D1FAE5;&quot;&gt;[Container: DynamoDB / Aurora]&lt;br/&gt;Single-Table sub-10ms Store&lt;/font&gt;" style="shape=cylinder3;whiteSpace=wrap;html=1;boundedLbl=1;backgroundOutline=1;size=10;fillColor=#059669;strokeColor=#047857;fontColor=#ffffff;shadow=1;align=center;verticalAlign=middle;" vertex="1" parent="1">
      <mxGeometry x="170" y="520" width="300" height="95" as="geometry" />
    </mxCell>
  `);

  // 6. Event Streaming Tier (subgraph container, right)
  const topicTierId = cellId++;
  drawioCells.push(`
    <mxCell id="${topicTierId}" value="&lt;b&gt;Event Streaming Tier&lt;/b&gt;" style="swimlane;whiteSpace=wrap;html=1;startSize=24;fillColor=#F1F5F9;strokeColor=#94A3B8;strokeWidth=1.5;dashed=1;rounded=1;arcSize=4;fontColor=#334155;fontStyle=1;collapsible=0;align=left;spacingLeft=16;" vertex="1" parent="1">
      <mxGeometry x="560" y="470" width="400" height="230" as="geometry" />
    </mxCell>
  `);

  const topicLabel = topicList[0]?.label || 'Amazon MSK Kafka Topic';
  const kafkaId = cellId++;
  drawioCells.push(`
    <mxCell id="${kafkaId}" value="&lt;b&gt;${esc(topicLabel)}&lt;/b&gt;&lt;br/&gt;&lt;font style=&quot;font-size: 10px; color: #EDE9FE;&quot;&gt;[Container: Amazon MSK Topic]&lt;br/&gt;High-throughput Event Bus&lt;/font&gt;" style="shape=process;whiteSpace=wrap;html=1;backgroundOutline=1;fillColor=#8B5CF6;strokeColor=#7C3AED;fontColor=#ffffff;shadow=1;align=center;verticalAlign=middle;" vertex="1" parent="1">
      <mxGeometry x="610" y="530" width="300" height="75" as="geometry" />
    </mxCell>
  `);

  // 7. Third-Party SaaS (external entity, to the right)
  const extLabel = extList[0]?.label || 'Evergent Payment Gateway';
  const extBoxId = cellId++;
  drawioCells.push(`
    <mxCell id="${extBoxId}" value="&lt;b&gt;${esc(extLabel)}&lt;/b&gt;&lt;br/&gt;&lt;font style=&quot;font-size: 10px; color: #E2E8F0;&quot;&gt;[Third-Party SaaS]&lt;br/&gt;External Payment Gateway&lt;/font&gt;" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#475569;strokeColor=#334155;fontColor=#ffffff;arcSize=8;shadow=1;align=center;verticalAlign=middle;" vertex="1" parent="1">
      <mxGeometry x="1040" y="348" width="220" height="75" as="geometry" />
    </mxCell>
  `);

  // 8. Edges matching Mermaid flow with clean explicit anchors & offsets
  drawioCells.push(`
    <mxCell id="${cellId++}" value="HTTPS / TLS 1.3" style="edgeStyle=orthogonalEdgeStyle;rounded=1;orthogonalLoop=1;jettySize=auto;html=1;exitX=0.5;exitY=1;exitDx=0;exitDy=0;entryX=0.5;entryY=0;entryDx=0;entryDy=0;strokeColor=#1168BD;strokeWidth=2;fontColor=#1E293B;fontSize=10;fontStyle=1;" edge="1" parent="1" source="${clientBoxId}" target="${ingressBoxId}">
      <mxGeometry relative="1" as="geometry" />
    </mxCell>
  `);
  drawioCells.push(`
    <mxCell id="${cellId++}" value="gRPC / Internal mTLS" style="edgeStyle=orthogonalEdgeStyle;rounded=1;orthogonalLoop=1;jettySize=auto;html=1;exitX=0.5;exitY=1;exitDx=0;exitDy=0;entryX=0.5;entryY=0;entryDx=0;entryDy=0;strokeColor=#0284C7;strokeWidth=2;fontColor=#1E293B;fontSize=10;fontStyle=1;" edge="1" parent="1" source="${ingressBoxId}" target="${firstSrvId}">
      <mxGeometry relative="1" as="geometry" />
    </mxCell>
  `);
  drawioCells.push(`
    <mxCell id="${cellId++}" value="Key-Value Query sub-10ms" style="edgeStyle=orthogonalEdgeStyle;rounded=1;orthogonalLoop=1;jettySize=auto;html=1;exitX=0.25;exitY=1;exitDx=0;exitDy=0;entryX=0.5;entryY=0;entryDx=0;entryDy=0;strokeColor=#059669;strokeWidth=2;fontColor=#1E293B;fontSize=10;fontStyle=1;" edge="1" parent="1" source="${firstSrvId}" target="${dbBoxId}">
      <mxGeometry relative="1" as="geometry" />
    </mxCell>
  `);
  drawioCells.push(`
    <mxCell id="${cellId++}" value="Async Publish TCP 9092" style="edgeStyle=orthogonalEdgeStyle;rounded=1;orthogonalLoop=1;jettySize=auto;html=1;exitX=0.75;exitY=1;exitDx=0;exitDy=0;entryX=0.5;entryY=0;entryDx=0;entryDy=0;strokeColor=#8B5CF6;strokeWidth=2;fontColor=#1E293B;fontSize=10;fontStyle=1;" edge="1" parent="1" source="${firstSrvId}" target="${kafkaId}">
      <mxGeometry relative="1" as="geometry" />
    </mxCell>
  `);
  drawioCells.push(`
    <mxCell id="${cellId++}" value="REST API Call" style="edgeStyle=orthogonalEdgeStyle;rounded=1;orthogonalLoop=1;jettySize=auto;html=1;exitX=1;exitY=0.5;exitDx=0;exitDy=0;entryX=0;entryY=0.5;entryDx=0;entryDy=0;strokeColor=#475569;strokeWidth=2;fontColor=#1E293B;fontSize=10;fontStyle=1;" edge="1" parent="1" source="${firstSrvId}" target="${extBoxId}">
      <mxGeometry relative="1" as="geometry" />
    </mxCell>
  `);

  const drawioXml = sanitizeAndHealXml(
    wrapInMxfile('C4 Level 2: Container Architecture', drawioCells.join('\n')),
    false
  );

  return {
    lensId: 'c4_container',
    title: 'C4 Level 2: Container Architecture',
    summary: `Synthesized C4 Level 2 Container diagram detailing runtime deployable units, queues, databases, and communication protocols.`,
    drawioXml,
    mermaidCode: mermaid,
    stats: {
      nodeCount: 1 + serviceList.length + topicList.length + dbList.length,
      edgeCount: 4,
      boundaryCount: 1,
    },
  };
}

/**
 * 3. Dynamic Sequence Diagram (UML 2.5) - SequenceDiagram
 */
export function generateSequenceLens(rawXml: string): LensGenerationResult {
  const extracted = parseDrawioXmlToDiagram(rawXml);
  const { actors, ingresses, services, topics, databases, externals } = classifyNodes(extracted.nodes);

  const actorLabel = actors[0]?.label || 'Client Device';
  const ingressLabel = ingresses[0]?.label || 'API Gateway';
  const serviceLabel = services[0]?.label || 'Application Microservice';
  const queueLabel = topics[0]?.label || 'Kafka Event Bus';
  const dbLabel = databases[0]?.label || 'DynamoDB / Cache';
  const extLabel = externals[0]?.label || 'External SaaS Partner';

  const clean = (str: string) => str.replace(/[^a-zA-Z0-9]/g, '');
  const aId = clean(actorLabel) || 'Client';
  const iId = clean(ingressLabel) || 'APIGateway';
  const sId = clean(serviceLabel) || 'Microservice';
  const qId = clean(queueLabel) || 'EventBroker';
  const dId = clean(dbLabel) || 'Datastore';
  const eId = clean(extLabel) || 'ExternalPartner';

  let mermaid = `sequenceDiagram\n  autonumber\n`;
  mermaid += `  actor ${aId} as ${actorLabel}\n`;
  mermaid += `  participant ${iId} as ${ingressLabel}\n`;
  mermaid += `  participant ${sId} as ${serviceLabel}\n`;
  mermaid += `  participant ${qId} as ${queueLabel}\n`;
  mermaid += `  participant ${dId} as ${dbLabel}\n`;
  mermaid += `  participant ${eId} as ${extLabel}\n\n`;

  mermaid += `  Note over ${aId},${eId}: Critical Execution Path: Request Ingestion, Async Queueing & Persistence\n\n`;
  mermaid += `  ${aId}->>+${iId}: POST /v1/action (JWT Bearer Token, Client Payload)\n`;
  mermaid += `  Note over ${iId}: 1. TLS Termination & Rate Limit<br/>2. WAF & Verify JWT Claims\n\n`;
  mermaid += `  ${iId}->>+${sId}: Forward verified request (gRPC / mTLS)\n`;
  mermaid += `  Note over ${sId}: Business Logic: Compute Target Offers\n\n`;
  mermaid += `  ${sId}->>+${dId}: Query active user profile (PartitionKey: userId)\n`;
  mermaid += `  ${dId}-->>-${sId}: Return profile state (sub-10ms response)\n\n`;
  mermaid += `  ${sId}->>+${qId}: Publish 'OrderSubmittedEvent' (PartitionKey: orderId)\n`;
  mermaid += `  ${qId}-->>-${sId}: ACK: Partition Leader Stored Event\n\n`;
  mermaid += `  alt Partner Call Succeeds\n`;
  mermaid += `    ${sId}->>+${eId}: HTTPS POST /partner/sync (Timeout: 2000ms)\n`;
  mermaid += `    ${eId}-->>-${sId}: 200 OK (Partner Transaction ID)\n`;
  mermaid += `  else Fallback on Partner Timeout\n`;
  mermaid += `    Note over ${sId}: Circuit Breaker Trips -> Queue to Retry DLQ\n`;
  mermaid += `  end\n\n`;
  mermaid += `  ${sId}-->>-${iId}: Return 200 Success Payload\n`;
  mermaid += `  ${iId}-->>-${aId}: 200 OK Response (JSON Body & ETag Header)\n`;

  // Draw.io Sequence XML - 1:1 EXACT PARITY WITH MERMAID
  let cellId = 2;
  const drawioCells: string[] = [];

  const lifelines = [
    { id: aId, label: actorLabel, x: 60, w: 160, cx: 140 },
    { id: iId, label: ingressLabel, x: 270, w: 160, cx: 350 },
    { id: sId, label: serviceLabel, x: 480, w: 180, cx: 570 },
    { id: qId, label: queueLabel, x: 710, w: 170, cx: 795 },
    { id: dId, label: dbLabel, x: 930, w: 170, cx: 1015 },
    { id: eId, label: extLabel, x: 1150, w: 180, cx: 1240 },
  ];

  lifelines.forEach((ll) => {
    const safeLabel = ll.label.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    drawioCells.push(`
      <mxCell id="${cellId++}" value="&lt;b&gt;${safeLabel}&lt;/b&gt;" style="shape=umlLifeline;perimeter=lifelinePerimeter;whiteSpace=wrap;html=1;container=1;collapsible=0;recursiveResize=0;outlineConnect=0;fillColor=#F8FAFC;strokeColor=#475569;fontColor=#0F172A;" vertex="1" parent="1">
        <mxGeometry x="${ll.x}" y="80" width="${ll.w}" height="640" as="geometry" />
      </mxCell>
    `);
  });

  // Note at top
  drawioCells.push(`
    <mxCell id="${cellId++}" value="&lt;b&gt;Note:&lt;/b&gt; Critical Execution Path: Request Ingestion, Async Queueing &amp; Persistence" style="shape=note;whiteSpace=wrap;html=1;size=14;verticalAlign=middle;align=center;fillColor=#FEF3C7;strokeColor=#D97706;fontColor=#78350F;fontSize=10;fontStyle=1;" vertex="1" parent="1">
      <mxGeometry x="60" y="140" width="1270" height="30" as="geometry" />
    </mxCell>
  `);

  // Step 1: Client -> Ingress
  drawioCells.push(`
    <mxCell id="${cellId++}" value="1. POST /v1/action (JWT Bearer Token, Client Payload)" style="html=1;verticalAlign=bottom;endArrow=block;rounded=0;strokeColor=#08427B;strokeWidth=2;fontSize=10;fontColor=#0F172A;" edge="1" parent="1">
      <mxGeometry relative="1" as="geometry">
        <mxPoint x="140" y="195" as="sourcePoint" />
        <mxPoint x="350" y="195" as="targetPoint" />
      </mxGeometry>
    </mxCell>
  `);

  // Step 2: Ingress -> Microservice
  drawioCells.push(`
    <mxCell id="${cellId++}" value="2. Forward verified request (gRPC / mTLS)" style="html=1;verticalAlign=bottom;endArrow=block;rounded=0;strokeColor=#0284C7;strokeWidth=2;fontSize=10;fontColor=#0F172A;" edge="1" parent="1">
      <mxGeometry relative="1" as="geometry">
        <mxPoint x="350" y="240" as="sourcePoint" />
        <mxPoint x="570" y="240" as="targetPoint" />
      </mxGeometry>
    </mxCell>
  `);

  // Step 3: Microservice -> Datastore
  drawioCells.push(`
    <mxCell id="${cellId++}" value="3. Query active user profile (PartitionKey: userId)" style="html=1;verticalAlign=bottom;endArrow=block;rounded=0;strokeColor=#059669;strokeWidth=1.5;fontSize=10;fontColor=#0F172A;" edge="1" parent="1">
      <mxGeometry relative="1" as="geometry">
        <mxPoint x="570" y="285" as="sourcePoint" />
        <mxPoint x="1015" y="285" as="targetPoint" />
      </mxGeometry>
    </mxCell>
  `);

  // Step 4: Datastore -> Microservice (return)
  drawioCells.push(`
    <mxCell id="${cellId++}" value="4. Return profile state (sub-10ms response)" style="html=1;verticalAlign=bottom;endArrow=open;dashed=1;endSize=8;rounded=0;strokeColor=#059669;strokeWidth=1.5;fontSize=10;fontColor=#0F172A;" edge="1" parent="1">
      <mxGeometry relative="1" as="geometry">
        <mxPoint x="1015" y="325" as="sourcePoint" />
        <mxPoint x="570" y="325" as="targetPoint" />
      </mxGeometry>
    </mxCell>
  `);

  // Step 5: Microservice -> Kafka
  drawioCells.push(`
    <mxCell id="${cellId++}" value="5. Publish 'OrderSubmittedEvent' (PartitionKey: orderId)" style="html=1;verticalAlign=bottom;endArrow=block;rounded=0;strokeColor=#8B5CF6;strokeWidth=2;fontSize=10;fontColor=#0F172A;" edge="1" parent="1">
      <mxGeometry relative="1" as="geometry">
        <mxPoint x="570" y="365" as="sourcePoint" />
        <mxPoint x="795" y="365" as="targetPoint" />
      </mxGeometry>
    </mxCell>
  `);

  // Step 6: Kafka -> Microservice (ACK)
  drawioCells.push(`
    <mxCell id="${cellId++}" value="6. ACK: Partition Leader Stored Event" style="html=1;verticalAlign=bottom;endArrow=open;dashed=1;endSize=8;rounded=0;strokeColor=#8B5CF6;strokeWidth=1.5;fontSize=10;fontColor=#0F172A;" edge="1" parent="1">
      <mxGeometry relative="1" as="geometry">
        <mxPoint x="795" y="405" as="sourcePoint" />
        <mxPoint x="570" y="405" as="targetPoint" />
      </mxGeometry>
    </mxCell>
  `);

  // alt Frame: Partner Call & Circuit Breaker
  drawioCells.push(`
    <mxCell id="${cellId++}" value="&lt;b&gt;alt&lt;/b&gt; [Partner Call Succeeds / Fallback on Timeout]" style="shape=umlFrame;whiteSpace=wrap;html=1;width=180;height=22;fillColor=#F8FAFC;strokeColor=#64748B;strokeWidth=1.5;dashed=1;fontColor=#334155;fontSize=10;align=left;spacingLeft=8;" vertex="1" parent="1">
      <mxGeometry x="500" y="435" width="790" height="120" as="geometry" />
    </mxCell>
  `);

  // Step 7: Microservice -> ExternalPartner
  drawioCells.push(`
    <mxCell id="${cellId++}" value="7. HTTPS POST /partner/sync (Timeout: 2000ms)" style="html=1;verticalAlign=bottom;endArrow=block;rounded=0;strokeColor=#475569;strokeWidth=2;fontSize=10;fontColor=#0F172A;" edge="1" parent="1">
      <mxGeometry relative="1" as="geometry">
        <mxPoint x="570" y="470" as="sourcePoint" />
        <mxPoint x="1240" y="470" as="targetPoint" />
      </mxGeometry>
    </mxCell>
  `);

  // Step 8: ExternalPartner -> Microservice (return)
  drawioCells.push(`
    <mxCell id="${cellId++}" value="8. 200 OK (Partner Transaction ID)" style="html=1;verticalAlign=bottom;endArrow=open;dashed=1;endSize=8;rounded=0;strokeColor=#475569;strokeWidth=1.5;fontSize=10;fontColor=#0F172A;" edge="1" parent="1">
      <mxGeometry relative="1" as="geometry">
        <mxPoint x="1240" y="510" as="sourcePoint" />
        <mxPoint x="570" y="510" as="targetPoint" />
      </mxGeometry>
    </mxCell>
  `);

  // Step 9: Microservice -> Ingress (return payload)
  drawioCells.push(`
    <mxCell id="${cellId++}" value="9. Return 200 Success Payload" style="html=1;verticalAlign=bottom;endArrow=open;dashed=1;endSize=8;rounded=0;strokeColor=#0284C7;strokeWidth=2;fontSize=10;fontColor=#0F172A;" edge="1" parent="1">
      <mxGeometry relative="1" as="geometry">
        <mxPoint x="570" y="580" as="sourcePoint" />
        <mxPoint x="350" y="580" as="targetPoint" />
      </mxGeometry>
    </mxCell>
  `);

  // Step 10: Ingress -> Client (200 OK)
  drawioCells.push(`
    <mxCell id="${cellId++}" value="10. 200 OK Response (JSON Body &amp; ETag Header)" style="html=1;verticalAlign=bottom;endArrow=open;dashed=1;endSize=8;rounded=0;strokeColor=#059669;strokeWidth=2;fontSize=10;fontColor=#0F172A;" edge="1" parent="1">
      <mxGeometry relative="1" as="geometry">
        <mxPoint x="350" y="625" as="sourcePoint" />
        <mxPoint x="140" y="625" as="targetPoint" />
      </mxGeometry>
    </mxCell>
  `);

  const drawioXml = sanitizeAndHealXml(
    wrapInMxfile('Runtime Sequence Diagram: End-to-End Call Trace', drawioCells.join('\n')),
    false
  );

  return {
    lensId: 'sequence',
    title: 'Runtime Sequence Diagram: End-to-End Call Trace',
    summary: `Synthesized UML 2.5 Sequence Diagram tracing client request lifecycle, synchronous DB queries, asynchronous Kafka publishing, and circuit-breaker handling.`,
    drawioXml,
    mermaidCode: mermaid,
    stats: { nodeCount: 6, edgeCount: 10 },
  };
}
