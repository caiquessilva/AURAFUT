import { RachaoPlayer, RachaoPosition, RachaoTeam, RachaoVibe } from '../types';

export const RACHAO_TRIAL_MS = 24 * 60 * 60 * 1000;

export const RACHAO_POSITION_META: Record<
  RachaoPosition,
  { label: string; short: string; group: 'gk' | 'def' | 'mid' | 'att'; order: number }
> = {
  GOL: { label: 'Goleiro', short: 'GOL', group: 'gk', order: 0 },
  ZAG: { label: 'Zagueiro', short: 'ZAG', group: 'def', order: 1 },
  LAT: { label: 'Lateral', short: 'LAT', group: 'def', order: 2 },
  MEI: { label: 'Meio / Volante', short: 'MEI', group: 'mid', order: 3 },
  ATA: { label: 'Atacante', short: 'ATA', group: 'att', order: 4 },
};

export const RACHAO_POSITIONS: RachaoPosition[] = ['GOL', 'ZAG', 'LAT', 'MEI', 'ATA'];

export const RACHAO_VIBE_META: Record<
  RachaoVibe,
  { label: string; desc: string }
> = {
  motor: { label: 'Correr', desc: 'Pulmão e marcação' },
  cerebro: { label: 'Cadenciar', desc: 'Toca e organiza' },
  finalizador: { label: 'Definir', desc: 'Chega na área' },
  resenha: { label: 'Resenha', desc: 'Joga leve e anima' },
};

export const RACHAO_VIBES: RachaoVibe[] = ['motor', 'cerebro', 'finalizador', 'resenha'];

export const RACHAO_WILDCARDS: string[] = [
  'Primeiro gol do jogo vale moral dobrada',
  'Gol de cabeça libera comemoração épica',
  'Empate decide no par ou ímpar dos goleiros',
  'Último minuto vale pressão total sem reclamar',
  'Quem der a assistência mais bonita vira capitão da próxima',
  'Tocou 5 passes seguidos antes do gol? Ponto de resenha!',
  'Zero reclamação com o juiz imaginário hoje',
  'No último gol da partida, todo mundo comemora junto',
];

const VEST_PRESETS = [
  { name: 'Time Ouro', vestLabel: 'Colete Ouro', vestColorHex: '#F5B700' },
  { name: 'Time Preto', vestLabel: 'Colete Preto / Sem colete', vestColorHex: '#F8FAFC' },
  { name: 'Time Esmeralda', vestLabel: 'Colete Esmeralda', vestColorHex: '#10B981' },
  { name: 'Time Branco', vestLabel: 'Camisa Branca', vestColorHex: '#CBD5E1' },
];

const STORAGE_PREFIX = 'aura_fut_rachao_players_v1_';
const PAIR_HISTORY_PREFIX = 'aura_fut_rachao_pairs_v1_';

/** Maps pair key "idA::idB" -> count of times they played on the same team */
export type PairHistoryMap = Record<string, number>;

export function makeRachaoPlayerId(): string {
  return `rp_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

function pairKey(a: string, b: string): string {
  return a < b ? `${a}::${b}` : `${b}::${a}`;
}

export function loadRachaoPlayers(uid: string): RachaoPlayer[] {
  try {
    const raw = localStorage.getItem(`${STORAGE_PREFIX}${uid}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((p): p is RachaoPlayer => Boolean(p && typeof p.name === 'string' && p.name.trim()))
      .map((p) => ({
        id: typeof p.id === 'string' ? p.id : makeRachaoPlayerId(),
        name: p.name.trim().slice(0, 32),
        position: RACHAO_POSITIONS.includes(p.position) ? p.position : 'MEI',
        vibe: p.vibe && RACHAO_VIBES.includes(p.vibe) ? p.vibe : undefined,
      }));
  } catch {
    return [];
  }
}

export function saveRachaoPlayers(uid: string, players: RachaoPlayer[]) {
  try {
    localStorage.setItem(`${STORAGE_PREFIX}${uid}`, JSON.stringify(players.slice(0, 60)));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadPairHistory(uid: string): PairHistoryMap {
  try {
    const raw = localStorage.getItem(`${PAIR_HISTORY_PREFIX}${uid}`);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return {};
    return parsed as PairHistoryMap;
  } catch {
    return {};
  }
}

export function savePairHistory(uid: string, history: PairHistoryMap) {
  try {
    localStorage.setItem(`${PAIR_HISTORY_PREFIX}${uid}`, JSON.stringify(history));
  } catch {
    // Ignore storage errors
  }
}

export function recordDrawnTeamsHistory(
  prev: PairHistoryMap,
  teams: RachaoTeam[]
): PairHistoryMap {
  const next: PairHistoryMap = { ...prev };
  for (const team of teams) {
    const list = team.players;
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const key = pairKey(list[i].id, list[j].id);
        next[key] = (next[key] || 0) + 1;
      }
    }
  }
  return next;
}

