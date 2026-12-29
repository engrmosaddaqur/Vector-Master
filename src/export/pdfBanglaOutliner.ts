import { getRegisteredCustomFonts, loadFontBuffer } from '../engine/fontOutlineEngine';
import type { TextNode } from './pdfExporter';

const BENGALI_RANGE_RE = /[\u0980-\u09FF]/;
const BENGALI_CHAR_RE = /[\u0980-\u09FF]/;

/**
 * Returns true when text contains Bengali Unicode code points (U+0980..U+09FF).
 */
export function containsBengaliScript(text: string): boolean {
  return BENGALI_RANGE_RE.test(text);
}

/**
 * Returns true if the requested font family was uploaded/registered by the user.
 */
export function isCustomFontRegistered(fontFamily?: string): boolean {
  if (!fontFamily) return false;
  const target = fontFamily.trim().toLowerCase();
  if (!target) return false;
  return getRegisteredCustomFonts().some((f) => f.family.trim().toLowerCase() === target);
}

export interface ScriptRun {
  text: string;
  isBengali: boolean;
}

/**
 * Splits a line into contiguous Bengali and non-Bengali script runs so mixed
 * Bangla + English text shapes each script with a matching font face.
 */
export function splitMixedScriptRuns(line: string): ScriptRun[] {
  if (!line) return [];
  const runs: ScriptRun[] = [];
  let curText = '';
  let curIsBn: boolean | null = null;

  for (const ch of Array.from(line)) {
    const isWhitespace = ch === ' ' || ch === '\t';
    const chIsBn = BENGALI_CHAR_RE.test(ch);
    const nextIsBn: boolean = isWhitespace && curIsBn !== null ? curIsBn : chIsBn;
    if (curIsBn === null) {
      curIsBn = nextIsBn;
      curText = ch;
    } else if (nextIsBn === curIsBn) {
      curText += ch;
    } else {
      runs.push({ text: curText, isBengali: curIsBn });
      curIsBn = nextIsBn;
      curText = ch;
    }
  }
  if (curText && curIsBn !== null) {
    runs.push({ text: curText, isBengali: curIsBn });
  }
  return runs;
}

const disposeHbHandle = (handle: unknown): void => {
  const fn = (handle as { destroy?: () => void } | null)?.destroy;
  if (typeof fn === 'function') fn.call(handle);
};

function resolveRunFontFamily(
  requestedFamily: string,
  runIsBengali: boolean
): string {
  // Always honor explicitly uploaded custom .ttf/.otf fonts first
  if (isCustomFontRegistered(requestedFamily)) {
    return requestedFamily;
  }
  if (runIsBengali) {
    return /bengali|siliguri/i.test(requestedFamily) ? requestedFamily : 'Noto Sans Bengali';
  }
  return /bengali|siliguri/i.test(requestedFamily) ? 'Noto Sans' : requestedFamily;
}

function transformGlyphPath(
  d: string,
  gx: number,
  gy: number,
  scale: number,
  negateY: boolean
): string {
  return d.replace(
    /([MLCQZmlcqz])([^MLCQZmlcqz]*)/g,
    (_match, cmd: string, argsStr: string) => {
      if (cmd === 'Z' || cmd === 'z') return 'Z';
      const nums = argsStr.trim().match(/-?\d*\.?\d+(?:e[-+]?\d+)?/gi);
      if (!nums) return '';
      const vals = nums.map(Number);
      const out: string[] = [];
      for (let i = 0; i < vals.length; i += 2) {
        const px = gx + vals[i] * scale;
        const py = negateY ? -(gy + (vals[i + 1] ?? 0) * scale) : gy - (vals[i + 1] ?? 0) * scale;
        out.push(`${px.toFixed(2)} ${py.toFixed(2)}`);
      }
      return `${cmd.toUpperCase()} ${out.join(' ')} `;
    }
  ).trim();
}

/**
 * Shapes a line of text (including mixed Bangla + English runs and custom uploaded fonts)
 * via HarfBuzz WASM into absolute PDF-space SVG path strings.
 */
