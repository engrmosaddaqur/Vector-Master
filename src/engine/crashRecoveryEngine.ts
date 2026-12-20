import { computeIntegrityHashHex } from './vmPackage';

export interface RecoverySessionMeta {
  sessionId: string;
  docId: string;
  originalPath?: string;
  title: string;
  appVersion: string;
  schemaVersion: string;
  snapshotHash: string;
  updatedAt: string; // ISO-8601
  updatedAtMs: number;
  byteSize: number;
  warnings?: string[];
}

export interface RecoveryJournalEntry {
  seq: number;
  commandId: string;
  label: string;
  timestampMs: number;
  delta?: Record<string, unknown>;
}

export interface PendingRecoveryCandidate {
  meta: RecoverySessionMeta;
  hasValidSnapshot: boolean;
  journalCount: number;
  warnings: string[];
  actions: Array<'restore' | 'openOriginal' | 'discard'>;
}

export interface RecoveryStorageAdapter {
  read(key: string): string | null;
  write(key: string, value: string): void;
  remove(key: string): void;
  rename(fromKey: string, toKey: string): void;
  listKeys(prefix: string): string[];
}

export class InMemoryRecoveryStorage implements RecoveryStorageAdapter {
  private map = new Map<string, string>();
  public read(key: string): string | null {
    return this.map.get(key) ?? null;
  }
  public write(key: string, value: string): void {
    this.map.set(key, value);
  }
  public remove(key: string): void {
    this.map.delete(key);
  }
  public rename(fromKey: string, toKey: string): void {
    const val = this.map.get(fromKey);
    if (val === undefined) throw new Error(`Missing tmp file for atomic rename: ${fromKey}`);
    this.map.set(toKey, val);
    this.map.delete(fromKey);
  }
  public listKeys(prefix: string): string[] {
    return Array.from(this.map.keys()).filter((k) => k.startsWith(prefix));
  }
}

export class LocalStorageRecoveryStorage implements RecoveryStorageAdapter {
  public read(key: string): string | null {
    try {
      return typeof localStorage === 'undefined' ? null : localStorage.getItem(key);
    } catch {
      return null;
    }
  }
  public write(key: string, value: string): void {
    try {
      if (typeof localStorage !== 'undefined') localStorage.setItem(key, value);
    } catch {
      // ignore quota errors
    }
  }
  public remove(key: string): void {
    try {
      if (typeof localStorage !== 'undefined') localStorage.removeItem(key);
    } catch {
      // ignore
    }
  }
  public rename(fromKey: string, toKey: string): void {
    const val = this.read(fromKey);
    if (val === null) throw new Error(`Missing tmp file for atomic rename: ${fromKey}`);
    this.write(toKey, val);
    this.remove(fromKey);
  }
  public listKeys(prefix: string): string[] {
    try {
      if (typeof localStorage === 'undefined') return [];
      const out: string[] = [];
      for (let i = 0; i < localStorage.length; i += 1) {
        const k = localStorage.key(i);
        if (k && k.startsWith(prefix)) out.push(k);
      }
      return out;
    } catch {
      return [];
    }
  }
}

export interface CrashRecoveryOptions {
  recoveryRoot?: string;
  debounceMs?: number;
  intervalSec?: number;
  maxAgeDays?: number;
  maxTotalBytes?: number;
}

const DEFAULT_ROOT = 'sessions/';
const DEFAULT_DEBOUNCE_MS = 2000;
const DEFAULT_INTERVAL_SEC = 60;
const DEFAULT_MAX_AGE_DAYS = 7;
const DEFAULT_MAX_TOTAL_BYTES = 50_000_000;

/**
 * Journal + Snapshot Crash Recovery Auto-Save Engine.
 * Keeps disk writes off pointerMove frames via committed-command debouncing
 * and writes snapshots atomically via `.tmp` + integrity hash verify + rename.
 */
export class CrashRecoveryEngine {
  private storage: RecoveryStorageAdapter;
  private root: string;
  private debounceMs: number;
  private intervalMs: number;
  private maxAgeMs: number;
  private maxTotalBytes: number;

