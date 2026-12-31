import { useEffect, useMemo, useState } from 'react';
import { sendEmailVerification } from 'firebase/auth';
import {
  doc,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  ArrowLeft,
  Bell,
  BellRing,
  Calendar,
  CalendarPlus,
  Check,
  CheckCheck,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Clock,
  Mail,
  MapPin,
  MessageCircle,
  Newspaper,
  Square,
  Trash2,
} from 'lucide-react';
import { auth, db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  daysUntilMatch,
  downloadAllMatchesIcs,
  downloadMatchIcs,
  getKnockoutPhaseLabel,
  parseScheduledDayToIso,
} from '../lib/schedule';
import {
  buildWhatsappReminderUrl,
  formatWhatsappDisplay,
  getBrowserNotificationPermission,
  getCountdownLabel,
  loadLocalReminderPrefs,
  normalizeWhatsappDigits,
  saveLocalReminderPrefs,
  syncUpcomingMatchReminders,
} from '../lib/matchReminders';
import { generateSafeId, LIMITS } from '../lib/validation';
import {
  AppNotification,
  Championship,
  FORMAT_LABELS,
  MatchItem,
  Team,
  UserPrivate,
} from '../types';

interface NotificationsViewProps {
  uid: string;
  userPrivate: UserPrivate;
  myTeam: Team | null;
  championships: Championship[];
  myMatches?: MatchItem[];
  notifications: AppNotification[];
  onRefreshNotifications: () => Promise<void>;
  onUpdatePrivate: (updated: UserPrivate) => void;
  onOpenChampionship?: (champId: string) => void;
  onBack: () => void;
  onToast: (msg: string) => void;
}

const NOTIF_TYPE_LABELS: Record<AppNotification['type'], string> = {
  match_alert: 'Dia de Jogo',
  champ_invite: 'Equipe / Campeonato',
  newsletter: 'Boletim',
};

function sortScheduledSoonest(list: MatchItem[]): MatchItem[] {
  return [...list].sort((a, b) => {
    const isoA = parseScheduledDayToIso(a.scheduledDay) || '9999-12-31';
    const isoB = parseScheduledDayToIso(b.scheduledDay) || '9999-12-31';
    if (isoA !== isoB) return isoA.localeCompare(isoB);
    if (a.scheduledTime !== b.scheduledTime) {
      return a.scheduledTime.localeCompare(b.scheduledTime);
    }
    return a.round - b.round;
  });
}

function resolveKnockoutStage(champ: Championship, roundNumber: number): string {
  const bracketBase = Math.max(2, champ.teamIds.length || champ.maxTeams || 2);
  let size = 2;
  while (size < bracketBase) size *= 2;
  const teamsInRound = Math.max(2, Math.round(size / Math.pow(2, Math.max(0, roundNumber - 1))));
  const matchCountInRound = Math.max(1, Math.round(teamsInRound / 2));
  if (matchCountInRound > 16) {
    return `Fase de ${teamsInRound}`;
  }
  return getKnockoutPhaseLabel(matchCountInRound, roundNumber);
}

interface ChampMatchAlertGroup {
  championshipId: string;
  championshipName: string;
  format: Championship['format'];
  totalScheduled: number;
  matches: MatchItem[];
  knockoutOutcomeNote?: string;
}

