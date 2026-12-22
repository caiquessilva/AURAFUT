import React from 'react';
import {
  CalendarClock,
  Edit3,
  MapPin,
  ShieldAlert,
  ShieldCheck,
  ShieldPlus,
} from 'lucide-react';
import { DAYS_OF_WEEK, MODALITY_LABELS, Team } from '../types';
import { formatSlotLabel } from '../lib/schedule';
import { CrestAvatar } from './CrestAvatar';
import { SocialLinksRow } from './SocialLinksRow';

const FIFA_SHIELD_CLIP =
  'polygon(50% 0%, 93% 10%, 98% 20%, 96% 68%, 85% 84%, 50% 100%, 15% 84%, 4% 68%, 2% 20%, 7% 10%)';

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
  if (!team) {
    return (
      <section className="rounded-2xl bg-[#151B26] border border-[#232B3A] p-5 sm:p-7">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
          <div className="md:col-span-5 flex justify-center">
            <button
              type="button"
              onClick={onCreateTeam}
              aria-label="Cadastrar meu time"
              className="group relative w-[240px] sm:w-[260px] aspect-[3/3.65] p-[2px] transition-transform active:scale-[0.98] hover:scale-[1.015] focus:outline-none"
              style={{
                clipPath: FIFA_SHIELD_CLIP,
                background:
                  'linear-gradient(155deg, rgba(245,183,0,0.85) 0%, rgba(245,183,0,0.32) 48%, rgba(245,183,0,0.78) 100%)',
              }}
            >
              <div
                className="w-full h-full flex items-center justify-center p-6"
                style={{
                  clipPath: FIFA_SHIELD_CLIP,
                  background: 'var(--fifa-shield-empty-inner)',
                }}
              >
                <div className="w-28 h-28 rounded-2xl bg-[#151B26] border border-dashed border-[#F5B700]/55 flex items-center justify-center group-hover:border-[#F5B700] transition-colors">
                  <ShieldPlus className="w-12 h-12 text-[#F5B700]" />
                </div>
              </div>
            </button>
          </div>

          <div className="md:col-span-7 text-center md:text-left space-y-4">
            <div className="space-y-1.5">
              <p className="text-[11px] font-bold tracking-[0.2em] uppercase text-[#F5B700]">
                AURA PRO · @{username}
              </p>
              <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-wide text-[#F8FAFC] text-balance">
                Cadastre seu time para ativar seu perfil.
              </h1>
              <p className="text-xs sm:text-sm text-[#94A3B8] leading-relaxed max-w-md mx-auto md:mx-0">
                Envie a imagem do time, informe cidade, biografia, redes sociais e os dias e horários disponíveis para jogar.
              </p>
            </div>

            <button
              type="button"
              onClick={onCreateTeam}
              className="w-full sm:w-auto min-h-[48px] px-7 rounded-xl bg-[#F5B700] hover:bg-[#D9A300] text-[#0B0E14] font-bold text-sm inline-flex items-center justify-center gap-2 active:scale-[0.98] transition-all"
            >
              <ShieldPlus className="w-4 h-4" />
              Cadastrar Meu Time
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
    <section className="rounded-2xl bg-[#151B26] border border-[#232B3A] p-4 sm:p-6">
      <div className="grid grid-cols-1 md:grid-cols-12 gap-5 md:gap-8 items-center">
        {/* FIFA Shield Card: STRICTLY the team image/logo, zero text */}
        <div className="md:col-span-5 flex flex-col items-center gap-4">
          <div
            className="relative w-[min(248px,76vw)] sm:w-[268px] lg:w-[280px] aspect-[3/3.65] p-[2px] shrink-0"
            style={{
              clipPath: FIFA_SHIELD_CLIP,
              background:
                'linear-gradient(155deg, #F5B700 0%, #9E7700 45%, #F5D97A 65%, #8C6A00 100%)',
            }}
          >
            <div
              className="w-full h-full flex items-center justify-center p-5"
              style={{
                clipPath: FIFA_SHIELD_CLIP,
                background: 'var(--fifa-shield-inner)',
              }}
            >
              <CrestAvatar
                crestType={team.crestType}
                crestImageUrl={team.crestImageUrl}
                crestBuilder={team.crestBuilder}
                teamName={team.name}
                size="2xl"
                fit="contain"
                frameless
                className="w-36 h-36 sm:w-44 sm:h-44 rounded-2xl"
              />
            </div>
          </div>

          {/* Mobile info cleanly OUTSIDE the image-only card */}
          <div className="flex md:hidden flex-col items-center gap-3 w-full max-w-[310px] text-center">
            <div className="space-y-0.5">
              <h1 className="font-display text-2xl font-extrabold tracking-wide text-[#F8FAFC] leading-tight">
                {team.name}
              </h1>
              <p className="text-xs text-[#94A3B8] flex items-center justify-center gap-1">
                <MapPin className="w-3.5 h-3.5 text-[#10B981] shrink-0" />
                <span>
                  {team.city} · {shortModality}
                </span>
              </p>
            </div>

            <div className="w-full grid grid-cols-4 gap-1.5 text-center">
              <div className="rounded-xl bg-[#0B0E14] border border-[#232B3A] py-2 px-1">
                <span className="block font-mono text-base font-extrabold tabular-nums text-[#10B981]">
                  {winsCount}
                </span>
                <span className="block text-[11px] font-semibold text-[#94A3B8]">
                  Vitórias
                </span>
              </div>
              <div className="rounded-xl bg-[#0B0E14] border border-[#232B3A] py-2 px-1">
                <span className="block font-mono text-base font-extrabold tabular-nums text-[#F5B700]">
                  {drawsCount}
                </span>
                <span className="block text-[11px] font-semibold text-[#94A3B8]">
                  Empates
                </span>
              </div>
              <div className="rounded-xl bg-[#0B0E14] border border-[#232B3A] py-2 px-1">
                <span className="block font-mono text-base font-extrabold tabular-nums text-[#EF4444]">
                  {lossesCount}
                </span>
                <span className="block text-[11px] font-semibold text-[#94A3B8]">
                  Derrotas
                </span>
              </div>
              <div className="rounded-xl bg-[#0B0E14] border border-[#232B3A] py-2 px-1">
                <span className="block font-mono text-base font-extrabold tabular-nums text-[#F8FAFC]">
                  {matchesCount}
                </span>
                <span className="block text-[11px] font-semibold text-[#94A3B8]">
                  Jogos
                </span>
              </div>
            </div>

            {team.bio && (
              <p className="text-xs text-[#CBD5E1] text-center line-clamp-3 leading-relaxed">
                {team.bio}
              </p>
            )}

            {hasSocials && (
              <div>
                <SocialLinksRow
                  instagram={team.instagram}
                  facebook={team.facebook}
                  twitter={team.twitter}
                  compact
                  centered
                />
              </div>
            )}

            {isTeamOwner && (
              <button
                type="button"
                onClick={onEditTeam}
                className="w-full min-h-[44px] px-4 rounded-xl bg-[#0B0E14] border border-[#232B3A] hover:border-[#F5B700]/60 text-xs font-bold text-[#F8FAFC] inline-flex items-center justify-center gap-2 transition-colors"
              >
                <Edit3 className="w-3.5 h-3.5 text-[#F5B700]" />
                Editar Time
              </button>
            )}
          </div>
        </div>

        {/* Desktop Companion Panel */}
        <div className="hidden md:flex md:col-span-7 flex-col justify-between gap-4">
          <div className="space-y-3.5">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[11px] font-bold tracking-[0.2em] uppercase text-[#F5B700]">
                  AURA PRO · Perfil do Time
                </p>
                <h2 className="font-display text-3xl font-extrabold tracking-wide text-[#F8FAFC] truncate mt-0.5">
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
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#10B981]/15 border border-[#10B981]/35 text-[11px] font-bold text-[#10B981] shrink-0">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Validado
                </span>
              )}
              {team.validationStatus === 'rejected' && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#EF4444]/15 border border-[#EF4444]/35 text-[11px] font-bold text-[#EF4444] shrink-0">
                  <ShieldAlert className="w-3.5 h-3.5" />
                  Ajuste pendente
                </span>
              )}
            </div>

            {team.bio && (
              <p className="text-sm text-[#CBD5E1] leading-relaxed">{team.bio}</p>
            )}

            {team.validationStatus === 'rejected' && team.validationNote && (
              <div className="rounded-xl bg-[#EF4444]/10 border border-[#EF4444]/35 px-3.5 py-2.5 text-xs text-[#EF4444]">
                Parecer da organização: {team.validationNote}
              </div>
            )}

            {/* Stats strictly outside the logo card */}
            <div className="grid grid-cols-4 gap-2 text-center">
              <div className="rounded-xl bg-[#0B0E14] border border-[#232B3A] py-2.5 px-2">
                <span className="block font-mono text-lg font-extrabold tabular-nums text-[#10B981]">
                  {winsCount}
                </span>
                <span className="block text-[11px] font-semibold text-[#94A3B8]">
                  Vitórias
                </span>
              </div>
              <div className="rounded-xl bg-[#0B0E14] border border-[#232B3A] py-2.5 px-2">
                <span className="block font-mono text-lg font-extrabold tabular-nums text-[#F5B700]">
                  {drawsCount}
                </span>
                <span className="block text-[11px] font-semibold text-[#94A3B8]">
                  Empates
                </span>
              </div>
              <div className="rounded-xl bg-[#0B0E14] border border-[#232B3A] py-2.5 px-2">
                <span className="block font-mono text-lg font-extrabold tabular-nums text-[#EF4444]">
                  {lossesCount}
                </span>
                <span className="block text-[11px] font-semibold text-[#94A3B8]">
                  Derrotas
                </span>
              </div>
              <div className="rounded-xl bg-[#0B0E14] border border-[#232B3A] py-2.5 px-2">
                <span className="block font-mono text-lg font-extrabold tabular-nums text-[#F8FAFC]">
                  {matchesCount}
                </span>
                <span className="block text-[11px] font-semibold text-[#94A3B8]">
                  Jogos
                </span>
              </div>
            </div>

            <div className="rounded-xl bg-[#0B0E14] border border-[#232B3A] p-3.5 space-y-2">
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
                <div className="flex items-center justify-between gap-2 text-xs pt-2 border-t border-[#232B3A]/70">
                  <span className="text-[#94A3B8]">Mando / Arena</span>
                  <span className="font-medium text-[#F8FAFC] text-right truncate max-w-[65%]">
                    {team.homeVenue}
                  </span>
                </div>
              )}
            </div>

            {hasSocials && (
              <div>
                <SocialLinksRow
                  instagram={team.instagram}
                  facebook={team.facebook}
                  twitter={team.twitter}
                />
              </div>
            )}
          </div>

          <div className="pt-3 border-t border-[#232B3A] flex items-center justify-between gap-3">
            <span className="text-xs text-[#94A3B8] truncate">
              Responsável: <strong className="text-[#F8FAFC]">@{username}</strong>
            </span>
            {isTeamOwner && (
              <button
                type="button"
                onClick={onEditTeam}
                className="min-h-[42px] px-4 rounded-xl bg-[#0B0E14] border border-[#232B3A] hover:border-[#F5B700]/60 text-xs font-bold text-[#F8FAFC] inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0"
              >
                <Edit3 className="w-3.5 h-3.5 text-[#F5B700]" />
                Editar Time
              </button>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
