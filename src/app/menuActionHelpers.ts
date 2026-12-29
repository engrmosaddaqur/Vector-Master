import type { VectorDocument } from '../engine/types';

export type PreferencesTabId =
  | 'general'
  | 'selection'
  | 'type'
  | 'units'
  | 'guides'
  | 'plugins';

const PREFS_TAB_BY_ACTION: Record<string, PreferencesTabId> = {
  'edit:preferences': 'general',
  'edit:prefs:general': 'general',
  'edit:prefs:selection': 'selection',
  'edit:prefs:type': 'type',
  'edit:prefs:units': 'units',
  'edit:prefs:guides': 'guides',
  'edit:prefs:plugins': 'plugins',
};

/**
 * Maps an `edit:prefs:*` menu action ID to its corresponding Preferences dialog tab.
 */
export function resolvePrefsTabFromMenuAction(actionId: string): PreferencesTabId | null {
  return PREFS_TAB_BY_ACTION[actionId] ?? null;
}

/**
 * Returns all selectable top-level object IDs overlapping the active artboard.
 */
export function getArtboardScopedObjectIds(doc: VectorDocument, activeArtboardId: string): string[] {
  const ab = doc.artboards.find((a) => a.id === activeArtboardId) ?? doc.artboards[0];
  if (!ab) return [];
  const ids: string[] = [];
  for (const l of doc.layers) {
    if (!l.visible || l.locked) continue;
    for (const oid of l.objectIds) {
      const o = doc.objects[oid];
      if (!o || !o.visible || o.locked || o.parentId) continue;
      const ox = o.x ?? 0;
      const oy = o.y ?? 0;
      const ow = Math.max(1, o.width ?? 1);
      const oh = Math.max(1, o.height ?? 1);
      const overlaps =
        ox < ab.x + ab.width && ox + ow > ab.x && oy < ab.y + ab.height && oy + oh > ab.y;
      if (overlaps) ids.push(oid);
    }
  }
  return ids;
}
