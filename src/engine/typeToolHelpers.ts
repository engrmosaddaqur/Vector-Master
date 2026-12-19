import { VectorObject } from './types';
import { wrapTextLines } from './fontOutlineEngine';
import { formatTextWithListStyle } from './editorialTextEngine';

export type TextCaseMode = 'upper' | 'lower' | 'title' | 'sentence';

export interface StickyTypeStyle {
  fontFamily: string;
  fontSize: number;
  fontWeight: number;
  fontStyle: 'normal' | 'italic';
  textAlign: 'left' | 'center' | 'right' | 'justify';
  lineHeight: number;
  letterSpacing: number;
  color: string;
}

const DEFAULT_STICKY_STYLE: StickyTypeStyle = {
  fontFamily: 'Plus Jakarta Sans',
  fontSize: 32,
  fontWeight: 600,
  fontStyle: 'normal',
  textAlign: 'left',
  lineHeight: 1.3,
  letterSpacing: 0,
  color: '#0F172A',
};

const STICKY_STORAGE_KEY = 'vm_last_type_style_v1';
let memoryStickyStyle: StickyTypeStyle = { ...DEFAULT_STICKY_STYLE };

export function getStickyTypeStyle(): StickyTypeStyle {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(STICKY_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<StickyTypeStyle>;
        memoryStickyStyle = {
          ...DEFAULT_STICKY_STYLE,
          ...parsed,
          fontSize: Math.max(6, Math.min(400, Number(parsed.fontSize) || DEFAULT_STICKY_STYLE.fontSize)),
          fontWeight: Math.max(100, Math.min(900, Number(parsed.fontWeight) || DEFAULT_STICKY_STYLE.fontWeight)),
          lineHeight: Math.max(0.7, Math.min(4, Number(parsed.lineHeight) || DEFAULT_STICKY_STYLE.lineHeight)),
          letterSpacing: Math.max(-10, Math.min(60, Number(parsed.letterSpacing ?? 0))),
        };
      }
    }
  } catch {
    // Ignore storage errors in restricted environments
  }
  return { ...memoryStickyStyle };
}

export function rememberStickyTypeStyle(obj: VectorObject): void {
  if (obj.type !== 'text') return;
  const next: StickyTypeStyle = {
    fontFamily: obj.fontFamily || memoryStickyStyle.fontFamily,
    fontSize: Math.max(6, Math.min(400, obj.fontSize ?? memoryStickyStyle.fontSize)),
    fontWeight: Math.max(100, Math.min(900, Number(obj.fontWeight ?? memoryStickyStyle.fontWeight) || 400)),
    fontStyle: obj.fontStyle === 'italic' ? 'italic' : 'normal',
    textAlign: obj.textAlign ?? memoryStickyStyle.textAlign,
    lineHeight: Math.max(0.7, Math.min(4, obj.lineHeight ?? memoryStickyStyle.lineHeight)),
    letterSpacing: Math.max(-10, Math.min(60, obj.letterSpacing ?? memoryStickyStyle.letterSpacing)),
    color:
      obj.fill.type === 'solid' && obj.fill.color
        ? obj.fill.color
        : memoryStickyStyle.color,
  };
  memoryStickyStyle = next;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(STICKY_STORAGE_KEY, JSON.stringify(next));
    }
  } catch {
    // Ignore storage errors
  }
}

export function cycleTextCase(text: string): string {
  if (!text) return text;
  if (text === text.toUpperCase() && text !== text.toLowerCase()) {
    return text.toLowerCase();
  }
  if (text === text.toLowerCase() && text !== text.toUpperCase()) {
    return text.replace(/\b\w/g, (m) => m.toUpperCase());
  }
  return text.toUpperCase();
}

export function applyTextCase(text: string, mode: TextCaseMode): string {
  if (!text) return text;
  switch (mode) {
    case 'upper':
      return text.toUpperCase();
    case 'lower':
      return text.toLowerCase();
    case 'title':
      return text.toLowerCase().replace(/\b\w/g, (m) => m.toUpperCase());
    case 'sentence':
      return text.toLowerCase().replace(/(^\s*\w|[.!?]\s+\w)/g, (m) => m.toUpperCase());
  }
}

