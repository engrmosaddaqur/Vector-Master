import React from 'react';
import type { VectorDocument, VectorObject } from '../engine/types';

export interface IsolationBreadcrumbBarProps {
  doc: VectorDocument;
  isolatedGroup: VectorObject;
  rulerOffset: number;
  onSetIsolatedGroupId?: (groupId: string | null) => void;
  onClearSelection: () => void;
}

/**
 * Multi-level Group / Clipping Mask Isolation Mode breadcrumb trail floating
 * over the top-left corner of the canvas viewport.
 */
export const IsolationBreadcrumbBar: React.FC<IsolationBreadcrumbBarProps> = ({
  doc,
  isolatedGroup,
  rulerOffset,
  onSetIsolatedGroupId,
  onClearSelection,
}) => {
  const chain: VectorObject[] = [];
  let cur: VectorObject | undefined = isolatedGroup;
  const seen = new Set<string>();
  while (cur && !seen.has(cur.id)) {
    seen.add(cur.id);
    chain.unshift(cur);
    cur = cur.parentId ? doc.objects[cur.parentId] : undefined;
  }

  return (
    <div
      className="absolute z-30 flex items-center gap-1.5 px-2.5 py-1 rounded bg-slate-950/92 border border-sky-500/40 text-xs text-slate-100 shadow-lg"
      style={{ left: rulerOffset + 12, top: rulerOffset + 10 }}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <button
        type="button"
        onClick={() => {
          onSetIsolatedGroupId?.(null);
          onClearSelection();
        }}
        className="text-sky-400 hover:underline font-medium"
      >
        Canvas
      </button>
      {chain.map((grp, idx) => (
        <React.Fragment key={grp.id}>
          <span className="text-slate-500">›</span>
          {idx < chain.length - 1 ? (
            <button
              type="button"
              onClick={() => {
                onSetIsolatedGroupId?.(grp.id);
                onClearSelection();
              }}
              className="text-sky-300 hover:underline"
            >
              {grp.name}
            </button>
          ) : (
            <span className="font-semibold text-white">
              {grp.isClippingMask ? `Clipping Group (${grp.name})` : grp.name}
            </span>
          )}
        </React.Fragment>
      ))}
      <button
        type="button"
        onClick={() => {
          onSetIsolatedGroupId?.(null);
          onClearSelection();
        }}
        className="ml-1 px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-[10px] text-slate-300"
      >
        Exit (Esc)
      </button>
    </div>
  );
};
