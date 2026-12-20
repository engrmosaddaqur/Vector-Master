import React from 'react';
import { Undo2 } from 'lucide-react';

export interface MobileModifierHudProps {
  shiftActive: boolean;
  altActive: boolean;
  snapActive: boolean;
  onToggleShift: () => void;
  onToggleAlt: () => void;
  onToggleSnap: () => void;
  onUndo: () => void;
  visible?: boolean;
}

/**
 * Floating Modifier Pill HUD for Android phones & tablets so users without
 * a physical keyboard can toggle Shift (1:1 / 45°), Alt (duplicate / break),
 * Snap, and quick Undo directly on screen.
 */
export const MobileModifierHud: React.FC<MobileModifierHudProps> = ({
  shiftActive,
  altActive,
  snapActive,
  onToggleShift,
  onToggleAlt,
  onToggleSnap,
  onUndo,
  visible = true,
}) => {
  if (!visible) return null;

  const btnClass = (active: boolean) =>
    `px-2.5 h-8 rounded-md text-[11px] font-semibold tracking-tight transition-colors select-none touch-manipulation ${
      active
        ? 'bg-sky-500 text-white shadow-sm'
        : 'bg-neutral-800/90 text-neutral-200 hover:bg-neutral-700'
    }`;

  return (
    <div
      data-testid="mobile-modifier-hud"
      role="toolbar"
      aria-label="Touch modifiers"
      className="fixed bottom-12 left-3 z-40 flex items-center gap-1 rounded-lg border border-white/10 bg-neutral-900/90 p-1 backdrop-blur-md shadow-lg md:hidden"
    >
      <button
        type="button"
        aria-pressed={shiftActive}
        onClick={onToggleShift}
        className={btnClass(shiftActive)}
        title="Toggle Shift (1:1 / 45° snap)"
      >
        Shift
      </button>
      <button
        type="button"
        aria-pressed={altActive}
        onClick={onToggleAlt}
        className={btnClass(altActive)}
        title="Toggle Alt (Duplicate / Break Handle)"
      >
        Alt
      </button>
      <button
        type="button"
        aria-pressed={snapActive}
        onClick={onToggleSnap}
        className={btnClass(snapActive)}
        title="Toggle Smart Snap"
      >
        Snap
      </button>
      <button
        type="button"
        onClick={onUndo}
        className="flex h-8 w-8 items-center justify-center rounded-md bg-neutral-800/90 text-neutral-200 hover:bg-neutral-700 touch-manipulation"
        title="Undo (2-finger tap)"
        aria-label="Undo"
      >
        <Undo2 className="h-3.5 w-3.5" />
      </button>
    </div>
  );
};