export async function shapeTextNodeToPdfSvgPaths(
  node: TextNode,
  shift: { tx: number; ty: number },
  pageHeight: number
): Promise<string[]> {
  const content = node.text.content;
  if (!content.trim()) return [];

  const sty = String(node.text.fontStyle || 'normal').toLowerCase();
  const weight = sty.includes('bold') || sty.includes('700') || sty.includes('600') ? 700 : 400;
  const fontSize = Math.max(1, node.text.fontSize * Math.abs(node.transform.sy || 1));
  const lineStep = node.text.lineHeight ?? fontSize * 1.25;
  const tracking = (node.text.letterSpacing ?? 0) * Math.abs(node.transform.sx || 1);
  const lines = content.split(/\r?\n/);

  const baseOriginX = node.transform.tx + shift.tx;
  const baseOriginY = pageHeight - (node.transform.ty + shift.ty + node.text.fontSize);

  const hb = await import('harfbuzzjs');
  const loadedFaces = new Map<
    string,
    { blob: unknown; face: { upem: number }; font: { setScale: (x: number, y: number) => void; glyphToPath: (cp: number) => string }; upem: number }
  >();

  const getHbFont = async (family: string) => {
    const key = `${family.toLowerCase()}::${weight}::${sty}`;
    const cached = loadedFaces.get(key);
    if (cached) return cached;
    const { buffer } = await loadFontBuffer(family, weight, node.text.fontStyle);
    const blob = new hb.Blob(new Uint8Array(buffer));
    const face = new hb.Face(blob, 0);
    const upem = face.upem || 1000;
    const font = new hb.Font(face);
    font.setScale(upem, upem);
    const entry = { blob, face, font, upem };
    loadedFaces.set(key, entry);
    return entry;
  };

  const paths: string[] = [];

  try {
    for (let lineIdx = 0; lineIdx < lines.length; lineIdx += 1) {
      const line = lines[lineIdx];
      if (!line.trim()) continue;
      const runs = splitMixedScriptRuns(line);
      let cursorX = baseOriginX;
      let cursorY = baseOriginY - lineIdx * lineStep;

      for (const run of runs) {
        const family = resolveRunFontFamily(node.text.fontFamily, run.isBengali);
        const hbEntry = await getHbFont(family);
        const scale = fontSize / hbEntry.upem;
        const hbBuf = new hb.Buffer();
        try {
          hbBuf.addText(run.text);
          hbBuf.guessSegmentProperties();
          hb.shape(hbEntry.font as Parameters<typeof hb.shape>[0], hbBuf);
          const shaped = hbBuf.getGlyphInfosAndPositions();
          if (!shaped || shaped.length === 0) continue;

          for (const g of shaped) {
            const d = hbEntry.font.glyphToPath(g.codepoint);
            if (d) {
              const gx = cursorX + (g.xOffset ?? 0) * scale;
              const gy = cursorY + (g.yOffset ?? 0) * scale;
              // pdf-lib drawSvgPath applies scale(1, -1), so negate PDF Y-up coordinates
              // so glyphs render right-side-up at exact PDF Y-up positions.
              const transformed = transformGlyphPath(d, gx, gy, scale, true);
              if (transformed) paths.push(transformed);
            }
            cursorX += (g.xAdvance ?? 0) * scale + tracking;
            cursorY += (g.yAdvance ?? 0) * scale;
          }
        } finally {
          disposeHbHandle(hbBuf);
        }
      }
    }
  } finally {
    for (const entry of loadedFaces.values()) {
      disposeHbHandle(entry.font);
      disposeHbHandle(entry.face);
      disposeHbHandle(entry.blob);
    }
  }

  return paths;
}

export interface OutlinePreviewResult {
  paths: string[];
  viewBox: string;
  width: number;
  height: number;
}

/**
 * Generates an inline SVG path preview (top-left Y-down screen coordinates)
 * so the Export Dialog can display shaped Bangla outlines safely before download.
 */
