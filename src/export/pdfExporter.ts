import type {
  Artboard,
  ColorSpace,
  LayerNode,
  SceneNode,
  SwatchesFile,
  VmPackDocument,
} from '../engine/vmpack.types';

export type {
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
  Transform2D,
} from '../engine/vmpack.types';

export type PdfScope = 'activeArtboard' | 'allArtboards' | 'selectedArtboards';

export interface PdfBoxRect {
  x: number; // points (1pt = 1/72 inch)
  y: number;
  width: number;
  height: number;
}

export interface CropMarkSegment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  strokeWidthPt: number;
}

export interface PdfPageSpec {
  pageIndex: number;
  artboardId: string;
  artboardName: string;
  dpi: number;
  mediaBox: PdfBoxRect; // Bleed + optional crop-mark margin
  bleedBox: PdfBoxRect; // Bleed area
  trimBox: PdfBoxRect;  // Final cut size (Artboard)
  cropMarks: CropMarkSegment[];
  contentShift: { tx: number; ty: number };
  layers: LayerNode[];
  rasterizeEffects: boolean;
}

export interface PdfExportOptions {
  scope: PdfScope;
  artboardIds?: string[];
  activeArtboardId?: string;
  dpi?: number;                 // Raster FX fallback DPI (default 300)
  includeBleed: boolean;
  cropMarks: boolean;
  cropMarkLengthPt?: number;    // default 18pt
  cropMarkOffsetPt?: number;    // default 6pt (outside TrimBox)
  includeHiddenLayers?: boolean;
  colorSpaceHint?: ColorSpace;  // "sRGB" | "DisplayP3" | "CMYK"
  outlineText?: boolean;
}

export interface PdfWriterAdapter {
  createDocument(meta: { title: string; colorSpaceHint: ColorSpace }): Promise<void>;
  addPage(spec: PdfPageSpec, swatches: SwatchesFile): Promise<void>;
  finalize(): Promise<Uint8Array>;
}

