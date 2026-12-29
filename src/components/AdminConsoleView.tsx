import React, { useEffect, useMemo, useState } from 'react';
import { AuditLogsSkeleton, InviteRowSkeleton } from './Skeletons';
import { signInWithEmailAndPassword, signInWithPopup } from 'firebase/auth';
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
  writeBatch,
} from 'firebase/firestore';
import {
  Shield,
  ShieldCheck,
  ShieldAlert,
  ShieldOff,
  Lock,
  Settings,
  Trophy,
  Users,
  Send,
  Trash2,
  Edit3,
  RotateCcw,
  LogOut,
  Check,
  AlertCircle,
  X,
  ArrowLeft,
  FileText,
  Search,
  Upload,
  Palette,
  Plus,
  CalendarClock,
  UserCheck,
  Copy,
  KeyRound,
  Ticket,
  Globe,
  Ban,
  Shuffle,
  LockOpen,
} from 'lucide-react';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase';
import { getBrasiliaNowLabel } from '../lib/schedule';
import { formatRemainingTrial, RACHAO_TRIAL_MS, timestampToMs } from '../lib/rachao';
import {
  formatDiscordInvite,
  generatePrivateInviteLinkCode,
  generateSafeId,
  generateTeamInviteCode,
  isRootOwnerEmail,
  LIMITS,
  resizeCrestImageToDataUrl,
  sanitizeCrestBuilder,
  sanitizeText,
} from '../lib/validation';
import {
  AppGlobalConfig,
  AuditLogEntry,
  Championship,
  ChampionshipAccessMode,
  ChampionshipCreationPass,
  ChampionshipFormat,
  ChampionshipStatus,
  CrestIcon,
  CrestShape,
  DAYS_OF_WEEK,
  DEFAULT_CREST_BUILDER,
  FORMAT_LABELS,
  Modality,
  MODALITY_LABELS,
  RachaoAccess,
  Team,
  TeamInvite,
  TeamValidationStatus,
  TIME_PERIODS,
  UserPublic,
} from '../types';
import { CrestAvatar } from './CrestAvatar';
import { PlaceVenuePicker } from './PlaceVenuePicker';
import { BrandLogo } from './BrandLogo';

interface AdminStatusResponse {
  envConfigured: boolean;
  claimed: boolean;
  needsFirstRunSetup: boolean;
  usernameHint: string;
}

interface AdminConsoleViewProps {
  adminToken: string | null;
  adminUsername: string | null;
  appConfig: AppGlobalConfig;
  teamsMap: Record<string, Team>;
  championships: Championship[];
  onSetAdminSession: (token: string | null, username: string | null) => void;
  onUpdateAppConfig: (cfg: AppGlobalConfig) => void;
  onRefreshDatabase: () => Promise<void>;
  onBack?: () => void;
  onClose?: () => void;
  onToast: (msg: string) => void;
}

const COLOR_PRESETS = [
  '#10B981',
  '#0F172A',
  '#991B1B',
  '#1D4ED8',
  '#7C2D12',
  '#4C1D95',
  '#0B0E14',
  '#F5B700',
  '#F8FAFC',
];

const SHAPES: { key: CrestShape; label: string }[] = [
  { key: 'shield', label: 'Clássico' },
  { key: 'crest', label: 'Taça' },
  { key: 'hexagon', label: 'Hexágono' },
  { key: 'circle', label: 'Redondo' },
];

const ICONS: { key: CrestIcon; label: string }[] = [
  { key: 'ball', label: 'Bola' },
  { key: 'star', label: 'Estrela' },
  { key: 'crown', label: 'Coroa' },
  { key: 'bolt', label: 'Raio' },
  { key: 'flame', label: 'Chama' },
  { key: 'shield', label: 'Escudo' },
];

function getEffectiveValidationStatus(team: Team): TeamValidationStatus {
  return team.validationStatus || 'pending';
}

