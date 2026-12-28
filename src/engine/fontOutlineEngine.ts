import opentype from 'opentype.js';
import { computePathBoundingBox, nextId, svgDToPathData } from './pathEngine';
import { AnchorPoint, PathData, VectorObject } from './types';

const fontBufferCache = new Map<string, ArrayBuffer>();
const fontCache = new Map<string, opentype.Font>();
const customFontKeys = new Map<string, { family: string; weight: number }>();

function customBufferKey(fontFamily: string, weight: number | string = 400): string {
  const isBold = Number(weight) >= 600 || String(weight).toLowerCase() === 'bold';
  return `custom://${fontFamily.trim().toLowerCase()}::${isBold ? 700 : 400}`;
}

export function registerCustomFontBuffer(family: string, buffer: ArrayBuffer, weight = 400): void {
  const normFam = family.trim();
  if (!normFam || buffer.byteLength === 0) return;
  const exactKey = customBufferKey(normFam, weight);
  const anyKey = `custom://${normFam.toLowerCase()}::any`;
  fontBufferCache.set(exactKey, buffer);
  if (!fontBufferCache.has(anyKey)) {
    fontBufferCache.set(anyKey, buffer);
  }
  fontCache.delete(exactKey);
  fontCache.delete(anyKey);
  customFontKeys.set(exactKey, { family: normFam, weight: Number(weight) >= 600 ? 700 : 400 });
}

export function getRegisteredCustomFonts(): Array<{ family: string; weight: number }> {
  return Array.from(customFontKeys.values());
}

export function estimateTextLineWidth(text: string, fontSize: number, letterSpacing = 0): number {
  if (!text) return 0;
  let w = 0;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (code === 32) w += fontSize * 0.28;
    else if (code > 0x0900) w += fontSize * 0.62;
    else if ('ilI1|.,!:;\'"'.includes(text[i])) w += fontSize * 0.32;
    else if ('WMm@%#'.includes(text[i])) w += fontSize * 0.78;
    else w += fontSize * 0.54;
  }
  return w + Math.max(0, text.length - 1) * letterSpacing;
}

export function wrapTextLines(
  text: string,
  maxWidth: number,
  fontSize: number,
  letterSpacing = 0,
  measureLine?: (line: string) => number
): string[] {
  const rawParagraphs = (text || '').split('\n');
  if (!Number.isFinite(maxWidth) || maxWidth <= 12) return rawParagraphs;

  const measure = measureLine ?? ((s: string) => estimateTextLineWidth(s, fontSize, letterSpacing));
  const out: string[] = [];

  for (const para of rawParagraphs) {
    if (!para.trim()) {
      out.push('');
      continue;
    }
    const words = para.split(/(\s+)/).filter((w) => w.length > 0);
    let current = '';

    for (const token of words) {
      if (/^\s+$/.test(token)) {
        if (current.length > 0 && measure(current + token) <= maxWidth) {
          current += token;
        }
        continue;
      }
      const trimmedCurrent = current.replace(/\s+$/, '');
      const candidate = trimmedCurrent ? `${trimmedCurrent} ${token}` : token;
      if (measure(candidate) <= maxWidth) {
        current = candidate;
      } else if (trimmedCurrent) {
        out.push(trimmedCurrent);
        if (measure(token) <= maxWidth) {
          current = token;
        } else {
          // Break single extra-long word across lines cleanly
          let chunk = '';
          for (const ch of Array.from(token)) {
            if (chunk && measure(chunk + ch) > maxWidth) {
              out.push(chunk);
              chunk = ch;
            } else {
              chunk += ch;
            }
          }
          current = chunk;
        }
      } else {
        let chunk = '';
        for (const ch of Array.from(token)) {
          if (chunk && measure(chunk + ch) > maxWidth) {
            out.push(chunk);
            chunk = ch;
          } else {
            chunk += ch;
          }
        }
        current = chunk;
      }
    }
    if (current.trim().length > 0) {
      out.push(current.replace(/\s+$/, ''));
    }
  }
  return out.length > 0 ? out : [''];
}

