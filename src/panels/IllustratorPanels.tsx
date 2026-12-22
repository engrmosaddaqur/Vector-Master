import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Eye,
  EyeOff,
  Layers,
  MessageSquare,
  Plus,
  RefreshCw,
  RotateCcw,
  Star,
  Trash2,
  Wand2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { VECTOR_BRUSH_PRESETS } from '../engine/brushEngine';
import { saveLocalFileWithDialog } from '../storage/localFileSaver';
import {
  ColorHarmonyScheme,
  analyzeDocumentInkSeparations,
  generateColorHarmony,
  generateTintShadeRamp,
  hexToCmyk,
  normalizeHex,
} from '../engine/colorEngine';
import { ImageTraceMode, traceImageObjectToVectors } from '../engine/imageTraceEngine';
import { nextId } from '../engine/pathEngine';
import { BUILTIN_PATTERNS, createPatternFromObjects, renderPatternDefToSvg } from '../engine/patternEngine';
import {
  ALLOWED_SVG_EVENTS,
  AssetLibraryCollection,
  DEFAULT_MAGIC_WAND_SETTINGS,
  DocInfoCategory,
  UNICODE_GLYPH_BLOCKS,
  analyzeDocumentFlattening,
  applyVariableDataSet,
  buildDocumentInfoReport,
  createCustomBrushFromPreset,
  formatCommentsShareSummary,
  generateCssForSelection,
  loadLocalLibraries,
  parseVariablesCsv,
  saveLocalLibraries,
  selectMatchingMagicWandObjects,
} from '../engine/studioPanelsEngine';
import {
  Artboard,
  BlendModeType,
  BrushCategory,
  CharacterStylePreset,
  DocumentCheckpoint,
  LiveAppearanceEffect,
  MagicWandSettings,
  ParagraphStylePreset,
  PatternTileMode,
  ReviewCommentItem,
  VectorDocument,
  VectorObject,
  ViewSettings,
} from '../engine/types';
import {
  deleteDocumentCheckpoint,
  listDocumentCheckpoints,
  saveDocumentCheckpoint,
} from '../storage/projectStorage';

export interface IllustratorPanelProps {
  doc: VectorDocument;
  activeArtboard: Artboard;
  selectedObjects: VectorObject[];
  selectedIds: string[];
  setSelectedIds: (ids: string[]) => void;
  onCommitDoc: (updater: (draft: VectorDocument) => void, label?: string) => void;
  onUpdateSelected: (patch: Partial<VectorObject> | ((o: VectorObject) => Partial<VectorObject>), label?: string) => void;
  onAddObjects: (items: VectorObject[], selectNew?: boolean, label?: string) => void;
  onStatus?: (msg: string) => void;
  onReplaceDoc?: (doc: VectorDocument, label?: string) => void;
  onTransformPathTopology?: (op: 'reverse' | 'toggle-closed' | 'set-start' | 'split-at-vertex') => void;
  onCreateSymbol?: (name?: string) => void;
  onInsertSymbol?: (symbolId: string) => void;
  onSyncSymbol?: (symbolId: string) => void;
  onUnlinkSymbol?: () => void;
  onCreatePattern?: () => void;
  view?: ViewSettings;
  setView?: React.Dispatch<React.SetStateAction<ViewSettings>>;
  cursorWorld?: { x: number; y: number };
  onZoomFit?: () => void;
}

const FONT_FAMILIES = [
  'Inter',
  'Roboto',
  'Poppins',
  'Montserrat',
  'Playfair Display',
  'Merriweather',
  'Fira Code',
  'Noto Sans Bengali',
  'Hind Siliguri',
  'Georgia',
  'Arial',
  'Helvetica',
];

