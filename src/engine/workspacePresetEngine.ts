import { EditingMode, PanelId } from './types';

export interface WorkspaceDockSplit {
  ratio: number;
  activeTab: string;
  tabs: string[];
}

export interface WorkspaceDockGroup {
  groupId: string;
  widthPx: number;
  collapsed: boolean;
  activeTab: string;
  tabs?: string[];
  splits?: WorkspaceDockSplit[];
}

export interface WorkspacePreset {
  presetVersion: `${number}.${number}.${number}`;
  id: string;
  name: string;
  builtIn: boolean;
  recommendedModes: EditingMode[];
  responsive: {
    desktopMinWidthPx: number;
    tabletMinWidthPx: number;
    phoneFallbackLayout: 'bottom_sheet_drawer' | 'collapsed_rail';
  };
  chrome: {
    menuBarVisible: boolean;
    controlBarVisible: boolean;
    contextRibbonAutoShow: boolean;
    toolRailColumns: 1 | 2;
    showModifierHudOnTouch: boolean;
  };
  docks: {
    left: WorkspaceDockGroup[];
    right: WorkspaceDockGroup[];
  };
  floatingPanels: Array<{ panelId: string; x: number; y: number; widthPx: number; heightPx: number }>;
}

export const ALL_VALID_PANEL_IDS: readonly PanelId[] = [
  'properties',
  'layers',
  'color',
  'swatches',
  'stroke',
  'appearance',
  'align',
  'pathfinder',
  'gradient',
  'transform',
  'character',
  'paragraph',
  'artboards',
  'history',
  'assets',
  'export',
  'doc-info',
  'ai-assistant',
  'graphic-styles',
  'actions',
  'links',
] as const;

export const USER_WORKSPACES_STORAGE_KEY = 'vector_master_user_workspaces_v1';

export const BUILT_IN_WORKSPACE_PRESETS: readonly WorkspacePreset[] = [
  {
    presetVersion: '1.0.0',
    id: 'ws_essentials_classic',
    name: 'Essentials Classic',
    builtIn: true,
    recommendedModes: ['vector', 'layout'],
    responsive: {
      desktopMinWidthPx: 1100,
      tabletMinWidthPx: 768,
      phoneFallbackLayout: 'bottom_sheet_drawer',
    },
    chrome: {
      menuBarVisible: true,
      controlBarVisible: true,
      contextRibbonAutoShow: true,
      toolRailColumns: 1,
      showModifierHudOnTouch: true,
    },
    docks: {
      left: [],
      right: [
        {
          groupId: 'grp_inspector',
          widthPx: 280,
          collapsed: false,
          activeTab: 'properties',
          tabs: ['properties', 'transform', 'align', 'pathfinder'],
        },
        {
          groupId: 'grp_stack',
          widthPx: 260,
          collapsed: false,
          activeTab: 'layers',
          splits: [
            { ratio: 0.55, activeTab: 'layers', tabs: ['layers', 'artboards'] },
            { ratio: 0.45, activeTab: 'swatches', tabs: ['swatches', 'color', 'gradient'] },
          ],
        },
      ],
    },
    floatingPanels: [],
  },
  {
    presetVersion: '1.0.0',
    id: 'ws_typography',
    name: 'Typography',
    builtIn: true,
    recommendedModes: ['text'],
    responsive: {
      desktopMinWidthPx: 1100,
      tabletMinWidthPx: 768,
      phoneFallbackLayout: 'bottom_sheet_drawer',
    },
    chrome: {
      menuBarVisible: true,
      controlBarVisible: true,
      contextRibbonAutoShow: true,
      toolRailColumns: 1,
      showModifierHudOnTouch: true,
    },
    docks: {
      left: [],
      right: [
        {
          groupId: 'grp_type',
          widthPx: 280,
          collapsed: false,
          activeTab: 'character',
          tabs: ['character', 'paragraph', 'properties', 'layers'],
        },
      ],
    },
    floatingPanels: [],
  },
  {
    presetVersion: '1.0.0',
    id: 'ws_export_prep',
    name: 'Export Prep',
    builtIn: true,
    recommendedModes: ['export_prep'],
    responsive: {
      desktopMinWidthPx: 1100,
      tabletMinWidthPx: 768,
      phoneFallbackLayout: 'bottom_sheet_drawer',
    },
    chrome: {
      menuBarVisible: true,
      controlBarVisible: true,
      contextRibbonAutoShow: true,
      toolRailColumns: 1,
      showModifierHudOnTouch: true,
    },
    docks: {
      left: [],
      right: [
        {
          groupId: 'grp_export',
          widthPx: 300,
          collapsed: false,
          activeTab: 'export',
          tabs: ['export', 'artboards', 'assets', 'doc-info'],
        },
      ],
    },
    floatingPanels: [],
  },
];

export interface HydratedWorkspaceResult {
  preset: WorkspacePreset;
  droppedTabs: string[];
  migrated: boolean;
  warnings: string[];
}

/**
 * Safe Panel Hydration: filters unknown/removed panel IDs from older or custom presets,
 * picks a valid fallback activeTab, and migrates older schema versions without crashing.
 */
