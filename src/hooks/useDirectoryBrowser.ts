import { useCallback, useState } from 'react';
import { getFileExtension } from '../storage/openFilePreview';

export interface LocalFsEntryHandle {
  kind: 'file' | 'directory';
  name: string;
}

export interface LocalFsWritableStream {
  write: (data: Blob | string | BufferSource) => Promise<void>;
  close: () => Promise<void>;
}

export interface LocalFsFileHandle extends LocalFsEntryHandle {
  kind: 'file';
  getFile: () => Promise<File>;
  createWritable?: () => Promise<LocalFsWritableStream>;
}

export interface LocalFsDirectoryHandle extends LocalFsEntryHandle {
  kind: 'directory';
  values: () => AsyncIterable<LocalFsFileHandle | LocalFsDirectoryHandle>;
  getFileHandle?: (name: string, options?: { create?: boolean }) => Promise<LocalFsFileHandle>;
  getDirectoryHandle?: (name: string, options?: { create?: boolean }) => Promise<LocalFsDirectoryHandle>;
  removeEntry?: (name: string, options?: { recursive?: boolean }) => Promise<void>;
}

export interface LocalEntryRow {
  id: string;
  name: string;
  kind: 'file' | 'directory';
  ext: string;
  sizeBytes?: number;
  modifiedMs: number;
  handle: LocalFsFileHandle | LocalFsDirectoryHandle;
}

export function isValidLocalFilename(name: string): boolean {
  const trimmed = name.trim();
  if (!trimmed || trimmed === '.' || trimmed === '..') return false;
  if (/[<>:"/\\|?*\x00-\x1f]/.test(trimmed)) return false;
  return true;
}

/**
 * Safely creates a new subfolder inside an already-open local FileSystemDirectoryHandle.
 */
export async function createDirectoryInHandle(
  parentHandle: LocalFsDirectoryHandle,
  folderName: string
): Promise<{ ok: true; handle: LocalFsDirectoryHandle; name: string } | { ok: false; error: string }> {
  const clean = folderName.trim();
  if (!isValidLocalFilename(clean)) {
    return { ok: false, error: 'Invalid folder name.' };
  }
  if (typeof parentHandle.getDirectoryHandle !== 'function') {
    return { ok: false, error: 'This browser does not allow creating folders here.' };
  }
  try {
    const created = await parentHandle.getDirectoryHandle(clean, { create: true });
    return { ok: true, handle: created, name: clean };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to create folder in selected directory.',
    };
  }
}

/**
 * Safely deletes a file or folder entry inside an already-open local FileSystemDirectoryHandle.
 */
export async function removeEntryInHandle(
  parentHandle: LocalFsDirectoryHandle,
  entryName: string,
  recursive = false
): Promise<{ ok: true; name: string } | { ok: false; error: string }> {
  const clean = entryName.trim();
  if (!isValidLocalFilename(clean)) {
    return { ok: false, error: 'Invalid entry name.' };
  }
  if (typeof parentHandle.removeEntry !== 'function') {
    return { ok: false, error: 'This browser does not allow deleting entries here.' };
  }
  try {
    await parentHandle.removeEntry(clean, { recursive });
    return { ok: true, name: clean };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to delete entry from selected directory.',
    };
  }
}

/**
 * Safely renames a file inside an already-open local FileSystemDirectoryHandle
 * by copying its contents to the new name and removing the original only after
 * the copy finishes closing cleanly.
 */
export async function renameFileInHandle(
  parentHandle: LocalFsDirectoryHandle,
  oldName: string,
  newName: string
): Promise<{ ok: true; oldName: string; newName: string } | { ok: false; error: string }> {
  const cleanOld = oldName.trim();
  const cleanNew = newName.trim();
  if (!isValidLocalFilename(cleanOld) || !isValidLocalFilename(cleanNew)) {
    return { ok: false, error: 'Invalid filename. Avoid / \\ : * ? " < > | characters.' };
  }
  if (cleanOld === cleanNew) {
    return { ok: true, oldName: cleanOld, newName: cleanNew };
  }
  if (typeof parentHandle.getFileHandle !== 'function' || typeof parentHandle.removeEntry !== 'function') {
    return { ok: false, error: 'This browser does not allow renaming files here.' };
  }
  try {
    const isCaseOnlyRename = cleanOld.toLowerCase() === cleanNew.toLowerCase();
    if (!isCaseOnlyRename) {
      try {
        await parentHandle.getFileHandle(cleanNew, { create: false });
        return { ok: false, error: `A file named "${cleanNew}" already exists.` };
      } catch {
        // Expected when destination does not exist
      }
    }
    const sourceHandle = await parentHandle.getFileHandle(cleanOld, { create: false });
    const sourceFile = await sourceHandle.getFile();
    const bytes = await sourceFile.arrayBuffer();
    const targetHandle = await parentHandle.getFileHandle(cleanNew, { create: true });
    if (typeof targetHandle.createWritable !== 'function') {
      return { ok: false, error: 'Direct file writing is unavailable for this folder handle.' };
    }
    const writable = await targetHandle.createWritable();
    await writable.write(bytes);
    await writable.close();
    if (!isCaseOnlyRename) {
      await parentHandle.removeEntry(cleanOld);
    }
    return { ok: true, oldName: cleanOld, newName: cleanNew };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to rename file in selected directory.',
    };
  }
}

