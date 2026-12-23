import { EditingMode, PanelId, ProjectSummary, ToolId, VectorDocument, VectorObject, ViewSettings } from './types';

export type MenuId =
  | 'File'
  | 'Edit'
  | 'Object'
  | 'Type'
  | 'Select'
  | 'Effect'
  | 'View'
  | 'Window'
  | 'Help';

export type SelectionRequirement =
  | false
  | 'any'
  | 'multiple'
  | 'three-plus'
  | 'text'
  | 'text-multi'
  | 'expandable'
  | 'group'
  | 'path'
  | 'symbol'
  | 'blend'
  | 'repeat'
  | 'clip-or-compound';

export interface EditingModeMeta {
  id: EditingMode;
  label: string;
  shortLabel: string;
  accentClass: string;
  description: string;
  recommendedPanels: PanelId[];
}

export const EDITING_MODES: EditingModeMeta[] = [
  {
    id: 'vector',
    label: 'Vector',
    shortLabel: 'Vector',
    accentClass: 'text-sky-400 bg-sky-500/15 border-sky-500/40',
    description: 'Full Bezier path, Shape Builder, Pathfinder, appearance stack, and symbol editing.',
    recommendedPanels: ['properties', 'layers', 'pathfinder', 'appearance'],
  },
  {
    id: 'text',
    label: 'Text / Typography',
    shortLabel: 'Type',
    accentClass: 'text-amber-400 bg-amber-500/15 border-amber-500/40',
    description: 'English & Bangla typography, character/paragraph formatting, threading, and outlining.',
    recommendedPanels: ['character', 'paragraph', 'properties', 'layers'],
  },
  {
    id: 'pixel_trace',
    label: 'Pixel & Trace',
    shortLabel: 'Trace',
    accentClass: 'text-emerald-400 bg-emerald-500/15 border-emerald-500/40',
    description: 'Pixel preview, snap-to-pixel alignment, raster image tracing, and raster effects.',
    recommendedPanels: ['properties', 'layers', 'appearance', 'links'],
  },
  {
    id: 'layout',
    label: 'Layout & Artboards',
    shortLabel: 'Layout',
    accentClass: 'text-violet-400 bg-violet-500/15 border-violet-500/40',
    description: 'Multi-artboard publishing, alignment, distribution, guides, grids, and print prep.',
    recommendedPanels: ['artboards', 'align', 'transform', 'layers'],
  },
  {
    id: 'export_prep',
    label: 'Export & Prepress',
    shortLabel: 'Export',
    accentClass: 'text-rose-400 bg-rose-500/15 border-rose-500/40',
    description: 'Multi-format asset export, CMYK/overprint proofing, preflight checks, and print tiling.',
    recommendedPanels: ['export', 'assets', 'doc-info', 'swatches'],
  },
];

export const ALL_EDITING_MODES: EditingMode[] = ['vector', 'text', 'pixel_trace', 'layout', 'export_prep'];

export interface MenuItemSchema {
  id: string;
  label: string;
  shortcut?: string;
  allowedModes?: EditingMode[];
  highlightModes?: EditingMode[];
  requiresSelection?: SelectionRequirement;
  requiresUndo?: boolean;
  requiresRedo?: boolean;
  requiresGuides?: boolean;
  requiresLastSelection?: boolean;
  requiresOpenTabs?: boolean;
  divider?: boolean;
  children?: MenuItemSchema[];
  panelId?: PanelId;
  dynamicKind?: 'open-recent' | 'custom-workspaces';
}

export interface MenuDefinition {
  id: MenuId;
  label: string;
  highlightModes?: EditingMode[];
  items: MenuItemSchema[];
}

export interface MenuEvaluationContext {
  activeMode: EditingMode;
  doc: VectorDocument;
  selectedObjects: VectorObject[];
  canUndo: boolean;
  canRedo: boolean;
  hasLastSelection: boolean;
  openPanels: PanelId[];
  view: ViewSettings;
  toolsCollapsed: boolean;
  panelsCollapsed: boolean;
  ribbonCollapsed: boolean;
  panelDockSide: 'left' | 'right';
  panelFloating: boolean;
  openTabsCount: number;
  recentProjects?: ProjectSummary[];
  customWorkspaces?: Array<{ id: string; name: string }>;
}

export interface EvaluatedMenuState {
  disabled: boolean;
  checked: boolean;
  highlighted: boolean;
  modeDimmed: boolean;
  reason?: string;
}

const VECTOR_LAYOUT: EditingMode[] = ['vector', 'layout'];
const VECTOR_TEXT_LAYOUT: EditingMode[] = ['vector', 'text', 'layout'];

/**
 * Single Source of Truth JSON-style schema registry for Vector Master's 9 Adobe Illustrator menus.
 * Menus remain visible across all Editing Modes while dynamically enabling, disabling, and highlighting items.
 */
