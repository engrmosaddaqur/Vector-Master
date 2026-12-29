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

/**
 * Returns true when a keyboard event requests navigating up one folder
 * (`Backspace` or `Alt+ArrowUp`).
 */
export function isUpFolderShortcut(e: Pick<KeyboardEvent, 'key' | 'altKey'>): boolean {
  return e.key === 'Backspace' || (e.altKey && e.key === 'ArrowUp');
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
