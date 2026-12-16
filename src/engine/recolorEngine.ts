import { hexToHsl, hslToHex, normalizeHex } from './colorEngine';
import { VectorDocument, VectorObject } from './types';

export interface PaletteColorUsage {
  hex: string;
  count: number;
}

function collectObjectColors(obj: VectorObject, add: (hex: string) => void) {
  if (obj.fill.type === 'solid' && obj.fill.color) add(obj.fill.color);
  if (obj.stroke.type === 'solid' && obj.stroke.width > 0 && obj.stroke.color) add(obj.stroke.color);
  if (obj.fill.type === 'mesh' && obj.fill.mesh?.nodes) {
    obj.fill.mesh.nodes.forEach((n) => add(n.color));
  }
  obj.extraFills?.forEach((ef) => {
    if (ef.fill.type === 'solid' && ef.fill.color) add(ef.fill.color);
  });
  obj.extraStrokes?.forEach((es) => {
    if (es.stroke.type === 'solid' && es.stroke.color) add(es.stroke.color);
  });
  obj.livePaint?.regions.forEach((r) => {
    if (r.fillColor && r.fillColor !== 'none') add(r.fillColor);
  });
}

export function extractColorsFromTargets(doc: VectorDocument, targetIds?: string[]): PaletteColorUsage[] {
  const counts = new Map<string, number>();
  const add = (raw: string) => {
    if (!raw || raw === 'none') return;
    const hex = normalizeHex(raw);
    counts.set(hex, (counts.get(hex) ?? 0) + 1);
  };

  const ids = targetIds && targetIds.length > 0 ? targetIds : Object.keys(doc.objects);
  const visited = new Set<string>();
  const visit = (id: string) => {
    if (visited.has(id)) return;
    visited.add(id);
    const obj = doc.objects[id];
    if (!obj) return;
    collectObjectColors(obj, add);
    if (obj.fill.type === 'gradient' && obj.fill.gradientId && doc.gradients[obj.fill.gradientId]) {
      doc.gradients[obj.fill.gradientId].stops.forEach((s) => add(s.color));
      doc.gradients[obj.fill.gradientId].freeformPoints?.forEach((fp) => add(fp.color));
    }
    obj.childrenIds?.forEach(visit);
  };

  ids.forEach(visit);
  return Array.from(counts.entries())
    .map(([hex, count]) => ({ hex, count }))
    .sort((a, b) => b.count - a.count);
}

export function shiftColorHsl(
  hex: string,
  hueShiftDeg: number,
  satDelta = 0,
  lightDelta = 0
): string {
  const hsl = hexToHsl(hex);
  const nextH = (((hsl.h + hueShiftDeg) % 360) + 360) % 360;
  const nextS = Math.max(0, Math.min(100, hsl.s + satDelta));
  const nextL = Math.max(2, Math.min(98, hsl.l + lightDelta));
  return hslToHex({ h: nextH, s: nextS, l: nextL });
}

export function buildHueRotatedColorMap(
  colors: string[],
  hueShiftDeg: number,
  satDelta = 0,
  lightDelta = 0
): Record<string, string> {
  const map: Record<string, string> = {};
  for (const raw of colors) {
    const hex = normalizeHex(raw);
    map[hex] = shiftColorHsl(hex, hueShiftDeg, satDelta, lightDelta);
  }
  return map;
}

/**
 * Remaps colors across target objects (and their gradients/livePaint/appearances).
 */
export function applyColorMapToDoc(
  doc: VectorDocument,
  colorMap: Record<string, string>,
  targetIds?: string[]
): void {
  const mapNorm: Record<string, string> = {};
  for (const [k, v] of Object.entries(colorMap)) {
    mapNorm[normalizeHex(k)] = normalizeHex(v);
  }
  const remap = (c: string): string => {
    if (!c || c === 'none') return c;
    const norm = normalizeHex(c);
    return mapNorm[norm] ?? c;
  };

  const ids = targetIds && targetIds.length > 0 ? targetIds : Object.keys(doc.objects);
  const visited = new Set<string>();
  const visit = (id: string) => {
    if (visited.has(id)) return;
    visited.add(id);
    const obj = doc.objects[id];
    if (!obj) return;
    if (obj.fill.type === 'solid') obj.fill.color = remap(obj.fill.color);
    if (obj.stroke.type === 'solid') obj.stroke.color = remap(obj.stroke.color);
    if (obj.fill.type === 'mesh' && obj.fill.mesh?.nodes) {
      obj.fill.mesh.nodes.forEach((n) => {
        n.color = remap(n.color);
      });
    }
    obj.extraFills?.forEach((ef) => {
      if (ef.fill.type === 'solid') ef.fill.color = remap(ef.fill.color);
    });
    obj.extraStrokes?.forEach((es) => {
      if (es.stroke.type === 'solid') es.stroke.color = remap(es.stroke.color);
    });
    obj.livePaint?.regions.forEach((r) => {
      if (r.fillColor && r.fillColor !== 'none') r.fillColor = remap(r.fillColor);
    });
    if (obj.fill.type === 'gradient' && obj.fill.gradientId && doc.gradients[obj.fill.gradientId]) {
      const g = doc.gradients[obj.fill.gradientId];
      g.stops.forEach((s) => {
        s.color = remap(s.color);
      });
      g.freeformPoints?.forEach((fp) => {
        fp.color = remap(fp.color);
      });
    }
    obj.childrenIds?.forEach(visit);
  };

  ids.forEach(visit);
}

/**
 * Propagates a Global Swatch color update live to every object linked to that swatch (or matching color).
 */
export function propagateGlobalSwatchToDoc(
  doc: VectorDocument,
  swatchId: string,
  previousHex: string,
  nextHex: string
): number {
  const oldNorm = normalizeHex(previousHex);
  const nextNorm = normalizeHex(nextHex);
  let updatedCount = 0;

  for (const obj of Object.values(doc.objects)) {
    const matchesFill =
      obj.fill.globalSwatchId === swatchId ||
      (obj.fill.type === 'solid' && normalizeHex(obj.fill.color) === oldNorm);
    if (matchesFill) {
      obj.fill.color = nextNorm;
      obj.fill.globalSwatchId = swatchId;
      updatedCount++;
    }
    const matchesStroke =
      obj.stroke.globalSwatchId === swatchId ||
      (obj.stroke.type === 'solid' && normalizeHex(obj.stroke.color) === oldNorm);
    if (matchesStroke) {
      obj.stroke.color = nextNorm;
      obj.stroke.globalSwatchId = swatchId;
      updatedCount++;
    }
    obj.extraFills?.forEach((ef) => {
      if (ef.fill.globalSwatchId === swatchId || (ef.fill.type === 'solid' && normalizeHex(ef.fill.color) === oldNorm)) {
        ef.fill.color = nextNorm;
        ef.fill.globalSwatchId = swatchId;
      }
    });
    obj.extraStrokes?.forEach((es) => {
      if (es.stroke.globalSwatchId === swatchId || (es.stroke.type === 'solid' && normalizeHex(es.stroke.color) === oldNorm)) {
        es.stroke.color = nextNorm;
        es.stroke.globalSwatchId = swatchId;
      }
    });
  }
  return updatedCount;
}
