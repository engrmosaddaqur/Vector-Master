import { createDefaultFill, createDefaultStroke, createNewDocument, createVectorObject } from './documentFactory';
import { pathDataToCubicSegments } from './bezierMath';
import { BlendModeType, PathData, VectorDocument, VectorObject } from './types';
import {
  BlendMode,
  ColorValue,
  DocumentUnits,
  EffectNode,
  LayerNode,
  PaintRef,
  PathCommand,
  PathNode,
  RasterNode,
  SceneNode,
  SwatchesFile,
  TextNode,
  VmPackDocument,
  VmPackManifest,
} from './vmpack.types';
import { computeIntegrityHashHex, detectBuildTarget } from './vmPackage';

export const CURRENT_VMPACK_SCHEMA_VERSION: `${number}.${number}.${number}` = '1.0.0';
export const CURRENT_APP_VERSION = '1.0.0';
const FALLBACK_COLOR_HEX = '#38BDF8';

const SEMVER_RE = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
const HEX6_RE = /^#[0-9A-Fa-f]{6}$/;
const VALID_UNITS = new Set<DocumentUnits>(['px', 'mm', 'cm', 'pt']);
const VALID_COLOR_SPACES = new Set(['sRGB', 'DisplayP3', 'CMYK']);
const VALID_NODE_TYPES = new Set(['path', 'text', 'raster', 'group']);
const KNOWN_EFFECT_TYPES = new Set(['dropShadow', 'gaussianBlur', 'innerGlow', 'offsetPath']);

export interface ValidationIssue {
  path: string;
  message: string;
}

export interface SchemaValidationResult {
  valid: boolean;
  errors: ValidationIssue[];
}

export interface SemverParts {
  major: number;
  minor: number;
  patch: number;
}

export function parseSemver(v: string): SemverParts | null {
  if (typeof v !== 'string' || !SEMVER_RE.test(v)) return null;
  const [major, minor, patch] = v.split('.').map(Number);
  return { major, minor, patch };
}

export function compareSemver(a: string, b: string): number {
  const pa = parseSemver(a);
  const pb = parseSemver(b);
  if (!pa || !pb) return 0;
  if (pa.major !== pb.major) return pa.major < pb.major ? -1 : 1;
  if (pa.minor !== pb.minor) return pa.minor < pb.minor ? -1 : 1;
  if (pa.patch !== pb.patch) return pa.patch < pb.patch ? -1 : 1;
  return 0;
}

