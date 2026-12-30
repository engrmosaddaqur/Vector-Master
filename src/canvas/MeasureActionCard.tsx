import React from 'react';
import type { Point2D, VectorDocument, VectorObject } from '../engine/types';
import { createDefaultFill, createDefaultStroke, createVectorObject, pxToUnit } from '../engine/documentFactory';
import { nextId, normalizePathToOrigin } from '../engine/pathEngine';

export interface MeasureActionCardProps {
  doc: VectorDocument;
  start: Point2D;
  end: Point2D;
  defaultStrokeColor: string;
  onAddObjects: (objs: VectorObject[], select?: boolean, label?: string) => void;
  onClear: () => void;
}

export const MeasureActionCard: React.FC<MeasureActionCardProps> = ({
  doc,
  start,
  end,
  defaultStrokeColor,
  onAddObjects,
  onClear,
}) => {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const dist = Math.hypot(dx, dy);
  const ang = ((-Math.atan2(dy, dx) * 180) / Math.PI + 360) % 360;

  const handleStampDimension = () => {
    const layer = doc.layers.find((l) => l.id === doc.activeLayerId) ?? doc.layers[0];
    const norm = normalizePathToOrigin({
      closed: false,
      points: [
        { id: nextId(), x: start.x, y: start.y, pointType: 'corner' },
        { id: nextId(), x: end.x, y: end.y, pointType: 'corner' },
      ],
    });
    const dimLine = createVectorObject('path', layer.id, {
      name: `Dimension (${Math.round(dist)}px)`,
      x: norm.offsetX,
      y: norm.offsetY,
      width: norm.width,
      height: norm.height,
      pathData: norm.normalized,
      fill: createDefaultFill({ type: 'none' }),
      stroke: createDefaultStroke({
        color: defaultStrokeColor,
        width: 1.5,
        startArrow: 'arrow',
        endArrow: 'arrow',
      }),
    });
    const labelObj = createVectorObject('text', layer.id, {
      name: 'Dimension Label',
      x: Math.round((start.x + end.x) / 2 - 28),
      y: Math.round((start.y + end.y) / 2 - 24),
      width: 96,
      height: 24,
      text: `${pxToUnit(dist, doc.units)} ${doc.units}`,
      fontFamily: 'JetBrains Mono',
      fontSize: 13,
      fontWeight: 600,
      fill: createDefaultFill({ color: defaultStrokeColor }),
    });
    onAddObjects([dimLine, labelObj], true, 'Stamp Dimension');
    onClear();
  };

  return (
    <div
      className="absolute z-30 bottom-4 left-1/2 -translate-x-1/2 bg-slate-950/92 border border-amber-500/40 rounded-md shadow-xl px-3 py-1.5 flex items-center gap-3 text-xs text-slate-200"
      onPointerDown={(e) => e.stopPropagation()}
    >
      <span className="font-mono-tabular text-amber-300">
        D: {pxToUnit(dist, doc.units)} {doc.units} ({Math.round(dist)} px) · ΔX {Math.round(dx)} · ΔY {Math.round(dy)} · {ang.toFixed(1)}°
      </span>
      <button
        type="button"
        onClick={handleStampDimension}
        className="px-2 py-0.5 rounded bg-amber-500/20 border border-amber-400/50 text-amber-200 hover:bg-amber-500/30 whitespace-nowrap"
      >
        Stamp Dimension
      </button>
      <button
        type="button"
        onClick={onClear}
        className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 hover:text-white whitespace-nowrap"
      >
        Clear
      </button>
    </div>
  );
};
