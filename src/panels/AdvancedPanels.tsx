import React, { useEffect, useMemo, useState } from 'react';
import { Download, Plus, Trash2 } from 'lucide-react';
import { normalizeHex } from '../engine/colorEngine';
import { createDefaultFill, createDefaultStroke, createVectorObject } from '../engine/documentFactory';
import { nextId, normalizePathToOrigin, svgDToPathData } from '../engine/pathEngine';
import { Artboard, HistoryEntry, VectorDocument, VectorObject } from '../engine/types';
import { ExportOptions, PrintMarksOptions, exportDocument, runPrintPreflight } from '../export/exportEngine';
import {
  AVAILABLE_FONTS,
  COLOR_PALETTE_PRESETS,
  EXPORT_PRESETS,
  SHADOW_EFFECT_PRESETS,
  SHAPE_LIBRARY,
  TYPOGRAPHY_PRESETS,
} from '../presets/presetsData';

interface AdvancedPanelProps {
  doc: VectorDocument;
  activeArtboard: Artboard;
  selectedObjects: VectorObject[];
  selectedIds: string[];
  history: HistoryEntry[];
  historyIndex: number;
  onJumpHistory: (idx: number) => void;
  onCommitDoc: (updater: (draft: VectorDocument) => void, label?: string) => void;
  onUpdateSelected: (patch: Partial<VectorObject> | ((o: VectorObject) => Partial<VectorObject>), label?: string) => void;
  onAddObjects: (items: VectorObject[], selectNew?: boolean, label?: string) => void;
  onAddArtboard: (w?: number, h?: number, name?: string) => void;
  onApplyPalette: (colors: string[]) => void;
  onExpandToPaths: () => void;
  defaultFillColor?: string;
  defaultStrokeColor?: string;
  defaultStrokeWidth?: number;
  onChangeDefaultFill?: (hex: string | null) => void;
  onChangeDefaultStroke?: (hex: string | null) => void;
  onChangeDefaultStrokeWidth?: (w: number) => void;
  onMutateDocSilent?: (updater: (draft: VectorDocument) => void) => void;
}

export const TransformPanel: React.FC<AdvancedPanelProps> = ({ selectedObjects, onUpdateSelected }) => {
  const [moveDx, setMoveDx] = useState(20);
  const [moveDy, setMoveDy] = useState(0);
  const obj = selectedObjects[0];
  if (!obj) return <div className="p-3 text-xs text-[var(--vm-text-muted)]">Select an object for precision transforms.</div>;

  return (
    <div className="p-3 space-y-3 text-xs">
      <div className="space-y-1.5">
        <div className="font-semibold text-[var(--vm-text-secondary)]">Relative Move</div>
        <div className="flex items-center gap-1.5">
          <input type="number" value={moveDx} onChange={(e) => setMoveDx(Number(e.target.value) || 0)} className="w-16 px-2 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] font-mono-tabular" placeholder="dX" />
          <input type="number" value={moveDy} onChange={(e) => setMoveDy(Number(e.target.value) || 0)} className="w-16 px-2 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] font-mono-tabular" placeholder="dY" />
          <button
            type="button"
            onClick={() => onUpdateSelected((o) => ({ x: o.x + moveDx, y: o.y + moveDy }), 'Move Selection')}
            className="flex-1 px-2 py-1 rounded bg-sky-600 hover:bg-sky-500 text-white"
          >
            Apply Move
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <label className="space-y-1">
          <span className="text-[11px] text-[var(--vm-text-muted)]">Scale X (%)</span>
          <input
            type="number"
            value={Math.round((obj.scaleX || 1) * 100)}
            onChange={(e) => onUpdateSelected({ scaleX: (Number(e.target.value) || 100) / 100 }, 'Scale X')}
            className="w-full px-2 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] font-mono-tabular"
          />
        </label>
        <label className="space-y-1">
          <span className="text-[11px] text-[var(--vm-text-muted)]">Scale Y (%)</span>
          <input
            type="number"
            value={Math.round((obj.scaleY || 1) * 100)}
            onChange={(e) => onUpdateSelected({ scaleY: (Number(e.target.value) || 100) / 100 }, 'Scale Y')}
            className="w-full px-2 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] font-mono-tabular"
          />
        </label>
        <label className="space-y-1">
          <span className="text-[11px] text-[var(--vm-text-muted)]">Shear X (°)</span>
          <input
            type="number"
            min={-60}
            max={60}
            value={obj.skewX || 0}
            onChange={(e) => onUpdateSelected({ skewX: Number(e.target.value) || 0 }, 'Shear X')}
            className="w-full px-2 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] font-mono-tabular"
          />
        </label>
        <label className="space-y-1">
          <span className="text-[11px] text-[var(--vm-text-muted)]">Shear Y (°)</span>
          <input
            type="number"
            min={-60}
            max={60}
            value={obj.skewY || 0}
            onChange={(e) => onUpdateSelected({ skewY: Number(e.target.value) || 0 }, 'Shear Y')}
            className="w-full px-2 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] font-mono-tabular"
          />
        </label>
      </div>

      <div className="grid grid-cols-2 gap-1.5">
        <button
          type="button"
          onClick={() => onUpdateSelected((o) => ({ scaleX: (o.scaleX || 1) * -1 }), 'Reflect Horizontal')}
          className="px-2 py-1.5 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] hover:border-sky-500"
        >
          Flip Horizontal
        </button>
        <button
          type="button"
          onClick={() => onUpdateSelected((o) => ({ scaleY: (o.scaleY || 1) * -1 }), 'Reflect Vertical')}
          className="px-2 py-1.5 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] hover:border-sky-500"
        >
          Flip Vertical
        </button>
      </div>
    </div>
  );
};

