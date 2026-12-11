// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { sanitizeSvg } from '../htmlSanitizer';

describe('sanitizeSvg', () => {
  it('returns empty string for empty input', () => {
    expect(sanitizeSvg('')).toBe('');
  });

  it('preserves valid SVG, styles, markers, and Mermaid data attributes', () => {
    const input = `<svg viewBox="0 0 200 100" xmlns="http://www.w3.org/2000/svg">
      <style>.node { fill: #fff; }</style>
      <defs>
        <marker id="arrow" markerWidth="10" markerHeight="10" refX="8" refY="3" orient="auto">
          <path d="M0,0 L0,6 L9,3 z" />
        </marker>
      </defs>
      <rect class="node" data-id="n1" data-shape="rect" x="10" y="10" width="80" height="40" style="stroke:#333" />
      <path d="M90,30 L150,30" data-from="n1" data-to="n2" marker-end="url(#arrow)" />
      <foreignObject x="15" y="15" width="70" height="30"><div>Node 1</div></foreignObject>
    </svg>`;

    const output = sanitizeSvg(input);
    expect(output).toContain('<svg');
    expect(output).toContain('<style>');
    expect(output).toContain('<marker');
    expect(output).toContain('data-id="n1"');
    expect(output).toContain('data-from="n1"');
    expect(output).toContain('marker-end="url(#arrow)"');
    expect(output).toContain('<foreignObject');
  });

  it('strips script tags, inline event handlers, and javascript URIs', () => {
    const malicious = `<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)">
      <script>alert('xss')</script>
      <rect onclick="alert(2)" x="0" y="0" width="10" height="10" />
      <image href="x" onerror="alert(3)" />
      <a href="javascript:alert(4)"><text x="10" y="20">Click</text></a>
    </svg>`;

    const output = sanitizeSvg(malicious);
    expect(output).not.toContain('<script');
    expect(output).not.toContain('alert(');
    expect(output).not.toContain('onload');
    expect(output).not.toContain('onclick');
    expect(output).not.toContain('onerror');
    expect(output).not.toContain('javascript:');
    expect(output).toContain('<rect');
    expect(output).toContain('<text');
  });
});