/**
 * Writes content directly into an already-open local FileSystemDirectoryHandle.
 * Rejects path-traversal characters before touching the file system.
 */
export async function writeFileToDirectoryHandle(
  dirHandle: LocalFsDirectoryHandle,
  filename: string,
  content: Blob | string | Uint8Array,
  mimeType: string
): Promise<{ ok: true; filename: string } | { ok: false; error: string }> {
  if (!isValidLocalFilename(filename)) {
    return { ok: false, error: 'Invalid filename for direct folder save.' };
  }
  if (typeof dirHandle.getFileHandle !== 'function') {
    return { ok: false, error: 'This browser does not allow direct writes to the selected folder.' };
  }
  try {
    const fileHandle = await dirHandle.getFileHandle(filename.trim(), { create: true });
    if (typeof fileHandle.createWritable !== 'function') {
      return { ok: false, error: 'Direct file writing is unavailable for this folder handle.' };
    }
    const writable = await fileHandle.createWritable();
    const blob =
      content instanceof Blob
        ? content
        : content instanceof Uint8Array
          ? new Blob([content.slice().buffer as ArrayBuffer], { type: mimeType })
          : new Blob([content], { type: mimeType });
    await writable.write(blob);
    await writable.close();
    return { ok: true, filename: filename.trim() };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to write directly to the selected folder.',
    };
  }
}

export async function readLocalDirectoryEntries(
  dirHandle: LocalFsDirectoryHandle
): Promise<LocalEntryRow[]> {
  const next: LocalEntryRow[] = [];
  for await (const entry of dirHandle.values()) {
    if (entry.kind === 'directory') {
      next.push({
        id: `ldir:${entry.name}`,
        name: entry.name,
        kind: 'directory',
        ext: '',
        modifiedMs: 0,
        handle: entry,
      });
    } else {
      let sizeBytes: number | undefined;
      let modifiedMs = 0;
      try {
        const f = await entry.getFile();
        sizeBytes = f.size;
        modifiedMs = f.lastModified;
      } catch {
        // Permission or transient metadata read error
      }
      next.push({
        id: `lfile:${entry.name}`,
        name: entry.name,
        kind: 'file',
        ext: getFileExtension(entry.name),
        sizeBytes,
        modifiedMs,
        handle: entry,
      });
    }
  }
  return next;
}

export interface DirectoryHistoryState<TLocation> {
  history: TLocation[];
  historyIndex: number;
  current: TLocation;
  canGoBack: boolean;
  canGoForward: boolean;
  push: (loc: TLocation) => void;
  back: () => TLocation | null;
  forward: () => TLocation | null;
  reset: (initial: TLocation) => void;
}

export function useDirectoryHistory<TLocation>(
  initialLocation: TLocation
): DirectoryHistoryState<TLocation> {
  const [history, setHistory] = useState<TLocation[]>([initialLocation]);
  const [historyIndex, setHistoryIndex] = useState<number>(0);

  const push = useCallback(
    (loc: TLocation) => {
      setHistory((prev) => [...prev.slice(0, historyIndex + 1), loc]);
      setHistoryIndex((idx) => idx + 1);
    },
    [historyIndex]
  );

  const back = useCallback((): TLocation | null => {
    if (historyIndex <= 0) return null;
    const nextIdx = historyIndex - 1;
    setHistoryIndex(nextIdx);
    return history[nextIdx] ?? null;
  }, [history, historyIndex]);

  const forward = useCallback((): TLocation | null => {
    if (historyIndex >= history.length - 1) return null;
    const nextIdx = historyIndex + 1;
    setHistoryIndex(nextIdx);
    return history[nextIdx] ?? null;
  }, [history, historyIndex]);

  const reset = useCallback((initial: TLocation) => {
    setHistory([initial]);
    setHistoryIndex(0);
  }, []);

  return {
    history,
    historyIndex,
    current: history[historyIndex] ?? initialLocation,
    canGoBack: historyIndex > 0,
    canGoForward: historyIndex < history.length - 1,
    push,
    back,
    forward,
    reset,
  };
}
