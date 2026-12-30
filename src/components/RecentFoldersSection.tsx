import React from 'react';
import { Folder, X } from 'lucide-react';
import type { RecentLocalFolderRecord } from '../storage/recentFoldersStore';

export interface RecentFoldersSectionProps {
  recentFolders: RecentLocalFolderRecord[];
  recentFolderPerms: Record<string, string>;
  actionVerb: 'Open' | 'Save into';
  className?: string;
  onOpenFolder: (rec: RecentLocalFolderRecord) => void | Promise<void>;
  onRemoveFolder: (id: string) => void | Promise<void>;
  onClearAll: () => void | Promise<void>;
}

export const RecentFoldersSection: React.FC<RecentFoldersSectionProps> = ({
  recentFolders,
  recentFolderPerms,
  actionVerb,
  className = 'pt-1.5 space-y-0.5',
  onOpenFolder,
  onRemoveFolder,
  onClearAll,
}) => {
  if (recentFolders.length === 0) return null;

  return (
    <div className={className} data-section="recent-folders">
      <div className="px-2 py-0.5 flex items-center justify-between gap-1">
        <span className="text-[9.5px] font-semibold uppercase tracking-wide text-[var(--vm-text-muted)]">
          Recent Folders
        </span>
        <button
          type="button"
          onClick={() => void onClearAll()}
          title="Clear all remembered local folders"
          className="text-[9.5px] text-[var(--vm-text-muted)] hover:text-rose-400 transition-colors"
        >
          Clear
        </button>
      </div>
      {recentFolders.map((rec) => {
        const perm = recentFolderPerms[rec.id] ?? 'unknown';
        const isReady = perm === 'granted';
        const needsReconnect = perm === 'prompt' || perm === 'denied';
        return (
          <div key={rec.id} className="group flex items-center gap-0.5">
            <button
              type="button"
              onClick={() => void onOpenFolder(rec)}
              title={
                isReady
                  ? `${actionVerb} recent folder: ${rec.name} (Ready)`
                  : needsReconnect
                    ? `${actionVerb} recent folder: ${rec.name} (Reconnect needed)`
                    : `${actionVerb} recent folder: ${rec.name}`
              }
              className="flex-1 min-w-0 h-6 px-2 rounded text-[11px] flex items-center gap-1.5 text-[var(--vm-text-secondary)] hover:bg-[var(--vm-bg-elevated)] hover:text-[var(--vm-text-primary)]"
            >
              <Folder className="w-3 h-3 text-amber-400 shrink-0" />
              <span className="truncate flex-1 text-left">{rec.name}</span>
              <span
                aria-label={isReady ? 'Ready' : needsReconnect ? 'Reconnect needed' : 'Status unknown'}
                title={isReady ? 'Permission ready' : needsReconnect ? 'Reconnect needed' : 'Permission unknown'}
                className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                  isReady
                    ? 'bg-emerald-400'
                    : perm === 'denied'
                      ? 'bg-rose-400'
                      : needsReconnect
                        ? 'bg-amber-400'
                        : 'bg-slate-500/60'
                }`}
              />
            </button>
            <button
              type="button"
              title={`Remove ${rec.name} from recent folders`}
              aria-label={`Remove ${rec.name} from recent folders`}
              onClick={(e) => {
                e.stopPropagation();
                void onRemoveFolder(rec.id);
              }}
              className="w-5 h-5 rounded hidden group-hover:flex items-center justify-center text-[var(--vm-text-muted)] hover:text-rose-400 shrink-0"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        );
      })}
    </div>
  );
};
