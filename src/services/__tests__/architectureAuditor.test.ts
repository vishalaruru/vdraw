import { describe, it, expect } from 'vitest';
import {
  auditArchitectureDiagram,
  applySurgicalAuditAutoFix,
} from '../architectureAuditor';

const SAMPLE_PUBLIC_APP_XML = `<mxfile><diagram id="d1" name="Page-1"><mxGraphModel><root>
  <mxCell id="0"/>
  <mxCell id="1" parent="0"/>
  <mxCell id="vpc" value="AWS VPC" style="swimlane;" vertex="1" parent="1"><mxGeometry x="200" y="40" width="600" height="400" as="geometry"/></mxCell>
  <mxCell id="c1" value="Web Client" style="rounded=1;" vertex="1" parent="1"><mxGeometry x="40" y="150" width="120" height="60" as="geometry"/></mxCell>
  <mxCell id="s1" value="Order API Service" style="rounded=1;" vertex="1" parent="vpc"><mxGeometry x="240" y="150" width="140" height="60" as="geometry"/></mxCell>
  <mxCell id="db1" value="PostgreSQL Multi-AZ DB Cluster" style="shape=cylinder3;" vertex="1" parent="vpc"><mxGeometry x="480" y="150" width="120" height="60" as="geometry"/></mxCell>
  <mxCell id="e1" value="HTTPS" edge="1" parent="1" source="c1" target="s1"><mxGeometry relative="1" as="geometry"/></mxCell>
  <mxCell id="e2" value="SQL" edge="1" parent="1" source="s1" target="db1"><mxGeometry relative="1" as="geometry"/></mxCell>
</root></mxGraphModel></diagram></mxfile>`;

const SNOWFLAKE_TO_S3_XML = `<mxfile><diagram id="d1" name="Page-1"><mxGraphModel><root>
  <mxCell id="0"/>
  <mxCell id="1" parent="0"/>
  <mxCell id="vpc" value="AWS VPC Private Subnet" style="swimlane;" vertex="1" parent="1"><mxGeometry x="40" y="40" width="600" height="300" as="geometry"/></mxCell>
  <mxCell id="sf" value="Snowflake Data Warehouse" style="rounded=1;" vertex="1" parent="vpc"><mxGeometry x="80" y="120" width="160" height="60" as="geometry"/></mxCell>
  <mxCell id="s3" value="Amazon S3 Bucket" style="rounded=1;" vertex="1" parent="vpc"><mxGeometry x="380" y="120" width="140" height="60" as="geometry"/></mxCell>
  <mxCell id="e1" value="PrivateLink" edge="1" parent="1" source="sf" target="s3"><mxGeometry relative="1" as="geometry"/></mxCell>
</root></mxGraphModel></mxfile>`;

