import React, { useEffect, useMemo, useState } from 'react';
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
  lockGuides?: boolean;
  onStartRulerGuideDrag: (orientation: 'horizontal' | 'vertical', clientX: number, clientY: number) => void;
  onStartMoveExistingGuide?: (guide: GuideLine) => void;
  onDoubleClickRulerCreateGuide?: (orientation: 'horizontal' | 'vertical', clientX: number, clientY: number) => void;
  onEditGuide?: (guide: GuideLine, clientX: number, clientY: number) => void;
  onCycleUnits: () => void;
  onSelectUnits: (unit: UnitType) => void;
  onToggleLockGuides?: () => void;
  onClearAllGuides?: () => void;
}

const PX_STEPS = [10, 20, 25, 50, 100, 200, 250, 500, 1000, 2500, 5000];
const PT_STEPS = [6, 12, 18, 24, 36, 48, 72, 144, 288, 720, 1440, 2880];
const MM_STEPS = [1, 2, 5, 10, 20, 25, 50, 100, 250, 500, 1000];
const IN_STEPS = [0.125, 0.25, 0.5, 1, 2, 5, 10, 25, 50, 100];

function chooseStepInUnits(
  units: UnitType,
  zoom: number
): { stepUnit: number; stepPx: number; subCount: number } {
  const steps =
    units === 'in'
      ? IN_STEPS
      : units === 'mm'
        ? MM_STEPS
        : units === 'pt'
          ? PT_STEPS
          : PX_STEPS;
  for (const s of steps) {
    const px =
      units === 'px'
        ? s
        : units === 'pt'
          ? s / 0.75
          : units === 'in'
            ? s * 96
            : (s / 25.4) * 96;
    const screenSpan = px * zoom;
    if (screenSpan >= 52) {
      let subCount = 5;
      if (units === 'in') {
        subCount = screenSpan >= 96 ? 8 : 4;
      } else if (units === 'pt') {
        subCount = s % 12 === 0 ? 6 : 4;
      } else if (units === 'mm') {
        subCount = screenSpan >= 80 && s >= 10 ? 10 : s === 2 ? 2 : 5;
      } else {
        subCount = screenSpan >= 90 ? 10 : 5;
      }
      return { stepUnit: s, stepPx: px, subCount };
    }
  }
  const fallback = 5000;
  return { stepUnit: fallback, stepPx: unitToPx(fallback, units), subCount: 5 };
}

