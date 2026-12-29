import {
  CrestBuilderConfig,
  UndergroundCardConfig,
  UndergroundCardTheme,
  UndergroundPosition,
} from '../types';

// Root owner emails holding identical full permissions (must also have emailVerified === true)
export const ROOT_OWNER_EMAILS = [
  '7caiquess@gmail.com',
  'aurafutpro@gmail.com',
] as const;

export function isRootOwnerEmail(email?: string | null): boolean {
  if (!email) return false;
  const normalized = email.trim().toLowerCase();
  return (ROOT_OWNER_EMAILS as readonly string[]).includes(normalized);
}

// Validation constants synchronized verbatim with firebase-blueprint.json
export const LIMITS = {
  ID_MAX: 128,
  ID_REGEX: /^[a-zA-Z0-9_\-]+$/,
  USERNAME_MIN: 2,
  USERNAME_MAX: 40,
  EMAIL_MIN: 5,
  EMAIL_MAX: 160,
  EMAIL_REGEX: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
  TEAM_NAME_MIN: 2,
  TEAM_NAME_MAX: 60,
  CITY_MIN: 2,
  CITY_MAX: 80,
  BIO_MIN: 10,
  BIO_MAX: 400,
  CREST_URL_MAX: 220000,
  AVAILABILITY_MIN: 1,
  AVAILABILITY_MAX: 21,
  AVAILABILITY_NOTE_MAX: 140,
  TEAM_VALIDATION_NOTE_MAX: 240,
  CHAMP_NAME_MIN: 3,
  CHAMP_NAME_MAX: 80,
  CHAMP_VENUE_MAX: 140,
  CHAMP_DESC_MAX: 300,
  CHAMP_PASS_MIN: 4,
  CHAMP_PASS_MAX: 32,
  MATCH_OBS_MAX: 500,
  NOTIF_TITLE_MAX: 120,
  NOTIF_BODY_MAX: 600,
  SOCIAL_MAX: 120,
  HEX_REGEX: /^#[0-9a-fA-F]{6}$/,
} as const;

export function isValidEmail(email: string): boolean {
  const trimmed = email.trim();
  return (
    trimmed.length >= LIMITS.EMAIL_MIN &&
    trimmed.length <= LIMITS.EMAIL_MAX &&
    LIMITS.EMAIL_REGEX.test(trimmed)
  );
}

export function sanitizeText(value: string, maxLength: number): string {
  return value.trim().slice(0, maxLength);
}

export function sanitizeCrestBuilder(
  builder: CrestBuilderConfig,
  fallbackInitials: string
): CrestBuilderConfig {
  const cleanedInitials =
    builder.initials
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '')
      .slice(0, 4) ||
    fallbackInitials
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '')
      .slice(0, 3) ||
    'FC';

  return {
    shape: ['shield', 'crest', 'hexagon', 'circle'].includes(builder.shape)
      ? builder.shape
      : 'shield',
    primaryColor: LIMITS.HEX_REGEX.test(builder.primaryColor)
      ? builder.primaryColor
      : '#10B981',
    secondaryColor: LIMITS.HEX_REGEX.test(builder.secondaryColor)
      ? builder.secondaryColor
      : '#0B0E14',
    accentColor: LIMITS.HEX_REGEX.test(builder.accentColor)
      ? builder.accentColor
      : '#F5B700',
    icon: ['ball', 'star', 'crown', 'bolt', 'flame', 'shield'].includes(builder.icon)
      ? builder.icon
      : 'ball',
    initials: cleanedInitials,
  };
}

