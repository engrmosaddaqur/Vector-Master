import React, { useEffect, useMemo, useRef, useState } from 'react';
import { getToolModifierHint, SHAPE_DIALOG_LABELS } from '../tools/universalToolSystem';
import {
  AlignCenter,
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignLeft,
  AlignRight,
  AlignStartHorizontal,
  AlignStartVertical,
  Ban,
  Bell,
  Bold,
  BringToFront,
  Check,
  ChevronRight,
  ChevronUp,
  Clipboard,
  Combine,
  Copy,
  CopyPlus,
  FlipHorizontal2,
  FlipVertical2,
  Group,
  HelpCircle,
  History,
  Home,
  Italic,
  LayoutTemplate,
  Link,
  Lock,
  Minus,
  Moon,
  QrCode,
  Redo2,
  RotateCcw,
  RotateCw,
  Save,
  Scissors,
  Search,
  SendToBack,
  Sparkles,
  Square,
  SquaresExclude,
  SquaresIntersect,
  SquaresSubtract,
  Sun,
  Trash2,
  Undo2,
  Underline,
  Ungroup,
  Unlink,
  Unlock,
  Users,
  Wand2,
  X,
} from 'lucide-react';
import { getLineMetrics } from '../engine/shapeBuilderEngine';
import { ToolOptions } from '../app/useVectorEditor';
import { normalizeHex } from '../engine/colorEngine';
import { DEFAULT_PERSPECTIVE_SETTINGS, PERSPECTIVE_PRESETS } from '../engine/perspectiveEngine';
import { QrErrorCorrectionLevel, QrModuleStyle } from '../engine/qrEngine';
import { VectorGridPattern } from '../engine/vectorGridEngine';
import {
  EDITING_MODES,
  MENU_REGISTRY,
  MenuEvaluationContext,
  MenuItemSchema,
  evaluateMenuItem,
  flattenMenuRegistry,
  resolveDynamicChildren,
} from '../engine/menuRegistry';
import {
  ArrowHeadType,
  BlendModeType,
  CustomWorkspacePreset,
  EditingMode,
  GraphChartType,
  LiquifyMode,
  PanelId,
  PerspectiveMode,
  PerspectivePlane,
  PolarPreset,
  ProjectSummary,
  SymbolStampPreset,
  ToolId,
  VectorDocument,
  VectorObject,
  ViewSettings,
  WorkspaceMode,
} from '../engine/types';
import {
  AVAILABLE_FONTS,
  CORNER_RADIUS_PRESETS,
  GRADIENT_PRESETS,
  OBJECT_STYLE_PRESETS,
  SHAPE_LIBRARY,
  SMOOTH_TENSION_PRESETS,
} from '../presets/presetsData';
import { ALL_TOOLS, getToolById } from '../tools/toolDefinitions';
import { FreeDistortPresetId } from '../engine/dynamicWidgetsEngine';
import {
  TOOL_ID_TO_GRAPH_TYPE,
  TOOL_ID_TO_LIQUIFY_MODE,
  isGraphTool,
  isLiquifyVariantTool,
  isSymbolismTool,
} from '../engine/illustratorToolsEngine';

const FLATTENED_MENU_COMMANDS = flattenMenuRegistry(MENU_REGISTRY);

interface TitleMenuBarProps {
  doc: VectorDocument;
  selectedObjects: VectorObject[];
  activeTool: ToolId;
  onSelectTool: (tool: ToolId) => void;
  toolOptions: ToolOptions;
  setToolOptions: React.Dispatch<React.SetStateAction<ToolOptions>>;
  workspaceMode: WorkspaceMode;
  setWorkspaceMode: (mode: WorkspaceMode) => void;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  view: ViewSettings;
  setView: React.Dispatch<React.SetStateAction<ViewSettings>>;
  openPanels: PanelId[];
  onTogglePanel: (p: PanelId) => void;
  onFocusPanel?: (p: PanelId) => void;
  onResetWorkspace: () => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onAction: (actionId: string) => void;
  onOpenTemplates: () => void;
  onOpenTemplateStudio?: () => void;
  onOpenAi: () => void;
  isHomeView: boolean;
  onToggleHomeView: () => void;
  onApplyPresetWorkspace?: (preset: 'essentials' | 'illustration' | 'typography' | 'printing') => void;
  onRoundSelectionCorners?: (radius: number) => void;
  onSmoothSelection?: (tension: number) => void;
  onApplyRepeatGrid?: (rows: number, cols: number, gap: number, radialCount?: number, brickStagger?: boolean) => void;
  ribbonCollapsed?: boolean;
  onToggleRibbon?: () => void;
  panelsCollapsed?: boolean;
  toolsCollapsed?: boolean;
  panelDockSide?: 'left' | 'right';
  panelFloating?: boolean;
  customWorkspaces?: CustomWorkspacePreset[];
  onSaveCustomWorkspace?: () => void;
  onApplyCustomWorkspace?: (id: string) => void;
  onDeleteCustomWorkspace?: (id: string) => void;
  onOpenQrModal?: () => void;
  onInsertQuickQr?: () => void;
  onInsertVectorGrid?: () => void;
  liveSyncEnabled?: boolean;
  onToggleLiveSync?: () => void;
  selectedAnchorsCount?: number;
  onAlignKeyObject?: (mode: 'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom', toArtboard: boolean, keyObjectId?: string | null) => void;
  onDistributeSpacing?: (mode: 'horizontal' | 'vertical', spacingPx?: number | null, keyObjectId?: string | null) => void;
  activeEditingMode?: EditingMode;
  onChangeEditingMode?: (mode: EditingMode) => void;
  hasLastSelection?: boolean;
  openTabsCount?: number;
  recentProjects?: ProjectSummary[];
  isDirty?: boolean;
  notifications?: Array<{ id: string; text: string; time: string }>;
  onClearNotifications?: () => void;
  onUpdateSelectedObjects?: (
    patch: Partial<VectorObject> | ((obj: VectorObject) => Partial<VectorObject>),
    label?: string
  ) => void;
  onApplyFreeDistortPreset?: (preset: FreeDistortPresetId) => void;
  onResetFreeDistort?: () => void;
  onUpdateGraphData?: (groupId: string, chartType: GraphChartType, valuesCsv: string) => void;
  onOpenVersionHistory?: () => void;
  onOpenLiveRoom?: () => void;
  collabPeerCount?: number;
}

