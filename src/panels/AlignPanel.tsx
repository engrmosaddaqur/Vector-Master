import React, { useState } from 'react';
import type { AlignMode, DistributeMode } from '../engine/documentFactory';
import type { VectorObject } from '../engine/types';

export interface AlignPanelProps {
  selectedObjects: VectorObject[];
  onAlign: (mode: AlignMode, toArtboard: boolean, keyObjectId?: string | null) => void;
  onDistribute: (mode: DistributeMode, spacingPx?: number, keyObjectId?: string | null) => void;
  [extra: string]: unknown;
}

export const AlignPanel: React.FC<AlignPanelProps> = ({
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
