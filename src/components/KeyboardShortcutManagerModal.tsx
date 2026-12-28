import React, { useMemo, useRef, useState } from 'react';
import { AlertTriangle, Download, Keyboard, RotateCcw, Search, Upload, X } from 'lucide-react';
import {
  DEFAULT_KEYMAP_CONFIG,
  applyKeymapOverrides,
  detectKeymapConflicts,
  loadUserKeymapOverrides,
  resetKeymapOverrides,
  saveUserKeymapOverrides,
} from '../engine/keymapEngine';
import { useFocusTrap } from '../hooks/useFocusTrap';

export type KeymapPresetId = 'default' | 'illustrator' | 'coreldraw' | 'inkscape';

export const KEYMAP_PRESET_OVERRIDES: Record<KeymapPresetId, { label: string; description: string; overrides: Record<string, string[]> }> = {
  default: {
    label: 'Vector Master',
    description: 'Balanced studio defaults with conflict-safe mode switching.',
    overrides: {},
  },
  illustrator: {
    label: 'Illustrator Classic',
    description: 'Familiar Adobe Illustrator key positions across tools and view modes.',
    overrides: {
      'tool.selection': ['KeyV'],
      'tool.directSelection': ['KeyA'],
      'tool.pen': ['KeyP'],
      'tool.rectangle': ['KeyM'],
      'tool.scale': ['KeyS'],
      'tool.rotate': ['KeyR'],
      'tool.reflect': ['KeyO'],
    },
  },
  coreldraw: {
    label: 'CorelDRAW Style',
    description: 'Classic CorelDRAW shortcuts (F6 Rectangle, F8 Text, F10 Node Edit).',
    overrides: {
      'tool.rectangle': ['F6'],
      'tool.type': ['F8'],
      'tool.directSelection': ['F10'],
      'tool.zoom': ['F2'],
      'tool.hand': ['KeyH'],
      'object.group': ['Control+KeyG'],
      'object.ungroup': ['Control+KeyU'],
    },
  },
  inkscape: {
    label: 'Inkscape Style',
    description: 'Open-source Inkscape keymap (F1 Select, F2 Nodes, F4 Rect, F8 Text).',
    overrides: {
      'tool.selection': ['F1'],
      'tool.directSelection': ['F2'],
      'tool.rectangle': ['F4'],
      'tool.type': ['F8'],
      'tool.pen': ['Shift+F6'],
      'object.group': ['Control+KeyG'],
      'object.ungroup': ['Control+Shift+KeyG'],
    },
  },
};

function formatCombo(raw: string): string {
  return raw
    .replace('Control+', 'Ctrl+')
    .replace('Key', '')
    .replace('Digit', '')
    .replace('BracketLeft', '[')
    .replace('BracketRight', ']');
}

function eventToCombo(e: React.KeyboardEvent): string | null {
  const ignored = ['Control', 'Shift', 'Alt', 'Meta'];
  if (ignored.includes(e.key)) return null;
  const parts: string[] = [];
  if (e.ctrlKey || e.metaKey) parts.push('Control');
  if (e.altKey) parts.push('Alt');
  if (e.shiftKey) parts.push('Shift');
  parts.push(e.code || e.key);
  return parts.join('+');
}

function humanizeAction(actionId: string): { category: string; label: string } {
  const [cat = 'general', name = actionId] = actionId.split('.');
  const prettyCat = cat.charAt(0).toUpperCase() + cat.slice(1);
  const prettyName = name
    .replace(/([A-Z])/g, ' $1')
    .replace(/^./, (s) => s.toUpperCase());
  return { category: prettyCat, label: prettyName };
}

export interface KeyboardShortcutManagerModalProps {
  open: boolean;
  onClose: () => void;
  onOverridesChanged?: (overrides: Record<string, string[]>) => void;
  onNotify?: (message: string, variant?: 'info' | 'success' | 'warning') => void;
}