export const MENU_REGISTRY: MenuDefinition[] = [
  {
    id: 'File',
    label: 'File',
    highlightModes: ['export_prep'],
    items: [
      { id: 'file:home', label: 'Home / Start Screen' },
      { id: 'file:new', label: 'New...', shortcut: 'Ctrl+N' },
      { id: 'file:templates', label: 'New from Template...', highlightModes: ['layout'] },
      { id: 'file:open', label: 'Open...', shortcut: 'Ctrl+O' },
      {
        id: 'file:recent-group',
        label: 'Open Recent',
        dynamicKind: 'open-recent',
        divider: true,
        children: [{ id: 'file:recent', label: 'Browse All Projects...' }],
      },
      { id: 'file:close', label: 'Close', shortcut: 'Ctrl+W' },
      { id: 'file:close-all', label: 'Close All', requiresOpenTabs: true, divider: true },
      { id: 'file:save', label: 'Save', shortcut: 'Ctrl+S' },
      { id: 'file:save-as', label: 'Save As...', shortcut: 'Ctrl+Shift+S' },
      { id: 'file:save-vm', label: 'Save .vm Package...', highlightModes: ['vector', 'export_prep'] },
      { id: 'file:save-copy', label: 'Save a Copy...', divider: true },
      {
        id: 'file:export-group',
        label: 'Export',
        highlightModes: ['export_prep'],
        children: [
          { id: 'file:export', label: 'Export As...', shortcut: 'Ctrl+E', highlightModes: ['export_prep'] },
          { id: 'file:export-screens', label: 'Export for Screens...', highlightModes: ['export_prep'] },
          { id: 'file:export-vmpack', label: 'Export .vmpack Archive...', highlightModes: ['export_prep'] },
          { id: 'file:print', label: 'Export Print Sheet / PDF...', shortcut: 'Ctrl+P', highlightModes: ['export_prep'] },
        ],
      },
      { id: 'file:place', label: 'Place... (Image / SVG / Vector)', highlightModes: ['pixel_trace', 'layout'], divider: true },
      { id: 'file:doc-setup', label: 'Document Setup...', shortcut: 'Alt+Ctrl+P', highlightModes: ['layout', 'export_prep'] },
      { id: 'file:toggle-color-mode', label: 'Document Color Mode (RGB / CMYK)', highlightModes: ['export_prep'] },
      { id: 'file:print', label: 'Print...', shortcut: 'Ctrl+P', divider: true },
      { id: 'file:exit', label: 'Exit Application' },
    ],
  },
  {
    id: 'Edit',
    label: 'Edit',
    items: [
      { id: 'edit:undo', label: 'Undo', shortcut: 'Ctrl+Z', requiresUndo: true },
      { id: 'edit:redo', label: 'Redo', shortcut: 'Ctrl+Shift+Z', requiresRedo: true, divider: true },
      { id: 'edit:cut', label: 'Cut', shortcut: 'Ctrl+X', requiresSelection: 'any' },
      { id: 'edit:copy', label: 'Copy', shortcut: 'Ctrl+C', requiresSelection: 'any' },
      { id: 'edit:paste', label: 'Paste', shortcut: 'Ctrl+V' },
      { id: 'edit:paste-in-place', label: 'Paste in Place', shortcut: 'Ctrl+Shift+V' },
      { id: 'edit:paste-in-back', label: 'Paste in Back', shortcut: 'Ctrl+B' },
      { id: 'edit:duplicate', label: 'Duplicate', shortcut: 'Ctrl+D', requiresSelection: 'any' },
      { id: 'edit:duplicate-in-place', label: 'Duplicate in Place', requiresSelection: 'any', divider: true },
      { id: 'edit:delete', label: 'Clear / Delete', shortcut: 'Delete', requiresSelection: 'any' },
      { id: 'edit:clear-layer', label: 'Clear Unlocked on Active Layer', divider: true },
      { id: 'edit:find-replace', label: 'Find and Replace...', highlightModes: ['text', 'layout'] },
      { id: 'edit:recolor', label: 'Recolor Artwork...', allowedModes: VECTOR_TEXT_LAYOUT, highlightModes: ['vector'] },
      { id: 'edit:color-settings', label: 'Color Settings...', shortcut: 'Shift+Ctrl+K', highlightModes: ['export_prep'] },
      { id: 'help:shortcuts', label: 'Keyboard Shortcuts...', shortcut: 'Alt+Shift+Ctrl+K' },
      {
        id: 'edit:prefs-group',
        label: 'Preferences',
        children: [
          { id: 'edit:prefs:general', label: 'General...' },
          { id: 'edit:prefs:selection', label: 'Selection & Anchor Display...' },
          { id: 'edit:prefs:type', label: 'Type...' },
          { id: 'edit:prefs:units', label: 'Units...' },
          { id: 'edit:prefs:guides', label: 'Guides & Grid...' },
          { id: 'edit:prefs:plugins', label: 'Plugins & Scratch Disks...' },
        ],
      },
    ],
  },
  {
    id: 'Object',
    label: 'Object',
    highlightModes: ['vector', 'layout'],
    items: [
      {
        id: 'obj:transform-group',
        label: 'Transform',
        allowedModes: VECTOR_TEXT_LAYOUT,
        children: [
          { id: 'tool:dialog:transform:move', label: 'Move...', shortcut: 'Ctrl+Shift+M', requiresSelection: 'any' },
          { id: 'tool:dialog:transform:rotate', label: 'Rotate...', requiresSelection: 'any' },
          { id: 'tool:dialog:transform:reflect', label: 'Reflect...', requiresSelection: 'any' },
          { id: 'tool:dialog:transform:scale', label: 'Scale...', requiresSelection: 'any', divider: true },
          { id: 'edit:duplicate', label: 'Transform Again', shortcut: 'Ctrl+D', requiresSelection: 'any', divider: true },
          { id: 'obj:rotate-cw', label: 'Rotate 90° CW', requiresSelection: 'any' },
          { id: 'obj:rotate-ccw', label: 'Rotate 90° CCW', requiresSelection: 'any' },
          { id: 'obj:flip-h', label: 'Flip Horizontal', requiresSelection: 'any' },
          { id: 'obj:flip-v', label: 'Flip Vertical', requiresSelection: 'any' },
        ],
      },
      {
        id: 'obj:arrange-group',
        label: 'Arrange',
        children: [
          { id: 'obj:front', label: 'Bring to Front', shortcut: 'Ctrl+Shift+]', requiresSelection: 'any' },
          { id: 'obj:forward', label: 'Bring Forward', requiresSelection: 'any' },
          { id: 'obj:backward', label: 'Send Backward', requiresSelection: 'any' },
          { id: 'obj:back', label: 'Send to Back', shortcut: 'Ctrl+Shift+[', requiresSelection: 'any' },
        ],
      },
      {
        id: 'obj:align-group',
        label: 'Align & Distribute',
        highlightModes: ['layout'],
        children: [
          { id: 'obj:align-left', label: 'Align Left', requiresSelection: 'any' },
          { id: 'obj:align-center', label: 'Align Center to Artboard', requiresSelection: 'any' },
          { id: 'obj:align-right', label: 'Align Right', requiresSelection: 'any' },
          { id: 'obj:align-top', label: 'Align Top', requiresSelection: 'any' },
          { id: 'obj:align-middle', label: 'Align Middle', requiresSelection: 'any' },
          { id: 'obj:align-bottom', label: 'Align Bottom', requiresSelection: 'any', divider: true },
          { id: 'obj:dist-h', label: 'Distribute Horizontally', requiresSelection: 'three-plus' },
          { id: 'obj:dist-v', label: 'Distribute Vertically', requiresSelection: 'three-plus' },
        ],
      },
      { id: 'obj:group', label: 'Group', shortcut: 'Ctrl+G', requiresSelection: 'multiple' },
      { id: 'obj:ungroup', label: 'Ungroup', shortcut: 'Ctrl+Shift+G', requiresSelection: 'group', divider: true },
      {
        id: 'obj:lock-group',
        label: 'Lock',
        children: [
          { id: 'obj:toggle-lock', label: 'Lock / Unlock Selection', requiresSelection: 'any' },
          { id: 'obj:lock-above', label: 'All Artwork Above', requiresSelection: 'any' },
          { id: 'obj:unlock-all', label: 'Unlock All' },
        ],
      },
      {
        id: 'obj:hide-group',
        label: 'Hide',
        divider: true,
        children: [
          { id: 'obj:hide', label: 'Selection', requiresSelection: 'any' },
          { id: 'obj:show-all', label: 'Show All' },
        ],
      },
      {
        id: 'obj:path-group',
        label: 'Path',
        allowedModes: VECTOR_LAYOUT,
        highlightModes: ['vector'],
        children: [
          { id: 'obj:join', label: 'Join', shortcut: 'Ctrl+J', requiresSelection: 'multiple' },
          { id: 'obj:average', label: 'Average Anchors', shortcut: 'Ctrl+Alt+J', requiresSelection: 'any' },
          { id: 'obj:split-grid', label: 'Split Into Grid (2×2)', requiresSelection: 'any' },
          { id: 'obj:add-anchors', label: 'Add Anchor Points', requiresSelection: 'any', divider: true },
          { id: 'obj:offset-pos', label: 'Offset Path (+8px)', allowedModes: VECTOR_LAYOUT, requiresSelection: 'any' },
          { id: 'obj:offset-neg', label: 'Offset Path (-8px)', allowedModes: VECTOR_LAYOUT, requiresSelection: 'any' },
          { id: 'obj:simplify', label: 'Simplify...', allowedModes: VECTOR_LAYOUT, requiresSelection: 'any' },
          { id: 'obj:outline-stroke', label: 'Outline Stroke', allowedModes: VECTOR_LAYOUT, requiresSelection: 'any' },
          { id: 'obj:round-12', label: 'Round Corners (12px)', allowedModes: VECTOR_LAYOUT, requiresSelection: 'any' },
          { id: 'obj:smooth', label: 'Smooth Path Anchors', allowedModes: VECTOR_LAYOUT, requiresSelection: 'any', divider: true },
          { id: 'obj:cleanup', label: 'Clean Up Stray Paths' },
        ],
      },
      {
        id: 'obj:compound-group',
        label: 'Compound Path',
        allowedModes: VECTOR_LAYOUT,
        children: [
          { id: 'obj:compound', label: 'Make', requiresSelection: 'multiple' },
          { id: 'obj:release-compound', label: 'Release', requiresSelection: 'clip-or-compound' },
        ],
      },
      {
        id: 'obj:clip-group',
        label: 'Clipping Mask',
        allowedModes: VECTOR_LAYOUT,
        divider: true,
        children: [
          { id: 'obj:clip', label: 'Make', requiresSelection: 'multiple' },
          { id: 'obj:release-compound', label: 'Release', requiresSelection: 'clip-or-compound' },
        ],
      },
      { id: 'obj:expand', label: 'Expand...', allowedModes: VECTOR_TEXT_LAYOUT, requiresSelection: 'any' },
      { id: 'obj:expand-appearance', label: 'Expand Appearance', allowedModes: VECTOR_TEXT_LAYOUT, requiresSelection: 'any', divider: true },
      {
        id: 'obj:pattern-repeat-group',
        label: 'Live Repeat & Pattern',
        allowedModes: VECTOR_LAYOUT,
        children: [
          { id: 'obj:repeat-radial', label: 'Radial Repeat', requiresSelection: 'any' },
          { id: 'obj:repeat-mirror', label: 'Mirror Repeat', requiresSelection: 'any' },
          { id: 'obj:repeat-grid', label: 'Grid Repeat', requiresSelection: 'any' },
          { id: 'obj:repeat-expand', label: 'Expand Live Repeat', requiresSelection: 'repeat' },
          { id: 'obj:live-paint', label: 'Make Live Paint Group', requiresSelection: 'any' },
          { id: 'obj:intertwine', label: 'Intertwine Overlapping Paths', requiresSelection: 'multiple' },
        ],
      },
      {
        id: 'obj:blend-envelope-group',
        label: 'Blend & Envelope Distort',
        allowedModes: ['vector'],
        children: [
          { id: 'obj:blend-replace-spine', label: 'Blend: Replace Spine', requiresSelection: 'multiple' },
          { id: 'obj:blend-reverse', label: 'Blend: Reverse Front-to-Back', requiresSelection: 'blend' },
          { id: 'obj:envelope-arc', label: 'Envelope Distort: Arc', requiresSelection: 'any' },
          { id: 'obj:envelope-flag', label: 'Envelope Distort: Flag', requiresSelection: 'any' },
        ],
      },
      {
        id: 'obj:symbol-group',
        label: 'Symbols',
        allowedModes: VECTOR_LAYOUT,
        children: [
          { id: 'sym:create', label: 'Create Symbol from Selection', requiresSelection: 'any' },
          { id: 'sym:sync', label: 'Sync Symbol Instances', requiresSelection: 'symbol' },
          { id: 'sym:unlink', label: 'Break Symbol Link', requiresSelection: 'symbol' },
        ],
      },
      {
        id: 'obj:pathfinder-group',
        label: 'Pathfinder',
        allowedModes: ['vector'],
        highlightModes: ['vector'],
        children: [
          { id: 'pathfinder:unite', label: 'Unite', requiresSelection: 'multiple' },
          { id: 'pathfinder:minus-front', label: 'Minus Front', requiresSelection: 'multiple' },
          { id: 'pathfinder:intersect', label: 'Intersect', requiresSelection: 'multiple' },
          { id: 'pathfinder:exclude', label: 'Exclude', requiresSelection: 'multiple' },
        ],
      },
      { id: 'obj:knockout-group', label: 'Knockout Group', requiresSelection: 'any' },
      { id: 'obj:isolate-blending', label: 'Isolate Blending', requiresSelection: 'any' },
      { id: 'obj:create-guides', label: 'Create Guides from Selection', highlightModes: ['layout'], requiresSelection: 'any' },
    ],
  },
  {
    id: 'Type',
    label: 'Type',
    highlightModes: ['text'],
    items: [
      { id: 'type:create', label: 'Create Text Object', shortcut: 'T', highlightModes: ['text'] },
      { id: 'type:bangla', label: 'Insert Bangla Typography (বাংলা)', highlightModes: ['text'] },
      { id: 'type:on-path', label: 'Type on a Path', highlightModes: ['text'], divider: true },
      { id: 'panel:focus:character', label: 'Font (Character Panel)...', highlightModes: ['text'] },
      { id: 'panel:focus:paragraph', label: 'Paragraph Panel...', highlightModes: ['text'], divider: true },
      { id: 'type:bold', label: 'Toggle Bold (700 / 400)', allowedModes: ['text', 'vector', 'layout'], requiresSelection: 'text' },
      { id: 'type:size-up', label: 'Size: Increase (+4pt)', allowedModes: ['text', 'vector', 'layout'], requiresSelection: 'text' },
      { id: 'type:size-down', label: 'Size: Decrease (-4pt)', allowedModes: ['text', 'vector', 'layout'], requiresSelection: 'text' },
      { id: 'type:leading-up', label: 'Leading: Increase (+0.1)', allowedModes: ['text', 'vector', 'layout'], requiresSelection: 'text' },
      { id: 'type:leading-down', label: 'Leading: Decrease (-0.1)', allowedModes: ['text', 'vector', 'layout'], requiresSelection: 'text' },
      { id: 'type:tracking-up', label: 'Tracking: Loosen (+20)', allowedModes: ['text', 'vector', 'layout'], requiresSelection: 'text' },
      { id: 'type:tracking-down', label: 'Tracking: Tighten (-20)', allowedModes: ['text', 'vector', 'layout'], requiresSelection: 'text', divider: true },
      { id: 'type:align-left', label: 'Align Text Left', allowedModes: ['text', 'vector', 'layout'], requiresSelection: 'text' },
      { id: 'type:align-center', label: 'Align Text Center', allowedModes: ['text', 'vector', 'layout'], requiresSelection: 'text' },
      { id: 'type:align-right', label: 'Align Text Right', allowedModes: ['text', 'vector', 'layout'], requiresSelection: 'text', divider: true },
      { id: 'type:fit-headline', label: 'Fit Headline', allowedModes: ['text', 'layout'], requiresSelection: 'text', highlightModes: ['text'] },
      { id: 'type:area-options', label: 'Area Type Options...', allowedModes: ['text', 'layout'], requiresSelection: 'text', highlightModes: ['text'] },
      { id: 'type:thread', label: 'Threaded Text: Create', allowedModes: ['text', 'layout'], requiresSelection: 'text-multi', divider: true },
      {
        id: 'type:create-outlines',
        label: 'Create Outlines',
        shortcut: 'Shift+Ctrl+O',
        allowedModes: ['text', 'vector'],
        highlightModes: ['text', 'vector'],
        requiresSelection: 'text',
      },
    ],
  },
  {
    id: 'Select',
    label: 'Select',
    items: [
      { id: 'select:all', label: 'All', shortcut: 'Ctrl+A' },
      { id: 'select:artboard', label: 'All on Active Artboard', shortcut: 'Alt+Ctrl+A', highlightModes: ['layout'] },
      { id: 'select:none', label: 'Deselect', shortcut: 'Shift+Ctrl+A' },
      { id: 'select:reselect', label: 'Reselect', shortcut: 'Ctrl+6', requiresLastSelection: true },
      { id: 'select:inverse', label: 'Inverse', divider: true },
      {
        id: 'select:same-group',
        label: 'Same',
        children: [
          { id: 'select:same-appearance', label: 'Appearance', requiresSelection: 'any' },
          { id: 'select:same-fill', label: 'Fill Color', requiresSelection: 'any' },
          { id: 'select:same-stroke', label: 'Stroke Color', requiresSelection: 'any' },
          { id: 'select:same-weight', label: 'Stroke Weight', requiresSelection: 'any' },
          { id: 'select:same-opacity', label: 'Opacity', requiresSelection: 'any' },
          { id: 'select:same-blend', label: 'Blend Mode', requiresSelection: 'any' },
        ],
      },
      {
        id: 'select:object-group',
        label: 'Object',
        children: [
          { id: 'select:type-text', label: 'All Text Objects', highlightModes: ['text'] },
          { id: 'select:type-path', label: 'All Vector Paths', highlightModes: ['vector'] },
          { id: 'select:clipping-masks', label: 'Clipping Masks' },
        ],
      },
    ],
  },
  {
    id: 'Effect',
    label: 'Effect',
    highlightModes: ['pixel_trace'],
    items: [
      {
        id: 'fx:raster-settings',
        label: 'Document Raster Effects Settings...',
        highlightModes: ['pixel_trace', 'export_prep'],
        divider: true,
      },
      {
        id: 'fx:3d-group',
        label: '3D and Materials',
        allowedModes: ['vector', 'pixel_trace'],
        children: [
          { id: 'fx:3d-extrude', label: 'Extrude & Bevel...', requiresSelection: 'any' },
          { id: 'fx:3d-revolve', label: 'Revolve...', requiresSelection: 'any' },
          { id: 'fx:3d-inflate', label: 'Inflate...', requiresSelection: 'any' },
        ],
      },
      {
        id: 'fx:blur-group',
        label: 'Blur',
        highlightModes: ['pixel_trace'],
        children: [
          { id: 'fx:blur', label: 'Gaussian Blur (Toggle)', requiresSelection: 'any' },
          { id: 'fx:radial-blur', label: 'Radial Blur (Soft Halo)', requiresSelection: 'any' },
        ],
      },
      {
        id: 'fx:distort-group',
        label: 'Distort & Transform',
        allowedModes: ['vector', 'pixel_trace'],
        children: [
          { id: 'tool:dialog:transform:move', label: 'Transform...', requiresSelection: 'any' },
          { id: 'fx:zigzag', label: 'Zig Zag', requiresSelection: 'any' },
          { id: 'fx:zigzag-smooth', label: 'Smooth Wave', requiresSelection: 'any' },
          { id: 'fx:roughen', label: 'Roughen', requiresSelection: 'any' },
          { id: 'fx:pucker', label: 'Pucker (-)', requiresSelection: 'any' },
          { id: 'fx:bloat', label: 'Bloat (+)', requiresSelection: 'any' },
          { id: 'fx:twist', label: 'Twist Swirl', requiresSelection: 'any' },
        ],
      },
      {
        id: 'fx:stylize-group',
        label: 'Stylize',
        divider: true,
        children: [
          { id: 'fx:shadow', label: 'Drop Shadow', requiresSelection: 'any' },
          { id: 'fx:inner-glow', label: 'Inner Glow', requiresSelection: 'any' },
          { id: 'fx:feather', label: 'Feather', requiresSelection: 'any' },
          { id: 'obj:round-12', label: 'Round Corners (12px)', requiresSelection: 'any' },
        ],
      },
      { id: 'fx:opacity-50', label: 'Set 50% Opacity', requiresSelection: 'any' },
      { id: 'fx:opacity-100', label: 'Set 100% Opacity', requiresSelection: 'any' },
      { id: 'fx:blend-multiply', label: 'Multiply Blend Mode', requiresSelection: 'any', divider: true },
      { id: 'panel:focus:appearance', label: 'Appearance & Effects Panel...' },
    ],
  },
  {
    id: 'View',
    label: 'View',
    items: [
      { id: 'view:toggle-gpu', label: 'Preview on GPU / CPU' },
      { id: 'view:outline', label: 'Outline', shortcut: 'Ctrl+Y' },
      { id: 'view:pixel-preview', label: 'Pixel Preview', shortcut: 'Alt+Ctrl+Y', highlightModes: ['pixel_trace'] },
      { id: 'view:overprint', label: 'Overprint Preview', highlightModes: ['export_prep'], divider: true },
      { id: 'view:zoom-in', label: 'Zoom In', shortcut: 'Ctrl++' },
      { id: 'view:zoom-out', label: 'Zoom Out', shortcut: 'Ctrl+-' },
      { id: 'view:fit', label: 'Fit Artboard in Window', shortcut: 'Ctrl+0' },
      { id: 'view:fit-selection', label: 'Fit Selection' },
      { id: 'view:actual', label: 'Actual Size (100%)', shortcut: 'Ctrl+1', divider: true },
      {
        id: 'view:rulers-group',
        label: 'Rulers',
        children: [
          { id: 'view:rulers', label: 'Show Rulers', shortcut: 'Ctrl+R' },
          { id: 'view:units-px', label: 'Units: Pixels (px)' },
          { id: 'view:units-pt', label: 'Units: Points (pt)' },
          { id: 'view:units-mm', label: 'Units: Millimeters (mm)' },
          { id: 'view:units-in', label: 'Units: Inches (in)' },
        ],
      },
      {
        id: 'view:guides-group',
        label: 'Guides',
        highlightModes: ['layout'],
        children: [
          { id: 'view:guides', label: 'Show Guides' },
          { id: 'view:lock-guides', label: 'Lock Guides' },
          { id: 'view:add-center-guides', label: 'Add Center Guides' },
          { id: 'obj:create-guides', label: 'Make Guides', requiresSelection: 'any' },
          { id: 'view:clear-guides', label: 'Clear Guides', requiresGuides: true },
        ],
      },
      { id: 'view:smart-guides', label: 'Smart Guides', shortcut: 'Ctrl+U' },
      { id: 'view:grid', label: 'Show Grid' },
      { id: 'view:snap-grid', label: 'Snap to Grid', shortcut: 'Shift+Ctrl+"' },
      { id: 'view:snap-pixel', label: 'Snap to Pixel', highlightModes: ['pixel_trace'], divider: true },
      {
        id: 'view:osnap-group',
        label: 'Object Snap (OSNAP)',
        children: [
          { id: 'view:osnap', label: 'Enable OSNAP' },
          { id: 'view:snap-guides', label: 'Snap to Guides' },
          { id: 'view:snap-endpoints', label: 'End Point' },
          { id: 'view:snap-midpoints', label: 'Mid Point' },
          { id: 'view:snap-centers', label: 'Center Point' },
          { id: 'view:snap-intersections', label: 'Intersection Point' },
          { id: 'view:snap-perpendicular', label: 'Perpendicular Point' },
          { id: 'view:snap-vertices', label: 'Vertex Point' },
          { id: 'view:snap-nearest', label: 'Nearest Edge Point' },
        ],
      },
      {
        id: 'view:polar-group',
        label: 'Polar Tracking',
        children: [
          { id: 'view:polar', label: 'Enable Polar Tracking' },
          { id: 'view:polar-default', label: '30° / 45° / 60° / 75° / 90°' },
          { id: 'view:polar-15', label: '15° Increment' },
          { id: 'view:polar-30', label: '30° Increment' },
          { id: 'view:polar-45', label: '45° Increment' },
          { id: 'view:polar-90', label: '90° Ortho' },
        ],
      },
      {
        id: 'view:perspective-group',
        label: 'Perspective Grid',
        divider: true,
        children: [
          { id: 'view:persp-off', label: 'Off' },
          { id: 'view:persp-1', label: '1-Point Grid' },
          { id: 'view:persp-2', label: '2-Point Grid' },
          { id: 'view:persp-3', label: '3-Point Grid' },
          { id: 'view:persp-snap', label: 'Plane Snapping' },
        ],
      },
      { id: 'view:edges', label: 'Show / Hide Edges' },
      { id: 'view:presentation', label: 'Presentation Mode' },
    ],
  },
  {
    id: 'Window',
    label: 'Window',
    items: [
      {
        id: 'window:workspace-group',
        label: 'Workspace',
        divider: true,
        dynamicKind: 'custom-workspaces',
        children: [
          { id: 'window:ws:essentials', label: 'Essentials Classic' },
          { id: 'window:ws:illustration', label: 'Illustration' },
          { id: 'window:ws:typography', label: 'Typography' },
          { id: 'window:ws:web-ui', label: 'Web & UI' },
          { id: 'window:ws:tracing', label: 'Tracing / Pixel Edit' },
          { id: 'workspace:save', label: 'Save New Workspace...', divider: true },
          { id: 'window:ws:reset', label: 'Reset Current Workspace' },
        ],
      },
      { id: 'dock:toggle-tools', label: 'Tools' },
      { id: 'dock:float-tools', label: 'Float / Undock Tools Panel' },
      { id: 'dock:toggle-ribbon', label: 'Control (Ribbon)' },
      { id: 'dock:toggle-panels', label: 'Panels Dock' },
      { id: 'dock:side-left', label: 'Dock Panels on Left' },
      { id: 'dock:side-right', label: 'Dock Panels on Right' },
      { id: 'dock:toggle-float', label: 'Float Active Panel Window' },
      { id: 'dock:reset', label: 'Restore All Panels', divider: true },
      {
        id: 'window:type-group',
        label: 'Type',
        divider: true,
        children: (
          [
            ['character', 'Character'],
            ['character-styles', 'Character Styles'],
            ['glyphs', 'Glyphs'],
            ['opentype', 'OpenType'],
            ['paragraph', 'Paragraph'],
            ['paragraph-styles', 'Paragraph Styles'],
            ['tabs', 'Tabs'],
          ] as Array<[PanelId, string]>
        ).map(([pid, label]) => ({
          id: `panel:toggle:${pid}`,
          label,
          panelId: pid,
        })),
      },
      ...(
        [
          ['3d-materials', '3D and Materials'],
          ['actions', 'Actions'],
          ['align', 'Align'],
          ['appearance', 'Appearance'],
          ['artboards', 'Artboards'],
          ['assets', 'Asset Export'],
          ['attributes', 'Attributes'],
          ['brushes', 'Brushes'],
          ['color', 'Color'],
          ['color-guide', 'Color Guide'],
          ['comments', 'Comments'],
          ['css-properties', 'CSS Properties'],
          ['doc-info', 'Document Info'],
          ['export', 'Export'],
          ['flattener-preview', 'Flattener Preview'],
          ['gradient', 'Gradient'],
          ['graphic-styles', 'Graphic Styles'],
          ['history', 'History'],
          ['image-trace', 'Image Trace'],
          ['info', 'Info'],
          ['layers', 'Layers'],
          ['libraries', 'Libraries'],
          ['links', 'Links'],
          ['magic-wand', 'Magic Wand'],
          ['navigator', 'Navigator'],
          ['pathfinder', 'Pathfinder'],
          ['pattern-options', 'Pattern Options'],
          ['properties', 'Properties'],
          ['separations-preview', 'Separations Preview'],
          ['stroke', 'Stroke'],
          ['svg-interactivity', 'SVG Interactivity'],
          ['swatches', 'Swatches'],
          ['symbols', 'Symbols'],
          ['transform', 'Transform'],
          ['transparency', 'Transparency'],
          ['variables', 'Variables'],
          ['version-history', 'Version History'],
          ['ai-assistant', 'Design Assistant'],
        ] as Array<[PanelId, string]>
      ).map(([pid, label]) => ({
        id: `panel:toggle:${pid}`,
        label,
        panelId: pid,
      })),
    ],
  },
  {
    id: 'Help',
    label: 'Help',
    items: [
      { id: 'help:docs', label: 'Vector Master Guide' },
      { id: 'help:shortcuts', label: 'Keyboard Shortcuts', shortcut: 'Alt+Shift+Ctrl+K' },
      { id: 'help:tutorial', label: 'Beginner Quick-Start Tutorial' },
      { id: 'help:modes', label: 'Editing Modes Overview', divider: true },
      { id: 'help:updates', label: 'Check for Updates' },
      { id: 'help:diagnostics', label: 'Diagnostic & Build Info' },
      { id: 'help:about', label: 'About VECTOR MASTER v1.0' },
    ],
  },
];

