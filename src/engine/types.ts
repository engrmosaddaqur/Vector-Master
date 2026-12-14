export type UnitType = 'px' | 'mm' | 'in' | 'pt';
export type ColorMode = 'RGB' | 'CMYK';
export type WorkspaceMode = 'beginner' | 'standard' | 'professional';
export type ThemeMode = 'dark' | 'light';

export type ToolId =
  | 'select'
  | 'direct-select'
  | 'group-select'
  | 'magic-wand'
  | 'lasso'
  | 'pen'
  | 'add-anchor'
  | 'delete-anchor'
  | 'convert-anchor'
  | 'curvature'
  | 'corner-radius'
  | 'line'
  | 'arc'
  | 'rect'
  | 'rounded-rect'
  | 'ellipse'
  | 'polygon'
  | 'star'
  | 'spiral'
  | 'preset-shape'
  | 'pencil'
  | 'smooth'
  | 'eraser'
  | 'shape-builder'
  | 'paintbrush'
  | 'blob-brush'
  | 'width'
  | 'scissors'
  | 'knife'
  | 'rotate'
  | 'reflect'
  | 'scale'
  | 'shear'
  | 'free-transform'
  | 'repeat-grid'
  | 'vector-grid'
  | 'gradient'
  | 'mesh'
  | 'eyedropper'
  | 'blend'
  | 'symbol'
  | 'graph'
  | 'qr-code'
  | 'callout'
  | 'measure'
  | 'perspective-grid'
  | 'artboard'
  | 'hand'
  | 'zoom'
  | 'text'
  | 'vertical-text'
  | 'area-type'
  | 'type-on-path';

export type PanelId =
  | 'properties'
  | 'layers'
  | 'color'
  | 'swatches'
  | 'stroke'
  | 'appearance'
  | 'align'
  | 'pathfinder'
  | 'gradient'
  | 'transform'
  | 'character'
  | 'paragraph'
  | 'artboards'
  | 'history'
  | 'assets'
  | 'export'
  | 'doc-info'
  | 'ai-assistant';

export interface Point2D {
  x: number;
  y: number;
}

export interface HandleDelta {
  dx: number;
  dy: number;
}

export interface AnchorPoint {
  id: string;
  x: number;
  y: number;
  inHandle?: HandleDelta;
  outHandle?: HandleDelta;
  pointType: 'corner' | 'smooth' | 'symmetric';
}

export interface PathData {
  points: AnchorPoint[];
  closed: boolean;
}

export interface GradientStop {
  id: string;
  offset: number; // 0 to 1
  color: string;
  opacity: number; // 0 to 1
}

export interface GradientDef {
  id: string;
  name: string;
  type: 'linear' | 'radial';
  angle: number; // degrees for linear
  cx?: number; // 0..1 for radial
  cy?: number; // 0..1 for radial
  r?: number; // 0..1 for radial
  stops: GradientStop[];
}

export interface MeshGradientNode {
  id: string;
  row: number;
  col: number;
  xRatio: number; // 0..1 within object bounds
  yRatio: number; // 0..1 within object bounds
  color: string;
  opacity?: number;
}

export interface MeshGradientDef {
  rows: number;
  cols: number;
  nodes: MeshGradientNode[];
}

export interface PaintStyle {
  type: 'none' | 'solid' | 'gradient' | 'mesh';
  color: string;
  gradientId?: string;
  mesh?: MeshGradientDef;
}

export type ArrowHeadType = 'none' | 'arrow' | 'circle' | 'diamond';

export interface WidthProfileNode {
  t: number; // 0..1 normalized position along path
  scale: number; // multiplier around stroke.width (0.1..4)
}

export interface StrokeStyle {
  type: 'none' | 'solid' | 'gradient';
  color: string;
  gradientId?: string;
  width: number;
  dashArray: number[];
  lineCap: 'butt' | 'round' | 'square';
  lineJoin: 'miter' | 'round' | 'bevel';
  miterLimit: number;
  startArrow: ArrowHeadType;
  endArrow: ArrowHeadType;
  widthProfile?: WidthProfileNode[];
}

