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
