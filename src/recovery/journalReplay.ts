import type { JournalEntry, RecoverySessionMeta, RecoveryStorageAdapter } from './recovery.types';

export interface JournalReplayReport<TDoc> {
  sessionId: string;
  baseSnapshotFound: boolean;
  snapshotSha256Matched: boolean | null;
  totalLinesRead: number;
  replayedCount: number;
  corruptTailLines: number;
  outOfOrderEntries: number;
  warnings: string[];
  recoveredDoc: TDoc | null;
}

export type JournalEntryApplier<TDoc> = (doc: TDoc, entry: JournalEntry) => TDoc;

export interface ReplayOptions<TDoc> {
  sessionDir: string;
  storage: RecoveryStorageAdapter;
  applyEntry: JournalEntryApplier<TDoc>;
  parseSnapshot: (rawJson: string) => TDoc;
  verifySnapshotSha256?: boolean;
}

export async function replayRecoverySession<TDoc>(
  options: ReplayOptions<TDoc>
): Promise<JournalReplayReport<TDoc>> {
  const { sessionDir, storage, applyEntry, parseSnapshot, verifySnapshotSha256 = true } = options;
  const warnings: string[] = [];

  const sessionId = sessionDir.split('/').filter(Boolean).pop() ?? 'unknown_session';
  const metaRaw = await storage.readText(`${sessionDir}/meta.json`);
  let meta: RecoverySessionMeta | null = null;
  if (metaRaw) {
    try {
      meta = JSON.parse(metaRaw) as RecoverySessionMeta;
    } catch {
      warnings.push('Failed to parse meta.json; proceeding without checksum verification.');
    }
  }

  const snapshotPath = `${sessionDir}/base-snapshot.vm`;
  const snapshotRaw = await storage.readText(snapshotPath);

  if (!snapshotRaw) {
    return {
      sessionId,
      baseSnapshotFound: false,
      snapshotSha256Matched: null,
      totalLinesRead: 0,
      replayedCount: 0,
      corruptTailLines: 0,
      outOfOrderEntries: 0,
      warnings: [...warnings, 'base-snapshot.vm not found; cannot replay journal.'],
      recoveredDoc: null,
    };
  }

  let snapshotSha256Matched: boolean | null = null;
  if (verifySnapshotSha256 && meta?.snapshotSha256) {
    const actualSha = await storage.computeSha256(snapshotPath);
    snapshotSha256Matched = actualSha === meta.snapshotSha256;
    if (!snapshotSha256Matched) {
      warnings.push(
        `Snapshot SHA-256 mismatch (expected ${meta.snapshotSha256}, got ${actualSha}). Continuing with best-effort parse.`
      );
    }
  }

  let doc: TDoc;
  try {
    doc = parseSnapshot(snapshotRaw);
  } catch (err) {
    return {
      sessionId,
      baseSnapshotFound: true,
      snapshotSha256Matched,
      totalLinesRead: 0,
      replayedCount: 0,
      corruptTailLines: 0,
      outOfOrderEntries: 0,
      warnings: [
        ...warnings,
        `Failed to parse base-snapshot.vm: ${err instanceof Error ? err.message : 'unknown error'}`,
      ],
      recoveredDoc: null,
    };
  }

  const journalRaw = await storage.readText(`${sessionDir}/journal.ndjson`);
  if (!journalRaw) {
    return {
      sessionId,
      baseSnapshotFound: true,
      snapshotSha256Matched,
      totalLinesRead: 0,
      replayedCount: 0,
      corruptTailLines: 0,
      outOfOrderEntries: 0,
      warnings,
      recoveredDoc: doc,
    };
  }

  const lines = journalRaw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  let replayedCount = 0;
  let corruptTailLines = 0;
  let outOfOrderEntries = 0;
  let expectedSeq = 1;
  let lastSeq = 0;

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    let parsed: JournalEntry;
    try {
      parsed = JSON.parse(line) as JournalEntry;
      if (
        typeof parsed !== 'object' ||
        parsed === null ||
        typeof parsed.seq !== 'number' ||
        typeof parsed.commandType !== 'string'
      ) {
        throw new Error('Malformed journal entry shape');
      }
    } catch {
      corruptTailLines += 1;
      warnings.push(`Skipped corrupt/truncated journal line at index ${i}.`);
      continue;
    }

    if (parsed.seq <= lastSeq) {
      outOfOrderEntries += 1;
      warnings.push(`Out-of-order/duplicate journal seq ${parsed.seq} at line ${i}; skipped.`);
      continue;
    }

    if (expectedSeq !== parsed.seq && replayedCount === 0 && parsed.seq > 1) {
      warnings.push(`Journal starts at seq ${parsed.seq} instead of 1.`);
    }

    try {
      doc = applyEntry(doc, parsed);
      lastSeq = parsed.seq;
      expectedSeq = parsed.seq + 1;
      replayedCount += 1;
    } catch (err) {
      warnings.push(
        `Failed to apply journal seq ${parsed.seq}: ${err instanceof Error ? err.message : 'unknown error'}`
      );
    }
  }

  return {
    sessionId,
    baseSnapshotFound: true,
    snapshotSha256Matched,
    totalLinesRead: lines.length,
    replayedCount,
    corruptTailLines,
    outOfOrderEntries,
    warnings,
    recoveredDoc: doc,
  };
}
