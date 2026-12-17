import { ToolId } from './types';

export interface ShortcutBindingDef {
  id: string;
  label: string;
  defaultKey: string;
  toolId?: ToolId;
  actionId?: string;
}

export const SHORTCUT_DEFINITIONS: ShortcutBindingDef[] = [
  { id: 'tool:select', label: 'Selection Tool', defaultKey: 'V', toolId: 'select' },
  { id: 'tool:direct-select', label: 'Direct Selection Tool', defaultKey: 'A', toolId: 'direct-select' },
  { id: 'tool:group-select', label: 'Group Selection Tool', defaultKey: 'Shift+A', toolId: 'group-select' },
  { id: 'tool:magic-wand', label: 'Magic Wand Tool', defaultKey: 'Y', toolId: 'magic-wand' },
  { id: 'tool:lasso', label: 'Lasso Tool', defaultKey: 'Q', toolId: 'lasso' },
  { id: 'tool:pen', label: 'Pen Tool', defaultKey: 'P', toolId: 'pen' },
  { id: 'tool:convert-anchor', label: 'Anchor Point Tool', defaultKey: 'Shift+C', toolId: 'convert-anchor' },
  { id: 'tool:curvature', label: 'Curvature Tool', defaultKey: 'Shift+~', toolId: 'curvature' },
  { id: 'tool:rect', label: 'Rectangle Tool', defaultKey: 'M', toolId: 'rect' },
  { id: 'tool:ellipse', label: 'Ellipse Tool', defaultKey: 'L', toolId: 'ellipse' },
  { id: 'tool:line', label: 'Line Segment Tool', defaultKey: '\\', toolId: 'line' },
  { id: 'tool:text', label: 'Type Tool', defaultKey: 'T', toolId: 'text' },
  { id: 'tool:touch-type', label: 'Touch Type Tool', defaultKey: 'Shift+T', toolId: 'touch-type' },
  { id: 'tool:pencil', label: 'Pencil Tool', defaultKey: 'N', toolId: 'pencil' },
  { id: 'tool:paintbrush', label: 'Paintbrush Tool', defaultKey: 'B', toolId: 'paintbrush' },
  { id: 'tool:blob-brush', label: 'Blob Brush Tool', defaultKey: 'Shift+B', toolId: 'blob-brush' },
  { id: 'tool:eyedropper', label: 'Eyedropper Tool', defaultKey: 'I', toolId: 'eyedropper' },
  { id: 'tool:gradient', label: 'Gradient Tool', defaultKey: 'G', toolId: 'gradient' },
  { id: 'tool:mesh', label: 'Mesh Gradient Tool', defaultKey: 'U', toolId: 'mesh' },
  { id: 'tool:corner-radius', label: 'Corner Radius Tool', defaultKey: 'K', toolId: 'corner-radius' },
  { id: 'tool:shape-builder', label: 'Shape Builder Tool', defaultKey: 'Shift+M', toolId: 'shape-builder' },
  { id: 'tool:live-paint', label: 'Live Paint Bucket', defaultKey: 'Shift+L', toolId: 'live-paint' },
  { id: 'tool:puppet-warp', label: 'Puppet Warp Tool', defaultKey: 'Shift+R', toolId: 'puppet-warp' },
  { id: 'tool:eraser', label: 'Eraser Tool', defaultKey: 'Shift+E', toolId: 'eraser' },
  { id: 'tool:scissors', label: 'Scissors Tool', defaultKey: 'C', toolId: 'scissors' },
  { id: 'tool:knife', label: 'Knife Tool', defaultKey: 'Shift+K', toolId: 'knife' },
  { id: 'tool:width', label: 'Stroke Width Tool', defaultKey: 'Shift+W', toolId: 'width' },
  { id: 'tool:blend', label: 'Blend Tool', defaultKey: 'W', toolId: 'blend' },
  { id: 'tool:symbol', label: 'Symbol Sprayer Tool', defaultKey: 'Shift+S', toolId: 'symbol' },
  { id: 'tool:rotate', label: 'Rotate Tool', defaultKey: 'R', toolId: 'rotate' },
  { id: 'tool:reflect', label: 'Reflect Tool', defaultKey: 'O', toolId: 'reflect' },
  { id: 'tool:scale', label: 'Scale Tool', defaultKey: 'S', toolId: 'scale' },
  { id: 'tool:free-transform', label: 'Free Transform Tool', defaultKey: 'E', toolId: 'free-transform' },
  { id: 'tool:graph', label: 'Graph Tool', defaultKey: 'J', toolId: 'graph' },
  { id: 'tool:qr-code', label: 'Vector QR Code Tool', defaultKey: 'Shift+Q', toolId: 'qr-code' },
  { id: 'tool:preset-shape', label: 'Preset Shapes Tool', defaultKey: 'Shift+U', toolId: 'preset-shape' },
  { id: 'tool:perspective-grid', label: 'Perspective Grid Tool', defaultKey: 'Shift+I', toolId: 'perspective-grid' },
  { id: 'tool:vector-grid', label: 'Vector Grid Generator', defaultKey: 'Shift+G', toolId: 'vector-grid' },
  { id: 'tool:artboard', label: 'Artboard Tool', defaultKey: 'Shift+O', toolId: 'artboard' },
  { id: 'tool:liquify', label: 'Liquify Brush Tool', defaultKey: 'Shift+F', toolId: 'liquify' },
  { id: 'tool:dimension', label: 'Dimension Annotation Tool', defaultKey: 'Alt+M', toolId: 'dimension' },
  { id: 'tool:hand', label: 'Hand Pan Tool', defaultKey: 'H', toolId: 'hand' },
  { id: 'tool:zoom', label: 'Zoom Tool', defaultKey: 'Z', toolId: 'zoom' },
  { id: 'action:swap-target', label: 'Switch Fill/Stroke Target', defaultKey: 'X', actionId: 'swap-target' },
  { id: 'action:swap-colors', label: 'Swap Fill & Stroke Colors', defaultKey: 'Shift+X', actionId: 'swap-colors' },
  { id: 'action:default-colors', label: 'Reset Default Fill/Stroke', defaultKey: 'D', actionId: 'default-colors' },
  { id: 'action:cycle-draw-mode', label: 'Cycle Draw Mode', defaultKey: 'Shift+D', actionId: 'cycle-draw-mode' },
  { id: 'action:none-color', label: 'Set Active Swatch to None', defaultKey: '/', actionId: 'none-color' },
];