export async function resizeCrestImageToDataUrl(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Selecione um arquivo de imagem válido (PNG, JPG ou WebP).');
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Não foi possível ler a imagem selecionada.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Imagem inválida ou corrompida.'));
      img.onload = () => {
        const sizeSteps = [512, 384, 256];
        let bestUrl = '';

        for (const maxSize of sizeSteps) {
          const canvas = document.createElement('canvas');
          canvas.width = maxSize;
          canvas.height = maxSize;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            reject(new Error('Erro ao processar imagem no navegador.'));
            return;
          }

          ctx.clearRect(0, 0, maxSize, maxSize);
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = 'high';

          // Preserve full logo/crest aspect ratio without cropping edges
          const scale = Math.min(maxSize / img.width, maxSize / img.height);
          const drawW = Math.round(img.width * scale);
          const drawH = Math.round(img.height * scale);
          const dx = Math.round((maxSize - drawW) / 2);
          const dy = Math.round((maxSize - drawH) / 2);
          ctx.drawImage(img, dx, dy, drawW, drawH);

          // Try crisp WebP first (keeps transparency on shields/crests)
          for (const quality of [0.92, 0.82, 0.7, 0.58]) {
            const candidate = canvas.toDataURL('image/webp', quality);
            if (candidate.startsWith('data:image/webp')) {
              bestUrl = candidate;
              if (candidate.length <= LIMITS.CREST_URL_MAX) {
                resolve(candidate);
                return;
              }
            }
          }

          // Fallback to JPEG if browser lacks WebP encoding
          if (!bestUrl.startsWith('data:image/webp')) {
            for (const quality of [0.9, 0.78, 0.65, 0.5]) {
              const candidate = canvas.toDataURL('image/jpeg', quality);
              bestUrl = candidate;
              if (candidate.length <= LIMITS.CREST_URL_MAX) {
                resolve(candidate);
                return;
              }
            }
          }
        }

        if (bestUrl && bestUrl.length <= LIMITS.CREST_URL_MAX) {
          resolve(bestUrl);
          return;
        }
        reject(new Error('Imagem muito pesada mesmo após compactação. Tente outra logo.'));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function generateSafeId(prefix: string): string {
  const raw =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
      : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  return `${prefix}_${raw}`.slice(0, 64);
}

export function generateChampionshipPasscode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

export async function hashChampionshipEditPassword(
  champId: string,
  password: string
): Promise<string> {
  const raw = `${champId}:${password.trim()}`;
  const encoded = new TextEncoder().encode(raw);
  const digest = await crypto.subtle.digest('SHA-256', encoded);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function sanitizeSocialHandle(value: string | undefined): string {
  if (typeof value !== 'string') return '';
  return value.replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, LIMITS.SOCIAL_MAX);
}

export function buildSafeSocialHref(
  platform: 'instagram' | 'facebook' | 'twitter',
  rawValue: string | undefined
): string | null {
  const clean = sanitizeSocialHandle(rawValue);
  if (!clean) return null;

  // Reject whitespace inside handles or URLs
  if (/\s/.test(clean)) return null;

  // Explicit http(s) URL
  if (/^https?:\/\//i.test(clean)) {
    try {
      const parsed = new URL(clean);
      if (
        (parsed.protocol === 'https:' || parsed.protocol === 'http:') &&
        parsed.hostname.includes('.')
      ) {
        return parsed.href;
      }
      return null;
    } catch {
      return null;
    }
  }

  // Block dangerous schemes like javascript:, data:, vbscript:
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(clean)) {
    return null;
  }

  // Bare domain URL without protocol (e.g., www.instagram.com/meutime, x.com/meutime)
  if (/^(www\.)?(instagram\.com|instagr\.am|facebook\.com|fb\.com|twitter\.com|x\.com)\//i.test(clean)) {
    try {
      const parsed = new URL(`https://${clean}`);
      if (parsed.hostname.includes('.') && parsed.pathname.length > 1) {
        return parsed.href;
      }
      return null;
    } catch {
      return null;
    }
  }

  // Clean @handle or path
  const rawHandle = clean.replace(/^@+/, '').replace(/^\/+/, '');
  if (!rawHandle) return null;

  // Reject handles that look like broken URLs/domains with invalid chars
  if (/[^a-zA-Z0-9._\-/]/.test(rawHandle)) return null;

  const segments = rawHandle.split('/').filter(Boolean);
  if (segments.length === 0) return null;
  const encodedPath = segments.map(encodeURIComponent).join('/');

  const base =
    platform === 'instagram'
      ? 'https://instagram.com/'
      : platform === 'facebook'
      ? 'https://facebook.com/'
      : 'https://x.com/';
  return `${base}${encodedPath}`;
}

