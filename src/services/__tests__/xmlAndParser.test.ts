import { describe, it, expect } from 'vitest';
import { parseDrawioXmlToDiagram } from '../diagramXmlParser';
import {
  normalizeUnicodeForDrawio,
  deduplicateXmlAttributes,
  sanitizeAndHealXml,
} from '../xmlSanitizer';
import { extractTopologyFromXml } from '../architectureAuditor';

const TEST_XML = `<mxfile><diagram name="Test"><mxGraphModel><root>
  <mxCell id="0"/><mxCell id="1" parent="0"/>
  <mxCell id="2" value="API Gateway" style="rounded=1;fillColor=#0284C7;" vertex="1" parent="1"><mxGeometry x="40" y="40" width="140" height="60" as="geometry"/></mxCell>
  <mxCell id="3" value="Core Service" style="rounded=1;fillColor=#0F766E;" vertex="1" parent="1"><mxGeometry x="240" y="40" width="140" height="60" as="geometry"/></mxCell>
  <mxCell id="4" value="HTTPS" edge="1" parent="1" source="2" target="3"><mxGeometry relative="1" as="geometry"/></mxCell>
</root></mxGraphModel></diagram></mxfile>`;

describe('diagramXmlParser & xmlSanitizer', () => {
  it('parses nodes and edges accurately from Draw.io XML', () => {
    const parsed = parseDrawioXmlToDiagram(TEST_XML);
    expect(parsed.nodes).toHaveLength(2);
    expect(parsed.edges).toHaveLength(1);
    expect(parsed.nodes.map((n) => n.label)).toEqual(['API Gateway', 'Core Service']);
    expect(parsed.edges[0].label).toBe('HTTPS');
  });

  it('normalizes Unicode punctuation and arrows safely for Draw.io', () => {
    const raw = 'Service A — “Primary” → Service B';
    const normalized = normalizeUnicodeForDrawio(raw);
    expect(normalized).not.toContain('—');
    expect(normalized).not.toContain('“');
    expect(normalized).not.toContain('→');
    expect(normalized).toContain('->');
  });

  it('deduplicates repeated XML attributes on elements', () => {
    const dup = '<mxGeometry x="10" y="20" y="30" width="100" height="50" as="geometry"/>';
    const cleaned = deduplicateXmlAttributes(dup);
    const yMatches = cleaned.match(/\by="/g);
    expect(yMatches).toHaveLength(1);
  });

  it('preserves custom fillColors when enforceAwsStencils is false', () => {
    const healed = sanitizeAndHealXml(TEST_XML, false);
    expect(healed).toContain('fillColor=#0284C7');
    expect(healed).toContain('fillColor=#0F766E');
    expect(healed).not.toContain('fillColor=#232F3E');
  });

  it('extracts topology nodes and edges for auditing', () => {
    const topology = extractTopologyFromXml(TEST_XML);
    expect(topology.nodes).toHaveLength(2);
    expect(topology.edges).toHaveLength(1);
    expect(topology.edges[0].source).toBe('2');
    expect(topology.edges[0].target).toBe('3');
  });
});
