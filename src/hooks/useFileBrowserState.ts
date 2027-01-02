import { useCallback, useState } from 'react';
import {
  VirtualFsState,
  createVirtualFolder,
  deleteVirtualFolder,
  loadVirtualFs,
  moveVirtualFileToFolder,
  moveVirtualFolderToParent,
  renameVirtualFolder,
  saveVirtualFs,
} from '../storage/virtualFileSystem';

export const VM_BROWSER_DRAG_MIME = 'application/x-vm-browser-item';

const FILE_BROWSER_PREFS_KEY = 'vector_master_file_browser_prefs_v1';

export type BrowserPrefsSortField = 'name' | 'modified' | 'type' | 'size';
export type BrowserPrefsSortDirection = 'asc' | 'desc';

export interface FileBrowserPrefs {
  viewMode: 'list' | 'grid';
  sortField: BrowserPrefsSortField;
  sortDir: BrowserPrefsSortDirection;
  showPreview: boolean;
}

export const DEFAULT_FILE_BROWSER_PREFS: FileBrowserPrefs = {
  viewMode: 'list',
  sortField: 'name',
  sortDir: 'asc',
  showPreview: true,
};

/** Loads persisted file browser layout preferences (SSR/Node safe). */
export function loadFileBrowserPreferences(): FileBrowserPrefs {
  if (typeof localStorage === 'undefined') return { ...DEFAULT_FILE_BROWSER_PREFS };
  try {
    const raw = localStorage.getItem(FILE_BROWSER_PREFS_KEY);
    if (!raw) return { ...DEFAULT_FILE_BROWSER_PREFS };
    const parsed = JSON.parse(raw) as Partial<FileBrowserPrefs>;
    const viewMode: 'list' | 'grid' = parsed.viewMode === 'grid' ? 'grid' : 'list';
    const sortField: BrowserPrefsSortField =
      parsed.sortField === 'modified' || parsed.sortField === 'type' || parsed.sortField === 'size'
        ? parsed.sortField
        : 'name';
    const sortDir: BrowserPrefsSortDirection = parsed.sortDir === 'desc' ? 'desc' : 'asc';
    const showPreview = typeof parsed.showPreview === 'boolean' ? parsed.showPreview : true;
    return { viewMode, sortField, sortDir, showPreview };
  } catch {
    return { ...DEFAULT_FILE_BROWSER_PREFS };
  }
}

export const FILE_BROWSER_PREFS_EVENT = 'vm:file-browser-prefs-changed';

/** Saves file browser layout preferences to localStorage (SSR/Node safe) and notifies other dialogs. */
export function saveFileBrowserPreferences(prefs: FileBrowserPrefs): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(FILE_BROWSER_PREFS_KEY, JSON.stringify(prefs));
    if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
      window.dispatchEvent(new CustomEvent<FileBrowserPrefs>(FILE_BROWSER_PREFS_EVENT, { detail: prefs }));
    }
  } catch {
    // Ignore quota / private browsing errors
  }
}

/** Subscribes to preference updates dispatched by another dialog or tab. */
export function subscribeFileBrowserPreferences(
  onChange: (prefs: FileBrowserPrefs) => void
): () => void {
  if (typeof window === 'undefined') return () => {};
  const onLocalEvent = (e: Event) => {
    const detail = (e as CustomEvent<FileBrowserPrefs>).detail;
    if (detail) onChange(detail);
  };
  const onStorage = (e: StorageEvent) => {
    if (e.key === FILE_BROWSER_PREFS_KEY) onChange(loadFileBrowserPreferences());
  };
  window.addEventListener(FILE_BROWSER_PREFS_EVENT, onLocalEvent);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(FILE_BROWSER_PREFS_EVENT, onLocalEvent);
    window.removeEventListener('storage', onStorage);
  };
}

/** Formats folder breadcrumb segments into a clean display path string. */
export function formatBreadcrumbPath(segments: readonly string[], rootLabel = 'Workspace'): string {
  const cleaned = segments.map((s) => s.trim()).filter(Boolean);
  if (cleaned.length === 0) return rootLabel;
  return [rootLabel, ...cleaned].join(' / ');
}

/**
 * Returns true when a keyboard event requests navigating up one folder
 * (`Backspace` or `Alt+ArrowUp`).
 */
export function isUpFolderShortcut(e: Pick<KeyboardEvent, 'key' | 'altKey'>): boolean {
  return e.key === 'Backspace' || (e.altKey && e.key === 'ArrowUp');
}

