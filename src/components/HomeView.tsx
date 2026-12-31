import React, { useMemo, useState } from 'react';
import {
  Bell,
  Calendar as CalendarIcon,
  ChevronRight,
  Image as ImageIcon,
  MapPin,
  Plus,
  Shuffle,
  Ticket,
  Trophy,
  Users,
} from 'lucide-react';
import { Championship, MatchItem, MODALITY_LABELS, Team, UserPublic } from '../types';
import { TeamFifaCard } from './TeamFifaCard';
import { SponsorMarquee } from './SponsorMarquee';
import { PWAInstallButton } from './PWAInstallButton';
import { MatchCardGeneratorModal } from './MatchCardGeneratorModal';
import { CrestAvatar } from './CrestAvatar';
import { daysUntilMatch, getMatchOutcome, parseScheduledDayToIso } from '../lib/schedule';

interface HomeViewProps {
  uid: string;
  userPublic: UserPublic;
  team: Team | null;
  teamsMap?: Record<string, Team>;
  championships: Championship[];
  myMatches: MatchItem[];
  leagueMatches?: MatchItem[];
  registeredTeamsCount: number;
  unreadCount?: number;
  isAuraAuthorized: boolean;
  auraModeActive: boolean;
  onSwitchAuraMode: (active: boolean) => void;
  onCreateTeam: () => void;
  onEditTeam: () => void;
  onOpenChampionships: () => void;
  onOpenOpenChampionships: () => void;
  onOpenChampionship?: (champId: string) => void;
  onCreateChampionship: () => void;
  onOpenTeamsDirectory: () => void;
  onOpenAgenda: () => void;
  onOpenNotifications: () => void;
  onOpenSponsors: () => void;
  onOpenRachao: () => void;
  onToast?: (msg: string) => void;
}

function sortUpcoming(list: MatchItem[]): MatchItem[] {
  return [...list].sort((a, b) => {
    const isoA = parseScheduledDayToIso(a.scheduledDay) || '9999-12-31';
    const isoB = parseScheduledDayToIso(b.scheduledDay) || '9999-12-31';
    if (isoA !== isoB) return isoA.localeCompare(isoB);
    return (a.scheduledTime || '').localeCompare(b.scheduledTime || '');
  });
}

