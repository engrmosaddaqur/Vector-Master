import React, { useEffect, useRef, useState } from 'react';
import {
  AlignCenterHorizontal,
  Brush,
  Check,
  ChevronDown,
  ChevronsDownUp,
  ChevronsUpDown,
  Clock,
  Columns2,
  Combine,
  Compass,
  Download,
  FileText,
  History,
  Info,
  Layers,
  LayoutGrid,
  Link2,
  MessageSquare,
  Minimize2,
  MoreHorizontal,
  Move,
  Paintbrush,
  Palette,
  PanelLeft,
  PanelRight,
  PenTool,
  PictureInPicture2,
  Pin,
  PinOff,
  Play,
  RotateCcw,
  Rows3,
  Settings,
  Sliders,
  SlidersVertical,
  Sparkles,
  Square,
  Stamp,
  SwatchBook,
  Type,
  WandSparkles,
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
  properties: { label: 'Properties', icon: <Settings className="w-[17px] h-[17px]" /> },
  layers: { label: 'Layers', icon: <Layers className="w-[17px] h-[17px]" /> },
  color: { label: 'Color', icon: <Palette className="w-[17px] h-[17px]" /> },
  swatches: { label: 'Swatches', icon: <SwatchBook className="w-[17px] h-[17px]" /> },
  stroke: { label: 'Stroke', icon: <PenTool className="w-[17px] h-[17px]" /> },
  appearance: { label: 'Appearance', icon: <SlidersVertical className="w-[17px] h-[17px]" /> },
  'graphic-styles': { label: 'Graphic Styles', icon: <Sparkles className="w-[17px] h-[17px]" /> },
  align: { label: 'Align', icon: <AlignCenterHorizontal className="w-[17px] h-[17px]" /> },
  pathfinder: { label: 'Pathfinder', icon: <Combine className="w-[17px] h-[17px]" /> },
  gradient: { label: 'Gradient', icon: <Palette className="w-[17px] h-[17px]" /> },
  transform: { label: 'Transform', icon: <Move className="w-[17px] h-[17px]" /> },
  character: { label: 'Character', icon: <Type className="w-[17px] h-[17px]" /> },
  paragraph: { label: 'Paragraph', icon: <Type className="w-[17px] h-[17px]" /> },
  artboards: { label: 'Artboards', icon: <Columns2 className="w-[17px] h-[17px]" /> },
  history: { label: 'History', icon: <History className="w-[17px] h-[17px]" /> },
  assets: { label: 'Assets & Shapes', icon: <LayoutGrid className="w-[17px] h-[17px]" /> },
  actions: { label: 'Actions', icon: <Play className="w-[17px] h-[17px]" /> },
  links: { label: 'Links', icon: <Link2 className="w-[17px] h-[17px]" /> },
  export: { label: 'Export', icon: <Download className="w-[17px] h-[17px]" /> },
  'doc-info': { label: 'Doc Info', icon: <FileText className="w-[17px] h-[17px]" /> },
  'ai-assistant': { label: 'AI Studio', icon: <Sparkles className="w-[17px] h-[17px]" /> },
  '3d-materials': { label: '3D & Materials', icon: <Sparkles className="w-[17px] h-[17px]" /> },
  attributes: { label: 'Attributes', icon: <Sliders className="w-[17px] h-[17px]" /> },
  brushes: { label: 'Brushes', icon: <Paintbrush className="w-[17px] h-[17px]" /> },
  'color-guide': { label: 'Color Guide', icon: <Palette className="w-[17px] h-[17px]" /> },
  comments: { label: 'Comments', icon: <MessageSquare className="w-[17px] h-[17px]" /> },
  'css-properties': { label: 'CSS Properties', icon: <FileText className="w-[17px] h-[17px]" /> },
  'flattener-preview': { label: 'Flattener', icon: <Layers className="w-[17px] h-[17px]" /> },
  'image-trace': { label: 'Image Trace', icon: <Combine className="w-[17px] h-[17px]" /> },
  info: { label: 'Info', icon: <Info className="w-[17px] h-[17px]" /> },
  libraries: { label: 'Libraries', icon: <LayoutGrid className="w-[17px] h-[17px]" /> },
  'magic-wand': { label: 'Magic Wand', icon: <WandSparkles className="w-[17px] h-[17px]" /> },
  navigator: { label: 'Navigator', icon: <Compass className="w-[17px] h-[17px]" /> },
  'pattern-options': { label: 'Pattern Options', icon: <LayoutGrid className="w-[17px] h-[17px]" /> },
  'separations-preview': { label: 'Separations', icon: <Palette className="w-[17px] h-[17px]" /> },
  'svg-interactivity': { label: 'SVG Events', icon: <FileText className="w-[17px] h-[17px]" /> },
  symbols: { label: 'Symbols', icon: <Stamp className="w-[17px] h-[17px]" /> },
  transparency: { label: 'Transparency', icon: <Brush className="w-[17px] h-[17px]" /> },
  'character-styles': { label: 'Char Styles', icon: <Type className="w-[17px] h-[17px]" /> },
  'paragraph-styles': { label: 'Para Styles', icon: <Type className="w-[17px] h-[17px]" /> },
  opentype: { label: 'OpenType', icon: <Type className="w-[17px] h-[17px]" /> },
  glyphs: { label: 'Glyphs', icon: <Type className="w-[17px] h-[17px]" /> },
  tabs: { label: 'Tabs', icon: <Type className="w-[17px] h-[17px]" /> },
  variables: { label: 'Variables', icon: <Sliders className="w-[17px] h-[17px]" /> },
  'version-history': { label: 'Versions', icon: <Clock className="w-[17px] h-[17px]" /> },
};

