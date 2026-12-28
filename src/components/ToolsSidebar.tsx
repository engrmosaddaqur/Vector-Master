import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { buildShortcutBadgeMap } from '../app/shortcutLabels';
import {
  ArrowLeftRight,
  Check,
  ChevronDown,
  ChevronsLeft,
  ChevronsRight,
  ChevronUp,
  LayoutGrid,
  Maximize2,
  MoreHorizontal,
  PanelBottom,
  PanelLeft,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRight,
  PanelTop,
  PictureInPicture2,
  RotateCcw,
  Rows3,
  Search,
} from 'lucide-react';
import { DrawMode } from '../app/useVectorEditor';
import { normalizeHex } from '../engine/colorEngine';
import { DockSide, computeMagneticEdgeSnap } from '../engine/dockLayoutSchema';
import {
  LONG_PRESS_FLYOUT_MS,
  ScreenMode,
  resolveToolGroupId,
} from '../engine/toolStateSchema';
import { ToolId, WorkspaceMode } from '../engine/types';
import {
  ALL_TOOLS,
  TOOL_CATEGORY_SECTIONS,
  TOOL_GROUPS,
  ToolDef,
  ToolGroup,
} from '../tools/toolDefinitions';
import { getToolDoubleClickLabel } from '../tools/universalToolSystem';
import { DrawModeIcon, TOOL_ICONS } from './toolIcons';

export type ToolsLayoutMode = 'vertical' | 'horizontal-rows';

interface ToolsSidebarProps {
  activeTool: ToolId;
  onSelectTool: (tool: ToolId) => void;
  onDoubleClickTool?: (tool: ToolId) => void;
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
  layoutMode?: ToolsLayoutMode;
  onChangeLayoutMode?: (mode: ToolsLayoutMode) => void;
  screenMode?: ScreenMode;
  onCycleScreenMode?: () => void;
  dockPosition?: 'left' | 'right' | 'top' | 'bottom' | 'float';
  floatingBounds?: { x: number; y: number; width: number; height: number };
  onChangeDockPosition?: (dock: 'left' | 'right' | 'top' | 'bottom' | 'float', pos?: { x: number; y: number }) => void;
  onChangeFloatingBounds?: (patch: { x?: number; y?: number; width?: number; height?: number }) => void;
  onSnapZoneChange?: (zone: DockSide | null) => void;
  onRestoreAllPanels?: () => void;
}

interface HoveredToolTip {
  id: string;
  name: string;
  shortcut?: string;
  description: string;
  hasFlyout?: boolean;
  groupCount?: number;
  icon?: React.ReactNode;
  top: number;
  left: number;
}

