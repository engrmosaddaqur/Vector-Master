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

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('Vector Master runtime error:', error, info.componentStack);
  }

  private handleReload = () => {
    window.location.reload();
  };

  private handleResetLayout = () => {
    try {
      window.localStorage.removeItem('vm_dock_layout_v1');
    } catch {
      // ignore storage errors
    }
    this.setState({ hasError: false, message: '' });
  };

  render(): React.ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="min-h-screen w-full bg-[#121417] text-[#E8EAED] flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-xl bg-[#1C2026] border border-[#2E3440] p-6 shadow-2xl space-y-4">
          <h1 className="text-lg font-semibold text-white">Something went wrong</h1>
          <p className="text-sm text-[#9AA4B2] leading-relaxed">
            {this.state.message}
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
