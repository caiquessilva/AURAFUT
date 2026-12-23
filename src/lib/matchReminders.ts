import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from './firebase';
import { daysUntilMatch, parseScheduledDayToIso } from './schedule';
import { LIMITS } from './validation';
import { AppNotification, Championship, MatchItem, Team } from '../types';

export interface LocalReminderPrefs {
  reminderDaysBefore: 1 | 2;
  whatsappPhone: string;
}

const PREF_PREFIX = 'aura_fut_reminder_prefs_v1_';
const SENT_PREFIX = 'aura_fut_reminder_sent_v1_';

export function normalizeWhatsappDigits(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('55') && digits.length > 11) {
    return digits.slice(2, 13);
  }
  return digits.slice(0, 11);
}

export function formatWhatsappDisplay(digitsRaw: string): string {
  const d = normalizeWhatsappDigits(digitsRaw);
  if (!d) return '';
  if (d.length <= 2) return `(${d}`;
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7, 11)}`;
}

export function buildWhatsappReminderUrl(
  phoneDigitsRaw: string | undefined,
  message: string
): string {
  const digits = normalizeWhatsappDigits(phoneDigitsRaw || '');
  const encoded = encodeURIComponent(message);
  if (digits.length >= 10) {
    return `https://wa.me/55${digits}?text=${encoded}`;
  }
  return `https://wa.me/?text=${encoded}`;
}

export function getCountdownLabel(daysLeft: number | null): string | null {
  if (daysLeft === null || daysLeft < 0 || daysLeft > 2) return null;
  if (daysLeft === 0) return 'É hoje!';
  if (daysLeft === 1) return 'Amanhã';
  return 'Em 2 dias';
}

export function loadLocalReminderPrefs(uid: string): LocalReminderPrefs {
  try {
    const raw = localStorage.getItem(`${PREF_PREFIX}${uid}`);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<LocalReminderPrefs>;
      return {
        reminderDaysBefore: parsed.reminderDaysBefore === 2 ? 2 : 1,
        whatsappPhone: normalizeWhatsappDigits(parsed.whatsappPhone || ''),
      };
    }
  } catch {
    // ignore storage errors
  }
  return { reminderDaysBefore: 1, whatsappPhone: '' };
}

export function saveLocalReminderPrefs(uid: string, prefs: LocalReminderPrefs) {
  try {
    localStorage.setItem(
      `${PREF_PREFIX}${uid}`,
      JSON.stringify({
        reminderDaysBefore: prefs.reminderDaysBefore === 2 ? 2 : 1,
        whatsappPhone: normalizeWhatsappDigits(prefs.whatsappPhone),
      })
    );
  } catch {
    // ignore storage errors
  }
}

export function getBrowserNotificationPermission(): NotificationPermission | 'unsupported' {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return window.Notification.permission;
}

export async function showFreeBrowserNotification(title: string, body: string, tag: string) {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (window.Notification.permission !== 'granted') return;
  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg) {
        await reg.showNotification(title, {
          body,
          tag,
          icon: '/pwa-192x192.png',
          badge: '/pwa-192x192.png',
        });
        return;
      }
    }
    new window.Notification(title, { body, tag });
  } catch {
    // Ignore browser notification restrictions silently
  }
}

function buildDeterministicReminderId(
  uid: string,
  matchId: string,
  daysWindow: 1 | 2,
  isoDate: string
): string {
  const safeUid = uid.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 16);
  const safeMatch = matchId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48);
  const safeIso = isoDate.replace(/[^0-9]/g, '');
  return `rem_${safeUid}_${safeMatch}_${daysWindow}d_${safeIso}`.slice(0, 120);
}

export interface SyncRemindersParams {
  uid: string;
  myTeam: Team;
  championships: Championship[];
  myMatches: MatchItem[];
  existingNotifications: AppNotification[];
  reminderDaysBefore: 1 | 2;
  canWriteCloud: boolean;
}

export async function syncUpcomingMatchReminders({
  uid,
  myTeam,
  championships,
  myMatches,
  existingNotifications,
  reminderDaysBefore,
  canWriteCloud,
}: SyncRemindersParams): Promise<{ createdCount: number }> {
  if (!uid || myMatches.length === 0) return { createdCount: 0 };

  const activeChamps = new Map(
    championships.filter((c) => c.status !== 'finished').map((c) => [c.id, c])
  );
  const existingIds = new Set(existingNotifications.map((n) => n.id));
  let createdCount = 0;

  for (const match of myMatches) {
    if (match.status !== 'scheduled') continue;
    const champ = activeChamps.get(match.championshipId);
    if (!champ) continue;

    const daysLeft = daysUntilMatch(match.scheduledDay);
    if (daysLeft === null || daysLeft < 0 || daysLeft > reminderDaysBefore) continue;

    const iso = parseScheduledDayToIso(match.scheduledDay) || 'data';
    const sentKey = `${SENT_PREFIX}${uid}_${match.id}_${reminderDaysBefore}d_${iso}`;
    try {
      if (localStorage.getItem(sentKey) === '1') continue;
    } catch {
      // ignore storage errors
    }

    const notifId = buildDeterministicReminderId(uid, match.id, reminderDaysBefore, iso);
    if (existingIds.has(notifId)) {
      try {
        localStorage.setItem(sentKey, '1');
      } catch {
        // ignore storage errors
      }
      continue;
    }

    const isHome = match.homeTeamId === myTeam.id;
    const whenText =
      daysLeft === 0 ? 'HOJE' : daysLeft === 1 ? 'AMANHÃ' : 'EM 2 DIAS';
    const title = `Jogo ${whenText}: ${match.homeTeamName} x ${match.awayTeamName}`.slice(
      0,
      LIMITS.NOTIF_TITLE_MAX
    );
    const body = `${champ.name} · ${match.scheduledDay} às ${match.scheduledTime} · Local: ${match.location} · ${
      isHome ? 'Mandante: levar 2 coletes' : 'Visitante: levar 1 colete'
    }.`.slice(0, LIMITS.NOTIF_BODY_MAX);

    let wroteCloud = false;
    if (canWriteCloud) {
      try {
        await setDoc(doc(db, 'notifications', notifId), {
          recipientUid: uid,
          senderUid: uid,
          type: 'match_alert',
          title,
          body,
          read: false,
          createdAt: serverTimestamp(),
        });
        wroteCloud = true;
        createdCount += 1;
      } catch {
        // Could already exist or fail offline; don't crash app startup
      }
    }

    await showFreeBrowserNotification(title, body, notifId);

    if (wroteCloud || !canWriteCloud) {
      try {
        localStorage.setItem(sentKey, '1');
      } catch {
        // ignore storage errors
      }
    }
  }

  return { createdCount };
}
