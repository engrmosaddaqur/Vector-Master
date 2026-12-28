import {
  DEFAULT_KEYMAP_CONFIG,
  applyKeymapOverrides,
  loadUserKeymapOverrides,
} from '../engine/keymapEngine';

export function formatShortcutCombo(raw: string): string {
  return raw
    .replace('Control+', 'Ctrl+')
    .replace('Key', '')
    .replace('Digit', '')
    .replace('BracketLeft', '[')
    .replace('BracketRight', ']');
}

/**
 * Returns the active (possibly user-rebound) shortcut badge string for a given actionId.
 */
export function getEffectiveShortcutBadge(
  actionId: string,
  overrides?: Record<string, string[]>
): string | null {
  const effectiveOverrides = overrides ?? loadUserKeymapOverrides();
  const config = applyKeymapOverrides(DEFAULT_KEYMAP_CONFIG, effectiveOverrides);
  const match = config.bindings.find((b) => b.actionId === actionId);
  if (!match || match.keys.length === 0) return null;
  return formatShortcutCombo(match.keys[0]);
}

/**
 * Builds a fast lookup table of actionId -> formatted shortcut badge.
 */
export function buildShortcutBadgeMap(overrides?: Record<string, string[]>): Record<string, string> {
  const effectiveOverrides = overrides ?? loadUserKeymapOverrides();
  const config = applyKeymapOverrides(DEFAULT_KEYMAP_CONFIG, effectiveOverrides);
  const out: Record<string, string> = {};
  for (const b of config.bindings) {
    if (!out[b.actionId] && b.keys.length > 0) {
      out[b.actionId] = formatShortcutCombo(b.keys[0]);
    }
  }
  return out;
}