const copyTextSafe = async (text: string, onStatus?: (m: string) => void, label = 'Copied to clipboard') => {
  try {
    await navigator.clipboard.writeText(text);
    onStatus?.(label);
  } catch {
    onStatus?.('Clipboard access unavailable');
  }
};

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
/* 2. Attributes Panel                                                        */
/* -------------------------------------------------------------------------- */
export const AttributesPanel: React.FC<IllustratorPanelProps> = ({
  selectedObjects,
  onUpdateSelected,
  onTransformPathTopology,
}) => {
  const obj = selectedObjects[0];
  return (
    <div className="p-2.5 space-y-2.5 text-xs">
      {!obj ? (
        <div className="p-2 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] text-[11px] text-[var(--vm-text-muted)]">
          Select an object to configure overprinting, center point, fill rule, or path direction.
        </div>
      ) : (
        <>
          <div className="space-y-1.5 pb-2 border-b border-[var(--vm-border-subtle)]">
            <div className="text-[10px] font-semibold text-[var(--vm-text-secondary)]">Overprint (Print Prep)</div>
            <label className="flex items-center justify-between cursor-pointer text-[11px]">
              <span>Overprint Fill</span>
              <input
                type="checkbox"
                checked={Boolean(obj.overprintFill)}
                onChange={(e) => onUpdateSelected({ overprintFill: e.target.checked }, 'Overprint Fill')}
              />
            </label>
            <label className="flex items-center justify-between cursor-pointer text-[11px]">
              <span>Overprint Stroke</span>
              <input
                type="checkbox"
                checked={Boolean(obj.overprintStroke)}
                onChange={(e) => onUpdateSelected({ overprintStroke: e.target.checked }, 'Overprint Stroke')}
              />
            </label>
          </div>

          <div className="space-y-1.5 pb-2 border-b border-[var(--vm-border-subtle)]">
            <div className="text-[10px] font-semibold text-[var(--vm-text-secondary)]">Center Point</div>
            <label className="flex items-center justify-between cursor-pointer text-[11px]">
              <span>Show Center Point</span>
              <input
                type="checkbox"
                checked={obj.showCenterPoint !== false}
                onChange={(e) => onUpdateSelected({ showCenterPoint: e.target.checked }, 'Toggle Center Point')}
              />
            </label>
          </div>

          <div className="space-y-1.5 pb-2 border-b border-[var(--vm-border-subtle)]">
            <div className="text-[10px] font-semibold text-[var(--vm-text-secondary)]">Fill Rule</div>
            <div className="grid grid-cols-2 gap-1">
              {([
                ['nonzero', 'Non-Zero'],
                ['evenodd', 'Even-Odd'],
              ] as const).map(([rule, label]) => (
                <button
                  key={rule}
                  type="button"
                  onClick={() => onUpdateSelected({ fillRule: rule }, `Fill Rule: ${label}`)}
                  className={`py-1 rounded border text-[10px] font-medium ${
                    (obj.fillRule ?? 'nonzero') === rule
                      ? 'bg-sky-600/20 border-sky-500 text-sky-300'
                      : 'bg-[var(--vm-bg-elevated)] border-[var(--vm-border)]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="text-[10px] font-semibold text-[var(--vm-text-secondary)]">Path Direction</div>
            <button
              type="button"
              disabled={obj.type !== 'path' || !onTransformPathTopology}
              onClick={() => onTransformPathTopology?.('reverse')}
              className="w-full py-1.5 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] hover:border-sky-500 disabled:opacity-40 text-[11px] flex items-center justify-center gap-1.5"
            >
              <RotateCcw className="w-3 h-3" /> Reverse Path Direction
            </button>
          </div>
        </>
      )}
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 3. Brushes Panel                                                           */
/* -------------------------------------------------------------------------- */
export const BrushesPanel: React.FC<IllustratorPanelProps> = ({
  doc,
  selectedObjects,
  onCommitDoc,
  onUpdateSelected,
  onStatus,
}) => {
  const [name, setName] = useState('');
  const [bType, setBType] = useState<BrushCategory>('calligraphic');
  const [size, setSize] = useState(14);
  const [angle, setAngle] = useState(35);
  const [roundness, setRoundness] = useState(0.4);
  const [spacing, setSpacing] = useState(1.2);
  const [scatter, setScatter] = useState(0.15);

  const customBrushes = doc.customBrushes ?? [];

  const applyBrush = (preset: {
    id: string;
    name: string;
    type: BrushCategory;
    size?: number;
    angle?: number;
    roundness?: number;
    spacing?: number;
    scatter?: number;
  }) => {
    onUpdateSelected(
      (o) => ({
        stroke: {
          ...o.stroke,
          type: o.stroke.type === 'none' ? 'solid' : o.stroke.type,
          width: Math.max(o.stroke.width, 3),
          brush: {
            type: preset.type,
            presetId: preset.id,
            size: preset.size,
            angle: preset.angle,
            roundness: preset.roundness,
            spacing: preset.spacing,
            scatter: preset.scatter,
          },
        },
      }),
      `Brush: ${preset.name}`
    );
    onStatus?.(`Applied brush "${preset.name}"`);
  };

  return (
    <div className="p-2.5 space-y-2.5 text-xs">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-semibold text-[var(--vm-text-secondary)]">Vector Brushes</span>
        <button
          type="button"
          disabled={selectedObjects.length === 0}
          onClick={() => onUpdateSelected((o) => ({ stroke: { ...o.stroke, brush: undefined } }), 'Remove Brush')}
          className="px-1.5 py-0.5 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] text-[10px] disabled:opacity-40"
        >
          Basic / Clear
        </button>
      </div>

      <div className="space-y-1 max-h-44 overflow-y-auto">
        {VECTOR_BRUSH_PRESETS.map((bp) => (
          <button
            key={bp.id}
            type="button"
            disabled={selectedObjects.length === 0}
            onClick={() => applyBrush({ id: bp.id, name: bp.name, ...bp.brush })}
            className="w-full px-2 py-1.5 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] hover:border-sky-500 flex items-center justify-between disabled:opacity-40"
          >
            <span className="text-[11px] truncate">{bp.name}</span>
            <span className="text-[9px] uppercase font-mono-tabular text-[var(--vm-text-muted)]">{bp.brush.type}</span>
          </button>
        ))}
        {customBrushes.map((cb) => (
          <div
            key={cb.id}
            className="px-2 py-1.5 rounded bg-sky-500/10 border border-sky-500/30 flex items-center justify-between gap-1"
          >
            <button
              type="button"
              disabled={selectedObjects.length === 0}
              onClick={() => applyBrush(cb)}
              className="flex-1 text-left text-[11px] truncate disabled:opacity-40"
            >
              {cb.name}
            </button>
            <button
              type="button"
              onClick={() =>
                onCommitDoc((d) => {
                  d.customBrushes = (d.customBrushes ?? []).filter((b) => b.id !== cb.id);
                }, 'Delete Custom Brush')
              }
              className="text-rose-400 hover:text-rose-300"
            >
              <Trash2 className="w-3 h-3" />
            </button>
          </div>
        ))}
      </div>

      <div className="pt-2 border-t border-[var(--vm-border-subtle)] space-y-1.5">
        <div className="text-[10px] font-semibold text-[var(--vm-text-secondary)]">New Custom Brush</div>
        <div className="flex gap-1">
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Brush name..."
            className="flex-1 min-w-0 px-2 py-1 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] text-[10px]"
          />
          <select
            value={bType}
            onChange={(e) => setBType(e.target.value as BrushCategory)}
            className="px-1.5 py-1 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] text-[10px]"
          >
            <option value="calligraphic">Calligraphic</option>
            <option value="art">Art</option>
            <option value="scatter">Scatter</option>
            <option value="pattern">Pattern</option>
          </select>
        </div>
        <div className="grid grid-cols-2 gap-1.5 text-[10px]">
          <label>
            Size {size}px
            <input type="range" min={2} max={48} value={size} onChange={(e) => setSize(Number(e.target.value))} className="w-full" />
          </label>
          <label>
            Angle {angle}°
            <input type="range" min={0} max={180} value={angle} onChange={(e) => setAngle(Number(e.target.value))} className="w-full" />
          </label>
          <label>
            Round {Math.round(roundness * 100)}%
            <input type="range" min={0.1} max={1} step={0.05} value={roundness} onChange={(e) => setRoundness(Number(e.target.value))} className="w-full" />
          </label>
          <label>
            Scatter {Math.round(scatter * 100)}%
            <input type="range" min={0} max={1} step={0.05} value={scatter} onChange={(e) => setScatter(Number(e.target.value))} className="w-full" />
          </label>
        </div>
        <button
          type="button"
          onClick={() => {
            const brush = createCustomBrushFromPreset(name, { type: bType, size, angle, roundness, spacing, scatter });
            onCommitDoc((d) => {
              d.customBrushes = [brush, ...(d.customBrushes ?? [])];
            }, `Create Brush: ${brush.name}`);
            setName('');
            setSpacing(1.2);
          }}
          className="w-full py-1 rounded bg-sky-600 hover:bg-sky-500 text-white text-[10px] font-medium"
        >
          + Save Custom Brush
        </button>
      </div>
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
/* 5. Comments Panel                                                          */
/* -------------------------------------------------------------------------- */
export const CommentsPanel: React.FC<IllustratorPanelProps> = ({
  doc,
  activeArtboard,
  selectedObjects,
  onCommitDoc,
  onStatus,
}) => {
  const [author, setAuthor] = useState('Reviewer');
  const [draft, setDraft] = useState('');
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const comments = doc.comments ?? [];

  const addComment = () => {
    if (!draft.trim()) return;
    const item: ReviewCommentItem = {
      id: nextId('cmt'),
      author: author.trim() || 'Reviewer',
      text: draft.trim(),
      resolved: false,
      artboardId: activeArtboard.id,
      targetObjectId: selectedObjects[0]?.id,
      createdAt: new Date().toISOString(),
      replies: [],
    };
    onCommitDoc((d) => {
      d.comments = [item, ...(d.comments ?? [])];
    }, 'Add Review Comment');
    setDraft('');
  };

  return (
    <div className="p-2.5 space-y-2.5 text-xs">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-semibold flex items-center gap-1">
          <MessageSquare className="w-3 h-3 text-sky-400" />
          Review ({comments.length})
        </span>
        <button
          type="button"
          onClick={() => copyTextSafe(formatCommentsShareSummary(comments, doc.name), onStatus, 'Copied review summary')}
          className="px-1.5 py-0.5 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] text-[10px] flex items-center gap-1"
        >
          <Copy className="w-2.5 h-2.5" /> Share Summary
        </button>
      </div>

      <div className="space-y-1">
        <input
          type="text"
          value={author}
          onChange={(e) => setAuthor(e.target.value)}
          placeholder="Your name..."
          className="w-full px-2 py-1 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] text-[10px]"
        />
        <textarea
          rows={2}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={selectedObjects[0] ? `Comment on "${selectedObjects[0].name}"...` : 'Add a comment on this artboard...'}
          className="w-full px-2 py-1 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] text-[11px]"
        />
        <button
          type="button"
          onClick={addComment}
          disabled={!draft.trim()}
          className="w-full py-1 rounded bg-sky-600 hover:bg-sky-500 text-white text-[11px] font-medium disabled:opacity-40"
        >
          Post Comment
        </button>
      </div>

      <div className="space-y-1.5 max-h-60 overflow-y-auto">
        {comments.length === 0 ? (
          <div className="text-[11px] text-[var(--vm-text-muted)] text-center py-2">No review comments yet.</div>
        ) : (
          comments.map((c) => (
            <div key={c.id} className={`p-2 rounded border space-y-1 ${c.resolved ? 'bg-[var(--vm-bg-app)] border-[var(--vm-border-subtle)] opacity-70' : 'bg-[var(--vm-bg-elevated)] border-[var(--vm-border)]'}`}>
              <div className="flex items-center justify-between gap-1">
                <span className="font-semibold text-[10px]">{c.author}</span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() =>
                      onCommitDoc((d) => {
                        const target = d.comments?.find((x) => x.id === c.id);
                        if (target) target.resolved = !target.resolved;
                      }, 'Toggle Comment Resolved')
                    }
                    className={`px-1 py-0.5 rounded text-[9px] ${c.resolved ? 'bg-emerald-600/20 text-emerald-300' : 'bg-[var(--vm-bg-app)] text-[var(--vm-text-muted)]'}`}
                  >
                    {c.resolved ? 'Resolved' : 'Resolve'}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onCommitDoc((d) => {
                        d.comments = (d.comments ?? []).filter((x) => x.id !== c.id);
                      }, 'Delete Comment')
                    }
                    className="text-rose-400"
                  >
                    <Trash2 className="w-2.5 h-2.5" />
                  </button>
                </div>
              </div>
              <div className="text-[11px]">{c.text}</div>
              {c.replies.map((r) => (
                <div key={r.id} className="pl-2 border-l border-sky-500/40 text-[10px] text-[var(--vm-text-secondary)]">
                  <span className="font-medium">{r.author}:</span> {r.text}
                </div>
              ))}
              <div className="flex gap-1 pt-0.5">
                <input
                  type="text"
                  value={replyDrafts[c.id] ?? ''}
                  onChange={(e) => setReplyDrafts((p) => ({ ...p, [c.id]: e.target.value }))}
                  placeholder="Reply..."
                  className="flex-1 min-w-0 px-1.5 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] text-[10px]"
                />
                <button
                  type="button"
                  onClick={() => {
                    const txt = (replyDrafts[c.id] ?? '').trim();
                    if (!txt) return;
                    onCommitDoc((d) => {
                      const target = d.comments?.find((x) => x.id === c.id);
                      if (target) {
                        target.replies.push({ id: nextId('rep'), author: author || 'Reviewer', text: txt, createdAt: new Date().toISOString() });
                      }
                    }, 'Reply to Comment');
                    setReplyDrafts((p) => ({ ...p, [c.id]: '' }));
                  }}
                  className="px-1.5 py-0.5 rounded bg-sky-600/20 text-sky-300 text-[9px]"
                >
                  Reply
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 6. CSS Properties Panel                                                    */
/* -------------------------------------------------------------------------- */
export const CssPropertiesPanel: React.FC<IllustratorPanelProps> = ({
  doc,
  selectedObjects,
  onStatus,
}) => {
  const [includeUnnamed, setIncludeUnnamed] = useState(true);
  const cssCode = useMemo(
    () => generateCssForSelection(selectedObjects, includeUnnamed, doc.gradients),
    [selectedObjects, includeUnnamed, doc.gradients]
  );

  const downloadCss = () => {
    const filename = `${doc.name.replace(/\s+/g, '-').toLowerCase()}.css`;
    void saveLocalFileWithDialog({
      suggestedName: filename,
      mimeType: 'text/css;charset=utf-8',
      extension: 'css',
      description: 'Cascading Style Sheet (*.css)',
      title: 'Save CSS File',
      content: cssCode,
      forceDialog: true,
      preserveLastPath: false,
      allowDirectDownloadFallback: true,
    }).then((res) => {
      if (res.canceled) onStatus?.('Save cancelled');
      else if (res.ok) onStatus?.(`Saved ${res.location || filename}`);
      else if (res.error) onStatus?.(res.error);
    });
  };

  return (
    <div className="p-2.5 space-y-2 text-xs">
      <label className="flex items-center justify-between text-[10px] text-[var(--vm-text-secondary)] cursor-pointer">
        <span>Generate CSS for Unnamed Objects</span>
        <input type="checkbox" checked={includeUnnamed} onChange={(e) => setIncludeUnnamed(e.target.checked)} />
      </label>

      <pre className="p-2 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] font-mono-tabular text-[10px] overflow-x-auto max-h-60 whitespace-pre">
        {cssCode}
      </pre>

      <div className="grid grid-cols-2 gap-1.5">
        <button
          type="button"
          onClick={() => copyTextSafe(cssCode, onStatus, 'CSS copied to clipboard')}
          className="py-1.5 rounded bg-sky-600 hover:bg-sky-500 text-white text-[11px] font-medium flex items-center justify-center gap-1"
        >
          <Copy className="w-3 h-3" /> Copy CSS
        </button>
        <button
          type="button"
          onClick={downloadCss}
          className="py-1.5 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] hover:border-sky-500 text-[11px] flex items-center justify-center gap-1"
        >
          <Download className="w-3 h-3" /> Export .css
        </button>
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 7. Document Info Panel (Upgraded: Selection Only + 8 Categories)           */
/* -------------------------------------------------------------------------- */
export const EnhancedDocumentInfoPanel: React.FC<{
  doc: VectorDocument;
  activeArtboard: Artboard;
  selectedObjects?: VectorObject[];
}> = ({ doc, activeArtboard, selectedObjects = [] }) => {
  const [category, setCategory] = useState<DocInfoCategory>('document');
  const [selectionOnly, setSelectionOnly] = useState(false);

  const rows = useMemo(
    () => buildDocumentInfoReport(doc, activeArtboard, category, selectedObjects, selectionOnly),
    [doc, activeArtboard, category, selectedObjects, selectionOnly]
  );

  return (
    <div className="p-2.5 space-y-2 text-xs">
      <div className="flex items-center gap-1.5">
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value as DocInfoCategory)}
          className="flex-1 min-w-0 px-2 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] text-[11px]"
        >
          <option value="document">Document</option>
          <option value="objects">Objects</option>
          <option value="fonts">Fonts</option>
          <option value="graphic-styles">Graphic Styles</option>
          <option value="spot-colors">Spot Colors</option>
          <option value="patterns">Patterns</option>
          <option value="gradients">Gradients</option>
          <option value="images">Linked / Embedded Images</option>
        </select>
      </div>
      <label className="flex items-center justify-between text-[10px] text-[var(--vm-text-secondary)] cursor-pointer">
        <span>Selection Only</span>
        <input type="checkbox" checked={selectionOnly} onChange={(e) => setSelectionOnly(e.target.checked)} />
      </label>
      <div className="space-y-1">
        {rows.map((r) => (
          <div key={r.label} className="flex items-center justify-between gap-2 py-1 border-b border-[var(--vm-border-subtle)]">
            <span className="text-[var(--vm-text-muted)] truncate">{r.label}</span>
            <span className="font-mono-tabular text-[var(--vm-text-primary)] shrink-0">{r.value}</span>
          </div>
        ))}
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 8. Flattener Preview Panel                                                 */
/* -------------------------------------------------------------------------- */
export const FlattenerPreviewPanel: React.FC<IllustratorPanelProps> = ({
  doc,
  view,
  setView,
  setSelectedIds,
}) => {
  const analysis = useMemo(() => analyzeDocumentFlattening(doc), [doc]);
  const fp = view?.flattenerPreview ?? { enabled: false, highlight: 'transparent' as const };

  const targetIds =
    fp.highlight === 'transparent'
      ? analysis.transparentIds
      : fp.highlight === 'raster-affected'
        ? analysis.rasterAffectedIds
        : fp.highlight === 'overprint'
          ? analysis.overprintIds
          : fp.highlight === 'all-affected'
            ? analysis.allAffectedIds
            : [];

  return (
    <div className="p-2.5 space-y-2.5 text-xs">
      <label className="flex items-center justify-between text-[11px] font-medium cursor-pointer p-1.5 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)]">
        <span>Highlight Overlay on Canvas</span>
        <input
          type="checkbox"
          checked={fp.enabled}
          onChange={(e) =>
            setView?.((v) => ({
              ...v,
              flattenerPreview: { ...fp, enabled: e.target.checked },
            }))
          }
        />
      </label>

      <select
        value={fp.highlight}
        onChange={(e) =>
          setView?.((v) => ({
            ...v,
            flattenerPreview: {
              ...fp,
              enabled: e.target.value !== 'none' ? fp.enabled : false,
              highlight: e.target.value as typeof fp.highlight,
            },
          }))
        }
        className="w-full px-2 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] text-[11px]"
      >
        <option value="none">None</option>
        <option value="transparent">Transparent Objects</option>
        <option value="raster-affected">Raster-Affected Areas</option>
        <option value="overprint">Overprinted Objects</option>
        <option value="all-affected">All Affected Objects</option>
      </select>

      <div className="grid grid-cols-3 gap-1 text-center font-mono-tabular">
        <div className="p-1.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)]">
          <div className="text-[12px] text-rose-400">{analysis.transparentIds.length}</div>
          <div className="text-[9px] text-[var(--vm-text-muted)]">Transp.</div>
        </div>
        <div className="p-1.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)]">
          <div className="text-[12px] text-amber-400">{analysis.rasterAffectedIds.length}</div>
          <div className="text-[9px] text-[var(--vm-text-muted)]">Raster FX</div>
        </div>
        <div className="p-1.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)]">
          <div className="text-[12px] text-sky-400">{analysis.overprintIds.length}</div>
          <div className="text-[9px] text-[var(--vm-text-muted)]">Overprint</div>
        </div>
      </div>

      <button
        type="button"
        disabled={targetIds.length === 0}
        onClick={() => setSelectedIds(targetIds)}
        className="w-full py-1.5 rounded bg-sky-600 hover:bg-sky-500 text-white text-[11px] font-medium disabled:opacity-40 flex items-center justify-center gap-1"
      >
        <RefreshCw className="w-3 h-3" /> Select {targetIds.length} Highlighted Object(s)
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
/* 10. Info Panel (Live Cursor + Selected Object Readout)                     */
/* -------------------------------------------------------------------------- */
export const InfoPanel: React.FC<IllustratorPanelProps> = ({
  doc,
  selectedObjects,
  cursorWorld,
}) => {
  const obj = selectedObjects[0];
  const fillHex = obj?.fill.type === 'solid' ? normalizeHex(obj.fill.color) : obj?.fill.type ?? '—';
  const strokeHex = obj?.stroke.type === 'solid' ? normalizeHex(obj.stroke.color) : obj?.stroke.type ?? '—';
  const cmyk = obj?.fill.type === 'solid' ? hexToCmyk(obj.fill.color) : null;

  return (
    <div className="p-2.5 space-y-2 text-xs font-mono-tabular">
      <div className="grid grid-cols-2 gap-1.5 p-2 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)]">
        <div><span className="text-[var(--vm-text-muted)]">X: </span>{obj ? Math.round(obj.x) : Math.round(cursorWorld?.x ?? 0)} {doc.units}</div>
        <div><span className="text-[var(--vm-text-muted)]">Y: </span>{obj ? Math.round(obj.y) : Math.round(cursorWorld?.y ?? 0)} {doc.units}</div>
        <div><span className="text-[var(--vm-text-muted)]">W: </span>{obj ? Math.round(obj.width) : '—'} {obj ? doc.units : ''}</div>
        <div><span className="text-[var(--vm-text-muted)]">H: </span>{obj ? Math.round(obj.height) : '—'} {obj ? doc.units : ''}</div>
      </div>

      <div className="space-y-1 text-[11px]">
        <div className="flex justify-between py-0.5 border-b border-[var(--vm-border-subtle)]">
          <span className="text-[var(--vm-text-muted)]">Angle</span>
          <span>{obj ? `${Math.round(obj.rotation)}°` : '0°'}</span>
        </div>
        <div className="flex justify-between py-0.5 border-b border-[var(--vm-border-subtle)]">
          <span className="text-[var(--vm-text-muted)]">Fill</span>
          <span>{fillHex}</span>
        </div>
        <div className="flex justify-between py-0.5 border-b border-[var(--vm-border-subtle)]">
          <span className="text-[var(--vm-text-muted)]">Stroke</span>
          <span>{strokeHex}{obj ? ` (${obj.stroke.width}px)` : ''}</span>
        </div>
        {cmyk && (
          <div className="flex justify-between py-0.5 border-b border-[var(--vm-border-subtle)]">
            <span className="text-[var(--vm-text-muted)]">CMYK</span>
            <span>{cmyk.c}/{cmyk.m}/{cmyk.y}/{cmyk.k}%</span>
          </div>
        )}
        <div className="flex justify-between py-0.5">
          <span className="text-[var(--vm-text-muted)]">Selection</span>
          <span>{selectedObjects.length} item(s)</span>
        </div>
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 11. Libraries Panel (Local Persistent Asset Collections)                   */
/* -------------------------------------------------------------------------- */
export const LibrariesPanel: React.FC<IllustratorPanelProps> = ({
  selectedObjects,
  onAddObjects,
  onUpdateSelected,
  onStatus,
}) => {
  const [libs, setLibs] = useState<AssetLibraryCollection[]>(() => loadLocalLibraries());
  const [activeLibId, setActiveLibId] = useState<string>(() => libs[0]?.id ?? '');
  const [newLibName, setNewLibName] = useState('');

  useEffect(() => {
    saveLocalLibraries(libs);
  }, [libs]);

  const activeLib = libs.find((l) => l.id === activeLibId) ?? libs[0];

  return (
    <div className="p-2.5 space-y-2.5 text-xs">
      <div className="flex gap-1">
        <select
          value={activeLib?.id ?? ''}
          onChange={(e) => setActiveLibId(e.target.value)}
          className="flex-1 min-w-0 px-2 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] text-[11px]"
        >
          {libs.map((l) => (
            <option key={l.id} value={l.id}>{l.name}</option>
          ))}
        </select>
      </div>

      <div className="flex gap-1">
        <input
          type="text"
          value={newLibName}
          onChange={(e) => setNewLibName(e.target.value)}
          placeholder="New library name..."
          className="flex-1 min-w-0 px-2 py-1 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] text-[10px]"
        />
        <button
          type="button"
          onClick={() => {
            const nm = newLibName.trim();
            if (!nm) return;
            const created: AssetLibraryCollection = { id: nextId('lib'), name: nm, items: [] };
            setLibs((prev) => [created, ...prev]);
            setActiveLibId(created.id);
            setNewLibName('');
          }}
          className="px-2 py-1 rounded bg-sky-600 text-white text-[10px]"
        >
          + Lib
        </button>
      </div>

      {activeLib && (
        <>
          <div className="grid grid-cols-2 gap-1">
            <button
              type="button"
              disabled={selectedObjects.length === 0}
              onClick={() => {
                const obj = selectedObjects[0];
                if (!obj || obj.fill.type !== 'solid') return;
                setLibs((prev) =>
                  prev.map((l) =>
                    l.id === activeLib.id
                      ? {
                          ...l,
                          items: [
                            { id: nextId('li'), name: obj.fill.color, kind: 'color', color: normalizeHex(obj.fill.color), createdAt: new Date().toISOString() },
                            ...l.items,
                          ],
                        }
                      : l
                  )
                );
              }}
              className="py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] text-[10px] disabled:opacity-40"
            >
              + Save Color
            </button>
            <button
              type="button"
              disabled={selectedObjects.length === 0}
              onClick={() => {
                const obj = selectedObjects[0];
                if (!obj) return;
                setLibs((prev) =>
                  prev.map((l) =>
                    l.id === activeLib.id
                      ? {
                          ...l,
                          items: [
                            { id: nextId('li'), name: obj.name, kind: 'object', objectSnapshot: structuredClone(obj), createdAt: new Date().toISOString() },
                            ...l.items,
                          ],
                        }
                      : l
                  )
                );
              }}
              className="py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] text-[10px] disabled:opacity-40"
            >
              + Save Graphic
            </button>
          </div>

          <div className="space-y-1 max-h-56 overflow-y-auto">
            {activeLib.items.map((item) => (
              <div
                key={item.id}
                className="px-2 py-1.5 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] flex items-center justify-between gap-2"
              >
                <button
                  type="button"
                  onClick={() => {
                    if (item.kind === 'color' && item.color) {
                      onUpdateSelected((o) => ({ fill: { ...o.fill, type: 'solid', color: item.color! } }), 'Apply Library Color');
                    } else if (item.kind === 'object' && item.objectSnapshot) {
                      const clone = structuredClone(item.objectSnapshot);
                      clone.id = nextId(clone.type);
                      clone.x += 24;
                      clone.y += 24;
                      onAddObjects([clone], true, `Place ${item.name}`);
                    }
                    onStatus?.(`Applied "${item.name}" from library`);
                  }}
                  className="flex items-center gap-2 min-w-0 flex-1 text-left"
                >
                  {item.kind === 'color' ? (
                    <span className="w-4 h-4 rounded-xs border border-black/25 shrink-0" style={{ backgroundColor: item.color }} />
                  ) : (
                    <Layers className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                  )}
                  <span className="truncate text-[11px]">{item.name}</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setLibs((prev) =>
                      prev.map((l) => (l.id === activeLib.id ? { ...l, items: l.items.filter((x) => x.id !== item.id) } : l))
                    )
                  }
                  className="text-rose-400"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
        </>
      )}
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

/* -------------------------------------------------------------------------- */
/* 13. Navigator Panel                                                        */
/* -------------------------------------------------------------------------- */
export const NavigatorPanel: React.FC<IllustratorPanelProps> = ({
  doc,
  activeArtboard,
  view,
  setView,
  onZoomFit,
}) => {
  const mapRef = useRef<SVGSVGElement>(null);
  const zoom = Math.max(0.05, Number.isFinite(view?.zoom) ? view!.zoom : 1);
  const pad = 40;
  const vw = activeArtboard.width + pad * 2;
  const vh = activeArtboard.height + pad * 2;

  const panToClient = (e: React.MouseEvent<SVGSVGElement>) => {
    const svg = mapRef.current;
    if (!svg || !setView) return;
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const wx = activeArtboard.x - pad + ((e.clientX - rect.left) / rect.width) * vw;
    const wy = activeArtboard.y - pad + ((e.clientY - rect.top) / rect.height) * vh;
    setView((v) => ({
      ...v,
      panX: -(wx - activeArtboard.width / 2) * v.zoom,
      panY: -(wy - activeArtboard.height / 2) * v.zoom,
    }));
  };

  const objs = Object.values(doc.objects).filter((o) => o.visible);

  return (
    <div className="p-2.5 space-y-2 text-xs">
      <svg
        ref={mapRef}
        viewBox={`${activeArtboard.x - pad} ${activeArtboard.y - pad} ${vw} ${vh}`}
        onClick={panToClient}
        className="w-full h-36 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] cursor-crosshair"
      >
        <rect
          x={activeArtboard.x}
          y={activeArtboard.y}
          width={activeArtboard.width}
          height={activeArtboard.height}
          fill={activeArtboard.background === 'transparent' ? '#1e293b' : '#ffffff'}
          stroke="#475569"
          strokeWidth={2}
        />
        {objs.map((o) => (
          <rect
            key={o.id}
            x={o.x}
            y={o.y}
            width={Math.max(2, o.width)}
            height={Math.max(2, o.height)}
            fill={o.fill.type === 'solid' ? o.fill.color : '#38bdf8'}
            opacity={Math.max(0.2, o.opacity)}
          />
        ))}
        <rect
          x={activeArtboard.x + activeArtboard.width / 2 - (activeArtboard.width / zoom) / 2 - (view?.panX ?? 0) / zoom}
          y={activeArtboard.y + activeArtboard.height / 2 - (activeArtboard.height / zoom) / 2 - (view?.panY ?? 0) / zoom}
          width={activeArtboard.width / zoom}
          height={activeArtboard.height / zoom}
          fill="none"
          stroke="#ef4444"
          strokeWidth={Math.max(3, vw / 90)}
        />
      </svg>

      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => setView?.((v) => ({ ...v, zoom: Math.max(0.1, v.zoom / 1.25) }))}
          className="p-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)]"
        >
          <ZoomOut className="w-3 h-3" />
        </button>
        <input
          type="range"
          min={0.1}
          max={4}
          step={0.05}
          value={Math.min(4, Math.max(0.1, zoom))}
          onChange={(e) => setView?.((v) => ({ ...v, zoom: Number(e.target.value) }))}
          className="flex-1"
        />
        <button
          type="button"
          onClick={() => setView?.((v) => ({ ...v, zoom: Math.min(8, v.zoom * 1.25) }))}
          className="p-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)]"
        >
          <ZoomIn className="w-3 h-3" />
        </button>
      </div>
      <div className="flex items-center justify-between text-[10px] font-mono-tabular">
        <span>{Math.round(zoom * 100)}%</span>
        {onZoomFit && (
          <button
            type="button"
            onClick={onZoomFit}
            className="px-2 py-0.5 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] hover:border-sky-500"
          >
            Fit Artboard
          </button>
        )}
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 14. Pattern Options Panel                                                  */
/* -------------------------------------------------------------------------- */
export const PatternOptionsPanel: React.FC<IllustratorPanelProps> = ({
  doc,
  selectedObjects,
  onCommitDoc,
  onUpdateSelected,
  onStatus,
}) => {
  const [name, setName] = useState('Custom Pattern');
  const [tileMode, setTileMode] = useState<PatternTileMode>('grid');
  const [tileW, setTileW] = useState(64);
  const [tileH, setTileH] = useState(64);

  const patterns = Object.values(doc.patterns ?? BUILTIN_PATTERNS);

  return (
    <div className="p-2.5 space-y-2.5 text-xs">
      <div className="space-y-1.5 pb-2 border-b border-[var(--vm-border-subtle)]">
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Pattern name..."
          className="w-full px-2 py-1 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] text-[11px]"
        />
        <select
          value={tileMode}
          onChange={(e) => setTileMode(e.target.value as PatternTileMode)}
          className="w-full px-2 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] text-[11px]"
        >
          <option value="grid">Grid</option>
          <option value="brick-row">Brick by Row</option>
          <option value="brick-col">Brick by Column</option>
          <option value="hex">Hex by Column</option>
        </select>
        <div className="grid grid-cols-2 gap-1.5 text-[10px]">
          <label>
            Width
            <input type="number" min={16} max={512} value={tileW} onChange={(e) => setTileW(Number(e.target.value) || 64)} className="w-full px-1.5 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] font-mono-tabular" />
          </label>
          <label>
            Height
            <input type="number" min={16} max={512} value={tileH} onChange={(e) => setTileH(Number(e.target.value) || 64)} className="w-full px-1.5 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] font-mono-tabular" />
          </label>
        </div>
        <button
          type="button"
          disabled={selectedObjects.length === 0}
          onClick={() => {
            const pat = createPatternFromObjects(selectedObjects, name || 'Custom Pattern', tileMode);
            if (!pat) return;
            pat.width = Math.max(16, tileW);
            pat.height = Math.max(16, tileH);
            onCommitDoc((d) => {
              d.patterns = { ...(d.patterns ?? BUILTIN_PATTERNS), [pat.id]: pat };
            }, `Create Pattern: ${pat.name}`);
            onStatus?.(`Saved pattern "${pat.name}"`);
          }}
          className="w-full py-1.5 rounded bg-sky-600 hover:bg-sky-500 text-white text-[11px] font-medium disabled:opacity-40"
        >
          Save Selection as Pattern
        </button>
      </div>

      <div className="grid grid-cols-3 gap-1.5 max-h-48 overflow-y-auto">
        {patterns.map((pat) => {
          const uri = `data:image/svg+xml;utf8,${encodeURIComponent(
            `<svg xmlns="http://www.w3.org/2000/svg" width="${pat.width}" height="${pat.height}" viewBox="0 0 ${pat.width} ${pat.height}"><defs>${renderPatternDefToSvg(pat, 'pp')}</defs><rect width="100%" height="100%" fill="url(#pp)" /></svg>`
          )}`;
          return (
            <button
              key={pat.id}
              type="button"
              title={`${pat.name} (${pat.tileMode})`}
              onClick={() =>
                onUpdateSelected(
                  (o) => ({ fill: { ...o.fill, type: 'pattern', patternId: pat.id, patternScale: 1, patternRotation: 0 } }),
                  `Apply Pattern: ${pat.name}`
                )
              }
              className="aspect-square rounded border border-[var(--vm-border)] hover:border-sky-500 bg-white overflow-hidden"
              style={{ backgroundImage: `url("${uri}")`, backgroundSize: '36px 36px' }}
            />
          );
        })}
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 15. Separations Preview Panel                                              */
/* -------------------------------------------------------------------------- */
export const SeparationsPreviewPanel: React.FC<IllustratorPanelProps> = ({
  doc,
  view,
  setView,
}) => {
  const sep = view?.separationsPreview ?? {
    enabled: false,
    overprintPreview: false,
    plates: { cyan: true, magenta: true, yellow: true, black: true },
  };
  const colorsWithSpot = useMemo(() => {
    const out: Array<{ hex: string; isSpot?: boolean; spotName?: string }> = [];
    for (const o of Object.values(doc.objects)) {
      if (o.fill.type === 'solid') {
        const sw = doc.swatches.find((s) => s.id === o.fill.globalSwatchId);
        out.push({ hex: o.fill.color, isSpot: sw?.isSpot, spotName: sw?.name });
      }
      if (o.stroke.type === 'solid' && o.stroke.width > 0) {
        out.push({ hex: o.stroke.color });
      }
    }
    return out;
  }, [doc]);

  const report = useMemo(() => analyzeDocumentInkSeparations(colorsWithSpot, doc.iccProfile ?? 'swop-v2'), [colorsWithSpot, doc.iccProfile]);

  const togglePlate = (key: keyof typeof sep.plates) => {
    setView?.((v) => ({
      ...v,
      separationsPreview: {
        ...sep,
        enabled: true,
        plates: { ...sep.plates, [key]: !sep.plates[key] },
      },
    }));
  };

  return (
    <div className="p-2.5 space-y-2 text-xs">
      <label className="flex items-center justify-between p-1.5 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] cursor-pointer">
        <span className="text-[11px] font-medium">Overprint Preview</span>
        <input
          type="checkbox"
          checked={sep.overprintPreview}
          onChange={(e) =>
            setView?.((v) => ({
              ...v,
              viewMode: e.target.checked ? 'overprint' : 'preview',
              separationsPreview: { ...sep, enabled: e.target.checked, overprintPreview: e.target.checked },
            }))
          }
        />
      </label>

      <div className="space-y-1">
        {([
          ['cyan', 'Process Cyan', '#06b6d4'],
          ['magenta', 'Process Magenta', '#ec4899'],
          ['yellow', 'Process Yellow', '#eab308'],
          ['black', 'Process Black', '#1e293b'],
        ] as const).map(([key, label, swatch]) => {
          const stat = report.plates.find((p) => p.plateName.toLowerCase().includes(key));
          const on = sep.plates[key];
          return (
            <button
              key={key}
              type="button"
              onClick={() => togglePlate(key)}
              className={`w-full px-2 py-1.5 rounded border flex items-center justify-between ${
                on ? 'bg-[var(--vm-bg-elevated)] border-[var(--vm-border)]' : 'bg-[var(--vm-bg-app)] border-[var(--vm-border-subtle)] opacity-50'
              }`}
            >
              <span className="flex items-center gap-2 text-[11px]">
                {on ? <Eye className="w-3 h-3 text-sky-400" /> : <EyeOff className="w-3 h-3 text-[var(--vm-text-muted)]" />}
                <span className="w-2.5 h-2.5 rounded-full border border-white/20" style={{ backgroundColor: swatch }} />
                <span>{label}</span>
              </span>
              <span className="font-mono-tabular text-[10px]">{stat?.maxCoveragePct ?? 0}%</span>
            </button>
          );
        })}
      </div>

      <div className={`p-2 rounded border text-[10px] font-mono-tabular flex justify-between ${report.tacWarning ? 'bg-rose-500/10 border-rose-500/40 text-rose-300' : 'bg-[var(--vm-bg-app)] border-[var(--vm-border)]'}`}>
        <span>Max Total Ink (TAC)</span>
        <span>{report.maxTacPct}%</span>
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 16. SVG Interactivity Panel                                                */
/* -------------------------------------------------------------------------- */
export const SvgInteractivityPanel: React.FC<IllustratorPanelProps> = ({
  selectedObjects,
  onUpdateSelected,
  onStatus,
}) => {
  const [event, setEvent] = useState<(typeof ALLOWED_SVG_EVENTS)[number]>('onclick');
  const [handler, setHandler] = useState('');
  const obj = selectedObjects[0];
  const events = obj?.svgEvents ?? [];

  return (
    <div className="p-2.5 space-y-2.5 text-xs">
      {!obj ? (
        <div className="p-2 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] text-[11px] text-[var(--vm-text-muted)]">
          Select an object to attach interactive SVG DOM event handlers.
        </div>
      ) : (
        <>
          <select
            value={event}
            onChange={(e) => setEvent(e.target.value as typeof event)}
            className="w-full px-2 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] text-[11px]"
          >
            {ALLOWED_SVG_EVENTS.map((ev) => (
              <option key={ev} value={ev}>{ev}</option>
            ))}
          </select>
          <input
            type="text"
            value={handler}
            onChange={(e) => setHandler(e.target.value)}
            placeholder="e.g. handleCardClick(evt)"
            className="w-full px-2 py-1 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] font-mono-tabular text-[11px]"
          />
          <button
            type="button"
            disabled={!handler.trim()}
            onClick={() => {
              onUpdateSelected(
                (item) => ({
                  svgEvents: [...(item.svgEvents ?? []), { id: nextId('ev'), event, handler: handler.trim() }],
                }),
                `Add SVG Event ${event}`
              );
              setHandler('');
              onStatus?.(`Attached ${event} handler`);
            }}
            className="w-full py-1.5 rounded bg-sky-600 hover:bg-sky-500 text-white text-[11px] font-medium disabled:opacity-40"
          >
            + Attach Event
          </button>

          <div className="space-y-1">
            {events.map((ev) => (
              <div key={ev.id} className="px-2 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] flex items-center justify-between gap-2 text-[10px] font-mono-tabular">
                <span className="truncate">
                  <span className="text-sky-300">{ev.event}</span>=&quot;{ev.handler}&quot;
                </span>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateSelected(
                      (item) => ({ svgEvents: (item.svgEvents ?? []).filter((x) => x.id !== ev.id) }),
                      'Remove SVG Event'
                    )
                  }
                  className="text-rose-400"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 17. Symbols Panel                                                          */
/* -------------------------------------------------------------------------- */
export const SymbolsPanel: React.FC<IllustratorPanelProps> = ({
  doc,
  selectedObjects,
  onCreateSymbol,
  onInsertSymbol,
  onSyncSymbol,
  onUnlinkSymbol,
}) => {
  const [symName, setSymName] = useState('');
  const symbols = Object.values(doc.symbols ?? {});
  const selectedSymId = selectedObjects[0]?.symbolId;

  return (
    <div className="p-2.5 space-y-2.5 text-xs">
      <div className="flex gap-1">
        <input
          type="text"
          value={symName}
          onChange={(e) => setSymName(e.target.value)}
          placeholder="Symbol name..."
          className="flex-1 min-w-0 px-2 py-1 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] text-[11px]"
        />
        <button
          type="button"
          disabled={selectedObjects.length === 0 || !onCreateSymbol}
          onClick={() => {
            onCreateSymbol?.(symName.trim() || undefined);
            setSymName('');
          }}
          className="px-2 py-1 rounded bg-sky-600 hover:bg-sky-500 text-white text-[11px] disabled:opacity-40"
        >
          + New
        </button>
      </div>

      {selectedSymId && (
        <div className="grid grid-cols-2 gap-1">
          <button
            type="button"
            onClick={() => onSyncSymbol?.(selectedSymId)}
            className="py-1 rounded bg-emerald-600/20 border border-emerald-500/40 text-emerald-300 text-[10px]"
          >
            Sync Instances
          </button>
          <button
            type="button"
            onClick={() => onUnlinkSymbol?.()}
            className="py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] text-[10px]"
          >
            Break Link
          </button>
        </div>
      )}

      {symbols.length === 0 ? (
        <div className="p-2 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] text-[11px] text-[var(--vm-text-muted)]">
          No document symbols yet. Select artwork and click &quot;+ New&quot; to register a reusable symbol.
        </div>
      ) : (
        <div className="space-y-1 max-h-60 overflow-y-auto">
          {symbols.map((sym) => (
            <div key={sym.id} className="px-2 py-1.5 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[11px] font-medium truncate">{sym.name}</div>
                <div className="text-[9px] font-mono-tabular text-[var(--vm-text-muted)]">{Math.round(sym.width)}×{Math.round(sym.height)}px</div>
              </div>
              <button
                type="button"
                onClick={() => onInsertSymbol?.(sym.id)}
                className="px-2 py-0.5 rounded bg-sky-600 hover:bg-sky-500 text-white text-[10px]"
              >
                Place
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 18. Transparency Panel                                                     */
/* -------------------------------------------------------------------------- */
export const TransparencyPanel: React.FC<IllustratorPanelProps> = ({
  selectedObjects,
  onUpdateSelected,
}) => {
  const obj = selectedObjects[0];
  if (!obj) {
    return (
      <div className="p-2.5 text-[11px] text-[var(--vm-text-muted)]">
        Select an object to adjust opacity, blend mode, or opacity mask.
      </div>
    );
  }
  const om = obj.opacityMask;

  return (
    <div className="p-2.5 space-y-2.5 text-xs">
      <label className="block space-y-1">
        <div className="flex justify-between text-[11px]">
          <span>Opacity</span>
          <span className="font-mono-tabular">{Math.round(obj.opacity * 100)}%</span>
        </div>
        <input
          type="range"
          min={0}
          max={1}
          step={0.01}
          value={obj.opacity}
          onChange={(e) => onUpdateSelected({ opacity: Number(e.target.value) }, 'Opacity')}
          className="w-full"
        />
      </label>

      <label className="block space-y-1">
        <span className="text-[10px] text-[var(--vm-text-secondary)]">Blend Mode</span>
        <select
          value={obj.blendMode}
          onChange={(e) => onUpdateSelected({ blendMode: e.target.value as BlendModeType }, 'Blend Mode')}
          className="w-full px-2 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] text-[11px] capitalize"
        >
          {(['normal', 'multiply', 'screen', 'overlay', 'darken', 'lighten'] as const).map((m) => (
            <option key={m} value={m}>{m}</option>
          ))}
        </select>
      </label>

      <div className="pt-2 border-t border-[var(--vm-border-subtle)] space-y-1.5">
        <button
          type="button"
          onClick={() =>
            onUpdateSelected(
              (item) => ({
                opacityMask: item.opacityMask?.enabled
                  ? undefined
                  : { enabled: true, mode: 'luminance', invert: false, clip: true, gradientAngle: 90, startOpacity: 1, endOpacity: 0 },
              }),
              'Toggle Opacity Mask'
            )
          }
          className="w-full py-1.5 rounded bg-sky-600/20 border border-sky-500/40 text-sky-300 text-[11px] font-medium"
        >
          {om?.enabled ? 'Release Opacity Mask' : 'Make Opacity Mask'}
        </button>

        {om?.enabled && (
          <div className="grid grid-cols-2 gap-1.5 text-[10px]">
            <label className="flex items-center gap-1 cursor-pointer">
              <input
                type="checkbox"
                checked={om.clip}
                onChange={(e) => onUpdateSelected({ opacityMask: { ...om, clip: e.target.checked } }, 'Mask Clip')}
              />
              <span>Clip</span>
            </label>
            <label className="flex items-center gap-1 cursor-pointer">
              <input
                type="checkbox"
                checked={om.invert}
                onChange={(e) => onUpdateSelected({ opacityMask: { ...om, invert: e.target.checked } }, 'Invert Mask')}
              />
              <span>Invert Mask</span>
            </label>
          </div>
        )}
      </div>

      <div className="space-y-1 pt-1 border-t border-[var(--vm-border-subtle)] text-[11px]">
        <label className="flex items-center justify-between cursor-pointer">
          <span>Isolate Blending</span>
          <input type="checkbox" checked={Boolean(obj.isolateBlending)} onChange={(e) => onUpdateSelected({ isolateBlending: e.target.checked }, 'Isolate Blending')} />
        </label>
        <label className="flex items-center justify-between cursor-pointer">
          <span>Knockout Group</span>
          <input type="checkbox" checked={Boolean(obj.knockoutGroup)} onChange={(e) => onUpdateSelected({ knockoutGroup: e.target.checked }, 'Knockout Group')} />
        </label>
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 19. Type > Character Styles Panel                                          */
/* -------------------------------------------------------------------------- */
export const CharacterStylesPanel: React.FC<IllustratorPanelProps> = ({
  doc,
  selectedObjects,
  onCommitDoc,
  onUpdateSelected,
}) => {
  const [name, setName] = useState('');
  const textObj = selectedObjects.find((o) => o.type === 'text');
  const styles = doc.charStyles ?? [];

  return (
    <div className="p-2.5 space-y-2 text-xs">
      <div className="flex gap-1">
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Character style name..."
          className="flex-1 min-w-0 px-2 py-1 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] text-[11px]"
        />
        <button
          type="button"
          disabled={!textObj}
          onClick={() => {
            if (!textObj) return;
            const preset: CharacterStylePreset = {
              id: nextId('cs'),
              name: name.trim() || `Char Style ${styles.length + 1}`,
              fontFamily: textObj.fontFamily ?? 'Inter',
              fontSize: textObj.fontSize ?? 24,
              fontWeight: textObj.fontWeight ?? 400,
              fontStyle: textObj.fontStyle ?? 'normal',
              letterSpacing: textObj.letterSpacing ?? 0,
              lineHeight: textObj.lineHeight ?? 1.3,
              color: textObj.fill.type === 'solid' ? normalizeHex(textObj.fill.color) : '#0F172A',
              textDecoration: textObj.textDecoration ?? 'none',
            };
            onCommitDoc((d) => {
              d.charStyles = [preset, ...(d.charStyles ?? [])];
            }, `Save Character Style: ${preset.name}`);
            setName('');
          }}
          className="px-2 py-1 rounded bg-sky-600 text-white text-[10px] disabled:opacity-40"
        >
          + New
        </button>
      </div>

      {styles.length === 0 ? (
        <div className="text-[11px] text-[var(--vm-text-muted)] py-2">Select text and click + New to save a reusable character style.</div>
      ) : (
        <div className="space-y-1">
          {styles.map((st) => (
            <div key={st.id} className="px-2 py-1.5 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] flex items-center justify-between gap-2">
              <button
                type="button"
                disabled={!textObj}
                onClick={() =>
                  onUpdateSelected(
                    (o) =>
                      o.type === 'text'
                        ? {
                            charStyleId: st.id,
                            fontFamily: st.fontFamily,
                            fontSize: st.fontSize,
                            fontWeight: st.fontWeight,
                            fontStyle: st.fontStyle,
                            letterSpacing: st.letterSpacing,
                            lineHeight: st.lineHeight,
                            textDecoration: st.textDecoration,
                            fill: { ...o.fill, type: 'solid', color: st.color },
                          }
                        : {},
                    `Apply Char Style: ${st.name}`
                  )
                }
                className="flex-1 text-left min-w-0 disabled:opacity-40"
              >
                <div className="font-medium truncate">{st.name}</div>
                <div className="text-[9px] text-[var(--vm-text-muted)] font-mono-tabular">{st.fontFamily} · {st.fontSize}px</div>
              </button>
              <button
                type="button"
                onClick={() =>
                  onCommitDoc((d) => {
                    d.charStyles = (d.charStyles ?? []).filter((x) => x.id !== st.id);
                  }, 'Delete Character Style')
                }
                className="text-rose-400"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 20. Type > Paragraph Styles Panel                                          */
/* -------------------------------------------------------------------------- */
export const ParagraphStylesPanel: React.FC<IllustratorPanelProps> = ({
  doc,
  selectedObjects,
  onCommitDoc,
  onUpdateSelected,
}) => {
  const [name, setName] = useState('');
  const textObj = selectedObjects.find((o) => o.type === 'text');
  const styles = doc.paraStyles ?? [];

  return (
    <div className="p-2.5 space-y-2 text-xs">
      <div className="flex gap-1">
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Paragraph style name..."
          className="flex-1 min-w-0 px-2 py-1 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] text-[11px]"
        />
        <button
          type="button"
          disabled={!textObj}
          onClick={() => {
            if (!textObj) return;
            const preset: ParagraphStylePreset = {
              id: nextId('ps'),
              name: name.trim() || `Para Style ${styles.length + 1}`,
              textAlign: textObj.textAlign ?? 'left',
              paragraphSpacing: textObj.paragraphSpacing ?? 0,
              lineHeight: textObj.lineHeight ?? 1.35,
              listStyle: textObj.listStyle ?? 'none',
              textInset: textObj.textInset ?? 0,
            };
            onCommitDoc((d) => {
              d.paraStyles = [preset, ...(d.paraStyles ?? [])];
            }, `Save Paragraph Style: ${preset.name}`);
            setName('');
          }}
          className="px-2 py-1 rounded bg-sky-600 text-white text-[10px] disabled:opacity-40"
        >
          + New
        </button>
      </div>

      {styles.length === 0 ? (
        <div className="text-[11px] text-[var(--vm-text-muted)] py-2">Select text and click + New to save a reusable paragraph style.</div>
      ) : (
        <div className="space-y-1">
          {styles.map((st) => (
            <div key={st.id} className="px-2 py-1.5 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] flex items-center justify-between gap-2">
              <button
                type="button"
                disabled={!textObj}
                onClick={() =>
                  onUpdateSelected(
                    (o) =>
                      o.type === 'text'
                        ? {
                            paraStyleId: st.id,
                            textAlign: st.textAlign,
                            paragraphSpacing: st.paragraphSpacing,
                            lineHeight: st.lineHeight,
                            listStyle: st.listStyle,
                            textInset: st.textInset,
                          }
                        : {},
                    `Apply Para Style: ${st.name}`
                  )
                }
                className="flex-1 text-left min-w-0 disabled:opacity-40"
              >
                <div className="font-medium truncate">{st.name}</div>
                <div className="text-[9px] text-[var(--vm-text-muted)] font-mono-tabular capitalize">{st.textAlign} · LH {st.lineHeight}</div>
              </button>
              <button
                type="button"
                onClick={() =>
                  onCommitDoc((d) => {
                    d.paraStyles = (d.paraStyles ?? []).filter((x) => x.id !== st.id);
                  }, 'Delete Paragraph Style')
                }
                className="text-rose-400"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 21. Type > OpenType Panel                                                  */
/* -------------------------------------------------------------------------- */
export const OpenTypePanel: React.FC<IllustratorPanelProps> = ({
  selectedObjects,
  onUpdateSelected,
}) => {
  const textObj = selectedObjects.find((o) => o.type === 'text');
  const ot = textObj?.openTypeFeatures ?? {};

  const toggle = (key: keyof NonNullable<VectorObject['openTypeFeatures']>) => {
    if (!textObj) return;
    onUpdateSelected(
      (o) => ({
        openTypeFeatures: {
          ...o.openTypeFeatures,
          [key]: !(o.openTypeFeatures?.[key]),
        },
      }),
      `OpenType ${String(key)}`
    );
  };

  return (
    <div className="p-2.5 space-y-2 text-xs">
      {!textObj ? (
        <div className="text-[11px] text-[var(--vm-text-muted)]">Select a text object to toggle OpenType typography features.</div>
      ) : (
        <div className="grid grid-cols-2 gap-1.5">
          {([
            ['ligatures', 'fi Ligatures'],
            ['contextualAlternates', 'Contextual Alt'],
            ['smallCaps', 'Small Caps'],
            ['oldstyleNums', 'Oldstyle Figs'],
            ['tabularNums', 'Tabular Figs'],
            ['swash', 'Swash'],
            ['fractions', 'Fractions ½'],
            ['ordinals', 'Ordinals 1st'],
            ['titling', 'Titling Alt'],
          ] as const).map(([key, label]) => {
            const on = Boolean(ot[key]);
            return (
              <button
                key={key}
                type="button"
                onClick={() => toggle(key)}
                className={`py-1.5 px-2 rounded border text-[10px] font-medium flex items-center justify-between ${
                  on ? 'bg-sky-600/20 border-sky-500 text-sky-300' : 'bg-[var(--vm-bg-elevated)] border-[var(--vm-border)]'
                }`}
              >
                <span className="truncate">{label}</span>
                {on && <Check className="w-2.5 h-2.5 shrink-0" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 22. Type > Glyphs Panel                                                    */
/* -------------------------------------------------------------------------- */
export const GlyphsPanel: React.FC<IllustratorPanelProps> = ({
  selectedObjects,
  onUpdateSelected,
  onStatus,
}) => {
  const [blockId, setBlockId] = useState(UNICODE_GLYPH_BLOCKS[0].id);
  const block = UNICODE_GLYPH_BLOCKS.find((b) => b.id === blockId) ?? UNICODE_GLYPH_BLOCKS[0];
  const textObj = selectedObjects.find((o) => o.type === 'text');

  return (
    <div className="p-2.5 space-y-2 text-xs">
      <div className="flex gap-1">
        <select
          value={blockId}
          onChange={(e) => setBlockId(e.target.value)}
          className="flex-1 px-2 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] text-[11px]"
        >
          {UNICODE_GLYPH_BLOCKS.map((b) => (
            <option key={b.id} value={b.id}>{b.label}</option>
          ))}
        </select>
        {textObj && (
          <select
            value={textObj.fontFamily ?? 'Inter'}
            onChange={(e) => onUpdateSelected({ fontFamily: e.target.value }, 'Change Font')}
            className="w-24 px-1 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] text-[10px]"
          >
            {FONT_FAMILIES.map((f) => (
              <option key={f} value={f}>{f}</option>
            ))}
          </select>
        )}
      </div>

      <div className="grid grid-cols-6 gap-1 max-h-56 overflow-y-auto">
        {block.glyphs.map((g) => (
          <button
            key={g}
            type="button"
            title={`Insert ${g}`}
            onClick={() => {
              if (textObj) {
                onUpdateSelected((o) => (o.type === 'text' ? { text: (o.text ?? '') + g } : {}), `Insert Glyph "${g}"`);
              } else {
                void copyTextSafe(g, onStatus, `Copied glyph "${g}"`);
              }
            }}
            className="h-8 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] hover:border-sky-500 text-sm flex items-center justify-center"
          >
            {g}
          </button>
        ))}
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 23. Type > Tabs Panel                                                      */
/* -------------------------------------------------------------------------- */
export const TabsPanel: React.FC<IllustratorPanelProps> = ({
  selectedObjects,
  onUpdateSelected,
}) => {
  const [align, setAlign] = useState<'left' | 'center' | 'right' | 'decimal'>('left');
  const [pos, setPos] = useState(80);
  const textObj = selectedObjects.find((o) => o.type === 'text');
  const stops = textObj?.tabStops ?? [];

  const addStop = (p: number) => {
    if (!textObj) return;
    onUpdateSelected(
      (o) => ({
        tabStops: [...(o.tabStops ?? []), { id: nextId('tab'), positionPx: Math.max(0, Math.round(p)), align }].sort(
          (a, b) => a.positionPx - b.positionPx
        ),
      }),
      'Add Tab Stop'
    );
  };

  return (
    <div className="p-2.5 space-y-2 text-xs">
      <div className="grid grid-cols-4 gap-1">
        {(['left', 'center', 'right', 'decimal'] as const).map((a) => (
          <button
            key={a}
            type="button"
            onClick={() => setAlign(a)}
            className={`py-1 rounded border text-[10px] capitalize ${
              align === a ? 'bg-sky-600/20 border-sky-500 text-sky-300' : 'bg-[var(--vm-bg-elevated)] border-[var(--vm-border)]'
            }`}
          >
            {a}
          </button>
        ))}
      </div>

      {/* Interactive Ruler Bar */}
      <div
        onClick={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          const x = ((e.clientX - rect.left) / rect.width) * 320;
          addStop(x);
        }}
        title="Click ruler to add a tab stop"
        className="relative h-7 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] cursor-pointer select-none overflow-hidden"
      >
        {[0, 40, 80, 120, 160, 200, 240, 280].map((tick) => (
          <div key={tick} style={{ left: `${(tick / 320) * 100}%` }} className="absolute bottom-0 h-2.5 border-l border-[var(--vm-text-muted)]/50">
            <span className="absolute -top-3 left-0.5 text-[8px] font-mono-tabular text-[var(--vm-text-muted)]">{tick}</span>
          </div>
        ))}
        {stops.map((st) => (
          <div
            key={st.id}
            style={{ left: `${Math.min(98, (st.positionPx / 320) * 100)}%` }}
            className="absolute bottom-0 w-1.5 h-3.5 -ml-[3px] bg-sky-500 rounded-t-xs"
            title={`${st.align} tab @ ${st.positionPx}px`}
          />
        ))}
      </div>

      <div className="flex gap-1">
        <input
          type="number"
          min={0}
          max={1000}
          value={pos}
          onChange={(e) => setPos(Number(e.target.value) || 0)}
          className="flex-1 px-2 py-1 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] font-mono-tabular text-[11px]"
        />
        <button
          type="button"
          disabled={!textObj}
          onClick={() => addStop(pos)}
          className="px-2 py-1 rounded bg-sky-600 text-white text-[10px] disabled:opacity-40"
        >
          + Add
        </button>
      </div>

      <div className="space-y-1 max-h-36 overflow-y-auto">
        {stops.map((st) => (
          <div key={st.id} className="px-2 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] flex items-center justify-between text-[10px] font-mono-tabular">
            <span className="capitalize">{st.align} · {st.positionPx}px</span>
            <button
              type="button"
              onClick={() =>
                onUpdateSelected((o) => ({ tabStops: (o.tabStops ?? []).filter((x) => x.id !== st.id) }), 'Remove Tab Stop')
              }
              className="text-rose-400"
            >
              <Trash2 className="w-3 h-3" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 24. Variables Panel (Dynamic Data-Driven Artwork + CSV Import)             */
/* -------------------------------------------------------------------------- */
export const VariablesPanel: React.FC<IllustratorPanelProps> = ({
  doc,
  selectedObjects,
  onCommitDoc,
  onStatus,
}) => {
  const [varName, setVarName] = useState('');
  const [varKind, setVarKind] = useState<'text' | 'visibility' | 'color'>('text');
  const [csvText, setCsvText] = useState('');
  const vars = doc.variables ?? [];
  const dataSets = doc.dataSets ?? [];
  const activeIdx = doc.activeDataSetIndex ?? 0;

  const stepDataSet = (delta: number) => {
    if (dataSets.length === 0) return;
    const nextIdx = (activeIdx + delta + dataSets.length) % dataSets.length;
    const ds = dataSets[nextIdx];
    onCommitDoc((d) => {
      d.activeDataSetIndex = nextIdx;
      applyVariableDataSet(d, ds);
    }, `Apply ${ds.name}`);
    onStatus?.(`Applied ${ds.name}`);
  };

  return (
    <div className="p-2.5 space-y-2.5 text-xs">
      <div className="space-y-1">
        <div className="flex gap-1">
          <input
            type="text"
            value={varName}
            onChange={(e) => setVarName(e.target.value)}
            placeholder="Variable name (e.g. Title)"
            className="flex-1 min-w-0 px-2 py-1 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] text-[10px]"
          />
          <select
            value={varKind}
            onChange={(e) => setVarKind(e.target.value as typeof varKind)}
            className="px-1.5 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] text-[10px]"
          >
            <option value="text">Text</option>
            <option value="visibility">Visible</option>
            <option value="color">Color</option>
          </select>
        </div>
        <button
          type="button"
          disabled={selectedObjects.length === 0 || !varName.trim()}
          onClick={() => {
            const obj = selectedObjects[0];
            if (!obj) return;
            onCommitDoc((d) => {
              d.variables = [...(d.variables ?? []), { id: nextId('var'), name: varName.trim(), kind: varKind, objectId: obj.id }];
            }, `Bind Variable ${varName.trim()}`);
            setVarName('');
          }}
          className="w-full py-1 rounded bg-sky-600 text-white text-[10px] font-medium disabled:opacity-40 flex items-center justify-center gap-1"
        >
          <Plus className="w-3 h-3" /> Bind to Selected Object
        </button>
      </div>

      {vars.length > 0 && (
        <div className="space-y-1 max-h-28 overflow-y-auto">
          {vars.map((v) => (
            <div key={v.id} className="px-2 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] flex items-center justify-between text-[10px]">
              <span className="truncate font-mono-tabular">{v.name} <span className="text-[var(--vm-text-muted)]">({v.kind})</span></span>
              <button
                type="button"
                onClick={() =>
                  onCommitDoc((d) => {
                    d.variables = (d.variables ?? []).filter((x) => x.id !== v.id);
                  }, 'Remove Variable')
                }
                className="text-rose-400"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </div>
          ))}
        </div>
      )}

      <div className="space-y-1 pt-2 border-t border-[var(--vm-border-subtle)]">
        <textarea
          rows={3}
          value={csvText}
          onChange={(e) => setCsvText(e.target.value)}
          placeholder={'Title,Color\n"Summer Sale","#EF4444"\n"New Drop","#0EA5E9"'}
          className="w-full p-1.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] font-mono-tabular text-[10px]"
        />
        <button
          type="button"
          disabled={!csvText.trim()}
          onClick={() => {
            const parsed = parseVariablesCsv(csvText, vars);
            if (parsed.dataSets.length === 0) {
              onStatus?.('CSV needs a header row and at least one data row');
              return;
            }
            onCommitDoc((d) => {
              d.dataSets = parsed.dataSets;
              d.activeDataSetIndex = 0;
              applyVariableDataSet(d, parsed.dataSets[0]);
            }, 'Import Variable Data Sets');
            onStatus?.(`Imported ${parsed.dataSets.length} data set(s)`);
          }}
          className="w-full py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] hover:border-sky-500 text-[10px] disabled:opacity-40"
        >
          Import CSV Data Sets
        </button>
      </div>

      {dataSets.length > 0 && (
        <div className="flex items-center justify-between gap-1 pt-1">
          <button type="button" onClick={() => stepDataSet(-1)} className="px-2 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] text-[10px]">
            ◀ Prev
          </button>
          <span className="text-[10px] font-mono-tabular">{dataSets[activeIdx]?.name ?? '—'} ({activeIdx + 1}/{dataSets.length})</span>
          <button type="button" onClick={() => stepDataSet(1)} className="px-2 py-1 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] text-[10px]">
            Next ▶
          </button>
        </div>
      )}
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 25. Version History Panel (Named Checkpoints + Restore + Pin)              */
/* -------------------------------------------------------------------------- */
export const VersionHistoryPanel: React.FC<IllustratorPanelProps> = ({
  doc,
  onReplaceDoc,
  onStatus,
}) => {
  const [label, setLabel] = useState('');
  const [checkpoints, setCheckpoints] = useState<DocumentCheckpoint[]>([]);
  const [pinnedIds, setPinnedIds] = useState<Record<string, boolean>>({});

  const reload = async () => {
    try {
      const list = await listDocumentCheckpoints(doc.id);
      setCheckpoints(list);
    } catch {
      // IndexedDB unavailable in headless tests
    }
  };

  useEffect(() => {
    void reload();
  }, [doc.id]);

  const sorted = [...checkpoints].sort((a, b) => Number(Boolean(pinnedIds[b.id])) - Number(Boolean(pinnedIds[a.id])));

  return (
    <div className="p-2.5 space-y-2.5 text-xs">
      <div className="flex gap-1">
        <input
          type="text"
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          placeholder="Named version label..."
          className="flex-1 min-w-0 px-2 py-1 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] text-[11px]"
        />
        <button
          type="button"
          onClick={async () => {
            const nm = label.trim() || `Version ${checkpoints.length + 1}`;
            try {
              await saveDocumentCheckpoint(doc, nm);
              setLabel('');
              await reload();
              onStatus?.(`Saved version "${nm}"`);
            } catch {
              onStatus?.('Unable to save version checkpoint in this browser context.');
            }
          }}
          className="px-2 py-1 rounded bg-sky-600 hover:bg-sky-500 text-white text-[11px] font-medium"
        >
          Save
        </button>
      </div>

      {sorted.length === 0 ? (
        <div className="p-2 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] text-[11px] text-[var(--vm-text-muted)]">
          No saved versions yet. Name a checkpoint above to snapshot your current artwork.
        </div>
      ) : (
        <div className="space-y-1.5 max-h-72 overflow-y-auto">
          {sorted.map((cp) => {
            const pinned = Boolean(pinnedIds[cp.id]);
            return (
              <div key={cp.id} className="p-2 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] space-y-1">
                <div className="flex items-center justify-between gap-1.5">
                  <span className="font-medium text-[11px] truncate">{cp.name}</span>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => setPinnedIds((p) => ({ ...p, [cp.id]: !pinned }))}
                      className={pinned ? 'text-amber-400' : 'text-[var(--vm-text-muted)]'}
                      title={pinned ? 'Unpin version' : 'Star / Pin version'}
                    >
                      <Star className="w-3 h-3" fill={pinned ? 'currentColor' : 'none'} />
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await deleteDocumentCheckpoint(cp.id);
                          await reload();
                        } catch {
                          onStatus?.('Unable to delete version checkpoint.');
                        }
                      }}
                      className="text-rose-400"
                      title="Delete Version"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </div>
                <div className="flex items-center justify-between text-[9px] font-mono-tabular text-[var(--vm-text-muted)]">
                  <span>{cp.objectCount} obj · {new Date(cp.createdAt).toLocaleTimeString()}</span>
                  {onReplaceDoc && (
                    <button
                      type="button"
                      onClick={() => onReplaceDoc(structuredClone(cp.snapshot), `Restore "${cp.name}"`)}
                      className="px-1.5 py-0.5 rounded bg-sky-600/20 border border-sky-500/40 text-sky-300"
                    >
                      Restore
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
