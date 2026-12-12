import opentype from 'opentype.js';
import { computePathBoundingBox, nextId, svgDToPathData } from './pathEngine';
import { AnchorPoint, PathData, VectorObject } from './types';

const fontBufferCache = new Map<string, ArrayBuffer>();
const fontCache = new Map<string, opentype.Font>();

function resolveBundledFontPath(fontFamily = 'Plus Jakarta Sans', weight: number | string = 400): string {
  const isBold = Number(weight) >= 600 || String(weight).toLowerCase() === 'bold';
  const fam = fontFamily.toLowerCase();
  if (fam.includes('bengali') || fam.includes('siliguri')) {
    return isBold ? '/fonts/NotoSansBengali-Bold.ttf' : '/fonts/NotoSansBengali-Regular.ttf';
  }
  if (fam.includes('mono')) {
    return '/fonts/JetBrainsMono-Regular.ttf';
  }
  if (fam.includes('serif') || fam.includes('playfair') || fam.includes('lora')) {
    return '/fonts/DejaVuSerif.ttf';
  }
  return isBold ? '/fonts/NotoSans-Bold.ttf' : '/fonts/NotoSans-Regular.ttf';
}

export async function loadFontBuffer(fontFamily?: string, weight?: number | string): Promise<{ urlPath: string; buffer: ArrayBuffer }> {
  const urlPath = resolveBundledFontPath(fontFamily, weight);
  const cached = fontBufferCache.get(urlPath);
  if (cached) return { urlPath, buffer: cached };

  let buffer: ArrayBuffer;
  if (typeof window !== 'undefined' && typeof fetch !== 'undefined') {
    const fetchUrl = window.location.protocol === 'file:' ? `.${urlPath}` : urlPath;
    const res = await fetch(fetchUrl);
    if (!res.ok) throw new Error(`Font asset ${urlPath} unavailable`);
    buffer = await res.arrayBuffer();
  } else {
    const fs = await import('node:fs/promises');
    const path = await import('node:path');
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
  const lines = text.split('\n');
  const align = obj.textAlign ?? 'left';
  const tracking = obj.letterSpacing ?? 0;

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
        align,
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
    lines.forEach((line, lineIdx) => {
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
