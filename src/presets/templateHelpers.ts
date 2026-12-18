import { createDefaultFill, createDefaultStroke, createNewDocument, createVectorObject } from '../engine/documentFactory';
import { normalizePathToOrigin, svgDToPathData } from '../engine/pathEngine';
import { GradientDef, UnitType, VectorDocument, VectorObject } from '../engine/types';

export type DesignTemplateCategory =
  | 'Visiting Card'
  | 'ID Card'
  | 'Leaflet & Flyer'
  | 'Brochure'
  | 'Booklet & Catalog'
  | 'Banner'
  | 'Certificate'
  | 'Invoice & Stationery'
  | 'Social Media & YouTube'
  | 'Poster & Invitation'
  | 'Logo, Packaging & Apparel'
  | 'UI/UX Wireframe'
  | 'Isometric Branding';

export interface DesignTemplate {
  id: string;
  name: string;
  category: DesignTemplateCategory;
  width: number;
  height: number;
  accentColor: string;
  description: string;
  tags?: string[];
  artboards?: number;
  build: () => VectorDocument;
}

export const NO_STROKE = createDefaultStroke({ type: 'none', width: 0 });
export const NO_FILL = createDefaultFill({ type: 'none' });

export function buildDocFromObjects(
  name: string,
  width: number,
  height: number,
  background: string,
  objsBuilder: (layerId: string) => VectorObject[],
  colorMode: 'RGB' | 'CMYK' = 'RGB',
  options?: { units?: UnitType; bleed?: number; extraGradients?: Record<string, GradientDef> }
): VectorDocument {
  const doc = createNewDocument({
    name,
    width,
    height,
    background,
    colorMode,
    units: options?.units ?? (colorMode === 'CMYK' ? 'mm' : 'px'),
    bleed: options?.bleed ?? (colorMode === 'CMYK' ? 9 : 0),
    starterContent: false,
  });
  if (options?.extraGradients) {
    Object.assign(doc.gradients, options.extraGradients);
  }
  const layer = doc.layers[0];
  const items = objsBuilder(layer.id);
  for (const obj of items) {
    doc.objects[obj.id] = obj;
    layer.objectIds.push(obj.id);
  }
  return doc;
}

export function buildMultiArtboardDoc(
  name: string,
  width: number,
  height: number,
  artboardSpecs: Array<{
    artboardName: string;
    background: string;
    buildObjects: (layerId: string, ox: number, oy: number) => VectorObject[];
  }>,
  colorMode: 'RGB' | 'CMYK' = 'CMYK',
  options?: { units?: UnitType; bleed?: number }
): VectorDocument {
  const doc = createNewDocument({
    name,
    width,
    height,
    background: artboardSpecs[0]?.background ?? '#FFFFFF',
    colorMode,
    units: options?.units ?? (colorMode === 'CMYK' ? 'mm' : 'px'),
    bleed: options?.bleed ?? (colorMode === 'CMYK' ? 9 : 0),
    artboardCount: artboardSpecs.length,
    starterContent: false,
  });
  const layer = doc.layers[0];
  artboardSpecs.forEach((spec, idx) => {
    const ab = doc.artboards[idx];
    if (!ab) return;
    ab.name = spec.artboardName;
    ab.background = spec.background;
    const items = spec.buildObjects(layer.id, ab.x, ab.y);
    for (const obj of items) {
      doc.objects[obj.id] = obj;
      layer.objectIds.push(obj.id);
    }
  });
  return doc;
}

export function createPathObjFromD(
  layerId: string,
  name: string,
  d: string,
  overrides: Partial<VectorObject> = {}
): VectorObject {
  const raw = svgDToPathData(d);
  const norm = normalizePathToOrigin(raw);
  return createVectorObject('path', layerId, {
    name,
    x: norm.offsetX,
    y: norm.offsetY,
    width: norm.width,
    height: norm.height,
    pathData: norm.normalized,
    ...overrides,
  });
}

