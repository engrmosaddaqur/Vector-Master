/**
 * IndexedDB store for persisting recently opened local PC directory handles
 * (`FileSystemDirectoryHandle`) across sessions so OpenFileDialog and
 * SaveFileDialog can render a desktop-style Recent Folders list.
 *
 * Gracefully degrades to no-op results when `indexedDB` is unavailable
 * (e.g. Node unit tests or restricted browsing contexts).
 */

export interface RecentLocalFolderRecord {
  /** Stable key derived from folder name + optional parent path hint. */
  id: string;
  /** Display folder name. */
  name: string;
  /** Unix timestamp (ms) when last opened. */
  lastOpenedAt: number;
  /** Persisted File System Access API directory handle. */
  handle: FileSystemDirectoryHandle;
}

const DB_NAME = 'vector-master-recent-folders';
const DB_VERSION = 1;
const STORE_NAME = 'folders';
const MAX_RECENT_FOLDERS = 12;

function hasIndexedDb(): boolean {
  return typeof indexedDB !== 'undefined' && indexedDB !== null;
}

function openDb(): Promise<IDBDatabase | null> {
  if (!hasIndexedDb()) return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
          store.createIndex('lastOpenedAt', 'lastOpenedAt', { unique: false });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function makeFolderId(name: string): string {
  return name.trim().toLowerCase() || 'folder';
}

/**
 * List persisted recent local PC folders ordered most-recent first.
 * Returns `[]` safely when IndexedDB is unavailable or empty.
 */
export async function listRecentLocalFolders(limit = MAX_RECENT_FOLDERS): Promise<RecentLocalFolderRecord[]> {
  const db = await openDb();
  if (!db) return [];
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        const rows = Array.isArray(req.result) ? (req.result as RecentLocalFolderRecord[]) : [];
        rows.sort((a, b) => (b.lastOpenedAt || 0) - (a.lastOpenedAt || 0));
        resolve(rows.slice(0, Math.max(1, limit)));
      };
      req.onerror = () => resolve([]);
      tx.oncomplete = () => db.close();
    } catch {
      db.close();
      resolve([]);
    }
  });
}

/**
 * Save or bump a `FileSystemDirectoryHandle` in the Recent Folders store.
 * Deduplicates by `isSameEntry` when supported so the same folder isn't listed twice.
 */
export async function saveRecentLocalFolder(
  handle: FileSystemDirectoryHandle,
  options?: { id?: string; maxItems?: number },
): Promise<RecentLocalFolderRecord | null> {
  if (!handle || !handle.name) return null;
  const db = await openDb();
  if (!db) return null;
  const maxItems = Math.max(1, options?.maxItems ?? MAX_RECENT_FOLDERS);
  const existing = await new Promise<RecentLocalFolderRecord[]>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => resolve(Array.isArray(req.result) ? (req.result as RecentLocalFolderRecord[]) : []);
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });

  let matchedId: string | null = options?.id ?? null;
  if (!matchedId) {
    for (const item of existing) {
      if (item.handle && typeof item.handle.isSameEntry === 'function') {
        try {
          if (await item.handle.isSameEntry(handle)) {
            matchedId = item.id;
            break;
          }
        } catch {
          // Ignore stale/invalid handle comparison
        }
      } else if (item.name === handle.name) {
        matchedId = item.id;
        break;
      }
    }
  }

  const id = matchedId ?? `${makeFolderId(handle.name)}-${Date.now().toString(36)}`;
  const record: RecentLocalFolderRecord = {
    id,
    name: handle.name,
    lastOpenedAt: Date.now(),
    handle,
  };

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.put(record);

      // Trim older records beyond maxItems
      const remaining = existing
        .filter((item) => item.id !== id)
        .sort((a, b) => (b.lastOpenedAt || 0) - (a.lastOpenedAt || 0));
      for (const stale of remaining.slice(Math.max(0, maxItems - 1))) {
        store.delete(stale.id);
      }

      tx.oncomplete = () => {
        db.close();
        resolve(record);
      };
      tx.onerror = () => {
        db.close();
        resolve(null);
      };
    } catch {
      db.close();
      resolve(null);
    }
  });
}

/**
 * Remove a saved folder handle by its record id.
 */
export async function removeRecentLocalFolder(id: string): Promise<boolean> {
  if (!id) return false;
  const db = await openDb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => {
        db.close();
        resolve(true);
      };
      tx.onerror = () => {
        db.close();
        resolve(false);
      };
    } catch {
      db.close();
      resolve(false);
    }
  });
}

/**
 * Remove all persisted recent local folder handles.
 */
export async function clearAllRecentLocalFolders(): Promise<boolean> {
  const db = await openDb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).clear();
      tx.oncomplete = () => {
        db.close();
        resolve(true);
      };
      tx.onerror = () => {
        db.close();
        resolve(false);
      };
    } catch {
      db.close();
      resolve(false);
    }
  });
}

/**
 * Query the current permission state of a persisted directory handle without
 * triggering a browser permission prompt.
 */
export async function queryFolderPermissionState(
  handle: FileSystemDirectoryHandle,
  mode: 'read' | 'readwrite' = 'read',
): Promise<'granted' | 'prompt' | 'denied' | 'unknown'> {
  if (!handle) return 'unknown';
  const permHandle = handle as FileSystemDirectoryHandle & {
    queryPermission?: (descriptor: { mode: 'read' | 'readwrite' }) => Promise<PermissionState>;
  };
  try {
    if (typeof permHandle.queryPermission === 'function') {
      const state = await permHandle.queryPermission({ mode });
      if (state === 'granted' || state === 'prompt' || state === 'denied') return state;
    }
    return 'unknown';
  } catch {
    return 'unknown';
  }
}

/**
 * Verify (and optionally prompt for) permission on a persisted directory handle.
 * Returns `true` when granted, `false` otherwise.
 */
export async function ensureFolderReadWritePermission(
  handle: FileSystemDirectoryHandle,
  mode: 'read' | 'readwrite' = 'readwrite',
): Promise<boolean> {
  if (!handle) return false;
  const permHandle = handle as FileSystemDirectoryHandle & {
    queryPermission?: (descriptor: { mode: 'read' | 'readwrite' }) => Promise<PermissionState>;
    requestPermission?: (descriptor: { mode: 'read' | 'readwrite' }) => Promise<PermissionState>;
  };
  try {
    if (typeof permHandle.queryPermission === 'function') {
      const current = await permHandle.queryPermission({ mode });
      if (current === 'granted') return true;
    }
    if (typeof permHandle.requestPermission === 'function') {
      const requested = await permHandle.requestPermission({ mode });
      return requested === 'granted';
    }
    // Browsers without query/requestPermission may still expose the handle directly
    return true;
  } catch {
    return false;
  }
}
