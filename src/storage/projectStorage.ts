import { CustomFontAsset, DocumentCheckpoint, EditorPreferences, ProjectSummary, VectorDocument } from '../engine/types';
import {
  loadTemplateMetaSnapshot,
  restoreTemplateMetaSnapshot,
  TemplateMetaSnapshot,
} from '../engine/templateMetaStore';
import { renderDocumentThumbnailSvg } from '../export/svgThumbnails';

const DB_NAME = 'vector_master_db';
const DB_VERSION = 2;
const STORE_PROJECTS = 'projects';
const STORE_CHECKPOINTS = 'checkpoints';
const STORE_AUTOSAVE = 'autosave';
const AUTOSAVE_KEY = 'vm_autosave_recovery_v1';
const PREFS_KEY = 'vm_preferences_v1';
const CUSTOM_FONTS_KEY = 'vm_custom_fonts_v1';
const LS_PROJ_PREFIX = 'vm_proj_';
const LS_CP_PREFIX = 'vm_cp_';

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
      if (!db.objectStoreNames.contains(STORE_CHECKPOINTS)) {
        db.createObjectStore(STORE_CHECKPOINTS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_AUTOSAVE)) {
        db.createObjectStore(STORE_AUTOSAVE, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => db.close();
      resolve(db);
    };
    req.onerror = () => reject(req.error ?? new Error('IndexedDB open failed'));
  });
}

function readLocalStorageProjects(): VectorDocument[] {
  const docs: VectorDocument[] = [];
  if (typeof localStorage === 'undefined') return docs;
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (!key || !key.startsWith(LS_PROJ_PREFIX)) continue;
    try {
      const raw = localStorage.getItem(key);
      if (!raw) continue;
      const parsed = JSON.parse(raw) as VectorDocument;
      if (parsed && parsed.id && Array.isArray(parsed.artboards) && parsed.objects) {
        docs.push(parsed);
      }
    } catch {
      // Skip malformed stored entry
    }
  }
  return docs;
}

function toProjectSummary(d: VectorDocument): ProjectSummary {
  return {
    id: d.id,
    name: d.name,
    updatedAt: d.updatedAt || '',
    width: d.artboards?.[0]?.width ?? 1080,
    height: d.artboards?.[0]?.height ?? 1080,
    objectCount: d.objects ? Object.keys(d.objects).length : 0,
    previewSvg: renderDocumentThumbnailSvg(d),
  };
}

export async function saveProjectToStore(doc: VectorDocument): Promise<void> {
  const updated: VectorDocument = { ...doc, updatedAt: new Date().toISOString() };
  try {
    const db = await openDb();
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_PROJECTS, 'readwrite');
        tx.objectStore(STORE_PROJECTS).put(updated);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error ?? new Error('IndexedDB write failed'));
      });
    } finally {
      db.close();
    }
  } catch {
    localStorage.setItem(`${LS_PROJ_PREFIX}${updated.id}`, JSON.stringify(updated));
  }
}

export async function loadProjectFromStore(id: string): Promise<VectorDocument | null> {
  try {
    const db = await openDb();
    try {
      const fromIdb = await new Promise<VectorDocument | null>((resolve, reject) => {
        const tx = db.transaction(STORE_PROJECTS, 'readonly');
        const req = tx.objectStore(STORE_PROJECTS).get(id);
        req.onsuccess = () => resolve((req.result as VectorDocument) ?? null);
        req.onerror = () => reject(req.error ?? new Error('IndexedDB read failed'));
      });
      if (fromIdb) return fromIdb;
    } finally {
      db.close();
    }
  } catch {
    // Fall back to localStorage below
  }

  try {
    const raw = localStorage.getItem(`${LS_PROJ_PREFIX}${id}`);
    return raw ? (JSON.parse(raw) as VectorDocument) : null;
  } catch {
    return null;
  }
}