export function vRect(
  lid: string,
  name: string,
  x: number,
  y: number,
  width: number,
  height: number,
  fillColor: string,
  extra: Partial<VectorObject> = {}
): VectorObject {
  return createVectorObject('rect', lid, {
    name,
    x,
    y,
    width,
    height,
    fill: createDefaultFill({ color: fillColor }),
    stroke: NO_STROKE,
    ...extra,
  });
}

export function vCircle(
  lid: string,
  name: string,
  x: number,
  y: number,
  size: number,
  fillColor: string,
  extra: Partial<VectorObject> = {}
): VectorObject {
  return createVectorObject('ellipse', lid, {
    name,
    x,
    y,
    width: size,
    height: size,
    fill: createDefaultFill({ color: fillColor }),
    stroke: NO_STROKE,
    ...extra,
  });
}

export function vText(
  lid: string,
  name: string,
  x: number,
  y: number,
  width: number,
  height: number,
  text: string,
  color: string,
  opts: {
    fontSize?: number;
    fontFamily?: string;
    fontWeight?: number;
    textAlign?: 'left' | 'center' | 'right';
    letterSpacing?: number;
    lineHeight?: number;
    opacity?: number;
  } = {}
): VectorObject {
  return createVectorObject('text', lid, {
    name,
    x,
    y,
    width,
    height,
    text,
    fontFamily: opts.fontFamily ?? 'Plus Jakarta Sans',
    fontSize: opts.fontSize ?? 20,
    fontWeight: opts.fontWeight ?? 600,
    textAlign: opts.textAlign ?? 'left',
    letterSpacing: opts.letterSpacing ?? 0,
    lineHeight: opts.lineHeight ?? 1.3,
    opacity: opts.opacity ?? 1,
    fill: createDefaultFill({ color }),
  });
}

export function vRule(
  lid: string,
  name: string,
  x: number,
  y: number,
  width: number,
  height: number,
  color: string,
  opacity = 1
): VectorObject {
  return vRect(lid, name, x, y, width, height, color, { opacity });
}

export function vBadge(
  lid: string,
  name: string,
  x: number,
  y: number,
  width: number,
  height: number,
  label: string,
  bgColor: string,
  textColor: string,
  opts: { fontSize?: number; radius?: number; fontFamily?: string; borderColor?: string } = {}
): VectorObject[] {
  const radius = opts.radius ?? Math.round(height / 2);
  const fz = opts.fontSize ?? Math.max(11, Math.round(height * 0.42));
  return [
    vRect(lid, `${name} Box`, x, y, width, height, bgColor, {
      rx: radius,
      ry: radius,
      stroke: opts.borderColor ? createDefaultStroke({ color: opts.borderColor, width: 1.5 }) : NO_STROKE,
    }),
    vText(lid, `${name} Text`, x, y + Math.round((height - fz * 1.2) / 2), width, Math.round(fz * 1.3), label, textColor, {
      fontSize: fz,
      fontWeight: 700,
      fontFamily: opts.fontFamily ?? 'JetBrains Mono',
      textAlign: 'center',
      letterSpacing: 1.2,
    }),
  ];
}

