import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Calendar,
  ChevronRight,
  Download,
  Image as ImageIcon,
  ShieldPlus,
  Trophy,
} from 'lucide-react';
import {
  Challenge,
  Championship,
  FORMAT_LABELS,
  MatchItem,
  MODALITY_LABELS,
  Team,
} from '../types';
import {
  daysUntilMatch,
  downloadMatchIcs,
  getMatchOutcome,
  parseScheduledDayToIso,
} from '../lib/schedule';
import { CrestAvatar } from './CrestAvatar';
import { MatchCardGeneratorModal } from './MatchCardGeneratorModal';

interface MatchesAgendaViewProps {
  myTeam: Team | null;
  championships: Championship[];
  myMatches: MatchItem[];
  challenges?: Challenge[];
  teamsMap: Record<string, Team>;
  onBack: () => void;
  onOpenChampionship: (champId: string) => void;
  onOpenChampionships: () => void;
  onRequireTeamSetup: () => void;
  onToast?: (msg: string) => void;
}

const CHAMP_STATUS_LABELS: Record<Championship['status'], string> = {
  open: 'Inscrições abertas',
  ongoing: 'Em andamento',
  finished: 'Finalizado',
};

function sortMatchesChronologically(list: MatchItem[], mode: 'scheduled' | 'finished'): MatchItem[] {
  return [...list].sort((a, b) => {
    const isoA = parseScheduledDayToIso(a.scheduledDay) || '9999-12-31';
    const isoB = parseScheduledDayToIso(b.scheduledDay) || '9999-12-31';
    if (mode === 'scheduled') {
      if (isoA !== isoB) return isoA.localeCompare(isoB);
      if (a.scheduledTime !== b.scheduledTime) {
        return a.scheduledTime.localeCompare(b.scheduledTime);
      }
      return a.round - b.round;
    }
    if (isoA !== isoB) return isoB.localeCompare(isoA);
    return b.round - a.round;
  });
}

