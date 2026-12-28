import { createDefaultFill, createDefaultStroke, createNewDocument, createVectorObject } from './documentFactory';
import { pathDataToSvgD, svgDToPathData } from './pathEngine';
import { renderDocumentThumbnailSvg } from '../export/svgThumbnails';
import { GradientDef, SwatchItem, VectorDocument, VectorObject } from './types';

export const VM_SCHEMA_VERSION = '1.0.0';
export const FALLBACK_SWATCH_HEX = '#38BDF8';

export type VmBuildTarget = 'windows' | 'android' | 'web';

export interface VmManifest {
  format: 'vm' | 'vmpack';
  schemaVersion: string;
  app: {
    name: string;
    minSupportedVersion: string;
    buildTarget: VmBuildTarget;
  };
  documentId: string;
  title: string;
  units: string;
  colorSpace: string;
  dpi: number;
  savedAt: string;
  contentHash: string;
  warnings: string[];
  assetCount: number;
}

export interface VmAssetEntry {
  id: string;
  name: string;
  mimeType: string;
  sha256: string;
  dataUrl: string;
}

export interface VmSwatchGroup {
  id: string;
  name: string;
  items: Array<
    | {
        id: string;
        type: 'solid';
        name: string;
        isGlobal?: boolean;
        isSpot?: boolean;
        color: { space: 'srgb' | 'cmyk'; hex: string; alpha: number };
      }
    | {
        id: string;
        type: 'linearGradient' | 'radialGradient';
        name: string;
        angleDeg: number;
        stops: Array<{ offset: number; color: { space: 'srgb'; hex: string; alpha: number } }>;
      }
  >;
}

export interface VmDocumentJson {
  schemaVersion: string;
  app: VmManifest['app'];
  document: {
    id: string;
    title: string;
    units: VectorDocument['units'];
    colorSpace: 'sRGB' | 'CMYK';
    dpi: number;
    artboards: Array<{
      id: string;
      name: string;
      x: number;
      y: number;
      width: number;
      height: number;
      bleed: { top: number; right: number; bottom: number; left: number };
    }>;
  };
  swatches: {
    groups: VmSwatchGroup[];
  };
  layers: Array<{
    id: string;
    name: string;
    colorTag: string;
    visible: boolean;
    locked: boolean;
    opacity: number;
    blendMode: string;
    children: Array<Record<string, unknown>>;
  }>;
  /** Full lossless snapshot for zero-data-loss round-trips inside Vector Master */
  nativeSnapshot?: VectorDocument;
}

export interface VmPackageEnvelope {
  format: 'vm' | 'vmpack';
  manifest: VmManifest;
  document: VmDocumentJson;
  swatches: { groups: VmSwatchGroup[] };
  assets: VmAssetEntry[];
  thumbnails: {
    previewSvg: string;
  };
}

export interface VmasePaletteFile {
  format: 'vmase';
  schemaVersion: string;
  name: string;
  swatches: Array<{
    id: string;
    name: string;
    color: string;
    isGlobal?: boolean;
    isSpot?: boolean;
    group?: string;
  }>;
}

export function detectBuildTarget(): VmBuildTarget {
  if (typeof window === 'undefined') return 'web';
  if ((window as unknown as { electronAPI?: unknown }).electronAPI) return 'windows';
  if (typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent)) return 'android';
  return 'web';
}

/** Deterministic fast hex integrity digest (safe synchronously across Web, Electron, Android & Node tests) */
export function computeIntegrityHashHex(payload: string): string {
  let h1 = 0xdeadbeef ^ payload.length;
  let h2 = 0x41c6ce57 ^ payload.length;
  for (let i = 0; i < payload.length; i += 1) {
    const ch = payload.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  const a = (h2 >>> 0).toString(16).padStart(8, '0');
  const b = (h1 >>> 0).toString(16).padStart(8, '0');
  const lenHex = payload.length.toString(16).padStart(8, '0');
  return `vmh1-${a}${b}${lenHex}`;
}

export async function computeSha256Hex(payload: string): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle && typeof TextEncoder !== 'undefined') {
    const bytes = new TextEncoder().encode(payload);
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  return computeIntegrityHashHex(payload);
}

