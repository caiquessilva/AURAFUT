import { useCallback, useEffect, useRef, useState } from 'react';
import { APIProvider } from '@vis.gl/react-google-maps';
import {
  onAuthStateChanged,
  sendEmailVerification,
  signInWithPopup,
  signOut,
  User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  ArrowLeft,
  Home,
  Trophy,
  Calendar,
  Bell,
  LogOut,
  Shuffle,
  Sliders,
  Users,
  Moon,
  Sun,
  Menu,
  ChevronRight,
  Search,
} from 'lucide-react';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
  testConnection,
} from './lib/firebase';
import {
  AppGlobalConfig,
  AppNotification,
  Challenge,
  Championship,
  DEFAULT_APP_CONFIG,
  MatchItem,
  Team,
  UserPrivate,
  UserPublic,
} from './types';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AuthView } from './components/AuthView';
import { TeamSetupView } from './components/TeamSetupView';
import { HomeView } from './components/HomeView';
import { ChampionshipsView } from './components/ChampionshipsView';
import { MatchesAgendaView } from './components/MatchesAgendaView';
import {
  ChampStatusFilter,
  getActiveBreadcrumb,
  GroupedNavPanel,
  MobileNavDrawer,
} from './components/GroupedNavShell';
import { NotificationsView } from './components/NotificationsView';
import { AdminConsoleView } from './components/AdminConsoleView';
import { AuraTeamsView } from './components/AuraTeamsView';
import { UpdatesLogView } from './components/UpdatesLogView';
import { SponsorsView } from './components/SponsorsView';
import { RachaoView } from './components/RachaoView';
import { QuickSearchModal } from './components/QuickSearchModal';
import { BrandLogo } from './components/BrandLogo';
import { ThemeToggle } from './components/ThemeToggle';
import { OfflineIndicator } from './components/OfflineIndicator';
import { ChampionshipListSkeleton } from './components/Skeletons';
import { NewYear2027Banner, NewYear2027Fireworks } from './components/NewYear2027Overlay';
import { useTheme } from './lib/theme';
import {
  loadLocalReminderPrefs,
  syncUpcomingMatchReminders,
} from './lib/matchReminders';
import {
  generateSafeId,
  isRootOwnerEmail,
  isValidEmail,
  LIMITS,
  parsePrivateInviteToken,
  sanitizeText,
} from './lib/validation';
import { GOOGLE_MAPS_API_KEY } from './lib/maps';
import { enrollFictionalTeamsInChampionship } from './lib/sampleTeams';

type NavTab = 'home' | 'championships' | 'rachao' | 'agenda' | 'teams' | 'notifications' | 'sponsors' | 'updates' | 'admin' | 'team-setup';

