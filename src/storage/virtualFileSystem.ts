export interface VirtualFolder {
  id: string;
  name: string;
  parentId: string | null;
  createdAt: string;
}

export interface VirtualFileEntry {
  id: string;
  name: string;
  folderId: string | null;
  format: string;
  sizeBytes?: number;
  objectCount?: number;
  updatedAt: string;
  projectId?: string;
}

export interface VirtualFsState {
  folders: VirtualFolder[];
  files: VirtualFileEntry[];
}

const VFS_STORAGE_KEY = 'vm_virtual_fs_v1';

export const DEFAULT_FOLDERS: VirtualFolder[] = [
  { id: 'fld_projects', name: 'My Projects', parentId: null, createdAt: '2025-01-01T00:00:00.000Z' },
  { id: 'fld_branding', name: 'Brand Kits', parentId: 'fld_projects', createdAt: '2025-01-01T00:00:00.000Z' },
  { id: 'fld_exports', name: 'Exports', parentId: null, createdAt: '2025-01-01T00:00:00.000Z' },
  { id: 'fld_archive', name: 'Archive', parentId: null, createdAt: '2025-01-01T00:00:00.000Z' },
];

export function createDefaultVirtualFs(): VirtualFsState {
  return {
    folders: DEFAULT_FOLDERS.map((f) => ({ ...f })),
    files: [],
  };
}

export function loadVirtualFs(): VirtualFsState {
  try {
    if (typeof window === 'undefined') return createDefaultVirtualFs();
    const raw = window.localStorage.getItem(VFS_STORAGE_KEY);
    if (!raw) return createDefaultVirtualFs();
    const parsed = JSON.parse(raw) as Partial<VirtualFsState>;
    if (!parsed || !Array.isArray(parsed.folders) || !Array.isArray(parsed.files)) {
      return createDefaultVirtualFs();
    }
    const existingIds = new Set(parsed.folders.map((f) => f.id));
    const mergedFolders = [...parsed.folders];
    for (const def of DEFAULT_FOLDERS) {
      if (!existingIds.has(def.id) && def.parentId === null) {
        mergedFolders.push({ ...def });
      }
    }
    return {
      folders: mergedFolders,
      files: parsed.files,
    };
  } catch {
    return createDefaultVirtualFs();
  }
}

export function saveVirtualFs(state: VirtualFsState): void {
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(VFS_STORAGE_KEY, JSON.stringify(state));
    }
  } catch {
    // ignore storage errors
  }
}

export function getFolderBreadcrumbs(
  state: VirtualFsState,
  folderId: string | null
): Array<{ id: string | null; name: string }> {
  const crumbs: Array<{ id: string | null; name: string }> = [];
  let cursor = folderId;
  const visited = new Set<string>();
  while (cursor && !visited.has(cursor)) {
    visited.add(cursor);
    const folder = state.folders.find((f) => f.id === cursor);
    if (!folder) break;
    crumbs.unshift({ id: folder.id, name: folder.name });
    cursor = folder.parentId;
  }
  return [{ id: null, name: 'Workspace' }, ...crumbs];
}

export function listChildFolders(state: VirtualFsState, parentId: string | null): VirtualFolder[] {
  return state.folders
    .filter((f) => f.parentId === parentId)
    .sort((a, b) => a.name.localeCompare(b.name));
}

