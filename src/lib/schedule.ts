import {
  Championship,
  DAYS_OF_WEEK,
  MatchItem,
  Modality,
  Team,
  TeamStanding,
  TIME_PERIODS,
} from '../types';

const WEEKDAY_KEYS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sab'] as const;
const WEEKDAY_SHORT_LABELS: Record<string, string> = {
  dom: 'Dom',
  seg: 'Seg',
  ter: 'Ter',
  qua: 'Qua',
  qui: 'Qui',
  sex: 'Sex',
  sab: 'Sáb',
};

interface KickoffOption {
  label: string;
  period: 'manha' | 'tarde' | 'noite';
}

export interface ModalityRule {
  label: string;
  halfMinutes: number;
  halftimeMinutes: number;
  matchMinutes: number;
  warmupBufferMinutes: number;
  totalSlotMinutes: number;
  playersPerSide: string;
  homeBibs: number;
  awayBibs: number;
}

export const MODALITY_RULES: Record<Modality, ModalityRule> = {
  futsal: {
    label: 'Futsal',
    halfMinutes: 20,
    halftimeMinutes: 10,
    matchMinutes: 50,
    warmupBufferMinutes: 15,
    totalSlotMinutes: 65,
    playersPerSide: '5x5',
    homeBibs: 2,
    awayBibs: 1,
  },
  society: {
    label: 'Society',
    halfMinutes: 25,
    halftimeMinutes: 10,
    matchMinutes: 60,
    warmupBufferMinutes: 20,
    totalSlotMinutes: 80,
    playersPerSide: '7x7',
    homeBibs: 2,
    awayBibs: 1,
  },
  campo: {
    label: 'Campo',
    halfMinutes: 45,
    halftimeMinutes: 15,
    matchMinutes: 105,
    warmupBufferMinutes: 25,
    totalSlotMinutes: 130,
    playersPerSide: '11x11',
    homeBibs: 2,
    awayBibs: 1,
  },
};

function formatMinutesAsKickoff(totalMinutes: number): KickoffOption {
  const normalized = ((totalMinutes % 1440) + 1440) % 1440;
  const hh = Math.floor(normalized / 60);
  const mm = normalized % 60;
  const label = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')} (BRT)`;
  const period: 'manha' | 'tarde' | 'noite' =
    hh < 12 ? 'manha' : hh < 18 ? 'tarde' : 'noite';
  return { label, period };
}

function buildModalityKickoffPool(
  dayKey: string,
  maxPerDay: number,
  modality: Modality
): KickoffOption[] {
  const clamped = Math.max(3, Math.min(12, maxPerDay));
  const rule = MODALITY_RULES[modality] || MODALITY_RULES.society;
  const isWeekend = dayKey === 'sab' || dayKey === 'dom';
  const step = rule.totalSlotMinutes;

  // Weekends run 08:30–21:30; weekdays run 18:00–22:30.
  // When more games/day are configured than fit on a single court, wrap cleanly across parallel fields.
  const startMinutes = isWeekend ? 8 * 60 + 30 : 18 * 60;
  const endMinutesLimit = isWeekend ? 21 * 60 + 30 : 22 * 60 + 30;
  const maxSingleCourtSlots = Math.max(
    1,
    Math.floor((endMinutesLimit - startMinutes) / step) + 1
  );
  const pool: KickoffOption[] = [];

  for (let i = 0; i < clamped; i++) {
    const slotOnCourt = i % maxSingleCourtSlots;
    const middayRest =
      isWeekend &&
      modality !== 'futsal' &&
      maxSingleCourtSlots >= 4 &&
      slotOnCourt >= Math.floor(maxSingleCourtSlots / 2)
        ? 30
        : 0;
    const rawMinutes = startMinutes + slotOnCourt * step + middayRest;
    const clampedMinutes = Math.min(endMinutesLimit, rawMinutes);
    pool.push(formatMinutesAsKickoff(clampedMinutes));
  }

  return pool;
}

export function formatSlotLabel(slot: string): string {
  const idx = slot.indexOf(':');
  if (idx === -1) return slot;
  const dayKey = slot.slice(0, idx);
  const rest = slot.slice(idx + 1);
  const day = DAYS_OF_WEEK.find((d) => d.key === dayKey);
  if (!day) return slot;

  const period = TIME_PERIODS.find((p) => p.key === rest);
  if (period) return `${day.label} · ${period.label}`;

  if (/^\d{2}:\d{2}(-\d{2}:\d{2})?$/.test(rest)) {
    return `${day.label} · ${rest.replace('-', '–')}`;
  }
  return slot;
}

