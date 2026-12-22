import {
  BlendMode,
  ColorValue,
  GradientStop,
  StrokeCap,
  StrokeJoin,
  Transform2D,
} from '../engine/vmpack.types';

export type ExportFormat = 'svg' | 'png' | 'webp' | 'pdf';
export type ExportScope = 'selection' | 'activeArtboard' | 'allArtboards';

export const ANDROID_MAX_RASTER_PIXELS = 36_000_000; // 36 MP guard for Android WebView / APK

export interface ExportPreset {
  id: string;
  label: string; // e.g. "2x Retina", "Web Optimized", "Print Bleed"
  format: ExportFormat;
  scale?: number; // 0.5, 1, 2, 3, 4 (PNG/WebP)
  quality?: number; // 0.1..1.0 (WebP)
  dpi?: number; // 72, 150, 300 (PDF / print raster)
  includeBleed: boolean;
  clipToArtboard: boolean;
  transparentBg: boolean;
  outlineText: boolean; // true prevents missing-font issues in SVG/PDF
  suffix?: string; // e.g. "@2x", "_print"
  /** Optional SVG decimal rounding precision (default 2) */
  precision?: number;
  /** Optional SVG asset embedding mode (default true) */
  embedAssets?: boolean;
  /** Toggle base64 data URI embedding for raster nodes (false keeps assets/ links to save RAM on Android/large photos) */
  embedRasterAsBase64?: boolean;
  /** Optional SVG whitespace minification */
  minify?: boolean;
  /** Optional PDF 0.25pt corner crop marks */
  includeCropMarks?: boolean;
  /** Optional solid background hex when transparentBg is false */
  backgroundColor?: string;
}

export interface ExportJob {
  docId: string;
  scope: ExportScope;
  artboardIds?: string[];
  presets: ExportPreset[];
  fileNameTemplate: string; // e.g. "{docName}_{artboardName}{suffix}.{ext}"
  /** Optional runtime selection context when scope === 'selection' */
  selectedNodeIds?: string[];
  /** Optional active artboard id when scope === 'activeArtboard' */
  activeArtboardId?: string;
}

export const BUILT_IN_EXPORT_PRESETS: readonly ExportPreset[] = [
  {
    id: 'web-standard-png',
    label: 'Web Standard (PNG 1x)',
    format: 'png',
    scale: 1,
    dpi: 72,
    includeBleed: false,
    clipToArtboard: true,
    transparentBg: false,
    outlineText: false,
    suffix: '',
  },
  {
    id: 'web-standard-webp',
    label: 'Web Standard (WebP 1x)',
    format: 'webp',
    scale: 1,
    quality: 0.9,
    dpi: 72,
    includeBleed: false,
    clipToArtboard: true,
    transparentBg: false,
    outlineText: false,
    suffix: '',
  },
  {
    id: 'retina-2x-png',
    label: 'Retina / HiDPI (PNG 2x)',
    format: 'png',
    scale: 2,
    dpi: 144,
    includeBleed: false,
    clipToArtboard: true,
    transparentBg: true,
    outlineText: false,
    suffix: '@2x',
  },
  {
    id: 'retina-3x-png',
    label: 'Retina / HiDPI (PNG 3x)',
    format: 'png',
    scale: 3,
    dpi: 216,
    includeBleed: false,
    clipToArtboard: true,
    transparentBg: true,
    outlineText: false,
    suffix: '@3x',
  },
  {
    id: 'lightweight-web-webp-1x',
    label: 'Lightweight Web (WebP 1x)',
    format: 'webp',
    scale: 1,
    quality: 0.85,
    dpi: 72,
    includeBleed: false,
    clipToArtboard: true,
    transparentBg: false,
    outlineText: false,
    suffix: '_web',
  },
  {
    id: 'lightweight-web-webp-2x',
    label: 'Lightweight Web (WebP 2x)',
    format: 'webp',
    scale: 2,
    quality: 0.85,
    dpi: 144,
    includeBleed: false,
    clipToArtboard: true,
    transparentBg: false,
    outlineText: false,
    suffix: '_web@2x',
  },
  {
    id: 'clean-vector-svg',
    label: 'Clean Vector (SVG)',
    format: 'svg',
    includeBleed: false,
    clipToArtboard: true,
    transparentBg: true,
    outlineText: true,
    precision: 2,
    embedAssets: true,
    suffix: '',
  },
  {
    id: 'print-ready-pdf',
    label: 'Print Ready (PDF 300 DPI)',
    format: 'pdf',
    dpi: 300,
    includeBleed: true,
    clipToArtboard: false,
    transparentBg: false,
    outlineText: true,
    includeCropMarks: true,
    suffix: '_print',
  },
] as const;

export interface ExportRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface CompiledGradientDef {
  id: string;
  type: 'linearGradient' | 'radialGradient';
  angleDeg?: number;
  stops: Array<{ offset: number; hex: string; alpha: number }>;
}

