import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ChevronRight,
  Download,
  ExternalLink,
  Folder,
  FolderOpen,
  FolderPlus,
  HardDrive,
  Info,
  LayoutGrid,
  List,
  PanelRight,
  Search,
  X,
} from 'lucide-react';
import { useFocusTrap } from '../hooks/useFocusTrap';
import { ProjectSummary } from '../engine/types';
import {
  ProjectSaveFormat,
  ProjectSaveMode,
  UNIVERSAL_SAVE_FORMATS,
  getProjectFormatMeta,
  inferSaveFormatFromFilename,
  sanitizeSaveFilename,
} from '../storage/localFileSaver';
import { listProjectsFromStore } from '../storage/projectStorage';
import {
  VirtualFolder,
  VirtualFsState,
  createVirtualFolder,
  detectFileCollision,
  getFolderBreadcrumbs,
  listChildFolders,
  loadVirtualFs,
  saveVirtualFs,
  upsertVirtualFile,
} from '../storage/virtualFileSystem';
import {
  BrowserSortDirection,
  BrowserSortField,
  formatFileSize,
  getFileExtension,
  sortBrowserEntries,
  svgTextToDataUrl,
} from '../storage/openFilePreview';
import { ConfirmDialog } from './ShellFeedback';
import { renderFileGlyph } from './OpenFilePreviewPane';

interface LocalFsEntryHandle {
  kind: 'file' | 'directory';
  name: string;
}

interface LocalFsFileHandle extends LocalFsEntryHandle {
  kind: 'file';
  getFile: () => Promise<File>;
}

interface LocalFsDirectoryHandle extends LocalFsEntryHandle {
  kind: 'directory';
  values: () => AsyncIterable<LocalFsFileHandle | LocalFsDirectoryHandle>;
}

interface LocalEntryRow {
  id: string;
  name: string;
  kind: 'file' | 'directory';
  ext: string;
  sizeBytes?: number;
  modifiedMs: number;
  handle: LocalFsFileHandle | LocalFsDirectoryHandle;
}

interface NavLocation {
  source: 'workspace' | 'local';
  folderId: string | null;
  localDepth: number;
}

interface SaveBrowserRow {
  id: string;
  name: string;
  isFolder: boolean;
  kind: 'folder' | 'project' | 'local-dir' | 'local-file';
  ext: string;
  modifiedMs: number;
  modifiedIso: string;
  sizeValue: number;
  sizeLabel: string;
  project?: ProjectSummary;
  virtualFolder?: VirtualFolder;
  localEntry?: LocalEntryRow;
}

export interface SaveDialogExtraOptions {
  scale: number;
  quality: number;
  transparentBg: boolean;
  allArtboards: boolean;
  includePrintMarks: boolean;
}

interface SaveFileDialogProps {
  open: boolean;
  mode: ProjectSaveMode;
  initialName: string;
  initialFormat: ProjectSaveFormat;
  reason?: 'unsupported' | 'iframe-blocked' | 'error';
  currentPreviewSvg?: string;
  currentDimensions?: { width: number; height: number };
  currentObjectCount?: number;
  onCancel: () => void;
  onSaveToBrowserOnly: () => void;
  onConfirmSave: (
    filename: string,
    format: ProjectSaveFormat,
    useNativePickerIfAvailable: boolean,
    extraOptions: SaveDialogExtraOptions
  ) => void;
}

const MODE_TITLES: Record<ProjectSaveMode, string> = {
  save: 'Save',
  'save-as': 'Save As',
  'save-copy': 'Save a Copy',
  'save-vm': 'Save .vm Package',
  'export-vmpack': 'Export .vmpack Archive',
};

const PROJECT_FORMATS = UNIVERSAL_SAVE_FORMATS.filter((f) => getProjectFormatMeta(f).category === 'project');
const VECTOR_FORMATS = UNIVERSAL_SAVE_FORMATS.filter((f) => getProjectFormatMeta(f).category === 'vector');
const RASTER_FORMATS = UNIVERSAL_SAVE_FORMATS.filter((f) => getProjectFormatMeta(f).category === 'raster');

