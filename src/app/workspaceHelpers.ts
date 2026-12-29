/**
 * Shared pure helpers for App workspace keyboard guards and document tab ordering.
 */
export function isEditableKeyboardTarget(target: EventTarget | null): boolean {
  if (!target || typeof HTMLElement === 'undefined' || !(target instanceof HTMLElement)) return false;
  if (
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement
  ) {
    return true;
  }
  return target.isContentEditable;
}

export function reorderDocumentTabs<T extends { tabId: string }>(
  tabs: readonly T[],
  fromTabId: string,
  toTabId: string
): T[] {
  if (fromTabId === toTabId) return tabs.slice();
  const next = tabs.slice();
  const fromIdx = next.findIndex((t) => t.tabId === fromTabId);
  const toIdx = next.findIndex((t) => t.tabId === toTabId);
  if (fromIdx < 0 || toIdx < 0) return tabs.slice();
  const [moved] = next.splice(fromIdx, 1);
  next.splice(toIdx, 0, moved);
  return next;
}
