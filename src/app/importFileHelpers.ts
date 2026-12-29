import type { VectorDocument, VectorObject, GradientDef } from '../engine/types';

export const IMPORTABLE_ASSET_EXTENSIONS = [
  'svg',
  'pdf',
  'ai',
  'eps',
  'dxf',
  'png',
  'jpg',
  'jpeg',
  'webp',
  'bmp',
  'gif',
] as const;

export function isImportableAssetFilename(filename: string): boolean {
  const lower = filename.toLowerCase();
  return IMPORTABLE_ASSET_EXTENSIONS.some((ext) => lower.endsWith(`.${ext}`));
}

export type FileImportDispatchResult =
  | { kind: 'open-doc'; doc: VectorDocument; label: string; status: string }
  | {
      kind: 'add-objects';
      objects: VectorObject[];
      rootIds?: string[];
      gradients?: Record<string, GradientDef>;
      label: string;
      status: string;
    }
  | { kind: 'error'; message: string };

function isZipHeader(bytes: Uint8Array): boolean {
  return bytes.length >= 2 && bytes[0] === 0x50 && bytes[1] === 0x4b;
}

/**
 * Pure parser for opening `.vmp`, `.vm`, or `.vmpack` project files into a `VectorDocument`.
 * Dynamically loads heavy package/validator modules on demand to keep startup lean.
 */
export async function parseProjectFileToDoc(file: File): Promise<FileImportDispatchResult> {
  const lower = file.name.toLowerCase();
  if (lower.endsWith('.vmpack')) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (isZipHeader(bytes)) {
      const { unpackVmPackZipToVectorDoc } = await import('../engine/vmpackZipBridge');
      const unpacked = unpackVmPackZipToVectorDoc(bytes);
      return {
        kind: 'open-doc',
        doc: unpacked.doc,
        label: `Open ${file.name}`,
        status:
          unpacked.warnings.length > 0
            ? `Opened ${file.name} (${unpacked.warnings.length} warning(s): ${unpacked.warnings[0]})`
            : `Opened ${file.name} (.vmpack v${unpacked.manifest.schemaVersion}, verified)`,
      };
    }
  }
  const text = await file.text();
  if (lower.endsWith('.vm') || lower.endsWith('.vmpack')) {
    const { parseVmPackage } = await import('../engine/vmPackage');
    const res = parseVmPackage(text);
    return {
      kind: 'open-doc',
      doc: res.doc,
      label: `Open ${file.name}`,
      status:
        res.warnings.length > 0
          ? `Opened ${file.name} (${res.warnings.length} warning(s): ${res.warnings[0]})`
          : `Opened ${file.name} (v${res.manifest.schemaVersion}, verified)`,
    };
  }
  // Auto-detect .vm/.vmpack envelope even if extension was renamed
  try {
    const probe = JSON.parse(text) as { format?: string; manifest?: unknown };
    if (probe && (probe.format === 'vm' || probe.format === 'vmpack' || probe.manifest)) {
      const { parseVmPackage } = await import('../engine/vmPackage');
      const res = parseVmPackage(text);
      return {
        kind: 'open-doc',
        doc: res.doc,
        label: `Open ${file.name}`,
        status:
          res.warnings.length > 0
            ? `Opened ${file.name} (${res.warnings.length} warning(s))`
            : `Opened ${file.name}`,
      };
    }
  } catch {
    // Fall through to legacy validator
  }
  const { validateVmpProject } = await import('../import/fileImporter');
  const parsed = validateVmpProject(text);
  return {
    kind: 'open-doc',
    doc: parsed,
    label: `Open ${file.name}`,
    status: `Opened ${file.name}`,
  };
}

/**
 * Pure dispatcher for importing project archives, SVG, DXF, raster images, PDF, EPS, and AI files.
 * Uses dynamic imports so PDF/EPS/DXF/SVG importers only load when the user actually imports a file.
 */