function buildSwatchGroups(doc: VectorDocument): VmSwatchGroup[] {
  const brandItems = doc.swatches.map((sw) => ({
    id: sw.id,
    type: 'solid' as const,
    name: sw.name,
    isGlobal: sw.isGlobal,
    isSpot: sw.isSpot,
    color: {
      space: doc.colorMode === 'CMYK' ? ('cmyk' as const) : ('srgb' as const),
      hex: sw.color,
      alpha: 1,
    },
  }));
  const gradItems = Object.values(doc.gradients ?? {}).map((g: GradientDef) => ({
    id: g.id,
    type: g.type === 'radial' ? ('radialGradient' as const) : ('linearGradient' as const),
    name: g.name,
    angleDeg: g.angle ?? 45,
    stops: g.stops.map((st) => ({
      offset: st.offset,
      color: { space: 'srgb' as const, hex: st.color, alpha: st.opacity ?? 1 },
    })),
  }));
  const groups: VmSwatchGroup[] = [
    { id: 'swg_brand', name: 'Document Swatches', items: brandItems },
  ];
  if (gradItems.length > 0) {
    groups.push({ id: 'swg_gradients', name: 'Gradients', items: gradItems });
  }
  return groups;
}

function serializeObjectNode(obj: VectorObject, doc: VectorDocument, assetMap: Map<string, VmAssetEntry>): Record<string, unknown> {
  const fillRef = obj.fill.globalSwatchId && doc.swatches.some((s) => s.id === obj.fill.globalSwatchId)
    ? { type: 'swatchRef', refId: obj.fill.globalSwatchId }
    : obj.fill.type === 'none'
      ? { type: 'none' }
      : { type: obj.fill.type, color: { space: 'srgb', hex: obj.fill.color, alpha: 1 } };

  const node: Record<string, unknown> = {
    id: obj.id,
    type: obj.type,
    name: obj.name,
    visible: obj.visible,
    locked: obj.locked,
    transform: {
      tx: obj.x,
      ty: obj.y,
      sx: obj.scaleX ?? 1,
      sy: obj.scaleY ?? 1,
      rotationDeg: obj.rotation || 0,
      width: obj.width,
      height: obj.height,
    },
    appearance: {
      fill: fillRef,
      stroke: {
        color: { space: 'srgb', hex: obj.stroke.color, alpha: 1 },
        width: obj.stroke.width,
        cap: obj.stroke.lineCap ?? 'round',
        join: obj.stroke.lineJoin ?? 'round',
        dashArray: obj.stroke.dashArray ?? [],
      },
      opacity: obj.opacity,
      blendMode: obj.blendMode,
      effects: obj.effects,
    },
  };

  if (obj.pathData) {
    node.geometry = {
      closed: obj.pathData.closed,
      d: pathDataToSvgD(obj.pathData),
    };
  }
  if (obj.type === 'text') {
    node.text = {
      value: obj.text ?? '',
      fontFamily: obj.fontFamily,
      fontSize: obj.fontSize,
      fontWeight: obj.fontWeight,
      textAlign: obj.textAlign,
      lineHeight: obj.lineHeight,
      letterSpacing: obj.letterSpacing,
    };
  }
  if (obj.type === 'image' && obj.src) {
    const existing = Array.from(assetMap.values()).find((a) => a.dataUrl === obj.src);
    const assetId = existing?.id ?? `asset_${assetMap.size + 1}`;
    if (!existing) {
      const mimeMatch = /^data:([^;]+);/.exec(obj.src);
      assetMap.set(assetId, {
        id: assetId,
        name: obj.name || assetId,
        mimeType: mimeMatch?.[1] ?? 'image/png',
        sha256: computeIntegrityHashHex(obj.src),
        dataUrl: obj.src,
      });
    }
    node.assetRef = assetId;
  }
  if (obj.childrenIds && obj.childrenIds.length > 0) {
    node.children = obj.childrenIds
      .map((cid) => doc.objects[cid])
      .filter((c): c is VectorObject => Boolean(c))
      .map((c) => serializeObjectNode(c, doc, assetMap));
  }
  return node;
}

