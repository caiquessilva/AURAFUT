import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Calendar, ChevronRight, Search, Trophy, Users, X } from 'lucide-react';
import { Championship, MatchItem, MODALITY_LABELS, Team } from '../types';
import { CrestAvatar } from './CrestAvatar';

interface QuickSearchModalProps {
  open: boolean;
  onClose: () => void;
  championships: Championship[];
  teamsMap: Record<string, Team>;
  matches: MatchItem[];
  onSelectChampionship: (champId: string) => void;
  onSelectMatch: (champId: string) => void;
  onSelectTeam: () => void;
  canAccessTeamsDirectory: boolean;
}

type SearchResult =
  | {
      key: string;
      kind: 'championship';
      title: string;
      subtitle: string;
      champId: string;
    }
  | {
      key: string;
      kind: 'team';
      title: string;
      subtitle: string;
      team: Team;
    }
  | {
      key: string;
      kind: 'match';
      title: string;
      subtitle: string;
      champId: string;
    };

const STATUS_TEXT: Record<Championship['status'], string> = {
  open: 'Inscrições abertas',
  ongoing: 'Em andamento',
  finished: 'Encerrado',
};

export function QuickSearchModal({
  open,
  onClose,
  championships,
  teamsMap,
  matches,
  onSelectChampionship,
  onSelectMatch,
  onSelectTeam,
  canAccessTeamsDirectory,
}: QuickSearchModalProps) {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setActiveIndex(0);
    const id = window.setTimeout(() => inputRef.current?.focus(), 40);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.clearTimeout(id);
      document.body.style.overflow = prevOverflow;
    };
  }, [open]);

  const results = useMemo<SearchResult[]>(() => {
    const q = query.trim().toLowerCase();
    const out: SearchResult[] = [];

    const matchedChamps = championships
      .filter((c) => {
        if (!q) return true;
        return (
          c.name.toLowerCase().includes(q) ||
          MODALITY_LABELS[c.modality].toLowerCase().includes(q) ||
          (c.venueAddress || '').toLowerCase().includes(q) ||
          (c.city || '').toLowerCase().includes(q) ||
          STATUS_TEXT[c.status].toLowerCase().includes(q)
        );
      })
      .slice(0, q ? 6 : 4);

    for (const c of matchedChamps) {
      out.push({
        key: `champ-${c.id}`,
        kind: 'championship',
        title: c.name,
        subtitle: `${STATUS_TEXT[c.status]} · ${MODALITY_LABELS[c.modality]} · ${c.teamIds.length} times`,
        champId: c.id,
      });
    }

    const teams = Object.values(teamsMap).filter((t) => !t.id.startsWith('demo_'));
    const matchedTeams = teams
      .filter((t) => {
        if (!q) return false;
        return (
          t.name.toLowerCase().includes(q) ||
          (t.city || '').toLowerCase().includes(q)
        );
      })
      .slice(0, 6);

    for (const t of matchedTeams) {
      out.push({
        key: `team-${t.id}`,
        kind: 'team',
        title: t.name,
        subtitle: `${t.city || 'Clube'} · ${MODALITY_LABELS[t.preferredFormat]}`,
        team: t,
      });
    }

    if (q) {
      const champNames = new Map(championships.map((c) => [c.id, c.name]));
      const matchedMatches = matches
        .filter((m) => {
          return (
            m.homeTeamName.toLowerCase().includes(q) ||
            m.awayTeamName.toLowerCase().includes(q) ||
            (m.location || '').toLowerCase().includes(q) ||
            (m.scheduledDay || '').toLowerCase().includes(q)
          );
        })
        .slice(0, 6);

      for (const m of matchedMatches) {
        const scorePart =
          m.status === 'finished' ? ` (${m.homeScore} x ${m.awayScore})` : '';
        out.push({
          key: `match-${m.id}`,
          kind: 'match',
          title: `${m.homeTeamName} x ${m.awayTeamName}${scorePart}`,
          subtitle: `${champNames.get(m.championshipId) || 'Campeonato'} · ${
            m.scheduledDay || 'Data a definir'
          }${m.scheduledTime ? ` às ${m.scheduledTime}` : ''}`,
          champId: m.championshipId,
        });
      }
    }

    return out;
  }, [query, championships, teamsMap, matches]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  const executeResult = (item: SearchResult) => {
    if (item.kind === 'championship') {
      onSelectChampionship(item.champId);
    } else if (item.kind === 'match') {
      onSelectMatch(item.champId);
    } else {
      if (canAccessTeamsDirectory) {
        onSelectTeam();
      } else {
        const foundChamp = championships.find((c) => c.teamIds.includes(item.team.id));
        if (foundChamp) onSelectChampionship(foundChamp.id);
      }
    }
    onClose();
  };

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex((prev) => (results.length ? (prev + 1) % results.length : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex((prev) =>
          results.length ? (prev - 1 + results.length) % results.length : 0
        );
      } else if (e.key === 'Enter' && results[activeIndex]) {
        e.preventDefault();
        executeResult(results[activeIndex]);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, results, activeIndex, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[10vh] sm:pt-[12vh] px-3 sm:px-4"
      role="dialog"
      aria-modal="true"
      aria-label="Busca rápida"
    >
      <div
        className="fixed inset-0 bg-black/60 backdrop-blur-xs"
        onClick={onClose}
        aria-hidden="true"
      />
      <div className="relative z-10 w-full max-w-lg rounded-2xl bg-[var(--app-surface)] border border-[var(--app-border)] shadow-2xl overflow-hidden flex flex-col max-h-[76dvh]">
        <div className="flex items-center gap-2.5 px-4 h-14 border-b border-[var(--app-border)] shrink-0">
          <Search className="w-4.5 h-4.5 text-[var(--app-muted)] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar campeonato, time ou jogo..."
            className="flex-1 min-w-0 bg-transparent text-sm text-[var(--app-text)] placeholder:text-[var(--app-muted)] focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Limpar busca"
              className="h-7 w-7 rounded-lg flex items-center justify-center text-[var(--app-muted)] hover:text-[var(--app-text)] hover:bg-[var(--app-surface-hover)] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="h-7 px-2 rounded-md border border-[var(--app-border)] text-[10px] font-semibold text-[var(--app-muted)] hover:text-[var(--app-text)] shrink-0 cursor-pointer"
          >
            Esc
          </button>
        </div>

        <div className="overflow-y-auto p-2 space-y-1">
          {results.length === 0 ? (
            <div className="py-10 px-4 text-center space-y-1">
              <p className="text-sm font-semibold text-[var(--app-text)]">
                Nada encontrado para "{query}"
              </p>
              <p className="text-xs text-[var(--app-muted)]">
                Tente buscar pelo nome do time, torneio ou bairro.
              </p>
            </div>
          ) : (
            <>
              {!query.trim() && (
                <p className="px-2.5 pt-1 pb-1 text-[11px] font-semibold text-[var(--app-muted)]">
                  Campeonatos recentes
                </p>
              )}
              {results.map((item, idx) => {
                const isActive = idx === activeIndex;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={() => executeResult(item)}
                    className={`w-full px-3 py-2.5 rounded-xl flex items-center gap-3 text-left transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-[var(--app-surface-hover)] text-[var(--app-text)]'
                        : 'text-[var(--app-text)] hover:bg-[var(--app-surface-hover)]/70'
                    }`}
                  >
                    {item.kind === 'team' ? (
                      <CrestAvatar
                        crestType={item.team.crestType}
                        crestImageUrl={item.team.crestImageUrl}
                        crestBuilder={item.team.crestBuilder}
                        teamName={item.team.name}
                        size="sm"
                      />
                    ) : (
                      <div className="w-8 h-8 rounded-lg bg-[var(--app-bg)] border border-[var(--app-border)] flex items-center justify-center shrink-0">
                        {item.kind === 'championship' ? (
                          <Trophy className="w-4 h-4 text-[#F5B700]" />
                        ) : item.kind === 'match' ? (
                          <Calendar className="w-4 h-4 text-[#10B981]" />
                        ) : (
                          <Users className="w-4 h-4 text-[#10B981]" />
                        )}
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="text-[13px] font-semibold text-[var(--app-text)] truncate">
                        {item.title}
                      </p>
                      <p className="text-[11px] text-[var(--app-muted)] truncate mt-0.5">
                        {item.subtitle}
                      </p>
                    </div>
                    <ChevronRight className="w-3.5 h-3.5 text-[var(--app-muted)] shrink-0 opacity-70" />
                  </button>
                );
              })}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
