import { hexToCmyk, hexToRgb, normalizeHex } from './colorEngine';
import {
  Artboard,
  CustomBrushItem,
  DocumentVariable,
  MagicWandSettings,
  ReviewCommentItem,
  VariableDataSet,
  VectorDocument,
  VectorObject,
} from './types';

export const DEFAULT_MAGIC_WAND_SETTINGS: MagicWandSettings = {
  matchFillColor: true,
  fillTolerance: 24,
  matchStrokeColor: false,
  strokeTolerance: 24,
  matchStrokeWeight: false,
  strokeWeightTolerance: 4,
  matchOpacity: false,
  opacityTolerance: 15,
  matchBlendMode: false,
};

export const ALL_VIDEO_PANEL_IDS = [
  '3d-materials',
  'actions',
  'align',
  'appearance',
  'artboards',
  'assets',
  'attributes',
  'brushes',
  'color',
  'color-guide',
  'comments',
  'css-properties',
  'doc-info',
  'flattener-preview',
  'gradient',
  'graphic-styles',
  'history',
  'image-trace',
  'info',
  'layers',
  'libraries',
  'links',
  'magic-wand',
  'navigator',
  'pathfinder',
  'pattern-options',
  'properties',
  'separations-preview',
  'stroke',
  'svg-interactivity',
  'swatches',
  'symbols',
  'transform',
  'transparency',
  'character',
  'paragraph',
  'character-styles',
  'paragraph-styles',
  'opentype',
  'glyphs',
  'tabs',
  'variables',
  'version-history',
] as const;

export const ALLOWED_SVG_EVENTS = [
  'onclick',
  'onmouseover',
  'onmouseout',
  'onmousedown',
  'onmouseup',
  'onfocus',
  'onblur',
  'onload',
] as const;

/**
 * Generates clean, copy-ready CSS for one or more vector objects.
 */
