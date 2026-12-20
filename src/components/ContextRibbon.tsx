import React, { useMemo, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignLeft,
  AlignRight,
  AlignStartHorizontal,
  AlignStartVertical,
  Bold,
  Check,
  ChevronDown,
  Combine,
  Crop,
  Download,
  Expand,
  Grid,
  Group,
  Italic,
  Layers,
  LayoutGrid,
  Lock,
  Minus,
  MoreHorizontal,
  Plus,
  Ruler,
  Scissors,
  SlidersHorizontal,
  Sparkles,
  Spline,
  SquaresExclude,
  SquaresIntersect,
  SquaresSubtract,
  Trash2,
  Type,
  Underline,
  Ungroup,
  Wand2,
  X,
} from 'lucide-react';
import { AlignMode, DistributeMode } from '../engine/documentFactory';
import {
  CONTROL_BAR_CONFIG,
  DEFAULT_EXPORT_RIBBON_STATE,
  DEFAULT_LAYOUT_RIBBON_STATE,
  DEFAULT_TRACE_RIBBON_STATE,
  ExportRibbonState,
  LayoutRibbonState,
  OVERFLOW_PRIORITY,
  TraceRibbonState,
  classifySelection,
  getMixedColor,
  getMixedNumber,
  getMixedString,
  resolveControlBarRule,
} from '../engine/controlBarSchema';
import { EDITING_MODES } from '../engine/menuRegistry';
import {
  Artboard,
  EditingMode,
  UnitType,
  VectorDocument,
  VectorObject,
  ViewSettings,
} from '../engine/types';
import { AVAILABLE_FONTS } from '../presets/presetsData';

export interface ContextRibbonProps {
  doc: VectorDocument;
  activeArtboard: Artboard;
  selectedObjects: VectorObject[];
  activeEditingMode: EditingMode;
  onChangeEditingMode: (mode: EditingMode) => void;
  view: ViewSettings;
  setView: React.Dispatch<React.SetStateAction<ViewSettings>>;
  collapsed: boolean;
  onToggleCollapse: () => void;
  onAction: (actionId: string) => void;
  onCommitDoc: (updater: (draft: VectorDocument) => void, label?: string) => void;
  onMutateDocSilent: (updater: (draft: VectorDocument) => void) => void;
  onAlign: (mode: AlignMode, toArtboard: boolean) => void;
  onDistribute: (mode: DistributeMode) => void;
  onTraceRaster?: (opts: TraceRibbonState) => void | Promise<void>;
  onQuickExport?: (opts: ExportRibbonState & { scope: 'selection' | 'artboard'; cleanSvg?: boolean }) => void | Promise<void>;
  onAddArtboard?: () => void;
  onDeleteArtboard?: () => void;
  onFitArtboard?: () => void;
  onOpenPanel?: (panelId: string) => void;
  onStatus?: (msg: string) => void;
}

const ARTBOARD_QUICK_PRESETS: Array<{ label: string; w: number; h: number }> = [
  { label: '1080×1080', w: 1080, h: 1080 },
  { label: '1920×1080', w: 1920, h: 1080 },
  { label: 'A4 Print', w: 794, h: 1123 },
  { label: 'Card 3.5×2"', w: 1050, h: 600 },
];

const pillBtnCls =
  'h-6 max-[900px]:h-8 px-2 rounded-xs flex items-center gap-1 text-[11px] font-medium whitespace-nowrap transition-colors border border-transparent text-[var(--vm-text-secondary)] hover:text-[var(--vm-text-primary)] hover:bg-[var(--vm-bg-elevated)] hover:border-[var(--vm-border-subtle)] disabled:opacity-35 disabled:pointer-events-none shrink-0';

const activePillCls =
  'h-6 max-[900px]:h-8 px-2 rounded-xs flex items-center gap-1 text-[11px] font-medium whitespace-nowrap transition-colors border border-[var(--vm-accent)]/50 bg-[var(--vm-accent)]/15 text-[var(--vm-accent)] shrink-0';

const iconBtnCls =
  'w-6 h-6 max-[900px]:w-8 max-[900px]:h-8 rounded-xs flex items-center justify-center text-[var(--vm-text-secondary)] hover:text-[var(--vm-text-primary)] hover:bg-[var(--vm-bg-elevated)] disabled:opacity-35 disabled:pointer-events-none shrink-0 transition-colors';

const Divider = () => <span className="w-px h-4 bg-[var(--vm-border-subtle)] mx-0.5 shrink-0" />;

