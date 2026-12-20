import { DocumentUnits } from './vmpack.types';

export type PreferenceCategoryId =
  | 'general'
  | 'selection'
  | 'type'
  | 'units'
  | 'performance'
  | 'fileRecovery'
  | 'touchStylus';

export interface StudioPreferences {
  preferencesVersion: `${number}.${number}.${number}`;
  general: {
    uiBrightness: 'dark' | 'light' | 'auto';
    showTooltips: boolean;
    compactTouchHud: boolean;
    warningsResetAt?: string;
  };
  selection: {
    marqueeMode: 'intersect' | 'contain';
    tolerancePx: number;
    touchHitRadiusPx: number;
    showLiveCorners: boolean;
  };
  type: {
    defaultFontFamily: string;
    missingFontWarning: boolean;
    smartQuotes: boolean;
    embeddedFontCacheMb: number;
  };
  units: {
    rulerUnits: DocumentUnits;
    gridSpacing: number;
    smartGuides: boolean;
  };
  performance: {
    previewEngine: 'gpu' | 'cpu';
    spatialIndexCache: boolean;
    maxUndoSteps: number;
    androidRasterRamCapMb: number;
  };
  fileRecovery: {
    autoSaveIntervalSec: number;
    autoSaveDebounceMs: number;
    atomicSave: boolean;
    keepBackupCopies: boolean;
  };
  touchStylus: {
    palmRejection: boolean;
    twoFingerTapUndo: boolean;
    threeFingerTapRedo: boolean;
    barrelButtonAction: 'eyedropper' | 'pan' | 'zoom';
    penDigitizerEnabled: boolean;
  };
}

export interface PreferenceCategoryMeta {
  id: PreferenceCategoryId;
  label: string;
  keywords: string[];
}

export const PREFERENCE_CATEGORIES: PreferenceCategoryMeta[] = [
  { id: 'general', label: 'General', keywords: ['brightness', 'dark', 'light', 'tooltips', 'hud', 'warnings'] },
  { id: 'selection', label: 'Selection & Anchor', keywords: ['marquee', 'intersect', 'contain', 'tolerance', 'corners', 'hit'] },
  { id: 'type', label: 'Type', keywords: ['font', 'missing', 'quotes', 'cache'] },
  { id: 'units', label: 'Units & Guides', keywords: ['ruler', 'px', 'mm', 'cm', 'pt', 'grid', 'smart guides'] },
  { id: 'performance', label: 'Performance & GPU', keywords: ['gpu', 'cpu', 'spatial', 'undo', 'ram', 'memory'] },
  { id: 'fileRecovery', label: 'File Handling & Recovery', keywords: ['autosave', 'interval', 'atomic', 'backup', 'recovery'] },
  { id: 'touchStylus', label: 'Touch & Stylus', keywords: ['palm', 'stylus', 'pen', 'barrel', 'undo', 'tap'] },
];

export const STUDIO_PREFERENCES_STORAGE_KEY = 'vector_master_studio_preferences_v1';

export function createDefaultStudioPreferences(platform: 'windows' | 'android' | 'web' = 'windows'): StudioPreferences {
  const isTouch = platform === 'android';
  return {
    preferencesVersion: '1.0.0',
    general: {
      uiBrightness: 'dark',
      showTooltips: true,
      compactTouchHud: isTouch,
    },
    selection: {
      marqueeMode: 'intersect',
      tolerancePx: isTouch ? 14 : 6,
      touchHitRadiusPx: 14,
      showLiveCorners: true,
    },
    type: {
      defaultFontFamily: 'Inter',
      missingFontWarning: true,
      smartQuotes: true,
      embeddedFontCacheMb: isTouch ? 48 : 128,
    },
    units: {
      rulerUnits: 'px',
      gridSpacing: 20,
      smartGuides: true,
    },
    performance: {
      previewEngine: 'gpu',
      spatialIndexCache: true,
      maxUndoSteps: isTouch ? 60 : 120,
      androidRasterRamCapMb: isTouch ? 256 : 1024,
    },
    fileRecovery: {
      autoSaveIntervalSec: 60,
      autoSaveDebounceMs: 2000,
      atomicSave: true,
      keepBackupCopies: true,
    },
    touchStylus: {
      palmRejection: true,
      twoFingerTapUndo: true,
      threeFingerTapRedo: true,
      barrelButtonAction: 'eyedropper',
      penDigitizerEnabled: true,
    },
  };
}

function asBool(v: unknown, fallback: boolean): boolean {
  return typeof v === 'boolean' ? v : fallback;
}

function asNum(v: unknown, fallback: number, min: number, max: number): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) return fallback;
  return Math.max(min, Math.min(max, v));
}

function asRec(v: unknown): Record<string, unknown> {
  return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
}

/**
 * Migrates legacy (e.g. 0.x or partial) preferences.json safely into 1.0.0
 * without losing valid user choices.
 */