export interface DropShadowEffect {
  enabled: boolean;
  dx: number;
  dy: number;
  blur: number;
  color: string;
  opacity: number;
}

export interface GlowEffect {
  enabled: boolean;
  dx: number;
  dy: number;
  radius: number;
  color: string;
  opacity: number;
}

export interface InnerShadowEffect {
  enabled: boolean;
  dx: number;
  dy: number;
  blur: number;
  color: string;
  opacity: number;
}

export interface ObjectEffects {
  dropShadow?: DropShadowEffect;
  innerShadow?: InnerShadowEffect;
  glow?: GlowEffect;
  blur?: {
    enabled: boolean;
    radius: number;
  };
}

export interface TextSpanStyle {
  start: number;
  end: number;
  color?: string;
  fontWeight?: number;
  fontStyle?: 'normal' | 'italic';
  fontSize?: number;
}

export type WarpPresetId = 'arc' | 'arch' | 'bulge' | 'flag' | 'wave' | 'fisheye';
export type GraphChartType = 'bar' | 'line' | 'donut';
export type SymbolStampPreset = 'star' | 'sparkle' | 'heart' | 'badge' | 'hexagon' | 'bolt';

export type BlendModeType = 'normal' | 'multiply' | 'screen' | 'overlay' | 'darken' | 'lighten';

export type VectorObjectType =
  | 'rect'
  | 'ellipse'
  | 'polygon'
  | 'star'
  | 'line'
  | 'path'
  | 'text'
  | 'image'
  | 'group';

export interface VectorObject {
  id: string;
  name: string;
  type: VectorObjectType;
  layerId: string;
  parentId?: string | null;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  scaleX: number;
  scaleY: number;
  skewX: number;
  skewY: number;
  fill: PaintStyle;
  stroke: StrokeStyle;
  opacity: number;
  blendMode: BlendModeType;
  effects: ObjectEffects;
  extraFills?: Array<{ id: string; fill: PaintStyle; opacity: number }>;
  extraStrokes?: Array<{ id: string; stroke: StrokeStyle; opacity: number }>;
  visible: boolean;
  locked: boolean;

  // Rect
  rx?: number;
  ry?: number;

  // Polygon / Star
  sides?: number;
  spikes?: number;
  innerRadiusRatio?: number;

  // Path / Line
  pathData?: PathData;
  compoundPaths?: PathData[];
  isCompoundPath?: boolean;

  // Text
  text?: string;
  fontFamily?: string;
  fontSize?: number;
  fontWeight?: number | string;
  fontStyle?: 'normal' | 'italic';
  textDecoration?: 'none' | 'underline';
  textAlign?: 'left' | 'center' | 'right';
  letterSpacing?: number;
  lineHeight?: number;
  paragraphSpacing?: number;
  verticalText?: boolean;
  textBoxMode?: 'point' | 'area';
  textColumns?: number;
  textColumnGap?: number;
  textSpans?: TextSpanStyle[];
  textOnPathData?: PathData;
  textPathStartOffset?: number;

  // Image
  src?: string;
  mimeType?: string;

  // Group / Clipping / Symbols / Blend / Live Boolean / Print
  childrenIds?: string[];
  isClippingMask?: boolean;
  compoundOp?: 'unite' | 'subtract' | 'intersect' | 'exclude';
  symbolId?: string;
  blendGroup?: {
    steps: number;
    sourceAId?: string;
    sourceBId?: string;
  };
  overprintFill?: boolean;
}

export interface SymbolDef {
  id: string;
  name: string;
  createdAt: string;
  width: number;
  height: number;
  objects: VectorObject[];
}

export interface Artboard {
  id: string;
  name: string;
  x: number;
  y: number;
  width: number;
  height: number;
  background: 'white' | 'transparent' | string;
}

