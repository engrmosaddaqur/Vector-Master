import React from 'react';
import { computeAnchorCornerInfo, shapeToPathData } from '../engine/pathEngine';
import type { AnchorPoint, Artboard, VectorDocument, VectorObject } from '../engine/types';

export interface VertexEditingHudProps {
  doc: VectorDocument;
  activeArtboard: Artboard;
  selectedObjects: VectorObject[];
  selectedAnchor: { objId: string; pointIndex: number } | null;
  selectedAnchors: Array<{ objId: string; pointIndex: number }>;
  objectLocalToWorld: (obj: VectorObject, localPt: { x: number; y: number }) => { x: number; y: number };
  setSelectedAnchor: (anchor: { objId: string; pointIndex: number } | null) => void;
  setSelectedAnchors: (anchors: Array<{ objId: string; pointIndex: number }>) => void;
  onSelectAdjacentVertex?: (delta: -1 | 1) => void;
  onUpdateSelectedVertex?: (objId: string, pointIndex: number, patch: { worldX?: number; worldY?: number }) => void;
  onSetAnchorsPointType?: (pointType: AnchorPoint['pointType'], retractHandles?: boolean) => void;
  onRoundAnchorCorners?: (objId: string, indices: number[], radius: number) => void;
  onAlignSelectedAnchors?: (mode: 'average-h' | 'average-v' | 'average-both') => void;
  onTransformPathTopology?: (op: 'reverse' | 'toggle-closed' | 'set-start' | 'split-at-vertex') => void;
  onDeleteSelectedAnchors?: () => void;
}

/**
 * Floating bottom vertex editing HUD shown during Direct Selection or when
 * anchor points are selected.
 */
