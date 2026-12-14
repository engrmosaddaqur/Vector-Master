import { DropShadowEffect, GlowEffect, InnerShadowEffect, ObjectEffects } from './types';

export const DEFAULT_DROP_SHADOW: DropShadowEffect = {
  enabled: true,
  dx: 4,
  dy: 8,
  blur: 10,
  color: '#000000',
  opacity: 0.35,
};

export const DEFAULT_INNER_SHADOW: InnerShadowEffect = {
  enabled: true,
  dx: 0,
  dy: 3,
  blur: 6,
  color: '#000000',
  opacity: 0.38,
};

export const DEFAULT_GLOW: GlowEffect = {
  enabled: true,
  dx: 0,
  dy: 0,
  radius: 12,
  color: '#38BDF8',
  opacity: 0.75,
};

export function normalizeAngleDeg(deg: number): number {
  if (!Number.isFinite(deg)) return 0;
  return ((Math.round(deg) % 360) + 360) % 360;
}

/**
 * Converts a polar angle (degrees, 0° = +X right, 90° = +Y down in SVG screen coords)
 * and distance (px) into Cartesian (dx, dy) rounded cleanly to 0.1px.
 */
export function polarToOffset(angleDeg: number, distance: number): { dx: number; dy: number } {
  const rad = (angleDeg * Math.PI) / 180;
  const dist = Math.max(0, Number.isFinite(distance) ? distance : 0);
  const dx = Math.round(Math.cos(rad) * dist * 10) / 10;
  const dy = Math.round(Math.sin(rad) * dist * 10) / 10;
  return {
    dx: Math.abs(dx) < 0.05 ? 0 : dx,
    dy: Math.abs(dy) < 0.05 ? 0 : dy,
  };
}

/**
 * Converts Cartesian (dx, dy) into polar (angleDeg in [0, 359], distance >= 0).
 * Falls back to `fallbackAngle` when distance is near zero.
 */
export function offsetToPolar(dx: number, dy: number, fallbackAngle = 63): { angleDeg: number; distance: number } {
  const safeDx = Number.isFinite(dx) ? dx : 0;
  const safeDy = Number.isFinite(dy) ? dy : 0;
  const distance = Math.round(Math.hypot(safeDx, safeDy) * 10) / 10;
  if (distance < 0.05) {
    return { angleDeg: normalizeAngleDeg(fallbackAngle), distance: 0 };
  }
  const angleDeg = normalizeAngleDeg((Math.atan2(safeDy, safeDx) * 180) / Math.PI);
  return { angleDeg, distance };
}

export function hasActiveObjectEffects(effects?: ObjectEffects): boolean {
  if (!effects) return false;
  return Boolean(
    effects.dropShadow?.enabled ||
      effects.innerShadow?.enabled ||
      effects.glow?.enabled ||
      effects.blur?.enabled
  );
}
