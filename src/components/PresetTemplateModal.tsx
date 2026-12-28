import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useFocusTrap } from '../hooks/useFocusTrap';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Copy,
  Eye,
  FolderOpen,
  Link2,
  Link2Off,
  Plus,
  Search,
  Star,
  Tag,
  Trash2,
  Wand2,
  X,
} from 'lucide-react';
import { createNewDocument, pxToUnit, unitToPx } from '../engine/documentFactory';
import { nextId } from '../engine/pathEngine';
import {
  addCustomTagToTemplate,
  deleteUserTemplate,
  deriveTemplateSubCategories,
  getAllUniqueCustomTags,
  listUserTemplates,
  loadAllCustomTags,
  loadFavoriteTemplateIds,
  loadRecentTemplateIds,
  recordRecentTemplate,
  removeCustomTagFromTemplate,
  SavedUserTemplate,
  toggleFavoriteTemplate,
} from '../engine/templateMetaStore';
import { Artboard, ProjectSummary, UnitType, VectorDocument } from '../engine/types';
import { serializeArtboardToSvg } from '../export/exportEngine';
import { COLOR_PALETTE_PRESETS, DOCUMENT_PRESETS, DocumentPreset } from '../presets/presetsData';
import { DESIGN_TEMPLATES, DesignTemplate, getTemplateThumbnailUrl } from '../presets/templatesData';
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
  onUseTemplateForFill?: (doc: VectorDocument, label?: string) => void;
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

type PreviewZoom = 'fit' | '100' | '150';

const PRIORITY_TEMPLATE_ORDER: string[] = [
  'Visiting Card',
  'ID Card',
  'Booklet & Catalog',
  'Banner',
  'Brochure',
  'Leaflet & Flyer',
  'Certificate',
  'Invoice & Stationery',
  'Social Media & YouTube',
  'Poster & Invitation',
  'Logo, Packaging & Apparel',
  'UI/UX Wireframe',
  'Isometric Branding',
];

const SPECIAL_TEMPLATE_TABS = ['Favorites', 'Recent', 'My Templates'] as const;

const SUB_CATEGORY_ORDER: string[] = [
  'Double-Sided',
  'Multi-Page',
  'Bilingual (EN/BN)',
  'Portrait',
  'Landscape',
  'Square',
  'Tri-Fold',
  'Bi-Fold',
  'Minimal',
  'Corporate',
  'Dark Style',
  'Event',
  'Industry',
];

