export type RecoverySessionState =
  | 'idle'
  | 'active'
  | 'dirty_debounced'
  | 'snapshotting'
  | 'recovering'
  | 'clean_closed'
  | 'crashed_pending_recovery'
  | 'error';

export type RecoveryEvent =
  | {
      type: 'SESSION_OPEN';
      docId: string;
      title: string;
      originalPath?: string;
      appVersion: string;
      schemaVersion: string;
    }
  | {
      type: 'COMMAND_COMMITTED';
      commandId: string;
      commandType: string;
      summary: unknown;
      timestamp: number;
    }
  | { type: 'DEBOUNCE_ELAPSED' }
  | { type: 'INTERVAL_TICK' }
  | { type: 'SNAPSHOT_SUCCEEDED'; sha256: string; byteSize: number }
  | { type: 'SNAPSHOT_FAILED'; reason: string }
  | { type: 'CLEAN_CLOSE' }
  | { type: 'CRASH_DETECTED'; sessionId: string }
  | { type: 'RECOVERY_START'; sessionId: string }
  | { type: 'RECOVERY_SUCCEEDED' }
  | { type: 'RECOVERY_DISCARDED'; sessionId: string }
  | { type: 'RETRY_SAVE' };

export interface RecoveryLockFile {
  sessionId: string;
  pid?: number;
  platform: 'windows' | 'android' | 'web';
  startedAt: string; // ISO-8601
  lastHeartbeatAt: string; // ISO-8601
}

export interface RecoverySessionMeta {
  sessionId: string;
  docId: string;
  title: string;
  originalPath?: string;
  appVersion: string;
  schemaVersion: string;
  createdAt: string;
  updatedAt: string;
  snapshotSha256?: string;
  journalLineCount: number;
  warnings: string[];
}

export interface JournalEntry {
  seq: number;
  commandId: string;
  commandType: string;
  timestamp: number;
  summary: unknown;
}

export interface AtomicWriteResult {
  finalPath: string;
  sha256: string;
  byteSize: number;
}

export interface RecoveryStorageAdapter {
  ensureDir(dirPath: string): Promise<void>;
  writeTempFile(targetPath: string, data: Uint8Array | string): Promise<string>; // returns tempPath
  computeSha256(fileOrBytesPath: string): Promise<string>;
  atomicRename(tempPath: string, targetPath: string): Promise<void>;
  appendLine(filePath: string, line: string): Promise<void>;
  readText(filePath: string): Promise<string | null>;
  exists(filePath: string): Promise<boolean>;
  removeFile(filePath: string): Promise<void>;
  removeDirRecursive(dirPath: string): Promise<void>;
  listSessions(): Promise<string[]>;
}

export interface RecoveryConfig {
  sessionsRootDir: string;
  debounceMs: number; // e.g. 2000
  snapshotIntervalMs: number; // e.g. 60000
  maxJournalLinesBeforeSnapshot: number; // e.g. 250
  keepBackupOnCleanClose: boolean;
}

/**
 * Returns recommended platform-specific recovery root path:
 * - Windows (.exe): appData/VectorMaster/recovery/sessions
 * - Android (.apk): filesDir/recovery/sessions (private app storage, fast atomic rename)
 * - Web: recovery/sessions
 */
export function getDefaultRecoveryRoot(platform: 'windows' | 'android' | 'web'): string {
  if (platform === 'windows') return 'appData/VectorMaster/recovery/sessions';
  if (platform === 'android') return 'filesDir/recovery/sessions';
  return 'recovery/sessions';
}
