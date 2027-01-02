import { EditingMode } from './types';

export type KeymapPlatform = 'windows' | 'android' | 'web';
export type KeymapContext = 'textInput' | 'modal' | 'activeMode' | 'global';

export interface KeymapBinding {
  actionId: string;
  keys: string[];
  modes: Array<EditingMode | '*'>;
  preventDefault?: boolean;
  /** Allow native input clipboard/shortcuts to keep running when a text field is focused */
  allowInTextInput?: boolean;
  /** Optional EditingMode transition when the shortcut fires */
  targetMode?: EditingMode;
}

export interface TouchGestureConfig {
  stylusPalmRejection: boolean;
  twoFingerTapUndo: boolean;
  threeFingerTapRedo: boolean;
  twoFingerRotate: boolean;
  barrelButtonAction: 'eyedropper' | 'pan' | 'zoom';
  longPressMs: number;
  undoDebounceMs: number;
  showModifierHudOnPhone: boolean;
}

export interface KeymapConfig {
  keymapVersion: `${number}.${number}.${number}`;
  platform: KeymapPlatform;
  contextPriority: KeymapContext[];
  bindings: KeymapBinding[];
  touch: TouchGestureConfig;
}

export interface KeyEventLike {
  code?: string;
  key: string;
  ctrlKey?: boolean;
  metaKey?: boolean;
  shiftKey?: boolean;
  altKey?: boolean;
  target?: unknown;
}

export interface ShortcutRouteContext {
  activeMode: EditingMode;
  isTextInputFocused?: boolean;
  isModalOpen?: boolean;
  isTextEditingOnCanvas?: boolean;
}

export interface ShortcutRouteResult {
  actionId: string;
  matchedKey: string;
  context: KeymapContext;
  preventDefault: boolean;
  targetMode?: EditingMode;
}

export interface KeymapConflict {
  key: string;
  mode: EditingMode | '*';
  actionIds: string[];
}

export interface PointerModifierState {
  spacePan: boolean;
  shiftConstrain: boolean;
  altDuplicateOrBreak: boolean;
}

export const KEYMAP_OVERRIDES_STORAGE_KEY = 'vector_master_keymap_overrides_v1';

