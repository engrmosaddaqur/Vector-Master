export interface RGBColor {
  r: number; // 0..255
  g: number; // 0..255
  b: number; // 0..255
}

export interface HSLColor {
  h: number; // 0..360
  s: number; // 0..100
  l: number; // 0..100
}

export interface CMYKColor {
  c: number; // 0..100
  m: number; // 0..100
  y: number; // 0..100
  k: number; // 0..100
}

export function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function normalizeHex(hex: string): string {
  const cleaned = hex.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{3}$/.test(cleaned)) {
    return (
      '#' +
      cleaned
        .split('')
        .map((c) => c + c)
        .join('')
        .toUpperCase()
    );
  }
  if (/^[0-9a-fA-F]{6}$/.test(cleaned)) {
    return '#' + cleaned.toUpperCase();
  }
  return '#38BDF8';
}

export function hexToRgb(hex: string): RGBColor {
  const norm = normalizeHex(hex).slice(1);
  return {
    r: parseInt(norm.slice(0, 2), 16),
    g: parseInt(norm.slice(2, 4), 16),
    b: parseInt(norm.slice(4, 6), 16),
  };
}

export function rgbToHex({ r, g, b }: RGBColor): string {
  const toHex = (n: number) => clamp(Math.round(n), 0, 255).toString(16).padStart(2, '0').toUpperCase();
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

export function rgbToHsl({ r, g, b }: RGBColor): HSLColor {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;

  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case rn:
        h = (gn - bn) / d + (gn < bn ? 6 : 0);
        break;
      case gn:
        h = (bn - rn) / d + 2;
        break;
      case bn:
        h = (rn - gn) / d + 4;
        break;
    }
    h /= 6;
  }

  return {
    h: Math.round(h * 360),
    s: Math.round(s * 100),
    l: Math.round(l * 100),
  };
}

export function hslToRgb({ h, s, l }: HSLColor): RGBColor {
  const hn = ((h % 360) + 360) % 360 / 360;
  const sn = clamp(s, 0, 100) / 100;
  const ln = clamp(l, 0, 100) / 100;

  if (sn === 0) {
    const v = Math.round(ln * 255);
    return { r: v, g: v, b: v };
  }

  const hue2rgb = (p: number, q: number, t: number) => {
    let tt = t;
    if (tt < 0) tt += 1;
    if (tt > 1) tt -= 1;
    if (tt < 1 / 6) return p + (q - p) * 6 * tt;
    if (tt < 1 / 2) return q;
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
    return p;
  };

  const q = ln < 0.5 ? ln * (1 + sn) : ln + sn - ln * sn;
  const p = 2 * ln - q;
  return {
    r: Math.round(hue2rgb(p, q, hn + 1 / 3) * 255),
    g: Math.round(hue2rgb(p, q, hn) * 255),
    b: Math.round(hue2rgb(p, q, hn - 1 / 3) * 255),
  };
}

export function rgbToCmyk({ r, g, b }: RGBColor): CMYKColor {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const k = 1 - Math.max(rn, gn, bn);
  if (k >= 0.9999) {
    return { c: 0, m: 0, y: 0, k: 100 };
  }
  const c = (1 - rn - k) / (1 - k);
  const m = (1 - gn - k) / (1 - k);
  const y = (1 - bn - k) / (1 - k);
  return {
    c: Math.round(c * 100),
    m: Math.round(m * 100),
    y: Math.round(y * 100),
    k: Math.round(k * 100),
  };
}

export function cmykToRgb({ c, m, y, k }: CMYKColor): RGBColor {
  const cn = clamp(c, 0, 100) / 100;
  const mn = clamp(m, 0, 100) / 100;
  const yn = clamp(y, 0, 100) / 100;
  const kn = clamp(k, 0, 100) / 100;
  return {
    r: Math.round(255 * (1 - cn) * (1 - kn)),
    g: Math.round(255 * (1 - mn) * (1 - kn)),
    b: Math.round(255 * (1 - yn) * (1 - kn)),
  };
}

export function hexToHsl(hex: string): HSLColor {
  return rgbToHsl(hexToRgb(hex));
}

export function hslToHex(hsl: HSLColor): string {
  return rgbToHex(hslToRgb(hsl));
}

export function hexToCmyk(hex: string): CMYKColor {
  return rgbToCmyk(hexToRgb(hex));
}

export function cmykToHex(cmyk: CMYKColor): string {
  return rgbToHex(cmykToRgb(cmyk));
}

