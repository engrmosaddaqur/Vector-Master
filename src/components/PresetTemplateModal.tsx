import React, { useEffect, useState } from 'react';
import { Copy, FolderOpen, Plus, Trash2, X } from 'lucide-react';
import { createNewDocument } from '../engine/documentFactory';
import { nextId } from '../engine/pathEngine';
import { ProjectSummary, UnitType, VectorDocument } from '../engine/types';
import { COLOR_PALETTE_PRESETS, DOCUMENT_PRESETS } from '../presets/presetsData';
import { DESIGN_TEMPLATES } from '../presets/templatesData';
import {
  deleteProjectFromStore,
  listProjectsFromStore,
  loadProjectFromStore,
  saveProjectToStore,
} from '../storage/projectStorage';

interface PresetTemplateModalProps {
  isOpen: boolean;
  initialTab?: 'templates' | 'documents' | 'projects';
  onClose: () => void;
  onCreateDocument: (doc: VectorDocument, label?: string) => void;
  onApplyPalette: (colors: string[]) => void;
}

export const PresetTemplateModal: React.FC<PresetTemplateModalProps> = ({
  isOpen,
  initialTab = 'templates',
  onClose,
  onCreateDocument,
  onApplyPalette,
}) => {
  const [tab, setTab] = useState<'templates' | 'documents' | 'projects'>(initialTab);
  const [templateCat, setTemplateCat] = useState('All');
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [projectError, setProjectError] = useState<string | null>(null);

  // Custom Document Size state
  const [customName, setCustomName] = useState('Custom Artwork');
  const [customW, setCustomW] = useState(1200);
  const [customH, setCustomH] = useState(900);
  const [customUnits, setCustomUnits] = useState<UnitType>('px');
  const [customRes, setCustomRes] = useState(300);
  const [customColorMode, setCustomColorMode] = useState<'RGB' | 'CMYK'>('RGB');
  const [customBleed, setCustomBleed] = useState(0);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  const refreshProjects = async () => {
    try {
      setProjectError(null);
      const list = await listProjectsFromStore();
      setProjects(list);
    } catch (err) {
      setProjectError(err instanceof Error ? err.message : 'Unable to load saved projects.');
    }
  };

  useEffect(() => {
    if (isOpen) {
      refreshProjects();
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const categories = ['All', ...Array.from(new Set(DESIGN_TEMPLATES.map((t) => t.category)))];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
      <div className="w-full max-w-5xl max-h-[88vh] rounded-2xl bg-[var(--vm-bg-panel)] border border-[var(--vm-border)] shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-[var(--vm-border)] flex items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-base font-bold text-[var(--vm-text-primary)]">
              Preset &amp; Template Center
            </h2>
            <p className="text-xs text-[var(--vm-text-muted)]">
              Start with a ready-made design template, document size preset, or saved project.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex p-1 rounded-lg bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)]">
              {(
                [
                  ['templates', 'Design Templates'],
                  ['documents', 'Document Sizes'],
                  ['projects', 'Saved Projects'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setTab(id)}
                  className={`px-3 py-1 rounded-md text-xs font-medium whitespace-nowrap ${
                    tab === id ? 'bg-sky-600 text-white' : 'text-[var(--vm-text-secondary)] hover:text-[var(--vm-text-primary)]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg hover:bg-[var(--vm-bg-elevated)] text-[var(--vm-text-secondary)]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5">
          {tab === 'templates' && (
            <div className="space-y-4">
              <div className="flex items-center gap-1.5 flex-wrap">
                {categories.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setTemplateCat(cat)}
                    className={`px-2.5 py-1 rounded-md text-xs font-medium border ${
                      templateCat === cat
                        ? 'bg-sky-600 text-white border-sky-500'
                        : 'bg-[var(--vm-bg-elevated)] text-[var(--vm-text-secondary)] border-[var(--vm-border)]'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {DESIGN_TEMPLATES.filter((t) => templateCat === 'All' || t.category === templateCat).map((tpl) => (
                  <div
                    key={tpl.id}
                    className="rounded-xl bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] hover:border-sky-500 transition-colors p-4 flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-[11px] text-[var(--vm-text-muted)]">
                        <span>{tpl.category}</span>
                        <span className="font-mono-tabular">
                          {tpl.width}×{tpl.height}
                        </span>
                      </div>
                      <div
                        className="h-24 rounded-lg border border-white/10 flex items-center justify-center p-3 text-center"
                        style={{
                          background: `linear-gradient(135deg, ${tpl.accentColor}22, ${tpl.accentColor}08)`,
                        }}
                      >
                        <span className="font-display font-bold text-sm text-[var(--vm-text-primary)]">{tpl.name}</span>
                      </div>
                      <p className="text-xs text-[var(--vm-text-secondary)] leading-relaxed">{tpl.description}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        onCreateDocument(tpl.build(), `Template: ${tpl.name}`);
                        onClose();
                      }}
                      className="w-full py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-medium"
                    >
                      Use This Template
                    </button>
                  </div>
                ))}
              </div>

              {/* Quick Palette Bar */}
              <div className="pt-4 border-t border-[var(--vm-border)]">
                <h3 className="text-xs font-semibold text-[var(--vm-text-secondary)] mb-2">
                  One-Click Color Palettes (Apply to current canvas)
                </h3>
                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2">
                  {COLOR_PALETTE_PRESETS.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        onApplyPalette(p.colors);
                        onClose();
                      }}
                      className="p-2 rounded-lg bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] hover:border-sky-500 text-left space-y-1"
                    >
                      <div className="text-[11px] font-medium">{p.name}</div>
                      <div className="grid grid-cols-5 h-3 rounded overflow-hidden">
                        {p.colors.map((c) => (
                          <div key={c} style={{ backgroundColor: c }} />
                        ))}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {tab === 'documents' && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
              <div className="lg:col-span-2 grid grid-cols-2 sm:grid-cols-3 gap-3">
                {DOCUMENT_PRESETS.map((dp) => (
                  <button
                    key={dp.id}
                    type="button"
                    onClick={() => {
                      const d = createNewDocument({
                        name: dp.name,
                        width: dp.width,
                        height: dp.height,
                        units: dp.units,
                        colorMode: dp.colorMode,
                        resolution: dp.resolution,
                        bleed: dp.bleed,
                        background: 'white',
                      });
                      onCreateDocument(d, `New ${dp.name}`);
                      onClose();
                    }}
                    className="p-3 rounded-xl bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] hover:border-sky-500 text-left space-y-1"
                  >
                    <div className="text-[10px] text-[var(--vm-text-muted)]">{dp.category}</div>
                    <div className="text-xs font-semibold text-[var(--vm-text-primary)]">{dp.name}</div>
                    <div className="text-[11px] font-mono-tabular text-sky-400">
                      {dp.width} × {dp.height} px · {dp.colorMode}
                    </div>
                  </button>
                ))}
              </div>

              {/* Custom Document Form */}
              <div className="p-4 rounded-xl bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] space-y-3 h-fit">
                <h3 className="text-sm font-semibold text-[var(--vm-text-primary)]">Custom Size</h3>
                <label className="block space-y-1 text-xs">
                  <span className="text-[var(--vm-text-muted)]">Document Name</span>
                  <input
                    type="text"
                    value={customName}
                    onChange={(e) => setCustomName(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded bg-[var(--vm-bg-panel)] border border-[var(--vm-border)]"
                  />
                </label>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <label className="space-y-1">
                    <span className="text-[var(--vm-text-muted)]">Width</span>
                    <input
                      type="number"
                      min={50}
                      value={customW}
                      onChange={(e) => setCustomW(Math.max(50, Number(e.target.value) || 800))}
                      className="w-full px-2 py-1.5 rounded bg-[var(--vm-bg-panel)] border border-[var(--vm-border)] font-mono-tabular"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[var(--vm-text-muted)]">Height</span>
                    <input
                      type="number"
                      min={50}
                      value={customH}
                      onChange={(e) => setCustomH(Math.max(50, Number(e.target.value) || 600))}
                      className="w-full px-2 py-1.5 rounded bg-[var(--vm-bg-panel)] border border-[var(--vm-border)] font-mono-tabular"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[var(--vm-text-muted)]">Units</span>
                    <select
                      value={customUnits}
                      onChange={(e) => setCustomUnits(e.target.value as UnitType)}
                      className="w-full px-2 py-1.5 rounded bg-[var(--vm-bg-panel)] border border-[var(--vm-border)]"
                    >
                      <option value="px">Pixels (px)</option>
                      <option value="mm">Millimeters (mm)</option>
                      <option value="in">Inches (in)</option>
                      <option value="pt">Points (pt)</option>
                    </select>
                  </label>
                  <label className="space-y-1">
                    <span className="text-[var(--vm-text-muted)]">Color Mode</span>
                    <select
                      value={customColorMode}
                      onChange={(e) => setCustomColorMode(e.target.value as 'RGB' | 'CMYK')}
                      className="w-full px-2 py-1.5 rounded bg-[var(--vm-bg-panel)] border border-[var(--vm-border)]"
                    >
                      <option value="RGB">RGB</option>
                      <option value="CMYK">CMYK</option>
                    </select>
                  </label>
                  <label className="space-y-1">
                    <span className="text-[var(--vm-text-muted)]">Resolution (PPI)</span>
                    <select
                      value={customRes}
                      onChange={(e) => setCustomRes(Number(e.target.value))}
                      className="w-full px-2 py-1.5 rounded bg-[var(--vm-bg-panel)] border border-[var(--vm-border)] font-mono-tabular"
                    >
                      <option value={72}>72 PPI</option>
                      <option value={150}>150 PPI</option>
                      <option value={300}>300 PPI</option>
                    </select>
                  </label>
                  <label className="space-y-1">
                    <span className="text-[var(--vm-text-muted)]">Bleed (px)</span>
                    <input
                      type="number"
                      min={0}
                      value={customBleed}
                      onChange={(e) => setCustomBleed(Math.max(0, Number(e.target.value) || 0))}
                      className="w-full px-2 py-1.5 rounded bg-[var(--vm-bg-panel)] border border-[var(--vm-border)] font-mono-tabular"
                    />
                  </label>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const w = customW;
                      setCustomW(customH);
                      setCustomH(w);
                    }}
                    className="px-3 py-2 rounded bg-[var(--vm-bg-panel)] border border-[var(--vm-border)] text-xs"
                  >
                    Flip Orientation
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onCreateDocument(
                        createNewDocument({
                          name: customName,
                          width: customW,
                          height: customH,
                          units: customUnits,
                          colorMode: customColorMode,
                          resolution: customRes,
                          bleed: customBleed,
                        }),
                        `New ${customName}`
                      );
                      onClose();
                    }}
                    className="flex-1 py-2 rounded bg-sky-600 hover:bg-sky-500 text-white text-xs font-medium flex items-center justify-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" /> Create Document
                  </button>
                </div>
              </div>
            </div>
          )}

          {tab === 'projects' && (
            <div className="space-y-3">
              {projectError && (
                <div className="p-2.5 rounded-lg bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs">
                  {projectError}
                </div>
              )}
              {projects.length === 0 ? (
                <div className="py-12 text-center text-xs text-[var(--vm-text-muted)]">
                  No locally saved projects yet. Click Save in the Title Bar to store projects locally.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {projects.map((p) => (
                    <div
                      key={p.id}
                      className="p-3.5 rounded-xl bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-sm font-semibold text-[var(--vm-text-primary)]">{p.name}</div>
                          <div className="text-[11px] font-mono-tabular text-[var(--vm-text-muted)]">
                            {p.width}×{p.height} · {p.objectCount} objects
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 pt-1">
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              setProjectError(null);
                              const loaded = await loadProjectFromStore(p.id);
                              if (loaded) {
                                onCreateDocument(loaded, `Open ${loaded.name}`);
                                onClose();
                              } else {
                                setProjectError('Project could not be loaded.');
                              }
                            } catch (err) {
                              setProjectError(err instanceof Error ? err.message : 'Failed to open project.');
                            }
                          }}
                          className="flex-1 py-1.5 rounded bg-sky-600 hover:bg-sky-500 text-white text-xs flex items-center justify-center gap-1"
                        >
                          <FolderOpen className="w-3.5 h-3.5" /> Open
                        </button>
                        <button
                          type="button"
                          title="Duplicate Project"
                          onClick={async () => {
                            try {
                              setProjectError(null);
                              const loaded = await loadProjectFromStore(p.id);
                              if (loaded) {
                                loaded.id = nextId('doc');
                                loaded.name = `${loaded.name} Copy`;
                                await saveProjectToStore(loaded);
                                await refreshProjects();
                              }
                            } catch (err) {
                              setProjectError(err instanceof Error ? err.message : 'Failed to duplicate project.');
                            }
                          }}
                          className="p-1.5 rounded bg-[var(--vm-bg-panel)] border border-[var(--vm-border)]"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          title="Delete Project"
                          onClick={async () => {
                            try {
                              setProjectError(null);
                              await deleteProjectFromStore(p.id);
                              await refreshProjects();
                            } catch (err) {
                              setProjectError(err instanceof Error ? err.message : 'Failed to delete project.');
                            }
                          }}
                          className="p-1.5 rounded bg-[var(--vm-bg-panel)] border border-[var(--vm-border)] text-rose-400 hover:bg-rose-500/20"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
