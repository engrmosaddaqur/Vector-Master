import { EditingMode, PanelId } from './types';

export interface DockSplitState {
  ratio: number;
  activeTab: PanelId;
  tabs: PanelId[];
}

export interface DockGroupState {
  groupId: string;
  widthPx: number;
  collapsed: boolean;
  activeTab: PanelId;
  tabs: PanelId[];
  splits?: DockSplitState[];
}

export interface FloatingPanelState {
  panelId: PanelId;
  x: number;
  y: number;
  width: number;
  shaded?: boolean;
}

export interface DockLayoutState {
  workspaceId: string;
  activeMode: EditingMode;
  docks: {
    right: DockGroupState[];
  };
  floatingPanels: FloatingPanelState[];
}

export const DOCK_LAYOUT_STORAGE_KEY = 'vm_dock_layout_v1';

export const DEFAULT_MODE_PANEL_LAYOUTS: Record<
  EditingMode,
  {
    workspaceId: string;
    primaryPanel: PanelId;
    topTab: PanelId;
    midTab: PanelId;
    footerTab: PanelId;
    recommendedTabs: PanelId[];
  }
> = {
  vector: {
    workspaceId: 'illustration_default',
    primaryPanel: 'properties',
    topTab: 'layers',
    midTab: 'pathfinder',
    footerTab: 'swatches',
    recommendedTabs: ['properties', 'layers', 'pathfinder', 'swatches'],
  },
  text: {
    workspaceId: 'typography_mode',
    primaryPanel: 'character',
    topTab: 'layers',
    midTab: 'properties',
    footerTab: 'swatches',
    recommendedTabs: ['character', 'paragraph', 'properties', 'layers'],
  },
  pixel_trace: {
    workspaceId: 'pixel_trace_mode',
    primaryPanel: 'properties',
    topTab: 'layers',
    midTab: 'appearance',
    footerTab: 'color',
    recommendedTabs: ['properties', 'appearance', 'color', 'layers'],
  },
  layout: {
    workspaceId: 'layout_artboards_mode',
    primaryPanel: 'artboards',
    topTab: 'artboards',
    midTab: 'align',
    footerTab: 'layers',
    recommendedTabs: ['artboards', 'align', 'transform', 'layers'],
  },
  export_prep: {
    workspaceId: 'export_prep_mode',
    primaryPanel: 'export',
    topTab: 'artboards',
    midTab: 'export',
    footerTab: 'doc-info',
    recommendedTabs: ['artboards', 'export', 'assets', 'doc-info'],
  },
};

export function createDefaultDockLayout(activeMode: EditingMode = 'vector'): DockLayoutState {
  const preset = DEFAULT_MODE_PANEL_LAYOUTS[activeMode];
  return {
    workspaceId: preset.workspaceId,
    activeMode,
    docks: {
      right: [
        {
          groupId: 'grp_inspector',
          widthPx: 292,
          collapsed: false,
          activeTab: preset.primaryPanel,
          tabs: ['properties', 'transform', 'align', 'pathfinder'],
        },
        {
          groupId: 'grp_stack',
          widthPx: 280,
          collapsed: false,
          activeTab: preset.topTab,
          tabs: ['layers', 'swatches', 'color', 'gradient', 'appearance'],
          splits: [
            { ratio: 0.44, activeTab: preset.topTab, tabs: ['layers', 'artboards'] },
            { ratio: 0.36, activeTab: preset.midTab, tabs: ['swatches', 'appearance', 'graphic-styles', 'stroke', 'pathfinder', 'align', 'gradient', 'transform'] },
            { ratio: 0.20, activeTab: preset.footerTab, tabs: ['color', 'gradient', 'swatches', 'character', 'export', 'history', 'doc-info'] },
          ],
        },
      ],
    },
    floatingPanels: [],
  };
}

export function loadDockLayoutState(): DockLayoutState {
  try {
    const raw = window.localStorage.getItem(DOCK_LAYOUT_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<DockLayoutState>;
      if (parsed && parsed.docks && Array.isArray(parsed.docks.right)) {
        return {
          workspaceId: parsed.workspaceId ?? 'illustration_default',
          activeMode: parsed.activeMode ?? 'vector',
          docks: { right: parsed.docks.right },
          floatingPanels: Array.isArray(parsed.floatingPanels) ? parsed.floatingPanels : [],
        };
      }
    }
  } catch {
    // ignore storage errors
  }
  return createDefaultDockLayout('vector');
}