export async function buildBanglaOutlinePreviewSvg(
  text: string,
  fontFamily = 'Noto Sans Bengali',
  fontSize = 26,
  fontWeight: 400 | 700 = 400
): Promise<OutlinePreviewResult> {
  const sample = text.trim() || 'বাংলা প্রিন্ট — Vector QA';
  const lineStep = fontSize * 1.35;
  const lines = sample.split(/\r?\n/).slice(0, 3);
  const hb = await import('harfbuzzjs');
  const loadedFaces = new Map<
    string,
    { blob: unknown; face: { upem: number }; font: { setScale: (x: number, y: number) => void; glyphToPath: (cp: number) => string }; upem: number }
  >();

  const getHbFont = async (family: string) => {
    const key = `${family.toLowerCase()}@${fontWeight}`;
    const cached = loadedFaces.get(key);
    if (cached) return cached;
    const { buffer } = await loadFontBuffer(family, fontWeight, 'normal');
    const blob = new hb.Blob(new Uint8Array(buffer));
    const face = new hb.Face(blob, 0);
    const upem = face.upem || 1000;
    const font = new hb.Font(face);
    font.setScale(upem, upem);
    const entry = { blob, face, font, upem };
    loadedFaces.set(key, entry);
    return entry;
  };

  const paths: string[] = [];
  let maxX = 120;

  try {
    for (let lineIdx = 0; lineIdx < lines.length; lineIdx += 1) {
      const runs = splitMixedScriptRuns(lines[lineIdx]);
      let cursorX = 8;
      const baselineY = fontSize * 1.05 + lineIdx * lineStep;
      for (const run of runs) {
        const family = resolveRunFontFamily(fontFamily, run.isBengali);
        const hbEntry = await getHbFont(family);
        const scale = fontSize / hbEntry.upem;
        const hbBuf = new hb.Buffer();
        try {
          hbBuf.addText(run.text);
          hbBuf.guessSegmentProperties();
          hb.shape(hbEntry.font as Parameters<typeof hb.shape>[0], hbBuf);
          const shaped = hbBuf.getGlyphInfosAndPositions();
          if (!shaped) continue;
          for (const g of shaped) {
            const d = hbEntry.font.glyphToPath(g.codepoint);
            if (d) {
              const gx = cursorX + (g.xOffset ?? 0) * scale;
              const gy = baselineY - (g.yOffset ?? 0) * scale;
              const transformed = transformGlyphPath(d, gx, gy, scale, false);
              if (transformed) paths.push(transformed);
            }
            cursorX += (g.xAdvance ?? 0) * scale;
          }
        } finally {
          disposeHbHandle(hbBuf);
        }
      }
      if (cursorX + 12 > maxX) maxX = cursorX + 12;
    }
  } finally {
    for (const entry of loadedFaces.values()) {
      disposeHbHandle(entry.font);
      disposeHbHandle(entry.face);
      disposeHbHandle(entry.blob);
    }
  }

  const width = Math.ceil(maxX);
  const height = Math.ceil(Math.max(fontSize * 1.7, lines.length * lineStep + 14));
  return {
    paths,
    viewBox: `0 0 ${width} ${height}`,
    width,
    height,
  };
}

/**
 * Serializes a shaped Bangla outline preview into a standalone printable SVG string.
 */
export function formatOutlinePreviewAsStandaloneSvg(
  preview: OutlinePreviewResult,
  fillColor = '#0f172a'
): string {
  const safeFill = /^#[0-9a-fA-F]{3,8}$/.test(fillColor) ? fillColor : '#0f172a';
  const body = preview.paths
    .map((d) => `  <path d="${d.replace(/"/g, '')}" fill="${safeFill}" />`)
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="${preview.width}" height="${preview.height}" viewBox="${preview.viewBox}">\n${body}\n</svg>\n`;
}

/**
 * Pre-shapes Bengali (or all) TextNodes in a list of scene layers using HarfBuzz WASM
 * and returns a synchronous lookup hook compatible with PdfLibWriterAdapter.options.outlineTextToSvgPaths.
 */
export async function precomputeHarfBuzzPdfOutlines(
  nodes: readonly TextNode[],
  shift: { tx: number; ty: number },
  pageHeight: number,
  options?: { bengaliOnly?: boolean }
): Promise<(node: TextNode) => string[] | null> {
  const bengaliOnly = options?.bengaliOnly ?? true;
  const cache = new Map<string, string[]>();

  for (const node of nodes) {
    if (bengaliOnly && !containsBengaliScript(node.text.content)) continue;
    try {
      const shaped = await shapeTextNodeToPdfSvgPaths(node, shift, pageHeight);
      if (shaped.length > 0) {
        cache.set(node.id, shaped);
      }
    } catch {
      // Leave uncached so PdfLibWriterAdapter gracefully uses embedded Unicode TTF
    }
  }

  return (node: TextNode) => cache.get(node.id) ?? null;
}
