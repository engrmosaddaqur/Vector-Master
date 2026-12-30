import React from 'react';
import type { GradientDef, Point2D, VectorDocument, VectorObject } from '../engine/types';

export interface GradientMeshGizmosOverlayProps {
  doc: VectorDocument;
  obj: VectorObject;
  zoom: number;
  isTouchLayout: boolean;
  activeMeshNodeId: string | null;
  objectLocalToWorld: (obj: VectorObject, localPt: Point2D) => Point2D;
  onSelectMeshNode: (nodeId: string) => void;
  onStartMeshNodeDrag: (params: { objId: string; nodeId: string }) => void;
  onStartMeshTangentDrag: (params: { objId: string; nodeId: string; tangent: 'in' | 'out' }) => void;
  onStartFreeformPointDrag: (params: { gradientId: string; pointId: string; objId: string }) => void;
  onStartGradientGizmoDrag: (params: {
    gradientId: string;
    objId: string;
    handle: 'start' | 'end' | 'center' | 'radius';
    origGradient: GradientDef;
  }) => void;
}

export const GradientMeshGizmosOverlay: React.FC<GradientMeshGizmosOverlayProps> = ({
  doc,
  obj,
  zoom,
  isTouchLayout,
  activeMeshNodeId,
  objectLocalToWorld,
  onSelectMeshNode,
  onStartMeshNodeDrag,
  onStartMeshTangentDrag,
  onStartFreeformPointDrag,
  onStartGradientGizmoDrag,
}) => {
  const handleR = (isTouchLayout ? 9 : 6) / zoom;

  if (obj.fill.type === 'mesh' && obj.fill.mesh?.nodes.length) {
    const nodes = obj.fill.mesh.nodes;
    const rows = Math.max(2, obj.fill.mesh.rows || Math.round(Math.sqrt(nodes.length)));
    const cols = Math.max(2, obj.fill.mesh.cols || Math.ceil(nodes.length / rows));
    const pts = nodes.map((n) => {
      const wPt = objectLocalToWorld(obj, { x: n.xRatio * obj.width, y: n.yRatio * obj.height });
      return {
        ...n,
        wx: wPt.x,
        wy: wPt.y,
      };
    });
    const wireSegments: Array<{ x1: number; y1: number; x2: number; y2: number }> = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const idx = r * cols + c;
        const p = pts[idx];
        if (!p) continue;
        if (c + 1 < cols && pts[idx + 1]) {
          wireSegments.push({ x1: p.wx, y1: p.wy, x2: pts[idx + 1].wx, y2: pts[idx + 1].wy });
        }
        if (r + 1 < rows && pts[(r + 1) * cols + c]) {
          const pDown = pts[(r + 1) * cols + c];
          wireSegments.push({ x1: p.wx, y1: p.wy, x2: pDown.wx, y2: pDown.wy });
        }
      }
    }
    return (
      <g data-overlay="mesh-gizmos">
        {wireSegments.map((seg, sIdx) => (
          <line
            key={`mw_${sIdx}`}
            x1={seg.x1}
            y1={seg.y1}
            x2={seg.x2}
            y2={seg.y2}
            stroke="#38BDF8"
            strokeWidth={1.3 / zoom}
            strokeDasharray={`${4 / zoom} ${3 / zoom}`}
            pointerEvents="none"
          />
        ))}
        {pts.map((n) => {
          const isMeshActive = activeMeshNodeId === n.id;
          const tOutPt = isMeshActive
            ? objectLocalToWorld(obj, {
                x: (n.xRatio + (n.txOut ?? 0.14)) * obj.width,
                y: (n.yRatio + (n.tyOut ?? 0)) * obj.height,
              })
            : null;
          const tInPt = isMeshActive
            ? objectLocalToWorld(obj, {
                x: (n.xRatio + (n.txIn ?? -0.14)) * obj.width,
                y: (n.yRatio + (n.tyIn ?? 0)) * obj.height,
              })
            : null;
          return (
            <g key={n.id}>
              {isMeshActive && tOutPt && tInPt && (
                <>
                  <line x1={n.wx} y1={n.wy} x2={tOutPt.x} y2={tOutPt.y} stroke="#38BDF8" strokeWidth={1.2 / zoom} pointerEvents="none" />
                  <line x1={n.wx} y1={n.wy} x2={tInPt.x} y2={tInPt.y} stroke="#38BDF8" strokeWidth={1.2 / zoom} pointerEvents="none" />
                  <circle
                    cx={tOutPt.x}
                    cy={tOutPt.y}
                    r={handleR * 0.7}
                    fill="#38BDF8"
                    stroke="#FFFFFF"
                    strokeWidth={1.4 / zoom}
                    style={{ cursor: 'crosshair' }}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      onStartMeshTangentDrag({ objId: obj.id, nodeId: n.id, tangent: 'out' });
                    }}
                  />
                  <circle
                    cx={tInPt.x}
                    cy={tInPt.y}
                    r={handleR * 0.7}
                    fill="#38BDF8"
                    stroke="#FFFFFF"
                    strokeWidth={1.4 / zoom}
                    style={{ cursor: 'crosshair' }}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      onStartMeshTangentDrag({ objId: obj.id, nodeId: n.id, tangent: 'in' });
                    }}
                  />
                </>
              )}
              {isMeshActive && (
                <circle
                  cx={n.wx}
                  cy={n.wy}
                  r={handleR * 1.65}
                  fill="none"
                  stroke="#38BDF8"
                  strokeWidth={1.8 / zoom}
                  pointerEvents="none"
                />
              )}
              <circle
                cx={n.wx}
                cy={n.wy}
                r={handleR * 1.1}
                fill={n.color}
                fillOpacity={n.opacity ?? 0.9}
                stroke={isMeshActive ? '#38BDF8' : '#FFFFFF'}
                strokeWidth={2 / zoom}
                style={{ cursor: 'move' }}
                onPointerDown={(e) => {
                  if (e.pointerType === 'mouse' && e.button !== 0) return;
                  e.stopPropagation();
                  onSelectMeshNode(n.id);
                  onStartMeshNodeDrag({ objId: obj.id, nodeId: n.id });
                }}
              />
            </g>
          );
        })}
      </g>
    );
  }

  if (obj.fill.type !== 'gradient' || !obj.fill.gradientId || !doc.gradients[obj.fill.gradientId]) {
    return null;
  }
  const grad = doc.gradients[obj.fill.gradientId];

  if (grad.type === 'freeform' && grad.freeformPoints?.length) {
    return (
      <g data-overlay="freeform-gradient-gizmos">
        {grad.freeformPoints.map((fp) => {
          const wPt = objectLocalToWorld(obj, { x: fp.xRatio * obj.width, y: fp.yRatio * obj.height });
          return (
            <g key={`ff_h_${fp.id}`}>
              <circle
                cx={wPt.x}
                cy={wPt.y}
                r={handleR * 1.5}
                fill="none"
                stroke="rgba(255,255,255,0.6)"
                strokeWidth={1.2 / zoom}
                strokeDasharray={`${3 / zoom} ${2 / zoom}`}
                pointerEvents="none"
              />
              <circle
                cx={wPt.x}
                cy={wPt.y}
                r={handleR * 1.05}
                fill={fp.color}
                stroke="#FFFFFF"
                strokeWidth={2 / zoom}
                style={{ cursor: 'move' }}
                onPointerDown={(e) => {
                  if (e.pointerType === 'mouse' && e.button !== 0) return;
                  e.stopPropagation();
                  onStartFreeformPointDrag({ gradientId: grad.id, pointId: fp.id, objId: obj.id });
                }}
              />
            </g>
          );
        })}
      </g>
    );
  }

  if (grad.type === 'radial') {
    const gCenterLocal = { x: (grad.cx ?? 0.5) * obj.width, y: (grad.cy ?? 0.5) * obj.height };
    const gCenterW = objectLocalToWorld(obj, gCenterLocal);
    const radPx = (grad.r ?? 0.65) * Math.max(obj.width, obj.height);
    const radEdgeW = objectLocalToWorld(obj, { x: gCenterLocal.x + radPx, y: gCenterLocal.y });
    const radWorld = Math.hypot(radEdgeW.x - gCenterW.x, radEdgeW.y - gCenterW.y);
    return (
      <g data-overlay="radial-gradient-gizmo">
        <circle
          cx={gCenterW.x}
          cy={gCenterW.y}
          r={radWorld}
          fill="none"
          stroke="#F59E0B"
          strokeWidth={1.2 / zoom}
          strokeDasharray={`${5 / zoom} ${3 / zoom}`}
          pointerEvents="none"
        />
        <line x1={gCenterW.x} y1={gCenterW.y} x2={radEdgeW.x} y2={radEdgeW.y} stroke="#F59E0B" strokeWidth={1.5 / zoom} pointerEvents="none" />
        <circle
          cx={gCenterW.x}
          cy={gCenterW.y}
          r={handleR}
          fill="#FFFFFF"
          stroke="#F59E0B"
          strokeWidth={2 / zoom}
          style={{ cursor: 'move' }}
          onPointerDown={(e) => {
            if (e.pointerType === 'mouse' && e.button !== 0) return;
            e.stopPropagation();
            onStartGradientGizmoDrag({
              gradientId: grad.id,
              objId: obj.id,
              handle: 'center',
              origGradient: structuredClone(grad),
            });
          }}
        />
        <circle
          cx={radEdgeW.x}
          cy={radEdgeW.y}
          r={handleR}
          fill="#F59E0B"
          stroke="#FFFFFF"
          strokeWidth={2 / zoom}
          style={{ cursor: 'ew-resize' }}
          onPointerDown={(e) => {
            if (e.pointerType === 'mouse' && e.button !== 0) return;
            e.stopPropagation();
            onStartGradientGizmoDrag({
              gradientId: grad.id,
              objId: obj.id,
              handle: 'radius',
              origGradient: structuredClone(grad),
            });
          }}
        />
      </g>
    );
  }

  const rad = ((grad.angle ?? 0) * Math.PI) / 180;
  const centerW = objectLocalToWorld(obj, { x: obj.width / 2, y: obj.height / 2 });
  const halfSpan = Math.max(obj.width * Math.abs(obj.scaleX || 1), obj.height * Math.abs(obj.scaleY || 1)) * 0.45;
  const x1 = centerW.x - Math.cos(rad) * halfSpan;
  const y1 = centerW.y - Math.sin(rad) * halfSpan;
  const x2 = centerW.x + Math.cos(rad) * halfSpan;
  const y2 = centerW.y + Math.sin(rad) * halfSpan;
  return (
    <g data-overlay="linear-gradient-gizmo">
      <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="#F59E0B" strokeWidth={2 / zoom} pointerEvents="none" />
      {grad.stops.map((s) => (
        <circle
          key={s.id}
          cx={x1 + (x2 - x1) * s.offset}
          cy={y1 + (y2 - y1) * s.offset}
          r={handleR * 0.65}
          fill={s.color}
          stroke="#FFFFFF"
          strokeWidth={1.3 / zoom}
          pointerEvents="none"
        />
      ))}
      <circle
        cx={x1}
        cy={y1}
        r={handleR}
        fill="#FFFFFF"
        stroke="#F59E0B"
        strokeWidth={2 / zoom}
        style={{ cursor: 'grab' }}
        onPointerDown={(e) => {
          if (e.pointerType === 'mouse' && e.button !== 0) return;
          e.stopPropagation();
          onStartGradientGizmoDrag({
            gradientId: grad.id,
            objId: obj.id,
            handle: 'start',
            origGradient: structuredClone(grad),
          });
        }}
      />
      <circle
        cx={x2}
        cy={y2}
        r={handleR}
        fill="#F59E0B"
        stroke="#FFFFFF"
        strokeWidth={2 / zoom}
        style={{ cursor: 'grab' }}
        onPointerDown={(e) => {
          if (e.pointerType === 'mouse' && e.button !== 0) return;
          e.stopPropagation();
          onStartGradientGizmoDrag({
            gradientId: grad.id,
            objId: obj.id,
            handle: 'end',
            origGradient: structuredClone(grad),
          });
        }}
      />
    </g>
  );
};