describe('Deterministic Security & SOLID Audit Engine', () => {
  it('returns identical score and findings across repeated runs', async () => {
    const run1 = await auditArchitectureDiagram(SAMPLE_PUBLIC_APP_XML);
    const run2 = await auditArchitectureDiagram(SAMPLE_PUBLIC_APP_XML);
    expect(run1.overallScore).toBe(run2.overallScore);
    expect(run1.pillarScores).toEqual(run2.pillarScores);
    expect(run1.findings.map((f) => f.ruleId)).toEqual(run2.findings.map((f) => f.ruleId));
  });

  it('recognizes Multi-AZ DB Cluster and VPC umbrella without false positives', async () => {
    const result = await auditArchitectureDiagram(SAMPLE_PUBLIC_APP_XML);
    const ruleIds = result.findings.map((f) => f.ruleId);
    expect(ruleIds).not.toContain('REL-SPOF-01');
    expect(ruleIds).not.toContain('SEC-NET-01');
    expect(ruleIds).not.toContain('SEC-KMS-01');
    expect(ruleIds).toContain('SEC-NET-OK');
    expect(ruleIds).toContain('REL-SPOF-OK');
  });

  it('does not flag WAF or KMS on internal Snowflake -> S3 data pipelines', async () => {
    const result = await auditArchitectureDiagram(SNOWFLAKE_TO_S3_XML);
    const ruleIds = result.findings.map((f) => f.ruleId);
    expect(ruleIds).not.toContain('SEC-WAF-01');
    expect(ruleIds).not.toContain('SEC-KMS-01');
    expect(ruleIds).not.toContain('PERF-CACHE-01');
    expect(result.nominalStatus).toBe('Nominal Enterprise Standard');
    expect(result.overallScore).toBeGreaterThanOrEqual(85);
  });

  it('produces strictly higher and consistent score after Auto-Fix + re-run', async () => {
    const before = await auditArchitectureDiagram(SAMPLE_PUBLIC_APP_XML);
    const wafFinding = before.findings.find((f) => f.ruleId === 'SEC-WAF-01');
    expect(wafFinding).toBeDefined();

    const { xml: fixedXml } = applySurgicalAuditAutoFix(SAMPLE_PUBLIC_APP_XML, wafFinding!);
    const after1 = await auditArchitectureDiagram(fixedXml);
    const after2 = await auditArchitectureDiagram(fixedXml);

    expect(after1.overallScore).toBeGreaterThan(before.overallScore);
    expect(after1.overallScore).toBe(after2.overallScore);
    expect(after1.findings.some((f) => f.ruleId === 'SEC-WAF-01')).toBe(false);
    expect(after1.findings.some((f) => f.ruleId === 'SEC-WAF-OK')).toBe(true);
  });

  it('recognizes Multi-AZ DB Cluster icon style even when label is simply "Campaign File DB"', async () => {
    const campaignXml = `<mxfile><diagram id="d1" name="Page-1"><mxGraphModel><root>
      <mxCell id="0"/>
      <mxCell id="1" parent="0"/>
      <mxCell id="vpc" value="VPC" style="swimlane;" vertex="1" parent="1"><mxGeometry x="40" y="80" width="460" height="420" as="geometry"/></mxCell>
      <mxCell id="sf" value="Snowflake" style="rounded=1;" vertex="1" parent="1"><mxGeometry x="40" y="10" width="80" height="50" as="geometry"/></mxCell>
      <mxCell id="s3" value="S3 Export of Daily job files" style="rounded=1;" vertex="1" parent="1"><mxGeometry x="220" y="10" width="120" height="50" as="geometry"/></mxCell>
      <mxCell id="db" value="Campaign File DB" style="shape=mxgraph.aws4.rds_multi_az_db_cluster;fillColor=#C925D1;" vertex="1" parent="vpc"><mxGeometry x="80" y="120" width="78" height="78" as="geometry"/></mxCell>
      <mxCell id="l1" value="Campaign File Listener" style="rounded=1;" vertex="1" parent="vpc"><mxGeometry x="260" y="120" width="120" height="60" as="geometry"/></mxCell>
      <mxCell id="q1" value="File Queue" style="rounded=1;" vertex="1" parent="vpc"><mxGeometry x="220" y="260" width="100" height="60" as="geometry"/></mxCell>
      <mxCell id="dlq" value="SQS Dead-Letter Queue (DLQ)" style="rounded=1;" vertex="1" parent="vpc"><mxGeometry x="220" y="360" width="100" height="60" as="geometry"/></mxCell>
      <mxCell id="e1" edge="1" parent="1" source="sf" target="s3"><mxGeometry relative="1" as="geometry"/></mxCell>
      <mxCell id="e2" edge="1" parent="1" source="l1" target="db"><mxGeometry relative="1" as="geometry"/></mxCell>
      <mxCell id="e3" edge="1" parent="1" source="q1" target="dlq"><mxGeometry relative="1" as="geometry"/></mxCell>
    </root></mxGraphModel></diagram></mxfile>`;

    const result = await auditArchitectureDiagram(campaignXml);
    const ruleIds = result.findings.map((f) => f.ruleId);
    expect(ruleIds).not.toContain('REL-SPOF-01');
    expect(ruleIds).not.toContain('SEC-WAF-01');
    expect(ruleIds).not.toContain('SEC-NET-01');
    expect(ruleIds).not.toContain('REL-DLQ-01');
    expect(ruleIds).not.toContain('PERF-CACHE-01');
    expect(ruleIds).toContain('REL-SPOF-OK');
    expect(ruleIds).toContain('SEC-NET-OK');
    expect(ruleIds).toContain('REL-DLQ-OK');
  });
});
