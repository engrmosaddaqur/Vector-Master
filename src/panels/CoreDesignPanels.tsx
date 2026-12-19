import React, { useEffect, useState } from 'react';
import {
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignStartHorizontal,
  AlignStartVertical,
  ArrowLeftRight,
  Copy,
  Eye,
  EyeOff,
  Lock,
  Plus,
  Trash2,
  Unlock,
  Upload,
  Download,
} from 'lucide-react';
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
import { AlignMode, DistributeMode } from '../engine/documentFactory';
import { traceImageObjectToVectors, ImageTraceMode } from '../engine/imageTraceEngine';
import { BUILTIN_PATTERNS, renderPatternDefToSvg } from '../engine/patternEngine';
import {
  applyCornerRadiusToPath,
  nextId,
  normalizePathToOrigin,
  shapeToPathData,
  WIDTH_PROFILE_PRESETS,
} from '../engine/pathEngine';
import { AnchorPoint, Artboard, GradientDef, StrokeAlignMode, ToolId, VectorDocument, VectorObject } from '../engine/types';
import {
  CORNER_RADIUS_PRESETS,
  GRADIENT_PRESETS,
  OBJECT_STYLE_PRESETS,
  STROKE_PRESETS,
} from '../presets/presetsData';
import { ComponentEditControls } from '../components/ComponentEditControls';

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
}) => {
  const [tracing, setTracing] = useState(false);
  const obj = selectedObjects[0];
  if (!obj) {
    return (
      <div className="p-3 text-xs text-[var(--vm-text-muted)] space-y-2">
        <p>Select any object on the artboard to inspect and edit its position, size, fill, stroke, and effects.</p>
      </div>
    );
  }

  return (
    <div className="p-3 space-y-4 text-xs">
      <div className="flex items-center justify-between">
        <input
          type="text"
          value={obj.name}
          onChange={(e) => onUpdateSelected({ name: e.target.value }, 'Rename Object')}
          className="w-full px-2 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] text-[var(--vm-text-primary)] font-medium"
        />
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
        <div className="text-[11px] font-semibold text-[var(--vm-text-secondary)]">Transform</div>
        <div className="grid grid-cols-2 gap-2">
          {[
            { label: 'X', val: Math.round(obj.x), set: (v: number) => onUpdateSelected({ x: v }, 'Set X') },
            { label: 'Y', val: Math.round(obj.y), set: (v: number) => onUpdateSelected({ y: v }, 'Set Y') },
            { label: 'W', val: Math.round(obj.width), set: (v: number) => onUpdateSelected({ width: Math.max(1, v) }, 'Set Width') },
            { label: 'H', val: Math.round(obj.height), set: (v: number) => onUpdateSelected({ height: Math.max(1, v) }, 'Set Height') },
            { label: 'Rot °', val: Math.round(obj.rotation), set: (v: number) => onUpdateSelected({ rotation: v }, 'Set Rotation') },
            { label: 'Opacity %', val: Math.round(obj.opacity * 100), set: (v: number) => onUpdateSelected({ opacity: Math.max(0, Math.min(1, v / 100)) }, 'Set Opacity') },
          ].map((f) => (
            <label key={f.label} className="flex items-center justify-between gap-1 px-2 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)]">
              <span className="text-[11px] text-[var(--vm-text-muted)]">{f.label}</span>
              <input
                type="number"
                value={f.val}
                onChange={(e) => f.set(Number(e.target.value) || 0)}
                className="w-14 text-right bg-transparent font-mono-tabular text-[var(--vm-text-primary)] focus:outline-none"
              />
            </label>
          ))}
        </div>
        {obj.type === 'rect' && (
          <label className="flex items-center justify-between gap-2 px-2 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)]">
            <span className="text-[11px] text-[var(--vm-text-muted)]">Corner Radius</span>
            <input
              type="number"
              min={0}
              value={obj.rx ?? 0}
              onChange={(e) => {
                const r = Math.max(0, Number(e.target.value) || 0);
                onUpdateSelected({ rx: r, ry: r }, 'Corner Radius');
              }}
              className="w-16 text-right bg-transparent font-mono-tabular text-[var(--vm-text-primary)] focus:outline-none"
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
}) => {
  const [draggedLayerIdx, setDraggedLayerIdx] = useState<number | null>(null);

  return (
    <div className="p-2 space-y-2 text-xs">
      <div className="flex items-center justify-between px-1">
        <span className="font-semibold text-[var(--vm-text-secondary)]">Layers ({doc.layers.length})</span>
        <button
          type="button"
          onClick={onAddLayer}
          className="px-2 py-1 rounded bg-sky-600 hover:bg-sky-500 text-white flex items-center gap-1 text-[11px]"
        >
          <Plus className="w-3 h-3" /> New Layer
        </button>
      </div>

      <div className="space-y-1.5 max-h-80 overflow-y-auto">
        {doc.layers.map((layer, idx) => {
          const isActive = layer.id === doc.activeLayerId;
          return (
            <div
              key={layer.id}
              draggable
              onDragStart={() => setDraggedLayerIdx(idx)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => {
                if (draggedLayerIdx === null || draggedLayerIdx === idx) return;
                onCommitDoc((draft) => {
                  const [moved] = draft.layers.splice(draggedLayerIdx, 1);
                  draft.layers.splice(idx, 0, moved);
                }, 'Reorder Layers');
                setDraggedLayerIdx(null);
              }}
              className={`rounded-lg border transition-colors ${
                isActive ? 'border-sky-500/60 bg-sky-500/10' : 'border-[var(--vm-border)] bg-[var(--vm-bg-elevated)]'
              }`}
            >
              <div
                className="flex items-center justify-between px-2 py-1.5 cursor-pointer gap-1"
                onClick={() => onCommitDoc((d) => { d.activeLayerId = layer.id; }, 'Select Layer')}
              >
                <div className="flex items-center gap-1.5 min-w-0 flex-1">
                  <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: layer.color }} />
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
                    <Copy className="w-3.5 h-3.5 opacity-70" />
                  </button>
                  {doc.layers.length > 1 && (
                    <button
                      type="button"
                      title="Delete Layer"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteLayer(layer.id);
                      }}
                      className="p-1 rounded hover:bg-rose-500/20 text-rose-400"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {/* Layer objects list */}
              {layer.objectIds.length > 0 && (
                <div className="border-t border-[var(--vm-border-subtle)] px-2 py-1 space-y-0.5 max-h-36 overflow-y-auto">
                  {[...layer.objectIds].reverse().map((oid) => {
                    const obj = doc.objects[oid];
                    if (!obj) return null;
                    const isSel = selectedIds.includes(oid);
                    return (
                      <div
                        key={oid}
                        onClick={() => setSelectedIds([oid])}
                        className={`flex items-center justify-between px-1.5 py-1 rounded cursor-pointer text-[11px] ${
                          isSel ? 'bg-sky-500/25 text-sky-300' : 'text-[var(--vm-text-secondary)] hover:bg-black/10'
                        }`}
                      >
                        <span className="truncate">{obj.name}</span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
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
                            onClick={(e) => {
                              e.stopPropagation();
                              onCommitDoc((d) => {
                                if (d.objects[oid]) d.objects[oid].locked = !d.objects[oid].locked;
                              }, 'Toggle Object Lock');
                            }}
                          >
                            {obj.locked ? <Lock className="w-3 h-3 text-amber-400" /> : <Unlock className="w-3 h-3 opacity-50" />}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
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
  const fillHex = normalizeHex(obj?.fill.color ?? defaultFillColor);
  const strokeHex = normalizeHex(obj?.stroke.color ?? defaultStrokeColor);
  const activeHex = target === 'fill' ? fillHex : strokeHex;
  const fillNone = obj ? obj.fill.type === 'none' : defaultFillNone;
  const strokeNone = obj ? obj.stroke.type === 'none' : defaultStrokeNone;
  const isNone = target === 'fill' ? fillNone : strokeNone;
  const [hexDraft, setHexDraft] = useState(() => normalizeHex(activeHex).replace('#', ''));

  useEffect(() => {
    setHexDraft(normalizeHex(activeHex).replace('#', ''));
  }, [activeHex, target]);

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
  defaultFillColor = '#38BDF8',
  defaultStrokeColor = '#0F172A',
  activeSwatchTarget,
  onChangeSwatchTarget,
  onChangeDefaultFill,
  onChangeDefaultStroke,
  onOpenRecolor,
  onCreatePattern,
  onUpdateGlobalSwatch,
}) => {
  const [importError, setImportError] = useState<string | null>(null);
  const [localTarget, setLocalTarget] = useState<'fill' | 'stroke'>('fill');
  const [editingGlobalId, setEditingGlobalId] = useState<string | null>(null);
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

  const handleExportPalette = () => {
    const blob = new Blob([JSON.stringify(doc.swatches, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${doc.name}-swatches.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const editingSwatch = editingGlobalId ? doc.swatches.find((s) => s.id === editingGlobalId) : undefined;

  return (
    <div className="p-3 space-y-3 text-xs">
      {importError && (
        <div className="p-2 rounded bg-rose-500/15 border border-rose-500/30 text-rose-300 text-[11px]">
          {importError}
        </div>
      )}
      <div className="flex items-center justify-between gap-1">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={handleSaveCurrent}
            className="px-2 py-1 rounded bg-sky-600 hover:bg-sky-500 text-white text-[11px] flex items-center gap-1"
          >
            <Plus className="w-3 h-3" /> Save Swatch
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
              title="Recolor Artwork (Hue Wheel & Color Remapping)"
              className="px-2 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] hover:border-sky-500 text-[10px] font-medium"
            >
              Recolor
            </button>
          )}
          <label className="p-1.5 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] cursor-pointer" title="Import Palette JSON">
            <Upload className="w-3 h-3" />
            <input
              type="file"
              accept=".json"
              className="hidden"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (!file) return;
                try {
                  setImportError(null);
                  const arr = JSON.parse(await file.text());
                  if (!Array.isArray(arr)) {
                    setImportError('Palette JSON must be an array of hex colors or swatch objects.');
                    return;
                  }
                  const imported: Array<{ name: string; color: string }> = [];
                  arr.forEach((c) => {
                    if (typeof c === 'string') {
                      const hex = parseCssColorToHex(c);
                      imported.push({ name: hex, color: hex });
                    } else if (c && typeof c === 'object' && typeof c.color === 'string') {
                      const hex = parseCssColorToHex(c.color);
                      imported.push({ name: typeof c.name === 'string' && c.name ? c.name : hex, color: hex });
                    }
                  });
                  if (imported.length === 0) {
                    setImportError('No valid colors found in palette JSON.');
                    return;
                  }
                  onCommitDoc((d) => {
                    imported.forEach((sw) => {
                      d.swatches.push({ id: nextId('sw'), name: sw.name, color: sw.color, custom: true });
                    });
                  }, 'Import Swatches');
                } catch {
                  setImportError('Invalid JSON palette file.');
                }
              }}
            />
          </label>
          <button
            type="button"
            onClick={handleExportPalette}
            title="Export Palette JSON"
            className="p-1.5 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)]"
          >
            <Download className="w-3 h-3" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-6 gap-1.5">
        {doc.swatches.map((sw) => (
          <div key={sw.id} className="group relative">
            <button
              type="button"
              title={`${sw.name}${sw.isGlobal ? ' (Global)' : ''}${sw.isSpot ? ' (Spot Ink)' : ''} — Double-click to live-edit Global`}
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
              title={sw.isGlobal ? 'Unmark Global Swatch' : 'Make Global Swatch (Live Linked)'}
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
        ))}
      </div>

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

      {/* Vector Pattern Swatches */}
      <div className="pt-2 border-t border-[var(--vm-border-subtle)] space-y-1.5">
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
        <div className="grid grid-cols-4 gap-1.5">
          {Object.values(doc.patterns ?? BUILTIN_PATTERNS).map((pat) => {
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
                className="p-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] hover:border-sky-500 text-center space-y-0.5 disabled:opacity-45"
              >
                <div
                  className="h-6 w-full rounded-xs border border-white/10"
                  style={{ backgroundImage: `url("${tilePreview}")`, backgroundSize: '14px 14px' }}
                />
                <div className="text-[9px] truncate">{pat.name}</div>
              </button>
            );
          })}
        </div>
      </div>

      <div className="text-[10px] text-[var(--vm-text-muted)]">
        Hover swatch: <span className="font-mono-tabular font-semibold text-emerald-400">G</span> Global live-link (double-click to edit),{' '}
        <span className="font-mono-tabular font-semibold text-sky-400">S</span> Spot ink.
      </div>
    </div>
  );
};

export const StrokePanel: React.FC<SharedPanelProps> = ({ selectedObjects, onUpdateSelected, onOutlineStroke }) => {
  const obj = selectedObjects[0];
  if (!obj) return <div className="p-3 text-xs text-[var(--vm-text-muted)]">Select an object to configure stroke settings.</div>;

  return (
    <div className="p-3 space-y-3 text-xs">
      <label className="flex items-center justify-between gap-2">
        <span className="text-[var(--vm-text-secondary)]">Stroke Weight</span>
        <input
          type="number"
          min={0}
          max={100}
          value={obj.stroke.width}
          onChange={(e) => {
            const w = Math.max(0, Number(e.target.value) || 0);
            onUpdateSelected((o) => ({ stroke: { ...o.stroke, type: w === 0 ? 'none' : 'solid', width: w } }), 'Stroke Weight');
          }}
          className="w-16 px-2 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] text-right font-mono-tabular"
        />
      </label>

      <div className="space-y-1">
        <span className="text-[var(--vm-text-secondary)]">Align Stroke</span>
        <div className="grid grid-cols-3 gap-1">
          {(['center', 'inside', 'outside'] as StrokeAlignMode[]).map((align) => {
            const active = (obj.stroke.align ?? 'center') === align;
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
