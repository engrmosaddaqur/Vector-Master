import { simplifyPathData } from '../engine/pathEngine';
import { VectorDocument } from '../engine/types';

/**
 * Removes an object and cleans up references from layers and parent groups on a mutable draft.
 * Returns true if the object existed and was removed.
 */
export function removeObjectFromDraft(draft: VectorDocument, objectId: string): boolean {
  const target = draft.objects[objectId];
  if (!target) return false;
  delete draft.objects[objectId];
  for (const layer of draft.layers) {
    layer.objectIds = layer.objectIds.filter((id) => id !== objectId);
  }
  for (const obj of Object.values(draft.objects)) {
    if (obj.childrenIds?.includes(objectId)) {
      obj.childrenIds = obj.childrenIds.filter((id) => id !== objectId);
    }
  }
  return true;
}

/**
 * Assigns a safe fallback font family to a text object on a mutable draft.
 * Returns true if a text object was updated.
 */
export function assignFallbackFontOnDraft(
  draft: VectorDocument,
  objectId: string,
  fallbackFont = 'Noto Sans'
): boolean {
  const target = draft.objects[objectId];
  if (!target || target.type !== 'text') return false;
  target.fontFamily = fallbackFont;
  return true;
}

/**
 * Simplifies a vector object's primary path and any compound subpaths on a mutable draft.
 */
export function simplifyObjectPathOnDraft(
  draft: VectorDocument,
  objectId: string,
  tolerance = 4.0
): { before: number; after: number } {
  let before = 0;
  let after = 0;
  const target = draft.objects[objectId];
  if (!target) return { before, after };
  if (target.pathData?.points?.length) {
    before += target.pathData.points.length;
    target.pathData = simplifyPathData(target.pathData, tolerance);
    after += target.pathData.points.length;
  }
  if (target.compoundPaths?.length) {
    target.compoundPaths = target.compoundPaths.map((p) => {
      before += p.points?.length ?? 0;
      const next = simplifyPathData(p, tolerance);
      after += next.points?.length ?? 0;
      return next;
    });
  }
  return { before, after };
}