export const ContextRibbon: React.FC<ContextRibbonProps> = ({
  doc,
  activeArtboard,
  selectedObjects,
  activeEditingMode,
  onChangeEditingMode,
  view,
  setView,
  collapsed,
  onToggleCollapse,
  onAction,
  onCommitDoc,
  onMutateDocSilent,
  onAlign,
  onDistribute,
  onTraceRaster,
  onQuickExport,
  onAddArtboard,
  onDeleteArtboard,
  onFitArtboard,
  onOpenPanel,
  onStatus,
}) => {
  const [traceState, setTraceState] = useState<TraceRibbonState>(DEFAULT_TRACE_RIBBON_STATE);
  const [exportState, setExportState] = useState<ExportRibbonState>(DEFAULT_EXPORT_RIBBON_STATE);
  const [layoutState, setLayoutState] = useState<LayoutRibbonState>(DEFAULT_LAYOUT_RIBBON_STATE);
  const [overflowOpen, setOverflowOpen] = useState(false);
  const [colorSheetOpen, setColorSheetOpen] = useState(false);
  const [pathfinderOpen, setPathfinderOpen] = useState(false);

  // Guard ref to commit exactly ONE history entry when a debounced scrub completes
  const scrubDirtyRef = useRef<{ label: string; active: boolean }>({ label: '', active: false });

  const selectionCat = useMemo(
    () => classifySelection(selectedObjects, activeEditingMode),
    [selectedObjects, activeEditingMode]
  );
  const activeRule = useMemo(
    () => resolveControlBarRule(activeEditingMode, selectionCat),
    [activeEditingMode, selectionCat]
  );

  const selectedIds = useMemo(() => new Set(selectedObjects.map((o) => o.id)), [selectedObjects]);

  // Mixed-value calculations across selection
  const mixedFill = useMemo(
    () => getMixedColor(selectedObjects, (o) => o.fill.color),
    [selectedObjects]
  );
  const mixedStrokeWidth = useMemo(
    () => getMixedNumber(selectedObjects, (o) => o.stroke.width, 0.1),
    [selectedObjects]
  );
  const mixedOpacity = useMemo(
    () => getMixedNumber(selectedObjects, (o) => Math.round((o.opacity ?? 1) * 100), 1),
    [selectedObjects]
  );
  const mixedFontSize = useMemo(
    () => getMixedNumber(selectedObjects, (o) => o.fontSize ?? 24, 0.5),
    [selectedObjects]
  );
  const mixedTracking = useMemo(
    () => getMixedNumber(selectedObjects, (o) => o.letterSpacing ?? 0, 0.2),
    [selectedObjects]
  );
  const mixedFontFamily = useMemo(
    () => getMixedString(selectedObjects, (o) => o.fontFamily ?? 'Plus Jakarta Sans'),
    [selectedObjects]
  );

  // Live silent mutation while dragging a slider (zero history spam)
  const scrubObjects = (label: string, patchFn: (obj: VectorObject) => void) => {
    scrubDirtyRef.current = { label, active: true };
    onMutateDocSilent((draft) => {
      selectedIds.forEach((id) => {
        const obj = draft.objects[id];
        if (obj && !obj.locked) patchFn(obj);
      });
    });
  };

  // Single undo/history snapshot on pointerUp / change end
  const commitScrub = () => {
    if (!scrubDirtyRef.current.active) return;
    const label = scrubDirtyRef.current.label || 'Edit Properties';
    scrubDirtyRef.current = { label: '', active: false };
    onCommitDoc(() => {
      // Snapshot current live document state into undo history once
    }, label);
  };

  const applyImmediatePatch = (label: string, patchFn: (obj: VectorObject) => void) => {
    onCommitDoc((draft) => {
      selectedIds.forEach((id) => {
        const obj = draft.objects[id];
        if (obj && !obj.locked) patchFn(obj);
      });
    }, label);
  };

  const modeMeta = EDITING_MODES.find((m) => m.id === activeEditingMode) ?? EDITING_MODES[0];

  const renderSlotBadge = (
    <div className="flex items-center gap-1 pr-1.5 border-r border-[var(--vm-border-subtle)] shrink-0">
      <span className={`px-1.5 py-0.5 rounded-xs text-[10px] font-semibold uppercase tracking-wider border ${modeMeta.accentClass}`}>
        {modeMeta.shortLabel}
      </span>
      <span className="text-[10px] text-[var(--vm-text-muted)] hidden sm:inline whitespace-nowrap">
        {activeRule.label}
        {selectedObjects.length > 1 ? ` (${selectedObjects.length})` : ''}
      </span>
    </div>
  );

  // EMPTY CANVAS / ARTBOARD
  const renderEmptyRibbon = () => (
    <>
      <div className="flex items-center gap-1 shrink-0">
        <button type="button" onClick={() => onAction('file:doc-setup')} className={pillBtnCls} title="Document Setup (Alt+Ctrl+P)">
          <SlidersHorizontal className="w-3 h-3" /> Doc Setup
        </button>
        <select
          aria-label="Document Units"
          value={doc.units}
          onChange={(e) => {
            const units = e.target.value as UnitType;
            onCommitDoc((d) => {
              d.units = units;
            }, `Change Units to ${units}`);
          }}
          className="h-6 max-[900px]:h-8 px-1.5 rounded-xs bg-[var(--vm-bg-app)] border border-[var(--vm-border-subtle)] text-[11px] text-[var(--vm-text-primary)] outline-none"
        >
          <option value="px">px</option>
          <option value="pt">pt</option>
          <option value="mm">mm</option>
          <option value="in">in</option>
        </select>
        <button
          type="button"
          onClick={() => onAction('view:guides')}
          className={view.showGuides ? activePillCls : pillBtnCls}
          title="Toggle Guides (Ctrl+;)"
        >
          Guides
        </button>
      </div>
      <Divider />
      <div className="flex items-center gap-1 shrink-0">
        <select
          aria-label="Artboard Preset"
          value=""
          onChange={(e) => {
            const preset = ARTBOARD_QUICK_PRESETS.find((p) => p.label === e.target.value);
            if (!preset) return;
            onCommitDoc((d) => {
              const ab = d.artboards.find((a) => a.id === d.activeArtboardId);
              if (ab) {
                ab.width = preset.w;
                ab.height = preset.h;
              }
            }, `Resize Artboard (${preset.label})`);
            onStatus?.(`Artboard set to ${preset.label}`);
          }}
          className="h-6 max-[900px]:h-8 px-1.5 rounded-xs bg-[var(--vm-bg-app)] border border-[var(--vm-border-subtle)] text-[11px] text-[var(--vm-text-secondary)] outline-none"
        >
          <option value="">{`${Math.round(activeArtboard.width)}×${Math.round(activeArtboard.height)}`}</option>
          {ARTBOARD_QUICK_PRESETS.map((p) => (
            <option key={p.label} value={p.label}>
              {p.label}
            </option>
          ))}
        </select>
        <label className="flex items-center gap-1 text-[10px] text-[var(--vm-text-muted)] whitespace-nowrap">
          <span>Bleed</span>
          <input
            type="number"
            min={0}
            max={100}
            value={doc.bleed ?? 0}
            onChange={(e) => {
              const val = Math.max(0, Math.min(100, Number(e.target.value) || 0));
              onCommitDoc((d) => {
                d.bleed = val;
              }, 'Update Bleed');
            }}
            className="w-11 h-6 max-[900px]:h-8 px-1 rounded-xs bg-[var(--vm-bg-app)] border border-[var(--vm-border-subtle)] text-[11px] text-[var(--vm-text-primary)] outline-none"
          />
        </label>
        <button
          type="button"
          onClick={() => onAction('view:snap-grid')}
          className={view.snapToGrid ? activePillCls : pillBtnCls}
          title="Snap to Grid"
        >
          <Grid className="w-3 h-3" /> Grid Snap
        </button>
        <button
          type="button"
          onClick={() => onAction('file:templates')}
          className={`${pillBtnCls} max-[760px]:hidden`}
          title="New from Template"
        >
          <Sparkles className="w-3 h-3" /> Templates
        </button>
      </div>
      <div className="flex-1 min-w-2" />
      <div className="flex items-center gap-1 shrink-0">
        <button
          type="button"
          onClick={() => onAction('view:fit')}
          className={pillBtnCls}
          title="Fit Artboard (Ctrl+0)"
        >
          {Math.round(view.zoom * 100)}%
        </button>
        <select
          aria-label="Workspace Switcher"
          value={activeEditingMode}
          onChange={(e) => onChangeEditingMode(e.target.value as EditingMode)}
          className="h-6 max-[900px]:h-8 px-1.5 rounded-xs bg-[var(--vm-bg-app)] border border-[var(--vm-border-subtle)] text-[11px] text-[var(--vm-text-primary)] outline-none"
        >
          {EDITING_MODES.map((m) => (
            <option key={m.id} value={m.id}>
              {m.shortLabel} Mode
            </option>
          ))}
        </select>
      </div>
    </>
  );

  // VECTOR + PATH / SHAPE
  const renderVectorSingleRibbon = () => {
    const first = selectedObjects[0];
    const cornerVal = first?.rx ?? 0;
    return (
      <>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              if (typeof window !== 'undefined' && window.innerWidth < 640) setColorSheetOpen(true);
              else onOpenPanel?.('color');
            }}
            className={pillBtnCls}
            title="Fill Color"
          >
            <span
              className={`w-3.5 h-3.5 rounded-xs border ${
                mixedFill.mixed ? 'border-dashed border-amber-400 bg-transparent' : 'border-[var(--vm-border)]'
              }`}
              style={mixedFill.mixed ? undefined : { backgroundColor: mixedFill.value ?? '#ffffff' }}
            />
            <span>{mixedFill.mixed ? 'Mixed' : 'Fill'}</span>
          </button>
          <label className="flex items-center gap-1 text-[10px] text-[var(--vm-text-muted)] shrink-0">
            <span>Stroke</span>
            <input
              type="range"
              min={0}
              max={32}
              step={0.5}
              value={mixedStrokeWidth.mixed ? 1 : mixedStrokeWidth.value ?? 0}
              onChange={(e) => {
                const v = Number(e.target.value);
                scrubObjects('Stroke Width', (obj) => {
                  obj.stroke.width = v;
                  obj.stroke.type = v > 0 ? 'solid' : 'none';
                });
              }}
              onPointerUp={commitScrub}
              onBlur={commitScrub}
              onKeyUp={commitScrub}
              className="w-16 max-[900px]:w-20 accent-sky-400"
            />
            <span className="w-8 tabular-nums text-[var(--vm-text-secondary)]">
              {mixedStrokeWidth.mixed ? 'Mix' : `${mixedStrokeWidth.value ?? 0}`}
            </span>
          </label>
        </div>
        <Divider />
        <div className="flex items-center gap-1.5 shrink-0">
          <label className="flex items-center gap-1 text-[10px] text-[var(--vm-text-muted)] shrink-0">
            <span>Opacity</span>
            <input
              type="range"
              min={0}
              max={100}
              value={mixedOpacity.mixed ? 100 : mixedOpacity.value ?? 100}
              onChange={(e) => {
                const op = Math.max(0, Math.min(1, Number(e.target.value) / 100));
                scrubObjects('Opacity', (obj) => {
                  obj.opacity = op;
                });
              }}
              onPointerUp={commitScrub}
              onBlur={commitScrub}
              onKeyUp={commitScrub}
              className="w-14 accent-sky-400"
            />
            <span className="w-8 tabular-nums text-[var(--vm-text-secondary)]">
              {mixedOpacity.mixed ? 'Mix' : `${mixedOpacity.value ?? 100}%`}
            </span>
          </label>
          {first && (first.type === 'rect' || first.type === 'path') && (
            <label className="flex items-center gap-1 text-[10px] text-[var(--vm-text-muted)] max-[760px]:hidden">
              <span>R</span>
              <input
                type="number"
                min={0}
                max={200}
                value={Math.round(cornerVal)}
                onChange={(e) => {
                  const r = Math.max(0, Number(e.target.value) || 0);
                  applyImmediatePatch('Corner Radius', (obj) => {
                    obj.rx = r;
                    obj.ry = r;
                  });
                }}
                className="w-11 h-6 px-1 rounded-xs bg-[var(--vm-bg-app)] border border-[var(--vm-border-subtle)] text-[11px] text-[var(--vm-text-primary)] outline-none"
              />
            </label>
          )}
          <div className="flex items-center gap-0.5 max-[1080px]:hidden">
            <button type="button" onClick={() => onAction('obj:join')} className={pillBtnCls} title="Join Paths (Ctrl+J)">Join</button>
            <button type="button" onClick={() => onAction('obj:offset-pos')} className={pillBtnCls} title="Offset Path">Offset</button>
            <button type="button" onClick={() => onAction('obj:simplify')} className={pillBtnCls} title="Simplify Path">Simplify</button>
            <button type="button" onClick={() => onAction('obj:outline-stroke')} className={pillBtnCls} title="Outline Stroke">Outline</button>
          </div>
        </div>
        <div className="flex-1 min-w-2" />
        <div className="flex items-center gap-1 shrink-0 relative">
          <button
            type="button"
            onClick={() => setPathfinderOpen((v) => !v)}
            className={pathfinderOpen ? activePillCls : pillBtnCls}
            title="Pathfinder Popover"
          >
            <Combine className="w-3 h-3" /> Pathfinder <ChevronDown className="w-2.5 h-2.5" />
          </button>
          {pathfinderOpen && (
            <div
              onMouseLeave={() => setPathfinderOpen(false)}
              className="absolute right-0 top-7 z-50 p-1.5 rounded-md bg-[var(--vm-bg-panel)] border border-[var(--vm-border)] shadow-xl flex items-center gap-1"
            >
              <button type="button" onClick={() => { onAction('pf:unite'); setPathfinderOpen(false); }} className={iconBtnCls} title="Unite"><Combine className="w-3.5 h-3.5" /></button>
              <button type="button" onClick={() => { onAction('pf:subtract'); setPathfinderOpen(false); }} className={iconBtnCls} title="Minus Front"><SquaresSubtract className="w-3.5 h-3.5" /></button>
              <button type="button" onClick={() => { onAction('pf:intersect'); setPathfinderOpen(false); }} className={iconBtnCls} title="Intersect"><SquaresIntersect className="w-3.5 h-3.5" /></button>
              <button type="button" onClick={() => { onAction('pf:exclude'); setPathfinderOpen(false); }} className={iconBtnCls} title="Exclude"><SquaresExclude className="w-3.5 h-3.5" /></button>
            </div>
          )}
          <button type="button" onClick={() => onAction('obj:expand')} className={pillBtnCls} title="Expand to Paths">
            <Expand className="w-3 h-3" /> Expand
          </button>
          <button type="button" onClick={() => onAction('obj:clip')} className={`${pillBtnCls} max-[860px]:hidden`} title="Make Clipping Mask">
            <Scissors className="w-3 h-3" /> Mask
          </button>
        </div>
      </>
    );
  };

  // VECTOR + MULTI-SELECT
  const renderMultiSelectRibbon = () => (
    <>
      <div className="flex items-center gap-0.5 shrink-0">
        <button type="button" onClick={() => onAlign('left', false)} className={iconBtnCls} title="Align Left"><AlignStartHorizontal className="w-3.5 h-3.5" /></button>
        <button type="button" onClick={() => onAlign('center', false)} className={iconBtnCls} title="Align Center"><AlignCenterHorizontal className="w-3.5 h-3.5" /></button>
        <button type="button" onClick={() => onAlign('right', false)} className={iconBtnCls} title="Align Right"><AlignEndHorizontal className="w-3.5 h-3.5" /></button>
        <button type="button" onClick={() => onAlign('top', false)} className={iconBtnCls} title="Align Top"><AlignStartVertical className="w-3.5 h-3.5" /></button>
        <button type="button" onClick={() => onAlign('middle', false)} className={iconBtnCls} title="Align Middle"><AlignCenterVertical className="w-3.5 h-3.5" /></button>
        <button type="button" onClick={() => onAlign('bottom', false)} className={iconBtnCls} title="Align Bottom"><AlignEndVertical className="w-3.5 h-3.5" /></button>
        <Divider />
        <button type="button" onClick={() => onDistribute('horizontal')} className={pillBtnCls} title="Distribute Horizontally">Dist H</button>
        <button type="button" onClick={() => onDistribute('vertical')} className={pillBtnCls} title="Distribute Vertically">Dist V</button>
      </div>
      <Divider />
      <div className="flex items-center gap-1 shrink-0">
        <button type="button" onClick={() => onAction('pf:unite')} className={pillBtnCls} title="Boolean Union"><Combine className="w-3 h-3" /> Union</button>
        <button type="button" onClick={() => onAction('pf:subtract')} className={pillBtnCls} title="Subtract"><SquaresSubtract className="w-3 h-3" /> Subtract</button>
        <button type="button" onClick={() => onAction('pf:intersect')} className={`${pillBtnCls} max-[860px]:hidden`} title="Intersect"><SquaresIntersect className="w-3 h-3" /> Intersect</button>
        <button type="button" onClick={() => onAction('obj:group')} className={pillBtnCls} title="Group (Ctrl+G)"><Group className="w-3 h-3" /> Group</button>
        <button type="button" onClick={() => onAction('obj:ungroup')} className={`${pillBtnCls} max-[920px]:hidden`} title="Ungroup (Ctrl+Shift+G)"><Ungroup className="w-3 h-3" /> Ungroup</button>
      </div>
      <div className="flex-1 min-w-2" />
      <div className="flex items-center gap-1 shrink-0">
        <button type="button" onClick={() => onAction('obj:transform-again')} className={`${pillBtnCls} max-[760px]:hidden`} title="Transform Again (Ctrl+D)">
          Transform Again
        </button>
        <button type="button" onClick={() => onAction('obj:toggle-lock')} className={pillBtnCls} title="Lock Selection (Ctrl+2)">
          <Lock className="w-3 h-3" /> Lock
        </button>
      </div>
    </>
  );

  // TEXT / TYPOGRAPHY MODE
  const renderTextRibbon = () => {
    const first = selectedObjects[0];
    const isBold = Number(first?.fontWeight ?? 400) >= 600;
    const isItalic = first?.fontStyle === 'italic';
    const isUnderline = first?.textDecoration === 'underline';
    return (
      <>
        <div className="flex items-center gap-1 shrink-0">
          <select
            aria-label="Font Family"
            disabled={selectedObjects.length === 0}
            value={mixedFontFamily.mixed ? '' : mixedFontFamily.value ?? 'Plus Jakarta Sans'}
            onChange={(e) => {
              const fam = e.target.value;
              if (!fam) return;
              applyImmediatePatch('Font Family', (obj) => {
                obj.fontFamily = fam;
              });
            }}
            className="h-6 max-[900px]:h-8 max-w-[135px] px-1.5 rounded-xs bg-[var(--vm-bg-app)] border border-[var(--vm-border-subtle)] text-[11px] text-[var(--vm-text-primary)] outline-none"
          >
            {mixedFontFamily.mixed && <option value="">Mixed Fonts</option>}
            {AVAILABLE_FONTS.map((f) => (
              <option key={f} value={f}>{f}</option>
            ))}
          </select>
          <input
            type="number"
            aria-label="Font Size"
            min={6}
            max={400}
            disabled={selectedObjects.length === 0}
            placeholder={mixedFontSize.mixed ? 'Mix' : undefined}
            value={mixedFontSize.mixed ? '' : Math.round(mixedFontSize.value ?? 24)}
            onChange={(e) => {
              const sz = Math.max(6, Math.min(400, Number(e.target.value) || 12));
              applyImmediatePatch('Font Size', (obj) => {
                obj.fontSize = sz;
              });
            }}
            className="w-12 h-6 max-[900px]:h-8 px-1 rounded-xs bg-[var(--vm-bg-app)] border border-[var(--vm-border-subtle)] text-[11px] text-[var(--vm-text-primary)] outline-none"
          />
          <button type="button" onClick={() => onAction('type:bold')} className={isBold ? activePillCls : iconBtnCls} title="Bold"><Bold className="w-3 h-3" /></button>
          <button type="button" onClick={() => onAction('type:italic')} className={isItalic ? activePillCls : iconBtnCls} title="Italic"><Italic className="w-3 h-3" /></button>
          <button type="button" onClick={() => onAction('type:underline')} className={isUnderline ? activePillCls : iconBtnCls} title="Underline"><Underline className="w-3 h-3" /></button>
        </div>
        <Divider />
        <div className="flex items-center gap-1 shrink-0">
          <label className="flex items-center gap-1 text-[10px] text-[var(--vm-text-muted)] shrink-0">
            <span>Track</span>
            <input
              type="range"
              min={-10}
              max={40}
              step={0.5}
              disabled={selectedObjects.length === 0}
              value={mixedTracking.mixed ? 0 : mixedTracking.value ?? 0}
              onChange={(e) => {
                const v = Number(e.target.value);
                scrubObjects('Letter Spacing', (obj) => {
                  obj.letterSpacing = v;
                });
              }}
              onPointerUp={commitScrub}
              onBlur={commitScrub}
              onKeyUp={commitScrub}
              className="w-14 accent-amber-400"
            />
            <span className="w-7 tabular-nums text-[var(--vm-text-secondary)]">
              {mixedTracking.mixed ? 'Mix' : `${mixedTracking.value ?? 0}`}
            </span>
          </label>
          <button type="button" onClick={() => onAction('type:align-left')} className={iconBtnCls} title="Align Left"><AlignLeft className="w-3 h-3" /></button>
          <button type="button" onClick={() => onAction('type:align-center')} className={iconBtnCls} title="Align Center"><AlignCenter className="w-3 h-3" /></button>
          <button type="button" onClick={() => onAction('type:align-right')} className={iconBtnCls} title="Align Right"><AlignRight className="w-3 h-3" /></button>
        </div>
        <div className="flex-1 min-w-2" />
        <div className="flex items-center gap-1 shrink-0">
          <button type="button" onClick={() => onAction('type:create-outlines')} className={pillBtnCls} title="Create Outlines (Ctrl+Shift+O)">
            <Spline className="w-3 h-3" /> Outlines
          </button>
          <button type="button" onClick={() => onAction('type:area-options')} className={`${pillBtnCls} max-[860px]:hidden`} title="Area Type Options">
            Area
          </button>
          <button type="button" onClick={() => onOpenPanel?.('character')} className={pillBtnCls} title="Character Panel">
            <Type className="w-3 h-3" /> Character
          </button>
        </div>
      </>
    );
  };

  // PIXEL / IMAGE TRACE MODE
  const renderTraceRibbon = () => (
    <>
      <div className="flex items-center gap-1.5 shrink-0">
        <select
          aria-label="Trace Preset"
          value={traceState.preset}
          onChange={(e) => setTraceState((s) => ({ ...s, preset: e.target.value as TraceRibbonState['preset'] }))}
          className="h-6 max-[900px]:h-8 px-1.5 rounded-xs bg-[var(--vm-bg-app)] border border-[var(--vm-border-subtle)] text-[11px] text-[var(--vm-text-primary)] outline-none"
        >
          <option value="bw-logo">B&amp;W Logo</option>
          <option value="color-6">Color (6)</option>
          <option value="line-art">Sketch / Line Art</option>
        </select>
        <label className="flex items-center gap-1 text-[10px] text-[var(--vm-text-muted)]">
          <span>Thresh</span>
          <input
            type="range"
            min={20}
            max={235}
            value={traceState.threshold}
            onChange={(e) => setTraceState((s) => ({ ...s, threshold: Number(e.target.value) }))}
            className="w-16 accent-emerald-400"
          />
          <span className="w-6 tabular-nums">{traceState.threshold}</span>
        </label>
      </div>
      <Divider />
      <div className="flex items-center gap-1.5 shrink-0 max-[860px]:hidden">
        <label className="flex items-center gap-1 text-[10px] text-[var(--vm-text-muted)]">
          <span>Paths</span>
          <input
            type="range"
            min={10}
            max={100}
            value={traceState.paths}
            onChange={(e) => setTraceState((s) => ({ ...s, paths: Number(e.target.value) }))}
            className="w-12 accent-emerald-400"
          />
        </label>
        <label className="flex items-center gap-1 text-[10px] text-[var(--vm-text-muted)]">
          <span>Corners</span>
          <input
            type="range"
            min={0}
            max={100}
            value={traceState.corners}
            onChange={(e) => setTraceState((s) => ({ ...s, corners: Number(e.target.value) }))}
            className="w-12 accent-emerald-400"
          />
        </label>
        <label className="flex items-center gap-1 text-[10px] text-[var(--vm-text-muted)]">
          <span>Noise</span>
          <input
            type="range"
            min={1}
            max={100}
            value={traceState.noise}
            onChange={(e) => setTraceState((s) => ({ ...s, noise: Number(e.target.value) }))}
            className="w-12 accent-emerald-400"
          />
        </label>
        <button
          type="button"
          onClick={() => setTraceState((s) => ({ ...s, ignoreWhite: !s.ignoreWhite }))}
          className={traceState.ignoreWhite ? activePillCls : pillBtnCls}
        >
          {traceState.ignoreWhite && <Check className="w-2.5 h-2.5" />} Ignore White
        </button>
      </div>
      <div className="flex-1 min-w-2" />
      <div className="flex items-center gap-1 shrink-0">
        <button
          type="button"
          onClick={() => onTraceRaster?.(traceState)}
          className="h-6 max-[900px]:h-8 px-2.5 rounded-xs bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-medium flex items-center gap-1 shrink-0"
          title="Trace Selected Raster Image"
        >
          <Wand2 className="w-3 h-3" /> Trace
        </button>
        <button
          type="button"
          onClick={() => onAction('obj:expand')}
          className={pillBtnCls}
          title="Expand to Vector"
        >
          Expand
        </button>
        <button
          type="button"
          onClick={() => onAction('tool:crop')}
          className={`${pillBtnCls} max-[760px]:hidden`}
          title="Crop Image"
        >
          <Crop className="w-3 h-3" /> Crop
        </button>
      </div>
    </>
  );

  // LAYOUT & ARTBOARDS MODE
  const renderLayoutRibbon = () => (
    <>
      <div className="flex items-center gap-1 shrink-0">
        <button type="button" onClick={() => onAddArtboard?.()} className={pillBtnCls} title="Add Artboard">
          <Plus className="w-3 h-3" /> Artboard
        </button>
        <button
          type="button"
          disabled={doc.artboards.length <= 1}
          onClick={() => onDeleteArtboard?.()}
          className={pillBtnCls}
          title="Delete Active Artboard"
        >
          <Trash2 className="w-3 h-3" /> Delete
        </button>
        <button type="button" onClick={() => onFitArtboard?.()} className={pillBtnCls} title="Fit Active Artboard">
          Fit
        </button>
      </div>
      <Divider />
      <div className="flex items-center gap-1.5 shrink-0">
        <label className="flex items-center gap-1 text-[10px] text-[var(--vm-text-muted)]">
          <span>Margin</span>
          <input
            type="number"
            min={0}
            max={200}
            value={layoutState.margins}
            onChange={(e) => setLayoutState((s) => ({ ...s, margins: Math.max(0, Number(e.target.value) || 0) }))}
            className="w-11 h-6 max-[900px]:h-8 px-1 rounded-xs bg-[var(--vm-bg-app)] border border-[var(--vm-border-subtle)] text-[11px] text-[var(--vm-text-primary)] outline-none"
          />
        </label>
        <label className="flex items-center gap-1 text-[10px] text-[var(--vm-text-muted)]">
          <span>Cols</span>
          <input
            type="number"
            min={1}
            max={24}
            value={layoutState.columns}
            onChange={(e) => setLayoutState((s) => ({ ...s, columns: Math.max(1, Math.min(24, Number(e.target.value) || 1)) }))}
            className="w-10 h-6 max-[900px]:h-8 px-1 rounded-xs bg-[var(--vm-bg-app)] border border-[var(--vm-border-subtle)] text-[11px] text-[var(--vm-text-primary)] outline-none"
          />
        </label>
        <button
          type="button"
          onClick={() => {
            setLayoutState((s) => ({ ...s, snapToGuides: !s.snapToGuides }));
            setView((v) => ({ ...v, snapToGuides: !v.snapToGuides }));
          }}
          className={view.snapToGuides ? activePillCls : pillBtnCls}
        >
          Snap Guides
        </button>
      </div>
      <div className="flex-1 min-w-2" />
      <div className="flex items-center gap-1 shrink-0">
        <button
          type="button"
          onClick={() => onAction('view:rulers')}
          className={view.showRulers ? activePillCls : pillBtnCls}
          title="Toggle Rulers (Ctrl+R)"
        >
          <Ruler className="w-3 h-3" /> Rulers
        </button>
        <button type="button" onClick={() => onAction('file:export')} className={pillBtnCls} title="Export Layout">
          <LayoutGrid className="w-3 h-3" /> Export
        </button>
      </div>
    </>
  );

  // EXPORT PREP MODE
  const renderExportRibbon = () => (
    <>
      <div className="flex items-center gap-1 shrink-0">
        {(['svg', 'png', 'webp', 'pdf'] as const).map((fmt) => (
          <button
            key={fmt}
            type="button"
            onClick={() => setExportState((s) => ({ ...s, format: fmt }))}
            className={exportState.format === fmt ? activePillCls : pillBtnCls}
          >
            {fmt.toUpperCase()}
          </button>
        ))}
      </div>
      <Divider />
      <div className="flex items-center gap-1 shrink-0">
        {([1, 2, 3] as const).map((sc) => (
          <button
            key={sc}
            type="button"
            onClick={() => setExportState((s) => ({ ...s, scale: sc }))}
            className={exportState.scale === sc ? activePillCls : pillBtnCls}
          >
            {sc}x
          </button>
        ))}
        <button
          type="button"
          onClick={() => setExportState((s) => ({ ...s, trimBleed: !s.trimBleed }))}
          className={exportState.trimBleed ? activePillCls : pillBtnCls}
        >
          {exportState.trimBleed && <Check className="w-2.5 h-2.5" />} Trim/Bleed
        </button>
      </div>
      <div className="flex-1 min-w-2" />
      <div className="flex items-center gap-1 shrink-0">
        <button
          type="button"
          onClick={() =>
            onQuickExport?.({
              ...exportState,
              scope: selectedObjects.length > 0 ? 'selection' : 'artboard',
              cleanSvg: exportState.format === 'svg',
            })
          }
          className="h-6 max-[900px]:h-8 px-2.5 rounded-xs bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-medium flex items-center gap-1 shrink-0"
        >
          <Download className="w-3 h-3" /> Export {selectedObjects.length > 0 ? 'Selected' : 'Artboard'}
        </button>
        <button
          type="button"
          onClick={() => onAction('file:export-screens')}
          className={pillBtnCls}
        >
          <Layers className="w-3 h-3" /> Batch Queue
        </button>
      </div>
    </>
  );

  const renderBody = () => {
    if (activeEditingMode === 'layout') return renderLayoutRibbon();
    if (activeEditingMode === 'export_prep') return renderExportRibbon();
    if (activeEditingMode === 'pixel_trace' || selectionCat === 'raster') return renderTraceRibbon();
    if (activeEditingMode === 'text' || selectionCat === 'text') return renderTextRibbon();
    if (selectionCat === 'multi') return renderMultiSelectRibbon();
    if (selectionCat === 'vector') return renderVectorSingleRibbon();
    return renderEmptyRibbon();
  };

  return (
    <>
      <div
        aria-hidden={collapsed}
        data-ribbon-mode={activeEditingMode}
        data-selection-category={selectionCat}
        className={`grid vm-spring-ribbon ${
          collapsed ? 'grid-rows-[0fr] opacity-0 pointer-events-none' : 'grid-rows-[1fr] opacity-100'
        }`}
      >
        <div className="overflow-hidden">
          <div
            style={{ minHeight: CONTROL_BAR_CONFIG.contextRibbon.heightPx }}
            className="px-2 max-[900px]:h-10 bg-[var(--vm-bg-app)] border-b border-[var(--vm-border)] flex items-center gap-1.5 overflow-x-auto text-[11px] select-none"
          >
            {renderSlotBadge}
            {renderBody()}
            {/* Overflow Priority Popover Trigger (`...`) */}
            <div className="relative shrink-0 ml-0.5">
              <button
                type="button"
                onClick={() => setOverflowOpen((v) => !v)}
                className={overflowOpen ? activePillCls : iconBtnCls}
                title={`More Actions (Priority: ${OVERFLOW_PRIORITY.join(' → ')})`}
                aria-label="More Context Ribbon Actions"
              >
                <MoreHorizontal className="w-3.5 h-3.5" />
              </button>
              {overflowOpen && (
                <div
                  onMouseLeave={() => setOverflowOpen(false)}
                  className="fixed right-2 mt-1 z-50 w-52 p-1.5 rounded-md bg-[var(--vm-bg-panel)] border border-[var(--vm-border)] shadow-2xl space-y-0.5 text-[11px]"
                >
                  <div className="px-2 py-1 text-[9px] uppercase tracking-wider text-[var(--vm-text-muted)] font-semibold">
                    Quick Utilities
                  </div>
                  <button type="button" onClick={() => { onOpenPanel?.('transform'); setOverflowOpen(false); }} className="w-full text-left px-2 py-1.5 rounded hover:bg-[var(--vm-bg-elevated)] text-[var(--vm-text-primary)]">Transform Panel</button>
                  <button type="button" onClick={() => { onOpenPanel?.('align'); setOverflowOpen(false); }} className="w-full text-left px-2 py-1.5 rounded hover:bg-[var(--vm-bg-elevated)] text-[var(--vm-text-primary)]">Align &amp; Distribute</button>
                  <button type="button" onClick={() => { onOpenPanel?.('appearance'); setOverflowOpen(false); }} className="w-full text-left px-2 py-1.5 rounded hover:bg-[var(--vm-bg-elevated)] text-[var(--vm-text-primary)]">Appearance / Effects</button>
                  <div className="my-1 border-t border-[var(--vm-border-subtle)]" />
                  <button type="button" onClick={() => { onAction('obj:offset-pos'); setOverflowOpen(false); }} className="w-full text-left px-2 py-1.5 rounded hover:bg-[var(--vm-bg-elevated)] text-[var(--vm-text-secondary)]">Offset Path</button>
                  <button type="button" onClick={() => { onAction('obj:simplify'); setOverflowOpen(false); }} className="w-full text-left px-2 py-1.5 rounded hover:bg-[var(--vm-bg-elevated)] text-[var(--vm-text-secondary)]">Simplify Path</button>
                  <button type="button" onClick={() => { onAction('obj:outline-stroke'); setOverflowOpen(false); }} className="w-full text-left px-2 py-1.5 rounded hover:bg-[var(--vm-bg-elevated)] text-[var(--vm-text-secondary)]">Outline Stroke</button>
                  <div className="my-1 border-t border-[var(--vm-border-subtle)]" />
                  <button type="button" onClick={() => { onToggleCollapse(); setOverflowOpen(false); }} className="w-full text-left px-2 py-1.5 rounded hover:bg-[var(--vm-bg-elevated)] text-[var(--vm-text-muted)] flex items-center gap-1.5">
                    <Minus className="w-3 h-3" /> Hide Context Ribbon
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Mobile (<640px) Bottom Sheet for Color Picker Ergonomics */}
      {colorSheetOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-end sm:hidden" onClick={() => setColorSheetOpen(false)}>
          <div
            className="w-full rounded-t-xl bg-[var(--vm-bg-panel)] border-t border-[var(--vm-border)] p-4 space-y-3 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[var(--vm-text-primary)]">
                Fill Color {mixedFill.mixed ? '(Mixed)' : ''}
              </span>
              <button type="button" onClick={() => setColorSheetOpen(false)} className={iconBtnCls}>
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-6 gap-2">
              {doc.swatches.slice(0, 18).map((sw) => (
                <button
                  key={sw.id}
                  type="button"
                  onClick={() => {
                    applyImmediatePatch('Apply Fill Swatch', (obj) => {
                      obj.fill = { ...obj.fill, type: 'solid', color: sw.color };
                    });
                    setColorSheetOpen(false);
                  }}
                  title={sw.name}
                  className="h-9 rounded-md border border-[var(--vm-border)] shadow-sm"
                  style={{ backgroundColor: sw.color }}
                />
              ))}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
