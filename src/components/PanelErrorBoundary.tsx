import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface PanelErrorBoundaryProps {
  label?: string;
  children: React.ReactNode;
}

interface PanelErrorBoundaryState {
  hasError: boolean;
  message: string;
}

/**
 * Lightweight per-panel error boundary so a rendering error inside a single
 * docked or floating tool panel never crashes the central vector canvas.
 */
export class PanelErrorBoundary extends React.Component<
  PanelErrorBoundaryProps,
  PanelErrorBoundaryState
> {
  constructor(props: PanelErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): PanelErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'Unexpected panel error',
    };
  }

  componentDidCatch(error: Error): void {
    console.error(`Panel error (${this.props.label ?? 'unknown'}):`, error);
  }

  render(): React.ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div
        role="alert"
        className="p-3 m-1.5 rounded-lg border border-rose-500/40 bg-rose-950/30 text-[var(--vm-text-primary)] text-xs space-y-2"
      >
        <div className="flex items-center gap-1.5 font-semibold text-rose-300">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
          <span>{this.props.label ? `${this.props.label} panel error` : 'Panel error'}</span>
        </div>
        <p className="text-[11px] text-[var(--vm-text-muted)] leading-snug break-words">
          {this.state.message}
        </p>
        <button
          type="button"
          onClick={() => this.setState({ hasError: false, message: '' })}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-rose-500/20 hover:bg-rose-500/35 border border-rose-500/40 text-rose-200 text-[11px] font-medium"
        >
          <RotateCcw className="w-3 h-3" />
          <span>Reload Panel</span>
        </button>
      </div>
    );
  }
}