export function buildVmPackage(
  doc: VectorDocument,
  format: 'vm' | 'vmpack' = 'vmpack',
  buildTarget: VmBuildTarget = detectBuildTarget()
): VmPackageEnvelope {
  const assetMap = new Map<string, VmAssetEntry>();
  const swatchGroups = buildSwatchGroups(doc);
  const appMeta: VmManifest['app'] = {
    name: 'Vector Master',
    minSupportedVersion: '0.1.0',
    buildTarget,
  };

  const docJson: VmDocumentJson = {
    schemaVersion: VM_SCHEMA_VERSION,
    app: appMeta,
    document: {
      id: doc.id,
      title: doc.name,
      units: doc.units,
      colorSpace: doc.colorMode === 'CMYK' ? 'CMYK' : 'sRGB',
      dpi: doc.resolution ?? 72,
      artboards: doc.artboards.map((ab) => ({
        id: ab.id,
        name: ab.name,
        x: ab.x,
        y: ab.y,
        width: ab.width,
        height: ab.height,
        bleed: {
          top: doc.bleed ?? 0,
          right: doc.bleed ?? 0,
          bottom: doc.bleed ?? 0,
          left: doc.bleed ?? 0,
        },
      })),
    },
    swatches: { groups: swatchGroups },
    layers: doc.layers.map((lyr) => ({
      id: lyr.id,
      name: lyr.name,
      colorTag: lyr.color,
      visible: lyr.visible,
      locked: lyr.locked,
      opacity: 1,
      blendMode: 'normal',
      children: lyr.objectIds
        .map((oid) => doc.objects[oid])
        .filter((o): o is VectorObject => Boolean(o))
        .map((o) => serializeObjectNode(o, doc, assetMap)),
    })),
    nativeSnapshot: doc,
  };

  const contentHash = computeIntegrityHashHex(JSON.stringify(docJson));
  const previewSvg = (() => {
    try {
      return renderDocumentThumbnailSvg(doc);
    } catch {
      return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 90"></svg>';
    }
  })();

  const assets = Array.from(assetMap.values());
  const manifest: VmManifest = {
    format,
    schemaVersion: VM_SCHEMA_VERSION,
    app: appMeta,
    documentId: doc.id,
    title: doc.name,
    units: doc.units,
    colorSpace: doc.colorMode === 'CMYK' ? 'CMYK' : 'sRGB',
    dpi: doc.resolution ?? 72,
    savedAt: new Date().toISOString(),
    contentHash,
    warnings: [],
    assetCount: assets.length,
  };

  return {
    format,
    manifest,
    document: docJson,
    swatches: { groups: swatchGroups },
    assets,
    thumbnails: { previewSvg },
  };
}

export function serializeToVmString(doc: VectorDocument, format: 'vm' | 'vmpack' = 'vm'): string {
  return JSON.stringify(buildVmPackage(doc, format), null, 2);
}

const KNOWN_NODE_TYPES = new Set([
  'rect',
  'ellipse',
  'polygon',
  'star',
  'line',
  'path',
  'text',
  'image',
  'group',
]);

export interface ParseVmResult {
  doc: VectorDocument;
  manifest: VmManifest;
  warnings: string[];
  unsupportedNodes: Array<{ id: string; rawPayload: unknown; unsupported: true }>;
}

/**
 * Crash-safe loader for .vm and .vmpack packages:
 * - Verifies manifest contentHash
 * - Falls back safely on broken swatchRef entries (logs warning in manifest/warnings)
 * - Preserves unknown node types via unsupported: true + rawPayload instead of throwing
 */
