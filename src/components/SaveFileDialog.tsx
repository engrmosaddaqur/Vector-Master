import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { RecentFoldersSection } from './RecentFoldersSection';
import {
  AlertTriangle,
  Download,
  ExternalLink,
  Folder,
  FolderOpen,
  HardDrive,
  Info,
  LayoutGrid,
  List,
  PanelRight,
  Pencil,
  Search,
  X,
} from 'lucide-react';
import { useFocusTrap } from '../hooks/useFocusTrap';
import {
  isDeletableBrowserKind,
  isRenamableBrowserKind,
  isSelectAllShortcut,
  isUndoShortcut,
  isUpFolderShortcut,
  loadFileBrowserPreferences,
  saveFileBrowserPreferences,
  useFileBrowserState,
} from '../hooks/useFileBrowserState';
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
  deleteVirtualFolder,
  detectFileCollision,
  getFolderBreadcrumbs,
  listChildFolders,
  loadVirtualFs,
  moveVirtualFileToFolder,
  moveVirtualFolderToParent,
  renameVirtualFolder,
  saveVirtualFs,
  upsertVirtualFile,
} from '../storage/virtualFileSystem';
import {
  BrowserSortDirection,
  BrowserSortField,
  formatFileSize,
  sortBrowserEntries,
  svgTextToDataUrl,
} from '../storage/openFilePreview';
import {
  LocalEntryRow,
  LocalFsDirectoryHandle,
  createDirectoryInHandle,
  readLocalDirectoryEntries,
  removeEntryInHandle,
  renameFileInHandle,
} from '../hooks/useDirectoryBrowser';
import {
  RecentLocalFolderRecord,
  clearAllRecentLocalFolders,
  ensureFolderReadWritePermission,
  listRecentLocalFolders,
  queryFolderPermissionState,
  removeRecentLocalFolder,
  saveRecentLocalFolder,
} from '../storage/recentFoldersStore';
import { ConfirmDialog } from './ShellFeedback';
import { FileBrowserToolbar } from './FileBrowserToolbar';
import { FileBrowserListItem, FileBrowserListView } from './FileBrowserListView';
import { renderFileGlyph } from './OpenFilePreviewPane';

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
    extraOptions: SaveDialogExtraOptions,
    targetDirHandle?: LocalFsDirectoryHandle | null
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
  const initialPrefs = useMemo(() => loadFileBrowserPreferences(), []);
  const [sortField, setSortField] = useState<BrowserSortField>(initialPrefs.sortField);
  const [sortDir, setSortDir] = useState<BrowserSortDirection>(initialPrefs.sortDir);
  const [viewMode, setViewMode] = useState<'list' | 'grid'>(initialPrefs.viewMode);
  const [showPreview, setShowPreview] = useState<boolean>(initialPrefs.showPreview);

  useEffect(() => {
    saveFileBrowserPreferences({ viewMode, sortField, sortDir, showPreview });
  }, [viewMode, sortField, sortDir, showPreview]);

  const [scale, setScale] = useState<number>(2);
  const [quality, setQuality] = useState<number>(92);
  const [transparentBg, setTransparentBg] = useState<boolean>(true);
  const [allArtboards, setAllArtboards] = useState<boolean>(false);
  const [includePrintMarks, setIncludePrintMarks] = useState<boolean>(false);

  const {
    vfs,
    setVfs,
    selectedIds,
    setSelectedIds,
    applyRowSelection,
  } = useFileBrowserState();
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
  const [recentFolders, setRecentFolders] = useState<RecentLocalFolderRecord[]>([]);
  const [recentFolderPerms, setRecentFolderPerms] = useState<Record<string, 'granted' | 'prompt' | 'denied' | 'unknown'>>({});
  const [renameTarget, setRenameTarget] = useState<SaveBrowserRow | null>(null);
  const [renameInput, setRenameInput] = useState('');
  const [renameError, setRenameError] = useState<string | null>(null);
  const [pendingDeleteEntry, setPendingDeleteEntry] = useState<{
    items: Array<{ kind: 'folder' | 'local-file' | 'local-dir'; id: string; name: string }>;
  } | null>(null);
  const [lastVfsUndo, setLastVfsUndo] = useState<{
    label: string;
    prevState: ReturnType<typeof loadVirtualFs>;
  } | null>(null);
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
      setLocalEntries(await readLocalDirectoryEntries(dirHandle));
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
      await saveRecentLocalFolder(dirHandle as unknown as FileSystemDirectoryHandle);
      setRecentFolders(await listRecentLocalFolders());
    } catch (err) {
      const e = err as { name?: string };
      if (e?.name === 'AbortError') return;
      setLocalNotice('Local folder browsing was blocked by the browser or preview frame.');
    }
  }, [canBrowseLocalDir, isIframeBlocked, loadLocalDirectory, navigateTo]);

  const handleOpenRecentFolder = useCallback(
    async (record: RecentLocalFolderRecord) => {
      const granted = await ensureFolderReadWritePermission(record.handle, 'readwrite');
      if (!granted) {
        setLocalNotice(`Write permission denied for "${record.name}".`);
        return;
      }
      const dirHandle = record.handle as unknown as LocalFsDirectoryHandle;
      setLocalStack([dirHandle]);
      await loadLocalDirectory(dirHandle);
      navigateTo({ source: 'local', folderId: null, localDepth: 0 });
      await saveRecentLocalFolder(record.handle, { id: record.id });
      setRecentFolders(await listRecentLocalFolders());
    },
    [loadLocalDirectory, navigateTo]
  );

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
    setRenameTarget(null);
    setRenameInput('');
    setRenameError(null);
    setPendingDeleteEntry(null);
    setOverwriteTarget(null);
    void listProjectsFromStore()
      .then((rows) => setSavedProjects(rows))
      .catch(() => setSavedProjects([]));
    void listRecentLocalFolders()
      .then((items) => setRecentFolders(items))
      .catch(() => setRecentFolders([]));
  }, [open, initialName, initialFormat]);

  useEffect(() => {
    if (!lastVfsUndo) return;
    const t = window.setTimeout(() => setLastVfsUndo(null), 8000);
    return () => window.clearTimeout(t);
  }, [lastVfsUndo]);

  useEffect(() => {
    if (!open || recentFolders.length === 0) return;
    let cancelled = false;
    void Promise.all(
      recentFolders.map(async (rec) => [rec.id, await queryFolderPermissionState(rec.handle, 'readwrite')] as const)
    ).then((pairs) => {
      if (cancelled) return;
      const next: Record<string, 'granted' | 'prompt' | 'denied' | 'unknown'> = {};
      for (const [id, state] of pairs) next[id] = state;
      setRecentFolderPerms(next);
    });
    return () => {
      cancelled = true;
    };
  }, [open, recentFolders]);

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

      if (isSelectAllShortcut(e)) {
        if (rows.length > 0) {
          e.preventDefault();
          const allIds = rows.map((r) => r.id);
          setSelectedIds(allIds);
          if (!selectedRowId) setSelectedRowId(allIds[0]);
        }
        return;
      }
      if (isUndoShortcut(e) && lastVfsUndo) {
        e.preventDefault();
        setVfs(lastVfsUndo.prevState);
        saveVirtualFs(lastVfsUndo.prevState);
        setLastVfsUndo(null);
        return;
      }
      if (isUpFolderShortcut(e)) {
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
          setSelectedIds([target.id]);
          if (!target.isFolder) setNameInput(stripKnownExtension(target.name));
        }
      } else if (e.key === 'F2' && selectedRow) {
        e.preventDefault();
        if (selectedRow.kind === 'folder' || selectedRow.kind === 'local-file') {
          setRenameTarget(selectedRow);
          setRenameInput(selectedRow.name);
          setRenameError(null);
          setCreatingFolder(false);
        } else if (selectedRow.kind === 'local-dir') {
          setLocalNotice('Renaming local PC folders is not supported by browser File System APIs.');
        }
      } else if (e.key === 'Delete') {
        const targets = (
          selectedIds.length > 1
            ? rows.filter((r) => selectedIds.includes(r.id))
            : selectedRow
              ? [selectedRow]
              : []
        ).filter((r) => r.kind === 'folder' || r.kind === 'local-file' || r.kind === 'local-dir');
        if (targets.length > 0) {
          e.preventDefault();
          setPendingDeleteEntry({
            items: targets.map((r) => ({
              kind: r.kind === 'folder' ? 'folder' : r.kind === 'local-dir' ? 'local-dir' : 'local-file',
              id: r.virtualFolder?.id ?? r.id,
              name: r.name,
            })),
          });
        }
      }
    },
    [open, creatingFolder, onCancel, handleUp, lastVfsUndo, rows, selectedRowId, selectedIds, selectedRow, setSelectedRowId, setSelectedIds, setVfs]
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
    const activeLocalDir =
      currentLoc.source === 'local' ? (localStack[currentLoc.localDepth] ?? null) : null;
    if (currentLoc.source === 'workspace') {
      const updatedVfs = upsertVirtualFile(vfs, {
        name: finalFilename,
        folderId: currentFolderId,
        format,
      });
      setVfs(updatedVfs);
      saveVirtualFs(updatedVfs);
    }
    onConfirmSave(
      finalFilename,
      format,
      !activeLocalDir && canTryPicker,
      {
        scale,
        quality: quality / 100,
        transparentBg,
        allArtboards,
        includePrintMarks,
      },
      activeLocalDir
    );
  };

  const handleCreateFolder = async () => {
    if (currentLoc.source === 'local') {
      const activeLocalDir = localStack[currentLoc.localDepth];
      if (!activeLocalDir) return;
      const res = await createDirectoryInHandle(activeLocalDir, newFolderName);
      if (!res.ok) {
        setFolderError(res.error);
        return;
      }
      await loadLocalDirectory(activeLocalDir);
      setCreatingFolder(false);
      setNewFolderName('');
      setFolderError(null);
      return;
    }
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

  const handleConfirmRename = async () => {
    if (!renameTarget) return;
    if (renameTarget.kind === 'folder' && renameTarget.virtualFolder) {
      const res = renameVirtualFolder(vfs, renameTarget.virtualFolder.id, renameInput);
      if (res.error || !res.folder) {
        setRenameError(res.error ?? 'Unable to rename folder.');
        return;
      }
      setVfs(res.state);
      saveVirtualFs(res.state);
      setRenameTarget(null);
      setRenameError(null);
      return;
    }
    if (renameTarget.kind === 'local-file') {
      const activeLocalDir = localStack[currentLoc.localDepth];
      if (!activeLocalDir) return;
      const res = await renameFileInHandle(activeLocalDir, renameTarget.name, renameInput);
      if (!res.ok) {
        setRenameError(res.error);
        return;
      }
      await loadLocalDirectory(activeLocalDir);
      setSelectedRowId(`lfile:${res.newName}`);
      setNameInput(stripKnownExtension(res.newName));
      setRenameTarget(null);
      setRenameError(null);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (hasAnyCollision) {
      setOverwriteTarget(finalFilename);
      return;
    }
    executeSave();
  };

  const handleMoveItemToFolder = (draggedId: string, targetFolderId: string | null) => {
    const idsToMove =
      selectedIds.length > 1 && selectedIds.includes(draggedId) ? selectedIds : [draggedId];
    let nextState = vfs;
    let changed = false;
    let lastError: string | null = null;

    for (const id of idsToMove) {
      const dragged = rows.find((r) => r.id === id);
      if (!dragged) continue;
      if (dragged.kind === 'folder' && dragged.virtualFolder) {
        const moved = moveVirtualFolderToParent(nextState, dragged.virtualFolder.id, targetFolderId);
        if (moved.error) {
          lastError = moved.error;
          continue;
        }
        nextState = moved.state;
        changed = true;
      } else if (dragged.kind === 'project' && dragged.project) {
        nextState = moveVirtualFileToFolder(
          nextState,
          { id: dragged.project.id, projectId: dragged.project.id, name: dragged.project.name, format: 'vmp' },
          targetFolderId
        );
        changed = true;
      }
    }

    if (changed) {
      setLastVfsUndo({
        label: `Moved ${idsToMove.length} item${idsToMove.length === 1 ? '' : 's'}`,
        prevState: vfs,
      });
      setVfs(nextState);
      saveVirtualFs(nextState);
      if (lastError) setLocalNotice(lastError);
      if (idsToMove.length > 1) setSelectedIds([]);
    } else if (lastError) {
      setLocalNotice(lastError);
    }
  };

  const listItems: FileBrowserListItem[] = rows.map((row) => ({
    id: row.id,
    name: row.name,
    isFolder: row.isFolder,
    ext: row.ext,
    modifiedLabel: formatDateShort(row.modifiedIso || row.modifiedMs),
    sizeLabel: row.sizeLabel,
    thumbnailUrl: row.project?.previewSvg ? svgTextToDataUrl(row.project.previewSvg) : null,
    canOpenFolder: row.kind === 'folder',
    canRename: row.kind === 'folder' || row.kind === 'local-file',
    canDelete: row.kind === 'folder' || row.kind === 'local-file' || row.kind === 'local-dir',
    canDrag: row.kind === 'folder' || row.kind === 'project',
    canDropHere: row.kind === 'folder',
    renameTitle: row.kind === 'folder' ? 'Rename Folder (F2)' : 'Rename File (F2)',
    deleteTitle: row.isFolder ? 'Delete Folder (Del)' : 'Delete File (Del)',
  }));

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
        className="vm-cad-dialog w-full max-w-[960px] h-[min(680px,90vh)] rounded-xl border border-[var(--vm-border)] bg-[var(--vm-bg-panel)] text-[var(--vm-text-primary)] shadow-2xl overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Title Bar */}
        <div className="vm-cad-dialog-header h-11 px-4 bg-[var(--vm-bg-app)] border-b border-[var(--vm-border)] flex items-center justify-between shrink-0">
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

        <FileBrowserToolbar
          canGoBack={historyIndex > 0}
          canGoForward={historyIndex < history.length - 1}
          canGoUp={canGoUp}
          onBack={handleBack}
          onForward={handleForward}
          onUp={handleUp}
          showLocalIcon={currentLoc.source === 'local'}
          breadcrumbs={
            currentLoc.source === 'workspace'
              ? breadcrumbs.map((c, idx) => ({
                  key: c.id ?? 'root',
                  label: c.name,
                  active: idx === breadcrumbs.length - 1,
                  onClick: () => navigateTo({ source: 'workspace', folderId: c.id, localDepth: 0 }),
                  onDropItem:
                    idx < breadcrumbs.length - 1
                      ? (draggedId) => handleMoveItemToFolder(draggedId, c.id)
                      : undefined,
                }))
              : localStack.slice(0, currentLoc.localDepth + 1).map((dir, idx) => ({
                  key: `${dir.name}-${idx}`,
                  label: dir.name,
                  active: idx === currentLoc.localDepth,
                  onClick: () => {
                    void loadLocalDirectory(dir);
                    navigateTo({ source: 'local', folderId: null, localDepth: idx });
                  },
                }))
          }
          onBrowsePc={() => void handlePickLocalFolder()}
          onNewFolder={
            currentLoc.source === 'workspace' || currentLoc.source === 'local'
              ? () => {
                  setCreatingFolder(true);
                  setFolderError(null);
                }
              : undefined
          }
          newFolderTitle={
            currentLoc.source === 'local'
              ? 'Create new folder in open PC directory'
              : 'Create new workspace folder'
          }
        >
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
        </FileBrowserToolbar>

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

        {renameTarget && (
          <div className="px-4 py-1.5 bg-sky-500/10 border-b border-sky-500/30 flex flex-wrap items-center gap-2 text-[11px] shrink-0">
            <Pencil className="w-3.5 h-3.5 text-sky-400 shrink-0" />
            <span className="text-[var(--vm-text-secondary)]">Rename:</span>
            <input
              type="text"
              autoFocus
              value={renameInput}
              onChange={(e) => {
                setRenameInput(e.target.value);
                setRenameError(null);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  void handleConfirmRename();
                } else if (e.key === 'Escape') {
                  setRenameTarget(null);
                }
              }}
              placeholder="New name..."
              className="h-6 px-2 rounded border border-[var(--vm-border)] bg-[var(--vm-bg-app)] text-[var(--vm-text-primary)] outline-none focus:border-sky-400"
            />
            <button
              type="button"
              onClick={() => void handleConfirmRename()}
              className="h-6 px-2.5 rounded bg-sky-600 hover:bg-sky-500 text-white font-medium"
            >
              Save Name
            </button>
            <button
              type="button"
              onClick={() => setRenameTarget(null)}
              className="h-6 px-2 text-[var(--vm-text-muted)] hover:text-[var(--vm-text-primary)]"
            >
              Cancel
            </button>
            {renameError && <span className="text-rose-400">{renameError}</span>}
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
            <RecentFoldersSection
              recentFolders={recentFolders}
              recentFolderPerms={recentFolderPerms}
              actionVerb="Save into"
              className="pt-2 mt-1 border-t border-[var(--vm-border)] space-y-0.5"
              onOpenFolder={handleOpenRecentFolder}
              onRemoveFolder={(id) =>
                removeRecentLocalFolder(id).then(() =>
                  listRecentLocalFolders().then(setRecentFolders)
                )
              }
              onClearAll={() =>
                clearAllRecentLocalFolders().then(() => {
                  setRecentFolders([]);
                  setRecentFolderPerms({});
                })
              }
            />
          </aside>

          {/* Center File Browser */}
          <div className="flex-1 min-w-0 overflow-y-auto bg-[var(--vm-bg-panel)]">
            <FileBrowserListView
              items={listItems}
              viewMode={viewMode}
              selectedId={selectedRowId}
              selectedIds={selectedIds}
              sortField={sortField}
              sortDir={sortDir}
              loading={loadingLocal}
              loadingMessage="Reading local folder..."
              emptyMessage="Empty folder — save here or create a subfolder."
              gridColumnsClass="grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5"
              typeFormat="upper"
              onToggleSort={handleSortClick}
              onSelect={(id, modifiers) => {
                const row = rows.find((r) => r.id === id);
                if (!row) return;
                applyRowSelection(
                  rows.map((r) => r.id),
                  row.id,
                  modifiers
                );
                setSelectedRowId(row.id);
                if (!row.isFolder) setNameInput(stripKnownExtension(row.name));
              }}
              onActivate={(id) => {
                const row = rows.find((r) => r.id === id);
                if (row) void handleRowActivate(row);
              }}
              onOpenFolder={(id) => {
                const row = rows.find((r) => r.id === id);
                if (row?.virtualFolder) {
                  navigateTo({ source: 'workspace', folderId: row.virtualFolder.id, localDepth: 0 });
                }
              }}
              onRename={(id) => {
                const row = rows.find((r) => r.id === id);
                if (!row) return;
                setRenameTarget(row);
                setRenameInput(row.name);
                setRenameError(null);
                setCreatingFolder(false);
              }}
              onDelete={(id) => {
                const batchTargets = (
                  selectedIds.length > 1 && selectedIds.includes(id)
                    ? rows.filter((r) => selectedIds.includes(r.id))
                    : rows.filter((r) => r.id === id)
                ).filter((r) => r.kind === 'folder' || r.kind === 'local-file' || r.kind === 'local-dir');
                if (batchTargets.length === 0) return;
                setPendingDeleteEntry({
                  items: batchTargets.map((row) => ({
                    kind: row.kind === 'folder' ? 'folder' : row.kind === 'local-dir' ? 'local-dir' : 'local-file',
                    id: row.virtualFolder?.id ?? row.id,
                    name: row.name,
                  })),
                });
              }}
              onMoveItemToFolder={handleMoveItemToFolder}
            />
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
              {rows.length > 0 && selectedIds.length < rows.length && (
                <button
                  type="button"
                  onClick={() => {
                    const allIds = rows.map((r) => r.id);
                    setSelectedIds(allIds);
                    if (!selectedRowId) setSelectedRowId(allIds[0]);
                  }}
                  className="h-7 px-2 rounded border border-[var(--vm-border)] bg-[var(--vm-bg-panel)] hover:bg-[var(--vm-bg-elevated)] text-[11px] text-[var(--vm-text-secondary)] shrink-0"
                >
                  Select All
                </button>
              )}
              {selectedIds.length <= 1 &&
                selectedRow &&
                isRenamableBrowserKind(selectedRow.kind) && (
                  <button
                    type="button"
                    onClick={() => {
                      setRenameTarget(selectedRow);
                      setRenameInput(selectedRow.name);
                      setRenameError(null);
                      setCreatingFolder(false);
                    }}
                    title="Rename selected item (F2)"
                    className="h-7 px-2 rounded border border-[var(--vm-border)] bg-[var(--vm-bg-panel)] hover:bg-[var(--vm-bg-elevated)] hover:border-sky-500/60 text-[11px] text-[var(--vm-text-secondary)] flex items-center gap-1 shrink-0"
                  >
                    <Pencil className="w-3 h-3" />
                    <span>Rename</span>
                  </button>
                )}
              {selectedIds.length > 1 && (
                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="text-[11px] font-medium text-sky-300 font-mono-tabular">
                    {selectedIds.length} selected
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedIds(selectedRowId ? [selectedRowId] : [])}
                    className="h-7 px-2 rounded border border-[var(--vm-border)] bg-[var(--vm-bg-panel)] hover:bg-[var(--vm-bg-elevated)] text-[11px] text-[var(--vm-text-secondary)]"
                  >
                    Clear
                  </button>
                  {rows.some(
                    (r) => selectedIds.includes(r.id) && isDeletableBrowserKind(r.kind)
                  ) && (
                    <button
                      type="button"
                      onClick={() => {
                        const targets = rows.filter(
                          (r) =>
                            selectedIds.includes(r.id) &&
                            (r.kind === 'folder' || r.kind === 'local-file' || r.kind === 'local-dir')
                        );
                        if (targets.length === 0) return;
                        setPendingDeleteEntry({
                          items: targets.map((r) => ({
                            kind: r.kind === 'folder' ? 'folder' : r.kind === 'local-dir' ? 'local-dir' : 'local-file',
                            id: r.virtualFolder?.id ?? r.id,
                            name: r.name,
                          })),
                        });
                      }}
                      className="h-7 px-2.5 rounded border border-rose-500/40 bg-rose-500/15 hover:bg-rose-500/25 text-[11px] font-medium text-rose-300"
                    >
                      Delete Selected
                    </button>
                  )}
                </div>
              )}
              {lastVfsUndo && (
                <div
                  role="status"
                  className="flex items-center gap-2 h-7 px-2.5 rounded border border-sky-500/40 bg-sky-500/10 text-[11px] text-sky-200 shrink-0"
                >
                  <span className="truncate">{lastVfsUndo.label}</span>
                  <button
                    type="button"
                    onClick={() => {
                      setVfs(lastVfsUndo.prevState);
                      saveVirtualFs(lastVfsUndo.prevState);
                      setLastVfsUndo(null);
                    }}
                    className="font-semibold text-sky-300 hover:text-white underline underline-offset-2"
                  >
                    Undo
                  </button>
                </div>
              )}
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
                {currentLoc.source === 'local' && localStack[currentLoc.localDepth] ? (
                  <>
                    <Download className="w-3.5 h-3.5" />
                    <span>Save Here</span>
                  </>
                ) : (
                  <>
                    {canTryPicker ? <FolderOpen className="w-3.5 h-3.5" /> : <Download className="w-3.5 h-3.5" />}
                    <span>{canTryPicker ? 'Choose Folder & Save' : `Download .${format}`}</span>
                  </>
                )}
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

      <ConfirmDialog
        open={Boolean(pendingDeleteEntry && pendingDeleteEntry.items.length > 0)}
        title={
          pendingDeleteEntry && pendingDeleteEntry.items.length > 1
            ? `Delete ${pendingDeleteEntry.items.length} Items?`
            : pendingDeleteEntry?.items[0]?.kind === 'local-file'
              ? 'Delete File?'
              : 'Delete Folder?'
        }
        message={
          pendingDeleteEntry && pendingDeleteEntry.items.length > 1
            ? `Delete ${pendingDeleteEntry.items.length} selected items? Workspace folder files will be moved safely to the Workspace root; local PC files and folders will be permanently deleted.`
            : pendingDeleteEntry?.items[0]?.kind === 'folder'
              ? `Delete folder "${pendingDeleteEntry.items[0].name}"? Any files inside will be moved safely to the Workspace root.`
              : pendingDeleteEntry?.items[0]?.kind === 'local-dir'
                ? `Permanently delete local folder "${pendingDeleteEntry.items[0].name}" and its contents?`
                : `Permanently delete local file "${pendingDeleteEntry?.items[0]?.name ?? ''}" from this PC folder?`
        }
        variant="danger"
        confirmLabel={
          pendingDeleteEntry && pendingDeleteEntry.items.length > 1
            ? `Delete ${pendingDeleteEntry.items.length} Items`
            : pendingDeleteEntry?.items[0]?.kind === 'local-file'
              ? 'Delete File'
              : 'Delete Folder'
        }
        onCancel={() => setPendingDeleteEntry(null)}
        onConfirm={() => {
          const items = pendingDeleteEntry?.items ?? [];
          setPendingDeleteEntry(null);
          if (items.length === 0) return;
          const vFolders = items.filter((it) => it.kind === 'folder');
          const localItems = items.filter((it) => it.kind === 'local-file' || it.kind === 'local-dir');
          if (vFolders.length > 0) {
            setLastVfsUndo({
              label: `Deleted ${vFolders.length} folder${vFolders.length === 1 ? '' : 's'}`,
              prevState: vfs,
            });
            let next = vfs;
            for (const f of vFolders) {
              next = deleteVirtualFolder(next, f.id);
            }
            setVfs(next);
            saveVirtualFs(next);
            if (currentLoc.folderId && vFolders.some((f) => f.id === currentLoc.folderId)) {
              navigateTo({ source: 'workspace', folderId: null, localDepth: 0 });
            }
          }
          if (localItems.length > 0) {
            const activeLocalDir = localStack[currentLoc.localDepth];
            if (activeLocalDir) {
              void (async () => {
                const errors: string[] = [];
                for (const li of localItems) {
                  const res = await removeEntryInHandle(activeLocalDir, li.name, li.kind === 'local-dir');
                  if (!res.ok) errors.push(`${li.name}: ${res.error}`);
                }
                if (errors.length > 0) setLocalNotice(errors.join('; '));
                await loadLocalDirectory(activeLocalDir);
              })();
            }
          }
          const deletedIds = new Set(items.map((it) => it.id));
          if (selectedRowId && deletedIds.has(selectedRowId)) setSelectedRowId(null);
          setSelectedIds((prev) => prev.filter((id) => !deletedIds.has(id)));
        }}
      />
    </div>
  );
};
