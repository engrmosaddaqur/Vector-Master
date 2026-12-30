import { nextId } from '../engine/pathEngine';
import type { VectorObject } from '../engine/types';

export interface ClipboardTree {
  roots: string[];
  objects: Record<string, VectorObject>;
}

/**
 * Deep-clone a captured clipboard subtree with fresh IDs, remapped parent/child
 * links, and an offset applied to every root object.
 */
export function cloneSubtreeForPaste(
  tree: ClipboardTree,
  offset: number
): { rootIds: string[]; items: VectorObject[] } {
  const idMap = new Map<string, string>();
  const allClones: Record<string, VectorObject> = {};

  for (const oldId of Object.keys(tree.objects)) {
    const src = tree.objects[oldId];
    const cloned = structuredClone(src);
    const newId = nextId(src.type === 'group' ? 'grp' : 'obj');
    idMap.set(oldId, newId);
    cloned.id = newId;
    allClones[oldId] = cloned;
  }

  for (const oldId of Object.keys(allClones)) {
    const cloned = allClones[oldId];
    const isRoot = tree.roots.includes(oldId);
    if (isRoot) {
      cloned.name = `${cloned.name} Copy`;
      cloned.x += offset;
      cloned.y += offset;
      cloned.parentId = null;
    } else if (cloned.parentId) {
      cloned.parentId = idMap.get(cloned.parentId) ?? null;
    }
    if (cloned.childrenIds?.length) {
      cloned.childrenIds = cloned.childrenIds.map((cid) => idMap.get(cid) ?? cid);
    }
  }

  return {
    rootIds: tree.roots.map((rid) => idMap.get(rid)!).filter(Boolean),
    items: Object.values(allClones),
  };
}

/**
 * Capture the selected root objects and all nested descendants from a document
 * object map into a self-contained clipboard tree snapshot.
 */
export function collectObjectTreeFromDoc(
  selected: VectorObject[],
  allObjects: Record<string, VectorObject>
): ClipboardTree {
  const captured: Record<string, VectorObject> = {};
  const visit = (obj: VectorObject) => {
    if (captured[obj.id]) return;
    captured[obj.id] = structuredClone(obj);
    if (obj.childrenIds?.length) {
      for (const cid of obj.childrenIds) {
        const child = allObjects[cid];
        if (child) visit(child);
      }
    }
  };
  for (const root of selected) {
    visit(root);
  }
  return {
    roots: selected.map((o) => o.id),
    objects: captured,
  };
}
