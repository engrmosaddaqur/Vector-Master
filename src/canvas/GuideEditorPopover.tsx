import React from 'react';
import { unitToPx } from '../engine/documentFactory';
import { nextId } from '../engine/pathEngine';
import type { Artboard, VectorDocument } from '../engine/types';

export interface GuideEditorState {
  guideId: string;
  orientation: 'horizontal' | 'vertical';
  valueStr: string;
  x: number;
  y: number;
}

export interface GuideEditorPopoverProps {
  guideEditor: GuideEditorState;
  doc: VectorDocument;
  activeArtboard: Artboard;
  onChangeValue: (nextValue: string) => void;
  onClose: () => void;
  onCommitDoc: (updater: (draft: VectorDocument) => void, label?: string) => void;
  onSetStatus: (msg: string) => void;
}

/**
 * Interactive floating popover for numeric positioning, centering, duplicating,
 * and deleting a ruler guide line.
 */
export const GuideEditorPopover: React.FC<GuideEditorPopoverProps> = ({
  guideEditor,
  doc,
  activeArtboard,
  onChangeValue,
  onClose,
  onCommitDoc,
  onSetStatus,
}) => {
  return (
    <div
      className="fixed z-50 w-64 p-3 rounded-lg bg-[var(--vm-bg-panel)] border border-cyan-500/40 shadow-2xl text-xs text-[var(--vm-text-primary)] space-y-2.5"
      style={{
        left: Math.min(guideEditor.x + 8, window.innerWidth - 270),
        top: Math.min(guideEditor.y + 8, window.innerHeight - 210),
      }}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div className="flex items-center justify-between">
        <span className="font-semibold text-cyan-300">
          {guideEditor.orientation === 'horizontal' ? 'Horizontal Guide' : 'Vertical Guide'}
        </span>
        <button
          type="button"
          onClick={onClose}
          className="text-[var(--vm-text-muted)] hover:text-[var(--vm-text-primary)] px-1"
        >
          ✕
        </button>
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const val = Number(guideEditor.valueStr);
          if (!Number.isFinite(val)) return;
          const origin = guideEditor.orientation === 'horizontal' ? activeArtboard.y : activeArtboard.x;
          const pxOffset =
            doc.units === 'px'
              ? val
              : doc.units === 'pt'
                ? val / 0.75
                : doc.units === 'in'
                  ? val * 96
                  : (val / 25.4) * 96;
          const nextPos = Number((origin + pxOffset).toFixed(2));
          onCommitDoc((draft) => {
            const target = draft.guides.find((item) => item.id === guideEditor.guideId);
            if (target) target.position = nextPos;
          }, 'Edit Guide Position');
          onSetStatus(`Guide set to ${val} ${doc.units}`);
          onClose();
        }}
        className="flex items-center gap-1.5"
      >
        <input
          type="number"
          step="any"
          autoFocus
          value={guideEditor.valueStr}
          onChange={(e) => onChangeValue(e.target.value)}
          className="flex-1 px-2 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] font-mono-tabular text-xs focus:outline-none focus:border-cyan-400"
        />
        <span className="text-[11px] font-mono-tabular text-[var(--vm-text-muted)] uppercase">
          {doc.units}
        </span>
        <button
          type="submit"
          className="px-2.5 py-1 rounded bg-cyan-600 text-white hover:bg-cyan-500 font-medium"
        >
          Set
        </button>
      </form>
      <div className="grid grid-cols-3 gap-1 pt-1 border-t border-[var(--vm-border)]">
        <button
          type="button"
          onClick={() => {
            const centerPos =
              guideEditor.orientation === 'horizontal'
                ? activeArtboard.y + activeArtboard.height / 2
                : activeArtboard.x + activeArtboard.width / 2;
            onCommitDoc((draft) => {
              const target = draft.guides.find((item) => item.id === guideEditor.guideId);
              if (target) target.position = centerPos;
            }, 'Center Guide');
            onClose();
          }}
          className="px-2 py-1 rounded bg-[var(--vm-bg-elevated)] hover:bg-sky-500/20 text-[11px]"
        >
          Center
        </button>
        <button
          type="button"
          onClick={() => {
            onCommitDoc((draft) => {
              const target = draft.guides.find((item) => item.id === guideEditor.guideId);
              if (target) {
                draft.guides.push({
                  id: nextId('gd'),
                  orientation: target.orientation,
                  position:
                    target.position +
                    unitToPx(doc.units === 'in' ? 0.5 : doc.units === 'mm' ? 10 : 20, doc.units),
                });
              }
            }, 'Duplicate Guide');
            onClose();
          }}
          className="px-2 py-1 rounded bg-[var(--vm-bg-elevated)] hover:bg-sky-500/20 text-[11px]"
        >
          Duplicate
        </button>
        <button
          type="button"
          onClick={() => {
            onCommitDoc((draft) => {
              draft.guides = draft.guides.filter((item) => item.id !== guideEditor.guideId);
            }, 'Delete Guide');
            onSetStatus('Guide deleted');
            onClose();
          }}
          className="px-2 py-1 rounded bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 text-[11px]"
        >
          Delete
        </button>
      </div>
    </div>
  );
};
