import { useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUpRight,
  Building2,
  Check,
  Copy,
  MessageCircle,
  Store,
} from 'lucide-react';
import { OFFICIAL_SPONSORS } from '../lib/sponsors';
import streetNightImg from '../assets/images/sponsor_street_night_1798480335270.jpg';

type PartnerProfile = 'b2c' | 'b2b';

const CURIOSITY_NOTES = [
  {
    index: '01.',
    title: 'O jogo já acontece toda semana.',
    body: 'Da quebrada ao centro, em toda rodada e de qualquer classe social, o pessoal abre o app antes e depois da bola rolar.',
  },
  {
    index: '02.',
    title: 'Sem prateleira nem pacote pronto.',
    body: 'Nada de copiar e colar o mesmo anúncio para todo mundo. Cada parceria nasce do zero, do tamanho da sua realidade e da sua ideia.',
  },
  {
    index: '03.',
    title: 'O que não colocamos aqui?',
    body: 'Valores, formatos e os espaços abertos na temporada. Isso a gente apresenta direto na conversa, sem enrolação e sem promessa que não dá pra cumprir.',
  },
];

interface SponsorsViewProps {
  appName?: string;
  onBack: () => void;
}

export function SponsorsView({ appName = 'AURA FUT', onBack }: SponsorsViewProps) {
  const [profile, setProfile] = useState<PartnerProfile>('b2c');
  const [whoName, setWhoName] = useState('');
  const [cityOrHandle, setCityOrHandle] = useState('');
  const [copied, setCopied] = useState(false);

  const profileLabel = profile === 'b2b' ? 'Marca ou empresa' : 'Negócio local ou pessoal';

  const whatsappMessage = [
    `Fala! Vi a aba de parcerias do ${appName} e fiquei curioso pra saber como funciona.`,
    `Perfil: ${profileLabel}`,
    whoName.trim() ? `Nome ou marca: ${whoName.trim()}` : null,
    cityOrHandle.trim() ? `Cidade ou @: ${cityOrHandle.trim()}` : null,
    'Quero entender as possibilidades direto por aqui, sem compromisso.',
  ]
    .filter(Boolean)
    .join('\n');

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(whatsappMessage);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2600);
    } catch {
      setCopied(false);
    }
  };

  const scrollToContact = (selectedProfile?: PartnerProfile) => {
    if (selectedProfile) {
      setProfile(selectedProfile);
    }
    const el = document.getElementById('conversa-patrocinio');
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="w-full max-w-4xl mx-auto overflow-x-clip space-y-5 sm:space-y-6 pb-3">
      {/* Compact Top Bar */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 min-h-[40px] px-3.5 rounded-xl bg-[#151B26] border border-[#232B3A] hover:border-[#F5B700]/60 active:scale-[0.98] text-xs sm:text-sm font-medium text-[#F8FAFC] transition-all cursor-pointer whitespace-nowrap shrink-0"
        >
          <ArrowLeft className="w-4 h-4 text-[#F5B700] shrink-0" />
          Voltar
        </button>

        <div className="flex items-center gap-2 text-xs text-[#94A3B8] truncate">
          <span className="font-semibold text-[#F5B700]">Parcerias</span>
          <span aria-hidden="true">·</span>
          <span className="hidden min-[380px]:inline">Conversa direta</span>
        </div>
      </div>

      {/* Hero — Authentic underground night pitch, concise curiosity hook */}
      <section className="relative overflow-hidden rounded-2xl bg-black border border-[#F5B700]/35">
        <img
          src={streetNightImg}
          alt="Quadra urbana de futebol à noite iluminada por refletores dourados com bola clássica na linha"
          referrerPolicy="no-referrer"
          loading="eager"
          decoding="async"
          className="absolute inset-0 w-full h-full object-cover object-center opacity-70 select-none pointer-events-none"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-black via-black/85 to-black/30"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-black/90 via-transparent to-black/40"
        />

        <div className="relative z-10 px-3.5 py-5 sm:px-7 sm:py-8 lg:px-9 lg:py-10 max-w-2xl space-y-2.5 sm:space-y-3.5">
          <p className="text-xs font-semibold tracking-wide text-[#FDE68A]">
            Para todas as quebradas, negócios e marcas
          </p>

          <h1 className="font-display text-[25px] min-[390px]:text-[32px] sm:text-[44px] lg:text-[50px] font-extrabold tracking-wide leading-[1.05] text-white text-balance break-words">
            Enquanto muita marca briga por clique, a sua entra na roda da quadra.
          </h1>

          <p className="text-[13px] sm:text-sm lg:text-[15px] text-zinc-200 leading-relaxed max-w-[54ch]">
            Sem tabela pronta e sem promessa inflada. A gente prefere conversar no WhatsApp e ver o que realmente faz sentido pra quem quer jogar junto.
          </p>

          <div className="pt-1">
            <button
              type="button"
              onClick={() => scrollToContact()}
              className="aura-btn-gold min-h-[46px] px-5 rounded-xl text-[#0B0E14] font-extrabold text-xs sm:text-sm tracking-wide inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
            >
              Puxar conversa
              <ArrowDown className="w-4 h-4 shrink-0" />
            </button>
          </div>
        </div>
      </section>

      {/* Two audiences split — Youthful underground tone, open to all social classes */}
      <section aria-label="Para quem é" className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-display text-2xl sm:text-[28px] font-extrabold tracking-wide text-[#F8FAFC] leading-tight">
            Dois lados, o mesmo campo
          </h2>
          <span className="text-xs text-[#94A3B8]">
            Do corre de bairro à operação nacional
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 border-t border-b border-[#232B3A] divide-y md:divide-y-0 md:divide-x divide-[#232B3A]">
          {/* Local & personal */}
          <div className="py-4 md:py-5 md:pr-6 lg:pr-8 flex flex-col justify-between gap-3 min-w-0">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-xs text-[#94A3B8]">
                <Store className="w-4 h-4 text-[#F5B700] shrink-0" />
                <span className="font-semibold text-[#F8FAFC]">Pessoal e negócio local</span>
              </div>

              <h3 className="font-display text-xl sm:text-2xl font-bold tracking-wide text-[#F8FAFC] leading-snug text-balance">
                Quem vive o futebol de perto
              </h3>

              <p className="text-xs sm:text-sm text-[#94A3B8] leading-relaxed">
                Tem barbearia, loja, lanchonete, trabalha por conta ou só quer fortalecer a cena da sua região? Aqui não precisa ser gigante pra ter presença de respeito.
              </p>
            </div>

            <div className="space-y-2.5 pt-1">
              <p className="text-xs text-[#94A3B8]/90 leading-relaxed">
                Comércio de bairro · Autônomo · Marca independente · Quem fortalece o time
              </p>
              <button
                type="button"
                onClick={() => scrollToContact('b2c')}
                className="min-h-[42px] text-xs sm:text-sm font-bold text-[#F5B700] hover:text-[#FDE68A] inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
              >
                Falar sobre meu negócio
                <ArrowUpRight className="w-4 h-4 shrink-0" />
              </button>
            </div>
          </div>

          {/* Brands & companies */}
          <div className="py-4 md:py-5 md:pl-6 lg:pl-8 flex flex-col justify-between gap-3 min-w-0">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-xs text-[#94A3B8]">
                <Building2 className="w-4 h-4 text-[#10B981] shrink-0" />
                <span className="font-semibold text-[#F8FAFC]">Marcas e empresas</span>
              </div>

              <h3 className="font-display text-xl sm:text-2xl font-bold tracking-wide text-[#F8FAFC] leading-snug text-balance">
                Presença onde anúncio comum é ignorado
              </h3>

              <p className="text-xs sm:text-sm text-[#94A3B8] leading-relaxed">
                O futebol amador conecta públicos de todas as idades e classes sociais toda semana. Conversa séria, formato sob medida e relação direta com quem decide.
              </p>
            </div>

            <div className="space-y-2.5 pt-1">
              <p className="text-xs text-[#94A3B8]/90 leading-relaxed">
                Arenas · Distribuidoras · Vestuário · Alimentos e bebidas · Serviços regionais
              </p>
              <button
                type="button"
                onClick={() => scrollToContact('b2b')}
                className="min-h-[42px] text-xs sm:text-sm font-bold text-[#10B981] hover:opacity-85 inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
              >
                Falar como marca
                <ArrowUpRight className="w-4 h-4 shrink-0" />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* The Curiosity Section ("Pulga atrás da orelha") — Clean hairline list, zero hype/numbers */}
      <section aria-label="Como funciona" className="space-y-3">
        <div className="space-y-0.5">
          <p className="text-xs font-semibold text-[#F5B700]">Antes de mandar mensagem</p>
          <h2 className="font-display text-2xl sm:text-[28px] font-extrabold tracking-wide text-[#F8FAFC] leading-tight">
            Por que a gente não joga preço na tela
          </h2>
        </div>

        <ol className="divide-y divide-[#232B3A] border-t border-b border-[#232B3A]">
          {CURIOSITY_NOTES.map((item) => (
            <li
              key={item.index}
              className="py-3.5 sm:py-4 grid grid-cols-[28px_1fr] sm:grid-cols-[36px_1fr] gap-2.5 sm:gap-4 items-baseline"
            >
              <span className="font-mono text-xs font-semibold text-[#F5B700] tabular-nums">
                {item.index}
              </span>
              <div className="space-y-1 min-w-0">
                <h3 className="font-display text-lg sm:text-xl font-bold tracking-wide text-[#F8FAFC] leading-snug">
                  {item.title}
                </h3>
                <p className="text-xs sm:text-sm text-[#94A3B8] leading-relaxed max-w-[66ch]">
                  {item.body}
                </p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      {/* Official Sponsors Bar — Logos Only */}
      <section
        aria-label="Nossos patrocinadores oficiais"
        className="aura-card rounded-2xl bg-[#07090C] border border-[#232B3A] px-4 py-4 sm:px-6 sm:py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"
      >
        <div className="text-center sm:text-left space-y-0.5 shrink-0">
          <p className="text-xs font-semibold text-[#F5B700]">Quem já está junto</p>
          <h2 className="font-display text-xl sm:text-2xl font-extrabold tracking-wide text-[#F8FAFC] leading-tight">
            Nossos patrocinadores oficiais
          </h2>
        </div>

        <div className="flex items-center justify-center gap-4 sm:gap-6 shrink-0">
          {OFFICIAL_SPONSORS.map((sponsor) => (
            <div
              key={sponsor.id}
              className={`aura-sponsor-official-card relative w-[78px] h-[78px] min-[400px]:w-[88px] min-[400px]:h-[88px] sm:w-[86px] sm:h-[86px] aspect-square shrink-0 overflow-hidden bg-black border-2 flex items-center justify-center ${
                sponsor.frameShape === 'circle' ? 'rounded-full' : 'rounded-2xl p-1.5'
              }`}
            >
              <img
                src={sponsor.imageUrl}
                alt={sponsor.alt}
                referrerPolicy="no-referrer"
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

      {/* Direct WhatsApp Conversation Block — Zero prices, zero unkept promises */}
      <section
        id="conversa-patrocinio"
        className="aura-card-gold rounded-2xl bg-[#151B26] border border-[#F5B700]/45 p-4 sm:p-6 space-y-4 scroll-mt-20"
      >
        <div className="space-y-1 max-w-2xl">
          <p className="text-xs font-semibold text-[#F5B700]">Só no WhatsApp</p>
          <h2 className="font-display text-2xl sm:text-[28px] font-extrabold tracking-wide text-[#F8FAFC] leading-tight text-balance">
            Ficou com a pulga atrás da orelha? Chama a gente.
          </h2>
          <p className="text-xs sm:text-sm text-[#94A3B8] leading-relaxed">
            Manda um oi sem compromisso. Você explica o seu lado, a gente mostra o que tem aberto agora e tudo fica combinado direto na conversa.
          </p>
        </div>

        {/* Profile Segmented Toggle */}
        <div
          role="tablist"
          aria-label="Tipo de parceria"
          className="grid grid-cols-2 p-1 rounded-xl bg-[#0B0E14] border border-[#232B3A] max-w-md"
        >
          <button
            type="button"
            role="tab"
            aria-selected={profile === 'b2c'}
            onClick={() => setProfile('b2c')}
            className={`min-h-[42px] px-3 rounded-lg text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
              profile === 'b2c'
                ? 'bg-[#F5B700] text-[#0B0E14]'
                : 'text-[#94A3B8] hover:text-[#F8FAFC]'
            }`}
          >
            Negócio local
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={profile === 'b2b'}
            onClick={() => setProfile('b2b')}
            className={`min-h-[42px] px-3 rounded-lg text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
              profile === 'b2b'
                ? 'bg-[#F5B700] text-[#0B0E14]'
                : 'text-[#94A3B8] hover:text-[#F8FAFC]'
            }`}
          >
            Marca / empresa
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label
              htmlFor="sponsor-who"
              className="block text-xs font-medium text-[#94A3B8] mb-1"
            >
              Seu nome ou marca (opcional)
            </label>
            <input
              id="sponsor-who"
              type="text"
              maxLength={80}
              value={whoName}
              onChange={(e) => setWhoName(e.target.value)}
              placeholder={profile === 'b2b' ? 'Ex.: Nome da empresa' : 'Ex.: Seu nome ou loja'}
              className="w-full min-h-[46px] px-3.5 rounded-xl bg-[#0B0E14] border border-[#232B3A] text-[16px] sm:text-sm text-[#F8FAFC] placeholder:text-[#94A3B8]/60 focus:outline-none focus:border-[#F5B700] transition-colors"
            />
          </div>

          <div>
            <label
              htmlFor="sponsor-city"
              className="block text-xs font-medium text-[#94A3B8] mb-1"
            >
              Cidade ou @Instagram (opcional)
            </label>
            <input
              id="sponsor-city"
              type="text"
              maxLength={80}
              value={cityOrHandle}
              onChange={(e) => setCityOrHandle(e.target.value)}
              placeholder="Ex.: São Paulo · @seuperfil"
              className="w-full min-h-[46px] px-3.5 rounded-xl bg-[#0B0E14] border border-[#232B3A] text-[16px] sm:text-sm text-[#F8FAFC] placeholder:text-[#94A3B8]/60 focus:outline-none focus:border-[#F5B700] transition-colors"
            />
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5">
          <a
            href={`https://wa.me/?text=${encodeURIComponent(whatsappMessage)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="flex-1 min-h-[46px] px-5 rounded-xl bg-[#10B981] hover:bg-[#059669] active:scale-[0.98] text-[#0B0E14] font-extrabold text-xs sm:text-sm inline-flex items-center justify-center gap-2 transition-all whitespace-nowrap"
          >
            <MessageCircle className="w-4 h-4 shrink-0" />
            <span>Chamar no WhatsApp</span>
          </a>

          <button
            type="button"
            onClick={handleCopy}
            className="min-h-[46px] px-5 rounded-xl bg-[#0B0E14] border border-[#232B3A] hover:border-[#F5B700]/60 text-[#F8FAFC] font-bold text-xs sm:text-sm inline-flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
          >
            {copied ? <Check className="w-4 h-4 text-[#10B981] shrink-0" /> : <Copy className="w-4 h-4 text-[#F5B700] shrink-0" />}
            {copied ? 'Mensagem copiada' : 'Copiar mensagem'}
          </button>
        </div>

        <p className="text-xs text-[#94A3B8]">
          Não exibimos valores nem promessas fechadas no site. Qualquer parceria é alinhada exclusivamente pelo WhatsApp.
        </p>
      </section>
    </div>
  );
}