export function parseVmPackage(rawJson: string): ParseVmResult {
  const parsed = JSON.parse(rawJson) as Partial<VmPackageEnvelope> & Partial<VmDocumentJson>;
  const warnings: string[] = [];
  const unsupportedNodes: Array<{ id: string; rawPayload: unknown; unsupported: true }> = [];

  const docJson: VmDocumentJson | undefined =
    parsed.document && typeof parsed.document === 'object' && !('artboards' in (parsed.document as unknown as Record<string, unknown>))
      ? (parsed.document as VmDocumentJson)
      : 'layers' in parsed && 'document' in parsed
        ? (parsed as VmDocumentJson)
        : undefined;

  if (!docJson || !docJson.document || !Array.isArray(docJson.layers)) {
    throw new Error('Invalid .vm / .vmpack file structure.');
  }

  const computedHash = computeIntegrityHashHex(JSON.stringify(docJson));
  if (parsed.manifest?.contentHash && parsed.manifest.contentHash !== computedHash) {
    warnings.push('Manifest integrity hash mismatch — file may have been edited externally.');
  }

  const swatchGroups = parsed.swatches?.groups ?? docJson.swatches?.groups ?? [];
  const validSwatchIds = new Set<string>();
  const swatchColorMap = new Map<string, string>();
  const importedSwatches: SwatchItem[] = [];

  for (const grp of swatchGroups) {
    for (const item of grp.items ?? []) {
      if (item.type === 'solid') {
        validSwatchIds.add(item.id);
        swatchColorMap.set(item.id, item.color?.hex || FALLBACK_SWATCH_HEX);
        importedSwatches.push({
          id: item.id,
          name: item.name || item.color?.hex || 'Swatch',
          color: item.color?.hex || FALLBACK_SWATCH_HEX,
          isGlobal: item.isGlobal,
          isSpot: item.isSpot,
          custom: true,
        });
      }
    }
  }

  const resolveFillFromNode = (fill: Record<string, unknown> | undefined, nodeId: string) => {
    if (!fill) return createDefaultFill({ color: FALLBACK_SWATCH_HEX });
    if (fill.type === 'none') return createDefaultFill({ type: 'none', color: FALLBACK_SWATCH_HEX });
    if (fill.type === 'swatchRef') {
      const refId = String(fill.refId ?? '');
      if (validSwatchIds.has(refId)) {
        return createDefaultFill({
          color: swatchColorMap.get(refId) ?? FALLBACK_SWATCH_HEX,
          globalSwatchId: refId,
        });
      }
      warnings.push(`Broken swatchRef "${refId}" on node "${nodeId}" — fell back to ${FALLBACK_SWATCH_HEX}.`);
      return createDefaultFill({ color: FALLBACK_SWATCH_HEX });
    }
    const c = fill.color as { hex?: string; alpha?: number } | undefined;
    return createDefaultFill({
      color: c?.hex ?? FALLBACK_SWATCH_HEX,
    });
  };

  let doc: VectorDocument;
  if (docJson.nativeSnapshot && typeof docJson.nativeSnapshot === 'object' && docJson.nativeSnapshot.objects) {
    doc = structuredClone(docJson.nativeSnapshot);
    // Validate reference integrity even on native snapshots
    for (const obj of Object.values(doc.objects)) {
      if (obj.fill?.globalSwatchId && !doc.swatches.some((s) => s.id === obj.fill.globalSwatchId)) {
        warnings.push(`Broken swatchRef "${obj.fill.globalSwatchId}" on "${obj.name}" — fell back to default color.`);
        obj.fill.color = obj.fill.color || FALLBACK_SWATCH_HEX;
        obj.fill.globalSwatchId = undefined;
      }
    }
  } else {
    const ab0 = docJson.document.artboards?.[0];
    doc = createNewDocument({
      name: docJson.document.title || 'Imported VM',
      width: ab0?.width || 1200,
      height: ab0?.height || 800,
      units: docJson.document.units || 'px',
      colorMode: docJson.document.colorSpace === 'CMYK' ? 'CMYK' : 'RGB',
      starterContent: false,
    });
    doc.id = docJson.document.id || doc.id;
    doc.resolution = docJson.document.dpi || 72;
    if (importedSwatches.length > 0) doc.swatches = importedSwatches;
    doc.layers = [];
    doc.objects = {};

    const assetLookup = new Map<string, string>();
    for (const a of parsed.assets ?? []) {
      assetLookup.set(a.id, a.dataUrl);
    }

    for (const lyr of docJson.layers) {
      const objectIds: string[] = [];
      for (const rawNode of lyr.children ?? []) {
        const nodeId = String(rawNode.id ?? `node_${objectIds.length + 1}`);
        const nodeType = String(rawNode.type ?? 'unknown');
        if (!KNOWN_NODE_TYPES.has(nodeType)) {
          unsupportedNodes.push({ id: nodeId, rawPayload: rawNode, unsupported: true });
          warnings.push(`Unsupported node type "${nodeType}" (${nodeId}) preserved as raw payload.`);
          continue;
        }
        const tr = (rawNode.transform as Record<string, number> | undefined) ?? {};
        const ap = (rawNode.appearance as Record<string, unknown> | undefined) ?? {};
        const st = (ap.stroke as Record<string, unknown> | undefined) ?? {};
        const stCol = (st.color as { hex?: string; alpha?: number } | undefined) ?? {};
        const geom = (rawNode.geometry as { d?: string; closed?: boolean } | undefined) ?? {};
        const txt = (rawNode.text as Record<string, unknown> | undefined) ?? {};
        const assetRef = rawNode.assetRef ? assetLookup.get(String(rawNode.assetRef)) : undefined;

        const created = createVectorObject(nodeType as VectorObject['type'], lyr.id, {
          id: nodeId,
          name: String(rawNode.name ?? nodeType),
          visible: rawNode.visible !== false,
          locked: Boolean(rawNode.locked),
          x: Number(tr.tx ?? 0),
          y: Number(tr.ty ?? 0),
          width: Number(tr.width ?? 120),
          height: Number(tr.height ?? 80),
          rotation: Number(tr.rotationDeg ?? 0),
          fill: resolveFillFromNode(ap.fill as Record<string, unknown> | undefined, nodeId),
          stroke: createDefaultStroke({
            color: stCol.hex ?? '#0F172A',
            width: Number(st.width ?? 0),
            type: Number(st.width ?? 0) > 0 ? 'solid' : 'none',
          }),
          opacity: Number(ap.opacity ?? 1),
          pathData: geom.d ? svgDToPathData(geom.d) : undefined,
          text: typeof txt.value === 'string' ? txt.value : undefined,
          fontFamily: typeof txt.fontFamily === 'string' ? txt.fontFamily : undefined,
          fontSize: typeof txt.fontSize === 'number' ? txt.fontSize : undefined,
          src: assetRef,
        });
        doc.objects[created.id] = created;
        objectIds.push(created.id);
      }
      doc.layers.push({
        id: lyr.id,
        name: lyr.name || 'Layer',
        color: lyr.colorTag || '#1A73E8',
        visible: lyr.visible !== false,
        locked: Boolean(lyr.locked),
        expanded: true,
        objectIds,
      });
    }
    if (doc.layers.length > 0) doc.activeLayerId = doc.layers[0].id;
  }

  const manifest: VmManifest = {
    format: parsed.manifest?.format ?? 'vm',
    schemaVersion: docJson.schemaVersion || VM_SCHEMA_VERSION,
    app: docJson.app || { name: 'Vector Master', minSupportedVersion: '0.1.0', buildTarget: detectBuildTarget() },
    documentId: doc.id,
    title: doc.name,
    units: doc.units,
    colorSpace: doc.colorMode === 'CMYK' ? 'CMYK' : 'sRGB',
    dpi: doc.resolution ?? 72,
    savedAt: parsed.manifest?.savedAt ?? new Date().toISOString(),
    contentHash: computedHash,
    warnings: [...(parsed.manifest?.warnings ?? []), ...warnings],
    assetCount: parsed.assets?.length ?? 0,
  };

  return { doc, manifest, warnings: manifest.warnings, unsupportedNodes };
}

