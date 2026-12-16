import { parseCssColorToHex, rgbToHex } from '../engine/colorEngine';
import { createDefaultFill, createDefaultStroke, createVectorObject, getSelectionBounds } from '../engine/documentFactory';
import { computePathBoundingBox, nextId, normalizePathToOrigin, svgDToPathData } from '../engine/pathEngine';
import { AnchorPoint, GradientDef, GradientStop, PathData, VectorDocument, VectorObject } from '../engine/types';

export function sanitizeSvgMarkup(rawSvg: string): string {
  return rawSvg
    .replace(/<script\b[\s\S]*?>[\s\S]*?<\/script>/gi, '')
    .replace(/<foreignObject\b[\s\S]*?>[\s\S]*?<\/foreignObject>/gi, '')
    .replace(/<iframe\b[\s\S]*?>[\s\S]*?<\/iframe>/gi, '')
    .replace(/<(?:object|embed|meta)\b[^>]*?(?:\/>|>[\s\S]*?<\/(?:object|embed|meta)>)/gi, '')
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/(?:href|xlink:href|src)\s*=\s*(?:"\s*(?:javascript|vbscript|data:text\/html)[^"]*"|'\s*(?:javascript|vbscript|data:text\/html)[^']*')/gi, '')
    .replace(/javascript:/gi, '')
    .replace(/vbscript:/gi, '')
    .replace(/expression\s*\(/gi, '');
}

function parseInlineStyle(styleStr: string | null): Record<string, string> {
  const map: Record<string, string> = {};
  if (!styleStr) return map;
  for (const decl of styleStr.split(';')) {
    const idx = decl.indexOf(':');
    if (idx === -1) continue;
    const prop = decl.slice(0, idx).trim().toLowerCase();
    const val = decl.slice(idx + 1).trim();
    if (prop && val) map[prop] = val;
  }
  return map;
}

function parseCssRules(svgEl: Element): Record<string, Record<string, string>> {
  const rules: Record<string, Record<string, string>> = {};
  const styleEls = svgEl.querySelectorAll('style');
  let cssText = '';
  styleEls.forEach((st) => {
    cssText += `${st.textContent || ''}\n`;
  });
  if (!cssText.trim()) return rules;
  const cleaned = cssText.replace(/\/\*[\s\S]*?\*\//g, '');
  const ruleRe = /([^{}]+)\{([^}]*)\}/g;
  let m: RegExpExecArray | null;
  while ((m = ruleRe.exec(cleaned)) !== null) {
    const selectors = m[1]
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const decls = parseInlineStyle(m[2]);
    if (Object.keys(decls).length === 0) continue;
    for (const sel of selectors) {
      const key = sel.toLowerCase().startsWith('.') || sel.startsWith('#') ? sel : sel.toLowerCase();
      rules[key] = { ...(rules[key] || {}), ...decls };
    }
  }
  return rules;
}

function resolveNodeStyleMap(
  node: Element,
  tag: string,
  cssRules: Record<string, Record<string, string>>
): Record<string, string> {
  const merged: Record<string, string> = {};
  if (cssRules[tag]) {
    Object.assign(merged, cssRules[tag]);
  }
  const classAttr = (node.getAttribute('class') || '').trim();
  if (classAttr) {
    for (const cls of classAttr.split(/\s+/)) {
      if (!cls) continue;
      if (cssRules[`.${cls}`]) Object.assign(merged, cssRules[`.${cls}`]);
      if (cssRules[`${tag}.${cls}`]) Object.assign(merged, cssRules[`${tag}.${cls}`]);
    }
  }
  const idAttr = node.getAttribute('id');
  if (idAttr && cssRules[`#${idAttr}`]) {
    Object.assign(merged, cssRules[`#${idAttr}`]);
  }
  Object.assign(merged, parseInlineStyle(node.getAttribute('style')));
  return merged;
}

type Matrix2D = [number, number, number, number, number, number];

function mulMat2D(m1: Matrix2D, m2: Matrix2D): Matrix2D {
  return [
    m1[0] * m2[0] + m1[2] * m2[1],
    m1[1] * m2[0] + m1[3] * m2[1],
    m1[0] * m2[2] + m1[2] * m2[3],
    m1[1] * m2[2] + m1[3] * m2[3],
    m1[0] * m2[4] + m1[2] * m2[5] + m1[4],
    m1[1] * m2[4] + m1[3] * m2[5] + m1[5],
  ];
}

function parseTransformAttr(transformStr: string | null): {
  tx: number;
  ty: number;
  rotation: number;
  scaleX: number;
  scaleY: number;
} {
  if (!transformStr) return { tx: 0, ty: 0, rotation: 0, scaleX: 1, scaleY: 1 };

  let mat: Matrix2D = [1, 0, 0, 1, 0, 0];
  const fnRe = /(matrix|translate|rotate|scale|skewx|skewy)\(\s*([^)]+)\)/gi;
  let m: RegExpExecArray | null;
  let matchedAny = false;

  while ((m = fnRe.exec(transformStr)) !== null) {
    matchedAny = true;
    const fn = m[1].toLowerCase();
    const nums = m[2]
      .trim()
      .split(/[\s,]+/)
      .map((n) => parseFloat(n))
      .filter((n) => Number.isFinite(n));

    if (fn === 'matrix' && nums.length >= 6) {
      mat = mulMat2D(mat, [nums[0], nums[1], nums[2], nums[3], nums[4], nums[5]]);
    } else if (fn === 'translate' && nums.length >= 1) {
      mat = mulMat2D(mat, [1, 0, 0, 1, nums[0], nums[1] ?? 0]);
    } else if (fn === 'scale' && nums.length >= 1) {
      const sx = nums[0];
      const sy = nums[1] ?? sx;
      mat = mulMat2D(mat, [sx, 0, 0, sy, 0, 0]);
    } else if (fn === 'rotate' && nums.length >= 1) {
      const rad = (nums[0] * Math.PI) / 180;
      const cos = Math.cos(rad);
      const sin = Math.sin(rad);
      if (nums.length >= 3) {
        const cx = nums[1];
        const cy = nums[2];
        mat = mulMat2D(mat, [1, 0, 0, 1, cx, cy]);
        mat = mulMat2D(mat, [cos, sin, -sin, cos, 0, 0]);
        mat = mulMat2D(mat, [1, 0, 0, 1, -cx, -cy]);
      } else {
        mat = mulMat2D(mat, [cos, sin, -sin, cos, 0, 0]);
      }
    } else if (fn === 'skewx' && nums.length >= 1) {
      const t = Math.tan((nums[0] * Math.PI) / 180);
      mat = mulMat2D(mat, [1, 0, t, 1, 0, 0]);
    } else if (fn === 'skewy' && nums.length >= 1) {
      const t = Math.tan((nums[0] * Math.PI) / 180);
      mat = mulMat2D(mat, [1, t, 0, 1, 0, 0]);
    }
  }

  if (!matchedAny) return { tx: 0, ty: 0, rotation: 0, scaleX: 1, scaleY: 1 };

  const [a, b, c, d, e, f] = mat;
  const sx = Math.hypot(a, b);
  const det = a * d - b * c;
  const sy = sx > 1e-6 ? det / sx : Math.hypot(c, d);
  const rawRot = (Math.atan2(b, a) * 180) / Math.PI;
  const rotation = Math.abs(rawRot) < 1e-6 ? 0 : Math.round(rawRot * 1000) / 1000;

  return {
    tx: Math.abs(e) < 1e-6 ? 0 : e,
    ty: Math.abs(f) < 1e-6 ? 0 : f,
    rotation,
    scaleX: Number.isFinite(sx) && sx > 1e-6 ? Math.round(sx * 10000) / 10000 : 1,
    scaleY: Number.isFinite(sy) && Math.abs(sy) > 1e-6 ? Math.round(sy * 10000) / 10000 : 1,
  };
}

