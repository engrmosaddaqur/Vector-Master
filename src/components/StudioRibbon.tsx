import React, { useEffect, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  ArrowDownToLine,
  ArrowUpToLine,
  Bold,
  Brush,
  ChevronUp,
  Circle,
  Clipboard,
  Copy,
  Download,
  Droplet,
  Eraser,
  FilePlus2,
  FolderOpen,
  FlipHorizontal2,
  FlipVertical2,
  Grid3X3,
  Group,
  Image as ImageIcon,
  Italic,
  Layers,
  Lock,
  Magnet,
  Maximize2,
  Minus,
  MousePointer2,
  Move,
  Palette,
  PenTool,
  Plus,
  Printer,
  QrCode,
  Redo2,
  RotateCcw,
  RotateCw,
  Ruler,
  Save,
  Scissors,
  SlidersHorizontal,
  Sparkles,
  Spline,
  Square,
  Star,
  Type,
  Undo2,
  Ungroup,
  Unlock,
  Upload,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  BlendModeType,
  PanelId,
  ToolId,
  VectorDocument,
  VectorObject,
  ViewSettings,
} from '../engine/types';

export type RibbonTabId =
  | 'home'
  | 'insert'
  | 'design'
  | 'arrange'
  | 'transform'
  | 'typography'
  | 'effects'
  | 'view'
  | 'export';

const RIBBON_TABS: Array<{ id: RibbonTabId; label: string }> = [
  { id: 'home', label: 'Home' },
  { id: 'insert', label: 'Insert' },
  { id: 'design', label: 'Design' },
  { id: 'arrange', label: 'Arrange' },
  { id: 'transform', label: 'Transform' },
  { id: 'typography', label: 'Typography' },
  { id: 'effects', label: 'Effects' },
  { id: 'view', label: 'View' },
  { id: 'export', label: 'Export' },
];

export type StandardToolbarItemId =
  | 'new'
  | 'open'
  | 'save'
  | 'undo'
  | 'redo'
  | 'cut'
  | 'copy'
  | 'paste'
  | 'print'
  | 'import'
  | 'export'
  | 'zoom-in'
  | 'zoom-out'
  | 'fit-artboard'
  | 'fit-selection';

const STANDARD_TOOLBAR_ITEMS: Array<{ id: StandardToolbarItemId; label: string }> = [
  { id: 'new', label: 'New' },
  { id: 'open', label: 'Open' },
  { id: 'save', label: 'Save' },
  { id: 'undo', label: 'Undo' },
  { id: 'redo', label: 'Redo' },
  { id: 'cut', label: 'Cut' },
  { id: 'copy', label: 'Copy' },
  { id: 'paste', label: 'Paste' },
  { id: 'print', label: 'Print' },
  { id: 'import', label: 'Import' },
  { id: 'export', label: 'Export' },
  { id: 'zoom-in', label: 'Zoom In' },
  { id: 'zoom-out', label: 'Zoom Out' },
  { id: 'fit-artboard', label: 'Fit Artboard' },
  { id: 'fit-selection', label: 'Fit Selection' },
];

const STD_STORAGE_KEY = 'vm_standard_toolbar_v1';
const STD_ORDER_STORAGE_KEY = 'vm_standard_toolbar_order_v1';

const DEFAULT_STD_ORDER: StandardToolbarItemId[] = STANDARD_TOOLBAR_ITEMS.map((i) => i.id);

const DEFAULT_STD_VISIBLE: Record<StandardToolbarItemId, boolean> = {
  new: true,
  open: true,
  save: true,
  undo: true,
  redo: true,
  cut: true,
  copy: true,
  paste: true,
  print: true,
  import: true,
  export: true,
  'zoom-in': true,
  'zoom-out': true,
  'fit-artboard': true,
  'fit-selection': true,
};

function loadStdToolbarVisibility(): Record<StandardToolbarItemId, boolean> {
  try {
    const raw = window.localStorage.getItem(STD_STORAGE_KEY);
    if (!raw) return DEFAULT_STD_VISIBLE;
    const parsed = JSON.parse(raw) as Partial<Record<StandardToolbarItemId, boolean>>;
    return { ...DEFAULT_STD_VISIBLE, ...parsed };
  } catch {
    return DEFAULT_STD_VISIBLE;
  }
}

function loadStdToolbarOrder(): StandardToolbarItemId[] {
  try {
    const raw = window.localStorage.getItem(STD_ORDER_STORAGE_KEY);
    if (!raw) return DEFAULT_STD_ORDER;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return DEFAULT_STD_ORDER;
    const valid = new Set(DEFAULT_STD_ORDER);
    const cleaned = parsed.filter((id): id is StandardToolbarItemId => valid.has(id));
    for (const def of DEFAULT_STD_ORDER) {
      if (!cleaned.includes(def)) cleaned.push(def);
    }
    return cleaned;
  } catch {
    return DEFAULT_STD_ORDER;
  }
}

export interface StudioRibbonProps {
  doc: VectorDocument;
  selectedObjects: VectorObject[];
  activeTool: ToolId;
  view: ViewSettings;
  setView: React.Dispatch<React.SetStateAction<ViewSettings>>;
  transparencyGrid: boolean;
  onToggleTransparencyGrid: () => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  showStandardToolbar: boolean;
  onToggleStandardToolbar: () => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onSelectTool: (tool: ToolId) => void;
  onAction: (actionId: string) => void;
  onCommitDoc: (updater: (doc: VectorDocument) => void, label: string) => void;
  onAlign: (mode: 'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom', toArtboard?: boolean) => void;
  onDistribute: (mode: 'horizontal' | 'vertical') => void;
  onFitArtboard: () => void;
  onFitSelection: () => void;
  onOpenPanel: (panelId: PanelId) => void;
  onOpenQrModal: () => void;
  onToggleModularToolbar?: (id: 'drawing' | 'modify' | 'annotation') => void;
  modularToolbarVisible?: { drawing: boolean; modify: boolean; annotation: boolean };
  onAddArtboard: () => void;
  onQuickSaveFormat: (format: 'vmp' | 'vmpack' | 'svg' | 'pdf' | 'png' | 'jpg' | 'webp' | 'eps' | 'dxf' | 'ai') => void;
  onApplyDistortEffect: (effect: 'roughen' | 'pucker' | 'twist') => void;
}