export function getSampleText(kind: 'lorem' | 'bangla' | 'headline'): string {
  if (kind === 'bangla') {
    return 'আপনার ডিজাইনকে আরও আকর্ষণীয় করতে এখানে বাংলা টেক্সট লিখুন। আধুনিক টাইপোগ্রাফি ও লেআউট এখন আরও সহজ।';
  }
  if (kind === 'headline') {
    return 'Bold Modern Typography';
  }
  return 'Lorem ipsum dolor sit amet, consectetur adipiscing elit. Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua.';
}

export function measureTextFrameOverflow(obj: VectorObject): {
  isOverset: boolean;
  requiredHeight: number;
  lineCount: number;
} {
  if (obj.type !== 'text' || obj.textOnPathData) {
    return { isOverset: false, requiredHeight: obj.height, lineCount: 1 };
  }
  const fs = obj.fontSize ?? 24;
  const lh = fs * (obj.lineHeight ?? 1.3);
  const inset = obj.textBoxMode === 'area' ? (obj.textInset ?? 0) : 0;
  const cols = Math.max(1, Math.min(4, obj.textColumns ?? 1));
  const gap = cols > 1 ? (obj.textColumnGap ?? 24) : 0;
  const totalInnerW = Math.max(24, obj.width - inset * 2);
  const colW = Math.max(24, (totalInnerW - gap * (cols - 1)) / cols);
  const formatted = formatTextWithListStyle(obj.text ?? '', obj.listStyle);
  const wrapped =
    obj.textBoxMode === 'area'
      ? wrapTextLines(formatted, colW, fs, obj.letterSpacing ?? 0)
      : formatted.split('\n');
  const linesPerCol = Math.max(1, Math.ceil(wrapped.length / cols));
  const requiredHeight = Math.ceil(linesPerCol * lh + inset * 2 + 6);
  const isOverset = obj.textBoxMode === 'area' && requiredHeight > obj.height + 4;
  return {
    isOverset,
    requiredHeight,
    lineCount: wrapped.length,
  };
}

export function computeAutoFitTextBoxHeight(obj: VectorObject): number {
  const { requiredHeight } = measureTextFrameOverflow(obj);
  const fs = obj.fontSize ?? 24;
  return Math.max(Math.ceil(fs * (obj.lineHeight ?? 1.3) + 8), requiredHeight);
}

export function convertTextObjectMode(
  obj: VectorObject,
  targetMode: 'point' | 'area'
): Partial<VectorObject> {
  if (obj.type !== 'text' || obj.textOnPathData) return {};
  const fs = obj.fontSize ?? 24;
  const lineH = fs * (obj.lineHeight ?? 1.3);
  const raw = obj.text ?? '';
  const lines = raw.split('\n');
  const maxChars = Math.max(4, ...lines.map((l) => l.length));
  if (targetMode === 'area') {
    const estW = Math.max(160, Math.round(obj.width > 60 ? obj.width : maxChars * fs * 0.62 + 16));
    const estH = Math.max(
      Math.ceil(lineH * 1.6),
      Math.round(Math.max(obj.height, lines.length * lineH + 12))
    );
    return {
      textBoxMode: 'area',
      width: estW,
      height: estH,
    };
  }
  const estPointW = Math.max(80, Math.round(maxChars * fs * 0.62 + 16));
  return {
    textBoxMode: 'point',
    width: Math.max(estPointW, Math.round(obj.width)),
    height: Math.max(Math.ceil(lineH + 6), Math.round(lines.length * lineH + 6)),
    textColumns: 1,
    textInset: 0,
  };
}

export const FONT_WEIGHT_OPTIONS: Array<{ label: string; value: number }> = [
  { label: 'Light', value: 300 },
  { label: 'Regular', value: 400 },
  { label: 'Medium', value: 500 },
  { label: 'SemiBold', value: 600 },
  { label: 'Bold', value: 700 },
  { label: 'ExtraBold', value: 800 },
  { label: 'Black', value: 900 },
];
