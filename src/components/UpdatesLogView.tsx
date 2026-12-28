import { ArrowLeft } from 'lucide-react';
import { APP_UPDATES_LOG } from '../data/updatesLog';

interface UpdatesLogViewProps {
  onBack: () => void;
}

export function UpdatesLogView({ onBack }: UpdatesLogViewProps) {
  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <div>
        <button
          type="button"
          onClick={onBack}
          className="min-h-[40px] px-3.5 rounded-xl bg-[#151B26] border border-[#232B3A] text-xs sm:text-sm font-medium text-[#F8FAFC] inline-flex items-center gap-2 hover:border-[#F5B700]/60 transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4 text-[#F5B700]" />
          Voltar
        </button>
      </div>

      <header className="space-y-2 pb-5 border-b border-[#232B3A]">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#94A3B8]">
          <span className="font-semibold text-[#F5B700]">Novidades do app</span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums">{APP_UPDATES_LOG.length} registros</span>
          <span aria-hidden="true">·</span>
          <span>Atualizado continuamente</span>
        </div>
        <h1 className="font-display text-[32px] sm:text-5xl font-extrabold tracking-wide leading-[1.02] text-[#F8FAFC] text-balance">
          Log de atualizações
        </h1>
        <p className="text-xs sm:text-sm text-[#94A3B8] leading-relaxed max-w-[65ch]">
          Acompanhe cada melhoria que fazemos para deixar o aplicativo mais rápido, claro e seguro no celular e no computador.
        </p>
      </header>

      <section
        aria-label="Atualizações do aplicativo"
        className="aura-card rounded-2xl bg-[#151B26] border border-[#232B3A] px-4 sm:px-7 py-5 sm:py-7"
      >
        <ol className="relative space-y-0">
          {APP_UPDATES_LOG.map((entry, idx) => {
            const isLatest = idx === 0;
            const isLast = idx === APP_UPDATES_LOG.length - 1;
            const numLabel = String(APP_UPDATES_LOG.length - idx).padStart(2, '0');

            return (
              <li
                key={entry.id}
                className={`relative grid grid-cols-[20px_1fr] sm:grid-cols-[24px_1fr] gap-3.5 sm:gap-5 ${
                  isLast ? '' : 'pb-6'
                }`}
              >
                {/* Vertical timeline rail & rotated diamond marker */}
                <div className="relative flex flex-col items-center">
                  <span
                    aria-hidden="true"
                    className={`mt-1.5 w-2.5 h-2.5 rotate-45 shrink-0 transition-colors ${
                      isLatest
                        ? 'bg-[#F5B700] shadow-[0_0_12px_rgba(245,183,0,0.65)]'
                        : 'bg-[#151B26] border border-[#F5B700]/55'
                    }`}
                  />
                  {!isLast && (
                    <span
                      aria-hidden="true"
                      className="w-px flex-1 mt-2 bg-gradient-to-b from-[#232B3A] to-[#232B3A]/45"
                    />
                  )}
                </div>

                {/* Editorial entry content */}
                <article className={`min-w-0 space-y-1.5 ${isLast ? '' : 'pb-6 border-b border-[#232B3A]/70'}`}>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                    <span className="font-mono tabular-nums text-[#94A3B8]">
                      {numLabel}
                    </span>
                    <span aria-hidden="true" className="text-[#94A3B8]/60">·</span>
                    <span
                      className={
                        isLatest
                          ? 'font-semibold text-[#F5B700]'
                          : 'font-medium text-[#94A3B8]'
                      }
                    >
                      {entry.date}
                    </span>
                  </div>

                  <h2 className="font-display text-xl sm:text-2xl font-bold tracking-wide text-[#F8FAFC] leading-snug text-balance">
                    {entry.title}
                  </h2>

                  <p className="text-xs sm:text-sm text-[#CBD5E1] leading-relaxed max-w-[65ch]">
                    {entry.summary}
                  </p>
                </article>
              </li>
            );
          })}
        </ol>
      </section>

      <p className="text-center text-xs text-[#94A3B8] pt-1 pb-2">
        Estamos sempre ajustando o aplicativo para melhorar sua experiência.
      </p>
    </div>
  );
}