export const ToolsSidebar: React.FC<ToolsSidebarProps> = ({
  activeTool,
  onSelectTool,
  onDoubleClickTool,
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
  layoutMode: controlledLayoutMode,
  onChangeLayoutMode,
  screenMode = 'normal',
  onCycleScreenMode,
  dockPosition = 'left',
  floatingBounds,
  onChangeDockPosition,
  onChangeFloatingBounds,
  onSnapZoneChange,
  onRestoreAllPanels,
}) => {
  const isFloating = dockPosition === 'float';
  const floatBox = floatingBounds ?? { x: 92, y: 120, width: 84, height: 520 };
  const [isResizingTools, setIsResizingTools] = useState(false);
  const [keymapVer, setKeymapVer] = useState(0);
  useEffect(() => {
    const bump = () => setKeymapVer((v) => v + 1);
    window.addEventListener('focus', bump);
    window.addEventListener('storage', bump);
    return () => {
      window.removeEventListener('focus', bump);
      window.removeEventListener('storage', bump);
    };
  }, []);
  const shortcutBadges = useMemo(() => buildShortcutBadgeMap(), [keymapVer]);
  // Default to classic 2-column Illustrator toolbar layout matching the reference layout
  const [twoCol, setTwoCol] = useState(true);
  const [localLayoutMode, setLocalLayoutMode] = useState<ToolsLayoutMode>('vertical');
  const layoutMode = controlledLayoutMode ?? localLayoutMode;
  const setLayoutMode = (m: ToolsLayoutMode) => {
    setLocalLayoutMode(m);
    onChangeLayoutMode?.(m);
  };
  const [verticalDensity, setVerticalDensity] = useState<'normal' | 'compact' | 'ultra'>('normal');
  const [localCollapsed, setLocalCollapsed] = useState(false);
  const collapsed = controlledCollapsed ?? localCollapsed;
  const toggleCollapsed = () => {
    setHoveredTooltip(null);
    if (onToggleCollapse) onToggleCollapse();
    else setLocalCollapsed((v) => !v);
  };
  const [localTarget, setLocalTarget] = useState<'fill' | 'stroke'>('fill');
  const activeSwatchTarget = controlledTarget ?? localTarget;
  const setActiveSwatchTarget = (t: 'fill' | 'stroke') => {
    setLocalTarget(t);
    onChangeSwatchTarget?.(t);
  };

  const [openFlyout, setOpenFlyout] = useState<{ groupId: string; top: number; left: number } | null>(null);
  const [showAllToolsDrawer, setShowAllToolsDrawer] = useState(false);
  const [floatMenuOpen, setFloatMenuOpen] = useState(false);
  const [floatMenuPos, setFloatMenuPos] = useState<{ top: number; left: number }>({ top: 48, left: 48 });
  const [drawerQuery, setDrawerQuery] = useState('');
  const [groupPrimaryTool, setGroupPrimaryTool] = useState<Record<string, ToolId>>({});
  const [hoveredTooltip, setHoveredTooltip] = useState<HoveredToolTip | null>(null);
  const [holdingGroupId, setHoldingGroupId] = useState<string | null>(null);
  const [scrollState, setScrollState] = useState<{ canUp: boolean; canDown: boolean }>({ canUp: false, canDown: false });
  const hoverTimerRef = useRef<number | null>(null);
  const holdTimerRef = useRef<number | null>(null);
  const holdOpenedGroupRef = useRef<string | null>(null);
  const holdActiveRef = useRef(false);
  const sidebarRef = useRef<HTMLElement>(null);
  const flyoutRef = useRef<HTMLDivElement>(null);
  const floatMenuRef = useRef<HTMLDivElement>(null);
  const floatMenuBtnRef = useRef<HTMLButtonElement>(null);
  const drawerRef = useRef<HTMLDivElement>(null);
  const gridContainerRef = useRef<HTMLDivElement>(null);
  const toolGridRef = useRef<HTMLDivElement>(null);
  const measureRafRef = useRef<number | null>(null);

  useEffect(() => {
    if ((collapsed || layoutMode === 'horizontal-rows') && floatMenuOpen) {
      setFloatMenuOpen(false);
    }
  }, [collapsed, layoutMode, floatMenuOpen]);

  const toggleToolsOptionsMenu = () => {
    clearHoverTooltip();
    if (!floatMenuOpen && floatMenuBtnRef.current) {
      const rect = floatMenuBtnRef.current.getBoundingClientRect();
      const menuWidth = 208;
      const menuHeight = 350;
      const rawLeft = dockPosition === 'left' ? rect.left : rect.right - menuWidth;
      setFloatMenuPos({
        top: Math.max(8, Math.min(window.innerHeight - menuHeight, rect.bottom + 4)),
        left: Math.max(8, Math.min(window.innerWidth - menuWidth - 8, rawLeft)),
      });
    }
    setFloatMenuOpen((v) => !v);
  };

  useEffect(() => {
    if (!floatMenuOpen) return;
    const onDocDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (floatMenuRef.current?.contains(target)) return;
      if (floatMenuBtnRef.current?.contains(target)) return;
      setFloatMenuOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setFloatMenuOpen(false);
    };
    window.addEventListener('mousedown', onDocDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onDocDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [floatMenuOpen]);

  const measureLayoutAndScroll = useCallback(() => {
    const outer = gridContainerRef.current;
    if (outer && outer.clientHeight > 0) {
      const h = outer.clientHeight;
      setVerticalDensity((prev) => {
        if (prev === 'ultra') return h > 355 ? (h > 460 ? 'normal' : 'compact') : 'ultra';
        if (prev === 'compact') return h < 320 ? 'ultra' : h > 460 ? 'normal' : 'compact';
        return h < 320 ? 'ultra' : h < 425 ? 'compact' : 'normal';
      });
    }
    const el = toolGridRef.current;
    if (!el) return;
    const canUp = el.scrollTop > 4;
    const canDown = el.scrollTop + el.clientHeight < el.scrollHeight - 6;
    setScrollState((prev) => (prev.canUp === canUp && prev.canDown === canDown ? prev : { canUp, canDown }));
  }, []);

  const updateScrollState = useCallback(() => {
    const el = toolGridRef.current;
    if (!el) return;
    const canUp = el.scrollTop > 4;
    const canDown = el.scrollTop + el.clientHeight < el.scrollHeight - 6;
    setScrollState((prev) => (prev.canUp === canUp && prev.canDown === canDown ? prev : { canUp, canDown }));
  }, []);

  const scheduleMeasure = useCallback(() => {
    if (measureRafRef.current !== null) return;
    measureRafRef.current = window.requestAnimationFrame(() => {
      measureRafRef.current = null;
      measureLayoutAndScroll();
    });
  }, [measureLayoutAndScroll]);

  // Keep groupPrimaryTool synced whenever activeTool changes via shortcut, menu, or command search
  useEffect(() => {
    const ownerGroup = TOOL_GROUPS.find((g) => g.tools.some((t) => t.id === activeTool));
    if (!ownerGroup) return;
    setGroupPrimaryTool((prev) => (prev[ownerGroup.id] === activeTool ? prev : { ...prev, [ownerGroup.id]: activeTool }));
  }, [activeTool]);

  const clearHoverTooltip = () => {
    if (hoverTimerRef.current !== null) {
      window.clearTimeout(hoverTimerRef.current);
      hoverTimerRef.current = null;
    }
    setHoveredTooltip(null);
  };

  const clearHoldTimer = () => {
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
  };

  const showHoverTooltip = (
    el: HTMLElement,
    info: Omit<HoveredToolTip, 'top' | 'left'>,
    immediate = false
  ) => {
    if (openFlyout || showAllToolsDrawer) return;
    if (hoverTimerRef.current !== null) {
      window.clearTimeout(hoverTimerRef.current);
      hoverTimerRef.current = null;
    }
    const rect = el.getBoundingClientRect();
    const sideRect = sidebarRef.current?.getBoundingClientRect();
    const left = (sideRect ? sideRect.right : rect.right) + 8;
    const top = Math.max(36, Math.min(window.innerHeight - 84, rect.top + rect.height / 2));

    const apply = () => {
      setHoveredTooltip({
        ...info,
        top,
        left,
      });
    };

    if (immediate || hoveredTooltip) {
      apply();
    } else {
      hoverTimerRef.current = window.setTimeout(apply, 90);
    }
  };

  useEffect(() => {
    return () => {
      if (hoverTimerRef.current !== null) {
        window.clearTimeout(hoverTimerRef.current);
      }
      clearHoldTimer();
    };
  }, []);

  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      const insideSidebar = Boolean(sidebarRef.current?.contains(target));
      const insideFlyout = Boolean(flyoutRef.current?.contains(target));
      const insideDrawer = Boolean(drawerRef.current?.contains(target));
      if (!insideSidebar && !insideFlyout && !insideDrawer) {
        setOpenFlyout(null);
        setShowAllToolsDrawer(false);
        setHoveredTooltip(null);
      }
    };
    const onWindowPointerUp = () => {
      clearHoldTimer();
      setHoldingGroupId(null);
      window.setTimeout(() => {
        holdActiveRef.current = false;
        holdOpenedGroupRef.current = null;
      }, 60);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpenFlyout(null);
        setShowAllToolsDrawer(false);
        setHoveredTooltip(null);
      }
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointerup', onWindowPointerUp);
    window.addEventListener('pointercancel', onWindowPointerUp);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerup', onWindowPointerUp);
      window.removeEventListener('pointercancel', onWindowPointerUp);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  const visibleGroups = useMemo(
    () =>
      TOOL_GROUPS.map((group) => {
        const filtered = group.tools.filter((t) => {
          if (workspaceMode === 'beginner') return t.beginnerVisible;
          if (workspaceMode === 'standard') return t.standardVisible || t.beginnerVisible;
          return true;
        });
        return { ...group, tools: filtered };
      }).filter((g) => g.tools.length > 0),
    [workspaceMode]
  );

  const visibleByCategory = useMemo(() => {
    const map = new Map(visibleGroups.map((g) => [g.id, g]));
    const assigned = new Set<string>();
    const sections = TOOL_CATEGORY_SECTIONS.map((sec) => {
      const groups = sec.groupIds
        .map((id) => {
          const g = map.get(id);
          if (g) assigned.add(id);
          return g;
        })
        .filter((g): g is ToolGroup => Boolean(g));
      return { ...sec, groups };
    }).filter((s) => s.groups.length > 0);
    const extras = visibleGroups.filter((g) => !assigned.has(g.id));
    if (extras.length > 0) {
      sections.push({ id: 'more', label: 'More', row: 2, groupIds: extras.map((e) => e.id), groups: extras });
    }
    return sections;
  }, [visibleGroups]);

  // Adaptive vertical density so ALL 30 standard tool groups fit on screen with zero scrolling
  const fitDensity: 'normal' | 'compact' | 'ultra' =
    layoutMode === 'horizontal-rows' || !twoCol ? 'normal' : verticalDensity;
  const floatColCount = Math.max(1, Math.min(6, Math.floor((floatBox.width - 10) / 30)));
  const colCount = isFloating
    ? floatColCount
    : twoCol
      ? fitDensity === 'ultra'
        ? 3
        : 2
      : 1;
  const dockWidthClass = isFloating
    ? ''
    : collapsed
      ? 'w-7'
      : colCount === 3
        ? 'w-[92px]'
        : twoCol
          ? 'w-[68px]'
          : 'w-[42px]';

  const startToolsFloatDrag = (e: React.PointerEvent) => {
    if (e.button !== 0 || (e.target as HTMLElement).closest('button')) return;
    if (!onChangeDockPosition) return;
    e.stopPropagation();
    e.preventDefault();
    const startX = e.clientX;
    const startY = e.clientY;
    let nowFloating = isFloating;
    let grabOffsetX = isFloating ? e.clientX - floatBox.x : Math.round(floatBox.width * 0.5);
    let grabOffsetY = isFloating ? e.clientY - floatBox.y : 12;
    let moved = false;
    let snappedZone: DockSide | null = null;
    const detachOrigin = { x: e.clientX, y: e.clientY };

    const getViewportRect = () => ({
      left: 0,
      top: 0,
      width: window.innerWidth,
      height: window.innerHeight,
    });

    const onMove = (ev: PointerEvent) => {
      const dx = ev.clientX - startX;
      const dy = ev.clientY - startY;
      if (!nowFloating) {
        if (Math.hypot(dx, dy) < 6) return;
        nowFloating = true;
        moved = true;
        snappedZone = null;
        const nextX = Math.max(0, Math.min(window.innerWidth - 48, ev.clientX - grabOffsetX));
        const nextY = Math.max(0, Math.min(window.innerHeight - 36, ev.clientY - grabOffsetY));
        onChangeDockPosition('float', { x: nextX, y: nextY });
        return;
      }

      if (!moved && Math.hypot(dx, dy) >= 2) moved = true;
      const rawX = ev.clientX - grabOffsetX;
      const rawY = ev.clientY - grabOffsetY;
      const canSnap = isFloating || Math.hypot(ev.clientX - detachOrigin.x, ev.clientY - detachOrigin.y) >= 32;
      if (canSnap) {
        const snap = computeMagneticEdgeSnap(
          rawX,
          rawY,
          Math.max(48, floatBox.width),
          Math.max(220, floatBox.height),
          getViewportRect(),
          ev.clientX,
          ev.clientY,
          snappedZone
        );
        if (snap.snappedZone !== snappedZone) {
          snappedZone = snap.snappedZone;
          onSnapZoneChange?.(snappedZone);
        }
        onChangeFloatingBounds?.({ x: snap.x, y: snap.y });
      } else {
        const nextX = Math.max(0, Math.min(window.innerWidth - 48, rawX));
        const nextY = Math.max(0, Math.min(window.innerHeight - 36, rawY));
        if (snappedZone !== null) {
          snappedZone = null;
          onSnapZoneChange?.(null);
        }
        onChangeFloatingBounds?.({ x: nextX, y: nextY });
      }
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      onSnapZoneChange?.(null);
      if (moved && nowFloating && snappedZone) {
        onChangeDockPosition(snappedZone);
      }
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  const startToolsResize = (e: React.PointerEvent, dir: 'e' | 's' | 'se') => {
    if (!isFloating || !onChangeFloatingBounds) return;
    e.stopPropagation();
    e.preventDefault();
    const startX = e.clientX;
    const startY = e.clientY;
    const origW = floatBox.width;
    const origH = floatBox.height;
    setIsResizingTools(true);

    const onMove = (ev: PointerEvent) => {
      const dx = ev.clientX - startX;
      const dy = ev.clientY - startY;
      const patch: { width?: number; height?: number } = {};
      if (dir === 'e' || dir === 'se') {
        patch.width = Math.max(48, Math.min(280, origW + dx));
      }
      if (dir === 's' || dir === 'se') {
        const maxH = typeof window !== 'undefined' ? Math.max(260, window.innerHeight - floatBox.y - 20) : 860;
        patch.height = Math.max(220, Math.min(maxH, origH + dy));
      }
      onChangeFloatingBounds(patch);
    };

    const onUp = () => {
      setIsResizingTools(false);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  useEffect(() => {
    const outer = gridContainerRef.current;
    const grid = toolGridRef.current;
    if (!outer && !grid) return;
    scheduleMeasure();
    const ro = new ResizeObserver(scheduleMeasure);
    if (outer) ro.observe(outer);
    if (grid && grid !== outer) ro.observe(grid);
    window.addEventListener('resize', scheduleMeasure);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', scheduleMeasure);
      if (measureRafRef.current !== null) {
        window.cancelAnimationFrame(measureRafRef.current);
        measureRafRef.current = null;
      }
    };
  }, [collapsed, twoCol, layoutMode, visibleGroups.length, scheduleMeasure]);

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
    const estHeight = toolCount * 46 + 44;
    if (layoutMode === 'horizontal-rows') {
      return Math.max(8, Math.min(rect.bottom + 4, window.innerHeight - estHeight - 10));
    }
    return Math.max(8, Math.min(rect.top, window.innerHeight - estHeight - 10));
  };

  const getFlyoutLeft = (btnEl?: HTMLElement | null) => {
    const sideRect = sidebarRef.current?.getBoundingClientRect();
    const btnRect = btnEl?.getBoundingClientRect();
    if (layoutMode === 'horizontal-rows' && btnRect) {
      return Math.max(8, Math.min(btnRect.left, window.innerWidth - 280));
    }
    const anchorRight = sideRect ? sideRect.right : btnRect ? btnRect.right : twoCol ? 68 : 42;
    return Math.round(anchorRight + 6);
  };
  const flyoutLeft = getFlyoutLeft();

  const openGroupFlyout = (group: ToolGroup, btnEl: HTMLElement, selectPrimary: boolean) => {
    clearHoverTooltip();
    setShowAllToolsDrawer(false);
    if (selectPrimary) {
      const primary = getPrimaryTool(group.id, group.tools);
      onSelectTool(primary.id);
    }
    setOpenFlyout({
      groupId: group.id,
      top: computeFlyoutTop(btnEl, group.tools.length),
      left: getFlyoutLeft(btnEl),
    });
  };

  const handleToolGridKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>) => {
      const grid = toolGridRef.current;
      if (!grid) return;
      const buttons = Array.from(grid.querySelectorAll<HTMLButtonElement>('button[data-tool-group]'));
      if (buttons.length === 0) return;
      const currentEl = (e.target as HTMLElement | null)?.closest<HTMLButtonElement>('button[data-tool-group]');
      const currentIdx = currentEl ? buttons.indexOf(currentEl) : -1;
      if (currentIdx === -1) return;

      const openFocusedFlyout = () => {
        const groupId = buttons[currentIdx].getAttribute('data-tool-group');
        const group = visibleGroups.find((g) => g.id === groupId);
        if (group && group.tools.length > 1) {
          e.preventDefault();
          openGroupFlyout(group, buttons[currentIdx], false);
          return true;
        }
        return false;
      };

      if (e.altKey && (e.key === 'ArrowDown' || e.key === 'ArrowRight')) {
        openFocusedFlyout();
        return;
      }

      let nextIdx = -1;
      switch (e.key) {
        case 'ArrowDown':
          nextIdx = Math.min(buttons.length - 1, currentIdx + (colCount > 1 ? colCount : 1));
          break;
        case 'ArrowUp':
          nextIdx = Math.max(0, currentIdx - (colCount > 1 ? colCount : 1));
          break;
        case 'ArrowRight':
          if (colCount === 1) {
            openFocusedFlyout();
            return;
          }
          nextIdx = Math.min(buttons.length - 1, currentIdx + 1);
          break;
        case 'ArrowLeft':
          if (colCount === 1) return;
          nextIdx = Math.max(0, currentIdx - 1);
          break;
        case 'Home':
          nextIdx = 0;
          break;
        case 'End':
          nextIdx = buttons.length - 1;
          break;
        case 'Escape':
          if (openFlyout) {
            e.preventDefault();
            setOpenFlyout(null);
            buttons[currentIdx].focus();
          }
          return;
        default:
          return;
      }

      if (nextIdx >= 0 && nextIdx !== currentIdx) {
        e.preventDefault();
        buttons[nextIdx].focus();
        buttons[nextIdx].scrollIntoView({ block: 'nearest' });
      }
    },
    [colCount, openFlyout, visibleGroups]
  );

  const cycleDrawMode = () => {
    const order: DrawMode[] = ['normal', 'behind', 'inside'];
    const next = order[(order.indexOf(drawMode) + 1) % order.length];
    onChangeDrawMode?.(next);
  };

  const activeToolDef = ALL_TOOLS.find((t) => t.id === activeTool);

  const selectGroupTool = (groupId: string, tool: ToolDef) => {
    setGroupPrimaryTool((prev) => ({ ...prev, [groupId]: tool.id }));
    onSelectTool(tool.id);
    setOpenFlyout(null);
    setShowAllToolsDrawer(false);
    holdActiveRef.current = false;
    holdOpenedGroupRef.current = null;
    clearHoverTooltip();
  };

  const activeFlyoutGroup = useMemo(() => {
    if (!openFlyout) return null;
    return (
      visibleGroups.find((g) => g.id === openFlyout.groupId) ??
      TOOL_GROUPS.find((g) => g.id === openFlyout.groupId) ??
      null
    );
  }, [openFlyout, visibleGroups]);

  const filteredDrawerGroups = useMemo(() => {
    const q = drawerQuery.trim().toLowerCase();
    if (!q) return TOOL_GROUPS;
    return TOOL_GROUPS.map((g) => ({
      ...g,
      tools: g.tools.filter(
        (t) =>
          t.name.toLowerCase().includes(q) ||
          t.description.toLowerCase().includes(q) ||
          (t.shortcut && t.shortcut.toLowerCase().includes(q)) ||
          g.label.toLowerCase().includes(q)
      ),
    })).filter((g) => g.tools.length > 0);
  }, [drawerQuery]);

  if (layoutMode === 'horizontal-rows') {
    const row1Sections = visibleByCategory.filter((s) => s.row === 1);
    const row2Sections = visibleByCategory.filter((s) => s.row === 2);
    const renderHorizontalRow = (sections: typeof visibleByCategory, rowIdx: number) => (
      <div
        key={`hrow-${rowIdx}`}
        className="flex items-center gap-1.5 flex-nowrap overflow-x-auto min-w-0 py-0.5 px-2"
      >
        {sections.map((sec, sIdx) => (
          <div
            key={sec.id}
            className={`flex items-center gap-0.5 shrink-0 ${
              sIdx > 0 ? 'pl-1.5 border-l border-[var(--vm-border-subtle)]' : ''
            }`}
          >
            <span className="text-[8.5px] font-semibold uppercase tracking-wider text-[var(--vm-text-muted)] mr-0.5 whitespace-nowrap select-none">
              {sec.label}
            </span>
            {sec.groups.map((group) => {
              const primary = getPrimaryTool(group.id, group.tools);
              const isGroupActive = group.tools.some((t) => t.id === activeTool);
              const hasFlyout = group.tools.length > 1;
              const isFlyoutOpen = openFlyout?.groupId === group.id;
              return (
                <button
                  key={group.id}
                  type="button"
                  data-tool-group={group.id}
                  aria-label={`${primary.name}${primary.shortcut ? ` (${primary.shortcut})` : ''}`}
                  title={`${primary.name}${primary.shortcut ? ` (${primary.shortcut})` : ''}`}
                  onClick={(e) => {
                    clearHoverTooltip();
                    setShowAllToolsDrawer(false);
                    onSelectTool(primary.id);
                    if (hasFlyout && isGroupActive) {
                      if (isFlyoutOpen) setOpenFlyout(null);
                      else openGroupFlyout(group, e.currentTarget, false);
                    } else {
                      setOpenFlyout(null);
                    }
                  }}
                  onDoubleClick={(e) => {
                    e.stopPropagation();
                    clearHoverTooltip();
                    setOpenFlyout(null);
                    onDoubleClickTool?.(primary.id);
                  }}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    if (hasFlyout) {
                      if (isFlyoutOpen) setOpenFlyout(null);
                      else openGroupFlyout(group, e.currentTarget, false);
                    }
                  }}
                  className={`relative w-[26px] h-[23px] rounded-xs flex items-center justify-center vm-tool-btn shrink-0 ${
                    isGroupActive || isFlyoutOpen
                      ? 'bg-[var(--vm-bg-app)] text-[var(--vm-accent)] border border-[var(--vm-border-subtle)] shadow-inner'
                      : 'text-[var(--vm-text-secondary)] hover:text-[var(--vm-text-primary)] hover:bg-[var(--vm-bg-elevated)] border border-transparent'
                  }`}
                >
                  <span className="scale-[0.88] flex items-center justify-center">{TOOL_ICONS[primary.id]}</span>
                  {hasFlyout && (
                    <span className="absolute bottom-0 right-0 w-0 h-0 border-l-[4px] border-l-transparent border-b-[4px] border-b-current opacity-75" />
                  )}
                </button>
              );
            })}
          </div>
        ))}
      </div>
    );

    return (
      <>
        <aside
          ref={sidebarRef}
          onMouseLeave={clearHoverTooltip}
          aria-label="Categorized two-row toolbar"
          className={`relative z-30 w-full shrink-0 bg-[var(--vm-bg-panel)] ${
            dockPosition === 'bottom' ? 'border-t' : 'border-b'
          } border-[var(--vm-border)] flex items-center justify-between gap-2 select-none px-1 py-0.5`}
        >
          <div className="flex-1 min-w-0 flex flex-col divide-y divide-[var(--vm-border-subtle)]/50">
            {renderHorizontalRow(row1Sections, 1)}
            {renderHorizontalRow(row2Sections, 2)}
          </div>

          <div className="flex items-center gap-2 pr-1.5 pl-2 border-l border-[var(--vm-border)] shrink-0">
            {/* Compact Fill & Stroke Dual Swatch */}
            <div className="relative w-8 h-8 shrink-0">
              <button
                type="button"
                onClick={onSwapColors}
                aria-label="Swap Fill & Stroke (Shift+X)"
                title="Swap Fill & Stroke (Shift+X)"
                className="absolute top-0 right-0 z-10 p-0.5 text-[var(--vm-text-secondary)] hover:text-[var(--vm-text-primary)]"
              >
                <ArrowLeftRight className="w-2.5 h-2.5" />
              </button>
              <label
                aria-label="Stroke Color"
                onClick={() => setActiveSwatchTarget('stroke')}
                className={`absolute bottom-0 right-0 w-[18px] h-[18px] rounded-[1px] border cursor-pointer overflow-hidden ${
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
                  className="absolute inset-0 pointer-events-none bg-[var(--vm-bg-panel)]"
                  style={{ border: strokeNone ? '3px solid #FFFFFF' : `3.5px solid ${safeStroke}` }}
                />
              </label>
              <label
                aria-label="Fill Color"
                onClick={() => setActiveSwatchTarget('fill')}
                className={`absolute top-0 left-0 w-[18px] h-[18px] rounded-[1px] border cursor-pointer overflow-hidden ${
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
                />
              </label>
            </div>

            <div className="flex flex-col gap-1 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setLayoutMode('vertical');
                  if (dockPosition === 'top' || dockPosition === 'bottom') {
                    onChangeDockPosition?.('left');
                  }
                }}
                title="Switch to Vertical Tools Dock"
                aria-label="Switch to vertical dock"
                className="px-1.5 h-5 rounded border border-[var(--vm-border)] bg-[var(--vm-bg-app)] hover:border-sky-400 text-[9.5px] font-medium inline-flex items-center gap-1 whitespace-nowrap"
              >
                <PanelLeftOpen className="w-3 h-3" />
                <span>Dock</span>
              </button>
              {onChangeDockPosition && (
                <button
                  type="button"
                  onClick={() => {
                    setLayoutMode('vertical');
                    onChangeDockPosition('float', { x: 96, y: 120 });
                  }}
                  title="Float / Undock Tools Panel"
                  aria-label="Float Tools Panel"
                  className="px-1.5 h-5 rounded border border-[var(--vm-border)] bg-[var(--vm-bg-app)] hover:border-sky-400 text-[9.5px] font-medium inline-flex items-center gap-1 whitespace-nowrap"
                >
                  <PictureInPicture2 className="w-3 h-3" />
                  <span>Float</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setOpenFlyout(null);
                  setDrawerQuery('');
                  setShowAllToolsDrawer((v) => !v);
                }}
                title="Browse all studio tools"
                aria-label="All Tools & Toolbar Layout"
                className="px-1.5 h-5 rounded border border-[var(--vm-border)] bg-[var(--vm-bg-app)] hover:border-sky-400 text-[9.5px] font-medium inline-flex items-center justify-center gap-1 whitespace-nowrap"
              >
                <MoreHorizontal className="w-3 h-3" />
                <span>All</span>
              </button>
            </div>
          </div>
        </aside>

        {/* Keep flyout and drawer portals available in 2-row mode */}
        {openFlyout &&
          activeFlyoutGroup &&
          typeof document !== 'undefined' &&
          createPortal(
            <div
              ref={flyoutRef}
              role="menu"
              aria-label={`${activeFlyoutGroup.label} Tools`}
              className="fixed z-[90] w-68 p-1.5 rounded-lg bg-[var(--vm-bg-panel)] border border-[var(--vm-border)] shadow-2xl vm-menu-pop select-none"
              style={{ top: openFlyout.top, left: openFlyout.left }}
            >
              <div className="px-2 py-1 flex items-center justify-between text-[10px] font-semibold text-[var(--vm-text-muted)] uppercase tracking-wider border-b border-[var(--vm-border-subtle)] mb-1">
                <span>{activeFlyoutGroup.label}</span>
                <span className="font-mono-tabular text-[9px] opacity-75">{activeFlyoutGroup.tools.length} tools</span>
              </div>
              <div className="space-y-0.5">
                {activeFlyoutGroup.tools.map((tool) => (
                  <button
                    key={tool.id}
                    type="button"
                    onClick={() => selectGroupTool(activeFlyoutGroup.id, tool)}
                    className={`w-full px-2 py-1.5 rounded flex items-center justify-between text-[11px] text-left vm-tool-btn ${
                      activeTool === tool.id
                        ? 'bg-sky-500/20 text-sky-400'
                        : 'text-[var(--vm-text-primary)] hover:bg-[var(--vm-bg-elevated)]'
                    }`}
                  >
                    <span className="flex items-center gap-2 truncate">
                      {TOOL_ICONS[tool.id]}
                      <span className="truncate">{tool.name}</span>
                    </span>
                    {(shortcutBadges[`tool.${tool.id}`] ?? tool.shortcut) && (
                      <span className="text-[9px] font-mono-tabular text-[var(--vm-text-muted)] ml-2">
                        {shortcutBadges[`tool.${tool.id}`] ?? tool.shortcut}
                      </span>
                    )}
                  </button>
                ))}
              </div>
            </div>,
            document.body
          )}

        {showAllToolsDrawer &&
          typeof document !== 'undefined' &&
          createPortal(
            <div
              ref={drawerRef}
              className="fixed top-28 right-4 z-[90] w-80 max-h-[72vh] flex flex-col p-2.5 rounded-lg bg-[var(--vm-bg-panel)] border border-[var(--vm-border)] shadow-2xl vm-menu-pop select-none"
            >
              <div className="flex items-center justify-between pb-1.5 mb-2 border-b border-[var(--vm-border-subtle)] shrink-0">
                <span className="text-[11px] font-semibold">All Studio Tools ({ALL_TOOLS.length})</span>
                <button
                  type="button"
                  onClick={() => setLayoutMode('vertical')}
                  className="px-1.5 py-0.5 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] text-[10px]"
                >
                  Vertical Dock
                </button>
              </div>
              <div className="relative mb-2 shrink-0">
                <Search className="w-3 h-3 absolute left-2 top-1/2 -translate-y-1/2 text-[var(--vm-text-muted)]" />
                <input
                  type="text"
                  value={drawerQuery}
                  onChange={(e) => setDrawerQuery(e.target.value)}
                  placeholder="Filter tools or shortcuts..."
                  className="w-full pl-6 pr-2 py-1 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] text-[11px] focus:outline-none focus:border-sky-500"
                />
              </div>
              <div className="overflow-y-auto space-y-2 pr-0.5">
                {filteredDrawerGroups.map((grp) => (
                  <div key={grp.id}>
                    <div className="text-[9px] font-semibold uppercase tracking-wider text-[var(--vm-text-muted)] px-1 mb-0.5">
                      {grp.label}
                    </div>
                    <div className="grid grid-cols-2 gap-1">
                      {grp.tools.map((tool) => (
                        <button
                          key={tool.id}
                          type="button"
                          onClick={() => selectGroupTool(grp.id, tool)}
                          className={`px-2 py-1.5 rounded flex items-center justify-between text-[11px] text-left vm-tool-btn ${
                            activeTool === tool.id
                              ? 'bg-sky-500/20 text-sky-400'
                              : 'text-[var(--vm-text-primary)] hover:bg-[var(--vm-bg-elevated)]'
                          }`}
                        >
                          <span className="flex items-center gap-1.5 truncate">
                            <span className="shrink-0">{TOOL_ICONS[tool.id]}</span>
                            <span className="truncate">{tool.name.replace(' Tool', '')}</span>
                          </span>
                          {(shortcutBadges[`tool.${tool.id}`] ?? tool.shortcut) && (
                            <span className="text-[9px] font-mono-tabular text-[var(--vm-text-muted)] ml-1 shrink-0">
                              {shortcutBadges[`tool.${tool.id}`] ?? tool.shortcut}
                            </span>
                          )}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>,
            document.body
          )}
      </>
    );
  }

  return (
    <>
      <aside
        ref={sidebarRef}
        data-tools-dock={dockPosition}
        onMouseLeave={clearHoverTooltip}
        style={
          isFloating
            ? {
                left: floatBox.x,
                top: floatBox.y,
                width: floatBox.width,
                height: floatBox.height,
                zIndex: 82,
              }
            : undefined
        }
        className={
          isFloating
            ? `fixed rounded-lg bg-[var(--vm-bg-panel)] border ${
                isResizingTools ? 'border-sky-400/85' : 'border-[var(--vm-border-subtle)]/85'
              } shadow-2xl flex flex-col items-center justify-between select-none overflow-visible`
            : `relative z-30 shrink-0 h-full bg-[var(--vm-bg-panel)] ${
                dockPosition === 'right' ? 'border-l' : 'border-r'
              } border-[var(--vm-border)] flex flex-col items-center justify-between select-none overflow-hidden vm-dock-panel ${dockWidthClass}`
        }
      >
        {/* Top Grip, Undock/Float, 1-Col / 2-Col Toggle, 2-Row Strip Toggle & Dock Collapse/Expand Button */}
        <div
          onPointerDown={startToolsFloatDrag}
          onDoubleClick={() => {
            if (isFloating && onChangeDockPosition) onChangeDockPosition('left');
          }}
          title={
            isFloating
              ? 'Drag to move or snap to Left/Right edge · Double-click to re-dock'
              : 'Drag off edge to float Tools panel'
          }
          className={`w-full h-[26px] ${
            isFloating ? 'px-1.5 rounded-t-lg cursor-grab active:cursor-grabbing' : twoCol ? 'px-1' : 'px-0.5'
          } border-b border-[var(--vm-border)] bg-[var(--vm-bg-app)] flex items-center justify-between shrink-0`}
        >
          {isFloating ? (
            <div className="w-full flex items-center justify-end">
              <button
                ref={floatMenuBtnRef}
                type="button"
                onClick={toggleToolsOptionsMenu}
                title="Tools Panel Options"
                aria-label="Tools Panel Options"
                aria-expanded={floatMenuOpen}
                className={`p-0.5 rounded-xs flex items-center justify-center transition-colors cursor-pointer ${
                  floatMenuOpen
                    ? 'bg-[var(--vm-bg-elevated)] text-[var(--vm-text-primary)]'
                    : 'text-[var(--vm-text-muted)] hover:text-[var(--vm-text-primary)] hover:bg-[var(--vm-bg-elevated)]'
                }`}
              >
                <MoreHorizontal className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : collapsed ? (
            <button
              type="button"
              onClick={toggleCollapsed}
              onMouseEnter={(e) =>
                showHoverTooltip(e.currentTarget, {
                  id: 'expand-dock',
                  name: 'Expand Tools Sidebar',
                  description: 'Show full vector toolset, fill/stroke controls, and draw modes.',
                })
              }
              onMouseLeave={clearHoverTooltip}
              aria-label="Expand Tools Dock"
              className="w-full h-4 rounded-xs flex items-center justify-center text-[var(--vm-text-secondary)] hover:text-[var(--vm-accent)] hover:bg-[var(--vm-bg-elevated)] vm-tool-btn"
            >
              <PanelLeftOpen className="w-3.5 h-3.5" />
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={() => {
                  clearHoverTooltip();
                  setTwoCol((v) => !v);
                }}
                onMouseEnter={(e) =>
                  showHoverTooltip(e.currentTarget, {
                    id: 'toggle-cols',
                    name: twoCol ? 'Single-Column Toolbar' : 'Double-Column Toolbar',
                    description: twoCol
                      ? 'Compact single-column dock for extra canvas space.'
                      : 'Fit all standard tools in a two-column category grid.',
                  })
                }
                onMouseLeave={clearHoverTooltip}
                aria-label={twoCol ? 'Switch to Single-Column Tools' : 'Switch to Double-Column Tools'}
                className="p-0.5 rounded-xs text-[var(--vm-text-muted)] hover:text-[var(--vm-text-primary)] hover:bg-[var(--vm-bg-elevated)] flex items-center vm-tool-btn"
              >
                {twoCol ? <ChevronsLeft className="w-3 h-3" /> : <ChevronsRight className="w-3 h-3" />}
              </button>
              <button
                ref={floatMenuBtnRef}
                type="button"
                onClick={toggleToolsOptionsMenu}
                title="Tools Panel Options"
                aria-label="Tools Panel Options"
                aria-expanded={floatMenuOpen}
                className={`p-0.5 rounded-xs flex items-center justify-center transition-colors vm-tool-btn cursor-pointer ${
                  floatMenuOpen
                    ? 'bg-[var(--vm-bg-elevated)] text-[var(--vm-text-primary)]'
                    : 'text-[var(--vm-text-muted)] hover:text-[var(--vm-text-primary)] hover:bg-[var(--vm-bg-elevated)]'
                }`}
              >
                <MoreHorizontal className="w-3.5 h-3.5" />
              </button>
            </>
          )}
        </div>

        {/* Sliding Dock Body Container */}
        <div className="relative flex-1 w-full min-h-0 overflow-hidden">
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
              onMouseEnter={(e) =>
                showHoverTooltip(e.currentTarget, {
                  id: `mini-${activeTool}`,
                  name: activeToolDef?.name ?? activeTool,
                  shortcut: activeToolDef?.shortcut,
                  description: 'Click to expand Tools Sidebar.',
                  icon: TOOL_ICONS[activeTool],
                })
              }
              onMouseLeave={clearHoverTooltip}
              aria-label={`Active Tool: ${activeToolDef?.name ?? activeTool}`}
              className="w-5 h-5 rounded-xs flex items-center justify-center bg-[var(--vm-bg-app)] text-[var(--vm-accent)] border border-[var(--vm-border-subtle)] vm-tool-btn"
            >
              {TOOL_ICONS[activeTool]}
            </button>
            <button
              type="button"
              onClick={toggleCollapsed}
              onMouseEnter={(e) =>
                showHoverTooltip(e.currentTarget, {
                  id: 'mini-swatch',
                  name: 'Fill & Stroke Colors',
                  shortcut: 'X',
                  description: 'Click to expand Fill & Stroke swatch controls.',
                })
              }
              onMouseLeave={clearHoverTooltip}
              aria-label="Expand Tools Dock"
              className="flex flex-col items-center gap-1 pb-1 vm-tool-btn"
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
            aria-hidden={!isFloating && collapsed}
            className={`h-full min-h-0 flex flex-col items-center justify-between vm-spring-drawer ${
              isFloating
                ? 'w-full'
                : colCount === 3
                  ? 'w-[92px]'
                  : twoCol
                    ? 'w-[68px]'
                    : 'w-[42px]'
            } ${!isFloating && collapsed ? '-translate-x-6 scale-95 opacity-0 pointer-events-none' : 'translate-x-0 scale-100 opacity-100'}`}
          >
            {/* Adaptive Fit-to-Screen Categorized Tool Grid */}
            <div ref={gridContainerRef} className="relative flex-1 w-full min-h-0 flex flex-col">
              {scrollState.canUp && (
                <button
                  type="button"
                  aria-label="Scroll Tools Up"
                  onClick={() => toolGridRef.current?.scrollBy({ top: -72, behavior: 'smooth' })}
                  className="absolute top-0 inset-x-0 z-10 h-3 flex items-center justify-center bg-[var(--vm-bg-app)]/95 border-b border-[var(--vm-border-subtle)] text-[var(--vm-accent)] hover:bg-[var(--vm-bg-elevated)]"
                >
                  <ChevronUp className="w-3 h-3" />
                </button>
              )}

              <div
                ref={toolGridRef}
                role="toolbar"
                aria-label="Vector Tools"
                aria-orientation="vertical"
                onKeyDown={handleToolGridKeyDown}
                onScroll={() => {
                  clearHoverTooltip();
                  updateScrollState();
                }}
                className={`flex-1 w-full min-h-0 overflow-y-auto overflow-x-hidden px-1 flex flex-col [scrollbar-width:thin] [scrollbar-color:var(--vm-border-subtle)_transparent] ${
                  fitDensity === 'normal' ? 'py-1.5 gap-1.5' : 'py-1 gap-[3px]'
                }`}
              >
                {visibleByCategory.map((section, secIdx) => (
                  <div
                    key={section.id}
                    data-tool-category={section.id}
                    className={`w-full ${
                      secIdx > 0
                        ? fitDensity === 'normal'
                          ? 'pt-1.5 border-t border-[var(--vm-border-subtle)]/80'
                          : 'pt-[3px] border-t border-[var(--vm-border-subtle)]/65'
                        : ''
                    }`}
                  >
                    <div
                      className={`w-full ${
                        isFloating
                          ? 'grid gap-[2px] px-0.5 justify-items-center'
                          : colCount === 3
                            ? 'grid grid-cols-3 gap-[2px]'
                            : twoCol
                              ? fitDensity === 'compact'
                                ? 'grid grid-cols-2 gap-[2px]'
                                : 'grid grid-cols-2 gap-[3px]'
                              : 'flex flex-col items-center gap-[3px]'
                      }`}
                      style={isFloating ? { gridTemplateColumns: `repeat(${colCount}, minmax(0, 1fr))` } : undefined}
                    >
                      {section.groups.map((group) => {
                        const primary = getPrimaryTool(group.id, group.tools);
                        const isGroupActive = group.tools.some((t) => t.id === activeTool);
                        const hasFlyout = group.tools.length > 1;
                        const isFlyoutOpen = openFlyout?.groupId === group.id;

                        return (
                          <div key={group.id} className="relative flex justify-center">
                      <button
                        type="button"
                        data-tool-group={group.id}
                        data-active={isGroupActive ? 'true' : undefined}
                        aria-label={`${primary.name}${primary.shortcut ? ` (${primary.shortcut})` : ''}`}
                        aria-pressed={isGroupActive}
                        aria-haspopup={hasFlyout ? 'menu' : undefined}
                        aria-expanded={hasFlyout ? isFlyoutOpen : undefined}
                        onMouseEnter={(e) =>
                          showHoverTooltip(e.currentTarget, {
                            id: primary.id,
                            name: primary.name,
                            shortcut: primary.shortcut,
                            description: primary.description,
                            hasFlyout,
                            groupCount: hasFlyout ? group.tools.length : undefined,
                            icon: TOOL_ICONS[primary.id],
                          })
                        }
                        onMouseLeave={() => {
                          clearHoverTooltip();
                          clearHoldTimer();
                          setHoldingGroupId(null);
                        }}
                        onFocus={(e) =>
                          showHoverTooltip(
                            e.currentTarget,
                            {
                              id: primary.id,
                              name: primary.name,
                              shortcut: primary.shortcut,
                              description: primary.description,
                              hasFlyout,
                              groupCount: hasFlyout ? group.tools.length : undefined,
                              icon: TOOL_ICONS[primary.id],
                            },
                            true
                          )
                        }
                        onBlur={clearHoverTooltip}
                        onPointerDown={(e) => {
                          if (e.pointerType === 'mouse' && e.button !== 0) return;
                          clearHoldTimer();
                          holdOpenedGroupRef.current = null;
                          holdActiveRef.current = false;
                          if (!hasFlyout) return;
                          const targetBtn = e.currentTarget;
                          setHoldingGroupId(group.id);
                          holdTimerRef.current = window.setTimeout(() => {
                            setHoldingGroupId(null);
                            holdOpenedGroupRef.current = group.id;
                            holdActiveRef.current = true;
                            openGroupFlyout(group, targetBtn, true);
                          }, LONG_PRESS_FLYOUT_MS);
                        }}
                        onPointerUp={() => {
                          clearHoldTimer();
                          setHoldingGroupId(null);
                        }}
                        onPointerCancel={() => {
                          clearHoldTimer();
                          setHoldingGroupId(null);
                          holdActiveRef.current = false;
                        }}
                        onClick={(e) => {
                          clearHoldTimer();
                          setHoldingGroupId(null);
                          clearHoverTooltip();
                          setShowAllToolsDrawer(false);
                          if (holdOpenedGroupRef.current === group.id) {
                            holdOpenedGroupRef.current = null;
                            return;
                          }
                          onSelectTool(primary.id);
                          if (hasFlyout && isGroupActive) {
                            if (isFlyoutOpen) setOpenFlyout(null);
                            else openGroupFlyout(group, e.currentTarget, false);
                          } else {
                            setOpenFlyout(null);
                          }
                        }}
                        onDoubleClick={(e) => {
                          e.stopPropagation();
                          clearHoldTimer();
                          holdOpenedGroupRef.current = null;
                          holdActiveRef.current = false;
                          setHoldingGroupId(null);
                          clearHoverTooltip();
                          setOpenFlyout(null);
                          onDoubleClickTool?.(primary.id);
                        }}
                        onContextMenu={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          clearHoldTimer();
                          setHoldingGroupId(null);
                          clearHoverTooltip();
                          setShowAllToolsDrawer(false);
                          if (hasFlyout) {
                            if (isFlyoutOpen) setOpenFlyout(null);
                            else openGroupFlyout(group, e.currentTarget, false);
                          }
                        }}
                        data-canonical-group={resolveToolGroupId(primary.id)}
                        className={`group/tool relative rounded-[4px] flex items-center justify-center vm-tool-btn focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--vm-accent)] focus-visible:ring-inset ${
                          colCount === 3
                            ? 'w-[27px] h-[20px]'
                            : twoCol
                              ? fitDensity === 'compact'
                                ? 'w-[28px] h-[20px]'
                                : 'w-[29px] h-[25px]'
                              : 'w-[32px] h-[24px]'
                        } ${
                          holdingGroupId === group.id ? 'scale-95 ring-1 ring-sky-400/70' : ''
                        } ${
                          isGroupActive || isFlyoutOpen
                            ? 'bg-[var(--vm-accent)]/15 text-[var(--vm-accent)] border border-[var(--vm-accent)]/45 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]'
                            : 'text-[var(--vm-text-secondary)] hover:text-[var(--vm-text-primary)] hover:bg-[var(--vm-bg-elevated)] hover:border-[var(--vm-border-subtle)]/70 border border-transparent'
                        }`}
                      >
                        <span
                          aria-hidden="true"
                          className={`absolute left-[1.5px] top-1 bottom-1 w-[2px] rounded-full bg-[var(--vm-accent)] transition-all duration-150 ${
                            isGroupActive ? 'opacity-100 scale-y-100' : 'opacity-0 scale-y-0 group-hover/tool:opacity-50 group-hover/tool:scale-y-75'
                          }`}
                        />
                        <span
                          className={`${
                            fitDensity === 'normal'
                              ? 'scale-[0.92] group-hover/tool:scale-[0.98]'
                              : 'scale-[0.82] group-hover/tool:scale-[0.88]'
                          } flex items-center justify-center transition-transform duration-150`}
                        >
                          {TOOL_ICONS[primary.id]}
                        </span>
                        {hasFlyout && (
                          <span
                            role="button"
                            tabIndex={0}
                            aria-label={`${group.label} Variants (${group.tools.length})`}
                            title={`${group.label} Variants (${group.tools.length})`}
                            onPointerDown={(e) => {
                              if (e.pointerType === 'mouse' && e.button !== 0) return;
                              e.stopPropagation();
                              clearHoldTimer();
                            }}
                            onDoubleClick={(e) => {
                              e.stopPropagation();
                              clearHoldTimer();
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                e.stopPropagation();
                                const parentBtn = e.currentTarget.parentElement;
                                if (parentBtn) {
                                  if (isFlyoutOpen) setOpenFlyout(null);
                                  else openGroupFlyout(group, parentBtn, false);
                                }
                              }
                            }}
                            onClick={(e) => {
                              e.stopPropagation();
                              clearHoverTooltip();
                              setShowAllToolsDrawer(false);
                              const parentBtn = e.currentTarget.parentElement;
                              if (parentBtn) {
                                if (isFlyoutOpen) setOpenFlyout(null);
                                else openGroupFlyout(group, parentBtn, false);
                              }
                            }}
                            className="absolute bottom-0 right-0 w-3 h-3 rounded-tl-[2px] flex items-end justify-end p-[1.5px] cursor-pointer hover:bg-[var(--vm-accent)]/20 hover:text-[var(--vm-accent)] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--vm-accent)] transition-colors"
                          >
                            <span className="w-0 h-0 border-l-[5px] border-l-transparent border-b-[5px] border-b-current opacity-75 group-hover/tool:opacity-100 transition-opacity duration-150" />
                          </span>
                        )}
                      </button>
                    </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>

              {scrollState.canDown && (
                <button
                  type="button"
                  aria-label="Scroll Tools Down"
                  onClick={() => toolGridRef.current?.scrollBy({ top: 72, behavior: 'smooth' })}
                  className="absolute bottom-0 inset-x-0 z-10 h-3.5 flex items-center justify-center bg-[var(--vm-bg-app)]/95 border-t border-[var(--vm-border-subtle)] text-[var(--vm-accent)] hover:bg-[var(--vm-bg-elevated)]"
                >
                  <ChevronDown className="w-3 h-3" />
                </button>
              )}
            </div>

            {/* Bottom Fill/Stroke, Paint Mode Micro Bar, Draw Mode & Edit Toolbar */}
            <div className="py-1 border-t border-[var(--vm-border)] bg-[var(--vm-bg-panel)] flex flex-col items-center gap-1 w-full px-1 shrink-0">
              {/* Fill & Stroke Overlapping Dual Swatch */}
              <div className="relative w-9 h-9">
                {/* Swap Fill & Stroke (Top-Right) */}
                <button
                  type="button"
                  onClick={onSwapColors}
                  onMouseEnter={(e) =>
                    showHoverTooltip(e.currentTarget, {
                      id: 'swap-colors',
                      name: 'Swap Fill & Stroke',
                      shortcut: 'Shift+X',
                      description: 'Exchange current fill and stroke colors.',
                    })
                  }
                  onMouseLeave={clearHoverTooltip}
                  aria-label="Swap Fill & Stroke (Shift+X)"
                  className="absolute top-0 right-0 z-10 p-0.5 rounded-xs text-[var(--vm-text-secondary)] hover:text-[var(--vm-text-primary)] vm-tool-btn"
                >
                  <ArrowLeftRight className="w-2.5 h-2.5" />
                </button>

                {/* Default White Fill / Black Stroke (Bottom-Left) */}
                <button
                  type="button"
                  onClick={onResetDefaultColors}
                  onMouseEnter={(e) =>
                    showHoverTooltip(e.currentTarget, {
                      id: 'default-colors',
                      name: 'Default Fill & Stroke',
                      shortcut: 'D',
                      description: 'Reset colors to crisp white fill and dark stroke.',
                    })
                  }
                  onMouseLeave={clearHoverTooltip}
                  aria-label="Default Fill & Stroke (D)"
                  className="absolute bottom-0 left-0 z-10 w-3.5 h-3.5 vm-tool-btn"
                >
                  <span className="absolute bottom-0 right-0 w-2 h-2 bg-black border border-white/70 block" />
                  <span className="absolute top-0 left-0 w-2 h-2 bg-white border border-slate-700 block" />
                </button>

                {/* Stroke Square (Hollow Frame) */}
                <label
                  aria-label="Stroke Color"
                  onClick={() => setActiveSwatchTarget('stroke')}
                  onMouseEnter={(e) =>
                    showHoverTooltip(e.currentTarget, {
                      id: 'stroke-swatch',
                      name: 'Stroke Color',
                      shortcut: 'X',
                      description: 'Click to pick stroke color or press X to switch focus.',
                    })
                  }
                  onMouseLeave={clearHoverTooltip}
                  className={`absolute bottom-0 right-0 w-[20px] h-[20px] rounded-[1px] border cursor-pointer overflow-hidden shadow-xs vm-tool-btn ${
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
                  aria-label="Fill Color"
                  onClick={() => setActiveSwatchTarget('fill')}
                  onMouseEnter={(e) =>
                    showHoverTooltip(e.currentTarget, {
                      id: 'fill-swatch',
                      name: 'Fill Color',
                      shortcut: 'X',
                      description: 'Click to pick fill color or press X to switch focus.',
                    })
                  }
                  onMouseLeave={clearHoverTooltip}
                  className={`absolute top-0 left-0 w-[20px] h-[20px] rounded-[1px] border cursor-pointer overflow-hidden shadow-xs vm-tool-btn ${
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
                  onMouseEnter={(e) =>
                    showHoverTooltip(e.currentTarget, {
                      id: 'paint-solid',
                      name: 'Solid Color',
                      shortcut: '<',
                      description: 'Open Color & Harmony panel for active fill/stroke.',
                    })
                  }
                  onMouseLeave={clearHoverTooltip}
                  aria-label="Solid Color (<)"
                  className="w-4 h-3 rounded-[1px] border border-[var(--vm-border)] hover:border-sky-400 flex items-center justify-center vm-tool-btn"
                  style={{ backgroundColor: activeSwatchTarget === 'fill' ? safeFill : safeStroke }}
                />
                <button
                  type="button"
                  onClick={() => onApplyQuickGradient?.()}
                  onMouseEnter={(e) =>
                    showHoverTooltip(e.currentTarget, {
                      id: 'paint-grad',
                      name: 'Gradient Fill',
                      shortcut: '.',
                      description: 'Apply smooth vector gradient fill to selection.',
                    })
                  }
                  onMouseLeave={clearHoverTooltip}
                  aria-label="Gradient Fill (.)"
                  className="w-4 h-3 rounded-[1px] border border-[var(--vm-border)] hover:border-sky-400 vm-tool-btn"
                  style={{ background: 'linear-gradient(135deg, #F8FAFC 0%, #38BDF8 55%, #0F172A 100%)' }}
                />
                <button
                  type="button"
                  onClick={() => onSetNoneColor(activeSwatchTarget)}
                  onMouseEnter={(e) =>
                    showHoverTooltip(e.currentTarget, {
                      id: 'paint-none',
                      name: `Clear ${activeSwatchTarget === 'fill' ? 'Fill' : 'Stroke'}`,
                      shortcut: '/',
                      description: 'Set active paint channel to transparent / none.',
                    })
                  }
                  onMouseLeave={clearHoverTooltip}
                  aria-label={`None — Clear ${activeSwatchTarget === 'fill' ? 'Fill' : 'Stroke'} (/)`}
                  className="w-4 h-3 rounded-[1px] border border-[var(--vm-border)] bg-white hover:border-rose-400 relative overflow-hidden vm-tool-btn"
                >
                  <span className="absolute inset-0 bg-[linear-gradient(to_top_right,transparent_44%,#EF4444_47%,#EF4444_53%,transparent_56%)]" />
                </button>
              </div>

              {/* Draw Mode Selector: Normal / Behind / Inside (Shift+D) */}
              {twoCol ? (
                <div className="grid grid-cols-3 gap-0.5 w-full px-0.5">
                  {(
                    [
                      { mode: 'normal', title: 'Draw Normal', desc: 'Place newly drawn artwork above selected objects.' },
                      { mode: 'behind', title: 'Draw Behind', desc: 'Place newly drawn artwork behind selected layers.' },
                      { mode: 'inside', title: 'Draw Inside', desc: 'Clip new strokes and shapes inside the active selection.' },
                    ] as const
                  ).map((item) => (
                    <button
                      key={item.mode}
                      type="button"
                      aria-label={`${item.title} (Shift+D)`}
                      onMouseEnter={(e) =>
                        showHoverTooltip(e.currentTarget, {
                          id: `draw-${item.mode}`,
                          name: item.title,
                          shortcut: 'Shift+D',
                          description: item.desc,
                        })
                      }
                      onMouseLeave={clearHoverTooltip}
                      onClick={() => onChangeDrawMode?.(item.mode)}
                      className={`h-4 rounded-xs flex items-center justify-center border vm-tool-btn ${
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
                  aria-label={`Draw Mode: ${drawMode} (Shift+D)`}
                  onMouseEnter={(e) =>
                    showHoverTooltip(e.currentTarget, {
                      id: `draw-${drawMode}`,
                      name: `Draw Mode: ${drawMode[0].toUpperCase()}${drawMode.slice(1)}`,
                      shortcut: 'Shift+D',
                      description: 'Cycle between Normal, Draw Behind, and Draw Inside.',
                    })
                  }
                  onMouseLeave={clearHoverTooltip}
                  onClick={cycleDrawMode}
                  className="w-7 h-4.5 rounded-xs flex items-center justify-center bg-[var(--vm-bg-app)] border border-[var(--vm-border-subtle)] text-[var(--vm-accent)] vm-tool-btn"
                >
                  <DrawModeIcon mode={drawMode} />
                </button>
              )}

              {/* Edit / All Tools Popover Trigger (...) */}
              <button
                type="button"
                aria-label="All Tools & Toolbar Layout"
                onMouseEnter={(e) =>
                  showHoverTooltip(e.currentTarget, {
                    id: 'all-tools',
                    name: 'All Studio Tools',
                    description: `Browse all ${ALL_TOOLS.length} vector tools and customize toolbar columns.`,
                  })
                }
                onMouseLeave={clearHoverTooltip}
                onClick={() => {
                  clearHoverTooltip();
                  setOpenFlyout(null);
                  setDrawerQuery('');
                  setShowAllToolsDrawer((v) => !v);
                }}
                className={`w-full h-3.5 rounded-xs flex items-center justify-center vm-tool-btn ${
                  showAllToolsDrawer
                    ? 'bg-[var(--vm-bg-app)] text-[var(--vm-accent)]'
                    : 'text-[var(--vm-text-muted)] hover:text-[var(--vm-text-primary)] hover:bg-[var(--vm-bg-elevated)]'
                }`}
              >
                <MoreHorizontal className="w-3.5 h-3.5" />
              </button>

              {/* Screen Mode Toggle (Normal / Full Screen with Menus / Full Screen) — Shortcut: F */}
              {onCycleScreenMode && (
                <button
                  type="button"
                  data-screen-mode={screenMode}
                  aria-label={`Change Screen Mode (${screenMode}) (F)`}
                  onMouseEnter={(e) =>
                    showHoverTooltip(e.currentTarget, {
                      id: 'screen-mode',
                      name:
                        screenMode === 'normal'
                          ? 'Screen Mode: Normal'
                          : screenMode === 'fullscreen-menus'
                            ? 'Screen Mode: Full Screen w/ Menus'
                            : 'Screen Mode: Full Screen',
                      shortcut: 'F',
                      description: 'Cycle Normal → Full Screen with Menus → Full Screen.',
                    })
                  }
                  onMouseLeave={clearHoverTooltip}
                  onClick={onCycleScreenMode}
                  className={`w-full h-4 rounded-xs flex items-center justify-center border vm-tool-btn ${
                    screenMode === 'normal'
                      ? 'border-transparent text-[var(--vm-text-muted)] hover:text-[var(--vm-text-primary)] hover:bg-[var(--vm-bg-elevated)]'
                      : 'border-[var(--vm-accent)]/40 bg-[var(--vm-accent)]/15 text-[var(--vm-accent)]'
                  }`}
                >
                  <Maximize2 className="w-2.5 h-2.5" />
                </button>
              )}
            </div>
          </div>
        </div>
        {isFloating && (
          <>
            <div
              onPointerDown={(e) => startToolsResize(e, 'e')}
              title="Drag to resize width & columns"
              className="absolute top-6 bottom-3 -right-1 w-2 cursor-ew-resize z-20"
            />
            <div
              onPointerDown={(e) => startToolsResize(e, 's')}
              title="Drag to resize height"
              className="absolute left-3 right-3 -bottom-1 h-2 cursor-ns-resize z-20"
            />
            <div
              data-tools-resize-handle="true"
              onPointerDown={(e) => startToolsResize(e, 'se')}
              title="Drag to resize floating Tools panel"
              className="absolute -right-0.5 -bottom-0.5 w-4 h-4 cursor-nwse-resize z-30 flex items-end justify-end p-0.5 text-[var(--vm-text-muted)] hover:text-sky-400 transition-colors"
            >
              <svg viewBox="0 0 10 10" className="w-2.5 h-2.5" aria-hidden="true">
                <path d="M9 1L1 9M9 5L5 9" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
              </svg>
            </div>
          </>
        )}
      </aside>

      {/* Group Tools Dropdown Flyout (Portaled to document.body so overflow/transform never clips it) */}
      {openFlyout &&
        activeFlyoutGroup &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={flyoutRef}
            data-tool-flyout={activeFlyoutGroup.id}
            role="menu"
            aria-label={`${activeFlyoutGroup.label} Tools`}
            onContextMenu={(e) => e.preventDefault()}
            onKeyDown={(e) => {
              const items = Array.from(e.currentTarget.querySelectorAll<HTMLButtonElement>('button[role="menuitem"]'));
              if (items.length === 0) return;
              const idx = items.indexOf(document.activeElement as HTMLButtonElement);
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                items[(idx + 1) % items.length].focus();
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                items[(idx - 1 + items.length) % items.length].focus();
              } else if (e.key === 'Home') {
                e.preventDefault();
                items[0].focus();
              } else if (e.key === 'End') {
                e.preventDefault();
                items[items.length - 1].focus();
              } else if (e.key === 'Escape') {
                e.preventDefault();
                setOpenFlyout(null);
              }
            }}
            className="fixed z-[90] w-68 p-1.5 rounded-lg bg-[var(--vm-bg-panel)] border border-[var(--vm-border)] shadow-2xl vm-menu-pop select-none"
            style={{ top: openFlyout.top, left: openFlyout.left }}
          >
            <div className="px-2 py-1 flex items-center justify-between text-[10px] font-semibold text-[var(--vm-text-muted)] uppercase tracking-wider border-b border-[var(--vm-border-subtle)] mb-1">
              <span>{activeFlyoutGroup.label}</span>
              <span className="font-mono-tabular text-[9px] opacity-75">{activeFlyoutGroup.tools.length} tools</span>
            </div>
            <div className="space-y-0.5">
              {activeFlyoutGroup.tools.map((tool) => {
                const isCurrent = activeTool === tool.id;
                return (
                  <button
                    key={tool.id}
                    type="button"
                    role="menuitem"
                    onPointerUp={() => {
                      if (holdActiveRef.current) {
                        selectGroupTool(activeFlyoutGroup.id, tool);
                      }
                    }}
                    onClick={() => selectGroupTool(activeFlyoutGroup.id, tool)}
                    className={`w-full px-2 py-1.5 rounded-md flex items-center justify-between gap-2 text-left vm-tool-btn ${
                      isCurrent
                        ? 'bg-sky-500/20 text-sky-300 font-medium border border-sky-500/35'
                        : 'text-[var(--vm-text-primary)] hover:bg-[var(--vm-bg-elevated)] border border-transparent'
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <span className="w-4 h-4 shrink-0 flex items-center justify-center text-sky-400">
                        {TOOL_ICONS[tool.id]}
                      </span>
                      <span className="flex flex-col min-w-0">
                        <span className="text-xs truncate flex items-center gap-1.5">
                          {tool.name}
                          {isCurrent && <Check className="w-3 h-3 text-sky-400 shrink-0" />}
                        </span>
                        <span className="text-[10px] text-[var(--vm-text-muted)] truncate leading-tight">
                          {tool.description}
                        </span>
                      </span>
                    </span>
                    {(shortcutBadges[`tool.${tool.id}`] ?? tool.shortcut) && (
                      <kbd className="px-1.5 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] text-[10px] font-mono-tabular text-[var(--vm-text-muted)] shrink-0">
                        {shortcutBadges[`tool.${tool.id}`] ?? tool.shortcut}
                      </kbd>
                    )}
                  </button>
                );
              })}
            </div>
          </div>,
          document.body
        )}

      {/* All Studio Tools Drawer (Portaled to document.body so overflow/transform never clips it) */}
      {showAllToolsDrawer &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={drawerRef}
            onContextMenu={(e) => e.preventDefault()}
            className="fixed bottom-6 z-[90] w-80 max-h-[76vh] flex flex-col p-2.5 rounded-lg bg-[var(--vm-bg-panel)] border border-[var(--vm-border)] shadow-2xl vm-menu-pop select-none"
            style={{ left: flyoutLeft }}
          >
            <div className="flex items-center justify-between pb-1.5 mb-2 border-b border-[var(--vm-border-subtle)] shrink-0 gap-1">
              <span className="text-[11px] font-semibold">All Tools ({ALL_TOOLS.length})</span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    setLayoutMode('horizontal-rows');
                    setShowAllToolsDrawer(false);
                  }}
                  className="px-1.5 py-0.5 rounded bg-sky-500/15 border border-sky-500/40 text-sky-300 text-[10px]"
                >
                  2-Row Bar
                </button>
                <button
                  type="button"
                  onClick={() => setTwoCol((v) => !v)}
                  className="px-1.5 py-0.5 rounded bg-[var(--vm-bg-elevated)] border border-[var(--vm-border)] text-[10px]"
                >
                  {twoCol ? '1-Col' : '2-Col'}
                </button>
              </div>
            </div>
            <div className="relative mb-2 shrink-0">
              <Search className="w-3 h-3 absolute left-2 top-1/2 -translate-y-1/2 text-[var(--vm-text-muted)]" />
              <input
                type="text"
                value={drawerQuery}
                onChange={(e) => setDrawerQuery(e.target.value)}
                placeholder="Filter tools or shortcuts..."
                className="w-full pl-6 pr-2 py-1 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] text-[11px] focus:outline-none focus:border-sky-500"
              />
            </div>
            <div className="overflow-y-auto space-y-2 pr-0.5">
              {filteredDrawerGroups.map((grp) => (
                <div key={grp.id}>
                  <div className="text-[9px] font-semibold uppercase tracking-wider text-[var(--vm-text-muted)] px-1 mb-0.5">
                    {grp.label}
                  </div>
                  <div className="grid grid-cols-2 gap-1">
                    {grp.tools.map((tool) => (
                      <button
                        key={tool.id}
                        type="button"
                        onClick={() => selectGroupTool(grp.id, tool)}
                        className={`px-2 py-1.5 rounded flex items-center justify-between text-[11px] text-left vm-tool-btn ${
                          activeTool === tool.id
                            ? 'bg-sky-500/20 text-sky-400'
                            : 'text-[var(--vm-text-primary)] hover:bg-[var(--vm-bg-elevated)]'
                        }`}
                      >
                        <span className="flex items-center gap-1.5 truncate">
                          <span className="shrink-0">{TOOL_ICONS[tool.id]}</span>
                          <span className="truncate">{tool.name.replace(' Tool', '')}</span>
                        </span>
                        {(shortcutBadges[`tool.${tool.id}`] ?? tool.shortcut) && (
                          <span className="text-[9px] font-mono-tabular text-[var(--vm-text-muted)] ml-1 shrink-0">
                            {shortcutBadges[`tool.${tool.id}`] ?? tool.shortcut}
                          </span>
                        )}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>,
          document.body
        )}

      {/* Spring-Physics Hover Tooltip Indicator with Tactile Shortcut Badges */}
      {hoveredTooltip &&
        !openFlyout &&
        !showAllToolsDrawer &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            key={hoveredTooltip.id}
            role="tooltip"
            style={{
              top: hoveredTooltip.top,
              left: hoveredTooltip.left,
              transform: 'translateY(-50%)',
            }}
            className="fixed z-[95] pointer-events-none select-none"
          >
            <div className="relative w-60 px-3 py-2.5 rounded-lg bg-slate-950/96 border border-slate-700/85 text-slate-100 shadow-[0_14px_34px_-8px_rgba(2,6,23,0.75)] backdrop-blur-md vm-tooltip-pop">
              <span
                aria-hidden="true"
                className="absolute -left-[5px] top-1/2 -translate-y-1/2 w-2.5 h-2.5 rotate-45 bg-slate-950 border-l border-b border-slate-700/85"
              />
              <div className="flex items-start justify-between gap-2">
                <span className="flex items-center gap-2 min-w-0">
                  {hoveredTooltip.icon && (
                    <span className="w-5 h-5 rounded bg-sky-500/15 border border-sky-400/25 flex items-center justify-center text-sky-400 shrink-0">
                      {hoveredTooltip.icon}
                    </span>
                  )}
                  <span className="text-[11.5px] font-semibold tracking-tight text-white leading-tight">
                    {hoveredTooltip.name}
                  </span>
                </span>
                {hoveredTooltip.shortcut && (
                  <span className="flex items-center gap-0.5 shrink-0 vm-tooltip-badge">
                    {hoveredTooltip.shortcut.split('+').map((part, i, arr) => (
                      <React.Fragment key={`${part}-${i}`}>
                        <kbd className="min-w-[20px] h-5 px-1.5 inline-flex items-center justify-center rounded-[5px] bg-gradient-to-b from-slate-700/95 to-slate-800/95 border border-slate-500/70 border-b-2 border-b-slate-950 shadow-[inset_0_1px_0_rgba(255,255,255,0.16)] text-[10px] font-semibold font-mono-tabular text-sky-200 leading-none">
                          {part}
                        </kbd>
                        {i < arr.length - 1 && (
                          <span className="text-[9px] text-slate-500 font-semibold px-[1px]">+</span>
                        )}
                      </React.Fragment>
                    ))}
                  </span>
                )}
              </div>
              <p className="mt-1.5 text-[10.5px] leading-snug text-slate-300/95">
                {hoveredTooltip.description}
              </p>
              {getToolDoubleClickLabel(hoveredTooltip.id as ToolId) && (
                <div className="mt-1.5 text-[9.5px] font-medium text-sky-300/90">
                  {getToolDoubleClickLabel(hoveredTooltip.id as ToolId)}
                </div>
              )}
              {hoveredTooltip.hasFlyout && (
                <div className="mt-1.5 pt-1.5 border-t border-slate-800/90 flex items-center justify-between gap-1.5 text-[9.5px] text-slate-400">
                  <span>Right-click or hold for variants</span>
                  {hoveredTooltip.groupCount && (
                    <span className="font-mono-tabular text-sky-300/90 font-medium">
                      {hoveredTooltip.groupCount} tools
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>,
          document.body
        )}

      {floatMenuOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={floatMenuRef}
            role="menu"
            aria-label="Tools Panel Options"
            style={{ top: floatMenuPos.top, left: floatMenuPos.left }}
            className="fixed z-[96] w-52 rounded-md bg-[var(--vm-bg-app)] border border-[var(--vm-border-subtle)] shadow-2xl py-1 text-[12px] text-[var(--vm-text-primary)] vm-menu-pop select-none"
          >
            {onChangeDockPosition && (
              <>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setFloatMenuOpen(false);
                    onChangeDockPosition('left');
                  }}
                  className="w-full px-3 py-1.5 flex items-center justify-between gap-2 hover:bg-[var(--vm-bg-elevated)] text-left"
                >
                  <span className="flex items-center gap-2">
                    <PanelLeft className={`w-3.5 h-3.5 ${dockPosition === 'left' ? 'text-sky-400' : 'text-[var(--vm-text-secondary)]'}`} />
                    <span>Dock Left</span>
                  </span>
                  {dockPosition === 'left' && <Check className="w-3.5 h-3.5 text-sky-400" />}
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setFloatMenuOpen(false);
                    onChangeDockPosition('right');
                  }}
                  className="w-full px-3 py-1.5 flex items-center justify-between gap-2 hover:bg-[var(--vm-bg-elevated)] text-left"
                >
                  <span className="flex items-center gap-2">
                    <PanelRight className={`w-3.5 h-3.5 ${dockPosition === 'right' ? 'text-sky-400' : 'text-[var(--vm-text-secondary)]'}`} />
                    <span>Dock Right</span>
                  </span>
                  {dockPosition === 'right' && <Check className="w-3.5 h-3.5 text-sky-400" />}
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setFloatMenuOpen(false);
                    onChangeDockPosition('top');
                  }}
                  className="w-full px-3 py-1.5 flex items-center justify-between gap-2 hover:bg-[var(--vm-bg-elevated)] text-left"
                >
                  <span className="flex items-center gap-2">
                    <PanelTop className={`w-3.5 h-3.5 ${dockPosition === 'top' ? 'text-sky-400' : 'text-[var(--vm-text-secondary)]'}`} />
                    <span>Dock Top</span>
                  </span>
                  {dockPosition === 'top' && <Check className="w-3.5 h-3.5 text-sky-400" />}
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setFloatMenuOpen(false);
                    onChangeDockPosition('bottom');
                  }}
                  className="w-full px-3 py-1.5 flex items-center justify-between gap-2 hover:bg-[var(--vm-bg-elevated)] text-left"
                >
                  <span className="flex items-center gap-2">
                    <PanelBottom className={`w-3.5 h-3.5 ${dockPosition === 'bottom' ? 'text-sky-400' : 'text-[var(--vm-text-secondary)]'}`} />
                    <span>Dock Bottom</span>
                  </span>
                  {dockPosition === 'bottom' && <Check className="w-3.5 h-3.5 text-sky-400" />}
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setFloatMenuOpen(false);
                    if (!isFloating) {
                      onChangeDockPosition('float', { x: 96, y: 120 });
                    }
                  }}
                  className="w-full px-3 py-1.5 flex items-center justify-between gap-2 hover:bg-[var(--vm-bg-elevated)] text-left"
                >
                  <span className="flex items-center gap-2">
                    <PictureInPicture2 className={`w-3.5 h-3.5 ${isFloating ? 'text-sky-400' : 'text-[var(--vm-text-secondary)]'}`} />
                    <span>Float</span>
                  </span>
                  {isFloating && <Check className="w-3.5 h-3.5 text-sky-400" />}
                </button>
                <div className="my-1 h-px bg-[var(--vm-border-subtle)]/60" />
              </>
            )}

            <button
              type="button"
              role="menuitem"
              onClick={() => {
                if (isFloating) {
                  const nextSingle = floatBox.width >= 68;
                  setTwoCol(!nextSingle);
                  onChangeFloatingBounds?.({ width: nextSingle ? 52 : 84 });
                } else {
                  setTwoCol((v) => !v);
                }
                setFloatMenuOpen(false);
              }}
              className="w-full px-3 py-1.5 flex items-center justify-between gap-2 hover:bg-[var(--vm-bg-elevated)] text-left"
            >
              <span className="flex items-center gap-2">
                {(isFloating ? floatBox.width >= 68 : twoCol) ? (
                  <ChevronsLeft className="w-3.5 h-3.5 text-[var(--vm-text-secondary)]" />
                ) : (
                  <ChevronsRight className="w-3.5 h-3.5 text-[var(--vm-text-secondary)]" />
                )}
                <span>{(isFloating ? floatBox.width >= 68 : twoCol) ? 'Single-Column Tools' : 'Double-Column Tools'}</span>
              </span>
            </button>

            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setFloatMenuOpen(false);
                setLayoutMode('horizontal-rows');
              }}
              className="w-full px-3 py-1.5 flex items-center justify-between gap-2 hover:bg-[var(--vm-bg-elevated)] text-left"
            >
              <span className="flex items-center gap-2">
                <Rows3 className="w-3.5 h-3.5 text-[var(--vm-text-secondary)]" />
                <span>Two-Row Category Bar</span>
              </span>
            </button>

            {!isFloating && (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setFloatMenuOpen(false);
                  toggleCollapsed();
                }}
                className="w-full px-3 py-1.5 flex items-center justify-between gap-2 hover:bg-[var(--vm-bg-elevated)] text-left"
              >
                <span className="flex items-center gap-2">
                  <PanelLeftClose className="w-3.5 h-3.5 text-[var(--vm-text-secondary)]" />
                  <span>Collapse Tools Sidebar</span>
                </span>
              </button>
            )}

            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setFloatMenuOpen(false);
                setOpenFlyout(null);
                setDrawerQuery('');
                setShowAllToolsDrawer(true);
              }}
              className="w-full px-3 py-1.5 flex items-center justify-between gap-2 hover:bg-[var(--vm-bg-elevated)] text-left"
            >
              <span className="flex items-center gap-2">
                <LayoutGrid className="w-3.5 h-3.5 text-[var(--vm-text-secondary)]" />
                <span>All Tools…</span>
              </span>
            </button>

            {onRestoreAllPanels && (
              <>
                <div className="my-1 h-px bg-[var(--vm-border-subtle)]/60" />
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setFloatMenuOpen(false);
                    onRestoreAllPanels();
                  }}
                  className="w-full px-3 py-1.5 flex items-center justify-between gap-2 hover:bg-[var(--vm-bg-elevated)] text-left"
                >
                  <span className="flex items-center gap-2">
                    <RotateCcw className="w-3.5 h-3.5 text-[var(--vm-text-secondary)]" />
                    <span>Restore All Panels</span>
                  </span>
                </button>
              </>
            )}
          </div>,
          document.body
        )}
    </>
  );
};