export const KeyboardShortcutManagerModal: React.FC<KeyboardShortcutManagerModalProps> = ({
  open,
  onClose,
  onOverridesChanged,
  onNotify,
}) => {
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const [query, setQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('All');
  const [overrides, setOverrides] = useState<Record<string, string[]>>(() => loadUserKeymapOverrides());
  const [recordingAction, setRecordingAction] = useState<string | null>(null);
  const [activePreset, setActivePreset] = useState<KeymapPresetId>('default');
  const [importError, setImportError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useFocusTrap(dialogRef, open && !recordingAction, onClose);

  const effectiveConfig = useMemo(
    () => applyKeymapOverrides(DEFAULT_KEYMAP_CONFIG, overrides),
    [overrides]
  );

  const conflicts = useMemo(
    () => detectKeymapConflicts(effectiveConfig),
    [effectiveConfig]
  );

  const conflictActionSet = useMemo(() => {
    const s = new Set<string>();
    for (const c of conflicts) for (const a of c.actionIds) s.add(a);
    return s;
  }, [conflicts]);

  const categories = useMemo(() => {
    const set = new Set<string>(['All']);
    for (const b of effectiveConfig.bindings) set.add(humanizeAction(b.actionId).category);
    return Array.from(set);
  }, [effectiveConfig.bindings]);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return effectiveConfig.bindings
      .map((b) => {
        const meta = humanizeAction(b.actionId);
        return { binding: b, ...meta };
      })
      .filter((r) => {
        if (categoryFilter !== 'All' && r.category !== categoryFilter) return false;
        if (!q) return true;
        return (
          r.label.toLowerCase().includes(q) ||
          r.category.toLowerCase().includes(q) ||
          r.binding.actionId.toLowerCase().includes(q) ||
          r.binding.keys.some((k) => formatCombo(k).toLowerCase().includes(q))
        );
      });
  }, [effectiveConfig.bindings, categoryFilter, query]);

  if (!open) return null;

  const commitOverrides = (next: Record<string, string[]>, toast?: string) => {
    setOverrides(next);
    saveUserKeymapOverrides(next);
    onOverridesChanged?.(next);
    if (toast) onNotify?.(toast, 'success');
  };

  const applyPreset = (id: KeymapPresetId) => {
    setActivePreset(id);
    const preset = KEYMAP_PRESET_OVERRIDES[id];
    commitOverrides({ ...preset.overrides }, `Applied ${preset.label} shortcut preset.`);
  };

  const handleRecordKeyDown = (e: React.KeyboardEvent, actionId: string) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.key === 'Escape') {
      setRecordingAction(null);
      return;
    }
    const combo = eventToCombo(e);
    if (!combo) return;
    const next = { ...overrides, [actionId]: [combo] };
    commitOverrides(next, `Bound ${humanizeAction(actionId).label} to ${formatCombo(combo)}.`);
    setRecordingAction(null);
  };

  const handleExport = () => {
    const blob = new Blob([JSON.stringify({ version: 1, preset: activePreset, overrides }, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'vector-master-shortcuts.json';
    a.click();
    URL.revokeObjectURL(url);
    onNotify?.('Exported keyboard shortcuts JSON.', 'success');
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as { overrides?: Record<string, string[]> };
      if (!parsed?.overrides || typeof parsed.overrides !== 'object') {
        throw new Error('Invalid shortcut file format.');
      }
      setImportError(null);
      commitOverrides(parsed.overrides, `Imported ${Object.keys(parsed.overrides).length} custom shortcut(s).`);
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Unable to import shortcut file.');
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="vm-shortcuts-title"
      className="fixed inset-0 z-[95] flex items-center justify-center bg-black/65 backdrop-blur-xs p-4"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        className="w-full max-w-3xl max-h-[86vh] flex flex-col rounded-xl border border-[var(--vm-border)] bg-[var(--vm-bg-panel)] text-[var(--vm-text-primary)] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--vm-border)]">
          <div className="flex items-center gap-2">
            <Keyboard className="w-4 h-4 text-sky-400" />
            <h2 id="vm-shortcuts-title" className="text-sm font-semibold">
              Keyboard Shortcut Manager
            </h2>
            {conflicts.length > 0 && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-500/15 border border-amber-500/35 text-[10px] font-medium text-amber-300">
                <AlertTriangle className="w-3 h-3" />
                {conflicts.length} conflict{conflicts.length === 1 ? '' : 's'}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Keyboard Shortcut Manager"
            className="p-1 rounded hover:bg-[var(--vm-bg-elevated)] text-[var(--vm-text-muted)] hover:text-[var(--vm-text-primary)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Presets & Search */}
        <div className="px-4 py-3 border-b border-[var(--vm-border-subtle)] space-y-2.5 bg-[var(--vm-bg-app)]/50">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-medium text-[var(--vm-text-muted)] mr-1">Profile:</span>
            {(Object.keys(KEYMAP_PRESET_OVERRIDES) as KeymapPresetId[]).map((pid) => (
              <button
                key={pid}
                type="button"
                onClick={() => applyPreset(pid)}
                title={KEYMAP_PRESET_OVERRIDES[pid].description}
                className={`px-2.5 py-1 rounded text-[11px] font-medium border transition-colors ${
                  activePreset === pid
                    ? 'bg-sky-500/20 border-sky-500/50 text-sky-300'
                    : 'bg-[var(--vm-bg-elevated)] border-[var(--vm-border-subtle)] text-[var(--vm-text-secondary)] hover:text-[var(--vm-text-primary)]'
                }`}
              >
                {KEYMAP_PRESET_OVERRIDES[pid].label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex-1 min-w-[200px] flex items-center gap-2 px-2.5 h-8 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)]">
              <Search className="w-3.5 h-3.5 text-[var(--vm-text-muted)]" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search command or shortcut key..."
                aria-label="Search keyboard shortcuts"
                className="flex-1 bg-transparent text-xs outline-none text-[var(--vm-text-primary)]"
              />
            </div>
            <div className="flex items-center gap-1 overflow-x-auto">
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  className={`px-2 py-1 rounded text-[11px] border whitespace-nowrap ${
                    categoryFilter === cat
                      ? 'bg-[var(--vm-bg-elevated)] border-sky-500/50 text-[var(--vm-text-primary)]'
                      : 'border-transparent text-[var(--vm-text-muted)] hover:text-[var(--vm-text-primary)]'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          {importError && (
            <div className="text-[11px] text-rose-400 bg-rose-500/10 border border-rose-500/30 rounded px-2.5 py-1.5">
              {importError}
            </div>
          )}
        </div>

        {/* Bindings Table */}
        <div className="flex-1 overflow-y-auto divide-y divide-[var(--vm-border-subtle)]">
          {rows.map(({ binding, category, label }) => {
            const isRecording = recordingAction === binding.actionId;
            const isConflict = conflictActionSet.has(binding.actionId);
            const isCustom = Boolean(overrides[binding.actionId]);
            return (
              <div
                key={`${binding.actionId}-${binding.modes.join(',')}`}
                className={`flex items-center justify-between gap-3 px-4 py-2 text-xs hover:bg-[var(--vm-bg-elevated)]/40 ${
                  isConflict ? 'bg-amber-500/5' : ''
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-[var(--vm-text-primary)] truncate">{label}</span>
                    <span className="text-[10px] text-[var(--vm-text-muted)] uppercase tracking-wide">
                      {category}
                    </span>
                    {!binding.modes.includes('*') && (
                      <span className="text-[10px] text-sky-400">({binding.modes.join(', ')})</span>
                    )}
                    {isConflict && (
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" aria-label="Shortcut conflict" />
                    )}
                    {isCustom && <span className="text-[10px] text-emerald-400">Custom</span>}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {isRecording ? (
                    <input
                      autoFocus
                      readOnly
                      value="Press key combo... (Esc cancel)"
                      aria-label={`Record shortcut for ${label}`}
                      onKeyDown={(e) => handleRecordKeyDown(e, binding.actionId)}
                      onBlur={() => setRecordingAction(null)}
                      className="w-48 px-2 py-1 rounded bg-sky-500/20 border border-sky-400 text-[11px] font-mono text-sky-200 text-center outline-none"
                    />
                  ) : (
                    <button
                      type="button"
                      onClick={() => setRecordingAction(binding.actionId)}
                      className="px-2.5 py-1 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] hover:border-sky-400 text-[11px] font-mono text-[var(--vm-text-secondary)] hover:text-[var(--vm-text-primary)] min-w-[110px] text-center"
                      title="Click to rebind shortcut"
                    >
                      {binding.keys.map(formatCombo).join(' / ')}
                    </button>
                  )}
                  {isCustom && (
                    <button
                      type="button"
                      onClick={() => {
                        const next = { ...overrides };
                        delete next[binding.actionId];
                        commitOverrides(next, `Reset ${label} shortcut.`);
                      }}
                      title="Reset to default"
                      className="p-1 rounded hover:bg-[var(--vm-bg-elevated)] text-[var(--vm-text-muted)] hover:text-[var(--vm-text-primary)]"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
          {rows.length === 0 && (
            <div className="p-8 text-center text-xs text-[var(--vm-text-muted)]">
              No shortcuts match your search.
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-t border-[var(--vm-border)] bg-[var(--vm-bg-app)]/50">
          <div className="flex items-center gap-1.5">
            <input ref={fileInputRef} type="file" accept=".json,application/json" className="hidden" onChange={(e) => void handleImportFile(e)} />
            <button
              type="button"
              onClick={handleExport}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-[var(--vm-border)] bg-[var(--vm-bg-elevated)] text-[11px] hover:border-sky-400"
            >
              <Download className="w-3 h-3" /> Export JSON
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-[var(--vm-border)] bg-[var(--vm-bg-elevated)] text-[11px] hover:border-sky-400"
            >
              <Upload className="w-3 h-3" /> Import JSON
            </button>
            <button
              type="button"
              onClick={() => {
                resetKeymapOverrides();
                setActivePreset('default');
                setOverrides({});
                onOverridesChanged?.({});
                onNotify?.('Reset all keyboard shortcuts to defaults.', 'info');
              }}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-[var(--vm-border)] bg-[var(--vm-bg-elevated)] text-[11px] text-[var(--vm-text-secondary)] hover:text-[var(--vm-text-primary)]"
            >
              <RotateCcw className="w-3 h-3" /> Reset All
            </button>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-1 rounded bg-sky-500 hover:bg-sky-400 text-white text-xs font-medium"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
