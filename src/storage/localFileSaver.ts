export type ProjectSaveFormat =
  | 'vmp'
  | 'vm'
  | 'vmpack'
  | 'pdf'
  | 'ai'
  | 'svg'
  | 'eps'
  | 'dxf'
  | 'png'
  | 'jpg'
  | 'webp'
  | 'json';

export type ProjectSaveMode = 'save' | 'save-as' | 'save-copy' | 'save-vm' | 'export-vmpack';

export type SaveFormatCategory = 'project' | 'vector' | 'raster';

export interface UniversalFormatMeta {
  ext: ProjectSaveFormat;
  mimeType: string;
  pickerMimeType: string;
  label: string;
  description: string;
  category: SaveFormatCategory;
  extensions: string[];
  pickerTypes: SaveFilePickerAcceptType[];
  electronFilters: Array<{ name: string; extensions: string[] }>;
}

export interface SaveFilePickerAcceptType {
  description: string;
  accept: Record<string, string[]>;
}

export interface FileSystemWritableLike {
  write: (data: Blob | Uint8Array | string | ArrayBuffer) => Promise<void>;
  close: () => Promise<void>;
}

export interface FileSystemFileHandleLike {
  name: string;
  createWritable: () => Promise<FileSystemWritableLike>;
}

interface WindowWithSavePicker extends Window {
  showSaveFilePicker?: (options?: {
    suggestedName?: string;
    excludeAcceptAllOption?: boolean;
    types?: SaveFilePickerAcceptType[];
  }) => Promise<FileSystemFileHandleLike>;
  electronAPI?: {
    saveVmpFile?: (
      defaultName: string,
      content: string,
      options?: {
        silentIfKnown?: boolean;
        forceDialog?: boolean;
        title?: string;
        filters?: Array<{ name: string; extensions: string[] }>;
        preserveLastPath?: boolean;
      }
    ) => Promise<{ ok: boolean; canceled?: boolean; filePath?: string; fileName?: string; error?: string } | boolean>;
    saveExportFile?: (
      defaultName: string,
      base64Data: string,
      mimeType?: string
    ) => Promise<{ ok: boolean; canceled?: boolean; filePath?: string; fileName?: string; error?: string } | boolean>;
    pickSavePath?: (options: {
      defaultName: string;
      title?: string;
      filters?: Array<{ name: string; extensions: string[] }>;
      preserveLastPath?: boolean;
    }) => Promise<{ canceled: boolean; filePath?: string; fileName?: string; error?: string }>;
    writeSavedFile?: (
      filePath: string,
      base64Data: string,
      preserveLastPath?: boolean
    ) => Promise<{ ok: boolean; filePath?: string; fileName?: string; error?: string }>;
  };
  VectorMasterAndroid?: {
    saveFile?: (fileName: string, base64Data: string, mimeType: string, shareAfterSave: boolean) => string;
  };
}

export const UNIVERSAL_SAVE_FORMATS: ProjectSaveFormat[] = [
  'vmp',
  'vm',
  'vmpack',
  'pdf',
  'ai',
  'svg',
  'eps',
  'dxf',
  'png',
  'jpg',
  'webp',
  'json',
];

