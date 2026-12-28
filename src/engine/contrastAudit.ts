export interface ThemeColorTokens {
  bgApp: string;
  bgPanel: string;
  bgElevated: string;
  border: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  accent: string;
}

export interface ContrastPairAudit {
  pair: string;
  fg: string;
  bg: string;
  ratio: number;
  kind: 'text' | 'ui';
  passesAA: boolean;
  passesAAA: boolean;
}

export interface ThemeContrastAuditReport {
  theme: string;
  pairs: ContrastPairAudit[];
  allPassAA: boolean;
  allPassAAA: boolean;
}

export const THEME_TOKEN_SETS: Record<'light' | 'dark' | 'high-contrast', ThemeColorTokens> = {
  light: {
    bgApp: '#f3f4f6',
    bgPanel: '#ffffff',
    bgElevated: '#f9fafb',
    border: '#87909c',
    textPrimary: '#111827',
    textSecondary: '#4b5563',
    textMuted: '#59616d',
    accent: '#0284c7',
  },
  dark: {
    bgApp: '#0a1728',
    bgPanel: '#071120',
    bgElevated: '#0e2036',
    border: '#38689f',
    textPrimary: '#e6edf6',
    textSecondary: '#a2b6cf',
    textMuted: '#879dba',
    accent: '#38bdf8',
  },
  'high-contrast': {
    bgApp: '#000000',
    bgPanel: '#0a0a0a',
    bgElevated: '#171717',
    border: '#ffffff',
    textPrimary: '#ffffff',
    textSecondary: '#f5f5f5',
    textMuted: '#d4d4d4',
    accent: '#38bdf8',
  },
};

function parseHexColor(hex: string): [number, number, number] {
  const clean = hex.trim().replace(/^#/, '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.slice(0, 6);
  const num = Number.parseInt(full, 16);
  if (!Number.isFinite(num)) return [0, 0, 0];
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function channelLuminance(channel: number): number {
  const s = channel / 255;
  return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}

/**
 * Computes WCAG 2.1 contrast ratio between two hex colors (1.0 to 21.0).
 */
export function hexContrastRatio(fgHex: string, bgHex: string): number {
  const [fr, fg, fb] = parseHexColor(fgHex);
  const [br, bg, bb] = parseHexColor(bgHex);
  const l1 = 0.2126 * channelLuminance(fr) + 0.7152 * channelLuminance(fg) + 0.0722 * channelLuminance(fb);
  const l2 = 0.2126 * channelLuminance(br) + 0.7152 * channelLuminance(bg) + 0.0722 * channelLuminance(bb);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return Math.round(((lighter + 0.05) / (darker + 0.05)) * 100) / 100;
}

/**
 * Audits a theme token set against WCAG 2.1 AA (4.5:1 text, 3.0:1 UI) and AAA (7.0:1 text, 4.5:1 UI).
 */
export function auditThemeContrast(
  tokens: ThemeColorTokens,
  themeName = 'custom'
): ThemeContrastAuditReport {
  const checks: Array<{ pair: string; fg: string; bg: string; kind: 'text' | 'ui' }> = [
    { pair: 'textPrimary on bgApp', fg: tokens.textPrimary, bg: tokens.bgApp, kind: 'text' },
    { pair: 'textPrimary on bgPanel', fg: tokens.textPrimary, bg: tokens.bgPanel, kind: 'text' },
    { pair: 'textPrimary on bgElevated', fg: tokens.textPrimary, bg: tokens.bgElevated, kind: 'text' },
    { pair: 'textSecondary on bgApp', fg: tokens.textSecondary, bg: tokens.bgApp, kind: 'text' },
    { pair: 'textSecondary on bgPanel', fg: tokens.textSecondary, bg: tokens.bgPanel, kind: 'text' },
    { pair: 'textMuted on bgApp', fg: tokens.textMuted, bg: tokens.bgApp, kind: 'text' },
    { pair: 'textMuted on bgPanel', fg: tokens.textMuted, bg: tokens.bgPanel, kind: 'text' },
    { pair: 'accent on bgPanel', fg: tokens.accent, bg: tokens.bgPanel, kind: 'ui' },
    { pair: 'accent on bgApp', fg: tokens.accent, bg: tokens.bgApp, kind: 'ui' },
    { pair: 'border on bgPanel', fg: tokens.border, bg: tokens.bgPanel, kind: 'ui' },
  ];

  const pairs: ContrastPairAudit[] = checks.map((c) => {
    const ratio = hexContrastRatio(c.fg, c.bg);
    const aaMin = c.kind === 'text' ? 4.5 : 3.0;
    const aaaMin = c.kind === 'text' ? 7.0 : 4.5;
    return {
      pair: c.pair,
      fg: c.fg,
      bg: c.bg,
      ratio,
      kind: c.kind,
      passesAA: ratio >= aaMin,
      passesAAA: ratio >= aaaMin,
    };
  });

  return {
    theme: themeName,
    pairs,
    allPassAA: pairs.every((p) => p.passesAA),
    allPassAAA: pairs.every((p) => p.passesAAA),
  };
}
