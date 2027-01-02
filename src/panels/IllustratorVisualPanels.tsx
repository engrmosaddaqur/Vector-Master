import React, { useMemo, useState } from 'react';
import { Wand2 } from 'lucide-react';
import {
  ColorHarmonyScheme,
  generateColorHarmony,
  generateTintShadeRamp,
  normalizeHex,
} from '../engine/colorEngine';
import { ImageTraceMode, traceImageObjectToVectors } from '../engine/imageTraceEngine';
import { nextId } from '../engine/pathEngine';
import { DEFAULT_MAGIC_WAND_SETTINGS, selectMatchingMagicWandObjects } from '../engine/studioPanelsEngine';
import { LiveAppearanceEffect, MagicWandSettings } from '../engine/types';
import { IllustratorPanelProps } from './IllustratorPanelTypes';

/* -------------------------------------------------------------------------- */
/* 1. 3D and Materials Panel                                                  */
/* -------------------------------------------------------------------------- */
export const ThreeDMaterialsPanel: React.FC<IllustratorPanelProps> = ({
  selectedObjects,
  onUpdateSelected,
  onStatus,
}) => {
  const [tab, setTab] = useState<'object' | 'materials' | 'lighting'>('object');
  const [depth, setDepth] = useState(28);
  const [bevel, setBevel] = useState(4);
  const [angleDeg, setAngleDeg] = useState(35);
  const [pitchDeg, setPitchDeg] = useState(22);
  const [shadeIntensity, setShadeIntensity] = useState(0.55);
  const [volume, setVolume] = useState(0.7);
  const [bothSides, setBothSides] = useState(false);

  const obj = selectedObjects[0];
  const existing3d = obj?.liveEffects?.find(
    (fx) => fx.type === '3d-extrude' || fx.type === '3d-revolve' || fx.type === '3d-inflate'
  );

  const apply3d = (mode: '3d-extrude' | '3d-revolve' | '3d-inflate') => {
    if (!obj) return;
    onUpdateSelected((item) => {
      const rest = (item.liveEffects ?? []).filter(
        (fx) => fx.type !== '3d-extrude' && fx.type !== '3d-revolve' && fx.type !== '3d-inflate'
      );
      let nextFx: LiveAppearanceEffect;
      if (mode === '3d-revolve') {
        nextFx = {
          id: nextId('fx3d'),
          enabled: true,
          type: '3d-revolve',
          angleDeg: 360,
          axisOffset: 0,
          segments: 16,
          shadeIntensity,
        };
      } else if (mode === '3d-inflate') {
        nextFx = {
          id: nextId('fx3d'),
          enabled: true,
          type: '3d-inflate',
          depth,
          volume,
          angleDeg,
          shadeIntensity,
          bothSides,
        };
      } else {
        nextFx = {
          id: nextId('fx3d'),
          enabled: true,
          type: '3d-extrude',
          depth,
          bevel,
          angleDeg,
          pitchDeg,
          shadeIntensity,
        };
      }
      return { liveEffects: [...rest, nextFx] };
    }, `Apply ${mode}`);
    onStatus?.(`Applied ${mode.replace('3d-', '3D ')} effect`);
  };

  const clear3d = () => {
    onUpdateSelected(
      (item) => ({
        liveEffects: (item.liveEffects ?? []).filter(
          (fx) => fx.type !== '3d-extrude' && fx.type !== '3d-revolve' && fx.type !== '3d-inflate'
        ),
      }),
      'Clear 3D Effect'
    );
  };

  return (
    <div className="p-2.5 space-y-2.5 text-xs">
      <div className="grid grid-cols-3 gap-0.5 p-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)]">
        {(['object', 'materials', 'lighting'] as const).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={`py-1 rounded-xs capitalize text-[10px] font-medium ${
              tab === t ? 'bg-sky-600 text-white' : 'text-[var(--vm-text-secondary)] hover:text-[var(--vm-text-primary)]'
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      {!obj && (
        <div className="p-2 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] text-[11px] text-[var(--vm-text-muted)]">
          Select a shape, path, or text object to apply 3D Extrude, Revolve, or Inflate.
        </div>
      )}

      {tab === 'object' && (
        <div className="space-y-2">
          <div className="grid grid-cols-3 gap-1">
            {([
              ['3d-extrude', 'Extrude'],
              ['3d-revolve', 'Revolve'],
              ['3d-inflate', 'Inflate'],
            ] as const).map(([id, label]) => (
              <button
                key={id}
                type="button"
                disabled={!obj}
                onClick={() => apply3d(id)}
                className={`py-1.5 px-1 rounded border text-[10px] font-medium disabled:opacity-40 ${
                  existing3d?.type === id
                    ? 'bg-sky-600/20 border-sky-500 text-sky-300'
                    : 'bg-[var(--vm-bg-elevated)] border-[var(--vm-border)] hover:border-sky-500'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <label className="block space-y-0.5">
            <div className="flex justify-between text-[10px] text-[var(--vm-text-secondary)]">
              <span>Depth</span>
              <span className="font-mono-tabular">{depth}px</span>
            </div>
            <input type="range" min={4} max={120} value={depth} onChange={(e) => setDepth(Number(e.target.value))} className="w-full" />
          </label>
          <label className="block space-y-0.5">
            <div className="flex justify-between text-[10px] text-[var(--vm-text-secondary)]">
              <span>Bevel / Taper</span>
              <span className="font-mono-tabular">{bevel}px</span>
            </div>
            <input type="range" min={0} max={24} value={bevel} onChange={(e) => setBevel(Number(e.target.value))} className="w-full" />
          </label>
          <label className="block space-y-0.5">
            <div className="flex justify-between text-[10px] text-[var(--vm-text-secondary)]">
              <span>Rotation X (Angle)</span>
              <span className="font-mono-tabular">{angleDeg}°</span>
            </div>
            <input type="range" min={-180} max={180} value={angleDeg} onChange={(e) => setAngleDeg(Number(e.target.value))} className="w-full" />
          </label>
          <label className="block space-y-0.5">
            <div className="flex justify-between text-[10px] text-[var(--vm-text-secondary)]">
              <span>Rotation Y (Pitch)</span>
              <span className="font-mono-tabular">{pitchDeg}°</span>
            </div>
            <input type="range" min={-80} max={80} value={pitchDeg} onChange={(e) => setPitchDeg(Number(e.target.value))} className="w-full" />
          </label>
          <label className="flex items-center justify-between text-[10px] text-[var(--vm-text-secondary)]">
            <span>Inflate Both Sides</span>
            <input type="checkbox" checked={bothSides} onChange={(e) => setBothSides(e.target.checked)} />
          </label>
          {existing3d && (
            <button
              type="button"
              onClick={clear3d}
              className="w-full py-1 rounded bg-rose-600/20 border border-rose-500/40 text-rose-300 text-[10px]"
            >
              Remove 3D Effect
            </button>
          )}
        </div>
      )}

      {tab === 'materials' && (
        <div className="space-y-2">
          <div className="text-[10px] text-[var(--vm-text-muted)]">Surface Finish Presets</div>
          <div className="grid grid-cols-2 gap-1.5">
            {[
              ['Matte Clay', 0.35, 0.3],
              ['Satin Plastic', 0.6, 0.65],
              ['Brushed Metal', 0.85, 0.8],
              ['Soft Inflatable', 0.45, 1.0],
            ].map(([name, shade, vol]) => (
              <button
                key={String(name)}
                type="button"
                disabled={!obj}
                onClick={() => {
                  setShadeIntensity(Number(shade));
                  setVolume(Number(vol));
                  apply3d(existing3d?.type === '3d-revolve' ? '3d-revolve' : existing3d?.type === '3d-inflate' ? '3d-inflate' : '3d-extrude');
                }}
                className="p-2 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] hover:border-sky-500 text-left text-[10px] disabled:opacity-40"
              >
                <div className="font-medium">{name}</div>
                <div className="text-[9px] text-[var(--vm-text-muted)] font-mono-tabular">Shade {Math.round(Number(shade) * 100)}%</div>
              </button>
            ))}
          </div>
          <label className="block space-y-0.5">
            <div className="flex justify-between text-[10px] text-[var(--vm-text-secondary)]">
              <span>Inflate Volume</span>
              <span className="font-mono-tabular">{Math.round(volume * 100)}%</span>
            </div>
            <input type="range" min={0.1} max={1} step={0.05} value={volume} onChange={(e) => setVolume(Number(e.target.value))} className="w-full" />
          </label>
        </div>
      )}

      {tab === 'lighting' && (
        <div className="space-y-2">
          <label className="block space-y-0.5">
            <div className="flex justify-between text-[10px] text-[var(--vm-text-secondary)]">
              <span>Shade Intensity</span>
              <span className="font-mono-tabular">{Math.round(shadeIntensity * 100)}%</span>
            </div>
            <input
              type="range"
              min={0.1}
              max={1}
              step={0.05}
              value={shadeIntensity}
              onChange={(e) => setShadeIntensity(Number(e.target.value))}
              className="w-full"
            />
          </label>
          <button
            type="button"
            disabled={!obj}
            onClick={() =>
              onUpdateSelected(
                (item) => ({
                  effects: {
                    ...item.effects,
                    dropShadow: {
                      enabled: !(item.effects?.dropShadow?.enabled ?? false),
                      dx: 12,
                      dy: 16,
                      blur: 18,
                      color: '#000000',
                      opacity: 0.32,
                    },
                  },
                }),
                'Toggle 3D Shadow'
              )
            }
            className="w-full py-1.5 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] hover:border-sky-500 text-[11px] disabled:opacity-40"
          >
            Toggle Cast Shadow
          </button>
          <button
            type="button"
            disabled={!obj}
            onClick={() => apply3d(existing3d?.type === '3d-revolve' ? '3d-revolve' : existing3d?.type === '3d-inflate' ? '3d-inflate' : '3d-extrude')}
            className="w-full py-1.5 rounded bg-sky-600 hover:bg-sky-500 text-white text-[11px] font-medium disabled:opacity-40"
          >
            Render 3D Update
          </button>
        </div>
      )}
    </div>
  );
};



/* -------------------------------------------------------------------------- */
/* 4. Color Guide Panel                                                       */
/* -------------------------------------------------------------------------- */
export const ColorGuidePanel: React.FC<IllustratorPanelProps> = ({
  selectedObjects,
  onUpdateSelected,
  onCommitDoc,
  onStatus,
}) => {
  const [scheme, setScheme] = useState<ColorHarmonyScheme>('complementary');
  const [manualBase, setManualBase] = useState('#0EA5E9');
  const selColor = selectedObjects[0]?.fill.type === 'solid' ? normalizeHex(selectedObjects[0].fill.color) : manualBase;
  const harmony = useMemo(() => generateColorHarmony(selColor, scheme), [selColor, scheme]);

  return (
    <div className="p-2.5 space-y-2.5 text-xs">
      <div className="flex items-center gap-1.5">
        <input
          type="color"
          value={selColor}
          onChange={(e) => setManualBase(e.target.value)}
          className="w-7 h-7 rounded bg-transparent border border-[var(--vm-border)] cursor-pointer shrink-0"
          title="Set Base Color"
        />
        <select
          value={scheme}
          onChange={(e) => setScheme(e.target.value as ColorHarmonyScheme)}
          className="flex-1 min-w-0 px-2 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] text-[11px]"
        >
          <option value="complementary">Complementary</option>
          <option value="analogous">Analogous</option>
          <option value="triadic">Triadic</option>
          <option value="split-complementary">Split-Complementary</option>
          <option value="tetradic">Compound / Tetradic</option>
          <option value="monochromatic">Monochromatic</option>
        </select>
      </div>

      <div className="space-y-1.5">
        {harmony.map((hex) => {
          const ramp = generateTintShadeRamp(hex, 5);
          return (
            <div key={hex} className="grid grid-cols-5 gap-1">
              {ramp.map((c, idx) => (
                <button
                  key={`${hex}_${idx}`}
                  type="button"
                  title={`Apply ${c}`}
                  onClick={() => {
                    if (selectedObjects.length > 0) {
                      onUpdateSelected((o) => ({ fill: { ...o.fill, type: 'solid', color: c } }), `Color Guide ${c}`);
                    } else {
                      setManualBase(c);
                    }
                  }}
                  style={{ backgroundColor: c }}
                  className="h-6 rounded-xs border border-black/25 hover:scale-105 transition-transform"
                />
              ))}
            </div>
          );
        })}
      </div>

      <button
        type="button"
        onClick={() => {
          onCommitDoc((d) => {
            harmony.forEach((c, idx) => {
              if (!d.swatches.some((s) => s.color.toLowerCase() === c.toLowerCase())) {
                d.swatches.push({ id: nextId('sw'), name: `${scheme} ${idx + 1}`, color: c, custom: true });
              }
            });
          }, `Save ${scheme} Group`);
          onStatus?.(`Saved ${harmony.length} harmony swatches`);
        }}
        className="w-full py-1.5 rounded bg-sky-600 hover:bg-sky-500 text-white text-[11px] font-medium"
      >
        Save Color Group to Swatches
      </button>
    </div>
  );
};



/* -------------------------------------------------------------------------- */
/* 9. Image Trace Panel                                                       */
/* -------------------------------------------------------------------------- */
export const ImageTracePanel: React.FC<IllustratorPanelProps> = ({
  doc,
  selectedObjects,
  onAddObjects,
  onStatus,
}) => {
  const [mode, setMode] = useState<ImageTraceMode>('bw-logo');
  const [threshold, setThreshold] = useState(128);
  const [colors, setColors] = useState(6);
  const [noise, setNoise] = useState(10);
  const [busy, setBusy] = useState(false);

  const imgObj = selectedObjects.find((o) => o.type === 'image');

  const runTrace = async () => {
    if (!imgObj) return;
    setBusy(true);
    try {
      const traced = await traceImageObjectToVectors(imgObj, doc.activeLayerId, {
        mode,
        threshold,
        colorCount: colors,
        simplifyEpsilon: Math.max(0.5, noise / 8),
      });
      if (traced.length > 0) {
        onAddObjects(traced, true, `Image Trace (${mode})`);
        onStatus?.(`Image Trace created ${traced.length} vector path(s)`);
      } else {
        onStatus?.('No contours detected — try adjusting Threshold');
      }
    } catch (err) {
      onStatus?.(err instanceof Error ? err.message : 'Image Trace failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="p-2.5 space-y-2.5 text-xs">
      {!imgObj && (
        <div className="p-2 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] text-[11px] text-[var(--vm-text-muted)]">
          Import and select a raster image (PNG/JPG/WebP) to trace it into editable vector paths.
        </div>
      )}

      <div className="space-y-1">
        <span className="text-[10px] text-[var(--vm-text-secondary)]">Preset / Mode</span>
        <div className="grid grid-cols-3 gap-1">
          {([
            ['bw-logo', 'B&W Logo'],
            ['color-6', 'Color'],
            ['line-art', 'Line Art'],
          ] as const).map(([m, label]) => (
            <button
              key={m}
              type="button"
              onClick={() => setMode(m)}
              className={`py-1 rounded border text-[10px] font-medium ${
                mode === m ? 'bg-sky-600/20 border-sky-500 text-sky-300' : 'bg-[var(--vm-bg-elevated)] border-[var(--vm-border)]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {mode === 'bw-logo' && (
        <label className="block space-y-0.5">
          <div className="flex justify-between text-[10px]">
            <span>Threshold</span>
            <span className="font-mono-tabular">{threshold}</span>
          </div>
          <input type="range" min={1} max={254} value={threshold} onChange={(e) => setThreshold(Number(e.target.value))} className="w-full" />
        </label>
      )}
      {mode === 'color-6' && (
        <label className="block space-y-0.5">
          <div className="flex justify-between text-[10px]">
            <span>Palette Colors</span>
            <span className="font-mono-tabular">{colors}</span>
          </div>
          <input type="range" min={2} max={16} value={colors} onChange={(e) => setColors(Number(e.target.value))} className="w-full" />
        </label>
      )}
      <label className="block space-y-0.5">
        <div className="flex justify-between text-[10px]">
          <span>Noise Filter (Min Area)</span>
          <span className="font-mono-tabular">{noise}px²</span>
        </div>
        <input type="range" min={2} max={80} value={noise} onChange={(e) => setNoise(Number(e.target.value))} className="w-full" />
      </label>

      <button
        type="button"
        disabled={!imgObj || busy}
        onClick={() => void runTrace()}
        className="w-full py-1.5 rounded bg-sky-600 hover:bg-sky-500 text-white text-[11px] font-medium disabled:opacity-40"
      >
        {busy ? 'Tracing...' : 'Trace & Expand to Vector'}
      </button>
    </div>
  );
};



/* -------------------------------------------------------------------------- */
/* 12. Magic Wand Panel                                                       */
/* -------------------------------------------------------------------------- */
export const MagicWandPanel: React.FC<IllustratorPanelProps> = ({
  doc,
  selectedObjects,
  setSelectedIds,
  view,
  setView,
  onStatus,
}) => {
  const opts: MagicWandSettings = view?.magicWandOptions ?? DEFAULT_MAGIC_WAND_SETTINGS;
  const updateOpts = (patch: Partial<MagicWandSettings>) => {
    setView?.((v) => ({ ...v, magicWandOptions: { ...opts, ...patch } }));
  };

  return (
    <div className="p-2.5 space-y-2 text-xs">
      {([
        ['matchFillColor', 'Fill Color', 'fillTolerance', 100],
        ['matchStrokeColor', 'Stroke Color', 'strokeTolerance', 100],
        ['matchStrokeWeight', 'Stroke Weight', 'strokeWeightTolerance', 30],
        ['matchOpacity', 'Opacity', 'opacityTolerance', 100],
      ] as const).map(([flag, label, tolKey, max]) => (
        <div key={flag} className="space-y-0.5 pb-1.5 border-b border-[var(--vm-border-subtle)]">
          <div className="flex items-center justify-between">
            <label className="flex items-center gap-1.5 cursor-pointer text-[11px]">
              <input type="checkbox" checked={opts[flag]} onChange={(e) => updateOpts({ [flag]: e.target.checked })} />
              <span>{label}</span>
            </label>
            <span className="font-mono-tabular text-[10px] text-[var(--vm-text-muted)]">±{opts[tolKey]}</span>
          </div>
          <input
            type="range"
            min={0}
            max={max}
            disabled={!opts[flag]}
            value={opts[tolKey]}
            onChange={(e) => updateOpts({ [tolKey]: Number(e.target.value) })}
            className="w-full disabled:opacity-35"
          />
        </div>
      ))}
      <label className="flex items-center justify-between text-[11px] cursor-pointer">
        <span>Blending Mode</span>
        <input type="checkbox" checked={opts.matchBlendMode} onChange={(e) => updateOpts({ matchBlendMode: e.target.checked })} />
      </label>

      <button
        type="button"
        disabled={selectedObjects.length === 0}
        onClick={() => {
          const ref = selectedObjects[0];
          if (!ref) return;
          const ids = selectMatchingMagicWandObjects(doc, ref, opts);
          setSelectedIds(ids);
          onStatus?.(`Magic Wand selected ${ids.length} matching object(s)`);
        }}
        className="w-full py-1.5 rounded bg-sky-600 hover:bg-sky-500 text-white text-[11px] font-medium disabled:opacity-40 flex items-center justify-center gap-1"
      >
        <Wand2 className="w-3 h-3" /> Select Matching
      </button>
    </div>
  );
};