export function parseCssColorToHex(input: string | null | undefined): string {
  if (!input || input === 'none' || input === 'transparent') return '#000000';
  const trimmed = input.trim();
  if (trimmed.startsWith('#')) return normalizeHex(trimmed);
  const rgbMatch = trimmed.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
  if (rgbMatch) {
    return rgbToHex({
      r: Number(rgbMatch[1]),
      g: Number(rgbMatch[2]),
      b: Number(rgbMatch[3]),
    });
  }
  const named: Record<string, string> = {
    black: '#000000',
    white: '#FFFFFF',
    red: '#EF4444',
    green: '#22C55E',
    blue: '#3B82F6',
    yellow: '#EAB308',
    orange: '#F97316',
    purple: '#A855F7',
    cyan: '#06B6D4',
    gray: '#6B7280',
    grey: '#6B7280',
  };
  return named[trimmed.toLowerCase()] ?? '#38BDF8';
}

export type ColorHarmonyScheme =
  | 'complementary'
  | 'analogous'
  | 'triadic'
  | 'split-complementary'
  | 'tetradic'
  | 'monochromatic';

export function mixHexColors(hexA: string, hexB: string, ratio = 0.5): string {
  const t = clamp(ratio, 0, 1);
  const a = hexToRgb(hexA);
  const b = hexToRgb(hexB);
  return rgbToHex({
    r: a.r + (b.r - a.r) * t,
    g: a.g + (b.g - a.g) * t,
    b: a.b + (b.b - a.b) * t,
  });
}

export function generateTintShadeRamp(baseHex: string, steps = 5): string[] {
  const count = Math.max(3, Math.min(9, Math.round(steps)));
  const norm = normalizeHex(baseHex);
  const mid = Math.floor(count / 2);
  const out: string[] = [];
  for (let i = 0; i < count; i++) {
    if (i < mid) {
      const t = ((mid - i) / (mid + 0.35)) * 0.85;
      out.push(mixHexColors(norm, '#FFFFFF', t));
    } else if (i === mid) {
      out.push(norm);
    } else {
      const t = ((i - mid) / (count - 1 - mid + 0.35)) * 0.82;
      out.push(mixHexColors(norm, '#000000', t));
    }
  }
  return out;
}

export function generateColorHarmony(baseHex: string, scheme: ColorHarmonyScheme): string[] {
  const hsl = hexToHsl(baseHex);
  const rot = (deltaHue: number, nextS = hsl.s, nextL = hsl.l) =>
    hslToHex({
      h: (((hsl.h + deltaHue) % 360) + 360) % 360,
      s: clamp(nextS, 8, 100),
      l: clamp(nextL, 12, 90),
    });

  switch (scheme) {
    case 'complementary':
      return [
        normalizeHex(baseHex),
        rot(180),
        mixHexColors(baseHex, '#FFFFFF', 0.4),
        mixHexColors(rot(180), '#FFFFFF', 0.35),
      ];
    case 'analogous':
      return [rot(-36), rot(-18), normalizeHex(baseHex), rot(18), rot(36)];
    case 'triadic':
      return [normalizeHex(baseHex), rot(120), rot(240), mixHexColors(baseHex, rot(120), 0.5)];
    case 'split-complementary':
      return [normalizeHex(baseHex), rot(150), rot(210), mixHexColors(baseHex, '#0F172A', 0.45)];
    case 'tetradic':
      return [normalizeHex(baseHex), rot(90), rot(180), rot(270)];
    case 'monochromatic':
    default:
      return generateTintShadeRamp(baseHex, 5);
  }
}

