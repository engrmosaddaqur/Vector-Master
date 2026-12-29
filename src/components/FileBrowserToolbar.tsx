import React from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ChevronRight,
  FolderPlus,
  HardDrive,
} from 'lucide-react';

export interface BreadcrumbSegment {
  key: string;
  label: string;
  onClick: () => void;
  active?: boolean;
  onDropItem?: (draggedId: string) => void;
}

export interface FileBrowserToolbarProps {
  canGoBack: boolean;
  canGoForward: boolean;
  canGoUp: boolean;
  onBack: () => void;
  onForward: () => void;
  onUp: () => void;
  showLocalIcon?: boolean;
  breadcrumbs: BreadcrumbSegment[];
  onBrowsePc?: () => void;
  onNewFolder?: () => void;
  newFolderTitle?: string;
  children?: React.ReactNode;
}

const DRAG_MIME = 'application/x-vm-browser-item';

/**
 * Shared native-style directory navigation toolbar (Back / Forward / Up,
 * clickable & drop-target breadcrumb trail, Browse PC, and New Folder actions)
 * used across Open and Save file dialogs.
 */
export const FileBrowserToolbar: React.FC<FileBrowserToolbarProps> = ({
  canGoBack,
  canGoForward,
  canGoUp,
  onBack,
  onForward,
  onUp,
  showLocalIcon = false,
  breadcrumbs,
  onBrowsePc,
  onNewFolder,
  newFolderTitle = 'Create new folder',
  children,
}) => {
  const [dropKey, setDropKey] = React.useState<string | null>(null);

  return (
  <div className="px-3 py-2 bg-[var(--vm-bg-elevated)]/60 border-b border-[var(--vm-border)] flex flex-wrap items-center gap-2 shrink-0">
    <div className="flex items-center gap-1">
      <button
        type="button"
        disabled={!canGoBack}
        onClick={onBack}
        title="Navigate back"
        aria-label="Navigate back"
        className="h-7 w-7 rounded border border-[var(--vm-border)] bg-[var(--vm-bg-app)] flex items-center justify-center text-[var(--vm-text-secondary)] hover:bg-[var(--vm-bg-elevated)] disabled:opacity-35"
      >
        <ArrowLeft className="w-3.5 h-3.5" />
      </button>
      <button
        type="button"
        disabled={!canGoForward}
        onClick={onForward}
        title="Navigate forward"
        aria-label="Navigate forward"
        className="h-7 w-7 rounded border border-[var(--vm-border)] bg-[var(--vm-bg-app)] flex items-center justify-center text-[var(--vm-text-secondary)] hover:bg-[var(--vm-bg-elevated)] disabled:opacity-35"
      >
        <ArrowRight className="w-3.5 h-3.5" />
      </button>
      <button
        type="button"
        disabled={!canGoUp}
        onClick={onUp}
        title="Up one folder (Backspace / Alt+Up)"
        aria-label="Up one folder"
        className="h-7 w-7 rounded border border-[var(--vm-border)] bg-[var(--vm-bg-app)] flex items-center justify-center text-[var(--vm-text-secondary)] hover:bg-[var(--vm-bg-elevated)] disabled:opacity-35"
      >
        <ArrowUp className="w-3.5 h-3.5" />
      </button>
    </div>

    <nav
      aria-label="Directory Breadcrumb"
      className="flex-1 min-w-[160px] h-7 px-2 rounded border border-[var(--vm-border)] bg-[var(--vm-bg-app)] flex items-center gap-1 text-[11px] overflow-x-auto"
    >
      {showLocalIcon && <HardDrive className="w-3.5 h-3.5 text-sky-400 shrink-0" />}
      {breadcrumbs.map((seg, idx) => {
        const canAcceptDrop = Boolean(seg.onDropItem) && !seg.active;
        const isDropHover = dropKey === seg.key;
        return (
          <React.Fragment key={seg.key}>
            {idx > 0 && <ChevronRight className="w-3 h-3 text-[var(--vm-text-muted)] shrink-0" />}
            <button
              type="button"
              onClick={seg.onClick}
              onDragOver={
                canAcceptDrop
                  ? (e) => {
                      if (!e.dataTransfer.types.includes(DRAG_MIME)) return;
                      e.preventDefault();
                      e.dataTransfer.dropEffect = 'move';
                      if (dropKey !== seg.key) setDropKey(seg.key);
                    }
                  : undefined
              }
              onDragLeave={
                canAcceptDrop
                  ? () => {
                      if (dropKey === seg.key) setDropKey(null);
                    }
                  : undefined
              }
              onDrop={
                canAcceptDrop
                  ? (e) => {
                      const draggedId = e.dataTransfer.getData(DRAG_MIME);
                      setDropKey(null);
                      if (!draggedId) return;
                      e.preventDefault();
                      e.stopPropagation();
                      seg.onDropItem?.(draggedId);
                    }
                  : undefined
              }
              title={canAcceptDrop ? `Click to open ${seg.label}, or drop items here to move` : seg.label}
              className={`px-1 rounded whitespace-nowrap hover:bg-[var(--vm-bg-elevated)] transition-colors ${
                isDropHover
                  ? 'bg-sky-500/25 ring-1 ring-sky-400 text-sky-200 font-medium'
                  : seg.active
                    ? 'text-sky-400 font-medium'
                    : 'text-[var(--vm-text-secondary)]'
              }`}
            >
              {seg.label}
            </button>
          </React.Fragment>
        );
      })}
    </nav>

    {onBrowsePc && (
      <button
        type="button"
        onClick={onBrowsePc}
        className="h-7 px-2.5 rounded border border-[var(--vm-border)] bg-[var(--vm-bg-app)] hover:bg-[var(--vm-bg-elevated)] text-[11px] flex items-center gap-1.5 shrink-0"
      >
        <HardDrive className="w-3.5 h-3.5 text-sky-400" />
        <span className="hidden md:inline">Browse PC</span>
      </button>
    )}

    {onNewFolder && (
      <button
        type="button"
        onClick={onNewFolder}
        title={newFolderTitle}
        className="h-7 px-2 rounded border border-[var(--vm-border)] bg-[var(--vm-bg-app)] hover:bg-[var(--vm-bg-elevated)] text-[11px] flex items-center gap-1 shrink-0"
      >
        <FolderPlus className="w-3.5 h-3.5 text-amber-400" />
        <span className="hidden sm:inline">New Folder</span>
      </button>
    )}

    {children}
  </div>
  );
};