export function vQrMotif(
  lid: string,
  prefix: string,
  x: number,
  y: number,
  size: number,
  fgColor: string,
  bgColor = '#FFFFFF'
): VectorObject[] {
  const s = size;
  const pad = Math.round(s * 0.1);
  const inner = s - pad * 2;
  const cell = inner / 7;
  const out: VectorObject[] = [
    vRect(lid, `${prefix} Frame`, x, y, s, s, bgColor, {
      rx: Math.round(s * 0.08),
      ry: Math.round(s * 0.08),
      stroke: createDefaultStroke({ color: '#CBD5E1', width: 1.5 }),
    }),
  ];
  const finders: Array<[number, number]> = [
    [0, 0],
    [4, 0],
    [0, 4],
  ];
  finders.forEach(([cx, cy], idx) => {
    const fx = x + pad + cx * cell;
    const fy = y + pad + cy * cell;
    const fSize = cell * 3;
    out.push(
      vRect(lid, `${prefix} Finder ${idx + 1}`, fx, fy, fSize, fSize, fgColor, { rx: 2, ry: 2 }),
      vRect(lid, `${prefix} Finder Gap ${idx + 1}`, fx + cell * 0.45, fy + cell * 0.45, fSize - cell * 0.9, fSize - cell * 0.9, bgColor),
      vRect(lid, `${prefix} Finder Core ${idx + 1}`, fx + cell * 0.95, fy + cell * 0.95, fSize - cell * 1.9, fSize - cell * 1.9, fgColor)
    );
  });
  const bits: Array<[number, number]> = [
    [3, 1],
    [3, 3],
    [4, 3],
    [5, 4],
    [6, 3],
    [4, 5],
    [5, 6],
    [6, 6],
    [3, 5],
  ];
  bits.forEach(([bx, by], idx) => {
    out.push(
      vRect(lid, `${prefix} Bit ${idx + 1}`, x + pad + bx * cell, y + pad + by * cell, cell * 0.84, cell * 0.84, fgColor, {
        rx: 1,
        ry: 1,
      })
    );
  });
  return out;
}

export function vBarcodeMotif(
  lid: string,
  prefix: string,
  x: number,
  y: number,
  width: number,
  height: number,
  color: string
): VectorObject[] {
  const weights = [2, 1, 3, 1, 2, 2, 1, 3, 1, 1, 2, 3, 1, 2, 1, 2, 3, 1, 2];
  const totalUnits = weights.reduce((a, b) => a + b * 2, 0);
  const unitW = width / totalUnits;
  let cx = x;
  return weights.map((w, idx) => {
    const bw = Math.max(1.5, w * unitW);
    const bar = vRect(lid, `${prefix} Bar ${idx + 1}`, Math.round(cx), y, Math.round(bw * 10) / 10, height, color);
    cx += w * 2 * unitW;
    return bar;
  });
}

const ISO_COS30 = 0.8660254;
const ISO_SIN30 = 0.5;

export function isoPt(ox: number, oy: number, u: number, v: number, w = 0): [number, number] {
  return [
    Math.round((ox + (u - v) * ISO_COS30) * 100) / 100,
    Math.round((oy + (u + v) * ISO_SIN30 - w) * 100) / 100,
  ];
}

export function polyD(pts: Array<[number, number]>, closed = true): string {
  if (pts.length === 0) return '';
  const segs = pts.map(([x, y], idx) => `${idx === 0 ? 'M' : 'L'} ${x} ${y}`);
  if (closed) segs.push('Z');
  return segs.join(' ');
}

export function createIsoBoxFaces(
  layerId: string,
  prefix: string,
  ox: number,
  oy: number,
  u0: number,
  u1: number,
  v0: number,
  v1: number,
  w0: number,
  w1: number,
  colors: {
    top: Partial<VectorObject>;
    left: Partial<VectorObject>;
    right: Partial<VectorObject>;
  }
): VectorObject[] {
  const topPts = [isoPt(ox, oy, u0, v0, w1), isoPt(ox, oy, u1, v0, w1), isoPt(ox, oy, u1, v1, w1), isoPt(ox, oy, u0, v1, w1)];
  const leftPts = [isoPt(ox, oy, u0, v1, w1), isoPt(ox, oy, u1, v1, w1), isoPt(ox, oy, u1, v1, w0), isoPt(ox, oy, u0, v1, w0)];
  const rightPts = [isoPt(ox, oy, u1, v1, w1), isoPt(ox, oy, u1, v0, w1), isoPt(ox, oy, u1, v0, w0), isoPt(ox, oy, u1, v1, w0)];

  return [
    createPathObjFromD(layerId, `${prefix} Top`, polyD(topPts), colors.top),
    createPathObjFromD(layerId, `${prefix} Left`, polyD(leftPts), colors.left),
    createPathObjFromD(layerId, `${prefix} Right`, polyD(rightPts), colors.right),
  ];
}
