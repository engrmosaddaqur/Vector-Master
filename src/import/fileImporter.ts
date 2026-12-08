import { parseCssColorToHex } from '../engine/colorEngine';
import { createDefaultFill, createDefaultStroke, createVectorObject } from '../engine/documentFactory';
import { nextId, normalizePathToOrigin, svgDToPathData } from '../engine/pathEngine';
import { VectorDocument, VectorObject } from '../engine/types';

export function sanitizeSvgMarkup(rawSvg: string): string {
  // Strip script tags, foreignObject, and inline event handlers / javascript: URIs
  return rawSvg
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
    .replace(/<foreignObject[\s\S]*?>[\s\S]*?<\/foreignObject>/gi, '')
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/javascript:/gi, '');
}

export function importSvgToObjects(rawSvg: string, layerId: string): VectorObject[] {
  const safeSvg = sanitizeSvgMarkup(rawSvg);
  const parser = new DOMParser();
  const doc = parser.parseFromString(safeSvg, 'image/svg+xml');
  const svgEl = doc.querySelector('svg');
  if (!svgEl) {
    throw new Error('Invalid SVG file: missing <svg> root element.');
  }

  const results: VectorObject[] = [];

  const parsePaint = (attrVal: string | null, fallbackColor: string, defaultNone = false) => {
    if (!attrVal) {
      return defaultNone ? { type: 'none' as const, color: fallbackColor } : { type: 'solid' as const, color: fallbackColor };
    }
    if (attrVal === 'none' || attrVal === 'transparent') {
      return { type: 'none' as const, color: fallbackColor };
    }
    if (attrVal.startsWith('url(')) {
      return { type: 'solid' as const, color: fallbackColor };
    }
    return { type: 'solid' as const, color: parseCssColorToHex(attrVal) };
  };

  const num = (el: Element, attr: string, fallback = 0) => {
    const v = parseFloat(el.getAttribute(attr) ?? '');
    return Number.isFinite(v) ? v : fallback;
  };

  const walk = (node: Element) => {
    const tag = node.tagName.toLowerCase();
    const fillAttr = node.getAttribute('fill');
    const strokeAttr = node.getAttribute('stroke');
    const strokeWidth = num(node, 'stroke-width', strokeAttr && strokeAttr !== 'none' ? 1 : 0);
    const opacity = num(node, 'opacity', 1);

    const fill = parsePaint(fillAttr, '#0F172A', false);
    const strokePaint = parsePaint(strokeAttr, '#0F172A', true);
    const stroke = createDefaultStroke({
      type: strokePaint.type,
      color: strokePaint.color,
      width: strokeWidth,
    });

    if (tag === 'rect') {
      results.push(
        createVectorObject('rect', layerId, {
          name: node.getAttribute('id') || 'Imported Rect',
          x: num(node, 'x'),
          y: num(node, 'y'),
          width: Math.max(1, num(node, 'width', 100)),
          height: Math.max(1, num(node, 'height', 100)),
          rx: num(node, 'rx', 0),
          ry: num(node, 'ry', 0),
          fill,
          stroke,
          opacity,
        })
      );
      return;
    }

    if (tag === 'circle') {
      const r = Math.max(1, num(node, 'r', 40));
      const cx = num(node, 'cx');
      const cy = num(node, 'cy');
      results.push(
        createVectorObject('ellipse', layerId, {
          name: node.getAttribute('id') || 'Imported Circle',
          x: cx - r,
          y: cy - r,
          width: r * 2,
          height: r * 2,
          fill,
          stroke,
          opacity,
        })
      );
      return;
    }

    if (tag === 'ellipse') {
      const rx = Math.max(1, num(node, 'rx', 50));
      const ry = Math.max(1, num(node, 'ry', 40));
      const cx = num(node, 'cx');
      const cy = num(node, 'cy');
      results.push(
        createVectorObject('ellipse', layerId, {
          name: node.getAttribute('id') || 'Imported Ellipse',
          x: cx - rx,
          y: cy - ry,
          width: rx * 2,
          height: ry * 2,
          fill,
          stroke,
          opacity,
        })
      );
      return;
    }

    if (tag === 'line') {
      const x1 = num(node, 'x1');
      const y1 = num(node, 'y1');
      const x2 = num(node, 'x2');
      const y2 = num(node, 'y2');
      const norm = normalizePathToOrigin({
        closed: false,
        points: [
          { id: nextId(), x: x1, y: y1, pointType: 'corner' },
          { id: nextId(), x: x2, y: y2, pointType: 'corner' },
        ],
      });
      results.push(
        createVectorObject('path', layerId, {
          name: node.getAttribute('id') || 'Imported Line',
          x: norm.offsetX,
          y: norm.offsetY,
          width: norm.width,
          height: norm.height,
          pathData: norm.normalized,
          fill: createDefaultFill({ type: 'none' }),
          stroke: stroke.type === 'none' ? createDefaultStroke({ color: '#0F172A', width: 2 }) : stroke,
          opacity,
        })
      );
      return;
    }

    if (tag === 'polygon' || tag === 'polyline') {
      const ptsRaw = (node.getAttribute('points') || '').trim().split(/[\s,]+/).map(Number).filter(Number.isFinite);
      const pts = [];
      for (let i = 0; i + 1 < ptsRaw.length; i += 2) {
        pts.push({ id: nextId(), x: ptsRaw[i], y: ptsRaw[i + 1], pointType: 'corner' as const });
      }
      if (pts.length >= 2) {
        const norm = normalizePathToOrigin({ closed: tag === 'polygon', points: pts });
        results.push(
          createVectorObject('path', layerId, {
            name: node.getAttribute('id') || 'Imported Polygon',
            x: norm.offsetX,
            y: norm.offsetY,
            width: norm.width,
            height: norm.height,
            pathData: norm.normalized,
            fill: tag === 'polyline' ? createDefaultFill({ type: 'none' }) : fill,
            stroke,
            opacity,
          })
        );
      }
      return;
    }

    if (tag === 'path') {
      const d = node.getAttribute('d') || '';
      const pd = svgDToPathData(d);
      if (pd.points.length >= 2) {
        const norm = normalizePathToOrigin(pd);
        results.push(
          createVectorObject('path', layerId, {
            name: node.getAttribute('id') || 'Imported Path',
            x: norm.offsetX,
            y: norm.offsetY,
            width: norm.width,
            height: norm.height,
            pathData: norm.normalized,
            fill,
            stroke,
            opacity,
          })
        );
      }
      return;
    }

    if (tag === 'text') {
      const content = (node.textContent || '').trim();
      if (content) {
        const fs = num(node, 'font-size', 24);
        results.push(
          createVectorObject('text', layerId, {
            name: node.getAttribute('id') || 'Imported Text',
            x: num(node, 'x', 40),
            y: Math.max(0, num(node, 'y', 60) - fs),
            width: Math.max(120, content.length * fs * 0.6),
            height: fs * 1.4,
            text: content,
            fontSize: fs,
            fontFamily: node.getAttribute('font-family')?.replace(/['"]/g, '').split(',')[0] || 'Plus Jakarta Sans',
            fill,
            stroke,
            opacity,
          })
        );
      }
      return;
    }

    for (const child of Array.from(node.children)) {
      walk(child);
    }
  };

  for (const child of Array.from(svgEl.children)) {
    walk(child);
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
