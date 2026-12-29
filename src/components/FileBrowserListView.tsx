import React from 'react';
import { ArrowDown, ArrowUp, Pencil, Trash2 } from 'lucide-react';
import { BrowserSortDirection, BrowserSortField } from '../storage/openFilePreview';
import { renderFileGlyph } from './OpenFilePreviewPane';

export interface FileBrowserListItem {
  id: string;
  name: string;
  isFolder: boolean;
  ext: string;
  modifiedLabel: string;
  sizeLabel: string;
  thumbnailUrl?: string | null;
  canOpenFolder?: boolean;
  canRename?: boolean;
  canDelete?: boolean;
  canDrag?: boolean;
  canDropHere?: boolean;
  renameTitle?: string;
  deleteTitle?: string;
}

export interface FileBrowserListViewProps {
  items: FileBrowserListItem[];
  viewMode: 'list' | 'grid';
  selectedId: string | null;
  selectedIds?: string[];
  sortField: BrowserSortField;
  sortDir: BrowserSortDirection;
  onToggleSort: (field: BrowserSortField) => void;
  onSelect: (id: string, modifiers?: { shiftKey: boolean; ctrlKey: boolean; metaKey: boolean }) => void;
  onActivate: (id: string) => void;
  onOpenFolder?: (id: string) => void;
  onRename?: (id: string) => void;
  onDelete?: (id: string) => void;
  onMoveItemToFolder?: (draggedId: string, targetFolderId: string) => void;
  loading?: boolean;
  loadingMessage?: string;
  emptyMessage?: string;
  emptyHint?: React.ReactNode;
  gridColumnsClass?: string;
  typeFormat?: 'lower' | 'upper';
}

