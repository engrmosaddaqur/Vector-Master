import React, { useEffect, useState } from 'react';
import {
  Download,
  LayoutGrid,
  Monitor,
  PanelBottom,
  PanelLeft,
  PanelRight,
  PanelTop,
  PictureInPicture2,
  Pin,
  PinOff,
  RotateCcw,
  Save,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { CustomWorkspacePreset, PanelId } from '../engine/types';
import { useRef } from 'react';
import { DockSide } from '../engine/dockLayoutSchema';
import { detectDisplayEnvironment } from '../storage/virtualFileSystem';
import { openPanelPopoutWindow } from '../platform/popoutWindow';
import { useFocusTrap } from '../hooks/useFocusTrap';
import { PWAInstallButton } from './PWAInstallButton';

export interface SavedWindowBounds {
  width: number;
  height: number;
  screenX: number;
  screenY: number;
  devicePixelRatio: number;
  updatedAt: string;
}

const WINDOW_BOUNDS_KEY = 'vm_window_bounds_v1';

export function saveWindowBoundsSnapshot(): SavedWindowBounds | null {
  if (typeof window === 'undefined') return null;
  const info = detectDisplayEnvironment();
  const snap: SavedWindowBounds = {
    width: info.viewportWidth,
    height: info.viewportHeight,
    screenX: info.screenLeft,
    screenY: info.screenTop,
    devicePixelRatio: info.devicePixelRatio,
    updatedAt: new Date().toISOString(),
  };
  try {
    window.localStorage.setItem(WINDOW_BOUNDS_KEY, JSON.stringify(snap));
  } catch {
    // ignore storage errors
  }
  return snap;
}

export function loadWindowBoundsSnapshot(): SavedWindowBounds | null {
  try {
    if (typeof window === 'undefined') return null;
    const raw = window.localStorage.getItem(WINDOW_BOUNDS_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as SavedWindowBounds;
  } catch {
    return null;
  }
}

export interface WorkspaceWindowManagerModalProps {
  open: boolean;
  onClose: () => void;
  activePanelId: PanelId;
  customWorkspaces: CustomWorkspacePreset[];
  onSaveCustomWorkspace: (name: string) => void;
  onApplyCustomWorkspace: (id: string) => void;
  onDeleteCustomWorkspace: (id: string) => void;
  onApplyPresetWorkspace: (preset: 'essentials' | 'illustration' | 'typography' | 'printing') => void;
  onResetWorkspace: () => void;
  onMoveActivePanelToZone: (zone: DockSide | 'float') => void;
  onSetAllDocksPinned: (pinned: boolean) => void;
  onSetAllDocksCollapsed: (collapsed: boolean) => void;
  onExportLayoutsJson: () => void;
  onImportLayoutsJson: (raw: string) => void;
  onOpenShortcutManager?: () => void;
  onNotify?: (message: string, variant?: 'info' | 'success' | 'warning') => void;
}

export const WorkspaceWindowManagerModal: React.FC<WorkspaceWindowManagerModalProps> = ({
  open,
  onClose,
  activePanelId,
  customWorkspaces,
  onSaveCustomWorkspace,
  onApplyCustomWorkspace,
  onDeleteCustomWorkspace,
  onApplyPresetWorkspace,
  onResetWorkspace,
  onMoveActivePanelToZone,
  onSetAllDocksPinned,
  onSetAllDocksCollapsed,
  onExportLayoutsJson,
  onImportLayoutsJson,
  onOpenShortcutManager,
  onNotify,
}) => {
  const dialogRef = useRef<HTMLDivElement | null>(null);
  useFocusTrap(dialogRef, open, onClose);
  const [newName, setNewName] = useState('');
  const [display, setDisplay] = useState(() => detectDisplayEnvironment());
  const [savedBounds, setSavedBounds] = useState<SavedWindowBounds | null>(() => loadWindowBoundsSnapshot());
  const [importError, setImportError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setDisplay(detectDisplayEnvironment());
    setSavedBounds(loadWindowBoundsSnapshot());
    setNewName(`Workspace ${customWorkspaces.length + 1}`);
    setImportError(null);
    const onResize = () => setDisplay(detectDisplayEnvironment());
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [open, customWorkspaces.length]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="vm-wm-title"
      className="fixed inset-0 z-[140] flex items-center justify-center bg-black/60 backdrop-blur-[2px] p-3"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[680px] max-h-[86vh] rounded-xl border border-[var(--vm-border)] bg-[var(--vm-bg-panel)] text-[var(--vm-text-primary)] shadow-2xl overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="h-11 px-4 bg-[var(--vm-bg-app)] border-b border-[var(--vm-border)] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <Monitor className="w-4 h-4 text-sky-400" />
            <h2 id="vm-wm-title" className="text-sm font-semibold">
              Workspace, Window &amp; Display Manager
            </h2>
          </div>
          <button
            type="button"
            aria-label="Close window manager"
            onClick={onClose}
            className="w-7 h-7 flex items-center justify-center rounded-md text-[var(--vm-text-secondary)] hover:bg-[var(--vm-bg-elevated)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-4 overflow-y-auto text-xs">
          {/* Display & Multi-Monitor Diagnostics */}
          <section className="rounded-lg border border-[var(--vm-border)] bg-[var(--vm-bg-app)]/60 p-3 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="font-semibold flex items-center gap-1.5">
                <Monitor className="w-3.5 h-3.5 text-sky-400" />
                <span>Display &amp; Window State</span>
              </span>
              <button
                type="button"
                onClick={() => setSavedBounds(saveWindowBoundsSnapshot())}
                className="h-6 px-2.5 rounded border border-[var(--vm-border)] bg-[var(--vm-bg-panel)] hover:bg-[var(--vm-bg-elevated)] text-[11px] flex items-center gap-1"
              >
                <Save className="w-3 h-3 text-sky-400" />
                <span>Remember Bounds</span>
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
              <div className="p-2 rounded border border-[var(--vm-border)] bg-[var(--vm-bg-panel)]">
                <div className="text-[10px] text-[var(--vm-text-muted)]">Viewport</div>
                <div className="font-mono font-semibold">{display.viewportWidth}×{display.viewportHeight}</div>
              </div>
              <div className="p-2 rounded border border-[var(--vm-border)] bg-[var(--vm-bg-panel)]">
                <div className="text-[10px] text-[var(--vm-text-muted)]">Monitor</div>
                <div className="font-mono font-semibold">{display.screenWidth}×{display.screenHeight}</div>
              </div>
              <div className="p-2 rounded border border-[var(--vm-border)] bg-[var(--vm-bg-panel)]">
                <div className="text-[10px] text-[var(--vm-text-muted)]">DPI Scale</div>
                <div className="font-mono font-semibold">{display.devicePixelRatio.toFixed(2)}×</div>
              </div>
              <div className="p-2 rounded border border-[var(--vm-border)] bg-[var(--vm-bg-panel)]">
                <div className="text-[10px] text-[var(--vm-text-muted)]">Topology</div>
                <div className="font-semibold">{display.isExtendedScreen ? 'Multi-Monitor' : 'Single Display'}</div>
              </div>
            </div>
            {savedBounds && (
              <div className="text-[10.5px] text-[var(--vm-text-muted)]">
                Last saved window state: <span className="font-mono text-[var(--vm-text-secondary)]">{savedBounds.width}×{savedBounds.height}</span> at ({savedBounds.screenX}, {savedBounds.screenY}) · {savedBounds.devicePixelRatio.toFixed(2)}× DPR
              </div>
            )}
          </section>

          {/* Panel Docking & Arrangement */}
          <section className="rounded-lg border border-[var(--vm-border)] bg-[var(--vm-bg-app)]/60 p-3 space-y-2.5">
            <div className="font-semibold flex items-center gap-1.5">
              <LayoutGrid className="w-3.5 h-3.5 text-indigo-400" />
              <span>Dock Active Panel ({activePanelId}) &amp; Groups</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <button type="button" onClick={() => onMoveActivePanelToZone('left')} className="h-7 px-2.5 rounded border border-[var(--vm-border)] bg-[var(--vm-bg-panel)] hover:bg-[var(--vm-bg-elevated)] inline-flex items-center gap-1">
                <PanelLeft className="w-3.5 h-3.5" /> Left
              </button>
              <button type="button" onClick={() => onMoveActivePanelToZone('right')} className="h-7 px-2.5 rounded border border-[var(--vm-border)] bg-[var(--vm-bg-panel)] hover:bg-[var(--vm-bg-elevated)] inline-flex items-center gap-1">
                <PanelRight className="w-3.5 h-3.5" /> Right
              </button>
              <button type="button" onClick={() => onMoveActivePanelToZone('top')} className="h-7 px-2.5 rounded border border-[var(--vm-border)] bg-[var(--vm-bg-panel)] hover:bg-[var(--vm-bg-elevated)] inline-flex items-center gap-1">
                <PanelTop className="w-3.5 h-3.5" /> Top
              </button>
              <button type="button" onClick={() => onMoveActivePanelToZone('bottom')} className="h-7 px-2.5 rounded border border-[var(--vm-border)] bg-[var(--vm-bg-panel)] hover:bg-[var(--vm-bg-elevated)] inline-flex items-center gap-1">
                <PanelBottom className="w-3.5 h-3.5" /> Bottom
              </button>
              <button type="button" onClick={() => onMoveActivePanelToZone('float')} className="h-7 px-2.5 rounded border border-sky-500/40 bg-sky-500/10 hover:bg-sky-500/20 text-sky-300 inline-flex items-center gap-1">
                <PictureInPicture2 className="w-3.5 h-3.5" /> Detach Floating
              </button>
              <button
                type="button"
                onClick={() => {
                  void openPanelPopoutWindow(activePanelId, () => onMoveActivePanelToZone('float')).then((res) => {
                    onNotify?.(res.message, 'info');
                  });
                }}
                className="h-7 px-2.5 rounded border border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-300 inline-flex items-center gap-1"
              >
                <Monitor className="w-3.5 h-3.5" /> Pop Out Window
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5 pt-1 border-t border-[var(--vm-border)]/60">
              <button type="button" onClick={() => onSetAllDocksPinned(true)} className="h-7 px-2.5 rounded border border-[var(--vm-border)] bg-[var(--vm-bg-panel)] hover:bg-[var(--vm-bg-elevated)] inline-flex items-center gap-1">
                <Pin className="w-3 h-3" /> Pin All
              </button>
              <button type="button" onClick={() => onSetAllDocksPinned(false)} className="h-7 px-2.5 rounded border border-[var(--vm-border)] bg-[var(--vm-bg-panel)] hover:bg-[var(--vm-bg-elevated)] inline-flex items-center gap-1">
                <PinOff className="w-3 h-3" /> Auto-Hide All
              </button>
              <button type="button" onClick={() => onSetAllDocksCollapsed(false)} className="h-7 px-2.5 rounded border border-[var(--vm-border)] bg-[var(--vm-bg-panel)] hover:bg-[var(--vm-bg-elevated)]">
                Expand All
              </button>
              <button type="button" onClick={() => onSetAllDocksCollapsed(true)} className="h-7 px-2.5 rounded border border-[var(--vm-border)] bg-[var(--vm-bg-panel)] hover:bg-[var(--vm-bg-elevated)]">
                Collapse All
              </button>
            </div>
          </section>

          {/* Built-in Presets */}
          <section className="space-y-2">
            <div className="font-semibold">Workspace Presets</div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {(['essentials', 'illustration', 'typography', 'printing'] as const).map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => {
                    onApplyPresetWorkspace(preset);
                    onClose();
                  }}
                  className="h-9 px-3 rounded-md border border-[var(--vm-border)] bg-[var(--vm-bg-app)] hover:border-sky-500/60 hover:bg-sky-500/10 capitalize font-medium"
                >
                  {preset}
                </button>
              ))}
            </div>
          </section>

          {/* Custom Saved Layouts */}
          <section className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold">Saved Custom Layouts ({customWorkspaces.length})</span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={onExportLayoutsJson}
                  className="h-6 px-2 rounded border border-[var(--vm-border)] bg-[var(--vm-bg-app)] hover:bg-[var(--vm-bg-elevated)] text-[10.5px] inline-flex items-center gap-1"
                >
                  <Download className="w-3 h-3" /> Export JSON
                </button>
                <label className="h-6 px-2 rounded border border-[var(--vm-border)] bg-[var(--vm-bg-app)] hover:bg-[var(--vm-bg-elevated)] text-[10.5px] inline-flex items-center gap-1 cursor-pointer">
                  <Upload className="w-3 h-3" /> Import JSON
                  <input
                    type="file"
                    accept=".json"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      void f.text().then((txt) => {
                        try {
                          onImportLayoutsJson(txt);
                          setImportError(null);
                        } catch (err) {
                          setImportError(err instanceof Error ? err.message : 'Invalid layout JSON');
                        }
                      });
                      e.target.value = '';
                    }}
                  />
                </label>
              </div>
            </div>
            {importError && <div className="text-[11px] text-rose-400">{importError}</div>}

            <div className="flex gap-2">
              <input
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Custom layout name..."
                className="flex-1 h-8 px-2.5 rounded-md border border-[var(--vm-border)] bg-[var(--vm-bg-app)] text-xs outline-none focus:border-sky-500"
              />
              <button
                type="button"
                onClick={() => {
                  const trimmed = newName.trim();
                  if (!trimmed) return;
                  onSaveCustomWorkspace(trimmed);
                  setNewName(`Workspace ${customWorkspaces.length + 2}`);
                }}
                className="h-8 px-3.5 rounded-md bg-sky-600 hover:bg-sky-500 text-white font-medium inline-flex items-center gap-1.5"
              >
                <Save className="w-3.5 h-3.5" /> Save Current
              </button>
            </div>

            {customWorkspaces.length > 0 && (
              <div className="space-y-1 max-h-36 overflow-y-auto">
                {customWorkspaces.map((cw) => (
                  <div
                    key={cw.id}
                    className="px-3 py-1.5 rounded-md border border-[var(--vm-border)] bg-[var(--vm-bg-app)] flex items-center justify-between gap-2"
                  >
                    <span className="truncate font-medium">{cw.name}</span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          onApplyCustomWorkspace(cw.id);
                          onClose();
                        }}
                        className="h-6 px-2.5 rounded bg-sky-500/20 text-sky-300 hover:bg-sky-500/30 text-[11px]"
                      >
                        Apply
                      </button>
                      <button
                        type="button"
                        aria-label={`Delete ${cw.name}`}
                        onClick={() => onDeleteCustomWorkspace(cw.id)}
                        className="p-1 rounded text-[var(--vm-text-muted)] hover:text-rose-400"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        <div className="px-4 py-3 bg-[var(--vm-bg-app)] border-t border-[var(--vm-border)] flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onResetWorkspace();
                onClose();
              }}
              className="h-8 px-3 rounded-md border border-[var(--vm-border)] bg-[var(--vm-bg-panel)] hover:bg-[var(--vm-bg-elevated)] text-xs inline-flex items-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Reset to Default Workspace
            </button>
            {onOpenShortcutManager && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenShortcutManager();
                }}
                className="h-8 px-3 rounded-md border border-[var(--vm-border)] bg-[var(--vm-bg-panel)] hover:bg-[var(--vm-bg-elevated)] text-xs"
              >
                Keyboard Shortcuts…
              </button>
            )}
            <PWAInstallButton />
          </div>
          <button
            type="button"
            onClick={onClose}
            className="h-8 px-4 rounded-md bg-sky-600 hover:bg-sky-500 text-xs font-medium text-white"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
