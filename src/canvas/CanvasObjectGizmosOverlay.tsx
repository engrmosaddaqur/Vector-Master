import React from 'react';
import type { Point2D, ToolId, VectorDocument, VectorObject } from '../engine/types';

export interface CanvasObjectGizmosOverlayProps {
  doc: VectorDocument;
  selectedObjects: VectorObject[];
  activeTool: ToolId;
  zoom: number;
  isTouchLayout: boolean;
  touchTypeTarget: { objId: string; charIndex: number } | null;
  objectLocalToWorld: (obj: VectorObject, localPt: Point2D) => Point2D;
  onStartTextPathOffsetDrag: (params: {
    objId: string;
    startPt: Point2D;
    endPt: Point2D;
    offsetPct: number;
  }) => void;
  onStartPuppetPinDrag: (params: { objId: string; pinId: string }) => void;
}

export const CanvasObjectGizmosOverlay: React.FC<CanvasObjectGizmosOverlayProps> = ({
  doc,
  selectedObjects,
  activeTool,
  zoom,
  isTouchLayout,
  touchTypeTarget,
  objectLocalToWorld,
  onStartTextPathOffsetDrag,
  onStartPuppetPinDrag,
}) => {
  const handleR = (isTouchLayout ? 9 : 6) / zoom;

  return (
    <g data-overlay="canvas-object-gizmos">
      {/* Draggable Text-on-Path Start Offset Handle */}
      {selectedObjects.length === 1 &&
        selectedObjects[0].type === 'text' &&
        selectedObjects[0].textOnPathData &&
        selectedObjects[0].textOnPathData.points.length >= 2 &&
        (() => {
          const obj = selectedObjects[0];
          const pts = obj.textOnPathData!.points;
          const startPt = objectLocalToWorld(obj, pts[0]);
          const endPt = objectLocalToWorld(obj, pts[pts.length - 1]);
          const pct = Math.max(0, Math.min(85, obj.textPathStartOffset ?? 5));
          const t = pct / 100;
          const hx = startPt.x + (endPt.x - startPt.x) * t;
          const hy = startPt.y + (endPt.y - startPt.y) * t;
          const hr = (isTouchLayout ? 7.5 : 5) / zoom;
          return (
            <g data-overlay="text-path-offset-handle">
              <line
                x1={startPt.x}
                y1={startPt.y}
                x2={endPt.x}
                y2={endPt.y}
                stroke="rgba(245,158,11,0.45)"
                strokeWidth={1 / zoom}
                strokeDasharray={`${3 / zoom} ${3 / zoom}`}
                pointerEvents="none"
              />
              <rect
                x={hx - hr}
                y={hy - hr}
                width={hr * 2}
                height={hr * 2}
                transform={`rotate(45 ${hx} ${hy})`}
                fill="#F59E0B"
                stroke="#FFFFFF"
                strokeWidth={1.6 / zoom}
                style={{ cursor: 'ew-resize' }}
                onPointerDown={(e) => {
                  if (e.pointerType === 'mouse' && e.button !== 0) return;
                  e.stopPropagation();
                  onStartTextPathOffsetDrag({
                    objId: obj.id,
                    startPt,
                    endPt,
                    offsetPct: pct,
                  });
                }}
              />
            </g>
          );
        })()}

      {/* Puppet Warp Pin Gizmos */}
      {selectedObjects.map((obj) => {
        if (!obj.puppetPins?.length) return null;
        return (
          <g key={`pw_pins_${obj.id}`} data-overlay="puppet-warp-pins">
            {obj.puppetPins.map((pin) => {
              const wp = objectLocalToWorld(obj, { x: pin.x, y: pin.y });
              const origWp = objectLocalToWorld(obj, { x: pin.origX, y: pin.origY });
              return (
                <g key={pin.id}>
                  <line
                    x1={origWp.x}
                    y1={origWp.y}
                    x2={wp.x}
                    y2={wp.y}
                    stroke="#F59E0B"
                    strokeWidth={1.2 / zoom}
                    strokeDasharray={`${3 / zoom} ${2 / zoom}`}
                    pointerEvents="none"
                  />
                  <circle
                    cx={wp.x}
                    cy={wp.y}
                    r={handleR * 1.15}
                    fill="#F59E0B"
                    stroke="#0F172A"
                    strokeWidth={2 / zoom}
                    style={{ cursor: 'move' }}
                    onPointerDown={(e) => {
                      if (e.pointerType === 'mouse' && e.button !== 0) return;
                      e.stopPropagation();
                      onStartPuppetPinDrag({ objId: obj.id, pinId: pin.id });
                    }}
                  />
                </g>
              );
            })}
          </g>
        );
      })}

      {/* Touch Type Active Letter Box */}
      {activeTool === 'touch-type' &&
        touchTypeTarget &&
        doc.objects[touchTypeTarget.objId] &&
        (() => {
          const tObj = doc.objects[touchTypeTarget.objId];
          const fs = tObj.fontSize ?? 24;
          const avgW = Math.max(8, fs * 0.56 + (tObj.letterSpacing ?? 0));
          const lt = tObj.letterTransforms?.find((l) => l.index === touchTypeTarget.charIndex);
          const lx = touchTypeTarget.charIndex * avgW + (lt?.dx ?? 0);
          const ly = lt?.dy ?? 0;
          const boxPt = objectLocalToWorld(tObj, { x: lx, y: ly });
          return (
            <rect
              data-overlay="touch-type-letter-box"
              x={boxPt.x}
              y={boxPt.y}
              width={avgW * (lt?.scale ?? 1)}
              height={fs * 1.2 * (lt?.scale ?? 1)}
              fill="rgba(56,189,248,0.12)"
              stroke="#38BDF8"
              strokeWidth={1.5 / zoom}
              pointerEvents="none"
            />
          );
        })()}
    </g>
  );
};