export function resolveBundledFontPath(
  fontFamily = 'Plus Jakarta Sans',
  weight: number | string = 400,
  fontStyle = 'normal'
): string {
  const isBold = Number(weight) >= 600 || String(weight).toLowerCase() === 'bold' || String(fontStyle).toLowerCase().includes('bold');
  const isItalic = String(fontStyle).toLowerCase().includes('italic') || String(fontStyle).toLowerCase().includes('oblique');
  const fam = fontFamily.toLowerCase();
  if (fam.includes('siliguri')) {
    return isBold ? '/fonts/HindSiliguri-Bold.ttf' : '/fonts/HindSiliguri-Regular.ttf';
  }
  if (fam.includes('bengali')) {
    return isBold ? '/fonts/NotoSansBengali-Bold.ttf' : '/fonts/NotoSansBengali-Regular.ttf';
  }
  if (fam.includes('fira code') || fam.includes('firacode')) {
    return isBold ? '/fonts/FiraCode-Bold.ttf' : '/fonts/FiraCode-Regular.ttf';
  }
  if (fam.includes('jetbrains') || fam.includes('mono')) {
    return isBold ? '/fonts/JetBrainsMono-Bold.ttf' : '/fonts/JetBrainsMono-Regular.ttf';
  }
  if (fam.includes('plus jakarta')) {
    if (isItalic) return isBold ? '/fonts/PlusJakartaSans-BoldItalic.ttf' : '/fonts/PlusJakartaSans-Italic.ttf';
    return isBold ? '/fonts/PlusJakartaSans-Bold.ttf' : '/fonts/PlusJakartaSans-Regular.ttf';
  }
  if (fam.includes('dm sans')) {
    if (isItalic) return isBold ? '/fonts/DMSans-BoldItalic.ttf' : '/fonts/DMSans-Italic.ttf';
    return isBold ? '/fonts/DMSans-Bold.ttf' : '/fonts/DMSans-Regular.ttf';
  }
  if (fam.includes('outfit')) {
    return isBold ? '/fonts/Outfit-Bold.ttf' : '/fonts/Outfit-Regular.ttf';
  }
  if (fam.includes('oswald')) {
    return isBold ? '/fonts/Oswald-Bold.ttf' : '/fonts/Oswald-Regular.ttf';
  }
  if (fam.includes('inter')) {
    if (isItalic) return isBold ? '/fonts/Inter-BoldItalic.ttf' : '/fonts/Inter-Italic.ttf';
    return isBold ? '/fonts/Inter-Bold.ttf' : '/fonts/Inter-Regular.ttf';
  }
  if (fam.includes('roboto')) {
    return isBold ? '/fonts/Roboto-Bold.ttf' : '/fonts/Roboto-Regular.ttf';
  }
  if (fam.includes('poppins')) {
    return isBold ? '/fonts/Poppins-Bold.ttf' : '/fonts/Poppins-Regular.ttf';
  }
  if (fam.includes('montserrat')) {
    return isBold ? '/fonts/Montserrat-Bold.ttf' : '/fonts/Montserrat-Regular.ttf';
  }
  if (fam.includes('space grotesk')) {
    return isBold ? '/fonts/SpaceGrotesk-Bold.ttf' : '/fonts/SpaceGrotesk-Regular.ttf';
  }
  if (fam.includes('playfair')) {
    if (isItalic) return isBold ? '/fonts/PlayfairDisplay-BoldItalic.ttf' : '/fonts/PlayfairDisplay-Italic.ttf';
    return isBold ? '/fonts/PlayfairDisplay-Bold.ttf' : '/fonts/PlayfairDisplay-Regular.ttf';
  }
  if (fam.includes('merriweather')) {
    if (isItalic) return isBold ? '/fonts/Merriweather-BoldItalic.ttf' : '/fonts/Merriweather-Italic.ttf';
    return isBold ? '/fonts/Merriweather-Bold.ttf' : '/fonts/Merriweather-Regular.ttf';
  }
  if (fam.includes('lora')) {
    if (isItalic) return isBold ? '/fonts/Lora-BoldItalic.ttf' : '/fonts/Lora-Italic.ttf';
    return isBold ? '/fonts/Lora-Bold.ttf' : '/fonts/Lora-Regular.ttf';
  }
  if (fam.includes('serif') || fam.includes('georgia')) {
    return '/fonts/DejaVuSerif.ttf';
  }
  return isBold ? '/fonts/NotoSans-Bold.ttf' : '/fonts/NotoSans-Regular.ttf';
}

