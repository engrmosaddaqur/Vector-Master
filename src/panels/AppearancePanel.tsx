import React, { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { normalizeHex } from '../engine/colorEngine';
import { formatMixedNumeric, resolveMixedValue } from '../app/multiSelectValues';
import { createDefaultFill, createDefaultStroke } from '../engine/documentFactory';
import {
  DEFAULT_DROP_SHADOW,
  DEFAULT_GLOW,
  DEFAULT_INNER_SHADOW,
  hasActiveObjectEffects,
  normalizeAngleDeg,
  offsetToPolar,
  polarToOffset,
} from '../engine/effectsEngine';
import { nextId } from '../engine/pathEngine';
import { PathDistortEffectType, PathDistortOptions } from '../engine/pathEffectsEngine';
import {
  GraphChartData,
  LiveAppearanceEffect,
  LiveEffectType,
  VectorObject,
  WarpPresetId,
} from '../engine/types';
import { GLOW_EFFECT_PRESETS, SHADOW_EFFECT_PRESETS } from '../presets/presetsData';

export interface AppearancePanelProps {
  selectedObjects: VectorObject[];
  onUpdateSelected: (patch: Partial<VectorObject> | ((o: VectorObject) => Partial<VectorObject>), label?: string) => void;
  defaultFillColor?: string;
  defaultStrokeColor?: string;
  defaultStrokeWidth?: number;
  onChangeDefaultFill?: (hex: string | null) => void;
  onChangeDefaultStroke?: (hex: string | null) => void;
  onChangeDefaultStrokeWidth?: (w: number) => void;
  onApplyWarpPreset?: (preset: WarpPresetId, bend?: number) => void;
  onApplyPathDistortEffect?: (effect: PathDistortEffectType, options?: PathDistortOptions) => void;
  onExpandAppearance?: () => void;
  onExpandRepeatGroup?: (groupId?: string) => void;
  onFlipIntertwineCrossing?: (groupId: string, crossingId: string) => void;
  onUpdateBlendSteps?: (
    sourceAId: string,
    sourceBId: string,
    steps: number,
    overrides?: { spinePathId?: string | null; alignToPath?: boolean; reverseOrder?: boolean }
  ) => void;
  onUpdateGraphObjectData?: (groupId: string, data: GraphChartData) => void;
  [extra: string]: unknown;
}

import { EffectAngleDistanceControl, GraphDataInlineEditor } from '../components/AppearanceControls';

export const AppearancePanel: React.FC<AppearancePanelProps> = ({
  selectedObjects,
  onUpdateSelected,
  defaultFillColor = '#FFFFFF',
  defaultStrokeColor = '#0F172A',
  defaultStrokeWidth = 1,
  onChangeDefaultFill,
  onChangeDefaultStroke,
  onChangeDefaultStrokeWidth,
  onApplyWarpPreset,
  onApplyPathDistortEffect,
  onExpandAppearance,
  onExpandRepeatGroup,
  onFlipIntertwineCrossing,
  onUpdateBlendSteps,
  onUpdateGraphObjectData,
}) => {
  const [showFx, setShowFx] = useState(false);
  const [rememberedShadowAngle, setRememberedShadowAngle] = useState(63);
  const [rememberedGlowAngle, setRememberedGlowAngle] = useState(45);
  const [rememberedInnerShadowAngle, setRememberedInnerShadowAngle] = useState(90);
  const obj = selectedObjects[0];
  const blendModeMixed = resolveMixedValue(selectedObjects, (o) => o.blendMode);
  const strokeWidthMixed = formatMixedNumeric(selectedObjects, (o) => o.stroke.width, '', 1) === 'Mixed';
  const strokeColorMixed = selectedObjects.length > 1 && resolveMixedValue(selectedObjects, (o) => normalizeHex(o.stroke.color)).mixed;
  const fillColorMixed = selectedObjects.length > 1 && resolveMixedValue(selectedObjects, (o) => normalizeHex(o.fill.color)).mixed;
  const strokeColor = normalizeHex(obj?.stroke.color ?? defaultStrokeColor);
  const strokeWidth = obj ? obj.stroke.width : defaultStrokeWidth;
  const fillColor = normalizeHex(obj?.fill.color ?? defaultFillColor);
  const fillNone = obj ? obj.fill.type === 'none' : false;
  const strokeNone = obj ? obj.stroke.type === 'none' : strokeWidth === 0;

  return (
    <div className="flex flex-col h-full text-xs">
      {/* Header Row matching Classic Appearance Stack */}
      <div className="px-2.5 py-1.5 border-b border-[var(--vm-border-subtle)] flex items-center justify-between bg-[var(--vm-bg-panel)]">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className="w-4 h-4 rounded-[1px] border border-[var(--vm-border)] shrink-0 flex items-center justify-center text-[8px] font-mono"
            style={{ backgroundColor: fillColorMixed ? 'transparent' : fillNone ? '#ffffff' : fillColor }}
            title={fillColorMixed ? 'Mixed Fill Colors' : undefined}
          >
            {fillColorMixed ? '?' : ''}
          </span>
          <span className="font-medium truncate text-[var(--vm-text-primary)]">
            {selectedObjects.length > 1
              ? `Mixed Objects (${selectedObjects.length})`
              : obj
                ? obj.name
                : 'No Selection (Default)'}
          </span>
        </div>
        {obj && (
          <select
            value={blendModeMixed.mixed ? '__mixed__' : obj.blendMode}
            onChange={(e) => {
              if (e.target.value === '__mixed__') return;
              onUpdateSelected({ blendMode: e.target.value as VectorObject['blendMode'] }, 'Blend Mode');
            }}
            className="px-1 py-0.5 rounded-xs bg-[var(--vm-bg-app)] border border-[var(--vm-border)] text-[10px] capitalize"
          >
            {blendModeMixed.mixed && <option value="__mixed__">Mixed</option>}
            {['normal', 'multiply', 'screen', 'overlay', 'darken', 'lighten'].map((bm) => (
              <option key={bm} value={bm}>{bm}</option>
            ))}
          </select>
        )}
      </div>

      {/* Main Stacked Rows */}
      <div className="flex-1 overflow-y-auto divide-y divide-[var(--vm-border-subtle)]">
        {/* Stroke Row */}
        <div className="px-2.5 py-1.5 flex items-center justify-between gap-2 hover:bg-[var(--vm-bg-elevated)]/40">
          <span className="text-[var(--vm-text-secondary)]">Stroke</span>
          <div className="flex items-center gap-1.5">
            <label className="relative w-5 h-4 rounded-[1px] border border-[var(--vm-border)] cursor-pointer overflow-hidden">
              <input
                type="color"
                value={strokeColor}
                onChange={(e) => {
                  const hex = e.target.value;
                  if (obj) {
                    onUpdateSelected(
                      (o) => ({ stroke: { ...o.stroke, type: 'solid', color: hex, width: Math.max(1, o.stroke.width) } }),
                      'Stroke Color'
                    );
                  } else {
                    onChangeDefaultStroke?.(hex);
                  }
                }}
                className="opacity-0 w-full h-full cursor-pointer"
              />
              <span
                className="absolute inset-0 pointer-events-none flex items-center justify-center text-[8px] font-mono"
                style={{ backgroundColor: strokeColorMixed ? 'transparent' : strokeNone ? '#ffffff' : strokeColor }}
              >
                {strokeColorMixed ? '?' : ''}
              </span>
            </label>
            <input
              type="number"
              min={0}
              max={64}
              value={strokeWidthMixed ? '' : strokeWidth}
              placeholder={strokeWidthMixed ? 'Mixed' : undefined}
              onChange={(e) => {
                if (e.target.value === '') return;
                const w = Math.max(0, Number(e.target.value) || 0);
                if (obj) {
                  onUpdateSelected((o) => ({ stroke: { ...o.stroke, type: w === 0 ? 'none' : 'solid', width: w } }), 'Stroke Width');
                } else {
                  onChangeDefaultStrokeWidth?.(w);
                }
              }}
              className="w-11 px-1 py-0.5 rounded-xs bg-[var(--vm-bg-app)] border border-[var(--vm-border)] text-right font-mono-tabular text-[11px]"
            />
            <span className="text-[10px] text-[var(--vm-text-muted)]">pt</span>
          </div>
        </div>

        {/* Fill Row */}
        <div className="px-2.5 py-1.5 flex items-center justify-between gap-2 hover:bg-[var(--vm-bg-elevated)]/40">
          <span className="text-[var(--vm-text-secondary)]">Fill</span>
          <div className="flex items-center gap-1.5">
            <label className="relative w-5 h-4 rounded-[1px] border border-[var(--vm-border)] cursor-pointer overflow-hidden">
              <input
                type="color"
                value={fillColor}
                onChange={(e) => {
                  const hex = e.target.value;
                  if (obj) {
                    onUpdateSelected({ fill: { type: 'solid', color: hex } }, 'Fill Color');
                  } else {
                    onChangeDefaultFill?.(hex);
                  }
                }}
                className="opacity-0 w-full h-full cursor-pointer"
              />
              <span
                className="absolute inset-0 pointer-events-none"
                style={{ backgroundColor: fillNone ? '#ffffff' : fillColor }}
              >
                {fillNone && <span className="block w-full h-0.5 bg-rose-500 -rotate-45 translate-y-1.5" />}
              </span>
            </label>
            <button
              type="button"
              onClick={() => {
                if (obj) {
                  onUpdateSelected({ fill: { type: 'none', color: fillColor } }, 'No Fill');
                } else {
                  onChangeDefaultFill?.(null);
                }
              }}
              className="px-1.5 py-0.5 rounded-xs bg-[var(--vm-bg-app)] border border-[var(--vm-border)] text-[10px] hover:border-rose-400"
            >
              None
            </button>
          </div>
        </div>

        {obj && (obj.extraFills?.length ?? 0) > 0 && (
          <div className="px-2.5 py-1.5 space-y-1 bg-[var(--vm-bg-app)]/40">
            <div className="text-[10px] font-semibold text-[var(--vm-text-muted)]">Extra Fills</div>
            {obj.extraFills!.map((ef, idx) => (
              <div key={ef.id} className="flex items-center justify-between gap-1.5">
                <span className="text-[10px] text-[var(--vm-text-secondary)]">Fill #{idx + 2}</span>
                <div className="flex items-center gap-1">
                  <input
                    type="color"
                    value={normalizeHex(ef.fill.color)}
                    onChange={(e) => {
                      const col = e.target.value;
                      onUpdateSelected((o) => ({
                        extraFills: (o.extraFills ?? []).map((item) =>
                          item.id === ef.id ? { ...item, fill: { ...item.fill, type: 'solid', color: col } } : item
                        ),
                      }), 'Extra Fill Color');
                    }}
                    className="w-5 h-4 rounded-xs border border-[var(--vm-border)] bg-transparent cursor-pointer"
                  />
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={Math.round(ef.opacity * 100)}
                    onChange={(e) => {
                      const op = Math.max(0, Math.min(1, (Number(e.target.value) || 0) / 100));
                      onUpdateSelected((o) => ({
                        extraFills: (o.extraFills ?? []).map((item) =>
                          item.id === ef.id ? { ...item, opacity: op } : item
                        ),
                      }), 'Extra Fill Opacity');
                    }}
                    className="w-11 px-1 py-0.5 rounded-xs bg-[var(--vm-bg-app)] border border-[var(--vm-border)] text-right font-mono-tabular text-[10px]"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateSelected((o) => ({
                        extraFills: (o.extraFills ?? []).filter((item) => item.id !== ef.id),
                      }), 'Remove Extra Fill')
                    }
                    className="text-rose-400 hover:text-rose-300"
                    title="Remove Fill"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {obj && (
          <label className="px-2.5 py-1.5 flex items-center justify-between gap-2 hover:bg-[var(--vm-bg-elevated)]/40 cursor-pointer">
            <span className="text-[var(--vm-text-secondary)]">Overprint Fill (Print)</span>
            <input
              type="checkbox"
              checked={Boolean(obj.overprintFill)}
              onChange={(e) => onUpdateSelected({ overprintFill: e.target.checked }, 'Overprint Fill')}
            />
          </label>
        )}

        {/* Opacity Row */}
        <div className="px-2.5 py-1.5 flex items-center justify-between gap-2 hover:bg-[var(--vm-bg-elevated)]/40">
          <span className="text-[var(--vm-text-secondary)]">Opacity</span>
          <div className="flex items-center gap-1.5">
            {obj ? (
              <>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={Math.round(obj.opacity * 100)}
                  onChange={(e) =>
                    onUpdateSelected({ opacity: Math.max(0, Math.min(1, (Number(e.target.value) || 0) / 100)) }, 'Opacity')
                  }
                  className="w-12 px-1 py-0.5 rounded-xs bg-[var(--vm-bg-app)] border border-[var(--vm-border)] text-right font-mono-tabular text-[11px]"
                />
                <span className="text-[10px] text-[var(--vm-text-muted)]">%</span>
              </>
            ) : (
              <span className="text-[11px] text-[var(--vm-text-muted)]">Default (100%)</span>
            )}
          </div>
        </div>

        {/* Non-Destructive Live Effects Stack */}
        {obj && (
          <div className="px-2.5 py-2 space-y-1.5 bg-[var(--vm-bg-app)]/35">
            <div className="flex items-center justify-between gap-1">
              <span className="text-[10px] font-semibold uppercase tracking-wide text-[var(--vm-text-muted)]">
                Live Effects ({obj.liveEffects?.length ?? 0})
              </span>
              <div className="flex items-center gap-1">
                <select
                  aria-label="Add Live Effect"
                  value=""
                  onChange={(e) => {
                    const effType = e.target.value as LiveEffectType;
                    if (!effType) return;
                    const id = nextId('lfx');
                    let newEff: LiveAppearanceEffect;
                    switch (effType) {
                      case 'offset-path':
                        newEff = { id, enabled: true, type: 'offset-path', offset: 12 };
                        break;
                      case 'zigzag':
                        newEff = { id, enabled: true, type: 'zigzag', amount: 8, detail: 4, smooth: false };
                        break;
                      case 'roughen':
                        newEff = { id, enabled: true, type: 'roughen', amount: 6, detail: 4, smooth: false, seed: 42 };
                        break;
                      case 'pucker-bloat':
                        newEff = { id, enabled: true, type: 'pucker-bloat', amount: 0.35 };
                        break;
                      case 'twist':
                        newEff = { id, enabled: true, type: 'twist', amount: 60 };
                        break;
                      case 'warp':
                        newEff = { id, enabled: true, type: 'warp', preset: 'arc', bend: 0.35 };
                        break;
                      case 'transform':
                        newEff = { id, enabled: true, type: 'transform', copies: 3, dx: 24, dy: 0, scaleX: 0.95, scaleY: 0.95, rotate: 15 };
                        break;
                      case '3d-extrude':
                        newEff = { id, enabled: true, type: '3d-extrude', depth: 28, bevel: 2, angleDeg: -45, pitchDeg: 35, shadeIntensity: 0.8 };
                        break;
                      case '3d-revolve':
                        newEff = { id, enabled: true, type: '3d-revolve', angleDeg: 360, axisOffset: 0, segments: 12, shadeIntensity: 0.75 };
                        break;
                      case '3d-inflate':
                        newEff = { id, enabled: true, type: '3d-inflate', depth: 16, volume: 0.85, angleDeg: -45, shadeIntensity: 0.75, bothSides: false };
                        break;
                    }
                    onUpdateSelected(
                      (o) => ({ liveEffects: [...(o.liveEffects ?? []), newEff] }),
                      `Add Live ${effType}`
                    );
                  }}
                  className="px-1.5 py-0.5 rounded-xs bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] text-[10px] text-[var(--vm-text-primary)]"
                >
                  <option value="">+ Live Effect</option>
                  <option value="offset-path">Offset Path</option>
                  <option value="zigzag">Zig-Zag</option>
                  <option value="roughen">Roughen</option>
                  <option value="pucker-bloat">Pucker &amp; Bloat</option>
                  <option value="twist">Twist</option>
                  <option value="warp">Warp Envelope</option>
                  <option value="transform">Transform Copies</option>
                  <option value="3d-extrude">3D Extrude &amp; Bevel</option>
                  <option value="3d-revolve">3D Revolve Lathe</option>
                  <option value="3d-inflate">3D Inflate Puff</option>
                </select>
                {onExpandAppearance && (obj.liveEffects?.length ?? 0) > 0 && (
                  <button
                    type="button"
                    onClick={onExpandAppearance}
                    title="Bake Live Effects into Editable Vector Paths"
                    className="px-1.5 py-0.5 rounded-xs bg-sky-600/20 border border-sky-500/40 text-sky-300 text-[10px]"
                  >
                    Expand
                  </button>
                )}
              </div>
            </div>

            {(obj.liveEffects ?? []).map((eff) => {
              const primaryLabel =
                eff.type === 'offset-path'
                  ? 'offset'
                  : eff.type === '3d-extrude' || eff.type === '3d-inflate'
                    ? 'depth'
                    : eff.type === '3d-revolve'
                      ? 'angle'
                      : eff.type === 'transform'
                        ? 'copies'
                        : eff.type === 'warp'
                          ? 'bend'
                          : 'amount';
              const val =
                eff.type === 'offset-path'
                  ? eff.offset
                  : eff.type === '3d-extrude' || eff.type === '3d-inflate'
                    ? eff.depth
                    : eff.type === '3d-revolve'
                      ? eff.angleDeg
                      : eff.type === 'transform'
                        ? (eff.copies ?? 1)
                        : eff.type === 'warp'
                          ? eff.bend
                          : eff.amount;
              return (
                <div
                  key={eff.id}
                  className="px-2 py-1 rounded-xs bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] flex items-center justify-between gap-1.5"
                >
                  <label className="flex items-center gap-1.5 min-w-0 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={eff.enabled}
                      onChange={(e) =>
                        onUpdateSelected(
                          (o) => ({
                            liveEffects: (o.liveEffects ?? []).map((item) =>
                              item.id === eff.id ? { ...item, enabled: e.target.checked } : item
                            ),
                          }),
                          'Toggle Live Effect'
                        )
                      }
                    />
                    <span className="text-[10px] capitalize truncate">{eff.type.replace('-', ' ')}</span>
                  </label>
                  <div className="flex items-center gap-1 shrink-0">
                    <input
                      type="number"
                      step={eff.type === 'pucker-bloat' || eff.type === 'warp' ? 0.05 : 1}
                      value={val}
                      onChange={(e) => {
                        const nextVal = Number(e.target.value) || 0;
                        onUpdateSelected(
                          (o) => ({
                            liveEffects: (o.liveEffects ?? []).map((item): LiveAppearanceEffect => {
                              if (item.id !== eff.id) return item;
                              switch (item.type) {
                                case 'offset-path':
                                  return { ...item, offset: nextVal };
                                case '3d-extrude':
                                case '3d-inflate':
                                  return { ...item, depth: nextVal };
                                case '3d-revolve':
                                  return { ...item, angleDeg: Math.max(30, Math.min(360, nextVal)) };
                                case 'transform':
                                  return { ...item, copies: Math.max(1, Math.round(nextVal)) };
                                case 'warp':
                                  return { ...item, bend: nextVal };
                                default:
                                  return { ...item, amount: nextVal };
                              }
                            }),
                          }),
                          'Adjust Live Effect'
                        );
                      }}
                      className="w-12 px-1 py-0.5 rounded-xs bg-[var(--vm-bg-app)] border border-[var(--vm-border)] text-right font-mono-tabular text-[10px]"
                      title={primaryLabel}
                    />
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateSelected(
                          (o) => ({ liveEffects: (o.liveEffects ?? []).filter((item) => item.id !== eff.id) }),
                          'Remove Live Effect'
                        )
                      }
                      className="text-rose-400 hover:text-rose-300"
                      title="Remove Effect"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Opacity Mask & Knockout / Isolation Controls */}
        {obj && (
          <div className="px-2.5 py-2 space-y-1.5 bg-[var(--vm-bg-app)]/25">
            <div className="flex items-center justify-between gap-2">
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(obj.opacityMask?.enabled)}
                  onChange={(e) =>
                    onUpdateSelected(
                      (o) => ({
                        opacityMask: {
                          mode: o.opacityMask?.mode ?? 'luminance',
                          invert: o.opacityMask?.invert ?? false,
                          clip: o.opacityMask?.clip ?? true,
                          gradientAngle: o.opacityMask?.gradientAngle ?? 0,
                          startOpacity: o.opacityMask?.startOpacity ?? 1,
                          endOpacity: o.opacityMask?.endOpacity ?? 0,
                          enabled: e.target.checked,
                        },
                      }),
                      'Toggle Opacity Mask'
                    )
                  }
                />
                <span className="text-[10px] font-semibold uppercase tracking-wide text-[var(--vm-text-muted)]">
                  Opacity Mask
                </span>
              </label>
              <div className="flex items-center gap-2 text-[10px]">
                <label className="flex items-center gap-1 cursor-pointer" title="Knockout Group">
                  <input
                    type="checkbox"
                    checked={Boolean(obj.knockoutGroup)}
                    onChange={(e) => onUpdateSelected({ knockoutGroup: e.target.checked }, 'Knockout Group')}
                  />
                  <span>Knockout</span>
                </label>
                <label className="flex items-center gap-1 cursor-pointer" title="Isolate Blending">
                  <input
                    type="checkbox"
                    checked={Boolean(obj.isolateBlending)}
                    onChange={(e) => onUpdateSelected({ isolateBlending: e.target.checked }, 'Isolate Blending')}
                  />
                  <span>Isolate</span>
                </label>
              </div>
            </div>

            {obj.opacityMask?.enabled && (
              <div className="grid grid-cols-2 gap-1.5 pt-1 text-[10px]">
                <select
                  value={obj.opacityMask.mode}
                  onChange={(e) =>
                    onUpdateSelected(
                      (o) => ({
                        opacityMask: { ...o.opacityMask!, mode: e.target.value as 'luminance' | 'alpha' },
                      }),
                      'Opacity Mask Mode'
                    )
                  }
                  className="px-1.5 py-0.5 rounded-xs bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)]"
                >
                  <option value="luminance">Luminance</option>
                  <option value="alpha">Alpha</option>
                </select>
                <label className="flex items-center justify-between px-1.5 py-0.5 rounded-xs bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] cursor-pointer">
                  <span>Invert Mask</span>
                  <input
                    type="checkbox"
                    checked={obj.opacityMask.invert}
                    onChange={(e) =>
                      onUpdateSelected(
                        (o) => ({ opacityMask: { ...o.opacityMask!, invert: e.target.checked } }),
                        'Invert Opacity Mask'
                      )
                    }
                  />
                </label>
                <label className="flex items-center justify-between gap-1">
                  <span className="text-[var(--vm-text-muted)]">Angle</span>
                  <input
                    type="number"
                    min={0}
                    max={360}
                    value={obj.opacityMask.gradientAngle}
                    onChange={(e) =>
                      onUpdateSelected(
                        (o) => ({ opacityMask: { ...o.opacityMask!, gradientAngle: Number(e.target.value) || 0 } }),
                        'Mask Angle'
                      )
                    }
                    className="w-12 px-1 py-0.5 rounded-xs bg-[var(--vm-bg-app)] border border-[var(--vm-border)] text-right font-mono-tabular"
                  />
                </label>
                <label className="flex items-center justify-between gap-1">
                  <span className="text-[var(--vm-text-muted)]">Fade %</span>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={Math.round(obj.opacityMask.endOpacity * 100)}
                    onChange={(e) =>
                      onUpdateSelected(
                        (o) => ({
                          opacityMask: {
                            ...o.opacityMask!,
                            endOpacity: Math.max(0, Math.min(1, (Number(e.target.value) || 0) / 100)),
                          },
                        }),
                        'Mask Fade'
                      )
                    }
                    className="w-12 px-1 py-0.5 rounded-xs bg-[var(--vm-bg-app)] border border-[var(--vm-border)] text-right font-mono-tabular"
                  />
                </label>
              </div>
            )}
          </div>
        )}

        {/* Non-Destructive Envelope Distort */}
        {obj && (
          <div className="px-2.5 py-2 space-y-1.5 bg-[var(--vm-bg-app)]/25">
            <div className="flex items-center justify-between gap-2">
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(obj.envelopeDistort?.enabled)}
                  onChange={(e) =>
                    onUpdateSelected(
                      (o) => ({
                        envelopeDistort: {
                          mode: o.envelopeDistort?.mode ?? 'warp',
                          preset: o.envelopeDistort?.preset ?? 'arc',
                          bend: o.envelopeDistort?.bend ?? 0.35,
                          horizontalDistort: o.envelopeDistort?.horizontalDistort ?? 0,
                          verticalDistort: o.envelopeDistort?.verticalDistort ?? 0,
                          enabled: e.target.checked,
                        },
                      }),
                      'Toggle Envelope Distort'
                    )
                  }
                />
                <span className="text-[10px] font-semibold uppercase tracking-wide text-[var(--vm-text-muted)]">
                  Live Envelope
                </span>
              </label>
              {obj.envelopeDistort?.enabled && (
                <select
                  value={obj.envelopeDistort.preset}
                  onChange={(e) =>
                    onUpdateSelected(
                      (o) => ({
                        envelopeDistort: { ...o.envelopeDistort!, preset: e.target.value as WarpPresetId },
                      }),
                      'Envelope Preset'
                    )
                  }
                  className="px-1.5 py-0.5 rounded-xs bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] text-[10px] capitalize"
                >
                  {(['arc', 'arch', 'bulge', 'flag', 'wave', 'fisheye'] as WarpPresetId[]).map((pr) => (
                    <option key={pr} value={pr}>{pr}</option>
                  ))}
                </select>
              )}
            </div>
            {obj.envelopeDistort?.enabled && (
              <div className="space-y-1 text-[10px]">
                <label className="flex items-center justify-between gap-2">
                  <span className="text-[var(--vm-text-muted)]">Bend</span>
                  <input
                    type="range"
                    min={-1}
                    max={1}
                    step={0.05}
                    value={obj.envelopeDistort.bend}
                    onChange={(e) =>
                      onUpdateSelected(
                        (o) => ({ envelopeDistort: { ...o.envelopeDistort!, bend: Number(e.target.value) } }),
                        'Envelope Bend'
                      )
                    }
                    className="flex-1 accent-sky-500"
                  />
                  <span className="w-8 text-right font-mono-tabular">{Math.round(obj.envelopeDistort.bend * 100)}%</span>
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  <label className="flex items-center justify-between gap-1">
                    <span className="text-[var(--vm-text-muted)]">H Dist</span>
                    <input
                      type="number"
                      step={0.1}
                      min={-0.8}
                      max={0.8}
                      value={obj.envelopeDistort.horizontalDistort ?? 0}
                      onChange={(e) =>
                        onUpdateSelected(
                          (o) => ({
                            envelopeDistort: { ...o.envelopeDistort!, horizontalDistort: Number(e.target.value) || 0 },
                          }),
                          'Envelope H Distort'
                        )
                      }
                      className="w-12 px-1 py-0.5 rounded-xs bg-[var(--vm-bg-app)] border border-[var(--vm-border)] text-right font-mono-tabular"
                    />
                  </label>
                  <label className="flex items-center justify-between gap-1">
                    <span className="text-[var(--vm-text-muted)]">V Dist</span>
                    <input
                      type="number"
                      step={0.1}
                      min={-0.8}
                      max={0.8}
                      value={obj.envelopeDistort.verticalDistort ?? 0}
                      onChange={(e) =>
                        onUpdateSelected(
                          (o) => ({
                            envelopeDistort: { ...o.envelopeDistort!, verticalDistort: Number(e.target.value) || 0 },
                          }),
                          'Envelope V Distort'
                        )
                      }
                      className="w-12 px-1 py-0.5 rounded-xs bg-[var(--vm-bg-app)] border border-[var(--vm-border)] text-right font-mono-tabular"
                    />
                  </label>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Live Parametric Repeat Controls */}
        {obj && obj.type === 'group' && obj.repeatMode && obj.repeatMode !== 'none' && (
          <div className="px-2.5 py-2 space-y-1.5 bg-[var(--vm-bg-app)]/35">
            <div className="flex items-center justify-between gap-1">
              <span className="text-[10px] font-semibold uppercase tracking-wide text-sky-300">
                Live Repeat ({obj.repeatMode})
              </span>
              {onExpandRepeatGroup && (
                <button
                  type="button"
                  onClick={() => onExpandRepeatGroup(obj.id)}
                  className="px-1.5 py-0.5 rounded-xs bg-sky-600/20 border border-sky-500/40 text-sky-300 text-[10px]"
                >
                  Expand Repeat
                </button>
              )}
            </div>
            {obj.repeatMode === 'radial' && (
              <div className="grid grid-cols-3 gap-1 text-[10px]">
                <label className="space-y-0.5">
                  <span className="text-[var(--vm-text-muted)]">Count</span>
                  <input
                    type="number"
                    min={2}
                    max={24}
                    value={obj.repeatCount ?? 8}
                    onChange={(e) =>
                      onUpdateSelected({ repeatCount: Math.max(2, Math.min(24, Number(e.target.value) || 8)) }, 'Radial Repeat Count')
                    }
                    className="w-full px-1 py-0.5 rounded-xs bg-[var(--vm-bg-app)] border border-[var(--vm-border)] font-mono-tabular"
                  />
                </label>
                <label className="space-y-0.5">
                  <span className="text-[var(--vm-text-muted)]">Radius</span>
                  <input
                    type="number"
                    min={10}
                    max={400}
                    value={obj.repeatRadius ?? 110}
                    onChange={(e) =>
                      onUpdateSelected({ repeatRadius: Math.max(10, Number(e.target.value) || 110) }, 'Radial Repeat Radius')
                    }
                    className="w-full px-1 py-0.5 rounded-xs bg-[var(--vm-bg-app)] border border-[var(--vm-border)] font-mono-tabular"
                  />
                </label>
                <label className="space-y-0.5">
                  <span className="text-[var(--vm-text-muted)]">Offset°</span>
                  <input
                    type="number"
                    min={0}
                    max={360}
                    value={obj.repeatAngleOffset ?? 0}
                    onChange={(e) =>
                      onUpdateSelected({ repeatAngleOffset: Number(e.target.value) || 0 }, 'Radial Repeat Offset')
                    }
                    className="w-full px-1 py-0.5 rounded-xs bg-[var(--vm-bg-app)] border border-[var(--vm-border)] font-mono-tabular"
                  />
                </label>
              </div>
            )}
            {obj.repeatMode === 'mirror' && (
              <div className="grid grid-cols-2 gap-1.5 text-[10px]">
                <label className="space-y-0.5">
                  <span className="text-[var(--vm-text-muted)]">Axis Angle°</span>
                  <input
                    type="number"
                    min={-180}
                    max={180}
                    value={obj.repeatMirrorAngle ?? 0}
                    onChange={(e) =>
                      onUpdateSelected({ repeatMirrorAngle: Number(e.target.value) || 0 }, 'Mirror Angle')
                    }
                    className="w-full px-1 py-0.5 rounded-xs bg-[var(--vm-bg-app)] border border-[var(--vm-border)] font-mono-tabular"
                  />
                </label>
                <label className="space-y-0.5">
                  <span className="text-[var(--vm-text-muted)]">Mirror Gap</span>
                  <input
                    type="number"
                    min={0}
                    max={300}
                    value={obj.repeatMirrorGap ?? 24}
                    onChange={(e) =>
                      onUpdateSelected({ repeatMirrorGap: Math.max(0, Number(e.target.value) || 0) }, 'Mirror Gap')
                    }
                    className="w-full px-1 py-0.5 rounded-xs bg-[var(--vm-bg-app)] border border-[var(--vm-border)] font-mono-tabular"
                  />
                </label>
              </div>
            )}
            {obj.repeatMode === 'grid' && (
              <div className="grid grid-cols-2 gap-1.5 text-[10px]">
                <label className="space-y-0.5">
                  <span className="text-[var(--vm-text-muted)]">Rows</span>
                  <input
                    type="number"
                    min={1}
                    max={8}
                    value={obj.repeatGridRows ?? 2}
                    onChange={(e) =>
                      onUpdateSelected({ repeatGridRows: Math.max(1, Math.min(8, Number(e.target.value) || 2)) }, 'Repeat Rows')
                    }
                    className="w-full px-1 py-0.5 rounded-xs bg-[var(--vm-bg-app)] border border-[var(--vm-border)] font-mono-tabular"
                  />
                </label>
                <label className="space-y-0.5">
                  <span className="text-[var(--vm-text-muted)]">Cols</span>
                  <input
                    type="number"
                    min={1}
                    max={8}
                    value={obj.repeatGridCols ?? 3}
                    onChange={(e) =>
                      onUpdateSelected({ repeatGridCols: Math.max(1, Math.min(8, Number(e.target.value) || 3)) }, 'Repeat Cols')
                    }
                    className="w-full px-1 py-0.5 rounded-xs bg-[var(--vm-bg-app)] border border-[var(--vm-border)] font-mono-tabular"
                  />
                </label>
                <label className="space-y-0.5">
                  <span className="text-[var(--vm-text-muted)]">Gap X</span>
                  <input
                    type="number"
                    min={0}
                    max={200}
                    value={obj.repeatGridGapX ?? 20}
                    onChange={(e) =>
                      onUpdateSelected({ repeatGridGapX: Math.max(0, Number(e.target.value) || 0) }, 'Repeat Gap X')
                    }
                    className="w-full px-1 py-0.5 rounded-xs bg-[var(--vm-bg-app)] border border-[var(--vm-border)] font-mono-tabular"
                  />
                </label>
                <label className="space-y-0.5">
                  <span className="text-[var(--vm-text-muted)]">Gap Y</span>
                  <input
                    type="number"
                    min={0}
                    max={200}
                    value={obj.repeatGridGapY ?? 20}
                    onChange={(e) =>
                      onUpdateSelected({ repeatGridGapY: Math.max(0, Number(e.target.value) || 0) }, 'Repeat Gap Y')
                    }
                    className="w-full px-1 py-0.5 rounded-xs bg-[var(--vm-bg-app)] border border-[var(--vm-border)] font-mono-tabular"
                  />
                </label>
              </div>
            )}
          </div>
        )}

        {/* Vector Intertwine Crossings */}
        {obj && obj.intertwineCrossings && obj.intertwineCrossings.length > 0 && (
          <div className="px-2.5 py-2 space-y-1.5 bg-[var(--vm-bg-app)]/35">
            <div className="text-[10px] font-semibold uppercase tracking-wide text-purple-300">
              Intertwine Crossings ({obj.intertwineCrossings.length})
            </div>
            <div className="space-y-1 max-h-28 overflow-y-auto">
              {obj.intertwineCrossings.map((cr, idx) => (
                <div
                  key={cr.id}
                  className="px-2 py-1 rounded-xs bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] flex items-center justify-between gap-2 text-[10px]"
                >
                  <span className="font-mono-tabular text-[var(--vm-text-secondary)]">
                    #{idx + 1} ({Math.round(cr.x)}, {Math.round(cr.y)})
                  </span>
                  {onFlipIntertwineCrossing && (
                    <button
                      type="button"
                      onClick={() => onFlipIntertwineCrossing(obj.id, cr.id)}
                      className="px-1.5 py-0.5 rounded-xs bg-purple-600/25 border border-purple-500/40 text-purple-200 hover:bg-purple-600/40"
                    >
                      Flip Over/Under
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Live Blend Spine & Order */}
        {obj && obj.blendGroup?.sourceAId && obj.blendGroup?.sourceBId && onUpdateBlendSteps && (
          <div className="px-2.5 py-2 space-y-1.5 bg-[var(--vm-bg-app)]/35 text-[10px]">
            <div className="text-[10px] font-semibold uppercase tracking-wide text-sky-300">
              Live Blend Spine
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[var(--vm-text-muted)]">Steps</span>
              <input
                type="number"
                min={1}
                max={24}
                value={obj.blendGroup.steps}
                onChange={(e) =>
                  onUpdateBlendSteps(
                    obj.blendGroup!.sourceAId!,
                    obj.blendGroup!.sourceBId!,
                    Math.max(1, Math.min(24, Number(e.target.value) || 4))
                  )
                }
                className="w-12 px-1 py-0.5 rounded-xs bg-[var(--vm-bg-app)] border border-[var(--vm-border)] text-right font-mono-tabular"
              />
            </div>
            <div className="flex items-center justify-between gap-2">
              <label className="flex items-center gap-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(obj.blendGroup.alignToPath)}
                  onChange={(e) =>
                    onUpdateBlendSteps(obj.blendGroup!.sourceAId!, obj.blendGroup!.sourceBId!, obj.blendGroup!.steps, {
                      alignToPath: e.target.checked,
                    })
                  }
                />
                <span>Align to Spine</span>
              </label>
              <label className="flex items-center gap-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(obj.blendGroup.reverseOrder)}
                  onChange={(e) =>
                    onUpdateBlendSteps(obj.blendGroup!.sourceAId!, obj.blendGroup!.sourceBId!, obj.blendGroup!.steps, {
                      reverseOrder: e.target.checked,
                    })
                  }
                />
                <span>Reverse Order</span>
              </label>
            </div>
            {obj.blendGroup.spinePathId && (
              <button
                type="button"
                onClick={() =>
                  onUpdateBlendSteps(obj.blendGroup!.sourceAId!, obj.blendGroup!.sourceBId!, obj.blendGroup!.steps, {
                    spinePathId: null,
                  })
                }
                className="w-full py-0.5 rounded-xs bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] hover:border-rose-400"
              >
                Reset Straight Spine
              </button>
            )}
          </div>
        )}

        {/* Data Graph Editor */}
        {obj && obj.graphData && onUpdateGraphObjectData && (
          <GraphDataInlineEditor groupId={obj.id} data={obj.graphData} onUpdate={onUpdateGraphObjectData} />
        )}

        {/* FX Expandable Section (Drop Shadow, Glow, Inner Shadow, Gaussian Blur & Warp Envelope) */}
        {(showFx || (obj && hasActiveObjectEffects(obj.effects))) && obj && (() => {
          const shadow = obj.effects.dropShadow ?? { ...DEFAULT_DROP_SHADOW, enabled: false };
          const shadowPolar = offsetToPolar(shadow.dx, shadow.dy, rememberedShadowAngle);
          const glow = obj.effects.glow ?? { ...DEFAULT_GLOW, enabled: false };
          const glowPolar = offsetToPolar(glow.dx ?? 0, glow.dy ?? 0, rememberedGlowAngle);
          const innerShadow = obj.effects.innerShadow ?? { ...DEFAULT_INNER_SHADOW, enabled: false };
          const innerShadowPolar = offsetToPolar(innerShadow.dx, innerShadow.dy, rememberedInnerShadowAngle);

          const updateShadowPolar = (nextAngle: number, nextDist: number) => {
            const cleanAngle = normalizeAngleDeg(nextAngle);
            setRememberedShadowAngle(cleanAngle);
            const { dx, dy } = polarToOffset(cleanAngle, nextDist);
            onUpdateSelected(
              (o) => ({
                effects: {
                  ...o.effects,
                  dropShadow: {
                    ...(o.effects.dropShadow ?? DEFAULT_DROP_SHADOW),
                    enabled: true,
                    dx,
                    dy,
                  },
                },
              }),
              'Shadow Angle & Distance'
            );
          };

          const updateGlowPolar = (nextAngle: number, nextDist: number) => {
            const cleanAngle = normalizeAngleDeg(nextAngle);
            setRememberedGlowAngle(cleanAngle);
            const { dx, dy } = polarToOffset(cleanAngle, nextDist);
            onUpdateSelected(
              (o) => ({
                effects: {
                  ...o.effects,
                  glow: {
                    ...(o.effects.glow ?? DEFAULT_GLOW),
                    enabled: true,
                    dx,
                    dy,
                  },
                },
              }),
              'Glow Angle & Distance'
            );
          };

          return (
            <div className="p-2.5 space-y-3 bg-[var(--vm-bg-app)]/50">
              {/* Drop Shadow Controls */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label className="flex items-center gap-1.5 font-medium cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(obj.effects.dropShadow?.enabled)}
                      onChange={(e) =>
                        onUpdateSelected(
                          (o) => ({
                            effects: {
                              ...o.effects,
                              dropShadow: {
                                ...(o.effects.dropShadow ?? DEFAULT_DROP_SHADOW),
                                enabled: e.target.checked,
                              },
                            },
                          }),
                          'Toggle Drop Shadow'
                        )
                      }
                    />
                    <span>Drop Shadow</span>
                  </label>
                  <label className="relative w-5 h-4 rounded-[1px] border border-[var(--vm-border)] cursor-pointer overflow-hidden" title="Shadow Color">
                    <input
                      type="color"
                      aria-label="Drop Shadow Color"
                      value={normalizeHex(shadow.color)}
                      onChange={(e) =>
                        onUpdateSelected(
                          (o) => ({
                            effects: {
                              ...o.effects,
                              dropShadow: {
                                ...(o.effects.dropShadow ?? DEFAULT_DROP_SHADOW),
                                enabled: true,
                                color: e.target.value,
                              },
                            },
                          }),
                          'Shadow Color'
                        )
                      }
                      className="opacity-0 w-full h-full cursor-pointer"
                    />
                    <span className="absolute inset-0 pointer-events-none" style={{ backgroundColor: normalizeHex(shadow.color) }} />
                  </label>
                </div>

                <div className="grid grid-cols-4 gap-1">
                  {SHADOW_EFFECT_PRESETS.map((sp) => (
                    <button
                      key={sp.id}
                      type="button"
                      onClick={() => {
                        if (sp.enabled) {
                          const p = offsetToPolar(sp.dx, sp.dy, rememberedShadowAngle);
                          setRememberedShadowAngle(p.angleDeg);
                        }
                        onUpdateSelected(
                          (o) => ({
                            effects: {
                              ...o.effects,
                              dropShadow: {
                                enabled: sp.enabled,
                                dx: sp.dx,
                                dy: sp.dy,
                                blur: sp.blur,
                                color: o.effects.dropShadow?.color ?? '#000000',
                                opacity: sp.opacity,
                              },
                            },
                          }),
                          `Shadow: ${sp.name}`
                        );
                      }}
                      className="px-1 py-0.5 rounded-xs bg-[var(--vm-bg-panel)] border border-[var(--vm-border)] hover:border-sky-500 text-[10px] truncate"
                    >
                      {sp.name}
                    </button>
                  ))}
                </div>

                <EffectAngleDistanceControl
                  wheelLabel="Shadow Angle Wheel"
                  angle={shadowPolar.angleDeg}
                  distance={shadowPolar.distance}
                  maxDistance={64}
                  onChangePolar={updateShadowPolar}
                />

                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-0.5">
                    <div className="flex items-center justify-between text-[10px]">
                      <span className="text-[var(--vm-text-muted)]">Blur</span>
                      <span className="font-mono-tabular text-[var(--vm-text-secondary)]">{shadow.blur}px</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={48}
                      aria-label="Shadow Blur"
                      value={shadow.blur}
                      onChange={(e) =>
                        onUpdateSelected(
                          (o) => ({
                            effects: {
                              ...o.effects,
                              dropShadow: {
                                ...(o.effects.dropShadow ?? DEFAULT_DROP_SHADOW),
                                enabled: true,
                                blur: Number(e.target.value),
                              },
                            },
                          }),
                          'Shadow Blur'
                        )
                      }
                      className="w-full accent-sky-500"
                    />
                  </div>
                  <div className="space-y-0.5">
                    <div className="flex items-center justify-between text-[10px]">
                      <span className="text-[var(--vm-text-muted)]">Opacity</span>
                      <span className="font-mono-tabular text-[var(--vm-text-secondary)]">{Math.round(shadow.opacity * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      aria-label="Shadow Opacity"
                      value={Math.round(shadow.opacity * 100)}
                      onChange={(e) =>
                        onUpdateSelected(
                          (o) => ({
                            effects: {
                              ...o.effects,
                              dropShadow: {
                                ...(o.effects.dropShadow ?? DEFAULT_DROP_SHADOW),
                                enabled: true,
                                opacity: Number(e.target.value) / 100,
                              },
                            },
                          }),
                          'Shadow Opacity'
                        )
                      }
                      className="w-full accent-sky-500"
                    />
                  </div>
                </div>
              </div>

              {/* Glow Effect Controls */}
              <div className="space-y-2 pt-2 border-t border-[var(--vm-border-subtle)]">
                <div className="flex items-center justify-between gap-2">
                  <label className="flex items-center gap-1.5 font-medium cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(obj.effects.glow?.enabled)}
                      onChange={(e) =>
                        onUpdateSelected(
                          (o) => ({
                            effects: {
                              ...o.effects,
                              glow: {
                                ...(o.effects.glow ?? DEFAULT_GLOW),
                                enabled: e.target.checked,
                              },
                            },
                          }),
                          'Toggle Outer Glow'
                        )
                      }
                    />
                    <span>Outer Glow</span>
                  </label>
                  <label className="relative w-5 h-4 rounded-[1px] border border-[var(--vm-border)] cursor-pointer overflow-hidden" title="Glow Color">
                    <input
                      type="color"
                      aria-label="Glow Color"
                      value={normalizeHex(glow.color)}
                      onChange={(e) =>
                        onUpdateSelected(
                          (o) => ({
                            effects: {
                              ...o.effects,
                              glow: {
                                ...(o.effects.glow ?? DEFAULT_GLOW),
                                enabled: true,
                                color: e.target.value,
                              },
                            },
                          }),
                          'Glow Color'
                        )
                      }
                      className="opacity-0 w-full h-full cursor-pointer"
                    />
                    <span className="absolute inset-0 pointer-events-none" style={{ backgroundColor: normalizeHex(glow.color) }} />
                  </label>
                </div>

                <div className="grid grid-cols-4 gap-1">
                  {GLOW_EFFECT_PRESETS.map((gp) => (
                    <button
                      key={gp.id}
                      type="button"
                      onClick={() => {
                        if (gp.enabled && (gp.dx !== 0 || gp.dy !== 0)) {
                          const p = offsetToPolar(gp.dx, gp.dy, rememberedGlowAngle);
                          setRememberedGlowAngle(p.angleDeg);
                        }
                        onUpdateSelected(
                          (o) => ({
                            effects: {
                              ...o.effects,
                              glow: {
                                enabled: gp.enabled,
                                dx: gp.dx,
                                dy: gp.dy,
                                radius: gp.radius,
                                color: gp.enabled ? gp.color : (o.effects.glow?.color ?? '#38BDF8'),
                                opacity: gp.opacity,
                              },
                            },
                          }),
                          `Glow: ${gp.name}`
                        );
                      }}
                      className="px-1 py-0.5 rounded-xs bg-[var(--vm-bg-panel)] border border-[var(--vm-border)] hover:border-sky-500 text-[10px] truncate"
                    >
                      {gp.name}
                    </button>
                  ))}
                </div>

                <EffectAngleDistanceControl
                  wheelLabel="Glow Angle Wheel"
                  angle={glowPolar.angleDeg}
                  distance={glowPolar.distance}
                  maxDistance={32}
                  onChangePolar={updateGlowPolar}
                />

                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-0.5">
                    <div className="flex items-center justify-between text-[10px]">
                      <span className="text-[var(--vm-text-muted)]">Glow Size</span>
                      <span className="font-mono-tabular text-[var(--vm-text-secondary)]">{glow.radius}px</span>
                    </div>
                    <input
                      type="range"
                      min={1}
                      max={48}
                      aria-label="Glow Size"
                      value={Math.max(1, glow.radius)}
                      onChange={(e) =>
                        onUpdateSelected(
                          (o) => ({
                            effects: {
                              ...o.effects,
                              glow: {
                                ...(o.effects.glow ?? DEFAULT_GLOW),
                                enabled: true,
                                radius: Number(e.target.value),
                              },
                            },
                          }),
                          'Glow Size'
                        )
                      }
                      className="w-full accent-sky-500"
                    />
                  </div>
                  <div className="space-y-0.5">
                    <div className="flex items-center justify-between text-[10px]">
                      <span className="text-[var(--vm-text-muted)]">Intensity</span>
                      <span className="font-mono-tabular text-[var(--vm-text-secondary)]">{Math.round(glow.opacity * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      aria-label="Glow Intensity"
                      value={Math.round(glow.opacity * 100)}
                      onChange={(e) =>
                        onUpdateSelected(
                          (o) => ({
                            effects: {
                              ...o.effects,
                              glow: {
                                ...(o.effects.glow ?? DEFAULT_GLOW),
                                enabled: true,
                                opacity: Number(e.target.value) / 100,
                              },
                            },
                          }),
                          'Glow Intensity'
                        )
                      }
                      className="w-full accent-sky-500"
                    />
                  </div>
                </div>
              </div>

              {/* Inner Shadow Controls */}
              <div className="space-y-2 pt-2 border-t border-[var(--vm-border-subtle)]">
                <div className="flex items-center justify-between gap-2">
                  <label className="flex items-center gap-1.5 font-medium cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(obj.effects.innerShadow?.enabled)}
                      onChange={(e) =>
                        onUpdateSelected(
                          (o) => ({
                            effects: {
                              ...o.effects,
                              innerShadow: {
                                ...(o.effects.innerShadow ?? DEFAULT_INNER_SHADOW),
                                enabled: e.target.checked,
                              },
                            },
                          }),
                          'Toggle Inner Shadow'
                        )
                      }
                    />
                    <span>Inner Shadow</span>
                  </label>
                  <label className="relative w-5 h-4 rounded-[1px] border border-[var(--vm-border)] cursor-pointer overflow-hidden" title="Inner Shadow Color">
                    <input
                      type="color"
                      aria-label="Inner Shadow Color"
                      value={normalizeHex(innerShadow.color)}
                      onChange={(e) =>
                        onUpdateSelected(
                          (o) => ({
                            effects: {
                              ...o.effects,
                              innerShadow: {
                                ...(o.effects.innerShadow ?? DEFAULT_INNER_SHADOW),
                                enabled: true,
                                color: e.target.value,
                              },
                            },
                          }),
                          'Inner Shadow Color'
                        )
                      }
                      className="opacity-0 w-full h-full cursor-pointer"
                    />
                    <span className="absolute inset-0 pointer-events-none" style={{ backgroundColor: normalizeHex(innerShadow.color) }} />
                  </label>
                </div>

                <EffectAngleDistanceControl
                  wheelLabel="Inner Shadow Angle Wheel"
                  angle={innerShadowPolar.angleDeg}
                  distance={innerShadowPolar.distance}
                  maxDistance={32}
                  onChangePolar={(nextAngle, nextDist) => {
                    const cleanAngle = normalizeAngleDeg(nextAngle);
                    setRememberedInnerShadowAngle(cleanAngle);
                    const { dx, dy } = polarToOffset(cleanAngle, nextDist);
                    onUpdateSelected(
                      (o) => ({
                        effects: {
                          ...o.effects,
                          innerShadow: {
                            ...(o.effects.innerShadow ?? DEFAULT_INNER_SHADOW),
                            enabled: true,
                            dx,
                            dy,
                          },
                        },
                      }),
                      'Inner Shadow Angle & Distance'
                    );
                  }}
                />

                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-0.5">
                    <div className="flex items-center justify-between text-[10px]">
                      <span className="text-[var(--vm-text-muted)]">Blur</span>
                      <span className="font-mono-tabular text-[var(--vm-text-secondary)]">{innerShadow.blur}px</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={32}
                      aria-label="Inner Shadow Blur"
                      value={innerShadow.blur}
                      onChange={(e) =>
                        onUpdateSelected(
                          (o) => ({
                            effects: {
                              ...o.effects,
                              innerShadow: {
                                ...(o.effects.innerShadow ?? DEFAULT_INNER_SHADOW),
                                enabled: true,
                                blur: Number(e.target.value),
                              },
                            },
                          }),
                          'Inner Shadow Blur'
                        )
                      }
                      className="w-full accent-sky-500"
                    />
                  </div>
                  <div className="space-y-0.5">
                    <div className="flex items-center justify-between text-[10px]">
                      <span className="text-[var(--vm-text-muted)]">Opacity</span>
                      <span className="font-mono-tabular text-[var(--vm-text-secondary)]">{Math.round(innerShadow.opacity * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      aria-label="Inner Shadow Opacity"
                      value={Math.round(innerShadow.opacity * 100)}
                      onChange={(e) =>
                        onUpdateSelected(
                          (o) => ({
                            effects: {
                              ...o.effects,
                              innerShadow: {
                                ...(o.effects.innerShadow ?? DEFAULT_INNER_SHADOW),
                                enabled: true,
                                opacity: Number(e.target.value) / 100,
                              },
                            },
                          }),
                          'Inner Shadow Opacity'
                        )
                      }
                      className="w-full accent-sky-500"
                    />
                  </div>
                </div>
              </div>

              {/* Gaussian Blur Controls */}
              <div className="space-y-1.5 pt-2 border-t border-[var(--vm-border-subtle)]">
                <label className="flex items-center justify-between font-medium cursor-pointer">
                  <span>Gaussian Blur</span>
                  <input
                    type="checkbox"
                    checked={Boolean(obj.effects.blur?.enabled)}
                    onChange={(e) =>
                      onUpdateSelected(
                        (o) => ({
                          effects: {
                            ...o.effects,
                            blur: { enabled: e.target.checked, radius: o.effects.blur?.radius ?? 4 },
                          },
                        }),
                        'Toggle Blur'
                      )
                    }
                  />
                </label>
                {obj.effects.blur?.enabled && (
                  <div className="space-y-0.5">
                    <div className="flex items-center justify-between text-[10px]">
                      <span className="text-[var(--vm-text-muted)]">Radius</span>
                      <span className="font-mono-tabular text-[var(--vm-text-secondary)]">{obj.effects.blur.radius}px</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={24}
                      value={obj.effects.blur.radius}
                      onChange={(e) =>
                        onUpdateSelected(
                          (o) => ({ effects: { ...o.effects, blur: { enabled: true, radius: Number(e.target.value) } } }),
                          'Blur Radius'
                        )
                      }
                      className="w-full accent-sky-500"
                    />
                  </div>
                )}
              </div>

              {onApplyWarpPreset && (
                <div className="space-y-1.5 pt-2 border-t border-[var(--vm-border-subtle)]">
                  <div className="font-medium text-[var(--vm-text-secondary)]">Warp Envelope Mesh</div>
                  <div className="grid grid-cols-3 gap-1">
                    {(['arc', 'arch', 'bulge', 'flag', 'wave', 'fisheye'] as WarpPresetId[]).map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => onApplyWarpPreset(preset, 0.35)}
                        className="px-1.5 py-1 rounded-xs bg-[var(--vm-bg-panel)] border border-[var(--vm-border)] hover:border-sky-500 text-[10px] capitalize"
                      >
                        {preset}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {onApplyPathDistortEffect && (
                <div className="space-y-1.5 pt-2 border-t border-[var(--vm-border-subtle)]">
                  <div className="font-medium text-[var(--vm-text-secondary)]">Distort &amp; Stylize Path</div>
                  <div className="grid grid-cols-3 gap-1">
                    <button
                      type="button"
                      onClick={() => onApplyPathDistortEffect('zigzag', { amount: 10, detail: 4, smooth: false })}
                      className="px-1.5 py-1 rounded-xs bg-[var(--vm-bg-panel)] border border-[var(--vm-border)] hover:border-sky-500 text-[10px]"
                    >
                      Zig-Zag
                    </button>
                    <button
                      type="button"
                      onClick={() => onApplyPathDistortEffect('zigzag', { amount: 10, detail: 4, smooth: true })}
                      className="px-1.5 py-1 rounded-xs bg-[var(--vm-bg-panel)] border border-[var(--vm-border)] hover:border-sky-500 text-[10px]"
                    >
                      Smooth Wave
                    </button>
                    <button
                      type="button"
                      onClick={() => onApplyPathDistortEffect('roughen', { amount: 8, detail: 4, seed: Date.now() % 9999 })}
                      className="px-1.5 py-1 rounded-xs bg-[var(--vm-bg-panel)] border border-[var(--vm-border)] hover:border-sky-500 text-[10px]"
                    >
                      Roughen
                    </button>
                    <button
                      type="button"
                      onClick={() => onApplyPathDistortEffect('pucker', { amount: 0.38 })}
                      className="px-1.5 py-1 rounded-xs bg-[var(--vm-bg-panel)] border border-[var(--vm-border)] hover:border-sky-500 text-[10px]"
                    >
                      Pucker (-)
                    </button>
                    <button
                      type="button"
                      onClick={() => onApplyPathDistortEffect('bloat', { amount: 0.38 })}
                      className="px-1.5 py-1 rounded-xs bg-[var(--vm-bg-panel)] border border-[var(--vm-border)] hover:border-sky-500 text-[10px]"
                    >
                      Bloat (+)
                    </button>
                    <button
                      type="button"
                      onClick={() => onApplyPathDistortEffect('twist', { amount: 65, detail: 4 })}
                      className="px-1.5 py-1 rounded-xs bg-[var(--vm-bg-panel)] border border-[var(--vm-border)] hover:border-sky-500 text-[10px]"
                    >
                      Twist Swirl
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
        })()}
      </div>

      {/* Bottom Appearance Toolbar Footer (+Stroke, +Fill, fx.) */}
      <div className="h-6 px-2 border-t border-[var(--vm-border)] bg-[var(--vm-bg-app)] flex items-center justify-between shrink-0">
        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={!obj}
            onClick={() =>
              obj &&
              onUpdateSelected(
                (o) => ({
                  extraStrokes: [
                    ...(o.extraStrokes ?? []),
                    { id: nextId('xs'), stroke: createDefaultStroke({ color: '#38BDF8', width: 4 }), opacity: 0.7 },
                  ],
                }),
                'Add Secondary Stroke'
              )
            }
            title="Add New Stroke Appearance"
            className="px-1.5 py-0.5 rounded-xs text-[10px] text-[var(--vm-text-secondary)] hover:text-[var(--vm-text-primary)] hover:bg-[var(--vm-bg-elevated)] disabled:opacity-40"
          >
            + Stroke
          </button>
          <button
            type="button"
            disabled={!obj}
            onClick={() =>
              obj &&
              onUpdateSelected(
                (o) => ({
                  extraFills: [
                    ...(o.extraFills ?? []),
                    { id: nextId('xf'), fill: createDefaultFill({ color: '#38BDF8' }), opacity: 0.45 },
                  ],
                }),
                'Add Secondary Fill'
              )
            }
            title="Add New Fill Appearance"
            className="px-1.5 py-0.5 rounded-xs text-[10px] text-[var(--vm-text-secondary)] hover:text-[var(--vm-text-primary)] hover:bg-[var(--vm-bg-elevated)] disabled:opacity-40"
          >
            + Fill
          </button>
          <button
            type="button"
            disabled={!obj}
            onClick={() => setShowFx((s) => !s)}
            title="Add / Toggle Effects (Drop Shadow, Glow, Inner Shadow, Blur & Warp)"
            className="px-1.5 py-0.5 rounded-xs text-[10px] italic font-serif text-[var(--vm-text-secondary)] hover:text-sky-400 hover:bg-[var(--vm-bg-elevated)] disabled:opacity-40"
          >
            fx.
          </button>
        </div>
        {obj && ((obj.extraStrokes?.length ?? 0) + (obj.extraFills?.length ?? 0)) > 0 && (
          <span className="text-[10px] text-[var(--vm-text-muted)] font-mono-tabular">
            +{(obj.extraStrokes?.length ?? 0) + (obj.extraFills?.length ?? 0)} extra
          </span>
        )}
      </div>
    </div>
  );
};
