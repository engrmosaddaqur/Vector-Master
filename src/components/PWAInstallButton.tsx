import React, { useState } from 'react';
import { Download, WifiOff } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className={`inline-flex items-center gap-1.5 rounded border border-sky-500/40 bg-sky-500/15 hover:bg-sky-500/25 text-sky-300 font-medium transition-colors ${
          compact ? 'px-2 py-0.5 text-[10px]' : 'px-3 py-1.5 text-xs'
        }`}
        title="Install VECTOR MASTER as an offline app"
      >
        <Download className="w-3 h-3" />
        Install App
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={`inline-flex items-center gap-1.5 rounded border border-[var(--vm-border)] bg-[var(--vm-bg-elevated)] text-[var(--vm-text-secondary)] font-medium ${
            compact ? 'px-2 py-0.5 text-[10px]' : 'px-3 py-1.5 text-xs'
          }`}
        >
          <Download className="w-3 h-3" />
          Install on iOS
        </button>
        {showIOSGuide && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Install on iPhone or iPad"
            className="fixed inset-0 z-[130] flex items-center justify-center bg-black/60 p-4"
            onClick={() => setShowIOSGuide(false)}
          >
            <div
              className="w-full max-w-sm rounded-xl border border-[var(--vm-border)] bg-[var(--vm-bg-panel)] p-5 text-[var(--vm-text-primary)] shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <h3 className="text-sm font-semibold">Install on iPhone / iPad</h3>
              <p className="mt-2 text-xs text-[var(--vm-text-secondary)] leading-relaxed">
                1. Tap the <strong>Share</strong> button in Safari.
                <br />
                2. Scroll down and choose <strong>Add to Home Screen</strong>.
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-4 w-full rounded bg-sky-500 py-1.5 text-xs font-medium text-white hover:bg-sky-400"
              >
                Close
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-9 left-3 z-[110] inline-flex items-center gap-2 rounded-md border border-amber-400/40 bg-amber-600/95 px-2.5 py-1 text-[11px] font-medium text-white shadow-lg"
    >
      <WifiOff className="w-3.5 h-3.5" />
      Offline Mode — Using cached app, fonts &amp; local storage
    </div>
  );
};
