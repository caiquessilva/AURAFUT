import { useState } from 'react';
import {
  ArrowUpRight,
  Check,
  Copy,
  Crown,
  Flame,
  MapPin,
  MessageCircle,
  Shirt,
  Sparkles,
  Trophy,
  X,
} from 'lucide-react';

interface SponsorSlot {
  id: string;
  label: string;
  tag: string;
  Icon: typeof Crown;
}

const SPONSOR_SLOTS: SponsorSlot[] = [
  { id: 'master', label: 'SUA MARCA AQUI', tag: 'Patrocínio Master', Icon: Crown },
  { id: 'jersey', label: 'CAMISA OFICIAL', tag: 'Estampa no uniforme', Icon: Shirt },
  { id: 'arena', label: 'ARENA PARCEIRA', tag: 'Placa & campo sede', Icon: MapPin },
  { id: 'trophy', label: 'TROFÉU DA TEMPORADA', tag: 'Naming rights', Icon: Trophy },
  { id: 'gear', label: 'MATERIAL ESPORTIVO', tag: 'Bolas & chuteiras', Icon: Flame },
  { id: 'energy', label: 'HIDRATAÇÃO & ENERGIA', tag: 'Apoio oficial', Icon: Sparkles },
];

const PARALLAX_STATEMENTS: string[] = [
  'SUA MARCA NO CENTRO DO JOGO',
  'FUTSAL · SOCIETY · CAMPO',
  'DESTAQUE NA TABELA & NOS AVISOS',
  'PÚBLICO REAL DENTRO DE QUADRA',
  'VISIBILIDADE EM CADA RODADA',
  'COTA DE PATROCÍNIO ABERTA',
];

const SPONSOR_TIERS = [
  {
    name: 'Patrocínio Master',
    detail: 'Presença principal no cabeçalho do torneio, faixa de abertura e cards de partida.',
  },
  {
    name: 'Cota Torneio & Arena',
    detail: 'Seu nome na taça, na página da tabela e em todos os avisos enviados aos capitães.',
  },
  {
    name: 'Apoiador Oficial',
    detail: 'Destaque fixo no painel de patrocinadores com acesso direto ao seu Instagram ou site.',
  },
];

interface SponsorMarqueeProps {
  variant?: 'default' | 'auth';
  appName?: string;
}

