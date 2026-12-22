import type {
  Artboard,
  ColorValue,
  LayerNode,
  PaintRef,
  PathCommand,
  PathNode,
  RasterNode,
  SceneNode,
  SwatchesFile,
  SwatchItem,
  TextNode,
  VmPackDocument,
} from '../engine/vmpack.types';

export type RasterFormat = 'png' | 'webp';

export interface RasterScalePreset {
  id: string;
  label: string;
  scale: number; // e.g. 0.5, 1, 2, 3
  maxPixels?: number; // default 36_000_000 (~36MP, Android OOM protection)
}

export const RASTER_SCALE_PRESETS: Record<string, RasterScalePreset> = {
  '1x': { id: '1x', label: '1x Standard', scale: 1 },
  '2x': { id: '2x', label: '2x Retina', scale: 2 },
  '3x': { id: '3x', label: '3x HiDPI', scale: 3 },
  '4x': { id: '4x', label: '4x Ultra', scale: 4 },
};

export interface RasterExportOptions {
  artboardId?: string;
  format: RasterFormat;
  scale: number;                 // 0.25..8
  quality?: number;              // WebP: 0..1 (default 0.9)
  includeBleed: boolean;
  clipToArtboard: boolean;
  transparentBg: boolean;
  backgroundColor?: string;      // used when transparentBg is false
  includeHiddenLayers?: boolean;
  maxPixels?: number;            // default 36_000_000 (Android: 16_000_000–24_000_000 recommended)
  resolveImageBitmap?: (assetRefId: string) => Promise<ImageBitmap | CanvasImageSource | null>;
  onWarning?: (warning: string) => void;
}

export interface RasterExportResult {
  blob: Blob;
  width: number;
  height: number;
  scaleUsed: number;
  format: RasterFormat;
  warnings: string[];
}

export function computeClampedRasterDimensions(
  boxW: number,
  boxH: number,
  requestedScale: number,
  maxPixels = 36_000_000
): { width: number; height: number; scaleUsed: number; clamped: boolean; warning?: string } {
  let effectiveScale = Math.max(0.1, requestedScale);
  let outW = Math.max(1, Math.round(boxW * effectiveScale));
  let outH = Math.max(1, Math.round(boxH * effectiveScale));

  if (outW * outH > maxPixels) {
    const ratio = Math.sqrt(maxPixels / (outW * outH));
    effectiveScale = effectiveScale * ratio;
    outW = Math.max(1, Math.round(boxW * effectiveScale));
    outH = Math.max(1, Math.round(boxH * effectiveScale));
    const warning = `Clamped export scale to ${effectiveScale.toFixed(2)}x (${outW}x${outH}) to stay within ${maxPixels} px limit.`;
    return { width: outW, height: outH, scaleUsed: effectiveScale, clamped: true, warning };
  }

  return { width: outW, height: outH, scaleUsed: effectiveScale, clamped: false };
}

function buildSwatchMap(swatches: SwatchesFile): Map<string, SwatchItem> {
  const map = new Map<string, SwatchItem>();
  for (const group of swatches.groups ?? []) {
    for (const item of group.items ?? []) {
      map.set(item.id, item);
    }
  }
  return map;
}

function colorToRgba(color: ColorValue): string {
  const alpha = Math.max(0, Math.min(1, color.alpha ?? 1));
  if (color.rgba) {
    const [r, g, b, a] = color.rgba;
    const R = Math.round(Math.max(0, Math.min(1, r)) * 255);
    const G = Math.round(Math.max(0, Math.min(1, g)) * 255);
    const B = Math.round(Math.max(0, Math.min(1, b)) * 255);
    return `rgba(${R}, ${G}, ${B}, ${Math.max(0, Math.min(1, a * alpha))})`;
  }
  if (color.hex) {
    const hex = color.hex.replace('#', '');
    const R = parseInt(hex.slice(0, 2), 16) || 0;
    const G = parseInt(hex.slice(2, 4), 16) || 0;
    const B = parseInt(hex.slice(4, 6), 16) || 0;
    return `rgba(${R}, ${G}, ${B}, ${alpha})`;
  }
  if (color.cmyk) {
    const [c, m, y, k] = color.cmyk.map((v) => v / 100);
    const R = Math.round(255 * (1 - c) * (1 - k));
    const G = Math.round(255 * (1 - m) * (1 - k));
    const B = Math.round(255 * (1 - y) * (1 - k));
    return `rgba(${R}, ${G}, ${B}, ${alpha})`;
  }
  return `rgba(0, 0, 0, ${alpha})`;
}

