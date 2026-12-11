import { describe, it, expect } from 'vitest';
import { generateCanvasHeatmap } from '../canvasHeatmap';

const SAMPLE_XML = `<mxfile><diagram name="Test"><mxGraphModel><root>
  <mxCell id="0"/><mxCell id="1" parent="0"/>
  <mxCell id="10" value="AWS VPC (10.0.0.0/16)" style="swimlane;fillColor=#F8FAFC;" vertex="1" parent="1"><mxGeometry x="20" y="20" width="600" height="400" as="geometry"/></mxCell>
  <mxCell id="2" value="API Gateway" style="rounded=1;fillColor=#0284C7;" vertex="1" parent="1"><mxGeometry x="40" y="60" width="140" height="60" as="geometry"/></mxCell>
  <mxCell id="3" value="ECS Fargate Service" style="rounded=1;fillColor=#0F766E;" vertex="1" parent="1"><mxGeometry x="220" y="60" width="140" height="60" as="geometry"/></mxCell>
  <mxCell id="4" value="Aurora PostgreSQL" style="shape=cylinder3;fillColor=#059669;" vertex="1" parent="1"><mxGeometry x="400" y="60" width="140" height="80" as="geometry"/></mxCell>
  <mxCell id="5" value="Evergent Partner API" style="rounded=1;fillColor=#475569;" vertex="1" parent="1"><mxGeometry x="220" y="180" width="140" height="60" as="geometry"/></mxCell>
  <mxCell id="6" value="HTTPS" edge="1" parent="1" source="2" target="3"><mxGeometry relative="1" as="geometry"/></mxCell>
  <mxCell id="7" value="SQL" edge="1" parent="1" source="3" target="4"><mxGeometry relative="1" as="geometry"/></mxCell>
</root></mxGraphModel></diagram></mxfile>`;

describe('canvasHeatmap', () => {
  it('generates FinOps cost heatmap and preserves VPC container styling', () => {
    const res = generateCanvasHeatmap(SAMPLE_XML, 'cost');
    expect(res.mode).toBe('cost');
    expect(res.scores.length).toBe(4);
    expect(res.heatmapXml).toContain('fillColor=#F8FAFC'); // VPC container untouched
    expect(res.heatmapXml).toMatch(/fillColor=#(dcfce7|fef3c7|fee2e2)/);
  });

  it('generates P95 latency heatmap highlighting external WAN / critical path', () => {
    const res = generateCanvasHeatmap(SAMPLE_XML, 'latency');
    expect(res.mode).toBe('latency');
    const partner = res.scores.find((s) => s.nodeId === '5');
    expect(partner?.tier).toBe('high');
    expect(res.heatmapXml).toContain('fillColor=#fee2e2');
  });

  it('generates security posture heatmap flagging unannotated edge/datastore nodes', () => {
    const res = generateCanvasHeatmap(SAMPLE_XML, 'security');
    expect(res.mode).toBe('security');
    const db = res.scores.find((s) => s.nodeId === '4');
    expect(db?.tier).toBe('medium');
    expect(db?.metricLabel).toBe('Verify KMS');
  });
});
