import React, { useMemo } from 'react';
import { pxToUnit, unitToPx } from '../engine/documentFactory';
import { Artboard, GuideLine, Point2D, UnitType } from '../engine/types';

interface RulersOverlayProps {
  containerWidth: number;
  containerHeight: number;
  activeArtboard: Artboard;
  units: UnitType;
  zoom: number;
  panX: number;
  panY: number;
  cursorWorld: Point2D;
  guides: GuideLine[];
  onStartRulerGuideDrag: (orientation: 'horizontal' | 'vertical', clientX: number, clientY: number) => void;
  onCycleUnits: () => void;
}

const NICE_STEPS = [0.25, 0.5, 1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2500, 5000];

function chooseStepInUnits(units: UnitType, zoom: number): { stepUnit: number; stepPx: number } {
  for (const s of NICE_STEPS) {
    // Convert 1 step in `units` to exact world px
    const px =
      units === 'px'
        ? s
        : units === 'pt'
          ? s / 0.75
          : units === 'in'
            ? s * 96
            : (s / 25.4) * 96;
    const screenSpan = px * zoom;
    if (screenSpan >= 56) {
      return { stepUnit: s, stepPx: px };
    }
  }
  const fallback = 5000;
  return { stepUnit: fallback, stepPx: unitToPx(fallback, units) };
}

