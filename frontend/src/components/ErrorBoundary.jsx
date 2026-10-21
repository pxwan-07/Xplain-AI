import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error("ErrorBoundary caught an error:", error, errorInfo);
  }

  handleReset = () => {
    this.setState({ hasError: false, error: null });
    window.location.href = '/fairness-audit';
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="glass p-10 max-w-lg mx-auto mt-20 text-center rounded-[28px] border border-[rgba(255,69,58,0.3)] space-y-5">
          <div className="w-14 h-14 rounded-2xl bg-[rgba(255,69,58,0.12)] text-[var(--red)] flex items-center justify-center mx-auto">
            <AlertTriangle size={28} />
          </div>
          <div className="space-y-1.5">
            <h2 className="text-xl font-extrabold text-text">Something went wrong</h2>
            <p className="text-xs text-text-muted leading-relaxed max-w-[42ch] mx-auto">
              An unexpected render error occurred in this view. Your audit data is preserved.
            </p>
          </div>
          <button
            onClick={this.handleReset}
            className="btn btn-primary px-6 py-2.5 text-xs font-semibold flex items-center justify-center gap-2 mx-auto cursor-pointer"
          >
            <RefreshCw size={14} />
            <span>Return to Audit</span>
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;
