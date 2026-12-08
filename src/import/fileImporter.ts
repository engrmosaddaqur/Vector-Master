import { parseCssColorToHex, rgbToHex } from '../engine/colorEngine';
import { createDefaultFill, createDefaultStroke, createVectorObject, getSelectionBounds } from '../engine/documentFactory';
import { nextId, normalizePathToOrigin, svgDToPathData } from '../engine/pathEngine';
import { AnchorPoint, GradientDef, GradientStop, VectorDocument, VectorObject } from '../engine/types';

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

function parseTransformAttr(transformStr: string | null): {
  tx: number;
  ty: number;
  rotation: number;
  scaleX: number;
  scaleY: number;
} {
  let tx = 0;
  let ty = 0;
  let rotation = 0;
  let scaleX = 1;
  let scaleY = 1;
  if (!transformStr) return { tx, ty, rotation, scaleX, scaleY };

  const trMatch = transformStr.match(/translate\(\s*([^,\s)]+)(?:[\s,]+([^)]+))?\s*\)/i);
  if (trMatch) {
    tx += parseFloat(trMatch[1]) || 0;
    ty += parseFloat(trMatch[2] ?? '0') || 0;
  }
  const rotMatch = transformStr.match(/rotate\(\s*([^,\s)]+)/i);
  if (rotMatch) {
    rotation += parseFloat(rotMatch[1]) || 0;
  }
  const scMatch = transformStr.match(/scale\(\s*([^,\s)]+)(?:[\s,]+([^)]+))?\s*\)/i);
  if (scMatch) {
    const sx = parseFloat(scMatch[1]);
    const sy = scMatch[2] !== undefined ? parseFloat(scMatch[2]) : sx;
    if (Number.isFinite(sx)) scaleX *= sx;
    if (Number.isFinite(sy)) scaleY *= sy;
  }
  return { tx, ty, rotation, scaleX, scaleY };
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
  }

  const walk = (node: Element, parentGroupId: string | null, ctx: InheritedCtx): VectorObject | null => {
    const tag = node.tagName.toLowerCase();
    if (tag === 'defs' || tag === 'title' || tag === 'desc' || tag === 'metadata' || tag === 'style') {
      return null;
    }

    const styleMap = parseInlineStyle(node.getAttribute('style'));
    const tr = parseTransformAttr(node.getAttribute('transform'));
    const nextCtx: InheritedCtx = {
      offsetX: ctx.offsetX + tr.tx,
      offsetY: ctx.offsetY + tr.ty,
      fillAttr: getAttrOrStyle(node, styleMap, 'fill', ctx.fillAttr),
      strokeAttr: getAttrOrStyle(node, styleMap, 'stroke', ctx.strokeAttr),
      strokeWidth: getAttrOrStyle(node, styleMap, 'stroke-width', ctx.strokeWidth),
    };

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

    if (tag === 'g' || tag === 'svg') {
      const groupId = nextId('grp');
      const directChildren: VectorObject[] = [];
      for (const childEl of Array.from(node.children)) {
        const childObj = walk(childEl, groupId, nextCtx);
        if (childObj) {
          directChildren.push(childObj);
        }
      }
      if (directChildren.length === 0) return null;

      // Top-level <g> becomes a real group object with children stored relative to group origin
      if (tag === 'g') {
        const bounds = getSelectionBounds(directChildren) ?? { x: 0, y: 0, width: 100, height: 100 };
        for (const child of directChildren) {
          child.x = Math.round(child.x - bounds.x);
          child.y = Math.round(child.y - bounds.y);
        }
        const groupObj = createVectorObject('group', layerId, {
          id: groupId,
          name: node.getAttribute('id') || 'SVG Group',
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
        if (!parentGroupId) rootIds.push(groupObj.id);
        return groupObj;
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
      const pd = svgDToPathData(d);
      if (pd.points.length >= 2) {
        const norm = normalizePathToOrigin(pd);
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
      if (!parentGroupId) rootIds.push(created.id);
      return created;
    }

    return null;
  };

  for (const child of Array.from(svgEl.children)) {
    walk(child, null, { offsetX: 0, offsetY: 0, fillAttr: null, strokeAttr: null, strokeWidth: null });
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