export function getRelativeLuminance(hex: string): number {
  const { r, g, b } = hexToRgb(hex);
  const lin = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

export function getContrastRatio(hexA: string, hexB: string): number {
  const l1 = getRelativeLuminance(hexA);
  const l2 = getRelativeLuminance(hexB);
  const bright = Math.max(l1, l2);
  const dark = Math.min(l1, l2);
  return Math.round(((bright + 0.05) / (dark + 0.05)) * 100) / 100;
}

export interface WcagContrastReport {
  ratio: number;
  aaNormal: boolean;
  aaaNormal: boolean;
  aaLarge: boolean;
  aaaLarge: boolean;
  grade: 'AAA' | 'AA' | 'AA Large' | 'Fail';
}

export function evaluateWcagContrast(fgHex: string, bgHex: string): WcagContrastReport {
  const ratio = getContrastRatio(fgHex, bgHex);
  const aaaNormal = ratio >= 7;
  const aaNormal = ratio >= 4.5;
  const aaLarge = ratio >= 3;
  const aaaLarge = ratio >= 4.5;
  const grade: WcagContrastReport['grade'] = aaaNormal ? 'AAA' : aaNormal ? 'AA' : aaLarge ? 'AA Large' : 'Fail';
  return { ratio, aaNormal, aaaNormal, aaLarge, aaaLarge, grade };
}

export function getPrintInkCoverage(hex: string): {
  totalInkPct: number;
  cmyk: CMYKColor;
  exceedsTacLimit: boolean;
} {
  const cmyk = hexToCmyk(hex);
  const totalInkPct = cmyk.c + cmyk.m + cmyk.y + cmyk.k;
  return {
    totalInkPct,
    cmyk,
    exceedsTacLimit: totalInkPct > 300,
  };
}

export interface IccProfileSpec {
  id: 'srgb' | 'swop-v2' | 'fogra39' | 'japan-2001';
  name: string;
  tacLimit: number;
  dotGain: number;
  blackGeneration: number;
}

export const ICC_PROFILES: IccProfileSpec[] = [
  { id: 'srgb', name: 'sRGB IEC61966-2.1 (Screen/Web)', tacLimit: 320, dotGain: 1.0, blackGeneration: 1.0 },
  { id: 'swop-v2', name: 'U.S. Web Coated (SWOP) v2', tacLimit: 300, dotGain: 1.06, blackGeneration: 0.92 },
  { id: 'fogra39', name: 'ISO Coated v2 (FOGRA39)', tacLimit: 330, dotGain: 1.03, blackGeneration: 1.04 },
  { id: 'japan-2001', name: 'Japan Color 2001 Coated', tacLimit: 350, dotGain: 0.98, blackGeneration: 1.08 },
];

export function hexToCmykWithProfile(
  hex: string,
  profileId: IccProfileSpec['id'] = 'swop-v2'
): CMYKColor & { totalInk: number; exceedsProfileTac: boolean } {
  const spec = ICC_PROFILES.find((p) => p.id === profileId) ?? ICC_PROFILES[1];
  const base = hexToCmyk(hex);
  const c = clamp(Math.round(base.c * spec.dotGain), 0, 100);
  const m = clamp(Math.round(base.m * spec.dotGain), 0, 100);
  const y = clamp(Math.round(base.y * spec.dotGain), 0, 100);
  const k = clamp(Math.round(base.k * spec.blackGeneration), 0, 100);
  const totalInk = c + m + y + k;
  return {
    c,
    m,
    y,
    k,
    totalInk,
    exceedsProfileTac: totalInk > spec.tacLimit,
  };
}

export interface SeparationPlateSummary {
  plateName: string;
  color: string;
  maxCoveragePct: number;
  objectCount: number;
  isSpot?: boolean;
}

export function analyzeDocumentInkSeparations(
  colorsWithSpot: Array<{ hex: string; isSpot?: boolean; spotName?: string }>,
  profileId: IccProfileSpec['id'] = 'swop-v2'
): { plates: SeparationPlateSummary[]; maxTacPct: number; tacWarning: boolean } {
  let maxC = 0;
  let maxM = 0;
  let maxY = 0;
  let maxK = 0;
  let maxTac = 0;
  let cObjs = 0;
  let mObjs = 0;
  let yObjs = 0;
  let kObjs = 0;
  const spotMap = new Map<string, SeparationPlateSummary>();
  const spec = ICC_PROFILES.find((p) => p.id === profileId) ?? ICC_PROFILES[1];

  for (const item of colorsWithSpot) {
    if (item.isSpot && item.spotName) {
      const existing = spotMap.get(item.spotName);
      if (existing) existing.objectCount++;
      else {
        spotMap.set(item.spotName, {
          plateName: item.spotName,
          color: normalizeHex(item.hex),
          maxCoveragePct: 100,
          objectCount: 1,
          isSpot: true,
        });
      }
      continue;
    }
    const res = hexToCmykWithProfile(item.hex, profileId);
    if (res.c > 0) cObjs++;
    if (res.m > 0) mObjs++;
    if (res.y > 0) yObjs++;
    if (res.k > 0) kObjs++;
    maxC = Math.max(maxC, res.c);
    maxM = Math.max(maxM, res.m);
    maxY = Math.max(maxY, res.y);
    maxK = Math.max(maxK, res.k);
    maxTac = Math.max(maxTac, res.totalInk);
  }

  const plates: SeparationPlateSummary[] = [
    { plateName: 'Process Cyan (C)', color: '#00AEEF', maxCoveragePct: maxC, objectCount: cObjs },
    { plateName: 'Process Magenta (M)', color: '#EC008C', maxCoveragePct: maxM, objectCount: mObjs },
    { plateName: 'Process Yellow (Y)', color: '#FFF200', maxCoveragePct: maxY, objectCount: yObjs },
    { plateName: 'Process Black (K)', color: '#231F20', maxCoveragePct: maxK, objectCount: kObjs },
    ...Array.from(spotMap.values()),
  ];

  return {
    plates,
    maxTacPct: maxTac,
    tacWarning: maxTac > spec.tacLimit,
  };
}


