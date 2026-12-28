import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useFocusTrap } from '../hooks/useFocusTrap';
import {
  ArrowUp,
  ChevronRight,
  Download,
  ExternalLink,
  FileImage,
  FileText,
  Folder,
  FolderOpen,
  FolderPlus,
  Info,
  Search,
  X,
} from 'lucide-react';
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
  VirtualFsState,
  createVirtualFolder,
  detectFileCollision,
  getFolderBreadcrumbs,
  listChildFolders,
  loadVirtualFs,
  saveVirtualFs,
  upsertVirtualFile,
} from '../storage/virtualFileSystem';
import { ConfirmDialog } from './ShellFeedback';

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

function formatDateShort(iso: string): string {
  if (!iso) return 'Today';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Today';
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${dd}-${mm}-${yyyy} ${hh}:${min}`;
}

export const SaveFileDialog: React.FC<SaveFileDialogProps> = ({
  open,
  mode,
  initialName,
  initialFormat,
  reason,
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
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);

  const [scale, setScale] = useState<number>(2);
  const [quality, setQuality] = useState<number>(92);
  const [transparentBg, setTransparentBg] = useState<boolean>(true);
  const [allArtboards, setAllArtboards] = useState<boolean>(false);
  const [includePrintMarks, setIncludePrintMarks] = useState<boolean>(false);
  const [vfs, setVfs] = useState<VirtualFsState>(() => loadVirtualFs());
  const [currentFolderId, setCurrentFolderId] = useState<string | null>('fld_projects');
  const [creatingFolder, setCreatingFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [folderError, setFolderError] = useState<string | null>(null);
  const [overwriteTarget, setOverwriteTarget] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const stripped =
      (initialName || 'Untitled')
        .replace(/\.(vmp|vmpack|vm|pdf|ai|svg|eps|dxf|png|jpe?g|webp|json)$/i, '')
        .trim() || 'Untitled';
    setNameInput(stripped);
    setFormat(initialFormat);
    setSearchQuery('');
    setSelectedProjectId(null);
    setTransparentBg(initialFormat === 'png' || initialFormat === 'webp');
    setVfs(loadVirtualFs());
    setCreatingFolder(false);
    setNewFolderName('');
    setFolderError(null);
    setOverwriteTarget(null);
    void listProjectsFromStore()
      .then((rows) => setSavedProjects(rows))
      .catch(() => setSavedProjects([]));
  }, [open, initialName, initialFormat]);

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

  const filteredProjects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return savedProjects;
    return savedProjects.filter((p) => p.name.toLowerCase().includes(q));
  }, [savedProjects, searchQuery]);

  if (!open) return null;

  const finalFilename = sanitizeSaveFilename(nameInput, format);
  const meta = getProjectFormatMeta(format);
  const isRaster = meta.category === 'raster';
  const isPrintDoc = format === 'pdf' || format === 'ai';
  const isIframeBlocked = reason === 'iframe-blocked';
  const standaloneUrl = typeof window !== 'undefined' ? window.location.href : '#';
  const canTryPicker =
    !isIframeBlocked &&
    typeof window !== 'undefined' &&
    typeof (window as unknown as { showSaveFilePicker?: unknown }).showSaveFilePicker === 'function';

  const handleNameChange = (value: string) => {
    setNameInput(value);
    const detected = inferSaveFormatFromFilename(value, format);
    if (detected !== format && /\.[a-z0-9]{2,6}$/i.test(value.trim())) {
      setFormat(detected);
    }
  };

  const executeSave = () => {
    const updatedVfs = upsertVirtualFile(vfs, {
      name: finalFilename,
      folderId: currentFolderId,
      format,
    });
    setVfs(updatedVfs);
    saveVirtualFs(updatedVfs);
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
    setCurrentFolderId(res.folder.id);
    setCreatingFolder(false);
    setNewFolderName('');
    setFolderError(null);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const vfsCollision = detectFileCollision(vfs, currentFolderId, finalFilename);
    const projectCollision = savedProjects.some(
      (p) =>
        p.name.trim().toLowerCase() === finalFilename.replace(/\.[a-z0-9]+$/i, '').trim().toLowerCase() ||
        p.name.trim().toLowerCase() === finalFilename.trim().toLowerCase()
    );
    if (vfsCollision || (mode !== 'save' && projectCollision)) {
      setOverwriteTarget(finalFilename);
      return;
    }
    executeSave();
  };

  const breadcrumbs = getFolderBreadcrumbs(vfs, currentFolderId);
  const childFolders = listChildFolders(vfs, currentFolderId);

  const renderFormatIcon = () => {
    if (meta.category === 'raster') return <FileImage className="w-4 h-4 text-emerald-400 shrink-0" />;
    if (meta.category === 'vector') return <FileText className="w-4 h-4 text-amber-300 shrink-0" />;
    return (
      <img
        src="./icons/icon-64.png"
        alt="VECTOR MASTER file"
        className="w-4 h-4 object-contain shrink-0"
        draggable={false}
      />
    );
  };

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
        className="w-full max-w-[660px] rounded-xl border border-neutral-600/80 bg-[#1e1f23] text-[#e8eaed] shadow-2xl overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Title Bar */}
        <div className="h-11 px-4 bg-[#17181b] border-b border-neutral-700/80 flex items-center justify-between">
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
            <span className="text-[11px] text-neutral-400 hidden sm:inline">
              • {UNIVERSAL_SAVE_FORMATS.length} formats
            </span>
          </div>
          <button
            type="button"
            aria-label="Close save dialog"
            onClick={onCancel}
            className="w-7 h-7 flex items-center justify-center rounded-md text-neutral-300 hover:bg-neutral-700 hover:text-white transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-4">
          {/* Native Windows Explorer Picker Callout when blocked by preview iframe */}
          {isIframeBlocked && (
            <div className="rounded-lg border border-sky-500/40 bg-sky-500/10 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 min-w-0">
                <FolderOpen className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />
                <div className="text-[11.5px] leading-relaxed text-sky-100">
                  <div className="font-semibold text-white">Want the real Windows File Explorer Save dialog?</div>
                  <p className="text-sky-200/85 mt-0.5">
                    This embedded preview blocks direct PC folder selection (browsers only allow <span className="font-medium">Open</span> inside preview frames). Open Vector Master in its own tab to browse and save directly to any folder on your PC.
                  </p>
                </div>
              </div>
              <a
                href={standaloneUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={onSaveToBrowserOnly}
                className="shrink-0 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-md bg-sky-500 hover:bg-sky-400 text-xs font-medium text-white transition-colors whitespace-nowrap"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Open in New Tab</span>
              </a>
            </div>
          )}

          {/* File Name & Save As Type */}
          <div className="space-y-2.5">
            <div className="grid grid-cols-1 sm:grid-cols-[100px_1fr] gap-2 items-center">
              <label htmlFor="vm-save-filename-input" className="text-xs font-medium text-neutral-300 sm:text-right sm:pr-1">
                File name:
              </label>
              <div className="flex items-center rounded-md bg-[#141518] border border-neutral-600 focus-within:border-sky-400 overflow-hidden">
                <span className="pl-2.5 pr-1.5">{renderFormatIcon()}</span>
                <input
                  id="vm-save-filename-input"
                  type="text"
                  autoFocus
                  value={nameInput}
                  onChange={(e) => handleNameChange(e.target.value)}
                  placeholder="Enter file name"
                  className="flex-1 h-9 pr-2.5 text-xs bg-transparent outline-none text-white"
                />
                <span className="px-2.5 h-9 flex items-center text-[11px] font-mono border-l border-neutral-700 bg-[#1b1c20] text-sky-400">
                  .{format}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-[100px_1fr] gap-2 items-center">
              <label htmlFor="vm-save-format-select" className="text-xs font-medium text-neutral-300 sm:text-right sm:pr-1">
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
                className="h-9 px-3 text-xs bg-[#141518] border border-neutral-600 focus:border-sky-400 rounded-md outline-none text-neutral-100"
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

          {/* Format-Specific Options */}
          {isRaster && (
            <div className="rounded-lg border border-neutral-700/80 bg-[#17181b] px-3 py-2.5 flex flex-wrap items-center gap-4 text-xs text-neutral-200">
              <label className="flex items-center gap-1.5">
                <span className="text-neutral-400">Scale:</span>
                <select
                  value={scale}
                  onChange={(e) => setScale(Number(e.target.value))}
                  className="h-7 px-2 bg-[#23252a] border border-neutral-600 rounded text-xs text-white"
                >
                  <option value={1}>1x</option>
                  <option value={2}>2x (HD)</option>
                  <option value={3}>3x (Print)</option>
                  <option value={4}>4x (Ultra)</option>
                </select>
              </label>
              {(format === 'jpg' || format === 'webp') && (
                <label className="flex items-center gap-2">
                  <span className="text-neutral-400">Quality: {quality}%</span>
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
            </div>
          )}

          {isPrintDoc && (
            <div className="rounded-lg border border-neutral-700/80 bg-[#17181b] px-3 py-2.5 flex flex-wrap items-center gap-5 text-xs text-neutral-200">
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
            </div>
          )}

          {/* Directory Breadcrumb, Folder Browser & Saved Projects */}
          <div className="rounded-lg border border-neutral-700/80 overflow-hidden bg-[#17181b]">
            <div className="px-3 py-2 border-b border-neutral-700/70 flex flex-wrap items-center justify-between gap-2 bg-[#1c1e22]">
              <div className="flex items-center gap-1.5 min-w-0 flex-1">
                <button
                  type="button"
                  disabled={currentFolderId === null}
                  onClick={() => {
                    const cur = vfs.folders.find((f) => f.id === currentFolderId);
                    setCurrentFolderId(cur?.parentId ?? null);
                  }}
                  title="Up one folder"
                  className="h-6 w-6 rounded border border-neutral-700 bg-[#141518] flex items-center justify-center text-neutral-300 hover:bg-neutral-800 disabled:opacity-35 shrink-0"
                >
                  <ArrowUp className="w-3 h-3" />
                </button>
                <div className="flex items-center gap-0.5 text-[11px] overflow-x-auto no-scrollbar min-w-0">
                  {breadcrumbs.map((c, idx) => (
                    <React.Fragment key={c.id ?? 'root'}>
                      {idx > 0 && <ChevronRight className="w-3 h-3 text-neutral-500 shrink-0" />}
                      <button
                        type="button"
                        onClick={() => setCurrentFolderId(c.id)}
                        className={`px-1 rounded whitespace-nowrap hover:bg-neutral-700/60 ${
                          idx === breadcrumbs.length - 1 ? 'text-sky-400 font-medium' : 'text-neutral-300'
                        }`}
                      >
                        {c.name}
                      </button>
                    </React.Fragment>
                  ))}
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <span className="text-[10px] text-neutral-400 hidden sm:inline mr-1">
                  Saved Projects in Browser ({savedProjects.length})
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setCreatingFolder(true);
                    setFolderError(null);
                  }}
                  className="h-6 px-2 rounded border border-neutral-700 bg-[#141518] hover:bg-neutral-800 text-[10.5px] text-neutral-200 flex items-center gap-1"
                >
                  <FolderPlus className="w-3 h-3 text-amber-400" />
                  <span>New Folder</span>
                </button>
                <div className="flex items-center gap-1.5 px-2 h-6 rounded bg-[#131417] border border-neutral-700">
                  <Search className="w-3 h-3 text-neutral-500" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Filter..."
                    className="w-24 text-[11px] bg-transparent outline-none text-neutral-200 placeholder:text-neutral-500"
                  />
                </div>
              </div>
            </div>
            {creatingFolder && (
              <div className="px-3 py-1.5 bg-sky-500/10 border-b border-sky-500/30 flex flex-wrap items-center gap-2 text-[11px]">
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
                  className="h-6 px-2 rounded border border-neutral-600 bg-[#141518] text-white outline-none focus:border-sky-400"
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
                  className="h-6 px-2 text-neutral-400 hover:text-white"
                >
                  Cancel
                </button>
                {folderError && <span className="text-rose-400">{folderError}</span>}
              </div>
            )}
            <div className="max-h-36 overflow-y-auto">
              {childFolders.length === 0 && filteredProjects.length === 0 ? (
                <div className="py-5 text-center text-[11px] text-neutral-500">
                  Empty folder — save here or create a subfolder.
                </div>
              ) : (
                <table className="w-full text-left text-[11px] border-collapse">
                  <thead className="sticky top-0 bg-[#1a1b1f] text-neutral-400 border-b border-neutral-800">
                    <tr>
                      <th className="py-1 px-3 font-medium">Name</th>
                      <th className="py-1 px-2 font-medium w-32">Modified</th>
                      <th className="py-1 px-2 font-medium w-20 text-right">Size</th>
                    </tr>
                  </thead>
                  <tbody>
                    {childFolders.map((folder) => (
                      <tr
                        key={folder.id}
                        onClick={() => setCurrentFolderId(folder.id)}
                        className="cursor-pointer border-b border-neutral-800/50 hover:bg-white/5 text-neutral-200"
                      >
                        <td className="py-1.5 px-3 truncate">
                          <div className="flex items-center gap-2 truncate">
                            <Folder className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                            <span className="truncate font-medium">{folder.name}</span>
                          </div>
                        </td>
                        <td className="py-1.5 px-2 text-neutral-400 font-mono text-[10px]">
                          {formatDateShort(folder.createdAt)}
                        </td>
                        <td className="py-1.5 px-2 text-neutral-400 text-right text-[10px]">Folder</td>
                      </tr>
                    ))}
                    {filteredProjects.map((proj) => (
                      <tr
                        key={proj.id}
                        onClick={() => {
                          setSelectedProjectId(proj.id);
                          const clean =
                            proj.name
                              .replace(/\.(vmp|vmpack|vm|pdf|ai|svg|eps|dxf|png|jpe?g|webp|json)$/i, '')
                              .trim() || 'Untitled';
                          setNameInput(clean);
                        }}
                        className={`cursor-pointer border-b border-neutral-800/50 last:border-b-0 ${
                          selectedProjectId === proj.id ? 'bg-sky-500/20 text-white' : 'hover:bg-white/5 text-neutral-200'
                        }`}
                      >
                        <td className="py-1.5 px-3 truncate">
                          <div className="flex items-center gap-2 truncate">
                            <img
                              src="./icons/icon-64.png"
                              alt=""
                              className="w-4 h-4 object-contain shrink-0"
                              draggable={false}
                            />
                            <span className="truncate">{proj.name}</span>
                          </div>
                        </td>
                        <td className="py-1.5 px-2 text-neutral-400 font-mono text-[10px]">
                          {formatDateShort(proj.updatedAt)}
                        </td>
                        <td className="py-1.5 px-2 text-neutral-400 text-right font-mono text-[10px]">
                          {proj.objectCount} obj
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>

          {/* Honest Destination Hint */}
          <div className="flex items-start gap-2 text-[11px] text-neutral-400 leading-relaxed">
            <Info className="w-3.5 h-3.5 shrink-0 mt-0.5 text-neutral-500" />
            <span>
              {canTryPicker ? (
                <>Clicking <span className="text-neutral-200 font-medium">Choose Folder &amp; Save</span> opens your native Windows/OS Save dialog to save <span className="font-mono text-neutral-200">{finalFilename}</span> anywhere on your PC.</>
              ) : (
                <>
                  Downloads <span className="font-mono text-neutral-200">{finalFilename}</span> to your browser&apos;s <span className="text-neutral-200">Downloads</span> folder. In Edge/Chrome, turn on <span className="text-neutral-200">&ldquo;Ask me what to do with each download&rdquo;</span> to get a Windows Save As popup on every download.
                </>
              )}
            </span>
          </div>
        </div>

        {/* Footer Buttons */}
        <div className="px-4 py-3 bg-[#17181b] border-t border-neutral-700/80 flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={onSaveToBrowserOnly}
            className="h-8 px-3 rounded-md border border-neutral-600 bg-transparent hover:bg-neutral-800 text-xs text-neutral-300 transition-colors"
          >
            Save to Browser Only
          </button>

          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={onCancel}
              className="min-w-[88px] h-8 px-4 rounded-md border border-neutral-600 bg-[#27292e] hover:bg-neutral-700 text-xs text-neutral-100 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="min-w-[120px] h-8 px-4 rounded-md bg-sky-600 hover:bg-sky-500 text-xs font-medium text-white inline-flex items-center justify-center gap-1.5 transition-colors"
            >
              {canTryPicker ? <FolderOpen className="w-3.5 h-3.5" /> : <Download className="w-3.5 h-3.5" />}
              <span>{canTryPicker ? 'Choose Folder & Save' : `Download .${format}`}</span>
            </button>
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
