import React, { useEffect, useRef, useState } from 'react';
import {
  AlignCenterHorizontal,
  Brush,
  ChevronDown,
  ChevronUp,
  ChevronsDownUp,
  ChevronsUpDown,
  Combine,
  Download,
  FileText,
  History,
  Layers,
  LayoutGrid,
  Link2,
  Minimize2,
  Move,
  Palette,
  PanelLeft,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRight,
  PanelRightClose,
  PanelRightOpen,
  PenTool,
  PictureInPicture2,
  Play,
  Rows3,
  Sliders,
  Sparkles,
  Square,
  SwatchBook,
  Type,
  X,
} from 'lucide-react';
import { PathfinderOp } from '../engine/booleanOps';
import { AlignMode, DistributeMode } from '../engine/documentFactory';
import { PathDistortEffectType, PathDistortOptions } from '../engine/pathEffectsEngine';
import {
  DEFAULT_MODE_PANEL_LAYOUTS,
  DockLayoutState,
  createDefaultDockLayout,
  loadDockLayoutState,
  saveDockLayoutState,
} from '../engine/dockLayoutSchema';
import {
  AnchorPoint,
  Artboard,
  EditingMode,
  GradientDef,
  HistoryEntry,
  PanelId,
  ToolId,
  VectorDocument,
  VectorObject,
  ViewSettings,
  WarpPresetId,
} from '../engine/types';
import {
  AttributesPanel,
  BrushesPanel,
  CharacterStylesPanel,
  ColorGuidePanel,
  CommentsPanel,
  CssPropertiesPanel,
  EnhancedDocumentInfoPanel,
  FlattenerPreviewPanel,
  GlyphsPanel,
  ImageTracePanel,
  InfoPanel,
  LibrariesPanel,
  MagicWandPanel,
  NavigatorPanel,
  OpenTypePanel,
  ParagraphStylesPanel,
  PatternOptionsPanel,
  SeparationsPreviewPanel,
  SvgInteractivityPanel,
  SymbolsPanel,
  TabsPanel,
  ThreeDMaterialsPanel,
  TransparencyPanel,
  VariablesPanel,
  VersionHistoryPanel,
} from './IllustratorPanels';
import {
  AlignPanel,
  ColorPanel,
  GradientPanel,
  LayersPanel,
  PathfinderPanel,
  PropertiesPanel,
  StrokePanel,
  SwatchesPanel,
} from './CoreDesignPanels';
import {
  ActionsPanel,
  AppearancePanel,
  ArtboardsPanel,
  AssetLibraryPanel,
  CharacterParagraphPanel,
  ExportPanel,
  GraphicStylesPanel,
  HistoryPanel,
  LinksPanel,
  TransformPanel,
} from './AdvancedPanels';
import { AiAssistantPanel } from './AiAssistantPanel';