/** Export swatches in Vector Master's native .vmase palette schema */
export function serializeVmase(swatches: SwatchItem[], paletteName: string): string {
  const file: VmasePaletteFile = {
    format: 'vmase',
    schemaVersion: VM_SCHEMA_VERSION,
    name: paletteName,
    swatches: swatches.map((sw) => ({
      id: sw.id,
      name: sw.name,
      color: sw.color,
      isGlobal: sw.isGlobal,
      isSpot: sw.isSpot,
    })),
  };
  return JSON.stringify(file, null, 2);
}

/** Parse .vmase palette OR legacy JSON swatch array */
export function parseVmaseOrPaletteJson(rawJson: string): Array<{ name: string; color: string; isGlobal?: boolean; isSpot?: boolean }> {
  const parsed = JSON.parse(rawJson);
  const items = Array.isArray(parsed)
    ? parsed
    : parsed && typeof parsed === 'object' && Array.isArray(parsed.swatches)
      ? parsed.swatches
      : null;
  if (!items) {
    throw new Error('Invalid palette format. Expected .vmase object or JSON array.');
  }
  const out: Array<{ name: string; color: string; isGlobal?: boolean; isSpot?: boolean }> = [];
  for (const c of items) {
    if (typeof c === 'string' && c.trim()) {
      out.push({ name: c.trim(), color: c.trim() });
    } else if (c && typeof c === 'object' && typeof c.color === 'string') {
      out.push({
        name: typeof c.name === 'string' && c.name ? c.name : c.color,
        color: c.color,
        isGlobal: Boolean(c.isGlobal),
        isSpot: Boolean(c.isSpot),
      });
    }
  }
  return out;
}
