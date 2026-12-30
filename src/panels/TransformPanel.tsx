import React, { useState } from 'react';
import { formatMixedNumeric } from '../app/multiSelectValues';
import type { VectorObject } from '../engine/types';

export interface TransformPanelProps {
  selectedObjects: VectorObject[];
  onUpdateSelected: (
    patch: Partial<VectorObject> | ((o: VectorObject) => Partial<VectorObject>),
    label?: string
  ) => void;
  [extra: string]: unknown;
}

export const TransformPanel: React.FC<TransformPanelProps> = ({
  selectedObjects,
  onUpdateSelected,
}) => {
  const [moveDx, setMoveDx] = useState(20);
  const [moveDy, setMoveDy] = useState(0);
  const obj = selectedObjects[0];
  if (!obj) {
    return (
      <div className="p-3 text-xs text-[var(--vm-text-muted)]">
        Select an object for precision transforms.
      </div>
    );
  }

  const scaleXMixed =
    formatMixedNumeric(selectedObjects, (o) => Math.round((o.scaleX || 1) * 100)) === 'Mixed';
  const scaleYMixed =
    formatMixedNumeric(selectedObjects, (o) => Math.round((o.scaleY || 1) * 100)) === 'Mixed';
  const shearXMixed = formatMixedNumeric(selectedObjects, (o) => o.skewX || 0) === 'Mixed';
  const shearYMixed = formatMixedNumeric(selectedObjects, (o) => o.skewY || 0) === 'Mixed';

  return (
    <div className="p-3 space-y-3 text-xs">
      <div className="space-y-1.5">
        <div className="font-semibold text-[var(--vm-text-secondary)]">Relative Move</div>
        <div className="flex items-center gap-1.5">
          <input
            type="number"
            value={moveDx}
            onChange={(e) => setMoveDx(Number(e.target.value) || 0)}
            className="w-16 px-2 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] font-mono-tabular"
            placeholder="dX"
          />
          <input
            type="number"
            value={moveDy}
            onChange={(e) => setMoveDy(Number(e.target.value) || 0)}
            className="w-16 px-2 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] font-mono-tabular"
            placeholder="dY"
          />
          <button
            type="button"
            onClick={() =>
              onUpdateSelected((o) => ({ x: o.x + moveDx, y: o.y + moveDy }), 'Move Selection')
            }
            className="flex-1 px-2 py-1 rounded bg-sky-600 hover:bg-sky-500 text-white"
          >
            Apply Move
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <label className="space-y-1">
          <span className="text-[11px] text-[var(--vm-text-muted)]">Scale X (%)</span>
          <input
            type="number"
            value={scaleXMixed ? '' : Math.round((obj.scaleX || 1) * 100)}
            placeholder={scaleXMixed ? 'Mixed' : undefined}
            onChange={(e) => {
              if (e.target.value === '') return;
              onUpdateSelected({ scaleX: (Number(e.target.value) || 100) / 100 }, 'Scale X');
            }}
            className="w-full px-2 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] font-mono-tabular placeholder:text-[var(--vm-text-muted)]"
          />
        </label>
        <label className="space-y-1">
          <span className="text-[11px] text-[var(--vm-text-muted)]">Scale Y (%)</span>
          <input
            type="number"
            value={scaleYMixed ? '' : Math.round((obj.scaleY || 1) * 100)}
            placeholder={scaleYMixed ? 'Mixed' : undefined}
            onChange={(e) => {
              if (e.target.value === '') return;
              onUpdateSelected({ scaleY: (Number(e.target.value) || 100) / 100 }, 'Scale Y');
            }}
            className="w-full px-2 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] font-mono-tabular placeholder:text-[var(--vm-text-muted)]"
          />
        </label>
        <label className="space-y-1">
          <span className="text-[11px] text-[var(--vm-text-muted)]">Shear X (°)</span>
          <input
            type="number"
            min={-60}
            max={60}
            value={shearXMixed ? '' : obj.skewX || 0}
            placeholder={shearXMixed ? 'Mixed' : undefined}
            onChange={(e) => {
              if (e.target.value === '') return;
              onUpdateSelected({ skewX: Number(e.target.value) || 0 }, 'Shear X');
            }}
            className="w-full px-2 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] font-mono-tabular placeholder:text-[var(--vm-text-muted)]"
          />
        </label>
        <label className="space-y-1">
          <span className="text-[11px] text-[var(--vm-text-muted)]">Shear Y (°)</span>
          <input
            type="number"
            min={-60}
            max={60}
            value={shearYMixed ? '' : obj.skewY || 0}
            placeholder={shearYMixed ? 'Mixed' : undefined}
            onChange={(e) => {
              if (e.target.value === '') return;
              onUpdateSelected({ skewY: Number(e.target.value) || 0 }, 'Shear Y');
            }}
            className="w-full px-2 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] font-mono-tabular placeholder:text-[var(--vm-text-muted)]"
          />
        </label>
      </div>

      <div className="grid grid-cols-2 gap-1.5">
        <button
          type="button"
          onClick={() =>
            onUpdateSelected((o) => ({ scaleX: (o.scaleX || 1) * -1 }), 'Reflect Horizontal')
          }
          className="px-2 py-1.5 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] hover:border-sky-500"
        >
          Flip Horizontal
        </button>
        <button
          type="button"
          onClick={() =>
            onUpdateSelected((o) => ({ scaleY: (o.scaleY || 1) * -1 }), 'Reflect Vertical')
          }
          className="px-2 py-1.5 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] hover:border-sky-500"
        >
          Flip Vertical
        </button>
      </div>
    </div>
  );
};