interface RightDockPanelsProps {
  doc: VectorDocument;
  activeArtboard: Artboard;
  selectedObjects: VectorObject[];
  selectedIds: string[];
  setSelectedIds: (ids: string[]) => void;
  activeTool: ToolId;
  history: HistoryEntry[];
  historyIndex: number;
  onJumpHistory: (idx: number) => void;
  openPanels: PanelId[];
  activeRightPanel: PanelId;
  setActiveRightPanel: (p: PanelId) => void;
  onTogglePanel: (p: PanelId) => void;
  onCommitDoc: (updater: (draft: VectorDocument) => void, label?: string) => void;
  onUpdateSelected: (patch: Partial<VectorObject> | ((o: VectorObject) => Partial<VectorObject>), label?: string) => void;
  onAddObjects: (items: VectorObject[], selectNew?: boolean, label?: string) => void;
  onAlign: (mode: AlignMode, toArtboard: boolean, keyObjectId?: string | null) => void;
  onDistribute: (mode: DistributeMode, spacingPx?: number | null, keyObjectId?: string | null) => void;
  onPathfinder: (op: PathfinderOp) => void;
  onApplyGradient: (g: GradientDef) => void;
  onApplyPalette: (colors: string[]) => void;
  onAddLayer: () => void;
  onDeleteLayer: (id: string) => void;
  onDuplicateLayer: (id: string) => void;
  onAddArtboard: (w?: number, h?: number, name?: string) => void;
  onExpandToPaths: () => void;
  onStatus?: (msg: string) => void;
  defaultFillColor?: string;
  defaultStrokeColor?: string;
  defaultStrokeWidth?: number;
  defaultFillNone?: boolean;
  defaultStrokeNone?: boolean;
  activeSwatchTarget?: 'fill' | 'stroke';
  onChangeSwatchTarget?: (t: 'fill' | 'stroke') => void;
  onSwapDefaultColors?: () => void;
  onChangeDefaultFill?: (hex: string | null) => void;
  onChangeDefaultStroke?: (hex: string | null) => void;
  onChangeDefaultStrokeWidth?: (w: number) => void;
  panelFocusNonce?: number;
  onMutateDocSilent?: (updater: (draft: VectorDocument) => void) => void;
  dockSide?: 'left' | 'right';
  onChangeDockSide?: (side: 'left' | 'right') => void;
  collapsed?: boolean;
  onToggleCollapse?: () => void;
  floating?: boolean;
  onToggleFloating?: () => void;
  onOffsetPath?: (offsetPx: number) => void;
  onOutlineStroke?: () => void;
  onSimplifyPath?: (tolerance?: number) => void;
  onUpdateBlendSteps?: (sourceAId: string, sourceBId: string, steps: number, overrides?: { spinePathId?: string | null; alignToPath?: boolean; reverseOrder?: boolean }) => void;
  onCreateSymbol?: (name?: string) => void;
  onInsertSymbol?: (symbolId: string) => void;
  onSyncSymbol?: (symbolId: string) => void;
  onUnlinkSymbol?: () => void;
  customFontFamilies?: string[];
  onRefreshCustomFonts?: (selectedFamily?: string) => void;
  onOpenPrint?: () => void;
  onApplyLiveCompound?: (op: 'unite' | 'subtract' | 'intersect' | 'exclude') => void;
  onApplyWarpPreset?: (preset: WarpPresetId, bend?: number) => void;
  onApplyPathDistortEffect?: (effect: PathDistortEffectType, options?: PathDistortOptions) => void;
  onReplaceDoc?: (doc: VectorDocument, label?: string) => void;
  liveSyncEnabled?: boolean;
  onToggleLiveSync?: () => void;
  onOpenRecolor?: () => void;
  onCreatePattern?: () => void;
  onUpdateGlobalSwatch?: (swatchId: string, nextHex: string) => void;
  onJoinPaths?: () => void;
  onAverageAnchors?: () => void;
  onAddAnchorPoints?: () => void;
  onSplitIntoGrid?: (rows?: number, cols?: number) => void;
  onExpandAppearance?: () => void;
  onConvertLivePaint?: (gapSize?: 'small' | 'medium' | 'large') => void;
  onApplyGraphicStyle?: (styleId: string) => void;
  onSaveGraphicStyle?: (name?: string) => void;
  onLinkTextFrames?: () => void;
  onExpandRepeatGroup?: (groupId?: string) => void;
  onFlipIntertwineCrossing?: (groupId: string, crossingId: string) => void;
  onUpdateGraphObjectData?: (groupId: string, data: import('../engine/types').GraphChartData) => void;
  onRunScript?: (code: string) => { logs: string[]; touchedCount: number; error?: string };
  selectedAnchor?: { objId: string; pointIndex: number } | null;
  setSelectedAnchor?: (a: { objId: string; pointIndex: number } | null) => void;
  selectedAnchors?: Array<{ objId: string; pointIndex: number }>;
  setSelectedAnchors?: (list: Array<{ objId: string; pointIndex: number }>) => void;
  onUpdateSelectedVertex?: (
    objId: string,
    pointIndex: number,
    patch: {
      worldX?: number;
      worldY?: number;
      pointType?: AnchorPoint['pointType'];
      inHandle?: { dx: number; dy: number } | null;
      outHandle?: { dx: number; dy: number } | null;
      retractHandles?: boolean;
    }
  ) => void;
  onSetAnchorsPointType?: (targetType: AnchorPoint['pointType'], retractHandles?: boolean) => void;
  onDeleteSelectedAnchors?: () => void;
  onAlignSelectedAnchors?: (
    mode:
      | 'left'
      | 'center'
      | 'right'
      | 'top'
      | 'middle'
      | 'bottom'
      | 'average-h'
      | 'average-v'
      | 'average-both'
      | 'distribute-h'
      | 'distribute-v'
  ) => void;
  onTransformPathTopology?: (op: 'reverse' | 'toggle-closed' | 'set-start' | 'split-at-vertex') => void;
  onSelectAdjacentVertex?: (delta: -1 | 1) => void;
  onRoundAnchorCorners?: (objId: string, pointIndices: number[], radius: number) => void;
  onSmoothAnchorPoint?: (objId: string, pointIndices: number[], tension?: number) => void;
  onUngroup?: () => void;
  onSelectShapeBuilder?: () => void;
  activeEditingMode?: EditingMode;
  onMakeClippingMask?: () => void;
  view?: ViewSettings;
  setView?: React.Dispatch<React.SetStateAction<ViewSettings>>;
  onZoomFit?: () => void;
}

const PANEL_META: Record<PanelId, { label: string; icon: React.ReactNode }> = {
  properties: { label: 'Properties', icon: <Sliders className="w-3.5 h-3.5" /> },
  layers: { label: 'Layers', icon: <Layers className="w-3.5 h-3.5" /> },
  color: { label: 'Color', icon: <Palette className="w-3.5 h-3.5" /> },
  swatches: { label: 'Swatches', icon: <SwatchBook className="w-3.5 h-3.5" /> },
  stroke: { label: 'Stroke', icon: <PenTool className="w-3.5 h-3.5" /> },
  appearance: { label: 'Appearance', icon: <Brush className="w-3.5 h-3.5" /> },
  'graphic-styles': { label: 'Graphic Styles', icon: <Sparkles className="w-3.5 h-3.5" /> },
  align: { label: 'Align', icon: <AlignCenterHorizontal className="w-3.5 h-3.5" /> },
  pathfinder: { label: 'Pathfinder', icon: <Combine className="w-3.5 h-3.5" /> },
  gradient: { label: 'Gradient', icon: <Palette className="w-3.5 h-3.5" /> },
  transform: { label: 'Transform', icon: <Move className="w-3.5 h-3.5" /> },
  character: { label: 'Character', icon: <Type className="w-3.5 h-3.5" /> },
  paragraph: { label: 'Paragraph', icon: <Type className="w-3.5 h-3.5" /> },
  artboards: { label: 'Artboards', icon: <LayoutGrid className="w-3.5 h-3.5" /> },
  history: { label: 'History', icon: <History className="w-3.5 h-3.5" /> },
  assets: { label: 'Assets & Shapes', icon: <LayoutGrid className="w-3.5 h-3.5" /> },
  actions: { label: 'Actions', icon: <Play className="w-3.5 h-3.5" /> },
  links: { label: 'Links', icon: <Link2 className="w-3.5 h-3.5" /> },
  export: { label: 'Export', icon: <Download className="w-3.5 h-3.5" /> },
  'doc-info': { label: 'Doc Info', icon: <FileText className="w-3.5 h-3.5" /> },
  'ai-assistant': { label: 'AI Studio', icon: <Sparkles className="w-3.5 h-3.5" /> },
  '3d-materials': { label: '3D & Materials', icon: <Sparkles className="w-3.5 h-3.5" /> },
  attributes: { label: 'Attributes', icon: <Sliders className="w-3.5 h-3.5" /> },
  brushes: { label: 'Brushes', icon: <Brush className="w-3.5 h-3.5" /> },
  'color-guide': { label: 'Color Guide', icon: <Palette className="w-3.5 h-3.5" /> },
  comments: { label: 'Comments', icon: <FileText className="w-3.5 h-3.5" /> },
  'css-properties': { label: 'CSS Properties', icon: <FileText className="w-3.5 h-3.5" /> },
  'flattener-preview': { label: 'Flattener', icon: <Layers className="w-3.5 h-3.5" /> },
  'image-trace': { label: 'Image Trace', icon: <Combine className="w-3.5 h-3.5" /> },
  info: { label: 'Info', icon: <FileText className="w-3.5 h-3.5" /> },
  libraries: { label: 'Libraries', icon: <LayoutGrid className="w-3.5 h-3.5" /> },
  'magic-wand': { label: 'Magic Wand', icon: <Sparkles className="w-3.5 h-3.5" /> },
  navigator: { label: 'Navigator', icon: <Move className="w-3.5 h-3.5" /> },
  'pattern-options': { label: 'Pattern Options', icon: <LayoutGrid className="w-3.5 h-3.5" /> },
  'separations-preview': { label: 'Separations', icon: <Palette className="w-3.5 h-3.5" /> },
  'svg-interactivity': { label: 'SVG Events', icon: <FileText className="w-3.5 h-3.5" /> },
  symbols: { label: 'Symbols', icon: <Sparkles className="w-3.5 h-3.5" /> },
  transparency: { label: 'Transparency', icon: <Layers className="w-3.5 h-3.5" /> },
  'character-styles': { label: 'Char Styles', icon: <Type className="w-3.5 h-3.5" /> },
  'paragraph-styles': { label: 'Para Styles', icon: <Type className="w-3.5 h-3.5" /> },
  opentype: { label: 'OpenType', icon: <Type className="w-3.5 h-3.5" /> },
  glyphs: { label: 'Glyphs', icon: <Type className="w-3.5 h-3.5" /> },
  tabs: { label: 'Tabs', icon: <Type className="w-3.5 h-3.5" /> },
  variables: { label: 'Variables', icon: <Sliders className="w-3.5 h-3.5" /> },
  'version-history': { label: 'Versions', icon: <History className="w-3.5 h-3.5" /> },
};

