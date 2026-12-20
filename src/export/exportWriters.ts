import { strToU8, zipSync } from 'fflate';
import { SwatchesFile, TextNode, Transform2D, VmPackDocument } from '../engine/vmpack.types';
import { dispatchExportFile, isAndroidNativeBridgeAvailable } from './exportEngine';
import {
  ANDROID_MAX_RASTER_PIXELS,
  BatchExportProgressInfo,
  BatchExportQueueResult,
  CompiledGradientDef,
  CompiledPaint,
  CompiledPathNode,
  CompiledRasterNode,
  CompiledScene,
  CompiledSceneNode,
  CompiledStroke,
  CompiledTextNode,
  ExportArtifact,
  ExportFormat,
  ExportJob,
  ExportPreset,
  RasterMemoryGuardResult,
} from './exportPipeline.types';
import { AssetPayload, compileSceneForExport, roundCoord } from './sceneCompiler';

function escapeXml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function escapePdfString(raw: string): string {
  return raw.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

function hexToRgb01(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return [0, 0, 0];
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  return [
    Number.isFinite(r) ? r : 0,
    Number.isFinite(g) ? g : 0,
    Number.isFinite(b) ? b : 0,
  ];
}

function formatTransformSvg(t: Transform2D, precision: number): string {
  const parts: string[] = [];
  if (t.tx !== 0 || t.ty !== 0) {
    parts.push(`translate(${roundCoord(t.tx, precision)} ${roundCoord(t.ty, precision)})`);
  }
  if (t.rotationDeg !== 0) {
    parts.push(`rotate(${roundCoord(t.rotationDeg, precision)})`);
  }
  if (t.sx !== 1 || t.sy !== 1) {
    parts.push(`scale(${roundCoord(t.sx, precision)} ${roundCoord(t.sy, precision)})`);
  }
  return parts.join(' ');
}

function paintToSvgAttr(paint: CompiledPaint): { value: string; opacity?: number } {
  if (paint.kind === 'none') return { value: 'none' };
  if (paint.kind === 'gradient') return { value: `url(#${paint.defId})` };
  return { value: paint.hex, opacity: paint.alpha < 1 ? paint.alpha : undefined };
}

function gradientToSvgDef(grad: CompiledGradientDef, precision: number): string {
  const stops = grad.stops
    .map((s) => {
      const op = s.alpha < 1 ? ` stop-opacity="${roundCoord(s.alpha, 3)}"` : '';
      return `<stop offset="${roundCoord(s.offset * 100, 1)}%" stop-color="${s.hex}"${op}/>`;
    })
    .join('');

  if (grad.type === 'radialGradient') {
    return `<radialGradient id="${escapeXml(grad.id)}" cx="50%" cy="50%" r="50%">${stops}</radialGradient>`;
  }

  const rad = ((grad.angleDeg ?? 0) * Math.PI) / 180;
  const x1 = roundCoord(50 - Math.cos(rad) * 50, precision);
  const y1 = roundCoord(50 - Math.sin(rad) * 50, precision);
  const x2 = roundCoord(50 + Math.cos(rad) * 50, precision);
  const y2 = roundCoord(50 + Math.sin(rad) * 50, precision);
  return `<linearGradient id="${escapeXml(grad.id)}" x1="${x1}%" y1="${y1}%" x2="${x2}%" y2="${y2}%">${stops}</linearGradient>`;
}

export interface SvgWriteOptions {
  precision?: number;
  embedAssets?: boolean;
  minify?: boolean;
  transparentBg?: boolean;
  backgroundColor?: string;
}

export function writeCompiledSceneToSvg(
  scene: CompiledScene,
  options?: SvgWriteOptions
): string {
  const precision = options?.precision ?? 2;
  const embedAssets = options?.embedAssets ?? true;
  const minify = options?.minify ?? false;
  const transparentBg = options?.transparentBg ?? true;
  const bg = options?.backgroundColor ?? '#FFFFFF';

  const w = roundCoord(scene.exportBox.width, precision);
  const h = roundCoord(scene.exportBox.height, precision);
  const defs: string[] = [];
  const filterIdMap = new Map<string, string>();

  // Deduplicated clipPath
  if (scene.clipped && scene.clipDef) {
    const r = scene.clipDef.rect;
    defs.push(
      `<clipPath id="${escapeXml(scene.clipDef.id)}"><rect x="${roundCoord(r.x, precision)}" y="${roundCoord(r.y, precision)}" width="${roundCoord(r.width, precision)}" height="${roundCoord(r.height, precision)}"/></clipPath>`
    );
  }

  // Deduplicated gradients
  for (const grad of scene.gradients) {
    defs.push(gradientToSvgDef(grad, precision));
  }

  // Register SVG filter defs for dropShadow / gaussianBlur
  const registerFilters = (nodes: CompiledSceneNode[]) => {
    for (const n of nodes) {
      if (n.kind === 'group') {
        registerFilters(n.children);
        continue;
      }
      const activeFx = n.effects.filter(
        (f) => f.enabled && (f.type === 'dropShadow' || f.type === 'gaussianBlur')
      );
      if (activeFx.length === 0) continue;
      const fid = `fx_${n.id}`;
      if (filterIdMap.has(fid)) continue;
      const primitives: string[] = [];
      for (const fx of activeFx) {
        if (fx.type === 'gaussianBlur') {
          const std = Number(fx.params.stdDeviation ?? fx.params.radius ?? 4);
          primitives.push(`<feGaussianBlur stdDeviation="${roundCoord(std, 2)}"/>`);
        } else if (fx.type === 'dropShadow') {
          const dx = Number(fx.params.dx ?? 2);
          const dy = Number(fx.params.dy ?? 4);
          const blur = Number(fx.params.blur ?? 4);
          const color = typeof fx.params.color === 'string' ? fx.params.color : 'rgba(0,0,0,0.35)';
          primitives.push(
            `<feDropShadow dx="${roundCoord(dx, 2)}" dy="${roundCoord(dy, 2)}" stdDeviation="${roundCoord(blur / 2, 2)}" flood-color="${escapeXml(color)}"/>`
          );
        }
      }
      if (primitives.length > 0) {
        defs.push(`<filter id="${escapeXml(fid)}">${primitives.join('')}</filter>`);
        filterIdMap.set(n.id, fid);
      }
    }
  };
  registerFilters(scene.nodes);

  const strokeAttrs = (stroke?: CompiledStroke): string => {
    if (!stroke) return ' stroke="none"';
    const sp = paintToSvgAttr(stroke.paint);
    const dash =
      stroke.dashArray && stroke.dashArray.length > 0
        ? ` stroke-dasharray="${stroke.dashArray.map((d) => roundCoord(d, precision)).join(' ')}"`
        : '';
    const dashOff =
      stroke.dashOffset ? ` stroke-dashoffset="${roundCoord(stroke.dashOffset, precision)}"` : '';
    const miter =
      stroke.miterLimit ? ` stroke-miterlimit="${roundCoord(stroke.miterLimit, precision)}"` : '';
    const op = sp.opacity !== undefined ? ` stroke-opacity="${roundCoord(sp.opacity, 3)}"` : '';
    return ` stroke="${sp.value}"${op} stroke-width="${roundCoord(stroke.width, precision)}" stroke-linecap="${stroke.cap}" stroke-linejoin="${stroke.join}"${miter}${dash}${dashOff}`;
  };

  const renderNode = (node: CompiledSceneNode): string => {
    const tf = formatTransformSvg(node.transform, precision);
    const attrs: string[] = [];
    if (tf) attrs.push(`transform="${tf}"`);
    if (node.opacity < 1) attrs.push(`opacity="${roundCoord(node.opacity, 3)}"`);
    if (node.blendMode !== 'normal') attrs.push(`style="mix-blend-mode:${node.blendMode}"`);
    const fid = filterIdMap.get(node.id);
    if (fid) attrs.push(`filter="url(#${escapeXml(fid)})"`);
    const common = attrs.length > 0 ? ' ' + attrs.join(' ') : '';

    if (node.kind === 'group') {
      const inner = node.children.map(renderNode).join(minify ? '' : '\n  ');
      return `<g id="${escapeXml(node.id)}"${common}>${inner}</g>`;
    }

    if (node.kind === 'path') {
      const fp = paintToSvgAttr(node.fill);
      const fillOp = fp.opacity !== undefined ? ` fill-opacity="${roundCoord(fp.opacity, 3)}"` : '';
      const rule = node.fillRule === 'evenodd' ? ' fill-rule="evenodd"' : '';
      const outlinedAttr = node.outlinedFromText ? ' data-outlined-text="true"' : '';
      return `<path id="${escapeXml(node.id)}" d="${node.pathData}" fill="${fp.value}"${fillOp}${rule}${strokeAttrs(node.stroke)}${common}${outlinedAttr}/>`;
    }

    if (node.kind === 'text') {
      const fp = paintToSvgAttr(node.fill);
      const fillOp = fp.opacity !== undefined ? ` fill-opacity="${roundCoord(fp.opacity, 3)}"` : '';
      const anchor =
        node.align === 'center' ? 'middle' : node.align === 'right' ? 'end' : 'start';
      const ls =
        node.letterSpacing ? ` letter-spacing="${roundCoord(node.letterSpacing, 2)}"` : '';
      const fStyle = node.fontStyle === 'italic' ? ' font-style="italic"' : '';
      const fontFamily = `${node.fontFamily}, sans-serif`;
      return `<text id="${escapeXml(node.id)}" font-family="${escapeXml(fontFamily)}" font-size="${roundCoord(node.fontSize, 2)}"${fStyle} text-anchor="${anchor}"${ls} fill="${fp.value}"${fillOp}${strokeAttrs(node.stroke)}${common}>${escapeXml(node.content)}</text>`;
    }

    const rNode = node as CompiledRasterNode;
    const href = embedAssets && rNode.dataUrl ? rNode.dataUrl : rNode.assetPath;
    return `<image id="${escapeXml(rNode.id)}" width="${roundCoord(rNode.naturalWidth, precision)}" height="${roundCoord(rNode.naturalHeight, precision)}" href="${escapeXml(href)}"${common}/>`;
  };

  const sep = minify ? '' : '\n';
  const indent = minify ? '' : '  ';
  const parts: string[] = [];
  parts.push(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">`
  );
  if (defs.length > 0) {
    parts.push(`${indent}<defs>${sep}${defs.map((d) => `${indent}${indent}${d}`).join(sep)}${sep}${indent}</defs>`);
  }
  if (!transparentBg) {
    parts.push(`${indent}<rect x="0" y="0" width="${w}" height="${h}" fill="${escapeXml(bg)}"/>`);
  }
  const clipAttr =
    scene.clipped && scene.clipDef ? ` clip-path="url(#${escapeXml(scene.clipDef.id)})"` : '';
  const shiftTx = roundCoord(scene.originShift.tx, precision);
  const shiftTy = roundCoord(scene.originShift.ty, precision);
  parts.push(
    `${indent}<g${clipAttr} transform="translate(${shiftTx} ${shiftTy})">${sep}${scene.nodes.map((n) => `${indent}${indent}${renderNode(n)}`).join(sep)}${sep}${indent}</g>`
  );
  parts.push('</svg>');
  return parts.join(sep);
}

/**
 * Android 36MP memory guard & tile planner for PNG / WebP rasterization.
 */
export function checkRasterMemoryGuard(
  width: number,
  height: number,
  scale = 1,
  maxPixels = ANDROID_MAX_RASTER_PIXELS
): RasterMemoryGuardResult {
  const safeW = Math.max(1, width);
  const safeH = Math.max(1, height);
  const safeScale = Math.max(0.1, scale);
  const outW = Math.max(1, Math.round(safeW * safeScale));
  const outH = Math.max(1, Math.round(safeH * safeScale));
  const pixels = outW * outH;
  const exceedsGuard = pixels > maxPixels;
  const recommendedMaxScale = exceedsGuard
    ? Math.max(0.1, Math.floor(Math.sqrt(maxPixels / (safeW * safeH)) * 100) / 100)
    : safeScale;

  if (!exceedsGuard) {
    return { ok: true, outW, outH, pixels, maxPixels, exceedsGuard: false, recommendedMaxScale };
  }

  const tileSize = 2048;
  return {
    ok: false,
    outW,
    outH,
    pixels,
    maxPixels,
    exceedsGuard: true,
    recommendedMaxScale,
    tileGrid: {
      cols: Math.ceil(outW / tileSize),
      rows: Math.ceil(outH / tileSize),
      tileSize,
    },
    warning: `Output ${outW}×${outH} (${(pixels / 1_000_000).toFixed(1)} MP) exceeds the ${(maxPixels / 1_000_000).toFixed(0)} MP Android memory guard. Use scale <= ${recommendedMaxScale}x or tiled rendering.`,
  };
}

export interface RasterizeOptions {
  /** Cap scale automatically instead of throwing if guard trips */
  clampToMemoryGuard?: boolean;
  maxPixels?: number;
  /** Optional custom encoder/renderer for headless tests */
  customEncoder?: (
    scene: CompiledScene,
    preset: ExportPreset,
    targetW: number,
    targetH: number,
    effectiveScale: number
  ) => Promise<Uint8Array>;
}

function drawCompiledNodeOnCanvas(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  node: CompiledSceneNode,
  gradients: Map<string, CompiledGradientDef>
) {
  ctx.save();
  ctx.globalAlpha *= node.opacity;
  ctx.translate(node.transform.tx, node.transform.ty);
  if (node.transform.rotationDeg) {
    ctx.rotate((node.transform.rotationDeg * Math.PI) / 180);
  }
  ctx.scale(node.transform.sx, node.transform.sy);

  if (node.kind === 'group') {
    for (const ch of node.children) {
      drawCompiledNodeOnCanvas(ctx, ch, gradients);
    }
    ctx.restore();
    return;
  }

  const resolveCanvasStyle = (paint: CompiledPaint): string | CanvasGradient | null => {
    if (paint.kind === 'none') return null;
    if (paint.kind === 'solid') return paint.hex;
    const grad = gradients.get(paint.defId);
    if (!grad) return null;
    const g =
      grad.type === 'radialGradient'
        ? ctx.createRadialGradient(50, 50, 0, 50, 50, 50)
        : ctx.createLinearGradient(0, 0, 100, 0);
    for (const s of grad.stops) {
      g.addColorStop(s.offset, s.hex);
    }
    return g;
  };

  if (node.kind === 'path' && typeof Path2D !== 'undefined') {
    const p2d = new Path2D(node.pathData);
    const fillStyle = resolveCanvasStyle(node.fill);
    if (fillStyle) {
      ctx.fillStyle = fillStyle;
      ctx.fill(p2d, node.fillRule);
    }
    if (node.stroke) {
      const ss = resolveCanvasStyle(node.stroke.paint);
      if (ss) {
        ctx.strokeStyle = ss;
        ctx.lineWidth = node.stroke.width;
        ctx.lineCap = node.stroke.cap;
        ctx.lineJoin = node.stroke.join;
        if (node.stroke.dashArray?.length) ctx.setLineDash(node.stroke.dashArray);
        ctx.stroke(p2d);
      }
    }
  } else if (node.kind === 'text') {
    ctx.font = `${node.fontStyle === 'italic' ? 'italic ' : ''}${node.fontSize}px ${node.fontFamily}, sans-serif`;
    ctx.textAlign =
      node.align === 'center' ? 'center' : node.align === 'right' ? 'right' : 'left';
    const fillStyle = resolveCanvasStyle(node.fill);
    if (fillStyle) {
      ctx.fillStyle = fillStyle;
      ctx.fillText(node.content, 0, 0);
    }
    if (node.stroke) {
      const ss = resolveCanvasStyle(node.stroke.paint);
      if (ss) {
        ctx.strokeStyle = ss;
        ctx.lineWidth = node.stroke.width;
        ctx.strokeText(node.content, 0, 0);
      }
    }
  }

  ctx.restore();
}

export async function rasterizeCompiledScene(
  scene: CompiledScene,
  preset: ExportPreset,
  options?: RasterizeOptions
): Promise<{ bytes: Uint8Array; width: number; height: number; warnings: string[] }> {
  const warnings: string[] = [];
  let scale = preset.scale ?? 1;
  const guard = checkRasterMemoryGuard(
    scene.exportBox.width,
    scene.exportBox.height,
    scale,
    options?.maxPixels ?? ANDROID_MAX_RASTER_PIXELS
  );

  if (guard.exceedsGuard) {
    warnings.push(guard.warning!);
    if (options?.clampToMemoryGuard) {
      scale = guard.recommendedMaxScale;
    } else {
      throw new Error(guard.warning);
    }
  }

  const outW = Math.max(1, Math.round(scene.exportBox.width * scale));
  const outH = Math.max(1, Math.round(scene.exportBox.height * scale));

  if (options?.customEncoder) {
    const bytes = await options.customEncoder(scene, preset, outW, outH, scale);
    return { bytes, width: outW, height: outH, warnings };
  }

  const mime = preset.format === 'webp' ? 'image/webp' : 'image/png';
  const quality = preset.format === 'webp' ? Math.max(0.1, Math.min(1, preset.quality ?? 0.85)) : undefined;

  // Prefer OffscreenCanvas to avoid DOM layout cost & match worker contexts
  if (typeof OffscreenCanvas !== 'undefined') {
    const canvas = new OffscreenCanvas(outW, outH);
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Could not acquire 2D context on OffscreenCanvas.');

    // Render directly at target scale (never upscale post-render)
    ctx.scale(scale, scale);
    if (!preset.transparentBg) {
      ctx.fillStyle = preset.backgroundColor ?? '#FFFFFF';
      ctx.fillRect(0, 0, scene.exportBox.width, scene.exportBox.height);
    }
    if (scene.clipped && scene.clipDef) {
      ctx.beginPath();
      ctx.rect(
        scene.clipDef.rect.x,
        scene.clipDef.rect.y,
        scene.clipDef.rect.width,
        scene.clipDef.rect.height
      );
      ctx.clip();
    }
    ctx.translate(scene.originShift.tx, scene.originShift.ty);
    const gradMap = new Map(scene.gradients.map((g) => [g.id, g]));
    for (const node of scene.nodes) {
      drawCompiledNodeOnCanvas(ctx, node, gradMap);
    }

    const blob = await canvas.convertToBlob({ type: mime, quality });
    return { bytes: new Uint8Array(await blob.arrayBuffer()), width: outW, height: outH, warnings };
  }

  if (typeof document !== 'undefined') {
    const canvas = document.createElement('canvas');
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Could not acquire 2D context on Canvas.');

    ctx.scale(scale, scale);
    if (!preset.transparentBg) {
      ctx.fillStyle = preset.backgroundColor ?? '#FFFFFF';
      ctx.fillRect(0, 0, scene.exportBox.width, scene.exportBox.height);
    }
    if (scene.clipped && scene.clipDef) {
      ctx.beginPath();
      ctx.rect(
        scene.clipDef.rect.x,
        scene.clipDef.rect.y,
        scene.clipDef.rect.width,
        scene.clipDef.rect.height
      );
      ctx.clip();
    }
    ctx.translate(scene.originShift.tx, scene.originShift.ty);
    const gradMap = new Map(scene.gradients.map((g) => [g.id, g]));
    for (const node of scene.nodes) {
      drawCompiledNodeOnCanvas(ctx, node, gradMap);
    }

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error(`Failed to encode ${mime} blob.`))),
        mime,
        quality
      );
    });
    return { bytes: new Uint8Array(await blob.arrayBuffer()), width: outW, height: outH, warnings };
  }

  throw new Error('No Canvas/OffscreenCanvas runtime available to rasterize PNG/WebP.');
}

