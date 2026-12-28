import { cmykToHex, hexToCmyk, hexToRgb } from './colorEngine';
import { VectorDocument, VectorObject } from './types';

export type SoftProofProfile = 'swop-v2' | 'fogra39' | 'newsprint' | 'uncoated';

export interface GamutIssue {
  objectId: string;
  objectName: string;
  channel: 'fill' | 'stroke';
  originalHex: string;
  safeCmykHex: string;
  delta: number; // Euclidean RGB drift 0..441 after CMYK round-trip
  deltaE: number; // Perceptual CIELAB ΔE distance after CMYK round-trip
  tacPercent: number; // Total Area Coverage (C+M+Y+K) 0..400
  outOfGamut: boolean;
  exceedsInkLimit: boolean;
}

export interface SoftProofReport {
  profile: SoftProofProfile;
  inkLimit: number;
  issues: GamutIssue[];
  outOfGamutCount: number;
  inkLimitWarningCount: number;
}

export function hexToLab(hex: string): { l: number; a: number; b: number } {
  const { r, g, b } = hexToRgb(hex);
  const toLinear = (c: number) => {
    const v = c / 255;
    return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  };
  const rl = toLinear(r);
  const gl = toLinear(g);
  const bl = toLinear(b);
  // sRGB D65 -> XYZ
  const x = (rl * 0.4124 + gl * 0.3576 + bl * 0.1805) / 0.95047;
  const y = (rl * 0.2126 + gl * 0.7152 + bl * 0.0722) / 1.0;
  const z = (rl * 0.0193 + gl * 0.1192 + bl * 0.9505) / 1.08883;
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const fx = f(x);
  const fy = f(y);
  const fz = f(z);
  return {
    l: 116 * fy - 16,
    a: 500 * (fx - fy),
    b: 200 * (fy - fz),
  };
}

export function computeColorDeltaE(hexA: string, hexB: string): number {
  const a = hexToLab(hexA);
  const b = hexToLab(hexB);
  const dL = a.l - b.l;
  const da = a.a - b.a;
  const db = a.b - b.b;
  return Number(Math.sqrt(dL * dL + da * da + db * db).toFixed(2));
}

export const SOFT_PROOF_PROFILES: Record<
  SoftProofProfile,
  { label: string; description: string; inkLimit: number; cssFilter: string; gamutThreshold: number; deltaEThreshold: number }
> = {
  'swop-v2': {
    label: 'U.S. Web Coated (SWOP) v2',
    description: 'Standard North American commercial web offset press.',
    inkLimit: 300,
    cssFilter: 'saturate(0.84) contrast(0.95) brightness(0.98)',
    gamutThreshold: 26,
    deltaEThreshold: 10,
  },
  fogra39: {
    label: 'Coated FOGRA39 (ISO 12647-2)',
    description: 'European & Asian standard coated sheet-fed offset.',
    inkLimit: 320,
    cssFilter: 'saturate(0.88) contrast(0.96) brightness(0.985)',
    gamutThreshold: 28,
    deltaEThreshold: 11,
  },
  uncoated: {
    label: 'Uncoated Paper Stock',
    description: 'Porous matte/uncoated paper with softer blacks and muted primaries.',
    inkLimit: 260,
    cssFilter: 'saturate(0.76) contrast(0.88) sepia(0.06) brightness(0.97)',
    gamutThreshold: 22,
    deltaEThreshold: 8.5,
  },
  newsprint: {
    label: 'Newsprint (SNAP 2007)',
    description: 'Warm low-contrast newsprint with strict 240% ink limit.',
    inkLimit: 240,
    cssFilter: 'saturate(0.68) contrast(0.82) sepia(0.12) brightness(0.94)',
    gamutThreshold: 20,
    deltaEThreshold: 7.5,
  },
};