const STACK_TOP_TABS: PanelId[] = ['layers', 'artboards', 'navigator', 'info'];
const STACK_MID_TABS: PanelId[] = ['swatches', 'appearance', 'graphic-styles', 'stroke', 'pathfinder', 'align', 'gradient', 'transform', 'transparency', 'brushes', 'symbols', '3d-materials', 'color-guide', 'pattern-options', 'magic-wand', 'attributes', 'image-trace'];
const STACK_BOT_TABS: PanelId[] = ['color', 'properties', 'character', 'export', 'character-styles', 'paragraph-styles', 'opentype', 'glyphs', 'tabs', 'libraries'];
const STACK_FOOTER_TABS: PanelId[] = ['doc-info', 'assets', 'actions', 'links', 'history', 'version-history', 'comments', 'css-properties', 'flattener-preview', 'separations-preview', 'svg-interactivity', 'variables', 'ai-assistant'];
const ALL_RAIL_PANELS: PanelId[] = [
  'layers',
  'properties',
  'color',
  'swatches',
  'stroke',
  'appearance',
  'graphic-styles',
  'pathfinder',
  'align',
  'gradient',
  'transform',
  'character',
  'artboards',
  'assets',
  'actions',
  'links',
  'history',
  'export',
  'doc-info',
  'ai-assistant',
];