export function generateCssForObject(
  obj: VectorObject,
  includeUnnamed: boolean,
  gradients: VectorDocument['gradients']
): string {
  const isDefaultName = /^(Rectangle|Ellipse|Polygon|Star|Line|Path|Text|Image|Group)\s*\d*$/i.test(
    (obj.name || '').trim()
  );
  if (!includeUnnamed && isDefaultName) {
    return `/* "${obj.name}" is unnamed. Enable "Generate CSS for Unnamed Objects" to inspect it. */`;
  }

  const safeClass = (obj.name || obj.id)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || obj.id;

  const lines: string[] = [`.${safeClass} {`];
  lines.push(`  position: absolute;`);
  lines.push(`  left: ${Math.round(obj.x * 100) / 100}px;`);
  lines.push(`  top: ${Math.round(obj.y * 100) / 100}px;`);
  lines.push(`  width: ${Math.round(obj.width * 100) / 100}px;`);
  lines.push(`  height: ${Math.round(obj.height * 100) / 100}px;`);

  if (obj.rotation && Math.abs(obj.rotation) > 0.01) {
    lines.push(`  transform: rotate(${Math.round(obj.rotation * 100) / 100}deg);`);
  }

  if (obj.type === 'text') {
    if (obj.fill.type === 'solid') {
      lines.push(`  color: ${normalizeHex(obj.fill.color)};`);
    }
    if (obj.fontFamily) lines.push(`  font-family: "${obj.fontFamily}", sans-serif;`);
    if (obj.fontSize) lines.push(`  font-size: ${Math.round(obj.fontSize * 100) / 100}px;`);
    if (obj.fontWeight) lines.push(`  font-weight: ${obj.fontWeight};`);
    if (obj.fontStyle && obj.fontStyle !== 'normal') lines.push(`  font-style: ${obj.fontStyle};`);
    if (obj.textAlign) lines.push(`  text-align: ${obj.textAlign};`);
    if (obj.lineHeight) lines.push(`  line-height: ${Math.round(obj.lineHeight * 100) / 100};`);
    if (obj.letterSpacing) lines.push(`  letter-spacing: ${Math.round(obj.letterSpacing * 100) / 100}px;`);
    if (obj.textDecoration === 'underline') lines.push(`  text-decoration: underline;`);
  } else {
    if (obj.fill.type === 'solid') {
      lines.push(`  background-color: ${normalizeHex(obj.fill.color)};`);
    } else if (obj.fill.type === 'gradient' && obj.fill.gradientId && gradients[obj.fill.gradientId]) {
      const g = gradients[obj.fill.gradientId];
      const stops = g.stops
        .map((s) => `${normalizeHex(s.color)} ${Math.round(s.offset * 100)}%`)
        .join(', ');
      if (g.type === 'radial') {
        lines.push(`  background: radial-gradient(circle, ${stops});`);
      } else {
        lines.push(`  background: linear-gradient(${Math.round(g.angle)}deg, ${stops});`);
      }
    } else if (obj.fill.type === 'none') {
      lines.push(`  background-color: transparent;`);
    }

    if (obj.type === 'ellipse') {
      lines.push(`  border-radius: 50%;`);
    } else if (obj.type === 'rect' && (obj.rx || obj.ry)) {
      lines.push(`  border-radius: ${Math.round((obj.rx ?? obj.ry ?? 0) * 100) / 100}px;`);
    }

    if (obj.stroke.type === 'solid' && obj.stroke.width > 0) {
      lines.push(
        `  border: ${Math.round(obj.stroke.width * 100) / 100}px ${obj.stroke.dashArray.length > 0 ? 'dashed' : 'solid'} ${normalizeHex(obj.stroke.color)};`
      );
    }
  }

  if (obj.opacity < 0.999) {
    lines.push(`  opacity: ${Math.round(obj.opacity * 100) / 100};`);
  }
  if (obj.blendMode && obj.blendMode !== 'normal') {
    lines.push(`  mix-blend-mode: ${obj.blendMode};`);
  }
  if (obj.effects?.dropShadow?.enabled) {
    const ds = obj.effects.dropShadow;
    const rgb = hexToRgb(ds.color);
    lines.push(
      `  box-shadow: ${ds.dx}px ${ds.dy}px ${ds.blur}px rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${Math.round(ds.opacity * 100) / 100});`
    );
  }
  if (obj.effects?.blur?.enabled && obj.effects.blur.radius > 0) {
    lines.push(`  filter: blur(${obj.effects.blur.radius}px);`);
  }

  lines.push('}');
  return lines.join('\n');
}

export function generateCssForSelection(
  objects: VectorObject[],
  includeUnnamed: boolean,
  gradients: VectorDocument['gradients']
): string {
  if (objects.length === 0) {
    return '/* Select one or more objects on the artboard to generate CSS. */';
  }
  return objects.map((obj) => generateCssForObject(obj, includeUnnamed, gradients)).join('\n\n');
}

export interface FlattenerAnalysis {
  transparentIds: string[];
  rasterAffectedIds: string[];
  overprintIds: string[];
  allAffectedIds: string[];
}

/**
 * Classifies objects for Flattener Preview (transparent objects, blend modes, live raster effects, overprints).
 */
export function analyzeDocumentFlattening(doc: VectorDocument): FlattenerAnalysis {
  const transparentIds: string[] = [];
  const rasterAffectedIds: string[] = [];
  const overprintIds: string[] = [];
  const allSet = new Set<string>();

  for (const obj of Object.values(doc.objects)) {
    if (!obj.visible) continue;
    const isTransparent =
      obj.opacity < 0.999 ||
      obj.blendMode !== 'normal' ||
      Boolean(obj.opacityMask?.enabled);
    const hasRasterEffect =
      Boolean(obj.effects?.dropShadow?.enabled) ||
      Boolean(obj.effects?.innerShadow?.enabled) ||
      Boolean(obj.effects?.glow?.enabled) ||
      Boolean(obj.effects?.blur?.enabled) ||
      Boolean(obj.liveEffects?.some((fx) => fx.enabled && fx.type.startsWith('3d-')));
    const isOverprint = Boolean(obj.overprintFill || obj.overprintStroke);

    if (isTransparent) {
      transparentIds.push(obj.id);
      allSet.add(obj.id);
    }
    if (hasRasterEffect) {
      rasterAffectedIds.push(obj.id);
      allSet.add(obj.id);
    }
    if (isOverprint) {
      overprintIds.push(obj.id);
      allSet.add(obj.id);
    }
  }

  return {
    transparentIds,
    rasterAffectedIds,
    overprintIds,
    allAffectedIds: Array.from(allSet),
  };
}

