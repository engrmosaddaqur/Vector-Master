import React, { useEffect, useState } from 'react';
import type { PathfinderOp } from '../engine/booleanOps';
import type { VectorObject } from '../engine/types';

export interface PathfinderPanelProps {
  selectedObjects: VectorObject[];
  onPathfinder: (op: PathfinderOp) => void;
  onApplyLiveCompound?: (op: 'unite' | 'subtract' | 'intersect' | 'exclude') => void;
  onOffsetPath?: (distancePx: number) => void;
  onOutlineStroke?: () => void;
  onSimplifyPath?: (tolerance: number) => void;
  onUpdateBlendSteps?: (sourceAId: string, sourceBId: string, steps: number) => void;
  onJoinPaths?: () => void;
  onAverageAnchors?: () => void;
  onAddAnchorPoints?: () => void;
  onSplitIntoGrid?: (rows: number, cols: number) => void;
  onExpandAppearance?: () => void;
  onConvertLivePaint?: (gapTolerance?: 'small' | 'medium' | 'large') => void;
  [extra: string]: unknown;
}

export const PathfinderPanel: React.FC<PathfinderPanelProps> = ({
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
          <div className="text-[11px] font-semibold text-[var(--vm-text-secondary)]">
            Live Compound (Non-Destructive)
          </div>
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
        <div className="text-[11px] font-semibold text-[var(--vm-text-secondary)]">
          Path Utilities &amp; Precision
        </div>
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