export const RightDockPanels: React.FC<RightDockPanelsProps> = (props) => {
  const initialLayoutRef = useRef<DockLayoutState | null>(null);
  if (!initialLayoutRef.current) {
    initialLayoutRef.current = typeof window !== 'undefined'
      ? loadDockLayoutState()
      : createDefaultDockLayout(props.activeEditingMode ?? 'vector');
  }
  const initLayout = initialLayoutRef.current;
  const initStack = initLayout.docks.right.find((g) => g.groupId === 'grp_stack');
  const initSplits = initStack?.splits;

  const [width, setWidth] = useState(() => initStack?.widthPx && initStack.widthPx >= 248 ? initStack.widthPx : 296);
  const [isResizing, setIsResizing] = useState(false);
  const [localCollapsed, setLocalCollapsed] = useState(false);
  const [localDockSide, setLocalDockSide] = useState<'left' | 'right'>('right');
  const [localFloating, setLocalFloating] = useState(false);
  const [floatingShaded, setFloatingShaded] = useState(false);
  const [floatingPos, setFloatingPos] = useState<{ x: number; y: number }>(() => {
    const saved = initLayout.floatingPanels[0];
    if (saved && Number.isFinite(saved.x) && Number.isFinite(saved.y)) {
      return { x: saved.x, y: saved.y };
    }
    return {
      x: typeof window !== 'undefined' ? Math.max(120, window.innerWidth - 360) : 720,
      y: 92,
    };
  });

  const [stackedMode, setStackedMode] = useState(true);
  const [topTab, setTopTab] = useState<PanelId>(() => {
    const cand = initSplits?.[0]?.activeTab;
    return cand && STACK_TOP_TABS.includes(cand) ? cand : 'layers';
  });
  const [midTab, setMidTab] = useState<PanelId>(() => {
    const cand = initSplits?.[1]?.activeTab;
    return cand && STACK_MID_TABS.includes(cand) ? cand : 'appearance';
  });
  const [botTab, setBotTab] = useState<PanelId>(() => {
    const cand = initSplits?.[2]?.activeTab;
    return cand && STACK_BOT_TABS.includes(cand) ? cand : 'color';
  });
  const [footerTab, setFooterTab] = useState<PanelId>('doc-info');

  const [topExpanded, setTopExpanded] = useState(true);
  const [midExpanded, setMidExpanded] = useState(true);
  const [botExpanded, setBotExpanded] = useState(true);
  const [footerExpanded, setFooterExpanded] = useState(false);

  const dockSide = props.dockSide ?? localDockSide;
  const setDockSide = (side: 'left' | 'right') => {
    setLocalDockSide(side);
    props.onChangeDockSide?.(side);
  };

  const collapsed = props.collapsed ?? localCollapsed;
  const setCollapsed = (next: boolean) => {
    if (props.onToggleCollapse) {
      if (next !== collapsed) props.onToggleCollapse();
    } else {
      setLocalCollapsed(next);
    }
  };

  const floating = props.floating ?? localFloating;
  const toggleFloating = () => {
    if (props.onToggleFloating) {
      props.onToggleFloating();
    } else {
      setLocalFloating((f) => !f);
    }
    setFloatingShaded(false);
  };

  const allPrimaryExpanded = topExpanded && midExpanded && botExpanded && footerExpanded;
  const toggleAllSections = () => {
    const next = !allPrimaryExpanded;
    setTopExpanded(next);
    setMidExpanded(next);
    setBotExpanded(next);
    setFooterExpanded(next);
  };

  const startResize = (e: React.MouseEvent) => {
    const startX = e.clientX;
    const startW = width;
    setIsResizing(true);
    const onMove = (ev: MouseEvent) => {
      const delta = dockSide === 'right' ? startX - ev.clientX : ev.clientX - startX;
      setWidth(Math.max(248, Math.min(460, startW + delta)));
    };
    const onUp = () => {
      setIsResizing(false);
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const startFloatingDrag = (e: React.MouseEvent) => {
    if ((e.target as HTMLElement).closest('button')) return;
    const startX = e.clientX;
    const startY = e.clientY;
    const orig = floatingPos;
    const onMove = (ev: MouseEvent) => {
      setFloatingPos({
        x: Math.max(12, Math.min(window.innerWidth - 280, orig.x + (ev.clientX - startX))),
        y: Math.max(40, Math.min(window.innerHeight - 60, orig.y + (ev.clientY - startY))),
      });
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const lastHandledFocusNonceRef = useRef<number>(0);
  const collapsedRef = useRef(props.collapsed);
  collapsedRef.current = props.collapsed;
  const onToggleCollapseRef = useRef(props.onToggleCollapse);
  onToggleCollapseRef.current = props.onToggleCollapse;

  useEffect(() => {
    const nonce = props.panelFocusNonce ?? 0;
    if (!nonce || nonce === lastHandledFocusNonceRef.current) return;
    lastHandledFocusNonceRef.current = nonce;

    const pid = props.activeRightPanel;
    const resolved: PanelId = pid === 'paragraph' ? 'character' : pid;
    if (onToggleCollapseRef.current) {
      if (collapsedRef.current) onToggleCollapseRef.current();
    } else {
      setLocalCollapsed(false);
    }
    setFloatingShaded(false);

    if (STACK_TOP_TABS.includes(resolved)) {
      setStackedMode(true);
      setTopTab(resolved);
      setTopExpanded(true);
    } else if (STACK_MID_TABS.includes(resolved)) {
      setStackedMode(true);
      setMidTab(resolved);
      setMidExpanded(true);
    } else if (STACK_BOT_TABS.includes(resolved)) {
      setStackedMode(true);
      setBotTab(resolved);
      setBotExpanded(true);
    } else if (STACK_FOOTER_TABS.includes(resolved)) {
      setStackedMode(true);
      setFooterTab(resolved);
      setFooterExpanded(true);
    } else {
      setStackedMode(false);
    }
  }, [props.panelFocusNonce, props.activeRightPanel]);

  // Auto-adapt dock tabs when EditingMode switches (guarded by ref to prevent update loops)
  const lastModeRef = useRef<EditingMode | undefined>(props.activeEditingMode);
  useEffect(() => {
    const mode = props.activeEditingMode;
    if (!mode || mode === lastModeRef.current) return;
    lastModeRef.current = mode;
    const preset = DEFAULT_MODE_PANEL_LAYOUTS[mode];
    if (!preset) return;

    const placeTab = (pid: PanelId) => {
      const resolved: PanelId = pid === 'paragraph' ? 'character' : pid;
      if (STACK_TOP_TABS.includes(resolved)) setTopTab(resolved);
      else if (STACK_MID_TABS.includes(resolved)) setMidTab(resolved);
      else if (STACK_BOT_TABS.includes(resolved)) setBotTab(resolved);
      else if (STACK_FOOTER_TABS.includes(resolved)) setFooterTab(resolved);
    };

    placeTab(preset.topTab);
    placeTab(preset.midTab);
    placeTab(preset.footerTab);
    placeTab(preset.primaryPanel);
    setStackedMode(true);
    setTopExpanded(true);
    setMidExpanded(true);
    setBotExpanded(true);
  }, [props.activeEditingMode]);

  // Persist DockLayoutState schema to localStorage whenever layout changes
  useEffect(() => {
    const activeMode: EditingMode = props.activeEditingMode ?? 'vector';
    const preset = DEFAULT_MODE_PANEL_LAYOUTS[activeMode];
    const layoutState: DockLayoutState = {
      workspaceId: preset.workspaceId,
      activeMode,
      docks: {
        right: [
          {
            groupId: 'grp_inspector',
            widthPx: width,
            collapsed,
            activeTab: props.activeRightPanel,
            tabs: ['properties', 'transform', 'align', 'pathfinder'],
          },
          {
            groupId: 'grp_stack',
            widthPx: width,
            collapsed,
            activeTab: topTab,
            tabs: ['layers', 'swatches', 'color', 'gradient', 'appearance'],
            splits: [
              { ratio: 0.44, activeTab: topTab, tabs: STACK_TOP_TABS },
              { ratio: 0.36, activeTab: midTab, tabs: STACK_MID_TABS },
              { ratio: 0.2, activeTab: botTab, tabs: STACK_BOT_TABS },
            ],
          },
        ],
      },
      floatingPanels: floating
        ? [
            {
              panelId: props.activeRightPanel,
              x: floatingPos.x,
              y: floatingPos.y,
              width: 316,
              shaded: floatingShaded,
            },
          ]
        : [],
    };
    saveDockLayoutState(layoutState);
  }, [props.activeEditingMode, props.activeRightPanel, width, collapsed, topTab, midTab, botTab, floating, floatingPos.x, floatingPos.y, floatingShaded]);

  const selectRailPanel = (pid: PanelId) => {
    const resolved: PanelId = pid === 'paragraph' ? 'character' : pid;
    if (!props.openPanels.includes(resolved)) props.onTogglePanel(resolved);
    props.setActiveRightPanel(resolved);
    setCollapsed(false);
    setFloatingShaded(false);

    if (STACK_TOP_TABS.includes(resolved)) {
      setStackedMode(true);
      setTopTab(resolved);
      setTopExpanded(true);
    } else if (STACK_MID_TABS.includes(resolved)) {
      setStackedMode(true);
      setMidTab(resolved);
      setMidExpanded(true);
    } else if (STACK_BOT_TABS.includes(resolved)) {
      setStackedMode(true);
      setBotTab(resolved);
      setBotExpanded(true);
    } else if (STACK_FOOTER_TABS.includes(resolved)) {
      setStackedMode(true);
      setFooterTab(resolved);
      setFooterExpanded(true);
    } else {
      setStackedMode(false);
    }
  };

  const renderPanelContent = (pid: PanelId) => {
    switch (pid) {
      case 'properties':
        return <PropertiesPanel {...props} onUpdateSelected={props.onUpdateSelected} />;
      case 'layers':
        return <LayersPanel {...props} onUpdateSelected={props.onUpdateSelected} />;
      case 'color':
        return <ColorPanel {...props} onUpdateSelected={props.onUpdateSelected} />;
      case 'swatches':
        return <SwatchesPanel {...props} onUpdateSelected={props.onUpdateSelected} />;
      case 'stroke':
        return <StrokePanel {...props} onUpdateSelected={props.onUpdateSelected} />;
      case 'align':
        return <AlignPanel {...props} onUpdateSelected={props.onUpdateSelected} />;
      case 'pathfinder':
        return <PathfinderPanel {...props} onUpdateSelected={props.onUpdateSelected} />;
      case 'gradient':
        return <GradientPanel {...props} onUpdateSelected={props.onUpdateSelected} />;
      case 'transform':
        return <TransformPanel {...props} onUpdateSelected={props.onUpdateSelected} />;
      case 'appearance':
        return <AppearancePanel {...props} onUpdateSelected={props.onUpdateSelected} />;
      case 'graphic-styles':
        return <GraphicStylesPanel {...props} onUpdateSelected={props.onUpdateSelected} />;
      case 'character':
      case 'paragraph':
        return <CharacterParagraphPanel {...props} onUpdateSelected={props.onUpdateSelected} />;
      case 'artboards':
        return <ArtboardsPanel {...props} onUpdateSelected={props.onUpdateSelected} />;
      case 'history':
        return <HistoryPanel {...props} onUpdateSelected={props.onUpdateSelected} />;
      case 'assets':
        return <AssetLibraryPanel {...props} onUpdateSelected={props.onUpdateSelected} />;
      case 'actions':
        return <ActionsPanel {...props} onUpdateSelected={props.onUpdateSelected} />;
      case 'links':
        return <LinksPanel {...props} onUpdateSelected={props.onUpdateSelected} />;
      case 'export':
        return (
          <ExportPanel
            doc={props.doc}
            selectedIds={props.selectedIds}
            onCommitDoc={props.onCommitDoc}
            onStatus={props.onStatus}
            onOpenPrint={props.onOpenPrint}
          />
        );
      case 'doc-info':
        return (
          <EnhancedDocumentInfoPanel
            doc={props.doc}
            activeArtboard={props.activeArtboard}
            selectedObjects={props.selectedObjects}
          />
        );
      case '3d-materials':
        return <ThreeDMaterialsPanel {...props} />;
      case 'attributes':
        return <AttributesPanel {...props} />;
      case 'brushes':
        return <BrushesPanel {...props} />;
      case 'color-guide':
        return <ColorGuidePanel {...props} />;
      case 'comments':
        return <CommentsPanel {...props} />;
      case 'css-properties':
        return <CssPropertiesPanel {...props} />;
      case 'flattener-preview':
        return <FlattenerPreviewPanel {...props} />;
      case 'image-trace':
        return <ImageTracePanel {...props} />;
      case 'info':
        return <InfoPanel {...props} />;
      case 'libraries':
        return <LibrariesPanel {...props} />;
      case 'magic-wand':
        return <MagicWandPanel {...props} />;
      case 'navigator':
        return <NavigatorPanel {...props} />;
      case 'pattern-options':
        return <PatternOptionsPanel {...props} />;
      case 'separations-preview':
        return <SeparationsPreviewPanel {...props} />;
      case 'svg-interactivity':
        return <SvgInteractivityPanel {...props} />;
      case 'symbols':
        return <SymbolsPanel {...props} />;
      case 'transparency':
        return <TransparencyPanel {...props} />;
      case 'character-styles':
        return <CharacterStylesPanel {...props} />;
      case 'paragraph-styles':
        return <ParagraphStylesPanel {...props} />;
      case 'opentype':
        return <OpenTypePanel {...props} />;
      case 'glyphs':
        return <GlyphsPanel {...props} />;
      case 'tabs':
        return <TabsPanel {...props} />;
      case 'variables':
        return <VariablesPanel {...props} />;
      case 'version-history':
        return <VersionHistoryPanel {...props} />;
      case 'ai-assistant':
        return (
          <AiAssistantPanel
            doc={props.doc}
            activeArtboard={props.activeArtboard}
            activeTool={props.activeTool}
            onApplyPalette={props.onApplyPalette}
            onAddObjects={props.onAddObjects}
          />
        );
    }
  };

  const rawActivePid = props.openPanels.includes(props.activeRightPanel)
    ? props.activeRightPanel
    : props.openPanels[0] ?? 'properties';
  const activePid: PanelId = rawActivePid in PANEL_META ? rawActivePid : 'properties';

  const CollapseExpandIcon = dockSide === 'right'
    ? (collapsed ? PanelRightOpen : PanelRightClose)
    : (collapsed ? PanelLeftOpen : PanelLeftClose);

  const isRailOnly = collapsed || floating;

  // Floating Inspector Window (when undocked) with smooth shade collapse/expand
  const floatingWindow = floating && (
    <div
      style={{ left: floatingPos.x, top: floatingPos.y, width: 316 }}
      className="fixed z-45 rounded-lg bg-[var(--vm-bg-panel)] border border-[var(--vm-border)] shadow-2xl flex flex-col overflow-hidden select-none vm-menu-pop"
    >
      <div
        onMouseDown={startFloatingDrag}
        className="h-7 px-2 bg-[var(--vm-bg-app)] border-b border-[var(--vm-border)] flex items-center justify-between gap-2 cursor-move"
      >
        <div className="flex items-center gap-1.5 text-[11px] font-medium text-[var(--vm-text-primary)] truncate">
          {PANEL_META[activePid].icon}
          <span className="truncate">{PANEL_META[activePid].label}</span>
        </div>
        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={() => setFloatingShaded((s) => !s)}
            title={floatingShaded ? 'Expand Floating Panel' : 'Collapse Floating Panel'}
            className="p-1 rounded-xs text-[var(--vm-text-secondary)] hover:text-[var(--vm-text-primary)] hover:bg-[var(--vm-bg-elevated)]"
          >
            <ChevronUp
              className={`w-3.5 h-3.5 vm-spring-chevron ${
                floatingShaded ? 'rotate-180' : 'rotate-0'
              }`}
            />
          </button>
          <button
            type="button"
            onClick={toggleFloating}
            title="Re-Dock Panel into Studio Dock"
            className="p-1 rounded-xs text-[var(--vm-text-secondary)] hover:text-sky-400 hover:bg-[var(--vm-bg-elevated)]"
          >
            <Minimize2 className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={toggleFloating}
            title="Close Floating View & Dock"
            className="p-1 rounded-xs text-[var(--vm-text-secondary)] hover:text-rose-400 hover:bg-rose-500/15"
          >
            <X className="w-3 h-3" />
          </button>
        </div>
      </div>
      <div
        className={`grid vm-spring-ribbon ${
          floatingShaded ? 'grid-rows-[0fr] opacity-0 pointer-events-none' : 'grid-rows-[1fr] opacity-100'
        }`}
      >
        <div className="overflow-hidden">
          <div
            className={`max-h-[65vh] overflow-y-auto bg-[var(--vm-bg-panel)] vm-spring-ribbon-inner ${
              floatingShaded ? '-translate-y-2 opacity-0' : 'translate-y-0 opacity-100'
            }`}
          >
            {renderPanelContent(activePid)}
          </div>
        </div>
      </div>
    </div>
  );

  const renderStackSection = (
    tabs: PanelId[],
    activeTab: PanelId,
    setTab: (p: PanelId) => void,
    expanded: boolean,
    setExpanded: React.Dispatch<React.SetStateAction<boolean>>,
    flexWeight: number
  ) => (
    <section
      style={{
        flexGrow: expanded ? flexWeight : 0,
        flexShrink: 0,
        flexBasis: '25px',
      }}
      className="min-h-0 flex flex-col border-b border-[var(--vm-border)] overflow-hidden transition-[flex-grow] duration-[320ms] ease-[var(--vm-spring-soft)]"
    >
      <div className="h-6 px-1 bg-[var(--vm-bg-app)] border-b border-[var(--vm-border)] flex items-center justify-between gap-0.5 shrink-0">
        <div className="flex items-center gap-0.5 overflow-x-auto min-w-0">
          {tabs.map((pid) => (
            <button
              key={pid}
              type="button"
              onClick={() => {
                setTab(pid);
                setExpanded(true);
                props.setActiveRightPanel(pid);
              }}
              className={`px-2 py-0.5 text-[11px] font-medium whitespace-nowrap rounded-t-xs transition-colors ${
                expanded && activeTab === pid
                  ? 'bg-[var(--vm-bg-panel)] text-[var(--vm-text-primary)] border-t border-x border-[var(--vm-border-subtle)]'
                  : 'text-[var(--vm-text-muted)] hover:text-[var(--vm-text-primary)]'
              }`}
            >
              {PANEL_META[pid].label}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => setExpanded((e) => !e)}
          title={expanded ? `Collapse ${PANEL_META[activeTab].label} Section` : `Expand ${PANEL_META[activeTab].label} Section`}
          aria-label={expanded ? 'Collapse Panel Section' : 'Expand Panel Section'}
          aria-expanded={expanded}
          className="p-0.5 rounded-xs text-[var(--vm-text-muted)] hover:text-[var(--vm-text-primary)] hover:bg-[var(--vm-bg-elevated)] shrink-0 transition-colors"
        >
          <ChevronDown
            className={`w-3 h-3 vm-spring-chevron ${
              expanded ? 'rotate-0' : '-rotate-90'
            }`}
          />
        </button>
      </div>
      <div
        aria-hidden={!expanded}
        className={`flex-1 min-h-0 bg-[var(--vm-bg-panel)] vm-spring-drawer ${
          expanded ? 'overflow-y-auto translate-y-0 opacity-100' : 'overflow-hidden -translate-y-1.5 opacity-0 pointer-events-none'
        }`}
      >
        {renderPanelContent(activeTab)}
      </div>
    </section>
  );

  const railStrip = (
    <div
      className={`w-9 shrink-0 h-full ${
        isRailOnly ? '' : dockSide === 'right' ? 'border-r' : 'border-l'
      } border-[var(--vm-border)] bg-[var(--vm-bg-panel)] flex flex-col items-center py-1.5 gap-1 overflow-y-auto`}
    >
      <button
        type="button"
        onClick={() => {
          if (floating) toggleFloating();
          else setCollapsed(!collapsed);
        }}
        title={floating ? 'Re-Dock Studio Panels' : collapsed ? 'Expand Studio Dock' : 'Collapse Studio Dock'}
        aria-label={collapsed ? 'Expand Studio Dock' : 'Collapse Studio Dock'}
        className="w-7 h-5 rounded-xs flex items-center justify-center text-[var(--vm-text-secondary)] hover:text-[var(--vm-accent)] hover:bg-[var(--vm-bg-elevated)] transition-colors"
      >
        <CollapseExpandIcon className="w-3.5 h-3.5" />
      </button>
      {isRailOnly && (
        <>
          <button
            type="button"
            onClick={() => setDockSide(dockSide === 'right' ? 'left' : 'right')}
            title={dockSide === 'right' ? 'Move Dock to Left Side' : 'Move Dock to Right Side'}
            className="w-7 h-5 rounded-xs flex items-center justify-center text-[var(--vm-text-muted)] hover:text-[var(--vm-text-primary)] hover:bg-[var(--vm-bg-elevated)] transition-colors"
          >
            {dockSide === 'right' ? <PanelLeft className="w-3 h-3" /> : <PanelRight className="w-3 h-3" />}
          </button>
          <span className="w-5 h-px bg-[var(--vm-border-subtle)] my-0.5" />
        </>
      )}
      {ALL_RAIL_PANELS.map((pid) => {
        const isCurrent = stackedMode && !isRailOnly
          ? (topExpanded && topTab === pid) ||
            (midExpanded && midTab === pid) ||
            (botExpanded && botTab === pid) ||
            (footerExpanded && footerTab === pid)
          : activePid === pid;
        return (
          <button
            key={pid}
            type="button"
            title={PANEL_META[pid].label}
            onClick={() => {
              if (floating) {
                props.setActiveRightPanel(pid);
                setFloatingShaded(false);
              } else {
                selectRailPanel(pid);
              }
            }}
            className={`w-7 h-6 rounded-xs flex items-center justify-center transition-colors shrink-0 ${
              isCurrent
                ? 'bg-[var(--vm-bg-app)] text-[var(--vm-accent)] border border-[var(--vm-border-subtle)]'
                : 'text-[var(--vm-text-secondary)] hover:text-[var(--vm-text-primary)] hover:bg-[var(--vm-bg-elevated)]'
            }`}
          >
            {PANEL_META[pid].icon}
          </button>
        );
      })}
    </div>
  );

  const resizeHandle = !isRailOnly && (
    <div
      onMouseDown={startResize}
      title="Drag to Resize Dock Width"
      className="w-1 h-full cursor-ew-resize hover:bg-sky-500/60 transition-colors shrink-0"
    />
  );

  const mainColumn = (
    <div
      aria-hidden={isRailOnly}
      className={`min-w-0 flex flex-col h-full overflow-hidden transition-[flex-grow,transform,opacity] duration-[360ms] ease-[var(--vm-spring-ease)] ${
        isRailOnly
          ? `flex-[0.0001] opacity-0 pointer-events-none ${dockSide === 'right' ? 'translate-x-7' : '-translate-x-7'}`
          : 'flex-1 translate-x-0 opacity-100'
      }`}
    >
      <div className="flex flex-col h-full min-w-0" style={{ width: Math.max(210, width - 40) }}>
      {/* Top Dock Header Bar with Collapse/Expand All, Dock Left/Right, Float, Single/Stacked, Collapse Dock */}
      <div className="h-6 px-2 border-b border-[var(--vm-border)] flex items-center justify-between bg-[var(--vm-bg-app)] shrink-0">
        <div className="flex items-center gap-1.5 text-[10px] font-medium text-[var(--vm-text-muted)] truncate">
          {!stackedMode ? (
            <>
              {PANEL_META[activePid].icon}
              <span className="text-[var(--vm-text-secondary)]">{PANEL_META[activePid].label}</span>
            </>
          ) : (
            <span className="flex items-center gap-1.5">
              <span>Studio Dock</span>
              {props.activeEditingMode && (
                <span className="px-1 py-px rounded-xs text-[9px] uppercase tracking-wider bg-[var(--vm-bg-elevated)] text-[var(--vm-accent)] border border-[var(--vm-border-subtle)]">
                  {props.activeEditingMode.replace('_', ' ')}
                </span>
              )}
            </span>
          )}
        </div>
        <div className="flex items-center gap-0.5 shrink-0">
          {stackedMode && (
            <button
              type="button"
              onClick={toggleAllSections}
              title={allPrimaryExpanded ? 'Collapse All Dock Sections' : 'Expand All Dock Sections'}
              className="p-0.5 rounded-xs text-[var(--vm-text-secondary)] hover:text-[var(--vm-text-primary)] hover:bg-[var(--vm-bg-elevated)]"
            >
              {allPrimaryExpanded ? <ChevronsDownUp className="w-3 h-3" /> : <ChevronsUpDown className="w-3 h-3" />}
            </button>
          )}
          <button
            type="button"
            onClick={() => setDockSide(dockSide === 'right' ? 'left' : 'right')}
            title={dockSide === 'right' ? 'Dock Panels on Left' : 'Dock Panels on Right'}
            className="p-0.5 rounded-xs text-[var(--vm-text-secondary)] hover:text-[var(--vm-text-primary)] hover:bg-[var(--vm-bg-elevated)]"
          >
            {dockSide === 'right' ? <PanelLeft className="w-3 h-3" /> : <PanelRight className="w-3 h-3" />}
          </button>
          <button
            type="button"
            onClick={toggleFloating}
            title="Undock Active Panel to Floating Window"
            className="p-0.5 rounded-xs text-[var(--vm-text-secondary)] hover:text-sky-400 hover:bg-[var(--vm-bg-elevated)]"
          >
            <PictureInPicture2 className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={() => setStackedMode((s) => !s)}
            title={stackedMode ? 'Switch to Single Focused Panel' : 'Switch to Stacked Studio Dock'}
            className={`p-0.5 rounded-xs hover:bg-[var(--vm-bg-elevated)] ${
              stackedMode ? 'text-sky-400' : 'text-[var(--vm-text-secondary)]'
            }`}
          >
            {stackedMode ? <Rows3 className="w-3 h-3" /> : <Square className="w-2.5 h-2.5" />}
          </button>
          <button
            type="button"
            onClick={() => setCollapsed(true)}
            title="Collapse Studio Dock"
            className="p-0.5 rounded-xs text-[var(--vm-text-secondary)] hover:text-[var(--vm-text-primary)] hover:bg-[var(--vm-bg-elevated)]"
          >
            <CollapseExpandIcon className="w-3 h-3" />
          </button>
          {!stackedMode && (
            <button
              type="button"
              onClick={() => props.onTogglePanel(activePid)}
              title="Close Tab"
              className="p-0.5 rounded-xs hover:bg-rose-500/20 text-[var(--vm-text-secondary)] hover:text-rose-400"
            >
              <X className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>

      {stackedMode ? (
        <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
          {renderStackSection(STACK_TOP_TABS, topTab, setTopTab, topExpanded, setTopExpanded, 0.9)}
          {renderStackSection(STACK_MID_TABS, midTab, setMidTab, midExpanded, setMidExpanded, 1.05)}
          {renderStackSection(STACK_BOT_TABS, botTab, setBotTab, botExpanded, setBotExpanded, 1.25)}

          {/* Collapsible 4th Bottom Drawer: Doc Info | Assets | History | AI Studio */}
          <section
            style={{
              flexGrow: footerExpanded ? 0.95 : 0,
              flexShrink: 0,
              flexBasis: '25px',
            }}
            className="min-h-0 flex flex-col bg-[var(--vm-bg-panel)] overflow-hidden transition-[flex-grow] duration-[320ms] ease-[var(--vm-spring-soft)]"
          >
            <div className="h-6 px-1 bg-[var(--vm-bg-app)] border-b border-[var(--vm-border)] flex items-center justify-between gap-0.5 shrink-0">
              <div className="flex items-center gap-0.5 overflow-x-auto">
                {STACK_FOOTER_TABS.map((pid) => (
                  <button
                    key={pid}
                    type="button"
                    onClick={() => {
                      if (footerExpanded && footerTab === pid) {
                        setFooterExpanded(false);
                      } else {
                        setFooterTab(pid);
                        setFooterExpanded(true);
                        props.setActiveRightPanel(pid);
                      }
                    }}
                    className={`px-1.5 py-0.5 text-[10px] font-medium whitespace-nowrap rounded-t-xs transition-colors ${
                      footerExpanded && footerTab === pid
                        ? 'bg-[var(--vm-bg-panel)] text-[var(--vm-text-primary)] border-t border-x border-[var(--vm-border-subtle)]'
                        : 'text-[var(--vm-text-muted)] hover:text-[var(--vm-text-primary)]'
                    }`}
                  >
                    {PANEL_META[pid].label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setFooterExpanded((e) => !e)}
                title={footerExpanded ? 'Collapse Bottom Drawer' : 'Expand Bottom Drawer'}
                aria-expanded={footerExpanded}
                className="p-0.5 text-[var(--vm-text-muted)] hover:text-[var(--vm-text-primary)] shrink-0 transition-colors"
              >
                <ChevronDown
                  className={`w-3 h-3 vm-spring-chevron ${
                    footerExpanded ? 'rotate-0' : '-rotate-90'
                  }`}
                />
              </button>
            </div>
            <div
              aria-hidden={!footerExpanded}
              className={`flex-1 min-h-0 vm-spring-drawer ${
                footerExpanded ? 'overflow-y-auto translate-y-0 opacity-100' : 'overflow-hidden -translate-y-1.5 opacity-0 pointer-events-none'
              }`}
            >
              {renderPanelContent(footerTab)}
            </div>
          </section>
        </div>
      ) : (
        <div className="flex-1 min-h-0 overflow-y-auto">{renderPanelContent(activePid)}</div>
      )}
      </div>
    </div>
  );

  return (
    <>
      {!isRailOnly && (
        <div
          onClick={() => setCollapsed(true)}
          aria-hidden="true"
          className="hidden max-[900px]:block fixed inset-0 z-30 bg-black/40 backdrop-blur-[1px]"
        />
      )}
      <aside
        className={`relative shrink-0 h-full bg-[var(--vm-bg-panel)] ${
          dockSide === 'right' ? 'border-l' : 'border-r'
        } border-[var(--vm-border)] flex select-none overflow-hidden ${
          isResizing ? '' : 'vm-dock-panel'
        } ${
          !isRailOnly
            ? `max-[900px]:fixed max-[900px]:top-0 max-[900px]:bottom-0 max-[900px]:z-40 max-[900px]:shadow-2xl ${
                dockSide === 'right' ? 'max-[900px]:right-0' : 'max-[900px]:left-0'
              }`
            : ''
        }`}
        style={{ width: isRailOnly ? 36 : width }}
      >
        {dockSide === 'right' ? (
          <>
            {railStrip}
            {resizeHandle}
            {mainColumn}
          </>
        ) : (
          <>
            {mainColumn}
            {resizeHandle}
            {railStrip}
          </>
        )}
      </aside>
      {floatingWindow}
    </>
  );
};
