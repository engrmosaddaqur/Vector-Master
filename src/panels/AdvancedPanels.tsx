import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Code, Copy, Download, Layers, Link2, Play, Plus, Printer, Sparkles, Trash2 } from 'lucide-react';
import {
  analyzeDocumentInkSeparations,
  ICC_PROFILES,
  normalizeHex,
} from '../engine/colorEngine';
import { BUILTIN_ACTIONS, executeActionMacroOnDoc } from '../engine/actionsEngine';
export { DocumentInfoPanel, GraphicStylesPanel } from './DocumentMetaPanels';
export { ArtboardsPanel } from './ArtboardsPanel';
export { TransformPanel } from './TransformPanel';
export { ActionsPanel } from './ActionsPanel';
export { AssetLibraryPanel } from './AssetLibraryPanel';
export { ExportPanel } from './ExportPanel';
export { HistoryPanel } from './HistoryPanel';
export { LinksPanel } from './LinksPanel';
import { formatMixedNumeric, resolveMixedValue } from '../app/multiSelectValues';
import { createDefaultFill, createDefaultStroke, createVectorObject } from '../engine/documentFactory';
import {
  DEFAULT_DROP_SHADOW,
  DEFAULT_GLOW,
  DEFAULT_INNER_SHADOW,
  hasActiveObjectEffects,
  normalizeAngleDeg,
  offsetToPolar,
  polarToOffset,
} from '../engine/effectsEngine';
import {
  FontGlyphEntry,
  FontVariableAxis,
  getRegisteredCustomFonts,
  inspectOpenTypeFontMetadata,
  registerCustomFontBuffer,
} from '../engine/fontOutlineEngine';
import { nextId, normalizePathToOrigin, svgDToPathData } from '../engine/pathEngine';
import { PathDistortEffectType, PathDistortOptions } from '../engine/pathEffectsEngine';
import {
  BUILTIN_SCRIPTS,
  generateDeveloperHandoffCode,
  parseDelimitedGraphData,
} from '../engine/universalStudioEngine';
import {
  Artboard,
  AssetExportItem,
  DocumentCheckpoint,
  GraphChartData,
  GraphChartType,
  HistoryEntry,
  IccProfileId,
  LiveAppearanceEffect,
  LiveEffectType,
  TextListStyle,
  VectorDocument,
  VectorObject,
  WarpPresetId,
} from '../engine/types';
import {
  arrayBufferToBase64,
  deleteCustomFont,
  deleteDocumentCheckpoint,
  listDocumentCheckpoints,
  saveCustomFont,
  saveDocumentCheckpoint,
} from '../storage/projectStorage';
import {
  BatchExportFormat,
  BatchExportProgress,
  ExportOptions,
  PrintMarksOptions,
  batchExportAllArtboards,
  buildBatchExportPlan,
  dispatchExportFile,
  exportDocument,
  isAndroidNativeBridgeAvailable,
  runPrintPreflight,
} from '../export/exportEngine';
import {
  AVAILABLE_FONTS,
  COLOR_PALETTE_PRESETS,
  EXPORT_PRESETS,
  GLOW_EFFECT_PRESETS,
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
  onCreateSymbol?: (name?: string) => void;
  onInsertSymbol?: (symbolId: string) => void;
  onSyncSymbol?: (symbolId: string) => void;
  onUnlinkSymbol?: () => void;
  customFontFamilies?: string[];
  onRefreshCustomFonts?: (selectedFamily?: string) => void;
  onApplyWarpPreset?: (preset: WarpPresetId, bend?: number) => void;
  onApplyPathDistortEffect?: (effect: PathDistortEffectType, options?: PathDistortOptions) => void;
  onReplaceDoc?: (doc: VectorDocument, label?: string) => void;
  liveSyncEnabled?: boolean;
  onToggleLiveSync?: () => void;
  onExpandAppearance?: () => void;
  onApplyGraphicStyle?: (styleId: string) => void;
  onSaveGraphicStyle?: (name?: string) => void;
  onLinkTextFrames?: () => void;
  onExpandRepeatGroup?: (groupId?: string) => void;
  onFlipIntertwineCrossing?: (groupId: string, crossingId: string) => void;
  onUpdateBlendSteps?: (
    sourceAId: string,
    sourceBId: string,
    steps: number,
    overrides?: { spinePathId?: string | null; alignToPath?: boolean; reverseOrder?: boolean }
  ) => void;
  onUpdateGraphObjectData?: (groupId: string, data: GraphChartData) => void;
  onRunScript?: (code: string) => { logs: string[]; touchedCount: number; error?: string };
  setSelectedIds?: (ids: string[]) => void;
  onStatus?: (msg: string) => void;
}

