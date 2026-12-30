import React, { useEffect, useState } from 'react';
import { Trash2 } from 'lucide-react';
import type { DocumentCheckpoint, HistoryEntry, VectorDocument } from '../engine/types';
import {
  deleteDocumentCheckpoint,
  listDocumentCheckpoints,
  saveDocumentCheckpoint,
} from '../storage/projectStorage';

export interface HistoryPanelProps {
  doc: VectorDocument;
  history: HistoryEntry[];
  historyIndex: number;
  onJumpHistory: (index: number) => void;
  onReplaceDoc?: (next: VectorDocument, label?: string) => void;
  liveSyncEnabled?: boolean;
  onToggleLiveSync?: () => void;
  [extra: string]: unknown;
}

export const HistoryPanel: React.FC<HistoryPanelProps> = ({
  doc,
  history,
  historyIndex,
  onJumpHistory,
  onReplaceDoc,
  liveSyncEnabled = true,
  onToggleLiveSync,
}) => {
  const [cpLabel, setCpLabel] = useState('');
  const [checkpoints, setCheckpoints] = useState<DocumentCheckpoint[]>([]);

  const reloadCheckpoints = async () => {
    try {
      const list = await listDocumentCheckpoints(doc.id);
      setCheckpoints(list);
    } catch {
      // ignore IndexedDB unavailable
    }
  };

  useEffect(() => {
    void reloadCheckpoints();
  }, [doc.id]);

  return (
    <div className="p-2 space-y-2.5 text-xs">
      {/* Live Cross-Tab Sync Toggle */}
      {onToggleLiveSync && (
        <label className="px-2 py-1.5 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] flex items-center justify-between cursor-pointer">
          <span className="text-[11px] font-medium text-[var(--vm-text-secondary)]">Live Cross-Tab Sync</span>
          <input type="checkbox" checked={liveSyncEnabled} onChange={() => onToggleLiveSync()} />
        </label>
      )}

      {/* Version Checkpoints */}
      <div className="space-y-1.5 pb-2 border-b border-[var(--vm-border-subtle)]">
        <div className="text-[11px] font-semibold text-[var(--vm-text-secondary)]">Saved Checkpoints</div>
        <div className="flex items-center gap-1">
          <input
            type="text"
            value={cpLabel}
            onChange={(e) => setCpLabel(e.target.value)}
            placeholder="Checkpoint name..."
            className="flex-1 min-w-0 px-2 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] text-[11px]"
          />
          <button
            type="button"
            onClick={async () => {
              const name = cpLabel.trim() || `Checkpoint ${checkpoints.length + 1}`;
              await saveDocumentCheckpoint(doc, name);
              setCpLabel('');
              await reloadCheckpoints();
            }}
            className="px-2 py-1 rounded bg-sky-600 hover:bg-sky-500 text-white text-[11px] font-medium shrink-0"
          >
            Save
          </button>
        </div>
        {checkpoints.length > 0 && (
          <div className="space-y-1 max-h-32 overflow-y-auto">
            {checkpoints.map((cp) => (
              <div
                key={cp.id}
                className="px-2 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] flex items-center justify-between gap-1.5"
              >
                <span className="truncate text-[11px]">{cp.name}</span>
                <div className="flex items-center gap-1 shrink-0">
                  {onReplaceDoc && (
                    <button
                      type="button"
                      onClick={() => onReplaceDoc(structuredClone(cp.snapshot), `Restore "${cp.name}"`)}
                      className="px-1.5 py-0.5 rounded bg-sky-600/20 border border-sky-500/40 text-sky-300 text-[10px]"
                    >
                      Restore
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={async () => {
                      await deleteDocumentCheckpoint(cp.id);
                      await reloadCheckpoints();
                    }}
                    className="text-rose-400 hover:text-rose-300"
                    title="Delete Checkpoint"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Undo History Timeline */}
      <div className="space-y-1 max-h-60 overflow-y-auto">
        {history.map((entry, idx) => (
          <button
            key={entry.id}
            type="button"
            onClick={() => onJumpHistory(idx)}
            className={`w-full px-2.5 py-1.5 rounded text-left flex items-center justify-between ${
              idx === historyIndex
                ? 'bg-sky-600 text-white font-medium'
                : idx > historyIndex
                  ? 'text-[var(--vm-text-muted)] opacity-50 hover:bg-[var(--vm-bg-elevated)]'
                  : 'text-[var(--vm-text-primary)] hover:bg-[var(--vm-bg-elevated)]'
            }`}
          >
            <span className="truncate">{entry.label}</span>
            <span className="text-[10px] font-mono-tabular opacity-75">#{idx + 1}</span>
          </button>
        ))}
      </div>
    </div>
  );
};