export function saveDockLayoutState(state: DockLayoutState): void {
  try {
    window.localStorage.setItem(DOCK_LAYOUT_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage errors
  }
}

export type DockSide = 'left' | 'right' | 'top' | 'bottom';
export type DockDropZone = DockSide | 'float';

export const ALL_DOCK_SIDES: DockSide[] = ['left', 'right', 'top', 'bottom'];
export const FOUR_SIDE_DOCK_STORAGE_KEY = 'vm_4side_dock_v1';

export interface MultiFloatingPanelState {
  panelId: PanelId;
  x: number;
  y: number;
  width: number;
  height?: number;
  shaded?: boolean;
}

export interface FourSideDockState {
  panels: Partial<Record<PanelId, DockDropZone>>;
  order: Record<DockSide, PanelId[]>;
  activeTab: Partial<Record<DockSide, PanelId>>;
  collapsed: Record<DockSide, boolean>;
  pinned: Record<DockSide, boolean>;
  sizes: Record<DockSide, number>;
  floating: MultiFloatingPanelState[];
}

export const DEFAULT_RAIL_PANELS: PanelId[] = [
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

export function createDefaultFourSideDockState(
  initialSide: DockSide = 'right'
): FourSideDockState {
  const panels: Partial<Record<PanelId, DockDropZone>> = {};
  for (const pid of DEFAULT_RAIL_PANELS) {
    panels[pid] = initialSide;
  }
  const order: Record<DockSide, PanelId[]> = {
    left: initialSide === 'left' ? [...DEFAULT_RAIL_PANELS] : [],
    right: initialSide === 'right' ? [...DEFAULT_RAIL_PANELS] : [],
    top: initialSide === 'top' ? [...DEFAULT_RAIL_PANELS] : [],
    bottom: initialSide === 'bottom' ? [...DEFAULT_RAIL_PANELS] : [],
  };
  return {
    panels,
    order,
    activeTab: {
      [initialSide]: 'layers',
    },
    collapsed: {
      left: false,
      right: false,
      top: false,
      bottom: false,
    },
    pinned: {
      left: true,
      right: true,
      top: true,
      bottom: true,
    },
    sizes: {
      left: 296,
      right: 296,
      top: 220,
      bottom: 220,
    },
    floating: [],
  };
}

export function getPanelDockZone(state: FourSideDockState, panelId: PanelId): DockDropZone {
  const found = state.panels[panelId];
  if (found) return found;
  if (state.floating.some((f) => f.panelId === panelId)) return 'float';
  for (const side of ALL_DOCK_SIDES) {
    if (state.order[side].includes(panelId)) return side;
  }
  return 'right';
}

export function movePanelToDockZone(
  state: FourSideDockState,
  panelId: PanelId,
  zone: DockDropZone,
  floatPos?: { x: number; y: number }
): FourSideDockState {
  const nextOrder: Record<DockSide, PanelId[]> = {
    left: state.order.left.filter((p) => p !== panelId),
    right: state.order.right.filter((p) => p !== panelId),
    top: state.order.top.filter((p) => p !== panelId),
    bottom: state.order.bottom.filter((p) => p !== panelId),
  };
  const nextActive: Partial<Record<DockSide, PanelId>> = { ...state.activeTab };
  const nextCollapsed: Record<DockSide, boolean> = { ...state.collapsed };
  let nextFloating = state.floating.filter((f) => f.panelId !== panelId);

  // Repair active tab on any dock that lost its active panel
  for (const side of ALL_DOCK_SIDES) {
    if (nextActive[side] === panelId) {
      nextActive[side] = nextOrder[side][0];
    }
  }

  if (zone === 'float') {
    const x = floatPos?.x ?? 260 + (nextFloating.length * 28) % 160;
    const y = floatPos?.y ?? 110 + (nextFloating.length * 24) % 140;
    nextFloating = [
      ...nextFloating,
      {
        panelId,
        x: Math.max(12, x),
        y: Math.max(44, y),
        width: 316,
        shaded: false,
      },
    ];
  } else {
    nextOrder[zone] = [panelId, ...nextOrder[zone]];
    nextActive[zone] = panelId;
    nextCollapsed[zone] = false;
  }

  return {
    ...state,
    panels: {
      ...state.panels,
      [panelId]: zone,
    },
    order: nextOrder,
    activeTab: nextActive,
    collapsed: nextCollapsed,
    floating: nextFloating,
  };
}

export function reorderPanelInDock(
  state: FourSideDockState,
  side: DockSide,
  fromPanelId: PanelId,
  toPanelId: PanelId
): FourSideDockState {
  if (fromPanelId === toPanelId) return state;
  const list = [...state.order[side]];
  const fromIdx = list.indexOf(fromPanelId);
  const toIdx = list.indexOf(toPanelId);
  if (fromIdx === -1 || toIdx === -1) return state;
  list.splice(fromIdx, 1);
  list.splice(toIdx, 0, fromPanelId);
  return {
    ...state,
    order: {
      ...state.order,
      [side]: list,
    },
  };
}

/**
 * Pure magnetic drop-zone hit tester for the 4 edges of the main workspace container.
 * Returns 'left', 'right', 'top', 'bottom' near edges, or 'float' inside the center area.
 */
export function detectDockDropZone(
  clientX: number,
  clientY: number,
  rect: { left: number; top: number; width: number; height: number }
): DockDropZone | null {
  if (rect.width <= 0 || rect.height <= 0) return null;
  const relX = clientX - rect.left;
  const relY = clientY - rect.top;
  if (relX < -24 || relY < -24 || relX > rect.width + 24 || relY > rect.height + 24) {
    return null;
  }

  const edgeX = Math.max(32, Math.min(48, rect.width * 0.08));
  const edgeY = Math.max(28, Math.min(42, rect.height * 0.08));

  const distLeft = relX;
  const distRight = rect.width - relX;
  const distTop = relY;
  const distBottom = rect.height - relY;

  const candidates: Array<{ zone: DockSide; dist: number; limit: number }> = [
    { zone: 'left', dist: distLeft, limit: edgeX },
    { zone: 'right', dist: distRight, limit: edgeX },
    { zone: 'top', dist: distTop, limit: edgeY },
    { zone: 'bottom', dist: distBottom, limit: edgeY },
  ];

  const inside = candidates
    .filter((c) => c.dist <= c.limit)
    .sort((a, b) => a.dist - b.dist);

  if (inside.length > 0) return inside[0].zone;
  return 'float';
}

export function loadFourSideDockState(): FourSideDockState {
  try {
    if (typeof window !== 'undefined') {
      const raw = window.localStorage.getItem(FOUR_SIDE_DOCK_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<FourSideDockState>;
        if (parsed && parsed.order && parsed.panels) {
          const fallback = createDefaultFourSideDockState('right');
          return {
            panels: { ...fallback.panels, ...parsed.panels },
            order: {
              left: Array.isArray(parsed.order.left) ? parsed.order.left : [],
              right: Array.isArray(parsed.order.right) ? parsed.order.right : fallback.order.right,
              top: Array.isArray(parsed.order.top) ? parsed.order.top : [],
              bottom: Array.isArray(parsed.order.bottom) ? parsed.order.bottom : [],
            },
            activeTab: { ...fallback.activeTab, ...(parsed.activeTab ?? {}) },
            collapsed: { ...fallback.collapsed, ...(parsed.collapsed ?? {}) },
            pinned: { ...fallback.pinned, ...(parsed.pinned ?? {}) },
            sizes: { ...fallback.sizes, ...(parsed.sizes ?? {}) },
            floating: Array.isArray(parsed.floating) ? parsed.floating : [],
          };
        }
      }
    }
  } catch {
    // ignore storage errors
  }
  return createDefaultFourSideDockState('right');
}

export function saveFourSideDockState(state: FourSideDockState): void {
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(FOUR_SIDE_DOCK_STORAGE_KEY, JSON.stringify(state));
    }
  } catch {
    // ignore storage errors
  }
}

