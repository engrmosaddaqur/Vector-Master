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
  Redo2,
  Save,
  Sliders,
  Sparkles,
  Trash2,
  Undo2,
  Ungroup,
  X,
} from 'lucide-react';
import { DrawMode } from '../app/useVectorEditor';
import { normalizeHex } from '../engine/colorEngine';
import { PanelId, ToolId, UnitType, VectorDocument, VectorObject, ViewSettings } from '../engine/types';
import { ALL_TOOLS, TOOL_GROUPS, ToolDef } from '../tools/toolDefinitions';
import { DrawModeIcon, TOOL_ICONS } from './toolIcons';

interface MobileWorkspaceProps {
  doc: VectorDocument;
  activeTool: ToolId;
  setActiveTool: (t: ToolId) => void;
  selectedObjects: VectorObject[];
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onSave: () => void;
  onImportFile: () => void;
  onDuplicate: () => void;
  onDeleteSelected: () => void;
  onGroup: () => void;
  onUngroup: () => void;
  onOpenTemplates: () => void;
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
}

export const MobileWorkspace: React.FC<MobileWorkspaceProps> = ({
  doc,
  activeTool,
  setActiveTool,
  selectedObjects,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onSave,
  onImportFile,
  onDuplicate,
  onDeleteSelected,
  onGroup,
  onUngroup,
  onOpenTemplates,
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
}) => {
  const [sheet, setSheet] = useState<null | 'tools' | 'properties' | 'layers' | 'assets' | 'ai' | 'export'>(null);
  const [propSubTab, setPropSubTab] = useState<'properties' | 'color' | 'gradient' | 'stroke' | 'align' | 'pathfinder' | 'character'>('properties');
  const [railTwoCol, setRailTwoCol] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 560 : false
  );
  const [openFlyout, setOpenFlyout] = useState<{ groupId: string; top: number } | null>(null);
  const [groupPrimaryTool, setGroupPrimaryTool] = useState<Record<string, ToolId>>({});
  const [localTarget, setLocalTarget] = useState<'fill' | 'stroke'>('fill');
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

  return (
    <div className="h-screen w-screen flex flex-col bg-[var(--vm-bg-app)] text-[var(--vm-text-primary)] overflow-hidden">
      {/* Compact Touch Top Bar (52px) */}
      <header className="h-[52px] shrink-0 px-2.5 bg-[var(--vm-bg-panel)] border-b border-[var(--vm-border)] flex items-center justify-between gap-1.5 z-30">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-sky-500/15 border border-sky-500/30 flex items-center justify-center shrink-0">
            <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none">
              <path d="M5 18L12 4L19 18" stroke="#38BDF8" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M8 14H16" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
            </svg>
          </div>
          <span className="font-display font-bold text-sm truncate">{doc.name}</span>
        </div>

        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={onUndo}
            disabled={!canUndo}
            aria-label="Undo"
            className="min-w-[40px] min-h-[44px] flex items-center justify-center rounded-lg disabled:opacity-30"
          >
            <Undo2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onRedo}
            disabled={!canRedo}
            aria-label="Redo"
            className="min-w-[40px] min-h-[44px] flex items-center justify-center rounded-lg disabled:opacity-30"
          >
            <Redo2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onImportFile}
            aria-label="Import File"
            className="min-w-[40px] min-h-[44px] flex items-center justify-center rounded-lg text-[var(--vm-text-secondary)]"
          >
            <FolderUp className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onSave}
            aria-label="Save"
            className="min-w-[40px] min-h-[44px] flex items-center justify-center rounded-lg text-sky-400"
          >
            <Save className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setSheet('export')}
            aria-label="Export"
            className="min-w-[40px] min-h-[44px] flex items-center justify-center rounded-lg text-emerald-400"
          >
            <Download className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Middle Area: Android Left Tool Rail (1-col or 2-col matching reference) + Touch Canvas */}
      <div className="flex-1 min-h-0 flex flex-row overflow-hidden relative">
        <aside
          ref={railRef}
          className={`relative z-25 shrink-0 h-full bg-[var(--vm-bg-panel)] border-r border-[var(--vm-border)] flex flex-col items-center justify-between select-none transition-[width] duration-150 ${
            railTwoCol ? 'w-[80px]' : 'w-[46px]'
          }`}
        >
          {/* Top 1-Col / 2-Col Expand Button */}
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

          {/* Scrollable 28-Slot Left Tool Set */}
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

          {/* Android Left Rail Bottom: Fill/Stroke Dual Swatch, Paint Mode Bar, Draw Mode & More Tools */}
          <div className="py-1.5 border-t border-[var(--vm-border)] bg-[var(--vm-bg-panel)] flex flex-col items-center gap-1.5 w-full px-1 shrink-0">
            {/* Overlapping Fill / Stroke + Swap + Default */}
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

            {/* Color / Gradient / None 3-Button Bar */}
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

            {/* Draw Mode Toggle (Normal / Behind / Inside) */}
            <button
              type="button"
              onClick={cycleDrawMode}
              title={`Draw Mode: ${drawMode}`}
              className="w-8 h-6 rounded-md flex items-center justify-center bg-[var(--vm-bg-app)] border border-[var(--vm-border-subtle)] text-[var(--vm-accent)]"
            >
              <DrawModeIcon mode={drawMode} />
            </button>

            {/* More / All Tools Sheet Button (...) */}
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
        <main className="relative flex-1 min-w-0 h-full overflow-hidden">
          {children}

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
            label: selectedObjects.length ? 'Style' : 'Color',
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
          { id: 'layers', label: 'Layers', icon: <Layers className="w-4 h-4" />, action: () => setSheet(sheet === 'layers' ? null : 'layers') },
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
            className="w-full max-h-[68vh] rounded-t-3xl bg-[var(--vm-bg-panel)] border-t border-[var(--vm-border)] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1.5 rounded-full bg-slate-500/40 mx-auto my-2.5 shrink-0" />
            <div className="px-4 pb-2 border-b border-[var(--vm-border-subtle)] flex items-center justify-between">
              <span className="text-xs font-semibold capitalize">{sheet === 'tools' ? `All Tools (${ALL_TOOLS.length})` : sheet}</span>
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
                  <div className="flex items-center gap-1 overflow-x-auto pb-1 border-b border-[var(--vm-border-subtle)]">
                    {(
                      [
                        ['properties', 'Style'],
                        ['color', 'Color'],
                        ['gradient', 'Gradient'],
                        ['stroke', 'Stroke'],
                        ['align', 'Align'],
                        ['pathfinder', 'Boolean'],
                        ['character', 'Text'],
                      ] as const
                    ).map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setPropSubTab(id)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-medium whitespace-nowrap ${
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
              {sheet === 'layers' && renderPanelContent('layers')}
              {sheet === 'assets' && renderPanelContent('assets')}
              {sheet === 'ai' && renderPanelContent('ai-assistant')}
              {sheet === 'export' && renderPanelContent('export')}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
