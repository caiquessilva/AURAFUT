import { useState } from 'react';
import {
  ArrowLeft,
  ArrowUpRight,
  Check,
  CheckCircle2,
  Copy,
  Crown,
  Flame,
  MessageCircle,
  ShieldCheck,
  Smartphone,
  Trophy,
  Users,
} from 'lucide-react';
import { OFFICIAL_SPONSORS } from '../lib/sponsors';
import stadiumBackdropImg from '../assets/images/aura_anime_stadium_gold_1797970986244.jpg';

interface SponsorshipTier {
  id: string;
  name: string;
  badge: string;
  summary: string;
  featured?: boolean;
  Icon: typeof Crown;
  benefits: string[];
}

const SPONSORSHIP_TIERS: SponsorshipTier[] = [
  {
    id: 'apoiador',
    name: 'Apoiador Oficial',
    badge: 'Entrada',
    summary: 'Presença fixa junto à comunidade que acessa o app toda semana.',
    Icon: ShieldCheck,
    benefits: [
      'Logo no card Nossos patrocinadores oficiais',
      'Exibição na tela inicial e no cadastro',
      'Acesso direto aos times participantes',
    ],
  },
  {
    id: 'master',
    name: 'Patrocínio Master',
    badge: 'Destaque',
    summary: 'Visibilidade máxima para colocar sua marca no centro de cada rodada.',
    featured: true,
    Icon: Crown,
    benefits: [
      'Logo em posição principal no rodapé e nos torneios',
      'Destaque na abertura da temporada e finais',
      'Associação aos avisos e cards de partida',
      'Prioridade em copas e edições especiais',
    ],
  },
  {
    id: 'torneio',
    name: 'Cota Torneio & Arena',
    badge: 'Por copa',
    summary: 'Ligue sua marca a uma copa, bairro ou ginásio específico.',
    Icon: Trophy,
    benefits: [
      'Nome vinculado à copa ou arena sede',
      'Destaque na tabela e agenda de jogos',
      'Divulgação entre todos os capitães inscritos',
    ],
  },
];

const IMPACT_PILLARS = [
  {
    Icon: Users,
    title: 'Público real em quadra',
    description:
      'Capitães, atletas e torcida acompanhando Futsal, Society e Campo direto pelo celular.',
  },
  {
    Icon: Flame,
    title: 'Presença em cada rodada',
    description:
      'Sua logo aparece toda vez que abrem o app para conferir jogos, tabela e avisos.',
  },
  {
    Icon: Smartphone,
    title: 'Android, iPhone e Web',
    description:
      'Exibição nítida no app instalável e no navegador, adaptada a qualquer tamanho de tela.',
  },
];

interface SponsorsViewProps {
  appName?: string;
  onBack: () => void;
}

