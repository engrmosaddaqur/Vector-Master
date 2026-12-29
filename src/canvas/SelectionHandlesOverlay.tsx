import React from 'react';
import {
  computeAutoFitTextBoxHeight,
  convertTextObjectMode,
  measureTextFrameOverflow,
} from '../engine/typeToolHelpers';
import { Point2D, ToolId, VectorDocument, VectorObject } from '../engine/types';

export interface SelectionBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export type SelectionTransformDrag =
  | {
      kind: 'rotate';
      center: Point2D;
      startAngle: number;
      origRotations: Record<string, number>;
      rotatingBox: SelectionBox;
    }
  | {
      kind: 'resize';
      handle: string;
      startWorld: Point2D;
      origBox: SelectionBox;
      rootIds: string[];
      origObjects: Record<string, VectorObject>;
    }
  | {
      kind: 'shear';
      edge: 'n' | 's' | 'w' | 'e';
      startWorld: Point2D;
      origBox: SelectionBox;
      rootIds: string[];
      origObjects: Record<string, { skewX: number; skewY: number }>;
    };

export interface SelectionHandlesOverlayProps {
  selectionBounds: SelectionBox;
  selectedObjects: VectorObject[];
  doc: VectorDocument;
  zoom: number;
  activeTool: ToolId;
  editingTextId: string | null;
  isTouchLayout: boolean;
  clientToWorld: (clientX: number, clientY: number) => Point2D;
  onStartDrag: (drag: SelectionTransformDrag) => void;
  onCommitDoc: (updater: (draft: VectorDocument) => void, label?: string) => void;
  onSetStatus: (msg: string) => void;
}

/**
 * Interactive SVG selection bounding box overlay: rotation handle,
 * 8 resize handles, Point ↔ Area Type lollipop + overset [+] indicator,
 * and Free-Transform edge shear diamonds.
 */