function formatDateShort(msOrIso: number | string): string {
  if (!msOrIso) return 'Today';
  const d = new Date(msOrIso);
  if (Number.isNaN(d.getTime())) return 'Today';
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${dd}-${mm}-${yyyy} ${hh}:${min}`;
}

function stripKnownExtension(raw: string): string {
  return (raw || 'Untitled')
    .replace(/\.(vmp|vmpack|vm|pdf|ai|svg|eps|dxf|png|jpe?g|webp|json)$/i, '')
    .trim() || 'Untitled';
}

export const SaveFileDialog: React.FC<SaveFileDialogProps> = ({
  open,
  mode,
  initialName,
  initialFormat,
  reason,
  currentPreviewSvg,
  currentDimensions,
  currentObjectCount,
  onCancel,
  onSaveToBrowserOnly,
  onConfirmSave,
}) => {
  const dialogRef = useRef<HTMLFormElement | null>(null);
  useFocusTrap(dialogRef, open, onCancel);

  const [nameInput, setNameInput] = useState(initialName);
  const [format, setFormat] = useState<ProjectSaveFormat>(initialFormat);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [savedProjects, setSavedProjects] = useState<ProjectSummary[]>([]);
  const [selectedRowId, setSelectedRowId] = useState<string | null>(null);
  const [sortField, setSortField] = useState<BrowserSortField>('name');
  const [sortDir, setSortDir] = useState<BrowserSortDirection>('asc');
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list');
  const [showPreview, setShowPreview] = useState<boolean>(true);

  const [scale, setScale] = useState<number>(2);
  const [quality, setQuality] = useState<number>(92);
  const [transparentBg, setTransparentBg] = useState<boolean>(true);
  const [allArtboards, setAllArtboards] = useState<boolean>(false);
  const [includePrintMarks, setIncludePrintMarks] = useState<boolean>(false);

  const [vfs, setVfs] = useState<VirtualFsState>(() => loadVirtualFs());
  const [localStack, setLocalStack] = useState<LocalFsDirectoryHandle[]>([]);
  const [localEntries, setLocalEntries] = useState<LocalEntryRow[]>([]);
  const [localNotice, setLocalNotice] = useState<string | null>(null);
  const [loadingLocal, setLoadingLocal] = useState(false);

  const [history, setHistory] = useState<NavLocation[]>([
    { source: 'workspace', folderId: 'fld_projects', localDepth: 0 },
  ]);
  const [historyIndex, setHistoryIndex] = useState<number>(0);

  const [creatingFolder, setCreatingFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [folderError, setFolderError] = useState<string | null>(null);
  const [overwriteTarget, setOverwriteTarget] = useState<string | null>(null);
  const [existingImageUrl, setExistingImageUrl] = useState<string | null>(null);
  const existingBlobUrlRef = useRef<string | null>(null);

  const currentLoc = history[historyIndex] ?? { source: 'workspace', folderId: 'fld_projects', localDepth: 0 };
  const currentFolderId = currentLoc.source === 'workspace' ? currentLoc.folderId : null;

  const isIframeBlocked = reason === 'iframe-blocked';
  const canBrowseLocalDir =
    !isIframeBlocked &&
    typeof window !== 'undefined' &&
    typeof (window as unknown as { showDirectoryPicker?: unknown }).showDirectoryPicker === 'function';
  const canTryPicker =
    !isIframeBlocked &&
    typeof window !== 'undefined' &&
    typeof (window as unknown as { showSaveFilePicker?: unknown }).showSaveFilePicker === 'function';

  const loadLocalDirectory = useCallback(async (dirHandle: LocalFsDirectoryHandle) => {
    setLoadingLocal(true);
    setLocalNotice(null);
    try {
      const next: LocalEntryRow[] = [];
      for await (const entry of dirHandle.values()) {
        if (entry.kind === 'directory') {
          next.push({
            id: `ldir:${entry.name}`,
            name: entry.name,
            kind: 'directory',
            ext: '',
            modifiedMs: 0,
            handle: entry,
          });
        } else {
          let sizeBytes: number | undefined;
          let modifiedMs = 0;
          try {
            const f = await entry.getFile();
            sizeBytes = f.size;
            modifiedMs = f.lastModified;
          } catch {
            // Permission or transient metadata read error
          }
          next.push({
            id: `lfile:${entry.name}`,
            name: entry.name,
            kind: 'file',
            ext: getFileExtension(entry.name),
            sizeBytes,
            modifiedMs,
            handle: entry,
          });
        }
      }
      setLocalEntries(next);
    } catch {
      setLocalNotice('Could not read files in this local folder.');
      setLocalEntries([]);
    } finally {
      setLoadingLocal(false);
    }
  }, []);

  const navigateTo = useCallback(
    (loc: NavLocation) => {
      setHistory((prev) => [...prev.slice(0, historyIndex + 1), loc]);
      setHistoryIndex((idx) => idx + 1);
      setSelectedRowId(null);
      setLocalNotice(null);
    },
    [historyIndex]
  );

  const handleBack = useCallback(() => {
    if (historyIndex <= 0) return;
    const nextIdx = historyIndex - 1;
    const target = history[nextIdx];
    setHistoryIndex(nextIdx);
    setSelectedRowId(null);
    if (target?.source === 'local' && localStack[target.localDepth]) {
      void loadLocalDirectory(localStack[target.localDepth]);
    }
  }, [history, historyIndex, localStack, loadLocalDirectory]);

  const handleForward = useCallback(() => {
    if (historyIndex >= history.length - 1) return;
    const nextIdx = historyIndex + 1;
    const target = history[nextIdx];
    setHistoryIndex(nextIdx);
    setSelectedRowId(null);
    if (target?.source === 'local' && localStack[target.localDepth]) {
      void loadLocalDirectory(localStack[target.localDepth]);
    }
  }, [history, historyIndex, localStack, loadLocalDirectory]);

  const handleUp = useCallback(() => {
    if (currentLoc.source === 'workspace') {
      if (currentLoc.folderId === null) return;
      const cur = vfs.folders.find((f) => f.id === currentLoc.folderId);
      navigateTo({ source: 'workspace', folderId: cur?.parentId ?? null, localDepth: 0 });
    } else if (currentLoc.source === 'local') {
      if (currentLoc.localDepth > 0) {
        const nextDepth = currentLoc.localDepth - 1;
        const parentDir = localStack[nextDepth];
        if (parentDir) {
          void loadLocalDirectory(parentDir);
          navigateTo({ source: 'local', folderId: null, localDepth: nextDepth });
        }
      } else {
        navigateTo({ source: 'workspace', folderId: 'fld_projects', localDepth: 0 });
      }
    }
  }, [currentLoc, vfs.folders, navigateTo, localStack, loadLocalDirectory]);

  const handlePickLocalFolder = useCallback(async () => {
    if (!canBrowseLocalDir) {
      setLocalNotice(
        isIframeBlocked
          ? 'Open Vector Master in a new tab to browse local PC folders directly.'
          : 'Your browser does not support folder browsing here — use Download or Choose Folder & Save.'
      );
      return;
    }
    try {
      const picker = (window as unknown as {
        showDirectoryPicker: (opts?: { mode?: 'read' | 'readwrite' }) => Promise<LocalFsDirectoryHandle>;
      }).showDirectoryPicker;
      const dirHandle = await picker({ mode: 'readwrite' });
      setLocalStack([dirHandle]);
      await loadLocalDirectory(dirHandle);
      navigateTo({ source: 'local', folderId: null, localDepth: 0 });
    } catch (err) {
      const e = err as { name?: string };
      if (e?.name === 'AbortError') return;
      setLocalNotice('Local folder browsing was blocked by the browser or preview frame.');
    }
  }, [canBrowseLocalDir, isIframeBlocked, loadLocalDirectory, navigateTo]);

  useEffect(() => {
    if (!open) return;
    setNameInput(stripKnownExtension(initialName));
    setFormat(initialFormat);
    setSearchQuery('');
    setSelectedRowId(null);
    setTransparentBg(initialFormat === 'png' || initialFormat === 'webp');
    setVfs(loadVirtualFs());
    setHistory([{ source: 'workspace', folderId: 'fld_projects', localDepth: 0 }]);
    setHistoryIndex(0);
    setLocalNotice(null);
    setCreatingFolder(false);
    setNewFolderName('');
    setFolderError(null);
    setOverwriteTarget(null);
    void listProjectsFromStore()
      .then((rows) => setSavedProjects(rows))
      .catch(() => setSavedProjects([]));
  }, [open, initialName, initialFormat]);

  useEffect(() => {
    return () => {
      if (existingBlobUrlRef.current) {
        URL.revokeObjectURL(existingBlobUrlRef.current);
        existingBlobUrlRef.current = null;
      }
    };
  }, []);

  const currentDocPreviewUrl = useMemo(() => {
    if (!open || !currentPreviewSvg) return null;
    return svgTextToDataUrl(currentPreviewSvg);
  }, [open, currentPreviewSvg]);

  const rows = useMemo<SaveBrowserRow[]>(() => {
    const q = searchQuery.trim().toLowerCase();
    const list: SaveBrowserRow[] = [];

    if (currentLoc.source === 'workspace') {
      for (const folder of listChildFolders(vfs, currentLoc.folderId)) {
        list.push({
          id: `fld:${folder.id}`,
          name: folder.name,
          isFolder: true,
          kind: 'folder',
          ext: '',
          modifiedMs: folder.createdAt ? new Date(folder.createdAt).getTime() || 0 : 0,
          modifiedIso: folder.createdAt,
          sizeValue: 0,
          sizeLabel: 'Folder',
          virtualFolder: folder,
        });
      }
      for (const proj of savedProjects) {
        list.push({
          id: `proj:${proj.id}`,
          name: proj.name,
          isFolder: false,
          kind: 'project',
          ext: 'vmp',
          modifiedMs: proj.updatedAt ? new Date(proj.updatedAt).getTime() || 0 : 0,
          modifiedIso: proj.updatedAt,
          sizeValue: proj.objectCount,
          sizeLabel: `${proj.objectCount} obj`,
          project: proj,
        });
      }
    } else if (currentLoc.source === 'local') {
      for (const entry of localEntries) {
        list.push({
          id: entry.id,
          name: entry.name,
          isFolder: entry.kind === 'directory',
          kind: entry.kind === 'directory' ? 'local-dir' : 'local-file',
          ext: entry.ext,
          modifiedMs: entry.modifiedMs,
          modifiedIso: entry.modifiedMs ? new Date(entry.modifiedMs).toISOString() : '',
          sizeValue: entry.sizeBytes ?? 0,
          sizeLabel: entry.kind === 'directory' ? 'Folder' : formatFileSize(entry.sizeBytes),
          localEntry: entry,
        });
      }
    }

    const filtered = q ? list.filter((r) => r.name.toLowerCase().includes(q)) : list;
    return sortBrowserEntries(filtered, sortField, sortDir);
  }, [currentLoc, vfs, savedProjects, localEntries, searchQuery, sortField, sortDir]);

  const finalFilename = sanitizeSaveFilename(nameInput, format);
  const baseNameLower = stripKnownExtension(finalFilename).toLowerCase();

  const collidingProject = useMemo(() => {
    return (
      savedProjects.find(
        (p) =>
          p.name.trim().toLowerCase() === baseNameLower ||
          p.name.trim().toLowerCase() === finalFilename.trim().toLowerCase()
      ) ?? null
    );
  }, [savedProjects, baseNameLower, finalFilename]);

  const collidingLocalFile = useMemo(() => {
    if (currentLoc.source !== 'local') return null;
    return (
      localEntries.find(
        (e) => e.kind === 'file' && e.name.trim().toLowerCase() === finalFilename.trim().toLowerCase()
      ) ?? null
    );
  }, [currentLoc.source, localEntries, finalFilename]);

  const hasVfsCollision =
    currentLoc.source === 'workspace' && detectFileCollision(vfs, currentFolderId, finalFilename);
  const hasAnyCollision = Boolean(
    hasVfsCollision || collidingLocalFile || (mode !== 'save' && collidingProject)
  );

  const selectedRow = useMemo(
    () => rows.find((r) => r.id === selectedRowId) ?? null,
    [rows, selectedRowId]
  );

  const compareTarget = useMemo(() => {
    if (collidingProject) return { kind: 'project' as const, project: collidingProject, localFile: null };
    if (collidingLocalFile) return { kind: 'local' as const, project: null, localFile: collidingLocalFile };
    if (selectedRow?.project) return { kind: 'project' as const, project: selectedRow.project, localFile: null };
    if (selectedRow?.localEntry?.kind === 'file') {
      return { kind: 'local' as const, project: null, localFile: selectedRow.localEntry };
    }
    return null;
  }, [collidingProject, collidingLocalFile, selectedRow]);

  useEffect(() => {
    if (existingBlobUrlRef.current) {
      URL.revokeObjectURL(existingBlobUrlRef.current);
      existingBlobUrlRef.current = null;
    }
    if (!open || !compareTarget) {
      setExistingImageUrl(null);
      return;
    }
    if (compareTarget.kind === 'project' && compareTarget.project.previewSvg) {
      setExistingImageUrl(svgTextToDataUrl(compareTarget.project.previewSvg));
      return;
    }
    if (compareTarget.kind === 'local' && compareTarget.localFile?.handle.kind === 'file') {
      let cancelled = false;
      const fileHandle = compareTarget.localFile.handle;
      const ext = compareTarget.localFile.ext;
      void fileHandle
        .getFile()
        .then(async (f) => {
          if (cancelled) return;
          if (ext === 'svg') {
            const text = await f.text();
            if (!cancelled) setExistingImageUrl(svgTextToDataUrl(text));
          } else if (['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp'].includes(ext)) {
            const url = URL.createObjectURL(f);
            if (cancelled) {
              URL.revokeObjectURL(url);
            } else {
              existingBlobUrlRef.current = url;
              setExistingImageUrl(url);
            }
          } else {
            setExistingImageUrl(null);
          }
        })
        .catch(() => {
          if (!cancelled) setExistingImageUrl(null);
        });
      return () => {
        cancelled = true;
      };
    }
    setExistingImageUrl(null);
  }, [open, compareTarget]);

  const handleSortClick = (field: BrowserSortField) => {
    if (sortField === field) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else {
      setSortField(field);
      setSortDir(field === 'modified' || field === 'size' ? 'desc' : 'asc');
    }
  };

  const handleRowActivate = async (row: SaveBrowserRow) => {
    if (row.kind === 'folder' && row.virtualFolder) {
      navigateTo({ source: 'workspace', folderId: row.virtualFolder.id, localDepth: 0 });
      return;
    }
    if (row.kind === 'local-dir' && row.localEntry?.handle.kind === 'directory') {
      const nextDepth = currentLoc.localDepth + 1;
      const dirHandle = row.localEntry.handle;
      setLocalStack((prev) => [...prev.slice(0, nextDepth), dirHandle]);
      await loadLocalDirectory(dirHandle);
      navigateTo({ source: 'local', folderId: null, localDepth: nextDepth });
      return;
    }
    setNameInput(stripKnownExtension(row.name));
    if (row.ext) {
      const detected = inferSaveFormatFromFilename(row.name, format);
      if (detected !== format) setFormat(detected);
    }
  };

  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      if (!open) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      const isInput = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';

      if (e.key === 'Escape') {
        if (creatingFolder) {
          e.preventDefault();
          setCreatingFolder(false);
          return;
        }
        e.preventDefault();
        onCancel();
        return;
      }
      if (isInput) return;

      if (e.key === 'Backspace') {
        e.preventDefault();
        handleUp();
      } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        if (rows.length === 0) return;
        e.preventDefault();
        const curIdx = rows.findIndex((r) => r.id === selectedRowId);
        const nextIdx =
          e.key === 'ArrowDown'
            ? curIdx < rows.length - 1 ? curIdx + 1 : 0
            : curIdx > 0 ? curIdx - 1 : rows.length - 1;
        const target = rows[nextIdx];
        if (target) {
          setSelectedRowId(target.id);
          if (!target.isFolder) setNameInput(stripKnownExtension(target.name));
        }
      }
    },
    [open, creatingFolder, onCancel, handleUp, rows, selectedRowId]
  );

  useEffect(() => {
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleKeyDown]);

  if (!open) return null;

  const meta = getProjectFormatMeta(format);
  const isRaster = meta.category === 'raster';
  const isPrintDoc = format === 'pdf' || format === 'ai';
  const breadcrumbs = currentLoc.source === 'workspace' ? getFolderBreadcrumbs(vfs, currentFolderId) : [];

  const handleNameChange = (value: string) => {
    setNameInput(value);
    const detected = inferSaveFormatFromFilename(value, format);
    if (detected !== format && /\.[a-z0-9]{2,6}$/i.test(value.trim())) {
      setFormat(detected);
    }
  };

  const executeSave = () => {
    if (currentLoc.source === 'workspace') {
      const updatedVfs = upsertVirtualFile(vfs, {
        name: finalFilename,
        folderId: currentFolderId,
        format,
      });
      setVfs(updatedVfs);
      saveVirtualFs(updatedVfs);
    }
    onConfirmSave(finalFilename, format, canTryPicker, {
      scale,
      quality: quality / 100,
      transparentBg,
      allArtboards,
      includePrintMarks,
    });
  };

  const handleCreateFolder = () => {
    const res = createVirtualFolder(vfs, currentFolderId, newFolderName);
    if (res.error || !res.folder) {
      setFolderError(res.error ?? 'Unable to create folder.');
      return;
    }
    setVfs(res.state);
    saveVirtualFs(res.state);
    navigateTo({ source: 'workspace', folderId: res.folder.id, localDepth: 0 });
    setCreatingFolder(false);
    setNewFolderName('');
    setFolderError(null);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (hasAnyCollision) {
      setOverwriteTarget(finalFilename);
      return;
    }
    executeSave();
  };

  const renderSortIcon = (field: BrowserSortField) =>
    sortField !== field ? null : sortDir === 'asc' ? (
      <ArrowUp className="w-3 h-3 inline ml-0.5 text-sky-400" />
    ) : (
      <ArrowDown className="w-3 h-3 inline ml-0.5 text-sky-400" />
    );

  const canGoUp =
    (currentLoc.source === 'workspace' && currentLoc.folderId !== null) ||
    currentLoc.source === 'local';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="vm-save-dialog-title"
      className="fixed inset-0 z-[125] flex items-center justify-center bg-black/65 backdrop-blur-[2px] p-3"
      onClick={onCancel}
    >
      <form
        ref={dialogRef}
        onSubmit={handleSubmit}
        className="w-full max-w-[960px] h-[min(680px,90vh)] rounded-xl border border-[var(--vm-border)] bg-[var(--vm-bg-panel)] text-[var(--vm-text-primary)] shadow-2xl overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Title Bar */}
        <div className="h-11 px-4 bg-[var(--vm-bg-app)] border-b border-[var(--vm-border)] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <img
              src="./icons/icon-64.png"
              alt="VECTOR MASTER"
              className="w-5 h-5 object-contain shrink-0"
              draggable={false}
            />
            <h2 id="vm-save-dialog-title" className="text-sm font-semibold truncate">
              {MODE_TITLES[mode]}
            </h2>
            <span className="text-[11px] text-[var(--vm-text-muted)] hidden sm:inline">
              • {UNIVERSAL_SAVE_FORMATS.length} formats
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setViewMode((v) => (v === 'list' ? 'grid' : 'list'))}
              title={viewMode === 'list' ? 'Thumbnail grid view' : 'Details list view'}
              aria-label={viewMode === 'list' ? 'Thumbnail grid view' : 'Details list view'}
              className="w-7 h-7 flex items-center justify-center rounded-md text-[var(--vm-text-secondary)] hover:bg-[var(--vm-bg-elevated)] transition-colors"
            >
              {viewMode === 'list' ? <LayoutGrid className="w-3.5 h-3.5" /> : <List className="w-3.5 h-3.5" />}
            </button>
            <button
              type="button"
              onClick={() => setShowPreview((p) => !p)}
              title={showPreview ? 'Hide preview pane' : 'Show preview pane'}
              aria-label={showPreview ? 'Hide preview pane' : 'Show preview pane'}
              className={`w-7 h-7 flex items-center justify-center rounded-md transition-colors ${
                showPreview
                  ? 'bg-sky-500/20 text-sky-400'
                  : 'text-[var(--vm-text-secondary)] hover:bg-[var(--vm-bg-elevated)]'
              }`}
            >
              <PanelRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              aria-label="Close save dialog"
              onClick={onCancel}
              className="w-7 h-7 flex items-center justify-center rounded-md text-[var(--vm-text-secondary)] hover:bg-[var(--vm-bg-elevated)] transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Navigation Toolbar: Back / Forward / Up + Breadcrumbs + Local Folder + Filter */}
        <div className="px-3 py-2 bg-[var(--vm-bg-elevated)]/60 border-b border-[var(--vm-border)] flex flex-wrap items-center gap-2 shrink-0">
          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={historyIndex <= 0}
              onClick={handleBack}
              title="Navigate back"
              aria-label="Navigate back"
              className="h-7 w-7 rounded border border-[var(--vm-border)] bg-[var(--vm-bg-app)] flex items-center justify-center text-[var(--vm-text-secondary)] hover:bg-[var(--vm-bg-elevated)] disabled:opacity-35"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              disabled={historyIndex >= history.length - 1}
              onClick={handleForward}
              title="Navigate forward"
              aria-label="Navigate forward"
              className="h-7 w-7 rounded border border-[var(--vm-border)] bg-[var(--vm-bg-app)] flex items-center justify-center text-[var(--vm-text-secondary)] hover:bg-[var(--vm-bg-elevated)] disabled:opacity-35"
            >
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              disabled={!canGoUp}
              onClick={handleUp}
              title="Up one folder"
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
            {currentLoc.source === 'workspace' ? (
              breadcrumbs.map((c, idx) => (
                <React.Fragment key={c.id ?? 'root'}>
                  {idx > 0 && <ChevronRight className="w-3 h-3 text-[var(--vm-text-muted)] shrink-0" />}
                  <button
                    type="button"
                    onClick={() => navigateTo({ source: 'workspace', folderId: c.id, localDepth: 0 })}
                    className={`px-1 rounded whitespace-nowrap hover:bg-[var(--vm-bg-elevated)] ${
                      idx === breadcrumbs.length - 1
                        ? 'text-sky-400 font-medium'
                        : 'text-[var(--vm-text-secondary)]'
                    }`}
                  >
                    {c.name}
                  </button>
                </React.Fragment>
              ))
            ) : (
              <>
                <HardDrive className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                {localStack.slice(0, currentLoc.localDepth + 1).map((dir, idx) => (
                  <React.Fragment key={`${dir.name}-${idx}`}>
                    {idx > 0 && <ChevronRight className="w-3 h-3 text-[var(--vm-text-muted)] shrink-0" />}
                    <button
                      type="button"
                      onClick={() => {
                        void loadLocalDirectory(dir);
                        navigateTo({ source: 'local', folderId: null, localDepth: idx });
                      }}
                      className={`px-1 rounded whitespace-nowrap hover:bg-[var(--vm-bg-elevated)] ${
                        idx === currentLoc.localDepth
                          ? 'text-sky-400 font-medium'
                          : 'text-[var(--vm-text-secondary)]'
                      }`}
                    >
                      {dir.name}
                    </button>
                  </React.Fragment>
                ))}
              </>
            )}
          </nav>

          <button
            type="button"
            onClick={() => void handlePickLocalFolder()}
            className="h-7 px-2.5 rounded border border-[var(--vm-border)] bg-[var(--vm-bg-app)] hover:bg-[var(--vm-bg-elevated)] text-[11px] flex items-center gap-1.5 shrink-0"
          >
            <HardDrive className="w-3.5 h-3.5 text-sky-400" />
            <span className="hidden md:inline">Browse PC</span>
          </button>

          {currentLoc.source === 'workspace' && (
            <button
              type="button"
              onClick={() => {
                setCreatingFolder(true);
                setFolderError(null);
              }}
              className="h-7 px-2 rounded border border-[var(--vm-border)] bg-[var(--vm-bg-app)] hover:bg-[var(--vm-bg-elevated)] text-[11px] flex items-center gap-1 shrink-0"
            >
              <FolderPlus className="w-3.5 h-3.5 text-amber-400" />
              <span className="hidden sm:inline">New Folder</span>
            </button>
          )}

          <div className="flex items-center gap-1.5 px-2 h-7 rounded border border-[var(--vm-border)] bg-[var(--vm-bg-app)]">
            <Search className="w-3 h-3 text-[var(--vm-text-muted)]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter..."
              aria-label="Filter files"
              className="w-24 text-[11px] bg-transparent outline-none text-[var(--vm-text-primary)] placeholder:text-[var(--vm-text-muted)]"
            />
          </div>
        </div>

        {/* Notices */}
        {isIframeBlocked && (
          <div className="px-4 py-2 border-b border-sky-500/35 bg-sky-500/10 flex flex-wrap items-center justify-between gap-2 text-[11px] shrink-0">
            <div className="flex items-center gap-2 text-sky-100">
              <FolderOpen className="w-4 h-4 text-sky-400 shrink-0" />
              <span>
                This embedded preview blocks direct PC folder selection. Open in a new tab for the native OS Save dialog.
              </span>
            </div>
            <a
              href={typeof window !== 'undefined' ? window.location.href : '#'}
              target="_blank"
              rel="noopener noreferrer"
              onClick={onSaveToBrowserOnly}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-sky-500 hover:bg-sky-400 text-white font-medium whitespace-nowrap"
            >
              <ExternalLink className="w-3 h-3" />
              <span>Open in New Tab</span>
            </a>
          </div>
        )}

        {localNotice && (
          <div className="px-4 py-1.5 border-b border-amber-500/35 bg-amber-500/10 text-[11px] text-amber-200 flex items-center justify-between gap-2 shrink-0">
            <span>{localNotice}</span>
            <button type="button" onClick={() => setLocalNotice(null)} className="text-amber-300 hover:text-white">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {creatingFolder && (
          <div className="px-4 py-1.5 bg-sky-500/10 border-b border-sky-500/30 flex flex-wrap items-center gap-2 text-[11px] shrink-0">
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
              placeholder="New folder name..."
              className="h-6 px-2 rounded border border-[var(--vm-border)] bg-[var(--vm-bg-app)] text-[var(--vm-text-primary)] outline-none focus:border-sky-400"
            />
            <button
              type="button"
              onClick={handleCreateFolder}
              className="h-6 px-2.5 rounded bg-sky-600 hover:bg-sky-500 text-white font-medium"
            >
              Create
            </button>
            <button
              type="button"
              onClick={() => setCreatingFolder(false)}
              className="h-6 px-2 text-[var(--vm-text-muted)] hover:text-[var(--vm-text-primary)]"
            >
              Cancel
            </button>
            {folderError && <span className="text-rose-400">{folderError}</span>}
          </div>
        )}

        {/* Main Body: Locations Sidebar | File List/Grid | Preview & Overwrite Comparison Pane */}
        <div className="flex-1 min-h-0 flex overflow-hidden">
          {/* Quick Locations Sidebar */}
          <aside className="w-40 shrink-0 border-r border-[var(--vm-border)] bg-[var(--vm-bg-app)]/45 p-2 hidden md:flex flex-col gap-1 overflow-y-auto">
            <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-[var(--vm-text-muted)]">
              Locations
            </div>
            <button
              type="button"
              onClick={() => navigateTo({ source: 'workspace', folderId: 'fld_projects', localDepth: 0 })}
              className={`w-full px-2 py-1.5 rounded text-left text-xs flex items-center gap-2 ${
                currentLoc.source === 'workspace' && currentLoc.folderId === 'fld_projects'
                  ? 'bg-sky-500/20 text-sky-300 font-medium'
                  : 'text-[var(--vm-text-secondary)] hover:bg-[var(--vm-bg-elevated)]'
              }`}
            >
              <Folder className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span className="truncate">Projects</span>
            </button>
            <div className="px-2 pt-1 pb-0.5 text-[10px] text-[var(--vm-text-muted)] truncate">
              Saved Projects in Browser ({savedProjects.length})
            </div>
            <button
              type="button"
              onClick={() => navigateTo({ source: 'workspace', folderId: null, localDepth: 0 })}
              className={`w-full px-2 py-1.5 rounded text-left text-xs flex items-center gap-2 ${
                currentLoc.source === 'workspace' && currentLoc.folderId === null
                  ? 'bg-sky-500/20 text-sky-300 font-medium'
                  : 'text-[var(--vm-text-secondary)] hover:bg-[var(--vm-bg-elevated)]'
              }`}
            >
              <FolderOpen className="w-3.5 h-3.5 text-amber-300 shrink-0" />
              <span className="truncate">Workspace</span>
            </button>
            <button
              type="button"
              onClick={() => void handlePickLocalFolder()}
              className={`w-full px-2 py-1.5 rounded text-left text-xs flex items-center gap-2 ${
                currentLoc.source === 'local'
                  ? 'bg-sky-500/20 text-sky-300 font-medium'
                  : 'text-[var(--vm-text-secondary)] hover:bg-[var(--vm-bg-elevated)]'
              }`}
            >
              <HardDrive className="w-3.5 h-3.5 text-sky-400 shrink-0" />
              <span className="truncate">This PC</span>
            </button>
          </aside>

          {/* Center File Browser */}
          <div className="flex-1 min-w-0 overflow-y-auto bg-[var(--vm-bg-panel)]">
            {loadingLocal ? (
              <div className="py-12 text-center text-xs text-[var(--vm-text-muted)]">Reading local folder...</div>
            ) : viewMode === 'list' ? (
              <table className="w-full text-left text-xs border-collapse">
                <thead className="sticky top-0 bg-[var(--vm-bg-elevated)] text-[var(--vm-text-muted)] border-b border-[var(--vm-border)] z-10">
                  <tr>
                    <th className="py-1.5 px-3 font-medium">
                      <button type="button" onClick={() => handleSortClick('name')} className="hover:text-[var(--vm-text-primary)]">
                        Name {renderSortIcon('name')}
                      </button>
                    </th>
                    <th className="py-1.5 px-2 font-medium w-20 hidden sm:table-cell">
                      <button type="button" onClick={() => handleSortClick('type')} className="hover:text-[var(--vm-text-primary)]">
                        Type {renderSortIcon('type')}
                      </button>
                    </th>
                    <th className="py-1.5 px-2 font-medium w-32 hidden lg:table-cell">
                      <button type="button" onClick={() => handleSortClick('modified')} className="hover:text-[var(--vm-text-primary)]">
                        Modified {renderSortIcon('modified')}
                      </button>
                    </th>
                    <th className="py-1.5 px-3 font-medium w-20 text-right">
                      <button type="button" onClick={() => handleSortClick('size')} className="hover:text-[var(--vm-text-primary)]">
                        Size {renderSortIcon('size')}
                      </button>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => {
                    const selected = selectedRowId === row.id;
                    return (
                      <tr
                        key={row.id}
                        onClick={() => {
                          setSelectedRowId(row.id);
                          if (!row.isFolder) setNameInput(stripKnownExtension(row.name));
                        }}
                        onDoubleClick={() => void handleRowActivate(row)}
                        className={`cursor-pointer border-b border-[var(--vm-border)]/45 ${
                          selected ? 'bg-sky-500/20 text-[var(--vm-text-primary)]' : 'hover:bg-white/5 text-[var(--vm-text-secondary)]'
                        }`}
                      >
                        <td className="py-1.5 px-3">
                          <div className="flex items-center gap-2 min-w-0">
                            {renderFileGlyph(row.ext, row.isFolder, 'w-4 h-4')}
                            <span className="truncate">{row.name}</span>
                          </div>
                        </td>
                        <td className="py-1.5 px-2 font-mono text-[10.5px] text-[var(--vm-text-muted)] hidden sm:table-cell">
                          {row.isFolder ? 'Folder' : row.ext ? `.${row.ext.toUpperCase()}` : 'File'}
                        </td>
                        <td className="py-1.5 px-2 font-mono text-[10px] text-[var(--vm-text-muted)] hidden lg:table-cell">
                          {formatDateShort(row.modifiedIso || row.modifiedMs)}
                        </td>
                        <td className="py-1.5 px-3 text-right font-mono text-[10.5px] text-[var(--vm-text-muted)]">
                          {row.sizeLabel}
                        </td>
                      </tr>
                    );
                  })}
                  {rows.length === 0 && (
                    <tr>
                      <td colSpan={4} className="py-12 text-center text-xs text-[var(--vm-text-muted)]">
                        Empty folder — save here or create a subfolder.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            ) : (
              <div className="p-3 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5">
                {rows.map((row) => {
                  const selected = selectedRowId === row.id;
                  return (
                    <button
                      key={row.id}
                      type="button"
                      onClick={() => {
                        setSelectedRowId(row.id);
                        if (!row.isFolder) setNameInput(stripKnownExtension(row.name));
                      }}
                      onDoubleClick={() => void handleRowActivate(row)}
                      className={`p-2 rounded-lg border text-left transition-colors flex flex-col gap-1.5 ${
                        selected
                          ? 'border-sky-500 bg-sky-500/15 text-[var(--vm-text-primary)]'
                          : 'border-[var(--vm-border)] bg-[var(--vm-bg-app)]/50 hover:bg-[var(--vm-bg-elevated)]'
                      }`}
                    >
                      <div className="h-20 rounded bg-[var(--vm-bg-panel)] flex items-center justify-center overflow-hidden">
                        {row.project?.previewSvg ? (
                          <img
                            src={svgTextToDataUrl(row.project.previewSvg)}
                            alt={row.name}
                            className="w-full h-full object-contain"
                          />
                        ) : (
                          renderFileGlyph(row.ext, row.isFolder, 'w-8 h-8')
                        )}
                      </div>
                      <div className="text-[11px] font-medium truncate">{row.name}</div>
                      <div className="text-[10px] font-mono text-[var(--vm-text-muted)] flex justify-between">
                        <span>{row.isFolder ? 'FOLDER' : row.ext ? `.${row.ext.toUpperCase()}` : 'FILE'}</span>
                        <span>{row.sizeLabel}</span>
                      </div>
                    </button>
                  );
                })}
                {rows.length === 0 && (
                  <div className="col-span-full py-12 text-center text-xs text-[var(--vm-text-muted)]">
                    Empty folder — save here or create a subfolder.
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Right Preview & Overwrite Comparison Pane */}
          {showPreview && (
            <aside
              aria-label="Save preview and overwrite comparison pane"
              className="w-64 shrink-0 border-l border-[var(--vm-border)] bg-[var(--vm-bg-app)]/45 p-3 hidden sm:flex flex-col gap-3 overflow-y-auto"
            >
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-semibold uppercase tracking-wide text-[var(--vm-text-muted)]">
                  New File Preview
                </span>
                <span className="px-1.5 py-0.5 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] text-[9.5px] font-mono text-sky-400">
                  .{format.toUpperCase()}
                </span>
              </div>

              <div className="rounded-lg border border-[var(--vm-border)] bg-[var(--vm-bg-panel)] overflow-hidden h-36 bg-[repeating-conic-gradient(rgba(148,163,184,0.16)_0%_25%,transparent_0%_50%)] bg-[length:14px_14px] flex items-center justify-center p-2">
                {currentDocPreviewUrl ? (
                  <img
                    src={currentDocPreviewUrl}
                    alt={finalFilename}
                    className="max-w-full max-h-full object-contain rounded-sm"
                  />
                ) : (
                  renderFileGlyph(format, false, 'w-10 h-10')
                )}
              </div>

              <dl className="space-y-1 text-[10.5px]">
                <div className="font-semibold text-[var(--vm-text-primary)] break-all">{finalFilename}</div>
                {currentDimensions && currentDimensions.width > 0 && (
                  <div className="flex justify-between gap-2">
                    <dt className="text-[var(--vm-text-muted)]">Canvas</dt>
                    <dd className="font-mono text-[var(--vm-text-secondary)]">
                      {currentDimensions.width} × {currentDimensions.height} px
                    </dd>
                  </div>
                )}
                {typeof currentObjectCount === 'number' && (
                  <div className="flex justify-between gap-2">
                    <dt className="text-[var(--vm-text-muted)]">Objects</dt>
                    <dd className="font-mono text-[var(--vm-text-secondary)]">{currentObjectCount}</dd>
                  </div>
                )}
                {isRaster && (
                  <div className="flex justify-between gap-2">
                    <dt className="text-[var(--vm-text-muted)]">Output</dt>
                    <dd className="font-mono text-[var(--vm-text-secondary)]">
                      {scale}x{format === 'jpg' || format === 'webp' ? ` · ${quality}%` : ''}
                    </dd>
                  </div>
                )}
              </dl>

              {compareTarget && (
                <div className="pt-2.5 border-t border-[var(--vm-border)] space-y-2">
                  <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide text-amber-400">
                    {hasAnyCollision && <AlertTriangle className="w-3.5 h-3.5 shrink-0" />}
                    <span>{hasAnyCollision ? 'Overwrite Comparison' : 'Selected Existing'}</span>
                  </div>
                  <div className="rounded-lg border border-amber-500/35 bg-[var(--vm-bg-panel)] overflow-hidden h-28 flex items-center justify-center p-1.5">
                    {existingImageUrl ? (
                      <img
                        src={existingImageUrl}
                        alt={compareTarget.project?.name ?? compareTarget.localFile?.name ?? 'Existing file'}
                        className="max-w-full max-h-full object-contain rounded-sm"
                      />
                    ) : (
                      renderFileGlyph(
                        compareTarget.kind === 'project' ? 'vmp' : compareTarget.localFile?.ext ?? '',
                        false,
                        'w-8 h-8'
                      )
                    )}
                  </div>
                  <div className="text-[10.5px] space-y-0.5 text-[var(--vm-text-muted)]">
                    <div className="font-medium text-[var(--vm-text-primary)] truncate">
                      {compareTarget.kind === 'project' ? compareTarget.project.name : compareTarget.localFile?.name}
                    </div>
                    <div className="font-mono flex justify-between">
                      <span>
                        {compareTarget.kind === 'project'
                          ? `${compareTarget.project.objectCount} obj`
                          : formatFileSize(compareTarget.localFile?.sizeBytes)}
                      </span>
                      <span>
                        {compareTarget.kind === 'project'
                          ? formatDateShort(compareTarget.project.updatedAt)
                          : formatDateShort(compareTarget.localFile?.modifiedMs ?? 0)}
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </aside>
          )}
        </div>

        {/* Format-Specific Options Bar */}
        {(isRaster || isPrintDoc) && (
          <div className="px-4 py-2 border-t border-[var(--vm-border)] bg-[var(--vm-bg-app)]/70 flex flex-wrap items-center gap-4 text-xs text-[var(--vm-text-secondary)] shrink-0">
            {isRaster && (
              <>
                <label className="flex items-center gap-1.5">
                  <span className="text-[var(--vm-text-muted)]">Scale:</span>
                  <select
                    value={scale}
                    onChange={(e) => setScale(Number(e.target.value))}
                    className="h-6 px-2 bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] rounded text-xs"
                  >
                    <option value={1}>1x</option>
                    <option value={2}>2x (HD)</option>
                    <option value={3}>3x (Print)</option>
                    <option value={4}>4x (Ultra)</option>
                  </select>
                </label>
                {(format === 'jpg' || format === 'webp') && (
                  <label className="flex items-center gap-2">
                    <span className="text-[var(--vm-text-muted)]">Quality: {quality}%</span>
                    <input
                      type="range"
                      min={60}
                      max={100}
                      value={quality}
                      onChange={(e) => setQuality(Number(e.target.value))}
                      className="w-24 accent-sky-500"
                    />
                  </label>
                )}
                {(format === 'png' || format === 'webp') && (
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={transparentBg}
                      onChange={(e) => setTransparentBg(e.target.checked)}
                      className="accent-sky-500"
                    />
                    <span>Transparent background</span>
                  </label>
                )}
              </>
            )}
            {isPrintDoc && (
              <>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={allArtboards}
                    onChange={(e) => setAllArtboards(e.target.checked)}
                    className="accent-sky-500"
                  />
                  <span>Include all artboards</span>
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includePrintMarks}
                    onChange={(e) => setIncludePrintMarks(e.target.checked)}
                    className="accent-sky-500"
                  />
                  <span>Bleed &amp; crop marks</span>
                </label>
              </>
            )}
          </div>
        )}

        {/* Footer: Filename, Format Select, Destination Hint & Actions */}
        <div className="px-4 py-3 bg-[var(--vm-bg-app)] border-t border-[var(--vm-border)] space-y-2.5 shrink-0">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            <div className="flex items-center gap-2">
              <label htmlFor="vm-save-filename-input" className="text-xs text-[var(--vm-text-secondary)] w-20 shrink-0">
                File name:
              </label>
              <div className="flex-1 flex items-center rounded-md bg-[var(--vm-bg-panel)] border border-[var(--vm-border)] focus-within:border-sky-400 overflow-hidden">
                <span className="pl-2 pr-1">{renderFileGlyph(format, false, 'w-4 h-4')}</span>
                <input
                  id="vm-save-filename-input"
                  type="text"
                  autoFocus
                  value={nameInput}
                  onChange={(e) => handleNameChange(e.target.value)}
                  placeholder="Enter file name"
                  className="flex-1 h-8 pr-2 text-xs bg-transparent outline-none text-[var(--vm-text-primary)]"
                />
                <span className="px-2 h-8 flex items-center text-[11px] font-mono border-l border-[var(--vm-border)] bg-[var(--vm-bg-elevated)] text-sky-400">
                  .{format}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <label htmlFor="vm-save-format-select" className="text-xs text-[var(--vm-text-secondary)] w-20 shrink-0">
                Save as type:
              </label>
              <select
                id="vm-save-format-select"
                aria-label="Save as type"
                value={format}
                onChange={(e) => {
                  const nextFmt = e.target.value as ProjectSaveFormat;
                  setFormat(nextFmt);
                  setTransparentBg(nextFmt === 'png' || nextFmt === 'webp');
                }}
                className="flex-1 h-8 px-2.5 text-xs bg-[var(--vm-bg-panel)] border border-[var(--vm-border)] focus:border-sky-400 rounded-md outline-none text-[var(--vm-text-primary)]"
              >
                <optgroup label="Project & Package Formats">
                  {PROJECT_FORMATS.map((fmt) => (
                    <option key={fmt} value={fmt}>
                      {getProjectFormatMeta(fmt).description}
                    </option>
                  ))}
                </optgroup>
                <optgroup label="Vector & Print Formats">
                  {VECTOR_FORMATS.map((fmt) => (
                    <option key={fmt} value={fmt}>
                      {getProjectFormatMeta(fmt).description}
                    </option>
                  ))}
                </optgroup>
                <optgroup label="Raster Image Formats">
                  {RASTER_FORMATS.map((fmt) => (
                    <option key={fmt} value={fmt}>
                      {getProjectFormatMeta(fmt).description}
                    </option>
                  ))}
                </optgroup>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
            <div className="flex items-center gap-2 min-w-0">
              <button
                type="button"
                onClick={onSaveToBrowserOnly}
                className="h-8 px-3 rounded-md border border-[var(--vm-border)] bg-transparent hover:bg-[var(--vm-bg-elevated)] text-xs text-[var(--vm-text-secondary)] transition-colors shrink-0"
              >
                Save to Browser Only
              </button>
              <span className="hidden lg:inline-flex items-center gap-1.5 text-[10.5px] text-[var(--vm-text-muted)] truncate">
                <Info className="w-3.5 h-3.5 shrink-0" />
                {canTryPicker
                  ? `Saves ${finalFilename} via native OS Save dialog.`
                  : `Downloads ${finalFilename} to your browser's Downloads folder.`}
              </span>
            </div>

            <div className="flex items-center gap-2 ml-auto">
              <button
                type="button"
                onClick={onCancel}
                className="min-w-[84px] h-8 px-4 rounded-md border border-[var(--vm-border)] bg-[var(--vm-bg-elevated)] hover:opacity-90 text-xs transition-opacity"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="min-w-[128px] h-8 px-4 rounded-md bg-sky-600 hover:bg-sky-500 text-xs font-medium text-white inline-flex items-center justify-center gap-1.5 transition-colors"
              >
                {canTryPicker ? <FolderOpen className="w-3.5 h-3.5" /> : <Download className="w-3.5 h-3.5" />}
                <span>{canTryPicker ? 'Choose Folder & Save' : `Download .${format}`}</span>
              </button>
            </div>
          </div>
        </div>
      </form>

      <ConfirmDialog
        open={Boolean(overwriteTarget)}
        title="Overwrite Existing File?"
        message={`A file named "${overwriteTarget ?? ''}" already exists in this folder. Replace it with the current document?`}
        variant="warning"
        confirmLabel="Overwrite"
        onCancel={() => setOverwriteTarget(null)}
        onConfirm={() => {
          setOverwriteTarget(null);
          executeSave();
        }}
      />
    </div>
  );
};
