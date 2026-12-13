import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  ChevronsLeft,
  ChevronsRight,
  MoreHorizontal,
  PanelLeftClose,
  PanelLeftOpen,
} from 'lucide-react';
import { DrawMode } from '../app/useVectorEditor';
import { normalizeHex } from '../engine/colorEngine';
import { ToolId, WorkspaceMode } from '../engine/types';
import { ALL_TOOLS, TOOL_GROUPS, ToolDef } from '../tools/toolDefinitions';
import { DrawModeIcon, TOOL_ICONS } from './toolIcons';

interface ToolsSidebarProps {
  activeTool: ToolId;
  onSelectTool: (tool: ToolId) => void;
  workspaceMode: WorkspaceMode;
  fillColor: string;
  strokeColor: string;
  fillNone?: boolean;
  strokeNone?: boolean;
  activeSwatchTarget?: 'fill' | 'stroke';
  onChangeSwatchTarget?: (target: 'fill' | 'stroke') => void;
  onSwapColors: () => void;
  onResetDefaultColors: () => void;
  onSetNoneColor: (target: 'fill' | 'stroke') => void;
  onChangeFill: (color: string) => void;
  onChangeStroke: (color: string) => void;
  onOpenColorPanel?: () => void;
  onApplyQuickGradient?: () => void;
  drawMode?: DrawMode;
  onChangeDrawMode?: (mode: DrawMode) => void;
  collapsed?: boolean;
  onToggleCollapse?: () => void;
}

