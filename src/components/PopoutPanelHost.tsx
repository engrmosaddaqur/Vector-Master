import React, { useEffect, useState } from 'react';
import { Eye, EyeOff, Layers, Lock, Maximize2, Monitor, Redo2, SwatchBook, Undo2, Unlock } from 'lucide-react';
import { PopoutMessage, PopoutStateSnapshot, openPopoutChannel } from '../platform/popoutSync';

function titleize(id: string): string {
  return id
    .split('-')
    .map((p) => p.charAt(0).toUpperCase() + p.slice(1))
    .join(' ');
}

/**
 * Standalone panel view rendered inside a secondary multi-monitor window (?popout=<panelId>).
 * Synchronizes live document state and sends actions back to the main window via BroadcastChannel.
 */
export const PopoutPanelHost: React.FC<{ panelId: string }> = ({ panelId }) => {
  const [snapshot, setSnapshot] = useState<PopoutStateSnapshot | null>(null);
  const [channel, setChannel] = useState<BroadcastChannel | null>(null);

  useEffect(() => {
    const ch = openPopoutChannel();
    setChannel(ch);
    if (!ch) return;

    const handleMsg = (ev: MessageEvent<PopoutMessage>) => {
      if (ev.data?.type === 'snapshot') {
        setSnapshot(ev.data.snapshot);
      }
    };
    ch.addEventListener('message', handleMsg);
    ch.postMessage({ type: 'request-snapshot', panelId } satisfies PopoutMessage);
    document.title = `${titleize(panelId)} — VECTOR MASTER`;

    return () => {
      ch.removeEventListener('message', handleMsg);
      ch.close();
    };
  }, [panelId]);

  const sendCommand = (
    action: 'toggle-layer-visible' | 'toggle-layer-lock' | 'select-artboard' | 'undo' | 'redo' | 'zoom-fit',
    targetId?: string
  ) => {
    channel?.postMessage({ type: 'command', action, targetId } satisfies PopoutMessage);
  };

  return (
    <div className="h-screen w-screen flex flex-col bg-[#121417] text-[#E8EAED] select-none overflow-hidden">
      <header className="h-10 px-3 flex items-center justify-between border-b border-white/10 bg-[#181b20] shrink-0">
        <div className="flex items-center gap-2 text-xs font-semibold">
          <Monitor className="w-3.5 h-3.5 text-sky-400" />
          <span>{titleize(panelId)}</span>
          <span className="text-[10px] font-normal text-neutral-400">Pop-out Monitor</span>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => sendCommand('undo')}
            disabled={!snapshot || snapshot.historyIndex <= 0}
            title="Undo in Main Window"
            className="p-1 rounded hover:bg-white/10 disabled:opacity-35"
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => sendCommand('redo')}
            disabled={!snapshot || snapshot.historyIndex >= snapshot.historyLength - 1}
            title="Redo in Main Window"
            className="p-1 rounded hover:bg-white/10 disabled:opacity-35"
          >
            <Redo2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => sendCommand('zoom-fit')}
            title="Fit Canvas in Main Window"
            className="p-1 rounded hover:bg-white/10"
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </header>

      <main className="flex-1 overflow-y-auto p-3 space-y-3 text-xs">
        {!snapshot ? (
          <div className="h-full flex flex-col items-center justify-center text-center text-neutral-400 gap-2">
            <Monitor className="w-7 h-7 text-sky-400/70" />
            <p className="text-xs">Waiting for main VECTOR MASTER window sync...</p>
            <button
              type="button"
              onClick={() => channel?.postMessage({ type: 'request-snapshot', panelId } satisfies PopoutMessage)}
              className="px-3 py-1 rounded bg-sky-500/20 border border-sky-500/40 text-sky-300 text-[11px] hover:bg-sky-500/30"
            >
              Retry Sync
            </button>
          </div>
        ) : (
          <>
            <section className="p-2.5 rounded-lg bg-[#1b1f26] border border-white/10 space-y-1">
              <div className="font-semibold truncate">{snapshot.docName}</div>
              <div className="text-[11px] text-neutral-400 flex flex-wrap gap-x-3 gap-y-0.5">
                <span>{snapshot.objectCount} objects</span>
                <span>{snapshot.selectedCount} selected</span>
                <span>{Math.round(snapshot.zoom * 100)}% zoom</span>
              </div>
            </section>

            <section className="space-y-1.5">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-neutral-400 flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5" /> Layers
              </div>
              <div className="rounded-lg border border-white/10 divide-y divide-white/5 overflow-hidden bg-[#181b20]">
                {snapshot.layerNames.map((l) => (
                  <div key={l.id} className="flex items-center justify-between px-2.5 py-1.5">
                    <span className="truncate">{l.name}</span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        aria-label={`Toggle visibility for ${l.name}`}
                        onClick={() => sendCommand('toggle-layer-visible', l.id)}
                        className="p-1 rounded hover:bg-white/10 text-neutral-300"
                      >
                        {l.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5 text-neutral-500" />}
                      </button>
                      <button
                        type="button"
                        aria-label={`Toggle lock for ${l.name}`}
                        onClick={() => sendCommand('toggle-layer-lock', l.id)}
                        className="p-1 rounded hover:bg-white/10 text-neutral-300"
                      >
                        {l.locked ? <Lock className="w-3.5 h-3.5 text-amber-400" /> : <Unlock className="w-3.5 h-3.5 text-neutral-500" />}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            <section className="space-y-1.5">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-neutral-400">
                Artboards
              </div>
              <div className="grid grid-cols-1 gap-1">
                {snapshot.artboardNames.map((ab) => (
                  <button
                    key={ab.id}
                    type="button"
                    onClick={() => sendCommand('select-artboard', ab.id)}
                    className={`flex items-center justify-between px-2.5 py-1.5 rounded border text-left ${
                      ab.id === snapshot.activeArtboardId
                        ? 'bg-sky-500/20 border-sky-500/50 text-sky-200'
                        : 'bg-[#181b20] border-white/10 hover:bg-white/5'
                    }`}
                  >
                    <span className="truncate">{ab.name}</span>
                    <span className="text-[10px] font-mono text-neutral-400">
                      {Math.round(ab.width)}×{Math.round(ab.height)}
                    </span>
                  </button>
                ))}
              </div>
            </section>

            {snapshot.swatches.length > 0 && (
              <section className="space-y-1.5">
                <div className="text-[11px] font-semibold uppercase tracking-wide text-neutral-400 flex items-center gap-1.5">
                  <SwatchBook className="w-3.5 h-3.5" /> Swatches
                </div>
                <div className="grid grid-cols-6 gap-1.5">
                  {snapshot.swatches.slice(0, 24).map((sw) => (
                    <div
                      key={sw.id}
                      title={`${sw.name} (${sw.color})`}
                      className="h-7 rounded border border-white/15"
                      style={{ backgroundColor: sw.color }}
                    />
                  ))}
                </div>
              </section>
            )}
          </>
        )}
      </main>
    </div>
  );
};
