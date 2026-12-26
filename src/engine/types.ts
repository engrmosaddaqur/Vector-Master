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
  | 'type-on-path'
  | 'live-paint'
  | 'touch-type'
  | 'vertical-area-type'
  | 'vertical-type-on-path'
  | 'rectangular-grid'
  | 'polar-grid'
  | 'flare'
  | 'shaper'
  | 'path-eraser'
  | 'join'
  | 'reshape'
  | 'twirl'
  | 'pucker'
  | 'bloat'
  | 'scallop'
  | 'crystallize'
  | 'wrinkle'
  | 'live-paint-select'
  | 'perspective-select'
  | 'symbol-shifter'
  | 'symbol-scruncher'
  | 'symbol-sizer'
  | 'symbol-spinner'
  | 'symbol-stainer'
  | 'symbol-screener'
  | 'symbol-styler'
  | 'slice'
  | 'slice-select'
  | 'rotate-view'
  | 'print-tiling'
  | 'puppet-warp'
  | 'liquify'
  | 'warp'
  | 'free-distort'
  | 'objects-on-path'
  | 'stacked-column-graph'
  | 'bar-graph'
  | 'stacked-bar-graph'
  | 'line-graph'
  | 'area-graph'
  | 'scatter-graph'
  | 'pie-graph'
  | 'radar-graph'
  | 'dimension';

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
  | 'ai-assistant'
  | 'graphic-styles'
  | 'actions'
  | 'links'
  | '3d-materials'
  | 'attributes'
  | 'brushes'
  | 'color-guide'
  | 'comments'
  | 'css-properties'
  | 'flattener-preview'
  | 'image-trace'
  | 'info'
  | 'libraries'
  | 'magic-wand'
  | 'navigator'
  | 'pattern-options'
  | 'separations-preview'
  | 'svg-interactivity'
  | 'symbols'
  | 'transparency'
  | 'character-styles'
  | 'paragraph-styles'
  | 'opentype'
  | 'glyphs'
  | 'tabs'
  | 'variables'
  | 'version-history';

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

export interface FreeformGradientPoint {
  id: string;
  xRatio: number; // 0..1 within bounds
  yRatio: number; // 0..1 within bounds
  color: string;
  radius?: number; // 0.1..1.2
  opacity?: number;
}

export interface GradientDef {
  id: string;
  name: string;
  type: 'linear' | 'radial' | 'freeform';
  angle: number; // degrees for linear
  cx?: number; // 0..1 for radial
  cy?: number; // 0..1 for radial
  r?: number; // 0..1 for radial
  stops: GradientStop[];
  freeformPoints?: FreeformGradientPoint[];
}

export interface MeshGradientNode {
  id: string;
  row: number;
  col: number;
  xRatio: number; // 0..1 within object bounds
  yRatio: number; // 0..1 within object bounds
  color: string;
  opacity?: number;
  txIn?: number; // Bezier tangent offsets in ratio space
  tyIn?: number;
  txOut?: number;
  tyOut?: number;
}

export interface MeshGradientDef {
  rows: number;
  cols: number;
  nodes: MeshGradientNode[];
}

export interface PaintStyle {
  type: 'none' | 'solid' | 'gradient' | 'mesh' | 'pattern';
  color: string;
  gradientId?: string;
  mesh?: MeshGradientDef;
  patternId?: string;
  patternScale?: number;
  patternRotation?: number;
  globalSwatchId?: string;
}

export type ArrowHeadType = 'none' | 'arrow' | 'circle' | 'diamond';
export type StrokeAlign = 'center' | 'inside' | 'outside';
export type StrokeAlignMode = StrokeAlign;
export type BrushCategory = 'none' | 'calligraphic' | 'art' | 'pattern' | 'scatter';

export interface VectorBrushDef {
  type: BrushCategory;
  presetId: string;
  size?: number;
  angle?: number; // calligraphic nib angle
  roundness?: number; // 0.1..1
  spacing?: number; // scatter / pattern spacing
  scatter?: number; // 0..1 random spread
}

export interface WidthProfileNode {
  t: number; // 0..1 normalized position along path
  scale: number; // multiplier around stroke.width (0.1..4)
}