function resolveCanvasPaint(
  ctx: OffscreenCanvasRenderingContext2D,
  paint: PaintRef | undefined,
  swatchMap: Map<string, SwatchItem>,
  bounds: { x: number; y: number; w: number; h: number }
): string | CanvasGradient | null {
  if (!paint || paint.type === 'none') return null;
  if (paint.type === 'color') return colorToRgba(paint.color);

  const swatch = swatchMap.get(paint.refId);
  if (!swatch) return null;
  if (swatch.type === 'solid') return colorToRgba(swatch.color);

  if (swatch.type === 'linearGradient') {
    const rad = ((swatch.angleDeg ?? 0) * Math.PI) / 180;
    const cx = bounds.x + bounds.w / 2;
    const cy = bounds.y + bounds.h / 2;
    const r = Math.hypot(bounds.w, bounds.h) / 2;
    const grad = ctx.createLinearGradient(
      cx - Math.cos(rad) * r,
      cy - Math.sin(rad) * r,
      cx + Math.cos(rad) * r,
      cy + Math.sin(rad) * r
    );
    for (const stop of swatch.stops) {
      grad.addColorStop(Math.max(0, Math.min(1, stop.offset)), colorToRgba(stop.color));
    }
    return grad;
  }

  const grad = ctx.createRadialGradient(
    bounds.x + bounds.w / 2,
    bounds.y + bounds.h / 2,
    0,
    bounds.x + bounds.w / 2,
    bounds.y + bounds.h / 2,
    Math.max(bounds.w, bounds.h) / 2
  );
  for (const stop of swatch.stops) {
    grad.addColorStop(Math.max(0, Math.min(1, stop.offset)), colorToRgba(stop.color));
  }
  return grad;
}

function tracePathCommands(ctx: OffscreenCanvasRenderingContext2D, commands: PathCommand[]): void {
  ctx.beginPath();
  for (const cmd of commands) {
    if (cmd.op === 'M') ctx.moveTo(cmd.x, cmd.y);
    else if (cmd.op === 'L') ctx.lineTo(cmd.x, cmd.y);
    else if (cmd.op === 'C') ctx.bezierCurveTo(cmd.x1, cmd.y1, cmd.x2, cmd.y2, cmd.x, cmd.y);
    else if (cmd.op === 'Z') ctx.closePath();
  }
}

function mapBlendMode(mode: string): GlobalCompositeOperation {
  const allowed: GlobalCompositeOperation[] = [
    'source-over',
    'multiply',
    'screen',
    'overlay',
    'darken',
    'lighten',
    'color-dodge',
    'color-burn',
    'hard-light',
    'soft-light',
    'difference',
    'exclusion',
  ];
  if (mode === 'normal') return 'source-over';
  return allowed.includes(mode as GlobalCompositeOperation)
    ? (mode as GlobalCompositeOperation)
    : 'source-over';
}

