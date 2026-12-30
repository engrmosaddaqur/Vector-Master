import React from 'react';
import type { ToolId } from '../engine/types';

export interface PenFinishHudProps {
  activeTool: ToolId;
  pointCount: number;
  onUndoPoint: () => void;
  onFinish: (closed: boolean) => void;
  onCancel: () => void;
}

export const PenFinishHud: React.FC<PenFinishHudProps> = ({
  activeTool,
  pointCount,
  onUndoPoint,
  onFinish,
  onCancel,
}) => {
  if (pointCount <= 0) return null;
  return (
    <div
      onPointerDown={(e) => e.stopPropagation()}
      className="absolute bottom-4 left-1/2 -translate-x-1/2 z-30 max-w-[96%] overflow-x-auto flex items-center gap-2 px-3 py-2 rounded-lg bg-[var(--vm-bg-panel)] border border-[var(--vm-border)] shadow-lg text-xs"
    >
      <span className="text-[var(--vm-text-secondary)] font-mono-tabular whitespace-nowrap">
        {activeTool === 'curvature' ? 'Curve' : 'Pen'}: {pointCount} pt{pointCount > 1 ? 's' : ''}
      </span>
      <button
        type="button"
        onClick={onUndoPoint}
        className="px-2.5 py-1 min-h-[32px] rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] text-[var(--vm-text-secondary)] hover:text-[var(--vm-text-primary)] whitespace-nowrap"
      >
        Undo Pt
      </button>
      <button
        type="button"
        onClick={() => onFinish(false)}
        disabled={pointCount < 2}
        className="px-2.5 py-1 min-h-[32px] rounded bg-sky-600 text-white hover:bg-sky-500 disabled:opacity-40 whitespace-nowrap"
      >
        Finish Open
      </button>
      <button
        type="button"
        onClick={() => onFinish(true)}
        disabled={pointCount < 3}
        className="px-2.5 py-1 min-h-[32px] rounded bg-emerald-600 text-white hover:bg-emerald-500 disabled:opacity-40 whitespace-nowrap"
      >
        Close Shape
      </button>
      <button
        type="button"
        onClick={onCancel}
        className="px-2 py-1 min-h-[32px] rounded bg-[var(--vm-bg-elevated)] text-[var(--vm-text-secondary)] hover:text-[var(--vm-text-primary)] whitespace-nowrap"
      >
        Cancel
      </button>
    </div>
  );
};