export function pickRandomWildcard(prev?: string): string {
  const candidates = prev
    ? RACHAO_WILDCARDS.filter((w) => w !== prev)
    : RACHAO_WILDCARDS;
  return candidates[Math.floor(Math.random() * candidates.length)] || RACHAO_WILDCARDS[0];
}

function detectPositionFromText(token: string): RachaoPosition | null {
  const clean = token
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .trim();
  if (/^(GOL|GOLEIRO|GK|GL|GOLEIRA)$/.test(clean)) return 'GOL';
  if (/^(ZAG|ZAGUEIRO|DEF|DEFENSOR|FIXO|BEQUE|CB)$/.test(clean)) return 'ZAG';
  if (/^(LAT|LATERAL|LD|LE|ALA|RB|LB)$/.test(clean)) return 'LAT';
  if (/^(MEI|MEIA|MEIO|VOL|VOLANTE|MC|MEI-CAMPO|MF|ARMADOR)$/.test(clean)) return 'MEI';
  if (/^(ATA|ATACANTE|CA|PONTA|PIVO|CENTROAVANTE|ST|FW)$/.test(clean)) return 'ATA';
  return null;
}

/**
 * Parses messy WhatsApp group lists into structured players (ZERO star/skill judgment!):
 * "1. João - ATA"
 * "Pedro (GOL)"
 * "Lucas, ZAG"
 * "Mateus"
 */
export function parseBulkRachaoPlayers(raw: string): RachaoPlayer[] {
  const lines = raw
    .split(/\r?\n/)
    .map((line) => line.replace(/^\s*(?:\d+[.)-]\s*|[-*•]+\s*)/, '').trim())
    .filter((line) => line.length >= 2);

  const created: RachaoPlayer[] = [];
  for (const line of lines) {
    const cleanedLine = line.replace(/\s*\b[1-5]\s*(?:★|\*|pts?)?\s*$/i, '').trim();
    const parts = cleanedLine
      .split(/[\s,;|–—\-()[\]/]+/)
      .map((t) => t.trim())
      .filter(Boolean);

    let position: RachaoPosition = 'MEI';
    let posIndex = -1;
    for (let i = parts.length - 1; i >= 0; i--) {
      const detected = detectPositionFromText(parts[i]);
      if (detected) {
        position = detected;
        posIndex = i;
        break;
      }
    }

    const nameTokens = posIndex >= 0 ? parts.filter((_, idx) => idx !== posIndex) : parts;
    const name = nameTokens.join(' ').replace(/\s+/g, ' ').trim().slice(0, 32);
    if (name.length < 2) continue;

    created.push({
      id: makeRachaoPlayerId(),
      name,
      position,
    });
  }
  return created;
}

function shuffle<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function countVibeMix(players: RachaoPlayer[]): number {
  const set = new Set<RachaoVibe>();
  for (const p of players) {
    if (p.vibe) set.add(p.vibe);
  }
  return set.size;
}

function teamPairPenalty(team: RachaoTeam, candidate: RachaoPlayer, history: PairHistoryMap): number {
  let penalty = 0;
  for (const m of team.players) {
    penalty += history[pairKey(m.id, candidate.id)] || 0;
  }
  return penalty;
}

function sortRoster(team: RachaoTeam): RachaoTeam {
  const sorted = [...team.players].sort(
    (a, b) =>
      RACHAO_POSITION_META[a.position].order - RACHAO_POSITION_META[b.position].order ||
      a.name.localeCompare(b.name, 'pt-BR')
  );
  return {
    ...team,
    players: sorted,
    hasKeeper: sorted.some((p) => p.position === 'GOL'),
    vibeMixCount: countVibeMix(sorted),
  };
}

/**
 * Zero-ego Innovative Draw: "Anti-Panelinha + Química de Posições & Vibes"
 * - NEVER uses skill ratings (nobody is labeled weak or strong!)
 * - Respects locked players (🔒)
 * - Guarantees even goalkeeper distribution
 * - Spreads Defense, Midfield, and Attack evenly
 * - Actively avoids stacking the same friends together repeatedly (Anti-Panelinha memory)
 * - Mixes complementary vibes (Correr, Cadenciar, Definir, Resenha) across teams
 */
