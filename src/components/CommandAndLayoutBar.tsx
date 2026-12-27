import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CornerDownLeft, History, Layers, Plus, Search, Terminal, Trash2 } from 'lucide-react';
import { Artboard } from '../engine/types';

export interface CommandSuggestion {
  id: string;
  label: string;
  category: string;
  shortcut?: string;
}

export interface CommandHistoryEntry {
  label: string;
  commandId: string;
  time: string;
  ok: boolean;
}

const HISTORY_STORAGE_KEY = 'vm_command_history_v1';
const HISTORY_LOG_STORAGE_KEY = 'vm_command_history_log_v1';

function loadCommandHistory(): string[] {
  try {
    const raw = window.localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, 20) : [];
  } catch {
    return [];
  }
}

function loadCommandHistoryLog(): CommandHistoryEntry[] {
  try {
    const raw = window.localStorage.getItem(HISTORY_LOG_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, 40) : [];
  } catch {
    return [];
  }
}

export interface CommandAndLayoutBarProps {
  artboards: Artboard[];
  activeArtboardId: string;
  layoutViewMode: 'model' | 'layout';
  onSelectModel: () => void;
  onSelectLayout: (artboardId: string) => void;
  onAddLayout: () => void;
  commands: CommandSuggestion[];
  onRunCommand: (commandId: string, rawText: string) => boolean;
  onOpenCommandPalette?: () => void;
}

