import React, { Component, ReactNode } from 'react';
import { AlertTriangle, Check, Copy, RotateCcw } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
  copied: boolean;
  errorRef: string;
}

export class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, message: '', copied: false, errorRef: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    const code = `ERR-${Date.now().toString(36).toUpperCase().slice(-6)}`;
    return {
      hasError: true,
      message: error.message || 'Ocorreu um erro inesperado no aplicativo.',
      copied: false,
      errorRef: code,
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('ErrorBoundary capturou erro:', error, info);
  }

  handleCopyReport = async () => {
    const path = typeof window !== 'undefined' ? window.location.pathname : '/';
    const summary = `Ref: ${this.state.errorRef}\nTela: ${path}\nHora: ${new Date().toISOString()}`;
    try {
      await navigator.clipboard.writeText(summary);
      this.setState({ copied: true });
      window.setTimeout(() => this.setState({ copied: false }), 2500);
    } catch {
      this.setState({ copied: false });
    }
  };

  render() {
    if (this.state.hasError) {
      let friendly = 'Verifique sua conexão e recarregue a página. Se o problema continuar, envie o código abaixo para a organização.';
      try {
        const parsed = JSON.parse(this.state.message);
        if (parsed && parsed.error && parsed.operationType) {
          friendly = `Permissão ou conexão recusada ao acessar "${parsed.path ?? 'dados'}". Verifique sua internet ou entre novamente.`;
        }
      } catch {
        // Keep clean user-facing fallback message
      }

      return (
        <div className="min-h-dvh bg-[#0B0E14] text-[#F8FAFC] flex items-center justify-center p-5 pt-safe pb-safe">
          <div className="w-full max-w-md rounded-2xl bg-[#151B26] border border-[#232B3A] p-5 sm:p-6 space-y-4">
            <div className="flex items-center gap-3 text-[#F5B700]">
              <AlertTriangle className="w-6 h-6 shrink-0" />
              <h2 className="font-display text-2xl font-bold tracking-wide">
                Algo saiu do campo
              </h2>
            </div>
            <p className="text-sm text-[#94A3B8] leading-relaxed">{friendly}</p>
            {this.state.errorRef && (
              <p className="font-mono text-xs text-[#94A3B8] tabular-nums">
                Código: <span className="text-[#F8FAFC]">{this.state.errorRef}</span>
              </p>
            )}
            <div className="flex flex-col sm:flex-row gap-2">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="flex-1 min-h-[46px] px-4 rounded-xl bg-[#F5B700] text-[#0B0E14] font-bold text-sm flex items-center justify-center gap-2 hover:bg-[#D9A300] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4 shrink-0" />
                Recarregar
              </button>
              <button
                type="button"
                onClick={this.handleCopyReport}
                className="min-h-[46px] px-4 rounded-xl bg-[#0B0E14] border border-[#232B3A] hover:border-[#F5B700]/60 text-[#F8FAFC] font-semibold text-xs sm:text-sm flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {this.state.copied ? (
                  <Check className="w-4 h-4 text-[#10B981] shrink-0" />
                ) : (
                  <Copy className="w-4 h-4 text-[#F5B700] shrink-0" />
                )}
                {this.state.copied ? 'Copiado' : 'Copiar código'}
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