function checkSelectionRequirement(req: SelectionRequirement | undefined, selected: VectorObject[]): { ok: boolean; reason?: string } {
  if (!req) return { ok: true };
  switch (req) {
    case 'any':
      return selected.length > 0 ? { ok: true } : { ok: false, reason: 'Select an object' };
    case 'multiple':
      return selected.length >= 2 ? { ok: true } : { ok: false, reason: 'Select 2+ objects' };
    case 'three-plus':
      return selected.length >= 3 ? { ok: true } : { ok: false, reason: 'Select 3+ objects' };
    case 'text':
      return selected.some((o) => o.type === 'text') ? { ok: true } : { ok: false, reason: 'Select a text object' };
    case 'text-multi':
      return selected.filter((o) => o.type === 'text').length >= 2
        ? { ok: true }
        : { ok: false, reason: 'Select 2+ text frames' };
    case 'expandable':
      return selected.some((o) => o.type !== 'group' && o.type !== 'image')
        ? { ok: true }
        : { ok: false, reason: 'Select vector or text' };
    case 'group':
      return selected.some((o) => o.type === 'group' && Boolean(o.childrenIds?.length))
        ? { ok: true }
        : { ok: false, reason: 'Select a group' };
    case 'path':
      return selected.some((o) => o.type === 'path') ? { ok: true } : { ok: false, reason: 'Select a path' };
    case 'symbol':
      return selected.some((o) => Boolean(o.symbolId)) ? { ok: true } : { ok: false, reason: 'Select a symbol instance' };
    case 'blend':
      return selected.some((o) => Boolean(o.blendGroup)) ? { ok: true } : { ok: false, reason: 'Select a blend group' };
    case 'repeat':
      return selected.some((o) => o.type === 'group' && o.repeatMode && o.repeatMode !== 'none')
        ? { ok: true }
        : { ok: false, reason: 'Select a live repeat group' };
    case 'clip-or-compound':
      return selected.some(
        (o) =>
          Boolean(o.isCompoundPath && o.compoundPaths && o.compoundPaths.length > 1) ||
          (o.type === 'group' && o.isClippingMask)
      )
        ? { ok: true }
        : { ok: false, reason: 'Select compound path or mask' };
    default:
      return { ok: true };
  }
}

