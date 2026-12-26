import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  ChevronsLeft,
  ChevronsRight,
  Copy,
  Download,
  FolderUp,
  Group,
  Layers,
  LayoutTemplate,
  MoreHorizontal,
  Palette,
  PenTool,
  Printer,
  Redo2,
  Save,
  Sliders,
  Sparkles,
  Trash2,
  Undo2,
  Ungroup,
  Wand2,
  X,
} from 'lucide-react';
import { DrawMode, ToolOptions } from '../app/useVectorEditor';
import { normalizeHex } from '../engine/colorEngine';
import { DEFAULT_PERSPECTIVE_SETTINGS, PERSPECTIVE_PRESETS } from '../engine/perspectiveEngine';
import { QrErrorCorrectionLevel, QrModuleStyle } from '../engine/qrEngine';
import {
  GraphChartType,
  LiquifyMode,
  PanelId,
  PerspectiveMode,
  PerspectivePlane,
  SymbolStampPreset,
  ToolId,
  UnitType,
  VectorDocument,
  VectorObject,
  ViewSettings,
} from '../engine/types';
import { VectorGridPattern } from '../engine/vectorGridEngine';
import { ALL_TOOLS, TOOL_GROUPS, ToolDef } from '../tools/toolDefinitions';
import { TouchStylusGestureEngine } from '../engine/gestureEngine';
import { MobileModifierHud } from './MobileModifierHud';
import { DrawModeIcon, TOOL_ICONS } from './toolIcons';
import {
  TOOL_ID_TO_GRAPH_TYPE,
  TOOL_ID_TO_LIQUIFY_MODE,
  isGraphTool,
  isLiquifyVariantTool,
  isSymbolismTool,
} from '../engine/illustratorToolsEngine';
import { FreeDistortPresetId } from '../engine/dynamicWidgetsEngine';

interface MobileWorkspaceProps {
  doc: VectorDocument;
  activeTool: ToolId;
  setActiveTool: (t: ToolId) => void;
  toolOptions?: ToolOptions;
  setToolOptions?: React.Dispatch<React.SetStateAction<ToolOptions>>;
  selectedObjects: VectorObject[];
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onSave: () => void;
  onSaveAsFile?: () => void;
  onOpenProjectFile?: () => void;
  onImportFile: () => void;
  onOpenPrint?: () => void;
  onDuplicate: () => void;
  onDeleteSelected: () => void;
  onGroup: () => void;
  onUngroup: () => void;
  onOpenTemplates: () => void;
  onOpenTemplateStudio?: () => void;
  view: ViewSettings;
  setView?: React.Dispatch<React.SetStateAction<ViewSettings>>;
  virtualShift?: boolean;
  onToggleVirtualShift?: () => void;
  virtualAlt?: boolean;
  onToggleVirtualAlt?: () => void;
  isolatedGroupId?: string | null;
  onExitIsolation?: () => void;
  onZoomFit: () => void;
  renderPanelContent: (pid: PanelId) => React.ReactNode;
  children: React.ReactNode; // The VectorCanvas
  fillColor?: string;
  strokeColor?: string;
  fillNone?: boolean;
  strokeNone?: boolean;
  activeSwatchTarget?: 'fill' | 'stroke';
  onChangeSwatchTarget?: (target: 'fill' | 'stroke') => void;
  onSwapColors?: () => void;
  onResetDefaultColors?: () => void;
  onSetNoneColor?: (target: 'fill' | 'stroke') => void;
  onChangeFill?: (color: string) => void;
  onChangeStroke?: (color: string) => void;
  onChangeUnits?: (u: UnitType) => void;
  onOpenColorPanel?: () => void;
  onApplyQuickGradient?: () => void;
  drawMode?: DrawMode;
  onChangeDrawMode?: (mode: DrawMode) => void;
  onOpenQrModal?: () => void;
  onInsertQuickQr?: () => void;
  onInsertVectorGrid?: () => void;
  onApplyRepeatGrid?: (rows: number, cols: number, gap: number) => void;
  onApplyFreeDistortPreset?: (preset: FreeDistortPresetId) => void;
  onResetFreeDistort?: () => void;
  onUpdateSelectedObjects?: (
    patch: Partial<VectorObject> | ((obj: VectorObject) => Partial<VectorObject>),
    label?: string
  ) => void;
}

type MobilePropSubTab =
  | 'properties'
  | 'appearance'
  | 'color'
  | 'swatches'
  | 'graphic-styles'
  | 'stroke'
  | 'gradient'
  | 'transform'
  | 'align'
  | 'pathfinder'
  | 'character';

type MobileLayerSubTab =
  | 'layers'
  | 'artboards'
  | 'history'
  | 'actions'
  | 'links'
  | 'doc-info';

