import React, { useEffect, useMemo, useState } from 'react';
import {
  EmailAuthProvider,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { useMapsLibrary } from '@vis.gl/react-google-maps';
import {
  Plus,
  Trophy,
  Users,
  CalendarCheck,
  ArrowLeft,
  CheckCircle2,
  Play,
  X,
  Lock,
  Sparkles,
  KeyRound,
  RotateCcw,
  FileText,
  Copy,
  Check,
  CalendarClock,
  Clock,
  RefreshCw,
  MapPin,
  ExternalLink,
  Loader2,
  Globe,
  ShieldCheck,
  Ticket,
  Ban,
  Edit3,
  LayoutGrid,
  Table2,
  Search,
  ChevronRight,
  MessageCircle,
  Trash2,
  Image as ImageIcon,
  Share2,
} from 'lucide-react';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  buildGoogleMapsSearchUrl,
  GMP_ATTRIBUTION_IDS,
  GOOGLE_MAPS_API_KEY,
  reportMapsQuotaIfNeeded,
} from '../lib/maps';
import {
  buildPrivateInviteUrl,
  buildPrivateInviteWhatsappUrl,
  formatDiscordInvite,
  generatePrivateInviteLinkCode,
  generateSafeId,
  generateTeamInviteCode,
  isRootOwnerEmail,
  isValidShortInviteCode,
  LIMITS,
  parseDiscordInviteCode,
  parsePrivateInviteToken,
  sanitizeText,
} from '../lib/validation';
import { enrollFictionalTeamsInChampionship } from '../lib/sampleTeams';
import { BrazilCityPicker } from './BrazilCityPicker';
import { PlaceVenuePicker } from './PlaceVenuePicker';
import { VenueMapPreview } from './VenueMapPreview';
import {
  addDaysIso,
  computeStandings,
  evaluatePenaltyShootout,
  formatBrasiliaDayFromIso,
  generateChampionshipFixtures,
  generateNextKnockoutFixtures,
  getBrasiliaNowLabel,
  getBrasiliaTodayIso,
  getKnockoutPhaseLabel,
  getMatchOutcome,
  MODALITY_RULES,
  parseScheduledDayToIso,
  PenaltySide,
  summarizeTeamsDayAvailability,
} from '../lib/schedule';
import {
  AppGlobalConfig,
  Championship,
  ChampionshipAccessMode,
  ChampionshipCreationType,
  ChampionshipFormat,
  DAYS_OF_WEEK,
  DEFAULT_APP_CONFIG,
  FORMAT_LABELS,
  MatchItem,
  Modality,
  MODALITY_LABELS,
  Team,
  TeamInvite,
} from '../types';
import { CrestAvatar } from './CrestAvatar';
import { MatchCardGeneratorModal } from './MatchCardGeneratorModal';
import { BracketSkeleton, InviteRowSkeleton, MatchListSkeleton, StandingsSkeleton } from './Skeletons';

interface ChampionshipsViewProps {
  uid: string;
  myTeam: Team | null;
  championships: Championship[];
  teamsMap: Record<string, Team>;
  appConfig?: AppGlobalConfig;
  isAdmin?: boolean;
  isRootAdmin?: boolean;
  isChampionshipProMode?: boolean;
  canCreateChampionships?: boolean;
  initialSelectedChampId?: string | null;
  onClearInitialChampId?: () => void;
  initialFilter?: 'all' | 'open' | 'ongoing' | 'finished' | null;
  onClearInitialFilter?: () => void;
  initialOpenCreate?: boolean;
  onClearInitialOpenCreate?: () => void;
  initialInviteCode?: string | null;
  onClearInitialInviteCode?: () => void;
  onRefreshData: () => Promise<void>;
  onRequireTeamSetup: () => void;
  onBack: () => void;
  onGoHome: () => void;
  onToast: (msg: string) => void;
  publicMode?: boolean;
  onRequestSignIn?: () => void;
}

