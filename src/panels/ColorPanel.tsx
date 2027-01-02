import React, { useEffect, useState } from 'react';
import { ArrowLeftRight, Plus } from 'lucide-react';
import {
  cmykToHex,
  ColorHarmonyScheme,
  evaluateWcagContrast,
  generateColorHarmony,
  getPrintInkCoverage,
  hexToCmyk,
  hexToHsl,
  hexToRgb,
  hslToHex,
  normalizeHex,
  parseCssColorToHex,
  rgbToHex,
} from '../engine/colorEngine';
import { nextId } from '../engine/pathEngine';
import { VectorDocument, VectorObject } from '../engine/types';
import { resolveMixedValue } from '../app/multiSelectValues';

export interface ColorPanelProps {
  selectedObjects: VectorObject[];
  onCommitDoc: (updater: (draft: VectorDocument) => void, label?: string) => void;
  onUpdateSelected: (patch: Partial<VectorObject> | ((o: VectorObject) => Partial<VectorObject>), label?: string) => void;
  defaultFillColor?: string;
  defaultStrokeColor?: string;
  defaultFillNone?: boolean;
  defaultStrokeNone?: boolean;
  activeSwatchTarget?: 'fill' | 'stroke';
  onChangeSwatchTarget?: (t: 'fill' | 'stroke') => void;
  onSwapDefaultColors?: () => void;
  onChangeDefaultFill?: (hex: string | null) => void;
  onChangeDefaultStroke?: (hex: string | null) => void;
  [extra: string]: unknown;
}