export async function importFileToDocumentPatch(
  file: File,
  layerId: string,
  onProgress?: (message: string) => void
): Promise<FileImportDispatchResult> {
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';

  if (ext === 'vmpack') {
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (isZipHeader(bytes)) {
      const { unpackVmPackZipToVectorDoc } = await import('../engine/vmpackZipBridge');
      const unpacked = unpackVmPackZipToVectorDoc(bytes);
      return {
        kind: 'open-doc',
        doc: unpacked.doc,
        label: `Import ${file.name}`,
        status:
          unpacked.warnings.length > 0
            ? `Imported ${file.name} (${unpacked.warnings.length} warning(s))`
            : `Imported ${file.name}`,
      };
    }
  }
  if (ext === 'vm' || ext === 'vmpack') {
    const { parseVmPackage } = await import('../engine/vmPackage');
    const res = parseVmPackage(await file.text());
    return {
      kind: 'open-doc',
      doc: res.doc,
      label: `Import ${file.name}`,
      status:
        res.warnings.length > 0
          ? `Imported ${file.name} (${res.warnings.length} warning(s))`
          : `Imported ${file.name}`,
    };
  }
  if (ext === 'vmp') {
    const { validateVmpProject } = await import('../import/fileImporter');
    const parsed = validateVmpProject(await file.text());
    return {
      kind: 'open-doc',
      doc: parsed,
      label: `Import ${file.name}`,
      status: `Imported ${file.name}`,
    };
  }
  if (ext === 'svg') {
    const [{ validateAndSanitizeSvgImport }, { importSvgPackage }] = await Promise.all([
      import('../engine/svgInteropValidator'),
      import('../import/fileImporter'),
    ]);
    const audit = validateAndSanitizeSvgImport(await file.text());
    if (!audit.valid) {
      return { kind: 'error', message: audit.warnings[0] || 'Invalid SVG file.' };
    }
    const pkg = importSvgPackage(audit.safeSvg, layerId);
    if (pkg.objects.length === 0) {
      return { kind: 'error', message: 'No vector elements found in SVG.' };
    }
    const secNote =
      audit.strippedTags.length > 0 || audit.strippedAttributes.length > 0
        ? ' (sanitized unsafe markup)'
        : '';
    return {
      kind: 'add-objects',
      objects: pkg.objects,
      rootIds: pkg.rootIds,
      gradients: pkg.gradients,
      label: `Import SVG (${pkg.rootIds.length} root item(s))`,
      status: `Imported ${pkg.objects.length} editable SVG element(s)${secNote}`,
    };
  }
  if (ext === 'dxf') {
    const { importDxfToObjects } = await import('../import/fileImporter');
    const objs = importDxfToObjects(await file.text(), layerId);
    return {
      kind: 'add-objects',
      objects: objs,
      label: `Import DXF (${objs.length} items)`,
      status: `Imported ${objs.length} DXF element(s)`,
    };
  }
  if (['png', 'jpg', 'jpeg', 'webp', 'bmp', 'gif'].includes(ext)) {
    const { readImageFileAsVectorObject } = await import('../import/fileImporter');
    const imgObj = await readImageFileAsVectorObject(file, layerId);
    return {
      kind: 'add-objects',
      objects: [imgObj],
      label: `Import Image: ${file.name}`,
      status: `Imported image ${file.name}`,
    };
  }
  if (ext === 'pdf') {
    onProgress?.('Extracting editable vector paths from PDF...');
    const { importPdfToObjects } = await import('../import/fileImporter');
    const pdfObjs = await importPdfToObjects(await file.arrayBuffer(), layerId);
    if (pdfObjs.length === 0) {
      return { kind: 'error', message: 'No vector paths detected in this PDF.' };
    }
    return {
      kind: 'add-objects',
      objects: pdfObjs,
      label: `Import PDF (${pdfObjs.length} paths)`,
      status: `Imported ${pdfObjs.length} editable vector path(s) from PDF`,
    };
  }
  if (ext === 'ai') {
    const buf = await file.arrayBuffer();
    const { extractEmbeddedVmpFromAiBuffer, importEpsToObjects } = await import('../import/fileImporter');
    const embeddedDoc = extractEmbeddedVmpFromAiBuffer(buf);
    if (embeddedDoc) {
      return {
        kind: 'open-doc',
        doc: embeddedDoc,
        label: `Open ${file.name}`,
        status: `Restored lossless VECTOR MASTER project from ${file.name}`,
      };
    }
    const epsText = new TextDecoder().decode(buf);
    const epsObjs = importEpsToObjects(epsText, layerId);
    if (epsObjs.length === 0) {
      return { kind: 'error', message: 'No PostScript paths detected in .ai file.' };
    }
    return {
      kind: 'add-objects',
      objects: epsObjs,
      label: `Import AI (${epsObjs.length} paths)`,
      status: `Imported ${epsObjs.length} editable vector path(s) from .AI`,
    };
  }
  if (ext === 'eps') {
    const { importEpsToObjects } = await import('../import/fileImporter');
    const epsObjs = importEpsToObjects(await file.text(), layerId);
    if (epsObjs.length === 0) {
      return { kind: 'error', message: `No PostScript paths detected in .${ext} file.` };
    }
    return {
      kind: 'add-objects',
      objects: epsObjs,
      label: `Import ${ext.toUpperCase()} (${epsObjs.length} paths)`,
      status: `Imported ${epsObjs.length} editable vector path(s) from .${ext.toUpperCase()}`,
    };
  }
  return { kind: 'error', message: `Unsupported file format: .${ext}` };
}