export async function listProjectsFromStore(): Promise<ProjectSummary[]> {
  const map = new Map<string, VectorDocument>();
  for (const lsDoc of readLocalStorageProjects()) {
    map.set(lsDoc.id, lsDoc);
  }

  try {
    const db = await openDb();
    try {
      const docs = await new Promise<VectorDocument[]>((resolve, reject) => {
        const tx = db.transaction(STORE_PROJECTS, 'readonly');
        const req = tx.objectStore(STORE_PROJECTS).getAll();
        req.onsuccess = () => resolve((req.result as VectorDocument[]) ?? []);
        req.onerror = () => reject(req.error ?? new Error('IndexedDB list failed'));
      });
      for (const d of docs) {
        if (d && d.id) map.set(d.id, d);
      }
    } finally {
      db.close();
    }
  } catch {
    // Return any projects stored in localStorage fallback
  }

  return Array.from(map.values())
    .map(toProjectSummary)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function deleteProjectFromStore(id: string): Promise<void> {
  try {
    localStorage.removeItem(`${LS_PROJ_PREFIX}${id}`);
  } catch {
    // Ignore
  }
  try {
    const db = await openDb();
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_PROJECTS, 'readwrite');
        tx.objectStore(STORE_PROJECTS).delete(id);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error ?? new Error('IndexedDB delete failed'));
      });
    } finally {
      db.close();
    }
  } catch {
    // Already removed from localStorage
  }
}

let pendingAutosaveTimer: number | null = null;

export function saveAutosaveRecovery(doc: VectorDocument): void {
  // Always persist asynchronously to IndexedDB for large docs, plus small-doc localStorage sync fallback
  if (typeof indexedDB !== 'undefined') {
    void openDb()
      .then((db) => {
        const tx = db.transaction(STORE_AUTOSAVE, 'readwrite');
        tx.objectStore(STORE_AUTOSAVE).put({ id: 'latest', doc });
        tx.oncomplete = () => db.close();
        tx.onerror = () => db.close();
      })
      .catch(() => {});
  }
  try {
    if (typeof localStorage !== 'undefined') {
      const json = JSON.stringify(doc);
      // Avoid blocking main thread or blowing 5MB quota on multi-MB embedded images
      if (json.length < 1_800_000) {
        localStorage.setItem(AUTOSAVE_KEY, json);
      }
    }
  } catch {
    // Ignore quota errors cleanly
  }
}

export function scheduleAutosaveRecovery(doc: VectorDocument, delayMs = 900): void {
  if (typeof window === 'undefined') return;
  if (pendingAutosaveTimer !== null) {
    window.clearTimeout(pendingAutosaveTimer);
  }
  pendingAutosaveTimer = window.setTimeout(() => {
    pendingAutosaveTimer = null;
    saveAutosaveRecovery(doc);
  }, delayMs);
}