export const DEFAULT_FLOATING_PANEL_WIDTH = 316;
export const DEFAULT_FLOATING_PANEL_HEIGHT = 440;
export const MIN_FLOATING_PANEL_WIDTH = 240;
export const MAX_FLOATING_PANEL_WIDTH = 720;
export const MIN_FLOATING_PANEL_HEIGHT = 160;
export const MAX_FLOATING_PANEL_HEIGHT = 920;

export function updateFloatingPanelBounds(
  state: FourSideDockState,
  panelId: PanelId,
  patch: { x?: number; y?: number; width?: number; height?: number }
): FourSideDockState {
  const exists = state.floating.some((f) => f.panelId === panelId);
  if (!exists) return state;
  return {
    ...state,
    floating: state.floating.map((f) => {
      if (f.panelId !== panelId) return f;
      const nextWidth =
        patch.width !== undefined
          ? Math.max(MIN_FLOATING_PANEL_WIDTH, Math.min(MAX_FLOATING_PANEL_WIDTH, Math.round(patch.width)))
          : f.width;
      const nextHeight =
        patch.height !== undefined
          ? Math.max(MIN_FLOATING_PANEL_HEIGHT, Math.min(MAX_FLOATING_PANEL_HEIGHT, Math.round(patch.height)))
          : f.height;
      const nextX = patch.x !== undefined ? Math.max(8, Math.round(patch.x)) : f.x;
      const nextY = patch.y !== undefined ? Math.max(40, Math.round(patch.y)) : f.y;
      return {
        ...f,
        x: nextX,
        y: nextY,
        width: nextWidth,
        ...(nextHeight !== undefined ? { height: nextHeight } : {}),
      };
    }),
  };
}

