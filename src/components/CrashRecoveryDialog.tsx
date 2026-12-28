import React, { useRef } from 'react';
import { AlertTriangle, History, RotateCcw, Trash2, X } from 'lucide-react';
import type { RecoverySessionMeta } from '../recovery/recovery.types';
import { useFocusTrap } from '../hooks/useFocusTrap';

export interface CrashRecoveryDialogProps {
  open: boolean;
  sessions: RecoverySessionMeta[];
  busySessionId?: string | null;
  error?: string | null;
  onRecover: (sessionId: string) => void;
  onDiscard: (sessionId: string) => void;
  onDismiss: () => void;
}

export const CrashRecoveryDialog: React.FC<CrashRecoveryDialogProps> = ({
  open,
  sessions,
  busySessionId,
  error,
  onRecover,
  onDiscard,
  onDismiss,
}) => {
  const dialogRef = useRef<HTMLDivElement>(null);
  useFocusTrap(dialogRef, open && sessions.length > 0, onDismiss);
  if (!open || sessions.length === 0) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Crash Recovery"
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
    >
      <div ref={dialogRef} className="w-full max-w-lg overflow-hidden rounded-xl border border-amber-500/30 bg-neutral-900 text-neutral-100 shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-amber-400" />
            <h2 className="text-sm font-semibold">Recover Unsaved Work</h2>
          </div>
          <button
            type="button"
            onClick={onDismiss}
            className="rounded p-1 text-neutral-400 hover:bg-white/10 hover:text-white"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-80 space-y-2 overflow-y-auto p-4">
          <p className="text-xs text-neutral-300">
            Vector Master closed unexpectedly while the following document{sessions.length > 1 ? 's were' : ' was'} open. Choose a session to replay and restore.
          </p>

          {error && (
            <div className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-200">
              {error}
            </div>
          )}

          {sessions.map((ses) => {
            const isBusy = busySessionId === ses.sessionId;
            const updatedLabel = (() => {
              try {
                return new Date(ses.updatedAt).toLocaleString();
              } catch {
                return ses.updatedAt;
              }
            })();

            return (
              <div
                key={ses.sessionId}
                className="flex items-center justify-between gap-3 rounded-lg border border-white/10 bg-neutral-800/70 p-3"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <History className="h-3.5 w-3.5 shrink-0 text-sky-400" />
                    <span className="truncate text-xs font-semibold text-white">
                      {ses.title || 'Untitled Document'}
                    </span>
                  </div>
                  <div className="mt-1 text-[11px] text-neutral-400">
                    Last saved: {updatedLabel} • {ses.journalLineCount} journal entr{ses.journalLineCount === 1 ? 'y' : 'ies'}
                  </div>
                  {ses.warnings.length > 0 && (
                    <div className="mt-1 text-[11px] text-amber-300">
                      {ses.warnings[0]}
                    </div>
                  )}
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => onDiscard(ses.sessionId)}
                    className="flex items-center gap-1 rounded-md border border-white/10 bg-neutral-700/70 px-2.5 py-1.5 text-[11px] font-medium text-neutral-200 hover:bg-neutral-700 disabled:opacity-50"
                  >
                    <Trash2 className="h-3 w-3" />
                    Discard
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => onRecover(ses.sessionId)}
                    className="flex items-center gap-1 rounded-md bg-sky-500 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-sky-400 disabled:opacity-50"
                  >
                    <RotateCcw className="h-3 w-3" />
                    {isBusy ? 'Recovering...' : 'Recover'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        <div className="flex justify-end border-t border-white/10 px-4 py-2.5">
          <button
            type="button"
            onClick={onDismiss}
            className="rounded-md px-3 py-1.5 text-xs text-neutral-300 hover:bg-white/10 hover:text-white"
          >
            Decide Later
          </button>
        </div>
      </div>
    </div>
  );
};
