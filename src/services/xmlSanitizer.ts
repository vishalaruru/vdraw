/**
 * Universal XML Sanitizer & Attribute Deduplicator for Draw.io.
 *
 * Prevents Draw.io parser errors such as:
 * "Not a diagram file (error on line X at column Y: Attribute 'y' is redefined)"
 *
 * Hallucinated duplicate attributes from LLMs or corrupted XML tags
 * are automatically sanitized before being delivered to Draw.io's mxGraph engine.
 */

/**
 * Normalizes Unicode characters to safe ASCII and standard XML numeric entities.
 * Draw.io's internal serializer/deflater calls window.atob(), which crashes with:
 * "Failed to execute 'atob' on 'Window': The string to be decoded contains characters outside of the Latin1 range."
 * if any character code is > 255.
 */
export function normalizeUnicodeForDrawio(xml: string): string {
  if (!xml) return xml;

  return xml
    // Replace em-dash, en-dash, figure dash with safe hyphen
    .replace(/[\u2010\u2011\u2012\u2013\u2014\u2015\u2212]/g, ' - ')
    // Replace right and left arrows with standard ASCII arrows
    .replace(/[\u2192\u2794\u27A1\u21D2]/g, '->')
    .replace(/[\u2190\u2B05\u21D0]/g, '<-')
    .replace(/[\u2194\u21D4]/g, '<->')
    // Replace smart quotes and apostrophes
    .replace(/[\u2018\u2019\u201A\u201B\u2032]/g, "'")
    .replace(/[\u201C\u201D\u201E\u201F\u2033]/g, '"')
    // Replace bullets & mid-dots
    .replace(/[\u2022\u2023\u25E6\u00B7]/g, '*')
    // Replace checkmarks
    .replace(/[\u2713\u2714]/g, '[OK]')
    // Replace ellipsis
    .replace(/\u2026/g, '...')
    // Replace any remaining non-ASCII character with standard XML numeric reference
    .replace(/[^\x00-\x7F]/g, (char) => `&#${char.charCodeAt(0)};`);
}

/**
 * Deduplicates attributes on every XML tag and auto-heals unescaped ampersands.
 */