const STACK_TOP_TABS: PanelId[] = ['layers', 'artboards', 'navigator', 'info'];
const STACK_MID_TABS: PanelId[] = ['swatches', 'appearance', 'graphic-styles', 'stroke', 'pathfinder', 'align', 'gradient', 'transform', 'transparency', 'brushes', 'symbols', '3d-materials', 'color-guide', 'pattern-options', 'magic-wand', 'attributes', 'image-trace'];
const STACK_BOT_TABS: PanelId[] = ['color', 'properties', 'character', 'export', 'character-styles', 'paragraph-styles', 'opentype', 'glyphs', 'tabs', 'libraries'];
const STACK_FOOTER_TABS: PanelId[] = ['doc-info', 'assets', 'actions', 'links', 'history', 'version-history', 'comments', 'css-properties', 'flattener-preview', 'separations-preview', 'svg-interactivity', 'variables', 'ai-assistant'];
const ALL_RAIL_PANELS: PanelId[] = [
  'layers',
  'properties',
  'appearance',
  'graphic-styles',
  'color',
  'history',
  'navigator',
  'artboards',
  'stroke',
  'brushes',
  'version-history',
  'symbols',
  'assets',
  'info',
  'comments',
  'magic-wand',
  'swatches',
  'gradient',
  'transform',
  'align',
  'pathfinder',
  'character',
  'transparency',
  'actions',
  'links',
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

  const [stackedMode, setStackedMode] = useState(false);
  const [pinned, setPinned] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    try {
      const saved = window.localStorage.getItem('vm_dock_pinned_v1');
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [floatMenuOpen, setFloatMenuOpen] = useState(false);
  const [hoverExpanded, setHoverExpanded] = useState(false);
  const moreMenuRef = useRef<HTMLDivElement | null>(null);
  const floatMenuRef = useRef<HTMLDivElement | null>(null);
  const hoverOpenTimerRef = useRef<number | null>(null);
  const hoverCloseTimerRef = useRef<number | null>(null);
  const ignoreHoverUntilRef = useRef<number>(0);

  const clearHoverTimers = () => {
    if (hoverOpenTimerRef.current !== null) {
      window.clearTimeout(hoverOpenTimerRef.current);
      hoverOpenTimerRef.current = null;
    }
    if (hoverCloseTimerRef.current !== null) {
      window.clearTimeout(hoverCloseTimerRef.current);
      hoverCloseTimerRef.current = null;
    }
  };

  useEffect(() => () => clearHoverTimers(), []);

  useEffect(() => {
    try {
      window.localStorage.setItem('vm_dock_pinned_v1', String(pinned));
    } catch {
      // ignore storage quota errors
    }
  }, [pinned]);

  useEffect(() => {
    if (!moreMenuOpen && !floatMenuOpen) return;
    const onDocDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (moreMenuOpen && moreMenuRef.current && !moreMenuRef.current.contains(target)) {
        setMoreMenuOpen(false);
      }
      if (floatMenuOpen && floatMenuRef.current && !floatMenuRef.current.contains(target)) {
        setFloatMenuOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMoreMenuOpen(false);
        setFloatMenuOpen(false);
      }
    };
    window.addEventListener('mousedown', onDocDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onDocDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [moreMenuOpen, floatMenuOpen]);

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
      setTopTab(resolved);
      setTopExpanded(true);
    } else if (STACK_MID_TABS.includes(resolved)) {
      setMidTab(resolved);
      setMidExpanded(true);
    } else if (STACK_BOT_TABS.includes(resolved)) {
      setBotTab(resolved);
      setBotExpanded(true);
    } else if (STACK_FOOTER_TABS.includes(resolved)) {
      setFooterTab(resolved);
      setFooterExpanded(true);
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

  const resetPanelLayout = () => {
    setWidth(296);
    setPinned(true);
    setStackedMode(false);
    setDockSide('right');
    setLocalFloating(false);
    if (floating && props.onToggleFloating) props.onToggleFloating();
    setFloatingShaded(false);
    setCollapsed(false);
    setTopTab('layers');
    setMidTab('appearance');
    setBotTab('color');
    setFooterTab('doc-info');
    setTopExpanded(true);
    setMidExpanded(true);
    setBotExpanded(true);
    setFooterExpanded(false);
    setMoreMenuOpen(false);
    setFloatMenuOpen(false);
    props.setActiveRightPanel('layers');
    props.onStatus?.('Panel layout reset to default');
  };

  const selectRailPanel = (pid: PanelId) => {
    const resolved: PanelId = pid === 'paragraph' ? 'character' : pid;
    if (!props.openPanels.includes(resolved)) props.onTogglePanel(resolved);
    props.setActiveRightPanel(resolved);
    setCollapsed(false);
    setFloatingShaded(false);

    if (STACK_TOP_TABS.includes(resolved)) {
      setTopTab(resolved);
      setTopExpanded(true);
    } else if (STACK_MID_TABS.includes(resolved)) {
      setMidTab(resolved);
      setMidExpanded(true);
    } else if (STACK_BOT_TABS.includes(resolved)) {
      setBotTab(resolved);
      setBotExpanded(true);
    } else if (STACK_FOOTER_TABS.includes(resolved)) {
      setFooterTab(resolved);
      setFooterExpanded(true);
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

  const isRailOnly = (collapsed && !hoverExpanded) || floating;
  const showHiddenTab = collapsed && !floating && !hoverExpanded;
  const activeTabTitle = stackedMode ? 'Studio Dock' : PANEL_META[activePid].label;

  const scheduleHoverExpand = () => {
    if (Date.now() < ignoreHoverUntilRef.current || !collapsed || floating) return;
    if (hoverCloseTimerRef.current !== null) {
      window.clearTimeout(hoverCloseTimerRef.current);
      hoverCloseTimerRef.current = null;
    }
    if (hoverExpanded || hoverOpenTimerRef.current !== null) return;
    hoverOpenTimerRef.current = window.setTimeout(() => {
      hoverOpenTimerRef.current = null;
      setHoverExpanded(true);
    }, 70);
  };

  const scheduleHoverCollapse = () => {
    if (hoverOpenTimerRef.current !== null) {
      window.clearTimeout(hoverOpenTimerRef.current);
      hoverOpenTimerRef.current = null;
    }
    if (hoverCloseTimerRef.current !== null) {
      window.clearTimeout(hoverCloseTimerRef.current);
    }
    hoverCloseTimerRef.current = window.setTimeout(() => {
      hoverCloseTimerRef.current = null;
      if (moreMenuOpen || isResizing) return;
      setHoverExpanded(false);
      if (!pinned) setCollapsed(true);
    }, 180);
  };

  const hidePanelNow = () => {
    clearHoverTimers();
    ignoreHoverUntilRef.current = Date.now() + 450;
    setMoreMenuOpen(false);
    setHoverExpanded(false);
    setCollapsed(true);
  };

  const handleTogglePin = () => {
    clearHoverTimers();
    if (pinned && !hoverExpanded && !collapsed) {
      setPinned(false);
      hidePanelNow();
    } else {
      setPinned(true);
      setHoverExpanded(false);
      setCollapsed(false);
    }
  };

  // Floating Panel Window (unified chrome matching the reference screenshot)
  const floatingWindow = floating && (
    <div
      style={{ left: floatingPos.x, top: floatingPos.y, width: 320 }}
      className="fixed z-45 rounded-lg bg-[var(--vm-bg-panel)] border border-[var(--vm-border-subtle)]/70 shadow-2xl flex flex-col overflow-visible select-none vm-menu-pop"
    >
      <div
        onMouseDown={startFloatingDrag}
        className="h-10 px-2.5 bg-[var(--vm-bg-app)] border-b border-[var(--vm-border-subtle)]/60 rounded-t-lg flex items-center justify-between gap-2 cursor-move shrink-0"
      >
        <div className="px-3 py-1 rounded bg-[var(--vm-bg-elevated)]/90 border border-[var(--vm-border-subtle)]/50 text-[13px] font-semibold tracking-tight text-[var(--vm-text-primary)] truncate leading-none">
          {PANEL_META[activePid].label}
        </div>
        <div className="flex items-center gap-1 shrink-0 relative" ref={floatMenuRef}>
          <button
            type="button"
            onClick={() => setFloatingShaded((s) => !s)}
            title={floatingShaded ? 'Pin Panel Open' : 'Collapse Panel Body'}
            aria-label={floatingShaded ? 'Expand Floating Panel' : 'Collapse Floating Panel'}
            className={`w-7 h-7 rounded flex items-center justify-center transition-colors ${
              floatingShaded
                ? 'text-[var(--vm-text-secondary)] hover:text-[var(--vm-text-primary)] hover:bg-[var(--vm-bg-elevated)]'
                : 'text-sky-400 hover:bg-sky-500/15'
            }`}
          >
            {floatingShaded ? (
              <PinOff className="w-[15px] h-[15px]" />
            ) : (
              <Pin className="w-[15px] h-[15px]" />
            )}
          </button>
          <button
            type="button"
            onClick={() => setFloatMenuOpen((o) => !o)}
            title="Panel Options"
            aria-label="Floating Panel Options"
            className={`w-7 h-7 rounded flex items-center justify-center transition-colors ${
              floatMenuOpen
                ? 'bg-[var(--vm-bg-elevated)] text-[var(--vm-text-primary)]'
                : 'text-[var(--vm-text-secondary)] hover:text-[var(--vm-text-primary)] hover:bg-[var(--vm-bg-elevated)]'
            }`}
          >
            <MoreHorizontal className="w-4 h-4" />
          </button>
          {floatMenuOpen && (
            <div className="absolute right-0 top-8 z-50 w-48 rounded-md bg-[var(--vm-bg-app)] border border-[var(--vm-border-subtle)] shadow-2xl py-1 text-[12px] text-[var(--vm-text-primary)] vm-menu-pop-right">
              <button
                type="button"
                onClick={() => {
                  setDockSide(dockSide === 'right' ? 'left' : 'right');
                  setFloatMenuOpen(false);
                }}
                className="w-full px-3 py-1.5 flex items-center gap-2 hover:bg-[var(--vm-bg-elevated)] text-left"
              >
                {dockSide === 'right' ? <PanelLeft className="w-3.5 h-3.5 text-[var(--vm-text-secondary)]" /> : <PanelRight className="w-3.5 h-3.5 text-[var(--vm-text-secondary)]" />}
                <span>{dockSide === 'right' ? 'Dock to Left Side' : 'Dock to Right Side'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setFloatMenuOpen(false);
                  toggleFloating();
                }}
                className="w-full px-3 py-1.5 flex items-center gap-2 hover:bg-[var(--vm-bg-elevated)] text-left"
              >
                <Minimize2 className="w-3.5 h-3.5 text-[var(--vm-text-secondary)]" />
                <span>Re-Dock Panel</span>
              </button>
              <div className="my-1 h-px bg-[var(--vm-border-subtle)]/60" />
              <button
                type="button"
                onClick={resetPanelLayout}
                className="w-full px-3 py-1.5 flex items-center gap-2 hover:bg-[var(--vm-bg-elevated)] text-left"
              >
                <RotateCcw className="w-3.5 h-3.5 text-[var(--vm-text-secondary)]" />
                <span>Reset Panel Layout</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setFloatMenuOpen(false);
                  toggleFloating();
                }}
                className="w-full px-3 py-1.5 flex items-center gap-2 hover:bg-rose-500/15 hover:text-rose-400 text-left"
              >
                <X className="w-3.5 h-3.5" />
                <span>Close Panel</span>
              </button>
            </div>
          )}
          <button
            type="button"
            onClick={toggleFloating}
            title="Close Floating Panel"
            aria-label="Close Floating Panel"
            className="w-7 h-7 rounded flex items-center justify-center text-[var(--vm-text-secondary)] hover:text-rose-400 hover:bg-rose-500/15 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
      <div
        className={`grid vm-spring-ribbon overflow-hidden rounded-b-lg ${
          floatingShaded ? 'grid-rows-[0fr] opacity-0 pointer-events-none' : 'grid-rows-[1fr] opacity-100'
        }`}
      >
        <div className="overflow-hidden">
          <div
            className={`max-h-[65vh] overflow-y-auto bg-[var(--vm-bg-panel)] vm-spring-ribbon-inner ${
              floatingShaded ? '-translate-y-2 opacity-0' : 'translate-y-0 opacity-100'
            }`}
          >
            <div key={activePid} className="vm-panel-content-enter">
              {renderPanelContent(activePid)}
            </div>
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
        flexBasis: '34px',
      }}
      className="min-h-0 flex flex-col border-b border-[var(--vm-border-subtle)]/50 overflow-hidden transition-[flex-grow] duration-[320ms] ease-[var(--vm-spring-soft)]"
    >
      <div className="h-[34px] px-2 bg-[var(--vm-bg-app)] border-b border-[var(--vm-border-subtle)]/50 flex items-center justify-between gap-1 shrink-0">
        <div className="flex items-center gap-1 overflow-x-auto min-w-0">
          {tabs.map((pid) => (
            <button
              key={pid}
              type="button"
              onClick={() => {
                setTab(pid);
                setExpanded(true);
                props.setActiveRightPanel(pid);
              }}
              className={`px-2.5 py-1 text-[11px] font-medium whitespace-nowrap rounded transition-colors ${
                expanded && activeTab === pid
                  ? 'bg-[var(--vm-bg-elevated)] text-[var(--vm-text-primary)] font-semibold border border-[var(--vm-border-subtle)]/50'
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
          className="w-6 h-6 rounded flex items-center justify-center text-[var(--vm-text-muted)] hover:text-[var(--vm-text-primary)] hover:bg-[var(--vm-bg-elevated)] shrink-0 transition-colors"
        >
          <ChevronDown
            className={`w-3.5 h-3.5 vm-spring-chevron ${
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

  // Outer Vertical Icon Rail (always fixed width & border so icons never shift during expand/collapse)
  const railStrip = (
    <div
      className={`relative z-20 w-[42px] shrink-0 h-full ${
        dockSide === 'right' ? 'border-l' : 'border-r'
      } border-[var(--vm-border-subtle)]/50 bg-[var(--vm-bg-app)] flex flex-col items-center py-1.5 gap-1 overflow-y-auto`}
    >
      {ALL_RAIL_PANELS.map((pid) => {
        const isCurrent = stackedMode && !isRailOnly
          ? (topExpanded && topTab === pid) ||
            (midExpanded && midTab === pid) ||
            (botExpanded && botTab === pid) ||
            (footerExpanded && footerTab === pid)
          : !floating && activePid === pid;
        return (
          <button
            key={pid}
            type="button"
            title={PANEL_META[pid].label}
            aria-label={PANEL_META[pid].label}
            aria-pressed={isCurrent}
            onClick={() => {
              if (floating) {
                props.setActiveRightPanel(pid);
                setFloatingShaded(false);
              } else if (!isRailOnly && !stackedMode && activePid === pid) {
                hidePanelNow();
              } else if (!pinned && collapsed) {
                clearHoverTimers();
                const resolved: PanelId = pid === 'paragraph' ? 'character' : pid;
                if (!props.openPanels.includes(resolved)) props.onTogglePanel(resolved);
                props.setActiveRightPanel(resolved);
                if (STACK_TOP_TABS.includes(resolved)) { setTopTab(resolved); setTopExpanded(true); }
                else if (STACK_MID_TABS.includes(resolved)) { setMidTab(resolved); setMidExpanded(true); }
                else if (STACK_BOT_TABS.includes(resolved)) { setBotTab(resolved); setBotExpanded(true); }
                else if (STACK_FOOTER_TABS.includes(resolved)) { setFooterTab(resolved); setFooterExpanded(true); }
                setHoverExpanded(true);
              } else {
                clearHoverTimers();
                setHoverExpanded(false);
                selectRailPanel(pid);
              }
            }}
            className={`w-8 h-8 rounded-md flex items-center justify-center transition-colors shrink-0 ${
              isCurrent
                ? 'bg-sky-500/20 text-sky-400'
                : 'text-[var(--vm-text-secondary)] hover:text-[var(--vm-text-primary)] hover:bg-[var(--vm-bg-elevated)]/70'
            }`}
          >
            {PANEL_META[pid].icon}
          </button>
        );
      })}
    </div>
  );

  // Slim vertical title tab shown in hide mode (matches reference image); hovering expands the panel
  const autoHideTab = (
    <div
      style={{ width: showHiddenTab ? 30 : 0 }}
      aria-hidden={!showHiddenTab}
      className={`relative z-15 shrink-0 h-full overflow-hidden transition-[width,opacity] duration-[240ms] ease-[var(--vm-spring-ease)] ${
        showHiddenTab ? 'opacity-100' : 'opacity-0 pointer-events-none'
      }`}
    >
      <button
        type="button"
        onMouseEnter={scheduleHoverExpand}
        onClick={() => {
          clearHoverTimers();
          if (collapsed) setHoverExpanded(true);
        }}
        title={`Hover or click to expand ${activeTabTitle}`}
        aria-label={`Expand ${activeTabTitle} Panel`}
        className={`w-[30px] h-full bg-[var(--vm-bg-app)] hover:bg-[var(--vm-bg-elevated)]/50 ${
          dockSide === 'right' ? 'border-l' : 'border-r'
        } border-[var(--vm-border-subtle)]/50 flex flex-col items-center justify-start pt-3.5 text-[var(--vm-text-secondary)] hover:text-[var(--vm-text-primary)] transition-colors cursor-pointer`}
      >
        <span
          style={{ writingMode: 'vertical-rl' }}
          className="text-[13px] font-medium tracking-wide whitespace-nowrap select-none leading-none"
        >
          {activeTabTitle}
        </span>
      </button>
    </div>
  );

  const drawerWidth = Math.max(228, width - 42);

  // Zero-layout-flow resize handle so toggling panel open/closed never shifts the icon strip
  const resizeHandle = (
    <div
      onMouseDown={isRailOnly ? undefined : startResize}
      title="Drag to Resize Dock Width"
      aria-hidden={isRailOnly}
      className={`absolute top-0 bottom-0 z-30 w-1.5 cursor-ew-resize hover:bg-sky-500/50 transition-colors ${
        dockSide === 'right' ? 'left-0' : 'right-0'
      } ${isRailOnly ? 'pointer-events-none opacity-0' : 'opacity-100'}`}
    />
  );

  const mainColumn = (
    <div
      aria-hidden={isRailOnly}
      style={{ width: isRailOnly ? 0 : drawerWidth }}
      className={`relative z-10 min-w-0 h-full shrink-0 overflow-hidden ${
        isResizing ? '' : 'vm-dock-panel'
      } ${isRailOnly ? 'opacity-0 pointer-events-none' : 'opacity-100'}`}
    >
      <div
        style={{ width: drawerWidth }}
        className={`absolute top-0 bottom-0 flex flex-col h-full bg-[var(--vm-bg-panel)] ${
          dockSide === 'right' ? 'right-0 border-l' : 'left-0 border-r'
        } border-[var(--vm-border-subtle)]/50 transition-transform duration-[300ms] ease-[var(--vm-spring-ease)] ${
          isRailOnly
            ? dockSide === 'right'
              ? 'translate-x-2'
              : '-translate-x-2'
            : 'translate-x-0'
        }`}
      >
        {/* Clean Reference-Style Panel Header: Tab Title left; Pin, ..., X right */}
        <div className="h-10 px-2.5 border-b border-[var(--vm-border-subtle)]/60 flex items-center justify-between gap-2 bg-[var(--vm-bg-app)] shrink-0">
          <div className="flex items-center min-w-0">
            <div
              key={activeTabTitle}
              className="px-3 py-1.5 rounded bg-[var(--vm-bg-elevated)]/85 border border-[var(--vm-border-subtle)]/45 text-[13px] font-semibold tracking-tight text-[var(--vm-text-primary)] truncate leading-none vm-panel-content-enter"
            >
              {activeTabTitle}
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0 relative" ref={moreMenuRef}>
            <button
              type="button"
              onClick={handleTogglePin}
              title={pinned && !hoverExpanded ? 'Pinned Open (Click to Auto-Hide)' : 'Auto-Hide Mode (Click to Pin Open)'}
              aria-label={pinned && !hoverExpanded ? 'Unpin Panel (Auto-Hide)' : 'Pin Panel Open'}
              aria-pressed={pinned && !hoverExpanded}
              className={`w-7 h-7 rounded flex items-center justify-center transition-colors ${
                pinned && !hoverExpanded
                  ? 'text-sky-400 hover:bg-sky-500/15'
                  : 'text-[var(--vm-text-secondary)] hover:text-[var(--vm-text-primary)] hover:bg-[var(--vm-bg-elevated)]'
              }`}
            >
              {pinned && !hoverExpanded ? <Pin className="w-[15px] h-[15px]" /> : <PinOff className="w-[15px] h-[15px]" />}
            </button>

            <button
              type="button"
              onClick={() => setMoreMenuOpen((o) => !o)}
              title="Panel Options"
              aria-label="Panel Options"
              aria-expanded={moreMenuOpen}
              className={`w-7 h-7 rounded flex items-center justify-center transition-colors ${
                moreMenuOpen
                  ? 'bg-[var(--vm-bg-elevated)] text-[var(--vm-text-primary)]'
                  : 'text-[var(--vm-text-secondary)] hover:text-[var(--vm-text-primary)] hover:bg-[var(--vm-bg-elevated)]'
              }`}
            >
              <MoreHorizontal className="w-4 h-4" />
            </button>

            {moreMenuOpen && (
              <div className="absolute right-0 top-9 z-50 w-52 rounded-md bg-[var(--vm-bg-app)] border border-[var(--vm-border-subtle)] shadow-2xl py-1 text-[12px] text-[var(--vm-text-primary)] vm-menu-pop-right">
                <button
                  type="button"
                  onClick={() => {
                    setDockSide(dockSide === 'right' ? 'left' : 'right');
                    setMoreMenuOpen(false);
                  }}
                  className="w-full px-3 py-1.5 flex items-center gap-2 hover:bg-[var(--vm-bg-elevated)] text-left"
                >
                  {dockSide === 'right' ? (
                    <PanelLeft className="w-3.5 h-3.5 text-[var(--vm-text-secondary)]" />
                  ) : (
                    <PanelRight className="w-3.5 h-3.5 text-[var(--vm-text-secondary)]" />
                  )}
                  <span>{dockSide === 'right' ? 'Dock to Left Side' : 'Dock to Right Side'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMoreMenuOpen(false);
                    toggleFloating();
                  }}
                  className="w-full px-3 py-1.5 flex items-center gap-2 hover:bg-[var(--vm-bg-elevated)] text-left"
                >
                  <PictureInPicture2 className="w-3.5 h-3.5 text-[var(--vm-text-secondary)]" />
                  <span>Float Panel</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    handleTogglePin();
                    setMoreMenuOpen(false);
                  }}
                  className="w-full px-3 py-1.5 flex items-center justify-between gap-2 hover:bg-[var(--vm-bg-elevated)] text-left"
                >
                  <span className="flex items-center gap-2">
                    <Pin className="w-3.5 h-3.5 text-[var(--vm-text-secondary)]" />
                    <span>Auto-Hide Panel</span>
                  </span>
                  {(!pinned || hoverExpanded) && <Check className="w-3.5 h-3.5 text-sky-400" />}
                </button>
                <button
                  type="button"
                  onClick={hidePanelNow}
                  className="w-full px-3 py-1.5 flex items-center gap-2 hover:bg-[var(--vm-bg-elevated)] text-left"
                >
                  <Minimize2 className="w-3.5 h-3.5 text-[var(--vm-text-secondary)]" />
                  <span>Hide to Strip</span>
                </button>

                <div className="my-1 h-px bg-[var(--vm-border-subtle)]/60" />

                <button
                  type="button"
                  onClick={() => {
                    setStackedMode((s) => !s);
                    setMoreMenuOpen(false);
                  }}
                  className="w-full px-3 py-1.5 flex items-center justify-between gap-2 hover:bg-[var(--vm-bg-elevated)] text-left"
                >
                  <span className="flex items-center gap-2">
                    {stackedMode ? (
                      <Rows3 className="w-3.5 h-3.5 text-sky-400" />
                    ) : (
                      <Square className="w-3.5 h-3.5 text-[var(--vm-text-secondary)]" />
                    )}
                    <span>Stacked Panel Mode</span>
                  </span>
                  {stackedMode && <Check className="w-3.5 h-3.5 text-sky-400" />}
                </button>
                {stackedMode && (
                  <button
                    type="button"
                    onClick={() => {
                      toggleAllSections();
                      setMoreMenuOpen(false);
                    }}
                    className="w-full px-3 py-1.5 flex items-center gap-2 hover:bg-[var(--vm-bg-elevated)] text-left"
                  >
                    {allPrimaryExpanded ? (
                      <ChevronsDownUp className="w-3.5 h-3.5 text-[var(--vm-text-secondary)]" />
                    ) : (
                      <ChevronsUpDown className="w-3.5 h-3.5 text-[var(--vm-text-secondary)]" />
                    )}
                    <span>{allPrimaryExpanded ? 'Collapse All Sections' : 'Expand All Sections'}</span>
                  </button>
                )}

                <div className="my-1 h-px bg-[var(--vm-border-subtle)]/60" />

                <button
                  type="button"
                  onClick={resetPanelLayout}
                  className="w-full px-3 py-1.5 flex items-center gap-2 hover:bg-[var(--vm-bg-elevated)] text-left"
                >
                  <RotateCcw className="w-3.5 h-3.5 text-[var(--vm-text-secondary)]" />
                  <span>Reset Panel Layout</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMoreMenuOpen(false);
                    if (!stackedMode) props.onTogglePanel(activePid);
                    hidePanelNow();
                  }}
                  className="w-full px-3 py-1.5 flex items-center gap-2 hover:bg-rose-500/15 hover:text-rose-400 text-left"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>Close Panel</span>
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={hidePanelNow}
              title="Hide Panel"
              aria-label="Hide Panel"
              className="w-7 h-7 rounded flex items-center justify-center text-[var(--vm-text-secondary)] hover:text-rose-400 hover:bg-rose-500/15 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {stackedMode ? (
          <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
            {renderStackSection(STACK_TOP_TABS, topTab, setTopTab, topExpanded, setTopExpanded, 0.9)}
            {renderStackSection(STACK_MID_TABS, midTab, setMidTab, midExpanded, setMidExpanded, 1.05)}
            {renderStackSection(STACK_BOT_TABS, botTab, setBotTab, botExpanded, setBotExpanded, 1.25)}

            {/* Collapsible 4th Bottom Drawer */}
            <section
              style={{
                flexGrow: footerExpanded ? 0.95 : 0,
                flexShrink: 0,
                flexBasis: '34px',
              }}
              className="min-h-0 flex flex-col bg-[var(--vm-bg-panel)] overflow-hidden transition-[flex-grow] duration-[320ms] ease-[var(--vm-spring-soft)]"
            >
              <div className="h-[34px] px-2 bg-[var(--vm-bg-app)] border-b border-[var(--vm-border-subtle)]/50 flex items-center justify-between gap-1 shrink-0">
                <div className="flex items-center gap-1 overflow-x-auto">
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
                      className={`px-2 py-1 text-[10px] font-medium whitespace-nowrap rounded transition-colors ${
                        footerExpanded && footerTab === pid
                          ? 'bg-[var(--vm-bg-elevated)] text-[var(--vm-text-primary)] font-semibold border border-[var(--vm-border-subtle)]/50'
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
                  className="w-6 h-6 rounded flex items-center justify-center text-[var(--vm-text-muted)] hover:text-[var(--vm-text-primary)] hover:bg-[var(--vm-bg-elevated)] shrink-0 transition-colors"
                >
                  <ChevronDown
                    className={`w-3.5 h-3.5 vm-spring-chevron ${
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
          <div className="flex-1 min-h-0 overflow-y-auto bg-[var(--vm-bg-panel)]">
            <div key={activePid} className="vm-panel-content-enter">
              {renderPanelContent(activePid)}
            </div>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <>
      {!isRailOnly && (
        <div
          onClick={hidePanelNow}
          aria-hidden="true"
          className="hidden max-[900px]:block fixed inset-0 z-30 bg-black/40 backdrop-blur-[1px] vm-dock-backdrop"
        />
      )}
      <aside
        onMouseEnter={clearHoverTimers}
        onMouseLeave={() => {
          if (!moreMenuOpen && !floating && !isResizing && (!pinned || hoverExpanded)) {
            scheduleHoverCollapse();
          }
        }}
        className={`relative shrink-0 h-full bg-[var(--vm-bg-app)] flex select-none overflow-visible ${
          !isRailOnly
            ? `max-[900px]:fixed max-[900px]:top-0 max-[900px]:bottom-0 max-[900px]:z-40 max-[900px]:shadow-2xl ${
                dockSide === 'right' ? 'max-[900px]:right-0' : 'max-[900px]:left-0'
              }`
            : ''
        }`}
      >
        {dockSide === 'right' ? (
          <>
            {resizeHandle}
            {mainColumn}
            {autoHideTab}
            {railStrip}
          </>
        ) : (
          <>
            {railStrip}
            {autoHideTab}
            {mainColumn}
            {resizeHandle}
          </>
        )}
      </aside>
      {floatingWindow}
    </>
  );
};
