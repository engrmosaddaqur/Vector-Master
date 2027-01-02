import type { UnifiedExportFormat } from '../components/UnifiedExportDialog';

export interface SavedExportPreset {
  id: string;
  name: string;
  builtin?: boolean;
  format: UnifiedExportFormat;
  scaleKey: string;
  pdfDpi: number;
  includeBleed: boolean;
  clipToArtboard: boolean;
  cropMarks: boolean;
  transparentBg: boolean;
  outlineBengaliWithHarfBuzz: boolean;
}

const STORAGE_KEY = 'vector_master_export_presets_v1';

export const BUILTIN_EXPORT_PRESETS: readonly SavedExportPreset[] = [
  {
    id: 'builtin_print_pdf_300',
    name: 'Print PDF 300',
    builtin: true,
    format: 'pdf',
    scaleKey: '2x',
    pdfDpi: 300,
    includeBleed: true,
    clipToArtboard: true,
    cropMarks: true,
    transparentBg: true,
    outlineBengaliWithHarfBuzz: true,
  },
  {
    id: 'builtin_web_png_2x',
    name: 'Web PNG 2×',
    builtin: true,
    format: 'png',
    scaleKey: '2x',
    pdfDpi: 150,
    includeBleed: false,
    clipToArtboard: true,
    cropMarks: false,
    transparentBg: true,
    outlineBengaliWithHarfBuzz: true,
  },
  {
    id: 'builtin_clean_svg',
    name: 'Clean SVG',
    builtin: true,
    format: 'svg',
    scaleKey: '1x',
    pdfDpi: 150,
    includeBleed: false,
    clipToArtboard: true,
    cropMarks: false,
    transparentBg: true,
    outlineBengaliWithHarfBuzz: true,
  },
];

function isValidPreset(value: unknown): value is SavedExportPreset {
  if (!value || typeof value !== 'object') return false;
  const v = value as Partial<SavedExportPreset>;
  return (
    typeof v.id === 'string' &&
    v.id.trim().length > 0 &&
    typeof v.name === 'string' &&
    v.name.trim().length > 0 &&
    (v.format === 'pdf' || v.format === 'svg' || v.format === 'png' || v.format === 'webp' || v.format === 'vmpack') &&
    typeof v.scaleKey === 'string' &&
    typeof v.pdfDpi === 'number' &&
    typeof v.includeBleed === 'boolean' &&
    typeof v.clipToArtboard === 'boolean' &&
    typeof v.cropMarks === 'boolean' &&
    typeof v.transparentBg === 'boolean' &&
    typeof v.outlineBengaliWithHarfBuzz === 'boolean'
  );
}

export function loadCustomExportPresets(): SavedExportPreset[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isValidPreset).map((p) => ({ ...p, builtin: false }));
  } catch {
    return [];
  }
}

function persistCustomPresets(presets: SavedExportPreset[]): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(presets));
  } catch {
    // Ignore storage quota / private mode failures
  }
}