const AngleWheel: React.FC<{
  angle: number;
  label: string;
  onChange: (angleDeg: number) => void;
}> = ({ angle, label, onChange }) => {
  const dialRef = useRef<SVGSVGElement | null>(null);
  const draggingRef = useRef(false);
  const normalized = normalizeAngleDeg(angle);
  const rad = (normalized * Math.PI) / 180;
  const cx = 28;
  const cy = 28;
  const r = 19;
  const hx = cx + Math.cos(rad) * r;
  const hy = cy + Math.sin(rad) * r;

  const updateFromPointer = (clientX: number, clientY: number, snap15: boolean) => {
    const el = dialRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const dx = clientX - (rect.left + rect.width / 2);
    const dy = clientY - (rect.top + rect.height / 2);
    if (Math.hypot(dx, dy) < 1) return;
    let deg = (Math.atan2(dy, dx) * 180) / Math.PI;
    if (snap15) deg = Math.round(deg / 15) * 15;
    onChange(normalizeAngleDeg(deg));
  };

  return (
    <svg
      ref={dialRef}
      viewBox="0 0 56 56"
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={359}
      aria-valuenow={normalized}
      onPointerDown={(e) => {
        e.preventDefault();
        draggingRef.current = true;
        e.currentTarget.setPointerCapture(e.pointerId);
        updateFromPointer(e.clientX, e.clientY, e.shiftKey);
      }}
      onPointerMove={(e) => {
        if (!draggingRef.current) return;
        updateFromPointer(e.clientX, e.clientY, e.shiftKey);
      }}
      onPointerUp={(e) => {
        if (!draggingRef.current) return;
        draggingRef.current = false;
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      }}
      onPointerCancel={() => {
        draggingRef.current = false;
      }}
      onKeyDown={(e) => {
        const step = e.shiftKey ? 15 : 5;
        if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
          e.preventDefault();
          onChange(normalizeAngleDeg(normalized + step));
        } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
          e.preventDefault();
          onChange(normalizeAngleDeg(normalized - step));
        }
      }}
      className="w-14 h-14 shrink-0 touch-none select-none cursor-grab active:cursor-grabbing rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
    >
      <circle
        cx={cx}
        cy={cy}
        r={23}
        fill="var(--vm-bg-panel)"
        stroke="var(--vm-border)"
        strokeWidth={1.25}
      />
      {[0, 45, 90, 135, 180, 225, 270, 315].map((tick) => {
        const tr = (tick * Math.PI) / 180;
        const inner = tick % 90 === 0 ? 19 : 20.5;
        return (
          <line
            key={tick}
            x1={cx + Math.cos(tr) * inner}
            y1={cy + Math.sin(tr) * inner}
            x2={cx + Math.cos(tr) * 23}
            y2={cy + Math.sin(tr) * 23}
            stroke="var(--vm-text-muted)"
            strokeWidth={tick % 90 === 0 ? 1.1 : 0.75}
            opacity={0.7}
          />
        );
      })}
      <line x1={cx} y1={cy} x2={hx} y2={hy} stroke="#38BDF8" strokeWidth={1.75} strokeLinecap="round" />
      <circle cx={cx} cy={cy} r={2.2} fill="var(--vm-text-muted)" />
      <circle cx={hx} cy={hy} r={4} fill="#0EA5E9" stroke="#FFFFFF" strokeWidth={1.25} />
    </svg>
  );
};

const EffectAngleDistanceControl: React.FC<{
  wheelLabel: string;
  angle: number;
  distance: number;
  maxDistance?: number;
  onChangePolar: (angleDeg: number, distance: number) => void;
}> = ({ wheelLabel, angle, distance, maxDistance = 64, onChangePolar }) => (
  <div className="flex items-center gap-2.5 pt-0.5">
    <AngleWheel angle={angle} label={wheelLabel} onChange={(nextAngle) => onChangePolar(nextAngle, distance)} />
    <div className="flex-1 min-w-0 space-y-1.5">
      <div className="flex items-center justify-between gap-1.5">
        <span className="text-[10px] text-[var(--vm-text-muted)]">Angle</span>
        <div className="flex items-center gap-1">
          <input
            type="number"
            min={0}
            max={359}
            aria-label={`${wheelLabel} Degrees`}
            value={normalizeAngleDeg(angle)}
            onChange={(e) => onChangePolar(normalizeAngleDeg(Number(e.target.value) || 0), distance)}
            className="w-12 px-1 py-0.5 rounded-xs bg-[var(--vm-bg-app)] border border-[var(--vm-border)] text-right font-mono-tabular text-[10px]"
          />
          <span className="text-[10px] text-[var(--vm-text-muted)]">°</span>
        </div>
      </div>
      <div className="space-y-0.5">
        <div className="flex items-center justify-between text-[10px]">
          <span className="text-[var(--vm-text-muted)]">Distance</span>
          <span className="font-mono-tabular text-[var(--vm-text-secondary)]">{Math.round(distance * 10) / 10}px</span>
        </div>
        <input
          type="range"
          min={0}
          max={maxDistance}
          step={1}
          aria-label={`${wheelLabel} Distance`}
          value={Math.min(maxDistance, Math.max(0, distance))}
          onChange={(e) => onChangePolar(angle, Number(e.target.value))}
          className="w-full accent-sky-500"
        />
      </div>
    </div>
  </div>
);

