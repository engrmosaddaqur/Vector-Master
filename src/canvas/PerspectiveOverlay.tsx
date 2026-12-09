import React from 'react';
import {
  DEFAULT_PERSPECTIVE_SETTINGS,
  PERSPECTIVE_PRESETS,
  PerspectiveGridGeometry,
} from '../engine/perspectiveEngine';
import { Artboard, PerspectiveMode, PerspectivePlane, PerspectiveSettings } from '../engine/types';

export type PerspectiveHandleTarget = 'horizon' | 'vp1' | 'vpLeft' | 'vpRight' | 'vpVertical';

interface PerspectiveOverlayProps {
  artboard: Artboard;
  settings: PerspectiveSettings;
  geometry: PerspectiveGridGeometry;
  zoom: number;
  isGridToolActive: boolean;
  onStartDragHandle: (target: PerspectiveHandleTarget, e: React.PointerEvent) => void;
}

const PLANE_COLORS: Record<Exclude<PerspectivePlane, 'free'>, string> = {
  left: '#38BDF8',
  right: '#FB923C',
  horizontal: '#34D399',
};

export const PerspectiveOverlay: React.FC<PerspectiveOverlayProps> = ({
  artboard,
  settings,
  geometry,
  zoom,
  isGridToolActive,
  onStartDragHandle,
}) => {
  if (settings.mode === 'off') return null;

  const sw = 1 / zoom;
  const handleR = (isGridToolActive ? 7 : 5) / zoom;
  const hitR = 12 / zoom;

  const vpHandles: Array<{
    target: PerspectiveHandleTarget;
    pt: { x: number; y: number };
    label: string;
    color: string;
  }> = [];

  if (settings.mode === '1-point') {
    vpHandles.push({ target: 'vp1', pt: geometry.vp1, label: 'VP1', color: '#A855F7' });
  } else {
    vpHandles.push(
      { target: 'vpLeft', pt: geometry.vpLeft, label: 'VPL', color: PLANE_COLORS.left },
      { target: 'vpRight', pt: geometry.vpRight, label: 'VPR', color: PLANE_COLORS.right }
    );
    if (settings.mode === '3-point') {
      vpHandles.push({ target: 'vpVertical', pt: geometry.vpVertical, label: 'VP3', color: '#34D399' });
    }
  }

  return (
    <g>
      {/* Perspective Plane Grid Lines */}
      <g pointerEvents="none">
        {geometry.lines.map((ln, idx) => {
          const isActivePlane = settings.activePlane === ln.plane;
          const color = PLANE_COLORS[ln.plane];
          const opacity = settings.activePlane === 'free' ? 0.35 : isActivePlane ? 0.65 : 0.18;
          return (
            <line
              key={`persp_ln_${idx}`}
              x1={ln.x1}
              y1={ln.y1}
              x2={ln.x2}
              y2={ln.y2}
              stroke={color}
              strokeWidth={(isActivePlane ? 1.15 : 0.8) * sw}
              strokeOpacity={opacity}
            />
          );
        })}

        {/* Active Plane Highlighted Grid Dots when snapping */}
        {settings.snapToPlane &&
          settings.activePlane !== 'free' &&
          isGridToolActive &&
          geometry.activePlaneIntersections.slice(0, 120).map((pt, idx) => (
            <circle
              key={`pi_${idx}`}
              cx={pt.x}
              cy={pt.y}
              r={1.7 * sw}
              fill={PLANE_COLORS[settings.activePlane as Exclude<PerspectivePlane, 'free'>]}
              fillOpacity={0.55}
            />
          ))}
      </g>

      {/* Horizon Line */}
      <line
        x1={geometry.bounds.minX - 180}
        y1={geometry.horizonY}
        x2={geometry.bounds.maxX + 180}
        y2={geometry.horizonY}
        stroke="#C084FC"
        strokeWidth={1.35 * sw}
        strokeDasharray={`${8 * sw} ${4 * sw}`}
        strokeOpacity={0.85}
        pointerEvents="none"
      />
      {/* Horizon Drag Strip */}
      <line
        x1={artboard.x}
        y1={geometry.horizonY}
        x2={artboard.x + artboard.width}
        y2={geometry.horizonY}
        stroke="transparent"
        strokeWidth={10 * sw}
        style={{ cursor: 'ns-resize' }}
        onPointerDown={(e) => {
          e.stopPropagation();
          onStartDragHandle('horizon', e);
        }}
      />

      {/* Horizon Elevation Grip at Artboard Left Edge */}
      <g
        style={{ cursor: 'ns-resize' }}
        onPointerDown={(e) => {
          e.stopPropagation();
          onStartDragHandle('horizon', e);
        }}
      >
        <rect
          x={artboard.x - 16 * sw}
          y={geometry.horizonY - 5 * sw}
          width={10 * sw}
          height={10 * sw}
          rx={2 * sw}
          fill="#C084FC"
          stroke="#0F172A"
          strokeWidth={1.2 * sw}
        />
        <text
          x={artboard.x - 20 * sw}
          y={geometry.horizonY + 3.5 * sw}
          textAnchor="end"
          fill="#D8B4FE"
          fontSize={10 * sw}
          fontFamily="JetBrains Mono, monospace"
          pointerEvents="none"
        >
          HORIZON
        </text>
      </g>

      {/* Vanishing Point Handles */}
      {vpHandles.map((vp) => (
        <g
          key={vp.target}
          style={{ cursor: 'move' }}
          onPointerDown={(e) => {
            e.stopPropagation();
            onStartDragHandle(vp.target, e);
          }}
        >
          <circle cx={vp.pt.x} cy={vp.pt.y} r={hitR} fill="transparent" />
          <circle
            cx={vp.pt.x}
            cy={vp.pt.y}
            r={handleR}
            fill="#0F172A"
            stroke={vp.color}
            strokeWidth={2 * sw}
          />
          <circle cx={vp.pt.x} cy={vp.pt.y} r={2.2 * sw} fill={vp.color} pointerEvents="none" />
          <text
            x={vp.pt.x}
            y={vp.pt.y - 11 * sw}
            textAnchor="middle"
            fill={vp.color}
            fontSize={10 * sw}
            fontWeight={700}
            fontFamily="JetBrains Mono, monospace"
            pointerEvents="none"
          >
            {vp.label}
          </text>
        </g>
      ))}
    </g>
  );
};

