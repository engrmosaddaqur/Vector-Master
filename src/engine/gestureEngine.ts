import { TouchGestureConfig } from './keymapEngine';

export const ZOOM_MIN = 0.03; // 3%
export const ZOOM_MAX = 64; // 6400%
export const DEFAULT_LONG_PRESS_MS = 350;
export const DEFAULT_TAP_UNDO_DEBOUNCE_MS = 250;
export const MAX_TAP_DURATION_MS = 260;
export const MAX_TAP_MOVE_PX = 18;

export type PointerInputType = 'mouse' | 'pen' | 'touch';

export interface GesturePointerInput {
  pointerId: number;
  pointerType: PointerInputType;
  x: number;
  y: number;
  timestampMs: number;
  button?: number;
  buttons?: number;
  pressure?: number;
  /** True when user is actively drawing a stroke/pen path */
  isDrawingStroke?: boolean;
  /** Context region where long-press occurred */
  region?: 'canvas' | 'toolRail';
}

export interface CanvasTransformState {
  zoom: number;
  panX: number;
  panY: number;
  rotationDeg: number;
}

export type GestureAction =
  | { type: 'none' }
  | { type: 'rejected-palm'; pointerId: number }
  | { type: 'barrel-action'; action: TouchGestureConfig['barrelButtonAction']; x: number; y: number }
  | { type: 'pinch-zoom-pan'; zoom: number; panX: number; panY: number; rotationDeg: number }
  | { type: 'undo'; fingers: 2 }
  | { type: 'redo'; fingers: 3 }
  | { type: 'long-press-flyout'; x: number; y: number }
  | { type: 'long-press-context-menu'; x: number; y: number; items: string[] };

export interface PointerDiagnosticEntry {
  pointerType: PointerInputType;
  phase: 'down' | 'move' | 'up' | 'cancel';
  pointerId: number;
  rejectedPalm: boolean;
  timestampMs: number;
}

interface ActiveTouch {
  startX: number;
  startY: number;
  x: number;
  y: number;
  downAtMs: number;
  movedMaxPx: number;
  region: 'canvas' | 'toolRail';
}

export function clampZoom(zoom: number): number {
  if (!Number.isFinite(zoom)) return 1;
  return Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, zoom));
}

export function resetCanvasRotation(state: CanvasTransformState): CanvasTransformState {
  return { ...state, rotationDeg: 0 };
}

/**
 * Applies a configurable gamma pressure curve [0..1] for natural Android/tablet stylus dynamics.
 * gamma < 1 feels lighter/softer; gamma > 1 requires firmer pressure for thick strokes.
 */
export function applyStylusPressureCurve(rawPressure: number, gamma = 0.85): number {
  const p = Number.isFinite(rawPressure) ? Math.max(0.02, Math.min(1, rawPressure)) : 0.5;
  const g = Math.max(0.35, Math.min(2.5, gamma));
  return Number(Math.pow(p, g).toFixed(3));
}

/**
 * Computes effective calligraphic/brush stroke width from base width, stylus pressure, and optional tilt.
 */
export function computeStylusStrokeWidth(
  baseWidth: number,
  rawPressure: number,
  tiltXDeg = 0,
  tiltYDeg = 0,
  gamma = 0.85
): number {
  const curved = applyStylusPressureCurve(rawPressure, gamma);
  const tiltMag = Math.min(1, Math.hypot(tiltXDeg || 0, tiltYDeg || 0) / 60);
  const tiltBoost = 1 + tiltMag * 0.35;
  return Number(Math.max(0.5, baseWidth * (0.28 + curved * 1.15) * tiltBoost).toFixed(2));
}

function dist(a: { x: number; y: number }, b: { x: number; y: number }): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

