import React from 'react';
import type { Artboard, VectorDocument } from '../engine/types';

export interface ArtboardHeaderBarsProps {
  doc: VectorDocument;
  activeArtboard: Artboard;
  zoom: number;
  onMutateSilent: (updater: (draft: VectorDocument) => void) => void;
  onSetStatus: (msg: string) => void;
}

/**
 * Interactive floating header bars above each artboard with single-click
 * PNG (2x) and SVG quick export buttons.
 */
export const ArtboardHeaderBars: React.FC<ArtboardHeaderBarsProps> = ({
  doc,
  activeArtboard,
  zoom,
  onMutateSilent,
  onSetStatus,
}) => {
  return (
    <>
      {doc.artboards.map((ab) => {
        const isActive = ab.id === activeArtboard.id;
        const quickExportArtboard = async (fmt: 'png' | 'svg') => {
          const baseSlug =
            ab.name
              .toLowerCase()
              .replace(/[^a-z0-9]+/g, '-')
              .replace(/^-|-$/g, '') || 'artboard';
          const scopedDoc: VectorDocument = { ...doc, activeArtboardId: ab.id };
          try {
            onSetStatus(`Exporting ${ab.name} as ${fmt.toUpperCase()}...`);
            const { exportDocument } = await import('../export/exportEngine');
            await exportDocument(scopedDoc, [], {
              format: fmt,
              scope: 'artboard',
              scale: fmt === 'png' ? 2 : 1,
              transparentBg: ab.background === 'transparent',
              backgroundColor: ab.background === 'transparent' ? '#FFFFFF' : ab.background,
              quality: 0.95,
              filename: baseSlug,
            });
            onSetStatus(`Quick-exported ${baseSlug}.${fmt}`);
          } catch (err) {
            onSetStatus(err instanceof Error ? err.message : `Failed to export ${fmt.toUpperCase()}`);
          }
        };

        return (
          <div
            key={`ab_hdr_${ab.id}`}
            data-testid={`artboard-header-${ab.id}`}
            onPointerDown={(e) => e.stopPropagation()}
            style={{
              left: ab.x - activeArtboard.x,
              top: ab.y - activeArtboard.y - 6 / zoom,
              transform: `translateY(-100%) scale(${1 / zoom})`,
              transformOrigin: 'bottom left',
            }}
            className={`absolute pointer-events-auto flex items-center gap-1.5 px-1.5 py-0.5 rounded-xs border shadow-sm whitespace-nowrap select-none ${
              isActive
                ? 'bg-[var(--vm-bg-panel)]/95 border-sky-500/60 text-sky-300'
                : 'bg-[var(--vm-bg-panel)]/90 border-[var(--vm-border)] text-[var(--vm-text-secondary)]'
            }`}
          >
            <button
              type="button"
              onClick={() => {
                if (!isActive) {
                  onMutateSilent((draft) => {
                    draft.activeArtboardId = ab.id;
                  });
                  onSetStatus(`Active artboard: ${ab.name}`);
                }
              }}
              className="text-[11px] font-semibold hover:text-white transition-colors"
              title="Select artboard"
            >
              {ab.name}
            </button>
            <span className="text-[10px] font-mono-tabular text-[var(--vm-text-muted)]">
              {ab.width}×{ab.height}
            </span>
            <div className="h-3 w-px bg-[var(--vm-border)] mx-0.5" />
            <button
              type="button"
              data-quick-export="png"
              onClick={() => void quickExportArtboard('png')}
              title="Quick Export PNG (2x)"
              className="px-1.5 py-0.5 rounded-xs text-[10px] font-mono-tabular font-semibold bg-sky-500/15 hover:bg-sky-500/30 text-sky-300 border border-sky-500/30 transition-colors"
            >
              PNG
            </button>
            <button
              type="button"
              data-quick-export="svg"
              onClick={() => void quickExportArtboard('svg')}
              title="Quick Export SVG"
              className="px-1.5 py-0.5 rounded-xs text-[10px] font-mono-tabular font-semibold bg-emerald-500/15 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/30 transition-colors"
            >
              SVG
            </button>
          </div>
        );
      })}
    </>
  );
};