export function NotificationsView({
  uid,
  userPrivate,
  myTeam,
  championships,
  myMatches = [],
  notifications,
  onRefreshNotifications,
  onUpdatePrivate,
  onOpenChampionship,
  onBack,
  onToast,
}: NotificationsViewProps) {
  const [filter, setFilter] = useState<'all' | 'unread'>('all');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [showPrefs, setShowPrefs] = useState(false);
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [sendingDigest, setSendingDigest] = useState(false);
  const [busyBatch, setBusyBatch] = useState(false);

  // Manual multi-selection & bulk delete confirmation
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [confirmDeleteAll, setConfirmDeleteAll] = useState(false);

  // Free automatic reminder settings (1 or 2 days before + optional private WhatsApp for 1-tap direct chat)
  const localReminderFallback = useMemo(() => loadLocalReminderPrefs(uid), [uid]);
  const activeReminderDays: 1 | 2 =
    userPrivate.reminderDaysBefore === 2 || userPrivate.reminderDaysBefore === 1
      ? userPrivate.reminderDaysBefore
      : localReminderFallback.reminderDaysBefore;
  const savedWhatsappDigits = normalizeWhatsappDigits(
    userPrivate.whatsappPhone !== undefined
      ? userPrivate.whatsappPhone
      : localReminderFallback.whatsappPhone
  );
  const [whatsappInput, setWhatsappInput] = useState(() =>
    formatWhatsappDisplay(savedWhatsappDigits)
  );
  const [savingReminder, setSavingReminder] = useState(false);
  const [notifPerm, setNotifPerm] = useState<NotificationPermission | 'unsupported'>(() =>
    getBrowserNotificationPermission()
  );

  useEffect(() => {
    setWhatsappInput(formatWhatsappDisplay(savedWhatsappDigits));
  }, [savedWhatsappDigits]);

  const championshipNamesMap = useMemo(() => {
    const map: Record<string, string> = {};
    for (const c of championships) map[c.id] = c.name;
    return map;
  }, [championships]);

  const upcomingScheduledMatches = useMemo(() => {
    if (!myTeam) return [];
    const activeIds = new Set(
      championships.filter((c) => c.status !== 'finished').map((c) => c.id)
    );
    return sortScheduledSoonest(
      myMatches.filter((m) => {
        if (m.status !== 'scheduled' || !activeIds.has(m.championshipId)) return false;
        const diff = daysUntilMatch(m.scheduledDay);
        return diff === null || diff >= 0;
      })
    );
  }, [championships, myMatches, myTeam]);

  const isEmailVerified = auth.currentUser?.emailVerified ?? false;
  const effectiveNotifications = notifications;

  const unreadNotifications = useMemo(
    () => effectiveNotifications.filter((n) => !n.read),
    [effectiveNotifications]
  );

  const visibleNotifications = useMemo(
    () => (filter === 'unread' ? unreadNotifications : effectiveNotifications),
    [effectiveNotifications, filter, unreadNotifications]
  );

  // Build concise, low-clutter match alerts directly from user's enrolled championships:
  // - League (Pontos Corridos): strictly max 3 next scheduled matches
  // - Knockout (Mata-Mata): strictly ONLY 1 active main match (automatically updates as team advances)
  const myChampMatchAlerts = useMemo<ChampMatchAlertGroup[]>(() => {
    if (!myTeam || myMatches.length === 0) return [];

    const byChamp = new Map<string, MatchItem[]>();
    for (const m of myMatches) {
      const list = byChamp.get(m.championshipId);
      if (list) list.push(m);
      else byChamp.set(m.championshipId, [m]);
    }

    const groups: ChampMatchAlertGroup[] = [];
    for (const [champId, champMatches] of byChamp.entries()) {
      const champ = championships.find((c) => c.id === champId);
      if (!champ || champ.status === 'finished') continue;

      const scheduled = sortScheduledSoonest(
        champMatches.filter((m) => m.status === 'scheduled')
      );

      if (champ.format === 'league') {
        if (scheduled.length === 0) continue;
        groups.push({
          championshipId: champ.id,
          championshipName: champ.name,
          format: champ.format,
          totalScheduled: scheduled.length,
          matches: scheduled.slice(0, 3),
        });
      } else {
        // Knockout: ONLY the single next main match; if none, surface brief stage status
        if (scheduled.length > 0) {
          groups.push({
            championshipId: champ.id,
            championshipName: champ.name,
            format: champ.format,
            totalScheduled: 1,
            matches: [scheduled[0]],
          });
        } else {
          const finished = [...champMatches]
            .filter((m) => m.status === 'finished')
            .sort((a, b) => b.round - a.round);
          const last = finished[0];
          if (!last) continue;
          const isHome = last.homeTeamId === myTeam.id;
          const myScore = isHome ? last.homeScore : last.awayScore;
          const oppScore = isHome ? last.awayScore : last.homeScore;
          const wonByWo = Boolean(last.woAbsentTeamId && last.woAbsentTeamId !== myTeam.id);
          const wonByPen = Boolean(
            last.decidedByPenalties && last.penaltyWinnerTeamId === myTeam.id
          );
          const lostByWo = last.woAbsentTeamId === myTeam.id;
          const won = wonByWo || (!lostByWo && (myScore > oppScore || wonByPen));
          const stage = resolveKnockoutStage(champ, last.round);

          groups.push({
            championshipId: champ.id,
            championshipName: champ.name,
            format: champ.format,
            totalScheduled: 0,
            matches: [],
            knockoutOutcomeNote: won
              ? stage === 'Final'
                ? 'Campeão! Você venceu a final.'
                : `Classificado na ${stage}. Aguardando o próximo adversário.`
              : `Eliminado na ${stage}.`,
          });
        }
      }
    }

    return groups;
  }, [championships, myMatches, myTeam]);

  async function commitNotificationOps(
    ops: Array<{ kind: 'update' | 'delete'; id: string; read?: boolean }>
  ) {
    const CHUNK_SIZE = 380;
    for (let i = 0; i < ops.length; i += CHUNK_SIZE) {
      const batch = writeBatch(db);
      for (const op of ops.slice(i, i + CHUNK_SIZE)) {
        const ref = doc(db, 'notifications', op.id);
        if (op.kind === 'update') {
          batch.update(ref, { read: op.read ?? true });
        } else {
          batch.delete(ref);
        }
      }
      await batch.commit();
    }
  }

  function toggleSelectedId(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleSelectAllVisible() {
    const visibleIds = visibleNotifications.map((n) => n.id);
    const allSelected =
      visibleIds.length > 0 && visibleIds.every((id) => selectedIds.has(id));
    if (allSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(visibleIds));
    }
  }

  async function togglePreference(key: 'notifyGames' | 'notifyNewsletter') {
    if (!auth.currentUser) {
      onToast('Conecte sua conta Google Admin para alterar preferências na nuvem.');
      return;
    }
    setSavingPrefs(true);
    const next = {
      ...userPrivate,
      [key]: !userPrivate[key],
    };
    try {
      await updateDoc(doc(db, 'users', uid, 'private', 'info'), {
        [key]: next[key],
        updatedAt: serverTimestamp(),
      });
      onUpdatePrivate(next);
      onToast('Preferência atualizada!');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${uid}/private/info`);
    } finally {
      setSavingPrefs(false);
    }
  }

  async function persistReminderPrefs(days: 1 | 2, phoneDigitsRaw: string, toastText: string) {
    const phoneDigits = normalizeWhatsappDigits(phoneDigitsRaw);
    setSavingReminder(true);
    saveLocalReminderPrefs(uid, {
      reminderDaysBefore: days,
      whatsappPhone: phoneDigits,
    });
    const nextPrivate: UserPrivate = {
      ...userPrivate,
      reminderDaysBefore: days,
      whatsappPhone: phoneDigits,
    };

    try {
      if (auth.currentUser) {
        await updateDoc(doc(db, 'users', uid, 'private', 'info'), {
          reminderDaysBefore: days,
          whatsappPhone: phoneDigits,
          updatedAt: serverTimestamp(),
        });
      }
      onUpdatePrivate(nextPrivate);
      onToast(toastText);

      if (myTeam && upcomingScheduledMatches.length > 0 && nextPrivate.notifyGames) {
        const res = await syncUpcomingMatchReminders({
          uid,
          myTeam,
          championships,
          myMatches,
          existingNotifications: notifications,
          reminderDaysBefore: days,
          canWriteCloud: Boolean(auth.currentUser),
        });
        if (res.createdCount > 0) {
          await onRefreshNotifications();
        }
      }
    } catch {
      onUpdatePrivate(nextPrivate);
      onToast(`${toastText} (salvo neste aparelho)`);
    } finally {
      setSavingReminder(false);
    }
  }

  async function handleSelectReminderDays(days: 1 | 2) {
    if (days === activeReminderDays) return;
    await persistReminderPrefs(
      days,
      whatsappInput,
      days === 2
        ? 'Lembrete ajustado para 2 dias antes do jogo!'
        : 'Lembrete ajustado para 1 dia antes do jogo!'
    );
  }

  async function handleSaveWhatsappPhone() {
    const digits = normalizeWhatsappDigits(whatsappInput);
    if (digits && digits.length < 10) {
      onToast('Digite o DDD e o número completo do WhatsApp.');
      return;
    }
    setWhatsappInput(formatWhatsappDisplay(digits));
    await persistReminderPrefs(
      activeReminderDays,
      digits,
      digits
        ? 'WhatsApp salvo para envio rápido em 1 toque!'
        : 'Número de WhatsApp removido.'
    );
  }

  async function handleEnableBrowserNotifications() {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setNotifPerm('unsupported');
      onToast('Use o botão "Alarme no celular (.ics)" para alertas mesmo com o app fechado.');
      return;
    }
    try {
      const perm = await window.Notification.requestPermission();
      setNotifPerm(perm);
      if (perm === 'granted') {
        onToast('Alertas gratuitos ativados neste navegador!');
      } else if (perm === 'denied') {
        onToast('Permissão bloqueada. Libere nas configurações do navegador.');
      }
    } catch {
      onToast('Não foi possível ativar alertas agora neste navegador.');
    }
  }

  function handleExportAllCalendarAlarms() {
    const count = downloadAllMatchesIcs(
      upcomingScheduledMatches,
      championshipNamesMap,
      activeReminderDays,
      myTeam ? `jogos-${myTeam.name}` : 'jogos-aura-fut'
    );
    if (count === 0) {
      onToast('Nenhum jogo oficial futuro marcado para o seu time.');
      return;
    }
    onToast(
      `${count} ${count === 1 ? 'jogo exportado' : 'jogos exportados'} com alarme ${
        activeReminderDays === 2 ? '2 dias antes' : '1 dia antes'
      } + 2h antes!`
    );
  }

  async function handleResendVerification() {
    if (!auth.currentUser) return;
    try {
      await sendEmailVerification(auth.currentUser);
      onToast(`Link enviado para ${userPrivate.email}`);
    } catch {
      onToast('Aguarde alguns instantes antes de reenviar o link.');
    }
  }

  async function handleToggleNotif(notif: AppNotification) {
    if (selectionMode) {
      toggleSelectedId(notif.id);
      return;
    }
    const isOpening = expandedId !== notif.id;
    setExpandedId(isOpening ? notif.id : null);

    if (isOpening && !notif.read) {
      try {
        await updateDoc(doc(db, 'notifications', notif.id), {
          read: true,
        });
        await onRefreshNotifications();
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `notifications/${notif.id}`);
      }
    }
  }

  async function handleToggleReadSingle(notif: AppNotification) {
    setBusyBatch(true);
    try {
      await updateDoc(doc(db, 'notifications', notif.id), {
        read: !notif.read,
      });
      await onRefreshNotifications();
      onToast(!notif.read ? 'Marcado como lido.' : 'Marcado como não lido.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `notifications/${notif.id}`);
    } finally {
      setBusyBatch(false);
    }
  }

  async function handleMarkAllRead() {
    if (unreadNotifications.length === 0) return;
    setBusyBatch(true);
    try {
      await commitNotificationOps(
        unreadNotifications.map((n) => ({ kind: 'update', id: n.id, read: true }))
      );
      await onRefreshNotifications();
      onToast('Todos os avisos marcados como lidos.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, 'notifications');
    } finally {
      setBusyBatch(false);
    }
  }

  async function handleDeleteAll() {
    if (effectiveNotifications.length === 0) return;
    setBusyBatch(true);
    try {
      await commitNotificationOps(
        effectiveNotifications.map((n) => ({ kind: 'delete', id: n.id }))
      );
      setExpandedId(null);
      setSelectedIds(new Set());
      setSelectionMode(false);
      setConfirmDeleteAll(false);
      await onRefreshNotifications();
      onToast('Todos os avisos foram excluídos.');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, 'notifications');
    } finally {
      setBusyBatch(false);
    }
  }

  async function handleMarkSelectedRead() {
    const targets = effectiveNotifications.filter((n) => selectedIds.has(n.id) && !n.read);
    if (targets.length === 0) {
      setSelectedIds(new Set());
      setSelectionMode(false);
      return;
    }
    setBusyBatch(true);
    try {
      await commitNotificationOps(
        targets.map((n) => ({ kind: 'update', id: n.id, read: true }))
      );
      setSelectedIds(new Set());
      setSelectionMode(false);
      await onRefreshNotifications();
      onToast(
        `${targets.length} ${
          targets.length === 1 ? 'aviso marcado como lido' : 'avisos marcados como lidos'
        }.`
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, 'notifications');
    } finally {
      setBusyBatch(false);
    }
  }

  async function handleDeleteSelected() {
    const idsToDelete = effectiveNotifications
      .filter((n) => selectedIds.has(n.id))
      .map((n) => n.id);
    if (idsToDelete.length === 0) return;
    setBusyBatch(true);
    try {
      await commitNotificationOps(
        idsToDelete.map((id) => ({ kind: 'delete', id }))
      );
      if (expandedId && selectedIds.has(expandedId)) setExpandedId(null);
      setSelectedIds(new Set());
      setSelectionMode(false);
      await onRefreshNotifications();
      onToast(
        `${idsToDelete.length} ${
          idsToDelete.length === 1 ? 'aviso excluído' : 'avisos excluídos'
        }.`
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, 'notifications');
    } finally {
      setBusyBatch(false);
    }
  }

  async function handleDeleteNotif(notifId: string) {
    setBusyBatch(true);
    try {
      await commitNotificationOps([{ kind: 'delete', id: notifId }]);
      if (expandedId === notifId) setExpandedId(null);
      setSelectedIds((prev) => {
        const next = new Set(prev);
        next.delete(notifId);
        return next;
      });
      await onRefreshNotifications();
      onToast('Aviso removido.');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `notifications/${notifId}`);
    } finally {
      setBusyBatch(false);
    }
  }

  async function handleGenerateNewsletterDigest() {
    if (!auth.currentUser) {
      onToast('Conecte sua conta Google Admin para gerar boletins na nuvem.');
      return;
    }
    setSendingDigest(true);
    const openCount = championships.filter((c) => c.status === 'open').length;
    const cityName = myTeam?.city || 'sua região';
    const clubGreeting = myTeam ? `capitão do ${myTeam.name}` : 'capitão';
    const cityChamps = myTeam
      ? championships.filter((c) =>
          c.city.toLowerCase().includes(myTeam.city.toLowerCase().split('-')[0].trim())
        )
      : [];
    const notifId = generateSafeId('notif');
    try {
      await setDoc(doc(db, 'notifications', notifId), {
        recipientUid: uid,
        senderUid: uid,
        type: 'newsletter',
        title: `Boletim · ${cityName}`.slice(0, LIMITS.NOTIF_TITLE_MAX),
        body: `Olá ${clubGreeting}! Há ${openCount} campeonatos abertos na plataforma${
          myTeam ? ` (${cityChamps.length} em ${myTeam.city})` : ''
        }. Mantenha sua agenda em dia para receber novos convites.`.slice(
          0,
          LIMITS.NOTIF_BODY_MAX
        ),
        read: false,
        createdAt: serverTimestamp(),
      });
      await onRefreshNotifications();
      setFilter('all');
      setExpandedId(notifId);
      onToast('Resumo gerado na sua lista de avisos!');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `notifications/${notifId}`);
    } finally {
      setSendingDigest(false);
    }
  }

  return (
    <div className="space-y-3.5 max-w-4xl mx-auto">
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

      {/* Compact Header + Segmented Filter (text-only, no logo mark) */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div className="space-y-1 min-w-0">
          <h1 className="font-display text-[24px] sm:text-4xl font-extrabold tracking-wide leading-tight text-[#F8FAFC] text-balance break-words">
            Avisos
          </h1>
          <p className="text-xs sm:text-sm text-[#94A3B8] tabular-nums">
            {unreadNotifications.length > 0
              ? `${unreadNotifications.length} ${
                  unreadNotifications.length === 1 ? 'aviso novo' : 'avisos novos'
                } · ${effectiveNotifications.length} no total`
              : myChampMatchAlerts.length > 0
              ? 'Seus próximos jogos e notificações em um só lugar'
              : effectiveNotifications.length > 0
              ? `Tudo em dia · ${effectiveNotifications.length} no total`
              : 'Nenhum aviso no momento'}
          </p>
        </div>

        <div className="grid grid-cols-2 p-1 rounded-xl bg-[#151B26] border border-[#232B3A] w-full sm:w-auto sm:shrink-0">
          <button
            type="button"
            onClick={() => setFilter('all')}
            className={`min-h-[44px] px-2.5 sm:px-4 rounded-lg text-xs font-bold whitespace-nowrap tabular-nums transition-colors cursor-pointer ${
              filter === 'all'
                ? 'bg-[#F5B700] text-[#0B0E14]'
                : 'text-[#94A3B8] hover:text-[#F8FAFC]'
            }`}
          >
            Todos ({effectiveNotifications.length})
          </button>
          <button
            type="button"
            onClick={() => setFilter('unread')}
            className={`min-h-[44px] px-2.5 sm:px-4 rounded-lg text-xs font-bold whitespace-nowrap tabular-nums transition-colors cursor-pointer ${
              filter === 'unread'
                ? 'bg-[#F5B700] text-[#0B0E14]'
                : 'text-[#94A3B8] hover:text-[#F8FAFC]'
            }`}
          >
            Não lidos ({unreadNotifications.length})
          </button>
        </div>
      </div>

      {/* 100% Free Automatic Match Reminders (1 or 2 days before) */}
      {filter === 'all' && (
        <section
          aria-label="Lembretes automáticos gratuitos"
          className="aura-card-gold rounded-2xl bg-[#151B26] border border-[#F5B700]/30 p-3.5 sm:p-5 space-y-3 sm:space-y-3.5 min-w-0"
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="space-y-0.5 min-w-0">
              <h2 className="text-sm font-bold text-[#F8FAFC] flex items-center gap-2">
                <Clock className="w-4 h-4 text-[#F5B700] shrink-0" />
                Lembrete automático gratuito
              </h2>
              <p className="text-[11px] sm:text-xs text-[#94A3B8]">
                Avise seu time antes dos jogos oficiais sem pagar nenhuma API.
              </p>
            </div>
            <span className="text-[11px] font-bold text-[#10B981] shrink-0">
              100% grátis
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={savingReminder}
              onClick={() => handleSelectReminderDays(1)}
              className={`min-h-[44px] px-3 rounded-xl border text-xs sm:text-sm font-bold transition-colors cursor-pointer ${
                activeReminderDays === 1
                  ? 'bg-[#F5B700] border-[#F5B700] text-[#0B0E14]'
                  : 'bg-[#0B0E14] border-[#232B3A] text-[#F8FAFC] hover:border-[#F5B700]/50'
              }`}
            >
              1 dia antes
            </button>
            <button
              type="button"
              disabled={savingReminder}
              onClick={() => handleSelectReminderDays(2)}
              className={`min-h-[44px] px-3 rounded-xl border text-xs sm:text-sm font-bold transition-colors cursor-pointer ${
                activeReminderDays === 2
                  ? 'bg-[#F5B700] border-[#F5B700] text-[#0B0E14]'
                  : 'bg-[#0B0E14] border-[#232B3A] text-[#F8FAFC] hover:border-[#F5B700]/50'
              }`}
            >
              2 dias antes
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handleExportAllCalendarAlarms}
              className="min-h-[44px] px-3.5 rounded-xl bg-[#0B0E14] border border-[#F5B700]/40 text-xs font-bold text-[#F5B700] hover:bg-[#F5B700]/10 inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <CalendarPlus className="w-4 h-4 shrink-0" />
              <span className="truncate">
                Alarme no celular (.ics)
                {upcomingScheduledMatches.length > 0
                  ? ` · ${upcomingScheduledMatches.length}`
                  : ''}
              </span>
            </button>

            <button
              type="button"
              onClick={handleEnableBrowserNotifications}
              disabled={notifPerm === 'granted'}
              className={`min-h-[44px] px-3.5 rounded-xl border text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors ${
                notifPerm === 'granted'
                  ? 'bg-[#10B981]/15 border-[#10B981]/40 text-[#10B981] cursor-default'
                  : 'bg-[#0B0E14] border-[#232B3A] text-[#F8FAFC] hover:border-[#10B981]/50 cursor-pointer'
              }`}
            >
              <BellRing className="w-4 h-4 shrink-0 text-[#10B981]" />
              <span className="truncate">
                {notifPerm === 'granted'
                  ? 'Alertas do navegador ativos'
                  : notifPerm === 'denied'
                  ? 'Alertas bloqueados'
                  : notifPerm === 'unsupported'
                  ? 'Use o alarme .ics no iPhone'
                  : 'Ativar alertas no aparelho'}
              </span>
            </button>
          </div>

          <div className="pt-2 border-t border-[#232B3A] space-y-2">
            <label
              htmlFor="aura-whatsapp-reminder"
              className="block text-[11px] font-semibold text-[#CBD5E1]"
            >
              WhatsApp do responsável (opcional, envio rápido em 1 toque)
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                id="aura-whatsapp-reminder"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                value={whatsappInput}
                onChange={(e) => setWhatsappInput(formatWhatsappDisplay(e.target.value))}
                placeholder="(11) 99999-9999"
                className="flex-1 min-h-[44px] px-3.5 rounded-xl bg-[#0B0E14] border border-[#232B3A] text-[16px] sm:text-sm text-[#F8FAFC] placeholder:text-[#64748B] focus:outline-none focus:border-[#10B981]"
              />
              <button
                type="button"
                disabled={savingReminder}
                onClick={handleSaveWhatsappPhone}
                className="min-h-[44px] px-4 rounded-xl bg-[#10B981] hover:bg-[#059669] text-[#0B0E14] text-xs font-extrabold whitespace-nowrap transition-colors cursor-pointer disabled:opacity-60"
              >
                {savingReminder ? 'Salvando...' : 'Salvar número'}
              </button>
            </div>
            <p className="text-[11px] text-[#94A3B8] leading-relaxed">
              O alarme da agenda (.ics) toca automaticamente no Android e no iPhone{' '}
              <strong className="text-[#F8FAFC]">
                {activeReminderDays === 2 ? '2 dias antes' : '1 dia antes'}
              </strong>{' '}
              (e 2h antes), mesmo com o site fechado. No WhatsApp, a mensagem já abre pronta em 1 toque — disparo 100% automático em segundo plano exigiria API paga.
            </p>
          </div>
        </section>
      )}

      {/* Direct Basic Match Alerts (max 3 for League, 1 main match for Knockout) */}
      {filter === 'all' && myTeam && myChampMatchAlerts.length > 0 && (
        <section aria-label="Seus próximos jogos" className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-xs font-bold uppercase tracking-wider text-[#F5B700]">
              Seus jogos em destaque
            </h2>
            <span className="text-[11px] text-[#94A3B8]">
              Sem procurar na tabela
            </span>
          </div>

          <div className="space-y-3">
            {myChampMatchAlerts.map((group) => {
              const champObj = championships.find((c) => c.id === group.championshipId);
              return (
                <div
                  key={group.championshipId}
                  className="aura-card rounded-2xl bg-[#151B26] border border-[#232B3A] overflow-hidden"
                >
                  <div className="px-4 py-3 border-b border-[#232B3A] flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#F8FAFC] truncate">
                        {group.championshipName}
                      </p>
                      <p className="text-[11px] text-[#94A3B8]">
                        {FORMAT_LABELS[group.format]}
                        {group.format === 'league' && group.matches.length > 0
                          ? ` · Próximos ${group.matches.length} de ${group.totalScheduled} jogos`
                          : group.format === 'knockout' && group.matches.length > 0
                          ? ' · Jogo principal da fase'
                          : ''}
                      </p>
                    </div>
                    {onOpenChampionship && (
                      <button
                        type="button"
                        onClick={() => onOpenChampionship(group.championshipId)}
                        className="min-h-[36px] px-3 rounded-lg bg-[#0B0E14] border border-[#232B3A] text-xs font-semibold text-[#F5B700] hover:border-[#F5B700]/60 inline-flex items-center gap-1 shrink-0 whitespace-nowrap transition-colors"
                      >
                        Ver tabela
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  {group.matches.length > 0 ? (
                    <div className="divide-y divide-[#232B3A]">
                      {group.matches.map((m) => {
                        const isHome = m.homeTeamId === myTeam.id;
                        const opponentName = isHome ? m.awayTeamName : m.homeTeamName;
                        const stageText =
                          group.format === 'knockout' && champObj
                            ? resolveKnockoutStage(champObj, m.round)
                            : `Rodada ${m.round}`;
                        const daysLeft = daysUntilMatch(m.scheduledDay);
                        const countdown = getCountdownLabel(daysLeft);
                        const reminderPrefix =
                          daysLeft === 0
                            ? 'Lembrete — É HOJE!'
                            : daysLeft === 1
                            ? 'Lembrete — Jogo AMANHÃ!'
                            : daysLeft === 2
                            ? 'Lembrete — Jogo daqui a 2 dias!'
                            : 'Lembrete de jogo oficial!';
                        const waText = `${reminderPrefix} (${group.championshipName})\n${stageText}: ${m.homeTeamName} x ${m.awayTeamName}\nData: ${m.scheduledDay} às ${m.scheduledTime}\nLocal: ${m.location}\nColetes: ${
                          isHome ? 'Mandante — levar 2 coletes' : 'Visitante — levar 1 colete'
                        }`;

                        return (
                          <div key={m.id} className="px-4 py-3.5 space-y-2">
                            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                              <div className="flex items-center gap-2">
                                <span className="font-bold text-[#F5B700]">{stageText}</span>
                                {countdown && (
                                  <span className="font-bold text-[#10B981]">
                                    · {countdown}
                                  </span>
                                )}
                              </div>
                              <span className="text-[#94A3B8]">
                                {isHome ? 'Mandante · 2 coletes' : 'Visitante · 1 colete'}
                              </span>
                            </div>

                            <p className="text-sm sm:text-base font-bold text-[#F8FAFC] leading-snug">
                              <span className={isHome ? 'text-[#F5B700]' : ''}>
                                {m.homeTeamName}
                              </span>{' '}
                              <span className="text-xs font-normal text-[#94A3B8] mx-1">×</span>{' '}
                              <span className={!isHome ? 'text-[#F5B700]' : ''}>
                                {m.awayTeamName}
                              </span>
                            </p>

                            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#CBD5E1]">
                              <span className="inline-flex items-center gap-1.5 tabular-nums">
                                <Calendar className="w-3.5 h-3.5 text-[#10B981] shrink-0" />
                                <strong>{m.scheduledDay}</strong> às{' '}
                                <strong className="font-mono text-[#10B981]">
                                  {m.scheduledTime}
                                </strong>
                              </span>
                              <span className="inline-flex items-center gap-1.5 text-[#94A3B8] min-w-0">
                                <MapPin className="w-3.5 h-3.5 shrink-0" />
                                <span className="truncate">{m.location}</span>
                              </span>
                            </div>

                            <div className="flex flex-wrap items-center gap-2 pt-1">
                              <button
                                type="button"
                                onClick={() => {
                                  downloadMatchIcs(m, group.championshipName, activeReminderDays);
                                  onToast(
                                    `Alarme salvo na agenda (${activeReminderDays === 2 ? '2 dias' : '1 dia'} + 2h antes)!`
                                  );
                                }}
                                className="min-h-[38px] px-3 rounded-lg bg-[#0B0E14] border border-[#232B3A] text-xs font-semibold text-[#F8FAFC] hover:border-[#F5B700]/60 inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                              >
                                <CalendarPlus className="w-3.5 h-3.5 text-[#F5B700] shrink-0" />
                                Alarme ({activeReminderDays}d antes)
                              </button>
                              <a
                                href={buildWhatsappReminderUrl(savedWhatsappDigits, waText)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="min-h-[38px] px-3 rounded-lg bg-[#10B981]/15 border border-[#10B981]/40 text-xs font-semibold text-[#10B981] hover:bg-[#10B981]/25 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                              >
                                <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                                {savedWhatsappDigits.length >= 10
                                  ? 'Enviar no WhatsApp'
                                  : 'Avisar time'}
                              </a>
                            </div>

                            <p className="sr-only">Adversário: {opponentName}</p>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="px-4 py-3.5 text-xs sm:text-sm text-[#CBD5E1]">
                      {group.knockoutOutcomeNote}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Collapsible Compact Email Preferences Bar */}
      <section className="rounded-xl bg-[#151B26] border border-[#232B3A] overflow-hidden">
        <button
          type="button"
          onClick={() => setShowPrefs((prev) => !prev)}
          className="w-full min-h-[48px] px-4 py-2.5 flex items-center justify-between gap-3 text-left hover:bg-[var(--app-surface-hover)]/60 transition-colors"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <Mail className="w-4 h-4 text-[#F5B700] shrink-0" />
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#F8FAFC] truncate">
                E-mail e preferências
              </p>
              <p className="text-[11px] text-[#94A3B8] truncate">
                Jogos: {userPrivate.notifyGames ? 'Ativo' : 'Off'} ({activeReminderDays}d) · Boletim:{' '}
                {userPrivate.notifyNewsletter ? 'Ativo' : 'Off'} · {userPrivate.email}
              </p>
            </div>
          </div>
          {showPrefs ? (
            <ChevronUp className="w-4 h-4 text-[#94A3B8] shrink-0" />
          ) : (
            <ChevronDown className="w-4 h-4 text-[#94A3B8] shrink-0" />
          )}
        </button>

        {showPrefs && (
          <div className="px-4 pb-4 pt-2 border-t border-[#232B3A] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className={isEmailVerified ? 'text-[#10B981]' : 'text-[#F5B700]'}>
                {isEmailVerified ? 'E-mail verificado' : 'Verificação de e-mail pendente'}
              </span>
              <div className="flex items-center gap-2">
                {!isEmailVerified && (
                  <button
                    type="button"
                    onClick={handleResendVerification}
                    className="min-h-[34px] px-3 rounded-lg bg-[#0B0E14] border border-[#232B3A] text-xs font-medium text-[#F8FAFC] hover:border-[#F5B700]"
                  >
                    Reenviar link
                  </button>
                )}
                <button
                  type="button"
                  disabled={sendingDigest}
                  onClick={handleGenerateNewsletterDigest}
                  className="min-h-[34px] px-3 rounded-lg bg-[#F5B700] text-xs font-bold text-[#0B0E14] hover:bg-[#D9A300] inline-flex items-center gap-1.5 transition-colors"
                >
                  <Newspaper className="w-3.5 h-3.5" />
                  {sendingDigest ? 'Gerando...' : 'Gerar boletim'}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={savingPrefs}
                onClick={() => togglePreference('notifyGames')}
                className="min-h-[44px] px-3 rounded-xl bg-[#0B0E14] border border-[#232B3A] flex items-center justify-between gap-2 text-left"
              >
                <span className="text-xs font-semibold text-[#F8FAFC] truncate">
                  Avisos de Jogos
                </span>
                <span
                  className={`w-5 h-5 rounded-md flex items-center justify-center shrink-0 ${
                    userPrivate.notifyGames
                      ? 'bg-[#10B981] text-[#0B0E14]'
                      : 'bg-[#151B26] border border-[#232B3A] text-transparent'
                  }`}
                >
                  <Check className="w-3.5 h-3.5" />
                </span>
              </button>

              <button
                type="button"
                disabled={savingPrefs}
                onClick={() => togglePreference('notifyNewsletter')}
                className="min-h-[44px] px-3 rounded-xl bg-[#0B0E14] border border-[#232B3A] flex items-center justify-between gap-2 text-left"
              >
                <span className="text-xs font-semibold text-[#F8FAFC] truncate">
                  Boletim Local
                </span>
                <span
                  className={`w-5 h-5 rounded-md flex items-center justify-center shrink-0 ${
                    userPrivate.notifyNewsletter
                      ? 'bg-[#10B981] text-[#0B0E14]'
                      : 'bg-[#151B26] border border-[#232B3A] text-transparent'
                  }`}
                >
                  <Check className="w-3.5 h-3.5" />
                </span>
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Compact Bulk & Manual Selection Controls */}
      {effectiveNotifications.length > 0 && (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={busyBatch}
                onClick={() => {
                  setConfirmDeleteAll(false);
                  setSelectionMode((prev) => {
                    if (prev) setSelectedIds(new Set());
                    return !prev;
                  });
                }}
                className={`min-h-[38px] px-3 rounded-lg border text-xs font-bold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                  selectionMode
                    ? 'bg-[#F5B700] border-[#F5B700] text-[#0B0E14]'
                    : 'bg-[#151B26] border-[#232B3A] text-[#F8FAFC] hover:border-[#F5B700]/50'
                }`}
              >
                <CheckSquare className="w-3.5 h-3.5" />
                {selectionMode ? 'Cancelar seleção' : 'Selecionar'}
              </button>

              {selectionMode && visibleNotifications.length > 0 && (
                <button
                  type="button"
                  disabled={busyBatch}
                  onClick={toggleSelectAllVisible}
                  className="min-h-[38px] px-2.5 rounded-lg text-xs font-medium text-[#94A3B8] hover:text-[#F8FAFC] whitespace-nowrap"
                >
                  {visibleNotifications.every((n) => selectedIds.has(n.id))
                    ? 'Desmarcar'
                    : 'Marcar visíveis'}
                </button>
              )}
            </div>

            {!selectionMode && (
              <div className="flex items-center gap-2">
                {unreadNotifications.length > 0 && (
                  <button
                    type="button"
                    disabled={busyBatch}
                    onClick={handleMarkAllRead}
                    className="min-h-[38px] px-3 rounded-lg bg-[#151B26] border border-[#232B3A] text-xs font-semibold text-[#10B981] hover:border-[#10B981]/50 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap disabled:opacity-50"
                  >
                    <CheckCheck className="w-3.5 h-3.5" />
                    Ler tudo
                  </button>
                )}

                <button
                  type="button"
                  disabled={busyBatch}
                  onClick={() => setConfirmDeleteAll((prev) => !prev)}
                  className="min-h-[38px] px-3 rounded-lg bg-[#151B26] border border-[#232B3A] text-xs font-semibold text-[#EF4444] hover:border-[#EF4444]/50 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap disabled:opacity-50"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Excluir tudo
                </button>
              </div>
            )}
          </div>

          {selectionMode && (
            <div className="rounded-xl bg-[#151B26] border border-[#F5B700]/40 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-medium text-[#F8FAFC] tabular-nums">
                {selectedIds.size}{' '}
                {selectedIds.size === 1 ? 'selecionado' : 'selecionados'}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={busyBatch || selectedIds.size === 0}
                  onClick={handleMarkSelectedRead}
                  className="min-h-[36px] px-3 rounded-lg bg-[#0B0E14] border border-[#232B3A] text-xs font-semibold text-[#10B981] hover:border-[#10B981]/50 inline-flex items-center gap-1.5 disabled:opacity-40 whitespace-nowrap"
                >
                  <CheckCheck className="w-3.5 h-3.5" />
                  Ler selecionados
                </button>
                <button
                  type="button"
                  disabled={busyBatch || selectedIds.size === 0}
                  onClick={handleDeleteSelected}
                  className="min-h-[36px] px-3 rounded-lg bg-[#EF4444]/15 border border-[#EF4444]/40 text-xs font-semibold text-[#EF4444] hover:bg-[#EF4444]/25 inline-flex items-center gap-1.5 disabled:opacity-40 whitespace-nowrap"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Excluir selecionados
                </button>
              </div>
            </div>
          )}

          {confirmDeleteAll && !selectionMode && (
            <div className="rounded-xl bg-[#EF4444]/10 border border-[#EF4444]/35 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-[#EF4444] font-medium">
                Excluir todos os {effectiveNotifications.length} avisos?
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={busyBatch}
                  onClick={() => setConfirmDeleteAll(false)}
                  className="min-h-[34px] px-3 rounded-lg bg-[#0B0E14] border border-[#232B3A] text-xs font-semibold text-[#F8FAFC]"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={busyBatch}
                  onClick={handleDeleteAll}
                  className="min-h-[34px] px-3 rounded-lg bg-[#EF4444] text-[#F8FAFC] text-xs font-bold hover:bg-[#DC2626] disabled:opacity-50"
                >
                  {busyBatch ? 'Excluindo...' : 'Confirmar'}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Compact Inline-Expandable Notifications List */}
      {visibleNotifications.length === 0 ? (
        filter === 'all' && myChampMatchAlerts.length > 0 ? null : (
          <div className="aura-card rounded-2xl bg-[#151B26] border border-[#232B3A] p-8 text-center space-y-2">
            <Bell className="w-7 h-7 text-[#94A3B8] mx-auto" />
            <p className="text-sm font-semibold text-[#F8FAFC]">
              {filter === 'unread' ? 'Nenhum aviso pendente' : 'Sua caixa de avisos está vazia'}
            </p>
            <p className="text-xs text-[#94A3B8]">
              {filter === 'unread'
                ? 'Todos os seus alertas já foram lidos.'
                : 'Quando seus campeonatos tiverem horários, placares ou convites, eles aparecerão aqui.'}
            </p>
          </div>
        )
      ) : (
        <section className="aura-card rounded-2xl bg-[#151B26] border border-[#232B3A] divide-y divide-[#232B3A] overflow-hidden">
          {visibleNotifications.map((n) => {
            const isOpen = !selectionMode && expandedId === n.id;
            const isUnread = !n.read;
            const isSelected = selectedIds.has(n.id);

            return (
              <div
                key={n.id}
                className={
                  isSelected
                    ? 'bg-[#F5B700]/10'
                    : isUnread
                    ? 'bg-[#10B981]/[0.06]'
                    : 'bg-transparent'
                }
              >
                <button
                  type="button"
                  onClick={() => handleToggleNotif(n)}
                  className="w-full px-4 py-3.5 text-left flex items-start justify-between gap-3 hover:bg-[var(--app-surface-hover)]/60 transition-colors"
                >
                  {selectionMode && (
                    <span className="mt-0.5 shrink-0 text-[#F5B700]">
                      {isSelected ? (
                        <CheckSquare className="w-5 h-5 text-[#F5B700]" />
                      ) : (
                        <Square className="w-5 h-5 text-[#94A3B8]" />
                      )}
                    </span>
                  )}

                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="text-[11px] text-[#94A3B8]">
                      <span className={isUnread ? 'text-[#10B981] font-semibold' : ''}>
                        {NOTIF_TYPE_LABELS[n.type]}
                      </span>{' '}
                      <span aria-hidden="true">·</span>{' '}
                      <span className={isUnread ? 'text-[#10B981] font-semibold' : 'text-[#94A3B8]'}>
                        {isUnread ? 'Novo' : 'Lido'}
                      </span>
                    </p>
                    <p
                      className={`text-sm font-semibold leading-snug ${
                        isOpen ? 'text-[#F8FAFC]' : 'text-[#F8FAFC] truncate'
                      }`}
                    >
                      {n.title}
                    </p>
                    {!isOpen && (
                      <p className="text-xs text-[#94A3B8] line-clamp-1">{n.body}</p>
                    )}
                  </div>

                  {!selectionMode &&
                    (isOpen ? (
                      <ChevronUp className="w-4 h-4 text-[#94A3B8] shrink-0 mt-1" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-[#94A3B8] shrink-0 mt-1" />
                    ))}
                </button>

                {isOpen && (
                  <div className="px-4 pb-4 space-y-3">
                    <p className="text-xs sm:text-sm text-[#94A3B8] leading-relaxed">
                      {n.body}
                    </p>
                    <div className="flex flex-wrap items-center justify-end gap-2">
                      <button
                        type="button"
                        disabled={busyBatch}
                        onClick={() => handleToggleReadSingle(n)}
                        className="min-h-[34px] px-2.5 rounded-lg text-xs font-medium text-[#94A3B8] hover:text-[#10B981] inline-flex items-center gap-1.5 transition-colors"
                      >
                        <Check className="w-3.5 h-3.5" />
                        {n.read ? 'Marcar não lido' : 'Marcar lido'}
                      </button>
                      <button
                        type="button"
                        disabled={busyBatch}
                        onClick={() => handleDeleteNotif(n.id)}
                        className="min-h-[34px] px-2.5 rounded-lg text-xs font-medium text-[#94A3B8] hover:text-[#EF4444] inline-flex items-center gap-1.5 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Excluir aviso
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </section>
      )}
    </div>
  );
}
