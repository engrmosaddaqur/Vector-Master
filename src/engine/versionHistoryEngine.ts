import { VectorDocument } from './types';

export interface VersionSnapshot {
  id: string;
  docId: string;
  label: string;
  createdAt: string;
  objectCount: number;
  layerCount: number;
  artboardCount: number;
  byteSize: number;
  doc: VectorDocument;
}

export interface SnapshotDiffSummary {
  addedObjects: number;
  removedObjects: number;
  modifiedObjects: number;
  layerDelta: number;
}

const DB_NAME = 'vector_master_versions_v1';
const STORE_NAME = 'snapshots';
const MAX_SNAPSHOTS_PER_DOC = 25;

// In-memory fallback for Node/test environments or restricted webviews
const memoryStore = new Map<string, VersionSnapshot[]>();

function hasIndexedDb(): boolean {
  return typeof indexedDB !== 'undefined' && indexedDB !== null;
}

function openVersionDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        store.createIndex('docId', 'docId', { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Could not open snapshot database'));
  });
}

/**
 * Computes a concise diff summary comparing a candidate document against a saved snapshot.
 */
export function computeSnapshotDiff(snapshotDoc: VectorDocument, currentDoc: VectorDocument): SnapshotDiffSummary {
  const snapIds = new Set(Object.keys(snapshotDoc.objects || {}));
  const curIds = new Set(Object.keys(currentDoc.objects || {}));
  let addedObjects = 0;
  let removedObjects = 0;
  let modifiedObjects = 0;

  for (const id of curIds) {
    if (!snapIds.has(id)) {
      addedObjects += 1;
    } else if (JSON.stringify(snapshotDoc.objects[id]) !== JSON.stringify(currentDoc.objects[id])) {
      modifiedObjects += 1;
    }
  }
  for (const id of snapIds) {
    if (!curIds.has(id)) removedObjects += 1;
  }

  return {
    addedObjects,
    removedObjects,
    modifiedObjects,
    layerDelta: (currentDoc.layers?.length || 0) - (snapshotDoc.layers?.length || 0),
  };
}

/**
 * Lists all saved local version snapshots for a document (newest first).
 */
export async function listVersionSnapshots(docId: string): Promise<VersionSnapshot[]> {
  if (!hasIndexedDb()) {
    return [...(memoryStore.get(docId) ?? [])].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }
  try {
    const db = await openVersionDb();
    return await new Promise<VersionSnapshot[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const idx = tx.objectStore(STORE_NAME).index('docId');
      const req = idx.getAll(IDBKeyRange.only(docId));
      req.onsuccess = () => {
        const list = (req.result as VersionSnapshot[]) || [];
        resolve(list.sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
      };
      req.onerror = () => reject(req.error ?? new Error('Failed to load snapshots'));
    });
  } catch {
    return [...(memoryStore.get(docId) ?? [])].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }
}

/**
 * Saves a local-first version history snapshot of the given document, capping
 * retention at MAX_SNAPSHOTS_PER_DOC entries per document.
 */
export async function saveVersionSnapshot(doc: VectorDocument, label?: string): Promise<VersionSnapshot> {
  const cloned: VectorDocument = JSON.parse(JSON.stringify(doc));
  const raw = JSON.stringify(cloned);
  const now = new Date().toISOString();
  const snapshot: VersionSnapshot = {
    id: `snap_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    docId: doc.id,
    label: (label?.trim() || `Snapshot ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`).slice(0, 80),
    createdAt: now,
    objectCount: Object.keys(cloned.objects || {}).length,
    layerCount: cloned.layers?.length || 0,
    artboardCount: cloned.artboards?.length || 1,
    byteSize: raw.length,
    doc: cloned,
  };

  if (!hasIndexedDb()) {
    const existing = memoryStore.get(doc.id) ?? [];
    const next = [snapshot, ...existing].slice(0, MAX_SNAPSHOTS_PER_DOC);
    memoryStore.set(doc.id, next);
    return snapshot;
  }

  try {
    const db = await openVersionDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(snapshot);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Failed to save snapshot'));
    });
    const all = await listVersionSnapshots(doc.id);
    if (all.length > MAX_SNAPSHOTS_PER_DOC) {
      const toDelete = all.slice(MAX_SNAPSHOTS_PER_DOC);
      await Promise.all(toDelete.map((item) => deleteVersionSnapshot(doc.id, item.id)));
    }
  } catch {
    const existing = memoryStore.get(doc.id) ?? [];
    memoryStore.set(doc.id, [snapshot, ...existing].slice(0, MAX_SNAPSHOTS_PER_DOC));
  }
  return snapshot;
}

/**
 * Deletes a single version snapshot by ID.
 */
export async function deleteVersionSnapshot(docId: string, snapshotId: string): Promise<void> {
  if (!hasIndexedDb()) {
    memoryStore.set(
      docId,
      (memoryStore.get(docId) ?? []).filter((s) => s.id !== snapshotId)
    );
    return;
  }
  try {
    const db = await openVersionDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(snapshotId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Failed to delete snapshot'));
    });
  } catch {
    memoryStore.set(
      docId,
      (memoryStore.get(docId) ?? []).filter((s) => s.id !== snapshotId)
    );
  }
}

export function clearMemoryVersionSnapshots(): void {
  memoryStore.clear();
}
