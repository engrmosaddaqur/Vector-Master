import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  ArrowUpRight,
  Ban,
  BarChart3,
  Box,
  Brush,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Circle,
  Combine,
  Compass,
  Copy,
  CornerUpRight,
  Crop,
  Droplet,
  Eraser,
  FlipHorizontal,
  Grid3x3,
  Hand,
  Hexagon,
  Highlighter,
  Lasso,
  LayoutGrid,
  Maximize2,
  Minus,
  MinusCircle,
  MousePointer,
  MousePointer2,
  MoveDiagonal,
  PaintBucket,
  PenTool,
  Pencil,
  Pipette,
  PlusCircle,
  RotateCw,
  Ruler,
  Scissors,
  Shapes,
  SlidersHorizontal,
  Sparkles,
  Spline,
  Square,
  Star,
  Type,
  Wand2,
  Waves,
  ZoomIn,
} from 'lucide-react';
import { normalizeHex } from '../engine/colorEngine';
import { ToolId, WorkspaceMode } from '../engine/types';
import { TOOL_GROUPS, ToolDef } from '../tools/toolDefinitions';

interface ToolsSidebarProps {
  activeTool: ToolId;
  onSelectTool: (tool: ToolId) => void;
  workspaceMode: WorkspaceMode;
  fillColor: string;
  strokeColor: string;
  fillNone?: boolean;
  strokeNone?: boolean;
  onSwapColors: () => void;
  onResetDefaultColors: () => void;
  onSetNoneColor: (target: 'fill' | 'stroke') => void;
  onChangeFill: (color: string) => void;
  onChangeStroke: (color: string) => void;
  onOpenColorPanel?: () => void;
  onApplyQuickGradient?: () => void;
}

const TOOL_ICONS: Record<ToolId, React.ReactNode> = {
  select: <MousePointer className="w-4 h-4" />,
  'direct-select': <MousePointer2 className="w-4 h-4" />,
  'group-select': <Copy className="w-4 h-4" />,
  'magic-wand': <Wand2 className="w-4 h-4" />,
  lasso: <Lasso className="w-4 h-4" />,
  pen: <PenTool className="w-4 h-4" />,
  'add-anchor': <PlusCircle className="w-4 h-4" />,
  'delete-anchor': <MinusCircle className="w-4 h-4" />,
  'convert-anchor': <Compass className="w-4 h-4" />,
  curvature: <Spline className="w-4 h-4" />,
  'corner-radius': <CornerUpRight className="w-4 h-4" />,
  line: <Minus className="w-4 h-4 -rotate-45" />,
  arc: <Waves className="w-4 h-4" />,
  rect: <Square className="w-4 h-4" />,
  'rounded-rect': <Square className="w-4 h-4 rounded" />,
  ellipse: <Circle className="w-4 h-4" />,
  polygon: <Hexagon className="w-4 h-4" />,
  star: <Star className="w-4 h-4" />,
  spiral: <Sparkles className="w-4 h-4" />,
  'preset-shape': <Shapes className="w-4 h-4" />,
  callout: <ArrowUpRight className="w-4 h-4" />,
  pencil: <Pencil className="w-4 h-4" />,
  smooth: <SlidersHorizontal className="w-4 h-4" />,
  eraser: <Eraser className="w-4 h-4" />,
  'shape-builder': <Combine className="w-4 h-4" />,
  paintbrush: <Brush className="w-4 h-4" />,
  'blob-brush': <Highlighter className="w-4 h-4" />,
  width: <MoveDiagonal className="w-4 h-4" />,
  scissors: <Scissors className="w-4 h-4" />,
  knife: <Crop className="w-4 h-4" />,
  rotate: <RotateCw className="w-4 h-4" />,
  reflect: <FlipHorizontal className="w-4 h-4" />,
  scale: <Maximize2 className="w-4 h-4" />,
  shear: <MoveDiagonal className="w-4 h-4" />,
  'free-transform': <Maximize2 className="w-4 h-4" />,
  'repeat-grid': <Grid3x3 className="w-4 h-4" />,
  gradient: <PaintBucket className="w-4 h-4" />,
  mesh: <LayoutGrid className="w-4 h-4" />,
  eyedropper: <Pipette className="w-4 h-4" />,
  blend: <Droplet className="w-4 h-4" />,
  symbol: <Sparkles className="w-4 h-4" />,
  graph: <BarChart3 className="w-4 h-4" />,
  'perspective-grid': <Box className="w-4 h-4" />,
  measure: <Ruler className="w-4 h-4" />,
  artboard: <Crop className="w-4 h-4" />,
  hand: <Hand className="w-4 h-4" />,
  zoom: <ZoomIn className="w-4 h-4" />,
  text: <Type className="w-4 h-4" />,
  'vertical-text': <Type className="w-4 h-4" />,
  'area-type': <Type className="w-4 h-4" />,
  'type-on-path': <Type className="w-4 h-4" />,
};