function isFiniteNum(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

function isValidPathCommand(cmd: unknown): cmd is PathCommand {
  if (!cmd || typeof cmd !== 'object') return false;
  const c = cmd as Record<string, unknown>;
  if (c.op === 'Z') return true;
  if (c.op === 'M' || c.op === 'L') return isFiniteNum(c.x) && isFiniteNum(c.y);
  if (c.op === 'C') {
    return (
      isFiniteNum(c.x1) &&
      isFiniteNum(c.y1) &&
      isFiniteNum(c.x2) &&
      isFiniteNum(c.y2) &&
      isFiniteNum(c.x) &&
      isFiniteNum(c.y)
    );
  }
  return false;
}

function validateTransform(tr: unknown, path: string, errors: ValidationIssue[]): void {
  if (!tr || typeof tr !== 'object') {
    errors.push({ path, message: 'transform must be an object' });
    return;
  }
  const t = tr as Record<string, unknown>;
  if (!isFiniteNum(t.tx)) errors.push({ path: `${path}.tx`, message: 'tx must be a finite number' });
  if (!isFiniteNum(t.ty)) errors.push({ path: `${path}.ty`, message: 'ty must be a finite number' });
  if (!isFiniteNum(t.sx) || t.sx === 0) {
    errors.push({ path: `${path}.sx`, message: 'sx must be a non-zero finite number' });
  }
  if (!isFiniteNum(t.sy) || t.sy === 0) {
    errors.push({ path: `${path}.sy`, message: 'sy must be a non-zero finite number' });
  }
  if (!isFiniteNum(t.rotationDeg)) {
    errors.push({ path: `${path}.rotationDeg`, message: 'rotationDeg must be a finite number' });
  }
}

function validateSceneNode(node: unknown, path: string, errors: ValidationIssue[]): void {
  if (!node || typeof node !== 'object') {
    errors.push({ path, message: 'sceneNode must be an object' });
    return;
  }
  const n = node as Record<string, unknown>;
  if (typeof n.id !== 'string' || n.id.length < 1) {
    errors.push({ path: `${path}.id`, message: 'id must be a non-empty string' });
  }
  if (typeof n.type !== 'string' || !VALID_NODE_TYPES.has(n.type)) {
    errors.push({ path: `${path}.type`, message: 'type must be path, text, raster, or group' });
  }
  if (typeof n.name !== 'string') {
    errors.push({ path: `${path}.name`, message: 'name must be a string' });
  }
  if (typeof n.visible !== 'boolean') {
    errors.push({ path: `${path}.visible`, message: 'visible must be a boolean' });
  }
  if (typeof n.locked !== 'boolean') {
    errors.push({ path: `${path}.locked`, message: 'locked must be a boolean' });
  }
  if (!isFiniteNum(n.opacity) || n.opacity < 0 || n.opacity > 1) {
    errors.push({ path: `${path}.opacity`, message: 'opacity must be between 0 and 1' });
  }
  if (typeof n.blendMode !== 'string') {
    errors.push({ path: `${path}.blendMode`, message: 'blendMode must be a string' });
  }
  validateTransform(n.transform, `${path}.transform`, errors);

  if (n.type === 'path' && n.geometry && typeof n.geometry === 'object') {
    const g = n.geometry as { commands?: unknown };
    if (Array.isArray(g.commands)) {
      g.commands.forEach((cmd, idx) => {
        if (!isValidPathCommand(cmd)) {
          errors.push({ path: `${path}.geometry.commands[${idx}]`, message: 'Invalid or non-finite path command' });
        }
      });
    }
  }
  if (n.type === 'group' && Array.isArray(n.children)) {
    n.children.forEach((child, idx) => validateSceneNode(child, `${path}.children[${idx}]`, errors));
  }
}

/**
 * Strict Draft 2020-12 compatible validator mirroring schemas/vmpack.document.schema.json.
 */
export function validateVmPackDocument(input: unknown): SchemaValidationResult {
  const errors: ValidationIssue[] = [];
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return { valid: false, errors: [{ path: '$', message: 'Root must be an object' }] };
  }
  const obj = input as Record<string, unknown>;

  // additionalProperties: false
  for (const key of Object.keys(obj)) {
    if (key !== 'schemaVersion' && key !== 'document' && key !== 'layers') {
      errors.push({ path: `$.${key}`, message: `Unexpected top-level property "${key}"` });
    }
  }

  if (typeof obj.schemaVersion !== 'string' || !SEMVER_RE.test(obj.schemaVersion)) {
    errors.push({ path: '$.schemaVersion', message: 'schemaVersion must match semver X.Y.Z' });
  }

  if (!obj.document || typeof obj.document !== 'object') {
    errors.push({ path: '$.document', message: 'document object is required' });
  } else {
    const doc = obj.document as Record<string, unknown>;
    if (typeof doc.id !== 'string' || doc.id.length < 1) {
      errors.push({ path: '$.document.id', message: 'document.id must be a non-empty string' });
    }
    if (typeof doc.title !== 'string' || doc.title.length < 1 || doc.title.length > 255) {
      errors.push({ path: '$.document.title', message: 'document.title must be 1..255 chars' });
    }
    if (typeof doc.units !== 'string' || !VALID_UNITS.has(doc.units as DocumentUnits)) {
      errors.push({ path: '$.document.units', message: 'units must be px, mm, cm, or pt' });
    }
    if (typeof doc.colorSpace !== 'string' || !VALID_COLOR_SPACES.has(doc.colorSpace)) {
      errors.push({ path: '$.document.colorSpace', message: 'colorSpace must be sRGB, DisplayP3, or CMYK' });
    }
    if (!isFiniteNum(doc.dpi) || doc.dpi < 1 || doc.dpi > 2400) {
      errors.push({ path: '$.document.dpi', message: 'dpi must be a finite number in [1, 2400]' });
    }
    if (!Array.isArray(doc.artboards) || doc.artboards.length < 1) {
      errors.push({ path: '$.document.artboards', message: 'At least 1 artboard is required' });
    } else {
      doc.artboards.forEach((ab, i) => {
        const p = `$.document.artboards[${i}]`;
        if (!ab || typeof ab !== 'object') {
          errors.push({ path: p, message: 'artboard must be an object' });
          return;
        }
        const a = ab as Record<string, unknown>;
        if (typeof a.id !== 'string' || !a.id) errors.push({ path: `${p}.id`, message: 'id required' });
        if (typeof a.name !== 'string' || !a.name) errors.push({ path: `${p}.name`, message: 'name required' });
        if (!isFiniteNum(a.x) || !isFiniteNum(a.y)) errors.push({ path: p, message: 'x/y must be finite numbers' });
        if (!isFiniteNum(a.width) || a.width <= 0) errors.push({ path: `${p}.width`, message: 'width must be > 0' });
        if (!isFiniteNum(a.height) || a.height <= 0) errors.push({ path: `${p}.height`, message: 'height must be > 0' });
        if (!a.bleed || typeof a.bleed !== 'object') {
          errors.push({ path: `${p}.bleed`, message: 'bleed object required' });
        } else {
          const b = a.bleed as Record<string, unknown>;
          for (const side of ['top', 'right', 'bottom', 'left']) {
            if (!isFiniteNum(b[side]) || (b[side] as number) < 0) {
              errors.push({ path: `${p}.bleed.${side}`, message: `${side} must be >= 0` });
            }
          }
        }
      });
    }
  }

  if (!Array.isArray(obj.layers)) {
    errors.push({ path: '$.layers', message: 'layers array is required' });
  } else {
    obj.layers.forEach((lyr, i) => {
      const p = `$.layers[${i}]`;
      if (!lyr || typeof lyr !== 'object') {
        errors.push({ path: p, message: 'layerNode must be an object' });
        return;
      }
      const l = lyr as Record<string, unknown>;
      if (typeof l.id !== 'string' || !l.id) errors.push({ path: `${p}.id`, message: 'id required' });
      if (typeof l.name !== 'string' || !l.name) errors.push({ path: `${p}.name`, message: 'name required' });
      if (l.colorTag !== undefined && (typeof l.colorTag !== 'string' || !HEX6_RE.test(l.colorTag))) {
        errors.push({ path: `${p}.colorTag`, message: 'colorTag must be #RRGGBB' });
      }
      if (typeof l.visible !== 'boolean') errors.push({ path: `${p}.visible`, message: 'visible required' });
      if (typeof l.locked !== 'boolean') errors.push({ path: `${p}.locked`, message: 'locked required' });
      if (!isFiniteNum(l.opacity) || l.opacity < 0 || l.opacity > 1) {
        errors.push({ path: `${p}.opacity`, message: 'opacity must be 0..1' });
      }
      if (typeof l.blendMode !== 'string') errors.push({ path: `${p}.blendMode`, message: 'blendMode required' });
      if (!Array.isArray(l.children)) {
        errors.push({ path: `${p}.children`, message: 'children array required' });
      } else {
        l.children.forEach((ch, ci) => validateSceneNode(ch, `${p}.children[${ci}]`, errors));
      }
    });
  }

  return { valid: errors.length === 0, errors };
}

