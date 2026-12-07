import React from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  public state: State = { hasError: false, message: '' };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error?.message || 'Terjadi kesalahan tampilan.' };
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center p-6">
          <div className="chess-surface max-w-md w-full p-6 text-center space-y-3">
            <div className="text-base font-extrabold text-[var(--text-primary)]">
              Ups, papan sempat mengalami gangguan
            </div>
            <p className="text-xs text-[var(--text-muted)] font-mono-chess break-words">
              {this.state.message}
            </p>
            <button
              onClick={() => window.location.reload()}
              className="chess-btn-primary px-4 py-2 rounded-[8px] text-xs font-extrabold cursor-pointer"
            >
              Muat Ulang CheckReview
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
