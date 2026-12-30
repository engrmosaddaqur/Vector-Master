import React from 'react';
import { shapeToPathData } from '../engine/pathEngine';
import type { FreeDistortQuad } from '../engine/illustratorToolsEngine';
import type { PathData, Point2D, VectorDocument, VectorObject } from '../engine/types';

export interface FreeDistortQuadOverlayProps {
  doc: VectorDocument;
  selectedObjects: VectorObject[];
  selectionBounds: { x: number; y: number; width: number; height: number };
  zoom: number;
  isTouchLayout: boolean;
  dragQuad: FreeDistortQuad | null;
  onStartCornerDrag: (payload: {
    corner: 'tl' | 'tr' | 'br' | 'bl';
    origBounds: { x: number; y: number; width: number; height: number };
    origQuad: FreeDistortQuad;
    origWorldPaths: Record<string, PathData>;
  }) => void;
  onSetStatus: (msg: string) => void;
}

/**
 * Self-contained SVG overlay for Free Distort 4-corner perspective quad handles.
 */
export const FreeDistortQuadOverlay: React.FC<FreeDistortQuadOverlayProps> = ({
  doc,
  selectedObjects,
  selectionBounds,
  zoom,
  isTouchLayout,
  dragQuad,
  onStartCornerDrag,
  onSetStatus,
}) => {
  const singleDistorted = selectedObjects.length === 1 ? selectedObjects[0].freeDistort : undefined;
  const quad: FreeDistortQuad =
    dragQuad ??
    (singleDistorted
      ? singleDistorted.quad
      : {
          tl: { x: selectionBounds.x, y: selectionBounds.y },
          tr: { x: selectionBounds.x + selectionBounds.width, y: selectionBounds.y },
          br: { x: selectionBounds.x + selectionBounds.width, y: selectionBounds.y + selectionBounds.height },
          bl: { x: selectionBounds.x, y: selectionBounds.y + selectionBounds.height },
        });
  const hs = (isTouchLayout ? 10 : 6.5) / zoom;

  const startCornerDrag = (corner: 'tl' | 'tr' | 'br' | 'bl', e: React.PointerEvent<SVGRectElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.stopPropagation();
    const origWorldPaths: Record<string, PathData> = {};
    const addObjPath = (o: VectorObject) => {
      if (o.locked || o.type === 'group' || o.type === 'image' || o.type === 'text') return;
      const pd = o.pathData ?? shapeToPathData(o);
      const rad = ((o.rotation || 0) * Math.PI) / 180;
      const cos = Math.cos(rad);
      const sin = Math.sin(rad);
      const cx = o.x + o.width / 2;
      const cy = o.y + o.height / 2;
      const toW = (lx: number, ly: number) => {
        const rx = o.x + lx - cx;
        const ry = o.y + ly - cy;
        return { x: cx + rx * cos - ry * sin, y: cy + rx * sin + ry * cos };
      };
      origWorldPaths[o.id] = {
        closed: pd.closed,
        points: pd.points.map((p) => {
          const wp = toW(p.x, p.y);
          const inW = p.inHandle ? toW(p.x + p.inHandle.dx, p.y + p.inHandle.dy) : null;
          const outW = p.outHandle ? toW(p.x + p.outHandle.dx, p.y + p.outHandle.dy) : null;
          return {
            ...p,
            x: wp.x,
            y: wp.y,
            inHandle: inW ? { dx: inW.x - wp.x, dy: inW.y - wp.y } : undefined,
            outHandle: outW ? { dx: outW.x - wp.x, dy: outW.y - wp.y } : undefined,
          };
        }),
      };
    };

    selectedObjects.forEach((o) => {
      if (o.type === 'group' && o.childrenIds) {
        o.childrenIds.forEach((cid) => {
          const c = doc.objects[cid];
          if (c) addObjPath(c);
        });
      } else {
        addObjPath(o);
      }
    });

    if (Object.keys(origWorldPaths).length === 0) {
      onSetStatus('Select a vector path or shape to apply Free Distort');
      return;
    }

    onStartCornerDrag({
      corner,
      origBounds: { ...selectionBounds },
      origQuad: { ...quad },
      origWorldPaths,
    });
  };

  const corners: Array<{ key: 'tl' | 'tr' | 'br' | 'bl'; pt: Point2D }> = [
    { key: 'tl', pt: quad.tl },
    { key: 'tr', pt: quad.tr },
    { key: 'br', pt: quad.br },
    { key: 'bl', pt: quad.bl },
  ];

  return (
    <g>
      <polygon
        points={`${quad.tl.x},${quad.tl.y} ${quad.tr.x},${quad.tr.y} ${quad.br.x},${quad.br.y} ${quad.bl.x},${quad.bl.y}`}
        fill="rgba(14, 165, 233, 0.05)"
        stroke="#0EA5E9"
        strokeWidth={1.5 / zoom}
        strokeDasharray={`${5 / zoom} ${3 / zoom}`}
        pointerEvents="none"
      />
      {corners.map(({ key, pt }) => (
        <rect
          key={`fd_${key}`}
          x={pt.x - hs}
          y={pt.y - hs}
          width={hs * 2}
          height={hs * 2}
          rx={1.5 / zoom}
          fill="#FFFFFF"
          stroke="#0EA5E9"
          strokeWidth={1.6 / zoom}
          style={{ cursor: 'crosshair' }}
          onPointerDown={(e) => startCornerDrag(key, e)}
        >
          <title>Drag corner independently to Free Distort perspective</title>
        </rect>
      ))}
    </g>
  );
};