export function AdminConsoleView({
  adminToken,
  adminUsername,
  appConfig,
  teamsMap,
  championships,
  onSetAdminSession,
  onUpdateAppConfig,
  onRefreshDatabase,
  onBack,
  onClose,
  onToast,
}: AdminConsoleViewProps) {
  const [status, setStatus] = useState<AdminStatusResponse | null>(null);
  const [loadingStatus, setLoadingStatus] = useState(true);

  // Login / First-run claim state
  const [username, setUsername] = useState('admin');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState('');

  // Optional Firebase Email/Password connection inside Admin Gate
  const [showEmailConnect, setShowEmailConnect] = useState(false);
  const [fbEmail, setFbEmail] = useState('');
  const [fbPass, setFbPass] = useState('');
  const [fbConnecting, setFbConnecting] = useState(false);

  // Admin Console Tabs
  const [tab, setTab] = useState<'teams' | 'championships' | 'rachao' | 'app' | 'broadcast' | 'logs'>('teams');

  // App Config Form State
  const [cfgForm, setCfgForm] = useState<AppGlobalConfig>(appConfig);
  const [savingCfg, setSavingCfg] = useState(false);

  // Firebase Admin Verification
  const [isFirebaseAdmin, setIsFirebaseAdmin] = useState(false);
  const [registeredUsers, setRegisteredUsers] = useState<UserPublic[]>([]);
  const [rachaoAccessMap, setRachaoAccessMap] = useState<Record<string, RachaoAccess>>({});
  const [rachaoSearch, setRachaoSearch] = useState('');
  const [togglingRachaoUid, setTogglingRachaoUid] = useState<string | null>(null);
  const [adminRoleUids, setAdminRoleUids] = useState<Set<string>>(new Set());
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [loadingLogs, setLoadingLogs] = useState(false);

  // Teams filter, full editor, validation & deletion
  const [teamSearch, setTeamSearch] = useState('');
  const [teamValidationFilter, setTeamValidationFilter] = useState<
    'all' | TeamValidationStatus
  >('all');
  const [editingTeam, setEditingTeam] = useState<Team | null>(null);
  const [isCreatingTeam, setIsCreatingTeam] = useState(false);
  const [teamEditorError, setTeamEditorError] = useState('');
  const [savingTeamEdit, setSavingTeamEdit] = useState(false);
  const [validatingTeam, setValidatingTeam] = useState<Team | null>(null);
  const [validationDraftStatus, setValidationDraftStatus] =
    useState<TeamValidationStatus>('approved');
  const [validationDraftNote, setValidationDraftNote] = useState('');
  const [savingValidation, setSavingValidation] = useState(false);
  const [confirmDeleteTeam, setConfirmDeleteTeam] = useState<Team | null>(null);
  const [deletingTeamBusy, setDeletingTeamBusy] = useState(false);

  // Championships edit, official admin creation, invites & delete
  const [editingChamp, setEditingChamp] = useState<Championship | null>(null);
  const [confirmDeleteChamp, setConfirmDeleteChamp] = useState<Championship | null>(null);
  const [deletingChampBusy, setDeletingChampBusy] = useState(false);

  const [showCreateAdminChamp, setShowCreateAdminChamp] = useState(false);
  const [adminChampName, setAdminChampName] = useState('');
  const [adminChampCity, setAdminChampCity] = useState('São Paulo - SP');
  const [adminChampVenueAddress, setAdminChampVenueAddress] = useState('');
  const [adminChampVenuePlaceId, setAdminChampVenuePlaceId] = useState('');
  const [adminChampVenueLat, setAdminChampVenueLat] = useState<number | undefined>(undefined);
  const [adminChampVenueLng, setAdminChampVenueLng] = useState<number | undefined>(undefined);
  const [adminChampFormat, setAdminChampFormat] = useState<ChampionshipFormat>('league');
  const [adminChampModality, setAdminChampModality] = useState<Modality>('society');
  const [adminChampAccessMode, setAdminChampAccessMode] =
    useState<ChampionshipAccessMode>('public');
  const [adminChampMaxTeams, setAdminChampMaxTeams] = useState<number>(8);
  const [adminChampDays, setAdminChampDays] = useState<string[]>(['sab', 'dom']);
  const [adminChampMaxPerDay, setAdminChampMaxPerDay] = useState<number>(3);
  const [adminChampDesc, setAdminChampDesc] = useState('');
  const [creatingAdminChamp, setCreatingAdminChamp] = useState(false);
  const [createAdminChampError, setCreateAdminChampError] = useState('');

  // Team-locked private invites manager
  const [inviteModalChamp, setInviteModalChamp] = useState<Championship | null>(null);
  const [champInvites, setChampInvites] = useState<TeamInvite[]>([]);
  const [loadingInvites, setLoadingInvites] = useState(false);
  const [creatingInviteTeamId, setCreatingInviteTeamId] = useState<string | null>(null);
  const [revokingInviteCode, setRevokingInviteCode] = useState<string | null>(null);
  const [copiedInviteCode, setCopiedInviteCode] = useState<string | null>(null);
  const [inviteTeamSearch, setInviteTeamSearch] = useState('');

  // Paid passes ledger (server)
  const [paymentPasses, setPaymentPasses] = useState<ChampionshipCreationPass[]>([]);

  // Broadcast Newsletter State
  const [newsTitle, setNewsTitle] = useState('');
  const [newsBody, setNewsBody] = useState('');
  const [sendingNews, setSendingNews] = useState(false);

  // Users / Admin role management
  const [userSearch, setUserSearch] = useState('');
  const [togglingAdminUid, setTogglingAdminUid] = useState<string | null>(null);

  useEffect(() => {
    setCfgForm(appConfig);
  }, [appConfig]);

  useEffect(() => {
    if (!adminToken || (tab !== 'app' && tab !== 'championships')) return;
    let active = true;
    fetch('/api/admin/payment-passes', {
      headers: { Authorization: `Bearer ${adminToken}` },
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { passes?: ChampionshipCreationPass[] } | null) => {
        if (active && data?.passes) setPaymentPasses(data.passes);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [adminToken, tab]);

  useEffect(() => {
    let active = true;
    async function fetchStatus() {
      setLoadingStatus(true);
      try {
        const res = await fetch('/api/admin/status');
        if (res.ok && active) {
          const data = (await res.json()) as AdminStatusResponse;
          setStatus(data);
          if (data.usernameHint) setUsername(data.usernameHint);
        }
      } catch {
        // Ignore network errors
      } finally {
        if (active) setLoadingStatus(false);
      }
    }
    fetchStatus();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    async function checkFirebaseAdmin() {
      const currentUser = auth.currentUser;
      if (!currentUser || !adminToken) {
        if (active) setIsFirebaseAdmin(false);
        return;
      }

      const isRootEmail =
        isRootOwnerEmail(currentUser.email) && currentUser.emailVerified;

      let hasRoleDoc = false;
      if (!isRootEmail) {
        try {
          const roleSnap = await getDoc(doc(db, 'admins', currentUser.uid));
          hasRoleDoc = roleSnap.exists();
        } catch {
          hasRoleDoc = false;
        }
      }

      const allowed = isRootEmail || hasRoleDoc;
      if (active) setIsFirebaseAdmin(allowed);

      if (allowed) {
        try {
          const [uSnap, aSnap, rSnap] = await Promise.all([
            getDocs(query(collection(db, 'users'), limit(150))),
            getDocs(query(collection(db, 'admins'), limit(50))),
            getDocs(query(collection(db, 'rachaoAccess'), limit(150))).catch(() => null),
          ]);
          if (active) {
            setRegisteredUsers(uSnap.docs.map((d) => d.data() as UserPublic));
            setAdminRoleUids(new Set(aSnap.docs.map((d) => d.id)));
            if (rSnap) {
              const rMap: Record<string, RachaoAccess> = {};
              rSnap.docs.forEach((d) => {
                rMap[d.id] = d.data() as RachaoAccess;
              });
              setRachaoAccessMap(rMap);
            }
          }
        } catch {
          // Non-fatal
        }
      }
    }
    checkFirebaseAdmin();
    return () => {
      active = false;
    };
  }, [adminToken, auth.currentUser?.uid]);

  useEffect(() => {
    if (!adminToken || tab !== 'logs') return;
    let active = true;
    async function loadLogs() {
      setLoadingLogs(true);
      const mergedMap: Record<string, AuditLogEntry> = {};

      try {
        const res = await fetch('/api/admin/audit-logs', {
          headers: { Authorization: `Bearer ${adminToken}` },
        });
        if (res.ok) {
          const data = (await res.json()) as { logs?: AuditLogEntry[] };
          for (const item of data.logs || []) {
            mergedMap[item.id] = item;
          }
        }
      } catch {
        // Non-fatal
      }

      if (isFirebaseAdmin) {
        try {
          const snap = await getDocs(
            query(collection(db, 'auditLogs'), orderBy('createdAt', 'desc'), limit(200))
          );
          for (const d of snap.docs) {
            mergedMap[d.id] = {
              id: d.id,
              ...(d.data() as Omit<AuditLogEntry, 'id'>),
            };
          }
        } catch {
          // Non-fatal
        }
      }

      if (active) {
        setAuditLogs(Object.values(mergedMap));
        setLoadingLogs(false);
      }
    }
    loadLogs();
    return () => {
      active = false;
    };
  }, [adminToken, tab, isFirebaseAdmin]);

  const usersByUid = useMemo(() => {
    const map: Record<string, UserPublic> = {};
    for (const u of registeredUsers) {
      map[u.uid] = u;
    }
    return map;
  }, [registeredUsers]);

  const allTeams = useMemo(() => Object.values(teamsMap), [teamsMap]);

  const teamValidationCounts = useMemo(() => {
    let pending = 0;
    let approved = 0;
    let rejected = 0;
    for (const t of allTeams) {
      const st = getEffectiveValidationStatus(t);
      if (st === 'approved') approved += 1;
      else if (st === 'rejected') rejected += 1;
      else pending += 1;
    }
    return { total: allTeams.length, pending, approved, rejected };
  }, [allTeams]);

  const filteredTeams = useMemo(() => {
    const q = teamSearch.trim().toLowerCase();
    return allTeams
      .filter((t) => {
        if (
          teamValidationFilter !== 'all' &&
          getEffectiveValidationStatus(t) !== teamValidationFilter
        ) {
          return false;
        }
        if (!q) return true;
        const ownerName = usersByUid[t.ownerId]?.username?.toLowerCase() || '';
        return (
          t.name.toLowerCase().includes(q) ||
          t.city.toLowerCase().includes(q) ||
          ownerName.includes(q) ||
          t.id.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  }, [allTeams, teamSearch, teamValidationFilter, usersByUid]);

  async function handleClaimOrLogin(e: React.FormEvent) {
    e.preventDefault();
    setAuthError('');

    const isClaim = Boolean(status?.needsFirstRunSetup);
    if (isClaim && password !== confirmPassword) {
      setAuthError('As senhas digitadas não coincidem.');
      return;
    }

    setAuthLoading(true);
    try {
      const endpoint = isClaim ? '/api/admin/claim' : '/api/admin/login';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: username.trim(), password }),
      });
      const data = (await res.json()) as {
        token?: string;
        username?: string;
        error?: string;
      };
      if (!res.ok || !data.token) {
        setAuthError(data.error || 'Falha ao autenticar administrador.');
        return;
      }
      onSetAdminSession(data.token, data.username || username.trim());
      setPassword('');
      setConfirmPassword('');
      onToast(
        isClaim
          ? 'Usuário e senha global definidos! Painel desbloqueado.'
          : 'Sessão Admin Global iniciada com sucesso!'
      );
    } catch {
      setAuthError('Erro de conexão com o servidor.');
    } finally {
      setAuthLoading(false);
    }
  }

  async function handleSaveGlobalConfig(e: React.FormEvent) {
    e.preventDefault();
    if (!adminToken) return;
    setSavingCfg(true);
    try {
      const res = await fetch('/api/admin/config', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify(cfgForm),
      });
      if (res.status === 401) {
        onSetAdminSession(null, null);
        onToast('Sessão Admin expirada. Faça login novamente.');
        return;
      }
      const data = (await res.json()) as { config?: AppGlobalConfig };
      if (res.ok && data.config) {
        onUpdateAppConfig(data.config);
        onToast('Configurações globais do aplicativo atualizadas!');
      }
    } finally {
      setSavingCfg(false);
    }
  }

  async function handleResetConfig() {
    if (!adminToken) return;
    setSavingCfg(true);
    try {
      const res = await fetch('/api/admin/reset-config', {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      const data = (await res.json()) as { config?: AppGlobalConfig };
      if (res.ok && data.config) {
        onUpdateAppConfig(data.config);
        setCfgForm(data.config);
        onToast('Configurações restauradas para o padrão.');
      }
    } finally {
      setSavingCfg(false);
    }
  }

  async function handleConnectGoogleAdmin() {
    setFbConnecting(true);
    try {
      await signInWithPopup(auth, googleProvider);
      await onRefreshDatabase();
      onToast('Conta Google administradora conectada!');
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      console.error('[Admin Google Sign-In]', code || 'unknown', err);
      onToast(
        code === 'auth/popup-blocked'
          ? 'Pop-up bloqueado pelo navegador. Permita pop-ups e tente novamente.'
          : code === 'auth/unauthorized-domain'
          ? 'Domínio não autorizado no Firebase Authentication.'
          : code
          ? `Não foi possível conectar com o Google (${code}).`
          : 'Não foi possível conectar com o Google.'
      );
    } finally {
      setFbConnecting(false);
    }
  }

  async function handleConnectEmailAdmin(e: React.FormEvent) {
    e.preventDefault();
    if (!fbEmail.trim() || !fbPass) return;
    setFbConnecting(true);
    try {
      await signInWithEmailAndPassword(auth, fbEmail.trim(), fbPass);
      setFbPass('');
      setShowEmailConnect(false);
      await onRefreshDatabase();
      onToast('Conta Firebase conectada ao painel!');
    } catch {
      onToast('E-mail ou senha Firebase inválidos.');
    } finally {
      setFbConnecting(false);
    }
  }

  function openNewAdminTeamModal() {
    const uid = auth.currentUser?.uid || '';
    if (!uid) return;
    setIsCreatingTeam(true);
    setTeamEditorError('');
    setEditingTeam({
      id: generateSafeId('team'),
      ownerId: uid,
      name: '',
      city: 'São Paulo - SP',
      bio: '',
      preferredFormat: 'society',
      crestType: 'builder',
      crestImageUrl: '',
      crestBuilder: { ...DEFAULT_CREST_BUILDER },
      availability: ['sab:tarde', 'dom:manha'],
      availabilityNote: '',
      validationStatus: 'approved',
      validationNote: '',
    });
  }

  function openEditAdminTeamModal(team: Team) {
    setIsCreatingTeam(false);
    setTeamEditorError('');
    setEditingTeam({
      ...team,
      crestBuilder: { ...DEFAULT_CREST_BUILDER, ...(team.crestBuilder || {}) },
      availability: [...(team.availability || ['sab:tarde'])],
      validationStatus: team.validationStatus || 'pending',
      validationNote: team.validationNote || '',
    });
  }

  function toggleEditingTeamSlot(dayKey: string, periodKey: string) {
    if (!editingTeam) return;
    const code = `${dayKey}:${periodKey}`;
    const current = editingTeam.availability || [];
    const next = current.includes(code)
      ? current.filter((item) => item !== code)
      : current.length < LIMITS.AVAILABILITY_MAX
      ? [...current, code]
      : current;
    setEditingTeam({ ...editingTeam, availability: next });
  }

  async function handleEditingTeamFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !editingTeam) return;
    setTeamEditorError('');
    try {
      const dataUrl = await resizeCrestImageToDataUrl(file);
      setEditingTeam({
        ...editingTeam,
        crestType: 'upload',
        crestImageUrl: dataUrl,
      });
    } catch (err) {
      setTeamEditorError(err instanceof Error ? err.message : 'Erro ao processar logo.');
    }
  }

  async function handleSaveAdminTeamEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingTeam) return;
    setTeamEditorError('');

    const cleanName = sanitizeText(editingTeam.name, LIMITS.TEAM_NAME_MAX);
    const cleanCity = sanitizeText(editingTeam.city, LIMITS.CITY_MAX);
    const cleanBio = sanitizeText(editingTeam.bio, LIMITS.BIO_MAX);
    const cleanAvailNote = sanitizeText(
      editingTeam.availabilityNote,
      LIMITS.AVAILABILITY_NOTE_MAX
    );
    const cleanValNote = sanitizeText(
      editingTeam.validationNote || '',
      LIMITS.TEAM_VALIDATION_NOTE_MAX
    );
    const cleanAvailability = editingTeam.availability.slice(0, LIMITS.AVAILABILITY_MAX);

    if (cleanName.length < LIMITS.TEAM_NAME_MIN) {
      setTeamEditorError('Nome do clube precisa ter pelo menos 2 caracteres.');
      return;
    }
    if (cleanCity.length < LIMITS.CITY_MIN) {
      setTeamEditorError('Cidade-sede precisa ter pelo menos 2 caracteres.');
      return;
    }
    if (cleanBio.length < LIMITS.BIO_MIN) {
      setTeamEditorError('Biografia precisa ter pelo menos 10 caracteres.');
      return;
    }
    if (editingTeam.crestType === 'upload' && editingTeam.crestImageUrl.length < 20) {
      setTeamEditorError('Envie uma imagem válida para o brasão ou use o Estúdio SVG.');
      return;
    }
    if (cleanAvailability.length < LIMITS.AVAILABILITY_MIN) {
      setTeamEditorError('Selecione pelo menos 1 dia e período disponível para o clube.');
      return;
    }

    const sanitizedBuilder = sanitizeCrestBuilder(
      editingTeam.crestBuilder,
      cleanName.slice(0, 3)
    );
    const nextStatus: TeamValidationStatus = editingTeam.validationStatus || 'pending';
    const validatorLabel = sanitizeText(adminUsername || auth.currentUser?.email || 'Admin', 80);
    const nowLabel = getBrasiliaNowLabel().slice(0, 40);

    setSavingTeamEdit(true);
    try {
      const cleanHomeVenue = sanitizeText(editingTeam.homeVenue || '', 100);
      const cleanHomePlaceId = sanitizeText(editingTeam.homePlaceId || '', 160);
      const hasHomeCoords =
        typeof editingTeam.homeLat === 'number' &&
        Number.isFinite(editingTeam.homeLat) &&
        typeof editingTeam.homeLng === 'number' &&
        Number.isFinite(editingTeam.homeLng);

      const payload = {
        name: cleanName,
        city: cleanCity,
        bio: cleanBio,
        preferredFormat: editingTeam.preferredFormat,
        crestType: editingTeam.crestType,
        crestImageUrl: editingTeam.crestType === 'upload' ? editingTeam.crestImageUrl : '',
        crestBuilder: sanitizedBuilder,
        availability: cleanAvailability,
        availabilityNote: cleanAvailNote,
        homeVenue: cleanHomeVenue,
        homePlaceId: cleanHomePlaceId,
        ...(hasHomeCoords
          ? { homeLat: editingTeam.homeLat, homeLng: editingTeam.homeLng }
          : {}),
        validationStatus: nextStatus,
        validationNote: cleanValNote,
        validatedBy: validatorLabel,
        validatedAtLabel: nowLabel,
        updatedAt: serverTimestamp(),
      };

      if (isCreatingTeam) {
        await setDoc(doc(db, 'teams', editingTeam.id), {
          ownerId: editingTeam.ownerId,
          ...payload,
          createdAt: serverTimestamp(),
        });
        onToast(`Clube "${cleanName}" cadastrado pelo Admin!`);
      } else {
        await updateDoc(doc(db, 'teams', editingTeam.id), payload);
        onToast(`Dados completos de "${cleanName}" atualizados!`);
      }
      setEditingTeam(null);
      setIsCreatingTeam(false);
      await onRefreshDatabase();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Falha ao salvar clube.';
      setTeamEditorError(msg);
      try {
        handleFirestoreError(
          err,
          isCreatingTeam ? OperationType.CREATE : OperationType.UPDATE,
          `teams/${editingTeam.id}`
        );
      } catch {
        // Logged via handleFirestoreError
      }
    } finally {
      setSavingTeamEdit(false);
    }
  }

  async function handleQuickValidateTeam(
    team: Team,
    targetStatus: TeamValidationStatus,
    noteText = ''
  ) {
    setSavingValidation(true);
    try {
      const cleanNote = sanitizeText(noteText, LIMITS.TEAM_VALIDATION_NOTE_MAX);
      const validatorLabel = sanitizeText(adminUsername || auth.currentUser?.email || 'Admin', 80);
      const nowLabel = getBrasiliaNowLabel().slice(0, 40);

      await updateDoc(doc(db, 'teams', team.id), {
        validationStatus: targetStatus,
        validationNote: cleanNote,
        validatedBy: validatorLabel,
        validatedAtLabel: nowLabel,
        updatedAt: serverTimestamp(),
      });

      setValidatingTeam(null);
      setValidationDraftNote('');
      await onRefreshDatabase();

      onToast(
        targetStatus === 'approved'
          ? `Clube "${team.name}" validado com sucesso!`
          : targetStatus === 'rejected'
          ? `Clube "${team.name}" marcado para ajustes.`
          : `Validação de "${team.name}" retornada para análise.`
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `teams/${team.id}`);
    } finally {
      setSavingValidation(false);
    }
  }

  async function handleConfirmDeleteTeam() {
    if (!confirmDeleteTeam) return;
    setDeletingTeamBusy(true);
    try {
      const batch = writeBatch(db);
      batch.delete(doc(db, 'teams', confirmDeleteTeam.id));

      // Clean up any user profile pointing to this deleted team
      for (const u of registeredUsers) {
        if (u.teamId === confirmDeleteTeam.id) {
          batch.update(doc(db, 'users', u.uid), {
            teamId: '',
            updatedAt: serverTimestamp(),
          });
        }
      }

      await batch.commit();
      setConfirmDeleteTeam(null);
      await onRefreshDatabase();
      onToast(`Clube "${confirmDeleteTeam.name}" excluído definitivamente.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `teams/${confirmDeleteTeam.id}`);
    } finally {
      setDeletingTeamBusy(false);
    }
  }

  async function handleSaveAdminChampEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingChamp) return;
    try {
      await updateDoc(doc(db, 'championships', editingChamp.id), {
        name: sanitizeText(editingChamp.name, LIMITS.CHAMP_NAME_MAX),
        city: sanitizeText(editingChamp.city, LIMITS.CITY_MAX),
        status: editingChamp.status,
        accessMode: editingChamp.accessMode === 'private_invite' ? 'private_invite' : 'public',
        description: sanitizeText(editingChamp.description, LIMITS.CHAMP_DESC_MAX),
        updatedAt: serverTimestamp(),
      });
      setEditingChamp(null);
      await onRefreshDatabase();
      onToast('Campeonato atualizado pelo Admin!');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `championships/${editingChamp.id}`);
    }
  }

  async function handleRemoveTeamFromAdminChamp(
    champ: Championship,
    teamId: string,
    teamName: string
  ) {
    const actor = auth.currentUser;
    if (!actor || !isRootOwnerEmail(actor.email) || !actor.emailVerified) {
      onToast('Apenas usuários Master podem excluir times de um campeonato.');
      return;
    }
    if (champ.status !== 'open') {
      onToast('Reinicie a tabela do campeonato antes de remover um time já em jogo.');
      return;
    }
    try {
      const nextTeamIds = champ.teamIds.filter((id) => id !== teamId);
      const batch = writeBatch(db);
      batch.update(doc(db, 'championships', champ.id), {
        teamIds: nextTeamIds,
        updatedAt: serverTimestamp(),
      });

      const ownerUid = teamsMap[teamId]?.ownerId;
      if (ownerUid) {
        const notifId = generateSafeId('notif');
        batch.set(doc(db, 'notifications', notifId), {
          recipientUid: ownerUid,
          senderUid: actor.uid,
          type: 'match_alert',
          title: `Time removido: ${champ.name}`.slice(0, LIMITS.NOTIF_TITLE_MAX),
          body: `O time ${teamName} foi removido do campeonato ${champ.name} pela administração Master.`.slice(
            0,
            LIMITS.NOTIF_BODY_MAX
          ),
          read: false,
          createdAt: serverTimestamp(),
        });
      }

      const logId = generateSafeId('audit');
      const actorName = sanitizeText(actor.displayName || actor.email || 'Master', 80);
      batch.set(doc(db, 'auditLogs', logId), {
        action: 'remove_team_from_championship',
        championshipId: champ.id,
        championshipName: sanitizeText(champ.name, 80),
        actorUid: actor.uid,
        actorName: actorName || 'Master',
        removedTeamId: teamId,
        removedTeamName: sanitizeText(teamName, 60) || 'Clube',
        reason: 'Exclusão de time pelo usuário Master (Painel Admin)',
        brasiliaTimestamp: getBrasiliaNowLabel(),
        createdAt: serverTimestamp(),
      });

      await batch.commit();
      setEditingChamp((prev) =>
        prev && prev.id === champ.id ? { ...prev, teamIds: nextTeamIds } : prev
      );
      await onRefreshDatabase();
      onToast(`${teamName} removido de "${champ.name}".`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `championships/${champ.id}`);
    }
  }

  async function handleCreateOfficialAdminChamp(e: React.FormEvent) {
    e.preventDefault();
    setCreateAdminChampError('');
    const actorUid = auth.currentUser?.uid;
    if (!actorUid) {
      setCreateAdminChampError('Conecte sua conta Firebase administradora primeiro.');
      return;
    }

    const cleanName = sanitizeText(adminChampName, LIMITS.CHAMP_NAME_MAX);
    const cleanCity = sanitizeText(adminChampCity, LIMITS.CITY_MAX);
    const cleanVenue = sanitizeText(adminChampVenueAddress, LIMITS.CHAMP_VENUE_MAX);
    const cleanVenuePlaceId = sanitizeText(adminChampVenuePlaceId, 160);
    const hasVenueCoords =
      typeof adminChampVenueLat === 'number' &&
      Number.isFinite(adminChampVenueLat) &&
      typeof adminChampVenueLng === 'number' &&
      Number.isFinite(adminChampVenueLng);
    const cleanDesc = sanitizeText(adminChampDesc, LIMITS.CHAMP_DESC_MAX);

    if (cleanName.length < LIMITS.CHAMP_NAME_MIN) {
      setCreateAdminChampError('Nome do campeonato precisa ter ao menos 3 caracteres.');
      return;
    }
    if (cleanCity.length < LIMITS.CITY_MIN) {
      setCreateAdminChampError('Informe a cidade-sede.');
      return;
    }
    if (adminChampDays.length < 1) {
      setCreateAdminChampError('Selecione ao menos 1 dia preferencial de jogos.');
      return;
    }

    setCreatingAdminChamp(true);
    const newId = generateSafeId('champ');
    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'championships', newId), {
        organizerId: actorUid,
        organizerTeamId: '',
        name: cleanName,
        city: cleanCity,
        ...(cleanVenue ? { venueAddress: cleanVenue } : {}),
        ...(cleanVenuePlaceId ? { venuePlaceId: cleanVenuePlaceId } : {}),
        ...(hasVenueCoords ? { venueLat: adminChampVenueLat, venueLng: adminChampVenueLng } : {}),
        creationType: 'admin_managed',
        accessMode: adminChampAccessMode,
        paymentStatus: 'exempt_admin',
        organizerResponsibilityAccepted: true,
        format: adminChampFormat,
        modality: adminChampModality,
        maxTeams: adminChampMaxTeams,
        teamIds: [],
        preferredDays: adminChampDays,
        maxMatchesPerDay: Math.max(3, Math.min(12, adminChampMaxPerDay)),
        description: cleanDesc,
        status: 'open',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      if (adminChampAccessMode === 'private_invite') {
        const inviteCode = generatePrivateInviteLinkCode(8);
        batch.set(doc(db, 'championships', newId, 'inviteLinks', inviteCode), {
          code: inviteCode,
          championshipId: newId,
          status: 'active',
          reusable: true,
          useCount: 0,
          createdBy: actorUid,
          createdAt: serverTimestamp(),
        });
      }

      await batch.commit();
      setShowCreateAdminChamp(false);
      setAdminChampName('');
      setAdminChampVenueAddress('');
      setAdminChampVenuePlaceId('');
      setAdminChampVenueLat(undefined);
      setAdminChampVenueLng(undefined);
      setAdminChampDesc('');
      await onRefreshDatabase();
      onToast(
        adminChampAccessMode === 'private_invite'
          ? `Campeonato privado "${cleanName}" criado! Link único permanente pronto na tela do campeonato.`
          : `Campeonato público "${cleanName}" criado pelo Admin!`
      );
    } catch (err) {
      setCreateAdminChampError(
        err instanceof Error ? err.message : 'Erro ao criar campeonato oficial.'
      );
    } finally {
      setCreatingAdminChamp(false);
    }
  }

  async function openInviteManagerModal(champ: Championship) {
    setInviteModalChamp(champ);
    setInviteTeamSearch('');
    setLoadingInvites(true);
    try {
      const snap = await getDocs(
        query(collection(db, 'championships', champ.id, 'teamInvites'), limit(200))
      );
      const list: TeamInvite[] = snap.docs.map((d) => ({
        code: d.id,
        ...(d.data() as Omit<TeamInvite, 'code'>),
      }));
      list.sort((a, b) => {
        const order = { pending: 0, accepted: 1, revoked: 2 };
        return order[a.status] - order[b.status];
      });
      setChampInvites(list);
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.LIST,
        `championships/${champ.id}/teamInvites`
      );
    } finally {
      setLoadingInvites(false);
    }
  }

  async function handleGenerateTeamInvite(team: Team) {
    if (!inviteModalChamp || !auth.currentUser?.uid) return;
    setCreatingInviteTeamId(team.id);
    try {
      const code = generateTeamInviteCode(champInvites.map((i) => i.code));
      const discordInvite = formatDiscordInvite(code);
      const batch = writeBatch(db);
      batch.set(doc(db, 'championships', inviteModalChamp.id, 'teamInvites', code), {
        code,
        championshipId: inviteModalChamp.id,
        targetTeamId: team.id,
        targetTeamName: team.name,
        targetOwnerId: team.ownerId,
        createdBy: auth.currentUser.uid,
        status: 'pending',
        createdAt: serverTimestamp(),
      });

      const notifId = generateSafeId('notif');
      batch.set(doc(db, 'notifications', notifId), {
        recipientUid: team.ownerId,
        senderUid: auth.currentUser.uid,
        type: 'champ_invite',
        title: `Convite privado: ${inviteModalChamp.name}`.slice(0, LIMITS.NOTIF_TITLE_MAX),
        body: `O clube ${team.name} recebeu um convite exclusivo e intransferível para o torneio ${inviteModalChamp.name}: ${discordInvite}. Acesse a aba Torneios para entrar.`.slice(
          0,
          LIMITS.NOTIF_BODY_MAX
        ),
        read: false,
        createdAt: serverTimestamp(),
      });

      await batch.commit();
      const newInvite: TeamInvite = {
        code,
        championshipId: inviteModalChamp.id,
        targetTeamId: team.id,
        targetTeamName: team.name,
        targetOwnerId: team.ownerId,
        createdBy: auth.currentUser.uid,
        status: 'pending',
      };
      setChampInvites((prev) => [newInvite, ...prev]);
      onToast(`Convite exclusivo ${discordInvite} gerado para ${team.name}!`);
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.CREATE,
        `championships/${inviteModalChamp.id}/teamInvites`
      );
    } finally {
      setCreatingInviteTeamId(null);
    }
  }

  async function handleRevokeTeamInvite(invite: TeamInvite) {
    if (!inviteModalChamp) return;
    setRevokingInviteCode(invite.code);
    try {
      await updateDoc(
        doc(db, 'championships', inviteModalChamp.id, 'teamInvites', invite.code),
        {
          status: 'revoked',
        }
      );
      setChampInvites((prev) =>
        prev.map((item) =>
          item.code === invite.code ? { ...item, status: 'revoked' } : item
        )
      );
      onToast(`Convite ${formatDiscordInvite(invite.code)} revogado.`);
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.UPDATE,
        `championships/${inviteModalChamp.id}/teamInvites/${invite.code}`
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

  async function handleConfirmDeleteChampionship() {
    if (!confirmDeleteChamp) return;
    setDeletingChampBusy(true);
    try {
      const subcollections = ['matches', 'teamInvites', 'inviteLinks'] as const;
      for (const sub of subcollections) {
        const snap = await getDocs(
          collection(db, 'championships', confirmDeleteChamp.id, sub)
        ).catch(() => null);
        if (snap && !snap.empty) {
          const docs = snap.docs;
          for (let i = 0; i < docs.length; i += 380) {
            const batch = writeBatch(db);
            for (const md of docs.slice(i, i + 380)) {
              batch.delete(md.ref);
            }
            await batch.commit();
          }
        }
      }
      await deleteDoc(doc(db, 'championships', confirmDeleteChamp.id));
      setConfirmDeleteChamp(null);
      await onRefreshDatabase();
      onToast(`Campeonato "${confirmDeleteChamp.name}" excluído.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `championships/${confirmDeleteChamp.id}`);
    } finally {
      setDeletingChampBusy(false);
    }
  }

  async function handleBroadcastNewsletter(e: React.FormEvent) {
    e.preventDefault();
    const uid = auth.currentUser?.uid;
    if (!uid || !isFirebaseAdmin) return;
    const cleanTitle = sanitizeText(newsTitle, LIMITS.NOTIF_TITLE_MAX);
    const cleanBody = sanitizeText(newsBody, LIMITS.NOTIF_BODY_MAX);
    if (cleanTitle.length < 3 || cleanBody.length < 5) return;

    setSendingNews(true);
    try {
      const targets =
        registeredUsers.length > 0 ? registeredUsers.map((u) => u.uid) : [uid];
      for (let i = 0; i < targets.length; i += 380) {
        const batch = writeBatch(db);
        for (const targetUid of targets.slice(i, i + 380)) {
          const nid = generateSafeId('notif');
          batch.set(doc(db, 'notifications', nid), {
            recipientUid: targetUid,
            senderUid: uid,
            type: 'newsletter',
            title: cleanTitle,
            body: cleanBody,
            read: false,
            createdAt: serverTimestamp(),
          });
        }
        await batch.commit();
      }
      setNewsTitle('');
      setNewsBody('');
      onToast(`Newsletter enviada para ${targets.length} usuários!`);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'notifications');
    } finally {
      setSendingNews(false);
    }
  }

  async function handleToggleRachaoAccess(targetUid: string, nextUnlocked: boolean) {
    if (!auth.currentUser) {
      onToast('Conecte sua conta Google Admin para alterar acessos do Rachão.');
      return;
    }
    const cleanUid = targetUid.trim();
    if (!cleanUid) return;
    setTogglingRachaoUid(cleanUid);
    try {
      const ref = doc(db, 'rachaoAccess', cleanUid);
      const existing = rachaoAccessMap[cleanUid];
      if (existing) {
        await updateDoc(ref, {
          unlocked: nextUnlocked,
          unlockedBy: auth.currentUser.uid,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(ref, {
          uid: cleanUid,
          trialStartedAt: serverTimestamp(),
          unlocked: nextUnlocked,
          unlockedBy: auth.currentUser.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      setRachaoAccessMap((prev) => ({
        ...prev,
        [cleanUid]: {
          uid: cleanUid,
          trialStartedAt: existing?.trialStartedAt || Date.now(),
          unlocked: nextUnlocked,
          unlockedBy: auth.currentUser?.uid || '',
          createdAt: existing?.createdAt || Date.now(),
          updatedAt: Date.now(),
        },
      }));
      onToast(
        nextUnlocked
          ? 'Acesso completo ao Rachão liberado!'
          : 'Acesso pago ao Rachão bloqueado.'
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `rachaoAccess/${cleanUid}`);
    } finally {
      setTogglingRachaoUid(null);
    }
  }

  async function handleToggleCloudAdmin(targetUser: UserPublic) {
    const actorUid = auth.currentUser?.uid;
    if (!actorUid || !isFirebaseAdmin || targetUser.uid === actorUid) return;
    setTogglingAdminUid(targetUser.uid);
    const currentlyAdmin = adminRoleUids.has(targetUser.uid);
    try {
      if (currentlyAdmin) {
        await deleteDoc(doc(db, 'admins', targetUser.uid));
        setAdminRoleUids((prev) => {
          const next = new Set(prev);
          next.delete(targetUser.uid);
          return next;
        });
        onToast(`Permissão em nuvem removida de ${targetUser.username}.`);
      } else {
        await setDoc(doc(db, 'admins', targetUser.uid), {
          uid: targetUser.uid,
          grantedBy: actorUid,
          createdAt: serverTimestamp(),
        });
        setAdminRoleUids((prev) => new Set(prev).add(targetUser.uid));
        onToast(`Permissão em nuvem concedida para ${targetUser.username}!`);
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `admins/${targetUser.uid}`);
    } finally {
      setTogglingAdminUid(null);
    }
  }

  if (!adminToken) {
    const backAction = onClose || onBack;
    return (
      <div className="max-w-md mx-auto py-4 space-y-4">
        {backAction && (
          <div>
            <button
              type="button"
              onClick={backAction}
              className="min-h-[40px] px-3.5 rounded-xl bg-[#151B26] border border-[#232B3A] text-xs sm:text-sm font-medium text-[#F8FAFC] inline-flex items-center gap-2 hover:border-[#F5B700]/60 transition-colors"
            >
              <ArrowLeft className="w-4 h-4 text-[#F5B700]" />
              Voltar
            </button>
          </div>
        )}
        <div className="rounded-2xl bg-[#151B26] border border-[#232B3A] p-6 space-y-5">
          <BrandLogo
            variant="banner"
            className="w-full max-w-[230px] aspect-video mx-auto border-[#F5B700]/30"
          />
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <Shield className="w-6 h-6 text-[#F5B700]" />
              <h1 className="font-display text-2xl font-bold text-[#F8FAFC]">
                {status?.needsFirstRunSetup
                  ? 'Configurar Acesso Global'
                  : 'Acesso Administrativo Global'}
              </h1>
            </div>
            {backAction && (
              <button
                type="button"
                onClick={backAction}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center text-[#94A3B8] hover:text-[#F8FAFC]"
              >
                <X className="w-5 h-5" />
              </button>
            )}
          </div>

          <p className="text-xs text-[#94A3B8] leading-relaxed">
            {loadingStatus
              ? 'Verificando configuração do servidor...'
              : status?.needsFirstRunSetup
              ? 'Primeiro acesso detectado: defina o usuário e confirme sua senha global (mínimo 8 caracteres). Você também pode definir ADMIN_USERNAME e ADMIN_PASSCODE em Settings → Secrets para manter permanente.'
              : 'Entre com seu usuário e senha global para acessar todas as funcionalidades administrativas e gerenciar os times.'}
          </p>

          <form onSubmit={handleClaimOrLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-[#94A3B8] mb-1.5">
                Usuário Global
              </label>
              <input
                type="text"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="admin"
                className="w-full min-h-[48px] px-4 rounded-xl bg-[#0B0E14] border border-[#232B3A] text-sm text-[#F8FAFC] placeholder:text-[#94A3B8]/60 focus:outline-none focus:border-[#F5B700]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#94A3B8] mb-1.5">
                Senha Global
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Mínimo 8 caracteres"
                  className="w-full min-h-[48px] pl-10 pr-4 rounded-xl bg-[#0B0E14] border border-[#232B3A] text-sm text-[#F8FAFC] placeholder:text-[#94A3B8]/60 focus:outline-none focus:border-[#F5B700]"
                />
              </div>
            </div>

            {status?.needsFirstRunSetup && (
              <div>
                <label className="block text-xs font-medium text-[#94A3B8] mb-1.5">
                  Confirmar Senha Global
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Repita a senha global"
                  className="w-full min-h-[48px] px-4 rounded-xl bg-[#0B0E14] border border-[#232B3A] text-sm text-[#F8FAFC] placeholder:text-[#94A3B8]/60 focus:outline-none focus:border-[#F5B700]"
                />
              </div>
            )}

            {authError && (
              <div className="rounded-xl bg-[#EF4444]/10 border border-[#EF4444]/35 p-3 text-xs text-[#EF4444] flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-[#EF4444] shrink-0 mt-0.5" />
                <span>{authError}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={authLoading || loadingStatus}
              className="w-full min-h-[48px] rounded-xl bg-[#F5B700] text-[#0B0E14] font-bold text-sm hover:bg-[#D9A300] transition-colors disabled:opacity-60"
            >
              {authLoading
                ? 'Validando...'
                : status?.needsFirstRunSetup
                ? 'Salvar Credencial Global e Entrar'
                : 'Desbloquear Acesso Total'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  const backAction = onClose || onBack;
  const filteredUsers = registeredUsers.filter((u) => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return true;
    return u.username.toLowerCase().includes(q) || u.uid.toLowerCase().includes(q);
  });

  return (
    <div className="space-y-6 pb-8">
      {backAction && (
        <div>
          <button
            type="button"
            onClick={backAction}
            className="min-h-[40px] px-3.5 rounded-xl bg-[#151B26] border border-[#232B3A] text-xs sm:text-sm font-medium text-[#F8FAFC] inline-flex items-center gap-2 hover:border-[#F5B700]/60 transition-colors"
          >
            <ArrowLeft className="w-4 h-4 text-[#F5B700]" />
            Voltar
          </button>
        </div>
      )}

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 min-w-0">
        <div className="flex items-center gap-3 min-w-0">
          <BrandLogo variant="mark" className="w-9 h-9 sm:w-11 sm:h-11 shrink-0" />
          <div className="min-w-0">
            <p className="text-[11px] sm:text-xs font-medium text-[#F5B700] truncate">
              Sessão Global Admin ativa · {adminUsername || 'admin'}
            </p>
            <h1 className="font-display text-[23px] sm:text-4xl font-bold leading-tight text-[#F8FAFC] break-words">
              Painel Administrativo Total
            </h1>
            <p className="text-xs sm:text-sm text-[#94A3B8]">
              Edite, valide ou exclua qualquer informação de qualquer clube, campeonato e configuração do app.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="min-h-[38px] sm:min-h-[44px] px-3 sm:px-4 rounded-xl bg-[#151B26] border border-[#232B3A] text-xs font-semibold text-[#F8FAFC]"
            >
              Fechar
            </button>
          )}
          <button
            type="button"
            onClick={() => onSetAdminSession(null, null)}
            className="min-h-[38px] sm:min-h-[44px] px-3 sm:px-4 rounded-xl bg-[#151B26] border border-[#232B3A] text-xs font-semibold text-[#94A3B8] flex items-center gap-1.5 hover:border-[#EF4444]/60 hover:text-[#EF4444]"
          >
            <LogOut className="w-3.5 h-3.5 shrink-0" />
            <span>Ocultar e Sair do Admin</span>
          </button>
        </div>
      </div>

      {/* Admin Sub-Navigation Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar aura-scroll-fade p-1 rounded-xl bg-[var(--app-surface)] border border-[var(--app-border)]">
        {(
          [
            { id: 'teams', label: `Clubes (${allTeams.length})`, Icon: Users },
            {
              id: 'championships',
              label: `Torneios (${championships.length})`,
              Icon: Trophy,
            },
            { id: 'rachao', label: 'Rachão', Icon: Shuffle },
            { id: 'app', label: 'Config. & Acessos', Icon: Settings },
            { id: 'broadcast', label: 'Disparo Geral', Icon: Send },
            { id: 'logs', label: 'Auditorias', Icon: FileText },
          ] as const
        ).map(({ id, label, Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`min-h-[38px] sm:min-h-[40px] px-2.5 sm:px-3.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
              tab === id
                ? 'bg-[#F5B700] text-[#0B0E14] font-bold'
                : 'text-[#94A3B8] hover:text-[#F8FAFC]'
            }`}
          >
            <Icon className="w-3.5 h-3.5" />
            {label}
          </button>
        ))}
      </div>

      {/* Database moderation gate if Firebase Auth isn't signed in as admin yet */}
      {tab !== 'app' && tab !== 'logs' && !isFirebaseAdmin && (
        <div className="rounded-2xl bg-[#151B26] border border-[#F5B700]/45 p-4 sm:p-6 text-center space-y-4 min-w-0">
          <Shield className="w-8 h-8 text-[#F5B700] mx-auto" />
          <div className="space-y-1">
            <h2 className="font-display text-2xl font-bold text-[#F8FAFC]">
              Conecte a Conta em Nuvem para Editar Times
            </h2>
            <p className="text-sm text-[#94A3B8] max-w-md mx-auto">
              {auth.currentUser
                ? `A conta Firebase conectada (${auth.currentUser.email || auth.currentUser.uid}) ainda não possui permissão de administrador no banco em nuvem.`
                : 'Para carregar, editar, validar e excluir clubes salvos no Firestore, conecte sua conta Google administradora.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              disabled={fbConnecting}
              onClick={handleConnectGoogleAdmin}
              className="min-h-[44px] px-5 rounded-xl bg-[#F5B700] text-[#0B0E14] font-bold text-sm hover:bg-[#D9A300] disabled:opacity-60"
            >
              {fbConnecting ? 'Conectando...' : 'Conectar com Google Admin'}
            </button>
            <button
              type="button"
              onClick={() => setShowEmailConnect((v) => !v)}
              className="min-h-[44px] px-4 rounded-xl bg-[#0B0E14] border border-[#232B3A] text-xs font-semibold text-[#F8FAFC]"
            >
              Usar E-mail/Senha Firebase
            </button>
          </div>

          {showEmailConnect && (
            <form
              onSubmit={handleConnectEmailAdmin}
              className="max-w-sm mx-auto pt-3 border-t border-[#232B3A] space-y-2.5 text-left"
            >
              <input
                type="email"
                required
                value={fbEmail}
                onChange={(e) => setFbEmail(e.target.value)}
                placeholder="E-mail da conta Firebase admin"
                className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#0B0E14] border border-[#232B3A] text-xs text-[#F8FAFC] placeholder:text-[#94A3B8]/60 focus:outline-none focus:border-[#F5B700]"
              />
              <input
                type="password"
                required
                value={fbPass}
                onChange={(e) => setFbPass(e.target.value)}
                placeholder="Senha Firebase"
                className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#0B0E14] border border-[#232B3A] text-xs text-[#F8FAFC] placeholder:text-[#94A3B8]/60 focus:outline-none focus:border-[#F5B700]"
              />
              <button
                type="submit"
                disabled={fbConnecting}
                className="w-full min-h-[42px] rounded-xl bg-[#F5B700] text-[#0B0E14] font-bold text-xs hover:bg-[#D9A300]"
              >
                Conectar Conta Firebase
              </button>
            </form>
          )}
        </div>
      )}

      {/* Tab 1: Manage & Validate All Registered Teams */}
      {tab === 'teams' && isFirebaseAdmin && (
        <div className="space-y-4">
          {/* Validation Summary + Create Action */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {(
                [
                  { id: 'all', label: `Todos (${teamValidationCounts.total})` },
                  { id: 'pending', label: `Pendentes (${teamValidationCounts.pending})` },
                  { id: 'approved', label: `Validados (${teamValidationCounts.approved})` },
                  { id: 'rejected', label: `Rejeitados (${teamValidationCounts.rejected})` },
                ] as const
              ).map((pill) => (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setTeamValidationFilter(pill.id)}
                  className={`min-h-[36px] px-3 rounded-xl text-xs font-semibold border transition-colors ${
                    teamValidationFilter === pill.id
                      ? 'bg-[#F5B700] text-[#0B0E14] border-[#F5B700] font-bold'
                      : 'bg-[#151B26] text-[#94A3B8] border-[#232B3A] hover:text-[#F8FAFC]'
                  }`}
                >
                  {pill.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={openNewAdminTeamModal}
              className="min-h-[40px] px-4 rounded-xl bg-[#F5B700] text-[#0B0E14] text-xs font-bold flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 hover:bg-[#D9A300]"
            >
              <Plus className="w-4 h-4" />
              Cadastrar Clube
            </button>
          </div>

          {/* Search input */}
          <div className="relative">
            <Search className="w-4 h-4 text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={teamSearch}
              onChange={(e) => setTeamSearch(e.target.value)}
              placeholder="Buscar por nome do time, cidade, capitão ou ID..."
              className="w-full min-h-[44px] pl-10 pr-4 rounded-xl bg-[#151B26] border border-[#232B3A] text-sm text-[#F8FAFC] placeholder:text-[#94A3B8]/60 focus:outline-none focus:border-[#F5B700]"
            />
          </div>

          {filteredTeams.length === 0 ? (
            <div className="rounded-2xl bg-[#151B26] border border-[#232B3A] p-8 text-center">
              <p className="text-sm text-[#94A3B8]">
                Nenhum clube encontrado para este filtro.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredTeams.map((t) => {
                const vStatus = getEffectiveValidationStatus(t);
                const ownerUser = usersByUid[t.ownerId];
                return (
                  <div
                    key={t.id}
                    className="rounded-2xl bg-[#151B26] border border-[#232B3A] p-4 space-y-3"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div className="flex items-center gap-3 min-w-0">
                        <CrestAvatar
                          crestType={t.crestType}
                          crestImageUrl={t.crestImageUrl}
                          crestBuilder={t.crestBuilder}
                          teamName={t.name}
                          size="md"
                        />
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="font-semibold text-sm text-[#F8FAFC] truncate">
                              {t.name}
                            </p>
                            {vStatus === 'approved' ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#10B981]/15 border border-[#10B981]/40 text-[10px] font-bold text-[#10B981]">
                                <ShieldCheck className="w-3 h-3" />
                                Validado
                              </span>
                            ) : vStatus === 'rejected' ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#EF4444]/15 border border-[#EF4444]/40 text-[10px] font-bold text-[#EF4444]">
                                <ShieldOff className="w-3 h-3" />
                                Rejeitado
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#F5B700]/15 border border-[#F5B700]/40 text-[10px] font-bold text-[#F5B700]">
                                <ShieldAlert className="w-3 h-3" />
                                Pendente
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-[#94A3B8] truncate">
                            {t.city} · {MODALITY_LABELS[t.preferredFormat]} · {t.availability.length} horários
                          </p>
                          <p className="text-[11px] text-[#94A3B8]/80 truncate">
                            Capitão: {ownerUser ? ownerUser.username : t.ownerId}
                            {t.validatedAtLabel ? ` · Conferido em ${t.validatedAtLabel}` : ''}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {vStatus !== 'approved' && (
                          <button
                            type="button"
                            disabled={savingValidation}
                            onClick={() => handleQuickValidateTeam(t, 'approved', t.validationNote || '')}
                            className="min-h-[38px] px-3 rounded-xl bg-[#10B981]/15 border border-[#10B981]/40 text-xs font-semibold text-[#10B981] flex items-center gap-1.5 hover:bg-[#10B981]/25"
                          >
                            <Check className="w-3.5 h-3.5" />
                            Validar
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setValidatingTeam(t);
                            setValidationDraftStatus(
                              vStatus === 'approved' ? 'rejected' : vStatus
                            );
                            setValidationDraftNote(t.validationNote || '');
                          }}
                          className="min-h-[38px] px-3 rounded-xl bg-[#0B0E14] border border-[#232B3A] text-xs font-semibold text-[#F8FAFC] flex items-center gap-1.5 hover:border-[#F5B700]/60"
                        >
                          <ShieldCheck className="w-3.5 h-3.5 text-[#F5B700]" />
                          Validar / Parecer
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditAdminTeamModal(t)}
                          className="min-h-[38px] px-3 rounded-xl bg-[#0B0E14] border border-[#232B3A] text-xs font-semibold text-[#F8FAFC] flex items-center gap-1.5 hover:border-[#F5B700]"
                        >
                          <Edit3 className="w-3.5 h-3.5 text-[#F5B700]" />
                          Editar Tudo
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteTeam(t)}
                          className="min-h-[38px] px-3 rounded-xl bg-[#EF4444]/10 border border-[#EF4444]/35 text-xs font-semibold text-[#EF4444] flex items-center gap-1.5 hover:bg-[#EF4444]/20"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Excluir
                        </button>
                      </div>
                    </div>

                    {t.validationNote && (
                      <p className="text-xs text-[#94A3B8] bg-[#0B0E14] border border-[#232B3A] rounded-xl px-3 py-2">
                        Parecer da validação: {t.validationNote}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Tab 2: Manage All Championships */}
      {tab === 'championships' && isFirebaseAdmin && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-xl font-bold text-[#F8FAFC]">
                Campeonatos Oficiais e Independentes
              </h2>
              <p className="text-xs text-[#94A3B8]">
                Crie campeonatos oficiais (Públicos ou Privados com convite único por time) e gerencie torneios independentes.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setCreateAdminChampError('');
                setAdminChampMaxTeams(appConfig.defaultMaxTeams || 8);
                setShowCreateAdminChamp(true);
              }}
              className="min-h-[42px] px-4 rounded-xl bg-[#F5B700] text-[#0B0E14] text-xs font-bold flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 hover:bg-[#D9A300]"
            >
              <Plus className="w-4 h-4" />
              Criar Campeonato Oficial (Admin)
            </button>
          </div>

          {championships.length === 0 ? (
            <div className="rounded-2xl bg-[#151B26] border border-[#232B3A] p-8 text-center">
              <p className="text-sm text-[#94A3B8]">Nenhum campeonato cadastrado.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {championships.map((c) => {
                const isAdminManaged = c.creationType === 'admin_managed';
                const isPrivate = c.accessMode === 'private_invite';
                return (
                  <div
                    key={c.id}
                    className="rounded-2xl bg-[#151B26] border border-[#232B3A] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-semibold text-sm text-[#F8FAFC] truncate">{c.name}</p>
                        {isAdminManaged ? (
                          <span className="px-2 py-0.5 rounded-md bg-[#F5B700]/15 border border-[#F5B700]/40 text-[10px] font-bold text-[#F5B700]">
                            Oficial Admin
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-md bg-[#F5B700]/10 border border-[#F5B700]/30 text-[10px] font-bold text-[#F5B700]">
                            Organizador
                          </span>
                        )}
                        {isPrivate ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#0B0E14] border border-[#232B3A] text-[10px] font-bold text-[#F8FAFC]">
                            <KeyRound className="w-3 h-3 text-[#F5B700]" />
                            Privado (Link Único)
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#10B981]/15 border border-[#10B981]/40 text-[10px] font-bold text-[#10B981]">
                            <Globe className="w-3 h-3" />
                            Aberto ao Público
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[#94A3B8]">
                        {c.city} · {FORMAT_LABELS[c.format]} · {c.teamIds.length}/{c.maxTeams} times · {c.status}
                        {c.paymentReceiptCode ? ` · Ciclo ${c.paymentReceiptCode}` : ''}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {isPrivate && (
                        <button
                          type="button"
                          onClick={() => openInviteManagerModal(c)}
                          className="min-h-[40px] px-3 rounded-xl bg-[#0B0E14] border border-[#F5B700]/40 text-xs font-semibold text-[#F5B700] flex items-center gap-1.5 hover:bg-[#F5B700]/10"
                        >
                          <Ticket className="w-3.5 h-3.5" />
                          Convites por Time
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setEditingChamp(c)}
                        className="min-h-[40px] px-3 rounded-xl bg-[#0B0E14] border border-[#232B3A] text-xs font-semibold text-[#F8FAFC] flex items-center gap-1.5 hover:border-[#F5B700]/60"
                      >
                        <Edit3 className="w-3.5 h-3.5 text-[#F5B700]" />
                        Editar
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteChamp(c)}
                        className="min-h-[40px] px-3 rounded-xl bg-[#EF4444]/10 border border-[#EF4444]/35 text-xs font-semibold text-[#EF4444] flex items-center gap-1.5 hover:bg-[#EF4444]/20"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Excluir
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Tab 3: Global App Appearance, Rules & Cloud Admins */}
      {tab === 'app' && (
        <div className="space-y-6">
          <form
            onSubmit={handleSaveGlobalConfig}
            className="rounded-2xl bg-[#151B26] border border-[#232B3A] p-5 space-y-4"
          >
            <div className="flex items-center justify-between gap-4">
              <h2 className="font-display text-xl font-bold text-[#F8FAFC]">
                Identidade e Regras do Aplicativo
              </h2>
              <button
                type="button"
                onClick={handleResetConfig}
                className="min-h-[36px] px-3 rounded-lg bg-[#0B0E14] border border-[#232B3A] text-xs text-[#94A3B8] flex items-center gap-1.5 hover:text-[#F8FAFC] whitespace-nowrap shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Restaurar Padrão
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#94A3B8] mb-1">
                  Nome do aplicativo (Cabeçalho)
                </label>
                <input
                  type="text"
                  maxLength={40}
                  value={cfgForm.appName}
                  onChange={(e) =>
                    setCfgForm((prev) => ({ ...prev, appName: e.target.value }))
                  }
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#0B0E14] border border-[#232B3A] text-sm text-[#F8FAFC] focus:outline-none focus:border-[#F5B700]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#94A3B8] mb-1">
                  Subtítulo superior (Tela inicial)
                </label>
                <input
                  type="text"
                  maxLength={80}
                  value={cfgForm.heroEyebrow}
                  onChange={(e) =>
                    setCfgForm((prev) => ({ ...prev, heroEyebrow: e.target.value }))
                  }
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#0B0E14] border border-[#232B3A] text-sm text-[#F8FAFC] focus:outline-none focus:border-[#F5B700]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#94A3B8] mb-1">
                Chamada principal (Capa)
              </label>
              <input
                type="text"
                maxLength={140}
                value={cfgForm.heroHeadline}
                onChange={(e) =>
                  setCfgForm((prev) => ({ ...prev, heroHeadline: e.target.value }))
                }
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#0B0E14] border border-[#232B3A] text-sm text-[#F8FAFC] focus:outline-none focus:border-[#F5B700]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#94A3B8] mb-1">
                Descrição da capa
              </label>
              <textarea
                rows={2}
                maxLength={300}
                value={cfgForm.heroSubtitle}
                onChange={(e) =>
                  setCfgForm((prev) => ({ ...prev, heroSubtitle: e.target.value }))
                }
                className="w-full p-3.5 rounded-xl bg-[#0B0E14] border border-[#232B3A] text-sm text-[#F8FAFC] focus:outline-none focus:border-[#F5B700] resize-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#94A3B8] mb-1">
                Aviso global no topo do app (deixe vazio para ocultar)
              </label>
              <input
                type="text"
                maxLength={240}
                value={cfgForm.announcementBanner}
                onChange={(e) =>
                  setCfgForm((prev) => ({ ...prev, announcementBanner: e.target.value }))
                }
                placeholder="Ex.: Inscrições da Copa de Verão abertas até sexta-feira!"
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#0B0E14] border border-[#232B3A] text-sm text-[#F8FAFC] placeholder:text-[#94A3B8]/60 focus:outline-none focus:border-[#F5B700]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <button
                type="button"
                onClick={() =>
                  setCfgForm((prev) => ({
                    ...prev,
                    allowNewRegistrations: !prev.allowNewRegistrations,
                  }))
                }
                className="min-h-[52px] px-4 rounded-xl bg-[#0B0E14] border border-[#232B3A] flex items-center justify-between gap-3 text-left"
              >
                <div>
                  <p className="text-xs font-semibold text-[#F8FAFC]">Permitir novos cadastros</p>
                  <p className="text-[11px] text-[#94A3B8]">
                    {cfgForm.allowNewRegistrations ? 'Aberto para novos capitães' : 'Bloqueado'}
                  </p>
                </div>
                <span
                  className={`w-6 h-6 rounded-lg flex items-center justify-center ${
                    cfgForm.allowNewRegistrations
                      ? 'bg-[#10B981] text-[#0B0E14]'
                      : 'bg-[#151B26] border border-[#232B3A] text-transparent'
                  }`}
                >
                  <Check className="w-4 h-4" />
                </span>
              </button>

              <div>
                <label className="block text-xs font-medium text-[#94A3B8] mb-1">
                  Vagas padrão por campeonato
                </label>
                <select
                  value={cfgForm.defaultMaxTeams}
                  onChange={(e) =>
                    setCfgForm((prev) => ({
                      ...prev,
                      defaultMaxTeams: parseInt(e.target.value, 10),
                    }))
                  }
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

            {/* Championship Subscription Terms of Use (External plans, zero in-app prices) */}
            <div className="rounded-xl bg-[#0B0E14] border border-[#F5B700]/45 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#F5B700] uppercase tracking-wider flex items-center gap-1.5">
                  <Ticket className="w-4 h-4" />
                  Termos da Assinatura de Campeonatos (Ciclo de 2 · Externo)
                </span>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#94A3B8] mb-1">
                  Texto exibido nos termos de utilização (autonomia, 2 campeonatos por ciclo e suporte técnico)
                </label>
                <textarea
                  rows={3}
                  maxLength={400}
                  value={cfgForm.championshipOrganizerDisclaimer || ''}
                  onChange={(e) =>
                    setCfgForm((prev) => ({
                      ...prev,
                      championshipOrganizerDisclaimer: e.target.value,
                    }))
                  }
                  className="w-full p-3 rounded-xl bg-[#151B26] border border-[#232B3A] text-xs text-[#F8FAFC] focus:outline-none focus:border-[#F5B700] resize-none"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={savingCfg}
              className="w-full min-h-[48px] rounded-xl bg-[#F5B700] text-[#0B0E14] font-bold text-sm hover:bg-[#D9A300] disabled:opacity-60"
            >
              {savingCfg ? 'Salvando no servidor...' : 'Aplicar Alterações em Todo o App'}
            </button>
          </form>

          {paymentPasses.length > 0 && (
            <div className="rounded-2xl bg-[#151B26] border border-[#232B3A] p-5 space-y-3">
              <h2 className="font-display text-xl font-bold text-[#F8FAFC] flex items-center gap-2">
                <Ticket className="w-5 h-5 text-[#F5B700]" />
                Ciclos de Organizador ({paymentPasses.length})
              </h2>
              <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                {paymentPasses.map((p) => {
                  const totalCredits = p.creditsTotal ?? 2;
                  const usedCredits =
                    typeof p.creditsUsed === 'number'
                      ? p.creditsUsed
                      : p.status === 'consumed'
                      ? totalCredits
                      : 0;
                  const remaining = Math.max(0, totalCredits - usedCredits);
                  return (
                    <div
                      key={p.id}
                      className="rounded-xl bg-[#0B0E14] border border-[#232B3A] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <div>
                        <span className="font-mono font-bold text-[#F8FAFC]">{p.receiptCode}</span>{' '}
                        <span className="text-[#94A3B8]">
                          · {usedCredits}/{totalCredits} campeonatos usados
                        </span>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                          remaining === 0 || p.status === 'consumed'
                            ? 'bg-[#151B26] text-[#94A3B8]'
                            : 'bg-[#10B981]/15 text-[#10B981]'
                        }`}
                      >
                        {remaining === 0 || p.status === 'consumed'
                          ? 'Concluída (2/2)'
                          : `${remaining} ${remaining === 1 ? 'restante' : 'restantes'}`}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {isFirebaseAdmin && (
            <div className="rounded-2xl bg-[#151B26] border border-[#232B3A] p-5 space-y-4">
              <div>
                <h2 className="font-display text-xl font-bold text-[#F8FAFC] flex items-center gap-2">
                  <UserCheck className="w-5 h-5 text-[#F5B700]" />
                  Contas com Permissão de Banco em Nuvem ({registeredUsers.length})
                </h2>
                <p className="text-xs text-[#94A3B8]">
                  Autorize outras contas Firebase a operar edições administrativas na nuvem caso precisem conectar após o login global.
                </p>
              </div>

              <input
                type="text"
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder="Filtrar usuários por nome ou UID..."
                className="w-full min-h-[40px] px-3.5 rounded-xl bg-[#0B0E14] border border-[#232B3A] text-xs text-[#F8FAFC] placeholder:text-[#94A3B8]/60 focus:outline-none focus:border-[#F5B700]"
              />

              <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                {filteredUsers.map((u) => {
                  const hasRole = adminRoleUids.has(u.uid);
                  const isSelf = auth.currentUser?.uid === u.uid;
                  const teamObj = u.teamId ? teamsMap[u.teamId] : null;
                  return (
                    <div
                      key={u.uid}
                      className="rounded-xl bg-[#0B0E14] border border-[#232B3A] p-3 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#F8FAFC] truncate">
                          {u.username}{' '}
                          {isSelf && <span className="text-[#10B981]">(Você)</span>}
                        </p>
                        <p className="text-[11px] text-[#94A3B8] truncate">
                          {teamObj ? `Clube: ${teamObj.name}` : 'Sem clube'} · UID: {u.uid}
                        </p>
                      </div>
                      {!isSelf && (
                        <button
                          type="button"
                          disabled={togglingAdminUid === u.uid}
                          onClick={() => handleToggleCloudAdmin(u)}
                          className={`min-h-[34px] px-3 rounded-lg text-[11px] font-semibold border whitespace-nowrap shrink-0 ${
                            hasRole
                              ? 'bg-[#F5B700]/15 border-[#F5B700]/45 text-[#F5B700]'
                              : 'bg-[#151B26] border-[#232B3A] text-[#94A3B8] hover:text-[#F8FAFC]'
                          }`}
                        >
                          {togglingAdminUid === u.uid
                            ? 'Salvando...'
                            : hasRole
                            ? 'Remover Nuvem Admin'
                            : 'Autorizar Nuvem Admin'}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Tab 4: Global Newsletter Broadcast */}
      {tab === 'broadcast' && isFirebaseAdmin && (
        <form
          onSubmit={handleBroadcastNewsletter}
          className="rounded-2xl bg-[#151B26] border border-[#232B3A] p-5 space-y-4"
        >
          <h2 className="font-display text-xl font-bold text-[#F8FAFC]">
            Disparar Newsletter para Todos os Capitães ({registeredUsers.length})
          </h2>
          <div>
            <label className="block text-xs font-medium text-[#94A3B8] mb-1">
              Assunto do comunicado
            </label>
            <input
              type="text"
              required
              maxLength={LIMITS.NOTIF_TITLE_MAX}
              value={newsTitle}
              onChange={(e) => setNewsTitle(e.target.value)}
              placeholder="Ex.: Nova Temporada AURA FUT — Inscrições Abertas!"
              className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#0B0E14] border border-[#232B3A] text-sm text-[#F8FAFC] placeholder:text-[#94A3B8]/60 focus:outline-none focus:border-[#F5B700]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#94A3B8] mb-1">
              Mensagem da Newsletter
            </label>
            <textarea
              required
              rows={4}
              maxLength={LIMITS.NOTIF_BODY_MAX}
              value={newsBody}
              onChange={(e) => setNewsBody(e.target.value)}
              placeholder="Escreva as novidades dos campeonatos, datas de abertura e avisos gerais..."
              className="w-full p-3.5 rounded-xl bg-[#0B0E14] border border-[#232B3A] text-sm text-[#F8FAFC] placeholder:text-[#94A3B8]/60 focus:outline-none focus:border-[#F5B700] resize-none"
            />
          </div>
          <button
            type="submit"
            disabled={sendingNews}
            className="min-h-[48px] px-6 rounded-xl bg-[#F5B700] text-[#0B0E14] font-bold text-sm flex items-center gap-2 hover:bg-[#D9A300] disabled:opacity-60"
          >
            <Send className="w-4 h-4" />
            {sendingNews ? 'Enviando...' : 'Disparar para Todos'}
          </button>
        </form>
      )}

      {/* Tab: RACHAO Paid Access Control */}
      {tab === 'rachao' && isFirebaseAdmin && (
        <div className="rounded-2xl bg-[#151B26] border border-[#232B3A] p-4 sm:p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-xl font-bold text-[#F8FAFC] flex items-center gap-2">
                <Shuffle className="w-5 h-5 text-[#F5B700]" />
                Acessos do Rachão (Teste 1h e Pago)
              </h2>
              <p className="text-xs text-[#94A3B8]">
                Libere ou bloqueie o acesso pago de quem negociou pelo WhatsApp.
              </p>
            </div>
            <span className="text-xs font-mono text-[#10B981] shrink-0">
              {Object.values(rachaoAccessMap).filter((r) => r.unlocked).length} liberados
            </span>
          </div>

          <div className="relative">
            <Search className="w-4 h-4 text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={rachaoSearch}
              onChange={(e) => setRachaoSearch(e.target.value)}
              placeholder="Buscar por nome ou colar código (UID)..."
              className="w-full min-h-[44px] pl-10 pr-3.5 rounded-xl bg-[#0B0E14] border border-[#232B3A] text-[16px] sm:text-sm text-[#F8FAFC] placeholder:text-[#64748B] focus:outline-none focus:border-[#F5B700]"
            />
          </div>

          <div className="space-y-2 max-h-[460px] overflow-y-auto pr-1">
            {registeredUsers
              .filter((u) => {
                const q = rachaoSearch.trim().toLowerCase();
                if (!q) return true;
                return (
                  u.username.toLowerCase().includes(q) ||
                  u.uid.toLowerCase().includes(q)
                );
              })
              .map((u) => {
                const rec = rachaoAccessMap[u.uid];
                const startedMs = timestampToMs(rec?.trialStartedAt);
                const msLeft = startedMs !== null ? startedMs + RACHAO_TRIAL_MS - Date.now() : 0;
                const isUnlocked = Boolean(rec?.unlocked);
                const statusLabel = isUnlocked
                  ? 'Liberado (pago)'
                  : startedMs === null
                  ? 'Teste não iniciado'
                  : msLeft > 0
                  ? `Teste ativo (${formatRemainingTrial(msLeft)})`
                  : 'Teste expirado';

                return (
                  <div
                    key={u.uid}
                    className="rounded-xl bg-[#0B0E14] border border-[#232B3A] p-3 flex flex-wrap items-center justify-between gap-2.5"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#F8FAFC] truncate">{u.username}</p>
                      <p className="text-[11px] font-mono text-[#94A3B8] truncate max-w-[240px]">
                        {u.uid}
                      </p>
                      <p
                        className={`text-[11px] font-semibold mt-0.5 ${
                          isUnlocked
                            ? 'text-[#10B981]'
                            : startedMs !== null && msLeft > 0
                            ? 'text-[#F5B700]'
                            : 'text-[#94A3B8]'
                        }`}
                      >
                        {statusLabel}
                      </p>
                    </div>

                    <button
                      type="button"
                      disabled={togglingRachaoUid === u.uid}
                      onClick={() => handleToggleRachaoAccess(u.uid, !isUnlocked)}
                      className={`min-h-[40px] px-4 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-50 ${
                        isUnlocked
                          ? 'bg-[#EF4444]/15 border border-[#EF4444]/40 text-[#EF4444] hover:bg-[#EF4444]/25'
                          : 'bg-[#10B981] text-[#0B0E14] hover:bg-[#059669]'
                      }`}
                    >
                      {isUnlocked ? (
                        <>
                          <Lock className="w-3.5 h-3.5" />
                          Bloquear
                        </>
                      ) : (
                        <>
                          <LockOpen className="w-3.5 h-3.5" />
                          Liberar acesso
                        </>
                      )}
                    </button>
                  </div>
                );
              })}
          </div>
        </div>
      )}

      {/* Tab 5: Admin Audit Logs */}
      {tab === 'logs' && (
        <div className="rounded-2xl bg-[#151B26] border border-[#232B3A] p-5 space-y-4">
          <div>
            <h2 className="font-display text-xl font-bold text-[#F8FAFC]">
              Registro de Auditoria — Reinícios de Tabela
            </h2>
            <p className="text-xs text-[#94A3B8]">
              Histórico oficial com data e hora de Brasília de todas as tabelas reiniciadas pelos organizadores mediante confirmação de senha de login.
            </p>
          </div>

          {loadingLogs ? (
            <AuditLogsSkeleton count={3} />
          ) : auditLogs.length === 0 ? (
            <div className="rounded-xl bg-[#0B0E14] border border-[#232B3A] p-6 text-center">
              <p className="text-xs sm:text-sm text-[#94A3B8]">
                Nenhum reinício manual de tabela registrado até o momento.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {auditLogs.map((log) => (
                <div
                  key={log.id}
                  className="rounded-xl bg-[#0B0E14] border border-[#232B3A] p-4 space-y-1.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm font-bold text-[#F8FAFC]">
                      {log.championshipName}
                    </span>
                    <span className="font-mono text-[11px] text-[#F5B700]">
                      {log.brasiliaTimestamp} (BRT)
                    </span>
                  </div>
                  <p className="text-xs text-[#94A3B8]">
                    Responsável: <strong className="text-[#F8FAFC]">{log.actorName}</strong> (UID:{' '}
                    <span className="font-mono text-[#94A3B8]">{log.actorUid}</span>)
                  </p>
                  {log.action === 'update_match_score' ? (
                    <p className="text-xs text-[#94A3B8]">
                      Placar: <span className="font-mono text-[#CBD5E1]">{log.previousScore || '-'}</span> →{' '}
                      <strong className="font-mono text-[#10B981]">{log.newScore || '-'}</strong>
                      {log.matchId && (
                        <>
                          {' '}· Partida <span className="font-mono text-[#94A3B8]">{log.matchId}</span>
                        </>
                      )}
                    </p>
                  ) : log.action === 'remove_team_from_championship' ? (
                    <p className="text-xs text-[#94A3B8]">
                      Time removido:{' '}
                      <strong className="text-[#EF4444]">
                        {log.removedTeamName || log.removedTeamId || '-'}
                      </strong>
                    </p>
                  ) : (
                    <p className="text-xs text-[#94A3B8]">
                      Alteração:{' '}
                      {log.previousFormat ? FORMAT_LABELS[log.previousFormat] : '-'} →{' '}
                      <strong className="text-[#10B981]">
                        {log.newFormat ? FORMAT_LABELS[log.newFormat] : '-'}
                      </strong>{' '}
                      · {log.deletedMatchesCount ?? 0} jogo(s) apagado(s)
                    </p>
                  )}
                  {log.reason && (
                    <p className="text-xs text-[#94A3B8] bg-[#151B26] rounded-lg px-3 py-2 border border-[#232B3A]">
                      Motivo informado: {log.reason}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Full Admin Team Edit & Validation Modal */}
      {editingTeam && (
        <div className="fixed inset-0 z-50 bg-[#0B0E14]/85 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <form
            onSubmit={handleSaveAdminTeamEdit}
            className="w-full max-w-2xl max-h-[90dvh] overflow-y-auto scroll-touch rounded-t-3xl sm:rounded-2xl bg-[#151B26] border border-[#232B3A] p-5 sm:p-6 pb-sheet-safe space-y-5"
          >
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold text-[#F5B700]">
                  Edição Total Administrativa
                </p>
                <h3 className="font-display text-2xl font-bold text-[#F8FAFC]">
                  {isCreatingTeam ? 'Cadastrar Clube' : `Editar ${editingTeam.name}`}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setEditingTeam(null);
                  setIsCreatingTeam(false);
                }}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center text-[#94A3B8] hover:text-[#F8FAFC]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Section 1: Crest / Logo */}
            <div className="rounded-xl bg-[#0B0E14] border border-[#232B3A] p-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#F8FAFC] uppercase tracking-wider">
                  Brasão / Logo do Clube
                </span>
                <div className="grid grid-cols-2 p-1 rounded-xl bg-[#151B26] border border-[#232B3A]">
                  <button
                    type="button"
                    onClick={() =>
                      setEditingTeam((prev) => (prev ? { ...prev, crestType: 'builder' } : null))
                    }
                    className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold flex items-center gap-1.5 ${
                      editingTeam.crestType === 'builder'
                        ? 'bg-[#F5B700] text-[#0B0E14] font-bold'
                        : 'text-[#94A3B8]'
                    }`}
                  >
                    <Palette className="w-3.5 h-3.5" />
                    Estúdio SVG
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setEditingTeam((prev) => (prev ? { ...prev, crestType: 'upload' } : null))
                    }
                    className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold flex items-center gap-1.5 ${
                      editingTeam.crestType === 'upload'
                        ? 'bg-[#F5B700] text-[#0B0E14] font-bold'
                        : 'text-[#94A3B8]'
                    }`}
                  >
                    <Upload className="w-3.5 h-3.5" />
                    Imagem
                  </button>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row items-center gap-4">
                <CrestAvatar
                  crestType={editingTeam.crestType}
                  crestImageUrl={editingTeam.crestImageUrl}
                  crestBuilder={editingTeam.crestBuilder}
                  teamName={editingTeam.name || 'Clube'}
                  size="lg"
                />

                {editingTeam.crestType === 'upload' ? (
                  <label className="flex-1 w-full min-h-[88px] rounded-xl border border-dashed border-[#232B3A] bg-[#151B26] flex flex-col items-center justify-center p-3 cursor-pointer text-center hover:border-[#F5B700]">
                    <Upload className="w-5 h-5 text-[#F5B700] mb-1" />
                    <span className="text-xs text-[#F8FAFC] font-medium">
                      Clique para enviar novo escudo (PNG/JPG/WebP)
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleEditingTeamFileChange}
                      className="hidden"
                    />
                  </label>
                ) : (
                  <div className="flex-1 w-full space-y-3">
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        maxLength={4}
                        value={editingTeam.crestBuilder.initials}
                        onChange={(e) =>
                          setEditingTeam((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  crestBuilder: {
                                    ...prev.crestBuilder,
                                    initials: e.target.value.toUpperCase().slice(0, 4),
                                  },
                                }
                              : null
                          )
                        }
                        placeholder="Sigla"
                        className="min-h-[38px] px-3 rounded-lg bg-[#151B26] border border-[#232B3A] text-xs font-mono uppercase text-[#F8FAFC]"
                      />
                      <select
                        value={editingTeam.crestBuilder.shape}
                        onChange={(e) =>
                          setEditingTeam((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  crestBuilder: {
                                    ...prev.crestBuilder,
                                    shape: e.target.value as CrestShape,
                                  },
                                }
                              : null
                          )
                        }
                        className="min-h-[38px] px-3 rounded-lg bg-[#151B26] border border-[#232B3A] text-xs text-[#F8FAFC]"
                      >
                        {SHAPES.map((s) => (
                          <option key={s.key} value={s.key}>
                            Formato: {s.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {ICONS.map((ic) => (
                        <button
                          key={ic.key}
                          type="button"
                          onClick={() =>
                            setEditingTeam((prev) =>
                              prev
                                ? {
                                    ...prev,
                                    crestBuilder: { ...prev.crestBuilder, icon: ic.key },
                                  }
                                : null
                            )
                          }
                          className={`px-2.5 py-1 rounded-lg text-[11px] border ${
                            editingTeam.crestBuilder.icon === ic.key
                              ? 'bg-[#F5B700]/20 border-[#F5B700] text-[#F5B700] font-semibold'
                              : 'bg-[#151B26] border-[#232B3A] text-[#94A3B8]'
                          }`}
                        >
                          {ic.label}
                        </button>
                      ))}
                    </div>
                    <div className="flex flex-wrap items-center gap-3">
                      <div className="flex items-center gap-1">
                        <span className="text-[10px] text-[#94A3B8]">C1:</span>
                        {COLOR_PRESETS.slice(0, 5).map((c) => (
                          <button
                            key={`admin-c1-${c}`}
                            type="button"
                            onClick={() =>
                              setEditingTeam((prev) =>
                                prev
                                  ? {
                                      ...prev,
                                      crestBuilder: { ...prev.crestBuilder, primaryColor: c },
                                    }
                                  : null
                              )
                            }
                            style={{ backgroundColor: c }}
                            className={`w-5 h-5 rounded border ${
                              editingTeam.crestBuilder.primaryColor === c
                                ? 'border-[#F8FAFC] scale-110'
                                : 'border-[#232B3A]'
                            }`}
                          />
                        ))}
                      </div>
                      <div className="flex items-center gap-1">
                        <span className="text-[10px] text-[#94A3B8]">C2:</span>
                        {COLOR_PRESETS.slice(2, 7).map((c) => (
                          <button
                            key={`admin-c2-${c}`}
                            type="button"
                            onClick={() =>
                              setEditingTeam((prev) =>
                                prev
                                  ? {
                                      ...prev,
                                      crestBuilder: { ...prev.crestBuilder, secondaryColor: c },
                                    }
                                  : null
                              )
                            }
                            style={{ backgroundColor: c }}
                            className={`w-5 h-5 rounded border ${
                              editingTeam.crestBuilder.secondaryColor === c
                                ? 'border-[#F8FAFC] scale-110'
                                : 'border-[#232B3A]'
                            }`}
                          />
                        ))}
                      </div>
                      <div className="flex items-center gap-1">
                        <span className="text-[10px] text-[#94A3B8]">Det:</span>
                        {['#F5B700', '#10B981', '#F8FAFC', '#38BDF8'].map((c) => (
                          <button
                            key={`admin-ac-${c}`}
                            type="button"
                            onClick={() =>
                              setEditingTeam((prev) =>
                                prev
                                  ? {
                                      ...prev,
                                      crestBuilder: { ...prev.crestBuilder, accentColor: c },
                                    }
                                  : null
                              )
                            }
                            style={{ backgroundColor: c }}
                            className={`w-5 h-5 rounded border ${
                              editingTeam.crestBuilder.accentColor === c
                                ? 'border-[#F8FAFC] scale-110'
                                : 'border-[#232B3A]'
                            }`}
                          />
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Section 2: Identity */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#94A3B8] mb-1">
                  Nome do time
                </label>
                <input
                  type="text"
                  required
                  maxLength={LIMITS.TEAM_NAME_MAX}
                  value={editingTeam.name}
                  onChange={(e) =>
                    setEditingTeam((prev) => (prev ? { ...prev, name: e.target.value } : null))
                  }
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#0B0E14] border border-[#232B3A] text-sm text-[#F8FAFC] focus:outline-none focus:border-[#F5B700]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#94A3B8] mb-1">
                  Cidade-sede
                </label>
                <PlaceVenuePicker
                  mode="city"
                  accentColor="amber"
                  required
                  maxLength={LIMITS.CITY_MAX}
                  value={editingTeam.city}
                  onChangeText={(next) =>
                    setEditingTeam((prev) => (prev ? { ...prev, city: next } : null))
                  }
                  onSelectPlace={(v) =>
                    setEditingTeam((prev) =>
                      prev ? { ...prev, city: v.label.slice(0, LIMITS.CITY_MAX) } : null
                    )
                  }
                  placeholder="Ex.: São Paulo - SP"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#94A3B8] mb-1">
                Campo / Arena de Mando (Google Maps)
              </label>
              <PlaceVenuePicker
                mode="venue"
                accentColor="amber"
                maxLength={100}
                value={editingTeam.homeVenue || ''}
                onChangeText={(next) =>
                  setEditingTeam((prev) =>
                    prev
                      ? {
                          ...prev,
                          homeVenue: next,
                          ...(next.trim()
                            ? {}
                            : { homePlaceId: '', homeLat: undefined, homeLng: undefined }),
                        }
                      : null
                  )
                }
                hasCoordinates={
                  typeof editingTeam.homeLat === 'number' &&
                  typeof editingTeam.homeLng === 'number'
                }
                onClearCoordinates={() =>
                  setEditingTeam((prev) =>
                    prev
                      ? { ...prev, homePlaceId: '', homeLat: undefined, homeLng: undefined }
                      : null
                  )
                }
                onSelectPlace={(v) =>
                  setEditingTeam((prev) =>
                    prev
                      ? {
                          ...prev,
                          homeVenue: v.label.slice(0, 100),
                          homePlaceId: v.placeId,
                          homeLat: v.lat,
                          homeLng: v.lng,
                        }
                      : null
                  )
                }
                placeholder="Ex.: Arena Sul, Centro Esportivo..."
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#94A3B8] mb-1">
                  Modalidade
                </label>
                <select
                  value={editingTeam.preferredFormat}
                  onChange={(e) =>
                    setEditingTeam((prev) =>
                      prev ? { ...prev, preferredFormat: e.target.value as Modality } : null
                    )
                  }
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#0B0E14] border border-[#232B3A] text-sm text-[#F8FAFC]"
                >
                  <option value="campo">Campo</option>
                  <option value="society">Society</option>
                  <option value="futsal">Futsal</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#94A3B8] mb-1">
                  Observação de horário / campo
                </label>
                <input
                  type="text"
                  maxLength={LIMITS.AVAILABILITY_NOTE_MAX}
                  value={editingTeam.availabilityNote}
                  onChange={(e) =>
                    setEditingTeam((prev) =>
                      prev ? { ...prev, availabilityNote: e.target.value } : null
                    )
                  }
                  placeholder="Ex.: Arena Sul · sábados à tarde"
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#0B0E14] border border-[#232B3A] text-sm text-[#F8FAFC]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#94A3B8] mb-1">
                Biografia do clube (mín. 10 caracteres)
              </label>
              <textarea
                rows={3}
                required
                minLength={LIMITS.BIO_MIN}
                maxLength={LIMITS.BIO_MAX}
                value={editingTeam.bio}
                onChange={(e) =>
                  setEditingTeam((prev) => (prev ? { ...prev, bio: e.target.value } : null))
                }
                className="w-full p-3.5 rounded-xl bg-[#0B0E14] border border-[#232B3A] text-sm text-[#F8FAFC] resize-none"
              />
            </div>

            {/* Section 3: Full Availability Matrix */}
            <div className="rounded-xl bg-[#0B0E14] border border-[#232B3A] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#F8FAFC] flex items-center gap-1.5">
                  <CalendarClock className="w-4 h-4 text-[#10B981]" />
                  Disponibilidade de Dias e Horários ({editingTeam.availability.length})
                </span>
              </div>
              <div className="space-y-1.5">
                {DAYS_OF_WEEK.map((day) => (
                  <div
                    key={day.key}
                    className="grid grid-cols-12 items-center gap-1.5 py-1 border-b border-[#232B3A]/60 last:border-b-0"
                  >
                    <span className="col-span-3 text-xs font-medium text-[#94A3B8]">
                      {day.label}
                    </span>
                    <div className="col-span-9 grid grid-cols-3 gap-1.5">
                      {TIME_PERIODS.map((period) => {
                        const code = `${day.key}:${period.key}`;
                        const active = editingTeam.availability.includes(code);
                        return (
                          <button
                            key={code}
                            type="button"
                            onClick={() => toggleEditingTeamSlot(day.key, period.key)}
                            className={`min-h-[34px] rounded-lg text-[11px] font-semibold border transition-colors ${
                              active
                                ? 'bg-[#10B981]/20 border-[#10B981] text-[#10B981]'
                                : 'bg-[#151B26] border-[#232B3A] text-[#94A3B8] hover:text-[#F8FAFC]'
                            }`}
                          >
                            {period.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Section 4: Official Validation */}
            <div className="rounded-xl bg-[#0B0E14] border border-[#F5B700]/30 p-4 space-y-3">
              <label className="block text-xs font-bold text-[#F5B700] uppercase tracking-wider">
                Validação Cadastral do Clube
              </label>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { key: 'approved', label: 'Validado' },
                    { key: 'pending', label: 'Em Análise' },
                    { key: 'rejected', label: 'Rejeitado' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() =>
                      setEditingTeam((prev) =>
                        prev ? { ...prev, validationStatus: opt.key } : null
                      )
                    }
                    className={`min-h-[40px] rounded-xl text-xs font-bold border ${
                      (editingTeam.validationStatus || 'pending') === opt.key
                        ? opt.key === 'approved'
                          ? 'bg-[#10B981] text-[#0B0E14] border-[#10B981]'
                          : opt.key === 'rejected'
                          ? 'bg-[#EF4444] text-[#F8FAFC] border-[#EF4444]'
                          : 'bg-[#F5B700] text-[#0B0E14] border-[#F5B700]'
                        : 'bg-[#151B26] border-[#232B3A] text-[#94A3B8]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <input
                type="text"
                maxLength={LIMITS.TEAM_VALIDATION_NOTE_MAX}
                value={editingTeam.validationNote || ''}
                onChange={(e) =>
                  setEditingTeam((prev) =>
                    prev ? { ...prev, validationNote: e.target.value } : null
                  )
                }
                placeholder="Parecer da validação (opcional — ex.: Escudo e dados conferidos)"
                className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#151B26] border border-[#232B3A] text-xs text-[#F8FAFC]"
              />
            </div>

            {teamEditorError && (
              <div className="rounded-xl bg-[#EF4444]/10 border border-[#EF4444]/30 p-3 text-xs text-red-200">
                {teamEditorError}
              </div>
            )}

            <button
              type="submit"
              disabled={savingTeamEdit}
              className="w-full min-h-[48px] rounded-xl bg-[#F5B700] hover:bg-[#D9A300] text-[#0B0E14] font-bold text-sm disabled:opacity-60 transition-colors"
            >
              {savingTeamEdit
                ? 'Salvando alterações...'
                : isCreatingTeam
                ? 'Cadastrar Clube e Validar'
                : 'Salvar Todas as Alterações do Clube'}
            </button>
          </form>
        </div>
      )}

      {/* Team Validation Drawer Modal */}
      {validatingTeam && (
        <div className="fixed inset-0 z-50 bg-[#0B0E14]/85 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="w-full max-w-md max-h-[90dvh] overflow-y-auto scroll-touch rounded-t-3xl sm:rounded-2xl bg-[#151B26] border border-[#232B3A] p-5 sm:p-6 pb-sheet-safe space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-2xl font-bold text-[#F8FAFC]">
                Validar {validatingTeam.name}
              </h3>
              <button
                type="button"
                onClick={() => setValidatingTeam(null)}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center text-[#94A3B8] hover:text-[#F8FAFC]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { key: 'approved', label: 'Aprovar' },
                  { key: 'pending', label: 'Pendente' },
                  { key: 'rejected', label: 'Rejeitar' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setValidationDraftStatus(opt.key)}
                  className={`min-h-[42px] rounded-xl text-xs font-bold border ${
                    validationDraftStatus === opt.key
                      ? opt.key === 'approved'
                        ? 'bg-[#10B981] text-[#0B0E14] border-[#10B981]'
                        : opt.key === 'rejected'
                        ? 'bg-[#EF4444] text-[#F8FAFC] border-[#EF4444]'
                        : 'bg-[#F5B700] text-[#0B0E14] border-[#F5B700]'
                      : 'bg-[#0B0E14] border-[#232B3A] text-[#94A3B8]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div>
              <label className="block text-xs font-medium text-[#94A3B8] mb-1">
                Observação / Parecer (opcional)
              </label>
              <textarea
                rows={3}
                maxLength={LIMITS.TEAM_VALIDATION_NOTE_MAX}
                value={validationDraftNote}
                onChange={(e) => setValidationDraftNote(e.target.value)}
                placeholder="Informe detalhes de validação ou ajustes necessários ao capitão..."
                className="w-full p-3.5 rounded-xl bg-[#0B0E14] border border-[#232B3A] text-xs text-[#F8FAFC] resize-none"
              />
            </div>

            <button
              type="button"
              disabled={savingValidation}
              onClick={() =>
                handleQuickValidateTeam(
                  validatingTeam,
                  validationDraftStatus,
                  validationDraftNote
                )
              }
              className="w-full min-h-[48px] rounded-xl bg-[#F5B700] hover:bg-[#D9A300] text-[#0B0E14] font-bold text-sm disabled:opacity-60 transition-colors"
            >
              {savingValidation ? 'Salvando parecer...' : 'Confirmar Validação'}
            </button>
          </div>
        </div>
      )}

      {/* Confirm Delete Team Modal */}
      {confirmDeleteTeam && (
        <div className="fixed inset-0 z-50 bg-[#0B0E14]/85 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="w-full max-w-sm max-h-[90dvh] overflow-y-auto scroll-touch rounded-t-3xl sm:rounded-2xl bg-[#151B26] border border-[#EF4444]/40 p-5 sm:p-6 pb-sheet-safe space-y-4">
            <h3 className="font-display text-2xl font-bold text-[#F8FAFC]">
              Excluir Clube?
            </h3>
            <p className="text-xs text-[#94A3B8] leading-relaxed">
              Você está prestes a excluir definitivamente{' '}
              <strong className="text-[#F8FAFC]">{confirmDeleteTeam.name}</strong> e desvincular o perfil do capitão associado. Essa ação não pode ser desfeita.
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmDeleteTeam(null)}
                className="min-h-[44px] rounded-xl bg-[#0B0E14] border border-[#232B3A] text-xs font-semibold text-[#F8FAFC]"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={deletingTeamBusy}
                onClick={handleConfirmDeleteTeam}
                className="min-h-[44px] rounded-xl bg-[#EF4444] text-[#F8FAFC] text-xs font-bold hover:bg-red-600 disabled:opacity-60"
              >
                {deletingTeamBusy ? 'Excluindo...' : 'Sim, Excluir'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Admin Championship Edit Modal */}
      {editingChamp && (
        <div className="fixed inset-0 z-50 bg-[#0B0E14]/85 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <form
            onSubmit={handleSaveAdminChampEdit}
            className="w-full max-w-md max-h-[90dvh] overflow-y-auto scroll-touch rounded-t-3xl sm:rounded-2xl bg-[#151B26] border border-[#232B3A] p-5 sm:p-6 pb-sheet-safe space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-2xl font-bold text-[#F8FAFC]">
                Editar Campeonato
              </h3>
              <button
                type="button"
                onClick={() => setEditingChamp(null)}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center text-[#94A3B8] hover:text-[#F8FAFC]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <input
              type="text"
              required
              value={editingChamp.name}
              onChange={(e) =>
                setEditingChamp((prev) => (prev ? { ...prev, name: e.target.value } : null))
              }
              className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#0B0E14] border border-[#232B3A] text-sm text-[#F8FAFC]"
            />
            <input
              type="text"
              required
              value={editingChamp.city}
              onChange={(e) =>
                setEditingChamp((prev) => (prev ? { ...prev, city: e.target.value } : null))
              }
              className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#0B0E14] border border-[#232B3A] text-sm text-[#F8FAFC]"
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={editingChamp.status}
                onChange={(e) =>
                  setEditingChamp((prev) =>
                    prev ? { ...prev, status: e.target.value as ChampionshipStatus } : null
                  )
                }
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#0B0E14] border border-[#232B3A] text-sm text-[#F8FAFC]"
              >
                <option value="open">Aberto</option>
                <option value="ongoing">Em andamento</option>
                <option value="finished">Encerrado</option>
              </select>
              <select
                value={editingChamp.accessMode || 'public'}
                onChange={(e) =>
                  setEditingChamp((prev) =>
                    prev
                      ? { ...prev, accessMode: e.target.value as ChampionshipAccessMode }
                      : null
                  )
                }
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#0B0E14] border border-[#232B3A] text-sm text-[#F8FAFC]"
              >
                <option value="public">Entrada: Pública</option>
                <option value="private_invite">Entrada: Privada (Convite)</option>
              </select>
            </div>
            <textarea
              rows={3}
              value={editingChamp.description}
              onChange={(e) =>
                setEditingChamp((prev) =>
                  prev ? { ...prev, description: e.target.value } : null
                )
              }
              className="w-full p-3.5 rounded-xl bg-[#0B0E14] border border-[#232B3A] text-sm text-[#F8FAFC] resize-none"
            />
            {editingChamp.teamIds.length > 0 &&
              auth.currentUser &&
              isRootOwnerEmail(auth.currentUser.email) &&
              auth.currentUser.emailVerified && (
                <div className="rounded-xl bg-[#0B0E14] border border-[#232B3A] p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-bold text-[#F8FAFC]">
                      Times inscritos ({editingChamp.teamIds.length}/{editingChamp.maxTeams})
                    </p>
                    {editingChamp.status !== 'open' && (
                      <span className="text-[11px] text-[#94A3B8]">
                        Reinicie a tabela para remover
                      </span>
                    )}
                  </div>
                  <div className="space-y-1.5 max-h-44 overflow-y-auto pr-1">
                    {editingChamp.teamIds.map((tid) => {
                      const clubName = teamsMap[tid]?.name || tid;
                      return (
                        <div
                          key={tid}
                          className="flex items-center justify-between gap-2 rounded-lg bg-[#151B26] border border-[#232B3A] px-2.5 py-2"
                        >
                          <span className="text-xs text-[#F8FAFC] truncate">{clubName}</span>
                          {editingChamp.status === 'open' && (
                            <button
                              type="button"
                              onClick={() =>
                                handleRemoveTeamFromAdminChamp(editingChamp, tid, clubName)
                              }
                              className="min-h-[28px] px-2 rounded-md bg-[#EF4444]/15 border border-[#EF4444]/35 text-[11px] font-bold text-[#EF4444] hover:bg-[#EF4444]/25 shrink-0 cursor-pointer"
                            >
                              Excluir
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            <button
              type="submit"
              className="w-full min-h-[48px] rounded-xl bg-[#F5B700] hover:bg-[#D9A300] text-[#0B0E14] font-bold text-sm transition-colors"
            >
              Salvar Campeonato
            </button>
          </form>
        </div>
      )}

      {/* Create Official Admin Championship Modal */}
      {showCreateAdminChamp && (
        <div className="fixed inset-0 z-50 bg-[#0B0E14]/85 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <form
            onSubmit={handleCreateOfficialAdminChamp}
            className="w-full max-w-xl max-h-[90dvh] overflow-y-auto scroll-touch rounded-t-3xl sm:rounded-2xl bg-[#151B26] border border-[#232B3A] p-5 sm:p-6 pb-sheet-safe space-y-4"
          >
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold text-[#F5B700]">
                  Criação Oficial Administrativa AURA FUT
                </p>
                <h3 className="font-display text-2xl font-bold text-[#F8FAFC]">
                  Novo Campeonato Oficial
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowCreateAdminChamp(false)}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center text-[#94A3B8] hover:text-[#F8FAFC]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#94A3B8] mb-1">
                Método de entrada dos clubes
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setAdminChampAccessMode('public')}
                  className={`p-3 rounded-xl border text-left transition-colors ${
                    adminChampAccessMode === 'public'
                      ? 'bg-[#F5B700]/15 border-[#F5B700] text-[#F8FAFC]'
                      : 'bg-[#0B0E14] border-[#232B3A] text-[#94A3B8]'
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-xs font-bold">
                    <Globe
                      className={`w-4 h-4 ${
                        adminChampAccessMode === 'public' ? 'text-[#F5B700]' : 'text-[#94A3B8]'
                      }`}
                    />
                    Aberto ao Público
                  </div>
                  <p className="text-[11px] text-[#94A3B8] mt-1">
                    Qualquer clube cadastrado pode se inscrever diretamente.
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => setAdminChampAccessMode('private_invite')}
                  className={`p-3 rounded-xl border text-left transition-colors ${
                    adminChampAccessMode === 'private_invite'
                      ? 'bg-[#F5B700]/15 border-[#F5B700] text-[#F8FAFC]'
                      : 'bg-[#0B0E14] border-[#232B3A] text-[#94A3B8]'
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-xs font-bold">
                    <KeyRound
                      className={`w-4 h-4 ${
                        adminChampAccessMode === 'private_invite'
                          ? 'text-[#F5B700]'
                          : 'text-[#94A3B8]'
                      }`}
                    />
                    Privado (Convite Único)
                  </div>
                  <p className="text-[11px] text-[#94A3B8] mt-1">
                    Entrada bloqueada; só entra o clube que receber seu código aleatório exclusivo.
                  </p>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#94A3B8] mb-1">
                  Nome do campeonato
                </label>
                <input
                  type="text"
                  required
                  maxLength={LIMITS.CHAMP_NAME_MAX}
                  value={adminChampName}
                  onChange={(e) => setAdminChampName(e.target.value)}
                  placeholder="Ex.: Liga Oficial AURA FUT"
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#0B0E14] border border-[#232B3A] text-sm text-[#F8FAFC]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#94A3B8] mb-1">
                  Cidade-sede
                </label>
                <PlaceVenuePicker
                  mode="city"
                  accentColor="amber"
                  required
                  maxLength={LIMITS.CITY_MAX}
                  value={adminChampCity}
                  onChangeText={setAdminChampCity}
                  onSelectPlace={(v) => setAdminChampCity(v.label.slice(0, LIMITS.CITY_MAX))}
                  placeholder="Ex.: São Paulo - SP"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#94A3B8] mb-1">
                Sede (Rua, Número e Bairro — Google Maps)
              </label>
              <PlaceVenuePicker
                mode="venue"
                labelPreference="address"
                accentColor="amber"
                maxLength={LIMITS.CHAMP_VENUE_MAX}
                value={adminChampVenueAddress}
                onChangeText={(next) => {
                  setAdminChampVenueAddress(next);
                  if (!next.trim()) {
                    setAdminChampVenuePlaceId('');
                    setAdminChampVenueLat(undefined);
                    setAdminChampVenueLng(undefined);
                  }
                }}
                hasCoordinates={
                  typeof adminChampVenueLat === 'number' && typeof adminChampVenueLng === 'number'
                }
                onClearCoordinates={() => {
                  setAdminChampVenuePlaceId('');
                  setAdminChampVenueLat(undefined);
                  setAdminChampVenueLng(undefined);
                }}
                onSelectPlace={(v) => {
                  setAdminChampVenueAddress(v.label.slice(0, LIMITS.CHAMP_VENUE_MAX));
                  setAdminChampVenuePlaceId(v.placeId);
                  setAdminChampVenueLat(v.lat);
                  setAdminChampVenueLng(v.lng);
                }}
                placeholder="Ex.: Av. Paulista, 1000 - Bela Vista"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#94A3B8] mb-1">Formato</label>
                <select
                  value={adminChampFormat}
                  onChange={(e) => setAdminChampFormat(e.target.value as ChampionshipFormat)}
                  className="w-full min-h-[42px] px-3 rounded-xl bg-[#0B0E14] border border-[#232B3A] text-xs text-[#F8FAFC]"
                >
                  <option value="league">Pontos Corridos</option>
                  <option value="knockout">Mata-Mata</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#94A3B8] mb-1">Modalidade</label>
                <select
                  value={adminChampModality}
                  onChange={(e) => setAdminChampModality(e.target.value as Modality)}
                  className="w-full min-h-[42px] px-3 rounded-xl bg-[#0B0E14] border border-[#232B3A] text-xs text-[#F8FAFC]"
                >
                  <option value="society">Society</option>
                  <option value="campo">Campo</option>
                  <option value="futsal">Futsal</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#94A3B8] mb-1">Máx. Times</label>
                <select
                  value={adminChampMaxTeams}
                  onChange={(e) => setAdminChampMaxTeams(Number(e.target.value))}
                  className="w-full min-h-[42px] px-3 rounded-xl bg-[#0B0E14] border border-[#232B3A] text-xs text-[#F8FAFC]"
                >
                  {[4, 6, 8, 12, 16, 20, 24, 32, 35, 36, 40, 48, 64].map((n) => (
                    <option key={n} value={n}>
                      {n} times
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#94A3B8] mb-1">
                  Dias de Jogos
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {DAYS_OF_WEEK.map((d) => {
                    const active = adminChampDays.includes(d.key);
                    return (
                      <button
                        key={d.key}
                        type="button"
                        onClick={() =>
                          setAdminChampDays((prev) =>
                            prev.includes(d.key)
                              ? prev.filter((x) => x !== d.key)
                              : [...prev, d.key]
                          )
                        }
                        className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border ${
                          active
                            ? 'bg-[#10B981] text-[#0B0E14] border-[#10B981]'
                            : 'bg-[#0B0E14] border-[#232B3A] text-[#94A3B8]'
                        }`}
                      >
                        {d.label}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className="rounded-xl bg-[#0B0E14] border border-[#232B3A] px-3.5 py-2.5 flex items-center text-xs text-[#94A3B8]">
                Edição exclusiva para administradores globais.
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#94A3B8] mb-1">
                Regulamento / Descrição
              </label>
              <textarea
                rows={2}
                maxLength={LIMITS.CHAMP_DESC_MAX}
                value={adminChampDesc}
                onChange={(e) => setAdminChampDesc(e.target.value)}
                placeholder="Regras gerais, premiação, critérios de inscrição..."
                className="w-full p-3 rounded-xl bg-[#0B0E14] border border-[#232B3A] text-xs text-[#F8FAFC] resize-none"
              />
            </div>

            {createAdminChampError && (
              <div className="rounded-xl bg-[#EF4444]/10 border border-[#EF4444]/30 p-3 text-xs text-red-200">
                {createAdminChampError}
              </div>
            )}

            <button
              type="submit"
              disabled={creatingAdminChamp}
              className="w-full min-h-[48px] rounded-xl bg-[#F5B700] hover:bg-[#D9A300] text-[#0B0E14] font-bold text-sm disabled:opacity-60 transition-colors"
            >
              {creatingAdminChamp
                ? 'Publicando Campeonato...'
                : adminChampAccessMode === 'private_invite'
                ? 'Criar Campeonato Privado (Link Único)'
                : 'Criar Campeonato Público'}
            </button>
          </form>
        </div>
      )}

      {/* Team-Locked Private Invites Manager Modal */}
      {inviteModalChamp && (
        <div className="fixed inset-0 z-50 bg-[#0B0E14]/85 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="w-full max-w-2xl max-h-[90dvh] overflow-y-auto scroll-touch rounded-t-3xl sm:rounded-2xl bg-[#151B26] border border-[#F5B700]/30 p-5 sm:p-6 pb-sheet-safe space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-bold text-[#F5B700] uppercase tracking-wider flex items-center gap-1.5">
                  <KeyRound className="w-3.5 h-3.5" />
                  Convites Aleatórios Individuais por Time
                </p>
                <h3 className="font-display text-2xl font-bold text-[#F8FAFC]">
                  {inviteModalChamp.name}
                </h3>
                <p className="text-xs text-[#94A3B8] mt-1">
                  Cada código é vinculado exclusivamente ao clube escolhido e ao capitão dono da conta. Mesmo se compartilhado com outro time, o sistema bloqueia a entrada.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInviteModalChamp(null)}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center text-[#94A3B8] hover:text-[#F8FAFC]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Active / Existing Invites */}
            <div className="rounded-xl bg-[#0B0E14] border border-[#232B3A] p-4 space-y-3">
              <h4 className="text-xs font-bold text-[#F8FAFC] uppercase tracking-wider">
                Convites Gerados ({champInvites.length})
              </h4>
              {loadingInvites ? (
                <InviteRowSkeleton count={2} />
              ) : champInvites.length === 0 ? (
                <p className="text-xs text-[#94A3B8]">
                  Nenhum convite gerado ainda. Selecione um clube abaixo para emitir um código único.
                </p>
              ) : (
                <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                  {champInvites.map((inv) => (
                    <div
                      key={inv.code}
                      className="rounded-xl bg-[#151B26] border border-[#232B3A] p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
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
                              ? 'Aguardando Time'
                              : inv.status === 'accepted'
                              ? 'Aceito'
                              : 'Revogado'}
                          </span>
                        </div>
                        <p className="text-[11px] text-[#94A3B8] truncate mt-0.5">
                          Exclusivo para: <strong className="text-[#F8FAFC]">{inv.targetTeamName}</strong>
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleCopyInviteCode(inv.code)}
                          className="min-h-[34px] px-2.5 rounded-lg bg-[#0B0E14] border border-[#232B3A] text-[11px] font-semibold text-[#F8FAFC] flex items-center gap-1 hover:border-[#F5B700]/40"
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
                            onClick={() => handleRevokeTeamInvite(inv)}
                            className="min-h-[34px] px-2.5 rounded-lg bg-[#EF4444]/10 border border-[#EF4444]/30 text-[11px] font-semibold text-[#EF4444] flex items-center gap-1 hover:bg-[#EF4444]/20"
                          >
                            <Ban className="w-3.5 h-3.5" />
                            Revogar
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Available Clubs to Invite */}
            <div className="space-y-2.5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <h4 className="text-xs font-bold text-[#F8FAFC] uppercase tracking-wider">
                  Gerar Novo Convite Exclusivo
                </h4>
                <input
                  type="text"
                  value={inviteTeamSearch}
                  onChange={(e) => setInviteTeamSearch(e.target.value)}
                  placeholder="Filtrar clube por nome ou cidade..."
                  className="min-h-[36px] px-3 rounded-xl bg-[#0B0E14] border border-[#232B3A] text-xs text-[#F8FAFC]"
                />
              </div>

              <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                {allTeams
                  .filter((t) => !inviteModalChamp.teamIds.includes(t.id))
                  .filter((t) => {
                    const q = inviteTeamSearch.trim().toLowerCase();
                    if (!q) return true;
                    return (
                      t.name.toLowerCase().includes(q) || t.city.toLowerCase().includes(q)
                    );
                  })
                  .map((t) => {
                    const hasPending = champInvites.some(
                      (i) => i.targetTeamId === t.id && i.status === 'pending'
                    );
                    return (
                      <div
                        key={t.id}
                        className="rounded-xl bg-[#0B0E14] border border-[#232B3A] p-3 flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <CrestAvatar
                            crestType={t.crestType}
                            crestImageUrl={t.crestImageUrl}
                            crestBuilder={t.crestBuilder}
                            teamName={t.name}
                            size="sm"
                          />
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-[#F8FAFC] truncate">{t.name}</p>
                            <p className="text-[11px] text-[#94A3B8] truncate">
                              {t.city} · {MODALITY_LABELS[t.preferredFormat]}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={creatingInviteTeamId === t.id}
                          onClick={() => handleGenerateTeamInvite(t)}
                          className="min-h-[36px] px-3 rounded-xl bg-[#F5B700] hover:bg-[#D9A300] text-[#0B0E14] text-xs font-bold whitespace-nowrap shrink-0 disabled:opacity-60 transition-colors"
                        >
                          {creatingInviteTeamId === t.id
                            ? 'Gerando...'
                            : hasPending
                            ? 'Gerar Novo Código'
                            : 'Gerar Convite Único'}
                        </button>
                      </div>
                    );
                  })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Delete Championship Modal */}
      {confirmDeleteChamp && (
        <div className="fixed inset-0 z-50 bg-[#0B0E14]/85 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="w-full max-w-sm max-h-[90dvh] overflow-y-auto scroll-touch rounded-t-3xl sm:rounded-2xl bg-[#151B26] border border-[#EF4444]/40 p-5 sm:p-6 pb-sheet-safe space-y-4">
            <h3 className="font-display text-2xl font-bold text-[#F8FAFC]">
              Excluir Campeonato?
            </h3>
            <p className="text-xs text-[#94A3B8] leading-relaxed">
              Isso apagará{' '}
              <strong className="text-[#F8FAFC]">{confirmDeleteChamp.name}</strong> e todos os jogos cadastrados nele. Deseja continuar?
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmDeleteChamp(null)}
                className="min-h-[44px] rounded-xl bg-[#0B0E14] border border-[#232B3A] text-xs font-semibold text-[#F8FAFC]"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={deletingChampBusy}
                onClick={handleConfirmDeleteChampionship}
                className="min-h-[44px] rounded-xl bg-[#EF4444] text-[#F8FAFC] text-xs font-bold hover:bg-red-600 disabled:opacity-60"
              >
                {deletingChampBusy ? 'Excluindo...' : 'Sim, Excluir'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