export interface StrokeStyle {
  type: 'none' | 'solid' | 'gradient';
  color: string;
  gradientId?: string;
  width: number;
  align?: StrokeAlign;
  dashArray: number[];
  lineCap: 'butt' | 'round' | 'square';
  lineJoin: 'miter' | 'round' | 'bevel';
  miterLimit: number;
  startArrow: ArrowHeadType;
  endArrow: ArrowHeadType;
  widthProfile?: WidthProfileNode[];
  brush?: VectorBrushDef;
  globalSwatchId?: string;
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

export interface LetterTransform {
  index: number;
  dx?: number;
  dy?: number;
  scale?: number;
  rotate?: number;
}

export type LiveAppearanceEffect =
  | { id: string; enabled: boolean; type: 'offset-path'; offset: number }
  | { id: string; enabled: boolean; type: 'zigzag'; amount: number; detail: number; smooth: boolean }
  | { id: string; enabled: boolean; type: 'roughen'; amount: number; detail: number; smooth: boolean; seed: number }
  | { id: string; enabled: boolean; type: 'pucker-bloat'; amount: number }
  | { id: string; enabled: boolean; type: 'twist'; amount: number }
  | { id: string; enabled: boolean; type: 'warp'; preset: WarpPresetId; bend: number }
  | {
      id: string;
      enabled: boolean;
      type: 'transform';
      dx: number;
      dy: number;
      scaleX: number;
      scaleY: number;
      rotate: number;
      copies?: number;
    }
  | {
      id: string;
      enabled: boolean;
      type: '3d-extrude';
      depth: number;
      bevel: number;
      angleDeg: number;
      pitchDeg: number;
      shadeIntensity: number;
      mapArtSymbolId?: string;
    }
  | {
      id: string;
      enabled: boolean;
      type: '3d-revolve';
      angleDeg: number;
      axisOffset: number;
      segments: number;
      shadeIntensity: number;
      mapArtSymbolId?: string;
    }
  | {
      id: string;
      enabled: boolean;
      type: '3d-inflate';
      depth: number;
      volume: number;
      angleDeg: number;
      shadeIntensity: number;
      bothSides?: boolean;
    };

export type LiveEffectType = LiveAppearanceEffect['type'];
export type TextListStyle = 'none' | 'bullet' | 'numbered';
export type PatternTileMode = 'grid' | 'brick-row' | 'brick-col' | 'hex';

export interface PatternPrimitive {
  kind: 'circle' | 'rect' | 'line' | 'polygon';
  x: number;
  y: number;
  width?: number;
  height?: number;
  r?: number;
  x2?: number;
  y2?: number;
  points?: string;
  fill?: string;
  stroke?: string;
  strokeWidth?: number;
}

export interface PatternDef {
  id: string;
  name: string;
  tileMode: PatternTileMode;
  width: number;
  height: number;
  background?: string;
  primitives: PatternPrimitive[];
}

export interface GraphicStyleDef {
  id: string;
  name: string;
  fill: PaintStyle;
  stroke: StrokeStyle;
  opacity: number;
  blendMode: BlendModeType;
  effects: ObjectEffects;
  extraFills?: Array<{ id: string; fill: PaintStyle; opacity: number }>;
  extraStrokes?: Array<{ id: string; stroke: StrokeStyle; opacity: number }>;
  liveEffects?: LiveAppearanceEffect[];
}

export interface TextStyleDef {
  id: string;
  name: string;
  fontFamily: string;
  fontSize: number;
  fontWeight: number | string;
  fontStyle?: 'normal' | 'italic';
  letterSpacing: number;
  lineHeight: number;
  color: string;
  fillColor?: string;
  textAlign?: 'left' | 'center' | 'right' | 'justify';
  listStyle?: 'none' | 'bullet' | 'numbered';
}

export interface LivePaintRegion {
  id: string;
  pathData: PathData;
  fillColor: string;
  seedPoint: Point2D;
}

export interface LivePaintGroupData {
  gapSize: 'small' | 'medium' | 'large';
  regions: LivePaintRegion[];
}

export interface PuppetPin {
  id: string;
  x: number;
  y: number;
  origX: number;
  origY: number;
}

export interface LinkAssetInfo {
  filename: string;
  status: 'embedded' | 'linked' | 'modified';
  sourceUrl?: string;
  updatedAt: string;
  dimensions?: { width: number; height: number };
}

export interface ActionStep {
  id: string;
  label: string;
  commandId: string;
  params?: Record<string, unknown>;
}

export interface ActionMacroDef {
  id: string;
  name: string;
  steps: ActionStep[];
  createdAt: string;
}

export type IccProfileId = 'srgb' | 'swop-v2' | 'fogra39' | 'japan-2001';

export type WarpPresetId = 'arc' | 'arch' | 'bulge' | 'flag' | 'wave' | 'fisheye';
export type LiquifyMode = 'warp' | 'twirl' | 'pucker' | 'bloat' | 'scallop' | 'crystallize' | 'wrinkle';
export type GraphChartType =
  | 'bar'
  | 'column'
  | 'stacked-column'
  | 'stacked-bar'
  | 'h-bar'
  | 'h-stacked-bar'
  | 'line'
  | 'area'
  | 'donut'
  | 'pie'
  | 'scatter'
  | 'radar';
export type SymbolStampPreset = 'star' | 'sparkle' | 'heart' | 'badge' | 'hexagon' | 'bolt';

export interface OpacityMaskConfig {
  enabled: boolean;
  mode: 'luminance' | 'alpha';
  invert: boolean;
  clip: boolean;
  gradientAngle: number;
  startOpacity: number; // 0..1
  endOpacity: number; // 0..1
  maskObjectId?: string;
}

export interface IntertwineCrossing {
  id: string;
  x: number;
  y: number;
  radius: number;
  frontChildId: string;
}

export interface EnvelopeDistortConfig {
  enabled: boolean;
  mode: 'warp' | 'mesh' | 'top-object';
  preset: WarpPresetId;
  bend: number;
  horizontalDistort?: number;
  verticalDistort?: number;
  topObjectId?: string;
}

export interface GraphChartData {
  chartType: GraphChartType;
  title?: string;
  labels: string[];
  values: number[];
  seriesNames?: string[];
  multiSeries?: number[][];
}

export interface DimensionAnnotationData {
  kind: 'linear' | 'radius' | 'angle';
  targetObjectId?: string;
  ax: number;
  ay: number;
  bx: number;
  by: number;
  cx?: number;
  cy?: number;
  unit?: UnitType;
  labelOverride?: string;
}

export interface AssetExportItem {
  id: string;
  objectId: string;
  name: string;
  format: 'svg' | 'png' | 'webp' | 'pdf';
  scales: number[]; // e.g. [1, 2, 3]
}

export interface ScriptMacroDef {
  id: string;
  name: string;
  code: string;
  updatedAt: string;
}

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

export interface FreeDistortState {
  origBounds: { x: number; y: number; width: number; height: number };
  quad: { tl: Point2D; tr: Point2D; br: Point2D; bl: Point2D };
  origType: VectorObjectType;
  origX: number;
  origY: number;
  origWidth: number;
  origHeight: number;
  origRotation: number;
  origWorldPath: PathData;
  origPathData?: PathData;
  origRx?: number;
  origRy?: number;
  origCornerRadii?: { tl: number; tr: number; br: number; bl: number };
  origSides?: number;
  origSpikes?: number;
  origInnerRadiusRatio?: number;
}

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
  liveEffects?: LiveAppearanceEffect[];
  graphicStyleId?: string;
  visible: boolean;
  locked: boolean;