export function getBrasiliaTodayIso(): string {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Sao_Paulo',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(new Date());
    const y = parts.find((p) => p.type === 'year')?.value;
    const m = parts.find((p) => p.type === 'month')?.value;
    const d = parts.find((p) => p.type === 'day')?.value;
    if (y && m && d) return `${y}-${m}-${d}`;
  } catch {
    // Fallback to UTC-3 offset if Intl timeZone is unavailable
  }
  const brtNow = new Date(Date.now() - 3 * 60 * 60 * 1000);
  const y = brtNow.getUTCFullYear();
  const m = String(brtNow.getUTCMonth() + 1).padStart(2, '0');
  const d = String(brtNow.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getBrasiliaNowLabel(): string {
  try {
    return new Intl.DateTimeFormat('pt-BR', {
      timeZone: 'America/Sao_Paulo',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date());
  } catch {
    return getBrasiliaTodayIso();
  }
}

export function addDaysIso(isoDate: string, daysToAdd: number): string {
  const [y, m, d] = isoDate.split('-').map((n) => parseInt(n, 10));
  const dt = new Date(Date.UTC(y, m - 1, d + daysToAdd, 12, 0, 0));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export function getWeekdayKeyFromIso(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map((n) => parseInt(n, 10));
  const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  return WEEKDAY_KEYS[dt.getUTCDay()];
}

export function formatBrasiliaDayFromIso(isoDate: string): string {
  const [y, m, d] = isoDate.split('-');
  const key = getWeekdayKeyFromIso(isoDate);
  const short = WEEKDAY_SHORT_LABELS[key] || key;
  return `${d}/${m}/${y} (${short})`;
}

export function parseScheduledDayToIso(scheduledDay: string): string | null {
  const match = scheduledDay.match(/(\d{2})\/(\d{2})\/(\d{4})/);
  if (!match) return null;
  return `${match[3]}-${match[2]}-${match[1]}`;
}

function getKickoffPool(
  dayKey: string,
  maxPerDay: number,
  modality: Modality = 'society'
): KickoffOption[] {
  return buildModalityKickoffPool(dayKey, maxPerDay, modality);
}

function getTeamDaysSet(team?: Team): Set<string> {
  const days = new Set<string>();
  for (const slot of team?.availability || []) {
    const dayKey = slot.split(':')[0];
    if (dayKey) days.add(dayKey);
  }
  return days;
}

function getTeamPeriodsOnDay(team: Team | undefined, dayKey: string): Set<string> {
  const periods = new Set<string>();
  for (const slot of team?.availability || []) {
    const sepIdx = slot.indexOf(':');
    if (sepIdx === -1) continue;
    const d = slot.slice(0, sepIdx);
    const rest = slot.slice(sepIdx + 1);
    if (d !== dayKey || !rest) continue;

    if (rest === 'manha' || rest === 'tarde' || rest === 'noite') {
      periods.add(rest);
      continue;
    }

    const match = rest.match(/^(\d{2}):(\d{2})(?:-(\d{2}):(\d{2}))?$/);
    if (match) {
      const startHour = parseInt(match[1], 10);
      const endHour = match[3] ? parseInt(match[3], 10) : startHour;
      if (startHour < 12) periods.add('manha');
      if ((startHour < 18 && endHour >= 12) || (startHour >= 12 && startHour < 18)) {
        periods.add('tarde');
      }
      if (endHour >= 18 || startHour >= 18) periods.add('noite');
    } else {
      periods.add(rest);
    }
  }
  return periods;
}

export function summarizeTeamsDayAvailability(
  teamIds: string[],
  teamsMap: Record<string, Team>
): {
  saturdayOnly: number;
  sundayOnly: number;
  bothWeekend: number;
  weekdayOnly: number;
  hasSabSunConflict: boolean;
} {
  let saturdayOnly = 0;
  let sundayOnly = 0;
  let bothWeekend = 0;
  let weekdayOnly = 0;

  for (const tid of teamIds) {
    const days = getTeamDaysSet(teamsMap[tid]);
    const hasSab = days.has('sab');
    const hasDom = days.has('dom');
    if (hasSab && hasDom) bothWeekend += 1;
    else if (hasSab) saturdayOnly += 1;
    else if (hasDom) sundayOnly += 1;
    else if (days.size > 0) weekdayOnly += 1;
  }

  return {
    saturdayOnly,
    sundayOnly,
    bothWeekend,
    weekdayOnly,
    hasSabSunConflict: saturdayOnly > 0 && sundayOnly > 0,
  };
}

function resolveEligibleMatchDays(
  champAllowedDays: Set<string>,
  homeTeam?: Team,
  awayTeam?: Team
): Set<string> {
  const homeDays = new Set(
    Array.from(getTeamDaysSet(homeTeam)).filter((d) => champAllowedDays.has(d))
  );
  const awayDays = new Set(
    Array.from(getTeamDaysSet(awayTeam)).filter((d) => champAllowedDays.has(d))
  );

  // Both teams have configured availability inside championship days -> require exact day intersection
  if (homeDays.size > 0 && awayDays.size > 0) {
    const intersection = new Set(Array.from(homeDays).filter((d) => awayDays.has(d)));
    if (intersection.size > 0) return intersection;
    // If one is Saturday-only and the other is Sunday-only, honor Home team's allowed day first
    return homeDays;
  }

  if (homeDays.size > 0) return homeDays;
  if (awayDays.size > 0) return awayDays;
  return champAllowedDays;
}

function chooseSpacedKickoffIndex(params: {
  dayKey: string;
  maxPerDay: number;
  modality: Modality;
  usedIndices: Set<number>;
  homeTeam?: Team;
  awayTeam?: Team;
  lastSlotIndexByTeam: Record<string, number>;
  homeTeamId: string;
  awayTeamId: string;
  roundSeed: number;
}): number {
  const {
    dayKey,
    maxPerDay,
    modality,
    usedIndices,
    homeTeam,
    awayTeam,
    lastSlotIndexByTeam,
    homeTeamId,
    awayTeamId,
    roundSeed,
  } = params;

  const pool = getKickoffPool(dayKey, maxPerDay, modality);
  const availableIndices = pool
    .map((_, idx) => idx)
    .filter((idx) => !usedIndices.has(idx));

  if (availableIndices.length === 0) return 0;

  const homePeriods = getTeamPeriodsOnDay(homeTeam, dayKey);
  const awayPeriods = getTeamPeriodsOnDay(awayTeam, dayKey);
  const lastHomeIdx = lastSlotIndexByTeam[homeTeamId];
  const lastAwayIdx = lastSlotIndexByTeam[awayTeamId];

  let bestIdx = availableIndices[0];
  let bestScore = -9999;

  for (let i = 0; i < availableIndices.length; i++) {
    const idx = availableIndices[i];
    const opt = pool[idx];
    let score = 0;

    // 1. Respect shared or individual time-of-day preference (manhã/tarde/noite)
    const homeLikes = homePeriods.size === 0 || homePeriods.has(opt.period);
    const awayLikes = awayPeriods.size === 0 || awayPeriods.has(opt.period);
    if (homeLikes && awayLikes) score += 25;
    else if (homeLikes || awayLikes) score += 10;

    // 2. Interleave kickoff slots across rounds so neither team repeats the same hour back-to-back
    if (typeof lastHomeIdx === 'number' && lastHomeIdx !== idx) score += 14;
    if (typeof lastAwayIdx === 'number' && lastAwayIdx !== idx) score += 14;

    // 3. Maximize distance from already-allocated slots on the same day so matches aren't clustered
    if (usedIndices.size > 0) {
      let minDist = pool.length;
      for (const u of usedIndices) {
        minDist = Math.min(minDist, Math.abs(idx - u));
      }
      score += minDist * 18;
    } else {
      // First match of the day: alternate starting morning vs late afternoon across rounds
      const preferredStart = roundSeed % 2 === 0 ? 0 : pool.length - 1;
      if (idx === preferredStart) score += 6;
    }

    if (score > bestScore) {
      bestScore = score;
      bestIdx = idx;
    }
  }

  return bestIdx;
}

function allocateBrasiliaCalendarSlot(params: {
  allowedDays: Set<string>;
  maxPerDay: number;
  modality: Modality;
  startIso: string;
  homeTeamId: string;
  awayTeamId: string;
  homeTeam?: Team;
  awayTeam?: Team;
  dayCounts: Record<string, number>;
  dayTeams: Record<string, Set<string>>;
  dayUsedSlotIndices: Record<string, Set<number>>;
  lastSlotIndexByTeam: Record<string, number>;
  roundSeed: number;
}): { scheduledDay: string; scheduledTime: string; isoDate: string } {
  const {
    allowedDays,
    maxPerDay,
    modality,
    startIso,
    homeTeamId,
    awayTeamId,
    homeTeam,
    awayTeam,
    dayCounts,
    dayTeams,
    dayUsedSlotIndices,
    lastSlotIndexByTeam,
    roundSeed,
  } = params;

  const eligibleDays = resolveEligibleMatchDays(allowedDays, homeTeam, awayTeam);

  const tryFindSlot = (daysFilter: Set<string>): { scheduledDay: string; scheduledTime: string; isoDate: string } | null => {
    for (let offset = 0; offset < 900; offset++) {
      const candidateIso = addDaysIso(startIso, offset);
      const dayKey = getWeekdayKeyFromIso(candidateIso);
      if (!daysFilter.has(dayKey)) continue;

      const count = dayCounts[candidateIso] || 0;
      if (count >= maxPerDay) continue;

      const usedTeams = dayTeams[candidateIso];
      if (usedTeams && (usedTeams.has(homeTeamId) || usedTeams.has(awayTeamId))) {
        continue;
      }

      if (!dayUsedSlotIndices[candidateIso]) dayUsedSlotIndices[candidateIso] = new Set();
      const slotIdx = chooseSpacedKickoffIndex({
        dayKey,
        maxPerDay,
        modality,
        usedIndices: dayUsedSlotIndices[candidateIso],
        homeTeam,
        awayTeam,
        lastSlotIndexByTeam,
        homeTeamId,
        awayTeamId,
        roundSeed,
      });

      const pool = getKickoffPool(dayKey, maxPerDay, modality);
      const chosen = pool[slotIdx % pool.length];

      dayCounts[candidateIso] = count + 1;
      if (!dayTeams[candidateIso]) dayTeams[candidateIso] = new Set();
      dayTeams[candidateIso].add(homeTeamId);
      dayTeams[candidateIso].add(awayTeamId);
      dayUsedSlotIndices[candidateIso].add(slotIdx);
      lastSlotIndexByTeam[homeTeamId] = slotIdx;
      lastSlotIndexByTeam[awayTeamId] = slotIdx;

      return {
        scheduledDay: formatBrasiliaDayFromIso(candidateIso).slice(0, 32),
        scheduledTime: chosen.label.slice(0, 32),
        isoDate: candidateIso,
      };
    }
    return null;
  };

  const matched = tryFindSlot(eligibleDays) || tryFindSlot(allowedDays);
  if (matched) return matched;

  const fallbackIso = addDaysIso(startIso, 1);
  return {
    scheduledDay: formatBrasiliaDayFromIso(fallbackIso).slice(0, 32),
    scheduledTime: '13:30 (BRT)',
    isoDate: fallbackIso,
  };
}

interface HomeAwayTracker {
  homeCount: Record<string, number>;
  awayCount: Record<string, number>;
  lastRole: Record<string, 'H' | 'A' | undefined>;
}

function pickInterleavedHomeAway(
  t1: string,
  t2: string,
  pairIndex: number,
  roundNumber: number,
  tracker: HomeAwayTracker
): { homeId: string; awayId: string } {
  const scoreOrientation = (h: string, a: string, preferParity: boolean): number => {
    let penalty = 0;
    // Strongly alternate home (left / 2 coletes) and away (right / 1 colete) between consecutive games
    if (tracker.lastRole[h] === 'H') penalty += 250;
    if (tracker.lastRole[a] === 'A') penalty += 250;

    const hDiffAfter = (tracker.homeCount[h] || 0) + 1 - (tracker.awayCount[h] || 0);
    const aDiffAfter = (tracker.homeCount[a] || 0) - ((tracker.awayCount[a] || 0) + 1);
    penalty += (Math.abs(hDiffAfter) + Math.abs(aDiffAfter)) * 25;

    // Tie-breaker interleaves left/right within the round as well as across rounds
    if (!preferParity) penalty += 2;
    return penalty;
  };

  const parityNormal = (roundNumber + pairIndex) % 2 === 1;
  const p1 = scoreOrientation(t1, t2, parityNormal);
  const p2 = scoreOrientation(t2, t1, !parityNormal);

  const homeId = p1 <= p2 ? t1 : t2;
  const awayId = p1 <= p2 ? t2 : t1;

  tracker.homeCount[homeId] = (tracker.homeCount[homeId] || 0) + 1;
  tracker.awayCount[awayId] = (tracker.awayCount[awayId] || 0) + 1;
  tracker.lastRole[homeId] = 'H';
  tracker.lastRole[awayId] = 'A';

  return { homeId, awayId };
}

export function findCommonAvailability(
  teamA?: Team,
  teamB?: Team,
  preferredDays: string[] = []
): { dayLabel: string; timeLabel: string; matched: boolean } {
  const slotsA = teamA?.availability ?? [];
  const slotsB = teamB?.availability ?? [];
  const overlap = slotsA.filter((slot) => slotsB.includes(slot));

  const chosen =
    overlap.find((slot) => preferredDays.includes(slot.split(':')[0])) ||
    overlap[0] ||
    slotsA.find((slot) => preferredDays.includes(slot.split(':')[0])) ||
    slotsA[0] ||
    (preferredDays[0] ? `${preferredDays[0]}:tarde` : 'sab:tarde');

  const [dayKey, periodKey] = chosen.split(':');
  const day = DAYS_OF_WEEK.find((d) => d.key === dayKey);
  const period = TIME_PERIODS.find((p) => p.key === periodKey);

  return {
    dayLabel: day?.full ?? 'Sábado',
    timeLabel: period?.defaultStart ?? '15:30',
    matched: overlap.length > 0,
  };
}

export function getKnockoutPhaseLabel(matchCountInRound: number, roundNumber: number): string {
  if (matchCountInRound === 1) return 'Final';
  if (matchCountInRound === 2) return 'Semifinal';
  if (matchCountInRound <= 4) return 'Quartas de Final';
  if (matchCountInRound <= 8) return 'Oitavas de Final';
  if (matchCountInRound <= 16) return '16-avos de Final';
  if (matchCountInRound <= 32) return '32-avos de Final';
  return `Fase ${roundNumber}`;
}

export function generateNextKnockoutFixtures(
  championship: Championship,
  roundNumber: number,
  advancingTeamIds: string[],
  teamsMap: Record<string, Team>,
  previousMatches: MatchItem[] = []
): Omit<MatchItem, 'id' | 'createdAt' | 'updatedAt'>[] {
  const allowedDays = new Set(
    championship.preferredDays.length > 0 ? championship.preferredDays : ['sab', 'dom']
  );
  const maxPerDay = Math.max(3, Math.min(12, championship.maxMatchesPerDay || 3));

  let startIso = addDaysIso(getBrasiliaTodayIso(), 1);
  for (const pm of previousMatches) {
    const parsed = parseScheduledDayToIso(pm.scheduledDay);
    if (parsed && parsed >= startIso) {
      startIso = addDaysIso(parsed, 1);
    }
  }

  const tracker: HomeAwayTracker = {
    homeCount: {},
    awayCount: {},
    lastRole: {},
  };
  for (const pm of previousMatches) {
    tracker.homeCount[pm.homeTeamId] = (tracker.homeCount[pm.homeTeamId] || 0) + 1;
    tracker.awayCount[pm.awayTeamId] = (tracker.awayCount[pm.awayTeamId] || 0) + 1;
    tracker.lastRole[pm.homeTeamId] = 'H';
    tracker.lastRole[pm.awayTeamId] = 'A';
  }

  const dayCounts: Record<string, number> = {};
  const dayTeams: Record<string, Set<string>> = {};
  const dayUsedSlotIndices: Record<string, Set<number>> = {};
  const lastSlotIndexByTeam: Record<string, number> = {};
  const fixtures: Array<{
    sortKey: string;
    item: Omit<MatchItem, 'id' | 'createdAt' | 'updatedAt'>;
  }> = [];

  for (let i = 0; i < advancingTeamIds.length - 1; i += 2) {
    const pairIdx = i / 2;
    const { homeId, awayId } = pickInterleavedHomeAway(
      advancingTeamIds[i],
      advancingTeamIds[i + 1],
      pairIdx,
      roundNumber,
      tracker
    );
    const homeTeam = teamsMap[homeId];
    const awayTeam = teamsMap[awayId];

    const slot = allocateBrasiliaCalendarSlot({
      allowedDays,
      maxPerDay,
      modality: championship.modality,
      startIso,
      homeTeamId: homeId,
      awayTeamId: awayId,
      homeTeam,
      awayTeam,
      dayCounts,
      dayTeams,
      dayUsedSlotIndices,
      lastSlotIndexByTeam,
      roundSeed: roundNumber + pairIdx,
    });

    const useChampVenue = Boolean(championship.venueAddress);
    const resolvedLocation = (
      (useChampVenue ? championship.venueAddress : homeTeam?.homeVenue) ||
      homeTeam?.homeVenue ||
      `${homeTeam?.city || championship.city} · Arena Principal`
    ).slice(0, 100);
    const resolvedPlaceId = useChampVenue
      ? championship.venuePlaceId
      : homeTeam?.homePlaceId;
    const resolvedLat = useChampVenue
      ? championship.venueLat
      : homeTeam?.homeLat;
    const resolvedLng = useChampVenue
      ? championship.venueLng
      : homeTeam?.homeLng;

    fixtures.push({
      sortKey: `${String(roundNumber).padStart(3, '0')}-${slot.isoDate}-${slot.scheduledTime}`,
      item: {
        championshipId: championship.id,
        organizerId: championship.organizerId,
        round: roundNumber,
        homeTeamId: homeId,
        awayTeamId: awayId,
        homeTeamName: (homeTeam?.name ?? 'Mandante').slice(0, 60),
        awayTeamName: (awayTeam?.name ?? 'Visitante').slice(0, 60),
        scheduledDay: slot.scheduledDay,
        scheduledTime: slot.scheduledTime,
        location: resolvedLocation,
        ...(resolvedPlaceId ? { locationPlaceId: resolvedPlaceId } : {}),
        ...(typeof resolvedLat === 'number' && typeof resolvedLng === 'number'
          ? { locationLat: resolvedLat, locationLng: resolvedLng }
          : {}),
        homeScore: 0,
        awayScore: 0,
        woAbsentTeamId: '',
        status: 'scheduled',
      },
    });
  }

  return fixtures.sort((a, b) => a.sortKey.localeCompare(b.sortKey)).map((f) => f.item);
}

export function generateChampionshipFixtures(
  championship: Championship,
  teamsMap: Record<string, Team>
): Omit<MatchItem, 'id' | 'createdAt' | 'updatedAt'>[] {
  const ids = [...championship.teamIds];
  if (ids.length < 2) return [];

  if (championship.format === 'knockout') {
    return generateNextKnockoutFixtures(championship, 1, ids, teamsMap);
  }

  const allowedDays = new Set(
    championship.preferredDays.length > 0 ? championship.preferredDays : ['sab', 'dom']
  );
  const maxPerDay = Math.max(3, Math.min(12, championship.maxMatchesPerDay || 3));
  const startIso = addDaysIso(getBrasiliaTodayIso(), 1);
  const dayCounts: Record<string, number> = {};
  const dayTeams: Record<string, Set<string>> = {};
  const dayUsedSlotIndices: Record<string, Set<number>> = {};
  const lastSlotIndexByTeam: Record<string, number> = {};

  const tracker: HomeAwayTracker = {
    homeCount: {},
    awayCount: {},
    lastRole: {},
  };

  // Round-robin circle algorithm
  const list = [...ids];
  if (list.length % 2 === 1) {
    list.push('BYE');
  }
  const roundsCount = list.length - 1;
  const half = list.length / 2;

  const fixtures: Array<{
    sortKey: string;
    item: Omit<MatchItem, 'id' | 'createdAt' | 'updatedAt'>;
  }> = [];
  let minRoundStartIso = startIso;

  for (let round = 1; round <= roundsCount; round++) {
    let roundLatestIso = minRoundStartIso;

    for (let i = 0; i < half; i++) {
      const t1 = list[i];
      const t2 = list[list.length - 1 - i];
      if (t1 === 'BYE' || t2 === 'BYE') continue;

      const { homeId, awayId } = pickInterleavedHomeAway(t1, t2, i, round, tracker);
      const homeTeam = teamsMap[homeId];
      const awayTeam = teamsMap[awayId];

      const slot = allocateBrasiliaCalendarSlot({
        allowedDays,
        maxPerDay,
        modality: championship.modality,
        startIso: minRoundStartIso,
        homeTeamId: homeId,
        awayTeamId: awayId,
        homeTeam,
        awayTeam,
        dayCounts,
        dayTeams,
        dayUsedSlotIndices,
        lastSlotIndexByTeam,
        roundSeed: round + i,
      });

      if (slot.isoDate > roundLatestIso) {
        roundLatestIso = slot.isoDate;
      }

      const useChampVenue = Boolean(championship.venueAddress);
      const resolvedLocation = (
        (useChampVenue ? championship.venueAddress : homeTeam?.homeVenue) ||
        homeTeam?.homeVenue ||
        `${homeTeam?.city || championship.city} · Campo Sede`
      ).slice(0, 100);
      const resolvedPlaceId = useChampVenue
        ? championship.venuePlaceId
        : homeTeam?.homePlaceId;
      const resolvedLat = useChampVenue
        ? championship.venueLat
        : homeTeam?.homeLat;
      const resolvedLng = useChampVenue
        ? championship.venueLng
        : homeTeam?.homeLng;

      fixtures.push({
        sortKey: `${String(round).padStart(3, '0')}-${slot.isoDate}-${slot.scheduledTime}`,
        item: {
          championshipId: championship.id,
          organizerId: championship.organizerId,
          round,
          homeTeamId: homeId,
          awayTeamId: awayId,
          homeTeamName: (homeTeam?.name ?? 'Mandante').slice(0, 60),
          awayTeamName: (awayTeam?.name ?? 'Visitante').slice(0, 60),
          scheduledDay: slot.scheduledDay,
          scheduledTime: slot.scheduledTime,
          location: resolvedLocation,
          ...(resolvedPlaceId ? { locationPlaceId: resolvedPlaceId } : {}),
          ...(typeof resolvedLat === 'number' && typeof resolvedLng === 'number'
            ? { locationLat: resolvedLat, locationLng: resolvedLng }
            : {}),
          homeScore: 0,
          awayScore: 0,
          woAbsentTeamId: '',
          status: 'scheduled',
        },
      });
    }

    minRoundStartIso = roundLatestIso;

    // Rotate everything except index 0
    const last = list.pop()!;
    list.splice(1, 0, last);
  }

  return fixtures.sort((a, b) => a.sortKey.localeCompare(b.sortKey)).map((f) => f.item);
}

export function computeStandings(
  teamIds: string[],
  matches: MatchItem[],
  teamsMap: Record<string, Team>
): TeamStanding[] {
  const table: Record<string, TeamStanding> = {};

  for (const tid of teamIds) {
    table[tid] = {
      teamId: tid,
      teamName: teamsMap[tid]?.name ?? 'Clube',
      played: 0,
      wins: 0,
      draws: 0,
      losses: 0,
      goalsFor: 0,
      goalsAgainst: 0,
      goalDiff: 0,
      points: 0,
    };
  }

  for (const m of matches) {
    if (m.status !== 'finished') continue;
    const home = table[m.homeTeamId];
    const away = table[m.awayTeamId];
    if (!home || !away) continue;

    home.played += 1;
    away.played += 1;
    home.goalsFor += m.homeScore;
    home.goalsAgainst += m.awayScore;
    away.goalsFor += m.awayScore;
    away.goalsAgainst += m.homeScore;

    if (m.homeScore > m.awayScore) {
      home.wins += 1;
      home.points += 3;
      away.losses += 1;
    } else if (m.homeScore < m.awayScore) {
      away.wins += 1;
      away.points += 3;
      home.losses += 1;
    } else {
      home.draws += 1;
      away.draws += 1;
      home.points += 1;
      away.points += 1;
    }
  }

  return Object.values(table)
    .map((row) => ({ ...row, goalDiff: row.goalsFor - row.goalsAgainst }))
    .sort((a, b) => {
      if (b.points !== a.points) return b.points - a.points;
      if (b.wins !== a.wins) return b.wins - a.wins;
      if (b.goalDiff !== a.goalDiff) return b.goalDiff - a.goalDiff;
      return b.goalsFor - a.goalsFor;
    });
}

export function isDemoRecordId(id: string): boolean {
  return id.startsWith('demo_');
}

export function computeTeamRecord(
  teamId: string,
  leagueMatches: MatchItem[],
  teamsMap: Record<string, Team> = {}
): { wins: number; draws: number; losses: number; played: number; points: number; goalDiff: number } {
  const involvedIds = new Set<string>([teamId]);
  for (const m of leagueMatches) {
    if (m.homeTeamId === teamId || m.awayTeamId === teamId) {
      involvedIds.add(m.homeTeamId);
      involvedIds.add(m.awayTeamId);
    }
  }
  const row = computeStandings(Array.from(involvedIds), leagueMatches, teamsMap).find(
    (s) => s.teamId === teamId
  );
  if (!row) {
    return { wins: 0, draws: 0, losses: 0, played: 0, points: 0, goalDiff: 0 };
  }
  return {
    wins: row.wins,
    draws: row.draws,
    losses: row.losses,
    played: row.played,
    points: row.points,
    goalDiff: row.goalDiff,
  };
}

export function daysUntilMatch(scheduledDay: string): number | null {
  const iso = parseScheduledDayToIso(scheduledDay);
  if (!iso) return null;
  const todayIso = getBrasiliaTodayIso();
  const [ty, tm, td] = todayIso.split('-').map((n) => parseInt(n, 10));
  const [my, mm, md] = iso.split('-').map((n) => parseInt(n, 10));
  if ([ty, tm, td, my, mm, md].some((n) => Number.isNaN(n))) return null;
  const todayUtc = Date.UTC(ty, tm - 1, td, 12, 0, 0);
  const matchUtc = Date.UTC(my, mm - 1, md, 12, 0, 0);
  return Math.round((matchUtc - todayUtc) / (24 * 60 * 60 * 1000));
}

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');
}

function buildMatchIcsEvent(
  match: MatchItem,
  championshipName: string,
  reminderDaysBefore: 1 | 2 = 1
): string {
  const iso = parseScheduledDayToIso(match.scheduledDay) || addDaysIso(getBrasiliaTodayIso(), 3);
  const [yStr, mStr, dStr] = iso.split('-');
  const timeMatch = match.scheduledTime.match(/(\d{1,2}):(\d{2})/);
  const hhBrt = timeMatch ? parseInt(timeMatch[1], 10) : 15;
  const mmBrt = timeMatch ? parseInt(timeMatch[2], 10) : 30;

  // Convert BRT (UTC-3) to UTC for standard DTSTART/DTEND
  const startUtc = new Date(
    Date.UTC(parseInt(yStr, 10), parseInt(mStr, 10) - 1, parseInt(dStr, 10), hhBrt + 3, mmBrt, 0)
  );
  const endUtc = new Date(startUtc.getTime() + 2 * 60 * 60 * 1000);

  const pad = (n: number) => String(n).padStart(2, '0');
  const fmtUtc = (dt: Date) =>
    `${dt.getUTCFullYear()}${pad(dt.getUTCMonth() + 1)}${pad(dt.getUTCDate())}T${pad(
      dt.getUTCHours()
    )}${pad(dt.getUTCMinutes())}00Z`;

  const leadLabel = reminderDaysBefore === 2 ? '2 dias antes' : '1 dia antes';
  const summary = `${match.homeTeamName} x ${match.awayTeamName} (${championshipName})`;
  const description = `Rodada ${match.round} · ${match.scheduledDay} às ${match.scheduledTime} (Horário de Brasília) · Mandante/Esquerda (${match.homeTeamName}): 2 coletes obrigatórios | Visitante/Direita (${match.awayTeamName}): 1 colete`;

  return [
    'BEGIN:VEVENT',
    `UID:${match.id}@aurafut.app`,
    `DTSTAMP:${fmtUtc(new Date())}`,
    `DTSTART:${fmtUtc(startUtc)}`,
    `DTEND:${fmtUtc(endUtc)}`,
    `SUMMARY:${escapeIcsText(summary)}`,
    `LOCATION:${escapeIcsText(match.location)}`,
    `DESCRIPTION:${escapeIcsText(description)}`,
    'BEGIN:VALARM',
    `TRIGGER:-P${reminderDaysBefore}D`,
    'ACTION:DISPLAY',
    `DESCRIPTION:${escapeIcsText(`Lembrete (${leadLabel}): ${summary} em ${match.location}`)}`,
    'END:VALARM',
    'BEGIN:VALARM',
    'TRIGGER:-PT2H',
    'ACTION:DISPLAY',
    `DESCRIPTION:${escapeIcsText(`É daqui a 2h! ${summary} às ${match.scheduledTime}`)}`,
    'END:VALARM',
    'END:VEVENT',
  ].join('\r\n');
}

function triggerIcsDownload(icsContent: string, filename: string) {
  const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadMatchIcs(
  match: MatchItem,
  championshipName: string,
  reminderDaysBefore: 1 | 2 = 1
) {
  const ics = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//AURA FUT//Campeonatos//PT',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    buildMatchIcsEvent(match, championshipName, reminderDaysBefore),
    'END:VCALENDAR',
  ].join('\r\n');

  triggerIcsDownload(ics, `jogo-rodada-${match.round}.ics`);
}

export function downloadAllMatchesIcs(
  matches: MatchItem[],
  championshipNames: Record<string, string>,
  reminderDaysBefore: 1 | 2 = 1,
  fileLabel = 'jogos-aura-fut'
): number {
  const upcoming = matches.filter((m) => {
    if (m.status !== 'scheduled') return false;
    const diff = daysUntilMatch(m.scheduledDay);
    return diff === null || diff >= 0;
  });
  if (upcoming.length === 0) return 0;

  const events = upcoming.map((m) =>
    buildMatchIcsEvent(m, championshipNames[m.championshipId] || 'Campeonato AURA FUT', reminderDaysBefore)
  );

  const ics = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//AURA FUT//Campeonatos//PT',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeIcsText('Jogos Oficiais · AURA FUT')}`,
    'X-WR-TIMEZONE:America/Sao_Paulo',
    ...events,
    'END:VCALENDAR',
  ].join('\r\n');

  const safeName = fileLabel
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'jogos-aura-fut';
  triggerIcsDownload(ics, `${safeName}.ics`);
  return upcoming.length;
}

export type PenaltySide = 'home' | 'away';
export type PenaltyPhase =
  | 'regular_5'
  | 'sudden_death'
  | 'ended_early'
  | 'ended_regular'
  | 'ended_sudden_death';

export interface PenaltyShootoutEvaluation {
  homeGoals: number;
  awayGoals: number;
  homeTaken: number;
  awayTaken: number;
  homeRemainingIn5: number;
  awayRemainingIn5: number;
  isFinished: boolean;
  winnerSide: PenaltySide | null;
  phase: PenaltyPhase;
  nextKicker: PenaltySide | null;
  canUndo: boolean;
  lastKicker: PenaltySide | null;
  displayRounds: number;
  statusText: string;
}

export function evaluatePenaltyShootout(
  homeSeqRaw: string,
  awaySeqRaw: string,
  firstKicker: PenaltySide
): PenaltyShootoutEvaluation {
  const homeSeq = homeSeqRaw.replace(/[^OX]/g, '');
  const awaySeq = awaySeqRaw.replace(/[^OX]/g, '');

  const homeTaken = homeSeq.length;
  const awayTaken = awaySeq.length;
  const homeGoals = (homeSeq.match(/O/g) || []).length;
  const awayGoals = (awaySeq.match(/O/g) || []).length;

  const homeRemainingIn5 = Math.max(0, 5 - homeTaken);
  const awayRemainingIn5 = Math.max(0, 5 - awayTaken);

  let isFinished = false;
  let winnerSide: PenaltySide | null = null;
  let phase: PenaltyPhase = 'regular_5';
  let statusText = 'Série inicial de 5 cobranças alternadas';

  if (homeTaken <= 5 && awayTaken <= 5 && (homeTaken < 5 || awayTaken < 5)) {
    if (homeGoals > awayGoals + awayRemainingIn5) {
      isFinished = true;
      winnerSide = 'home';
      phase = 'ended_early';
      statusText = `Encerrado matematicamente (${homeTaken}x${awayTaken} cobr.): vantagem inalcançável`;
    } else if (awayGoals > homeGoals + homeRemainingIn5) {
      isFinished = true;
      winnerSide = 'away';
      phase = 'ended_early';
      statusText = `Encerrado matematicamente (${homeTaken}x${awayTaken} cobr.): vantagem inalcançável`;
    } else {
      phase = 'regular_5';
      statusText = `Série de 5 cobranças (${Math.min(5, Math.max(homeTaken, awayTaken))}/5)`;
    }
  } else if (homeTaken === 5 && awayTaken === 5) {
    if (homeGoals > awayGoals) {
      isFinished = true;
      winnerSide = 'home';
      phase = 'ended_regular';
      statusText = 'Decidido ao fim da série regular de 5 cobranças';
    } else if (awayGoals > homeGoals) {
      isFinished = true;
      winnerSide = 'away';
      phase = 'ended_regular';
      statusText = 'Decidido ao fim da série regular de 5 cobranças';
    } else {
      isFinished = false;
      winnerSide = null;
      phase = 'sudden_death';
      statusText = 'Empate após 5 cobranças · Cobranças alternadas (morte súbita)';
    }
  } else {
    // Sudden death (beyond 5 kicks)
    phase = 'sudden_death';
    if (homeTaken === awayTaken && homeGoals !== awayGoals) {
      isFinished = true;
      winnerSide = homeGoals > awayGoals ? 'home' : 'away';
      phase = 'ended_sudden_death';
      statusText = `Decidido nas cobranças alternadas (${homeTaken}ª série)`;
    } else if (homeTaken === awayTaken) {
      statusText = `Morte súbita · ${homeTaken + 1}ª série alternada`;
    } else {
      statusText = `Morte súbita · Aguardando cobrança de igualdade (${Math.max(homeTaken, awayTaken)}ª série)`;
    }
  }

  let nextKicker: PenaltySide | null = null;
  if (!isFinished) {
    if (homeTaken === awayTaken) {
      nextKicker = firstKicker;
    } else {
      nextKicker = homeTaken > awayTaken ? 'away' : 'home';
    }
  }

  let lastKicker: PenaltySide | null = null;
  if (homeTaken > 0 || awayTaken > 0) {
    if (homeTaken > awayTaken) lastKicker = 'home';
    else if (awayTaken > homeTaken) lastKicker = 'away';
    else lastKicker = firstKicker === 'home' ? 'away' : 'home';
  }

  const maxTaken = Math.max(homeTaken, awayTaken);
  const displayRounds = isFinished
    ? Math.max(5, maxTaken)
    : maxTaken >= 5 && homeTaken === awayTaken
    ? maxTaken + 1
    : Math.max(5, maxTaken);

  return {
    homeGoals,
    awayGoals,
    homeTaken,
    awayTaken,
    homeRemainingIn5,
    awayRemainingIn5,
    isFinished,
    winnerSide,
    phase,
    nextKicker,
    canUndo: homeTaken > 0 || awayTaken > 0,
    lastKicker,
    displayRounds,
    statusText,
  };
}

export function getMatchOutcome(match: MatchItem): {
  homeWon: boolean;
  awayWon: boolean;
  isDraw: boolean;
  isPenalties: boolean;
  winnerTeamId: string | null;
  loserTeamId: string | null;
} {
  if (match.status !== 'finished') {
    return {
      homeWon: false,
      awayWon: false,
      isDraw: false,
      isPenalties: false,
      winnerTeamId: null,
      loserTeamId: null,
    };
  }

  if (match.homeScore > match.awayScore) {
    return {
      homeWon: true,
      awayWon: false,
      isDraw: false,
      isPenalties: false,
      winnerTeamId: match.homeTeamId,
      loserTeamId: match.awayTeamId,
    };
  }

  if (match.awayScore > match.homeScore) {
    return {
      homeWon: false,
      awayWon: true,
      isDraw: false,
      isPenalties: false,
      winnerTeamId: match.awayTeamId,
      loserTeamId: match.homeTeamId,
    };
  }

  if (
    match.decidedByPenalties &&
    match.penaltyWinnerTeamId &&
    (match.penaltyWinnerTeamId === match.homeTeamId ||
      match.penaltyWinnerTeamId === match.awayTeamId)
  ) {
    const homeWon = match.penaltyWinnerTeamId === match.homeTeamId;
    return {
      homeWon,
      awayWon: !homeWon,
      isDraw: false,
      isPenalties: true,
      winnerTeamId: match.penaltyWinnerTeamId,
      loserTeamId: homeWon ? match.awayTeamId : match.homeTeamId,
    };
  }

  return {
    homeWon: false,
    awayWon: false,
    isDraw: true,
    isPenalties: false,
    winnerTeamId: null,
    loserTeamId: null,
  };
}

