import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  LayoutTemplate,
  Minus,
  Moon,
  Redo2,
  Save,
  Sparkles,
  Square,
  Sun,
  Undo2,
  X,
} from 'lucide-react';
import { PanelId, ToolId, VectorDocument, VectorObject, ViewSettings, WorkspaceMode } from '../engine/types';
import { getToolById } from '../tools/toolDefinitions';
import { ToolOptions } from '../app/useVectorEditor';

interface MenuItem {
  label: string;
  shortcut?: string;
  checked?: boolean;
  disabled?: boolean;
  divider?: boolean;
  action: () => void;
}

interface TitleMenuBarProps {
  doc: VectorDocument;
  selectedObjects: VectorObject[];
  activeTool: ToolId;
  toolOptions: ToolOptions;
  setToolOptions: React.Dispatch<React.SetStateAction<ToolOptions>>;
  workspaceMode: WorkspaceMode;
  setWorkspaceMode: (mode: WorkspaceMode) => void;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  view: ViewSettings;
  setView: React.Dispatch<React.SetStateAction<ViewSettings>>;
  openPanels: PanelId[];
  onTogglePanel: (p: PanelId) => void;
  onResetWorkspace: () => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onAction: (actionId: string) => void;
  onOpenTemplates: () => void;
  onOpenAi: () => void;
}