export const AppearancePanel: React.FC<AdvancedPanelProps> = ({
  selectedObjects,
  onUpdateSelected,
  defaultFillColor = '#FFFFFF',
  defaultStrokeColor = '#0F172A',
  defaultStrokeWidth = 1,
  onChangeDefaultFill,
  onChangeDefaultStroke,
  onChangeDefaultStrokeWidth,
}) => {
  const [showFx, setShowFx] = useState(false);
  const obj = selectedObjects[0];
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
            className="w-4 h-4 rounded-[1px] border border-[var(--vm-border)] shrink-0"
            style={{ backgroundColor: fillNone ? '#ffffff' : fillColor }}
          />
          <span className="font-medium truncate text-[var(--vm-text-primary)]">
            {obj ? obj.name : 'No Selection (Default)'}
          </span>
        </div>
        {obj && (
          <select
            value={obj.blendMode}
            onChange={(e) => onUpdateSelected({ blendMode: e.target.value as VectorObject['blendMode'] }, 'Blend Mode')}
            className="px-1 py-0.5 rounded-xs bg-[var(--vm-bg-app)] border border-[var(--vm-border)] text-[10px] capitalize"
          >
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
                className="absolute inset-0 pointer-events-none"
                style={{ backgroundColor: strokeNone ? '#ffffff' : strokeColor }}
              />
            </label>
            <input
              type="number"
              min={0}
              max={64}
              value={strokeWidth}
              onChange={(e) => {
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

        {/* FX Expandable Section (Drop Shadow & Gaussian Blur) */}
        {(showFx || (obj && (obj.effects.dropShadow?.enabled || obj.effects.blur?.enabled))) && obj && (
          <div className="p-2 space-y-2 bg-[var(--vm-bg-app)]/50">
            <div className="space-y-1.5">
              <label className="flex items-center justify-between font-medium">
                <span>Drop Shadow</span>
                <input
                  type="checkbox"
                  checked={Boolean(obj.effects.dropShadow?.enabled)}
                  onChange={(e) =>
                    onUpdateSelected(
                      (o) => ({
                        effects: {
                          ...o.effects,
                          dropShadow: {
                            enabled: e.target.checked,
                            dx: o.effects.dropShadow?.dx ?? 4,
                            dy: o.effects.dropShadow?.dy ?? 8,
                            blur: o.effects.dropShadow?.blur ?? 10,
                            color: o.effects.dropShadow?.color ?? '#000000',
                            opacity: o.effects.dropShadow?.opacity ?? 0.35,
                          },
                        },
                      }),
                      'Toggle Drop Shadow'
                    )
                  }
                />
              </label>
              <div className="grid grid-cols-4 gap-1">
                {SHADOW_EFFECT_PRESETS.map((sp) => (
                  <button
                    key={sp.id}
                    type="button"
                    onClick={() =>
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
                      )
                    }
                    className="px-1 py-0.5 rounded-xs bg-[var(--vm-bg-panel)] border border-[var(--vm-border)] hover:border-sky-500 text-[10px] truncate"
                  >
                    {sp.name}
                  </button>
                ))}
              </div>
            </div>

            <label className="flex items-center justify-between font-medium pt-1">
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
              <input
                type="range"
                min={0}
                max={24}
                value={obj.effects.blur.radius}
                onChange={(e) =>
                  onUpdateSelected((o) => ({ effects: { ...o.effects, blur: { enabled: true, radius: Number(e.target.value) } } }), 'Blur Radius')
                }
                className="w-full accent-sky-500"
              />
            )}
          </div>
        )}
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
            onClick={() => setShowFx((s) => !s)}
            title="Add / Toggle Effects (Drop Shadow & Blur)"
            className="px-1.5 py-0.5 rounded-xs text-[10px] italic font-serif text-[var(--vm-text-secondary)] hover:text-sky-400 hover:bg-[var(--vm-bg-elevated)] disabled:opacity-40"
          >
            fx.
          </button>
        </div>
        {obj && obj.extraStrokes && obj.extraStrokes.length > 0 && (
          <span className="text-[10px] text-[var(--vm-text-muted)] font-mono-tabular">
            +{obj.extraStrokes.length} extra
          </span>
        )}
      </div>
    </div>
  );
};