const btnCls =
  'h-7 px-2 rounded text-[11px] font-medium flex items-center gap-1 whitespace-nowrap shrink-0 text-[var(--vm-text-secondary)] hover:text-[var(--vm-text-primary)] hover:bg-[var(--vm-bg-elevated)] border border-transparent hover:border-[var(--vm-border)] transition-colors disabled:opacity-35 disabled:pointer-events-none';

const activeBtnCls =
  'h-7 px-2 rounded text-[11px] font-medium flex items-center gap-1 whitespace-nowrap shrink-0 bg-sky-500/20 text-sky-300 border border-sky-500/45 transition-colors';

export const StudioRibbon: React.FC<StudioRibbonProps> = ({
  selectedObjects,
  activeTool,
  view,
  setView,
  transparencyGrid,
  onToggleTransparencyGrid,
  collapsed,
  onToggleCollapse,
  showStandardToolbar,
  onToggleStandardToolbar,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onSelectTool,
  onAction,
  onCommitDoc,
  onAlign,
  onDistribute,
  onFitArtboard,
  onFitSelection,
  onOpenPanel,
  onOpenQrModal,
  onToggleModularToolbar,
  modularToolbarVisible,
  onAddArtboard,
  onQuickSaveFormat,
  onApplyDistortEffect,
}) => {
  const [activeTab, setActiveTab] = useState<RibbonTabId>('home');
  const [stdVisible, setStdVisible] = useState<Record<StandardToolbarItemId, boolean>>(() =>
    typeof window !== 'undefined' ? loadStdToolbarVisibility() : DEFAULT_STD_VISIBLE
  );
  const [stdOrder, setStdOrder] = useState<StandardToolbarItemId[]>(() =>
    typeof window !== 'undefined' ? loadStdToolbarOrder() : DEFAULT_STD_ORDER
  );
  const [customOpen, setCustomOpen] = useState(false);
  const customRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(STD_STORAGE_KEY, JSON.stringify(stdVisible));
      window.localStorage.setItem(STD_ORDER_STORAGE_KEY, JSON.stringify(stdOrder));
    } catch {
      // ignore storage errors
    }
  }, [stdVisible, stdOrder]);

  const moveStdItem = (id: StandardToolbarItemId, dir: -1 | 1) => {
    setStdOrder((prev) => {
      const idx = prev.indexOf(id);
      if (idx === -1) return prev;
      const nextIdx = idx + dir;
      if (nextIdx < 0 || nextIdx >= prev.length) return prev;
      const copy = [...prev];
      const [item] = copy.splice(idx, 1);
      copy.splice(nextIdx, 0, item);
      return copy;
    });
  };

  useEffect(() => {
    if (!customOpen) return;
    const onDown = (e: MouseEvent) => {
      if (customRef.current && !customRef.current.contains(e.target as Node)) {
        setCustomOpen(false);
      }
    };
    window.addEventListener('mousedown', onDown);
    return () => window.removeEventListener('mousedown', onDown);
  }, [customOpen]);

  const primaryObj = selectedObjects[0] ?? null;
  const textObj = selectedObjects.find((o) => o.type === 'text') ?? null;

  const updateSelected = (updater: (o: VectorObject) => void, label: string) => {
    if (selectedObjects.length === 0) return;
    const ids = new Set(selectedObjects.map((o) => o.id));
    onCommitDoc((d) => {
      for (const id of ids) {
        const obj = d.objects[id];
        if (obj && !obj.locked) updater(obj);
      }
    }, label);
  };

  const renderStdItem = (id: StandardToolbarItemId) => {
    if (!stdVisible[id]) return null;
    switch (id) {
      case 'new':
        return (
          <button key={id} type="button" onClick={() => onAction('file:new')} title="New Document (Ctrl+N)" className={btnCls}>
            <FilePlus2 className="w-3.5 h-3.5 text-sky-400" />
            <span className="hidden xl:inline">New</span>
          </button>
        );
      case 'open':
        return (
          <button key={id} type="button" onClick={() => onAction('file:open')} title="Open File (Ctrl+O)" className={btnCls}>
            <FolderOpen className="w-3.5 h-3.5" />
            <span className="hidden xl:inline">Open</span>
          </button>
        );
      case 'save':
        return (
          <button key={id} type="button" onClick={() => onAction('file:save')} title="Save (Ctrl+S)" className={btnCls}>
            <Save className="w-3.5 h-3.5 text-sky-400" />
            <span className="hidden xl:inline">Save</span>
          </button>
        );
      case 'undo':
        return (
          <button key={id} type="button" onClick={onUndo} disabled={!canUndo} title="Undo (Ctrl+Z)" className={btnCls}>
            <Undo2 className="w-3.5 h-3.5" />
          </button>
        );
      case 'redo':
        return (
          <button key={id} type="button" onClick={onRedo} disabled={!canRedo} title="Redo (Ctrl+Shift+Z)" className={btnCls}>
            <Redo2 className="w-3.5 h-3.5" />
          </button>
        );
      case 'cut':
        return (
          <button key={id} type="button" onClick={() => onAction('edit:cut')} disabled={selectedObjects.length === 0} title="Cut (Ctrl+X)" className={btnCls}>
            <Scissors className="w-3.5 h-3.5" />
          </button>
        );
      case 'copy':
        return (
          <button key={id} type="button" onClick={() => onAction('edit:copy')} disabled={selectedObjects.length === 0} title="Copy (Ctrl+C)" className={btnCls}>
            <Copy className="w-3.5 h-3.5" />
          </button>
        );
      case 'paste':
        return (
          <button key={id} type="button" onClick={() => onAction('edit:paste')} title="Paste (Ctrl+V)" className={btnCls}>
            <Clipboard className="w-3.5 h-3.5" />
          </button>
        );
      case 'print':
        return (
          <button key={id} type="button" onClick={() => onAction('file:print')} title="Print (Ctrl+P)" className={btnCls}>
            <Printer className="w-3.5 h-3.5" />
            <span className="hidden 2xl:inline">Print</span>
          </button>
        );
      case 'import':
        return (
          <button key={id} type="button" onClick={() => onAction('file:import')} title="Import Vector/Image/AI/PDF" className={btnCls}>
            <Upload className="w-3.5 h-3.5" />
            <span className="hidden xl:inline">Import</span>
          </button>
        );
      case 'export':
        return (
          <button key={id} type="button" onClick={() => onAction('file:export-unified')} title="Export (SVG/PDF/PNG/JPG/WebP/EPS/DXF/AI)" className={btnCls}>
            <Download className="w-3.5 h-3.5 text-sky-400" />
            <span className="hidden xl:inline">Export</span>
          </button>
        );
      case 'zoom-in':
        return (
          <button key={id} type="button" onClick={() => onAction('view:zoom-in')} title="Zoom In (Ctrl++)" className={btnCls}>
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
        );
      case 'zoom-out':
        return (
          <button key={id} type="button" onClick={() => onAction('view:zoom-out')} title="Zoom Out (Ctrl+-)" className={btnCls}>
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
        );
      case 'fit-artboard':
        return (
          <button key={id} type="button" onClick={onFitArtboard} title="Fit Artboard (Ctrl+0)" className={btnCls}>
            <Maximize2 className="w-3.5 h-3.5" />
            <span className="hidden 2xl:inline">Fit Artboard</span>
          </button>
        );
      case 'fit-selection':
        return (
          <button key={id} type="button" onClick={onFitSelection} disabled={selectedObjects.length === 0} title="Fit Selection" className={btnCls}>
            <MousePointer2 className="w-3.5 h-3.5" />
            <span className="hidden 2xl:inline">Fit Sel</span>
          </button>
        );
      default:
        return null;
    }
  };

  return (
    <section
      aria-label="Vector Master Ribbon and Standard Toolbar"
      className="shrink-0 bg-[var(--vm-bg-app)] border-b border-[var(--vm-border)] select-none z-30"
    >
      {/* Ribbon Tab Strip */}
      <div className="h-7 px-2 flex items-center justify-between gap-2 border-b border-[var(--vm-border)]/70 bg-[var(--vm-bg-app)] overflow-x-auto no-scrollbar">
        <div role="tablist" aria-label="Ribbon Tabs" className="flex items-center gap-0.5 shrink-0">
          {RIBBON_TABS.map((tab) => {
            const isActive = !collapsed && activeTab === tab.id;
            return (
              <button
                key={tab.id}
                role="tab"
                type="button"
                aria-selected={isActive}
                onClick={() => {
                  if (collapsed) {
                    setActiveTab(tab.id);
                    onToggleCollapse();
                  } else if (activeTab === tab.id) {
                    onToggleCollapse();
                  } else {
                    setActiveTab(tab.id);
                  }
                }}
                className={`h-6 px-2.5 text-[11px] font-medium whitespace-nowrap shrink-0 rounded-t transition-colors ${
                  isActive
                    ? 'bg-[var(--vm-bg-panel)] text-sky-400 border-t border-x border-[var(--vm-border)]'
                    : 'text-[var(--vm-text-secondary)] hover:text-[var(--vm-text-primary)] hover:bg-[var(--vm-bg-elevated)]/60 border border-transparent'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {onToggleModularToolbar && modularToolbarVisible && (
            <div className="hidden md:flex items-center gap-0.5 pr-1.5 mr-1 border-r border-[var(--vm-border)]">
              {(['drawing', 'modify', 'annotation'] as const).map((tid) => (
                <button
                  key={tid}
                  type="button"
                  onClick={() => onToggleModularToolbar(tid)}
                  title={`Toggle ${tid} toolbar`}
                  className={`h-5 px-1.5 rounded text-[10px] font-medium capitalize transition-colors ${
                    modularToolbarVisible[tid]
                      ? 'bg-sky-500/20 text-sky-300 border border-sky-500/40'
                      : 'text-[var(--vm-text-muted)] hover:text-[var(--vm-text-primary)] hover:bg-[var(--vm-bg-elevated)] border border-transparent'
                  }`}
                >
                  {tid === 'annotation' ? 'Annotate' : tid}
                </button>
              ))}
            </div>
          )}
          <button
            type="button"
            onClick={onToggleStandardToolbar}
            title={showStandardToolbar ? 'Hide Standard Toolbar' : 'Show Standard Toolbar'}
            className="h-5 px-1.5 rounded text-[10px] text-[var(--vm-text-muted)] hover:text-[var(--vm-text-primary)] hover:bg-[var(--vm-bg-elevated)] whitespace-nowrap"
          >
            {showStandardToolbar ? 'Hide Std' : 'Show Std'}
          </button>
          <button
            type="button"
            onClick={onToggleCollapse}
            title={collapsed ? 'Expand Ribbon' : 'Collapse Ribbon'}
            aria-expanded={!collapsed}
            className="h-5 px-1.5 rounded text-[var(--vm-text-secondary)] hover:text-sky-400 hover:bg-[var(--vm-bg-elevated)] flex items-center gap-1 text-[10px]"
          >
            <ChevronUp
              className={`w-3 h-3 vm-spring-chevron ${
                collapsed ? 'rotate-180' : 'rotate-0'
              }`}
            />
            <span className="hidden sm:inline">{collapsed ? 'Expand' : 'Collapse'}</span>
          </button>
        </div>
      </div>

      {/* Collapsible Active Ribbon Content */}
      <div
        className={`grid vm-spring-ribbon ${
          collapsed ? 'grid-rows-[0fr] opacity-0 pointer-events-none' : 'grid-rows-[1fr] opacity-100'
        }`}
        aria-hidden={collapsed}
      >
        <div className="overflow-hidden">
          <div
            key={activeTab}
            role="tabpanel"
            aria-label={`${activeTab} ribbon`}
            className={`h-9 px-2 bg-[var(--vm-bg-panel)] border-b border-[var(--vm-border)]/70 flex items-center gap-1 overflow-x-auto no-scrollbar vm-spring-ribbon-inner vm-panel-content-enter ${
              collapsed ? '-translate-y-1.5 opacity-0' : 'translate-y-0 opacity-100'
            }`}
          >
          {activeTab === 'home' && (
            <>
              <button type="button" onClick={() => onAction('file:new')} className={btnCls}>
                <FilePlus2 className="w-3.5 h-3.5 text-sky-400" />
                <span>New Document</span>
              </button>
              <button type="button" onClick={() => onAction('file:open')} className={btnCls}>
                <FolderOpen className="w-3.5 h-3.5" />
                <span>Open</span>
              </button>
              <button type="button" onClick={() => onAction('file:save')} className={btnCls}>
                <Save className="w-3.5 h-3.5 text-sky-400" />
                <span>Save</span>
              </button>
              <span className="w-px h-4 bg-[var(--vm-border)] mx-0.5 shrink-0" />
              <button type="button" onClick={onUndo} disabled={!canUndo} className={btnCls}>
                <Undo2 className="w-3.5 h-3.5" />
                <span>Undo</span>
              </button>
              <button type="button" onClick={onRedo} disabled={!canRedo} className={btnCls}>
                <Redo2 className="w-3.5 h-3.5" />
                <span>Redo</span>
              </button>
              <span className="w-px h-4 bg-[var(--vm-border)] mx-0.5 shrink-0" />
              <button type="button" onClick={() => onAction('edit:copy')} disabled={selectedObjects.length === 0} className={btnCls}>
                <Copy className="w-3.5 h-3.5" />
                <span>Copy</span>
              </button>
              <button type="button" onClick={() => onAction('edit:paste')} className={btnCls}>
                <Clipboard className="w-3.5 h-3.5" />
                <span>Paste</span>
              </button>
              <button type="button" onClick={() => onAction('edit:duplicate')} disabled={selectedObjects.length === 0} className={btnCls}>
                <Layers className="w-3.5 h-3.5" />
                <span>Duplicate</span>
              </button>
            </>
          )}

          {activeTab === 'insert' && (
            <>
              <button type="button" onClick={() => onSelectTool('rect')} className={activeTool === 'rect' ? activeBtnCls : btnCls}>
                <Square className="w-3.5 h-3.5" />
                <span>Rectangle</span>
              </button>
              <button type="button" onClick={() => onSelectTool('ellipse')} className={activeTool === 'ellipse' ? activeBtnCls : btnCls}>
                <Circle className="w-3.5 h-3.5" />
                <span>Ellipse</span>
              </button>
              <button type="button" onClick={() => onSelectTool('star')} className={activeTool === 'star' ? activeBtnCls : btnCls}>
                <Star className="w-3.5 h-3.5" />
                <span>Star</span>
              </button>
              <button type="button" onClick={() => onSelectTool('polygon')} className={activeTool === 'polygon' ? activeBtnCls : btnCls}>
                <span>Polygon</span>
              </button>
              <button type="button" onClick={() => onSelectTool('line')} className={activeTool === 'line' ? activeBtnCls : btnCls}>
                <span>Line</span>
              </button>
              <button type="button" onClick={() => onSelectTool('arc')} className={activeTool === 'arc' ? activeBtnCls : btnCls}>
                <Spline className="w-3.5 h-3.5" />
                <span>Arc</span>
              </button>
              <button type="button" onClick={() => onSelectTool('spiral')} className={activeTool === 'spiral' ? activeBtnCls : btnCls}>
                <span>Spiral</span>
              </button>
              <span className="w-px h-4 bg-[var(--vm-border)] mx-0.5 shrink-0" />
              <button type="button" onClick={() => onSelectTool('text')} className={activeTool === 'text' ? activeBtnCls : btnCls}>
                <Type className="w-3.5 h-3.5" />
                <span>Text</span>
              </button>
              <button type="button" onClick={() => onAction('file:import')} className={btnCls}>
                <ImageIcon className="w-3.5 h-3.5" />
                <span>Image / AI</span>
              </button>
              <button type="button" onClick={onOpenQrModal} className={btnCls}>
                <QrCode className="w-3.5 h-3.5" />
                <span>QR Code</span>
              </button>
              <button type="button" onClick={onAddArtboard} className={btnCls}>
                <Plus className="w-3.5 h-3.5 text-sky-400" />
                <span>Artboard</span>
              </button>
            </>
          )}

          {activeTab === 'design' && (
            <>
              <button type="button" onClick={() => onSelectTool('rect')} className={activeTool === 'rect' ? activeBtnCls : btnCls}>
                <Square className="w-3.5 h-3.5" />
                <span>Shapes</span>
              </button>
              <button type="button" onClick={() => onSelectTool('pen')} className={activeTool === 'pen' ? activeBtnCls : btnCls}>
                <PenTool className="w-3.5 h-3.5" />
                <span>Pen</span>
              </button>
              <button type="button" onClick={() => onSelectTool('paintbrush')} className={activeTool === 'paintbrush' ? activeBtnCls : btnCls}>
                <Brush className="w-3.5 h-3.5" />
                <span>Brush</span>
              </button>
              <button type="button" onClick={() => onSelectTool('eraser')} className={activeTool === 'eraser' ? activeBtnCls : btnCls}>
                <Eraser className="w-3.5 h-3.5" />
                <span>Eraser</span>
              </button>
              <button type="button" onClick={() => onSelectTool('eyedropper')} className={activeTool === 'eyedropper' ? activeBtnCls : btnCls}>
                <Droplet className="w-3.5 h-3.5" />
                <span>Eyedropper</span>
              </button>
              <span className="w-px h-4 bg-[var(--vm-border)] mx-0.5 shrink-0" />
              <label className="flex items-center gap-1 text-[11px] text-[var(--vm-text-secondary)] px-1.5 shrink-0">
                <span>Fill</span>
                <input
                  type="color"
                  aria-label="Fill color"
                  value={primaryObj?.fill.color || '#38bdf8'}
                  disabled={!primaryObj}
                  onChange={(e) =>
                    updateSelected((o) => {
                      o.fill.type = 'solid';
                      o.fill.color = e.target.value;
                    }, 'Ribbon Fill Color')
                  }
                  className="w-5 h-5 rounded cursor-pointer border border-[var(--vm-border)] bg-transparent disabled:opacity-40"
                />
              </label>
              <label className="flex items-center gap-1 text-[11px] text-[var(--vm-text-secondary)] px-1.5 shrink-0">
                <span>Stroke</span>
                <input
                  type="color"
                  aria-label="Stroke color"
                  value={primaryObj?.stroke.color || '#0f172a'}
                  disabled={!primaryObj}
                  onChange={(e) =>
                    updateSelected((o) => {
                      o.stroke.type = 'solid';
                      o.stroke.color = e.target.value;
                      if (o.stroke.width <= 0) o.stroke.width = 2;
                    }, 'Ribbon Stroke Color')
                  }
                  className="w-5 h-5 rounded cursor-pointer border border-[var(--vm-border)] bg-transparent disabled:opacity-40"
                />
              </label>
              <button type="button" onClick={() => onOpenPanel('gradient')} className={btnCls}>
                <Palette className="w-3.5 h-3.5 text-sky-400" />
                <span>Gradient</span>
              </button>
              <button type="button" onClick={() => onOpenPanel('pattern-options')} className={btnCls}>
                <span>Pattern</span>
              </button>
              <button type="button" onClick={() => onOpenPanel('swatches')} className={btnCls}>
                <span>Swatches</span>
              </button>
            </>
          )}

          {activeTab === 'arrange' && (
            <>
              <button type="button" onClick={() => onAction('object:bring-front')} disabled={selectedObjects.length === 0} className={btnCls}>
                <ArrowUpToLine className="w-3.5 h-3.5" />
                <span>Bring to Front</span>
              </button>
              <button type="button" onClick={() => onAction('object:send-back')} disabled={selectedObjects.length === 0} className={btnCls}>
                <ArrowDownToLine className="w-3.5 h-3.5" />
                <span>Send to Back</span>
              </button>
              <span className="w-px h-4 bg-[var(--vm-border)] mx-0.5 shrink-0" />
              <button type="button" onClick={() => onAlign('left', true)} disabled={selectedObjects.length === 0} className={btnCls}>
                <AlignLeft className="w-3.5 h-3.5" />
                <span>Left</span>
              </button>
              <button type="button" onClick={() => onAlign('center', true)} disabled={selectedObjects.length === 0} className={btnCls}>
                <AlignCenter className="w-3.5 h-3.5" />
                <span>Center</span>
              </button>
              <button type="button" onClick={() => onAlign('right', true)} disabled={selectedObjects.length === 0} className={btnCls}>
                <AlignRight className="w-3.5 h-3.5" />
                <span>Right</span>
              </button>
              <button type="button" onClick={() => onAlign('top', true)} disabled={selectedObjects.length === 0} className={btnCls}>
                <span>Top</span>
              </button>
              <button type="button" onClick={() => onAlign('middle', true)} disabled={selectedObjects.length === 0} className={btnCls}>
                <span>Middle</span>
              </button>
              <button type="button" onClick={() => onAlign('bottom', true)} disabled={selectedObjects.length === 0} className={btnCls}>
                <span>Bottom</span>
              </button>
              <span className="w-px h-4 bg-[var(--vm-border)] mx-0.5 shrink-0" />
              <button type="button" onClick={() => onDistribute('horizontal')} disabled={selectedObjects.length < 3} className={btnCls}>
                <span>Dist H</span>
              </button>
              <button type="button" onClick={() => onDistribute('vertical')} disabled={selectedObjects.length < 3} className={btnCls}>
                <span>Dist V</span>
              </button>
              <span className="w-px h-4 bg-[var(--vm-border)] mx-0.5 shrink-0" />
              <button type="button" onClick={() => onAction('object:group')} disabled={selectedObjects.length < 2} className={btnCls}>
                <Group className="w-3.5 h-3.5" />
                <span>Group</span>
              </button>
              <button type="button" onClick={() => onAction('object:ungroup')} disabled={selectedObjects.length === 0} className={btnCls}>
                <Ungroup className="w-3.5 h-3.5" />
                <span>Ungroup</span>
              </button>
              <button type="button" onClick={() => onAction('object:lock')} disabled={selectedObjects.length === 0} className={btnCls}>
                <Lock className="w-3.5 h-3.5" />
                <span>Lock</span>
              </button>
              <button type="button" onClick={() => onAction('object:unlock-all')} className={btnCls}>
                <Unlock className="w-3.5 h-3.5" />
                <span>Unlock All</span>
              </button>
            </>
          )}

          {activeTab === 'transform' && (
            <>
              <button type="button" onClick={() => onSelectTool('select')} className={btnCls}>
                <Move className="w-3.5 h-3.5" />
                <span>Move</span>
              </button>
              {primaryObj ? (
                <div className="flex items-center gap-2 text-[11px] font-mono-tabular px-1 shrink-0">
                  {([
                    ['X', 'x'],
                    ['Y', 'y'],
                    ['W', 'width'],
                    ['H', 'height'],
                    ['°', 'rotation'],
                  ] as const).map(([label, key]) => (
                    <label key={key} className="flex items-center gap-1 text-[var(--vm-text-muted)]">
                      <span>{label}</span>
                      <input
                        type="number"
                        value={Math.round(primaryObj[key])}
                        onChange={(e) => {
                          const val = Number(e.target.value);
                          if (!Number.isFinite(val)) return;
                          updateSelected((o) => {
                            if (key === 'width' || key === 'height') {
                              o[key] = Math.max(1, val);
                            } else {
                              o[key] = val;
                            }
                          }, `Transform ${label}`);
                        }}
                        className="w-14 h-6 px-1 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] text-[var(--vm-text-primary)] text-[11px] focus:outline-none focus:border-sky-500"
                      />
                    </label>
                  ))}
                </div>
              ) : (
                <span className="text-[11px] text-[var(--vm-text-muted)] px-1.5 whitespace-nowrap">
                  Select an object to edit dimensions
                </span>
              )}
              <span className="w-px h-4 bg-[var(--vm-border)] mx-0.5 shrink-0" />
              <button type="button" onClick={() => onSelectTool('rotate')} className={btnCls}>
                <RotateCw className="w-3.5 h-3.5" />
                <span>Rotate</span>
              </button>
              <button type="button" onClick={() => onSelectTool('scale')} className={btnCls}>
                <span>Scale</span>
              </button>
              <button type="button" onClick={() => onAction('object:flip-h')} disabled={!primaryObj} className={btnCls}>
                <FlipHorizontal2 className="w-3.5 h-3.5" />
                <span>Flip H</span>
              </button>
              <button type="button" onClick={() => onAction('object:flip-v')} disabled={!primaryObj} className={btnCls}>
                <FlipVertical2 className="w-3.5 h-3.5" />
                <span>Flip V</span>
              </button>
              <button type="button" onClick={() => onSelectTool('shear')} className={btnCls}>
                <span>Skew</span>
              </button>
              <button
                type="button"
                disabled={!primaryObj}
                onClick={() => updateSelected((o) => { o.rotation = 0; }, 'Reset Rotation')}
                className={btnCls}
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset</span>
              </button>
            </>
          )}

          {activeTab === 'typography' && (
            <>
              <select
                aria-label="Font Family"
                value={textObj?.fontFamily || 'DM Sans'}
                disabled={!textObj}
                onChange={(e) =>
                  updateSelected((o) => {
                    o.fontFamily = e.target.value;
                  }, 'Change Font Family')
                }
                className="h-6 px-1.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] text-[11px] text-[var(--vm-text-primary)] disabled:opacity-45"
              >
                <option value="DM Sans">DM Sans</option>
                <option value="Plus Jakarta Sans">Plus Jakarta Sans</option>
                <option value="Outfit">Outfit</option>
                <option value="Playfair Display">Playfair Display</option>
                <option value="Lora">Lora</option>
                <option value="Oswald">Oswald</option>
                <option value="Noto Sans Bengali">Noto Sans Bengali</option>
                <option value="Hind Siliguri">Hind Siliguri</option>
                <option value="JetBrains Mono">JetBrains Mono</option>
              </select>
              <input
                type="number"
                aria-label="Font Size"
                min={6}
                max={400}
                value={textObj?.fontSize ?? 24}
                disabled={!textObj}
                onChange={(e) => {
                  const val = Math.max(6, Math.min(400, Number(e.target.value) || 12));
                  updateSelected((o) => {
                    o.fontSize = val;
                  }, 'Change Font Size');
                }}
                className="w-12 h-6 px-1 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] text-[11px] font-mono-tabular text-[var(--vm-text-primary)] disabled:opacity-45"
              />
              <button
                type="button"
                disabled={!textObj}
                onClick={() =>
                  updateSelected((o) => {
                    o.fontWeight = Number(o.fontWeight) >= 700 ? 400 : 700;
                  }, 'Toggle Bold')
                }
                className={Number(textObj?.fontWeight) >= 700 ? activeBtnCls : btnCls}
              >
                <Bold className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                disabled={!textObj}
                onClick={() =>
                  updateSelected((o) => {
                    o.fontStyle = o.fontStyle === 'italic' ? 'normal' : 'italic';
                  }, 'Toggle Italic')
                }
                className={textObj?.fontStyle === 'italic' ? activeBtnCls : btnCls}
              >
                <Italic className="w-3.5 h-3.5" />
              </button>
              <span className="w-px h-4 bg-[var(--vm-border)] mx-0.5 shrink-0" />
              {(['left', 'center', 'right', 'justify'] as const).map((align) => (
                <button
                  key={align}
                  type="button"
                  disabled={!textObj}
                  onClick={() =>
                    updateSelected((o) => {
                      o.textAlign = align;
                    }, `Text Align ${align}`)
                  }
                  className={textObj?.textAlign === align ? activeBtnCls : btnCls}
                >
                  {align === 'left' && <AlignLeft className="w-3.5 h-3.5" />}
                  {align === 'center' && <AlignCenter className="w-3.5 h-3.5" />}
                  {align === 'right' && <AlignRight className="w-3.5 h-3.5" />}
                  {align === 'justify' && <AlignJustify className="w-3.5 h-3.5" />}
                </button>
              ))}
              <span className="w-px h-4 bg-[var(--vm-border)] mx-0.5 shrink-0" />
              <label className="flex items-center gap-1 text-[10px] text-[var(--vm-text-muted)] shrink-0">
                <span>Track</span>
                <input
                  type="number"
                  step={0.5}
                  disabled={!textObj}
                  value={textObj?.letterSpacing ?? 0}
                  onChange={(e) => {
                    const val = Number(e.target.value) || 0;
                    updateSelected((o) => {
                      o.letterSpacing = val;
                    }, 'Character Spacing');
                  }}
                  className="w-12 h-6 px-1 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] text-[11px] font-mono-tabular text-[var(--vm-text-primary)] disabled:opacity-45"
                />
              </label>
              <label className="flex items-center gap-1 text-[10px] text-[var(--vm-text-muted)] shrink-0">
                <span>Lead</span>
                <input
                  type="number"
                  step={0.05}
                  min={0.7}
                  max={4}
                  disabled={!textObj}
                  value={textObj?.lineHeight ?? 1.25}
                  onChange={(e) => {
                    const val = Math.max(0.7, Math.min(4, Number(e.target.value) || 1.25));
                    updateSelected((o) => {
                      o.lineHeight = val;
                    }, 'Line Spacing');
                  }}
                  className="w-12 h-6 px-1 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] text-[11px] font-mono-tabular text-[var(--vm-text-primary)] disabled:opacity-45"
                />
              </label>
              <button type="button" onClick={() => onAction('type:create-outlines')} disabled={!textObj} className={btnCls}>
                <span>Convert to Path</span>
              </button>
            </>
          )}

          {activeTab === 'effects' && (
            <>
              <button
                type="button"
                disabled={!primaryObj}
                onClick={() =>
                  updateSelected((o) => {
                    const enabled = !o.effects?.dropShadow?.enabled;
                    o.effects = {
                      ...(o.effects ?? {}),
                      dropShadow: {
                        enabled,
                        dx: o.effects?.dropShadow?.dx ?? 4,
                        dy: o.effects?.dropShadow?.dy ?? 6,
                        blur: o.effects?.dropShadow?.blur ?? 10,
                        color: o.effects?.dropShadow?.color ?? '#000000',
                        opacity: o.effects?.dropShadow?.opacity ?? 0.35,
                      },
                    };
                  }, 'Toggle Drop Shadow')
                }
                className={primaryObj?.effects?.dropShadow?.enabled ? activeBtnCls : btnCls}
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Shadow</span>
              </button>
              <button
                type="button"
                disabled={!primaryObj}
                onClick={() =>
                  updateSelected((o) => {
                    const enabled = !o.effects?.blur?.enabled;
                    o.effects = {
                      ...(o.effects ?? {}),
                      blur: { enabled, radius: o.effects?.blur?.radius ?? 4 },
                    };
                  }, 'Toggle Blur')
                }
                className={primaryObj?.effects?.blur?.enabled ? activeBtnCls : btnCls}
              >
                <span>Blur</span>
              </button>
              <button
                type="button"
                disabled={!primaryObj}
                onClick={() =>
                  updateSelected((o) => {
                    const enabled = !o.effects?.glow?.enabled;
                    o.effects = {
                      ...(o.effects ?? {}),
                      glow: {
                        enabled,
                        dx: 0,
                        dy: 0,
                        radius: o.effects?.glow?.radius ?? 8,
                        color: o.effects?.glow?.color ?? '#38bdf8',
                        opacity: o.effects?.glow?.opacity ?? 0.65,
                      },
                    };
                  }, 'Toggle Outer Glow')
                }
                className={primaryObj?.effects?.glow?.enabled ? activeBtnCls : btnCls}
              >
                <span>Glow</span>
              </button>
              <span className="w-px h-4 bg-[var(--vm-border)] mx-0.5 shrink-0" />
              <label className="flex items-center gap-1.5 text-[11px] text-[var(--vm-text-secondary)] shrink-0">
                <span>Opacity</span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  disabled={!primaryObj}
                  value={Math.round((primaryObj?.opacity ?? 1) * 100)}
                  onChange={(e) => {
                    const val = Number(e.target.value) / 100;
                    updateSelected((o) => {
                      o.opacity = val;
                    }, 'Adjust Opacity');
                  }}
                  className="w-20 accent-sky-500 disabled:opacity-40"
                />
                <span className="font-mono-tabular w-8">{Math.round((primaryObj?.opacity ?? 1) * 100)}%</span>
              </label>
              <select
                aria-label="Blend Mode"
                disabled={!primaryObj}
                value={primaryObj?.blendMode || 'normal'}
                onChange={(e) =>
                  updateSelected((o) => {
                    o.blendMode = e.target.value as BlendModeType;
                  }, 'Change Blend Mode')
                }
                className="h-6 px-1.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] text-[11px] text-[var(--vm-text-primary)] disabled:opacity-45"
              >
                <option value="normal">Normal</option>
                <option value="multiply">Multiply</option>
                <option value="screen">Screen</option>
                <option value="overlay">Overlay</option>
                <option value="darken">Darken</option>
                <option value="lighten">Lighten</option>
              </select>
              <span className="w-px h-4 bg-[var(--vm-border)] mx-0.5 shrink-0" />
              <button type="button" disabled={!primaryObj} onClick={() => onApplyDistortEffect('roughen')} className={btnCls}>
                <span>Roughen</span>
              </button>
              <button type="button" disabled={!primaryObj} onClick={() => onApplyDistortEffect('pucker')} className={btnCls}>
                <span>Pucker</span>
              </button>
              <button type="button" disabled={!primaryObj} onClick={() => onApplyDistortEffect('twist')} className={btnCls}>
                <span>Twist</span>
              </button>
              <button type="button" onClick={() => onOpenPanel('appearance')} className={btnCls}>
                <span>Appearance</span>
              </button>
            </>
          )}

          {activeTab === 'view' && (
            <>
              <button type="button" onClick={() => onAction('view:zoom-out')} className={btnCls}>
                <Minus className="w-3.5 h-3.5" />
                <span>Zoom Out</span>
              </button>
              <button type="button" onClick={() => onAction('view:zoom-in')} className={btnCls}>
                <Plus className="w-3.5 h-3.5" />
                <span>Zoom In</span>
              </button>
              <button type="button" onClick={onFitArtboard} className={btnCls}>
                <Maximize2 className="w-3.5 h-3.5" />
                <span>Fit Artboard</span>
              </button>
              <span className="w-px h-4 bg-[var(--vm-border)] mx-0.5 shrink-0" />
              <button type="button" onClick={() => setView((v) => ({ ...v, showRulers: !v.showRulers }))} className={view.showRulers ? activeBtnCls : btnCls}>
                <Ruler className="w-3.5 h-3.5" />
                <span>Rulers</span>
              </button>
              <button type="button" onClick={() => setView((v) => ({ ...v, showGrid: !v.showGrid }))} className={view.showGrid ? activeBtnCls : btnCls}>
                <Grid3X3 className="w-3.5 h-3.5" />
                <span>Grid</span>
              </button>
              <button type="button" onClick={() => setView((v) => ({ ...v, showGuides: !v.showGuides }))} className={view.showGuides ? activeBtnCls : btnCls}>
                <span>Guides</span>
              </button>
              <button type="button" onClick={() => setView((v) => ({ ...v, showSmartGuides: !v.showSmartGuides }))} className={view.showSmartGuides ? activeBtnCls : btnCls}>
                <span>Smart Guides</span>
              </button>
              <button type="button" onClick={() => setView((v) => ({ ...v, snapToGrid: !v.snapToGrid }))} className={view.snapToGrid ? activeBtnCls : btnCls}>
                <Magnet className="w-3.5 h-3.5" />
                <span>Snap</span>
              </button>
              <button type="button" onClick={onToggleTransparencyGrid} className={transparencyGrid ? activeBtnCls : btnCls}>
                <span>Transparency Grid</span>
              </button>
              <button type="button" onClick={() => onAction('view:fullscreen')} className={btnCls}>
                <span>Full Screen</span>
              </button>
            </>
          )}

          {activeTab === 'export' && (
            <>
              <button type="button" onClick={() => onQuickSaveFormat('vmp')} className={btnCls}>
                <Save className="w-3.5 h-3.5 text-sky-400" />
                <span>.VMP</span>
              </button>
              <button type="button" onClick={() => onQuickSaveFormat('vmpack')} className={btnCls}>
                <span>.VMPACK</span>
              </button>
              <span className="w-px h-4 bg-[var(--vm-border)] mx-0.5 shrink-0" />
              {(['svg', 'pdf', 'ai', 'eps', 'dxf', 'png', 'jpg', 'webp'] as const).map((fmt) => (
                <button key={fmt} type="button" onClick={() => onQuickSaveFormat(fmt)} className={btnCls}>
                  <span className="uppercase">{fmt}</span>
                </button>
              ))}
              <span className="w-px h-4 bg-[var(--vm-border)] mx-0.5 shrink-0" />
              <button type="button" onClick={() => onAction('file:print')} className={btnCls}>
                <Printer className="w-3.5 h-3.5" />
                <span>Print</span>
              </button>
            </>
          )}
          </div>
        </div>
      </div>

      {/* Customizable Horizontal Standard Toolbar */}
      {showStandardToolbar && (
        <div
          aria-label="Standard Toolbar"
          className="h-8 px-2 bg-[var(--vm-bg-app)] flex items-center justify-between gap-1 overflow-x-auto no-scrollbar"
        >
          <div className="flex items-center gap-0.5 min-w-0">
            {stdOrder.map((id) => renderStdItem(id))}
          </div>

          <div ref={customRef} className="relative shrink-0">
            <button
              type="button"
              onClick={() => setCustomOpen((o) => !o)}
              title="Customize Standard Toolbar"
              className="h-6 px-2 rounded text-[10px] font-medium flex items-center gap-1 text-[var(--vm-text-muted)] hover:text-[var(--vm-text-primary)] hover:bg-[var(--vm-bg-elevated)] border border-transparent hover:border-[var(--vm-border)]"
            >
              <SlidersHorizontal className="w-3 h-3" />
              <span className="hidden sm:inline">Customize</span>
            </button>

            {customOpen && (
              <div className="fixed right-3 top-[120px] z-[90] w-64 rounded-lg border border-[var(--vm-border)] bg-[var(--vm-bg-panel)] shadow-2xl p-2 space-y-1 vm-menu-pop-right">
                <div className="text-[11px] font-semibold text-[var(--vm-text-primary)] px-1 pb-1 border-b border-[var(--vm-border)]">
                  Quick Access Toolbar
                </div>
                <div className="max-h-60 overflow-y-auto space-y-0.5 pt-1">
                  {stdOrder.map((id, idx) => {
                    const meta = STANDARD_TOOLBAR_ITEMS.find((i) => i.id === id);
                    if (!meta) return null;
                    return (
                      <div
                        key={id}
                        className="flex items-center justify-between gap-1 px-1.5 py-1 rounded text-[11px] text-[var(--vm-text-secondary)] hover:bg-[var(--vm-bg-elevated)]"
                      >
                        <label className="flex items-center gap-2 flex-1 min-w-0 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={Boolean(stdVisible[id])}
                            onChange={(e) =>
                              setStdVisible((prev) => ({ ...prev, [id]: e.target.checked }))
                            }
                            className="accent-sky-500"
                          />
                          <span className="truncate">{meta.label}</span>
                        </label>
                        <div className="flex items-center gap-0.5 shrink-0">
                          <button
                            type="button"
                            disabled={idx === 0}
                            title="Move Up"
                            onClick={() => moveStdItem(id, -1)}
                            className="px-1 py-0.5 rounded text-[10px] hover:bg-[var(--vm-bg-app)] disabled:opacity-30"
                          >
                            ↑
                          </button>
                          <button
                            type="button"
                            disabled={idx === stdOrder.length - 1}
                            title="Move Down"
                            onClick={() => moveStdItem(id, 1)}
                            className="px-1 py-0.5 rounded text-[10px] hover:bg-[var(--vm-bg-app)] disabled:opacity-30"
                          >
                            ↓
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setStdVisible(DEFAULT_STD_VISIBLE);
                    setStdOrder(DEFAULT_STD_ORDER);
                  }}
                  className="w-full mt-1 py-1 text-[10px] font-medium text-sky-400 hover:bg-sky-500/10 rounded"
                >
                  Reset to Default
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
};
