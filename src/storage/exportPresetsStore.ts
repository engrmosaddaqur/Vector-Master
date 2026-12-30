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
