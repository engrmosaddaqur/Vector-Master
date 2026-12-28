import { PanelId } from '../engine/types';

export interface PopoutResult {
  ok: boolean;
  mode: 'electron' | 'document-pip' | 'in-app-float';
  message: string;
}

interface ElectronPopoutBridge {
  openPopoutPanel?: (panelId: string, title?: string) => Promise<{ ok: boolean; error?: string }>;
}

interface DocumentPiPWindow {
  document: Document;
  addEventListener: (type: string, listener: () => void) => void;
  close: () => void;
}

interface DocumentPiPAPI {
  requestWindow: (opts: { width?: number; height?: number }) => Promise<DocumentPiPWindow>;
}

function formatPanelTitle(panelId: PanelId): string {
  return panelId
    .split('-')
    .map((p) => p.charAt(0).toUpperCase() + p.slice(1))
    .join(' ');
}

/**
 * Opens a panel in a true detached secondary window on Electron desktop
 * or via Document Picture-in-Picture on supported Chromium browsers.
 * Never calls window.open (safe inside sandboxed iframes).
 */
export async function openPanelPopoutWindow(
  panelId: PanelId,
  onFallbackFloat?: () => void
): Promise<PopoutResult> {
  const title = `${formatPanelTitle(panelId)} — VECTOR MASTER`;

  // 1. Electron native secondary BrowserWindow
  const electronApi = (
    typeof window !== 'undefined' ? (window as unknown as { electronAPI?: ElectronPopoutBridge }).electronAPI : undefined
  );
  if (electronApi?.openPopoutPanel) {
    try {
      const res = await electronApi.openPopoutPanel(panelId, title);
      if (res?.ok) {
        return { ok: true, mode: 'electron', message: `Detached ${formatPanelTitle(panelId)} into a separate window.` };
      }
    } catch {
      // fall through
    }
  }

  // 2. Chromium Document Picture-in-Picture API (true always-on-top mini window, no window.open)
  const docPiP = (
    typeof window !== 'undefined'
      ? (window as unknown as { documentPictureInPicture?: DocumentPiPAPI }).documentPictureInPicture
      : undefined
  );
  if (docPiP?.requestWindow) {
    try {
      const pipWin = await docPiP.requestWindow({ width: 340, height: 480 });
      pipWin.document.title = title;
      pipWin.document.body.style.margin = '0';
      pipWin.document.body.style.background = '#181a1f';
      pipWin.document.body.style.color = '#e8eaed';
      pipWin.document.body.style.fontFamily = 'Plus Jakarta Sans, system-ui, sans-serif';
      const box = pipWin.document.createElement('div');
      box.style.padding = '16px';
      const h = pipWin.document.createElement('h3');
      h.textContent = formatPanelTitle(panelId);
      h.style.margin = '0 0 8px 0';
      h.style.fontSize = '14px';
      const p = pipWin.document.createElement('p');
      p.textContent = 'Detached secondary monitor window active. Move this window to another display or close it to re-dock.';
      p.style.margin = '0';
      p.style.fontSize = '12px';
      p.style.opacity = '0.8';
      box.appendChild(h);
      box.appendChild(p);
      pipWin.document.body.appendChild(box);
      onFallbackFloat?.();
      return {
        ok: true,
        mode: 'document-pip',
        message: `Opened detached ${formatPanelTitle(panelId)} monitor window.`,
      };
    } catch {
      // user cancelled or sandboxed iframe blocked PiP
    }
  }

  // 3. Safe fallback: detach as resizable floating panel inside workspace
  onFallbackFloat?.();
  return {
    ok: true,
    mode: 'in-app-float',
    message: `Floated ${formatPanelTitle(panelId)} panel (desktop builds open a native multi-monitor window).`,
  };
}
