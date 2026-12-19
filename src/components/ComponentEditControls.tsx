import React, { useState } from 'react';
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Bold,
  Circle,
  Combine,
  FlipHorizontal2,
  FlipVertical2,
  Hexagon,
  Italic,
  Minus,
  Shapes,
  Spline,
  Square,
  SquaresExclude,
  SquaresIntersect,
  SquaresSubtract,
  Star,
  Type,
  Underline,
  Ungroup,
} from 'lucide-react';
import {
  applyCornerRadiusToPath,
  normalizePathToOrigin,
  shapeToPathData,
} from '../engine/pathEngine';
import { PathfinderOp } from '../engine/booleanOps';
import {
  getLineMetrics,
  lineEndpointsToObjectPatch,
  lineLengthAngleToObjectPatch,
} from '../engine/shapeBuilderEngine';
import {
  computeAutoFitTextBoxHeight,
  convertTextObjectMode,
  cycleTextCase,
} from '../engine/typeToolHelpers';
import { ArrowHeadType, VectorObject } from '../engine/types';
import { AVAILABLE_FONTS } from '../presets/presetsData';

export interface ComponentEditControlsProps {
  selectedObjects: VectorObject[];
  onUpdateSelected: (
    patchOrFn: Partial<VectorObject> | ((obj: VectorObject) => Partial<VectorObject>),
    label?: string
  ) => void;
  onPathfinder?: (op: PathfinderOp) => void;
  onOutlineStroke?: () => void;
  onOffsetPath?: (distancePx: number) => void;
  onSimplifyPath?: (tolerance: number) => void;
  onSmoothAnchorPoint?: (objId: string, indices: number[], tension?: number) => void;
  onTransformPathTopology?: (op: 'reverse' | 'toggle-closed' | 'set-start' | 'split-at-vertex') => void;
  onExpandToPaths?: () => void | Promise<void>;
  onUngroup?: () => void;
  onSelectShapeBuilder?: () => void;
  onApplyLiveCompound?: (op: 'unite' | 'subtract' | 'intersect' | 'exclude') => void;
  onStatus?: (msg: string) => void;
}

const ARROW_OPTIONS: Array<{ value: ArrowHeadType; label: string }> = [
  { value: 'none', label: 'None' },
  { value: 'arrow', label: 'Arrow' },
  { value: 'circle', label: 'Dot' },
  { value: 'diamond', label: 'Diamond' },
];

const DASH_PRESETS: Array<{ id: string; label: string; arr: number[] }> = [
  { id: 'solid', label: 'Solid', arr: [] },
  { id: 'dashed', label: 'Dash', arr: [10, 6] },
  { id: 'dotted', label: 'Dot', arr: [2, 5] },
  { id: 'center', label: 'Dash-Dot', arr: [14, 4, 2, 4] },
];

