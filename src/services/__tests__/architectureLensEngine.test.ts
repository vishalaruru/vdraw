import { describe, it, expect } from 'vitest';
import {
  ALL_LENS_DEFINITIONS,
  generateArchitectureLens,
  generateFullWorkbookXml,
} from '../architectureLensEngine';

const EMPTY_CANVAS_XML = `<mxfile><diagram name="Page-1"><mxGraphModel><root><mxCell id="0"/><mxCell id="1" parent="0"/></root></mxGraphModel></diagram></mxfile>`;

const SAMPLE_CANVAS_XML = `<mxfile><diagram name="Sample"><mxGraphModel><root>
  <mxCell id="0"/><mxCell id="1" parent="0"/>
  <mxCell id="2" value="Mobile App User" style="shape=umlActor;" vertex="1" parent="1"><mxGeometry x="40" y="40" width="60" height="80" as="geometry"/></mxCell>
  <mxCell id="3" value="Edge API Gateway" style="rounded=1;" vertex="1" parent="1"><mxGeometry x="200" y="40" width="140" height="60" as="geometry"/></mxCell>
  <mxCell id="4" value="Crystal Ball Engine" style="rounded=1;" vertex="1" parent="1"><mxGeometry x="400" y="40" width="160" height="60" as="geometry"/></mxCell>
  <mxCell id="5" value="Orders DynamoDB" style="shape=cylinder3;" vertex="1" parent="1"><mxGeometry x="620" y="40" width="120" height="80" as="geometry"/></mxCell>
  <mxCell id="6" value="Offer Events Kafka Topic" style="rounded=1;" vertex="1" parent="1"><mxGeometry x="400" y="160" width="180" height="60" as="geometry"/></mxCell>
</root></mxGraphModel></diagram></mxfile>`;