function splitSvgSubpaths(d: string): PathData[] {
  const chunks = d
    .trim()
    .split(/(?=[Mm])/)
    .map((c) => c.trim())
    .filter(Boolean);
  if (chunks.length <= 1) {
    const single = svgDToPathData(d);
    return single.points.length >= 2 ? [single] : [];
  }

  const out: PathData[] = [];
  let prevX = 0;
  let prevY = 0;

  for (const chunk of chunks) {
    let rewritten = chunk;
    if (chunk.startsWith('m')) {
      const mTokens = chunk.slice(1).trim().match(/^([-+]?(?:\d*\.\d+|\d+\.?)(?:[eE][-+]?\d+)?)[,\s]+([-+]?(?:\d*\.\d+|\d+\.?)(?:[eE][-+]?\d+)?)(.*)$/s);
      if (mTokens) {
        const dx = parseFloat(mTokens[1]) || 0;
        const dy = parseFloat(mTokens[2]) || 0;
        const rest = (mTokens[3] || '').trim();
        const absX = prevX + dx;
        const absY = prevY + dy;
        const startsWithCmd = /^[a-zA-Z]/.test(rest);
        rewritten = rest
          ? `M ${absX} ${absY} ${startsWithCmd ? rest : `l ${rest}`}`
          : `M ${absX} ${absY}`;
      }
    }
    const pd = svgDToPathData(rewritten);
    if (pd.points.length >= 2) {
      out.push(pd);
      const refPt = pd.closed ? pd.points[0] : pd.points[pd.points.length - 1];
      prevX = refPt.x;
      prevY = refPt.y;
    } else if (pd.points.length === 1) {
      prevX = pd.points[0].x;
      prevY = pd.points[0].y;
    }
  }
  return out;
}

