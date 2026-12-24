import React from 'react';
import { DockDropZone } from '../engine/dockLayoutSchema';

interface DockDropOverlayProps {
  active: boolean;
  hoveredZone: DockDropZone | null;
  dragLabel: string;
  cursorX: number;
  cursorY: number;
}

/**
 * Minimal, text-free magnetic edge snap highlight.
 * Displays only a subtle translucent glow strip along the snapped screen edge
 * with no labels, pills, ghost chips, or large drop rectangles.
 */
export const DockDropOverlay: React.FC<DockDropOverlayProps> = ({ active, hoveredZone }) => {
  if (!active || !hoveredZone || hoveredZone === 'float') return null;

  switch (hoveredZone) {
    case 'left':
      return (
        <div
          data-snap-highlight="left"
          aria-hidden="true"
          className="fixed left-0 top-0 bottom-0 w-3 pointer-events-none z-[98] bg-gradient-to-r from-sky-400/25 via-sky-400/10 to-transparent"
        >
          <div className="absolute left-0 top-0 bottom-0 w-[3px] bg-sky-400/65 shadow-[0_0_14px_rgba(56,189,248,0.55)]" />
        </div>
      );
    case 'right':
      return (
        <div
          data-snap-highlight="right"
          aria-hidden="true"
          className="fixed right-0 top-0 bottom-0 w-3 pointer-events-none z-[98] bg-gradient-to-l from-sky-400/25 via-sky-400/10 to-transparent"
        >
          <div className="absolute right-0 top-0 bottom-0 w-[3px] bg-sky-400/65 shadow-[0_0_14px_rgba(56,189,248,0.55)]" />
        </div>
      );
    case 'top':
      return (
        <div
          data-snap-highlight="top"
          aria-hidden="true"
          className="fixed top-0 left-0 right-0 h-3 pointer-events-none z-[98] bg-gradient-to-b from-sky-400/25 via-sky-400/10 to-transparent"
        >
          <div className="absolute top-0 left-0 right-0 h-[3px] bg-sky-400/65 shadow-[0_0_14px_rgba(56,189,248,0.55)]" />
        </div>
      );
    case 'bottom':
      return (
        <div
          data-snap-highlight="bottom"
          aria-hidden="true"
          className="fixed bottom-0 left-0 right-0 h-3 pointer-events-none z-[98] bg-gradient-to-t from-sky-400/25 via-sky-400/10 to-transparent"
        >
          <div className="absolute bottom-0 left-0 right-0 h-[3px] bg-sky-400/65 shadow-[0_0_14px_rgba(56,189,248,0.55)]" />
        </div>
      );
    default:
      return null;
  }
};
