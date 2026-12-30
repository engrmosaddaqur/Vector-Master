import React from 'react';
import { pxToUnit } from '../engine/documentFactory';
import { shapeToPathData } from '../engine/pathEngine';
import type { RotationSmartSnapResult } from '../engine/smartGuides';
import type { PolarGuideRay, SnapCandidate } from '../engine/snapEngine';
import type { Artboard, Point2D, VectorDocument, VectorObject } from '../engine/types';

export interface LiveTelemetryHudProps {
  doc: VectorDocument;
  activeArtboard: Artboard;
  drag: { kind: string; [key: string]: unknown };
  cursorScreen: Point2D;
  selectionBounds: { width: number; height: number } | null;
  selectedObjects: VectorObject[];
  rotationTelemetry: { snapResult: RotationSmartSnapResult } | null;
  activePolarRay: PolarGuideRay | null;
  activeSnap: SnapCandidate | null;
  objectLocalToWorld: (obj: VectorObject, pt: Point2D) => Point2D;
}

const TELEMETRY_DRAG_KINDS = new Set([
  'resize',
  'shear',
  'rotate',
  'transform-tool',
  'draw-shape',
  'guide-drag',
  'corner-radius',
  'live-rect-corner',
  'text-path-offset',
  'anchor-smooth',
  'anchor-drag',
  'reflect-axis',
  'measure',
  'gradient-draw',
  'artboard-move',
  'artboard-resize',
]);

