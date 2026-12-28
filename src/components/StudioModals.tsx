import React, { useEffect, useRef, useState } from 'react';
import { RotateCcw, X } from 'lucide-react';
import { useFocusTrap } from '../hooks/useFocusTrap';
import {
  SHORTCUT_DEFINITIONS,
  eventToShortcutString,
  getShortcutKeyForBinding,
  normalizeShortcutString,
} from '../engine/shortcutRegistry';
import { EDITING_MODES } from '../engine/menuRegistry';
import { EditingMode, EditorPreferences, UnitType, VectorDocument, WorkspaceMode } from '../engine/types';
import { GRID_SPACING_PRESETS } from '../presets/presetsData';

export type StudioModalType =
  | null
  | 'doc-setup'
  | 'preferences'
  | 'shortcuts'
  | 'docs'
  | 'tutorial'
  | 'about'
  | 'save-workspace'
  | 'find-replace'
  | 'color-settings'
  | 'raster-effects'
  | 'editing-modes'
  | 'diagnostics';

interface StudioModalsProps {
  modal: StudioModalType;
  onClose: () => void;
  doc: VectorDocument;
  onCommitDoc: (updater: (draft: VectorDocument) => void, label?: string) => void;
  preferences: EditorPreferences;
  setPreferences: React.Dispatch<React.SetStateAction<EditorPreferences>>;
  onSaveCustomWorkspace?: (name: string) => void;
  onDeleteCustomWorkspace?: (id: string) => void;
  activeEditingMode?: EditingMode;
  onChangeEditingMode?: (mode: EditingMode) => void;
  onStatusMessage?: (msg: string) => void;
}