export const DEFAULT_KEYMAP_CONFIG: KeymapConfig = {
  keymapVersion: '1.0.0',
  platform: 'windows',
  contextPriority: ['textInput', 'modal', 'activeMode', 'global'],
  bindings: [
    { actionId: 'file.new', keys: ['Control+KeyN'], modes: ['*'], preventDefault: true },
    { actionId: 'file.open', keys: ['Control+KeyO'], modes: ['*'], preventDefault: true },
    { actionId: 'file.save', keys: ['Control+KeyS'], modes: ['*'], preventDefault: true },
    { actionId: 'file.saveAs', keys: ['Control+Shift+KeyS'], modes: ['*'], preventDefault: true },
    { actionId: 'file.exportScreens', keys: ['Control+Alt+KeyE'], modes: ['*'], preventDefault: true },
    { actionId: 'edit.undo', keys: ['Control+KeyZ'], modes: ['*'], preventDefault: true },
    { actionId: 'edit.redo', keys: ['Control+Shift+KeyZ'], modes: ['*'], preventDefault: true },
    // Conflict-safe Ctrl+Y: Redo in text mode, Outline preview in non-text modes
    { actionId: 'edit.redo', keys: ['Control+KeyY'], modes: ['text'], preventDefault: true },
    { actionId: 'edit.cut', keys: ['Control+KeyX'], modes: ['*'], allowInTextInput: true },
    { actionId: 'edit.copy', keys: ['Control+KeyC'], modes: ['*'], allowInTextInput: true },
    { actionId: 'edit.pasteInPlace', keys: ['Control+Shift+KeyV'], modes: ['*'], preventDefault: true },
    { actionId: 'edit.preferences', keys: ['Control+Comma'], modes: ['*'], preventDefault: true },

    { actionId: 'tool.selection', keys: ['KeyV'], modes: ['*'], targetMode: 'vector' },
    { actionId: 'tool.directSelection', keys: ['KeyA'], modes: ['*'], targetMode: 'vector' },
    { actionId: 'tool.pen', keys: ['KeyP'], modes: ['vector', 'layout', 'pixel_trace', 'export_prep'], targetMode: 'vector' },
    { actionId: 'tool.type', keys: ['KeyT'], modes: ['*'], targetMode: 'text' },
    { actionId: 'tool.rectangle', keys: ['KeyM'], modes: ['*'], targetMode: 'vector' },
    { actionId: 'tool.brush', keys: ['KeyB'], modes: ['*'], targetMode: 'vector' },
    { actionId: 'tool.rotate', keys: ['KeyR'], modes: ['*'], targetMode: 'vector' },
    { actionId: 'tool.scale', keys: ['KeyS'], modes: ['*'], targetMode: 'vector' },
    { actionId: 'tool.reflect', keys: ['KeyO'], modes: ['*'], targetMode: 'vector' },
    { actionId: 'tool.eyedropper', keys: ['KeyI'], modes: ['*'] },
    { actionId: 'tool.hand', keys: ['KeyH'], modes: ['*'] },
    { actionId: 'tool.zoom', keys: ['KeyZ'], modes: ['*'] },
    { actionId: 'colors.swapFillStroke', keys: ['Shift+KeyX'], modes: ['*'] },
    { actionId: 'colors.defaultFillStroke', keys: ['KeyD'], modes: ['*'] },

    { actionId: 'object.group', keys: ['Control+KeyG'], modes: ['*'], preventDefault: true },
    { actionId: 'object.ungroup', keys: ['Control+Shift+KeyG'], modes: ['*'], preventDefault: true },
    { actionId: 'object.arrangeFront', keys: ['Control+Shift+BracketRight'], modes: ['*'], preventDefault: true },
    { actionId: 'object.arrangeBack', keys: ['Control+Shift+BracketLeft'], modes: ['*'], preventDefault: true },
    { actionId: 'object.lock', keys: ['Control+Digit2'], modes: ['*'], preventDefault: true },
    { actionId: 'object.unlockAll', keys: ['Control+Alt+Digit2'], modes: ['*'], preventDefault: true },
    { actionId: 'object.hide', keys: ['Control+Digit3'], modes: ['*'], preventDefault: true },
    { actionId: 'object.showAll', keys: ['Control+Alt+Digit3'], modes: ['*'], preventDefault: true },
    { actionId: 'type.createOutlines', keys: ['Control+Shift+KeyO'], modes: ['text'], preventDefault: true },
    {
      actionId: 'view.outline',
      keys: ['Control+KeyY'],
      modes: ['vector', 'layout', 'pixel_trace', 'export_prep'],
      preventDefault: true,
    },
    { actionId: 'view.pixelPreview', keys: ['Control+Alt+KeyY'], modes: ['*'], preventDefault: true },
    { actionId: 'view.rulers', keys: ['Control+KeyR'], modes: ['*'], preventDefault: true },
    { actionId: 'view.smartGuides', keys: ['Control+KeyU'], modes: ['*'], preventDefault: true },
    { actionId: 'view.fitArtboard', keys: ['Control+Digit0'], modes: ['*'], preventDefault: true },
    { actionId: 'view.actualSize', keys: ['Control+Digit1'], modes: ['*'], preventDefault: true },
  ],
  touch: {
    stylusPalmRejection: true,
    twoFingerTapUndo: true,
    threeFingerTapRedo: true,
    twoFingerRotate: false,
    barrelButtonAction: 'eyedropper',
    longPressMs: 350,
    undoDebounceMs: 250,
    showModifierHudOnPhone: true,
  },
};

export function isTextInputTarget(target: unknown): boolean {
  if (!target || typeof target !== 'object') return false;
  const el = target as { tagName?: string; isContentEditable?: boolean };
  const tag = (el.tagName ?? '').toUpperCase();
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || Boolean(el.isContentEditable);
}

export function normalizeEventCode(event: KeyEventLike): string {
  const parts: string[] = [];
  if (event.ctrlKey || event.metaKey) parts.push('Control');
  if (event.altKey) parts.push('Alt');
  if (event.shiftKey) parts.push('Shift');

  let code = event.code ?? '';
  if (!code) {
    const k = event.key;
    if (/^[a-zA-Z]$/.test(k)) code = `Key${k.toUpperCase()}`;
    else if (/^[0-9]$/.test(k)) code = `Digit${k}`;
    else if (k === ']') code = 'BracketRight';
    else if (k === '[') code = 'BracketLeft';
    else if (k === ' ') code = 'Space';
    else code = k;
  }
  if (!code) return '';
  parts.push(code);
  return parts.join('+');
}

function isPlainSingleKey(combo: string): boolean {
  return !combo.includes('Control+') && !combo.includes('Alt+');
}

/**
 * Context-priority shortcut router:
 * textInput -> modal -> activeMode -> global
 */
