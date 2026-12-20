import type {
  Artboard,
  ColorValue,
  LayerNode,
  PaintRef,
  SceneNode,
  SwatchesFile,
  VmPackDocument,
  VmPackManifest,
} from './vmpack.types';

export interface ValidationIssue {
  path: string;
  message: string;
  severity: 'error' | 'warning';
}

export interface ValidationResult {
  valid: boolean;
  errors: ValidationIssue[];
  warnings: ValidationIssue[];
}

export interface MigrationResult {
  manifest: VmPackManifest;
  document: VmPackDocument;
  swatches: SwatchesFile;
  migrated: boolean;
  fromVersion: string;
  toVersion: string;
  warnings: string[];
}

const SEMVER_RE = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
const HEX_RE = /^#[0-9A-Fa-f]{6}$/;

export function parseSemver(version: string): [number, number, number] | null {
  const match = SEMVER_RE.exec(version.trim());
  if (!match) return null;
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}

export function compareSemver(a: string, b: string): number {
  const pa = parseSemver(a);
  const pb = parseSemver(b);
  if (!pa || !pb) return 0;
  for (let i = 0; i < 3; i += 1) {
    if (pa[i] !== pb[i]) return pa[i] - pb[i];
  }
  return 0;
}

function collectSwatchIds(swatches: SwatchesFile): Set<string> {
  const ids = new Set<string>();
  for (const group of swatches.groups ?? []) {
    for (const item of group.items ?? []) {
      if (item?.id) ids.add(item.id);
    }
  }
  return ids;
}

