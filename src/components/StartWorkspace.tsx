import React, { useEffect, useMemo, useState } from 'react';
import {
  Clock,
  Copy,
  FilePlus2,
  FolderOpen,
  LayoutGrid,
  LayoutTemplate,
  List,
  Search,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { nextId } from '../engine/pathEngine';
import { ProjectSummary, VectorDocument } from '../engine/types';
import { renderDocumentThumbnailSvg } from '../export/exportEngine';
import { DESIGN_TEMPLATES, getTemplateThumbnailUrl } from '../presets/templatesData';
import {
  deleteProjectFromStore,
  listProjectsFromStore,
  loadProjectFromStore,
  saveProjectToStore,
} from '../storage/projectStorage';

interface StartWorkspaceProps {
  currentDoc: VectorDocument;
  onOpenNewDialog: () => void;
  onOpenFileDialog: () => void;
  onImportFileDialog: () => void;
  onOpenDocument: (doc: VectorDocument, label?: string) => void;
  onReturnToCanvas: () => void;
  onOpenAi: () => void;
}

function svgToDataUrl(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function formatDateLabel(iso: string): string {
  if (!iso) return 'Just now';
  try {
    const d = new Date(iso);
    return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  } catch {
    return iso;
  }
}

export const StartWorkspace: React.FC<StartWorkspaceProps> = ({
  currentDoc,
  onOpenNewDialog,
  onOpenFileDialog,
  onImportFileDialog,
  onOpenDocument,
  onReturnToCanvas,
  onOpenAi,
}) => {
  const [section, setSection] = useState<'recent' | 'templates'>('recent');
  const [templateCat, setTemplateCat] = useState<string>('All');
  const [templateLimit, setTemplateLimit] = useState<number>(25);
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [query, setQuery] = useState('');
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const refreshProjects = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const list = await listProjectsFromStore();
      setProjects(list);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load saved projects.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    refreshProjects();
  }, []);

  const currentDocThumb = useMemo(
    () => svgToDataUrl(renderDocumentThumbnailSvg(currentDoc)),
    [currentDoc]
  );

  const templateCategoryCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const tpl of DESIGN_TEMPLATES) {
      map.set(tpl.category, (map.get(tpl.category) ?? 0) + 1);
    }
    return map;
  }, []);

  const templateCategories = useMemo(
    () => ['All', ...Array.from(templateCategoryCounts.keys())],
    [templateCategoryCounts]
  );

  const filteredProjects = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return projects;
    return projects.filter((p) => p.name.toLowerCase().includes(q));
  }, [projects, query]);

  const filteredTemplates = useMemo(() => {
    const q = query.trim().toLowerCase();
    return DESIGN_TEMPLATES.filter((tpl) => {
      const catOk = templateCat === 'All' || tpl.category === templateCat;
      const qOk =
        !q ||
        tpl.name.toLowerCase().includes(q) ||
        tpl.category.toLowerCase().includes(q) ||
        tpl.description.toLowerCase().includes(q) ||
        `${tpl.width}x${tpl.height}`.includes(q);
      return catOk && qOk;
    });
  }, [templateCat, query]);

  const visibleTemplates = useMemo(
    () => filteredTemplates.slice(0, templateLimit),
    [filteredTemplates, templateLimit]
  );

  return (
    <div className="flex-1 min-h-0 flex bg-[var(--vm-bg-app)] text-[var(--vm-text-primary)] overflow-hidden select-none">
      {/* Left Action Rail (Matching Reference 1 Start Screen) */}
      <aside className="w-56 shrink-0 border-r border-[var(--vm-border)] bg-[var(--vm-bg-panel)] p-5 flex flex-col justify-between">
        <div className="space-y-6">
          {/* App Brand Lockup */}
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg overflow-hidden border border-white/15 flex items-center justify-center shrink-0 bg-[#090D52]">
              <img
                src="./assets/aistudio/Vector_Master_Gradient_Icon_c79e809e.png"
                alt="VECTOR MASTER"
                className="w-full h-full object-cover"
                draggable={false}
              />
            </div>
            <div>
              <div className="font-display font-bold text-sm leading-tight">VECTOR MASTER</div>
              <div className="text-[10px] text-[var(--vm-text-muted)]">Studio v1.0 · By Mosaddaq</div>
            </div>
          </div>

          {/* Navigation Sections */}
          <nav className="space-y-1">
            <button
              type="button"
              onClick={() => setSection('recent')}
              className={`w-full px-3 py-2 text-left text-xs font-semibold tracking-wide rounded-md flex items-center gap-2 transition-colors ${
                section === 'recent'
                  ? 'border-l-2 border-sky-400 bg-[var(--vm-bg-elevated)] text-[var(--vm-text-primary)]'
                  : 'text-[var(--vm-text-muted)] hover:text-[var(--vm-text-primary)] hover:bg-[var(--vm-bg-elevated)]/60'
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
              <span>RECENT</span>
            </button>
            <button
              type="button"
              onClick={() => setSection('templates')}
              className={`w-full px-3 py-2 text-left text-xs font-semibold tracking-wide rounded-md flex items-center gap-2 transition-colors ${
                section === 'templates'
                  ? 'border-l-2 border-sky-400 bg-[var(--vm-bg-elevated)] text-[var(--vm-text-primary)]'
                  : 'text-[var(--vm-text-muted)] hover:text-[var(--vm-text-primary)] hover:bg-[var(--vm-bg-elevated)]/60'
              }`}
            >
              <LayoutTemplate className="w-3.5 h-3.5" />
              <span>TEMPLATES</span>
            </button>
          </nav>

          {/* Primary Action Buttons matching Ref 1/2 */}
          <div className="space-y-2.5 pt-2">
            <button
              type="button"
              onClick={onOpenNewDialog}
              className="w-full px-4 py-2 rounded-full border border-[var(--vm-border)] bg-[var(--vm-bg-elevated)] hover:border-sky-400 hover:bg-sky-500/10 text-xs font-medium flex items-center justify-between transition-colors"
            >
              <span className="flex items-center gap-1.5">
                <FilePlus2 className="w-3.5 h-3.5 text-sky-400" />
                <span>New...</span>
              </span>
              <span className="text-[10px] font-mono-tabular text-[var(--vm-text-muted)]">Ctrl+N</span>
            </button>
            <button
              type="button"
              onClick={onOpenFileDialog}
              className="w-full px-4 py-2 rounded-full border border-[var(--vm-border)] bg-[var(--vm-bg-elevated)] hover:border-sky-400 hover:bg-sky-500/10 text-xs font-medium flex items-center justify-between transition-colors"
            >
              <span className="flex items-center gap-1.5">
                <FolderOpen className="w-3.5 h-3.5 text-sky-400" />
                <span>Open...</span>
              </span>
              <span className="text-[10px] font-mono-tabular text-[var(--vm-text-muted)]">Ctrl+O</span>
            </button>
            <button
              type="button"
              onClick={onImportFileDialog}
              className="w-full px-4 py-2 rounded-full border border-[var(--vm-border)] bg-transparent hover:border-sky-400 hover:bg-[var(--vm-bg-elevated)] text-xs font-medium flex items-center gap-1.5 transition-colors text-[var(--vm-text-secondary)]"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Import SVG / PDF / DXF...</span>
            </button>
          </div>
        </div>

        <div className="space-y-2 pt-4 border-t border-[var(--vm-border-subtle)]">
          <button
            type="button"
            onClick={onReturnToCanvas}
            className="w-full py-2 px-3 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold text-center"
          >
            Back to Active Canvas
          </button>
          <button
            type="button"
            onClick={onOpenAi}
            className="w-full py-1.5 px-3 rounded-lg bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] hover:border-sky-500 text-xs flex items-center justify-center gap-1.5 text-[var(--vm-text-secondary)]"
          >
            <Sparkles className="w-3.5 h-3.5 text-sky-400" />
            <span>AI Vector Studio</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area: Recent Thumbnail Gallery + Quick Templates */}
      <main className="flex-1 min-w-0 flex flex-col overflow-hidden bg-[var(--vm-bg-app)]">
        {/* Toolbar Header */}
        <div className="px-6 py-4 border-b border-[var(--vm-border)] flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setViewMode('list')}
              title="List View"
              className={`p-1.5 rounded ${
                viewMode === 'list' ? 'bg-sky-500/20 text-sky-400' : 'text-[var(--vm-text-muted)] hover:text-[var(--vm-text-primary)]'
              }`}
            >
              <List className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              title="Thumbnail Grid View"
              className={`p-1.5 rounded ${
                viewMode === 'grid' ? 'bg-sky-500/20 text-sky-400' : 'text-[var(--vm-text-muted)] hover:text-[var(--vm-text-primary)]'
              }`}
            >
              <LayoutGrid className="w-4 h-4" />
            </button>
            <span className="ml-2 text-xs font-semibold text-[var(--vm-text-secondary)]">
              {section === 'recent' ? `Recent Files & Active Workspace (${filteredProjects.length + 1})` : `Design Templates (${filteredTemplates.length})`}
            </span>
          </div>

          <div className="relative w-64">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--vm-text-muted)]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter recent or templates..."
              className="w-full pl-8 pr-3 py-1.5 rounded-md bg-[var(--vm-bg-panel)] border border-[var(--vm-border)] text-xs focus:outline-none focus:border-sky-500"
            />
          </div>
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-8">
          {errorMsg && (
            <div className="p-3 rounded-lg bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs">
              {errorMsg}
            </div>
          )}

          {section === 'recent' && (
            <>
              {/* Recent & Saved Artwork Cards */}
              <div className={viewMode === 'grid' ? 'grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6 gap-4' : 'space-y-2'}>
                {/* Current Session Active Document Card */}
                <div
                  onClick={onReturnToCanvas}
                  className={
                    viewMode === 'grid'
                      ? 'group cursor-pointer rounded-lg border border-sky-500/60 bg-[var(--vm-bg-panel)] overflow-hidden hover:border-sky-400 transition-colors flex flex-col'
                      : 'group cursor-pointer rounded-lg border border-sky-500/60 bg-[var(--vm-bg-panel)] px-3 py-2 flex items-center justify-between hover:border-sky-400'
                  }
                >
                  {viewMode === 'grid' ? (
                    <>
                      <div className="aspect-[4/3] bg-white/95 p-2 flex items-center justify-center overflow-hidden relative">
                        <img src={currentDocThumb} alt={currentDoc.name} className="max-w-full max-h-full object-contain" />
                        <span className="absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded bg-sky-600 text-[9px] font-semibold text-white">
                          Open
                        </span>
                      </div>
                      <div className="p-2.5 space-y-0.5">
                        <div className="text-xs font-medium truncate text-[var(--vm-text-primary)]">{currentDoc.name}.vmp</div>
                        <div className="text-[10px] text-[var(--vm-text-muted)]">
                          Active session · {currentDoc.artboards[0]?.width}×{currentDoc.artboards[0]?.height}
                        </div>
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="flex items-center gap-3 min-w-0">
                        <img src={currentDocThumb} alt={currentDoc.name} className="w-10 h-10 rounded bg-white object-contain p-0.5 shrink-0" />
                        <div className="min-w-0">
                          <div className="text-xs font-medium truncate">{currentDoc.name}.vmp</div>
                          <div className="text-[10px] text-sky-400">Active Tab · {currentDoc.artboards[0]?.width}×{currentDoc.artboards[0]?.height} px</div>
                        </div>
                      </div>
                      <span className="text-[11px] text-sky-400 font-medium">Resume →</span>
                    </>
                  )}
                </div>

                {/* Locally Saved Projects */}
                {filteredProjects.map((p) => {
                  const thumbUrl = p.previewSvg ? svgToDataUrl(p.previewSvg) : '';
                  const openProj = async () => {
                    try {
                      const loaded = await loadProjectFromStore(p.id);
                      if (loaded) onOpenDocument(loaded, `Open ${loaded.name}`);
                    } catch (err) {
                      setErrorMsg(err instanceof Error ? err.message : 'Unable to open project.');
                    }
                  };

                  if (viewMode === 'list') {
                    return (
                      <div
                        key={p.id}
                        onClick={openProj}
                        className="cursor-pointer rounded-lg border border-[var(--vm-border)] bg-[var(--vm-bg-panel)] px-3 py-2 flex items-center justify-between hover:border-sky-500"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-10 h-10 rounded bg-white flex items-center justify-center overflow-hidden p-0.5 shrink-0">
                            {thumbUrl ? <img src={thumbUrl} alt={p.name} className="max-w-full max-h-full object-contain" /> : null}
                          </div>
                          <div className="min-w-0">
                            <div className="text-xs font-medium truncate">{p.name}.vmp</div>
                            <div className="text-[10px] text-[var(--vm-text-muted)]">
                              {formatDateLabel(p.updatedAt)} · {p.width}×{p.height} · {p.objectCount} objects
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                          <button
                            type="button"
                            title="Duplicate"
                            onClick={async () => {
                              const loaded = await loadProjectFromStore(p.id);
                              if (loaded) {
                                loaded.id = nextId('doc');
                                loaded.name = `${loaded.name} Copy`;
                                await saveProjectToStore(loaded);
                                await refreshProjects();
                              }
                            }}
                            className="p-1.5 rounded hover:bg-[var(--vm-bg-elevated)] text-[var(--vm-text-muted)]"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            title="Delete"
                            onClick={async () => {
                              await deleteProjectFromStore(p.id);
                              await refreshProjects();
                            }}
                            className="p-1.5 rounded hover:bg-rose-500/20 text-rose-400"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  }

                  return (
                    <div
                      key={p.id}
                      onClick={openProj}
                      className="group cursor-pointer rounded-lg border border-[var(--vm-border)] bg-[var(--vm-bg-panel)] overflow-hidden hover:border-sky-500 transition-colors flex flex-col"
                    >
                      <div className="aspect-[4/3] bg-white/95 p-2 flex items-center justify-center overflow-hidden relative">
                        {thumbUrl ? (
                          <img src={thumbUrl} alt={p.name} className="max-w-full max-h-full object-contain" />
                        ) : (
                          <span className="text-xs text-slate-400">{p.width}×{p.height}</span>
                        )}
                        <div
                          className="hidden group-hover:flex absolute top-1.5 right-1.5 gap-1"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            title="Delete Project"
                            onClick={async () => {
                              await deleteProjectFromStore(p.id);
                              await refreshProjects();
                            }}
                            className="p-1 rounded bg-slate-900/80 text-rose-400 hover:bg-rose-600 hover:text-white"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                      <div className="p-2.5 space-y-0.5">
                        <div className="text-xs font-medium truncate text-[var(--vm-text-primary)]">{p.name}.vmp</div>
                        <div className="text-[10px] text-[var(--vm-text-muted)] truncate">{formatDateLabel(p.updatedAt)}</div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Starter Templates Carousel on Home Screen */}
              <div className="space-y-3 pt-2 border-t border-[var(--vm-border-subtle)]">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--vm-text-secondary)]">
                    Quick-Start Vector Templates
                  </h3>
                  <button
                    type="button"
                    onClick={() => setSection('templates')}
                    className="text-xs text-sky-400 hover:underline"
                  >
                    Browse All ({DESIGN_TEMPLATES.length}) →
                  </button>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-4">
                  {[
                    DESIGN_TEMPLATES.find((t) => t.id === 'tpl_biz_card'),
                    DESIGN_TEMPLATES.find((t) => t.id === 'tpl_id_card'),
                    DESIGN_TEMPLATES.find((t) => t.id === 'tpl_leaf_corporate_a5'),
                    DESIGN_TEMPLATES.find((t) => t.id === 'tpl_bro_corporate_trifold'),
                    DESIGN_TEMPLATES.find((t) => t.id === 'tpl_ban_web_hero'),
                  ]
                    .filter((x): x is NonNullable<typeof x> => Boolean(x))
                    .map((tpl) => (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() => onOpenDocument(tpl.build(), `Template: ${tpl.name}`)}
                        className="text-left rounded-lg border border-[var(--vm-border)] bg-[var(--vm-bg-panel)] overflow-hidden hover:border-sky-500 transition-colors flex flex-col"
                      >
                        <div className="aspect-[4/3] bg-white/95 p-2 flex items-center justify-center overflow-hidden">
                          <img src={getTemplateThumbnailUrl(tpl)} alt={tpl.name} className="max-w-full max-h-full object-contain" />
                        </div>
                        <div className="p-2.5 space-y-0.5">
                          <div className="text-xs font-medium truncate text-[var(--vm-text-primary)]">{tpl.name}</div>
                          <div className="text-[10px] font-mono-tabular text-[var(--vm-text-muted)]">
                            {tpl.category} · {tpl.width}×{tpl.height}
                          </div>
                        </div>
                      </button>
                    ))}
                </div>
              </div>
              {loading && projects.length === 0 && (
                <div className="text-xs text-[var(--vm-text-muted)]">Scanning local projects...</div>
              )}
            </>
          )}

          {section === 'templates' && (
            <div className="space-y-4">
              <div className="flex items-center gap-1.5 flex-wrap">
                {templateCategories.map((cat) => {
                  const count = cat === 'All' ? DESIGN_TEMPLATES.length : templateCategoryCounts.get(cat) ?? 0;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => {
                        setTemplateCat(cat);
                        setTemplateLimit(cat === 'All' ? 25 : 48);
                      }}
                      className={`px-2.5 py-1 rounded-md text-xs font-medium border whitespace-nowrap shrink-0 transition-colors ${
                        templateCat === cat
                          ? 'bg-sky-600 text-white border-sky-500'
                          : 'bg-[var(--vm-bg-panel)] text-[var(--vm-text-secondary)] border-[var(--vm-border)] hover:border-sky-500/60'
                      }`}
                    >
                      {cat} <span className="font-mono-tabular opacity-80">({count})</span>
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
                {visibleTemplates.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => onOpenDocument(tpl.build(), `Template: ${tpl.name}`)}
                    className="text-left rounded-lg border border-[var(--vm-border)] bg-[var(--vm-bg-panel)] overflow-hidden hover:border-sky-500 transition-colors flex flex-col"
                  >
                    <div className="aspect-[4/3] bg-white/95 p-2 flex items-center justify-center overflow-hidden">
                      <img src={getTemplateThumbnailUrl(tpl)} alt={tpl.name} loading="lazy" className="max-w-full max-h-full object-contain" />
                    </div>
                    <div className="p-2.5 space-y-1">
                      <div className="text-xs font-semibold truncate text-[var(--vm-text-primary)]">{tpl.name}</div>
                      <div className="text-[10px] font-mono-tabular text-[var(--vm-text-muted)] truncate">
                        {tpl.category} · {tpl.width}×{tpl.height} px
                      </div>
                    </div>
                  </button>
                ))}
              </div>

              {visibleTemplates.length < filteredTemplates.length && (
                <div className="flex justify-center pt-2">
                  <button
                    type="button"
                    onClick={() => setTemplateLimit((n) => n + 25)}
                    className="px-4 py-2 rounded-lg bg-[var(--vm-bg-panel)] border border-[var(--vm-border)] hover:border-sky-500 text-xs font-medium whitespace-nowrap shrink-0"
                  >
                    Load More ({filteredTemplates.length - visibleTemplates.length} remaining)
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </main>
    </div>
  );
};
