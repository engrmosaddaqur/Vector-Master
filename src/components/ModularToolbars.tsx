import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeftToLine,
  ArrowRightToLine,
  ArrowUpRight,
  Compass,
  Droplet,
  Eraser,
  Expand,
  FlipHorizontal2,
  FlipVertical2,
  Grid3X3,
  GripHorizontal,
  Layers,
  MessageSquare,
  Minus,
  MousePointer2,
  Move,
  PenTool,
  Pencil,
  Ruler,
  RotateCw,
  Scale,
  Scissors,
  Settings2,
  Shapes,
  Spline,
  Square,
  Circle,
  Star,
  Type,
  X,
  Brush,
  Combine,
  Maximize2,
  StickyNote,
  Target,
  Unlink,
} from 'lucide-react';
import { ToolId } from '../engine/types';

export type ModularToolbarId = 'drawing' | 'modify' | 'annotation';
export type ToolbarDockPosition = 'left' | 'right' | 'float';

export interface ModularToolbarConfig {
  visible: boolean;
  dock: ToolbarDockPosition;
  x: number;
  y: number;
  hiddenItems: string[];
}

export type ModularToolbarsState = Record<ModularToolbarId, ModularToolbarConfig>;

const STORAGE_KEY = 'vm_modular_toolbars_v1';

export const DEFAULT_MODULAR_TOOLBARS: ModularToolbarsState = {
  drawing: { visible: false, dock: 'left', x: 96, y: 170, hiddenItems: [] },
  modify: { visible: false, dock: 'left', x: 150, y: 170, hiddenItems: [] },
  annotation: { visible: false, dock: 'left', x: 204, y: 170, hiddenItems: [] },
};

export function loadModularToolbarsState(): ModularToolbarsState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_MODULAR_TOOLBARS;
    const parsed = JSON.parse(raw) as Partial<ModularToolbarsState>;
    return {
      drawing: { ...DEFAULT_MODULAR_TOOLBARS.drawing, ...(parsed.drawing || {}) },
      modify: { ...DEFAULT_MODULAR_TOOLBARS.modify, ...(parsed.modify || {}) },
      annotation: { ...DEFAULT_MODULAR_TOOLBARS.annotation, ...(parsed.annotation || {}) },
    };
  } catch {
    return DEFAULT_MODULAR_TOOLBARS;
  }
}

export function saveModularToolbarsState(state: ModularToolbarsState) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage errors
  }
}

interface ToolbarItemDef {
  id: string;
  label: string;
  icon: React.ReactNode;
  toolId?: ToolId;
  actionId?: string;
}

