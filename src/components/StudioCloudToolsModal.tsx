import React, { useEffect, useRef, useState } from 'react';
import { Clock, Copy, History, RotateCcw, Trash2, Users, Wifi, WifiOff, X } from 'lucide-react';
import { VectorDocument } from '../engine/types';
import {
  VersionSnapshot,
  computeSnapshotDiff,
  deleteVersionSnapshot,
  listVersionSnapshots,
  saveVersionSnapshot,
} from '../engine/versionHistoryEngine';
import {
  CollabPeer,
  buildRoomShareUrl,
  formatRoomInviteCode,
  generateRoomId,
  parseRoomInviteCode,
} from '../engine/collabClient';
import { useFocusTrap } from '../hooks/useFocusTrap';

interface StudioCloudToolsModalProps {
  open: boolean;
  initialTab?: 'history' | 'collab';
  doc: VectorDocument;
  onClose: () => void;
  onRestoreSnapshot: (doc: VectorDocument, label: string) => void;
  collabStatus: 'disconnected' | 'connecting' | 'connected' | 'error';
  collabRoomId: string | null;
  collabPeers: CollabPeer[];
  onJoinRoom: (roomId: string, name: string) => void;
  onLeaveRoom: () => void;
  onPushRoomDoc: () => void;
  onStatus: (msg: string) => void;
}