export type DocInfoCategory =
  | 'document'
  | 'objects'
  | 'fonts'
  | 'graphic-styles'
  | 'spot-colors'
  | 'patterns'
  | 'gradients'
  | 'images';

export interface DocInfoRow {
  label: string;
  value: string;
}

export function buildDocumentInfoReport(
  doc: VectorDocument,
  activeArtboard: Artboard,
  category: DocInfoCategory,
  selectedObjects: VectorObject[],
  selectionOnly: boolean
): DocInfoRow[] {
  const pool = selectionOnly ? selectedObjects : Object.values(doc.objects);
  switch (category) {
    case 'document':
      return [
        { label: 'Name', value: doc.name },
        { label: 'Format', value: `.vmp v${doc.version}` },
        { label: 'Color Mode', value: doc.colorMode },
        { label: 'ICC Profile', value: (doc.iccProfile ?? 'swop-v2').toUpperCase() },
        { label: 'Resolution', value: `${doc.resolution} PPI` },
        { label: 'Units', value: doc.units },
        { label: 'Bleed', value: `${doc.bleed} px` },
        { label: 'Artboards', value: `${doc.artboards.length} (${activeArtboard.width}×${activeArtboard.height})` },
        { label: 'Layers', value: String(doc.layers.length) },
        { label: 'Slices', value: String(doc.slices?.length ?? 0) },
      ];
    case 'objects': {
      const paths = pool.filter((o) => o.type === 'path').length;
      const openPaths = pool.filter((o) => o.type === 'path' && !o.pathData?.closed).length;
      const closedPaths = paths - openPaths;
      const compounds = pool.filter((o) => Boolean(o.isCompoundPath)).length;
      const groups = pool.filter((o) => o.type === 'group').length;
      const texts = pool.filter((o) => o.type === 'text').length;
      const images = pool.filter((o) => o.type === 'image').length;
      const anchors = pool.reduce((sum, o) => sum + (o.pathData?.points.length ?? 0), 0);
      return [
        { label: selectionOnly ? 'Selected Objects' : 'Total Objects', value: String(pool.length) },
        { label: 'Paths (Open / Closed)', value: `${paths} (${openPaths} / ${closedPaths})` },
        { label: 'Shapes', value: String(pool.filter((o) => ['rect', 'ellipse', 'polygon', 'star', 'line'].includes(o.type)).length) },
        { label: 'Compound Paths', value: String(compounds) },
        { label: 'Groups', value: String(groups) },
        { label: 'Type Objects', value: String(texts) },
        { label: 'Images', value: String(images) },
        { label: 'Anchor Points', value: String(anchors) },
      ];
    }
    case 'fonts': {
      const fontCounts = new Map<string, number>();
      for (const o of pool) {
        if (o.type === 'text') {
          const key = `${o.fontFamily || 'Inter'} (${o.fontWeight || 400})`;
          fontCounts.set(key, (fontCounts.get(key) ?? 0) + 1);
        }
      }
      if (fontCounts.size === 0) return [{ label: 'Fonts Used', value: 'None' }];
      return Array.from(fontCounts.entries()).map(([font, count]) => ({
        label: font,
        value: `${count} frame${count === 1 ? '' : 's'}`,
      }));
    }
    case 'graphic-styles': {
      const styles = doc.graphicStyles ?? [];
      if (selectionOnly) {
        const ids = new Set(pool.map((o) => o.graphicStyleId).filter(Boolean));
        return [{ label: 'Applied Styles', value: String(ids.size) }];
      }
      return styles.length === 0
        ? [{ label: 'Saved Styles', value: '0' }]
        : styles.map((s) => ({ label: s.name, value: s.blendMode }));
    }
    case 'spot-colors': {
      const spots = doc.swatches.filter((s) => s.isSpot);
      if (spots.length === 0) return [{ label: 'Spot Swatches', value: 'None' }];
      return spots.map((s) => ({ label: s.name, value: normalizeHex(s.color) }));
    }
    case 'patterns': {
      const pats = Object.values(doc.patterns ?? {});
      if (pats.length === 0) return [{ label: 'Patterns', value: 'None' }];
      return pats.map((p) => ({ label: p.name, value: `${p.tileMode} (${p.width}×${p.height})` }));
    }
    case 'gradients': {
      const grads = Object.values(doc.gradients);
      if (grads.length === 0) return [{ label: 'Gradients', value: 'None' }];
      return grads.map((g) => ({ label: g.name, value: `${g.type} (${g.stops.length} stops)` }));
    }
    case 'images': {
      const imgs = pool.filter((o) => o.type === 'image');
      if (imgs.length === 0) return [{ label: 'Placed Images', value: 'None' }];
      return imgs.map((img) => ({
        label: img.linkInfo?.filename ?? img.name,
        value: `${img.linkInfo?.status ?? 'embedded'} · ${Math.round(img.width)}×${Math.round(img.height)}px`,
      }));
    }
  }
}