/** Returns true for Ctrl/Cmd+A select-all shortcuts in file browser dialogs. */
export function isSelectAllShortcut(
  e: Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'metaKey'>
): boolean {
  return Boolean((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a');
}

/** Returns true for Ctrl/Cmd+Z undo shortcuts (excluding Shift+Z redo). */
export function isUndoShortcut(
  e: Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'metaKey' | 'shiftKey'>
): boolean {
  return Boolean((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'z');
}

/** Returns true when a file browser row kind supports in-dialog renaming. */
export function isRenamableBrowserKind(kind: string): boolean {
  return kind === 'folder' || kind === 'local-file';
}

/** Returns true when a file browser row kind supports deletion. */
export function isDeletableBrowserKind(kind: string): boolean {
  return kind === 'folder' || kind === 'local-file' || kind === 'local-dir';
}

/**
 * Computes the next multi-selection set when clicking a file browser row
 * with optional Ctrl/Cmd toggle or Shift contiguous range modifiers.
 */
export function computeBrowserMultiSelection(
  orderedIds: readonly string[],
  currentIds: readonly string[],
  anchorId: string | null,
  clickedId: string,
  modifiers: { shiftKey?: boolean; ctrlKey?: boolean; metaKey?: boolean }
): { nextIds: string[]; nextAnchorId: string } {
  if (modifiers.shiftKey && anchorId) {
    const start = orderedIds.indexOf(anchorId);
    const end = orderedIds.indexOf(clickedId);
    if (start >= 0 && end >= 0) {
      const [lo, hi] = start <= end ? [start, end] : [end, start];
      return {
        nextIds: orderedIds.slice(lo, hi + 1),
        nextAnchorId: anchorId,
      };
    }
  }
  if (modifiers.ctrlKey || modifiers.metaKey) {
    const exists = currentIds.includes(clickedId);
    const nextIds = exists
      ? currentIds.filter((id) => id !== clickedId)
      : [...currentIds, clickedId];
    return { nextIds, nextAnchorId: clickedId };
  }
  return { nextIds: [clickedId], nextAnchorId: clickedId };
}

/**
 * Shared virtual file-system state and multi-select management used across
 * OpenFileDialog and SaveFileDialog to eliminate duplicated logic.
 */
export function useFileBrowserState() {
  const [vfs, setVfs] = useState<VirtualFsState>(() => loadVirtualFs());
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [selectionAnchorId, setSelectionAnchorId] = useState<string | null>(null);

  const reloadVfs = useCallback(() => {
    setVfs(loadVirtualFs());
  }, []);

  const commitVfs = useCallback((next: VirtualFsState) => {
    setVfs(next);
    saveVirtualFs(next);
  }, []);

  const createFolder = useCallback(
    (parentId: string | null, name: string): { ok: boolean; error?: string } => {
      const res = createVirtualFolder(vfs, parentId, name);
      if (res.error) return { ok: false, error: res.error };
      commitVfs(res.state);
      return { ok: true };
    },
    [commitVfs, vfs]
  );

  const renameFolder = useCallback(
    (folderId: string, nextName: string): { ok: boolean; error?: string } => {
      const res = renameVirtualFolder(vfs, folderId, nextName);
      if (res.error) return { ok: false, error: res.error };
      commitVfs(res.state);
      return { ok: true };
    },
    [commitVfs, vfs]
  );

  const deleteFolder = useCallback(
    (folderId: string) => {
      const next = deleteVirtualFolder(vfs, folderId);
      commitVfs(next);
    },
    [commitVfs, vfs]
  );

  const moveFolder = useCallback(
    (folderId: string, targetParentId: string | null): { ok: boolean; error?: string } => {
      const res = moveVirtualFolderToParent(vfs, folderId, targetParentId);
      if (res.error) return { ok: false, error: res.error };
      commitVfs(res.state);
      return { ok: true };
    },
    [commitVfs, vfs]
  );

  const moveFile = useCallback(
    (item: { id: string; projectId?: string; name?: string; format?: string }, targetFolderId: string | null) => {
      const next = moveVirtualFileToFolder(vfs, item, targetFolderId);
      commitVfs(next);
    },
    [commitVfs, vfs]
  );

  const applyRowSelection = useCallback(
    (
      orderedIds: readonly string[],
      clickedId: string,
      modifiers: { shiftKey?: boolean; ctrlKey?: boolean; metaKey?: boolean } = {}
    ) => {
      const { nextIds, nextAnchorId } = computeBrowserMultiSelection(
        orderedIds,
        selectedIds,
        selectionAnchorId,
        clickedId,
        modifiers
      );
      setSelectedIds(nextIds);
      setSelectionAnchorId(nextAnchorId);
      return nextIds;
    },
    [selectedIds, selectionAnchorId]
  );

  const clearSelection = useCallback(() => {
    setSelectedIds([]);
    setSelectionAnchorId(null);
  }, []);

  return {
    vfs,
    setVfs,
    reloadVfs,
    commitVfs,
    createFolder,
    renameFolder,
    deleteFolder,
    moveFolder,
    moveFile,
    selectedIds,
    setSelectedIds,
    selectionAnchorId,
    setSelectionAnchorId,
    applyRowSelection,
    clearSelection,
  };
}