export function deduplicateXmlAttributes(xml: string): string {
  if (!xml) return xml;

  // 1. Auto-heal unescaped '&' characters into '&amp;' if not part of a valid XML entity
  const sanitized = xml.replace(/&(?!(?:amp|lt|gt|quot|apos|#\d+|#x[0-9a-fA-F]+);)/g, '&amp;');

  // 2. Matches any XML opening or self-closing tag: <tagName ... > or <tagName ... />
  // Excludes processing instructions (<?xml) and comments (<!--)
  return sanitized.replace(
    /<([a-zA-Z0-9_:-]+)((?:\s+[^=>/]+(?:=(?:"[^"]*"|'[^']*'|[^\s>]+))?)*)\s*(\/?)>/g,
    (whole, tagName, attrString, selfClose) => {
      if (!attrString || !attrString.trim() || tagName.startsWith('?') || tagName.startsWith('!')) {
        return whole;
      }

      // Extract each attribute: name="value" or name='value' or standalone name
      const attrRegex = /([a-zA-Z0-9_:-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g;
      const seenAttrs = new Set<string>();
      const cleanedAttrs: string[] = [];

      let match;
      while ((match = attrRegex.exec(attrString)) !== null) {
        const attrName = match[1];
        if (seenAttrs.has(attrName)) {
          // Discard duplicate attribute on the same element
          continue;
        }
        seenAttrs.add(attrName);

        const val = match[2] !== undefined ? match[2] : match[3] !== undefined ? match[3] : match[4];
        if (val !== undefined) {
          cleanedAttrs.push(`${attrName}="${val}"`);
        } else {
          cleanedAttrs.push(attrName);
        }
      }

      const closeSuffix = selfClose ? ' />' : '>';
      return `<${tagName} ${cleanedAttrs.join(' ')}${closeSuffix}`;
    }
  );
}

/**
 * Deduplicates keys in style="..." attributes so Draw.io color and style changes reflect immediately.
 */
export function sanitizeXmlStyles(xml: string): string {
  if (!xml) return xml;

  return xml.replace(/\bstyle="([^"]+)"/g, (_, styleStr) => {
    const parts = styleStr.split(';').filter(Boolean);
    const map = new Map<string, string>();
    const flags: string[] = [];
    for (const part of parts) {
      const eqIdx = part.indexOf('=');
      if (eqIdx !== -1) {
        map.set(part.slice(0, eqIdx), part.slice(eqIdx + 1));
      } else {
        if (!flags.includes(part)) flags.push(part);
      }
    }
    const clean = [...flags, ...Array.from(map.entries()).map(([k, v]) => `${k}=${v}`)].join(';') + ';';
    return `style="${clean}"`;
  });
}

/**
 * Comprehensive XML health check & sanitizer before sending to Draw.io iframe.
 */
export function sanitizeAndHealXml(xml: string, enforceAwsStencils: boolean = false): string {
  if (!xml) return xml;

  // 1. Normalize all Unicode characters to safe Latin1 / ASCII (prevents Draw.io atob crash)
  let clean = normalizeUnicodeForDrawio(xml);

  // 2. Deduplicate styles
  clean = sanitizeXmlStyles(clean);

  // 3. Deduplicate XML attributes (e.g. redundant y="...", x="...", id="...")
  clean = deduplicateXmlAttributes(clean);

  // 4. Only convert to AWS stencils if explicitly requested (e.g. for raw cloud infra generator)
  if (enforceAwsStencils) {
    clean = replaceGenericBoxesWithAwsStencils(clean);
    clean = ensureLabelsBelowIcons(clean);
  }

  // 5. Final safety pass for Unicode characters
  clean = normalizeUnicodeForDrawio(clean);

  return clean;
}

/**
 * Guarantees that all component/icon text labels render strictly BELOW the icon,
 * eliminating any overlap of text on top of logos.
 */
export function ensureLabelsBelowIcons(xml: string): string {
  if (!xml) return xml;

  // Replace label positions on icon cells (preserving official AWS resourceIcon stencils)
  return xml.replace(
    /(<mxCell\b[^>]*\bstyle=")([^"]*)("[^>]*>)/gi,
    (whole, prefix, style, suffix) => {
      // Do not alter container groupings (VPCs, Subnets, Availability Zones) or edges
      if (
        whole.includes('edge="1"') ||
        whole.includes('dashed=1') ||
        whole.includes('strokeWidth=2') ||
        /Subnet|VPC|Availability Zone|Cloud \(|Region \(/i.test(whole)
      ) {
        return whole;
      }

      // Check if this cell is a vertex icon
      const isIcon =
        style.includes('shape=mxgraph.aws4.') ||
        style.includes('shape=mxgraph.gcp2.') ||
        style.includes('shape=mxgraph.azure.') ||
        style.includes('shape=mxgraph.kubernetes.') ||
        style.includes('shape=image') ||
        style.includes('resIcon=') ||
        (whole.includes('vertex="1"') && !whole.includes('edge="1"'));

      if (!isIcon) return whole;

      let updatedStyle = style;

      // Clean out existing label positioning & alignment keys to prevent conflicts
      updatedStyle = updatedStyle
        .replace(/\bverticalLabelPosition=[^;]+;?/g, '')
        .replace(/\bverticalAlign=[^;]+;?/g, '')
        .replace(/\balign=[^;]+;?/g, '')
        .replace(/\bspacingTop=[^;]+;?/g, '')
        .replace(/\bhtml=[^;]+;?/g, '');

      // Force proper label positioning strictly below the icon
      updatedStyle += ';verticalLabelPosition=bottom;verticalAlign=top;align=center;html=1;spacingTop=6;';

      return `${prefix}${updatedStyle.replace(/;+/g, ';')}${suffix}`;
    }
  );
}

/**
 * Replaces any generic rectangular boxes in an AWS diagram with official AWS stencils.
 * Ensures zero plain colored boxes exist in the final cloud infrastructure architecture.
 */
export function replaceGenericBoxesWithAwsStencils(xml: string): string {
  if (!xml) return xml;

  const baseAwsStyle =
    'sketch=0;outlineConnect=0;fontColor=#232F3E;gradientColor=none;fillColor=#232F3E;strokeColor=none;dashed=0;verticalLabelPosition=bottom;verticalAlign=top;align=center;html=1;fontSize=11;fontStyle=0;aspect=fixed;shape=mxgraph.aws4.resourceIcon;';

  return xml.replace(
    /(<mxCell\b[^>]*\bvalue="([^"]*)"[^>]*\bstyle=")([^"]*)("[^>]*>)/gi,
    (whole, prefix, label, style, suffix) => {
      // Do not alter containers or edges
      if (
        whole.includes('edge="1"') ||
        whole.includes('dashed=1') ||
        /Subnet|VPC|Availability Zone|Cloud \(|Region \(/i.test(label) ||
        /Subnet|VPC|Availability Zone|Cloud \(|Region \(/i.test(whole)
      ) {
        return whole;
      }

      // If already has an official resourceIcon with resIcon, preserve it
      if (style.includes('shape=mxgraph.aws4.resourceIcon') && style.includes('resIcon=')) {
        return whole;
      }

      // Map label to official AWS resource icon
      const l = label.toLowerCase();
      let resIcon = 'mxgraph.aws4.ecs';

      if (
        l.includes('lambda') ||
        l.includes('function') ||
        l.includes('serverless') ||
        l.includes('handler') ||
        l.includes('trigger') ||
        l.includes('bioffer') ||
        l.includes('crystal ball') ||
        l.includes('personaliz') ||
        l.includes('fetch offer')
      ) {
        resIcon = 'mxgraph.aws4.lambda';
      } else if (
        l.includes('kafka') ||
        l.includes('stream') ||
        l.includes('msk') ||
        l.includes('eventbus') ||
        l.includes('event bus') ||
        l.includes('offer targeting')
      ) {
        resIcon = 'mxgraph.aws4.managed_streaming_for_kafka';
      } else if (
        l.includes('sns') ||
        l.includes('topic') ||
        l.includes('notification') ||
        l.includes('billing')
      ) {
        resIcon = 'mxgraph.aws4.sns';
      } else if (l.includes('sqs') || l.includes('queue') || l.includes('dlq')) {
        resIcon = 'mxgraph.aws4.sqs';
      } else if (
        l.includes('dynamo') ||
        l.includes('nosql') ||
        l.includes('document') ||
        l.includes('template store') ||
        l.includes('user targeting') ||
        l.includes('personalized offers')
      ) {
        resIcon = 'mxgraph.aws4.dynamodb';
      } else if (
        l.includes('snowflake') ||
        l.includes('redshift') ||
        l.includes('warehouse') ||
        l.includes('analytics') ||
        l.includes('clickhouse')
      ) {
        resIcon = 'mxgraph.aws4.redshift';
      } else if (l.includes('aurora')) {
        resIcon = 'mxgraph.aws4.aurora';
      } else if (
        l.includes('rds') ||
        l.includes('postgres') ||
        l.includes('mysql') ||
        l.includes('sql') ||
        l.includes('database')
      ) {
        resIcon = 'mxgraph.aws4.rds';
      } else if (l.includes('redis') || l.includes('cache') || l.includes('memcached')) {
        resIcon = 'mxgraph.aws4.elasticache';
      } else if (l.includes('s3') || l.includes('bucket') || l.includes('storage') || l.includes('blob')) {
        resIcon = 'mxgraph.aws4.s3';
      } else if (
        l.includes('evergent') ||
        l.includes('stripe') ||
        l.includes('saas') ||
        l.includes('partner') ||
        l.includes('salesforce') ||
        l.includes('external') ||
        l.includes('third party')
      ) {
        resIcon = 'mxgraph.aws4.appflow';
      } else if (
        l.includes('client') ||
        l.includes('user') ||
        l.includes('browser') ||
        l.includes('mobile') ||
        l.includes('web') ||
        l.includes('ios') ||
        l.includes('android') ||
        l.includes('fe -') ||
        l.includes('frontend')
      ) {
        resIcon = 'mxgraph.aws4.workspaces_thin_client';
      } else if (l.includes('gateway') || l.includes('api gateway') || l.includes('kong')) {
        resIcon = 'mxgraph.aws4.api_gateway';
      } else if (l.includes('alb') || l.includes('balancer') || l.includes('load balancer')) {
        resIcon = 'mxgraph.aws4.elastic_load_balancing';
      } else if (l.includes('dns') || l.includes('route53') || l.includes('route 53')) {
        resIcon = 'mxgraph.aws4.route_53';
      } else if (l.includes('waf') || l.includes('firewall') || l.includes('shield')) {
        resIcon = 'mxgraph.aws4.waf';
      } else if (l.includes('cloudfront') || l.includes('cdn')) {
        resIcon = 'mxgraph.aws4.cloudfront';
      } else if (l.includes('tool') || l.includes('service') || l.includes('subscription')) {
        resIcon = 'mxgraph.aws4.ecs';
      }

      const upgradedStyle = `${baseAwsStyle}resIcon=${resIcon};`;
      return `${prefix}${upgradedStyle}${suffix}`;
    }
  );
}

/**
 * Validates whether an XML string parses without XML parser errors in browser DOM.
 */
export function isXmlWellFormed(xml: string): boolean {
  if (typeof DOMParser === 'undefined') return true;
  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(xml, 'text/xml');
    const parserError = doc.querySelector('parsererror');
    return !parserError;
  } catch {
    return false;
  }
}
