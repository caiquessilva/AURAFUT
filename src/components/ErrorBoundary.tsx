import React, { Component, ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error.message || 'Ocorreu um erro inesperado no aplicativo.',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('ErrorBoundary capturou erro:', error, info);
  }

  render() {
    if (this.state.hasError) {
      let friendly = this.state.message;
      try {
        const parsed = JSON.parse(this.state.message);
        if (parsed && parsed.error && parsed.operationType) {
          friendly = `Permissão ou conexão recusada ao executar ${parsed.operationType} em "${parsed.path ?? 'dados'}". Verifique sua sessão e tente novamente.`;
        }
      } catch {
        // Keep original message
      }

      return (
        <div className="min-h-dvh bg-[#0B0E14] text-[#F8FAFC] flex items-center justify-center p-6 pt-safe pb-safe">
          <div className="w-full max-w-md rounded-2xl bg-[#151B26] border border-[#232B3A] p-6 space-y-4">
            <div className="flex items-center gap-3 text-[#F5B700]">
              <AlertTriangle className="w-6 h-6 shrink-0" />
              <h2 className="font-display text-2xl font-bold tracking-wide">
                Algo saiu do campo
              </h2>
            </div>
            <p className="text-sm text-[#94A3B8] leading-relaxed">{friendly}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="w-full min-h-[48px] rounded-xl bg-[#F5B700] text-[#0B0E14] font-bold text-sm flex items-center justify-center gap-2 hover:bg-[#D9A300] transition-colors whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-4 h-4" />
              Recarregar Aplicativo
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