const TOOLBAR_DEFS: Record<ModularToolbarId, { title: string; items: ToolbarItemDef[] }> = {
  drawing: {
    title: 'Drawing',
    items: [
      { id: 'select', label: 'Selection', icon: <MousePointer2 className="w-3.5 h-3.5" />, toolId: 'select' },
      { id: 'direct-select', label: 'Direct Selection', icon: <Target className="w-3.5 h-3.5" />, toolId: 'direct-select' },
      { id: 'node', label: 'Node / Convert Anchor', icon: <Spline className="w-3.5 h-3.5" />, toolId: 'convert-anchor' },
      { id: 'pen', label: 'Pen Tool', icon: <PenTool className="w-3.5 h-3.5" />, toolId: 'pen' },
      { id: 'pencil', label: 'Pencil Tool', icon: <Pencil className="w-3.5 h-3.5" />, toolId: 'pencil' },
      { id: 'curvature', label: 'Bezier / Curvature', icon: <Spline className="w-3.5 h-3.5" />, toolId: 'curvature' },
      { id: 'rect', label: 'Rectangle', icon: <Square className="w-3.5 h-3.5" />, toolId: 'rect' },
      { id: 'ellipse', label: 'Ellipse', icon: <Circle className="w-3.5 h-3.5" />, toolId: 'ellipse' },
      { id: 'polygon', label: 'Polygon', icon: <Shapes className="w-3.5 h-3.5" />, toolId: 'polygon' },
      { id: 'star', label: 'Star', icon: <Star className="w-3.5 h-3.5" />, toolId: 'star' },
      { id: 'spiral', label: 'Spiral', icon: <Compass className="w-3.5 h-3.5" />, toolId: 'spiral' },
      { id: 'line', label: 'Line', icon: <Minus className="w-3.5 h-3.5" />, toolId: 'line' },
      { id: 'arc', label: 'Arc', icon: <Spline className="w-3.5 h-3.5" />, toolId: 'arc' },
      { id: 'text', label: 'Text', icon: <Type className="w-3.5 h-3.5" />, toolId: 'text' },
      { id: 'paintbrush', label: 'Artistic Brush', icon: <Brush className="w-3.5 h-3.5" />, toolId: 'paintbrush' },
      { id: 'gradient', label: 'Gradient', icon: <Layers className="w-3.5 h-3.5" />, toolId: 'gradient' },
      { id: 'eyedropper', label: 'Eyedropper', icon: <Droplet className="w-3.5 h-3.5" />, toolId: 'eyedropper' },
      { id: 'eraser', label: 'Eraser', icon: <Eraser className="w-3.5 h-3.5" />, toolId: 'eraser' },
      { id: 'shape-builder', label: 'Shape Builder', icon: <Combine className="w-3.5 h-3.5" />, toolId: 'shape-builder' },
    ],
  },
  modify: {
    title: 'Modify',
    items: [
      { id: 'move', label: 'Move', icon: <Move className="w-3.5 h-3.5" />, toolId: 'select' },
      { id: 'rotate', label: 'Rotate', icon: <RotateCw className="w-3.5 h-3.5" />, toolId: 'rotate' },
      { id: 'scale', label: 'Scale', icon: <Scale className="w-3.5 h-3.5" />, toolId: 'scale' },
      { id: 'reflect', label: 'Mirror', icon: <FlipHorizontal2 className="w-3.5 h-3.5" />, toolId: 'reflect' },
      { id: 'flip-h', label: 'Flip Horizontal', icon: <FlipHorizontal2 className="w-3.5 h-3.5" />, actionId: 'object:flip-h' },
      { id: 'flip-v', label: 'Flip Vertical', icon: <FlipVertical2 className="w-3.5 h-3.5" />, actionId: 'object:flip-v' },
      { id: 'shear', label: 'Skew', icon: <Maximize2 className="w-3.5 h-3.5" />, toolId: 'shear' },
      { id: 'distort', label: 'Distort / Liquify', icon: <Spline className="w-3.5 h-3.5" />, toolId: 'liquify' },
      { id: 'transform', label: 'Free Transform', icon: <Move className="w-3.5 h-3.5" />, toolId: 'free-transform' },
      { id: 'offset', label: 'Offset Path', icon: <Expand className="w-3.5 h-3.5" />, actionId: 'object:offset-path' },
      { id: 'simplify', label: 'Simplify Path', icon: <Spline className="w-3.5 h-3.5" />, actionId: 'object:simplify-path' },
      { id: 'join', label: 'Join Nodes', icon: <Combine className="w-3.5 h-3.5" />, actionId: 'object:join-paths' },
      { id: 'break', label: 'Break Apart', icon: <Unlink className="w-3.5 h-3.5" />, actionId: 'object:release-compound' },
      { id: 'weld', label: 'Weld (Unite)', icon: <Combine className="w-3.5 h-3.5" />, actionId: 'pathfinder:unite' },
      { id: 'trim', label: 'Trim (Minus Front)', icon: <Scissors className="w-3.5 h-3.5" />, actionId: 'pathfinder:subtract' },
      { id: 'intersect', label: 'Intersect', icon: <Combine className="w-3.5 h-3.5" />, actionId: 'pathfinder:intersect' },
      { id: 'divide', label: 'Divide', icon: <Scissors className="w-3.5 h-3.5" />, actionId: 'pathfinder:divide' },
      { id: 'expand', label: 'Expand Appearance', icon: <Expand className="w-3.5 h-3.5" />, actionId: 'object:expand-appearance' },
    ],
  },
  annotation: {
    title: 'Annotate',
    items: [
      { id: 'dimension', label: 'Dimension', icon: <Ruler className="w-3.5 h-3.5" />, toolId: 'dimension' },
      { id: 'measure', label: 'Measurement', icon: <Ruler className="w-3.5 h-3.5" />, toolId: 'measure' },
      { id: 'callout', label: 'Callout / Leader', icon: <MessageSquare className="w-3.5 h-3.5" />, toolId: 'callout' },
      { id: 'arrow', label: 'Arrow Line', icon: <ArrowUpRight className="w-3.5 h-3.5" />, toolId: 'line' },
      { id: 'text-note', label: 'Text Annotation', icon: <Type className="w-3.5 h-3.5" />, toolId: 'text' },
      { id: 'note', label: 'Comments / Notes', icon: <StickyNote className="w-3.5 h-3.5" />, actionId: 'panel:comments' },
      { id: 'symbol', label: 'Symbol', icon: <Star className="w-3.5 h-3.5" />, toolId: 'symbol' },
      { id: 'grid-ref', label: 'Grid Reference', icon: <Grid3X3 className="w-3.5 h-3.5" />, toolId: 'vector-grid' },
    ],
  },
};