export const ToolsSidebar: React.FC<ToolsSidebarProps> = ({
  activeTool,
  onSelectTool,
  workspaceMode,
  fillColor,
  strokeColor,
  fillNone,
  strokeNone,
  activeSwatchTarget: controlledTarget,
  onChangeSwatchTarget,
  onSwapColors,
  onResetDefaultColors,
  onSetNoneColor,
  onChangeFill,
  onChangeStroke,
  onOpenColorPanel,
  onApplyQuickGradient,
  drawMode = 'normal',
  onChangeDrawMode,
  collapsed: controlledCollapsed,
  onToggleCollapse,
}) => {
  // Default to classic 2-column Illustrator toolbar layout matching the reference layout
  const [twoCol, setTwoCol] = useState(true);
  const [localCollapsed, setLocalCollapsed] = useState(false);
  const collapsed = controlledCollapsed ?? localCollapsed;
  const toggleCollapsed = () => {
    if (onToggleCollapse) onToggleCollapse();
    else setLocalCollapsed((v) => !v);
  };
  const [localTarget, setLocalTarget] = useState<'fill' | 'stroke'>('fill');
  const activeSwatchTarget = controlledTarget ?? localTarget;
  const setActiveSwatchTarget = (t: 'fill' | 'stroke') => {
    setLocalTarget(t);
    onChangeSwatchTarget?.(t);
  };

  const [openFlyout, setOpenFlyout] = useState<{ groupId: string; top: number } | null>(null);
  const [showAllToolsDrawer, setShowAllToolsDrawer] = useState(false);
  const [groupPrimaryTool, setGroupPrimaryTool] = useState<Record<string, ToolId>>({});
  const sidebarRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const onMouseDown = (e: MouseEvent) => {
      if (sidebarRef.current && !sidebarRef.current.contains(e.target as Node)) {
        setOpenFlyout(null);
        setShowAllToolsDrawer(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpenFlyout(null);
        setShowAllToolsDrawer(false);
      }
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

  const safeFill = normalizeHex(fillColor || '#FFFFFF');
  const safeStroke = normalizeHex(strokeColor || '#0F172A');

  const computeFlyoutTop = (btnEl: HTMLElement, toolCount: number) => {
    const rect = btnEl.getBoundingClientRect();
    const estHeight = toolCount * 32 + 44;
    return Math.max(8, Math.min(rect.top, window.innerHeight - estHeight - 12));
  };

  const flyoutLeft = twoCol ? 72 : 46;

  const cycleDrawMode = () => {
    const order: DrawMode[] = ['normal', 'behind', 'inside'];
    const next = order[(order.indexOf(drawMode) + 1) % order.length];
    onChangeDrawMode?.(next);
  };

  return (
    <aside
      ref={sidebarRef}
      className={`relative z-30 shrink-0 h-full bg-[var(--vm-bg-panel)] border-r border-[var(--vm-border)] flex flex-col items-center justify-between select-none overflow-hidden vm-dock-panel ${
        collapsed ? 'w-7' : twoCol ? 'w-[68px]' : 'w-[42px]'
      }`}
    >
      {/* Top Grip, 1-Col / 2-Col Toggle & Dock Collapse/Expand Button */}
      <div className="w-full h-5 border-b border-[var(--vm-border)] bg-[var(--vm-bg-app)] flex items-center justify-between px-1 shrink-0">
        {collapsed ? (
          <button
            type="button"
            onClick={toggleCollapsed}
            title="Expand Tools Dock"
            aria-label="Expand Tools Dock"
            className="w-full h-4 rounded-xs flex items-center justify-center text-[var(--vm-text-secondary)] hover:text-[var(--vm-accent)] hover:bg-[var(--vm-bg-elevated)] transition-colors"
          >
            <PanelLeftOpen className="w-3.5 h-3.5" />
          </button>
        ) : (
          <>
            <button
              type="button"
              onClick={() => setTwoCol((v) => !v)}
              title={twoCol ? 'Switch to Single-Column Tools' : 'Switch to Double-Column Tools'}
              className="p-0.5 rounded-xs text-[var(--vm-text-muted)] hover:text-[var(--vm-text-primary)] flex items-center"
            >
              {twoCol ? <ChevronsLeft className="w-3 h-3" /> : <ChevronsRight className="w-3 h-3" />}
            </button>
            {twoCol && (
              <div className="flex items-center gap-[2px] opacity-35" aria-hidden="true">
                <span className="w-0.5 h-2.5 bg-current rounded-full" />
                <span className="w-0.5 h-2.5 bg-current rounded-full" />
              </div>
            )}
            <button
              type="button"
              onClick={toggleCollapsed}
              title="Collapse Tools Dock"
              aria-label="Collapse Tools Dock"
              className="p-0.5 rounded-xs text-[var(--vm-text-muted)] hover:text-[var(--vm-text-primary)] hover:bg-[var(--vm-bg-elevated)] flex items-center transition-colors"
            >
              <PanelLeftClose className="w-3 h-3" />
            </button>
          </>
        )}
      </div>

      {/* Sliding Dock Body Container */}
      <div className="relative flex-1 w-full overflow-hidden">
        {/* Collapsed Mini Indicator Strip (slides in from left when collapsed) */}
        <div
          aria-hidden={!collapsed}
          className={`absolute inset-0 flex flex-col items-center justify-between py-1.5 vm-spring-drawer ${
            collapsed ? 'translate-x-0 scale-100 opacity-100' : '-translate-x-5 scale-95 opacity-0 pointer-events-none'
          }`}
        >
          <button
            type="button"
            onClick={toggleCollapsed}
            title={`Active Tool: ${activeTool} — Click to Expand Tools Dock`}
            className="w-5 h-5 rounded-xs flex items-center justify-center bg-[var(--vm-bg-app)] text-[var(--vm-accent)] border border-[var(--vm-border-subtle)]"
          >
            {TOOL_ICONS[activeTool]}
          </button>
          <button
            type="button"
            onClick={toggleCollapsed}
            title="Expand Tools Dock"
            className="flex flex-col items-center gap-1 pb-1"
          >
            <span
              className="w-3.5 h-3.5 rounded-[1px] border border-[var(--vm-border)]"
              style={{ backgroundColor: fillNone ? '#ffffff' : safeFill }}
            />
            <span
              className="w-3.5 h-3.5 rounded-[1px] border-2 bg-[var(--vm-bg-panel)]"
              style={{ borderColor: strokeNone ? '#94A3B8' : safeStroke }}
            />
          </button>
        </div>

        {/* Expanded Full Toolbar Drawer (slides cleanly out/in horizontally) */}
        <div
          aria-hidden={collapsed}
          className={`h-full flex flex-col items-center justify-between vm-spring-drawer ${
            twoCol ? 'w-[68px]' : 'w-[42px]'
          } ${collapsed ? '-translate-x-6 scale-95 opacity-0 pointer-events-none' : 'translate-x-0 scale-100 opacity-100'}`}
        >
      {/* 14-Row x 2-Column Tool Grid */}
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
                  setShowAllToolsDrawer(false);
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
                  setShowAllToolsDrawer(false);
                  if (hasFlyout) {
                    setOpenFlyout(
                      isFlyoutOpen ? null : { groupId: group.id, top: computeFlyoutTop(e.currentTarget, group.tools.length) }
                    );
                  }
                }}
                className={`relative rounded-xs flex items-center justify-center transition-colors ${
                  twoCol ? 'w-[28px] h-[26px]' : 'w-8 h-7'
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
                  className="fixed z-50 w-60 p-1.5 rounded-lg bg-[var(--vm-bg-panel)] border border-[var(--vm-border)] shadow-2xl vm-menu-pop"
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

      {/* Bottom Classic Illustrator Fill/Stroke, Paint Mode Micro Bar, Draw Mode & Edit Toolbar */}
      <div className="py-1.5 border-t border-[var(--vm-border)] bg-[var(--vm-bg-panel)] flex flex-col items-center gap-1.5 w-full px-1 shrink-0">
        {/* Fill & Stroke Overlapping Dual Swatch */}
        <div className="relative w-10 h-10">
          {/* Swap Fill & Stroke (Top-Right) */}
          <button
            type="button"
            onClick={onSwapColors}
            title="Swap Fill & Stroke (Shift+X)"
            className="absolute top-0 right-0 z-10 p-0.5 rounded-xs text-[var(--vm-text-secondary)] hover:text-[var(--vm-text-primary)]"
          >
            <ArrowLeftRight className="w-2.5 h-2.5" />
          </button>

          {/* Default White Fill / Black Stroke (Bottom-Left) */}
          <button
            type="button"
            onClick={onResetDefaultColors}
            title="Default Fill & Stroke (D)"
            className="absolute bottom-0 left-0 z-10 w-3.5 h-3.5 hover:opacity-90"
          >
            <span className="absolute bottom-0 right-0 w-2 h-2 bg-black border border-white/70 block" />
            <span className="absolute top-0 left-0 w-2 h-2 bg-white border border-slate-700 block" />
          </button>

          {/* Stroke Square (Hollow Frame) */}
          <label
            title="Stroke Color (Press X to toggle Fill/Stroke)"
            onClick={() => setActiveSwatchTarget('stroke')}
            className={`absolute bottom-0 right-0 w-[22px] h-[22px] rounded-[1px] border cursor-pointer overflow-hidden shadow-xs ${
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
              style={{ border: strokeNone ? '3px solid #FFFFFF' : `4.5px solid ${safeStroke}` }}
            >
              {strokeNone && <span className="w-full h-0.5 bg-rose-500 -rotate-45 block" />}
            </span>
          </label>

          {/* Fill Square */}
          <label
            title="Fill Color (Press X to toggle Fill/Stroke)"
            onClick={() => setActiveSwatchTarget('fill')}
            className={`absolute top-0 left-0 w-[22px] h-[22px] rounded-[1px] border cursor-pointer overflow-hidden shadow-xs ${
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

        {/* 3-Button Paint Mode Bar: Color / Gradient / None */}
        <div className="flex items-center justify-center gap-0.5">
          <button
            type="button"
            onClick={() => onOpenColorPanel?.()}
            title="Solid Color (<)"
            className="w-4 h-3.5 rounded-[1px] border border-[var(--vm-border)] hover:border-sky-400 flex items-center justify-center"
            style={{ backgroundColor: activeSwatchTarget === 'fill' ? safeFill : safeStroke }}
          />
          <button
            type="button"
            onClick={() => onApplyQuickGradient?.()}
            title="Gradient Fill (.)"
            className="w-4 h-3.5 rounded-[1px] border border-[var(--vm-border)] hover:border-sky-400"
            style={{ background: 'linear-gradient(135deg, #F8FAFC 0%, #38BDF8 55%, #0F172A 100%)' }}
          />
          <button
            type="button"
            onClick={() => onSetNoneColor(activeSwatchTarget)}
            title={`None — Clear ${activeSwatchTarget === 'fill' ? 'Fill' : 'Stroke'} (/)`}
            className="w-4 h-3.5 rounded-[1px] border border-[var(--vm-border)] bg-white hover:border-rose-400 relative overflow-hidden"
          >
            <span className="absolute inset-0 bg-[linear-gradient(to_top_right,transparent_44%,#EF4444_47%,#EF4444_53%,transparent_56%)]" />
          </button>
        </div>

        {/* Draw Mode Selector: Normal / Behind / Inside (Shift+D) */}
        {twoCol ? (
          <div className="grid grid-cols-3 gap-0.5 w-full px-0.5" title="Draw Mode (Shift+D): Normal / Behind / Inside">
            {(
              [
                { mode: 'normal', label: 'Draw Normal (Shift+D)' },
                { mode: 'behind', label: 'Draw Behind (Shift+D)' },
                { mode: 'inside', label: 'Draw Inside Selected Shape (Shift+D)' },
              ] as const
            ).map((item) => (
              <button
                key={item.mode}
                type="button"
                title={item.label}
                onClick={() => onChangeDrawMode?.(item.mode)}
                className={`h-4.5 rounded-xs flex items-center justify-center border transition-colors ${
                  drawMode === item.mode
                    ? 'bg-[var(--vm-bg-app)] text-[var(--vm-accent)] border-[var(--vm-border-subtle)]'
                    : 'border-transparent text-[var(--vm-text-muted)] hover:text-[var(--vm-text-primary)] hover:bg-[var(--vm-bg-elevated)]'
                }`}
              >
                <DrawModeIcon mode={item.mode} />
              </button>
            ))}
          </div>
        ) : (
          <button
            type="button"
            title={`Draw Mode: ${drawMode} (Click or Shift+D to cycle)`}
            onClick={cycleDrawMode}
            className="w-7 h-5 rounded-xs flex items-center justify-center bg-[var(--vm-bg-app)] border border-[var(--vm-border-subtle)] text-[var(--vm-accent)]"
          >
            <DrawModeIcon mode={drawMode} />
          </button>
        )}

        {/* Edit / All Tools Popover Trigger (...) */}
        <button
          type="button"
          title="All Tools & Toolbar Layout"
          onClick={() => {
            setOpenFlyout(null);
            setShowAllToolsDrawer((v) => !v);
          }}
          className={`w-full h-4 rounded-xs flex items-center justify-center transition-colors ${
            showAllToolsDrawer
              ? 'bg-[var(--vm-bg-app)] text-[var(--vm-accent)]'
              : 'text-[var(--vm-text-muted)] hover:text-[var(--vm-text-primary)] hover:bg-[var(--vm-bg-elevated)]'
          }`}
        >
          <MoreHorizontal className="w-3.5 h-3.5" />
        </button>

        {showAllToolsDrawer && (
          <div
            className="fixed bottom-8 z-50 w-72 max-h-[70vh] overflow-y-auto p-2 rounded-lg bg-[var(--vm-bg-panel)] border border-[var(--vm-border)] shadow-2xl vm-menu-pop"
            style={{ left: flyoutLeft }}
          >
            <div className="flex items-center justify-between pb-1.5 mb-2 border-b border-[var(--vm-border-subtle)]">
              <span className="text-[11px] font-semibold">All Studio Tools ({ALL_TOOLS.length})</span>
              <button
                type="button"
                onClick={() => setTwoCol((v) => !v)}
                className="px-1.5 py-0.5 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] text-[10px]"
              >
                {twoCol ? '1-Col View' : '2-Col View'}
              </button>
            </div>
            <div className="grid grid-cols-2 gap-1">
              {ALL_TOOLS.map((tool) => (
                <button
                  key={tool.id}
                  type="button"
                  onClick={() => {
                    onSelectTool(tool.id);
                    setShowAllToolsDrawer(false);
                  }}
                  className={`px-2 py-1.5 rounded flex items-center justify-between text-[11px] text-left transition-colors ${
                    activeTool === tool.id
                      ? 'bg-sky-500/20 text-sky-400'
                      : 'text-[var(--vm-text-primary)] hover:bg-[var(--vm-bg-elevated)]'
                  }`}
                >
                  <span className="flex items-center gap-1.5 truncate">
                    <span className="shrink-0">{TOOL_ICONS[tool.id]}</span>
                    <span className="truncate">{tool.name.replace(' Tool', '')}</span>
                  </span>
                  {tool.shortcut && (
                    <span className="text-[9px] font-mono-tabular text-[var(--vm-text-muted)] ml-1 shrink-0">
                      {tool.shortcut}
                    </span>
                  )}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
        </div>
      </div>
    </aside>
  );
};