function isFiniteNumber(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

function validatePaintRef(
  paint: PaintRef | undefined,
  path: string,
  validSwatchIds: Set<string>,
  issues: ValidationIssue[]
): void {
  if (!paint || typeof paint !== 'object') {
    issues.push({ path, message: 'Missing paint reference', severity: 'error' });
    return;
  }
  if (paint.type === 'none') return;
  if (paint.type === 'swatchRef') {
    if (!paint.refId || !validSwatchIds.has(paint.refId)) {
      issues.push({
        path: `${path}.refId`,
        message: `Unresolved swatch reference: "${paint.refId ?? ''}"`,
        severity: 'warning',
      });
    }
    return;
  }
  if (paint.type === 'color') {
    if (!paint.color || typeof paint.color.alpha !== 'number') {
      issues.push({ path: `${path}.color`, message: 'Invalid inline color', severity: 'error' });
    }
  }
}

function validateSceneNode(
  node: SceneNode,
  path: string,
  validSwatchIds: Set<string>,
  issues: ValidationIssue[]
): void {
  if (!node || typeof node !== 'object') {
    issues.push({ path, message: 'Invalid scene node', severity: 'error' });
    return;
  }
  if (!node.id) issues.push({ path: `${path}.id`, message: 'Node id is required', severity: 'error' });

  const t = node.transform;
  if (!t || !isFiniteNumber(t.tx) || !isFiniteNumber(t.ty) || !isFiniteNumber(t.rotationDeg)) {
    issues.push({
      path: `${path}.transform`,
      message: 'Invalid transform translation/rotation',
      severity: 'error',
    });
  }
  if (!t || !isFiniteNumber(t.sx) || t.sx === 0 || !isFiniteNumber(t.sy) || t.sy === 0) {
    issues.push({
      path: `${path}.transform`,
      message: 'Transform scale sx/sy must be non-zero finite numbers',
      severity: 'error',
    });
  }

  if (node.type === 'path') {
    if (!Array.isArray(node.geometry?.commands) || node.geometry.commands.length === 0) {
      issues.push({
        path: `${path}.geometry.commands`,
        message: 'Path must contain at least one command',
        severity: 'error',
      });
    }
    validatePaintRef(node.appearance?.fill, `${path}.appearance.fill`, validSwatchIds, issues);
    if (node.appearance?.stroke) {
      validatePaintRef(
        node.appearance.stroke.color,
        `${path}.appearance.stroke.color`,
        validSwatchIds,
        issues
      );
    }
  } else if (node.type === 'text') {
    if (typeof node.text?.content !== 'string') {
      issues.push({
        path: `${path}.text.content`,
        message: 'Text content must be a string',
        severity: 'error',
      });
    }
    validatePaintRef(node.appearance?.fill, `${path}.appearance.fill`, validSwatchIds, issues);
  } else if (node.type === 'group') {
    (node.children ?? []).forEach((child, idx) =>
      validateSceneNode(child, `${path}.children[${idx}]`, validSwatchIds, issues)
    );
  }
}

export function validateVmPack(
  manifest: VmPackManifest,
  document: VmPackDocument,
  swatches: SwatchesFile
): ValidationResult {
  const issues: ValidationIssue[] = [];

  if (manifest?.packageFormat !== 'vmpack') {
    issues.push({
      path: 'manifest.packageFormat',
      message: 'Expected "vmpack"',
      severity: 'error',
    });
  }
  if (!parseSemver(manifest?.schemaVersion ?? '')) {
    issues.push({
      path: 'manifest.schemaVersion',
      message: 'Invalid semver in manifest',
      severity: 'error',
    });
  }
  if (!parseSemver(document?.schemaVersion ?? '')) {
    issues.push({
      path: 'document.schemaVersion',
      message: 'Invalid semver in document',
      severity: 'error',
    });
  }

  const artboards: Artboard[] = document?.document?.artboards ?? [];
  if (artboards.length === 0) {
    issues.push({
      path: 'document.artboards',
      message: 'At least one artboard is required',
      severity: 'error',
    });
  } else {
    artboards.forEach((ab, idx) => {
      if (ab.width <= 0 || ab.height <= 0) {
        issues.push({
          path: `document.artboards[${idx}]`,
          message: 'Artboard width/height must be > 0',
          severity: 'error',
        });
      }
    });
  }

  const validSwatchIds = collectSwatchIds(swatches);
  const assetIds = new Set((manifest?.assets ?? []).map((a) => a.id));

  const layers: LayerNode[] = document?.layers ?? [];
  layers.forEach((layer, lIdx) => {
    if (layer.colorTag && !HEX_RE.test(layer.colorTag)) {
      issues.push({
        path: `layers[${lIdx}].colorTag`,
        message: 'Invalid hex colorTag',
        severity: 'warning',
      });
    }
    (layer.children ?? []).forEach((node, nIdx) => {
      if (node.type === 'raster' && !assetIds.has(node.assetRefId)) {
        issues.push({
          path: `layers[${lIdx}].children[${nIdx}].assetRefId`,
          message: `Missing asset in manifest: "${node.assetRefId}"`,
          severity: 'error',
        });
      }
      validateSceneNode(node, `layers[${lIdx}].children[${nIdx}]`, validSwatchIds, issues);
    });
  });

  const errors = issues.filter((i) => i.severity === 'error');
  const warnings = issues.filter((i) => i.severity === 'warning');

  return { valid: errors.length === 0, errors, warnings };
}

function fallbackColor(): ColorValue {
  return { space: 'hex', hex: '#FF00FF', alpha: 1 };
}

function repairNode(node: SceneNode, validSwatchIds: Set<string>, warnings: string[]): SceneNode {
  const cloned = structuredClone(node) as SceneNode;

  if (!cloned.transform || cloned.transform.sx === 0 || cloned.transform.sy === 0) {
    cloned.transform = {
      tx: cloned.transform?.tx ?? 0,
      ty: cloned.transform?.ty ?? 0,
      sx: cloned.transform?.sx && cloned.transform.sx !== 0 ? cloned.transform.sx : 1,
      sy: cloned.transform?.sy && cloned.transform.sy !== 0 ? cloned.transform.sy : 1,
      rotationDeg: cloned.transform?.rotationDeg ?? 0,
    };
    warnings.push(`Repaired invalid scale on node "${cloned.id}"`);
  }

  if (cloned.type === 'path') {
    if (
      cloned.appearance.fill.type === 'swatchRef' &&
      !validSwatchIds.has(cloned.appearance.fill.refId)
    ) {
      warnings.push(
        `Replaced broken swatchRef "${cloned.appearance.fill.refId}" on node "${cloned.id}"`
      );
      cloned.appearance.fill = { type: 'color', color: fallbackColor() };
    }
    cloned.appearance.effects = (cloned.appearance.effects ?? []).map((fx) => {
      if (fx.type === 'unknown' || fx.unsupported) {
        return { ...fx, enabled: false, unsupported: true };
      }
      return fx;
    });
  } else if (cloned.type === 'group') {
    cloned.children = (cloned.children ?? []).map((child) =>
      repairNode(child, validSwatchIds, warnings)
    );
  }

  return cloned;
}

export function migrateVmPack(
  rawManifest: VmPackManifest,
  rawDocument: VmPackDocument,
  rawSwatches: SwatchesFile,
  targetVersion: `${number}.${number}.${number}` = '1.0.0'
): MigrationResult {
  const manifest = structuredClone(rawManifest);
  const document = structuredClone(rawDocument);
  const swatches = structuredClone(rawSwatches);
  const warnings: string[] = [...(manifest.warnings ?? [])];

  const fromVersion = document.schemaVersion || manifest.schemaVersion || '1.0.0';
  const cmp = compareSemver(fromVersion, targetVersion);
  let migrated = false;

  if (cmp < 0) {
    const validSwatchIds = collectSwatchIds(swatches);
    document.layers = (document.layers ?? []).map((layer) => ({
      ...layer,
      children: (layer.children ?? []).map((node) => repairNode(node, validSwatchIds, warnings)),
    }));
    document.schemaVersion = targetVersion;
    manifest.schemaVersion = targetVersion;
    swatches.schemaVersion = targetVersion;
    migrated = true;
  } else if (cmp > 0) {
    warnings.push(
      `Document schema ${fromVersion} is newer than target ${targetVersion}; opened in forward-compat mode.`
    );
  }

  manifest.warnings = warnings;
  manifest.updatedAt = new Date().toISOString();

  return {
    manifest,
    document,
    swatches,
    migrated,
    fromVersion,
    toVersion: targetVersion,
    warnings,
  };
}
