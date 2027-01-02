import React, { useEffect, useRef, useState } from 'react';
import { normalizeAngleDeg } from '../engine/effectsEngine';
import { parseDelimitedGraphData } from '../engine/universalStudioEngine';
import type { GraphChartData, GraphChartType } from '../engine/types';

export const AngleWheel: React.FC<{
  angle: number;
  label: string;
  onChange: (angleDeg: number) => void;
}> = ({ angle, label, onChange }) => {
  const dialRef = useRef<SVGSVGElement | null>(null);
  const draggingRef = useRef(false);
  const normalized = normalizeAngleDeg(angle);
  const rad = (normalized * Math.PI) / 180;
  const cx = 28;
  const cy = 28;
  const r = 19;
  const hx = cx + Math.cos(rad) * r;
  const hy = cy + Math.sin(rad) * r;

  const updateFromPointer = (clientX: number, clientY: number, snap15: boolean) => {
    const el = dialRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const dx = clientX - (rect.left + rect.width / 2);
    const dy = clientY - (rect.top + rect.height / 2);
    if (Math.hypot(dx, dy) < 1) return;
    let deg = (Math.atan2(dy, dx) * 180) / Math.PI;
    if (snap15) deg = Math.round(deg / 15) * 15;
    onChange(normalizeAngleDeg(deg));
  };

  return (
    <svg
      ref={dialRef}
      viewBox="0 0 56 56"
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={359}
      aria-valuenow={normalized}
      onPointerDown={(e) => {
        e.preventDefault();
        draggingRef.current = true;
        e.currentTarget.setPointerCapture(e.pointerId);
        updateFromPointer(e.clientX, e.clientY, e.shiftKey);
      }}
      onPointerMove={(e) => {
        if (!draggingRef.current) return;
        updateFromPointer(e.clientX, e.clientY, e.shiftKey);
      }}
      onPointerUp={(e) => {
        if (!draggingRef.current) return;
        draggingRef.current = false;
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      }}
      onPointerCancel={() => {
        draggingRef.current = false;
      }}
      onKeyDown={(e) => {
        const step = e.shiftKey ? 15 : 5;
        if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
          e.preventDefault();
          onChange(normalizeAngleDeg(normalized + step));
        } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
          e.preventDefault();
          onChange(normalizeAngleDeg(normalized - step));
        }
      }}
      className="w-14 h-14 shrink-0 touch-none select-none cursor-grab active:cursor-grabbing rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
    >
      <circle
        cx={cx}
        cy={cy}
        r={23}
        fill="var(--vm-bg-panel)"
        stroke="var(--vm-border)"
        strokeWidth={1.25}
      />
      {[0, 45, 90, 135, 180, 225, 270, 315].map((tick) => {
        const tr = (tick * Math.PI) / 180;
        const inner = tick % 90 === 0 ? 19 : 20.5;
        return (
          <line
            key={tick}
            x1={cx + Math.cos(tr) * inner}
            y1={cy + Math.sin(tr) * inner}
            x2={cx + Math.cos(tr) * 23}
            y2={cy + Math.sin(tr) * 23}
            stroke="var(--vm-text-muted)"
            strokeWidth={tick % 90 === 0 ? 1.1 : 0.75}
            opacity={0.7}
          />
        );
      })}
      <line x1={cx} y1={cy} x2={hx} y2={hy} stroke="#38BDF8" strokeWidth={1.75} strokeLinecap="round" />
      <circle cx={cx} cy={cy} r={2.2} fill="var(--vm-text-muted)" />
      <circle cx={hx} cy={hy} r={4} fill="#0EA5E9" stroke="#FFFFFF" strokeWidth={1.25} />
    </svg>
  );
};