export function SponsorMarquee({
  variant = 'default',
  appName = 'AURA FUT',
}: SponsorMarqueeProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [selectedSlot, setSelectedSlot] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const handleOpenModal = (slotLabel?: string) => {
    setSelectedSlot(slotLabel || null);
    setCopied(false);
    setModalOpen(true);
  };

  const proposalMessage = `Olá! Tenho interesse em patrocinar o ${appName}${
    selectedSlot ? ` (${selectedSlot})` : ''
  } e destacar minha marca nos campeonatos.`;

  const handleCopyProposal = async () => {
    try {
      await navigator.clipboard.writeText(proposalMessage);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2600);
    } catch {
      setCopied(false);
    }
  };

  return (
    <>
      <section
        aria-label="Espaço para patrocinadores"
        className={`relative w-full overflow-hidden border-y border-[#232B3A] bg-[#07090C] ${
          variant === 'auth' ? 'py-7 sm:py-9' : 'rounded-2xl border py-6 sm:py-7'
        }`}
      >
        {/* Subtle gold stadium light wash */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_0%,rgba(245,183,0,0.12),transparent_62%)]"
        />

        {/* Header Row */}
        <div
          className={`relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5 ${
            variant === 'auth' ? 'max-w-7xl mx-auto px-5 sm:px-10 lg:px-12' : 'px-4 sm:px-6'
          }`}
        >
          <div className="space-y-0.5 min-w-0">
            <p className="text-[11px] font-extrabold uppercase tracking-[0.2em] text-[#F5B700]">
              Vitrine de Patrocinadores
            </p>
            <p className="font-display text-xl sm:text-2xl font-extrabold tracking-wide text-[#F8FAFC] leading-tight">
              Coloque sua marca onde o jogo acontece.
            </p>
          </div>

          <button
            type="button"
            onClick={() => handleOpenModal()}
            className="self-start sm:self-auto min-h-[40px] px-4 rounded-xl bg-[#F5B700] hover:bg-[#D9A300] text-[#0B0E14] font-extrabold text-xs tracking-wide inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            Quero patrocinar
            <ArrowUpRight className="w-4 h-4 shrink-0" />
          </button>
        </div>

        {/* Track 1: Primary Prestige Sponsor Slots (leftward pure CSS loop) */}
        <div className="aura-marquee-viewport py-1.5">
          <div className="aura-marquee-track-left gap-3 sm:gap-4 pr-3 sm:pr-4">
            {[0, 1].map((dup) => (
              <div
                key={`primary-${dup}`}
                aria-hidden={dup === 1}
                className="flex items-stretch gap-3 sm:gap-4 shrink-0"
              >
                {SPONSOR_SLOTS.map(({ id, label, tag, Icon }) => (
                  <button
                    key={`${dup}-${id}`}
                    type="button"
                    tabIndex={dup === 1 ? -1 : 0}
                    onClick={() => handleOpenModal(label)}
                    className="aura-sponsor-slot group min-w-[205px] sm:min-w-[240px] px-4 sm:px-5 py-3 sm:py-3.5 rounded-xl bg-[#151B26] border border-[#232B3A] flex items-center gap-3.5 text-left cursor-pointer shrink-0"
                  >
                    <span className="w-9 h-9 sm:w-10 sm:h-10 rounded-lg bg-[#0B0E14] border border-[#F5B700]/35 flex items-center justify-center shrink-0 group-hover:bg-[#F5B700] group-hover:border-[#F5B700] transition-colors">
                      <Icon className="w-4 h-4 sm:w-[18px] sm:h-[18px] text-[#F5B700] group-hover:text-[#0B0E14] transition-colors" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block font-display text-lg sm:text-xl font-extrabold tracking-[0.06em] text-[#F8FAFC] leading-none whitespace-nowrap">
                        {label}
                      </span>
                      <span className="block text-[11px] text-[#94A3B8] mt-1 whitespace-nowrap">
                        {tag}
                      </span>
                    </span>
                  </button>
                ))}
              </div>
            ))}
          </div>
        </div>

        {/* Track 2: Counter-scrolling kinetic depth banner (rightward pure CSS loop) */}
        <div className="aura-marquee-viewport mt-3.5 pt-3 border-t border-[#232B3A]/70">
          <div className="aura-marquee-track-right items-center gap-6 sm:gap-8 pr-6 sm:pr-8">
            {[0, 1].map((dup) => (
              <div
                key={`secondary-${dup}`}
                aria-hidden={dup === 1}
                className="flex items-center gap-6 sm:gap-8 shrink-0"
              >
                {PARALLAX_STATEMENTS.map((text, idx) => (
                  <span key={`${dup}-${idx}`} className="inline-flex items-center gap-6 sm:gap-8 shrink-0">
                    <span
                      className={`font-display text-lg sm:text-2xl font-extrabold uppercase whitespace-nowrap leading-none ${
                        idx % 2 === 0
                          ? 'aura-marquee-outline'
                          : 'text-[#94A3B8] tracking-[0.1em]'
                      }`}
                    >
                      {text}
                    </span>
                    <span
                      aria-hidden="true"
                      className="w-1.5 h-1.5 rotate-45 bg-[#F5B700] shrink-0"
                    />
                  </span>
                ))}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Clean Sponsor Inquiry Modal */}
      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Patrocine o AURA FUT"
          className="fixed inset-0 z-[100] bg-[#0B0E14]/85 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl bg-[#151B26] border border-[#232B3A] p-5 sm:p-6 space-y-5 max-h-[90dvh] overflow-y-auto pb-[calc(1.5rem+env(safe-area-inset-bottom,0px))]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <p className="text-[11px] font-extrabold uppercase tracking-[0.18em] text-[#F5B700]">
                  Parceria Comercial
                </p>
                <h3 className="font-display text-2xl sm:text-3xl font-extrabold text-[#F8FAFC] leading-tight">
                  Destaque sua marca no {appName}
                </h3>
                {selectedSlot && (
                  <p className="text-xs text-[#94A3B8]">
                    Cota selecionada: <strong className="text-[#F8FAFC]">{selectedSlot}</strong>
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Fechar"
                className="w-9 h-9 rounded-xl bg-[#0B0E14] border border-[#232B3A] inline-flex items-center justify-center text-[#94A3B8] hover:text-[#F8FAFC] shrink-0 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2.5">
              {SPONSOR_TIERS.map((tier) => (
                <div
                  key={tier.name}
                  className="rounded-xl bg-[#0B0E14] border border-[#232B3A] p-3.5 space-y-1"
                >
                  <p className="text-sm font-bold text-[#F5B700]">{tier.name}</p>
                  <p className="text-xs text-[#CBD5E1] leading-relaxed">{tier.detail}</p>
                </div>
              ))}
            </div>

            <p className="text-xs text-[#94A3B8] leading-relaxed">
              Copie a mensagem pronta abaixo e envie para a organização da liga fechar sua cota exclusiva de exposição.
            </p>

            <div className="flex flex-col sm:flex-row gap-2.5">
              <a
                href={`https://wa.me/?text=${encodeURIComponent(proposalMessage)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 min-h-[46px] px-4 rounded-xl bg-[#10B981] hover:bg-[#059669] text-[#0B0E14] font-extrabold text-sm inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
              >
                <MessageCircle className="w-4 h-4" />
                Enviar no WhatsApp
              </a>
              <button
                type="button"
                onClick={handleCopyProposal}
                className="min-h-[46px] px-4 rounded-xl bg-[#F5B700] hover:bg-[#D9A300] text-[#0B0E14] font-extrabold text-sm inline-flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
              >
                {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                {copied ? 'Copiado!' : 'Copiar mensagem'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