export function drawZeroEgoTeams(
  players: RachaoPlayer[],
  teamCount: number,
  options: {
    lockedByPlayerId?: Record<string, number>;
    pairHistory?: PairHistoryMap;
    antiPanelinha?: boolean;
    balancePositions?: boolean;
  } = {}
): RachaoTeam[] {
  const {
    lockedByPlayerId = {},
    pairHistory = {},
    antiPanelinha = true,
    balancePositions = true,
  } = options;

  const clampedCount = Math.max(2, Math.min(4, teamCount));

  // Run multiple random trials and pick the most fresh (lowest repeated-pair penalty + best vibe mix)
  const trials = antiPanelinha ? 18 : 1;
  let bestTeams: RachaoTeam[] | null = null;
  let bestScore = Infinity;

  for (let t = 0; t < trials; t++) {
    const teams: RachaoTeam[] = Array.from({ length: clampedCount }, (_, idx) => {
      const preset = VEST_PRESETS[idx] || VEST_PRESETS[0];
      return {
        id: `team_${idx + 1}`,
        name: preset.name,
        vestLabel: preset.vestLabel,
        vestColorHex: preset.vestColorHex,
        players: [],
        hasKeeper: false,
        vibeMixCount: 0,
      };
    });

    const remaining: RachaoPlayer[] = [];
    for (const p of players) {
      const lockedIdx = lockedByPlayerId[p.id];
      if (typeof lockedIdx === 'number' && lockedIdx >= 0 && lockedIdx < clampedCount) {
        teams[lockedIdx].players.push(p);
      } else {
        remaining.push(p);
      }
    }

    const placePlayer = (player: RachaoPlayer, checkPosGroup: boolean) => {
      const posGroup = RACHAO_POSITION_META[player.position].group;
      const scored = shuffle(teams).map((team) => {
        const size = team.players.length;
        const posCount = checkPosGroup
          ? team.players.filter((m) => RACHAO_POSITION_META[m.position].group === posGroup).length
          : 0;
        const gkCount =
          player.position === 'GOL'
            ? team.players.filter((m) => m.position === 'GOL').length
            : 0;
        const pairPen = antiPanelinha ? teamPairPenalty(team, player, pairHistory) : 0;
        const sameVibeCount = player.vibe
          ? team.players.filter((m) => m.vibe === player.vibe).length
          : 0;

        // Weighted score: lower is better
        const cost =
          (player.position === 'GOL' ? gkCount * 100 : 0) +
          (checkPosGroup ? posCount * 16 : 0) +
          size * 12 +
          pairPen * 9 +
          sameVibeCount * 3.5 +
          Math.random() * 0.8;

        return { team, cost };
      });
      scored.sort((a, b) => a.cost - b.cost);
      scored[0].team.players.push(player);
    };

    if (balancePositions) {
      // 1) Keepers first
      for (const gk of shuffle(remaining.filter((p) => p.position === 'GOL'))) {
        placePlayer(gk, true);
      }
      // 2) Defense, Midfield, Attack evenly
      for (const grp of ['def', 'mid', 'att'] as const) {
        const pool = shuffle(
          remaining.filter(
            (p) => p.position !== 'GOL' && RACHAO_POSITION_META[p.position].group === grp
          )
        );
        for (const p of pool) placePlayer(p, true);
      }
    } else {
      for (const p of shuffle(remaining)) placePlayer(p, false);
    }

    // Evaluate overall freshness across the whole draw
    let totalRepeat = 0;
    let totalSizeGap = 0;
    const sizes = teams.map((tm) => tm.players.length);
    totalSizeGap = Math.max(...sizes) - Math.min(...sizes);
    for (const tm of teams) {
      for (let i = 0; i < tm.players.length; i++) {
        for (let j = i + 1; j < tm.players.length; j++) {
          totalRepeat += pairHistory[pairKey(tm.players[i].id, tm.players[j].id)] || 0;
        }
      }
    }
    const trialScore = totalSizeGap * 20 + totalRepeat * 5 + Math.random();
    if (trialScore < bestScore) {
      bestScore = trialScore;
      bestTeams = teams.map(sortRoster);
    }
  }

  return bestTeams || [];
}

/**
 * Returns how "fresh / anti-panelinha" the draw is (0..100%)
 * 100% = zero repeated teammates from past saved games!
 */
