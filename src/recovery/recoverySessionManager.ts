import { AtomicSaver } from './atomicSaver';
import type {
  JournalEntry,
  RecoveryConfig,
  RecoveryEvent,
  RecoveryLockFile,
  RecoverySessionMeta,
  RecoverySessionState,
  RecoveryStorageAdapter,
} from './recovery.types';

export interface SessionContext {
  state: RecoverySessionState;
  sessionId: string | null;
  meta: RecoverySessionMeta | null;
  journalSeq: number;
  pendingCommandsSinceSnapshot: number;
  lastError?: string;
}

/**
 * Replay-safe NDJSON parser: parses each line inside try/catch and drops only a
 * corrupted/truncated trailing line left by a hard crash while keeping all valid entries.
 */
export function parseJournalSafe(raw: string | null): {
  entries: JournalEntry[];
  droppedCorruptLines: number;
} {
  if (!raw) return { entries: [], droppedCorruptLines: 0 };
  const entries: JournalEntry[] = [];
  let droppedCorruptLines = 0;

  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    try {
      const parsed = JSON.parse(trimmed) as JournalEntry;
      if (typeof parsed.seq === 'number' && typeof parsed.commandId === 'string') {
        entries.push(parsed);
      } else {
        droppedCorruptLines += 1;
      }
    } catch {
      droppedCorruptLines += 1;
    }
  }
  return { entries, droppedCorruptLines };
}

export class CrashRecoverySessionManager {
  private readonly saver: AtomicSaver;
  private debounceTimer: ReturnType<typeof setTimeout> | null = null;
  private snapshotTimer: ReturnType<typeof setInterval> | null = null;
  /** Buffer committed commands arriving mid-snapshot so journal reset never drops them */
  private midSnapshotLines: string[] = [];

  public ctx: SessionContext = {
    state: 'idle',
    sessionId: null,
    meta: null,
    journalSeq: 0,
    pendingCommandsSinceSnapshot: 0,
  };

  constructor(
    private readonly storage: RecoveryStorageAdapter,
    private readonly config: RecoveryConfig,
    private readonly platform: 'windows' | 'android' | 'web',
    private readonly getSnapshotPayload: () => Promise<{
      snapshotJson: string;
      docId: string;
      title: string;
    }>,
    private readonly onStateChange?: (ctx: SessionContext) => void
  ) {
    this.saver = new AtomicSaver(storage);
  }

  private sessionDir(sessionId: string): string {
    return `${this.config.sessionsRootDir}/${sessionId}`;
  }

  private setState(nextState: RecoverySessionState, patch?: Partial<SessionContext>): void {
    this.ctx = { ...this.ctx, ...patch, state: nextState };
    this.onStateChange?.(this.ctx);
  }

  async detectUnclosedSessions(): Promise<RecoverySessionMeta[]> {
    const ids = await this.storage.listSessions();
    const recoverable: RecoverySessionMeta[] = [];

    for (const id of ids) {
      const dir = this.sessionDir(id);
      const hasLock = await this.storage.exists(`${dir}/state.lock`);
      const metaRaw = await this.storage.readText(`${dir}/meta.json`);
      if (hasLock && metaRaw) {
        try {
          recoverable.push(JSON.parse(metaRaw) as RecoverySessionMeta);
        } catch {
          // Corrupt meta skipped; can be surfaced as warning/discardable
        }
      }
    }

    if (recoverable.length > 0 && this.ctx.state === 'idle') {
      this.setState('crashed_pending_recovery');
    }
    return recoverable;
  }

