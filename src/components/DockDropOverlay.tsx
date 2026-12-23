import React from 'react';
import {
  PanelBottom,
  PanelLeft,
  PanelRight,
  PanelTop,
  PictureInPicture2,
} from 'lucide-react';
import { DockDropZone } from '../engine/dockLayoutSchema';

interface DockDropOverlayProps {
  active: boolean;
  hoveredZone: DockDropZone | null;
  dragLabel: string;
  cursorX: number;
  cursorY: number;
}

/**
 * Full-workspace magnetic 4-side docking guide overlay shown while dragging any panel
 * or floating window header. Uses pointer-events-none so drag tracking never drops.
 */
export const DockDropOverlay: React.FC<DockDropOverlayProps> = ({
  active,
  hoveredZone,
  dragLabel,
  cursorX,
  cursorY,
}) => {
  if (!active) return null;

  const badgeCls = (zone: DockDropZone) =>
    `flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border text-[11px] font-medium transition-all duration-150 ${
      hoveredZone === zone
        ? 'bg-sky-500/25 border-sky-400 text-sky-200 shadow-lg scale-105'
        : 'bg-[var(--vm-bg-app)]/88 border-[var(--vm-border-subtle)]/80 text-[var(--vm-text-secondary)]'
    }`;

  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 z-[120] pointer-events-none select-none"
    >
      {/* Translucent Edge Drop Footprint Preview */}
      {hoveredZone === 'left' && (
        <div className="fixed left-0 top-12 bottom-6 w-[296px] max-w-[42vw] bg-sky-500/18 border-2 border-sky-400/85 rounded-r-md transition-all duration-150" />
      )}
      {hoveredZone === 'right' && (
        <div className="fixed right-0 top-12 bottom-6 w-[296px] max-w-[42vw] bg-sky-500/18 border-2 border-sky-400/85 rounded-l-md transition-all duration-150" />
      )}
      {hoveredZone === 'top' && (
        <div className="fixed left-0 right-0 top-12 h-[220px] max-h-[34vh] bg-sky-500/18 border-2 border-sky-400/85 rounded-b-md transition-all duration-150" />
      )}
      {hoveredZone === 'bottom' && (
        <div className="fixed left-0 right-0 bottom-6 h-[220px] max-h-[34vh] bg-sky-500/18 border-2 border-sky-400/85 rounded-t-md transition-all duration-150" />
      )}

      {/* 4 Edge Dock Target Pills */}
      <div className="fixed top-[68px] left-1/2 -translate-x-1/2">
        <div className={badgeCls('top')}>
          <PanelTop className="w-3.5 h-3.5" />
          <span>Dock Top</span>
        </div>
      </div>

      <div className="fixed bottom-12 left-1/2 -translate-x-1/2">
        <div className={badgeCls('bottom')}>
          <PanelBottom className="w-3.5 h-3.5" />
          <span>Dock Bottom</span>
        </div>
      </div>

      <div className="fixed left-5 top-1/2 -translate-y-1/2">
        <div className={badgeCls('left')}>
          <PanelLeft className="w-3.5 h-3.5" />
          <span>Dock Left</span>
        </div>
      </div>

      <div className="fixed right-5 top-1/2 -translate-y-1/2">
        <div className={badgeCls('right')}>
          <PanelRight className="w-3.5 h-3.5" />
          <span>Dock Right</span>
        </div>
      </div>

      {/* Center Float Indicator */}
      <div className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
        <div className={badgeCls('float')}>
          <PictureInPicture2 className="w-3.5 h-3.5" />
          <span>{hoveredZone === 'float' ? `Float ${dragLabel}` : 'Float'}</span>
        </div>
      </div>

      {/* Live Drag Ghost Chip following cursor */}
      <div
        style={{
          left: Math.max(8, Math.min(typeof window !== 'undefined' ? window.innerWidth - 160 : 800, cursorX + 14)),
          top: Math.max(8, Math.min(typeof window !== 'undefined' ? window.innerHeight - 40 : 600, cursorY + 12)),
        }}
        className="fixed px-2.5 py-1 rounded bg-[var(--vm-bg-app)] border border-sky-400/70 shadow-2xl text-[12px] font-semibold text-[var(--vm-text-primary)] whitespace-nowrap"
      >
        {dragLabel}
      </div>
    </div>
  );
};