  // Rect
  rx?: number;
  ry?: number;
  cornerRadii?: { tl: number; tr: number; br: number; bl: number };
  freeDistort?: FreeDistortState;

  // Polygon / Star
  sides?: number;
  spikes?: number;
  innerRadiusRatio?: number;

  // Path / Line / Puppet Warp
  pathData?: PathData;
  compoundPaths?: PathData[];
  isCompoundPath?: boolean;
  puppetBasePathData?: PathData;
  puppetPins?: PuppetPin[];

  // Text & Editorial
  text?: string;
  fontFamily?: string;
  fontSize?: number;
  fontWeight?: number | string;
  fontStyle?: 'normal' | 'italic';
  textDecoration?: 'none' | 'underline';
  textAlign?: 'left' | 'center' | 'right' | 'justify';
  letterSpacing?: number;
  lineHeight?: number;
  paragraphSpacing?: number;
  baselineShift?: number;
  opticalKerning?: boolean;
  listStyle?: 'none' | 'bullet' | 'numbered';
  verticalText?: boolean;
  textBoxMode?: 'point' | 'area';
  textColumns?: number;
  textColumnGap?: number;
  textSpans?: TextSpanStyle[];
  letterTransforms?: LetterTransform[];
  textOnPathData?: PathData;
  textPathStartOffset?: number;
  threadedNextId?: string;
  threadedPrevId?: string;
  textStyleId?: string;
  textWrap?: { enabled: boolean; offset: number };
  textInset?: number;
  textVerticalAlign?: 'top' | 'middle' | 'bottom';
  fontVariationAxes?: { wght?: number; wdth?: number; slnt?: number; opsz?: number };
  openTypeFeatures?: {
    smallCaps?: boolean;
    oldstyleNums?: boolean;
    tabularNums?: boolean;
    ligatures?: boolean;
    contextualAlternates?: boolean;
    swash?: boolean;
    fractions?: boolean;
    ordinals?: boolean;
    titling?: boolean;
    stylisticSet?: number;
  };
  tabStops?: Array<{
    id: string;
    positionPx: number;
    align: 'left' | 'center' | 'right' | 'decimal';
  }>;
  charStyleId?: string;
  paraStyleId?: string;
  svgEvents?: Array<{
    id: string;
    event: 'onclick' | 'onmouseover' | 'onmouseout' | 'onmousedown' | 'onmouseup' | 'onfocus' | 'onblur' | 'onload';
    handler: string;
  }>;
  fillRule?: 'nonzero' | 'evenodd';
  showCenterPoint?: boolean;