export function clampHexToSafeCmyk(hex: string, inkLimit = 300): {
  safeHex: string;
  tacPercent: number;
  originalTacPercent: number;
  delta: number;
  deltaE: number;
} {
  const rgb = hexToRgb(hex);
  const cmyk = hexToCmyk(hex);
  const originalTac = Math.round(cmyk.c + cmyk.m + cmyk.y + cmyk.k);
  let { c, m, y, k } = cmyk;

  if (originalTac > inkLimit && originalTac > 0) {
    // GCR-aware scale down of CMY while preserving K readability
    const nonK = c + m + y;
    const allowedNonK = Math.max(0, inkLimit - k);
    if (nonK > 0) {
      const ratio = Math.min(1, allowedNonK / nonK);
      c *= ratio;
      m *= ratio;
      y *= ratio;
    } else {
      k = Math.min(k, inkLimit);
    }
  }

  // Realistic gamut compression for out-of-gamut neon RGB greens/blues/magentas
  if (isNeonOutOfGamut(hex)) {
    // Press inks cannot hit pure 0/255/102 style RGB chroma; blend 20% toward neutral gray & cap pure saturation
    const avg = (c + m + y) / 3;
    const compress = (v: number) => Math.max(0, Math.min(92, v * 0.8 + avg * 0.16));
    c = compress(c);
    m = compress(m);
    y = compress(y);
    k = Math.min(k + 6, Math.max(0, inkLimit - (c + m + y)));
  }

  const safeHex = cmykToHex({ c, m, y, k });
  const roundRgb = hexToRgb(safeHex);
  const dr = rgb.r - roundRgb.r;
  const dg = rgb.g - roundRgb.g;
  const db = rgb.b - roundRgb.b;
  const delta = Math.round(Math.sqrt(dr * dr + dg * dg + db * db));
  const deltaE = computeColorDeltaE(hex, safeHex);
  const tacPercent = Math.round(c + m + y + k);

  return { safeHex, tacPercent, originalTacPercent: originalTac, delta, deltaE };
}

function isNeonOutOfGamut(hex: string): boolean {
  const { r, g, b } = hexToRgb(hex);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const chroma = max - min;
  // Bright pure RGB primaries (especially electric blue, neon green, hot magenta) cannot reproduce cleanly in CMYK
  if (chroma > 180 && g > 200 && b > 170) return true;
  if (chroma > 185 && g > 210 && r < 110) return true;
  if (chroma > 185 && r > 220 && b > 190 && g < 110) return true;
  if (chroma > 185 && b > 220 && r < 100 && g < 140) return true;
  return false;
}

export function analyzeDocumentSoftProof(
  doc: VectorDocument,
  profile: SoftProofProfile = 'swop-v2'
): SoftProofReport {
  const spec = SOFT_PROOF_PROFILES[profile];
  const issues: GamutIssue[] = [];

  const checkColor = (obj: VectorObject, channel: 'fill' | 'stroke', hex: string) => {
    if (!hex || !/^#?[0-9a-f]{6}$/i.test(hex)) return;
    const clamped = clampHexToSafeCmyk(hex, spec.inkLimit);
    const outOfGamut =
      clamped.deltaE >= spec.deltaEThreshold ||
      clamped.delta >= spec.gamutThreshold ||
      isNeonOutOfGamut(hex);
    const exceedsInkLimit = clamped.originalTacPercent > spec.inkLimit;
    if (outOfGamut || exceedsInkLimit) {
      issues.push({
        objectId: obj.id,
        objectName: obj.name || obj.type,
        channel,
        originalHex: hex.startsWith('#') ? hex.toUpperCase() : `#${hex.toUpperCase()}`,
        safeCmykHex: clamped.safeHex.toUpperCase(),
        delta: clamped.delta,
        deltaE: clamped.deltaE,
        tacPercent: clamped.originalTacPercent,
        outOfGamut,
        exceedsInkLimit,
      });
    }
  };

  for (const obj of Object.values(doc.objects)) {
    if (!obj.visible || obj.type === 'group' || obj.type === 'image') continue;
    if (obj.fill?.type === 'solid' && obj.fill.color) {
      checkColor(obj, 'fill', obj.fill.color);
    }
    if (obj.stroke?.type === 'solid' && obj.stroke.color && (obj.stroke.width ?? 0) > 0) {
      checkColor(obj, 'stroke', obj.stroke.color);
    }
  }

  return {
    profile,
    inkLimit: spec.inkLimit,
    issues,
    outOfGamutCount: issues.filter((i) => i.outOfGamut).length,
    inkLimitWarningCount: issues.filter((i) => i.exceedsInkLimit).length,
  };
}
