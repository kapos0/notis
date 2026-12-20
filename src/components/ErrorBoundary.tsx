import React from 'react';
import { RefreshCw } from 'lucide-react';
import { NotisLogo } from './NotisLogo';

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

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    const message =
      error instanceof Error ? error.message : 'Beklenmeyen bir arayüz hatası oluştu.';
    return { hasError: true, message };
  }

  componentDidCatch(error: unknown): void {
    console.error('[Notis ErrorBoundary]', error);
  }

  private handleReload = () => {
    this.setState({ hasError: false, message: '' });
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <main className="flex h-full w-full items-center justify-center bg-[#FAF9F6] p-6 text-[#1A1918] dark:bg-[#121316] dark:text-[#ECEAE4]">
          <div className="max-w-md space-y-4 rounded-2xl border border-[#E6E3DC] bg-white p-7 text-center shadow-sm dark:border-[#262932] dark:bg-[#181A1F]">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-[#F3F1EC] dark:bg-[#222630]">
              <NotisLogo className="h-7 w-7" />
            </div>
            <div className="space-y-1.5">
              <h1 className="text-lg font-bold tracking-tight">Beklenmeyen bir hata oluştu</h1>
              <p className="text-sm text-[#5C5852] dark:text-[#A39F96]">
                Notlarınız yerel diskinizde güvende. Uygulamayı yenileyerek kaldığınız yerden devam
                edebilirsiniz.
              </p>
              {this.state.message && (
                <p className="font-code mt-2 rounded-lg bg-[#F3F1EC] px-3 py-2 text-left text-xs break-words text-[#5C5852] dark:bg-[#121316] dark:text-[#9B978E]">
                  {this.state.message}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={this.handleReload}
              className="inline-flex items-center gap-2 rounded-lg bg-[#1D4ED8] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#1E40AF] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8]"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Uygulamayı Yenile</span>
            </button>
          </div>
        </main>
      );
    }

    return this.props.children;
  }
}
