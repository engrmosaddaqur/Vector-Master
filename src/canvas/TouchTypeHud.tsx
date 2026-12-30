import React from 'react';
import type { VectorDocument, VectorObject } from '../engine/types';

export interface TouchTypeHudProps {
  obj: VectorObject;
  charIndex: number;
  onCommitDoc: (updater: (draft: VectorDocument) => void, label: string) => void;
}

export const TouchTypeHud: React.FC<TouchTypeHudProps> = ({ obj, charIndex, onCommitDoc }) => {
  const lt = obj.letterTransforms?.find((l) => l.index === charIndex);
  const charLabel = Array.from(obj.text ?? '')[charIndex] ?? '?';

  const patchChar = (delta: { scale?: number; rotate?: number; dy?: number }) => {
    onCommitDoc((draft) => {
      const target = draft.objects[obj.id];
      if (!target) return;
      const list = [...(target.letterTransforms ?? [])];
      const idx = list.findIndex((item) => item.index === charIndex);
      const base = idx >= 0 ? list[idx] : { index: charIndex };
      const updated = { ...base, ...delta };
      if (idx >= 0) list[idx] = updated;
      else list.push(updated);
      target.letterTransforms = list;
    }, 'Touch Type Glyph Transform');
  };

  return (
    <div
      className="absolute z-30 bottom-4 left-1/2 -translate-x-1/2 bg-slate-950/92 border border-sky-500/40 rounded-md shadow-xl px-3 py-1.5 flex items-center gap-3 text-xs text-slate-200"
      onPointerDown={(e) => e.stopPropagation()}
    >
      <span className="font-semibold text-sky-300">
        Char #{charIndex + 1} "{charLabel}"
      </span>
      <label className="flex items-center gap-1">
        <span className="text-[10px] text-slate-400">Scale</span>
        <input
          type="number"
          step={0.1}
          min={0.4}
          max={3}
          value={lt?.scale ?? 1}
          onChange={(e) => patchChar({ scale: Number(e.target.value) || 1 })}
          className="w-12 px-1 py-0.5 rounded bg-slate-800 border border-slate-700 font-mono-tabular text-[11px]"
        />
      </label>
      <label className="flex items-center gap-1">
        <span className="text-[10px] text-slate-400">Rot°</span>
        <input
          type="number"
          step={5}
          min={-180}
          max={180}
          value={lt?.rotate ?? 0}
          onChange={(e) => patchChar({ rotate: Number(e.target.value) || 0 })}
          className="w-12 px-1 py-0.5 rounded bg-slate-800 border border-slate-700 font-mono-tabular text-[11px]"
        />
      </label>
      <button
        type="button"
        onClick={() => {
          onCommitDoc((draft) => {
            const target = draft.objects[obj.id];
            if (target) {
              target.letterTransforms = (target.letterTransforms ?? []).filter(
                (item) => item.index !== charIndex
              );
            }
          }, 'Reset Touch Type Glyph');
        }}
        className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-[11px]"
      >
        Reset
      </button>
    </div>
  );
};