export async function loadFontBuffer(
  fontFamily?: string,
  weight?: number | string,
  fontStyle?: string
): Promise<{ urlPath: string; buffer: ArrayBuffer }> {
  if (fontFamily) {
    const exactKey = customBufferKey(fontFamily, weight);
    const exactBuf = fontBufferCache.get(exactKey);
    if (exactBuf) return { urlPath: exactKey, buffer: exactBuf };
    const anyKey = `custom://${fontFamily.trim().toLowerCase()}::any`;
    const anyBuf = fontBufferCache.get(anyKey);
    if (anyBuf) return { urlPath: anyKey, buffer: anyBuf };
  }

  const urlPath = resolveBundledFontPath(fontFamily, weight, fontStyle);
  const cached = fontBufferCache.get(urlPath);
  if (cached) return { urlPath, buffer: cached };

  let buffer: ArrayBuffer;
  if (typeof window !== 'undefined' && typeof fetch !== 'undefined') {
    const fetchUrl = window.location.protocol === 'file:' ? `.${urlPath}` : urlPath;
    const res = await fetch(fetchUrl);
    if (!res.ok) throw new Error(`Font asset ${urlPath} unavailable`);
    buffer = await res.arrayBuffer();
  } else {
    const fsMod = 'node:fs/promises';
    const pathMod = 'node:path';
    const fs = (await import(/* @vite-ignore */ fsMod)) as typeof import('node:fs/promises');
    const path = (await import(/* @vite-ignore */ pathMod)) as typeof import('node:path');
    const diskPath = path.resolve(process.cwd(), 'public', urlPath.replace(/^\//, ''));
    const nodeBuf = await fs.readFile(diskPath);
    buffer = nodeBuf.buffer.slice(nodeBuf.byteOffset, nodeBuf.byteOffset + nodeBuf.byteLength);
  }
  fontBufferCache.set(urlPath, buffer);
  return { urlPath, buffer };
}

export async function loadOpentypeFont(fontFamily?: string, weight?: number | string): Promise<opentype.Font> {
  const { urlPath, buffer } = await loadFontBuffer(fontFamily, weight);
  const cached = fontCache.get(urlPath);
  if (cached) return cached;

  const font = opentype.parse(buffer);
  fontCache.set(urlPath, font);
  return font;
}

function opentypeCommandsToSubpaths(commands: opentype.PathCommand[]): PathData[] {
  const subpaths: PathData[] = [];
  let currentPoints: AnchorPoint[] = [];
  let cx = 0;
  let cy = 0;

  for (const cmd of commands) {
    if (cmd.type === 'M') {
      if (currentPoints.length >= 2) {
        subpaths.push({ closed: false, points: currentPoints });
      }
      currentPoints = [{ id: nextId(), x: cmd.x, y: cmd.y, pointType: 'corner' }];
      cx = cmd.x;
      cy = cmd.y;
    } else if (cmd.type === 'L') {
      currentPoints.push({ id: nextId(), x: cmd.x, y: cmd.y, pointType: 'corner' });
      cx = cmd.x;
      cy = cmd.y;
    } else if (cmd.type === 'C') {
      const prev = currentPoints[currentPoints.length - 1];
      if (prev) {
        prev.outHandle = { dx: cmd.x1 - prev.x, dy: cmd.y1 - prev.y };
      }
      currentPoints.push({
        id: nextId(),
        x: cmd.x,
        y: cmd.y,
        inHandle: { dx: cmd.x2 - cmd.x, dy: cmd.y2 - cmd.y },
        pointType: 'smooth',
      });
      cx = cmd.x;
      cy = cmd.y;
    } else if (cmd.type === 'Q') {
      const prev = currentPoints[currentPoints.length - 1];
      const p0x = prev?.x ?? cx;
      const p0y = prev?.y ?? cy;
      if (prev) {
        prev.outHandle = { dx: (2 / 3) * (cmd.x1 - p0x), dy: (2 / 3) * (cmd.y1 - p0y) };
      }
      currentPoints.push({
        id: nextId(),
        x: cmd.x,
        y: cmd.y,
        inHandle: { dx: (2 / 3) * (cmd.x1 - cmd.x), dy: (2 / 3) * (cmd.y1 - cmd.y) },
        pointType: 'smooth',
      });
      cx = cmd.x;
      cy = cmd.y;
    } else if (cmd.type === 'Z') {
      if (currentPoints.length >= 2) {
        subpaths.push({ closed: true, points: currentPoints });
      }
      currentPoints = [];
    }
  }

  if (currentPoints.length >= 2) {
    subpaths.push({ closed: false, points: currentPoints });
  }
  return subpaths;
}

function splitHarfBuzzGlyphSvgToSubpaths(
  svgD: string,
  originX: number,
  baselineY: number,
  scale: number
): PathData[] {
  if (!svgD || !svgD.trim()) return [];
  // HarfBuzz glyphToPath emits closed contours separated by M commands in Y-up font coordinates.
  const chunks = svgD.split(/(?=[Mm])/).filter((c) => c.trim().length > 0);
  const subpaths: PathData[] = [];

  for (const chunk of chunks) {
    const raw = svgDToPathData(chunk);
    if (raw.points.length < 2) continue;
    const mapped: AnchorPoint[] = raw.points.map((pt) => ({
      ...pt,
      x: originX + pt.x * scale,
      y: baselineY - pt.y * scale,
      inHandle: pt.inHandle
        ? { dx: pt.inHandle.dx * scale, dy: -pt.inHandle.dy * scale }
        : undefined,
      outHandle: pt.outHandle
        ? { dx: pt.outHandle.dx * scale, dy: -pt.outHandle.dy * scale }
        : undefined,
    }));
    subpaths.push({ closed: raw.closed, points: mapped });
  }
  return subpaths;
}

async function shapeLineWithHarfBuzz(
  buffer: ArrayBuffer,
  line: string,
  startX: number,
  baselineY: number,
  fontSize: number,
  letterSpacingPx: number,
  align: 'left' | 'center' | 'right',
  boxWidth: number
): Promise<{ subpaths: PathData[]; glyphCount: number } | null> {
  const hb = await import('harfbuzzjs');
  const blob = new hb.Blob(new Uint8Array(buffer));
  const face = new hb.Face(blob, 0);
  const upem = face.upem || 1000;
  const font = new hb.Font(face);
  font.setScale(upem, upem);

  const hbBuf = new hb.Buffer();
  hbBuf.addText(line);
  hbBuf.guessSegmentProperties();
  hb.shape(font, hbBuf);
  const shaped = hbBuf.getGlyphInfosAndPositions();

  if (!shaped || shaped.length === 0) return null;

  const scale = fontSize / upem;
  const totalAdvance =
    shaped.reduce((sum, g) => sum + (g.xAdvance ?? 0) * scale, 0) +
    Math.max(0, shaped.length - 1) * letterSpacingPx;

  let cursorX = startX;
  if (align === 'center') cursorX = startX + (boxWidth - totalAdvance) / 2;
  else if (align === 'right') cursorX = startX + boxWidth - totalAdvance;

  let cursorY = baselineY;
  const subpaths: PathData[] = [];

  for (const g of shaped) {
    const gx = cursorX + (g.xOffset ?? 0) * scale;
    const gy = cursorY - (g.yOffset ?? 0) * scale;
    const d = font.glyphToPath(g.codepoint);
    if (d) {
      subpaths.push(...splitHarfBuzzGlyphSvgToSubpaths(d, gx, gy, scale));
    }
    cursorX += (g.xAdvance ?? 0) * scale + letterSpacingPx;
    cursorY -= (g.yAdvance ?? 0) * scale;
  }

  return { subpaths, glyphCount: shaped.length };
}

/**
 * Converts a VectorObject text element into cubic Bezier glyph outlines.
 * Uses HarfBuzz WASM OpenType GSUB/GPOS shaping (accurate Bangla conjuncts & vowel marks)
 * and automatically falls back to opentype.js if WASM is unavailable.
 */
export async function convertTextObjectToGlyphOutlines(obj: VectorObject): Promise<{
  x: number;
  y: number;
  width: number;
  height: number;
  pathData: PathData;
  compoundPaths: PathData[];
  shaper: 'harfbuzz' | 'opentype';
  shapedGlyphCount: number;
}> {
  const { buffer } = await loadFontBuffer(obj.fontFamily, obj.fontWeight);
  const text = obj.text || 'TEXT';
  const fontSize = obj.fontSize ?? 24;
  const lineHeight = fontSize * (obj.lineHeight ?? 1.3);
  const align = obj.textAlign ?? 'left';
  const tracking = obj.letterSpacing ?? 0;
  const isArea = obj.textBoxMode === 'area' && obj.width > 12;
  const lines = isArea ? wrapTextLines(text, obj.width, fontSize, tracking) : text.split('\n');

  let allSubpaths: PathData[] = [];
  let shaper: 'harfbuzz' | 'opentype' = 'harfbuzz';
  let shapedGlyphCount = 0;

  try {
    for (let lineIdx = 0; lineIdx < lines.length; lineIdx++) {
      const line = lines[lineIdx];
      if (!line.trim()) continue;
      const baselineY = obj.y + fontSize + lineIdx * lineHeight;
      const res = await shapeLineWithHarfBuzz(
        buffer,
        line,
        obj.x,
        baselineY,
        fontSize,
        tracking,
        align === 'justify' ? 'left' : align,
        obj.width
      );
      if (res) {
        allSubpaths.push(...res.subpaths);
        shapedGlyphCount += res.glyphCount;
      }
    }
  } catch {
    allSubpaths = [];
  }

  if (allSubpaths.length === 0) {
    shaper = 'opentype';
    const font = await loadOpentypeFont(obj.fontFamily, obj.fontWeight);
    const wrappedForOt = isArea
      ? wrapTextLines(text, obj.width, fontSize, tracking, (s) => font.getAdvanceWidth(s, fontSize) + Math.max(0, s.length - 1) * tracking)
      : lines;
    wrappedForOt.forEach((line, lineIdx) => {
      const baselineY = obj.y + fontSize + lineIdx * lineHeight;
      let startX = obj.x;
      const rawAdvance = font.getAdvanceWidth(line, fontSize);
      if (align === 'center') startX = obj.x + (obj.width - rawAdvance) / 2;
      else if (align === 'right') startX = obj.x + obj.width - rawAdvance;

      const glyphPath = font.getPath(line, startX, baselineY, fontSize, {
        letterSpacing: tracking / Math.max(1, fontSize),
      });
      const sub = opentypeCommandsToSubpaths(glyphPath.commands);
      allSubpaths.push(...sub);
      shapedGlyphCount += line.length;
    });
  }

  if (allSubpaths.length === 0) {
    throw new Error('No glyph outlines generated for text.');
  }

  const allPts = allSubpaths.flatMap((p) => p.points);
  const bbox = computePathBoundingBox(allPts);

  const normalizedSubpaths: PathData[] = allSubpaths.map((sp) => ({
    closed: sp.closed,
    points: sp.points.map((pt) => ({
      ...pt,
      x: pt.x - bbox.x,
      y: pt.y - bbox.y,
    })),
  }));

  return {
    x: bbox.x,
    y: bbox.y,
    width: bbox.width,
    height: bbox.height,
    pathData: normalizedSubpaths[0],
    compoundPaths: normalizedSubpaths,
    shaper,
    shapedGlyphCount,
  };
}

export interface FontGlyphEntry {
  glyphIndex: number;
  unicode: number;
  char: string;
  name: string;
}

export interface FontVariableAxis {
  tag: string;
  name: string;
  min: number;
  defaultVal: number;
  max: number;
}

export async function inspectOpenTypeFontMetadata(
  fontFamily?: string,
  weight?: number | string,
  maxGlyphs = 120
): Promise<{
  fontName: string;
  totalGlyphs: number;
  glyphs: FontGlyphEntry[];
  axes: FontVariableAxis[];
}> {
  const font = await loadOpentypeFont(fontFamily, weight);
  const glyphs: FontGlyphEntry[] = [];
  const total = font.numGlyphs || 0;

  for (let i = 0; i < total && glyphs.length < maxGlyphs; i++) {
    const g = font.glyphs.get(i);
    const uni = g?.unicode;
    if (uni && uni >= 33 && uni !== 127) {
      try {
        const ch = String.fromCodePoint(uni);
        glyphs.push({
          glyphIndex: i,
          unicode: uni,
          char: ch,
          name: g.name || `U+${uni.toString(16).toUpperCase().padStart(4, '0')}`,
        });
      } catch {
        // skip invalid surrogate
      }
    }
  }

  const axes: FontVariableAxis[] = [];
  const fvar = (font as unknown as { tables?: { fvar?: { axes?: Array<{ tag: string; name?: { en?: string }; minValue: number; defaultValue: number; maxValue: number }> } } }).tables?.fvar;
  if (fvar?.axes) {
    for (const ax of fvar.axes) {
      axes.push({
        tag: ax.tag,
        name: ax.name?.en || ax.tag,
        min: ax.minValue,
        defaultVal: ax.defaultValue,
        max: ax.maxValue,
      });
    }
  }

  return {
    fontName: font.names?.fullName?.en || fontFamily || 'Font',
    totalGlyphs: total,
    glyphs,
    axes,
  };
}

export function buildFontFeatureStyleStrings(obj: VectorObject): {
  fontVariationSettings?: string;
  fontFeatureSettings?: string;
  fontVariantCaps?: 'normal' | 'small-caps';
} {
  const axes = obj.fontVariationAxes;
  const fvsParts: string[] = [];
  if (axes?.wght !== undefined) fvsParts.push(`"wght" ${axes.wght}`);
  if (axes?.wdth !== undefined) fvsParts.push(`"wdth" ${axes.wdth}`);
  if (axes?.slnt !== undefined) fvsParts.push(`"slnt" ${axes.slnt}`);
  if (axes?.opsz !== undefined) fvsParts.push(`"opsz" ${axes.opsz}`);

  const ot = obj.openTypeFeatures;
  const ffsParts: string[] = [];
  if (ot?.ligatures !== undefined) ffsParts.push(`"liga" ${ot.ligatures ? 1 : 0}`);
  if (ot?.oldstyleNums) ffsParts.push('"onum" 1');
  if (ot?.stylisticSet && ot.stylisticSet >= 1 && ot.stylisticSet <= 20) {
    ffsParts.push(`"ss${String(ot.stylisticSet).padStart(2, '0')}" 1`);
  }

  return {
    fontVariationSettings: fvsParts.length > 0 ? fvsParts.join(', ') : undefined,
    fontFeatureSettings: ffsParts.length > 0 ? ffsParts.join(', ') : undefined,
    fontVariantCaps: ot?.smallCaps ? 'small-caps' : 'normal',
  };
}