export async function saveDocumentCheckpoint(doc: VectorDocument, name: string): Promise<DocumentCheckpoint> {
  const cp: DocumentCheckpoint = {
    id: `cp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    docId: doc.id,
    name: name.trim() || `Checkpoint ${new Date().toLocaleTimeString()}`,
    createdAt: new Date().toISOString(),
    objectCount: Object.keys(doc.objects).length,
    artboardCount: doc.artboards.length,
    snapshot: structuredClone(doc),
  };
  try {
    const db = await openDb();
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_CHECKPOINTS, 'readwrite');
        tx.objectStore(STORE_CHECKPOINTS).put(cp);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error ?? new Error('Checkpoint save failed'));
      });
      return cp;
    } finally {
      db.close();
    }
  } catch {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(`${LS_CP_PREFIX}${cp.id}`, JSON.stringify(cp));
      }
    } catch {
      // Ignore quota
    }
    return cp;
  }
}

export async function listDocumentCheckpoints(docId?: string): Promise<DocumentCheckpoint[]> {
  const results: DocumentCheckpoint[] = [];
  if (typeof localStorage !== 'undefined') {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k || !k.startsWith(LS_CP_PREFIX)) continue;
      try {
        const parsed = JSON.parse(localStorage.getItem(k) || '') as DocumentCheckpoint;
        if (parsed?.id && (!docId || parsed.docId === docId)) results.push(parsed);
      } catch {
        // Ignore malformed
      }
    }
  }
  try {
    const db = await openDb();
    try {
      const rows = await new Promise<DocumentCheckpoint[]>((resolve, reject) => {
        const tx = db.transaction(STORE_CHECKPOINTS, 'readonly');
        const req = tx.objectStore(STORE_CHECKPOINTS).getAll();
        req.onsuccess = () => resolve((req.result as DocumentCheckpoint[]) ?? []);
        req.onerror = () => reject(req.error ?? new Error('Checkpoint list failed'));
      });
      const seen = new Set(results.map((r) => r.id));
      for (const r of rows) {
        if (r?.id && !seen.has(r.id) && (!docId || r.docId === docId)) {
          results.push(r);
        }
      }
    } finally {
      db.close();
    }
  } catch {
    // Fallback to localStorage rows
  }
  return results.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function deleteDocumentCheckpoint(checkpointId: string): Promise<void> {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(`${LS_CP_PREFIX}${checkpointId}`);
    }
  } catch {
    // Ignore
  }
  try {
    const db = await openDb();
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_CHECKPOINTS, 'readwrite');
        tx.objectStore(STORE_CHECKPOINTS).delete(checkpointId);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error ?? new Error('Checkpoint delete failed'));
      });
    } finally {
      db.close();
    }
  } catch {
    // Ignore
  }
}

export function loadAutosaveRecovery(): VectorDocument | null {
  try {
    const raw = localStorage.getItem(AUTOSAVE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as VectorDocument;
    if (
      parsed &&
      Array.isArray(parsed.artboards) &&
      parsed.artboards.length > 0 &&
      Array.isArray(parsed.layers) &&
      parsed.layers.length > 0 &&
      parsed.objects &&
      typeof parsed.objects === 'object'
    ) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export function clearAutosaveRecovery(): void {
  try {
    localStorage.removeItem(AUTOSAVE_KEY);
  } catch {
    // Ignore
  }
}

export const DEFAULT_PREFERENCES: EditorPreferences = {
  theme: 'dark',
  workspaceMode: 'standard',
  autoSaveIntervalSec: 15,
  defaultUnits: 'px',
  nudgeStep: 1,
  onboardingDismissed: false,
  customWorkspaces: [],
  customShortcuts: {},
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

export function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

export function base64ToArrayBuffer(b64: string): ArrayBuffer {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

export function listCustomFonts(): CustomFontAsset[] {
  try {
    if (typeof localStorage === 'undefined') return [];
    const raw = localStorage.getItem(CUSTOM_FONTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as CustomFontAsset[]) : [];
  } catch {
    return [];
  }
}

export function saveCustomFont(asset: CustomFontAsset): CustomFontAsset[] {
  const existing = listCustomFonts().filter(
    (f) => !(f.family.toLowerCase() === asset.family.toLowerCase() && f.weight === asset.weight)
  );
  const next = [...existing, asset];
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(CUSTOM_FONTS_KEY, JSON.stringify(next));
    }
  } catch {
    // Ignore quota limits
  }
  return next;
}

export function deleteCustomFont(id: string): CustomFontAsset[] {
  const next = listCustomFonts().filter((f) => f.id !== id);
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(CUSTOM_FONTS_KEY, JSON.stringify(next));
    }
  } catch {
    // Ignore
  }
  return next;
}

export async function loadAutosaveRecoveryAsync(): Promise<VectorDocument | null> {
  try {
    const db = await openDb();
    try {
      const row = await new Promise<{ id: string; doc?: VectorDocument } | undefined>((resolve, reject) => {
        const tx = db.transaction(STORE_AUTOSAVE, 'readonly');
        const req = tx.objectStore(STORE_AUTOSAVE).get('latest');
        req.onsuccess = () => resolve(req.result as { id: string; doc?: VectorDocument } | undefined);
        req.onerror = () => reject(req.error ?? new Error('Autosave read failed'));
      });
      const candidate = row?.doc;
      if (
        candidate &&
        Array.isArray(candidate.artboards) &&
        candidate.artboards.length > 0 &&
        Array.isArray(candidate.layers) &&
        candidate.layers.length > 0 &&
        candidate.objects
      ) {
        return candidate;
      }
    } finally {
      db.close();
    }
  } catch {
    // Fall back to synchronous localStorage snapshot below
  }
  return loadAutosaveRecovery();
}

export interface StudioBackupPayload {
  format: 'vector-master-backup';
  version: 1;
  exportedAt: string;
  projects: VectorDocument[];
  preferences?: EditorPreferences;
  brandKit?: Record<string, unknown>;
  customFonts?: CustomFontAsset[];
  templateMeta?: TemplateMetaSnapshot;
}

export async function exportStudioBackupJson(): Promise<{ json: string; projectCount: number }> {
  const summaries = await listProjectsFromStore();
  const projects: VectorDocument[] = [];
  for (const s of summaries) {
    const loaded = await loadProjectFromStore(s.id);
    if (loaded) projects.push(loaded);
  }
  let brandKit: Record<string, unknown> | undefined;
  try {
    if (typeof localStorage !== 'undefined') {
      const rawKit = localStorage.getItem('vm_brand_kit_v1');
      if (rawKit) brandKit = JSON.parse(rawKit) as Record<string, unknown>;
    }
  } catch {
    // Ignore malformed brand kit
  }

  const payload: StudioBackupPayload = {
    format: 'vector-master-backup',
    version: 1,
    exportedAt: new Date().toISOString(),
    projects,
    preferences: loadPreferences(),
    brandKit,
    customFonts: listCustomFonts(),
    templateMeta: loadTemplateMetaSnapshot(),
  };
  return { json: JSON.stringify(payload, null, 2), projectCount: projects.length };
}

export async function importStudioBackupJson(
  jsonText: string
): Promise<{
  projectsRestored: number;
  brandKitRestored: boolean;
  fontsRestored: number;
  templateMetaRestored: boolean;
}> {
  const parsed = JSON.parse(jsonText) as Partial<StudioBackupPayload>;
  if (!parsed || parsed.format !== 'vector-master-backup' || !Array.isArray(parsed.projects)) {
    throw new Error('Invalid backup file. Expected a VECTOR MASTER JSON backup.');
  }

  let projectsRestored = 0;
  for (const doc of parsed.projects) {
    if (doc && doc.id && Array.isArray(doc.artboards) && Array.isArray(doc.layers) && doc.objects) {
      await saveProjectToStore(doc);
      projectsRestored += 1;
    }
  }

  if (parsed.preferences && typeof parsed.preferences === 'object') {
    savePreferences({ ...DEFAULT_PREFERENCES, ...parsed.preferences });
  }

  let brandKitRestored = false;
  if (parsed.brandKit && typeof parsed.brandKit === 'object' && typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem('vm_brand_kit_v1', JSON.stringify(parsed.brandKit));
      brandKitRestored = true;
    } catch {
      // Ignore quota
    }
  }

  let fontsRestored = 0;
  if (Array.isArray(parsed.customFonts)) {
    for (const f of parsed.customFonts) {
      if (f && f.id && f.family && f.dataBase64) {
        saveCustomFont(f);
        fontsRestored += 1;
      }
    }
  }

  let templateMetaRestored = false;
  if (parsed.templateMeta && typeof parsed.templateMeta === 'object') {
    restoreTemplateMetaSnapshot(parsed.templateMeta);
    templateMetaRestored = true;
  }

  return { projectsRestored, brandKitRestored, fontsRestored, templateMetaRestored };
}

