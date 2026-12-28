import fontkit from '@pdf-lib/fontkit';
import {
  PDFDocument,
  PDFName,
  PDFNumber,
  StandardFonts,
  clip,
  closePath,
  endPath,
  lineTo,
  moveTo,
  popGraphicsState,
  pushGraphicsState,
  rgb,
  type PDFFont,
  type PDFPage,
} from 'pdf-lib';
import { loadFontBuffer } from '../engine/fontOutlineEngine';
import { precomputeHarfBuzzPdfOutlines } from './pdfBanglaOutliner';
import type {
  ColorValue,
  PaintRef,
  PathCommand,
  PathNode,
  PdfBoxRect,
  PdfPageSpec,
  PdfWriterAdapter,
  RasterNode,
  SceneNode,
  SwatchesFile,
  SwatchItem,
  TextNode,
  Transform2D,
} from './pdfExporter';
import type { EmbeddedAssetPayload, RasterAssetLookup } from './svgExporter';
import { exportArtboardToRaster } from './rasterExporter';
import type { VmPackDocument } from '../engine/vmpack.types';

export interface PdfLibWriterOptions {
  /**
   * Optional rasterizer hook for pages/nodes with active effects
   * (e.g. dropShadow, gaussianBlur) when spec.rasterizeEffects is true.
   */
  renderPageRasterFallback?: (
    spec: PdfPageSpec,
    swatches: SwatchesFile
  ) => Promise<{ pngBytes: Uint8Array; width: number; height: number } | null>;
  /**
   * Optional lookup for embedded raster assets referenced by RasterNode.assetRefId.
   */
  resolveRasterAsset?: RasterAssetLookup;
  /**
   * Optional hook converting a TextNode into vector outline SVG paths (for outlineText / Bangla HarfBuzz).
   */
  outlineTextToSvgPaths?: (node: TextNode) => string[] | null;
  /**
   * When true, automatically pre-shapes Bengali text nodes into HarfBuzz WASM vector outlines
   * so complex conjuncts (juktakkhor) render identically across every PDF viewer.
   */
  outlineBengaliWithHarfBuzz?: boolean;
  /**
   * Clip vector content to the BleedBox (default true).
   */
  clipToBleedBox?: boolean;
  producer?: string;
}

function toPdfRectArray(doc: PDFDocument, rect: PdfBoxRect, pageHeight: number) {
  // PDF coordinate system has origin at bottom-left
  const yBottom = pageHeight - (rect.y + rect.height);
  return doc.context.obj([
    PDFNumber.of(rect.x),
    PDFNumber.of(yBottom),
    PDFNumber.of(rect.x + rect.width),
    PDFNumber.of(yBottom + rect.height),
  ]);
}

function parseHexRgb(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  const r = (parseInt(full.slice(0, 2), 16) || 0) / 255;
  const g = (parseInt(full.slice(2, 4), 16) || 0) / 255;
  const b = (parseInt(full.slice(4, 6), 16) || 0) / 255;
  return { r, g, b };
}

function colorToPdfRgb(color: ColorValue): { color: ReturnType<typeof rgb>; opacity: number } {
  const alpha = Math.max(0, Math.min(1, color.alpha ?? 1));
  if (color.hex) {
    const { r, g, b } = parseHexRgb(color.hex);
    return { color: rgb(r, g, b), opacity: alpha };
  }
  if (color.rgba) {
    const [r, g, b, a] = color.rgba;
    return {
      color: rgb(
        Math.max(0, Math.min(1, r)),
        Math.max(0, Math.min(1, g)),
        Math.max(0, Math.min(1, b))
      ),
      opacity: Math.max(0, Math.min(1, a * alpha)),
    };
  }
  if (color.cmyk) {
    const [c, m, y, k] = color.cmyk.map((v) => v / 100);
    return {
      color: rgb((1 - c) * (1 - k), (1 - m) * (1 - k), (1 - y) * (1 - k)),
      opacity: alpha,
    };
  }
  return { color: rgb(0, 0, 0), opacity: alpha };
}

function interpolateColor(
  a: { r: number; g: number; b: number; a: number },
  b: { r: number; g: number; b: number; a: number },
  t: number
): { color: ReturnType<typeof rgb>; opacity: number } {
  const u = Math.max(0, Math.min(1, t));
  return {
    color: rgb(a.r + (b.r - a.r) * u, a.g + (b.g - a.g) * u, a.b + (b.b - a.b) * u),
    opacity: a.a + (b.a - a.a) * u,
  };
}