export interface CompiledClipDef {
  id: string;
  rect: ExportRect;
}

export interface CompiledEffect {
  id: string;
  type: 'dropShadow' | 'gaussianBlur' | 'innerGlow' | 'offsetPath' | 'unknown';
  enabled: boolean;
  params: Record<string, unknown>;
  /** True when PDF requires rasterizing the node at target DPI */
  requiresPdfRasterFallback: boolean;
}

export type CompiledPaint =
  | { kind: 'none' }
  | { kind: 'solid'; hex: string; alpha: number; sourceSwatchId?: string }
  | { kind: 'gradient'; defId: string; sourceSwatchId?: string };

export interface CompiledStroke {
  paint: CompiledPaint;
  width: number;
  cap: StrokeCap;
  join: StrokeJoin;
  miterLimit?: number;
  dashArray?: number[];
  dashOffset?: number;
}

export interface CompiledBaseNode {
  id: string;
  name: string;
  opacity: number;
  blendMode: BlendMode;
  transform: Transform2D;
  effects: CompiledEffect[];
  requiresPdfRasterFallback: boolean;
}

export interface CompiledPathNode extends CompiledBaseNode {
  kind: 'path';
  closed: boolean;
  fillRule: 'nonzero' | 'evenodd';
  pathData: string;
  fill: CompiledPaint;
  stroke?: CompiledStroke;
  clippingMask?: boolean;
  /** Original text if this path was outlined from a TextNode */
  outlinedFromText?: string;
}

export interface CompiledTextNode extends CompiledBaseNode {
  kind: 'text';
  content: string;
  fontFamily: string;
  fontStyle: string;
  fontSize: number;
  lineHeight?: number;
  letterSpacing?: number;
  align: 'left' | 'center' | 'right' | 'justify';
  fill: CompiledPaint;
  stroke?: CompiledStroke;
}

export interface CompiledRasterNode extends CompiledBaseNode {
  kind: 'raster';
  assetRefId: string;
  assetPath: string;
  dataUrl?: string;
  mimeType: string;
  naturalWidth: number;
  naturalHeight: number;
}

export interface CompiledGroupNode extends CompiledBaseNode {
  kind: 'group';
  children: CompiledSceneNode[];
  clippingMask?: boolean;
}

export type CompiledSceneNode =
  | CompiledPathNode
  | CompiledTextNode
  | CompiledRasterNode
  | CompiledGroupNode;

export interface CompiledScene {
  docId: string;
  docTitle: string;
  artboardId: string;
  artboardName: string;
  units: 'px' | 'mm' | 'cm' | 'pt';
  dpi: number;
  /** Original trim rect in document space */
  trimBox: ExportRect;
  /** Original bleed rect in document space */
  bleedBox: ExportRect;
  /** Active export rect (trimBox, bleedBox, or tight selection AABB) */
  exportBox: ExportRect;
  /** Translation applied to shift exportBox top-left to (0, 0) */
  originShift: { tx: number; ty: number };
  /** True when clipToArtboard is active on this compiled scene */
  clipped: boolean;
  /** Normalized clip rect inside output space (0,0)-based */
  clipDef?: CompiledClipDef;
  /** Deduplicated gradient defs referenced by nodes */
  gradients: CompiledGradientDef[];
  /** Deduplicated raster assets needed by external export or inline embedding */
  externalAssets: Array<{ id: string; path: string; mimeType: string; dataUrl?: string }>;
  /** Flattened or grouped ordered draw tree (bottom-to-top) */
  nodes: CompiledSceneNode[];
  /** Diagnostic warnings (missing swatch/asset refs, unsupported effects, etc.) */
  warnings: string[];
}

export interface RasterMemoryGuardResult {
  ok: boolean;
  outW: number;
  outH: number;
  pixels: number;
  maxPixels: number;
  exceedsGuard: boolean;
  recommendedMaxScale: number;
  tileGrid?: { cols: number; rows: number; tileSize: number };
  warning?: string;
}

export interface ExportArtifact {
  fileName: string;
  format: ExportFormat;
  mimeType: string;
  artboardId: string;
  artboardName: string;
  presetId: string;
  bytes: Uint8Array;
  width: number;
  height: number;
  warnings: string[];
  externalAssets?: Array<{ path: string; bytes: Uint8Array; mimeType: string }>;
}

export interface BatchExportProgressInfo {
  current: number;
  total: number;
  currentFile: string;
  percent: number;
}

export interface BatchExportQueueResult {
  artifacts: ExportArtifact[];
  zipBytes?: Uint8Array;
  zipFileName?: string;
  canceled: boolean;
  warnings: string[];
}

export interface SwatchColorLookupEntry {
  hex: string;
  alpha: number;
}

export type ResolvedSwatchEntry =
  | { type: 'solid'; id: string; color: ColorValue }
  | { type: 'gradient'; id: string; gradType: 'linearGradient' | 'radialGradient'; angleDeg?: number; stops: GradientStop[] };
