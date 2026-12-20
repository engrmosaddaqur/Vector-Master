import { cubicBounds } from '../engine/bezierMath';
import {
  Artboard,
  ColorValue,
  EffectNode,
  GroupNode,
  LayerNode,
  PaintRef,
  PathCommand,
  PathNode,
  RasterNode,
  SceneNode,
  SwatchesFile,
  TextNode,
  Transform2D,
  VmPackDocument,
} from '../engine/vmpack.types';
import {
  CompiledBaseNode,
  CompiledEffect,
  CompiledGradientDef,
  CompiledGroupNode,
  CompiledPaint,
  CompiledPathNode,
  CompiledRasterNode,
  CompiledScene,
  CompiledSceneNode,
  CompiledStroke,
  CompiledTextNode,
  ExportRect,
  ExportScope,
  ResolvedSwatchEntry,
} from './exportPipeline.types';

const FALLBACK_HEX = '#000000';
const PDF_RASTER_EFFECT_TYPES = new Set(['dropShadow', 'gaussianBlur', 'innerGlow']);

export interface AssetPayload {
  id: string;
  path: string;
  mimeType: string;
  dataUrl?: string;
}

export interface SceneCompileOptions {
  scope: ExportScope;
  artboard: Artboard;
  includeBleed: boolean;
  clipToArtboard: boolean;
  outlineText: boolean;
  /** Default true: skip hidden layers/nodes */
  skipHidden?: boolean;
  /** Default false: optionally skip locked layers/nodes */
  skipLocked?: boolean;
  /** Required when scope === 'selection' */
  selectedNodeIds?: string[];
  /** Decimal precision for compiled SVG path data (default 2) */
  precision?: number;
  /** Resolved binary/dataUrl assets indexed by asset id */
  assets?: Record<string, AssetPayload>;
  /** Optional OpenType/HarfBuzz text-to-outline callback */
  textOutliner?: (node: TextNode) => string | null;
}

export function roundCoord(value: number, precision = 2): number {
  if (!Number.isFinite(value)) return 0;
  const factor = Math.pow(10, Math.max(0, Math.min(6, precision)));
  const r = Math.round(value * factor) / factor;
  return Object.is(r, -0) ? 0 : r;
}

export function computeArtboardBoxes(ab: Artboard): { trimBox: ExportRect; bleedBox: ExportRect } {
  const trimBox: ExportRect = {
    x: ab.x,
    y: ab.y,
    width: ab.width,
    height: ab.height,
  };
  const bleedBox: ExportRect = {
    x: ab.x - ab.bleed.left,
    y: ab.y - ab.bleed.top,
    width: ab.width + ab.bleed.left + ab.bleed.right,
    height: ab.height + ab.bleed.top + ab.bleed.bottom,
  };
  return { trimBox, bleedBox };
}

export function colorValueToHexAlpha(color: ColorValue): { hex: string; alpha: number } {
  const alpha = Math.max(0, Math.min(1, Number.isFinite(color.alpha) ? color.alpha : 1));
  if (color.hex && /^#[0-9A-Fa-f]{6}$/.test(color.hex)) {
    return { hex: color.hex.toUpperCase(), alpha };
  }
  if (color.rgba) {
    const [r, g, b, a] = color.rgba;
    const toHex = (v: number) =>
      Math.max(0, Math.min(255, Math.round(v * 255)))
        .toString(16)
        .padStart(2, '0')
        .toUpperCase();
    return {
      hex: `#${toHex(r)}${toHex(g)}${toHex(b)}`,
      alpha: Math.max(0, Math.min(1, alpha * (Number.isFinite(a) ? a : 1))),
    };
  }
  if (color.cmyk) {
    const [c, m, y, k] = color.cmyk.map((v) => Math.max(0, Math.min(100, v)) / 100);
    const toHex = (v: number) =>
      Math.max(0, Math.min(255, Math.round(v * 255)))
        .toString(16)
        .padStart(2, '0')
        .toUpperCase();
    const r = (1 - c) * (1 - k);
    const g = (1 - m) * (1 - k);
    const b = (1 - y) * (1 - k);
    return { hex: `#${toHex(r)}${toHex(g)}${toHex(b)}`, alpha };
  }
  return { hex: FALLBACK_HEX, alpha };
}