export function createDefaultUndergroundCard(username: string): UndergroundCardConfig {
  const cleanName = sanitizeText(username || 'Jogador', 40);
  return {
    nickname: cleanName.length >= 2 ? cleanName : 'Jogador',
    position: 'ATA',
    age: 22,
    city: 'São Paulo - SP',
    bio: 'Dentro de campo, foco total no jogo e respeito pela camisa.',
    photoUrl: '',
    style: 'ouro_idolo',
    instagram: '',
    facebook: '',
    twitter: '',
  };
}

export function sanitizeUndergroundCard(
  card: Partial<UndergroundCardConfig> & { hood?: string; motto?: string },
  fallbackName: string
): UndergroundCardConfig {
  const cleanNick = sanitizeText(card.nickname || fallbackName || 'Jogador', 40);
  const parsedAge = Number(card.age);
  const safeAge =
    Number.isFinite(parsedAge) && parsedAge >= 10 && parsedAge <= 85
      ? Math.round(parsedAge)
      : 22;
  const validPositions: UndergroundPosition[] = ['GOL', 'ZAG', 'LAT', 'VOL', 'MEI', 'ATA'];
  const validStyles: UndergroundCardTheme[] = [
    'ouro_idolo',
    'esmeralda_especial',
    'obsidiana_icone',
  ];

  const rawCity = card.city ?? card.hood ?? 'São Paulo - SP';
  const rawBio = card.bio ?? card.motto ?? '';
  const rawPhoto = typeof card.photoUrl === 'string' ? card.photoUrl.trim() : '';

  return {
    nickname: cleanNick.length >= 2 ? cleanNick : 'Jogador',
    position: validPositions.includes(card.position as UndergroundPosition)
      ? (card.position as UndergroundPosition)
      : 'ATA',
    age: safeAge,
    city: sanitizeText(rawCity, 60),
    bio: sanitizeText(rawBio, 180),
    photoUrl: rawPhoto.length <= LIMITS.CREST_URL_MAX ? rawPhoto : '',
    style: validStyles.includes(card.style as UndergroundCardTheme)
      ? (card.style as UndergroundCardTheme)
      : 'ouro_idolo',
    instagram: sanitizeSocialHandle(card.instagram),
    facebook: sanitizeSocialHandle(card.facebook),
    twitter: sanitizeSocialHandle(card.twitter),
  };
}

export async function resizePlayerPhotoToDataUrl(file: File): Promise<string> {
  return resizeCrestImageToDataUrl(file);
}

export function generateTeamInviteCode(existingCodes: string[] = []): string {
  const existingSet = new Set(existingCodes.map((c) => c.toUpperCase()));
  for (let attempt = 0; attempt < 40; attempt++) {
    const bytes = new Uint8Array(2);
    if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
      crypto.getRandomValues(bytes);
    } else {
      bytes[0] = Math.floor(Math.random() * 256);
      bytes[1] = Math.floor(Math.random() * 256);
    }
    const raw = ((bytes[0] << 8) | bytes[1]) % 900 + 100; // 100..999 (e.g. 222)
    const candidate = String(raw);
    if (!existingSet.has(candidate)) {
      return candidate;
    }
  }
  const fallback = String(Math.floor(1000 + Math.random() * 9000));
  return fallback;
}

export function formatDiscordInvite(code: string): string {
  const clean = parseDiscordInviteCode(code);
  return clean ? `aurafutconvite/${clean}` : 'aurafutconvite/';
}

