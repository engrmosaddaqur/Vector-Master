import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Search, X } from 'lucide-react';
import type { PanelId } from '../engine/types';

export interface PanelQuickSearchItem {
  id: PanelId;
  label: string;
}

/**
 * Pure helper that filters dock panels by label or id (case-insensitive).
 */
export function filterPanelsByQuery(
  items: readonly PanelQuickSearchItem[],
  query: string
): PanelQuickSearchItem[] {
  const q = query.trim().toLowerCase();
  if (!q) return [...items];
  return items.filter(
    (item) =>
      item.label.toLowerCase().includes(q) ||
      item.id.toLowerCase().replace(/-/g, ' ').includes(q)
  );
}

export interface PanelQuickSearchProps {
  items: readonly PanelQuickSearchItem[];
  activePanelId: PanelId;
  onSelectPanel: (panelId: PanelId) => void;
}

export const PanelQuickSearch: React.FC<PanelQuickSearchProps> = ({
  items,
  activePanelId,
  onSelectPanel,
}) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [highlighted, setHighlighted] = useState(0);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const filtered = useMemo(() => filterPanelsByQuery(items, query), [items, query]);

  useEffect(() => {
    setHighlighted(0);
  }, [query, open]);

  useEffect(() => {
    if (!open) return;
    inputRef.current?.focus();
    const onDocDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const choose = (panelId: PanelId) => {
    onSelectPanel(panelId);
    setQuery('');
    setOpen(false);
  };

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        title="Search Panels"
        aria-label="Search panels"
        aria-expanded={open}
        className={`w-5 h-5 rounded flex items-center justify-center transition-colors ${
          open
            ? 'bg-[var(--vm-bg-elevated)] text-sky-400'
            : 'text-[var(--vm-text-secondary)] hover:text-[var(--vm-text-primary)] hover:bg-[var(--vm-bg-elevated)]'
        }`}
      >
        <Search className="w-3 h-3" />
      </button>

      {open && (
        <div
          role="listbox"
          aria-label="Quick jump to panel"
          className="absolute right-0 top-7 z-50 w-56 rounded-md bg-[var(--vm-bg-app)] border border-[var(--vm-border)] shadow-2xl overflow-hidden text-[12px] vm-menu-pop-right"
        >
          <div className="flex items-center gap-1.5 px-2 py-1.5 border-b border-[var(--vm-border-subtle)]/70">
            <Search className="w-3.5 h-3.5 text-[var(--vm-text-muted)] shrink-0" />
            <input
              ref={inputRef}
              type="text"
              value={query}
              aria-label="Filter panels by name"
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'ArrowDown') {
                  e.preventDefault();
                  setHighlighted((i) => Math.min(filtered.length - 1, i + 1));
                } else if (e.key === 'ArrowUp') {
                  e.preventDefault();
                  setHighlighted((i) => Math.max(0, i - 1));
                } else if (e.key === 'Enter' && filtered[highlighted]) {
                  e.preventDefault();
                  choose(filtered[highlighted].id);
                }
              }}
              placeholder="Jump to panel..."
              className="w-full bg-transparent text-xs text-[var(--vm-text-primary)] placeholder:text-[var(--vm-text-muted)] outline-none"
            />
            {query && (
              <button
                type="button"
                aria-label="Clear panel search"
                onClick={() => setQuery('')}
                className="text-[var(--vm-text-muted)] hover:text-[var(--vm-text-primary)]"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>
          <div className="max-h-60 overflow-y-auto py-1">
            {filtered.length === 0 ? (
              <div className="px-3 py-2 text-[11px] text-[var(--vm-text-muted)]">
                No matching panels
              </div>
            ) : (
              filtered.map((item, idx) => (
                <button
                  key={item.id}
                  type="button"
                  role="option"
                  aria-selected={item.id === activePanelId}
                  onMouseEnter={() => setHighlighted(idx)}
                  onClick={() => choose(item.id)}
                  className={`w-full px-3 py-1.5 flex items-center justify-between text-left text-[11.5px] transition-colors ${
                    idx === highlighted
                      ? 'bg-sky-500/20 text-sky-200'
                      : 'text-[var(--vm-text-primary)] hover:bg-[var(--vm-bg-elevated)]'
                  }`}
                >
                  <span className="truncate">{item.label}</span>
                  {item.id === activePanelId && (
                    <span className="text-[10px] font-mono-tabular text-sky-400">Open</span>
                  )}
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
};