export interface CompatibilityReport {
  compatible: boolean;
  readOnlyFallback: boolean;
  requiresMigration: boolean;
  warnings: string[];
}

/**
 * Semantic Version Gate checking manifest.schemaVersion & app.minSupportedVersion.
 */
export function checkManifestCompatibility(
  manifest: VmPackManifest,
  appVersion = CURRENT_APP_VERSION
): CompatibilityReport {
  const warnings: string[] = [];
  let readOnlyFallback = false;
  let requiresMigration = false;

  const docVer = parseSemver(manifest.schemaVersion);
  const curVer = parseSemver(CURRENT_VMPACK_SCHEMA_VERSION);
  if (docVer && curVer && docVer.major !== curVer.major) {
    requiresMigration = true;
    warnings.push(
      `Schema major version mismatch (${manifest.schemaVersion} vs ${CURRENT_VMPACK_SCHEMA_VERSION}) — migration pipeline required.`
    );
  }

  if (compareSemver(manifest.app.minSupportedVersion, appVersion) > 0) {
    readOnlyFallback = true;
    warnings.push(
      `File requires Vector Master >= ${manifest.app.minSupportedVersion} (current ${appVersion}) — opening in read-only fallback mode.`
    );
  }

  return {
    compatible: !readOnlyFallback,
    readOnlyFallback,
    requiresMigration,
    warnings,
  };
}