export const VertexEditingHud: React.FC<VertexEditingHudProps> = ({
  doc,
  activeArtboard,
  selectedObjects,
  selectedAnchor,
  selectedAnchors,
  objectLocalToWorld,
  setSelectedAnchor,
  setSelectedAnchors,
  onSelectAdjacentVertex,
  onUpdateSelectedVertex,
  onSetAnchorsPointType,
  onRoundAnchorCorners,
  onAlignSelectedAnchors,
  onTransformPathTopology,
  onDeleteSelectedAnchors,
}) => {
  const activeTarget = selectedAnchor ?? selectedAnchors[0] ?? null;
  const vObj = activeTarget
    ? doc.objects[activeTarget.objId]
    : selectedObjects.find((o) => o.type !== 'group' && o.type !== 'image' && o.type !== 'text');
  if (!vObj || vObj.type === 'group' || vObj.type === 'image' || vObj.type === 'text') return null;

  const pd = vObj.pathData ?? shapeToPathData(vObj);
  const vIdx = activeTarget && activeTarget.objId === vObj.id ? activeTarget.pointIndex : 0;
  const pt = pd.points[vIdx];
  if (!pt) return null;

  const hasExplicitVertex = Boolean(activeTarget && activeTarget.objId === vObj.id);
  const selCount = selectedAnchors.length > 0 ? selectedAnchors.length : hasExplicitVertex ? 1 : 0;
  const wPt = objectLocalToWorld(vObj, pt);
  const cornerInfo = vObj.type !== 'ellipse' ? computeAnchorCornerInfo(pd, vIdx) : null;

  return (
    <div
      className="absolute bottom-3 left-1/2 -translate-x-1/2 z-30 max-w-[96%] overflow-x-auto bg-[var(--vm-bg-panel)]/95 backdrop-blur-sm border border-[var(--vm-border)] rounded-lg shadow-xl px-2.5 py-1.5 flex items-center gap-2 text-xs text-[var(--vm-text-primary)]"
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div className="flex items-center gap-1 shrink-0">
        <button
          type="button"
          onClick={() => onSelectAdjacentVertex?.(-1)}
          title="Previous Vertex"
          className="px-1.5 py-0.5 rounded bg-[var(--vm-bg-elevated)] hover:border-sky-500 border border-[var(--vm-border)] text-[var(--vm-text-secondary)]"
        >
          ‹
        </button>
        <span className="font-mono-tabular text-[11px] whitespace-nowrap px-1">
          {selCount > 1 ? `${selCount} Vertices` : `Vertex ${vIdx + 1}/${pd.points.length}`}
        </span>
        <button
          type="button"
          onClick={() => onSelectAdjacentVertex?.(1)}
          title="Next Vertex"
          className="px-1.5 py-0.5 rounded bg-[var(--vm-bg-elevated)] hover:border-sky-500 border border-[var(--vm-border)] text-[var(--vm-text-secondary)]"
        >
          ›
        </button>
      </div>

      {hasExplicitVertex && selCount <= 1 && (
        <div className="flex items-center gap-1.5 border-l border-[var(--vm-border-subtle)] pl-2 shrink-0">
          <label className="flex items-center gap-1 text-[11px] text-[var(--vm-text-muted)]">
            <span>X</span>
            <input
              type="number"
              step={0.5}
              value={Math.round((wPt.x - activeArtboard.x) * 10) / 10}
              onChange={(e) => {
                const val = Number(e.target.value);
                if (!Number.isFinite(val)) return;
                onUpdateSelectedVertex?.(vObj.id, vIdx, { worldX: activeArtboard.x + val });
              }}
              className="w-14 px-1 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] font-mono-tabular text-[11px] text-[var(--vm-text-primary)] text-right"
            />
          </label>
          <label className="flex items-center gap-1 text-[11px] text-[var(--vm-text-muted)]">
            <span>Y</span>
            <input
              type="number"
              step={0.5}
              value={Math.round((wPt.y - activeArtboard.y) * 10) / 10}
              onChange={(e) => {
                const val = Number(e.target.value);
                if (!Number.isFinite(val)) return;
                onUpdateSelectedVertex?.(vObj.id, vIdx, { worldY: activeArtboard.y + val });
              }}
              className="w-14 px-1 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] font-mono-tabular text-[11px] text-[var(--vm-text-primary)] text-right"
            />
          </label>
        </div>
      )}

      <div className="flex items-center gap-0.5 p-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] shrink-0">
        {(['corner', 'smooth', 'symmetric'] as const).map((ptType) => {
          const isActive = hasExplicitVertex && pt.pointType === ptType;
          return (
            <button
              key={ptType}
              type="button"
              onClick={() => {
                if (!hasExplicitVertex) {
                  setSelectedAnchor({ objId: vObj.id, pointIndex: vIdx });
                  setSelectedAnchors([{ objId: vObj.id, pointIndex: vIdx }]);
                }
                onSetAnchorsPointType?.(ptType);
              }}
              className={`px-2 py-0.5 rounded text-[11px] capitalize whitespace-nowrap transition-colors ${
                isActive
                  ? 'bg-sky-600 text-white font-medium'
                  : 'text-[var(--vm-text-secondary)] hover:text-[var(--vm-text-primary)] hover:bg-[var(--vm-bg-elevated)]'
              }`}
            >
              {ptType}
            </button>
          );
        })}
      </div>

      <div className="flex items-center gap-1 border-l border-[var(--vm-border-subtle)] pl-2 shrink-0">
        <button
          type="button"
          onClick={() => onSetAnchorsPointType?.('corner', true)}
          title="Retract Bezier Handles to Sharp Corner"
          className="px-2 py-0.5 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] hover:border-sky-500 text-[11px] whitespace-nowrap"
        >
          Retract
        </button>
        {cornerInfo?.eligible && cornerInfo.maxRadius >= 2 && (
          <button
            type="button"
            onClick={() => {
              const targetIndices =
                selectedAnchors.length > 0
                  ? selectedAnchors.filter((a) => a.objId === vObj.id).map((a) => a.pointIndex)
                  : [vIdx];
              onRoundAnchorCorners?.(
                vObj.id,
                targetIndices.length > 0 ? targetIndices : [vIdx],
                Math.min(12, Math.round(cornerInfo.maxRadius))
              );
            }}
            title="Round Selected Corner Vertex"
            className="px-2 py-0.5 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] hover:border-amber-400 text-[11px] whitespace-nowrap"
          >
            Round Corner
          </button>
        )}
        {selCount >= 2 && (
          <>
            <button
              type="button"
              onClick={() => onAlignSelectedAnchors?.('average-h')}
              title="Align Selected Vertices Vertically (Same X)"
              className="px-1.5 py-0.5 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] hover:border-sky-500 text-[11px] whitespace-nowrap"
            >
              Align X
            </button>
            <button
              type="button"
              onClick={() => onAlignSelectedAnchors?.('average-v')}
              title="Align Selected Vertices Horizontally (Same Y)"
              className="px-1.5 py-0.5 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] hover:border-sky-500 text-[11px] whitespace-nowrap"
            >
              Align Y
            </button>
            <button
              type="button"
              onClick={() => onAlignSelectedAnchors?.('average-both')}
              title="Average Selected Vertices (Ctrl+Alt+J)"
              className="px-1.5 py-0.5 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] hover:border-sky-500 text-[11px] whitespace-nowrap"
            >
              Average
            </button>
          </>
        )}
        <button
          type="button"
          onClick={() => onTransformPathTopology?.('toggle-closed')}
          title="Toggle Open / Closed Path"
          className="px-2 py-0.5 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] hover:border-sky-500 text-[11px] whitespace-nowrap"
        >
          {pd.closed ? 'Open Path' : 'Close Path'}
        </button>
        <button
          type="button"
          onClick={() => onTransformPathTopology?.('reverse')}
          title="Reverse Path Vertex Order"
          className="px-2 py-0.5 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] hover:border-sky-500 text-[11px] whitespace-nowrap"
        >
          Reverse
        </button>
        {hasExplicitVertex && (
          <>
            <button
              type="button"
              onClick={() => onTransformPathTopology?.('split-at-vertex')}
              title="Split Path at Selected Vertex"
              className="px-2 py-0.5 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] hover:border-sky-500 text-[11px] whitespace-nowrap"
            >
              Split
            </button>
            <button
              type="button"
              disabled={pd.points.length <= 2}
              onClick={() => onDeleteSelectedAnchors?.()}
              title="Delete Selected Vertex (Del)"
              className="px-2 py-0.5 rounded bg-rose-500/15 border border-rose-500/40 text-rose-300 hover:bg-rose-500/25 disabled:opacity-35 text-[11px] whitespace-nowrap"
            >
              Delete
            </button>
          </>
        )}
      </div>
    </div>
  );
};