export const TitleMenuBar: React.FC<TitleMenuBarProps> = ({
  doc,
  selectedObjects,
  activeTool,
  toolOptions,
  setToolOptions,
  workspaceMode,
  setWorkspaceMode,
  theme,
  onToggleTheme,
  view,
  setView,
  openPanels,
  onTogglePanel,
  onResetWorkspace,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onAction,
  onOpenTemplates,
  onOpenAi,
}) => {
  const [openMenu, setOpenMenu] = useState<{ name: string; top: number; left: number } | null>(null);
  const menuContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (menuContainerRef.current && !menuContainerRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenMenu(null);
    };
    const handleResize = () => setOpenMenu(null);
    window.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleKey);
    window.addEventListener('resize', handleResize);
    return () => {
      window.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleKey);
      window.removeEventListener('resize', handleResize);
    };
  }, []);

  const hasSelection = selectedObjects.length > 0;
  const multiSelection = selectedObjects.length >= 2;
  const activeToolDef = getToolById(activeTool);

  const menus: Record<string, MenuItem[]> = {
    File: [
      { label: 'New Document...', shortcut: 'Ctrl+N', action: () => onAction('file:new') },
      { label: 'New from Template...', action: () => onAction('file:templates') },
      { label: 'Open Project (.vmp)...', shortcut: 'Ctrl+O', action: () => onAction('file:open') },
      { label: 'Open Recent...', action: () => onAction('file:recent'), divider: true },
      { label: 'Save Project', shortcut: 'Ctrl+S', action: () => onAction('file:save') },
      { label: 'Save As (.vmp)...', shortcut: 'Ctrl+Shift+S', action: () => onAction('file:save-as') },
      { label: 'Save a Copy (.vmp)', action: () => onAction('file:save-copy'), divider: true },
      { label: 'Import (SVG, PNG, JPG, DXF, PDF)...', action: () => onAction('file:import') },
      { label: 'Export...', shortcut: 'Ctrl+E', action: () => onAction('file:export') },
      { label: 'Export for Screens...', action: () => onAction('file:export'), divider: true },
      { label: 'Document Setup...', action: () => onAction('file:doc-setup') },
      { label: `Color Mode: ${doc.colorMode} (Switch)`, action: () => onAction('file:toggle-color-mode') },
      { label: 'Print...', shortcut: 'Ctrl+P', action: () => onAction('file:print'), divider: true },
      { label: 'Close Document', action: () => onAction('file:close') },
      { label: 'Exit Application', action: () => onAction('file:exit') },
    ],
    Edit: [
      { label: 'Undo', shortcut: 'Ctrl+Z', disabled: !canUndo, action: onUndo },
      { label: 'Redo', shortcut: 'Ctrl+Y', disabled: !canRedo, action: onRedo, divider: true },
      { label: 'Cut', shortcut: 'Ctrl+X', disabled: !hasSelection, action: () => onAction('edit:cut') },
      { label: 'Copy', shortcut: 'Ctrl+C', disabled: !hasSelection, action: () => onAction('edit:copy') },
      { label: 'Paste', shortcut: 'Ctrl+V', action: () => onAction('edit:paste') },
      { label: 'Paste in Place', shortcut: 'Ctrl+Shift+V', action: () => onAction('edit:paste-in-place') },
      { label: 'Duplicate', shortcut: 'Ctrl+D', disabled: !hasSelection, action: () => onAction('edit:duplicate') },
      { label: 'Delete', shortcut: 'Del', disabled: !hasSelection, action: () => onAction('edit:delete'), divider: true },
      { label: 'Select All', shortcut: 'Ctrl+A', action: () => onAction('select:all') },
      { label: 'Deselect', shortcut: 'Ctrl+Shift+A', action: () => onAction('select:none'), divider: true },
      { label: 'Preferences...', action: () => onAction('edit:preferences') },
      { label: 'Keyboard Shortcuts...', action: () => onAction('help:shortcuts') },
    ],
    Object: [
      { label: 'Transform Panel...', disabled: !hasSelection, action: () => onTogglePanel('transform') },
      { label: 'Bring to Front', shortcut: 'Ctrl+Shift+]', disabled: !hasSelection, action: () => onAction('obj:front') },
      { label: 'Bring Forward', disabled: !hasSelection, action: () => onAction('obj:forward') },
      { label: 'Send Backward', disabled: !hasSelection, action: () => onAction('obj:backward') },
      { label: 'Send to Back', shortcut: 'Ctrl+Shift+[', disabled: !hasSelection, action: () => onAction('obj:back'), divider: true },
      { label: 'Group', shortcut: 'Ctrl+G', disabled: !multiSelection, action: () => onAction('obj:group') },
      { label: 'Ungroup', shortcut: 'Ctrl+Shift+G', disabled: !hasSelection, action: () => onAction('obj:ungroup'), divider: true },
      { label: 'Lock Selection', disabled: !hasSelection, action: () => onAction('obj:lock') },
      { label: 'Unlock All', action: () => onAction('obj:unlock-all') },
      { label: 'Hide Selection', disabled: !hasSelection, action: () => onAction('obj:hide') },
      { label: 'Show All', action: () => onAction('obj:show-all'), divider: true },
      { label: 'Expand to Paths', disabled: !hasSelection, action: () => onAction('obj:expand') },
      { label: 'Make Clipping Mask', disabled: !multiSelection, action: () => onAction('obj:clip') },
      { label: 'Make Compound Path', disabled: !multiSelection, action: () => onAction('obj:compound') },
      { label: 'Create Guides from Selection', disabled: !hasSelection, action: () => onAction('obj:create-guides'), divider: true },
      { label: 'Align Center to Artboard', disabled: !hasSelection, action: () => onAction('obj:align-center') },
      { label: 'Distribute Horizontally', disabled: selectedObjects.length < 3, action: () => onAction('obj:dist-h') },
    ],
    Type: [
      { label: 'Create Text Object', shortcut: 'T', action: () => onAction('type:create') },
      { label: 'Character Panel', action: () => onTogglePanel('character') },
      { label: 'Paragraph Panel', action: () => onTogglePanel('paragraph') },
      { label: 'Insert Bangla Typography (বাংলা)', action: () => onAction('type:bangla'), divider: true },
      { label: 'Convert to Outlines', disabled: !hasSelection, action: () => onAction('obj:expand') },
      { label: 'Create Text on Path', action: () => onAction('type:on-path') },
    ],
    Select: [
      { label: 'All', shortcut: 'Ctrl+A', action: () => onAction('select:all') },
      { label: 'Deselect', action: () => onAction('select:none') },
      { label: 'Inverse Selection', action: () => onAction('select:inverse'), divider: true },
      { label: 'Same Fill Color', disabled: !hasSelection, action: () => onAction('select:same-fill') },
      { label: 'Same Stroke Color', disabled: !hasSelection, action: () => onAction('select:same-stroke') },
      { label: 'Same Appearance', disabled: !hasSelection, action: () => onAction('select:same-appearance'), divider: true },
      { label: 'Select All Text Objects', action: () => onAction('select:type-text') },
      { label: 'Select All Vector Paths', action: () => onAction('select:type-path') },
    ],
    Effect: [
      { label: 'Toggle Drop Shadow', disabled: !hasSelection, action: () => onAction('fx:shadow') },
      { label: 'Toggle Gaussian Blur', disabled: !hasSelection, action: () => onAction('fx:blur') },
      { label: 'Set 50% Opacity', disabled: !hasSelection, action: () => onAction('fx:opacity-50') },
      { label: 'Set 100% Opacity', disabled: !hasSelection, action: () => onAction('fx:opacity-100') },
      { label: 'Multiply Blend Mode', disabled: !hasSelection, action: () => onAction('fx:blend-multiply') },
      { label: 'Appearance & Effects Panel...', action: () => onTogglePanel('appearance') },
    ],
    View: [
      { label: 'Zoom In', shortcut: 'Ctrl++', action: () => onAction('view:zoom-in') },
      { label: 'Zoom Out', shortcut: 'Ctrl+-', action: () => onAction('view:zoom-out') },
      { label: 'Fit Artboard in Window', shortcut: 'Ctrl+0', action: () => onAction('view:fit') },
      { label: 'Fit Selection', action: () => onAction('view:fit-selection') },
      { label: 'Actual Size (100%)', shortcut: 'Ctrl+1', action: () => onAction('view:actual'), divider: true },
      { label: 'Rulers', checked: view.showRulers, action: () => setView((v) => ({ ...v, showRulers: !v.showRulers })) },
      { label: 'Guides', checked: view.showGuides, action: () => setView((v) => ({ ...v, showGuides: !v.showGuides })) },
      { label: 'Smart Guides', checked: view.showSmartGuides, action: () => setView((v) => ({ ...v, showSmartGuides: !v.showSmartGuides })) },
      { label: 'Grid', checked: view.showGrid, action: () => setView((v) => ({ ...v, showGrid: !v.showGrid })) },
      { label: 'Snap to Grid', checked: view.snapToGrid, action: () => setView((v) => ({ ...v, snapToGrid: !v.snapToGrid })) },
      { label: 'Snap to Point', checked: view.snapToPoint, action: () => setView((v) => ({ ...v, snapToPoint: !v.snapToPoint })), divider: true },
      { label: 'Show / Hide Selection Edges', checked: view.showEdges, action: () => setView((v) => ({ ...v, showEdges: !v.showEdges })) },
      { label: 'Presentation Mode', checked: view.presentationMode, action: () => setView((v) => ({ ...v, presentationMode: !v.presentationMode })) },
    ],
    Window: [
      ...(['properties', 'layers', 'color', 'swatches', 'stroke', 'appearance', 'align', 'pathfinder', 'gradient', 'transform', 'character', 'paragraph', 'artboards', 'history', 'assets', 'export', 'doc-info', 'ai-assistant'] as PanelId[]).map(
        (pid) => ({
          label: pid === 'doc-info' ? 'Document Information' : pid === 'ai-assistant' ? 'AI Design Assistant' : pid.charAt(0).toUpperCase() + pid.slice(1),
          checked: openPanels.includes(pid),
          action: () => onTogglePanel(pid),
        })
      ),
      { label: 'Reset Workspace', divider: true, action: onResetWorkspace },
    ],
    Help: [
      { label: 'Documentation & Manual', action: () => onAction('help:docs') },
      { label: 'Beginner Tutorial Guide', action: () => onAction('help:tutorial') },
      { label: 'Keyboard Shortcuts', action: () => onAction('help:shortcuts') },
      { label: 'Check for Updates', action: () => onAction('help:updates'), divider: true },
      { label: 'About VECTOR MASTER v1.0', action: () => onAction('help:about') },
    ],
  };

  return (
    <div className="shrink-0 z-40 select-none">
      {/* A. Title Bar */}
      <div className="h-9 px-3 bg-[var(--vm-bg-app)] border-b border-[var(--vm-border)] flex items-center justify-between gap-4">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-6 h-6 rounded bg-sky-500/15 border border-sky-500/30 flex items-center justify-center shrink-0">
            <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none">
              <path d="M5 18L12 4L19 18" stroke="#38BDF8" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M8 14H16" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
              <circle cx="12" cy="4" r="2" fill="#38BDF8" />
            </svg>
          </div>
          <span className="font-display font-bold text-xs tracking-wide text-[var(--vm-text-primary)] whitespace-nowrap shrink-0">
            VECTOR MASTER
          </span>
          <span className="text-[var(--vm-text-muted)] text-xs">/</span>
          <span className="text-xs text-[var(--vm-text-secondary)] truncate max-w-[220px]">{doc.name}</span>
        </div>

        {/* Center Quick Actions & Workspace Mode */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onUndo}
            disabled={!canUndo}
            title="Undo (Ctrl+Z)"
            className="p-1.5 rounded text-[var(--vm-text-secondary)] hover:text-[var(--vm-text-primary)] hover:bg-[var(--vm-bg-elevated)] disabled:opacity-30"
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onRedo}
            disabled={!canRedo}
            title="Redo (Ctrl+Y)"
            className="p-1.5 rounded text-[var(--vm-text-secondary)] hover:text-[var(--vm-text-primary)] hover:bg-[var(--vm-bg-elevated)] disabled:opacity-30"
          >
            <Redo2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onAction('file:save')}
            title="Save Project Locally (Ctrl+S)"
            className="px-2.5 py-1 rounded text-xs font-medium bg-[var(--vm-bg-elevated)] hover:bg-sky-500/20 text-[var(--vm-text-primary)] border border-[var(--vm-border)] flex items-center gap-1.5 whitespace-nowrap"
          >
            <Save className="w-3 h-3 text-sky-400" />
            <span>Save</span>
          </button>

          <div className="hidden lg:flex items-center bg-[var(--vm-bg-panel)] border border-[var(--vm-border)] rounded-md p-0.5 ml-1">
            {(['beginner', 'standard', 'professional'] as WorkspaceMode[]).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setWorkspaceMode(m)}
                className={`px-2 py-0.5 text-[11px] font-medium rounded capitalize transition-colors whitespace-nowrap ${
                  workspaceMode === m
                    ? 'bg-sky-600 text-white'
                    : 'text-[var(--vm-text-secondary)] hover:text-[var(--vm-text-primary)]'
                }`}
              >
                {m}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onToggleTheme}
            title="Switch Dark / Light Theme"
            className="p-1.5 rounded text-[var(--vm-text-secondary)] hover:text-[var(--vm-text-primary)] hover:bg-[var(--vm-bg-elevated)]"
          >
            {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
          </button>

          {/* Desktop Window Controls */}
          <div className="hidden md:flex items-center gap-0.5 pl-2 ml-1 border-l border-[var(--vm-border)]">
            <button
              type="button"
              title="Minimize Window"
              onClick={() => onAction('window:minimize')}
              className="p-1.5 rounded text-[var(--vm-text-secondary)] hover:bg-[var(--vm-bg-elevated)]"
            >
              <Minus className="w-3 h-3" />
            </button>
            <button
              type="button"
              title="Maximize / Restore Window"
              onClick={() => onAction('window:maximize')}
              className="p-1.5 rounded text-[var(--vm-text-secondary)] hover:bg-[var(--vm-bg-elevated)]"
            >
              <Square className="w-3 h-3" />
            </button>
            <button
              type="button"
              title="Close Document"
              onClick={() => onAction('file:close')}
              className="p-1.5 rounded text-[var(--vm-text-secondary)] hover:bg-rose-500/20 hover:text-rose-400"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        </div>
      </div>

      {/* B. Menu Bar */}
      <div
        ref={menuContainerRef}
        className="h-7 px-2 bg-[var(--vm-bg-panel)] border-b border-[var(--vm-border)] flex items-center justify-between gap-2"
      >
        <div className="flex items-center gap-0.5 overflow-x-auto">
          {Object.entries(menus).map(([menuName, items]) => {
            const isMenuOpen = openMenu?.name === menuName;
            const openFromBtn = (btn: HTMLElement) => {
              const r = btn.getBoundingClientRect();
              setOpenMenu({
                name: menuName,
                top: r.bottom + 2,
                left: Math.max(8, Math.min(r.left, window.innerWidth - 264)),
              });
            };
            return (
              <div key={menuName} className="relative">
                <button
                  type="button"
                  onClick={(e) => (isMenuOpen ? setOpenMenu(null) : openFromBtn(e.currentTarget))}
                  onMouseEnter={(e) => {
                    if (openMenu && !isMenuOpen) openFromBtn(e.currentTarget);
                  }}
                  className={`px-2.5 py-0.5 rounded text-xs font-medium transition-colors whitespace-nowrap ${
                    isMenuOpen
                      ? 'bg-sky-500/20 text-sky-400'
                      : 'text-[var(--vm-text-secondary)] hover:text-[var(--vm-text-primary)] hover:bg-[var(--vm-bg-elevated)]'
                  }`}
                >
                  {menuName}
                </button>
                {isMenuOpen && openMenu && (
                  <div
                    className="fixed z-50 w-64 py-1 rounded-lg bg-[var(--vm-bg-panel)] border border-[var(--vm-border)] shadow-2xl max-h-[75vh] overflow-y-auto"
                    style={{ top: openMenu.top, left: openMenu.left }}
                  >
                    {items.map((item) => (
                      <React.Fragment key={item.label}>
                        <button
                          type="button"
                          disabled={item.disabled}
                          onClick={() => {
                            setOpenMenu(null);
                            item.action();
                          }}
                          className="w-full px-3 py-1.5 text-left text-xs flex items-center justify-between text-[var(--vm-text-primary)] hover:bg-sky-500/15 disabled:opacity-35"
                        >
                          <span className="flex items-center gap-2 truncate">
                            <span className="w-3.5 flex items-center justify-center shrink-0">
                              {item.checked && <Check className="w-3 h-3 text-sky-400" />}
                            </span>
                            <span className="truncate">{item.label}</span>
                          </span>
                          {item.shortcut && (
                            <span className="text-[10px] font-mono-tabular text-[var(--vm-text-muted)] ml-3 shrink-0">
                              {item.shortcut}
                            </span>
                          )}
                        </button>
                        {item.divider && <div className="my-1 border-t border-[var(--vm-border-subtle)]" />}
                      </React.Fragment>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onOpenTemplates}
            className="px-2.5 py-0.5 rounded text-[11px] font-medium bg-sky-600 hover:bg-sky-500 text-white flex items-center gap-1.5 whitespace-nowrap"
          >
            <LayoutTemplate className="w-3 h-3" />
            <span>Templates &amp; Presets</span>
          </button>
          <button
            type="button"
            onClick={onOpenAi}
            className="px-2.5 py-0.5 rounded text-[11px] font-medium bg-[var(--vm-bg-elevated)] hover:bg-sky-500/15 text-[var(--vm-text-primary)] border border-[var(--vm-border)] flex items-center gap-1.5 whitespace-nowrap"
          >
            <Sparkles className="w-3 h-3 text-sky-400" />
            <span>AI Assistant</span>
          </button>
        </div>
      </div>

      {/* C. Contextual Options / Control Bar */}
      <div className="h-9 px-3 bg-[var(--vm-bg-elevated)] border-b border-[var(--vm-border)] flex items-center justify-between gap-4 overflow-x-auto">
        <div className="flex items-center gap-3 text-xs shrink-0">
          <span className="font-medium text-sky-400 whitespace-nowrap">{activeToolDef.name}</span>
          <span className="text-[var(--vm-text-muted)]">|</span>
          {workspaceMode === 'beginner' && (
            <span className="text-[var(--vm-text-secondary)] truncate max-w-md">{activeToolDef.beginnerTip}</span>
          )}

          {/* Contextual Tool Settings */}
          {(activeTool === 'polygon' || activeTool === 'star') && (
            <label className="flex items-center gap-1.5 text-[var(--vm-text-secondary)] whitespace-nowrap">
              <span>{activeTool === 'polygon' ? 'Sides' : 'Points'}:</span>
              <input
                type="number"
                min={3}
                max={24}
                value={activeTool === 'polygon' ? toolOptions.polygonSides : toolOptions.starSpikes}
                onChange={(e) => {
                  const val = Math.max(3, Math.min(24, Number(e.target.value) || 5));
                  setToolOptions((prev) =>
                    activeTool === 'polygon' ? { ...prev, polygonSides: val } : { ...prev, starSpikes: val }
                  );
                }}
                className="w-12 px-1.5 py-0.5 rounded bg-[var(--vm-bg-panel)] border border-[var(--vm-border)] text-xs font-mono-tabular text-[var(--vm-text-primary)]"
              />
            </label>
          )}

          {activeTool === 'rounded-rect' && (
            <label className="flex items-center gap-1.5 text-[var(--vm-text-secondary)] whitespace-nowrap">
              <span>Radius:</span>
              <input
                type="number"
                min={0}
                max={200}
                value={toolOptions.cornerRadius}
                onChange={(e) => setToolOptions((p) => ({ ...p, cornerRadius: Math.max(0, Number(e.target.value) || 0) }))}
                className="w-14 px-1.5 py-0.5 rounded bg-[var(--vm-bg-panel)] border border-[var(--vm-border)] text-xs font-mono-tabular text-[var(--vm-text-primary)]"
              />
            </label>
          )}

          <label className="flex items-center gap-1.5 text-[var(--vm-text-secondary)] whitespace-nowrap">
            <span>Stroke:</span>
            <input
              type="number"
              min={0}
              max={64}
              value={selectedObjects[0]?.stroke.width ?? toolOptions.strokeWidth}
              onChange={(e) => {
                const w = Math.max(0, Number(e.target.value) || 0);
                setToolOptions((p) => ({ ...p, strokeWidth: w }));
                if (hasSelection) onAction(`prop:strokeWidth:${w}`);
              }}
              className="w-12 px-1.5 py-0.5 rounded bg-[var(--vm-bg-panel)] border border-[var(--vm-border)] text-xs font-mono-tabular text-[var(--vm-text-primary)]"
            />
          </label>
        </div>

        <div className="flex items-center gap-2 text-xs shrink-0">
          {hasSelection && (
            <span className="font-mono-tabular text-[var(--vm-text-secondary)] whitespace-nowrap">
              {selectedObjects.length} selected · X:{Math.round(selectedObjects[0].x)} Y:{Math.round(selectedObjects[0].y)} W:{Math.round(selectedObjects[0].width)} H:{Math.round(selectedObjects[0].height)}
            </span>
          )}
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => onAction('view:fit')}
              className="px-2 py-0.5 rounded bg-[var(--vm-bg-panel)] border border-[var(--vm-border)] text-[11px] font-mono-tabular text-[var(--vm-text-secondary)] hover:text-[var(--vm-text-primary)] flex items-center gap-1"
            >
              <span>{Math.round(view.zoom * 100)}%</span>
              <ChevronDown className="w-3 h-3" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