describe('architectureLensEngine', () => {
  it('exposes all 21 enterprise lens definitions across 4 phases', () => {
    expect(ALL_LENS_DEFINITIONS).toHaveLength(21);
    const phases = new Set(ALL_LENS_DEFINITIONS.map((l) => l.phase));
    expect(phases).toEqual(
      new Set([
        'Phase 1: Kickoff',
        'Phase 2: Build',
        'Phase 3: Infra & Security',
        'Phase 4: Operations',
      ])
    );
  });

  it.each(ALL_LENS_DEFINITIONS.map((d) => [d.id, d.name]))(
    'generates valid Mermaid and Draw.io XML with 1:1 parity for %s (%s)',
    (lensId) => {
      const res = generateArchitectureLens(lensId, EMPTY_CANVAS_XML);
      expect(res.lensId).toBe(lensId);
      expect(res.mermaidCode.trim().length).toBeGreaterThan(0);
      expect(res.drawioXml).toContain('<mxfile');
      expect(res.drawioXml).toContain('<mxCell id="0"');
      expect(res.drawioXml).toContain('<mxCell id="1"');
    }
  );

  it('maintains Phase 1 & Phase 2 critical parity elements (DFD D2, ERD OFFER_REDEMPTION, DynamoDB Q1-Q3)', () => {
    const dfd = generateArchitectureLens('dfd', EMPTY_CANVAS_XML);
    expect(dfd.drawioXml).toContain('D1: User Profile Store');
    expect(dfd.drawioXml).toContain('D2: Order Ledger Store');
    expect(dfd.drawioXml).toContain('Payment Auth');
    expect(dfd.drawioXml).toContain('Transaction Record');

    const erd = generateArchitectureLens('erd_schema', EMPTY_CANVAS_XML);
    expect(erd.drawioXml).toContain('USER');
    expect(erd.drawioXml).toContain('SUBSCRIPTION');
    expect(erd.drawioXml).toContain('OFFER_REDEMPTION');
    expect(erd.drawioXml).toContain('INVOICE');
    expect(erd.drawioXml).toContain('redeems');

    const ddb = generateArchitectureLens('dynamodb_patterns', EMPTY_CANVAS_XML);
    expect(ddb.drawioXml).toContain('Query 1: Get User Profile');
    expect(ddb.drawioXml).toContain('Query 2: List User Subscriptions');
    expect(ddb.drawioXml).toContain('Query 3: GSI1 Lookup by Email');
    expect(ddb.drawioXml).toContain('sub-5ms GetItem');
  });

  it('maintains Phase 3 Infra & Security parity elements', () => {
    const cloud = generateArchitectureLens('cloud_topology', EMPTY_CANVAS_XML);
    expect(cloud.drawioXml).toContain('AWS VPC (10.0.0.0/16) - Multi-AZ');
    expect(cloud.drawioXml).toContain('Public Subnet (10.0.1.0/24)');
    expect(cloud.drawioXml).toContain('Private App Subnet (10.0.10.0/24)');
    expect(cloud.drawioXml).toContain('Isolated Database Subnet (10.0.20.0/24)');

    const net = generateArchitectureLens('network_routing', EMPTY_CANVAS_XML);
    expect(net.drawioXml).toContain('SG: TCP 8080');
    expect(net.drawioXml).toContain('SG: TCP 5432');
    expect(net.drawioXml).toContain('SG: TCP 9092');

    const threat = generateArchitectureLens('threat_model', EMPTY_CANVAS_XML);
    expect(threat.drawioXml).toContain('Zone 0: Untrusted Public Internet');
    expect(threat.drawioXml).toContain('Zone 1: Perimeter DMZ (Trust Boundary 1)');
    expect(threat.drawioXml).toContain('Zone 2: Private Network (Trust Boundary 2)');
    expect(threat.drawioXml).toContain('Spoofing / DDoS Attack');

    const auth = generateArchitectureLens('auth_flow', EMPTY_CANVAS_XML);
    expect(auth.drawioXml).toContain('PKCE challenge');
    expect(auth.drawioXml).toContain('Verify JWT Signature (RS256) &amp; Scopes');
    expect(auth.drawioXml).toContain('8. 200 OK Protected User Data');
  });

  it('maintains Phase 4 Operations & Resiliency parity elements', () => {
    const lineage = generateArchitectureLens('data_lineage', EMPTY_CANVAS_XML);
    expect(lineage.drawioXml).toContain('Snowflake Data Mart');
    expect(lineage.drawioXml).toContain('Looker Dashboards');

    const cicd = generateArchitectureLens('cicd_pipeline', EMPTY_CANVAS_XML);
    expect(cicd.drawioXml).toContain('Wiz CLI Security Scan');
    expect(cicd.drawioXml).toContain('CloudFront Cache');

    const dr = generateArchitectureLens('dr_failover', EMPTY_CANVAS_XML);
    expect(dr.drawioXml).toContain('Primary Region: eu-west-1 (Active)');
    expect(dr.drawioXml).toContain('Standby Region: eu-central-1 (Warm Standby)');
    expect(dr.drawioXml).toContain('Replication Latency &lt; 1s');

    const otel = generateArchitectureLens('observability', EMPTY_CANVAS_XML);
    expect(otel.drawioXml).toContain('OTel Collector');
    expect(otel.drawioXml).toContain('PagerDuty / Slack Alerts');

    const blast = generateArchitectureLens('blast_radius', EMPTY_CANVAS_XML);
    expect(blast.drawioXml).toContain('Circuit Breaker OPEN');
    expect(blast.drawioXml).toContain('Serve Stale Offers');
  });

  it('dynamically projects active canvas components into generated lenses', () => {
    const cloud = generateArchitectureLens('cloud_topology', SAMPLE_CANVAS_XML);
    expect(cloud.mermaidCode).toContain('Edge API Gateway');
    expect(cloud.mermaidCode).toContain('Crystal Ball Engine');
    expect(cloud.mermaidCode).toContain('Orders DynamoDB');
    expect(cloud.drawioXml).toContain('Crystal Ball Engine');
    expect(cloud.drawioXml).toContain('Orders DynamoDB');

    const dr = generateArchitectureLens('dr_failover', SAMPLE_CANVAS_XML);
    expect(dr.mermaidCode).toContain('Crystal Ball Engine');
    expect(dr.drawioXml).toContain('Crystal Ball Engine');
  });

  it('projects secondary services and generates a 21-page .drawio workbook', () => {
    const multiXml = SAMPLE_CANVAS_XML.replace(
      '</root>',
      '<mxCell id="7" value="Entitlements Worker" style="rounded=1;" vertex="1" parent="1"><mxGeometry x="400" y="260" width="160" height="60" as="geometry"/></mxCell></root>'
    );
    const cloud = generateArchitectureLens('cloud_topology', multiXml);
    expect(cloud.mermaidCode).toContain('Crystal Ball Engine');
    expect(cloud.mermaidCode).toContain('Entitlements Worker');
    expect(cloud.drawioXml).toContain('Entitlements Worker');

    const otel = generateArchitectureLens('observability', multiXml);
    expect(otel.drawioXml).toContain('Entitlements Worker');

    const workbook = generateFullWorkbookXml(multiXml);
    const pageCount = (workbook.match(/<diagram\b/g) || []).length;
    expect(pageCount).toBe(21);
    expect(workbook).toContain('</mxfile>');
  });
});