/**
 * Migration Pipeline helper upgrading legacy 0.x documents cleanly into 1.0.0.
 */
export function migrateVmPackDocument(raw: VmPackDocument): {
  doc: VmPackDocument;
  migrated: boolean;
  warnings: string[];
} {
  const warnings: string[] = [];
  const doc = structuredClone(raw);
  const parsed = parseSemver(doc.schemaVersion);
  if (parsed && parsed.major === 0) {
    doc.schemaVersion = '1.0.0';
    warnings.push(`Migrated document schemaVersion from ${raw.schemaVersion} to 1.0.0.`);
    return { doc, migrated: true, warnings };
  }
  return { doc, migrated: false, warnings };
}

/**
 * Post-Schema Referential Integrity & Forward-Compat Effect Guard:
 * - Ensures every swatchRef.refId exists in swatches.json (else falls back to solid color + warning)
 * - Ensures every raster.assetRefId exists in manifest.assets (logs warning on missing/invalid)
 * - Marks unknown effect types as unsupported: true preserving rawPayload
 */
export function checkReferentialIntegrity(
  doc: VmPackDocument,
  swatches: SwatchesFile,
  manifest?: VmPackManifest
): { doc: VmPackDocument; warnings: string[]; readOnlyFallback: boolean } {
  const warnings: string[] = [];
  const cloned = structuredClone(doc);
  let readOnlyFallback = false;

  if (manifest) {
    const compat = checkManifestCompatibility(manifest);
    warnings.push(...compat.warnings);
    readOnlyFallback = compat.readOnlyFallback;
  }

  const validSwatchIds = new Set<string>();
  for (const grp of swatches.groups) {
    for (const item of grp.items) validSwatchIds.add(item.id);
  }
  const validAssetIds = new Set<string>((manifest?.assets ?? []).map((a) => a.id));

  const fixPaintRef = (ref: PaintRef, label: string): PaintRef => {
    if (ref.type === 'swatchRef' && !validSwatchIds.has(ref.refId)) {
      warnings.push(`Broken swatchRef "${ref.refId}" on ${label} — fell back to ${FALLBACK_COLOR_HEX}.`);
      return { type: 'color', color: { space: 'hex', hex: FALLBACK_COLOR_HEX, alpha: 1 } };
    }
    return ref;
  };

  const inspectEffects = (effects: EffectNode[], label: string): EffectNode[] =>
    effects.map((ef) => {
      if (!KNOWN_EFFECT_TYPES.has(ef.type)) {
        warnings.push(`Unsupported effect "${ef.type}" on ${label} preserved as rawPayload.`);
        return {
          ...ef,
          type: 'unknown',
          unsupported: true,
          rawPayload: ef.rawPayload ?? structuredClone(ef),
        };
      }
      return ef;
    });

  const walkNode = (node: SceneNode): void => {
    if (node.transform.sx === 0) {
      node.transform.sx = 1;
      warnings.push(`Sanitized zero sx on "${node.name}".`);
    }
    if (node.transform.sy === 0) {
      node.transform.sy = 1;
      warnings.push(`Sanitized zero sy on "${node.name}".`);
    }

    if (node.type === 'path') {
      node.appearance.fill = fixPaintRef(node.appearance.fill, node.name);
      if (node.appearance.stroke) {
        node.appearance.stroke.color = fixPaintRef(node.appearance.stroke.color, node.name);
      }
      node.appearance.effects = inspectEffects(node.appearance.effects, node.name);
      node.geometry.commands = node.geometry.commands.filter(isValidPathCommand);
    } else if (node.type === 'text') {
      node.appearance.fill = fixPaintRef(node.appearance.fill, node.name);
      if (node.appearance.stroke) {
        node.appearance.stroke.color = fixPaintRef(node.appearance.stroke.color, node.name);
      }
      node.appearance.effects = inspectEffects(node.appearance.effects, node.name);
    } else if (node.type === 'raster') {
      if (manifest && !validAssetIds.has(node.assetRefId)) {
        warnings.push(`Missing raster assetRefId "${node.assetRefId}" on "${node.name}".`);
      }
      node.appearance.effects = inspectEffects(node.appearance.effects, node.name);
    } else if (node.type === 'group') {
      node.children.forEach(walkNode);
    }
  };

  for (const layer of cloned.layers) {
    layer.children.forEach(walkNode);
  }

  return { doc: cloned, warnings, readOnlyFallback };
}