/**
 * Matches objects against a reference object using Magic Wand settings.
 */
export function selectMatchingMagicWandObjects(
  doc: VectorDocument,
  reference: VectorObject,
  settings: MagicWandSettings
): string[] {
  const colorDist = (a: string, b: string) => {
    const ra = hexToRgb(a);
    const rb = hexToRgb(b);
    return Math.sqrt((ra.r - rb.r) ** 2 + (ra.g - rb.g) ** 2 + (ra.b - rb.b) ** 2);
  };
  const maxDist = Math.sqrt(255 * 255 * 3);

  const out: string[] = [];
  for (const obj of Object.values(doc.objects)) {
    if (!obj.visible || obj.locked) continue;
    let matches = true;

    if (settings.matchFillColor) {
      if (obj.fill.type !== reference.fill.type) {
        matches = false;
      } else if (obj.fill.type === 'solid') {
        const tol = (settings.fillTolerance / 100) * maxDist;
        if (colorDist(obj.fill.color, reference.fill.color) > tol) matches = false;
      }
    }
    if (matches && settings.matchStrokeColor) {
      if (obj.stroke.type !== reference.stroke.type) {
        matches = false;
      } else if (obj.stroke.type === 'solid') {
        const tol = (settings.strokeTolerance / 100) * maxDist;
        if (colorDist(obj.stroke.color, reference.stroke.color) > tol) matches = false;
      }
    }
    if (matches && settings.matchStrokeWeight) {
      if (Math.abs(obj.stroke.width - reference.stroke.width) > settings.strokeWeightTolerance) {
        matches = false;
      }
    }
    if (matches && settings.matchOpacity) {
      if (Math.abs(obj.opacity - reference.opacity) * 100 > settings.opacityTolerance) {
        matches = false;
      }
    }
    if (matches && settings.matchBlendMode) {
      if (obj.blendMode !== reference.blendMode) matches = false;
    }

    if (matches) out.push(obj.id);
  }
  return out;
}

/**
 * Generates an SVG filter matrix string for Separations Preview plate filtering.
 */