  private pendingCommands = new Map<string, RecoveryJournalEntry[]>();
  private lastCommandAtMs = new Map<string, number>();
  private lastSnapshotAtMs = new Map<string, number>();
  private seqCounter = new Map<string, number>();

  constructor(storage: RecoveryStorageAdapter, options?: CrashRecoveryOptions) {
    this.storage = storage;
    this.root = options?.recoveryRoot ?? DEFAULT_ROOT;
    this.debounceMs = options?.debounceMs ?? DEFAULT_DEBOUNCE_MS;
    this.intervalMs = (options?.intervalSec ?? DEFAULT_INTERVAL_SEC) * 1000;
    this.maxAgeMs = (options?.maxAgeDays ?? DEFAULT_MAX_AGE_DAYS) * 86_400_000;
    this.maxTotalBytes = options?.maxTotalBytes ?? DEFAULT_MAX_TOTAL_BYTES;
  }

  private sessionPrefix(sessionId: string): string {
    return `${this.root}${sessionId}/`;
  }

  private metaPath(sessionId: string): string {
    return `${this.sessionPrefix(sessionId)}meta.json`;
  }

  private snapshotPath(sessionId: string): string {
    return `${this.sessionPrefix(sessionId)}base-snapshot.vm`;
  }

  private snapshotTmpPath(sessionId: string): string {
    return `${this.sessionPrefix(sessionId)}base-snapshot.vm.tmp`;
  }

  private journalPath(sessionId: string): string {
    return `${this.sessionPrefix(sessionId)}journal.ndjson`;
  }

  private lockPath(sessionId: string): string {
    return `${this.sessionPrefix(sessionId)}state.lock`;
  }

  private backupPath(docId: string): string {
    return `${this.root}backups/${docId}.bak`;
  }

  /**
   * 1. Session Start: writes meta.json, atomic base-snapshot.vm, and state.lock.
   */
  public startSession(
    params: {
      sessionId: string;
      docId: string;
      title: string;
      originalPath?: string;
      appVersion: string;
      schemaVersion: string;
      nowMs?: number;
    },
    initialSnapshotJson: string
  ): RecoverySessionMeta {
    const nowMs = params.nowMs ?? Date.now();
    const hash = this.writeAtomicSnapshotFile(params.sessionId, initialSnapshotJson);
    const meta: RecoverySessionMeta = {
      sessionId: params.sessionId,
      docId: params.docId,
      originalPath: params.originalPath,
      title: params.title,
      appVersion: params.appVersion,
      schemaVersion: params.schemaVersion,
      snapshotHash: hash,
      updatedAt: new Date(nowMs).toISOString(),
      updatedAtMs: nowMs,
      byteSize: initialSnapshotJson.length,
    };
    this.storage.write(this.metaPath(params.sessionId), JSON.stringify(meta));
    this.storage.write(this.journalPath(params.sessionId), '');
    this.storage.write(this.lockPath(params.sessionId), String(nowMs));
    this.lastSnapshotAtMs.set(params.sessionId, nowMs);
    this.seqCounter.set(params.sessionId, 0);
    return meta;
  }

  /**
   * Atomic snapshot write: write `.tmp` -> verify integrity hash -> rename.
   */
  public writeAtomicSnapshotFile(sessionId: string, snapshotJson: string): string {
    const expectedHash = computeIntegrityHashHex(snapshotJson);
    const tmp = this.snapshotTmpPath(sessionId);
    const target = this.snapshotPath(sessionId);
    this.storage.write(tmp, snapshotJson);
    const verifyPayload = this.storage.read(tmp);
    if (verifyPayload === null || computeIntegrityHashHex(verifyPayload) !== expectedHash) {
      this.storage.remove(tmp);
      throw new Error(`Atomic snapshot integrity check failed for session "${sessionId}".`);
    }
    this.storage.rename(tmp, target);
    return expectedHash;
  }

  /**
   * 2. Debounced Auto-Save: queues committed commands (never raw pointerMove frames).
   */
  public recordCommittedCommand(
    sessionId: string,
    commandId: string,
    label: string,
    delta?: Record<string, unknown>,
    nowMs = Date.now()
  ): void {
    const nextSeq = (this.seqCounter.get(sessionId) ?? 0) + 1;
    this.seqCounter.set(sessionId, nextSeq);
    const list = this.pendingCommands.get(sessionId) ?? [];
    list.push({ seq: nextSeq, commandId, label, timestampMs: nowMs, delta });
    this.pendingCommands.set(sessionId, list);
    this.lastCommandAtMs.set(sessionId, nowMs);
  }