function formatRulerTickLabel(val: number, units: UnitType): string {
  const rounded = Math.round(val * 1000) / 1000;
  if (Math.abs(rounded) < 1e-6) return '0';
  if (units === 'in') {
    return Number.isInteger(rounded) ? String(rounded) : String(Number(rounded.toFixed(3)));
  }
  return Number.isInteger(rounded) ? String(rounded) : String(Number(rounded.toFixed(2)));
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
  lockGuides = false,
  onStartRulerGuideDrag,
  onStartMoveExistingGuide,
  onDoubleClickRulerCreateGuide,
  onEditGuide,
  onCycleUnits,
  onSelectUnits,
  onToggleLockGuides,
  onClearAllGuides,
}) => {
  const [menu, setMenu] = useState<{
    x: number;
    y: number;
    orientation: 'horizontal' | 'vertical';
    clientX: number;
    clientY: number;
  } | null>(null);

  useEffect(() => {
    if (!menu) return;
    const close = () => setMenu(null);
    window.addEventListener('pointerdown', close);
    return () => window.removeEventListener('pointerdown', close);
  }, [menu]);

  const rulerW = Math.max(100, containerWidth - 24);
  const rulerH = Math.max(100, containerHeight - 24);
  const centerX = rulerW / 2;
  const centerY = rulerH / 2;

  const { stepUnit, stepPx, subCount } = useMemo(() => chooseStepInUnits(units, zoom), [units, zoom]);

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
  const hTicks: Array<{ pos: number; label: string; kind: 'major' | 'mid' | 'minor' }> = [];
  for (let k = startKx; k <= endKx; k++) {
    const relPx = k * stepPx;
    const sx = worldToRulerX(activeArtboard.x + relPx);
    const unitVal = k * stepUnit;
    hTicks.push({ pos: sx, label: formatRulerTickLabel(unitVal, units), kind: 'major' });
    for (let sub = 1; sub < subCount; sub++) {
      const subSx = worldToRulerX(activeArtboard.x + relPx + (stepPx * sub) / subCount);
      const isHalf = subCount % 2 === 0 && sub === subCount / 2;
      hTicks.push({ pos: subSx, label: '', kind: isHalf ? 'mid' : 'minor' });
    }
  }

  const startKy = Math.floor(minRelY / stepPx) - 1;
  const endKy = Math.ceil(maxRelY / stepPx) + 1;
  const vTicks: Array<{ pos: number; label: string; kind: 'major' | 'mid' | 'minor' }> = [];
  for (let k = startKy; k <= endKy; k++) {
    const relPx = k * stepPx;
    const sy = worldToRulerY(activeArtboard.y + relPx);
    const unitVal = k * stepUnit;
    vTicks.push({ pos: sy, label: formatRulerTickLabel(unitVal, units), kind: 'major' });
    for (let sub = 1; sub < subCount; sub++) {
      const subSy = worldToRulerY(activeArtboard.y + relPx + (stepPx * sub) / subCount);
      const isHalf = subCount % 2 === 0 && sub === subCount / 2;
      vTicks.push({ pos: subSy, label: '', kind: isHalf ? 'mid' : 'minor' });
    }
  }

  const cursorRulerX = worldToRulerX(cursorWorld.x);
  const cursorRulerY = worldToRulerY(cursorWorld.y);

  const unitLabel = units === 'mm' ? 'mm' : units === 'in' ? 'in' : units === 'pt' ? 'pt' : 'px';

  return (
    <>
      {/* Top Horizontal Calibrated Ruler — Drag down or double-click to create a Horizontal Guide */}
      <div
        className="absolute top-0 left-6 right-0 h-6 bg-[var(--vm-bg-panel)] border-b border-[var(--vm-border)] z-20 overflow-hidden cursor-ns-resize select-none"
        title={`Top Ruler (${unitLabel}) — Drag down onto canvas or double-click to add a Horizontal Guide · Right-click for units`}
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          e.stopPropagation();
          onStartRulerGuideDrag('horizontal', e.clientX, e.clientY);
        }}
        onDoubleClick={(e) => {
          e.stopPropagation();
          onDoubleClickRulerCreateGuide?.('horizontal', e.clientX, e.clientY);
        }}
        onContextMenu={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setMenu({
            x: Math.min(containerWidth - 180, Math.max(8, e.clientX - 20)),
            y: 26,
            orientation: 'vertical',
            clientX: e.clientX,
            clientY: e.clientY,
          });
        }}
      >
        <svg width={rulerW} height={24} className="block">
          {hTicks.map((t, idx) =>
            t.pos >= -20 && t.pos <= rulerW + 20 ? (
              <g key={idx}>
                <line
                  x1={t.pos}
                  y1={t.kind === 'major' ? 4 : t.kind === 'mid' ? 12 : 17}
                  x2={t.pos}
                  y2={24}
                  stroke="var(--vm-border)"
                  strokeWidth={t.kind === 'major' ? 1.15 : 1}
                />
                {t.kind === 'major' && (
                  <text
                    x={t.pos + 3}
                    y={10.5}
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

          {/* Vertical Guide Markers on Top Ruler (draggable + double-click to edit) */}
          {guides
            .filter((g) => g.orientation === 'vertical')
            .map((g) => {
              const gx = worldToRulerX(g.position);
              if (gx < -10 || gx > rulerW + 10) return null;
              return (
                <g
                  key={g.id}
                  style={{ cursor: lockGuides ? 'default' : 'ew-resize' }}
                  onPointerDown={(e) => {
                    if (lockGuides || e.button !== 0) return;
                    e.stopPropagation();
                    onStartMoveExistingGuide?.(g);
                  }}
                  onDoubleClick={(e) => {
                    e.stopPropagation();
                    onEditGuide?.(g, e.clientX, e.clientY);
                  }}
                >
                  <rect x={gx - 6} y={0} width={12} height={24} fill="transparent" />
                  <polygon points={`${gx - 4.5},15 ${gx + 4.5},15 ${gx},23.5`} fill="#22D3EE" />
                </g>
              );
            })}

          {/* Live Cursor Tracking Hairline */}
          <line x1={cursorRulerX} y1={0} x2={cursorRulerX} y2={24} stroke="#38BDF8" strokeWidth={1.3} />
        </svg>
      </div>

      {/* Left Vertical Calibrated Ruler — Drag right or double-click to create a Vertical Guide */}
      <div
        className="absolute top-6 left-0 bottom-0 w-6 bg-[var(--vm-bg-panel)] border-r border-[var(--vm-border)] z-20 overflow-hidden cursor-ew-resize select-none"
        title={`Left Ruler (${unitLabel}) — Drag right onto canvas or double-click to add a Vertical Guide · Right-click for units`}
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          e.stopPropagation();
          onStartRulerGuideDrag('vertical', e.clientX, e.clientY);
        }}
        onDoubleClick={(e) => {
          e.stopPropagation();
          onDoubleClickRulerCreateGuide?.('vertical', e.clientX, e.clientY);
        }}
        onContextMenu={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setMenu({
            x: 26,
            y: Math.min(containerHeight - 200, Math.max(26, e.clientY - 40)),
            orientation: 'horizontal',
            clientX: e.clientX,
            clientY: e.clientY,
          });
        }}
      >
        <svg width={24} height={rulerH} className="block">
          {vTicks.map((t, idx) =>
            t.pos >= -20 && t.pos <= rulerH + 20 ? (
              <g key={idx}>
                <line
                  x1={t.kind === 'major' ? 4 : t.kind === 'mid' ? 12 : 17}
                  y1={t.pos}
                  x2={24}
                  y2={t.pos}
                  stroke="var(--vm-border)"
                  strokeWidth={t.kind === 'major' ? 1.15 : 1}
                />
                {t.kind === 'major' && (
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
                <g
                  key={g.id}
                  style={{ cursor: lockGuides ? 'default' : 'ns-resize' }}
                  onPointerDown={(e) => {
                    if (lockGuides || e.button !== 0) return;
                    e.stopPropagation();
                    onStartMoveExistingGuide?.(g);
                  }}
                  onDoubleClick={(e) => {
                    e.stopPropagation();
                    onEditGuide?.(g, e.clientX, e.clientY);
                  }}
                >
                  <rect x={0} y={gy - 6} width={24} height={12} fill="transparent" />
                  <polygon points={`15,${gy - 4.5} 15,${gy + 4.5} 23.5,${gy}`} fill="#22D3EE" />
                </g>
              );
            })}

          {/* Live Cursor Tracking Hairline */}
          <line x1={0} y1={cursorRulerY} x2={24} y2={cursorRulerY} stroke="#38BDF8" strokeWidth={1.3} />
        </svg>
      </div>

      {/* Top-Left Origin & Unit Switcher Corner Button (px / mm / in) */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onCycleUnits();
        }}
        onContextMenu={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setMenu({
            x: 4,
            y: 26,
            orientation: 'vertical',
            clientX: e.clientX,
            clientY: e.clientY,
          });
        }}
        title={`Active Ruler Units: ${unitLabel} (Click to switch px / pt / mm / in) · Cursor: ${pxToUnit(
          cursorWorld.x - activeArtboard.x,
          units
        )}, ${pxToUnit(cursorWorld.y - activeArtboard.y, units)} ${unitLabel}`}
        className="absolute top-0 left-0 w-6 h-6 bg-[var(--vm-bg-elevated)] hover:bg-sky-500/25 border-r border-b border-[var(--vm-border)] z-20 flex items-center justify-center text-[9px] font-mono-tabular text-[var(--vm-text-primary)] font-semibold uppercase cursor-pointer"
      >
        {unitLabel}
      </button>

      {/* Ruler Right-Click Unit & Guide Context Menu */}
      {menu && (
        <div
          className="fixed z-50 min-w-[180px] rounded-md bg-[var(--vm-bg-panel)] border border-[var(--vm-border)] shadow-xl py-1 text-xs text-[var(--vm-text-primary)]"
          style={{ left: menu.x, top: menu.y }}
          onPointerDown={(e) => e.stopPropagation()}
        >
          <div className="px-2.5 py-1 text-[10px] uppercase tracking-wider text-[var(--vm-text-muted)] font-semibold">
            Ruler Units
          </div>
          {(
            [
              { id: 'px', label: 'Pixels (px)' },
              { id: 'pt', label: 'Points (pt)' },
              { id: 'mm', label: 'Millimeters (mm)' },
              { id: 'in', label: 'Inches (in)' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onSelectUnits(item.id);
                setMenu(null);
              }}
              className={`w-full text-left px-3 py-1.5 flex items-center justify-between hover:bg-sky-500/20 ${
                units === item.id ? 'text-sky-300 font-semibold' : ''
              }`}
            >
              <span>{item.label}</span>
              {units === item.id && <span>✓</span>}
            </button>
          ))}
          <div className="my-1 border-t border-[var(--vm-border)]" />
          <button
            type="button"
            onClick={() => {
              onDoubleClickRulerCreateGuide?.(menu.orientation, menu.clientX, menu.clientY);
              setMenu(null);
            }}
            className="w-full text-left px-3 py-1.5 hover:bg-[var(--vm-bg-elevated)]"
          >
            Add {menu.orientation === 'vertical' ? 'Vertical' : 'Horizontal'} Guide Here
          </button>
          {onToggleLockGuides && (
            <button
              type="button"
              onClick={() => {
                onToggleLockGuides();
                setMenu(null);
              }}
              className="w-full text-left px-3 py-1.5 hover:bg-[var(--vm-bg-elevated)] flex items-center justify-between"
            >
              <span>Lock Guides</span>
              {lockGuides && <span className="text-sky-300">✓</span>}
            </button>
          )}
          {onClearAllGuides && guides.length > 0 && (
            <button
              type="button"
              onClick={() => {
                onClearAllGuides();
                setMenu(null);
              }}
              className="w-full text-left px-3 py-1.5 text-rose-400 hover:bg-rose-500/15"
            >
              Clear All Guides ({guides.length})
            </button>
          )}
        </div>
      )}
    </>
  );
};
