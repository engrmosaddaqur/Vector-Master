import React from 'react';
import { formatMixedNumeric, resolveMixedValue } from '../app/multiSelectValues';
import { VECTOR_BRUSH_PRESETS } from '../engine/brushEngine';
import { WIDTH_PROFILE_PRESETS } from '../engine/pathEngine';
import type { StrokeAlignMode, VectorObject } from '../engine/types';
import { STROKE_PRESETS } from '../presets/presetsData';

export interface StrokePanelProps {
  selectedObjects: VectorObject[];
  onUpdateSelected: (
    patch: Partial<VectorObject> | ((o: VectorObject) => Partial<VectorObject>),
    label?: string
  ) => void;
  onOutlineStroke?: () => void;
  [extra: string]: unknown;
}

export const StrokePanel: React.FC<StrokePanelProps> = ({
  selectedObjects,
  onUpdateSelected,
  onOutlineStroke,
}) => {
  const obj = selectedObjects[0];
  if (!obj) {
    return (
      <div className="p-3 text-xs text-[var(--vm-text-muted)]">
        Select an object to configure stroke settings.
      </div>
    );
  }
  const strokeWidthMixed = formatMixedNumeric(selectedObjects, (o) => o.stroke.width, '', 1) === 'Mixed';
  const strokeAlignMixed = resolveMixedValue(selectedObjects, (o) => o.stroke.align ?? 'center');

  return (
    <div className="p-3 space-y-3 text-xs">
      <label className="flex items-center justify-between gap-2">
        <span className="text-[var(--vm-text-secondary)]">Stroke Weight</span>
        <input
          type="number"
          min={0}
          max={100}
          value={strokeWidthMixed ? '' : obj.stroke.width}
          placeholder={strokeWidthMixed ? 'Mixed' : undefined}
          onChange={(e) => {
            if (e.target.value === '') return;
            const w = Math.max(0, Number(e.target.value) || 0);
            onUpdateSelected(
              (o) => ({ stroke: { ...o.stroke, type: w === 0 ? 'none' : 'solid', width: w } }),
              'Stroke Weight'
            );
          }}
          className="w-16 px-2 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] text-right font-mono-tabular placeholder:text-[var(--vm-text-muted)]"
        />
      </label>

      <div className="space-y-1">
        <div className="flex items-center justify-between">
          <span className="text-[var(--vm-text-secondary)]">Align Stroke</span>
          {strokeAlignMixed.mixed && <span className="text-[10px] text-[var(--vm-text-muted)]">Mixed</span>}
        </div>
        <div className="grid grid-cols-3 gap-1">
          {(['center', 'inside', 'outside'] as StrokeAlignMode[]).map((align) => {
            const active = !strokeAlignMixed.mixed && strokeAlignMixed.value === align;
            return (
              <button
                key={align}
                type="button"
                onClick={() =>
                  onUpdateSelected((o) => ({ stroke: { ...o.stroke, align } }), `Stroke Align: ${align}`)
                }
                className={`px-2 py-1 rounded border text-[11px] capitalize ${
                  active
                    ? 'bg-sky-600/25 border-sky-500 text-sky-300 font-medium'
                    : 'bg-[var(--vm-bg-elevated)] border-[var(--vm-border)] hover:border-sky-500'
                }`}
              >
                {align}
              </button>
            );
          })}
        </div>
      </div>

      <div className="space-y-1">
        <span className="text-[var(--vm-text-secondary)]">Stroke Presets</span>
        <div className="grid grid-cols-2 gap-1">
          {STROKE_PRESETS.map((sp) => (
            <button
              key={sp.id}
              type="button"
              onClick={() =>
                onUpdateSelected(
                  (o) => ({
                    stroke: {
                      ...o.stroke,
                      type: 'solid',
                      width: sp.width,
                      dashArray: [...sp.dashArray],
                      lineCap: sp.lineCap,
                      startArrow: sp.startArrow,
                      endArrow: sp.endArrow,
                    },
                  }),
                  `Stroke: ${sp.name}`
                )
              }
              className="px-2 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] hover:border-sky-500 text-[10px] flex items-center justify-between"
            >
              <span className="truncate">{sp.name}</span>
              <span className="font-mono-tabular text-[var(--vm-text-muted)]">{sp.width}px</span>
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-1">
        <span className="text-[var(--vm-text-secondary)]">Line Style</span>
        <div className="grid grid-cols-3 gap-1">
          {[
            { label: 'Solid', arr: [] },
            { label: 'Dashed', arr: [10, 6] },
            { label: 'Dotted', arr: [2, 6] },
          ].map((preset) => {
            const dashLen = obj.stroke.dashArray?.length ?? 0;
            const dashFirst = obj.stroke.dashArray?.[0] ?? 0;
            const currentKind = dashLen === 0 ? 'Solid' : dashFirst >= 6 ? 'Dashed' : 'Dotted';
            const isActive = currentKind === preset.label;
            return (
              <button
                key={preset.label}
                type="button"
                onClick={() =>
                  onUpdateSelected(
                    (o) => ({
                      stroke: {
                        ...o.stroke,
                        type: o.stroke.type === 'none' ? 'solid' : o.stroke.type,
                        width: Math.max(1, o.stroke.width),
                        dashArray: preset.arr,
                      },
                    }),
                    `Stroke ${preset.label}`
                  )
                }
                className={`px-2 py-1 rounded border text-[11px] ${
                  isActive
                    ? 'bg-sky-600/25 border-sky-500 text-sky-300 font-medium'
                    : 'bg-[var(--vm-bg-elevated)] border-[var(--vm-border)] hover:border-sky-500'
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <label className="space-y-1">
          <span className="text-[11px] text-[var(--vm-text-muted)]">Cap</span>
          <select
            value={obj.stroke.lineCap}
            onChange={(e) =>
              onUpdateSelected(
                (o) => ({ stroke: { ...o.stroke, lineCap: e.target.value as 'butt' | 'round' | 'square' } }),
                'Stroke Cap'
              )
            }
            className="w-full px-2 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)]"
          >
            <option value="butt">Butt</option>
            <option value="round">Round</option>
            <option value="square">Square</option>
          </select>
        </label>
        <label className="space-y-1">
          <span className="text-[11px] text-[var(--vm-text-muted)]">Join</span>
          <select
            value={obj.stroke.lineJoin}
            onChange={(e) =>
              onUpdateSelected(
                (o) => ({ stroke: { ...o.stroke, lineJoin: e.target.value as 'miter' | 'round' | 'bevel' } }),
                'Stroke Join'
              )
            }
            className="w-full px-2 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)]"
          >
            <option value="miter">Miter</option>
            <option value="round">Round</option>
            <option value="bevel">Bevel</option>
          </select>
        </label>
      </div>

      <label className="flex items-center justify-between gap-2">
        <span className="text-[var(--vm-text-secondary)]">Miter Limit</span>
        <input
          type="number"
          min={1}
          max={40}
          value={obj.stroke.miterLimit}
          onChange={(e) =>
            onUpdateSelected(
              (o) => ({ stroke: { ...o.stroke, miterLimit: Math.max(1, Number(e.target.value) || 4) } }),
              'Miter Limit'
            )
          }
          className="w-16 px-2 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] text-right font-mono-tabular"
        />
      </label>

      <div className="grid grid-cols-2 gap-2">
        <label className="space-y-1">
          <span className="text-[11px] text-[var(--vm-text-muted)]">Start Arrow</span>
          <select
            value={obj.stroke.startArrow}
            onChange={(e) =>
              onUpdateSelected(
                (o) => ({
                  stroke: {
                    ...o.stroke,
                    startArrow: e.target.value as 'none' | 'arrow' | 'circle' | 'diamond',
                  },
                }),
                'Start Arrow'
              )
            }
            className="w-full px-2 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)]"
          >
            <option value="none">None</option>
            <option value="arrow">Arrow</option>
            <option value="circle">Circle</option>
            <option value="diamond">Diamond</option>
          </select>
        </label>
        <label className="space-y-1">
          <span className="text-[11px] text-[var(--vm-text-muted)]">End Arrow</span>
          <select
            value={obj.stroke.endArrow}
            onChange={(e) =>
              onUpdateSelected(
                (o) => ({
                  stroke: {
                    ...o.stroke,
                    endArrow: e.target.value as 'none' | 'arrow' | 'circle' | 'diamond',
                  },
                }),
                'End Arrow'
              )
            }
            className="w-full px-2 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)]"
          >
            <option value="none">None</option>
            <option value="arrow">Arrow</option>
            <option value="circle">Circle</option>
            <option value="diamond">Diamond</option>
          </select>
        </label>
      </div>

      <div className="space-y-1 pt-1 border-t border-[var(--vm-border-subtle)]">
        <span className="text-[var(--vm-text-secondary)]">Variable Width Profile</span>
        <div className="grid grid-cols-2 gap-1">
          {WIDTH_PROFILE_PRESETS.map((wp) => {
            const isActive =
              (wp.profile.length === 0 && (!obj.stroke.widthProfile || obj.stroke.widthProfile.length === 0)) ||
              (wp.profile.length > 0 && obj.stroke.widthProfile?.length === wp.profile.length);
            return (
              <button
                key={wp.id}
                type="button"
                onClick={() =>
                  onUpdateSelected(
                    (o) => ({
                      stroke: {
                        ...o.stroke,
                        type: o.stroke.type === 'none' ? 'solid' : o.stroke.type,
                        width: Math.max(2, o.stroke.width),
                        widthProfile: wp.profile.length > 0 ? structuredClone(wp.profile) : undefined,
                      },
                    }),
                    `Width Profile: ${wp.name}`
                  )
                }
                className={`px-2 py-1 rounded border text-[10px] ${
                  isActive
                    ? 'bg-sky-600/25 border-sky-500 text-sky-300'
                    : 'bg-[var(--vm-bg-elevated)] border-[var(--vm-border)] hover:border-sky-500'
                }`}
              >
                {wp.name}
              </button>
            );
          })}
        </div>
      </div>

      {/* Vector Brushes (Calligraphic, Art, Pattern, Scatter) */}
      <div className="space-y-1.5 pt-2 border-t border-[var(--vm-border-subtle)]">
        <div className="flex items-center justify-between">
          <span className="text-[var(--vm-text-secondary)]">Vector Brushes</span>
          {obj.stroke.brush && (
            <button
              type="button"
              onClick={() =>
                onUpdateSelected((o) => ({ stroke: { ...o.stroke, brush: undefined } }), 'Clear Brush')
              }
              className="text-[10px] text-rose-400 hover:underline"
            >
              Remove Brush
            </button>
          )}
        </div>
        <div className="grid grid-cols-2 gap-1">
          {VECTOR_BRUSH_PRESETS.map((bp) => {
            const active = obj.stroke.brush?.presetId === bp.id;
            return (
              <button
                key={bp.id}
                type="button"
                onClick={() =>
                  onUpdateSelected(
                    (o) => ({
                      stroke: {
                        ...o.stroke,
                        type: o.stroke.type === 'none' ? 'solid' : o.stroke.type,
                        width: Math.max(2, o.stroke.width),
                        brush: structuredClone(bp.brush),
                      },
                    }),
                    `Brush: ${bp.name}`
                  )
                }
                className={`px-2 py-1 rounded border text-[10px] text-left truncate ${
                  active
                    ? 'bg-sky-600/25 border-sky-500 text-sky-300 font-medium'
                    : 'bg-[var(--vm-bg-elevated)] border-[var(--vm-border)] hover:border-sky-500'
                }`}
              >
                {bp.name}
              </button>
            );
          })}
        </div>
      </div>

      {onOutlineStroke && (
        <div className="pt-2 border-t border-[var(--vm-border-subtle)]">
          <button
            type="button"
            onClick={onOutlineStroke}
            className="w-full py-1.5 rounded bg-[var(--vm-bg-elevated)] hover:bg-sky-500/20 border border-[var(--vm-border)] hover:border-sky-500 font-medium"
          >
            Outline Stroke to Compound Fill
          </button>
        </div>
      )}
    </div>
  );
};
