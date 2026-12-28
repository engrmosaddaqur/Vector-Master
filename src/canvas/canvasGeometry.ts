import { VectorObject } from '../engine/types';

export interface SimpleRectBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Point2D {
  x: number;
  y: number;
}

/**
 * Collects a root object ID and all nested descendant IDs without duplicates.
 */
export function collectSubtreeIds(
  root: VectorObject,
  objects: Record<string, VectorObject>
): string[] {
  const ids: string[] = [];
  const seen = new Set<string>();
  const stack = [root.id];
  while (stack.length > 0) {
    const id = stack.pop()!;
    if (seen.has(id)) continue;
    seen.add(id);
    ids.push(id);
    const cur = objects[id];
    if (cur?.childrenIds?.length) {
      for (const cid of cur.childrenIds) {
        stack.push(cid);
      }
    }
  }
  return ids;
}

/**
 * Computes the world-space center point of a vector object from its bounding box.
 */
export function computeObjectWorldCenter(obj: Pick<VectorObject, 'x' | 'y' | 'width' | 'height'>): Point2D {
  return {
    x: obj.x + obj.width / 2,
    y: obj.y + obj.height / 2,
  };
}

/**
 * Tests whether a 2D point falls within an axis-aligned rectangle (inclusive).
 */
export function isPointInRectBounds(pt: Point2D, rect: SimpleRectBounds): boolean {
  return (
    pt.x >= rect.x &&
    pt.x <= rect.x + rect.width &&
    pt.y >= rect.y &&
    pt.y <= rect.y + rect.height
  );
}