export function evaluateMenuItem(schema: MenuItemSchema, ctx: MenuEvaluationContext): EvaluatedMenuState {
  const modeAllowed = !schema.allowedModes || schema.allowedModes.includes(ctx.activeMode);
  const selCheck = checkSelectionRequirement(schema.requiresSelection, ctx.selectedObjects);
  const highlighted = Boolean(schema.highlightModes?.includes(ctx.activeMode));

  let disabled = !modeAllowed || !selCheck.ok;
  let reason: string | undefined = !modeAllowed
    ? `Available in ${schema.allowedModes?.join(' / ')} mode`
    : selCheck.reason;

  if (schema.requiresUndo && !ctx.canUndo) {
    disabled = true;
    reason = 'Nothing to undo';
  }
  if (schema.requiresRedo && !ctx.canRedo) {
    disabled = true;
    reason = 'Nothing to redo';
  }
  if (schema.requiresGuides && ctx.doc.guides.length === 0) {
    disabled = true;
    reason = 'No guides on artboard';
  }
  if (schema.requiresLastSelection && !ctx.hasLastSelection) {
    disabled = true;
    reason = 'No previous selection';
  }
  if (schema.requiresOpenTabs && ctx.openTabsCount <= 0) {
    disabled = true;
  }

  let checked = false;
  const firstSel = ctx.selectedObjects[0];
  switch (schema.id) {
    case 'obj:knockout-group':
      checked = Boolean(firstSel?.knockoutGroup);
      break;
    case 'obj:isolate-blending':
      checked = Boolean(firstSel?.isolateBlending);
      break;
    case 'view:toggle-gpu':
      checked = ctx.view.gpuPreview ?? true;
      break;
    case 'view:outline':
      checked = ctx.view.viewMode === 'outline';
      break;
    case 'view:pixel-preview':
      checked = ctx.view.viewMode === 'pixel';
      break;
    case 'view:overprint':
      checked = ctx.view.viewMode === 'overprint';
      break;
    case 'view:rulers':
      checked = ctx.view.showRulers;
      break;
    case 'view:units-px':
      checked = ctx.doc.units === 'px';
      break;
    case 'view:units-pt':
      checked = ctx.doc.units === 'pt';
      break;
    case 'view:units-mm':
      checked = ctx.doc.units === 'mm';
      break;
    case 'view:units-in':
      checked = ctx.doc.units === 'in';
      break;
    case 'view:guides':
      checked = ctx.view.showGuides;
      break;
    case 'view:lock-guides':
      checked = Boolean(ctx.view.lockGuides);
      break;
    case 'view:smart-guides':
      checked = ctx.view.showSmartGuides;
      break;
    case 'view:grid':
      checked = ctx.view.showGrid;
      break;
    case 'view:snap-grid':
      checked = ctx.view.snapToGrid;
      break;
    case 'view:snap-pixel':
      checked = Boolean(ctx.view.snapToPixel);
      break;
    case 'view:osnap':
      checked = ctx.view.snapToPoint;
      break;
    case 'view:snap-guides':
      checked = ctx.view.snapToGuides ?? true;
      break;
    case 'view:snap-endpoints':
      checked = ctx.view.snapEndpoints ?? true;
      break;
    case 'view:snap-midpoints':
      checked = ctx.view.snapMidpoints ?? true;
      break;
    case 'view:snap-centers':
      checked = ctx.view.snapCenters ?? true;
      break;
    case 'view:snap-intersections':
      checked = ctx.view.snapIntersections ?? true;
      break;
    case 'view:snap-perpendicular':
      checked = ctx.view.snapPerpendicular ?? true;
      break;
    case 'view:snap-vertices':
      checked = ctx.view.snapVertices ?? true;
      break;
    case 'view:snap-nearest':
      checked = Boolean(ctx.view.snapNearest);
      break;
    case 'view:polar':
      checked = ctx.view.polarEnabled ?? true;
      break;
    case 'view:polar-default':
      checked = (ctx.view.polarPreset ?? '30-45-60-75-90') === '30-45-60-75-90';
      break;
    case 'view:polar-15':
      checked = ctx.view.polarPreset === '15';
      break;
    case 'view:polar-30':
      checked = ctx.view.polarPreset === '30';
      break;
    case 'view:polar-45':
      checked = ctx.view.polarPreset === '45';
      break;
    case 'view:polar-90':
      checked = ctx.view.polarPreset === '90';
      break;
    case 'view:persp-off':
      checked = (ctx.view.perspective?.mode ?? 'off') === 'off';
      break;
    case 'view:persp-1':
      checked = ctx.view.perspective?.mode === '1-point';
      break;
    case 'view:persp-2':
      checked = ctx.view.perspective?.mode === '2-point';
      break;
    case 'view:persp-3':
      checked = ctx.view.perspective?.mode === '3-point';
      break;
    case 'view:persp-snap':
      checked = ctx.view.perspective?.snapToPlane ?? true;
      break;
    case 'view:edges':
      checked = ctx.view.showEdges;
      break;
    case 'view:presentation':
      checked = ctx.view.presentationMode;
      break;
    case 'dock:toggle-tools':
      checked = !ctx.toolsCollapsed;
      break;
    case 'dock:toggle-panels':
      checked = !ctx.panelsCollapsed;
      break;
    case 'dock:toggle-ribbon':
      checked = !ctx.ribbonCollapsed;
      break;
    case 'dock:side-left':
      checked = ctx.panelDockSide === 'left';
      break;
    case 'dock:side-right':
      checked = ctx.panelDockSide === 'right';
      break;
    case 'dock:toggle-float':
      checked = ctx.panelFloating;
      break;
    default:
      if (schema.panelId) {
        checked = ctx.openPanels.includes(schema.panelId);
      }
      break;
  }

  return {
    disabled,
    checked,
    highlighted,
    modeDimmed: !modeAllowed,
    reason,
  };
}