export function parseDiscordInviteCode(rawInput: string): string {
  const trimmed = rawInput.trim();
  if (!trimmed) return '';
  const stripped = trimmed
    .replace(/^https?:\/\//i, '')
    .replace(/^aurafutconvite\//i, '')
    .replace(/^\/+/, '');
  const segment = stripped.split(/[/?#\s]/)[0] || '';
  return segment.toUpperCase().replace(/[^A-Z0-9_\-]/g, '');
}

export const INVITE_CODE_TTL_MS = 20 * 60 * 1000;
export const INVITE_CODE_REGEX = /^[A-Z0-9]{8}$/;

const INVITE_CODE_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const INVITE_CODE_DIGITS = '23456789';
const INVITE_LINK_ALPHABET = `${INVITE_CODE_LETTERS}${INVITE_CODE_DIGITS}`;

export function generatePrivateInviteLinkCode(length = 8): string {
  const bytes = new Uint8Array(length + 4);
  crypto.getRandomValues(bytes);
  const chars: string[] = [];
  for (let i = 0; i < length; i++) {
    chars.push(INVITE_LINK_ALPHABET[bytes[i] % INVITE_LINK_ALPHABET.length]);
  }
  // Guarantee at least one letter and one number for 8-char codes
  if (length >= 2) {
    const hasLetter = chars.some((c) => INVITE_CODE_LETTERS.includes(c));
    const hasDigit = chars.some((c) => INVITE_CODE_DIGITS.includes(c));
    if (!hasLetter) {
      chars[bytes[length] % length] = INVITE_CODE_LETTERS[bytes[length + 1] % INVITE_CODE_LETTERS.length];
    }
    if (!hasDigit) {
      const idx = (bytes[length + 2] % length + (hasLetter ? 0 : 1)) % length;
      chars[idx] = INVITE_CODE_DIGITS[bytes[length + 3] % INVITE_CODE_DIGITS.length];
    }
  }
  return chars.join('');
}

export function isValidShortInviteCode(value: string): boolean {
  return INVITE_CODE_REGEX.test(value.trim().toUpperCase());
}

export function buildPrivateInviteUrl(champId: string, code: string): string {
  const origin =
    typeof window !== 'undefined' ? window.location.origin : 'https://aurafut.app';
  const cleanCode = code.trim().toUpperCase().replace(/[^A-Z0-9_\-]/g, '');
  return `${origin}/?convite=${encodeURIComponent(`${champId}.${cleanCode}`)}`;
}

export function buildPrivateInviteWhatsappUrl(
  champId: string,
  champName: string,
  code: string
): string {
  const url = buildPrivateInviteUrl(champId, code);
  const msg = [
    `Convite oficial — ${champName}`,
    '',
    `Entre direto pelo link:`,
    url,
    '',
    `Código do campeonato: ${code}`,
    'Regra de coletes: mandante 2 coletes · visitante 1 colete',
    '',
    'Se já tiver cadastro, basta abrir o link, acessar seu time e confirmar sua vaga.',
  ].join('\n');
  return `https://wa.me/?text=${encodeURIComponent(msg)}`;
}

export function parsePrivateInviteToken(
  rawInput: string
): { champId: string | null; code: string } {
  const trimmed = rawInput.trim();
  if (!trimmed) return { champId: null, code: '' };

  let candidate = trimmed;
  try {
    if (trimmed.includes('convite=')) {
      const url = trimmed.startsWith('http')
        ? new URL(trimmed)
        : new URL(trimmed, 'https://aurafut.app');
      candidate = url.searchParams.get('convite') || trimmed;
    }
  } catch {
    // Fallback to raw parsing
  }

  const dotIdx = candidate.indexOf('.');
  if (dotIdx > 0 && dotIdx < candidate.length - 1) {
    const champId = candidate.slice(0, dotIdx).replace(/[^a-zA-Z0-9_\-]/g, '');
    const code = candidate
      .slice(dotIdx + 1)
      .toUpperCase()
      .replace(/[^A-Z0-9_\-]/g, '');
    return { champId: champId || null, code };
  }

  return { champId: null, code: parseDiscordInviteCode(candidate) };
}

