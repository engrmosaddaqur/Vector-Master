import { jsPDF } from 'jspdf';
import { pathDataToSvgD, samplePathToPolyline, shapeToPathData } from '../engine/pathEngine';
import { Artboard, GradientDef, VectorDocument, VectorObject } from '../engine/types';

export interface ExportOptions {
  format: 'svg' | 'png' | 'jpg' | 'webp' | 'pdf' | 'dxf' | 'vmp';
  scope: 'artboard' | 'selection' | 'all-artboards';
  scale: number;
  transparentBg: boolean;
  backgroundColor: string;
  quality: number; // 0.1..1
  filename: string;
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderGradientDef(g: GradientDef): string {
  const stops = g.stops
    .map((s) => `<stop offset="${Math.round(s.offset * 100)}%" stop-color="${s.color}" stop-opacity="${s.opacity}" />`)
    .join('');
  if (g.type === 'radial') {
    return `<radialGradient id="${g.id}" cx="${g.cx ?? 0.5}" cy="${g.cy ?? 0.5}" r="${g.r ?? 0.65}">${stops}</radialGradient>`;
  }
  const rad = ((g.angle ?? 0) * Math.PI) / 180;
  const x1 = 50 - Math.cos(rad) * 50;
  const y1 = 50 - Math.sin(rad) * 50;
  const x2 = 50 + Math.cos(rad) * 50;
  const y2 = 50 + Math.sin(rad) * 50;
  return `<linearGradient id="${g.id}" x1="${x1.toFixed(1)}%" y1="${y1.toFixed(1)}%" x2="${x2.toFixed(1)}%" y2="${y2.toFixed(1)}%">${stops}</linearGradient>`;
}

function renderObjectToSvg(obj: VectorObject, doc: VectorDocument): string {
  if (!obj.visible) return '';
  const cx = obj.width / 2;
  const cy = obj.height / 2;
  const transforms: string[] = [`translate(${obj.x}, ${obj.y})`];
  if (obj.rotation) transforms.push(`rotate(${obj.rotation}, ${cx}, ${cy})`);
  if (obj.scaleX !== 1 || obj.scaleY !== 1) {
    transforms.push(`translate(${cx}, ${cy}) scale(${obj.scaleX}, ${obj.scaleY}) translate(${-cx}, ${-cy})`);
  }

  const fillVal =
    obj.fill.type === 'none'
      ? 'none'
      : obj.fill.type === 'gradient' && obj.fill.gradientId && doc.gradients[obj.fill.gradientId]
        ? `url(#${obj.fill.gradientId})`
        : obj.fill.color;

  const strokeVal =
    obj.stroke.type === 'none' || obj.stroke.width <= 0
      ? 'none'
      : obj.stroke.type === 'gradient' && obj.stroke.gradientId && doc.gradients[obj.stroke.gradientId]
        ? `url(#${obj.stroke.gradientId})`
        : obj.stroke.color;

  const strokeAttrs =
    strokeVal === 'none'
      ? 'stroke="none"'
      : `stroke="${strokeVal}" stroke-width="${obj.stroke.width}" stroke-linecap="${obj.stroke.lineCap}" stroke-linejoin="${obj.stroke.lineJoin}"${
          obj.stroke.dashArray.length ? ` stroke-dasharray="${obj.stroke.dashArray.join(' ')}"` : ''
        }`;

  const common = `opacity="${obj.opacity}" transform="${transforms.join(' ')}"`;

  if (obj.type === 'group' && obj.childrenIds) {
    const inner = obj.childrenIds
      .map((cid) => doc.objects[cid])
      .filter(Boolean)
      .map((child) => renderObjectToSvg(child, doc))
      .join('\n');
    return `<g ${common}>${inner}</g>`;
  }

  if (obj.type === 'rect') {
    return `<rect x="0" y="0" width="${obj.width}" height="${obj.height}" rx="${obj.rx ?? 0}" ry="${obj.ry ?? 0}" fill="${fillVal}" ${strokeAttrs} ${common} />`;
  }

  if (obj.type === 'ellipse') {
    return `<ellipse cx="${cx}" cy="${cy}" rx="${cx}" ry="${cy}" fill="${fillVal}" ${strokeAttrs} ${common} />`;
  }

  if (obj.type === 'polygon' || obj.type === 'star' || obj.type === 'path' || obj.type === 'line') {
    const pd = shapeToPathData(obj);
    const d = pathDataToSvgD(pd);
    return `<path d="${d}" fill="${fillVal}" ${strokeAttrs} ${common} />`;
  }

  if (obj.type === 'image' && obj.src) {
    return `<image href="${obj.src}" x="0" y="0" width="${obj.width}" height="${obj.height}" preserveAspectRatio="none" ${common} />`;
  }

  if (obj.type === 'text') {
    const fs = obj.fontSize ?? 24;
    const lines = (obj.text ?? '').split('\n');
    const align = obj.textAlign ?? 'left';
    const anchor = align === 'center' ? 'middle' : align === 'right' ? 'end' : 'start';
    const textX = align === 'center' ? obj.width / 2 : align === 'right' ? obj.width : 0;
    const lh = fs * (obj.lineHeight ?? 1.3);
    const tspans = lines
      .map((line, idx) => `<tspan x="${textX}" dy="${idx === 0 ? fs : lh}">${escapeXml(line || ' ')}</tspan>`)
      .join('');
    return `<text y="0" fill="${fillVal}" ${strokeAttrs} font-family="${escapeXml(obj.fontFamily ?? 'Plus Jakarta Sans')}" font-size="${fs}" font-weight="${obj.fontWeight ?? 400}" font-style="${obj.fontStyle ?? 'normal'}" text-anchor="${anchor}" letter-spacing="${obj.letterSpacing ?? 0}" ${common}>${tspans}</text>`;
  }

  return '';
}

export function serializeArtboardToSvg(
  doc: VectorDocument,
  artboard: Artboard,
  selectedIds: string[] = [],
  onlySelection = false,
  overrideBg?: string | null
): string {
  const defs = Object.values(doc.gradients).map(renderGradientDef).join('\n');
  const bg =
    overrideBg === 'transparent'
      ? ''
      : `<rect x="0" y="0" width="${artboard.width}" height="${artboard.height}" fill="${overrideBg ?? (artboard.background === 'transparent' ? 'none' : artboard.background)}" />`;

  const bodyElements: string[] = [];
  for (const layer of doc.layers) {
    if (!layer.visible) continue;
    const layerItems: string[] = [];
    for (const oid of layer.objectIds) {
      const obj = doc.objects[oid];
      if (!obj || obj.parentId) continue;
      if (onlySelection && !selectedIds.includes(oid)) continue;
      layerItems.push(renderObjectToSvg(obj, doc));
    }
    if (layerItems.length > 0) {
      bodyElements.push(`<g id="${escapeXml(layer.id)}">\n${layerItems.join('\n')}\n</g>`);
    }
  }

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${artboard.width} ${artboard.height}" width="${artboard.width}" height="${artboard.height}">
  <defs>
    ${defs}
  </defs>
  <g transform="translate(${-artboard.x}, ${-artboard.y})">
    ${bg}
    ${bodyElements.join('\n')}
  </g>
</svg>`;
}

export function serializeDocumentToDxf(doc: VectorDocument): string {
  const entities: string[] = [];
  for (const layer of doc.layers) {
    if (!layer.visible) continue;
    for (const oid of layer.objectIds) {
      const obj = doc.objects[oid];
      if (!obj || !obj.visible) continue;
      if (obj.type === 'text') {
        entities.push(`0\nTEXT\n8\n${layer.name}\n10\n${obj.x.toFixed(2)}\n20\n${(-obj.y).toFixed(2)}\n40\n${obj.fontSize ?? 24}\n1\n${(obj.text ?? '').replace(/\n/g, ' ')}`);
        continue;
      }
      const pd = shapeToPathData(obj);
      const pts = samplePathToPolyline(pd, 12);
      if (pts.length >= 2) {
        entities.push(`0\nLWPOLYLINE\n8\n${layer.name}\n90\n${pts.length}\n70\n${pd.closed ? 1 : 0}`);
        for (const p of pts) {
          entities.push(`10\n${(obj.x + p.x).toFixed(2)}\n20\n${(-(obj.y + p.y)).toFixed(2)}`);
        }
      }
    }
  }
  return `0\nSECTION\n2\nHEADER\n0\nENDSEC\n0\nSECTION\n2\nENTITIES\n${entities.join('\n')}\n0\nENDSEC\n0\nEOF\n`;
}

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function svgToRasterDataUrl(
  svgString: string,
  width: number,
  height: number,
  mimeType: 'image/png' | 'image/jpeg' | 'image/webp',
  quality: number,
  bgColor?: string
): Promise<string> {
  return new Promise((resolve, reject) => {
    const svgBlob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(svgBlob);
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(width));
      canvas.height = Math.max(1, Math.round(height));
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        URL.revokeObjectURL(url);
        reject(new Error('Canvas 2D context unavailable.'));
        return;
      }
      if (bgColor && bgColor !== 'transparent') {
        ctx.fillStyle = bgColor;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL(mimeType, quality));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Failed to rasterize SVG for export.'));
    };
    img.src = url;
  });
}

export async function exportDocument(
  doc: VectorDocument,
  selectedIds: string[],
  options: ExportOptions
): Promise<void> {
  const activeArtboard = doc.artboards.find((a) => a.id === doc.activeArtboardId) ?? doc.artboards[0];
  const baseName = options.filename || doc.name || 'vector-master-design';

  if (options.format === 'vmp') {
    const blob = new Blob([JSON.stringify(doc, null, 2)], { type: 'application/json' });
    triggerDownload(blob, `${baseName}.vmp`);
    return;
  }

  if (options.format === 'dxf') {
    const dxf = serializeDocumentToDxf(doc);
    triggerDownload(new Blob([dxf], { type: 'application/dxf' }), `${baseName}.dxf`);
    return;
  }

  const artboardsToExport = options.scope === 'all-artboards' ? doc.artboards : [activeArtboard];
  const bgOverride = options.transparentBg ? 'transparent' : options.backgroundColor;

  if (options.format === 'svg') {
    artboardsToExport.forEach((ab, idx) => {
      const svg = serializeArtboardToSvg(doc, ab, selectedIds, options.scope === 'selection', bgOverride);
      const suffix = artboardsToExport.length > 1 ? `-${idx + 1}` : '';
      triggerDownload(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }), `${baseName}${suffix}.svg`);
    });
    return;
  }

  if (options.format === 'pdf') {
    const first = artboardsToExport[0];
    const pdf = new jsPDF({
      orientation: first.width >= first.height ? 'landscape' : 'portrait',
      unit: 'px',
      format: [first.width, first.height],
    });
    for (let i = 0; i < artboardsToExport.length; i++) {
      const ab = artboardsToExport[i];
      if (i > 0) {
        pdf.addPage([ab.width, ab.height], ab.width >= ab.height ? 'landscape' : 'portrait');
      }
      const svg = serializeArtboardToSvg(doc, ab, selectedIds, options.scope === 'selection', options.transparentBg ? '#FFFFFF' : options.backgroundColor);
      const pngData = await svgToRasterDataUrl(svg, ab.width * options.scale, ab.height * options.scale, 'image/png', 1, '#FFFFFF');
      pdf.addImage(pngData, 'PNG', 0, 0, ab.width, ab.height);
    }
    pdf.save(`${baseName}.pdf`);
    return;
  }

  const mimeMap = {
    png: 'image/png' as const,
    jpg: 'image/jpeg' as const,
    webp: 'image/webp' as const,
  };
  const mime = mimeMap[options.format];

  for (let i = 0; i < artboardsToExport.length; i++) {
    const ab = artboardsToExport[i];
    const svg = serializeArtboardToSvg(doc, ab, selectedIds, options.scope === 'selection', bgOverride);
    const dataUrl = await svgToRasterDataUrl(
      svg,
      ab.width * options.scale,
      ab.height * options.scale,
      mime,
      options.quality,
      options.format === 'jpg' && options.transparentBg ? '#FFFFFF' : bgOverride
    );
    const res = await fetch(dataUrl);
    const blob = await res.blob();
    const suffix = artboardsToExport.length > 1 ? `-${i + 1}` : '';
    triggerDownload(blob, `${baseName}${suffix}.${options.format}`);
  }
}
