import React, { useEffect, useRef, useState } from 'react';
import { Copy, Check, X } from 'lucide-react';
import { useFocusTrap } from '../hooks/useFocusTrap';
import { ToolId } from '../engine/types';
import {
  NumericTransformParams,
  SHAPE_DIALOG_LABELS,
  TransformDialogMode,
} from '../tools/universalToolSystem';

export interface ExactShapeCreateParams {
  tool: ToolId;
  width: number;
  height: number;
  cornerRadius?: number;
  sides?: number;
  spikes?: number;
  innerRadiusRatio?: number;
}

interface UniversalToolDialogProps {
  mode:
    | { kind: 'transform'; initialTab: TransformDialogMode }
    | { kind: 'create-shape'; tool: ToolId }
    | null;
  hasSelection: boolean;
  defaultPolygonSides: number;
  defaultStarSpikes: number;
  defaultCornerRadius: number;
  onClose: () => void;
  onApplyTransform: (params: NumericTransformParams) => void;
  onCreateShape: (params: ExactShapeCreateParams) => void;
}

const TRANSFORM_TABS: Array<{ id: TransformDialogMode; label: string }> = [
  { id: 'move', label: 'Move' },
  { id: 'rotate', label: 'Rotate' },
  { id: 'scale', label: 'Scale' },
  { id: 'reflect', label: 'Reflect' },
  { id: 'shear', label: 'Shear' },
];