export const StudioModals: React.FC<StudioModalsProps> = ({
  modal,
  onClose,
  doc,
  onCommitDoc,
  preferences,
  setPreferences,
  onSaveCustomWorkspace,
  onDeleteCustomWorkspace,
  activeEditingMode = 'vector',
  onChangeEditingMode,
  onStatusMessage,
}) => {
  const [recordingId, setRecordingId] = useState<string | null>(null);
  const [workspaceName, setWorkspaceName] = useState('');
  const [findQuery, setFindQuery] = useState('');
  const [replaceQuery, setReplaceQuery] = useState('');
  const [findMatchCase, setFindMatchCase] = useState(false);
  const [findScope, setFindScope] = useState<'text' | 'names' | 'both'>('both');
  const [findFeedback, setFindFeedback] = useState<string | null>(null);
  const [diagCopied, setDiagCopied] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  useFocusTrap(dialogRef, Boolean(modal) && !recordingId, onClose);

  useEffect(() => {
    if (modal !== 'shortcuts') setRecordingId(null);
    if (modal === 'save-workspace') {
      setWorkspaceName(`Custom Layout ${(preferences.customWorkspaces?.length ?? 0) + 1}`);
    }
  }, [modal, preferences.customWorkspaces?.length]);

  useEffect(() => {
    if (!recordingId || modal !== 'shortcuts') return;
    const onKey = (e: KeyboardEvent) => {
      if (['Shift', 'Control', 'Alt', 'Meta'].includes(e.key)) return;
      e.preventDefault();
      e.stopPropagation();
      if (e.key === 'Escape') {
        setRecordingId(null);
        return;
      }
      const nextKey = normalizeShortcutString(eventToShortcutString(e.key, e.shiftKey));
      if (!nextKey) return;
      setPreferences((prev) => {
        const nextMap: Record<string, string> = { ...(prev.customShortcuts ?? {}) };
        for (const [k, v] of Object.entries(nextMap)) {
          if (k !== recordingId && normalizeShortcutString(v) === nextKey) {
            delete nextMap[k];
          }
        }
        nextMap[recordingId] = nextKey;
        return { ...prev, customShortcuts: nextMap };
      });
      setRecordingId(null);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [modal, recordingId, setPreferences]);

  if (!modal) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Studio Dialog"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        className="w-full max-w-lg max-h-[85vh] overflow-y-auto rounded-2xl bg-[var(--vm-bg-panel)] border border-[var(--vm-border)] shadow-2xl p-5 space-y-4 text-xs"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[var(--vm-border)] pb-3">
          <h3 className="font-display text-sm font-bold text-[var(--vm-text-primary)]">
            {modal === 'doc-setup' && 'Document Setup'}
            {modal === 'preferences' && 'VECTOR MASTER Preferences'}
            {modal === 'shortcuts' && 'Keyboard Shortcuts (Click Key to Remap)'}
            {modal === 'docs' && 'Documentation & Feature Guide'}
            {modal === 'tutorial' && 'Beginner Quick-Start Tutorial'}
            {modal === 'about' && 'About VECTOR MASTER'}
            {modal === 'save-workspace' && 'Save Custom Workspace'}
            {modal === 'find-replace' && 'Find and Replace'}
            {modal === 'color-settings' && 'Color Settings'}
            {modal === 'raster-effects' && 'Document Raster Effects Settings'}
            {modal === 'editing-modes' && 'Editing Modes Overview'}
            {modal === 'diagnostics' && 'Diagnostic & Build Info'}
          </h3>
          <button type="button" onClick={onClose} className="p-1 rounded hover:bg-[var(--vm-bg-elevated)]">
            <X className="w-4 h-4" />
          </button>
        </div>

        {modal === 'doc-setup' && (
          <div className="space-y-3">
            <label className="block space-y-1">
              <span className="text-[var(--vm-text-muted)]">Document Title</span>
              <input
                type="text"
                value={doc.name}
                onChange={(e) => onCommitDoc((d) => { d.name = e.target.value; }, 'Rename Document')}
                className="w-full px-2.5 py-1.5 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)]"
              />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="text-[var(--vm-text-muted)]">Units</span>
                <select
                  value={doc.units}
                  onChange={(e) => onCommitDoc((d) => { d.units = e.target.value as UnitType; }, 'Change Units')}
                  className="w-full px-2 py-1.5 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)]"
                >
                  <option value="px">Pixels (px)</option>
                  <option value="mm">Millimeters (mm)</option>
                  <option value="in">Inches (in)</option>
                  <option value="pt">Points (pt)</option>
                </select>
              </label>
              <label className="space-y-1">
                <span className="text-[var(--vm-text-muted)]">Color Mode</span>
                <select
                  value={doc.colorMode}
                  onChange={(e) => onCommitDoc((d) => { d.colorMode = e.target.value as 'RGB' | 'CMYK'; }, 'Change Color Mode')}
                  className="w-full px-2 py-1.5 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)]"
                >
                  <option value="RGB">RGB</option>
                  <option value="CMYK">CMYK</option>
                </select>
              </label>
              <label className="space-y-1">
                <span className="text-[var(--vm-text-muted)]">Raster Export PPI</span>
                <input
                  type="number"
                  value={doc.resolution}
                  onChange={(e) => onCommitDoc((d) => { d.resolution = Math.max(72, Number(e.target.value) || 300); }, 'Set Resolution')}
                  className="w-full px-2 py-1.5 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] font-mono-tabular"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[var(--vm-text-muted)]">Bleed (px)</span>
                <input
                  type="number"
                  min={0}
                  value={doc.bleed}
                  onChange={(e) => onCommitDoc((d) => { d.bleed = Math.max(0, Number(e.target.value) || 0); }, 'Set Bleed')}
                  className="w-full px-2 py-1.5 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] font-mono-tabular"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[var(--vm-text-muted)]">Grid Spacing (px)</span>
                <input
                  type="number"
                  min={4}
                  max={200}
                  value={doc.gridSize}
                  onChange={(e) =>
                    onCommitDoc((d) => {
                      d.gridSize = Math.max(4, Math.min(200, Number(e.target.value) || 20));
                    }, 'Set Grid Spacing')
                  }
                  className="w-full px-2 py-1.5 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] font-mono-tabular"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[var(--vm-text-muted)]">Grid Subdivisions</span>
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={doc.gridSubdivisions}
                  onChange={(e) =>
                    onCommitDoc((d) => {
                      d.gridSubdivisions = Math.max(1, Math.min(10, Number(e.target.value) || 4));
                    }, 'Set Grid Subdivisions')
                  }
                  className="w-full px-2 py-1.5 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] font-mono-tabular"
                />
              </label>
            </div>
            <div className="flex items-center gap-1.5 pt-1">
              <span className="text-[11px] text-[var(--vm-text-muted)]">Grid Presets:</span>
              {GRID_SPACING_PRESETS.map((sz) => (
                <button
                  key={sz}
                  type="button"
                  onClick={() =>
                    onCommitDoc((d) => {
                      d.gridSize = sz;
                    }, `Grid ${sz}px`)
                  }
                  className={`px-2 py-0.5 rounded border text-[11px] font-mono-tabular ${
                    doc.gridSize === sz
                      ? 'bg-sky-500/20 border-sky-400 text-sky-300'
                      : 'bg-[var(--vm-bg-elevated)] border-[var(--vm-border)] hover:border-sky-500'
                  }`}
                >
                  {sz}px
                </button>
              ))}
            </div>
          </div>
        )}

        {modal === 'preferences' && (
          <div className="space-y-3">
            <div className="flex flex-wrap gap-1 border-b border-[var(--vm-border-subtle)] pb-2">
              {(
                [
                  ['general', 'General'],
                  ['selection', 'Selection & Anchor'],
                  ['type', 'Type'],
                  ['units', 'Units'],
                  ['guides', 'Guides & Grid'],
                  ['plugins', 'Plugins & Scratch'],
                ] as const
              ).map(([secId, label]) => (
                <button
                  key={secId}
                  type="button"
                  onClick={() => setPreferences((p) => ({ ...p, prefsSection: secId }))}
                  className={`px-2 py-1 rounded text-[11px] font-medium border transition-colors ${
                    (preferences.prefsSection ?? 'general') === secId
                      ? 'bg-sky-500/20 border-sky-500/50 text-sky-300'
                      : 'bg-[var(--vm-bg-elevated)] border-[var(--vm-border)] text-[var(--vm-text-secondary)] hover:text-[var(--vm-text-primary)]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            {(preferences.prefsSection ?? 'general') === 'general' && (
              <div className="space-y-3">
                <label className="flex items-center justify-between">
                  <span>Theme</span>
                  <select
                    value={preferences.theme}
                    onChange={(e) => setPreferences((p) => ({ ...p, theme: e.target.value as 'dark' | 'light' }))}
                    className="px-2.5 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)]"
                  >
                    <option value="dark">Dark Studio</option>
                    <option value="light">Light Paper</option>
                  </select>
                </label>
                <label className="flex items-center justify-between">
                  <span>Workspace Mode</span>
                  <select
                    value={preferences.workspaceMode}
                    onChange={(e) => setPreferences((p) => ({ ...p, workspaceMode: e.target.value as WorkspaceMode }))}
                    className="px-2.5 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)]"
                  >
                    <option value="beginner">Beginner</option>
                    <option value="standard">Standard</option>
                    <option value="professional">Professional</option>
                  </select>
                </label>
                <label className="flex items-center justify-between">
                  <span>Auto-Save Interval (seconds)</span>
                  <input
                    type="number"
                    min={5}
                    max={300}
                    value={preferences.autoSaveIntervalSec}
                    onChange={(e) => setPreferences((p) => ({ ...p, autoSaveIntervalSec: Math.max(5, Number(e.target.value) || 15) }))}
                    className="w-20 px-2 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] text-right font-mono-tabular"
                  />
                </label>
                <label className="flex items-center justify-between">
                  <span>Arrow Key Nudge Step (px)</span>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={preferences.nudgeStep}
                    onChange={(e) => setPreferences((p) => ({ ...p, nudgeStep: Math.max(1, Number(e.target.value) || 1) }))}
                    className="w-20 px-2 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] text-right font-mono-tabular"
                  />
                </label>
              </div>
            )}
            {preferences.prefsSection === 'selection' && (
              <div className="space-y-2.5 text-[var(--vm-text-secondary)]">
                <p>Selection tolerance and anchor display automatically scale for Desktop mouse precision and Android touch targets.</p>
                <label className="flex items-center justify-between">
                  <span>Keyboard Nudge Step (px)</span>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={preferences.nudgeStep}
                    onChange={(e) => setPreferences((p) => ({ ...p, nudgeStep: Math.max(1, Number(e.target.value) || 1) }))}
                    className="w-20 px-2 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] text-right font-mono-tabular"
                  />
                </label>
              </div>
            )}
            {preferences.prefsSection === 'type' && (
              <div className="space-y-2 text-[var(--vm-text-secondary)]">
                <p>Bilingual HarfBuzz WASM OpenType shaping is enabled for both English and Bengali (বাংলা) conjunct rendering and vector outlining.</p>
                <p className="text-[11px] text-[var(--vm-text-muted)]">Tip: Switch Editing Mode to <strong>Type</strong> in the Menu Bar to highlight all typography commands.</p>
              </div>
            )}
            {preferences.prefsSection === 'units' && (
              <label className="flex items-center justify-between">
                <span>Default Document Units</span>
                <select
                  value={preferences.defaultUnits}
                  onChange={(e) => setPreferences((p) => ({ ...p, defaultUnits: e.target.value as UnitType }))}
                  className="px-2.5 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)]"
                >
                  <option value="px">Pixels (px)</option>
                  <option value="pt">Points (pt)</option>
                  <option value="mm">Millimeters (mm)</option>
                  <option value="cm">Centimeters (cm)</option>
                  <option value="in">Inches (in)</option>
                </select>
              </label>
            )}
            {preferences.prefsSection === 'guides' && (
              <label className="flex items-center justify-between">
                <span>Default Grid Spacing (px)</span>
                <select
                  value={doc.gridSize}
                  onChange={(e) => onCommitDoc((d) => { d.gridSize = Number(e.target.value); }, 'Grid Spacing')}
                  className="px-2.5 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)]"
                >
                  {GRID_SPACING_PRESETS.map((g) => (
                    <option key={g} value={g}>{g} px</option>
                  ))}
                </select>
              </label>
            )}
            {preferences.prefsSection === 'plugins' && (
              <div className="space-y-2 text-[var(--vm-text-secondary)]">
                <div>Primary Scratch &amp; Storage: <strong className="text-[var(--vm-text-primary)]">IndexedDB (Offline-First)</strong></div>
                <div>Backup Auto-Save Interval: <strong className="text-[var(--vm-text-primary)]">{preferences.autoSaveIntervalSec}s</strong></div>
                <div className="text-[11px] text-[var(--vm-text-muted)]">Built-in engines active: Shape Builder, Pathfinder Boolean, HarfBuzz WASM, Vector QR, Image Trace, PDF/X-4 &amp; DXF Export.</div>
              </div>
            )}
          </div>
        )}

        {modal === 'shortcuts' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--vm-text-muted)]">
              <span>Click any shortcut key badge and press a key (or Shift+Key) to customize. Esc cancels.</span>
              <button
                type="button"
                onClick={() => setPreferences((p) => ({ ...p, customShortcuts: {} }))}
                className="px-2 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] hover:border-sky-500 text-[11px] text-[var(--vm-text-primary)] flex items-center gap-1 shrink-0"
              >
                <RotateCcw className="w-3 h-3" />
                Reset Defaults
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-1 max-h-[55vh] overflow-y-auto pr-1">
              {SHORTCUT_DEFINITIONS.map((def) => {
                const activeKey = getShortcutKeyForBinding(def.id, preferences.customShortcuts);
                const isCustom = Boolean(preferences.customShortcuts?.[def.id]);
                const isRecording = recordingId === def.id;
                return (
                  <div key={def.id} className="flex items-center justify-between py-1 border-b border-[var(--vm-border-subtle)] gap-2">
                    <span className="text-[var(--vm-text-secondary)] truncate">{def.label}</span>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => setRecordingId(isRecording ? null : def.id)}
                        className={`px-2 py-0.5 rounded font-mono-tabular font-semibold text-[11px] border ${
                          isRecording
                            ? 'bg-amber-500/20 border-amber-400 text-amber-300 animate-pulse'
                            : isCustom
                              ? 'bg-sky-500/20 border-sky-400 text-sky-300'
                              : 'bg-[var(--vm-bg-elevated)] border-[var(--vm-border)] text-sky-400 hover:border-sky-500'
                        }`}
                      >
                        {isRecording ? 'Press key...' : activeKey}
                      </button>
                      {isCustom && (
                        <button
                          type="button"
                          title={`Reset to ${def.defaultKey}`}
                          onClick={() =>
                            setPreferences((p) => {
                              const nextMap = { ...(p.customShortcuts ?? {}) };
                              delete nextMap[def.id];
                              return { ...p, customShortcuts: nextMap };
                            })
                          }
                          className="p-0.5 text-[var(--vm-text-muted)] hover:text-rose-400"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {modal === 'save-workspace' && (
          <div className="space-y-3">
            <label className="block space-y-1">
              <span className="text-[var(--vm-text-muted)]">Workspace Name</span>
              <input
                type="text"
                value={workspaceName}
                onChange={(e) => setWorkspaceName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && workspaceName.trim()) {
                    onSaveCustomWorkspace?.(workspaceName.trim());
                    onClose();
                  }
                }}
                placeholder="e.g. Packaging & Print"
                className="w-full px-2.5 py-1.5 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] focus:outline-none focus:border-sky-500"
              />
            </label>
            {(preferences.customWorkspaces?.length ?? 0) > 0 && (
              <div className="space-y-1">
                <span className="text-[11px] text-[var(--vm-text-muted)]">Saved Custom Workspaces</span>
                <div className="space-y-1 max-h-32 overflow-y-auto">
                  {preferences.customWorkspaces?.map((cw) => (
                    <div key={cw.id} className="flex items-center justify-between px-2 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)]">
                      <span className="truncate">{cw.name}</span>
                      <button
                        type="button"
                        onClick={() => onDeleteCustomWorkspace?.(cw.id)}
                        className="text-rose-400 hover:text-rose-300 text-[11px]"
                      >
                        Delete
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
            <div className="flex justify-end gap-2 pt-2 border-t border-[var(--vm-border-subtle)]">
              <button
                type="button"
                onClick={onClose}
                className="px-3 py-1.5 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!workspaceName.trim()}
                onClick={() => {
                  if (!workspaceName.trim()) return;
                  onSaveCustomWorkspace?.(workspaceName.trim());
                  onClose();
                }}
                className="px-3 py-1.5 rounded bg-sky-600 hover:bg-sky-500 disabled:opacity-45 text-white font-medium"
              >
                Save Workspace
              </button>
            </div>
          </div>
        )}

        {modal === 'tutorial' && (
          <ol className="space-y-2.5 list-decimal pl-4 text-[var(--vm-text-secondary)] leading-relaxed">
            <li><strong className="text-[var(--vm-text-primary)]">Pick a Template or Shape:</strong> Open <em>Templates &amp; Presets</em> to load a ready-made Logo, Business Card, Poster, or Social graphic.</li>
            <li><strong className="text-[var(--vm-text-primary)]">Customize Colors in One Click:</strong> Open the <em>Assets &amp; Shapes</em> or <em>Swatches</em> panel and click any Color Palette or Gradient Preset.</li>
            <li><strong className="text-[var(--vm-text-primary)]">Edit Text (English &amp; বাংলা):</strong> Double-click any text on the canvas to type in English or Bengali Unicode.</li>
            <li><strong className="text-[var(--vm-text-primary)]">Refine Vector Paths:</strong> Switch to the <em>Direct Selection (A)</em> tool to drag anchor points and Bezier curve handles, or use <em>Pathfinder</em> to Unite and Subtract shapes.</li>
            <li><strong className="text-[var(--vm-text-primary)]">Export Anywhere:</strong> Use <em>File → Export</em> to save SVG, Print PDF, PNG, JPG, DXF, or editable <code>.vmp</code> project files.</li>
          </ol>
        )}

        {modal === 'docs' && (
          <div className="space-y-2 text-[var(--vm-text-secondary)] leading-relaxed">
            <p><strong className="text-[var(--vm-text-primary)]">Core Engine:</strong> Non-destructive SVG vector object model supporting rectangles, ellipses, polygons, stars, cubic Bezier paths, compound paths, groups, clipping masks, raster images, and bilingual typography.</p>
            <p><strong className="text-[var(--vm-text-primary)]">Native Project Format (.vmp):</strong> Versioned JSON document archive preserving all artboards, layers, gradients, guides, and vector anchor coordinates locally via IndexedDB.</p>
            <p><strong className="text-[var(--vm-text-primary)]">Cross-Platform:</strong> Shared core runs natively in Windows Desktop (Electron EXE) and Android Phone/Tablet (Capacitor APK) with adaptive touch layouts.</p>
          </div>
        )}

        {modal === 'about' && (
          <div className="space-y-3 text-center py-2">
            <div className="w-16 h-16 mx-auto rounded-2xl overflow-hidden flex items-center justify-center drop-shadow-lg">
              <img
                src="./icons/icon-512.png"
                alt="VECTOR MASTER"
                className="w-full h-full object-contain"
                draggable={false}
              />
            </div>
            <div>
              <div className="font-display text-lg font-bold text-[var(--vm-text-primary)]">VECTOR MASTER</div>
              <div className="text-xs text-sky-400">Create. Design. Illustrate.</div>
            </div>
            <div className="text-xs text-[var(--vm-text-secondary)] space-y-1">
              <div>Version 1.0 · Developed by Mosaddaq</div>
              <div>Original Professional Vector Graphics &amp; Illustration Software</div>
            </div>
          </div>
        )}

        {modal === 'find-replace' && (() => {
          const needle = findQuery;
          const makeMatcher = (src: string) => {
            if (!needle) return false;
            return findMatchCase ? src.includes(needle) : src.toLowerCase().includes(needle.toLowerCase());
          };
          const replaceStr = (src: string) => {
            if (!needle) return src;
            const escaped = needle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            return src.replace(new RegExp(escaped, findMatchCase ? 'g' : 'gi'), replaceQuery);
          };
          const objMatches = Object.values(doc.objects).filter(
            (o) =>
              ((findScope === 'text' || findScope === 'both') && o.type === 'text' && makeMatcher(o.text ?? '')) ||
              ((findScope === 'names' || findScope === 'both') && makeMatcher(o.name))
          );
          const layerMatches =
            findScope === 'names' || findScope === 'both' ? doc.layers.filter((l) => makeMatcher(l.name)) : [];
          const totalMatches = objMatches.length + layerMatches.length;

          return (
            <div className="space-y-3">
              <label className="block space-y-1">
                <span className="text-[var(--vm-text-muted)]">Find</span>
                <input
                  type="text"
                  autoFocus
                  value={findQuery}
                  onChange={(e) => {
                    setFindQuery(e.target.value);
                    setFindFeedback(null);
                  }}
                  placeholder="Search text content or object/layer names..."
                  className="w-full px-2.5 py-1.5 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] focus:outline-none focus:border-sky-500"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[var(--vm-text-muted)]">Replace With</span>
                <input
                  type="text"
                  value={replaceQuery}
                  onChange={(e) => {
                    setReplaceQuery(e.target.value);
                    setFindFeedback(null);
                  }}
                  placeholder="Replacement text..."
                  className="w-full px-2.5 py-1.5 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] focus:outline-none focus:border-sky-500"
                />
              </label>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <select
                    value={findScope}
                    onChange={(e) => setFindScope(e.target.value as 'text' | 'names' | 'both')}
                    className="px-2 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] text-[11px]"
                  >
                    <option value="both">Text &amp; Names</option>
                    <option value="text">Text Objects Only</option>
                    <option value="names">Object &amp; Layer Labels</option>
                  </select>
                  <label className="flex items-center gap-1.5 cursor-pointer text-[11px]">
                    <input
                      type="checkbox"
                      checked={findMatchCase}
                      onChange={(e) => setFindMatchCase(e.target.checked)}
                    />
                    <span>Match Case</span>
                  </label>
                </div>
                <span className="text-[11px] font-mono-tabular text-sky-400">
                  {findQuery ? `${totalMatches} match${totalMatches === 1 ? '' : 'es'}` : 'Enter query'}
                </span>
              </div>
              {findFeedback && <div className="text-[11px] text-emerald-400">{findFeedback}</div>}
              <div className="flex justify-end gap-2 pt-2 border-t border-[var(--vm-border-subtle)]">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-3 py-1.5 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)]"
                >
                  Done
                </button>
                <button
                  type="button"
                  disabled={!findQuery || totalMatches === 0}
                  onClick={() => {
                    let count = 0;
                    onCommitDoc((d) => {
                      for (const o of Object.values(d.objects)) {
                        if ((findScope === 'text' || findScope === 'both') && o.type === 'text' && o.text && makeMatcher(o.text)) {
                          o.text = replaceStr(o.text);
                          count += 1;
                        }
                        if ((findScope === 'names' || findScope === 'both') && makeMatcher(o.name)) {
                          o.name = replaceStr(o.name);
                          count += 1;
                        }
                      }
                      if (findScope === 'names' || findScope === 'both') {
                        for (const l of d.layers) {
                          if (makeMatcher(l.name)) {
                            l.name = replaceStr(l.name);
                            count += 1;
                          }
                        }
                      }
                    }, 'Find and Replace All');
                    const msg = `Replaced ${count} occurrence${count === 1 ? '' : 's'}.`;
                    setFindFeedback(msg);
                    onStatusMessage?.(msg);
                  }}
                  className="px-3 py-1.5 rounded bg-sky-600 hover:bg-sky-500 disabled:opacity-40 text-white font-medium"
                >
                  Replace All
                </button>
              </div>
            </div>
          );
        })()}

        {modal === 'color-settings' && (
          <div className="space-y-3">
            <label className="flex items-center justify-between gap-3">
              <span>Working Space RGB</span>
              <select
                value={preferences.colorWorkingRgb ?? 'sRGB'}
                onChange={(e) =>
                  setPreferences((p) => ({
                    ...p,
                    colorWorkingRgb: e.target.value as EditorPreferences['colorWorkingRgb'],
                  }))
                }
                className="px-2.5 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)]"
              >
                <option value="sRGB">sRGB IEC61966-2.1</option>
                <option value="Display-P3">Display P3</option>
                <option value="Adobe-RGB">Adobe RGB (1998)</option>
              </select>
            </label>
            <label className="flex items-center justify-between gap-3">
              <span>Working Space CMYK</span>
              <select
                value={preferences.colorWorkingCmyk ?? 'US-Web-Coated-SWOP'}
                onChange={(e) =>
                  setPreferences((p) => ({
                    ...p,
                    colorWorkingCmyk: e.target.value as EditorPreferences['colorWorkingCmyk'],
                  }))
                }
                className="px-2.5 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)]"
              >
                <option value="US-Web-Coated-SWOP">U.S. Web Coated (SWOP) v2</option>
                <option value="FOGRA39">Coated FOGRA39 (ISO)</option>
                <option value="Japan-Color">Japan Color 2001 Coated</option>
              </select>
            </label>
            <label className="flex items-center justify-between gap-3">
              <span>Rendering Intent</span>
              <select
                value={preferences.colorRenderingIntent ?? 'relative-colorimetric'}
                onChange={(e) =>
                  setPreferences((p) => ({
                    ...p,
                    colorRenderingIntent: e.target.value as EditorPreferences['colorRenderingIntent'],
                  }))
                }
                className="px-2.5 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)]"
              >
                <option value="perceptual">Perceptual</option>
                <option value="relative-colorimetric">Relative Colorimetric</option>
                <option value="saturation">Saturation</option>
                <option value="absolute-colorimetric">Absolute Colorimetric</option>
              </select>
            </label>
            <label className="flex items-center justify-between gap-3">
              <span>Active Document Color Mode</span>
              <select
                value={doc.colorMode}
                onChange={(e) =>
                  onCommitDoc((d) => {
                    d.colorMode = e.target.value as 'RGB' | 'CMYK';
                  }, 'Switch Color Mode')
                }
                className="px-2.5 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)]"
              >
                <option value="RGB">RGB Color</option>
                <option value="CMYK">CMYK Print</option>
              </select>
            </label>
          </div>
        )}

        {modal === 'raster-effects' && (
          <div className="space-y-3">
            <label className="flex items-center justify-between gap-3">
              <span>Resolution (Effects PPI)</span>
              <select
                value={preferences.rasterEffectsDpi ?? 300}
                onChange={(e) => {
                  const dpi = Number(e.target.value) as 72 | 150 | 300;
                  setPreferences((p) => ({ ...p, rasterEffectsDpi: dpi }));
                  onCommitDoc((d) => {
                    d.resolution = dpi;
                  }, 'Raster Effects Resolution');
                }}
                className="px-2.5 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)]"
              >
                <option value={300}>High (300 ppi)</option>
                <option value={150}>Medium (150 ppi)</option>
                <option value={72}>Screen (72 ppi)</option>
              </select>
            </label>
            <label className="flex items-center justify-between gap-3">
              <span>Background</span>
              <select
                value={preferences.rasterEffectsBg ?? 'transparent'}
                onChange={(e) =>
                  setPreferences((p) => ({
                    ...p,
                    rasterEffectsBg: e.target.value as 'transparent' | 'white',
                  }))
                }
                className="px-2.5 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)]"
              >
                <option value="transparent">Transparent</option>
                <option value="white">White</option>
              </select>
            </label>
            <label className="flex items-center justify-between gap-3">
              <span>Add Around Object (px)</span>
              <input
                type="number"
                min={0}
                max={200}
                value={preferences.rasterEffectsPadding ?? 36}
                onChange={(e) =>
                  setPreferences((p) => ({ ...p, rasterEffectsPadding: Math.max(0, Number(e.target.value) || 0) }))
                }
                className="w-20 px-2 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] text-right font-mono-tabular"
              />
            </label>
            <label className="flex items-center justify-between cursor-pointer">
              <span>Anti-Alias Rasterized Effects</span>
              <input
                type="checkbox"
                checked={preferences.rasterEffectsAntiAlias ?? true}
                onChange={(e) => setPreferences((p) => ({ ...p, rasterEffectsAntiAlias: e.target.checked }))}
              />
            </label>
          </div>
        )}

        {modal === 'editing-modes' && (
          <div className="space-y-2">
            <p className="text-[11px] text-[var(--vm-text-muted)]">
              Menus stay visible in every mode. Switching mode dynamically highlights relevant commands and disables inapplicable ones.
            </p>
            {EDITING_MODES.map((m) => {
              const isActive = activeEditingMode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    onChangeEditingMode?.(m.id);
                    onClose();
                  }}
                  className={`w-full text-left p-2.5 rounded-lg border transition-colors ${
                    isActive
                      ? 'bg-sky-500/15 border-sky-500/60'
                      : 'bg-[var(--vm-bg-elevated)] border-[var(--vm-border)] hover:border-sky-500/40'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-[var(--vm-text-primary)]">{m.label}</span>
                    {isActive && <span className="text-[10px] font-mono-tabular text-sky-400">ACTIVE</span>}
                  </div>
                  <div className="text-[11px] text-[var(--vm-text-secondary)] mt-0.5">{m.description}</div>
                </button>
              );
            })}
          </div>
        )}

        {modal === 'diagnostics' && (() => {
          const runtime =
            typeof window !== 'undefined' && window.electronAPI
              ? 'Windows Desktop (Electron)'
              : typeof window !== 'undefined' && /Android/i.test(navigator.userAgent)
                ? 'Android (WebView / Capacitor)'
                : 'Web Browser Runtime';
          const infoLines = [
            `App: VECTOR MASTER v1.0.0`,
            `Runtime: ${runtime}`,
            `Active Editing Mode: ${activeEditingMode}`,
            `Document: ${doc.name} (${doc.colorMode}, ${doc.resolution ?? 300} dpi, ${doc.units})`,
            `Artboards: ${doc.artboards.length} · Layers: ${doc.layers.length} · Objects: ${Object.keys(doc.objects).length}`,
            `Guides: ${doc.guides.length}`,
            `IndexedDB: ${typeof indexedDB !== 'undefined' ? 'Available' : 'Unavailable'}`,
            `Viewport: ${typeof window !== 'undefined' ? `${window.innerWidth}×${window.innerHeight}` : 'N/A'}`,
          ];
          return (
            <div className="space-y-3">
              <div className="p-3 rounded-lg bg-[var(--vm-bg-app)] border border-[var(--vm-border)] font-mono-tabular text-[11px] space-y-1 text-[var(--vm-text-secondary)]">
                {infoLines.map((line) => (
                  <div key={line}>{line}</div>
                ))}
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(infoLines.join('\n')).catch(() => {});
                    setDiagCopied(true);
                    window.setTimeout(() => setDiagCopied(false), 1800);
                  }}
                  className="px-3 py-1.5 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] hover:border-sky-500"
                >
                  {diagCopied ? 'Copied!' : 'Copy Info'}
                </button>
              </div>
            </div>
          );
        })()}
      </div>
    </div>
  );
};