export function saveCustomExportPreset(
  preset: Omit<SavedExportPreset, 'id' | 'builtin'>
): SavedExportPreset[] {
  const cleanName = preset.name.trim().slice(0, 36);
  if (!cleanName) return loadCustomExportPresets();

  const existing = loadCustomExportPresets();
  const matchIdx = existing.findIndex((p) => p.name.toLowerCase() === cleanName.toLowerCase());
  const nextEntry: SavedExportPreset = {
    ...preset,
    id: matchIdx >= 0 ? existing[matchIdx].id : `preset_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    name: cleanName,
    builtin: false,
  };

  const next =
    matchIdx >= 0
      ? existing.map((item, idx) => (idx === matchIdx ? nextEntry : item))
      : [nextEntry, ...existing].slice(0, 16);

  persistCustomPresets(next);
  return next;
}

export function deleteCustomExportPreset(id: string): SavedExportPreset[] {
  const existing = loadCustomExportPresets();
  const next = existing.filter((p) => p.id !== id);
  persistCustomPresets(next);
  return next;
}

/**
 * Serializes custom export presets into a portable JSON backup string.
 */
export function exportCustomPresetsToJson(presets?: SavedExportPreset[]): string {
  const list = (presets ?? loadCustomExportPresets()).map(({ builtin: _builtin, ...rest }) => rest);
  return JSON.stringify(
    {
      schema: 'vector-master-export-presets-v1',
      exportedAt: new Date().toISOString(),
      presets: list,
    },
    null,
    2
  );
}

export interface ImportPresetsResult {
  presets: SavedExportPreset[];
  importedCount: number;
  error?: string;
}

/**
 * Validates and merges custom export presets from a JSON string.
 * Accepts either the versioned envelope `{ schema, presets: [...] }` or a raw array.
 */
export function importCustomPresetsFromJson(rawJson: string): ImportPresetsResult {
  const current = loadCustomExportPresets();
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return { presets: current, importedCount: 0, error: 'Invalid JSON syntax.' };
  }

  const candidateList = Array.isArray(parsed)
    ? parsed
    : parsed && typeof parsed === 'object' && Array.isArray((parsed as { presets?: unknown }).presets)
      ? (parsed as { presets: unknown[] }).presets
      : null;

  if (!candidateList) {
    return { presets: current, importedCount: 0, error: 'JSON must contain a presets array.' };
  }

  const validIncoming: SavedExportPreset[] = [];
  for (const item of candidateList) {
    if (!isValidPreset(item)) continue;
    const cleanName = item.name.trim().slice(0, 36);
    if (!cleanName) continue;
    if (!Number.isFinite(item.pdfDpi) || item.pdfDpi < 36 || item.pdfDpi > 1200) continue;
    validIncoming.push({
      id: item.id.trim().slice(0, 64),
      name: cleanName,
      builtin: false,
      format: item.format,
      scaleKey: item.scaleKey.trim().slice(0, 12) || '2x',
      pdfDpi: Math.round(item.pdfDpi),
      includeBleed: item.includeBleed,
      clipToArtboard: item.clipToArtboard,
      cropMarks: item.cropMarks,
      transparentBg: item.transparentBg,
      outlineBengaliWithHarfBuzz: item.outlineBengaliWithHarfBuzz,
    });
  }

  if (validIncoming.length === 0) {
    return { presets: current, importedCount: 0, error: 'No valid export presets found in JSON.' };
  }

  const merged = [...current];
  for (const inc of validIncoming) {
    const idx = merged.findIndex((p) => p.name.toLowerCase() === inc.name.toLowerCase());
    if (idx >= 0) {
      merged[idx] = { ...inc, id: merged[idx].id };
    } else {
      merged.unshift({
        ...inc,
        id: merged.some((p) => p.id === inc.id)
          ? `preset_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`
          : inc.id,
      });
    }
  }

  const capped = merged.slice(0, 16);
  persistCustomPresets(capped);
  return { presets: capped, importedCount: validIncoming.length };
}

export interface LastExportSettings {
  format: UnifiedExportFormat;
  scaleKey: string;
  quality: number;
  includeBleed: boolean;
  clipToArtboard: boolean;
  cropMarks: boolean;
  transparentBg: boolean;
  pdfDpi: number;
  useRasterFallback: boolean;
  outlineBengaliWithHarfBuzz: boolean;
}

const LAST_EXPORT_SETTINGS_KEY = 'vector_master_last_export_settings_v1';

export const DEFAULT_EXPORT_SETTINGS: LastExportSettings = {
  format: 'pdf',
  scaleKey: '2x',
  quality: 0.92,
  includeBleed: true,
  clipToArtboard: true,
  cropMarks: true,
  transparentBg: true,
  pdfDpi: 300,
  useRasterFallback: true,
  outlineBengaliWithHarfBuzz: true,
};

export function loadLastExportSettings(): LastExportSettings {
  if (typeof localStorage === 'undefined') return { ...DEFAULT_EXPORT_SETTINGS };
  try {
    const raw = localStorage.getItem(LAST_EXPORT_SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_EXPORT_SETTINGS };
    const v = JSON.parse(raw) as Partial<LastExportSettings>;
    const format: UnifiedExportFormat =
      v.format === 'svg' || v.format === 'png' || v.format === 'webp' || v.format === 'pdf' || v.format === 'vmpack'
        ? v.format
        : DEFAULT_EXPORT_SETTINGS.format;
    const scaleKey = typeof v.scaleKey === 'string' && v.scaleKey.trim() ? v.scaleKey : DEFAULT_EXPORT_SETTINGS.scaleKey;
    const quality =
      typeof v.quality === 'number' && Number.isFinite(v.quality) && v.quality >= 0.1 && v.quality <= 1
        ? v.quality
        : DEFAULT_EXPORT_SETTINGS.quality;
    const pdfDpi =
      typeof v.pdfDpi === 'number' && (v.pdfDpi === 72 || v.pdfDpi === 150 || v.pdfDpi === 300)
        ? v.pdfDpi
        : DEFAULT_EXPORT_SETTINGS.pdfDpi;
    return {
      format,
      scaleKey,
      quality,
      includeBleed: typeof v.includeBleed === 'boolean' ? v.includeBleed : DEFAULT_EXPORT_SETTINGS.includeBleed,
      clipToArtboard: typeof v.clipToArtboard === 'boolean' ? v.clipToArtboard : DEFAULT_EXPORT_SETTINGS.clipToArtboard,
      cropMarks: typeof v.cropMarks === 'boolean' ? v.cropMarks : DEFAULT_EXPORT_SETTINGS.cropMarks,
      transparentBg: typeof v.transparentBg === 'boolean' ? v.transparentBg : DEFAULT_EXPORT_SETTINGS.transparentBg,
      pdfDpi,
      useRasterFallback:
        typeof v.useRasterFallback === 'boolean' ? v.useRasterFallback : DEFAULT_EXPORT_SETTINGS.useRasterFallback,
      outlineBengaliWithHarfBuzz:
        typeof v.outlineBengaliWithHarfBuzz === 'boolean'
          ? v.outlineBengaliWithHarfBuzz
          : DEFAULT_EXPORT_SETTINGS.outlineBengaliWithHarfBuzz,
    };
  } catch {
    return { ...DEFAULT_EXPORT_SETTINGS };
  }
}

export function saveLastExportSettings(settings: LastExportSettings): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(LAST_EXPORT_SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota / private mode failures
  }
}

export function resetLastExportSettings(): LastExportSettings {
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.removeItem(LAST_EXPORT_SETTINGS_KEY);
    } catch {
      // Ignore storage errors
    }
  }
  return { ...DEFAULT_EXPORT_SETTINGS };
}

/**
 * Returns the list of export setting keys that differ from DEFAULT_EXPORT_SETTINGS.
 */
export function getModifiedExportSettingKeys(
  current: LastExportSettings,
  defaults: LastExportSettings = DEFAULT_EXPORT_SETTINGS
): Array<keyof LastExportSettings> {
  const keys: Array<keyof LastExportSettings> = [
    'format',
    'scaleKey',
    'quality',
    'includeBleed',
    'clipToArtboard',
    'cropMarks',
    'transparentBg',
    'pdfDpi',
    'useRasterFallback',
    'outlineBengaliWithHarfBuzz',
  ];
  return keys.filter((k) => {
    if (k === 'quality') {
      return Math.abs(current.quality - defaults.quality) > 0.001;
    }
    return current[k] !== defaults[k];
  });
}