export const UniversalToolDialog: React.FC<UniversalToolDialogProps> = ({
  mode,
  hasSelection,
  defaultPolygonSides,
  defaultStarSpikes,
  defaultCornerRadius,
  onClose,
  onApplyTransform,
  onCreateShape,
}) => {
  const [tab, setTab] = useState<TransformDialogMode>('move');
  const [dx, setDx] = useState(24);
  const [dy, setDy] = useState(0);
  const [angleDeg, setAngleDeg] = useState(45);
  const [uniformScale, setUniformScale] = useState(true);
  const [scaleX, setScaleX] = useState(120);
  const [scaleY, setScaleY] = useState(120);
  const [scaleStrokes, setScaleStrokes] = useState(true);
  const [reflectAxis, setReflectAxis] = useState<'vertical' | 'horizontal' | 'angle'>('vertical');
  const [reflectAngleDeg, setReflectAngleDeg] = useState(45);
  const [skewXDeg, setSkewXDeg] = useState(15);
  const [skewYDeg, setSkewYDeg] = useState(0);

  // Exact shape state
  const [shapeW, setShapeW] = useState(220);
  const [shapeH, setShapeH] = useState(140);
  const [cornerRadius, setCornerRadius] = useState(defaultCornerRadius || 16);
  const [sides, setSides] = useState(defaultPolygonSides || 6);
  const [spikes, setSpikes] = useState(defaultStarSpikes || 5);
  const [innerRatio, setInnerRatio] = useState(48);
  const dialogRef = useRef<HTMLDivElement>(null);
  useFocusTrap(dialogRef, Boolean(mode), onClose);

  useEffect(() => {
    if (!mode) return;
    if (mode.kind === 'transform') {
      setTab(mode.initialTab);
    } else if (mode.kind === 'create-shape') {
      const square = mode.tool === 'ellipse' || mode.tool === 'polygon' || mode.tool === 'star' || mode.tool === 'spiral';
      setShapeW(200);
      setShapeH(mode.tool === 'line' ? 2 : square ? 200 : 140);
      setCornerRadius(defaultCornerRadius || 16);
      setSides(defaultPolygonSides || 6);
      setSpikes(defaultStarSpikes || 5);
    }
  }, [mode, defaultCornerRadius, defaultPolygonSides, defaultStarSpikes]);

  if (!mode) return null;

  const submitTransform = (copy: boolean) => {
    onApplyTransform({
      mode: tab,
      dx,
      dy,
      angleDeg,
      scaleX,
      scaleY: uniformScale ? scaleX : scaleY,
      scaleStrokes,
      reflectAxis,
      reflectAngleDeg,
      skewXDeg,
      skewYDeg,
      copy,
    });
    onClose();
  };

  const submitShape = () => {
    if (mode.kind !== 'create-shape') return;
    onCreateShape({
      tool: mode.tool,
      width: Math.max(8, Math.round(shapeW)),
      height: mode.tool === 'line' ? 2 : Math.max(8, Math.round(shapeH)),
      cornerRadius: Math.max(0, Math.round(cornerRadius)),
      sides: Math.max(3, Math.min(24, Math.round(sides))),
      spikes: Math.max(3, Math.min(30, Math.round(spikes))),
      innerRadiusRatio: Math.max(0.15, Math.min(0.85, innerRatio / 100)),
    });
    onClose();
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    e.stopPropagation();
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    } else if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (mode.kind === 'transform') {
        if (hasSelection) submitTransform(false);
      } else {
        submitShape();
      }
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-[2px] p-4"
      onPointerDown={onClose}
      onKeyDown={handleKeyDown}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={mode.kind === 'transform' ? 'Transform Dialog' : 'Exact Shape Dialog'}
        onPointerDown={(e) => e.stopPropagation()}
        className="w-full max-w-[360px] rounded-xl bg-[var(--vm-bg-panel)] border border-[var(--vm-border)] shadow-2xl overflow-hidden text-xs text-[var(--vm-text-primary)]"
      >
        <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-[var(--vm-border)] bg-[var(--vm-bg-elevated)]/60">
          <h3 className="text-xs font-semibold tracking-tight">
            {mode.kind === 'transform'
              ? 'Transform Selection'
              : `Create ${SHAPE_DIALOG_LABELS[mode.tool] ?? 'Shape'}`}
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="p-1 rounded hover:bg-[var(--vm-bg-elevated)] text-[var(--vm-text-muted)] hover:text-[var(--vm-text-primary)]"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        {mode.kind === 'transform' ? (
          <div className="p-3.5 space-y-3">
            {/* Mode Tabs */}
            <div className="grid grid-cols-5 gap-1 p-0.5 rounded-lg bg-[var(--vm-bg-app)] border border-[var(--vm-border)]">
              {TRANSFORM_TABS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={`py-1 rounded text-[11px] font-medium transition-colors ${
                    tab === t.id
                      ? 'bg-sky-600 text-white'
                      : 'text-[var(--vm-text-secondary)] hover:text-[var(--vm-text-primary)]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {!hasSelection && (
              <div className="px-2.5 py-2 rounded-md bg-amber-500/12 border border-amber-500/35 text-amber-300 text-[11px]">
                Select one or more objects on the canvas to transform.
              </div>
            )}

            {tab === 'move' && (
              <div className="grid grid-cols-2 gap-2.5">
                <label className="space-y-1">
                  <span className="text-[11px] text-[var(--vm-text-muted)]">Horizontal (px)</span>
                  <input
                    type="number"
                    value={dx}
                    onChange={(e) => setDx(Number(e.target.value) || 0)}
                    className="w-full h-8 px-2 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] font-mono-tabular focus:outline-none focus:border-sky-500"
                    autoFocus
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] text-[var(--vm-text-muted)]">Vertical (px)</span>
                  <input
                    type="number"
                    value={dy}
                    onChange={(e) => setDy(Number(e.target.value) || 0)}
                    className="w-full h-8 px-2 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] font-mono-tabular focus:outline-none focus:border-sky-500"
                  />
                </label>
              </div>
            )}

            {tab === 'rotate' && (
              <div className="space-y-2.5">
                <label className="block space-y-1">
                  <span className="text-[11px] text-[var(--vm-text-muted)]">Angle (°)</span>
                  <input
                    type="number"
                    value={angleDeg}
                    onChange={(e) => setAngleDeg(Number(e.target.value) || 0)}
                    className="w-full h-8 px-2 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] font-mono-tabular focus:outline-none focus:border-sky-500"
                    autoFocus
                  />
                </label>
                <div className="grid grid-cols-6 gap-1">
                  {[-90, -45, 15, 45, 90, 180].map((a) => (
                    <button
                      key={a}
                      type="button"
                      onClick={() => setAngleDeg(a)}
                      className={`py-1 rounded border text-[10px] font-mono-tabular ${
                        angleDeg === a
                          ? 'border-sky-500 bg-sky-500/20 text-sky-300'
                          : 'border-[var(--vm-border)] bg-[var(--vm-bg-app)] hover:border-sky-500'
                      }`}
                    >
                      {a}°
                    </button>
                  ))}
                </div>
              </div>
            )}

            {tab === 'scale' && (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between text-[11px]">
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={uniformScale}
                      onChange={(e) => setUniformScale(e.target.checked)}
                    />
                    <span>Uniform Scale</span>
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={scaleStrokes}
                      onChange={(e) => setScaleStrokes(e.target.checked)}
                    />
                    <span>Scale Strokes</span>
                  </label>
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <label className="space-y-1">
                    <span className="text-[11px] text-[var(--vm-text-muted)]">
                      {uniformScale ? 'Scale (%)' : 'Horizontal (%)'}
                    </span>
                    <input
                      type="number"
                      min={5}
                      max={2000}
                      value={scaleX}
                      onChange={(e) => {
                        const v = Number(e.target.value) || 100;
                        setScaleX(v);
                        if (uniformScale) setScaleY(v);
                      }}
                      className="w-full h-8 px-2 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] font-mono-tabular focus:outline-none focus:border-sky-500"
                      autoFocus
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[11px] text-[var(--vm-text-muted)]">Vertical (%)</span>
                    <input
                      type="number"
                      min={5}
                      max={2000}
                      disabled={uniformScale}
                      value={uniformScale ? scaleX : scaleY}
                      onChange={(e) => setScaleY(Number(e.target.value) || 100)}
                      className="w-full h-8 px-2 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] font-mono-tabular disabled:opacity-45 focus:outline-none focus:border-sky-500"
                    />
                  </label>
                </div>
              </div>
            )}

            {tab === 'reflect' && (
              <div className="space-y-2.5">
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      ['vertical', 'Vertical'],
                      ['horizontal', 'Horizontal'],
                      ['angle', 'Angle'],
                    ] as const
                  ).map(([ax, lbl]) => (
                    <button
                      key={ax}
                      type="button"
                      onClick={() => setReflectAxis(ax)}
                      className={`py-1.5 rounded border text-[11px] font-medium ${
                        reflectAxis === ax
                          ? 'border-sky-500 bg-sky-500/20 text-sky-300'
                          : 'border-[var(--vm-border)] bg-[var(--vm-bg-app)] hover:border-sky-500'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
                {reflectAxis === 'angle' && (
                  <label className="block space-y-1">
                    <span className="text-[11px] text-[var(--vm-text-muted)]">Axis Angle (°)</span>
                    <input
                      type="number"
                      value={reflectAngleDeg}
                      onChange={(e) => setReflectAngleDeg(Number(e.target.value) || 0)}
                      className="w-full h-8 px-2 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] font-mono-tabular focus:outline-none focus:border-sky-500"
                    />
                  </label>
                )}
              </div>
            )}

            {tab === 'shear' && (
              <div className="grid grid-cols-2 gap-2.5">
                <label className="space-y-1">
                  <span className="text-[11px] text-[var(--vm-text-muted)]">Shear X (°)</span>
                  <input
                    type="number"
                    min={-80}
                    max={80}
                    value={skewXDeg}
                    onChange={(e) => setSkewXDeg(Number(e.target.value) || 0)}
                    className="w-full h-8 px-2 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] font-mono-tabular focus:outline-none focus:border-sky-500"
                    autoFocus
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] text-[var(--vm-text-muted)]">Shear Y (°)</span>
                  <input
                    type="number"
                    min={-80}
                    max={80}
                    value={skewYDeg}
                    onChange={(e) => setSkewYDeg(Number(e.target.value) || 0)}
                    className="w-full h-8 px-2 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] font-mono-tabular focus:outline-none focus:border-sky-500"
                  />
                </label>
              </div>
            )}

            <div className="flex items-center justify-end gap-1.5 pt-2 border-t border-[var(--vm-border-subtle)]">
              <button
                type="button"
                onClick={onClose}
                className="px-3 h-8 rounded border border-[var(--vm-border)] hover:bg-[var(--vm-bg-elevated)] text-[11px]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!hasSelection}
                onClick={() => submitTransform(true)}
                className="px-3 h-8 rounded border border-sky-500/60 bg-sky-500/15 hover:bg-sky-500/25 text-sky-300 disabled:opacity-40 text-[11px] inline-flex items-center gap-1"
              >
                <Copy className="w-3 h-3" />
                <span>Copy</span>
              </button>
              <button
                type="button"
                disabled={!hasSelection}
                onClick={() => submitTransform(false)}
                className="px-3.5 h-8 rounded bg-sky-600 hover:bg-sky-500 text-white disabled:opacity-40 text-[11px] font-semibold inline-flex items-center gap-1"
              >
                <Check className="w-3.5 h-3.5" />
                <span>OK</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="p-3.5 space-y-3">
            <div className="grid grid-cols-2 gap-2.5">
              <label className="space-y-1">
                <span className="text-[11px] text-[var(--vm-text-muted)]">
                  {mode.tool === 'line' ? 'Length (px)' : 'Width (px)'}
                </span>
                <input
                  type="number"
                  min={8}
                  max={5000}
                  value={shapeW}
                  onChange={(e) => setShapeW(Number(e.target.value) || 100)}
                  className="w-full h-8 px-2 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] font-mono-tabular focus:outline-none focus:border-sky-500"
                  autoFocus
                />
              </label>
              {mode.tool !== 'line' && (
                <label className="space-y-1">
                  <span className="text-[11px] text-[var(--vm-text-muted)]">Height (px)</span>
                  <input
                    type="number"
                    min={8}
                    max={5000}
                    value={shapeH}
                    onChange={(e) => setShapeH(Number(e.target.value) || 100)}
                    className="w-full h-8 px-2 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] font-mono-tabular focus:outline-none focus:border-sky-500"
                  />
                </label>
              )}
            </div>

            {mode.tool === 'rounded-rect' && (
              <label className="block space-y-1">
                <span className="text-[11px] text-[var(--vm-text-muted)]">Corner Radius (px)</span>
                <input
                  type="number"
                  min={0}
                  max={300}
                  value={cornerRadius}
                  onChange={(e) => setCornerRadius(Number(e.target.value) || 0)}
                  className="w-full h-8 px-2 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] font-mono-tabular focus:outline-none focus:border-sky-500"
                />
              </label>
            )}

            {mode.tool === 'polygon' && (
              <label className="block space-y-1">
                <span className="text-[11px] text-[var(--vm-text-muted)]">Sides (3–24)</span>
                <input
                  type="number"
                  min={3}
                  max={24}
                  value={sides}
                  onChange={(e) => setSides(Number(e.target.value) || 6)}
                  className="w-full h-8 px-2 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] font-mono-tabular focus:outline-none focus:border-sky-500"
                />
              </label>
            )}

            {mode.tool === 'star' && (
              <div className="grid grid-cols-2 gap-2.5">
                <label className="space-y-1">
                  <span className="text-[11px] text-[var(--vm-text-muted)]">Points (3–30)</span>
                  <input
                    type="number"
                    min={3}
                    max={30}
                    value={spikes}
                    onChange={(e) => setSpikes(Number(e.target.value) || 5)}
                    className="w-full h-8 px-2 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] font-mono-tabular focus:outline-none focus:border-sky-500"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] text-[var(--vm-text-muted)]">Inner Radius (%)</span>
                  <input
                    type="number"
                    min={15}
                    max={85}
                    value={innerRatio}
                    onChange={(e) => setInnerRatio(Number(e.target.value) || 48)}
                    className="w-full h-8 px-2 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] font-mono-tabular focus:outline-none focus:border-sky-500"
                  />
                </label>
              </div>
            )}

            <div className="flex items-center justify-end gap-1.5 pt-2 border-t border-[var(--vm-border-subtle)]">
              <button
                type="button"
                onClick={onClose}
                className="px-3 h-8 rounded border border-[var(--vm-border)] hover:bg-[var(--vm-bg-elevated)] text-[11px]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={submitShape}
                className="px-3.5 h-8 rounded bg-sky-600 hover:bg-sky-500 text-white text-[11px] font-semibold inline-flex items-center gap-1"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Create</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