export function routeKeyShortcut(
  event: KeyEventLike,
  ctx: ShortcutRouteContext,
  config: KeymapConfig = DEFAULT_KEYMAP_CONFIG
): ShortcutRouteResult | null {
  const pressed = normalizeEventCode(event);
  if (!pressed) return null;

  const textFocused = Boolean(ctx.isTextInputFocused || isTextInputTarget(event.target));
  const editingCanvasText = Boolean(ctx.isTextEditingOnCanvas);

  // Escape always exits modal or canvas text editing cleanly
  if (pressed === 'Escape' || event.key === 'Escape') {
    if (ctx.isModalOpen) {
      return { actionId: 'ui.closeModal', matchedKey: 'Escape', context: 'modal', preventDefault: true };
    }
    if (editingCanvasText || textFocused) {
      return {
        actionId: 'text.exitEditing',
        matchedKey: 'Escape',
        context: 'textInput',
        preventDefault: true,
        targetMode: 'vector',
      };
    }
  }

  // 1. textInput priority: block single-letter tool shortcuts & let text clipboard run natively
  if (textFocused || editingCanvasText) {
    if (isPlainSingleKey(pressed)) return null;
    if (pressed === 'Control+KeyC' || pressed === 'Control+KeyX' || pressed === 'Control+KeyV') {
      return null; // Let native browser/WebView text clipboard handle copy/cut/paste
    }
    // Still allow global save / undo / redo / outlines in canvas text editing
    const modeSpecific = config.bindings.find(
      (b) =>
        b.keys.includes(pressed) &&
        !b.modes.includes('*') &&
        b.modes.includes(ctx.activeMode) &&
        !b.allowInTextInput
    );
    if (modeSpecific) {
      return {
        actionId: modeSpecific.actionId,
        matchedKey: pressed,
        context: 'textInput',
        preventDefault: Boolean(modeSpecific.preventDefault),
        targetMode: modeSpecific.targetMode,
      };
    }
    const safeGlobal = config.bindings.find(
      (b) =>
        b.keys.includes(pressed) &&
        (b.actionId === 'file.save' || b.actionId === 'edit.undo' || b.actionId === 'edit.redo')
    );
    if (safeGlobal) {
      return {
        actionId: safeGlobal.actionId,
        matchedKey: pressed,
        context: 'textInput',
        preventDefault: Boolean(safeGlobal.preventDefault),
      };
    }
    return null;
  }

  // 2. modal priority: block canvas/tool shortcuts while modal dialog is open
  if (ctx.isModalOpen) {
    return null;
  }

  // 3. activeMode priority: check mode-specific bindings before wildcard bindings
  const modeMatch = config.bindings.find(
    (b) => b.keys.includes(pressed) && !b.modes.includes('*') && b.modes.includes(ctx.activeMode)
  );
  if (modeMatch) {
    return {
      actionId: modeMatch.actionId,
      matchedKey: pressed,
      context: 'activeMode',
      preventDefault: Boolean(modeMatch.preventDefault),
      targetMode: modeMatch.targetMode,
    };
  }

  // 4. global priority
  const globalMatch = config.bindings.find(
    (b) => b.keys.includes(pressed) && b.modes.includes('*')
  );
  if (globalMatch) {
    return {
      actionId: globalMatch.actionId,
      matchedKey: pressed,
      context: 'global',
      preventDefault: Boolean(globalMatch.preventDefault),
      targetMode: globalMatch.targetMode,
    };
  }

  return null;
}

/**
 * Applies user JSON overrides (`Record<actionId, string[]>`) cleanly onto base keymap.
 */
export function applyKeymapOverrides(
  base: KeymapConfig,
  overrides: Record<string, string[]>
): KeymapConfig {
  const bindings = base.bindings.map((b) => {
    const custom = overrides[b.actionId];
    if (!custom || !Array.isArray(custom) || custom.length === 0) {
      return { ...b, keys: [...b.keys] };
    }
    return { ...b, keys: [...custom] };
  });
  return {
    ...base,
    bindings,
    touch: { ...base.touch },
  };
}

const ALL_MODES: EditingMode[] = ['vector', 'text', 'pixel_trace', 'layout', 'export_prep'];

export function detectKeymapConflicts(config: KeymapConfig): KeymapConflict[] {
  const seen = new Map<string, Set<string>>();
  for (const b of config.bindings) {
    const expandedModes = b.modes.includes('*') ? ALL_MODES : b.modes;
    for (const mode of expandedModes) {
      for (const k of b.keys) {
        const slot = `${mode}::${k}`;
        const set = seen.get(slot) ?? new Set<string>();
        set.add(b.actionId);
        seen.set(slot, set);
      }
    }
  }
  const conflicts: KeymapConflict[] = [];
  for (const [slot, actions] of seen.entries()) {
    if (actions.size > 1) {
      const [mode, key] = slot.split('::');
      conflicts.push({
        key,
        mode: mode as EditingMode | '*',
        actionIds: Array.from(actions),
      });
    }
  }
  return conflicts;
}

export function loadUserKeymapOverrides(): Record<string, string[]> {
  try {
    if (typeof localStorage === 'undefined') return {};
    const raw = localStorage.getItem(KEYMAP_OVERRIDES_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, string[]>) : {};
  } catch {
    return {};
  }
}

export function saveUserKeymapOverrides(overrides: Record<string, string[]>): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(KEYMAP_OVERRIDES_STORAGE_KEY, JSON.stringify(overrides));
  } catch {
    // ignore quota errors
  }
}

export function resetKeymapOverrides(): KeymapConfig {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(KEYMAP_OVERRIDES_STORAGE_KEY);
    }
  } catch {
    // ignore storage errors
  }
  return DEFAULT_KEYMAP_CONFIG;
}