export function migrateStudioPreferences(
  raw: unknown,
  platform: 'windows' | 'android' | 'web' = 'windows'
): { preferences: StudioPreferences; migrated: boolean; warnings: string[] } {
  const defaults = createDefaultStudioPreferences(platform);
  const warnings: string[] = [];
  if (!raw || typeof raw !== 'object') {
    warnings.push('Invalid preferences payload; restored safe defaults.');
    return { preferences: defaults, migrated: true, warnings };
  }

  const root = asRec(raw);
  const ver = typeof root.preferencesVersion === 'string' ? root.preferencesVersion : '0.0.0';
  const migrated = ver !== '1.0.0';
  if (migrated) {
    warnings.push(`Migrated preferences from v${ver} to v1.0.0.`);
  }

  const g = asRec(root.general);
  const s = asRec(root.selection);
  const t = asRec(root.type);
  const u = asRec(root.units);
  const p = asRec(root.performance);
  const f = asRec(root.fileRecovery);
  const ts = asRec(root.touchStylus);

  const validUnits: DocumentUnits[] = ['px', 'mm', 'cm', 'pt'];
  const unitVal = validUnits.includes(u.rulerUnits as DocumentUnits)
    ? (u.rulerUnits as DocumentUnits)
    : defaults.units.rulerUnits;

  const brightness =
    g.uiBrightness === 'dark' || g.uiBrightness === 'light' || g.uiBrightness === 'auto'
      ? g.uiBrightness
      : defaults.general.uiBrightness;

  const marquee =
    s.marqueeMode === 'intersect' || s.marqueeMode === 'contain'
      ? s.marqueeMode
      : defaults.selection.marqueeMode;

  const barrel =
    ts.barrelButtonAction === 'eyedropper' ||
    ts.barrelButtonAction === 'pan' ||
    ts.barrelButtonAction === 'zoom'
      ? ts.barrelButtonAction
      : defaults.touchStylus.barrelButtonAction;

  return {
    migrated,
    warnings,
    preferences: {
      preferencesVersion: '1.0.0',
      general: {
        uiBrightness: brightness,
        showTooltips: asBool(g.showTooltips, defaults.general.showTooltips),
        compactTouchHud: asBool(g.compactTouchHud, defaults.general.compactTouchHud),
        warningsResetAt: typeof g.warningsResetAt === 'string' ? g.warningsResetAt : undefined,
      },
      selection: {
        marqueeMode: marquee,
        tolerancePx: asNum(s.tolerancePx, defaults.selection.tolerancePx, 1, 32),
        touchHitRadiusPx: asNum(s.touchHitRadiusPx, defaults.selection.touchHitRadiusPx, 6, 40),
        showLiveCorners: asBool(s.showLiveCorners, defaults.selection.showLiveCorners),
      },
      type: {
        defaultFontFamily:
          typeof t.defaultFontFamily === 'string' && t.defaultFontFamily.trim()
            ? t.defaultFontFamily
            : defaults.type.defaultFontFamily,
        missingFontWarning: asBool(t.missingFontWarning, defaults.type.missingFontWarning),
        smartQuotes: asBool(t.smartQuotes, defaults.type.smartQuotes),
        embeddedFontCacheMb: asNum(t.embeddedFontCacheMb, defaults.type.embeddedFontCacheMb, 8, 512),
      },
      units: {
        rulerUnits: unitVal,
        gridSpacing: asNum(u.gridSpacing, defaults.units.gridSpacing, 2, 500),
        smartGuides: asBool(u.smartGuides, defaults.units.smartGuides),
      },
      performance: {
        previewEngine: p.previewEngine === 'cpu' ? 'cpu' : 'gpu',
        spatialIndexCache: asBool(p.spatialIndexCache, defaults.performance.spatialIndexCache),
        maxUndoSteps: asNum(p.maxUndoSteps, defaults.performance.maxUndoSteps, 10, 500),
        androidRasterRamCapMb: asNum(
          p.androidRasterRamCapMb,
          defaults.performance.androidRasterRamCapMb,
          64,
          4096
        ),
      },
      fileRecovery: {
        autoSaveIntervalSec: asNum(f.autoSaveIntervalSec, defaults.fileRecovery.autoSaveIntervalSec, 10, 600),
        autoSaveDebounceMs: asNum(f.autoSaveDebounceMs, defaults.fileRecovery.autoSaveDebounceMs, 500, 15000),
        atomicSave: asBool(f.atomicSave, defaults.fileRecovery.atomicSave),
        keepBackupCopies: asBool(f.keepBackupCopies, defaults.fileRecovery.keepBackupCopies),
      },
      touchStylus: {
        palmRejection: asBool(ts.palmRejection, defaults.touchStylus.palmRejection),
        twoFingerTapUndo: asBool(ts.twoFingerTapUndo, defaults.touchStylus.twoFingerTapUndo),
        threeFingerTapRedo: asBool(ts.threeFingerTapRedo, defaults.touchStylus.threeFingerTapRedo),
        barrelButtonAction: barrel,
        penDigitizerEnabled: asBool(ts.penDigitizerEnabled, defaults.touchStylus.penDigitizerEnabled),
      },
    },
  };
}

export function loadStudioPreferences(): StudioPreferences {
  try {
    if (typeof localStorage === 'undefined') return createDefaultStudioPreferences();
    const raw = localStorage.getItem(STUDIO_PREFERENCES_STORAGE_KEY);
    if (!raw) return createDefaultStudioPreferences();
    return migrateStudioPreferences(JSON.parse(raw)).preferences;
  } catch {
    return createDefaultStudioPreferences();
  }
}

export function saveStudioPreferences(prefs: StudioPreferences): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(STUDIO_PREFERENCES_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // ignore quota errors
  }
}