/**
 * Pure deterministic PDF writer (1 pt = 1/72 inch) with MediaBox, TrimBox,
 * optional 0.25pt corner Crop Marks, vector operators, and hybrid FX warnings.
 */
export interface PdfWriteOptions {
  dpi?: number;
  includeCropMarks?: boolean;
  transparentBg?: boolean;
  backgroundColor?: string;
  /** Optional hook to rasterize nodes that require PDF raster FX fallback */
  rasterizeEffectNode?: (node: CompiledSceneNode, dpi: number) => Uint8Array | null;
}

function unitsToPdfPoints(value: number, units: CompiledScene['units'], dpi: number): number {
  if (units === 'pt') return value;
  if (units === 'mm') return (value * 72) / 25.4;
  if (units === 'cm') return (value * 72) / 2.54;
  return (value * 72) / Math.max(1, dpi);
}

function pathDataToPdfOps(pathData: string, pageH: number): string {
  const tokens = pathData.match(/[MLCZmlcz]|-?\d*\.?\d+(?:e[-+]?\d+)?/g) ?? [];
  const ops: string[] = [];
  let i = 0;
  let cmd = '';
  const n = (idx: number) => Number(tokens[idx] ?? 0);

  while (i < tokens.length) {
    if (/^[MLCZmlcz]$/.test(tokens[i])) {
      cmd = tokens[i].toUpperCase();
      i += 1;
      if (cmd === 'Z') {
        ops.push('h');
        continue;
      }
    }
    if (cmd === 'M') {
      ops.push(`${roundCoord(n(i), 2)} ${roundCoord(pageH - n(i + 1), 2)} m`);
      i += 2;
      cmd = 'L';
    } else if (cmd === 'L') {
      ops.push(`${roundCoord(n(i), 2)} ${roundCoord(pageH - n(i + 1), 2)} l`);
      i += 2;
    } else if (cmd === 'C') {
      ops.push(
        `${roundCoord(n(i), 2)} ${roundCoord(pageH - n(i + 1), 2)} ${roundCoord(n(i + 2), 2)} ${roundCoord(pageH - n(i + 3), 2)} ${roundCoord(n(i + 4), 2)} ${roundCoord(pageH - n(i + 5), 2)} c`
      );
      i += 6;
    } else {
      i += 1;
    }
  }
  return ops.join('\n');
}