function parseSvgDefsGradients(svgEl: Element): {
  gradients: Record<string, GradientDef>;
  idMap: Record<string, string>;
} {
  const gradients: Record<string, GradientDef> = {};
  const idMap: Record<string, string> = {};
  const gradEls = svgEl.querySelectorAll('linearGradient, radialGradient');

  gradEls.forEach((gel) => {
    const rawId = gel.getAttribute('id');
    if (!rawId) return;
    const isRadial = gel.tagName.toLowerCase() === 'radialgradient';
    const stops: GradientStop[] = [];
    gel.querySelectorAll('stop').forEach((st, idx) => {
      const style = parseInlineStyle(st.getAttribute('style'));
      const rawOffset = (st.getAttribute('offset') || `${idx * 100}%`).trim();
      const offsetNum = rawOffset.endsWith('%')
        ? parseFloat(rawOffset) / 100
        : parseFloat(rawOffset);
      const stopColor = st.getAttribute('stop-color') || style['stop-color'] || '#38BDF8';
      const stopOpacity = parseFloat(st.getAttribute('stop-opacity') || style['stop-opacity'] || '1');
      stops.push({
        id: nextId('gst'),
        offset: Number.isFinite(offsetNum) ? Math.max(0, Math.min(1, offsetNum)) : idx === 0 ? 0 : 1,
        color: parseCssColorToHex(stopColor),
        opacity: Number.isFinite(stopOpacity) ? stopOpacity : 1,
      });
    });

    if (stops.length === 0) {
      stops.push({ id: nextId('gst'), offset: 0, color: '#38BDF8', opacity: 1 });
      stops.push({ id: nextId('gst'), offset: 1, color: '#6366F1', opacity: 1 });
    }

    const mappedId = `grad_imp_${rawId.replace(/[^a-zA-Z0-9_-]/g, '_')}`;
    idMap[rawId] = mappedId;

    if (isRadial) {
      gradients[mappedId] = {
        id: mappedId,
        name: rawId,
        type: 'radial',
        angle: 0,
        cx: parseFloat(gel.getAttribute('cx') || '0.5') || 0.5,
        cy: parseFloat(gel.getAttribute('cy') || '0.5') || 0.5,
        r: parseFloat(gel.getAttribute('r') || '0.6') || 0.6,
        stops,
      };
    } else {
      const x1 = parseFloat(gel.getAttribute('x1') || '0');
      const y1 = parseFloat(gel.getAttribute('y1') || '0');
      const x2 = parseFloat(gel.getAttribute('x2') || '100');
      const y2 = parseFloat(gel.getAttribute('y2') || '0');
      const angle = Math.round(((Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI + 360) % 360);
      gradients[mappedId] = {
        id: mappedId,
        name: rawId,
        type: 'linear',
        angle: Number.isFinite(angle) ? angle : 0,
        stops,
      };
    }
  });

  return { gradients, idMap };
}

export interface SvgImportPackage {
  objects: VectorObject[];
  rootIds: string[];
  gradients: Record<string, GradientDef>;
}

export function importSvgPackage(rawSvg: string, layerId: string): SvgImportPackage {
  const safeSvg = sanitizeSvgMarkup(rawSvg);
  const parser = new DOMParser();
  const doc = parser.parseFromString(safeSvg, 'image/svg+xml');
  const svgEl = doc.querySelector('svg');
  if (!svgEl) {
    throw new Error('Invalid SVG file: missing <svg> root element.');
  }

  const { gradients, idMap } = parseSvgDefsGradients(svgEl);
  const cssRules = parseCssRules(svgEl);
  const elementsById: Record<string, Element> = {};
  const clipPathById: Record<string, Element> = {};

  const indexTree = (el: Element) => {
    const id = el.getAttribute('id');
    const tag = el.tagName.toLowerCase();
    if (id) {
      elementsById[id] = el;
      if (tag === 'clippath') {
        clipPathById[id] = el;
      }
    }
    for (const ch of Array.from(el.children)) {
      indexTree(ch);
    }
  };
  indexTree(svgEl);

  const allObjects: VectorObject[] = [];
  const rootIds: string[] = [];

  const getAttrOrStyle = (
    el: Element,
    styleMap: Record<string, string>,
    name: string,
    inherited?: string | null
  ): string | null => {
    return styleMap[name] ?? el.getAttribute(name) ?? inherited ?? null;
  };

  const parsePaint = (attrVal: string | null, fallbackColor: string, defaultNone = false) => {
    if (!attrVal) {
      return defaultNone ? { type: 'none' as const, color: fallbackColor } : { type: 'solid' as const, color: fallbackColor };
    }
    if (attrVal === 'none' || attrVal === 'transparent') {
      return { type: 'none' as const, color: fallbackColor };
    }
    const urlMatch = attrVal.match(/url\(\s*#([^)\s'"]+)\s*\)/i);
    if (urlMatch) {
      const mapped = idMap[urlMatch[1]];
      if (mapped && gradients[mapped]) {
        return {
          type: 'gradient' as const,
          color: gradients[mapped].stops[0]?.color ?? fallbackColor,
          gradientId: mapped,
        };
      }
      return { type: 'solid' as const, color: fallbackColor };
    }
    return { type: 'solid' as const, color: parseCssColorToHex(attrVal) };
  };

  const numAttr = (el: Element, styleMap: Record<string, string>, attr: string, fallback = 0) => {
    const raw = styleMap[attr] ?? el.getAttribute(attr) ?? '';
    const v = parseFloat(raw);
    return Number.isFinite(v) ? v : fallback;
  };

  interface InheritedCtx {
    offsetX: number;
    offsetY: number;
    fillAttr: string | null;
    strokeAttr: string | null;
    strokeWidth: string | null;
    useStack: Set<string>;
  }

  const parseClipShapeElement = (clipEl: Element, targetBounds: { x: number; y: number; width: number; height: number }): VectorObject | null => {
    const units = (clipEl.getAttribute('clipPathUnits') || 'userSpaceOnUse').toLowerCase();
    const isBBox = units === 'objectboundingbox';
    const shapeChild = Array.from(clipEl.children).find((c) => {
      const t = c.tagName.toLowerCase();
      return t === 'rect' || t === 'circle' || t === 'ellipse' || t === 'polygon' || t === 'path';
    });
    if (!shapeChild) return null;

    const cTag = shapeChild.tagName.toLowerCase();
    const cStyle = resolveNodeStyleMap(shapeChild, cTag, cssRules);
    const cTr = parseTransformAttr(shapeChild.getAttribute('transform'));
    const noFill = createDefaultFill({ type: 'none' });
    const noStroke = createDefaultStroke({ type: 'none', width: 0 });

    const scaleXVal = (v: number) => (isBBox ? targetBounds.x + v * targetBounds.width : v + cTr.tx);
    const scaleYVal = (v: number) => (isBBox ? targetBounds.y + v * targetBounds.height : v + cTr.ty);
    const scaleWVal = (v: number) => (isBBox ? v * targetBounds.width : v);
    const scaleHVal = (v: number) => (isBBox ? v * targetBounds.height : v);

    if (cTag === 'rect') {
      return createVectorObject('rect', layerId, {
        name: 'Clip Mask',
        x: scaleXVal(numAttr(shapeChild, cStyle, 'x', 0)),
        y: scaleYVal(numAttr(shapeChild, cStyle, 'y', 0)),
        width: Math.max(1, scaleWVal(numAttr(shapeChild, cStyle, 'width', isBBox ? 1 : targetBounds.width))),
        height: Math.max(1, scaleHVal(numAttr(shapeChild, cStyle, 'height', isBBox ? 1 : targetBounds.height))),
        rx: scaleWVal(numAttr(shapeChild, cStyle, 'rx', 0)),
        ry: scaleHVal(numAttr(shapeChild, cStyle, 'ry', 0)),
        rotation: cTr.rotation,
        fill: noFill,
        stroke: noStroke,
      });
    }
    if (cTag === 'circle') {
      const r = Math.max(1, scaleWVal(numAttr(shapeChild, cStyle, 'r', isBBox ? 0.5 : 40)));
      const cx = scaleXVal(numAttr(shapeChild, cStyle, 'cx', isBBox ? 0.5 : 0));
      const cy = scaleYVal(numAttr(shapeChild, cStyle, 'cy', isBBox ? 0.5 : 0));
      return createVectorObject('ellipse', layerId, {
        name: 'Clip Mask',
        x: cx - r,
        y: cy - r,
        width: r * 2,
        height: r * 2,
        rotation: cTr.rotation,
        fill: noFill,
        stroke: noStroke,
      });
    }
    if (cTag === 'ellipse') {
      const rx = Math.max(1, scaleWVal(numAttr(shapeChild, cStyle, 'rx', isBBox ? 0.5 : 50)));
      const ry = Math.max(1, scaleHVal(numAttr(shapeChild, cStyle, 'ry', isBBox ? 0.5 : 40)));
      const cx = scaleXVal(numAttr(shapeChild, cStyle, 'cx', isBBox ? 0.5 : 0));
      const cy = scaleYVal(numAttr(shapeChild, cStyle, 'cy', isBBox ? 0.5 : 0));
      return createVectorObject('ellipse', layerId, {
        name: 'Clip Mask',
        x: cx - rx,
        y: cy - ry,
        width: rx * 2,
        height: ry * 2,
        rotation: cTr.rotation,
        fill: noFill,
        stroke: noStroke,
      });
    }
    if (cTag === 'polygon') {
      const ptsRaw = (shapeChild.getAttribute('points') || '').trim().split(/[\s,]+/).map(Number).filter(Number.isFinite);
      const pts: AnchorPoint[] = [];
      for (let i = 0; i + 1 < ptsRaw.length; i += 2) {
        pts.push({ id: nextId(), x: scaleXVal(ptsRaw[i]), y: scaleYVal(ptsRaw[i + 1]), pointType: 'corner' });
      }
      if (pts.length >= 2) {
        const norm = normalizePathToOrigin({ closed: true, points: pts });
        return createVectorObject('path', layerId, {
          name: 'Clip Mask',
          x: norm.offsetX,
          y: norm.offsetY,
          width: norm.width,
          height: norm.height,
          pathData: norm.normalized,
          rotation: cTr.rotation,
          fill: noFill,
          stroke: noStroke,
        });
      }
    }
    if (cTag === 'path') {
      const pd = svgDToPathData(shapeChild.getAttribute('d') || '');
      if (pd.points.length >= 2) {
        const mappedPts = isBBox
          ? pd.points.map((pt) => ({
              ...pt,
              x: targetBounds.x + pt.x * targetBounds.width,
              y: targetBounds.y + pt.y * targetBounds.height,
              inHandle: pt.inHandle
                ? { dx: pt.inHandle.dx * targetBounds.width, dy: pt.inHandle.dy * targetBounds.height }
                : undefined,
              outHandle: pt.outHandle
                ? { dx: pt.outHandle.dx * targetBounds.width, dy: pt.outHandle.dy * targetBounds.height }
                : undefined,
            }))
          : pd.points;
        const norm = normalizePathToOrigin({ closed: pd.closed, points: mappedPts });
        return createVectorObject('path', layerId, {
          name: 'Clip Mask',
          x: norm.offsetX + (isBBox ? 0 : cTr.tx),
          y: norm.offsetY + (isBBox ? 0 : cTr.ty),
          width: norm.width,
          height: norm.height,
          pathData: norm.normalized,
          rotation: cTr.rotation,
          fill: noFill,
          stroke: noStroke,
        });
      }
    }
    return null;
  };

  const maybeWrapClipPath = (
    node: Element,
    styleMap: Record<string, string>,
    obj: VectorObject,
    parentGroupId: string | null
  ): VectorObject => {
    const clipAttr = styleMap['clip-path'] ?? node.getAttribute('clip-path') ?? '';
    const m = clipAttr.match(/url\(\s*#([^)\s'"]+)\s*\)/i);
    if (!m) return obj;
    const clipEl = clipPathById[m[1]];
    if (!clipEl) return obj;
    const maskObj = parseClipShapeElement(clipEl, { x: obj.x, y: obj.y, width: obj.width, height: obj.height });
    if (!maskObj) return obj;

    const bounds = getSelectionBounds([obj, maskObj]) ?? { x: obj.x, y: obj.y, width: obj.width, height: obj.height };
    const clipGroupId = nextId('clip');
    obj.x = Math.round((obj.x - bounds.x) * 100) / 100;
    obj.y = Math.round((obj.y - bounds.y) * 100) / 100;
    obj.parentId = clipGroupId;
    maskObj.x = Math.round((maskObj.x - bounds.x) * 100) / 100;
    maskObj.y = Math.round((maskObj.y - bounds.y) * 100) / 100;
    maskObj.parentId = clipGroupId;

    const clipGroup = createVectorObject('group', layerId, {
      id: clipGroupId,
      name: `${obj.name} (Clipped)`,
      x: bounds.x,
      y: bounds.y,
      width: Math.max(1, bounds.width),
      height: Math.max(1, bounds.height),
      isClippingMask: true,
      fill: createDefaultFill({ type: 'none' }),
      stroke: createDefaultStroke({ type: 'none', width: 0 }),
      childrenIds: [obj.id, maskObj.id],
      parentId: parentGroupId,
    });
    allObjects.push(maskObj, clipGroup);
    return clipGroup;
  };

  const walk = (
    node: Element,
    parentGroupId: string | null,
    ctx: InheritedCtx,
    allowSymbol = false
  ): VectorObject | null => {
    const tag = node.tagName.toLowerCase();
    if (
      tag === 'defs' ||
      tag === 'title' ||
      tag === 'desc' ||
      tag === 'metadata' ||
      tag === 'style' ||
      tag === 'clippath' ||
      tag === 'lineargradient' ||
      tag === 'radialgradient' ||
      (tag === 'symbol' && !allowSymbol)
    ) {
      return null;
    }

    const styleMap = resolveNodeStyleMap(node, tag, cssRules);
    const tr = parseTransformAttr(node.getAttribute('transform'));
    const nextCtx: InheritedCtx = {
      offsetX: ctx.offsetX + tr.tx,
      offsetY: ctx.offsetY + tr.ty,
      fillAttr: getAttrOrStyle(node, styleMap, 'fill', ctx.fillAttr),
      strokeAttr: getAttrOrStyle(node, styleMap, 'stroke', ctx.strokeAttr),
      strokeWidth: getAttrOrStyle(node, styleMap, 'stroke-width', ctx.strokeWidth),
      useStack: ctx.useStack,
    };

    if (tag === 'use') {
      const refRaw = node.getAttribute('href') || node.getAttribute('xlink:href') || '';
      const refId = refRaw.replace(/^#/, '').trim();
      if (!refId || ctx.useStack.has(refId) || ctx.useStack.size >= 16) return null;
      const targetEl = elementsById[refId];
      if (!targetEl) return null;

      const ux = numAttr(node, styleMap, 'x', 0);
      const uy = numAttr(node, styleMap, 'y', 0);
      const nextStack = new Set(ctx.useStack);
      nextStack.add(refId);

      const useCtx: InheritedCtx = {
        ...nextCtx,
        offsetX: nextCtx.offsetX + ux,
        offsetY: nextCtx.offsetY + uy,
        useStack: nextStack,
      };
      const cloned = walk(targetEl, parentGroupId, useCtx, true);
      if (cloned) {
        if (tr.rotation) cloned.rotation = (cloned.rotation + tr.rotation) % 360;
        if (tr.scaleX !== 1) cloned.scaleX *= tr.scaleX;
        if (tr.scaleY !== 1) cloned.scaleY *= tr.scaleY;
        const opacityOverride = numAttr(node, styleMap, 'opacity', -1);
        if (opacityOverride >= 0) cloned.opacity *= opacityOverride;
      }
      return cloned;
    }

    const fill = parsePaint(nextCtx.fillAttr, '#0F172A', false);
    const strokePaint = parsePaint(nextCtx.strokeAttr, '#0F172A', true);
    const sw = parseFloat(nextCtx.strokeWidth ?? '');
    const strokeWidth = Number.isFinite(sw) ? sw : strokePaint.type !== 'none' ? 1 : 0;
    const opacity = numAttr(node, styleMap, 'opacity', 1);
    const stroke = createDefaultStroke({
      type: strokePaint.type,
      color: strokePaint.color,
      width: strokeWidth,
    });

    if (tag === 'g' || tag === 'svg' || (tag === 'symbol' && allowSymbol)) {
      const groupId = nextId('grp');
      const directChildren: VectorObject[] = [];
      for (const childEl of Array.from(node.children)) {
        const childObj = walk(childEl, groupId, nextCtx, false);
        if (childObj) {
          directChildren.push(childObj);
        }
      }
      if (directChildren.length === 0) return null;

      if (tag === 'g' || (tag === 'symbol' && allowSymbol)) {
        const bounds = getSelectionBounds(directChildren) ?? { x: 0, y: 0, width: 100, height: 100 };
        for (const child of directChildren) {
          child.x = Math.round(child.x - bounds.x);
          child.y = Math.round(child.y - bounds.y);
        }
        const groupObj = createVectorObject('group', layerId, {
          id: groupId,
          name: node.getAttribute('id') || (tag === 'symbol' ? 'SVG Symbol' : 'SVG Group'),
          x: bounds.x,
          y: bounds.y,
          width: bounds.width,
          height: bounds.height,
          rotation: tr.rotation,
          scaleX: tr.scaleX,
          scaleY: tr.scaleY,
          opacity,
          fill: createDefaultFill({ type: 'none' }),
          stroke: createDefaultStroke({ type: 'none', width: 0 }),
          childrenIds: directChildren.map((c) => c.id),
          parentId: parentGroupId,
        });
        allObjects.push(groupObj);
        const finalGroup = maybeWrapClipPath(node, styleMap, groupObj, parentGroupId);
        if (!parentGroupId) rootIds.push(finalGroup.id);
        return finalGroup;
      }
      return null;
    }

    let created: VectorObject | null = null;

    if (tag === 'rect') {
      created = createVectorObject('rect', layerId, {
        name: node.getAttribute('id') || 'Imported Rect',
        x: numAttr(node, styleMap, 'x') + nextCtx.offsetX,
        y: numAttr(node, styleMap, 'y') + nextCtx.offsetY,
        width: Math.max(1, numAttr(node, styleMap, 'width', 100)),
        height: Math.max(1, numAttr(node, styleMap, 'height', 100)),
        rx: numAttr(node, styleMap, 'rx', 0),
        ry: numAttr(node, styleMap, 'ry', 0),
        rotation: tr.rotation,
        scaleX: tr.scaleX,
        scaleY: tr.scaleY,
        fill,
        stroke,
        opacity,
        parentId: parentGroupId,
      });
    } else if (tag === 'circle') {
      const r = Math.max(1, numAttr(node, styleMap, 'r', 40));
      const cx = numAttr(node, styleMap, 'cx') + nextCtx.offsetX;
      const cy = numAttr(node, styleMap, 'cy') + nextCtx.offsetY;
      created = createVectorObject('ellipse', layerId, {
        name: node.getAttribute('id') || 'Imported Circle',
        x: cx - r,
        y: cy - r,
        width: r * 2,
        height: r * 2,
        rotation: tr.rotation,
        scaleX: tr.scaleX,
        scaleY: tr.scaleY,
        fill,
        stroke,
        opacity,
        parentId: parentGroupId,
      });
    } else if (tag === 'ellipse') {
      const rx = Math.max(1, numAttr(node, styleMap, 'rx', 50));
      const ry = Math.max(1, numAttr(node, styleMap, 'ry', 40));
      const cx = numAttr(node, styleMap, 'cx') + nextCtx.offsetX;
      const cy = numAttr(node, styleMap, 'cy') + nextCtx.offsetY;
      created = createVectorObject('ellipse', layerId, {
        name: node.getAttribute('id') || 'Imported Ellipse',
        x: cx - rx,
        y: cy - ry,
        width: rx * 2,
        height: ry * 2,
        rotation: tr.rotation,
        scaleX: tr.scaleX,
        scaleY: tr.scaleY,
        fill,
        stroke,
        opacity,
        parentId: parentGroupId,
      });
    } else if (tag === 'line') {
      const x1 = numAttr(node, styleMap, 'x1') + nextCtx.offsetX;
      const y1 = numAttr(node, styleMap, 'y1') + nextCtx.offsetY;
      const x2 = numAttr(node, styleMap, 'x2') + nextCtx.offsetX;
      const y2 = numAttr(node, styleMap, 'y2') + nextCtx.offsetY;
      const norm = normalizePathToOrigin({
        closed: false,
        points: [
          { id: nextId(), x: x1, y: y1, pointType: 'corner' },
          { id: nextId(), x: x2, y: y2, pointType: 'corner' },
        ],
      });
      created = createVectorObject('path', layerId, {
        name: node.getAttribute('id') || 'Imported Line',
        x: norm.offsetX,
        y: norm.offsetY,
        width: norm.width,
        height: norm.height,
        pathData: norm.normalized,
        fill: createDefaultFill({ type: 'none' }),
        stroke: stroke.type === 'none' ? createDefaultStroke({ color: '#0F172A', width: 2 }) : stroke,
        opacity,
        parentId: parentGroupId,
      });
    } else if (tag === 'polygon' || tag === 'polyline') {
      const ptsRaw = (node.getAttribute('points') || '').trim().split(/[\s,]+/).map(Number).filter(Number.isFinite);
      const pts: AnchorPoint[] = [];
      for (let i = 0; i + 1 < ptsRaw.length; i += 2) {
        pts.push({
          id: nextId(),
          x: ptsRaw[i] + nextCtx.offsetX,
          y: ptsRaw[i + 1] + nextCtx.offsetY,
          pointType: 'corner',
        });
      }
      if (pts.length >= 2) {
        const norm = normalizePathToOrigin({ closed: tag === 'polygon', points: pts });
        created = createVectorObject('path', layerId, {
          name: node.getAttribute('id') || 'Imported Polygon',
          x: norm.offsetX,
          y: norm.offsetY,
          width: norm.width,
          height: norm.height,
          pathData: norm.normalized,
          rotation: tr.rotation,
          scaleX: tr.scaleX,
          scaleY: tr.scaleY,
          fill: tag === 'polyline' ? createDefaultFill({ type: 'none' }) : fill,
          stroke,
          opacity,
          parentId: parentGroupId,
        });
      }
    } else if (tag === 'path') {
      const d = node.getAttribute('d') || '';
      const subpaths = splitSvgSubpaths(d);
      if (subpaths.length > 1) {
        const allPts = subpaths.flatMap((sp) => sp.points);
        const bbox = computePathBoundingBox(allPts);
        const shiftedSubs = subpaths.map((sp) => ({
          ...sp,
          points: sp.points.map((pt) => ({
            ...pt,
            x: Math.round((pt.x - bbox.x) * 100) / 100,
            y: Math.round((pt.y - bbox.y) * 100) / 100,
          })),
        }));
        created = createVectorObject('path', layerId, {
          name: node.getAttribute('id') || 'Imported Compound Path',
          x: bbox.x + nextCtx.offsetX,
          y: bbox.y + nextCtx.offsetY,
          width: Math.max(1, bbox.width),
          height: Math.max(1, bbox.height),
          pathData: shiftedSubs[0],
          compoundPaths: shiftedSubs,
          isCompoundPath: true,
          rotation: tr.rotation,
          scaleX: tr.scaleX,
          scaleY: tr.scaleY,
          fill,
          stroke,
          opacity,
          parentId: parentGroupId,
        });
      } else if (subpaths.length === 1) {
        const norm = normalizePathToOrigin(subpaths[0]);
        created = createVectorObject('path', layerId, {
          name: node.getAttribute('id') || 'Imported Path',
          x: norm.offsetX + nextCtx.offsetX,
          y: norm.offsetY + nextCtx.offsetY,
          width: norm.width,
          height: norm.height,
          pathData: norm.normalized,
          rotation: tr.rotation,
          scaleX: tr.scaleX,
          scaleY: tr.scaleY,
          fill,
          stroke,
          opacity,
          parentId: parentGroupId,
        });
      }
    } else if (tag === 'text') {
      const content = (node.textContent || '').trim();
      if (content) {
        const fs = numAttr(node, styleMap, 'font-size', 24);
        const famRaw = styleMap['font-family'] || node.getAttribute('font-family') || 'Plus Jakarta Sans';
        created = createVectorObject('text', layerId, {
          name: node.getAttribute('id') || 'Imported Text',
          x: numAttr(node, styleMap, 'x', 40) + nextCtx.offsetX,
          y: Math.max(0, numAttr(node, styleMap, 'y', 60) - fs + nextCtx.offsetY),
          width: Math.max(120, content.length * fs * 0.6),
          height: fs * 1.4,
          text: content,
          fontSize: fs,
          fontFamily: famRaw.replace(/['"]/g, '').split(',')[0] || 'Plus Jakarta Sans',
          fill,
          stroke,
          opacity,
          parentId: parentGroupId,
        });
      }
    }

    if (created) {
      allObjects.push(created);
      const finalObj = maybeWrapClipPath(node, styleMap, created, parentGroupId);
      if (!parentGroupId) rootIds.push(finalObj.id);
      return finalObj;
    }

    return null;
  };

  for (const child of Array.from(svgEl.children)) {
    walk(child, null, {
      offsetX: 0,
      offsetY: 0,
      fillAttr: null,
      strokeAttr: null,
      strokeWidth: null,
      useStack: new Set<string>(),
    });
  }

  return { objects: allObjects, rootIds, gradients };
}

export function importSvgToObjects(rawSvg: string, layerId: string): VectorObject[] {
  return importSvgPackage(rawSvg, layerId).objects;
}

function parsePdfRgbArgs(args: unknown[]): string {
  if (typeof args[0] === 'string') {
    return parseCssColorToHex(args[0]);
  }
  let r = 0;
  let g = 0;
  let b = 0;
  if (args[0] && (Array.isArray(args[0]) || ArrayBuffer.isView(args[0]))) {
    const arr = Array.from(args[0] as ArrayLike<number>);
    r = Number(arr[0] ?? 0);
    g = Number(arr[1] ?? 0);
    b = Number(arr[2] ?? 0);
  } else if (args.length >= 3) {
    r = Number(args[0] ?? 0);
    g = Number(args[1] ?? 0);
    b = Number(args[2] ?? 0);
  }
  // PDF operators often emit normalized 0..1 floats when not using Uint8ClampedArray
  const isNormalized = (r > 0 && r < 1) || (g > 0 && g < 1) || (b > 0 && b < 1);
  if (isNormalized) {
    r *= 255;
    g *= 255;
    b *= 255;
  }
  return rgbToHex({ r: Math.round(r), g: Math.round(g), b: Math.round(b) });
}

/**
 * Detects lossless embedded Vector Master project payload inside exported .ai / PDF streams.
 */
export function extractEmbeddedVmpFromAiBuffer(arrayBuffer: ArrayBuffer): VectorDocument | null {
  try {
    const bytes = new Uint8Array(arrayBuffer);
    const headLen = Math.min(bytes.length, 4_000_000);
    let headStr = '';
    for (let i = 0; i < headLen; i++) {
      headStr += String.fromCharCode(bytes[i]);
    }
    const marker = '%VM_DOC_B64:';
    const startIdx = headStr.indexOf(marker);
    if (startIdx === -1) return null;
    const after = headStr.slice(startIdx + marker.length);
    const endIdx = after.search(/[\r\n]/);
    const b64 = (endIdx === -1 ? after : after.slice(0, endIdx)).trim();
    if (!b64) return null;
    let decodedBytes: Uint8Array;
    if (typeof atob === 'function') {
      const bin = atob(b64);
      decodedBytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) decodedBytes[i] = bin.charCodeAt(i);
    } else {
      decodedBytes = new Uint8Array(Buffer.from(b64, 'base64'));
    }
    const jsonStr = new TextDecoder().decode(decodedBytes);
    return validateVmpProject(jsonStr);
  } catch {
    return null;
  }
}

/**
 * Extract real vector paths (lines, rectangles, cubic Beziers, fill & stroke)
 * from a PDF ArrayBuffer using pdfjs-dist operator lists.
 */
export async function importPdfToObjects(arrayBuffer: ArrayBuffer, layerId: string): Promise<VectorObject[]> {
  const pdfjsLib = await import('pdfjs-dist');
  const OPS = pdfjsLib.OPS;

  try {
    if (typeof window !== 'undefined' && !pdfjsLib.GlobalWorkerOptions.workerSrc) {
      pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
        'pdfjs-dist/build/pdf.worker.min.mjs',
        import.meta.url
      ).toString();
    }
  } catch {
    // Allow fallback when bundled or running in headless env
  }

  let pdf;
  try {
    const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(arrayBuffer) });
    pdf = await loadingTask.promise;
  } catch {
    const fallbackTask = pdfjsLib.getDocument({ data: new Uint8Array(arrayBuffer), disableWorker: true } as Parameters<
      typeof pdfjsLib.getDocument
    >[0]);
    pdf = await fallbackTask.promise;
  }
  const results: VectorObject[] = [];
  const maxPages = Math.min(pdf.numPages, 5);
  let yPageOffset = 0;

  type Matrix6 = [number, number, number, number, number, number];
  const mulMat = (m1: Matrix6, m2: Matrix6): Matrix6 => [
    m1[0] * m2[0] + m1[2] * m2[1],
    m1[1] * m2[0] + m1[3] * m2[1],
    m1[0] * m2[2] + m1[2] * m2[3],
    m1[1] * m2[2] + m1[3] * m2[3],
    m1[0] * m2[4] + m1[2] * m2[5] + m1[4],
    m1[1] * m2[4] + m1[3] * m2[5] + m1[5],
  ];

  const applyPt = (m: Matrix6, x: number, y: number, pageH: number) => {
    const px = m[0] * x + m[2] * y + m[4];
    const py = m[1] * x + m[3] * y + m[5];
    return { x: px, y: pageH - py + yPageOffset };
  };

  for (let pageNum = 1; pageNum <= maxPages; pageNum++) {
    const page = await pdf.getPage(pageNum);
    const viewport = page.getViewport({ scale: 1 });
    const pageH = viewport.height;
    const opList = await page.getOperatorList();

    let ctm: Matrix6 = [1, 0, 0, 1, 0, 0];
    let fillHex = '#0F172A';
    let strokeHex = '#0F172A';
    let lineWidth = 1;
    const stack: Array<{ ctm: Matrix6; fillHex: string; strokeHex: string; lineWidth: number }> = [];
    let currentPts: AnchorPoint[] = [];
    let closed = false;

    const flushPath = (doFill: boolean, doStroke: boolean) => {
      if (currentPts.length >= 2) {
        const norm = normalizePathToOrigin({ closed, points: currentPts });
        results.push(
          createVectorObject('path', layerId, {
            name: `PDF Path ${results.length + 1}`,
            x: norm.offsetX,
            y: norm.offsetY,
            width: norm.width,
            height: norm.height,
            pathData: norm.normalized,
            fill: doFill ? createDefaultFill({ color: fillHex }) : createDefaultFill({ type: 'none' }),
            stroke: doStroke
              ? createDefaultStroke({ color: strokeHex, width: Math.max(1, lineWidth) })
              : createDefaultStroke({ type: 'none', width: 0 }),
          })
        );
      }
      currentPts = [];
      closed = false;
    };

    const runPathCommand = (cmd: number, args: number[], idxRef: { i: number }) => {
      if (cmd === OPS.moveTo) {
        const p = applyPt(ctm, args[idxRef.i], args[idxRef.i + 1], pageH);
        idxRef.i += 2;
        currentPts = [{ id: nextId(), x: p.x, y: p.y, pointType: 'corner' }];
        closed = false;
      } else if (cmd === OPS.lineTo) {
        const p = applyPt(ctm, args[idxRef.i], args[idxRef.i + 1], pageH);
        idxRef.i += 2;
        currentPts.push({ id: nextId(), x: p.x, y: p.y, pointType: 'corner' });
      } else if (cmd === OPS.curveTo) {
        const c1 = applyPt(ctm, args[idxRef.i], args[idxRef.i + 1], pageH);
        const c2 = applyPt(ctm, args[idxRef.i + 2], args[idxRef.i + 3], pageH);
        const end = applyPt(ctm, args[idxRef.i + 4], args[idxRef.i + 5], pageH);
        idxRef.i += 6;
        const prev = currentPts[currentPts.length - 1];
        if (prev) prev.outHandle = { dx: c1.x - prev.x, dy: c1.y - prev.y };
        currentPts.push({
          id: nextId(),
          x: end.x,
          y: end.y,
          inHandle: { dx: c2.x - end.x, dy: c2.y - end.y },
          pointType: 'smooth',
        });
      } else if (cmd === OPS.curveTo2 || cmd === OPS.curveTo3) {
        const c = applyPt(ctm, args[idxRef.i], args[idxRef.i + 1], pageH);
        const end = applyPt(ctm, args[idxRef.i + 2], args[idxRef.i + 3], pageH);
        idxRef.i += 4;
        const prev = currentPts[currentPts.length - 1];
        if (prev) prev.outHandle = { dx: c.x - prev.x, dy: c.y - prev.y };
        currentPts.push({
          id: nextId(),
          x: end.x,
          y: end.y,
          inHandle: { dx: c.x - end.x, dy: c.y - end.y },
          pointType: 'smooth',
        });
      } else if (cmd === OPS.rectangle) {
        const rx = args[idxRef.i];
        const ry = args[idxRef.i + 1];
        const rw = args[idxRef.i + 2];
        const rh = args[idxRef.i + 3];
        idxRef.i += 4;
        const p1 = applyPt(ctm, rx, ry, pageH);
        const p2 = applyPt(ctm, rx + rw, ry, pageH);
        const p3 = applyPt(ctm, rx + rw, ry + rh, pageH);
        const p4 = applyPt(ctm, rx, ry + rh, pageH);
        currentPts = [
          { id: nextId(), x: p1.x, y: p1.y, pointType: 'corner' },
          { id: nextId(), x: p2.x, y: p2.y, pointType: 'corner' },
          { id: nextId(), x: p3.x, y: p3.y, pointType: 'corner' },
          { id: nextId(), x: p4.x, y: p4.y, pointType: 'corner' },
        ];
        closed = true;
      } else if (cmd === OPS.closePath) {
        closed = true;
      }
    };

    for (let k = 0; k < opList.fnArray.length; k++) {
      const fn = opList.fnArray[k];
      const args = opList.argsArray[k] || [];

      if (fn === OPS.save) {
        stack.push({ ctm: [...ctm] as Matrix6, fillHex, strokeHex, lineWidth });
      } else if (fn === OPS.restore) {
        const prev = stack.pop();
        if (prev) {
          ctm = prev.ctm;
          fillHex = prev.fillHex;
          strokeHex = prev.strokeHex;
          lineWidth = prev.lineWidth;
        }
      } else if (fn === OPS.transform && args.length >= 6) {
        ctm = mulMat(ctm, [args[0], args[1], args[2], args[3], args[4], args[5]]);
      } else if (fn === OPS.setLineWidth) {
        lineWidth = Number(args[0]) || 1;
      } else if (fn === OPS.setFillRGBColor && args.length >= 1) {
        fillHex = parsePdfRgbArgs(args);
      } else if (fn === OPS.setStrokeRGBColor && args.length >= 1) {
        strokeHex = parsePdfRgbArgs(args);
      } else if (fn === OPS.setFillGray && args.length >= 1) {
        const gVal = Number(args[0]);
        const v = Math.round((gVal <= 1 ? gVal * 255 : gVal));
        fillHex = rgbToHex({ r: v, g: v, b: v });
      } else if (fn === OPS.setStrokeGray && args.length >= 1) {
        const gVal = Number(args[0]);
        const v = Math.round((gVal <= 1 ? gVal * 255 : gVal));
        strokeHex = rgbToHex({ r: v, g: v, b: v });
      } else if (fn === OPS.constructPath && Array.isArray(args[1])) {
        const paintOp = args[0] as number;
        const coords = Array.from(args[1] as ArrayLike<number>);
        const idxRef = { i: 0 };
        // In PDF.js v5/v6, args[0] is the paint op and coords holds DrawOPS codes OR args[0] is sub-ops array
        if (Array.isArray(args[0])) {
          const opsArr = args[0] as number[];
          const flatCoords = Array.from((args[1] || []) as ArrayLike<number>);
          for (const subOp of opsArr) {
            runPathCommand(subOp, flatCoords, idxRef);
          }
        } else {
          // DrawOPS encoding: 0=moveTo, 1=lineTo, 2=curveTo, 3=quadraticCurveTo, 4=closePath
          while (idxRef.i < coords.length) {
            const sub = coords[idxRef.i++];
            if (sub === 0) runPathCommand(OPS.moveTo, coords, idxRef);
            else if (sub === 1) runPathCommand(OPS.lineTo, coords, idxRef);
            else if (sub === 2) runPathCommand(OPS.curveTo, coords, idxRef);
            else if (sub === 3) runPathCommand(OPS.curveTo2, coords, idxRef);
            else if (sub === 4) closed = true;
            else break;
          }
          if (paintOp === OPS.stroke || paintOp === OPS.closeStroke) flushPath(false, true);
          else if (paintOp === OPS.fill || paintOp === OPS.eoFill) flushPath(true, false);
          else if (paintOp === OPS.fillStroke || paintOp === OPS.eoFillStroke || paintOp === OPS.closeFillStroke || paintOp === OPS.closeEOFillStroke) {
            flushPath(true, true);
          }
        }
      } else if (fn === OPS.moveTo || fn === OPS.lineTo || fn === OPS.curveTo || fn === OPS.curveTo2 || fn === OPS.curveTo3 || fn === OPS.rectangle || fn === OPS.closePath) {
        runPathCommand(fn, args, { i: 0 });
      } else if (fn === OPS.stroke || fn === OPS.closeStroke) {
        if (fn === OPS.closeStroke) closed = true;
        flushPath(false, true);
      } else if (fn === OPS.fill || fn === OPS.eoFill) {
        flushPath(true, false);
      } else if (fn === OPS.fillStroke || fn === OPS.eoFillStroke || fn === OPS.closeFillStroke || fn === OPS.closeEOFillStroke) {
        if (fn === OPS.closeFillStroke || fn === OPS.closeEOFillStroke) closed = true;
        flushPath(true, true);
      } else if (fn === OPS.endPath) {
        currentPts = [];
        closed = false;
      }
    }

    yPageOffset += pageH + 40;
  }

  return results;
}

export function importDxfToObjects(dxfContent: string, layerId: string): VectorObject[] {
  const lines = dxfContent.split(/\r?\n/).map((l) => l.trim());
  const results: VectorObject[] = [];

  for (let i = 0; i < lines.length - 1; i += 2) {
    if (lines[i] === '0' && lines[i + 1] === 'LINE') {
      let x1 = 0, y1 = 0, x2 = 100, y2 = 100;
      let j = i + 2;
      while (j < lines.length - 1 && lines[j] !== '0') {
        const code = lines[j];
        const val = parseFloat(lines[j + 1]);
        if (code === '10') x1 = val;
        if (code === '20') y1 = val;
        if (code === '11') x2 = val;
        if (code === '21') y2 = val;
        j += 2;
      }
      const norm = normalizePathToOrigin({
        closed: false,
        points: [
          { id: nextId(), x: x1, y: y1, pointType: 'corner' },
          { id: nextId(), x: x2, y: y2, pointType: 'corner' },
        ],
      });
      results.push(
        createVectorObject('path', layerId, {
          name: 'DXF Line',
          x: norm.offsetX,
          y: norm.offsetY,
          width: norm.width,
          height: norm.height,
          pathData: norm.normalized,
          fill: createDefaultFill({ type: 'none' }),
          stroke: createDefaultStroke({ color: '#0F172A', width: 2 }),
        })
      );
    } else if (lines[i] === '0' && lines[i + 1] === 'CIRCLE') {
      let cx = 100, cy = 100, r = 40;
      let j = i + 2;
      while (j < lines.length - 1 && lines[j] !== '0') {
        const code = lines[j];
        const val = parseFloat(lines[j + 1]);
        if (code === '10') cx = val;
        if (code === '20') cy = val;
        if (code === '40') r = val;
        j += 2;
      }
      results.push(
        createVectorObject('ellipse', layerId, {
          name: 'DXF Circle',
          x: cx - r,
          y: cy - r,
          width: Math.max(2, r * 2),
          height: Math.max(2, r * 2),
          fill: createDefaultFill({ type: 'none' }),
          stroke: createDefaultStroke({ color: '#0F172A', width: 2 }),
        })
      );
    }
  }
  return results;
}

export function validateVmpProject(rawJson: string): VectorDocument {
  const parsed = JSON.parse(rawJson);
  if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.artboards) || !Array.isArray(parsed.layers) || !parsed.objects) {
    throw new Error('Invalid .vmp project file structure.');
  }
  return parsed as VectorDocument;
}

export function readImageFileAsVectorObject(file: File, layerId: string): Promise<VectorObject> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.onload = () => {
      const src = String(reader.result || '');
      const img = new Image();
      img.onload = () => {
        const maxDim = 480;
        const scale = Math.min(1, maxDim / Math.max(img.width || 300, img.height || 300));
        resolve(
          createVectorObject('image', layerId, {
            name: file.name.replace(/\.[^.]+$/, ''),
            x: 120,
            y: 120,
            width: Math.max(40, Math.round(img.width * scale)),
            height: Math.max(40, Math.round(img.height * scale)),
            src,
            mimeType: file.type || 'image/png',
            linkInfo: {
              filename: file.name,
              status: 'embedded',
              updatedAt: new Date().toISOString(),
              dimensions: { width: img.width, height: img.height },
            },
            fill: createDefaultFill({ type: 'none' }),
            stroke: createDefaultStroke({ type: 'none', width: 0 }),
          })
        );
      };
      img.onerror = () => reject(new Error('Unsupported or corrupted raster image.'));
      img.src = src;
    };
    reader.readAsDataURL(file);
  });
}

