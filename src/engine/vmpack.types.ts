export type BuildTarget = 'windows' | 'android' | 'web';
export type DocumentUnits = 'px' | 'mm' | 'cm' | 'pt';
export type ColorSpace = 'sRGB' | 'DisplayP3' | 'CMYK';

export type BlendMode =
  | 'normal'
  | 'multiply'
  | 'screen'
  | 'overlay'
  | 'darken'
  | 'lighten'
  | 'color-dodge'
  | 'color-burn'
  | 'hard-light'
  | 'soft-light'
  | 'difference'
  | 'exclusion';

export type StrokeCap = 'butt' | 'round' | 'square';
export type StrokeJoin = 'miter' | 'round' | 'bevel';

export interface Vec2 {
  x: number;
  y: number;
}

export interface BleedBox {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface VmPackManifest {
  packageFormat: 'vmpack';
  schemaVersion: `${number}.${number}.${number}`;
  createdAt: string; // ISO-8601
  updatedAt: string; // ISO-8601
  app: {
    name: 'Vector Master';
    version: string;
    minSupportedVersion: string;
    buildTarget?: BuildTarget;
    gitCommit?: string;
  };
  entries: {
    document: string; // e.g. "document.json"
    swatches: string; // e.g. "swatches.json"
    thumbnail?: string; // e.g. "thumbnails/preview.png"
    assetsDir?: string; // e.g. "assets/"
  };
  assets: Array<{
    id: string;
    path: string; // relative inside archive, e.g. "assets/img_1.png"
    mimeType: string;
    sha256: string;
    byteSize: number;
  }>;
  warnings?: string[];
}

export interface Artboard {
  id: string;
  name: string;
  x: number;
  y: number;
  width: number;
  height: number;
  bleed: BleedBox;
}

export interface ColorValue {
  space: 'srgb' | 'hex' | 'cmyk';
  hex?: string; // "#RRGGBB"
  rgba?: [number, number, number, number]; // 0..1
  cmyk?: [number, number, number, number]; // 0..100
  alpha: number; // 0..1
}

export interface GradientStop {
  offset: number; // 0..1
  color: ColorValue;
}

export type SwatchItem =
  | {
      id: string;
      type: 'solid';
      name: string;
      global?: boolean;
      color: ColorValue;
    }
  | {
      id: string;
      type: 'linearGradient' | 'radialGradient';
      name: string;
      angleDeg?: number;
      stops: GradientStop[];
    };

export interface SwatchGroup {
  id: string;
  name: string;
  items: SwatchItem[];
}

export interface SwatchesFile {
  schemaVersion: `${number}.${number}.${number}`;
  groups: SwatchGroup[];
}

export type PaintRef =
  | { type: 'none' }
  | { type: 'swatchRef'; refId: string }
  | { type: 'color'; color: ColorValue };

export interface StrokeStyle {
  color: PaintRef;
  width: number; // >= 0
  cap: StrokeCap;
  join: StrokeJoin;
  miterLimit?: number;
  dashArray?: number[];
  dashOffset?: number;
}

export interface EffectNode {
  id: string;
  type: 'dropShadow' | 'gaussianBlur' | 'innerGlow' | 'offsetPath' | 'unknown';
  enabled: boolean;
  params: Record<string, unknown>;
  unsupported?: boolean;
  rawPayload?: unknown;
}

export interface Transform2D {
  tx: number;
  ty: number;
  sx: number;
  sy: number;
  rotationDeg: number;
}

export type PathCommand =
  | { op: 'M'; x: number; y: number }
  | { op: 'L'; x: number; y: number }
  | { op: 'C'; x1: number; y1: number; x2: number; y2: number; x: number; y: number }
  | { op: 'Z' };

export interface BaseSceneNode {
  id: string;
  name: string;
  visible: boolean;
  locked: boolean;
  opacity: number; // 0..1
  blendMode: BlendMode;
  transform: Transform2D;
  unsupported?: boolean;
  rawPayload?: unknown;
}

export interface PathNode extends BaseSceneNode {
  type: 'path';
  geometry: {
    closed: boolean;
    fillRule?: 'nonzero' | 'evenodd';
    commands: PathCommand[];
  };
  appearance: {
    fill: PaintRef;
    stroke?: StrokeStyle;
    effects: EffectNode[];
    clippingMask?: boolean;
  };
}

export interface TextNode extends BaseSceneNode {
  type: 'text';
  text: {
    content: string;
    fontFamily: string;
    fontStyle: string;
    fontSize: number;
    lineHeight?: number;
    letterSpacing?: number;
    align: 'left' | 'center' | 'right' | 'justify';
  };
  appearance: {
    fill: PaintRef;
    stroke?: StrokeStyle;
    effects: EffectNode[];
  };
}

export interface RasterNode extends BaseSceneNode {
  type: 'raster';
  assetRefId: string;
  naturalWidth: number;
  naturalHeight: number;
  appearance: {
    effects: EffectNode[];
  };
}

export interface GroupNode extends BaseSceneNode {
  type: 'group';
  children: SceneNode[];
  clippingMask?: boolean;
}

export type SceneNode = PathNode | TextNode | RasterNode | GroupNode;

export interface LayerNode {
  id: string;
  name: string;
  colorTag?: string; // "#RRGGBB"
  visible: boolean;
  locked: boolean;
  opacity: number; // 0..1
  blendMode: BlendMode;
  children: SceneNode[];
}

export interface VmPackDocument {
  schemaVersion: `${number}.${number}.${number}`;
  document: {
    id: string;
    title: string;
    units: DocumentUnits;
    colorSpace: ColorSpace;
    dpi: number;
    artboards: Artboard[];
  };
  layers: LayerNode[];
}
