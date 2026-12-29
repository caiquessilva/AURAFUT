import React, { useEffect, useId, useState } from 'react';
import {
  CalendarClock,
  Edit3,
  MapPin,
  Maximize2,
  Minimize2,
  ShieldAlert,
  ShieldCheck,
  ShieldPlus,
} from 'lucide-react';
import { DAYS_OF_WEEK, MODALITY_LABELS, Team } from '../types';
import { formatSlotLabel } from '../lib/schedule';
import { CrestAvatar } from './CrestAvatar';
import { SocialLinksRow } from './SocialLinksRow';

// Classic underground football club crest silhouette (crown-notched top, winged shoulders, chevron tip)
const SHIELD_OUTER_PATH =
  'M130 6 L160 18 L236 30 C244 32 248 39 248 47 L244 166 C240 226 196 270 130 304 C64 270 20 226 16 166 L12 47 C12 39 16 32 24 30 L100 18 Z';
const SHIELD_MID_PATH =
  'M130 16 L156 27 L228 38 C234 39 237 44 237 50 L233 163 C229 218 190 258 130 291 C70 258 31 218 27 163 L23 50 C23 44 26 39 32 38 L104 27 Z';
const SHIELD_INNER_PATH =
  'M130 24 L153 34 L221 45 C225 46 228 49 228 54 L224 160 C220 211 185 248 130 279 C75 248 40 211 36 160 L32 54 C32 49 35 46 39 45 L107 34 Z';

