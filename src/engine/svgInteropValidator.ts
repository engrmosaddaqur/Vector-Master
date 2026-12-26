export interface SvgValidationReport {
  safeSvg: string;
  valid: boolean;
  warnings: string[];
  strippedTags: string[];
  strippedAttributes: string[];
  hasUnicodeIndicText: boolean;
  hasCmykColors: boolean;
}

const DANGEROUS_TAGS = ['script', 'foreignObject', 'iframe', 'object', 'embed', 'applet'];

/**
 * Strictly sanitizes and audits untrusted imported SVG markup before parsing.
 * Removes scripts, inline event handlers, javascript: URLs, foreignObject nodes,
 * and flags external resource links, entity declarations, Bangla/Indic text, and CMYK syntax.
 */
export function validateAndSanitizeSvgImport(rawSvg: string): SvgValidationReport {
  const warnings: string[] = [];
  const strippedTags: string[] = [];
  const strippedAttributes: string[] = [];

  if (!rawSvg || typeof rawSvg !== 'string') {
    return {
      safeSvg: '',
      valid: false,
      warnings: ['Empty or non-string SVG input.'],
      strippedTags,
      strippedAttributes,
      hasUnicodeIndicText: false,
      hasCmykColors: false,
    };
  }

  // Guard against XXE / billion-laughs entity expansion bombs
  let safe = rawSvg;
  if (/<!DOCTYPE[\s\S]*?<!ENTITY/i.test(safe)) {
    warnings.push('Stripped DTD entity declarations from imported SVG.');
    safe = safe.replace(/<!DOCTYPE[\s\S]*?]>/gi, '');
  }

  // Strip dangerous embedded executable/HTML tags
  for (const tag of DANGEROUS_TAGS) {
    const pairRe = new RegExp(`<${tag}\\b[^>]*>[\\s\\S]*?<\\/${tag}>`, 'gi');
    const selfRe = new RegExp(`<${tag}\\b[^>]*/?>`, 'gi');
    if (pairRe.test(safe) || selfRe.test(safe)) {
      strippedTags.push(tag);
      safe = safe.replace(pairRe, '').replace(selfRe, '');
    }
  }

  // Strip inline on* event handler attributes
  const eventHandlerRe = /\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi;
  const eventMatches = safe.match(eventHandlerRe);
  if (eventMatches && eventMatches.length > 0) {
    strippedAttributes.push(...eventMatches.map((m) => m.trim().split('=')[0]));
    safe = safe.replace(eventHandlerRe, '');
  }

  // Strip javascript:/vbscript:/data:text/html URLs inside href/xlink:href/src
  const badUrlRe = /\s+(?:xlink:)?(?:href|src)\s*=\s*["']\s*(?:javascript:|vbscript:|data:\s*text\/html)[^"']*["']/gi;
  const badUrlMatches = safe.match(badUrlRe);
  if (badUrlMatches && badUrlMatches.length > 0) {
    strippedAttributes.push('unsafe-url');
    safe = safe.replace(badUrlRe, '');
  }

  // Detect external network image references
  if (/\s+(?:xlink:)?href\s*=\s*["']https?:\/\//i.test(safe)) {
    warnings.push('SVG references external HTTP(S) resources that may fail offline.');
  }

  // Detect Bangla / Indic Unicode text runs (U+0900..U+0DFF)
  const hasUnicodeIndicText = /[\u0900-\u0DFF]/.test(safe);
  // Detect CMYK / ICC print color tokens
  const hasCmykColors = /\b(?:device-cmyk|icc-color)\s*\(/i.test(safe);

  const hasSvgRoot = /<svg\b[^>]*>/i.test(safe);
  if (!hasSvgRoot) {
    warnings.push('Missing <svg> root element.');
  }

  return {
    safeSvg: safe,
    valid: hasSvgRoot,
    warnings,
    strippedTags,
    strippedAttributes,
    hasUnicodeIndicText,
    hasCmykColors,
  };
}
