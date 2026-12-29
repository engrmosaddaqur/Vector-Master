import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'An unexpected rendering error occurred.',
    };
  }

  private isDynamicImportError(message: string): boolean {
    return /Failed to fetch dynamically imported module|Loading chunk|Importing a module script failed/i.test(message);
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('Vector Master runtime error:', error, info.componentStack);
    const msg = error?.message || '';
    if (this.isDynamicImportError(msg) && typeof window !== 'undefined') {
      try {
        const key = 'vm_chunk_reload_once';
        if (!window.sessionStorage.getItem(key)) {
          window.sessionStorage.setItem(key, '1');
          void this.clearStaleCaches().finally(() => window.location.reload());
        }
      } catch {
        // ignore storage errors
      }
    }
  }

  private async clearStaleCaches(): Promise<void> {
    try {
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => r.unregister()));
      }
      if ('caches' in window) {
        const keys = await window.caches.keys();
        await Promise.all(keys.filter((k) => k.startsWith('vector-master-')).map((k) => window.caches.delete(k)));
      }
    } catch {
      // ignore cleanup errors
    }
  }

  private handleReload = () => {
    try {
      window.sessionStorage.removeItem('vm_chunk_reload_once');
    } catch {
      // ignore
    }
    void this.clearStaleCaches().finally(() => window.location.reload());
  };

  private handleResetLayout = () => {
    try {
      window.localStorage.removeItem('vm_dock_layout_v1');
      window.sessionStorage.removeItem('vm_chunk_reload_once');
    } catch {
      // ignore storage errors
    }
    this.setState({ hasError: false, message: '' });
  };

  render(): React.ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const isStaleModule = this.isDynamicImportError(this.state.message);

    return (
      <div className="min-h-screen w-full bg-[#121417] text-[#E8EAED] flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-xl bg-[#1C2026] border border-[#2E3440] p-6 shadow-2xl space-y-4">
          <h1 className="text-lg font-semibold text-white">
            {isStaleModule ? 'Module update available' : 'Something went wrong'}
          </h1>
          <p className="text-sm text-[#9AA4B2] leading-relaxed">
            {isStaleModule
              ? 'A dialog module could not be loaded because the app updated in the background. Reload to fetch the latest version.'
              : this.state.message}
          </p>
          <div className="flex items-center gap-2 pt-2">
            <button
              type="button"
              onClick={this.handleResetLayout}
              className="px-3.5 py-2 rounded-lg bg-[#2E3440] hover:bg-[#3B4252] text-sm font-medium text-white transition-colors"
            >
              Try Recovering
            </button>
            <button
              type="button"
              onClick={this.handleReload}
              className="px-3.5 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-sm font-medium text-white transition-colors"
            >
              Reload Studio
            </button>
          </div>
        </div>
      </div>
    );
  }
}
