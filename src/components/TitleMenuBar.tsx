import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignLeft,
  AlignRight,
  AlignStartHorizontal,
  AlignStartVertical,
  Ban,
  Bold,
  BringToFront,
  Check,
  ChevronUp,
  Clipboard,
  Combine,
  Copy,
  CopyPlus,
  FlipHorizontal2,
  FlipVertical2,
  Group,
  Home,
  LayoutTemplate,
  Link,
  Lock,
  Minus,
  Moon,
  Redo2,
  RotateCcw,
  RotateCw,
  Save,
  Scissors,
  Search,
  SendToBack,
  Sparkles,
  Square,
  SquaresExclude,
  SquaresIntersect,
  SquaresSubtract,
  Sun,
  Trash2,
  Undo2,
  Ungroup,
  Unlink,
  Unlock,
  X,
} from 'lucide-react';
import { ToolOptions } from '../app/useVectorEditor';
import { normalizeHex } from '../engine/colorEngine';
import { DEFAULT_PERSPECTIVE_SETTINGS, PERSPECTIVE_PRESETS } from '../engine/perspectiveEngine';
import {
  ArrowHeadType,
  BlendModeType,
  CustomWorkspacePreset,
  PanelId,
  PerspectiveMode,
  PerspectivePlane,
  PolarPreset,
  ToolId,
  VectorDocument,
  VectorObject,
  ViewSettings,
  WorkspaceMode,
} from '../engine/types';
import {
  AVAILABLE_FONTS,
  CORNER_RADIUS_PRESETS,
  OBJECT_STYLE_PRESETS,
  SHAPE_LIBRARY,
  SMOOTH_TENSION_PRESETS,
} from '../presets/presetsData';
import { ALL_TOOLS, getToolById } from '../tools/toolDefinitions';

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
  onSelectTool: (tool: ToolId) => void;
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
  onFocusPanel?: (p: PanelId) => void;
  onResetWorkspace: () => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onAction: (actionId: string) => void;
  onOpenTemplates: () => void;
  onOpenAi: () => void;
  isHomeView: boolean;
  onToggleHomeView: () => void;
  onApplyPresetWorkspace?: (preset: 'essentials' | 'illustration' | 'typography' | 'printing') => void;
  onRoundSelectionCorners?: (radius: number) => void;
  onSmoothSelection?: (tension: number) => void;
  onApplyRepeatGrid?: (rows: number, cols: number, gap: number, radialCount?: number) => void;
  ribbonCollapsed?: boolean;
  onToggleRibbon?: () => void;
  panelsCollapsed?: boolean;
  toolsCollapsed?: boolean;
  panelDockSide?: 'left' | 'right';
  panelFloating?: boolean;
  customWorkspaces?: CustomWorkspacePreset[];
  onSaveCustomWorkspace?: () => void;
  onApplyCustomWorkspace?: (id: string) => void;
  onDeleteCustomWorkspace?: (id: string) => void;
}

