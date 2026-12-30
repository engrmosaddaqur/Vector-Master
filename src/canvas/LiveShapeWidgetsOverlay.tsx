import React from 'react';
import {
  getLiveCornerWidgetPositions,
  getPolygonSidesWidgetPosition,
  getRepeatRadiusWidgetPosition,
  getStarInnerRadiusWidgetPosition,
  getStarSpikesWidgetPosition,
  RectCornerKey,
} from '../engine/dynamicWidgetsEngine';
import type { Point2D, ToolId, VectorObject } from '../engine/types';

export type LiveWidgetKind =
  | 'corner'
  | 'poly-sides'
  | 'star-inner'
  | 'star-spikes'
  | 'repeat-radius';

export interface ActiveLiveWidgetHud {
  widget: LiveWidgetKind;
  currVal: number;
  hudPos: Point2D;
}

export interface LiveShapeWidgetsOverlayProps {
  obj: VectorObject;
  activeTool: ToolId;
  zoom: number;
  isTouchLayout: boolean;
  activeWidgetHud: ActiveLiveWidgetHud | null;
  clientToWorld: (clientX: number, clientY: number) => Point2D;
  onStartLiveWidgetDrag: (params: {
    widget: LiveWidgetKind;
    objId: string;
    corner?: RectCornerKey;
    startWorld: Point2D;
    startVal: number;
    hudPos: Point2D;
  }) => void;
}

export function isLiveShapeWidgetTool(activeTool: ToolId): boolean {
  return (
    activeTool === 'select' ||
    activeTool === 'direct-select' ||
    activeTool === 'rounded-rect' ||
    activeTool === 'corner-radius' ||
    activeTool === 'polygon' ||
    activeTool === 'star'
  );
}

