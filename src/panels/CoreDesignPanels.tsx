import React, { useEffect, useState } from 'react';
import {
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignStartHorizontal,
  AlignStartVertical,
  ArrowLeftRight,
  ChevronDown,
  ChevronUp,
  Copy,
  Crosshair,
  Eye,
  EyeOff,
  FolderPlus,
  Grid,
  LayoutGrid,
  List,
  Lock,
  Plus,
  Scissors,
  Trash2,
  Unlock,
  Upload,
  Download,
} from 'lucide-react';
import { parseVmaseOrPaletteJson, serializeVmase } from '../engine/vmPackage';
import { saveLocalFileWithDialog } from '../storage/localFileSaver';
import { createMeshGridNodes, subdivideMeshGrid } from '../engine/advancedToolsEngine';
import { VECTOR_BRUSH_PRESETS } from '../engine/brushEngine';
import { PathfinderOp } from '../engine/booleanOps';
import {
  cmykToHex,
  ColorHarmonyScheme,
  evaluateWcagContrast,
  generateColorHarmony,
  getPrintInkCoverage,
  hexToCmyk,
  hexToHsl,
  hexToRgb,
  hslToHex,
  normalizeHex,
  parseCssColorToHex,
  rgbToHex,
} from '../engine/colorEngine';
import { AlignMode, DistributeMode, createVectorObject } from '../engine/documentFactory';
import { traceImageObjectToVectors, ImageTraceMode } from '../engine/imageTraceEngine';
import { BUILTIN_PATTERNS, renderPatternDefToSvg } from '../engine/patternEngine';
import {
  applyCornerRadiusToPath,
  nextId,
  normalizePathToOrigin,
  shapeToPathData,
  WIDTH_PROFILE_PRESETS,
} from '../engine/pathEngine';
import { AnchorPoint, Artboard, GradientDef, StrokeAlignMode, ToolId, VectorDocument, VectorObject, ViewSettings } from '../engine/types';
import {
  CORNER_RADIUS_PRESETS,
  GRADIENT_PRESETS,
  OBJECT_STYLE_PRESETS,
  STROKE_PRESETS,
} from '../presets/presetsData';
import { ComponentEditControls } from '../components/ComponentEditControls';
import { formatMixedNumeric, resolveMixedValue } from '../app/multiSelectValues';

interface SharedPanelProps {
  doc: VectorDocument;
  activeArtboard: Artboard;
  selectedObjects: VectorObject[];
  selectedIds: string[];
  setSelectedIds: (ids: string[]) => void;
  onCommitDoc: (updater: (draft: VectorDocument) => void, label?: string) => void;
  onUpdateSelected: (patch: Partial<VectorObject> | ((o: VectorObject) => Partial<VectorObject>), label?: string) => void;
  onAlign: (mode: AlignMode, toArtboard: boolean, keyObjectId?: string | null) => void;
  onDistribute: (mode: DistributeMode, spacingPx?: number | null, keyObjectId?: string | null) => void;
  onPathfinder: (op: PathfinderOp) => void;
  onApplyGradient: (g: GradientDef) => void;
  onAddLayer: () => void;
  onDeleteLayer: (id: string) => void;
  onDuplicateLayer: (id: string) => void;
  onAddObjects?: (items: VectorObject[], selectNew?: boolean, label?: string) => void;
  onApplyLiveCompound?: (op: 'unite' | 'subtract' | 'intersect' | 'exclude') => void;
  onStatus?: (msg: string) => void;
  defaultFillColor?: string;
  defaultStrokeColor?: string;
  defaultFillNone?: boolean;
  defaultStrokeNone?: boolean;
  activeSwatchTarget?: 'fill' | 'stroke';
  onChangeSwatchTarget?: (t: 'fill' | 'stroke') => void;
  onSwapDefaultColors?: () => void;
  onChangeDefaultFill?: (hex: string | null) => void;
  onChangeDefaultStroke?: (hex: string | null) => void;
  onOffsetPath?: (offsetPx: number) => void;
  onOutlineStroke?: () => void;
  onSimplifyPath?: (tolerance?: number) => void;
  onUpdateBlendSteps?: (sourceAId: string, sourceBId: string, steps: number) => void;
  onOpenRecolor?: () => void;
  onCreatePattern?: () => void;
  onUpdateGlobalSwatch?: (swatchId: string, nextHex: string) => void;
  onJoinPaths?: () => void;
  onAverageAnchors?: () => void;
  onAddAnchorPoints?: () => void;
  onSplitIntoGrid?: (rows?: number, cols?: number) => void;
  onExpandAppearance?: () => void;
  onConvertLivePaint?: (gapSize?: 'small' | 'medium' | 'large') => void;
  activeTool?: ToolId;
  selectedAnchor?: { objId: string; pointIndex: number } | null;
  setSelectedAnchor?: (a: { objId: string; pointIndex: number } | null) => void;
  selectedAnchors?: Array<{ objId: string; pointIndex: number }>;
  setSelectedAnchors?: (list: Array<{ objId: string; pointIndex: number }>) => void;
  onUpdateSelectedVertex?: (
    objId: string,
    pointIndex: number,
    patch: {
      worldX?: number;
      worldY?: number;
      pointType?: AnchorPoint['pointType'];
      inHandle?: { dx: number; dy: number } | null;
      outHandle?: { dx: number; dy: number } | null;
      retractHandles?: boolean;
    }
  ) => void;
  onSetAnchorsPointType?: (targetType: AnchorPoint['pointType'], retractHandles?: boolean) => void;
  onDeleteSelectedAnchors?: () => void;
  onAlignSelectedAnchors?: (
    mode:
      | 'left'
      | 'center'
      | 'right'
      | 'top'
      | 'middle'
      | 'bottom'
      | 'average-h'
      | 'average-v'
      | 'average-both'
      | 'distribute-h'
      | 'distribute-v'
  ) => void;
  onTransformPathTopology?: (op: 'reverse' | 'toggle-closed' | 'set-start' | 'split-at-vertex') => void;
  onSelectAdjacentVertex?: (delta: -1 | 1) => void;
  onRoundAnchorCorners?: (objId: string, pointIndices: number[], radius: number) => void;
  onSmoothAnchorPoint?: (objId: string, pointIndices: number[], tension?: number) => void;
  onExpandToPaths?: () => void | Promise<void>;
  onUngroup?: () => void;
  onSelectShapeBuilder?: () => void;
  onMakeClippingMask?: () => void;
  view?: ViewSettings;
  setView?: React.Dispatch<React.SetStateAction<ViewSettings>>;
}

