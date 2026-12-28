export interface MixedValueResult<V> {
  mixed: boolean;
  value: V | undefined;
}

/**
 * Resolves a property across a multi-object selection.
 * Returns `{ mixed: true, value: undefined }` when values differ,
 * or `{ mixed: false, value }` when all selected items share the same value.
 */
export function resolveMixedValue<T, V>(
  items: readonly T[],
  get: (item: T) => V
): MixedValueResult<V> {
  if (items.length === 0) {
    return { mixed: false, value: undefined };
  }
  const first = get(items[0]);
  for (let i = 1; i < items.length; i++) {
    if (!Object.is(get(items[i]), first)) {
      return { mixed: true, value: undefined };
    }
  }
  return { mixed: false, value: first };
}

/**
 * Formats a numeric property across one or more selected items, returning
 * `"Mixed"` when values diverge or `""` when the selection is empty.
 */
export function formatMixedNumeric<T>(
  items: readonly T[],
  get: (item: T) => number | undefined,
  suffix = '',
  precision = 0
): string {
  if (items.length === 0) return '';
  const resolved = resolveMixedValue(items, (item) => {
    const raw = get(item);
    if (typeof raw !== 'number' || !Number.isFinite(raw)) return undefined;
    const factor = Math.pow(10, Math.max(0, precision));
    return Math.round(raw * factor) / factor;
  });
  if (resolved.mixed) return 'Mixed';
  if (resolved.value === undefined) return '';
  return `${precision > 0 ? resolved.value.toFixed(precision) : resolved.value}${suffix}`;
}
