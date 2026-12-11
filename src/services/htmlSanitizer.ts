import DOMPurify from 'dompurify';

/**
 * Sanitize SVG markup before rendering via dangerouslySetInnerHTML.
 * Preserves SVG elements, filters, inline <style>, <foreignObject>, and Mermaid data attributes,
 * while stripping <script>, event handlers (onload/onerror/onclick), and unsafe URIs.
 */
export function sanitizeSvg(svg: string): string {
  if (!svg) return '';

  return DOMPurify.sanitize(svg, {
    USE_PROFILES: { svg: true, svgFilters: true, html: true },
    ADD_TAGS: ['style', 'foreignObject'],
    ADD_ATTR: [
      'style',
      'class',
      'data-id',
      'data-label',
      'data-shape',
      'data-from',
      'data-to',
      'data-style',
      'data-arrow-start',
      'data-arrow-end',
      'marker-end',
      'marker-start',
      'dominant-baseline',
      'text-anchor',
    ],
  });
}