function colorToRgba01(color: ColorValue): { r: number; g: number; b: number; a: number } {
  const alpha = Math.max(0, Math.min(1, color.alpha ?? 1));
  if (color.hex) {
    const { r, g, b } = parseHexRgb(color.hex);
    return { r, g, b, a: alpha };
  }
  if (color.rgba) {
    const [r, g, b, a] = color.rgba;
    return {
      r: Math.max(0, Math.min(1, r)),
      g: Math.max(0, Math.min(1, g)),
      b: Math.max(0, Math.min(1, b)),
      a: Math.max(0, Math.min(1, a * alpha)),
    };
  }
  if (color.cmyk) {
    const [c, m, y, k] = color.cmyk.map((v) => v / 100);
    return {
      r: (1 - c) * (1 - k),
      g: (1 - m) * (1 - k),
      b: (1 - y) * (1 - k),
      a: alpha,
    };
  }
  return { r: 0, g: 0, b: 0, a: alpha };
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

function resolveSolidPaint(
  paint: PaintRef | undefined,
  swatchMap: Map<string, SwatchItem>
): { color: ReturnType<typeof rgb>; opacity: number } | null {
  if (!paint || paint.type === 'none') return null;
  if (paint.type === 'color') return colorToPdfRgb(paint.color);

  const swatch = swatchMap.get(paint.refId);
  if (!swatch) return null;
  if (swatch.type === 'solid') return colorToPdfRgb(swatch.color);

  const firstStop = swatch.stops[0];
  return firstStop ? colorToPdfRgb(firstStop.color) : null;
}

function resolveGradientSwatch(
  paint: PaintRef | undefined,
  swatchMap: Map<string, SwatchItem>
): Extract<SwatchItem, { type: 'linearGradient' | 'radialGradient' }> | null {
  if (!paint || paint.type !== 'swatchRef') return null;
  const sw = swatchMap.get(paint.refId);
  if (!sw || sw.type === 'solid' || sw.stops.length < 2) return null;
  return sw;
}

function sampleGradientStops(
  stops: Array<{ offset: number; color: ColorValue }>,
  t: number
): { color: ReturnType<typeof rgb>; opacity: number } {
  const sorted = [...stops].sort((a, b) => a.offset - b.offset);
  if (t <= sorted[0].offset) {
    return colorToPdfRgb(sorted[0].color);
  }
  const last = sorted[sorted.length - 1];
  if (t >= last.offset) {
    return colorToPdfRgb(last.color);
  }
  for (let i = 0; i < sorted.length - 1; i += 1) {
    const s0 = sorted[i];
    const s1 = sorted[i + 1];
    if (t >= s0.offset && t <= s1.offset) {
      const span = Math.max(1e-6, s1.offset - s0.offset);
      const localT = (t - s0.offset) / span;
      return interpolateColor(colorToRgba01(s0.color), colorToRgba01(s1.color), localT);
    }
  }
  return colorToPdfRgb(sorted[0].color);
}

function applyTransformPoint(
  x: number,
  y: number,
  t: Transform2D,
  shift: { tx: number; ty: number },
  pageHeight: number
): { x: number; y: number } {
  const rad = (t.rotationDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const sx = x * t.sx;
  const sy = y * t.sy;
  const rx = sx * cos - sy * sin;
  const ry = sx * sin + sy * cos;
  const worldX = rx + t.tx + shift.tx;
  const worldY = ry + t.ty + shift.ty;
  return { x: worldX, y: pageHeight - worldY };
}

function computeTransformedBounds(
  commands: PathCommand[],
  t: Transform2D,
  shift: { tx: number; ty: number },
  pageHeight: number
): { minX: number; maxX: number; minY: number; maxY: number } | null {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  const push = (x: number, y: number) => {
    const p = applyTransformPoint(x, y, t, shift, pageHeight);
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  };
  for (const cmd of commands) {
    if (cmd.op === 'M' || cmd.op === 'L') push(cmd.x, cmd.y);
    else if (cmd.op === 'C') {
      push(cmd.x1, cmd.y1);
      push(cmd.x2, cmd.y2);
      push(cmd.x, cmd.y);
    }
  }
  if (!Number.isFinite(minX)) return null;
  return { minX, maxX, minY, maxY };
}

function pathCommandsToSvgPath(
  commands: PathCommand[],
  t: Transform2D,
  shift: { tx: number; ty: number },
  pageHeight: number
): string {
  const parts: string[] = [];
  for (const cmd of commands) {
    if (cmd.op === 'M') {
      const p = applyTransformPoint(cmd.x, cmd.y, t, shift, pageHeight);
      parts.push(`M ${p.x} ${p.y}`);
    } else if (cmd.op === 'L') {
      const p = applyTransformPoint(cmd.x, cmd.y, t, shift, pageHeight);
      parts.push(`L ${p.x} ${p.y}`);
    } else if (cmd.op === 'C') {
      const p1 = applyTransformPoint(cmd.x1, cmd.y1, t, shift, pageHeight);
      const p2 = applyTransformPoint(cmd.x2, cmd.y2, t, shift, pageHeight);
      const p3 = applyTransformPoint(cmd.x, cmd.y, t, shift, pageHeight);
      parts.push(`C ${p1.x} ${p1.y} ${p2.x} ${p2.y} ${p3.x} ${p3.y}`);
    } else if (cmd.op === 'Z') {
      parts.push('Z');
    }
  }
  return parts.join(' ');
}

function base64ToUint8Array(base64: string): Uint8Array {
  const clean = base64.replace(/^data:[^;]+;base64,/, '');
  if (typeof atob === 'function') {
    const bin = atob(clean);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
    return out;
  }
  return new Uint8Array(Buffer.from(clean, 'base64'));
}

function pickStandardFontName(fontFamily: string, fontStyle: string): StandardFonts {
  const fam = fontFamily.toLowerCase();
  const sty = fontStyle.toLowerCase();
  const bold = sty.includes('bold') || sty.includes('700') || sty.includes('600');
  const italic = sty.includes('italic') || sty.includes('oblique');
  if (fam.includes('times') || fam.includes('serif') || fam.includes('georgia')) {
    if (bold && italic) return StandardFonts.TimesRomanBoldItalic;
    if (bold) return StandardFonts.TimesRomanBold;
    if (italic) return StandardFonts.TimesRomanItalic;
    return StandardFonts.TimesRoman;
  }
  if (fam.includes('courier') || fam.includes('mono') || fam.includes('code')) {
    if (bold && italic) return StandardFonts.CourierBoldOblique;
    if (bold) return StandardFonts.CourierBold;
    if (italic) return StandardFonts.CourierOblique;
    return StandardFonts.Courier;
  }
  if (bold && italic) return StandardFonts.HelveticaBoldOblique;
  if (bold) return StandardFonts.HelveticaBold;
  if (italic) return StandardFonts.HelveticaOblique;
  return StandardFonts.Helvetica;
}

function sanitizeWinAnsiText(input: string): string {
  // Replace non-WinAnsi characters safely so pdf-lib StandardFonts never throw during export
  return input.replace(/[^\x09\x0A\x0D\x20-\x7E\xA0-\xFF]/g, '?');
}

/**
 * Helper wiring rasterExporter (OffscreenCanvas) into PdfLibWriterAdapter's
 * renderPageRasterFallback hook for hybrid vector + raster FX PDF export.
 */
export function createPdfRasterFallbackRenderer(
  doc: VmPackDocument,
  options?: { resolveRasterAsset?: RasterAssetLookup; scale?: number }
): NonNullable<PdfLibWriterOptions['renderPageRasterFallback']> {
  return async (spec, swatches) => {
    if (typeof OffscreenCanvas === 'undefined') return null;
    const scale = options?.scale ?? Math.max(1, Math.min(4, spec.dpi / 72));
    const result = await exportArtboardToRaster(doc, swatches, {
      artboardId: spec.artboardId,
      format: 'png',
      scale,
      includeBleed: spec.bleedBox.width > spec.trimBox.width || spec.bleedBox.height > spec.trimBox.height,
      clipToArtboard: true,
      transparentBg: false,
      backgroundColor: '#FFFFFF',
    });
    const arrayBuffer = await result.blob.arrayBuffer();
    return {
      pngBytes: new Uint8Array(arrayBuffer),
      width: result.width,
      height: result.height,
    };
  };
}

export class PdfLibWriterAdapter implements PdfWriterAdapter {
  private doc: PDFDocument | null = null;
  private fontCache = new Map<string, PDFFont>();
  private activePageOutliner?: (node: TextNode) => string[] | null;

  constructor(private readonly options: PdfLibWriterOptions = {}) {}

  async createDocument(meta: { title: string; colorSpaceHint: string }): Promise<void> {
    const pdfDoc = await PDFDocument.create();
    pdfDoc.registerFontkit(fontkit);
    pdfDoc.setTitle(meta.title);
    pdfDoc.setProducer(this.options.producer ?? 'Vector Master PDF Exporter');
    pdfDoc.setSubject(`ColorSpaceHint: ${meta.colorSpaceHint}`);
    this.doc = pdfDoc;
    this.fontCache.clear();
  }

  private async getFont(fontName: StandardFonts): Promise<PDFFont> {
    if (!this.doc) throw new Error('PdfLibWriterAdapter document not initialized.');
    const key = `std:${fontName}`;
    let cached = this.fontCache.get(key);
    if (!cached) {
      cached = await this.doc.embedFont(fontName);
      this.fontCache.set(key, cached);
    }
    return cached;
  }

  private async getEmbeddedUnicodeFont(
    fontFamily: string,
    fontStyle: string,
    text: string
  ): Promise<{ font: PDFFont; isUnicode: boolean }> {
    if (!this.doc) throw new Error('PdfLibWriterAdapter document not initialized.');
    const hasBengali = /[\u0980-\u09FF]/.test(text);
    const effectiveFamily =
      hasBengali && !/bengali|siliguri/i.test(fontFamily) ? 'Noto Sans Bengali' : fontFamily;
    const sty = String(fontStyle || 'normal').toLowerCase();
    const weight = sty.includes('bold') || sty.includes('700') || sty.includes('600') ? 700 : 400;
    try {
      const { urlPath, buffer } = await loadFontBuffer(effectiveFamily, weight, fontStyle);
      const cacheKey = `ttf:${urlPath}`;
      let cached = this.fontCache.get(cacheKey);
      if (!cached) {
        cached = await this.doc.embedFont(new Uint8Array(buffer), { subset: true });
        this.fontCache.set(cacheKey, cached);
      }
      return { font: cached, isUnicode: true };
    } catch {
      const fallback = await this.getFont(pickStandardFontName(fontFamily, fontStyle));
      return { font: fallback, isUnicode: false };
    }
  }

  async addPage(spec: PdfPageSpec, swatches: SwatchesFile): Promise<void> {
    if (!this.doc) {
      throw new Error('PdfLibWriterAdapter.createDocument() must be called before addPage().');
    }

    const pageWidth = spec.mediaBox.width;
    const pageHeight = spec.mediaBox.height;
    const page = this.doc.addPage([pageWidth, pageHeight]);

    // Set TrimBox and BleedBox (MediaBox is already [0, 0, pageWidth, pageHeight])
    page.node.set(PDFName.of('TrimBox'), toPdfRectArray(this.doc, spec.trimBox, pageHeight));
    page.node.set(PDFName.of('BleedBox'), toPdfRectArray(this.doc, spec.bleedBox, pageHeight));

    const shouldClip = this.options.clipToBleedBox !== false;
    const clipRect = spec.bleedBox;
    const clipYBottom = pageHeight - (clipRect.y + clipRect.height);

    if (shouldClip) {
      page.pushOperators(
        pushGraphicsState(),
        moveTo(clipRect.x, clipYBottom),
        lineTo(clipRect.x + clipRect.width, clipYBottom),
        lineTo(clipRect.x + clipRect.width, clipYBottom + clipRect.height),
        lineTo(clipRect.x, clipYBottom + clipRect.height),
        closePath(),
        clip(),
        endPath()
      );
    }

    // Optional hybrid raster fallback when active raster effects exist
    if (spec.rasterizeEffects && this.options.renderPageRasterFallback) {
      const raster = await this.options.renderPageRasterFallback(spec, swatches);
      if (raster) {
        const embedded = await this.doc.embedPng(raster.pngBytes);
        page.drawImage(embedded, {
          x: spec.bleedBox.x,
          y: clipYBottom,
          width: spec.bleedBox.width,
          height: spec.bleedBox.height,
        });
      }
    } else {
      let pageOutliner = this.options.outlineTextToSvgPaths;
      if (!pageOutliner && this.options.outlineBengaliWithHarfBuzz) {
        const textNodes: TextNode[] = [];
        const collectText = (list: SceneNode[]) => {
          for (const n of list) {
            if (!n.visible) continue;
            if (n.type === 'text') textNodes.push(n);
            else if (n.type === 'group') collectText(n.children);
          }
        };
        for (const layer of spec.layers) {
          if (layer.visible) collectText(layer.children);
        }
        pageOutliner = await precomputeHarfBuzzPdfOutlines(textNodes, spec.contentShift, pageHeight, {
          bengaliOnly: true,
        });
      }
      const prevOutliner = this.activePageOutliner;
      this.activePageOutliner = pageOutliner;
      try {
        const swatchMap = buildSwatchMap(swatches);
        for (const layer of spec.layers) {
          if (!layer.visible) continue;
          for (const child of layer.children) {
            await this.drawSceneNode(page, child, swatchMap, spec.contentShift, pageHeight, layer.opacity);
          }
        }
      } finally {
        this.activePageOutliner = prevOutliner;
      }
    }

    if (shouldClip) {
      page.pushOperators(popGraphicsState());
    }

    // Draw Crop Marks outside the clip region in registration black (#000000 / K=100%)
    for (const mark of spec.cropMarks) {
      page.drawLine({
        start: { x: mark.x1, y: pageHeight - mark.y1 },
        end: { x: mark.x2, y: pageHeight - mark.y2 },
        thickness: mark.strokeWidthPt,
        color: rgb(0, 0, 0),
      });
    }
  }

  private async drawSceneNode(
    page: PDFPage,
    node: SceneNode,
    swatchMap: Map<string, SwatchItem>,
    shift: { tx: number; ty: number },
    pageHeight: number,
    parentOpacity: number
  ): Promise<void> {
    if (!node.visible) return;
    const effectiveOpacity = parentOpacity * node.opacity;

    if (node.type === 'path') {
      this.drawPathNode(page, node, swatchMap, shift, pageHeight, effectiveOpacity);
    } else if (node.type === 'text') {
      await this.drawTextNode(page, node, swatchMap, shift, pageHeight, effectiveOpacity);
    } else if (node.type === 'raster') {
      await this.drawRasterNode(page, node, shift, pageHeight, effectiveOpacity);
    } else if (node.type === 'group') {
      for (const child of node.children) {
        await this.drawSceneNode(page, child, swatchMap, shift, pageHeight, effectiveOpacity);
      }
    }
  }

  private drawPathNode(
    page: PDFPage,
    node: PathNode,
    swatchMap: Map<string, SwatchItem>,
    shift: { tx: number; ty: number },
    pageHeight: number,
    opacity: number
  ): void {
    const svgD = pathCommandsToSvgPath(node.geometry.commands, node.transform, shift, pageHeight);
    if (!svgD) return;

    const grad = resolveGradientSwatch(node.appearance.fill, swatchMap);
    const fill = resolveSolidPaint(node.appearance.fill, swatchMap);
    const stroke = node.appearance.stroke
      ? resolveSolidPaint(node.appearance.stroke.color, swatchMap)
      : null;

    if (grad) {
      const bounds = computeTransformedBounds(
        node.geometry.commands,
        node.transform,
        shift,
        pageHeight
      );
      if (bounds) {
        const w = Math.max(1, bounds.maxX - bounds.minX);
        const h = Math.max(1, bounds.maxY - bounds.minY);
        const bands = 16;
        page.pushOperators(pushGraphicsState());
        if (grad.type === 'linearGradient') {
          const angleRad = (((grad.angleDeg ?? 0) % 360) * Math.PI) / 180;
          const isVertical = Math.abs(Math.sin(angleRad)) > Math.abs(Math.cos(angleRad));
          for (let i = 0; i < bands; i += 1) {
            const t = i / (bands - 1);
            const sample = sampleGradientStops(grad.stops, t);
            if (isVertical) {
              const stepH = h / bands;
              page.drawRectangle({
                x: bounds.minX,
                y: bounds.maxY - (i + 1) * stepH,
                width: w,
                height: stepH + 0.5,
                color: sample.color,
                opacity: sample.opacity * opacity,
              });
            } else {
              const stepW = w / bands;
              page.drawRectangle({
                x: bounds.minX + i * stepW,
                y: bounds.minY,
                width: stepW + 0.5,
                height: h,
                color: sample.color,
                opacity: sample.opacity * opacity,
              });
            }
          }
        } else {
          // Radial gradient layered ellipses from outer to inner
          const cx = bounds.minX + w / 2;
          const cy = bounds.minY + h / 2;
          const maxRx = w / 2;
          const maxRy = h / 2;
          for (let i = 0; i < bands; i += 1) {
            const ratio = 1 - i / bands;
            const sample = sampleGradientStops(grad.stops, ratio);
            page.drawEllipse({
              x: cx,
              y: cy,
              xScale: Math.max(0.5, maxRx * ratio),
              yScale: Math.max(0.5, maxRy * ratio),
              color: sample.color,
              opacity: sample.opacity * opacity,
            });
          }
        }
        page.pushOperators(popGraphicsState());
      } else if (fill) {
        page.drawSvgPath(svgD, {
          color: fill.color,
          opacity: fill.opacity * opacity,
        });
      }

      if (stroke && node.appearance.stroke) {
        page.drawSvgPath(svgD, {
          borderColor: stroke.color,
          borderWidth: node.appearance.stroke.width,
          borderOpacity: stroke.opacity * opacity,
        });
      }
      return;
    }

    page.drawSvgPath(svgD, {
      color: fill?.color,
      opacity: fill ? fill.opacity * opacity : opacity,
      borderColor: stroke?.color,
      borderWidth: stroke && node.appearance.stroke ? node.appearance.stroke.width : 0,
      borderOpacity: stroke ? stroke.opacity * opacity : undefined,
    });
  }

  private async drawTextNode(
    page: PDFPage,
    node: TextNode,
    swatchMap: Map<string, SwatchItem>,
    shift: { tx: number; ty: number },
    pageHeight: number,
    opacity: number
  ): Promise<void> {
    const fill = resolveSolidPaint(node.appearance.fill, swatchMap) ?? {
      color: rgb(0, 0, 0),
      opacity: 1,
    };

    // Prefer vector glyph outlines if caller provides an OpenType/HarfBuzz outliner
    const outlined = (this.activePageOutliner ?? this.options.outlineTextToSvgPaths)?.(node);
    if (outlined && outlined.length > 0) {
      for (const d of outlined) {
        page.drawSvgPath(d, {
          color: fill.color,
          opacity: fill.opacity * opacity,
        });
      }
      return;
    }

    const { font, isUnicode } = await this.getEmbeddedUnicodeFont(
      node.text.fontFamily,
      node.text.fontStyle,
      node.text.content
    );
    const size = Math.max(1, node.text.fontSize * Math.abs(node.transform.sy || 1));
    const p = applyTransformPoint(0, node.text.fontSize, node.transform, shift, pageHeight);
    const lines = node.text.content.split(/\r?\n/);
    const lineStep = node.text.lineHeight ?? size * 1.25;

    for (let i = 0; i < lines.length; i += 1) {
      const rawLine = lines[i];
      const safeLine = isUnicode ? rawLine : sanitizeWinAnsiText(rawLine);
      if (!safeLine) continue;
      try {
        page.drawText(safeLine, {
          x: p.x,
          y: p.y - i * lineStep,
          size,
          font,
          color: fill.color,
          opacity: fill.opacity * opacity,
        });
      } catch {
        const stdFont = await this.getFont(pickStandardFontName(node.text.fontFamily, node.text.fontStyle));
        const fallbackLine = sanitizeWinAnsiText(rawLine);
        if (!fallbackLine) continue;
        page.drawText(fallbackLine, {
          x: p.x,
          y: p.y - i * lineStep,
          size,
          font: stdFont,
          color: fill.color,
          opacity: fill.opacity * opacity,
        });
      }
    }
  }

  private async drawRasterNode(
    page: PDFPage,
    node: RasterNode,
    shift: { tx: number; ty: number },
    pageHeight: number,
    opacity: number
  ): Promise<void> {
    if (!this.doc || !this.options.resolveRasterAsset) return;
    const payload: EmbeddedAssetPayload | undefined = this.options.resolveRasterAsset(node.assetRefId);
    if (!payload) return;

    const bytes = base64ToUint8Array(payload.base64);
    const isJpeg =
      payload.mimeType.toLowerCase().includes('jpeg') ||
      payload.mimeType.toLowerCase().includes('jpg');

    const embedded = isJpeg ? await this.doc.embedJpg(bytes) : await this.doc.embedPng(bytes);
    const width = Math.max(1, node.naturalWidth * Math.abs(node.transform.sx || 1));
    const height = Math.max(1, node.naturalHeight * Math.abs(node.transform.sy || 1));
    const topLeft = applyTransformPoint(0, 0, node.transform, shift, pageHeight);

    page.drawImage(embedded, {
      x: topLeft.x,
      y: topLeft.y - height,
      width,
      height,
      opacity,
    });
  }

  async finalize(): Promise<Uint8Array> {
    if (!this.doc) {
      throw new Error('PdfLibWriterAdapter has no initialized document.');
    }
    const bytes = await this.doc.save();
    this.doc = null;
    this.fontCache.clear();
    return bytes;
  }
}