export const CharacterParagraphPanel: React.FC<AdvancedPanelProps> = ({
  selectedObjects,
  onUpdateSelected,
  onExpandToPaths,
}) => {
  const obj = selectedObjects.find((o) => o.type === 'text');
  if (!obj) {
    return (
      <div className="p-3 text-xs text-[var(--vm-text-muted)]">
        Select a Text object (or use the Type Tool) to edit English &amp; বাংলা typography.
      </div>
    );
  }

  return (
    <div className="p-3 space-y-3 text-xs">
      <textarea
        rows={3}
        value={obj.text ?? ''}
        onChange={(e) => onUpdateSelected({ text: e.target.value }, 'Update Text')}
        style={{ fontFamily: obj.fontFamily }}
        className="w-full p-2 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] text-[var(--vm-text-primary)]"
        placeholder="Type English or বাংলা text..."
      />

      <label className="block space-y-1">
        <span className="text-[11px] text-[var(--vm-text-muted)]">Font Family (English &amp; বাংলা)</span>
        <select
          value={obj.fontFamily ?? 'Plus Jakarta Sans'}
          onChange={(e) => onUpdateSelected({ fontFamily: e.target.value }, 'Font Family')}
          className="w-full px-2 py-1.5 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)]"
        >
          {AVAILABLE_FONTS.map((f) => (
            <option key={f} value={f}>{f}</option>
          ))}
        </select>
      </label>

      <div className="grid grid-cols-2 gap-2">
        <label className="space-y-1">
          <span className="text-[11px] text-[var(--vm-text-muted)]">Size (px)</span>
          <input
            type="number"
            min={6}
            max={400}
            value={obj.fontSize ?? 24}
            onChange={(e) => onUpdateSelected({ fontSize: Math.max(6, Number(e.target.value) || 24) }, 'Font Size')}
            className="w-full px-2 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] font-mono-tabular"
          />
        </label>
        <label className="space-y-1">
          <span className="text-[11px] text-[var(--vm-text-muted)]">Weight</span>
          <select
            value={String(obj.fontWeight ?? 600)}
            onChange={(e) => onUpdateSelected({ fontWeight: Number(e.target.value) }, 'Font Weight')}
            className="w-full px-2 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)]"
          >
            <option value="400">Regular (400)</option>
            <option value="500">Medium (500)</option>
            <option value="600">SemiBold (600)</option>
            <option value="700">Bold (700)</option>
          </select>
        </label>
        <label className="space-y-1">
          <span className="text-[11px] text-[var(--vm-text-muted)]">Tracking (px)</span>
          <input
            type="number"
            value={obj.letterSpacing ?? 0}
            onChange={(e) => onUpdateSelected({ letterSpacing: Number(e.target.value) || 0 }, 'Letter Spacing')}
            className="w-full px-2 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] font-mono-tabular"
          />
        </label>
        <label className="space-y-1">
          <span className="text-[11px] text-[var(--vm-text-muted)]">Line Height</span>
          <input
            type="number"
            step={0.1}
            min={0.8}
            max={3}
            value={obj.lineHeight ?? 1.3}
            onChange={(e) => onUpdateSelected({ lineHeight: Math.max(0.8, Number(e.target.value) || 1.3) }, 'Line Height')}
            className="w-full px-2 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] font-mono-tabular"
          />
        </label>
      </div>

      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={() => onUpdateSelected({ fontStyle: obj.fontStyle === 'italic' ? 'normal' : 'italic' }, 'Italic')}
          className={`flex-1 py-1 rounded border border-[var(--vm-border)] italic ${obj.fontStyle === 'italic' ? 'bg-sky-600 text-white' : 'bg-[var(--vm-bg-elevated)]'}`}
        >
          I
        </button>
        <button
          type="button"
          onClick={() => onUpdateSelected({ textDecoration: obj.textDecoration === 'underline' ? 'none' : 'underline' }, 'Underline')}
          className={`flex-1 py-1 rounded border border-[var(--vm-border)] underline ${obj.textDecoration === 'underline' ? 'bg-sky-600 text-white' : 'bg-[var(--vm-bg-elevated)]'}`}
        >
          U
        </button>
        {(['left', 'center', 'right'] as const).map((al) => (
          <button
            key={al}
            type="button"
            onClick={() => onUpdateSelected({ textAlign: al }, 'Text Align')}
            className={`flex-1 py-1 rounded border border-[var(--vm-border)] capitalize ${obj.textAlign === al ? 'bg-sky-600 text-white' : 'bg-[var(--vm-bg-elevated)]'}`}
          >
            {al[0].toUpperCase()}
          </button>
        ))}
      </div>

      <button
        type="button"
        onClick={onExpandToPaths}
        className="w-full py-1.5 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] hover:border-sky-500 font-medium"
      >
        Convert Text to Vector Outlines
      </button>
    </div>
  );
};