  // Image / Linked Asset
  src?: string;
  mimeType?: string;
  linkInfo?: LinkAssetInfo;

  // Group / Clipping / Symbols / Blend / Live Boolean / Live Paint / Repeat / Intertwine / Masking / Print
  childrenIds?: string[];
  isClippingMask?: boolean;
  compoundOp?: 'unite' | 'subtract' | 'intersect' | 'exclude';
  livePaint?: LivePaintGroupData;
  symbolId?: string;
  blendGroup?: {
    steps: number;
    sourceAId?: string;
    sourceBId?: string;
    spinePathId?: string;
    alignToPath?: boolean;
    reverseOrder?: boolean;
  };
  repeatMode?: 'none' | 'radial' | 'mirror' | 'grid';
  repeatCount?: number;
  repeatRadius?: number;
  repeatAngleOffset?: number;
  repeatMirrorAngle?: number;
  repeatMirrorGap?: number;
  repeatGridRows?: number;
  repeatGridCols?: number;
  repeatGridGapX?: number;
  repeatGridGapY?: number;
  intertwineCrossings?: IntertwineCrossing[];
  opacityMask?: OpacityMaskConfig;
  knockoutGroup?: boolean;
  isolateBlending?: boolean;
  envelopeDistort?: EnvelopeDistortConfig;
  graphData?: GraphChartData;
  dimensionData?: DimensionAnnotationData;
  overprintFill?: boolean;
  overprintStroke?: boolean;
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
  isGlobal?: boolean;
}