interface ModularToolbarStripProps {
  id: ModularToolbarId;
  config: ModularToolbarConfig;
  activeTool: ToolId;
  onSelectTool: (tool: ToolId) => void;
  onAction: (actionId: string) => void;
  onChangeConfig: (id: ModularToolbarId, next: Partial<ModularToolbarConfig>) => void;
}

const ModularToolbarStrip: React.FC<ModularToolbarStripProps> = ({
  id,
  config,
  activeTool,
  onSelectTool,
  onAction,
  onChangeConfig,
}) => {
  const def = TOOLBAR_DEFS[id];
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const dragRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(null);

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      if (!dragRef.current) return;
      const nx = Math.max(8, Math.min(window.innerWidth - 68, dragRef.current.origX + (e.clientX - dragRef.current.startX)));
      const ny = Math.max(60, Math.min(window.innerHeight - 120, dragRef.current.origY + (e.clientY - dragRef.current.startY)));
      onChangeConfig(id, { x: nx, y: ny });
    };
    const onUp = () => {
      dragRef.current = null;
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [id, onChangeConfig]);

  if (!config.visible) return null;

  const isFloating = config.dock === 'float';
  const visibleItems = def.items.filter((it) => !config.hiddenItems.includes(it.id));

  const wrapperClass = isFloating
    ? 'fixed z-[75] w-11 rounded-lg border border-[var(--vm-border)] bg-[var(--vm-bg-panel)] shadow-2xl flex flex-col items-center py-1 select-none vm-menu-pop'
    : 'w-10 shrink-0 bg-[var(--vm-bg-panel)] border-x border-[var(--vm-border)]/70 flex flex-col items-center py-1 select-none overflow-y-auto no-scrollbar vm-panel-content-enter';

  return (
    <aside
      aria-label={`${def.title} Toolbar`}
      className={wrapperClass}
      style={isFloating ? { left: config.x, top: config.y } : undefined}
    >
      {/* Header / Drag Handle */}
      <div
        onPointerDown={(e) => {
          if (!isFloating) return;
          dragRef.current = { startX: e.clientX, startY: e.clientY, origX: config.x, origY: config.y };
        }}
        title={`${def.title} Toolbar${isFloating ? ' (Drag to move)' : ''}`}
        className={`w-full px-0.5 pb-1 mb-1 border-b border-[var(--vm-border)] flex flex-col items-center gap-0.5 ${
          isFloating ? 'cursor-move' : ''
        }`}
      >
        <div className="flex items-center justify-center gap-0.5 text-[8px] font-semibold text-[var(--vm-text-muted)] tracking-tight uppercase">
          {isFloating && <GripHorizontal className="w-2.5 h-2.5" />}
          <span>{def.title.slice(0, 4)}</span>
        </div>
        <div className="flex items-center justify-center gap-0.5">
          <button
            type="button"
            title={config.dock === 'left' ? 'Dock Right' : 'Dock Left'}
            onClick={() => onChangeConfig(id, { dock: config.dock === 'left' ? 'right' : 'left' })}
            className="p-0.5 rounded text-[var(--vm-text-muted)] hover:text-sky-400 hover:bg-[var(--vm-bg-elevated)]"
          >
            {config.dock === 'left' ? <ArrowRightToLine className="w-2.5 h-2.5" /> : <ArrowLeftToLine className="w-2.5 h-2.5" />}
          </button>
          <button
            type="button"
            title={isFloating ? 'Dock Toolbar' : 'Float Toolbar'}
            onClick={() => onChangeConfig(id, { dock: isFloating ? 'left' : 'float' })}
            className={`p-0.5 rounded hover:bg-[var(--vm-bg-elevated)] ${
              isFloating ? 'text-sky-400' : 'text-[var(--vm-text-muted)] hover:text-sky-400'
            }`}
          >
            <GripHorizontal className="w-2.5 h-2.5" />
          </button>
          <button
            type="button"
            title={`Customize ${def.title} Icons`}
            onClick={() => setCustomizeOpen((o) => !o)}
            className="p-0.5 rounded text-[var(--vm-text-muted)] hover:text-[var(--vm-text-primary)] hover:bg-[var(--vm-bg-elevated)]"
          >
            <Settings2 className="w-2.5 h-2.5" />
          </button>
          <button
            type="button"
            title={`Hide ${def.title} Toolbar`}
            onClick={() => onChangeConfig(id, { visible: false })}
            className="p-0.5 rounded text-[var(--vm-text-muted)] hover:text-rose-400 hover:bg-rose-500/15"
          >
            <X className="w-2.5 h-2.5" />
          </button>
        </div>
      </div>

      {/* Tool Icons */}
      <div className="flex flex-col items-center gap-0.5 w-full px-1">
        {visibleItems.map((it) => {
          const isActive = Boolean(it.toolId && it.toolId === activeTool && !it.actionId);
          return (
            <button
              key={it.id}
              type="button"
              title={it.label}
              onClick={() => {
                if (it.toolId) onSelectTool(it.toolId);
                if (it.actionId) onAction(it.actionId);
              }}
              className={`w-7 h-7 rounded flex items-center justify-center transition-colors ${
                isActive
                  ? 'bg-sky-500/25 text-sky-300 border border-sky-500/50'
                  : 'text-[var(--vm-text-secondary)] hover:text-[var(--vm-text-primary)] hover:bg-[var(--vm-bg-elevated)] border border-transparent'
              }`}
            >
              {it.icon}
            </button>
          );
        })}
      </div>

      {/* Customize Icons Popover */}
      {customizeOpen && (
        <div
          className="fixed z-[95] w-48 rounded-lg border border-[var(--vm-border)] bg-[var(--vm-bg-panel)] shadow-2xl p-2 space-y-1 vm-menu-pop"
          style={{
            left: isFloating ? Math.min(window.innerWidth - 208, config.x + 48) : config.dock === 'right' ? window.innerWidth - 260 : 52,
            top: isFloating ? config.y : 180,
          }}
        >
          <div className="flex items-center justify-between pb-1 border-b border-[var(--vm-border)]">
            <span className="text-[11px] font-semibold">{def.title} Icons</span>
            <button type="button" onClick={() => setCustomizeOpen(false)} className="text-[var(--vm-text-muted)] hover:text-white">
              <X className="w-3 h-3" />
            </button>
          </div>
          <div className="max-h-56 overflow-y-auto space-y-0.5 pt-0.5">
            {def.items.map((it) => {
              const hidden = config.hiddenItems.includes(it.id);
              return (
                <label
                  key={it.id}
                  className="flex items-center justify-between px-1 py-0.5 rounded text-[11px] text-[var(--vm-text-secondary)] hover:bg-[var(--vm-bg-elevated)] cursor-pointer"
                >
                  <span className="truncate">{it.label}</span>
                  <input
                    type="checkbox"
                    checked={!hidden}
                    onChange={() => {
                      const nextHidden = hidden
                        ? config.hiddenItems.filter((h) => h !== it.id)
                        : [...config.hiddenItems, it.id];
                      onChangeConfig(id, { hiddenItems: nextHidden });
                    }}
                    className="accent-sky-500"
                  />
                </label>
              );
            })}
          </div>
        </div>
      )}
    </aside>
  );
};

