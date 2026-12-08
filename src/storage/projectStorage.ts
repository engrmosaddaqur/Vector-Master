import { EditorPreferences, ProjectSummary, VectorDocument } from '../engine/types';

const DB_NAME = 'vector_master_db';
const DB_VERSION = 1;
const STORE_PROJECTS = 'projects';
const AUTOSAVE_KEY = 'vm_autosave_recovery_v1';
const PREFS_KEY = 'vm_preferences_v1';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_PROJECTS)) {
        db.createObjectStore(STORE_PROJECTS, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveProjectToStore(doc: VectorDocument): Promise<void> {
  const updated: VectorDocument = { ...doc, updatedAt: new Date().toISOString() };
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_PROJECTS, 'readwrite');
      tx.objectStore(STORE_PROJECTS).put(updated);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    localStorage.setItem(`vm_proj_${updated.id}`, JSON.stringify(updated));
  }
}

export async function loadProjectFromStore(id: string): Promise<VectorDocument | null> {
  try {
    const db = await openDb();
    return await new Promise<VectorDocument | null>((resolve, reject) => {
      const tx = db.transaction(STORE_PROJECTS, 'readonly');
      const req = tx.objectStore(STORE_PROJECTS).get(id);
      req.onsuccess = () => resolve((req.result as VectorDocument) ?? null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    const raw = localStorage.getItem(`vm_proj_${id}`);
    return raw ? (JSON.parse(raw) as VectorDocument) : null;
  }
}

export async function listProjectsFromStore(): Promise<ProjectSummary[]> {
  try {
    const db = await openDb();
    const docs = await new Promise<VectorDocument[]>((resolve, reject) => {
      const tx = db.transaction(STORE_PROJECTS, 'readonly');
      const req = tx.objectStore(STORE_PROJECTS).getAll();
      req.onsuccess = () => resolve((req.result as VectorDocument[]) ?? []);
      req.onerror = () => reject(req.error);
    });
    return docs
      .map((d) => ({
        id: d.id,
        name: d.name,
        updatedAt: d.updatedAt,
        width: d.artboards[0]?.width ?? 1080,
        height: d.artboards[0]?.height ?? 1080,
        objectCount: Object.keys(d.objects).length,
      }))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  } catch {
    return [];
  }
}

export async function deleteProjectFromStore(id: string): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_PROJECTS, 'readwrite');
      tx.objectStore(STORE_PROJECTS).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    localStorage.removeItem(`vm_proj_${id}`);
  }
}

export function saveAutosaveRecovery(doc: VectorDocument): void {
  try {
    localStorage.setItem(AUTOSAVE_KEY, JSON.stringify(doc));
  } catch {
    // Ignore quota errors cleanly
  }
}

export function loadAutosaveRecovery(): VectorDocument | null {
  try {
    const raw = localStorage.getItem(AUTOSAVE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as VectorDocument;
    if (parsed && Array.isArray(parsed.artboards) && Array.isArray(parsed.layers)) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export function clearAutosaveRecovery(): void {
  localStorage.removeItem(AUTOSAVE_KEY);
}

export const DEFAULT_PREFERENCES: EditorPreferences = {
  theme: 'dark',
  workspaceMode: 'standard',
  autoSaveIntervalSec: 15,
  defaultUnits: 'px',
  nudgeStep: 1,
  onboardingDismissed: false,
};

export function loadPreferences(): EditorPreferences {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return DEFAULT_PREFERENCES;
    return { ...DEFAULT_PREFERENCES, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

export function savePreferences(prefs: EditorPreferences): void {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage errors
  }
}
