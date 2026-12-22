import { ArrowLeft } from 'lucide-react';
import { APP_UPDATES_LOG } from '../data/updatesLog';

interface UpdatesLogViewProps {
  onBack: () => void;
}

export function UpdatesLogView({ onBack }: UpdatesLogViewProps) {
  return (
    <div className="space-y-5 max-w-2xl mx-auto">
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

      <header className="space-y-1.5">
        <h1 className="font-display text-[28px] sm:text-4xl font-extrabold tracking-wide leading-tight text-[#F8FAFC]">
          Log
        </h1>
        <p className="text-xs sm:text-sm text-[#94A3B8] leading-relaxed">
          Veja o que mudamos para deixar o site mais rápido, bonito e seguro para você.
        </p>
      </header>

      <section
        aria-label="Atualizações do aplicativo"
        className="rounded-2xl bg-[#151B26] border border-[#232B3A] divide-y divide-[#232B3A] overflow-hidden"
      >
        {APP_UPDATES_LOG.map((entry) => (
          <article key={entry.id} className="px-4 sm:px-5 py-4 space-y-1">
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="text-sm sm:text-base font-bold text-[#F8FAFC] leading-snug">
                {entry.title}
              </h2>
              <span className="text-[11px] font-medium text-[#F5B700] whitespace-nowrap shrink-0">
                {entry.date}
              </span>
            </div>
            <p className="text-xs sm:text-sm text-[#CBD5E1] leading-relaxed">
              {entry.summary}
            </p>
          </article>
        ))}
      </section>

      <p className="text-center text-[11px] text-[#94A3B8] pb-2">
        Estamos sempre ajustando o aplicativo para melhorar sua experiência.
      </p>
    </div>
  );
}