interface ModularToolbarsDockProps {
  dock: 'left' | 'right' | 'float';
  state: ModularToolbarsState;
  activeTool: ToolId;
  onSelectTool: (tool: ToolId) => void;
  onAction: (actionId: string) => void;
  onChangeConfig: (id: ModularToolbarId, next: Partial<ModularToolbarConfig>) => void;
}

export const ModularToolbarsDock: React.FC<ModularToolbarsDockProps> = ({
  dock,
  state,
  activeTool,
  onSelectTool,
  onAction,
  onChangeConfig,
}) => {
  const ids = (['drawing', 'modify', 'annotation'] as const).filter(
    (id) => state[id].visible && state[id].dock === dock
  );
  if (ids.length === 0) return null;

  if (dock === 'float') {
    return (
      <>
        {ids.map((id) => (
          <ModularToolbarStrip
            key={id}
            id={id}
            config={state[id]}
            activeTool={activeTool}
            onSelectTool={onSelectTool}
            onAction={onAction}
            onChangeConfig={onChangeConfig}
          />
        ))}
      </>
    );
  }

  return (
    <div className="flex h-full shrink-0">
      {ids.map((id) => (
        <ModularToolbarStrip
          key={id}
          id={id}
          config={state[id]}
          activeTool={activeTool}
          onSelectTool={onSelectTool}
          onAction={onAction}
          onChangeConfig={onChangeConfig}
        />
      ))}
    </div>
  );
};