export const ComponentEditControls: React.FC<ComponentEditControlsProps> = ({
  selectedObjects,
  onUpdateSelected,
  onPathfinder,
  onOutlineStroke,
  onOffsetPath,
  onSimplifyPath,
  onSmoothAnchorPoint,
  onTransformPathTopology,
  onExpandToPaths,
  onUngroup,
  onSelectShapeBuilder,
  onApplyLiveCompound,
  onStatus,
}) => {
  const [pathOffset, setPathOffset] = useState(8);
  const [simplifyTol, setSimplifyTol] = useState(2);

  if (selectedObjects.length === 0) return null;

  const obj = selectedObjects[0];
  const isMulti = selectedObjects.length >= 2;
  const eligibleShapeCount = selectedObjects.filter(
    (o) => o.type !== 'group' && o.type !== 'image' && o.type !== 'text' && o.type !== 'line'
  ).length;

  const convertToEditablePath = (target: VectorObject) => {
    const pd = target.pathData ?? shapeToPathData(target);
    onUpdateSelected(
      () => ({
        type: 'path',
        pathData: pd,
        rx: undefined,
        ry: undefined,
      }),
      'Convert to Path'
    );
    onStatus?.(`Converted ${target.name || target.type} to editable Bezier path`);
  };

  const makeSquareOrCircle = () => {
    onUpdateSelected((o) => {
      const size = Math.max(4, Math.round((o.width + o.height) / 2));
      return {
        width: size,
        height: size,
        x: Math.round(o.x + (o.width - size) / 2),
        y: Math.round(o.y + (o.height - size) / 2),
      };
    }, 'Equalize 1:1');
  };

  // Multi-selection: Shape Builder & Boolean Quick Bar
  if (isMulti) {
    return (
      <div className="p-2.5 rounded border border-[var(--vm-border)] bg-[var(--vm-bg-elevated)] space-y-2.5 text-xs">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <Shapes className="w-3.5 h-3.5 text-sky-400 shrink-0" />
            <span className="text-[11px] font-semibold text-[var(--vm-text-primary)] truncate">
              Shape Builder &amp; Combine
            </span>
          </div>
          <span className="text-[10px] font-mono-tabular text-[var(--vm-text-muted)] shrink-0">
            {selectedObjects.length} selected
          </span>
        </div>

        {onSelectShapeBuilder && eligibleShapeCount >= 2 && (
          <button
            type="button"
            onClick={onSelectShapeBuilder}
            className="w-full py-1.5 px-2.5 rounded bg-sky-600 hover:bg-sky-500 text-white text-[11px] font-medium transition-colors whitespace-nowrap"
          >
            Interactive Shape Builder (Shift+M)
          </button>
        )}

        {onPathfinder && (
          <div className="grid grid-cols-4 gap-1">
            {(
              [
                ['unite', 'Unite', <Combine className="w-3 h-3" key="u" />],
                ['minus-front', 'Minus', <SquaresSubtract className="w-3 h-3" key="m" />],
                ['intersect', 'Intersect', <SquaresIntersect className="w-3 h-3" key="i" />],
                ['exclude', 'Exclude', <SquaresExclude className="w-3 h-3" key="e" />],
              ] as Array<[PathfinderOp, string, React.ReactNode]>
            ).map(([op, label, icon]) => (
              <button
                key={op}
                type="button"
                onClick={() => onPathfinder(op)}
                title={`Pathfinder: ${label}`}
                className="flex flex-col items-center justify-center gap-0.5 py-1.5 px-1 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] hover:border-sky-400 text-[10px] text-[var(--vm-text-primary)] transition-colors whitespace-nowrap"
              >
                {icon}
                <span>{label}</span>
              </button>
            ))}
          </div>
        )}

        {onPathfinder && (
          <div className="grid grid-cols-4 gap-1">
            {(
              [
                ['divide', 'Divide'],
                ['trim', 'Trim'],
                ['merge', 'Merge'],
                ['crop', 'Crop'],
              ] as Array<[PathfinderOp, string]>
            ).map(([op, label]) => (
              <button
                key={op}
                type="button"
                onClick={() => onPathfinder(op)}
                className="py-1 px-1 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] hover:border-sky-400 text-[10px] text-[var(--vm-text-secondary)] hover:text-[var(--vm-text-primary)] transition-colors whitespace-nowrap"
              >
                {label}
              </button>
            ))}
          </div>
        )}

        {onApplyLiveCompound && eligibleShapeCount >= 2 && (
          <div className="flex items-center justify-between gap-1.5 pt-1 border-t border-[var(--vm-border-subtle)]">
            <span className="text-[10px] text-[var(--vm-text-muted)] whitespace-nowrap">Live Boolean:</span>
            <div className="flex items-center gap-1">
              {(['unite', 'subtract', 'intersect'] as const).map((op) => (
                <button
                  key={op}
                  type="button"
                  onClick={() => onApplyLiveCompound(op)}
                  className="px-1.5 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] hover:border-sky-400 text-[10px] capitalize whitespace-nowrap"
                >
                  {op}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  // LINE CONTROLS
  if (obj.type === 'line') {
    const lm = getLineMetrics(obj);
    const dashLen = obj.stroke.dashArray?.length ?? 0;
    const dashFirst = obj.stroke.dashArray?.[0] ?? 0;
    const activeDashId =
      dashLen === 0 ? 'solid' : dashLen >= 4 ? 'center' : dashFirst >= 6 ? 'dashed' : 'dotted';

    return (
      <div className="p-2.5 rounded border border-[var(--vm-border)] bg-[var(--vm-bg-elevated)] space-y-2.5 text-xs">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <Minus className="w-3.5 h-3.5 text-sky-400" />
            <span className="text-[11px] font-semibold text-[var(--vm-text-primary)]">Line Controls</span>
          </div>
          <button
            type="button"
            onClick={() =>
              onUpdateSelected((o) => {
                const m = getLineMetrics(o);
                return lineEndpointsToObjectPatch(o, m.x2, m.y2, m.x1, m.y1);
              }, 'Reverse Line')
            }
            className="px-1.5 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] hover:border-sky-400 text-[10px] whitespace-nowrap"
            title="Swap Start & End Points"
          >
            Swap Ends
          </button>
        </div>

        {/* Length & Angle */}
        <div className="grid grid-cols-2 gap-1.5">
          <label className="flex items-center justify-between gap-1 px-2 py-1 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)]">
            <span className="text-[10px] text-[var(--vm-text-muted)]">Len</span>
            <input
              type="number"
              min={1}
              step={1}
              value={lm.length}
              onChange={(e) => {
                const nextLen = Math.max(1, Number(e.target.value) || 1);
                onUpdateSelected((o) => lineLengthAngleToObjectPatch(o, nextLen, getLineMetrics(o).angleDeg), 'Line Length');
              }}
              className="w-14 text-right bg-transparent font-mono-tabular text-[11px] focus:outline-none"
            />
          </label>
          <label className="flex items-center justify-between gap-1 px-2 py-1 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)]">
            <span className="text-[10px] text-[var(--vm-text-muted)]">Angle °</span>
            <input
              type="number"
              step={1}
              value={lm.angleDeg}
              onChange={(e) => {
                const nextAng = Number(e.target.value) || 0;
                onUpdateSelected((o) => lineLengthAngleToObjectPatch(o, getLineMetrics(o).length, nextAng), 'Line Angle');
              }}
              className="w-14 text-right bg-transparent font-mono-tabular text-[11px] focus:outline-none"
            />
          </label>
        </div>

        {/* Start & End Coordinates */}
        <div className="grid grid-cols-2 gap-1.5">
          {(
            [
              ['X1', lm.x1, (v: number) => (o: VectorObject) => { const m = getLineMetrics(o); return lineEndpointsToObjectPatch(o, v, m.y1, m.x2, m.y2); }],
              ['Y1', lm.y1, (v: number) => (o: VectorObject) => { const m = getLineMetrics(o); return lineEndpointsToObjectPatch(o, m.x1, v, m.x2, m.y2); }],
              ['X2', lm.x2, (v: number) => (o: VectorObject) => { const m = getLineMetrics(o); return lineEndpointsToObjectPatch(o, m.x1, m.y1, v, m.y2); }],
              ['Y2', lm.y2, (v: number) => (o: VectorObject) => { const m = getLineMetrics(o); return lineEndpointsToObjectPatch(o, m.x1, m.y1, m.x2, v); }],
            ] as const
          ).map(([lbl, val, patchFn]) => (
            <label key={lbl} className="flex items-center justify-between gap-1 px-2 py-1 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)]">
              <span className="text-[10px] text-[var(--vm-text-muted)]">{lbl}</span>
              <input
                type="number"
                step={1}
                value={val}
                onChange={(e) => {
                  const num = Number(e.target.value);
                  if (Number.isFinite(num)) onUpdateSelected(patchFn(num), `Line ${lbl}`);
                }}
                className="w-14 text-right bg-transparent font-mono-tabular text-[11px] focus:outline-none"
              />
            </label>
          ))}
        </div>

        {/* Arrowheads */}
        <div className="grid grid-cols-2 gap-1.5">
          <label className="space-y-0.5">
            <span className="text-[10px] text-[var(--vm-text-muted)]">Start Cap</span>
            <select
              value={obj.stroke.startArrow ?? 'none'}
              onChange={(e) =>
                onUpdateSelected((o) => ({ stroke: { ...o.stroke, startArrow: e.target.value as ArrowHeadType } }), 'Start Arrow')
              }
              className="w-full px-1.5 py-1 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] text-[11px]"
            >
              {ARROW_OPTIONS.map((a) => (
                <option key={a.value} value={a.value}>{a.label}</option>
              ))}
            </select>
          </label>
          <label className="space-y-0.5">
            <span className="text-[10px] text-[var(--vm-text-muted)]">End Cap</span>
            <select
              value={obj.stroke.endArrow ?? 'none'}
              onChange={(e) =>
                onUpdateSelected((o) => ({ stroke: { ...o.stroke, endArrow: e.target.value as ArrowHeadType } }), 'End Arrow')
              }
              className="w-full px-1.5 py-1 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] text-[11px]"
            >
              {ARROW_OPTIONS.map((a) => (
                <option key={a.value} value={a.value}>{a.label}</option>
              ))}
            </select>
          </label>
        </div>

        {/* Dash Style */}
        <div className="grid grid-cols-4 gap-1">
          {DASH_PRESETS.map((dp) => (
            <button
              key={dp.id}
              type="button"
              onClick={() =>
                onUpdateSelected(
                  (o) => ({
                    stroke: { ...o.stroke, type: o.stroke.type === 'none' ? 'solid' : o.stroke.type, width: Math.max(1, o.stroke.width), dashArray: [...dp.arr] },
                  }),
                  `Line ${dp.label}`
                )
              }
              className={`py-1 px-1 rounded border text-[10px] whitespace-nowrap transition-colors ${
                activeDashId === dp.id
                  ? 'bg-sky-500/20 border-sky-400 text-sky-300 font-medium'
                  : 'bg-[var(--vm-bg-app)] border-[var(--vm-border)] hover:border-sky-400 text-[var(--vm-text-secondary)]'
              }`}
            >
              {dp.label}
            </button>
          ))}
        </div>

        {/* Actions */}
        <div className="grid grid-cols-2 gap-1 pt-0.5">
          <button
            type="button"
            onClick={() =>
              onUpdateSelected(
                (o) => ({ stroke: { ...o.stroke, lineCap: o.stroke.lineCap === 'round' ? 'butt' : 'round' } }),
                'Toggle Cap'
              )
            }
            className="py-1 px-2 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] hover:border-sky-400 text-[10px] capitalize whitespace-nowrap"
          >
            Cap: {obj.stroke.lineCap}
          </button>
          {onOutlineStroke && (
            <button
              type="button"
              onClick={onOutlineStroke}
              className="py-1 px-2 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] hover:border-sky-400 text-[10px] whitespace-nowrap"
            >
              Expand Stroke
            </button>
          )}
        </div>
      </div>
    );
  }

  // RECTANGLE CONTROLS
  if (obj.type === 'rect') {
    const maxR = Math.max(0, Math.round(Math.min(obj.width, obj.height) / 2));
    const curR = Math.max(0, Math.round(obj.rx ?? 0));
    return (
      <div className="p-2.5 rounded border border-[var(--vm-border)] bg-[var(--vm-bg-elevated)] space-y-2 text-xs">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <Square className="w-3.5 h-3.5 text-sky-400" />
            <span className="text-[11px] font-semibold text-[var(--vm-text-primary)]">Rectangle Controls</span>
          </div>
          <button
            type="button"
            onClick={makeSquareOrCircle}
            className="px-1.5 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] hover:border-sky-400 text-[10px] whitespace-nowrap"
          >
            1:1 Square
          </button>
        </div>

        <div className="space-y-1">
          <div className="flex items-center justify-between text-[10px]">
            <span className="text-[var(--vm-text-muted)]">Corner Radius</span>
            <span className="font-mono-tabular text-[var(--vm-text-primary)]">{curR}px</span>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="range"
              min={0}
              max={Math.max(40, maxR)}
              value={curR}
              onChange={(e) => {
                const r = Math.max(0, Number(e.target.value) || 0);
                onUpdateSelected({ rx: r, ry: r }, 'Corner Radius');
              }}
              className="flex-1 accent-sky-500"
            />
            <button
              type="button"
              onClick={() => onUpdateSelected({ rx: maxR, ry: maxR }, 'Full Pill Corners')}
              className="px-1.5 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] hover:border-sky-400 text-[10px] whitespace-nowrap"
            >
              Max
            </button>
          </div>
        </div>

        <div className="grid grid-cols-5 gap-1">
          {[0, 4, 8, 16, 32].map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => onUpdateSelected({ rx: r, ry: r }, `Corner ${r}px`)}
              className={`py-0.5 rounded border text-[10px] font-mono-tabular ${
                curR === r
                  ? 'bg-sky-500/20 border-sky-400 text-sky-300 font-medium'
                  : 'bg-[var(--vm-bg-app)] border-[var(--vm-border)] hover:border-sky-400'
              }`}
            >
              {r}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => convertToEditablePath(obj)}
          className="w-full py-1 px-2 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] hover:border-sky-400 text-[10px] font-medium whitespace-nowrap"
        >
          Convert to Editable Path
        </button>
      </div>
    );
  }

  // ELLIPSE CONTROLS
  if (obj.type === 'ellipse') {
    const isCircle = Math.abs(obj.width - obj.height) < 1;
    return (
      <div className="p-2.5 rounded border border-[var(--vm-border)] bg-[var(--vm-bg-elevated)] space-y-2 text-xs">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <Circle className="w-3.5 h-3.5 text-sky-400" />
            <span className="text-[11px] font-semibold text-[var(--vm-text-primary)]">Ellipse Controls</span>
          </div>
          <span className="text-[10px] font-mono-tabular text-[var(--vm-text-muted)]">
            {isCircle ? 'Circle' : `${Math.round(obj.width)}×${Math.round(obj.height)}`}
          </span>
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={makeSquareOrCircle}
            className="py-1 px-2 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] hover:border-sky-400 text-[10px] font-medium whitespace-nowrap"
          >
            Make Circle (1:1)
          </button>
          <button
            type="button"
            onClick={() => convertToEditablePath(obj)}
            className="py-1 px-2 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] hover:border-sky-400 text-[10px] font-medium whitespace-nowrap"
          >
            Convert to Path
          </button>
        </div>
      </div>
    );
  }

  // POLYGON CONTROLS
  if (obj.type === 'polygon') {
    const sides = Math.max(3, obj.sides ?? 6);
    return (
      <div className="p-2.5 rounded border border-[var(--vm-border)] bg-[var(--vm-bg-elevated)] space-y-2 text-xs">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <Hexagon className="w-3.5 h-3.5 text-sky-400" />
            <span className="text-[11px] font-semibold text-[var(--vm-text-primary)]">Polygon Controls</span>
          </div>
          <span className="text-[10px] font-mono-tabular text-sky-400">{sides} sides</span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onUpdateSelected({ sides: Math.max(3, sides - 1), pathData: undefined }, 'Polygon Sides')}
            className="w-6 h-6 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] hover:border-sky-400 font-mono-tabular"
            title="Remove Side"
          >
            −
          </button>
          <input
            type="range"
            min={3}
            max={24}
            value={sides}
            onChange={(e) =>
              onUpdateSelected({ sides: Math.max(3, Math.min(24, Number(e.target.value) || 6)), pathData: undefined }, 'Polygon Sides')
            }
            className="flex-1 accent-sky-500"
          />
          <button
            type="button"
            onClick={() => onUpdateSelected({ sides: Math.min(24, sides + 1), pathData: undefined }, 'Polygon Sides')}
            className="w-6 h-6 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] hover:border-sky-400 font-mono-tabular"
            title="Add Side"
          >
            +
          </button>
        </div>
        <div className="grid grid-cols-5 gap-1">
          {[3, 4, 5, 6, 8].map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => onUpdateSelected({ sides: n, pathData: undefined }, `${n}-Sided Polygon`)}
              className={`py-0.5 rounded border text-[10px] font-mono-tabular ${
                sides === n
                  ? 'bg-sky-500/20 border-sky-400 text-sky-300 font-medium'
                  : 'bg-[var(--vm-bg-app)] border-[var(--vm-border)] hover:border-sky-400'
              }`}
            >
              {n}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={makeSquareOrCircle}
            className="py-1 px-2 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] hover:border-sky-400 text-[10px] whitespace-nowrap"
          >
            Regular 1:1
          </button>
          <button
            type="button"
            onClick={() => convertToEditablePath(obj)}
            className="py-1 px-2 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] hover:border-sky-400 text-[10px] whitespace-nowrap"
          >
            Convert to Path
          </button>
        </div>
      </div>
    );
  }

  // STAR CONTROLS
  if (obj.type === 'star') {
    const spikes = Math.max(3, obj.spikes ?? 5);
    const innerPct = Math.round((obj.innerRadiusRatio ?? 0.45) * 100);
    return (
      <div className="p-2.5 rounded border border-[var(--vm-border)] bg-[var(--vm-bg-elevated)] space-y-2 text-xs">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <Star className="w-3.5 h-3.5 text-sky-400" />
            <span className="text-[11px] font-semibold text-[var(--vm-text-primary)]">Star Controls</span>
          </div>
          <span className="text-[10px] font-mono-tabular text-sky-400">{spikes} pts · {innerPct}%</span>
        </div>

        <div className="space-y-1">
          <div className="flex items-center justify-between text-[10px]">
            <span className="text-[var(--vm-text-muted)]">Points</span>
            <span className="font-mono-tabular">{spikes}</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onUpdateSelected({ spikes: Math.max(3, spikes - 1), pathData: undefined }, 'Star Points')}
              className="w-6 h-6 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] hover:border-sky-400 font-mono-tabular"
            >
              −
            </button>
            <input
              type="range"
              min={3}
              max={24}
              value={spikes}
              onChange={(e) =>
                onUpdateSelected({ spikes: Math.max(3, Math.min(24, Number(e.target.value) || 5)), pathData: undefined }, 'Star Points')
              }
              className="flex-1 accent-sky-500"
            />
            <button
              type="button"
              onClick={() => onUpdateSelected({ spikes: Math.min(24, spikes + 1), pathData: undefined }, 'Star Points')}
              className="w-6 h-6 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] hover:border-sky-400 font-mono-tabular"
            >
              +
            </button>
          </div>
        </div>

        <div className="space-y-1">
          <div className="flex items-center justify-between text-[10px]">
            <span className="text-[var(--vm-text-muted)]">Inner Radius</span>
            <span className="font-mono-tabular">{innerPct}%</span>
          </div>
          <input
            type="range"
            min={15}
            max={90}
            value={innerPct}
            onChange={(e) =>
              onUpdateSelected(
                { innerRadiusRatio: Math.max(0.15, Math.min(0.9, (Number(e.target.value) || 45) / 100)), pathData: undefined },
                'Star Inner Radius'
              )
            }
            className="w-full accent-sky-500"
          />
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={makeSquareOrCircle}
            className="py-1 px-2 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] hover:border-sky-400 text-[10px] whitespace-nowrap"
          >
            Regular 1:1
          </button>
          <button
            type="button"
            onClick={() => convertToEditablePath(obj)}
            className="py-1 px-2 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] hover:border-sky-400 text-[10px] whitespace-nowrap"
          >
            Convert to Path
          </button>
        </div>
      </div>
    );
  }

  // PATH CONTROLS
  if (obj.type === 'path') {
    const pd = obj.pathData;
    const nodeCount = pd?.points.length ?? 0;
    return (
      <div className="p-2.5 rounded border border-[var(--vm-border)] bg-[var(--vm-bg-elevated)] space-y-2 text-xs">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <Spline className="w-3.5 h-3.5 text-sky-400" />
            <span className="text-[11px] font-semibold text-[var(--vm-text-primary)]">Path Controls</span>
          </div>
          <span className="text-[10px] font-mono-tabular text-[var(--vm-text-muted)]">
            {nodeCount} pts · {pd?.closed ? 'Closed' : 'Open'}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-1">
          <button
            type="button"
            onClick={() => onTransformPathTopology?.('toggle-closed')}
            className="py-1 px-2 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] hover:border-sky-400 text-[10px] whitespace-nowrap"
          >
            {pd?.closed ? 'Open Path' : 'Close Path'}
          </button>
          <button
            type="button"
            onClick={() => onTransformPathTopology?.('reverse')}
            className="py-1 px-2 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] hover:border-sky-400 text-[10px] whitespace-nowrap"
          >
            Reverse Direction
          </button>
          <button
            type="button"
            onClick={() => {
              onUpdateSelected((o) => {
                if (!o.pathData) return {};
                const rounded = applyCornerRadiusToPath(
                  o.pathData,
                  o.pathData.points.map((_, i) => i),
                  8
                );
                const norm = normalizePathToOrigin(rounded);
                return { x: o.x + norm.offsetX, y: o.y + norm.offsetY, width: norm.width, height: norm.height, pathData: norm.normalized };
              }, 'Round Path Corners');
            }}
            className="py-1 px-2 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] hover:border-sky-400 text-[10px] whitespace-nowrap"
          >
            Round Corners 8px
          </button>
          <button
            type="button"
            onClick={() => {
              if (!pd) return;
              onSmoothAnchorPoint?.(obj.id, pd.points.map((_, i) => i), 0.35);
            }}
            className="py-1 px-2 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] hover:border-sky-400 text-[10px] whitespace-nowrap"
          >
            Smooth Curve
          </button>
        </div>

        {(onOffsetPath || onSimplifyPath) && (
          <div className="space-y-1.5 pt-1 border-t border-[var(--vm-border-subtle)]">
            {onOffsetPath && (
              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  min={-80}
                  max={80}
                  value={pathOffset}
                  onChange={(e) => setPathOffset(Number(e.target.value) || 0)}
                  className="w-14 px-1.5 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] text-right font-mono-tabular text-[10px]"
                />
                <button
                  type="button"
                  onClick={() => onOffsetPath(pathOffset)}
                  className="flex-1 py-0.5 px-2 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] hover:border-sky-400 text-[10px] whitespace-nowrap"
                >
                  Offset Path (px)
                </button>
              </div>
            )}
            {onSimplifyPath && (
              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  min={0.5}
                  max={20}
                  step={0.5}
                  value={simplifyTol}
                  onChange={(e) => setSimplifyTol(Math.max(0.5, Number(e.target.value) || 2))}
                  className="w-14 px-1.5 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] text-right font-mono-tabular text-[10px]"
                />
                <button
                  type="button"
                  onClick={() => onSimplifyPath(simplifyTol)}
                  className="flex-1 py-0.5 px-2 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] hover:border-sky-400 text-[10px] whitespace-nowrap"
                >
                  Simplify Path
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  // TEXT CONTROLS
  if (obj.type === 'text') {
    const isArea = obj.textBoxMode === 'area';
    const isBold = Number(obj.fontWeight ?? 400) >= 700;
    const isItalic = obj.fontStyle === 'italic';
    const isUnderline = obj.textDecoration === 'underline';

    return (
      <div className="p-2.5 rounded border border-[var(--vm-border)] bg-[var(--vm-bg-elevated)] space-y-2 text-xs">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <Type className="w-3.5 h-3.5 text-sky-400" />
            <span className="text-[11px] font-semibold text-[var(--vm-text-primary)]">Text Controls</span>
          </div>
          {!obj.textOnPathData && (
            <button
              type="button"
              onClick={() => {
                const nextMode: 'point' | 'area' = isArea ? 'point' : 'area';
                const patch = convertTextObjectMode(obj, nextMode);
                onUpdateSelected(patch, nextMode === 'area' ? 'Convert to Area Type' : 'Convert to Point Type');
              }}
              className="px-1.5 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] hover:border-sky-400 text-[10px] whitespace-nowrap"
            >
              {isArea ? 'Area → Point' : 'Point → Area'}
            </button>
          )}
        </div>

        <textarea
          rows={2}
          value={obj.text ?? ''}
          onChange={(e) => onUpdateSelected({ text: e.target.value }, 'Edit Text')}
          className="w-full px-2 py-1 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] text-[11px] text-[var(--vm-text-primary)] resize-none focus:outline-none focus:border-sky-500"
          placeholder="Type text..."
        />

        <div className="grid grid-cols-[1fr_56px] gap-1.5">
          <select
            value={obj.fontFamily ?? 'Plus Jakarta Sans'}
            onChange={(e) => onUpdateSelected({ fontFamily: e.target.value }, 'Font Family')}
            className="w-full px-1.5 py-1 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] text-[11px]"
          >
            {AVAILABLE_FONTS.map((f) => (
              <option key={f} value={f}>{f}</option>
            ))}
          </select>
          <input
            type="number"
            min={6}
            max={400}
            value={obj.fontSize ?? 24}
            onChange={(e) => onUpdateSelected({ fontSize: Math.max(6, Number(e.target.value) || 24) }, 'Font Size')}
            className="w-full px-1 py-1 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] text-center font-mono-tabular text-[11px]"
            title="Font Size"
          />
        </div>

        {/* Style & Alignment row */}
        <div className="flex items-center justify-between gap-1">
          <div className="flex items-center gap-0.5">
            <button
              type="button"
              onClick={() => onUpdateSelected({ fontWeight: isBold ? 400 : 700 }, 'Toggle Bold')}
              title="Bold"
              className={`p-1 rounded border ${isBold ? 'bg-sky-500/20 border-sky-400 text-sky-300' : 'bg-[var(--vm-bg-app)] border-[var(--vm-border)] text-[var(--vm-text-secondary)]'}`}
            >
              <Bold className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={() => onUpdateSelected({ fontStyle: isItalic ? 'normal' : 'italic' }, 'Toggle Italic')}
              title="Italic"
              className={`p-1 rounded border ${isItalic ? 'bg-sky-500/20 border-sky-400 text-sky-300' : 'bg-[var(--vm-bg-app)] border-[var(--vm-border)] text-[var(--vm-text-secondary)]'}`}
            >
              <Italic className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={() => onUpdateSelected({ textDecoration: isUnderline ? 'none' : 'underline' }, 'Toggle Underline')}
              title="Underline"
              className={`p-1 rounded border ${isUnderline ? 'bg-sky-500/20 border-sky-400 text-sky-300' : 'bg-[var(--vm-bg-app)] border-[var(--vm-border)] text-[var(--vm-text-secondary)]'}`}
            >
              <Underline className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={() => onUpdateSelected({ text: cycleTextCase(obj.text ?? '') }, 'Cycle Text Case')}
              title="Cycle Case (lower / Title / UPPER)"
              className="px-1.5 py-0.5 rounded border bg-[var(--vm-bg-app)] border-[var(--vm-border)] hover:border-sky-400 text-[10px] font-medium"
            >
              Aa
            </button>
          </div>
          <div className="flex items-center gap-0.5">
            {(
              [
                ['left', <AlignLeft className="w-3 h-3" key="l" />],
                ['center', <AlignCenter className="w-3 h-3" key="c" />],
                ['right', <AlignRight className="w-3 h-3" key="r" />],
                ['justify', <AlignJustify className="w-3 h-3" key="j" />],
              ] as const
            ).map(([align, icon]) => (
              <button
                key={align}
                type="button"
                onClick={() => onUpdateSelected({ textAlign: align }, `Align ${align}`)}
                title={`Align ${align}`}
                className={`p-1 rounded border ${(obj.textAlign ?? 'left') === align ? 'bg-sky-500/20 border-sky-400 text-sky-300' : 'bg-[var(--vm-bg-app)] border-[var(--vm-border)] text-[var(--vm-text-secondary)]'}`}
              >
                {icon}
              </button>
            ))}
          </div>
        </div>

        {/* Tracking & Line Height */}
        <div className="grid grid-cols-2 gap-1.5">
          <label className="flex items-center justify-between gap-1 px-2 py-1 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)]">
            <span className="text-[10px] text-[var(--vm-text-muted)]">Track</span>
            <input
              type="number"
              step={0.5}
              value={obj.letterSpacing ?? 0}
              onChange={(e) => onUpdateSelected({ letterSpacing: Number(e.target.value) || 0 }, 'Letter Spacing')}
              className="w-12 text-right bg-transparent font-mono-tabular text-[11px] focus:outline-none"
            />
          </label>
          <label className="flex items-center justify-between gap-1 px-2 py-1 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)]">
            <span className="text-[10px] text-[var(--vm-text-muted)]">Lead</span>
            <input
              type="number"
              min={0.6}
              max={4}
              step={0.1}
              value={obj.lineHeight ?? 1.2}
              onChange={(e) => onUpdateSelected({ lineHeight: Math.max(0.6, Number(e.target.value) || 1.2) }, 'Line Height')}
              className="w-12 text-right bg-transparent font-mono-tabular text-[11px] focus:outline-none"
            />
          </label>
        </div>

        {/* Actions */}
        <div className="grid grid-cols-2 gap-1">
          {isArea && !obj.textOnPathData && (
            <button
              type="button"
              onClick={() => onUpdateSelected({ height: computeAutoFitTextBoxHeight(obj) }, 'Auto-Fit Frame')}
              className="py-1 px-2 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] hover:border-sky-400 text-[10px] whitespace-nowrap"
            >
              Auto-Fit Height
            </button>
          )}
          <button
            type="button"
            onClick={() => onUpdateSelected({ verticalText: !obj.verticalText }, 'Toggle Vertical Text')}
            className={`py-1 px-2 rounded border text-[10px] whitespace-nowrap ${
              obj.verticalText
                ? 'bg-sky-500/20 border-sky-400 text-sky-300'
                : 'bg-[var(--vm-bg-app)] border-[var(--vm-border)] hover:border-sky-400'
            }`}
          >
            {obj.verticalText ? 'Vertical On' : 'Horizontal'}
          </button>
          {onExpandToPaths && (
            <button
              type="button"
              onClick={onExpandToPaths}
              className={`py-1 px-2 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] hover:border-sky-400 text-[10px] whitespace-nowrap ${
                !isArea || obj.textOnPathData ? '' : 'col-span-2'
              }`}
            >
              Create Outlines
            </button>
          )}
        </div>
      </div>
    );
  }

  // IMAGE CONTROLS
  if (obj.type === 'image') {
    return (
      <div className="p-2.5 rounded border border-[var(--vm-border)] bg-[var(--vm-bg-elevated)] space-y-2 text-xs">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-semibold text-[var(--vm-text-primary)]">Image Controls</span>
          <span className="text-[10px] font-mono-tabular text-[var(--vm-text-muted)]">
            {Math.round(obj.width)}×{Math.round(obj.height)}
          </span>
        </div>
        <div className="grid grid-cols-3 gap-1">
          <button
            type="button"
            onClick={() => onUpdateSelected((o) => ({ scaleX: (o.scaleX ?? 1) * -1 }), 'Flip Horizontal')}
            className="flex items-center justify-center gap-1 py-1 px-1.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] hover:border-sky-400 text-[10px] whitespace-nowrap"
          >
            <FlipHorizontal2 className="w-3 h-3" />
            <span>Flip H</span>
          </button>
          <button
            type="button"
            onClick={() => onUpdateSelected((o) => ({ scaleY: (o.scaleY ?? 1) * -1 }), 'Flip Vertical')}
            className="flex items-center justify-center gap-1 py-1 px-1.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] hover:border-sky-400 text-[10px] whitespace-nowrap"
          >
            <FlipVertical2 className="w-3 h-3" />
            <span>Flip V</span>
          </button>
          <button
            type="button"
            onClick={makeSquareOrCircle}
            className="py-1 px-1.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] hover:border-sky-400 text-[10px] whitespace-nowrap"
          >
            1:1 Crop
          </button>
        </div>
      </div>
    );
  }

  // GROUP CONTROLS
  if (obj.type === 'group') {
    const childCount = obj.childrenIds?.length ?? 0;
    return (
      <div className="p-2.5 rounded border border-[var(--vm-border)] bg-[var(--vm-bg-elevated)] space-y-2 text-xs">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-semibold text-[var(--vm-text-primary)]">
            {obj.compoundOp ? `Live Compound (${obj.compoundOp})` : 'Group Controls'}
          </span>
          <span className="text-[10px] font-mono-tabular text-[var(--vm-text-muted)]">{childCount} items</span>
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          {onUngroup && (
            <button
              type="button"
              onClick={onUngroup}
              className="flex items-center justify-center gap-1 py-1 px-2 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] hover:border-sky-400 text-[10px] font-medium whitespace-nowrap"
            >
              <Ungroup className="w-3 h-3" />
              <span>Ungroup</span>
            </button>
          )}
          <label className="flex items-center gap-1.5 px-2 py-1 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] cursor-pointer text-[10px]">
            <input
              type="checkbox"
              checked={Boolean(obj.isolateBlending)}
              onChange={(e) => onUpdateSelected({ isolateBlending: e.target.checked }, 'Isolate Blending')}
            />
            <span className="truncate">Isolate Blend</span>
          </label>
        </div>
      </div>
    );
  }

  return null;
};
