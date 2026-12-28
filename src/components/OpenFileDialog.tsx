import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ChevronRight,
  Clock,
  Folder,
  FolderOpen,
  FolderPlus,
  HardDrive,
  LayoutGrid,
  List,
  PanelRight,
  RotateCcw,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useFocusTrap } from '../hooks/useFocusTrap';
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
import { ConfirmDialog } from './ShellFeedback';
import { OpenFilePreviewPane, PreviewState, renderFileGlyph } from './OpenFilePreviewPane';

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
  const [vfs, setVfs] = useState<VirtualFsState>(() => loadVirtualFs());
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
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list');
  const [sortField, setSortField] = useState<BrowserSortField>('name');
  const [sortDir, setSortDir] = useState<BrowserSortDirection>('asc');
  const [showPreview, setShowPreview] = useState(true);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [filenameInput, setFilenameInput] = useState('');
  const [creatingFolder, setCreatingFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [folderError, setFolderError] = useState<string | null>(null);
  const [pendingDeleteFolder, setPendingDeleteFolder] = useState<{ id: string; name: string } | null>(null);

  const [preview, setPreview] = useState<PreviewState>({
    loading: false,
    mode: 'none',
    title: 'No file selected',
    subtitle: 'Select a file to inspect details and preview.',
  });

  const supportsDirectoryPicker =
    typeof window !== 'undefined' &&
    typeof (window as Window & { showDirectoryPicker?: unknown }).showDirectoryPicker === 'function';

  useFocusTrap(dialogRef, open && !pendingDeleteFolder, onCancel);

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
    setIsDragOver(false);
    setFilterId(mode === 'import' ? 'vector' : 'all');
    void listProjectsFromStore()
      .then((rows) => setProjects(rows))
      .catch(() => setProjects([]));
  }, [open, mode]);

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
            // Keep metadata optional if permission/read fails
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
    } catch {
      // User canceled picker
    }
  }, [mode, navigateTo, onBrowseNativePicker, readLocalDirectory]);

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
      return [{ label: 'Recent Projects', onClick: () => undefined }];
    }
    if (location.source === 'dropped') {
      return [{ label: 'Staged Local Files', onClick: () => undefined }];
    }
    if (location.source === 'local') {
      return localStack.map((handle, idx) => ({
        label: handle.name,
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
    if (!open || pendingDeleteFolder) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onCancel();
        return;
      }
      const tag = (document.activeElement as HTMLElement | null)?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
      if (e.key === 'Backspace' && canGoUp) {
        e.preventDefault();
        goUp();
      } else if (e.key === 'ArrowDown' && rows.length > 0) {
        e.preventDefault();
        const idx = rows.findIndex((r) => r.id === selectedId);
        const next = rows[Math.min(rows.length - 1, idx < 0 ? 0 : idx + 1)];
        setSelectedId(next.id);
        if (!next.isFolder) setFilenameInput(next.name);
      } else if (e.key === 'ArrowUp' && rows.length > 0) {
        e.preventDefault();
        const idx = rows.findIndex((r) => r.id === selectedId);
        const next = rows[Math.max(0, idx <= 0 ? 0 : idx - 1)];
        setSelectedId(next.id);
        if (!next.isFolder) setFilenameInput(next.name);
      } else if (e.key === 'Enter' && selectedRow) {
        e.preventDefault();
        void activateRow(selectedRow);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activateRow, canGoUp, goUp, onCancel, open, pendingDeleteFolder, rows, selectedId, selectedRow]);

  if (!open) return null;

  const toggleSort = (field: BrowserSortField) => {
    if (sortField === field) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDir('asc');
    }
  };

  const handleCreateFolder = () => {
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

  const handleDropFiles = (e: React.DragEvent) => {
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

  const SortIcon = sortDir === 'asc' ? ArrowUp : ArrowDown;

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
            e.preventDefault();
            if (!isDragOver) setIsDragOver(true);
          }}
          onDragLeave={(e) => {
            if (e.currentTarget === e.target) setIsDragOver(false);
          }}
          onDrop={handleDropFiles}
          className={`w-full max-w-[980px] h-[min(680px,90vh)] rounded-xl border bg-[var(--vm-bg-panel)] text-[var(--vm-text-primary)] shadow-2xl overflow-hidden flex flex-col transition-colors ${
            isDragOver ? 'border-sky-400 ring-2 ring-sky-400/40' : 'border-[var(--vm-border)]'
          }`}
          onClick={(e) => e.stopPropagation()}
        >
          {/* Window Header */}
          <div className="h-11 px-4 bg-[var(--vm-bg-app)] border-b border-[var(--vm-border)] flex items-center justify-between shrink-0">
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

          {/* Navigation & Address Bar */}
          <div className="px-3 py-2 bg-[var(--vm-bg-app)]/70 border-b border-[var(--vm-border)] flex flex-wrap items-center gap-1.5 shrink-0">
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={!canGoBack}
                onClick={goBack}
                title="Back"
                aria-label="Navigate back"
                className="h-7 w-7 rounded border border-[var(--vm-border)] flex items-center justify-center text-[var(--vm-text-secondary)] hover:bg-[var(--vm-bg-elevated)] disabled:opacity-35"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                disabled={!canGoForward}
                onClick={goForward}
                title="Forward"
                aria-label="Navigate forward"
                className="h-7 w-7 rounded border border-[var(--vm-border)] flex items-center justify-center text-[var(--vm-text-secondary)] hover:bg-[var(--vm-bg-elevated)] disabled:opacity-35"
              >
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                disabled={!canGoUp}
                onClick={goUp}
                title="Up One Folder (Backspace)"
                aria-label="Up one folder"
                className="h-7 w-7 rounded border border-[var(--vm-border)] flex items-center justify-center text-[var(--vm-text-secondary)] hover:bg-[var(--vm-bg-elevated)] disabled:opacity-35"
              >
                <ArrowUp className="w-3.5 h-3.5" />
              </button>
            </div>

            <nav
              aria-label="Directory Breadcrumb"
              className="flex-1 min-w-[160px] h-7 px-2 rounded border border-[var(--vm-border)] bg-[var(--vm-bg-panel)] flex items-center gap-1 overflow-x-auto no-scrollbar text-[11px]"
            >
              {location.source === 'local' && <HardDrive className="w-3 h-3 text-sky-400 shrink-0 mr-0.5" />}
              {breadcrumbs.map((c, idx) => (
                <React.Fragment key={`${idx}-${c.label}`}>
                  {idx > 0 && <ChevronRight className="w-3 h-3 text-[var(--vm-text-muted)] shrink-0" />}
                  <button
                    type="button"
                    onClick={c.onClick}
                    className={`px-1 rounded whitespace-nowrap hover:bg-[var(--vm-bg-elevated)] ${
                      idx === breadcrumbs.length - 1
                        ? 'font-semibold text-sky-400'
                        : 'text-[var(--vm-text-secondary)]'
                    }`}
                  >
                    {c.label}
                  </button>
                </React.Fragment>
              ))}
            </nav>

            {location.source === 'workspace' && (
              <button
                type="button"
                onClick={() => {
                  setCreatingFolder(true);
                  setFolderError(null);
                }}
                className="h-7 px-2.5 rounded border border-[var(--vm-border)] bg-[var(--vm-bg-panel)] hover:bg-[var(--vm-bg-elevated)] text-[11px] flex items-center gap-1.5"
              >
                <FolderPlus className="w-3.5 h-3.5 text-amber-400" />
                <span className="hidden md:inline">New Folder</span>
              </button>
            )}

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
          </div>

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
              {localLoading ? (
                <div className="h-full flex items-center justify-center text-xs text-[var(--vm-text-muted)]">
                  Reading folder contents...
                </div>
              ) : viewMode === 'list' ? (
                <table className="w-full text-left text-[11.5px] border-collapse">
                  <thead className="sticky top-0 z-10 bg-[var(--vm-bg-app)] border-b border-[var(--vm-border)] text-[var(--vm-text-muted)] text-[10.5px]">
                    <tr>
                      <th className="py-1.5 px-3 font-medium">
                        <button type="button" onClick={() => toggleSort('name')} className="inline-flex items-center gap-1 hover:text-[var(--vm-text-primary)]">
                          <span>Name</span>
                          {sortField === 'name' && <SortIcon className="w-3 h-3" />}
                        </button>
                      </th>
                      <th className="py-1.5 px-2 font-medium w-20">
                        <button type="button" onClick={() => toggleSort('type')} className="inline-flex items-center gap-1 hover:text-[var(--vm-text-primary)]">
                          <span>Type</span>
                          {sortField === 'type' && <SortIcon className="w-3 h-3" />}
                        </button>
                      </th>
                      <th className="py-1.5 px-2 font-medium w-32 hidden lg:table-cell">
                        <button type="button" onClick={() => toggleSort('modified')} className="inline-flex items-center gap-1 hover:text-[var(--vm-text-primary)]">
                          <span>Modified</span>
                          {sortField === 'modified' && <SortIcon className="w-3 h-3" />}
                        </button>
                      </th>
                      <th className="py-1.5 px-2 font-medium w-24 text-right">
                        <button type="button" onClick={() => toggleSort('size')} className="inline-flex items-center gap-1 hover:text-[var(--vm-text-primary)] ml-auto">
                          <span>Size</span>
                          {sortField === 'size' && <SortIcon className="w-3 h-3" />}
                        </button>
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--vm-border)]/40">
                    {rows.map((row) => {
                      const active = selectedId === row.id;
                      return (
                        <tr
                          key={row.id}
                          onClick={() => {
                            setSelectedId(row.id);
                            if (!row.isFolder) setFilenameInput(row.name);
                          }}
                          onDoubleClick={() => void activateRow(row)}
                          className={`cursor-pointer select-none ${
                            active
                              ? 'bg-sky-500/20 text-[var(--vm-text-primary)]'
                              : 'hover:bg-[var(--vm-bg-elevated)]/60'
                          }`}
                        >
                          <td className="py-2 px-3">
                            <div className="flex items-center gap-2 min-w-0">
                              {renderFileGlyph(row.ext, row.isFolder, 'w-4 h-4')}
                              <span className="truncate font-medium">{row.name}</span>
                            </div>
                          </td>
                          <td className="py-2 px-2 uppercase text-[10px] font-mono text-[var(--vm-text-muted)]">
                            {row.isFolder ? 'Folder' : row.ext ? `.${row.ext}` : 'File'}
                          </td>
                          <td className="py-2 px-2 text-[var(--vm-text-muted)] font-mono text-[10px] hidden lg:table-cell">
                            {row.modifiedMs ? formatDateShort(row.modifiedMs) : '—'}
                          </td>
                          <td className="py-2 px-2 text-right">
                            {row.kind === 'folder' ? (
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    navigateTo({ source: 'workspace', folderId: row.id, localDepth: 0 });
                                  }}
                                  className="text-[10px] text-sky-400 hover:underline"
                                >
                                  Open
                                </button>
                                <button
                                  type="button"
                                  title="Delete Folder"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setPendingDeleteFolder({ id: row.id, name: row.name });
                                  }}
                                  className="p-0.5 rounded text-[var(--vm-text-muted)] hover:text-rose-400"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              </div>
                            ) : (
                              <span className="text-[10px] font-mono text-[var(--vm-text-muted)]">
                                {row.sizeLabel}
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                    {rows.length === 0 && (
                      <tr>
                        <td colSpan={4} className="py-12 px-4 text-center text-xs text-[var(--vm-text-muted)] space-y-2">
                          <div>No matching files in this location.</div>
                          <div className="text-[11px]">
                            Drop files here, open a local folder, or click <strong>Browse This PC...</strong>
                          </div>
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              ) : (
                <div className="p-3 grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {rows.map((row) => {
                    const active = selectedId === row.id;
                    const thumb = row.project?.previewSvg ? svgTextToDataUrl(row.project.previewSvg) : null;
                    return (
                      <button
                        key={row.id}
                        type="button"
                        onClick={() => {
                          setSelectedId(row.id);
                          if (!row.isFolder) setFilenameInput(row.name);
                        }}
                        onDoubleClick={() => void activateRow(row)}
                        className={`p-2 rounded-lg border text-left transition-colors ${
                          active
                            ? 'border-sky-500 bg-sky-500/15'
                            : 'border-[var(--vm-border)] bg-[var(--vm-bg-elevated)]/40 hover:bg-[var(--vm-bg-elevated)]'
                        }`}
                      >
                        <div className="aspect-[4/3] rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)]/60 overflow-hidden flex items-center justify-center mb-1.5">
                          {thumb ? (
                            <img src={thumb} alt={row.name} className="w-full h-full object-contain p-1" />
                          ) : (
                            renderFileGlyph(row.ext, row.isFolder, 'w-8 h-8')
                          )}
                        </div>
                        <div className="text-[11px] font-medium truncate">{row.name}</div>
                        <div className="text-[10px] text-[var(--vm-text-muted)] font-mono flex items-center justify-between">
                          <span>{row.isFolder ? 'FOLDER' : row.ext ? `.${row.ext.toUpperCase()}` : 'FILE'}</span>
                          <span>{row.sizeLabel}</span>
                        </div>
                      </button>
                    );
                  })}
                  {rows.length === 0 && (
                    <div className="col-span-full py-12 text-center text-xs text-[var(--vm-text-muted)]">
                      No matching files in this location.
                    </div>
                  )}
                </div>
              )}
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
            if (location.folderId === pendingDeleteFolder.id) {
              navigateTo({ source: 'workspace', folderId: null, localDepth: 0 });
            }
          }
          setPendingDeleteFolder(null);
        }}
      />
    </>
  );
};