export const RulersOverlay: React.FC<RulersOverlayProps> = ({
  containerWidth,
  containerHeight,
  activeArtboard,
  units,
  zoom,
  panX,
  panY,
  cursorWorld,
  guides,
  onStartRulerGuideDrag,
  onCycleUnits,
}) => {
  const rulerW = Math.max(100, containerWidth - 24);
  const rulerH = Math.max(100, containerHeight - 24);
  const centerX = rulerW / 2;
  const centerY = rulerH / 2;

  const { stepUnit, stepPx } = useMemo(() => chooseStepInUnits(units, zoom), [units, zoom]);

  const worldToRulerX = (wx: number) =>
    centerX + panX + (wx - activeArtboard.x - activeArtboard.width / 2) * zoom;
  const worldToRulerY = (wy: number) =>
    centerY + panY + (wy - activeArtboard.y - activeArtboard.height / 2) * zoom;

  const minRelX = (0 - centerX - panX) / zoom + activeArtboard.width / 2;
  const maxRelX = (rulerW - centerX - panX) / zoom + activeArtboard.width / 2;
  const minRelY = (0 - centerY - panY) / zoom + activeArtboard.height / 2;
  const maxRelY = (rulerH - centerY - panY) / zoom + activeArtboard.height / 2;

  const startKx = Math.floor(minRelX / stepPx) - 1;
  const endKx = Math.ceil(maxRelX / stepPx) + 1;
  const hTicks: Array<{ pos: number; label: string; isMajor: boolean }> = [];
  for (let k = startKx; k <= endKx; k++) {
    const relPx = k * stepPx;
    const sx = worldToRulerX(activeArtboard.x + relPx);
    const unitVal = Math.round(k * stepUnit * 100) / 100;
    hTicks.push({ pos: sx, label: String(unitVal), isMajor: true });
    for (let sub = 1; sub < 5; sub++) {
      const subSx = worldToRulerX(activeArtboard.x + relPx + (stepPx * sub) / 5);
      hTicks.push({ pos: subSx, label: '', isMajor: false });
    }
  }

  const startKy = Math.floor(minRelY / stepPx) - 1;
  const endKy = Math.ceil(maxRelY / stepPx) + 1;
  const vTicks: Array<{ pos: number; label: string; isMajor: boolean }> = [];
  for (let k = startKy; k <= endKy; k++) {
    const relPx = k * stepPx;
    const sy = worldToRulerY(activeArtboard.y + relPx);
    const unitVal = Math.round(k * stepUnit * 100) / 100;
    vTicks.push({ pos: sy, label: String(unitVal), isMajor: true });
    for (let sub = 1; sub < 5; sub++) {
      const subSy = worldToRulerY(activeArtboard.y + relPx + (stepPx * sub) / 5);
      vTicks.push({ pos: subSy, label: '', isMajor: false });
    }
  }

  const cursorRulerX = worldToRulerX(cursorWorld.x);
  const cursorRulerY = worldToRulerY(cursorWorld.y);

  return (
    <>
      {/* Top Horizontal Calibrated Ruler — Drag down to pull a Horizontal Guide */}
      <div
        className="absolute top-0 left-6 right-0 h-6 bg-[var(--vm-bg-panel)] border-b border-[var(--vm-border)] z-20 overflow-hidden cursor-ns-resize select-none"
        title={`Top Ruler (${units}) — Drag downward onto canvas to create a Horizontal Guide`}
        onPointerDown={(e) => {
          e.stopPropagation();
          onStartRulerGuideDrag('horizontal', e.clientX, e.clientY);
        }}
      >
        <svg width={rulerW} height={24} className="block">
          {hTicks.map((t, idx) =>
            t.pos >= -20 && t.pos <= rulerW + 20 ? (
              <g key={idx}>
                <line
                  x1={t.pos}
                  y1={t.isMajor ? 6 : 16}
                  x2={t.pos}
                  y2={24}
                  stroke="var(--vm-border)"
                  strokeWidth={1}
                />
                {t.isMajor && (
                  <text
                    x={t.pos + 3}
                    y={11}
                    fill="var(--vm-text-muted)"
                    fontSize={9}
                    fontFamily="ui-monospace, monospace"
                  >
                    {t.label}
                  </text>
                )}
              </g>
            ) : null
          )}

          {/* Vertical Guide Markers on Top Ruler */}
          {guides
            .filter((g) => g.orientation === 'vertical')
            .map((g) => {
              const gx = worldToRulerX(g.position);
              if (gx < -10 || gx > rulerW + 10) return null;
              return (
                <polygon
                  key={g.id}
                  points={`${gx - 4},16 ${gx + 4},16 ${gx},23`}
                  fill="#22D3EE"
                />
              );
            })}

          {/* Live Cursor Tracking Hairline */}
          <line x1={cursorRulerX} y1={0} x2={cursorRulerX} y2={24} stroke="#38BDF8" strokeWidth={1.2} />
        </svg>
      </div>

      {/* Left Vertical Calibrated Ruler — Drag right to pull a Vertical Guide */}
      <div
        className="absolute top-6 left-0 bottom-0 w-6 bg-[var(--vm-bg-panel)] border-r border-[var(--vm-border)] z-20 overflow-hidden cursor-ew-resize select-none"
        title={`Left Ruler (${units}) — Drag rightward onto canvas to create a Vertical Guide`}
        onPointerDown={(e) => {
          e.stopPropagation();
          onStartRulerGuideDrag('vertical', e.clientX, e.clientY);
        }}
      >
        <svg width={24} height={rulerH} className="block">
          {vTicks.map((t, idx) =>
            t.pos >= -20 && t.pos <= rulerH + 20 ? (
              <g key={idx}>
                <line
                  x1={t.isMajor ? 6 : 16}
                  y1={t.pos}
                  x2={24}
                  y2={t.pos}
                  stroke="var(--vm-border)"
                  strokeWidth={1}
                />
                {t.isMajor && (
                  <text
                    x={3}
                    y={t.pos + 9}
                    fill="var(--vm-text-muted)"
                    fontSize={8.5}
                    fontFamily="ui-monospace, monospace"
                    transform={`rotate(-90, 9, ${t.pos + 9})`}
                  >
                    {t.label}
                  </text>
                )}
              </g>
            ) : null
          )}

          {/* Horizontal Guide Markers on Left Ruler */}
          {guides
            .filter((g) => g.orientation === 'horizontal')
            .map((g) => {
              const gy = worldToRulerY(g.position);
              if (gy < -10 || gy > rulerH + 10) return null;
              return (
                <polygon
                  key={g.id}
                  points={`16,${gy - 4} 16,${gy + 4} 23,${gy}`}
                  fill="#22D3EE"
                />
              );
            })}

          {/* Live Cursor Tracking Hairline */}
          <line x1={0} y1={cursorRulerY} x2={24} y2={cursorRulerY} stroke="#38BDF8" strokeWidth={1.2} />
        </svg>
      </div>

      {/* Top-Left Origin & Unit Corner Button */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onCycleUnits();
        }}
        title={`Active Units: ${units} (Click to switch px / pt / mm / in) · Cursor: ${pxToUnit(cursorWorld.x - activeArtboard.x, units)}, ${pxToUnit(cursorWorld.y - activeArtboard.y, units)}`}
        className="absolute top-0 left-0 w-6 h-6 bg-[var(--vm-bg-elevated)] hover:bg-sky-500/25 border-r border-b border-[var(--vm-border)] z-20 flex items-center justify-center text-[9px] font-mono-tabular text-[var(--vm-text-primary)] font-semibold uppercase cursor-pointer"
      >
        {units}
      </button>
    </>
  );
};
