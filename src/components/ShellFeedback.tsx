import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  Info,
  Search,
  X,
  XCircle,
} from 'lucide-react';

export type ToastVariant = 'info' | 'success' | 'warning' | 'error';

export interface ToastItem {
  id: string;
  title?: string;
  message: string;
  variant: ToastVariant;
  actionLabel?: string;
  onAction?: () => void;
  durationMs?: number;
}

export const ToastHost: React.FC<{
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
}> = ({ toasts, onDismiss }) => {
  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      aria-label="Notifications"
      className="fixed bottom-9 right-3 z-[160] flex flex-col gap-2 w-[320px] max-w-[calc(100vw-24px)] pointer-events-none"
    >
      {toasts.map((t) => {
        const tone =
          t.variant === 'success'
            ? 'border-emerald-500/45 bg-[var(--vm-bg-panel)]'
            : t.variant === 'warning'
              ? 'border-amber-500/45 bg-[var(--vm-bg-panel)]'
              : t.variant === 'error'
                ? 'border-rose-500/50 bg-[var(--vm-bg-panel)]'
                : 'border-sky-500/40 bg-[var(--vm-bg-panel)]';
        return (
          <div
            key={t.id}
            role={t.variant === 'error' ? 'alert' : 'status'}
            className={`pointer-events-auto rounded-lg border ${tone} shadow-2xl px-3 py-2.5 flex items-start gap-2.5 text-xs text-[var(--vm-text-primary)] vm-panel-content-enter`}
          >
            {t.variant === 'success' && <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />}
            {t.variant === 'warning' && <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />}
            {t.variant === 'error' && <XCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />}
            {t.variant === 'info' && <Info className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />}
            <div className="min-w-0 flex-1">
              {t.title && <div className="font-semibold text-[11.5px] leading-snug">{t.title}</div>}
              <div className="text-[11px] text-[var(--vm-text-secondary)] leading-relaxed break-words">
                {t.message}
              </div>
              {t.actionLabel && t.onAction && (
                <button
                  type="button"
                  onClick={() => {
                    t.onAction?.();
                    onDismiss(t.id);
                  }}
                  className="mt-1.5 text-[11px] font-medium text-sky-400 hover:text-sky-300 underline"
                >
                  {t.actionLabel}
                </button>
              )}
            </div>
            <button
              type="button"
              aria-label="Dismiss notification"
              onClick={() => onDismiss(t.id)}
              className="p-0.5 rounded text-[var(--vm-text-muted)] hover:text-[var(--vm-text-primary)] hover:bg-[var(--vm-bg-elevated)] shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
};

export interface ConfirmDialogProps {
  open: boolean;
  title: string;
  message: string;
  variant?: 'default' | 'warning' | 'danger';
  confirmLabel?: string;
  secondaryLabel?: string;
  cancelLabel?: string;
  onConfirm: () => void;
  onSecondary?: () => void;
  onCancel: () => void;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  open,
  title,
  message,
  variant = 'warning',
  confirmLabel = 'Confirm',
  secondaryLabel,
  cancelLabel = 'Cancel',
  onConfirm,
  onSecondary,
  onCancel,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onCancel();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onCancel]);

  if (!open) return null;

  const confirmCls =
    variant === 'danger'
      ? 'bg-rose-600 hover:bg-rose-500 text-white'
      : variant === 'warning'
        ? 'bg-amber-600 hover:bg-amber-500 text-white'
        : 'bg-sky-600 hover:bg-sky-500 text-white';

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="vm-confirm-dialog-title"
      className="fixed inset-0 z-[170] flex items-center justify-center bg-black/65 backdrop-blur-[2px] p-3"
      onClick={onCancel}
    >
      <div
        className="w-full max-w-[440px] rounded-xl border border-[var(--vm-border)] bg-[var(--vm-bg-panel)] text-[var(--vm-text-primary)] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3 border-b border-[var(--vm-border)] bg-[var(--vm-bg-app)] flex items-center gap-2.5">
          {variant === 'danger' ? (
            <XCircle className="w-4 h-4 text-rose-400 shrink-0" />
          ) : variant === 'warning' ? (
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
          ) : (
            <Info className="w-4 h-4 text-sky-400 shrink-0" />
          )}
          <h3 id="vm-confirm-dialog-title" className="text-sm font-semibold truncate">
            {title}
          </h3>
        </div>
        <div className="px-4 py-4 text-xs text-[var(--vm-text-secondary)] leading-relaxed">
          {message}
        </div>
        <div className="px-4 py-3 border-t border-[var(--vm-border)] bg-[var(--vm-bg-app)] flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="h-8 px-3.5 rounded-md border border-[var(--vm-border)] bg-[var(--vm-bg-elevated)] hover:bg-[var(--vm-bg-panel)] text-xs text-[var(--vm-text-primary)] transition-colors"
          >
            {cancelLabel}
          </button>
          {secondaryLabel && onSecondary && (
            <button
              type="button"
              onClick={onSecondary}
              className="h-8 px-3.5 rounded-md border border-rose-500/40 bg-rose-500/10 hover:bg-rose-500/20 text-xs text-rose-300 transition-colors"
            >
              {secondaryLabel}
            </button>
          )}
          <button
            type="button"
            autoFocus
            onClick={onConfirm}
            className={`h-8 px-4 rounded-md text-xs font-medium transition-colors ${confirmCls}`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};

export interface SearchableDropdownOption {
  value: string;
  label: string;
  group?: string;
  description?: string;
}

export const SearchableDropdown: React.FC<{
  value: string;
  options: SearchableDropdownOption[];
  placeholder?: string;
  ariaLabel: string;
  onChange: (value: string) => void;
  className?: string;
}> = ({ value, options, placeholder = 'Select...', ariaLabel, onChange, className = '' }) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIdx, setActiveIdx] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    window.addEventListener('mousedown', onDown);
    return () => window.removeEventListener('mousedown', onDown);
  }, [open]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (o) =>
        o.label.toLowerCase().includes(q) ||
        o.value.toLowerCase().includes(q) ||
        (o.group?.toLowerCase().includes(q) ?? false) ||
        (o.description?.toLowerCase().includes(q) ?? false)
    );
  }, [options, query]);

  const selected = options.find((o) => o.value === value);

  return (
    <div ref={rootRef} className={`relative ${className}`}>
      <button
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => {
          setOpen((v) => !v);
          setQuery('');
          setActiveIdx(0);
        }}
        className="w-full h-8 px-2.5 rounded-md border border-[var(--vm-border)] bg-[var(--vm-bg-app)] text-xs text-[var(--vm-text-primary)] flex items-center justify-between gap-2 hover:border-sky-500/60 transition-colors"
      >
        <span className="truncate">{selected?.label ?? placeholder}</span>
        <ChevronDown className="w-3.5 h-3.5 text-[var(--vm-text-muted)] shrink-0" />
      </button>

      {open && (
        <div
          role="listbox"
          className="absolute left-0 right-0 top-full mt-1 z-[155] rounded-lg border border-[var(--vm-border)] bg-[var(--vm-bg-panel)] shadow-2xl overflow-hidden"
        >
          <div className="p-1.5 border-b border-[var(--vm-border)] flex items-center gap-1.5 bg-[var(--vm-bg-app)]">
            <Search className="w-3 h-3 text-[var(--vm-text-muted)] shrink-0" />
            <input
              type="text"
              autoFocus
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setActiveIdx(0);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  e.preventDefault();
                  setOpen(false);
                } else if (e.key === 'ArrowDown') {
                  e.preventDefault();
                  if (filtered.length > 0) setActiveIdx((i) => (i + 1) % filtered.length);
                } else if (e.key === 'ArrowUp') {
                  e.preventDefault();
                  if (filtered.length > 0) setActiveIdx((i) => (i - 1 + filtered.length) % filtered.length);
                } else if (e.key === 'Enter' && filtered[activeIdx]) {
                  e.preventDefault();
                  onChange(filtered[activeIdx].value);
                  setOpen(false);
                }
              }}
              placeholder="Search..."
              className="w-full bg-transparent text-[11px] outline-none text-[var(--vm-text-primary)]"
            />
          </div>
          <div className="max-h-52 overflow-y-auto py-1">
            {filtered.length === 0 ? (
              <div className="px-3 py-2 text-[11px] text-[var(--vm-text-muted)]">No matching items.</div>
            ) : (
              filtered.map((opt, idx) => (
                <button
                  key={opt.value}
                  type="button"
                  role="option"
                  aria-selected={opt.value === value}
                  onMouseEnter={() => setActiveIdx(idx)}
                  onClick={() => {
                    onChange(opt.value);
                    setOpen(false);
                  }}
                  className={`w-full px-2.5 py-1.5 text-left text-[11px] flex items-center justify-between gap-2 transition-colors ${
                    idx === activeIdx
                      ? 'bg-sky-500/20 text-sky-200'
                      : 'text-[var(--vm-text-secondary)] hover:bg-[var(--vm-bg-elevated)]'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="truncate font-medium">
                      {opt.group && <span className="text-[10px] text-sky-400 mr-1.5">{opt.group}</span>}
                      {opt.label}
                    </div>
                    {opt.description && (
                      <div className="text-[10px] text-[var(--vm-text-muted)] truncate">{opt.description}</div>
                    )}
                  </div>
                  {opt.value === value && <Check className="w-3.5 h-3.5 text-sky-400 shrink-0" />}
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
};
