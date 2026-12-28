import React, { useMemo } from 'react';
import {
  Bell,
  Calendar as CalendarIcon,
  Plus,
  Shuffle,
  Ticket,
  Trophy,
  Users,
} from 'lucide-react';
import { Championship, MatchItem, Team, UserPublic } from '../types';
import { TeamFifaCard } from './TeamFifaCard';
import { SponsorMarquee } from './SponsorMarquee';
import { PWAInstallButton } from './PWAInstallButton';
import { getMatchOutcome } from '../lib/schedule';

interface HomeViewProps {
  uid: string;
  userPublic: UserPublic;
  team: Team | null;
  championships: Championship[];
  myMatches: MatchItem[];
  registeredTeamsCount: number;
  unreadCount?: number;
  isAuraAuthorized: boolean;
  auraModeActive: boolean;
  onSwitchAuraMode: (active: boolean) => void;
  onCreateTeam: () => void;
  onEditTeam: () => void;
  onOpenChampionships: () => void;
  onOpenOpenChampionships: () => void;
  onCreateChampionship: () => void;
  onOpenTeamsDirectory: () => void;
  onOpenAgenda: () => void;
  onOpenNotifications: () => void;
  onOpenSponsors: () => void;
  onOpenRachao: () => void;
}

export function HomeView({
  uid,
  userPublic,
  team,
  championships,
  myMatches,
  registeredTeamsCount,
  unreadCount = 0,
  isAuraAuthorized,
  auraModeActive,
  onSwitchAuraMode,
  onCreateTeam,
  onEditTeam,
  onOpenChampionships,
  onOpenOpenChampionships,
  onCreateChampionship,
  onOpenTeamsDirectory,
  onOpenAgenda,
  onOpenNotifications,
  onOpenSponsors,
  onOpenRachao,
}: HomeViewProps) {
  const isTeamOwner = Boolean(team && team.ownerId === uid);
  const showAuraView = auraModeActive && isAuraAuthorized;

  const openChampionshipsCount = useMemo(
    () => championships.filter((c) => c.status === 'open').length,
    [championships]
  );

  const organizedChampsCount = useMemo(
    () => championships.filter((c) => c.organizerId === uid).length,
    [championships, uid]
  );

  const ongoingOrganizedCount = useMemo(
    () => championships.filter((c) => c.organizerId === uid && c.status === 'ongoing').length,
    [championships, uid]
  );

  const finishedMatches = useMemo(
    () => myMatches.filter((m) => m.status === 'finished'),
    [myMatches]
  );

  const upcomingMatches = useMemo(
    () => myMatches.filter((m) => m.status === 'scheduled'),
    [myMatches]
  );

  const { wins, draws, losses } = useMemo(() => {
    let w = 0;
    let d = 0;
    let l = 0;
    if (!team) return { wins: 0, draws: 0, losses: 0 };
    for (const m of finishedMatches) {
      const isHome = m.homeTeamId === team.id;
      const outcome = getMatchOutcome(m);
      if (outcome.isDraw) d += 1;
      else if (isHome ? outcome.homeWon : outcome.awayWon) w += 1;
      else if (isHome ? outcome.awayWon : outcome.homeWon) l += 1;
    }
    return { wins: w, draws: d, losses: l };
  }, [finishedMatches, team]);

  const myChampionshipsCount = useMemo(
    () => (team ? championships.filter((c) => c.teamIds.includes(team.id)).length : 0),
    [championships, team]
  );

  if (showAuraView) {
    return (
      <div className="space-y-5 max-w-4xl mx-auto">
        <section className="aura-card-gold rounded-2xl bg-[#151B26] border border-[#F5B700]/35 p-5 sm:p-6 space-y-5">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="font-display text-xl sm:text-2xl font-extrabold tracking-[0.14em] uppercase text-[#F5B700] leading-tight">
                AURA <span className="text-[#F8FAFC] tracking-[0.06em] text-base sm:text-lg font-bold">· Criador de Campeonatos</span>
              </p>
              <p className="text-xs text-[#94A3B8] truncate mt-0.5">
                Organizador @{userPublic.username}
              </p>
            </div>

            <button
              type="button"
              onClick={() => onSwitchAuraMode(false)}
              className="min-h-[38px] px-4 rounded-xl bg-[#0B0E14] border border-[#232B3A] text-xs font-extrabold tracking-[0.14em] uppercase text-[#F8FAFC] hover:border-[#F5B700]/60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              AURA PRO
            </button>
          </div>

          <div className="space-y-1.5">
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-wide text-[#F8FAFC] text-balance">
              Monte e gerencie seus campeonatos completos.
            </h1>
            <p className="text-xs sm:text-sm text-[#94A3B8] leading-relaxed">
              Crie ligas ou mata-matas com mandante e visitante alternados, coletes obrigatórios, horários espaçados por modalidade, sede no mapa e links de convite privados.
            </p>
          </div>

          <div className="grid grid-cols-3 divide-x divide-[#232B3A] border-y border-[#232B3A] py-3 text-center">
            <div className="px-2">
              <p className="font-mono text-2xl font-extrabold tabular-nums text-[#F5B700] leading-none">
                {organizedChampsCount}
              </p>
              <p className="text-[11px] font-medium text-[#94A3B8] mt-1">Meus Torneios</p>
            </div>
            <div className="px-2">
              <p className="font-mono text-2xl font-extrabold tabular-nums text-[#10B981] leading-none">
                {ongoingOrganizedCount}
              </p>
              <p className="text-[11px] font-medium text-[#94A3B8] mt-1">Em Andamento</p>
            </div>
            <div className="px-2">
              <p className="font-mono text-2xl font-extrabold tabular-nums text-[#F8FAFC] leading-none">
                {registeredTeamsCount}
              </p>
              <p className="text-[11px] font-medium text-[#94A3B8] mt-1">Times no App</p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={onCreateChampionship}
              className="aura-btn-gold min-h-[48px] px-5 rounded-xl text-[#0B0E14] font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Criar Campeonato
            </button>
            <button
              type="button"
              onClick={onOpenTeamsDirectory}
              className="min-h-[48px] px-5 rounded-xl bg-[#0B0E14] border border-[#232B3A] hover:border-[#10B981]/60 text-[#F8FAFC] font-bold text-sm inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Users className="w-4 h-4 text-[#10B981]" />
              Times Cadastrados ({registeredTeamsCount})
            </button>
          </div>
        </section>

        <section className="space-y-3">
          <h2 className="font-display text-lg sm:text-xl font-bold tracking-wide text-[#F8FAFC]">
            Menu Rápido
          </h2>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3">
            <button
              type="button"
              onClick={onCreateChampionship}
              className="min-h-[112px] rounded-2xl bg-[#F5B700] text-[#0B0E14] p-3.5 sm:p-4 flex flex-col items-center justify-center gap-1.5 text-center hover:bg-[#D9A300] active:scale-[0.97] transition-all"
            >
              <Plus className="w-6 h-6 shrink-0" />
              <span className="text-xs sm:text-sm font-extrabold leading-tight">
                Criar Campeonato
              </span>
              <span className="text-[11px] font-semibold text-[#0B0E14]/80">
                Novo torneio
              </span>
            </button>

            <button
              type="button"
              onClick={onOpenChampionships}
              className="aura-card min-h-[112px] rounded-2xl bg-[#151B26] border border-[#232B3A] p-3.5 sm:p-4 flex flex-col items-center justify-center gap-1.5 text-center hover:border-[#F5B700]/55 hover:-translate-y-0.5 active:scale-[0.97] transition-all cursor-pointer"
            >
              <Trophy className="w-6 h-6 text-[#F5B700] shrink-0" />
              <span className="text-xs sm:text-sm font-semibold text-[#F8FAFC] leading-tight">
                Campeonatos
              </span>
              <span className="text-[11px] font-mono tabular-nums text-[#94A3B8]">
                {organizedChampsCount} {organizedChampsCount === 1 ? 'meu' : 'meus'}
              </span>
            </button>

            <button
              type="button"
              onClick={onOpenTeamsDirectory}
              className="aura-card min-h-[112px] rounded-2xl bg-[#151B26] border border-[#232B3A] p-3.5 sm:p-4 flex flex-col items-center justify-center gap-1.5 text-center hover:border-[#10B981]/55 hover:-translate-y-0.5 active:scale-[0.97] transition-all cursor-pointer"
            >
              <Users className="w-6 h-6 text-[#10B981] shrink-0" />
              <span className="text-xs sm:text-sm font-semibold text-[#F8FAFC] leading-tight">
                Times Cadastrados
              </span>
              <span className="text-[11px] font-mono tabular-nums text-[#10B981]">
                {registeredTeamsCount} {registeredTeamsCount === 1 ? 'time' : 'times'}
              </span>
            </button>

            <button
              type="button"
              onClick={onOpenNotifications}
              className="aura-card min-h-[112px] rounded-2xl bg-[#151B26] border border-[#232B3A] p-3.5 sm:p-4 flex flex-col items-center justify-center gap-1.5 text-center hover:border-[#F5B700]/55 hover:-translate-y-0.5 active:scale-[0.97] transition-all cursor-pointer"
            >
              <Bell className="w-6 h-6 text-[#F5B700] shrink-0" />
              <span className="text-xs sm:text-sm font-semibold text-[#F8FAFC] leading-tight">
                Avisos
              </span>
              <span
                className={`text-[11px] font-mono tabular-nums ${
                  unreadCount > 0 ? 'font-bold text-[#F5B700]' : 'text-[#94A3B8]'
                }`}
              >
                {unreadCount > 0
                  ? `${unreadCount} ${unreadCount === 1 ? 'novo aviso' : 'novos avisos'}`
                  : 'Alertas da liga'}
              </span>
            </button>
          </div>
        </section>

        <button
          type="button"
          onClick={onOpenRachao}
          className="aura-card-gold w-full rounded-2xl bg-[#151B26] border border-[#F5B700]/45 hover:border-[#F5B700] hover:-translate-y-0.5 p-4 flex items-center justify-between gap-3 text-left transition-all cursor-pointer"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-11 w-11 rounded-xl bg-[#F5B700]/15 border border-[#F5B700]/40 flex items-center justify-center shrink-0">
              <Shuffle className="w-5 h-5 text-[#F5B700]" />
            </div>
            <div className="min-w-0">
              <p className="font-display text-lg font-extrabold tracking-wide text-[#F8FAFC] leading-tight">
                Rachão · Sorteio rápido
              </p>
              <p className="text-xs text-[#94A3B8] truncate">
                Times equilibrados em segundos · Teste grátis de 1h
              </p>
            </div>
          </div>
          <span className="aura-btn-gold shrink-0 min-h-[34px] px-3.5 rounded-xl text-[#0B0E14] text-xs font-extrabold inline-flex items-center">
            Abrir
          </span>
        </button>

        <PWAInstallButton />

        <SponsorMarquee onOpenSponsors={onOpenSponsors} />
      </div>
    );
  }

  return (
    <div className="space-y-5 max-w-4xl mx-auto">
      {/* Header label for AURA PRO + optional switch to AURA for authorized creators */}
      <div className="flex items-center justify-between gap-2">
        <span className="font-display text-xl sm:text-2xl font-extrabold tracking-[0.18em] uppercase text-[#F5B700] truncate">
          AURA PRO
        </span>

        {isAuraAuthorized && (
          <button
            type="button"
            onClick={() => onSwitchAuraMode(true)}
            className="min-h-[38px] px-4 rounded-xl bg-[#151B26] border border-[#F5B700]/55 text-xs font-extrabold tracking-[0.14em] uppercase text-[#F5B700] hover:bg-[#F5B700]/10 transition-colors whitespace-nowrap shrink-0"
          >
            Abrir AURA
          </button>
        )}
      </div>

      {/* FIFA-Style Simple Team Card */}
      <TeamFifaCard
        team={team}
        username={userPublic.username}
        isTeamOwner={isTeamOwner}
        matchesCount={finishedMatches.length}
        winsCount={wins}
        drawsCount={draws}
        lossesCount={losses}
        onCreateTeam={onCreateTeam}
        onEditTeam={onEditTeam}
      />

      {/* Menu Rápido AURA PRO */}
      <section className="space-y-3">
        <h2 className="font-display text-lg sm:text-xl font-bold tracking-wide text-[#F8FAFC]">
          Menu Rápido
        </h2>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3">
          <button
            type="button"
            onClick={onOpenChampionships}
            className="aura-card min-h-[112px] rounded-2xl bg-[#151B26] border border-[#232B3A] p-3.5 sm:p-4 flex flex-col items-center justify-center gap-1.5 text-center hover:border-[#F5B700]/55 hover:-translate-y-0.5 active:scale-[0.97] transition-all cursor-pointer"
          >
            <Trophy className="w-6 h-6 text-[#F5B700] shrink-0" />
            <span className="text-xs sm:text-sm font-semibold text-[#F8FAFC] leading-tight">
              Campeonatos
            </span>
            <span className="text-[11px] font-mono tabular-nums text-[#94A3B8]">
              {team && myChampionshipsCount > 0
                ? `${myChampionshipsCount} inscrito${myChampionshipsCount > 1 ? 's' : ''}`
                : `${championships.length} ${championships.length === 1 ? 'liga' : 'ligas'}`}
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenOpenChampionships}
            className="aura-card min-h-[112px] rounded-2xl bg-[#151B26] border border-[#232B3A] p-3.5 sm:p-4 flex flex-col items-center justify-center gap-1.5 text-center hover:border-[#10B981]/55 hover:-translate-y-0.5 active:scale-[0.97] transition-all cursor-pointer"
          >
            <Ticket className="w-6 h-6 text-[#10B981] shrink-0" />
            <span className="text-xs sm:text-sm font-semibold text-[#F8FAFC] leading-tight">
              Inscrever em Campeonatos
            </span>
            <span className="text-[11px] font-mono tabular-nums text-[#10B981]">
              {openChampionshipsCount} {openChampionshipsCount === 1 ? 'aberto' : 'abertos'}
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenAgenda}
            className="aura-card min-h-[112px] rounded-2xl bg-[#151B26] border border-[#232B3A] p-3.5 sm:p-4 flex flex-col items-center justify-center gap-1.5 text-center hover:border-[#10B981]/55 hover:-translate-y-0.5 active:scale-[0.97] transition-all cursor-pointer"
          >
            <CalendarIcon className="w-6 h-6 text-[#10B981] shrink-0" />
            <span className="text-xs sm:text-sm font-semibold text-[#F8FAFC] leading-tight">
              Próximos Jogos
            </span>
            <span className="text-[11px] font-mono tabular-nums text-[#94A3B8]">
              {upcomingMatches.length > 0
                ? `${upcomingMatches.length} agendado${upcomingMatches.length > 1 ? 's' : ''}`
                : 'Agenda do time'}
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenNotifications}
            className="aura-card min-h-[112px] rounded-2xl bg-[#151B26] border border-[#232B3A] p-3.5 sm:p-4 flex flex-col items-center justify-center gap-1.5 text-center hover:border-[#F5B700]/55 hover:-translate-y-0.5 active:scale-[0.97] transition-all cursor-pointer"
          >
            <Bell className="w-6 h-6 text-[#F5B700] shrink-0" />
            <span className="text-xs sm:text-sm font-semibold text-[#F8FAFC] leading-tight">
              Avisos
            </span>
            <span
              className={`text-[11px] font-mono tabular-nums ${
                unreadCount > 0 ? 'font-bold text-[#F5B700]' : 'text-[#94A3B8]'
              }`}
            >
              {unreadCount > 0
                ? `${unreadCount} ${unreadCount === 1 ? 'novo aviso' : 'novos avisos'}`
                : 'Alertas do clube'}
            </span>
          </button>
        </div>
      </section>

      {/* Featured Rachão Spotlight */}
      <button
        type="button"
        onClick={onOpenRachao}
        className="aura-card-gold w-full rounded-2xl bg-[#151B26] border border-[#F5B700]/45 hover:border-[#F5B700] hover:-translate-y-0.5 p-4 flex items-center justify-between gap-3 text-left transition-all cursor-pointer"
      >
        <div className="flex items-center gap-3 min-w-0">
          <div className="h-11 w-11 rounded-xl bg-[#F5B700]/15 border border-[#F5B700]/40 flex items-center justify-center shrink-0">
            <Shuffle className="w-5 h-5 text-[#F5B700]" />
          </div>
          <div className="min-w-0">
            <p className="font-display text-lg font-extrabold tracking-wide text-[#F8FAFC] leading-tight">
              Rachão · Sorteio rápido
            </p>
            <p className="text-xs text-[#94A3B8] truncate">
              Times equilibrados em segundos · Teste grátis de 1h
            </p>
          </div>
        </div>
        <span className="aura-btn-gold shrink-0 min-h-[34px] px-3.5 rounded-xl text-[#0B0E14] text-xs font-extrabold inline-flex items-center">
          Abrir
        </span>
      </button>

      <PWAInstallButton />

      <SponsorMarquee onOpenSponsors={onOpenSponsors} />
    </div>
  );
}