const GraphDataInlineEditor: React.FC<{
  groupId: string;
  data: GraphChartData;
  onUpdate: (groupId: string, nextData: GraphChartData) => void;
}> = ({ groupId, data, onUpdate }) => {
  const serializeData = (d: GraphChartData) => {
    const series = d.multiSeries && d.multiSeries.length > 0 ? d.multiSeries : [d.values];
    if (series.length <= 1 && (!d.labels || d.labels.every((l, i) => l === `Q${i + 1}`))) {
      return d.values.join(', ');
    }
    const header = ['Label', ...(d.seriesNames ?? series.map((_, i) => `S${i + 1}`))].join(', ');
    const rows = d.values.map((_, rowIdx) => {
      const lbl = d.labels[rowIdx] ?? `Item ${rowIdx + 1}`;
      const cols = series.map((s) => s[rowIdx] ?? 0);
      return [lbl, ...cols].join(', ');
    });
    return [header, ...rows].join('\n');
  };

  const [rawText, setRawText] = useState(() => serializeData(data));
  const [chartType, setChartType] = useState<GraphChartType>(data.chartType);

  useEffect(() => {
    setRawText(serializeData(data));
    setChartType(data.chartType);
  }, [groupId, data]);

  return (
    <div className="px-2.5 py-2 space-y-1.5 bg-[var(--vm-bg-app)]/35">
      <div className="flex items-center justify-between gap-1">
        <span className="text-[10px] font-semibold uppercase tracking-wide text-[var(--vm-text-muted)]">
          Live Data Graph
        </span>
        <select
          aria-label="Graph Chart Type"
          value={chartType}
          onChange={(e) => {
            const nextType = e.target.value as GraphChartType;
            setChartType(nextType);
            onUpdate(groupId, { ...data, chartType: nextType });
          }}
          className="px-1.5 py-0.5 rounded-xs bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] text-[10px]"
        >
          <option value="column">Column</option>
          <option value="stacked-column">Stacked Column</option>
          <option value="h-bar">Horizontal Bar</option>
          <option value="h-stacked-bar">Horizontal Stacked</option>
          <option value="bar">Bar (Vertical)</option>
          <option value="stacked-bar">Stacked Bar (Vertical)</option>
          <option value="line">Line</option>
          <option value="area">Area</option>
          <option value="donut">Donut</option>
          <option value="pie">Pie</option>
          <option value="scatter">Scatter</option>
          <option value="radar">Radar</option>
        </select>
      </div>
      <textarea
        rows={3}
        value={rawText}
        onChange={(e) => setRawText(e.target.value)}
        placeholder="42, 72, 56, 94 or CSV rows"
        className="w-full px-2 py-1 rounded-xs bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] font-mono-tabular text-[10px]"
      />
      <button
        type="button"
        onClick={() => {
          const parsed = parseDelimitedGraphData(rawText);
          onUpdate(groupId, {
            chartType,
            title: data.title,
            labels: parsed.labels,
            values: parsed.values,
            multiSeries: parsed.multiSeries,
            seriesNames: parsed.seriesNames,
          });
        }}
        className="w-full py-1 rounded-xs bg-sky-600 hover:bg-sky-500 text-white text-[10px] font-medium"
      >
        Apply Chart Data
      </button>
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

export const CharacterParagraphPanel: React.FC<AdvancedPanelProps> = ({
  doc,
  selectedObjects,
  onCommitDoc,
  onUpdateSelected,
  onExpandToPaths,
  onLinkTextFrames,
  customFontFamilies = [],
  onRefreshCustomFonts,
}) => {
  const [fontMsg, setFontMsg] = useState<string | null>(null);
  const [glyphOpen, setGlyphOpen] = useState(false);
  const [loadingGlyphs, setLoadingGlyphs] = useState(false);
  const [fontMeta, setFontMeta] = useState<{
    fontName: string;
    totalGlyphs: number;
    glyphs: FontGlyphEntry[];
    axes: FontVariableAxis[];
  } | null>(null);
  const obj = selectedObjects.find((o) => o.type === 'text');
  const selectedTextFrames = selectedObjects.filter((o) => o.type === 'text');
  const textFamilyMixed =
    selectedTextFrames.length > 1 &&
    resolveMixedValue(selectedTextFrames, (o) => o.fontFamily ?? 'Plus Jakarta Sans').mixed;
  const textSizeMixed =
    selectedTextFrames.length > 1 &&
    resolveMixedValue(selectedTextFrames, (o) => o.fontSize ?? 24).mixed;
  const textWeightMixed =
    selectedTextFrames.length > 1 &&
    resolveMixedValue(selectedTextFrames, (o) => o.fontWeight ?? 600).mixed;
  const allFontFamilies = useMemo(
    () => Array.from(new Set([...AVAILABLE_FONTS, ...customFontFamilies])),
    [customFontFamilies]
  );
  const customFonts = getRegisteredCustomFonts();

  const loadGlyphInspector = async () => {
    if (!obj) return;
    if (glyphOpen) {
      setGlyphOpen(false);
      return;
    }
    setLoadingGlyphs(true);
    try {
      const meta = await inspectOpenTypeFontMetadata(obj.fontFamily, obj.fontWeight, 96);
      setFontMeta(meta);
      setGlyphOpen(true);
    } catch {
      setFontMsg('Could not inspect OpenType glyphs for this font.');
    } finally {
      setLoadingGlyphs(false);
    }
  };

  const handleUploadFont = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const buf = await file.arrayBuffer();
      const baseName = file.name.replace(/\.(ttf|otf|woff2?)$/i, '').replace(/[_-]+/g, ' ').trim() || 'Custom Font';
      const weight = /bold/i.test(file.name) ? 700 : 400;
      registerCustomFontBuffer(baseName, buf, weight);
      if (typeof FontFace !== 'undefined' && document.fonts) {
        try {
          const face = new FontFace(baseName, buf, { weight: String(weight) });
          await face.load();
          document.fonts.add(face);
        } catch {
          // Canvas preview fallback uses registered font-family if supported
        }
      }
      const ext = file.name.split('.').pop()?.toLowerCase();
      const format = ext === 'otf' || ext === 'woff' || ext === 'woff2' ? ext : 'ttf';
      await saveCustomFont({
        id: `${baseName.toLowerCase()}::${weight}`,
        family: baseName,
        weight,
        format,
        dataBase64: arrayBufferToBase64(buf),
        addedAt: new Date().toISOString(),
      });
      onRefreshCustomFonts?.(baseName);
      if (obj) {
        onUpdateSelected({ fontFamily: baseName, fontWeight: weight }, `Font: ${baseName}`);
      }
      setFontMsg(`Loaded "${baseName}" (${weight})`);
    } catch {
      setFontMsg('Could not parse font file.');
    }
  };

  if (!obj) {
    return (
      <div className="p-3 text-xs text-[var(--vm-text-muted)] space-y-2.5">
        <p>Select a Text object (or use the Type Tool) to edit English &amp; বাংলা typography.</p>
        <label className="block w-full text-center py-1.5 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] hover:border-sky-500 cursor-pointer text-[var(--vm-text-primary)] font-medium">
          Upload Custom Font (.ttf/.otf/.woff)
          <input type="file" accept=".ttf,.otf,.woff,.woff2" className="hidden" onChange={handleUploadFont} />
        </label>
        {fontMsg && <div className="text-[11px] text-sky-400">{fontMsg}</div>}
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

      <div className="space-y-1">
        <div className="flex items-center justify-between">
          <span className="text-[11px] text-[var(--vm-text-muted)]">Font Family (English &amp; বাংলা)</span>
          <label className="text-[10px] text-sky-400 hover:underline cursor-pointer">
            + Upload Font
            <input type="file" accept=".ttf,.otf,.woff,.woff2" className="hidden" onChange={handleUploadFont} />
          </label>
        </div>
        <select
          value={textFamilyMixed ? '__mixed__' : obj.fontFamily ?? 'Plus Jakarta Sans'}
          onChange={(e) => {
            if (e.target.value === '__mixed__') return;
            onUpdateSelected({ fontFamily: e.target.value }, 'Font Family');
          }}
          className="w-full px-2 py-1.5 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)]"
        >
          {textFamilyMixed && <option value="__mixed__">Mixed</option>}
          {allFontFamilies.map((f) => (
            <option key={f} value={f}>{f}</option>
          ))}
        </select>
        {fontMsg && <div className="text-[10px] text-sky-400">{fontMsg}</div>}
      </div>

      {customFonts.length > 0 && (
        <div className="space-y-1">
          <span className="text-[10px] text-[var(--vm-text-muted)]">Custom Uploaded Fonts</span>
          <div className="space-y-1 max-h-24 overflow-y-auto">
            {customFonts.map((cf) => (
              <div key={`${cf.family}-${cf.weight}`} className="flex items-center justify-between px-2 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] text-[10px]">
                <button
                  type="button"
                  onClick={() => onUpdateSelected({ fontFamily: cf.family, fontWeight: cf.weight }, `Font: ${cf.family}`)}
                  className="truncate text-left hover:text-sky-400"
                >
                  {cf.family} ({cf.weight})
                </button>
                <button
                  type="button"
                  title="Remove Custom Font"
                  onClick={async () => {
                    await deleteCustomFont(`${cf.family.toLowerCase()}::${cf.weight}`);
                    onRefreshCustomFonts?.();
                  }}
                  className="text-rose-400 hover:text-rose-300 ml-2"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="grid grid-cols-2 gap-2">
        <label className="space-y-1">
          <span className="text-[11px] text-[var(--vm-text-muted)]">Size (px)</span>
          <input
            type="number"
            min={6}
            max={400}
            value={textSizeMixed ? '' : obj.fontSize ?? 24}
            placeholder={textSizeMixed ? 'Mixed' : undefined}
            onChange={(e) => {
              if (!e.target.value) return;
              onUpdateSelected({ fontSize: Math.max(6, Number(e.target.value) || 24) }, 'Font Size');
            }}
            className="w-full px-2 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] font-mono-tabular"
          />
        </label>
        <label className="space-y-1">
          <span className="text-[11px] text-[var(--vm-text-muted)]">Weight</span>
          <select
            value={textWeightMixed ? '__mixed__' : String(obj.fontWeight ?? 600)}
            onChange={(e) => {
              if (e.target.value === '__mixed__') return;
              onUpdateSelected({ fontWeight: Number(e.target.value) }, 'Font Weight');
            }}
            className="w-full px-2 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)]"
          >
            {textWeightMixed && <option value="__mixed__">Mixed</option>}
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

      {/* Text Box Mode + Multi-Column Area Layout + Quick Rich Spans */}
      {!obj.textOnPathData && (
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-[var(--vm-text-muted)]">Text Box</span>
            <div className="flex rounded bg-[var(--vm-bg-elevated)] p-0.5 border border-[var(--vm-border)]">
              <button
                type="button"
                onClick={() => onUpdateSelected({ textBoxMode: 'point' }, 'Point Text')}
                className={`px-2 py-0.5 rounded text-[10px] ${(obj.textBoxMode ?? 'point') === 'point' ? 'bg-sky-600 text-white' : 'text-[var(--vm-text-secondary)]'}`}
              >
                Point
              </button>
              <button
                type="button"
                onClick={() => onUpdateSelected({ textBoxMode: 'area' }, 'Area Text Wrap')}
                className={`px-2 py-0.5 rounded text-[10px] ${obj.textBoxMode === 'area' ? 'bg-sky-600 text-white' : 'text-[var(--vm-text-secondary)]'}`}
              >
                Area Wrap
              </button>
            </div>
          </div>

          {obj.textBoxMode === 'area' && (
            <div className="space-y-2">
              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-1">
                  <span className="text-[10px] text-[var(--vm-text-muted)]">Columns</span>
                  <input
                    type="number"
                    min={1}
                    max={4}
                    value={obj.textColumns ?? 1}
                    onChange={(e) =>
                      onUpdateSelected(
                        { textColumns: Math.max(1, Math.min(4, Number(e.target.value) || 1)) },
                        'Area Text Columns'
                      )
                    }
                    className="w-full px-2 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] font-mono-tabular"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[10px] text-[var(--vm-text-muted)]">Column Gap (px)</span>
                  <input
                    type="number"
                    min={4}
                    max={80}
                    value={obj.textColumnGap ?? 18}
                    onChange={(e) =>
                      onUpdateSelected(
                        { textColumnGap: Math.max(4, Math.min(80, Number(e.target.value) || 18)) },
                        'Column Gap'
                      )
                    }
                    className="w-full px-2 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] font-mono-tabular"
                  />
                </label>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-1">
                  <span className="text-[10px] text-[var(--vm-text-muted)]">Box Inset (px)</span>
                  <input
                    type="number"
                    min={0}
                    max={48}
                    value={obj.textInset ?? 0}
                    onChange={(e) =>
                      onUpdateSelected(
                        { textInset: Math.max(0, Math.min(48, Number(e.target.value) || 0)) },
                        'Area Text Inset'
                      )
                    }
                    className="w-full px-2 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] font-mono-tabular"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[10px] text-[var(--vm-text-muted)]">Vertical Align</span>
                  <select
                    value={obj.textVerticalAlign ?? 'top'}
                    onChange={(e) =>
                      onUpdateSelected(
                        { textVerticalAlign: e.target.value as 'top' | 'middle' | 'bottom' },
                        'Area Vertical Align'
                      )
                    }
                    className="w-full px-2 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)]"
                  >
                    <option value="top">Top</option>
                    <option value="middle">Middle</option>
                    <option value="bottom">Bottom</option>
                  </select>
                </label>
              </div>
            </div>
          )}

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => {
                const firstWordEnd = Math.max(1, (obj.text ?? '').search(/\s/));
                const end = firstWordEnd > 0 ? firstWordEnd : (obj.text ?? '').length;
                onUpdateSelected(
                  { textSpans: [{ start: 0, end, color: '#0EA5E9', fontWeight: 700 }] },
                  'Accent First Word'
                );
              }}
              className="flex-1 py-1 px-1.5 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] hover:border-sky-500 text-[10px]"
            >
              Highlight 1st Word
            </button>
            {obj.textSpans && obj.textSpans.length > 0 && (
              <button
                type="button"
                onClick={() => onUpdateSelected({ textSpans: undefined }, 'Clear Inline Spans')}
                className="py-1 px-2 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] hover:border-rose-400 text-[10px]"
              >
                Clear Spans
              </button>
            )}
          </div>
        </div>
      )}

      {obj.textOnPathData && (
        <label className="block space-y-1">
          <div className="flex items-center justify-between text-[11px]">
            <span className="text-[var(--vm-text-muted)]">Path Start Offset</span>
            <span className="font-mono-tabular text-sky-400">{Math.round(obj.textPathStartOffset ?? 5)}%</span>
          </div>
          <input
            type="range"
            min={0}
            max={95}
            value={Math.round(obj.textPathStartOffset ?? 5)}
            onChange={(e) => onUpdateSelected({ textPathStartOffset: Number(e.target.value) }, 'Text Path Offset')}
            className="w-full accent-sky-500"
          />
        </label>
      )}

      <div className="grid grid-cols-2 gap-2">
        <label className="space-y-1">
          <span className="text-[10px] text-[var(--vm-text-muted)]">Baseline Shift (px)</span>
          <input
            type="number"
            min={-40}
            max={40}
            value={obj.baselineShift ?? 0}
            onChange={(e) => onUpdateSelected({ baselineShift: Number(e.target.value) || 0 }, 'Baseline Shift')}
            className="w-full px-2 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] font-mono-tabular"
          />
        </label>
        <label className="space-y-1">
          <span className="text-[10px] text-[var(--vm-text-muted)]">List Style</span>
          <select
            value={obj.listStyle ?? 'none'}
            onChange={(e) =>
              onUpdateSelected({ listStyle: e.target.value as TextListStyle }, 'Text List Style')
            }
            className="w-full px-2 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)]"
          >
            <option value="none">None</option>
            <option value="bullet">Bulleted (•)</option>
            <option value="numbered">Numbered (1.)</option>
          </select>
        </label>
      </div>

      <label className="flex items-center justify-between px-2 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] cursor-pointer">
        <span className="text-[11px] text-[var(--vm-text-secondary)]">Optical Kerning</span>
        <input
          type="checkbox"
          checked={obj.opticalKerning !== false}
          onChange={(e) => onUpdateSelected({ opticalKerning: e.target.checked }, 'Optical Kerning')}
        />
      </label>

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
        {(['left', 'center', 'right', 'justify'] as const).map((al) => (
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

      {/* Editorial Threading & Character/Paragraph Text Styles */}
      <div className="pt-2 border-t border-[var(--vm-border-subtle)] space-y-1.5">
        <div className="flex items-center justify-between gap-1">
          <span className="text-[11px] font-semibold text-[var(--vm-text-secondary)]">Text Styles &amp; Threading</span>
          <button
            type="button"
            onClick={() => {
              const name = `Style ${(doc.textStyles?.length ?? 0) + 1}`;
              onCommitDoc((d) => {
                if (!d.textStyles) d.textStyles = [];
                d.textStyles.push({
                  id: nextId('ts'),
                  name,
                  fontFamily: obj.fontFamily ?? 'Plus Jakarta Sans',
                  fontSize: obj.fontSize ?? 24,
                  fontWeight: obj.fontWeight ?? 600,
                  fontStyle: obj.fontStyle ?? 'normal',
                  lineHeight: obj.lineHeight ?? 1.3,
                  letterSpacing: obj.letterSpacing ?? 0,
                  color: obj.fill.color ?? '#0F172A',
                  fillColor: obj.fill.color ?? '#0F172A',
                  textAlign: obj.textAlign ?? 'left',
                  listStyle: obj.listStyle ?? 'none',
                });
              }, 'Save Text Style');
            }}
            className="px-1.5 py-0.5 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] hover:border-sky-500 text-[10px]"
          >
            + Save Style
          </button>
        </div>

        {(doc.textStyles?.length ?? 0) > 0 && (
          <div className="flex flex-wrap gap-1">
            {doc.textStyles!.map((ts) => (
              <button
                key={ts.id}
                type="button"
                onClick={() =>
                  onUpdateSelected(
                    {
                      fontFamily: ts.fontFamily,
                      fontSize: ts.fontSize,
                      fontWeight: ts.fontWeight,
                      lineHeight: ts.lineHeight,
                      letterSpacing: ts.letterSpacing,
                      textAlign: ts.textAlign ?? 'left',
                      listStyle: ts.listStyle ?? 'none',
                      fill: { ...obj.fill, type: 'solid', color: ts.fillColor ?? ts.color },
                    },
                    `Apply Text Style: ${ts.name}`
                  )
                }
                className="px-2 py-0.5 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] hover:border-sky-500 text-[10px]"
              >
                {ts.name} ({ts.fontSize}px)
              </button>
            ))}
          </div>
        )}

        <div className="flex items-center gap-1">
          {onLinkTextFrames && (
            <button
              type="button"
              disabled={selectedTextFrames.length < 2}
              onClick={onLinkTextFrames}
              className="flex-1 py-1 px-2 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] hover:border-sky-500 disabled:opacity-40 text-[10px]"
            >
              Thread Text Frames ({selectedTextFrames.length})
            </button>
          )}
          {obj.threadedNextId && (
            <button
              type="button"
              onClick={() =>
                onCommitDoc((d) => {
                  const cur = d.objects[obj.id];
                  if (cur?.threadedNextId && d.objects[cur.threadedNextId]) {
                    d.objects[cur.threadedNextId].threadedPrevId = undefined;
                  }
                  if (cur) cur.threadedNextId = undefined;
                }, 'Unlink Text Thread')
              }
              className="py-1 px-2 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] hover:border-rose-400 text-[10px]"
            >
              Unthread
            </button>
          )}
        </div>
      </div>

      {/* OpenType Features, Variable Axes & Glyph Browser */}
      <div className="pt-2 border-t border-[var(--vm-border-subtle)] space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-semibold text-[var(--vm-text-secondary)]">OpenType &amp; Variable Axes</span>
          <button
            type="button"
            onClick={() => void loadGlyphInspector()}
            className="px-2 py-0.5 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] hover:border-sky-500 text-[10px]"
          >
            {loadingGlyphs ? 'Loading...' : glyphOpen ? 'Hide Glyphs' : 'Glyph Browser'}
          </button>
        </div>

        <div className="grid grid-cols-2 gap-1 text-[10px]">
          <button
            type="button"
            onClick={() =>
              onUpdateSelected(
                (o) => ({
                  openTypeFeatures: {
                    ...o.openTypeFeatures,
                    smallCaps: !o.openTypeFeatures?.smallCaps,
                  },
                }),
                'Toggle Small Caps'
              )
            }
            className={`py-1 px-1.5 rounded border ${
              obj.openTypeFeatures?.smallCaps
                ? 'bg-sky-600 border-sky-500 text-white'
                : 'bg-[var(--vm-bg-elevated)] border-[var(--vm-border)]'
            }`}
          >
            Small Caps (smcp)
          </button>
          <button
            type="button"
            onClick={() =>
              onUpdateSelected(
                (o) => ({
                  openTypeFeatures: {
                    ...o.openTypeFeatures,
                    oldstyleNums: !o.openTypeFeatures?.oldstyleNums,
                  },
                }),
                'Toggle Oldstyle Figures'
              )
            }
            className={`py-1 px-1.5 rounded border ${
              obj.openTypeFeatures?.oldstyleNums
                ? 'bg-sky-600 border-sky-500 text-white'
                : 'bg-[var(--vm-bg-elevated)] border-[var(--vm-border)]'
            }`}
          >
            Oldstyle Figs (onum)
          </button>
          <button
            type="button"
            onClick={() =>
              onUpdateSelected(
                (o) => ({
                  openTypeFeatures: {
                    ...o.openTypeFeatures,
                    ligatures: o.openTypeFeatures?.ligatures === false,
                  },
                }),
                'Toggle Ligatures'
              )
            }
            className={`py-1 px-1.5 rounded border ${
              obj.openTypeFeatures?.ligatures !== false
                ? 'bg-sky-600 border-sky-500 text-white'
                : 'bg-[var(--vm-bg-elevated)] border-[var(--vm-border)]'
            }`}
          >
            Ligatures (liga)
          </button>
          <label className="flex items-center justify-between px-1.5 py-0.5 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)]">
            <span>Stylistic</span>
            <select
              value={obj.openTypeFeatures?.stylisticSet ?? 0}
              onChange={(e) =>
                onUpdateSelected(
                  (o) => ({
                    openTypeFeatures: {
                      ...o.openTypeFeatures,
                      stylisticSet: Number(e.target.value) || 0,
                    },
                  }),
                  'Stylistic Set'
                )
              }
              className="bg-transparent text-[10px] font-mono-tabular focus:outline-none"
            >
              <option value={0}>Off</option>
              {[1, 2, 3, 4, 5].map((n) => (
                <option key={n} value={n}>ss0{n}</option>
              ))}
            </select>
          </label>
        </div>

        <label className="block space-y-0.5">
          <div className="flex items-center justify-between text-[10px]">
            <span className="text-[var(--vm-text-muted)]">Variable Weight (wght)</span>
            <span className="font-mono-tabular text-sky-400">
              {obj.fontVariationAxes?.wght ?? Number(obj.fontWeight || 600)}
            </span>
          </div>
          <input
            type="range"
            min={100}
            max={900}
            step={25}
            value={obj.fontVariationAxes?.wght ?? Number(obj.fontWeight || 600)}
            onChange={(e) => {
              const w = Number(e.target.value);
              onUpdateSelected(
                (o) => ({
                  fontWeight: w,
                  fontVariationAxes: { ...o.fontVariationAxes, wght: w },
                }),
                'Variable Weight Axis'
              );
            }}
            className="w-full accent-sky-500"
          />
        </label>

        {fontMeta?.axes
          .filter((ax) => ax.tag === 'wdth' || ax.tag === 'slnt' || ax.tag === 'opsz')
          .map((ax) => {
            const key = ax.tag as 'wdth' | 'slnt' | 'opsz';
            const curVal = obj.fontVariationAxes?.[key] ?? ax.defaultVal;
            return (
              <label key={ax.tag} className="block space-y-0.5">
                <div className="flex items-center justify-between text-[10px]">
                  <span className="text-[var(--vm-text-muted)]">{ax.name} ({ax.tag})</span>
                  <span className="font-mono-tabular text-sky-400">{curVal}</span>
                </div>
                <input
                  type="range"
                  min={ax.min}
                  max={ax.max}
                  step={1}
                  value={curVal}
                  onChange={(e) =>
                    onUpdateSelected(
                      (o) => ({
                        fontVariationAxes: { ...o.fontVariationAxes, [key]: Number(e.target.value) },
                      }),
                      `Variable Axis ${ax.tag}`
                    )
                  }
                  className="w-full accent-sky-500"
                />
              </label>
            );
          })}

        {glyphOpen && fontMeta && (
          <div className="p-2 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] space-y-1.5">
            <div className="flex items-center justify-between text-[10px] text-[var(--vm-text-muted)]">
              <span className="truncate">{fontMeta.fontName}</span>
              <span className="font-mono-tabular shrink-0">{fontMeta.totalGlyphs} glyphs</span>
            </div>
            <div className="grid grid-cols-8 gap-1 max-h-36 overflow-y-auto">
              {fontMeta.glyphs.map((g) => (
                <button
                  key={`${g.glyphIndex}-${g.unicode}`}
                  type="button"
                  title={`${g.name} (U+${g.unicode.toString(16).toUpperCase()})`}
                  onClick={() =>
                    onUpdateSelected(
                      (o) => ({ text: `${o.text ?? ''}${g.char}` }),
                      `Insert Glyph ${g.char}`
                    )
                  }
                  style={{ fontFamily: obj.fontFamily }}
                  className="h-7 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] hover:border-sky-400 text-sm flex items-center justify-center"
                >
                  {g.char}
                </button>
              ))}
            </div>
          </div>
        )}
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




