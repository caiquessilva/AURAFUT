import React, { useMemo, useState } from 'react';
import { ArrowLeft, Search, ShieldCheck } from 'lucide-react';
import { getMatchOutcome } from '../lib/schedule';
import { MatchItem, MODALITY_LABELS, Team } from '../types';
import { CrestAvatar } from './CrestAvatar';
import { SocialLinksRow } from './SocialLinksRow';

function computeTeamRecord(teamId: string, leagueMatches: MatchItem[]) {
  let wins = 0;
  let losses = 0;
  let played = 0;
  for (const m of leagueMatches) {
    if (m.status !== 'finished') continue;
    if (m.homeTeamId !== teamId && m.awayTeamId !== teamId) continue;
    played += 1;
    const isHome = m.homeTeamId === teamId;
    const outcome = getMatchOutcome(m);
    if (isHome ? outcome.homeWon : outcome.awayWon) wins += 1;
    else if (isHome ? outcome.awayWon : outcome.homeWon) losses += 1;
  }
  return { wins, losses, played };
}

interface AuraTeamsViewProps {
  myTeam: Team | null;
  teamsMap: Record<string, Team>;
  leagueMatches: MatchItem[];
  onBack?: () => void;
}

export function AuraTeamsView({
  myTeam,
  teamsMap,
  leagueMatches,
  onBack,
}: AuraTeamsViewProps) {
  const [searchTerm, setSearchTerm] = useState('');

  const registeredTeams = useMemo(
    () => Object.values(teamsMap).filter((t) => !t.id.startsWith('demo_')),
    [teamsMap]
  );

  const recordsByTeamId = useMemo(() => {
    const rec: Record<string, { wins: number; losses: number; played: number }> = {};
    for (const t of registeredTeams) {
      rec[t.id] = computeTeamRecord(t.id, leagueMatches);
    }
    return rec;
  }, [leagueMatches, registeredTeams]);

  const filteredTeams = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const filtered = q
      ? registeredTeams.filter(
          (t) =>
            t.name.toLowerCase().includes(q) ||
            t.city.toLowerCase().includes(q) ||
            MODALITY_LABELS[t.preferredFormat].toLowerCase().includes(q)
        )
      : registeredTeams;

    return [...filtered].sort((a, b) => {
      if (myTeam?.id === a.id) return -1;
      if (myTeam?.id === b.id) return 1;
      return a.name.localeCompare(b.name);
    });
  }, [myTeam?.id, registeredTeams, searchTerm]);

  return (
    <div className="space-y-4 max-w-4xl mx-auto">
      {onBack && (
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
      )}

      <section className="rounded-2xl bg-[#151B26] border border-[#232B3A] p-4 sm:p-5">
        <p className="text-[11px] font-bold tracking-widest uppercase text-[#F5B700]">
          AURA · Organizador
        </p>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#F8FAFC] mt-0.5">
          Times Cadastrados ({registeredTeams.length})
        </h1>
        <p className="text-xs sm:text-sm text-[#94A3B8] mt-1">
          Equipes reais registradas no aplicativo para acompanhar e convidar nos seus campeonatos.
        </p>
      </section>

      <section className="rounded-2xl bg-[#151B26] border border-[#232B3A] p-4 sm:p-5 space-y-3.5">
        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Buscar time, cidade ou modalidade..."
            className="w-full min-h-[42px] pl-9 pr-3 rounded-xl bg-[#0B0E14] border border-[#232B3A] text-base sm:text-xs text-[#F8FAFC] placeholder:text-[#94A3B8]/60 focus:outline-none focus:border-[#F5B700]"
          />
        </div>

        {filteredTeams.length === 0 ? (
          <p className="text-xs text-[#94A3B8] py-8 text-center">
            {registeredTeams.length === 0
              ? 'Nenhum time cadastrado no aplicativo ainda.'
              : 'Nenhum time encontrado com esse filtro.'}
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {filteredTeams.map((t) => {
              const isCurrent = myTeam?.id === t.id;
              const rec = recordsByTeamId[t.id] || { wins: 0, losses: 0, played: 0 };

              return (
                <div
                  key={t.id}
                  className="rounded-xl bg-[#0B0E14] border border-[#232B3A] p-3.5 flex flex-col justify-between gap-3"
                >
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <CrestAvatar
                        crestType={t.crestType}
                        crestImageUrl={t.crestImageUrl}
                        crestBuilder={t.crestBuilder}
                        teamName={t.name}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-[#F8FAFC] truncate">
                          {t.name}
                        </p>
                        <p className="text-[11px] text-[#94A3B8] truncate">
                          {t.city} · {MODALITY_LABELS[t.preferredFormat].replace('Futebol ', '')}
                        </p>
                      </div>
                    </div>

                    <div className="text-right shrink-0 font-mono text-[11px] tabular-nums">
                      <span className="text-[#10B981] font-bold">{rec.wins}V</span>
                      <span className="text-[#94A3B8] mx-1">·</span>
                      <span className="text-[#EF4444] font-bold">{rec.losses}D</span>
                    </div>
                  </div>

                  {t.bio && (
                    <p className="text-xs text-[#94A3B8] line-clamp-2 leading-relaxed">
                      {t.bio}
                    </p>
                  )}

                  {(t.instagram || t.facebook || t.twitter) && (
                    <SocialLinksRow
                      instagram={t.instagram}
                      facebook={t.facebook}
                      twitter={t.twitter}
                      compact
                    />
                  )}

                  <div className="flex items-center justify-end pt-2 border-t border-[#232B3A]/70">
                    <span className="min-h-[30px] px-2.5 rounded-lg bg-[#151B26] border border-[#232B3A] text-[11px] font-semibold text-[#94A3B8] inline-flex items-center gap-1">
                      <ShieldCheck className="w-3.5 h-3.5 text-[#10B981]" />
                      {isCurrent ? 'Seu time' : 'AURA PRO'}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