function buildCropMarksStream(
  trimLeft: number,
  trimBottom: number,
  trimRight: number,
  trimTop: number
): string {
  const len = 12; // 12pt corner marks
  const offset = 3; // 3pt gap from trim edge
  return [
    'q',
    '0.25 w',
    '0 0 0 RG',
    // bottom-left
    `${roundCoord(trimLeft - offset - len, 2)} ${roundCoord(trimBottom, 2)} m ${roundCoord(trimLeft - offset, 2)} ${roundCoord(trimBottom, 2)} l S`,
    `${roundCoord(trimLeft, 2)} ${roundCoord(trimBottom - offset - len, 2)} m ${roundCoord(trimLeft, 2)} ${roundCoord(trimBottom - offset, 2)} l S`,
    // bottom-right
    `${roundCoord(trimRight + offset, 2)} ${roundCoord(trimBottom, 2)} m ${roundCoord(trimRight + offset + len, 2)} ${roundCoord(trimBottom, 2)} l S`,
    `${roundCoord(trimRight, 2)} ${roundCoord(trimBottom - offset - len, 2)} m ${roundCoord(trimRight, 2)} ${roundCoord(trimBottom - offset, 2)} l S`,
    // top-left
    `${roundCoord(trimLeft - offset - len, 2)} ${roundCoord(trimTop, 2)} m ${roundCoord(trimLeft - offset, 2)} ${roundCoord(trimTop, 2)} l S`,
    `${roundCoord(trimLeft, 2)} ${roundCoord(trimTop + offset, 2)} m ${roundCoord(trimLeft, 2)} ${roundCoord(trimTop + offset + len, 2)} l S`,
    // top-right
    `${roundCoord(trimRight + offset, 2)} ${roundCoord(trimTop, 2)} m ${roundCoord(trimRight + offset + len, 2)} ${roundCoord(trimTop, 2)} l S`,
    `${roundCoord(trimRight, 2)} ${roundCoord(trimTop + offset, 2)} m ${roundCoord(trimRight, 2)} ${roundCoord(trimTop + offset + len, 2)} l S`,
    'Q',
  ].join('\n');
}