export function resolveDynamicChildren(
  schema: MenuItemSchema,
  ctx: MenuEvaluationContext
): MenuItemSchema[] {
  const base = schema.children ?? [];
  if (schema.dynamicKind === 'open-recent') {
    const recents = (ctx.recentProjects ?? []).slice(0, 6);
    if (recents.length === 0) return base;
    return [
      ...recents.map((p) => ({
        id: `file:open-recent:${p.id}`,
        label: `${p.name} (${p.width}×${p.height})`,
      })),
      { id: 'file:recent', label: 'Browse All Projects...', divider: true },
    ];
  }
  if (schema.dynamicKind === 'custom-workspaces') {
    const custom = ctx.customWorkspaces ?? [];
    if (custom.length === 0) return base;
    return [
      ...base.slice(0, -2),
      ...custom.map((cw) => ({
        id: `window:cw:${cw.id}`,
        label: `Custom: ${cw.name}`,
      })),
      ...base.slice(-2),
    ];
  }
  return base;
}

export interface FlattenedMenuCommand {
  id: string;
  menu: MenuId;
  pathLabel: string;
  label: string;
  shortcut?: string;
  schema: MenuItemSchema;
}

export function flattenMenuRegistry(
  registry: MenuDefinition[] = MENU_REGISTRY
): FlattenedMenuCommand[] {
  const out: FlattenedMenuCommand[] = [];
  const walk = (menu: MenuId, items: MenuItemSchema[], prefix: string[]) => {
    for (const item of items) {
      if (item.children && item.children.length > 0) {
        walk(menu, item.children, [...prefix, item.label]);
      } else {
        out.push({
          id: item.id,
          menu,
          pathLabel: [...prefix, item.label].join(' → '),
          label: item.label,
          shortcut: item.shortcut,
          schema: item,
        });
      }
    }
  };
  for (const def of registry) {
    walk(def.id, def.items, []);
  }
  return out;
}

export function suggestEditingMode(tool: ToolId, selected: VectorObject[]): EditingMode | null {
  if (tool === 'text' || tool === 'type-on-path' || tool === 'area-type') {
    return 'text';
  }
  if (tool === 'artboard') return 'layout';
  if (selected.length > 0 && selected.every((o) => o.type === 'text')) return 'text';
  if (selected.length > 0 && selected.every((o) => o.type === 'image')) return 'pixel_trace';
  return null;
}