export const ArtboardsPanel: React.FC<AdvancedPanelProps> = ({ doc, onCommitDoc, onMutateDocSilent, onAddArtboard }) => {
  return (
    <div className="p-3 space-y-3 text-xs">
      <button
        type="button"
        onClick={() => onAddArtboard(1080, 1080)}
        className="w-full py-1.5 rounded bg-sky-600 hover:bg-sky-500 text-white flex items-center justify-center gap-1 font-medium"
      >
        <Plus className="w-3.5 h-3.5" /> Add Artboard
      </button>

      <div className="space-y-2 max-h-80 overflow-y-auto">
        {doc.artboards.map((ab) => {
          const isActive = ab.id === doc.activeArtboardId;
          return (
            <div
              key={ab.id}
              onClick={() => {
                if (ab.id === doc.activeArtboardId) return;
                if (onMutateDocSilent) {
                  onMutateDocSilent((d) => {
                    d.activeArtboardId = ab.id;
                  });
                } else {
                  onCommitDoc((d) => {
                    d.activeArtboardId = ab.id;
                  }, 'Select Artboard');
                }
              }}
              className={`p-2 rounded border cursor-pointer space-y-2 ${
                isActive ? 'border-sky-500 bg-sky-500/10' : 'border-[var(--vm-border)] bg-[var(--vm-bg-elevated)]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <input
                  type="text"
                  value={ab.name}
                  onChange={(e) => {
                    const val = e.target.value;
                    onCommitDoc((d) => {
                      const a = d.artboards.find((x) => x.id === ab.id);
                      if (a) a.name = val;
                    }, 'Rename Artboard');
                  }}
                  className="bg-transparent font-medium w-full focus:outline-none"
                />
                {doc.artboards.length > 1 && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onCommitDoc((d) => {
                        d.artboards = d.artboards.filter((x) => x.id !== ab.id);
                        if (d.activeArtboardId === ab.id) d.activeArtboardId = d.artboards[0].id;
                      }, 'Delete Artboard');
                    }}
                    className="text-rose-400 hover:text-rose-300"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                <input
                  type="number"
                  value={ab.width}
                  onChange={(e) => {
                    const w = Math.max(50, Number(e.target.value) || 100);
                    onCommitDoc((d) => {
                      const a = d.artboards.find((x) => x.id === ab.id);
                      if (a) a.width = w;
                    }, 'Artboard Width');
                  }}
                  className="px-1.5 py-1 rounded bg-[var(--vm-bg-panel)] border border-[var(--vm-border)] font-mono-tabular"
                  title="Width"
                />
                <input
                  type="number"
                  value={ab.height}
                  onChange={(e) => {
                    const h = Math.max(50, Number(e.target.value) || 100);
                    onCommitDoc((d) => {
                      const a = d.artboards.find((x) => x.id === ab.id);
                      if (a) a.height = h;
                    }, 'Artboard Height');
                  }}
                  className="px-1.5 py-1 rounded bg-[var(--vm-bg-panel)] border border-[var(--vm-border)] font-mono-tabular"
                  title="Height"
                />
                <select
                  value={ab.background === 'transparent' ? 'transparent' : ab.background === 'white' || ab.background === '#FFFFFF' ? '#FFFFFF' : 'custom'}
                  onChange={(e) => {
                    const val = e.target.value === 'custom' ? '#0F172A' : e.target.value;
                    onCommitDoc((d) => {
                      const a = d.artboards.find((x) => x.id === ab.id);
                      if (a) a.background = val;
                    }, 'Artboard Background');
                  }}
                  className="px-1 py-1 rounded bg-[var(--vm-bg-panel)] border border-[var(--vm-border)] text-[11px]"
                >
                  <option value="#FFFFFF">White</option>
                  <option value="transparent">Transparent</option>
                  <option value="custom">Dark</option>
                </select>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export const HistoryPanel: React.FC<AdvancedPanelProps> = ({ history, historyIndex, onJumpHistory }) => (
  <div className="p-2 space-y-1 text-xs max-h-80 overflow-y-auto">
    {history.map((entry, idx) => (
      <button
        key={entry.id}
        type="button"
        onClick={() => onJumpHistory(idx)}
        className={`w-full px-2.5 py-1.5 rounded text-left flex items-center justify-between ${
          idx === historyIndex
            ? 'bg-sky-600 text-white font-medium'
            : idx > historyIndex
              ? 'text-[var(--vm-text-muted)] opacity-50 hover:bg-[var(--vm-bg-elevated)]'
              : 'text-[var(--vm-text-primary)] hover:bg-[var(--vm-bg-elevated)]'
        }`}
      >
        <span className="truncate">{entry.label}</span>
        <span className="text-[10px] font-mono-tabular opacity-75">#{idx + 1}</span>
      </button>
    ))}
  </div>
);

export const AssetLibraryPanel: React.FC<AdvancedPanelProps> = ({
  doc,
  activeArtboard,
  onAddObjects,
  onApplyPalette,
}) => {
  const [tab, setTab] = useState<'shapes' | 'palettes' | 'type'>('shapes');
  const [catFilter, setCatFilter] = useState<string>('All');
  const categories = ['All', ...Array.from(new Set(SHAPE_LIBRARY.map((s) => s.category)))];

  const insertShape = (item: (typeof SHAPE_LIBRARY)[number]) => {
    const pd = svgDToPathData(item.d);
    const scale = 1.6;
    pd.points = pd.points.map((p) => ({
      ...p,
      x: p.x * scale,
      y: p.y * scale,
      inHandle: p.inHandle ? { dx: p.inHandle.dx * scale, dy: p.inHandle.dy * scale } : undefined,
      outHandle: p.outHandle ? { dx: p.outHandle.dx * scale, dy: p.outHandle.dy * scale } : undefined,
    }));
    const norm = normalizePathToOrigin(pd);
    const layer = doc.layers.find((l) => l.id === doc.activeLayerId) ?? doc.layers[0];
    const obj = createVectorObject('path', layer.id, {
      name: item.name,
      x: Math.round(activeArtboard.x + activeArtboard.width / 2 - norm.width / 2),
      y: Math.round(activeArtboard.y + activeArtboard.height / 2 - norm.height / 2),
      width: norm.width,
      height: norm.height,
      pathData: norm.normalized,
      fill: item.fill === 'none' ? createDefaultFill({ type: 'none' }) : createDefaultFill({ color: '#38BDF8' }),
      stroke: createDefaultStroke({ color: item.stroke ?? '#0F172A', width: item.fill === 'none' ? 4 : 1.5 }),
    });
    onAddObjects([obj], true, `Insert ${item.name}`);
  };

  return (
    <div className="p-2.5 space-y-2.5 text-xs">
      <div className="grid grid-cols-3 gap-1 p-0.5 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)]">
        {(['shapes', 'palettes', 'type'] as const).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={`py-1 rounded capitalize text-[11px] font-medium ${tab === t ? 'bg-sky-600 text-white' : 'text-[var(--vm-text-secondary)]'}`}
          >
            {t}
          </button>
        ))}
      </div>

      {tab === 'shapes' && (
        <>
          <select
            value={catFilter}
            onChange={(e) => setCatFilter(e.target.value)}
            className="w-full px-2 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] text-[11px]"
          >
            {categories.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
          <div className="grid grid-cols-3 gap-1.5 max-h-72 overflow-y-auto">
            {SHAPE_LIBRARY.filter((s) => catFilter === 'All' || s.category === catFilter).map((sh) => (
              <button
                key={sh.id}
                type="button"
                onClick={() => insertShape(sh)}
                title={`Insert ${sh.name}`}
                className="p-2 rounded bg-[var(--vm-bg-elevated)] hover:border-sky-500 border border-[var(--vm-border)] flex flex-col items-center gap-1"
              >
                <svg viewBox={`0 0 ${sh.viewBoxW} ${sh.viewBoxH}`} className="w-8 h-8">
                  <path
                    d={sh.d}
                    fill={sh.fill === 'none' ? 'none' : '#38BDF8'}
                    stroke={sh.stroke ?? '#94A3B8'}
                    strokeWidth={4}
                  />
                </svg>
                <span className="text-[10px] truncate w-full text-center">{sh.name}</span>
              </button>
            ))}
          </div>
        </>
      )}

      {tab === 'palettes' && (
        <div className="space-y-1.5 max-h-80 overflow-y-auto">
          {COLOR_PALETTE_PRESETS.map((pal) => (
            <button
              key={pal.id}
              type="button"
              onClick={() => onApplyPalette(pal.colors)}
              className="w-full p-2 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] hover:border-sky-500 text-left space-y-1"
            >
              <div className="flex items-center justify-between">
                <span className="font-medium text-[11px]">{pal.name}</span>
                <span className="text-[10px] text-sky-400">Apply</span>
              </div>
              <div className="grid grid-cols-5 h-4 rounded overflow-hidden">
                {pal.colors.map((c) => (
                  <div key={c} style={{ backgroundColor: c }} />
                ))}
              </div>
            </button>
          ))}
        </div>
      )}

      {tab === 'type' && (
        <div className="space-y-1.5 max-h-80 overflow-y-auto">
          {TYPOGRAPHY_PRESETS.map((tp) => (
            <button
              key={tp.id}
              type="button"
              onClick={() => {
                const layer = doc.layers.find((l) => l.id === doc.activeLayerId) ?? doc.layers[0];
                const obj = createVectorObject('text', layer.id, {
                  name: tp.name,
                  x: Math.round(activeArtboard.x + 80),
                  y: Math.round(activeArtboard.y + 120),
                  width: 420,
                  height: tp.fontSize * 1.6,
                  text: tp.sampleText,
                  fontFamily: tp.fontFamily,
                  fontSize: tp.fontSize,
                  fontWeight: tp.fontWeight,
                  letterSpacing: tp.letterSpacing,
                  lineHeight: tp.lineHeight,
                  fill: createDefaultFill({ color: '#0F172A' }),
                });
                onAddObjects([obj], true, `Insert ${tp.name}`);
              }}
              className="w-full p-2 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] hover:border-sky-500 text-left"
            >
              <div className="text-[10px] text-[var(--vm-text-muted)]">{tp.category}</div>
              <div className="text-sm font-semibold truncate" style={{ fontFamily: tp.fontFamily }}>
                {tp.sampleText}
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

export const ExportPanel: React.FC<{
  doc: VectorDocument;
  selectedIds: string[];
  onStatus?: (msg: string) => void;
}> = ({ doc, selectedIds, onStatus }) => {
  const toSlug = (name: string) => name.toLowerCase().replace(/\s+/g, '-') || 'vector-master-design';
  const [opts, setOpts] = useState<ExportOptions>({
    format: 'svg',
    scope: 'artboard',
    scale: 2,
    transparentBg: false,
    backgroundColor: '#FFFFFF',
    quality: 0.92,
    filename: toSlug(doc.name),
    printMarks: {
      cropMarks: false,
      bleedBox: false,
      registrationMarks: false,
      colorBars: false,
      outlineTextForPrint: false,
    },
  });
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);

  useEffect(() => {
    setOpts((prev) => ({ ...prev, filename: toSlug(doc.name) }));
  }, [doc.id, doc.name]);

  const updatePrintMark = (key: keyof PrintMarksOptions, val: boolean) => {
    setOpts((o) => ({
      ...o,
      printMarks: { ...(o.printMarks ?? {}), [key]: val },
    }));
  };

  const preflightIssues = useMemo(
    () => runPrintPreflight(doc, selectedIds, opts.scope === 'selection'),
    [doc, selectedIds, opts.scope]
  );

  const runExport = async () => {
    setExporting(true);
    setExportError(null);
    try {
      await exportDocument(doc, selectedIds, opts);
      onStatus?.(`Exported ${opts.filename || doc.name}.${opts.format}`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Export failed.';
      setExportError(msg);
      onStatus?.(msg);
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="p-3 space-y-3 text-xs">
      {exportError && (
        <div className="p-2 rounded bg-rose-500/15 border border-rose-500/30 text-rose-300 text-[11px]">
          {exportError}
        </div>
      )}

      <div className="space-y-1">
        <span className="text-[11px] font-semibold text-[var(--vm-text-secondary)]">Quick Export Presets</span>
        <div className="flex flex-wrap gap-1">
          {EXPORT_PRESETS.map((ep) => (
            <button
              key={ep.id}
              type="button"
              onClick={() =>
                setOpts((o) => ({
                  ...o,
                  format: ep.format,
                  scope: ep.scope,
                  scale: ep.scale,
                  transparentBg: ep.transparentBg,
                }))
              }
              className={`px-2 py-0.5 rounded border text-[10px] whitespace-nowrap ${
                opts.format === ep.format && opts.scale === ep.scale && opts.transparentBg === ep.transparentBg
                  ? 'bg-sky-500/20 border-sky-400 text-sky-300'
                  : 'bg-[var(--vm-bg-elevated)] border-[var(--vm-border)] hover:border-sky-500'
              }`}
            >
              {ep.name}
            </button>
          ))}
        </div>
      </div>
      <label className="block space-y-1">
        <span className="text-[11px] text-[var(--vm-text-muted)]">File Name</span>
        <input
          type="text"
          value={opts.filename}
          onChange={(e) => setOpts((o) => ({ ...o, filename: e.target.value }))}
          className="w-full px-2 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)]"
        />
      </label>

      <div className="grid grid-cols-2 gap-2">
        <label className="space-y-1">
          <span className="text-[11px] text-[var(--vm-text-muted)]">Format</span>
          <select
            value={opts.format}
            onChange={(e) => setOpts((o) => ({ ...o, format: e.target.value as ExportOptions['format'] }))}
            className="w-full px-2 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] uppercase"
          >
            <option value="svg">SVG (Vector)</option>
            <option value="pdf">PDF (Print)</option>
            <option value="png">PNG</option>
            <option value="jpg">JPG</option>
            <option value="webp">WebP</option>
            <option value="dxf">DXF (CAD)</option>
            <option value="vmp">VMP (Native)</option>
          </select>
        </label>
        <label className="space-y-1">
          <span className="text-[11px] text-[var(--vm-text-muted)]">Scope</span>
          <select
            value={opts.scope}
            onChange={(e) => setOpts((o) => ({ ...o, scope: e.target.value as ExportOptions['scope'] }))}
            className="w-full px-2 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)]"
          >
            <option value="artboard">Active Artboard</option>
            <option value="all-artboards">All Artboards</option>
            <option value="selection" disabled={selectedIds.length === 0}>Selected Objects</option>
          </select>
        </label>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <label className="space-y-1">
          <span className="text-[11px] text-[var(--vm-text-muted)]">Scale</span>
          <select
            value={opts.scale}
            onChange={(e) => setOpts((o) => ({ ...o, scale: Number(e.target.value) }))}
            className="w-full px-2 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] font-mono-tabular"
          >
            <option value={1}>1x</option>
            <option value={2}>2x</option>
            <option value={3}>3x</option>
            <option value={4}>4x</option>
          </select>
        </label>
        <label className="flex items-center gap-2 pt-5">
          <input
            type="checkbox"
            checked={opts.transparentBg}
            onChange={(e) => setOpts((o) => ({ ...o, transparentBg: e.target.checked }))}
          />
          <span>Transparent BG</span>
        </label>
      </div>

      {(opts.format === 'pdf' || opts.format === 'svg') && (
        <div className="p-2 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] space-y-1.5">
          <div className="text-[11px] font-semibold text-[var(--vm-text-secondary)]">Print Production Marks</div>
          <div className="grid grid-cols-2 gap-1 text-[11px]">
            <label className="flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={Boolean(opts.printMarks?.cropMarks)}
                onChange={(e) => updatePrintMark('cropMarks', e.target.checked)}
              />
              <span>Crop Marks</span>
            </label>
            <label className="flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={Boolean(opts.printMarks?.bleedBox)}
                onChange={(e) => updatePrintMark('bleedBox', e.target.checked)}
              />
              <span>Bleed Box</span>
            </label>
            <label className="flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={Boolean(opts.printMarks?.registrationMarks)}
                onChange={(e) => updatePrintMark('registrationMarks', e.target.checked)}
              />
              <span>Reg Targets</span>
            </label>
            <label className="flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={Boolean(opts.printMarks?.colorBars)}
                onChange={(e) => updatePrintMark('colorBars', e.target.checked)}
              />
              <span>CMYK Bars</span>
            </label>
          </div>
          <label className="flex items-center gap-1.5 pt-1 border-t border-[var(--vm-border-subtle)] text-[11px]">
            <input
              type="checkbox"
              checked={Boolean(opts.printMarks?.outlineTextForPrint)}
              onChange={(e) => updatePrintMark('outlineTextForPrint', e.target.checked)}
            />
            <span>Outline Text for Print (Press-Safe)</span>
          </label>
        </div>
      )}

      {preflightIssues.length > 0 && (
        <div className="p-2 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] space-y-1">
          <div className="text-[10px] font-semibold uppercase tracking-wide text-[var(--vm-text-muted)]">
            Print Preflight ({preflightIssues.length})
          </div>
          {preflightIssues.map((issue) => (
            <div
              key={issue.id}
              className={`text-[10px] leading-snug ${
                issue.severity === 'warning' ? 'text-amber-300' : 'text-[var(--vm-text-secondary)]'
              }`}
            >
              • {issue.message}
            </div>
          ))}
        </div>
      )}

      <button
        type="button"
        disabled={exporting}
        onClick={runExport}
        className="w-full py-2 rounded bg-sky-600 hover:bg-sky-500 text-white font-medium flex items-center justify-center gap-1.5"
      >
        <Download className="w-3.5 h-3.5" />
        <span>{exporting ? 'Exporting...' : `Export ${opts.format.toUpperCase()}`}</span>
      </button>
    </div>
  );
};

export const DocumentInfoPanel: React.FC<{ doc: VectorDocument; activeArtboard: Artboard }> = ({ doc, activeArtboard }) => {
  const objs = Object.values(doc.objects);
  const anchorCount = objs.reduce((sum, o) => sum + (o.pathData?.points.length ?? 0), 0);
  return (
    <div className="p-3 space-y-2 text-xs">
      {[
        ['Document', doc.name],
        ['Format Version', `.vmp v${doc.version}`],
        ['Color Mode', doc.colorMode],
        ['Resolution', `${doc.resolution} PPI`],
        ['Units', doc.units],
        ['Artboards', `${doc.artboards.length} (${activeArtboard.width}×${activeArtboard.height})`],
        ['Layers', String(doc.layers.length)],
        ['Vector Objects', String(objs.length)],
        ['Anchor Points', String(anchorCount)],
      ].map(([k, v]) => (
        <div key={k} className="flex items-center justify-between py-1 border-b border-[var(--vm-border-subtle)]">
          <span className="text-[var(--vm-text-muted)]">{k}</span>
          <span className="font-mono-tabular text-[var(--vm-text-primary)]">{v}</span>
        </div>
      ))}
    </div>
  );
};