export const SelectionHandlesOverlay: React.FC<SelectionHandlesOverlayProps> = ({
  selectionBounds,
  selectedObjects,
  doc,
  zoom,
  activeTool,
  editingTextId,
  isTouchLayout,
  clientToWorld,
  onStartDrag,
  onCommitDoc,
  onSetStatus,
}) => {
  return (
    <g>
      <rect
        x={selectionBounds.x}
        y={selectionBounds.y}
        width={selectionBounds.width}
        height={selectionBounds.height}
        fill="none"
        stroke="#38BDF8"
        strokeWidth={1.5 / zoom}
        pointerEvents="none"
      />
      {/* Rotation Handle */}
      <line
        x1={selectionBounds.x + selectionBounds.width / 2}
        y1={selectionBounds.y}
        x2={selectionBounds.x + selectionBounds.width / 2}
        y2={selectionBounds.y - 24 / zoom}
        stroke="#38BDF8"
        strokeWidth={1.2 / zoom}
      />
      <circle
        cx={selectionBounds.x + selectionBounds.width / 2}
        cy={selectionBounds.y - 24 / zoom}
        r={(isTouchLayout ? 9 : 5.5) / zoom}
        fill="#FFFFFF"
        stroke="#0284C7"
        strokeWidth={2 / zoom}
        style={{ cursor: 'grab' }}
        onPointerDown={(e) => {
          if (e.pointerType === 'mouse' && e.button !== 0) return;
          e.stopPropagation();
          const center = {
            x: selectionBounds.x + selectionBounds.width / 2,
            y: selectionBounds.y + selectionBounds.height / 2,
          };
          const w = clientToWorld(e.clientX, e.clientY);
          const startAngle = (Math.atan2(w.y - center.y, w.x - center.x) * 180) / Math.PI;
          const origRotations: Record<string, number> = {};
          selectedObjects.forEach((o) => {
            origRotations[o.id] = o.rotation || 0;
          });
          onStartDrag({
            kind: 'rotate',
            center,
            startAngle,
            origRotations,
            rotatingBox: { ...selectionBounds },
          });
        }}
      />
      {/* 8 Resize Handles */}
      {[
        { id: 'nw', x: selectionBounds.x, y: selectionBounds.y, cursor: 'nwse-resize' },
        { id: 'n', x: selectionBounds.x + selectionBounds.width / 2, y: selectionBounds.y, cursor: 'ns-resize' },
        { id: 'ne', x: selectionBounds.x + selectionBounds.width, y: selectionBounds.y, cursor: 'nesw-resize' },
        { id: 'e', x: selectionBounds.x + selectionBounds.width, y: selectionBounds.y + selectionBounds.height / 2, cursor: 'ew-resize' },
        { id: 'se', x: selectionBounds.x + selectionBounds.width, y: selectionBounds.y + selectionBounds.height, cursor: 'nwse-resize' },
        { id: 's', x: selectionBounds.x + selectionBounds.width / 2, y: selectionBounds.y + selectionBounds.height, cursor: 'ns-resize' },
        { id: 'sw', x: selectionBounds.x, y: selectionBounds.y + selectionBounds.height, cursor: 'nesw-resize' },
        { id: 'w', x: selectionBounds.x, y: selectionBounds.y + selectionBounds.height / 2, cursor: 'ew-resize' },
      ].map((h) => {
        const sz = (isTouchLayout ? 14 : 8) / zoom;
        return (
          <rect
            key={h.id}
            x={h.x - sz / 2}
            y={h.y - sz / 2}
            width={sz}
            height={sz}
            rx={1.5 / zoom}
            fill="#FFFFFF"
            stroke="#0284C7"
            strokeWidth={1.5 / zoom}
            style={{ cursor: h.cursor }}
            onPointerDown={(e) => {
              if (e.pointerType === 'mouse' && e.button !== 0) return;
              e.stopPropagation();
              const w = clientToWorld(e.clientX, e.clientY);
              const origObjects: Record<string, VectorObject> = {};
              const captureRecursive = (item: VectorObject) => {
                origObjects[item.id] = structuredClone(item);
                if (item.type === 'group' && item.childrenIds) {
                  for (const cid of item.childrenIds) {
                    const child = doc.objects[cid];
                    if (child) captureRecursive(child);
                  }
                }
              };
              selectedObjects.forEach((o) => captureRecursive(o));
              onStartDrag({
                kind: 'resize',
                handle: h.id,
                startWorld: w,
                origBox: { ...selectionBounds },
                rootIds: selectedObjects.map((o) => o.id),
                origObjects,
              });
            }}
          />
        );
      })}
      {/* Point / Area Type Lollipop Handle & Red Overset [+] Indicator */}
      {selectedObjects.length === 1 &&
        selectedObjects[0].type === 'text' &&
        !selectedObjects[0].textOnPathData &&
        editingTextId !== selectedObjects[0].id &&
        (() => {
          const txtObj = selectedObjects[0];
          const isArea = txtObj.textBoxMode === 'area';
          const midY = selectionBounds.y + selectionBounds.height / 2;
          const stalkX1 = selectionBounds.x + selectionBounds.width;
          const stalkX2 = stalkX1 + 18 / zoom;
          const knobR = (isTouchLayout ? 7.5 : 5) / zoom;
          const overflow = measureTextFrameOverflow(txtObj);
          return (
            <g>
              <line
                x1={stalkX1}
                y1={midY}
                x2={stalkX2}
                y2={midY}
                stroke="#0284C7"
                strokeWidth={1.3 / zoom}
                pointerEvents="none"
              />
              <circle
                cx={stalkX2}
                cy={midY}
                r={knobR}
                fill={isArea ? '#0284C7' : '#FFFFFF'}
                stroke="#0284C7"
                strokeWidth={1.6 / zoom}
                style={{ cursor: 'pointer' }}
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  const nextMode: 'point' | 'area' = isArea ? 'point' : 'area';
                  const patch = convertTextObjectMode(txtObj, nextMode);
                  onCommitDoc(
                    (draft) => {
                      const t = draft.objects[txtObj.id];
                      if (t) Object.assign(t, patch);
                    },
                    nextMode === 'area' ? 'Convert to Area Type' : 'Convert to Point Type'
                  );
                  onSetStatus(
                    nextMode === 'area'
                      ? 'Converted to Area Type (drag handles to reflow text)'
                      : 'Converted to Point Type (drag handles to scale font)'
                  );
                }}
              >
                <title>
                  {isArea
                    ? 'Area Type (wraps text) — click to convert to Point Type'
                    : 'Point Type (scales font) — click to convert to Area Type'}
                </title>
              </circle>
              {isArea && overflow.isOverset && (
                <g
                  style={{ cursor: 'pointer' }}
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation();
                    const nextH = computeAutoFitTextBoxHeight(txtObj);
                    onCommitDoc((draft) => {
                      const t = draft.objects[txtObj.id];
                      if (t) t.height = nextH;
                    }, 'Auto-Fit Text Frame');
                    onSetStatus('Auto-fitted text frame height to show all text');
                  }}
                >
                  <title>Overset text — click to auto-fit frame height</title>
                  <rect
                    x={selectionBounds.x + selectionBounds.width - 7 / zoom}
                    y={selectionBounds.y + selectionBounds.height - 7 / zoom}
                    width={14 / zoom}
                    height={14 / zoom}
                    rx={2 / zoom}
                    fill="#E11D48"
                    stroke="#FFFFFF"
                    strokeWidth={1.2 / zoom}
                  />
                  <text
                    x={selectionBounds.x + selectionBounds.width}
                    y={selectionBounds.y + selectionBounds.height + 3.5 / zoom}
                    textAnchor="middle"
                    fill="#FFFFFF"
                    fontSize={11 / zoom}
                    fontWeight={700}
                    pointerEvents="none"
                  >
                    +
                  </text>
                </g>
              )}
            </g>
          );
        })()}
      {/* Free-Transform Edge Shear Diamonds (N / E / S / W) */}
      {activeTool === 'free-transform' &&
        (
          [
            {
              edge: 'n' as const,
              x: selectionBounds.x + selectionBounds.width / 2,
              y: selectionBounds.y - 12 / zoom,
              cursor: 'ew-resize',
            },
            {
              edge: 's' as const,
              x: selectionBounds.x + selectionBounds.width / 2,
              y: selectionBounds.y + selectionBounds.height + 12 / zoom,
              cursor: 'ew-resize',
            },
            {
              edge: 'w' as const,
              x: selectionBounds.x - 12 / zoom,
              y: selectionBounds.y + selectionBounds.height / 2,
              cursor: 'ns-resize',
            },
            {
              edge: 'e' as const,
              x: selectionBounds.x + selectionBounds.width + 12 / zoom,
              y: selectionBounds.y + selectionBounds.height / 2,
              cursor: 'ns-resize',
            },
          ]
        ).map((sh) => {
          const ds = (isTouchLayout ? 10 : 6) / zoom;
          return (
            <polygon
              key={`shear_${sh.edge}`}
              points={`${sh.x},${sh.y - ds} ${sh.x + ds},${sh.y} ${sh.x},${sh.y + ds} ${sh.x - ds},${sh.y}`}
              fill="#0EA5E9"
              stroke="#FFFFFF"
              strokeWidth={1.3 / zoom}
              style={{ cursor: sh.cursor }}
              onPointerDown={(e) => {
                if (e.pointerType === 'mouse' && e.button !== 0) return;
                e.stopPropagation();
                const w = clientToWorld(e.clientX, e.clientY);
                const origObjects: Record<string, { skewX: number; skewY: number }> = {};
                selectedObjects.forEach((o) => {
                  origObjects[o.id] = { skewX: o.skewX || 0, skewY: o.skewY || 0 };
                });
                onStartDrag({
                  kind: 'shear',
                  edge: sh.edge,
                  startWorld: w,
                  origBox: { ...selectionBounds },
                  rootIds: selectedObjects.map((o) => o.id),
                  origObjects,
                });
              }}
            >
              <title>Drag to Shear Skew (Hold Shift for 5° snap)</title>
            </polygon>
          );
        })}
    </g>
  );
};