function svgToDataUrl(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function renderScopedArtboardSvgUrl(doc: VectorDocument, artboard: Artboard, scopeKey: string): string {
  const ns = `pv_${scopeKey.replace(/[^a-zA-Z0-9_-]/g, '')}_`;
  const raw = serializeArtboardToSvg(doc, artboard, [], false)
    .replace(/<\?xml[^?]*\?>\s*/i, '')
    .replace(/id="(grad_|fx_|clip_|mk_|exp_tpath_|mesh_)/g, `id="${ns}$1`)
    .replace(/url\(#(grad_|fx_|clip_|mk_|mesh_)/g, `url(#${ns}$1`)
    .replace(/href="#(exp_tpath_)/g, `href="#${ns}$1`);
  return svgToDataUrl(raw);
}

function getScaledBoxSize(width: number, height: number, maxW = 58, maxH = 42): { w: number; h: number } {
  const safeW = Math.max(1, width);
  const safeH = Math.max(1, height);
  const ratio = safeW / safeH;
  if (ratio >= maxW / maxH) {
    return { w: maxW, h: Math.max(14, Math.round(maxW / ratio)) };
  }
  return { w: Math.max(14, Math.round(maxH * ratio)), h: maxH };
}

const cardArtboardThumbCache = new Map<string, string>();

function getCardArtboardThumbUrl(tpl: DesignTemplate, pageIdx: number): string {
  if (pageIdx <= 0) return getTemplateThumbnailUrl(tpl);
  const key = `${tpl.id}_p${pageIdx}`;
  const cached = cardArtboardThumbCache.get(key);
  if (cached) return cached;
  const doc = tpl.build();
  const ab = doc.artboards[Math.min(pageIdx, doc.artboards.length - 1)];
  if (!ab) return getTemplateThumbnailUrl(tpl);
  const url = renderScopedArtboardSvgUrl(doc, ab, key);
  cardArtboardThumbCache.set(key, url);
  return url;
}

const QUICK_TEMPLATE_LINKS: Array<{ label: string; category: string }> = [
  { label: 'Visiting Cards', category: 'Visiting Card' },
  { label: 'ID Cards', category: 'ID Card' },
  { label: 'Booklets', category: 'Booklet & Catalog' },
  { label: 'Banners', category: 'Banner' },
];

function matchesTemplateQuery(tpl: DesignTemplate, rawQuery: string, extraTags: string[] = []): boolean {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return true;
  const tagText = [...(tpl.tags ?? []), ...extraTags].join(' ');
  const haystack = `${tpl.name} ${tpl.category} ${tpl.description} ${tagText} ${tpl.width}x${tpl.height} ${tpl.width}×${tpl.height}`.toLowerCase();
  if (haystack.includes(q)) return true;
  const tokens = q.split(/\s+/).filter(Boolean);
  return tokens.every((tok) => {
    if (haystack.includes(tok)) return true;
    // Handle common plurals like "ids", "cards", "booklets", "banners", "brochures", "flyers"
    const stem = tok.length > 2 && tok.endsWith('s') ? tok.slice(0, -1) : tok;
    return stem.length >= 2 && haystack.includes(stem);
  });
}

export const PresetTemplateModal: React.FC<PresetTemplateModalProps> = ({
  isOpen,
  initialTab = 'documents',
  onClose,
  onCreateDocument,
  onUseTemplateForFill,
  onApplyPalette,
}) => {
  const mapInitialCategory = (t: 'templates' | 'documents' | 'projects'): StudioCategory => {
    if (t === 'templates') return 'Templates';
    if (t === 'projects') return 'Saved';
    return 'Print';
  };

  const [category, setCategory] = useState<StudioCategory>(() => mapInitialCategory(initialTab));
  const [presetSearch, setPresetSearch] = useState('');
  const [templateCat, setTemplateCat] = useState('All');
  const [templateSubCat, setTemplateSubCat] = useState('All');
  const [templateTag, setTemplateTag] = useState('All');
  const [templateSearch, setTemplateSearch] = useState('');
  const [templateLimit, setTemplateLimit] = useState(24);
  const [favoriteIds, setFavoriteIds] = useState<string[]>(() => loadFavoriteTemplateIds());
  const [recentIds, setRecentIds] = useState<string[]>(() => loadRecentTemplateIds());
  const [customTagsMap, setCustomTagsMap] = useState<Record<string, string[]>>(() => loadAllCustomTags());
  const [userTemplates, setUserTemplates] = useState<SavedUserTemplate[]>(() => listUserTemplates());
  const [newTagInput, setNewTagInput] = useState('');
  const [previewTemplateId, setPreviewTemplateId] = useState<string | null>(null);
  const [previewArtboardIndex, setPreviewArtboardIndex] = useState(0);
  const [previewZoom, setPreviewZoom] = useState<PreviewZoom>('fit');
  const dialogRef = useRef<HTMLDivElement>(null);
  useFocusTrap(dialogRef, isOpen, onClose);
  const [cardPages, setCardPages] = useState<Record<string, number>>({});
  const [brokenThumbIds, setBrokenThumbIds] = useState<Record<string, boolean>>({});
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
    if (isOpen) {
      setCategory(mapInitialCategory(initialTab));
    }
  }, [isOpen, initialTab]);

  useEffect(() => {
    if (!isOpen) {
      setPreviewTemplateId(null);
      setPreviewArtboardIndex(0);
      setPreviewZoom('fit');
    }
  }, [isOpen]);

  const refreshProjects = useCallback(async () => {
    try {
      setProjectError(null);
      const list = await listProjectsFromStore();
      setProjects(list);
    } catch (err) {
      setProjectError(err instanceof Error ? err.message : 'Unable to load saved projects.');
    }
  }, []);

  useEffect(() => {
    if (isOpen) {
      refreshProjects();
      setFavoriteIds(loadFavoriteTemplateIds());
      setRecentIds(loadRecentTemplateIds());
      setCustomTagsMap(loadAllCustomTags());
      setUserTemplates(listUserTemplates());
    }
  }, [isOpen, refreshProjects]);

  const templateSubCategoriesMap = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const t of DESIGN_TEMPLATES) {
      map.set(t.id, deriveTemplateSubCategories(t));
    }
    return map;
  }, []);

  const templateCategoryCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const t of DESIGN_TEMPLATES) {
      map.set(t.category, (map.get(t.category) ?? 0) + 1);
    }
    return map;
  }, []);

  const templateCategories = useMemo(() => {
    const existing = Array.from(templateCategoryCounts.keys());
    const ordered = PRIORITY_TEMPLATE_ORDER.filter((c) => existing.includes(c));
    const extras = existing.filter((c) => !PRIORITY_TEMPLATE_ORDER.includes(c));
    return ['All', ...SPECIAL_TEMPLATE_TABS, ...ordered, ...extras];
  }, [templateCategoryCounts]);

  const availableSubCategories = useMemo(() => {
    const counts = new Map<string, number>();
    for (const t of DESIGN_TEMPLATES) {
      if (
        templateCat !== 'All' &&
        templateCat !== 'Favorites' &&
        templateCat !== 'Recent' &&
        templateCat !== 'My Templates' &&
        t.category !== templateCat
      ) {
        continue;
      }
      if (templateCat === 'Favorites' && !favoriteIds.includes(t.id)) continue;
      if (templateCat === 'Recent' && !recentIds.includes(t.id)) continue;
      const subs = templateSubCategoriesMap.get(t.id) ?? [];
      for (const s of subs) counts.set(s, (counts.get(s) ?? 0) + 1);
    }
    return SUB_CATEGORY_ORDER.filter((s) => (counts.get(s) ?? 0) > 0).map((name) => ({
      name,
      count: counts.get(name) ?? 0,
    }));
  }, [templateCat, favoriteIds, recentIds, templateSubCategoriesMap]);

  const availableTags = useMemo(() => {
    const tagSet = new Set<string>(getAllUniqueCustomTags(customTagsMap));
    for (const t of DESIGN_TEMPLATES) {
      for (const tag of t.tags ?? []) {
        if (tag.trim()) tagSet.add(tag.trim());
      }
    }
    return Array.from(tagSet).sort((a, b) => a.localeCompare(b));
  }, [customTagsMap]);

  const filteredDesignTemplates = useMemo(() => {
    if (templateCat === 'My Templates') return [];
    const base = DESIGN_TEMPLATES.filter((t) => {
      if (templateCat === 'Favorites' && !favoriteIds.includes(t.id)) return false;
      if (templateCat === 'Recent' && !recentIds.includes(t.id)) return false;
      if (
        templateCat !== 'All' &&
        templateCat !== 'Favorites' &&
        templateCat !== 'Recent' &&
        t.category !== templateCat
      ) {
        return false;
      }
      if (templateSubCat !== 'All') {
        const subs = templateSubCategoriesMap.get(t.id) ?? [];
        if (!subs.includes(templateSubCat)) return false;
      }
      const userTags = customTagsMap[t.id] ?? [];
      if (templateTag !== 'All') {
        const combined = [...(t.tags ?? []), ...userTags].map((x) => x.toLowerCase());
        if (!combined.includes(templateTag.toLowerCase())) return false;
      }
      return matchesTemplateQuery(t, templateSearch, userTags);
    });
    if (templateCat === 'Recent') {
      const order = new Map(recentIds.map((id, idx) => [id, idx]));
      return [...base].sort((a, b) => (order.get(a.id) ?? 999) - (order.get(b.id) ?? 999));
    }
    return base;
  }, [templateCat, templateSubCat, templateTag, templateSearch, favoriteIds, recentIds, customTagsMap, templateSubCategoriesMap]);

  const filteredUserTemplates = useMemo(() => {
    const q = templateSearch.trim().toLowerCase();
    return userTemplates.filter((ut) => {
      if (templateTag !== 'All') {
        const tags = [...ut.tags, ...(customTagsMap[ut.id] ?? [])].map((x) => x.toLowerCase());
        if (!tags.includes(templateTag.toLowerCase())) return false;
      }
      if (!q) return true;
      const hay = `${ut.name} ${ut.description} ${ut.tags.join(' ')} ${ut.width}x${ut.height}`.toLowerCase();
      return hay.includes(q);
    });
  }, [userTemplates, templateSearch, templateTag, customTagsMap]);

  const visibleTemplates = useMemo(
    () => filteredDesignTemplates.slice(0, templateLimit),
    [filteredDesignTemplates, templateLimit]
  );

  const visiblePresets = useMemo(() => {
    const q = presetSearch.trim().toLowerCase();
    if (q) {
      return DOCUMENT_PRESETS.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q) ||
          p.units.toLowerCase().includes(q) ||
          `${p.width}x${p.height}`.includes(q)
      );
    }
    return category === 'Recent'
      ? DOCUMENT_PRESETS.slice(0, 8)
      : DOCUMENT_PRESETS.filter((p) => p.category === category);
  }, [category, presetSearch]);

  const matchingTemplatesForPresetQuery = useMemo(() => {
    if (!presetSearch.trim()) return 0;
    return DESIGN_TEMPLATES.filter((t) => matchesTemplateQuery(t, presetSearch)).length;
  }, [presetSearch]);

  const previewIndex = useMemo(
    () => (previewTemplateId ? filteredDesignTemplates.findIndex((t) => t.id === previewTemplateId) : -1),
    [filteredDesignTemplates, previewTemplateId]
  );

  const previewTemplate: DesignTemplate | null = useMemo(() => {
    if (!previewTemplateId) return null;
    return (
      filteredDesignTemplates.find((t) => t.id === previewTemplateId) ??
      DESIGN_TEMPLATES.find((t) => t.id === previewTemplateId) ??
      null
    );
  }, [filteredDesignTemplates, previewTemplateId]);

  const previewDoc: VectorDocument | null = useMemo(() => {
    if (!previewTemplate) return null;
    return previewTemplate.build();
  }, [previewTemplate]);

  const previewStats = useMemo(() => {
    if (!previewDoc) return { layerObjects: 0, textFields: 0 };
    const objs = Object.values(previewDoc.objects);
    return {
      layerObjects: objs.length,
      textFields: objs.filter((o) => o.type === 'text' && (o.text ?? '').trim().length > 0).length,
    };
  }, [previewDoc]);

  const activePreviewArtboard = useMemo(() => {
    if (!previewDoc || previewDoc.artboards.length === 0) return null;
    return previewDoc.artboards[Math.min(previewArtboardIndex, previewDoc.artboards.length - 1)];
  }, [previewDoc, previewArtboardIndex]);

  const previewArtboardUrl = useMemo(() => {
    if (!previewDoc || !activePreviewArtboard || !previewTemplate) return '';
    return renderScopedArtboardSvgUrl(previewDoc, activePreviewArtboard, `${previewTemplate.id}_${previewArtboardIndex}`);
  }, [previewDoc, activePreviewArtboard, previewTemplate, previewArtboardIndex]);

  const openTemplatePreview = useCallback((tplId: string) => {
    setPreviewTemplateId(tplId);
    setPreviewArtboardIndex(0);
    setPreviewZoom('fit');
    setNewTagInput('');
    setRecentIds(recordRecentTemplate(tplId));
  }, []);

  const stepPreview = useCallback(
    (delta: number) => {
      if (filteredDesignTemplates.length === 0 || previewIndex < 0) return;
      const nextIdx = (previewIndex + delta + filteredDesignTemplates.length) % filteredDesignTemplates.length;
      setPreviewTemplateId(filteredDesignTemplates[nextIdx].id);
      setPreviewArtboardIndex(0);
      setPreviewZoom('fit');
    },
    [filteredDesignTemplates, previewIndex]
  );

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (previewTemplateId) {
          e.stopPropagation();
          setPreviewTemplateId(null);
        } else {
          onClose();
        }
      } else if (previewTemplateId && e.key === 'ArrowRight') {
        e.preventDefault();
        stepPreview(1);
      } else if (previewTemplateId && e.key === 'ArrowLeft') {
        e.preventDefault();
        stepPreview(-1);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, previewTemplateId, stepPreview, onClose]);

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

  const launchBlankPreset = (dp: DocumentPreset) => {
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
  };

  const launchTemplate = (tpl: DesignTemplate, prebuiltDoc?: VectorDocument | null, openFill = false) => {
    const doc = prebuiltDoc ?? tpl.build();
    setRecentIds(recordRecentTemplate(tpl.id));
    if (openFill && onUseTemplateForFill) {
      onUseTemplateForFill(doc, `Template: ${tpl.name}`);
    } else {
      onCreateDocument(doc, `Template: ${tpl.name}`);
    }
    setPreviewTemplateId(null);
    onClose();
  };

  const handleToggleFavorite = (tplId: string) => {
    setFavoriteIds(toggleFavoriteTemplate(tplId));
  };

  const handleAddTag = (tplId: string) => {
    const trimmed = newTagInput.trim();
    if (!trimmed) return;
    setCustomTagsMap(addCustomTagToTemplate(tplId, trimmed));
    setNewTagInput('');
  };

  const handleRemoveTag = (tplId: string, tag: string) => {
    setCustomTagsMap(removeCustomTagFromTemplate(tplId, tag));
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

  const isPresetMode = category !== 'Saved' && category !== 'Templates';

  const zoomScaleWidth =
    activePreviewArtboard && previewZoom === '100'
      ? activePreviewArtboard.width
      : activePreviewArtboard && previewZoom === '150'
        ? Math.round(activePreviewArtboard.width * 1.5)
        : undefined;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="New Document and Template Library"
    >
      <div
        ref={dialogRef}
        className="relative w-full max-w-6xl max-h-[90vh] rounded-xl bg-[var(--vm-bg-panel)] border border-[var(--vm-border)] shadow-2xl flex flex-col overflow-hidden text-[var(--vm-text-primary)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Title Bar */}
        <div className="px-5 py-3 border-b border-[var(--vm-border)] bg-[var(--vm-bg-app)] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-baseline gap-2 min-w-0">
            <span className="font-display text-sm font-bold whitespace-nowrap">New Document</span>
            <span className="text-[11px] text-[var(--vm-text-muted)] truncate">
              · {DOCUMENT_PRESETS.length} Blank Sizes · {DESIGN_TEMPLATES.length} Editable Templates
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-md hover:bg-[var(--vm-bg-elevated)] text-[var(--vm-text-secondary)] hover:text-[var(--vm-text-primary)] transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Top Category Strip */}
        <div className="px-4 border-b border-[var(--vm-border)] bg-[var(--vm-bg-panel)] flex items-center gap-1 overflow-x-auto shrink-0">
          {topCategories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`px-3 py-2.5 text-xs font-medium whitespace-nowrap shrink-0 border-b-2 transition-colors ${
                category === cat
                  ? 'border-sky-400 text-[var(--vm-text-primary)]'
                  : 'border-transparent text-[var(--vm-text-muted)] hover:text-[var(--vm-text-primary)]'
              }`}
            >
              {cat === 'Templates' ? `Templates (${DESIGN_TEMPLATES.length})` : cat}
            </button>
          ))}
        </div>

        {/* Blank Document Presets View */}
        {isPresetMode && (
          <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
            {/* Left/Center Preset Card Grid */}
            <div className="flex-1 min-w-0 overflow-y-auto p-5 bg-[var(--vm-bg-app)]/60 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--vm-text-muted)]">
                  {presetSearch.trim()
                    ? `Search Results (${visiblePresets.length})`
                    : category === 'Recent'
                      ? `Recent Presets (${visiblePresets.length})`
                      : `${category} Presets (${visiblePresets.length})`}
                </div>
                <div className="relative w-full sm:w-64">
                  <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--vm-text-muted)] pointer-events-none" />
                  <input
                    type="text"
                    value={presetSearch}
                    onChange={(e) => setPresetSearch(e.target.value)}
                    placeholder="Search A4, card, banner, 4K..."
                    aria-label="Search blank document presets"
                    className="w-full pl-8 pr-7 py-1.5 rounded-md bg-[var(--vm-bg-panel)] border border-[var(--vm-border)] text-xs focus:outline-none focus:border-sky-500 transition-colors"
                  />
                  {presetSearch && (
                    <button
                      type="button"
                      onClick={() => setPresetSearch('')}
                      aria-label="Clear preset search"
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--vm-text-muted)] hover:text-[var(--vm-text-primary)]"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {!presetSearch.trim() && (
                <div className="flex items-center gap-2 overflow-x-auto pb-0.5 text-[11px]">
                  <span className="text-[var(--vm-text-muted)] whitespace-nowrap shrink-0">Browse templates:</span>
                  {QUICK_TEMPLATE_LINKS.map((item) => (
                    <button
                      key={item.category}
                      type="button"
                      onClick={() => {
                        setTemplateCat(item.category);
                        setTemplateSearch('');
                        setTemplateLimit(48);
                        setCategory('Templates');
                      }}
                      className="text-sky-400 hover:text-sky-300 font-medium whitespace-nowrap shrink-0 transition-colors"
                    >
                      {item.label} ({templateCategoryCounts.get(item.category) ?? 0})
                    </button>
                  ))}
                </div>
              )}

              {presetSearch.trim() && matchingTemplatesForPresetQuery > 0 && (
                <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-md border border-[var(--vm-border)] bg-[var(--vm-bg-panel)] text-xs">
                  <span className="text-[var(--vm-text-secondary)]">
                    Found <span className="font-mono-tabular font-semibold text-[var(--vm-text-primary)]">{matchingTemplatesForPresetQuery}</span> editable templates matching &ldquo;{presetSearch.trim()}&rdquo;
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setTemplateSearch(presetSearch.trim());
                      setTemplateCat('All');
                      setTemplateLimit(48);
                      setCategory('Templates');
                    }}
                    className="inline-flex items-center gap-1 text-sky-400 hover:text-sky-300 font-medium whitespace-nowrap shrink-0"
                  >
                    <span>Browse Templates</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {visiblePresets.length === 0 ? (
                <div className="py-12 text-center space-y-2">
                  <div className="text-xs text-[var(--vm-text-muted)]">
                    No blank presets match &ldquo;{presetSearch}&rdquo;.
                  </div>
                  <button
                    type="button"
                    onClick={() => setPresetSearch('')}
                    className="text-xs text-sky-400 hover:text-sky-300 font-medium"
                  >
                    Clear search
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3.5">
                  {visiblePresets.map((dp) => {
                    const isSel = selectedPresetId === dp.id;
                    const unitW = pxToUnit(dp.width, dp.units);
                    const unitH = pxToUnit(dp.height, dp.units);
                    const box = getScaledBoxSize(dp.width, dp.height, 64, 46);
                    return (
                      <div
                        key={dp.id}
                        role="button"
                        tabIndex={0}
                        onClick={() => applyPresetToInspector(dp)}
                        onDoubleClick={() => launchBlankPreset(dp)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            applyPresetToInspector(dp);
                          }
                        }}
                        className={`group relative p-3 rounded-lg border text-left transition-[transform,box-shadow,border-color] duration-200 ease-out hover:-translate-y-1 hover:shadow-lg hover:shadow-sky-950/20 motion-reduce:hover:translate-y-0 cursor-pointer flex flex-col items-center justify-between gap-2.5 min-h-[140px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
                          isSel
                            ? 'border-sky-500 bg-sky-500/10'
                            : 'border-[var(--vm-border)] bg-[var(--vm-bg-elevated)] hover:border-sky-500/60'
                        }`}
                      >
                        {/* Proportional aspect-ratio page preview */}
                        <div className="relative flex-1 flex items-center justify-center w-full pt-1">
                          <div
                            className={`border rounded-[2px] flex flex-col items-center justify-center transition-transform duration-200 group-hover:scale-105 ${
                              isSel
                                ? 'border-sky-400 bg-white text-slate-700'
                                : 'border-[var(--vm-border)] bg-white/95 text-slate-600'
                            }`}
                            style={{ width: box.w, height: box.h }}
                          >
                            <div className="w-[62%] h-[2px] bg-slate-300 rounded-full mb-1" />
                            <div className="w-[46%] h-[2px] bg-slate-200 rounded-full" />
                          </div>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              launchBlankPreset(dp);
                            }}
                            className="absolute bottom-0 right-0 px-2 py-0.5 rounded bg-sky-600 hover:bg-sky-500 text-white text-[10px] font-medium opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition-opacity whitespace-nowrap shrink-0"
                          >
                            Use
                          </button>
                        </div>
                        <div className="w-full text-center space-y-0.5">
                          <div className="text-xs font-semibold truncate">{dp.name}</div>
                          <div className="text-[10px] font-mono-tabular text-[var(--vm-text-muted)]">
                            {unitW} × {unitH} {dp.units} · {dp.colorMode}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Right-Hand Preset Details Sidebar */}
            <aside className="w-full lg:w-80 shrink-0 border-t lg:border-t-0 lg:border-l border-[var(--vm-border)] bg-[var(--vm-bg-panel)] p-4 flex flex-col justify-between gap-4 overflow-y-auto">
              <div className="space-y-3.5 text-xs">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--vm-text-muted)]">
                  Preset Details
                </div>

                <input
                  type="text"
                  value={docName}
                  onChange={(e) => setDocName(e.target.value)}
                  aria-label="Document name"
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
                  className="px-4 py-1.5 rounded-md border border-[var(--vm-border)] hover:bg-[var(--vm-bg-elevated)] text-xs font-medium whitespace-nowrap shrink-0"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={handleCreateFromInspector}
                  className="px-5 py-1.5 rounded-md bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold flex items-center gap-1 whitespace-nowrap shrink-0"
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
          <div className="flex-1 min-h-0 flex flex-col overflow-hidden bg-[var(--vm-bg-app)]/50">
            {/* Sticky Search + Filter Tabs Header */}
            <div className="px-5 pt-4 pb-3 border-b border-[var(--vm-border)] bg-[var(--vm-bg-panel)]/90 space-y-3 shrink-0">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-[var(--vm-text-primary)]">
                    Editable Templates
                    <span className="ml-2 font-mono-tabular font-normal text-[var(--vm-text-muted)]">
                      {filteredDesignTemplates.length} of {DESIGN_TEMPLATES.length}
                    </span>
                  </div>
                  <div className="text-[11px] text-[var(--vm-text-muted)]">
                    Click any thumbnail to preview pages &amp; zoom, or launch straight into the editor.
                  </div>
                </div>
                <div className="relative w-full sm:w-72 shrink-0">
                  <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--vm-text-muted)] pointer-events-none" />
                  <input
                    type="text"
                    value={templateSearch}
                    onChange={(e) => {
                      setTemplateSearch(e.target.value);
                      setTemplateLimit(24);
                    }}
                    placeholder="Search visiting cards, IDs, booklets, banners..."
                    aria-label="Search templates"
                    className="w-full pl-8 pr-8 py-1.5 rounded-md bg-[var(--vm-bg-app)] border border-[var(--vm-border)] text-xs focus:outline-none focus:border-sky-500 transition-colors"
                  />
                  {templateSearch && (
                    <button
                      type="button"
                      onClick={() => {
                        setTemplateSearch('');
                        setTemplateLimit(24);
                      }}
                      aria-label="Clear template search"
                      className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 rounded text-[var(--vm-text-muted)] hover:text-[var(--vm-text-primary)]"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {/* Single-line horizontally scrollable filter tabs */}
              <div
                className="flex items-center gap-1.5 overflow-x-auto pb-1 -mx-1 px-1"
                role="tablist"
                aria-label="Filter templates by category"
              >
                {templateCategories.map((cat) => {
                  const count =
                    cat === 'All'
                      ? DESIGN_TEMPLATES.length
                      : cat === 'Favorites'
                        ? favoriteIds.length
                        : cat === 'Recent'
                          ? recentIds.length
                          : cat === 'My Templates'
                            ? userTemplates.length
                            : templateCategoryCounts.get(cat) ?? 0;
                  const active = templateCat === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => {
                        setTemplateCat(cat);
                        setTemplateSubCat('All');
                        setTemplateLimit(cat === 'All' ? 24 : 48);
                      }}
                      className={`px-2.5 py-1.5 rounded-md text-xs font-medium border whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
                        active
                          ? 'bg-sky-600 text-white border-sky-500'
                          : 'bg-[var(--vm-bg-elevated)] text-[var(--vm-text-secondary)] border-[var(--vm-border)] hover:border-sky-500/60 hover:text-[var(--vm-text-primary)]'
                      }`}
                    >
                      {cat} <span className="font-mono-tabular opacity-75 ml-0.5">{count}</span>
                    </button>
                  );
                })}
              </div>

              {/* Sub-categories & Custom Tags filter row */}
              {templateCat !== 'My Templates' && (availableSubCategories.length > 0 || availableTags.length > 0) && (
                <div className="space-y-1.5 pt-0.5">
                  {availableSubCategories.length > 0 && (
                    <div className="flex items-center gap-1 overflow-x-auto pb-0.5" aria-label="Filter by sub-category">
                      <span className="text-[11px] text-[var(--vm-text-muted)] mr-1 whitespace-nowrap shrink-0">
                        Sub-category:
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setTemplateSubCat('All');
                          setTemplateLimit(24);
                        }}
                        className={`px-2 py-1 rounded text-[11px] whitespace-nowrap shrink-0 transition-colors ${
                          templateSubCat === 'All'
                            ? 'bg-sky-500/20 text-sky-300 font-medium'
                            : 'text-[var(--vm-text-muted)] hover:text-[var(--vm-text-primary)] hover:bg-[var(--vm-bg-elevated)]'
                        }`}
                      >
                        All
                      </button>
                      {availableSubCategories.map((sub) => (
                        <button
                          key={sub.name}
                          type="button"
                          onClick={() => {
                            setTemplateSubCat(templateSubCat === sub.name ? 'All' : sub.name);
                            setTemplateLimit(48);
                          }}
                          className={`px-2 py-1 rounded text-[11px] whitespace-nowrap shrink-0 transition-colors ${
                            templateSubCat === sub.name
                              ? 'bg-sky-500/20 text-sky-300 font-medium'
                              : 'text-[var(--vm-text-muted)] hover:text-[var(--vm-text-primary)] hover:bg-[var(--vm-bg-elevated)]'
                          }`}
                        >
                          {sub.name} <span className="font-mono-tabular opacity-65">{sub.count}</span>
                        </button>
                      ))}
                    </div>
                  )}

                  {availableTags.length > 0 && (
                    <div className="flex items-center gap-1 overflow-x-auto pb-0.5" aria-label="Filter by tag">
                      <span className="inline-flex items-center gap-1 text-[11px] text-[var(--vm-text-muted)] mr-1 whitespace-nowrap shrink-0">
                        <Tag className="w-3 h-3" />
                        <span>Tags:</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => setTemplateTag('All')}
                        className={`px-2 py-1 rounded text-[11px] whitespace-nowrap shrink-0 transition-colors ${
                          templateTag === 'All'
                            ? 'bg-amber-500/20 text-amber-300 font-medium'
                            : 'text-[var(--vm-text-muted)] hover:text-[var(--vm-text-primary)] hover:bg-[var(--vm-bg-elevated)]'
                        }`}
                      >
                        All
                      </button>
                      {availableTags.map((tag) => (
                        <button
                          key={tag}
                          type="button"
                          onClick={() => setTemplateTag(templateTag === tag ? 'All' : tag)}
                          className={`px-2 py-1 rounded text-[11px] whitespace-nowrap shrink-0 transition-colors ${
                            templateTag === tag
                              ? 'bg-amber-500/20 text-amber-300 font-medium'
                              : 'text-[var(--vm-text-muted)] hover:text-[var(--vm-text-primary)] hover:bg-[var(--vm-bg-elevated)]'
                          }`}
                        >
                          {tag}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Scrollable Grid */}
            <div className="flex-1 overflow-y-auto p-5 space-y-6">
              {templateCat === 'My Templates' ? (
                filteredUserTemplates.length === 0 ? (
                  <div className="py-16 text-center space-y-2">
                    <div className="text-sm font-medium text-[var(--vm-text-secondary)]">
                      No custom templates saved yet.
                    </div>
                    <div className="text-xs text-[var(--vm-text-muted)]">
                      Open any document in Fill &amp; Merge and click &ldquo;Save as My Template&rdquo; to reuse it here.
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {filteredUserTemplates.map((ut) => (
                      <article
                        key={ut.id}
                        className="group rounded-lg bg-[var(--vm-bg-panel)] border border-[var(--vm-border)] hover:border-sky-500/80 transition-[transform,box-shadow,border-color] duration-200 ease-out hover:-translate-y-1 hover:shadow-lg hover:shadow-sky-950/20 motion-reduce:hover:translate-y-0 overflow-hidden flex flex-col justify-between"
                      >
                        <div className="relative aspect-[16/10] bg-slate-100 border-b border-[var(--vm-border-subtle)] overflow-hidden p-3 flex items-center justify-center">
                          {ut.previewSvg ? (
                            <img
                              src={svgToDataUrl(ut.previewSvg)}
                              alt={ut.name}
                              referrerPolicy="no-referrer"
                              className="max-w-full max-h-full object-contain transition-transform duration-200 group-hover:scale-[1.03]"
                            />
                          ) : (
                            <span className="text-xs text-slate-500 font-mono-tabular">
                              {ut.width} × {ut.height} px
                            </span>
                          )}
                        </div>
                        <div className="p-3.5 flex-1 flex flex-col justify-between gap-3">
                          <div className="space-y-1">
                            <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--vm-text-muted)]">
                              <span>My Template</span>
                              <span className="font-mono-tabular">
                                {ut.width}×{ut.height} px{ut.artboards > 1 ? ` · ${ut.artboards} pages` : ''}
                              </span>
                            </div>
                            <div className="font-display font-bold text-sm truncate">{ut.name}</div>
                            <p className="text-xs text-[var(--vm-text-secondary)] line-clamp-2">{ut.description}</p>
                          </div>
                          <div className="flex items-center gap-2 pt-1">
                            <button
                              type="button"
                              onClick={() => {
                                onCreateDocument(structuredClone(ut.doc), `Template: ${ut.name}`);
                                onClose();
                              }}
                              className="flex-1 py-2 px-3 rounded-md bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold whitespace-nowrap shrink-0 transition-colors"
                            >
                              Use Template
                            </button>
                            {onUseTemplateForFill && (
                              <button
                                type="button"
                                onClick={() => {
                                  onUseTemplateForFill(structuredClone(ut.doc), `Template: ${ut.name}`);
                                  onClose();
                                }}
                                title="Quick Fill & Replace"
                                className="py-2 px-2.5 rounded-md bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] hover:border-sky-500/60 text-xs inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors"
                              >
                                <Wand2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                            <button
                              type="button"
                              title={`Delete ${ut.name}`}
                              aria-label={`Delete ${ut.name}`}
                              onClick={() => setUserTemplates(deleteUserTemplate(ut.id))}
                              className="py-2 px-2.5 rounded-md bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] text-rose-400 hover:bg-rose-500/20 transition-colors shrink-0"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </article>
                    ))}
                  </div>
                )
              ) : filteredDesignTemplates.length === 0 ? (
                <div className="py-16 text-center space-y-3">
                  <div className="text-sm font-medium text-[var(--vm-text-secondary)]">
                    No templates match {templateSearch ? `\u201c${templateSearch}\u201d` : 'the active filters'}
                    {templateCat !== 'All' ? ` in ${templateCat}` : ''}.
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setTemplateSearch('');
                      setTemplateCat('All');
                      setTemplateSubCat('All');
                      setTemplateTag('All');
                      setTemplateLimit(24);
                    }}
                    className="px-3.5 py-1.5 rounded-md border border-[var(--vm-border)] bg-[var(--vm-bg-elevated)] hover:border-sky-500 text-xs font-medium"
                  >
                    Reset Filters
                  </button>
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {visibleTemplates.map((tpl) => {
                      const hasFailed = Boolean(brokenThumbIds[tpl.id]);
                      const pageCount = tpl.artboards && tpl.artboards > 1 ? tpl.artboards : 1;
                      const activeCardPage = Math.min(cardPages[tpl.id] ?? 0, pageCount - 1);
                      const multiPageLabel = pageCount > 1 ? ` · ${pageCount} pages` : '';
                      const isFav = favoriteIds.includes(tpl.id);
                      const userTags = customTagsMap[tpl.id] ?? [];
                      const allTags = [...(tpl.tags ?? []), ...userTags];
                      return (
                        <article
                          key={tpl.id}
                          className="group rounded-lg bg-[var(--vm-bg-panel)] border border-[var(--vm-border)] hover:border-sky-500/80 transition-[transform,box-shadow,border-color] duration-200 ease-out hover:-translate-y-1 hover:shadow-lg hover:shadow-sky-950/20 motion-reduce:hover:translate-y-0 overflow-hidden flex flex-col justify-between"
                        >
                          {/* Interactive Thumbnail Preview Area */}
                          <div className="relative aspect-[16/10] bg-slate-100 border-b border-[var(--vm-border-subtle)] overflow-hidden">
                            <button
                              type="button"
                              onClick={() => openTemplatePreview(tpl.id)}
                              aria-label={`Preview ${tpl.name}`}
                              className="w-full h-full p-3 flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-sky-400 cursor-zoom-in"
                            >
                              {hasFailed ? (
                                <div className="text-center text-slate-500 space-y-1">
                                  <div className="text-xs font-semibold">{tpl.name}</div>
                                  <div className="text-[11px] font-mono-tabular">
                                    {tpl.width} × {tpl.height} px
                                  </div>
                                </div>
                              ) : (
                                <img
                                  src={getCardArtboardThumbUrl(tpl, activeCardPage)}
                                  alt={`${tpl.name}${pageCount > 1 ? ` — Page ${activeCardPage + 1}` : ''}`}
                                  loading="lazy"
                                  referrerPolicy="no-referrer"
                                  onError={() =>
                                    setBrokenThumbIds((prev) => (prev[tpl.id] ? prev : { ...prev, [tpl.id]: true }))
                                  }
                                  className="max-w-full max-h-full object-contain transition-transform duration-200 group-hover:scale-[1.04]"
                                />
                              )}
                            </button>

                            {/* Favorite Toggle */}
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleToggleFavorite(tpl.id);
                              }}
                              aria-label={isFav ? `Remove ${tpl.name} from favorites` : `Save ${tpl.name} to favorites`}
                              title={isFav ? 'Remove from favorites' : 'Save to favorites'}
                              className={`absolute top-2 right-2 z-10 p-1.5 rounded-md transition-colors ${
                                isFav
                                  ? 'bg-amber-500 text-slate-950'
                                  : 'bg-slate-900/65 text-white/85 hover:bg-slate-900/90 hover:text-amber-300 opacity-0 group-hover:opacity-100 focus-visible:opacity-100'
                              }`}
                            >
                              <Star className={`w-3.5 h-3.5 ${isFav ? 'fill-current' : ''}`} />
                            </button>

                            {/* Hover / focus-within quick action scrim */}
                            <div className="pointer-events-none absolute inset-0 bg-slate-950/55 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity duration-200 flex items-center justify-center gap-2 p-3">
                              <button
                                type="button"
                                onClick={() => openTemplatePreview(tpl.id)}
                                className="pointer-events-auto px-3 py-1.5 rounded-md bg-white/95 hover:bg-white text-slate-900 text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
                              >
                                <Eye className="w-3.5 h-3.5" />
                                <span>Preview</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => launchTemplate(tpl)}
                                className="pointer-events-auto px-3 py-1.5 rounded-md bg-sky-600 hover:bg-sky-500 text-white text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
                              >
                                <span>Use Template</span>
                              </button>
                            </div>

                            {pageCount > 1 && (
                              <div className="absolute bottom-2 right-2 z-10 flex items-center gap-1 rounded bg-slate-900/80 p-0.5 backdrop-blur-xs">
                                {Array.from({ length: pageCount }).map((_, idx) => (
                                  <button
                                    key={idx}
                                    type="button"
                                    aria-label={`Show page ${idx + 1} preview for ${tpl.name}`}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setCardPages((prev) => ({ ...prev, [tpl.id]: idx }));
                                    }}
                                    className={`px-1.5 py-0.5 rounded-[3px] text-[10px] font-mono-tabular leading-none transition-colors ${
                                      activeCardPage === idx
                                        ? 'bg-sky-500 text-white font-semibold'
                                        : 'text-slate-200 hover:text-white'
                                    }`}
                                  >
                                    P{idx + 1}
                                  </button>
                                ))}
                              </div>
                            )}
                          </div>

                          {/* Card Body & Quick Action */}
                          <div className="p-3.5 flex-1 flex flex-col justify-between gap-3">
                            <div className="space-y-1.5">
                              <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--vm-text-muted)]">
                                <span className="truncate">{tpl.category}</span>
                                <span className="font-mono-tabular shrink-0">
                                  {tpl.width}×{tpl.height} px{multiPageLabel}
                                </span>
                              </div>
                              <div className="font-display font-bold text-sm truncate text-[var(--vm-text-primary)]">
                                {tpl.name}
                              </div>
                              <p className="text-xs text-[var(--vm-text-secondary)] leading-relaxed line-clamp-2">
                                {tpl.description}
                              </p>
                              {allTags.length > 0 && (
                                <div className="text-[11px] text-[var(--vm-text-muted)] truncate">
                                  {allTags.join(' · ')}
                                </div>
                              )}
                            </div>

                            <div className="flex items-center gap-2 pt-1">
                              <button
                                type="button"
                                onClick={() => launchTemplate(tpl)}
                                className="flex-1 py-2 px-3 rounded-md bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
                              >
                                Use Template
                              </button>
                              {onUseTemplateForFill && (
                                <button
                                  type="button"
                                  onClick={() => launchTemplate(tpl, null, true)}
                                  title={`Quick Fill ${tpl.name}`}
                                  aria-label={`Quick Fill ${tpl.name}`}
                                  className="py-2 px-2.5 rounded-md bg-[var(--vm-bg-elevated)] hover:bg-[var(--vm-bg-app)] border border-[var(--vm-border)] hover:border-sky-500/60 text-sky-400 text-xs inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors"
                                >
                                  <Wand2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => openTemplatePreview(tpl.id)}
                                title={`Interactive preview for ${tpl.name}`}
                                aria-label={`Open preview for ${tpl.name}`}
                                className="py-2 px-2.5 rounded-md bg-[var(--vm-bg-elevated)] hover:bg-[var(--vm-bg-app)] border border-[var(--vm-border)] hover:border-sky-500/60 text-[var(--vm-text-secondary)] hover:text-[var(--vm-text-primary)] text-xs inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors"
                              >
                                <Eye className="w-3.5 h-3.5" />
                                <span className="hidden sm:inline">Preview</span>
                              </button>
                            </div>
                          </div>
                        </article>
                      );
                    })}
                  </div>

                  {visibleTemplates.length < filteredDesignTemplates.length && (
                    <div className="flex justify-center pt-1">
                      <button
                        type="button"
                        onClick={() => setTemplateLimit((n) => n + 24)}
                        className="px-4 py-2 rounded-md bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] hover:border-sky-500 text-xs font-medium whitespace-nowrap shrink-0 transition-colors"
                      >
                        Show More ({filteredDesignTemplates.length - visibleTemplates.length} remaining)
                      </button>
                    </div>
                  )}
                </>
              )}

              {/* One-Click Color Palettes */}
              <div className="pt-5 border-t border-[var(--vm-border)]">
                <h3 className="text-xs font-semibold text-[var(--vm-text-secondary)] mb-2.5">
                  One-Click Color Palettes
                  <span className="ml-1.5 font-normal text-[var(--vm-text-muted)]">· Apply to current canvas</span>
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
                      className="p-2 rounded-md bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] hover:border-sky-500 text-left space-y-1.5 transition-colors"
                    >
                      <div className="text-[11px] font-medium truncate">{p.name}</div>
                      <div className="grid grid-cols-5 h-3 rounded-xs overflow-hidden">
                        {p.colors.map((c) => (
                          <div key={c} style={{ backgroundColor: c }} />
                        ))}
                      </div>
                    </button>
                  ))}
                </div>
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
                    className="rounded-lg bg-[var(--vm-bg-panel)] border border-[var(--vm-border)] overflow-hidden flex flex-col justify-between"
                  >
                    <div className="aspect-[4/3] bg-white p-2 flex items-center justify-center overflow-hidden border-b border-[var(--vm-border-subtle)]">
                      {p.previewSvg ? (
                        <img
                          src={svgToDataUrl(p.previewSvg)}
                          alt={p.name}
                          referrerPolicy="no-referrer"
                          className="max-w-full max-h-full object-contain"
                        />
                      ) : (
                        <span className="text-xs text-slate-400 font-mono-tabular">
                          {p.width}×{p.height}
                        </span>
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
                          className="flex-1 py-1.5 rounded-md bg-sky-600 hover:bg-sky-500 text-white text-xs flex items-center justify-center gap-1 whitespace-nowrap shrink-0"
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
                          className="p-1.5 rounded-md bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] hover:border-sky-500/60"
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
                          className="p-1.5 rounded-md bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] text-rose-400 hover:bg-rose-500/20"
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

        {/* Interactive Template Preview Lightbox */}
        {previewTemplate && previewDoc && activePreviewArtboard && (
          <div
            className="absolute inset-0 z-20 flex flex-col bg-[var(--vm-bg-app)]/98 backdrop-blur-sm"
            role="region"
            aria-label={`Interactive preview for ${previewTemplate.name}`}
          >
            {/* Preview Header */}
            <div className="px-5 py-3 border-b border-[var(--vm-border)] bg-[var(--vm-bg-panel)] flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  onClick={() => setPreviewTemplateId(null)}
                  className="px-2.5 py-1 rounded-md border border-[var(--vm-border)] hover:bg-[var(--vm-bg-elevated)] text-xs font-medium inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  <span>Back to Grid</span>
                </button>
                <div className="min-w-0">
                  <div className="font-display text-sm font-bold truncate">{previewTemplate.name}</div>
                  <div className="text-[11px] text-[var(--vm-text-muted)] truncate">
                    {previewTemplate.category} · {activePreviewArtboard.width}×{activePreviewArtboard.height} px
                    {previewDoc.artboards.length > 1 ? ` · ${previewDoc.artboards.length} pages` : ''}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <div className="hidden sm:flex items-center rounded-md border border-[var(--vm-border)] bg-[var(--vm-bg-app)] p-0.5">
                  {(['fit', '100', '150'] as PreviewZoom[]).map((z) => (
                    <button
                      key={z}
                      type="button"
                      onClick={() => setPreviewZoom(z)}
                      className={`px-2 py-1 rounded text-[11px] font-mono-tabular whitespace-nowrap shrink-0 transition-colors ${
                        previewZoom === z
                          ? 'bg-sky-600 text-white'
                          : 'text-[var(--vm-text-muted)] hover:text-[var(--vm-text-primary)]'
                      }`}
                    >
                      {z === 'fit' ? 'Fit' : `${z}%`}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => setPreviewTemplateId(null)}
                  aria-label="Close preview"
                  className="p-1.5 rounded-md hover:bg-[var(--vm-bg-elevated)] text-[var(--vm-text-secondary)] hover:text-[var(--vm-text-primary)]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Preview Body */}
            <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
              {/* Interactive Canvas Stage */}
              <div className="flex-1 min-w-0 flex flex-col overflow-hidden bg-slate-900/50">
                {previewDoc.artboards.length > 1 && (
                  <div className="px-4 py-2 border-b border-[var(--vm-border)] bg-[var(--vm-bg-panel)]/70 flex items-center gap-1.5 overflow-x-auto shrink-0">
                    {previewDoc.artboards.map((ab, idx) => (
                      <button
                        key={ab.id}
                        type="button"
                        onClick={() => setPreviewArtboardIndex(idx)}
                        className={`px-2.5 py-1 rounded-md text-xs font-medium border whitespace-nowrap shrink-0 transition-colors ${
                          idx === previewArtboardIndex
                            ? 'bg-sky-600 text-white border-sky-500'
                            : 'bg-[var(--vm-bg-elevated)] text-[var(--vm-text-secondary)] border-[var(--vm-border)] hover:border-sky-500/60'
                        }`}
                      >
                        Page {idx + 1} · {ab.name}
                      </button>
                    ))}
                  </div>
                )}

                <div className="flex-1 overflow-auto p-6 flex items-center justify-center">
                  <div
                    className={`bg-white shadow-xl border border-black/10 rounded-xs overflow-hidden transition-transform duration-200 ${
                      previewZoom === 'fit' ? 'max-w-full max-h-full flex items-center justify-center' : 'shrink-0'
                    }`}
                    style={zoomScaleWidth ? { width: zoomScaleWidth } : undefined}
                  >
                    <img
                      src={previewArtboardUrl}
                      alt={`${previewTemplate.name} — ${activePreviewArtboard.name}`}
                      referrerPolicy="no-referrer"
                      className={
                        previewZoom === 'fit'
                          ? 'max-w-full max-h-[60vh] w-auto h-auto object-contain block'
                          : 'w-full h-auto block'
                      }
                    />
                  </div>
                </div>
              </div>

              {/* Right Details Rail */}
              <aside className="w-full lg:w-72 shrink-0 border-t lg:border-t-0 lg:border-l border-[var(--vm-border)] bg-[var(--vm-bg-panel)] p-5 flex flex-col justify-between gap-5 overflow-y-auto">
                <div className="space-y-4">
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--vm-text-muted)]">
                      Template Details
                    </div>
                    <h3 className="font-display text-base font-bold leading-snug">{previewTemplate.name}</h3>
                    <p className="text-xs text-[var(--vm-text-secondary)] leading-relaxed">
                      {previewTemplate.description}
                    </p>
                  </div>

                  <dl className="divide-y divide-[var(--vm-border-subtle)] text-xs border-y border-[var(--vm-border-subtle)]">
                    <div className="py-2 flex items-center justify-between gap-2">
                      <dt className="text-[var(--vm-text-muted)]">Category</dt>
                      <dd className="font-medium text-right truncate">{previewTemplate.category}</dd>
                    </div>
                    <div className="py-2 flex items-center justify-between gap-2">
                      <dt className="text-[var(--vm-text-muted)]">Size</dt>
                      <dd className="font-mono-tabular">
                        {activePreviewArtboard.width} × {activePreviewArtboard.height} px
                      </dd>
                    </div>
                    <div className="py-2 flex items-center justify-between gap-2">
                      <dt className="text-[var(--vm-text-muted)]">Color Mode</dt>
                      <dd className="font-mono-tabular">{previewDoc.colorMode}</dd>
                    </div>
                    <div className="py-2 flex items-center justify-between gap-2">
                      <dt className="text-[var(--vm-text-muted)]">Bleed</dt>
                      <dd className="font-mono-tabular">{previewDoc.bleed ?? 0} px</dd>
                    </div>
                    <div className="py-2 flex items-center justify-between gap-2">
                      <dt className="text-[var(--vm-text-muted)]">Pages</dt>
                      <dd className="font-mono-tabular">{previewDoc.artboards.length}</dd>
                    </div>
                    <div className="py-2 flex items-center justify-between gap-2">
                      <dt className="text-[var(--vm-text-muted)]">Editable Layers</dt>
                      <dd className="font-mono-tabular">
                        {previewStats.layerObjects} ({previewStats.textFields} text)
                      </dd>
                    </div>
                  </dl>

                  {/* Custom Tags Editor */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--vm-text-muted)]">
                        Custom Tags
                      </span>
                      <button
                        type="button"
                        onClick={() => handleToggleFavorite(previewTemplate.id)}
                        className={`inline-flex items-center gap-1 text-[11px] font-medium transition-colors ${
                          favoriteIds.includes(previewTemplate.id)
                            ? 'text-amber-400'
                            : 'text-[var(--vm-text-muted)] hover:text-amber-300'
                        }`}
                      >
                        <Star
                          className={`w-3.5 h-3.5 ${favoriteIds.includes(previewTemplate.id) ? 'fill-current' : ''}`}
                        />
                        <span>{favoriteIds.includes(previewTemplate.id) ? 'Starred' : 'Favorite'}</span>
                      </button>
                    </div>
                    {(customTagsMap[previewTemplate.id] ?? []).length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {(customTagsMap[previewTemplate.id] ?? []).map((t) => (
                          <button
                            key={t}
                            type="button"
                            onClick={() => handleRemoveTag(previewTemplate.id, t)}
                            title={`Remove tag "${t}"`}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] hover:border-rose-500/60 text-[11px] transition-colors"
                          >
                            <span>{t}</span>
                            <X className="w-3 h-3 opacity-60" />
                          </button>
                        ))}
                      </div>
                    )}
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        value={newTagInput}
                        onChange={(e) => setNewTagInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleAddTag(previewTemplate.id);
                          }
                        }}
                        placeholder="Add custom tag..."
                        aria-label="Add custom tag"
                        className="flex-1 min-w-0 px-2.5 py-1 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] text-xs focus:outline-none focus:border-sky-500"
                      />
                      <button
                        type="button"
                        onClick={() => handleAddTag(previewTemplate.id)}
                        className="px-2.5 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] hover:border-sky-500 text-xs font-medium shrink-0"
                      >
                        Add
                      </button>
                    </div>
                  </div>
                </div>

                <div className="space-y-2.5">
                  <button
                    type="button"
                    onClick={() => launchTemplate(previewTemplate, previewDoc)}
                    className="w-full py-2.5 px-4 rounded-md bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
                  >
                    Use Template
                  </button>
                  {onUseTemplateForFill && (
                    <button
                      type="button"
                      onClick={() => launchTemplate(previewTemplate, previewDoc, true)}
                      className="w-full py-2 px-4 rounded-md border border-[var(--vm-border)] bg-[var(--vm-bg-elevated)] hover:border-sky-500/70 text-xs font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
                    >
                      <Wand2 className="w-3.5 h-3.5 text-sky-400" />
                      <span>Quick Fill &amp; Replace</span>
                    </button>
                  )}

                  {previewIndex >= 0 && filteredDesignTemplates.length > 1 && (
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => stepPreview(-1)}
                        className="flex-1 py-1.5 px-2.5 rounded-md border border-[var(--vm-border)] bg-[var(--vm-bg-elevated)] hover:border-sky-500/60 text-xs inline-flex items-center justify-center gap-1 whitespace-nowrap shrink-0"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" />
                        <span>Prev</span>
                      </button>
                      <span className="text-[11px] font-mono-tabular text-[var(--vm-text-muted)] shrink-0">
                        {previewIndex + 1}/{filteredDesignTemplates.length}
                      </span>
                      <button
                        type="button"
                        onClick={() => stepPreview(1)}
                        className="flex-1 py-1.5 px-2.5 rounded-md border border-[var(--vm-border)] bg-[var(--vm-bg-elevated)] hover:border-sky-500/60 text-xs inline-flex items-center justify-center gap-1 whitespace-nowrap shrink-0"
                      >
                        <span>Next</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              </aside>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