const FORMAT_META_MAP: Record<ProjectSaveFormat, Omit<UniversalFormatMeta, 'pickerTypes' | 'electronFilters'>> = {
  vmp: {
    ext: 'vmp',
    mimeType: 'application/json',
    pickerMimeType: 'application/json',
    label: 'VECTOR MASTER Project (*.vmp)',
    description: 'VECTOR MASTER Project (*.vmp)',
    category: 'project',
    extensions: ['vmp'],
  },
  vm: {
    ext: 'vm',
    mimeType: 'application/json',
    pickerMimeType: 'application/json',
    label: 'VECTOR MASTER Package (*.vm)',
    description: 'VECTOR MASTER Package (*.vm)',
    category: 'project',
    extensions: ['vm'],
  },
  vmpack: {
    ext: 'vmpack',
    mimeType: 'application/zip',
    pickerMimeType: 'application/zip',
    label: 'VECTOR MASTER Archive (*.vmpack)',
    description: 'VECTOR MASTER Archive (*.vmpack)',
    category: 'project',
    extensions: ['vmpack'],
  },
  pdf: {
    ext: 'pdf',
    mimeType: 'application/pdf',
    pickerMimeType: 'application/pdf',
    label: 'Adobe PDF (*.pdf)',
    description: 'Adobe PDF (*.pdf)',
    category: 'vector',
    extensions: ['pdf'],
  },
  ai: {
    ext: 'ai',
    mimeType: 'application/pdf',
    pickerMimeType: 'application/pdf',
    label: 'Adobe Illustrator (*.ai)',
    description: 'Adobe Illustrator (*.ai)',
    category: 'vector',
    extensions: ['ai'],
  },
  svg: {
    ext: 'svg',
    mimeType: 'image/svg+xml',
    pickerMimeType: 'image/svg+xml',
    label: 'SVG Vector (*.svg)',
    description: 'Scalable Vector Graphics (*.svg)',
    category: 'vector',
    extensions: ['svg'],
  },
  eps: {
    ext: 'eps',
    mimeType: 'application/postscript',
    pickerMimeType: 'text/plain',
    label: 'EPS Vector (*.eps)',
    description: 'Encapsulated PostScript (*.eps)',
    category: 'vector',
    extensions: ['eps'],
  },
  dxf: {
    ext: 'dxf',
    mimeType: 'application/dxf',
    pickerMimeType: 'text/plain',
    label: 'AutoCAD DXF (*.dxf)',
    description: 'AutoCAD DXF (*.dxf)',
    category: 'vector',
    extensions: ['dxf'],
  },
  png: {
    ext: 'png',
    mimeType: 'image/png',
    pickerMimeType: 'image/png',
    label: 'PNG Image (*.png)',
    description: 'PNG Image (*.png)',
    category: 'raster',
    extensions: ['png'],
  },
  jpg: {
    ext: 'jpg',
    mimeType: 'image/jpeg',
    pickerMimeType: 'image/jpeg',
    label: 'JPEG Image (*.jpg; *.jpeg)',
    description: 'JPEG Image (*.jpg; *.jpeg)',
    category: 'raster',
    extensions: ['jpg', 'jpeg'],
  },
  webp: {
    ext: 'webp',
    mimeType: 'image/webp',
    pickerMimeType: 'image/webp',
    label: 'WebP Image (*.webp)',
    description: 'WebP Image (*.webp)',
    category: 'raster',
    extensions: ['webp'],
  },
  json: {
    ext: 'json',
    mimeType: 'application/json',
    pickerMimeType: 'application/json',
    label: 'JSON Document (*.json)',
    description: 'JSON Document (*.json)',
    category: 'project',
    extensions: ['json'],
  },
};

export interface LocalSaveRequest {
  docId?: string;
  suggestedName: string;
  mimeType: string;
  extension: string;
  description: string;
  title?: string;
  content: string | Uint8Array | Blob;
  forceDialog?: boolean;
  preserveLastPath?: boolean;
  useElectronVmpChannel?: boolean;
  allowDirectDownloadFallback?: boolean;
}

export type LocalSaveMethod = 'electron' | 'android' | 'fs-picker' | 'download';

export interface LocalSaveResult {
  ok: boolean;
  canceled?: boolean;
  method?: LocalSaveMethod;
  location?: string;
  format?: ProjectSaveFormat;
  error?: string;
  needsFallbackDialog?: boolean;
  fallbackReason?: 'unsupported' | 'iframe-blocked' | 'error';
}

const rememberedHandles = new Map<string, FileSystemFileHandleLike>();

export function clearRememberedFileHandle(docId?: string): void {
  if (!docId) {
    rememberedHandles.clear();
    return;
  }
  rememberedHandles.delete(docId);
}

const KNOWN_EXT_REGEX = /\.(vmp|vmpack|vm|pdf|ai|svg|eps|dxf|png|jpe?g|webp|json)$/i;

export function inferSaveFormatFromFilename(filename: string, fallback: ProjectSaveFormat = 'vmp'): ProjectSaveFormat {
  const m = (filename || '').trim().match(KNOWN_EXT_REGEX);
  if (!m) return fallback;
  const ext = m[1].toLowerCase();
  if (ext === 'jpeg') return 'jpg';
  if ((UNIVERSAL_SAVE_FORMATS as string[]).includes(ext)) {
    return ext as ProjectSaveFormat;
  }
  return fallback;
}