function toBlendMode(b: BlendModeType | undefined): BlendMode {
  const valid = new Set<BlendMode>([
    'normal',
    'multiply',
    'screen',
    'overlay',
    'darken',
    'lighten',
    'color-dodge',
    'color-burn',
    'hard-light',
    'soft-light',
    'difference',
    'exclusion',
  ]);
  return b && valid.has(b as BlendMode) ? (b as BlendMode) : 'normal';
}

function hexToColorValue(hex: string, alpha = 1): ColorValue {
  return {
    space: 'hex',
    hex: HEX6_RE.test(hex) ? hex.toUpperCase() : FALLBACK_COLOR_HEX,
    alpha,
  };
}

function pathDataToCommands(pathData: PathData | undefined): PathCommand[] {
  if (!pathData || pathData.points.length === 0) return [];
  const segs = pathDataToCubicSegments(pathData);
  const cmds: PathCommand[] = [{ op: 'M', x: pathData.points[0].x, y: pathData.points[0].y }];
  for (const s of segs) {
    const isLine =
      Math.abs(s.p1.x - s.p0.x) < 1e-4 &&
      Math.abs(s.p1.y - s.p0.y) < 1e-4 &&
      Math.abs(s.p2.x - s.p3.x) < 1e-4 &&
      Math.abs(s.p2.y - s.p3.y) < 1e-4;
    if (isLine) cmds.push({ op: 'L', x: s.p3.x, y: s.p3.y });
    else cmds.push({ op: 'C', x1: s.p1.x, y1: s.p1.y, x2: s.p2.x, y2: s.p2.y, x: s.p3.x, y: s.p3.y });
  }
  if (pathData.closed) cmds.push({ op: 'Z' });
  return cmds;
}

function commandsToPathData(cmds: PathCommand[], closed: boolean): PathData {
  const pts: PathData['points'] = [];
  for (let i = 0; i < cmds.length; i += 1) {
    const c = cmds[i];
    if (c.op === 'M') {
      pts.push({ id: `pt_${pts.length}`, x: c.x, y: c.y, pointType: 'corner' });
    } else if (c.op === 'L') {
      pts.push({ id: `pt_${pts.length}`, x: c.x, y: c.y, pointType: 'corner' });
    } else if (c.op === 'C') {
      const prev = pts[pts.length - 1];
      if (prev) {
        prev.outHandle = { dx: c.x1 - prev.x, dy: c.y1 - prev.y };
        prev.pointType = 'smooth';
      }
      pts.push({
        id: `pt_${pts.length}`,
        x: c.x,
        y: c.y,
        pointType: 'smooth',
        inHandle: { dx: c.x2 - c.x, dy: c.y2 - c.y },
      });
    }
  }
  return { closed, points: pts };
}

/**
 * Round-trip converter: Runtime VectorDocument -> Strict VmPack Bundle (Manifest + Document + Swatches).
 */