  /**
   * Flushes pending journal entries after debounceMs or writes a fresh snapshot after intervalSec.
   */
  public flushIfDue(
    sessionId: string,
    getSnapshotJson: () => string,
    nowMs = Date.now()
  ): { wroteJournal: boolean; wroteSnapshot: boolean } {
    let wroteJournal = false;
    let wroteSnapshot = false;

    const pending = this.pendingCommands.get(sessionId) ?? [];
    const lastCmd = this.lastCommandAtMs.get(sessionId) ?? 0;
    if (pending.length > 0 && nowMs - lastCmd >= this.debounceMs) {
      const existing = this.storage.read(this.journalPath(sessionId)) ?? '';
      const lines = pending.map((e) => JSON.stringify(e)).join('\n') + '\n';
      this.storage.write(this.journalPath(sessionId), existing + lines);
      this.pendingCommands.set(sessionId, []);
      wroteJournal = true;
    }

    const lastSnap = this.lastSnapshotAtMs.get(sessionId) ?? 0;
    if (nowMs - lastSnap >= this.intervalMs) {
      const snapshotJson = getSnapshotJson();
      const hash = this.writeAtomicSnapshotFile(sessionId, snapshotJson);
      const rawMeta = this.storage.read(this.metaPath(sessionId));
      if (rawMeta) {
        const meta = JSON.parse(rawMeta) as RecoverySessionMeta;
        meta.snapshotHash = hash;
        meta.updatedAt = new Date(nowMs).toISOString();
        meta.updatedAtMs = nowMs;
        meta.byteSize = snapshotJson.length;
        this.storage.write(this.metaPath(sessionId), JSON.stringify(meta));
      }
      this.lastSnapshotAtMs.set(sessionId, nowMs);
      wroteSnapshot = true;
    }

    return { wroteJournal, wroteSnapshot };
  }

  /**
   * 4. Startup Recovery Prompt detector.
   * Preserves sessions non-destructively even across appVersion / schemaVersion upgrades.
   */
  public detectPendingRecoveries(currentAppVersion: string): PendingRecoveryCandidate[] {
    const lockKeys = this.storage.listKeys(this.root).filter((k) => k.endsWith('/state.lock'));
    const candidates: PendingRecoveryCandidate[] = [];

    for (const lockKey of lockKeys) {
      const sessionId = lockKey.slice(this.root.length).replace('/state.lock', '');
      const rawMeta = this.storage.read(this.metaPath(sessionId));
      if (!rawMeta) continue;
      let meta: RecoverySessionMeta;
      try {
        meta = JSON.parse(rawMeta) as RecoverySessionMeta;
      } catch {
        continue;
      }

      const warnings: string[] = [...(meta.warnings ?? [])];
      if (meta.appVersion !== currentAppVersion) {
        warnings.push(
          `Recovery session was created by v${meta.appVersion} (current: v${currentAppVersion}); preserved non-destructively.`
        );
      }

      const snap = this.storage.read(this.snapshotPath(sessionId));
      const hasValidSnapshot =
        snap !== null && computeIntegrityHashHex(snap) === meta.snapshotHash;
      if (!hasValidSnapshot) {
        warnings.push('Base snapshot checksum mismatch; check original file or journal.');
      }

      const journalRaw = this.storage.read(this.journalPath(sessionId)) ?? '';
      const journalCount = this.parseValidJournalEntries(journalRaw).length;

      candidates.push({
        meta,
        hasValidSnapshot,
        journalCount,
        warnings,
        actions: ['restore', 'openOriginal', 'discard'],
      });
    }

    return candidates.sort((a, b) => b.meta.updatedAtMs - a.meta.updatedAtMs);
  }