export function serializePathCommands(commands: PathCommand[], precision = 2): string {
  const parts: string[] = [];
  for (const cmd of commands) {
    if (cmd.op === 'M') {
      parts.push(`M ${roundCoord(cmd.x, precision)} ${roundCoord(cmd.y, precision)}`);
    } else if (cmd.op === 'L') {
      parts.push(`L ${roundCoord(cmd.x, precision)} ${roundCoord(cmd.y, precision)}`);
    } else if (cmd.op === 'C') {
      parts.push(
        `C ${roundCoord(cmd.x1, precision)} ${roundCoord(cmd.y1, precision)} ${roundCoord(cmd.x2, precision)} ${roundCoord(cmd.y2, precision)} ${roundCoord(cmd.x, precision)} ${roundCoord(cmd.y, precision)}`
      );
    } else if (cmd.op === 'Z') {
      parts.push('Z');
    }
  }
  return parts.join(' ');
}

function applyTransformPoint(x: number, y: number, t: Transform2D): { x: number; y: number } {
  const sx = x * t.sx;
  const sy = y * t.sy;
  if (!t.rotationDeg) {
    return { x: sx + t.tx, y: sy + t.ty };
  }
  const rad = (t.rotationDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  return {
    x: sx * cos - sy * sin + t.tx,
    y: sx * sin + sy * cos + t.ty,
  };
}

function combineTransforms(parent: Transform2D, child: Transform2D): Transform2D {
  const p = applyTransformPoint(child.tx, child.ty, parent);
  return {
    tx: p.x,
    ty: p.y,
    sx: parent.sx * child.sx,
    sy: parent.sy * child.sy,
    rotationDeg: parent.rotationDeg + child.rotationDeg,
  };
}

function identityTransform(): Transform2D {
  return { tx: 0, ty: 0, sx: 1, sy: 1, rotationDeg: 0 };
}

function expandBounds(
  acc: { minX: number; minY: number; maxX: number; maxY: number } | null,
  x: number,
  y: number
) {
  if (!acc) return { minX: x, minY: y, maxX: x, maxY: y };
  return {
    minX: Math.min(acc.minX, x),
    minY: Math.min(acc.minY, y),
    maxX: Math.max(acc.maxX, x),
    maxY: Math.max(acc.maxY, y),
  };
}

function computeNodeWorldBounds(
  node: SceneNode,
  parentTransform: Transform2D
): { minX: number; minY: number; maxX: number; maxY: number } | null {
  const world = combineTransforms(parentTransform, node.transform);

  if (node.type === 'group') {
    let acc: { minX: number; minY: number; maxX: number; maxY: number } | null = null;
    for (const ch of node.children) {
      const b = computeNodeWorldBounds(ch, world);
      if (!b) continue;
      acc = expandBounds(acc, b.minX, b.minY);
      acc = expandBounds(acc, b.maxX, b.maxY);
    }
    return acc;
  }

  if (node.type === 'path') {
    let acc: { minX: number; minY: number; maxX: number; maxY: number } | null = null;
    let cur = { x: 0, y: 0 };
    for (const cmd of node.geometry.commands) {
      if (cmd.op === 'M' || cmd.op === 'L') {
        const pt = applyTransformPoint(cmd.x, cmd.y, world);
        acc = expandBounds(acc, pt.x, pt.y);
        cur = { x: cmd.x, y: cmd.y };
      } else if (cmd.op === 'C') {
        const p0 = applyTransformPoint(cur.x, cur.y, world);
        const p1 = applyTransformPoint(cmd.x1, cmd.y1, world);
        const p2 = applyTransformPoint(cmd.x2, cmd.y2, world);
        const p3 = applyTransformPoint(cmd.x, cmd.y, world);
        const cb = cubicBounds({ p0, p1, p2, p3 });
        acc = expandBounds(acc, cb.minX, cb.minY);
        acc = expandBounds(acc, cb.maxX, cb.maxY);
        cur = { x: cmd.x, y: cmd.y };
      }
    }
    if (acc && node.appearance.stroke && node.appearance.stroke.width > 0) {
      const half = (node.appearance.stroke.width * Math.max(Math.abs(world.sx), Math.abs(world.sy))) / 2;
      acc = {
        minX: acc.minX - half,
        minY: acc.minY - half,
        maxX: acc.maxX + half,
        maxY: acc.maxY + half,
      };
    }
    return acc;
  }

  if (node.type === 'raster') {
    const corners = [
      applyTransformPoint(0, 0, world),
      applyTransformPoint(node.naturalWidth, 0, world),
      applyTransformPoint(node.naturalWidth, node.naturalHeight, world),
      applyTransformPoint(0, node.naturalHeight, world),
    ];
    let acc: { minX: number; minY: number; maxX: number; maxY: number } | null = null;
    for (const c of corners) acc = expandBounds(acc, c.x, c.y);
    return acc;
  }

  // Approximate text box + optional stroke half-width
  const lines = node.text.content.split(/\r?\n/);
  const maxChars = Math.max(1, ...lines.map((l) => l.length));
  const estWidth = maxChars * node.text.fontSize * 0.58;
  const lineH = (node.text.lineHeight ?? 1.2) * node.text.fontSize;
  const estHeight = Math.max(node.text.fontSize, lines.length * lineH);
  const corners = [
    applyTransformPoint(0, -node.text.fontSize, world),
    applyTransformPoint(estWidth, -node.text.fontSize, world),
    applyTransformPoint(estWidth, estHeight - node.text.fontSize, world),
    applyTransformPoint(0, estHeight - node.text.fontSize, world),
  ];
  let acc: { minX: number; minY: number; maxX: number; maxY: number } | null = null;
  for (const c of corners) acc = expandBounds(acc, c.x, c.y);
  if (acc && node.appearance.stroke && node.appearance.stroke.width > 0) {
    const half = (node.appearance.stroke.width * Math.max(Math.abs(world.sx), Math.abs(world.sy))) / 2;
    acc = {
      minX: acc.minX - half,
      minY: acc.minY - half,
      maxX: acc.maxX + half,
      maxY: acc.maxY + half,
    };
  }
  return acc;
}

export function computeSelectionWorldBounds(
  doc: VmPackDocument,
  selectedNodeIds: string[]
): ExportRect | null {
  const idSet = new Set(selectedNodeIds);
  if (idSet.size === 0) return null;

  let acc: { minX: number; minY: number; maxX: number; maxY: number } | null = null;

  const visit = (nodes: SceneNode[], parentTransform: Transform2D) => {
    for (const node of nodes) {
      if (idSet.has(node.id)) {
        const b = computeNodeWorldBounds(node, parentTransform);
        if (b) {
          acc = expandBounds(acc, b.minX, b.minY);
          acc = expandBounds(acc, b.maxX, b.maxY);
        }
        continue;
      }
      if (node.type === 'group') {
        visit(node.children, combineTransforms(parentTransform, node.transform));
      }
    }
  };

  for (const layer of doc.layers) {
    if (!layer.visible) continue;
    visit(layer.children, identityTransform());
  }

  if (!acc) return null;
  const { minX, minY, maxX, maxY } = acc as {
    minX: number;
    minY: number;
    maxX: number;
    maxY: number;
  };
  return {
    x: minX,
    y: minY,
    width: Math.max(1, maxX - minX),
    height: Math.max(1, maxY - minY),
  };
}

function buildSwatchMap(swatches: SwatchesFile): Map<string, ResolvedSwatchEntry> {
  const map = new Map<string, ResolvedSwatchEntry>();
  for (const group of swatches.groups) {
    for (const item of group.items) {
      if (item.type === 'solid') {
        map.set(item.id, { type: 'solid', id: item.id, color: item.color });
      } else {
        map.set(item.id, {
          type: 'gradient',
          id: item.id,
          gradType: item.type,
          angleDeg: item.angleDeg,
          stops: item.stops,
        });
      }
    }
  }
  return map;
}

function buildFallbackOutlinePath(node: TextNode, precision: number): string {
  // Deterministic bounding glyph bar fallback when an OpenType outliner is not injected
  const w = Math.max(node.text.fontSize, node.text.content.length * node.text.fontSize * 0.52);
  const h = node.text.fontSize * 0.8;
  const rw = roundCoord(w, precision);
  const rh = roundCoord(h, precision);
  return `M 0 ${-rh} L ${rw} ${-rh} L ${rw} 0 L 0 0 Z`;
}

export function compileSceneForExport(
  doc: VmPackDocument,
  swatches: SwatchesFile,
  options: SceneCompileOptions
): CompiledScene {
  const skipHidden = options.skipHidden ?? true;
  const skipLocked = options.skipLocked ?? false;
  const precision = options.precision ?? 2;
  const warnings: string[] = [];
  const swatchMap = buildSwatchMap(swatches);
  const gradientDefs = new Map<string, CompiledGradientDef>();
  const externalAssetMap = new Map<string, AssetPayload>();
  const selectionSet =
    options.scope === 'selection' ? new Set(options.selectedNodeIds ?? []) : null;

  const { trimBox, bleedBox } = computeArtboardBoxes(options.artboard);
  let exportBox: ExportRect = options.includeBleed ? bleedBox : trimBox;
  if (options.scope === 'selection') {
    const selBox = computeSelectionWorldBounds(doc, options.selectedNodeIds ?? []);
    if (selBox) {
      exportBox = selBox;
    } else {
      warnings.push('Selection scope had no visible matching nodes; fell back to artboard bounds.');
    }
  }

  const originShift = {
    tx: -exportBox.x,
    ty: -exportBox.y,
  };

  const resolvePaint = (ref: PaintRef): CompiledPaint => {
    if (ref.type === 'none') return { kind: 'none' };
    if (ref.type === 'color') {
      const { hex, alpha } = colorValueToHexAlpha(ref.color);
      return { kind: 'solid', hex, alpha };
    }
    const found = swatchMap.get(ref.refId);
    if (!found) {
      warnings.push(`Missing swatchRef "${ref.refId}"; substituted fallback color.`);
      return { kind: 'solid', hex: FALLBACK_HEX, alpha: 1, sourceSwatchId: ref.refId };
    }
    if (found.type === 'solid') {
      const { hex, alpha } = colorValueToHexAlpha(found.color);
      return { kind: 'solid', hex, alpha, sourceSwatchId: ref.refId };
    }
    const defId = `grad_${found.id}`;
    if (!gradientDefs.has(defId)) {
      gradientDefs.set(defId, {
        id: defId,
        type: found.gradType,
        angleDeg: found.angleDeg,
        stops: found.stops.map((st) => {
          const c = colorValueToHexAlpha(st.color);
          return { offset: Math.max(0, Math.min(1, st.offset)), hex: c.hex, alpha: c.alpha };
        }),
      });
    }
    return { kind: 'gradient', defId, sourceSwatchId: ref.refId };
  };

  const compileEffects = (effects: EffectNode[]): { list: CompiledEffect[]; pdfRaster: boolean } => {
    const list: CompiledEffect[] = [];
    let pdfRaster = false;
    for (const fx of effects) {
      const needs = fx.enabled && PDF_RASTER_EFFECT_TYPES.has(fx.type);
      if (needs) pdfRaster = true;
      list.push({
        id: fx.id,
        type: fx.type,
        enabled: fx.enabled,
        params: fx.params,
        requiresPdfRasterFallback: needs,
      });
    }
    return { list, pdfRaster };
  };

  const compileStroke = (stroke?: PathNode['appearance']['stroke']): CompiledStroke | undefined => {
    if (!stroke || stroke.width <= 0 || stroke.color.type === 'none') return undefined;
    return {
      paint: resolvePaint(stroke.color),
      width: stroke.width,
      cap: stroke.cap,
      join: stroke.join,
      miterLimit: stroke.miterLimit,
      dashArray: stroke.dashArray,
      dashOffset: stroke.dashOffset,
    };
  };

  const compileNode = (
    node: SceneNode,
    parentOpacity: number,
    inSelectedBranch: boolean
  ): CompiledSceneNode | null => {
    if (skipHidden && !node.visible) return null;
    if (skipLocked && node.locked) return null;

    const selectedHere = selectionSet === null || inSelectedBranch || selectionSet.has(node.id);
    const effectiveOpacity = Math.max(0, Math.min(1, parentOpacity * node.opacity));

    const base: Omit<CompiledBaseNode, 'effects' | 'requiresPdfRasterFallback'> = {
      id: node.id,
      name: node.name,
      opacity: effectiveOpacity,
      blendMode: node.blendMode,
      transform: { ...node.transform },
    };

    if (node.type === 'group') {
      const children: CompiledSceneNode[] = [];
      for (const ch of node.children) {
        const compiled = compileNode(ch, effectiveOpacity, selectedHere);
        if (compiled) children.push(compiled);
      }
      if (!selectedHere && children.length === 0) return null;
      const group: CompiledGroupNode = {
        ...base,
        kind: 'group',
        opacity: 1, // already multiplied into children for deterministic PDF/Canvas parity
        effects: [],
        requiresPdfRasterFallback: children.some((c) => c.requiresPdfRasterFallback),
        children,
        clippingMask: (node as GroupNode).clippingMask,
      };
      return group;
    }

    if (!selectedHere) return null;

    if (node.type === 'path') {
      const fx = compileEffects(node.appearance.effects);
      const out: CompiledPathNode = {
        ...base,
        kind: 'path',
        closed: node.geometry.closed,
        fillRule: node.geometry.fillRule ?? 'nonzero',
        pathData: serializePathCommands(node.geometry.commands, precision),
        fill: resolvePaint(node.appearance.fill),
        stroke: compileStroke(node.appearance.stroke),
        effects: fx.list,
        requiresPdfRasterFallback: fx.pdfRaster,
        clippingMask: node.appearance.clippingMask,
      };
      return out;
    }

    if (node.type === 'text') {
      const fx = compileEffects(node.appearance.effects);
      const fill = resolvePaint(node.appearance.fill);
      const stroke = compileStroke(node.appearance.stroke);

      if (options.outlineText) {
        const outlined = options.textOutliner?.(node) ?? buildFallbackOutlinePath(node, precision);
        const out: CompiledPathNode = {
          ...base,
          kind: 'path',
          closed: true,
          fillRule: 'nonzero',
          pathData: outlined,
          fill,
          stroke,
          effects: fx.list,
          requiresPdfRasterFallback: fx.pdfRaster,
          outlinedFromText: node.text.content,
        };
        return out;
      }

      const out: CompiledTextNode = {
        ...base,
        kind: 'text',
        content: node.text.content,
        fontFamily: node.text.fontFamily,
        fontStyle: node.text.fontStyle,
        fontSize: node.text.fontSize,
        lineHeight: node.text.lineHeight,
        letterSpacing: node.text.letterSpacing,
        align: node.text.align,
        fill,
        stroke,
        effects: fx.list,
        requiresPdfRasterFallback: fx.pdfRaster,
      };
      return out;
    }

    // Raster node
    const fx = compileEffects(node.appearance.effects);
    const rNode = node as RasterNode;
    const asset = options.assets?.[rNode.assetRefId];
    if (!asset) {
      warnings.push(`Missing raster asset "${rNode.assetRefId}" for node "${rNode.id}".`);
    } else if (!externalAssetMap.has(asset.id)) {
      externalAssetMap.set(asset.id, asset);
    }

    const out: CompiledRasterNode = {
      ...base,
      kind: 'raster',
      assetRefId: rNode.assetRefId,
      assetPath: asset?.path ?? `assets/${rNode.assetRefId}.png`,
      dataUrl: asset?.dataUrl,
      mimeType: asset?.mimeType ?? 'image/png',
      naturalWidth: rNode.naturalWidth,
      naturalHeight: rNode.naturalHeight,
      effects: fx.list,
      requiresPdfRasterFallback: fx.pdfRaster,
    };
    return out;
  };

  const compiledNodes: CompiledSceneNode[] = [];
  for (const layer of doc.layers as LayerNode[]) {
    if (skipHidden && !layer.visible) continue;
    if (skipLocked && layer.locked) continue;
    for (const child of layer.children) {
      const c = compileNode(child, layer.opacity, false);
      if (c) compiledNodes.push(c);
    }
  }

  const clipped = options.scope === 'selection' ? false : options.clipToArtboard;
  const clipDef = clipped
    ? {
        id: `clip_${options.artboard.id}`,
        rect: {
          x: 0,
          y: 0,
          width: roundCoord(exportBox.width, precision),
          height: roundCoord(exportBox.height, precision),
        },
      }
    : undefined;

  return {
    docId: doc.document.id,
    docTitle: doc.document.title,
    artboardId: options.artboard.id,
    artboardName: options.artboard.name,
    units: doc.document.units,
    dpi: doc.document.dpi,
    trimBox,
    bleedBox,
    exportBox,
    originShift,
    clipped,
    clipDef,
    gradients: Array.from(gradientDefs.values()),
    externalAssets: Array.from(externalAssetMap.values()),
    nodes: compiledNodes,
    warnings,
  };
}