function UndergroundCrestFrame({
  variant = 'filled',
  idSuffix,
  clippedImageUrl,
  clippedImageAlt,
  imageFit = 'cover',
  onImageError,
  children,
}: {
  variant?: 'filled' | 'empty';
  idSuffix: string;
  clippedImageUrl?: string;
  clippedImageAlt?: string;
  imageFit?: 'cover' | 'contain';
  onImageError?: () => void;
  children?: React.ReactNode;
}) {
  const reactId = useId();
  const safeId = `${idSuffix}-${reactId}`.replace(/[^a-zA-Z0-9_-]/g, '');
  const goldId = `ug-gold-${safeId}`;
  const clipId = `ug-clip-${safeId}`;
  const sheenId = `ug-sheen-${safeId}`;
  const stripeId = `ug-stripe-${safeId}`;
  const isCoverPhoto = Boolean(clippedImageUrl && imageFit === 'cover');

  return (
    <div className="aura-shield-halo relative w-[min(176px,54vw)] sm:w-[228px] lg:w-[244px] aspect-[260/310] shrink-0 select-none">
      <svg
        viewBox="0 0 260 310"
        className="w-full h-full drop-shadow-[0_14px_26px_rgba(0,0,0,0.48)]"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={goldId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#9A6B00" />
            <stop offset="28%" stopColor="#F5B700" />
            <stop offset="52%" stopColor="#FDE68A" />
            <stop offset="76%" stopColor="#C48F00" />
            <stop offset="100%" stopColor="#7C5600" />
          </linearGradient>

          <linearGradient id={sheenId} x1="50%" y1="0%" x2="50%" y2="100%">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.14" />
            <stop offset="38%" stopColor="#F5B700" stopOpacity="0.04" />
            <stop offset="100%" stopColor="#000000" stopOpacity="0.28" />
          </linearGradient>

          <pattern
            id={stripeId}
            width="22"
            height="22"
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(32)"
          >
            <rect width="11" height="22" fill="#F5B700" fillOpacity="0.045" />
          </pattern>

          <clipPath id={clipId}>
            <path d={SHIELD_INNER_PATH} />
          </clipPath>
        </defs>

        {/* Outer forged-gold club crest silhouette */}
        <path
          d={SHIELD_OUTER_PATH}
          fill={variant === 'filled' ? `url(#${goldId})` : 'rgba(245, 183, 0, 0.35)'}
        />

        {/* Dark gunmetal recessed armor channel */}
        <path
          d={SHIELD_MID_PATH}
          style={{ fill: 'var(--app-bg)' }}
          stroke="rgba(253, 230, 138, 0.25)"
          strokeWidth="1"
        />

        {/* Inner crest surface with underground diagonal pitch stripes & subtle field markings */}
        <g clipPath={`url(#${clipId})`}>
          <rect
            x="0"
            y="0"
            width="260"
            height="310"
            style={{
              fill: variant === 'filled' ? 'var(--app-surface)' : 'var(--app-bg-soft)',
            }}
          />
          <rect x="0" y="0" width="260" height="310" fill={`url(#${stripeId})`} />

          {/* Subtle center-pitch geometry (reads football instantly, zero noise) */}
          <line
            x1="28"
            y1="146"
            x2="232"
            y2="146"
            stroke="#F5B700"
            strokeOpacity="0.14"
            strokeWidth="1"
          />
          <circle
            cx="130"
            cy="146"
            r="56"
            fill="none"
            stroke="#F5B700"
            strokeOpacity="0.16"
            strokeWidth="1"
          />
          <path
            d="M84 42 A46 46 0 0 0 176 42"
            fill="none"
            stroke="#F5B700"
            strokeOpacity="0.12"
            strokeWidth="1"
          />
          <path
            d="M90 264 L130 232 L170 264"
            fill="none"
            stroke="#F5B700"
            strokeOpacity="0.18"
            strokeWidth="1.2"
          />

          {/* Uploaded photo clipped cleanly to exact shield contour (zero protruding square corners) */}
          {clippedImageUrl && (
            <image
              href={clippedImageUrl}
              x={isCoverPhoto ? '28' : '46'}
              y={isCoverPhoto ? '22' : '48'}
              width={isCoverPhoto ? '204' : '168'}
              height={isCoverPhoto ? '262' : '196'}
              preserveAspectRatio={isCoverPhoto ? 'xMidYMid slice' : 'xMidYMid meet'}
              onError={onImageError}
            >
              {clippedImageAlt ? <title>{clippedImageAlt}</title> : null}
            </image>
          )}

          {/* Subtle metallic edge vignette when photo fills the shield */}
          <rect
            x="0"
            y="0"
            width="260"
            height="310"
            fill={`url(#${sheenId})`}
            opacity={isCoverPhoto ? 0.55 : 1}
          />
        </g>

        {/* Fine inner crest rim */}
        <path
          d={SHIELD_INNER_PATH}
          fill="none"
          stroke={variant === 'filled' ? `url(#${goldId})` : '#F5B700'}
          strokeOpacity={variant === 'filled' ? 0.65 : 0.45}
          strokeWidth={variant === 'filled' ? 1.5 : 1.2}
          strokeDasharray={variant === 'empty' ? '6 5' : undefined}
        />

        {/* Underground club crest accents: top crown diamond + corner rivets + lower chevron seam */}
        <polygon points="130,13 135,19 130,25 125,19" fill="#FDE68A" opacity="0.95" />
        <circle cx="42" cy="52" r="2.6" fill="#F5B700" opacity="0.82" />
        <circle cx="218" cy="52" r="2.6" fill="#F5B700" opacity="0.82" />
        <path
          d="M114 276 L130 292 L146 276"
          fill="none"
          stroke="#FDE68A"
          strokeOpacity="0.7"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>

      {/* Optical-centered emblem slot strictly inside the shield (ZERO text inside crest) */}
      {!clippedImageUrl && children && (
        <div className="absolute inset-0 flex items-center justify-center pb-[9%] px-[16%]">
          {children}
        </div>
      )}
    </div>
  );
}

interface TeamFifaCardProps {
  team: Team | null;
  username: string;
  isTeamOwner: boolean;
  matchesCount: number;
  winsCount: number;
  drawsCount: number;
  lossesCount: number;
  onCreateTeam: () => void;
  onEditTeam: () => void;
}

function summarizeScheduleLabels(availability: string[]): string[] {
  const ordered = [...availability].sort((a, b) => {
    const dayA = DAYS_OF_WEEK.findIndex((d) => d.key === a.split(':')[0]);
    const dayB = DAYS_OF_WEEK.findIndex((d) => d.key === b.split(':')[0]);
    if (dayA !== dayB) return dayA - dayB;
    return a.localeCompare(b);
  });
  return ordered.map(formatSlotLabel);
}

export function TeamFifaCard({
  team,
  username,
  isTeamOwner,
  matchesCount,
  winsCount,
  drawsCount,
  lossesCount,
  onCreateTeam,
  onEditTeam,
}: TeamFifaCardProps) {
  const [uploadFailed, setUploadFailed] = useState(false);
  const [crestFit, setCrestFit] = useState<'cover' | 'contain'>(() => {
    if (typeof window === 'undefined' || !team?.id) return 'cover';
    return window.localStorage.getItem(`aurafut_crest_fit_${team.id}`) === 'contain'
      ? 'contain'
      : 'cover';
  });

  useEffect(() => {
    setUploadFailed(false);
    if (typeof window === 'undefined' || !team?.id) return;
    setCrestFit(
      window.localStorage.getItem(`aurafut_crest_fit_${team.id}`) === 'contain'
        ? 'contain'
        : 'cover'
    );
  }, [team?.id, team?.crestImageUrl]);

  const toggleCrestFit = () => {
    const next = crestFit === 'cover' ? 'contain' : 'cover';
    setCrestFit(next);
    if (typeof window !== 'undefined' && team?.id) {
      try {
        window.localStorage.setItem(`aurafut_crest_fit_${team.id}`, next);
      } catch {
        // ignore storage quota errors
      }
    }
  };

  if (!team) {
    return (
      <section className="aura-card-gold rounded-2xl bg-[#151B26] border border-[#232B3A] p-3.5 sm:p-6 min-w-0">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-center">
          <div className="md:col-span-5 flex justify-center">
            <button
              type="button"
              onClick={onCreateTeam}
              aria-label="Cadastrar meu time"
              className="group transition-transform active:scale-[0.98] hover:scale-[1.02] focus:outline-none cursor-pointer"
            >
              <UndergroundCrestFrame variant="empty" idSuffix="empty">
                <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl bg-[#0B0E14]/90 border border-dashed border-[#F5B700]/55 flex items-center justify-center group-hover:border-[#F5B700] transition-colors">
                  <ShieldPlus className="w-10 h-10 sm:w-11 sm:h-11 text-[#F5B700]" />
                </div>
              </UndergroundCrestFrame>
            </button>
          </div>

          <div className="md:col-span-7 text-center md:text-left space-y-3">
            <div className="space-y-1">
              <p className="text-xs font-semibold text-[#F5B700]">@{username}</p>
              <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-wide text-[#F8FAFC] text-balance leading-tight">
                Cadastre seu time para ativar o escudo.
              </h1>
              <p className="text-xs sm:text-sm text-[#94A3B8] leading-relaxed max-w-md mx-auto md:mx-0">
                Envie a imagem do clube, cidade, redes sociais e os horários livres para jogar.
              </p>
            </div>

            <button
              type="button"
              onClick={onCreateTeam}
              className="aura-btn-gold w-full sm:w-auto min-h-[44px] px-6 rounded-xl text-[#0B0E14] font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <ShieldPlus className="w-4 h-4" />
              Cadastrar meu time
            </button>
          </div>
        </div>
      </section>
    );
  }

  const shortModality = MODALITY_LABELS[team.preferredFormat].replace('Futebol ', '');
  const scheduleLabels = summarizeScheduleLabels(team.availability || []);
  const hasSocials = Boolean(team.instagram || team.facebook || team.twitter);

  return (
    <section className="aura-card-gold rounded-2xl bg-[#151B26] border border-[#232B3A] p-3.5 sm:p-5 min-w-0">
      <div className="grid grid-cols-1 md:grid-cols-12 gap-4 md:gap-7 items-center">
        {/* Underground Football Crest: STRICTLY the team image/logo, zero text inside */}
        <div className="md:col-span-5 flex flex-col items-center gap-2">
          <UndergroundCrestFrame
            variant="filled"
            idSuffix={team.id.slice(-8)}
            clippedImageUrl={
              team.crestType === 'upload' && team.crestImageUrl && !uploadFailed
                ? team.crestImageUrl
                : undefined
            }
            clippedImageAlt={`Brasão do ${team.name}`}
            imageFit={crestFit}
            onImageError={() => setUploadFailed(true)}
          >
            <CrestAvatar
              crestType={team.crestType === 'upload' && uploadFailed ? 'builder' : team.crestType}
              crestImageUrl={uploadFailed ? undefined : team.crestImageUrl}
              crestBuilder={team.crestBuilder}
              teamName={team.name}
              size="2xl"
              fit="contain"
              frameless
              className="w-full h-full max-w-[116px] max-h-[116px] sm:max-w-[148px] sm:max-h-[148px] drop-shadow-[0_6px_14px_rgba(0,0,0,0.45)]"
            />
          </UndergroundCrestFrame>

          {isTeamOwner && team.crestType === 'upload' && team.crestImageUrl && !uploadFailed && (
            <button
              type="button"
              onClick={toggleCrestFit}
              title={
                crestFit === 'cover'
                  ? 'Encaixar logo inteira dentro do escudo'
                  : 'Preencher todo o escudo com a imagem'
              }
              className="min-h-[28px] px-2.5 rounded-lg bg-[var(--app-bg)] border border-[var(--app-border)] hover:border-[#F5B700]/50 text-[11px] font-medium text-[var(--app-muted)] hover:text-[var(--app-text)] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              {crestFit === 'cover' ? (
                <>
                  <Minimize2 className="w-3 h-3 shrink-0" />
                  <span>Encaixar logo</span>
                </>
              ) : (
                <>
                  <Maximize2 className="w-3 h-3 shrink-0" />
                  <span>Preencher escudo</span>
                </>
              )}
            </button>
          )}

          {/* Compact mobile info cleanly OUTSIDE the shield */}
          <div className="flex md:hidden flex-col items-center gap-2 w-full max-w-[320px] min-w-0 text-center">
            <div className="space-y-0.5 max-w-full min-w-0">
              <h1 className="font-display text-xl sm:text-2xl font-extrabold tracking-wide text-[#F8FAFC] leading-tight break-words">
                {team.name}
              </h1>
              <p className="text-[11px] sm:text-xs text-[#94A3B8] flex items-center justify-center gap-1 min-w-0">
                <MapPin className="w-3.5 h-3.5 text-[#10B981] shrink-0" />
                <span className="truncate">
                  {team.city} · {shortModality}
                </span>
              </p>
            </div>

            <div className="w-full grid grid-cols-4 divide-x divide-[#232B3A] border-y border-[#232B3A] py-1.5 text-center">
              <div className="px-0.5 sm:px-1 min-w-0">
                <span className="block font-mono text-[15px] sm:text-base font-extrabold tabular-nums text-[#10B981] leading-none">
                  {winsCount}
                </span>
                <span className="block text-[10px] sm:text-[11px] font-medium text-[#94A3B8] mt-0.5 truncate">
                  Vitórias
                </span>
              </div>
              <div className="px-0.5 sm:px-1 min-w-0">
                <span className="block font-mono text-[15px] sm:text-base font-extrabold tabular-nums text-[#F5B700] leading-none">
                  {drawsCount}
                </span>
                <span className="block text-[10px] sm:text-[11px] font-medium text-[#94A3B8] mt-0.5 truncate">
                  Empates
                </span>
              </div>
              <div className="px-0.5 sm:px-1 min-w-0">
                <span className="block font-mono text-[15px] sm:text-base font-extrabold tabular-nums text-[#EF4444] leading-none">
                  {lossesCount}
                </span>
                <span className="block text-[10px] sm:text-[11px] font-medium text-[#94A3B8] mt-0.5 truncate">
                  Derrotas
                </span>
              </div>
              <div className="px-0.5 sm:px-1 min-w-0">
                <span className="block font-mono text-[15px] sm:text-base font-extrabold tabular-nums text-[#F8FAFC] leading-none">
                  {matchesCount}
                </span>
                <span className="block text-[10px] sm:text-[11px] font-medium text-[#94A3B8] mt-0.5 truncate">
                  Jogos
                </span>
              </div>
            </div>

            {team.bio && (
              <p className="text-xs text-[#CBD5E1] text-center line-clamp-2 leading-relaxed">
                {team.bio}
              </p>
            )}

            {hasSocials && (
              <SocialLinksRow
                instagram={team.instagram}
                facebook={team.facebook}
                twitter={team.twitter}
                compact
                centered
              />
            )}

            {isTeamOwner && (
              <button
                type="button"
                onClick={onEditTeam}
                className="w-full min-h-[42px] px-4 rounded-xl bg-[#0B0E14] border border-[#232B3A] hover:border-[#F5B700]/60 text-xs font-bold text-[#F8FAFC] inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5 text-[#F5B700]" />
                Editar time
              </button>
            )}
          </div>
        </div>

        {/* Desktop Companion Panel */}
        <div className="hidden md:flex md:col-span-7 flex-col justify-between gap-3.5">
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[#F5B700]">Perfil do clube</p>
                <h2 className="font-display text-3xl font-extrabold tracking-wide text-[#F8FAFC] truncate leading-tight mt-0.5">
                  {team.name}
                </h2>
                <p className="text-xs text-[#94A3B8] mt-0.5 flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-[#10B981] shrink-0" />
                  <span>
                    {team.city} · {shortModality}
                  </span>
                </p>
              </div>

              {team.validationStatus === 'approved' && (
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#10B981] shrink-0">
                  <ShieldCheck className="w-4 h-4" />
                  Validado
                </span>
              )}
              {team.validationStatus === 'rejected' && (
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#EF4444] shrink-0">
                  <ShieldAlert className="w-4 h-4" />
                  Ajuste pendente
                </span>
              )}
            </div>

            {team.bio && (
              <p className="text-sm text-[#CBD5E1] leading-relaxed line-clamp-2">{team.bio}</p>
            )}

            {team.validationStatus === 'rejected' && team.validationNote && (
              <div className="rounded-xl bg-[#EF4444]/10 border border-[#EF4444]/35 px-3 py-2 text-xs text-[#EF4444]">
                Parecer da organização: {team.validationNote}
              </div>
            )}

            {/* Hairline architectural stat strip */}
            <div className="grid grid-cols-4 divide-x divide-[#232B3A] border-y border-[#232B3A] py-2.5 text-center">
              <div className="px-2">
                <span className="block font-mono text-2xl font-extrabold tabular-nums text-[#10B981] leading-none">
                  {winsCount}
                </span>
                <span className="block text-[11px] font-medium text-[#94A3B8] mt-1">
                  Vitórias
                </span>
              </div>
              <div className="px-2">
                <span className="block font-mono text-2xl font-extrabold tabular-nums text-[#F5B700] leading-none">
                  {drawsCount}
                </span>
                <span className="block text-[11px] font-medium text-[#94A3B8] mt-1">
                  Empates
                </span>
              </div>
              <div className="px-2">
                <span className="block font-mono text-2xl font-extrabold tabular-nums text-[#EF4444] leading-none">
                  {lossesCount}
                </span>
                <span className="block text-[11px] font-medium text-[#94A3B8] mt-1">
                  Derrotas
                </span>
              </div>
              <div className="px-2">
                <span className="block font-mono text-2xl font-extrabold tabular-nums text-[#F8FAFC] leading-none">
                  {matchesCount}
                </span>
                <span className="block text-[11px] font-medium text-[#94A3B8] mt-1">
                  Jogos
                </span>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-start justify-between gap-3 text-xs">
                <span className="text-[#94A3B8] flex items-center gap-1.5 shrink-0 pt-0.5">
                  <CalendarClock className="w-3.5 h-3.5 text-[#10B981] shrink-0" />
                  Horários
                </span>
                <span className="font-semibold text-[#F8FAFC] text-right leading-relaxed">
                  {scheduleLabels.length > 0 ? scheduleLabels.join(' · ') : 'A definir'}
                </span>
              </div>

              {team.homeVenue && (
                <div className="flex items-center justify-between gap-2 text-xs pt-1.5 border-t border-[#232B3A]/60">
                  <span className="text-[#94A3B8]">Mando / Arena</span>
                  <span className="font-medium text-[#F8FAFC] text-right truncate max-w-[65%]">
                    {team.homeVenue}
                  </span>
                </div>
              )}
            </div>

            {hasSocials && (
              <SocialLinksRow
                instagram={team.instagram}
                facebook={team.facebook}
                twitter={team.twitter}
              />
            )}
          </div>

          <div className="pt-2.5 border-t border-[#232B3A] flex flex-wrap items-center justify-between gap-2 sm:gap-3">
            <span className="text-xs text-[#94A3B8] truncate min-w-0">
              Responsável: <strong className="text-[#F8FAFC]">@{username}</strong>
            </span>
            {isTeamOwner && (
              <button
                type="button"
                onClick={onEditTeam}
                className="min-h-[36px] sm:min-h-[38px] px-3.5 sm:px-4 rounded-xl bg-[#0B0E14] border border-[#232B3A] hover:border-[#F5B700]/60 text-xs font-bold text-[#F8FAFC] inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5 text-[#F5B700]" />
                Editar time
              </button>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