export function ChampionshipsView({
  uid,
  myTeam,
  championships,
  teamsMap,
  appConfig: _appConfig = DEFAULT_APP_CONFIG,
  isAdmin = false,
  isRootAdmin = false,
  isChampionshipProMode = false,
  canCreateChampionships,
  initialSelectedChampId = null,
  onClearInitialChampId,
  initialFilter = null,
  onClearInitialFilter,
  initialOpenCreate = false,
  onClearInitialOpenCreate,
  initialInviteCode = null,
  onClearInitialInviteCode,
  onRefreshData,
  onRequireTeamSetup,
  onBack,
  onGoHome,
  onToast,
  publicMode = false,
  onRequestSignIn,
}: ChampionshipsViewProps) {
  const canCreateChamp = publicMode
    ? false
    : typeof canCreateChampionships === 'boolean'
      ? canCreateChampionships
      : isAdmin || isChampionshipProMode;

  const canDeleteChamp = Boolean(
    isRootAdmin &&
      auth.currentUser &&
      isRootOwnerEmail(auth.currentUser.email) &&
      auth.currentUser.emailVerified
  );

  const [filter, setFilter] = useState<'open' | 'ongoing' | 'finished'>(
    initialFilter === 'ongoing' || initialFilter === 'finished' ? initialFilter : 'open'
  );
  const [champSearch, setChampSearch] = useState('');
  const [listViewMode, setListViewMode] = useState<'cards' | 'table'>(() => {
    if (typeof window === 'undefined') return 'cards';
    return window.localStorage.getItem('aurafut_champs_view') === 'table' ? 'table' : 'cards';
  });
  const [selectedChampId, setSelectedChampId] = useState<string | null>(initialSelectedChampId);
  const [showCreateModal, setShowCreateModal] = useState(false);

  // Selected championship matches
  const [matches, setMatches] = useState<MatchItem[]>([]);
  const [loadingMatches, setLoadingMatches] = useState(false);
  const [busyAction, setBusyAction] = useState(false);
  const [teamSearchQuery, setTeamSearchQuery] = useState('');
  const [onlyMyTeam, setOnlyMyTeam] = useState(false);
  const [artMatch, setArtMatch] = useState<{ match: MatchItem; roundLabel: string } | null>(null);

  // Single permanent reusable invite link per private championship (no 20-min expiry)
  const [activeInviteLinkCode, setActiveInviteLinkCode] = useState<string | null>(null);
  const [activeInviteReusable, setActiveInviteReusable] = useState(false);
  const [activeInviteUseCount, setActiveInviteUseCount] = useState(0);
  const [loadingInviteLink, setLoadingInviteLink] = useState(false);
  const [generatingInviteLink, setGeneratingInviteLink] = useState(false);
  const [upgradingInviteLink, setUpgradingInviteLink] = useState(false);
  const [copiedInviteLink, setCopiedInviteLink] = useState(false);
  const [copiedInviteUrl, setCopiedInviteUrl] = useState(false);
  const [copiedPublicLink, setCopiedPublicLink] = useState(false);
  const [copiedChampId, setCopiedChampId] = useState(false);
  const [removeTeamTarget, setRemoveTeamTarget] = useState<{
    teamId: string;
    teamName: string;
  } | null>(null);
  const [removingTeamBusy, setRemovingTeamBusy] = useState(false);

  // Schedule reset / format switch modal (requires app login password + logs to Admin)
  const [showResetModal, setShowResetModal] = useState(false);
  const [resetFormat, setResetFormat] = useState<ChampionshipFormat>('league');
  const [resetReason, setResetReason] = useState('');
  const [resetLoginPassword, setResetLoginPassword] = useState('');
  const [resetError, setResetError] = useState('');
  const [resettingSchedule, setResettingSchedule] = useState(false);

  // Per-match referee observation tab
  const [openObsMatchId, setOpenObsMatchId] = useState<string | null>(null);
  const [obsDraft, setObsDraft] = useState('');
  const [savingObs, setSavingObs] = useState(false);

  // Score editor modal state (including FIFA/IFAB penalty shootout)
  const [editingMatch, setEditingMatch] = useState<MatchItem | null>(null);
  const [scoreMode, setScoreMode] = useState<'normal' | 'wo'>('normal');
  const [woAbsentTeamId, setWoAbsentTeamId] = useState<string>('');
  const [scoreHome, setScoreHome] = useState(0);
  const [scoreAway, setScoreAway] = useState(0);
  const [penaltiesEnabled, setPenaltiesEnabled] = useState(false);
  const [penaltyFirstSide, setPenaltyFirstSide] = useState<PenaltySide>('home');
  const [penaltyHomeSeq, setPenaltyHomeSeq] = useState('');
  const [penaltyAwaySeq, setPenaltyAwaySeq] = useState('');
  const [scoreError, setScoreError] = useState('');

  // Individual match date / time / location manual editor
  const [scheduleEditMatch, setScheduleEditMatch] = useState<MatchItem | null>(null);
  const [editMatchDateIso, setEditMatchDateIso] = useState('');
  const [editMatchTime, setEditMatchTime] = useState('15:30');
  const [editMatchLocation, setEditMatchLocation] = useState('');
  const [editMatchPlaceId, setEditMatchPlaceId] = useState('');
  const [editMatchLat, setEditMatchLat] = useState<number | undefined>(undefined);
  const [editMatchLng, setEditMatchLng] = useState<number | undefined>(undefined);
  const [editMatchNotify, setEditMatchNotify] = useState(true);
  const [editScheduleError, setEditScheduleError] = useState('');
  const [savingScheduleEdit, setSavingScheduleEdit] = useState(false);

  // Bulk regional holiday rescheduler modal
  const [showHolidayModal, setShowHolidayModal] = useState(false);
  const [holidaySourceDay, setHolidaySourceDay] = useState('');
  const [holidayTargetDateIso, setHolidayTargetDateIso] = useState('');
  const [holidayTimeMode, setHolidayTimeMode] = useState<'keep' | 'override'>('keep');
  const [holidayNewTime, setHolidayNewTime] = useState('19:30');
  const [holidayNewLocation, setHolidayNewLocation] = useState('');
  const [holidayNotifyTeams, setHolidayNotifyTeams] = useState(true);
  const [holidayError, setHolidayError] = useState('');
  const [savingHoliday, setSavingHoliday] = useState(false);

  // Pre-start schedule configuration (Brasília calendar & max matches per day)
  const [scheduleDays, setScheduleDays] = useState<string[]>(['sab', 'dom']);
  const [scheduleMaxPerDay, setScheduleMaxPerDay] = useState<number>(3);
  const [leagueRoundFilter, setLeagueRoundFilter] = useState<'all' | number>('all');
  const [leagueMatchVisibleLimit, setLeagueMatchVisibleLimit] = useState<number>(36);

  const placesLib = useMapsLibrary('places');

  // Create Championship form state
  const [champName, setChampName] = useState('');
  const [champCity, setChampCity] = useState(myTeam?.city || 'São Paulo - SP');
  const [champVenueAddress, setChampVenueAddress] = useState('');
  const [champVenuePlaceId, setChampVenuePlaceId] = useState('');
  const [champVenueLat, setChampVenueLat] = useState<number | undefined>(undefined);
  const [champVenueLng, setChampVenueLng] = useState<number | undefined>(undefined);
  const [locatingCreateVenue, setLocatingCreateVenue] = useState(false);
  const [createVenueLookupMsg, setCreateVenueLookupMsg] = useState('');
  const [showCreateMapPreview, setShowCreateMapPreview] = useState(false);

  const [champFormat, setChampFormat] = useState<ChampionshipFormat>('league');
  const [champModality, setChampModality] = useState<Modality>(myTeam?.preferredFormat || 'society');
  const [champMaxTeams, setChampMaxTeams] = useState(8);
  const [champDays, setChampDays] = useState<string[]>(['sab', 'dom']);
  const [champMaxPerDay, setChampMaxPerDay] = useState<number>(3);
  const [champDesc, setChampDesc] = useState('');
  const [adminHostTeamId, setAdminHostTeamId] = useState('');
  const [createError, setCreateError] = useState('');

  const [createMode, setCreateMode] = useState<ChampionshipCreationType>(() =>
    isAdmin ? 'admin_managed' : 'paid_organizer'
  );
  const [createAccessMode, setCreateAccessMode] = useState<ChampionshipAccessMode>('public');

  // Organizer Post-Creation Full Edit Modal & Quick Access Mode Switch
  const [switchingAccessMode, setSwitchingAccessMode] = useState(false);
  const [showEditChampModal, setShowEditChampModal] = useState(false);
  const [editChampName, setEditChampName] = useState('');
  const [editChampCity, setEditChampCity] = useState('');
  const [editChampVenue, setEditChampVenue] = useState('');
  const [editModalVenuePlaceId, setEditModalVenuePlaceId] = useState('');
  const [editModalVenueLat, setEditModalVenueLat] = useState<number | undefined>(undefined);
  const [editModalVenueLng, setEditModalVenueLng] = useState<number | undefined>(undefined);
  const [editChampAccessMode, setEditChampAccessMode] =
    useState<ChampionshipAccessMode>('public');
  const [editChampModality, setEditChampModality] = useState<Modality>('society');
  const [editChampFormat, setEditChampFormat] = useState<ChampionshipFormat>('league');
  const [editChampMaxTeams, setEditChampMaxTeams] = useState<number>(8);
  const [editChampDays, setEditChampDays] = useState<string[]>(['sab', 'dom']);
  const [editChampMaxPerDay, setEditChampMaxPerDay] = useState<number>(3);
  const [editChampDesc, setEditChampDesc] = useState('');
  const [editChampError, setEditChampError] = useState('');
  const [savingEditChamp, setSavingEditChamp] = useState(false);

  // Root-only (7caiquess@gmail.com) Permanent Championship Deletion modal state
  const [deleteChampTarget, setDeleteChampTarget] = useState<Championship | null>(null);
  const [deletingChamp, setDeletingChamp] = useState(false);
  const [deleteChampError, setDeleteChampError] = useState('');

  // Private Invite Redemption & Manager state (Detail View)
  const [inviteCodeInput, setInviteCodeInput] = useState('');
  const [redeemingInvite, setRedeemingInvite] = useState(false);
  const [inviteRedeemError, setInviteRedeemError] = useState('');
  const [myPendingInvite, setMyPendingInvite] = useState<TeamInvite | null>(null);
  const [champInvitesList, setChampInvitesList] = useState<TeamInvite[]>([]);
  const [loadingChampInvites, setLoadingChampInvites] = useState(false);
  const [creatingInviteTeamId, setCreatingInviteTeamId] = useState<string | null>(null);
  const [revokingInviteCode, setRevokingInviteCode] = useState<string | null>(null);
  const [copiedInviteCode, setCopiedInviteCode] = useState<string | null>(null);

  // Championship Headquarters Inline Edit state
  const [editingChampVenue, setEditingChampVenue] = useState(false);
  const [editChampVenueAddress, setEditChampVenueAddress] = useState('');
  const [editChampVenuePlaceId, setEditChampVenuePlaceId] = useState('');
  const [editChampVenueLat, setEditChampVenueLat] = useState<number | undefined>(undefined);
  const [editChampVenueLng, setEditChampVenueLng] = useState<number | undefined>(undefined);
  const [savingChampVenue, setSavingChampVenue] = useState(false);

  useEffect(() => {
    if (myTeam) {
      setChampCity(myTeam.city);
      setChampModality(myTeam.preferredFormat);
    }
  }, [myTeam]);

  useEffect(() => {
    if (initialSelectedChampId) {
      setSelectedChampId(initialSelectedChampId);
      onClearInitialChampId?.();
    }
  }, [initialSelectedChampId, onClearInitialChampId]);

  useEffect(() => {
    if (
      initialFilter === 'open' ||
      initialFilter === 'ongoing' ||
      initialFilter === 'finished'
    ) {
      setFilter(initialFilter);
      if (!initialSelectedChampId) setSelectedChampId(null);
      onClearInitialFilter?.();
    } else if (initialFilter === 'all') {
      setFilter('open');
      if (!initialSelectedChampId) setSelectedChampId(null);
      onClearInitialFilter?.();
    }
  }, [initialFilter, initialSelectedChampId, onClearInitialFilter]);

  useEffect(() => {
    if (initialInviteCode) {
      setInviteCodeInput(initialInviteCode);
      setInviteRedeemError('');
    }
  }, [initialInviteCode]);

  useEffect(() => {
    if (initialOpenCreate) {
      if (canCreateChamp) {
        setSelectedChampId(null);
        setShowCreateModal(true);
      }
      onClearInitialOpenCreate?.();
    }
  }, [initialOpenCreate, canCreateChamp, onClearInitialOpenCreate]);

  const selectedChamp = useMemo(
    () => championships.find((c) => c.id === selectedChampId) || null,
    [championships, selectedChampId]
  );

  const standingsMemo = useMemo(
    () =>
      selectedChamp
        ? computeStandings(selectedChamp.teamIds, matches, teamsMap)
        : [],
    [selectedChamp, matches, teamsMap]
  );

  const leagueRounds = useMemo(
    () => Array.from(new Set(matches.map((m) => m.round))).sort((a, b) => a - b),
    [matches]
  );

  const penaltyEval = useMemo(
    () => evaluatePenaltyShootout(penaltyHomeSeq, penaltyAwaySeq, penaltyFirstSide),
    [penaltyHomeSeq, penaltyAwaySeq, penaltyFirstSide]
  );

  useEffect(() => {
    if (!selectedChamp) return;
    setScheduleDays(
      selectedChamp.preferredDays.length > 0 ? selectedChamp.preferredDays : ['sab', 'dom']
    );
    const savedMax = selectedChamp.maxMatchesPerDay || 3;
    setScheduleMaxPerDay(Math.max(3, Math.min(12, savedMax)));
    setResetFormat(selectedChamp.format);
    setOpenObsMatchId(null);
    setObsDraft('');
    setScheduleEditMatch(null);
    setShowHolidayModal(false);
    setEditingChampVenue(false);
    setEditChampVenueAddress(selectedChamp.venueAddress || '');
    setEditChampVenuePlaceId(selectedChamp.venuePlaceId || '');
    setEditChampVenueLat(selectedChamp.venueLat);
    setEditChampVenueLng(selectedChamp.venueLng);
    setTeamSearchQuery('');
    setOnlyMyTeam(false);
  }, [selectedChamp]);

  // Load single permanent reusable invite link for selected private championship (admin/owner)
  useEffect(() => {
    setActiveInviteLinkCode(null);
    setActiveInviteReusable(false);
    setActiveInviteUseCount(0);
    if (!selectedChamp || selectedChamp.accessMode !== 'private_invite' || !isAdmin) {
      setLoadingInviteLink(false);
      return;
    }

    let active = true;
    setLoadingInviteLink(true);
    async function loadActiveInviteLink() {
      if (!selectedChamp) return;
      try {
        const snap = await getDocs(
          query(
            collection(db, 'championships', selectedChamp.id, 'inviteLinks'),
            limit(30)
          )
        );
        if (!active) return;
        let foundCode: string | null = null;
        let foundReusable = false;
        let foundUseCount = 0;

        for (const d of snap.docs) {
          const data = d.data() as {
            status?: string;
            reusable?: boolean;
            useCount?: number;
          };
          if (data.status === 'active' && d.id.length === 8) {
            const isReuse = data.reusable === true;
            if (!foundCode || (isReuse && !foundReusable)) {
              foundCode = d.id;
              foundReusable = isReuse;
              foundUseCount =
                typeof data.useCount === 'number' && Number.isFinite(data.useCount)
                  ? data.useCount
                  : 0;
            }
          }
        }
        setActiveInviteLinkCode(foundCode);
        setActiveInviteReusable(foundReusable);
        setActiveInviteUseCount(foundUseCount);
      } catch {
        if (active) {
          setActiveInviteLinkCode(null);
          setActiveInviteReusable(false);
          setActiveInviteUseCount(0);
        }
      } finally {
        if (active) setLoadingInviteLink(false);
      }
    }
    loadActiveInviteLink();
    return () => {
      active = false;
    };
  }, [selectedChamp?.id, selectedChamp?.accessMode, selectedChamp?.teamIds.length, isAdmin]);

  useEffect(() => {
    if (!showCreateModal) return;
    setCreateMode(isAdmin ? 'admin_managed' : 'paid_organizer');
    setCreateError('');
  }, [showCreateModal, isAdmin]);

  // Load private invites for selected private championship (my pending invite OR admin list)
  useEffect(() => {
    if (publicMode || !selectedChamp || selectedChamp.accessMode !== 'private_invite') {
      setMyPendingInvite(null);
      setChampInvitesList([]);
      setInviteRedeemError('');
      if (!initialInviteCode) setInviteCodeInput('');
      return;
    }

    let active = true;

    async function loadInvites() {
      if (!selectedChamp) return;
      if (isAdmin) {
        setLoadingChampInvites(true);
        try {
          const snap = await getDocs(
            query(collection(db, 'championships', selectedChamp.id, 'teamInvites'), limit(200))
          );
          if (!active) return;
          const items: TeamInvite[] = snap.docs.map((d) => ({
            code: d.id,
            ...(d.data() as Omit<TeamInvite, 'code'>),
          }));
          items.sort((a, b) => {
            const rank = { pending: 0, accepted: 1, revoked: 2 };
            return rank[a.status] - rank[b.status];
          });
          setChampInvitesList(items);
        } catch {
          // Non-fatal
        } finally {
          if (active) setLoadingChampInvites(false);
        }
      }

      if (myTeam) {
        try {
          const mySnap = await getDocs(
            query(
              collection(db, 'championships', selectedChamp.id, 'teamInvites'),
              where('targetOwnerId', '==', uid),
              limit(15)
            )
          );
          if (!active) return;
          const mine = mySnap.docs
            .map((d) => ({ code: d.id, ...(d.data() as Omit<TeamInvite, 'code'>) }))
            .find((i) => i.targetTeamId === myTeam.id && i.status === 'pending');
          setMyPendingInvite(mine || null);
        } catch {
          if (active) setMyPendingInvite(null);
        }
      }
    }

    loadInvites();
    return () => {
      active = false;
    };
  }, [
    selectedChamp?.id,
    selectedChamp?.accessMode,
    uid,
    myTeam?.id,
    isAdmin,
    initialInviteCode,
  ]);

  const filteredChamps = useMemo(() => {
    const q = champSearch.trim().toLowerCase();
    return championships.filter((c) => {
      if (c.status !== filter) return false;
      if (q) {
        const haystack = `${c.name} ${c.city} ${c.venueAddress || ''} ${MODALITY_LABELS[c.modality]} ${FORMAT_LABELS[c.format]}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [championships, filter, champSearch]);

  useEffect(() => {
    if (!selectedChampId) {
      setMatches([]);
      return;
    }
    let active = true;
    async function loadMatches() {
      setLoadingMatches(true);
      const path = `championships/${selectedChampId}/matches`;
      try {
        const q = query(collection(db, path), orderBy('round', 'asc'), limit(2200));
        const snap = await getDocs(q);
        if (!active) return;
        const list: MatchItem[] = snap.docs
          .map((d) => ({
            id: d.id,
            ...(d.data() as Omit<MatchItem, 'id'>),
          }))
          .sort((a, b) => {
            if (a.round !== b.round) return a.round - b.round;
            const isoA = parseScheduledDayToIso(a.scheduledDay) || a.scheduledDay;
            const isoB = parseScheduledDayToIso(b.scheduledDay) || b.scheduledDay;
            if (isoA !== isoB) return isoA.localeCompare(isoB);
            return a.scheduledTime.localeCompare(b.scheduledTime);
          });
        setMatches(list);
        setLeagueMatchVisibleLimit(36);
        if (list.length > 60) {
          const nextRound = list.find((m) => m.status === 'scheduled')?.round ?? list[0].round;
          setLeagueRoundFilter(nextRound);
        } else {
          setLeagueRoundFilter('all');
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, path);
      } finally {
        if (active) setLoadingMatches(false);
      }
    }
    loadMatches();
    return () => {
      active = false;
    };
  }, [selectedChampId]);

  function toggleDay(dayKey: string) {
    setChampDays((prev) =>
      prev.includes(dayKey) ? prev.filter((d) => d !== dayKey) : [...prev, dayKey]
    );
  }

  async function handleLocateCreateVenueOnMap() {
    const query = (champVenueAddress || champCity).trim();
    if (query.length < 3) {
      setCreateVenueLookupMsg('Digite o endereço completo com número ou cidade primeiro.');
      return;
    }

    if (typeof champVenueLat === 'number' && typeof champVenueLng === 'number') {
      setShowCreateMapPreview((prev) => !prev);
      setCreateVenueLookupMsg('');
      return;
    }

    if (!placesLib) {
      setCreateVenueLookupMsg('Aguarde o carregamento do Google Maps ou abra pelo link externo.');
      return;
    }

    setLocatingCreateVenue(true);
    setCreateVenueLookupMsg('');
    try {
      const searchQuery =
        champCity && !query.toLowerCase().includes(champCity.split('-')[0].trim().toLowerCase())
          ? `${query}, ${champCity}`
          : query;

      const { places } = await placesLib.Place.searchByText({
        textQuery: searchQuery,
        fields: ['displayName', 'formattedAddress', 'location', 'id'],
        language: 'pt-BR',
        region: 'br',
        maxResultCount: 1,
        internalUsageAttributionIds: GMP_ATTRIBUTION_IDS,
      });

      const first = places?.[0];
      if (!first?.location) {
        setCreateVenueLookupMsg(
          'Não foi possível pinçar esse endereço automaticamente. Verifique rua e número ou use o link "Abrir no Google Maps".'
        );
        return;
      }

      const resolvedAddress = (
        first.formattedAddress ||
        first.displayName ||
        query
      ).slice(0, LIMITS.CHAMP_VENUE_MAX);
      setChampVenueAddress(resolvedAddress);
      setChampVenuePlaceId(first.id || '');
      setChampVenueLat(first.location.lat());
      setChampVenueLng(first.location.lng());
      setShowCreateMapPreview(true);
    } catch (err) {
      const isQuota = reportMapsQuotaIfNeeded(err);
      setCreateVenueLookupMsg(
        isQuota
          ? 'Cota diária do Google Maps atingida. Use o botão "Abrir no Google Maps".'
          : 'Erro ao localizar endereço no mapa. Tente selecionar uma sugestão da lista.'
      );
    } finally {
      setLocatingCreateVenue(false);
    }
  }

  async function handleSaveChampVenue(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedChamp) return;
    if (!isAdmin) return;

    const cleanVenue = sanitizeText(editChampVenueAddress, LIMITS.CHAMP_VENUE_MAX);
    const cleanPlaceId = sanitizeText(editChampVenuePlaceId, 160);
    const hasCoords =
      typeof editChampVenueLat === 'number' &&
      Number.isFinite(editChampVenueLat) &&
      typeof editChampVenueLng === 'number' &&
      Number.isFinite(editChampVenueLng);

    setSavingChampVenue(true);
    try {
      await updateDoc(doc(db, 'championships', selectedChamp.id), {
        venueAddress: cleanVenue,
        venuePlaceId: cleanPlaceId,
        ...(hasCoords
          ? { venueLat: editChampVenueLat, venueLng: editChampVenueLng }
          : {}),
        updatedAt: serverTimestamp(),
      });
      setEditingChampVenue(false);
      await onRefreshData();
      onToast('Endereço da sede do campeonato atualizado!');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `championships/${selectedChamp.id}`);
    } finally {
      setSavingChampVenue(false);
    }
  }

  async function handleSwitchAccessMode(champ: Championship, nextMode: ChampionshipAccessMode) {
    if (!isAdmin) return;
    if (champ.accessMode === nextMode) return;
    setSwitchingAccessMode(true);
    try {
      await updateDoc(doc(db, 'championships', champ.id), {
        accessMode: nextMode,
        updatedAt: serverTimestamp(),
      });
      await onRefreshData();
      onToast(
        nextMode === 'private_invite'
          ? 'Campeonato alterado para Privado: agora apenas equipes com convite exclusivo podem entrar.'
          : 'Campeonato alterado para Aberto ao Público: qualquer equipe pode se inscrever.'
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `championships/${champ.id}`);
    } finally {
      setSwitchingAccessMode(false);
    }
  }

  function openEditChampModal(champ: Championship) {
    setEditChampName(champ.name);
    setEditChampCity(champ.city);
    setEditChampVenue(champ.venueAddress || '');
    setEditModalVenuePlaceId(champ.venuePlaceId || '');
    setEditModalVenueLat(champ.venueLat);
    setEditModalVenueLng(champ.venueLng);
    setEditChampAccessMode(champ.accessMode === 'private_invite' ? 'private_invite' : 'public');
    setEditChampModality(champ.modality);
    setEditChampFormat(champ.format);
    setEditChampMaxTeams(champ.maxTeams);
    setEditChampDays(champ.preferredDays.length > 0 ? champ.preferredDays : ['sab', 'dom']);
    setEditChampMaxPerDay(Math.max(3, Math.min(12, champ.maxMatchesPerDay || 3)));
    setEditChampDesc(champ.description || '');
    setEditChampError('');
    setShowEditChampModal(true);
  }

  async function handleSaveEditChamp(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedChamp || !isAdmin) return;

    const cleanName = sanitizeText(editChampName, LIMITS.CHAMP_NAME_MAX);
    const cleanCity = sanitizeText(editChampCity, LIMITS.CITY_MAX);
    const cleanVenue = sanitizeText(editChampVenue, LIMITS.CHAMP_VENUE_MAX);
    const cleanVenuePlaceId = sanitizeText(editModalVenuePlaceId, 160);
    const cleanDesc = sanitizeText(editChampDesc, LIMITS.CHAMP_DESC_MAX);
    const hasCoords =
      typeof editModalVenueLat === 'number' &&
      Number.isFinite(editModalVenueLat) &&
      typeof editModalVenueLng === 'number' &&
      Number.isFinite(editModalVenueLng);

    if (cleanName.length < LIMITS.CHAMP_NAME_MIN) {
      setEditChampError('O nome do campeonato precisa ter ao menos 3 caracteres.');
      return;
    }
    if (cleanCity.length < LIMITS.CITY_MIN) {
      setEditChampError('Informe a cidade-sede.');
      return;
    }
    if (editChampDays.length < 1) {
      setEditChampError('Selecione ao menos um dia preferencial.');
      return;
    }
    if (editChampMaxTeams < selectedChamp.teamIds.length) {
      setEditChampError(
        `O limite de vagas não pode ser menor que os ${selectedChamp.teamIds.length} clubes já inscritos.`
      );
      return;
    }

    setEditChampError('');
    setSavingEditChamp(true);
    try {
      await updateDoc(doc(db, 'championships', selectedChamp.id), {
        name: cleanName,
        city: cleanCity,
        venueAddress: cleanVenue,
        venuePlaceId: cleanVenuePlaceId,
        ...(hasCoords
          ? { venueLat: editModalVenueLat, venueLng: editModalVenueLng }
          : {}),
        accessMode: editChampAccessMode,
        modality: editChampModality,
        ...(selectedChamp.status === 'open' ? { format: editChampFormat } : {}),
        maxTeams: editChampMaxTeams,
        preferredDays: editChampDays,
        maxMatchesPerDay: Math.max(3, Math.min(12, editChampMaxPerDay)),
        description: cleanDesc,
        updatedAt: serverTimestamp(),
      });
      setShowEditChampModal(false);
      await onRefreshData();
      onToast('Configurações do campeonato atualizadas!');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `championships/${selectedChamp.id}`);
    } finally {
      setSavingEditChamp(false);
    }
  }

  async function handleCreateChampionship(e: React.FormEvent) {
    e.preventDefault();
    if (!canCreateChamp) {
      onToast('A criação de campeonatos é exclusiva de administradores.');
      return;
    }
    setCreateError('');
    const effectiveCreationType: ChampionshipCreationType =
      isAdmin && createMode === 'admin_managed' ? 'admin_managed' : 'paid_organizer';
    const effectiveAccessMode: ChampionshipAccessMode = createAccessMode;

    const registeredTeamsList = Object.values(teamsMap).filter((t) => !t.id.startsWith('demo_'));
    const effectiveOrganizerTeam =
      myTeam ||
      (isAdmin && adminHostTeamId ? teamsMap[adminHostTeamId] || null : null) ||
      (effectiveCreationType === 'paid_organizer' && isAdmin
        ? registeredTeamsList[0] || null
        : null);

    if (
      effectiveCreationType === 'paid_organizer' &&
      !effectiveOrganizerTeam &&
      !isChampionshipProMode
    ) {
      if (isAdmin) {
        setCreateError('Cadastre ao menos 1 clube na aba Admin → Clubes ou crie como Oficial Admin.');
        return;
      }
      setShowCreateModal(false);
      onRequireTeamSetup();
      return;
    }

    const cleanName = sanitizeText(champName, LIMITS.CHAMP_NAME_MAX);
    const cleanCity = sanitizeText(champCity, LIMITS.CITY_MAX);
    const cleanVenue = sanitizeText(champVenueAddress, LIMITS.CHAMP_VENUE_MAX);
    const cleanVenuePlaceId = sanitizeText(champVenuePlaceId, 160);
    const hasVenueCoords =
      typeof champVenueLat === 'number' &&
      Number.isFinite(champVenueLat) &&
      typeof champVenueLng === 'number' &&
      Number.isFinite(champVenueLng);
    const cleanDesc = sanitizeText(champDesc, LIMITS.CHAMP_DESC_MAX);

    if (cleanName.length < LIMITS.CHAMP_NAME_MIN) {
      setCreateError('O nome do campeonato precisa ter ao menos 3 caracteres.');
      return;
    }
    if (cleanCity.length < LIMITS.CITY_MIN) {
      setCreateError('Informe a cidade-sede do campeonato.');
      return;
    }
    if (champDays.length < 1) {
      setCreateError('Selecione ao menos um dia para os jogos.');
      return;
    }

    setBusyAction(true);
    const newId = generateSafeId('champ');
    const generatedInviteCode =
      effectiveAccessMode === 'private_invite' ? generatePrivateInviteLinkCode(8) : null;
    try {
      const batch = writeBatch(db);
      const champRef = doc(db, 'championships', newId);
      const initialTeamIds = effectiveOrganizerTeam ? [effectiveOrganizerTeam.id] : [];

      batch.set(champRef, {
        organizerId: uid,
        organizerTeamId: effectiveOrganizerTeam ? effectiveOrganizerTeam.id : '',
        name: cleanName,
        city: cleanCity,
        ...(cleanVenue ? { venueAddress: cleanVenue } : {}),
        ...(cleanVenuePlaceId ? { venuePlaceId: cleanVenuePlaceId } : {}),
        ...(hasVenueCoords ? { venueLat: champVenueLat, venueLng: champVenueLng } : {}),
        creationType: effectiveCreationType,
        accessMode: effectiveAccessMode,
        paymentStatus: effectiveCreationType === 'admin_managed' ? 'exempt_admin' : 'paid',
        organizerResponsibilityAccepted: true,
        format: champFormat,
        modality: champModality,
        maxTeams: champMaxTeams,
        teamIds: initialTeamIds,
        preferredDays: champDays,
        maxMatchesPerDay: Math.max(3, Math.min(12, champMaxPerDay)),
        description: cleanDesc,
        status: 'open',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      if (generatedInviteCode) {
        batch.set(doc(db, 'championships', newId, 'inviteLinks', generatedInviteCode), {
          code: generatedInviteCode,
          championshipId: newId,
          createdBy: uid,
          status: 'active',
          reusable: true,
          useCount: 0,
          createdAt: serverTimestamp(),
        });
      }

      const notifId = generateSafeId('notif');
      batch.set(doc(db, 'notifications', notifId), {
        recipientUid: uid,
        senderUid: uid,
        type: 'newsletter',
        title: `Campeonato criado: ${cleanName}`.slice(0, LIMITS.NOTIF_TITLE_MAX),
        body: `Campeonato "${cleanName}" publicado (${
          effectiveAccessMode === 'private_invite'
            ? `Privado · link único permanente (${generatedInviteCode})`
            : 'Aberto ao público'
        }) em ${cleanVenue || cleanCity}.`.slice(0, LIMITS.NOTIF_BODY_MAX),
        read: false,
        createdAt: serverTimestamp(),
      });

      await batch.commit();
      setShowCreateModal(false);
      setChampName('');
      setChampVenueAddress('');
      setChampVenuePlaceId('');
      setChampVenueLat(undefined);
      setChampVenueLng(undefined);
      setShowCreateMapPreview(false);
      setCreateVenueLookupMsg('');
      setChampDesc('');
      await onRefreshData();
      setSelectedChampId(newId);
      if (generatedInviteCode) {
        const shareUrl = buildPrivateInviteUrl(newId, generatedInviteCode);
        setActiveInviteLinkCode(generatedInviteCode);
        setActiveInviteReusable(true);
        setActiveInviteUseCount(0);
        try {
          await navigator.clipboard.writeText(shareUrl);
          onToast(
            'Campeonato privado criado! Link único permanente copiado para enviar no WhatsApp.'
          );
        } catch {
          onToast(`Campeonato privado criado! Código: ${generatedInviteCode} (link único permanente).`);
        }
      } else {
        onToast('Campeonato criado com sucesso!');
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `championships/${newId}`);
    } finally {
      setBusyAction(false);
    }
  }

  async function handleJoinChampionship(champ: Championship) {
    if (!myTeam) {
      onRequireTeamSetup();
      return;
    }
    if (champ.accessMode === 'private_invite') {
      onToast('Este campeonato é privado. Utilize o código de convite exclusivo do seu clube.');
      return;
    }
    if (champ.teamIds.includes(myTeam.id) || champ.teamIds.length >= champ.maxTeams) {
      return;
    }
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      onToast('Sem conexão com a internet. Reconecte para confirmar sua inscrição.');
      return;
    }
    setBusyAction(true);
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'championships', champ.id), {
        teamIds: [...champ.teamIds, myTeam.id],
        updatedAt: serverTimestamp(),
      });

      // Notify organizer about the new enrolled club
      const notifId = generateSafeId('notif');
      batch.set(doc(db, 'notifications', notifId), {
        recipientUid: champ.organizerId,
        senderUid: uid,
        type: 'champ_invite',
        title: `${myTeam.name} entrou no ${champ.name}`.slice(0, LIMITS.NOTIF_TITLE_MAX),
        body: `O clube ${myTeam.name} (${myTeam.city}) confirmou inscrição no seu campeonato. Agora há ${
          champ.teamIds.length + 1
        }/${champ.maxTeams} times.`.slice(0, LIMITS.NOTIF_BODY_MAX),
        read: false,
        createdAt: serverTimestamp(),
      });

      await batch.commit();
      await onRefreshData();
      onToast('Time inscrito no campeonato!');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `championships/${champ.id}`);
    } finally {
      setBusyAction(false);
    }
  }

  async function handleGenerateOrRotateInviteLink(champ: Championship, revokePrevious = false) {
    if (!isAdmin) return;
    setGeneratingInviteLink(true);
    try {
      const batch = writeBatch(db);
      if (revokePrevious && activeInviteLinkCode) {
        batch.update(doc(db, 'championships', champ.id, 'inviteLinks', activeInviteLinkCode), {
          status: 'revoked',
          revokedAt: serverTimestamp(),
        });
      }
      const nextCode = generatePrivateInviteLinkCode(8);
      batch.set(doc(db, 'championships', champ.id, 'inviteLinks', nextCode), {
        code: nextCode,
        championshipId: champ.id,
        createdBy: uid,
        status: 'active',
        reusable: true,
        useCount: 0,
        createdAt: serverTimestamp(),
      });
      await batch.commit();
      setActiveInviteLinkCode(nextCode);
      setActiveInviteReusable(true);
      setActiveInviteUseCount(0);
      const shareUrl = buildPrivateInviteUrl(champ.id, nextCode);
      try {
        await navigator.clipboard.writeText(shareUrl);
        setCopiedInviteUrl(true);
        setTimeout(() => setCopiedInviteUrl(false), 2400);
        onToast(
          revokePrevious
            ? 'Novo link permanente gerado e copiado! O link anterior foi desativado.'
            : 'Link permanente gerado e copiado! Compartilhe com os times convidados.'
        );
      } catch {
        onToast(
          revokePrevious
            ? 'Novo link permanente gerado! O anterior foi desativado.'
            : `Link permanente pronto! Código: ${nextCode}`
        );
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `championships/${champ.id}/inviteLinks`);
    } finally {
      setGeneratingInviteLink(false);
    }
  }

  async function handleMakeInvitePermanent(champ: Championship, code: string) {
    if (!isAdmin || !code) return;
    setUpgradingInviteLink(true);
    try {
      await updateDoc(doc(db, 'championships', champ.id, 'inviteLinks', code), {
        reusable: true,
        status: 'active',
      });
      setActiveInviteReusable(true);
      onToast('Link convertido para permanente! Agora todos os times convidados podem usar.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `championships/${champ.id}/inviteLinks/${code}`);
    } finally {
      setUpgradingInviteLink(false);
    }
  }

  async function handleCopyInviteUrl(champ: Championship, code: string) {
    const shareUrl = buildPrivateInviteUrl(champ.id, code);
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedInviteUrl(true);
      setTimeout(() => setCopiedInviteUrl(false), 2400);
      onToast('Link único copiado! Envie aos times pelo WhatsApp ou grupo.');
    } catch {
      onToast(`Copie o link: ${shareUrl}`);
    }
  }

  async function handleCopyShareInviteLink(_champ: Championship, code: string) {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedInviteLink(true);
      setTimeout(() => setCopiedInviteLink(false), 2400);
      onToast(`Código ${code} copiado!`);
    } catch {
      onToast(`Copie o código: ${code}`);
    }
  }

  async function handleConfirmRemoveTeamFromChamp() {
    if (!selectedChamp || !removeTeamTarget || !canDeleteChamp) return;
    if (selectedChamp.status !== 'open' || matches.length > 0) {
      setRemoveTeamTarget(null);
      onToast('Reinicie a tabela antes de excluir um time de um campeonato já iniciado.');
      return;
    }

    const { teamId, teamName } = removeTeamTarget;
    setRemovingTeamBusy(true);
    try {
      const nextTeamIds = selectedChamp.teamIds.filter((id) => id !== teamId);
      const batch = writeBatch(db);
      batch.update(doc(db, 'championships', selectedChamp.id), {
        teamIds: nextTeamIds,
        updatedAt: serverTimestamp(),
      });

      const ownerUid = teamsMap[teamId]?.ownerId;
      if (ownerUid) {
        const notifId = generateSafeId('notif');
        batch.set(doc(db, 'notifications', notifId), {
          recipientUid: ownerUid,
          senderUid: uid,
          type: 'match_alert',
          title: `Time removido: ${selectedChamp.name}`.slice(0, LIMITS.NOTIF_TITLE_MAX),
          body: `O time ${teamName} foi removido do campeonato ${selectedChamp.name} pela administração Master.`.slice(
            0,
            LIMITS.NOTIF_BODY_MAX
          ),
          read: false,
          createdAt: serverTimestamp(),
        });
      }

      const logId = generateSafeId('audit');
      const actorName = sanitizeText(
        auth.currentUser?.displayName || auth.currentUser?.email || 'Master',
        80
      );
      batch.set(doc(db, 'auditLogs', logId), {
        action: 'remove_team_from_championship',
        championshipId: selectedChamp.id,
        championshipName: sanitizeText(selectedChamp.name, 80),
        actorUid: uid,
        actorName: actorName || 'Master',
        removedTeamId: teamId,
        removedTeamName: sanitizeText(teamName, 60) || 'Clube',
        reason: 'Exclusão de time pelo usuário Master',
        brasiliaTimestamp: getBrasiliaNowLabel(),
        createdAt: serverTimestamp(),
      });

      await batch.commit();
      setRemoveTeamTarget(null);
      await onRefreshData();
      onToast(`${teamName} foi removido do campeonato.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `championships/${selectedChamp.id}`);
    } finally {
      setRemovingTeamBusy(false);
    }
  }

  async function handleRedeemPrivateInvite(champ: Championship, codeToRedeem: string) {
    setInviteRedeemError('');
    if (!myTeam) {
      onRequireTeamSetup();
      return;
    }
    if (champ.teamIds.includes(myTeam.id)) {
      setInviteRedeemError('Seu time já está inscrito neste campeonato.');
      return;
    }
    if (champ.teamIds.length >= champ.maxTeams) {
      setInviteRedeemError('Este campeonato já atingiu o limite máximo de equipes.');
      return;
    }

    const parsed = parsePrivateInviteToken(codeToRedeem);
    const cleanCode = parsed.code;
    if (cleanCode.length < 3 || cleanCode.length > 32) {
      setInviteRedeemError('Cole o link ou digite o código de 8 caracteres enviado pelo organizador.');
      return;
    }

    setRedeemingInvite(true);
    try {
      // 1) Try permanent reusable (or legacy) 8-character invite code (inviteLinks/{code})
      if (isValidShortInviteCode(cleanCode)) {
        const linkRef = doc(db, 'championships', champ.id, 'inviteLinks', cleanCode);
        const linkSnap = await getDoc(linkRef).catch(() => null);
        if (linkSnap?.exists()) {
          const linkData = linkSnap.data() as {
            status?: string;
            reusable?: boolean;
            expiresAt?: { toMillis?: () => number; seconds?: number };
            maxUses?: number;
            useCount?: number;
          };
          const isReusable = linkData.reusable === true;
          const hasMaxUses =
            !isReusable &&
            typeof linkData.maxUses === 'number' &&
            typeof linkData.useCount === 'number';
          if (linkData.status === 'revoked') {
            setInviteRedeemError(
              'Este link foi desativado pela organização. Solicite o link atualizado ao organizador.'
            );
            return;
          }
          if (
            !isReusable &&
            (linkData.status === 'used' || (hasMaxUses && linkData.useCount! >= linkData.maxUses!))
          ) {
            setInviteRedeemError(
              'Este código antigo era de uso único e já foi utilizado. Solicite o novo link ao organizador.'
            );
            return;
          }
          if (linkData.status !== 'active') {
            setInviteRedeemError('Este link não está mais ativo. Solicite um novo link ao organizador.');
            return;
          }
          if (!isReusable && linkData.expiresAt) {
            const expiresMs =
              typeof linkData.expiresAt?.toMillis === 'function'
                ? linkData.expiresAt.toMillis()
                : typeof linkData.expiresAt?.seconds === 'number'
                ? linkData.expiresAt.seconds * 1000
                : 0;
            if (expiresMs > 0 && Date.now() >= expiresMs) {
              setInviteRedeemError(
                'Este código antigo expirou. Solicite o novo link permanente ao organizador.'
              );
              return;
            }
          }

          const batch = writeBatch(db);
          const hasUseCount = typeof linkData.useCount === 'number';
          const nextUseCount = hasUseCount ? linkData.useCount! + 1 : undefined;
          const nextLinkStatus = isReusable
            ? 'active'
            : hasMaxUses && nextUseCount! < linkData.maxUses!
            ? 'active'
            : 'used';
          batch.update(linkRef, {
            status: nextLinkStatus,
            ...(hasUseCount ? { useCount: nextUseCount } : {}),
            usedAt: serverTimestamp(),
            usedByTeamId: myTeam.id,
            usedByUid: uid,
          });
          batch.update(doc(db, 'championships', champ.id), {
            teamIds: [...champ.teamIds, myTeam.id],
            lastInviteCode: cleanCode,
            updatedAt: serverTimestamp(),
          });
          const notifId = generateSafeId('notif');
          batch.set(doc(db, 'notifications', notifId), {
            recipientUid: champ.organizerId,
            senderUid: uid,
            type: 'champ_invite',
            title: `Novo time no ${champ.name}: ${myTeam.name}`.slice(0, LIMITS.NOTIF_TITLE_MAX),
            body: `O time ${myTeam.name} entrou no campeonato privado ${champ.name} pelo link de convite (${cleanCode}).`.slice(
              0,
              LIMITS.NOTIF_BODY_MAX
            ),
            read: false,
            createdAt: serverTimestamp(),
          });
          await batch.commit();
          setInviteCodeInput('');
          onClearInitialInviteCode?.();
          try {
            window.sessionStorage.removeItem('aurafut_pending_invite');
          } catch {}
          await onRefreshData();
          onToast(`${myTeam.name} entrou no campeonato!`);
          return;
        }
      }

      // 2) Fallback: targeted single-team invite code (teamInvites/{code})
      const inviteRef = doc(db, 'championships', champ.id, 'teamInvites', cleanCode);
      const inviteSnap = await getDoc(inviteRef);
      if (!inviteSnap.exists()) {
        setInviteRedeemError(
          'Link ou código de convite não encontrado. Peça um convite válido ao administrador.'
        );
        return;
      }

      const inv = inviteSnap.data() as TeamInvite;
      if (inv.targetTeamId !== myTeam.id || inv.targetOwnerId !== uid) {
        setInviteRedeemError(
          'Este código foi gerado exclusivamente para outro time e não pode ser transferido.'
        );
        return;
      }
      if (inv.status !== 'pending') {
        setInviteRedeemError(
          inv.status === 'accepted'
            ? 'Este convite já foi utilizado.'
            : 'Este convite foi revogado pelo administrador.'
        );
        return;
      }

      const batch = writeBatch(db);
      batch.update(inviteRef, {
        status: 'accepted',
        usedAt: serverTimestamp(),
      });
      batch.update(doc(db, 'championships', champ.id), {
        teamIds: [...champ.teamIds, myTeam.id],
        lastInviteCode: cleanCode,
        updatedAt: serverTimestamp(),
      });

      const notifId = generateSafeId('notif');
      const discordInvite = formatDiscordInvite(cleanCode);
      batch.set(doc(db, 'notifications', notifId), {
        recipientUid: champ.organizerId,
        senderUid: uid,
        type: 'champ_invite',
        title: `Convite aceito: ${myTeam.name}`.slice(0, LIMITS.NOTIF_TITLE_MAX),
        body: `O time ${myTeam.name} usou o convite ${discordInvite} e entrou no campeonato ${champ.name}.`.slice(
          0,
          LIMITS.NOTIF_BODY_MAX
        ),
        read: false,
        createdAt: serverTimestamp(),
      });

      await batch.commit();
      setInviteCodeInput('');
      setMyPendingInvite(null);
      onClearInitialInviteCode?.();
      try {
        window.sessionStorage.removeItem('aurafut_pending_invite');
      } catch {}
      await onRefreshData();
      onToast(`Convite aceito! ${myTeam.name} entrou no campeonato.`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.toLowerCase().includes('permission')) {
        setInviteRedeemError(
          'Link ou código de convite inválido para este campeonato.'
        );
      } else {
        setInviteRedeemError('Não foi possível validar o convite agora.');
      }
    } finally {
      setRedeemingInvite(false);
    }
  }

  async function handleGenerateChampInvite(champ: Championship, targetTeam: Team) {
    setCreatingInviteTeamId(targetTeam.id);
    try {
      const code = generateTeamInviteCode(champInvitesList.map((i) => i.code));
      const discordInvite = formatDiscordInvite(code);
      const batch = writeBatch(db);
      batch.set(doc(db, 'championships', champ.id, 'teamInvites', code), {
        code,
        championshipId: champ.id,
        targetTeamId: targetTeam.id,
        targetTeamName: targetTeam.name,
        targetOwnerId: targetTeam.ownerId,
        createdBy: uid,
        status: 'pending',
        createdAt: serverTimestamp(),
      });

      const notifId = generateSafeId('notif');
      batch.set(doc(db, 'notifications', notifId), {
        recipientUid: targetTeam.ownerId,
        senderUid: uid,
        type: 'champ_invite',
        title: `Convite privado: ${champ.name}`.slice(0, LIMITS.NOTIF_TITLE_MAX),
        body: `O clube ${targetTeam.name} recebeu um convite exclusivo e intransferível: ${discordInvite}. Abra Torneios para confirmar entrada.`.slice(
          0,
          LIMITS.NOTIF_BODY_MAX
        ),
        read: false,
        createdAt: serverTimestamp(),
      });

      await batch.commit();
      setChampInvitesList((prev) => [
        {
          code,
          championshipId: champ.id,
          targetTeamId: targetTeam.id,
          targetTeamName: targetTeam.name,
          targetOwnerId: targetTeam.ownerId,
          createdBy: uid,
          status: 'pending',
        },
        ...prev,
      ]);
      onToast(`Convite exclusivo ${discordInvite} gerado para ${targetTeam.name}!`);
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.CREATE,
        `championships/${champ.id}/teamInvites`
      );
    } finally {
      setCreatingInviteTeamId(null);
    }
  }

  async function handleRevokeChampInvite(champ: Championship, invite: TeamInvite) {
    setRevokingInviteCode(invite.code);
    try {
      await updateDoc(doc(db, 'championships', champ.id, 'teamInvites', invite.code), {
        status: 'revoked',
      });
      setChampInvitesList((prev) =>
        prev.map((i) => (i.code === invite.code ? { ...i, status: 'revoked' } : i))
      );
      onToast(`Convite ${formatDiscordInvite(invite.code)} revogado.`);
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.UPDATE,
        `championships/${champ.id}/teamInvites/${invite.code}`
      );
    } finally {
      setRevokingInviteCode(null);
    }
  }

  async function handleCopyInviteCode(code: string) {
    const discordInvite = formatDiscordInvite(code);
    try {
      await navigator.clipboard.writeText(discordInvite);
      setCopiedInviteCode(code);
      window.setTimeout(() => {
        setCopiedInviteCode((prev) => (prev === code ? null : prev));
      }, 2200);
      onToast(`Convite ${discordInvite} copiado!`);
    } catch {
      onToast(`Convite exclusivo: ${discordInvite}`);
    }
  }

  async function handleEnrollRegisteredClubs(champ: Championship, targetTeamIds: string[]) {
    const spotsLeft = champ.maxTeams - champ.teamIds.length;
    if (spotsLeft <= 0) return;

    const toAdd = targetTeamIds
      .filter((tid) => !champ.teamIds.includes(tid))
      .slice(0, spotsLeft);

    if (toAdd.length === 0) return;

    setBusyAction(true);
    try {
      await updateDoc(doc(db, 'championships', champ.id), {
        teamIds: [...champ.teamIds, ...toAdd],
        updatedAt: serverTimestamp(),
      });
      await onRefreshData();
      onToast(
        toAdd.length === 1
          ? 'Clube inscrito no campeonato!'
          : `${toAdd.length} clubes inscritos no campeonato!`
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `championships/${champ.id}`);
    } finally {
      setBusyAction(false);
    }
  }

  async function handleSaveMatchObservation(matchItem: MatchItem) {
    if (!selectedChamp || !isAdmin) return;

    const cleanObs = sanitizeText(obsDraft, LIMITS.MATCH_OBS_MAX);
    setSavingObs(true);
    try {
      await updateDoc(
        doc(db, 'championships', selectedChamp.id, 'matches', matchItem.id),
        {
          observation: cleanObs,
          updatedAt: serverTimestamp(),
        }
      );
      setMatches((prev) =>
        prev.map((m) => (m.id === matchItem.id ? { ...m, observation: cleanObs } : m))
      );
      onToast('Observação salva na partida para a equipe de arbitragem!');
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.UPDATE,
        `championships/${selectedChamp.id}/matches/${matchItem.id}`
      );
    } finally {
      setSavingObs(false);
    }
  }

  async function handleResetScheduleWithPassword(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedChamp) return;
    if (!isAdmin) return;

    const currentUser = auth.currentUser;
    if (!currentUser) {
      setResetError('Sessão expirada. Entre novamente no aplicativo.');
      return;
    }

    const hasPasswordProvider = currentUser.providerData.some(
      (p) => p.providerId === 'password'
    );
    if (hasPasswordProvider && !resetLoginPassword) {
      setResetError('Digite sua senha de login no aplicativo para confirmar.');
      return;
    }

    setResetError('');
    setResettingSchedule(true);
    try {
      if (hasPasswordProvider) {
        if (!currentUser.email) {
          setResetError('Conta sem e-mail vinculado para validar a senha.');
          return;
        }
        const credential = EmailAuthProvider.credential(
          currentUser.email,
          resetLoginPassword
        );
        await reauthenticateWithCredential(currentUser, credential);
      } else {
        await reauthenticateWithPopup(currentUser, googleProvider);
      }
    } catch {
      setResetError(
        hasPasswordProvider
          ? 'Senha de login incorreta. Digite a mesma senha usada para entrar no aplicativo.'
          : 'Não foi possível confirmar sua identidade com o Google.'
      );
      setResettingSchedule(false);
      return;
    }

    try {
      const snap = await getDocs(
        collection(db, `championships/${selectedChamp.id}/matches`)
      );
      const matchDocs = snap.docs;

      type ResetOp = () => {
        ref: ReturnType<typeof doc>;
        kind: 'delete' | 'update';
        data?: Record<string, unknown>;
      };
      const ops: ResetOp[] = matchDocs.map((d) => () => ({
        ref: d.ref,
        kind: 'delete',
      }));

      ops.push(() => ({
        ref: doc(db, 'championships', selectedChamp.id),
        kind: 'update',
        data: {
          format: resetFormat,
          status: 'open',
          updatedAt: serverTimestamp(),
        },
      }));

      const CHUNK_SIZE = 380;
      for (let i = 0; i < ops.length; i += CHUNK_SIZE) {
        const batch = writeBatch(db);
        for (const makeOp of ops.slice(i, i + CHUNK_SIZE)) {
          const op = makeOp();
          if (op.kind === 'delete') batch.delete(op.ref);
          else if (op.data) batch.update(op.ref, op.data);
        }
        await batch.commit();
      }

      const logId = generateSafeId('audit');
      const actorLabel = sanitizeText(
        myTeam?.name
          ? `${myTeam.name} (${currentUser.email || uid})`
          : currentUser.displayName || currentUser.email || uid,
        80
      );
      const cleanReason =
        sanitizeText(resetReason, 200) ||
        'Reinício manual da tabela / ajuste de formato pelo organizador';
      const brtNow = getBrasiliaNowLabel();

      try {
        await setDoc(doc(db, 'auditLogs', logId), {
          action: 'reset_championship_schedule',
          championshipId: selectedChamp.id,
          championshipName: sanitizeText(selectedChamp.name, 80),
          actorUid: uid,
          actorName: actorLabel,
          previousFormat: selectedChamp.format,
          newFormat: resetFormat,
          deletedMatchesCount: matchDocs.length,
          reason: cleanReason,
          brasiliaTimestamp: brtNow,
          createdAt: serverTimestamp(),
        });
      } catch {
        // Fallback server audit log still executes below
      }

      try {
        const idToken = await currentUser.getIdToken();
        await fetch('/api/audit-logs', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`,
          },
          body: JSON.stringify({
            id: logId,
            championshipId: selectedChamp.id,
            championshipName: selectedChamp.name,
            actorName: actorLabel,
            previousFormat: selectedChamp.format,
            newFormat: resetFormat,
            deletedMatchesCount: matchDocs.length,
            reason: cleanReason,
            brasiliaTimestamp: brtNow,
          }),
        });
      } catch {
        // Non-fatal if offline
      }

      setMatches([]);
      setShowResetModal(false);
      setResetLoginPassword('');
      setResetReason('');
      await onRefreshData();
      onToast(
        `Tabela reiniciada (${FORMAT_LABELS[resetFormat]})! Registro salvo no log da equipe Admin.`
      );
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.WRITE,
        `championships/${selectedChamp.id}`
      );
    } finally {
      setResettingSchedule(false);
    }
  }

  async function handleFillWithFictionalTeams(champ: Championship) {
    if (!isAdmin) return;
    if (champ.status !== 'open' || champ.teamIds.length >= champ.maxTeams) return;
    setBusyAction(true);
    try {
      const { addedTeamIds } = await enrollFictionalTeamsInChampionship(
        uid,
        champ,
        teamsMap,
        myTeam
      );
      await onRefreshData();
      if (addedTeamIds.length > 0) {
        onToast(`${addedTeamIds.length} times fictícios criados e inscritos em ${champ.name}!`);
      } else {
        onToast('Todas as vagas já estão preenchidas.');
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `championships/${champ.id}`);
    } finally {
      setBusyAction(false);
    }
  }

  async function handleStartChampionship(champ: Championship) {
    if (!isAdmin || champ.teamIds.length < 2
    )
      return;
    const effectiveDays = scheduleDays.length > 0 ? scheduleDays : champ.preferredDays;
    if (effectiveDays.length === 0) {
      onToast('Selecione ao menos um dia da semana antes de gerar a tabela.');
      return;
    }
    const effectiveMaxPerDay = Math.max(3, Math.min(12, scheduleMaxPerDay || champ.maxMatchesPerDay || 3));
    const effectiveChamp: Championship = {
      ...champ,
      preferredDays: effectiveDays,
      maxMatchesPerDay: effectiveMaxPerDay,
    };

    setBusyAction(true);
    try {
      const generated = generateChampionshipFixtures(effectiveChamp, teamsMap);

      // Build all write operations, then commit in safe chunks (< 400 per batch)
      type BatchOp = () => {
        ref: ReturnType<typeof doc>;
        kind: 'set' | 'update';
        data: Record<string, unknown>;
      };
      const ops: BatchOp[] = [];

      ops.push(() => ({
        ref: doc(db, 'championships', champ.id),
        kind: 'update',
        data: {
          preferredDays: effectiveDays,
          maxMatchesPerDay: effectiveMaxPerDay,
          status: 'ongoing',
          updatedAt: serverTimestamp(),
        },
      }));

      for (const fx of generated) {
        const matchId = generateSafeId('match');
        ops.push(() => ({
          ref: doc(db, 'championships', champ.id, 'matches', matchId),
          kind: 'set',
          data: {
            ...fx,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          },
        }));
      }

      const notifiedRecipients = new Set<string>();
      const memberLists = await Promise.all(
        champ.teamIds.map(async (tid) => {
          const uids: string[] = [];
          const ownerUid = teamsMap[tid]?.ownerId;
          if (ownerUid) uids.push(ownerUid);
          try {
            const membersSnap = await getDocs(
              query(collection(db, 'teams', tid, 'members'), limit(40))
            );
            for (const d of membersSnap.docs) {
              if (d.id) uids.push(d.id);
            }
          } catch {
            // Non-fatal
          }
          return { tid, uids: Array.from(new Set(uids)) };
        })
      );

      for (const { tid, uids } of memberLists) {
        const firstMatch = generated.find(
          (m) => m.homeTeamId === tid || m.awayTeamId === tid
        );
        for (const recipientUid of uids) {
          if (!recipientUid || notifiedRecipients.has(recipientUid)) continue;
          notifiedRecipients.add(recipientUid);

          const notifId = generateSafeId('notif');
          ops.push(() => ({
            ref: doc(db, 'notifications', notifId),
            kind: 'set',
            data: {
              recipientUid,
              senderUid: uid,
              type: 'match_alert',
              title: `Tabela gerada: ${champ.name}`.slice(0, LIMITS.NOTIF_TITLE_MAX),
              body: firstMatch
                ? `Estreia definida: ${firstMatch.homeTeamName} x ${firstMatch.awayTeamName} (${firstMatch.scheduledDay} às ${firstMatch.scheduledTime} em ${firstMatch.location}).`
                : `As rodadas do campeonato ${champ.name} foram publicadas!`,
              read: false,
              createdAt: serverTimestamp(),
            },
          }));
        }
      }

      const CHUNK_SIZE = 380;
      for (let i = 0; i < ops.length; i += CHUNK_SIZE) {
        const batch = writeBatch(db);
        for (const makeOp of ops.slice(i, i + CHUNK_SIZE)) {
          const op = makeOp();
          if (op.kind === 'update') batch.update(op.ref, op.data);
          else batch.set(op.ref, op.data);
        }
        await batch.commit();
      }

      await onRefreshData();

      // Reload matches locally
      const snap = await getDocs(
        query(collection(db, `championships/${champ.id}/matches`), orderBy('round', 'asc'), limit(2200))
      );
      setMatches(
        snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<MatchItem, 'id'>) }))
          .sort((a, b) => {
            if (a.round !== b.round) return a.round - b.round;
            const isoA = parseScheduledDayToIso(a.scheduledDay) || a.scheduledDay;
            const isoB = parseScheduledDayToIso(b.scheduledDay) || b.scheduledDay;
            if (isoA !== isoB) return isoA.localeCompare(isoB);
            return a.scheduledTime.localeCompare(b.scheduledTime);
          })
      );
      onToast(
        champ.format === 'knockout'
          ? 'Chaveamento Mata-Mata gerado e avisos enviados!'
          : 'Tabela de Liga gerada e avisos enviados aos capitães!'
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `championships/${champ.id}/matches`);
    } finally {
      setBusyAction(false);
    }
  }

  function extractTimeInput(scheduledTime: string): string {
    const tm = scheduledTime.match(/(\d{1,2}):(\d{2})/);
    if (!tm) return '15:30';
    return `${tm[1].padStart(2, '0')}:${tm[2]}`;
  }

  function openMatchScheduleModal(m: MatchItem) {
    setScheduleEditMatch(m);
    setEditMatchDateIso(parseScheduledDayToIso(m.scheduledDay) || getBrasiliaTodayIso());
    setEditMatchTime(extractTimeInput(m.scheduledTime));
    setEditMatchLocation(m.location || '');
    setEditMatchPlaceId(m.locationPlaceId || '');
    setEditMatchLat(m.locationLat);
    setEditMatchLng(m.locationLng);
    setEditMatchNotify(true);
    setEditScheduleError('');
  }

  async function handleSaveMatchSchedule(e: React.FormEvent) {
    e.preventDefault();
    if (!scheduleEditMatch || !selectedChamp) return;
    const isAuthorized = isAdmin;
    if (!isAuthorized) {
      setEditScheduleError(
        'Apenas administradores globais podem alterar datas e horários.'
      );
      return;
    }

    if (!/^\d{4}-\d{2}-\d{2}$/.test(editMatchDateIso)) {
      setEditScheduleError('Selecione uma data válida no calendário.');
      return;
    }
    if (!/^\d{2}:\d{2}$/.test(editMatchTime)) {
      setEditScheduleError('Informe um horário válido no padrão HH:MM.');
      return;
    }
    const cleanLocation = sanitizeText(editMatchLocation, 100);
    if (cleanLocation.length < 2) {
      setEditScheduleError('Informe o local ou campo da partida (mín. 2 caracteres).');
      return;
    }

    const nextScheduledDay = formatBrasiliaDayFromIso(editMatchDateIso).slice(0, 32);
    const nextScheduledTime = `${editMatchTime} (BRT)`.slice(0, 32);

    setEditScheduleError('');
    setSavingScheduleEdit(true);
    try {
      const batch = writeBatch(db);
      const matchRef = doc(
        db,
        'championships',
        selectedChamp.id,
        'matches',
        scheduleEditMatch.id
      );
      const hasMatchCoords =
        typeof editMatchLat === 'number' &&
        Number.isFinite(editMatchLat) &&
        typeof editMatchLng === 'number' &&
        Number.isFinite(editMatchLng);
      const cleanPlaceId = sanitizeText(editMatchPlaceId, 160);

      batch.update(matchRef, {
        scheduledDay: nextScheduledDay,
        scheduledTime: nextScheduledTime,
        location: cleanLocation,
        locationPlaceId: cleanPlaceId,
        ...(hasMatchCoords ? { locationLat: editMatchLat, locationLng: editMatchLng } : {}),
        updatedAt: serverTimestamp(),
      });

      if (editMatchNotify) {
        const recipientsSet = new Set<string>();
        for (const tid of [scheduleEditMatch.homeTeamId, scheduleEditMatch.awayTeamId]) {
          const ownerUid = teamsMap[tid]?.ownerId;
          if (ownerUid) recipientsSet.add(ownerUid);
          try {
            const membersSnap = await getDocs(
              query(collection(db, 'teams', tid, 'members'), limit(40))
            );
            for (const d of membersSnap.docs) {
              if (d.id) recipientsSet.add(d.id);
            }
          } catch {
            // Non-fatal
          }
        }

        for (const targetUid of recipientsSet) {
          const notifId = generateSafeId('notif');
          batch.set(doc(db, 'notifications', notifId), {
            recipientUid: targetUid,
            senderUid: uid,
            type: 'match_alert',
            title: `Horário atualizado: ${scheduleEditMatch.homeTeamName} x ${scheduleEditMatch.awayTeamName}`.slice(
              0,
              LIMITS.NOTIF_TITLE_MAX
            ),
            body: `A partida em ${selectedChamp.name} foi ajustada para ${nextScheduledDay} às ${nextScheduledTime} (${cleanLocation}).`.slice(
              0,
              LIMITS.NOTIF_BODY_MAX
            ),
            read: false,
            createdAt: serverTimestamp(),
          });
        }
      }

      await batch.commit();

      setMatches((prev) =>
        prev.map((m) =>
          m.id === scheduleEditMatch.id
            ? {
                ...m,
                scheduledDay: nextScheduledDay,
                scheduledTime: nextScheduledTime,
                location: cleanLocation,
                locationPlaceId: cleanPlaceId,
                ...(hasMatchCoords ? { locationLat: editMatchLat, locationLng: editMatchLng } : {}),
              }
            : m
        )
      );
      setScheduleEditMatch(null);
      await onRefreshData();
      onToast(
        `Partida reagendada para ${nextScheduledDay} às ${nextScheduledTime}!`
      );
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.UPDATE,
        `championships/${selectedChamp.id}/matches/${scheduleEditMatch.id}`
      );
    } finally {
      setSavingScheduleEdit(false);
    }
  }

  function openHolidayRescheduleModal() {
    if (matches.length === 0) return;
    const firstPending = matches.find((m) => m.status !== 'finished') || matches[0];
    const initialSource = firstPending?.scheduledDay || matches[0].scheduledDay;
    const sourceIso = parseScheduledDayToIso(initialSource) || getBrasiliaTodayIso();
    setHolidaySourceDay(initialSource);
    setHolidayTargetDateIso(addDaysIso(sourceIso, 1));
    setHolidayTimeMode('keep');
    setHolidayNewTime('19:30');
    setHolidayNewLocation('');
    setHolidayNotifyTeams(true);
    setHolidayError('');
    setShowHolidayModal(true);
  }

  async function handleSaveHolidayReschedule(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedChamp) return;
    const isAuthorized = isAdmin;
    if (!isAuthorized) {
      setHolidayError(
        'Apenas administradores globais podem reagendar datas.'
      );
      return;
    }

    if (!holidaySourceDay) {
      setHolidayError('Selecione a data original que será alterada.');
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(holidayTargetDateIso)) {
      setHolidayError('Selecione uma nova data válida no calendário.');
      return;
    }
    if (holidayTimeMode === 'override' && !/^\d{2}:\d{2}$/.test(holidayNewTime)) {
      setHolidayError('Informe um horário válido no padrão HH:MM.');
      return;
    }

    const cleanOverrideLocation = holidayNewLocation.trim()
      ? sanitizeText(holidayNewLocation, 100)
      : '';
    if (holidayNewLocation.trim() && cleanOverrideLocation.length < 2) {
      setHolidayError('O novo local deve ter pelo menos 2 caracteres.');
      return;
    }

    const targetMatches = matches.filter((m) => m.scheduledDay === holidaySourceDay);
    if (targetMatches.length === 0) {
      setHolidayError('Nenhuma partida encontrada para a data selecionada.');
      return;
    }

    const nextScheduledDay = formatBrasiliaDayFromIso(holidayTargetDateIso).slice(0, 32);
    const overrideTimeLabel =
      holidayTimeMode === 'override' ? `${holidayNewTime} (BRT)`.slice(0, 32) : null;

    setHolidayError('');
    setSavingHoliday(true);
    try {
      type HolidayOp = () => {
        ref: ReturnType<typeof doc>;
        kind: 'update' | 'set';
        data: Record<string, unknown>;
      };
      const ops: HolidayOp[] = [];
      const notifiedOwners = new Set<string>();

      const affectedTeamIds = Array.from(
        new Set(targetMatches.flatMap((m) => [m.homeTeamId, m.awayTeamId]))
      );
      const teamMembersMap: Record<string, string[]> = {};
      if (holidayNotifyTeams) {
        await Promise.all(
          affectedTeamIds.map(async (tid) => {
            const uids: string[] = [];
            const ownerUid = teamsMap[tid]?.ownerId;
            if (ownerUid) uids.push(ownerUid);
            try {
              const membersSnap = await getDocs(
                query(collection(db, 'teams', tid, 'members'), limit(40))
              );
              for (const d of membersSnap.docs) {
                if (d.id) uids.push(d.id);
              }
            } catch {
              // Non-fatal
            }
            teamMembersMap[tid] = Array.from(new Set(uids));
          })
        );
      }

      for (const m of targetMatches) {
        const nextTime = overrideTimeLabel || m.scheduledTime;
        const nextLoc = cleanOverrideLocation || m.location;
        ops.push(() => ({
          ref: doc(db, 'championships', selectedChamp.id, 'matches', m.id),
          kind: 'update',
          data: {
            scheduledDay: nextScheduledDay,
            scheduledTime: nextTime,
            location: nextLoc,
            updatedAt: serverTimestamp(),
          },
        }));

        if (holidayNotifyTeams) {
          const recipients = [
            ...(teamMembersMap[m.homeTeamId] || []),
            ...(teamMembersMap[m.awayTeamId] || []),
          ];
          for (const targetUid of recipients) {
            if (!targetUid || notifiedOwners.has(targetUid)) continue;
            notifiedOwners.add(targetUid);
            const notifId = generateSafeId('notif');
            ops.push(() => ({
              ref: doc(db, 'notifications', notifId),
              kind: 'set',
              data: {
                recipientUid: targetUid,
                senderUid: uid,
                type: 'match_alert',
                title: `Data reagendada: ${selectedChamp.name}`.slice(
                  0,
                  LIMITS.NOTIF_TITLE_MAX
                ),
                body: `Os jogos de ${holidaySourceDay} foram transferidos manualmente pelo organizador para ${nextScheduledDay}${
                  overrideTimeLabel ? ` às ${overrideTimeLabel}` : ''
                }.`.slice(0, LIMITS.NOTIF_BODY_MAX),
                read: false,
                createdAt: serverTimestamp(),
              },
            }));
          }
        }
      }

      const CHUNK_SIZE = 380;
      for (let i = 0; i < ops.length; i += CHUNK_SIZE) {
        const batch = writeBatch(db);
        for (const makeOp of ops.slice(i, i + CHUNK_SIZE)) {
          const op = makeOp();
          if (op.kind === 'update') batch.update(op.ref, op.data);
          else batch.set(op.ref, op.data);
        }
        await batch.commit();
      }

      const updatedIds = new Set(targetMatches.map((m) => m.id));
      setMatches((prev) =>
        prev.map((m) =>
          updatedIds.has(m.id)
            ? {
                ...m,
                scheduledDay: nextScheduledDay,
                scheduledTime: overrideTimeLabel || m.scheduledTime,
                location: cleanOverrideLocation || m.location,
              }
            : m
        )
      );
      setShowHolidayModal(false);
      await onRefreshData();
      onToast(
        `${targetMatches.length} partida(s) transferida(s) de ${holidaySourceDay} para ${nextScheduledDay}!`
      );
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.WRITE,
        `championships/${selectedChamp.id}/matches`
      );
    } finally {
      setSavingHoliday(false);
    }
  }

  function openScoreModal(m: MatchItem) {
    setEditingMatch(m);
    if (m.woAbsentTeamId) {
      setScoreMode('wo');
      setWoAbsentTeamId(m.woAbsentTeamId);
    } else {
      setScoreMode('normal');
      setWoAbsentTeamId('');
    }
    setScoreHome(m.homeScore);
    setScoreAway(m.awayScore);
    setPenaltiesEnabled(Boolean(m.decidedByPenalties));
    setPenaltyFirstSide(m.penaltyFirstTeamId === m.awayTeamId ? 'away' : 'home');
    setPenaltyHomeSeq(m.penaltyHomeSequence || '');
    setPenaltyAwaySeq(m.penaltyAwaySequence || '');
    setScoreError('');
  }

  function handleRecordPenaltyKick(outcome: 'O' | 'X') {
    if (penaltyEval.isFinished || !penaltyEval.nextKicker) return;
    if (penaltyHomeSeq.length >= 30 || penaltyAwaySeq.length >= 30) {
      setScoreError('Limite máximo de 30 séries de pênaltis atingido.');
      return;
    }
    setScoreError('');
    if (penaltyEval.nextKicker === 'home') {
      setPenaltyHomeSeq((prev) => prev + outcome);
    } else {
      setPenaltyAwaySeq((prev) => prev + outcome);
    }
  }

  function handleUndoPenaltyKick() {
    if (!penaltyEval.canUndo || !penaltyEval.lastKicker) return;
    setScoreError('');
    if (penaltyEval.lastKicker === 'home') {
      setPenaltyHomeSeq((prev) => prev.slice(0, -1));
    } else {
      setPenaltyAwaySeq((prev) => prev.slice(0, -1));
    }
  }

  function handleResetPenalties(nextFirst?: PenaltySide) {
    if (nextFirst) setPenaltyFirstSide(nextFirst);
    setPenaltyHomeSeq('');
    setPenaltyAwaySeq('');
    setScoreError('');
  }

  async function handleSaveScore(e: React.FormEvent) {
    e.preventDefault();
    if (!editingMatch || !selectedChamp) return;
    const isAuthorized = isAdmin;
    if (!isAuthorized) {
      setScoreError(
        'Apenas administradores globais podem alterar placares.'
      );
      return;
    }
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setScoreError('Sem conexão com a internet. Reconecte para salvar o placar.');
      onToast('Sem internet — não foi possível salvar o placar agora.');
      return;
    }
    setScoreError('');

    let finalHome = Math.max(0, Math.min(99, scoreHome));
    let finalAway = Math.max(0, Math.min(99, scoreAway));
    let finalWoAbsentId = '';

    let finalDecidedByPenalties = false;
    let finalHomePenalties = 0;
    let finalAwayPenalties = 0;
    let finalPenaltyWinnerId = '';
    let finalPenaltyFirstId = '';
    let finalPenaltyHomeSeq = '';
    let finalPenaltyAwaySeq = '';

    if (scoreMode === 'wo') {
      if (
        woAbsentTeamId !== editingMatch.homeTeamId &&
        woAbsentTeamId !== editingMatch.awayTeamId
      ) {
        setScoreError('Selecione qual equipe não compareceu para registrar o W.O.');
        return;
      }
      finalWoAbsentId = woAbsentTeamId;
      if (woAbsentTeamId === editingMatch.awayTeamId) {
        finalHome = 3;
        finalAway = 0;
      } else {
        finalHome = 0;
        finalAway = 3;
      }
    } else if (finalHome === finalAway) {
      const mustUsePenalties = selectedChamp.format === 'knockout';
      const activePenalties = mustUsePenalties || penaltiesEnabled;
      if (activePenalties) {
        if (!penaltyEval.isFinished || !penaltyEval.winnerSide) {
          setScoreError(
            'Conclua a disputa de pênaltis seguindo as regras profissionais (5 cobranças, encerramento matemático ou morte súbita) até definir o vencedor.'
          );
          return;
        }
        finalDecidedByPenalties = true;
        finalHomePenalties = penaltyEval.homeGoals;
        finalAwayPenalties = penaltyEval.awayGoals;
        finalPenaltyWinnerId =
          penaltyEval.winnerSide === 'home'
            ? editingMatch.homeTeamId
            : editingMatch.awayTeamId;
        finalPenaltyFirstId =
          penaltyFirstSide === 'home'
            ? editingMatch.homeTeamId
            : editingMatch.awayTeamId;
        finalPenaltyHomeSeq = penaltyHomeSeq.replace(/[^OX]/g, '').slice(0, 30);
        finalPenaltyAwaySeq = penaltyAwaySeq.replace(/[^OX]/g, '').slice(0, 30);
      }
    }

    setBusyAction(true);
    try {
      const batch = writeBatch(db);
      const matchRef = doc(db, 'championships', selectedChamp.id, 'matches', editingMatch.id);
      batch.update(matchRef, {
        homeScore: finalHome,
        awayScore: finalAway,
        woAbsentTeamId: finalWoAbsentId,
        decidedByPenalties: finalDecidedByPenalties,
        homePenalties: finalHomePenalties,
        awayPenalties: finalAwayPenalties,
        penaltyWinnerTeamId: finalPenaltyWinnerId,
        penaltyFirstTeamId: finalPenaltyFirstId,
        penaltyHomeSequence: finalPenaltyHomeSeq,
        penaltyAwaySequence: finalPenaltyAwaySeq,
        status: 'finished',
        updatedAt: serverTimestamp(),
      });

      const ownersToAlert = [
        teamsMap[editingMatch.homeTeamId]?.ownerId,
        teamsMap[editingMatch.awayTeamId]?.ownerId,
      ].filter(Boolean) as string[];

      const woTag = finalWoAbsentId ? ' (W.O.)' : '';
      const penTitlePart = finalDecidedByPenalties
        ? `${finalHome} (${finalHomePenalties}) x (${finalAwayPenalties}) ${finalAway} (Pên.)`
        : `${finalHome} x ${finalAway}`;
      for (const targetUid of Array.from(new Set(ownersToAlert))) {
        const notifId = generateSafeId('notif');
        batch.set(doc(db, 'notifications', notifId), {
          recipientUid: targetUid,
          senderUid: uid,
          type: 'match_alert',
          title: `Placar${woTag}: ${editingMatch.homeTeamName} ${penTitlePart} ${editingMatch.awayTeamName}`.slice(
            0,
            LIMITS.NOTIF_TITLE_MAX
          ),
          body: `Resultado oficial${woTag}${
            finalDecidedByPenalties ? ' com decisão nos pênaltis' : ''
          } registrado na ${
            selectedChamp.format === 'knockout'
              ? `Fase ${editingMatch.round}`
              : `Rodada ${editingMatch.round}`
          } do campeonato ${selectedChamp.name}.`.slice(0, LIMITS.NOTIF_BODY_MAX),
          read: false,
          createdAt: serverTimestamp(),
        });
      }

      const auditLogId = generateSafeId('audit');
      const previousScoreLabel =
        editingMatch.status === 'finished'
          ? `${editingMatch.homeScore} x ${editingMatch.awayScore}${
              editingMatch.woAbsentTeamId ? ' (W.O.)' : ''
            }`
          : 'Não finalizado';
      const newScoreLabel = finalDecidedByPenalties
        ? `${finalHome} (${finalHomePenalties}) x (${finalAwayPenalties}) ${finalAway} (Pên.)`
        : `${finalHome} x ${finalAway}${finalWoAbsentId ? ' (W.O.)' : ''}`;
      const actorName = sanitizeText(
        auth.currentUser?.displayName || auth.currentUser?.email || myTeam?.name || 'Organizador',
        80
      );
      batch.set(doc(db, 'auditLogs', auditLogId), {
        action: 'update_match_score',
        championshipId: selectedChamp.id,
        championshipName: sanitizeText(selectedChamp.name, 80),
        actorUid: uid,
        actorName: actorName || 'Organizador',
        matchId: editingMatch.id,
        previousScore: previousScoreLabel.slice(0, 80),
        newScore: newScoreLabel.slice(0, 80),
        woAbsentTeamId: finalWoAbsentId,
        reason: finalWoAbsentId
          ? 'Registro oficial de W.O. pela organização'
          : finalDecidedByPenalties
          ? 'Placar oficial com decisão nos pênaltis'
          : 'Registro oficial de placar pela organização',
        brasiliaTimestamp: getBrasiliaNowLabel(),
        createdAt: serverTimestamp(),
      });

      await batch.commit();

      let updatedMatches = matches.map((m) =>
        m.id === editingMatch.id
          ? {
              ...m,
              homeScore: finalHome,
              awayScore: finalAway,
              woAbsentTeamId: finalWoAbsentId,
              decidedByPenalties: finalDecidedByPenalties,
              homePenalties: finalHomePenalties,
              awayPenalties: finalAwayPenalties,
              penaltyWinnerTeamId: finalPenaltyWinnerId,
              penaltyFirstTeamId: finalPenaltyFirstId,
              penaltyHomeSequence: finalPenaltyHomeSeq,
              penaltyAwaySequence: finalPenaltyAwaySeq,
              status: 'finished' as const,
            }
          : m
      );

      if (selectedChamp.format === 'knockout') {
        const currentRound = editingMatch.round;
        const currentMatchUpdated = updatedMatches.find((m) => m.id === editingMatch.id)!;
        const currentOutcome = getMatchOutcome(currentMatchUpdated);
        const winnerName =
          currentOutcome.winnerTeamId === editingMatch.homeTeamId
            ? editingMatch.homeTeamName
            : editingMatch.awayTeamName;
        const loserName =
          currentOutcome.loserTeamId === editingMatch.homeTeamId
            ? editingMatch.homeTeamName
            : editingMatch.awayTeamName;

        // Se o criador alterou um placar de fase anterior e a próxima fase ainda não teve jogos encerrados,
        // removemos a próxima fase desatualizada para recriar com os vencedores corretos.
        const futureMatches = updatedMatches.filter((m) => m.round > currentRound);
        const hasFinishedFuture = futureMatches.some((m) => m.status === 'finished');
        if (futureMatches.length > 0 && !hasFinishedFuture) {
          const cleanupBatch = writeBatch(db);
          for (const fm of futureMatches) {
            cleanupBatch.delete(doc(db, 'championships', selectedChamp.id, 'matches', fm.id));
          }
          await cleanupBatch.commit();
          updatedMatches = updatedMatches.filter((m) => m.round <= currentRound);
        }

        const eliminatedSet = new Set<string>();
        for (const m of updatedMatches) {
          const out = getMatchOutcome(m);
          if (out.loserTeamId) {
            eliminatedSet.add(out.loserTeamId);
          }
        }
        const survivingIds = selectedChamp.teamIds.filter((tid) => !eliminatedSet.has(tid));

        const roundMatches = updatedMatches.filter((m) => m.round === currentRound);
        const hasNextRoundAlready = updatedMatches.some((m) => m.round > currentRound);

        if (
          roundMatches.length > 0 &&
          roundMatches.every((m) => m.status === 'finished') &&
          !hasNextRoundAlready
        ) {
          if (survivingIds.length >= 2) {
            const nextRound = currentRound + 1;
            const nextFixtures = generateNextKnockoutFixtures(
              selectedChamp,
              nextRound,
              survivingIds,
              teamsMap,
              updatedMatches
            );
            const nextBatch = writeBatch(db);
            for (const fx of nextFixtures) {
              const nid = generateSafeId('match');
              nextBatch.set(doc(db, 'championships', selectedChamp.id, 'matches', nid), {
                ...fx,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
            }
            await nextBatch.commit();

            const snap = await getDocs(
              query(
                collection(db, `championships/${selectedChamp.id}/matches`),
                orderBy('round', 'asc'),
                limit(2200)
              )
            );
            updatedMatches = snap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<MatchItem, 'id'>),
            }));
            setMatches(updatedMatches);
            setEditingMatch(null);
            onToast(
              `${loserName} eliminado${
                finalDecidedByPenalties ? ' nos pênaltis' : ''
              }! ${getKnockoutPhaseLabel(nextFixtures.length, nextRound)} gerada.`
            );
            return;
          } else if (survivingIds.length === 1 && selectedChamp.status === 'ongoing') {
            await updateDoc(doc(db, 'championships', selectedChamp.id), {
              status: 'finished',
              updatedAt: serverTimestamp(),
            });
            await onRefreshData();
            setMatches(updatedMatches);
            setEditingMatch(null);
            onToast(
              `${loserName} eliminado${
                finalDecidedByPenalties ? ' nos pênaltis' : ''
              }! ${winnerName} é o Campeão do Mata-Mata!`
            );
            return;
          }
        }

        setMatches(updatedMatches);
        setEditingMatch(null);
        onToast(
          `${loserName} eliminado${
            finalDecidedByPenalties ? ' nos pênaltis' : ''
          }! ${winnerName} segue na disputa.`
        );
        return;
      } else {
        // Liga: recalcula tabela e fecha automaticamente ao concluir todas as partidas
        const nextStandings = computeStandings(selectedChamp.teamIds, updatedMatches, teamsMap);
        const totalGamesEach = Math.max(1, selectedChamp.teamIds.length - 1);
        const leaderPts = nextStandings[0]?.points ?? 0;
        const eliminatedTitleCount = nextStandings.filter(
          (r) =>
            r.played > 0 &&
            r.points + Math.max(0, totalGamesEach - r.played) * 3 < leaderPts
        ).length;

        if (
          updatedMatches.length > 0 &&
          updatedMatches.every((m) => m.status === 'finished') &&
          selectedChamp.status === 'ongoing'
        ) {
          await updateDoc(doc(db, 'championships', selectedChamp.id), {
            status: 'finished',
            updatedAt: serverTimestamp(),
          });
          await onRefreshData();
          setMatches(updatedMatches);
          setEditingMatch(null);
          onToast(
            `Liga encerrada! ${nextStandings[0]?.teamName || 'Líder'} conquistou o título.`
          );
          return;
        }

        setMatches(updatedMatches);
        setEditingMatch(null);
        onToast(
          eliminatedTitleCount > 0
            ? `Placar salvo! ${eliminatedTitleCount} clube(s) já sem chance matemática de título.`
            : finalDecidedByPenalties
            ? `Placar e disputa de pênaltis (${finalHomePenalties} x ${finalAwayPenalties}) salvos!`
            : 'Placar registrado e tabela atualizada!'
        );
        return;
      }
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.UPDATE,
        `championships/${selectedChamp.id}/matches/${editingMatch.id}`
      );
    } finally {
      setBusyAction(false);
    }
  }

  function openDeleteChampModal(champ: Championship) {
    if (!canDeleteChamp) return;
    setDeleteChampError('');
    setDeleteChampTarget(champ);
  }

  async function handleConfirmDeleteChampionship() {
    if (!canDeleteChamp || !deleteChampTarget || deletingChamp) return;
    const target = deleteChampTarget;
    setDeletingChamp(true);
    setDeleteChampError('');
    try {
      const subcollections = ['matches', 'teamInvites', 'inviteLinks'] as const;
      for (const sub of subcollections) {
        const snap = await getDocs(collection(db, 'championships', target.id, sub)).catch(
          () => null
        );
        if (snap && !snap.empty) {
          const docs = snap.docs;
          for (let i = 0; i < docs.length; i += 400) {
            const batch = writeBatch(db);
            docs.slice(i, i + 400).forEach((d) => batch.delete(d.ref));
            await batch.commit();
          }
        }
      }

      await deleteDoc(doc(db, 'championships', target.id));

      setDeleteChampTarget(null);
      if (selectedChampId === target.id) {
        setSelectedChampId(null);
      }
      await onRefreshData();
      onToast(`Campeonato "${target.name}" excluído com sucesso.`);
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      const msg =
        code === 'permission-denied'
          ? 'Sem permissão para excluir este campeonato. Confirme se você entrou com a conta proprietária verificada.'
          : err instanceof Error
          ? err.message
          : 'Não foi possível excluir o campeonato agora. Verifique sua conexão e tente novamente.';
      setDeleteChampError(msg);
      try {
        handleFirestoreError(err, OperationType.DELETE, `championships/${target.id}`);
      } catch {
        // Logged via handleFirestoreError without crashing the UI with an unhandled rejection
      }
    } finally {
      setDeletingChamp(false);
    }
  }

  function renderRemoveTeamModal() {
    if (!removeTeamTarget || !selectedChamp) return null;
    return (
      <div
        className="fixed inset-0 z-[70] bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
        role="dialog"
        aria-modal="true"
        aria-labelledby="remove-team-title"
      >
        <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-[#151B26] border border-[#EF4444]/40 p-5 sm:p-6 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0">
              <div className="h-10 w-10 rounded-xl bg-[#EF4444]/15 border border-[#EF4444]/35 flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5 text-[#EF4444]" />
              </div>
              <div className="min-w-0">
                <h2
                  id="remove-team-title"
                  className="font-display text-2xl font-bold text-[#F8FAFC] leading-tight"
                >
                  Excluir Time do Campeonato
                </h2>
                <p className="text-xs text-[#94A3B8] mt-0.5 truncate">
                  {selectedChamp.name}
                </p>
              </div>
            </div>
            <button
              type="button"
              disabled={removingTeamBusy}
              onClick={() => setRemoveTeamTarget(null)}
              aria-label="Fechar aviso"
              className="h-9 w-9 rounded-xl bg-[#0B0E14] border border-[#232B3A] flex items-center justify-center text-[#94A3B8] hover:text-[#F8FAFC] shrink-0 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <p className="text-xs sm:text-sm text-[#CBD5E1] leading-relaxed">
            Remover <strong className="text-[#F8FAFC]">{removeTeamTarget.teamName}</strong> de{' '}
            <strong className="text-[#F8FAFC]">{selectedChamp.name}</strong>? A vaga será liberada imediatamente e a ação ficará registrada no log de auditoria.
          </p>

          <div className="flex gap-2.5 pt-1">
            <button
              type="button"
              disabled={removingTeamBusy}
              onClick={() => setRemoveTeamTarget(null)}
              className="w-1/3 min-h-[46px] rounded-xl bg-[#0B0E14] border border-[#232B3A] text-[#F8FAFC] font-semibold text-sm cursor-pointer disabled:opacity-50"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={removingTeamBusy}
              onClick={handleConfirmRemoveTeamFromChamp}
              className="flex-1 min-h-[46px] rounded-xl bg-[#EF4444] hover:bg-[#DC2626] text-white font-bold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
            >
              {removingTeamBusy ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Removendo...
                </>
              ) : (
                'Sim, excluir time'
              )}
            </button>
          </div>
        </div>
      </div>
    );
  }

  function renderDeleteChampModal() {
    if (!canDeleteChamp || !deleteChampTarget) return null;
    return (
      <div className="fixed inset-0 z-[60] bg-[#0B0E14]/85 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-champ-title"
          className="w-full max-w-md max-h-[90dvh] overflow-y-auto scroll-touch rounded-t-3xl sm:rounded-2xl bg-[#151B26] border border-[#EF4444]/45 p-5 sm:p-6 pb-sheet-safe space-y-4 shadow-2xl"
        >
          <div className="w-10 h-1.5 bg-[#232B3A] rounded-full mx-auto sm:hidden" />
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0">
              <div className="h-10 w-10 rounded-xl bg-[#EF4444]/15 border border-[#EF4444]/35 flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5 text-[#EF4444]" />
              </div>
              <div className="min-w-0">
                <h2
                  id="delete-champ-title"
                  className="font-display text-2xl font-bold text-[#F8FAFC] leading-tight"
                >
                  Excluir Campeonato
                </h2>
                <p className="text-xs text-[#94A3B8] mt-0.5 truncate">
                  {deleteChampTarget.name}
                </p>
              </div>
            </div>
            <button
              type="button"
              disabled={deletingChamp}
              onClick={() => {
                setDeleteChampTarget(null);
                setDeleteChampError('');
              }}
              aria-label="Fechar aviso"
              className="h-9 w-9 rounded-xl bg-[#0B0E14] border border-[#232B3A] flex items-center justify-center text-[#94A3B8] hover:text-[#F8FAFC] shrink-0 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <p className="text-xs sm:text-sm text-[#CBD5E1] leading-relaxed">
            Esta ação apaga permanentemente o campeonato{' '}
            <strong className="text-[#F8FAFC]">{deleteChampTarget.name}</strong>, todas as partidas, tabela e convites ligados a ele. Não é possível desfazer.
          </p>

          {deleteChampError && (
            <p className="text-xs text-[#EF4444] bg-[#EF4444]/10 border border-[#EF4444]/30 rounded-xl p-3">
              {deleteChampError}
            </p>
          )}

          <div className="flex gap-2.5 pt-1">
            <button
              type="button"
              disabled={deletingChamp}
              onClick={() => {
                setDeleteChampTarget(null);
                setDeleteChampError('');
              }}
              className="w-1/3 min-h-[46px] rounded-xl bg-[#0B0E14] border border-[#232B3A] text-[#F8FAFC] font-semibold text-sm cursor-pointer disabled:opacity-50"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={deletingChamp}
              onClick={handleConfirmDeleteChampionship}
              className="flex-1 min-h-[46px] rounded-xl bg-[#EF4444] hover:bg-[#DC2626] text-white font-bold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
            >
              {deletingChamp ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Excluindo...
                </>
              ) : (
                <>
                  <Trash2 className="w-4 h-4" />
                  Excluir definitivamente
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Detail View for Selected Championship
  if (selectedChamp) {
    const isCreator = !publicMode && isAdmin;
    const hasEditAccess = !publicMode && isAdmin;
    const isEnrolled = myTeam ? selectedChamp.teamIds.includes(myTeam.id) : false;
    const hasSpots = selectedChamp.teamIds.length < selectedChamp.maxTeams;
    const standings = standingsMemo;
    const normalizedTeamSearch = teamSearchQuery.trim().toLowerCase();
    const isTeamFilterActive = normalizedTeamSearch.length > 0 || (onlyMyTeam && Boolean(myTeam));
    const matchesTeamFilter = (teamId: string, teamName: string) => {
      if (onlyMyTeam && myTeam && teamId !== myTeam.id) return false;
      if (normalizedTeamSearch && !teamName.toLowerCase().includes(normalizedTeamSearch)) {
        return false;
      }
      return true;
    };
    const matchPassesTeamFilter = (m: MatchItem) => {
      if (onlyMyTeam && myTeam) {
        if (m.homeTeamId !== myTeam.id && m.awayTeamId !== myTeam.id) return false;
      }
      if (normalizedTeamSearch) {
        const homeOk = m.homeTeamName.toLowerCase().includes(normalizedTeamSearch);
        const awayOk = m.awayTeamName.toLowerCase().includes(normalizedTeamSearch);
        if (!homeOk && !awayOk) return false;
      }
      return true;
    };
    const rankedStandings = standings.map((row, idx) => ({ row, rank: idx + 1 }));
    const filteredRankedStandings = isTeamFilterActive
      ? rankedStandings.filter(({ row }) => matchesTeamFilter(row.teamId, row.teamName))
      : rankedStandings;
    const totalLeagueGamesEach = Math.max(1, selectedChamp.teamIds.length - 1);
    const leagueLeaderPoints = standings[0]?.points ?? 0;
    const teamFormMap: Record<string, Array<'V' | 'E' | 'D'>> = {};
    if (selectedChamp.format === 'league') {
      const finishedSorted = matches
        .filter((m) => m.status === 'finished')
        .sort((a, b) => a.round - b.round);
      for (const m of finishedSorted) {
        const outcome = getMatchOutcome(m);
        if (!teamFormMap[m.homeTeamId]) teamFormMap[m.homeTeamId] = [];
        if (!teamFormMap[m.awayTeamId]) teamFormMap[m.awayTeamId] = [];
        if (outcome.isDraw) {
          teamFormMap[m.homeTeamId].push('E');
          teamFormMap[m.awayTeamId].push('E');
        } else if (outcome.homeWon) {
          teamFormMap[m.homeTeamId].push('V');
          teamFormMap[m.awayTeamId].push('D');
        } else if (outcome.awayWon) {
          teamFormMap[m.homeTeamId].push('D');
          teamFormMap[m.awayTeamId].push('V');
        }
      }
      for (const tid of Object.keys(teamFormMap)) {
        teamFormMap[tid] = teamFormMap[tid].slice(-5);
      }
    }
    const podiumRows =
      selectedChamp.format === 'league' &&
      selectedChamp.status === 'finished' &&
      standings.length >= 2
        ? standings.slice(0, 3)
        : [];
    const eliminatedTeamIds = new Set<string>();
    if (selectedChamp.format === 'knockout') {
      for (const m of matches) {
        const out = getMatchOutcome(m);
        if (out.loserTeamId) {
          eliminatedTeamIds.add(out.loserTeamId);
        }
      }
    }
    const survivingTeamIds = selectedChamp.teamIds.filter(
      (tid) => !eliminatedTeamIds.has(tid)
    );
    const hasPasswordProvider = Boolean(
      auth.currentUser?.providerData.some((p) => p.providerId === 'password')
    );

    return (
      <div className="space-y-4 sm:space-y-6 min-w-0">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-4 min-w-0">
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setSelectedChampId(null)}
              className="min-h-[38px] sm:min-h-[44px] px-3 sm:px-3.5 rounded-xl bg-[#151B26] border border-[#232B3A] text-xs sm:text-sm font-medium text-[#F8FAFC] flex items-center gap-1.5 sm:gap-2 hover:border-[#F5B700]/50 max-w-full leading-tight transition-colors"
            >
              <ArrowLeft className="w-4 h-4 text-[#F5B700] shrink-0" />
              <span>Todos os Campeonatos</span>
            </button>
            <button
              type="button"
              onClick={onGoHome}
              className="min-h-[38px] sm:min-h-[44px] px-3 sm:px-3.5 rounded-xl bg-[#151B26] border border-[#232B3A] text-xs font-medium text-[#94A3B8] hover:text-[#F8FAFC] flex items-center gap-1.5 whitespace-nowrap transition-colors"
            >
              Página Inicial
            </button>
            <button
              type="button"
              onClick={async () => {
                const refText = `AURA FUT · Campeonatos\nID Campeonato: ${selectedChamp.id}\nNome: ${selectedChamp.name}`;
                try {
                  await navigator.clipboard.writeText(refText);
                  setCopiedChampId(true);
                  window.setTimeout(() => setCopiedChampId(false), 2000);
                  onToast(`ID copiado para suporte: ${selectedChamp.id}`);
                } catch {
                  onToast(`ID do campeonato: ${selectedChamp.id}`);
                }
              }}
              title={`ID do campeonato: ${selectedChamp.id}`}
              className="min-h-[34px] sm:min-h-[38px] px-2.5 sm:px-3 rounded-xl text-[11px] font-medium text-[var(--app-muted)] hover:text-[#F5B700] inline-flex items-center gap-1 transition-colors whitespace-nowrap cursor-pointer"
            >
              {copiedChampId && <Check className="w-3.5 h-3.5 text-[#10B981] shrink-0" />}
              <span>{copiedChampId ? 'ID copiado' : 'Reportar erro · ID'}</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 min-w-0">
            <button
              type="button"
              onClick={async () => {
                const publicUrl = `${window.location.origin}/?champ=${encodeURIComponent(selectedChamp.id)}`;
                try {
                  await navigator.clipboard.writeText(publicUrl);
                  setCopiedPublicLink(true);
                  window.setTimeout(() => setCopiedPublicLink(false), 2000);
                  onToast('Link público copiado para compartilhar no WhatsApp!');
                } catch {
                  onToast(`Link público: ${publicUrl}`);
                }
              }}
              className="min-h-[38px] sm:min-h-[44px] px-3 sm:px-3.5 rounded-xl bg-[var(--app-surface)] border border-[#10B981]/45 text-[#10B981] font-semibold text-xs sm:text-sm flex items-center gap-1.5 hover:bg-[#10B981]/10 max-w-full leading-tight transition-colors cursor-pointer"
            >
              {copiedPublicLink ? (
                <Check className="w-4 h-4 shrink-0" />
              ) : (
                <Share2 className="w-4 h-4 shrink-0" />
              )}
              <span>{copiedPublicLink ? 'Link copiado' : 'Copiar link público'}</span>
            </button>

            {publicMode ? (
              onRequestSignIn && (
                <button
                  type="button"
                  onClick={onRequestSignIn}
                  className="min-h-[38px] sm:min-h-[44px] px-3.5 sm:px-5 rounded-xl bg-[#F5B700] text-[#0B0E14] font-bold text-xs sm:text-sm flex items-center gap-2 hover:bg-[#D9A300] max-w-full leading-tight transition-colors cursor-pointer"
                >
                  Entrar para inscrever meu time
                </button>
              )
            ) : (
              !isChampionshipProMode &&
              !isEnrolled &&
              selectedChamp.status === 'open' &&
              hasSpots &&
              selectedChamp.accessMode !== 'private_invite' && (
                <button
                  type="button"
                  disabled={busyAction}
                  onClick={() =>
                    myTeam ? handleJoinChampionship(selectedChamp) : onRequireTeamSetup()
                  }
                  className="min-h-[38px] sm:min-h-[44px] px-3.5 sm:px-5 rounded-xl bg-[#F5B700] text-[#0B0E14] font-bold text-xs sm:text-sm flex items-center gap-2 hover:bg-[#D9A300] max-w-full text-left leading-tight transition-colors"
                >
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span className="break-words min-w-0">
                    {myTeam ? `Aplicar / Inscrever ${myTeam.name}` : 'Cadastrar Equipe para Inscrever'}
                  </span>
                </button>
              )
            )}

            {hasEditAccess && selectedChamp.status === 'open' && (
              <button
                type="button"
                disabled={busyAction || selectedChamp.teamIds.length < 2}
                onClick={() => handleStartChampionship(selectedChamp)}
                className="min-h-[38px] sm:min-h-[44px] px-3.5 sm:px-5 rounded-xl bg-[#F5B700] text-[#0B0E14] font-bold text-xs sm:text-sm flex items-center gap-2 hover:bg-[#D9A300] disabled:opacity-50 max-w-full leading-tight transition-colors"
              >
                <Play className="w-4 h-4 shrink-0" />
                <span>Gerar Tabela e Iniciar</span>
              </button>
            )}

            {hasEditAccess && (
              <button
                type="button"
                disabled={busyAction}
                onClick={() => openEditChampModal(selectedChamp)}
                className="min-h-[38px] sm:min-h-[44px] px-3 sm:px-4 rounded-xl bg-[#151B26] border border-[#F5B700]/45 text-[#F5B700] font-bold text-xs sm:text-sm flex items-center gap-1.5 sm:gap-2 hover:bg-[#F5B700]/10 max-w-full leading-tight transition-colors"
              >
                <Edit3 className="w-4 h-4 shrink-0" />
                <span>Editar Campeonato</span>
              </button>
            )}

            {hasEditAccess &&
              (selectedChamp.status !== 'open' || matches.length > 0) && (
                <button
                  type="button"
                  disabled={busyAction}
                  onClick={() => {
                    setResetFormat(selectedChamp.format);
                    setResetReason('');
                    setResetLoginPassword('');
                    setResetError('');
                    setShowResetModal(true);
                  }}
                  className="min-h-[38px] sm:min-h-[44px] px-3 sm:px-4 rounded-xl bg-[#EF4444]/15 border border-[#EF4444]/40 text-[#EF4444] font-bold text-xs sm:text-sm flex items-center gap-1.5 sm:gap-2 hover:bg-[#EF4444]/25 max-w-full text-left leading-tight transition-colors"
                >
                  <RotateCcw className="w-4 h-4 text-[#EF4444] shrink-0" />
                  <span>Reiniciar Tabela / Alterar Formato</span>
                </button>
              )}

            {canDeleteChamp && (
              <button
                type="button"
                disabled={busyAction || deletingChamp}
                onClick={() => openDeleteChampModal(selectedChamp)}
                className="min-h-[38px] sm:min-h-[44px] px-3 sm:px-4 rounded-xl bg-[#EF4444] hover:bg-[#DC2626] text-white font-bold text-xs sm:text-sm flex items-center gap-1.5 sm:gap-2 max-w-full leading-tight transition-colors cursor-pointer disabled:opacity-50"
              >
                <Trash2 className="w-4 h-4 shrink-0" />
                <span>Excluir Campeonato</span>
              </button>
            )}
          </div>
        </div>

        {/* Championship Header */}
        <section className="rounded-2xl bg-[#151B26] border border-[#232B3A] p-3.5 sm:p-6 space-y-2.5 sm:space-y-3 min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-xs font-medium text-[#94A3B8]">
                {FORMAT_LABELS[selectedChamp.format]} · {MODALITY_LABELS[selectedChamp.modality]} ·{' '}
                <span
                  className={
                    selectedChamp.status === 'open'
                      ? 'text-[#10B981] font-semibold'
                      : selectedChamp.status === 'ongoing'
                      ? 'text-[#F5B700] font-semibold'
                      : 'text-[#94A3B8]'
                  }
                >
                  {selectedChamp.status === 'open'
                    ? 'Inscrições Abertas'
                    : selectedChamp.status === 'ongoing'
                    ? 'Em Andamento'
                    : 'Encerrado'}
                </span>
              </p>
              {selectedChamp.creationType === 'admin_managed' && (
                <span className="px-2 py-0.5 rounded-md bg-[#F5B700]/15 border border-[#F5B700]/40 text-[11px] font-bold text-[#F5B700]">
                  Oficial
                </span>
              )}
              {selectedChamp.accessMode === 'private_invite' ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[var(--app-bg)] border border-[var(--app-border)] text-[11px] font-bold text-[var(--app-text)]">
                  <KeyRound className="w-3 h-3 text-[#F5B700]" />
                  Privado · Convite Individual
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#10B981]/15 border border-[#10B981]/40 text-[11px] font-bold text-[#10B981]">
                  <Globe className="w-3 h-3" />
                  Aberto ao Público
                </span>
              )}
              {hasEditAccess ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#F5B700]/15 border border-[#F5B700]/45 text-[11px] font-bold text-[#F5B700]">
                  Modo gestão
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[var(--app-bg)] border border-[var(--app-border)] text-[11px] font-semibold text-[var(--app-muted)]">
                  Modo leitura · Apenas organizador edita
                </span>
              )}
            </div>
          </div>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#F8FAFC] text-balance">
            {selectedChamp.name}
          </h1>
          <p className="text-sm text-[#94A3B8]">
            {selectedChamp.description ||
              `Competição oficial sediada em ${selectedChamp.city} com cruzamento automático de horários entre os clubes.`}
          </p>

          {/* Clickable Headquarters Location & Google Maps Redirect */}
          <div className="rounded-xl bg-[#0B0E14] border border-[#232B3A] p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <a
              href={buildGoogleMapsSearchUrl({
                query: selectedChamp.venueAddress || selectedChamp.city,
                placeId: selectedChamp.venuePlaceId,
                lat: selectedChamp.venueLat,
                lng: selectedChamp.venueLng,
              })}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-start gap-2.5 text-left min-w-0 flex-1 group"
              title="Clique para abrir a localização da sede no Google Maps"
            >
              <MapPin className="w-4 h-4 text-[#10B981] mt-0.5 shrink-0" />
              <div className="min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#94A3B8]">
                  Sede do Campeonato (clique para abrir no Maps)
                </p>
                <p className="text-xs sm:text-sm font-semibold text-[#F8FAFC] group-hover:text-[#10B981] transition-colors break-words">
                  {selectedChamp.venueAddress || selectedChamp.city}
                </p>
                {selectedChamp.venueAddress && (
                  <p className="text-[11px] text-[#94A3B8]">{selectedChamp.city}</p>
                )}
              </div>
            </a>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <a
                href={buildGoogleMapsSearchUrl({
                  query: selectedChamp.venueAddress || selectedChamp.city,
                  placeId: selectedChamp.venuePlaceId,
                  lat: selectedChamp.venueLat,
                  lng: selectedChamp.venueLng,
                })}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[36px] px-3 rounded-lg bg-[#10B981] text-[#0B0E14] text-xs font-bold inline-flex items-center gap-1.5 hover:bg-[#059669] whitespace-nowrap transition-colors"
              >
                Abrir no Google Maps
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
              {hasEditAccess && (
                <button
                  type="button"
                  onClick={() => setEditingChampVenue((prev) => !prev)}
                  className="min-h-[36px] px-3 rounded-lg bg-[#151B26] border border-[#232B3A] text-xs font-semibold text-[#F8FAFC] hover:border-[#F5B700]/50 transition-colors"
                >
                  {editingChampVenue ? 'Cancelar' : 'Editar Endereço'}
                </button>
              )}
            </div>
          </div>

          {hasEditAccess && editingChampVenue && (
            <form
              onSubmit={handleSaveChampVenue}
              className="rounded-xl bg-[#0B0E14] border border-[#F5B700]/40 p-3.5 space-y-2.5"
            >
              <label className="block text-xs font-medium text-[#F8FAFC]">
                Atualizar endereço completo da sede (rua e número)
              </label>
              <PlaceVenuePicker
                mode="venue"
                labelPreference="address"
                maxLength={LIMITS.CHAMP_VENUE_MAX}
                value={editChampVenueAddress}
                hasCoordinates={
                  typeof editChampVenueLat === 'number' &&
                  typeof editChampVenueLng === 'number'
                }
                onChangeText={(txt) => {
                  setEditChampVenueAddress(txt);
                  setEditChampVenuePlaceId('');
                  setEditChampVenueLat(undefined);
                  setEditChampVenueLng(undefined);
                }}
                onSelectPlace={(v) => {
                  setEditChampVenueAddress(
                    (v.formattedAddress || v.label).slice(0, LIMITS.CHAMP_VENUE_MAX)
                  );
                  setEditChampVenuePlaceId(v.placeId);
                  setEditChampVenueLat(v.lat);
                  setEditChampVenueLng(v.lng);
                }}
                onClearCoordinates={() => {
                  setEditChampVenuePlaceId('');
                  setEditChampVenueLat(undefined);
                  setEditChampVenueLng(undefined);
                }}
                placeholder="Ex.: Av. Paulista, 1578 - São Paulo"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="submit"
                  disabled={savingChampVenue}
                  className="min-h-[38px] px-4 rounded-lg bg-[#F5B700] text-[#0B0E14] text-xs font-bold hover:bg-[#D9A300] disabled:opacity-50 transition-colors"
                >
                  {savingChampVenue ? 'Salvando...' : 'Salvar Sede'}
                </button>
              </div>
            </form>
          )}

          <div className="flex flex-wrap items-center gap-4 pt-1 text-xs text-[#94A3B8]">
            <span className="font-mono tabular-nums">
              {selectedChamp.teamIds.length}/{selectedChamp.maxTeams} clubes inscritos
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Até {selectedChamp.maxMatchesPerDay || 3} jogos/dia (BRT)
            </span>
          </div>

          <div className="pt-2 border-t border-[#232B3A] flex items-center gap-2 text-xs">
            <Lock
              className={`w-3.5 h-3.5 shrink-0 ${
                hasEditAccess ? 'text-[#F5B700]' : 'text-[#94A3B8]'
              }`}
            />
            <span className={hasEditAccess ? 'text-[#F8FAFC] font-medium' : 'text-[#94A3B8]'}>
              {hasEditAccess
                ? 'Modo Administrador · Controle total para editar regras, links de convite, tabelas e placares.'
                : 'A edição de resultados, tabelas e configurações é exclusiva dos administradores globais.'}
            </span>
          </div>

          {hasEditAccess && (
            <div className="rounded-xl bg-[#0B0E14] border border-[#232B3A] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-bold text-[#F8FAFC]">
                  Visibilidade &amp; Modo de Entrada
                </p>
                <p className="text-[11px] text-[#94A3B8]">
                  {selectedChamp.accessMode === 'private_invite'
                    ? 'Modo Privado ativo: somente clubes com convite individual exclusivo podem entrar.'
                    : 'Modo Público ativo: qualquer equipe pode aplicar para entrar enquanto houver vagas.'}
                </p>
              </div>
              <div className="flex items-center gap-1.5 p-1 rounded-xl bg-[#151B26] border border-[#232B3A] shrink-0">
                <button
                  type="button"
                  disabled={switchingAccessMode}
                  onClick={() => handleSwitchAccessMode(selectedChamp, 'public')}
                  className={`min-h-[36px] px-3 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                    selectedChamp.accessMode !== 'private_invite'
                      ? 'bg-[#F5B700] text-[#0B0E14]'
                      : 'text-[#94A3B8] hover:text-[#F8FAFC]'
                  }`}
                >
                  <Globe className="w-3.5 h-3.5" />
                  Público
                </button>
                <button
                  type="button"
                  disabled={switchingAccessMode}
                  onClick={() => handleSwitchAccessMode(selectedChamp, 'private_invite')}
                  className={`min-h-[36px] px-3 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                    selectedChamp.accessMode === 'private_invite'
                      ? 'bg-[#F5B700] text-[#0B0E14]'
                      : 'text-[#94A3B8] hover:text-[#F8FAFC]'
                  }`}
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  Só Convite
                </button>
              </div>
            </div>
          )}
        </section>

        {/* Single Permanent Reusable Private Invite Link Card */}
        {isAdmin && selectedChamp.accessMode === 'private_invite' && (() => {
          const shareUrl = activeInviteLinkCode
            ? buildPrivateInviteUrl(selectedChamp.id, activeInviteLinkCode)
            : '';
          const whatsappUrl = activeInviteLinkCode
            ? buildPrivateInviteWhatsappUrl(
                selectedChamp.id,
                selectedChamp.name,
                activeInviteLinkCode
              )
            : '';

          return (
            <section className="rounded-2xl bg-[#151B26] border border-[#F5B700]/45 p-5 space-y-3.5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <KeyRound className="w-4 h-4 text-[#F5B700] shrink-0" />
                  <h2 className="font-display text-lg font-bold text-[#F8FAFC]">
                    Link único do campeonato privado
                  </h2>
                </div>
                {activeInviteLinkCode && (
                  <button
                    type="button"
                    disabled={generatingInviteLink}
                    onClick={() => handleGenerateOrRotateInviteLink(selectedChamp, true)}
                    className="min-h-[36px] px-3 rounded-lg bg-[#0B0E14] border border-[#232B3A] text-xs font-semibold text-[#94A3B8] hover:text-[#F8FAFC] hover:border-[#F5B700]/50 inline-flex items-center gap-1.5 self-start sm:self-auto disabled:opacity-60 transition-colors cursor-pointer"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 ${generatingInviteLink ? 'animate-spin' : ''}`}
                    />
                    {generatingInviteLink ? 'Trocando...' : 'Substituir link'}
                  </button>
                )}
              </div>

              <p className="text-xs text-[#94A3B8] leading-relaxed">
                Este é o <strong className="text-[#F8FAFC]">único link permanente</strong> do campeonato — não expira e todos os times que receberem conseguem entrar enquanto houver vagas abertas. A responsabilidade pela divulgação é do criador; se algum time entrar indevidamente, usuários Master podem excluí-lo antes de gerar a tabela.
              </p>

              {loadingInviteLink ? (
                <InviteRowSkeleton count={1} />
              ) : activeInviteLinkCode ? (
                <div className="space-y-3">
                  {!activeInviteReusable && (
                    <div className="rounded-xl bg-[#F5B700]/10 border border-[#F5B700]/40 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                      <p className="text-xs text-[#F8FAFC]">
                        Este código foi criado no modelo antigo (uso único). Ative o modo permanente para liberar todos os times no mesmo link.
                      </p>
                      <button
                        type="button"
                        disabled={upgradingInviteLink}
                        onClick={() =>
                          handleMakeInvitePermanent(selectedChamp, activeInviteLinkCode)
                        }
                        className="min-h-[36px] px-3.5 rounded-lg bg-[#F5B700] text-[#0B0E14] text-xs font-bold whitespace-nowrap shrink-0 disabled:opacity-60 cursor-pointer"
                      >
                        {upgradingInviteLink ? 'Ativando...' : 'Tornar permanente'}
                      </button>
                    </div>
                  )}

                  <div className="rounded-xl bg-[#0B0E14] border border-[#F5B700]/40 px-3.5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[11px] font-medium text-[#94A3B8] mb-0.5">
                        Link para compartilhar com os times
                      </p>
                      <p className="font-mono text-xs text-[#F8FAFC] break-all select-all">
                        {shareUrl}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-[#151B26] border border-[#232B3A] font-mono text-xs font-bold tracking-wider text-[#F5B700]">
                        {activeInviteLinkCode}
                      </span>
                      {activeInviteReusable && (
                        <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-[#10B981]/15 border border-[#10B981]/35 text-[11px] font-bold text-[#10B981] whitespace-nowrap">
                          Permanente
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => handleCopyInviteUrl(selectedChamp, activeInviteLinkCode)}
                      className="min-h-[48px] px-4 rounded-xl bg-[#F5B700] hover:bg-[#D9A300] text-[#0B0E14] text-xs font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
                    >
                      {copiedInviteUrl ? (
                        <>
                          <Check className="w-4 h-4" />
                          Link copiado!
                        </>
                      ) : (
                        <>
                          <Copy className="w-4 h-4" />
                          Copiar link
                        </>
                      )}
                    </button>
                    <a
                      href={whatsappUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[48px] px-4 rounded-xl bg-[#10B981] hover:bg-[#059669] text-[#0B0E14] text-xs font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors"
                    >
                      <MessageCircle className="w-4 h-4" />
                      Enviar no WhatsApp
                    </a>
                    <button
                      type="button"
                      onClick={() => handleCopyShareInviteLink(selectedChamp, activeInviteLinkCode)}
                      className="min-h-[48px] px-4 rounded-xl bg-[#0B0E14] border border-[#232B3A] hover:border-[#F5B700]/50 text-[#F8FAFC] text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
                    >
                      {copiedInviteLink ? (
                        <>
                          <Check className="w-4 h-4 text-[#10B981]" />
                          Código copiado!
                        </>
                      ) : (
                        <>
                          <KeyRound className="w-4 h-4 text-[#F5B700]" />
                          Copiar código
                        </>
                      )}
                    </button>
                  </div>

                  {activeInviteUseCount > 0 && (
                    <p className="text-[11px] text-[#94A3B8]">
                      Entradas confirmadas por este link:{' '}
                      <strong className="text-[#F8FAFC] font-mono tabular-nums">
                        {activeInviteUseCount}
                      </strong>
                    </p>
                  )}
                </div>
              ) : (
                <div className="rounded-xl bg-[#0B0E14] border border-[#232B3A] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <p className="text-xs text-[#94A3B8]">
                    Nenhum link ativo para este campeonato ainda. Gere o link único permanente para enviar aos times.
                  </p>
                  <button
                    type="button"
                    disabled={generatingInviteLink}
                    onClick={() => handleGenerateOrRotateInviteLink(selectedChamp, false)}
                    className="min-h-[42px] px-4 rounded-xl bg-[#F5B700] hover:bg-[#D9A300] text-[#0B0E14] text-xs font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-60 cursor-pointer"
                  >
                    <KeyRound className="w-4 h-4" />
                    {generatingInviteLink ? 'Gerando...' : 'Gerar link único'}
                  </button>
                </div>
              )}
            </section>
          );
        })()}

        {/* Private Championship Invite Redemption Card (Regular Users) */}
        {!isAdmin &&
          selectedChamp.accessMode === 'private_invite' &&
          !isEnrolled &&
          selectedChamp.status === 'open' &&
          hasSpots && (
            <section className="rounded-2xl bg-[#151B26] border border-[#F5B700]/45 p-5 space-y-3">
              <div className="flex items-start gap-2.5">
                <KeyRound className="w-5 h-5 text-[#F5B700] shrink-0 mt-0.5" />
                <div>
                  <h2 className="font-display text-lg font-bold text-[#F8FAFC]">
                    Campeonato privado · Entrada por convite
                  </h2>
                  <p className="text-xs text-[#94A3B8] mt-0.5">
                    Cole o link ou digite o código de 8 caracteres enviado pelo organizador do campeonato para confirmar a vaga do seu time.
                  </p>
                </div>
              </div>

              {myPendingInvite && myTeam && (
                <div className="rounded-xl bg-[#0B0E14] border border-[#F5B700]/45 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-bold text-[#F5B700]">
                      Convite disponível para {myTeam.name}
                    </p>
                    <p className="font-mono text-xs text-[#94A3B8] mt-0.5">
                      {formatDiscordInvite(myPendingInvite.code)}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={redeemingInvite}
                    onClick={() => handleRedeemPrivateInvite(selectedChamp, myPendingInvite.code)}
                    className="min-h-[42px] px-4 rounded-xl bg-[#F5B700] text-[#0B0E14] text-xs font-bold hover:bg-[#D9A300] disabled:opacity-60 whitespace-nowrap transition-colors"
                  >
                    {redeemingInvite ? 'Validando...' : 'Aceitar convite e entrar'}
                  </button>
                </div>
              )}

              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  maxLength={12}
                  value={inviteCodeInput}
                  onChange={(e) => {
                    setInviteCodeInput(e.target.value.toUpperCase());
                    setInviteRedeemError('');
                  }}
                  placeholder="Ex: A7K9M2P4"
                  className="flex-1 min-h-[44px] px-3.5 rounded-xl bg-[#0B0E14] border border-[#232B3A] font-mono text-sm tracking-[0.14em] uppercase text-[#F8FAFC] focus:outline-none focus:border-[#F5B700]"
                />
                <button
                  type="button"
                  disabled={redeemingInvite}
                  onClick={() =>
                    myTeam
                      ? handleRedeemPrivateInvite(selectedChamp, inviteCodeInput)
                      : onRequireTeamSetup()
                  }
                  className="min-h-[44px] px-5 rounded-xl bg-[#F5B700] text-[#0B0E14] text-xs font-bold hover:bg-[#D9A300] disabled:opacity-60 whitespace-nowrap transition-colors"
                >
                  {!myTeam
                    ? 'Cadastrar time para entrar'
                    : redeemingInvite
                    ? 'Validando...'
                    : 'Entrar no campeonato'}
                </button>
              </div>

              {inviteRedeemError && (
                <p className="text-xs text-[#EF4444] bg-[#EF4444]/10 border border-[#EF4444]/30 rounded-xl p-2.5">
                  {inviteRedeemError}
                </p>
              )}
            </section>
          )}

        {/* Pre-Start Brasilia Calendar & Max Games Per Day Selector */}
        {hasEditAccess && selectedChamp.status === 'open' && (() => {
          const dayStats = summarizeTeamsDayAvailability(selectedChamp.teamIds, teamsMap);
          return (
            <section className="rounded-2xl bg-[#151B26] border border-[#232B3A] p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-lg font-bold text-[#F8FAFC]">
                    Calendário do Brasil &amp; Jogos por Dia
                  </h2>
                  <p className="text-xs text-[#94A3B8]">
                    Agora em Brasília: <span className="font-mono text-[#F8FAFC]">{getBrasiliaNowLabel()} (BRT)</span> · Horários intercalados e espaçados, alternando Mandante/Visitante e respeitando times de Sábado ou Domingo.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={busyAction || selectedChamp.teamIds.length < 2 || scheduleDays.length === 0}
                  onClick={() => handleStartChampionship(selectedChamp)}
                  className="min-h-[44px] px-4 rounded-xl bg-[#F5B700] text-[#0B0E14] font-bold text-xs flex items-center justify-center gap-1.5 hover:bg-[#D9A300] disabled:opacity-50 whitespace-nowrap shrink-0 transition-colors"
                >
                  <Play className="w-3.5 h-3.5" />
                  Gerar Tabela com essas Regras
                </button>
              </div>

              {selectedChamp.teamIds.length > 0 && (
                <div className="rounded-xl bg-[#0B0E14] border border-[#232B3A] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#94A3B8]">
                  <span>
                    Disponibilidade dos inscritos:{' '}
                    <strong className="text-[#F8FAFC] font-mono tabular-nums">{dayStats.saturdayOnly}</strong> somente Sábado ·{' '}
                    <strong className="text-[#F8FAFC] font-mono tabular-nums">{dayStats.sundayOnly}</strong> somente Domingo ·{' '}
                    <strong className="text-[#10B981] font-mono tabular-nums">{dayStats.bothWeekend}</strong> Sáb/Dom
                  </span>
                  <span className="text-[#F5B700] font-medium">
                    Esquerda (Mandante): 2 coletes · Direita (Visitante): 1 colete
                  </span>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <p className="text-xs font-medium text-[#94A3B8] mb-1.5">
                    Dias permitidos na semana
                  </p>
                  <div className="grid grid-cols-7 gap-1">
                    {DAYS_OF_WEEK.map((d) => {
                      const active = scheduleDays.includes(d.key);
                      return (
                        <button
                          key={d.key}
                          type="button"
                          onClick={() =>
                            setScheduleDays((prev) =>
                              prev.includes(d.key)
                                ? prev.length > 1
                                  ? prev.filter((k) => k !== d.key)
                                  : prev
                                : [...prev, d.key]
                            )
                          }
                          className={`min-h-[40px] rounded-xl text-xs font-semibold border transition-colors ${
                            active
                              ? 'bg-[#10B981]/15 border-[#10B981] text-[#10B981]'
                              : 'bg-[#0B0E14] border-[#232B3A] text-[#94A3B8]'
                          }`}
                        >
                          {d.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <p className="text-xs font-medium text-[#94A3B8] mb-1.5">
                    Quantos jogos podem ocorrer por dia (3 a 12 — ideal para 35+ times)
                  </p>
                  <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-7 gap-2">
                    {[3, 4, 5, 6, 8, 10, 12].map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => setScheduleMaxPerDay(n)}
                        className={`min-h-[40px] px-2.5 rounded-xl text-xs font-bold border transition-colors ${
                          scheduleMaxPerDay === n
                            ? 'bg-[#F5B700] text-[#0B0E14] border-[#F5B700]'
                            : 'bg-[#0B0E14] text-[#94A3B8] border-[#232B3A] hover:text-[#F8FAFC]'
                        }`}
                      >
                        {n}/dia
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </section>
          );
        })()}

        {/* Organizer Roster Filler — Private Invites OR Public Club Enrollment */}
        {hasEditAccess && selectedChamp.status === 'open' && hasSpots && (() => {
          const availableClubs = Object.values(teamsMap).filter(
            (t) => !selectedChamp.teamIds.includes(t.id) && !t.id.startsWith('demo_')
          );
          const remaining = selectedChamp.maxTeams - selectedChamp.teamIds.length;
          const isPrivateChamp = selectedChamp.accessMode === 'private_invite';

          if (isPrivateChamp) {
            return (
              <section className="rounded-2xl bg-[#151B26] border border-[#232B3A] p-5 space-y-4">
                <div>
                  <h2 className="font-display text-lg font-bold text-[#F8FAFC] flex items-center gap-2">
                    <Ticket className="w-5 h-5 text-[#F5B700]" />
                    Convites Individuais Aleatórios ({remaining} vagas)
                  </h2>
                  <p className="text-xs text-[#94A3B8]">
                    Gere um código exclusivo vinculado ao time escolhido. Se o código for repassado para outro time, a entrada é bloqueada automaticamente.
                  </p>
                </div>

                {loadingChampInvites ? (
                  <InviteRowSkeleton count={2} />
                ) : (
                  champInvitesList.length > 0 && (
                    <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                      {champInvitesList.map((inv) => (
                        <div
                          key={inv.code}
                          className="rounded-xl bg-[#0B0E14] border border-[#232B3A] p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono text-xs font-bold text-[#F5B700]">
                                {formatDiscordInvite(inv.code)}
                              </span>
                              <span
                                className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                                  inv.status === 'pending'
                                    ? 'bg-[#F5B700]/15 text-[#F5B700]'
                                    : inv.status === 'accepted'
                                    ? 'bg-[#10B981]/15 text-[#10B981]'
                                    : 'bg-[#EF4444]/15 text-[#EF4444]'
                                }`}
                              >
                                {inv.status === 'pending'
                                  ? 'Pendente'
                                  : inv.status === 'accepted'
                                  ? 'Aceito'
                                  : 'Revogado'}
                              </span>
                            </div>
                            <p className="text-[11px] text-[#94A3B8] truncate">
                              Exclusivo: <strong className="text-[#F8FAFC]">{inv.targetTeamName}</strong>
                            </p>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleCopyInviteCode(inv.code)}
                              className="min-h-[34px] px-2.5 rounded-lg bg-[#151B26] border border-[#232B3A] text-[11px] font-semibold text-[#F8FAFC] flex items-center gap-1"
                            >
                              {copiedInviteCode === inv.code ? (
                                <Check className="w-3.5 h-3.5 text-[#10B981]" />
                              ) : (
                                <Copy className="w-3.5 h-3.5 text-[#F5B700]" />
                              )}
                              Copiar
                            </button>
                            {inv.status === 'pending' && (
                              <button
                                type="button"
                                disabled={revokingInviteCode === inv.code}
                                onClick={() => handleRevokeChampInvite(selectedChamp, inv)}
                                className="min-h-[34px] px-2.5 rounded-lg bg-[#EF4444]/10 border border-[#EF4444]/35 text-[11px] font-semibold text-[#EF4444] flex items-center gap-1"
                              >
                                <Ban className="w-3.5 h-3.5" />
                                Revogar
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )
                )}

                {availableClubs.length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    {availableClubs.slice(0, 48).map((club) => (
                      <div
                        key={club.id}
                        className="rounded-xl bg-[#0B0E14] border border-[#232B3A] p-3 flex items-center justify-between gap-2.5"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <CrestAvatar
                            crestType={club.crestType}
                            crestImageUrl={club.crestImageUrl}
                            crestBuilder={club.crestBuilder}
                            teamName={club.name}
                            size="sm"
                          />
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-[#F8FAFC] truncate">
                              {club.name}
                            </p>
                            <p className="text-[11px] text-[#94A3B8] truncate">{club.city}</p>
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={creatingInviteTeamId === club.id}
                          onClick={() => handleGenerateChampInvite(selectedChamp, club)}
                          className="min-h-[34px] px-2.5 rounded-lg bg-[#F5B700] text-[#0B0E14] text-xs font-bold hover:bg-[#D9A300] shrink-0 disabled:opacity-60 transition-colors"
                        >
                          {creatingInviteTeamId === club.id ? 'Gerando...' : 'Gerar Convite'}
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            );
          }

          return (
            <section className="rounded-2xl bg-[#151B26] border border-[#232B3A] p-5 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-lg font-bold text-[#F8FAFC]">
                    Convidar / Inserir Times no Campeonato
                  </h2>
                  <p className="text-xs text-[#94A3B8]">
                    Preencha as {remaining} vagas restantes com clubes fictícios ou cadastrados para testar o formato.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={busyAction}
                    onClick={() => handleFillWithFictionalTeams(selectedChamp)}
                    className="min-h-[40px] px-4 rounded-xl bg-[#F5B700] text-[#0B0E14] text-xs font-bold hover:bg-[#D9A300] disabled:opacity-50 flex items-center gap-1.5 whitespace-nowrap transition-colors"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    Gerar e Inserir Times Fictícios (+{remaining})
                  </button>
                  {availableClubs.length > 0 && (
                    <button
                      type="button"
                      disabled={busyAction}
                      onClick={() =>
                        handleEnrollRegisteredClubs(
                          selectedChamp,
                          availableClubs.map((c) => c.id)
                        )
                      }
                      className="min-h-[40px] px-4 rounded-xl bg-[#0B0E14] border border-[#F5B700]/45 text-xs font-semibold text-[#F5B700] hover:bg-[#F5B700]/10 disabled:opacity-50 whitespace-nowrap transition-colors"
                    >
                      Completar com Existentes ({Math.min(remaining, availableClubs.length)})
                    </button>
                  )}
                </div>
              </div>

              {availableClubs.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {availableClubs.slice(0, 48).map((club) => (
                    <div
                      key={club.id}
                      className="rounded-xl bg-[#0B0E14] border border-[#232B3A] p-3 flex items-center justify-between gap-2.5"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <CrestAvatar
                          crestType={club.crestType}
                          crestImageUrl={club.crestImageUrl}
                          crestBuilder={club.crestBuilder}
                          teamName={club.name}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-[#F8FAFC] truncate">
                            {club.name}
                          </p>
                          <p className="text-[11px] text-[#94A3B8] truncate">
                            {club.city}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={busyAction}
                        onClick={() =>
                          handleEnrollRegisteredClubs(selectedChamp, [club.id])
                        }
                        className="min-h-[34px] px-2.5 rounded-lg bg-[#F5B700] text-[#0B0E14] text-xs font-bold hover:bg-[#D9A300] shrink-0 transition-colors"
                      >
                        + Inscrever
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>
          );
        })()}

        {/* Compact Filter Bar: Busca por time + Só meu time (ideal para 35+ times) */}
        {(selectedChamp.teamIds.length > 0 || matches.length > 0) && (
          <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 rounded-2xl bg-[#151B26] border border-[#232B3A] p-3">
            <div className="relative flex-1 min-w-0">
              <Search className="w-4 h-4 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={teamSearchQuery}
                onChange={(e) => setTeamSearchQuery(e.target.value)}
                placeholder="Buscar time na tabela e nos jogos..."
                className="w-full min-h-[40px] pl-9 pr-8 rounded-xl bg-[#0B0E14] border border-[#232B3A] text-xs sm:text-sm text-[#F8FAFC] placeholder:text-[#94A3B8]/65 focus:outline-none focus:border-[#F5B700] transition-colors"
              />
              {teamSearchQuery && (
                <button
                  type="button"
                  onClick={() => setTeamSearchQuery('')}
                  aria-label="Limpar busca de time"
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-[#94A3B8] hover:text-[#F8FAFC] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            {myTeam && isEnrolled && (
              <button
                type="button"
                onClick={() => setOnlyMyTeam((prev) => !prev)}
                className={`min-h-[40px] px-4 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  onlyMyTeam
                    ? 'bg-[#10B981] border-[#10B981] text-[#0B0E14]'
                    : 'bg-[#0B0E14] border-[#10B981]/45 text-[#10B981] hover:bg-[#10B981]/10'
                }`}
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                {onlyMyTeam ? 'Só meu time (ativo)' : 'Só meu time'}
              </button>
            )}
            {isTeamFilterActive && (
              <button
                type="button"
                onClick={() => {
                  setTeamSearchQuery('');
                  setOnlyMyTeam(false);
                }}
                className="min-h-[40px] px-3 rounded-xl bg-[#0B0E14] border border-[#232B3A] text-xs font-semibold text-[#94A3B8] hover:text-[#F8FAFC] whitespace-nowrap shrink-0 transition-colors cursor-pointer"
              >
                Limpar filtro
              </button>
            )}
          </div>
        )}

        {/* Formato LIGA -> Tabela de Classificação (Pontos Corridos) | Formato MATA-MATA -> Chaveamento Eliminatório */}
        {selectedChamp.format === 'league' ? (
          <>
            {podiumRows.length >= 2 && (
              <section className="rounded-2xl bg-[var(--app-surface)] border border-[#F5B700]/40 p-4 sm:p-5 space-y-3.5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#F5B700]">
                      Pódio Final
                    </p>
                    <h2 className="font-display text-xl font-bold text-[var(--app-text)]">
                      Campeonato encerrado
                    </h2>
                  </div>
                  <Trophy className="w-6 h-6 text-[#F5B700] shrink-0" />
                </div>
                <div className="grid grid-cols-3 gap-2 sm:gap-3 items-end pt-2">
                  {[
                    { row: podiumRows[1], place: 2, height: 'min-h-[118px]', accent: 'text-[#CBD5E1]', ring: 'border-[#94A3B8]/50', bar: 'bg-[#94A3B8]/25' },
                    { row: podiumRows[0], place: 1, height: 'min-h-[142px]', accent: 'text-[#F5B700]', ring: 'border-[#F5B700]', bar: 'bg-[#F5B700]/20' },
                    { row: podiumRows[2], place: 3, height: 'min-h-[104px]', accent: 'text-[#D97706]', ring: 'border-[#D97706]/55', bar: 'bg-[#D97706]/20' },
                  ]
                    .filter((slot) => Boolean(slot.row))
                    .map(({ row, place, height, accent, ring, bar }) => {
                      const club = teamsMap[row.teamId];
                      return (
                        <div
                          key={row.teamId}
                          className={`rounded-xl border ${ring} ${bar} ${height} px-2 py-3 flex flex-col items-center justify-end text-center gap-1.5`}
                        >
                          <span className={`font-mono text-xs font-extrabold ${accent}`}>
                            {place}º Lugar
                          </span>
                          {club && (
                            <CrestAvatar
                              crestType={club.crestType}
                              crestImageUrl={club.crestImageUrl}
                              crestBuilder={club.crestBuilder}
                              teamName={club.name}
                              size={place === 1 ? 'md' : 'sm'}
                            />
                          )}
                          <p className="text-xs font-bold text-[var(--app-text)] line-clamp-2 leading-tight">
                            {row.teamName}
                          </p>
                          <p className="font-mono text-[10.5px] font-semibold text-[var(--app-muted)] tabular-nums">
                            {row.points} pts · SG {row.goalDiff > 0 ? `+${row.goalDiff}` : row.goalDiff}
                          </p>
                        </div>
                      );
                    })}
                </div>
              </section>
            )}

            <section className="rounded-2xl bg-[var(--app-surface)] border border-[var(--app-border)] p-4 sm:p-5 space-y-4 overflow-x-auto">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <h2 className="font-display text-xl font-bold text-[var(--app-text)]">Classificação (Pontos Corridos)</h2>
                <p className="text-[11px] text-[var(--app-muted)]">
                  {isTeamFilterActive
                    ? `Exibindo ${filteredRankedStandings.length} de ${rankedStandings.length} clubes (posição real mantida)`
                    : rankedStandings.length >= 6
                    ? 'Faixa dourada: liderança · Faixa verde: G4 · Arraste para ver últimos 5 jogos.'
                    : 'Clubes sem alcance matemático ao líder são marcados como eliminados do título.'}
                </p>
              </div>
              {loadingMatches ? (
                <StandingsSkeleton rows={Math.min(8, Math.max(4, selectedChamp.teamIds.length || 5))} />
              ) : (
              <table className="w-full text-left border-collapse min-w-[640px]">
                <thead>
                  <tr className="border-b border-[var(--app-border)] text-[11px] text-[var(--app-muted)]">
                    <th className="py-2 pl-2 pr-2">#</th>
                    <th className="py-2 pr-4 sticky left-0 z-10 bg-[var(--app-surface)]">Clube</th>
                    <th className="py-2 px-2 text-right font-mono">PTS</th>
                    <th className="py-2 px-2 text-right font-mono">J</th>
                    <th className="py-2 px-2 text-right font-mono">V</th>
                    <th className="py-2 px-2 text-right font-mono">E</th>
                    <th className="py-2 px-2 text-right font-mono">D</th>
                    <th className="py-2 px-2 text-right font-mono">SG</th>
                    <th className="py-2 px-2 text-center">Últ. 5</th>
                    <th className="py-2 pl-3 text-right">Situação</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredRankedStandings.length === 0 ? (
                    <tr>
                      <td colSpan={10} className="py-6 text-center text-xs text-[var(--app-muted)]">
                        Nenhum clube encontrado para o filtro atual.
                      </td>
                    </tr>
                  ) : (
                  filteredRankedStandings.map(({ row, rank }) => {
                    const idx = rank - 1;
                    const t = teamsMap[row.teamId];
                    const isMine = myTeam ? row.teamId === myTeam.id : false;
                    const maxPossible =
                      row.points + Math.max(0, totalLeagueGamesEach - row.played) * 3;
                    const isMathematicallyOut =
                      selectedChamp.status === 'finished'
                        ? idx > 0
                        : row.played > 0 && maxPossible < leagueLeaderPoints;
                    const isChampion = selectedChamp.status === 'finished' && idx === 0;
                    const isLeader =
                      selectedChamp.status !== 'finished' && idx === 0 && row.played > 0;
                    const isTopFour =
                      rankedStandings.length >= 6 && idx > 0 && idx < 4 && row.played > 0;
                    const formDots = teamFormMap[row.teamId] || [];
                    const zoneBorder = isChampion || isLeader
                      ? 'border-l-[3px] border-l-[#F5B700]'
                      : isTopFour
                      ? 'border-l-[3px] border-l-[#10B981]'
                      : 'border-l-[3px] border-l-transparent';

                    return (
                      <tr
                        key={row.teamId}
                        className={`border-b border-[var(--app-border)]/60 last:border-b-0 ${
                          isMine
                            ? 'bg-[#10B981]/10'
                            : isMathematicallyOut
                            ? 'opacity-75'
                            : 'hover:bg-[var(--app-surface-hover)]/45'
                        } transition-colors`}
                      >
                        <td className={`py-3 pl-2 pr-2 font-mono text-xs tabular-nums text-[var(--app-muted)] ${zoneBorder}`}>
                          {idx + 1}
                        </td>
                        <td
                          className={`py-3 pr-4 sticky left-0 z-10 ${
                            isMine ? 'bg-[#10B981]/10 backdrop-blur-sm' : 'bg-[var(--app-surface)]'
                          }`}
                        >
                          <div className="flex items-center gap-2.5">
                            {t && (
                              <CrestAvatar
                                crestType={t.crestType}
                                crestImageUrl={t.crestImageUrl}
                                crestBuilder={t.crestBuilder}
                                teamName={t.name}
                                size="sm"
                              />
                            )}
                            <span className="text-sm font-semibold text-[var(--app-text)] truncate max-w-[148px] sm:max-w-[180px]">
                              {row.teamName}
                            </span>
                          </div>
                        </td>
                        <td className="py-3 px-2 text-right font-mono text-sm font-bold tabular-nums text-[#F5B700]">
                          {row.points}
                        </td>
                        <td className="py-3 px-2 text-right font-mono text-xs tabular-nums text-[var(--app-text)]">
                          {row.played}
                        </td>
                        <td className="py-3 px-2 text-right font-mono text-xs tabular-nums text-[#10B981]">
                          {row.wins}
                        </td>
                        <td className="py-3 px-2 text-right font-mono text-xs tabular-nums text-[var(--app-muted)]">
                          {row.draws}
                        </td>
                        <td className="py-3 px-2 text-right font-mono text-xs tabular-nums text-[#EF4444]">
                          {row.losses}
                        </td>
                        <td className="py-3 px-2 text-right font-mono text-xs tabular-nums text-[var(--app-text)]">
                          {row.goalDiff > 0 ? `+${row.goalDiff}` : row.goalDiff}
                        </td>
                        <td className="py-3 px-2">
                          <div className="flex items-center justify-center gap-1">
                            {formDots.length === 0 ? (
                              <span className="text-[11px] text-[var(--app-muted)]">—</span>
                            ) : (
                              formDots.map((r, fIdx) => (
                                <span
                                  key={fIdx}
                                  title={r === 'V' ? 'Vitória' : r === 'E' ? 'Empate' : 'Derrota'}
                                  className={`w-[18px] h-[18px] rounded text-[9.5px] font-extrabold flex items-center justify-center ${
                                    r === 'V'
                                      ? 'bg-[#10B981]/20 text-[#10B981]'
                                      : r === 'E'
                                      ? 'bg-[var(--app-surface-hover)] text-[var(--app-muted)]'
                                      : 'bg-[#EF4444]/20 text-[#EF4444]'
                                  }`}
                                >
                                  {r}
                                </span>
                              ))
                            )}
                          </div>
                        </td>
                        <td className="py-3 pl-3 text-right">
                          <div className="inline-flex items-center justify-end gap-2">
                            {isChampion ? (
                              <span className="inline-block rounded-md px-2 py-0.5 text-[11px] font-bold bg-[#F5B700]/20 text-[#F5B700]">
                                Campeão
                              </span>
                            ) : isMathematicallyOut ? (
                              <span className="inline-block rounded-md px-2 py-0.5 text-[11px] font-bold bg-[#EF4444]/15 text-[#EF4444]">
                                Eliminado
                              </span>
                            ) : isLeader ? (
                              <span className="inline-block rounded-md px-2 py-0.5 text-[11px] font-bold bg-[#10B981]/20 text-[#10B981]">
                                Líder
                              </span>
                            ) : (
                              <span className="inline-block rounded-md px-2 py-0.5 text-[11px] font-medium bg-[var(--app-bg)] border border-[var(--app-border)] text-[var(--app-muted)]">
                                Na disputa
                              </span>
                            )}
                            {canDeleteChamp &&
                              selectedChamp.status === 'open' &&
                              matches.length === 0 && (
                                <button
                                  type="button"
                                  title={`Excluir ${row.teamName}`}
                                  aria-label={`Excluir ${row.teamName}`}
                                  onClick={() =>
                                    setRemoveTeamTarget({
                                      teamId: row.teamId,
                                      teamName: row.teamName,
                                    })
                                  }
                                  className="min-h-[30px] px-2 rounded-lg bg-[#EF4444]/12 border border-[#EF4444]/35 text-[11px] font-bold text-[#EF4444] hover:bg-[#EF4444]/20 inline-flex items-center gap-1 cursor-pointer transition-colors"
                                >
                                  <Trash2 className="w-3 h-3" />
                                  Excluir
                                </button>
                              )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                  )}
                </tbody>
              </table>
              )}
            </section>

            <section className="rounded-2xl bg-[#151B26] border border-[#232B3A] p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-xl font-bold text-[#F8FAFC]">Tabela de Jogos</h2>
                  <p className="text-xs text-[#94A3B8]">
                    Esquerda: <strong className="text-[#F5B700]">Mandante (2 coletes obrigatórios)</strong> · Direita: <strong className="text-[#F8FAFC]">Visitante (1 colete)</strong> · Rotatividade automática e intervalo de aquecimento entre jogos ({MODALITY_RULES[selectedChamp.modality].warmupBufferMinutes} min).
                  </p>
                </div>
                {hasEditAccess &&
                  selectedChamp.status !== 'finished' &&
                  matches.length > 0 && (
                    <button
                      type="button"
                      onClick={openHolidayRescheduleModal}
                      className="min-h-[40px] px-3.5 rounded-xl bg-[#0B0E14] border border-[#F5B700]/45 text-xs font-bold text-[#F5B700] hover:bg-[#F5B700]/10 flex items-center gap-1.5 whitespace-nowrap self-start sm:self-auto transition-colors"
                    >
                      <CalendarClock className="w-4 h-4" />
                      Feriado / Reagendar Data
                    </button>
                  )}
              </div>

              {loadingMatches ? (
                <MatchListSkeleton count={4} />
              ) : matches.length === 0 ? (
                <p className="text-sm text-[#94A3B8] py-2">
                  {hasEditAccess
                    ? 'Aguarde pelo menos 2 times inscritos e toque em "Gerar Tabela e Iniciar" para criar os confrontos de Liga automaticamente.'
                    : 'A tabela de confrontos será gerada pelo organizador assim que os times fecharem inscrição.'}
                </p>
              ) : (() => {
                const baseRoundMatches =
                  isTeamFilterActive || leagueRoundFilter === 'all'
                    ? matches
                    : matches.filter((m) => m.round === leagueRoundFilter);
                const filteredLeagueMatches = isTeamFilterActive
                  ? baseRoundMatches.filter(matchPassesTeamFilter)
                  : baseRoundMatches;
                const usePagination = !isTeamFilterActive && leagueRoundFilter === 'all';
                const visibleLeagueMatches = usePagination
                  ? filteredLeagueMatches.slice(0, leagueMatchVisibleLimit)
                  : filteredLeagueMatches;
                const activeRoundIdx =
                  typeof leagueRoundFilter === 'number'
                    ? leagueRounds.indexOf(leagueRoundFilter)
                    : -1;
                const hasMoreMatches =
                  usePagination &&
                  filteredLeagueMatches.length > visibleLeagueMatches.length;

                return (
                <div className="space-y-3">
                  {!isTeamFilterActive && leagueRounds.length > 1 && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#0B0E14] border border-[#232B3A] p-2.5">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <button
                          type="button"
                          disabled={leagueRoundFilter === 'all' || activeRoundIdx <= 0}
                          onClick={() => {
                            if (activeRoundIdx > 0) {
                              setLeagueRoundFilter(leagueRounds[activeRoundIdx - 1]);
                            }
                          }}
                          className="min-h-[36px] px-2.5 rounded-lg bg-[#151B26] border border-[#232B3A] text-xs font-bold text-[#F8FAFC] disabled:opacity-40 hover:border-[#F5B700]/50"
                        >
                          ←
                        </button>
                        <select
                          value={leagueRoundFilter === 'all' ? 'all' : String(leagueRoundFilter)}
                          onChange={(e) => {
                            const v = e.target.value;
                            setLeagueRoundFilter(v === 'all' ? 'all' : Number(v));
                            setLeagueMatchVisibleLimit(36);
                          }}
                          className="min-h-[36px] px-2.5 rounded-lg bg-[#151B26] border border-[#232B3A] text-xs font-semibold text-[#F8FAFC] focus:outline-none focus:border-[#F5B700]"
                        >
                          {leagueRounds.map((r) => (
                            <option key={r} value={String(r)}>
                              Rodada {r} ({matches.filter((m) => m.round === r).length} jogos)
                            </option>
                          ))}
                          <option value="all">Todas as rodadas ({matches.length} jogos)</option>
                        </select>
                        <button
                          type="button"
                          disabled={
                            leagueRoundFilter === 'all' ||
                            activeRoundIdx === -1 ||
                            activeRoundIdx >= leagueRounds.length - 1
                          }
                          onClick={() => {
                            if (activeRoundIdx >= 0 && activeRoundIdx < leagueRounds.length - 1) {
                              setLeagueRoundFilter(leagueRounds[activeRoundIdx + 1]);
                            }
                          }}
                          className="min-h-[36px] px-2.5 rounded-lg bg-[#151B26] border border-[#232B3A] text-xs font-bold text-[#F8FAFC] disabled:opacity-40 hover:border-[#F5B700]/50"
                        >
                          →
                        </button>
                      </div>
                      <span className="text-[11px] font-mono tabular-nums text-[#94A3B8] px-1">
                        Exibindo {visibleLeagueMatches.length} de {filteredLeagueMatches.length} jogos
                      </span>
                    </div>
                  )}
                  <div className="space-y-2.5">
                  {visibleLeagueMatches.length === 0 ? (
                    <div className="rounded-xl bg-[#0B0E14] border border-[#232B3A] p-6 text-center space-y-2">
                      <p className="text-sm font-semibold text-[#F8FAFC]">
                        Nenhum jogo agendado para esta rodada ainda
                      </p>
                      <p className="text-xs text-[#94A3B8]">
                        {isTeamFilterActive
                          ? 'Limpe o filtro de time ou busque por outra equipe para ver os confrontos.'
                          : 'Troque de rodada acima ou visualize todas as partidas do campeonato.'}
                      </p>
                      {!isTeamFilterActive && leagueRoundFilter !== 'all' && (
                        <button
                          type="button"
                          onClick={() => setLeagueRoundFilter('all')}
                          className="min-h-[40px] px-4 rounded-xl bg-[#151B26] border border-[#232B3A] text-xs font-semibold text-[#F5B700] hover:border-[#F5B700]/50 cursor-pointer"
                        >
                          Ver todas as rodadas
                        </button>
                      )}
                    </div>
                  ) : visibleLeagueMatches.map((m) => {
                    const isObsOpen = openObsMatchId === m.id;
                    const hasObs = Boolean(m.observation && m.observation.trim().length > 0);
                    return (
                      <div
                        key={m.id}
                        className="rounded-xl bg-[#0B0E14] border border-[#232B3A] p-4 space-y-3"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div className="space-y-1.5 flex-1 min-w-0">
                            <p className="text-[11px] text-[#94A3B8] tabular-nums">
                              <span className="font-semibold text-[#F5B700]">
                                Rodada {m.round}
                              </span>{' '}
                              · <strong className="text-[#F8FAFC]">{m.scheduledDay}</strong> às{' '}
                              <strong className="font-mono tabular-nums text-[#10B981]">
                                {m.scheduledTime}
                              </strong>{' '}
                              ·{' '}
                              <span className="text-[#94A3B8]">{m.location}</span>
                            </p>
                            <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2.5 sm:gap-3">
                              <div className="min-w-0">
                                <p className="font-semibold text-sm text-[#F8FAFC] truncate">
                                  {m.homeTeamName}
                                </p>
                                <p className="text-[10px] font-medium text-[#F5B700] truncate">
                                  Mandante · 2 coletes
                                </p>
                              </div>
                              <span className="font-mono text-sm font-bold tabular-nums px-2 py-0.5 rounded bg-[#151B26] text-[#10B981] shrink-0">
                                {m.status === 'finished' ? `${m.homeScore} x ${m.awayScore}` : 'vs'}
                              </span>
                              <div className="min-w-0 text-right">
                                <p className="font-semibold text-sm text-[#F8FAFC] truncate">
                                  {m.awayTeamName}
                                </p>
                                <p className="text-[10px] text-[#94A3B8] truncate">
                                  Visitante · 1 colete
                                </p>
                              </div>
                            </div>
                            {(m.status === 'finished' && (m.decidedByPenalties || m.woAbsentTeamId)) && (
                              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                                {m.decidedByPenalties && (
                                  <span className="rounded px-1.5 py-0.5 text-[10px] font-bold bg-[#F5B700]/15 text-[#F5B700] font-mono tabular-nums shrink-0">
                                    Pênaltis: {m.homePenalties ?? 0} x {m.awayPenalties ?? 0}
                                  </span>
                                )}
                                {m.woAbsentTeamId && (
                                  <span className="rounded px-1.5 py-0.5 text-[10px] font-bold bg-[#F5B700]/15 text-[#F5B700] shrink-0">
                                    W.O. · Ausência:{' '}
                                    {m.woAbsentTeamId === m.homeTeamId ? m.homeTeamName : m.awayTeamName}
                                  </span>
                                )}
                              </div>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() =>
                                setArtMatch({
                                  match: m,
                                  roundLabel: `Rodada ${m.round}`,
                                })
                              }
                              className="min-h-[40px] px-3 rounded-xl bg-[#151B26] border border-[#F5B700]/40 text-xs font-semibold text-[#F5B700] hover:bg-[#F5B700]/10 flex items-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer"
                            >
                              <ImageIcon className="w-3.5 h-3.5" />
                              Arte
                            </button>

                            {(hasEditAccess || hasObs) && (
                              <button
                                type="button"
                                onClick={() => {
                                  if (isObsOpen) {
                                    setOpenObsMatchId(null);
                                  } else {
                                    setOpenObsMatchId(m.id);
                                    setObsDraft(m.observation || '');
                                  }
                                }}
                                className={`min-h-[44px] px-3 rounded-xl border text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer ${
                                  isObsOpen
                                    ? 'bg-[#F5B700]/15 border-[#F5B700] text-[#F5B700]'
                                    : hasObs
                                    ? 'bg-[#151B26] border-[#F5B700]/45 text-[#F5B700]'
                                    : 'bg-[#151B26] border-[#232B3A] text-[#94A3B8] hover:text-[#F8FAFC]'
                                }`}
                              >
                                <FileText className="w-3.5 h-3.5" />
                                {hasEditAccess
                                  ? hasObs
                                    ? 'Observação (Salva)'
                                    : 'Observação'
                                  : 'Ver observação'}
                              </button>
                            )}

                            {hasEditAccess && selectedChamp.status !== 'finished' && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => openMatchScheduleModal(m)}
                                  className="min-h-[40px] px-3 rounded-xl bg-[#151B26] border border-[#232B3A] text-xs font-semibold text-[#F8FAFC] hover:border-[#F5B700]/60 hover:text-[#F5B700] flex items-center gap-1.5 whitespace-nowrap transition-colors"
                                >
                                  <CalendarClock className="w-3.5 h-3.5" />
                                  Data / Horário
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openScoreModal(m)}
                                  className="min-h-[40px] px-4 rounded-xl bg-[#F5B700] text-[#0B0E14] text-xs font-bold hover:bg-[#D9A300] whitespace-nowrap transition-colors"
                                >
                                  {m.status === 'finished' ? 'Alterar Placar / W.O.' : 'Lançar Placar / W.O.'}
                                </button>
                              </>
                            )}
                          </div>
                        </div>

                        {isObsOpen && (
                          <div className="pt-3 border-t border-[#232B3A] space-y-2.5">
                            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#F5B700]">
                              Observação da Partida / Equipe de Arbitragem
                            </p>
                            {hasEditAccess ? (
                              <>
                                <textarea
                                  rows={2}
                                  maxLength={LIMITS.MATCH_OBS_MAX}
                                  value={obsDraft}
                                  onChange={(e) => setObsDraft(e.target.value)}
                                  placeholder="Registre cartões, atrasos, ocorrências ou recados para a equipe de arbitragem..."
                                  className="w-full p-3 rounded-xl bg-[#151B26] border border-[#232B3A] text-xs text-[#F8FAFC] focus:outline-none focus:border-[#F5B700] resize-none"
                                />
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-[11px] text-[#94A3B8] font-mono">
                                    {obsDraft.length}/{LIMITS.MATCH_OBS_MAX}
                                  </span>
                                  <button
                                    type="button"
                                    disabled={savingObs}
                                    onClick={() => handleSaveMatchObservation(m)}
                                    className="min-h-[38px] px-4 rounded-lg bg-[#F5B700] text-[#0B0E14] text-xs font-bold hover:bg-[#D9A300] disabled:opacity-50 transition-colors"
                                  >
                                    {savingObs ? 'Salvando...' : 'Salvar Observação'}
                                  </button>
                                </div>
                              </>
                            ) : (
                              <p className="text-xs text-[#94A3B8] bg-[#151B26] rounded-xl p-3 border border-[#232B3A]">
                                {m.observation && m.observation.trim().length > 0
                                  ? m.observation
                                  : 'Nenhuma observação registrada para a equipe de arbitragem neste jogo.'}
                              </p>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                  </div>
                  {hasMoreMatches && (
                    <div className="flex justify-center pt-1">
                      <button
                        type="button"
                        onClick={() => setLeagueMatchVisibleLimit((prev) => prev + 36)}
                        className="min-h-[40px] px-4 rounded-xl bg-[#0B0E14] border border-[#F5B700]/45 text-xs font-bold text-[#F5B700] hover:bg-[#F5B700]/10 transition-colors"
                      >
                        Mostrar mais (+{Math.min(36, filteredLeagueMatches.length - visibleLeagueMatches.length)} jogos)
                      </button>
                    </div>
                  )}
                </div>
                );
              })()}
            </section>
          </>
        ) : (
          <section className="rounded-2xl bg-[#151B26] border border-[#232B3A] p-5 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-xl font-bold text-[#F8FAFC]">Chaveamento Mata-Mata</h2>
                <p className="text-xs text-[#94A3B8]">
                  Mandante (esq.): <strong className="text-[#F5B700]">2 coletes obrigatórios</strong> · Visitante (dir.): <strong className="text-[#F8FAFC]">1 colete</strong> · Intervalo de {MODALITY_RULES[selectedChamp.modality].warmupBufferMinutes} min para entrada e aquecimento.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {hasEditAccess &&
                  selectedChamp.status !== 'finished' &&
                  matches.length > 0 && (
                    <button
                      type="button"
                      onClick={openHolidayRescheduleModal}
                      className="min-h-[38px] px-3 rounded-xl bg-[#0B0E14] border border-[#F5B700]/45 text-xs font-bold text-[#F5B700] hover:bg-[#F5B700]/10 flex items-center gap-1.5 whitespace-nowrap transition-colors"
                    >
                      <CalendarClock className="w-3.5 h-3.5" />
                      Feriado / Reagendar Data
                    </button>
                  )}
                <span className="font-mono tabular-nums text-xs text-[#F5B700] shrink-0">
                  {survivingTeamIds.length} vivos · {eliminatedTeamIds.size} eliminados
                </span>
              </div>
            </div>

            {loadingMatches ? (
              <BracketSkeleton />
            ) : matches.length === 0 ? (
              <div className="space-y-3">
                <p className="text-sm text-[#94A3B8]">
                  {hasEditAccess
                    ? 'Aguarde pelo menos 2 times inscritos e toque em "Gerar Tabela e Iniciar" para montar a chave eliminatória.'
                    : 'O chaveamento será gerado pelo organizador assim que as inscrições forem fechadas.'}
                </p>
                {selectedChamp.teamIds.length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {selectedChamp.teamIds.map((tid, idx) => {
                      const club = teamsMap[tid];
                      const clubName = club?.name || 'Clube';
                      return (
                        <div
                          key={tid}
                          className="rounded-xl bg-[#0B0E14] border border-[#232B3A] px-3 py-2.5 flex items-center justify-between gap-2.5"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span className="font-mono text-xs text-[#94A3B8] w-5 shrink-0">{idx + 1}.</span>
                            {club && (
                              <CrestAvatar
                                crestType={club.crestType}
                                crestImageUrl={club.crestImageUrl}
                                crestBuilder={club.crestBuilder}
                                teamName={club.name}
                                size="sm"
                              />
                            )}
                            <span className="text-xs font-semibold text-[#F8FAFC] truncate">
                              {clubName}
                            </span>
                          </div>
                          {canDeleteChamp && selectedChamp.status === 'open' && (
                            <button
                              type="button"
                              title={`Excluir ${clubName}`}
                              aria-label={`Excluir ${clubName}`}
                              onClick={() =>
                                setRemoveTeamTarget({
                                  teamId: tid,
                                  teamName: clubName,
                                })
                              }
                              className="min-h-[32px] px-2.5 rounded-lg bg-[#EF4444]/12 border border-[#EF4444]/35 text-[11px] font-bold text-[#EF4444] hover:bg-[#EF4444]/20 inline-flex items-center gap-1 shrink-0 cursor-pointer transition-colors"
                            >
                              <Trash2 className="w-3 h-3" />
                              Excluir
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            ) : (
              (() => {
                const rounds = Array.from(new Set(matches.map((m) => m.round))).sort(
                  (a, b) => a - b
                );
                const lastRound = rounds[rounds.length - 1];
                const lastRoundMatches = matches.filter((m) => m.round === lastRound);
                const finalOutcome =
                  lastRoundMatches.length === 1
                    ? getMatchOutcome(lastRoundMatches[0])
                    : null;
                const finalWinner =
                  selectedChamp.status === 'finished' &&
                  finalOutcome?.winnerTeamId
                    ? finalOutcome.winnerTeamId === lastRoundMatches[0].homeTeamId
                      ? lastRoundMatches[0].homeTeamName
                      : lastRoundMatches[0].awayTeamName
                    : null;

                return (
                  <div className="space-y-5">
                    {finalWinner && (
                      <div className="rounded-xl bg-[#0B0E14] border border-[#F5B700]/45 p-4 flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <Trophy className="w-6 h-6 text-[#F5B700] shrink-0" />
                          <div className="min-w-0">
                            <p className="text-[11px] font-bold uppercase tracking-wider text-[#10B981]">
                              Campeão do Mata-Mata
                              {finalOutcome?.isPenalties ? ' (Nos Pênaltis)' : ''}
                            </p>
                            <p className="font-display text-2xl font-bold text-[#F8FAFC] truncate">
                              {finalWinner}
                            </p>
                          </div>
                        </div>
                      </div>
                    )}

                    {rounds.map((roundNum) => {
                      const allRoundMatches = matches.filter((m) => m.round === roundNum);
                      const roundMatches = isTeamFilterActive
                        ? allRoundMatches.filter(matchPassesTeamFilter)
                        : allRoundMatches;
                      if (isTeamFilterActive && roundMatches.length === 0) return null;
                      const phaseName = getKnockoutPhaseLabel(allRoundMatches.length, roundNum);
                      const hasFinishedLaterRound = matches.some(
                        (other) => other.round > roundNum && other.status === 'finished'
                      );
                      return (
                        <div key={roundNum} className="space-y-2.5">
                          <div className="flex items-center justify-between border-b border-[#232B3A] pb-1.5">
                            <h3 className="font-display text-lg font-bold text-[#F5B700]">
                              {phaseName}
                            </h3>
                            <span className="text-[11px] font-mono text-[#94A3B8]">
                              {roundMatches.length}{' '}
                              {roundMatches.length === 1 ? 'confronto' : 'confrontos'}
                            </span>
                          </div>

                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                            {roundMatches.map((m) => {
                              const outcome = getMatchOutcome(m);
                              const homeWon = outcome.homeWon;
                              const awayWon = outcome.awayWon;
                              const canAlterMatch =
                                hasEditAccess &&
                                selectedChamp.status !== 'finished' &&
                                (m.status === 'scheduled' || !hasFinishedLaterRound);
                              const isObsOpen = openObsMatchId === m.id;
                              const hasObs = Boolean(
                                m.observation && m.observation.trim().length > 0
                              );

                              return (
                                <div
                                  key={m.id}
                                  className="rounded-xl bg-[#0B0E14] border border-[#232B3A] p-3.5 space-y-2.5"
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <p className="text-[11px] text-[#94A3B8] tabular-nums truncate">
                                      <strong className="text-[#F8FAFC]">{m.scheduledDay}</strong> às{' '}
                                      <strong className="font-mono tabular-nums text-[#10B981]">
                                        {m.scheduledTime}
                                      </strong>{' '}
                                      · <span className="text-[#94A3B8]">{m.location}</span>
                                    </p>
                                    {m.status === 'finished' && m.woAbsentTeamId && (
                                      <span className="rounded px-1.5 py-0.5 text-[11px] font-bold bg-[#F5B700]/15 text-[#F5B700] shrink-0">
                                        W.O.
                                      </span>
                                    )}
                                    {m.status === 'finished' && m.decidedByPenalties && (
                                      <span className="rounded px-1.5 py-0.5 text-[11px] font-bold bg-[#F5B700]/15 text-[#F5B700] font-mono tabular-nums shrink-0">
                                        Pên. {m.homePenalties ?? 0}x{m.awayPenalties ?? 0}
                                      </span>
                                    )}
                                  </div>

                                  <div className="space-y-1.5">
                                    <div
                                      className={`flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 ${
                                        homeWon
                                          ? 'bg-[#10B981]/15 text-[#F8FAFC]'
                                          : awayWon
                                          ? 'bg-[#151B26]/50 text-[#94A3B8]'
                                          : 'bg-[#151B26] text-[#F8FAFC]'
                                      }`}
                                    >
                                      <div className="flex items-center gap-2 min-w-0">
                                        <div className="min-w-0">
                                          <span
                                            className={`block text-xs font-semibold truncate ${
                                              awayWon ? 'line-through' : ''
                                            }`}
                                          >
                                            {m.homeTeamName}
                                          </span>
                                          <span className="block text-[11px] text-[#F5B700]">
                                            Mandante · 2 coletes
                                          </span>
                                        </div>
                                        {homeWon && (
                                          <span className="rounded px-1.5 py-0.5 text-[11px] font-bold bg-[#10B981]/20 text-[#10B981] shrink-0">
                                            {phaseName === 'Final'
                                              ? m.decidedByPenalties
                                                ? 'Campeão (Pên.)'
                                                : 'Campeão'
                                              : m.decidedByPenalties
                                              ? 'Avançou (Pên.)'
                                              : 'Avançou'}
                                          </span>
                                        )}
                                        {awayWon && (
                                          <span className="rounded px-1.5 py-0.5 text-[11px] font-bold bg-[#EF4444]/15 text-[#EF4444] shrink-0">
                                            {m.woAbsentTeamId === m.homeTeamId
                                              ? 'Eliminado (W.O.)'
                                              : m.decidedByPenalties
                                              ? 'Eliminado (Pên.)'
                                              : 'Eliminado'}
                                          </span>
                                        )}
                                      </div>
                                      <span className="font-mono text-sm font-bold tabular-nums shrink-0">
                                        {m.status === 'finished' ? (
                                          m.decidedByPenalties ? (
                                            <>
                                              {m.homeScore}{' '}
                                              <span className="text-[11px] text-[#F5B700]">
                                                ({m.homePenalties ?? 0})
                                              </span>
                                            </>
                                          ) : (
                                            m.homeScore
                                          )
                                        ) : (
                                          '-'
                                        )}
                                      </span>
                                    </div>

                                    <div
                                      className={`flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 ${
                                        awayWon
                                          ? 'bg-[#10B981]/15 text-[#F8FAFC]'
                                          : homeWon
                                          ? 'bg-[#151B26]/50 text-[#94A3B8]'
                                          : 'bg-[#151B26] text-[#F8FAFC]'
                                      }`}
                                    >
                                      <div className="flex items-center gap-2 min-w-0">
                                        <div className="min-w-0">
                                          <span
                                            className={`block text-xs font-semibold truncate ${
                                              homeWon ? 'line-through' : ''
                                            }`}
                                          >
                                            {m.awayTeamName}
                                          </span>
                                          <span className="block text-[11px] text-[#94A3B8]">
                                            Visitante · 1 colete
                                          </span>
                                        </div>
                                        {awayWon && (
                                          <span className="rounded px-1.5 py-0.5 text-[11px] font-bold bg-[#10B981]/20 text-[#10B981] shrink-0">
                                            {phaseName === 'Final'
                                              ? m.decidedByPenalties
                                                ? 'Campeão (Pên.)'
                                                : 'Campeão'
                                              : m.decidedByPenalties
                                              ? 'Avançou (Pên.)'
                                              : 'Avançou'}
                                          </span>
                                        )}
                                        {homeWon && (
                                          <span className="rounded px-1.5 py-0.5 text-[11px] font-bold bg-[#EF4444]/15 text-[#EF4444] shrink-0">
                                            {m.woAbsentTeamId === m.awayTeamId
                                              ? 'Eliminado (W.O.)'
                                              : m.decidedByPenalties
                                              ? 'Eliminado (Pên.)'
                                              : 'Eliminado'}
                                          </span>
                                        )}
                                      </div>
                                      <span className="font-mono text-sm font-bold tabular-nums shrink-0">
                                        {m.status === 'finished' ? (
                                          m.decidedByPenalties ? (
                                            <>
                                              {m.awayScore}{' '}
                                              <span className="text-[11px] text-[#F5B700]">
                                                ({m.awayPenalties ?? 0})
                                              </span>
                                            </>
                                          ) : (
                                            m.awayScore
                                          )
                                        ) : (
                                          '-'
                                        )}
                                      </span>
                                    </div>
                                  </div>

                                  <div className="flex flex-wrap gap-2">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setArtMatch({
                                          match: m,
                                          roundLabel: phaseName,
                                        })
                                      }
                                      className="min-h-[38px] px-3 rounded-lg bg-[#151B26] border border-[#F5B700]/40 text-xs font-semibold text-[#F5B700] hover:bg-[#F5B700]/10 flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                                    >
                                      <ImageIcon className="w-3.5 h-3.5" />
                                      Arte
                                    </button>

                                    {(hasEditAccess || hasObs) && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          if (isObsOpen) {
                                            setOpenObsMatchId(null);
                                          } else {
                                            setOpenObsMatchId(m.id);
                                            setObsDraft(m.observation || '');
                                          }
                                        }}
                                        className={`min-h-[44px] px-3 rounded-lg border text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                                          isObsOpen
                                            ? 'bg-[#F5B700]/15 border-[#F5B700] text-[#F5B700]'
                                            : hasObs
                                            ? 'bg-[#151B26] border-[#F5B700]/45 text-[#F5B700]'
                                            : 'bg-[#151B26] border-[#232B3A] text-[#94A3B8] hover:text-[#F8FAFC]'
                                        }`}
                                      >
                                        <FileText className="w-3.5 h-3.5" />
                                        {hasEditAccess
                                          ? hasObs
                                            ? 'Observação (Salva)'
                                            : 'Observação'
                                          : 'Ver observação'}
                                      </button>
                                    )}

                                    {hasEditAccess && selectedChamp.status !== 'finished' && (
                                      <button
                                        type="button"
                                        onClick={() => openMatchScheduleModal(m)}
                                        className="min-h-[38px] px-3 rounded-lg bg-[#151B26] border border-[#232B3A] text-xs font-semibold text-[#F8FAFC] hover:border-[#F5B700]/60 hover:text-[#F5B700] flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors"
                                      >
                                        <CalendarClock className="w-3.5 h-3.5" />
                                        Data / Horário
                                      </button>
                                    )}

                                    {canAlterMatch && (
                                      <button
                                        type="button"
                                        onClick={() => openScoreModal(m)}
                                        className="flex-1 min-h-[38px] px-3 rounded-lg bg-[#F5B700] text-[#0B0E14] text-xs font-bold hover:bg-[#D9A300] transition-colors"
                                      >
                                        {m.status === 'finished' ? 'Alterar Placar / W.O.' : 'Lançar Placar / W.O.'}
                                      </button>
                                    )}
                                  </div>

                                  {isObsOpen && (
                                    <div className="pt-2.5 border-t border-[#232B3A] space-y-2">
                                      <p className="text-[10px] font-semibold uppercase tracking-wider text-[#F5B700]">
                                        Observação da Partida / Arbitragem
                                      </p>
                                      {hasEditAccess ? (
                                        <>
                                          <textarea
                                            rows={2}
                                            maxLength={LIMITS.MATCH_OBS_MAX}
                                            value={obsDraft}
                                            onChange={(e) => setObsDraft(e.target.value)}
                                            placeholder="Recado ou ocorrência para a equipe de arbitragem..."
                                            className="w-full p-2.5 rounded-lg bg-[#151B26] border border-[#232B3A] text-xs text-[#F8FAFC] focus:outline-none focus:border-[#F5B700] resize-none"
                                          />
                                          <div className="flex items-center justify-between gap-2">
                                            <span className="text-[10px] text-[#94A3B8] font-mono">
                                              {obsDraft.length}/{LIMITS.MATCH_OBS_MAX}
                                            </span>
                                            <button
                                              type="button"
                                              disabled={savingObs}
                                              onClick={() => handleSaveMatchObservation(m)}
                                              className="min-h-[34px] px-3 rounded-lg bg-[#F5B700] text-[#0B0E14] text-xs font-bold hover:bg-[#D9A300] disabled:opacity-50 transition-colors"
                                            >
                                              {savingObs ? 'Salvando...' : 'Salvar Observação'}
                                            </button>
                                          </div>
                                        </>
                                      ) : (
                                        <p className="text-xs text-[#94A3B8] bg-[#151B26] rounded-lg p-2.5 border border-[#232B3A]">
                                          {m.observation && m.observation.trim().length > 0
                                            ? m.observation
                                            : 'Nenhuma observação registrada para a equipe de arbitragem.'}
                                        </p>
                                      )}
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                );
              })()
            )}
          </section>
        )}

        {/* Score Modal (Normal + FIFA/IFAB Penalties or W.O.) */}
        {editingMatch && (() => {
          const isTiedRegular = scoreMode === 'normal' && scoreHome === scoreAway;
          const showPenaltiesSection =
            isTiedRegular && (selectedChamp.format === 'knockout' || penaltiesEnabled);
          const nextRoundNumber =
            penaltyEval.nextKicker === 'home'
              ? penaltyHomeSeq.length + 1
              : penaltyAwaySeq.length + 1;
          const activeKickerName =
            penaltyEval.nextKicker === 'home'
              ? editingMatch.homeTeamName
              : editingMatch.awayTeamName;
          const penaltyWinnerName =
            penaltyEval.winnerSide === 'home'
              ? editingMatch.homeTeamName
              : editingMatch.awayTeamName;

          return (
            <div className="fixed inset-0 z-50 bg-[#0B0E14]/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
              <form
                onSubmit={handleSaveScore}
                className="w-full max-w-lg max-h-[90dvh] overflow-y-auto scroll-touch rounded-t-3xl sm:rounded-2xl bg-[#151B26] border border-[#232B3A] p-5 sm:p-6 pb-sheet-safe space-y-5"
              >
                <div className="w-10 h-1.5 bg-[#232B3A] rounded-full mx-auto sm:hidden" />
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="font-display text-2xl font-bold text-[#F8FAFC] leading-tight">Placar Oficial</h3>
                    <p className="font-mono text-[11px] text-[#94A3B8] truncate tabular-nums">
                      ID da partida: {editingMatch.id}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingMatch(null);
                      setScoreError('');
                    }}
                    className="min-h-[44px] min-w-[44px] flex items-center justify-center text-[#94A3B8] hover:text-[#F8FAFC]"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-[#0B0E14] border border-[#232B3A]">
                  <button
                    type="button"
                    onClick={() => {
                      setScoreMode('normal');
                      setScoreError('');
                    }}
                    className={`min-h-[40px] rounded-lg text-xs font-bold transition-colors ${
                      scoreMode === 'normal'
                        ? 'bg-[#F5B700] text-[#0B0E14]'
                        : 'text-[#94A3B8] hover:text-[#F8FAFC]'
                    }`}
                  >
                    Placar Normal
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setScoreMode('wo');
                      if (!woAbsentTeamId) {
                        setWoAbsentTeamId(editingMatch.awayTeamId);
                      }
                      setScoreError('');
                    }}
                    className={`min-h-[40px] rounded-lg text-xs font-bold transition-colors ${
                      scoreMode === 'wo'
                        ? 'bg-[#F5B700] text-[#0B0E14]'
                        : 'text-[#94A3B8] hover:text-[#F8FAFC]'
                    }`}
                  >
                    Inserir W.O. (Ausência)
                  </button>
                </div>

                {scoreMode === 'normal' ? (
                  <div className="space-y-4">
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs text-[#94A3B8] mb-1.5 truncate">
                          {editingMatch.homeTeamName}
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={99}
                          value={scoreHome}
                          onChange={(e) => {
                            setScoreHome(Math.max(0, Math.min(99, parseInt(e.target.value, 10) || 0)));
                            setScoreError('');
                          }}
                          className="w-full min-h-[52px] text-center font-mono text-2xl font-bold rounded-xl bg-[#0B0E14] border border-[#232B3A] text-[#F8FAFC] focus:outline-none focus:border-[#F5B700]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-[#94A3B8] mb-1.5 truncate">
                          {editingMatch.awayTeamName}
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={99}
                          value={scoreAway}
                          onChange={(e) => {
                            setScoreAway(Math.max(0, Math.min(99, parseInt(e.target.value, 10) || 0)));
                            setScoreError('');
                          }}
                          className="w-full min-h-[52px] text-center font-mono text-2xl font-bold rounded-xl bg-[#0B0E14] border border-[#232B3A] text-[#F8FAFC] focus:outline-none focus:border-[#F5B700]"
                        />
                      </div>
                    </div>

                    {/* League optional shootout toggle when match ends in a draw */}
                    {isTiedRegular && selectedChamp.format === 'league' && (
                      <label className="flex items-center justify-between gap-3 rounded-xl bg-[#0B0E14] border border-[#232B3A] p-3.5 cursor-pointer select-none">
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-[#F8FAFC]">
                            Disputa de Penalidade Máxima?
                          </p>
                          <p className="text-[11px] text-[#94A3B8]">
                            Ative se este empate foi decidido nos pênaltis (critérios FIFA/IFAB).
                          </p>
                        </div>
                        <input
                          type="checkbox"
                          checked={penaltiesEnabled}
                          onChange={(e) => {
                            setPenaltiesEnabled(e.target.checked);
                            setScoreError('');
                          }}
                          className="w-5 h-5 rounded accent-[#F5B700] shrink-0"
                        />
                      </label>
                    )}

                    {/* Professional FIFA/IFAB Penalty Shootout Panel */}
                    {showPenaltiesSection && (
                      <div className="rounded-2xl bg-[#0B0E14] border border-[#F5B700]/45 p-4 space-y-4">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="text-xs font-bold uppercase tracking-wider text-[#F5B700]">
                              Penalidade Máxima · Regras Profissionais (FIFA/IFAB)
                            </p>
                            <p className="text-[11px] text-[#94A3B8] mt-0.5">
                              Série alternada de 5 cobranças, encerramento matemático imediato e morte súbita 1 a 1 após empate.
                            </p>
                          </div>
                        </div>

                        {/* Coin toss: who kicks first */}
                        <div className="space-y-1.5">
                          <p className="text-[11px] font-medium text-[#94A3B8]">
                            Sorteio (quem inicia as cobranças):
                          </p>
                          <div className="grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              onClick={() => handleResetPenalties('home')}
                              className={`min-h-[38px] px-2.5 rounded-lg text-xs font-semibold border truncate transition-colors ${
                                penaltyFirstSide === 'home'
                                  ? 'bg-[#F5B700] border-[#F5B700] text-[#0B0E14] font-bold'
                                  : 'bg-[#151B26] border-[#232B3A] text-[#94A3B8] hover:text-[#F8FAFC]'
                              }`}
                            >
                              1º {editingMatch.homeTeamName}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleResetPenalties('away')}
                              className={`min-h-[38px] px-2.5 rounded-lg text-xs font-semibold border truncate transition-colors ${
                                penaltyFirstSide === 'away'
                                  ? 'bg-[#F5B700] border-[#F5B700] text-[#0B0E14] font-bold'
                                  : 'bg-[#151B26] border-[#232B3A] text-[#94A3B8] hover:text-[#F8FAFC]'
                              }`}
                            >
                              1º {editingMatch.awayTeamName}
                            </button>
                          </div>
                        </div>

                        {/* Live Penalty Scoreboard */}
                        <div className="rounded-xl bg-[#151B26] border border-[#232B3A] p-3 flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-[#F8FAFC] truncate flex-1">
                            {editingMatch.homeTeamName}
                          </span>
                          <span className="font-mono text-lg font-bold tabular-nums text-[#F5B700] px-3 py-1 rounded-lg bg-[#0B0E14] border border-[#232B3A] shrink-0">
                            {penaltyEval.homeGoals} x {penaltyEval.awayGoals}
                          </span>
                          <span className="text-xs font-semibold text-[#F8FAFC] truncate flex-1 text-right">
                            {editingMatch.awayTeamName}
                          </span>
                        </div>

                        {/* Kick Grid (5 initial + sudden death rounds) */}
                        <div className="space-y-2">
                          <div className="flex items-center justify-between text-[11px] text-[#94A3B8]">
                            <span>{penaltyEval.statusText}</span>
                            <div className="flex items-center gap-2 shrink-0">
                              {penaltyEval.canUndo && (
                                <button
                                  type="button"
                                  onClick={handleUndoPenaltyKick}
                                  className="text-[#F5B700] hover:underline font-semibold"
                                >
                                  Desfazer
                                </button>
                              )}
                              {penaltyEval.canUndo && (
                                <button
                                  type="button"
                                  onClick={() => handleResetPenalties()}
                                  className="text-[#94A3B8] hover:text-[#F8FAFC]"
                                >
                                  Zerar
                                </button>
                              )}
                            </div>
                          </div>

                          <div className="grid grid-cols-5 sm:grid-cols-6 gap-1.5">
                            {Array.from({ length: penaltyEval.displayRounds }, (_, idx) => {
                              const homeKick = penaltyHomeSeq[idx];
                              const awayKick = penaltyAwaySeq[idx];
                              const isSudden = idx >= 5;
                              const isCurrentHome =
                                !penaltyEval.isFinished &&
                                penaltyEval.nextKicker === 'home' &&
                                penaltyHomeSeq.length === idx;
                              const isCurrentAway =
                                !penaltyEval.isFinished &&
                                penaltyEval.nextKicker === 'away' &&
                                penaltyAwaySeq.length === idx;

                              const renderSlot = (
                                kick: string | undefined,
                                isActive: boolean,
                                teamShort: string
                              ) => (
                                <div
                                  className={`h-7 rounded-md border flex items-center justify-center text-[11px] font-mono font-bold ${
                                    kick === 'O'
                                      ? 'bg-[#10B981]/20 border-[#10B981]/60 text-[#10B981]'
                                      : kick === 'X'
                                      ? 'bg-[#EF4444]/20 border-[#EF4444]/60 text-[#EF4444]'
                                      : isActive
                                      ? 'bg-[#F5B700]/20 border-[#F5B700] text-[#F5B700] animate-pulse'
                                      : 'bg-[#0B0E14] border-[#232B3A] text-[#94A3B8]'
                                  }`}
                                  title={teamShort}
                                >
                                  {kick === 'O' ? '✓' : kick === 'X' ? '✕' : isActive ? '•' : '-'}
                                </div>
                              );

                              return (
                                <div
                                  key={idx}
                                  className={`rounded-lg p-1.5 border space-y-1 ${
                                    isSudden
                                      ? 'bg-[#151B26] border-[#F5B700]/35'
                                      : 'bg-[#151B26] border-[#232B3A]'
                                  }`}
                                >
                                  <p className="text-[10px] font-mono text-center text-[#94A3B8]">
                                    {idx + 1}ª {isSudden ? 'Alt.' : ''}
                                  </p>
                                  {penaltyFirstSide === 'home' ? (
                                    <>
                                      {renderSlot(homeKick, isCurrentHome, editingMatch.homeTeamName)}
                                      {renderSlot(awayKick, isCurrentAway, editingMatch.awayTeamName)}
                                    </>
                                  ) : (
                                    <>
                                      {renderSlot(awayKick, isCurrentAway, editingMatch.awayTeamName)}
                                      {renderSlot(homeKick, isCurrentHome, editingMatch.homeTeamName)}
                                    </>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </div>

                        {/* Active Kick Input or Winner Banner */}
                        {!penaltyEval.isFinished ? (
                          <div className="space-y-2 pt-2 border-t border-[#232B3A]">
                            <p className="text-xs text-[#F8FAFC] font-semibold">
                              {nextRoundNumber}ª cobrança ({nextRoundNumber > 5 ? 'Morte Súbita' : 'Série de 5'}):{' '}
                              <span className="text-[#F5B700]">{activeKickerName}</span>
                            </p>
                            <div className="grid grid-cols-2 gap-2.5">
                              <button
                                type="button"
                                onClick={() => handleRecordPenaltyKick('O')}
                                className="min-h-[44px] rounded-xl bg-[#10B981] text-[#0B0E14] font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 hover:bg-[#10B981]/90"
                              >
                                <Check className="w-4 h-4" />
                                Gol (Convertido)
                              </button>
                              <button
                                type="button"
                                onClick={() => handleRecordPenaltyKick('X')}
                                className="min-h-[44px] rounded-xl bg-[#EF4444]/15 border border-[#EF4444]/40 text-[#EF4444] font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 hover:bg-[#EF4444]/25"
                              >
                                <X className="w-4 h-4" />
                                Perdido (Defesa/Fora)
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="rounded-xl bg-[#10B981]/15 border border-[#10B981]/40 p-3 flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <p className="text-[11px] font-bold uppercase tracking-wider text-[#10B981]">
                                Vencedor nos Pênaltis
                              </p>
                              <p className="text-sm font-bold text-[#F8FAFC] truncate">
                                {penaltyWinnerName} ({penaltyEval.homeGoals} x {penaltyEval.awayGoals})
                              </p>
                            </div>
                            <Trophy className="w-5 h-5 text-[#F5B700] shrink-0" />
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    <p className="text-xs text-[#94A3B8]">
                      Selecione qual equipe não compareceu no dia (placar oficial de W.O.:{' '}
                      <span className="font-mono font-bold text-[#F5B700]">3 x 0</span> para o clube presente):
                    </p>
                    <button
                      type="button"
                      onClick={() => setWoAbsentTeamId(editingMatch.awayTeamId)}
                      className={`w-full rounded-xl p-3 text-left border transition-colors ${
                        woAbsentTeamId === editingMatch.awayTeamId
                          ? 'bg-[#F5B700]/15 border-[#F5B700] text-[#F8FAFC]'
                          : 'bg-[#0B0E14] border-[#232B3A] text-[#94A3B8]'
                      }`}
                    >
                      <p className="text-xs font-bold">Ausência: {editingMatch.awayTeamName}</p>
                      <p className="text-[11px] text-[#94A3B8] mt-0.5">
                        W.O. → {editingMatch.homeTeamName} vence por 3 x 0
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => setWoAbsentTeamId(editingMatch.homeTeamId)}
                      className={`w-full rounded-xl p-3 text-left border transition-colors ${
                        woAbsentTeamId === editingMatch.homeTeamId
                          ? 'bg-[#F5B700]/15 border-[#F5B700] text-[#F8FAFC]'
                          : 'bg-[#0B0E14] border-[#232B3A] text-[#94A3B8]'
                      }`}
                    >
                      <p className="text-xs font-bold">Ausência: {editingMatch.homeTeamName}</p>
                      <p className="text-[11px] text-[#94A3B8] mt-0.5">
                        W.O. → {editingMatch.awayTeamName} vence por 3 x 0
                      </p>
                    </button>
                  </div>
                )}

                {scoreError && (
                  <p className="text-xs text-[#EF4444] bg-[#EF4444]/10 border border-[#EF4444]/30 rounded-xl p-3">
                    {scoreError}
                  </p>
                )}

                <div className="flex gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingMatch(null);
                      setScoreError('');
                    }}
                    className="w-1/3 min-h-[48px] rounded-xl bg-[#0B0E14] border border-[#232B3A] text-[#F8FAFC] font-semibold text-sm flex items-center justify-center gap-1.5 hover:border-[#F5B700]/50"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    Voltar
                  </button>
                  <button
                    type="submit"
                    disabled={busyAction}
                    className="flex-1 min-h-[48px] rounded-xl bg-[#F5B700] text-[#0B0E14] font-bold text-sm hover:bg-[#D9A300] disabled:opacity-60"
                  >
                    {busyAction
                      ? 'Salvando...'
                      : scoreMode === 'wo'
                      ? 'Confirmar W.O. (3 x 0)'
                      : showPenaltiesSection
                      ? 'Confirmar Placar e Pênaltis'
                      : 'Confirmar Resultado'}
                  </button>
                </div>
              </form>
            </div>
          );
        })()}

        {/* Modal: Reiniciar Tabela / Alterar Formato (Exige Senha de Login + Log Admin) */}
        {showResetModal && (
          <div className="fixed inset-0 z-50 bg-[#0B0E14]/85 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
            <form
              onSubmit={handleResetScheduleWithPassword}
              className="w-full max-w-md max-h-[90dvh] overflow-y-auto scroll-touch rounded-t-3xl sm:rounded-2xl bg-[#151B26] border border-[#EF4444]/40 p-5 sm:p-6 pb-sheet-safe space-y-4"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <RotateCcw className="w-5 h-5 text-[#EF4444]" />
                  <h3 className="font-display text-2xl font-bold text-[#F8FAFC]">
                    Reiniciar Tabela
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setShowResetModal(false);
                    setResetError('');
                    setResetLoginPassword('');
                  }}
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center text-[#94A3B8] hover:text-[#F8FAFC]"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <p className="text-xs text-[#94A3B8] leading-relaxed">
                Esta ação apaga a tabela atual de partidas ({matches.length} jogos) e retorna o torneio para ajustes de equipes e novo formato.{' '}
                <strong className="text-[#F5B700]">
                  Um registro permanente será enviado para a equipe Admin do aplicativo.
                </strong>
              </p>

              <div>
                <label className="block text-xs font-medium text-[#94A3B8] mb-1.5">
                  Novo formato após reiniciar
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {(['league', 'knockout'] as ChampionshipFormat[]).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setResetFormat(f)}
                      className={`min-h-[42px] rounded-xl text-xs font-bold border ${
                        resetFormat === f
                          ? 'bg-[#F5B700] text-[#0B0E14] border-[#F5B700]'
                          : 'bg-[#0B0E14] text-[#94A3B8] border-[#232B3A]'
                      }`}
                    >
                      {f === 'league' ? 'Liga (Pontos Corridos)' : 'Mata-Mata'}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#94A3B8] mb-1">
                  Motivo do reinício (gravado no log)
                </label>
                <input
                  type="text"
                  maxLength={200}
                  value={resetReason}
                  onChange={(e) => setResetReason(e.target.value)}
                  placeholder="Ex.: Faltaram times na hora e mudamos para Mata-Mata"
                  className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#0B0E14] border border-[#232B3A] text-sm text-[#F8FAFC] placeholder:text-[#94A3B8]/60 focus:outline-none focus:border-[#EF4444]"
                />
              </div>

              {hasPasswordProvider ? (
                <div>
                  <label className="block text-xs font-medium text-[#94A3B8] mb-1">
                    Sua senha de login no aplicativo
                  </label>
                  <input
                    type="password"
                    required
                    value={resetLoginPassword}
                    onChange={(e) => {
                      setResetLoginPassword(e.target.value);
                      setResetError('');
                    }}
                    placeholder="Digite a senha que você usa para logar"
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#0B0E14] border border-[#232B3A] text-sm text-[#F8FAFC] placeholder:text-[#94A3B8]/60 focus:outline-none focus:border-[#EF4444]"
                  />
                </div>
              ) : (
                <div className="rounded-xl bg-[#0B0E14] border border-[#232B3A] p-3 text-xs text-[#94A3B8]">
                  Sua conta utiliza entrada via Google. Ao confirmar abaixo, validaremos sua conta Google antes de reiniciar a tabela.
                </div>
              )}

              {resetError && (
                <p className="text-xs text-[#EF4444] bg-[#EF4444]/10 border border-[#EF4444]/30 rounded-xl p-3">
                  {resetError}
                </p>
              )}

              <div className="flex gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setShowResetModal(false);
                    setResetError('');
                    setResetLoginPassword('');
                  }}
                  className="w-1/3 min-h-[46px] rounded-xl bg-[#0B0E14] border border-[#232B3A] text-[#F8FAFC] font-semibold text-sm"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={resettingSchedule}
                  className="flex-1 min-h-[46px] rounded-xl bg-[#EF4444] text-white font-bold text-sm hover:bg-[#EF4444]/90 disabled:opacity-50"
                >
                  {resettingSchedule ? 'Validando e Reiniciando...' : 'Confirmar e Reiniciar Tabela'}
                </button>
              </div>
            </form>
          </div>
        )}

        {/* Modal: Alterar Data, Horário e Local de Partida Individual */}
        {scheduleEditMatch && (
          <div className="fixed inset-0 z-50 bg-[#0B0E14]/85 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
            <form
              onSubmit={handleSaveMatchSchedule}
              className="w-full max-w-md max-h-[90dvh] overflow-y-auto scroll-touch rounded-t-3xl sm:rounded-2xl bg-[#151B26] border border-[#232B3A] p-5 sm:p-6 pb-sheet-safe space-y-4"
            >
              <div className="w-10 h-1.5 bg-[#232B3A] rounded-full mx-auto sm:hidden" />
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <CalendarClock className="w-5 h-5 text-[#F5B700]" />
                  <h3 className="font-display text-2xl font-bold text-[#F8FAFC]">
                    Alterar Data e Horário
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setScheduleEditMatch(null);
                    setEditScheduleError('');
                  }}
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center text-[#94A3B8] hover:text-[#F8FAFC]"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="rounded-xl bg-[#0B0E14] border border-[#232B3A] p-3 space-y-1">
                <p className="text-[11px] font-semibold text-[#F5B700]">
                  {selectedChamp.format === 'knockout'
                    ? `Fase ${scheduleEditMatch.round}`
                    : `Rodada ${scheduleEditMatch.round}`}
                </p>
                <p className="text-sm font-bold text-[#F8FAFC]">
                  {scheduleEditMatch.homeTeamName} x {scheduleEditMatch.awayTeamName}
                </p>
                <p className="text-[11px] text-[#94A3B8]">
                  Atual: {scheduleEditMatch.scheduledDay} às {scheduleEditMatch.scheduledTime}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#94A3B8] mb-1">
                    Data do Jogo
                  </label>
                  <input
                    type="date"
                    required
                    value={editMatchDateIso}
                    onChange={(e) => {
                      setEditMatchDateIso(e.target.value);
                      setEditScheduleError('');
                    }}
                    className="w-full min-h-[44px] px-3 rounded-xl bg-[#0B0E14] border border-[#232B3A] text-sm text-[#F8FAFC] focus:outline-none focus:border-[#F5B700]"
                  />
                  {/^\d{4}-\d{2}-\d{2}$/.test(editMatchDateIso) && (
                    <p className="text-[11px] text-[#10B981] mt-1 font-mono">
                      {formatBrasiliaDayFromIso(editMatchDateIso)}
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#94A3B8] mb-1">
                    Horário (BRT)
                  </label>
                  <div className="relative">
                    <Clock className="w-4 h-4 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="time"
                      required
                      value={editMatchTime}
                      onChange={(e) => {
                        setEditMatchTime(e.target.value);
                        setEditScheduleError('');
                      }}
                      className="w-full min-h-[44px] pl-9 pr-3 rounded-xl bg-[#0B0E14] border border-[#232B3A] text-sm font-mono text-[#F8FAFC] focus:outline-none focus:border-[#F5B700]"
                    />
                  </div>
                  <p className="text-[11px] text-[#94A3B8] mt-1">Horário oficial de Brasília</p>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#94A3B8] mb-1">
                  Local / Campo da Partida
                </label>
                <input
                  type="text"
                  required
                  maxLength={100}
                  value={editMatchLocation}
                  onChange={(e) => {
                    setEditMatchLocation(e.target.value);
                    setEditMatchPlaceId('');
                    setEditMatchLat(undefined);
                    setEditMatchLng(undefined);
                    setEditScheduleError('');
                  }}
                  placeholder="Ex.: Arena Central · Campo 1"
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#0B0E14] border border-[#232B3A] text-sm text-[#F8FAFC] placeholder:text-[#94A3B8]/60 focus:outline-none focus:border-[#F5B700]"
                />
              </div>

              <label className="flex items-center gap-2.5 text-xs text-[#94A3B8] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={editMatchNotify}
                  onChange={(e) => setEditMatchNotify(e.target.checked)}
                  className="w-4 h-4 rounded accent-[#10B981]"
                />
                Enviar aviso automático para os capitães dos dois times
              </label>

              {editScheduleError && (
                <p className="text-xs text-[#EF4444] bg-[#EF4444]/10 border border-[#EF4444]/30 rounded-xl p-3">
                  {editScheduleError}
                </p>
              )}

              <div className="flex gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setScheduleEditMatch(null);
                    setEditScheduleError('');
                  }}
                  className="w-1/3 min-h-[46px] rounded-xl bg-[#0B0E14] border border-[#232B3A] text-[#F8FAFC] font-semibold text-sm"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingScheduleEdit}
                  className="flex-1 min-h-[46px] rounded-xl bg-[#F5B700] text-[#0B0E14] font-bold text-sm hover:bg-[#D9A300] disabled:opacity-50"
                >
                  {savingScheduleEdit ? 'Salvando...' : 'Salvar Nova Data / Horário'}
                </button>
              </div>
            </form>
          </div>
        )}

        {/* Modal: Feriado Regional / Reagendar Todos os Jogos de uma Data */}
        {showHolidayModal && (() => {
          const dateMap = new Map<string, number>();
          for (const m of matches) {
            dateMap.set(m.scheduledDay, (dateMap.get(m.scheduledDay) || 0) + 1);
          }
          const scheduledDates = Array.from(dateMap.entries()).sort(([dayA], [dayB]) => {
            const isoA = parseScheduledDayToIso(dayA) || dayA;
            const isoB = parseScheduledDayToIso(dayB) || dayB;
            return isoA.localeCompare(isoB);
          });
          const affectedCount = dateMap.get(holidaySourceDay) || 0;

          return (
            <div className="fixed inset-0 z-50 bg-[#0B0E14]/85 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
              <form
                onSubmit={handleSaveHolidayReschedule}
                className="w-full max-w-lg max-h-[90dvh] overflow-y-auto scroll-touch rounded-t-3xl sm:rounded-2xl bg-[#151B26] border border-[#F5B700]/40 p-5 sm:p-6 pb-sheet-safe space-y-4"
              >
                <div className="w-10 h-1.5 bg-[#232B3A] rounded-full mx-auto sm:hidden" />
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <CalendarClock className="w-5 h-5 text-[#F5B700]" />
                    <h3 className="font-display text-2xl font-bold text-[#F8FAFC]">
                      Feriado Regional / Reagendar Data
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setShowHolidayModal(false);
                      setHolidayError('');
                    }}
                    className="min-h-[40px] min-w-[40px] flex items-center justify-center text-[#94A3B8] hover:text-[#F8FAFC]"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <p className="text-xs text-[#94A3B8] leading-relaxed">
                  Caso haja algum feriado municipal, estadual ou imprevisto na cidade-sede ({selectedChamp.city}) que não apareça no calendário, transfira de uma só vez todas as partidas de um dia para outra data.
                </p>

                <div>
                  <label className="block text-xs font-medium text-[#94A3B8] mb-1.5">
                    1. Selecione a data original que deseja mover
                  </label>
                  <select
                    value={holidaySourceDay}
                    onChange={(e) => {
                      const nextSource = e.target.value;
                      setHolidaySourceDay(nextSource);
                      const iso = parseScheduledDayToIso(nextSource);
                      if (iso) setHolidayTargetDateIso(addDaysIso(iso, 1));
                      setHolidayError('');
                    }}
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#0B0E14] border border-[#232B3A] text-sm text-[#F8FAFC] focus:outline-none focus:border-[#F5B700]"
                  >
                    {scheduledDates.map(([dayStr, count]) => (
                      <option key={dayStr} value={dayStr}>
                        {dayStr} · {count} {count === 1 ? 'jogo' : 'jogos'}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#94A3B8] mb-1">
                    2. Nova data para esses {affectedCount} {affectedCount === 1 ? 'jogo' : 'jogos'}
                  </label>
                  <input
                    type="date"
                    required
                    value={holidayTargetDateIso}
                    onChange={(e) => {
                      setHolidayTargetDateIso(e.target.value);
                      setHolidayError('');
                    }}
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#0B0E14] border border-[#232B3A] text-sm text-[#F8FAFC] focus:outline-none focus:border-[#F5B700]"
                  />
                  {/^\d{4}-\d{2}-\d{2}$/.test(holidayTargetDateIso) && (
                    <p className="text-[11px] text-[#10B981] mt-1 font-mono">
                      Nova data oficial: {formatBrasiliaDayFromIso(holidayTargetDateIso)}
                    </p>
                  )}
                </div>

                <div className="space-y-2">
                  <label className="block text-xs font-medium text-[#94A3B8]">
                    3. Horário dos jogos reagendados (BRT)
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setHolidayTimeMode('keep')}
                      className={`min-h-[40px] px-3 rounded-xl text-xs font-bold border ${
                        holidayTimeMode === 'keep'
                          ? 'bg-[#F5B700] text-[#0B0E14] border-[#F5B700]'
                          : 'bg-[#0B0E14] text-[#94A3B8] border-[#232B3A]'
                      }`}
                    >
                      Manter horário de cada jogo
                    </button>
                    <button
                      type="button"
                      onClick={() => setHolidayTimeMode('override')}
                      className={`min-h-[40px] px-3 rounded-xl text-xs font-bold border ${
                        holidayTimeMode === 'override'
                          ? 'bg-[#F5B700] text-[#0B0E14] border-[#F5B700]'
                          : 'bg-[#0B0E14] text-[#94A3B8] border-[#232B3A]'
                      }`}
                    >
                      Definir novo horário
                    </button>
                  </div>
                  {holidayTimeMode === 'override' && (
                    <input
                      type="time"
                      required
                      value={holidayNewTime}
                      onChange={(e) => setHolidayNewTime(e.target.value)}
                      className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#0B0E14] border border-[#232B3A] font-mono text-sm text-[#F8FAFC] focus:outline-none focus:border-[#F5B700]"
                    />
                  )}
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#94A3B8] mb-1">
                    Novo local / arena (opcional — deixe em branco para manter)
                  </label>
                  <input
                    type="text"
                    maxLength={100}
                    value={holidayNewLocation}
                    onChange={(e) => setHolidayNewLocation(e.target.value)}
                    placeholder="Ex.: Campo Municipal Alternativo"
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#0B0E14] border border-[#232B3A] text-sm text-[#F8FAFC] placeholder:text-[#94A3B8]/60 focus:outline-none focus:border-[#F5B700]"
                  />
                </div>

                <label className="flex items-center gap-2.5 text-xs text-[#94A3B8] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={holidayNotifyTeams}
                    onChange={(e) => setHolidayNotifyTeams(e.target.checked)}
                    className="w-4 h-4 rounded accent-[#10B981]"
                  />
                  Notificar os clubes envolvidos sobre a mudança de data
                </label>

                {holidayError && (
                  <p className="text-xs text-[#EF4444] bg-[#EF4444]/10 border border-[#EF4444]/30 rounded-xl p-3">
                    {holidayError}
                  </p>
                )}

                <div className="flex gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setShowHolidayModal(false);
                      setHolidayError('');
                    }}
                    className="w-1/3 min-h-[46px] rounded-xl bg-[#0B0E14] border border-[#232B3A] text-[#F8FAFC] font-semibold text-sm"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={savingHoliday || affectedCount === 0}
                    className="flex-1 min-h-[46px] rounded-xl bg-[#F5B700] text-[#0B0E14] font-bold text-sm hover:bg-[#D9A300] disabled:opacity-50"
                  >
                    {savingHoliday
                      ? 'Transferindo...'
                      : `Transferir ${affectedCount} ${affectedCount === 1 ? 'Jogo' : 'Jogos'}`}
                  </button>
                </div>
              </form>
            </div>
          );
        })()}

        {/* Modal: Edição Completa pelo Organizador */}
        {showEditChampModal && (
          <div className="fixed inset-0 z-50 bg-[#0B0E14]/85 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
            <form
              onSubmit={handleSaveEditChamp}
              className="w-full max-w-lg max-h-[90dvh] overflow-y-auto scroll-touch rounded-t-3xl sm:rounded-2xl bg-[#151B26] border border-[#232B3A] p-5 sm:p-6 pb-sheet-safe space-y-4"
            >
              <div className="w-10 h-1.5 bg-[#232B3A] rounded-full mx-auto sm:hidden" />
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-display text-2xl font-bold text-[#F8FAFC]">
                    Editar Campeonato
                  </h3>
                  <p className="text-[11px] text-[#94A3B8]">
                    Autonomia completa para alterar acesso, sede, vagas, dias e regras.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowEditChampModal(false)}
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center text-[#94A3B8] hover:text-[#F8FAFC]"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#94A3B8] mb-1.5">
                  Modo de Entrada no Campeonato
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setEditChampAccessMode('public')}
                    className={`p-3 rounded-xl border text-left transition-colors ${
                      editChampAccessMode === 'public'
                        ? 'bg-[#F5B700]/15 border-[#F5B700] text-[#F8FAFC]'
                        : 'bg-[#0B0E14] border-[#232B3A] text-[#94A3B8]'
                    }`}
                  >
                    <span className="text-xs font-bold flex items-center gap-1.5">
                      <Globe
                        className={`w-3.5 h-3.5 ${
                          editChampAccessMode === 'public' ? 'text-[#F5B700]' : 'text-[#94A3B8]'
                        }`}
                      />
                      Aberto ao Público
                    </span>
                    <span className="block text-[10px] text-[#94A3B8] mt-1">
                      Qualquer clube pode aplicar para participar.
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditChampAccessMode('private_invite')}
                    className={`p-3 rounded-xl border text-left transition-colors ${
                      editChampAccessMode === 'private_invite'
                        ? 'bg-[#F5B700]/15 border-[#F5B700] text-[#F8FAFC]'
                        : 'bg-[#0B0E14] border-[#232B3A] text-[#94A3B8]'
                    }`}
                  >
                    <span className="text-xs font-bold flex items-center gap-1.5">
                      <KeyRound
                        className={`w-3.5 h-3.5 ${
                          editChampAccessMode === 'private_invite'
                            ? 'text-[#F5B700]'
                            : 'text-[#94A3B8]'
                        }`}
                      />
                      Privado (Só Convite)
                    </span>
                    <span className="block text-[10px] text-[#94A3B8] mt-1">
                      Entrada apenas com código exclusivo por time.
                    </span>
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#94A3B8] mb-1">
                  Nome do campeonato
                </label>
                <input
                  type="text"
                  required
                  maxLength={LIMITS.CHAMP_NAME_MAX}
                  value={editChampName}
                  onChange={(e) => setEditChampName(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#0B0E14] border border-[#232B3A] text-sm text-[#F8FAFC] focus:outline-none focus:border-[#F5B700]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#94A3B8] mb-1">
                    Cidade-sede
                  </label>
                  <BrazilCityPicker
                    required
                    value={editChampCity}
                    onChange={setEditChampCity}
                    placeholder="Ex.: São Paulo - SP"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#94A3B8] mb-1">
                    Limite de vagas
                  </label>
                  <select
                    value={editChampMaxTeams}
                    onChange={(e) => setEditChampMaxTeams(parseInt(e.target.value, 10))}
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#0B0E14] border border-[#232B3A] text-sm text-[#F8FAFC] focus:outline-none focus:border-[#F5B700]"
                  >
                    {[4, 6, 8, 12, 16, 20, 24, 32, 35, 36, 40, 48, 64]
                      .filter((n) => n >= selectedChamp.teamIds.length)
                      .map((n) => (
                        <option key={n} value={n}>
                          {n} times
                        </option>
                      ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#94A3B8] mb-1">
                  Endereço completo da sede (rua e número)
                </label>
                <PlaceVenuePicker
                  mode="venue"
                  labelPreference="address"
                  maxLength={LIMITS.CHAMP_VENUE_MAX}
                  value={editChampVenue}
                  hasCoordinates={
                    typeof editModalVenueLat === 'number' &&
                    typeof editModalVenueLng === 'number'
                  }
                  onChangeText={(txt) => {
                    setEditChampVenue(txt);
                    setEditModalVenuePlaceId('');
                    setEditModalVenueLat(undefined);
                    setEditModalVenueLng(undefined);
                  }}
                  onSelectPlace={(v) => {
                    setEditChampVenue(
                      (v.formattedAddress || v.label).slice(0, LIMITS.CHAMP_VENUE_MAX)
                    );
                    setEditModalVenuePlaceId(v.placeId);
                    setEditModalVenueLat(v.lat);
                    setEditModalVenueLng(v.lng);
                  }}
                  onClearCoordinates={() => {
                    setEditModalVenuePlaceId('');
                    setEditModalVenueLat(undefined);
                    setEditModalVenueLng(undefined);
                  }}
                  placeholder="Ex.: Av. Paulista, 1578 - São Paulo"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#94A3B8] mb-1">
                    Modalidade
                  </label>
                  <select
                    value={editChampModality}
                    onChange={(e) => setEditChampModality(e.target.value as Modality)}
                    className="w-full min-h-[44px] px-3 rounded-xl bg-[#0B0E14] border border-[#232B3A] text-sm text-[#F8FAFC] focus:outline-none focus:border-[#F5B700]"
                  >
                    <option value="society">Society</option>
                    <option value="campo">Campo</option>
                    <option value="futsal">Futsal</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#94A3B8] mb-1">
                    Formato {selectedChamp.status !== 'open' ? '(use Reiniciar Tabela)' : ''}
                  </label>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(['league', 'knockout'] as ChampionshipFormat[]).map((f) => (
                      <button
                        key={f}
                        type="button"
                        disabled={selectedChamp.status !== 'open'}
                        onClick={() => setEditChampFormat(f)}
                        className={`min-h-[44px] px-2 rounded-xl text-xs font-bold border disabled:opacity-60 ${
                          editChampFormat === f
                            ? 'bg-[#F5B700] text-[#0B0E14] border-[#F5B700]'
                            : 'bg-[#0B0E14] text-[#94A3B8] border-[#232B3A]'
                        }`}
                      >
                        {f === 'league' ? 'Liga' : 'Mata-Mata'}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#94A3B8] mb-1.5">
                  Dias previstos das rodadas (BRT)
                </label>
                <div className="grid grid-cols-7 gap-1">
                  {DAYS_OF_WEEK.map((d) => {
                    const active = editChampDays.includes(d.key);
                    return (
                      <button
                        key={d.key}
                        type="button"
                        onClick={() =>
                          setEditChampDays((prev) =>
                            prev.includes(d.key)
                              ? prev.filter((k) => k !== d.key)
                              : [...prev, d.key]
                          )
                        }
                        className={`min-h-[40px] rounded-xl text-xs font-semibold border ${
                          active
                            ? 'bg-[#10B981]/20 border-[#10B981] text-[#10B981]'
                            : 'bg-[#0B0E14] border-[#232B3A] text-[#94A3B8]'
                        }`}
                      >
                        {d.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#94A3B8] mb-1.5">
                  Limite de jogos por dia (3 a 12 jogos)
                </label>
                <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-7 gap-2">
                  {[3, 4, 5, 6, 8, 10, 12].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setEditChampMaxPerDay(n)}
                      className={`min-h-[40px] rounded-xl text-xs font-bold border ${
                        editChampMaxPerDay === n
                          ? 'bg-[#F5B700] text-[#0B0E14] border-[#F5B700]'
                          : 'bg-[#0B0E14] text-[#94A3B8] border-[#232B3A]'
                      }`}
                    >
                      {n}/dia
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#94A3B8] mb-1">
                  Descrição / Regulamento rápido
                </label>
                <textarea
                  rows={2}
                  maxLength={LIMITS.CHAMP_DESC_MAX}
                  value={editChampDesc}
                  onChange={(e) => setEditChampDesc(e.target.value)}
                  className="w-full p-3 rounded-xl bg-[#0B0E14] border border-[#232B3A] text-sm text-[#F8FAFC] focus:outline-none focus:border-[#F5B700] resize-none"
                />
              </div>

              {editChampError && (
                <p className="text-xs text-[#EF4444] bg-[#EF4444]/10 border border-[#EF4444]/30 rounded-xl p-3">
                  {editChampError}
                </p>
              )}

              <div className="flex gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowEditChampModal(false)}
                  className="w-1/3 min-h-[46px] rounded-xl bg-[#0B0E14] border border-[#232B3A] text-[#F8FAFC] font-semibold text-sm"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingEditChamp}
                  className="flex-1 min-h-[46px] rounded-xl bg-[#F5B700] text-[#0B0E14] font-bold text-sm hover:bg-[#D9A300] disabled:opacity-50"
                >
                  {savingEditChamp ? 'Salvando...' : 'Salvar Alterações'}
                </button>
              </div>
            </form>
          </div>
        )}

        {renderRemoveTeamModal()}
        {renderDeleteChampModal()}

        {artMatch && (
          <MatchCardGeneratorModal
            match={artMatch.match}
            championshipName={selectedChamp.name}
            modalityLabel={MODALITY_LABELS[selectedChamp.modality]}
            roundLabel={artMatch.roundLabel}
            homeTeam={teamsMap[artMatch.match.homeTeamId]}
            awayTeam={teamsMap[artMatch.match.awayTeamId]}
            onClose={() => setArtMatch(null)}
            onToast={onToast}
          />
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6">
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

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-display text-[28px] sm:text-4xl font-extrabold tracking-wide leading-tight text-[#F8FAFC] text-balance">
              Torneios
            </h1>
            {publicMode ? (
              <span className="px-2 py-0.5 rounded-md bg-[#10B981]/15 border border-[#10B981]/35 text-[11px] font-bold text-[#10B981]">
                Modo leitura
              </span>
            ) : canCreateChamp ? (
              <span className="px-2 py-0.5 rounded-md bg-[#F5B700]/15 border border-[#F5B700]/40 text-[11px] font-bold text-[#F5B700]">
                Modo gestão
              </span>
            ) : null}
          </div>
          <p className="text-xs sm:text-sm text-[#94A3B8] leading-relaxed">
            {publicMode
              ? 'Acompanhe tabelas, jogos e classificações sem precisar entrar. Faça login apenas para inscrever seu time.'
              : canCreateChamp
              ? 'Crie torneios oficiais ou gerencie partidas, sedes e convites.'
              : 'Inscreva seu time em torneios abertos ou entre usando convites privados.'}
          </p>
        </div>

        {canCreateChamp && (
          <button
            type="button"
            onClick={() => {
              if (!myTeam && isAdmin) {
                const firstTeam = Object.values(teamsMap).filter(
                  (t) => !t.id.startsWith('demo_')
                )[0];
                if (firstTeam) setAdminHostTeamId(firstTeam.id);
              }
              setShowCreateModal(true);
            }}
            className="min-h-[48px] px-5 rounded-xl bg-[#F5B700] text-[#0B0E14] font-bold text-sm flex items-center justify-center gap-2 hover:bg-[#D9A300] whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            Criar Campeonato
          </button>
        )}
      </div>

      {!myTeam && !isChampionshipProMode && (
        <div className="rounded-2xl bg-[#151B26] border border-[#F5B700]/40 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-[#F5B700]">
              CADASTRE AGORA SUA EQUIPE
            </p>
            <p className="text-xs text-[#94A3B8] mt-0.5">
              Você pode acompanhar os torneios abertos abaixo ou cadastrar seu time para se inscrever.
            </p>
          </div>
          <button
            type="button"
            onClick={onRequireTeamSetup}
            className="min-h-[40px] px-4 rounded-xl bg-[#F5B700] text-[#0B0E14] text-xs font-bold hover:bg-[#D9A300] whitespace-nowrap shrink-0"
          >
            Cadastrar Equipe
          </button>
        </div>
      )}

      {/* Filter, Search & View Mode Toolbar */}
      <div className="space-y-3">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar aura-scroll-fade p-1 rounded-xl bg-[var(--app-surface)] border border-[var(--app-border)]">
          {(
            [
              { key: 'open', label: 'Inscrições abertas' },
              { key: 'ongoing', label: 'Em andamento' },
              { key: 'finished', label: 'Finalizados' },
            ] as {
              key: 'open' | 'ongoing' | 'finished';
              label: string;
            }[]
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setFilter(tab.key)}
              className={`min-h-[38px] px-3.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                filter === tab.key
                  ? 'bg-[#F5B700] text-[#0B0E14] font-bold'
                  : 'text-[#94A3B8] hover:text-[#F8FAFC]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={champSearch}
              onChange={(e) => setChampSearch(e.target.value)}
              placeholder="Buscar por nome, cidade ou modalidade..."
              className="w-full min-h-[42px] pl-10 pr-3.5 rounded-xl bg-[#151B26] border border-[#232B3A] text-sm text-[#F8FAFC] placeholder:text-[#94A3B8]/60 focus:outline-none focus:border-[#F5B700]/70"
            />
          </div>

          <div className="flex items-center justify-between sm:justify-end gap-3">
            <span className="text-xs text-[#94A3B8] tabular-nums whitespace-nowrap">
              {filteredChamps.length}{' '}
              {filteredChamps.length === 1 ? 'campeonato' : 'campeonatos'}
            </span>

            <div
              role="group"
              aria-label="Modo de visualização"
              className="inline-flex items-center p-1 rounded-xl bg-[#151B26] border border-[#232B3A] shrink-0"
            >
              <button
                type="button"
                onClick={() => {
                  setListViewMode('cards');
                  try {
                    window.localStorage.setItem('aurafut_champs_view', 'cards');
                  } catch {}
                }}
                aria-pressed={listViewMode === 'cards'}
                className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                  listViewMode === 'cards'
                    ? 'bg-[#F5B700] text-[#0B0E14] font-bold'
                    : 'text-[#94A3B8] hover:text-[#F8FAFC]'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                Cartões
              </button>
              <button
                type="button"
                onClick={() => {
                  setListViewMode('table');
                  try {
                    window.localStorage.setItem('aurafut_champs_view', 'table');
                  } catch {}
                }}
                aria-pressed={listViewMode === 'table'}
                className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                  listViewMode === 'table'
                    ? 'bg-[#F5B700] text-[#0B0E14] font-bold'
                    : 'text-[#94A3B8] hover:text-[#F8FAFC]'
                }`}
              >
                <Table2 className="w-3.5 h-3.5" />
                Tabela
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Championships List: Simplified Cards or Scannable Table */}
      {filteredChamps.length === 0 ? (
        <div className="rounded-2xl bg-[#151B26] border border-[#232B3A] p-8 text-center space-y-3">
          <Trophy className="w-8 h-8 text-[#F5B700] mx-auto" />
          <h2 className="font-display text-2xl font-bold text-[#F8FAFC]">
            Nenhum campeonato encontrado
          </h2>
          <p className="text-sm text-[#94A3B8] max-w-md mx-auto">
            {champSearch.trim()
              ? 'Tente buscar por outro nome ou limpar os filtros.'
              : canCreateChamp
              ? 'Organize um torneio nesta categoria e convide as equipes cadastradas no aplicativo.'
              : 'Ainda não há campeonatos nesta categoria. Aguarde novas ligas ou utilize um código de convite.'}
          </p>
          {champSearch.trim() ? (
            <button
              type="button"
              onClick={() => setChampSearch('')}
              className="min-h-[42px] px-5 rounded-xl bg-[#0B0E14] border border-[#232B3A] text-xs font-bold text-[#F8FAFC] hover:border-[#F5B700]/60"
            >
              Limpar busca
            </button>
          ) : (
            canCreateChamp && (
              <button
                type="button"
                onClick={() => setShowCreateModal(true)}
                className="min-h-[44px] px-5 rounded-xl bg-[#F5B700] text-[#0B0E14] font-bold text-sm inline-flex items-center gap-2 hover:bg-[#D9A300]"
              >
                <Plus className="w-4 h-4" />
                Criar Primeiro Campeonato
              </button>
            )
          )}
        </div>
      ) : listViewMode === 'cards' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredChamps.map((c) => {
            const isEnrolled = myTeam ? c.teamIds.includes(myTeam.id) : false;
            const isFull = c.teamIds.length >= c.maxTeams;
            const fillPct = Math.min(100, Math.round((c.teamIds.length / Math.max(1, c.maxTeams)) * 100));
            const venueLabel = c.venueAddress || c.city;
            const googleMapsLink = buildGoogleMapsSearchUrl({
              query: venueLabel,
              placeId: c.venuePlaceId,
              lat: c.venueLat,
              lng: c.venueLng,
            });
            const statusDotClass =
              c.status === 'open'
                ? 'bg-[#10B981]'
                : c.status === 'ongoing'
                ? 'bg-[#F5B700]'
                : 'bg-[#94A3B8]';
            const statusTextClass =
              c.status === 'open'
                ? 'text-[#10B981]'
                : c.status === 'ongoing'
                ? 'text-[#F5B700]'
                : 'text-[#94A3B8]';
            const statusLabel =
              c.status === 'open'
                ? 'Inscrições abertas'
                : c.status === 'ongoing'
                ? 'Em andamento'
                : 'Finalizado';
            const actionLabel = isEnrolled
              ? 'Ver meu torneio'
              : c.status === 'open' && !isFull && c.accessMode !== 'private_invite'
              ? 'Inscrever time'
              : c.status === 'open' && c.accessMode === 'private_invite'
              ? 'Entrar com convite'
              : c.status === 'finished'
              ? 'Ver resultados'
              : 'Acompanhar';

            return (
              <div
                key={c.id}
                onClick={() => setSelectedChampId(c.id)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') setSelectedChampId(c.id);
                }}
                className="group rounded-2xl bg-[#151B26] border border-[#232B3A] p-5 flex flex-col justify-between gap-4 cursor-pointer hover:border-[#F5B700]/60 transition-colors"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className={`inline-flex items-center gap-1.5 font-semibold ${statusTextClass}`}>
                      <span className={`w-1.5 h-1.5 rounded-full ${statusDotClass}`} aria-hidden="true" />
                      {statusLabel}
                    </span>
                    <span className="text-[11px] text-[#94A3B8] inline-flex items-center gap-1 shrink-0">
                      {c.accessMode === 'private_invite' ? (
                        <>
                          <Lock className="w-3 h-3 text-[#F5B700]" />
                          Convite
                        </>
                      ) : isEnrolled ? (
                        <>
                          <CheckCircle2 className="w-3.5 h-3.5 text-[#10B981]" />
                          Inscrito
                        </>
                      ) : (
                        <>
                          <Globe className="w-3 h-3" />
                          {c.creationType === 'admin_managed' ? 'Oficial' : 'Público'}
                        </>
                      )}
                    </span>
                  </div>

                  <div>
                    <h3 className="font-display text-2xl font-bold text-[#F8FAFC] leading-tight group-hover:text-[#F5B700] transition-colors">
                      {c.name}
                    </h3>
                    <p className="text-xs text-[#94A3B8] mt-1 truncate">
                      {c.city} <span aria-hidden="true">·</span> {MODALITY_LABELS[c.modality]}{' '}
                      <span aria-hidden="true">·</span> {FORMAT_LABELS[c.format]}
                    </p>
                  </div>

                  <div className="pt-1 space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-[#94A3B8] inline-flex items-center gap-1.5">
                        <Users className="w-3.5 h-3.5" />
                        Vagas
                      </span>
                      <span className="font-mono font-bold tabular-nums text-[#F8FAFC]">
                        {c.teamIds.length}/{c.maxTeams}
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-[#232B3A] overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          c.status === 'open' && !isFull
                            ? 'bg-[#10B981]'
                            : c.status === 'finished'
                            ? 'bg-[#94A3B8]'
                            : 'bg-[#F5B700]'
                        }`}
                        style={{ width: `${fillPct}%` }}
                      />
                    </div>
                  </div>
                </div>

                <div className="pt-3 border-t border-[#232B3A] flex items-center justify-between gap-2 text-xs">
                  <a
                    href={googleMapsLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => e.stopPropagation()}
                    title={`Abrir ${venueLabel} no Google Maps`}
                    className="inline-flex items-center gap-1 text-[#94A3B8] hover:text-[#10B981] transition-colors min-w-0 truncate"
                  >
                    <MapPin className="w-3.5 h-3.5 text-[#10B981] shrink-0" />
                    <span className="truncate max-w-[140px]">Local</span>
                    <ExternalLink className="w-3 h-3 shrink-0" />
                  </a>

                  <div className="flex items-center gap-2 shrink-0">
                    {canDeleteChamp && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          openDeleteChampModal(c);
                        }}
                        aria-label={`Excluir campeonato ${c.name}`}
                        title="Excluir campeonato"
                        className="h-9 w-9 rounded-xl bg-[#EF4444]/12 border border-[#EF4444]/35 text-[#EF4444] hover:bg-[#EF4444] hover:text-white inline-flex items-center justify-center transition-colors cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                    <span
                      className={`inline-flex items-center gap-1 font-bold whitespace-nowrap shrink-0 ${
                        c.status === 'open' && !isFull && !isEnrolled && c.accessMode !== 'private_invite'
                          ? 'text-[#10B981]'
                          : 'text-[#F5B700]'
                      }`}
                    >
                      {actionLabel}
                      <ChevronRight className="w-4 h-4" />
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="rounded-2xl bg-[#151B26] border border-[#232B3A] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#232B3A] text-[11px] font-bold uppercase tracking-wider text-[#94A3B8]">
                  <th className="py-3.5 px-4 sm:px-5">Campeonato</th>
                  <th className="hidden md:table-cell py-3.5 px-4">Formato</th>
                  <th className="py-3.5 px-3 sm:px-4">Status</th>
                  <th className="hidden sm:table-cell py-3.5 px-4 text-right">Vagas</th>
                  <th className="py-3.5 px-4 sm:px-5 text-right">Ação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#232B3A]">
                {filteredChamps.map((c) => {
                  const isEnrolled = myTeam ? c.teamIds.includes(myTeam.id) : false;
                  const isFull = c.teamIds.length >= c.maxTeams;
                  const statusDotClass =
                    c.status === 'open'
                      ? 'bg-[#10B981]'
                      : c.status === 'ongoing'
                      ? 'bg-[#F5B700]'
                      : 'bg-[#94A3B8]';
                  const statusTextClass =
                    c.status === 'open'
                      ? 'text-[#10B981]'
                      : c.status === 'ongoing'
                      ? 'text-[#F5B700]'
                      : 'text-[#94A3B8]';
                  const statusLabel =
                    c.status === 'open'
                      ? 'Aberto'
                      : c.status === 'ongoing'
                      ? 'Em andamento'
                      : 'Finalizado';
                  return (
                    <tr
                      key={c.id}
                      onClick={() => setSelectedChampId(c.id)}
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') setSelectedChampId(c.id);
                      }}
                      className="cursor-pointer hover:bg-[var(--app-surface-hover)]/70 transition-colors"
                    >
                      <td className="py-3.5 px-4 sm:px-5">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="font-display text-lg sm:text-xl font-bold text-[#F8FAFC] leading-tight truncate">
                            {c.name}
                          </span>
                          {c.accessMode === 'private_invite' && (
                            <Lock className="w-3.5 h-3.5 text-[#F5B700] shrink-0" />
                          )}
                        </div>
                        <p className="text-xs text-[#94A3B8] mt-0.5 truncate">
                          {c.city}
                          <span className="md:hidden">
                            {' '}· {MODALITY_LABELS[c.modality]}
                          </span>
                          <span className="sm:hidden font-mono tabular-nums">
                            {' '}· {c.teamIds.length}/{c.maxTeams}
                          </span>
                        </p>
                      </td>
                      <td className="hidden md:table-cell py-3.5 px-4 text-xs text-[#94A3B8] whitespace-nowrap">
                        {MODALITY_LABELS[c.modality]} · {FORMAT_LABELS[c.format]}
                      </td>
                      <td className="py-3.5 px-3 sm:px-4 whitespace-nowrap">
                        <span className={`inline-flex items-center gap-1.5 text-xs font-semibold ${statusTextClass}`}>
                          <span className={`w-1.5 h-1.5 rounded-full ${statusDotClass}`} aria-hidden="true" />
                          {statusLabel}
                        </span>
                      </td>
                      <td className="hidden sm:table-cell py-3.5 px-4 text-right font-mono text-xs font-bold tabular-nums text-[#F8FAFC] whitespace-nowrap">
                        {c.teamIds.length}/{c.maxTeams}
                      </td>
                      <td className="py-3.5 px-4 sm:px-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          {canDeleteChamp && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                openDeleteChampModal(c);
                              }}
                              aria-label={`Excluir campeonato ${c.name}`}
                              title="Excluir campeonato"
                              className="h-8 w-8 rounded-lg bg-[#EF4444]/12 border border-[#EF4444]/35 text-[#EF4444] hover:bg-[#EF4444] hover:text-white inline-flex items-center justify-center transition-colors cursor-pointer shrink-0"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <span
                            className={`inline-flex items-center gap-0.5 text-xs font-bold ${
                              isEnrolled
                                ? 'text-[#10B981]'
                                : c.status === 'open' && !isFull && c.accessMode !== 'private_invite'
                                ? 'text-[#10B981]'
                                : 'text-[#F5B700]'
                            }`}
                          >
                            {isEnrolled
                              ? 'Inscrito'
                              : c.status === 'open' && !isFull && c.accessMode !== 'private_invite'
                              ? 'Inscrever'
                              : 'Ver'}
                            <ChevronRight className="w-3.5 h-3.5" />
                          </span>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Create Championship Sheet / Modal */}
      {showCreateModal && canCreateChamp && (
        <div className="fixed inset-0 z-50 bg-[#0B0E14]/85 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <form
            onSubmit={handleCreateChampionship}
            className="w-full max-w-lg max-h-[90dvh] overflow-y-auto scroll-touch rounded-t-3xl sm:rounded-2xl bg-[#151B26] border border-[#232B3A] p-5 sm:p-6 pb-sheet-safe space-y-4"
          >
            <div className="w-10 h-1.5 bg-[#232B3A] rounded-full mx-auto sm:hidden" />
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-display text-2xl font-bold text-[#F8FAFC]">Novo Campeonato</h2>
                <p className="text-[11px] text-[#94A3B8]">
                  {isAdmin && createMode === 'admin_managed'
                    ? 'Modo Oficial Admin (Público ou Privado com convite por time)'
                    : 'Criação independente sob responsabilidade integral do organizador'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center text-[#94A3B8] hover:text-[#F8FAFC]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {isAdmin && (
              <div className="rounded-xl bg-[#0B0E14] border border-[#F5B700]/45 p-3 space-y-2.5">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#F5B700]">
                  Método de Criação (Admin)
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setCreateMode('admin_managed')}
                    className={`min-h-[40px] px-3 rounded-lg text-xs font-bold border ${
                      createMode === 'admin_managed'
                        ? 'bg-[#F5B700] text-[#0B0E14] border-[#F5B700]'
                        : 'bg-[#151B26] border-[#232B3A] text-[#94A3B8]'
                    }`}
                  >
                    Oficial Admin
                  </button>
                  <button
                    type="button"
                    onClick={() => setCreateMode('paid_organizer')}
                    className={`min-h-[40px] px-3 rounded-lg text-xs font-bold border ${
                      createMode === 'paid_organizer'
                        ? 'bg-[#F5B700] text-[#0B0E14] border-[#F5B700]'
                        : 'bg-[#151B26] border-[#232B3A] text-[#94A3B8]'
                    }`}
                  >
                    Modo Organizador
                  </button>
                </div>
              </div>
            )}

            {/* Access Mode Selector — Full Organizer Autonomy */}
            <div className="rounded-xl bg-[#0B0E14] border border-[#232B3A] p-3.5 space-y-2.5">
              <div>
                <p className="text-xs font-bold text-[#F8FAFC]">
                  Formato de Entrada das Equipes
                </p>
                <p className="text-[11px] text-[#94A3B8]">
                  Você tem total autonomia para alterar este modo a qualquer momento após criar o campeonato.
                </p>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setCreateAccessMode('public')}
                  className={`p-2.5 rounded-xl border text-left text-xs transition-colors ${
                    createAccessMode === 'public'
                      ? 'bg-[#F5B700]/15 border-[#F5B700] text-[#F8FAFC]'
                      : 'bg-[#151B26] border-[#232B3A] text-[#94A3B8]'
                  }`}
                >
                  <span className="font-bold flex items-center gap-1.5">
                    <Globe
                      className={`w-3.5 h-3.5 ${
                        createAccessMode === 'public' ? 'text-[#F5B700]' : 'text-[#94A3B8]'
                      }`}
                    />
                    Aberto ao Público
                  </span>
                  <span className="block text-[10px] text-[#94A3B8] mt-1">
                    Qualquer equipe pode aplicar para participar.
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setCreateAccessMode('private_invite')}
                  className={`p-2.5 rounded-xl border text-left text-xs transition-colors ${
                    createAccessMode === 'private_invite'
                      ? 'bg-[#F5B700]/15 border-[#F5B700] text-[#F8FAFC]'
                      : 'bg-[#151B26] border-[#232B3A] text-[#94A3B8]'
                  }`}
                >
                  <span className="font-bold flex items-center gap-1.5">
                    <KeyRound
                      className={`w-3.5 h-3.5 ${
                        createAccessMode === 'private_invite' ? 'text-[#F5B700]' : 'text-[#94A3B8]'
                      }`}
                    />
                    Privado (Só Convite)
                  </span>
                  <span className="block text-[10px] text-[#94A3B8] mt-1">
                    Apenas times com código exclusivo podem entrar.
                  </span>
                </button>
              </div>
            </div>

            {!myTeam && isAdmin && (
              <div>
                <label className="block text-xs font-medium text-[#F5B700] mb-1">
                  Clube anfitrião inicial (opcional no Modo Admin)
                </label>
                <select
                  value={adminHostTeamId}
                  onChange={(e) => setAdminHostTeamId(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#0B0E14] border border-[#F5B700]/45 text-sm text-[#F8FAFC] focus:outline-none focus:border-[#F5B700]"
                >
                  <option value="">Sem clube anfitrião inicial</option>
                  {Object.values(teamsMap).map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} ({t.city})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-[#94A3B8] mb-1">
                Nome do campeonato
              </label>
              <input
                type="text"
                required
                maxLength={LIMITS.CHAMP_NAME_MAX}
                value={champName}
                onChange={(e) => setChampName(e.target.value)}
                placeholder="Ex.: Copa Integração da Zona Leste"
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#0B0E14] border border-[#232B3A] text-sm text-[#F8FAFC] placeholder:text-[#94A3B8]/60 focus:outline-none focus:border-[#F5B700]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#94A3B8] mb-1">
                  Cidade-sede
                </label>
                <BrazilCityPicker
                  required
                  value={champCity}
                  onChange={setChampCity}
                  placeholder="Ex.: São Paulo - SP"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#94A3B8] mb-1">
                  Limite de times
                </label>
                <select
                  value={champMaxTeams}
                  onChange={(e) => setChampMaxTeams(parseInt(e.target.value, 10))}
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#0B0E14] border border-[#232B3A] text-sm text-[#F8FAFC] focus:outline-none focus:border-[#F5B700]"
                >
                  {[4, 6, 8, 12, 16, 20, 24, 32, 35, 36, 40, 48, 64].map((n) => (
                    <option key={n} value={n}>
                      {n} times
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Headquarters Street Address + Number & Clickable Google Maps Redirect */}
            <div className="space-y-2 rounded-xl bg-[#0B0E14] border border-[#232B3A] p-3.5">
              <div>
                <label className="block text-xs font-medium text-[#F8FAFC] mb-1">
                  Sede do campeonato — Endereço completo com número (Google Maps)
                </label>
                <PlaceVenuePicker
                  mode="venue"
                  labelPreference="address"
                  maxLength={LIMITS.CHAMP_VENUE_MAX}
                  value={champVenueAddress}
                  hasCoordinates={
                    typeof champVenueLat === 'number' &&
                    typeof champVenueLng === 'number'
                  }
                  onChangeText={(txt) => {
                    setChampVenueAddress(txt);
                    setChampVenuePlaceId('');
                    setChampVenueLat(undefined);
                    setChampVenueLng(undefined);
                    setCreateVenueLookupMsg('');
                  }}
                  onSelectPlace={(v) => {
                    setChampVenueAddress(
                      (v.formattedAddress || v.label).slice(0, LIMITS.CHAMP_VENUE_MAX)
                    );
                    setChampVenuePlaceId(v.placeId);
                    setChampVenueLat(v.lat);
                    setChampVenueLng(v.lng);
                    setCreateVenueLookupMsg('');
                    setShowCreateMapPreview(true);
                  }}
                  onClearCoordinates={() => {
                    setChampVenuePlaceId('');
                    setChampVenueLat(undefined);
                    setChampVenueLng(undefined);
                    setShowCreateMapPreview(false);
                  }}
                  placeholder="Ex.: Av. Paulista, 1578 - São Paulo ou nome do campo"
                />
                <p className="text-[11px] text-[#94A3B8] mt-1">
                  Preencha rua e número da sede. Quem não conhecer a região poderá clicar no endereço para abrir direto no Google Maps.
                </p>
              </div>

              {(champVenueAddress.trim().length >= 3 || champCity.trim().length >= 2) && (
                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                  {GOOGLE_MAPS_API_KEY && (
                    <button
                      type="button"
                      disabled={locatingCreateVenue}
                      onClick={() => void handleLocateCreateVenueOnMap()}
                      className="min-h-[36px] px-3 rounded-lg bg-[#151B26] border border-[#10B981]/40 text-xs font-semibold text-[#10B981] inline-flex items-center gap-1.5 hover:bg-[#10B981]/15 disabled:opacity-50"
                    >
                      {locatingCreateVenue ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <MapPin className="w-3.5 h-3.5" />
                      )}
                      {showCreateMapPreview &&
                      typeof champVenueLat === 'number' &&
                      typeof champVenueLng === 'number'
                        ? 'Ocultar Prévia do Mapa'
                        : 'Ver Sede no Mapa'}
                    </button>
                  )}

                  <a
                    href={buildGoogleMapsSearchUrl({
                      query: champVenueAddress.trim()
                        ? champCity &&
                          !champVenueAddress
                            .toLowerCase()
                            .includes(champCity.split('-')[0].trim().toLowerCase())
                          ? `${champVenueAddress}, ${champCity}`
                          : champVenueAddress
                        : champCity,
                      placeId: champVenuePlaceId || undefined,
                      lat: champVenueLat,
                      lng: champVenueLng,
                    })}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[36px] px-3 rounded-lg bg-[#10B981] text-[#0B0E14] text-xs font-bold inline-flex items-center gap-1.5 hover:bg-[#10B981]/90"
                  >
                    Abrir no Google Maps
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              )}

              {createVenueLookupMsg && (
                <p className="text-[11px] text-[#F5B700]">{createVenueLookupMsg}</p>
              )}

              {showCreateMapPreview &&
                typeof champVenueLat === 'number' &&
                typeof champVenueLng === 'number' && (
                  <VenueMapPreview
                    lat={champVenueLat}
                    lng={champVenueLng}
                    title={champName.trim() || 'Sede do Campeonato'}
                    address={champVenueAddress || champCity}
                    placeId={champVenuePlaceId || undefined}
                    heightClass="h-[190px]"
                  />
                )}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#94A3B8] mb-1">
                  Formato
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  {(['league', 'knockout'] as ChampionshipFormat[]).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setChampFormat(f)}
                      className={`min-h-[44px] px-2 rounded-xl text-xs font-bold border ${
                        champFormat === f
                          ? 'bg-[#F5B700] text-[#0B0E14] border-[#F5B700]'
                          : 'bg-[#0B0E14] text-[#94A3B8] border-[#232B3A]'
                      }`}
                    >
                      {f === 'league' ? 'Liga' : 'Mata-Mata'}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#94A3B8] mb-1">
                  Modalidade
                </label>
                <select
                  value={champModality}
                  onChange={(e) => setChampModality(e.target.value as Modality)}
                  className="w-full min-h-[44px] px-3 rounded-xl bg-[#0B0E14] border border-[#232B3A] text-sm text-[#F8FAFC] focus:outline-none focus:border-[#F5B700]"
                >
                  <option value="society">Society</option>
                  <option value="campo">Campo</option>
                  <option value="futsal">Futsal</option>
                </select>
              </div>
            </div>

            <div className="rounded-xl bg-[#0B0E14] border border-[#232B3A] p-3.5 space-y-1.5 text-xs">
              <p className="font-bold text-[#F5B700]">
                Regras automáticas · {MODALITY_RULES[champModality].label} ({MODALITY_RULES[champModality].playersPerSide})
              </p>
              <p className="text-[#94A3B8] leading-relaxed">
                Duração: <strong className="text-[#F8FAFC]">2 tempos de {MODALITY_RULES[champModality].halfMinutes} min</strong> + {MODALITY_RULES[champModality].halftimeMinutes} min de intervalo · Espaçamento entre jogos: <strong className="text-[#10B981]">{MODALITY_RULES[champModality].warmupBufferMinutes} min</strong> para entrada e aquecimento.
              </p>
              <p className="text-[#94A3B8] leading-relaxed">
                Lado esquerdo (<strong className="text-[#F5B700]">Mandante</strong>): 2 coletes obrigatórios · Lado direito (<strong className="text-[#F8FAFC]">Visitante</strong>): 1 colete · Rotatividade automática entre jogos.
              </p>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#94A3B8] mb-1.5">
                Dias previstos das rodadas (Calendário Brasil · BRT)
              </label>
              <div className="grid grid-cols-7 gap-1">
                {DAYS_OF_WEEK.map((d) => {
                  const active = champDays.includes(d.key);
                  return (
                    <button
                      key={d.key}
                      type="button"
                      onClick={() => toggleDay(d.key)}
                      className={`min-h-[44px] rounded-xl text-xs font-semibold border ${
                        active
                          ? 'bg-[#10B981]/20 border-[#10B981] text-[#10B981]'
                          : 'bg-[#0B0E14] border-[#232B3A] text-[#94A3B8]'
                      }`}
                    >
                      {d.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#94A3B8] mb-1.5">
                Limite de jogos por dia selecionado (3 a 12 jogos)
              </label>
              <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-7 gap-2">
                {[3, 4, 5, 6, 8, 10, 12].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setChampMaxPerDay(n)}
                    className={`min-h-[42px] rounded-xl text-xs font-bold border ${
                      champMaxPerDay === n
                        ? 'bg-[#F5B700] text-[#0B0E14] border-[#F5B700]'
                        : 'bg-[#0B0E14] text-[#94A3B8] border-[#232B3A]'
                    }`}
                  >
                    {n}/dia
                  </button>
                ))}
              </div>
            </div>

            {createAccessMode === 'private_invite' && (
              <div className="rounded-xl bg-[#0B0E14] border border-[#F5B700]/40 px-3.5 py-2.5 text-xs text-[#94A3B8] leading-relaxed">
                Ao criar este campeonato privado, um <strong className="text-[#F5B700]">link único permanente</strong> será gerado para você enviar direto no WhatsApp. Todos os times que receberem poderão entrar enquanto houver vagas. A responsabilidade pela divulgação é do criador; usuários Master podem excluir qualquer time indevido antes do início da tabela.
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-[#94A3B8] mb-1">
                Regras rápidas ou premiação (opcional)
              </label>
              <textarea
                rows={2}
                maxLength={LIMITS.CHAMP_DESC_MAX}
                value={champDesc}
                onChange={(e) => setChampDesc(e.target.value)}
                placeholder="Ex.: Jogos aos finais de semana, troféu para campeão e artilheiro."
                className="w-full p-3 rounded-xl bg-[#0B0E14] border border-[#232B3A] text-sm text-[#F8FAFC] placeholder:text-[#94A3B8]/60 focus:outline-none focus:border-[#F5B700] resize-none"
              />
            </div>

            {createError && (
              <p className="text-xs text-[#EF4444] bg-[#EF4444]/10 border border-[#EF4444]/30 rounded-xl p-3">
                {createError}
              </p>
            )}

            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="w-1/3 min-h-[48px] rounded-xl bg-[#0B0E14] border border-[#232B3A] text-[#F8FAFC] font-semibold text-sm flex items-center justify-center gap-1.5"
              >
                <ArrowLeft className="w-4 h-4" />
                Voltar
              </button>
              <button
                type="submit"
                disabled={busyAction}
                className="flex-1 min-h-[48px] rounded-xl bg-[#F5B700] text-[#0B0E14] font-bold text-sm hover:bg-[#D9A300] disabled:opacity-60"
              >
                {busyAction ? 'Publicando...' : 'Publicar Campeonato'}
              </button>
            </div>
          </form>
        </div>
      )}

      {renderDeleteChampModal()}
    </div>
  );
}