export function sanitizeSaveFilename(rawName: string, extension: string): string {
  const cleanExt = extension.replace(/^\.+/, '').toLowerCase() || 'vmp';
  const stripped = (rawName || 'Untitled')
    .trim()
    .replace(/[\\/:*?"<>|\x00-\x1F]+/g, '_')
    .replace(/\.+$/g, '');
  const base = stripped.replace(KNOWN_EXT_REGEX, '').trim() || 'Untitled';
  return `${base}.${cleanExt}`;
}

export function getProjectFormatMeta(format: ProjectSaveFormat): UniversalFormatMeta {
  const base = FORMAT_META_MAP[format] || FORMAT_META_MAP.vmp;
  const dotExts = base.extensions.map((e) => `.${e}`);
  return {
    ...base,
    pickerTypes: [
      {
        description: base.description,
        accept: { [base.pickerMimeType]: dotExts },
      },
    ],
    electronFilters: [
      { name: base.description, extensions: [...base.extensions] },
      { name: 'All Files', extensions: ['*'] },
    ],
  };
}

export function getAllUniversalPickerTypes(primaryFormat: ProjectSaveFormat = 'vmp'): SaveFilePickerAcceptType[] {
  const ordered = [primaryFormat, ...UNIVERSAL_SAVE_FORMATS.filter((f) => f !== primaryFormat)];
  return ordered.map((fmt) => {
    const meta = FORMAT_META_MAP[fmt];
    return {
      description: meta.description,
      accept: { [meta.pickerMimeType]: meta.extensions.map((e) => `.${e}`) },
    };
  });
}

export function getAllUniversalElectronFilters(
  primaryFormat: ProjectSaveFormat = 'vmp'
): Array<{ name: string; extensions: string[] }> {
  const ordered = [primaryFormat, ...UNIVERSAL_SAVE_FORMATS.filter((f) => f !== primaryFormat)];
  return [
    ...ordered.map((fmt) => {
      const meta = FORMAT_META_MAP[fmt];
      return { name: meta.description, extensions: [...meta.extensions] };
    }),
    { name: 'All Files', extensions: ['*'] },
  ];
}

export function getPickerTypesForExtension(extension: string, description?: string): SaveFilePickerAcceptType[] {
  const ext = extension.replace(/^\.+/, '').toLowerCase();
  if ((UNIVERSAL_SAVE_FORMATS as string[]).includes(ext)) {
    return getProjectFormatMeta(ext as ProjectSaveFormat).pickerTypes;
  }
  const mimeMap: Record<string, string> = {
    jpeg: 'image/jpeg',
    zip: 'application/zip',
    css: 'text/css',
    txt: 'text/plain',
    vmase: 'application/json',
  };
  const mime = mimeMap[ext] || 'application/octet-stream';
  return [
    {
      description: description || `${ext.toUpperCase()} File (*.${ext})`,
      accept: { [mime]: [`.${ext}`] },
    },
  ];
}

export function isRunningInsideIframe(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

export function canUseNativeSaveFilePicker(): boolean {
  if (typeof window === 'undefined') return false;
  const win = window as WindowWithSavePicker;
  if (typeof win.showSaveFilePicker !== 'function') return false;
  return !isRunningInsideIframe();
}

function uint8ToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

async function contentToBlob(content: string | Uint8Array | Blob, mimeType: string): Promise<Blob> {
  if (content instanceof Blob) return content;
  if (typeof content === 'string') return new Blob([content], { type: mimeType });
  const copy = new Uint8Array(content.byteLength);
  copy.set(content);
  return new Blob([copy.buffer], { type: mimeType });
}

async function contentToBase64(content: string | Uint8Array | Blob): Promise<string> {
  if (typeof content === 'string') {
    return uint8ToBase64(new TextEncoder().encode(content));
  }
  if (content instanceof Uint8Array) {
    return uint8ToBase64(content);
  }
  const buf = await content.arrayBuffer();
  return uint8ToBase64(new Uint8Array(buf));
}

export async function triggerBrowserDownload(
  content: string | Uint8Array | Blob,
  filename: string,
  mimeType: string
): Promise<LocalSaveResult> {
  const blob = await contentToBlob(content, mimeType);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  return { ok: true, method: 'download', location: filename };
}

/**
 * Opens the native OS Save As dialog FIRST (showing all 12 universal formats in "Save as type"),
 * detects which format the user actually chose, encodes real bytes for that format, and writes directly to disk.
 */
export async function saveWithUniversalNativeDialog(options: {
  docId?: string;
  baseName: string;
  defaultFormat: ProjectSaveFormat;
  title: string;
  forceDialog: boolean;
  preserveLastPath: boolean;
  encodeForFormat: (format: ProjectSaveFormat) => Promise<{ content: string | Uint8Array | Blob; mimeType: string }>;
  allowDirectDownloadFallback?: boolean;
}): Promise<LocalSaveResult> {
  if (typeof window === 'undefined') {
    return { ok: false, error: 'File saving is only available in a browser or app window.' };
  }
  const win = window as WindowWithSavePicker;
  const suggestedName = sanitizeSaveFilename(options.baseName, options.defaultFormat);

  // 1. Electron Desktop: native Windows dialog with ALL 12 universal formats in Save as type
  if (win.electronAPI?.pickSavePath && win.electronAPI?.writeSavedFile) {
    const picked = await win.electronAPI.pickSavePath({
      defaultName: suggestedName,
      title: options.title,
      filters: getAllUniversalElectronFilters(options.defaultFormat),
      preserveLastPath: options.preserveLastPath,
    });
    if (picked.canceled || !picked.filePath) {
      return { ok: false, canceled: true, method: 'electron' };
    }
    const chosenFormat = inferSaveFormatFromFilename(picked.fileName || picked.filePath, options.defaultFormat);
    const encoded = await options.encodeForFormat(chosenFormat);
    const b64 = await contentToBase64(encoded.content);
    const writeRes = await win.electronAPI.writeSavedFile(
      picked.filePath,
      b64,
      options.preserveLastPath && chosenFormat === 'vmp'
    );
    if (!writeRes.ok) {
      return { ok: false, error: writeRes.error || 'Failed to write file.', method: 'electron' };
    }
    return { ok: true, method: 'electron', location: writeRes.filePath || picked.filePath, format: chosenFormat };
  }

  // Fallback for older Electron bridge without pickSavePath
  if (win.electronAPI?.saveVmpFile && (options.defaultFormat === 'vmp' || options.defaultFormat === 'vm' || options.defaultFormat === 'json')) {
    const encoded = await options.encodeForFormat(options.defaultFormat);
    if (typeof encoded.content === 'string') {
      const res = await win.electronAPI.saveVmpFile(suggestedName, encoded.content, {
        silentIfKnown: !options.forceDialog,
        forceDialog: options.forceDialog,
        title: options.title,
        filters: getAllUniversalElectronFilters(options.defaultFormat),
        preserveLastPath: options.preserveLastPath,
      });
      if (typeof res === 'object' && res !== null) {
        if (res.canceled) return { ok: false, canceled: true, method: 'electron' };
        if (res.ok) return { ok: true, method: 'electron', location: res.filePath || suggestedName, format: options.defaultFormat };
        return { ok: false, error: res.error || 'Failed to save file.', method: 'electron' };
      }
      return res === true
        ? { ok: true, method: 'electron', location: suggestedName, format: options.defaultFormat }
        : { ok: false, canceled: true, method: 'electron' };
    }
  }

  if (win.electronAPI?.saveExportFile) {
    const encoded = await options.encodeForFormat(options.defaultFormat);
    const base64Data = await contentToBase64(encoded.content);
    const res = await win.electronAPI.saveExportFile(suggestedName, base64Data, encoded.mimeType);
    if (typeof res === 'object' && res !== null) {
      if (res.canceled) return { ok: false, canceled: true, method: 'electron' };
      if (res.ok) return { ok: true, method: 'electron', location: res.filePath || suggestedName, format: options.defaultFormat };
      return { ok: false, error: res.error || 'Failed to save file.', method: 'electron' };
    }
    return res === true
      ? { ok: true, method: 'electron', location: suggestedName, format: options.defaultFormat }
      : { ok: false, canceled: true, method: 'electron' };
  }

  // 2. Android APK native storage bridge
  if (win.VectorMasterAndroid?.saveFile) {
    const encoded = await options.encodeForFormat(options.defaultFormat);
    const base64Data = await contentToBase64(encoded.content);
    const rawJson = win.VectorMasterAndroid.saveFile(suggestedName, base64Data, encoded.mimeType, false);
    let parsed: { ok?: boolean; location?: string; error?: string } = {};
    try {
      parsed = JSON.parse(rawJson || '{}');
    } catch {
      parsed = { ok: false, error: 'Invalid response from Android storage bridge.' };
    }
    if (!parsed.ok) {
      return { ok: false, error: parsed.error || 'Failed to save file on Android device.', method: 'android' };
    }
    return {
      ok: true,
      method: 'android',
      location: parsed.location || `Downloads/VECTOR MASTER/${suggestedName}`,
      format: options.defaultFormat,
    };
  }

  // 3. Standalone Desktop Browser (Edge/Chrome/Brave/Opera): real OS Save As dialog with all 12 universal formats
  if (typeof win.showSaveFilePicker === 'function') {
    const docKey = options.docId && !options.forceDialog ? options.docId : null;
    if (docKey) {
      const existingHandle = rememberedHandles.get(docKey);
      if (existingHandle) {
        try {
          const handleFormat = inferSaveFormatFromFilename(existingHandle.name, options.defaultFormat);
          const encoded = await options.encodeForFormat(handleFormat);
          const writable = await existingHandle.createWritable();
          const blob = await contentToBlob(encoded.content, encoded.mimeType);
          await writable.write(blob);
          await writable.close();
          return { ok: true, method: 'fs-picker', location: existingHandle.name || suggestedName, format: handleFormat };
        } catch (err) {
          rememberedHandles.delete(docKey);
          if (err instanceof DOMException && err.name === 'AbortError') {
            return { ok: false, canceled: true, method: 'fs-picker' };
          }
        }
      }
    }

    let handle: FileSystemFileHandleLike | null = null;
    try {
      try {
        handle = await win.showSaveFilePicker({
          suggestedName,
          excludeAcceptAllOption: false,
          types: getAllUniversalPickerTypes(options.defaultFormat),
        });
      } catch (innerErr) {
        if (innerErr instanceof TypeError) {
          handle = await win.showSaveFilePicker({
            suggestedName,
            excludeAcceptAllOption: false,
          });
        } else {
          throw innerErr;
        }
      }
    } catch (pickerErr) {
      if (pickerErr instanceof DOMException && pickerErr.name === 'AbortError') {
        return { ok: false, canceled: true, method: 'fs-picker' };
      }
      const isSecurityBlocked =
        pickerErr instanceof DOMException &&
        (pickerErr.name === 'SecurityError' || pickerErr.name === 'NotAllowedError');
      if (options.allowDirectDownloadFallback) {
        try {
          const encoded = await options.encodeForFormat(options.defaultFormat);
          const dl = await triggerBrowserDownload(encoded.content, suggestedName, encoded.mimeType);
          return { ...dl, format: options.defaultFormat };
        } catch (encErr) {
          return { ok: false, error: encErr instanceof Error ? encErr.message : 'Failed to encode file.' };
        }
      }
      return {
        ok: false,
        needsFallbackDialog: true,
        fallbackReason: isSecurityBlocked || isRunningInsideIframe() ? 'iframe-blocked' : 'error',
      };
    }

    try {
      const chosenFormat = inferSaveFormatFromFilename(handle.name, options.defaultFormat);
      const encoded = await options.encodeForFormat(chosenFormat);
      const writable = await handle.createWritable();
      const blob = await contentToBlob(encoded.content, encoded.mimeType);
      await writable.write(blob);
      await writable.close();
      if (options.docId && options.preserveLastPath && chosenFormat === 'vmp') {
        rememberedHandles.set(options.docId, handle);
      }
      return { ok: true, method: 'fs-picker', location: handle.name || suggestedName, format: chosenFormat };
    } catch (writeErr) {
      if (writeErr instanceof DOMException && writeErr.name === 'AbortError') {
        return { ok: false, canceled: true, method: 'fs-picker' };
      }
      return {
        ok: false,
        method: 'fs-picker',
        error: writeErr instanceof Error ? writeErr.message : 'Failed to write file to selected location.',
      };
    }
  }

  if (options.allowDirectDownloadFallback) {
    const encoded = await options.encodeForFormat(options.defaultFormat);
    const dl = await triggerBrowserDownload(encoded.content, suggestedName, encoded.mimeType);
    return { ...dl, format: options.defaultFormat };
  }
  return {
    ok: false,
    needsFallbackDialog: true,
    fallbackReason: isRunningInsideIframe() ? 'iframe-blocked' : 'unsupported',
  };
}

/**
 * Simple helper for saving a single pre-encoded file (backup JSON, .vmase palette, CSS, export bytes, etc.).
 */
export async function saveLocalFileWithDialog(request: LocalSaveRequest): Promise<LocalSaveResult> {
  if (typeof window === 'undefined') {
    return { ok: false, error: 'File saving is only available in a browser or app window.' };
  }
  const win = window as WindowWithSavePicker;
  const filename = sanitizeSaveFilename(request.suggestedName, request.extension);

  if (request.useElectronVmpChannel && typeof request.content === 'string' && win.electronAPI?.saveVmpFile) {
    const res = await win.electronAPI.saveVmpFile(filename, request.content, {
      silentIfKnown: !request.forceDialog,
      forceDialog: Boolean(request.forceDialog),
      title: request.title,
      filters: [
        { name: request.description, extensions: [request.extension.replace(/^\.+/, '')] },
        { name: 'All Files', extensions: ['*'] },
      ],
      preserveLastPath: request.preserveLastPath !== false,
    });
    if (typeof res === 'object' && res !== null) {
      if (res.canceled) return { ok: false, canceled: true, method: 'electron' };
      if (res.ok) return { ok: true, method: 'electron', location: res.filePath || filename };
      return { ok: false, error: res.error || 'Failed to save file on desktop.', method: 'electron' };
    }
    return res === true
      ? { ok: true, method: 'electron', location: filename }
      : { ok: false, canceled: true, method: 'electron' };
  }

  if (win.electronAPI?.saveExportFile) {
    const base64Data = await contentToBase64(request.content);
    const res = await win.electronAPI.saveExportFile(filename, base64Data, request.mimeType);
    if (typeof res === 'object' && res !== null) {
      if (res.canceled) return { ok: false, canceled: true, method: 'electron' };
      if (res.ok) return { ok: true, method: 'electron', location: res.filePath || filename };
      return { ok: false, error: res.error || 'Failed to save file on desktop.', method: 'electron' };
    }
    return res === true
      ? { ok: true, method: 'electron', location: filename }
      : { ok: false, canceled: true, method: 'electron' };
  }

  if (win.VectorMasterAndroid?.saveFile) {
    const base64Data = await contentToBase64(request.content);
    const rawJson = win.VectorMasterAndroid.saveFile(filename, base64Data, request.mimeType, false);
    let parsed: { ok?: boolean; location?: string; error?: string } = {};
    try {
      parsed = JSON.parse(rawJson || '{}');
    } catch {
      parsed = { ok: false, error: 'Invalid response from Android storage bridge.' };
    }
    if (!parsed.ok) {
      return { ok: false, error: parsed.error || 'Failed to save file on Android device.', method: 'android' };
    }
    return {
      ok: true,
      method: 'android',
      location: parsed.location || `Downloads/VECTOR MASTER/${filename}`,
    };
  }

  if (typeof win.showSaveFilePicker === 'function') {
    let handle: FileSystemFileHandleLike | null = null;
    try {
      try {
        handle = await win.showSaveFilePicker({
          suggestedName: filename,
          excludeAcceptAllOption: false,
          types: getPickerTypesForExtension(request.extension, request.description),
        });
      } catch (innerErr) {
        if (innerErr instanceof TypeError) {
          handle = await win.showSaveFilePicker({
            suggestedName: filename,
            excludeAcceptAllOption: false,
          });
        } else {
          throw innerErr;
        }
      }
      const writable = await handle.createWritable();
      const blob = await contentToBlob(request.content, request.mimeType);
      await writable.write(blob);
      await writable.close();
      return { ok: true, method: 'fs-picker', location: handle.name || filename };
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return { ok: false, canceled: true, method: 'fs-picker' };
      }
      const isSecurityBlocked =
        err instanceof DOMException && (err.name === 'SecurityError' || err.name === 'NotAllowedError');
      if (request.allowDirectDownloadFallback) {
        return triggerBrowserDownload(request.content, filename, request.mimeType);
      }
      return {
        ok: false,
        needsFallbackDialog: true,
        fallbackReason: isSecurityBlocked ? 'iframe-blocked' : 'error',
      };
    }
  }

  if (request.allowDirectDownloadFallback) {
    return triggerBrowserDownload(request.content, filename, request.mimeType);
  }
  return {
    ok: false,
    needsFallbackDialog: true,
    fallbackReason: isRunningInsideIframe() ? 'iframe-blocked' : 'unsupported',
  };
}
