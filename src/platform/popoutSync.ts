export const POPOUT_CHANNEL_NAME = 'vm_popout_sync_v1';

export interface PopoutStateSnapshot {
  docName: string;
  objectCount: number;
  selectedCount: number;
  layerNames: Array<{ id: string; name: string; visible: boolean; locked: boolean }>;
  artboardNames: Array<{ id: string; name: string; width: number; height: number }>;
  activeArtboardId: string;
  swatches: Array<{ id: string; name: string; color: string }>;
  zoom: number;
  historyIndex: number;
  historyLength: number;
  updatedAt: number;
}

export type PopoutMessage =
  | { type: 'request-snapshot'; panelId: string }
  | { type: 'snapshot'; snapshot: PopoutStateSnapshot }
  | { type: 'command'; action: 'toggle-layer-visible' | 'toggle-layer-lock' | 'select-artboard' | 'undo' | 'redo' | 'zoom-fit'; targetId?: string };

export function openPopoutChannel(): BroadcastChannel | null {
  try {
    if (typeof BroadcastChannel === 'undefined') return null;
    return new BroadcastChannel(POPOUT_CHANNEL_NAME);
  } catch {
    return null;
  }
}

export function getPopoutPanelFromUrl(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const params = new URLSearchParams(window.location.search);
    const val = params.get('popout');
    return val && /^[a-z0-9_-]+$/i.test(val) ? val : null;
  } catch {
    return null;
  }
}