export const PropertiesPanel: React.FC<SharedPanelProps> = ({
  doc,
  activeArtboard,
  selectedObjects,
  onUpdateSelected,
  onAlign,
  onAddObjects,
  onStatus,
  activeTool,
  selectedAnchor,
  setSelectedAnchor,
  selectedAnchors = [],
  setSelectedAnchors,
  onUpdateSelectedVertex,
  onSetAnchorsPointType,
  onDeleteSelectedAnchors,
  onAlignSelectedAnchors,
  onTransformPathTopology,
  onSelectAdjacentVertex,
  onRoundAnchorCorners,
  onSmoothAnchorPoint,
  onPathfinder,
  onOutlineStroke,
  onOffsetPath,
  onSimplifyPath,
  onExpandToPaths,
  onUngroup,
  onSelectShapeBuilder,
  onApplyLiveCompound,
  view,
  setView,
}) => {
  const [tracing, setTracing] = useState(false);
  const [openGeneral, setOpenGeneral] = useState(true);
  const [openAids, setOpenAids] = useState(true);
  const [openStats, setOpenStats] = useState(true);
  const obj = selectedObjects[0];
  if (!obj) {
    const objectCount = Object.keys(doc.objects).length;
    const activeLayer = doc.layers.find((l) => l.id === doc.activeLayerId) ?? doc.layers[0];
    const gradientCount = Object.keys(doc.gradients ?? {}).length;
    const symbolCount = Object.keys(doc.symbols ?? {}).length;
    const textStyleCount = (doc.textStyles ?? []).length;
    return (
      <div className="p-2.5 text-xs space-y-2.5">
        <div className="vm-cad-card px-2.5 py-2 flex items-center justify-between gap-2 border border-[var(--vm-border)] rounded-md bg-[var(--vm-bg-elevated)]/60">
          <span className="font-semibold text-[var(--vm-text-primary)]">No Selection</span>
          <span className="text-[11px] font-mono-tabular text-[var(--vm-text-muted)]">
            {objectCount} {objectCount === 1 ? 'object' : 'objects'}
          </span>
        </div>

        <section className="vm-cad-card overflow-hidden border border-[var(--vm-border)] rounded-md bg-[var(--vm-bg-app)]">
          <button
            type="button"
            onClick={() => setOpenGeneral((v) => !v)}
            className="w-full px-2.5 py-1.5 flex items-center justify-between border-b border-[var(--vm-border)] text-[11px] font-semibold vm-cad-heading text-sky-400"
          >
            <span>General</span>
            {openGeneral ? (
              <ChevronUp className="w-3.5 h-3.5 text-[var(--vm-text-muted)]" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5 text-[var(--vm-text-muted)]" />
            )}
          </button>
          {openGeneral && (
            <dl className="divide-y divide-[var(--vm-border)]/80 text-[11px]">
              <div className="px-2.5 py-1.5 flex items-center justify-between gap-2">
                <dt className="text-[var(--vm-text-muted)] shrink-0">Active Layer</dt>
                <dd className="font-mono-tabular text-[var(--vm-text-primary)] truncate">
                  {activeLayer?.name ?? 'Layer 1'}
                </dd>
              </div>
              <div className="px-2.5 py-1.5 flex items-center justify-between gap-2">
                <dt className="text-[var(--vm-text-muted)] shrink-0">Color Mode</dt>
                <dd className="font-mono-tabular uppercase text-[var(--vm-text-primary)]">{doc.colorMode}</dd>
              </div>
              <div className="px-2.5 py-1.5 flex items-center justify-between gap-2">
                <dt className="text-[var(--vm-text-muted)] shrink-0">Units</dt>
                <dd className="font-mono-tabular text-[var(--vm-text-primary)]">
                  {doc.units} ({doc.resolution} ppi)
                </dd>
              </div>
              <div className="px-2.5 py-1.5 flex items-center justify-between gap-2">
                <dt className="text-[var(--vm-text-muted)] shrink-0">Canvas Size</dt>
                <dd className="font-mono-tabular text-[var(--vm-text-primary)]">
                  {Math.round(activeArtboard.width)} × {Math.round(activeArtboard.height)}
                </dd>
              </div>
              <div className="px-2.5 py-1.5 flex items-center justify-between gap-2">
                <dt className="text-[var(--vm-text-muted)] shrink-0">Grid Size</dt>
                <dd className="font-mono-tabular text-[var(--vm-text-primary)]">{doc.gridSize} px</dd>
              </div>
              <div className="px-2.5 py-1.5 flex items-center justify-between gap-2">
                <dt className="text-[var(--vm-text-muted)] shrink-0">File</dt>
                <dd className="font-mono-tabular text-[var(--vm-text-primary)] truncate max-w-[140px]">
                  {doc.name}
                </dd>
              </div>
            </dl>
          )}
        </section>

        {view && setView && (
          <section className="vm-cad-card overflow-hidden border border-[var(--vm-border)] rounded-md bg-[var(--vm-bg-app)]">
            <button
              type="button"
              onClick={() => setOpenAids((v) => !v)}
              className="w-full px-2.5 py-1.5 flex items-center justify-between border-b border-[var(--vm-border)] text-[11px] font-semibold vm-cad-heading text-sky-400"
            >
              <span>Drafting Aids</span>
              {openAids ? (
                <ChevronUp className="w-3.5 h-3.5 text-[var(--vm-text-muted)]" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5 text-[var(--vm-text-muted)]" />
              )}
            </button>
            {openAids && (
              <dl className="divide-y divide-[var(--vm-border)]/80 text-[11px]">
                <div className="px-2.5 py-1.5 flex items-center justify-between gap-2">
                  <dt className="text-[var(--vm-text-muted)] shrink-0">Grid / Snap</dt>
                  <dd className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setView((v) => ({ ...v, showGrid: !v.showGrid }))}
                      className={`px-2 py-0.5 rounded border text-[10.5px] font-medium transition-colors ${
                        view.showGrid
                          ? 'bg-sky-500/20 border-sky-400 text-sky-300 dark:bg-[#0d2b51] dark:border-[#38bdf8] dark:text-[#e6edf6]'
                          : 'bg-[var(--vm-bg-panel)] border-[var(--vm-border)] text-[var(--vm-text-muted)]'
                      }`}
                    >
                      Grid
                    </button>
                    <button
                      type="button"
                      onClick={() => setView((v) => ({ ...v, snapToGrid: !v.snapToGrid }))}
                      className={`px-2 py-0.5 rounded border text-[10.5px] font-medium transition-colors ${
                        view.snapToGrid
                          ? 'bg-sky-500/20 border-sky-400 text-sky-300 dark:bg-[#0d2b51] dark:border-[#38bdf8] dark:text-[#e6edf6]'
                          : 'bg-[var(--vm-bg-panel)] border-[var(--vm-border)] text-[var(--vm-text-muted)]'
                      }`}
                    >
                      Snap
                    </button>
                  </dd>
                </div>
                <div className="px-2.5 py-1.5 flex items-center justify-between gap-2">
                  <dt className="text-[var(--vm-text-muted)] shrink-0">Rulers / Guides</dt>
                  <dd className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setView((v) => ({ ...v, showRulers: !v.showRulers }))}
                      className={`px-2 py-0.5 rounded border text-[10.5px] font-medium transition-colors ${
                        view.showRulers
                          ? 'bg-sky-500/20 border-sky-400 text-sky-300 dark:bg-[#0d2b51] dark:border-[#38bdf8] dark:text-[#e6edf6]'
                          : 'bg-[var(--vm-bg-panel)] border-[var(--vm-border)] text-[var(--vm-text-muted)]'
                      }`}
                    >
                      Rulers
                    </button>
                    <button
                      type="button"
                      onClick={() => setView((v) => ({ ...v, showGuides: !v.showGuides }))}
                      className={`px-2 py-0.5 rounded border text-[10.5px] font-medium transition-colors ${
                        view.showGuides
                          ? 'bg-sky-500/20 border-sky-400 text-sky-300 dark:bg-[#0d2b51] dark:border-[#38bdf8] dark:text-[#e6edf6]'
                          : 'bg-[var(--vm-bg-panel)] border-[var(--vm-border)] text-[var(--vm-text-muted)]'
                      }`}
                    >
                      Guides
                    </button>
                  </dd>
                </div>
                <div className="px-2.5 py-1.5 flex items-center justify-between gap-2">
                  <dt className="text-[var(--vm-text-muted)] shrink-0">OSNAP / Polar</dt>
                  <dd className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() =>
                        setView((v) => ({
                          ...v,
                          snapToPoint: !v.snapToPoint,
                          snapToObject: !v.snapToPoint,
                        }))
                      }
                      className={`px-2 py-0.5 rounded border text-[10.5px] font-medium transition-colors ${
                        view.snapToPoint
                          ? 'bg-sky-500/20 border-sky-400 text-sky-300 dark:bg-[#0d2b51] dark:border-[#38bdf8] dark:text-[#e6edf6]'
                          : 'bg-[var(--vm-bg-panel)] border-[var(--vm-border)] text-[var(--vm-text-muted)]'
                      }`}
                    >
                      OSNAP
                    </button>
                    <button
                      type="button"
                      onClick={() => setView((v) => ({ ...v, polarEnabled: !(v.polarEnabled ?? true) }))}
                      className={`px-2 py-0.5 rounded border text-[10.5px] font-medium transition-colors ${
                        view.polarEnabled ?? true
                          ? 'bg-sky-500/20 border-sky-400 text-sky-300 dark:bg-[#0d2b51] dark:border-[#38bdf8] dark:text-[#e6edf6]'
                          : 'bg-[var(--vm-bg-panel)] border-[var(--vm-border)] text-[var(--vm-text-muted)]'
                      }`}
                    >
                      Polar
                    </button>
                  </dd>
                </div>
                <div className="px-2.5 py-1.5 flex items-center justify-between gap-2">
                  <dt className="text-[var(--vm-text-muted)] shrink-0">Smart Guides</dt>
                  <dd>
                    <button
                      type="button"
                      onClick={() => setView((v) => ({ ...v, showSmartGuides: !v.showSmartGuides }))}
                      className={`px-2 py-0.5 rounded border text-[10.5px] font-medium transition-colors ${
                        view.showSmartGuides
                          ? 'bg-sky-500/20 border-sky-400 text-sky-300 dark:bg-[#0d2b51] dark:border-[#38bdf8] dark:text-[#e6edf6]'
                          : 'bg-[var(--vm-bg-panel)] border-[var(--vm-border)] text-[var(--vm-text-muted)]'
                      }`}
                    >
                      {view.showSmartGuides ? 'On' : 'Off'}
                    </button>
                  </dd>
                </div>
              </dl>
            )}
          </section>
        )}

        <section className="vm-cad-card overflow-hidden border border-[var(--vm-border)] rounded-md bg-[var(--vm-bg-app)]">
          <button
            type="button"
            onClick={() => setOpenStats((v) => !v)}
            className="w-full px-2.5 py-1.5 flex items-center justify-between border-b border-[var(--vm-border)] text-[11px] font-semibold vm-cad-heading text-sky-400"
          >
            <span>Document Statistics</span>
            <span className="flex items-center gap-1.5 font-mono-tabular text-[10.5px] text-[var(--vm-text-muted)]">
              <span>{objectCount}</span>
              {openStats ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </span>
          </button>
          {openStats && (
            <dl className="divide-y divide-[var(--vm-border)]/80 text-[11px]">
              <div className="px-2.5 py-1.5 flex items-center justify-between">
                <dt className="text-[var(--vm-text-muted)]">Objects</dt>
                <dd className="font-mono-tabular text-[var(--vm-text-primary)]">{objectCount}</dd>
              </div>
              <div className="px-2.5 py-1.5 flex items-center justify-between">
                <dt className="text-[var(--vm-text-muted)]">Layers</dt>
                <dd className="font-mono-tabular text-[var(--vm-text-primary)]">{doc.layers.length}</dd>
              </div>
              <div className="px-2.5 py-1.5 flex items-center justify-between">
                <dt className="text-[var(--vm-text-muted)]">Artboards</dt>
                <dd className="font-mono-tabular text-[var(--vm-text-primary)]">{doc.artboards.length}</dd>
              </div>
              <div className="px-2.5 py-1.5 flex items-center justify-between">
                <dt className="text-[var(--vm-text-muted)]">Swatches</dt>
                <dd className="font-mono-tabular text-[var(--vm-text-primary)]">{doc.swatches.length}</dd>
              </div>
              <div className="px-2.5 py-1.5 flex items-center justify-between">
                <dt className="text-[var(--vm-text-muted)]">Gradients</dt>
                <dd className="font-mono-tabular text-[var(--vm-text-primary)]">{gradientCount}</dd>
              </div>
              <div className="px-2.5 py-1.5 flex items-center justify-between">
                <dt className="text-[var(--vm-text-muted)]">Symbols</dt>
                <dd className="font-mono-tabular text-[var(--vm-text-primary)]">{symbolCount}</dd>
              </div>
              <div className="px-2.5 py-1.5 flex items-center justify-between">
                <dt className="text-[var(--vm-text-muted)]">Text Styles</dt>
                <dd className="font-mono-tabular text-[var(--vm-text-primary)]">{textStyleCount}</dd>
              </div>
            </dl>
          )}
        </section>
      </div>
    );
  }

  const nameMixed = resolveMixedValue(selectedObjects, (o) => o.name);
  const cornerMixed = obj.type === 'rect' ? formatMixedNumeric(selectedObjects.filter((o) => o.type === 'rect'), (o) => o.rx ?? 0) : '';
  const transformFields = [
    { label: 'X', getter: (o: VectorObject) => Math.round(o.x), val: Math.round(obj.x), set: (v: number) => onUpdateSelected({ x: v }, 'Set X') },
    { label: 'Y', getter: (o: VectorObject) => Math.round(o.y), val: Math.round(obj.y), set: (v: number) => onUpdateSelected({ y: v }, 'Set Y') },
    { label: 'W', getter: (o: VectorObject) => Math.round(o.width), val: Math.round(obj.width), set: (v: number) => onUpdateSelected({ width: Math.max(1, v) }, 'Set Width') },
    { label: 'H', getter: (o: VectorObject) => Math.round(o.height), val: Math.round(obj.height), set: (v: number) => onUpdateSelected({ height: Math.max(1, v) }, 'Set Height') },
    { label: 'Rot °', getter: (o: VectorObject) => Math.round(o.rotation), val: Math.round(obj.rotation), set: (v: number) => onUpdateSelected({ rotation: v }, 'Set Rotation') },
    { label: 'Opacity %', getter: (o: VectorObject) => Math.round(o.opacity * 100), val: Math.round(obj.opacity * 100), set: (v: number) => onUpdateSelected({ opacity: Math.max(0, Math.min(1, v / 100)) }, 'Set Opacity') },
  ];

  return (
    <div className="p-3 space-y-4 text-xs">
      <div className="flex items-center justify-between gap-2">
        <input
          type="text"
          value={nameMixed.mixed ? '' : obj.name}
          placeholder={nameMixed.mixed ? 'Mixed Names' : 'Object name'}
          onChange={(e) => onUpdateSelected({ name: e.target.value }, 'Rename Object')}
          className="w-full px-2 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] text-[var(--vm-text-primary)] font-medium placeholder:text-[var(--vm-text-muted)]"
        />
        {selectedObjects.length > 1 && (
          <span className="shrink-0 text-[10px] font-mono-tabular px-1.5 py-0.5 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] text-[var(--vm-text-secondary)]">
            {selectedObjects.length}
          </span>
        )}
      </div>

      {/* Dedicated Component Editing Controls (Line, Rect, Ellipse, Polygon, Star, Path, Text, Image, Group, Multi-Select Shape Builder) */}
      <ComponentEditControls
        selectedObjects={selectedObjects}
        onUpdateSelected={onUpdateSelected}
        onPathfinder={onPathfinder}
        onOutlineStroke={onOutlineStroke}
        onOffsetPath={onOffsetPath}
        onSimplifyPath={onSimplifyPath}
        onSmoothAnchorPoint={onSmoothAnchorPoint}
        onTransformPathTopology={onTransformPathTopology}
        onExpandToPaths={onExpandToPaths}
        onUngroup={onUngroup}
        onSelectShapeBuilder={onSelectShapeBuilder}
        onApplyLiveCompound={onApplyLiveCompound}
        onStatus={onStatus}
      />

      {/* Geometry */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <div className="text-[11px] font-semibold text-[var(--vm-text-secondary)]">Transform</div>
          {selectedObjects.length > 1 && transformFields.some((f) => formatMixedNumeric(selectedObjects, f.getter) === 'Mixed') && (
            <span className="text-[10px] text-[var(--vm-text-muted)]">Mixed values</span>
          )}
        </div>
        <div className="grid grid-cols-2 gap-2">
          {transformFields.map((f) => {
            const mixedLabel = formatMixedNumeric(selectedObjects, f.getter);
            const isMixed = mixedLabel === 'Mixed';
            return (
              <label key={f.label} className="flex items-center justify-between gap-1 px-2 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)]">
                <span className="text-[11px] text-[var(--vm-text-muted)]">{f.label}</span>
                <input
                  type="number"
                  value={isMixed ? '' : f.val}
                  placeholder={isMixed ? 'Mixed' : undefined}
                  onChange={(e) => {
                    if (e.target.value === '') return;
                    f.set(Number(e.target.value) || 0);
                  }}
                  className="w-14 text-right bg-transparent font-mono-tabular text-[var(--vm-text-primary)] placeholder:text-[var(--vm-text-muted)] focus:outline-none"
                />
              </label>
            );
          })}
        </div>
        {obj.type === 'rect' && (
          <label className="flex items-center justify-between gap-2 px-2 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)]">
            <span className="text-[11px] text-[var(--vm-text-muted)]">Corner Radius</span>
            <input
              type="number"
              min={0}
              value={cornerMixed === 'Mixed' ? '' : (obj.rx ?? 0)}
              placeholder={cornerMixed === 'Mixed' ? 'Mixed' : undefined}
              onChange={(e) => {
                if (e.target.value === '') return;
                const r = Math.max(0, Number(e.target.value) || 0);
                onUpdateSelected({ rx: r, ry: r }, 'Corner Radius');
              }}
              className="w-16 text-right bg-transparent font-mono-tabular text-[var(--vm-text-primary)] placeholder:text-[var(--vm-text-muted)] focus:outline-none"
            />
          </label>
        )}
        {(obj.type === 'rect' || obj.type === 'polygon' || obj.type === 'star' || obj.type === 'path') && (
          <div className="space-y-1">
            <div className="text-[10px] text-[var(--vm-text-muted)]">Quick Corner Presets</div>
            <div className="flex flex-wrap gap-1">
              {CORNER_RADIUS_PRESETS.map((cp) => (
                <button
                  key={cp.value}
                  type="button"
                  onClick={() => {
                    onUpdateSelected((o) => {
                      if (o.type === 'rect') {
                        return { rx: cp.value, ry: cp.value };
                      }
                      const pd = o.pathData ?? shapeToPathData(o);
                      const rounded = applyCornerRadiusToPath(
                        pd,
                        pd.points.map((_, idx) => idx),
                        cp.value
                      );
                      const norm = normalizePathToOrigin(rounded);
                      return {
                        type: 'path',
                        x: o.x + norm.offsetX,
                        y: o.y + norm.offsetY,
                        width: norm.width,
                        height: norm.height,
                        pathData: norm.normalized,
                      };
                    }, `Corner ${cp.label}`);
                  }}
                  className="px-1.5 py-0.5 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] hover:border-amber-400 text-[10px] font-mono-tabular"
                >
                  {cp.label}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Vertex & Anchor Control */}
      {obj.type !== 'group' && obj.type !== 'image' && obj.type !== 'text' && (
        (() => {
          const pd = obj.pathData ?? shapeToPathData(obj);
          if (pd.points.length === 0) return null;
          const activeSel =
            (selectedAnchor && selectedAnchor.objId === obj.id ? selectedAnchor : null) ??
            selectedAnchors.find((a) => a.objId === obj.id) ??
            null;
          const showDetailedVertex =
            Boolean(activeSel) ||
            activeTool === 'direct-select' ||
            activeTool === 'pen' ||
            activeTool === 'convert-anchor' ||
            activeTool === 'add-anchor' ||
            activeTool === 'delete-anchor' ||
            obj.type === 'path';

          if (!showDetailedVertex) return null;

          const activeIdx = activeSel ? Math.max(0, Math.min(pd.points.length - 1, activeSel.pointIndex)) : 0;
          const pt = pd.points[activeIdx];
          let pOffX = 0;
          let pOffY = 0;
          let pId = obj.parentId;
          while (pId && doc.objects[pId]) {
            pOffX += doc.objects[pId].x;
            pOffY += doc.objects[pId].y;
            pId = doc.objects[pId].parentId;
          }
          const cx = obj.width / 2;
          const cy = obj.height / 2;
          const sx = obj.scaleX ?? 1;
          const sy = obj.scaleY ?? 1;
          const rad = ((obj.rotation ?? 0) * Math.PI) / 180;
          const cos = Math.cos(rad);
          const sin = Math.sin(rad);
          const worldX = pOffX + obj.x + cx + (pt.x - cx) * sx * cos - (pt.y - cy) * sy * sin;
          const worldY = pOffY + obj.y + cy + (pt.x - cx) * sx * sin + (pt.y - cy) * sy * cos;
          const relX = Number((worldX - activeArtboard.x).toFixed(1));
          const relY = Number((worldY - activeArtboard.y).toFixed(1));
          const objSelectedIndices = selectedAnchors
            .filter((a) => a.objId === obj.id)
            .map((a) => a.pointIndex);
          const multiCount = objSelectedIndices.length > 0 ? objSelectedIndices.length : activeSel ? 1 : 0;

          const ensureVertexActive = () => {
            if (!activeSel) {
              const first = { objId: obj.id, pointIndex: activeIdx };
              setSelectedAnchor?.(first);
              setSelectedAnchors?.([first]);
            }
          };

          return (
            <div className="p-2.5 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] space-y-2.5">
              <div className="flex items-center justify-between gap-1">
                <span className="text-[11px] font-semibold text-sky-400">Vertex &amp; Anchor Control</span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      ensureVertexActive();
                      onSelectAdjacentVertex?.(-1);
                    }}
                    className="w-5 h-5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] hover:border-sky-400 text-[11px] flex items-center justify-center"
                    title="Previous Vertex"
                  >
                    ‹
                  </button>
                  <button
                    type="button"
                    onClick={ensureVertexActive}
                    className="px-1.5 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] text-[10px] font-mono-tabular whitespace-nowrap"
                    title="Select Active Vertex"
                  >
                    #{activeIdx + 1} / {pd.points.length}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      ensureVertexActive();
                      onSelectAdjacentVertex?.(1);
                    }}
                    className="w-5 h-5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] hover:border-sky-400 text-[11px] flex items-center justify-center"
                    title="Next Vertex"
                  >
                    ›
                  </button>
                </div>
              </div>

              {/* Vertex Coordinates */}
              <div className="grid grid-cols-2 gap-1.5">
                <label className="flex items-center justify-between gap-1 px-2 py-1 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)]">
                  <span className="text-[10px] text-[var(--vm-text-muted)]">V-X</span>
                  <input
                    type="number"
                    step={0.5}
                    value={relX}
                    onChange={(e) => {
                      ensureVertexActive();
                      const val = Number(e.target.value);
                      if (Number.isFinite(val)) {
                        onUpdateSelectedVertex?.(obj.id, activeIdx, { worldX: activeArtboard.x + val });
                      }
                    }}
                    className="w-16 text-right bg-transparent font-mono-tabular text-[var(--vm-text-primary)] focus:outline-none"
                  />
                </label>
                <label className="flex items-center justify-between gap-1 px-2 py-1 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)]">
                  <span className="text-[10px] text-[var(--vm-text-muted)]">V-Y</span>
                  <input
                    type="number"
                    step={0.5}
                    value={relY}
                    onChange={(e) => {
                      ensureVertexActive();
                      const val = Number(e.target.value);
                      if (Number.isFinite(val)) {
                        onUpdateSelectedVertex?.(obj.id, activeIdx, { worldY: activeArtboard.y + val });
                      }
                    }}
                    className="w-16 text-right bg-transparent font-mono-tabular text-[var(--vm-text-primary)] focus:outline-none"
                  />
                </label>
              </div>

              {/* Point Type & Retract */}
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[10px] text-[var(--vm-text-muted)]">
                  <span>Vertex Type</span>
                  <span className="font-mono-tabular">{pd.closed ? 'Closed' : 'Open'} Path</span>
                </div>
                <div className="grid grid-cols-4 gap-1">
                  {(['corner', 'smooth', 'symmetric'] as const).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => {
                        ensureVertexActive();
                        if (multiCount > 1 && onSetAnchorsPointType) onSetAnchorsPointType(t, false);
                        else onUpdateSelectedVertex?.(obj.id, activeIdx, { pointType: t });
                      }}
                      className={`px-1.5 py-1 rounded border text-[10px] capitalize whitespace-nowrap ${
                        pt.pointType === t
                          ? 'bg-sky-500/20 border-sky-400 text-sky-300 font-medium'
                          : 'bg-[var(--vm-bg-app)] border-[var(--vm-border)] hover:border-sky-400'
                      }`}
                    >
                      {t}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => {
                      ensureVertexActive();
                      if (multiCount > 1 && onSetAnchorsPointType) onSetAnchorsPointType('corner', true);
                      else onUpdateSelectedVertex?.(obj.id, activeIdx, { retractHandles: true });
                    }}
                    className="px-1.5 py-1 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] hover:border-amber-400 text-[10px] whitespace-nowrap"
                    title="Retract In & Out Bezier handles to zero"
                  >
                    Retract
                  </button>
                </div>
              </div>

              {/* Bezier Handle Offsets */}
              <div className="space-y-1">
                <div className="text-[10px] text-[var(--vm-text-muted)]">Bezier Handles (dX / dY)</div>
                <div className="grid grid-cols-[28px_1fr_1fr_20px] gap-1 items-center">
                  <span className="text-[10px] text-sky-300">In</span>
                  <input
                    type="number"
                    step={1}
                    value={Number((pt.inHandle?.dx ?? 0).toFixed(1))}
                    onChange={(e) => {
                      ensureVertexActive();
                      const val = Number(e.target.value) || 0;
                      onUpdateSelectedVertex?.(obj.id, activeIdx, {
                        inHandle: { dx: val, dy: pt.inHandle?.dy ?? 0 },
                      });
                    }}
                    className="w-full px-1 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] text-right font-mono-tabular text-[10px]"
                    title="In Handle dX"
                  />
                  <input
                    type="number"
                    step={1}
                    value={Number((pt.inHandle?.dy ?? 0).toFixed(1))}
                    onChange={(e) => {
                      ensureVertexActive();
                      const val = Number(e.target.value) || 0;
                      onUpdateSelectedVertex?.(obj.id, activeIdx, {
                        inHandle: { dx: pt.inHandle?.dx ?? 0, dy: val },
                      });
                    }}
                    className="w-full px-1 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] text-right font-mono-tabular text-[10px]"
                    title="In Handle dY"
                  />
                  <button
                    type="button"
                    disabled={!pt.inHandle}
                    onClick={() => onUpdateSelectedVertex?.(obj.id, activeIdx, { inHandle: null })}
                    className="h-5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] hover:border-rose-400 text-[10px] disabled:opacity-30"
                    title="Clear In Handle"
                  >
                    ×
                  </button>
                </div>
                <div className="grid grid-cols-[28px_1fr_1fr_20px] gap-1 items-center">
                  <span className="text-[10px] text-emerald-300">Out</span>
                  <input
                    type="number"
                    step={1}
                    value={Number((pt.outHandle?.dx ?? 0).toFixed(1))}
                    onChange={(e) => {
                      ensureVertexActive();
                      const val = Number(e.target.value) || 0;
                      onUpdateSelectedVertex?.(obj.id, activeIdx, {
                        outHandle: { dx: val, dy: pt.outHandle?.dy ?? 0 },
                      });
                    }}
                    className="w-full px-1 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] text-right font-mono-tabular text-[10px]"
                    title="Out Handle dX"
                  />
                  <input
                    type="number"
                    step={1}
                    value={Number((pt.outHandle?.dy ?? 0).toFixed(1))}
                    onChange={(e) => {
                      ensureVertexActive();
                      const val = Number(e.target.value) || 0;
                      onUpdateSelectedVertex?.(obj.id, activeIdx, {
                        outHandle: { dx: pt.outHandle?.dx ?? 0, dy: val },
                      });
                    }}
                    className="w-full px-1 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] text-right font-mono-tabular text-[10px]"
                    title="Out Handle dY"
                  />
                  <button
                    type="button"
                    disabled={!pt.outHandle}
                    onClick={() => onUpdateSelectedVertex?.(obj.id, activeIdx, { outHandle: null })}
                    className="h-5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] hover:border-rose-400 text-[10px] disabled:opacity-30"
                    title="Clear Out Handle"
                  >
                    ×
                  </button>
                </div>
              </div>

              {/* Multi-Vertex Alignment & Distribution */}
              {multiCount >= 2 && (
                <div className="space-y-1 pt-1 border-t border-[var(--vm-border-subtle)]">
                  <div className="text-[10px] text-sky-300">
                    Align &amp; Distribute ({multiCount} vertices)
                  </div>
                  <div className="grid grid-cols-6 gap-1">
                    {(
                      [
                        ['left', 'L'],
                        ['center', 'C'],
                        ['right', 'R'],
                        ['top', 'T'],
                        ['middle', 'M'],
                        ['bottom', 'B'],
                      ] as const
                    ).map(([mode, shortLabel]) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => onAlignSelectedAnchors?.(mode)}
                        className="py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] hover:border-sky-400 text-[10px] font-mono-tabular"
                        title={`Align vertices ${mode}`}
                      >
                        {shortLabel}
                      </button>
                    ))}
                  </div>
                  <div className="grid grid-cols-3 gap-1">
                    <button
                      type="button"
                      onClick={() => onAlignSelectedAnchors?.('distribute-h')}
                      className="px-1.5 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] hover:border-sky-400 text-[10px] whitespace-nowrap"
                    >
                      Dist H
                    </button>
                    <button
                      type="button"
                      onClick={() => onAlignSelectedAnchors?.('distribute-v')}
                      className="px-1.5 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] hover:border-sky-400 text-[10px] whitespace-nowrap"
                    >
                      Dist V
                    </button>
                    <button
                      type="button"
                      onClick={() => onAlignSelectedAnchors?.('average-both')}
                      className="px-1.5 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] hover:border-sky-400 text-[10px] whitespace-nowrap"
                    >
                      Avg XY
                    </button>
                  </div>
                </div>
              )}

              {/* Path Topology & Vertex Actions */}
              <div className="space-y-1 pt-1 border-t border-[var(--vm-border-subtle)]">
                <div className="grid grid-cols-2 gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      ensureVertexActive();
                      onTransformPathTopology?.('set-start');
                    }}
                    className="px-1.5 py-1 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] hover:border-emerald-400 text-[10px] whitespace-nowrap"
                  >
                    Set Start (#1)
                  </button>
                  <button
                    type="button"
                    onClick={() => onTransformPathTopology?.('reverse')}
                    className="px-1.5 py-1 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] hover:border-sky-400 text-[10px] whitespace-nowrap"
                  >
                    Reverse Path
                  </button>
                  <button
                    type="button"
                    onClick={() => onTransformPathTopology?.('toggle-closed')}
                    className="px-1.5 py-1 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] hover:border-sky-400 text-[10px] whitespace-nowrap"
                  >
                    {pd.closed ? 'Open Path' : 'Close Path'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      ensureVertexActive();
                      onTransformPathTopology?.('split-at-vertex');
                    }}
                    className="px-1.5 py-1 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] hover:border-amber-400 text-[10px] whitespace-nowrap"
                  >
                    Split Vertex
                  </button>
                </div>
                <div className="grid grid-cols-3 gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      ensureVertexActive();
                      const indices = objSelectedIndices.length > 0 ? objSelectedIndices : [activeIdx];
                      onRoundAnchorCorners?.(obj.id, indices, 8);
                    }}
                    className="px-1.5 py-1 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] hover:border-amber-400 text-[10px] whitespace-nowrap"
                  >
                    Round 8px
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      ensureVertexActive();
                      const indices = objSelectedIndices.length > 0 ? objSelectedIndices : [activeIdx];
                      onSmoothAnchorPoint?.(obj.id, indices, 0.35);
                    }}
                    className="px-1.5 py-1 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] hover:border-emerald-400 text-[10px] whitespace-nowrap"
                  >
                    Smooth
                  </button>
                  <button
                    type="button"
                    disabled={pd.points.length <= 2}
                    onClick={() => {
                      ensureVertexActive();
                      onDeleteSelectedAnchors?.();
                    }}
                    className="px-1.5 py-1 rounded bg-rose-500/10 border border-rose-500/30 hover:bg-rose-500/20 text-rose-300 text-[10px] disabled:opacity-40 whitespace-nowrap"
                  >
                    Delete
                  </button>
                </div>
              </div>
            </div>
          );
        })()
      )}

      {/* 1-Click Quick Style Presets */}
      <div className="space-y-1.5">
        <div className="text-[11px] font-semibold text-[var(--vm-text-secondary)]">Style Presets</div>
        <div className="grid grid-cols-3 gap-1.5">
          {OBJECT_STYLE_PRESETS.map((sp) => (
            <button
              key={sp.id}
              type="button"
              onClick={() =>
                onUpdateSelected(
                  (o) => ({
                    fill: { type: sp.fillType, color: sp.fillColor },
                    stroke: { ...o.stroke, type: sp.strokeType, color: sp.strokeColor, width: sp.strokeWidth },
                    ...(o.type === 'rect' && sp.cornerRadius !== undefined ? { rx: sp.cornerRadius, ry: sp.cornerRadius } : {}),
                    effects: {
                      ...o.effects,
                      dropShadow: sp.shadow
                        ? { enabled: true, ...sp.shadow }
                        : { ...(o.effects.dropShadow ?? { dx: 0, dy: 4, blur: 10, color: '#000000', opacity: 0.2 }), enabled: false },
                    },
                  }),
                  `Style: ${sp.name}`
                )
              }
              className="p-1.5 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] hover:border-sky-500 text-left space-y-1"
            >
              <div
                className="h-3.5 rounded-sm"
                style={{
                  backgroundColor: sp.fillType === 'none' ? 'transparent' : sp.fillColor,
                  border: `1.5px solid ${sp.strokeColor}`,
                }}
              />
              <div className="text-[10px] truncate">{sp.name}</div>
            </button>
          ))}
        </div>
      </div>

      {/* Appearance */}
      <div className="space-y-1.5">
        <div className="text-[11px] font-semibold text-[var(--vm-text-secondary)]">Appearance</div>
        <div className="flex items-center justify-between gap-2">
          <span className="text-[var(--vm-text-muted)]">Fill</span>
          <div className="flex items-center gap-1.5">
            <input
              type="color"
              value={normalizeHex(obj.fill.color || '#38BDF8')}
              onChange={(e) => onUpdateSelected({ fill: { type: 'solid', color: e.target.value } }, 'Fill Color')}
              className="w-7 h-6 rounded border border-[var(--vm-border)] bg-transparent cursor-pointer"
            />
            <button
              type="button"
              onClick={() => onUpdateSelected({ fill: { type: 'none', color: obj.fill.color } }, 'No Fill')}
              className="px-2 py-0.5 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] text-[10px]"
            >
              None
            </button>
          </div>
        </div>
        <div className="flex items-center justify-between gap-2">
          <span className="text-[var(--vm-text-muted)]">Stroke</span>
          <div className="flex items-center gap-1">
            <input
              type="color"
              value={normalizeHex(obj.stroke.color || '#0F172A')}
              onChange={(e) =>
                onUpdateSelected(
                  (o) => ({ stroke: { ...o.stroke, type: 'solid', color: e.target.value, width: Math.max(1, o.stroke.width) } }),
                  'Stroke Color'
                )
              }
              className="w-6 h-6 rounded border border-[var(--vm-border)] bg-transparent cursor-pointer shrink-0"
            />
            <input
              type="number"
              min={0}
              max={64}
              step={0.5}
              value={obj.stroke.width}
              onChange={(e) => {
                const w = Math.max(0, Number(e.target.value) || 0);
                onUpdateSelected((o) => ({ stroke: { ...o.stroke, type: w === 0 ? 'none' : 'solid', width: w } }), 'Stroke Width');
              }}
              className="w-11 px-1 py-0.5 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] text-right font-mono-tabular"
            />
            <select
              aria-label="Quick Stroke Weight"
              title="Quick Stroke Weight (0.5pt – 16pt)"
              value={[0.5, 1, 2, 4, 8, 16].includes(obj.stroke.width) ? String(obj.stroke.width) : 'custom'}
              onChange={(e) => {
                const w = Number(e.target.value);
                if (!Number.isFinite(w)) return;
                onUpdateSelected(
                  (o) => ({ stroke: { ...o.stroke, type: w === 0 ? 'none' : 'solid', width: w } }),
                  `Stroke ${w}pt`
                );
              }}
              className="px-1 py-0.5 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] font-mono-tabular text-[11px] text-[var(--vm-text-primary)]"
            >
              {![0.5, 1, 2, 4, 8, 16].includes(obj.stroke.width) && (
                <option value="custom">{obj.stroke.width}pt</option>
              )}
              <option value="0.5">0.5pt</option>
              <option value="1">1pt</option>
              <option value="2">2pt</option>
              <option value="4">4pt</option>
              <option value="8">8pt</option>
              <option value="16">16pt</option>
            </select>
          </div>
        </div>
      </div>

      {/* Text Wrap & Prepress Attributes */}
      <div className="space-y-1.5 pt-2 border-t border-[var(--vm-border-subtle)]">
        <div className="text-[11px] font-semibold text-[var(--vm-text-secondary)]">Layout &amp; Print Attributes</div>
        <div className="grid grid-cols-2 gap-1.5 text-[11px]">
          <label className="flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(obj.textWrap?.enabled)}
              onChange={(e) =>
                onUpdateSelected(
                  { textWrap: { enabled: e.target.checked, offset: obj.textWrap?.offset ?? 10 } },
                  'Text Wrap Around Object'
                )
              }
            />
            <span>Text Wrap</span>
          </label>
          {obj.textWrap?.enabled && (
            <label className="flex items-center justify-between gap-1 px-1.5 py-0.5 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)]">
              <span className="text-[10px] text-[var(--vm-text-muted)]">Gap</span>
              <input
                type="number"
                min={0}
                max={80}
                value={obj.textWrap.offset ?? 10}
                onChange={(e) =>
                  onUpdateSelected(
                    { textWrap: { enabled: true, offset: Math.max(0, Number(e.target.value) || 0) } },
                    'Wrap Offset'
                  )
                }
                className="w-10 text-right bg-transparent font-mono-tabular text-[11px]"
              />
            </label>
          )}
          <label className="flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(obj.overprintFill)}
              onChange={(e) => onUpdateSelected({ overprintFill: e.target.checked }, 'Overprint Fill')}
            />
            <span>Overprint Fill</span>
          </label>
          <label className="flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(obj.overprintStroke)}
              onChange={(e) => onUpdateSelected({ overprintStroke: e.target.checked }, 'Overprint Stroke')}
            />
            <span>Overprint Stroke</span>
          </label>
        </div>
      </div>

      {/* Raster Image Trace */}
      {obj.type === 'image' && obj.src && onAddObjects && (
        <div className="p-2 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-sky-400">Image Trace (Raster → Vector)</span>
            {tracing && <span className="text-[10px] text-[var(--vm-text-muted)]">Tracing...</span>}
          </div>
          <div className="grid grid-cols-3 gap-1">
            {(
              [
                ['bw-logo', 'BW Logo'],
                ['color-6', '6-Color'],
                ['line-art', 'Line Art'],
              ] as Array<[ImageTraceMode, string]>
            ).map(([mode, label]) => (
              <button
                key={mode}
                type="button"
                disabled={tracing}
                onClick={async () => {
                  setTracing(true);
                  try {
                    const traced = await traceImageObjectToVectors(obj, doc.activeLayerId, { mode });
                    if (traced.length > 0) {
                      onAddObjects(traced, true, `Image Trace (${label})`);
                      onStatus?.(`Traced ${traced.length} vector path(s) (${label})`);
                    } else {
                      onStatus?.('No distinct contours detected to trace.');
                    }
                  } catch (err) {
                    onStatus?.(err instanceof Error ? err.message : 'Image Trace failed.');
                  } finally {
                    setTracing(false);
                  }
                }}
                className="px-1.5 py-1 rounded bg-[var(--vm-bg-panel)] border border-[var(--vm-border)] hover:border-sky-500 text-[10px] font-medium disabled:opacity-50"
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Quick Align */}
      <div className="space-y-1.5">
        <div className="text-[11px] font-semibold text-[var(--vm-text-secondary)]">Quick Align</div>
        <div className="grid grid-cols-6 gap-1">
          {(
            [
              ['left', <AlignStartVertical className="w-3.5 h-3.5" />],
              ['center', <AlignCenterVertical className="w-3.5 h-3.5" />],
              ['right', <AlignEndVertical className="w-3.5 h-3.5" />],
              ['top', <AlignStartHorizontal className="w-3.5 h-3.5" />],
              ['middle', <AlignCenterHorizontal className="w-3.5 h-3.5" />],
              ['bottom', <AlignEndHorizontal className="w-3.5 h-3.5" />],
            ] as Array<[AlignMode, React.ReactNode]>
          ).map(([mode, icon]) => (
            <button
              key={mode}
              type="button"
              onClick={() => onAlign(mode, selectedObjects.length === 1)}
              title={`Align ${mode}`}
              className="p-1.5 rounded bg-[var(--vm-bg-elevated)] hover:bg-sky-500/20 border border-[var(--vm-border)] flex items-center justify-center"
            >
              {icon}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};

export const LayersPanel: React.FC<SharedPanelProps> = ({
  doc,
  selectedIds,
  setSelectedIds,
  onCommitDoc,
  onAddLayer,
  onDeleteLayer,
  onDuplicateLayer,
  onMakeClippingMask,
  onStatus,
}) => {
  const [dragState, setDragState] = useState<
    | { kind: 'layer'; fromIdx: number }
    | { kind: 'obj'; oid: string; fromLayerId: string }
    | null
  >(null);
  const [dropGuide, setDropGuide] = useState<{
    targetId: string;
    pos: 'before' | 'inside' | 'after';
    blocked?: boolean;
  } | null>(null);
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({});
  const activeLayer = doc.layers.find((l) => l.id === doc.activeLayerId) ?? doc.layers[0];

  const handleAddSublayer = () => {
    const targetLayerId = doc.activeLayerId || doc.layers[0]?.id;
    const layer = doc.layers.find((l) => l.id === targetLayerId);
    if (!layer || layer.locked) {
      onStatus?.('Unlock active layer before adding a sublayer.');
      return;
    }
    const subId = nextId('grp');
    onCommitDoc((d) => {
      const lyr = d.layers.find((x) => x.id === targetLayerId);
      if (!lyr) return;
      const subName = `Sublayer ${Object.values(d.objects).filter((o) => o.type === 'group').length + 1}`;
      d.objects[subId] = createVectorObject('group', lyr.id, {
        id: subId,
        name: subName,
        x: 0,
        y: 0,
        width: 100,
        height: 100,
        visible: true,
        locked: false,
        fill: { type: 'none', color: '#FFFFFF' },
        stroke: {
          type: 'none',
          color: '#0F172A',
          width: 0,
          dashArray: [],
          lineCap: 'round',
          lineJoin: 'round',
          miterLimit: 4,
          startArrow: 'none',
          endArrow: 'none',
        },
        childrenIds: [],
      });
      lyr.objectIds.push(subId);
    }, 'New Sublayer');
    setSelectedIds([subId]);
  };

  const handleLocateSelected = () => {
    if (selectedIds.length === 0) return;
    const target = doc.objects[selectedIds[0]];
    if (!target) return;
    onCommitDoc((d) => {
      d.activeLayerId = target.layerId;
    }, 'Locate Object Layer');
    onStatus?.(`Located "${target.name}"`);
  };

  const renderObjectRow = (oid: string, layerId: string, layerLocked: boolean, depth = 0): React.ReactNode => {
    const obj = doc.objects[oid];
    if (!obj) return null;
    const isSel = selectedIds.includes(oid);
    const isGroup = obj.type === 'group' && Array.isArray(obj.childrenIds);
    const isExpanded = expandedGroups[oid] !== false;
    const guideHere = dropGuide?.targetId === oid ? dropGuide : null;
    const isLockedParent = layerLocked || obj.locked;

    return (
      <div key={oid} className="space-y-0.5">
        <div
          draggable={!obj.locked && !layerLocked}
          onDragStart={(e) => {
            e.stopPropagation();
            setDragState({ kind: 'obj', oid, fromLayerId: layerId });
          }}
          onDragOver={(e) => {
            if (!dragState || dragState.kind !== 'obj' || dragState.oid === oid) return;
            e.preventDefault();
            e.stopPropagation();
            const rect = e.currentTarget.getBoundingClientRect();
            const rel = (e.clientY - rect.top) / Math.max(1, rect.height);
            const pos: 'before' | 'inside' | 'after' =
              isGroup && rel > 0.25 && rel < 0.75 ? 'inside' : rel < 0.5 ? 'before' : 'after';
            const blocked = pos === 'inside' && isLockedParent;
            setDropGuide({ targetId: oid, pos, blocked });
          }}
          onDragLeave={() => setDropGuide((g) => (g?.targetId === oid ? null : g))}
          onDrop={(e) => {
            e.preventDefault();
            e.stopPropagation();
            if (!dragState || dragState.kind !== 'obj' || dragState.oid === oid) {
              setDragState(null);
              setDropGuide(null);
              return;
            }
            const rect = e.currentTarget.getBoundingClientRect();
            const rel = (e.clientY - rect.top) / Math.max(1, rect.height);
            const pos: 'before' | 'inside' | 'after' =
              isGroup && rel > 0.25 && rel < 0.75 ? 'inside' : rel < 0.5 ? 'before' : 'after';
            if ((pos === 'inside' && isLockedParent) || layerLocked) {
              onStatus?.('Cannot drop into a locked layer or group.');
              setDragState(null);
              setDropGuide(null);
              return;
            }
            const movingId = dragState.oid;
            const fromLyrId = dragState.fromLayerId;
            onCommitDoc((d) => {
              const fromLyr = d.layers.find((x) => x.id === fromLyrId);
              const toLyr = d.layers.find((x) => x.id === layerId);
              const movingObj = d.objects[movingId];
              if (!fromLyr || !toLyr || !movingObj) return;
              // Remove from previous layer or parent group
              fromLyr.objectIds = fromLyr.objectIds.filter((x) => x !== movingId);
              for (const maybeGrp of Object.values(d.objects)) {
                if (maybeGrp.childrenIds?.includes(movingId)) {
                  maybeGrp.childrenIds = maybeGrp.childrenIds.filter((x) => x !== movingId);
                }
              }
              movingObj.layerId = layerId;
              if (pos === 'inside' && d.objects[oid]?.type === 'group') {
                const grp = d.objects[oid];
                grp.childrenIds = [...(grp.childrenIds ?? []), movingId];
              } else {
                const tIdx = toLyr.objectIds.indexOf(oid);
                const insertAt = tIdx === -1 ? toLyr.objectIds.length : pos === 'before' ? tIdx + 1 : tIdx;
                toLyr.objectIds.splice(insertAt, 0, movingId);
              }
            }, 'Reorder Layer Object');
            setDragState(null);
            setDropGuide(null);
          }}
          onClick={() => setSelectedIds([oid])}
          style={{ paddingLeft: `${6 + depth * 12}px` }}
          className={`relative flex items-center justify-between pr-1.5 py-1 rounded cursor-pointer text-[11px] transition-colors ${
            isSel
              ? 'bg-sky-500/20 text-sky-200'
              : 'text-[var(--vm-text-secondary)] hover:bg-black/15'
          } ${
            guideHere?.pos === 'before'
              ? 'border-t-2 border-t-sky-400'
              : guideHere?.pos === 'after'
                ? 'border-b-2 border-b-sky-400'
                : guideHere?.pos === 'inside'
                  ? guideHere.blocked
                    ? 'ring-1 ring-rose-500 bg-rose-500/15'
                    : 'ring-1 ring-sky-400 bg-sky-500/20'
                  : ''
          }`}
        >
          <span className="flex items-center gap-1.5 min-w-0 truncate">
            {isGroup && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setExpandedGroups((prev) => ({ ...prev, [oid]: !(prev[oid] !== false) }));
                }}
                className="text-[9px] text-[var(--vm-text-muted)] w-3 shrink-0"
              >
                {isExpanded ? '▾' : '▸'}
              </button>
            )}
            <span className="text-[9px] uppercase font-mono-tabular px-1 rounded bg-white/5 text-[var(--vm-text-muted)] shrink-0">
              {obj.type === 'group' ? (obj.isClippingMask ? 'MSK' : 'GRP') : obj.type.slice(0, 3)}
            </span>
            <span className="truncate">{obj.name}</span>
          </span>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              title="Toggle Visibility"
              onClick={(e) => {
                e.stopPropagation();
                onCommitDoc((d) => {
                  if (d.objects[oid]) d.objects[oid].visible = !d.objects[oid].visible;
                }, 'Toggle Object Visibility');
              }}
            >
              {obj.visible ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3 opacity-40" />}
            </button>
            <button
              type="button"
              title="Toggle Lock"
              onClick={(e) => {
                e.stopPropagation();
                onCommitDoc((d) => {
                  if (d.objects[oid]) d.objects[oid].locked = !d.objects[oid].locked;
                }, 'Toggle Object Lock');
              }}
            >
              {obj.locked ? <Lock className="w-3 h-3 text-amber-400" /> : <Unlock className="w-3 h-3 opacity-45" />}
            </button>
            {/* Illustrator-style double-ring Target / Selection Indicator */}
            <button
              type="button"
              title="Target / Select Object"
              onClick={(e) => {
                e.stopPropagation();
                setSelectedIds(e.shiftKey ? Array.from(new Set([...selectedIds, oid])) : [oid]);
              }}
              className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center ${
                isSel ? 'border-sky-400 ring-1 ring-sky-400/50 bg-sky-400/30' : 'border-[var(--vm-text-muted)]/50 hover:border-sky-400'
              }`}
            >
              {isSel && <span className="w-1.5 h-1.5 rounded-full bg-sky-300" />}
            </button>
          </div>
        </div>
        {isGroup && isExpanded && obj.childrenIds && obj.childrenIds.length > 0 && (
          <div className="space-y-0.5">
            {[...obj.childrenIds].reverse().map((cid) => renderObjectRow(cid, layerId, isLockedParent, depth + 1))}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="p-2 flex flex-col gap-2 text-xs h-full">
      <div className="flex items-center justify-between px-1">
        <span className="font-semibold text-[var(--vm-text-secondary)]">Layers ({doc.layers.length})</span>
        <span className="text-[10px] font-mono-tabular text-[var(--vm-text-muted)]">
          {selectedIds.length > 0 ? `${selectedIds.length} sel` : 'Drag to reorder'}
        </span>
      </div>

      <div className="space-y-1.5 flex-1 min-h-0 max-h-80 overflow-y-auto pr-0.5">
        {doc.layers.map((layer, idx) => {
          const isActive = layer.id === doc.activeLayerId;
          const layerGuide = dropGuide?.targetId === layer.id ? dropGuide : null;
          const childSet = new Set<string>();
          for (const oid of layer.objectIds) {
            const o = doc.objects[oid];
            if (o?.childrenIds) o.childrenIds.forEach((cid) => childSet.add(cid));
          }
          const topLevelIds = layer.objectIds.filter((oid) => !childSet.has(oid));
          const hasSelectedChild = layer.objectIds.some((oid) => selectedIds.includes(oid));

          return (
            <div
              key={layer.id}
              draggable
              onDragStart={() => setDragState({ kind: 'layer', fromIdx: idx })}
              onDragOver={(e) => {
                if (!dragState) return;
                e.preventDefault();
                const rect = e.currentTarget.getBoundingClientRect();
                const rel = (e.clientY - rect.top) / Math.max(1, rect.height);
                const pos: 'before' | 'inside' | 'after' =
                  dragState.kind === 'obj' && rel > 0.2 && rel < 0.8 ? 'inside' : rel < 0.5 ? 'before' : 'after';
                setDropGuide({ targetId: layer.id, pos, blocked: dragState.kind === 'obj' && layer.locked });
              }}
              onDragLeave={() => setDropGuide((g) => (g?.targetId === layer.id ? null : g))}
              onDrop={(e) => {
                e.preventDefault();
                if (!dragState) return;
                if (dragState.kind === 'layer') {
                  if (dragState.fromIdx !== idx) {
                    onCommitDoc((draft) => {
                      const [moved] = draft.layers.splice(dragState.fromIdx, 1);
                      draft.layers.splice(idx, 0, moved);
                    }, 'Reorder Layers');
                  }
                } else if (dragState.kind === 'obj') {
                  if (layer.locked) {
                    onStatus?.('Cannot drop into a locked layer.');
                  } else {
                    const movingId = dragState.oid;
                    const fromLyrId = dragState.fromLayerId;
                    onCommitDoc((d) => {
                      const fromLyr = d.layers.find((x) => x.id === fromLyrId);
                      const toLyr = d.layers.find((x) => x.id === layer.id);
                      const movingObj = d.objects[movingId];
                      if (!fromLyr || !toLyr || !movingObj) return;
                      fromLyr.objectIds = fromLyr.objectIds.filter((x) => x !== movingId);
                      for (const g of Object.values(d.objects)) {
                        if (g.childrenIds?.includes(movingId)) {
                          g.childrenIds = g.childrenIds.filter((x) => x !== movingId);
                        }
                      }
                      movingObj.layerId = layer.id;
                      toLyr.objectIds.push(movingId);
                    }, 'Move Object to Layer');
                  }
                }
                setDragState(null);
                setDropGuide(null);
              }}
              className={`relative rounded-lg border overflow-hidden transition-colors ${
                isActive ? 'border-sky-500/60 bg-sky-500/10' : 'border-[var(--vm-border)] bg-[var(--vm-bg-elevated)]'
              } ${
                layerGuide?.pos === 'before'
                  ? 'border-t-2 border-t-sky-400'
                  : layerGuide?.pos === 'after'
                    ? 'border-b-2 border-b-sky-400'
                    : layerGuide?.pos === 'inside'
                      ? layerGuide.blocked
                        ? 'ring-1 ring-rose-500'
                        : 'ring-1 ring-sky-400'
                      : ''
              }`}
            >
              {/* 3px Left Color Tag Bar */}
              <span
                aria-hidden
                className="absolute left-0 top-0 bottom-0 w-[3px]"
                style={{ backgroundColor: layer.color }}
              />
              <div
                className="flex items-center justify-between pl-2.5 pr-1.5 py-1.5 cursor-pointer gap-1"
                onClick={() => onCommitDoc((d) => { d.activeLayerId = layer.id; }, 'Select Layer')}
              >
                <div className="flex items-center gap-1.5 min-w-0 flex-1">
                  <input
                    type="text"
                    value={layer.name}
                    onClick={(e) => e.stopPropagation()}
                    onChange={(e) => {
                      const val = e.target.value;
                      onCommitDoc((d) => {
                        const l = d.layers.find((x) => x.id === layer.id);
                        if (l) l.name = val;
                      }, 'Rename Layer');
                    }}
                    className="w-full bg-transparent text-xs font-medium text-[var(--vm-text-primary)] focus:outline-none truncate"
                  />
                </div>
                <div className="flex items-center gap-0.5 shrink-0">
                  <button
                    type="button"
                    title="Toggle Visibility"
                    onClick={(e) => {
                      e.stopPropagation();
                      onCommitDoc((d) => {
                        const l = d.layers.find((x) => x.id === layer.id);
                        if (l) l.visible = !l.visible;
                      }, 'Toggle Layer Visibility');
                    }}
                    className="p-1 rounded hover:bg-black/15"
                  >
                    {layer.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5 opacity-40" />}
                  </button>
                  <button
                    type="button"
                    title="Toggle Lock"
                    onClick={(e) => {
                      e.stopPropagation();
                      onCommitDoc((d) => {
                        const l = d.layers.find((x) => x.id === layer.id);
                        if (l) l.locked = !l.locked;
                      }, 'Toggle Layer Lock');
                    }}
                    className="p-1 rounded hover:bg-black/15"
                  >
                    {layer.locked ? <Lock className="w-3.5 h-3.5 text-amber-400" /> : <Unlock className="w-3.5 h-3.5 opacity-60" />}
                  </button>
                  <button
                    type="button"
                    title="Duplicate Layer"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDuplicateLayer(layer.id);
                    }}
                    className="p-1 rounded hover:bg-black/15"
                  >
                    <Copy className="w-3 h-3 opacity-70" />
                  </button>
                  {/* Illustrator-style double-ring Layer Target Indicator */}
                  <button
                    type="button"
                    title="Select All on Layer"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (!layer.locked) {
                        setSelectedIds(layer.objectIds.filter((oid) => Boolean(doc.objects[oid]) && !doc.objects[oid].locked));
                      }
                    }}
                    className={`ml-0.5 w-3.5 h-3.5 rounded-full border flex items-center justify-center ${
                      hasSelectedChild ? 'border-sky-400 ring-1 ring-sky-400/50 bg-sky-400/20' : 'border-[var(--vm-text-muted)]/60 hover:border-sky-400'
                    }`}
                  >
                    {hasSelectedChild && <span className="w-1.5 h-1.5 rounded-full bg-sky-400" />}
                  </button>
                </div>
              </div>

              {/* Layer hierarchy objects */}
              {topLevelIds.length > 0 && (
                <div className="border-t border-[var(--vm-border-subtle)] pl-1 pr-1 py-1 space-y-0.5 max-h-40 overflow-y-auto">
                  {[...topLevelIds].reverse().map((oid) => renderObjectRow(oid, layer.id, layer.locked, 0))}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Footer Actions: New Sublayer, New Layer, Make Clipping Mask, Locate Object, Delete */}
      <div className="pt-1.5 border-t border-[var(--vm-border-subtle)] flex items-center justify-between gap-1 shrink-0">
        <div className="flex items-center gap-1">
          <button
            type="button"
            title="New Sublayer"
            onClick={handleAddSublayer}
            className="p-1.5 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] hover:border-sky-500 text-[var(--vm-text-secondary)] hover:text-[var(--vm-text-primary)]"
          >
            <FolderPlus className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            title="New Layer"
            onClick={onAddLayer}
            className="p-1.5 rounded bg-sky-600 hover:bg-sky-500 text-white"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            title="Make Clipping Mask"
            disabled={selectedIds.length < 2 || !onMakeClippingMask}
            onClick={() => onMakeClippingMask?.()}
            className="p-1.5 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] hover:border-sky-500 text-[var(--vm-text-secondary)] hover:text-[var(--vm-text-primary)] disabled:opacity-35"
          >
            <Scissors className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            title="Locate Selected Object"
            disabled={selectedIds.length === 0}
            onClick={handleLocateSelected}
            className="p-1.5 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] hover:border-sky-500 text-[var(--vm-text-secondary)] hover:text-[var(--vm-text-primary)] disabled:opacity-35"
          >
            <Crosshair className="w-3.5 h-3.5" />
          </button>
        </div>
        {activeLayer && doc.layers.length > 1 && (
          <button
            type="button"
            title={`Delete ${activeLayer.name}`}
            onClick={() => onDeleteLayer(activeLayer.id)}
            className="p-1.5 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] hover:border-rose-500 text-rose-400"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    </div>
  );
};

export const ColorPanel: React.FC<SharedPanelProps> = ({
  selectedObjects,
  onCommitDoc,
  onUpdateSelected,
  defaultFillColor = '#38BDF8',
  defaultStrokeColor = '#0F172A',
  defaultFillNone = false,
  defaultStrokeNone = false,
  activeSwatchTarget,
  onChangeSwatchTarget,
  onSwapDefaultColors,
  onChangeDefaultFill,
  onChangeDefaultStroke,
}) => {
  const [localTarget, setLocalTarget] = useState<'fill' | 'stroke'>('fill');
  const target = activeSwatchTarget ?? localTarget;
  const setTarget = (t: 'fill' | 'stroke') => {
    setLocalTarget(t);
    onChangeSwatchTarget?.(t);
  };
  const [mode, setMode] = useState<'RGB' | 'HSL' | 'CMYK'>('RGB');
  const [harmonyScheme, setHarmonyScheme] = useState<ColorHarmonyScheme>('analogous');
  const [pickingSpectrum, setPickingSpectrum] = useState(false);
  const obj = selectedObjects[0];
  const fillColorMixed = selectedObjects.length > 1 && resolveMixedValue(selectedObjects, (o) => normalizeHex(o.fill.color)).mixed;
  const strokeColorMixed = selectedObjects.length > 1 && resolveMixedValue(selectedObjects, (o) => normalizeHex(o.stroke.color)).mixed;
  const fillNoneMixed = selectedObjects.length > 1 && resolveMixedValue(selectedObjects, (o) => o.fill.type === 'none').mixed;
  const strokeNoneMixed = selectedObjects.length > 1 && resolveMixedValue(selectedObjects, (o) => o.stroke.type === 'none').mixed;
  const activeColorMixed = target === 'fill' ? fillColorMixed : strokeColorMixed;
  const activeNoneMixed = target === 'fill' ? fillNoneMixed : strokeNoneMixed;
  const fillHex = normalizeHex(obj?.fill.color ?? defaultFillColor);
  const strokeHex = normalizeHex(obj?.stroke.color ?? defaultStrokeColor);
  const activeHex = target === 'fill' ? fillHex : strokeHex;
  const fillNone = obj ? obj.fill.type === 'none' : defaultFillNone;
  const strokeNone = obj ? obj.stroke.type === 'none' : defaultStrokeNone;
  const isNone = target === 'fill' ? fillNone : strokeNone;
  const [hexDraft, setHexDraft] = useState(() => normalizeHex(activeHex).replace('#', ''));

  useEffect(() => {
    setHexDraft(activeColorMixed ? '' : normalizeHex(activeHex).replace('#', ''));
  }, [activeColorMixed, activeHex, target]);

  const applyHex = (hex: string) => {
    const clean = normalizeHex(hex);
    if (obj) {
      if (target === 'fill') {
        onUpdateSelected({ fill: { type: 'solid', color: clean } }, 'Fill Color');
      } else {
        onUpdateSelected(
          (o) => ({ stroke: { ...o.stroke, type: 'solid', color: clean, width: Math.max(1, o.stroke.width) } }),
          'Stroke Color'
        );
      }
    } else {
      if (target === 'fill') onChangeDefaultFill?.(clean);
      else onChangeDefaultStroke?.(clean);
    }
  };

  const applyNone = () => {
    if (obj) {
      if (target === 'fill') onUpdateSelected({ fill: { type: 'none', color: activeHex } }, 'No Fill');
      else onUpdateSelected((o) => ({ stroke: { ...o.stroke, type: 'none', width: 0 } }), 'No Stroke');
    } else {
      if (target === 'fill') onChangeDefaultFill?.(null);
      else onChangeDefaultStroke?.(null);
    }
  };

  const pickFromSpectrumEvent = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const rx = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
    const ry = Math.max(0, Math.min(1, (e.clientY - rect.top) / Math.max(1, rect.height)));
    const hue = Math.round(rx * 360);
    const lightness = Math.round(85 - ry * 70);
    applyHex(hslToHex({ h: hue, s: 92, l: lightness }));
  };

  const rgb = hexToRgb(activeHex);
  const hsl = hexToHsl(activeHex);
  const cmyk = hexToCmyk(activeHex);

  return (
    <div className="p-2.5 space-y-2 text-xs">
      {(activeColorMixed || activeNoneMixed) && (
        <div className="px-2 py-0.5 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] text-[10px] text-[var(--vm-text-secondary)] flex items-center justify-between">
          <span>Mixed {target} across {selectedObjects.length} objects</span>
          <span className="font-mono text-[var(--vm-text-muted)]">Mixed</span>
        </div>
      )}
      {/* Top Row: Classic Fill/Stroke overlapping switcher + Mode Tabs + None/Black/White chips */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="relative w-8 h-8 shrink-0">
            <button
              type="button"
              onClick={() => setTarget('stroke')}
              title="Edit Stroke Color"
              className={`absolute bottom-0 right-0 w-5 h-5 rounded-[1px] border cursor-pointer bg-[var(--vm-bg-panel)] ${
                target === 'stroke' ? 'border-sky-400 z-10' : 'border-[var(--vm-border)] z-0'
              }`}
              style={{ borderWidth: strokeNone ? '2px' : '4px', borderColor: target === 'stroke' ? '#38BDF8' : strokeHex }}
            />
            <button
              type="button"
              onClick={() => setTarget('fill')}
              title="Edit Fill Color"
              className={`absolute top-0 left-0 w-5 h-5 rounded-[1px] border cursor-pointer ${
                target === 'fill' ? 'ring-1 ring-sky-400 border-white z-20' : 'border-[var(--vm-border)] z-10'
              }`}
              style={{ backgroundColor: fillNone ? '#ffffff' : fillHex }}
            />
          </div>

          <button
            type="button"
            onClick={() => {
              if (!obj) {
                onSwapDefaultColors?.();
                return;
              }
              onUpdateSelected(
                (o) => ({
                  fill: { type: o.stroke.type, color: o.stroke.color, gradientId: o.stroke.gradientId },
                  stroke: {
                    ...o.stroke,
                    type: o.fill.type === 'mesh' || o.fill.type === 'pattern' ? 'solid' : o.fill.type,
                    color: o.fill.color,
                    gradientId: o.fill.type === 'gradient' ? o.fill.gradientId : undefined,
                    width: Math.max(1, o.stroke.width),
                  },
                }),
                'Swap Fill & Stroke'
              );
            }}
            title="Swap Fill & Stroke"
            className="p-1 rounded-xs bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] hover:border-sky-500"
          >
            <ArrowLeftRight className="w-3 h-3" />
          </button>
        </div>

        <div className="flex items-center gap-1">
          {(['RGB', 'HSL', 'CMYK'] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMode(m)}
              className={`px-1.5 py-0.5 rounded-xs text-[10px] font-semibold ${
                mode === m ? 'bg-sky-500/20 text-sky-300 border border-sky-500/40' : 'text-[var(--vm-text-muted)] hover:text-[var(--vm-text-primary)]'
              }`}
            >
              {m}
            </button>
          ))}
        </div>
      </div>

      {/* Gradient-Tinted Channel Sliders with Numerical Input Boxes */}
      {mode === 'RGB' && (
        <div className="space-y-1.5">
          {(
            [
              [
                'R',
                rgb.r,
                `linear-gradient(to right, rgb(0,${rgb.g},${rgb.b}), rgb(255,${rgb.g},${rgb.b}))`,
                (v: number) => applyHex(rgbToHex({ ...rgb, r: Math.max(0, Math.min(255, v)) })),
              ],
              [
                'G',
                rgb.g,
                `linear-gradient(to right, rgb(${rgb.r},0,${rgb.b}), rgb(${rgb.r},255,${rgb.b}))`,
                (v: number) => applyHex(rgbToHex({ ...rgb, g: Math.max(0, Math.min(255, v)) })),
              ],
              [
                'B',
                rgb.b,
                `linear-gradient(to right, rgb(${rgb.r},${rgb.g},0), rgb(${rgb.r},${rgb.g},255))`,
                (v: number) => applyHex(rgbToHex({ ...rgb, b: Math.max(0, Math.min(255, v)) })),
              ],
            ] as Array<[string, number, string, (v: number) => void]>
          ).map(([lbl, val, grad, fn]) => (
            <div key={lbl} className="flex items-center gap-1.5">
              <span className="w-3 font-mono-tabular text-[11px] text-[var(--vm-text-secondary)]">{lbl}</span>
              <input
                type="range"
                min={0}
                max={255}
                value={val}
                onChange={(e) => fn(Number(e.target.value))}
                className="flex-1 vm-color-slider"
                style={{ background: grad }}
              />
              <input
                type="number"
                min={0}
                max={255}
                value={val}
                onChange={(e) => fn(Number(e.target.value) || 0)}
                className="w-11 px-1 py-0.5 rounded-xs bg-[var(--vm-bg-app)] border border-[var(--vm-border)] text-right font-mono-tabular text-[11px]"
              />
            </div>
          ))}
        </div>
      )}

      {mode === 'HSL' && (
        <div className="space-y-1.5">
          {(
            [
              [
                'H',
                hsl.h,
                360,
                'linear-gradient(to right, #FF0000 0%, #FFFF00 17%, #00FF00 33%, #00FFFF 50%, #0000FF 67%, #FF00FF 83%, #FF0000 100%)',
                (v: number) => applyHex(hslToHex({ ...hsl, h: Math.max(0, Math.min(360, v)) })),
              ],
              [
                'S',
                hsl.s,
                100,
                `linear-gradient(to right, hsl(${hsl.h},0%,${hsl.l}%), hsl(${hsl.h},100%,${hsl.l}%))`,
                (v: number) => applyHex(hslToHex({ ...hsl, s: Math.max(0, Math.min(100, v)) })),
              ],
              [
                'L',
                hsl.l,
                100,
                `linear-gradient(to right, #000000, hsl(${hsl.h},${hsl.s}%,50%), #FFFFFF)`,
                (v: number) => applyHex(hslToHex({ ...hsl, l: Math.max(0, Math.min(100, v)) })),
              ],
            ] as Array<[string, number, number, string, (v: number) => void]>
          ).map(([lbl, val, max, grad, fn]) => (
            <div key={lbl} className="flex items-center gap-1.5">
              <span className="w-3 font-mono-tabular text-[11px] text-[var(--vm-text-secondary)]">{lbl}</span>
              <input
                type="range"
                min={0}
                max={max}
                value={val}
                onChange={(e) => fn(Number(e.target.value))}
                className="flex-1 vm-color-slider"
                style={{ background: grad }}
              />
              <input
                type="number"
                min={0}
                max={max}
                value={val}
                onChange={(e) => fn(Number(e.target.value) || 0)}
                className="w-11 px-1 py-0.5 rounded-xs bg-[var(--vm-bg-app)] border border-[var(--vm-border)] text-right font-mono-tabular text-[11px]"
              />
            </div>
          ))}
        </div>
      )}

      {mode === 'CMYK' && (
        <div className="space-y-1.5">
          {(
            [
              ['C', cmyk.c, 'linear-gradient(to right, #FFFFFF, #00B4D8)', (v: number) => applyHex(cmykToHex({ ...cmyk, c: Math.max(0, Math.min(100, v)) }))],
              ['M', cmyk.m, 'linear-gradient(to right, #FFFFFF, #EC4899)', (v: number) => applyHex(cmykToHex({ ...cmyk, m: Math.max(0, Math.min(100, v)) }))],
              ['Y', cmyk.y, 'linear-gradient(to right, #FFFFFF, #FACC15)', (v: number) => applyHex(cmykToHex({ ...cmyk, y: Math.max(0, Math.min(100, v)) }))],
              ['K', cmyk.k, 'linear-gradient(to right, #FFFFFF, #111827)', (v: number) => applyHex(cmykToHex({ ...cmyk, k: Math.max(0, Math.min(100, v)) }))],
            ] as Array<[string, number, string, (v: number) => void]>
          ).map(([lbl, val, grad, fn]) => (
            <div key={lbl} className="flex items-center gap-1.5">
              <span className="w-3 font-mono-tabular text-[11px] text-[var(--vm-text-secondary)]">{lbl}</span>
              <input
                type="range"
                min={0}
                max={100}
                value={val}
                onChange={(e) => fn(Number(e.target.value))}
                className="flex-1 vm-color-slider"
                style={{ background: grad }}
              />
              <input
                type="number"
                min={0}
                max={100}
                value={val}
                onChange={(e) => fn(Number(e.target.value) || 0)}
                className="w-11 px-1 py-0.5 rounded-xs bg-[var(--vm-bg-app)] border border-[var(--vm-border)] text-right font-mono-tabular text-[11px]"
              />
            </div>
          ))}
        </div>
      )}

      {/* None / Black / White chips + #HEX Input Row */}
      <div className="flex items-center justify-between gap-2 pt-0.5">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={applyNone}
            title="None"
            className={`w-4 h-4 rounded-[1px] border border-[var(--vm-border)] bg-white relative overflow-hidden ${
              isNone ? 'ring-1 ring-sky-500' : ''
            }`}
          >
            <span className="absolute inset-0 bg-[linear-gradient(to_top_right,transparent_44%,#EF4444_47%,#EF4444_53%,transparent_56%)]" />
          </button>
          <button
            type="button"
            onClick={() => applyHex('#000000')}
            title="Pure Black (#000000)"
            className="w-4 h-4 rounded-[1px] border border-[var(--vm-border)] bg-black"
          />
          <button
            type="button"
            onClick={() => applyHex('#FFFFFF')}
            title="Pure White (#FFFFFF)"
            className="w-4 h-4 rounded-[1px] border border-[var(--vm-border)] bg-white"
          />
          <input
            type="color"
            value={normalizeHex(activeHex)}
            onChange={(e) => applyHex(e.target.value)}
            title="Native Color Picker"
            className="w-5 h-4 rounded-[1px] border border-[var(--vm-border)] bg-transparent cursor-pointer"
          />
        </div>

        <div className="flex items-center rounded-xs bg-[var(--vm-bg-app)] border border-[var(--vm-border)] px-1.5 py-0.5 w-24">
          <span className="text-[var(--vm-text-muted)] mr-1 font-mono-tabular text-[10px]">#</span>
          <input
            type="text"
            value={hexDraft}
            placeholder={activeColorMixed ? 'Mixed' : undefined}
            onChange={(e) => {
              const cleaned = e.target.value.replace(/[^0-9a-fA-F]/g, '').slice(0, 6);
              setHexDraft(cleaned);
              if (cleaned.length === 6) applyHex(`#${cleaned}`);
            }}
            onBlur={() => {
              if (hexDraft.length === 3) {
                const expanded = hexDraft
                  .split('')
                  .map((c) => `${c}${c}`)
                  .join('');
                applyHex(`#${expanded}`);
                setHexDraft(expanded);
              } else if (hexDraft.length === 6) {
                applyHex(`#${hexDraft}`);
              } else if (activeColorMixed) {
                setHexDraft('');
              } else {
                setHexDraft(normalizeHex(activeHex).replace('#', ''));
              }
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                (e.currentTarget as HTMLInputElement).blur();
              }
            }}
            className="w-full bg-transparent font-mono-tabular uppercase focus:outline-none text-[11px]"
          />
        </div>
      </div>

      {/* Interactive Rainbow HSB Color Spectrum Bar */}
      <div
        role="slider"
        aria-label="Color Spectrum"
        aria-valuenow={hsl.h}
        tabIndex={0}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          setPickingSpectrum(true);
          pickFromSpectrumEvent(e);
        }}
        onPointerMove={(e) => {
          if (pickingSpectrum) pickFromSpectrumEvent(e);
        }}
        onPointerUp={() => setPickingSpectrum(false)}
        onPointerCancel={() => setPickingSpectrum(false)}
        className="h-9 w-full rounded-[2px] border border-[var(--vm-border)] cursor-crosshair relative overflow-hidden"
        style={{
          background:
            'linear-gradient(to bottom, rgba(255,255,255,0.75) 0%, rgba(255,255,255,0) 45%, rgba(0,0,0,0) 55%, rgba(0,0,0,0.85) 100%), linear-gradient(to right, #FF0000 0%, #FFFF00 17%, #00FF00 33%, #00FFFF 50%, #0000FF 67%, #FF00FF 83%, #FF0000 100%)',
        }}
      />

      {/* Color Harmony Generator + WCAG 2.1 Contrast & Print Ink (TAC) */}
      {(() => {
        const harmonyColors = generateColorHarmony(activeHex, harmonyScheme);
        const contrastRefBg = target === 'fill' ? (strokeNone ? '#FFFFFF' : strokeHex) : (fillNone ? '#FFFFFF' : fillHex);
        const wcag = evaluateWcagContrast(activeHex, contrastRefBg);
        const ink = getPrintInkCoverage(activeHex);
        return (
          <div className="pt-2 border-t border-[var(--vm-border-subtle)] space-y-2">
            <div className="flex items-center justify-between gap-1.5">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--vm-text-muted)]">
                Color Harmony
              </span>
              <div className="flex items-center gap-1">
                <select
                  aria-label="Color Harmony Scheme"
                  value={harmonyScheme}
                  onChange={(e) => setHarmonyScheme(e.target.value as ColorHarmonyScheme)}
                  className="px-1.5 py-0.5 rounded-xs bg-[var(--vm-bg-app)] border border-[var(--vm-border)] text-[10px]"
                >
                  <option value="analogous">Analogous</option>
                  <option value="complementary">Complementary</option>
                  <option value="triadic">Triadic</option>
                  <option value="split-complementary">Split-Comp</option>
                  <option value="tetradic">Tetradic</option>
                  <option value="monochromatic">Tints &amp; Shades</option>
                </select>
                <button
                  type="button"
                  onClick={() =>
                    onCommitDoc((d) => {
                      for (const hex of harmonyColors) {
                        if (!d.swatches.some((s) => s.color.toUpperCase() === hex.toUpperCase())) {
                          d.swatches.push({ id: nextId('sw'), name: `${harmonyScheme} ${hex}`, color: hex, custom: true });
                        }
                      }
                    }, `Save ${harmonyScheme} Harmony`)
                  }
                  title="Add Harmony Colors to Swatches"
                  className="px-1.5 py-0.5 rounded-xs bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] hover:border-sky-500 text-[10px]"
                >
                  +Swatches
                </button>
              </div>
            </div>

            <div className="grid grid-cols-5 gap-1">
              {harmonyColors.map((hex, idx) => (
                <button
                  key={`${hex}_${idx}`}
                  type="button"
                  onClick={() => applyHex(hex)}
                  title={`Apply ${hex} to ${target}`}
                  className="h-5 rounded-[2px] border border-white/15 hover:scale-[1.04] transition-transform relative"
                  style={{ backgroundColor: hex }}
                >
                  {hex.toUpperCase() === activeHex.toUpperCase() && (
                    <span className="absolute inset-x-1 bottom-0.5 h-0.5 bg-white/90" />
                  )}
                </button>
              ))}
            </div>

            <div className="flex items-center justify-between gap-2 text-[10px] pt-0.5">
              <div className="flex items-center gap-1.5 text-[var(--vm-text-secondary)]">
                <span className="text-[var(--vm-text-muted)]">Contrast:</span>
                <span className="font-mono-tabular font-semibold text-[var(--vm-text-primary)]">{wcag.ratio}:1</span>
                <span
                  className={`font-mono-tabular font-semibold ${
                    wcag.aaaNormal
                      ? 'text-emerald-400'
                      : wcag.aaNormal
                        ? 'text-sky-400'
                        : wcag.aaLarge
                          ? 'text-amber-400'
                          : 'text-rose-400'
                  }`}
                >
                  {wcag.grade}
                </span>
              </div>
              <div
                className={`font-mono-tabular ${ink.exceedsTacLimit ? 'text-amber-400 font-semibold' : 'text-[var(--vm-text-muted)]'}`}
                title="CMYK Total Area Coverage (recommended <= 300% for offset print)"
              >
                TAC {ink.totalInkPct}%{ink.exceedsTacLimit ? '!' : ''}
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};

export const SwatchesPanel: React.FC<SharedPanelProps> = ({
  doc,
  selectedObjects,
  onCommitDoc,
  onUpdateSelected,
  onApplyGradient,
  defaultFillColor = '#38BDF8',
  defaultStrokeColor = '#0F172A',
  activeSwatchTarget,
  onChangeSwatchTarget,
  onChangeDefaultFill,
  onChangeDefaultStroke,
  onOpenRecolor,
  onCreatePattern,
  onUpdateGlobalSwatch,
  onStatus,
}) => {
  const [importError, setImportError] = useState<string | null>(null);
  const [localTarget, setLocalTarget] = useState<'fill' | 'stroke'>('fill');
  const [editingGlobalId, setEditingGlobalId] = useState<string | null>(null);
  const [filterKind, setFilterKind] = useState<'all' | 'colors' | 'gradients' | 'patterns'>('all');
  const [viewMode, setViewMode] = useState<'small' | 'large' | 'list'>('small');
  const target = activeSwatchTarget ?? localTarget;
  const setTarget = (t: 'fill' | 'stroke') => {
    setLocalTarget(t);
    onChangeSwatchTarget?.(t);
  };

  const handleSaveCurrent = () => {
    const obj = selectedObjects[0];
    const sourceColor =
      target === 'stroke' ? obj?.stroke.color ?? defaultStrokeColor : obj?.fill.color ?? defaultFillColor;
    const color = normalizeHex(sourceColor);
    onCommitDoc((d) => {
      d.swatches.push({ id: nextId('sw'), name: color, color, custom: true, isGlobal: true });
    }, 'Save Global Swatch');
  };

  const handleAddColorGroup = () => {
    const baseColors = selectedObjects.length > 0
      ? Array.from(new Set(selectedObjects.map((o) => normalizeHex(o.fill.color))))
      : ['#1A73E8', '#38BDF8', '#0EA5E9'];
    onCommitDoc((d) => {
      baseColors.forEach((hex, idx) => {
        if (!d.swatches.some((s) => normalizeHex(s.color) === hex)) {
          d.swatches.push({ id: nextId('sw'), name: `Group ${idx + 1} ${hex}`, color: hex, custom: true, isGlobal: true });
        }
      });
    }, 'Add Swatch Group');
    onStatus?.(`Added ${baseColors.length} swatch(es) to document palette.`);
  };

  const handleDeleteUnused = () => {
    const usedHexes = new Set<string>();
    const usedGlobalIds = new Set<string>();
    for (const o of Object.values(doc.objects)) {
      if (o.fill?.type === 'solid') {
        usedHexes.add(normalizeHex(o.fill.color));
        if (o.fill.globalSwatchId) usedGlobalIds.add(o.fill.globalSwatchId);
      }
      if (o.stroke?.type === 'solid') {
        usedHexes.add(normalizeHex(o.stroke.color));
        if (o.stroke.globalSwatchId) usedGlobalIds.add(o.stroke.globalSwatchId);
      }
    }
    const before = doc.swatches.length;
    onCommitDoc((d) => {
      d.swatches = d.swatches.filter(
        (s) => !s.custom || usedGlobalIds.has(s.id) || usedHexes.has(normalizeHex(s.color))
      );
    }, 'Delete Unused Swatches');
    const removed = before - doc.swatches.filter((s) => !s.custom || usedGlobalIds.has(s.id) || usedHexes.has(normalizeHex(s.color))).length;
    onStatus?.(`Removed ${removed} unused custom swatch(es).`);
  };

  const applySwatch = (sw: { id: string; name: string; color: string; isGlobal?: boolean }) => {
    if (selectedObjects.length > 0) {
      if (target === 'stroke') {
        onUpdateSelected(
          (o) => ({
            stroke: {
              ...o.stroke,
              type: 'solid',
              color: sw.color,
              width: Math.max(1, o.stroke.width),
              globalSwatchId: sw.isGlobal ? sw.id : undefined,
            },
          }),
          `Apply Stroke Swatch ${sw.name}`
        );
      } else {
        onUpdateSelected(
          { fill: { type: 'solid', color: sw.color, globalSwatchId: sw.isGlobal ? sw.id : undefined } },
          `Apply Swatch ${sw.name}`
        );
      }
    } else {
      if (target === 'stroke') onChangeDefaultStroke?.(sw.color);
      else onChangeDefaultFill?.(sw.color);
    }
  };

  const handleExportVmase = () => {
    const content = serializeVmase(doc.swatches, `${doc.name} Swatches`);
    const filename = `${doc.name}-palette.vmase`;
    void saveLocalFileWithDialog({
      suggestedName: filename,
      mimeType: 'application/json',
      extension: 'vmase',
      description: 'VECTOR MASTER Swatch Palette (*.vmase)',
      title: 'Save Swatch Palette',
      content,
      forceDialog: true,
      preserveLastPath: false,
      allowDirectDownloadFallback: true,
    }).then((res) => {
      if (res.canceled) onStatus?.('Save cancelled');
      else if (res.ok) onStatus?.(`Saved ${res.location || filename}`);
      else if (res.error) onStatus?.(res.error);
    });
  };

  const editingSwatch = editingGlobalId ? doc.swatches.find((s) => s.id === editingGlobalId) : undefined;
  const docGradList = Object.values(doc.gradients ?? {});
  const gradients = docGradList.length > 0 ? docGradList : GRADIENT_PRESETS;
  const patterns = Object.values(doc.patterns ?? BUILTIN_PATTERNS);

  return (
    <div className="p-2.5 space-y-2.5 text-xs">
      {importError && (
        <div className="p-2 rounded bg-rose-500/15 border border-rose-500/30 text-rose-300 text-[11px]">
          {importError}
        </div>
      )}

      {/* Top Action Bar */}
      <div className="flex items-center justify-between gap-1 flex-wrap">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={handleSaveCurrent}
            title="Add Selected Fill/Stroke as Global Swatch"
            className="px-2 py-1 rounded bg-sky-600 hover:bg-sky-500 text-white text-[10px] font-medium flex items-center gap-1"
          >
            <Plus className="w-3 h-3" /> Swatch
          </button>
          <button
            type="button"
            onClick={handleAddColorGroup}
            title="Add Color Group from Selection"
            className="p-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] hover:border-sky-500"
          >
            <FolderPlus className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={handleDeleteUnused}
            title="Delete Unused Custom Swatches"
            className="p-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] hover:border-rose-500 text-rose-400"
          >
            <Trash2 className="w-3 h-3" />
          </button>
          <div className="flex rounded bg-[var(--vm-bg-elevated)] p-0.5 border border-[var(--vm-border)]">
            <button
              type="button"
              onClick={() => setTarget('fill')}
              className={`px-1.5 py-0.5 rounded text-[10px] ${target === 'fill' ? 'bg-sky-600 text-white' : 'text-[var(--vm-text-secondary)]'}`}
            >
              Fill
            </button>
            <button
              type="button"
              onClick={() => setTarget('stroke')}
              className={`px-1.5 py-0.5 rounded text-[10px] ${target === 'stroke' ? 'bg-sky-600 text-white' : 'text-[var(--vm-text-secondary)]'}`}
            >
              Stroke
            </button>
          </div>
        </div>
        <div className="flex items-center gap-1">
          {onOpenRecolor && (
            <button
              type="button"
              onClick={onOpenRecolor}
              title="Recolor Artwork"
              className="px-1.5 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] hover:border-sky-500 text-[10px] font-medium"
            >
              Recolor
            </button>
          )}
          <label className="p-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] cursor-pointer hover:border-sky-500" title="Import .vmase / JSON Palette">
            <Upload className="w-3 h-3" />
            <input
              type="file"
              accept=".vmase,.json"
              className="hidden"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (!file) return;
                try {
                  setImportError(null);
                  const imported = parseVmaseOrPaletteJson(await file.text());
                  if (imported.length === 0) {
                    setImportError('No valid colors found in palette file.');
                    return;
                  }
                  onCommitDoc((d) => {
                    imported.forEach((sw) => {
                      const hex = parseCssColorToHex(sw.color);
                      d.swatches.push({
                        id: nextId('sw'),
                        name: sw.name || hex,
                        color: hex,
                        custom: true,
                        isGlobal: sw.isGlobal,
                        isSpot: sw.isSpot,
                      });
                    });
                  }, 'Import .vmase Palette');
                  onStatus?.(`Imported ${imported.length} swatches from ${file.name}`);
                } catch {
                  setImportError('Invalid .vmase / JSON palette file.');
                }
              }}
            />
          </label>
          <button
            type="button"
            onClick={handleExportVmase}
            title="Export .vmase Swatch Palette"
            className="p-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] hover:border-sky-500"
          >
            <Download className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* Filter & View Mode Row */}
      <div className="flex items-center justify-between gap-1 border-b border-[var(--vm-border-subtle)] pb-1.5">
        <div className="flex items-center gap-0.5">
          {(
            [
              ['all', 'All'],
              ['colors', 'Colors'],
              ['gradients', 'Grads'],
              ['patterns', 'Pats'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setFilterKind(id)}
              className={`px-1.5 py-0.5 rounded text-[10px] font-medium ${
                filterKind === id
                  ? 'bg-sky-500/20 text-sky-300 border border-sky-500/40'
                  : 'text-[var(--vm-text-muted)] hover:text-[var(--vm-text-primary)]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            title="Small Thumbnails"
            onClick={() => setViewMode('small')}
            className={`p-1 rounded ${viewMode === 'small' ? 'bg-sky-500/20 text-sky-300' : 'text-[var(--vm-text-muted)]'}`}
          >
            <Grid className="w-3 h-3" />
          </button>
          <button
            type="button"
            title="Large Thumbnails"
            onClick={() => setViewMode('large')}
            className={`p-1 rounded ${viewMode === 'large' ? 'bg-sky-500/20 text-sky-300' : 'text-[var(--vm-text-muted)]'}`}
          >
            <LayoutGrid className="w-3 h-3" />
          </button>
          <button
            type="button"
            title="List View"
            onClick={() => setViewMode('list')}
            className={`p-1 rounded ${viewMode === 'list' ? 'bg-sky-500/20 text-sky-300' : 'text-[var(--vm-text-muted)]'}`}
          >
            <List className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* Color Swatches */}
      {(filterKind === 'all' || filterKind === 'colors') && (
        <div
          className={
            viewMode === 'list'
              ? 'space-y-1 max-h-48 overflow-y-auto'
              : viewMode === 'large'
                ? 'grid grid-cols-4 gap-1.5'
                : 'grid grid-cols-6 gap-1.5'
          }
        >
          {doc.swatches.map((sw) =>
            viewMode === 'list' ? (
              <div
                key={sw.id}
                onClick={() => applySwatch(sw)}
                onDoubleClick={() => setEditingGlobalId(sw.id)}
                className="flex items-center justify-between gap-2 px-1.5 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] hover:border-sky-500 cursor-pointer"
              >
                <span className="flex items-center gap-2 min-w-0">
                  <span className="w-4 h-4 rounded-xs border border-white/20 shrink-0" style={{ backgroundColor: sw.color }} />
                  <span className="truncate text-[11px]">{sw.name}</span>
                </span>
                <span className="flex items-center gap-1 shrink-0 font-mono-tabular text-[9px] text-[var(--vm-text-muted)]">
                  {sw.isGlobal && <span className="text-emerald-400">G</span>}
                  {sw.isSpot && <span className="text-sky-400">S</span>}
                  <span>{doc.colorMode}</span>
                </span>
              </div>
            ) : (
              <div key={sw.id} className="group relative">
                <button
                  type="button"
                  title={`${sw.name}${sw.isGlobal ? ' (Global)' : ''}${sw.isSpot ? ' (Spot Ink)' : ''} — Double-click to live-edit`}
                  onClick={() => applySwatch(sw)}
                  onDoubleClick={() => setEditingGlobalId(sw.id)}
                  className="w-full aspect-square rounded border border-white/20 hover:scale-105 transition-transform relative overflow-hidden"
                  style={{ backgroundColor: sw.color }}
                >
                  {sw.isGlobal && (
                    <span
                      aria-label="Global Swatch"
                      className="absolute bottom-0 left-0 w-0 h-0 border-b-[9px] border-r-[9px] border-b-white border-r-transparent"
                    />
                  )}
                  {sw.isSpot && (
                    <span
                      aria-label="Spot Color"
                      className="absolute bottom-0 right-0 w-2.5 h-2.5 bg-white text-[7px] font-bold text-slate-900 flex items-center justify-center leading-none rounded-tl-xs"
                    >
                      S
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  title={sw.isGlobal ? 'Unmark Global Swatch' : 'Make Global Swatch'}
                  onClick={() =>
                    onCommitDoc((d) => {
                      const found = d.swatches.find((x) => x.id === sw.id);
                      if (found) found.isGlobal = !found.isGlobal;
                    }, 'Toggle Global Swatch')
                  }
                  className={`hidden group-hover:flex absolute -bottom-1 -left-1 w-4 h-4 rounded-full items-center justify-center text-[8px] font-bold border ${
                    sw.isGlobal
                      ? 'bg-emerald-500 text-white border-white/40'
                      : 'bg-[var(--vm-bg-panel)] text-[var(--vm-text-secondary)] border-[var(--vm-border)]'
                  }`}
                >
                  G
                </button>
                <button
                  type="button"
                  title={sw.isSpot ? 'Unmark Spot Ink' : 'Mark as Spot Ink'}
                  onClick={() =>
                    onCommitDoc((d) => {
                      const found = d.swatches.find((x) => x.id === sw.id);
                      if (found) found.isSpot = !found.isSpot;
                    }, 'Toggle Spot Swatch')
                  }
                  className={`hidden group-hover:flex absolute -top-1 -left-1 w-4 h-4 rounded-full items-center justify-center text-[8px] font-bold border ${
                    sw.isSpot
                      ? 'bg-sky-500 text-white border-white/40'
                      : 'bg-[var(--vm-bg-panel)] text-[var(--vm-text-secondary)] border-[var(--vm-border)]'
                  }`}
                >
                  S
                </button>
                {sw.custom && (
                  <button
                    type="button"
                    title="Delete Swatch"
                    onClick={() =>
                      onCommitDoc((d) => {
                        d.swatches = d.swatches.filter((x) => x.id !== sw.id);
                      }, 'Delete Swatch')
                    }
                    className="hidden group-hover:flex absolute -top-1 -right-1 w-4 h-4 rounded-full bg-rose-600 text-white items-center justify-center text-[9px]"
                  >
                    ×
                  </button>
                )}
              </div>
            )
          )}
        </div>
      )}

      {editingSwatch && (
        <div className="p-2 rounded bg-[var(--vm-bg-elevated)] border border-sky-500/50 flex items-center justify-between gap-2">
          <span className="text-[11px] truncate text-[var(--vm-text-secondary)]">
            Live Edit: <strong className="text-[var(--vm-text-primary)]">{editingSwatch.name}</strong>
          </span>
          <div className="flex items-center gap-1.5 shrink-0">
            <input
              type="color"
              value={normalizeHex(editingSwatch.color)}
              onChange={(e) => onUpdateGlobalSwatch?.(editingSwatch.id, e.target.value)}
              className="w-7 h-6 rounded border border-[var(--vm-border)] bg-transparent cursor-pointer"
            />
            <button
              type="button"
              onClick={() => setEditingGlobalId(null)}
              className="px-1.5 py-0.5 rounded bg-[var(--vm-bg-panel)] border border-[var(--vm-border)] text-[10px]"
            >
              Done
            </button>
          </div>
        </div>
      )}

      {/* Gradients Section */}
      {(filterKind === 'all' || filterKind === 'gradients') && (
        <div className="pt-1.5 border-t border-[var(--vm-border-subtle)] space-y-1.5">
          <span className="text-[11px] font-semibold text-[var(--vm-text-secondary)]">Gradient Swatches</span>
          <div className={viewMode === 'list' ? 'space-y-1' : 'grid grid-cols-4 gap-1.5'}>
            {gradients.slice(0, 8).map((g) => {
              const cssStops = g.stops.map((s) => `${s.color} ${Math.round(s.offset * 100)}%`).join(', ');
              const bg =
                g.type === 'radial'
                  ? `radial-gradient(circle, ${cssStops})`
                  : `linear-gradient(${g.angle ?? 45}deg, ${cssStops})`;
              return (
                <button
                  key={g.id}
                  type="button"
                  disabled={selectedObjects.length === 0}
                  onClick={() => onApplyGradient(g)}
                  title={`Apply Gradient: ${g.name}`}
                  className={
                    viewMode === 'list'
                      ? 'w-full px-1.5 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] hover:border-sky-500 flex items-center gap-2 disabled:opacity-45'
                      : 'h-6 rounded border border-white/15 hover:border-sky-400 disabled:opacity-45'
                  }
                  style={viewMode === 'list' ? undefined : { background: bg }}
                >
                  {viewMode === 'list' && (
                    <>
                      <span className="w-6 h-3.5 rounded-xs shrink-0 border border-white/15" style={{ background: bg }} />
                      <span className="text-[11px] truncate">{g.name}</span>
                    </>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Vector Pattern Swatches */}
      {(filterKind === 'all' || filterKind === 'patterns') && (
        <div className="pt-1.5 border-t border-[var(--vm-border-subtle)] space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-[var(--vm-text-secondary)]">Pattern Swatches</span>
            {onCreatePattern && (
              <button
                type="button"
                disabled={selectedObjects.length === 0}
                onClick={onCreatePattern}
                className="px-2 py-0.5 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] hover:border-sky-500 text-[10px] disabled:opacity-40"
              >
                + Pattern
              </button>
            )}
          </div>
          <div className={viewMode === 'list' ? 'space-y-1' : 'grid grid-cols-4 gap-1.5'}>
            {patterns.map((pat) => {
              const tilePreview = `data:image/svg+xml;utf8,${encodeURIComponent(
                `<svg xmlns="http://www.w3.org/2000/svg" width="${pat.width}" height="${pat.height}" viewBox="0 0 ${pat.width} ${pat.height}"><defs>${renderPatternDefToSvg(pat, 'sw_pat')}</defs><rect width="100%" height="100%" fill="url(#sw_pat)" /></svg>`
              )}`;
              return (
                <button
                  key={pat.id}
                  type="button"
                  title={`Apply Pattern: ${pat.name} (${pat.tileMode})`}
                  disabled={selectedObjects.length === 0}
                  onClick={() =>
                    onUpdateSelected(
                      { fill: { type: 'pattern', color: '#38BDF8', patternId: pat.id } },
                      `Pattern: ${pat.name}`
                    )
                  }
                  className={
                    viewMode === 'list'
                      ? 'w-full px-1.5 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] hover:border-sky-500 flex items-center gap-2 disabled:opacity-45'
                      : 'p-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] hover:border-sky-500 text-center space-y-0.5 disabled:opacity-45'
                  }
                >
                  <div
                    className={viewMode === 'list' ? 'h-4 w-6 rounded-xs border border-white/10 shrink-0' : 'h-6 w-full rounded-xs border border-white/10'}
                    style={{ backgroundImage: `url("${tilePreview}")`, backgroundSize: '14px 14px' }}
                  />
                  <div className={viewMode === 'list' ? 'text-[11px] truncate' : 'text-[9px] truncate'}>{pat.name}</div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className="text-[10px] text-[var(--vm-text-muted)]">
        <span className="font-mono-tabular font-semibold text-emerald-400">G</span> Global live-link ·{' '}
        <span className="font-mono-tabular font-semibold text-sky-400">S</span> Spot ink · <span className="font-mono-tabular">.vmase</span> palette ready.
      </div>
    </div>
  );
};

export const StrokePanel: React.FC<SharedPanelProps> = ({ selectedObjects, onUpdateSelected, onOutlineStroke }) => {
  const obj = selectedObjects[0];
  if (!obj) return <div className="p-3 text-xs text-[var(--vm-text-muted)]">Select an object to configure stroke settings.</div>;
  const strokeWidthMixed = formatMixedNumeric(selectedObjects, (o) => o.stroke.width, '', 1) === 'Mixed';
  const strokeAlignMixed = resolveMixedValue(selectedObjects, (o) => o.stroke.align ?? 'center');

  return (
    <div className="p-3 space-y-3 text-xs">
      <label className="flex items-center justify-between gap-2">
        <span className="text-[var(--vm-text-secondary)]">Stroke Weight</span>
        <input
          type="number"
          min={0}
          max={100}
          value={strokeWidthMixed ? '' : obj.stroke.width}
          placeholder={strokeWidthMixed ? 'Mixed' : undefined}
          onChange={(e) => {
            if (e.target.value === '') return;
            const w = Math.max(0, Number(e.target.value) || 0);
            onUpdateSelected((o) => ({ stroke: { ...o.stroke, type: w === 0 ? 'none' : 'solid', width: w } }), 'Stroke Weight');
          }}
          className="w-16 px-2 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] text-right font-mono-tabular placeholder:text-[var(--vm-text-muted)]"
        />
      </label>

      <div className="space-y-1">
        <div className="flex items-center justify-between">
          <span className="text-[var(--vm-text-secondary)]">Align Stroke</span>
          {strokeAlignMixed.mixed && <span className="text-[10px] text-[var(--vm-text-muted)]">Mixed</span>}
        </div>
        <div className="grid grid-cols-3 gap-1">
          {(['center', 'inside', 'outside'] as StrokeAlignMode[]).map((align) => {
            const active = !strokeAlignMixed.mixed && strokeAlignMixed.value === align;
            return (
              <button
                key={align}
                type="button"
                onClick={() =>
                  onUpdateSelected((o) => ({ stroke: { ...o.stroke, align } }), `Stroke Align: ${align}`)
                }
                className={`px-2 py-1 rounded border text-[11px] capitalize ${
                  active
                    ? 'bg-sky-600/25 border-sky-500 text-sky-300 font-medium'
                    : 'bg-[var(--vm-bg-elevated)] border-[var(--vm-border)] hover:border-sky-500'
                }`}
              >
                {align}
              </button>
            );
          })}
        </div>
      </div>

      <div className="space-y-1">
        <span className="text-[var(--vm-text-secondary)]">Stroke Presets</span>
        <div className="grid grid-cols-2 gap-1">
          {STROKE_PRESETS.map((sp) => (
            <button
              key={sp.id}
              type="button"
              onClick={() =>
                onUpdateSelected(
                  (o) => ({
                    stroke: {
                      ...o.stroke,
                      type: 'solid',
                      width: sp.width,
                      dashArray: [...sp.dashArray],
                      lineCap: sp.lineCap,
                      startArrow: sp.startArrow,
                      endArrow: sp.endArrow,
                    },
                  }),
                  `Stroke: ${sp.name}`
                )
              }
              className="px-2 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] hover:border-sky-500 text-[10px] flex items-center justify-between"
            >
              <span className="truncate">{sp.name}</span>
              <span className="font-mono-tabular text-[var(--vm-text-muted)]">{sp.width}px</span>
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-1">
        <span className="text-[var(--vm-text-secondary)]">Line Style</span>
        <div className="grid grid-cols-3 gap-1">
          {[
            { label: 'Solid', arr: [] },
            { label: 'Dashed', arr: [10, 6] },
            { label: 'Dotted', arr: [2, 6] },
          ].map((preset) => {
            const dashLen = obj.stroke.dashArray?.length ?? 0;
            const dashFirst = obj.stroke.dashArray?.[0] ?? 0;
            const currentKind = dashLen === 0 ? 'Solid' : dashFirst >= 6 ? 'Dashed' : 'Dotted';
            const isActive = currentKind === preset.label;
            return (
              <button
                key={preset.label}
                type="button"
                onClick={() =>
                  onUpdateSelected(
                    (o) => ({
                      stroke: {
                        ...o.stroke,
                        type: o.stroke.type === 'none' ? 'solid' : o.stroke.type,
                        width: Math.max(1, o.stroke.width),
                        dashArray: preset.arr,
                      },
                    }),
                    `Stroke ${preset.label}`
                  )
                }
                className={`px-2 py-1 rounded border text-[11px] ${
                  isActive
                    ? 'bg-sky-600/25 border-sky-500 text-sky-300 font-medium'
                    : 'bg-[var(--vm-bg-elevated)] border-[var(--vm-border)] hover:border-sky-500'
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <label className="space-y-1">
          <span className="text-[11px] text-[var(--vm-text-muted)]">Cap</span>
          <select
            value={obj.stroke.lineCap}
            onChange={(e) => onUpdateSelected((o) => ({ stroke: { ...o.stroke, lineCap: e.target.value as 'butt' | 'round' | 'square' } }), 'Stroke Cap')}
            className="w-full px-2 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)]"
          >
            <option value="butt">Butt</option>
            <option value="round">Round</option>
            <option value="square">Square</option>
          </select>
        </label>
        <label className="space-y-1">
          <span className="text-[11px] text-[var(--vm-text-muted)]">Join</span>
          <select
            value={obj.stroke.lineJoin}
            onChange={(e) => onUpdateSelected((o) => ({ stroke: { ...o.stroke, lineJoin: e.target.value as 'miter' | 'round' | 'bevel' } }), 'Stroke Join')}
            className="w-full px-2 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)]"
          >
            <option value="miter">Miter</option>
            <option value="round">Round</option>
            <option value="bevel">Bevel</option>
          </select>
        </label>
      </div>

      <label className="flex items-center justify-between gap-2">
        <span className="text-[var(--vm-text-secondary)]">Miter Limit</span>
        <input
          type="number"
          min={1}
          max={40}
          value={obj.stroke.miterLimit}
          onChange={(e) => onUpdateSelected((o) => ({ stroke: { ...o.stroke, miterLimit: Math.max(1, Number(e.target.value) || 4) } }), 'Miter Limit')}
          className="w-16 px-2 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] text-right font-mono-tabular"
        />
      </label>

      <div className="grid grid-cols-2 gap-2">
        <label className="space-y-1">
          <span className="text-[11px] text-[var(--vm-text-muted)]">Start Arrow</span>
          <select
            value={obj.stroke.startArrow}
            onChange={(e) => onUpdateSelected((o) => ({ stroke: { ...o.stroke, startArrow: e.target.value as 'none' | 'arrow' | 'circle' | 'diamond' } }), 'Start Arrow')}
            className="w-full px-2 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)]"
          >
            <option value="none">None</option>
            <option value="arrow">Arrow</option>
            <option value="circle">Circle</option>
            <option value="diamond">Diamond</option>
          </select>
        </label>
        <label className="space-y-1">
          <span className="text-[11px] text-[var(--vm-text-muted)]">End Arrow</span>
          <select
            value={obj.stroke.endArrow}
            onChange={(e) => onUpdateSelected((o) => ({ stroke: { ...o.stroke, endArrow: e.target.value as 'none' | 'arrow' | 'circle' | 'diamond' } }), 'End Arrow')}
            className="w-full px-2 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)]"
          >
            <option value="none">None</option>
            <option value="arrow">Arrow</option>
            <option value="circle">Circle</option>
            <option value="diamond">Diamond</option>
          </select>
        </label>
      </div>

      <div className="space-y-1 pt-1 border-t border-[var(--vm-border-subtle)]">
        <span className="text-[var(--vm-text-secondary)]">Variable Width Profile</span>
        <div className="grid grid-cols-2 gap-1">
          {WIDTH_PROFILE_PRESETS.map((wp) => {
            const isActive =
              (wp.profile.length === 0 && (!obj.stroke.widthProfile || obj.stroke.widthProfile.length === 0)) ||
              (wp.profile.length > 0 && obj.stroke.widthProfile?.length === wp.profile.length);
            return (
              <button
                key={wp.id}
                type="button"
                onClick={() =>
                  onUpdateSelected(
                    (o) => ({
                      stroke: {
                        ...o.stroke,
                        type: o.stroke.type === 'none' ? 'solid' : o.stroke.type,
                        width: Math.max(2, o.stroke.width),
                        widthProfile: wp.profile.length > 0 ? structuredClone(wp.profile) : undefined,
                      },
                    }),
                    `Width Profile: ${wp.name}`
                  )
                }
                className={`px-2 py-1 rounded border text-[10px] ${
                  isActive
                    ? 'bg-sky-600/25 border-sky-500 text-sky-300'
                    : 'bg-[var(--vm-bg-elevated)] border-[var(--vm-border)] hover:border-sky-500'
                }`}
              >
                {wp.name}
              </button>
            );
          })}
        </div>
      </div>

      {/* Vector Brushes (Calligraphic, Art, Pattern, Scatter) */}
      <div className="space-y-1.5 pt-2 border-t border-[var(--vm-border-subtle)]">
        <div className="flex items-center justify-between">
          <span className="text-[var(--vm-text-secondary)]">Vector Brushes</span>
          {obj.stroke.brush && (
            <button
              type="button"
              onClick={() =>
                onUpdateSelected((o) => ({ stroke: { ...o.stroke, brush: undefined } }), 'Clear Brush')
              }
              className="text-[10px] text-rose-400 hover:underline"
            >
              Remove Brush
            </button>
          )}
        </div>
        <div className="grid grid-cols-2 gap-1">
          {VECTOR_BRUSH_PRESETS.map((bp) => {
            const active = obj.stroke.brush?.presetId === bp.id;
            return (
              <button
                key={bp.id}
                type="button"
                onClick={() =>
                  onUpdateSelected(
                    (o) => ({
                      stroke: {
                        ...o.stroke,
                        type: o.stroke.type === 'none' ? 'solid' : o.stroke.type,
                        width: Math.max(2, o.stroke.width),
                        brush: structuredClone(bp.brush),
                      },
                    }),
                    `Brush: ${bp.name}`
                  )
                }
                className={`px-2 py-1 rounded border text-[10px] text-left truncate ${
                  active
                    ? 'bg-sky-600/25 border-sky-500 text-sky-300 font-medium'
                    : 'bg-[var(--vm-bg-elevated)] border-[var(--vm-border)] hover:border-sky-500'
                }`}
              >
                {bp.name}
              </button>
            );
          })}
        </div>
      </div>

      {onOutlineStroke && (
        <div className="pt-2 border-t border-[var(--vm-border-subtle)]">
          <button
            type="button"
            onClick={onOutlineStroke}
            className="w-full py-1.5 rounded bg-[var(--vm-bg-elevated)] hover:bg-sky-500/20 border border-[var(--vm-border)] hover:border-sky-500 font-medium"
          >
            Outline Stroke to Compound Fill
          </button>
        </div>
      )}
    </div>
  );
};

export const AlignPanel: React.FC<SharedPanelProps> = ({
  selectedObjects,
  onAlign,
  onDistribute,
}) => {
  const [alignTarget, setAlignTarget] = useState<'selection' | 'artboard' | 'keyObject'>('artboard');
  const [keyObjectId, setKeyObjectId] = useState<string>('');
  const [spacingPx, setSpacingPx] = useState<number>(16);

  const resolvedKeyId =
    alignTarget === 'keyObject' && selectedObjects.length >= 2
      ? selectedObjects.some((o) => o.id === keyObjectId)
        ? keyObjectId
        : selectedObjects[0].id
      : null;

  const toArtboard = alignTarget === 'artboard';

  return (
    <div className="p-3 space-y-3 text-xs">
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[var(--vm-text-secondary)] whitespace-nowrap">Align To</span>
          <div className="flex rounded bg-[var(--vm-bg-elevated)] p-0.5 border border-[var(--vm-border)]">
            {(
              [
                ['selection', 'Selection'],
                ['keyObject', 'Key'],
                ['artboard', 'Artboard'],
              ] as Array<['selection' | 'artboard' | 'keyObject', string]>
            ).map(([id, lbl]) => (
              <button
                key={id}
                type="button"
                onClick={() => setAlignTarget(id)}
                className={`px-2 py-0.5 rounded text-[10px] whitespace-nowrap shrink-0 transition-colors ${
                  alignTarget === id
                    ? 'bg-sky-600 text-white'
                    : 'text-[var(--vm-text-secondary)] hover:text-[var(--vm-text-primary)]'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>
        </div>

        {alignTarget === 'keyObject' && (
          <div className="space-y-1">
            {selectedObjects.length < 2 ? (
              <div className="text-[10px] text-[var(--vm-text-muted)]">
                Select 2+ objects to pin a key object.
              </div>
            ) : (
              <label className="flex items-center gap-2 text-[11px]">
                <span className="text-[var(--vm-text-muted)] whitespace-nowrap">Key Object</span>
                <select
                  value={resolvedKeyId ?? ''}
                  onChange={(e) => setKeyObjectId(e.target.value)}
                  className="flex-1 min-w-0 px-2 py-1 rounded bg-[var(--vm-bg-app)] border border-sky-500/60 text-[11px]"
                >
                  {selectedObjects.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.name || o.type} ({Math.round(o.width)}×{Math.round(o.height)})
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
        )}
      </div>

      <div className="grid grid-cols-3 gap-1.5">
        {(['left', 'center', 'right', 'top', 'middle', 'bottom'] as AlignMode[]).map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => onAlign(m, toArtboard, resolvedKeyId)}
            className="px-2 py-1.5 rounded bg-[var(--vm-bg-elevated)] hover:bg-sky-500/20 border border-[var(--vm-border)] capitalize text-[11px] whitespace-nowrap"
          >
            {m}
          </button>
        ))}
      </div>

      <div className="pt-2 border-t border-[var(--vm-border-subtle)] space-y-2">
        <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--vm-text-muted)]">
          Distribute Objects
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => onDistribute('horizontal')}
            className="px-2 py-1.5 rounded bg-[var(--vm-bg-elevated)] hover:bg-sky-500/20 border border-[var(--vm-border)] text-[11px] whitespace-nowrap"
          >
            Distribute H
          </button>
          <button
            type="button"
            onClick={() => onDistribute('vertical')}
            className="px-2 py-1.5 rounded bg-[var(--vm-bg-elevated)] hover:bg-sky-500/20 border border-[var(--vm-border)] text-[11px] whitespace-nowrap"
          >
            Distribute V
          </button>
        </div>
      </div>

      <div className="pt-2 border-t border-[var(--vm-border-subtle)] space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--vm-text-muted)]">
            Distribute Spacing
          </span>
          <div className="flex items-center gap-1">
            <input
              type="number"
              min={0}
              max={500}
              value={spacingPx}
              aria-label="Spacing value in pixels"
              onChange={(e) => setSpacingPx(Math.max(0, Number(e.target.value) || 0))}
              className="w-16 px-1.5 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] font-mono-tabular text-[11px]"
            />
            <span className="text-[10px] text-[var(--vm-text-muted)]">px</span>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => onDistribute('horizontal', spacingPx, resolvedKeyId)}
            className="px-2 py-1.5 rounded bg-sky-600/20 hover:bg-sky-600/35 border border-sky-500/50 text-sky-300 text-[11px] whitespace-nowrap"
          >
            Space H ({spacingPx}px)
          </button>
          <button
            type="button"
            onClick={() => onDistribute('vertical', spacingPx, resolvedKeyId)}
            className="px-2 py-1.5 rounded bg-sky-600/20 hover:bg-sky-600/35 border border-sky-500/50 text-sky-300 text-[11px] whitespace-nowrap"
          >
            Space V ({spacingPx}px)
          </button>
        </div>
      </div>
    </div>
  );
};

export const PathfinderPanel: React.FC<SharedPanelProps> = ({
  selectedObjects,
  onPathfinder,
  onApplyLiveCompound,
  onOffsetPath,
  onOutlineStroke,
  onSimplifyPath,
  onUpdateBlendSteps,
  onJoinPaths,
  onAverageAnchors,
  onAddAnchorPoints,
  onSplitIntoGrid,
  onExpandAppearance,
  onConvertLivePaint,
}) => {
  const [offsetDist, setOffsetDist] = useState(8);
  const [simplifyTol, setSimplifyTol] = useState(2.5);
  const firstBlend = selectedObjects.find((o) => Boolean(o.blendGroup))?.blendGroup;
  const [blendSteps, setBlendSteps] = useState<number>(firstBlend?.steps ?? 5);

  useEffect(() => {
    if (firstBlend?.steps) {
      setBlendSteps(firstBlend.steps);
    }
  }, [firstBlend?.steps]);

  const ops: Array<{ id: PathfinderOp; label: string }> = [
    { id: 'unite', label: 'Unite' },
    { id: 'minus-front', label: 'Minus Front' },
    { id: 'minus-back', label: 'Minus Back' },
    { id: 'intersect', label: 'Intersect' },
    { id: 'exclude', label: 'Exclude' },
    { id: 'divide', label: 'Divide' },
    { id: 'trim', label: 'Trim' },
    { id: 'merge', label: 'Merge' },
    { id: 'crop', label: 'Crop' },
    { id: 'outline', label: 'Outline' },
  ];

  return (
    <div className="p-3 space-y-3 text-xs">
      <div className="space-y-2">
        <p className="text-[11px] text-[var(--vm-text-muted)]">
          {selectedObjects.length < 2
            ? 'Select 2 or more shapes to combine boolean geometry.'
            : `${selectedObjects.length} shapes ready for Pathfinder operation.`}
        </p>
        <div className="grid grid-cols-2 gap-1.5">
          {ops.map((op) => (
            <button
              key={op.id}
              type="button"
              disabled={selectedObjects.length < 2}
              onClick={() => onPathfinder(op.id)}
              className="px-2.5 py-1.5 rounded bg-[var(--vm-bg-elevated)] hover:bg-sky-500/20 border border-[var(--vm-border)] text-left font-medium disabled:opacity-40"
            >
              {op.label}
            </button>
          ))}
        </div>
      </div>

      {onApplyLiveCompound && (
        <div className="pt-2.5 border-t border-[var(--vm-border-subtle)] space-y-1.5">
          <div className="text-[11px] font-semibold text-[var(--vm-text-secondary)]">Live Compound (Non-Destructive)</div>
          <div className="grid grid-cols-2 gap-1">
            {(
              [
                ['unite', 'Compound Unite'],
                ['subtract', 'Compound Subtract'],
                ['intersect', 'Compound Intersect'],
                ['exclude', 'Compound Exclude'],
              ] as const
            ).map(([op, label]) => (
              <button
                key={op}
                type="button"
                disabled={selectedObjects.length < 2}
                onClick={() => onApplyLiveCompound(op)}
                className="px-2 py-1 rounded bg-[var(--vm-bg-elevated)] hover:border-sky-500 border border-[var(--vm-border)] text-[10px] text-left disabled:opacity-40"
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* CAD Path Operations & Live Paint */}
      <div className="pt-2.5 border-t border-[var(--vm-border-subtle)] space-y-2">
        <div className="text-[11px] font-semibold text-[var(--vm-text-secondary)]">Path Utilities &amp; Precision</div>
        <div className="flex items-center gap-1.5">
          <span className="text-[11px] text-[var(--vm-text-muted)] shrink-0">Offset (px)</span>
          <input
            type="number"
            step={1}
            min={-120}
            max={120}
            value={offsetDist}
            onChange={(e) => setOffsetDist(Number(e.target.value) || 0)}
            className="w-16 px-1.5 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] text-right font-mono-tabular"
          />
          <button
            type="button"
            disabled={selectedObjects.length === 0 || !onOffsetPath}
            onClick={() => onOffsetPath?.(offsetDist)}
            className="flex-1 py-1 px-2 rounded bg-[var(--vm-bg-elevated)] hover:bg-sky-500/20 border border-[var(--vm-border)] disabled:opacity-40 font-medium"
          >
            Offset Path
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <span className="text-[11px] text-[var(--vm-text-muted)] shrink-0">Simplify</span>
          <input
            type="number"
            step={0.5}
            min={0.5}
            max={20}
            value={simplifyTol}
            onChange={(e) => setSimplifyTol(Math.max(0.5, Number(e.target.value) || 2.5))}
            className="w-16 px-1.5 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] text-right font-mono-tabular"
            title="Simplification Tolerance (px)"
          />
          <button
            type="button"
            disabled={selectedObjects.length === 0 || !onSimplifyPath}
            onClick={() => onSimplifyPath?.(simplifyTol)}
            className="flex-1 py-1 px-2 rounded bg-[var(--vm-bg-elevated)] hover:bg-sky-500/20 border border-[var(--vm-border)] disabled:opacity-40 font-medium"
          >
            Simplify
          </button>
        </div>

        <div className="grid grid-cols-2 gap-1">
          <button
            type="button"
            disabled={selectedObjects.length < 2 || !onJoinPaths}
            onClick={() => onJoinPaths?.()}
            className="px-2 py-1 rounded bg-[var(--vm-bg-elevated)] hover:bg-sky-500/20 border border-[var(--vm-border)] disabled:opacity-40 text-[11px]"
          >
            Join Paths (Ctrl+J)
          </button>
          <button
            type="button"
            disabled={selectedObjects.length === 0 || !onAverageAnchors}
            onClick={() => onAverageAnchors?.()}
            className="px-2 py-1 rounded bg-[var(--vm-bg-elevated)] hover:bg-sky-500/20 border border-[var(--vm-border)] disabled:opacity-40 text-[11px]"
          >
            Average Anchors
          </button>
          <button
            type="button"
            disabled={selectedObjects.length === 0 || !onAddAnchorPoints}
            onClick={() => onAddAnchorPoints?.()}
            className="px-2 py-1 rounded bg-[var(--vm-bg-elevated)] hover:bg-sky-500/20 border border-[var(--vm-border)] disabled:opacity-40 text-[11px]"
          >
            Add Midpoints
          </button>
          <button
            type="button"
            disabled={selectedObjects.length === 0 || !onSplitIntoGrid}
            onClick={() => onSplitIntoGrid?.(2, 2)}
            className="px-2 py-1 rounded bg-[var(--vm-bg-elevated)] hover:bg-sky-500/20 border border-[var(--vm-border)] disabled:opacity-40 text-[11px]"
          >
            Split 2×2 Grid
          </button>
          <button
            type="button"
            disabled={selectedObjects.length === 0 || !onOutlineStroke}
            onClick={() => onOutlineStroke?.()}
            className="px-2 py-1 rounded bg-[var(--vm-bg-elevated)] hover:bg-sky-500/20 border border-[var(--vm-border)] disabled:opacity-40 text-[11px]"
          >
            Outline Stroke
          </button>
          <button
            type="button"
            disabled={selectedObjects.length === 0 || !onExpandAppearance}
            onClick={() => onExpandAppearance?.()}
            className="px-2 py-1 rounded bg-[var(--vm-bg-elevated)] hover:bg-sky-500/20 border border-[var(--vm-border)] disabled:opacity-40 text-[11px]"
          >
            Expand Appear.
          </button>
        </div>

        {onConvertLivePaint && (
          <button
            type="button"
            disabled={selectedObjects.length === 0}
            onClick={() => onConvertLivePaint('medium')}
            className="w-full py-1.5 rounded bg-sky-600/20 hover:bg-sky-600/35 border border-sky-500/40 text-sky-300 disabled:opacity-40 font-medium text-[11px]"
          >
            Make Live Paint Group (K)
          </button>
        )}
      </div>

      {firstBlend && firstBlend.sourceAId && firstBlend.sourceBId && onUpdateBlendSteps && (
        <div className="pt-2.5 border-t border-[var(--vm-border-subtle)] space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-[var(--vm-text-secondary)]">Blend Steps</span>
            <span className="font-mono-tabular text-[11px] text-sky-400">{blendSteps}</span>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="range"
              min={1}
              max={24}
              value={blendSteps}
              onChange={(e) => setBlendSteps(Math.max(1, Number(e.target.value) || 1))}
              className="flex-1 accent-sky-500"
            />
            <button
              type="button"
              onClick={() => onUpdateBlendSteps(firstBlend.sourceAId!, firstBlend.sourceBId!, blendSteps)}
              className="px-2 py-1 rounded bg-sky-600 hover:bg-sky-500 text-white text-[11px] font-medium"
            >
              Update
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export const GradientPanel: React.FC<SharedPanelProps> = ({
  doc,
  selectedObjects,
  onCommitDoc,
  onUpdateSelected,
  onApplyGradient,
}) => {
  const [activeMeshNodeIdx, setActiveMeshNodeIdx] = useState(0);
  const obj = selectedObjects[0];
  const activeGrad =
    obj?.fill.type === 'gradient' && obj.fill.gradientId ? doc.gradients[obj.fill.gradientId] : undefined;

  const applyMeshPreset = (gridSize: 2 | 3 | 4) => {
    if (!obj) return;
    const mesh = createMeshGridNodes(gridSize, gridSize, ['#38BDF8', '#A855F7', '#10B981', '#F59E0B']);
    onUpdateSelected(
      {
        fill: {
          type: 'mesh',
          color: '#38BDF8',
          mesh,
        },
      },
      `Apply ${gridSize}×${gridSize} Mesh Gradient`
    );
  };

  return (
    <div className="p-3 space-y-3 text-xs">
      <div className="space-y-1.5">
        <span className="text-[11px] font-semibold text-[var(--vm-text-secondary)]">Gradient Presets</span>
        <div className="grid grid-cols-2 gap-1.5">
          {GRADIENT_PRESETS.map((gp) => {
            const cssGrad =
              gp.type === 'radial'
                ? `radial-gradient(circle, ${gp.stops.map((s) => `${s.color} ${s.offset * 100}%`).join(', ')})`
                : `linear-gradient(${gp.angle}deg, ${gp.stops.map((s) => `${s.color} ${s.offset * 100}%`).join(', ')})`;
            return (
              <button
                key={gp.id}
                type="button"
                onClick={() => onApplyGradient(gp)}
                className="p-1.5 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] hover:border-sky-500 text-left space-y-1"
              >
                <div className="h-5 rounded" style={{ background: cssGrad }} />
                <div className="text-[10px] truncate">{gp.name}</div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Mesh & Freeform Gradients */}
      <div className="pt-2 border-t border-[var(--vm-border-subtle)] space-y-2">
        <div className="flex items-center justify-between gap-1">
          <span className="text-[11px] font-semibold text-[var(--vm-text-secondary)]">Mesh &amp; Freeform</span>
          <div className="flex items-center gap-1">
            {([2, 3, 4] as const).map((sz) => (
              <button
                key={sz}
                type="button"
                disabled={!obj}
                onClick={() => applyMeshPreset(sz)}
                className="px-1.5 py-0.5 rounded bg-sky-600/20 border border-sky-500/40 text-sky-300 text-[10px] font-mono-tabular disabled:opacity-40"
              >
                {sz}×{sz}
              </button>
            ))}
            <button
              type="button"
              disabled={!obj}
              onClick={() => {
                if (!obj) return;
                const gid = nextId('grad');
                const grad: GradientDef = {
                  id: gid,
                  name: 'Freeform Blend',
                  type: 'freeform',
                  angle: 0,
                  stops: [
                    { id: nextId('st'), offset: 0, color: '#38BDF8', opacity: 1 },
                    { id: nextId('st'), offset: 1, color: '#A855F7', opacity: 1 },
                  ],
                  freeformPoints: [
                    { id: nextId('fp'), xRatio: 0.22, yRatio: 0.25, color: '#38BDF8', opacity: 0.95, radius: 0.65 },
                    { id: nextId('fp'), xRatio: 0.78, yRatio: 0.25, color: '#F43F5E', opacity: 0.9, radius: 0.6 },
                    { id: nextId('fp'), xRatio: 0.28, yRatio: 0.78, color: '#10B981', opacity: 0.9, radius: 0.6 },
                    { id: nextId('fp'), xRatio: 0.75, yRatio: 0.78, color: '#F59E0B', opacity: 0.95, radius: 0.65 },
                  ],
                };
                onApplyGradient(grad);
              }}
              className="px-1.5 py-0.5 rounded bg-violet-600/20 border border-violet-500/40 text-violet-300 text-[10px] disabled:opacity-40"
            >
              Freeform
            </button>
            {obj?.fill.type === 'mesh' && obj.fill.mesh && obj.fill.mesh.rows < 5 && (
              <button
                type="button"
                onClick={() => {
                  const next = subdivideMeshGrid(obj.fill.mesh!, obj.fill.mesh!.rows + 1, obj.fill.mesh!.cols + 1);
                  onUpdateSelected({ fill: { ...obj.fill, mesh: next } }, 'Subdivide Mesh');
                }}
                className="px-1.5 py-0.5 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] hover:border-sky-500 text-[10px]"
              >
                +Subdiv
              </button>
            )}
          </div>
        </div>
        {obj?.fill.type === 'mesh' && obj.fill.mesh && (() => {
          const safeIdx = Math.min(activeMeshNodeIdx, obj.fill.mesh.nodes.length - 1);
          const activeNode = obj.fill.mesh.nodes[safeIdx];
          const activeOpacityPct = Math.round((activeNode?.opacity ?? 0.9) * 100);
          return (
            <div className="space-y-2">
              {activeNode && (
                <div className="p-2 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] space-y-1.5">
                  <div className="flex items-center justify-between text-[10px]">
                    <span className="font-medium text-sky-400">Active Node #{safeIdx + 1} Opacity</span>
                    <span className="font-mono-tabular text-[var(--vm-text-secondary)]">{activeOpacityPct}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={activeOpacityPct}
                    onChange={(e) => {
                      const nextOp = Math.max(0, Math.min(1, Number(e.target.value) / 100));
                      onUpdateSelected((o) => {
                        if (!o.fill.mesh) return {};
                        const nodes = o.fill.mesh.nodes.map((n, nIdx) =>
                          nIdx === safeIdx ? { ...n, opacity: nextOp } : n
                        );
                        return { fill: { ...o.fill, mesh: { ...o.fill.mesh, nodes } } };
                      }, 'Mesh Node Opacity');
                    }}
                    className="w-full accent-sky-500"
                  />
                </div>
              )}
              <div className="grid grid-cols-2 gap-1.5">
                {obj.fill.mesh.nodes.map((node, idx) => {
                  const isFocused = idx === safeIdx;
                  return (
                    <div
                      key={node.id}
                      onClick={() => setActiveMeshNodeIdx(idx)}
                      className={`flex items-center justify-between px-2 py-1 rounded border cursor-pointer ${
                        isFocused
                          ? 'bg-sky-500/10 border-sky-500/60'
                          : 'bg-[var(--vm-bg-elevated)] border-[var(--vm-border)]'
                      }`}
                    >
                      <span className="text-[10px] text-[var(--vm-text-muted)] font-mono-tabular">
                        N{idx + 1} · {Math.round((node.opacity ?? 0.9) * 100)}%
                      </span>
                      <input
                        type="color"
                        aria-label={`Mesh Node ${idx + 1} Color`}
                        value={normalizeHex(node.color)}
                        onClick={() => setActiveMeshNodeIdx(idx)}
                        onChange={(e) => {
                          const col = e.target.value;
                          setActiveMeshNodeIdx(idx);
                          onUpdateSelected((o) => {
                            if (!o.fill.mesh) return {};
                            const nodes = o.fill.mesh.nodes.map((n, nIdx) => (nIdx === idx ? { ...n, color: col } : n));
                            return { fill: { ...o.fill, mesh: { ...o.fill.mesh, nodes } } };
                          }, 'Mesh Node Color');
                        }}
                        className="w-6 h-5 rounded border border-[var(--vm-border)] bg-transparent cursor-pointer"
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })()}
      </div>

      {activeGrad && (
        <div className="pt-2 border-t border-[var(--vm-border-subtle)] space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-[var(--vm-text-secondary)]">Active Gradient</span>
            <select
              value={activeGrad.type}
              onChange={(e) =>
                onCommitDoc((d) => {
                  const g = d.gradients[activeGrad.id];
                  if (g) g.type = e.target.value as 'linear' | 'radial' | 'freeform';
                }, 'Gradient Type')
              }
              className="px-2 py-0.5 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)]"
            >
              <option value="linear">Linear</option>
              <option value="radial">Radial</option>
              <option value="freeform">Freeform</option>
            </select>
          </div>
          {activeGrad.type === 'linear' && (
            <label className="flex items-center gap-2">
              <span className="text-[var(--vm-text-muted)]">Angle</span>
              <input
                type="range"
                min={0}
                max={360}
                value={activeGrad.angle}
                onChange={(e) => {
                  const angle = Number(e.target.value);
                  onCommitDoc((d) => {
                    const g = d.gradients[activeGrad.id];
                    if (g) g.angle = angle;
                  }, 'Gradient Angle');
                }}
                className="flex-1 accent-sky-500"
              />
              <span className="w-9 text-right font-mono-tabular">{activeGrad.angle}°</span>
            </label>
          )}
          {activeGrad.type === 'freeform' && activeGrad.freeformPoints ? (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[10px] text-[var(--vm-text-muted)]">
                <span>Drag nodes on canvas to sculpt stops</span>
                <button
                  type="button"
                  onClick={() =>
                    onCommitDoc((d) => {
                      const g = d.gradients[activeGrad.id];
                      if (!g) return;
                      g.freeformPoints = [
                        ...(g.freeformPoints ?? []),
                        { id: nextId('fp'), xRatio: 0.5, yRatio: 0.5, color: '#22D3EE', opacity: 0.9, radius: 0.55 },
                      ];
                    }, 'Add Freeform Point')
                  }
                  className="text-sky-400 hover:underline"
                >
                  + Point
                </button>
              </div>
              {activeGrad.freeformPoints.map((fp, idx) => (
                <div key={fp.id} className="flex items-center gap-2">
                  <input
                    type="color"
                    value={normalizeHex(fp.color)}
                    onChange={(e) => {
                      const c = e.target.value;
                      onCommitDoc((d) => {
                        const g = d.gradients[activeGrad.id];
                        if (g?.freeformPoints?.[idx]) g.freeformPoints[idx].color = c;
                      }, 'Freeform Point Color');
                    }}
                    className="w-7 h-6 rounded border border-[var(--vm-border)] bg-transparent"
                  />
                  <input
                    type="range"
                    min={20}
                    max={100}
                    value={Math.round((fp.radius ?? 0.55) * 100)}
                    onChange={(e) => {
                      const r = Number(e.target.value) / 100;
                      onCommitDoc((d) => {
                        const g = d.gradients[activeGrad.id];
                        if (g?.freeformPoints?.[idx]) g.freeformPoints[idx].radius = r;
                      }, 'Freeform Spread');
                    }}
                    className="flex-1 accent-sky-500"
                  />
                  {activeGrad.freeformPoints!.length > 2 && (
                    <button
                      type="button"
                      onClick={() =>
                        onCommitDoc((d) => {
                          const g = d.gradients[activeGrad.id];
                          if (g?.freeformPoints) g.freeformPoints = g.freeformPoints.filter((x) => x.id !== fp.id);
                        }, 'Remove Freeform Point')
                      }
                      className="text-rose-400 hover:text-rose-300 text-[11px]"
                    >
                      ×
                    </button>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <div className="space-y-1.5">
              {activeGrad.stops.map((st, idx) => (
                <div key={st.id} className="flex items-center gap-2">
                  <input
                    type="color"
                    value={normalizeHex(st.color)}
                    onChange={(e) => {
                      const c = e.target.value;
                      onCommitDoc((d) => {
                        const g = d.gradients[activeGrad.id];
                        if (g && g.stops[idx]) g.stops[idx].color = c;
                      }, 'Gradient Stop Color');
                    }}
                    className="w-7 h-6 rounded border border-[var(--vm-border)] bg-transparent"
                  />
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={Math.round(st.offset * 100)}
                    onChange={(e) => {
                      const off = Number(e.target.value) / 100;
                      onCommitDoc((d) => {
                        const g = d.gradients[activeGrad.id];
                        if (g && g.stops[idx]) g.stops[idx].offset = off;
                      }, 'Gradient Stop Offset');
                    }}
                    className="flex-1 accent-sky-500"
                  />
                  <span className="w-8 text-right font-mono-tabular">{Math.round(st.offset * 100)}%</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