export const FileBrowserListView: React.FC<FileBrowserListViewProps> = ({
  items,
  viewMode,
  selectedId,
  selectedIds,
  sortField,
  sortDir,
  onToggleSort,
  onSelect,
  onActivate,
  onOpenFolder,
  onRename,
  onDelete,
  onMoveItemToFolder,
  loading = false,
  loadingMessage = 'Reading folder contents...',
  emptyMessage = 'No matching files in this location.',
  emptyHint,
  gridColumnsClass = 'grid-cols-2 sm:grid-cols-3 gap-2.5',
  typeFormat = 'lower',
}) => {
  const [dropTargetId, setDropTargetId] = React.useState<string | null>(null);

  if (loading) {
    return (
      <div className="h-full py-12 flex items-center justify-center text-xs text-[var(--vm-text-muted)]">
        {loadingMessage}
      </div>
    );
  }

  const SortIcon = sortDir === 'asc' ? ArrowUp : ArrowDown;

  const makeDragProps = (item: FileBrowserListItem) => {
    const enabled = Boolean(onMoveItemToFolder);
    return {
      draggable: enabled && Boolean(item.canDrag),
      onDragStart: enabled && item.canDrag
        ? (e: React.DragEvent) => {
            e.dataTransfer.setData('application/x-vm-browser-item', item.id);
            e.dataTransfer.effectAllowed = 'move';
          }
        : undefined,
      onDragOver: enabled && item.canDropHere
        ? (e: React.DragEvent) => {
            if (!e.dataTransfer.types.includes('application/x-vm-browser-item')) return;
            e.preventDefault();
            e.stopPropagation();
            e.dataTransfer.dropEffect = 'move';
            if (dropTargetId !== item.id) setDropTargetId(item.id);
          }
        : undefined,
      onDragLeave: enabled && item.canDropHere
        ? () => {
            if (dropTargetId === item.id) setDropTargetId(null);
          }
        : undefined,
      onDrop: enabled && item.canDropHere
        ? (e: React.DragEvent) => {
            const draggedId = e.dataTransfer.getData('application/x-vm-browser-item');
            if (!draggedId) return;
            e.preventDefault();
            e.stopPropagation();
            setDropTargetId(null);
            if (draggedId !== item.id) {
              onMoveItemToFolder?.(draggedId, item.id);
            }
          }
        : undefined,
    };
  };

  if (viewMode === 'list') {
    return (
      <table className="w-full text-left text-[11.5px] border-collapse">
        <thead className="sticky top-0 z-10 bg-[var(--vm-bg-app)] border-b border-[var(--vm-border)] text-[var(--vm-text-muted)] text-[10.5px]">
          <tr>
            <th className="py-1.5 px-3 font-medium">
              <button
                type="button"
                onClick={() => onToggleSort('name')}
                className="inline-flex items-center gap-1 hover:text-[var(--vm-text-primary)]"
              >
                <span>Name</span>
                {sortField === 'name' && <SortIcon className="w-3 h-3 text-sky-400" />}
              </button>
            </th>
            <th className="py-1.5 px-2 font-medium w-20 hidden sm:table-cell">
              <button
                type="button"
                onClick={() => onToggleSort('type')}
                className="inline-flex items-center gap-1 hover:text-[var(--vm-text-primary)]"
              >
                <span>Type</span>
                {sortField === 'type' && <SortIcon className="w-3 h-3 text-sky-400" />}
              </button>
            </th>
            <th className="py-1.5 px-2 font-medium w-32 hidden lg:table-cell">
              <button
                type="button"
                onClick={() => onToggleSort('modified')}
                className="inline-flex items-center gap-1 hover:text-[var(--vm-text-primary)]"
              >
                <span>Modified</span>
                {sortField === 'modified' && <SortIcon className="w-3 h-3 text-sky-400" />}
              </button>
            </th>
            <th className="py-1.5 px-3 font-medium w-28 text-right">
              <button
                type="button"
                onClick={() => onToggleSort('size')}
                className="inline-flex items-center gap-1 hover:text-[var(--vm-text-primary)] ml-auto"
              >
                <span>Size</span>
                {sortField === 'size' && <SortIcon className="w-3 h-3 text-sky-400" />}
              </button>
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--vm-border)]/40">
          {items.map((item) => {
            const active = selectedId === item.id || Boolean(selectedIds?.includes(item.id));
            const isDropTarget = dropTargetId === item.id;
            const hasActions = Boolean(
              (item.canOpenFolder && onOpenFolder) ||
                (item.canRename && onRename) ||
                (item.canDelete && onDelete)
            );
            const typeText = item.isFolder
              ? 'Folder'
              : item.ext
                ? `.${typeFormat === 'upper' ? item.ext.toUpperCase() : item.ext}`
                : 'File';
            return (
              <tr
                key={item.id}
                {...makeDragProps(item)}
                onClick={(e) => onSelect(item.id, { shiftKey: e.shiftKey, ctrlKey: e.ctrlKey, metaKey: e.metaKey })}
                onDoubleClick={() => onActivate(item.id)}
                className={`group cursor-pointer select-none transition-colors ${
                  isDropTarget
                    ? 'bg-sky-500/30 ring-1 ring-inset ring-sky-400 text-[var(--vm-text-primary)]'
                    : active
                      ? 'bg-sky-500/20 text-[var(--vm-text-primary)]'
                      : 'hover:bg-[var(--vm-bg-elevated)]/60 text-[var(--vm-text-secondary)]'
                }`}
              >
                <td className="py-1.5 px-3">
                  <div className="flex items-center gap-2 min-w-0">
                    {renderFileGlyph(item.ext, item.isFolder, 'w-4 h-4')}
                    <span className="truncate font-medium">{item.name}</span>
                  </div>
                </td>
                <td className="py-1.5 px-2 text-[10px] font-mono text-[var(--vm-text-muted)] hidden sm:table-cell">
                  {typeText}
                </td>
                <td className="py-1.5 px-2 text-[var(--vm-text-muted)] font-mono text-[10px] hidden lg:table-cell">
                  {item.modifiedLabel || '—'}
                </td>
                <td className="py-1.5 px-3 text-right">
                  {hasActions ? (
                    <div className="inline-flex items-center justify-end gap-1.5">
                      {!item.isFolder && (
                        <span className="text-[10px] font-mono text-[var(--vm-text-muted)] group-hover:hidden">
                          {item.sizeLabel}
                        </span>
                      )}
                      {item.canOpenFolder && onOpenFolder && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onOpenFolder(item.id);
                          }}
                          className="text-[10px] text-sky-400 hover:underline"
                        >
                          Open
                        </button>
                      )}
                      {item.canRename && onRename && (
                        <button
                          type="button"
                          title={item.renameTitle ?? 'Rename'}
                          aria-label={item.renameTitle ?? `Rename ${item.name}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            onRename(item.id);
                          }}
                          className={`p-0.5 rounded text-[var(--vm-text-muted)] hover:text-sky-400 ${
                            item.isFolder ? '' : active ? 'inline-flex' : 'hidden group-hover:inline-flex'
                          }`}
                        >
                          <Pencil className="w-3 h-3" />
                        </button>
                      )}
                      {item.canDelete && onDelete && (
                        <button
                          type="button"
                          title={item.deleteTitle ?? 'Delete'}
                          aria-label={item.deleteTitle ?? `Delete ${item.name}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            onDelete(item.id);
                          }}
                          className={`p-0.5 rounded text-[var(--vm-text-muted)] hover:text-rose-400 ${
                            item.isFolder ? '' : active ? 'inline-flex' : 'hidden group-hover:inline-flex'
                          }`}
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  ) : (
                    <span className="text-[10px] font-mono text-[var(--vm-text-muted)]">
                      {item.sizeLabel}
                    </span>
                  )}
                </td>
              </tr>
            );
          })}
          {items.length === 0 && (
            <tr>
              <td colSpan={4} className="py-12 px-4 text-center text-xs text-[var(--vm-text-muted)] space-y-2">
                <div>{emptyMessage}</div>
                {emptyHint && <div className="text-[11px]">{emptyHint}</div>}
              </td>
            </tr>
          )}
        </tbody>
      </table>
    );
  }

  return (
    <div className={`p-3 grid ${gridColumnsClass}`}>
      {items.map((item) => {
        const active = selectedId === item.id || Boolean(selectedIds?.includes(item.id));
        const isDropTarget = dropTargetId === item.id;
        return (
          <div
            key={item.id}
            role="button"
            tabIndex={0}
            {...makeDragProps(item)}
            onClick={(e) => onSelect(item.id, { shiftKey: e.shiftKey, ctrlKey: e.ctrlKey, metaKey: e.metaKey })}
            onDoubleClick={() => onActivate(item.id)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onActivate(item.id);
              }
            }}
            className={`group relative p-2 rounded-lg border text-left transition-colors cursor-pointer flex flex-col gap-1.5 ${
              isDropTarget
                ? 'border-sky-400 bg-sky-500/30 ring-1 ring-sky-400 text-[var(--vm-text-primary)]'
                : active
                  ? 'border-sky-500 bg-sky-500/15 text-[var(--vm-text-primary)]'
                  : 'border-[var(--vm-border)] bg-[var(--vm-bg-app)]/50 hover:bg-[var(--vm-bg-elevated)]'
            }`}
          >
            {((item.canRename && onRename) || (item.canDelete && onDelete)) && (
              <div
                className={`absolute top-1.5 right-1.5 flex items-center gap-0.5 rounded bg-[var(--vm-bg-app)]/90 border border-[var(--vm-border)] p-0.5 ${
                  active ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                } transition-opacity`}
              >
                {item.canRename && onRename && (
                  <button
                    type="button"
                    title={item.renameTitle ?? 'Rename'}
                    aria-label={item.renameTitle ?? `Rename ${item.name}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      onRename(item.id);
                    }}
                    className="p-0.5 rounded text-[var(--vm-text-muted)] hover:text-sky-400"
                  >
                    <Pencil className="w-3 h-3" />
                  </button>
                )}
                {item.canDelete && onDelete && (
                  <button
                    type="button"
                    title={item.deleteTitle ?? 'Delete'}
                    aria-label={item.deleteTitle ?? `Delete ${item.name}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      onDelete(item.id);
                    }}
                    className="p-0.5 rounded text-[var(--vm-text-muted)] hover:text-rose-400"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                )}
              </div>
            )}
            <div className="aspect-[4/3] rounded bg-[var(--vm-bg-panel)] border border-[var(--vm-border)]/60 overflow-hidden flex items-center justify-center">
              {item.thumbnailUrl ? (
                <img
                  src={item.thumbnailUrl}
                  alt={item.name}
                  className="w-full h-full object-contain p-1"
                />
              ) : (
                renderFileGlyph(item.ext, item.isFolder, 'w-8 h-8')
              )}
            </div>
            <div className="text-[11px] font-medium truncate">{item.name}</div>
            <div className="text-[10px] font-mono text-[var(--vm-text-muted)] flex items-center justify-between">
              <span>{item.isFolder ? 'FOLDER' : item.ext ? `.${item.ext.toUpperCase()}` : 'FILE'}</span>
              <span>{item.sizeLabel}</span>
            </div>
          </div>
        );
      })}
      {items.length === 0 && (
        <div className="col-span-full py-12 text-center text-xs text-[var(--vm-text-muted)]">
          {emptyMessage}
        </div>
      )}
    </div>
  );
};
