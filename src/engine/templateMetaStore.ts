import { renderDocumentThumbnailSvg } from '../export/svgThumbnails';
import { DesignTemplate } from '../presets/templateHelpers';
import { VectorDocument } from './types';

export interface SavedUserTemplate {
  id: string;
  name: string;
  category: string;
  subCategory?: string;
  description: string;
  width: number;
  height: number;
  artboards: number;
  accentColor: string;
  tags: string[];
  createdAt: string;
  previewSvg: string;
  doc: VectorDocument;
}

export interface TemplateMetaSnapshot {
  favorites: string[];
  recents: string[];
  customTags: Record<string, string[]>;
  userTemplates: SavedUserTemplate[];
}

const FAVORITES_KEY = 'vm_tpl_favorites_v1';
const RECENTS_KEY = 'vm_tpl_recents_v1';
const CUSTOM_TAGS_KEY = 'vm_tpl_custom_tags_v1';
const USER_TEMPLATES_KEY = 'vm_user_templates_v1';

function readJson<T>(key: string, fallback: T): T {
  try {
    if (typeof localStorage === 'undefined') return fallback;
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(key, JSON.stringify(value));
    }
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function loadFavoriteTemplateIds(): string[] {
  const list = readJson<unknown>(FAVORITES_KEY, []);
  return Array.isArray(list) ? list.filter((x): x is string => typeof x === 'string') : [];
}

export function toggleFavoriteTemplate(tplId: string): string[] {
  const current = loadFavoriteTemplateIds();
  const next = current.includes(tplId)
    ? current.filter((id) => id !== tplId)
    : [tplId, ...current];
  writeJson(FAVORITES_KEY, next);
  return next;
}

export function loadRecentTemplateIds(): string[] {
  const list = readJson<unknown>(RECENTS_KEY, []);
  return Array.isArray(list) ? list.filter((x): x is string => typeof x === 'string') : [];
}

export function recordRecentTemplate(tplId: string, maxItems = 16): string[] {
  const current = loadRecentTemplateIds().filter((id) => id !== tplId);
  const next = [tplId, ...current].slice(0, maxItems);
  writeJson(RECENTS_KEY, next);
  return next;
}

export function loadAllCustomTags(): Record<string, string[]> {
  const raw = readJson<unknown>(CUSTOM_TAGS_KEY, {});
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  return raw as Record<string, string[]>;
}

export function addCustomTagToTemplate(tplId: string, rawTag: string): Record<string, string[]> {
  const tag = rawTag.trim().replace(/\s+/g, ' ').slice(0, 28);
  if (!tag) return loadAllCustomTags();
  const all = loadAllCustomTags();
  const existing = all[tplId] ?? [];
  if (existing.some((t) => t.toLowerCase() === tag.toLowerCase())) return all;
  const next = { ...all, [tplId]: [...existing, tag] };
  writeJson(CUSTOM_TAGS_KEY, next);
  return next;
}

export function removeCustomTagFromTemplate(tplId: string, tag: string): Record<string, string[]> {
  const all = loadAllCustomTags();
  const existing = all[tplId] ?? [];
  const filtered = existing.filter((t) => t !== tag);
  const next = { ...all };
  if (filtered.length > 0) {
    next[tplId] = filtered;
  } else {
    delete next[tplId];
  }
  writeJson(CUSTOM_TAGS_KEY, next);
  return next;
}

export function getAllUniqueCustomTags(tagMap: Record<string, string[]>): string[] {
  const set = new Set<string>();
  for (const list of Object.values(tagMap)) {
    for (const tag of list) {
      if (tag.trim()) set.add(tag.trim());
    }
  }
  return Array.from(set).sort((a, b) => a.localeCompare(b));
}

export function deriveTemplateSubCategories(tpl: Pick<DesignTemplate, 'name' | 'description' | 'category' | 'width' | 'height' | 'artboards' | 'tags'>): string[] {
  const subs = new Set<string>();
  const hay = `${tpl.name} ${tpl.description} ${tpl.category} ${(tpl.tags ?? []).join(' ')}`.toLowerCase();

  if ((tpl.artboards ?? 1) > 1) subs.add('Multi-Page');
  if (hay.includes('two-sided') || hay.includes('double-sided') || hay.includes('2-sided') || (tpl.category === 'Visiting Card' && (tpl.artboards ?? 1) >= 2)) {
    subs.add('Double-Sided');
  }
  if (tpl.width > tpl.height * 1.1) subs.add('Landscape');
  else if (tpl.height > tpl.width * 1.1) subs.add('Portrait');
  else subs.add('Square');

  if (/\b(bilingual|bangla|bengali|en\/bn)\b/.test(hay)) subs.add('Bilingual (EN/BN)');
  if (/\b(tri-?fold|trifold)\b/.test(hay)) subs.add('Tri-Fold');
  if (/\b(bi-?fold|bifold)\b/.test(hay)) subs.add('Bi-Fold');
  if (/\b(minimal|clean|swiss|mono)\b/.test(hay)) subs.add('Minimal');
  if (/\b(corporate|executive|enterprise|business|professional|office|finance)\b/.test(hay)) subs.add('Corporate');
  if (/\b(dark|noir|obsidian|midnight|black|neon|cyber)\b/.test(hay)) subs.add('Dark Style');
  if (/\b(event|summit|conference|festival|wedding|invitation|concert|workshop)\b/.test(hay)) subs.add('Event');
  if (/\b(medical|clinic|hospital|school|university|academy|student|teacher|tech|saas|startup|creative|agency)\b/.test(hay)) {
    subs.add('Industry');
  }

  return Array.from(subs);
}

export function listUserTemplates(): SavedUserTemplate[] {
  const list = readJson<unknown>(USER_TEMPLATES_KEY, []);
  return Array.isArray(list) ? (list as SavedUserTemplate[]) : [];
}

export function saveUserTemplateFromDoc(
  doc: VectorDocument,
  meta: { name?: string; category?: string; description?: string; tags?: string[] } = {}
): SavedUserTemplate[] {
  const ab = doc.artboards[0] ?? { width: 1080, height: 1080 };
  const entry: SavedUserTemplate = {
    id: `utpl_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    name: (meta.name || doc.name || 'My Template').trim(),
    category: meta.category || 'My Templates',
    description: (meta.description || `Custom saved template (${ab.width}×${ab.height} px)`).trim(),
    width: ab.width,
    height: ab.height,
    artboards: Math.max(1, doc.artboards.length),
    accentColor: '#0284C7',
    tags: (meta.tags ?? ['My Template']).filter(Boolean),
    createdAt: new Date().toISOString(),
    previewSvg: renderDocumentThumbnailSvg(doc),
    doc: structuredClone(doc),
  };
  const next = [entry, ...listUserTemplates()];
  writeJson(USER_TEMPLATES_KEY, next);
  return next;
}

export function deleteUserTemplate(id: string): SavedUserTemplate[] {
  const next = listUserTemplates().filter((t) => t.id !== id);
  writeJson(USER_TEMPLATES_KEY, next);
  return next;
}

export function loadTemplateMetaSnapshot(): TemplateMetaSnapshot {
  return {
    favorites: loadFavoriteTemplateIds(),
    recents: loadRecentTemplateIds(),
    customTags: loadAllCustomTags(),
    userTemplates: listUserTemplates(),
  };
}

export function restoreTemplateMetaSnapshot(snapshot: Partial<TemplateMetaSnapshot>): void {
  if (Array.isArray(snapshot.favorites)) writeJson(FAVORITES_KEY, snapshot.favorites);
  if (Array.isArray(snapshot.recents)) writeJson(RECENTS_KEY, snapshot.recents);
  if (snapshot.customTags && typeof snapshot.customTags === 'object') writeJson(CUSTOM_TAGS_KEY, snapshot.customTags);
  if (Array.isArray(snapshot.userTemplates)) writeJson(USER_TEMPLATES_KEY, snapshot.userTemplates);
}
