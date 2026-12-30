import React from 'react';
import type { Point2D, VectorObject } from '../engine/types';

export interface LiveCornerWidgetsOverlayProps {
  obj: VectorObject;
  zoom: number;
  isTouchLayout: boolean;
  objectLocalToWorld: (obj: VectorObject, localPt: Point2D) => Point2D;
  onStartRectCornerDrag: (params: {
    objId: string;
    cornerX: number;
    cornerY: number;
    dirX: number;
    dirY: number;
    maxRadius: number;
    radius: number;
  }) => void;
}

export const LiveCornerWidgetsOverlay: React.FC<LiveCornerWidgetsOverlayProps> = ({
  obj,
  zoom,
  isTouchLayout,
  objectLocalToWorld,
  onStartRectCornerDrag,
}) => {
  if (obj.type !== 'rect') return null;

  const maxR = Math.floor(Math.min(obj.width, obj.height) / 2);
  if (maxR < 4) return null;

  const curR = Math.max(0, Math.min(maxR, obj.rx ?? 0));
  const inset = Math.min(maxR, Math.max(curR, 14 / zoom));
  const cornerDefs = [
    { id: 'tl', lx: 0, ly: 0, dx: 1, dy: 1 },
    { id: 'tr', lx: obj.width, ly: 0, dx: -1, dy: 1 },
    { id: 'br', lx: obj.width, ly: obj.height, dx: -1, dy: -1 },
    { id: 'bl', lx: 0, ly: obj.height, dx: 1, dy: -1 },
  ];
  const widgetR = (isTouchLayout ? 6.5 : 4.2) / zoom;

  return (
    <g data-overlay="live-corner-widgets">
      {cornerDefs.map((c) => {
        const cornerW = objectLocalToWorld(obj, { x: c.lx, y: c.ly });
        const widgetW = objectLocalToWorld(obj, { x: c.lx + c.dx * inset, y: c.ly + c.dy * inset });
        const dirLen = Math.hypot(widgetW.x - cornerW.x, widgetW.y - cornerW.y) || 1;
        const dirW = {
          x: ((widgetW.x - cornerW.x) / dirLen) * Math.SQRT2,
          y: ((widgetW.y - cornerW.y) / dirLen) * Math.SQRT2,
        };
        return (
          <g
            key={`rect_cr_${c.id}`}
            style={{ cursor: 'pointer' }}
            onPointerDown={(e) => {
              if (e.pointerType === 'mouse' && e.button !== 0) return;
              e.stopPropagation();
              onStartRectCornerDrag({
                objId: obj.id,
                cornerX: cornerW.x,
                cornerY: cornerW.y,
                dirX: dirW.x,
                dirY: dirW.y,
                maxRadius: maxR,
                radius: curR,
              });
            }}
          >
            <circle
              cx={widgetW.x}
              cy={widgetW.y}
              r={widgetR}
              fill="#FFFFFF"
              stroke="#0284C7"
              strokeWidth={1.5 / zoom}
            />
            <circle cx={widgetW.x} cy={widgetW.y} r={widgetR * 0.38} fill="#0284C7" pointerEvents="none" />
          </g>
        );
      })}
    </g>
  );
};