export interface ExportSlice {
  id: string;
  name: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface VectorDocument {
  version: string;
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  units: UnitType;
  colorMode: ColorMode;
  iccProfile?: IccProfileId;
  resolution: number;
  bleed: number;
  artboards: Artboard[];
  activeArtboardId: string;
  layers: Layer[];
  activeLayerId: string;
  objects: Record<string, VectorObject>;
  gradients: Record<string, GradientDef>;
  patterns?: Record<string, PatternDef>;
  graphicStyles?: GraphicStyleDef[];
  textStyles?: TextStyleDef[];
  actions?: ActionMacroDef[];
  swatches: SwatchItem[];
  guides: GuideLine[];
  gridSize: number;
  gridSubdivisions: number;
  symbols?: Record<string, SymbolDef>;
  exportAssets?: AssetExportItem[];
  slices?: ExportSlice[];
  scripts?: ScriptMacroDef[];
  comments?: ReviewCommentItem[];
  variables?: DocumentVariable[];
  dataSets?: VariableDataSet[];
  activeDataSetIndex?: number;
  customBrushes?: CustomBrushItem[];
  charStyles?: CharacterStylePreset[];
  paraStyles?: ParagraphStylePreset[];
  historyLimit?: number;
}

export interface ReviewCommentReply {
  id: string;
  author: string;
  text: string;
  createdAt: string;
}

export interface ReviewCommentItem {
  id: string;
  author: string;
  text: string;
  resolved: boolean;
  targetObjectId?: string;
  artboardId?: string;
  createdAt: string;
  replies: ReviewCommentReply[];
}

export interface DocumentVariable {
  id: string;
  name: string;
  kind: 'text' | 'visibility' | 'color';
  objectId: string;
}

export interface VariableDataSet {
  id: string;
  name: string;
  values: Record<string, string>;
}

export interface CustomBrushItem {
  id: string;
  name: string;
  type: BrushCategory;
  size: number;
  angle: number;
  roundness: number;
  spacing: number;
  scatter: number;
}

export interface CharacterStylePreset {
  id: string;
  name: string;
  fontFamily: string;
  fontSize: number;
  fontWeight: number | string;
  fontStyle?: 'normal' | 'italic';
  letterSpacing: number;
  lineHeight: number;
  color: string;
  textDecoration?: 'none' | 'underline';
}

export interface ParagraphStylePreset {
  id: string;
  name: string;
  textAlign: 'left' | 'center' | 'right' | 'justify';
  paragraphSpacing: number;
  lineHeight: number;
  listStyle?: 'none' | 'bullet' | 'numbered';
  textInset?: number;
}

export interface FlattenerPreviewSettings {
  enabled: boolean;
  highlight: 'none' | 'transparent' | 'raster-affected' | 'overprint' | 'all-affected';
}

export interface SeparationsPreviewSettings {
  enabled: boolean;
  overprintPreview: boolean;
  plates: {
    cyan: boolean;
    magenta: boolean;
    yellow: boolean;
    black: boolean;
  };
  hiddenSpotNames?: string[];
}

export interface MagicWandSettings {
  matchFillColor: boolean;
  fillTolerance: number;
  matchStrokeColor: boolean;
  strokeTolerance: number;
  matchStrokeWeight: boolean;
  strokeWeightTolerance: number;
  matchOpacity: boolean;
  opacityTolerance: number;
  matchBlendMode: boolean;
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
  viewMode?: 'preview' | 'outline' | 'pixel' | 'overprint';
  livePaintGapSize?: 'small' | 'medium' | 'large';
  gpuPreview?: boolean;
  snapToPixel?: boolean;
  viewRotation?: number;
  showPrintTiling?: boolean;
  printTileOrigin?: Point2D;
  showSlices?: boolean;
  flattenerPreview?: FlattenerPreviewSettings;
  separationsPreview?: SeparationsPreviewSettings;
  magicWandOptions?: MagicWandSettings;
}

export type EditingMode = 'vector' | 'text' | 'pixel_trace' | 'layout' | 'export_prep';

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
  rasterEffectsDpi?: 72 | 150 | 300;
  rasterEffectsBg?: 'transparent' | 'white';
  rasterEffectsAntiAlias?: boolean;
  rasterEffectsPadding?: number;
  colorWorkingRgb?: 'sRGB' | 'Display-P3' | 'Adobe-RGB';
  colorWorkingCmyk?: 'US-Web-Coated-SWOP' | 'FOGRA39' | 'Japan-Color';
  colorRenderingIntent?: 'perceptual' | 'relative-colorimetric' | 'saturation' | 'absolute-colorimetric';
  prefsSection?: 'general' | 'selection' | 'type' | 'units' | 'guides' | 'plugins';
}
