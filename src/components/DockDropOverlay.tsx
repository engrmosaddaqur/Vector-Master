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
 * Intentionally silent docking overlay: no distracting edge labels, pills,
 * ghost chips, or colored drop rectangles are shown while moving or docking panels.
 */
export const DockDropOverlay: React.FC<DockDropOverlayProps> = () => null;