export const TitleMenuBar: React.FC<TitleMenuBarProps> = ({
  doc,
  selectedObjects,
  activeTool,
  onSelectTool,
  toolOptions,
  setToolOptions,
  workspaceMode,
  setWorkspaceMode,
  theme,
  onToggleTheme,
  view,
  setView,
  openPanels,
  onTogglePanel,
  onFocusPanel,
  onResetWorkspace,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onAction,
  onOpenTemplates,
  onOpenTemplateStudio,
  onOpenAi,
  isHomeView,
  onToggleHomeView,
  onApplyPresetWorkspace,
  onRoundSelectionCorners,
  onSmoothSelection,
  onApplyRepeatGrid,
  ribbonCollapsed = false,
  onToggleRibbon,
  panelsCollapsed = false,
  toolsCollapsed = false,
  panelDockSide = 'right',
  panelFloating = false,
  customWorkspaces = [],
  onSaveCustomWorkspace,
  onApplyCustomWorkspace,
  onOpenQrModal,
  onInsertQuickQr,
  onInsertVectorGrid,
  liveSyncEnabled = true,
  onToggleLiveSync,
  selectedAnchorsCount = 0,
  onAlignKeyObject,
  onDistributeSpacing,
  activeEditingMode = 'vector',
  onChangeEditingMode,
  hasLastSelection = false,
  openTabsCount = 1,
  recentProjects = [],
  isDirty = false,
  notifications = [],
  onClearNotifications,
  onUpdateSelectedObjects,
  onApplyFreeDistortPreset,
  onResetFreeDistort,
  onUpdateGraphData,
  onOpenVersionHistory,
  onOpenLiveRoom,
  collabPeerCount = 0,
}) => {
  const [openMenu, setOpenMenu] = useState<{ name: string; top: number; left: number } | null>(null);
  const [openSubmenu, setOpenSubmenu] = useState<{ id: string; top: number; left: number; items: MenuItemSchema[] } | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const notifRef = useRef<HTMLDivElement>(null);
  const [aspectLocked, setAspectLocked] = useState(false);
  const [alignMenuOpen, setAlignMenuOpen] = useState(false);
  const [quickAlignTarget, setQuickAlignTarget] = useState<'selection' | 'artboard' | 'keyObject'>('selection');
  const [quickKeyId, setQuickKeyId] = useState('');
  const [quickSpacingPx, setQuickSpacingPx] = useState(16);

  useEffect(() => {
    if (!notifOpen) return;
    const onDown = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    };
    window.addEventListener('mousedown', onDown);
    return () => window.removeEventListener('mousedown', onDown);
  }, [notifOpen]);
  const menuContainerRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (menuContainerRef.current && !menuContainerRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
        setOpenSubmenu(null);
      }
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setSearchOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpenMenu(null);
        setOpenSubmenu(null);
        setSearchOpen(false);
      }
    };
    const handleResize = () => {
      setOpenMenu(null);
      setOpenSubmenu(null);
    };
    window.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleKey);
    window.addEventListener('resize', handleResize);
    return () => {
      window.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleKey);
      window.removeEventListener('resize', handleResize);
    };
  }, []);

  const hasSelection = selectedObjects.length > 0;
  const firstSel = selectedObjects[0];
  const multiSelection = selectedObjects.length >= 2;
  const activeToolDef = getToolById(activeTool);

  const evalCtx: MenuEvaluationContext = useMemo(
    () => ({
      activeMode: activeEditingMode,
      doc,
      selectedObjects,
      canUndo,
      canRedo,
      hasLastSelection,
      openPanels,
      view,
      toolsCollapsed,
      panelsCollapsed,
      ribbonCollapsed,
      panelDockSide,
      panelFloating,
      openTabsCount,
      recentProjects,
      customWorkspaces: customWorkspaces.map((cw) => ({ id: cw.id, name: cw.name })),
    }),
    [
      activeEditingMode,
      doc,
      selectedObjects,
      canUndo,
      canRedo,
      hasLastSelection,
      openPanels,
      view,
      toolsCollapsed,
      panelsCollapsed,
      ribbonCollapsed,
      panelDockSide,
      panelFloating,
      openTabsCount,
      recentProjects,
      customWorkspaces,
    ]
  );

  // Unified dispatcher linking schema actionIds -> editor callbacks (single source of truth)
  const runMenuActionId = (actionId: string) => {
    setOpenMenu(null);
    setOpenSubmenu(null);
    if (actionId === 'edit:undo') return onUndo();
    if (actionId === 'edit:redo') return onRedo();
    if (actionId === 'file:home') return onToggleHomeView();
    if (actionId === 'workspace:save') return onSaveCustomWorkspace?.();
    if (actionId.startsWith('window:cw:')) return onApplyCustomWorkspace?.(actionId.slice(10));
    if (actionId.startsWith('panel:toggle:')) return onTogglePanel(actionId.slice(13) as PanelId);
    if (actionId.startsWith('panel:focus:')) return (onFocusPanel ?? onTogglePanel)(actionId.slice(12) as PanelId);
    if (actionId === 'view:toggle-gpu') {
      setView((v) => ({ ...v, gpuPreview: !(v.gpuPreview ?? true), viewMode: 'preview' }));
      return;
    }
    if (actionId === 'view:outline') {
      setView((v) => ({ ...v, viewMode: v.viewMode === 'outline' ? 'preview' : 'outline' }));
      return;
    }
    if (actionId === 'view:pixel-preview') {
      setView((v) => ({ ...v, viewMode: v.viewMode === 'pixel' ? 'preview' : 'pixel' }));
      return;
    }
    if (actionId === 'view:overprint') {
      setView((v) => ({ ...v, viewMode: v.viewMode === 'overprint' ? 'preview' : 'overprint' }));
      return;
    }
    if (actionId === 'view:rulers') {
      setView((v) => ({ ...v, showRulers: !v.showRulers }));
      return;
    }
    if (actionId === 'view:guides') {
      setView((v) => ({ ...v, showGuides: !v.showGuides }));
      return;
    }
    if (actionId === 'view:lock-guides') {
      setView((v) => ({ ...v, lockGuides: !v.lockGuides }));
      return;
    }
    if (actionId === 'view:smart-guides') {
      setView((v) => ({ ...v, showSmartGuides: !v.showSmartGuides }));
      return;
    }
    if (actionId === 'view:grid') {
      setView((v) => ({ ...v, showGrid: !v.showGrid }));
      return;
    }
    if (actionId === 'view:snap-grid') {
      setView((v) => ({ ...v, snapToGrid: !v.snapToGrid }));
      return;
    }
    if (actionId === 'view:snap-pixel') {
      setView((v) => ({ ...v, snapToPixel: !v.snapToPixel }));
      return;
    }
    if (actionId === 'view:osnap') {
      setView((v) => ({ ...v, snapToPoint: !v.snapToPoint, snapToObject: !v.snapToPoint }));
      return;
    }
    if (actionId === 'view:snap-guides') {
      setView((v) => ({ ...v, snapToGuides: !(v.snapToGuides ?? true) }));
      return;
    }
    if (actionId === 'view:snap-endpoints') {
      setView((v) => ({ ...v, snapEndpoints: !(v.snapEndpoints ?? true) }));
      return;
    }
    if (actionId === 'view:snap-midpoints') {
      setView((v) => ({ ...v, snapMidpoints: !(v.snapMidpoints ?? true) }));
      return;
    }
    if (actionId === 'view:snap-centers') {
      setView((v) => ({ ...v, snapCenters: !(v.snapCenters ?? true) }));
      return;
    }
    if (actionId === 'view:snap-intersections') {
      setView((v) => ({ ...v, snapIntersections: !(v.snapIntersections ?? true) }));
      return;
    }
    if (actionId === 'view:snap-perpendicular') {
      setView((v) => ({ ...v, snapPerpendicular: !(v.snapPerpendicular ?? true) }));
      return;
    }
    if (actionId === 'view:snap-vertices') {
      setView((v) => ({ ...v, snapVertices: !(v.snapVertices ?? true) }));
      return;
    }
    if (actionId === 'view:snap-nearest') {
      setView((v) => ({ ...v, snapNearest: !v.snapNearest }));
      return;
    }
    if (actionId === 'view:polar') {
      setView((v) => ({ ...v, polarEnabled: !(v.polarEnabled ?? true) }));
      return;
    }
    if (actionId === 'view:polar-default') {
      setView((v) => ({ ...v, polarEnabled: true, polarPreset: '30-45-60-75-90' as PolarPreset }));
      return;
    }
    if (actionId === 'view:polar-15' || actionId === 'view:polar-30' || actionId === 'view:polar-45' || actionId === 'view:polar-90') {
      const preset = actionId.replace('view:polar-', '') as PolarPreset;
      setView((v) => ({ ...v, polarEnabled: true, polarPreset: preset }));
      return;
    }
    if (actionId === 'view:persp-off' || actionId === 'view:persp-1' || actionId === 'view:persp-2' || actionId === 'view:persp-3') {
      const mode: PerspectiveMode =
        actionId === 'view:persp-off'
          ? 'off'
          : actionId === 'view:persp-1'
            ? '1-point'
            : actionId === 'view:persp-2'
              ? '2-point'
              : '3-point';
      setView((v) => ({ ...v, perspective: { ...(v.perspective ?? DEFAULT_PERSPECTIVE_SETTINGS), mode } }));
      return;
    }
    if (actionId === 'view:persp-snap') {
      setView((v) => ({
        ...v,
        perspective: { ...(v.perspective ?? DEFAULT_PERSPECTIVE_SETTINGS), snapToPlane: !(v.perspective?.snapToPlane ?? true) },
      }));
      return;
    }
    if (actionId === 'view:edges') {
      setView((v) => ({ ...v, showEdges: !v.showEdges }));
      return;
    }
    if (actionId === 'view:presentation') {
      setView((v) => ({ ...v, presentationMode: !v.presentationMode }));
      return;
    }
    if (actionId === 'window:ws:essentials') {
      onApplyPresetWorkspace?.('essentials');
      return;
    }
    if (actionId === 'window:ws:illustration') {
      onApplyPresetWorkspace?.('illustration');
      return;
    }
    if (actionId === 'window:ws:typography') {
      onApplyPresetWorkspace?.('typography');
      return;
    }
    if (actionId === 'window:ws:web-ui') {
      onApplyPresetWorkspace?.('essentials');
      onAction('window:ws:web-ui');
      return;
    }
    if (actionId === 'window:ws:tracing') {
      onApplyPresetWorkspace?.('illustration');
      onAction('window:ws:tracing');
      return;
    }
    if (actionId === 'window:ws:reset') {
      onAction('dock:reset');
      onResetWorkspace();
      return;
    }
    onAction(actionId);
  };

  // Searchable command & tool palette powered by single-source-of-truth MENU_REGISTRY
  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    const results: Array<{ id: string; group: string; label: string; badge?: string; run: () => void }> = [];
    for (const tool of ALL_TOOLS) {
      if (tool.name.toLowerCase().includes(q) || tool.description.toLowerCase().includes(q)) {
        results.push({
          id: `tool_${tool.id}`,
          group: 'Tool',
          label: tool.name,
          badge: tool.shortcut,
          run: () => onSelectTool(tool.id),
        });
      }
    }
    for (const cmd of FLATTENED_MENU_COMMANDS) {
      if (cmd.label.toLowerCase().includes(q) || cmd.pathLabel.toLowerCase().includes(q)) {
        const state = evaluateMenuItem(cmd.schema, evalCtx);
        if (!state.disabled) {
          results.push({
            id: `menu_${cmd.menu}_${cmd.id}`,
            group: cmd.menu,
            label: cmd.pathLabel,
            badge: cmd.shortcut,
            run: () => runMenuActionId(cmd.id),
          });
        }
      }
    }
    return results.slice(0, 14);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchQuery, evalCtx]);

  const currentFillHex = normalizeHex(firstSel?.fill.color || toolOptions.defaultFill);
  const currentStrokeHex = normalizeHex(firstSel?.stroke.color || toolOptions.defaultStroke);
  const strokeIsNone = firstSel ? firstSel.stroke.type === 'none' : Boolean(toolOptions.defaultStrokeNone);
  const currentStrokeWidth = firstSel ? firstSel.stroke.width : toolOptions.strokeWidth;
  const currentOpacity = firstSel
    ? Math.round(firstSel.opacity * 100)
    : Math.round((toolOptions.defaultOpacity ?? 1) * 100);
  const currentDash = firstSel ? (firstSel.stroke.dashArray ?? []) : (toolOptions.defaultDashArray ?? []);
  const currentCap = firstSel ? (firstSel.stroke.lineCap ?? 'round') : (toolOptions.defaultLineCap ?? 'round');
  const dashKind =
    currentDash.length === 0
      ? 'uniform'
      : currentDash.length >= 4
        ? 'centerline'
        : currentDash[0] <= 3
          ? 'dotted'
          : 'dashed';

  const activeModeMeta = EDITING_MODES.find((m) => m.id === activeEditingMode) ?? EDITING_MODES[0];

  const renderMenuItemButton = (item: MenuItemSchema, isSubmenuRow = false) => {
    const state = evaluateMenuItem(item, evalCtx);
    const hasChildren = Boolean(item.dynamicKind || (item.children && item.children.length > 0));
    const displayLabel =
      item.id === 'file:toggle-color-mode'
        ? `Color Mode: ${doc.colorMode} (Switch)`
        : item.id === 'obj:toggle-lock'
          ? firstSel?.locked
            ? 'Unlock Selection'
            : 'Lock Selection'
          : item.label;

    return (
      <React.Fragment key={`${item.id}_${item.label}`}>
        <button
          type="button"
          disabled={!hasChildren && state.disabled}
          title={state.disabled ? state.reason : undefined}
          onMouseEnter={(e) => {
            if (isSubmenuRow) return;
            if (hasChildren) {
              const resolved = resolveDynamicChildren(item, evalCtx);
              const rect = e.currentTarget.getBoundingClientRect();
              const subW = 248;
              const left =
                rect.right + subW > window.innerWidth - 8
                  ? Math.max(8, rect.left - subW + 2)
                  : rect.right - 2;
              const estH = Math.min(resolved.length * 30 + 16, window.innerHeight * 0.7);
              const top = Math.max(8, Math.min(rect.top - 4, window.innerHeight - estH - 8));
              setOpenSubmenu({ id: item.id, top, left, items: resolved });
            } else {
              setOpenSubmenu(null);
            }
          }}
          onClick={(e) => {
            if (hasChildren) {
              const resolved = resolveDynamicChildren(item, evalCtx);
              const rect = e.currentTarget.getBoundingClientRect();
              const subW = 248;
              const left =
                rect.right + subW > window.innerWidth - 8
                  ? Math.max(8, rect.left - subW + 2)
                  : rect.right - 2;
              const estH = Math.min(resolved.length * 30 + 16, window.innerHeight * 0.7);
              const top = Math.max(8, Math.min(rect.top - 4, window.innerHeight - estH - 8));
              setOpenSubmenu((prev) => (prev?.id === item.id ? null : { id: item.id, top, left, items: resolved }));
              return;
            }
            runMenuActionId(item.id);
          }}
          className={`w-full px-2.5 py-2 md:py-1 text-left text-xs flex items-center justify-between transition-colors disabled:opacity-35 ${
            openSubmenu?.id === item.id && !isSubmenuRow
              ? 'bg-sky-500/20 text-sky-300'
              : state.highlighted && !state.disabled
                ? 'text-[var(--vm-text-primary)] bg-sky-500/[0.06] hover:bg-sky-500/20'
                : 'text-[var(--vm-text-primary)] hover:bg-sky-500/15'
          }`}
        >
          <span className="flex items-center gap-2 truncate">
            <span className="w-3.5 flex items-center justify-center shrink-0">
              {state.checked ? (
                <Check className="w-3 h-3 text-sky-400" />
              ) : state.highlighted && !state.disabled ? (
                <span className="w-1.5 h-1.5 rounded-full bg-sky-400/90" />
              ) : null}
            </span>
            <span className="truncate">{displayLabel}</span>
          </span>
          {hasChildren ? (
            <ChevronRight className="w-3 h-3 text-[var(--vm-text-muted)] ml-3 shrink-0" />
          ) : item.shortcut ? (
            <span className="text-[10px] font-mono-tabular text-[var(--vm-text-muted)] ml-3 shrink-0">
              {item.shortcut}
            </span>
          ) : null}
        </button>
        {item.divider && <div className="my-1 border-t border-[var(--vm-border-subtle)]" />}
      </React.Fragment>
    );
  };

  return (
    <div className="shrink-0 z-40 select-none">
      {/* Row 1: App Emblem + Schema-Driven 9 Top Menus + Editing Mode + Quick Search + Window Controls */}
      <div
        ref={menuContainerRef}
        className="min-h-[40px] md:min-h-0 md:h-7 px-2 bg-[var(--vm-bg-app)] border-b border-[var(--vm-border)] flex items-center justify-between gap-2"
      >
        <div className="flex items-center gap-1 min-w-0">
          {/* Vector Master Brand Emblem */}
          <button
            type="button"
            onClick={onToggleHomeView}
            title="VECTOR MASTER — Toggle Home / Workspace"
            className="w-6 h-6 md:w-5 md:h-5 rounded-md overflow-hidden flex items-center justify-center shrink-0 mr-1 hover:brightness-110 transition-all"
          >
            <img
              src="./icons/icon-192.png"
              alt="VECTOR MASTER"
              className="w-full h-full object-contain"
              draggable={false}
            />
          </button>

          {/* 9 Schema-Driven Adobe Illustrator Menus (horizontally scrollable on Android/tablet) */}
          <div className="flex items-center gap-0.5 overflow-x-auto no-scrollbar">
            {MENU_REGISTRY.map((menuDef) => {
              const isMenuOpen = openMenu?.name === menuDef.id;
              const isMenuHighlighted = Boolean(menuDef.highlightModes?.includes(activeEditingMode));
              const openFromBtn = (btn: HTMLElement) => {
                const r = btn.getBoundingClientRect();
                setOpenSubmenu(null);
                setOpenMenu({
                  name: menuDef.id,
                  top: r.bottom + 2,
                  left: Math.max(8, Math.min(r.left, window.innerWidth - 268)),
                });
              };
              return (
                <div key={menuDef.id} className="relative">
                  <button
                    type="button"
                    onClick={(e) => {
                      if (isMenuOpen) {
                        setOpenMenu(null);
                        setOpenSubmenu(null);
                      } else {
                        openFromBtn(e.currentTarget);
                      }
                    }}
                    onMouseEnter={(e) => {
                      if (openMenu && !isMenuOpen) openFromBtn(e.currentTarget);
                    }}
                    className={`px-2.5 md:px-2 py-2 md:py-0.5 rounded text-xs font-medium transition-colors whitespace-nowrap flex items-center gap-1 ${
                      isMenuOpen
                        ? 'bg-sky-500/20 text-sky-400'
                        : isMenuHighlighted
                          ? 'text-sky-300 hover:bg-sky-500/15'
                          : 'text-[var(--vm-text-secondary)] hover:text-[var(--vm-text-primary)] hover:bg-[var(--vm-bg-elevated)]'
                    }`}
                  >
                    {menuDef.label}
                    {isMenuHighlighted && !isMenuOpen && (
                      <span className="w-1 h-1 rounded-full bg-sky-400 shrink-0" />
                    )}
                  </button>
                  {isMenuOpen && openMenu && (
                    <div
                      className="fixed z-50 w-64 py-1 rounded-lg bg-[var(--vm-bg-panel)] border border-[var(--vm-border)] shadow-2xl max-h-[76vh] overflow-y-auto vm-menu-pop"
                      style={{ top: openMenu.top, left: openMenu.left }}
                    >
                      {menuDef.items.map((item) => renderMenuItemButton(item, false))}
                    </div>
                  )}
                </div>
              );
            })}
            {openMenu && openSubmenu && (
              <div
                className="fixed z-[60] w-60 py-1 rounded-lg bg-[var(--vm-bg-panel)] border border-[var(--vm-border)] shadow-2xl max-h-[72vh] overflow-y-auto vm-menu-pop"
                style={{ top: openSubmenu.top, left: openSubmenu.left }}
              >
                {openSubmenu.items.map((sub) => renderMenuItemButton(sub, true))}
              </div>
            )}
          </div>

          {/* Dynamic Editing Mode Switcher (Vector / Type / Trace / Layout / Export) */}
          {onChangeEditingMode && (
            <select
              aria-label="Editing Mode"
              value={activeEditingMode}
              onChange={(e) => onChangeEditingMode(e.target.value as EditingMode)}
              title={`Editing Mode: ${activeModeMeta.description}`}
              className={`hidden sm:block ml-1 px-1.5 py-0.5 rounded text-[10px] font-semibold border focus:outline-none cursor-pointer ${activeModeMeta.accentClass}`}
            >
              {EDITING_MODES.map((m) => (
                <option key={m.id} value={m.id} className="bg-[var(--vm-bg-panel)] text-[var(--vm-text-primary)]">
                  Mode: {m.shortLabel}
                </option>
              ))}
            </select>
          )}
        </div>

        {/* Right Controls: Undo/Redo, Save, Workspace Mode/Preset, Command Search, Theme, Window Controls */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onUndo}
            disabled={!canUndo}
            title="Undo (Ctrl+Z)"
            className="p-1 rounded text-[var(--vm-text-secondary)] hover:text-[var(--vm-text-primary)] hover:bg-[var(--vm-bg-elevated)] disabled:opacity-30"
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onRedo}
            disabled={!canRedo}
            title="Redo (Ctrl+Shift+Z)"
            className="p-1 rounded text-[var(--vm-text-secondary)] hover:text-[var(--vm-text-primary)] hover:bg-[var(--vm-bg-elevated)] disabled:opacity-30"
          >
            <Redo2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onAction('file:save')}
            title={isDirty ? 'Unsaved changes — Click to Save (Ctrl+S)' : 'All changes saved — Click to Save (Ctrl+S)'}
            className="px-2 py-0.5 rounded text-[11px] font-medium bg-[var(--vm-bg-elevated)] hover:bg-sky-500/20 border border-[var(--vm-border)] flex items-center gap-1 whitespace-nowrap"
          >
            <Save className={`w-3 h-3 ${isDirty ? 'text-amber-400' : 'text-sky-400'}`} />
            <span className="hidden sm:inline">{isDirty ? 'Save*' : 'Saved'}</span>
          </button>
          {onToggleLiveSync && (
            <button
              type="button"
              onClick={onToggleLiveSync}
              title={liveSyncEnabled ? 'Live Cross-Tab Sync Enabled (Click to Pause)' : 'Live Cross-Tab Sync Paused (Click to Enable)'}
              className={`hidden xl:flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono-tabular border whitespace-nowrap transition-colors ${
                liveSyncEnabled
                  ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                  : 'bg-[var(--vm-bg-elevated)] border-[var(--vm-border)] text-[var(--vm-text-muted)]'
              }`}
            >
              <span>{liveSyncEnabled ? 'SYNC ON' : 'SYNC OFF'}</span>
            </button>
          )}

          {/* Workspace Selector */}
          <select
            value={workspaceMode}
            onChange={(e) => {
              const v = e.target.value;
              if (v === '__save_workspace__') {
                onSaveCustomWorkspace?.();
                return;
              }
              if (v.startsWith('cw:')) {
                onApplyCustomWorkspace?.(v.slice(3));
                return;
              }
              if (v === 'beginner' || v === 'standard' || v === 'professional') {
                setWorkspaceMode(v);
              } else if (v === 'essentials' || v === 'illustration' || v === 'typography' || v === 'printing') {
                onApplyPresetWorkspace?.(v);
              }
            }}
            title="Workspace Mode & Layout"
            className="hidden md:block px-2 py-0.5 rounded bg-[var(--vm-bg-panel)] border border-[var(--vm-border)] text-[11px] text-[var(--vm-text-secondary)] focus:outline-none"
          >
            <option value="standard">Classic Workspace</option>
            <option value="professional">Advanced Designer</option>
            <option value="beginner">Minimal Guided</option>
            {onApplyPresetWorkspace && (
              <>
                <option value="essentials">Essentials</option>
                <option value="illustration">Illustration Workspace</option>
                <option value="typography">Typography Workspace</option>
                <option value="printing">Printing &amp; Proofing</option>
              </>
            )}
            {customWorkspaces.length > 0 && (
              <optgroup label="Custom Workspaces">
                {customWorkspaces.map((cw) => (
                  <option key={cw.id} value={`cw:${cw.id}`}>
                    {cw.name}
                  </option>
                ))}
              </optgroup>
            )}
            {onSaveCustomWorkspace && (
              <option value="__save_workspace__">+ Save Current Workspace...</option>
            )}
          </select>

          {/* Interactive Command / Tool Search */}
          <div ref={searchRef} className="relative hidden lg:block">
            <Search className="w-3 h-3 absolute left-2 top-1/2 -translate-y-1/2 text-[var(--vm-text-muted)]" />
            <input
              type="text"
              value={searchQuery}
              onFocus={() => setSearchOpen(true)}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setSearchOpen(true);
              }}
              placeholder="Search tools & commands..."
              className="w-44 pl-6 pr-2 py-0.5 rounded bg-[var(--vm-bg-panel)] border border-[var(--vm-border)] text-[11px] focus:outline-none focus:border-sky-500"
            />
            {searchOpen && searchResults.length > 0 && (
              <div className="fixed z-50 mt-1 w-72 right-16 py-1 rounded-lg bg-[var(--vm-bg-panel)] border border-[var(--vm-border)] shadow-2xl max-h-80 overflow-y-auto">
                {searchResults.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => {
                      r.run();
                      setSearchQuery('');
                      setSearchOpen(false);
                    }}
                    className="w-full px-3 py-1.5 text-left text-xs flex items-center justify-between hover:bg-sky-500/15"
                  >
                    <span className="truncate">
                      <span className="text-[10px] text-sky-400 mr-1.5">[{r.group}]</span>
                      <span>{r.label}</span>
                    </span>
                    {r.badge && <span className="text-[10px] font-mono-tabular text-[var(--vm-text-muted)]">{r.badge}</span>}
                  </button>
                ))}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onOpenTemplates}
            title="New / Templates"
            className="px-2 py-0.5 rounded text-[11px] font-medium bg-sky-600 hover:bg-sky-500 text-white flex items-center gap-1 whitespace-nowrap shrink-0"
          >
            <LayoutTemplate className="w-3 h-3" />
            <span className="hidden xl:inline">Templates</span>
          </button>

          {onOpenTemplateStudio && (
            <button
              type="button"
              onClick={onOpenTemplateStudio}
              title="Template Studio — Fill & Replace, Brand Kit, Mail Merge, Print Sheet & Backup"
              className="px-2 py-0.5 rounded text-[11px] font-medium border border-[var(--vm-border)] bg-[var(--vm-bg-elevated)] hover:border-sky-500/70 text-[var(--vm-text-primary)] flex items-center gap-1 whitespace-nowrap shrink-0"
            >
              <Wand2 className="w-3 h-3 text-sky-400" />
              <span className="hidden 2xl:inline">Fill &amp; Merge</span>
            </button>
          )}

          {onOpenVersionHistory && (
            <button
              type="button"
              onClick={onOpenVersionHistory}
              title="Local Version History Snapshots"
              aria-label="Version History"
              className="p-1 rounded text-[var(--vm-text-secondary)] hover:text-sky-300 hover:bg-[var(--vm-bg-elevated)]"
            >
              <History className="w-3.5 h-3.5" />
            </button>
          )}

          {onOpenLiveRoom && (
            <button
              type="button"
              onClick={onOpenLiveRoom}
              title="Live Collaboration Room"
              aria-label="Live Collaboration Room"
              className={`px-1.5 py-0.5 rounded flex items-center gap-1 text-[10px] font-medium ${
                collabPeerCount > 0
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                  : 'text-[var(--vm-text-secondary)] hover:text-emerald-300 hover:bg-[var(--vm-bg-elevated)]'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              {collabPeerCount > 0 && <span className="font-mono-tabular">{collabPeerCount}</span>}
            </button>
          )}

          <button
            type="button"
            onClick={onOpenAi}
            title="AI Design Assistant"
            className="p-1 rounded text-sky-400 hover:bg-sky-500/15"
          >
            <Sparkles className="w-3.5 h-3.5" />
          </button>

          <div ref={notifRef} className="relative">
            <button
              type="button"
              onClick={() => setNotifOpen((v) => !v)}
              title="Notification Center"
              aria-label="Notification Center"
              className="p-1 rounded text-[var(--vm-text-secondary)] hover:text-[var(--vm-text-primary)] hover:bg-[var(--vm-bg-elevated)] relative"
            >
              <Bell className="w-3.5 h-3.5" />
            </button>
            {notifOpen && (
              <div className="fixed right-20 top-8 z-[95] w-72 rounded-lg border border-[var(--vm-border)] bg-[var(--vm-bg-panel)] shadow-2xl overflow-hidden">
                <div className="px-3 py-2 border-b border-[var(--vm-border)] flex items-center justify-between">
                  <span className="text-[11px] font-semibold">Notifications</span>
                  {notifications.length > 0 && onClearNotifications && (
                    <button
                      type="button"
                      onClick={onClearNotifications}
                      className="text-[10px] text-sky-400 hover:underline"
                    >
                      Clear all
                    </button>
                  )}
                </div>
                <div className="max-h-56 overflow-y-auto divide-y divide-[var(--vm-border)]/50">
                  {notifications.length === 0 ? (
                    <div className="px-3 py-5 text-center text-[11px] text-[var(--vm-text-muted)]">
                      No recent notifications.
                    </div>
                  ) : (
                    notifications.map((n) => (
                      <div key={n.id} className="px-3 py-2 text-[11px]">
                        <div className="text-[var(--vm-text-primary)]">{n.text}</div>
                        <div className="text-[10px] text-[var(--vm-text-muted)] font-mono-tabular mt-0.5">{n.time}</div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => onAction('help:docs')}
            title="Help & Support"
            aria-label="Help and Support"
            className="p-1 rounded text-[var(--vm-text-secondary)] hover:text-[var(--vm-text-primary)] hover:bg-[var(--vm-bg-elevated)]"
          >
            <HelpCircle className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            title="Switch Dark / Light Theme"
            className="p-1 rounded text-[var(--vm-text-secondary)] hover:text-[var(--vm-text-primary)] hover:bg-[var(--vm-bg-elevated)]"
          >
            {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
          </button>

          {!isHomeView && (
            <button
              type="button"
              onClick={() => (onToggleRibbon ? onToggleRibbon() : onAction('dock:toggle-ribbon'))}
              title={ribbonCollapsed ? 'Expand Contextual Editing Bar' : 'Collapse Contextual Editing Bar'}
              aria-expanded={!ribbonCollapsed}
              className="p-1 rounded text-[var(--vm-text-secondary)] hover:text-sky-400 hover:bg-[var(--vm-bg-elevated)] transition-colors"
            >
              <ChevronUp
                className={`w-3.5 h-3.5 vm-spring-chevron ${
                  ribbonCollapsed ? 'rotate-180' : 'rotate-0'
                }`}
              />
            </button>
          )}

          <div className="hidden md:flex items-center gap-0.5 pl-1.5 border-l border-[var(--vm-border)]">
            <button
              type="button"
              title="Minimize Window"
              aria-label="Minimize Window"
              onClick={() => onAction('window:minimize')}
              className="p-1 rounded text-[var(--vm-text-secondary)] hover:bg-[var(--vm-bg-elevated)]"
            >
              <Minus className="w-3 h-3" />
            </button>
            <button
              type="button"
              title="Maximize / Restore"
              aria-label="Maximize or Restore Window"
              onClick={() => onAction('window:maximize')}
              className="p-1 rounded text-[var(--vm-text-secondary)] hover:bg-[var(--vm-bg-elevated)]"
            >
              <Square className="w-3 h-3" />
            </button>
            <button
              type="button"
              title="Close Application"
              aria-label="Close Application"
              onClick={() => onAction('file:exit')}
              className="p-1 rounded text-[var(--vm-text-secondary)] hover:bg-rose-500/20 hover:text-rose-400"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        </div>
      </div>

      {/* Row 2: Classic Vector Studio Contextual Editing Bar (spring physics collapse/expand transition) */}
      {!isHomeView && (
        <div
          aria-hidden={ribbonCollapsed}
          className={`grid vm-spring-ribbon ${
            ribbonCollapsed ? 'grid-rows-[0fr] opacity-0 pointer-events-none' : 'grid-rows-[1fr] opacity-100'
          }`}
        >
          <div className="overflow-hidden">
            <div
              className={`h-10 px-2 bg-[var(--vm-bg-panel)] border-b border-[var(--vm-border)] flex items-center justify-between gap-1.5 overflow-x-auto text-xs vm-spring-ribbon-inner ${
                ribbonCollapsed ? '-translate-y-2 opacity-0' : 'translate-y-0 opacity-100'
              }`}
            >
              <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onToggleHomeView}
              title="Back to Start Screen"
              className="p-1 rounded hover:bg-[var(--vm-bg-elevated)] text-[var(--vm-text-secondary)]"
            >
              <Home className="w-3.5 h-3.5" />
            </button>

            <span className="text-[11px] font-medium text-[var(--vm-text-secondary)] whitespace-nowrap min-w-[68px]">
              {hasSelection ? `${selectedObjects.length} Selected` : activeTool === 'select' ? 'No Selection' : activeToolDef.name}
            </span>

            {/* Clipboard & Edit Actions */}
            <div className="flex items-center gap-0.5 border-l border-[var(--vm-border-subtle)] pl-1.5">
              <button
                type="button"
                disabled={!hasSelection}
                onClick={() => onAction('edit:cut')}
                title="Cut (Ctrl+X)"
                className="p-1 rounded hover:bg-[var(--vm-bg-elevated)] text-[var(--vm-text-secondary)] hover:text-[var(--vm-text-primary)] disabled:opacity-30"
              >
                <Scissors className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                disabled={!hasSelection}
                onClick={() => onAction('edit:copy')}
                title="Copy (Ctrl+C)"
                className="p-1 rounded hover:bg-[var(--vm-bg-elevated)] text-[var(--vm-text-secondary)] hover:text-[var(--vm-text-primary)] disabled:opacity-30"
              >
                <Copy className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onAction('edit:paste')}
                title="Paste (Ctrl+V)"
                className="p-1 rounded hover:bg-[var(--vm-bg-elevated)] text-[var(--vm-text-secondary)] hover:text-[var(--vm-text-primary)]"
              >
                <Clipboard className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                disabled={!hasSelection}
                onClick={() => onAction('edit:duplicate')}
                title="Duplicate (Ctrl+D)"
                className="p-1 rounded hover:bg-[var(--vm-bg-elevated)] text-[var(--vm-text-secondary)] hover:text-[var(--vm-text-primary)] disabled:opacity-30"
              >
                <CopyPlus className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                disabled={!hasSelection}
                onClick={() => onAction('edit:delete')}
                title="Delete (Del)"
                className="p-1 rounded hover:bg-rose-500/15 text-[var(--vm-text-secondary)] hover:text-rose-400 disabled:opacity-30"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Editable Transform Coordinates & Flip / Rotate */}
            {hasSelection && firstSel && (
              <div className="flex items-center gap-1 border-l border-[var(--vm-border-subtle)] pl-1.5">
                <label className="flex items-center gap-0.5 text-[10px] text-[var(--vm-text-muted)]">
                  <span>X</span>
                  <input
                    type="number"
                    value={Math.round(firstSel.x)}
                    onChange={(e) => onAction(`prop:x:${Number(e.target.value) || 0}`)}
                    className="w-12 px-1 py-0.5 rounded-xs bg-[var(--vm-bg-app)] border border-[var(--vm-border)] font-mono-tabular text-[11px] text-[var(--vm-text-primary)] text-center"
                    title="X Position"
                  />
                </label>
                <label className="flex items-center gap-0.5 text-[10px] text-[var(--vm-text-muted)]">
                  <span>Y</span>
                  <input
                    type="number"
                    value={Math.round(firstSel.y)}
                    onChange={(e) => onAction(`prop:y:${Number(e.target.value) || 0}`)}
                    className="w-12 px-1 py-0.5 rounded-xs bg-[var(--vm-bg-app)] border border-[var(--vm-border)] font-mono-tabular text-[11px] text-[var(--vm-text-primary)] text-center"
                    title="Y Position"
                  />
                </label>
                <label className="flex items-center gap-0.5 text-[10px] text-[var(--vm-text-muted)]">
                  <span>W</span>
                  <input
                    type="number"
                    min={1}
                    value={Math.round(firstSel.width)}
                    onChange={(e) => {
                      const nextW = Math.max(1, Number(e.target.value) || 1);
                      if (aspectLocked && firstSel.width > 0) {
                        const nextH = Math.max(1, Math.round((nextW / firstSel.width) * firstSel.height));
                        onAction(`prop:wh:${nextW}:${nextH}`);
                      } else {
                        onAction(`prop:w:${nextW}`);
                      }
                    }}
                    className="w-12 px-1 py-0.5 rounded-xs bg-[var(--vm-bg-app)] border border-[var(--vm-border)] font-mono-tabular text-[11px] text-[var(--vm-text-primary)] text-center"
                    title="Width"
                  />
                </label>
                <button
                  type="button"
                  onClick={() => setAspectLocked((v) => !v)}
                  title={aspectLocked ? 'Proportional Aspect Locked' : 'Unlock Aspect Ratio'}
                  className={`p-0.5 rounded ${aspectLocked ? 'text-sky-400 bg-sky-500/15' : 'text-[var(--vm-text-muted)] hover:text-[var(--vm-text-primary)]'}`}
                >
                  {aspectLocked ? <Link className="w-3 h-3" /> : <Unlink className="w-3 h-3" />}
                </button>
                <label className="flex items-center gap-0.5 text-[10px] text-[var(--vm-text-muted)]">
                  <span>H</span>
                  <input
                    type="number"
                    min={1}
                    value={Math.round(firstSel.height)}
                    onChange={(e) => {
                      const nextH = Math.max(1, Number(e.target.value) || 1);
                      if (aspectLocked && firstSel.height > 0) {
                        const nextW = Math.max(1, Math.round((nextH / firstSel.height) * firstSel.width));
                        onAction(`prop:wh:${nextW}:${nextH}`);
                      } else {
                        onAction(`prop:h:${nextH}`);
                      }
                    }}
                    className="w-12 px-1 py-0.5 rounded-xs bg-[var(--vm-bg-app)] border border-[var(--vm-border)] font-mono-tabular text-[11px] text-[var(--vm-text-primary)] text-center"
                    title="Height"
                  />
                </label>
                <label className="hidden xl:flex items-center gap-0.5 text-[10px] text-[var(--vm-text-muted)]">
                  <span>∠</span>
                  <input
                    type="number"
                    value={Math.round(firstSel.rotation || 0)}
                    onChange={(e) => onAction(`prop:rotation:${Number(e.target.value) || 0}`)}
                    className="w-11 px-1 py-0.5 rounded-xs bg-[var(--vm-bg-app)] border border-[var(--vm-border)] font-mono-tabular text-[11px] text-[var(--vm-text-primary)] text-center"
                    title="Rotation Angle (°)"
                  />
                </label>

                <button
                  type="button"
                  onClick={() => onAction('obj:flip-h')}
                  title="Flip Horizontal"
                  className="p-1 rounded hover:bg-[var(--vm-bg-elevated)] text-[var(--vm-text-secondary)] hover:text-[var(--vm-text-primary)]"
                >
                  <FlipHorizontal2 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onAction('obj:flip-v')}
                  title="Flip Vertical"
                  className="p-1 rounded hover:bg-[var(--vm-bg-elevated)] text-[var(--vm-text-secondary)] hover:text-[var(--vm-text-primary)]"
                >
                  <FlipVertical2 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onAction('obj:rotate-ccw')}
                  title="Rotate 90° Counter-Clockwise"
                  className="hidden lg:inline-flex p-1 rounded hover:bg-[var(--vm-bg-elevated)] text-[var(--vm-text-secondary)] hover:text-[var(--vm-text-primary)]"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onAction('obj:rotate-cw')}
                  title="Rotate 90° Clockwise"
                  className="p-1 rounded hover:bg-[var(--vm-bg-elevated)] text-[var(--vm-text-secondary)] hover:text-[var(--vm-text-primary)]"
                >
                  <RotateCw className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* Arrange, Group & Lock */}
            {hasSelection && (
              <div className="flex items-center gap-0.5 border-l border-[var(--vm-border-subtle)] pl-1.5">
                <button
                  type="button"
                  onClick={() => onAction('obj:front')}
                  title="Bring to Front (Ctrl+Shift+])"
                  className="p-1 rounded hover:bg-[var(--vm-bg-elevated)] text-[var(--vm-text-secondary)] hover:text-[var(--vm-text-primary)]"
                >
                  <BringToFront className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onAction('obj:back')}
                  title="Send to Back (Ctrl+Shift+[)"
                  className="p-1 rounded hover:bg-[var(--vm-bg-elevated)] text-[var(--vm-text-secondary)] hover:text-[var(--vm-text-primary)]"
                >
                  <SendToBack className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={!multiSelection}
                  onClick={() => onAction('obj:group')}
                  title="Group (Ctrl+G)"
                  className="p-1 rounded hover:bg-[var(--vm-bg-elevated)] text-[var(--vm-text-secondary)] hover:text-[var(--vm-text-primary)] disabled:opacity-30"
                >
                  <Group className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={!selectedObjects.some((o) => o.type === 'group' && Boolean(o.childrenIds?.length))}
                  onClick={() => onAction('obj:ungroup')}
                  title="Ungroup (Ctrl+Shift+G)"
                  className="p-1 rounded hover:bg-[var(--vm-bg-elevated)] text-[var(--vm-text-secondary)] hover:text-[var(--vm-text-primary)] disabled:opacity-30"
                >
                  <Ungroup className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onAction('obj:toggle-lock')}
                  title={firstSel?.locked ? 'Unlock Selection' : 'Lock Selection'}
                  className={`p-1 rounded hover:bg-[var(--vm-bg-elevated)] ${firstSel?.locked ? 'text-amber-400' : 'text-[var(--vm-text-secondary)] hover:text-[var(--vm-text-primary)]'}`}
                >
                  {firstSel?.locked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                </button>
              </div>
            )}

            <span className="h-4 w-px bg-[var(--vm-border-subtle)]" />

            {/* Fill Swatch Control */}
            <div className="flex items-center gap-1">
              <label className="relative w-6 h-5 rounded-xs border border-[var(--vm-border)] cursor-pointer overflow-hidden shadow-xs" title="Fill Color">
                <input
                  type="color"
                  value={currentFillHex}
                  onChange={(e) => {
                    const hex = e.target.value;
                    setToolOptions((p) => ({ ...p, defaultFill: hex, defaultFillNone: false }));
                    if (hasSelection) onAction(`prop:fill:${hex}`);
                  }}
                  className="opacity-0 w-full h-full cursor-pointer"
                />
                <span
                  className="absolute inset-0 pointer-events-none"
                  style={{
                    backgroundColor: (hasSelection ? firstSel?.fill.type === 'none' : toolOptions.defaultFillNone)
                      ? '#ffffff'
                      : currentFillHex,
                  }}
                >
                  {(hasSelection ? firstSel?.fill.type === 'none' : toolOptions.defaultFillNone) && (
                    <span className="block w-full h-0.5 bg-rose-500 -rotate-45 translate-y-2" />
                  )}
                </span>
              </label>
              <button
                type="button"
                title="No Fill"
                onClick={() => {
                  setToolOptions((p) => ({ ...p, defaultFillNone: true }));
                  if (hasSelection) onAction('prop:fill:none');
                }}
                className="p-0.5 rounded hover:bg-rose-500/15 text-[var(--vm-text-muted)] hover:text-rose-400"
              >
                <Ban className="w-3 h-3" />
              </button>
            </div>

            {/* Stroke Color, Weight, Profile & Cap */}
            <div className="flex items-center gap-1.5 border-l border-[var(--vm-border-subtle)] pl-2">
              <label className="relative w-6 h-5 rounded-xs border border-[var(--vm-border)] cursor-pointer overflow-hidden" title="Stroke Color">
                <input
                  type="color"
                  value={currentStrokeHex}
                  onChange={(e) => {
                    const hex = e.target.value;
                    setToolOptions((p) => ({ ...p, defaultStroke: hex, defaultStrokeNone: false }));
                    if (hasSelection) onAction(`prop:stroke:${hex}`);
                  }}
                  className="opacity-0 w-full h-full cursor-pointer"
                />
                <span
                  className="absolute inset-0 pointer-events-none flex items-center justify-center bg-[var(--vm-bg-app)]"
                  style={{ border: strokeIsNone ? '2px solid #94A3B8' : `3px solid ${currentStrokeHex}` }}
                >
                  {strokeIsNone && <span className="block w-full h-0.5 bg-rose-500 -rotate-45" />}
                </span>
              </label>
              <button
                type="button"
                title="No Stroke"
                onClick={() => {
                  setToolOptions((p) => ({ ...p, defaultStrokeNone: true }));
                  if (hasSelection) onAction('prop:stroke:none');
                }}
                className="p-0.5 rounded hover:bg-rose-500/15 text-[var(--vm-text-muted)] hover:text-rose-400"
              >
                <Ban className="w-3 h-3" />
              </button>
              <span className="text-[11px] text-[var(--vm-text-muted)]">Stroke:</span>
              <input
                type="number"
                min={0}
                max={64}
                step={0.5}
                value={currentStrokeWidth}
                onChange={(e) => {
                  const w = Math.max(0, Number(e.target.value) || 0);
                  setToolOptions((p) => ({ ...p, strokeWidth: w, defaultStrokeNone: w === 0 }));
                  if (hasSelection) onAction(`prop:strokeWidth:${w}`);
                }}
                className="w-12 px-1 py-0.5 rounded-xs bg-[var(--vm-bg-app)] border border-[var(--vm-border)] font-mono-tabular text-center text-[11px]"
                title="Stroke Weight (pt)"
              />
              <select
                aria-label="Quick Stroke Weight"
                title="Quick Stroke Weight (0.5pt – 16pt)"
                value={[0.5, 1, 2, 4, 8, 16].includes(currentStrokeWidth) ? String(currentStrokeWidth) : 'custom'}
                onChange={(e) => {
                  const w = Number(e.target.value);
                  if (!Number.isFinite(w)) return;
                  setToolOptions((p) => ({ ...p, strokeWidth: w, defaultStrokeNone: false }));
                  if (hasSelection) onAction(`prop:strokeWidth:${w}`);
                }}
                className="px-1 py-0.5 rounded-xs bg-[var(--vm-bg-app)] border border-[var(--vm-border)] font-mono-tabular text-[11px]"
              >
                {![0.5, 1, 2, 4, 8, 16].includes(currentStrokeWidth) && (
                  <option value="custom">{currentStrokeWidth}pt</option>
                )}
                <option value="0.5">0.5pt</option>
                <option value="1">1pt</option>
                <option value="2">2pt</option>
                <option value="4">4pt</option>
                <option value="8">8pt</option>
                <option value="16">16pt</option>
              </select>
              <select
                value={dashKind}
                onChange={(e) => onAction(`prop:dash:${e.target.value}`)}
                className="px-1.5 py-0.5 rounded-xs bg-[var(--vm-bg-app)] border border-[var(--vm-border)] text-[11px]"
                title="Line Dash Style"
              >
                <option value="uniform">Uniform</option>
                <option value="dashed">Dashed</option>
                <option value="dotted">Dotted</option>
                <option value="centerline">Centerline</option>
              </select>
              <select
                value={currentCap}
                onChange={(e) => onAction(`prop:cap:${e.target.value}`)}
                className="hidden lg:block px-1.5 py-0.5 rounded-xs bg-[var(--vm-bg-app)] border border-[var(--vm-border)] text-[11px]"
                title="Stroke Cap Style"
              >
                <option value="round">Round Cap</option>
                <option value="butt">Butt Cap</option>
                <option value="square">Square Cap</option>
              </select>
            </div>

            {/* Opacity & Blend Mode */}
            <label className="flex items-center gap-1 border-l border-[var(--vm-border-subtle)] pl-2 text-[var(--vm-text-muted)]">
              <span className="text-[11px]">Opacity:</span>
              <input
                type="number"
                min={0}
                max={100}
                value={currentOpacity}
                onChange={(e) => {
                  const pct = Math.max(0, Math.min(100, Number(e.target.value) || 0));
                  setToolOptions((p) => ({ ...p, defaultOpacity: Number((pct / 100).toFixed(2)) }));
                  if (hasSelection) onAction(`prop:opacity:${pct}`);
                }}
                className="w-11 px-1 py-0.5 rounded-xs bg-[var(--vm-bg-app)] border border-[var(--vm-border)] font-mono-tabular text-[var(--vm-text-primary)] text-center text-[11px]"
              />
              <span className="text-[10px]">%</span>
            </label>

            {hasSelection && firstSel && (
              <select
                value={firstSel.blendMode}
                onChange={(e) => onAction(`prop:blendMode:${e.target.value as BlendModeType}`)}
                title="Blend Mode"
                className="hidden lg:block px-1.5 py-0.5 rounded-xs bg-[var(--vm-bg-app)] border border-[var(--vm-border)] text-[11px]"
              >
                <option value="normal">Normal</option>
                <option value="multiply">Multiply</option>
                <option value="screen">Screen</option>
                <option value="overlay">Overlay</option>
                <option value="darken">Darken</option>
                <option value="lighten">Lighten</option>
              </select>
            )}

            {/* Quick Graphic Style Preset Dropdown */}
            <label className="hidden md:flex items-center gap-1 border-l border-[var(--vm-border-subtle)] pl-2 text-[var(--vm-text-muted)]">
              <span className="text-[11px]">Style:</span>
              <select
                value=""
                onChange={(e) => {
                  if (e.target.value) onAction(`prop:stylePreset:${e.target.value}`);
                }}
                className="px-1.5 py-0.5 rounded-xs bg-[var(--vm-bg-app)] border border-[var(--vm-border)] text-[11px] text-[var(--vm-text-primary)] max-w-[110px]"
                title="Apply Graphic Style Preset"
              >
                <option value="">Default...</option>
                {OBJECT_STYLE_PRESETS.map((sp) => (
                  <option key={sp.id} value={sp.id}>
                    {sp.name}
                  </option>
                ))}
              </select>
            </label>

            {/* Quick Alignment & Key-Object / Distribute Spacing Bar */}
            {hasSelection && (
              <div className="relative hidden xl:flex items-center gap-0.5 border-l border-[var(--vm-border-subtle)] pl-1.5">
                <button
                  type="button"
                  onClick={() => {
                    const keyId = quickAlignTarget === 'keyObject' ? (quickKeyId || selectedObjects[0]?.id) : null;
                    if (onAlignKeyObject) onAlignKeyObject('left', quickAlignTarget === 'artboard', keyId);
                    else onAction('obj:align-left');
                  }}
                  title="Align Left"
                  className="p-1 rounded hover:bg-[var(--vm-bg-elevated)] text-[var(--vm-text-secondary)]"
                >
                  <AlignStartVertical className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const keyId = quickAlignTarget === 'keyObject' ? (quickKeyId || selectedObjects[0]?.id) : null;
                    if (onAlignKeyObject) onAlignKeyObject('center', quickAlignTarget === 'artboard', keyId);
                    else onAction('obj:align-center');
                  }}
                  title="Align Center"
                  className="p-1 rounded hover:bg-[var(--vm-bg-elevated)] text-[var(--vm-text-secondary)]"
                >
                  <AlignCenterVertical className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const keyId = quickAlignTarget === 'keyObject' ? (quickKeyId || selectedObjects[0]?.id) : null;
                    if (onAlignKeyObject) onAlignKeyObject('right', quickAlignTarget === 'artboard', keyId);
                    else onAction('obj:align-right');
                  }}
                  title="Align Right"
                  className="p-1 rounded hover:bg-[var(--vm-bg-elevated)] text-[var(--vm-text-secondary)]"
                >
                  <AlignEndVertical className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const keyId = quickAlignTarget === 'keyObject' ? (quickKeyId || selectedObjects[0]?.id) : null;
                    if (onAlignKeyObject) onAlignKeyObject('top', quickAlignTarget === 'artboard', keyId);
                    else onAction('obj:align-top');
                  }}
                  title="Align Top"
                  className="p-1 rounded hover:bg-[var(--vm-bg-elevated)] text-[var(--vm-text-secondary)]"
                >
                  <AlignStartHorizontal className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const keyId = quickAlignTarget === 'keyObject' ? (quickKeyId || selectedObjects[0]?.id) : null;
                    if (onAlignKeyObject) onAlignKeyObject('middle', quickAlignTarget === 'artboard', keyId);
                    else onAction('obj:align-middle');
                  }}
                  title="Align Middle"
                  className="p-1 rounded hover:bg-[var(--vm-bg-elevated)] text-[var(--vm-text-secondary)]"
                >
                  <AlignCenterHorizontal className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const keyId = quickAlignTarget === 'keyObject' ? (quickKeyId || selectedObjects[0]?.id) : null;
                    if (onAlignKeyObject) onAlignKeyObject('bottom', quickAlignTarget === 'artboard', keyId);
                    else onAction('obj:align-bottom');
                  }}
                  title="Align Bottom"
                  className="p-1 rounded hover:bg-[var(--vm-bg-elevated)] text-[var(--vm-text-secondary)]"
                >
                  <AlignEndHorizontal className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setAlignMenuOpen((v) => !v)}
                  title="Key-Object Align & Distribute Spacing"
                  className={`px-1.5 py-0.5 ml-0.5 rounded text-[10px] font-medium whitespace-nowrap shrink-0 border transition-colors ${
                    alignMenuOpen || quickAlignTarget === 'keyObject'
                      ? 'border-sky-500/70 bg-sky-500/20 text-sky-300'
                      : 'border-[var(--vm-border)] bg-[var(--vm-bg-elevated)] text-[var(--vm-text-secondary)] hover:text-[var(--vm-text-primary)]'
                  }`}
                >
                  {quickAlignTarget === 'keyObject' ? 'Key' : quickAlignTarget === 'artboard' ? 'Board' : 'Spacing'}
                </button>

                {alignMenuOpen && (
                  <div
                    className="absolute right-0 top-full mt-1.5 z-50 w-60 rounded-lg bg-[var(--vm-bg-panel)] border border-[var(--vm-border)] shadow-xl p-2.5 space-y-2.5 text-xs"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-semibold">Align &amp; Spacing</span>
                      <button type="button" onClick={() => setAlignMenuOpen(false)} className="text-[var(--vm-text-muted)] hover:text-[var(--vm-text-primary)]">
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                    <div className="grid grid-cols-3 gap-1">
                      {(['selection', 'keyObject', 'artboard'] as const).map((t) => (
                        <button
                          key={t}
                          type="button"
                          onClick={() => setQuickAlignTarget(t)}
                          className={`py-1 rounded text-[10px] font-medium border whitespace-nowrap ${
                            quickAlignTarget === t
                              ? 'bg-sky-600 text-white border-sky-500'
                              : 'bg-[var(--vm-bg-elevated)] text-[var(--vm-text-secondary)] border-[var(--vm-border)]'
                          }`}
                        >
                          {t === 'keyObject' ? 'Key Obj' : t === 'artboard' ? 'Artboard' : 'Selection'}
                        </button>
                      ))}
                    </div>
                    {quickAlignTarget === 'keyObject' && selectedObjects.length >= 2 && (
                      <select
                        value={selectedObjects.some((o) => o.id === quickKeyId) ? quickKeyId : selectedObjects[0].id}
                        onChange={(e) => setQuickKeyId(e.target.value)}
                        className="w-full px-2 py-1 rounded bg-[var(--vm-bg-app)] border border-sky-500/60 text-[11px]"
                      >
                        {selectedObjects.map((o) => (
                          <option key={o.id} value={o.id}>
                            Key: {o.name || o.type}
                          </option>
                        ))}
                      </select>
                    )}
                    <div className="flex items-center justify-between gap-2 pt-1 border-t border-[var(--vm-border-subtle)]">
                      <span className="text-[10px] text-[var(--vm-text-muted)]">Spacing</span>
                      <div className="flex items-center gap-1">
                        <input
                          type="number"
                          min={0}
                          max={500}
                          value={quickSpacingPx}
                          onChange={(e) => setQuickSpacingPx(Math.max(0, Number(e.target.value) || 0))}
                          className="w-14 px-1.5 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] font-mono-tabular text-[11px]"
                        />
                        <span className="text-[10px] text-[var(--vm-text-muted)]">px</span>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          const keyId = quickAlignTarget === 'keyObject' ? (quickKeyId || selectedObjects[0]?.id) : null;
                          if (onDistributeSpacing) onDistributeSpacing('horizontal', quickSpacingPx, keyId);
                          else onAction('obj:distribute-h');
                        }}
                        className="py-1 rounded bg-sky-600/20 hover:bg-sky-600/35 border border-sky-500/50 text-sky-300 text-[10px] whitespace-nowrap"
                      >
                        Space H
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const keyId = quickAlignTarget === 'keyObject' ? (quickKeyId || selectedObjects[0]?.id) : null;
                          if (onDistributeSpacing) onDistributeSpacing('vertical', quickSpacingPx, keyId);
                          else onAction('obj:distribute-v');
                        }}
                        className="py-1 rounded bg-sky-600/20 hover:bg-sky-600/35 border border-sky-500/50 text-sky-300 text-[10px] whitespace-nowrap"
                      >
                        Space V
                      </button>
                      <button
                        type="button"
                        onClick={() => onAction('obj:distribute-h')}
                        className="py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] text-[10px] whitespace-nowrap"
                      >
                        Distribute H
                      </button>
                      <button
                        type="button"
                        onClick={() => onAction('obj:distribute-v')}
                        className="py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] text-[10px] whitespace-nowrap"
                      >
                        Distribute V
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Quick Boolean Pathfinder Bar (when 2+ shapes selected) */}
            {multiSelection && (
              <div className="hidden lg:flex items-center gap-0.5 border-l border-[var(--vm-border-subtle)] pl-1.5">
                <button type="button" onClick={() => onAction('pathfinder:unite')} title="Pathfinder: Unite" className="p-1 rounded hover:bg-sky-500/15 text-sky-400">
                  <Combine className="w-3.5 h-3.5" />
                </button>
                <button type="button" onClick={() => onAction('pathfinder:minus-front')} title="Pathfinder: Minus Front" className="p-1 rounded hover:bg-[var(--vm-bg-elevated)] text-[var(--vm-text-secondary)]">
                  <SquaresSubtract className="w-3.5 h-3.5" />
                </button>
                <button type="button" onClick={() => onAction('pathfinder:intersect')} title="Pathfinder: Intersect" className="p-1 rounded hover:bg-[var(--vm-bg-elevated)] text-[var(--vm-text-secondary)]">
                  <SquaresIntersect className="w-3.5 h-3.5" />
                </button>
                <button type="button" onClick={() => onAction('pathfinder:exclude')} title="Pathfinder: Exclude" className="p-1 rounded hover:bg-[var(--vm-bg-elevated)] text-[var(--vm-text-secondary)]">
                  <SquaresExclude className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* Tool-specific contextual controls */}
            {activeTool === 'direct-select' && (
              <div className="flex items-center gap-1 border-l border-[var(--vm-border)] pl-2 shrink-0">
                <span className="text-[11px] text-sky-400 font-medium whitespace-nowrap">
                  Vertex{selectedAnchorsCount > 0 ? ` (${selectedAnchorsCount})` : ''}:
                </span>
                <button
                  type="button"
                  disabled={selectedAnchorsCount === 0}
                  onClick={() => onAction('vertex:corner')}
                  className="px-1.5 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] hover:border-sky-400 text-[10px] disabled:opacity-40 whitespace-nowrap"
                  title="Convert Selected Vertices to Corner"
                >
                  Corner
                </button>
                <button
                  type="button"
                  disabled={selectedAnchorsCount === 0}
                  onClick={() => onAction('vertex:smooth')}
                  className="px-1.5 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] hover:border-sky-400 text-[10px] disabled:opacity-40 whitespace-nowrap"
                  title="Convert Selected Vertices to Smooth Curve"
                >
                  Smooth
                </button>
                <button
                  type="button"
                  disabled={selectedAnchorsCount === 0}
                  onClick={() => onAction('vertex:symmetric')}
                  className="px-1.5 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] hover:border-purple-400 text-[10px] disabled:opacity-40 whitespace-nowrap"
                  title="Convert Selected Vertices to Symmetric Bezier"
                >
                  Symmetric
                </button>
                <button
                  type="button"
                  disabled={selectedAnchorsCount === 0}
                  onClick={() => onAction('vertex:retract')}
                  className="px-1.5 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] hover:border-amber-400 text-[10px] disabled:opacity-40 whitespace-nowrap"
                  title="Retract Bezier Handles"
                >
                  Retract
                </button>
                {selectedAnchorsCount >= 2 && (
                  <button
                    type="button"
                    onClick={() => onAction('vertex:avg')}
                    className="px-1.5 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] hover:border-sky-400 text-[10px] whitespace-nowrap"
                    title="Average Selected Vertices X & Y"
                  >
                    Avg XY
                  </button>
                )}
                <button
                  type="button"
                  disabled={!hasSelection}
                  onClick={() => onAction('vertex:reverse')}
                  className="px-1.5 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] hover:border-sky-400 text-[10px] disabled:opacity-40 whitespace-nowrap"
                  title="Reverse Path Direction"
                >
                  Reverse
                </button>
                <button
                  type="button"
                  disabled={!hasSelection}
                  onClick={() => onAction('vertex:toggle-closed')}
                  className="px-1.5 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] hover:border-sky-400 text-[10px] disabled:opacity-40 whitespace-nowrap"
                  title="Toggle Path Open / Closed"
                >
                  Open/Close
                </button>
                <button
                  type="button"
                  disabled={selectedAnchorsCount === 0}
                  onClick={() => onAction('vertex:split')}
                  className="px-1.5 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] hover:border-amber-400 text-[10px] disabled:opacity-40 whitespace-nowrap"
                  title="Split Path at Selected Vertex"
                >
                  Split
                </button>
                <button
                  type="button"
                  disabled={selectedAnchorsCount === 0}
                  onClick={() => onAction('vertex:delete')}
                  className="px-1.5 py-0.5 rounded bg-rose-500/15 border border-rose-500/30 hover:bg-rose-500/25 text-rose-300 text-[10px] disabled:opacity-40 whitespace-nowrap"
                  title="Delete Selected Vertices (Del)"
                >
                  Del Vertex
                </button>
              </div>
            )}

            {(activeTool === 'polygon' || activeTool === 'star') && (
              <label className="flex items-center gap-1 text-[var(--vm-text-secondary)]">
                <span>{activeTool === 'polygon' ? 'Sides:' : 'Points:'}</span>
                <input
                  type="number"
                  min={3}
                  max={24}
                  value={activeTool === 'polygon' ? toolOptions.polygonSides : toolOptions.starSpikes}
                  onChange={(e) => {
                    const val = Math.max(3, Math.min(24, Number(e.target.value) || 5));
                    setToolOptions((prev) =>
                      activeTool === 'polygon' ? { ...prev, polygonSides: val } : { ...prev, starSpikes: val }
                    );
                  }}
                  className="w-11 px-1 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] font-mono-tabular"
                />
              </label>
            )}

            {activeTool === 'rounded-rect' && (
              <label className="flex items-center gap-1 text-[var(--vm-text-secondary)]">
                <span>Radius:</span>
                <input
                  type="number"
                  min={0}
                  max={200}
                  value={toolOptions.cornerRadius}
                  onChange={(e) => setToolOptions((p) => ({ ...p, cornerRadius: Math.max(0, Number(e.target.value) || 0) }))}
                  className="w-12 px-1 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] font-mono-tabular"
                />
              </label>
            )}

            {(activeTool === 'paintbrush' || activeTool === 'blob-brush' || activeTool === 'pencil') && (
              <label className="flex items-center gap-1 text-[var(--vm-text-secondary)]">
                <span>Brush:</span>
                <input
                  type="number"
                  min={1}
                  max={64}
                  value={toolOptions.brushSize}
                  onChange={(e) => setToolOptions((p) => ({ ...p, brushSize: Math.max(1, Number(e.target.value) || 4) }))}
                  className="w-12 px-1 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] font-mono-tabular"
                />
              </label>
            )}

            {activeTool === 'eraser' && (
              <label className="flex items-center gap-1.5 border-l border-[var(--vm-border)] pl-2 text-[var(--vm-text-secondary)]">
                <span className="text-[11px] text-rose-300 whitespace-nowrap">Eraser Radius:</span>
                <input
                  type="number"
                  min={3}
                  max={96}
                  value={toolOptions.eraserSize}
                  onChange={(e) =>
                    setToolOptions((p) => ({ ...p, eraserSize: Math.max(3, Math.min(96, Number(e.target.value) || 16)) }))
                  }
                  className="w-12 px-1 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] font-mono-tabular text-center"
                />
                <span className="text-[10px] text-[var(--vm-text-muted)]">px</span>
              </label>
            )}

            {activeTool === 'preset-shape' && (
              <div className="flex items-center gap-1.5 border-l border-[var(--vm-border)] pl-2">
                <span className="text-[11px] text-[var(--vm-text-muted)] whitespace-nowrap">Preset Shape:</span>
                {(() => {
                  const selPreset =
                    SHAPE_LIBRARY.find((s) => s.id === toolOptions.selectedShapePresetId) ?? SHAPE_LIBRARY[0];
                  return (
                    <svg viewBox={`0 0 ${selPreset.viewBoxW} ${selPreset.viewBoxH}`} className="w-5 h-5 shrink-0">
                      <path
                        d={selPreset.d}
                        fill={selPreset.fill === 'none' ? 'none' : '#38BDF8'}
                        stroke={selPreset.stroke ?? '#94A3B8'}
                        strokeWidth={5}
                      />
                    </svg>
                  );
                })()}
                <select
                  value={toolOptions.selectedShapePresetId}
                  onChange={(e) => setToolOptions((p) => ({ ...p, selectedShapePresetId: e.target.value }))}
                  className="px-1.5 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] text-[11px] max-w-[165px]"
                >
                  {SHAPE_LIBRARY.map((sh) => (
                    <option key={sh.id} value={sh.id}>
                      {sh.category}: {sh.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {activeTool === 'corner-radius' && (
              <div className="flex items-center gap-1 border-l border-[var(--vm-border)] pl-2">
                <span className="text-[11px] text-amber-300 whitespace-nowrap">Corner Presets:</span>
                {CORNER_RADIUS_PRESETS.map((cp) => (
                  <button
                    key={cp.value}
                    type="button"
                    onClick={() => {
                      setToolOptions((p) => ({ ...p, cornerRadius: cp.value }));
                      if (hasSelection) onRoundSelectionCorners?.(cp.value);
                    }}
                    className="px-1.5 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] hover:border-amber-400 text-[10px] font-mono-tabular whitespace-nowrap"
                  >
                    {cp.label}
                  </button>
                ))}
              </div>
            )}

            {activeTool === 'smooth' && (
              <div className="flex items-center gap-1 border-l border-[var(--vm-border)] pl-2">
                <span className="text-[11px] text-emerald-300 whitespace-nowrap">Smoothness:</span>
                {SMOOTH_TENSION_PRESETS.map((sp) => (
                  <button
                    key={sp.label}
                    type="button"
                    onClick={() => {
                      setToolOptions((p) => ({ ...p, smoothTension: sp.tension }));
                      if (hasSelection) onSmoothSelection?.(sp.tension);
                    }}
                    className={`px-1.5 py-0.5 rounded border text-[10px] whitespace-nowrap ${
                      Math.abs(toolOptions.smoothTension - sp.tension) < 0.02
                        ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                        : 'bg-[var(--vm-bg-app)] border-[var(--vm-border)]'
                    }`}
                  >
                    {sp.label}
                  </button>
                ))}
              </div>
            )}

            {activeTool === 'callout' && (
              <label className="flex items-center gap-1 border-l border-[var(--vm-border)] pl-2 text-[var(--vm-text-secondary)]">
                <span>Arrowhead:</span>
                <select
                  value={toolOptions.calloutArrowStyle}
                  onChange={(e) => setToolOptions((p) => ({ ...p, calloutArrowStyle: e.target.value as ArrowHeadType }))}
                  className="px-1.5 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] text-[11px]"
                >
                  <option value="arrow">Sharp Arrow</option>
                  <option value="circle">Circle Dot</option>
                  <option value="diamond">Diamond</option>
                  <option value="none">Plain Line</option>
                </select>
              </label>
            )}

            {activeTool === 'repeat-grid' && (
              <div className="flex items-center gap-1 border-l border-[var(--vm-border)] pl-2">
                <span className="text-[11px] text-[var(--vm-text-muted)]">Rows</span>
                <input
                  type="number"
                  min={1}
                  max={8}
                  value={toolOptions.repeatRows}
                  onChange={(e) => setToolOptions((p) => ({ ...p, repeatRows: Math.max(1, Math.min(8, Number(e.target.value) || 2)) }))}
                  className="w-10 px-1 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] font-mono-tabular text-center"
                />
                <span className="text-[11px] text-[var(--vm-text-muted)]">Cols</span>
                <input
                  type="number"
                  min={1}
                  max={8}
                  value={toolOptions.repeatCols}
                  onChange={(e) => setToolOptions((p) => ({ ...p, repeatCols: Math.max(1, Math.min(8, Number(e.target.value) || 3)) }))}
                  className="w-10 px-1 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] font-mono-tabular text-center"
                />
                <span className="text-[11px] text-[var(--vm-text-muted)]">Gap</span>
                <input
                  type="number"
                  min={0}
                  max={200}
                  value={toolOptions.repeatGap}
                  onChange={(e) => setToolOptions((p) => ({ ...p, repeatGap: Math.max(0, Number(e.target.value) || 0) }))}
                  className="w-12 px-1 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] font-mono-tabular text-center"
                />
                <button
                  type="button"
                  disabled={!hasSelection}
                  onClick={() => onApplyRepeatGrid?.(toolOptions.repeatRows, toolOptions.repeatCols, toolOptions.repeatGap)}
                  className="px-2 py-0.5 rounded bg-sky-600 hover:bg-sky-500 text-white disabled:opacity-40 whitespace-nowrap"
                >
                  Stamp Grid
                </button>
                <button
                  type="button"
                  disabled={!hasSelection}
                  onClick={() => onApplyRepeatGrid?.(toolOptions.repeatRows, toolOptions.repeatCols, toolOptions.repeatGap, 0, true)}
                  className="px-1.5 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] hover:border-sky-400 disabled:opacity-40 whitespace-nowrap"
                  title="Half-step offset Brick Tile Grid"
                >
                  Brick
                </button>
                <button
                  type="button"
                  disabled={!hasSelection}
                  onClick={() => onApplyRepeatGrid?.(1, 1, toolOptions.repeatGap, 6)}
                  className="px-1.5 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] hover:border-sky-400 disabled:opacity-40 whitespace-nowrap"
                >
                  Radial 6×
                </button>
                <button
                  type="button"
                  disabled={!hasSelection}
                  onClick={() => onApplyRepeatGrid?.(1, 1, toolOptions.repeatGap, 8)}
                  className="px-1.5 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] hover:border-sky-400 disabled:opacity-40 whitespace-nowrap"
                >
                  Radial 8×
                </button>
              </div>
            )}

            {activeTool === 'vector-grid' && (
              <div className="flex items-center gap-1.5 border-l border-[var(--vm-border)] pl-2">
                <span className="text-[11px] text-sky-300 font-medium whitespace-nowrap">Vector Grid:</span>
                <select
                  aria-label="Vector Grid Pattern"
                  value={toolOptions.vectorGridPattern}
                  onChange={(e) => setToolOptions((p) => ({ ...p, vectorGridPattern: e.target.value as VectorGridPattern }))}
                  className="px-1.5 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] text-[11px]"
                >
                  <option value="lines">Line Grid</option>
                  <option value="dots">Dot Grid</option>
                  <option value="crosshairs">Crosshairs</option>
                  <option value="isometric">Isometric</option>
                </select>
                <span className="text-[11px] text-[var(--vm-text-muted)]">Cols</span>
                <input
                  type="number"
                  min={2}
                  max={24}
                  value={toolOptions.vectorGridCols}
                  onChange={(e) =>
                    setToolOptions((p) => ({ ...p, vectorGridCols: Math.max(2, Math.min(24, Number(e.target.value) || 6)) }))
                  }
                  className="w-11 px-1 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] font-mono-tabular text-center"
                />
                <span className="text-[11px] text-[var(--vm-text-muted)]">Rows</span>
                <input
                  type="number"
                  min={2}
                  max={24}
                  value={toolOptions.vectorGridRows}
                  onChange={(e) =>
                    setToolOptions((p) => ({ ...p, vectorGridRows: Math.max(2, Math.min(24, Number(e.target.value) || 6)) }))
                  }
                  className="w-11 px-1 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] font-mono-tabular text-center"
                />
                {(toolOptions.vectorGridPattern === 'dots' || toolOptions.vectorGridPattern === 'crosshairs') && (
                  <>
                    <span className="text-[11px] text-[var(--vm-text-muted)]">
                      {toolOptions.vectorGridPattern === 'dots' ? 'Dot R' : 'Tick'}
                    </span>
                    <input
                      type="number"
                      min={1}
                      max={28}
                      value={toolOptions.vectorGridDotRadius}
                      onChange={(e) =>
                        setToolOptions((p) => ({
                          ...p,
                          vectorGridDotRadius: Math.max(1, Math.min(28, Number(e.target.value) || 4)),
                        }))
                      }
                      className="w-11 px-1 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] font-mono-tabular text-center"
                    />
                  </>
                )}
                <label className="flex items-center gap-1 text-[11px] text-[var(--vm-text-secondary)] cursor-pointer whitespace-nowrap">
                  <input
                    type="checkbox"
                    checked={toolOptions.vectorGridIncludeBorder}
                    onChange={(e) => setToolOptions((p) => ({ ...p, vectorGridIncludeBorder: e.target.checked }))}
                  />
                  <span>Border</span>
                </label>
                <button
                  type="button"
                  onClick={() => onInsertVectorGrid?.()}
                  className="px-2 py-0.5 rounded bg-sky-600 hover:bg-sky-500 text-white text-[11px] font-medium whitespace-nowrap"
                >
                  Generate Grid
                </button>
              </div>
            )}

            {activeTool === 'perspective-grid' && (
              <div className="flex items-center gap-1 border-l border-[var(--vm-border)] pl-2">
                <span className="text-[11px] text-purple-300 whitespace-nowrap">Perspective:</span>
                <select
                  value={view.perspective?.mode ?? 'off'}
                  onChange={(e) =>
                    setView((v) => ({
                      ...v,
                      perspective: { ...(v.perspective ?? DEFAULT_PERSPECTIVE_SETTINGS), mode: e.target.value as PerspectiveMode },
                    }))
                  }
                  className="px-1.5 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] text-[11px]"
                >
                  <option value="off">Off</option>
                  <option value="1-point">1-Point</option>
                  <option value="2-point">2-Point</option>
                  <option value="3-point">3-Point</option>
                </select>
                <select
                  value={view.perspective?.activePlane ?? 'left'}
                  onChange={(e) =>
                    setView((v) => ({
                      ...v,
                      perspective: { ...(v.perspective ?? DEFAULT_PERSPECTIVE_SETTINGS), activePlane: e.target.value as PerspectivePlane },
                    }))
                  }
                  className="px-1.5 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] text-[11px]"
                >
                  <option value="left">Left Plane</option>
                  <option value="right">Right Plane</option>
                  <option value="horizontal">Floor Plane</option>
                  <option value="free">Free</option>
                </select>
                <select
                  value=""
                  onChange={(e) => {
                    const p = PERSPECTIVE_PRESETS.find((item) => item.id === e.target.value);
                    if (p) setView((v) => ({ ...v, perspective: { ...p.settings } }));
                  }}
                  className="px-1.5 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] text-[11px]"
                >
                  <option value="" disabled>
                    Grid Presets...
                  </option>
                  {PERSPECTIVE_PRESETS.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {activeTool === 'qr-code' && (
              <div className="flex items-center gap-1.5 border-l border-[var(--vm-border)] pl-2">
                <span className="text-[11px] text-sky-300 font-medium flex items-center gap-1 whitespace-nowrap">
                  <QrCode className="w-3.5 h-3.5" />
                  <span>QR Payload:</span>
                </span>
                <input
                  type="text"
                  value={toolOptions.qrText}
                  onChange={(e) => setToolOptions((p) => ({ ...p, qrText: e.target.value }))}
                  placeholder="https://vectormaster.studio"
                  className="w-40 px-2 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] text-[11px] font-mono-tabular focus:outline-none focus:border-sky-500"
                />
                <select
                  aria-label="QR Module Style"
                  value={toolOptions.qrStyle}
                  onChange={(e) => setToolOptions((p) => ({ ...p, qrStyle: e.target.value as QrModuleStyle }))}
                  className="px-1.5 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] text-[11px]"
                >
                  <option value="square">Square</option>
                  <option value="rounded">Rounded</option>
                  <option value="dots">Dots</option>
                </select>
                <select
                  aria-label="QR Error Correction"
                  value={toolOptions.qrEcc}
                  onChange={(e) => setToolOptions((p) => ({ ...p, qrEcc: e.target.value as QrErrorCorrectionLevel }))}
                  className="px-1.5 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] text-[11px] font-mono-tabular"
                >
                  <option value="L">ECC L</option>
                  <option value="M">ECC M</option>
                  <option value="Q">ECC Q</option>
                  <option value="H">ECC H</option>
                </select>
                <button
                  type="button"
                  onClick={() => onOpenQrModal?.()}
                  className="px-2 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] hover:border-sky-400 text-[11px] whitespace-nowrap"
                >
                  QR Studio...
                </button>
                <button
                  type="button"
                  onClick={() => onInsertQuickQr?.()}
                  className="px-2 py-0.5 rounded bg-sky-600 hover:bg-sky-500 text-white text-[11px] font-medium whitespace-nowrap"
                >
                  Insert QR
                </button>
              </div>
            )}

            {activeTool === 'magic-wand' && (
              <div className="flex items-center gap-1.5 border-l border-[var(--vm-border)] pl-2">
                <span className="text-[11px] text-sky-300 whitespace-nowrap">Tolerance:</span>
                <input
                  type="number"
                  min={0}
                  max={255}
                  value={toolOptions.magicWandTolerance}
                  onChange={(e) =>
                    setToolOptions((p) => ({
                      ...p,
                      magicWandTolerance: Math.max(0, Math.min(255, Number(e.target.value) || 0)),
                    }))
                  }
                  className="w-12 px-1 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] font-mono-tabular text-center"
                />
                <label className="flex items-center gap-1 text-[11px] text-[var(--vm-text-secondary)] cursor-pointer whitespace-nowrap">
                  <input
                    type="checkbox"
                    checked={toolOptions.magicWandMatchStroke}
                    onChange={(e) => setToolOptions((p) => ({ ...p, magicWandMatchStroke: e.target.checked }))}
                  />
                  <span>Match Stroke</span>
                </label>
              </div>
            )}

            {(activeTool === 'symbol' || isSymbolismTool(activeTool)) && (
              <div className="flex items-center gap-1.5 border-l border-[var(--vm-border)] pl-2">
                <span className="text-[11px] text-sky-300 whitespace-nowrap">
                  {activeTool === 'symbol' ? 'Stamp:' : 'Symbol Brush:'}
                </span>
                <select
                  value={toolOptions.symbolPreset}
                  onChange={(e) => setToolOptions((p) => ({ ...p, symbolPreset: e.target.value as SymbolStampPreset }))}
                  className="px-1.5 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] text-[11px]"
                >
                  <option value="star">Star</option>
                  <option value="sparkle">Sparkle</option>
                  <option value="heart">Heart</option>
                  <option value="badge">Badge</option>
                  <option value="hexagon">Hexagon</option>
                  <option value="bolt">Lightning</option>
                </select>
                <span className="text-[11px] text-[var(--vm-text-muted)]">Size:</span>
                <input
                  type="number"
                  min={16}
                  max={200}
                  value={toolOptions.symbolSize}
                  onChange={(e) =>
                    setToolOptions((p) => ({ ...p, symbolSize: Math.max(16, Math.min(200, Number(e.target.value) || 44)) }))
                  }
                  className="w-12 px-1 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] font-mono-tabular text-center"
                />
                {isSymbolismTool(activeTool) && (
                  <>
                    <span className="text-[11px] text-[var(--vm-text-muted)]">Brush R:</span>
                    <input
                      type="number"
                      min={16}
                      max={180}
                      value={toolOptions.liquifyRadius}
                      onChange={(e) =>
                        setToolOptions((p) => ({ ...p, liquifyRadius: Math.max(16, Math.min(180, Number(e.target.value) || 64)) }))
                      }
                      className="w-12 px-1 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] font-mono-tabular text-center"
                    />
                  </>
                )}
              </div>
            )}

            {isGraphTool(activeTool) && (() => {
              const activeChartType =
                activeTool === 'graph'
                  ? toolOptions.graphType
                  : (TOOL_ID_TO_GRAPH_TYPE[activeTool] ?? toolOptions.graphType);
              return (
                <div className="flex items-center gap-1.5 border-l border-[var(--vm-border)] pl-2">
                  <span className="text-[11px] text-sky-300 whitespace-nowrap">Chart:</span>
                  <select
                    value={activeChartType}
                    onChange={(e) => {
                      setToolOptions((p) => ({ ...p, graphType: e.target.value as GraphChartType }));
                      if (activeTool !== 'graph') onSelectTool('graph');
                    }}
                    className="px-1.5 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] text-[11px]"
                  >
                    <option value="column">Column Chart</option>
                    <option value="stacked-column">Stacked Column</option>
                    <option value="h-bar">Horizontal Bar</option>
                    <option value="h-stacked-bar">Horizontal Stacked</option>
                    <option value="bar">Bar Chart (Vertical)</option>
                    <option value="stacked-bar">Stacked Bar (Vertical)</option>
                    <option value="line">Line Chart</option>
                    <option value="area">Area Chart</option>
                    <option value="donut">Donut Chart</option>
                    <option value="pie">Pie Chart</option>
                    <option value="scatter">Scatter Plot</option>
                    <option value="radar">Radar Chart</option>
                  </select>
                  <span className="text-[11px] text-[var(--vm-text-muted)]">Data:</span>
                  <input
                    type="text"
                    value={toolOptions.graphValues}
                    onChange={(e) => setToolOptions((p) => ({ ...p, graphValues: e.target.value }))}
                    placeholder="42, 72, 56, 94"
                    className="w-36 px-1.5 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] font-mono-tabular text-[11px]"
                  />
                </div>
              );
            })()}

            {(activeTool === 'liquify' || isLiquifyVariantTool(activeTool)) && (() => {
              const resolvedMode = TOOL_ID_TO_LIQUIFY_MODE[activeTool] ?? toolOptions.liquifyMode;
              return (
                <div className="flex items-center gap-1.5 border-l border-[var(--vm-border)] pl-2">
                  <span className="text-[11px] text-sky-300 whitespace-nowrap capitalize">
                    {activeTool === 'liquify' ? 'Liquify:' : `${resolvedMode}:`}
                  </span>
                  {activeTool === 'liquify' && (
                    <select
                      aria-label="Liquify Brush Mode"
                      value={toolOptions.liquifyMode}
                      onChange={(e) => setToolOptions((p) => ({ ...p, liquifyMode: e.target.value as LiquifyMode }))}
                      className="px-1.5 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] text-[11px]"
                    >
                      <option value="warp">Warp</option>
                      <option value="twirl">Twirl</option>
                      <option value="pucker">Pucker</option>
                      <option value="bloat">Bloat</option>
                      <option value="scallop">Scallop</option>
                      <option value="crystallize">Crystallize</option>
                      <option value="wrinkle">Wrinkle</option>
                    </select>
                  )}
                  <span className="text-[11px] text-[var(--vm-text-muted)]">Radius</span>
                  <input
                    type="number"
                    min={16}
                    max={180}
                    value={toolOptions.liquifyRadius}
                    onChange={(e) =>
                      setToolOptions((p) => ({ ...p, liquifyRadius: Math.max(16, Math.min(180, Number(e.target.value) || 64)) }))
                    }
                    className="w-12 px-1 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] font-mono-tabular text-center"
                  />
                  <span className="text-[11px] text-[var(--vm-text-muted)]">Power</span>
                  <input
                    type="number"
                    min={0.1}
                    max={1}
                    step={0.1}
                    value={toolOptions.liquifyStrength}
                    onChange={(e) =>
                      setToolOptions((p) => ({
                        ...p,
                        liquifyStrength: Math.max(0.1, Math.min(1, Number(e.target.value) || 0.45)),
                      }))
                    }
                    className="w-12 px-1 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] font-mono-tabular text-center"
                  />
                </div>
              );
            })()}

            {activeTool === 'objects-on-path' && (
              <div className="flex items-center gap-1.5 border-l border-[var(--vm-border)] pl-2 text-[10px] text-[var(--vm-text-secondary)]">
                <span className="text-sky-300 font-medium whitespace-nowrap">Objects on Path:</span>
                <span className="whitespace-nowrap">Select objects, then click target path (Shift keeps upright)</span>
              </div>
            )}

            {activeTool === 'free-distort' && (
              <div className="flex items-center gap-1 border-l border-[var(--vm-border)] pl-2">
                <span className="text-[11px] text-fuchsia-300 whitespace-nowrap">Free Distort:</span>
                {(
                  [
                    ['taper-top', 'Taper Top'],
                    ['taper-bottom', 'Taper Bot'],
                    ['tilt-left', 'Tilt L'],
                    ['tilt-right', 'Tilt R'],
                    ['keystone', 'Keystone'],
                  ] as Array<[FreeDistortPresetId, string]>
                ).map(([presetId, label]) => (
                  <button
                    key={presetId}
                    type="button"
                    disabled={!hasSelection || !onApplyFreeDistortPreset}
                    onClick={() => onApplyFreeDistortPreset?.(presetId)}
                    className="px-1.5 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] hover:border-fuchsia-400 text-[10px] disabled:opacity-40 whitespace-nowrap"
                  >
                    {label}
                  </button>
                ))}
                {onResetFreeDistort && selectedObjects.some((o) => Boolean(o.freeDistort)) && (
                  <button
                    type="button"
                    onClick={onResetFreeDistort}
                    className="px-1.5 py-0.5 rounded bg-rose-500/15 border border-rose-500/40 hover:bg-rose-500/25 text-rose-300 text-[10px] whitespace-nowrap"
                  >
                    Reset
                  </button>
                )}
              </div>
            )}

            {selectedObjects.length === 1 && firstSel && !firstSel.locked && onUpdateSelectedObjects && (
              <>
                {firstSel.type === 'rect' && (
                  <label className="flex items-center gap-1 border-l border-[var(--vm-border)] pl-2 text-[var(--vm-text-secondary)]">
                    <span className="text-[11px] text-sky-300 whitespace-nowrap">Corner R:</span>
                    <input
                      type="number"
                      min={0}
                      max={Math.max(0, Math.round(Math.min(firstSel.width, firstSel.height) / 2))}
                      value={Math.round(firstSel.rx || 0)}
                      onChange={(e) => {
                        const maxR = Math.max(0, Math.round(Math.min(firstSel.width, firstSel.height) / 2));
                        const v = Math.max(0, Math.min(maxR, Number(e.target.value) || 0));
                        onUpdateSelectedObjects({ rx: v, ry: v }, 'Set Corner Radius');
                      }}
                      className="w-12 px-1 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] font-mono-tabular text-center"
                    />
                  </label>
                )}
                {firstSel.type === 'polygon' && (
                  <label className="flex items-center gap-1 border-l border-[var(--vm-border)] pl-2 text-[var(--vm-text-secondary)]">
                    <span className="text-[11px] text-emerald-300 whitespace-nowrap">Live Sides:</span>
                    <input
                      type="number"
                      min={3}
                      max={24}
                      value={firstSel.sides || 6}
                      onChange={(e) =>
                        onUpdateSelectedObjects(
                          { sides: Math.max(3, Math.min(24, Number(e.target.value) || 6)) },
                          'Set Polygon Sides'
                        )
                      }
                      className="w-11 px-1 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] font-mono-tabular text-center"
                    />
                  </label>
                )}
                {firstSel.type === 'star' && (
                  <div className="flex items-center gap-1.5 border-l border-[var(--vm-border)] pl-2 text-[var(--vm-text-secondary)]">
                    <span className="text-[11px] text-emerald-300 whitespace-nowrap">Pts:</span>
                    <input
                      type="number"
                      min={3}
                      max={32}
                      value={firstSel.spikes || 5}
                      onChange={(e) =>
                        onUpdateSelectedObjects(
                          { spikes: Math.max(3, Math.min(32, Number(e.target.value) || 5)) },
                          'Set Star Points'
                        )
                      }
                      className="w-11 px-1 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] font-mono-tabular text-center"
                    />
                    <span className="text-[11px] text-amber-300 whitespace-nowrap">Inner%:</span>
                    <input
                      type="number"
                      min={12}
                      max={92}
                      value={Math.round((firstSel.innerRadiusRatio ?? 0.45) * 100)}
                      onChange={(e) => {
                        const pct = Math.max(12, Math.min(92, Number(e.target.value) || 45));
                        onUpdateSelectedObjects({ innerRadiusRatio: Number((pct / 100).toFixed(2)) }, 'Set Star Inner Radius');
                      }}
                      className="w-12 px-1 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] font-mono-tabular text-center"
                    />
                  </div>
                )}
                {firstSel.type === 'group' && firstSel.repeatMode === 'radial' && (
                  <div className="flex items-center gap-1.5 border-l border-[var(--vm-border)] pl-2 text-[var(--vm-text-secondary)]">
                    <span className="text-[11px] text-violet-300 whitespace-nowrap">Repeat R:</span>
                    <input
                      type="number"
                      min={16}
                      max={600}
                      value={Math.round(firstSel.repeatRadius ?? 80)}
                      onChange={(e) =>
                        onUpdateSelectedObjects(
                          { repeatRadius: Math.max(16, Math.min(600, Number(e.target.value) || 80)) },
                          'Set Radial Repeat Radius'
                        )
                      }
                      className="w-12 px-1 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] font-mono-tabular text-center"
                    />
                    <span className="text-[11px] text-violet-300 whitespace-nowrap">Count:</span>
                    <input
                      type="number"
                      min={2}
                      max={48}
                      value={firstSel.repeatCount ?? 8}
                      onChange={(e) =>
                        onUpdateSelectedObjects(
                          { repeatCount: Math.max(2, Math.min(48, Number(e.target.value) || 8)) },
                          'Set Radial Repeat Count'
                        )
                      }
                      className="w-11 px-1 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] font-mono-tabular text-center"
                    />
                  </div>
                )}
                {firstSel.type === 'group' && firstSel.graphData && onUpdateGraphData && (
                  <div className="flex items-center gap-1.5 border-l border-[var(--vm-border)] pl-2 text-[var(--vm-text-secondary)]">
                    <span className="text-[11px] text-amber-300 whitespace-nowrap">Live Chart:</span>
                    <select
                      value={firstSel.graphData.chartType}
                      onChange={(e) =>
                        onUpdateGraphData(
                          firstSel.id,
                          e.target.value as GraphChartType,
                          firstSel.graphData?.values.join(', ') ?? '42, 72, 56, 94'
                        )
                      }
                      className="px-1 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] text-[10px]"
                    >
                      <option value="column">Column</option>
                      <option value="stacked-column">Stacked Col</option>
                      <option value="bar">Bar</option>
                      <option value="stacked-bar">Stacked Bar</option>
                      <option value="h-bar">H-Bar</option>
                      <option value="line">Line</option>
                      <option value="area">Area</option>
                      <option value="pie">Pie</option>
                      <option value="donut">Donut</option>
                      <option value="scatter">Scatter</option>
                      <option value="radar">Radar</option>
                    </select>
                    <input
                      type="text"
                      defaultValue={firstSel.graphData.values.join(', ')}
                      key={`gval_${firstSel.id}_${firstSel.graphData.values.join('_')}`}
                      onBlur={(e) =>
                        onUpdateGraphData(firstSel.id, firstSel.graphData!.chartType, e.target.value)
                      }
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          onUpdateGraphData(firstSel.id, firstSel.graphData!.chartType, (e.target as HTMLInputElement).value);
                        }
                      }}
                      title="Edit comma-separated numbers and press Enter to update chart live"
                      className="w-28 px-1.5 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] font-mono-tabular text-[10px]"
                    />
                  </div>
                )}
              </>
            )}

            {activeTool === 'dimension' && (
              <div className="flex items-center gap-1.5 border-l border-[var(--vm-border)] pl-2 text-[10px] text-[var(--vm-text-secondary)]">
                <span className="text-sky-300 font-medium whitespace-nowrap">Dimension ({doc.units}):</span>
                <span className="whitespace-nowrap">Drag between points or objects to measure with live callout</span>
              </div>
            )}

            {activeTool === 'blend' && (
              <label className="flex items-center gap-1.5 border-l border-[var(--vm-border)] pl-2 text-[var(--vm-text-secondary)]">
                <span className="text-[11px] text-sky-300 whitespace-nowrap">Blend Steps:</span>
                <input
                  type="number"
                  min={1}
                  max={24}
                  value={toolOptions.blendSteps}
                  onChange={(e) =>
                    setToolOptions((p) => ({ ...p, blendSteps: Math.max(1, Math.min(24, Number(e.target.value) || 6)) }))
                  }
                  className="w-12 px-1 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] font-mono-tabular text-center"
                />
              </label>
            )}

            {activeTool === 'paintbrush' && (
              <label className="flex items-center gap-1.5 border-l border-[var(--vm-border)] pl-2 text-[var(--vm-text-secondary)]">
                <span className="text-[11px] text-sky-300 whitespace-nowrap">Taper:</span>
                <select
                  value={toolOptions.brushTaper}
                  onChange={(e) =>
                    setToolOptions((p) => ({
                      ...p,
                      brushTaper: e.target.value as ToolOptions['brushTaper'],
                    }))
                  }
                  className="px-1.5 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] text-[11px]"
                >
                  <option value="none">Uniform</option>
                  <option value="taper-both">Taper Ends</option>
                  <option value="calligraphic">Calligraphic</option>
                </select>
              </label>
            )}

            {activeTool === 'mesh' && (
              <div className="flex items-center gap-1 border-l border-[var(--vm-border)] pl-2">
                <span className="text-[11px] text-sky-300 whitespace-nowrap">Mesh Grid:</span>
                {([2, 3, 4] as const).map((sz) => (
                  <button
                    key={sz}
                    type="button"
                    onClick={() => setToolOptions((p) => ({ ...p, meshGridSize: sz }))}
                    className={`px-1.5 py-0.5 rounded border text-[10px] font-mono-tabular ${
                      toolOptions.meshGridSize === sz
                        ? 'bg-sky-500/20 border-sky-400 text-sky-300'
                        : 'bg-[var(--vm-bg-app)] border-[var(--vm-border)] text-[var(--vm-text-secondary)]'
                    }`}
                  >
                    {sz}×{sz}
                  </button>
                ))}
              </div>
            )}

            {activeTool === 'gradient' && (
              <div className="flex items-center gap-1.5 border-l border-[var(--vm-border)] pl-2">
                <span className="text-[11px] text-amber-300 whitespace-nowrap">Gradient:</span>
                <select
                  aria-label="Gradient Preset"
                  value=""
                  disabled={!hasSelection}
                  onChange={(e) => {
                    if (e.target.value) onAction(`prop:gradient:apply:${e.target.value}`);
                  }}
                  className="px-1.5 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] text-[11px] disabled:opacity-40 max-w-[135px]"
                >
                  <option value="" disabled>Apply Preset...</option>
                  {GRADIENT_PRESETS.map((gp) => (
                    <option key={gp.id} value={gp.id}>{gp.name}</option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={!hasSelection}
                  onClick={() => onAction('prop:gradient:toggle-type')}
                  className="px-1.5 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] hover:border-amber-400 text-[10px] disabled:opacity-40 whitespace-nowrap"
                >
                  Linear / Radial
                </button>
                <button
                  type="button"
                  disabled={!hasSelection}
                  onClick={() => onAction('prop:gradient:reverse')}
                  className="px-1.5 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] hover:border-amber-400 text-[10px] disabled:opacity-40 whitespace-nowrap"
                >
                  Reverse
                </button>
              </div>
            )}

            {(activeTool === 'rotate' || activeTool === 'scale' || activeTool === 'shear' || activeTool === 'reflect') && (
              <div className="flex items-center gap-1 border-l border-[var(--vm-border)] pl-2">
                <span className="text-[11px] text-sky-300 whitespace-nowrap">Quick Transform:</span>
                {activeTool === 'rotate' && (
                  <>
                    <button type="button" disabled={!hasSelection} onClick={() => onAction('obj:rotate-ccw')} className="px-1.5 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] hover:border-sky-400 text-[10px] disabled:opacity-40 whitespace-nowrap">-90°</button>
                    <button type="button" disabled={!hasSelection} onClick={() => onAction('obj:rotate-45')} className="px-1.5 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] hover:border-sky-400 text-[10px] disabled:opacity-40 whitespace-nowrap">+45°</button>
                    <button type="button" disabled={!hasSelection} onClick={() => onAction('obj:rotate-cw')} className="px-1.5 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] hover:border-sky-400 text-[10px] disabled:opacity-40 whitespace-nowrap">+90°</button>
                  </>
                )}
                {activeTool === 'scale' && (
                  <>
                    <button type="button" disabled={!hasSelection} onClick={() => onAction('obj:scale:0.5')} className="px-1.5 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] hover:border-sky-400 text-[10px] disabled:opacity-40 whitespace-nowrap">50%</button>
                    <button type="button" disabled={!hasSelection} onClick={() => onAction('obj:scale:0.8')} className="px-1.5 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] hover:border-sky-400 text-[10px] disabled:opacity-40 whitespace-nowrap">80%</button>
                    <button type="button" disabled={!hasSelection} onClick={() => onAction('obj:scale:1.25')} className="px-1.5 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] hover:border-sky-400 text-[10px] disabled:opacity-40 whitespace-nowrap">125%</button>
                    <button type="button" disabled={!hasSelection} onClick={() => onAction('obj:scale:2')} className="px-1.5 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] hover:border-sky-400 text-[10px] disabled:opacity-40 whitespace-nowrap">200%</button>
                  </>
                )}
                {activeTool === 'shear' && (
                  <button type="button" disabled={!hasSelection} onClick={() => onAction('obj:reset-skew')} className="px-1.5 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] hover:border-sky-400 text-[10px] disabled:opacity-40 whitespace-nowrap">Reset Skew</button>
                )}
                {activeTool === 'reflect' && (
                  <>
                    <button type="button" disabled={!hasSelection} onClick={() => onAction('obj:flip-h')} className="px-1.5 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] hover:border-sky-400 text-[10px] disabled:opacity-40 whitespace-nowrap">Flip Horizontal</button>
                    <button type="button" disabled={!hasSelection} onClick={() => onAction('obj:flip-v')} className="px-1.5 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] hover:border-sky-400 text-[10px] disabled:opacity-40 whitespace-nowrap">Flip Vertical</button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => onAction(`tool:dialog:transform:${activeTool}`)}
                  title="Open exact numeric transform dialog (Move / Rotate / Scale / Reflect / Shear)"
                  className="px-1.5 py-0.5 rounded bg-sky-600/20 border border-sky-500/50 hover:bg-sky-600/35 text-sky-300 text-[10px] font-medium whitespace-nowrap"
                >
                  Numeric…
                </button>
              </div>
            )}

            {activeTool === 'artboard' && (
              <div className="flex items-center gap-1.5 border-l border-[var(--vm-border)] pl-2">
                <span className="text-[11px] text-sky-300 whitespace-nowrap">Artboard:</span>
                <button
                  type="button"
                  onClick={() => onAction('artboard:add:1080:1080:Square')}
                  className="px-1.5 py-0.5 rounded bg-sky-600 hover:bg-sky-500 text-white text-[10px] whitespace-nowrap"
                >
                  + New Square
                </button>
                <button
                  type="button"
                  onClick={() => onAction('artboard:add:1920:1080:16x9')}
                  className="px-1.5 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] hover:border-sky-400 text-[10px] whitespace-nowrap"
                >
                  + 1920×1080
                </button>
                <button
                  type="button"
                  onClick={() => onAction('artboard:add:794:1123:A4')}
                  className="px-1.5 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] hover:border-sky-400 text-[10px] whitespace-nowrap"
                >
                  + A4
                </button>
                {doc.artboards.length > 1 && (
                  <button
                    type="button"
                    onClick={() => onAction('artboard:delete')}
                    className="px-1.5 py-0.5 rounded bg-rose-500/15 border border-rose-500/40 text-rose-300 hover:bg-rose-500/25 text-[10px] whitespace-nowrap"
                  >
                    Delete Active
                  </button>
                )}
              </div>
            )}

            {activeTool === 'width' && (
              <div className="flex items-center gap-1 border-l border-[var(--vm-border)] pl-2">
                <span className="text-[11px] text-sky-300 whitespace-nowrap">Width Profile:</span>
                <button type="button" disabled={!hasSelection} onClick={() => onAction('prop:widthProfile:reset')} className="px-1.5 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] hover:border-sky-400 text-[10px] disabled:opacity-40 whitespace-nowrap">Uniform</button>
                <button type="button" disabled={!hasSelection} onClick={() => onAction('prop:widthProfile:taper')} className="px-1.5 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] hover:border-sky-400 text-[10px] disabled:opacity-40 whitespace-nowrap">Taper Ends</button>
                <button type="button" disabled={!hasSelection} onClick={() => onAction('prop:widthProfile:calligraphic')} className="px-1.5 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] hover:border-sky-400 text-[10px] disabled:opacity-40 whitespace-nowrap">Calligraphic</button>
              </div>
            )}

            {(activeTool === 'zoom' || activeTool === 'hand') && (
              <div className="flex items-center gap-1 border-l border-[var(--vm-border)] pl-2">
                <span className="text-[11px] text-sky-300 whitespace-nowrap">Navigate:</span>
                <button type="button" onClick={() => onAction('view:zoom-out')} className="px-1.5 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] hover:border-sky-400 text-[10px] whitespace-nowrap">Zoom Out</button>
                <button type="button" onClick={() => onAction('view:actual')} className="px-1.5 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] hover:border-sky-400 text-[10px] font-mono-tabular whitespace-nowrap">100%</button>
                <button type="button" onClick={() => onAction('view:fit')} className="px-1.5 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] hover:border-sky-400 text-[10px] whitespace-nowrap">Fit</button>
                <button type="button" onClick={() => onAction('view:zoom-in')} className="px-1.5 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] hover:border-sky-400 text-[10px] whitespace-nowrap">Zoom In</button>
              </div>
            )}

            {activeTool === 'shape-builder' && (
              <div className="flex items-center gap-1.5 border-l border-[var(--vm-border)] pl-2 text-[10px]">
                <span className="text-sky-400 font-medium whitespace-nowrap">Shape Builder:</span>
                {(
                  [
                    ['merge', 'Merge'],
                    ['subtract', 'Erase'],
                    ['extract', 'Extract'],
                  ] as const
                ).map(([m, label]) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setToolOptions((p) => ({ ...p, shapeBuilderMode: m }))}
                    className={`px-1.5 py-0.5 rounded border whitespace-nowrap transition-colors ${
                      toolOptions.shapeBuilderMode === m
                        ? m === 'subtract'
                          ? 'bg-rose-500/20 border-rose-400 text-rose-300 font-medium'
                          : m === 'extract'
                            ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300 font-medium'
                            : 'bg-sky-500/20 border-sky-400 text-sky-300 font-medium'
                        : 'bg-[var(--vm-bg-app)] border-[var(--vm-border)] text-[var(--vm-text-secondary)]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
                <label className="flex items-center gap-1 text-[var(--vm-text-secondary)] cursor-pointer whitespace-nowrap">
                  <input
                    type="checkbox"
                    checked={toolOptions.shapeBuilderUseFill}
                    onChange={(e) => setToolOptions((p) => ({ ...p, shapeBuilderUseFill: e.target.checked }))}
                  />
                  <span>Apply Fill</span>
                </label>
                <button
                  type="button"
                  disabled={!multiSelection}
                  onClick={() => onAction('pathfinder:divide')}
                  className="px-1.5 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] hover:border-sky-400 disabled:opacity-40 whitespace-nowrap"
                  title="Split all overlapping regions into independent shapes"
                >
                  Divide All
                </button>
                <button
                  type="button"
                  disabled={!multiSelection}
                  onClick={() => onAction('pathfinder:unite')}
                  className="px-1.5 py-0.5 rounded bg-sky-600/20 border border-sky-500/50 hover:bg-sky-600/35 text-sky-300 disabled:opacity-40 whitespace-nowrap"
                >
                  Unite All
                </button>
                <span className="hidden 2xl:inline text-[var(--vm-text-muted)] whitespace-nowrap">
                  Drag across slices · Alt = Erase
                </span>
              </div>
            )}

            {/* Selected Object Contextual Controls: Line / Rect / Polygon / Star */}
            {hasSelection && selectedObjects.length === 1 && firstSel?.type === 'line' && (() => {
              const lm = getLineMetrics(firstSel);
              return (
                <div className="flex items-center gap-1.5 border-l border-[var(--vm-border)] pl-2">
                  <span className="text-[10px] text-sky-400 font-medium whitespace-nowrap">Line:</span>
                  <label className="flex items-center gap-0.5 text-[10px] text-[var(--vm-text-muted)]">
                    <span>Len</span>
                    <input
                      type="number"
                      min={1}
                      value={lm.length}
                      onChange={(e) => onAction(`prop:lineLen:${Math.max(1, Number(e.target.value) || 1)}`)}
                      className="w-12 px-1 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] font-mono-tabular text-center text-[11px] text-[var(--vm-text-primary)]"
                    />
                  </label>
                  <label className="flex items-center gap-0.5 text-[10px] text-[var(--vm-text-muted)]">
                    <span>∠</span>
                    <input
                      type="number"
                      value={lm.angleDeg}
                      onChange={(e) => onAction(`prop:lineAngle:${Number(e.target.value) || 0}`)}
                      className="w-11 px-1 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] font-mono-tabular text-center text-[11px] text-[var(--vm-text-primary)]"
                    />
                  </label>
                  <select
                    aria-label="Start Arrow"
                    value={firstSel.stroke.startArrow ?? 'none'}
                    onChange={(e) => onAction(`prop:startArrow:${e.target.value}`)}
                    className="px-1 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] text-[10px]"
                    title="Start Arrowhead"
                  >
                    <option value="none">Start: None</option>
                    <option value="arrow">Start: Arrow</option>
                    <option value="circle">Start: Dot</option>
                    <option value="diamond">Start: Diamond</option>
                  </select>
                  <select
                    aria-label="End Arrow"
                    value={firstSel.stroke.endArrow ?? 'none'}
                    onChange={(e) => onAction(`prop:endArrow:${e.target.value}`)}
                    className="px-1 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] text-[10px]"
                    title="End Arrowhead"
                  >
                    <option value="none">End: None</option>
                    <option value="arrow">End: Arrow</option>
                    <option value="circle">End: Dot</option>
                    <option value="diamond">End: Diamond</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => onAction('prop:lineSwap')}
                    className="px-1.5 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] hover:border-sky-400 text-[10px] whitespace-nowrap"
                    title="Swap Line Start & End"
                  >
                    Swap
                  </button>
                </div>
              );
            })()}

            {hasSelection && selectedObjects.length === 1 && firstSel?.type === 'rect' && (
              <label className="flex items-center gap-1 border-l border-[var(--vm-border)] pl-2 text-[10px] text-[var(--vm-text-muted)]">
                <span className="text-sky-400 font-medium whitespace-nowrap">Radius:</span>
                <input
                  type="number"
                  min={0}
                  max={250}
                  value={Math.round(firstSel.rx ?? 0)}
                  onChange={(e) => onAction(`prop:rectRadius:${Math.max(0, Number(e.target.value) || 0)}`)}
                  className="w-11 px-1 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] font-mono-tabular text-center text-[11px] text-[var(--vm-text-primary)]"
                />
              </label>
            )}

            {hasSelection && selectedObjects.length === 1 && firstSel?.type === 'polygon' && (
              <label className="flex items-center gap-1 border-l border-[var(--vm-border)] pl-2 text-[10px] text-[var(--vm-text-muted)]">
                <span className="text-sky-400 font-medium whitespace-nowrap">Sides:</span>
                <input
                  type="number"
                  min={3}
                  max={24}
                  value={firstSel.sides ?? 6}
                  onChange={(e) => onAction(`prop:polySides:${Math.max(3, Math.min(24, Number(e.target.value) || 6))}`)}
                  className="w-11 px-1 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] font-mono-tabular text-center text-[11px] text-[var(--vm-text-primary)]"
                />
              </label>
            )}

            {hasSelection && selectedObjects.length === 1 && firstSel?.type === 'star' && (
              <div className="flex items-center gap-1.5 border-l border-[var(--vm-border)] pl-2 text-[10px] text-[var(--vm-text-muted)]">
                <span className="text-sky-400 font-medium whitespace-nowrap">Star:</span>
                <label className="flex items-center gap-0.5">
                  <span>Pts</span>
                  <input
                    type="number"
                    min={3}
                    max={24}
                    value={firstSel.spikes ?? 5}
                    onChange={(e) => onAction(`prop:starSpikes:${Math.max(3, Math.min(24, Number(e.target.value) || 5))}`)}
                    className="w-10 px-1 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] font-mono-tabular text-center text-[11px] text-[var(--vm-text-primary)]"
                  />
                </label>
                <label className="flex items-center gap-0.5">
                  <span>In%</span>
                  <input
                    type="number"
                    min={15}
                    max={90}
                    value={Math.round((firstSel.innerRadiusRatio ?? 0.45) * 100)}
                    onChange={(e) => onAction(`prop:starInner:${Math.max(15, Math.min(90, Number(e.target.value) || 45))}`)}
                    className="w-11 px-1 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] font-mono-tabular text-center text-[11px] text-[var(--vm-text-primary)]"
                  />
                </label>
              </div>
            )}

            {activeTool === 'eyedropper' && (
              <div className="flex items-center gap-1.5 border-l border-[var(--vm-border)] pl-2 text-[10px] text-[var(--vm-text-secondary)]">
                <span className="text-sky-300 font-medium whitespace-nowrap">Eyedropper:</span>
                <span className="whitespace-nowrap">Click to sample style · Alt+Click to apply defaults</span>
              </div>
            )}

            {(activeTool === 'pen' || activeTool === 'curvature') && (
              <div className="flex items-center gap-1.5 border-l border-[var(--vm-border)] pl-2 text-[10px] text-[var(--vm-text-secondary)]">
                <span className="text-sky-300 font-medium whitespace-nowrap">{activeTool === 'pen' ? 'Pen:' : 'Curvature:'}</span>
                <span className="whitespace-nowrap">Click or drag points · Double-click or Enter to finish</span>
              </div>
            )}

            {(activeTool === 'text' || activeTool === 'vertical-text' || activeTool === 'area-type') && (
              <div className="flex items-center gap-1.5 border-l border-[var(--vm-border)] pl-2 text-[10px] text-[var(--vm-text-secondary)]">
                <span className="text-sky-300 font-medium whitespace-nowrap">Type:</span>
                <span className="whitespace-nowrap">Click to type · Drag for Area box · Click right circle for Point/Area</span>
              </div>
            )}

            {activeTool === 'type-on-path' && firstSel?.type === 'text' && firstSel.textOnPathData && (
              <label className="flex items-center gap-1 border-l border-[var(--vm-border)] pl-2 text-[var(--vm-text-secondary)]">
                <span className="text-[11px] text-amber-300 whitespace-nowrap">Path Offset:</span>
                <input
                  type="number"
                  min={0}
                  max={85}
                  value={firstSel.textPathStartOffset ?? 5}
                  onChange={(e) => onAction(`prop:textPathStartOffset:${Math.max(0, Math.min(85, Number(e.target.value) || 0))}`)}
                  className="w-12 px-1 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] font-mono-tabular text-center"
                />
                <span className="text-[10px] text-[var(--vm-text-muted)]">%</span>
              </label>
            )}

            {firstSel?.type === 'text' && (
              <div className="flex items-center gap-1 border-l border-[var(--vm-border)] pl-2">
                <select
                  value={firstSel.fontFamily ?? 'Plus Jakarta Sans'}
                  onChange={(e) => onAction(`prop:fontFamily:${e.target.value}`)}
                  className="px-1.5 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] text-[11px] max-w-[125px]"
                >
                  {AVAILABLE_FONTS.map((f) => (
                    <option key={f} value={f}>{f}</option>
                  ))}
                </select>
                <input
                  type="number"
                  min={6}
                  max={400}
                  value={firstSel.fontSize ?? 24}
                  onChange={(e) => onAction(`prop:fontSize:${Math.max(6, Number(e.target.value) || 24)}`)}
                  className="w-12 px-1 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] font-mono-tabular text-center"
                />
                <button
                  type="button"
                  onClick={() => onAction('type:bold')}
                  title="Bold"
                  className={`p-1 rounded ${Number(firstSel.fontWeight ?? 400) >= 700 ? 'bg-sky-500/20 text-sky-400' : 'hover:bg-[var(--vm-bg-elevated)] text-[var(--vm-text-secondary)]'}`}
                >
                  <Bold className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onAction('prop:italic')}
                  title="Italic"
                  className={`p-1 rounded ${firstSel.fontStyle === 'italic' ? 'bg-sky-500/20 text-sky-400' : 'hover:bg-[var(--vm-bg-elevated)] text-[var(--vm-text-secondary)]'}`}
                >
                  <Italic className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onAction('prop:underline')}
                  title="Underline"
                  className={`p-1 rounded ${firstSel.textDecoration === 'underline' ? 'bg-sky-500/20 text-sky-400' : 'hover:bg-[var(--vm-bg-elevated)] text-[var(--vm-text-secondary)]'}`}
                >
                  <Underline className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onAction('prop:textCase')}
                  title="Cycle Case (lower / Title / UPPER)"
                  className="px-1.5 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] hover:border-sky-400 text-[10px] font-medium whitespace-nowrap"
                >
                  Aa
                </button>
                <button
                  type="button"
                  onClick={() => onAction('type:align-left')}
                  title="Align Text Left"
                  className={`p-1 rounded ${(firstSel.textAlign ?? 'left') === 'left' ? 'bg-sky-500/20 text-sky-400' : 'hover:bg-[var(--vm-bg-elevated)] text-[var(--vm-text-secondary)]'}`}
                >
                  <AlignLeft className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onAction('type:align-center')}
                  title="Align Text Center"
                  className={`p-1 rounded ${firstSel.textAlign === 'center' ? 'bg-sky-500/20 text-sky-400' : 'hover:bg-[var(--vm-bg-elevated)] text-[var(--vm-text-secondary)]'}`}
                >
                  <AlignCenter className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onAction('type:align-right')}
                  title="Align Text Right"
                  className={`p-1 rounded ${firstSel.textAlign === 'right' ? 'bg-sky-500/20 text-sky-400' : 'hover:bg-[var(--vm-bg-elevated)] text-[var(--vm-text-secondary)]'}`}
                >
                  <AlignRight className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onAction('prop:toggleTextMode')}
                  title="Switch between Point Type and Area Type"
                  className="px-1.5 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] hover:border-sky-400 text-[10px] whitespace-nowrap"
                >
                  {firstSel.textBoxMode === 'area' ? 'Area' : 'Point'}
                </button>
                <button
                  type="button"
                  onClick={() => onAction('obj:expand')}
                  title="Convert Text to Editable Outlines"
                  className="px-1.5 py-0.5 rounded-xs bg-[var(--vm-bg-app)] border border-[var(--vm-border)] hover:border-sky-400 text-[10px] whitespace-nowrap"
                >
                  Outlines
                </button>
              </div>
            )}

            {SHAPE_DIALOG_LABELS[activeTool] && (
              <button
                type="button"
                onClick={() => onAction(`tool:dialog:shape:${activeTool}`)}
                title={`Create ${SHAPE_DIALOG_LABELS[activeTool]} with exact numeric dimensions`}
                className="px-1.5 py-0.5 rounded bg-sky-600/20 border border-sky-500/50 hover:bg-sky-600/35 text-sky-300 text-[10px] font-medium whitespace-nowrap shrink-0 border-l"
              >
                Exact Size…
              </button>
            )}

            {getToolModifierHint(activeTool) && (
              <span className="hidden xl:inline-flex items-center border-l border-[var(--vm-border)] pl-2 text-[10px] text-[var(--vm-text-muted)] whitespace-nowrap">
                {getToolModifierHint(activeTool)}
              </span>
            )}
          </div>

          {/* Right side: Quick Document Setup + Preferences buttons */}
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => onAction('file:doc-setup')}
              className="px-2.5 py-0.5 rounded-xs bg-[var(--vm-bg-elevated)] hover:border-sky-500 border border-[var(--vm-border-subtle)] text-[11px] font-medium whitespace-nowrap shrink-0"
            >
              Document Setup
            </button>
            <button
              type="button"
              onClick={() => onAction('edit:preferences')}
              className="px-2.5 py-0.5 rounded-xs bg-[var(--vm-bg-elevated)] hover:border-sky-500 border border-[var(--vm-border-subtle)] text-[11px] font-medium whitespace-nowrap shrink-0"
            >
              Preferences
            </button>
            </div>
          </div>
        </div>
      </div>
      )}
    </div>
  );
};