export const TitleMenuBar: React.FC<TitleMenuBarProps> = ({
  doc,
  selectedObjects,
  activeTool,
  onSelectTool,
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
  onFocusPanel,
  onResetWorkspace,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onAction,
  onOpenTemplates,
  onOpenAi,
  isHomeView,
  onToggleHomeView,
  onApplyPresetWorkspace,
  onRoundSelectionCorners,
  onSmoothSelection,
  onApplyRepeatGrid,
  ribbonCollapsed = false,
  onToggleRibbon,
  panelsCollapsed = false,
  toolsCollapsed = false,
  panelDockSide = 'right',
  panelFloating = false,
  customWorkspaces = [],
  onSaveCustomWorkspace,
  onApplyCustomWorkspace,
}) => {
  const [openMenu, setOpenMenu] = useState<{ name: string; top: number; left: number } | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [aspectLocked, setAspectLocked] = useState(false);
  const menuContainerRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (menuContainerRef.current && !menuContainerRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setSearchOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpenMenu(null);
        setSearchOpen(false);
      }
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
  const firstSel = selectedObjects[0];
  const multiSelection = selectedObjects.length >= 2;
  const activeToolDef = getToolById(activeTool);

  const menus: Record<string, MenuItem[]> = {
    File: [
      { label: 'Home / Start Screen', action: onToggleHomeView },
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
      { label: 'Duplicate in Place', disabled: !hasSelection, action: () => onAction('edit:duplicate-in-place') },
      { label: 'Delete', shortcut: 'Del', disabled: !hasSelection, action: () => onAction('edit:delete'), divider: true },
      { label: 'Clear Unlocked on Active Layer', action: () => onAction('edit:clear-layer') },
      { label: 'Select All', shortcut: 'Ctrl+A', action: () => onAction('select:all') },
      { label: 'Deselect', shortcut: 'Ctrl+Shift+A', action: () => onAction('select:none'), divider: true },
      { label: 'Preferences...', action: () => onAction('edit:preferences') },
      { label: 'Keyboard Shortcuts...', action: () => onAction('help:shortcuts') },
    ],
    Object: [
      { label: 'Transform Panel...', disabled: !hasSelection, action: () => (onFocusPanel ?? onTogglePanel)('transform') },
      { label: 'Rotate 90° CW', disabled: !hasSelection, action: () => onAction('obj:rotate-cw') },
      { label: 'Rotate 90° CCW', disabled: !hasSelection, action: () => onAction('obj:rotate-ccw') },
      { label: 'Flip Horizontal', disabled: !hasSelection, action: () => onAction('obj:flip-h') },
      { label: 'Flip Vertical', disabled: !hasSelection, action: () => onAction('obj:flip-v'), divider: true },
      { label: 'Bring to Front', shortcut: 'Ctrl+Shift+]', disabled: !hasSelection, action: () => onAction('obj:front') },
      { label: 'Bring Forward', disabled: !hasSelection, action: () => onAction('obj:forward') },
      { label: 'Send Backward', disabled: !hasSelection, action: () => onAction('obj:backward') },
      { label: 'Send to Back', shortcut: 'Ctrl+Shift+[', disabled: !hasSelection, action: () => onAction('obj:back'), divider: true },
      { label: 'Group', shortcut: 'Ctrl+G', disabled: !multiSelection, action: () => onAction('obj:group') },
      {
        label: 'Ungroup',
        shortcut: 'Ctrl+Shift+G',
        disabled: !selectedObjects.some((o) => o.type === 'group' && Boolean(o.childrenIds?.length)),
        action: () => onAction('obj:ungroup'),
        divider: true,
      },
      { label: firstSel?.locked ? 'Unlock Selection' : 'Lock Selection', disabled: !hasSelection, action: () => onAction('obj:toggle-lock') },
      { label: 'Unlock All', action: () => onAction('obj:unlock-all') },
      { label: 'Hide Selection', disabled: !hasSelection, action: () => onAction('obj:hide') },
      { label: 'Show All', action: () => onAction('obj:show-all'), divider: true },
      { label: 'Expand to Paths', disabled: !hasSelection, action: () => onAction('obj:expand') },
      { label: 'Offset Path (+8px)', disabled: !hasSelection, action: () => onAction('obj:offset-pos') },
      { label: 'Offset Path (-8px)', disabled: !hasSelection, action: () => onAction('obj:offset-neg') },
      { label: 'Outline Stroke', disabled: !hasSelection, action: () => onAction('obj:outline-stroke') },
      { label: 'Simplify Path', disabled: !hasSelection, action: () => onAction('obj:simplify') },
      { label: 'Round Corners (12px)', disabled: !hasSelection, action: () => onAction('obj:round-12') },
      { label: 'Smooth Path Anchors', disabled: !hasSelection, action: () => onAction('obj:smooth'), divider: true },
      { label: 'Create Symbol from Selection', disabled: !hasSelection, action: () => onAction('sym:create') },
      { label: 'Sync Symbol Instances', disabled: !selectedObjects.some((o) => Boolean(o.symbolId)), action: () => onAction('sym:sync') },
      { label: 'Break Symbol Link', disabled: !selectedObjects.some((o) => Boolean(o.symbolId)), action: () => onAction('sym:unlink'), divider: true },
      { label: 'Make Clipping Mask', disabled: !multiSelection, action: () => onAction('obj:clip') },
      { label: 'Make Compound Path', disabled: !multiSelection, action: () => onAction('obj:compound') },
      {
        label: 'Release Compound / Clipping Mask',
        disabled: !selectedObjects.some((o) => Boolean((o.isCompoundPath && o.compoundPaths && o.compoundPaths.length > 1) || (o.type === 'group' && o.isClippingMask))),
        action: () => onAction('obj:release-compound'),
        divider: true,
      },
      { label: 'Pathfinder: Unite', disabled: !multiSelection, action: () => onAction('pathfinder:unite') },
      { label: 'Pathfinder: Minus Front', disabled: !multiSelection, action: () => onAction('pathfinder:minus-front') },
      { label: 'Pathfinder: Intersect', disabled: !multiSelection, action: () => onAction('pathfinder:intersect') },
      { label: 'Pathfinder: Exclude', disabled: !multiSelection, action: () => onAction('pathfinder:exclude'), divider: true },
      { label: 'Create Guides from Selection', disabled: !hasSelection, action: () => onAction('obj:create-guides'), divider: true },
      { label: 'Align Left', disabled: !hasSelection, action: () => onAction('obj:align-left') },
      { label: 'Align Center to Artboard', disabled: !hasSelection, action: () => onAction('obj:align-center') },
      { label: 'Align Right', disabled: !hasSelection, action: () => onAction('obj:align-right') },
      { label: 'Align Top', disabled: !hasSelection, action: () => onAction('obj:align-top') },
      { label: 'Align Middle', disabled: !hasSelection, action: () => onAction('obj:align-middle') },
      { label: 'Align Bottom', disabled: !hasSelection, action: () => onAction('obj:align-bottom') },
      { label: 'Distribute Horizontally', disabled: selectedObjects.length < 3, action: () => onAction('obj:dist-h') },
      { label: 'Distribute Vertically', disabled: selectedObjects.length < 3, action: () => onAction('obj:dist-v') },
    ],
    Type: [
      { label: 'Create Text Object', shortcut: 'T', action: () => onAction('type:create') },
      { label: 'Character Panel', action: () => (onFocusPanel ?? onTogglePanel)('character') },
      { label: 'Paragraph Panel', action: () => (onFocusPanel ?? onTogglePanel)('paragraph') },
      { label: 'Insert Bangla Typography (বাংলা)', action: () => onAction('type:bangla'), divider: true },
      { label: 'Toggle Bold (700 / 400)', disabled: firstSel?.type !== 'text', action: () => onAction('type:bold') },
      { label: 'Increase Font Size (+4pt)', disabled: firstSel?.type !== 'text', action: () => onAction('type:size-up') },
      { label: 'Decrease Font Size (-4pt)', disabled: firstSel?.type !== 'text', action: () => onAction('type:size-down'), divider: true },
      { label: 'Align Text Left', disabled: firstSel?.type !== 'text', action: () => onAction('type:align-left') },
      { label: 'Align Text Center', disabled: firstSel?.type !== 'text', action: () => onAction('type:align-center') },
      { label: 'Align Text Right', disabled: firstSel?.type !== 'text', action: () => onAction('type:align-right'), divider: true },
      {
        label: 'Convert to Outlines',
        disabled: !selectedObjects.some((o) => o.type !== 'group' && o.type !== 'image'),
        action: () => onAction('obj:expand'),
      },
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
      { label: 'Appearance & Effects Panel...', action: () => (onFocusPanel ?? onTogglePanel)('appearance') },
    ],
    View: [
      { label: 'Zoom In', shortcut: 'Ctrl++', action: () => onAction('view:zoom-in') },
      { label: 'Zoom Out', shortcut: 'Ctrl+-', action: () => onAction('view:zoom-out') },
      { label: 'Fit Artboard in Window', shortcut: 'Ctrl+0', action: () => onAction('view:fit') },
      { label: 'Fit Selection', action: () => onAction('view:fit-selection') },
      { label: 'Actual Size (100%)', shortcut: 'Ctrl+1', action: () => onAction('view:actual'), divider: true },
      { label: 'Rulers', checked: view.showRulers, action: () => setView((v) => ({ ...v, showRulers: !v.showRulers })) },
      { label: 'Ruler Units: Pixels (px)', checked: doc.units === 'px', action: () => onAction('view:units-px') },
      { label: 'Ruler Units: Points (pt)', checked: doc.units === 'pt', action: () => onAction('view:units-pt') },
      { label: 'Ruler Units: Millimeters (mm)', checked: doc.units === 'mm', action: () => onAction('view:units-mm') },
      { label: 'Ruler Units: Inches (in)', checked: doc.units === 'in', action: () => onAction('view:units-in'), divider: true },
      { label: 'Guides', checked: view.showGuides, action: () => setView((v) => ({ ...v, showGuides: !v.showGuides })) },
      { label: 'Add Center Guides', action: () => onAction('view:add-center-guides') },
      { label: 'Lock Guides', checked: Boolean(view.lockGuides), action: () => setView((v) => ({ ...v, lockGuides: !v.lockGuides })) },
      { label: 'Clear All Guides', disabled: doc.guides.length === 0, action: () => onAction('view:clear-guides'), divider: true },
      { label: 'Smart Guides', checked: view.showSmartGuides, action: () => setView((v) => ({ ...v, showSmartGuides: !v.showSmartGuides })) },
      { label: 'Grid', checked: view.showGrid, action: () => setView((v) => ({ ...v, showGrid: !v.showGrid })) },
      { label: 'Magnetic Snap to Grid', checked: view.snapToGrid, action: () => setView((v) => ({ ...v, snapToGrid: !v.snapToGrid })) },
      { label: 'Snap to Guides', checked: view.snapToGuides ?? true, action: () => setView((v) => ({ ...v, snapToGuides: !(v.snapToGuides ?? true) })), divider: true },
      { label: 'Object Snap (OSNAP)', checked: view.snapToPoint, action: () => setView((v) => ({ ...v, snapToPoint: !v.snapToPoint, snapToObject: !v.snapToPoint })) },
      { label: 'OSNAP: End Point', checked: view.snapEndpoints ?? true, action: () => setView((v) => ({ ...v, snapEndpoints: !(v.snapEndpoints ?? true) })) },
      { label: 'OSNAP: Mid Point', checked: view.snapMidpoints ?? true, action: () => setView((v) => ({ ...v, snapMidpoints: !(v.snapMidpoints ?? true) })) },
      { label: 'OSNAP: Intersection Point', checked: view.snapIntersections ?? true, action: () => setView((v) => ({ ...v, snapIntersections: !(v.snapIntersections ?? true) })) },
      { label: 'OSNAP: Perpendicular Point', checked: view.snapPerpendicular ?? true, action: () => setView((v) => ({ ...v, snapPerpendicular: !(v.snapPerpendicular ?? true) })) },
      { label: 'OSNAP: Vertex Point', checked: view.snapVertices ?? true, action: () => setView((v) => ({ ...v, snapVertices: !(v.snapVertices ?? true) })), divider: true },
      { label: 'Polar Tracking', checked: view.polarEnabled ?? true, action: () => setView((v) => ({ ...v, polarEnabled: !(v.polarEnabled ?? true) })) },
      { label: 'Polar: 30° / 45° / 60° / 75° / 90°', checked: (view.polarPreset ?? '30-45-60-75-90') === '30-45-60-75-90', action: () => setView((v) => ({ ...v, polarEnabled: true, polarPreset: '30-45-60-75-90' as PolarPreset })) },
      { label: 'Polar: 15° Increment', checked: view.polarPreset === '15', action: () => setView((v) => ({ ...v, polarEnabled: true, polarPreset: '15' as PolarPreset })) },
      { label: 'Polar: 30° Increment', checked: view.polarPreset === '30', action: () => setView((v) => ({ ...v, polarEnabled: true, polarPreset: '30' as PolarPreset })) },
      { label: 'Polar: 45° Increment', checked: view.polarPreset === '45', action: () => setView((v) => ({ ...v, polarEnabled: true, polarPreset: '45' as PolarPreset })) },
      { label: 'Polar: 90° Ortho', checked: view.polarPreset === '90', action: () => setView((v) => ({ ...v, polarEnabled: true, polarPreset: '90' as PolarPreset })), divider: true },
      { label: 'Perspective Grid: Off', checked: (view.perspective?.mode ?? 'off') === 'off', action: () => setView((v) => ({ ...v, perspective: { ...(v.perspective ?? DEFAULT_PERSPECTIVE_SETTINGS), mode: 'off' } })) },
      { label: 'Perspective: 1-Point Grid', checked: view.perspective?.mode === '1-point', action: () => setView((v) => ({ ...v, perspective: { ...(v.perspective ?? DEFAULT_PERSPECTIVE_SETTINGS), mode: '1-point' } })) },
      { label: 'Perspective: 2-Point Grid', checked: view.perspective?.mode === '2-point', action: () => setView((v) => ({ ...v, perspective: { ...(v.perspective ?? DEFAULT_PERSPECTIVE_SETTINGS), mode: '2-point' } })) },
      { label: 'Perspective: 3-Point Grid', checked: view.perspective?.mode === '3-point', action: () => setView((v) => ({ ...v, perspective: { ...(v.perspective ?? DEFAULT_PERSPECTIVE_SETTINGS), mode: '3-point' } })) },
      { label: 'Perspective Plane Snapping', checked: view.perspective?.snapToPlane ?? true, action: () => setView((v) => ({ ...v, perspective: { ...(v.perspective ?? DEFAULT_PERSPECTIVE_SETTINGS), snapToPlane: !(v.perspective?.snapToPlane ?? true) } })), divider: true },
      { label: 'Show / Hide Selection Edges', checked: view.showEdges, action: () => setView((v) => ({ ...v, showEdges: !v.showEdges })) },
      { label: 'Presentation Mode', checked: view.presentationMode, action: () => setView((v) => ({ ...v, presentationMode: !v.presentationMode })) },
    ],
    Window: [
      { label: toolsCollapsed ? 'Expand Tools Dock' : 'Collapse Tools Dock', checked: !toolsCollapsed, action: () => onAction('dock:toggle-tools') },
      { label: panelsCollapsed ? 'Expand Panels Dock' : 'Collapse Panels Dock', checked: !panelsCollapsed, action: () => onAction('dock:toggle-panels') },
      { label: ribbonCollapsed ? 'Expand Editing Ribbon' : 'Collapse Editing Ribbon', checked: !ribbonCollapsed, action: () => onAction('dock:toggle-ribbon'), divider: true },
      { label: 'Dock Panels on Left Side', checked: panelDockSide === 'left', action: () => onAction('dock:side-left') },
      { label: 'Dock Panels on Right Side', checked: panelDockSide === 'right', action: () => onAction('dock:side-right') },
      { label: panelFloating ? 'Re-Dock Active Panel' : 'Float Active Panel Window', checked: panelFloating, action: () => onAction('dock:toggle-float'), divider: true },
      ...(['properties', 'layers', 'color', 'swatches', 'stroke', 'appearance', 'align', 'pathfinder', 'gradient', 'transform', 'character', 'paragraph', 'artboards', 'history', 'assets', 'export', 'doc-info', 'ai-assistant'] as PanelId[]).map(
        (pid) => ({
          label: pid === 'doc-info' ? 'Document Information' : pid === 'ai-assistant' ? 'AI Design Assistant' : pid.charAt(0).toUpperCase() + pid.slice(1),
          checked: openPanels.includes(pid),
          action: () => onTogglePanel(pid),
        })
      ),
      { label: 'Save Current Workspace...', action: () => onSaveCustomWorkspace?.() },
      ...customWorkspaces.map((cw) => ({
        label: `Workspace: ${cw.name}`,
        action: () => onApplyCustomWorkspace?.(cw.id),
      })),
      { label: 'Reset Workspace & Docks', divider: true, action: () => { onAction('dock:reset'); onResetWorkspace(); } },
    ],
    Help: [
      { label: 'Documentation & Manual', action: () => onAction('help:docs') },
      { label: 'Beginner Tutorial Guide', action: () => onAction('help:tutorial') },
      { label: 'Keyboard Shortcuts', action: () => onAction('help:shortcuts') },
      { label: 'Check for Updates', action: () => onAction('help:updates'), divider: true },
      { label: 'About VECTOR MASTER v1.0', action: () => onAction('help:about') },
    ],
  };

  // Searchable command & tool palette
  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    const results: Array<{ id: string; group: string; label: string; badge?: string; run: () => void }> = [];
    for (const tool of ALL_TOOLS) {
      if (tool.name.toLowerCase().includes(q) || tool.description.toLowerCase().includes(q)) {
        results.push({
          id: `tool_${tool.id}`,
          group: 'Tool',
          label: tool.name,
          badge: tool.shortcut,
          run: () => onSelectTool(tool.id),
        });
      }
    }
    for (const [mName, items] of Object.entries(menus)) {
      for (const it of items) {
        if (!it.disabled && it.label.toLowerCase().includes(q)) {
          results.push({
            id: `menu_${mName}_${it.label}`,
            group: mName,
            label: it.label,
            badge: it.shortcut,
            run: it.action,
          });
        }
      }
    }
    return results.slice(0, 12);
  }, [searchQuery, menus]);

  const currentFillHex = normalizeHex(firstSel?.fill.color || toolOptions.defaultFill);
  const currentStrokeHex = normalizeHex(firstSel?.stroke.color || toolOptions.defaultStroke);
  const strokeIsNone = firstSel ? firstSel.stroke.type === 'none' : Boolean(toolOptions.defaultStrokeNone);
  const currentStrokeWidth = firstSel ? firstSel.stroke.width : toolOptions.strokeWidth;
  const currentOpacity = firstSel
    ? Math.round(firstSel.opacity * 100)
    : Math.round((toolOptions.defaultOpacity ?? 1) * 100);
  const currentDash = firstSel ? (firstSel.stroke.dashArray ?? []) : (toolOptions.defaultDashArray ?? []);
  const currentCap = firstSel ? (firstSel.stroke.lineCap ?? 'round') : (toolOptions.defaultLineCap ?? 'round');
  const dashKind =
    currentDash.length === 0
      ? 'uniform'
      : currentDash.length >= 4
        ? 'centerline'
        : currentDash[0] <= 3
          ? 'dotted'
          : 'dashed';

  return (
    <div className="shrink-0 z-40 select-none">
      {/* Row 1: App Emblem + Top Menus + Workspace Preset + Quick Search + Window Controls */}
      <div
        ref={menuContainerRef}
        className="h-8 px-2 bg-[var(--vm-bg-app)] border-b border-[var(--vm-border)] flex items-center justify-between gap-2"
      >
        <div className="flex items-center gap-1 min-w-0">
          {/* Original Vector Master Emblem */}
          <button
            type="button"
            onClick={onToggleHomeView}
            title="VECTOR MASTER — Toggle Home / Workspace"
            className="w-6 h-6 rounded-sm bg-[#231910] border border-amber-500/70 flex items-center justify-center shrink-0 mr-1 hover:border-amber-400 transition-colors"
          >
            <svg viewBox="0 0 24 24" className="w-3.5 h-3.5" fill="none">
              <path d="M4.5 18L10 5.5L14 14L19.5 5.5" stroke="#F59E0B" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
              <circle cx="19.5" cy="5.5" r="1.8" fill="#FBBF24" />
            </svg>
          </button>

          {/* Menu Bar */}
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
                    className={`px-2 py-0.5 rounded text-xs font-medium transition-colors whitespace-nowrap ${
                      isMenuOpen
                        ? 'bg-sky-500/20 text-sky-400'
                        : 'text-[var(--vm-text-secondary)] hover:text-[var(--vm-text-primary)] hover:bg-[var(--vm-bg-elevated)]'
                    }`}
                  >
                    {menuName}
                  </button>
                  {isMenuOpen && openMenu && (
                    <div
                      className="fixed z-50 w-64 py-1 rounded-lg bg-[var(--vm-bg-panel)] border border-[var(--vm-border)] shadow-2xl max-h-[75vh] overflow-y-auto vm-menu-pop"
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
        </div>

        {/* Right Controls: Undo/Redo, Save, Workspace Mode/Preset, Command Search, Theme, Window Controls */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onUndo}
            disabled={!canUndo}
            title="Undo (Ctrl+Z)"
            className="p-1 rounded text-[var(--vm-text-secondary)] hover:text-[var(--vm-text-primary)] hover:bg-[var(--vm-bg-elevated)] disabled:opacity-30"
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onRedo}
            disabled={!canRedo}
            title="Redo (Ctrl+Y)"
            className="p-1 rounded text-[var(--vm-text-secondary)] hover:text-[var(--vm-text-primary)] hover:bg-[var(--vm-bg-elevated)] disabled:opacity-30"
          >
            <Redo2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onAction('file:save')}
            title="Save Locally (Ctrl+S)"
            className="px-2 py-0.5 rounded text-[11px] font-medium bg-[var(--vm-bg-elevated)] hover:bg-sky-500/20 border border-[var(--vm-border)] flex items-center gap-1 whitespace-nowrap"
          >
            <Save className="w-3 h-3 text-sky-400" />
            <span className="hidden sm:inline">Save</span>
          </button>

          {/* Workspace Selector */}
          <select
            value={workspaceMode}
            onChange={(e) => {
              const v = e.target.value;
              if (v === '__save_workspace__') {
                onSaveCustomWorkspace?.();
                return;
              }
              if (v.startsWith('cw:')) {
                onApplyCustomWorkspace?.(v.slice(3));
                return;
              }
              if (v === 'beginner' || v === 'standard' || v === 'professional') {
                setWorkspaceMode(v);
              } else if (v === 'essentials' || v === 'illustration' || v === 'typography' || v === 'printing') {
                onApplyPresetWorkspace?.(v);
              }
            }}
            title="Workspace Mode & Layout"
            className="hidden md:block px-2 py-0.5 rounded bg-[var(--vm-bg-panel)] border border-[var(--vm-border)] text-[11px] text-[var(--vm-text-secondary)] focus:outline-none"
          >
            <option value="standard">Standard Workspace</option>
            <option value="professional">Professional (All Tools)</option>
            <option value="beginner">Beginner Guided</option>
            {onApplyPresetWorkspace && (
              <>
                <option value="essentials">Layout: Essentials</option>
                <option value="illustration">Layout: Illustration</option>
                <option value="typography">Layout: Typography</option>
                <option value="printing">Layout: Printing &amp; Proofing</option>
              </>
            )}
            {customWorkspaces.length > 0 && (
              <optgroup label="Custom Workspaces">
                {customWorkspaces.map((cw) => (
                  <option key={cw.id} value={`cw:${cw.id}`}>
                    {cw.name}
                  </option>
                ))}
              </optgroup>
            )}
            {onSaveCustomWorkspace && (
              <option value="__save_workspace__">+ Save Current Workspace...</option>
            )}
          </select>

          {/* Interactive Command / Tool Search */}
          <div ref={searchRef} className="relative hidden lg:block">
            <Search className="w-3 h-3 absolute left-2 top-1/2 -translate-y-1/2 text-[var(--vm-text-muted)]" />
            <input
              type="text"
              value={searchQuery}
              onFocus={() => setSearchOpen(true)}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setSearchOpen(true);
              }}
              placeholder="Search tools & commands..."
              className="w-44 pl-6 pr-2 py-0.5 rounded bg-[var(--vm-bg-panel)] border border-[var(--vm-border)] text-[11px] focus:outline-none focus:border-sky-500"
            />
            {searchOpen && searchResults.length > 0 && (
              <div className="fixed z-50 mt-1 w-72 right-16 py-1 rounded-lg bg-[var(--vm-bg-panel)] border border-[var(--vm-border)] shadow-2xl max-h-80 overflow-y-auto">
                {searchResults.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => {
                      r.run();
                      setSearchQuery('');
                      setSearchOpen(false);
                    }}
                    className="w-full px-3 py-1.5 text-left text-xs flex items-center justify-between hover:bg-sky-500/15"
                  >
                    <span className="truncate">
                      <span className="text-[10px] text-sky-400 mr-1.5">[{r.group}]</span>
                      <span>{r.label}</span>
                    </span>
                    {r.badge && <span className="text-[10px] font-mono-tabular text-[var(--vm-text-muted)]">{r.badge}</span>}
                  </button>
                ))}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onOpenTemplates}
            title="New / Templates"
            className="px-2 py-0.5 rounded text-[11px] font-medium bg-sky-600 hover:bg-sky-500 text-white flex items-center gap-1 whitespace-nowrap"
          >
            <LayoutTemplate className="w-3 h-3" />
            <span className="hidden xl:inline">Templates</span>
          </button>

          <button
            type="button"
            onClick={onOpenAi}
            title="AI Design Assistant"
            className="p-1 rounded text-sky-400 hover:bg-sky-500/15"
          >
            <Sparkles className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            title="Switch Dark / Light Theme"
            className="p-1 rounded text-[var(--vm-text-secondary)] hover:text-[var(--vm-text-primary)] hover:bg-[var(--vm-bg-elevated)]"
          >
            {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
          </button>

          {!isHomeView && (
            <button
              type="button"
              onClick={() => (onToggleRibbon ? onToggleRibbon() : onAction('dock:toggle-ribbon'))}
              title={ribbonCollapsed ? 'Expand Contextual Editing Bar' : 'Collapse Contextual Editing Bar'}
              aria-expanded={!ribbonCollapsed}
              className="p-1 rounded text-[var(--vm-text-secondary)] hover:text-sky-400 hover:bg-[var(--vm-bg-elevated)] transition-colors"
            >
              <ChevronUp
                className={`w-3.5 h-3.5 vm-spring-chevron ${
                  ribbonCollapsed ? 'rotate-180' : 'rotate-0'
                }`}
              />
            </button>
          )}

          <div className="hidden md:flex items-center gap-0.5 pl-1.5 border-l border-[var(--vm-border)]">
            <button
              type="button"
              title="Minimize Window"
              onClick={() => onAction('window:minimize')}
              className="p-1 rounded text-[var(--vm-text-secondary)] hover:bg-[var(--vm-bg-elevated)]"
            >
              <Minus className="w-3 h-3" />
            </button>
            <button
              type="button"
              title="Maximize / Restore"
              onClick={() => onAction('window:maximize')}
              className="p-1 rounded text-[var(--vm-text-secondary)] hover:bg-[var(--vm-bg-elevated)]"
            >
              <Square className="w-3 h-3" />
            </button>
            <button
              type="button"
              title="Close Document"
              onClick={() => onAction('file:close')}
              className="p-1 rounded text-[var(--vm-text-secondary)] hover:bg-rose-500/20 hover:text-rose-400"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        </div>
      </div>

      {/* Row 2: Classic Vector Studio Contextual Editing Bar (spring physics collapse/expand transition) */}
      {!isHomeView && (
        <div
          aria-hidden={ribbonCollapsed}
          className={`grid vm-spring-ribbon ${
            ribbonCollapsed ? 'grid-rows-[0fr] opacity-0 pointer-events-none' : 'grid-rows-[1fr] opacity-100'
          }`}
        >
          <div className="overflow-hidden">
            <div
              className={`h-9 px-2 bg-[var(--vm-bg-panel)] border-b border-[var(--vm-border)] flex items-center justify-between gap-1.5 overflow-x-auto text-xs vm-spring-ribbon-inner ${
                ribbonCollapsed ? '-translate-y-2 opacity-0' : 'translate-y-0 opacity-100'
              }`}
            >
              <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onToggleHomeView}
              title="Back to Start Screen"
              className="p-1 rounded hover:bg-[var(--vm-bg-elevated)] text-[var(--vm-text-secondary)]"
            >
              <Home className="w-3.5 h-3.5" />
            </button>

            <span className="text-[11px] font-medium text-[var(--vm-text-secondary)] whitespace-nowrap min-w-[68px]">
              {hasSelection ? `${selectedObjects.length} Selected` : activeTool === 'select' ? 'No Selection' : activeToolDef.name}
            </span>

            {/* Clipboard & Edit Actions */}
            <div className="flex items-center gap-0.5 border-l border-[var(--vm-border-subtle)] pl-1.5">
              <button
                type="button"
                disabled={!hasSelection}
                onClick={() => onAction('edit:cut')}
                title="Cut (Ctrl+X)"
                className="p-1 rounded hover:bg-[var(--vm-bg-elevated)] text-[var(--vm-text-secondary)] hover:text-[var(--vm-text-primary)] disabled:opacity-30"
              >
                <Scissors className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                disabled={!hasSelection}
                onClick={() => onAction('edit:copy')}
                title="Copy (Ctrl+C)"
                className="p-1 rounded hover:bg-[var(--vm-bg-elevated)] text-[var(--vm-text-secondary)] hover:text-[var(--vm-text-primary)] disabled:opacity-30"
              >
                <Copy className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onAction('edit:paste')}
                title="Paste (Ctrl+V)"
                className="p-1 rounded hover:bg-[var(--vm-bg-elevated)] text-[var(--vm-text-secondary)] hover:text-[var(--vm-text-primary)]"
              >
                <Clipboard className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                disabled={!hasSelection}
                onClick={() => onAction('edit:duplicate')}
                title="Duplicate (Ctrl+D)"
                className="p-1 rounded hover:bg-[var(--vm-bg-elevated)] text-[var(--vm-text-secondary)] hover:text-[var(--vm-text-primary)] disabled:opacity-30"
              >
                <CopyPlus className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                disabled={!hasSelection}
                onClick={() => onAction('edit:delete')}
                title="Delete (Del)"
                className="p-1 rounded hover:bg-rose-500/15 text-[var(--vm-text-secondary)] hover:text-rose-400 disabled:opacity-30"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Editable Transform Coordinates & Flip / Rotate */}
            {hasSelection && firstSel && (
              <div className="flex items-center gap-1 border-l border-[var(--vm-border-subtle)] pl-1.5">
                <label className="flex items-center gap-0.5 text-[10px] text-[var(--vm-text-muted)]">
                  <span>X</span>
                  <input
                    type="number"
                    value={Math.round(firstSel.x)}
                    onChange={(e) => onAction(`prop:x:${Number(e.target.value) || 0}`)}
                    className="w-12 px-1 py-0.5 rounded-xs bg-[var(--vm-bg-app)] border border-[var(--vm-border)] font-mono-tabular text-[11px] text-[var(--vm-text-primary)] text-center"
                    title="X Position"
                  />
                </label>
                <label className="flex items-center gap-0.5 text-[10px] text-[var(--vm-text-muted)]">
                  <span>Y</span>
                  <input
                    type="number"
                    value={Math.round(firstSel.y)}
                    onChange={(e) => onAction(`prop:y:${Number(e.target.value) || 0}`)}
                    className="w-12 px-1 py-0.5 rounded-xs bg-[var(--vm-bg-app)] border border-[var(--vm-border)] font-mono-tabular text-[11px] text-[var(--vm-text-primary)] text-center"
                    title="Y Position"
                  />
                </label>
                <label className="flex items-center gap-0.5 text-[10px] text-[var(--vm-text-muted)]">
                  <span>W</span>
                  <input
                    type="number"
                    min={1}
                    value={Math.round(firstSel.width)}
                    onChange={(e) => {
                      const nextW = Math.max(1, Number(e.target.value) || 1);
                      if (aspectLocked && firstSel.width > 0) {
                        const nextH = Math.max(1, Math.round((nextW / firstSel.width) * firstSel.height));
                        onAction(`prop:wh:${nextW}:${nextH}`);
                      } else {
                        onAction(`prop:w:${nextW}`);
                      }
                    }}
                    className="w-12 px-1 py-0.5 rounded-xs bg-[var(--vm-bg-app)] border border-[var(--vm-border)] font-mono-tabular text-[11px] text-[var(--vm-text-primary)] text-center"
                    title="Width"
                  />
                </label>
                <button
                  type="button"
                  onClick={() => setAspectLocked((v) => !v)}
                  title={aspectLocked ? 'Proportional Aspect Locked' : 'Unlock Aspect Ratio'}
                  className={`p-0.5 rounded ${aspectLocked ? 'text-sky-400 bg-sky-500/15' : 'text-[var(--vm-text-muted)] hover:text-[var(--vm-text-primary)]'}`}
                >
                  {aspectLocked ? <Link className="w-3 h-3" /> : <Unlink className="w-3 h-3" />}
                </button>
                <label className="flex items-center gap-0.5 text-[10px] text-[var(--vm-text-muted)]">
                  <span>H</span>
                  <input
                    type="number"
                    min={1}
                    value={Math.round(firstSel.height)}
                    onChange={(e) => {
                      const nextH = Math.max(1, Number(e.target.value) || 1);
                      if (aspectLocked && firstSel.height > 0) {
                        const nextW = Math.max(1, Math.round((nextH / firstSel.height) * firstSel.width));
                        onAction(`prop:wh:${nextW}:${nextH}`);
                      } else {
                        onAction(`prop:h:${nextH}`);
                      }
                    }}
                    className="w-12 px-1 py-0.5 rounded-xs bg-[var(--vm-bg-app)] border border-[var(--vm-border)] font-mono-tabular text-[11px] text-[var(--vm-text-primary)] text-center"
                    title="Height"
                  />
                </label>
                <label className="hidden xl:flex items-center gap-0.5 text-[10px] text-[var(--vm-text-muted)]">
                  <span>∠</span>
                  <input
                    type="number"
                    value={Math.round(firstSel.rotation || 0)}
                    onChange={(e) => onAction(`prop:rotation:${Number(e.target.value) || 0}`)}
                    className="w-11 px-1 py-0.5 rounded-xs bg-[var(--vm-bg-app)] border border-[var(--vm-border)] font-mono-tabular text-[11px] text-[var(--vm-text-primary)] text-center"
                    title="Rotation Angle (°)"
                  />
                </label>

                <button
                  type="button"
                  onClick={() => onAction('obj:flip-h')}
                  title="Flip Horizontal"
                  className="p-1 rounded hover:bg-[var(--vm-bg-elevated)] text-[var(--vm-text-secondary)] hover:text-[var(--vm-text-primary)]"
                >
                  <FlipHorizontal2 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onAction('obj:flip-v')}
                  title="Flip Vertical"
                  className="p-1 rounded hover:bg-[var(--vm-bg-elevated)] text-[var(--vm-text-secondary)] hover:text-[var(--vm-text-primary)]"
                >
                  <FlipVertical2 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onAction('obj:rotate-ccw')}
                  title="Rotate 90° Counter-Clockwise"
                  className="hidden lg:inline-flex p-1 rounded hover:bg-[var(--vm-bg-elevated)] text-[var(--vm-text-secondary)] hover:text-[var(--vm-text-primary)]"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onAction('obj:rotate-cw')}
                  title="Rotate 90° Clockwise"
                  className="p-1 rounded hover:bg-[var(--vm-bg-elevated)] text-[var(--vm-text-secondary)] hover:text-[var(--vm-text-primary)]"
                >
                  <RotateCw className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* Arrange, Group & Lock */}
            {hasSelection && (
              <div className="flex items-center gap-0.5 border-l border-[var(--vm-border-subtle)] pl-1.5">
                <button
                  type="button"
                  onClick={() => onAction('obj:front')}
                  title="Bring to Front (Ctrl+Shift+])"
                  className="p-1 rounded hover:bg-[var(--vm-bg-elevated)] text-[var(--vm-text-secondary)] hover:text-[var(--vm-text-primary)]"
                >
                  <BringToFront className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onAction('obj:back')}
                  title="Send to Back (Ctrl+Shift+[)"
                  className="p-1 rounded hover:bg-[var(--vm-bg-elevated)] text-[var(--vm-text-secondary)] hover:text-[var(--vm-text-primary)]"
                >
                  <SendToBack className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={!multiSelection}
                  onClick={() => onAction('obj:group')}
                  title="Group (Ctrl+G)"
                  className="p-1 rounded hover:bg-[var(--vm-bg-elevated)] text-[var(--vm-text-secondary)] hover:text-[var(--vm-text-primary)] disabled:opacity-30"
                >
                  <Group className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={!selectedObjects.some((o) => o.type === 'group' && Boolean(o.childrenIds?.length))}
                  onClick={() => onAction('obj:ungroup')}
                  title="Ungroup (Ctrl+Shift+G)"
                  className="p-1 rounded hover:bg-[var(--vm-bg-elevated)] text-[var(--vm-text-secondary)] hover:text-[var(--vm-text-primary)] disabled:opacity-30"
                >
                  <Ungroup className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onAction('obj:toggle-lock')}
                  title={firstSel?.locked ? 'Unlock Selection' : 'Lock Selection'}
                  className={`p-1 rounded hover:bg-[var(--vm-bg-elevated)] ${firstSel?.locked ? 'text-amber-400' : 'text-[var(--vm-text-secondary)] hover:text-[var(--vm-text-primary)]'}`}
                >
                  {firstSel?.locked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                </button>
              </div>
            )}

            <span className="h-4 w-px bg-[var(--vm-border-subtle)]" />

            {/* Fill Swatch Control */}
            <div className="flex items-center gap-1">
              <label className="relative w-6 h-5 rounded-xs border border-[var(--vm-border)] cursor-pointer overflow-hidden shadow-xs" title="Fill Color">
                <input
                  type="color"
                  value={currentFillHex}
                  onChange={(e) => {
                    const hex = e.target.value;
                    setToolOptions((p) => ({ ...p, defaultFill: hex, defaultFillNone: false }));
                    if (hasSelection) onAction(`prop:fill:${hex}`);
                  }}
                  className="opacity-0 w-full h-full cursor-pointer"
                />
                <span
                  className="absolute inset-0 pointer-events-none"
                  style={{
                    backgroundColor: (hasSelection ? firstSel?.fill.type === 'none' : toolOptions.defaultFillNone)
                      ? '#ffffff'
                      : currentFillHex,
                  }}
                >
                  {(hasSelection ? firstSel?.fill.type === 'none' : toolOptions.defaultFillNone) && (
                    <span className="block w-full h-0.5 bg-rose-500 -rotate-45 translate-y-2" />
                  )}
                </span>
              </label>
              <button
                type="button"
                title="No Fill"
                onClick={() => {
                  setToolOptions((p) => ({ ...p, defaultFillNone: true }));
                  if (hasSelection) onAction('prop:fill:none');
                }}
                className="p-0.5 rounded hover:bg-rose-500/15 text-[var(--vm-text-muted)] hover:text-rose-400"
              >
                <Ban className="w-3 h-3" />
              </button>
            </div>

            {/* Stroke Color, Weight, Profile & Cap */}
            <div className="flex items-center gap-1.5 border-l border-[var(--vm-border-subtle)] pl-2">
              <label className="relative w-6 h-5 rounded-xs border border-[var(--vm-border)] cursor-pointer overflow-hidden" title="Stroke Color">
                <input
                  type="color"
                  value={currentStrokeHex}
                  onChange={(e) => {
                    const hex = e.target.value;
                    setToolOptions((p) => ({ ...p, defaultStroke: hex, defaultStrokeNone: false }));
                    if (hasSelection) onAction(`prop:stroke:${hex}`);
                  }}
                  className="opacity-0 w-full h-full cursor-pointer"
                />
                <span
                  className="absolute inset-0 pointer-events-none flex items-center justify-center bg-[var(--vm-bg-app)]"
                  style={{ border: strokeIsNone ? '2px solid #94A3B8' : `3px solid ${currentStrokeHex}` }}
                >
                  {strokeIsNone && <span className="block w-full h-0.5 bg-rose-500 -rotate-45" />}
                </span>
              </label>
              <button
                type="button"
                title="No Stroke"
                onClick={() => {
                  setToolOptions((p) => ({ ...p, defaultStrokeNone: true }));
                  if (hasSelection) onAction('prop:stroke:none');
                }}
                className="p-0.5 rounded hover:bg-rose-500/15 text-[var(--vm-text-muted)] hover:text-rose-400"
              >
                <Ban className="w-3 h-3" />
              </button>
              <span className="text-[11px] text-[var(--vm-text-muted)]">Stroke:</span>
              <input
                type="number"
                min={0}
                max={64}
                step={0.5}
                value={currentStrokeWidth}
                onChange={(e) => {
                  const w = Math.max(0, Number(e.target.value) || 0);
                  setToolOptions((p) => ({ ...p, strokeWidth: w, defaultStrokeNone: w === 0 }));
                  if (hasSelection) onAction(`prop:strokeWidth:${w}`);
                }}
                className="w-12 px-1 py-0.5 rounded-xs bg-[var(--vm-bg-app)] border border-[var(--vm-border)] font-mono-tabular text-center text-[11px]"
                title="Stroke Weight (pt)"
              />
              <select
                aria-label="Quick Stroke Weight"
                title="Quick Stroke Weight (0.5pt – 16pt)"
                value={[0.5, 1, 2, 4, 8, 16].includes(currentStrokeWidth) ? String(currentStrokeWidth) : 'custom'}
                onChange={(e) => {
                  const w = Number(e.target.value);
                  if (!Number.isFinite(w)) return;
                  setToolOptions((p) => ({ ...p, strokeWidth: w, defaultStrokeNone: false }));
                  if (hasSelection) onAction(`prop:strokeWidth:${w}`);
                }}
                className="px-1 py-0.5 rounded-xs bg-[var(--vm-bg-app)] border border-[var(--vm-border)] font-mono-tabular text-[11px]"
              >
                {![0.5, 1, 2, 4, 8, 16].includes(currentStrokeWidth) && (
                  <option value="custom">{currentStrokeWidth}pt</option>
                )}
                <option value="0.5">0.5pt</option>
                <option value="1">1pt</option>
                <option value="2">2pt</option>
                <option value="4">4pt</option>
                <option value="8">8pt</option>
                <option value="16">16pt</option>
              </select>
              <select
                value={dashKind}
                onChange={(e) => onAction(`prop:dash:${e.target.value}`)}
                className="px-1.5 py-0.5 rounded-xs bg-[var(--vm-bg-app)] border border-[var(--vm-border)] text-[11px]"
                title="Line Dash Style"
              >
                <option value="uniform">Uniform</option>
                <option value="dashed">Dashed</option>
                <option value="dotted">Dotted</option>
                <option value="centerline">Centerline</option>
              </select>
              <select
                value={currentCap}
                onChange={(e) => onAction(`prop:cap:${e.target.value}`)}
                className="hidden lg:block px-1.5 py-0.5 rounded-xs bg-[var(--vm-bg-app)] border border-[var(--vm-border)] text-[11px]"
                title="Stroke Cap Style"
              >
                <option value="round">Round Cap</option>
                <option value="butt">Butt Cap</option>
                <option value="square">Square Cap</option>
              </select>
            </div>

            {/* Opacity & Blend Mode */}
            <label className="flex items-center gap-1 border-l border-[var(--vm-border-subtle)] pl-2 text-[var(--vm-text-muted)]">
              <span className="text-[11px]">Opacity:</span>
              <input
                type="number"
                min={0}
                max={100}
                value={currentOpacity}
                onChange={(e) => {
                  const pct = Math.max(0, Math.min(100, Number(e.target.value) || 0));
                  setToolOptions((p) => ({ ...p, defaultOpacity: Number((pct / 100).toFixed(2)) }));
                  if (hasSelection) onAction(`prop:opacity:${pct}`);
                }}
                className="w-11 px-1 py-0.5 rounded-xs bg-[var(--vm-bg-app)] border border-[var(--vm-border)] font-mono-tabular text-[var(--vm-text-primary)] text-center text-[11px]"
              />
              <span className="text-[10px]">%</span>
            </label>

            {hasSelection && firstSel && (
              <select
                value={firstSel.blendMode}
                onChange={(e) => onAction(`prop:blendMode:${e.target.value as BlendModeType}`)}
                title="Blend Mode"
                className="hidden lg:block px-1.5 py-0.5 rounded-xs bg-[var(--vm-bg-app)] border border-[var(--vm-border)] text-[11px]"
              >
                <option value="normal">Normal</option>
                <option value="multiply">Multiply</option>
                <option value="screen">Screen</option>
                <option value="overlay">Overlay</option>
                <option value="darken">Darken</option>
                <option value="lighten">Lighten</option>
              </select>
            )}

            {/* Quick Graphic Style Preset Dropdown */}
            <label className="hidden md:flex items-center gap-1 border-l border-[var(--vm-border-subtle)] pl-2 text-[var(--vm-text-muted)]">
              <span className="text-[11px]">Style:</span>
              <select
                value=""
                onChange={(e) => {
                  if (e.target.value) onAction(`prop:stylePreset:${e.target.value}`);
                }}
                className="px-1.5 py-0.5 rounded-xs bg-[var(--vm-bg-app)] border border-[var(--vm-border)] text-[11px] text-[var(--vm-text-primary)] max-w-[110px]"
                title="Apply Graphic Style Preset"
              >
                <option value="">Default...</option>
                {OBJECT_STYLE_PRESETS.map((sp) => (
                  <option key={sp.id} value={sp.id}>
                    {sp.name}
                  </option>
                ))}
              </select>
            </label>

            {/* Quick Alignment Bar */}
            {hasSelection && (
              <div className="hidden xl:flex items-center gap-0.5 border-l border-[var(--vm-border-subtle)] pl-1.5">
                <button type="button" onClick={() => onAction('obj:align-left')} title="Align Left" className="p-1 rounded hover:bg-[var(--vm-bg-elevated)] text-[var(--vm-text-secondary)]">
                  <AlignStartVertical className="w-3.5 h-3.5" />
                </button>
                <button type="button" onClick={() => onAction('obj:align-center')} title="Align Center" className="p-1 rounded hover:bg-[var(--vm-bg-elevated)] text-[var(--vm-text-secondary)]">
                  <AlignCenterVertical className="w-3.5 h-3.5" />
                </button>
                <button type="button" onClick={() => onAction('obj:align-right')} title="Align Right" className="p-1 rounded hover:bg-[var(--vm-bg-elevated)] text-[var(--vm-text-secondary)]">
                  <AlignEndVertical className="w-3.5 h-3.5" />
                </button>
                <button type="button" onClick={() => onAction('obj:align-top')} title="Align Top" className="p-1 rounded hover:bg-[var(--vm-bg-elevated)] text-[var(--vm-text-secondary)]">
                  <AlignStartHorizontal className="w-3.5 h-3.5" />
                </button>
                <button type="button" onClick={() => onAction('obj:align-middle')} title="Align Middle" className="p-1 rounded hover:bg-[var(--vm-bg-elevated)] text-[var(--vm-text-secondary)]">
                  <AlignCenterHorizontal className="w-3.5 h-3.5" />
                </button>
                <button type="button" onClick={() => onAction('obj:align-bottom')} title="Align Bottom" className="p-1 rounded hover:bg-[var(--vm-bg-elevated)] text-[var(--vm-text-secondary)]">
                  <AlignEndHorizontal className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* Quick Boolean Pathfinder Bar (when 2+ shapes selected) */}
            {multiSelection && (
              <div className="hidden lg:flex items-center gap-0.5 border-l border-[var(--vm-border-subtle)] pl-1.5">
                <button type="button" onClick={() => onAction('pathfinder:unite')} title="Pathfinder: Unite" className="p-1 rounded hover:bg-sky-500/15 text-sky-400">
                  <Combine className="w-3.5 h-3.5" />
                </button>
                <button type="button" onClick={() => onAction('pathfinder:minus-front')} title="Pathfinder: Minus Front" className="p-1 rounded hover:bg-[var(--vm-bg-elevated)] text-[var(--vm-text-secondary)]">
                  <SquaresSubtract className="w-3.5 h-3.5" />
                </button>
                <button type="button" onClick={() => onAction('pathfinder:intersect')} title="Pathfinder: Intersect" className="p-1 rounded hover:bg-[var(--vm-bg-elevated)] text-[var(--vm-text-secondary)]">
                  <SquaresIntersect className="w-3.5 h-3.5" />
                </button>
                <button type="button" onClick={() => onAction('pathfinder:exclude')} title="Pathfinder: Exclude" className="p-1 rounded hover:bg-[var(--vm-bg-elevated)] text-[var(--vm-text-secondary)]">
                  <SquaresExclude className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* Tool-specific contextual controls */}
            {(activeTool === 'polygon' || activeTool === 'star') && (
              <label className="flex items-center gap-1 text-[var(--vm-text-secondary)]">
                <span>{activeTool === 'polygon' ? 'Sides:' : 'Points:'}</span>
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
                  className="w-11 px-1 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] font-mono-tabular"
                />
              </label>
            )}

            {activeTool === 'rounded-rect' && (
              <label className="flex items-center gap-1 text-[var(--vm-text-secondary)]">
                <span>Radius:</span>
                <input
                  type="number"
                  min={0}
                  max={200}
                  value={toolOptions.cornerRadius}
                  onChange={(e) => setToolOptions((p) => ({ ...p, cornerRadius: Math.max(0, Number(e.target.value) || 0) }))}
                  className="w-12 px-1 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] font-mono-tabular"
                />
              </label>
            )}

            {(activeTool === 'paintbrush' || activeTool === 'blob-brush' || activeTool === 'pencil') && (
              <label className="flex items-center gap-1 text-[var(--vm-text-secondary)]">
                <span>Brush:</span>
                <input
                  type="number"
                  min={1}
                  max={64}
                  value={toolOptions.brushSize}
                  onChange={(e) => setToolOptions((p) => ({ ...p, brushSize: Math.max(1, Number(e.target.value) || 4) }))}
                  className="w-12 px-1 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] font-mono-tabular"
                />
              </label>
            )}

            {activeTool === 'preset-shape' && (
              <div className="flex items-center gap-1.5 border-l border-[var(--vm-border)] pl-2">
                <span className="text-[11px] text-[var(--vm-text-muted)] whitespace-nowrap">Preset Shape:</span>
                {(() => {
                  const selPreset =
                    SHAPE_LIBRARY.find((s) => s.id === toolOptions.selectedShapePresetId) ?? SHAPE_LIBRARY[0];
                  return (
                    <svg viewBox={`0 0 ${selPreset.viewBoxW} ${selPreset.viewBoxH}`} className="w-5 h-5 shrink-0">
                      <path
                        d={selPreset.d}
                        fill={selPreset.fill === 'none' ? 'none' : '#38BDF8'}
                        stroke={selPreset.stroke ?? '#94A3B8'}
                        strokeWidth={5}
                      />
                    </svg>
                  );
                })()}
                <select
                  value={toolOptions.selectedShapePresetId}
                  onChange={(e) => setToolOptions((p) => ({ ...p, selectedShapePresetId: e.target.value }))}
                  className="px-1.5 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] text-[11px] max-w-[165px]"
                >
                  {SHAPE_LIBRARY.map((sh) => (
                    <option key={sh.id} value={sh.id}>
                      {sh.category}: {sh.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {activeTool === 'corner-radius' && (
              <div className="flex items-center gap-1 border-l border-[var(--vm-border)] pl-2">
                <span className="text-[11px] text-amber-300 whitespace-nowrap">Corner Presets:</span>
                {CORNER_RADIUS_PRESETS.map((cp) => (
                  <button
                    key={cp.value}
                    type="button"
                    onClick={() => {
                      setToolOptions((p) => ({ ...p, cornerRadius: cp.value }));
                      if (hasSelection) onRoundSelectionCorners?.(cp.value);
                    }}
                    className="px-1.5 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] hover:border-amber-400 text-[10px] font-mono-tabular whitespace-nowrap"
                  >
                    {cp.label}
                  </button>
                ))}
              </div>
            )}

            {activeTool === 'smooth' && (
              <div className="flex items-center gap-1 border-l border-[var(--vm-border)] pl-2">
                <span className="text-[11px] text-emerald-300 whitespace-nowrap">Smoothness:</span>
                {SMOOTH_TENSION_PRESETS.map((sp) => (
                  <button
                    key={sp.label}
                    type="button"
                    onClick={() => {
                      setToolOptions((p) => ({ ...p, smoothTension: sp.tension }));
                      if (hasSelection) onSmoothSelection?.(sp.tension);
                    }}
                    className={`px-1.5 py-0.5 rounded border text-[10px] whitespace-nowrap ${
                      Math.abs(toolOptions.smoothTension - sp.tension) < 0.02
                        ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                        : 'bg-[var(--vm-bg-app)] border-[var(--vm-border)]'
                    }`}
                  >
                    {sp.label}
                  </button>
                ))}
              </div>
            )}

            {activeTool === 'callout' && (
              <label className="flex items-center gap-1 border-l border-[var(--vm-border)] pl-2 text-[var(--vm-text-secondary)]">
                <span>Arrowhead:</span>
                <select
                  value={toolOptions.calloutArrowStyle}
                  onChange={(e) => setToolOptions((p) => ({ ...p, calloutArrowStyle: e.target.value as ArrowHeadType }))}
                  className="px-1.5 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] text-[11px]"
                >
                  <option value="arrow">Sharp Arrow</option>
                  <option value="circle">Circle Dot</option>
                  <option value="diamond">Diamond</option>
                  <option value="none">Plain Line</option>
                </select>
              </label>
            )}

            {activeTool === 'repeat-grid' && (
              <div className="flex items-center gap-1 border-l border-[var(--vm-border)] pl-2">
                <span className="text-[11px] text-[var(--vm-text-muted)]">Rows</span>
                <input
                  type="number"
                  min={1}
                  max={8}
                  value={toolOptions.repeatRows}
                  onChange={(e) => setToolOptions((p) => ({ ...p, repeatRows: Math.max(1, Math.min(8, Number(e.target.value) || 2)) }))}
                  className="w-10 px-1 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] font-mono-tabular text-center"
                />
                <span className="text-[11px] text-[var(--vm-text-muted)]">Cols</span>
                <input
                  type="number"
                  min={1}
                  max={8}
                  value={toolOptions.repeatCols}
                  onChange={(e) => setToolOptions((p) => ({ ...p, repeatCols: Math.max(1, Math.min(8, Number(e.target.value) || 3)) }))}
                  className="w-10 px-1 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] font-mono-tabular text-center"
                />
                <span className="text-[11px] text-[var(--vm-text-muted)]">Gap</span>
                <input
                  type="number"
                  min={0}
                  max={200}
                  value={toolOptions.repeatGap}
                  onChange={(e) => setToolOptions((p) => ({ ...p, repeatGap: Math.max(0, Number(e.target.value) || 0) }))}
                  className="w-12 px-1 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] font-mono-tabular text-center"
                />
                <button
                  type="button"
                  disabled={!hasSelection}
                  onClick={() => onApplyRepeatGrid?.(toolOptions.repeatRows, toolOptions.repeatCols, toolOptions.repeatGap)}
                  className="px-2 py-0.5 rounded bg-sky-600 hover:bg-sky-500 text-white disabled:opacity-40 whitespace-nowrap"
                >
                  Stamp Grid
                </button>
                <button
                  type="button"
                  disabled={!hasSelection}
                  onClick={() => onApplyRepeatGrid?.(1, 1, toolOptions.repeatGap, 6)}
                  className="px-1.5 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] hover:border-sky-400 disabled:opacity-40 whitespace-nowrap"
                >
                  Radial 6×
                </button>
                <button
                  type="button"
                  disabled={!hasSelection}
                  onClick={() => onApplyRepeatGrid?.(1, 1, toolOptions.repeatGap, 8)}
                  className="px-1.5 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] hover:border-sky-400 disabled:opacity-40 whitespace-nowrap"
                >
                  Radial 8×
                </button>
              </div>
            )}

            {activeTool === 'perspective-grid' && (
              <div className="flex items-center gap-1 border-l border-[var(--vm-border)] pl-2">
                <span className="text-[11px] text-purple-300 whitespace-nowrap">Perspective:</span>
                <select
                  value={view.perspective?.mode ?? 'off'}
                  onChange={(e) =>
                    setView((v) => ({
                      ...v,
                      perspective: { ...(v.perspective ?? DEFAULT_PERSPECTIVE_SETTINGS), mode: e.target.value as PerspectiveMode },
                    }))
                  }
                  className="px-1.5 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] text-[11px]"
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
                  className="px-1.5 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] text-[11px]"
                >
                  <option value="left">Left Plane</option>
                  <option value="right">Right Plane</option>
                  <option value="horizontal">Floor Plane</option>
                  <option value="free">Free</option>
                </select>
                <select
                  value=""
                  onChange={(e) => {
                    const p = PERSPECTIVE_PRESETS.find((item) => item.id === e.target.value);
                    if (p) setView((v) => ({ ...v, perspective: { ...p.settings } }));
                  }}
                  className="px-1.5 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] text-[11px]"
                >
                  <option value="" disabled>
                    Grid Presets...
                  </option>
                  {PERSPECTIVE_PRESETS.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {firstSel?.type === 'text' && (
              <div className="flex items-center gap-1 border-l border-[var(--vm-border)] pl-2">
                <select
                  value={firstSel.fontFamily ?? 'Plus Jakarta Sans'}
                  onChange={(e) => onAction(`prop:fontFamily:${e.target.value}`)}
                  className="px-1.5 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] text-[11px] max-w-[125px]"
                >
                  {AVAILABLE_FONTS.map((f) => (
                    <option key={f} value={f}>{f}</option>
                  ))}
                </select>
                <input
                  type="number"
                  min={6}
                  max={400}
                  value={firstSel.fontSize ?? 24}
                  onChange={(e) => onAction(`prop:fontSize:${Math.max(6, Number(e.target.value) || 24)}`)}
                  className="w-12 px-1 py-0.5 rounded bg-[var(--vm-bg-app)] border border-[var(--vm-border)] font-mono-tabular text-center"
                />
                <button
                  type="button"
                  onClick={() => onAction('type:bold')}
                  title="Bold"
                  className={`p-1 rounded ${Number(firstSel.fontWeight ?? 400) >= 700 ? 'bg-sky-500/20 text-sky-400' : 'hover:bg-[var(--vm-bg-elevated)] text-[var(--vm-text-secondary)]'}`}
                >
                  <Bold className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onAction('type:align-left')}
                  title="Align Text Left"
                  className={`p-1 rounded ${(firstSel.textAlign ?? 'left') === 'left' ? 'bg-sky-500/20 text-sky-400' : 'hover:bg-[var(--vm-bg-elevated)] text-[var(--vm-text-secondary)]'}`}
                >
                  <AlignLeft className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onAction('type:align-center')}
                  title="Align Text Center"
                  className={`p-1 rounded ${firstSel.textAlign === 'center' ? 'bg-sky-500/20 text-sky-400' : 'hover:bg-[var(--vm-bg-elevated)] text-[var(--vm-text-secondary)]'}`}
                >
                  <AlignCenter className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onAction('type:align-right')}
                  title="Align Text Right"
                  className={`p-1 rounded ${firstSel.textAlign === 'right' ? 'bg-sky-500/20 text-sky-400' : 'hover:bg-[var(--vm-bg-elevated)] text-[var(--vm-text-secondary)]'}`}
                >
                  <AlignRight className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onAction('obj:expand')}
                  title="Convert Text to Editable Outlines"
                  className="px-1.5 py-0.5 rounded-xs bg-[var(--vm-bg-app)] border border-[var(--vm-border)] hover:border-sky-400 text-[10px] whitespace-nowrap"
                >
                  Outlines
                </button>
              </div>
            )}
          </div>

          {/* Right side: Quick Document Setup + Preferences buttons */}
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => onAction('file:doc-setup')}
              className="px-2.5 py-0.5 rounded-xs bg-[var(--vm-bg-elevated)] hover:border-sky-500 border border-[var(--vm-border-subtle)] text-[11px] font-medium whitespace-nowrap shrink-0"
            >
              Document Setup
            </button>
            <button
              type="button"
              onClick={() => onAction('edit:preferences')}
              className="px-2.5 py-0.5 rounded-xs bg-[var(--vm-bg-elevated)] hover:border-sky-500 border border-[var(--vm-border-subtle)] text-[11px] font-medium whitespace-nowrap shrink-0"
            >
              Preferences
            </button>
            </div>
          </div>
        </div>
      </div>
      )}
    </div>
  );
};