function getSafeMapsUrl(match: MatchItem): string | null {
  if (typeof match.locationLat === 'number' && typeof match.locationLng === 'number') {
    return `https://www.google.com/maps/search/?api=1&query=${match.locationLat},${match.locationLng}`;
  }
  const clean = (match.location || '').trim();
  if (!clean) return null;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(clean)}`;
}

function NextMatchSpotlight({
  match,
  championship,
  homeTeam,
  awayTeam,
  label,
  recentForm,
  onOpenTable,
  onGenerateArt,
}: {
  match: MatchItem;
  championship?: Championship;
  homeTeam?: Team;
  awayTeam?: Team;
  label: string;
  recentForm?: Array<'V' | 'E' | 'D'>;
  onOpenTable: () => void;
  onGenerateArt: () => void;
}) {
  const mapsUrl = getSafeMapsUrl(match);
  const diffDays = match.status === 'scheduled' ? daysUntilMatch(match.scheduledDay) : null;
  const urgencyLabel =
    diffDays === 0 ? 'É hoje' : diffDays === 1 ? 'Amanhã' : null;
  return (
    <section
      className={`rounded-xl sm:rounded-2xl bg-[var(--app-surface)] border p-3 sm:p-5 space-y-2.5 sm:space-y-3.5 min-w-0 ${
        diffDays === 0
          ? 'border-[#10B981]/55 shadow-[0_0_0_1px_rgba(16,185,129,0.18)]'
          : 'border-[var(--app-border)]'
      }`}
    >
      <div className="flex items-center justify-between gap-2 min-w-0">
        <div className="min-w-0">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#F5B700] flex items-center gap-1.5 flex-wrap">
            <span>{label}</span>
            {urgencyLabel && (
              <span
                className={`normal-case tracking-normal text-[11px] font-bold ${
                  diffDays === 0 ? 'text-[#10B981]' : 'text-[#F5B700]'
                }`}
              >
                · {urgencyLabel}
              </span>
            )}
          </p>
          <p className="text-[11px] sm:text-xs text-[var(--app-muted)] truncate mt-0.5">
            {championship?.name || 'Campeonato'} · Rodada {match.round}
          </p>
        </div>
        {recentForm && recentForm.length > 0 && (
          <div className="flex items-center gap-0.5 sm:gap-1 shrink-0" title="Últimos jogos do seu time">
            {recentForm.map((r, i) => (
              <span
                key={i}
                className={`w-[18px] h-[18px] sm:w-5 sm:h-5 rounded-md text-[9.5px] sm:text-[10px] font-extrabold flex items-center justify-center ${
                  r === 'V'
                    ? 'bg-[#10B981]/20 text-[#10B981]'
                    : r === 'E'
                    ? 'bg-[var(--app-surface-hover)] text-[var(--app-muted)]'
                    : 'bg-[#EF4444]/20 text-[#EF4444]'
                }`}
              >
                {r}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Crest vs Crest */}
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-1.5 sm:gap-4 rounded-xl bg-[var(--app-bg)] border border-[var(--app-border)]/80 px-2 py-2.5 sm:px-5 sm:py-3.5 min-w-0">
        <div className="flex flex-col sm:flex-row items-center gap-1.5 sm:gap-2 min-w-0 text-center sm:text-left">
          {homeTeam ? (
            <CrestAvatar
              crestType={homeTeam.crestType}
              crestImageUrl={homeTeam.crestImageUrl}
              crestBuilder={homeTeam.crestBuilder}
              teamName={homeTeam.name}
              size="md"
            />
          ) : (
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-[var(--app-surface-hover)] border border-[var(--app-border)] flex items-center justify-center text-[11px] sm:text-xs font-bold text-[var(--app-text)] shrink-0">
              {match.homeTeamName.slice(0, 2).toUpperCase()}
            </div>
          )}
          <div className="min-w-0 w-full">
            <p className="text-[11.5px] sm:text-sm font-bold text-[var(--app-text)] truncate">
              {match.homeTeamName}
            </p>
            <p className="text-[11px] text-[var(--app-muted)] hidden sm:block">Mandante · 2 coletes</p>
          </div>
        </div>

        <div className="flex flex-col items-center justify-center px-1.5 sm:px-3 shrink-0">
          <span className="font-mono text-sm sm:text-lg font-extrabold tabular-nums text-[#F5B700] leading-none">
            {match.scheduledTime || 'A def.'}
          </span>
          <span className="text-[11px] font-medium text-[var(--app-muted)] mt-1 whitespace-nowrap">
            {match.scheduledDay || 'Data a definir'}
          </span>
        </div>

        <div className="flex flex-col-reverse sm:flex-row items-center justify-end gap-1.5 sm:gap-2 min-w-0 text-center sm:text-right">
          <div className="min-w-0 w-full">
            <p className="text-[11.5px] sm:text-sm font-bold text-[var(--app-text)] truncate">
              {match.awayTeamName}
            </p>
            <p className="text-[11px] text-[var(--app-muted)] hidden sm:block">Visitante · 1 colete</p>
          </div>
          {awayTeam ? (
            <CrestAvatar
              crestType={awayTeam.crestType}
              crestImageUrl={awayTeam.crestImageUrl}
              crestBuilder={awayTeam.crestBuilder}
              teamName={awayTeam.name}
              size="md"
            />
          ) : (
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-[var(--app-surface-hover)] border border-[var(--app-border)] flex items-center justify-center text-[11px] sm:text-xs font-bold text-[var(--app-text)] shrink-0">
              {match.awayTeamName.slice(0, 2).toUpperCase()}
            </div>
          )}
        </div>
      </div>

      {/* Venue & Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        {mapsUrl ? (
          <a
            href={mapsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-xs text-[var(--app-muted)] hover:text-[#10B981] transition-colors min-w-0"
          >
            <MapPin className="w-3.5 h-3.5 text-[#10B981] shrink-0" />
            <span className="truncate">{match.location}</span>
            <ChevronRight className="w-3 h-3 shrink-0 opacity-70" />
          </a>
        ) : (
          <p className="inline-flex items-center gap-1.5 text-xs text-[var(--app-muted)] min-w-0">
            <MapPin className="w-3.5 h-3.5 shrink-0 opacity-60" />
            <span className="truncate">{match.location || 'Local a confirmar'}</span>
          </p>
        )}

        <div className="grid grid-cols-2 sm:flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onGenerateArt}
            className="min-h-[36px] px-3 rounded-lg bg-[var(--app-bg)] border border-[var(--app-border)] hover:border-[#F5B700]/55 text-xs font-semibold text-[var(--app-text)] inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
          >
            <ImageIcon className="w-3.5 h-3.5 text-[#F5B700]" />
            <span>Gerar arte</span>
          </button>
          <button
            type="button"
            onClick={onOpenTable}
            className="min-h-[36px] px-3 rounded-lg bg-[#F5B700] hover:bg-[#E0A800] text-[#0B0E14] text-xs font-bold inline-flex items-center justify-center gap-1 whitespace-nowrap cursor-pointer transition-colors"
          >
            <span>Ver tabela</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </section>
  );
}

export function HomeView({
  uid,
  userPublic,
  team,
  teamsMap = {},
  championships,
  myMatches,
  leagueMatches = [],
  registeredTeamsCount,
  unreadCount = 0,
  isAuraAuthorized,
  auraModeActive,
  onSwitchAuraMode,
  onCreateTeam,
  onEditTeam,
  onOpenChampionships,
  onOpenOpenChampionships,
  onOpenChampionship,
  onCreateChampionship,
  onOpenTeamsDirectory,
  onOpenAgenda,
  onOpenNotifications,
  onOpenSponsors,
  onOpenRachao,
  onToast,
}: HomeViewProps) {
  const [artMatch, setArtMatch] = useState<MatchItem | null>(null);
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

  const nextPlayerMatch = useMemo(() => {
    const sorted = sortUpcoming(upcomingMatches);
    return sorted[0] || null;
  }, [upcomingMatches]);

  const nextOrganizerMatch = useMemo(() => {
    const myChampIds = new Set(
      championships.filter((c) => c.organizerId === uid).map((c) => c.id)
    );
    const candidates = leagueMatches.filter(
      (m) => m.status === 'scheduled' && (myChampIds.has(m.championshipId) || m.organizerId === uid)
    );
    const fallback = candidates.length > 0 ? candidates : leagueMatches.filter((m) => m.status === 'scheduled');
    return sortUpcoming(fallback)[0] || null;
  }, [championships, leagueMatches, uid]);

  const recentForm = useMemo<Array<'V' | 'E' | 'D'>>(() => {
    if (!team) return [];
    const sorted = [...finishedMatches].sort((a, b) => {
      const isoA = parseScheduledDayToIso(a.scheduledDay) || '0000-00-00';
      const isoB = parseScheduledDayToIso(b.scheduledDay) || '0000-00-00';
      if (isoA !== isoB) return isoB.localeCompare(isoA);
      return b.round - a.round;
    });
    return sorted.slice(0, 5).map((m) => {
      const isHome = m.homeTeamId === team.id;
      const outcome = getMatchOutcome(m);
      if (outcome.isDraw) return 'E';
      return (isHome ? outcome.homeWon : outcome.awayWon) ? 'V' : 'D';
    }).reverse();
  }, [finishedMatches, team]);

  const artChamp = artMatch
    ? championships.find((c) => c.id === artMatch.championshipId)
    : undefined;

  if (showAuraView) {
    return (
      <div className="space-y-3.5 sm:space-y-4 max-w-4xl mx-auto">
        <section className="aura-card-gold rounded-2xl bg-[#151B26] border border-[#F5B700]/35 p-3.5 sm:p-5 space-y-3.5 sm:space-y-4 min-w-0">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="font-display text-xl sm:text-2xl font-extrabold tracking-wide text-[#F8FAFC] leading-tight">
                Criador de campeonatos
              </p>
              <p className="text-xs text-[#94A3B8] truncate mt-0.5">
                Organizador @{userPublic.username}
              </p>
            </div>

            <button
              type="button"
              onClick={() => onSwitchAuraMode(false)}
              className="min-h-[36px] px-3.5 rounded-xl bg-[#0B0E14] border border-[#232B3A] text-xs font-bold text-[#F8FAFC] hover:border-[#F5B700]/60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Meu time
            </button>
          </div>

          <p className="text-xs sm:text-sm text-[#94A3B8] leading-relaxed">
            Monte ligas ou mata-matas com mandante e visitante alternados, coletes, horários espaçados, sede no mapa e convites privados.
          </p>

          <div className="grid grid-cols-3 divide-x divide-[#232B3A] border-y border-[#232B3A] py-2.5 text-center">
            <div className="px-1 sm:px-2 min-w-0">
              <p className="font-mono text-lg sm:text-2xl font-extrabold tabular-nums text-[#F5B700] leading-none">
                {organizedChampsCount}
              </p>
              <p className="text-[10px] sm:text-[11px] font-medium text-[#94A3B8] mt-1 truncate">Meus torneios</p>
            </div>
            <div className="px-1 sm:px-2 min-w-0">
              <p className="font-mono text-lg sm:text-2xl font-extrabold tabular-nums text-[#10B981] leading-none">
                {ongoingOrganizedCount}
              </p>
              <p className="text-[10px] sm:text-[11px] font-medium text-[#94A3B8] mt-1 truncate">Em andamento</p>
            </div>
            <div className="px-1 sm:px-2 min-w-0">
              <p className="font-mono text-lg sm:text-2xl font-extrabold tabular-nums text-[#F8FAFC] leading-none">
                {registeredTeamsCount}
              </p>
              <p className="text-[10px] sm:text-[11px] font-medium text-[#94A3B8] mt-1 truncate">Times no app</p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onCreateChampionship}
              className="aura-btn-gold min-h-[44px] px-4 rounded-xl text-[#0B0E14] font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Criar campeonato
            </button>
            <button
              type="button"
              onClick={onOpenTeamsDirectory}
              className="min-h-[44px] px-4 rounded-xl bg-[#0B0E14] border border-[#232B3A] hover:border-[#10B981]/60 text-[#F8FAFC] font-bold text-sm inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Users className="w-4 h-4 text-[#10B981]" />
              Times cadastrados ({registeredTeamsCount})
            </button>
          </div>
        </section>

        {nextOrganizerMatch && (
          <NextMatchSpotlight
            label="Próximo jogo da sua liga"
            match={nextOrganizerMatch}
            championship={championships.find((c) => c.id === nextOrganizerMatch.championshipId)}
            homeTeam={teamsMap[nextOrganizerMatch.homeTeamId]}
            awayTeam={teamsMap[nextOrganizerMatch.awayTeamId]}
            onOpenTable={() =>
              onOpenChampionship
                ? onOpenChampionship(nextOrganizerMatch.championshipId)
                : onOpenChampionships()
            }
            onGenerateArt={() => setArtMatch(nextOrganizerMatch)}
          />
        )}

        <section className="space-y-2">
          <h2 className="font-display text-lg font-bold tracking-wide text-[#F8FAFC]">
            Menu rápido
          </h2>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-2.5">
            <button
              type="button"
              onClick={onCreateChampionship}
              className="aura-btn-gold min-h-[78px] sm:min-h-[96px] rounded-xl sm:rounded-2xl text-[#0B0E14] p-3 flex flex-col items-center justify-center gap-1 text-center cursor-pointer"
            >
              <Plus className="w-5 h-5 shrink-0" />
              <span className="text-xs sm:text-sm font-extrabold leading-tight">
                Criar campeonato
              </span>
              <span className="text-[11px] font-semibold text-[#0B0E14]/80">
                Novo torneio
              </span>
            </button>

            <button
              type="button"
              onClick={onOpenChampionships}
              className="aura-card min-h-[78px] sm:min-h-[96px] rounded-xl sm:rounded-2xl bg-[#151B26] border border-[#232B3A] p-3 flex flex-col items-center justify-center gap-1 text-center hover:border-[#F5B700]/55 hover:-translate-y-0.5 active:scale-[0.97] transition-all cursor-pointer"
            >
              <Trophy className="w-5 h-5 text-[#F5B700] shrink-0" />
              <span className="text-xs sm:text-sm font-semibold text-[#F8FAFC] leading-tight">
                Campeonatos
              </span>
              <span className="text-[11px] font-mono tabular-nums text-[#94A3B8]">
                {organizedChampsCount} {organizedChampsCount === 1 ? 'criado' : 'criados'}
              </span>
            </button>

            <button
              type="button"
              onClick={onOpenTeamsDirectory}
              className="aura-card min-h-[78px] sm:min-h-[96px] rounded-xl sm:rounded-2xl bg-[#151B26] border border-[#232B3A] p-3 flex flex-col items-center justify-center gap-1 text-center hover:border-[#10B981]/55 hover:-translate-y-0.5 active:scale-[0.97] transition-all cursor-pointer"
            >
              <Users className="w-5 h-5 text-[#10B981] shrink-0" />
              <span className="text-xs sm:text-sm font-semibold text-[#F8FAFC] leading-tight">
                Todos os times
              </span>
              <span className="text-[11px] font-mono tabular-nums text-[#10B981]">
                {registeredTeamsCount} {registeredTeamsCount === 1 ? 'equipe' : 'equipes'}
              </span>
            </button>

            <button
              type="button"
              onClick={onOpenNotifications}
              className="aura-card min-h-[78px] sm:min-h-[96px] rounded-xl sm:rounded-2xl bg-[#151B26] border border-[#232B3A] p-3 flex flex-col items-center justify-center gap-1 text-center hover:border-[#F5B700]/55 hover:-translate-y-0.5 active:scale-[0.97] transition-all cursor-pointer"
            >
              <Bell className="w-5 h-5 text-[#F5B700] shrink-0" />
              <span className="text-xs sm:text-sm font-semibold text-[#F8FAFC] leading-tight">
                Avisos
              </span>
              <span
                className={`text-[11px] font-mono tabular-nums ${
                  unreadCount > 0 ? 'font-bold text-[#F5B700]' : 'text-[#94A3B8]'
                }`}
              >
                {unreadCount > 0
                  ? `${unreadCount} ${unreadCount === 1 ? 'recado novo' : 'recados novos'}`
                  : 'Ver recados'}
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
              <p className="font-display text-lg font-extrabold tracking-wide text-[#F8FAFC] leading-tight flex flex-wrap items-center gap-2">
                <span>Rachão · Sorteio rápido</span>
                <span className="font-sans px-1.5 py-0.5 rounded bg-[#F5B700]/15 border border-[#F5B700]/40 text-[9.5px] font-bold uppercase tracking-wider text-[#F5B700] leading-none">
                  Beta
                </span>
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

        {artMatch && (
          <MatchCardGeneratorModal
            match={artMatch}
            championshipName={artChamp?.name || 'Campeonato'}
            modalityLabel={artChamp ? MODALITY_LABELS[artChamp.modality] : undefined}
            roundLabel={`Rodada ${artMatch.round}`}
            homeTeam={teamsMap[artMatch.homeTeamId]}
            awayTeam={teamsMap[artMatch.awayTeamId]}
            onClose={() => setArtMatch(null)}
            onToast={(msg) => onToast?.(msg)}
          />
        )}
      </div>
    );
  }

  return (
    <div className="space-y-3.5 sm:space-y-4 max-w-4xl mx-auto">
      {isAuraAuthorized && (
        <div className="flex items-center justify-end">
          <button
            type="button"
            onClick={() => onSwitchAuraMode(true)}
            className="min-h-[34px] px-3.5 rounded-xl bg-[#151B26] border border-[#F5B700]/50 text-xs font-bold text-[#F5B700] hover:bg-[#F5B700]/10 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Modo organizador
          </button>
        </div>
      )}

      {/* Underground Football Crest & Team Card */}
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

      {/* Next Match Hero Card (the #1 reason players open the app on game day) */}
      {nextPlayerMatch ? (
        <NextMatchSpotlight
          label="Seu próximo jogo"
          match={nextPlayerMatch}
          championship={championships.find((c) => c.id === nextPlayerMatch.championshipId)}
          homeTeam={teamsMap[nextPlayerMatch.homeTeamId]}
          awayTeam={teamsMap[nextPlayerMatch.awayTeamId]}
          recentForm={recentForm}
          onOpenTable={() =>
            onOpenChampionship
              ? onOpenChampionship(nextPlayerMatch.championshipId)
              : onOpenChampionships()
          }
          onGenerateArt={() => setArtMatch(nextPlayerMatch)}
        />
      ) : (
        <div className="rounded-2xl bg-[var(--app-surface)] border border-[var(--app-border)] px-3.5 py-3 sm:px-4 sm:py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 min-w-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <CalendarIcon className="w-4 h-4 text-[#10B981] shrink-0" />
            <p className="text-xs sm:text-sm text-[var(--app-muted)] truncate">
              {team
                ? 'Nenhum jogo marcado ainda para o seu time.'
                : 'Entre em um campeonato para acompanhar seus jogos aqui.'}
            </p>
          </div>
          <button
            type="button"
            onClick={openChampionshipsCount > 0 ? onOpenOpenChampionships : onOpenChampionships}
            className="min-h-[34px] px-3 rounded-lg bg-[var(--app-bg)] border border-[var(--app-border)] hover:border-[#F5B700]/55 text-xs font-semibold text-[var(--app-text)] whitespace-nowrap self-start sm:self-auto cursor-pointer transition-colors"
          >
            {openChampionshipsCount > 0 ? 'Ver vagas abertas' : 'Ver campeonatos'}
          </button>
        </div>
      )}

      {/* Compact Quick Menu */}
      <section className="space-y-2">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="font-display text-lg font-bold tracking-wide text-[#F8FAFC]">
            Atalhos rápidos
          </h2>
          <span className="text-[11px] text-[#94A3B8] whitespace-nowrap">
            Toque para abrir
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-2.5">
          <button
            type="button"
            onClick={onOpenChampionships}
            className="aura-card min-h-[78px] sm:min-h-[96px] rounded-xl sm:rounded-2xl bg-[#151B26] border border-[#232B3A] p-3 flex flex-col items-center justify-center gap-1 text-center hover:border-[#F5B700]/55 hover:-translate-y-0.5 active:scale-[0.97] transition-all cursor-pointer"
          >
            <Trophy className="w-5 h-5 text-[#F5B700] shrink-0" />
            <span className="text-xs sm:text-sm font-semibold text-[#F8FAFC] leading-tight">
              Jogos e tabelas
            </span>
            <span className="text-[11px] font-mono tabular-nums text-[#94A3B8]">
              {team && myChampionshipsCount > 0
                ? `${myChampionshipsCount} inscrito${myChampionshipsCount > 1 ? 's' : ''}`
                : `${championships.length} ${championships.length === 1 ? 'torneio' : 'torneios'}`}
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenOpenChampionships}
            className="aura-card min-h-[78px] sm:min-h-[96px] rounded-xl sm:rounded-2xl bg-[#151B26] border border-[#232B3A] p-3 flex flex-col items-center justify-center gap-1 text-center hover:border-[#10B981]/55 hover:-translate-y-0.5 active:scale-[0.97] transition-all cursor-pointer"
          >
            <Ticket className="w-5 h-5 text-[#10B981] shrink-0" />
            <span className="text-xs sm:text-sm font-semibold text-[#F8FAFC] leading-tight">
              Entrar em torneio
            </span>
            <span className="text-[11px] font-mono tabular-nums text-[#10B981]">
              {openChampionshipsCount} {openChampionshipsCount === 1 ? 'aberto agora' : 'abertos agora'}
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenAgenda}
            className="aura-card min-h-[78px] sm:min-h-[96px] rounded-xl sm:rounded-2xl bg-[#151B26] border border-[#232B3A] p-3 flex flex-col items-center justify-center gap-1 text-center hover:border-[#10B981]/55 hover:-translate-y-0.5 active:scale-[0.97] transition-all cursor-pointer"
          >
            <CalendarIcon className="w-5 h-5 text-[#10B981] shrink-0" />
            <span className="text-xs sm:text-sm font-semibold text-[#F8FAFC] leading-tight">
              Próximos jogos
            </span>
            <span className="text-[11px] font-mono tabular-nums text-[#94A3B8]">
              {upcomingMatches.length > 0
                ? `${upcomingMatches.length} marcado${upcomingMatches.length > 1 ? 's' : ''}`
                : 'Dia e hora'}
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenNotifications}
            className="aura-card min-h-[78px] sm:min-h-[96px] rounded-xl sm:rounded-2xl bg-[#151B26] border border-[#232B3A] p-3 flex flex-col items-center justify-center gap-1 text-center hover:border-[#F5B700]/55 hover:-translate-y-0.5 active:scale-[0.97] transition-all cursor-pointer"
          >
            <Bell className="w-5 h-5 text-[#F5B700] shrink-0" />
            <span className="text-xs sm:text-sm font-semibold text-[#F8FAFC] leading-tight">
              Avisos
            </span>
            <span
              className={`text-[11px] font-mono tabular-nums ${
                unreadCount > 0 ? 'font-bold text-[#F5B700]' : 'text-[#94A3B8]'
              }`}
            >
              {unreadCount > 0
                ? `${unreadCount} ${unreadCount === 1 ? 'recado novo' : 'recados novos'}`
                : 'Ver recados'}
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
            <p className="font-display text-lg font-extrabold tracking-wide text-[#F8FAFC] leading-tight flex flex-wrap items-center gap-2">
              <span>Rachão · Sorteio rápido</span>
              <span className="font-sans px-1.5 py-0.5 rounded bg-[#F5B700]/15 border border-[#F5B700]/40 text-[9.5px] font-bold uppercase tracking-wider text-[#F5B700] leading-none">
                Beta
              </span>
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

      {artMatch && (
        <MatchCardGeneratorModal
          match={artMatch}
          championshipName={artChamp?.name || 'Campeonato'}
          modalityLabel={artChamp ? MODALITY_LABELS[artChamp.modality] : undefined}
          roundLabel={`Rodada ${artMatch.round}`}
          homeTeam={teamsMap[artMatch.homeTeamId]}
          awayTeam={teamsMap[artMatch.awayTeamId]}
          onClose={() => setArtMatch(null)}
          onToast={(msg) => onToast?.(msg)}
        />
      )}
    </div>
  );
}