async function renderPath(
  ctx: OffscreenCanvasRenderingContext2D,
  node: PathNode,
  swatchMap: Map<string, SwatchItem>
): Promise<void> {
  // Approximate local bounds for gradient sizing
  let minX = 0;
  let minY = 0;
  let maxX = 100;
  let maxY = 100;
  const pts = node.geometry.commands.flatMap((c) =>
    c.op === 'Z' ? [] : [{ x: c.x, y: c.y }]
  );
  if (pts.length > 0) {
    minX = Math.min(...pts.map((p) => p.x));
    minY = Math.min(...pts.map((p) => p.y));
    maxX = Math.max(...pts.map((p) => p.x));
    maxY = Math.max(...pts.map((p) => p.y));
  }
  const bounds = { x: minX, y: minY, w: Math.max(1, maxX - minX), h: Math.max(1, maxY - minY) };

  tracePathCommands(ctx, node.geometry.commands);

  const fillPaint = resolveCanvasPaint(ctx, node.appearance.fill, swatchMap, bounds);
  if (fillPaint) {
    ctx.fillStyle = fillPaint;
    ctx.fill(node.geometry.fillRule ?? 'nonzero');
  }

  const stroke = node.appearance.stroke;
  if (stroke && stroke.width > 0) {
    const strokePaint = resolveCanvasPaint(ctx, stroke.color, swatchMap, bounds);
    if (strokePaint) {
      ctx.strokeStyle = strokePaint;
      ctx.lineWidth = stroke.width;
      ctx.lineCap = stroke.cap;
      ctx.lineJoin = stroke.join;
      if (stroke.miterLimit !== undefined) ctx.miterLimit = stroke.miterLimit;
      if (stroke.dashArray?.length) ctx.setLineDash(stroke.dashArray);
      if (stroke.dashOffset !== undefined) ctx.lineDashOffset = stroke.dashOffset;
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }
}

function renderText(
  ctx: OffscreenCanvasRenderingContext2D,
  node: TextNode,
  swatchMap: Map<string, SwatchItem>
): void {
  const fillPaint = resolveCanvasPaint(ctx, node.appearance.fill, swatchMap, {
    x: 0,
    y: -node.text.fontSize,
    w: Math.max(1, node.text.content.length * node.text.fontSize * 0.6),
    h: node.text.fontSize * 1.2,
  });
  if (!fillPaint) return;

  ctx.font = `${node.text.fontStyle} ${node.text.fontSize}px "${node.text.fontFamily}", sans-serif`;
  ctx.textAlign = node.text.align === 'justify' ? 'left' : node.text.align;
  ctx.fillStyle = fillPaint;
  ctx.fillText(node.text.content, 0, 0);
}

async function renderNode(
  ctx: OffscreenCanvasRenderingContext2D,
  node: SceneNode,
  swatchMap: Map<string, SwatchItem>,
  options: RasterExportOptions,
  warnings: string[]
): Promise<void> {
  if (!node.visible) return;

  ctx.save();
  const t = node.transform;
  ctx.translate(t.tx, t.ty);
  if (t.rotationDeg !== 0) ctx.rotate((t.rotationDeg * Math.PI) / 180);
  if (t.sx !== 1 || t.sy !== 1) ctx.scale(t.sx, t.sy);

  ctx.globalAlpha = ctx.globalAlpha * Math.max(0, Math.min(1, node.opacity));
  ctx.globalCompositeOperation = mapBlendMode(node.blendMode);

  if (node.type === 'path') {
    await renderPath(ctx, node, swatchMap);
  } else if (node.type === 'text') {
    renderText(ctx, node, swatchMap);
  } else if (node.type === 'group') {
    for (const child of node.children) {
      await renderNode(ctx, child, swatchMap, options, warnings);
    }
  } else if (node.type === 'raster') {
    const rNode = node as RasterNode;
    const source = await options.resolveImageBitmap?.(rNode.assetRefId);
    if (source) {
      ctx.drawImage(source, 0, 0, rNode.naturalWidth, rNode.naturalHeight);
    } else {
      const msg = `Skipped raster node "${rNode.id}" (missing asset "${rNode.assetRefId}").`;
      warnings.push(msg);
      options.onWarning?.(msg);
    }
  }

  ctx.restore();
}

export async function exportArtboardToRaster(
  doc: VmPackDocument,
  swatches: SwatchesFile,
  options: RasterExportOptions
): Promise<RasterExportResult> {
  if (typeof OffscreenCanvas === 'undefined') {
    throw new Error('OffscreenCanvas is not available in this runtime.');
  }

  const artboard: Artboard | undefined = options.artboardId
    ? doc.document.artboards.find((a) => a.id === options.artboardId)
    : doc.document.artboards[0];

  if (!artboard) {
    throw new Error('No matching artboard found for raster export.');
  }

  const boxX = options.includeBleed ? artboard.x - artboard.bleed.left : artboard.x;
  const boxY = options.includeBleed ? artboard.y - artboard.bleed.top : artboard.y;
  const boxW = options.includeBleed
    ? artboard.width + artboard.bleed.left + artboard.bleed.right
    : artboard.width;
  const boxH = options.includeBleed
    ? artboard.height + artboard.bleed.top + artboard.bleed.bottom
    : artboard.height;

  const warnings: string[] = [];
  const maxPixels = options.maxPixels ?? 36_000_000;
  const dims = computeClampedRasterDimensions(boxW, boxH, options.scale, maxPixels);
  const { width: outW, height: outH, scaleUsed: effectiveScale } = dims;

  if (dims.clamped && dims.warning) {
    warnings.push(dims.warning);
    options.onWarning?.(dims.warning);
  }

  const canvas = new OffscreenCanvas(outW, outH);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Failed to acquire 2D context from OffscreenCanvas.');
  }

  ctx.save();
  ctx.scale(effectiveScale, effectiveScale);

  if (!options.transparentBg) {
    ctx.fillStyle = options.backgroundColor ?? '#FFFFFF';
    ctx.fillRect(0, 0, boxW, boxH);
  }

  if (options.clipToArtboard) {
    ctx.beginPath();
    ctx.rect(0, 0, boxW, boxH);
    ctx.clip();
  }

  ctx.translate(-boxX, -boxY);

  const swatchMap = buildSwatchMap(swatches);
  for (const layer of doc.layers as LayerNode[]) {
    if (!layer.visible && !options.includeHiddenLayers) continue;
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, layer.opacity));
    ctx.globalCompositeOperation = mapBlendMode(layer.blendMode);
    for (const child of layer.children) {
      await renderNode(ctx, child, swatchMap, options, warnings);
    }
    ctx.restore();
  }

  ctx.restore();

  const mimeType = options.format === 'webp' ? 'image/webp' : 'image/png';
  const blob = await canvas.convertToBlob({
    type: mimeType,
    quality: options.format === 'webp' ? (options.quality ?? 0.9) : undefined,
  });

  return {
    blob,
    width: outW,
    height: outH,
    scaleUsed: effectiveScale,
    format: options.format,
    warnings,
  };
}