export function MatchesAgendaView({
  myTeam,
  championships,
  myMatches,
  teamsMap,
  onBack,
  onOpenChampionship,
  onOpenChampionships,
  onRequireTeamSetup,
  onToast,
}: MatchesAgendaViewProps) {
  const [tab, setTab] = useState<'scheduled' | 'finished'>('scheduled');
  const [selectedChampFilter, setSelectedChampFilter] = useState<string>('all');
  const [artMatch, setArtMatch] = useState<{
    match: MatchItem;
    champName: string;
    modalityLabel?: string;
  } | null>(null);

  const myChampionships = useMemo(() => {
    if (!myTeam) return [];
    const enrolled = championships.filter((c) => c.teamIds.includes(myTeam.id));
    // Also include any championship referenced by myMatches just in case
    const knownIds = new Set(enrolled.map((c) => c.id));
    for (const m of myMatches) {
      if (!knownIds.has(m.championshipId)) {
        const found = championships.find((c) => c.id === m.championshipId);
        if (found) {
          enrolled.push(found);
          knownIds.add(found.id);
        }
      }
    }
    return enrolled;
  }, [championships, myMatches, myTeam]);

  const scheduledCount = useMemo(
    () => myMatches.filter((m) => m.status === 'scheduled').length,
    [myMatches]
  );
  const finishedCount = useMemo(
    () => myMatches.filter((m) => m.status === 'finished').length,
    [myMatches]
  );

  const visibleMatches = useMemo(() => {
    const matchStatus = tab === 'finished' ? 'finished' : 'scheduled';
    const byStatus = myMatches.filter((m) => m.status === matchStatus);
    const byChamp =
      selectedChampFilter === 'all'
        ? byStatus
        : byStatus.filter((m) => m.championshipId === selectedChampFilter);
    return sortMatchesChronologically(byChamp, matchStatus);
  }, [myMatches, tab, selectedChampFilter]);

  const groupedByChamp = useMemo(() => {
    const groups = new Map<
      string,
      { championship: Championship | null; championshipId: string; matches: MatchItem[] }
    >();

    for (const m of visibleMatches) {
      const existing = groups.get(m.championshipId);
      if (existing) {
        existing.matches.push(m);
      } else {
        groups.set(m.championshipId, {
          championship: championships.find((c) => c.id === m.championshipId) || null,
          championshipId: m.championshipId,
          matches: [m],
        });
      }
    }

    return Array.from(groups.values());
  }, [visibleMatches, championships]);

  const activeFilterChamp =
    selectedChampFilter === 'all'
      ? null
      : myChampionships.find((c) => c.id === selectedChampFilter) || null;

  return (
    <div className="space-y-3.5 sm:space-y-4 max-w-4xl mx-auto">
      <div>
        <button
          type="button"
          onClick={onBack}
          className="min-h-[44px] px-3.5 rounded-xl bg-[#151B26] border border-[#232B3A] text-xs sm:text-sm font-medium text-[#F8FAFC] inline-flex items-center gap-2 hover:border-[#F5B700]/50 transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4 text-[#F5B700]" />
          Voltar
        </button>
      </div>

      {/* Header + Próximos / Resultados Toggle */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div className="space-y-1 min-w-0">
          <h1 className="font-display text-[24px] sm:text-4xl font-extrabold tracking-wide leading-tight text-[#F8FAFC] text-balance break-words">
            Agenda de Jogos
          </h1>
          <p className="text-xs sm:text-sm text-[#94A3B8] leading-relaxed">
            {myTeam
              ? `Acompanhe em quais campeonatos o ${myTeam.name} joga e suas próximas partidas.`
              : 'Cadastre sua equipe para acompanhar seus campeonatos e jogos.'}
          </p>
        </div>

        <div className="grid grid-cols-2 p-1 rounded-xl bg-[#151B26] border border-[#232B3A] w-full sm:w-auto sm:shrink-0">
          <button
            type="button"
            onClick={() => setTab('scheduled')}
            className={`min-h-[44px] px-2 sm:px-4 rounded-lg text-xs font-bold whitespace-nowrap tabular-nums transition-colors cursor-pointer ${
              tab === 'scheduled'
                ? 'bg-[#F5B700] text-[#0B0E14]'
                : 'text-[#94A3B8] hover:text-[#F8FAFC]'
            }`}
          >
            Próximos ({scheduledCount})
          </button>
          <button
            type="button"
            onClick={() => setTab('finished')}
            className={`min-h-[44px] px-2 sm:px-4 rounded-lg text-xs font-bold whitespace-nowrap tabular-nums transition-colors cursor-pointer ${
              tab === 'finished'
                ? 'bg-[#F5B700] text-[#0B0E14]'
                : 'text-[#94A3B8] hover:text-[#F8FAFC]'
            }`}
          >
            Resultados ({finishedCount})
          </button>
        </div>
      </div>

      {/* Participating Championships Selector */}
      {myTeam && myChampionships.length > 0 && (
        <section aria-label="Campeonatos que seu time participa" className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[#94A3B8]">
              Campeonatos que você participa ({myChampionships.length})
            </h2>
            {selectedChampFilter !== 'all' && (
              <button
                type="button"
                onClick={() => setSelectedChampFilter('all')}
                className="text-xs font-semibold text-[#F5B700] hover:underline whitespace-nowrap"
              >
                Mostrar todos
              </button>
            )}
          </div>

          <div className="flex items-stretch gap-2.5 overflow-x-auto no-scrollbar aura-scroll-fade pb-1">
            <button
              type="button"
              onClick={() => setSelectedChampFilter('all')}
              className={`min-h-[56px] px-4 py-2.5 rounded-xl border text-left transition-colors shrink-0 flex flex-col justify-center ${
                selectedChampFilter === 'all'
                  ? 'bg-[#151B26] border-[#F5B700] text-[#F8FAFC]'
                  : 'bg-[#151B26] border-[#232B3A] text-[#94A3B8] hover:text-[#F8FAFC]'
              }`}
            >
              <span className="text-xs font-bold whitespace-nowrap">Todos os torneios</span>
              <span className="text-[11px] text-[#94A3B8] tabular-nums whitespace-nowrap mt-0.5">
                {myChampionships.length} {myChampionships.length === 1 ? 'campeonato' : 'campeonatos'}
              </span>
            </button>

            {myChampionships.map((c) => {
              const champTabCount = myMatches.filter(
                (m) => m.championshipId === c.id && m.status === tab
              ).length;
              const active = selectedChampFilter === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setSelectedChampFilter(c.id)}
                  className={`min-h-[56px] max-w-[240px] px-4 py-2.5 rounded-xl border text-left transition-colors shrink-0 flex flex-col justify-center ${
                    active
                      ? 'bg-[#151B26] border-[#F5B700] text-[#F8FAFC]'
                      : 'bg-[#151B26] border-[#232B3A] text-[#94A3B8] hover:text-[#F8FAFC]'
                  }`}
                >
                  <span className="text-xs font-bold truncate block w-full">{c.name}</span>
                  <span className="text-[11px] text-[#94A3B8] tabular-nums whitespace-nowrap mt-0.5">
                    {FORMAT_LABELS[c.format]} ·{' '}
                    {c.status === 'open'
                      ? 'Aguardando tabela'
                      : `${champTabCount} ${champTabCount === 1 ? 'jogo' : 'jogos'}`}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Main Content */}
      {!myTeam ? (
        <div className="aura-card-gold rounded-2xl bg-[#151B26] border border-[#F5B700]/35 p-8 text-center space-y-3">
          <ShieldPlus className="w-9 h-9 text-[#F5B700] mx-auto" />
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#F8FAFC] text-balance">
            Cadastre sua equipe
          </h2>
          <p className="text-sm text-[#94A3B8] max-w-md mx-auto">
            Você ainda não cadastrou um time. Crie seu clube para desbloquear sua agenda, desafios e jogos oficiais.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            <button
              type="button"
              onClick={onRequireTeamSetup}
              className="aura-btn-gold min-h-[44px] px-5 rounded-xl text-[#0B0E14] font-bold text-sm inline-flex items-center gap-2 cursor-pointer"
            >
              <ShieldPlus className="w-4 h-4" />
              Cadastrar Equipe
            </button>
            <button
              type="button"
              onClick={onOpenChampionships}
              className="min-h-[44px] px-5 rounded-xl bg-[#0B0E14] border border-[#232B3A] text-[#F8FAFC] font-semibold text-sm inline-flex items-center gap-2 hover:border-[#F5B700]/50"
            >
              <Trophy className="w-4 h-4 text-[#F5B700]" />
              Ver Campeonatos
            </button>
          </div>
        </div>
      ) : groupedByChamp.length === 0 ? (
        <div className="aura-card rounded-2xl bg-[#151B26] border border-[#232B3A] p-8 text-center space-y-3">
          <Calendar className="w-8 h-8 text-[#10B981] mx-auto" />
          <h2 className="font-display text-2xl font-bold text-[#F8FAFC]">
            {activeFilterChamp && activeFilterChamp.status === 'open'
              ? `${activeFilterChamp.name} ainda não iniciou`
              : tab === 'scheduled'
              ? 'Nenhum jogo marcado ainda'
              : 'Nenhum resultado registrado'}
          </h2>
          <p className="text-sm text-[#94A3B8] max-w-md mx-auto">
            {activeFilterChamp && activeFilterChamp.status === 'open'
              ? 'Seu clube já está inscrito. Assim que o organizador gerar a tabela oficial, os jogos aparecerão aqui.'
              : myChampionships.length > 0
              ? 'Não há partidas nesta aba para o filtro selecionado.'
              : 'Inscreva seu clube em um campeonato para acompanhar suas datas, horários e confrontos aqui.'}
          </p>
          <button
            type="button"
            onClick={() =>
              activeFilterChamp
                ? onOpenChampionship(activeFilterChamp.id)
                : onOpenChampionships()
            }
            className="min-h-[44px] px-5 rounded-xl bg-[#F5B700] text-[#0B0E14] font-bold text-sm inline-flex items-center gap-2 hover:bg-[#D9A300] transition-colors"
          >
            <Trophy className="w-4 h-4" />
            {activeFilterChamp ? 'Abrir Campeonato' : 'Ver Campeonatos'}
          </button>
        </div>
      ) : (
        <div className="space-y-8">
          {groupedByChamp.map((group) => {
            const champ = group.championship;
            const champName = champ?.name || 'Campeonato';
            const champMeta = champ
              ? `${FORMAT_LABELS[champ.format]} · ${CHAMP_STATUS_LABELS[champ.status]}`
              : 'Competição oficial';

            return (
              <section key={group.championshipId} className="space-y-3.5">
                {/* Clean Championship Section Header */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2.5 border-b border-[#232B3A]">
                  <div className="min-w-0">
                    <h2 className="font-display text-xl sm:text-2xl font-bold text-[#F8FAFC] truncate">
                      {champName}
                    </h2>
                    <p className="text-xs text-[#94A3B8] tabular-nums">
                      {champMeta} · {group.matches.length}{' '}
                      {group.matches.length === 1 ? 'partida' : 'partidas'}
                    </p>
                  </div>

                  {champ && (
                    <button
                      type="button"
                      onClick={() => onOpenChampionship(champ.id)}
                      className="min-h-[44px] px-3.5 rounded-xl bg-[#151B26] border border-[#232B3A] text-xs font-semibold text-[#F5B700] hover:border-[#F5B700]/50 inline-flex items-center gap-1.5 self-start sm:self-auto whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                    >
                      Ver tabela do torneio
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  )}
                </div>

                {/* Uncluttered Match Cards */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {group.matches.map((m) => {
                    const isHome = m.homeTeamId === myTeam.id;
                    const homeTeamObj = teamsMap[m.homeTeamId];
                    const awayTeamObj = teamsMap[m.awayTeamId];

                    let statusLabel = isHome ? 'Seu mando' : 'Visitante';
                    let statusClass = isHome ? 'text-[#10B981]' : 'text-[#94A3B8]';

                    if (m.status === 'finished') {
                      const outcome = getMatchOutcome(m);
                      const iWon = isHome ? outcome.homeWon : outcome.awayWon;
                      const iLost = isHome ? outcome.awayWon : outcome.homeWon;
                      if (iWon) {
                        statusLabel = m.woAbsentTeamId
                          ? 'Vitória (W.O.)'
                          : outcome.isPenalties
                          ? 'Vitória (Pênaltis)'
                          : 'Vitória';
                        statusClass = 'text-[#10B981]';
                      } else if (iLost) {
                        statusLabel = m.woAbsentTeamId
                          ? 'Derrota (W.O.)'
                          : outcome.isPenalties
                          ? 'Derrota (Pênaltis)'
                          : 'Derrota';
                        statusClass = 'text-[#EF4444]';
                      } else {
                        statusLabel = 'Empate';
                        statusClass = 'text-[#94A3B8]';
                      }
                    }

                    const diffDays =
                      m.status === 'scheduled' ? daysUntilMatch(m.scheduledDay) : null;
                    const urgencyLabel =
                      diffDays === 0 ? 'É hoje' : diffDays === 1 ? 'Amanhã' : null;

                    if (m.status === 'scheduled' && urgencyLabel) {
                      statusLabel = urgencyLabel;
                      statusClass = diffDays === 0 ? 'text-[#10B981]' : 'text-[#F5B700]';
                    }

                    return (
                      <article
                        key={m.id}
                        className={`aura-card rounded-2xl bg-[var(--app-surface)] border p-3.5 sm:p-5 flex flex-col justify-between gap-3 sm:gap-4 min-w-0 transition-colors ${
                          diffDays === 0
                            ? 'border-[#10B981]/55'
                            : 'border-[var(--app-border)] hover:border-[#F5B700]/40'
                        }`}
                      >
                        {/* Top Metadata Row (Zero Pills) */}
                        <div className="flex items-center justify-between gap-3 text-xs">
                          <p className="text-[var(--app-muted)] tabular-nums truncate">
                            <span className="font-semibold text-[#F5B700]">
                              {champ?.format === 'knockout' ? `Fase ${m.round}` : `Rodada ${m.round}`}
                            </span>{' '}
                            <span aria-hidden="true">·</span>{' '}
                            <span className="font-semibold text-[var(--app-text)]">{m.scheduledDay}</span>{' '}
                            <span aria-hidden="true">·</span>{' '}
                            <span className="font-mono text-[#10B981]">{m.scheduledTime}</span>
                          </p>
                          <span className={`font-semibold whitespace-nowrap shrink-0 ${statusClass}`}>
                            {statusLabel}
                          </span>
                        </div>

                        {/* Center Matchup Row: Clear Crest + Team Comparison */}
                        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-1.5 sm:gap-3 py-1 min-w-0">
                          <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0">
                            <CrestAvatar
                              crestType={homeTeamObj?.crestType || 'builder'}
                              crestImageUrl={homeTeamObj?.crestImageUrl}
                              crestBuilder={homeTeamObj?.crestBuilder}
                              teamName={m.homeTeamName}
                              size="sm"
                            />
                            <div className="min-w-0">
                              <p
                                className={`text-[13px] sm:text-base font-bold truncate ${
                                  isHome ? 'text-[#10B981]' : 'text-[#F8FAFC]'
                                }`}
                              >
                                {m.homeTeamName}
                              </p>
                              <p className="text-[11px] text-[#F5B700] truncate">
                                {isHome ? 'Seu time · 2 coletes' : 'Mandante · 2 coletes'}
                              </p>
                            </div>
                          </div>

                          <div className="px-1 sm:px-2 text-center shrink-0">
                            <span className="font-mono text-base sm:text-xl font-bold tabular-nums text-[var(--app-text)] block">
                              {m.status === 'finished'
                                ? `${m.homeScore} x ${m.awayScore}`
                                : 'vs'}
                            </span>
                            {m.status === 'finished' && m.decidedByPenalties && (
                              <span className="font-mono text-[11px] font-semibold tabular-nums text-[#F5B700] block mt-0.5">
                                ({m.homePenalties ?? 0} x {m.awayPenalties ?? 0} pên.)
                              </span>
                            )}
                          </div>

                          <div className="flex items-center justify-end gap-1.5 sm:gap-2.5 min-w-0 text-right">
                            <div className="min-w-0">
                              <p
                                className={`text-[13px] sm:text-base font-bold truncate ${
                                  !isHome ? 'text-[#10B981]' : 'text-[var(--app-text)]'
                                }`}
                              >
                                {m.awayTeamName}
                              </p>
                              <p className="text-[11px] text-[var(--app-muted)] truncate">
                                {!isHome ? 'Seu time · 1 colete' : 'Visitante · 1 colete'}
                              </p>
                            </div>
                            <CrestAvatar
                              crestType={awayTeamObj?.crestType || 'builder'}
                              crestImageUrl={awayTeamObj?.crestImageUrl}
                              crestBuilder={awayTeamObj?.crestBuilder}
                              teamName={m.awayTeamName}
                              size="sm"
                            />
                          </div>
                        </div>

                        {/* Optional Referee Note */}
                        {m.observation && m.observation.trim().length > 0 && (
                          <p className="text-xs text-[#94A3B8] pt-2 border-t border-[#232B3A]">
                            <span className="font-semibold text-[#F5B700]">Arbitragem: </span>
                            {m.observation}
                          </p>
                        )}

                        {/* Bottom Footer: Location + Art & Calendar Export */}
                        <div className="pt-3 border-t border-[#232B3A] flex flex-wrap items-center justify-between gap-2 text-xs text-[#94A3B8]">
                          <span className="truncate flex-1 min-w-0">{m.location}</span>
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() =>
                                setArtMatch({
                                  match: m,
                                  champName,
                                  modalityLabel: group.championship
                                    ? MODALITY_LABELS[group.championship.modality]
                                    : undefined,
                                })
                              }
                              className="min-h-[44px] px-3.5 rounded-lg bg-[#0B0E14] border border-[#F5B700]/40 text-[#F5B700] font-semibold hover:bg-[#F5B700]/10 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                            >
                              <ImageIcon className="w-3.5 h-3.5" />
                              Arte
                            </button>
                            {m.status === 'scheduled' && (
                              <button
                                type="button"
                                onClick={() => {
                                  downloadMatchIcs(m, champName);
                                  onToast?.('Arquivo do jogo baixado para o seu calendário!');
                                }}
                                className="min-h-[44px] px-3.5 rounded-lg bg-[#0B0E14] border border-[#232B3A] text-[#10B981] font-semibold hover:border-[#10B981]/50 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                              >
                                <Download className="w-3.5 h-3.5" />
                                Calendário
                              </button>
                            )}
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      )}

      {artMatch && (
        <MatchCardGeneratorModal
          match={artMatch.match}
          championshipName={artMatch.champName}
          modalityLabel={artMatch.modalityLabel}
          roundLabel={`Rodada ${artMatch.match.round}`}
          homeTeam={teamsMap[artMatch.match.homeTeamId]}
          awayTeam={teamsMap[artMatch.match.awayTeamId]}
          onClose={() => setArtMatch(null)}
          onToast={(msg) => onToast?.(msg)}
        />
      )}
    </div>
  );
}