export const ToolsSidebar: React.FC<ToolsSidebarProps> = ({
  activeTool,
  onSelectTool,
  workspaceMode,
  fillColor,
  strokeColor,
  fillNone,
  strokeNone,
  onSwapColors,
  onResetDefaultColors,
  onSetNoneColor,
  onChangeFill,
  onChangeStroke,
  onOpenColorPanel,
  onApplyQuickGradient,
}) => {
  const [twoCol, setTwoCol] = useState(false);
  const [activeSwatchTarget, setActiveSwatchTarget] = useState<'fill' | 'stroke'>('fill');
  const [openFlyout, setOpenFlyout] = useState<{ groupId: string; top: number } | null>(null);
  const [groupPrimaryTool, setGroupPrimaryTool] = useState<Record<string, ToolId>>({});
  const sidebarRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const onMouseDown = (e: MouseEvent) => {
      if (sidebarRef.current && !sidebarRef.current.contains(e.target as Node)) {
        setOpenFlyout(null);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenFlyout(null);
    };
    window.addEventListener('mousedown', onMouseDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  const visibleGroups = TOOL_GROUPS.map((group) => {
    const filtered = group.tools.filter((t) => {
      if (workspaceMode === 'beginner') return t.beginnerVisible;
      if (workspaceMode === 'standard') return t.standardVisible || t.beginnerVisible;
      return true;
    });
    return { ...group, tools: filtered };
  }).filter((g) => g.tools.length > 0);

  const getPrimaryTool = (groupId: string, tools: ToolDef[]): ToolDef => {
    const activeInGroup = tools.find((t) => t.id === activeTool);
    if (activeInGroup) return activeInGroup;
    const savedId = groupPrimaryTool[groupId];
    return tools.find((t) => t.id === savedId) ?? tools[0];
  };

  const safeFill = normalizeHex(fillColor || '#38BDF8');
  const safeStroke = normalizeHex(strokeColor || '#0F172A');

  const computeFlyoutTop = (btnEl: HTMLElement, toolCount: number) => {
    const rect = btnEl.getBoundingClientRect();
    const estHeight = toolCount * 32 + 44;
    return Math.max(8, Math.min(rect.top, window.innerHeight - estHeight - 12));
  };

  const flyoutLeft = twoCol ? 70 : 46;

  return (
    <aside
      ref={sidebarRef}
      className={`relative z-30 shrink-0 h-full bg-[var(--vm-bg-panel)] border-r border-[var(--vm-border)] flex flex-col items-center justify-between select-none transition-[width] duration-150 ${
        twoCol ? 'w-[66px]' : 'w-[42px]'
      }`}
    >
      {/* Top Column Toggle Bar */}
      <div className="w-full h-5 border-b border-[var(--vm-border)] bg-[var(--vm-bg-app)] flex items-center justify-between px-1.5 shrink-0">
        <button
          type="button"
          onClick={() => setTwoCol((v) => !v)}
          title={twoCol ? 'Single-Column Toolbar' : 'Double-Column Toolbar'}
          className="text-[var(--vm-text-muted)] hover:text-[var(--vm-text-primary)]"
        >
          {twoCol ? <ChevronsLeft className="w-3 h-3" /> : <ChevronsRight className="w-3 h-3" />}
        </button>
      </div>

      {/* Tool Buttons */}
      <div
        className={`flex-1 w-full overflow-y-auto py-1 px-1 ${
          twoCol ? 'grid grid-cols-2 gap-0.5 auto-rows-min content-start' : 'flex flex-col items-center gap-0.5'
        }`}
      >
        {visibleGroups.map((group) => {
          const primary = getPrimaryTool(group.id, group.tools);
          const isGroupActive = group.tools.some((t) => t.id === activeTool);
          const hasFlyout = group.tools.length > 1;
          const isFlyoutOpen = openFlyout?.groupId === group.id;

          return (
            <div key={group.id} className="relative flex justify-center">
              <button
                type="button"
                title={`${primary.name}${primary.shortcut ? ` (${primary.shortcut})` : ''} — ${primary.description}`}
                onClick={(e) => {
                  onSelectTool(primary.id);
                  if (hasFlyout && isGroupActive) {
                    setOpenFlyout(
                      isFlyoutOpen ? null : { groupId: group.id, top: computeFlyoutTop(e.currentTarget, group.tools.length) }
                    );
                  } else {
                    setOpenFlyout(null);
                  }
                }}
                onContextMenu={(e) => {
                  e.preventDefault();
                  if (hasFlyout) {
                    setOpenFlyout(
                      isFlyoutOpen ? null : { groupId: group.id, top: computeFlyoutTop(e.currentTarget, group.tools.length) }
                    );
                  }
                }}
                className={`relative rounded-xs flex items-center justify-center transition-colors ${
                  twoCol ? 'w-[27px] h-[27px]' : 'w-8 h-7'
                } ${
                  isGroupActive
                    ? 'bg-[var(--vm-bg-app)] text-[var(--vm-accent)] border border-[var(--vm-border-subtle)] shadow-inner'
                    : 'text-[var(--vm-text-secondary)] hover:text-[var(--vm-text-primary)] hover:bg-[var(--vm-bg-elevated)] border border-transparent'
                }`}
              >
                {TOOL_ICONS[primary.id]}
                {hasFlyout && (
                  <span
                    className="absolute bottom-[2px] right-[2px] w-0 h-0 border-l-[4px] border-l-transparent border-b-[4px] border-b-current opacity-65 pointer-events-none"
                  />
                )}
              </button>

              {isFlyoutOpen && openFlyout && (
                <div
                  className="fixed z-50 w-60 p-1.5 rounded-lg bg-[var(--vm-bg-panel)] border border-[var(--vm-border)] shadow-2xl"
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
                        onSelectTool(tool.id);
                        setOpenFlyout(null);
                      }}
                      className={`w-full px-2 py-1.5 rounded flex items-center justify-between text-xs transition-colors ${
                        activeTool === tool.id
                          ? 'bg-sky-500/20 text-sky-400'
                          : 'text-[var(--vm-text-primary)] hover:bg-[var(--vm-bg-elevated)]'
                      }`}
                    >
                      <span className="flex items-center gap-2 truncate">
                        {TOOL_ICONS[tool.id]}
                        <span className="truncate">{tool.name}</span>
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

      {/* Bottom Overlapping Fill / Stroke Widget + Default/Swap + Color/Gradient/None Micro Bar */}
      <div className="py-2 border-t border-[var(--vm-border)] bg-[var(--vm-bg-panel)] flex flex-col items-center gap-1.5 w-full px-1 shrink-0">
        <div className="relative w-9 h-9">
          {/* Swap Fill & Stroke (Top-Right corner) */}
          <button
            type="button"
            onClick={onSwapColors}
            title="Swap Fill & Stroke (Shift+X)"
            className="absolute top-0 right-0 z-10 p-0.5 rounded-xs text-[var(--vm-text-secondary)] hover:text-[var(--vm-text-primary)]"
          >
            <ArrowLeftRight className="w-2.5 h-2.5" />
          </button>

          {/* Default White Fill / Black Stroke (Bottom-Left corner) */}
          <button
            type="button"
            onClick={onResetDefaultColors}
            title="Default White Fill & Black Stroke (D)"
            className="absolute bottom-0 left-0 z-10 w-3.5 h-3.5 hover:opacity-90"
          >
            <span className="absolute bottom-0 right-0 w-2 h-2 bg-black border border-white/70 block" />
            <span className="absolute top-0 left-0 w-2 h-2 bg-white border border-slate-700 block" />
          </button>

          {/* Stroke Square (Hollow Frame) */}
          <label
            title="Stroke Color"
            onClick={() => setActiveSwatchTarget('stroke')}
            className={`absolute bottom-0 right-0 w-5 h-5 rounded-[1px] border cursor-pointer overflow-hidden shadow-xs ${
              activeSwatchTarget === 'stroke' ? 'border-sky-400 z-[5]' : 'border-[#1A1A1A] z-[2]'
            }`}
          >
            <input
              type="color"
              value={safeStroke}
              onChange={(e) => onChangeStroke(e.target.value)}
              className="opacity-0 w-full h-full cursor-pointer"
            />
            <span
              className="absolute inset-0 pointer-events-none flex items-center justify-center bg-[var(--vm-bg-panel)]"
              style={{ border: strokeNone ? '3px solid #FFFFFF' : `4px solid ${safeStroke}` }}
            >
              {strokeNone && <span className="w-full h-0.5 bg-rose-500 -rotate-45 block" />}
            </span>
          </label>

          {/* Fill Square */}
          <label
            title="Fill Color"
            onClick={() => setActiveSwatchTarget('fill')}
            className={`absolute top-0 left-0 w-5 h-5 rounded-[1px] border cursor-pointer overflow-hidden shadow-xs ${
              activeSwatchTarget === 'fill' ? 'border-sky-400 z-[6]' : 'border-[#1A1A1A] z-[4]'
            }`}
          >
            <input
              type="color"
              value={safeFill}
              onChange={(e) => onChangeFill(e.target.value)}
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

        {/* Classic 3 Paint-Mode Micro Buttons: Solid Color / Gradient / None */}
        <div className="flex items-center justify-center gap-0.5">
          <button
            type="button"
            onClick={() => onOpenColorPanel?.()}
            title="Open Solid Color Panel"
            className="w-3.5 h-3.5 rounded-[1px] border border-[var(--vm-border)] hover:border-sky-400 flex items-center justify-center"
            style={{ backgroundColor: safeFill }}
          />
          <button
            type="button"
            onClick={() => onApplyQuickGradient?.()}
            title="Apply Gradient Fill"
            className="w-3.5 h-3.5 rounded-[1px] border border-[var(--vm-border)] hover:border-sky-400"
            style={{ background: 'linear-gradient(135deg, #F8FAFC 0%, #38BDF8 55%, #0F172A 100%)' }}
          />
          <button
            type="button"
            onClick={() => onSetNoneColor(activeSwatchTarget)}
            title={`Clear ${activeSwatchTarget === 'fill' ? 'Fill' : 'Stroke'} (/)`}
            className="w-3.5 h-3.5 rounded-[1px] border border-[var(--vm-border)] bg-white hover:border-rose-400 relative overflow-hidden"
          >
            <span className="absolute inset-0 bg-[linear-gradient(to_top_right,transparent_44%,#EF4444_47%,#EF4444_53%,transparent_56%)]" />
          </button>
        </div>
      </div>
    </aside>
  );
};