export function hydrateWorkspacePreset(
  raw: unknown,
  validPanelIds: readonly string[] = ALL_VALID_PANEL_IDS
): HydratedWorkspaceResult {
  const validSet = new Set(validPanelIds);
  const droppedTabs: string[] = [];
  const warnings: string[] = [];

  if (!raw || typeof raw !== 'object') {
    warnings.push('Invalid workspace preset JSON; restored Essentials Classic.');
    return {
      preset: structuredClone(BUILT_IN_WORKSPACE_PRESETS[0]),
      droppedTabs,
      migrated: true,
      warnings,
    };
  }

  const src = raw as Partial<WorkspacePreset>;
  const migrated = src.presetVersion !== '1.0.0';
  if (migrated) {
    warnings.push(`Migrated workspace preset "${src.name ?? src.id ?? 'custom'}" to v1.0.0.`);
  }

  const sanitizeGroup = (g: WorkspaceDockGroup): WorkspaceDockGroup | null => {
    const cleanTabs = (g.tabs ?? []).filter((id) => {
      if (validSet.has(id)) return true;
      droppedTabs.push(id);
      return false;
    });

    const cleanSplits = g.splits
      ?.map((sp) => {
        const sTabs = sp.tabs.filter((id) => {
          if (validSet.has(id)) return true;
          droppedTabs.push(id);
          return false;
        });
        if (sTabs.length === 0) return null;
        return {
          ratio: sp.ratio,
          tabs: sTabs,
          activeTab: sTabs.includes(sp.activeTab) ? sp.activeTab : sTabs[0],
        };
      })
      .filter((x): x is WorkspaceDockSplit => x !== null);

    if (cleanTabs.length === 0 && (!cleanSplits || cleanSplits.length === 0)) {
      return null;
    }

    const fallbackActive =
      cleanTabs[0] ?? cleanSplits?.[0]?.activeTab ?? 'properties';

    return {
      groupId: g.groupId || 'grp_restored',
      widthPx: typeof g.widthPx === 'number' && g.widthPx >= 180 ? g.widthPx : 260,
      collapsed: Boolean(g.collapsed),
      activeTab: validSet.has(g.activeTab) ? g.activeTab : fallbackActive,
      ...(cleanTabs.length > 0 ? { tabs: cleanTabs } : {}),
      ...(cleanSplits && cleanSplits.length > 0 ? { splits: cleanSplits } : {}),
    };
  };

  const left = (src.docks?.left ?? [])
    .map(sanitizeGroup)
    .filter((x): x is WorkspaceDockGroup => x !== null);
  const right = (src.docks?.right ?? [])
    .map(sanitizeGroup)
    .filter((x): x is WorkspaceDockGroup => x !== null);

  const floatingPanels = (src.floatingPanels ?? []).filter((fp) => {
    if (validSet.has(fp.panelId)) return true;
    droppedTabs.push(fp.panelId);
    return false;
  });

  if (droppedTabs.length > 0) {
    warnings.push(`Filtered unknown panel tab(s): ${Array.from(new Set(droppedTabs)).join(', ')}.`);
  }

  return {
    migrated,
    droppedTabs,
    warnings,
    preset: {
      presetVersion: '1.0.0',
      id: typeof src.id === 'string' && src.id.trim() ? src.id : 'ws_custom',
      name: typeof src.name === 'string' && src.name.trim() ? src.name : 'Custom Workspace',
      builtIn: Boolean(src.builtIn),
      recommendedModes: Array.isArray(src.recommendedModes) ? src.recommendedModes : ['vector'],
      responsive: {
        desktopMinWidthPx: src.responsive?.desktopMinWidthPx ?? 1100,
        tabletMinWidthPx: src.responsive?.tabletMinWidthPx ?? 768,
        phoneFallbackLayout: src.responsive?.phoneFallbackLayout ?? 'bottom_sheet_drawer',
      },
      chrome: {
        menuBarVisible: src.chrome?.menuBarVisible ?? true,
        controlBarVisible: src.chrome?.controlBarVisible ?? true,
        contextRibbonAutoShow: src.chrome?.contextRibbonAutoShow ?? true,
        toolRailColumns: src.chrome?.toolRailColumns === 2 ? 2 : 1,
        showModifierHudOnTouch: src.chrome?.showModifierHudOnTouch ?? true,
      },
      docks: {
        left,
        right: right.length > 0 ? right : structuredClone(BUILT_IN_WORKSPACE_PRESETS[0].docks.right),
      },
      floatingPanels,
    },
  };
}

export function resetBuiltInWorkspace(presetId: string): WorkspacePreset {
  const found =
    BUILT_IN_WORKSPACE_PRESETS.find((p) => p.id === presetId) ?? BUILT_IN_WORKSPACE_PRESETS[0];
  return structuredClone(found);
}

export function loadUserWorkspacePresets(): WorkspacePreset[] {
  try {
    if (typeof localStorage === 'undefined') return [];
    const raw = localStorage.getItem(USER_WORKSPACES_STORAGE_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    if (!Array.isArray(arr)) return [];
    return arr.map((item) => hydrateWorkspacePreset(item).preset);
  } catch {
    return [];
  }
}

/**
 * Protects built-in presets from being overwritten; custom presets are persisted separately.
 */
export function saveUserWorkspacePreset(preset: WorkspacePreset): WorkspacePreset {
  if (preset.builtIn) {
    throw new Error(`Cannot overwrite built-in workspace "${preset.name}". Save as a new preset instead.`);
  }
  const existing = loadUserWorkspacePresets().filter((p) => p.id !== preset.id);
  const next: WorkspacePreset = { ...preset, builtIn: false, presetVersion: '1.0.0' };
  const merged = [...existing, next];
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(USER_WORKSPACES_STORAGE_KEY, JSON.stringify(merged));
    }
  } catch {
    // ignore storage errors
  }
  return next;
}
