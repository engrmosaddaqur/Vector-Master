import React from 'react';
import { Pencil } from 'lucide-react';

export interface FileBrowserDeleteItem {
  kind: 'folder' | 'local-file' | 'local-dir';
  id: string;
  name: string;
}

export interface FileBrowserRenameBarProps {
  value: string;
  error: string | null;
  onChange: (next: string) => void;
  onConfirm: () => void;
  onCancel: () => void;
}

/**
 * Shared inline rename toolbar used by both OpenFileDialog and SaveFileDialog.
 */
export const FileBrowserRenameBar: React.FC<FileBrowserRenameBarProps> = ({
  value,
  error,
  onChange,
  onConfirm,
  onCancel,
}) => (
  <div className="px-3 py-2 bg-sky-500/10 border-b border-sky-500/30 flex flex-wrap items-center gap-2 text-xs shrink-0">
    <Pencil className="w-3.5 h-3.5 text-sky-400 shrink-0" />
    <span className="text-[var(--vm-text-secondary)]">Rename:</span>
    <input
      type="text"
      autoFocus
      value={value}
      onChange={(e) => onChange(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          onConfirm();
        } else if (e.key === 'Escape') {
          onCancel();
        }
      }}
      placeholder="New name..."
      className="h-7 px-2 rounded border border-[var(--vm-border)] bg-[var(--vm-bg-app)] text-xs text-[var(--vm-text-primary)] outline-none focus:border-sky-500"
    />
    <button
      type="button"
      onClick={onConfirm}
      className="h-7 px-3 rounded bg-sky-600 hover:bg-sky-500 text-white text-xs font-medium"
    >
      Save Name
    </button>
    <button
      type="button"
      onClick={onCancel}
      className="h-7 px-2 rounded text-[var(--vm-text-muted)] hover:text-[var(--vm-text-primary)] text-xs"
    >
      Cancel
    </button>
    {error && <span className="text-[11px] text-rose-400">{error}</span>}
  </div>
);

/**
 * Computes consistent confirmation dialog title, message, and button label
 * for single or batch file/folder deletion across Open and Save dialogs.
 */
export function getDeleteConfirmCopy(items: readonly FileBrowserDeleteItem[]): {
  title: string;
  message: string;
  confirmLabel: string;
} {
  if (items.length > 1) {
    return {
      title: `Delete ${items.length} Items?`,
      message: `Delete ${items.length} selected items? Workspace folder files will be moved safely to the Workspace root; local PC files and folders will be permanently deleted.`,
      confirmLabel: `Delete ${items.length} Items`,
    };
  }
  const first = items[0];
  if (!first) {
    return {
      title: 'Delete Folder?',
      message: 'Are you sure you want to delete this item?',
      confirmLabel: 'Delete Folder',
    };
  }
  if (first.kind === 'folder') {
    return {
      title: 'Delete Folder?',
      message: `Delete folder "${first.name}"? Any files inside will be moved safely to the Workspace root.`,
      confirmLabel: 'Delete Folder',
    };
  }
  if (first.kind === 'local-dir') {
    return {
      title: 'Delete Folder?',
      message: `Permanently delete local folder "${first.name}" and its contents?`,
      confirmLabel: 'Delete Folder',
    };
  }
  return {
    title: 'Delete File?',
    message: `Permanently delete local file "${first.name}" from this PC folder?`,
    confirmLabel: 'Delete File',
  };
}

export interface FileBrowserNewFolderBarProps {
  value: string;
  error: string | null;
  placeholder?: string;
  onChange: (next: string) => void;
  onConfirm: () => void;
  onCancel: () => void;
}

/**
 * Shared inline new-folder creation bar used by both OpenFileDialog and SaveFileDialog.
 */
export const FileBrowserNewFolderBar: React.FC<FileBrowserNewFolderBarProps> = ({
  value,
  error,
  placeholder = 'New folder name...',
  onChange,
  onConfirm,
  onCancel,
}) => (
  <div className="px-4 py-1.5 bg-sky-500/10 border-b border-sky-500/30 flex flex-wrap items-center gap-2 text-[11px] shrink-0">
    <input
      type="text"
      autoFocus
      value={value}
      onChange={(e) => onChange(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          onConfirm();
        } else if (e.key === 'Escape') {
          onCancel();
        }
      }}
      placeholder={placeholder}
      className="h-7 px-2 rounded border border-[var(--vm-border)] bg-[var(--vm-bg-app)] text-xs text-[var(--vm-text-primary)] outline-none focus:border-sky-500"
    />
    <button
      type="button"
      onClick={onConfirm}
      className="h-7 px-3 rounded bg-sky-600 hover:bg-sky-500 text-white text-xs font-medium"
    >
      Create
    </button>
    <button
      type="button"
      onClick={onCancel}
      className="h-7 px-2 rounded text-[var(--vm-text-muted)] hover:text-[var(--vm-text-primary)] text-xs"
    >
      Cancel
    </button>
    {error && <span className="text-[11px] text-rose-400">{error}</span>}
  </div>
);

export interface FileBrowserSelectionActionsProps {
  totalRows: number;
  selectedCount: number;
  canRenameSelected: boolean;
  canDeleteSelected: boolean;
  onSelectAll: () => void;
  onRenameSelected: () => void;
  onClearSelection: () => void;
  onDeleteSelected: () => void;
}

/**
 * Shared Select All / Rename / multi-select Delete toolbar used by Open and Save dialogs.
 */
export const FileBrowserSelectionActions: React.FC<FileBrowserSelectionActionsProps> = ({
  totalRows,
  selectedCount,
  canRenameSelected,
  canDeleteSelected,
  onSelectAll,
  onRenameSelected,
  onClearSelection,
  onDeleteSelected,
}) => (
  <>
    {totalRows > 0 && selectedCount < totalRows && (
      <button
        type="button"
        onClick={onSelectAll}
        className="h-7 px-2 rounded border border-[var(--vm-border)] bg-[var(--vm-bg-panel)] hover:bg-[var(--vm-bg-elevated)] text-[11px] text-[var(--vm-text-secondary)] shrink-0"
      >
        Select All
      </button>
    )}
    {selectedCount <= 1 && canRenameSelected && (
      <button
        type="button"
        onClick={onRenameSelected}
        title="Rename selected item (F2)"
        className="h-7 px-2 rounded border border-[var(--vm-border)] bg-[var(--vm-bg-panel)] hover:bg-[var(--vm-bg-elevated)] hover:border-sky-500/60 text-[11px] text-[var(--vm-text-secondary)] flex items-center gap-1 shrink-0"
      >
        <Pencil className="w-3 h-3" />
        <span>Rename</span>
      </button>
    )}
    {selectedCount > 1 && (
      <div className="flex items-center gap-1.5 shrink-0">
        <span className="text-[11px] font-medium text-sky-300 font-mono-tabular">
          {selectedCount} selected
        </span>
        <button
          type="button"
          onClick={onClearSelection}
          className="h-7 px-2 rounded border border-[var(--vm-border)] bg-[var(--vm-bg-panel)] hover:bg-[var(--vm-bg-elevated)] text-[11px] text-[var(--vm-text-secondary)]"
        >
          Clear
        </button>
        {canDeleteSelected && (
          <button
            type="button"
            onClick={onDeleteSelected}
            className="h-7 px-2.5 rounded border border-rose-500/40 bg-rose-500/15 hover:bg-rose-500/25 text-[11px] font-medium text-rose-300"
          >
            Delete Selected
          </button>
        )}
      </div>
    )}
  </>
);

