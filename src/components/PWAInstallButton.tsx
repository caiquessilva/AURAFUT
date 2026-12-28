import React, { useState } from 'react';
import { Download, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <section className="rounded-2xl bg-[#151B26] border border-[#F5B700]/40 p-3.5 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-[#0B0E14] border border-[#F5B700]/35 flex items-center justify-center shrink-0">
            <Smartphone className="w-5 h-5 text-[#F5B700]" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-bold text-[#F8FAFC] leading-tight">
              Instalar app no celular
            </p>
            <p className="text-[11px] text-[#94A3B8] truncate">
              Acesso rápido direto da tela inicial
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void install()}
          className="min-h-[40px] px-4 rounded-xl bg-[#F5B700] hover:bg-[#D9A300] text-[#0B0E14] font-extrabold text-xs inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
        >
          <Download className="w-4 h-4 shrink-0" />
          Instalar
        </button>
      </section>
    );
  }

  if (isIOS) {
    return (
      <>
        <section className="rounded-2xl bg-[#151B26] border border-[#232B3A] p-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#0B0E14] border border-[#F5B700]/35 flex items-center justify-center shrink-0">
              <Smartphone className="w-5 h-5 text-[#F5B700]" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-bold text-[#F8FAFC] leading-tight">
                Colocar na tela inicial
              </p>
              <p className="text-[11px] text-[#94A3B8] truncate">
                Use como app no seu iPhone ou iPad
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShowIOSGuide(true)}
            className="min-h-[40px] px-3.5 rounded-xl bg-[#0B0E14] border border-[#F5B700]/55 text-[#F5B700] hover:bg-[#F5B700]/10 font-bold text-xs inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
          >
            <Share className="w-3.5 h-3.5 shrink-0" />
            Como instalar
          </button>
        </section>

        {showIOSGuide && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Como instalar no iPhone ou iPad"
            className="fixed inset-0 z-[100] bg-[#0B0E14]/85 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
            onClick={() => setShowIOSGuide(false)}
          >
            <div
              className="w-full sm:max-w-sm max-h-[90dvh] overflow-y-auto scroll-touch rounded-t-3xl sm:rounded-2xl bg-[#151B26] border border-[#232B3A] p-5 pb-sheet-safe space-y-4"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-[11px] font-extrabold uppercase tracking-[0.16em] text-[#F5B700]">
                    iPhone / iPad
                  </p>
                  <h3 className="font-display text-2xl font-extrabold text-[#F8FAFC] leading-tight">
                    Instalar o app
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Fechar"
                  className="w-9 h-9 rounded-xl bg-[#0B0E14] border border-[#232B3A] inline-flex items-center justify-center text-[#94A3B8] hover:text-[#F8FAFC] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <ol className="space-y-2.5 text-sm text-[#CBD5E1] leading-relaxed">
                <li className="rounded-xl bg-[#0B0E14] border border-[#232B3A] p-3">
                  <strong className="text-[#F8FAFC]">1.</strong> Toque no botão{' '}
                  <strong className="text-[#F5B700]">Compartilhar</strong> na barra do Safari.
                </li>
                <li className="rounded-xl bg-[#0B0E14] border border-[#232B3A] p-3">
                  <strong className="text-[#F8FAFC]">2.</strong> Role para baixo e toque em{' '}
                  <strong className="text-[#F5B700]">Adicionar à Tela de Início</strong>.
                </li>
                <li className="rounded-xl bg-[#0B0E14] border border-[#232B3A] p-3">
                  <strong className="text-[#F8FAFC]">3.</strong> Toque em{' '}
                  <strong className="text-[#F5B700]">Adicionar</strong> no canto superior direito.
                </li>
              </ol>

              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full min-h-[44px] rounded-xl bg-[#F5B700] hover:bg-[#D9A300] text-[#0B0E14] font-extrabold text-sm transition-colors cursor-pointer"
              >
                Entendi
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