export interface Layer {
  id: string;
  name: string;
  visible: boolean;
  locked: boolean;
  color: string;
  expanded: boolean;
  objectIds: string[];
}

export interface GuideLine {
  id: string;
  orientation: 'horizontal' | 'vertical';
  position: number;
}

export interface SwatchItem {
  id: string;
  name: string;
  color: string;
  custom?: boolean;
  isSpot?: boolean;
}

export interface VectorDocument {
  version: string;
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  units: UnitType;
  colorMode: ColorMode;
  resolution: number;
  bleed: number;
  artboards: Artboard[];
  activeArtboardId: string;
  layers: Layer[];
  activeLayerId: string;
  objects: Record<string, VectorObject>;
  gradients: Record<string, GradientDef>;
  swatches: SwatchItem[];
  guides: GuideLine[];
  gridSize: number;
  gridSubdivisions: number;
  symbols?: Record<string, SymbolDef>;
}

export type SnapPointType =
  | 'grid'
  | 'guide'
  | 'endpoint'
  | 'midpoint'
  | 'center'
  | 'intersection'
  | 'perpendicular'
  | 'vertex'
  | 'nearest'
  | 'polar'
  | 'perspective';

export type PolarPreset = '30-45-60-75-90' | '15' | '30' | '45' | '90';

export type PerspectiveMode = 'off' | '1-point' | '2-point' | '3-point';
export type PerspectivePlane = 'left' | 'right' | 'horizontal' | 'free';

export interface PerspectiveSettings {
  mode: PerspectiveMode;
  activePlane: PerspectivePlane;
  snapToPlane: boolean;
  horizonRatio: number;
  vp1XRatio: number;
  vpLeftXRatio: number;
  vpRightXRatio: number;
  vpVerticalXRatio: number;
  vpVerticalYRatio: number;
  gridDensity: number;
}

export interface ViewSettings {
  zoom: number;
  panX: number;
  panY: number;
  showRulers: boolean;
  showGuides: boolean;
  lockGuides?: boolean;
  showSmartGuides: boolean;
  showGrid: boolean;
  snapToGrid: boolean;
  snapToPoint: boolean;
  snapToObject: boolean;
  snapToGuides?: boolean;
  snapEndpoints?: boolean;
  snapMidpoints?: boolean;
  snapCenters?: boolean;
  snapIntersections?: boolean;
  snapPerpendicular?: boolean;
  snapVertices?: boolean;
  snapNearest?: boolean;
  polarEnabled?: boolean;
  polarPreset?: PolarPreset;
  perspective?: PerspectiveSettings;
  showEdges: boolean;
  presentationMode: boolean;
}

export interface HistoryEntry {
  id: string;
  label: string;
  timestamp: number;
  snapshot: VectorDocument;
}

export interface ProjectSummary {
  id: string;
  name: string;
  updatedAt: string;
  width: number;
  height: number;
  objectCount: number;
  previewSvg?: string;
}

export interface DocumentCheckpoint {
  id: string;
  docId: string;
  name: string;
  createdAt: string;
  objectCount: number;
  artboardCount: number;
  snapshot: VectorDocument;
}

export interface CustomFontAsset {
  id: string;
  family: string;
  weight: number;
  format: 'ttf' | 'otf' | 'woff' | 'woff2';
  dataBase64: string;
  addedAt: string;
}

export interface CustomWorkspacePreset {
  id: string;
  name: string;
  workspaceMode: WorkspaceMode;
  openPanels: PanelId[];
  activeRightPanel: PanelId;
  panelDockSide: 'left' | 'right';
  toolsCollapsed: boolean;
  panelsCollapsed: boolean;
  ribbonCollapsed: boolean;
}

export interface EditorPreferences {
  theme: ThemeMode;
  workspaceMode: WorkspaceMode;
  autoSaveIntervalSec: number;
  defaultUnits: UnitType;
  nudgeStep: number;
  onboardingDismissed: boolean;
  customWorkspaces?: CustomWorkspacePreset[];
  customShortcuts?: Record<string, string>;
}