export const StudioCloudToolsModal: React.FC<StudioCloudToolsModalProps> = ({
  open,
  initialTab = 'history',
  doc,
  onClose,
  onRestoreSnapshot,
  collabStatus,
  collabRoomId,
  collabPeers,
  onJoinRoom,
  onLeaveRoom,
  onPushRoomDoc,
  onStatus,
}) => {
  const [tab, setTab] = useState<'history' | 'collab'>(initialTab);
  const [snapshots, setSnapshots] = useState<VersionSnapshot[]>([]);
  const [snapLabel, setSnapLabel] = useState('');
  const [loading, setLoading] = useState(false);
  const [roomInput, setRoomInput] = useState(collabRoomId || generateRoomId());
  const [nameInput, setNameInput] = useState('Designer');
  const dialogRef = useRef<HTMLDivElement>(null);
  useFocusTrap(dialogRef, open, onClose);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab, open]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoading(true);
    listVersionSnapshots(doc.id)
      .then((list) => {
        if (!cancelled) setSnapshots(list);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, doc.id]);

  if (!open) return null;

  const handleSaveSnapshot = async () => {
    const saved = await saveVersionSnapshot(doc, snapLabel || undefined);
    setSnapLabel('');
    setSnapshots((prev) => [saved, ...prev].slice(0, 25));
    onStatus(`Saved local snapshot "${saved.label}"`);
  };

  const handleDeleteSnapshot = async (id: string) => {
    await deleteVersionSnapshot(doc.id, id);
    setSnapshots((prev) => prev.filter((s) => s.id !== id));
  };

  const handleCopyShare = async () => {
    const id = parseRoomInviteCode(collabRoomId || roomInput.trim()) || generateRoomId();
    const url = buildRoomShareUrl(id);
    const code = formatRoomInviteCode(id);
    try {
      await navigator.clipboard.writeText(url);
      onStatus(`Copied live room link (invite code: ${code})`);
    } catch {
      onStatus(`Invite code: ${code} · ${url}`);
    }
  };

  const handleCopyInviteCode = async () => {
    const id = parseRoomInviteCode(collabRoomId || roomInput.trim()) || generateRoomId();
    const code = formatRoomInviteCode(id);
    try {
      await navigator.clipboard.writeText(code);
      onStatus(`Copied invite code ${code}`);
    } catch {
      onStatus(`Invite code: ${code}`);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Version History and Live Collaboration"
      className="fixed inset-0 z-[120] flex items-center justify-center bg-black/55 backdrop-blur-xs p-4"
    >
      <div ref={dialogRef} className="w-full max-w-lg rounded-xl bg-[var(--vm-bg-panel)] border border-[var(--vm-border)] shadow-2xl overflow-hidden flex flex-col max-h-[82vh]">
        <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--vm-border)]">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setTab('history')}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium ${
                tab === 'history'
                  ? 'bg-sky-500/20 text-sky-300 border border-sky-500/40'
                  : 'text-[var(--vm-text-secondary)] hover:bg-[var(--vm-bg-hover)] border border-transparent'
              }`}
            >
              <History className="w-3.5 h-3.5" />
              <span>Version History</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('collab')}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium ${
                tab === 'collab'
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                  : 'text-[var(--vm-text-secondary)] hover:bg-[var(--vm-bg-hover)] border border-transparent'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>Live Room</span>
              {collabStatus === 'connected' && (
                <span className="ml-0.5 text-[10px] font-mono-tabular text-emerald-300">({collabPeers.length})</span>
              )}
            </button>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="p-1 rounded-md hover:bg-[var(--vm-bg-hover)] text-[var(--vm-text-secondary)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 overflow-y-auto flex-1 space-y-3">
          {tab === 'history' ? (
            <>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={snapLabel}
                  onChange={(e) => setSnapLabel(e.target.value)}
                  placeholder="Snapshot name (e.g., Before logo tweak)..."
                  className="flex-1 px-2.5 py-1.5 rounded-md bg-[var(--vm-bg-app)] border border-[var(--vm-border)] text-xs"
                />
                <button
                  type="button"
                  onClick={handleSaveSnapshot}
                  className="px-3 py-1.5 rounded-md bg-sky-600 hover:bg-sky-500 text-white text-xs font-medium whitespace-nowrap"
                >
                  Save Snapshot
                </button>
              </div>
              <p className="text-[11px] text-[var(--vm-text-muted)]">
                Stored locally in your browser (offline-first). Keeps up to 25 snapshots for this document.
              </p>

              {loading ? (
                <div className="py-8 text-center text-xs text-[var(--vm-text-muted)]">Loading snapshots...</div>
              ) : snapshots.length === 0 ? (
                <div className="py-8 text-center text-xs text-[var(--vm-text-muted)] border border-dashed border-[var(--vm-border)] rounded-lg">
                  No snapshots saved yet. Save a checkpoint anytime before major edits.
                </div>
              ) : (
                <div className="space-y-2">
                  {snapshots.map((snap) => {
                    const diff = computeSnapshotDiff(snap.doc, doc);
                    return (
                      <div
                        key={snap.id}
                        className="p-2.5 rounded-lg bg-[var(--vm-bg-app)] border border-[var(--vm-border)] flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-medium text-[var(--vm-text-primary)] truncate">{snap.label}</div>
                          <div className="text-[10px] text-[var(--vm-text-muted)] flex items-center gap-2 mt-0.5 font-mono-tabular">
                            <span className="flex items-center gap-1">
                              <Clock className="w-3 h-3" />
                              {new Date(snap.createdAt).toLocaleString([], {
                                month: 'short',
                                day: 'numeric',
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </span>
                            <span>{snap.objectCount} obj</span>
                            <span>{(snap.byteSize / 1024).toFixed(1)} KB</span>
                            {(diff.addedObjects > 0 || diff.removedObjects > 0 || diff.modifiedObjects > 0) && (
                              <span className="text-sky-300">
                                +{diff.addedObjects} -{diff.removedObjects} ~{diff.modifiedObjects}
                              </span>
                            )}
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              onRestoreSnapshot(snap.doc, snap.label);
                              onClose();
                            }}
                            title="Restore this snapshot"
                            className="px-2 py-1 rounded bg-sky-600/20 hover:bg-sky-600/35 border border-sky-500/40 text-sky-300 text-[11px] flex items-center gap-1"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>Restore</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteSnapshot(snap.id)}
                            title="Delete snapshot"
                            className="p-1 rounded hover:bg-rose-500/20 text-rose-300"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          ) : (
            <div className="space-y-3">
              <div className="flex items-center justify-between px-3 py-2 rounded-lg bg-[var(--vm-bg-app)] border border-[var(--vm-border)]">
                <div className="flex items-center gap-2 text-xs">
                  {collabStatus === 'connected' ? (
                    <Wifi className="w-4 h-4 text-emerald-400" />
                  ) : (
                    <WifiOff className="w-4 h-4 text-[var(--vm-text-muted)]" />
                  )}
                  <span className="capitalize">{collabStatus}</span>
                  {collabRoomId && (
                    <span className="font-mono-tabular text-[11px] text-emerald-300">#{collabRoomId}</span>
                  )}
                </div>
                {collabStatus === 'connected' && (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handleCopyInviteCode}
                      className="px-2 py-1 rounded bg-[var(--vm-bg-panel)] border border-[var(--vm-border)] hover:border-sky-400 text-[11px] font-mono-tabular flex items-center gap-1"
                    >
                      <Copy className="w-3 h-3" />
                      <span>{formatRoomInviteCode(collabRoomId || roomInput)}</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleCopyShare}
                      className="px-2 py-1 rounded bg-[var(--vm-bg-panel)] border border-[var(--vm-border)] hover:border-emerald-400 text-[11px] flex items-center gap-1"
                    >
                      <Copy className="w-3 h-3" />
                      <span>Link</span>
                    </button>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <label className="text-[11px] text-[var(--vm-text-secondary)] space-y-1">
                  <span>Your Name</span>
                  <input
                    type="text"
                    value={nameInput}
                    onChange={(e) => setNameInput(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-md bg-[var(--vm-bg-app)] border border-[var(--vm-border)] text-xs"
                  />
                </label>
                <label className="text-[11px] text-[var(--vm-text-secondary)] space-y-1">
                  <span>Room ID or Invite Link</span>
                  <input
                    type="text"
                    value={roomInput}
                    onChange={(e) => setRoomInput(e.target.value)}
                    placeholder="ROOM-CODE or ?room=..."
                    className="w-full px-2.5 py-1.5 rounded-md bg-[var(--vm-bg-app)] border border-[var(--vm-border)] text-xs font-mono-tabular"
                  />
                </label>
              </div>

              <div className="flex items-center gap-2">
                {collabStatus !== 'connected' ? (
                  <button
                    type="button"
                    onClick={() =>
                      onJoinRoom(
                        parseRoomInviteCode(roomInput) || generateRoomId(),
                        nameInput.trim() || 'Designer'
                      )
                    }
                    className="px-3 py-1.5 rounded-md bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium"
                  >
                    Join Live Room
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={onPushRoomDoc}
                      className="px-3 py-1.5 rounded-md bg-sky-600 hover:bg-sky-500 text-white text-xs font-medium"
                    >
                      Sync Current Document
                    </button>
                    <button
                      type="button"
                      onClick={onLeaveRoom}
                      className="px-3 py-1.5 rounded-md bg-rose-600/20 hover:bg-rose-600/35 border border-rose-500/40 text-rose-300 text-xs font-medium"
                    >
                      Leave Room
                    </button>
                  </>
                )}
              </div>

              {collabPeers.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-[11px] text-[var(--vm-text-muted)]">Connected Participants</div>
                  <div className="flex flex-wrap gap-1.5">
                    {collabPeers.map((p) => (
                      <span
                        key={p.id}
                        className="px-2 py-0.5 rounded-full text-[11px] bg-[var(--vm-bg-app)] border border-[var(--vm-border)] flex items-center gap-1.5"
                      >
                        <span className="w-2 h-2 rounded-full" style={{ backgroundColor: p.color }} />
                        <span>{p.name}</span>
                      </span>
                    ))}
                  </div>
                </div>
              )}
              <p className="text-[11px] text-[var(--vm-text-muted)]">
                Real-time rooms run directly over your app server WebSocket endpoint without requiring any external cloud account.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