export function SponsorsView({ appName = 'AURA FUT', onBack }: SponsorsViewProps) {
  const [selectedTierId, setSelectedTierId] = useState<string>('master');
  const [companyName, setCompanyName] = useState('');
  const [contactInfo, setContactInfo] = useState('');
  const [copied, setCopied] = useState(false);

  const selectedTier =
    SPONSORSHIP_TIERS.find((t) => t.id === selectedTierId) || SPONSORSHIP_TIERS[1];

  const proposalText = [
    `Olá! Quero ser patrocinador do ${appName}.`,
    companyName.trim() ? `Empresa/Marca: ${companyName.trim()}` : null,
    `Cota de interesse: ${selectedTier.name}`,
    contactInfo.trim() ? `Contato/Instagram: ${contactInfo.trim()}` : null,
    'Gostaria de saber os valores e fechar nossa parceria.',
  ]
    .filter(Boolean)
    .join('\n');

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(proposalText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2600);
    } catch {
      setCopied(false);
    }
  };

  const scrollToProposal = () => {
    const el = document.getElementById('proposta-patrocinio');
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="w-full max-w-4xl mx-auto overflow-x-clip space-y-5 sm:space-y-7 pb-3">
      {/* Compact Top Bar */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 min-h-[40px] px-3.5 rounded-xl bg-[#151B26] border border-[#232B3A] hover:border-[#F5B700]/60 active:scale-[0.98] text-xs sm:text-sm font-medium text-[#F8FAFC] transition-all cursor-pointer shrink-0"
        >
          <ArrowLeft className="w-4 h-4 text-[#F5B700] shrink-0" />
          Voltar
        </button>

        <span className="text-[11px] font-extrabold uppercase tracking-[0.16em] text-[#F5B700] truncate">
          Parcerias · {appName}
        </span>
      </div>

      {/* Compact Editorial Hero */}
      <section className="relative overflow-hidden rounded-2xl bg-black border border-[#F5B700]/40 shadow-[0_18px_44px_rgba(0,0,0,0.45)]">
        <img
          src={stadiumBackdropImg}
          alt=""
          aria-hidden="true"
          className="solo-stadium-img absolute inset-0 w-full h-full object-cover object-center opacity-55 select-none pointer-events-none"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-black via-black/84 to-black/50"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-black via-transparent to-black/35"
        />
        <div aria-hidden="true" className="solo-mist-layer absolute inset-0 pointer-events-none" />
        <div aria-hidden="true" className="solo-speed-beam" />

        <div className="relative z-10 px-4 py-6 sm:px-7 sm:py-8 lg:px-10 lg:py-10 max-w-2xl space-y-3.5 sm:space-y-4">
          <div className="inline-flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-[0.18em] text-[#FDE68A]">
            <span className="w-5 h-[2px] bg-[#F5B700] shrink-0" aria-hidden="true" />
            <span>Seja um patrocinador</span>
          </div>

          <h1 className="solo-headline-aura font-display text-[32px] min-[400px]:text-4xl sm:text-[44px] lg:text-[52px] font-extrabold tracking-wide leading-[1.0] text-white text-balance">
            Sua marca no centro de cada rodada.
          </h1>

          <p className="text-xs sm:text-sm lg:text-[15px] text-zinc-200/90 leading-relaxed max-w-xl">
            Associe sua empresa à liga de Futsal, Society e Campo com visibilidade contínua no celular e no computador.
          </p>

          <div className="flex flex-col min-[420px]:flex-row flex-wrap items-stretch min-[420px]:items-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={scrollToProposal}
              className="solo-cta-google min-h-[46px] px-5 rounded-xl text-[#0B0E14] font-extrabold text-xs sm:text-sm tracking-wide inline-flex items-center justify-center gap-1.5 hover:brightness-105 active:scale-[0.98] transition-all cursor-pointer whitespace-nowrap"
            >
              Quero patrocinar
              <ArrowUpRight className="w-4 h-4 shrink-0" />
            </button>

            <a
              href="#cotas-patrocinio"
              className="min-h-[46px] px-5 rounded-xl bg-black/75 border border-[#F5B700]/45 hover:border-[#F5B700] text-white font-bold text-xs sm:text-sm inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
            >
              Ver cotas
            </a>
          </div>
        </div>
      </section>

      {/* Compact Official Sponsors Bar — Logos Only */}
      <section className="rounded-2xl bg-[#07090C] border border-[#232B3A] px-4 py-4 sm:px-6 sm:py-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="text-center sm:text-left space-y-0.5 shrink-0">
          <p className="text-[11px] font-extrabold uppercase tracking-[0.18em] text-[#F5B700]">
            Quem já está em campo
          </p>
          <h2 className="font-display text-xl sm:text-2xl font-extrabold tracking-wide text-[#F8FAFC] leading-tight">
            Nossos patrocinadores oficiais
          </h2>
        </div>

        <div className="flex items-center justify-center gap-5 sm:gap-7 shrink-0">
          {OFFICIAL_SPONSORS.map((sponsor) => (
            <div
              key={sponsor.id}
              className={`aura-sponsor-official-card relative w-[84px] h-[84px] min-[400px]:w-24 min-[400px]:h-24 sm:w-[92px] sm:h-[92px] aspect-square shrink-0 overflow-hidden bg-black border-2 flex items-center justify-center ${
                sponsor.frameShape === 'circle' ? 'rounded-full' : 'rounded-2xl p-1.5'
              }`}
            >
              <img
                src={sponsor.imageUrl}
                alt={sponsor.alt}
                loading="eager"
                decoding="async"
                className={`relative z-10 w-full h-full select-none pointer-events-none ${
                  sponsor.imgFit === 'cover' ? 'object-cover' : 'object-contain'
                } ${sponsor.scaleClass} ${sponsor.imgClass}`}
              />
            </div>
          ))}
        </div>
      </section>

      {/* Compact Impact Pillars (horizontal rows on mobile, 3 open columns on Web) */}
      <section className="space-y-3.5 sm:space-y-4">
        <div className="space-y-0.5">
          <p className="text-[11px] font-extrabold uppercase tracking-[0.18em] text-[#10B981]">
            Por que patrocinar
          </p>
          <h2 className="font-display text-xl sm:text-2xl font-extrabold tracking-wide text-[#F8FAFC]">
            Presença forte dentro e fora da quadra
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 md:gap-6 pt-3 border-t border-[#232B3A]">
          {IMPACT_PILLARS.map(({ Icon, title, description }) => (
            <div
              key={title}
              className="flex items-start gap-3 md:flex-col md:gap-2 min-w-0"
            >
              <div className="w-9 h-9 rounded-xl bg-[#151B26] border border-[#F5B700]/40 flex items-center justify-center shrink-0">
                <Icon className="w-[18px] h-[18px] text-[#F5B700]" />
              </div>
              <div className="min-w-0 space-y-0.5">
                <h3 className="font-display text-lg sm:text-xl font-bold tracking-wide text-[#F8FAFC] leading-tight">
                  {title}
                </h3>
                <p className="text-xs sm:text-sm text-[#94A3B8] leading-relaxed">
                  {description}
                </p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Compact Selectable Sponsorship Tiers */}
      <section id="cotas-patrocinio" className="space-y-3.5 sm:space-y-4 scroll-mt-20">
        <div className="space-y-0.5">
          <p className="text-[11px] font-extrabold uppercase tracking-[0.18em] text-[#F5B700]">
            Formatos de parceria
          </p>
          <h2 className="font-display text-xl sm:text-2xl font-extrabold tracking-wide text-[#F8FAFC]">
            Escolha a cota ideal para sua empresa
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 sm:gap-4 items-stretch">
          {SPONSORSHIP_TIERS.map((tier) => {
            const Icon = tier.Icon;
            const isSelected = selectedTierId === tier.id;
            return (
              <button
                key={tier.id}
                type="button"
                onClick={() => {
                  setSelectedTierId(tier.id);
                  scrollToProposal();
                }}
                className={`w-full text-left rounded-2xl p-4 sm:p-5 border flex flex-col gap-3 transition-all cursor-pointer active:scale-[0.99] ${
                  isSelected
                    ? 'bg-[#151B26] border-[#F5B700] shadow-[0_10px_28px_rgba(245,183,0,0.14)]'
                    : tier.featured
                    ? 'bg-[#151B26] border-[#F5B700]/55 hover:border-[#F5B700]'
                    : 'bg-[#151B26] border-[#232B3A] hover:border-[#F5B700]/50'
                }`}
              >
                <div className="flex items-center justify-between gap-2.5">
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                      isSelected || tier.featured
                        ? 'bg-[#F5B700] text-[#0B0E14]'
                        : 'bg-[#0B0E14] border border-[#F5B700]/35 text-[#F5B700]'
                    }`}
                  >
                    <Icon className="w-[18px] h-[18px]" />
                  </div>
                  <span
                    className={`text-[11px] font-extrabold uppercase tracking-[0.14em] ${
                      tier.featured ? 'text-[#F5B700]' : 'text-[#94A3B8]'
                    }`}
                  >
                    {tier.badge}
                  </span>
                </div>

                <div className="space-y-1">
                  <h3 className="font-display text-xl sm:text-2xl font-extrabold tracking-wide text-[#F8FAFC] leading-tight">
                    {tier.name}
                  </h3>
                  <p className="text-xs text-[#94A3B8] leading-relaxed">{tier.summary}</p>
                </div>

                <ul className="space-y-1.5 flex-1">
                  {tier.benefits.map((benefit) => (
                    <li
                      key={benefit}
                      className="flex items-start gap-2 text-xs text-[#CBD5E1] leading-snug"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#10B981] shrink-0 mt-0.5" />
                      <span>{benefit}</span>
                    </li>
                  ))}
                </ul>

                <div
                  className={`mt-auto min-h-[44px] rounded-xl px-3.5 text-xs font-extrabold uppercase tracking-[0.08em] flex items-center justify-center gap-1.5 transition-colors ${
                    isSelected
                      ? 'bg-[#F5B700] text-[#0B0E14]'
                      : 'bg-[#0B0E14] border border-[#232B3A] text-[#F8FAFC]'
                  }`}
                >
                  {isSelected ? 'Selecionada' : 'Escolher cota'}
                  <ArrowUpRight className="w-4 h-4 shrink-0" />
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Compact Direct Proposal Section (16px inputs on mobile prevent iOS Safari zoom) */}
      <section
        id="proposta-patrocinio"
        className="rounded-2xl bg-[#151B26] border border-[#F5B700]/45 p-4 sm:p-6 space-y-4 scroll-mt-20"
      >
        <div className="space-y-1 max-w-2xl">
          <p className="text-[11px] font-extrabold uppercase tracking-[0.18em] text-[#F5B700]">
            Fale direto com a organização
          </p>
          <h2 className="font-display text-xl sm:text-2xl font-extrabold tracking-wide text-[#F8FAFC] leading-tight">
            Feche sua parceria em minutos
          </h2>
          <p className="text-xs sm:text-sm text-[#94A3B8] leading-relaxed">
            Cota atual: <strong className="text-[#F8FAFC]">{selectedTier.name}</strong>. Envie a proposta pronta pelo WhatsApp ou copie a mensagem.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-[#94A3B8] mb-1">
              Empresa ou marca (opcional)
            </label>
            <input
              type="text"
              maxLength={80}
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              placeholder="Ex.: Barbearia do Bairro"
              className="w-full min-h-[46px] px-3.5 rounded-xl bg-[#0B0E14] border border-[#232B3A] text-[16px] sm:text-sm text-[#F8FAFC] placeholder:text-[#94A3B8]/60 focus:outline-none focus:border-[#F5B700] transition-colors"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#94A3B8] mb-1">
              WhatsApp ou Instagram (opcional)
            </label>
            <input
              type="text"
              maxLength={80}
              value={contactInfo}
              onChange={(e) => setContactInfo(e.target.value)}
              placeholder="Ex.: @suaempresa"
              className="w-full min-h-[46px] px-3.5 rounded-xl bg-[#0B0E14] border border-[#232B3A] text-[16px] sm:text-sm text-[#F8FAFC] placeholder:text-[#94A3B8]/60 focus:outline-none focus:border-[#F5B700] transition-colors"
            />
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5">
          <a
            href={`https://wa.me/?text=${encodeURIComponent(proposalText)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="flex-1 min-h-[46px] px-4 rounded-xl bg-[#10B981] hover:bg-[#059669] active:scale-[0.98] text-[#0B0E14] font-extrabold text-xs sm:text-sm inline-flex items-center justify-center gap-2 transition-all text-center"
          >
            <MessageCircle className="w-4 h-4 shrink-0" />
            <span>Enviar no WhatsApp</span>
          </a>

          <button
            type="button"
            onClick={handleCopy}
            className="min-h-[46px] px-4 rounded-xl bg-[#F5B700] hover:bg-[#D9A300] active:scale-[0.98] text-[#0B0E14] font-extrabold text-xs sm:text-sm inline-flex items-center justify-center gap-2 transition-all cursor-pointer whitespace-nowrap"
          >
            {copied ? <Check className="w-4 h-4 shrink-0" /> : <Copy className="w-4 h-4 shrink-0" />}
            {copied ? 'Copiada!' : 'Copiar proposta'}
          </button>
        </div>
      </section>
    </div>
  );
}
