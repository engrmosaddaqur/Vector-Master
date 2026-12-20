import { VectorDocument, VectorObject } from './types';

export interface Command<TDoc = VectorDocument> {
  id: string;
  type: string;
  label: string;
  timestamp: number;
  coalesceKey?: string;
  affectedIds?: string[];
  do(doc: TDoc): TDoc;
  undo(doc: TDoc): TDoc;
}

export interface CommandCommitEvent<TDoc = VectorDocument> {
  action: 'execute' | 'undo' | 'redo';
  command: Command<TDoc>;
  nextDoc: TDoc;
  affectedIds: string[];
  dirty: true;
}

export interface CommandEngineOptions<TDoc = VectorDocument> {
  maxEntries?: number;
  coalesceWindowMs?: number;
  onPostCommit?: (event: CommandCommitEvent<TDoc>) => void;
}

let commandSeq = 1;
export function nextCommandId(prefix = 'cmd'): string {
  commandSeq += 1;
  return `${prefix}_${Date.now().toString(36)}_${commandSeq}`;
}

/**
 * Command-Based Undo/Redo Engine with:
 * - Bounded past / future stacks (maxEntries default 150)
 * - Atomic batch / macro commands (Group, Align Multi-Select, Outline Stroke)
 * - Coalescing window (300ms default) for same coalesceKey (no cross-tool merging)
 * - Branch truncation on new execute() after undo()
 * - Post-commit hooks (spatial index patching, selection reconciliation, dirty flag)
 */
export class CommandHistoryEngine<TDoc = VectorDocument> {
  private past: Command<TDoc>[] = [];
  private future: Command<TDoc>[] = [];
  private readonly maxEntries: number;
  private readonly coalesceWindowMs: number;
  private readonly onPostCommit?: (event: CommandCommitEvent<TDoc>) => void;
  private dirty = false;

  constructor(options: CommandEngineOptions<TDoc> = {}) {
    this.maxEntries = Math.max(10, options.maxEntries ?? 150);
    this.coalesceWindowMs = Math.max(0, options.coalesceWindowMs ?? 300);
    this.onPostCommit = options.onPostCommit;
  }

  execute(command: Command<TDoc>, currentDoc: TDoc): TDoc {
    const nextDoc = command.do(currentDoc);
    // Branch truncation: clear future redo stack on new action
    this.future = [];

    const prev = this.past[this.past.length - 1];
    const canCoalesce =
      Boolean(prev && command.coalesceKey) &&
      prev.coalesceKey === command.coalesceKey &&
      prev.type === command.type &&
      command.timestamp - prev.timestamp <= this.coalesceWindowMs;

    if (canCoalesce && prev) {
      const merged: Command<TDoc> = {
        id: prev.id,
        type: command.type,
        label: command.label,
        timestamp: command.timestamp,
        coalesceKey: command.coalesceKey,
        affectedIds: Array.from(new Set([...(prev.affectedIds ?? []), ...(command.affectedIds ?? [])])),
        do: command.do,
        undo: prev.undo, // Preserve original pre-scrub inverse snapshot (zero drift)
      };
      this.past[this.past.length - 1] = merged;
    } else {
      this.past.push(command);
      if (this.past.length > this.maxEntries) {
        this.past.splice(0, this.past.length - this.maxEntries);
      }
    }

    this.dirty = true;
    this.onPostCommit?.({
      action: 'execute',
      command,
      nextDoc,
      affectedIds: command.affectedIds ?? [],
      dirty: true,
    });
    return nextDoc;
  }

  undo(currentDoc: TDoc): { doc: TDoc; command: Command<TDoc> | null } {
    const cmd = this.past.pop();
    if (!cmd) return { doc: currentDoc, command: null };
    const nextDoc = cmd.undo(currentDoc);
    this.future.push(cmd);
    this.dirty = true;
    this.onPostCommit?.({
      action: 'undo',
      command: cmd,
      nextDoc,
      affectedIds: cmd.affectedIds ?? [],
      dirty: true,
    });
    return { doc: nextDoc, command: cmd };
  }

