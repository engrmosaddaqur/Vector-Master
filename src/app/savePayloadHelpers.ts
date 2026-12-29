import type { SaveDialogExtraOptions } from '../components/SaveFileDialog';
import {
  ProjectSaveFormat,
  getProjectFormatMeta,
  sanitizeSaveFilename,
} from '../storage/localFileSaver';
import { buildUniversalExportBlob } from '../export/exportEngine';
import { packVectorDocToVmPackZip } from '../engine/vmpackZipBridge';
import { serializeToVmString } from '../engine/vmPackage';
import { VectorDocument } from '../engine/types';

export interface BuiltSavePayload {
  filename: string;
  content: string | Uint8Array | Blob;
  mimeType: string;
  description: string;
  assetCount: number;
}

/**
 * Pure save/export payload serializer shared by native save dialogs,
 * browser downloads, and direct PC folder saves.
 */
export async function buildProjectSavePayload(
  doc: VectorDocument,
  format: ProjectSaveFormat,
  baseName: string,
  selectedIds: string[],
  extra?: SaveDialogExtraOptions
): Promise<BuiltSavePayload> {
  const meta = getProjectFormatMeta(format);
  const filename = sanitizeSaveFilename(baseName, format);
  if (format === 'vmpack') {
    const packed = packVectorDocToVmPackZip(doc);
    return {
      filename,
      content: packed.zipBytes,
      mimeType: meta.mimeType,
      description: meta.description,
      assetCount: packed.manifest.assets.length,
    };
  }
  if (format === 'vm') {
    return {
      filename,
      content: serializeToVmString(doc, 'vm'),
      mimeType: meta.mimeType,
      description: meta.description,
      assetCount: 0,
    };
  }
  if (format === 'vmp' || format === 'json') {
    return {
      filename,
      content: JSON.stringify(doc, null, 2),
      mimeType: meta.mimeType,
      description: meta.description,
      assetCount: 0,
    };
  }
  const { blob, mimeType } = await buildUniversalExportBlob(doc, format, {
    scale: extra?.scale ?? 2,
    quality: extra?.quality ?? 0.92,
    transparentBg: extra?.transparentBg ?? (format === 'png' || format === 'webp'),
    allArtboards: extra?.allArtboards ?? false,
    includePrintMarks: extra?.includePrintMarks ?? false,
    selectedIds,
  });
  return {
    filename,
    content: blob,
    mimeType,
    description: meta.description,
    assetCount: 0,
  };
}
