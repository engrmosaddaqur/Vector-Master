import { pathDataToSvgD, shapeToPathData } from '../engine/pathEngine';
import { GradientDef, PaintStyle, StrokeStyle, VectorDocument, VectorObject } from '../engine/types';

function escapeXml(str: string): string {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function safeId(str: string): string {
  return String(str).replace(/[^a-zA-Z0-9_-]/g, '');
}

function buildTransformAttr(obj: VectorObject): string {
  const cx = obj.width / 2;
  const cy = obj.height / 2;
  const parts: string[] = [`translate(${obj.x}, ${obj.y})`];
  if (obj.rotation) parts.push(`rotate(${obj.rotation}, ${cx}, ${cy})`);
  if (obj.skewX) parts.push(`skewX(${obj.skewX})`);
  if (obj.skewY) parts.push(`skewY(${obj.skewY})`);
  if (obj.scaleX !== 1 || obj.scaleY !== 1) {
    parts.push(`translate(${cx}, ${cy}) scale(${obj.scaleX}, ${obj.scaleY}) translate(${-cx}, ${-cy})`);
  }
  return parts.join(' ');
}

function renderGradientDef(g: GradientDef, ns: string): string {
  const gid = `${ns}${safeId(g.id)}`;
  if (g.type === 'freeform' && g.freeformPoints?.length) {
    const pts = g.freeformPoints;
    const rads = pts
      .map(
        (fp, idx) =>
          `<radialGradient id="${gid}_fp_${idx}" cx="${Math.round(fp.xRatio * 100)}%" cy="${Math.round(
            fp.yRatio * 100
          )}%" r="${Math.round((fp.radius ?? 0.65) * 100)}%"><stop offset="0%" stop-color="${escapeXml(
            fp.color
          )}" stop-opacity="${fp.opacity ?? 0.95}" /><stop offset="100%" stop-color="${escapeXml(
            fp.color
          )}" stop-opacity="0" /></radialGradient>`
      )
      .join('');
    const layers = [
      `<rect x="0" y="0" width="1" height="1" fill="${escapeXml(pts[0].color)}" />`,
      ...pts.map((_, idx) => `<rect x="0" y="0" width="1" height="1" fill="url(#${gid}_fp_${idx})" />`),
    ].join('');
    return `${rads}<pattern id="${gid}" patternContentUnits="objectBoundingBox" width="1" height="1">${layers}</pattern>`;
  }
  const stops = g.stops
    .map(
      (s) =>
        `<stop offset="${Math.round(s.offset * 100)}%" stop-color="${escapeXml(s.color)}" stop-opacity="${s.opacity}" />`
    )
    .join('');
  if (g.type === 'radial') {
    return `<radialGradient id="${gid}" cx="${g.cx ?? 0.5}" cy="${g.cy ?? 0.5}" r="${g.r ?? 0.65}">${stops}</radialGradient>`;
  }
  const rad = ((g.angle ?? 0) * Math.PI) / 180;
  const x1 = 50 - Math.cos(rad) * 50;
  const y1 = 50 - Math.sin(rad) * 50;
  const x2 = 50 + Math.cos(rad) * 50;
  const y2 = 50 + Math.sin(rad) * 50;
  return `<linearGradient id="${gid}" x1="${x1.toFixed(1)}%" y1="${y1.toFixed(1)}%" x2="${x2.toFixed(1)}%" y2="${y2.toFixed(1)}%">${stops}</linearGradient>`;
}

function resolveFill(fill: PaintStyle, doc: VectorDocument, ns: string): string {
  if (fill.type === 'none') return 'none';
  if (fill.type === 'gradient' && fill.gradientId && doc.gradients[fill.gradientId]) {
    return `url(#${ns}${safeId(fill.gradientId)})`;
  }
  if (fill.type === 'mesh' && fill.mesh?.nodes?.length) {
    return escapeXml(fill.mesh.nodes[0].color);
  }
  return escapeXml(fill.color || 'none');
}

function buildStrokeAttrs(stroke: StrokeStyle, doc: VectorDocument, ns: string): string {
  if (stroke.type === 'none' || stroke.width <= 0) return 'stroke="none"';
  const color =
    stroke.type === 'gradient' && stroke.gradientId && doc.gradients[stroke.gradientId]
      ? `url(#${ns}${safeId(stroke.gradientId)})`
      : escapeXml(stroke.color || '#000000');
  const dash = stroke.dashArray?.length ? ` stroke-dasharray="${stroke.dashArray.join(' ')}"` : '';
  return `stroke="${color}" stroke-width="${stroke.width}" stroke-linecap="${stroke.lineCap}" stroke-linejoin="${stroke.lineJoin}"${dash}`;
}

function renderThumbObject(obj: VectorObject, doc: VectorDocument, ns: string): string {
  if (!obj.visible) return '';
  const transform = buildTransformAttr(obj);
  const opacityAttr = obj.opacity < 1 ? ` opacity="${obj.opacity}"` : '';
  const blendAttr = obj.blendMode && obj.blendMode !== 'normal' ? ` style="mix-blend-mode:${escapeXml(obj.blendMode)}"` : '';
  const common = `transform="${transform}"${opacityAttr}${blendAttr}`;

  if (obj.type === 'group' && obj.childrenIds?.length) {
    const inner = obj.childrenIds
      .map((cid) => doc.objects[cid])
      .filter((child): child is VectorObject => Boolean(child))
      .map((child) => renderThumbObject(child, doc, ns))
      .join('');
    if (!inner) return '';
    return `<g ${common}>${inner}</g>`;
  }

  const fillVal = resolveFill(obj.fill, doc, ns);
  const strokeAttrs = buildStrokeAttrs(obj.stroke, doc, ns);
  const cx = obj.width / 2;
  const cy = obj.height / 2;

  if (obj.type === 'rect') {
    return `<rect x="0" y="0" width="${obj.width}" height="${obj.height}" rx="${obj.rx ?? 0}" ry="${obj.ry ?? 0}" fill="${fillVal}" ${strokeAttrs} ${common} />`;
  }
  if (obj.type === 'ellipse') {
    return `<ellipse cx="${cx}" cy="${cy}" rx="${cx}" ry="${cy}" fill="${fillVal}" ${strokeAttrs} ${common} />`;
  }
  if (obj.type === 'polygon' || obj.type === 'star' || obj.type === 'path' || obj.type === 'line') {
    const d =
      obj.isCompoundPath && obj.compoundPaths?.length
        ? obj.compoundPaths.map(pathDataToSvgD).join(' ')
        : pathDataToSvgD(shapeToPathData(obj));
    if (!d) return '';
    const fillRule = obj.isCompoundPath ? ' fill-rule="evenodd"' : '';
    return `<path d="${d}"${fillRule} fill="${fillVal}" ${strokeAttrs} ${common} />`;
  }
  if (obj.type === 'image' && obj.src) {
    return `<image href="${escapeXml(obj.src)}" x="0" y="0" width="${obj.width}" height="${obj.height}" preserveAspectRatio="none" ${common} />`;
  }
  if (obj.type === 'text') {
    const fs = obj.fontSize ?? 24;
    const weight = obj.fontVariationAxes?.wght ?? obj.fontWeight ?? 400;
    const family = escapeXml(obj.fontFamily ?? 'Plus Jakarta Sans');
    const style = obj.fontStyle ?? 'normal';
    const align = obj.textAlign ?? 'left';
    const anchor = align === 'center' ? 'middle' : align === 'right' ? 'end' : 'start';
    const textX = align === 'center' ? obj.width / 2 : align === 'right' ? obj.width : 0;
    const lh = fs * (obj.lineHeight ?? 1.3);
    const lines = (obj.text ?? '').split('\n');
    const tspans = lines
      .map((line, idx) => `<tspan x="${textX}" dy="${idx === 0 ? fs : lh}">${escapeXml(line)}</tspan>`)
      .join('');
    return `<text y="0" fill="${fillVal}" font-family="${family}" font-size="${fs}" font-weight="${weight}" font-style="${style}" text-anchor="${anchor}" ${common}>${tspans}</text>`;
  }

  return '';
}

/**
 * Generates a lightweight, dependency-free inline SVG thumbnail preview for Start Screen,
 * Recent Projects, Templates, and VMP packages.
 * Gradient def IDs are namespaced by document ID so multiple cards never collide in the DOM.
 */
export function renderDocumentThumbnailSvg(doc: VectorDocument): string {
  const artboard = doc.artboards.find((a) => a.id === doc.activeArtboardId) ?? doc.artboards[0];
  if (!artboard) return '';

  const ns = `thumb_${safeId(doc.id)}_`;
  const gradDefs: string[] = [];
  for (const g of Object.values(doc.gradients)) {
    if (g) gradDefs.push(renderGradientDef(g, ns));
  }

  const bodyParts: string[] = [];
  for (const layer of doc.layers) {
    if (!layer.visible) continue;
    for (const oid of layer.objectIds) {
      const obj = doc.objects[oid];
      if (!obj || obj.parentId) continue;
      const rendered = renderThumbObject(obj, doc, ns);
      if (rendered) bodyParts.push(rendered);
    }
  }

  const bgRect =
    artboard.background === 'transparent'
      ? ''
      : `<rect x="${artboard.x}" y="${artboard.y}" width="${artboard.width}" height="${artboard.height}" fill="${escapeXml(
          !artboard.background || artboard.background === 'white' ? '#FFFFFF' : artboard.background
        )}" />`;
  const defsBlock = gradDefs.length > 0 ? `<defs>${gradDefs.join('')}</defs>` : '';

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${artboard.x} ${artboard.y} ${artboard.width} ${artboard.height}" width="100%" height="100%" preserveAspectRatio="xMidYMid meet">${defsBlock}${bgRect}${bodyParts.join('')}</svg>`;
}
