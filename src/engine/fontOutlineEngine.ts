import opentype from 'opentype.js';
import { computePathBoundingBox, nextId } from './pathEngine';
import { AnchorPoint, PathData, VectorObject } from './types';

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

export async function loadOpentypeFont(fontFamily?: string, weight?: number | string): Promise<opentype.Font> {
  const urlPath = resolveBundledFontPath(fontFamily, weight);
  const cached = fontCache.get(urlPath);
  if (cached) return cached;

  let buffer: ArrayBuffer;
  if (typeof window !== 'undefined' && typeof fetch !== 'undefined') {
    const res = await fetch(urlPath);
    if (!res.ok) throw new Error(`Font asset ${urlPath} unavailable`);
    buffer = await res.arrayBuffer();
  } else {
    // Node.js test runtime fallback
    const fs = await import('node:fs/promises');
    const path = await import('node:path');
    const diskPath = path.resolve(process.cwd(), 'public', urlPath.replace(/^\//, ''));
    const nodeBuf = await fs.readFile(diskPath);
    buffer = nodeBuf.buffer.slice(nodeBuf.byteOffset, nodeBuf.byteOffset + nodeBuf.byteLength);
  }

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
      // Elevate quadratic Bezier to exact cubic Bezier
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

/**
 * Convert a VectorObject text element into real cubic Bezier glyph outlines
 * (preserving multi-contour letter holes like O, A, B, ক, etc. via compoundPaths).
 */
export async function convertTextObjectToGlyphOutlines(obj: VectorObject): Promise<{
  x: number;
  y: number;
  width: number;
  height: number;
  pathData: PathData;
  compoundPaths: PathData[];
}> {
  const font = await loadOpentypeFont(obj.fontFamily, obj.fontWeight);
  const text = obj.text || 'TEXT';
  const fontSize = obj.fontSize ?? 24;
  const lineHeight = fontSize * (obj.lineHeight ?? 1.3);
  const lines = text.split('\n');

  const allSubpaths: PathData[] = [];

  lines.forEach((line, lineIdx) => {
    const baselineY = obj.y + fontSize + lineIdx * lineHeight;
    let startX = obj.x;
    const rawAdvance = font.getAdvanceWidth(line, fontSize);
    if (obj.textAlign === 'center') startX = obj.x + (obj.width - rawAdvance) / 2;
    else if (obj.textAlign === 'right') startX = obj.x + obj.width - rawAdvance;

    const glyphPath = font.getPath(line, startX, baselineY, fontSize, {
      letterSpacing: (obj.letterSpacing ?? 0) / Math.max(1, fontSize),
    });
    allSubpaths.push(...opentypeCommandsToSubpaths(glyphPath.commands));
  });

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
  };
}