  async loadRecoverableSession(sessionId: string): Promise<{
    meta: RecoverySessionMeta;
    snapshotJson: string | null;
    journal: JournalEntry[];
    droppedCorruptLines: number;
  }> {
    const dir = this.sessionDir(sessionId);
    const metaRaw = await this.storage.readText(`${dir}/meta.json`);
    if (!metaRaw) {
      throw new Error(`Recovery metadata missing for session ${sessionId}`);
    }
    const meta = JSON.parse(metaRaw) as RecoverySessionMeta;
    const snapshotJson = await this.storage.readText(`${dir}/base-snapshot.vm`);
    const journalRaw = await this.storage.readText(`${dir}/journal.ndjson`);
    const { entries, droppedCorruptLines } = parseJournalSafe(journalRaw);
    return { meta, snapshotJson, journal: entries, droppedCorruptLines };
  }

  async dispatch(event: RecoveryEvent): Promise<void> {
    switch (event.type) {
      case 'SESSION_OPEN':
        await this.handleOpen(event);
        break;
      case 'COMMAND_COMMITTED':
        await this.handleCommandCommitted(event);
        break;
      case 'DEBOUNCE_ELAPSED':
      case 'INTERVAL_TICK':
      case 'RETRY_SAVE':
        await this.runSnapshot();
        break;
      case 'SNAPSHOT_SUCCEEDED':
        this.setState('active', { lastError: undefined });
        break;
      case 'SNAPSHOT_FAILED':
        this.setState('error', { lastError: event.reason });
        break;
      case 'CRASH_DETECTED':
        this.setState('crashed_pending_recovery', { sessionId: event.sessionId });
        break;
      case 'CLEAN_CLOSE':
        await this.handleCleanClose();
        break;
      case 'RECOVERY_START':
        this.setState('recovering', { sessionId: event.sessionId });
        break;
      case 'RECOVERY_SUCCEEDED':
        this.setState('active');
        break;
      case 'RECOVERY_DISCARDED':
        await this.storage.removeDirRecursive(this.sessionDir(event.sessionId));
        this.setState('idle', { sessionId: null, meta: null });
        break;
      default:
        break;
    }
  }

