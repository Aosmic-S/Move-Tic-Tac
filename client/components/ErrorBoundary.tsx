import { Component } from 'react';
import type { ErrorInfo, ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = {
    hasError: false,
    message: '',
  };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || 'An unexpected classroom desk error occurred.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Application ErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0e0b09] px-4 text-[#fbf2e1]">
          <div className="bb-panel max-w-md w-full p-6 text-center space-y-4">
            <div className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#ff5a0a]">
              Desk Sync Interrupted
            </div>
            <h1 className="font-display-condensed font-extrabold text-3xl uppercase tracking-wide text-[#fbf2e1]">
              Something went wrong
            </h1>
            <p className="text-xs text-[#fbf2e1]/70 break-words">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="w-full py-3 rounded-[2px] bg-[#ff5a0a] hover:bg-[#ff722e] text-[#120e0b] font-display-condensed font-extrabold text-lg uppercase tracking-wider cursor-pointer"
            >
              Reload Classroom
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
