import React, { useEffect, useMemo, useState } from 'react';
import {
  Copy,
  FileText,
  FolderOpen,
  Link2,
  Link2Off,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { createNewDocument, pxToUnit, unitToPx } from '../engine/documentFactory';
import { nextId } from '../engine/pathEngine';
import { ProjectSummary, UnitType, VectorDocument } from '../engine/types';
import { COLOR_PALETTE_PRESETS, DOCUMENT_PRESETS, DocumentPreset } from '../presets/presetsData';
import { DESIGN_TEMPLATES, getTemplateThumbnailUrl } from '../presets/templatesData';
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

type StudioCategory =
  | 'Recent'
  | 'Saved'
  | 'Mobile'
  | 'Web'
  | 'Print'
  | 'Film & Video'
  | 'Art & Illustration'
  | 'Templates';

function svgToDataUrl(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export const PresetTemplateModal: React.FC<PresetTemplateModalProps> = ({
  isOpen,
  initialTab = 'documents',
  onClose,
  onCreateDocument,
  onApplyPalette,
}) => {
  const mapInitialCategory = (t: 'templates' | 'documents' | 'projects'): StudioCategory => {
    if (t === 'templates') return 'Templates';
    if (t === 'projects') return 'Saved';
    return 'Print';
  };

  const [category, setCategory] = useState<StudioCategory>(() => mapInitialCategory(initialTab));
  const [templateCat, setTemplateCat] = useState('All');
  const [templateSearch, setTemplateSearch] = useState('');
  const [templateLimit, setTemplateLimit] = useState(24);
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [projectError, setProjectError] = useState<string | null>(null);
  const [selectedPresetId, setSelectedPresetId] = useState<string>('a4-portrait');

  // Right-hand Preset Details inspector (dimensions stored in current unit for exact editing)
  const [docName, setDocName] = useState('Untitled-1');
  const [units, setUnits] = useState<UnitType>('px');
  const [widthVal, setWidthVal] = useState(1080);
  const [heightVal, setHeightVal] = useState(1080);
  const [orientation, setOrientation] = useState<'portrait' | 'landscape'>('portrait');
  const [artboardsCount, setArtboardsCount] = useState(1);
  const [bleedLinked, setBleedLinked] = useState(true);
  const [bleedTop, setBleedTop] = useState(0);
  const [bleedBottom, setBleedBottom] = useState(0);
  const [bleedLeft, setBleedLeft] = useState(0);
  const [bleedRight, setBleedRight] = useState(0);
  const [colorMode, setColorMode] = useState<'RGB' | 'CMYK'>('RGB');
  const [resolution, setResolution] = useState(300);

  useEffect(() => {
    setCategory(mapInitialCategory(initialTab));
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

  const applyPresetToInspector = (dp: DocumentPreset) => {
    setSelectedPresetId(dp.id);
    setDocName(dp.name);
    setUnits(dp.units);
    setWidthVal(pxToUnit(dp.width, dp.units));
    setHeightVal(pxToUnit(dp.height, dp.units));
    setOrientation(dp.orientation);
    setColorMode(dp.colorMode);
    setResolution(dp.resolution);
    const b = dp.bleed || 0;
    setBleedTop(b);
    setBleedBottom(b);
    setBleedLeft(b);
    setBleedRight(b);
  };

  const handleUnitChange = (nextUnit: UnitType) => {
    const pxW = unitToPx(widthVal, units);
    const pxH = unitToPx(heightVal, units);
    setUnits(nextUnit);
    setWidthVal(pxToUnit(pxW, nextUnit));
    setHeightVal(pxToUnit(pxH, nextUnit));
  };

  const handleOrientationChange = (nextOri: 'portrait' | 'landscape') => {
    if (nextOri === orientation) return;
    setOrientation(nextOri);
    const w = widthVal;
    const h = heightVal;
    if ((nextOri === 'portrait' && w > h) || (nextOri === 'landscape' && h > w)) {
      setWidthVal(h);
      setHeightVal(w);
    }
  };

  const handleCreateFromInspector = () => {
    const pxW = Math.max(48, unitToPx(widthVal, units));
    const pxH = Math.max(48, unitToPx(heightVal, units));
    const d = createNewDocument({
      name: docName.trim() || 'Untitled-1',
      width: pxW,
      height: pxH,
      units,
      colorMode,
      resolution,
      bleed: Math.max(0, bleedTop),
      artboardCount: artboardsCount,
      background: 'white',
    });
    onCreateDocument(d, `New ${d.name}`);
    onClose();
  };

  const topCategories: StudioCategory[] = [
    'Recent',
    'Saved',
    'Mobile',
    'Web',
    'Print',
    'Film & Video',
    'Art & Illustration',
    'Templates',
  ];

  const visiblePresets: DocumentPreset[] =
    category === 'Recent'
      ? DOCUMENT_PRESETS.slice(0, 6)
      : DOCUMENT_PRESETS.filter((p) => p.category === category);

  const templateCategoryCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const t of DESIGN_TEMPLATES) {
      map.set(t.category, (map.get(t.category) ?? 0) + 1);
    }
    return map;
  }, []);

  const templateCategories = useMemo(
    () => ['All', ...Array.from(templateCategoryCounts.keys())],
    [templateCategoryCounts]
  );

  const filteredDesignTemplates = useMemo(() => {
    const q = templateSearch.trim().toLowerCase();
    return DESIGN_TEMPLATES.filter((t) => {
      const catOk = templateCat === 'All' || t.category === templateCat;
      const qOk =
        !q ||
        t.name.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q) ||
        `${t.width}x${t.height}`.includes(q);
      return catOk && qOk;
    });
  }, [templateCat, templateSearch]);

  const visibleTemplates = useMemo(
    () => filteredDesignTemplates.slice(0, templateLimit),
    [filteredDesignTemplates, templateLimit]
  );

  const isPresetMode = category !== 'Saved' && category !== 'Templates';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-4" onClick={onClose}>
      <div
        className="w-full max-w-5xl max-h-[88vh] rounded-xl bg-[var(--vm-bg-panel)] border border-[var(--vm-border)] shadow-2xl flex flex-col overflow-hidden text-[var(--vm-text-primary)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Title Bar */}
        <div className="px-5 py-3 border-b border-[var(--vm-border)] bg-[var(--vm-bg-app)] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="font-display text-sm font-bold">New Document</span>
            <span className="text-[11px] text-[var(--vm-text-muted)]">· Presets, Templates &amp; Projects</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded hover:bg-[var(--vm-bg-elevated)] text-[var(--vm-text-secondary)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Category Strip Matching Ref 3 */}
        <div className="px-4 border-b border-[var(--vm-border)] bg-[var(--vm-bg-panel)] flex items-center gap-1 overflow-x-auto shrink-0">
          {topCategories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`px-3 py-2.5 text-xs font-medium whitespace-nowrap border-b-2 transition-colors ${
                category === cat
                  ? 'border-sky-400 text-[var(--vm-text-primary)]'
                  : 'border-transparent text-[var(--vm-text-muted)] hover:text-[var(--vm-text-primary)]'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        {/* Main Studio Body */}
        {isPresetMode && (
          <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
            {/* Left/Center Preset Card Grid */}
            <div className="flex-1 min-w-0 overflow-y-auto p-5 bg-[var(--vm-bg-app)]/60 space-y-4">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--vm-text-muted)]">
                {category === 'Recent' ? `Your Recent Presets (${visiblePresets.length})` : `${category} Presets (${visiblePresets.length})`}
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3.5">
                {visiblePresets.map((dp) => {
                  const isSel = selectedPresetId === dp.id;
                  const unitW = pxToUnit(dp.width, dp.units);
                  const unitH = pxToUnit(dp.height, dp.units);
                  return (
                    <button
                      key={dp.id}
                      type="button"
                      onClick={() => applyPresetToInspector(dp)}
                      onDoubleClick={() => {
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
                      className={`p-3 rounded-lg border text-left transition-all flex flex-col items-center justify-between gap-2.5 min-h-[126px] ${
                        isSel
                          ? 'border-sky-500 bg-sky-500/10 ring-1 ring-sky-500/40'
                          : 'border-[var(--vm-border)] bg-[var(--vm-bg-elevated)] hover:border-sky-500/60'
                      }`}
                    >
                      {/* Clean geometric page glyph */}
                      <div className="flex-1 flex items-center justify-center w-full pt-1">
                        <div
                          className={`border-2 rounded-xs flex items-center justify-center ${
                            isSel ? 'border-sky-400 text-sky-400' : 'border-[var(--vm-text-muted)] text-[var(--vm-text-muted)]'
                          }`}
                          style={{
                            width: dp.orientation === 'landscape' ? 42 : 30,
                            height: dp.orientation === 'landscape' ? 30 : 42,
                          }}
                        >
                          <FileText className="w-3.5 h-3.5 opacity-60" />
                        </div>
                      </div>
                      <div className="w-full text-center space-y-0.5">
                        <div className="text-xs font-semibold truncate">{dp.name}</div>
                        <div className="text-[10px] font-mono-tabular text-[var(--vm-text-muted)]">
                          {unitW} × {unitH} {dp.units}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Right-Hand Preset Details Sidebar Matching Ref 3 */}
            <aside className="w-full lg:w-80 shrink-0 border-t lg:border-t-0 lg:border-l border-[var(--vm-border)] bg-[var(--vm-bg-panel)] p-4 flex flex-col justify-between gap-4 overflow-y-auto">
              <div className="space-y-3.5 text-xs">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--vm-text-muted)]">
                  Preset Details
                </div>

                <input
                  type="text"
                  value={docName}
                  onChange={(e) => setDocName(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] text-sm font-medium focus:outline-none focus:border-sky-500"
                />

                <div className="grid grid-cols-2 gap-2.5">
                  <label className="space-y-1">
                    <span className="text-[11px] text-[var(--vm-text-muted)]">Width</span>
                    <input
                      type="number"
                      min={1}
                      step="any"
                      value={widthVal}
                      onChange={(e) => setWidthVal(Math.max(1, Number(e.target.value) || 1))}
                      className="w-full px-2 py-1.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] font-mono-tabular"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[11px] text-[var(--vm-text-muted)]">Units</span>
                    <select
                      value={units}
                      onChange={(e) => handleUnitChange(e.target.value as UnitType)}
                      className="w-full px-2 py-1.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)]"
                    >
                      <option value="px">Pixels</option>
                      <option value="pt">Points</option>
                      <option value="mm">Millimeters</option>
                      <option value="in">Inches</option>
                    </select>
                  </label>

                  <label className="space-y-1">
                    <span className="text-[11px] text-[var(--vm-text-muted)]">Height</span>
                    <input
                      type="number"
                      min={1}
                      step="any"
                      value={heightVal}
                      onChange={(e) => setHeightVal(Math.max(1, Number(e.target.value) || 1))}
                      className="w-full px-2 py-1.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] font-mono-tabular"
                    />
                  </label>

                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <span className="text-[11px] text-[var(--vm-text-muted)]">Orientation</span>
                      <div className="flex gap-1 pt-0.5">
                        <button
                          type="button"
                          title="Portrait"
                          onClick={() => handleOrientationChange('portrait')}
                          className={`flex-1 h-7 rounded border flex items-center justify-center ${
                            orientation === 'portrait'
                              ? 'border-sky-500 bg-sky-500/20 text-sky-400'
                              : 'border-[var(--vm-border)] bg-[var(--vm-bg-app)]'
                          }`}
                        >
                          <span className="w-2.5 h-3.5 border border-current rounded-[1px]" />
                        </button>
                        <button
                          type="button"
                          title="Landscape"
                          onClick={() => handleOrientationChange('landscape')}
                          className={`flex-1 h-7 rounded border flex items-center justify-center ${
                            orientation === 'landscape'
                              ? 'border-sky-500 bg-sky-500/20 text-sky-400'
                              : 'border-[var(--vm-border)] bg-[var(--vm-bg-app)]'
                          }`}
                        >
                          <span className="w-3.5 h-2.5 border border-current rounded-[1px]" />
                        </button>
                      </div>
                    </div>

                    <label className="space-y-1">
                      <span className="text-[11px] text-[var(--vm-text-muted)]">Artboards</span>
                      <input
                        type="number"
                        min={1}
                        max={12}
                        value={artboardsCount}
                        onChange={(e) => setArtboardsCount(Math.max(1, Math.min(12, Number(e.target.value) || 1)))}
                        className="w-full h-7 px-2 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] font-mono-tabular"
                      />
                    </label>
                  </div>
                </div>

                {/* Bleed 4-way Linked Section */}
                <div className="space-y-1.5 pt-1 border-t border-[var(--vm-border-subtle)]">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] text-[var(--vm-text-muted)]">Bleed (px)</span>
                    <button
                      type="button"
                      onClick={() => setBleedLinked((v) => !v)}
                      title={bleedLinked ? 'Linked Bleed' : 'Unlinked Bleed'}
                      className={`p-1 rounded ${bleedLinked ? 'text-sky-400 bg-sky-500/15' : 'text-[var(--vm-text-muted)]'}`}
                    >
                      {bleedLinked ? <Link2 className="w-3.5 h-3.5" /> : <Link2Off className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {[
                      ['Top', bleedTop, (v: number) => { setBleedTop(v); if (bleedLinked) { setBleedBottom(v); setBleedLeft(v); setBleedRight(v); } }],
                      ['Bottom', bleedBottom, (v: number) => { setBleedBottom(v); if (bleedLinked) { setBleedTop(v); setBleedLeft(v); setBleedRight(v); } }],
                      ['Left', bleedLeft, (v: number) => { setBleedLeft(v); if (bleedLinked) { setBleedTop(v); setBleedBottom(v); setBleedRight(v); } }],
                      ['Right', bleedRight, (v: number) => { setBleedRight(v); if (bleedLinked) { setBleedTop(v); setBleedBottom(v); setBleedLeft(v); } }],
                    ].map(([lbl, val, setter]) => (
                      <label key={lbl as string} className="space-y-0.5">
                        <span className="text-[10px] text-[var(--vm-text-muted)]">{lbl as string}</span>
                        <input
                          type="number"
                          min={0}
                          value={val as number}
                          onChange={(e) => (setter as (n: number) => void)(Math.max(0, Number(e.target.value) || 0))}
                          className="w-full px-2 py-1 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] font-mono-tabular"
                        />
                      </label>
                    ))}
                  </div>
                </div>

                {/* Color Mode & Raster Effects */}
                <div className="grid grid-cols-2 gap-2.5 pt-1 border-t border-[var(--vm-border-subtle)]">
                  <label className="space-y-1">
                    <span className="text-[11px] text-[var(--vm-text-muted)]">Color Mode</span>
                    <select
                      value={colorMode}
                      onChange={(e) => setColorMode(e.target.value as 'RGB' | 'CMYK')}
                      className="w-full px-2 py-1.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)]"
                    >
                      <option value="RGB">RGB Color</option>
                      <option value="CMYK">CMYK Color</option>
                    </select>
                  </label>
                  <label className="space-y-1">
                    <span className="text-[11px] text-[var(--vm-text-muted)]">Raster Effects</span>
                    <select
                      value={resolution}
                      onChange={(e) => setResolution(Number(e.target.value))}
                      className="w-full px-2 py-1.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] font-mono-tabular"
                    >
                      <option value={300}>High (300 ppi)</option>
                      <option value={150}>Medium (150 ppi)</option>
                      <option value={72}>Screen (72 ppi)</option>
                    </select>
                  </label>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-[var(--vm-border)]">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-1.5 rounded-full border border-[var(--vm-border)] hover:bg-[var(--vm-bg-elevated)] text-xs font-medium"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={handleCreateFromInspector}
                  className="px-5 py-1.5 rounded-full bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Create</span>
                </button>
              </div>
            </aside>
          </div>
        )}

        {/* Design Templates Gallery */}
        {category === 'Templates' && (
          <div className="flex-1 overflow-y-auto p-5 space-y-5 bg-[var(--vm-bg-app)]/50">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-xs font-semibold text-[var(--vm-text-primary)]">
                  Offline Editable Document Presets ({DESIGN_TEMPLATES.length} Ready-Made Masters)
                </div>
                <div className="text-[11px] text-[var(--vm-text-muted)]">
                  Select any layout and click text, logos, colors, or QR blocks on the canvas to edit &amp; replace details.
                </div>
              </div>
              <div className="relative w-full sm:w-64">
                <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--vm-text-muted)]" />
                <input
                  type="text"
                  value={templateSearch}
                  onChange={(e) => {
                    setTemplateSearch(e.target.value);
                    setTemplateLimit(24);
                  }}
                  placeholder="Search cards, brochures, banners..."
                  className="w-full pl-8 pr-2.5 py-1.5 rounded-md bg-[var(--vm-bg-panel)] border border-[var(--vm-border)] text-xs"
                />
              </div>
            </div>

            <div className="flex items-center gap-1.5 flex-wrap">
              {templateCategories.map((cat) => {
                const count = cat === 'All' ? DESIGN_TEMPLATES.length : templateCategoryCounts.get(cat) ?? 0;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => {
                      setTemplateCat(cat);
                      setTemplateLimit(cat === 'All' ? 24 : 48);
                    }}
                    className={`px-2.5 py-1 rounded-md text-xs font-medium border whitespace-nowrap shrink-0 transition-colors ${
                      templateCat === cat
                        ? 'bg-sky-600 text-white border-sky-500'
                        : 'bg-[var(--vm-bg-elevated)] text-[var(--vm-text-secondary)] border-[var(--vm-border)] hover:border-sky-500/60'
                    }`}
                  >
                    {cat} <span className="font-mono-tabular opacity-80">({count})</span>
                  </button>
                );
              })}
            </div>

            {filteredDesignTemplates.length === 0 ? (
              <div className="py-12 text-center text-xs text-[var(--vm-text-muted)]">
                No templates match "{templateSearch}". Clear search or pick another category.
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {visibleTemplates.map((tpl) => (
                    <div
                      key={tpl.id}
                      className="rounded-xl bg-[var(--vm-bg-panel)] border border-[var(--vm-border)] hover:border-sky-500 transition-colors overflow-hidden flex flex-col justify-between"
                    >
                      <div className="aspect-[16/10] bg-white p-3 flex items-center justify-center overflow-hidden border-b border-[var(--vm-border-subtle)]">
                        <img
                          src={getTemplateThumbnailUrl(tpl)}
                          alt={tpl.name}
                          loading="lazy"
                          className="max-w-full max-h-full object-contain"
                        />
                      </div>
                      <div className="p-3.5 space-y-2.5">
                        <div className="flex items-center justify-between text-[11px] text-[var(--vm-text-muted)] gap-2">
                          <span className="truncate">{tpl.category}</span>
                          <span className="font-mono-tabular shrink-0">
                            {tpl.width}×{tpl.height} px{tpl.artboards && tpl.artboards > 1 ? ` · ${tpl.artboards}p` : ''}
                          </span>
                        </div>
                        <div className="font-display font-bold text-sm truncate">{tpl.name}</div>
                        <p className="text-xs text-[var(--vm-text-secondary)] leading-relaxed line-clamp-2">{tpl.description}</p>
                        <button
                          type="button"
                          onClick={() => {
                            onCreateDocument(tpl.build(), `Template: ${tpl.name}`);
                            onClose();
                          }}
                          className="w-full py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-medium whitespace-nowrap shrink-0"
                        >
                          Use &amp; Edit Template
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                {visibleTemplates.length < filteredDesignTemplates.length && (
                  <div className="flex justify-center pt-2">
                    <button
                      type="button"
                      onClick={() => setTemplateLimit((n) => n + 24)}
                      className="px-4 py-2 rounded-lg bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] hover:border-sky-500 text-xs font-medium whitespace-nowrap shrink-0"
                    >
                      Show More ({filteredDesignTemplates.length - visibleTemplates.length} remaining)
                    </button>
                  </div>
                )}
              </>
            )}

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

        {/* Saved Projects Gallery */}
        {category === 'Saved' && (
          <div className="flex-1 overflow-y-auto p-5 space-y-3 bg-[var(--vm-bg-app)]/50">
            {projectError && (
              <div className="p-2.5 rounded-lg bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs">
                {projectError}
              </div>
            )}
            {projects.length === 0 ? (
              <div className="py-16 text-center text-xs text-[var(--vm-text-muted)]">
                No locally saved projects yet. Click Save in the Title Bar to store projects locally.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                {projects.map((p) => (
                  <div
                    key={p.id}
                    className="rounded-xl bg-[var(--vm-bg-panel)] border border-[var(--vm-border)] overflow-hidden flex flex-col justify-between"
                  >
                    <div className="aspect-[4/3] bg-white p-2 flex items-center justify-center overflow-hidden border-b border-[var(--vm-border-subtle)]">
                      {p.previewSvg ? (
                        <img src={svgToDataUrl(p.previewSvg)} alt={p.name} className="max-w-full max-h-full object-contain" />
                      ) : (
                        <span className="text-xs text-slate-400">{p.width}×{p.height}</span>
                      )}
                    </div>
                    <div className="p-3 space-y-2">
                      <div>
                        <div className="text-xs font-semibold truncate">{p.name}</div>
                        <div className="text-[10px] font-mono-tabular text-[var(--vm-text-muted)]">
                          {p.width}×{p.height} · {p.objectCount} objects
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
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
                          className="p-1.5 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)]"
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
                          className="p-1.5 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] text-rose-400 hover:bg-rose-500/20"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