function ArenaAppContent() {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [loadingData, setLoadingData] = useState(false);
  const [workspaceError, setWorkspaceError] = useState<string | null>(null);
  const inFlightWorkspaceRef = useRef<{ uid: string; promise: Promise<void> } | null>(null);

  const [userPublic, setUserPublic] = useState<UserPublic | null>(null);
  const [userPrivate, setUserPrivate] = useState<UserPrivate | null>(null);
  const [teamsMap, setTeamsMap] = useState<Record<string, Team>>({});
  const [championships, setChampionships] = useState<Championship[]>([]);
  const [myMatches, setMyMatches] = useState<MatchItem[]>([]);
  const [leagueMatches, setLeagueMatches] = useState<MatchItem[]>([]);
  const [challenges, setChallenges] = useState<Challenge[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);

  const [activeTab, setActiveTab] = useState<NavTab>('home');
  const [tabHistory, setTabHistory] = useState<NavTab[]>([]);
  const [initialChampId, setInitialChampId] = useState<string | null>(null);
  const [initialChampFilter, setInitialChampFilter] = useState<ChampStatusFilter | null>(null);
  const [activeChampFilter, setActiveChampFilter] = useState<ChampStatusFilter>('open');
  const [initialOpenCreateChamp, setInitialOpenCreateChamp] = useState(false);
  const [initialInviteCode, setInitialInviteCode] = useState<string | null>(null);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [quickSearchOpen, setQuickSearchOpen] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setQuickSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);
  const [isAuraAuthorized, setIsAuraAuthorized] = useState(false);
  const [auraModeActive, setAuraModeActive] = useState(false);
  const [rootEmailVerified, setRootEmailVerified] = useState(false);
  const [sendingRootVerify, setSendingRootVerify] = useState(false);
  const [checkingRootVerify, setCheckingRootVerify] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [publicBrowseMode, setPublicBrowseMode] = useState(false);
  const [publicLoading, setPublicLoading] = useState(false);
  const { theme, setTheme } = useTheme();

  const navigateTo = useCallback(
    (nextTab: NavTab) => {
      if (nextTab === activeTab) return;
      setTabHistory((prev) => [...prev.slice(-9), activeTab]);
      setActiveTab(nextTab);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [activeTab]
  );

  const goBack = useCallback(() => {
    setTabHistory((prev) => {
      if (prev.length === 0) {
        setActiveTab('home');
        return prev;
      }
      const nextHistory = [...prev];
      const previousTab = nextHistory.pop() || 'home';
      setActiveTab(previousTab);
      return nextHistory;
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  // Admin state (Bearer token kept strictly in React memory)
  const [appConfig, setAppConfig] = useState<AppGlobalConfig>(DEFAULT_APP_CONFIG);
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [adminUsername, setAdminUsername] = useState<string | null>(null);
  const [showHiddenAdminGate, setShowHiddenAdminGate] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.location.hash === '#admin' || window.location.pathname === '/admin';
  });

  const isGlobalAdminSession = Boolean(adminToken);

  const clearAdminUrl = useCallback(() => {
    if (typeof window === 'undefined') return;
    if (window.location.hash === '#admin' || window.location.pathname === '/admin') {
      window.history.replaceState(null, '', '/');
    }
  }, []);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => {
      setToastMsg((prev) => (prev === msg ? null : prev));
    }, 3400);
  }, []);

  useEffect(() => {
    const handleHashChange = () => {
      if (window.location.hash === '#admin' || window.location.pathname === '/admin') {
        if (adminToken) {
          setActiveTab('admin');
          setShowHiddenAdminGate(false);
          clearAdminUrl();
        } else {
          setShowHiddenAdminGate(true);
        }
      }
    };
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, [adminToken, clearAdminUrl]);

  useEffect(() => {
    if (!isGlobalAdminSession && activeTab === 'admin') {
      setActiveTab('home');
    }
    if (!isGlobalAdminSession && !isAuraAuthorized && activeTab === 'teams') {
      setActiveTab('home');
    }
  }, [isGlobalAdminSession, isAuraAuthorized, activeTab]);

  useEffect(() => {
    fetch('/api/app-config')
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { config?: Partial<AppGlobalConfig> } | null) => {
        if (data?.config) {
          setAppConfig({ ...DEFAULT_APP_CONFIG, ...data.config });
        }
      })
      .catch(() => {});

    testConnection();
    const unsub = onAuthStateChanged(auth, (u) => {
      setFirebaseUser(u);
      setRootEmailVerified(Boolean(u?.emailVerified));
      setAuthReady(true);

      if (u && isRootOwnerEmail(u.email) && !u.emailVerified) {
        u.reload()
          .then(async () => {
            const refreshed = auth.currentUser;
            if (refreshed?.emailVerified) {
              await refreshed.getIdToken(true).catch(() => {});
              setRootEmailVerified(true);
              setIsAuraAuthorized(true);
            }
          })
          .catch(() => {});
      }
    });
    return unsub;
  }, []);

  // Capture Discord-style ?convite=<champId>.<code> deep link and keep it across login / team creation
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const rawInvite = params.get('convite');
    if (!rawInvite) return;
    const parsed = parsePrivateInviteToken(rawInvite);
    if (parsed.champId && parsed.code) {
      try {
        window.sessionStorage.setItem(
          'aurafut_pending_invite',
          JSON.stringify({ champId: parsed.champId, code: parsed.code })
        );
      } catch {}
      showToast('Convite privado detectado! Entre na sua conta para aceitar.');
    }
    params.delete('convite');
    const qs = params.toString();
    const nextUrl = `${window.location.pathname}${qs ? `?${qs}` : ''}${window.location.hash}`;
    window.history.replaceState(null, '', nextUrl);
  }, [showToast]);

  const loadPublicChampionships = useCallback(async () => {
    setPublicLoading(true);
    try {
      const [teamsSnap, champsSnap] = await Promise.all([
        getDocs(query(collection(db, 'teams'), limit(200))),
        getDocs(query(collection(db, 'championships'), limit(60))),
      ]);
      const nextTeams: Record<string, Team> = {};
      for (const d of teamsSnap.docs) {
        nextTeams[d.id] = { id: d.id, ...(d.data() as Omit<Team, 'id'>) };
      }
      setTeamsMap(nextTeams);
      setChampionships(
        champsSnap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<Championship, 'id'>),
        }))
      );
    } catch {
      showToast('Não foi possível carregar as tabelas públicas agora. Tente novamente.');
    } finally {
      setPublicLoading(false);
    }
  }, [showToast]);

  // Capture public share link ?champ=<id> or ?view=public
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const sharedChampId = params.get('champ');
    const viewParam = params.get('view');
    if (sharedChampId) {
      setInitialChampId(sharedChampId);
      setPublicBrowseMode(true);
      if (firebaseUser) {
        setActiveTab('championships');
      }
    } else if (viewParam === 'public') {
      setPublicBrowseMode(true);
    }
  }, [firebaseUser]);

  useEffect(() => {
    if (publicBrowseMode && !firebaseUser && !isGlobalAdminSession && championships.length === 0) {
      loadPublicChampionships();
    }
  }, [publicBrowseMode, firebaseUser, isGlobalAdminSession, championships.length, loadPublicChampionships]);

  // Open invited private championship once workspace data finishes loading
  useEffect(() => {
    if (typeof window === 'undefined' || !firebaseUser || loadingData || !userPublic) return;
    let stored: string | null = null;
    try {
      stored = window.sessionStorage.getItem('aurafut_pending_invite');
    } catch {
      return;
    }
    if (!stored) return;
    try {
      const parsed = JSON.parse(stored) as { champId?: string; code?: string };
      if (!parsed.champId || !parsed.code) {
        window.sessionStorage.removeItem('aurafut_pending_invite');
        return;
      }
      setInitialChampId(parsed.champId);
      setInitialInviteCode(parsed.code);
      setActiveTab('championships');
    } catch {
      try {
        window.sessionStorage.removeItem('aurafut_pending_invite');
      } catch {}
    }
  }, [firebaseUser, loadingData, userPublic]);

  const loadNotifications = useCallback(async (uid: string) => {
    try {
      const q = query(
        collection(db, 'notifications'),
        where('recipientUid', '==', uid),
        limit(30)
      );
      const snap = await getDocs(q);
      const items: AppNotification[] = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<AppNotification, 'id'>),
      }));
      items.sort((a, b) => {
        const ta = (a.createdAt as { seconds?: number })?.seconds || 0;
        const tb = (b.createdAt as { seconds?: number })?.seconds || 0;
        return tb - ta;
      });
      setNotifications(items);
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'notifications');
    }
  }, []);

  const loadWorkspaceData = useCallback(
    async (user: User) => {
      if (inFlightWorkspaceRef.current?.uid === user.uid) {
        return inFlightWorkspaceRef.current.promise;
      }

      const task = (async () => {
        setLoadingData(true);
        setWorkspaceError(null);
        try {
          const pubRef = doc(db, 'users', user.uid);
          const privRef = doc(db, 'users', user.uid, 'private', 'info');

          let [pubSnap, privSnap] = await Promise.all([
            getDoc(pubRef),
            getDoc(privRef),
          ]);

          if (!pubSnap.exists() || !privSnap.exists()) {
            const batch = writeBatch(db);
            const safeName = sanitizeText(
              user.displayName || user.email?.split('@')[0] || 'Capitao',
              LIMITS.USERNAME_MAX
            );
            const safeEmail =
              user.email && isValidEmail(user.email)
                ? sanitizeText(user.email, LIMITS.EMAIL_MAX)
                : 'capitao@aurafut.app';

            if (!pubSnap.exists()) {
              batch.set(pubRef, {
                uid: user.uid,
                username: safeName.length >= 2 ? safeName : 'Capitao',
                teamId: '',
                profileMode: 'team_manager',
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
            }
            if (!privSnap.exists()) {
              batch.set(privRef, {
                uid: user.uid,
                email: safeEmail,
                notifyGames: true,
                notifyNewsletter: true,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
            }
            try {
              await batch.commit();
            } catch (commitErr) {
              const [retryPub, retryPriv] = await Promise.all([
                getDoc(pubRef).catch(() => null),
                getDoc(privRef).catch(() => null),
              ]);
              if (!retryPub?.exists() || !retryPriv?.exists()) {
                throw commitErr;
              }
            }
            [pubSnap, privSnap] = await Promise.all([
              getDoc(pubRef),
              getDoc(privRef),
            ]);
          }

          const pubData = pubSnap.data() as UserPublic;
          const privData = privSnap.data() as UserPrivate;
          setUserPublic(pubData);
          setUserPrivate(privData);

        if (pubData.username) {
          user
            .getIdToken()
            .then((idToken) =>
              fetch('/api/auth/sync-username', {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                  Authorization: `Bearer ${idToken}`,
                },
                body: JSON.stringify({ username: pubData.username }),
              })
            )
            .catch(() => {});
        }

        // Restrict AURA championship organization strictly to administrators
        const isRootUser =
          isRootOwnerEmail(user.email) && Boolean(user.emailVerified);
        let isAdminUser = isRootUser || Boolean(adminToken);
        if (!isAdminUser) {
          try {
            const adminSnap = await getDoc(doc(db, 'admins', user.uid)).catch(() => null);
            if (adminSnap?.exists()) {
              isAdminUser = true;
            }
          } catch {
            // Keep isAdminUser false on check failure
          }
        }
        setIsAuraAuthorized(isAdminUser);

        // Fetch teams & championships
        let teamsSnap;
        try {
          teamsSnap = await getDocs(query(collection(db, 'teams'), limit(200)));
        } catch (err) {
          handleFirestoreError(err, OperationType.LIST, 'teams');
        }

        let champsSnap;
        try {
          champsSnap = await getDocs(query(collection(db, 'championships'), limit(60)));
        } catch (err) {
          handleFirestoreError(err, OperationType.LIST, 'championships');
        }

        const nextTeams: Record<string, Team> = {};
        for (const d of teamsSnap.docs) {
          nextTeams[d.id] = { id: d.id, ...(d.data() as Omit<Team, 'id'>) };
        }
        if (pubData.teamId && !nextTeams[pubData.teamId]) {
          const myTeamSnap = await getDoc(doc(db, 'teams', pubData.teamId));
          if (myTeamSnap.exists()) {
            nextTeams[myTeamSnap.id] = {
              id: myTeamSnap.id,
              ...(myTeamSnap.data() as Omit<Team, 'id'>),
            };
          }
        }
        setTeamsMap(nextTeams);

        const nextChamps: Championship[] = champsSnap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<Championship, 'id'>),
        }));

        const activeClub = pubData.teamId ? nextTeams[pubData.teamId] : null;

        // Auto-populate any open "COPA XXXX" championship with fictional teams so the user can immediately inspect the format
        for (let idx = 0; idx < nextChamps.length; idx++) {
          const targetChamp = nextChamps[idx];
          const canManageChamp =
            targetChamp.organizerId === user.uid || Boolean(adminToken);
          if (
            canManageChamp &&
            targetChamp.status === 'open' &&
            targetChamp.teamIds.length < targetChamp.maxTeams &&
            /copa\s*x+/i.test(targetChamp.name)
          ) {
            const fillKey = `arenafc_copa_xxxx_filled_${targetChamp.id}_${targetChamp.maxTeams}`;
            if (!localStorage.getItem(fillKey)) {
              try {
                localStorage.setItem(fillKey, '1');
                const { createdTeams, addedTeamIds, updatedChamp } =
                  await enrollFictionalTeamsInChampionship(
                    user.uid,
                    targetChamp,
                    nextTeams,
                    activeClub
                  );
                for (const ct of createdTeams) {
                  nextTeams[ct.id] = ct;
                }
                if (createdTeams.length > 0) {
                  setTeamsMap({ ...nextTeams });
                }
                if (addedTeamIds.length > 0) {
                  nextChamps[idx] = updatedChamp;
                  showToast(
                    `${addedTeamIds.length} times fictícios incluídos em ${targetChamp.name}!`
                  );
                }
              } catch {
                // Non-fatal
              }
            }
          }
        }

        setChampionships(nextChamps);

        // Fetch matches across active/recent championships for league highlights & team agenda
        const champsToInspect = new Map<string, Championship>();
        for (const c of nextChamps.slice(0, 6)) {
          champsToInspect.set(c.id, c);
        }
        if (pubData.teamId) {
          for (const c of nextChamps.filter((item) => item.teamIds.includes(pubData.teamId)).slice(0, 10)) {
            champsToInspect.set(c.id, c);
          }
        }

        const enrolledChampIds = new Set(
          pubData.teamId
            ? nextChamps.filter((item) => item.teamIds.includes(pubData.teamId)).map((item) => item.id)
            : []
        );

        const inspectedArrays = await Promise.all(
          Array.from(champsToInspect.values()).map(async (c) => {
            try {
              const fetchLimit = enrolledChampIds.has(c.id) ? 2200 : 40;
              const mSnap = await getDocs(
                query(collection(db, `championships/${c.id}/matches`), limit(fetchLimit))
              );
              return mSnap.docs.map((md) => ({
                id: md.id,
                ...(md.data() as Omit<MatchItem, 'id'>),
              }));
            } catch {
              return [];
            }
          })
        );

        const allLoadedMatches = inspectedArrays.flat().sort((a, b) => a.round - b.round);
        setLeagueMatches(allLoadedMatches);

        if (pubData.teamId) {
          setMyMatches(
            allLoadedMatches.filter(
              (m) => m.homeTeamId === pubData.teamId || m.awayTeamId === pubData.teamId
            )
          );
        } else {
          setMyMatches([]);
        }

        // Fetch challenges sent or received by this user
        let sentChalSnap;
        let recvChalSnap;
        try {
          [sentChalSnap, recvChalSnap] = await Promise.all([
            getDocs(
              query(
                collection(db, 'challenges'),
                where('challengerOwnerId', '==', user.uid),
                limit(30)
              )
            ),
            getDocs(
              query(
                collection(db, 'challenges'),
                where('challengedOwnerId', '==', user.uid),
                limit(30)
              )
            ),
          ]);
        } catch (err) {
          handleFirestoreError(err, OperationType.LIST, 'challenges');
        }

        const chalMap: Record<string, Challenge> = {};
        for (const d of [...sentChalSnap.docs, ...recvChalSnap.docs]) {
          chalMap[d.id] = { id: d.id, ...(d.data() as Omit<Challenge, 'id'>) };
        }
        const nextChallenges = Object.values(chalMap);
        setChallenges(nextChallenges);

        await loadNotifications(user.uid);
      } catch (err) {
        console.error('[Workspace Load]', err);
        setWorkspaceError(
          'Não foi possível carregar os dados da sua conta agora. Tente novamente.'
        );
      } finally {
        setLoadingData(false);
        if (inFlightWorkspaceRef.current?.uid === user.uid) {
          inFlightWorkspaceRef.current = null;
        }
      }
      })();

      inFlightWorkspaceRef.current = { uid: user.uid, promise: task };
      return task;
    },
    [loadNotifications, showToast]
  );

  useEffect(() => {
    if (!authReady) return;
    if (!firebaseUser) {
      setUserPublic(null);
      setUserPrivate(null);
      setTeamsMap({});
      setChampionships([]);
      setMyMatches([]);
      setLeagueMatches([]);
      setChallenges([]);
      setNotifications([]);
      setIsAuraAuthorized(false);
      setAuraModeActive(false);
      setRootEmailVerified(false);
      return;
    }
    loadWorkspaceData(firebaseUser);
  }, [authReady, firebaseUser, loadWorkspaceData]);

  async function handleSignOut() {
    if (auth.currentUser) {
      await signOut(auth);
    }
    setAdminToken(null);
    setAdminUsername(null);
    setShowHiddenAdminGate(false);
    clearAdminUrl();
    setActiveTab('home');
    setTabHistory([]);
  }

  async function handleCreateChallenge(input: {
    targetTeam: Team;
    proposedDate: string;
    proposedTime: string;
    location: string;
    locationPlaceId?: string;
    locationLat?: number;
    locationLng?: number;
    message: string;
  }) {
    if (!firebaseUser || !myTeam) return;
    const chalId = generateSafeId('chal');
    const payload: Omit<Challenge, 'id'> = {
      challengerTeamId: myTeam.id,
      challengerTeamName: sanitizeText(myTeam.name, LIMITS.TEAM_NAME_MAX),
      challengerOwnerId: firebaseUser.uid,
      challengedTeamId: input.targetTeam.id,
      challengedTeamName: sanitizeText(input.targetTeam.name, LIMITS.TEAM_NAME_MAX),
      challengedOwnerId: input.targetTeam.ownerId,
      proposedDate: input.proposedDate,
      proposedTime: sanitizeText(input.proposedTime, 16),
      location: sanitizeText(input.location, 100),
      ...(input.locationPlaceId
        ? { locationPlaceId: sanitizeText(input.locationPlaceId, 160) }
        : {}),
      ...(typeof input.locationLat === 'number' &&
      typeof input.locationLng === 'number'
        ? { locationLat: input.locationLat, locationLng: input.locationLng }
        : {}),
      message: sanitizeText(input.message, 200),
      status: 'pending',
    };

    const batch = writeBatch(db);
    batch.set(doc(db, 'challenges', chalId), {
      ...payload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    if (input.targetTeam.ownerId) {
      const notifId = generateSafeId('notif');
      batch.set(doc(db, 'notifications', notifId), {
        recipientUid: input.targetTeam.ownerId,
        senderUid: firebaseUser.uid,
        type: 'match_alert',
        title: `Novo desafio: ${myTeam.name} x ${input.targetTeam.name}`.slice(
          0,
          LIMITS.NOTIF_TITLE_MAX
        ),
        body: `O clube ${myTeam.name} propôs um jogo em ${input.proposedDate} às ${input.proposedTime} (${input.location}).`.slice(
          0,
          LIMITS.NOTIF_BODY_MAX
        ),
        read: false,
        createdAt: serverTimestamp(),
      });
    }

    await batch.commit();
    setChallenges((prev) => [{ id: chalId, ...payload }, ...prev]);
    showToast(`Desafio enviado para ${input.targetTeam.name}!`);
  }

  async function handleRespondChallenge(
    challenge: Challenge,
    decision: 'accepted' | 'declined'
  ) {
    if (!firebaseUser) return;
    try {
      await updateDoc(doc(db, 'challenges', challenge.id), {
        status: decision,
        updatedAt: serverTimestamp(),
      });
      setChallenges((prev) =>
        prev.map((c) => (c.id === challenge.id ? { ...c, status: decision } : c))
      );
      showToast(
        decision === 'accepted'
          ? 'Desafio aceito e adicionado ao calendário!'
          : 'Desafio recusado.'
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `challenges/${challenge.id}`);
    }
  }

  async function handleCancelChallenge(challenge: Challenge) {
    if (!firebaseUser) return;
    try {
      await deleteDoc(doc(db, 'challenges', challenge.id));
      setChallenges((prev) => prev.filter((c) => c.id !== challenge.id));
      showToast('Desafio cancelado.');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `challenges/${challenge.id}`);
    }
  }


  const reminderSyncKeyRef = useRef<string>('');

  useEffect(() => {
    if (!firebaseUser || !userPublic?.teamId || !userPrivate || loadingData) return;
    if (!userPrivate.notifyGames) return;
    const team = teamsMap[userPublic.teamId];
    if (!team || myMatches.length === 0) return;

    const localPrefs = loadLocalReminderPrefs(firebaseUser.uid);
    const reminderDaysBefore: 1 | 2 =
      userPrivate.reminderDaysBefore === 2 || userPrivate.reminderDaysBefore === 1
        ? userPrivate.reminderDaysBefore
        : localPrefs.reminderDaysBefore;

    const syncKey = `${firebaseUser.uid}:${team.id}:${reminderDaysBefore}:${myMatches.length}:${userPrivate.notifyGames}`;
    if (reminderSyncKeyRef.current === syncKey) return;
    reminderSyncKeyRef.current = syncKey;

    syncUpcomingMatchReminders({
      uid: firebaseUser.uid,
      myTeam: team,
      championships,
      myMatches,
      existingNotifications: notifications,
      reminderDaysBefore,
      canWriteCloud: true,
    })
      .then((res) => {
        if (res.createdCount > 0) {
          loadNotifications(firebaseUser.uid).catch(() => {});
        }
      })
      .catch(() => {});
  }, [
    championships,
    firebaseUser,
    loadNotifications,
    loadingData,
    myMatches,
    notifications,
    teamsMap,
    userPrivate,
    userPublic?.teamId,
  ]);

  if (!authReady || (firebaseUser && loadingData && !userPublic)) {
    return (
      <div className="min-h-dvh bg-[#0B0E14] flex flex-col items-center justify-center p-6 text-center pt-safe pb-safe">
        <BrandLogo
          variant="banner"
          className="w-60 max-w-[82vw] aspect-video mb-3 border-[#F5B700]/30"
        />
        <p className="text-xs sm:text-sm text-[#94A3B8] mt-1">Preparando vestiário e dados do clube...</p>
      </div>
    );
  }

  if (showHiddenAdminGate && !isGlobalAdminSession) {
    return (
      <div className="min-h-dvh bg-[#0B0E14] text-[#F8FAFC] px-4 sm:px-6 py-6 pt-safe pb-safe">
        <div className="max-w-5xl mx-auto">
          <AdminConsoleView
            adminToken={adminToken}
            adminUsername={adminUsername}
            appConfig={appConfig}
            teamsMap={teamsMap}
            championships={championships}
            onSetAdminSession={(tok, uname) => {
              setAdminToken(tok);
              setAdminUsername(uname);
              if (tok) {
                setShowHiddenAdminGate(false);
                setActiveTab('admin');
                clearAdminUrl();
              }
            }}
            onUpdateAppConfig={setAppConfig}
            onRefreshDatabase={async () => {
              if (auth.currentUser) await loadWorkspaceData(auth.currentUser);
            }}
            onClose={() => {
              setShowHiddenAdminGate(false);
              clearAdminUrl();
            }}
            onToast={showToast}
          />
        </div>
        {toastMsg && (
          <div className="fixed bottom-[calc(1rem+env(safe-area-inset-bottom,0px))] left-1/2 -translate-x-1/2 z-50 px-4 py-3 rounded-xl bg-[#151B26] border border-[#F5B700]/50 text-xs sm:text-sm font-medium text-[#F8FAFC] shadow-xl max-w-[92vw] sm:max-w-lg text-center">
            {toastMsg}
          </div>
        )}
      </div>
    );
  }

  if (!firebaseUser && !isGlobalAdminSession) {
    if (publicBrowseMode) {
      return (
        <div className="min-h-dvh bg-[#0B0E14] text-[#F8FAFC] flex flex-col">
          <header className="sticky top-0 z-30 border-b border-[#232B3A] bg-[#0B0E14]/92 backdrop-blur-md pt-safe">
            <div className="max-w-5xl mx-auto px-3 sm:px-6 min-h-[56px] py-1.5 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setPublicBrowseMode(false)}
                className="flex items-center gap-2 min-w-0 cursor-pointer min-h-[44px]"
              >
                <BrandLogo variant="mark" className="w-8 h-8 shrink-0" />
                <div className="flex flex-col sm:flex-row sm:items-center sm:gap-2 min-w-0 text-left">
                  <span className="font-display text-lg font-bold text-[#F8FAFC] truncate leading-none">
                    {appConfig.appName}
                  </span>
                  <span className="inline-block w-fit rounded-md px-1.5 py-0.5 mt-0.5 sm:mt-0 text-[10px] font-bold bg-[#10B981]/15 text-[#10B981] shrink-0 leading-none">
                    Modo leitura
                  </span>
                </div>
              </button>

              <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setTheme(theme === 'light' ? 'black' : 'light')}
                  aria-label={theme === 'light' ? 'Ativar modo escuro' : 'Ativar modo claro'}
                  className="min-h-[44px] min-w-[44px] rounded-xl bg-[#151B26] border border-[#232B3A] text-[#F8FAFC] hover:border-[#F5B700]/50 flex items-center justify-center transition-colors cursor-pointer"
                >
                  {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4 text-[#F5B700]" />}
                </button>
                <button
                  type="button"
                  onClick={() => setPublicBrowseMode(false)}
                  className="min-h-[44px] px-3 sm:px-4 rounded-xl bg-[#F5B700] text-[#0B0E14] text-xs font-extrabold hover:bg-[#D9A300] whitespace-nowrap transition-colors cursor-pointer"
                >
                  Entrar / Criar Time
                </button>
              </div>
            </div>
          </header>

          <main className="flex-1 max-w-5xl w-full mx-auto px-3 sm:px-6 py-4 sm:py-5 pb-safe">
            {publicLoading && championships.length === 0 ? (
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <div className="h-7 w-40 rounded-lg bg-[var(--app-surface-hover)] animate-pulse" />
                  <div className="h-4 w-72 max-w-full rounded-lg bg-[var(--app-surface-hover)] animate-pulse" />
                </div>
                <ChampionshipListSkeleton count={3} />
              </div>
            ) : (
              <ChampionshipsView
                uid=""
                myTeam={null}
                championships={championships}
                teamsMap={teamsMap}
                appConfig={appConfig}
                isAdmin={false}
                isRootAdmin={false}
                isChampionshipProMode={false}
                canCreateChampionships={false}
                initialSelectedChampId={initialChampId}
                onClearInitialChampId={() => setInitialChampId(null)}
                publicMode={true}
                onRequestSignIn={() => setPublicBrowseMode(false)}
                onRefreshData={loadPublicChampionships}
                onRequireTeamSetup={() => setPublicBrowseMode(false)}
                onBack={() => setPublicBrowseMode(false)}
                onGoHome={() => setPublicBrowseMode(false)}
                onToast={showToast}
              />
            )}
          </main>

          {toastMsg && (
            <div
              role="status"
              aria-live="polite"
              className="fixed bottom-[calc(1rem+env(safe-area-inset-bottom,0px))] left-1/2 -translate-x-1/2 z-50 px-4 py-3 rounded-xl bg-[#151B26] border border-[#F5B700]/55 text-xs sm:text-sm font-semibold text-[#F8FAFC] shadow-2xl max-w-[92vw] sm:max-w-lg text-center"
            >
              {toastMsg}
            </div>
          )}
        </div>
      );
    }

    return (
      <AuthView
        appConfig={appConfig}
        onOpenPublicChampionships={() => {
          setPublicBrowseMode(true);
          loadPublicChampionships();
        }}
        onOpenAdmin={() => {
          setShowHiddenAdminGate(true);
          showToast('Primeiro acesso: defina e confirme sua senha global abaixo para ativar o admin.');
        }}
        onAdminAuthenticated={(tok, uname) => {
          setAdminToken(tok);
          setAdminUsername(uname);
          setShowHiddenAdminGate(false);
          setActiveTab('admin');
          clearAdminUrl();
          if (auth.currentUser) loadWorkspaceData(auth.currentUser);
        }}
        onAuthenticated={() => {
          setPublicBrowseMode(false);
          setActiveTab('home');
          setTabHistory([]);
          if (auth.currentUser) loadWorkspaceData(auth.currentUser);
        }}
      />
    );
  }

  const effectiveUserPublic: UserPublic = userPublic || {
    uid: firebaseUser?.uid || 'global_admin',
    username: adminUsername || 'admin',
    teamId: '',
  };

  const effectiveUserPrivate: UserPrivate = userPrivate || {
    uid: firebaseUser?.uid || 'global_admin',
    email: firebaseUser?.email || '',
    notifyGames: false,
    notifyNewsletter: false,
  };

  const myTeam = effectiveUserPublic.teamId ? teamsMap[effectiveUserPublic.teamId] || null : null;

  if (firebaseUser && (!userPublic || !userPrivate)) {
    return (
      <div className="min-h-dvh bg-[#0B0E14] text-[#F8FAFC] flex items-center justify-center p-6 pt-safe pb-safe">
        <div className="w-full max-w-sm rounded-2xl bg-[#151B26] border border-[#232B3A] p-6 text-center space-y-4">
          <div className="flex justify-center">
            <BrandLogo variant="mark" className="w-12 h-12" />
          </div>
          {workspaceError && !loadingData ? (
            <>
              <p className="text-sm font-semibold text-[#F8FAFC]">{workspaceError}</p>
              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  onClick={() => loadWorkspaceData(firebaseUser)}
                  className="w-full min-h-[46px] rounded-xl bg-[#F5B700] hover:bg-[#D9A300] text-[#0B0E14] font-bold text-sm transition-colors cursor-pointer"
                >
                  Tentar novamente
                </button>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="w-full min-h-[42px] rounded-xl bg-[#0B0E14] border border-[#232B3A] text-[#94A3B8] hover:text-[#F8FAFC] font-semibold text-xs transition-colors cursor-pointer"
                >
                  Voltar para tela de login
                </button>
              </div>
            </>
          ) : (
            <p className="text-xs sm:text-sm text-[#94A3B8]">
              Preparando sua conta...
            </p>
          )}
        </div>
      </div>
    );
  }

  const isVerifiedRootOwner = Boolean(
    firebaseUser &&
      isRootOwnerEmail(firebaseUser.email) &&
      (rootEmailVerified || firebaseUser.emailVerified)
  );
  const needsRootEmailVerification = Boolean(
    firebaseUser &&
      isRootOwnerEmail(firebaseUser.email) &&
      !rootEmailVerified &&
      !firebaseUser.emailVerified
  );
  const canAccessAura = isAuraAuthorized || isGlobalAdminSession || isVerifiedRootOwner;
  const isAuraTabActive = auraModeActive && canAccessAura;
  const canCreateChampionships = canAccessAura;
  const registeredTeamsCount = Object.values(teamsMap).filter(
    (t) => !t.id.startsWith('demo_')
  ).length;
  const unreadCount = notifications.filter((n) => !n.read).length;

  const profileDisplayName =
    myTeam?.name || effectiveUserPublic.username || firebaseUser?.displayName || 'Usuário';
  const profileRoleLabel = canAccessAura
    ? 'Administrador'
    : myTeam
    ? 'Gestor de Time'
    : 'Jogador';
  const breadcrumb = getActiveBreadcrumb(
    activeTab,
    activeChampFilter,
    Boolean(myTeam && myTeam.ownerId === effectiveUserPublic.uid)
  );

  const openChampionshipsWithFilter = (status: ChampStatusFilter) => {
    setInitialChampId(null);
    setActiveChampFilter(status);
    setInitialChampFilter(status);
    setInitialOpenCreateChamp(false);
    navigateTo('championships');
  };

  const handlePrimarySidebarAction = () => {
    if (canCreateChampionships) {
      setInitialChampId(null);
      setActiveChampFilter('open');
      setInitialChampFilter('open');
      setInitialOpenCreateChamp(true);
      navigateTo('championships');
      return;
    }
    if (myTeam) {
      openChampionshipsWithFilter('open');
      return;
    }
    if (!firebaseUser) {
      navigateTo('admin');
      showToast('Conecte sua conta Google Admin para criar ou editar times na nuvem.');
      return;
    }
    navigateTo('team-setup');
  };

  const handleCreateOrEditTeamFromNav = () => {
    if (!firebaseUser) {
      navigateTo('admin');
      showToast('Conecte sua conta Google Admin para criar ou editar times na nuvem.');
      return;
    }
    navigateTo('team-setup');
  };

  const navPanelProps = {
    appName: appConfig.appName,
    activeTab,
    activeChampFilter,
    unreadCount,
    canAccessAura,
    canCreateChampionships,
    isGlobalAdminSession,
    hasTeam: Boolean(myTeam),
    myTeam,
    displayName: profileDisplayName,
    roleLabel: profileRoleLabel,
    onNavigateHome: () => navigateTo('home'),
    onNavigateTab: (tab: NavTab) => {
      if (tab === 'championships') {
        openChampionshipsWithFilter(activeChampFilter);
        return;
      }
      navigateTo(tab);
    },
    onOpenChampionshipsFilter: openChampionshipsWithFilter,
    onPrimaryAction: handlePrimarySidebarAction,
    onCreateOrEditTeam: handleCreateOrEditTeamFromNav,
    onSignOut: handleSignOut,
  };

  return (
    <div className="min-h-dvh max-w-full overflow-x-clip bg-[var(--app-bg)] text-[var(--app-text)] flex flex-col lg:flex-row">
      {/* Desktop Sticky Flush Sidebar Rail (lg+) */}
      <aside
        aria-label="Navegação lateral agrupada"
        className="hidden lg:flex lg:flex-col lg:w-[248px] lg:shrink-0 sticky top-0 h-dvh bg-[var(--app-bg-soft)] border-r border-[var(--app-border)]"
      >
        <GroupedNavPanel {...navPanelProps} />
      </aside>

      {/* Mobile & Tablet Slide-Over Grouped Drawer (< lg) */}
      <MobileNavDrawer
        {...navPanelProps}
        open={mobileNavOpen}
        onClose={() => setMobileNavOpen(false)}
      />

      {/* Right Column: Compact Top Header + Main Content */}
      <div className="flex-1 min-w-0 max-w-full flex flex-col app-main-pb">
        {/* Cross-Platform Top Bar (safe-area aware for iOS notch, Android & PC) */}
        <header className="aura-header-rim sticky top-0 z-30 pt-safe px-safe bg-[var(--app-header-bg)] backdrop-blur-xl border-b border-[var(--app-border)]">
          <div className="w-full max-w-6xl mx-auto h-[52px] lg:h-[60px] px-2.5 sm:px-6 flex items-center justify-between gap-1.5 sm:gap-3">
            {/* Left: Mobile menu button + brand | Desktop breadcrumb */}
            <div className="flex items-center gap-1 sm:gap-2 min-w-0">
              <button
                type="button"
                onClick={() => setMobileNavOpen(true)}
                aria-label="Abrir menu"
                className="lg:hidden min-h-[44px] min-w-[44px] rounded-lg flex items-center justify-center text-[var(--app-text)] hover:bg-[var(--app-surface-hover)] transition-colors shrink-0 cursor-pointer"
              >
                <Menu className="w-[20px] h-[20px]" strokeWidth={2} />
              </button>

              {activeTab !== 'home' && (
                <button
                  type="button"
                  onClick={goBack}
                  aria-label="Voltar para página anterior"
                  className="h-8 w-8 sm:h-9 sm:w-9 rounded-lg flex items-center justify-center text-[var(--app-muted)] hover:text-[var(--app-text)] hover:bg-[var(--app-surface-hover)] transition-colors shrink-0 cursor-pointer"
                >
                  <ArrowLeft className="w-[16px] h-[16px]" strokeWidth={2} />
                </button>
              )}

              {/* Brand wordmark shown on mobile/tablet where sidebar is hidden */}
              <a
                href="#home"
                onClick={(e) => {
                  e.preventDefault();
                  navigateTo('home');
                }}
                aria-label={appConfig.appName}
                className="aura-wordmark lg:hidden whitespace-nowrap shrink-0 ml-0.5 min-w-0"
              >
                <span className="aura-wordmark-text text-[15px] min-[380px]:text-[18px] min-[420px]:text-[20px]">
                  {appConfig.appName}
                </span>
                <span className="aura-wordmark-track" aria-hidden="true">
                  <span className="aura-wordmark-beam" />
                </span>
              </a>

              {/* Desktop clean breadcrumb trail */}
              <div className="hidden lg:flex items-center gap-1.5 text-sm min-w-0 ml-1">
                <span className="text-[var(--app-muted)] font-medium whitespace-nowrap">
                  {breadcrumb.group}
                </span>
                <ChevronRight className="w-3.5 h-3.5 text-[var(--app-muted)] shrink-0" />
                <span className="text-[var(--app-text)] font-bold truncate whitespace-nowrap">
                  {breadcrumb.page}
                </span>
              </div>
            </div>

            {/* Right: Quick search, theme toggle & concise sign-out action */}
            <div className="flex items-center gap-1 sm:gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setQuickSearchOpen(true)}
                aria-label="Buscar campeonato, time ou jogo"
                title="Buscar (Ctrl+K)"
                className="h-8 w-8 sm:w-auto sm:h-[38px] sm:px-3 rounded-xl bg-[var(--app-surface)] border border-[var(--app-border)] hover:border-[#F5B700]/45 text-[var(--app-muted)] hover:text-[var(--app-text)] flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Search className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                <span className="hidden md:inline text-xs font-medium">Buscar...</span>
                <kbd className="hidden lg:inline-flex items-center rounded border border-[var(--app-border)] px-1.5 py-0.5 text-[10px] font-mono text-[var(--app-muted)] leading-none">
                  Ctrl K
                </kbd>
              </button>
              <ThemeToggle theme={theme} onChange={setTheme} compact />
              <button
                type="button"
                onClick={handleSignOut}
                aria-label="Sair da conta"
                title="Sair"
                className="hidden sm:flex h-[38px] px-3 rounded-xl bg-[var(--app-surface)] border border-[var(--app-border)] text-xs font-semibold text-[var(--app-text)] items-center justify-center gap-1.5 hover:border-[#F5B700]/45 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5 text-[var(--app-muted)] shrink-0" />
                <span>Sair</span>
              </button>
            </div>
          </div>
        </header>

        {appConfig.announcementBanner && (
          <div className="bg-[var(--app-surface)] border-b border-[#F5B700]/30 px-3 py-2 text-center text-xs sm:text-sm font-medium text-[var(--app-text)] break-words">
            {appConfig.announcementBanner}
          </div>
        )}

        {/* Main Content Container */}
        <main className="flex-1 w-full max-w-6xl min-w-0 mx-auto px-page-safe pt-2.5 sm:pt-5 overflow-x-clip">
        <div key={activeTab} className="aura-page-enter">
        {needsRootEmailVerification && firebaseUser && (
          <div className="mb-5 rounded-2xl bg-[#151B26] border border-[#F5B700]/55 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="min-w-0 space-y-1">
              <p className="text-xs sm:text-sm font-bold text-[#F5B700]">
                Confirme seu e-mail para liberar todas as permissões de administrador
              </p>
              <p className="text-xs text-[#CBD5E1] leading-relaxed">
                A conta <strong>{firebaseUser.email}</strong> precisa estar confirmada para editar e excluir campeonatos. Abra o link enviado para sua caixa de entrada (ou spam) — ou saia e entre pelo botão <strong>Entrar com Google</strong>, que já confirma na hora.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={sendingRootVerify}
                onClick={async () => {
                  setSendingRootVerify(true);
                  try {
                    await sendEmailVerification(firebaseUser);
                    showToast('Link de confirmação reenviado! Confira sua caixa de entrada e spam.');
                  } catch {
                    showToast('Aguarde alguns instantes antes de reenviar outro link.');
                  } finally {
                    setSendingRootVerify(false);
                  }
                }}
                className="min-h-[40px] px-3.5 rounded-xl bg-[#0B0E14] border border-[#232B3A] hover:border-[#F5B700]/55 text-[#F8FAFC] text-xs font-bold whitespace-nowrap cursor-pointer disabled:opacity-50"
              >
                {sendingRootVerify ? 'Enviando...' : 'Reenviar link'}
              </button>
              <button
                type="button"
                disabled={checkingRootVerify}
                onClick={async () => {
                  setCheckingRootVerify(true);
                  try {
                    await firebaseUser.reload();
                    const refreshed = auth.currentUser;
                    if (refreshed?.emailVerified) {
                      await refreshed.getIdToken(true);
                      setRootEmailVerified(true);
                      setIsAuraAuthorized(true);
                      await loadWorkspaceData(refreshed);
                      showToast('E-mail confirmado! Permissões totais liberadas.');
                    } else {
                      showToast('Ainda não foi confirmado. Abra o link no seu Gmail e toque novamente.');
                    }
                  } catch {
                    showToast('Não foi possível verificar agora. Tente novamente.');
                  } finally {
                    setCheckingRootVerify(false);
                  }
                }}
                className="min-h-[40px] px-4 rounded-xl bg-[#F5B700] hover:bg-[#D9A300] text-[#0B0E14] text-xs font-bold whitespace-nowrap cursor-pointer disabled:opacity-50"
              >
                {checkingRootVerify ? 'Verificando...' : 'Já confirmei'}
              </button>
            </div>
          </div>
        )}

        {isGlobalAdminSession && !firebaseUser && activeTab !== 'admin' && (
          <div className="mb-5 rounded-2xl bg-[#151B26] border border-[#F5B700]/45 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-bold text-[#F5B700]">
                Sessão Admin Global ativa · {adminUsername || 'admin'}
              </p>
              <p className="text-xs text-[#94A3B8] mt-0.5">
                Conecte sua conta Google administradora para carregar e editar todos os times, campeonatos e placares na nuvem.
              </p>
            </div>
            <button
              type="button"
              onClick={async () => {
                try {
                  const cred = await signInWithPopup(auth, googleProvider);
                  await loadWorkspaceData(cred.user);
                  showToast('Banco em nuvem sincronizado com o modo Admin!');
                } catch (err: unknown) {
                  const code = (err as { code?: string })?.code || '';
                  console.error('[Admin Banner Google Sign-In]', code || 'unknown', err);
                  showToast(
                    code === 'auth/popup-blocked'
                      ? 'Pop-up bloqueado pelo navegador. Permita pop-ups e tente novamente.'
                      : code === 'auth/unauthorized-domain'
                      ? 'Domínio não autorizado no Firebase Authentication.'
                      : code
                      ? `Não foi possível conectar com o Google Admin (${code}).`
                      : 'Não foi possível conectar com o Google Admin.'
                  );
                }
              }}
              className="min-h-[40px] px-4 rounded-xl bg-[#F5B700] hover:bg-[#D9A300] text-[#0B0E14] text-xs font-bold whitespace-nowrap shrink-0 transition-colors"
            >
              Conectar Google Admin
            </button>
          </div>
        )}

        {activeTab === 'home' && (
          <HomeView
            uid={effectiveUserPublic.uid}
            userPublic={effectiveUserPublic}
            team={myTeam}
            teamsMap={teamsMap}
            championships={championships}
            myMatches={myMatches}
            leagueMatches={leagueMatches}
            registeredTeamsCount={registeredTeamsCount}
            unreadCount={unreadCount}
            isAuraAuthorized={canAccessAura}
            auraModeActive={isAuraTabActive}
            onSwitchAuraMode={(active) => {
              setAuraModeActive(active && canAccessAura);
            }}
            onCreateTeam={() => {
              if (!firebaseUser) {
                navigateTo('admin');
                showToast('Conecte sua conta Google Admin para criar ou editar times na nuvem.');
                return;
              }
              navigateTo('team-setup');
            }}
            onEditTeam={() => handleCreateOrEditTeamFromNav()}
            onOpenTeamsDirectory={() => navigateTo('teams')}
            onOpenChampionships={() => {
              setInitialChampId(null);
              setInitialChampFilter('open');
              setInitialOpenCreateChamp(false);
              navigateTo('championships');
            }}
            onOpenOpenChampionships={() => {
              setInitialChampId(null);
              setInitialChampFilter('open');
              setInitialOpenCreateChamp(false);
              navigateTo('championships');
            }}
            onOpenChampionship={(champId) => {
              setInitialChampId(champId);
              setInitialOpenCreateChamp(false);
              navigateTo('championships');
            }}
            onCreateChampionship={() => {
              if (!canCreateChampionships) {
                showToast('Apenas administradores podem criar campeonatos.');
                return;
              }
              setInitialChampId(null);
              setInitialChampFilter('open');
              setInitialOpenCreateChamp(true);
              navigateTo('championships');
            }}
            onOpenAgenda={() => navigateTo('agenda')}
            onOpenNotifications={() => navigateTo('notifications')}
            onOpenSponsors={() => navigateTo('sponsors')}
            onOpenRachao={() => navigateTo('rachao')}
            onToast={showToast}
          />
        )}

        {activeTab === 'teams' && canAccessAura && (
          <AuraTeamsView
            myTeam={myTeam}
            teamsMap={teamsMap}
            leagueMatches={leagueMatches}
            onBack={goBack}
          />
        )}

        {activeTab === 'championships' && (
          <ChampionshipsView
            uid={effectiveUserPublic.uid}
            myTeam={myTeam}
            championships={championships}
            teamsMap={teamsMap}
            appConfig={appConfig}
            isAdmin={canAccessAura}
            isRootAdmin={isVerifiedRootOwner}
            isChampionshipProMode={isAuraTabActive}
            canCreateChampionships={canCreateChampionships}
            initialSelectedChampId={initialChampId}
            onClearInitialChampId={() => setInitialChampId(null)}
            initialFilter={initialChampFilter}
            onClearInitialFilter={() => setInitialChampFilter(null)}
            initialOpenCreate={initialOpenCreateChamp}
            onClearInitialOpenCreate={() => setInitialOpenCreateChamp(false)}
            initialInviteCode={initialInviteCode}
            onClearInitialInviteCode={() => setInitialInviteCode(null)}
            onRefreshData={async () => {
              if (firebaseUser) await loadWorkspaceData(firebaseUser);
            }}
            onRequireTeamSetup={() => {
              if (!firebaseUser) {
                navigateTo('admin');
                showToast('Conecte sua conta Google Admin para gerenciar clubes e torneios.');
                return;
              }
              navigateTo('team-setup');
            }}
            onBack={goBack}
            onGoHome={() => navigateTo('home')}
            onToast={showToast}
          />
        )}

        {activeTab === 'agenda' && (
          <MatchesAgendaView
            myTeam={myTeam}
            championships={championships}
            myMatches={myMatches}
            challenges={challenges}
            teamsMap={teamsMap}
            onBack={goBack}
            onOpenChampionship={(champId) => {
              setInitialChampId(champId);
              navigateTo('championships');
            }}
            onOpenChampionships={() => {
              setInitialChampId(null);
              navigateTo('championships');
            }}
            onRequireTeamSetup={() => {
              if (!firebaseUser) {
                navigateTo('admin');
                showToast('Conecte sua conta Google Admin para cadastrar equipes.');
                return;
              }
              navigateTo('team-setup');
            }}
            onToast={showToast}
          />
        )}

        {activeTab === 'notifications' && (
          <NotificationsView
            uid={effectiveUserPublic.uid}
            userPrivate={effectiveUserPrivate}
            myTeam={myTeam}
            championships={championships}
            myMatches={myMatches}
            notifications={notifications}
            onRefreshNotifications={async () => {
              if (firebaseUser) await loadNotifications(firebaseUser.uid);
            }}
            onUpdatePrivate={(updated) => setUserPrivate(updated)}
            onOpenChampionship={(champId) => {
              setInitialChampId(champId);
              navigateTo('championships');
            }}
            onBack={goBack}
            onToast={showToast}
          />
        )}

        {activeTab === 'sponsors' && (
          <SponsorsView appName={appConfig.appName} onBack={goBack} />
        )}

        {activeTab === 'rachao' && (
          <RachaoView
            uid={effectiveUserPublic.uid}
            userPublic={effectiveUserPublic}
            isAdmin={isAuraAuthorized || isGlobalAdminSession}
            onBack={goBack}
            onToast={showToast}
          />
        )}

        {activeTab === 'updates' && (
          <UpdatesLogView
            onBack={goBack}
            isAdmin={canAccessAura}
            getAuthToken={async () => {
              if (adminToken) return adminToken;
              if (firebaseUser) return firebaseUser.getIdToken();
              return null;
            }}
            onToast={showToast}
          />
        )}

        {activeTab === 'admin' && isGlobalAdminSession && (
          <AdminConsoleView
            adminToken={adminToken}
            adminUsername={adminUsername}
            appConfig={appConfig}
            teamsMap={teamsMap}
            championships={championships}
            onSetAdminSession={(tok, uname) => {
              setAdminToken(tok);
              setAdminUsername(uname);
              if (!tok) {
                setActiveTab('home');
                clearAdminUrl();
              }
            }}
            onUpdateAppConfig={setAppConfig}
            onRefreshDatabase={async () => {
              if (auth.currentUser) await loadWorkspaceData(auth.currentUser);
            }}
            onBack={goBack}
            onToast={showToast}
          />
        )}
        {activeTab === 'team-setup' && firebaseUser && (
          <TeamSetupView
            embedded
            uid={firebaseUser.uid}
            username={effectiveUserPublic.username}
            existingTeam={
              myTeam && myTeam.ownerId === effectiveUserPublic.uid ? myTeam : undefined
            }
            cancelLabel="Voltar"
            onCancel={goBack}
            onSaved={(savedTeam) => {
              const wasEditing = Boolean(myTeam && myTeam.ownerId === effectiveUserPublic.uid);
              setTeamsMap((prev) => ({ ...prev, [savedTeam.id]: savedTeam }));
              if (!wasEditing) {
                setUserPublic((prev) =>
                  prev
                    ? { ...prev, teamId: savedTeam.id, profileMode: 'team_manager' }
                    : prev
                );
              }
              setActiveTab('home');
              setTabHistory([]);
              window.scrollTo({ top: 0, behavior: 'smooth' });
              showToast(
                wasEditing ? 'Dados do time atualizados!' : 'Time cadastrado com sucesso!'
              );
              loadWorkspaceData(firebaseUser);
            }}
          />
        )}
        </div>
        </main>
      </div>

      {/* Mobile & Tablet Fixed Bottom Tab Bar (Thumb Zone, 5 clean tabs incl. Grupos drawer trigger) */}
      <nav
        aria-label="Navegação principal"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 app-bottom-nav bg-[var(--app-nav-bg)] backdrop-blur-xl border-t border-[var(--app-border)] grid grid-cols-5 items-stretch"
      >
        {(
          [
            {
              id: 'home',
              label: 'Início',
              Icon: Home,
              badge: 0,
              active: activeTab === 'home',
              onPress: () => navigateTo('home'),
            },
            {
              id: 'championships',
              label: 'Torneios',
              Icon: Trophy,
              badge: 0,
              active: activeTab === 'championships',
              onPress: () => openChampionshipsWithFilter(activeChampFilter),
            },
            isAuraTabActive
              ? {
                  id: 'teams',
                  label: 'Times',
                  Icon: Users,
                  badge: 0,
                  active: activeTab === 'teams',
                  onPress: () => navigateTo('teams'),
                }
              : {
                  id: 'agenda',
                  label: 'Jogos',
                  Icon: Calendar,
                  badge: 0,
                  active: activeTab === 'agenda',
                  onPress: () => navigateTo('agenda'),
                },
            {
              id: 'notifications',
              label: 'Avisos',
              Icon: Bell,
              badge: unreadCount,
              active: activeTab === 'notifications',
              onPress: () => navigateTo('notifications'),
            },
            {
              id: 'menu',
              label: 'Menu',
              Icon: Menu,
              badge: 0,
              active: mobileNavOpen,
              onPress: () => setMobileNavOpen(true),
            },
          ] as const
        ).map(({ id, label, Icon, badge, active, onPress }) => (
          <button
            key={id}
            type="button"
            onClick={onPress}
            className={`relative min-h-[54px] flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer px-0.5 ${
              active ? 'text-[#F5B700]' : 'text-[var(--app-muted)] hover:text-[var(--app-text)]'
            }`}
          >
              {active && (
                <span
                  aria-hidden="true"
                  className="absolute top-0 left-1/2 -translate-x-1/2 w-8 h-[2px] rounded-full bg-[#F5B700]"
                />
              )}
              <span className="relative inline-flex">
                <Icon className="w-[20px] h-[20px]" strokeWidth={active ? 2.4 : 2} />
                {badge > 0 && (
                  <span
                    aria-label={`${badge} não lidos`}
                    className="absolute -top-1.5 -right-2 min-w-[16px] h-[16px] px-1 rounded-full bg-[#F5B700] text-[#0B0E14] text-[10px] font-extrabold leading-none flex items-center justify-center tabular-nums"
                  >
                    {badge > 9 ? '9+' : badge}
                  </span>
                )}
              </span>
              <span className="text-[11px] font-semibold tracking-tight whitespace-nowrap leading-none">
                {label}
              </span>
            </button>
        ))}
      </nav>

      {/* Non-Blocking Toast (safe-area aware) */}
      {toastMsg && (
        <div
          role="status"
          aria-live="polite"
          className="aura-card fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))] lg:bottom-6 left-1/2 -translate-x-1/2 z-50 px-4 py-3 rounded-xl bg-[var(--app-surface)]/95 backdrop-blur-md border border-[#F5B700]/55 text-xs sm:text-sm font-semibold text-[var(--app-text)] shadow-2xl max-w-[92vw] sm:max-w-lg text-center"
        >
          {toastMsg}
        </div>
      )}

      <QuickSearchModal
        open={quickSearchOpen}
        onClose={() => setQuickSearchOpen(false)}
        championships={championships}
        teamsMap={teamsMap}
        matches={leagueMatches.length > 0 ? leagueMatches : myMatches}
        canAccessTeamsDirectory={canAccessAura}
        onSelectChampionship={(champId) => {
          setInitialChampId(champId);
          setInitialOpenCreateChamp(false);
          navigateTo('championships');
        }}
        onSelectMatch={(champId) => {
          setInitialChampId(champId);
          setInitialOpenCreateChamp(false);
          navigateTo('championships');
        }}
        onSelectTeam={() => navigateTo('teams')}
      />
    </div>
  );
}

export default function App() {
  const { theme } = useTheme();
  const isNewYear2027 = theme === 'newyear2027';
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);

  useEffect(() => {
    const handleQuotaExceeded = () => setMapsQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', handleQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', handleQuotaExceeded);
  }, []);

  const appTree = (
    <>
      <NewYear2027Banner active={isNewYear2027} />
      {mapsQuotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}
      <ArenaAppContent />
      <NewYear2027Fireworks active={isNewYear2027} />
      <OfflineIndicator />
    </>
  );

  return (
    <ErrorBoundary>
      {GOOGLE_MAPS_API_KEY ? (
        <APIProvider
          apiKey={GOOGLE_MAPS_API_KEY}
          language="pt-BR"
          region="BR"
          libraries={['places', 'marker', 'routes']}
        >
          {appTree}
        </APIProvider>
      ) : (
        appTree
      )}
    </ErrorBoundary>
  );
}
