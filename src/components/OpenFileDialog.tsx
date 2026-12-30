import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { RecentFoldersSection } from './RecentFoldersSection';
import {
  Clock,
  Folder,
  FolderOpen,
  FolderPlus,
  HardDrive,
  LayoutGrid,
  List,
  PanelRight,
  Pencil,
  RotateCcw,
  Search,
  Upload,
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
import { FileBrowserToolbar } from './FileBrowserToolbar';
import { FileBrowserListItem, FileBrowserListView } from './FileBrowserListView';
import { ProjectSummary } from '../engine/types';
import { listProjectsFromStore } from '../storage/projectStorage';
import {
  VirtualFolder,
  VirtualFsState,
  createVirtualFolder,
  deleteVirtualFolder,
  getFolderBreadcrumbs,
  listChildFolders,
  loadVirtualFs,
  moveVirtualFileToFolder,
  moveVirtualFolderToParent,
  renameVirtualFolder,
  saveVirtualFs,
} from '../storage/virtualFileSystem';
import {
  BrowserSortDirection,
  BrowserSortField,
  OPEN_FILE_FILTERS,
  extractProjectFileMeta,
  formatFileSize,
  getFileExtension,
  getPreviewSupport,
  matchesFileFilter,
  sortBrowserEntries,
  svgTextToDataUrl,
  truncateTextPreview,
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
import { OpenFilePreviewPane, PreviewState } from './OpenFilePreviewPane';

interface NavLocation {
  source: 'workspace' | 'recent' | 'local' | 'dropped';
  folderId: string | null;
  localDepth: number;
}

interface BrowserRow {
  id: string;
  name: string;
  isFolder: boolean;
  kind: 'folder' | 'project' | 'virtual-file' | 'local-dir' | 'local-file' | 'dropped-file';
  ext: string;
  modifiedMs: number;
  modifiedIso: string;
  sizeValue: number;
  sizeLabel: string;
  project?: ProjectSummary;
  virtualFolder?: VirtualFolder;
  localEntry?: LocalEntryRow;
  droppedFile?: File;
}

export interface OpenFileDialogProps {
  open: boolean;
  onCancel: () => void;
  onOpenProjectId: (projectId: string, name: string) => void;
  onOpenLocalFile?: (file: File, mode: 'open' | 'import') => void;
  onBrowseNativePicker: (mode: 'project' | 'import') => void;
  hasRecovery?: boolean;
  onOpenRecovery?: () => void;
  mode?: 'open' | 'import';
}

function formatDateShort(msOrIso: number | string): string {
  if (!msOrIso) return 'Recent';
  const d = new Date(msOrIso);
  if (Number.isNaN(d.getTime())) return 'Recent';
  return `${d.getDate().toString().padStart(2, '0')}-${(d.getMonth() + 1).toString().padStart(2, '0')}-${d.getFullYear()} ${d.getHours().toString().padStart(2, '0')}:${d.getMinutes().toString().padStart(2, '0')}`;
}

export const OpenFileDialog: React.FC<OpenFileDialogProps> = ({
  open,
  onCancel,
  onOpenProjectId,
  onOpenLocalFile,
  onBrowseNativePicker,
  hasRecovery = false,
  onOpenRecovery,
  mode = 'open',
}) => {
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const objectUrlRef = useRef<string | null>(null);
  const {
    vfs,
    setVfs,
    selectedIds,
    setSelectedIds,
    applyRowSelection,
  } = useFileBrowserState();
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [location, setLocation] = useState<NavLocation>({ source: 'workspace', folderId: null, localDepth: 0 });
  const [navHistory, setNavHistory] = useState<NavLocation[]>([{ source: 'workspace', folderId: null, localDepth: 0 }]);
  const [navIndex, setNavIndex] = useState(0);

  const [localStack, setLocalStack] = useState<LocalFsDirectoryHandle[]>([]);
  const [localEntries, setLocalEntries] = useState<LocalEntryRow[]>([]);
  const [localLoading, setLocalLoading] = useState(false);
  const [droppedFiles, setDroppedFiles] = useState<File[]>([]);
  const [isDragOver, setIsDragOver] = useState(false);

  const [query, setQuery] = useState('');
  const [filterId, setFilterId] = useState<string>(mode === 'import' ? 'vector' : 'all');
  const initialPrefs = useMemo(() => loadFileBrowserPreferences(), []);
  const [viewMode, setViewMode] = useState<'list' | 'grid'>(initialPrefs.viewMode);
  const [sortField, setSortField] = useState<BrowserSortField>(initialPrefs.sortField);
  const [sortDir, setSortDir] = useState<BrowserSortDirection>(initialPrefs.sortDir);
  const [showPreview, setShowPreview] = useState(initialPrefs.showPreview);

  useEffect(() => {
    saveFileBrowserPreferences({ viewMode, sortField, sortDir, showPreview });
  }, [viewMode, sortField, sortDir, showPreview]);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [filenameInput, setFilenameInput] = useState('');
  const [creatingFolder, setCreatingFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [folderError, setFolderError] = useState<string | null>(null);
  const [recentFolders, setRecentFolders] = useState<RecentLocalFolderRecord[]>([]);
  const [recentFolderPerms, setRecentFolderPerms] = useState<Record<string, 'granted' | 'prompt' | 'denied' | 'unknown'>>({});
  const [renameTarget, setRenameTarget] = useState<BrowserRow | null>(null);
  const [renameInput, setRenameInput] = useState('');
  const [renameError, setRenameError] = useState<string | null>(null);
  const [pendingDeleteEntry, setPendingDeleteEntry] = useState<{
    items: Array<{ kind: 'folder' | 'local-file' | 'local-dir'; id: string; name: string }>;
  } | null>(null);
  const [lastVfsUndo, setLastVfsUndo] = useState<{
    label: string;
    prevState: ReturnType<typeof loadVirtualFs>;
  } | null>(null);

  const [preview, setPreview] = useState<PreviewState>({
    loading: false,
    mode: 'none',
    title: 'No file selected',
    subtitle: 'Select a file to inspect details and preview.',
  });

  const supportsDirectoryPicker =
    typeof window !== 'undefined' &&
    typeof (window as Window & { showDirectoryPicker?: unknown }).showDirectoryPicker === 'function';

  useFocusTrap(dialogRef, open && !pendingDeleteEntry, onCancel);

  const revokeObjectUrl = useCallback(() => {
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => revokeObjectUrl();
  }, [revokeObjectUrl]);

  useEffect(() => {
    if (!open) return;
    setVfs(loadVirtualFs());
    const startLoc: NavLocation = { source: 'workspace', folderId: null, localDepth: 0 };
    setLocation(startLoc);
    setNavHistory([startLoc]);
    setNavIndex(0);
    setQuery('');
    setSelectedId(null);
    setFilenameInput('');
    setCreatingFolder(false);
    setNewFolderName('');
    setFolderError(null);
    setRenameTarget(null);
    setRenameInput('');
    setRenameError(null);
    setIsDragOver(false);
    setFilterId(mode === 'import' ? 'vector' : 'all');
    void listProjectsFromStore()
      .then((rows) => setProjects(rows))
      .catch(() => setProjects([]));
    void listRecentLocalFolders()
      .then((items) => setRecentFolders(items))
      .catch(() => setRecentFolders([]));
  }, [open, mode]);

  useEffect(() => {
    if (!lastVfsUndo) return;
    const t = window.setTimeout(() => setLastVfsUndo(null), 8000);
    return () => window.clearTimeout(t);
  }, [lastVfsUndo]);

  useEffect(() => {
    if (!open || recentFolders.length === 0) return;
    let cancelled = false;
    void Promise.all(
      recentFolders.map(async (rec) => [rec.id, await queryFolderPermissionState(rec.handle, 'read')] as const)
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

  const navigateTo = useCallback(
    (next: NavLocation) => {
      setLocation(next);
      setSelectedId(null);
      setFilenameInput('');
      setNavHistory((prev) => {
        const sliced = prev.slice(0, navIndex + 1);
        const last = sliced[sliced.length - 1];
        if (
          last &&
          last.source === next.source &&
          last.folderId === next.folderId &&
          last.localDepth === next.localDepth
        ) {
          return sliced;
        }
        return [...sliced, next];
      });
      setNavIndex((prev) => prev + 1);
    },
    [navIndex]
  );

  const readLocalDirectory = useCallback(async (dirHandle: LocalFsDirectoryHandle) => {
    setLocalLoading(true);
    try {
      setLocalEntries(await readLocalDirectoryEntries(dirHandle));
    } catch {
      setLocalEntries([]);
    } finally {
      setLocalLoading(false);
    }
  }, []);

  const handleOpenLocalFolder = useCallback(async () => {
    const picker = (window as Window & { showDirectoryPicker?: () => Promise<LocalFsDirectoryHandle> })
      .showDirectoryPicker;
    if (!picker) {
      onBrowseNativePicker(mode === 'import' ? 'import' : 'project');
      return;
    }
    try {
      const handle = await picker();
      setLocalStack([handle]);
      await readLocalDirectory(handle);
      navigateTo({ source: 'local', folderId: null, localDepth: 1 });
      await saveRecentLocalFolder(handle as unknown as FileSystemDirectoryHandle);
      setRecentFolders(await listRecentLocalFolders());
    } catch {
      // User canceled picker
    }
  }, [mode, navigateTo, onBrowseNativePicker, readLocalDirectory]);

  const handleOpenRecentFolder = useCallback(
    async (record: RecentLocalFolderRecord) => {
      const granted = await ensureFolderReadWritePermission(record.handle, 'read');
      if (!granted) {
        setFolderError(`Permission denied for "${record.name}".`);
        return;
      }
      const handle = record.handle as unknown as LocalFsDirectoryHandle;
      setLocalStack([handle]);
      setFolderError(null);
      await readLocalDirectory(handle);
      navigateTo({ source: 'local', folderId: null, localDepth: 1 });
      await saveRecentLocalFolder(record.handle, { id: record.id });
      setRecentFolders(await listRecentLocalFolders());
    },
    [navigateTo, readLocalDirectory]
  );

  const enterLocalSubdir = useCallback(
    async (entry: LocalEntryRow) => {
      if (entry.handle.kind !== 'directory') return;
      const nextStack = [...localStack, entry.handle];
      setLocalStack(nextStack);
      await readLocalDirectory(entry.handle);
      navigateTo({ source: 'local', folderId: null, localDepth: nextStack.length });
    },
    [localStack, navigateTo, readLocalDirectory]
  );

  const projectFolderMap = useMemo(() => {
    const map = new Map<string, string | null>();
    for (const f of vfs.files) {
      if (f.projectId) map.set(f.projectId, f.folderId);
    }
    return map;
  }, [vfs.files]);

  const breadcrumbs = useMemo(() => {
    if (location.source === 'recent') {
      return [{ label: 'Recent Projects', folderId: null as string | null, onClick: () => undefined }];
    }
    if (location.source === 'dropped') {
      return [{ label: 'Staged Local Files', folderId: null as string | null, onClick: () => undefined }];
    }
    if (location.source === 'local') {
      return localStack.map((handle, idx) => ({
        label: handle.name,
        folderId: null as string | null,
        onClick: () => {
          const targetStack = localStack.slice(0, idx + 1);
          setLocalStack(targetStack);
          void readLocalDirectory(handle);
          navigateTo({ source: 'local', folderId: null, localDepth: targetStack.length });
        },
      }));
    }
    return getFolderBreadcrumbs(vfs, location.folderId).map((c) => ({
      label: c.name,
      folderId: c.id,
      onClick: () => navigateTo({ source: 'workspace', folderId: c.id, localDepth: 0 }),
    }));
  }, [localStack, location.folderId, location.source, navigateTo, readLocalDirectory, vfs]);

  const rows = useMemo<BrowserRow[]>(() => {
    const q = query.trim().toLowerCase();
    const out: BrowserRow[] = [];

    if (location.source === 'local') {
      for (const entry of localEntries) {
        if (entry.kind === 'directory') {
          if (q && !entry.name.toLowerCase().includes(q)) continue;
          out.push({
            id: entry.id,
            name: entry.name,
            isFolder: true,
            kind: 'local-dir',
            ext: '',
            modifiedMs: entry.modifiedMs,
            modifiedIso: '',
            sizeValue: 0,
            sizeLabel: 'Folder',
            localEntry: entry,
          });
        } else {
          if (!matchesFileFilter(entry.name, filterId)) continue;
          if (q && !entry.name.toLowerCase().includes(q)) continue;
          out.push({
            id: entry.id,
            name: entry.name,
            isFolder: false,
            kind: 'local-file',
            ext: entry.ext,
            modifiedMs: entry.modifiedMs,
            modifiedIso: entry.modifiedMs ? new Date(entry.modifiedMs).toISOString() : '',
            sizeValue: entry.sizeBytes ?? 0,
            sizeLabel: formatFileSize(entry.sizeBytes),
            localEntry: entry,
          });
        }
      }
      return sortBrowserEntries(out, sortField, sortDir);
    }

    if (location.source === 'dropped') {
      for (let i = 0; i < droppedFiles.length; i += 1) {
        const f = droppedFiles[i];
        if (!matchesFileFilter(f.name, filterId)) continue;
        if (q && !f.name.toLowerCase().includes(q)) continue;
        out.push({
          id: `drop:${i}:${f.name}`,
          name: f.name,
          isFolder: false,
          kind: 'dropped-file',
          ext: getFileExtension(f.name),
          modifiedMs: f.lastModified,
          modifiedIso: new Date(f.lastModified).toISOString(),
          sizeValue: f.size,
          sizeLabel: formatFileSize(f.size),
          droppedFile: f,
        });
      }
      return sortBrowserEntries(out, sortField, sortDir);
    }

    if (location.source === 'workspace') {
      for (const folder of listChildFolders(vfs, location.folderId)) {
        if (q && !folder.name.toLowerCase().includes(q)) continue;
        const folderMs = Date.parse(folder.createdAt) || 0;
        out.push({
          id: folder.id,
          name: folder.name,
          isFolder: true,
          kind: 'folder',
          ext: '',
          modifiedMs: folderMs,
          modifiedIso: folder.createdAt,
          sizeValue: 0,
          sizeLabel: 'Folder',
          virtualFolder: folder,
        });
      }
    }

    for (const proj of projects) {
      if (location.source === 'workspace') {
        const assignedFolder = projectFolderMap.get(proj.id) ?? null;
        if (location.folderId !== null && assignedFolder !== location.folderId) continue;
        if (location.folderId === null && assignedFolder !== null && !q) continue;
      }
      if (!matchesFileFilter('vmp', filterId)) continue;
      if (q && !proj.name.toLowerCase().includes(q)) continue;
      const ms = Date.parse(proj.updatedAt) || 0;
      out.push({
        id: proj.id,
        name: proj.name,
        isFolder: false,
        kind: 'project',
        ext: 'vmp',
        modifiedMs: ms,
        modifiedIso: proj.updatedAt,
        sizeValue: proj.objectCount,
        sizeLabel: `${proj.objectCount} obj`,
        project: proj,
      });
    }

    if (location.source === 'workspace') {
      const projIds = new Set(projects.map((p) => p.id));
      for (const f of vfs.files) {
        if (f.projectId && projIds.has(f.projectId)) continue;
        if (f.folderId !== location.folderId && !q) continue;
        if (!matchesFileFilter(f.format, filterId)) continue;
        if (q && !f.name.toLowerCase().includes(q)) continue;
        const ms = Date.parse(f.updatedAt) || 0;
        out.push({
          id: f.id,
          name: f.name,
          isFolder: false,
          kind: 'virtual-file',
          ext: f.format.toLowerCase(),
          modifiedMs: ms,
          modifiedIso: f.updatedAt,
          sizeValue: f.sizeBytes ?? 0,
          sizeLabel: f.sizeBytes ? formatFileSize(f.sizeBytes) : 'Exported',
        });
      }
    }

    return sortBrowserEntries(out, sortField, sortDir);
  }, [droppedFiles, filterId, localEntries, location.folderId, location.source, projectFolderMap, projects, query, sortDir, sortField, vfs]);

  const selectedRow = useMemo(() => rows.find((r) => r.id === selectedId) ?? null, [rows, selectedId]);

  useEffect(() => {
    let canceled = false;
    revokeObjectUrl();

    if (!open || !selectedRow) {
      setPreview({
        loading: false,
        mode: 'none',
        title: 'No file selected',
        subtitle: 'Select a project or file to inspect details and preview.',
      });
      return;
    }

    if (selectedRow.isFolder) {
      const folderCount =
        selectedRow.kind === 'folder'
          ? vfs.folders.filter((f) => f.parentId === selectedRow.id).length
          : 0;
      const fileCount =
        selectedRow.kind === 'folder'
          ? vfs.files.filter((f) => f.folderId === selectedRow.id).length +
            projects.filter((p) => projectFolderMap.get(p.id) === selectedRow.id).length
          : 0;
      setPreview({
        loading: false,
        mode: 'folder',
        title: selectedRow.name,
        subtitle: selectedRow.kind === 'local-dir' ? 'Local Folder' : 'Workspace Folder',
        modifiedLabel: selectedRow.modifiedIso ? formatDateShort(selectedRow.modifiedIso) : '—',
        extraCount: selectedRow.kind === 'folder' ? `${folderCount} folder(s), ${fileCount} item(s)` : 'Double-click to browse',
        badge: 'FOLDER',
      });
      return;
    }

    if (selectedRow.kind === 'project' && selectedRow.project) {
      const p = selectedRow.project;
      const thumbUrl = p.previewSvg ? svgTextToDataUrl(p.previewSvg) : undefined;
      setPreview({
        loading: false,
        mode: thumbUrl ? 'project-thumb' : 'metadata',
        title: p.name,
        subtitle: 'Vector Master Project',
        imageUrl: thumbUrl,
        dimensions: { width: p.width, height: p.height },
        sizeLabel: `${p.objectCount} objects`,
        modifiedLabel: formatDateShort(p.updatedAt),
        badge: '.VMP',
      });
      return;
    }

    if (selectedRow.kind === 'virtual-file') {
      setPreview({
        loading: false,
        mode: 'metadata',
        title: selectedRow.name,
        subtitle: 'Saved Export Entry',
        sizeLabel: selectedRow.sizeLabel,
        modifiedLabel: formatDateShort(selectedRow.modifiedIso),
        badge: `.${selectedRow.ext.toUpperCase()}`,
      });
      return;
    }

    const loadFilePreview = async () => {
      setPreview({
        loading: true,
        mode: 'metadata',
        title: selectedRow.name,
        subtitle: 'Loading preview...',
        badge: selectedRow.ext ? `.${selectedRow.ext.toUpperCase()}` : 'FILE',
      });

      let file: File | null = selectedRow.droppedFile ?? null;
      if (!file && selectedRow.localEntry?.handle.kind === 'file') {
        try {
          file = await selectedRow.localEntry.handle.getFile();
        } catch {
          file = null;
        }
      }
      if (canceled || !file) {
        if (!canceled) {
          setPreview({
            loading: false,
            mode: 'metadata',
            title: selectedRow.name,
            subtitle: 'Preview unavailable',
            sizeLabel: selectedRow.sizeLabel,
            modifiedLabel: formatDateShort(selectedRow.modifiedMs),
            badge: selectedRow.ext ? `.${selectedRow.ext.toUpperCase()}` : 'FILE',
          });
        }
        return;
      }

      const support = getPreviewSupport(file.name);
      const baseMeta = {
        loading: false,
        title: file.name,
        sizeLabel: formatFileSize(file.size),
        modifiedLabel: formatDateShort(file.lastModified),
        badge: selectedRow.ext ? `.${selectedRow.ext.toUpperCase()}` : 'FILE',
      };

      if (support === 'svg') {
        const text = await file.text();
        if (canceled) return;
        setPreview({
          ...baseMeta,
          mode: 'svg',
          subtitle: 'Scalable Vector Graphic',
          imageUrl: svgTextToDataUrl(text),
        });
        return;
      }

      if (support === 'raster') {
        const url = URL.createObjectURL(file);
        objectUrlRef.current = url;
        setPreview({
          ...baseMeta,
          mode: 'raster',
          subtitle: 'Raster Image',
          imageUrl: url,
        });
        return;
      }

      if (support === 'pdf') {
        const url = URL.createObjectURL(file);
        objectUrlRef.current = url;
        setPreview({
          ...baseMeta,
          mode: 'pdf',
          subtitle: 'PDF Document',
          pdfUrl: url,
        });
        return;
      }

      if (support === 'project-thumb') {
        try {
          const text = await file.text();
          if (canceled) return;
          const meta = extractProjectFileMeta(text);
          setPreview({
            ...baseMeta,
            mode: meta ? 'text' : 'metadata',
            subtitle: 'Vector Master Project File',
            projectMeta: meta,
            dimensions: meta && meta.width > 0 ? { width: meta.width, height: meta.height } : null,
            textSnippet: meta ? undefined : truncateTextPreview(text, 1200),
          });
        } catch {
          if (!canceled) {
            setPreview({ ...baseMeta, mode: 'metadata', subtitle: 'Vector Master Archive' });
          }
        }
        return;
      }

      if (support === 'text' && file.size <= 512 * 1024) {
        const text = await file.text();
        if (canceled) return;
        setPreview({
          ...baseMeta,
          mode: 'text',
          subtitle: 'Text / Vector Source',
          textSnippet: truncateTextPreview(text, 1800),
        });
        return;
      }

      setPreview({
        ...baseMeta,
        mode: 'metadata',
        subtitle: 'Binary / CAD File',
      });
    };

    void loadFilePreview();
    return () => {
      canceled = true;
    };
  }, [open, projectFolderMap, projects, revokeObjectUrl, selectedRow, vfs.files, vfs.folders]);

  const canGoBack = navIndex > 0;
  const canGoForward = navIndex < navHistory.length - 1;
  const canGoUp =
    (location.source === 'workspace' && location.folderId !== null) ||
    (location.source === 'local' && localStack.length > 1);

  const goBack = useCallback(() => {
    if (!canGoBack) return;
    const nextIdx = navIndex - 1;
    const target = navHistory[nextIdx];
    setNavIndex(nextIdx);
    setLocation(target);
    setSelectedId(null);
    if (target.source === 'local' && target.localDepth > 0 && localStack[target.localDepth - 1]) {
      void readLocalDirectory(localStack[target.localDepth - 1]);
    }
  }, [canGoBack, localStack, navHistory, navIndex, readLocalDirectory]);

  const goForward = useCallback(() => {
    if (!canGoForward) return;
    const nextIdx = navIndex + 1;
    const target = navHistory[nextIdx];
    setNavIndex(nextIdx);
    setLocation(target);
    setSelectedId(null);
    if (target.source === 'local' && target.localDepth > 0 && localStack[target.localDepth - 1]) {
      void readLocalDirectory(localStack[target.localDepth - 1]);
    }
  }, [canGoForward, localStack, navHistory, navIndex, readLocalDirectory]);

  const goUp = useCallback(() => {
    if (location.source === 'local' && localStack.length > 1) {
      const nextStack = localStack.slice(0, -1);
      setLocalStack(nextStack);
      void readLocalDirectory(nextStack[nextStack.length - 1]);
      navigateTo({ source: 'local', folderId: null, localDepth: nextStack.length });
      return;
    }
    if (location.source === 'workspace' && location.folderId !== null) {
      const cur = vfs.folders.find((f) => f.id === location.folderId);
      navigateTo({ source: 'workspace', folderId: cur?.parentId ?? null, localDepth: 0 });
    }
  }, [localStack, location.folderId, location.source, navigateTo, readLocalDirectory, vfs.folders]);

  const activateRow = useCallback(
    async (row: BrowserRow) => {
      if (row.kind === 'folder') {
        navigateTo({ source: 'workspace', folderId: row.id, localDepth: 0 });
        return;
      }
      if (row.kind === 'local-dir' && row.localEntry) {
        await enterLocalSubdir(row.localEntry);
        return;
      }
      if (row.kind === 'project' && row.project) {
        onOpenProjectId(row.project.id, row.project.name);
        return;
      }
      if (row.kind === 'dropped-file' && row.droppedFile) {
        if (onOpenLocalFile) onOpenLocalFile(row.droppedFile, mode);
        else onBrowseNativePicker(mode === 'import' ? 'import' : 'project');
        return;
      }
      if (row.kind === 'local-file' && row.localEntry?.handle.kind === 'file') {
        const file = await row.localEntry.handle.getFile();
        if (onOpenLocalFile) onOpenLocalFile(file, mode);
        else onBrowseNativePicker(mode === 'import' ? 'import' : 'project');
        return;
      }
      onBrowseNativePicker(mode === 'import' ? 'import' : 'project');
    },
    [enterLocalSubdir, mode, navigateTo, onBrowseNativePicker, onOpenLocalFile, onOpenProjectId]
  );

  const handleOpenSelected = useCallback(() => {
    if (selectedRow) {
      void activateRow(selectedRow);
      return;
    }
    const typed = filenameInput.trim().toLowerCase();
    if (typed) {
      const matchedRow = rows.find((r) => !r.isFolder && r.name.toLowerCase() === typed);
      if (matchedRow) {
        void activateRow(matchedRow);
        return;
      }
      const matchedProj = projects.find((p) => p.name.toLowerCase() === typed);
      if (matchedProj) {
        onOpenProjectId(matchedProj.id, matchedProj.name);
        return;
      }
    }
    onBrowseNativePicker(mode === 'import' ? 'import' : 'project');
  }, [activateRow, filenameInput, mode, onBrowseNativePicker, onOpenProjectId, projects, rows, selectedRow]);

  useEffect(() => {
    if (!open || pendingDeleteEntry) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onCancel();
        return;
      }
      const tag = (document.activeElement as HTMLElement | null)?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
      if (isSelectAllShortcut(e)) {
        if (rows.length > 0) {
          e.preventDefault();
          const allIds = rows.map((r) => r.id);
          setSelectedIds(allIds);
          if (!selectedId) setSelectedId(allIds[0]);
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
      if (isUpFolderShortcut(e) && canGoUp) {
        e.preventDefault();
        goUp();
      } else if (e.key === 'ArrowDown' && rows.length > 0) {
        e.preventDefault();
        const idx = rows.findIndex((r) => r.id === selectedId);
        const next = rows[Math.min(rows.length - 1, idx < 0 ? 0 : idx + 1)];
        setSelectedId(next.id);
        setSelectedIds([next.id]);
        if (!next.isFolder) setFilenameInput(next.name);
      } else if (e.key === 'ArrowUp' && rows.length > 0) {
        e.preventDefault();
        const idx = rows.findIndex((r) => r.id === selectedId);
        const next = rows[Math.max(0, idx <= 0 ? 0 : idx - 1)];
        setSelectedId(next.id);
        setSelectedIds([next.id]);
        if (!next.isFolder) setFilenameInput(next.name);
      } else if (e.key === 'Enter' && selectedRow) {
        e.preventDefault();
        void activateRow(selectedRow);
      } else if (e.key === 'F2' && selectedRow) {
        e.preventDefault();
        if (selectedRow.kind === 'folder' || selectedRow.kind === 'local-file') {
          setRenameTarget(selectedRow);
          setRenameInput(selectedRow.name);
          setRenameError(null);
          setCreatingFolder(false);
        } else if (selectedRow.kind === 'local-dir') {
          setFolderError('Renaming local PC folders is not supported by browser File System APIs.');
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
              id: r.id,
              name: r.name,
            })),
          });
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activateRow, canGoUp, goUp, lastVfsUndo, onCancel, open, pendingDeleteEntry, rows, selectedId, selectedIds, selectedRow, setSelectedId, setSelectedIds, setVfs]);

  if (!open) return null;

  const toggleSort = (field: BrowserSortField) => {
    if (sortField === field) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDir('asc');
    }
  };

  const handleCreateFolder = async () => {
    if (location.source === 'local') {
      const activeLocalDir = localStack[localStack.length - 1];
      if (!activeLocalDir) return;
      const res = await createDirectoryInHandle(activeLocalDir, newFolderName);
      if (!res.ok) {
        setFolderError(res.error);
        return;
      }
      await readLocalDirectory(activeLocalDir);
      setCreatingFolder(false);
      setNewFolderName('');
      setFolderError(null);
      return;
    }
    const res = createVirtualFolder(vfs, location.folderId, newFolderName);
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

  const handleConfirmRename = async () => {
    if (!renameTarget) return;
    if (renameTarget.kind === 'folder') {
      const res = renameVirtualFolder(vfs, renameTarget.id, renameInput);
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
      const activeLocalDir = localStack[localStack.length - 1];
      if (!activeLocalDir) return;
      const res = await renameFileInHandle(activeLocalDir, renameTarget.name, renameInput);
      if (!res.ok) {
        setRenameError(res.error);
        return;
      }
      await readLocalDirectory(activeLocalDir);
      setSelectedId(`lfile:${res.newName}`);
      setFilenameInput(res.newName);
      setRenameTarget(null);
      setRenameError(null);
    }
  };

  const handleDropFiles = (e: React.DragEvent) => {
    if (!e.dataTransfer.types.includes('Files')) {
      setIsDragOver(false);
      return;
    }
    e.preventDefault();
    setIsDragOver(false);
    const files = Array.from(e.dataTransfer.files);
    if (files.length === 0) return;
    setDroppedFiles((prev) => [...files, ...prev]);
    navigateTo({ source: 'dropped', folderId: null, localDepth: 0 });
    const first = files[0];
    setSelectedId(`drop:0:${first.name}`);
    setFilenameInput(first.name);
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
      if (dragged.kind === 'folder') {
        const moved = moveVirtualFolderToParent(nextState, dragged.id, targetFolderId);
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
      } else if (dragged.kind === 'virtual-file') {
        nextState = moveVirtualFileToFolder(nextState, { id: dragged.id }, targetFolderId);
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
      setFolderError(lastError);
      if (idsToMove.length > 1) setSelectedIds([]);
    } else if (lastError) {
      setFolderError(lastError);
    }
  };

  const listItems: FileBrowserListItem[] = rows.map((row) => ({
    id: row.id,
    name: row.name,
    isFolder: row.isFolder,
    ext: row.ext,
    modifiedLabel: row.modifiedMs ? formatDateShort(row.modifiedMs) : '—',
    sizeLabel: row.sizeLabel,
    thumbnailUrl: row.project?.previewSvg ? svgTextToDataUrl(row.project.previewSvg) : null,
    canOpenFolder: row.kind === 'folder',
    canRename: row.kind === 'folder' || row.kind === 'local-file',
    canDelete: row.kind === 'folder' || row.kind === 'local-file' || row.kind === 'local-dir',
    canDrag: row.kind === 'folder' || row.kind === 'project' || row.kind === 'virtual-file',
    canDropHere: row.kind === 'folder',
    renameTitle: row.kind === 'folder' ? 'Rename Folder (F2)' : 'Rename File (F2)',
    deleteTitle: row.isFolder ? 'Delete Folder (Del)' : 'Delete File (Del)',
  }));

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
          onDragOver={(e) => {
            if (!e.dataTransfer.types.includes('Files')) return;
            e.preventDefault();
            if (!isDragOver) setIsDragOver(true);
          }}
          onDragLeave={(e) => {
            if (e.currentTarget === e.target) setIsDragOver(false);
          }}
          onDrop={handleDropFiles}
          className={`vm-cad-dialog w-full max-w-[980px] h-[min(680px,90vh)] rounded-xl border bg-[var(--vm-bg-panel)] text-[var(--vm-text-primary)] shadow-2xl overflow-hidden flex flex-col transition-colors ${
            isDragOver ? 'border-sky-400 ring-2 ring-sky-400/40' : 'border-[var(--vm-border)]'
          }`}
          onClick={(e) => e.stopPropagation()}
        >
          {/* Window Header */}
          <div className="vm-cad-dialog-header h-11 px-4 bg-[var(--vm-bg-app)] border-b border-[var(--vm-border)] flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <FolderOpen className="w-4 h-4 text-sky-400 shrink-0" />
              <h2 id="vm-open-dialog-title" className="text-sm font-semibold truncate">
                {mode === 'import' ? 'Import File' : 'Open File'}
              </h2>
              <span className="text-[10.5px] text-[var(--vm-text-muted)] hidden sm:inline">
                · {rows.length} item{rows.length === 1 ? '' : 's'}
              </span>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setViewMode('list')}
                title="Details view"
                aria-label="Details list view"
                className={`w-7 h-7 flex items-center justify-center rounded-md border ${
                  viewMode === 'list'
                    ? 'border-sky-500/70 bg-sky-500/15 text-sky-400'
                    : 'border-transparent text-[var(--vm-text-secondary)] hover:bg-[var(--vm-bg-elevated)]'
                }`}
              >
                <List className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                title="Thumbnail grid view"
                aria-label="Thumbnail grid view"
                className={`w-7 h-7 flex items-center justify-center rounded-md border ${
                  viewMode === 'grid'
                    ? 'border-sky-500/70 bg-sky-500/15 text-sky-400'
                    : 'border-transparent text-[var(--vm-text-secondary)] hover:bg-[var(--vm-bg-elevated)]'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setShowPreview((v) => !v)}
                title={showPreview ? 'Hide preview pane' : 'Show preview pane'}
                aria-label="Toggle preview pane"
                className={`w-7 h-7 flex items-center justify-center rounded-md border hidden sm:flex ${
                  showPreview
                    ? 'border-sky-500/70 bg-sky-500/15 text-sky-400'
                    : 'border-transparent text-[var(--vm-text-secondary)] hover:bg-[var(--vm-bg-elevated)]'
                }`}
              >
                <PanelRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                aria-label="Close open dialog"
                onClick={onCancel}
                className="w-7 h-7 ml-1 flex items-center justify-center rounded-md text-[var(--vm-text-secondary)] hover:bg-[var(--vm-bg-elevated)] hover:text-[var(--vm-text-primary)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <FileBrowserToolbar
            canGoBack={canGoBack}
            canGoForward={canGoForward}
            canGoUp={canGoUp}
            onBack={goBack}
            onForward={goForward}
            onUp={goUp}
            showLocalIcon={location.source === 'local'}
            breadcrumbs={breadcrumbs.map((c, idx) => ({
              key: `${idx}-${c.label}`,
              label: c.label,
              active: idx === breadcrumbs.length - 1,
              onClick: c.onClick,
              onDropItem:
                location.source === 'workspace' && idx < breadcrumbs.length - 1
                  ? (draggedId) => handleMoveItemToFolder(draggedId, c.folderId)
                  : undefined,
            }))}
            onNewFolder={
              location.source === 'workspace' || location.source === 'local'
                ? () => {
                    setCreatingFolder(true);
                    setRenameTarget(null);
                    setFolderError(null);
                  }
                : undefined
            }
            newFolderTitle={
              location.source === 'local'
                ? 'Create new folder in open PC directory'
                : 'Create new workspace folder'
            }
          >
            <div className="flex items-center gap-1.5 h-7 px-2 rounded border border-[var(--vm-border)] bg-[var(--vm-bg-panel)]">
              <Search className="w-3 h-3 text-[var(--vm-text-muted)]" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search folder..."
                aria-label="Search files"
                className="w-28 sm:w-36 bg-transparent text-[11px] outline-none text-[var(--vm-text-primary)] placeholder:text-[var(--vm-text-muted)]"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label="Clear search"
                  className="text-[var(--vm-text-muted)] hover:text-[var(--vm-text-primary)]"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
          </FileBrowserToolbar>

          {creatingFolder && (
            <div className="px-3 py-2 bg-sky-500/10 border-b border-sky-500/30 flex flex-wrap items-center gap-2 text-xs shrink-0">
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
                onClick={() => void handleCreateFolder()}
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

          {renameTarget && (
            <div className="px-3 py-2 bg-sky-500/10 border-b border-sky-500/30 flex flex-wrap items-center gap-2 text-xs shrink-0">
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
                className="h-7 px-2 rounded border border-[var(--vm-border)] bg-[var(--vm-bg-app)] text-xs text-[var(--vm-text-primary)] outline-none focus:border-sky-500"
              />
              <button
                type="button"
                onClick={() => void handleConfirmRename()}
                className="h-7 px-3 rounded bg-sky-600 hover:bg-sky-500 text-white text-xs font-medium"
              >
                Save Name
              </button>
              <button
                type="button"
                onClick={() => setRenameTarget(null)}
                className="h-7 px-2 rounded text-[var(--vm-text-muted)] hover:text-[var(--vm-text-primary)] text-xs"
              >
                Cancel
              </button>
              {renameError && <span className="text-[11px] text-rose-400">{renameError}</span>}
            </div>
          )}

          {/* Main 3-Pane Area: Sidebar | Browser | Preview */}
          <div className="flex-1 min-h-0 flex overflow-hidden relative">
            {isDragOver && (
              <div className="absolute inset-0 z-20 bg-sky-500/15 backdrop-blur-[1px] flex flex-col items-center justify-center gap-2 pointer-events-none">
                <Upload className="w-8 h-8 text-sky-400" />
                <div className="text-sm font-semibold text-sky-200">Drop files here to preview & open</div>
              </div>
            )}

            {/* Quick Access Sidebar */}
            <aside className="w-44 shrink-0 border-r border-[var(--vm-border)] bg-[var(--vm-bg-app)]/50 p-2 space-y-1 hidden md:flex flex-col overflow-y-auto">
              <div className="px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[var(--vm-text-muted)]">
                Workspace
              </div>
              <button
                type="button"
                onClick={() => navigateTo({ source: 'workspace', folderId: null, localDepth: 0 })}
                className={`w-full h-7 px-2 rounded text-[11px] flex items-center gap-2 ${
                  location.source === 'workspace' && location.folderId === null
                    ? 'bg-sky-500/20 text-sky-300 font-medium'
                    : 'text-[var(--vm-text-secondary)] hover:bg-[var(--vm-bg-elevated)]'
                }`}
              >
                <FolderOpen className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                <span className="truncate">Workspace Root</span>
              </button>
              <button
                type="button"
                onClick={() => navigateTo({ source: 'recent', folderId: null, localDepth: 0 })}
                className={`w-full h-7 px-2 rounded text-[11px] flex items-center gap-2 ${
                  location.source === 'recent'
                    ? 'bg-sky-500/20 text-sky-300 font-medium'
                    : 'text-[var(--vm-text-secondary)] hover:bg-[var(--vm-bg-elevated)]'
                }`}
              >
                <Clock className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">Recent Projects</span>
              </button>
              {vfs.folders
                .filter((f) => f.parentId === null)
                .map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => navigateTo({ source: 'workspace', folderId: f.id, localDepth: 0 })}
                    className={`w-full h-7 px-2 rounded text-[11px] flex items-center gap-2 ${
                      location.source === 'workspace' && location.folderId === f.id
                        ? 'bg-sky-500/20 text-sky-300 font-medium'
                        : 'text-[var(--vm-text-secondary)] hover:bg-[var(--vm-bg-elevated)]'
                    }`}
                  >
                    <Folder className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                    <span className="truncate">{f.name}</span>
                  </button>
                ))}

              {droppedFiles.length > 0 && (
                <button
                  type="button"
                  onClick={() => navigateTo({ source: 'dropped', folderId: null, localDepth: 0 })}
                  className={`w-full h-7 px-2 rounded text-[11px] flex items-center gap-2 ${
                    location.source === 'dropped'
                      ? 'bg-sky-500/20 text-sky-300 font-medium'
                      : 'text-[var(--vm-text-secondary)] hover:bg-[var(--vm-bg-elevated)]'
                  }`}
                >
                  <Upload className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span className="truncate">Staged ({droppedFiles.length})</span>
                </button>
              )}

              <div className="pt-2 mt-2 border-t border-[var(--vm-border)] space-y-1">
                <div className="px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[var(--vm-text-muted)]">
                  This Device
                </div>
                {supportsDirectoryPicker && (
                  <button
                    type="button"
                    onClick={() => void handleOpenLocalFolder()}
                    className={`w-full h-7 px-2 rounded text-[11px] flex items-center gap-2 ${
                      location.source === 'local'
                        ? 'bg-sky-500/20 text-sky-300 font-medium'
                        : 'text-sky-400 hover:bg-sky-500/10'
                    }`}
                  >
                    <Folder className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">Open Local Folder...</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onBrowseNativePicker(mode === 'import' ? 'import' : 'project')}
                  className="w-full h-7 px-2 rounded text-[11px] flex items-center gap-2 text-[var(--vm-text-secondary)] hover:bg-[var(--vm-bg-elevated)]"
                >
                  <HardDrive className="w-3.5 h-3.5 shrink-0 text-sky-400" />
                  <span className="truncate">Browse This PC...</span>
                </button>
                <RecentFoldersSection
                  recentFolders={recentFolders}
                  recentFolderPerms={recentFolderPerms}
                  actionVerb="Open"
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
            </aside>

            {/* Center File List / Thumbnail Grid */}
            <div className="flex-1 min-w-0 overflow-y-auto bg-[var(--vm-bg-panel)]">
              <FileBrowserListView
                items={listItems}
                viewMode={viewMode}
                selectedId={selectedId}
                selectedIds={selectedIds}
                sortField={sortField}
                sortDir={sortDir}
                loading={localLoading}
                loadingMessage="Reading folder contents..."
                emptyMessage="No matching files in this location."
                emptyHint={
                  <>
                    Drop files here, open a local folder, or click <strong>Browse This PC...</strong>
                  </>
                }
                onToggleSort={toggleSort}
                onSelect={(id, modifiers) => {
                  const row = rows.find((r) => r.id === id);
                  if (!row) return;
                  applyRowSelection(
                    rows.map((r) => r.id),
                    row.id,
                    modifiers
                  );
                  setSelectedId(row.id);
                  if (!row.isFolder) setFilenameInput(row.name);
                }}
                onActivate={(id) => {
                  const row = rows.find((r) => r.id === id);
                  if (row) void activateRow(row);
                }}
                onOpenFolder={(id) => navigateTo({ source: 'workspace', folderId: id, localDepth: 0 })}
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
                      id: row.id,
                      name: row.name,
                    })),
                  });
                }}
                onMoveItemToFolder={handleMoveItemToFolder}
              />
            </div>

            {/* Right File Preview Pane */}
            {showPreview && (
              <OpenFilePreviewPane
                preview={preview}
                fallbackExt={selectedRow?.ext ?? ''}
                onImageDimensions={(title, width, height) => {
                  setPreview((prev) =>
                    prev.title === title
                      ? { ...prev, dimensions: { width, height } }
                      : prev
                  );
                }}
              />
            )}
          </div>

          {/* Footer: Filename input, File Type Filter & Action Buttons */}
          <div className="px-4 py-3 bg-[var(--vm-bg-app)] border-t border-[var(--vm-border)] space-y-2.5 shrink-0">
            <div className="grid grid-cols-1 sm:grid-cols-[72px_1fr_auto] gap-2 items-center">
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
                placeholder="Select a file, drop one here, or browse PC..."
                className="h-8 px-2.5 rounded-md border border-[var(--vm-border)] bg-[var(--vm-bg-panel)] text-xs text-[var(--vm-text-primary)] outline-none focus:border-sky-500 placeholder:text-[var(--vm-text-muted)]"
              />
              <select
                aria-label="File type filter"
                value={filterId}
                onChange={(e) => setFilterId(e.target.value)}
                className="h-8 px-2 rounded-md border border-[var(--vm-border)] bg-[var(--vm-bg-panel)] text-xs text-[var(--vm-text-primary)] outline-none focus:border-sky-500"
              >
                {OPEN_FILE_FILTERS.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onBrowseNativePicker(mode === 'import' ? 'import' : 'project')}
                  className="h-8 px-3 rounded-md border border-[var(--vm-border)] bg-[var(--vm-bg-panel)] hover:bg-[var(--vm-bg-elevated)] text-xs flex items-center gap-1.5"
                >
                  <HardDrive className="w-3.5 h-3.5 text-sky-400" />
                  <span>Browse This PC...</span>
                </button>
                {supportsDirectoryPicker && (
                  <button
                    type="button"
                    onClick={() => void handleOpenLocalFolder()}
                    className="h-8 px-3 rounded-md border border-[var(--vm-border)] bg-[var(--vm-bg-panel)] hover:bg-[var(--vm-bg-elevated)] text-xs flex items-center gap-1.5 md:hidden"
                  >
                    <Folder className="w-3.5 h-3.5 text-amber-400" />
                    <span>Folder</span>
                  </button>
                )}
                {rows.length > 0 && selectedIds.length < rows.length && (
                  <button
                    type="button"
                    onClick={() => {
                      const allIds = rows.map((r) => r.id);
                      setSelectedIds(allIds);
                      if (!selectedId) setSelectedId(allIds[0]);
                    }}
                    className="h-7 px-2 rounded border border-[var(--vm-border)] bg-[var(--vm-bg-panel)] hover:bg-[var(--vm-bg-elevated)] text-[11px] text-[var(--vm-text-secondary)]"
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
                      className="h-7 px-2 rounded border border-[var(--vm-border)] bg-[var(--vm-bg-panel)] hover:bg-[var(--vm-bg-elevated)] hover:border-sky-500/60 text-[11px] text-[var(--vm-text-secondary)] flex items-center gap-1"
                    >
                      <Pencil className="w-3 h-3" />
                      <span>Rename</span>
                    </button>
                  )}
                {selectedIds.length > 1 && (
                  <div className="flex items-center gap-1.5 pl-1">
                    <span className="text-[11px] font-medium text-sky-300 font-mono-tabular">
                      {selectedIds.length} selected
                    </span>
                    <button
                      type="button"
                      onClick={() => setSelectedIds(selectedId ? [selectedId] : [])}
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
                              id: r.id,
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
                    className="flex items-center gap-2 h-7 px-2.5 rounded border border-sky-500/40 bg-sky-500/10 text-[11px] text-sky-200"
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
              </div>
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
                  {selectedRow?.isFolder ? 'Open Folder' : mode === 'import' ? 'Import' : 'Open'}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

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
            if (location.folderId && vFolders.some((f) => f.id === location.folderId)) {
              navigateTo({ source: 'workspace', folderId: null, localDepth: 0 });
            }
          }
          if (localItems.length > 0) {
            const activeLocalDir = localStack[localStack.length - 1];
            if (activeLocalDir) {
              void (async () => {
                const errors: string[] = [];
                for (const li of localItems) {
                  const res = await removeEntryInHandle(activeLocalDir, li.name, li.kind === 'local-dir');
                  if (!res.ok) errors.push(`${li.name}: ${res.error}`);
                }
                if (errors.length > 0) setFolderError(errors.join('; '));
                await readLocalDirectory(activeLocalDir);
              })();
            }
          }
          const deletedIds = new Set(items.map((it) => it.id));
          if (selectedId && deletedIds.has(selectedId)) setSelectedId(null);
          setSelectedIds((prev) => prev.filter((id) => !deletedIds.has(id)));
        }}
      />
    </>
  );
};