/**
 * Parses PostScript / EPS vector commands (moveto, lineto, closepath, setrgbcolor, fill, stroke) into editable VectorObjects.
 */
export function importEpsToObjects(epsContent: string, layerId: string): VectorObject[] {
  const results: VectorObject[] = [];
  let pageH = 600;
  const bbMatch = epsContent.match(/%%BoundingBox:\s*(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)/i);
  if (bbMatch) {
    pageH = Math.max(100, Number(bbMatch[4]) - Number(bbMatch[2]));
  }
  const tokens = epsContent
    .replace(/%.*$/gm, '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  const stack: number[] = [];
  let pts: AnchorPoint[] = [];
  let closed = false;
  let color = '#0F172A';
  let lineWidth = 2;

  const flush = (filled: boolean, stroked: boolean) => {
    if (pts.length < 2) {
      pts = [];
      closed = false;
      return;
    }
    const norm = normalizePathToOrigin({ closed, points: pts });
    results.push(
      createVectorObject('path', layerId, {
        name: 'EPS Path',
        x: norm.offsetX,
        y: norm.offsetY,
        width: norm.width,
        height: norm.height,
        pathData: norm.normalized,
        fill: filled ? createDefaultFill({ color }) : createDefaultFill({ type: 'none' }),
        stroke: stroked ? createDefaultStroke({ color, width: lineWidth }) : createDefaultStroke({ type: 'none', width: 0 }),
      })
    );
    pts = [];
    closed = false;
  };

  for (const tok of tokens) {
    const num = Number(tok);
    if (Number.isFinite(num)) {
      stack.push(num);
      continue;
    }
    if (tok === 'newpath') {
      pts = [];
      closed = false;
    } else if (tok === 'moveto' && stack.length >= 2) {
      const y = pageH - stack.pop()!;
      const x = stack.pop()!;
      pts.push({ id: nextId(), x, y, pointType: 'corner' });
    } else if (tok === 'lineto' && stack.length >= 2) {
      const y = pageH - stack.pop()!;
      const x = stack.pop()!;
      pts.push({ id: nextId(), x, y, pointType: 'corner' });
    } else if (tok === 'closepath') {
      closed = true;
    } else if (tok === 'setrgbcolor' && stack.length >= 3) {
      const b = Math.round(stack.pop()! * 255);
      const g = Math.round(stack.pop()! * 255);
      const r = Math.round(stack.pop()! * 255);
      color = rgbToHex({ r, g, b });
    } else if (tok === 'setlinewidth' && stack.length >= 1) {
      lineWidth = Math.max(0.5, stack.pop()!);
    } else if (tok === 'fill') {
      flush(true, false);
    } else if (tok === 'stroke') {
      flush(false, true);
    }
  }
  return results;
}

