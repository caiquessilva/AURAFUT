import { ArrowUpRight } from 'lucide-react';
import { OFFICIAL_SPONSORS } from '../lib/sponsors';

interface SponsorMarqueeProps {
  variant?: 'default' | 'auth';
  appName?: string;
  onOpenSponsors?: () => void;
}

export function SponsorMarquee({ onOpenSponsors }: SponsorMarqueeProps) {
  return (
    <section
      aria-label="Nossos patrocinadores oficiais"
      className="relative w-full overflow-hidden rounded-2xl border border-[#232B3A] bg-[#07090C] px-3.5 py-3.5 sm:px-5 sm:py-4"
    >
      {/* Subtle gold stadium glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_0%,rgba(245,183,0,0.12),transparent_68%)]"
      />

      {/* Compact single-bar on Tablet+/Web (md+), tidy centered stack on Android/iPhone */}
      <div className="relative z-10 flex flex-col md:flex-row md:items-center md:justify-between gap-3 md:gap-4">
        <h2 className="font-display text-lg sm:text-xl font-extrabold tracking-wide text-[#F8FAFC] leading-tight text-center md:text-left shrink-0">
          Nossos patrocinadores oficiais
        </h2>

        {/* Official sponsor logos only — always side-by-side even on narrow phones */}
        <div className="flex items-center justify-center gap-3.5 sm:gap-5 md:gap-4 shrink-0">
          {OFFICIAL_SPONSORS.map((sponsor) => (
            <div
              key={sponsor.id}
              className={`aura-sponsor-official-card relative w-[74px] h-[74px] min-[400px]:w-[82px] min-[400px]:h-[82px] md:w-[70px] md:h-[70px] lg:w-[76px] lg:h-[76px] aspect-square shrink-0 overflow-hidden bg-black border-2 flex items-center justify-center ${
                sponsor.frameShape === 'circle' ? 'rounded-full' : 'rounded-xl p-1'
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

        {onOpenSponsors && (
          <button
            type="button"
            onClick={onOpenSponsors}
            className="w-full sm:w-auto sm:self-center md:self-auto min-h-[44px] md:min-h-[40px] px-4 rounded-xl bg-[#F5B700] hover:bg-[#D9A300] active:scale-[0.98] text-[#0B0E14] font-extrabold text-xs tracking-wide inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer whitespace-nowrap shrink-0"
          >
            Seja um patrocinador
            <ArrowUpRight className="w-4 h-4 shrink-0" />
          </button>
        )}
      </div>
    </section>
  );
}