export function writeCompiledScenesToPdfBytes(
  scenes: CompiledScene[],
  options?: PdfWriteOptions
): { bytes: Uint8Array; warnings: string[] } {
  const warnings: string[] = [];
  const targetDpi = options?.dpi ?? 300;
  const includeCropMarks = options?.includeCropMarks ?? false;

  // PDF object list (1-indexed via objects[id - 1])
  const objects: string[] = [];
  const addObj = (body: string): number => {
    objects.push(body);
    return objects.length;
  };

  const catalogId = addObj(''); // placeholder 1
  const pagesId = addObj(''); // placeholder 2
  const fontId = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
  const pageIds: number[] = [];

  for (const scene of scenes) {
    const scalePt = unitsToPdfPoints(1, scene.units, scene.dpi || 72);
    const mediaW = roundCoord(scene.exportBox.width * scalePt, 2);
    const mediaH = roundCoord(scene.exportBox.height * scalePt, 2);

    const trimLeft = roundCoord((scene.trimBox.x - scene.exportBox.x) * scalePt, 2);
    const trimTopFromTop = (scene.trimBox.y - scene.exportBox.y) * scalePt;
    const trimBottom = roundCoord(mediaH - (trimTopFromTop + scene.trimBox.height * scalePt), 2);
    const trimRight = roundCoord(trimLeft + scene.trimBox.width * scalePt, 2);
    const trimTop = roundCoord(trimBottom + scene.trimBox.height * scalePt, 2);

    const streamLines: string[] = [];

    if (!options?.transparentBg) {
      const [r, g, b] = hexToRgb01(options?.backgroundColor ?? '#FFFFFF');
      streamLines.push('q', `${roundCoord(r, 3)} ${roundCoord(g, 3)} ${roundCoord(b, 3)} rg`, `0 0 ${mediaW} ${mediaH} re f`, 'Q');
    }

    if (scene.clipped) {
      streamLines.push(`q 0 0 ${mediaW} ${mediaH} re W n`);
    } else {
      streamLines.push('q');
    }

    const emitNode = (node: CompiledSceneNode) => {
      if (node.requiresPdfRasterFallback) {
        if (options?.rasterizeEffectNode) {
          options.rasterizeEffectNode(node, targetDpi);
        }
        warnings.push(
          `Node "${node.id}" uses non-PDF effects; marked for ${targetDpi} DPI hybrid raster fallback.`
        );
        streamLines.push(`% HybridRasterFallback:${node.id}@${targetDpi}dpi`);
      }

      if (node.kind === 'group') {
        streamLines.push('q');
        for (const ch of node.children) emitNode(ch);
        streamLines.push('Q');
        return;
      }

      if (node.kind === 'path') {
        const pOps = pathDataToPdfOps(node.pathData, mediaH / Math.max(0.0001, scalePt));
        if (!pOps) return;
        streamLines.push('q');
        if (scalePt !== 1) {
          streamLines.push(`${roundCoord(scalePt, 4)} 0 0 ${roundCoord(scalePt, 4)} 0 0 cm`);
        }
        const tx = roundCoord(node.transform.tx + scene.originShift.tx, 2);
        const ty = roundCoord(-(node.transform.ty + scene.originShift.ty), 2);
        streamLines.push(`1 0 0 1 ${tx} ${ty} cm`);

        const hasFill = node.fill.kind === 'solid' || node.fill.kind === 'gradient';
        const hasStroke = Boolean(node.stroke);

        if (node.fill.kind === 'solid') {
          const [r, g, b] = hexToRgb01(node.fill.hex);
          streamLines.push(`${roundCoord(r, 3)} ${roundCoord(g, 3)} ${roundCoord(b, 3)} rg`);
        }
        if (node.stroke) {
          const capCode = node.stroke.cap === 'round' ? 1 : node.stroke.cap === 'square' ? 2 : 0;
          const joinCode = node.stroke.join === 'round' ? 1 : node.stroke.join === 'bevel' ? 2 : 0;
          streamLines.push(`${roundCoord(node.stroke.width, 2)} w`, `${capCode} J`, `${joinCode} j`);
          if (node.stroke.paint.kind === 'solid') {
            const [r, g, b] = hexToRgb01(node.stroke.paint.hex);
            streamLines.push(`${roundCoord(r, 3)} ${roundCoord(g, 3)} ${roundCoord(b, 3)} RG`);
          }
        }
        streamLines.push(pOps);
        const paintOp =
          hasFill && hasStroke
            ? node.fillRule === 'evenodd' ? 'B*' : 'B'
            : hasFill
              ? node.fillRule === 'evenodd' ? 'f*' : 'f'
              : 'S';
        streamLines.push(paintOp, 'Q');
        return;
      }

      if (node.kind === 'text') {
        const tx = roundCoord((node.transform.tx + scene.originShift.tx) * scalePt, 2);
        const ty = roundCoord(mediaH - (node.transform.ty + scene.originShift.ty) * scalePt, 2);
        const fSize = roundCoord(node.fontSize * scalePt, 2);
        streamLines.push('q');
        if (node.fill.kind === 'solid') {
          const [r, g, b] = hexToRgb01(node.fill.hex);
          streamLines.push(`${roundCoord(r, 3)} ${roundCoord(g, 3)} ${roundCoord(b, 3)} rg`);
        }
        streamLines.push(
          'BT',
          `/F1 ${fSize} Tf`,
          `${tx} ${ty} Td`,
          `(${escapePdfString(node.content)}) Tj`,
          'ET',
          'Q'
        );
      }
    };

    for (const n of scene.nodes) emitNode(n);
    streamLines.push('Q');

    if (includeCropMarks) {
      streamLines.push(buildCropMarksStream(trimLeft, trimBottom, trimRight, trimTop));
    }

    const contentStr = streamLines.join('\n');
    const contentId = addObj(`<< /Length ${contentStr.length} >>\nstream\n${contentStr}\nendstream`);
    const pageId = addObj(
      `<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${mediaW} ${mediaH}] /TrimBox [${trimLeft} ${trimBottom} ${trimRight} ${trimTop}] /Resources << /Font << /F1 ${fontId} 0 R >> >> /Contents ${contentId} 0 R >>`
    );
    pageIds.push(pageId);
  }

  objects[catalogId - 1] = `<< /Type /Catalog /Pages ${pagesId} 0 R >>`;
  objects[pagesId - 1] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageIds.length} >>`;

  // Serialize PDF with accurate byte offsets
  const chunks: string[] = ['%PDF-1.4\n'];
  const offsets: number[] = [0];
  let bytePos = chunks[0].length;

  for (let i = 0; i < objects.length; i += 1) {
    offsets.push(bytePos);
    const entry = `${i + 1} 0 obj\n${objects[i]}\nendobj\n`;
    chunks.push(entry);
    bytePos += entry.length;
  }

  const xrefStart = bytePos;
  chunks.push(`xref\n0 ${objects.length + 1}\n`);
  chunks.push('0000000000 65535 f \n');
  for (let i = 1; i < offsets.length; i += 1) {
    chunks.push(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
  }
  chunks.push(
    `trailer\n<< /Size ${objects.length + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`
  );

  return { bytes: strToU8(chunks.join('')), warnings };
}

function sanitizeFileSegment(raw: string): string {
  return raw
    .trim()
    .replace(/[<>:"/\\|?*\x00-\x1F]+/g, '_')
    .replace(/\s+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '') || 'untitled';
}

/**
 * Formats an output filename from template and guarantees uniqueness across a batch.
 */
export function formatExportFileName(
  template: string,
  tokens: {
    docName: string;
    artboardName: string;
    suffix?: string;
    ext: ExportFormat;
    scale?: number;
    dpi?: number;
    preset?: string;
  },
  usedNames: Set<string>
): string {
  const safeDoc = sanitizeFileSegment(tokens.docName);
  const safeAb = sanitizeFileSegment(tokens.artboardName);
  const safeSuffix = tokens.suffix ?? '';
  const safePreset = sanitizeFileSegment(tokens.preset ?? '');

  let rendered = template
    .replaceAll('{docName}', safeDoc)
    .replaceAll('{artboardName}', safeAb)
    .replaceAll('{suffix}', safeSuffix)
    .replaceAll('{ext}', tokens.ext)
    .replaceAll('{scale}', tokens.scale ? `${tokens.scale}x` : '')
    .replaceAll('{dpi}', tokens.dpi ? `${tokens.dpi}dpi` : '')
    .replaceAll('{preset}', safePreset);

  if (!rendered.toLowerCase().endsWith(`.${tokens.ext}`)) {
    rendered = `${rendered}.${tokens.ext}`;
  }

  const lower = rendered.toLowerCase();
  if (!usedNames.has(lower)) {
    usedNames.add(lower);
    return rendered;
  }

  // Duplicate filename protection: Artboard_1-2.png, Artboard_1-3.png
  const dotIdx = rendered.lastIndexOf('.');
  const stem = dotIdx > 0 ? rendered.slice(0, dotIdx) : rendered;
  const ext = dotIdx > 0 ? rendered.slice(dotIdx) : '';
  let counter = 2;
  while (usedNames.has(`${stem}-${counter}${ext}`.toLowerCase())) {
    counter += 1;
  }
  const unique = `${stem}-${counter}${ext}`;
  usedNames.add(unique.toLowerCase());
  return unique;
}

export interface BatchQueueOptions {
  assets?: Record<string, AssetPayload>;
  textOutliner?: (node: TextNode) => string | null;
  clampToMemoryGuard?: boolean;
  bundleAsZip?: boolean;
  signal?: AbortSignal;
  onProgress?: (progress: BatchExportProgressInfo) => void;
  /** Optional custom raster encoder (used in worker/headless environments) */
  customRasterEncoder?: RasterizeOptions['customEncoder'];
}

const FORMAT_MIME: Record<ExportFormat, string> = {
  svg: 'image/svg+xml',
  png: 'image/png',
  webp: 'image/webp',
  pdf: 'application/pdf',
};

export async function runExportBatchQueue(
  doc: VmPackDocument,
  swatches: SwatchesFile,
  job: ExportJob,
  options?: BatchQueueOptions
): Promise<BatchExportQueueResult> {
  const warnings: string[] = [];
  const artifacts: ExportArtifact[] = [];
  const usedNames = new Set<string>();

  const artboards = (() => {
    if (job.scope === 'allArtboards') {
      return job.artboardIds?.length
        ? doc.document.artboards.filter((a) => job.artboardIds!.includes(a.id))
        : doc.document.artboards;
    }
    const targetId = job.activeArtboardId ?? job.artboardIds?.[0];
    const match = doc.document.artboards.find((a) => a.id === targetId) ?? doc.document.artboards[0];
    return match ? [match] : [];
  })();

  const totalSteps = job.presets.reduce(
    (sum, p) => sum + (p.format === 'pdf' && job.scope === 'allArtboards' ? 1 : artboards.length),
    0
  );
  let completed = 0;

  const yieldTick = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

  for (const preset of job.presets) {
    if (options?.signal?.aborted) {
      return { artifacts, canceled: true, warnings };
    }

    // Multi-page PDF bundles all selected artboards into a single PDF document
    if (preset.format === 'pdf' && job.scope === 'allArtboards') {
      const scenes = artboards.map((ab) =>
        compileSceneForExport(doc, swatches, {
          scope: 'allArtboards',
          artboard: ab,
          includeBleed: preset.includeBleed,
          clipToArtboard: preset.clipToArtboard,
          outlineText: preset.outlineText,
          selectedNodeIds: job.selectedNodeIds,
          assets: options?.assets,
          textOutliner: options?.textOutliner,
        })
      );
      const pdf = writeCompiledScenesToPdfBytes(scenes, {
        dpi: preset.dpi ?? 300,
        includeCropMarks: preset.includeCropMarks ?? preset.includeBleed,
        transparentBg: preset.transparentBg,
        backgroundColor: preset.backgroundColor,
      });
      const fileName = formatExportFileName(
        job.fileNameTemplate,
        {
          docName: doc.document.title,
          artboardName: `${artboards.length}pages`,
          suffix: preset.suffix,
          ext: 'pdf',
          dpi: preset.dpi,
          preset: preset.label,
        },
        usedNames
      );
      const sceneWarnings = [...scenes.flatMap((s) => s.warnings), ...pdf.warnings];
      warnings.push(...sceneWarnings);
      artifacts.push({
        fileName,
        format: 'pdf',
        mimeType: FORMAT_MIME.pdf,
        artboardId: artboards.map((a) => a.id).join(','),
        artboardName: `${artboards.length} pages`,
        presetId: preset.id,
        bytes: pdf.bytes,
        width: scenes[0]?.exportBox.width ?? 0,
        height: scenes[0]?.exportBox.height ?? 0,
        warnings: sceneWarnings,
      });
      completed += 1;
      options?.onProgress?.({
        current: completed,
        total: totalSteps,
        currentFile: fileName,
        percent: totalSteps > 0 ? Math.round((completed / totalSteps) * 100) : 100,
      });
      await yieldTick();
      continue;
    }

    for (const ab of artboards) {
      if (options?.signal?.aborted) {
        return { artifacts, canceled: true, warnings };
      }

      const scene = compileSceneForExport(doc, swatches, {
        scope: job.scope,
        artboard: ab,
        includeBleed: preset.includeBleed,
        clipToArtboard: preset.clipToArtboard,
        outlineText: preset.outlineText,
        selectedNodeIds: job.selectedNodeIds,
        precision: preset.precision,
        assets: options?.assets,
        textOutliner: options?.textOutliner,
      });

      const fileName = formatExportFileName(
        job.fileNameTemplate,
        {
          docName: doc.document.title,
          artboardName: ab.name,
          suffix: preset.suffix,
          ext: preset.format,
          scale: preset.scale,
          dpi: preset.dpi,
          preset: preset.label,
        },
        usedNames
      );

      if (preset.format === 'svg') {
        const svg = writeCompiledSceneToSvg(scene, {
          precision: preset.precision ?? 2,
          embedAssets: preset.embedAssets ?? true,
          minify: preset.minify ?? false,
          transparentBg: preset.transparentBg,
          backgroundColor: preset.backgroundColor,
        });
        warnings.push(...scene.warnings);
        artifacts.push({
          fileName,
          format: 'svg',
          mimeType: FORMAT_MIME.svg,
          artboardId: ab.id,
          artboardName: ab.name,
          presetId: preset.id,
          bytes: strToU8(svg),
          width: scene.exportBox.width,
          height: scene.exportBox.height,
          warnings: scene.warnings,
        });
      } else if (preset.format === 'pdf') {
        const pdf = writeCompiledScenesToPdfBytes([scene], {
          dpi: preset.dpi ?? 300,
          includeCropMarks: preset.includeCropMarks ?? preset.includeBleed,
          transparentBg: preset.transparentBg,
          backgroundColor: preset.backgroundColor,
        });
        const allW = [...scene.warnings, ...pdf.warnings];
        warnings.push(...allW);
        artifacts.push({
          fileName,
          format: 'pdf',
          mimeType: FORMAT_MIME.pdf,
          artboardId: ab.id,
          artboardName: ab.name,
          presetId: preset.id,
          bytes: pdf.bytes,
          width: scene.exportBox.width,
          height: scene.exportBox.height,
          warnings: allW,
        });
      } else {
        const ras = await rasterizeCompiledScene(scene, preset, {
          clampToMemoryGuard: options?.clampToMemoryGuard,
          customEncoder: options?.customRasterEncoder,
        });
        const allW = [...scene.warnings, ...ras.warnings];
        warnings.push(...allW);
        artifacts.push({
          fileName,
          format: preset.format,
          mimeType: FORMAT_MIME[preset.format],
          artboardId: ab.id,
          artboardName: ab.name,
          presetId: preset.id,
          bytes: ras.bytes,
          width: ras.width,
          height: ras.height,
          warnings: allW,
        });
      }

      completed += 1;
      options?.onProgress?.({
        current: completed,
        total: totalSteps,
        currentFile: fileName,
        percent: totalSteps > 0 ? Math.round((completed / totalSteps) * 100) : 100,
      });
      await yieldTick();
    }
  }

  let zipBytes: Uint8Array | undefined;
  let zipFileName: string | undefined;
  if (options?.bundleAsZip && artifacts.length > 0) {
    const entries: Record<string, Uint8Array> = {};
    for (const a of artifacts) {
      entries[a.fileName] = a.bytes;
    }
    zipBytes = zipSync(entries, { level: 6 });
    zipFileName = `${sanitizeFileSegment(doc.document.title)}_export.zip`;
  }

  return { artifacts, zipBytes, zipFileName, canceled: false, warnings };
}

/**
 * Cross-platform save router:
 * - Android: bundles multi-file exports into a single .zip via Share Sheet / Downloads
 * - Windows / Web: dispatches individual artifacts (or .zip if provided)
 */
export async function saveBatchExportResult(
  result: BatchExportQueueResult,
  options?: { shareAfterSave?: boolean }
): Promise<{ savedCount: number; zipFileName?: string }> {
  if (result.canceled || result.artifacts.length === 0) {
    return { savedCount: 0 };
  }

  const preferZip =
    Boolean(result.zipBytes) &&
    (result.artifacts.length > 1 || isAndroidNativeBridgeAvailable());

  if (preferZip && result.zipBytes && result.zipFileName) {
    const ab = result.zipBytes.buffer.slice(
      result.zipBytes.byteOffset,
      result.zipBytes.byteOffset + result.zipBytes.byteLength
    ) as ArrayBuffer;
    const blob = new Blob([ab], { type: 'application/zip' });
    await dispatchExportFile(blob, result.zipFileName, {
      mimeType: 'application/zip',
      shareAfterSave: options?.shareAfterSave ?? isAndroidNativeBridgeAvailable(),
    });
    return { savedCount: result.artifacts.length, zipFileName: result.zipFileName };
  }

  let savedCount = 0;
  for (const a of result.artifacts) {
    const ab = a.bytes.buffer.slice(a.bytes.byteOffset, a.bytes.byteOffset + a.bytes.byteLength) as ArrayBuffer;
    const blob = new Blob([ab], { type: a.mimeType });
    const res = await dispatchExportFile(blob, a.fileName, {
      mimeType: a.mimeType,
      shareAfterSave: options?.shareAfterSave,
    });
    if (res.ok) savedCount += 1;
  }
  return { savedCount };
}