export const LiveShapeWidgetsOverlay: React.FC<LiveShapeWidgetsOverlayProps> = ({
  obj,
  activeTool,
  zoom,
  isTouchLayout,
  activeWidgetHud,
  clientToWorld,
  onStartLiveWidgetDrag,
}) => {
  if (obj.locked || !isLiveShapeWidgetTool(activeTool)) {
    return null;
  }

  const dotR = (isTouchLayout ? 7.5 : 4.6) / zoom;
  const dSize = (isTouchLayout ? 8.5 : 5.2) / zoom;

  const renderDiamond = (
    key: string,
    pt: Point2D,
    color: string,
    title: string,
    onDown: (e: React.PointerEvent<SVGPolygonElement>) => void
  ) => (
    <polygon
      key={key}
      points={`${pt.x},${pt.y - dSize} ${pt.x + dSize},${pt.y} ${pt.x},${pt.y + dSize} ${pt.x - dSize},${pt.y}`}
      fill="#FFFFFF"
      stroke={color}
      strokeWidth={1.7 / zoom}
      style={{ cursor: 'ew-resize' }}
      onPointerDown={onDown}
    >
      <title>{title}</title>
    </polygon>
  );

  return (
    <g data-overlay="live-shape-widgets">
      {obj.type === 'rect' &&
        getLiveCornerWidgetPositions(obj, zoom).map((cw) => (
          <circle
            key={`lc_${cw.key}`}
            cx={cw.pos.x}
            cy={cw.pos.y}
            r={dotR}
            fill="#FFFFFF"
            stroke="#0EA5E9"
            strokeWidth={1.7 / zoom}
            style={{ cursor: 'nwse-resize' }}
            onPointerDown={(e) => {
              if (e.pointerType === 'mouse' && e.button !== 0) return;
              e.stopPropagation();
              const startWorld = clientToWorld(e.clientX, e.clientY);
              const curr = Math.round(Math.max(obj.rx || 0, obj.ry || 0));
              onStartLiveWidgetDrag({
                widget: 'corner',
                objId: obj.id,
                corner: cw.key,
                startWorld,
                startVal: curr,
                hudPos: cw.pos,
              });
            }}
          >
            <title>Drag to round all corners (Alt+drag for single corner)</title>
          </circle>
        ))}

      {obj.type === 'polygon' && (() => {
        const pt = getPolygonSidesWidgetPosition(obj, zoom);
        const startVal = Math.max(3, obj.sides ?? 6);
        return renderDiamond(
          'poly_sides_w',
          pt,
          '#10B981',
          `Drag left/right to adjust polygon sides (${startVal})`,
          (e) => {
            if (e.pointerType === 'mouse' && e.button !== 0) return;
            e.stopPropagation();
            const startWorld = clientToWorld(e.clientX, e.clientY);
            onStartLiveWidgetDrag({
              widget: 'poly-sides',
              objId: obj.id,
              startWorld,
              startVal,
              hudPos: pt,
            });
          }
        );
      })()}

      {obj.type === 'star' && (() => {
        const innerPt = getStarInnerRadiusWidgetPosition(obj);
        const spikesPt = getStarSpikesWidgetPosition(obj, zoom);
        const startInner = obj.innerRadiusRatio ?? 0.45;
        const startSpikes = Math.max(3, obj.spikes ?? 5);
        return (
          <>
            {renderDiamond(
              'star_inner_w',
              innerPt,
              '#F59E0B',
              `Drag radially to adjust star inner radius (${Math.round(startInner * 100)}%)`,
              (e) => {
                if (e.pointerType === 'mouse' && e.button !== 0) return;
                e.stopPropagation();
                const startWorld = clientToWorld(e.clientX, e.clientY);
                onStartLiveWidgetDrag({
                  widget: 'star-inner',
                  objId: obj.id,
                  startWorld,
                  startVal: startInner,
                  hudPos: innerPt,
                });
              }
            )}
            {renderDiamond(
              'star_spikes_w',
              spikesPt,
              '#10B981',
              `Drag left/right to adjust star points (${startSpikes})`,
              (e) => {
                if (e.pointerType === 'mouse' && e.button !== 0) return;
                e.stopPropagation();
                const startWorld = clientToWorld(e.clientX, e.clientY);
                onStartLiveWidgetDrag({
                  widget: 'star-spikes',
                  objId: obj.id,
                  startWorld,
                  startVal: startSpikes,
                  hudPos: spikesPt,
                });
              }
            )}
          </>
        );
      })()}

      {obj.type === 'group' && obj.repeatMode === 'radial' && (() => {
        const rPt = getRepeatRadiusWidgetPosition(obj);
        const startR = Math.round(obj.repeatRadius ?? Math.max(obj.width, obj.height) * 0.6);
        return renderDiamond(
          'repeat_radius_w',
          rPt,
          '#A855F7',
          `Drag radially to resize live repeat radius (${startR}px)`,
          (e) => {
            if (e.pointerType === 'mouse' && e.button !== 0) return;
            e.stopPropagation();
            const startWorld = clientToWorld(e.clientX, e.clientY);
            onStartLiveWidgetDrag({
              widget: 'repeat-radius',
              objId: obj.id,
              startWorld,
              startVal: startR,
              hudPos: rPt,
            });
          }
        );
      })()}

      {activeWidgetHud && (() => {
        const text =
          activeWidgetHud.widget === 'corner'
            ? `R: ${activeWidgetHud.currVal}px`
            : activeWidgetHud.widget === 'poly-sides'
              ? `Sides: ${activeWidgetHud.currVal}`
              : activeWidgetHud.widget === 'star-inner'
                ? `Inner: ${Math.round(activeWidgetHud.currVal * 100)}%`
                : activeWidgetHud.widget === 'star-spikes'
                  ? `Points: ${activeWidgetHud.currVal}`
                  : `Radius: ${activeWidgetHud.currVal}px`;
        const bx = activeWidgetHud.hudPos.x + 12 / zoom;
        const by = activeWidgetHud.hudPos.y - 24 / zoom;
        const bw = (text.length * 6.4 + 14) / zoom;
        const bh = 18 / zoom;
        return (
          <g pointerEvents="none">
            <rect
              x={bx}
              y={by}
              width={bw}
              height={bh}
              rx={4 / zoom}
              fill="#0F172A"
              fillOpacity={0.92}
              stroke="#38BDF8"
              strokeWidth={1 / zoom}
            />
            <text
              x={bx + 7 / zoom}
              y={by + 12.5 / zoom}
              fill="#F8FAFC"
              fontSize={10 / zoom}
              fontFamily="JetBrains Mono, monospace"
              fontWeight={600}
            >
              {text}
            </text>
          </g>
        );
      })()}
    </g>
  );
};