export const ColorPanel: React.FC<ColorPanelProps> = ({
  selectedObjects,
  onCommitDoc,
  onUpdateSelected,
  defaultFillColor = '#38BDF8',
  defaultStrokeColor = '#0F172A',
  defaultFillNone = false,
  defaultStrokeNone = false,
  activeSwatchTarget,
  onChangeSwatchTarget,
  onSwapDefaultColors,
  onChangeDefaultFill,
  onChangeDefaultStroke,
}) => {
  const [localTarget, setLocalTarget] = useState<'fill' | 'stroke'>('fill');
  const target = activeSwatchTarget ?? localTarget;
  const setTarget = (t: 'fill' | 'stroke') => {
    setLocalTarget(t);
    onChangeSwatchTarget?.(t);
  };
  const [mode, setMode] = useState<'RGB' | 'HSL' | 'CMYK'>('RGB');
  const [harmonyScheme, setHarmonyScheme] = useState<ColorHarmonyScheme>('analogous');
  const [pickingSpectrum, setPickingSpectrum] = useState(false);
  const obj = selectedObjects[0];
  const fillColorMixed = selectedObjects.length > 1 && resolveMixedValue(selectedObjects, (o) => normalizeHex(o.fill.color)).mixed;
  const strokeColorMixed = selectedObjects.length > 1 && resolveMixedValue(selectedObjects, (o) => normalizeHex(o.stroke.color)).mixed;
  const fillNoneMixed = selectedObjects.length > 1 && resolveMixedValue(selectedObjects, (o) => o.fill.type === 'none').mixed;
  const strokeNoneMixed = selectedObjects.length > 1 && resolveMixedValue(selectedObjects, (o) => o.stroke.type === 'none').mixed;
  const activeColorMixed = target === 'fill' ? fillColorMixed : strokeColorMixed;
  const activeNoneMixed = target === 'fill' ? fillNoneMixed : strokeNoneMixed;
  const fillHex = normalizeHex(obj?.fill.color ?? defaultFillColor);
  const strokeHex = normalizeHex(obj?.stroke.color ?? defaultStrokeColor);
  const activeHex = target === 'fill' ? fillHex : strokeHex;
  const fillNone = obj ? obj.fill.type === 'none' : defaultFillNone;
  const strokeNone = obj ? obj.stroke.type === 'none' : defaultStrokeNone;
  const isNone = target === 'fill' ? fillNone : strokeNone;
  const [hexDraft, setHexDraft] = useState(() => normalizeHex(activeHex).replace('#', ''));

  useEffect(() => {
    setHexDraft(activeColorMixed ? '' : normalizeHex(activeHex).replace('#', ''));
  }, [activeColorMixed, activeHex, target]);

  const applyHex = (hex: string) => {
    const clean = normalizeHex(hex);
    if (obj) {
      if (target === 'fill') {
        onUpdateSelected({ fill: { type: 'solid', color: clean } }, 'Fill Color');
      } else {
        onUpdateSelected(
          (o) => ({ stroke: { ...o.stroke, type: 'solid', color: clean, width: Math.max(1, o.stroke.width) } }),
          'Stroke Color'
        );
      }
    } else {
      if (target === 'fill') onChangeDefaultFill?.(clean);
      else onChangeDefaultStroke?.(clean);
    }
  };

  const applyNone = () => {
    if (obj) {
      if (target === 'fill') onUpdateSelected({ fill: { type: 'none', color: activeHex } }, 'No Fill');
      else onUpdateSelected((o) => ({ stroke: { ...o.stroke, type: 'none', width: 0 } }), 'No Stroke');
    } else {
      if (target === 'fill') onChangeDefaultFill?.(null);
      else onChangeDefaultStroke?.(null);
    }
  };

  const pickFromSpectrumEvent = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const rx = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
    const ry = Math.max(0, Math.min(1, (e.clientY - rect.top) / Math.max(1, rect.height)));
    const hue = Math.round(rx * 360);
    const lightness = Math.round(85 - ry * 70);
    applyHex(hslToHex({ h: hue, s: 92, l: lightness }));
  };

  const rgb = hexToRgb(activeHex);
  const hsl = hexToHsl(activeHex);
  const cmyk = hexToCmyk(activeHex);

  return (
    <div className="p-2.5 space-y-2 text-xs">
      {(activeColorMixed || activeNoneMixed) && (
        <div className="px-2 py-0.5 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] text-[10px] text-[var(--vm-text-secondary)] flex items-center justify-between">
          <span>Mixed {target} across {selectedObjects.length} objects</span>
          <span className="font-mono text-[var(--vm-text-muted)]">Mixed</span>
        </div>
      )}
      {/* Top Row: Classic Fill/Stroke overlapping switcher + Mode Tabs + None/Black/White chips */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="relative w-8 h-8 shrink-0">
            <button
              type="button"
              onClick={() => setTarget('stroke')}
              title="Edit Stroke Color"
              className={`absolute bottom-0 right-0 w-5 h-5 rounded-[1px] border cursor-pointer bg-[var(--vm-bg-panel)] ${
                target === 'stroke' ? 'border-sky-400 z-10' : 'border-[var(--vm-border)] z-0'
              }`}
              style={{ borderWidth: strokeNone ? '2px' : '4px', borderColor: target === 'stroke' ? '#38BDF8' : strokeHex }}
            />
            <button
              type="button"
              onClick={() => setTarget('fill')}
              title="Edit Fill Color"
              className={`absolute top-0 left-0 w-5 h-5 rounded-[1px] border cursor-pointer ${
                target === 'fill' ? 'ring-1 ring-sky-400 border-white z-20' : 'border-[var(--vm-border)] z-10'
              }`}
              style={{ backgroundColor: fillNone ? '#ffffff' : fillHex }}
            />
          </div>

          <button
            type="button"
            onClick={() => {
              if (!obj) {
                onSwapDefaultColors?.();
                return;
              }
              onUpdateSelected(
                (o) => ({
                  fill: { type: o.stroke.type, color: o.stroke.color, gradientId: o.stroke.gradientId },
                  stroke: {
                    ...o.stroke,
                    type: o.fill.type === 'mesh' || o.fill.type === 'pattern' ? 'solid' : o.fill.type,
                    color: o.fill.color,
                    gradientId: o.fill.type === 'gradient' ? o.fill.gradientId : undefined,
                    width: Math.max(1, o.stroke.width),
                  },
                }),
                'Swap Fill & Stroke'
              );
            }}
            title="Swap Fill & Stroke"
            className="p-1 rounded-xs bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] hover:border-sky-500"
          >
            <ArrowLeftRight className="w-3 h-3" />
          </button>
        </div>

        <div className="flex items-center gap-1">
          {(['RGB', 'HSL', 'CMYK'] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMode(m)}
              className={`px-1.5 py-0.5 rounded-xs text-[10px] font-semibold ${
                mode === m ? 'bg-sky-500/20 text-sky-300 border border-sky-500/40' : 'text-[var(--vm-text-muted)] hover:text-[var(--vm-text-primary)]'
              }`}
            >
              {m}
            </button>
          ))}
        </div>
      </div>

      {/* Gradient-Tinted Channel Sliders with Numerical Input Boxes */}
      {mode === 'RGB' && (
        <div className="space-y-1.5">
          {(
            [
              [
                'R',
                rgb.r,
                `linear-gradient(to right, rgb(0,${rgb.g},${rgb.b}), rgb(255,${rgb.g},${rgb.b}))`,
                (v: number) => applyHex(rgbToHex({ ...rgb, r: Math.max(0, Math.min(255, v)) })),
              ],
              [
                'G',
                rgb.g,
                `linear-gradient(to right, rgb(${rgb.r},0,${rgb.b}), rgb(${rgb.r},255,${rgb.b}))`,
                (v: number) => applyHex(rgbToHex({ ...rgb, g: Math.max(0, Math.min(255, v)) })),
              ],
              [
                'B',
                rgb.b,
                `linear-gradient(to right, rgb(${rgb.r},${rgb.g},0), rgb(${rgb.r},${rgb.g},255))`,
                (v: number) => applyHex(rgbToHex({ ...rgb, b: Math.max(0, Math.min(255, v)) })),
              ],
            ] as Array<[string, number, string, (v: number) => void]>
          ).map(([lbl, val, grad, fn]) => (
            <div key={lbl} className="flex items-center gap-1.5">
              <span className="w-3 font-mono-tabular text-[11px] text-[var(--vm-text-secondary)]">{lbl}</span>
              <input
                type="range"
                min={0}
                max={255}
                value={val}
                onChange={(e) => fn(Number(e.target.value))}
                className="flex-1 vm-color-slider"
                style={{ background: grad }}
              />
              <input
                type="number"
                min={0}
                max={255}
                value={val}
                onChange={(e) => fn(Number(e.target.value) || 0)}
                className="w-11 px-1 py-0.5 rounded-xs bg-[var(--vm-bg-app)] border border-[var(--vm-border)] text-right font-mono-tabular text-[11px]"
              />
            </div>
          ))}
        </div>
      )}

      {mode === 'HSL' && (
        <div className="space-y-1.5">
          {(
            [
              [
                'H',
                hsl.h,
                360,
                'linear-gradient(to right, #FF0000 0%, #FFFF00 17%, #00FF00 33%, #00FFFF 50%, #0000FF 67%, #FF00FF 83%, #FF0000 100%)',
                (v: number) => applyHex(hslToHex({ ...hsl, h: Math.max(0, Math.min(360, v)) })),
              ],
              [
                'S',
                hsl.s,
                100,
                `linear-gradient(to right, hsl(${hsl.h},0%,${hsl.l}%), hsl(${hsl.h},100%,${hsl.l}%))`,
                (v: number) => applyHex(hslToHex({ ...hsl, s: Math.max(0, Math.min(100, v)) })),
              ],
              [
                'L',
                hsl.l,
                100,
                `linear-gradient(to right, #000000, hsl(${hsl.h},${hsl.s}%,50%), #FFFFFF)`,
                (v: number) => applyHex(hslToHex({ ...hsl, l: Math.max(0, Math.min(100, v)) })),
              ],
            ] as Array<[string, number, number, string, (v: number) => void]>
          ).map(([lbl, val, max, grad, fn]) => (
            <div key={lbl} className="flex items-center gap-1.5">
              <span className="w-3 font-mono-tabular text-[11px] text-[var(--vm-text-secondary)]">{lbl}</span>
              <input
                type="range"
                min={0}
                max={max}
                value={val}
                onChange={(e) => fn(Number(e.target.value))}
                className="flex-1 vm-color-slider"
                style={{ background: grad }}
              />
              <input
                type="number"
                min={0}
                max={max}
                value={val}
                onChange={(e) => fn(Number(e.target.value) || 0)}
                className="w-11 px-1 py-0.5 rounded-xs bg-[var(--vm-bg-app)] border border-[var(--vm-border)] text-right font-mono-tabular text-[11px]"
              />
            </div>
          ))}
        </div>
      )}

      {mode === 'CMYK' && (
        <div className="space-y-1.5">
          {(
            [
              ['C', cmyk.c, 'linear-gradient(to right, #FFFFFF, #00B4D8)', (v: number) => applyHex(cmykToHex({ ...cmyk, c: Math.max(0, Math.min(100, v)) }))],
              ['M', cmyk.m, 'linear-gradient(to right, #FFFFFF, #EC4899)', (v: number) => applyHex(cmykToHex({ ...cmyk, m: Math.max(0, Math.min(100, v)) }))],
              ['Y', cmyk.y, 'linear-gradient(to right, #FFFFFF, #FACC15)', (v: number) => applyHex(cmykToHex({ ...cmyk, y: Math.max(0, Math.min(100, v)) }))],
              ['K', cmyk.k, 'linear-gradient(to right, #FFFFFF, #111827)', (v: number) => applyHex(cmykToHex({ ...cmyk, k: Math.max(0, Math.min(100, v)) }))],
            ] as Array<[string, number, string, (v: number) => void]>
          ).map(([lbl, val, grad, fn]) => (
            <div key={lbl} className="flex items-center gap-1.5">
              <span className="w-3 font-mono-tabular text-[11px] text-[var(--vm-text-secondary)]">{lbl}</span>
              <input
                type="range"
                min={0}
                max={100}
                value={val}
                onChange={(e) => fn(Number(e.target.value))}
                className="flex-1 vm-color-slider"
                style={{ background: grad }}
              />
              <input
                type="number"
                min={0}
                max={100}
                value={val}
                onChange={(e) => fn(Number(e.target.value) || 0)}
                className="w-11 px-1 py-0.5 rounded-xs bg-[var(--vm-bg-app)] border border-[var(--vm-border)] text-right font-mono-tabular text-[11px]"
              />
            </div>
          ))}
        </div>
      )}

      {/* None / Black / White chips + #HEX Input Row */}
      <div className="flex items-center justify-between gap-2 pt-0.5">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={applyNone}
            title="None"
            className={`w-4 h-4 rounded-[1px] border border-[var(--vm-border)] bg-white relative overflow-hidden ${
              isNone ? 'ring-1 ring-sky-500' : ''
            }`}
          >
            <span className="absolute inset-0 bg-[linear-gradient(to_top_right,transparent_44%,#EF4444_47%,#EF4444_53%,transparent_56%)]" />
          </button>
          <button
            type="button"
            onClick={() => applyHex('#000000')}
            title="Pure Black (#000000)"
            className="w-4 h-4 rounded-[1px] border border-[var(--vm-border)] bg-black"
          />
          <button
            type="button"
            onClick={() => applyHex('#FFFFFF')}
            title="Pure White (#FFFFFF)"
            className="w-4 h-4 rounded-[1px] border border-[var(--vm-border)] bg-white"
          />
          <input
            type="color"
            value={normalizeHex(activeHex)}
            onChange={(e) => applyHex(e.target.value)}
            title="Native Color Picker"
            className="w-5 h-4 rounded-[1px] border border-[var(--vm-border)] bg-transparent cursor-pointer"
          />
        </div>

        <div className="flex items-center rounded-xs bg-[var(--vm-bg-app)] border border-[var(--vm-border)] px-1.5 py-0.5 w-24">
          <span className="text-[var(--vm-text-muted)] mr-1 font-mono-tabular text-[10px]">#</span>
          <input
            type="text"
            value={hexDraft}
            placeholder={activeColorMixed ? 'Mixed' : undefined}
            onChange={(e) => {
              const cleaned = e.target.value.replace(/[^0-9a-fA-F]/g, '').slice(0, 6);
              setHexDraft(cleaned);
              if (cleaned.length === 6) applyHex(`#${cleaned}`);
            }}
            onBlur={() => {
              if (hexDraft.length === 3) {
                const expanded = hexDraft
                  .split('')
                  .map((c) => `${c}${c}`)
                  .join('');
                applyHex(`#${expanded}`);
                setHexDraft(expanded);
              } else if (hexDraft.length === 6) {
                applyHex(`#${hexDraft}`);
              } else if (activeColorMixed) {
                setHexDraft('');
              } else {
                setHexDraft(normalizeHex(activeHex).replace('#', ''));
              }
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                (e.currentTarget as HTMLInputElement).blur();
              }
            }}
            className="w-full bg-transparent font-mono-tabular uppercase focus:outline-none text-[11px]"
          />
        </div>
      </div>

      {/* Interactive Rainbow HSB Color Spectrum Bar */}
      <div
        role="slider"
        aria-label="Color Spectrum"
        aria-valuenow={hsl.h}
        tabIndex={0}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          setPickingSpectrum(true);
          pickFromSpectrumEvent(e);
        }}
        onPointerMove={(e) => {
          if (pickingSpectrum) pickFromSpectrumEvent(e);
        }}
        onPointerUp={() => setPickingSpectrum(false)}
        onPointerCancel={() => setPickingSpectrum(false)}
        className="h-9 w-full rounded-[2px] border border-[var(--vm-border)] cursor-crosshair relative overflow-hidden"
        style={{
          background:
            'linear-gradient(to bottom, rgba(255,255,255,0.75) 0%, rgba(255,255,255,0) 45%, rgba(0,0,0,0) 55%, rgba(0,0,0,0.85) 100%), linear-gradient(to right, #FF0000 0%, #FFFF00 17%, #00FF00 33%, #00FFFF 50%, #0000FF 67%, #FF00FF 83%, #FF0000 100%)',
        }}
      />

      {/* Color Harmony Generator + WCAG 2.1 Contrast & Print Ink (TAC) */}
      {(() => {
        const harmonyColors = generateColorHarmony(activeHex, harmonyScheme);
        const contrastRefBg = target === 'fill' ? (strokeNone ? '#FFFFFF' : strokeHex) : (fillNone ? '#FFFFFF' : fillHex);
        const wcag = evaluateWcagContrast(activeHex, contrastRefBg);
        const ink = getPrintInkCoverage(activeHex);
        return (
          <div className="pt-2 border-t border-[var(--vm-border-subtle)] space-y-2">
            <div className="flex items-center justify-between gap-1.5">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--vm-text-muted)]">
                Color Harmony
              </span>
              <div className="flex items-center gap-1">
                <select
                  aria-label="Color Harmony Scheme"
                  value={harmonyScheme}
                  onChange={(e) => setHarmonyScheme(e.target.value as ColorHarmonyScheme)}
                  className="px-1.5 py-0.5 rounded-xs bg-[var(--vm-bg-app)] border border-[var(--vm-border)] text-[10px]"
                >
                  <option value="analogous">Analogous</option>
                  <option value="complementary">Complementary</option>
                  <option value="triadic">Triadic</option>
                  <option value="split-complementary">Split-Comp</option>
                  <option value="tetradic">Tetradic</option>
                  <option value="monochromatic">Tints &amp; Shades</option>
                </select>
                <button
                  type="button"
                  onClick={() =>
                    onCommitDoc((d) => {
                      for (const hex of harmonyColors) {
                        if (!d.swatches.some((s) => s.color.toUpperCase() === hex.toUpperCase())) {
                          d.swatches.push({ id: nextId('sw'), name: `${harmonyScheme} ${hex}`, color: hex, custom: true });
                        }
                      }
                    }, `Save ${harmonyScheme} Harmony`)
                  }
                  title="Add Harmony Colors to Swatches"
                  className="px-1.5 py-0.5 rounded-xs bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] hover:border-sky-500 text-[10px]"
                >
                  +Swatches
                </button>
              </div>
            </div>

            <div className="grid grid-cols-5 gap-1">
              {harmonyColors.map((hex, idx) => (
                <button
                  key={`${hex}_${idx}`}
                  type="button"
                  onClick={() => applyHex(hex)}
                  title={`Apply ${hex} to ${target}`}
                  className="h-5 rounded-[2px] border border-white/15 hover:scale-[1.04] transition-transform relative"
                  style={{ backgroundColor: hex }}
                >
                  {hex.toUpperCase() === activeHex.toUpperCase() && (
                    <span className="absolute inset-x-1 bottom-0.5 h-0.5 bg-white/90" />
                  )}
                </button>
              ))}
            </div>

            <div className="flex items-center justify-between gap-2 text-[10px] pt-0.5">
              <div className="flex items-center gap-1.5 text-[var(--vm-text-secondary)]">
                <span className="text-[var(--vm-text-muted)]">Contrast:</span>
                <span className="font-mono-tabular font-semibold text-[var(--vm-text-primary)]">{wcag.ratio}:1</span>
                <span
                  className={`font-mono-tabular font-semibold ${
                    wcag.aaaNormal
                      ? 'text-emerald-400'
                      : wcag.aaNormal
                        ? 'text-sky-400'
                        : wcag.aaLarge
                          ? 'text-amber-400'
                          : 'text-rose-400'
                  }`}
                >
                  {wcag.grade}
                </span>
              </div>
              <div
                className={`font-mono-tabular ${ink.exceedsTacLimit ? 'text-amber-400 font-semibold' : 'text-[var(--vm-text-muted)]'}`}
                title="CMYK Total Area Coverage (recommended <= 300% for offset print)"
              >
                TAC {ink.totalInkPct}%{ink.exceedsTacLimit ? '!' : ''}
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};