export function normalizeShortcutString(raw: string): string {
  const parts = raw
    .split('+')
    .map((p) => p.trim())
    .filter(Boolean);
  let hasAlt = false;
  let hasShift = false;
  let main = '';
  for (const part of parts) {
    const low = part.toLowerCase();
    if (low === 'alt') hasAlt = true;
    else if (low === 'shift') hasShift = true;
    else main = part.length === 1 ? part.toUpperCase() : part;
  }
  if (!main) return '';
  if (main === '`') main = '~';
  return `${hasAlt ? 'Alt+' : ''}${hasShift ? 'Shift+' : ''}${main}`;
}

export function eventToShortcutString(key: string, shiftKey: boolean, altKey = false): string {
  const clean = key === '`' ? '~' : key.length === 1 ? key.toUpperCase() : key;
  return `${altKey ? 'Alt+' : ''}${shiftKey ? 'Shift+' : ''}${clean}`;
}

export function getShortcutKeyForBinding(
  id: string,
  customShortcuts?: Record<string, string>
): string {
  const custom = customShortcuts?.[id];
  if (custom && custom.trim()) return normalizeShortcutString(custom);
  return SHORTCUT_DEFINITIONS.find((s) => s.id === id)?.defaultKey ?? '';
}

export function resolveShortcutMatch(
  key: string,
  shiftKey: boolean,
  customShortcuts?: Record<string, string>,
  altKey = false
): ShortcutBindingDef | null {
  const pressed = normalizeShortcutString(eventToShortcutString(key, shiftKey, altKey));
  if (!pressed) return null;

  // Check alias Shift+P for perspective-grid if unmapped
  for (const def of SHORTCUT_DEFINITIONS) {
    const activeKey = getShortcutKeyForBinding(def.id, customShortcuts);
    if (activeKey === pressed) {
      return def;
    }
  }
  if (pressed === 'Shift+P' && !customShortcuts?.['tool:perspective-grid']) {
    return SHORTCUT_DEFINITIONS.find((d) => d.id === 'tool:perspective-grid') ?? null;
  }
  return null;
}