export const EffectAngleDistanceControl: React.FC<{
  wheelLabel: string;
  angle: number;
  distance: number;
  maxDistance?: number;
  onChangePolar: (angleDeg: number, distance: number) => void;
}> = ({ wheelLabel, angle, distance, maxDistance = 64, onChangePolar }) => (
  <div className="flex items-center gap-2.5 pt-0.5">
    <AngleWheel angle={angle} label={wheelLabel} onChange={(nextAngle) => onChangePolar(nextAngle, distance)} />
    <div className="flex-1 min-w-0 space-y-1.5">
      <div className="flex items-center justify-between gap-1.5">
        <span className="text-[10px] text-[var(--vm-text-muted)]">Angle</span>
        <div className="flex items-center gap-1">
          <input
            type="number"
            min={0}
            max={359}
            aria-label={`${wheelLabel} Degrees`}
            value={normalizeAngleDeg(angle)}
            onChange={(e) => onChangePolar(normalizeAngleDeg(Number(e.target.value) || 0), distance)}
            className="w-12 px-1 py-0.5 rounded-xs bg-[var(--vm-bg-app)] border border-[var(--vm-border)] text-right font-mono-tabular text-[10px]"
          />
          <span className="text-[10px] text-[var(--vm-text-muted)]">°</span>
        </div>
      </div>
      <div className="space-y-0.5">
        <div className="flex items-center justify-between text-[10px]">
          <span className="text-[var(--vm-text-muted)]">Distance</span>
          <span className="font-mono-tabular text-[var(--vm-text-secondary)]">{Math.round(distance * 10) / 10}px</span>
        </div>
        <input
          type="range"
          min={0}
          max={maxDistance}
          step={1}
          aria-label={`${wheelLabel} Distance`}
          value={Math.min(maxDistance, Math.max(0, distance))}
          onChange={(e) => onChangePolar(angle, Number(e.target.value))}
          className="w-full accent-sky-500"
        />
      </div>
    </div>
  </div>
);

export const GraphDataInlineEditor: React.FC<{
  groupId: string;
  data: GraphChartData;
  onUpdate: (groupId: string, nextData: GraphChartData) => void;
}> = ({ groupId, data, onUpdate }) => {
  const serializeData = (d: GraphChartData) => {
    const series = d.multiSeries && d.multiSeries.length > 0 ? d.multiSeries : [d.values];
    if (series.length <= 1 && (!d.labels || d.labels.every((l, i) => l === `Q${i + 1}`))) {
      return d.values.join(', ');
    }
    const header = ['Label', ...(d.seriesNames ?? series.map((_, i) => `S${i + 1}`))].join(', ');
    const rows = d.values.map((_, rowIdx) => {
      const lbl = d.labels[rowIdx] ?? `Item ${rowIdx + 1}`;
      const cols = series.map((s) => s[rowIdx] ?? 0);
      return [lbl, ...cols].join(', ');
    });
    return [header, ...rows].join('\n');
  };

  const [rawText, setRawText] = useState(() => serializeData(data));
  const [chartType, setChartType] = useState<GraphChartType>(data.chartType);

  useEffect(() => {
    setRawText(serializeData(data));
    setChartType(data.chartType);
  }, [groupId, data]);

  return (
    <div className="px-2.5 py-2 space-y-1.5 bg-[var(--vm-bg-app)]/35">
      <div className="flex items-center justify-between gap-1">
        <span className="text-[10px] font-semibold uppercase tracking-wide text-[var(--vm-text-muted)]">
          Live Data Graph
        </span>
        <select
          aria-label="Graph Chart Type"
          value={chartType}
          onChange={(e) => {
            const nextType = e.target.value as GraphChartType;
            setChartType(nextType);
            onUpdate(groupId, { ...data, chartType: nextType });
          }}
          className="px-1.5 py-0.5 rounded-xs bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] text-[10px]"
        >
          <option value="column">Column</option>
          <option value="stacked-column">Stacked Column</option>
          <option value="h-bar">Horizontal Bar</option>
          <option value="h-stacked-bar">Horizontal Stacked</option>
          <option value="bar">Bar (Vertical)</option>
          <option value="stacked-bar">Stacked Bar (Vertical)</option>
          <option value="line">Line</option>
          <option value="area">Area</option>
          <option value="donut">Donut</option>
          <option value="pie">Pie</option>
          <option value="scatter">Scatter</option>
          <option value="radar">Radar</option>
        </select>
      </div>
      <textarea
        rows={3}
        value={rawText}
        onChange={(e) => setRawText(e.target.value)}
        placeholder="42, 72, 56, 94 or CSV rows"
        className="w-full px-2 py-1 rounded-xs bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] font-mono-tabular text-[10px]"
      />
      <button
        type="button"
        onClick={() => {
          const parsed = parseDelimitedGraphData(rawText);
          onUpdate(groupId, {
            chartType,
            title: data.title,
            labels: parsed.labels,
            values: parsed.values,
            multiSeries: parsed.multiSeries,
            seriesNames: parsed.seriesNames,
          });
        }}
        className="w-full py-1 rounded-xs bg-sky-600 hover:bg-sky-500 text-white text-[10px] font-medium"
      >
        Apply Chart Data
      </button>
    </div>
  );
};