  redo(currentDoc: TDoc): { doc: TDoc; command: Command<TDoc> | null } {
    const cmd = this.future.pop();
    if (!cmd) return { doc: currentDoc, command: null };
    const nextDoc = cmd.do(currentDoc);
    this.past.push(cmd);
    this.dirty = true;
    this.onPostCommit?.({
      action: 'redo',
      command: cmd,
      nextDoc,
      affectedIds: cmd.affectedIds ?? [],
      dirty: true,
    });
    return { doc: nextDoc, command: cmd };
  }

  canUndo(): boolean {
    return this.past.length > 0;
  }

  canRedo(): boolean {
    return this.future.length > 0;
  }

  getPastCount(): number {
    return this.past.length;
  }

  getFutureCount(): number {
    return this.future.length;
  }

  getHistoryLabels(): string[] {
    return this.past.map((c) => c.label);
  }

  isDirty(): boolean {
    return this.dirty;
  }

  markSaved(): void {
    this.dirty = false;
  }

  clear(): void {
    this.past = [];
    this.future = [];
    this.dirty = false;
  }
}

/**
 * Combine multiple sub-commands into ONE atomic Undo/Redo step (Batch / Macro Command).
 */
export function createBatchCommand<TDoc = VectorDocument>(
  type: string,
  label: string,
  subCommands: Command<TDoc>[]
): Command<TDoc> {
  const affectedIds = Array.from(
    new Set(subCommands.flatMap((c) => c.affectedIds ?? []))
  );
  return {
    id: nextCommandId('batch'),
    type,
    label,
    timestamp: Date.now(),
    affectedIds,
    do(doc: TDoc): TDoc {
      return subCommands.reduce((acc, c) => c.do(acc), doc);
    },
    undo(doc: TDoc): TDoc {
      let acc = doc;
      for (let i = subCommands.length - 1; i >= 0; i -= 1) {
        acc = subCommands[i].undo(acc);
      }
      return acc;
    },
  };
}

/**
 * Snapshot-based transform command that eliminates floating-point drift across
 * repeated Rotate -> Undo -> Redo cycles by storing exact before/after object values.
 */
export function createSnapshotTransformCommand(
  doc: VectorDocument,
  patches: Record<string, Partial<VectorObject>>,
  label: string,
  coalesceKey?: string
): Command<VectorDocument> {
  const ids = Object.keys(patches);
  const beforeSnapshots: Record<string, Partial<VectorObject>> = {};
  const afterSnapshots: Record<string, Partial<VectorObject>> = {};

  for (const id of ids) {
    const obj = doc.objects[id];
    if (!obj) continue;
    const patch = patches[id];
    const prev: Partial<VectorObject> = {};
    const next: Partial<VectorObject> = {};
    for (const key of Object.keys(patch) as Array<keyof VectorObject>) {
      (prev as Record<string, unknown>)[key] = structuredClone(obj[key]);
      (next as Record<string, unknown>)[key] = structuredClone(patch[key]);
    }
    beforeSnapshots[id] = prev;
    afterSnapshots[id] = next;
  }

  const applySnapshots = (
    target: VectorDocument,
    snaps: Record<string, Partial<VectorObject>>
  ): VectorDocument => {
    const nextObjects = { ...target.objects };
    for (const id of ids) {
      const existing = nextObjects[id];
      if (!existing || !snaps[id]) continue;
      nextObjects[id] = {
        ...existing,
        ...structuredClone(snaps[id]),
      };
    }
    return {
      ...target,
      objects: nextObjects,
      updatedAt: new Date().toISOString(),
    };
  };

  return {
    id: nextCommandId('transform'),
    type: 'cmd.transformNodes',
    label,
    timestamp: Date.now(),
    coalesceKey,
    affectedIds: ids,
    do: (d) => applySnapshots(d, afterSnapshots),
    undo: (d) => applySnapshots(d, beforeSnapshots),
  };
}

/**
 * Post-commit selection reconciliation: removes any nodeIds that no longer exist in the document.
 */
export function reconcileSelection(selectedIds: string[], doc: VectorDocument): string[] {
  return selectedIds.filter((id) => Boolean(doc.objects[id]));
}