function angleDeg(a: { x: number; y: number }, b: { x: number; y: number }): number {
  return (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
}

/**
 * Pure TypeScript Android Touch & Stylus gesture recognizer with Palm Rejection,
 * 2-finger pinch/pan/rotate (3%-6400%), 2-finger tap Undo (250ms debounce),
 * 3-finger tap Redo, barrel button routing, and 350ms long-press detection.
 */
export class TouchStylusGestureEngine {
  private config: TouchGestureConfig;
  private activePenIds = new Set<number>();
  private touches = new Map<number, ActiveTouch>();
  private pinchStart: {
    dist: number;
    angleDeg: number;
    midX: number;
    midY: number;
    zoom: number;
    panX: number;
    panY: number;
    rotationDeg: number;
  } | null = null;
  private maxConcurrentTouches = 0;
  private lastUndoAtMs = -Infinity;
  private lastRedoAtMs = -Infinity;
  private pointerLog: PointerDiagnosticEntry[] = [];

  constructor(config?: Partial<TouchGestureConfig>) {
    this.config = {
      stylusPalmRejection: true,
      twoFingerTapUndo: true,
      threeFingerTapRedo: true,
      twoFingerRotate: false,
      barrelButtonAction: 'eyedropper',
      longPressMs: DEFAULT_LONG_PRESS_MS,
      undoDebounceMs: DEFAULT_TAP_UNDO_DEBOUNCE_MS,
      showModifierHudOnPhone: true,
      ...config,
    };
  }

  public updateConfig(patch: Partial<TouchGestureConfig>): void {
    this.config = { ...this.config, ...patch };
  }

  public getPointerDiagnostics(): PointerDiagnosticEntry[] {
    return [...this.pointerLog];
  }

  private recordDiagnostic(
    pointerType: PointerInputType,
    phase: PointerDiagnosticEntry['phase'],
    pointerId: number,
    rejectedPalm: boolean,
    timestampMs: number
  ): void {
    this.pointerLog.push({ pointerType, phase, pointerId, rejectedPalm, timestampMs });
    if (this.pointerLog.length > 20) this.pointerLog.shift();
  }

  public onPointerDown(
    input: GesturePointerInput,
    view: CanvasTransformState
  ): GestureAction {
    if (input.pointerType === 'pen') {
      this.activePenIds.add(input.pointerId);
      this.recordDiagnostic('pen', 'down', input.pointerId, false, input.timestampMs);

      const barrelPressed = input.button === 2 || ((input.buttons ?? 0) & 2) === 2;
      if (barrelPressed) {
        return {
          type: 'barrel-action',
          action: this.config.barrelButtonAction,
          x: input.x,
          y: input.y,
        };
      }
      return { type: 'none' };
    }

    if (input.pointerType === 'touch') {
      const palmRejected = this.config.stylusPalmRejection && this.activePenIds.size > 0;
      this.recordDiagnostic('touch', 'down', input.pointerId, palmRejected, input.timestampMs);

      // Single-finger touch rejected when stylus is active; still track if multi-touch gesture begins
      this.touches.set(input.pointerId, {
        startX: input.x,
        startY: input.y,
        x: input.x,
        y: input.y,
        downAtMs: input.timestampMs,
        movedMaxPx: 0,
        region: input.region ?? 'canvas',
      });
      this.maxConcurrentTouches = Math.max(this.maxConcurrentTouches, this.touches.size);

      if (this.touches.size === 2 && !input.isDrawingStroke) {
        const [a, b] = Array.from(this.touches.values());
        this.pinchStart = {
          dist: Math.max(1, dist(a, b)),
          angleDeg: angleDeg(a, b),
          midX: (a.x + b.x) / 2,
          midY: (a.y + b.y) / 2,
          zoom: view.zoom,
          panX: view.panX,
          panY: view.panY,
          rotationDeg: view.rotationDeg,
        };
      }

      if (palmRejected && this.touches.size < 2) {
        return { type: 'rejected-palm', pointerId: input.pointerId };
      }
    }

    return { type: 'none' };
  }

  public onPointerMove(
    input: GesturePointerInput,
    view: CanvasTransformState
  ): GestureAction {
    if (input.pointerType === 'pen') {
      this.recordDiagnostic('pen', 'move', input.pointerId, false, input.timestampMs);
      return { type: 'none' };
    }

    if (input.pointerType !== 'touch') return { type: 'none' };

    const t = this.touches.get(input.pointerId);
    const palmRejected = this.config.stylusPalmRejection && this.activePenIds.size > 0;
    this.recordDiagnostic('touch', 'move', input.pointerId, palmRejected && this.touches.size < 2, input.timestampMs);
    if (!t) return { type: 'none' };

    t.x = input.x;
    t.y = input.y;
    t.movedMaxPx = Math.max(t.movedMaxPx, Math.hypot(input.x - t.startX, input.y - t.startY));

    // Cancel 2-finger pan/zoom immediately if a drawing stroke is active
    if (input.isDrawingStroke) {
      this.pinchStart = null;
      return palmRejected ? { type: 'rejected-palm', pointerId: input.pointerId } : { type: 'none' };
    }

    if (this.touches.size === 2 && this.pinchStart) {
      const [a, b] = Array.from(this.touches.values());
      const curDist = Math.max(1, dist(a, b));
      const curMidX = (a.x + b.x) / 2;
      const curMidY = (a.y + b.y) / 2;
      const nextZoom = clampZoom(this.pinchStart.zoom * (curDist / this.pinchStart.dist));
      const nextPanX = this.pinchStart.panX + (curMidX - this.pinchStart.midX);
      const nextPanY = this.pinchStart.panY + (curMidY - this.pinchStart.midY);
      const nextRot = this.config.twoFingerRotate
        ? this.pinchStart.rotationDeg + (angleDeg(a, b) - this.pinchStart.angleDeg)
        : view.rotationDeg;

      return {
        type: 'pinch-zoom-pan',
        zoom: nextZoom,
        panX: nextPanX,
        panY: nextPanY,
        rotationDeg: nextRot,
      };
    }

    if (palmRejected) {
      return { type: 'rejected-palm', pointerId: input.pointerId };
    }
    return { type: 'none' };
  }

  public onPointerUp(input: GesturePointerInput): GestureAction {
    if (input.pointerType === 'pen') {
      this.activePenIds.delete(input.pointerId);
      this.recordDiagnostic('pen', 'up', input.pointerId, false, input.timestampMs);
      return { type: 'none' };
    }

    if (input.pointerType !== 'touch') return { type: 'none' };
    this.recordDiagnostic('touch', 'up', input.pointerId, false, input.timestampMs);

    const t = this.touches.get(input.pointerId);
    this.touches.delete(input.pointerId);

    if (this.touches.size < 2) {
      this.pinchStart = null;
    }

    // Evaluate multi-finger tap Undo / Redo when last finger lifts
    if (this.touches.size === 0 && t) {
      const fingers = this.maxConcurrentTouches;
      this.maxConcurrentTouches = 0;

      const heldMs = input.timestampMs - t.downAtMs;
      const isCleanTap = heldMs <= MAX_TAP_DURATION_MS && t.movedMaxPx <= MAX_TAP_MOVE_PX;

      if (isCleanTap && fingers === 2 && this.config.twoFingerTapUndo) {
        if (input.timestampMs - this.lastUndoAtMs >= this.config.undoDebounceMs) {
          this.lastUndoAtMs = input.timestampMs;
          return { type: 'undo', fingers: 2 };
        }
      }
      if (isCleanTap && fingers === 3 && this.config.threeFingerTapRedo) {
        if (input.timestampMs - this.lastRedoAtMs >= this.config.undoDebounceMs) {
          this.lastRedoAtMs = input.timestampMs;
          return { type: 'redo', fingers: 3 };
        }
      }
    }

    return { type: 'none' };
  }

  public evaluateLongPress(pointerId: number, nowMs: number): GestureAction {
    const t = this.touches.get(pointerId);
    if (!t || this.touches.size !== 1) return { type: 'none' };
    if (t.movedMaxPx > MAX_TAP_MOVE_PX) return { type: 'none' };
    if (nowMs - t.downAtMs < this.config.longPressMs) return { type: 'none' };

    if (t.region === 'toolRail') {
      return { type: 'long-press-flyout', x: t.x, y: t.y };
    }
    return {
      type: 'long-press-context-menu',
      x: t.x,
      y: t.y,
      items: ['group', 'arrange', 'isolate', 'outlineStroke'],
    };
  }

  public isStylusActive(): boolean {
    return this.activePenIds.size > 0;
  }

  public reset(): void {
    this.activePenIds.clear();
    this.touches.clear();
    this.pinchStart = null;
    this.maxConcurrentTouches = 0;
  }
}
