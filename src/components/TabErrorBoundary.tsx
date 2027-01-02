import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface TabErrorBoundaryProps {
  tabLabel: string;
  children: React.ReactNode;
}

interface TabErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class TabErrorBoundary extends React.Component<
  TabErrorBoundaryProps,
  TabErrorBoundaryState
> {
  constructor(props: TabErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: unknown): TabErrorBoundaryState {
    const message =
      error instanceof Error
        ? error.message
        : typeof error === 'string'
        ? error
        : 'Unexpected module error.';
    return { hasError: true, errorMessage: message };
  }

  componentDidCatch(error: unknown) {
    console.error(`[PlatyPi TabErrorBoundary:${this.props.tabLabel}]`, error);
  }

  private isChunkOrImportFailure(): boolean {
    return /dynamically imported module|loading chunk|importing a module script failed|invalid hook call|cannot read properties of null \(reading 'use/i.test(
      this.state.errorMessage
    );
  }

  private handleReset = () => {
    if (this.isChunkOrImportFailure() && typeof window !== 'undefined') {
      window.location.reload();
      return;
    }
    this.setState({ hasError: false, errorMessage: '' });
  };

  render() {
    if (this.state.hasError) {
      const importFailure = this.isChunkOrImportFailure();
      return (
        <section
          role="alert"
          data-testid="tab-error-boundary-fallback"
          className="bg-[#11161D] border border-[#EF4444]/40 rounded-xl p-6 max-w-2xl mx-auto my-6 space-y-4"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-[#F87171] shrink-0 mt-0.5" aria-hidden="true" />
            <div className="space-y-1">
              <h2 className="text-base font-display font-bold text-[#F8FAFC]">
                Recovered from a module error in {this.props.tabLabel}
              </h2>
              <p className="text-xs text-[#9FB0C3] leading-relaxed">
                PlatyPi caught an unexpected error so the rest of your workspace stays responsive.
                {importFailure
                  ? ' The app updated while your tab was open — click Retry Tab to refresh the module cleanly.'
                  : ' Tap Retry to reload this tab cleanly.'}
              </p>
              {this.state.errorMessage && (
                <p className="text-[11px] font-mono text-[#FCA5A5] bg-[#1E1014] border border-[#EF4444]/30 rounded px-2.5 py-1.5 mt-2 break-words">
                  {this.state.errorMessage}
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={this.handleReset}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-[#E65C2E] hover:bg-[#D14D20] text-white transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              Retry Tab
            </button>
            {importFailure && (
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold border border-[#334155] text-[#E2E8F0] hover:bg-[#1E293B] transition-colors"
              >
                Reload Workspace
              </button>
            )}
          </div>
        </section>
      );
    }

    return this.props.children;
  }
}
