import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import type { VectorDocument } from './types';
import type {
  SwatchesFile,
  VmPackDocument,
  VmPackManifest,
} from './vmpack.types';
import {
  vectorDocToVmPackBundle,
  vmPackBundleToVectorDoc,
} from './vmpackValidator';
import { migrateVmPack, validateVmPack } from './vmpack.migration';
import type { EmbeddedAssetPayload } from '../export/svgExporter';

export interface PackedVmPackArchive {
  zipBytes: Uint8Array;
  manifest: VmPackManifest;
  document: VmPackDocument;
  swatches: SwatchesFile;
  embeddedAssets: Record<string, EmbeddedAssetPayload>;
}

export interface UnpackedVmPackArchive {
  doc: VectorDocument;
  manifest: VmPackManifest;
  vmPackDoc: VmPackDocument;
  swatches: SwatchesFile;
  embeddedAssets: Record<string, EmbeddedAssetPayload>;
  migrated: boolean;
  warnings: string[];
  errors: string[];
}

function base64ToBytes(b64: string): Uint8Array {
  const clean = b64.replace(/^data:[^;]+;base64,/, '');
  if (typeof atob === 'function') {
    const bin = atob(clean);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
    return out;
  }
  return new Uint8Array(Buffer.from(clean, 'base64'));
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return typeof btoa === 'function' ? btoa(binary) : Buffer.from(bytes).toString('base64');
}

function parseDataUrl(src: string): { mimeType: string; base64: string } | null {
  const match = /^data:([^;,]+);base64,(.+)$/s.exec(src);
  if (!match) return null;
  return { mimeType: match[1], base64: match[2] };
}

function extFromMime(mime: string): string {
  const m = mime.toLowerCase();
  if (m.includes('jpeg') || m.includes('jpg')) return 'jpg';
  if (m.includes('webp')) return 'webp';
  if (m.includes('svg')) return 'svg';
  return 'png';
}

/**
 * Extracts a deduplicated EmbeddedAssetPayload map from a live VectorDocument
 * aligned with vectorDocToVmPackBundle's assetRefId order.
 */
export function extractEmbeddedAssetsFromVectorDoc(
  doc: VectorDocument
): Record<string, EmbeddedAssetPayload> {
  const map: Record<string, EmbeddedAssetPayload> = {};
  const srcToId = new Map<string, string>();
  let nextIdx = 1;

  const visit = (objId: string) => {
    const obj = doc.objects[objId];
    if (!obj) return;
    if (obj.type === 'group' && obj.childrenIds) {
      obj.childrenIds.forEach(visit);
      return;
    }
    if (obj.type === 'image' && obj.src) {
      if (srcToId.has(obj.src)) return;
      const parsed = parseDataUrl(obj.src);
      if (!parsed) return;
      const id = `asset_${nextIdx}`;
      nextIdx += 1;
      srcToId.set(obj.src, id);
      map[id] = parsed;
    }
  };

  for (const lyr of doc.layers) {
    lyr.objectIds.forEach(visit);
  }
  return map;
}

/**
 * Packs a live VectorDocument into a real portable `.vmpack` ZIP archive
 * containing manifest.json, document.json, swatches.json, and deduplicated assets/*.
 */
export function packVectorDocToVmPackZip(doc: VectorDocument): PackedVmPackArchive {
  const bundle = vectorDocToVmPackBundle(doc);
  const embeddedAssets = extractEmbeddedAssetsFromVectorDoc(doc);

  const files: Record<string, Uint8Array> = {};
  // Ensure manifest asset paths match extracted asset MIME extensions
  const updatedAssets = bundle.manifest.assets.map((asset) => {
    const payload = embeddedAssets[asset.id];
    if (!payload) return asset;
    const ext = extFromMime(payload.mimeType);
    const assetPath = `assets/${asset.id}.${ext}`;
    const bytes = base64ToBytes(payload.base64);
    files[assetPath] = bytes;
    return {
      ...asset,
      path: assetPath,
      mimeType: payload.mimeType,
      byteSize: bytes.byteLength,
    };
  });

  const manifest: VmPackManifest = {
    ...bundle.manifest,
    assets: updatedAssets,
  };

  files['manifest.json'] = strToU8(JSON.stringify(manifest, null, 2));
  files['document.json'] = strToU8(JSON.stringify(bundle.document, null, 2));
  files['swatches.json'] = strToU8(JSON.stringify(bundle.swatches, null, 2));

  const zipBytes = zipSync(files, { level: 6 });
  return {
    zipBytes,
    manifest,
    document: bundle.document,
    swatches: bundle.swatches,
    embeddedAssets,
  };
}

/**
 * Unpacks a `.vmpack` ZIP archive, runs validation & deterministic schema migration,
 * rehydrates embedded raster assets, and converts back to a runtime VectorDocument.
 */
export function unpackVmPackZipToVectorDoc(zipBytes: Uint8Array): UnpackedVmPackArchive {
  const entries = unzipSync(zipBytes);
  const readJson = <T,>(name: string): T => {
    const raw = entries[name];
    if (!raw) {
      throw new Error(`Missing required archive entry: ${name}`);
    }
    return JSON.parse(strFromU8(raw)) as T;
  };

  const rawManifest = readJson<VmPackManifest>('manifest.json');
  const rawDocument = readJson<VmPackDocument>(rawManifest.entries?.document || 'document.json');
  const rawSwatches = readJson<SwatchesFile>(rawManifest.entries?.swatches || 'swatches.json');

  const migratedRes = migrateVmPack(rawManifest, rawDocument, rawSwatches, '1.0.0');
  const validation = validateVmPack(
    migratedRes.manifest,
    migratedRes.document,
    migratedRes.swatches
  );

  const errors = validation.errors.map((e) => `${e.path}: ${e.message}`);
  const warnings = [
    ...migratedRes.warnings,
    ...validation.warnings.map((w) => `${w.path}: ${w.message}`),
  ];

  const embeddedAssets: Record<string, EmbeddedAssetPayload> = {};
  for (const asset of migratedRes.manifest.assets ?? []) {
    const bytes = entries[asset.path];
    if (bytes) {
      embeddedAssets[asset.id] = {
        mimeType: asset.mimeType || 'image/png',
        base64: bytesToBase64(bytes),
      };
    } else {
      warnings.push(`Embedded asset missing from archive: ${asset.path}`);
    }
  }

  const converted = vmPackBundleToVectorDoc({
    manifest: migratedRes.manifest,
    document: migratedRes.document,
    swatches: migratedRes.swatches,
  });

  // Rehydrate image src data URLs when asset payloads are present
  const assetByNodeId = new Map<string, string>();
  const scanNodes = (nodes: VmPackDocument['layers'][number]['children']) => {
    for (const n of nodes) {
      if (n.type === 'raster') {
        const p = embeddedAssets[n.assetRefId];
        if (p) assetByNodeId.set(n.id, `data:${p.mimeType};base64,${p.base64}`);
      } else if (n.type === 'group') {
        scanNodes(n.children);
      }
    }
  };
  for (const l of migratedRes.document.layers) scanNodes(l.children);

  for (const [id, dataUrl] of assetByNodeId.entries()) {
    const obj = converted.doc.objects[id];
    if (obj && obj.type === 'image') {
      obj.src = dataUrl;
    }
  }

  return {
    doc: converted.doc,
    manifest: migratedRes.manifest,
    vmPackDoc: migratedRes.document,
    swatches: migratedRes.swatches,
    embeddedAssets,
    migrated: migratedRes.migrated,
    warnings: [...warnings, ...converted.warnings],
    errors,
  };
}