export function createVirtualFolder(
  state: VirtualFsState,
  parentId: string | null,
  rawName: string
): { state: VirtualFsState; folder: VirtualFolder | null; error?: string } {
  const name = rawName.trim().replace(/[\\/:*?"<>|]/g, '-');
  if (!name) {
    return { state, folder: null, error: 'Folder name cannot be empty.' };
  }
  const duplicate = state.folders.some(
    (f) => f.parentId === parentId && f.name.toLowerCase() === name.toLowerCase()
  );
  if (duplicate) {
    return { state, folder: null, error: `A folder named "${name}" already exists here.` };
  }
  const folder: VirtualFolder = {
    id: `fld_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    name,
    parentId,
    createdAt: new Date().toISOString(),
  };
  return {
    state: {
      ...state,
      folders: [...state.folders, folder],
    },
    folder,
  };
}

export function upsertVirtualFile(
  state: VirtualFsState,
  entry: Omit<VirtualFileEntry, 'id' | 'updatedAt'> & { id?: string; updatedAt?: string }
): VirtualFsState {
  const now = entry.updatedAt ?? new Date().toISOString();
  const normalizedName = entry.name.trim().toLowerCase();
  const existingIdx = state.files.findIndex(
    (f) =>
      (entry.projectId && f.projectId === entry.projectId) ||
      (f.folderId === entry.folderId && f.name.toLowerCase() === normalizedName)
  );
  if (existingIdx >= 0) {
    const nextFiles = [...state.files];
    nextFiles[existingIdx] = {
      ...nextFiles[existingIdx],
      ...entry,
      updatedAt: now,
    };
    return { ...state, files: nextFiles };
  }
  const nextEntry: VirtualFileEntry = {
    id: entry.id ?? `file_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    name: entry.name.trim(),
    folderId: entry.folderId,
    format: entry.format.toLowerCase(),
    sizeBytes: entry.sizeBytes,
    objectCount: entry.objectCount,
    updatedAt: now,
    projectId: entry.projectId,
  };
  return { ...state, files: [nextEntry, ...state.files] };
}

export function detectFileCollision(
  state: VirtualFsState,
  folderId: string | null,
  filename: string
): VirtualFileEntry | null {
  const target = filename.trim().toLowerCase();
  if (!target) return null;
  return (
    state.files.find((f) => f.folderId === folderId && f.name.toLowerCase() === target) ?? null
  );
}

export function deleteVirtualFolder(state: VirtualFsState, folderId: string): VirtualFsState {
  const toDelete = new Set<string>([folderId]);
  let changed = true;
  while (changed) {
    changed = false;
    for (const f of state.folders) {
      if (f.parentId && toDelete.has(f.parentId) && !toDelete.has(f.id)) {
        toDelete.add(f.id);
        changed = true;
      }
    }
  }
  return {
    folders: state.folders.filter((f) => !toDelete.has(f.id)),
    files: state.files.map((file) =>
      file.folderId && toDelete.has(file.folderId) ? { ...file, folderId: null } : file
    ),
  };
}

export function renameVirtualFolder(
  state: VirtualFsState,
  folderId: string,
  rawName: string
): { state: VirtualFsState; folder: VirtualFolder | null; error?: string } {
  const target = state.folders.find((f) => f.id === folderId);
  if (!target) {
    return { state, folder: null, error: 'Folder not found.' };
  }
  const name = rawName.trim();
  if (!name || name === '.' || name === '..' || /[<>:"/\\|?*\x00-\x1f]/.test(name)) {
    return { state, folder: null, error: 'Invalid folder name.' };
  }
  const duplicate = state.folders.some(
    (f) => f.id !== folderId && f.parentId === target.parentId && f.name.toLowerCase() === name.toLowerCase()
  );
  if (duplicate) {
    return { state, folder: null, error: `A folder named "${name}" already exists here.` };
  }
  const updated: VirtualFolder = { ...target, name };
  return {
    state: {
      ...state,
      folders: state.folders.map((f) => (f.id === folderId ? updated : f)),
    },
    folder: updated,
  };
}

/**
 * Safely moves a workspace folder under a new parent folder, blocking cycles
 * (cannot move a folder into itself or one of its own descendants).
 */
export function moveVirtualFolderToParent(
  state: VirtualFsState,
  folderId: string,
  targetParentId: string | null
): { state: VirtualFsState; error?: string } {
  const target = state.folders.find((f) => f.id === folderId);
  if (!target) return { state, error: 'Folder not found.' };
  if (folderId === targetParentId) return { state, error: 'Cannot move a folder into itself.' };

  let cursor = targetParentId;
  const visited = new Set<string>();
  while (cursor && !visited.has(cursor)) {
    visited.add(cursor);
    if (cursor === folderId) {
      return { state, error: 'Cannot move a folder inside its own subfolder.' };
    }
    const parent = state.folders.find((f) => f.id === cursor);
    cursor = parent?.parentId ?? null;
  }

  const duplicate = state.folders.some(
    (f) => f.id !== folderId && f.parentId === targetParentId && f.name.toLowerCase() === target.name.toLowerCase()
  );
  if (duplicate) {
    return { state, error: `A folder named "${target.name}" already exists in that location.` };
  }

  return {
    state: {
      ...state,
      folders: state.folders.map((f) => (f.id === folderId ? { ...f, parentId: targetParentId } : f)),
    },
  };
}

/**
 * Assigns a workspace file entry (or project reference) to a destination folder.
 */
export function moveVirtualFileToFolder(
  state: VirtualFsState,
  item: { id: string; projectId?: string; name?: string; format?: string },
  targetFolderId: string | null
): VirtualFsState {
  const byIdIdx = state.files.findIndex((f) => f.id === item.id || (item.projectId && f.projectId === item.projectId));
  if (byIdIdx >= 0) {
    const nextFiles = [...state.files];
    nextFiles[byIdIdx] = {
      ...nextFiles[byIdIdx],
      folderId: targetFolderId,
      updatedAt: new Date().toISOString(),
    };
    return { ...state, files: nextFiles };
  }
  if (item.projectId && item.name) {
    return upsertVirtualFile(state, {
      name: item.name,
      folderId: targetFolderId,
      format: item.format ?? 'vmp',
      projectId: item.projectId,
    });
  }
  return state;
}

export function filterFilesByExtensions(
  files: VirtualFileEntry[],
  allowedExtensions: readonly string[] | null,
  query = ''
): VirtualFileEntry[] {
  const q = query.trim().toLowerCase();
  const extSet =
    allowedExtensions && allowedExtensions.length > 0
      ? new Set(allowedExtensions.map((e) => e.replace(/^\./, '').toLowerCase()))
      : null;
  return files.filter((f) => {
    if (extSet && !extSet.has(f.format.replace(/^\./, '').toLowerCase())) return false;
    if (q && !f.name.toLowerCase().includes(q)) return false;
    return true;
  });
}

export function detectDisplayEnvironment(): {
  viewportWidth: number;
  viewportHeight: number;
  screenWidth: number;
  screenHeight: number;
  availWidth: number;
  availHeight: number;
  devicePixelRatio: number;
  isExtendedScreen: boolean;
  screenLeft: number;
  screenTop: number;
} {
  if (typeof window === 'undefined') {
    return {
      viewportWidth: 1440,
      viewportHeight: 900,
      screenWidth: 1440,
      screenHeight: 900,
      availWidth: 1440,
      availHeight: 860,
      devicePixelRatio: 1,
      isExtendedScreen: false,
      screenLeft: 0,
      screenTop: 0,
    };
  }
  const scr = window.screen as Screen & { isExtended?: boolean };
  return {
    viewportWidth: window.innerWidth,
    viewportHeight: window.innerHeight,
    screenWidth: scr?.width ?? window.innerWidth,
    screenHeight: scr?.height ?? window.innerHeight,
    availWidth: scr?.availWidth ?? window.innerWidth,
    availHeight: scr?.availHeight ?? window.innerHeight,
    devicePixelRatio: window.devicePixelRatio || 1,
    isExtendedScreen: Boolean(scr?.isExtended),
    screenLeft: typeof window.screenX === 'number' ? window.screenX : 0,
    screenTop: typeof window.screenY === 'number' ? window.screenY : 0,
  };
}