export function vectorDocToVmPackBundle(doc: VectorDocument): {
  manifest: VmPackManifest;
  document: VmPackDocument;
  swatches: SwatchesFile;
} {
  const unitsMap: Record<string, DocumentUnits> = { px: 'px', mm: 'mm', cm: 'cm', pt: 'pt', in: 'pt' };
  const assets: VmPackManifest['assets'] = [];
  const srcToAssetId = new Map<string, string>();

  const swatches: SwatchesFile = {
    schemaVersion: CURRENT_VMPACK_SCHEMA_VERSION,
    groups: [
      {
        id: 'swg_doc',
        name: 'Document Swatches',
        items: doc.swatches.map((sw) => ({
          id: sw.id,
          type: 'solid' as const,
          name: sw.name,
          global: sw.isGlobal,
          color: hexToColorValue(sw.color),
        })),
      },
    ],
  };

  const toPaintRef = (fill: VectorObject['fill']): PaintRef => {
    if (fill.type === 'none') return { type: 'none' };
    if (fill.globalSwatchId) return { type: 'swatchRef', refId: fill.globalSwatchId };
    return { type: 'color', color: hexToColorValue(fill.color) };
  };

  const convertObj = (obj: VectorObject): SceneNode => {
    const base = {
      id: obj.id,
      name: obj.name || obj.type,
      visible: obj.visible !== false,
      locked: Boolean(obj.locked),
      opacity: Math.max(0, Math.min(1, obj.opacity ?? 1)),
      blendMode: toBlendMode(obj.blendMode),
      transform: {
        tx: Number.isFinite(obj.x) ? obj.x : 0,
        ty: Number.isFinite(obj.y) ? obj.y : 0,
        sx: obj.scaleX && obj.scaleX !== 0 ? obj.scaleX : 1,
        sy: obj.scaleY && obj.scaleY !== 0 ? obj.scaleY : 1,
        rotationDeg: Number.isFinite(obj.rotation) ? obj.rotation : 0,
      },
    };

    if (obj.type === 'text') {
      const node: TextNode = {
        ...base,
        type: 'text',
        text: {
          content: obj.text ?? '',
          fontFamily: obj.fontFamily ?? 'Plus Jakarta Sans',
          fontStyle: obj.fontStyle ?? 'normal',
          fontSize: obj.fontSize ?? 24,
          lineHeight: obj.lineHeight,
          letterSpacing: obj.letterSpacing,
          align: obj.textAlign === 'justify' ? 'justify' : obj.textAlign === 'center' ? 'center' : obj.textAlign === 'right' ? 'right' : 'left',
        },
        appearance: {
          fill: toPaintRef(obj.fill),
          effects: [],
        },
      };
      return node;
    }

    if (obj.type === 'image') {
      const src = obj.src ?? '';
      let assetRefId = srcToAssetId.get(src);
      if (!assetRefId) {
        assetRefId = `asset_${assets.length + 1}`;
        srcToAssetId.set(src, assetRefId);
        assets.push({
          id: assetRefId,
          path: `assets/${assetRefId}.png`,
          mimeType: 'image/png',
          sha256: computeIntegrityHashHex(src),
          byteSize: src.length,
        });
      }
      const node: RasterNode = {
        ...base,
        type: 'raster',
        assetRefId,
        naturalWidth: Math.max(1, obj.width),
        naturalHeight: Math.max(1, obj.height),
        appearance: { effects: [] },
      };
      return node;
    }

    if (obj.type === 'group') {
      return {
        ...base,
        type: 'group',
        children: (obj.childrenIds ?? [])
          .map((cid) => doc.objects[cid])
          .filter((c): c is VectorObject => Boolean(c))
          .map(convertObj),
      };
    }

    const cmds = pathDataToCommands(obj.pathData);
    const finalCmds: PathCommand[] =
      cmds.length > 0
        ? cmds
        : [
            { op: 'M', x: 0, y: 0 },
            { op: 'L', x: Math.max(1, obj.width), y: 0 },
            { op: 'L', x: Math.max(1, obj.width), y: Math.max(1, obj.height) },
            { op: 'L', x: 0, y: Math.max(1, obj.height) },
            { op: 'Z' },
          ];

    const node: PathNode = {
      ...base,
      type: 'path',
      geometry: {
        closed: obj.pathData?.closed ?? true,
        commands: finalCmds,
      },
      appearance: {
        fill: toPaintRef(obj.fill),
        stroke:
          obj.stroke.type !== 'none'
            ? {
                color: { type: 'color', color: hexToColorValue(obj.stroke.color) },
                width: Math.max(0, obj.stroke.width),
                cap: obj.stroke.lineCap ?? 'round',
                join: obj.stroke.lineJoin ?? 'round',
                miterLimit: obj.stroke.miterLimit,
                dashArray: obj.stroke.dashArray,
              }
            : undefined,
        effects: [],
      },
    };
    return node;
  };

  const layers: LayerNode[] = doc.layers.map((lyr) => ({
    id: lyr.id,
    name: lyr.name || 'Layer',
    colorTag: HEX6_RE.test(lyr.color) ? lyr.color : '#1A73E8',
    visible: lyr.visible,
    locked: lyr.locked,
    opacity: 1,
    blendMode: 'normal',
    children: lyr.objectIds
      .map((oid) => doc.objects[oid])
      .filter((o): o is VectorObject => Boolean(o))
      .map(convertObj),
  }));

  const document: VmPackDocument = {
    schemaVersion: CURRENT_VMPACK_SCHEMA_VERSION,
    document: {
      id: doc.id,
      title: doc.name || 'Untitled',
      units: unitsMap[doc.units] ?? 'px',
      colorSpace: doc.colorMode === 'CMYK' ? 'CMYK' : 'sRGB',
      dpi: Math.max(1, Math.min(2400, doc.resolution || 72)),
      artboards: doc.artboards.map((ab) => ({
        id: ab.id,
        name: ab.name || 'Artboard',
        x: ab.x,
        y: ab.y,
        width: Math.max(1, ab.width),
        height: Math.max(1, ab.height),
        bleed: {
          top: Math.max(0, doc.bleed ?? 0),
          right: Math.max(0, doc.bleed ?? 0),
          bottom: Math.max(0, doc.bleed ?? 0),
          left: Math.max(0, doc.bleed ?? 0),
        },
      })),
    },
    layers,
  };

  const now = new Date().toISOString();
  const manifest: VmPackManifest = {
    packageFormat: 'vmpack',
    schemaVersion: CURRENT_VMPACK_SCHEMA_VERSION,
    createdAt: doc.createdAt || now,
    updatedAt: now,
    app: {
      name: 'Vector Master',
      version: CURRENT_APP_VERSION,
      minSupportedVersion: '1.0.0',
      buildTarget: detectBuildTarget(),
    },
    entries: {
      document: 'document.json',
      swatches: 'swatches.json',
      thumbnail: 'thumbnails/preview.png',
      assetsDir: 'assets/',
    },
    assets,
    warnings: [],
  };

  return { manifest, document, swatches };
}

