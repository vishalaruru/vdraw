import { describe, it, expect } from 'vitest';
import { generateMadrDocument } from '../madrGenerator';
import { simulateScaleWhatIf } from '../whatIfSimulator';
import { detectMissingPatterns, injectArchitecturalPattern } from '../patternInjector';
import { traceRequestHops, highlightDebugHopXml } from '../requestDebugger';
import { buildArbSignOffHtml } from '../arbReportPrinter';

const SAMPLE_ARCH_XML = `<mxfile><diagram name="Arch"><mxGraphModel><root>
  <mxCell id="0"/><mxCell id="1" parent="0"/>
  <mxCell id="2" value="API Gateway" style="rounded=1;fillColor=#0284C7;" vertex="1" parent="1"><mxGeometry x="40" y="60" width="140" height="60" as="geometry"/></mxCell>
  <mxCell id="3" value="Order Service" style="rounded=1;fillColor=#0F766E;" vertex="1" parent="1"><mxGeometry x="240" y="60" width="140" height="60" as="geometry"/></mxCell>
  <mxCell id="4" value="Aurora PostgreSQL" style="shape=cylinder3;fillColor=#059669;" vertex="1" parent="1"><mxGeometry x="440" y="60" width="140" height="80" as="geometry"/></mxCell>
  <mxCell id="5" value="Order Events Kafka Topic" style="rounded=1;fillColor=#8B5CF6;" vertex="1" parent="1"><mxGeometry x="240" y="180" width="160" height="60" as="geometry"/></mxCell>
  <mxCell id="6" value="HTTPS" edge="1" parent="1" source="2" target="3"><mxGeometry relative="1" as="geometry"/></mxCell>
  <mxCell id="7" value="SQL" edge="1" parent="1" source="3" target="4"><mxGeometry relative="1" as="geometry"/></mxCell>
  <mxCell id="8" value="Publish" edge="1" parent="1" source="3" target="5"><mxGeometry relative="1" as="geometry"/></mxCell>
</root></mxGraphModel></diagram></mxfile>`;

describe('stateless architecture tools', () => {
  it('generates MADR 3.0 records tailored to the canvas topology', () => {
    const report = generateMadrDocument(SAMPLE_ARCH_XML);
    expect(report.records.length).toBeGreaterThanOrEqual(3);
    expect(report.markdown).toContain('# Architecture Decision Records (MADR 3.0)');
    expect(report.markdown).toContain('Considered Options');
    expect(report.markdown).toContain('Aurora');
    expect(report.markdown).toContain('Kafka');
    expect(report.metrics.monthlyCostUsd).toBeGreaterThan(0);
  });

  it('simulates 10x scale What-If showing cost & saturation increase', () => {
    const base = simulateScaleWhatIf(SAMPLE_ARCH_XML, 1);
    const peak = simulateScaleWhatIf(SAMPLE_ARCH_XML, 10);
    expect(peak.scaledMonthlyCostUsd).toBeGreaterThan(base.scaledMonthlyCostUsd);
    expect(peak.scaledP95Ms).toBeGreaterThanOrEqual(base.scaledP95Ms);
    expect(peak.saturatedCount).toBeGreaterThan(0);
    expect(peak.recommendations.length).toBeGreaterThan(0);
  });

  it('detects missing WAF, DLQ, and Redis cache and injects them surgically', () => {
    const missing = detectMissingPatterns(SAMPLE_ARCH_XML);
    const ids = missing.map((m) => m.id);
    expect(ids).toContain('add_waf');
    expect(ids).toContain('add_dlq');
    expect(ids).toContain('add_redis_cache');

    const { xml: withWaf } = injectArchitecturalPattern(SAMPLE_ARCH_XML, 'add_waf');
    expect(withWaf).toContain('AWS WAFv2');
    expect(detectMissingPatterns(withWaf).map((m) => m.id)).not.toContain('add_waf');
  });

  it('traces hop-by-hop request path and highlights active hop XML', () => {
    const trace = traceRequestHops(SAMPLE_ARCH_XML);
    expect(trace.hops).toHaveLength(4);
    expect(trace.hops[0].label).toBe('API Gateway');
    expect(trace.hops[trace.hops.length - 1].cumulativeP95Ms).toBe(trace.totalP95Ms);

    const highlighted = highlightDebugHopXml(SAMPLE_ARCH_XML, '3');
    expect(highlighted).toContain('strokeColor=#4F46E5;strokeWidth=4;');
  });

  it('builds printable ARB Sign-Off HTML 1-pager', () => {
    const html = buildArbSignOffHtml(SAMPLE_ARCH_XML);
    expect(html).toContain('Architecture Review Board (ARB) Sign-Off 1-Pager');
    expect(html).toContain('Order Service');
    expect(html).toContain('window.print()');
  });
});
