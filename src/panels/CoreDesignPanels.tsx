import React, { useEffect, useState } from 'react';
export { AlignPanel } from './AlignPanel';
export { GradientPanel } from './GradientPanel';
export { LayersPanel } from './LayersPanel';
export { StrokePanel } from './StrokePanel';
export { SwatchesPanel } from './SwatchesPanel';
export { PathfinderPanel } from './PathfinderPanel';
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




