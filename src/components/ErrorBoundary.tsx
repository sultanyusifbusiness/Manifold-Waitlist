import { Component, ErrorInfo, ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Application error:', error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F4F6F8] text-[#0F172A] flex items-center justify-center px-6">
          <div className="max-w-md w-full bg-white border border-[#E2E6EA] rounded-xl p-8">
            <h1 className="text-xl font-semibold tracking-tight text-[#0F172A]">
              Something interrupted the page
            </h1>
            <p className="mt-2 text-sm text-[#475569] leading-relaxed">
              Refresh to reload the Manifold waitlist and seat count.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-6 px-5 py-2.5 text-sm font-medium bg-[#0F172A] text-white rounded-lg hover:bg-[#1E293B] transition-colors cursor-pointer"
            >
              Reload page
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
