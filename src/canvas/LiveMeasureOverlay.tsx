import React from 'react';
import { formatDimensionMeasurement } from '../engine/universalStudioEngine';
import type { Point2D, ToolId, VectorDocument } from '../engine/types';

export interface LiveMeasureOverlayProps {
  doc: VectorDocument;
  activeTool: ToolId;
  zoom: number;
  dragKind: string;
  dragStartWorld?: Point2D;
  dragCurrWorld?: Point2D;
  lastMeasure: { start: Point2D; end: Point2D } | null;
}

/**
 * Self-contained SVG overlay for live Measure and Dimension tool readouts
 * with ΔX/ΔY right-triangle guides and midpoint measurement badge.
 */
export const LiveMeasureOverlay: React.FC<LiveMeasureOverlayProps> = ({
  doc,
  activeTool,
  zoom,
  dragKind,
  dragStartWorld,
  dragCurrWorld,
  lastMeasure,
}) => {
  const m =
    (dragKind === 'measure' || dragKind === 'dimension') && dragStartWorld && dragCurrWorld
      ? { start: dragStartWorld, end: dragCurrWorld }
      : activeTool === 'measure'
        ? lastMeasure
        : null;
  if (!m) return null;

  const dx = m.end.x - m.start.x;
  const dy = m.end.y - m.start.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 1) return null;

  const midX = (m.start.x + m.end.x) / 2;
  const midY = (m.start.y + m.end.y) / 2;
  const sw = 1.6 / zoom;
  const isDim = dragKind === 'dimension';
  const accent = isDim ? '#0EA5E9' : '#F59E0B';
  const measLabel = isDim
    ? formatDimensionMeasurement(m.start.x, m.start.y, m.end.x, m.end.y, doc.units).label
    : `${Math.round(dist)} px`;

  return (
    <g pointerEvents="none">
      {/* Delta X / Delta Y right-triangle guides */}
      <polyline
        points={`${m.start.x},${m.start.y} ${m.end.x},${m.start.y} ${m.end.x},${m.end.y}`}
        fill="none"
        stroke="rgba(56,189,248,0.45)"
        strokeWidth={1 / zoom}
        strokeDasharray={`${4 / zoom} ${3 / zoom}`}
      />
      <line
        x1={m.start.x}
        y1={m.start.y}
        x2={m.end.x}
        y2={m.end.y}
        stroke={accent}
        strokeWidth={sw}
        markerStart="url(#mk_circle)"
        markerEnd="url(#mk_circle)"
      />
      <rect
        x={midX - 42 / zoom}
        y={midY - 22 / zoom}
        width={84 / zoom}
        height={16 / zoom}
        rx={3 / zoom}
        fill="#0F172A"
        stroke={accent}
        strokeWidth={1 / zoom}
      />
      <text
        x={midX}
        y={midY - 11 / zoom}
        textAnchor="middle"
        fill={isDim ? '#E0F2FE' : '#FDE68A'}
        fontSize={10 / zoom}
        fontFamily="JetBrains Mono, monospace"
        fontWeight={600}
      >
        {measLabel}
      </text>
    </g>
  );
};