export const MobileWorkspace: React.FC<MobileWorkspaceProps> = ({
  doc,
  activeTool,
  setActiveTool,
  toolOptions,
  setToolOptions,
  selectedObjects,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onSave,
  onSaveAsFile,
  onOpenProjectFile,
  onImportFile,
  onOpenPrint,
  onDuplicate,
  onDeleteSelected,
  onGroup,
  onUngroup,
  onOpenTemplates,
  onOpenTemplateStudio,
  view,
  setView,
  virtualShift = false,
  onToggleVirtualShift,
  virtualAlt = false,
  onToggleVirtualAlt,
  isolatedGroupId = null,
  onExitIsolation,
  onZoomFit,
  renderPanelContent,
  children,
  fillColor = '#38BDF8',
  strokeColor = '#0F172A',
  fillNone = false,
  strokeNone = false,
  activeSwatchTarget: controlledTarget,
  onChangeSwatchTarget,
  onSwapColors,
  onResetDefaultColors,
  onSetNoneColor,
  onChangeFill,
  onChangeStroke,
  onChangeUnits,
  onOpenColorPanel,
  onApplyQuickGradient,
  drawMode = 'normal',
  onChangeDrawMode,
  onOpenQrModal,
  onInsertQuickQr,
  onInsertVectorGrid,
  onApplyRepeatGrid,
  onApplyFreeDistortPreset,
  onResetFreeDistort,
  onUpdateSelectedObjects,
}) => {
  const [sheet, setSheet] = useState<null | 'tools' | 'properties' | 'layers' | 'assets' | 'ai' | 'export'>(null);
  const [propSubTab, setPropSubTab] = useState<MobilePropSubTab>('properties');
  const [layerSubTab, setLayerSubTab] = useState<MobileLayerSubTab>('layers');
  const [railTwoCol, setRailTwoCol] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 560 : false
  );
  const [openFlyout, setOpenFlyout] = useState<{ groupId: string; top: number } | null>(null);
  const [groupPrimaryTool, setGroupPrimaryTool] = useState<Record<string, ToolId>>({});
  const [localTarget, setLocalTarget] = useState<'fill' | 'stroke'>('fill');
  const gestureEngineRef = useRef<TouchStylusGestureEngine | null>(null);
  if (!gestureEngineRef.current) {
    gestureEngineRef.current = new TouchStylusGestureEngine();
  }
  const dispatchTouchGesture = (
    phase: 'down' | 'move' | 'up' | 'cancel',
    e: React.PointerEvent<HTMLElement>
  ) => {
    if (e.pointerType !== 'touch' && e.pointerType !== 'pen') return;
    const engine = gestureEngineRef.current;
    if (!engine) return;
    if (phase === 'cancel') {
      engine.reset();
      return;
    }
    const input = {
      pointerId: e.pointerId,
      pointerType: e.pointerType,
      x: e.clientX,
      y: e.clientY,
      timestampMs: e.timeStamp || Date.now(),
      button: e.button,
      buttons: e.buttons,
      pressure: e.pressure,
      region: 'canvas' as const,
    };
    const transform = { zoom: view.zoom, panX: view.panX, panY: view.panY, rotationDeg: 0 };
    const act =
      phase === 'down'
        ? engine.onPointerDown(input, transform)
        : phase === 'move'
          ? engine.onPointerMove(input, transform)
          : engine.onPointerUp(input);
    if (act.type === 'undo') onUndo();
    else if (act.type === 'redo') onRedo();
    else if (act.type === 'pinch-zoom-pan' && setView) {
      setView((v) => ({
        ...v,
        zoom: act.zoom,
        panX: act.panX,
        panY: act.panY,
      }));
    }
  };
  const railRef = useRef<HTMLElement>(null);
  const longPressFlyoutRef = useRef<number | null>(null);

  const activeSwatchTarget = controlledTarget ?? localTarget;
  const setActiveSwatchTarget = (t: 'fill' | 'stroke') => {
    setLocalTarget(t);
    onChangeSwatchTarget?.(t);
  };

  useEffect(() => {
    const onPointerDownOutside = (e: PointerEvent) => {
      if (railRef.current && !railRef.current.contains(e.target as Node)) {
        setOpenFlyout(null);
      }
    };
    window.addEventListener('pointerdown', onPointerDownOutside);
    return () => window.removeEventListener('pointerdown', onPointerDownOutside);
  }, []);

  const getPrimaryTool = (groupId: string, tools: ToolDef[]): ToolDef => {
    const activeInGroup = tools.find((t) => t.id === activeTool);
    if (activeInGroup) return activeInGroup;
    const savedId = groupPrimaryTool[groupId];
    return tools.find((t) => t.id === savedId) ?? tools[0];
  };

  const computeFlyoutTop = (btnEl: HTMLElement, toolCount: number) => {
    const rect = btnEl.getBoundingClientRect();
    const estHeight = toolCount * 42 + 44;
    return Math.max(58, Math.min(rect.top, window.innerHeight - estHeight - 64));
  };

  const cycleDrawMode = () => {
    const order: DrawMode[] = ['normal', 'behind', 'inside'];
    const next = order[(order.indexOf(drawMode) + 1) % order.length];
    onChangeDrawMode?.(next);
  };

  const safeFill = normalizeHex(fillColor || '#FFFFFF');
  const safeStroke = normalizeHex(strokeColor || '#0F172A');
  const flyoutLeft = railTwoCol ? 84 : 50;
  const hasGroupSelected = selectedObjects.some((o) => o.type === 'group');

  const hasToolOptionsRibbon =
    Boolean(toolOptions && setToolOptions) &&
    (activeTool === 'polygon' ||
      activeTool === 'star' ||
      activeTool === 'rounded-rect' ||
      activeTool === 'paintbrush' ||
      activeTool === 'blob-brush' ||
      activeTool === 'pencil' ||
      activeTool === 'eraser' ||
      activeTool === 'repeat-grid' ||
      activeTool === 'vector-grid' ||
      activeTool === 'perspective-grid' ||
      activeTool === 'qr-code' ||
      activeTool === 'magic-wand' ||
      activeTool === 'symbol' ||
      isSymbolismTool(activeTool) ||
      isGraphTool(activeTool) ||
      activeTool === 'liquify' ||
      isLiquifyVariantTool(activeTool) ||
      activeTool === 'objects-on-path' ||
      activeTool === 'free-distort' ||
      activeTool === 'blend' ||
      activeTool === 'mesh');

  return (
    <div className="h-screen w-screen flex flex-col bg-[var(--vm-bg-app)] text-[var(--vm-text-primary)] overflow-hidden">
      {/* Compact Touch Top Bar (52px) */}
      <header className="h-[52px] shrink-0 px-2 bg-[var(--vm-bg-panel)] border-b border-[var(--vm-border)] flex items-center justify-between gap-1 z-30">
        <div className="flex items-center gap-1.5 min-w-0">
          <div className="w-7 h-7 rounded-lg overflow-hidden flex items-center justify-center shrink-0">
            <img
              src="./icons/icon-192.png"
              alt="VECTOR MASTER"
              className="w-full h-full object-contain"
              draggable={false}
            />
          </div>
          <span className="font-display font-bold text-xs sm:text-sm truncate">{doc.name}</span>
        </div>

        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={onUndo}
            disabled={!canUndo}
            aria-label="Undo"
            className="min-w-[36px] min-h-[44px] flex items-center justify-center rounded-lg disabled:opacity-30"
          >
            <Undo2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onRedo}
            disabled={!canRedo}
            aria-label="Redo"
            className="min-w-[36px] min-h-[44px] flex items-center justify-center rounded-lg disabled:opacity-30"
          >
            <Redo2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onImportFile}
            aria-label="Open or Import File"
            className="min-w-[36px] min-h-[44px] flex items-center justify-center rounded-lg text-[var(--vm-text-secondary)]"
          >
            <FolderUp className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onSave}
            aria-label="Save Project"
            className="min-w-[36px] min-h-[44px] flex items-center justify-center rounded-lg text-sky-400"
          >
            <Save className="w-4 h-4" />
          </button>
          {onOpenPrint && (
            <button
              type="button"
              onClick={onOpenPrint}
              aria-label="Print Setup"
              className="min-w-[36px] min-h-[44px] flex items-center justify-center rounded-lg text-[var(--vm-text-secondary)]"
            >
              <Printer className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setSheet(sheet === 'export' ? null : 'export')}
            aria-label="Export"
            className="min-w-[36px] min-h-[44px] flex items-center justify-center rounded-lg text-emerald-400"
          >
            <Download className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Compact Tool Options Ribbon for Active Tool on Touch/Android */}
      {hasToolOptionsRibbon && toolOptions && setToolOptions && (
        <div className="h-[36px] shrink-0 px-2 bg-[var(--vm-bg-app)] border-b border-[var(--vm-border)] flex items-center gap-2 overflow-x-auto text-[11px] z-25">
          {(activeTool === 'polygon' || activeTool === 'star') && (
            <>
              <span className="text-sky-300 font-medium whitespace-nowrap">
                {activeTool === 'polygon' ? 'Polygon Sides:' : 'Star Points:'}
              </span>
              <input
                type="number"
                min={3}
                max={24}
                value={activeTool === 'polygon' ? toolOptions.polygonSides : toolOptions.starSpikes}
                onChange={(e) => {
                  const val = Math.max(3, Math.min(24, Number(e.target.value) || 5));
                  setToolOptions((p) =>
                    activeTool === 'polygon' ? { ...p, polygonSides: val } : { ...p, starSpikes: val }
                  );
                }}
                className="w-12 px-1 py-0.5 rounded bg-[var(--vm-bg-panel)] border border-[var(--vm-border)] font-mono-tabular text-center"
              />
            </>
          )}

          {activeTool === 'rounded-rect' && (
            <>
              <span className="text-sky-300 font-medium whitespace-nowrap">Corner R:</span>
              <input
                type="number"
                min={0}
                max={120}
                value={toolOptions.cornerRadius}
                onChange={(e) =>
                  setToolOptions((p) => ({
                    ...p,
                    cornerRadius: Math.max(0, Math.min(120, Number(e.target.value) || 0)),
                  }))
                }
                className="w-12 px-1 py-0.5 rounded bg-[var(--vm-bg-panel)] border border-[var(--vm-border)] font-mono-tabular text-center"
              />
            </>
          )}

          {(activeTool === 'paintbrush' || activeTool === 'blob-brush' || activeTool === 'pencil') && (
            <>
              <span className="text-sky-300 font-medium whitespace-nowrap">Brush Size:</span>
              <input
                type="number"
                min={1}
                max={80}
                value={toolOptions.brushSize}
                onChange={(e) =>
                  setToolOptions((p) => ({
                    ...p,
                    brushSize: Math.max(1, Math.min(80, Number(e.target.value) || 6)),
                  }))
                }
                className="w-12 px-1 py-0.5 rounded bg-[var(--vm-bg-panel)] border border-[var(--vm-border)] font-mono-tabular text-center"
              />
            </>
          )}

          {activeTool === 'eraser' && (
            <>
              <span className="text-sky-300 font-medium whitespace-nowrap">Eraser Size:</span>
              <input
                type="number"
                min={4}
                max={120}
                value={toolOptions.eraserSize}
                onChange={(e) =>
                  setToolOptions((p) => ({
                    ...p,
                    eraserSize: Math.max(4, Math.min(120, Number(e.target.value) || 18)),
                  }))
                }
                className="w-12 px-1 py-0.5 rounded bg-[var(--vm-bg-panel)] border border-[var(--vm-border)] font-mono-tabular text-center"
              />
            </>
          )}

          {activeTool === 'repeat-grid' && (
            <>
              <span className="text-sky-300 font-medium whitespace-nowrap">Repeat:</span>
              <input
                type="number"
                min={1}
                max={12}
                value={toolOptions.repeatRows}
                onChange={(e) =>
                  setToolOptions((p) => ({ ...p, repeatRows: Math.max(1, Math.min(12, Number(e.target.value) || 2)) }))
                }
                aria-label="Repeat Rows"
                className="w-10 px-1 py-0.5 rounded bg-[var(--vm-bg-panel)] border border-[var(--vm-border)] font-mono-tabular text-center"
              />
              <span>×</span>
              <input
                type="number"
                min={1}
                max={12}
                value={toolOptions.repeatCols}
                onChange={(e) =>
                  setToolOptions((p) => ({ ...p, repeatCols: Math.max(1, Math.min(12, Number(e.target.value) || 3)) }))
                }
                aria-label="Repeat Cols"
                className="w-10 px-1 py-0.5 rounded bg-[var(--vm-bg-panel)] border border-[var(--vm-border)] font-mono-tabular text-center"
              />
              <span>Gap</span>
              <input
                type="number"
                min={0}
                max={120}
                value={toolOptions.repeatGap}
                onChange={(e) =>
                  setToolOptions((p) => ({ ...p, repeatGap: Math.max(0, Math.min(120, Number(e.target.value) || 24)) }))
                }
                className="w-11 px-1 py-0.5 rounded bg-[var(--vm-bg-panel)] border border-[var(--vm-border)] font-mono-tabular text-center"
              />
              {onApplyRepeatGrid && (
                <button
                  type="button"
                  onClick={() => onApplyRepeatGrid(toolOptions.repeatRows, toolOptions.repeatCols, toolOptions.repeatGap)}
                  className="px-2 py-0.5 rounded bg-sky-600 text-white whitespace-nowrap"
                >
                  Apply
                </button>
              )}
            </>
          )}

          {activeTool === 'vector-grid' && (
            <>
              <select
                value={toolOptions.vectorGridPattern}
                onChange={(e) => setToolOptions((p) => ({ ...p, vectorGridPattern: e.target.value as VectorGridPattern }))}
                className="px-1.5 py-0.5 rounded bg-[var(--vm-bg-panel)] border border-[var(--vm-border)]"
              >
                <option value="lines">Lines</option>
                <option value="dots">Dots</option>
                <option value="crosshairs">Crosshairs</option>
                <option value="isometric">Isometric</option>
              </select>
              <span>C</span>
              <input
                type="number"
                min={2}
                max={24}
                value={toolOptions.vectorGridCols}
                onChange={(e) =>
                  setToolOptions((p) => ({ ...p, vectorGridCols: Math.max(2, Math.min(24, Number(e.target.value) || 6)) }))
                }
                className="w-10 px-1 py-0.5 rounded bg-[var(--vm-bg-panel)] border border-[var(--vm-border)] font-mono-tabular text-center"
              />
              <span>R</span>
              <input
                type="number"
                min={2}
                max={24}
                value={toolOptions.vectorGridRows}
                onChange={(e) =>
                  setToolOptions((p) => ({ ...p, vectorGridRows: Math.max(2, Math.min(24, Number(e.target.value) || 6)) }))
                }
                className="w-10 px-1 py-0.5 rounded bg-[var(--vm-bg-panel)] border border-[var(--vm-border)] font-mono-tabular text-center"
              />
              {onInsertVectorGrid && (
                <button
                  type="button"
                  onClick={onInsertVectorGrid}
                  className="px-2 py-0.5 rounded bg-sky-600 text-white whitespace-nowrap"
                >
                  Insert Grid
                </button>
              )}
            </>
          )}

          {activeTool === 'perspective-grid' && setView && (
            <>
              <select
                value={view.perspective?.mode ?? 'off'}
                onChange={(e) =>
                  setView((v) => ({
                    ...v,
                    perspective: { ...(v.perspective ?? DEFAULT_PERSPECTIVE_SETTINGS), mode: e.target.value as PerspectiveMode },
                  }))
                }
                className="px-1.5 py-0.5 rounded bg-[var(--vm-bg-panel)] border border-[var(--vm-border)]"
              >
                <option value="off">Off</option>
                <option value="1-point">1-Point</option>
                <option value="2-point">2-Point</option>
                <option value="3-point">3-Point</option>
              </select>
              <select
                value={view.perspective?.activePlane ?? 'left'}
                onChange={(e) =>
                  setView((v) => ({
                    ...v,
                    perspective: { ...(v.perspective ?? DEFAULT_PERSPECTIVE_SETTINGS), activePlane: e.target.value as PerspectivePlane },
                  }))
                }
                className="px-1.5 py-0.5 rounded bg-[var(--vm-bg-panel)] border border-[var(--vm-border)]"
              >
                <option value="left">Left Plane</option>
                <option value="right">Right Plane</option>
                <option value="horizontal">Floor Plane</option>
                <option value="free">Free</option>
              </select>
              <select
                value=""
                onChange={(e) => {
                  const preset = PERSPECTIVE_PRESETS.find((item) => item.id === e.target.value);
                  if (preset) setView((v) => ({ ...v, perspective: { ...preset.settings } }));
                }}
                className="px-1.5 py-0.5 rounded bg-[var(--vm-bg-panel)] border border-[var(--vm-border)]"
              >
                <option value="" disabled>
                  Preset...
                </option>
                {PERSPECTIVE_PRESETS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </>
          )}

          {activeTool === 'qr-code' && (
            <>
              <input
                type="text"
                value={toolOptions.qrText}
                onChange={(e) => setToolOptions((p) => ({ ...p, qrText: e.target.value }))}
                placeholder="QR text or URL..."
                className="w-32 px-1.5 py-0.5 rounded bg-[var(--vm-bg-panel)] border border-[var(--vm-border)] font-mono-tabular"
              />
              <select
                value={toolOptions.qrStyle}
                onChange={(e) => setToolOptions((p) => ({ ...p, qrStyle: e.target.value as QrModuleStyle }))}
                className="px-1.5 py-0.5 rounded bg-[var(--vm-bg-panel)] border border-[var(--vm-border)]"
              >
                <option value="square">Square</option>
                <option value="rounded">Rounded</option>
                <option value="dots">Dots</option>
              </select>
              <select
                value={toolOptions.qrEcc}
                onChange={(e) => setToolOptions((p) => ({ ...p, qrEcc: e.target.value as QrErrorCorrectionLevel }))}
                className="px-1 py-0.5 rounded bg-[var(--vm-bg-panel)] border border-[var(--vm-border)] font-mono-tabular"
              >
                <option value="L">L</option>
                <option value="M">M</option>
                <option value="Q">Q</option>
                <option value="H">H</option>
              </select>
              {onOpenQrModal && (
                <button
                  type="button"
                  onClick={onOpenQrModal}
                  className="px-2 py-0.5 rounded bg-[var(--vm-bg-panel)] border border-[var(--vm-border)] whitespace-nowrap"
                >
                  QR Studio
                </button>
              )}
              {onInsertQuickQr && (
                <button
                  type="button"
                  onClick={onInsertQuickQr}
                  className="px-2 py-0.5 rounded bg-sky-600 text-white whitespace-nowrap"
                >
                  Insert QR
                </button>
              )}
            </>
          )}

          {activeTool === 'magic-wand' && (
            <>
              <span className="text-sky-300 whitespace-nowrap">Tolerance:</span>
              <input
                type="number"
                min={0}
                max={255}
                value={toolOptions.magicWandTolerance}
                onChange={(e) =>
                  setToolOptions((p) => ({
                    ...p,
                    magicWandTolerance: Math.max(0, Math.min(255, Number(e.target.value) || 0)),
                  }))
                }
                className="w-12 px-1 py-0.5 rounded bg-[var(--vm-bg-panel)] border border-[var(--vm-border)] font-mono-tabular text-center"
              />
              <label className="flex items-center gap-1 whitespace-nowrap">
                <input
                  type="checkbox"
                  checked={toolOptions.magicWandMatchStroke}
                  onChange={(e) => setToolOptions((p) => ({ ...p, magicWandMatchStroke: e.target.checked }))}
                />
                <span>Stroke</span>
              </label>
            </>
          )}

          {(activeTool === 'symbol' || isSymbolismTool(activeTool)) && (
            <>
              <select
                value={toolOptions.symbolPreset}
                onChange={(e) => setToolOptions((p) => ({ ...p, symbolPreset: e.target.value as SymbolStampPreset }))}
                className="px-1.5 py-0.5 rounded bg-[var(--vm-bg-panel)] border border-[var(--vm-border)]"
              >
                <option value="star">Star</option>
                <option value="sparkle">Sparkle</option>
                <option value="heart">Heart</option>
                <option value="badge">Badge</option>
                <option value="hexagon">Hexagon</option>
                <option value="bolt">Bolt</option>
              </select>
              <span>Size</span>
              <input
                type="number"
                min={16}
                max={200}
                value={toolOptions.symbolSize}
                onChange={(e) =>
                  setToolOptions((p) => ({ ...p, symbolSize: Math.max(16, Math.min(200, Number(e.target.value) || 44)) }))
                }
                className="w-12 px-1 py-0.5 rounded bg-[var(--vm-bg-panel)] border border-[var(--vm-border)] font-mono-tabular text-center"
              />
              {isSymbolismTool(activeTool) && (
                <>
                  <span>R</span>
                  <input
                    type="number"
                    min={16}
                    max={180}
                    value={toolOptions.liquifyRadius}
                    onChange={(e) =>
                      setToolOptions((p) => ({ ...p, liquifyRadius: Math.max(16, Math.min(180, Number(e.target.value) || 64)) }))
                    }
                    className="w-11 px-1 py-0.5 rounded bg-[var(--vm-bg-panel)] border border-[var(--vm-border)] font-mono-tabular text-center"
                  />
                </>
              )}
            </>
          )}

          {isGraphTool(activeTool) && (() => {
            const activeChartType =
              activeTool === 'graph'
                ? toolOptions.graphType
                : (TOOL_ID_TO_GRAPH_TYPE[activeTool] ?? toolOptions.graphType);
            return (
              <>
                <select
                  value={activeChartType}
                  onChange={(e) => {
                    setToolOptions((p) => ({ ...p, graphType: e.target.value as GraphChartType }));
                    if (activeTool !== 'graph') setActiveTool('graph');
                  }}
                  className="px-1.5 py-0.5 rounded bg-[var(--vm-bg-panel)] border border-[var(--vm-border)]"
                >
                  <option value="column">Column</option>
                  <option value="stacked-column">Stacked Col</option>
                  <option value="h-bar">H-Bar</option>
                  <option value="h-stacked-bar">H-Stacked</option>
                  <option value="bar">Bar</option>
                  <option value="stacked-bar">Stacked</option>
                  <option value="line">Line</option>
                  <option value="area">Area</option>
                  <option value="donut">Donut</option>
                  <option value="pie">Pie</option>
                  <option value="scatter">Scatter</option>
                  <option value="radar">Radar</option>
                </select>
                <input
                  type="text"
                  value={toolOptions.graphValues}
                  onChange={(e) => setToolOptions((p) => ({ ...p, graphValues: e.target.value }))}
                  className="w-32 px-1.5 py-0.5 rounded bg-[var(--vm-bg-panel)] border border-[var(--vm-border)] font-mono-tabular"
                />
              </>
            );
          })()}

          {(activeTool === 'liquify' || isLiquifyVariantTool(activeTool)) && (() => {
            const resolvedMode = TOOL_ID_TO_LIQUIFY_MODE[activeTool] ?? toolOptions.liquifyMode;
            return (
              <>
                {activeTool === 'liquify' ? (
                  <select
                    value={toolOptions.liquifyMode}
                    onChange={(e) => setToolOptions((p) => ({ ...p, liquifyMode: e.target.value as LiquifyMode }))}
                    className="px-1.5 py-0.5 rounded bg-[var(--vm-bg-panel)] border border-[var(--vm-border)]"
                  >
                    <option value="warp">Warp</option>
                    <option value="twirl">Twirl</option>
                    <option value="pucker">Pucker</option>
                    <option value="bloat">Bloat</option>
                    <option value="scallop">Scallop</option>
                    <option value="crystallize">Crystallize</option>
                    <option value="wrinkle">Wrinkle</option>
                  </select>
                ) : (
                  <span className="text-sky-300 capitalize whitespace-nowrap">{resolvedMode}</span>
                )}
                <span>R</span>
                <input
                  type="number"
                  min={16}
                  max={180}
                  value={toolOptions.liquifyRadius}
                  onChange={(e) =>
                    setToolOptions((p) => ({ ...p, liquifyRadius: Math.max(16, Math.min(180, Number(e.target.value) || 64)) }))
                  }
                  className="w-11 px-1 py-0.5 rounded bg-[var(--vm-bg-panel)] border border-[var(--vm-border)] font-mono-tabular text-center"
                />
                <span>Str</span>
                <input
                  type="number"
                  min={0.1}
                  max={1}
                  step={0.1}
                  value={toolOptions.liquifyStrength}
                  onChange={(e) =>
                    setToolOptions((p) => ({ ...p, liquifyStrength: Math.max(0.1, Math.min(1, Number(e.target.value) || 0.45)) }))
                  }
                  className="w-11 px-1 py-0.5 rounded bg-[var(--vm-bg-panel)] border border-[var(--vm-border)] font-mono-tabular text-center"
                />
              </>
            );
          })()}

          {activeTool === 'objects-on-path' && (
            <span className="text-sky-300 whitespace-nowrap">Select objects, tap target path</span>
          )}

          {activeTool === 'free-distort' && (
            <div className="flex items-center gap-1">
              <span className="text-fuchsia-300 whitespace-nowrap">Distort:</span>
              {(
                [
                  ['taper-top', 'Top'],
                  ['taper-bottom', 'Bot'],
                  ['tilt-left', 'L'],
                  ['tilt-right', 'R'],
                  ['keystone', 'Key'],
                ] as Array<[FreeDistortPresetId, string]>
              ).map(([presetId, label]) => (
                <button
                  key={presetId}
                  type="button"
                  disabled={selectedObjects.length === 0 || !onApplyFreeDistortPreset}
                  onClick={() => onApplyFreeDistortPreset?.(presetId)}
                  className="px-1.5 py-0.5 rounded bg-[var(--vm-bg-panel)] border border-[var(--vm-border)] text-[10px] disabled:opacity-40 whitespace-nowrap"
                >
                  {label}
                </button>
              ))}
              {onResetFreeDistort && selectedObjects.some((o) => Boolean(o.freeDistort)) && (
                <button
                  type="button"
                  onClick={onResetFreeDistort}
                  className="px-1.5 py-0.5 rounded bg-rose-500/20 border border-rose-500/40 text-rose-300 text-[10px] whitespace-nowrap"
                >
                  Reset
                </button>
              )}
            </div>
          )}

          {selectedObjects.length === 1 && !selectedObjects[0].locked && onUpdateSelectedObjects && (() => {
            const s = selectedObjects[0];
            if (s.type === 'rect') {
              const maxR = Math.max(0, Math.round(Math.min(s.width, s.height) / 2));
              return (
                <>
                  <span className="text-sky-300 whitespace-nowrap">R</span>
                  <input
                    type="number"
                    min={0}
                    max={maxR}
                    value={Math.round(s.rx || 0)}
                    onChange={(e) => {
                      const v = Math.max(0, Math.min(maxR, Number(e.target.value) || 0));
                      onUpdateSelectedObjects({ rx: v, ry: v }, 'Set Corner Radius');
                    }}
                    className="w-11 px-1 py-0.5 rounded bg-[var(--vm-bg-panel)] border border-[var(--vm-border)] font-mono-tabular text-center"
                  />
                </>
              );
            }
            if (s.type === 'polygon') {
              return (
                <>
                  <span className="text-emerald-300 whitespace-nowrap">Sides</span>
                  <input
                    type="number"
                    min={3}
                    max={24}
                    value={s.sides || 6}
                    onChange={(e) =>
                      onUpdateSelectedObjects({ sides: Math.max(3, Math.min(24, Number(e.target.value) || 6)) }, 'Set Polygon Sides')
                    }
                    className="w-11 px-1 py-0.5 rounded bg-[var(--vm-bg-panel)] border border-[var(--vm-border)] font-mono-tabular text-center"
                  />
                </>
              );
            }
            if (s.type === 'star') {
              return (
                <>
                  <span className="text-emerald-300 whitespace-nowrap">Pts</span>
                  <input
                    type="number"
                    min={3}
                    max={32}
                    value={s.spikes || 5}
                    onChange={(e) =>
                      onUpdateSelectedObjects({ spikes: Math.max(3, Math.min(32, Number(e.target.value) || 5)) }, 'Set Star Points')
                    }
                    className="w-10 px-1 py-0.5 rounded bg-[var(--vm-bg-panel)] border border-[var(--vm-border)] font-mono-tabular text-center"
                  />
                  <span className="text-amber-300 whitespace-nowrap">In%</span>
                  <input
                    type="number"
                    min={12}
                    max={92}
                    value={Math.round((s.innerRadiusRatio ?? 0.45) * 100)}
                    onChange={(e) =>
                      onUpdateSelectedObjects(
                        { innerRadiusRatio: Number((Math.max(12, Math.min(92, Number(e.target.value) || 45)) / 100).toFixed(2)) },
                        'Set Star Inner Radius'
                      )
                    }
                    className="w-11 px-1 py-0.5 rounded bg-[var(--vm-bg-panel)] border border-[var(--vm-border)] font-mono-tabular text-center"
                  />
                </>
              );
            }
            if (s.type === 'group' && s.repeatMode === 'radial') {
              return (
                <>
                  <span className="text-violet-300 whitespace-nowrap">Rep R</span>
                  <input
                    type="number"
                    min={16}
                    max={600}
                    value={Math.round(s.repeatRadius ?? 80)}
                    onChange={(e) =>
                      onUpdateSelectedObjects(
                        { repeatRadius: Math.max(16, Math.min(600, Number(e.target.value) || 80)) },
                        'Set Radial Repeat Radius'
                      )
                    }
                    className="w-11 px-1 py-0.5 rounded bg-[var(--vm-bg-panel)] border border-[var(--vm-border)] font-mono-tabular text-center"
                  />
                </>
              );
            }
            return null;
          })()}

          {activeTool === 'blend' && (
            <>
              <span className="text-sky-300 whitespace-nowrap">Blend Steps:</span>
              <input
                type="number"
                min={1}
                max={24}
                value={toolOptions.blendSteps}
                onChange={(e) =>
                  setToolOptions((p) => ({ ...p, blendSteps: Math.max(1, Math.min(24, Number(e.target.value) || 6)) }))
                }
                className="w-12 px-1 py-0.5 rounded bg-[var(--vm-bg-panel)] border border-[var(--vm-border)] font-mono-tabular text-center"
              />
            </>
          )}

          {activeTool === 'mesh' && (
            <>
              <span className="text-sky-300 whitespace-nowrap">Mesh Grid:</span>
              <select
                value={toolOptions.meshGridSize}
                onChange={(e) => setToolOptions((p) => ({ ...p, meshGridSize: Number(e.target.value) as 2 | 3 | 4 }))}
                className="px-1.5 py-0.5 rounded bg-[var(--vm-bg-panel)] border border-[var(--vm-border)] font-mono-tabular"
              >
                <option value={2}>2×2</option>
                <option value={3}>3×3</option>
                <option value={4}>4×4</option>
              </select>
            </>
          )}
        </div>
      )}

      {/* Middle Area: Android Left Tool Rail (1-col or 2-col) + Touch Canvas */}
      <div className="flex-1 min-h-0 flex flex-row overflow-hidden relative">
        <aside
          ref={railRef}
          className={`relative z-25 shrink-0 h-full bg-[var(--vm-bg-panel)] border-r border-[var(--vm-border)] flex flex-col items-center justify-between select-none transition-[width] duration-150 ${
            railTwoCol ? 'w-[80px]' : 'w-[46px]'
          }`}
        >
          <div className="w-full h-6 border-b border-[var(--vm-border)] bg-[var(--vm-bg-app)] flex items-center justify-between px-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setRailTwoCol((v) => !v)}
              aria-label={railTwoCol ? 'Single-Column Tool Rail' : 'Double-Column Tool Rail'}
              className="w-full h-full flex items-center justify-center text-[var(--vm-text-muted)] hover:text-[var(--vm-text-primary)]"
            >
              {railTwoCol ? <ChevronsLeft className="w-3.5 h-3.5" /> : <ChevronsRight className="w-3.5 h-3.5" />}
            </button>
          </div>

          <div
            className={`flex-1 w-full overflow-y-auto py-1 px-1 ${
              railTwoCol ? 'grid grid-cols-2 gap-1 auto-rows-min content-start' : 'flex flex-col items-center gap-1'
            }`}
          >
            {TOOL_GROUPS.map((group) => {
              const primary = getPrimaryTool(group.id, group.tools);
              const isGroupActive = group.tools.some((t) => t.id === activeTool);
              const hasFlyout = group.tools.length > 1;
              const isFlyoutOpen = openFlyout?.groupId === group.id;

              return (
                <div key={group.id} className="relative flex justify-center">
                  <button
                    type="button"
                    aria-label={primary.name}
                    onPointerDown={(e) => {
                      if (!hasFlyout) return;
                      const targetEl = e.currentTarget;
                      if (longPressFlyoutRef.current) clearTimeout(longPressFlyoutRef.current);
                      longPressFlyoutRef.current = window.setTimeout(() => {
                        setOpenFlyout({ groupId: group.id, top: computeFlyoutTop(targetEl, group.tools.length) });
                      }, 320);
                    }}
                    onPointerUp={() => {
                      if (longPressFlyoutRef.current) {
                        clearTimeout(longPressFlyoutRef.current);
                        longPressFlyoutRef.current = null;
                      }
                    }}
                    onPointerCancel={() => {
                      if (longPressFlyoutRef.current) {
                        clearTimeout(longPressFlyoutRef.current);
                        longPressFlyoutRef.current = null;
                      }
                    }}
                    onClick={(e) => {
                      setActiveTool(primary.id);
                      if (hasFlyout && isGroupActive) {
                        setOpenFlyout(
                          isFlyoutOpen
                            ? null
                            : { groupId: group.id, top: computeFlyoutTop(e.currentTarget, group.tools.length) }
                        );
                      } else {
                        setOpenFlyout(null);
                      }
                    }}
                    className={`relative rounded-md flex items-center justify-center transition-colors ${
                      railTwoCol ? 'w-[34px] h-[34px]' : 'w-[36px] h-[34px]'
                    } ${
                      isGroupActive
                        ? 'bg-[var(--vm-bg-app)] text-[var(--vm-accent)] border border-sky-500/50 shadow-inner'
                        : 'text-[var(--vm-text-secondary)] hover:text-[var(--vm-text-primary)] active:bg-[var(--vm-bg-elevated)] border border-transparent'
                    }`}
                  >
                    {TOOL_ICONS[primary.id]}
                    {hasFlyout && (
                      <span
                        className="absolute bottom-[3px] right-[3px] w-0 h-0 border-l-[4px] border-l-transparent border-b-[4px] border-b-current opacity-70 pointer-events-none"
                      />
                    )}
                  </button>

                  {isFlyoutOpen && openFlyout && (
                    <div
                      className="fixed z-50 w-56 p-1.5 rounded-xl bg-[var(--vm-bg-panel)] border border-[var(--vm-border)] shadow-2xl"
                      style={{ top: openFlyout.top, left: flyoutLeft }}
                    >
                      <div className="px-2 py-1 text-[10px] font-semibold text-[var(--vm-text-muted)] uppercase tracking-wider border-b border-[var(--vm-border-subtle)] mb-1">
                        {group.label}
                      </div>
                      {group.tools.map((tool) => (
                        <button
                          key={tool.id}
                          type="button"
                          onClick={() => {
                            setGroupPrimaryTool((prev) => ({ ...prev, [group.id]: tool.id }));
                            setActiveTool(tool.id);
                            setOpenFlyout(null);
                          }}
                          className={`w-full min-h-[38px] px-2.5 py-1.5 rounded-lg flex items-center justify-between text-xs transition-colors ${
                            activeTool === tool.id
                              ? 'bg-sky-500/20 text-sky-400'
                              : 'text-[var(--vm-text-primary)] active:bg-[var(--vm-bg-elevated)]'
                          }`}
                        >
                          <span className="flex items-center gap-2 truncate">
                            {TOOL_ICONS[tool.id]}
                            <span className="truncate">{tool.name.replace(' Tool', '')}</span>
                          </span>
                          {tool.shortcut && (
                            <span className="text-[10px] font-mono-tabular text-[var(--vm-text-muted)] ml-2">
                              {tool.shortcut}
                            </span>
                          )}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="py-1.5 border-t border-[var(--vm-border)] bg-[var(--vm-bg-panel)] flex flex-col items-center gap-1.5 w-full px-1 shrink-0">
            <div className="relative w-9 h-9">
              {onSwapColors && (
                <button
                  type="button"
                  onClick={onSwapColors}
                  aria-label="Swap Fill & Stroke"
                  className="absolute top-0 right-0 z-10 p-0.5 text-[var(--vm-text-secondary)]"
                >
                  <ArrowLeftRight className="w-2.5 h-2.5" />
                </button>
              )}
              {onResetDefaultColors && (
                <button
                  type="button"
                  onClick={onResetDefaultColors}
                  aria-label="Default White Fill & Black Stroke"
                  className="absolute bottom-0 left-0 z-10 w-3.5 h-3.5"
                >
                  <span className="absolute bottom-0 right-0 w-2 h-2 bg-black border border-white/70 block" />
                  <span className="absolute top-0 left-0 w-2 h-2 bg-white border border-slate-700 block" />
                </button>
              )}

              <label
                onClick={() => setActiveSwatchTarget('stroke')}
                className={`absolute bottom-0 right-0 w-5 h-5 rounded-[2px] border cursor-pointer overflow-hidden ${
                  activeSwatchTarget === 'stroke' ? 'border-sky-400 z-[5]' : 'border-[#1A1A1A] z-[2]'
                }`}
              >
                <input
                  type="color"
                  value={safeStroke}
                  onChange={(e) => onChangeStroke?.(e.target.value)}
                  className="opacity-0 w-full h-full cursor-pointer"
                />
                <span
                  className="absolute inset-0 pointer-events-none flex items-center justify-center bg-[var(--vm-bg-panel)]"
                  style={{ border: strokeNone ? '3px solid #FFFFFF' : `4px solid ${safeStroke}` }}
                >
                  {strokeNone && <span className="w-full h-0.5 bg-rose-500 -rotate-45 block" />}
                </span>
              </label>

              <label
                onClick={() => setActiveSwatchTarget('fill')}
                className={`absolute top-0 left-0 w-5 h-5 rounded-[2px] border cursor-pointer overflow-hidden ${
                  activeSwatchTarget === 'fill' ? 'border-sky-400 z-[6]' : 'border-[#1A1A1A] z-[4]'
                }`}
              >
                <input
                  type="color"
                  value={safeFill}
                  onChange={(e) => onChangeFill?.(e.target.value)}
                  className="opacity-0 w-full h-full cursor-pointer"
                />
                <span
                  className="flex items-center justify-center w-full h-full pointer-events-none"
                  style={{ backgroundColor: fillNone ? '#ffffff' : safeFill }}
                >
                  {fillNone && <span className="w-full h-0.5 bg-rose-500 -rotate-45 block" />}
                </span>
              </label>
            </div>

            <div className="flex items-center justify-center gap-0.5">
              <button
                type="button"
                aria-label="Open Color Panel"
                onClick={() => {
                  setPropSubTab('color');
                  setSheet('properties');
                  onOpenColorPanel?.();
                }}
                className="w-3.5 h-3.5 rounded-[2px] border border-[var(--vm-border)]"
                style={{ backgroundColor: activeSwatchTarget === 'fill' ? safeFill : safeStroke }}
              />
              <button
                type="button"
                aria-label="Apply Gradient"
                onClick={() => {
                  onApplyQuickGradient?.();
                  setPropSubTab('gradient');
                  setSheet('properties');
                }}
                className="w-3.5 h-3.5 rounded-[2px] border border-[var(--vm-border)]"
                style={{ background: 'linear-gradient(135deg, #F8FAFC 0%, #38BDF8 55%, #0F172A 100%)' }}
              />
              <button
                type="button"
                aria-label="Set None"
                onClick={() => onSetNoneColor?.(activeSwatchTarget)}
                className="w-3.5 h-3.5 rounded-[2px] border border-[var(--vm-border)] bg-white relative overflow-hidden"
              >
                <span className="absolute inset-0 bg-[linear-gradient(to_top_right,transparent_44%,#EF4444_47%,#EF4444_53%,transparent_56%)]" />
              </button>
            </div>

            <button
              type="button"
              onClick={cycleDrawMode}
              title={`Draw Mode: ${drawMode}`}
              className="w-8 h-6 rounded-md flex items-center justify-center bg-[var(--vm-bg-app)] border border-[var(--vm-border-subtle)] text-[var(--vm-accent)]"
            >
              <DrawModeIcon mode={drawMode} />
            </button>

            <button
              type="button"
              aria-label="All Tools"
              onClick={() => setSheet(sheet === 'tools' ? null : 'tools')}
              className="w-8 h-5 rounded flex items-center justify-center text-[var(--vm-text-muted)] active:text-[var(--vm-text-primary)]"
            >
              <MoreHorizontal className="w-4 h-4" />
            </button>
          </div>
        </aside>

        {/* Main Touch Canvas Area */}
        <main
          className="relative flex-1 min-w-0 h-full overflow-hidden"
          onPointerDownCapture={(e) => dispatchTouchGesture('down', e)}
          onPointerMoveCapture={(e) => dispatchTouchGesture('move', e)}
          onPointerUpCapture={(e) => dispatchTouchGesture('up', e)}
          onPointerCancelCapture={(e) => dispatchTouchGesture('cancel', e)}
        >
          {children}

          <MobileModifierHud
            shiftActive={Boolean(virtualShift)}
            altActive={Boolean(virtualAlt)}
            snapActive={Boolean(view.snapToGrid || view.showSmartGuides)}
            onToggleShift={() => onToggleVirtualShift?.()}
            onToggleAlt={() => onToggleVirtualAlt?.()}
            onToggleSnap={() =>
              setView?.((v) => ({
                ...v,
                snapToGrid: !(v.snapToGrid || v.showSmartGuides),
                showSmartGuides: !(v.snapToGrid || v.showSmartGuides),
              }))
            }
            onUndo={onUndo}
            visible={sheet === null}
          />

          {/* Floating Quick Zoom + CAD Toggles */}
          <div className="absolute top-2.5 right-2.5 z-20 flex flex-wrap items-center justify-end gap-1 max-w-[calc(100%-16px)]">
            {setView && (
              <>
                <button
                  type="button"
                  onClick={() => setView((v) => ({ ...v, showRulers: !v.showRulers }))}
                  className={`min-h-[30px] px-1.5 py-0.5 rounded-lg border text-[10px] font-mono-tabular shadow backdrop-blur ${
                    view.showRulers
                      ? 'bg-sky-600/90 border-sky-400 text-white'
                      : 'bg-[var(--vm-bg-panel)]/90 border-[var(--vm-border)] text-[var(--vm-text-secondary)]'
                  }`}
                >
                  Ruler
                </button>
                {onChangeUnits && (
                  <select
                    value={doc.units}
                    onChange={(e) => onChangeUnits(e.target.value as UnitType)}
                    aria-label="Ruler Unit"
                    className="min-h-[30px] px-1 py-0.5 rounded-lg border border-[var(--vm-border)] bg-[var(--vm-bg-panel)]/90 text-[10px] font-mono-tabular text-sky-300 shadow backdrop-blur uppercase"
                  >
                    <option value="px">PX</option>
                    <option value="pt">PT</option>
                    <option value="mm">MM</option>
                    <option value="in">IN</option>
                  </select>
                )}
                <button
                  type="button"
                  onClick={() => setView((v) => ({ ...v, showGuides: !v.showGuides }))}
                  className={`min-h-[30px] px-1.5 py-0.5 rounded-lg border text-[10px] font-mono-tabular shadow backdrop-blur ${
                    view.showGuides
                      ? 'bg-cyan-600/90 border-cyan-400 text-white'
                      : 'bg-[var(--vm-bg-panel)]/90 border-[var(--vm-border)] text-[var(--vm-text-secondary)]'
                  }`}
                >
                  Guide
                </button>
                <button
                  type="button"
                  onClick={() => setView((v) => ({ ...v, showSmartGuides: !v.showSmartGuides }))}
                  className={`min-h-[30px] px-1.5 py-0.5 rounded-lg border text-[10px] font-mono-tabular shadow backdrop-blur ${
                    view.showSmartGuides
                      ? 'bg-pink-600/90 border-pink-400 text-white'
                      : 'bg-[var(--vm-bg-panel)]/90 border-[var(--vm-border)] text-[var(--vm-text-secondary)]'
                  }`}
                >
                  Smart
                </button>
                <button
                  type="button"
                  onClick={() => setView((v) => ({ ...v, showGrid: !v.showGrid, snapToGrid: !v.showGrid }))}
                  className={`min-h-[30px] px-1.5 py-0.5 rounded-lg border text-[10px] font-mono-tabular shadow backdrop-blur ${
                    view.showGrid
                      ? 'bg-sky-600/90 border-sky-400 text-white'
                      : 'bg-[var(--vm-bg-panel)]/90 border-[var(--vm-border)] text-[var(--vm-text-secondary)]'
                  }`}
                >
                  Grid
                </button>
                <button
                  type="button"
                  onClick={() => setView((v) => ({ ...v, snapToPoint: !v.snapToPoint, snapToObject: !v.snapToPoint }))}
                  className={`min-h-[30px] px-1.5 py-0.5 rounded-lg border text-[10px] font-mono-tabular shadow backdrop-blur ${
                    view.snapToPoint
                      ? 'bg-emerald-600/90 border-emerald-400 text-white'
                      : 'bg-[var(--vm-bg-panel)]/90 border-[var(--vm-border)] text-[var(--vm-text-secondary)]'
                  }`}
                >
                  Snap
                </button>
              </>
            )}
            <button
              type="button"
              onClick={onZoomFit}
              className="min-h-[30px] px-2 py-0.5 rounded-lg bg-[var(--vm-bg-panel)]/90 backdrop-blur border border-[var(--vm-border)] text-[10px] font-mono-tabular shadow"
            >
              {Math.round(view.zoom * 100)}% · Fit
            </button>
          </div>

          {/* Virtual Modifier Hold Keys (Shift / Alt) + Isolation Exit for Stylus/Touch Parity */}
          <div className="absolute right-3 bottom-16 z-20 flex flex-col gap-1.5">
            {isolatedGroupId && onExitIsolation && (
              <button
                type="button"
                onClick={onExitIsolation}
                className="min-w-[44px] min-h-[36px] px-2 rounded-lg bg-amber-600 text-white border border-amber-400 text-[10px] font-semibold shadow-lg"
              >
                Exit Group
              </button>
            )}
            {onToggleVirtualShift && (
              <button
                type="button"
                onClick={onToggleVirtualShift}
                aria-pressed={virtualShift}
                className={`min-w-[44px] min-h-[44px] px-2 rounded-xl border text-[11px] font-semibold shadow-lg backdrop-blur ${
                  virtualShift
                    ? 'bg-sky-600 border-sky-400 text-white'
                    : 'bg-[var(--vm-bg-panel)]/90 border-[var(--vm-border)] text-[var(--vm-text-secondary)]'
                }`}
              >
                Shift
              </button>
            )}
            {onToggleVirtualAlt && (
              <button
                type="button"
                onClick={onToggleVirtualAlt}
                aria-pressed={virtualAlt}
                className={`min-w-[44px] min-h-[44px] px-2 rounded-xl border text-[11px] font-semibold shadow-lg backdrop-blur ${
                  virtualAlt
                    ? 'bg-rose-600 border-rose-400 text-white'
                    : 'bg-[var(--vm-bg-panel)]/90 border-[var(--vm-border)] text-[var(--vm-text-secondary)]'
                }`}
              >
                Alt
              </button>
            )}
          </div>

          {/* Quick Touch Selection Action Bar */}
          {selectedObjects.length > 0 && (
            <div className="absolute bottom-3 left-3 z-20 flex items-center gap-1 p-1 rounded-xl bg-[var(--vm-bg-panel)]/95 backdrop-blur border border-[var(--vm-border)] shadow-lg">
              <button
                type="button"
                onClick={onDuplicate}
                aria-label="Duplicate"
                className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg hover:bg-[var(--vm-bg-elevated)]"
              >
                <Copy className="w-4 h-4" />
              </button>
              {selectedObjects.length >= 2 && (
                <button
                  type="button"
                  onClick={onGroup}
                  aria-label="Group"
                  className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg hover:bg-[var(--vm-bg-elevated)]"
                >
                  <Group className="w-4 h-4" />
                </button>
              )}
              {hasGroupSelected && (
                <button
                  type="button"
                  onClick={onUngroup}
                  aria-label="Ungroup"
                  className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg hover:bg-[var(--vm-bg-elevated)]"
                >
                  <Ungroup className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                onClick={onDeleteSelected}
                aria-label="Delete"
                className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-rose-400 hover:bg-rose-500/20"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Floating AI Quick Button */}
          <button
            type="button"
            onClick={() => setSheet(sheet === 'ai' ? null : 'ai')}
            aria-label="AI Design Assistant"
            className="absolute bottom-3 right-3 z-20 w-11 h-11 rounded-full bg-sky-600 text-white shadow-lg flex items-center justify-center"
          >
            <Sparkles className="w-5 h-5" />
          </button>
        </main>
      </div>

      {/* Touch-Friendly Bottom Navigation Bar (56px, >=44px hitboxes) */}
      <nav className="h-[56px] shrink-0 bg-[var(--vm-bg-panel)] border-t border-[var(--vm-border)] grid grid-cols-5 items-center z-30">
        {[
          { id: 'tools', label: 'Tools', icon: <PenTool className="w-4 h-4" />, action: () => setSheet(sheet === 'tools' ? null : 'tools') },
          {
            id: 'properties',
            label: selectedObjects.length ? 'Style' : 'Design',
            icon: <Sliders className="w-4 h-4" />,
            action: () => {
              if (sheet === 'properties') {
                setSheet(null);
              } else {
                setPropSubTab(selectedObjects.length ? 'properties' : 'color');
                setSheet('properties');
              }
            },
          },
          { id: 'layers', label: 'Studio', icon: <Layers className="w-4 h-4" />, action: () => setSheet(sheet === 'layers' ? null : 'layers') },
          { id: 'assets', label: 'Shapes', icon: <Palette className="w-4 h-4" />, action: () => setSheet(sheet === 'assets' ? null : 'assets') },
          { id: 'templates', label: 'Templates', icon: <LayoutTemplate className="w-4 h-4" />, action: onOpenTemplates },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={item.action}
            className={`h-full flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium ${
              sheet === item.id ? 'text-sky-400' : 'text-[var(--vm-text-secondary)]'
            }`}
          >
            {item.icon}
            <span>{item.label}</span>
          </button>
        ))}
      </nav>

      {/* Slide-Up Touch Bottom Sheet */}
      {sheet && (
        <div className="fixed inset-0 z-40 bg-black/50 backdrop-blur-[1px] flex flex-col justify-end" onClick={() => setSheet(null)}>
          <div
            className="w-full max-h-[72vh] rounded-t-3xl bg-[var(--vm-bg-panel)] border-t border-[var(--vm-border)] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1.5 rounded-full bg-slate-500/40 mx-auto my-2.5 shrink-0" />
            <div className="px-4 pb-2 border-b border-[var(--vm-border-subtle)] flex items-center justify-between gap-2">
              <span className="text-xs font-semibold capitalize">
                {sheet === 'tools'
                  ? `All Tools (${ALL_TOOLS.length})`
                  : sheet === 'layers'
                    ? 'Studio Panels'
                    : sheet === 'properties'
                      ? 'Design & Styling'
                      : sheet}
              </span>
              <button type="button" onClick={() => setSheet(null)} className="min-w-[40px] min-h-[40px] flex items-center justify-center">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-2">
              {sheet === 'tools' && (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 p-1.5">
                  {ALL_TOOLS.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => {
                        setActiveTool(t.id);
                        setSheet(null);
                      }}
                      className={`min-h-[46px] px-2.5 py-2 rounded-xl border text-xs font-medium flex items-center justify-between gap-1.5 ${
                        activeTool === t.id
                          ? 'bg-sky-600 text-white border-sky-500'
                          : 'bg-[var(--vm-bg-elevated)] border-[var(--vm-border)] text-[var(--vm-text-primary)]'
                      }`}
                    >
                      <span className="flex items-center gap-2 truncate">
                        <span className="shrink-0">{TOOL_ICONS[t.id]}</span>
                        <span className="truncate">{t.name.replace(' Tool', '')}</span>
                      </span>
                      {t.shortcut && (
                        <span className="text-[10px] font-mono-tabular opacity-70 shrink-0">{t.shortcut}</span>
                      )}
                    </button>
                  ))}
                </div>
              )}

              {sheet === 'properties' && (
                <div className="space-y-2">
                  <div className="flex items-center gap-1 overflow-x-auto pb-1.5 border-b border-[var(--vm-border-subtle)]">
                    {(
                      [
                        ['properties', 'Style'],
                        ['appearance', 'Appear'],
                        ['color', 'Color'],
                        ['swatches', 'Swatches'],
                        ['graphic-styles', 'G.Styles'],
                        ['stroke', 'Stroke'],
                        ['gradient', 'Gradient'],
                        ['transform', 'Transform'],
                        ['align', 'Align'],
                        ['pathfinder', 'Boolean'],
                        ['character', 'Type'],
                      ] as const
                    ).map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setPropSubTab(id)}
                        className={`min-h-[34px] px-2.5 py-1 rounded-lg text-[11px] font-medium whitespace-nowrap ${
                          propSubTab === id
                            ? 'bg-sky-600 text-white'
                            : 'bg-[var(--vm-bg-elevated)] text-[var(--vm-text-secondary)]'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  {renderPanelContent(propSubTab)}
                </div>
              )}

              {sheet === 'layers' && (
                <div className="space-y-2">
                  <div className="flex items-center gap-1 overflow-x-auto pb-1.5 border-b border-[var(--vm-border-subtle)]">
                    {(
                      [
                        ['layers', 'Layers'],
                        ['artboards', 'Artboards'],
                        ['history', 'History'],
                        ['actions', 'Actions'],
                        ['links', 'Links'],
                        ['doc-info', 'Doc Info'],
                      ] as const
                    ).map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setLayerSubTab(id)}
                        className={`min-h-[34px] px-2.5 py-1 rounded-lg text-[11px] font-medium whitespace-nowrap ${
                          layerSubTab === id
                            ? 'bg-sky-600 text-white'
                            : 'bg-[var(--vm-bg-elevated)] text-[var(--vm-text-secondary)]'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  {renderPanelContent(layerSubTab)}
                </div>
              )}

              {sheet === 'assets' && renderPanelContent('assets')}
              {sheet === 'ai' && renderPanelContent('ai-assistant')}
              {sheet === 'export' && (
                <div className="space-y-2">
                  <div className="grid grid-cols-3 gap-1.5 px-3 pt-1">
                    {onSaveAsFile && (
                      <button
                        type="button"
                        onClick={() => {
                          onSaveAsFile();
                          setSheet(null);
                        }}
                        className="min-h-[38px] px-2 py-1.5 rounded-lg bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] text-[11px] font-medium flex items-center justify-center gap-1"
                      >
                        <Save className="w-3.5 h-3.5 text-sky-400" />
                        <span>Save .VMP</span>
                      </button>
                    )}
                    {onOpenProjectFile && (
                      <button
                        type="button"
                        onClick={() => {
                          onOpenProjectFile();
                          setSheet(null);
                        }}
                        className="min-h-[38px] px-2 py-1.5 rounded-lg bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] text-[11px] font-medium flex items-center justify-center gap-1"
                      >
                        <FolderUp className="w-3.5 h-3.5 text-emerald-400" />
                        <span>Open .VMP</span>
                      </button>
                    )}
                    {onOpenPrint && (
                      <button
                        type="button"
                        onClick={() => {
                          onOpenPrint();
                          setSheet(null);
                        }}
                        className="min-h-[38px] px-2 py-1.5 rounded-lg bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] text-[11px] font-medium flex items-center justify-center gap-1"
                      >
                        <Printer className="w-3.5 h-3.5 text-amber-400" />
                        <span>Print PDF</span>
                      </button>
                    )}
                    {onOpenTemplateStudio && (
                      <button
                        type="button"
                        onClick={() => {
                          onOpenTemplateStudio();
                          setSheet(null);
                        }}
                        className="min-h-[38px] px-2 py-1.5 rounded-lg bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] text-[11px] font-medium flex items-center justify-center gap-1"
                      >
                        <Wand2 className="w-3.5 h-3.5 text-sky-400" />
                        <span>Fill &amp; Merge</span>
                      </button>
                    )}
                  </div>
                  {renderPanelContent('export')}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