interface BleedBoxPt {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export function toPoints(
  value: number,
  units: VmPackDocument['document']['units'],
  dpi = 72
): number {
  switch (units) {
    case 'pt':
      return value;
    case 'mm':
      return (value / 25.4) * 72;
    case 'cm':
      return (value / 2.54) * 72;
    case 'px':
    default:
      return (value / dpi) * 72;
  }
}

export function buildCropMarks(
  trim: PdfBoxRect,
  bleed: BleedBoxPt,
  markLen = 18,
  offset = 6
): CropMarkSegment[] {
  const sw = 0.25;
  const leftEdge = trim.x;
  const rightEdge = trim.x + trim.width;
  const topEdge = trim.y;
  const bottomEdge = trim.y + trim.height;

  const outerLeft = Math.min(leftEdge - bleed.left, leftEdge - offset - markLen);
  const outerRight = Math.max(rightEdge + bleed.right, rightEdge + offset + markLen);
  const outerTop = Math.min(topEdge - bleed.top, topEdge - offset - markLen);
  const outerBottom = Math.max(bottomEdge + bleed.bottom, bottomEdge + offset + markLen);

  return [
    // Top-left
    { x1: outerLeft, y1: topEdge, x2: leftEdge - offset, y2: topEdge, strokeWidthPt: sw },
    { x1: leftEdge, y1: outerTop, x2: leftEdge, y2: topEdge - offset, strokeWidthPt: sw },
    // Top-right
    { x1: rightEdge + offset, y1: topEdge, x2: outerRight, y2: topEdge, strokeWidthPt: sw },
    { x1: rightEdge, y1: outerTop, x2: rightEdge, y2: topEdge - offset, strokeWidthPt: sw },
    // Bottom-left
    { x1: outerLeft, y1: bottomEdge, x2: leftEdge - offset, y2: bottomEdge, strokeWidthPt: sw },
    { x1: leftEdge, y1: bottomEdge + offset, x2: leftEdge, y2: outerBottom, strokeWidthPt: sw },
    // Bottom-right
    { x1: rightEdge + offset, y1: bottomEdge, x2: outerRight, y2: bottomEdge, strokeWidthPt: sw },
    { x1: rightEdge, y1: bottomEdge + offset, x2: rightEdge, y2: outerBottom, strokeWidthPt: sw },
  ];
}

function selectArtboards(doc: VmPackDocument, options: PdfExportOptions): Artboard[] {
  const all = doc.document.artboards;
  if (options.scope === 'allArtboards') return all;
  if (options.scope === 'selectedArtboards') {
    const set = new Set(options.artboardIds ?? []);
    return all.filter((a) => set.has(a.id));
  }
  const active = options.activeArtboardId
    ? all.find((a) => a.id === options.activeArtboardId)
    : all[0];
  return active ? [active] : [];
}

function nodeHasRasterEffects(node: SceneNode): boolean {
  if (node.type === 'path' || node.type === 'text' || node.type === 'raster') {
    const effects = node.appearance?.effects ?? [];
    return effects.some((fx) => fx.enabled && !fx.unsupported);
  }
  if (node.type === 'group') {
    return node.children.some(nodeHasRasterEffects);
  }
  return false;
}

export function compilePdfPageSpecs(
  doc: VmPackDocument,
  options: PdfExportOptions
): PdfPageSpec[] {
  const units = doc.document.units;
  const docDpi = doc.document.dpi || 72;
  const exportDpi = options.dpi ?? 300;
  const artboards = selectArtboards(doc, options);

  if (artboards.length === 0) {
    throw new Error('No artboards selected for PDF export.');
  }

  const markLen = options.cropMarkLengthPt ?? 18;
  const markOffset = options.cropMarkOffsetPt ?? 6;
  const marginForMarks = options.cropMarks ? markLen + markOffset + 4 : 0;

  return artboards.map((ab, pageIndex) => {
    const bleed: BleedBoxPt = options.includeBleed
      ? {
          top: toPoints(ab.bleed.top, units, docDpi),
          right: toPoints(ab.bleed.right, units, docDpi),
          bottom: toPoints(ab.bleed.bottom, units, docDpi),
          left: toPoints(ab.bleed.left, units, docDpi),
        }
      : { top: 0, right: 0, bottom: 0, left: 0 };

    const abWidthPt = toPoints(ab.width, units, docDpi);
    const abHeightPt = toPoints(ab.height, units, docDpi);

    const trimBox: PdfBoxRect = {
      x: marginForMarks + bleed.left,
      y: marginForMarks + bleed.top,
      width: abWidthPt,
      height: abHeightPt,
    };

    const bleedBox: PdfBoxRect = {
      x: marginForMarks,
      y: marginForMarks,
      width: abWidthPt + bleed.left + bleed.right,
      height: abHeightPt + bleed.top + bleed.bottom,
    };

    const mediaBox: PdfBoxRect = {
      x: 0,
      y: 0,
      width: bleedBox.width + marginForMarks * 2,
      height: bleedBox.height + marginForMarks * 2,
    };

    const cropMarks = options.cropMarks
      ? buildCropMarks(trimBox, bleed, markLen, markOffset)
      : [];

    const layers = doc.layers.filter((l) => l.visible || Boolean(options.includeHiddenLayers));
    const rasterizeEffects = layers.some((l) => l.children.some(nodeHasRasterEffects));

    const abOriginXPt = toPoints(ab.x, units, docDpi);
    const abOriginYPt = toPoints(ab.y, units, docDpi);

    return {
      pageIndex,
      artboardId: ab.id,
      artboardName: ab.name,
      dpi: exportDpi,
      mediaBox,
      bleedBox,
      trimBox,
      cropMarks,
      contentShift: {
        tx: trimBox.x - abOriginXPt,
        ty: trimBox.y - abOriginYPt,
      },
      layers,
      rasterizeEffects,
    };
  });
}

export async function exportDocumentToPdf(
  doc: VmPackDocument,
  swatches: SwatchesFile,
  options: PdfExportOptions,
  writer: PdfWriterAdapter
): Promise<Uint8Array> {
  const specs = compilePdfPageSpecs(doc, options);
  await writer.createDocument({
    title: doc.document.title,
    colorSpaceHint: options.colorSpaceHint ?? doc.document.colorSpace,
  });

  for (const spec of specs) {
    await writer.addPage(spec, swatches);
  }

  return writer.finalize();
}