  private parseValidJournalEntries(raw: string): RecoveryJournalEntry[] {
    const out: RecoveryJournalEntry[] = [];
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      try {
        const entry = JSON.parse(trimmed) as RecoveryJournalEntry;
        if (typeof entry.seq === 'number' && typeof entry.commandId === 'string') {
          out.push(entry);
        }
      } catch {
        // Safely ignore truncated/corrupt trailing NDJSON line after hard crash
      }
    }
    return out;
  }

  public restoreSession(sessionId: string): {
    meta: RecoverySessionMeta;
    snapshotJson: string;
    journal: RecoveryJournalEntry[];
  } {
    const rawMeta = this.storage.read(this.metaPath(sessionId));
    if (!rawMeta) throw new Error(`Recovery session "${sessionId}" metadata not found.`);
    const meta = JSON.parse(rawMeta) as RecoverySessionMeta;
    const snap = this.storage.read(this.snapshotPath(sessionId));
    if (snap === null) throw new Error(`Recovery snapshot missing for "${sessionId}".`);
    if (computeIntegrityHashHex(snap) !== meta.snapshotHash) {
      throw new Error(`Recovery snapshot checksum mismatch for "${sessionId}".`);
    }
    const journal = this.parseValidJournalEntries(this.storage.read(this.journalPath(sessionId)) ?? '');
    return { meta, snapshotJson: snap, journal };
  }

  public discardRecovery(sessionId: string): void {
    for (const key of this.storage.listKeys(this.sessionPrefix(sessionId))) {
      this.storage.remove(key);
    }
    this.pendingCommands.delete(sessionId);
    this.lastCommandAtMs.delete(sessionId);
    this.lastSnapshotAtMs.delete(sessionId);
  }

  /**
   * 5. Clean Exit: removes state.lock and optionally preserves a `.bak` backup copy.
   */
  public cleanExit(sessionId: string, keepBackupCopy: boolean): { backupKey?: string } {
    let backupKey: string | undefined;
    if (keepBackupCopy) {
      const rawMeta = this.storage.read(this.metaPath(sessionId));
      const snap = this.storage.read(this.snapshotPath(sessionId));
      if (rawMeta && snap !== null) {
        const meta = JSON.parse(rawMeta) as RecoverySessionMeta;
        backupKey = this.backupPath(meta.docId);
        this.storage.write(backupKey, snap);
      }
    }
    this.storage.remove(this.lockPath(sessionId));
    return { backupKey };
  }

  /**
   * 6. Storage Hygiene: deletes unlocked sessions older than 7 days or exceeding byte cap.
   */
  public runStorageHygiene(nowMs = Date.now()): { removedSessionIds: string[]; remainingBytes: number } {
    const metaKeys = this.storage.listKeys(this.root).filter((k) => k.endsWith('/meta.json'));
    const entries: Array<{ sessionId: string; updatedAtMs: number; byteSize: number; locked: boolean }> = [];

    for (const mk of metaKeys) {
      const sessionId = mk.slice(this.root.length).replace('/meta.json', '');
      const raw = this.storage.read(mk);
      if (!raw) continue;
      try {
        const meta = JSON.parse(raw) as RecoverySessionMeta;
        const locked = this.storage.read(this.lockPath(sessionId)) !== null;
        entries.push({ sessionId, updatedAtMs: meta.updatedAtMs, byteSize: meta.byteSize, locked });
      } catch {
        // skip unparseable metadata
      }
    }

    const removedSessionIds: string[] = [];
    // First pass: remove unlocked sessions older than maxAgeDays
    const kept = entries.filter((e) => {
      if (!e.locked && nowMs - e.updatedAtMs > this.maxAgeMs) {
        this.discardRecovery(e.sessionId);
        removedSessionIds.push(e.sessionId);
        return false;
      }
      return true;
    });

    // Second pass: if still over maxTotalBytes, remove oldest unlocked sessions
    let totalBytes = kept.reduce((s, e) => s + e.byteSize, 0);
    const oldestFirst = [...kept].sort((a, b) => a.updatedAtMs - b.updatedAtMs);
    for (const e of oldestFirst) {
      if (totalBytes <= this.maxTotalBytes) break;
      if (e.locked) continue;
      this.discardRecovery(e.sessionId);
      removedSessionIds.push(e.sessionId);
      totalBytes -= e.byteSize;
    }

    return { removedSessionIds, remainingBytes: Math.max(0, totalBytes) };
  }
}