export function bringFloatingPanelToFront(
  state: FourSideDockState,
  panelId: PanelId
): FourSideDockState {
  const idx = state.floating.findIndex((f) => f.panelId === panelId);
  if (idx === -1 || idx === state.floating.length - 1) return state;
  const target = state.floating[idx];
  const rest = state.floating.filter((f) => f.panelId !== panelId);
  return {
    ...state,
    floating: [...rest, target],
  };
}

export type ToolsDockSide = 'left' | 'right' | 'top' | 'bottom' | 'float';
export const TOOLS_DOCK_STORAGE_KEY = 'vm_tools_dock_v1';

export interface ToolsDockState {
  dock: ToolsDockSide;
  x: number;
  y: number;
  width: number;
  height: number;
}

export function createDefaultToolsDockState(): ToolsDockState {
  return {
    dock: 'left',
    x: 92,
    y: 120,
    width: 84,
    height: 520,
  };
}

export function loadToolsDockState(): ToolsDockState {
  const fallback = createDefaultToolsDockState();
  try {
    if (typeof window !== 'undefined') {
      const raw = window.localStorage.getItem(TOOLS_DOCK_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<ToolsDockState>;
        const dock: ToolsDockSide =
          parsed.dock === 'left' ||
          parsed.dock === 'right' ||
          parsed.dock === 'top' ||
          parsed.dock === 'bottom' ||
          parsed.dock === 'float'
            ? parsed.dock
            : 'left';
        return {
          dock,
          x: typeof parsed.x === 'number' && Number.isFinite(parsed.x) ? Math.max(8, parsed.x) : fallback.x,
          y: typeof parsed.y === 'number' && Number.isFinite(parsed.y) ? Math.max(40, parsed.y) : fallback.y,
          width:
            typeof parsed.width === 'number' && Number.isFinite(parsed.width)
              ? Math.max(48, Math.min(280, parsed.width))
              : fallback.width,
          height:
            typeof parsed.height === 'number' && Number.isFinite(parsed.height)
              ? Math.max(220, Math.min(920, parsed.height))
              : fallback.height,
        };
      }
    }
  } catch {
    // ignore storage errors
  }
  return fallback;
}

export function saveToolsDockState(state: ToolsDockState): void {
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(TOOLS_DOCK_STORAGE_KEY, JSON.stringify(state));
    }
  } catch {
    // ignore storage errors
  }
}