export const CommandAndLayoutBar: React.FC<CommandAndLayoutBarProps> = ({
  artboards,
  activeArtboardId,
  layoutViewMode,
  onSelectModel,
  onSelectLayout,
  onAddLayout,
  commands,
  onRunCommand,
  onOpenCommandPalette,
}) => {
  const [input, setInput] = useState('');
  const [focused, setFocused] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [history, setHistory] = useState<string[]>(() =>
    typeof window !== 'undefined' ? loadCommandHistory() : []
  );
  const [historyLog, setHistoryLog] = useState<CommandHistoryEntry[]>(() =>
    typeof window !== 'undefined' ? loadCommandHistoryLog() : []
  );
  const [historyIdx, setHistoryIdx] = useState<number>(-1);
  const [activeSuggestionIdx, setActiveSuggestionIdx] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(history.slice(0, 20)));
      window.localStorage.setItem(HISTORY_LOG_STORAGE_KEY, JSON.stringify(historyLog.slice(0, 40)));
    } catch {
      // ignore storage errors
    }
  }, [history, historyLog]);

  useEffect(() => {
    if (!focused) return;
    const onDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setFocused(false);
      }
    };
    window.addEventListener('mousedown', onDown);
    return () => window.removeEventListener('mousedown', onDown);
  }, [focused]);

  const suggestions = useMemo(() => {
    const q = input.trim().replace(/^>\s*/, '').toLowerCase();
    if (!q) {
      return commands.slice(0, 8);
    }
    return commands
      .filter((c) => c.label.toLowerCase().includes(q) || c.category.toLowerCase().includes(q) || c.id.toLowerCase().includes(q))
      .slice(0, 10);
  }, [commands, input]);

  const execute = (cmd?: CommandSuggestion) => {
    const raw = (cmd?.label ?? input.trim().replace(/^>\s*/, '')).trim();
    if (!raw) return;
    const match =
      cmd ??
      commands.find((c) => c.label.toLowerCase() === raw.toLowerCase()) ??
      suggestions[0];
    if (!match) return;
    const ok = onRunCommand(match.id, match.label);
    const now = new Date();
    const time = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`;
    setHistoryLog((prev) => [{ label: match.label, commandId: match.id, time, ok }, ...prev].slice(0, 40));
    if (ok) {
      setHistory((prev) => [match.label, ...prev.filter((h) => h !== match.label)].slice(0, 20));
      setInput('');
      setHistoryIdx(-1);
      setActiveSuggestionIdx(0);
      setFocused(false);
    }
  };

  return (
    <div
      aria-label="Model, Layout Tabs and Command Bar"
      className="h-7 px-2 bg-[var(--vm-bg-panel)] border-t border-[var(--vm-border)] flex items-center justify-between gap-2 shrink-0 select-none"
    >
      {/* Left: Model & Layout Tabs (PDF Section 9) */}
      <div className="flex items-center gap-0.5 overflow-x-auto no-scrollbar min-w-0">
        <button
          type="button"
          onClick={onSelectModel}
          className={`h-5 px-2.5 rounded text-[11px] font-medium flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors ${
            layoutViewMode === 'model'
              ? 'bg-sky-500/20 text-sky-300 border border-sky-500/45'
              : 'text-[var(--vm-text-secondary)] hover:text-[var(--vm-text-primary)] hover:bg-[var(--vm-bg-elevated)] border border-transparent'
          }`}
        >
          <Layers className="w-3 h-3" />
          <span>Model</span>
        </button>

        {artboards.map((ab, idx) => {
          const isActive = layoutViewMode === 'layout' && ab.id === activeArtboardId;
          return (
            <button
              key={ab.id}
              type="button"
              title={`Switch to Layout ${idx + 1}: ${ab.name} (${ab.width}×${ab.height})`}
              onClick={() => onSelectLayout(ab.id)}
              className={`h-5 px-2 rounded text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors ${
                isActive
                  ? 'bg-sky-500/20 text-sky-300 border border-sky-500/45'
                  : 'text-[var(--vm-text-secondary)] hover:text-[var(--vm-text-primary)] hover:bg-[var(--vm-bg-elevated)] border border-transparent'
              }`}
            >
              Layout {idx + 1}
            </button>
          );
        })}

        <button
          type="button"
          onClick={onAddLayout}
          title="Add New Layout / Artboard"
          aria-label="Add Layout"
          className="h-5 w-5 rounded flex items-center justify-center text-[var(--vm-text-muted)] hover:text-sky-400 hover:bg-[var(--vm-bg-elevated)] shrink-0"
        >
          <Plus className="w-3 h-3" />
        </button>
      </div>

      {/* Right: Bottom Command Bar (PDF Section 8) */}
      <div ref={containerRef} className="relative flex items-center gap-1 shrink-0 w-56 sm:w-72 md:w-80">
        <div className="w-full h-5 px-2 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] focus-within:border-sky-500 flex items-center gap-1.5">
          <Terminal className="w-3 h-3 text-sky-400 shrink-0" />
          <input
            type="text"
            value={input}
            onFocus={() => {
              setFocused(true);
              setActiveSuggestionIdx(0);
            }}
            onChange={(e) => {
              setInput(e.target.value);
              setFocused(true);
              setActiveSuggestionIdx(0);
              setHistoryIdx(-1);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                execute(suggestions[activeSuggestionIdx]);
              } else if (e.key === 'Escape') {
                setFocused(false);
              } else if (e.key === 'ArrowDown') {
                e.preventDefault();
                if (suggestions.length > 0) {
                  setActiveSuggestionIdx((i) => (i + 1) % suggestions.length);
                }
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                if (!input && history.length > 0) {
                  const next = Math.min(history.length - 1, historyIdx + 1);
                  setHistoryIdx(next);
                  setInput(history[next]);
                } else if (suggestions.length > 0) {
                  setActiveSuggestionIdx((i) => (i - 1 + suggestions.length) % suggestions.length);
                }
              }
            }}
            placeholder="Command: Align Center, Create Artboard..."
            aria-label="Command Input"
            className="w-full bg-transparent text-[11px] text-[var(--vm-text-primary)] placeholder:text-[var(--vm-text-muted)] focus:outline-none"
          />
          {input && (
            <button
              type="button"
              onClick={() => execute(suggestions[activeSuggestionIdx])}
              title="Run Command"
              className="text-sky-400 hover:text-sky-300 shrink-0"
            >
              <CornerDownLeft className="w-3 h-3" />
            </button>
          )}
          {onOpenCommandPalette && (
            <button
              type="button"
              onClick={onOpenCommandPalette}
              title="Open Command Palette (Ctrl+K)"
              aria-label="Open Command Palette"
              className="h-5 w-5 rounded border border-[var(--vm-border)] bg-[var(--vm-bg-app)] flex items-center justify-center text-[var(--vm-text-muted)] hover:text-sky-400 shrink-0"
            >
              <Search className="w-2.5 h-2.5" />
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setHistoryOpen((v) => !v);
              setFocused(false);
            }}
            title="Toggle Command History Log"
            aria-label="Toggle Command History"
            className={`h-5 px-1 rounded border flex items-center gap-0.5 text-[10px] shrink-0 transition-colors ${
              historyOpen
                ? 'border-sky-500/50 bg-sky-500/20 text-sky-300'
                : 'border-[var(--vm-border)] bg-[var(--vm-bg-app)] text-[var(--vm-text-muted)] hover:text-[var(--vm-text-primary)]'
            }`}
          >
            <History className="w-2.5 h-2.5" />
            {historyLog.length > 0 && <span className="font-mono">{historyLog.length}</span>}
          </button>
        </div>

        {/* Expandable Command History Log Popover */}
        {historyOpen && (
          <div className="fixed bottom-14 right-3 z-[92] w-80 rounded-lg border border-[var(--vm-border)] bg-[var(--vm-bg-panel)] shadow-2xl overflow-hidden">
            <div className="px-3 py-1.5 border-b border-[var(--vm-border)] bg-[var(--vm-bg-app)] flex items-center justify-between">
              <span className="text-[11px] font-semibold flex items-center gap-1.5">
                <History className="w-3 h-3 text-sky-400" />
                <span>Command History ({historyLog.length})</span>
              </span>
              {historyLog.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setHistoryLog([]);
                    setHistory([]);
                  }}
                  className="text-[10px] text-rose-400 hover:underline flex items-center gap-1"
                >
                  <Trash2 className="w-2.5 h-2.5" />
                  <span>Clear</span>
                </button>
              )}
            </div>
            <div className="max-h-56 overflow-y-auto divide-y divide-[var(--vm-border)]/40">
              {historyLog.length === 0 ? (
                <div className="px-3 py-6 text-center text-[11px] text-[var(--vm-text-muted)]">
                  No commands executed yet.
                </div>
              ) : (
                historyLog.map((entry, idx) => (
                  <button
                    key={`${entry.commandId}-${entry.time}-${idx}`}
                    type="button"
                    onClick={() => {
                      const found = commands.find((c) => c.id === entry.commandId);
                      execute(found);
                      setHistoryOpen(false);
                    }}
                    className="w-full px-3 py-1.5 text-left text-[11px] flex items-center justify-between gap-2 hover:bg-[var(--vm-bg-elevated)] transition-colors"
                  >
                    <span className="truncate flex items-center gap-1.5">
                      <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${entry.ok ? 'bg-emerald-400' : 'bg-amber-400'}`} />
                      <span className="truncate">{entry.label}</span>
                    </span>
                    <span className="text-[10px] font-mono text-[var(--vm-text-muted)] shrink-0">{entry.time}</span>
                  </button>
                ))
              )}
            </div>
          </div>
        )}

        {/* Autocomplete & Recent Commands Popover */}
        {focused && (
          <div className="fixed bottom-14 right-3 z-[92] w-80 rounded-lg border border-[var(--vm-border)] bg-[var(--vm-bg-panel)] shadow-2xl overflow-hidden">
            {!input.trim() && history.length > 0 && (
              <div className="px-2 py-1.5 border-b border-[var(--vm-border)] bg-[var(--vm-bg-app)]/60">
                <div className="text-[10px] font-medium text-[var(--vm-text-muted)] mb-1">Recent Commands</div>
                <div className="flex flex-wrap gap-1">
                  {history.slice(0, 5).map((h) => (
                    <button
                      key={h}
                      type="button"
                      onClick={() => {
                        const m = commands.find((c) => c.label === h);
                        execute(m);
                      }}
                      className="px-1.5 py-0.5 rounded text-[10px] bg-[var(--vm-bg-elevated)] hover:bg-sky-500/20 text-[var(--vm-text-secondary)] hover:text-sky-300 transition-colors"
                    >
                      {h}
                    </button>
                  ))}
                </div>
              </div>
            )}
            <div className="max-h-56 overflow-y-auto py-1">
              {suggestions.length === 0 ? (
                <div className="px-3 py-2 text-[11px] text-[var(--vm-text-muted)]">No matching command found.</div>
              ) : (
                suggestions.map((cmd, idx) => (
                  <button
                    key={cmd.id}
                    type="button"
                    onMouseEnter={() => setActiveSuggestionIdx(idx)}
                    onClick={() => execute(cmd)}
                    className={`w-full px-3 py-1.5 text-left text-[11px] flex items-center justify-between gap-2 transition-colors ${
                      idx === activeSuggestionIdx
                        ? 'bg-sky-500/20 text-sky-200'
                        : 'text-[var(--vm-text-secondary)] hover:bg-[var(--vm-bg-elevated)]'
                    }`}
                  >
                    <span className="truncate">
                      <span className="text-[10px] text-sky-400 mr-1.5">{cmd.category}</span>
                      <span>{cmd.label}</span>
                    </span>
                    {cmd.shortcut && (
                      <span className="text-[10px] font-mono-tabular text-[var(--vm-text-muted)] shrink-0">
                        {cmd.shortcut}
                      </span>
                    )}
                  </button>
                ))
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