/**
 * Round-trip converter: Strict VmPack Bundle -> Runtime VectorDocument with full validation & integrity checks.
 */
export function vmPackBundleToVectorDoc(
  bundle: { manifest?: VmPackManifest; document: VmPackDocument; swatches: SwatchesFile }
): { doc: VectorDocument; warnings: string[]; readOnlyFallback: boolean } {
  const migrated = migrateVmPackDocument(bundle.document);
  const schemaCheck = validateVmPackDocument(migrated.doc);
  if (!schemaCheck.valid) {
    throw new Error(`Invalid .vmpack document: ${schemaCheck.errors[0].path} — ${schemaCheck.errors[0].message}`);
  }

  const integrity = checkReferentialIntegrity(migrated.doc, bundle.swatches, bundle.manifest);
  const safeDoc = integrity.doc;
  const warnings = [...migrated.warnings, ...integrity.warnings];

  const swatchLookup = new Map<string, string>();
  const runtimeSwatches = bundle.swatches.groups.flatMap((g) =>
    g.items
      .filter((it): it is Extract<typeof it, { type: 'solid' }> => it.type === 'solid')
      .map((sw) => {
        const hex = sw.color.hex ?? FALLBACK_COLOR_HEX;
        swatchLookup.set(sw.id, hex);
        return { id: sw.id, name: sw.name, color: hex, isGlobal: sw.global, custom: true };
      })
  );

  const ab0 = safeDoc.document.artboards[0];
  const out = createNewDocument({
    name: safeDoc.document.title,
    width: ab0.width,
    height: ab0.height,
    units: safeDoc.document.units === 'cm' ? 'mm' : safeDoc.document.units,
    colorMode: safeDoc.document.colorSpace === 'CMYK' ? 'CMYK' : 'RGB',
    starterContent: false,
  });
  out.id = safeDoc.document.id;
  out.resolution = safeDoc.document.dpi;
  out.bleed = ab0.bleed.top;
  if (runtimeSwatches.length > 0) out.swatches = runtimeSwatches;
  out.layers = [];
  out.objects = {};

  const resolveFill = (ref: PaintRef) => {
    if (ref.type === 'none') return createDefaultFill({ type: 'none', color: FALLBACK_COLOR_HEX });
    if (ref.type === 'swatchRef') {
      return createDefaultFill({
        color: swatchLookup.get(ref.refId) ?? FALLBACK_COLOR_HEX,
        globalSwatchId: ref.refId,
      });
    }
    return createDefaultFill({ color: ref.color.hex ?? FALLBACK_COLOR_HEX });
  };

  const RUNTIME_BLEND_MODES = new Set<BlendModeType>([
    'normal',
    'multiply',
    'screen',
    'overlay',
    'darken',
    'lighten',
  ]);
  const toRuntimeBlendMode = (mode: BlendMode): BlendModeType =>
    RUNTIME_BLEND_MODES.has(mode as BlendModeType) ? (mode as BlendModeType) : 'normal';

  const restoreNode = (node: SceneNode, layerId: string): string => {
    if (node.type === 'text') {
      const created = createVectorObject('text', layerId, {
        id: node.id,
        name: node.name,
        visible: node.visible,
        locked: node.locked,
        opacity: node.opacity,
        blendMode: toRuntimeBlendMode(node.blendMode),
        x: node.transform.tx,
        y: node.transform.ty,
        scaleX: node.transform.sx,
        scaleY: node.transform.sy,
        rotation: node.transform.rotationDeg,
        text: node.text.content,
        fontFamily: node.text.fontFamily,
        fontStyle: node.text.fontStyle === 'italic' ? 'italic' : 'normal',
        fontSize: node.text.fontSize,
        lineHeight: node.text.lineHeight,
        letterSpacing: node.text.letterSpacing,
        textAlign: node.text.align,
        fill: resolveFill(node.appearance.fill),
      });
      out.objects[created.id] = created;
      return created.id;
    }

    if (node.type === 'raster') {
      const created = createVectorObject('image', layerId, {
        id: node.id,
        name: node.name,
        visible: node.visible,
        locked: node.locked,
        opacity: node.opacity,
        blendMode: toRuntimeBlendMode(node.blendMode),
        x: node.transform.tx,
        y: node.transform.ty,
        width: node.naturalWidth,
        height: node.naturalHeight,
        scaleX: node.transform.sx,
        scaleY: node.transform.sy,
        rotation: node.transform.rotationDeg,
      });
      out.objects[created.id] = created;
      return created.id;
    }

    if (node.type === 'group') {
      const childIds = node.children.map((ch) => restoreNode(ch, layerId));
      const created = createVectorObject('group', layerId, {
        id: node.id,
        name: node.name,
        visible: node.visible,
        locked: node.locked,
        opacity: node.opacity,
        blendMode: toRuntimeBlendMode(node.blendMode),
        x: node.transform.tx,
        y: node.transform.ty,
        scaleX: node.transform.sx,
        scaleY: node.transform.sy,
        rotation: node.transform.rotationDeg,
        childrenIds: childIds,
      });
      out.objects[created.id] = created;
      return created.id;
    }

    const pd = commandsToPathData(node.geometry.commands, node.geometry.closed);
    const created = createVectorObject('path', layerId, {
      id: node.id,
      name: node.name,
      visible: node.visible,
      locked: node.locked,
      opacity: node.opacity,
      blendMode: toRuntimeBlendMode(node.blendMode),
      x: node.transform.tx,
      y: node.transform.ty,
      scaleX: node.transform.sx,
      scaleY: node.transform.sy,
      rotation: node.transform.rotationDeg,
      pathData: pd,
      fill: resolveFill(node.appearance.fill),
      stroke: node.appearance.stroke
        ? createDefaultStroke({
            type: 'solid',
            width: node.appearance.stroke.width,
            color:
              node.appearance.stroke.color.type === 'color'
                ? node.appearance.stroke.color.color.hex ?? '#0F172A'
                : '#0F172A',
            lineCap: node.appearance.stroke.cap,
            lineJoin: node.appearance.stroke.join,
            miterLimit: node.appearance.stroke.miterLimit,
            dashArray: node.appearance.stroke.dashArray ?? [],
          })
        : createDefaultStroke({ type: 'none', width: 0 }),
    });
    out.objects[created.id] = created;
    return created.id;
  };

  for (const lyr of safeDoc.layers) {
    out.layers.push({
      id: lyr.id,
      name: lyr.name,
      color: lyr.colorTag ?? '#1A73E8',
      visible: lyr.visible,
      locked: lyr.locked,
      expanded: true,
      objectIds: lyr.children.map((ch) => restoreNode(ch, lyr.id)),
    });
  }
  if (out.layers.length > 0) out.activeLayerId = out.layers[0].id;

  return { doc: out, warnings, readOnlyFallback: integrity.readOnlyFallback };
}
