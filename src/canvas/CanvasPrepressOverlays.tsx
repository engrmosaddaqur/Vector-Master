import React from 'react';
import type { Artboard, ToolId, VectorDocument, ViewSettings } from '../engine/types';

export interface CanvasPrepressOverlaysProps {
  doc: VectorDocument;
  activeArtboard: Artboard;
  activeTool: ToolId;
  view: ViewSettings;
  selectedSliceId: string | null;
}

/**
 * Self-contained SVG overlay rendering Flattener Preview highlights,
 * Print Tiling printable bounds, and Export Slice guides.
 */
export const CanvasPrepressOverlays: React.FC<CanvasPrepressOverlaysProps> = ({
  doc,
  activeArtboard,
  activeTool,
  view,
  selectedSliceId,
}) => {
  if (view.presentationMode) return null;

  return (
    <>
      {/* Flattener Preview Live Highlight Overlay */}
      {view.flattenerPreview?.enabled && view.flattenerPreview.highlight !== 'none' && (() => {
        const mode = view.flattenerPreview.highlight;
        return (
          <g pointerEvents="none">
            {Object.values(doc.objects).map((o) => {
              if (!o.visible) return null;
              const isTrans = o.opacity < 0.999 || o.blendMode !== 'normal' || Boolean(o.opacityMask?.enabled);
              const isRaster = Boolean(
                o.effects?.dropShadow?.enabled ||
                  o.effects?.innerShadow?.enabled ||
                  o.effects?.glow?.enabled ||
                  o.effects?.blur?.enabled ||
                  o.liveEffects?.some((fx) => fx.enabled && fx.type.startsWith('3d-'))
              );
              const isOverprint = Boolean(o.overprintFill || o.overprintStroke);
              const hit =
                (mode === 'transparent' && isTrans) ||
                (mode === 'raster-affected' && isRaster) ||
                (mode === 'overprint' && isOverprint) ||
                (mode === 'all-affected' && (isTrans || isRaster || isOverprint));
              if (!hit) return null;
              const color = isOverprint ? '#0EA5E9' : isRaster ? '#F59E0B' : '#EF4444';
              return (
                <rect
                  key={`fp_${o.id}`}
                  x={o.x}
                  y={o.y}
                  width={Math.max(4, o.width)}
                  height={Math.max(4, o.height)}
                  fill={color}
                  fillOpacity={0.28}
                  stroke={color}
                  strokeWidth={1.6 / view.zoom}
                />
              );
            })}
          </g>
        );
      })()}

      {/* Print Tiling Printable Area Overlay */}
      {(view.showPrintTiling || activeTool === 'print-tiling') && (() => {
        const pOrig = view.printTileOrigin ?? { x: activeArtboard.x, y: activeArtboard.y };
        const pad = 24;
        return (
          <g pointerEvents="none">
            <rect
              x={pOrig.x}
              y={pOrig.y}
              width={activeArtboard.width}
              height={activeArtboard.height}
              fill="none"
              stroke="#6366F1"
              strokeWidth={1.6 / view.zoom}
              strokeDasharray={`${8 / view.zoom} ${4 / view.zoom}`}
            />
            <rect
              x={pOrig.x + pad}
              y={pOrig.y + pad}
              width={Math.max(10, activeArtboard.width - pad * 2)}
              height={Math.max(10, activeArtboard.height - pad * 2)}
              fill="none"
              stroke="#6366F1"
              strokeOpacity={0.5}
              strokeWidth={1.1 / view.zoom}
              strokeDasharray={`${4 / view.zoom} ${4 / view.zoom}`}
            />
          </g>
        );
      })()}

      {/* Export Slices Overlay */}
      {(view.showSlices || activeTool === 'slice' || activeTool === 'slice-select') &&
        (doc.slices ?? []).map((slice, idx) => {
          const isSel = selectedSliceId === slice.id;
          return (
            <g key={slice.id} pointerEvents="none">
              <rect
                x={slice.x}
                y={slice.y}
                width={slice.width}
                height={slice.height}
                fill={isSel ? 'rgba(16, 185, 129, 0.14)' : 'rgba(16, 185, 129, 0.06)'}
                stroke={isSel ? '#059669' : '#10B981'}
                strokeWidth={(isSel ? 2.2 : 1.3) / view.zoom}
                strokeDasharray={isSel ? undefined : `${5 / view.zoom} ${3 / view.zoom}`}
              />
              <rect
                x={slice.x}
                y={slice.y}
                width={Math.max(22, 52 / view.zoom)}
                height={16 / view.zoom}
                fill={isSel ? '#059669' : '#10B981'}
              />
              <text
                x={slice.x + 4 / view.zoom}
                y={slice.y + 11.5 / view.zoom}
                fill="#FFFFFF"
                fontSize={9.5 / view.zoom}
                fontFamily="JetBrains Mono, monospace"
                fontWeight={700}
              >
                {String(idx + 1).padStart(2, '0')}
              </text>
            </g>
          );
        })}
    </>
  );
};