  private async handleOpen(
    event: Extract<RecoveryEvent, { type: 'SESSION_OPEN' }>
  ): Promise<void> {
    const sessionId = `ses_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const dir = this.sessionDir(sessionId);
    const now = new Date().toISOString();

    await this.storage.ensureDir(dir);

    const lock: RecoveryLockFile = {
      sessionId,
      platform: this.platform,
      startedAt: now,
      lastHeartbeatAt: now,
    };
    await this.saver.writeAtomicText(`${dir}/state.lock`, JSON.stringify(lock, null, 2));

    const meta: RecoverySessionMeta = {
      sessionId,
      docId: event.docId,
      title: event.title,
      originalPath: event.originalPath,
      appVersion: event.appVersion,
      schemaVersion: event.schemaVersion,
      createdAt: now,
      updatedAt: now,
      journalLineCount: 0,
      warnings: [],
    };
    await this.saver.writeAtomicText(`${dir}/meta.json`, JSON.stringify(meta, null, 2));

    this.ctx = {
      state: 'active',
      sessionId,
      meta,
      journalSeq: 0,
      pendingCommandsSinceSnapshot: 0,
    };
    this.midSnapshotLines = [];
    this.armIntervalTimer();
    this.onStateChange?.(this.ctx);
  }

  private async handleCommandCommitted(
    event: Extract<RecoveryEvent, { type: 'COMMAND_COMMITTED' }>
  ): Promise<void> {
    if (!this.ctx.sessionId || !this.ctx.meta) return;
    if (this.ctx.state === 'recovering') return;

    const dir = this.sessionDir(this.ctx.sessionId);
    const nextSeq = this.ctx.journalSeq + 1;
    const entry: JournalEntry = {
      seq: nextSeq,
      commandId: event.commandId,
      commandType: event.commandType,
      timestamp: event.timestamp,
      summary: event.summary,
    };
    const line = JSON.stringify(entry);

    await this.storage.appendLine(`${dir}/journal.ndjson`, line);

    const nextPending = this.ctx.pendingCommandsSinceSnapshot + 1;
    this.ctx.journalSeq = nextSeq;
    this.ctx.pendingCommandsSinceSnapshot = nextPending;
    this.ctx.meta.journalLineCount = nextSeq;
    this.ctx.meta.updatedAt = new Date().toISOString();

    // Guard Rule 1: while snapshotting, append to journal (and buffer) without starting a parallel snapshot
    if (this.ctx.state === 'snapshotting') {
      this.midSnapshotLines.push(line);
      return;
    }

    if (nextPending >= this.config.maxJournalLinesBeforeSnapshot) {
      this.clearDebounceTimer();
      await this.runSnapshot();
      return;
    }

    this.setState('dirty_debounced');
    this.armDebounceTimer();
  }

  private async runSnapshot(): Promise<void> {
    if (!this.ctx.sessionId || !this.ctx.meta) return;
    if (this.ctx.state === 'snapshotting') return;

    const dir = this.sessionDir(this.ctx.sessionId);
    this.midSnapshotLines = [];
    this.setState('snapshotting');

    try {
      const payload = await this.getSnapshotPayload();
      const snapResult = await this.saver.writeAtomicText(
        `${dir}/base-snapshot.vm`,
        payload.snapshotJson
      );

      this.ctx.meta.snapshotSha256 = snapResult.sha256;
      this.ctx.meta.updatedAt = new Date().toISOString();
      await this.saver.writeAtomicText(`${dir}/meta.json`, JSON.stringify(this.ctx.meta, null, 2));

      // Reset journal after verified snapshot, then re-append any lines committed during snapshot
      await this.storage.removeFile(`${dir}/journal.ndjson`).catch(() => undefined);
      const buffered = this.midSnapshotLines;
      this.midSnapshotLines = [];

      if (buffered.length > 0) {
        for (const line of buffered) {
          await this.storage.appendLine(`${dir}/journal.ndjson`, line);
        }
        this.ctx.journalSeq = buffered.length;
        this.ctx.pendingCommandsSinceSnapshot = buffered.length;
        this.ctx.meta.journalLineCount = buffered.length;
        this.setState('dirty_debounced', { lastError: undefined });
        this.armDebounceTimer();
      } else {
        this.ctx.journalSeq = 0;
        this.ctx.pendingCommandsSinceSnapshot = 0;
        this.ctx.meta.journalLineCount = 0;
        this.setState('active', { lastError: undefined });
      }
    } catch (err) {
      const reason = err instanceof Error ? err.message : 'Unknown snapshot error';
      this.midSnapshotLines = [];
      this.setState('error', { lastError: reason });
    }
  }

  private async handleCleanClose(): Promise<void> {
    this.clearTimers();
    if (this.ctx.sessionId) {
      const dir = this.sessionDir(this.ctx.sessionId);
      await this.storage.removeFile(`${dir}/state.lock`).catch(() => undefined);
      if (!this.config.keepBackupOnCleanClose) {
        await this.storage.removeDirRecursive(dir).catch(() => undefined);
      }
    }
    this.setState('clean_closed', { sessionId: null, meta: null });
  }

  private armDebounceTimer(): void {
    this.clearDebounceTimer();
    this.debounceTimer = setTimeout(() => {
      void this.dispatch({ type: 'DEBOUNCE_ELAPSED' });
    }, this.config.debounceMs);
  }

  private armIntervalTimer(): void {
    this.clearIntervalTimer();
    this.snapshotTimer = setInterval(() => {
      void this.dispatch({ type: 'INTERVAL_TICK' });
    }, this.config.snapshotIntervalMs);
  }

  private clearDebounceTimer(): void {
    if (this.debounceTimer) {
      clearTimeout(this.debounceTimer);
      this.debounceTimer = null;
    }
  }

  private clearIntervalTimer(): void {
    if (this.snapshotTimer) {
      clearInterval(this.snapshotTimer);
      this.snapshotTimer = null;
    }
  }

  public dispose(): void {
    this.clearTimers();
  }

  private clearTimers(): void {
    this.clearDebounceTimer();
    this.clearIntervalTimer();
  }
}