export function computeFreshnessScore(
  teams: RachaoTeam[],
  pairHistory: PairHistoryMap
): { percent: number; repeatedPairs: number; totalPairs: number } {
  let totalPairs = 0;
  let repeatedPairs = 0;
  for (const team of teams) {
    for (let i = 0; i < team.players.length; i++) {
      for (let j = i + 1; j < team.players.length; j++) {
        totalPairs += 1;
        if ((pairHistory[pairKey(team.players[i].id, team.players[j].id)] || 0) > 0) {
          repeatedPairs += 1;
        }
      }
    }
  }
  if (totalPairs === 0) return { percent: 100, repeatedPairs: 0, totalPairs: 0 };
  const freshRatio = (totalPairs - repeatedPairs) / totalPairs;
  return {
    percent: Math.round(freshRatio * 100),
    repeatedPairs,
    totalPairs,
  };
}

/**
 * Zero-ego post-game rebalance: swaps ONE blind same-position outfield pair
 * between two teams (no one is called weak — just fresh legs & chemistry!).
 */
export function rebalanceSwapBetweenTeams(
  teams: RachaoTeam[],
  idxA: number,
  idxB: number,
  lockedByPlayerId: Record<string, number>
): { teams: RachaoTeam[]; swapped: [string, string] } | null {
  const teamA = teams[idxA];
  const teamB = teams[idxB];
  if (!teamA || !teamB) return null;

  const unlockedA = teamA.players.filter(
    (p) => p.position !== 'GOL' && lockedByPlayerId[p.id] !== idxA
  );
  const unlockedB = teamB.players.filter(
    (p) => p.position !== 'GOL' && lockedByPlayerId[p.id] !== idxB
  );
  if (unlockedA.length === 0 || unlockedB.length === 0) return null;

  // Prefer matching tactical group (def<->def, mid<->mid, att<->att)
  const matchingPairs: Array<[RachaoPlayer, RachaoPlayer]> = [];
  for (const a of unlockedA) {
    for (const b of unlockedB) {
      if (RACHAO_POSITION_META[a.position].group === RACHAO_POSITION_META[b.position].group) {
        matchingPairs.push([a, b]);
      }
    }
  }

  const pairPool =
    matchingPairs.length > 0
      ? matchingPairs
      : unlockedA.flatMap((a) => unlockedB.map((b) => [a, b] as [RachaoPlayer, RachaoPlayer]));

  const [pickA, pickB] = pairPool[Math.floor(Math.random() * pairPool.length)];
  const next = teams.map((tm, idx) => {
    if (idx === idxA) {
      return sortRoster({
        ...tm,
        players: tm.players.map((p) => (p.id === pickA.id ? pickB : p)),
      });
    }
    if (idx === idxB) {
      return sortRoster({
        ...tm,
        players: tm.players.map((p) => (p.id === pickB.id ? pickA : p)),
      });
    }
    return tm;
  });

  return { teams: next, swapped: [pickA.name, pickB.name] };
}

export function formatTeamsForWhatsapp(
  teams: RachaoTeam[],
  showVests = true,
  wildcard?: string | null
): string {
  const lines: string[] = ['⚽ *RACHÃO DA RESENHA · AURA FUT*', ''];
  teams.forEach((team, idx) => {
    const header = showVests
      ? `*${idx + 1}. ${team.name}* (${team.vestLabel})`
      : `*${idx + 1}. ${team.name}*`;
    lines.push(header);
    team.players.forEach((p) => {
      const vibeTxt = p.vibe ? ` · ${RACHAO_VIBE_META[p.vibe].label}` : '';
      lines.push(`• ${p.name} (${p.position}${vibeTxt})`);
    });
    lines.push('');
  });
  if (wildcard) {
    lines.push(`🎲 *Curinga do dia:* ${wildcard}`);
    lines.push('');
  }
  lines.push('Sem nota, sem panelinha — só resenha e jogo justo!');
  return lines.join('\n').trim();
}

export function timestampToMs(ts: unknown): number | null {
  if (!ts) return null;
  if (typeof ts === 'number') return ts;
  if (typeof ts === 'object') {
    const maybe = ts as { toMillis?: () => number; seconds?: number };
    if (typeof maybe.toMillis === 'function') return maybe.toMillis();
    if (typeof maybe.seconds === 'number') return maybe.seconds * 1000;
  }
  return null;
}

export function formatRemainingTrial(msLeft: number): string {
  if (msLeft <= 0) return 'Expirado';
  const totalSec = Math.floor(msLeft / 1000);
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  if (h > 0) return `${h}h ${String(m).padStart(2, '0')}m`;
  const s = totalSec % 60;
  return `${m}m ${String(s).padStart(2, '0')}s`;
}