interface PerspectivePlaneHudProps {
  settings: PerspectiveSettings;
  rulerOffset: number;
  onChange: (next: PerspectiveSettings) => void;
}

export const PerspectivePlaneHud: React.FC<PerspectivePlaneHudProps> = ({
  settings,
  rulerOffset,
  onChange,
}) => {
  if (settings.mode === 'off') return null;

  const setPlane = (plane: PerspectivePlane) => {
    onChange({ ...settings, activePlane: plane });
  };

  const setMode = (mode: PerspectiveMode) => {
    onChange({ ...settings, mode });
  };

  return (
    <div
      className="absolute z-30 bg-slate-950/92 border border-slate-700/80 rounded-md shadow-xl p-2 flex items-center gap-2.5 text-[11px] text-slate-200 backdrop-blur-sm select-none"
      style={{ left: rulerOffset + 10, top: rulerOffset + 10 }}
      onPointerDown={(e) => e.stopPropagation()}
    >
      {/* Interactive 3-Plane Isometric Cube Selector */}
      <div className="flex flex-col items-center gap-0.5">
        <svg width="44" height="44" viewBox="0 0 44 44" className="overflow-visible">
          {/* Top / Horizontal Plane Face */}
          <polygon
            points="22,4 38,13 22,22 6,13"
            fill={settings.activePlane === 'horizontal' ? '#34D399' : '#1E293B'}
            fillOpacity={settings.activePlane === 'horizontal' ? 0.85 : 0.7}
            stroke="#64748B"
            strokeWidth="1.2"
            className="cursor-pointer transition-opacity hover:opacity-100"
            onClick={() => setPlane('horizontal')}
          >
            <title>Lock to Horizontal / Floor Plane</title>
          </polygon>
          {/* Left Plane Face */}
          <polygon
            points="6,13 22,22 22,40 6,31"
            fill={settings.activePlane === 'left' ? '#38BDF8' : '#1E293B'}
            fillOpacity={settings.activePlane === 'left' ? 0.85 : 0.7}
            stroke="#64748B"
            strokeWidth="1.2"
            className="cursor-pointer transition-opacity hover:opacity-100"
            onClick={() => setPlane('left')}
          >
            <title>Lock to Left Wall Plane</title>
          </polygon>
          {/* Right Plane Face */}
          <polygon
            points="22,22 38,13 38,31 22,40"
            fill={settings.activePlane === 'right' ? '#FB923C' : '#1E293B'}
            fillOpacity={settings.activePlane === 'right' ? 0.85 : 0.7}
            stroke="#64748B"
            strokeWidth="1.2"
            className="cursor-pointer transition-opacity hover:opacity-100"
            onClick={() => setPlane('right')}
          >
            <title>Lock to Right Wall Plane</title>
          </polygon>
        </svg>
      </div>

      {/* Mode & Plane Controls */}
      <div className="flex flex-col gap-1">
        <div className="flex items-center gap-1">
          {(['1-point', '2-point', '3-point'] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMode(m)}
              className={`px-1.5 py-0.5 rounded text-[10px] font-mono-tabular whitespace-nowrap border ${
                settings.mode === m
                  ? 'bg-purple-500/25 border-purple-400 text-purple-200 font-semibold'
                  : 'bg-slate-900 border-slate-700 text-slate-400 hover:text-slate-200'
              }`}
            >
              {m === '1-point' ? '1-PT' : m === '2-point' ? '2-PT' : '3-PT'}
            </button>
          ))}

          <select
            value=""
            onChange={(e) => {
              const p = PERSPECTIVE_PRESETS.find((item) => item.id === e.target.value);
              if (p) onChange({ ...p.settings });
            }}
            title="Apply Perspective Grid Preset"
            className="bg-slate-900 border border-slate-700 rounded px-1.5 py-0.5 text-[10px] text-slate-200 focus:outline-none"
          >
            <option value="" disabled>
              Presets...
            </option>
            {PERSPECTIVE_PRESETS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-1">
          {(
            [
              { id: 'left', label: 'Left', activeCls: 'bg-sky-500/25 border-sky-400 text-sky-200' },
              { id: 'right', label: 'Right', activeCls: 'bg-orange-500/25 border-orange-400 text-orange-200' },
              { id: 'horizontal', label: 'Floor', activeCls: 'bg-emerald-500/25 border-emerald-400 text-emerald-200' },
              { id: 'free', label: 'Free', activeCls: 'bg-slate-600/40 border-slate-400 text-slate-100' },
            ] as const
          ).map((pl) => (
            <button
              key={pl.id}
              type="button"
              onClick={() => setPlane(pl.id)}
              className={`px-1.5 py-0.5 rounded text-[10px] whitespace-nowrap border ${
                settings.activePlane === pl.id
                  ? pl.activeCls
                  : 'bg-slate-900 border-slate-700 text-slate-400 hover:text-slate-200'
              }`}
            >
              {pl.label}
            </button>
          ))}

          <button
            type="button"
            onClick={() => onChange({ ...settings, snapToPlane: !settings.snapToPlane })}
            title="Toggle Plane-Locking Snapping"
            className={`px-1.5 py-0.5 rounded text-[10px] font-mono-tabular whitespace-nowrap border ${
              settings.snapToPlane
                ? 'bg-amber-500/20 border-amber-400/60 text-amber-300'
                : 'bg-slate-900 border-slate-700 text-slate-500'
            }`}
          >
            SNAP
          </button>

          <button
            type="button"
            onClick={() =>
              onChange({
                ...DEFAULT_PERSPECTIVE_SETTINGS,
                mode: settings.mode,
                activePlane: settings.activePlane,
              })
            }
            title="Reset Vanishing Points & Horizon"
            className="px-1.5 py-0.5 rounded text-[10px] bg-slate-900 border border-slate-700 text-slate-400 hover:text-slate-200 whitespace-nowrap"
          >
            Reset
          </button>

          <button
            type="button"
            onClick={() => setMode('off')}
            title="Turn Off Perspective Grid"
            className="px-1.5 py-0.5 rounded text-[10px] bg-rose-950/60 border border-rose-700/60 text-rose-300 hover:bg-rose-900/60 whitespace-nowrap"
          >
            Off
          </button>
        </div>
      </div>
    </div>
  );
};