export const LiveTelemetryHud: React.FC<LiveTelemetryHudProps> = ({
  doc,
  activeArtboard,
  drag,
  cursorScreen,
  selectionBounds,
  selectedObjects,
  rotationTelemetry,
  activePolarRay,
  activeSnap,
  objectLocalToWorld,
}) => {
  if (!TELEMETRY_DRAG_KINDS.has(drag.kind) && !activeSnap && !activePolarRay) {
    return null;
  }

  return (
    <div
      className="absolute z-40 pointer-events-none px-2 py-1 rounded bg-slate-950/90 border border-sky-500/40 text-[11px] font-mono-tabular text-sky-300 shadow-lg whitespace-nowrap flex items-center gap-2"
      style={{
        left: Math.max(28, cursorScreen.x + 16),
        top: Math.max(28, cursorScreen.y + 18),
      }}
    >
      {drag.kind === 'anchor-drag' && (() => {
        const obj = doc.objects[String(drag.objId ?? '')];
        const pointIndex = Number(drag.pointIndex ?? -1);
        const pd = obj ? (obj.pathData ?? shapeToPathData(obj)) : null;
        const pt = pd?.points[pointIndex];
        if (!obj || !pt) return null;
        if (drag.part === 'point') {
          const wPt = objectLocalToWorld(obj, pt);
          return (
            <span className="text-sky-300">
              Vertex #{pointIndex + 1}: {pxToUnit(wPt.x - activeArtboard.x, doc.units)}, {pxToUnit(wPt.y - activeArtboard.y, doc.units)} {doc.units}
            </span>
          );
        }
        const h = drag.part === 'in' ? pt.inHandle : pt.outHandle;
        const hLen = h ? Math.hypot(h.dx, h.dy) : 0;
        const hAng = h ? ((-Math.atan2(h.dy, h.dx) * 180) / Math.PI + 360) % 360 : 0;
        return (
          <span className="text-sky-300">
            {drag.part === 'in' ? 'In' : 'Out'} Handle: {Math.round(hLen)} px · {hAng.toFixed(0)}° · {pt.pointType} (Alt: Break)
          </span>
        );
      })()}
      {drag.kind === 'gradient-draw' && (() => {
        const g = doc.gradients[String(drag.gradientId ?? '')];
        return (
          <span className="text-amber-300">
            {g?.type === 'radial'
              ? `Radial R: ${Math.round((g.r ?? 0.5) * 100)}%`
              : `Gradient Angle: ${g?.angle ?? 0}°`}
          </span>
        );
      })()}
      {(drag.kind === 'artboard-move' || drag.kind === 'artboard-resize') && (() => {
        const ab = doc.artboards.find((a) => a.id === drag.artboardId);
        return ab ? (
          <span className="text-amber-300">
            {ab.name}: {ab.width}×{ab.height} ({ab.x}, {ab.y})
          </span>
        ) : null;
      })()}
      {drag.kind === 'reflect-axis' && (() => {
        const axisStart = drag.axisStart as Point2D;
        const axisEnd = drag.axisEnd as Point2D;
        const ang = ((-Math.atan2(axisEnd.y - axisStart.y, axisEnd.x - axisStart.x) * 180) / Math.PI + 360) % 360;
        return (
          <span className="text-pink-300">
            Axis {ang.toFixed(0)}° · Hold Alt for mirror copy
          </span>
        );
      })()}
      {drag.kind === 'live-rect-corner' && (
        <span className="text-sky-300">
          Corner Radius: {String(drag.radius)} px (max {String(drag.maxRadius)} px)
        </span>
      )}
      {drag.kind === 'text-path-offset' && (
        <span className="text-amber-300">
          Path Start Offset: {String(drag.offsetPct)}%
        </span>
      )}
      {drag.kind === 'corner-radius' && (
        <span className="text-amber-300">
          Corner R: {String(drag.radius)} px (max {Math.round(Number(drag.maxRadius ?? 0))} px)
        </span>
      )}
      {drag.kind === 'anchor-smooth' && (
        <span className="text-emerald-300">
          {drag.hasDragged
            ? `Handle: ${Math.round(Math.hypot(Number(drag.outDx ?? 0), Number(drag.outDy ?? 0)))} px · ${(
                ((-Math.atan2(Number(drag.outDy ?? 0), Number(drag.outDx ?? 0)) * 180) / Math.PI + 360) %
                360
              ).toFixed(0)}°`
            : 'Click to auto-smooth · Drag to sculpt Bezier handle'}
        </span>
      )}
      {drag.kind === 'measure' && (() => {
        const startWorld = drag.startWorld as Point2D;
        const currWorld = drag.currWorld as Point2D;
        const dx = currWorld.x - startWorld.x;
        const dy = currWorld.y - startWorld.y;
        const dist = Math.hypot(dx, dy);
        const ang = ((-Math.atan2(dy, dx) * 180) / Math.PI + 360) % 360;
        return (
          <span className="text-amber-300">
            D: {Math.round(dist)} px · ΔX {Math.round(dx)} · ΔY {Math.round(dy)} · {ang.toFixed(1)}°
          </span>
        );
      })()}
      {drag.kind === 'guide-drag' && (
        <span className={drag.overRuler ? 'text-rose-400' : 'text-cyan-300'}>
          {drag.overRuler
            ? 'Release on ruler to remove guide'
            : `${drag.orientation === 'horizontal' ? 'Guide Y' : 'Guide X'}: ${pxToUnit(
                Number(drag.position ?? 0) - (drag.orientation === 'horizontal' ? activeArtboard.y : activeArtboard.x),
                doc.units
              )} ${doc.units}`}
        </span>
      )}
      {drag.kind === 'resize' &&
        selectionBounds &&
        `W: ${pxToUnit(selectionBounds.width, doc.units)}  H: ${pxToUnit(selectionBounds.height, doc.units)} ${doc.units}`}
      {drag.kind === 'shear' && selectedObjects[0] && (
        <span className="text-sky-300">
          Shear X: {selectedObjects[0].skewX || 0}° · Y: {selectedObjects[0].skewY || 0}°
        </span>
      )}
      {drag.kind === 'rotate' && selectedObjects[0] && (
        <span className="flex items-center gap-2">
          <span>
            Angle: {selectedObjects[0].rotation || 0}°
            {rotationTelemetry ? ` (Δ ${rotationTelemetry.snapResult.deltaRotation >= 0 ? '+' : ''}${rotationTelemetry.snapResult.deltaRotation}°)` : ''}
          </span>
          {rotationTelemetry?.snapResult.snapped && rotationTelemetry.snapResult.snapLabel && (
            <span className="px-1 py-0.5 rounded bg-pink-500/20 text-pink-300 border border-pink-500/40">
              {rotationTelemetry.snapResult.snapLabel}
            </span>
          )}
          {rotationTelemetry && (
            <span className="text-amber-300">
              R: {pxToUnit(rotationTelemetry.snapResult.radialDistancePx, doc.units)} {doc.units}
            </span>
          )}
        </span>
      )}
      {drag.kind === 'transform-tool' &&
        selectedObjects[0] &&
        (drag.tool === 'rotate'
          ? (
            <span className="flex items-center gap-2">
              <span>
                Angle: {selectedObjects[0].rotation || 0}°
                {rotationTelemetry ? ` (Δ ${rotationTelemetry.snapResult.deltaRotation >= 0 ? '+' : ''}${rotationTelemetry.snapResult.deltaRotation}°)` : ''}
              </span>
              {rotationTelemetry?.snapResult.snapped && rotationTelemetry.snapResult.snapLabel && (
                <span className="px-1 py-0.5 rounded bg-pink-500/20 text-pink-300 border border-pink-500/40">
                  {rotationTelemetry.snapResult.snapLabel}
                </span>
              )}
            </span>
          )
          : drag.tool === 'scale'
            ? `W: ${pxToUnit(selectedObjects[0].width, doc.units)}  H: ${pxToUnit(selectedObjects[0].height, doc.units)} ${doc.units}`
            : `Skew: ${selectedObjects[0].skewX || 0}° / ${selectedObjects[0].skewY || 0}°`)}
      {drag.kind === 'draw-shape' && (() => {
        const startWorld = drag.startWorld as Point2D;
        const currWorld = drag.currWorld as Point2D;
        return drag.tool === 'line' || drag.tool === 'callout'
          ? `L: ${pxToUnit(Math.hypot(currWorld.x - startWorld.x, currWorld.y - startWorld.y), doc.units)} ${doc.units}`
          : `W: ${pxToUnit(Math.abs(currWorld.x - startWorld.x), doc.units)}  H: ${pxToUnit(Math.abs(currWorld.y - startWorld.y), doc.units)} ${doc.units}`;
      })()}
      {activePolarRay && (
        <span className="text-emerald-400">
          ∠ {activePolarRay.angleDeg}° · {pxToUnit(activePolarRay.distance, doc.units)} {doc.units}
        </span>
      )}
      {activeSnap && activeSnap.kind !== 'polar' && (
        <span className="text-amber-300">
          [{activeSnap.label}] {pxToUnit(activeSnap.x - activeArtboard.x, doc.units)}, {pxToUnit(activeSnap.y - activeArtboard.y, doc.units)} {doc.units}
        </span>
      )}
    </div>
  );
};
