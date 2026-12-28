import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useFocusTrap } from '../hooks/useFocusTrap';
import {
  ArrowUp,
  ChevronRight,
  Clock,
  FileImage,
  FileText,
  Folder,
  FolderOpen,
  FolderPlus,
  HardDrive,
  RotateCcw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { ProjectSummary } from '../engine/types';
import { listProjectsFromStore } from '../storage/projectStorage';
import {
  VirtualFsState,
  createVirtualFolder,
  deleteVirtualFolder,
  getFolderBreadcrumbs,
  listChildFolders,
  loadVirtualFs,
  saveVirtualFs,
} from '../storage/virtualFileSystem';
import { ConfirmDialog } from './ShellFeedback';

export interface OpenFileDialogProps {
  open: boolean;
  onCancel: () => void;
  onOpenProjectId: (projectId: string, name: string) => void;
  onBrowseNativePicker: (mode: 'project' | 'import') => void;
  hasRecovery?: boolean;
  onOpenRecovery?: () => void;
  mode?: 'open' | 'import';
}

const FILE_TYPE_FILTERS: Array<{ id: string; label: string; exts: string[] | null }> = [
  { id: 'all', label: 'All Supported Files', exts: null },
  { id: 'project', label: 'Vector Master Projects (.vmp, .vm, .vmpack)', exts: ['vmp', 'vm', 'vmpack'] },
  { id: 'vector', label: 'Vector & CAD (.svg, .pdf, .ai, .eps, .dxf)', exts: ['svg', 'pdf', 'ai', 'eps', 'dxf'] },
  { id: 'raster', label: 'Images (.png, .jpg, .webp)', exts: ['png', 'jpg', 'jpeg', 'webp'] },
];

function formatDateShort(iso: string): string {
  if (!iso) return 'Recent';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Recent';
  return `${d.getDate().toString().padStart(2, '0')}-${(d.getMonth() + 1).toString().padStart(2, '0')}-${d.getFullYear()} ${d.getHours().toString().padStart(2, '0')}:${d.getMinutes().toString().padStart(2, '0')}`;
}

export const OpenFileDialog: React.FC<OpenFileDialogProps> = ({
  open,
  onCancel,
  onOpenProjectId,
  onBrowseNativePicker,
  hasRecovery = false,
  onOpenRecovery,
  mode = 'open',
}) => {
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const [vfs, setVfs] = useState<VirtualFsState>(() => loadVirtualFs());
  const [currentFolderId, setCurrentFolderId] = useState<string | null>(null);
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [query, setQuery] = useState('');
  const [filterId, setFilterId] = useState<string>(mode === 'import' ? 'vector' : 'all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [filenameInput, setFilenameInput] = useState('');
  const [creatingFolder, setCreatingFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [folderError, setFolderError] = useState<string | null>(null);
  const [pendingDeleteFolder, setPendingDeleteFolder] = useState<{ id: string; name: string } | null>(null);
  useFocusTrap(dialogRef, open && !pendingDeleteFolder, onCancel);

  useEffect(() => {
    if (!open) return;
    setVfs(loadVirtualFs());
    setQuery('');
    setSelectedId(null);
    setFilenameInput('');
    setCreatingFolder(false);
    setNewFolderName('');
    setFolderError(null);
    setFilterId(mode === 'import' ? 'vector' : 'all');
    void listProjectsFromStore()
      .then((rows) => setProjects(rows))
      .catch(() => setProjects([]));
  }, [open, mode]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !pendingDeleteFolder) {
        e.preventDefault();
        onCancel();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onCancel, pendingDeleteFolder]);

  const breadcrumbs = useMemo(
    () => getFolderBreadcrumbs(vfs, currentFolderId),
    [vfs, currentFolderId]
  );
  const childFolders = useMemo(
    () => listChildFolders(vfs, currentFolderId),
    [vfs, currentFolderId]
  );

  const projectFolderMap = useMemo(() => {
    const map = new Map<string, string | null>();
    for (const f of vfs.files) {
      if (f.projectId) map.set(f.projectId, f.folderId);
    }
    return map;
  }, [vfs.files]);

  const visibleProjects = useMemo(() => {
    const q = query.trim().toLowerCase();
    const activeFilter = FILE_TYPE_FILTERS.find((f) => f.id === filterId) ?? FILE_TYPE_FILTERS[0];
    return projects.filter((p) => {
      const assignedFolder = projectFolderMap.get(p.id) ?? null;
      if (currentFolderId !== null && assignedFolder !== currentFolderId) return false;
      if (currentFolderId === null && assignedFolder !== null && !q) return false;
      if (activeFilter.exts && !activeFilter.exts.some((e) => e === 'vmp')) return false;
      if (q && !p.name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [projects, projectFolderMap, currentFolderId, filterId, query]);

  const visibleVirtualFiles = useMemo(() => {
    const q = query.trim().toLowerCase();
    const activeFilter = FILE_TYPE_FILTERS.find((f) => f.id === filterId) ?? FILE_TYPE_FILTERS[0];
    const projIds = new Set(projects.map((p) => p.id));
    return vfs.files.filter((f) => {
      if (f.projectId && projIds.has(f.projectId)) return false;
      if (f.folderId !== currentFolderId && !q) return false;
      if (activeFilter.exts && !activeFilter.exts.includes(f.format.toLowerCase())) return false;
      if (q && !f.name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [vfs.files, projects, currentFolderId, filterId, query]);

  if (!open) return null;

  const canGoUp = currentFolderId !== null;
  const goUp = () => {
    const cur = vfs.folders.find((f) => f.id === currentFolderId);
    setCurrentFolderId(cur?.parentId ?? null);
    setSelectedId(null);
  };

  const handleCreateFolder = () => {
    const res = createVirtualFolder(vfs, currentFolderId, newFolderName);
    if (res.error || !res.folder) {
      setFolderError(res.error ?? 'Unable to create folder.');
      return;
    }
    setVfs(res.state);
    saveVirtualFs(res.state);
    setCreatingFolder(false);
    setNewFolderName('');
    setFolderError(null);
  };

  const handleOpenSelected = () => {
    const target =
      projects.find((p) => p.id === selectedId) ??
      projects.find((p) => p.name.toLowerCase() === filenameInput.trim().toLowerCase());
    if (target) {
      onOpenProjectId(target.id, target.name);
      return;
    }
    onBrowseNativePicker(mode === 'import' ? 'import' : 'project');
  };

  return (
    <>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="vm-open-dialog-title"
        className="fixed inset-0 z-[130] flex items-center justify-center bg-black/65 backdrop-blur-[2px] p-3"
        onClick={onCancel}
      >
        <div
          ref={dialogRef}
          className="w-full max-w-[740px] max-h-[88vh] rounded-xl border border-[var(--vm-border)] bg-[var(--vm-bg-panel)] text-[var(--vm-text-primary)] shadow-2xl overflow-hidden flex flex-col"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div className="h-11 px-4 bg-[var(--vm-bg-app)] border-b border-[var(--vm-border)] flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <FolderOpen className="w-4 h-4 text-sky-400 shrink-0" />
              <h2 id="vm-open-dialog-title" className="text-sm font-semibold truncate">
                {mode === 'import' ? 'Import File' : 'Open File'}
              </h2>
            </div>
            <button
              type="button"
              aria-label="Close open dialog"
              onClick={onCancel}
              className="w-7 h-7 flex items-center justify-center rounded-md text-[var(--vm-text-secondary)] hover:bg-[var(--vm-bg-elevated)] hover:text-[var(--vm-text-primary)]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Breadcrumb & Toolbar */}
          <div className="px-3 py-2 bg-[var(--vm-bg-app)]/70 border-b border-[var(--vm-border)] flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={!canGoUp}
              onClick={goUp}
              title="Up One Folder"
              aria-label="Up one folder"
              className="h-7 w-7 rounded border border-[var(--vm-border)] flex items-center justify-center text-[var(--vm-text-secondary)] hover:bg-[var(--vm-bg-elevated)] disabled:opacity-35"
            >
              <ArrowUp className="w-3.5 h-3.5" />
            </button>

            <nav
              aria-label="Directory Breadcrumb"
              className="flex-1 min-w-[160px] h-7 px-2 rounded border border-[var(--vm-border)] bg-[var(--vm-bg-panel)] flex items-center gap-1 overflow-x-auto no-scrollbar text-[11px]"
            >
              {breadcrumbs.map((c, idx) => (
                <React.Fragment key={c.id ?? 'root'}>
                  {idx > 0 && <ChevronRight className="w-3 h-3 text-[var(--vm-text-muted)] shrink-0" />}
                  <button
                    type="button"
                    onClick={() => {
                      setCurrentFolderId(c.id);
                      setSelectedId(null);
                    }}
                    className={`px-1 rounded whitespace-nowrap hover:bg-[var(--vm-bg-elevated)] ${
                      idx === breadcrumbs.length - 1
                        ? 'font-semibold text-sky-400'
                        : 'text-[var(--vm-text-secondary)]'
                    }`}
                  >
                    {c.name}
                  </button>
                </React.Fragment>
              ))}
            </nav>

            <button
              type="button"
              onClick={() => {
                setCreatingFolder(true);
                setFolderError(null);
              }}
              className="h-7 px-2.5 rounded border border-[var(--vm-border)] bg-[var(--vm-bg-panel)] hover:bg-[var(--vm-bg-elevated)] text-[11px] flex items-center gap-1.5"
            >
              <FolderPlus className="w-3.5 h-3.5 text-amber-400" />
              <span>New Folder</span>
            </button>

            <div className="flex items-center gap-1.5 h-7 px-2 rounded border border-[var(--vm-border)] bg-[var(--vm-bg-panel)]">
              <Search className="w-3 h-3 text-[var(--vm-text-muted)]" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search files..."
                className="w-28 sm:w-36 bg-transparent text-[11px] outline-none text-[var(--vm-text-primary)]"
              />
            </div>
          </div>

          {creatingFolder && (
            <div className="px-3 py-2 bg-sky-500/10 border-b border-sky-500/30 flex flex-wrap items-center gap-2 text-xs">
              <FolderPlus className="w-3.5 h-3.5 text-sky-400 shrink-0" />
              <input
                type="text"
                autoFocus
                value={newFolderName}
                onChange={(e) => {
                  setNewFolderName(e.target.value);
                  setFolderError(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleCreateFolder();
                  } else if (e.key === 'Escape') {
                    setCreatingFolder(false);
                  }
                }}
                placeholder="Folder name..."
                className="h-7 px-2 rounded border border-[var(--vm-border)] bg-[var(--vm-bg-app)] text-xs text-[var(--vm-text-primary)] outline-none focus:border-sky-500"
              />
              <button
                type="button"
                onClick={handleCreateFolder}
                className="h-7 px-3 rounded bg-sky-600 hover:bg-sky-500 text-white text-xs font-medium"
              >
                Create
              </button>
              <button
                type="button"
                onClick={() => setCreatingFolder(false)}
                className="h-7 px-2 rounded text-[var(--vm-text-muted)] hover:text-[var(--vm-text-primary)] text-xs"
              >
                Cancel
              </button>
              {folderError && <span className="text-[11px] text-rose-400">{folderError}</span>}
            </div>
          )}

          {/* Main Browser Area */}
          <div className="flex-1 min-h-[260px] flex overflow-hidden">
            {/* Left Sidebar */}
            <div className="w-44 shrink-0 border-r border-[var(--vm-border)] bg-[var(--vm-bg-app)]/50 p-2 space-y-1 hidden sm:block overflow-y-auto">
              <button
                type="button"
                onClick={() => {
                  setCurrentFolderId(null);
                  setSelectedId(null);
                }}
                className={`w-full h-7 px-2 rounded text-[11px] flex items-center gap-2 ${
                  currentFolderId === null
                    ? 'bg-sky-500/20 text-sky-300 font-medium'
                    : 'text-[var(--vm-text-secondary)] hover:bg-[var(--vm-bg-elevated)]'
                }`}
              >
                <Clock className="w-3.5 h-3.5" />
                <span>Workspace Root</span>
              </button>
              {vfs.folders
                .filter((f) => f.parentId === null)
                .map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => {
                      setCurrentFolderId(f.id);
                      setSelectedId(null);
                    }}
                    className={`w-full h-7 px-2 rounded text-[11px] flex items-center gap-2 ${
                      currentFolderId === f.id
                        ? 'bg-sky-500/20 text-sky-300 font-medium'
                        : 'text-[var(--vm-text-secondary)] hover:bg-[var(--vm-bg-elevated)]'
                    }`}
                  >
                    <Folder className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                    <span className="truncate">{f.name}</span>
                  </button>
                ))}
              <div className="pt-2 mt-2 border-t border-[var(--vm-border)] space-y-1">
                <button
                  type="button"
                  onClick={() => onBrowseNativePicker(mode === 'import' ? 'import' : 'project')}
                  className="w-full h-7 px-2 rounded text-[11px] flex items-center gap-2 text-sky-400 hover:bg-sky-500/10"
                >
                  <HardDrive className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">Browse This PC...</span>
                </button>
                {hasRecovery && onOpenRecovery && (
                  <button
                    type="button"
                    onClick={onOpenRecovery}
                    className="w-full h-7 px-2 rounded text-[11px] flex items-center gap-2 text-amber-400 hover:bg-amber-500/10"
                  >
                    <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">Project Recovery</span>
                  </button>
                )}
              </div>
            </div>

            {/* File Table */}
            <div className="flex-1 overflow-y-auto">
              <table className="w-full text-left text-[11.5px] border-collapse">
                <thead className="sticky top-0 bg-[var(--vm-bg-app)] border-b border-[var(--vm-border)] text-[var(--vm-text-muted)] text-[10.5px]">
                  <tr>
                    <th className="py-1.5 px-3 font-medium">Name</th>
                    <th className="py-1.5 px-2 font-medium w-20">Type</th>
                    <th className="py-1.5 px-2 font-medium w-32 hidden md:table-cell">Modified</th>
                    <th className="py-1.5 px-2 font-medium w-16 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--vm-border)]/40">
                  {childFolders.map((folder) => (
                    <tr
                      key={folder.id}
                      onDoubleClick={() => {
                        setCurrentFolderId(folder.id);
                        setSelectedId(null);
                      }}
                      onClick={() => setSelectedId(folder.id)}
                      className={`cursor-pointer ${
                        selectedId === folder.id
                          ? 'bg-sky-500/15 text-[var(--vm-text-primary)]'
                          : 'hover:bg-[var(--vm-bg-elevated)]/60'
                      }`}
                    >
                      <td className="py-2 px-3">
                        <div className="flex items-center gap-2 font-medium">
                          <Folder className="w-4 h-4 text-amber-400 shrink-0" />
                          <span className="truncate">{folder.name}</span>
                        </div>
                      </td>
                      <td className="py-2 px-2 text-[var(--vm-text-muted)] text-[10.5px]">Folder</td>
                      <td className="py-2 px-2 text-[var(--vm-text-muted)] font-mono text-[10px] hidden md:table-cell">
                        {formatDateShort(folder.createdAt)}
                      </td>
                      <td className="py-2 px-2 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setCurrentFolderId(folder.id);
                            }}
                            className="text-[10px] text-sky-400 hover:underline px-1"
                          >
                            Open
                          </button>
                          <button
                            type="button"
                            title="Delete Folder"
                            onClick={(e) => {
                              e.stopPropagation();
                              setPendingDeleteFolder({ id: folder.id, name: folder.name });
                            }}
                            className="p-0.5 rounded text-[var(--vm-text-muted)] hover:text-rose-400"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}

                  {visibleProjects.map((proj) => (
                    <tr
                      key={proj.id}
                      onClick={() => {
                        setSelectedId(proj.id);
                        setFilenameInput(proj.name);
                      }}
                      onDoubleClick={() => onOpenProjectId(proj.id, proj.name)}
                      className={`cursor-pointer ${
                        selectedId === proj.id
                          ? 'bg-sky-500/20 text-[var(--vm-text-primary)]'
                          : 'hover:bg-[var(--vm-bg-elevated)]/60'
                      }`}
                    >
                      <td className="py-2 px-3">
                        <div className="flex items-center gap-2">
                          <img src="./icons/icon-64.png" alt="" className="w-4 h-4 object-contain shrink-0" draggable={false} />
                          <span className="truncate font-medium">{proj.name}</span>
                        </div>
                      </td>
                      <td className="py-2 px-2 text-[var(--vm-text-muted)] font-mono text-[10px]">.VMP</td>
                      <td className="py-2 px-2 text-[var(--vm-text-muted)] font-mono text-[10px] hidden md:table-cell">
                        {formatDateShort(proj.updatedAt)}
                      </td>
                      <td className="py-2 px-2 text-right text-[10px] font-mono text-[var(--vm-text-muted)]">
                        {proj.objectCount} obj
                      </td>
                    </tr>
                  ))}

                  {visibleVirtualFiles.map((file) => (
                    <tr key={file.id} className="opacity-80">
                      <td className="py-2 px-3">
                        <div className="flex items-center gap-2">
                          {['png', 'jpg', 'jpeg', 'webp'].includes(file.format) ? (
                            <FileImage className="w-4 h-4 text-emerald-400 shrink-0" />
                          ) : (
                            <FileText className="w-4 h-4 text-amber-300 shrink-0" />
                          )}
                          <span className="truncate">{file.name}</span>
                        </div>
                      </td>
                      <td className="py-2 px-2 uppercase text-[10px] font-mono text-[var(--vm-text-muted)]">
                        .{file.format}
                      </td>
                      <td className="py-2 px-2 text-[var(--vm-text-muted)] font-mono text-[10px] hidden md:table-cell">
                        {formatDateShort(file.updatedAt)}
                      </td>
                      <td className="py-2 px-2 text-right text-[10px] text-[var(--vm-text-muted)]">
                        Exported
                      </td>
                    </tr>
                  ))}

                  {childFolders.length === 0 && visibleProjects.length === 0 && visibleVirtualFiles.length === 0 && (
                    <tr>
                      <td colSpan={4} className="py-10 text-center text-xs text-[var(--vm-text-muted)]">
                        No matching files in this folder. Click <strong>Browse This PC...</strong> to open a file from disk.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Footer: Filename input, Extension filter & Action buttons */}
          <div className="px-4 py-3 bg-[var(--vm-bg-app)] border-t border-[var(--vm-border)] space-y-2.5 shrink-0">
            <div className="grid grid-cols-1 sm:grid-cols-[80px_1fr_auto] gap-2 items-center">
              <label htmlFor="vm-open-filename" className="text-xs text-[var(--vm-text-secondary)]">
                File name:
              </label>
              <input
                id="vm-open-filename"
                type="text"
                value={filenameInput}
                onChange={(e) => setFilenameInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleOpenSelected();
                  }
                }}
                placeholder="Select a project or browse PC..."
                className="h-8 px-2.5 rounded-md border border-[var(--vm-border)] bg-[var(--vm-bg-panel)] text-xs text-[var(--vm-text-primary)] outline-none focus:border-sky-500"
              />
              <select
                aria-label="File type filter"
                value={filterId}
                onChange={(e) => setFilterId(e.target.value)}
                className="h-8 px-2 rounded-md border border-[var(--vm-border)] bg-[var(--vm-bg-panel)] text-xs text-[var(--vm-text-primary)] outline-none focus:border-sky-500"
              >
                {FILE_TYPE_FILTERS.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => onBrowseNativePicker(mode === 'import' ? 'import' : 'project')}
                className="h-8 px-3 rounded-md border border-[var(--vm-border)] bg-[var(--vm-bg-panel)] hover:bg-[var(--vm-bg-elevated)] text-xs flex items-center gap-1.5"
              >
                <HardDrive className="w-3.5 h-3.5 text-sky-400" />
                <span>Browse This PC...</span>
              </button>
              <div className="flex items-center gap-2 ml-auto">
                <button
                  type="button"
                  onClick={onCancel}
                  className="h-8 px-4 rounded-md border border-[var(--vm-border)] bg-[var(--vm-bg-elevated)] hover:bg-[var(--vm-bg-panel)] text-xs"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleOpenSelected}
                  className="h-8 px-5 rounded-md bg-sky-600 hover:bg-sky-500 text-xs font-medium text-white"
                >
                  {mode === 'import' ? 'Import' : 'Open'}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(pendingDeleteFolder)}
        title="Delete Folder?"
        message={`Delete folder "${pendingDeleteFolder?.name ?? ''}"? Any files inside will be moved safely to the Workspace root.`}
        variant="danger"
        confirmLabel="Delete Folder"
        onCancel={() => setPendingDeleteFolder(null)}
        onConfirm={() => {
          if (pendingDeleteFolder) {
            const next = deleteVirtualFolder(vfs, pendingDeleteFolder.id);
            setVfs(next);
            saveVirtualFs(next);
            if (currentFolderId === pendingDeleteFolder.id) setCurrentFolderId(null);
          }
          setPendingDeleteFolder(null);
        }}
      />
    </>
  );
};
