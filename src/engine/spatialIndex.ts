export interface BBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface SpatialEntry<T = string> {
  id: string;
  bounds: BBox;
  data?: T;
}

function intersects(a: BBox, b: BBox): boolean {
  return (
    a.x <= b.x + b.width &&
    a.x + a.width >= b.x &&
    a.y <= b.y + b.height &&
    a.y + a.height >= b.y
  );
}

function containsPoint(b: BBox, px: number, py: number, pad = 0): boolean {
  return (
    px >= b.x - pad &&
    px <= b.x + b.width + pad &&
    py >= b.y - pad &&
    py <= b.y + b.height + pad
  );
}

/**
 * Quadtree spatial index for fast O(log N) canvas hit-testing,
 * marquee range queries, viewport culling, and neighbor lookups.
 */
export class SpatialQuadtree<T = string> {
  private readonly maxItems: number;
  private readonly maxDepth: number;
  private readonly depth: number;
  readonly bounds: BBox;
  private items: SpatialEntry<T>[] = [];
  private children: SpatialQuadtree<T>[] | null = null;

  constructor(bounds: BBox, depth = 0, maxItems = 10, maxDepth = 7) {
    this.bounds = bounds;
    this.depth = depth;
    this.maxItems = maxItems;
    this.maxDepth = maxDepth;
  }

  private subdivide(): void {
    const hw = this.bounds.width / 2;
    const hh = this.bounds.height / 2;
    const { x, y } = this.bounds;
    const nextDepth = this.depth + 1;
    this.children = [
      new SpatialQuadtree<T>({ x, y, width: hw, height: hh }, nextDepth, this.maxItems, this.maxDepth),
      new SpatialQuadtree<T>({ x: x + hw, y, width: hw, height: hh }, nextDepth, this.maxItems, this.maxDepth),
      new SpatialQuadtree<T>({ x, y: y + hh, width: hw, height: hh }, nextDepth, this.maxItems, this.maxDepth),
      new SpatialQuadtree<T>({ x: x + hw, y: y + hh, width: hw, height: hh }, nextDepth, this.maxItems, this.maxDepth),
    ];

    const existing = this.items;
    this.items = [];
    for (const item of existing) {
      this.insertIntoChildrenOrStay(item);
    }
  }

  private insertIntoChildrenOrStay(entry: SpatialEntry<T>): void {
    if (!this.children) {
      this.items.push(entry);
      return;
    }
    const matching = this.children.filter((c) => intersects(c.bounds, entry.bounds));
    if (matching.length === 1) {
      matching[0].insert(entry);
    } else {
      // Spans multiple quadrants — keep at this internal node to avoid duplicate hits
      this.items.push(entry);
    }
  }

  insert(entry: SpatialEntry<T>): void {
    if (!intersects(this.bounds, entry.bounds) && this.depth > 0) return;

    if (this.children) {
      this.insertIntoChildrenOrStay(entry);
      return;
    }

    this.items.push(entry);
    if (this.items.length > this.maxItems && this.depth < this.maxDepth) {
      this.subdivide();
    }
  }

  queryRect(range: BBox, out: SpatialEntry<T>[] = []): SpatialEntry<T>[] {
    if (!intersects(this.bounds, range)) return out;
    for (const item of this.items) {
      if (intersects(item.bounds, range)) {
        out.push(item);
      }
    }
    if (this.children) {
      for (const child of this.children) {
        child.queryRect(range, out);
      }
    }
    return out;
  }

  queryPoint(px: number, py: number, pad = 4, out: SpatialEntry<T>[] = []): SpatialEntry<T>[] {
    if (!containsPoint(this.bounds, px, py, pad)) return out;
    for (const item of this.items) {
      if (containsPoint(item.bounds, px, py, pad)) {
        out.push(item);
      }
    }
    if (this.children) {
      for (const child of this.children) {
        child.queryPoint(px, py, pad, out);
      }
    }
    return out;
  }
}

export function buildSpatialIndexFromBounds(entries: SpatialEntry[]): SpatialQuadtree {
  if (entries.length === 0) {
    return new SpatialQuadtree({ x: -2000, y: -2000, width: 8000, height: 8000 });
  }
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const e of entries) {
    minX = Math.min(minX, e.bounds.x);
    minY = Math.min(minY, e.bounds.y);
    maxX = Math.max(maxX, e.bounds.x + e.bounds.width);
    maxY = Math.max(maxY, e.bounds.y + e.bounds.height);
  }
  const pad = 400;
  const tree = new SpatialQuadtree({
    x: minX - pad,
    y: minY - pad,
    width: Math.max(200, maxX - minX + pad * 2),
    height: Math.max(200, maxY - minY + pad * 2),
  });
  for (const e of entries) {
    tree.insert(e);
  }
  return tree;
}