export function computeSeparationsColorFilter(
  hex: string,
  plates: { cyan: boolean; magenta: boolean; yellow: boolean; black: boolean }
): string {
  const cmyk = hexToCmyk(hex);
  const c = plates.cyan ? cmyk.c : 0;
  const m = plates.magenta ? cmyk.m : 0;
  const y = plates.yellow ? cmyk.y : 0;
  const k = plates.black ? cmyk.k : 0;
  const r = Math.round(255 * (1 - c / 100) * (1 - k / 100));
  const g = Math.round(255 * (1 - m / 100) * (1 - k / 100));
  const b = Math.round(255 * (1 - y / 100) * (1 - k / 100));
  return `#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

export interface GlyphBlock {
  id: string;
  label: string;
  glyphs: string[];
}

export const UNICODE_GLYPH_BLOCKS: GlyphBlock[] = [
  {
    id: 'punctuation',
    label: 'Punctuation & Typography',
    glyphs: ['—', '–', '…', '‘', '’', '“', '”', '«', '»', '•', '·', '†', '‡', '§', '¶', '©', '®', '™', '°', '′', '″', '¿', '¡'],
  },
  {
    id: 'currency',
    label: 'Currency',
    glyphs: ['$', '€', '£', '¥', '৳', '₹', '¢', '₩', '₽', '₺', '₴', '฿', '₫', '₱', '₪', 'CHF'],
  },
  {
    id: 'arrows',
    label: 'Arrows & Dingbats',
    glyphs: ['←', '→', '↑', '↓', '↔', '↕', '↖', '↗', '↘', '↙', '⇐', '⇒', '⇔', '↩', '↪', '★', '☆', '♦', '♥', '♠', '♣', '✓', '✕', '◆'],
  },
  {
    id: 'math',
    label: 'Math & Fractions',
    glyphs: ['±', '×', '÷', '≠', '≈', '≤', '≥', '∞', '∑', '∏', '√', 'π', 'Δ', 'Ω', 'μ', '¼', '½', '¾', '⅓', '⅔', '⅛', '⅜', '⅝', '⅞'],
  },
  {
    id: 'bangla',
    label: 'বাংলা (Bengali)',
    glyphs: ['অ', 'আ', 'ই', 'ঈ', 'উ', 'ঊ', 'ঋ', 'এ', 'ঐ', 'ও', 'ঔ', 'ক', 'খ', 'গ', 'ঘ', 'চ', 'ছ', 'জ', 'ঝ', 'ট', 'ঠ', 'ড', 'ঢ', 'ত', 'থ', 'দ', 'ধ', 'ন', 'প', 'ফ', 'ব', 'ভ', 'ম', 'য', 'র', 'ল', 'শ', 'ষ', 'স', 'হ', 'ড়', '০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯', '৳', '।'],
  },
  {
    id: 'latin-ext',
    label: 'Latin Extended',
    glyphs: ['À', 'Á', 'Â', 'Ã', 'Ä', 'Å', 'Æ', 'Ç', 'È', 'É', 'Ê', 'Ë', 'Ì', 'Í', 'Î', 'Ï', 'Ñ', 'Ò', 'Ó', 'Ô', 'Õ', 'Ö', 'Ø', 'Ù', 'Ú', 'Û', 'Ü', 'Ý', 'ß', 'à', 'á', 'â', 'ã', 'ä', 'å', 'æ', 'ç', 'é', 'ñ', 'ö', 'ü'],
  },
];

/**
 * Parses CSV text into Variable names and Data Sets for the Variables panel.
 */
export function parseVariablesCsv(
  csvText: string,
  existingVars: DocumentVariable[]
): { headers: string[]; dataSets: VariableDataSet[] } {
  const rows = csvText
    .split(/\r?\n/)
    .map((r) => r.trim())
    .filter(Boolean)
    .map((line) => {
      const cells: string[] = [];
      let cur = '';
      let inQuotes = false;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') {
          if (inQuotes && line[i + 1] === '"') {
            cur += '"';
            i++;
          } else {
            inQuotes = !inQuotes;
          }
        } else if (ch === ',' && !inQuotes) {
          cells.push(cur.trim());
          cur = '';
        } else {
          cur += ch;
        }
      }
      cells.push(cur.trim());
      return cells;
    });

  if (rows.length < 2) return { headers: [], dataSets: [] };
  const headers = rows[0].filter(Boolean);
  const dataSets: VariableDataSet[] = rows.slice(1).map((cols, idx) => {
    const values: Record<string, string> = {};
    headers.forEach((h, i) => {
      values[h] = cols[i] ?? '';
      const matched = existingVars.find((v) => v.name === h);
      if (matched) values[matched.name] = cols[i] ?? '';
    });
    return {
      id: `ds_${Date.now()}_${idx}`,
      name: `Data Set ${idx + 1}`,
      values,
    };
  });
  return { headers, dataSets };
}

/**
 * Applies a VariableDataSet to a document draft (mutates text/visibility/color on bound objects).
 */
export function applyVariableDataSet(
  draft: VectorDocument,
  dataSet: VariableDataSet
): number {
  let updated = 0;
  for (const v of draft.variables ?? []) {
    const obj = draft.objects[v.objectId];
    if (!obj || !(v.name in dataSet.values)) continue;
    const raw = dataSet.values[v.name];
    if (v.kind === 'text' && obj.type === 'text') {
      obj.text = raw;
      updated++;
    } else if (v.kind === 'visibility') {
      const lower = raw.toLowerCase();
      obj.visible = !(lower === 'false' || lower === '0' || lower === 'hide' || lower === 'no');
      updated++;
    } else if (v.kind === 'color' && /^#[0-9a-fA-F]{3,8}$/.test(raw.trim())) {
      obj.fill = { ...obj.fill, type: 'solid', color: normalizeHex(raw.trim()) };
      updated++;
    }
  }
  return updated;
}

export interface AssetLibraryItem {
  id: string;
  name: string;
  kind: 'color' | 'object';
  color?: string;
  objectSnapshot?: VectorObject;
  createdAt: string;
}

export interface AssetLibraryCollection {
  id: string;
  name: string;
  items: AssetLibraryItem[];
}

export const LIBRARIES_STORAGE_KEY = 'vm_asset_libraries_v1';

export function loadLocalLibraries(): AssetLibraryCollection[] {
  try {
    if (typeof window === 'undefined') return [];
    const raw = window.localStorage.getItem(LIBRARIES_STORAGE_KEY);
    if (!raw) {
      return [
        {
          id: 'lib_brand_kit',
          name: 'Brand Essentials',
          items: [
            { id: 'item_sky', name: 'Primary Sky', kind: 'color', color: '#0EA5E9', createdAt: new Date().toISOString() },
            { id: 'item_ink', name: 'Studio Ink', kind: 'color', color: '#0F172A', createdAt: new Date().toISOString() },
            { id: 'item_accent', name: 'Coral Accent', kind: 'color', color: '#F97316', createdAt: new Date().toISOString() },
          ],
        },
      ];
    }
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveLocalLibraries(libs: AssetLibraryCollection[]): void {
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(LIBRARIES_STORAGE_KEY, JSON.stringify(libs));
    }
  } catch {
    // ignore storage quota errors
  }
}

export function formatCommentsShareSummary(comments: ReviewCommentItem[], docName: string): string {
  const lines = [`Review Summary — ${docName} (${comments.length} comment${comments.length === 1 ? '' : 's'})`];
  for (const c of comments) {
    lines.push(`[${c.resolved ? 'Resolved' : 'Open'}] ${c.author}: ${c.text}`);
    for (const r of c.replies) {
      lines.push(`  ↳ ${r.author}: ${r.text}`);
    }
  }
  return lines.join('\n');
}

export function createCustomBrushFromPreset(name: string, patch: Partial<CustomBrushItem>): CustomBrushItem {
  return {
    id: `brush_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    name: name.trim() || 'Custom Brush',
    type: patch.type ?? 'calligraphic',
    size: patch.size ?? 12,
    angle: patch.angle ?? 35,
    roundness: patch.roundness ?? 0.45,
    spacing: patch.spacing ?? 1.2,
    scatter: patch.scatter ?? 0.1,
  };
}
