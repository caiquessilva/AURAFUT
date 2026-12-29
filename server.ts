import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { APP_UPDATES_LOG, type AppUpdateEntry } from './src/data/updatesLog.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const DATA_DIR = path.resolve(__dirname, '.data');
const STATE_FILE = path.resolve(DATA_DIR, 'admin-state.json');

const SESSION_SECRET =
  process.env.ADMIN_SESSION_SECRET || crypto.randomBytes(32).toString('hex');

interface AppGlobalConfig {
  appName: string;
  heroEyebrow: string;
  heroHeadline: string;
  heroSubtitle: string;
  announcementBanner: string;
  allowNewRegistrations: boolean;
  defaultMaxTeams: number;
  championshipCreationFeeCents: number;
  championshipPixKey: string;
  championshipOrganizerDisclaimer: string;
}

interface PersistedAdminState {
  claimedUsername: string | null;
  claimedHash: string | null;
  auraMasterHash: string | null;
  config: AppGlobalConfig;
}

const LEGACY_DEFAULT_DISCLAIMER =
  'Campeonato criado e gerenciado sob responsabilidade integral do organizador. Os criadores do aplicativo atuam exclusivamente com suporte técnico da plataforma.';
const LEGACY_PAID_DISCLAIMER =
  'Cada pagamento gera uma assinatura válida para a criação de até 2 campeonatos. Os torneios são criados e gerenciados com total autonomia sob responsabilidade integral do organizador, cabendo aos criadores do aplicativo apenas o suporte técnico da plataforma.';

const DEFAULT_CONFIG: AppGlobalConfig = {
  appName: 'AURA FUT',
  heroEyebrow: 'Gestão de Campeonatos',
  heroHeadline: 'Seu time em campo, seus campeonatos em ordem.',
  heroSubtitle:
    'Cadastre seu clube, defina dias e horários disponíveis e receba avisos automáticos de rodadas e resultados por e-mail.',
  announcementBanner: '',
  allowNewRegistrations: true,
  defaultMaxTeams: 8,
  championshipCreationFeeCents: 0,
  championshipPixKey: '',
  championshipOrganizerDisclaimer:
    'Os campeonatos criados na plataforma (Público ou Privado por convite exclusivo) são gerenciados com total autonomia e responsabilidade desportiva do organizador, cabendo à equipe apenas o suporte técnico.',
};

function ensureSafeStatePath(): string {
  if (!STATE_FILE.startsWith(DATA_DIR + path.sep)) {
    throw new Error('Invalid state file path');
  }
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  return STATE_FILE;
}

function readAdminState(): PersistedAdminState {
  try {
    const file = ensureSafeStatePath();
    if (!fs.existsSync(file)) {
      return {
        claimedUsername: null,
        claimedHash: null,
        auraMasterHash: null,
        config: { ...DEFAULT_CONFIG },
      };
    }
    const raw = fs.readFileSync(file, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<PersistedAdminState>;
    const mergedConfig: AppGlobalConfig = {
      ...DEFAULT_CONFIG,
      ...(parsed.config || {}),
    };
    if (!mergedConfig.appName || mergedConfig.appName.trim().toLowerCase() === 'arenafc') {
      mergedConfig.appName = DEFAULT_CONFIG.appName;
    }
    if (
      !mergedConfig.heroEyebrow ||
      mergedConfig.heroEyebrow.trim().toLowerCase().includes('arenafc')
    ) {
      mergedConfig.heroEyebrow = DEFAULT_CONFIG.heroEyebrow;
    }
    mergedConfig.championshipCreationFeeCents = 0;
    mergedConfig.championshipPixKey = '';
    const disc = (mergedConfig.championshipOrganizerDisclaimer || '').trim();
    if (
      !disc ||
      disc === LEGACY_DEFAULT_DISCLAIMER ||
      disc === LEGACY_PAID_DISCLAIMER ||
      disc.includes('Cada pagamento') ||
      disc.toLowerCase().includes('arenafc')
    ) {
      mergedConfig.championshipOrganizerDisclaimer =
        DEFAULT_CONFIG.championshipOrganizerDisclaimer;
    }
    return {
      claimedUsername:
        typeof parsed.claimedUsername === 'string' ? parsed.claimedUsername : null,
      claimedHash: typeof parsed.claimedHash === 'string' ? parsed.claimedHash : null,
      auraMasterHash: typeof parsed.auraMasterHash === 'string' ? parsed.auraMasterHash : null,
      config: mergedConfig,
    };
  } catch {
    return {
      claimedUsername: null,
      claimedHash: null,
      auraMasterHash: null,
      config: { ...DEFAULT_CONFIG },
    };
  }
}

function writeJsonAtomic(filePath: string, data: unknown, mode = 0o600): void {
  if (!filePath.startsWith(DATA_DIR + path.sep)) {
    throw new Error('Invalid data file path');
  }
  ensureSafeStatePath();
  const tmpFile = `${filePath}.${crypto.randomBytes(6).toString('hex')}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(data, null, 2), { encoding: 'utf-8', mode });
  fs.renameSync(tmpFile, filePath);
}

function writeAdminState(state: PersistedAdminState): void {
  const file = ensureSafeStatePath();
  writeJsonAtomic(file, state, 0o600);
}

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt:${salt}:${derived}`;
}

function verifyScryptHash(password: string, stored: string): boolean {
  const parts = stored.split(':');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, expectedHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function verifyEnvPasscode(input: string, envSecret: string): boolean {
  const a = crypto.createHash('sha256').update(input).digest();
  const b = crypto.createHash('sha256').update(envSecret).digest();
  return crypto.timingSafeEqual(a, b);
}

function signSessionToken(username: string): { token: string; expiresAt: number } {
  const expiresAt = Date.now() + 8 * 60 * 60 * 1000; // 8 hours
  const payload = Buffer.from(
    JSON.stringify({ username, role: 'admin', exp: expiresAt })
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');
  return { token: `${payload}.${sig}`, expiresAt };
}

function verifySessionToken(token: string): { username: string; role: string } | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return null;

  try {
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf-8')) as {
      username?: string;
      role?: string;
      exp?: number;
    };
    if (!decoded.exp || decoded.exp < Date.now() || decoded.role !== 'admin') {
      return null;
    }
    return { username: decoded.username || 'admin', role: 'admin' };
  } catch {
    return null;
  }
}

function requireAdminBearer(req: Request, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Token de administrador ausente.' });
    return;
  }
  const token = authHeader.slice(7).trim();
  const session = verifySessionToken(token);
  if (!session) {
    res.status(401).json({ error: 'Sessão de administrador inválida ou expirada.' });
    return;
  }
  next();
}

interface UsernameRecord {
  uid: string;
  email: string;
  username: string;
}

const USERNAMES_FILE = path.resolve(DATA_DIR, 'usernames.json');

function readFirebaseApiKey(): string | null {
  try {
    const cfgPath = path.resolve(__dirname, 'firebase-applet-config.json');
    const raw = fs.readFileSync(cfgPath, 'utf-8');
    const parsed = JSON.parse(raw) as { apiKey?: string };
    return typeof parsed.apiKey === 'string' && parsed.apiKey.length > 0
      ? parsed.apiKey
      : null;
  } catch {
    return null;
  }
}

function readUsernamesMap(): Record<string, UsernameRecord> {
  try {
    ensureSafeStatePath();
    if (!USERNAMES_FILE.startsWith(DATA_DIR + path.sep)) return {};
    if (!fs.existsSync(USERNAMES_FILE)) return {};
    const raw = fs.readFileSync(USERNAMES_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as Record<string, UsernameRecord>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeUsernamesMap(map: Record<string, UsernameRecord>): void {
  writeJsonAtomic(USERNAMES_FILE, map, 0o600);
}

interface ServerAuditLogEntry {
  id: string;
  action: 'reset_championship_schedule' | 'update_match_score';
  championshipId: string;
  championshipName: string;
  actorUid: string;
  actorName: string;
  previousFormat?: string;
  newFormat?: string;
  deletedMatchesCount?: number;
  matchId?: string;
  previousScore?: string;
  newScore?: string;
  woAbsentTeamId?: string;
  reason: string;
  brasiliaTimestamp: string;
  createdAtIso: string;
}

const AUDIT_LOGS_FILE = path.resolve(DATA_DIR, 'audit-logs.json');
const DISCORD_SYNC_FILE = path.resolve(DATA_DIR, 'discord-sync.json');

interface DiscordSyncState {
  sentIds: string[];
  lastSentAtIso: string | null;
}

const ALLOWED_DISCORD_WEBHOOK_HOSTS = new Set([
  'discord.com',
  'discordapp.com',
  'ptb.discord.com',
  'canary.discord.com',
]);

function getValidatedDiscordWebhookUrl(): string | null {
  const raw = (process.env.DISCORD_WEBHOOK_URL || '').trim();
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'https:') return null;
    if (parsed.port || parsed.username || parsed.password) return null;
    if (!ALLOWED_DISCORD_WEBHOOK_HOSTS.has(parsed.hostname.toLowerCase())) return null;
    if (!/^\/api\/webhooks\/\d+\/[A-Za-z0-9_-]+$/.test(parsed.pathname)) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

function readDiscordSyncState(): DiscordSyncState {
  try {
    ensureSafeStatePath();
    if (!DISCORD_SYNC_FILE.startsWith(DATA_DIR + path.sep)) {
      return { sentIds: [], lastSentAtIso: null };
    }
    if (!fs.existsSync(DISCORD_SYNC_FILE)) {
      return { sentIds: [], lastSentAtIso: null };
    }
    const raw = fs.readFileSync(DISCORD_SYNC_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    const sentIds = Array.isArray(parsed?.sentIds)
      ? parsed.sentIds.filter((id: unknown): id is string => typeof id === 'string').slice(-500)
      : [];
    const lastSentAtIso =
      typeof parsed?.lastSentAtIso === 'string' ? parsed.lastSentAtIso : null;
    return { sentIds, lastSentAtIso };
  } catch {
    return { sentIds: [], lastSentAtIso: null };
  }
}

function writeDiscordSyncState(state: DiscordSyncState): void {
  writeJsonAtomic(DISCORD_SYNC_FILE, {
    sentIds: Array.from(new Set(state.sentIds)).slice(-500),
    lastSentAtIso: state.lastSentAtIso,
  });
}

function buildDiscordLogEmbed(entry: AppUpdateEntry, numberLabel: string, isLatest: boolean) {
  return {
    title: `◆ ${numberLabel} · ${entry.title}`.slice(0, 250),
    description: entry.summary.slice(0, 2000),
    color: isLatest ? 0xf5b700 : 0xd4a000,
    footer: {
      text: `AURA FUT · Log de atualizações · ${entry.date}`.slice(0, 200),
    },
  };
}

async function sendLogEntriesToDiscord(
  webhookUrl: string,
  entriesToSend: Array<{ entry: AppUpdateEntry; numberLabel: string; isLatest: boolean }>
): Promise<{ sentIds: string[]; failedCount: number; errorMessage?: string }> {
  const sentIds: string[] = [];
  let failedCount = 0;
  let errorMessage: string | undefined;

  // Discord allows up to 10 embeds per webhook message
  for (let i = 0; i < entriesToSend.length; i += 10) {
    const chunk = entriesToSend.slice(i, i + 10);
    const payload = {
      username: 'AURA FUT · Log',
      embeds: chunk.map((item) =>
        buildDiscordLogEmbed(item.entry, item.numberLabel, item.isLatest)
      ),
    };

    try {
      const resp = await fetch(webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        redirect: 'error',
      });

      if (!resp.ok) {
        failedCount += chunk.length;
        errorMessage =
          resp.status === 429
            ? 'Limite temporário do Discord atingido. Aguarde alguns segundos e tente novamente.'
            : resp.status === 404 || resp.status === 401
            ? 'Webhook do Discord inválido ou removido. Confira a URL nos segredos do servidor.'
            : `Discord retornou erro HTTP ${resp.status}.`;
        break;
      }

      for (const item of chunk) {
        sentIds.push(item.entry.id);
      }

      if (i + 10 < entriesToSend.length) {
        await new Promise((resolve) => setTimeout(resolve, 1100));
      }
    } catch {
      failedCount += chunk.length;
      errorMessage = 'Falha de conexão ao enviar para o Discord.';
      break;
    }
  }

  return { sentIds, failedCount, errorMessage };
}

function readAuditLogs(): ServerAuditLogEntry[] {
  try {
    ensureSafeStatePath();
    if (!AUDIT_LOGS_FILE.startsWith(DATA_DIR + path.sep)) return [];
    if (!fs.existsSync(AUDIT_LOGS_FILE)) return [];
    const raw = fs.readFileSync(AUDIT_LOGS_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as ServerAuditLogEntry[]) : [];
  } catch {
    return [];
  }
}

function appendAuditLog(entry: ServerAuditLogEntry): void {
  const existing = readAuditLogs();
  const next = [entry, ...existing].slice(0, 500);
  writeJsonAtomic(AUDIT_LOGS_FILE, next, 0o600);
}

interface ServerPaymentPass {
  id: string;
  uid: string;
  amountCents: number;
  method: 'pix' | 'card';
  receiptCode: string;
  status: 'paid' | 'consumed';
  creditsTotal: number;
  creditsUsed: number;
  usedForChampIds: string[];
  usedForChampId: string | null;
  paidAtIso: string;
  consumedAtIso?: string;
}

const PASSES_FILE = path.resolve(DATA_DIR, 'payment-passes.json');

function normalizePaymentPass(raw: Partial<ServerPaymentPass>): ServerPaymentPass {
  const creditsTotal =
    typeof raw.creditsTotal === 'number' && Number.isFinite(raw.creditsTotal) && raw.creditsTotal >= 1
      ? Math.round(raw.creditsTotal)
      : 2;
  const usedForChampIds = Array.isArray(raw.usedForChampIds)
    ? raw.usedForChampIds.filter((s): s is string => typeof s === 'string' && s.length > 0)
    : typeof raw.usedForChampId === 'string' && raw.usedForChampId.length > 0
    ? [raw.usedForChampId]
    : [];
  const creditsUsed =
    typeof raw.creditsUsed === 'number' && Number.isFinite(raw.creditsUsed) && raw.creditsUsed >= 0
      ? Math.min(creditsTotal, Math.round(raw.creditsUsed))
      : raw.status === 'consumed'
      ? Math.max(usedForChampIds.length, creditsTotal)
      : Math.min(creditsTotal, usedForChampIds.length);
  const status: 'paid' | 'consumed' = creditsUsed >= creditsTotal ? 'consumed' : 'paid';

  return {
    id: typeof raw.id === 'string' ? raw.id : `pass_${crypto.randomBytes(8).toString('hex')}`,
    uid: typeof raw.uid === 'string' ? raw.uid : '',
    amountCents: typeof raw.amountCents === 'number' ? raw.amountCents : 0,
    method: raw.method === 'card' ? 'card' : 'pix',
    receiptCode: typeof raw.receiptCode === 'string' ? raw.receiptCode : '',
    status,
    creditsTotal,
    creditsUsed,
    usedForChampIds,
    usedForChampId: usedForChampIds[usedForChampIds.length - 1] ?? null,
    paidAtIso: typeof raw.paidAtIso === 'string' ? raw.paidAtIso : new Date().toISOString(),
    ...(raw.consumedAtIso ? { consumedAtIso: raw.consumedAtIso } : {}),
  };
}

function readPaymentPasses(): ServerPaymentPass[] {
  try {
    ensureSafeStatePath();
    if (!PASSES_FILE.startsWith(DATA_DIR + path.sep)) return [];
    if (!fs.existsSync(PASSES_FILE)) return [];
    const raw = fs.readFileSync(PASSES_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? (parsed as Partial<ServerPaymentPass>[]).map(normalizePaymentPass)
      : [];
  } catch {
    return [];
  }
}

function writePaymentPasses(passes: ServerPaymentPass[]): void {
  writeJsonAtomic(PASSES_FILE, passes.slice(0, 1000), 0o600);
}

interface AuraCreatorRecord {
  uid: string;
  email?: string;
  grantedAtIso: string;
}

const AURA_CREATORS_FILE = path.resolve(DATA_DIR, 'aura-creators.json');

function readAuraCreators(): Record<string, AuraCreatorRecord> {
  try {
    ensureSafeStatePath();
    if (!AURA_CREATORS_FILE.startsWith(DATA_DIR + path.sep)) return {};
    if (!fs.existsSync(AURA_CREATORS_FILE)) return {};
    const raw = fs.readFileSync(AURA_CREATORS_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as Record<string, AuraCreatorRecord>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeAuraCreators(map: Record<string, AuraCreatorRecord>): void {
  writeJsonAtomic(AURA_CREATORS_FILE, map, 0o600);
}

function deriveAuraAccessKeyHash(masterPassword: string): string {
  return crypto
    .createHash('sha256')
    .update(`aura_master_v1:${masterPassword}`)
    .digest('hex');
}

function signAuraToken(uid: string): { token: string; expiresAt: number } {
  const expiresAt = Date.now() + 12 * 60 * 60 * 1000;
  const payload = Buffer.from(
    JSON.stringify({ uid, role: 'aura_creator', exp: expiresAt })
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');
  return { token: `${payload}.${sig}`, expiresAt };
}

async function verifyFirebaseBearer(
  req: Request
): Promise<{ localId: string; email?: string; emailVerified?: boolean; displayName?: string } | null> {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) return null;
  const idToken = authHeader.slice(7).trim();
  const apiKey = readFirebaseApiKey();
  if (!apiKey || !idToken) return null;

  try {
    const lookupRes = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      }
    );
    if (!lookupRes.ok) return null;
    const lookupData = (await lookupRes.json()) as {
      users?: { localId?: string; email?: string; emailVerified?: boolean; displayName?: string }[];
    };
    const verifiedUser = lookupData.users?.[0];
    if (!verifiedUser?.localId) return null;
    return {
      localId: verifiedUser.localId,
      email: verifiedUser.email,
      emailVerified: Boolean(verifiedUser.emailVerified),
      displayName: verifiedUser.displayName,
    };
  } catch {
    return null;
  }
}

interface RateLimitBucket {
  count: number;
  resetAt: number;
}

function createRateLimiter(maxRequests: number, windowMs: number, message: string) {
  const buckets = new Map<string, RateLimitBucket>();

  return (req: Request, res: Response, next: NextFunction): void => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const now = Date.now();
    const current = buckets.get(ip);

    // Opportunistic cleanup so memory stays bounded under high traffic
    if (buckets.size > 2000) {
      for (const [k, v] of buckets.entries()) {
        if (v.resetAt <= now) buckets.delete(k);
      }
    }

    if (!current || current.resetAt <= now) {
      buckets.set(ip, { count: 1, resetAt: now + windowMs });
      next();
      return;
    }

    if (current.count >= maxRequests) {
      const retrySec = Math.max(1, Math.ceil((current.resetAt - now) / 1000));
      res.setHeader('Retry-After', String(retrySec));
      res.status(429).json({ error: message });
      return;
    }

    current.count += 1;
    next();
  };
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  // Essential HTTP security headers (compatible with preview iframe & Firebase Google popup)
  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('X-DNS-Prefetch-Control', 'off');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(self)');
    next();
  });

  app.use(express.json({ limit: '64kb' }));

  const adminLoginLimiter = createRateLimiter(
    8,
    15 * 60 * 1000,
    'Muitas tentativas de acesso administrativo. Aguarde alguns minutos e tente novamente.'
  );
  const adminClaimLimiter = createRateLimiter(
    5,
    15 * 60 * 1000,
    'Muitas tentativas de configuração inicial. Aguarde alguns minutos.'
  );
  const authLoginLimiter = createRateLimiter(
    12,
    10 * 60 * 1000,
    'Muitas tentativas de login. Aguarde alguns minutos antes de tentar novamente.'
  );
  const writeApiLimiter = createRateLimiter(
    40,
    5 * 60 * 1000,
    'Limite de requisições atingido. Aguarde instantes.'
  );

  // Sync username -> verified Firebase email/uid (never exposes emails publicly)
  app.post('/api/auth/sync-username', writeApiLimiter, async (req: Request, res: Response) => {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Token de sessão ausente.' });
      return;
    }
    const idToken = authHeader.slice(7).trim();
    const rawUsername = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
    if (rawUsername.length < 2 || rawUsername.length > 40) {
      res.status(400).json({ error: 'Nome de usuário inválido.' });
      return;
    }

    const apiKey = readFirebaseApiKey();
    if (!apiKey) {
      res.status(500).json({ error: 'Configuração do Firebase indisponível.' });
      return;
    }

    try {
      const lookupRes = await fetch(
        `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ idToken }),
        }
      );
      if (!lookupRes.ok) {
        res.status(401).json({ error: 'Sessão Firebase inválida.' });
        return;
      }
      const lookupData = (await lookupRes.json()) as {
        users?: { localId?: string; email?: string; emailVerified?: boolean }[];
      };
      const verifiedUser = lookupData.users?.[0];
      if (!verifiedUser?.localId || !verifiedUser?.email || !verifiedUser?.emailVerified) {
        res.status(401).json({ error: 'Usuário sem e-mail verificado no token.' });
        return;
      }

      const key = rawUsername.toLowerCase();
      const map = readUsernamesMap();
      const existing = map[key];
      if (existing && existing.uid !== verifiedUser.localId) {
        res.status(409).json({ error: 'Este nome de usuário já está em uso.' });
        return;
      }

      // Remove any stale username entry belonging to this uid
      for (const [k, v] of Object.entries(map)) {
        if (v.uid === verifiedUser.localId && k !== key) {
          delete map[k];
        }
      }

      map[key] = {
        uid: verifiedUser.localId,
        email: verifiedUser.email,
        username: rawUsername,
      };
      writeUsernamesMap(map);
      res.json({ ok: true });
    } catch {
      res.status(500).json({ error: 'Falha ao registrar nome de usuário.' });
    }
  });

  // Password-verified username -> email resolution (prevents PII enumeration)
  app.post('/api/auth/login-by-username', authLoginLimiter, async (req: Request, res: Response) => {
    const rawUsername = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
    const rawPassword = typeof req.body?.password === 'string' ? req.body.password : '';

    if (rawUsername.length < 2 || rawUsername.length > 40 || rawPassword.length < 6) {
      res.status(401).json({ error: 'Usuário ou senha incorretos.' });
      return;
    }

    const map = readUsernamesMap();
    const record = map[rawUsername.toLowerCase()];
    if (!record) {
      res.status(401).json({ error: 'Usuário ou senha incorretos.' });
      return;
    }

    const apiKey = readFirebaseApiKey();
    if (!apiKey) {
      res.status(500).json({ error: 'Configuração do Firebase indisponível.' });
      return;
    }

    try {
      const signInRes = await fetch(
        `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${encodeURIComponent(apiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email: record.email,
            password: rawPassword,
            returnSecureToken: false,
          }),
        }
      );

      if (!signInRes.ok) {
        res.status(401).json({ error: 'Usuário ou senha incorretos.' });
        return;
      }

      res.json({ email: record.email });
    } catch {
      res.status(500).json({ error: 'Erro ao validar credenciais.' });
    }
  });

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, status: 'up', timestamp: new Date().toISOString() });
  });

  app.get('/api/app-config', (_req: Request, res: Response) => {
    const state = readAdminState();
    res.json({ config: state.config });
  });

  app.get('/api/admin/status', (_req: Request, res: Response) => {
    const envPass = (process.env.ADMIN_PASSCODE || '').trim();
    const state = readAdminState();
    const envConfigured = envPass.length > 0;
    const claimed = Boolean(state.claimedHash);
    const usernameHint =
      (process.env.ADMIN_USERNAME || '').trim() || state.claimedUsername || 'admin';
    res.json({
      envConfigured,
      claimed,
      needsFirstRunSetup: !envConfigured && !claimed,
      usernameHint,
    });
  });

  app.post('/api/admin/claim', adminClaimLimiter, (req: Request, res: Response) => {
    const envPass = (process.env.ADMIN_PASSCODE || '').trim();
    if (envPass.length > 0) {
      res.status(403).json({
        error: 'A senha de administrador já está definida nas variáveis do servidor.',
      });
      return;
    }
    if (process.env.NODE_ENV === 'production') {
      res.status(403).json({
        error: 'Defina ADMIN_PASSCODE nas variáveis de ambiente do servidor para habilitar o acesso administrativo em produção.',
      });
      return;
    }

    const state = readAdminState();
    if (state.claimedHash) {
      res.status(409).json({
        error: 'O acesso administrativo já foi configurado. Use a tela de login.',
      });
      return;
    }

    const rawUsername = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
    const rawPassword = typeof req.body?.password === 'string' ? req.body.password : '';

    if (rawUsername.length < 2 || rawUsername.length > 40) {
      res.status(400).json({ error: 'Usuário admin deve ter entre 2 e 40 caracteres.' });
      return;
    }
    if (rawPassword.length < 8 || rawPassword.length > 100) {
      res.status(400).json({ error: 'A senha de administrador deve ter pelo menos 8 caracteres.' });
      return;
    }

    const nextState: PersistedAdminState = {
      ...state,
      claimedUsername: rawUsername,
      claimedHash: hashPassword(rawPassword),
    };
    writeAdminState(nextState);

    const session = signSessionToken(rawUsername);
    res.json({
      token: session.token,
      username: rawUsername,
      expiresAt: session.expiresAt,
    });
  });

  app.post('/api/admin/login', adminLoginLimiter, (req: Request, res: Response) => {
    const rawUsername = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
    const rawPassword = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!rawUsername || !rawPassword) {
      res.status(400).json({ error: 'Informe usuário e senha.' });
      return;
    }

    const envPass = (process.env.ADMIN_PASSCODE || '').trim();
    const envUser = (process.env.ADMIN_USERNAME || '').trim() || 'admin';
    const state = readAdminState();

    const matchesAdminUsername = (input: string, expected: string) => {
      const a = input.toLowerCase();
      const b = expected.toLowerCase();
      return a === b || (b === 'admin' && a === 'admin@admin');
    };

    if (envPass.length > 0) {
      if (
        !matchesAdminUsername(rawUsername, envUser) ||
        !verifyEnvPasscode(rawPassword, envPass)
      ) {
        res.status(401).json({ error: 'Usuário ou senha de administrador inválidos.' });
        return;
      }
      const session = signSessionToken(rawUsername);
      res.json({
        token: session.token,
        username: rawUsername,
        expiresAt: session.expiresAt,
      });
      return;
    }

    if (!state.claimedHash || !state.claimedUsername) {
      res.status(412).json({
        error: 'Acesso administrativo ainda não inicializado. Configure a primeira senha.',
      });
      return;
    }

    if (
      !matchesAdminUsername(rawUsername, state.claimedUsername) ||
      !verifyScryptHash(rawPassword, state.claimedHash)
    ) {
      res.status(401).json({ error: 'Usuário ou senha de administrador inválidos.' });
      return;
    }

    const session = signSessionToken(rawUsername);
    res.json({
      token: session.token,
      username: rawUsername,
      expiresAt: session.expiresAt,
    });
  });

  app.put('/api/admin/config', requireAdminBearer, (req: Request, res: Response) => {
    const body = req.body || {};
    const state = readAdminState();

    const cleanStr = (val: unknown, fallback: string, max: number) =>
      typeof val === 'string' ? val.trim().slice(0, max) : fallback;

    const nextConfig: AppGlobalConfig = {
      appName: cleanStr(body.appName, state.config.appName, 40) || 'AURA FUT',
      heroEyebrow: cleanStr(body.heroEyebrow, state.config.heroEyebrow, 80),
      heroHeadline:
        cleanStr(body.heroHeadline, state.config.heroHeadline, 140) ||
        DEFAULT_CONFIG.heroHeadline,
      heroSubtitle: cleanStr(body.heroSubtitle, state.config.heroSubtitle, 300),
      announcementBanner: cleanStr(
        body.announcementBanner,
        state.config.announcementBanner,
        240
      ),
      allowNewRegistrations:
        typeof body.allowNewRegistrations === 'boolean'
          ? body.allowNewRegistrations
          : state.config.allowNewRegistrations,
      defaultMaxTeams: [4, 6, 8, 12, 16, 20, 24, 32, 35, 36, 40, 48, 64].includes(Number(body.defaultMaxTeams))
        ? Number(body.defaultMaxTeams)
        : state.config.defaultMaxTeams,
      championshipCreationFeeCents: 0,
      championshipPixKey: '',
      championshipOrganizerDisclaimer:
        cleanStr(
          body.championshipOrganizerDisclaimer,
          state.config.championshipOrganizerDisclaimer,
          400
        ) || DEFAULT_CONFIG.championshipOrganizerDisclaimer,
    };

    writeAdminState({ ...state, config: nextConfig });
    res.json({ config: nextConfig });
  });

  app.post('/api/admin/reset-config', requireAdminBearer, (_req: Request, res: Response) => {
    const state = readAdminState();
    writeAdminState({ ...state, config: { ...DEFAULT_CONFIG } });
    res.json({ config: { ...DEFAULT_CONFIG } });
  });

  app.post('/api/audit-logs', writeApiLimiter, async (req: Request, res: Response) => {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Sessão ausente.' });
      return;
    }
    const bearerToken = authHeader.slice(7).trim();

    let actorUid = '';
    let actorFallbackName = '';

    // Allow either a valid admin session bearer OR a verified root admin Firebase ID token
    const adminSession = verifySessionToken(bearerToken);
    if (adminSession) {
      actorUid = `admin:${adminSession.username}`;
      actorFallbackName = adminSession.username;
    } else {
      const verifiedUser = await verifyFirebaseBearer(req);
      const email = (verifiedUser?.email || '').trim().toLowerCase();
      const isVerifiedRoot =
        Boolean(verifiedUser?.localId) &&
        Boolean(verifiedUser?.emailVerified) &&
        (email === '7caiquess@gmail.com' || email === 'aurafutpro@gmail.com');
      if (!verifiedUser || !isVerifiedRoot) {
        res.status(403).json({ error: 'Apenas administradores verificados podem registrar logs de auditoria.' });
        return;
      }
      actorUid = verifiedUser.localId;
      actorFallbackName = verifiedUser.displayName || verifiedUser.email || verifiedUser.localId;
    }

    try {
      const body = req.body || {};
      const clean = (v: unknown, max: number) =>
        typeof v === 'string' ? v.trim().slice(0, max) : '';

      const action: ServerAuditLogEntry['action'] =
        body.action === 'update_match_score' ? 'update_match_score' : 'reset_championship_schedule';

      const entry: ServerAuditLogEntry = {
        id: clean(body.id, 64) || `log_${crypto.randomBytes(8).toString('hex')}`,
        action,
        championshipId: clean(body.championshipId, 128) || 'unknown',
        championshipName: clean(body.championshipName, 80) || 'Campeonato',
        actorUid,
        actorName: clean(body.actorName, 80) || actorFallbackName,
        ...(action === 'update_match_score'
          ? {
              matchId: clean(body.matchId, 128) || undefined,
              previousScore: clean(body.previousScore, 40) || undefined,
              newScore: clean(body.newScore, 40) || undefined,
              woAbsentTeamId: clean(body.woAbsentTeamId, 128) || undefined,
            }
          : {
              previousFormat: body.previousFormat === 'knockout' ? 'knockout' : 'league',
              newFormat: body.newFormat === 'knockout' ? 'knockout' : 'league',
              deletedMatchesCount: Math.max(0, Math.min(2500, Number(body.deletedMatchesCount) || 0)),
            }),
        reason: clean(body.reason, 200),
        brasiliaTimestamp:
          clean(body.brasiliaTimestamp, 40) ||
          new Intl.DateTimeFormat('pt-BR', {
            timeZone: 'America/Sao_Paulo',
            day: '2-digit',
            month: '2-digit',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
          }).format(new Date()),
        createdAtIso: new Date().toISOString(),
      };

      appendAuditLog(entry);
      res.json({ ok: true, entry });
    } catch {
      res.status(500).json({ error: 'Falha ao gravar log de auditoria.' });
    }
  });

  app.get('/api/admin/audit-logs', requireAdminBearer, (_req: Request, res: Response) => {
    const logs = readAuditLogs();
    res.json({ logs });
  });

  async function isAuthorizedAdminOrRoot(req: Request): Promise<boolean> {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) return false;
    const bearerToken = authHeader.slice(7).trim();
    if (verifySessionToken(bearerToken)) return true;

    const verifiedUser = await verifyFirebaseBearer(req);
    const email = (verifiedUser?.email || '').trim().toLowerCase();
    return Boolean(
      verifiedUser?.localId &&
        verifiedUser?.emailVerified &&
        (email === '7caiquess@gmail.com' || email === 'aurafutpro@gmail.com')
    );
  }

  app.get('/api/admin/discord/updates-status', async (req: Request, res: Response) => {
    const authorized = await isAuthorizedAdminOrRoot(req);
    if (!authorized) {
      res.status(403).json({ error: 'Apenas administradores podem consultar o envio ao Discord.' });
      return;
    }
    const configured = Boolean(getValidatedDiscordWebhookUrl());
    const syncState = readDiscordSyncState();
    const validIds = new Set(APP_UPDATES_LOG.map((e) => e.id));
    const sentIds = syncState.sentIds.filter((id) => validIds.has(id));
    const pendingCount = APP_UPDATES_LOG.filter((e) => !sentIds.includes(e.id)).length;
    res.json({
      configured,
      totalCount: APP_UPDATES_LOG.length,
      sentIds,
      pendingCount,
      lastSentAtIso: syncState.lastSentAtIso,
    });
  });

  app.post('/api/admin/discord/send-updates', writeApiLimiter, async (req: Request, res: Response) => {
    const authorized = await isAuthorizedAdminOrRoot(req);
    if (!authorized) {
      res.status(403).json({ error: 'Apenas administradores podem publicar o Log no Discord.' });
      return;
    }

    const webhookUrl = getValidatedDiscordWebhookUrl();
    if (!webhookUrl) {
      res.status(400).json({
        error:
          'DISCORD_WEBHOOK_URL não configurada ou inválida nos segredos do servidor.',
      });
      return;
    }

    const body = req.body || {};
    const mode = body.mode === 'all' ? 'all' : body.mode === 'single' ? 'single' : 'pending';
    const targetId = typeof body.entryId === 'string' ? body.entryId.trim().slice(0, 120) : '';

    const syncState = readDiscordSyncState();
    const alreadySent = new Set(syncState.sentIds);

    // Order entries oldest -> newest so the Discord channel reads top-to-bottom naturally
    const indexedEntries = APP_UPDATES_LOG.map((entry, idx) => ({
      entry,
      numberLabel: String(APP_UPDATES_LOG.length - idx).padStart(2, '0'),
      isLatest: idx === 0,
    }));

    let queue = indexedEntries;
    if (mode === 'single') {
      const found = indexedEntries.find((item) => item.entry.id === targetId);
      if (!found) {
        res.status(404).json({ error: 'Registro de atualização não encontrado.' });
        return;
      }
      queue = [found];
    } else if (mode === 'pending') {
      queue = indexedEntries.filter((item) => !alreadySent.has(item.entry.id)).reverse();
    } else {
      queue = [...indexedEntries].reverse();
    }

    if (queue.length === 0) {
      res.json({
        ok: true,
        sentCount: 0,
        sentIds: Array.from(alreadySent),
        pendingCount: 0,
        lastSentAtIso: syncState.lastSentAtIso,
      });
      return;
    }

    const result = await sendLogEntriesToDiscord(webhookUrl, queue);
    const nextSentSet = new Set(syncState.sentIds);
    for (const id of result.sentIds) nextSentSet.add(id);
    const nextLastSent =
      result.sentIds.length > 0 ? new Date().toISOString() : syncState.lastSentAtIso;

    if (result.sentIds.length > 0) {
      writeDiscordSyncState({
        sentIds: Array.from(nextSentSet),
        lastSentAtIso: nextLastSent,
      });
    }

    const validIds = new Set(APP_UPDATES_LOG.map((e) => e.id));
    const finalSentIds = Array.from(nextSentSet).filter((id) => validIds.has(id));
    const pendingCount = APP_UPDATES_LOG.filter((e) => !finalSentIds.includes(e.id)).length;

    if (result.failedCount > 0 && result.sentIds.length === 0) {
      res.status(502).json({
        error: result.errorMessage || 'Não foi possível enviar para o Discord.',
        sentCount: 0,
        sentIds: finalSentIds,
        pendingCount,
        lastSentAtIso: nextLastSent,
      });
      return;
    }

    res.json({
      ok: result.failedCount === 0,
      sentCount: result.sentIds.length,
      sentIds: finalSentIds,
      pendingCount,
      lastSentAtIso: nextLastSent,
      warning: result.errorMessage,
    });
  });

  // Optional opt-in auto-sync of unsent AURA Log entries on server boot
  if (process.env.DISCORD_AUTO_SYNC_UPDATES === 'true') {
    const bootWebhook = getValidatedDiscordWebhookUrl();
    if (bootWebhook) {
      const syncState = readDiscordSyncState();
      const alreadySent = new Set(syncState.sentIds);
      const pending = APP_UPDATES_LOG.map((entry, idx) => ({
        entry,
        numberLabel: String(APP_UPDATES_LOG.length - idx).padStart(2, '0'),
        isLatest: idx === 0,
      }))
        .filter((item) => !alreadySent.has(item.entry.id))
        .reverse();

      if (pending.length > 0) {
        void sendLogEntriesToDiscord(bootWebhook, pending).then((res) => {
          if (res.sentIds.length > 0) {
            writeDiscordSyncState({
              sentIds: [...syncState.sentIds, ...res.sentIds],
              lastSentAtIso: new Date().toISOString(),
            });
          }
        });
      }
    }
  }

  app.get('/api/payments/my-passes', async (req: Request, res: Response) => {
    const verifiedUser = await verifyFirebaseBearer(req);
    if (!verifiedUser) {
      res.status(401).json({ error: 'Sessão Firebase inválida ou ausente.' });
      return;
    }
    const state = readAdminState();
    const userPasses = readPaymentPasses().filter((p) => p.uid === verifiedUser.localId);
    const activePasses = userPasses.filter(
      (p) => p.status === 'paid' && p.creditsUsed < p.creditsTotal
    );
    const totalRemainingCredits = activePasses.reduce(
      (sum, p) => sum + Math.max(0, p.creditsTotal - p.creditsUsed),
      0
    );
    res.json({
      passes: activePasses,
      allPasses: userPasses,
      totalRemainingCredits,
      feeCents: state.config.championshipCreationFeeCents,
      pixKey: state.config.championshipPixKey,
      disclaimer: state.config.championshipOrganizerDisclaimer,
    });
  });

  app.post('/api/payments/championship-pass', requireAdminBearer, (req: Request, res: Response) => {
    const body = req.body || {};
    const targetUid = typeof body.uid === 'string' ? body.uid.trim().slice(0, 128) : '';
    if (!targetUid) {
      res.status(400).json({ error: 'Informe o UID do organizador autorizado.' });
      return;
    }
    if (body.responsibilityAccepted !== true) {
      res.status(400).json({
        error:
          'É obrigatório aceitar os termos de utilização antes de habilitar o ciclo de campeonatos.',
      });
      return;
    }

    const pass: ServerPaymentPass = {
      id: `pass_${crypto.randomBytes(8).toString('hex')}`,
      uid: targetUid,
      amountCents: 0,
      method: 'pix',
      receiptCode: `AURA-${crypto.randomBytes(2).toString('hex').toUpperCase()}-${crypto
        .randomBytes(2)
        .toString('hex')
        .toUpperCase()}`,
      status: 'paid',
      creditsTotal: 2,
      creditsUsed: 0,
      usedForChampIds: [],
      usedForChampId: null,
      paidAtIso: new Date().toISOString(),
    };

    const existing = readPaymentPasses();
    writePaymentPasses([pass, ...existing]);
    res.json({ pass });
  });

  app.post('/api/payments/championship-pass/consume', async (req: Request, res: Response) => {
    const verifiedUser = await verifyFirebaseBearer(req);
    if (!verifiedUser) {
      res.status(401).json({ error: 'Sessão Firebase inválida ou ausente.' });
      return;
    }

    const passId = typeof req.body?.passId === 'string' ? req.body.passId.trim() : '';
    const championshipId =
      typeof req.body?.championshipId === 'string'
        ? req.body.championshipId.trim().slice(0, 128)
        : '';

    if (!passId || !championshipId) {
      res.status(400).json({ error: 'Informe passId e championshipId válidos.' });
      return;
    }

    const passes = readPaymentPasses();
    const idx = passes.findIndex((p) => p.id === passId && p.uid === verifiedUser.localId);
    if (idx === -1) {
      res.status(404).json({ error: 'Assinatura não encontrada para este usuário.' });
      return;
    }

    const current = passes[idx];
    if (current.usedForChampIds.includes(championshipId)) {
      res.json({
        ok: true,
        pass: current,
        remainingCredits: Math.max(0, current.creditsTotal - current.creditsUsed),
      });
      return;
    }

    if (current.status === 'consumed' || current.creditsUsed >= current.creditsTotal) {
      res.status(409).json({
        error: `Esta assinatura já utilizou os ${current.creditsTotal} campeonatos disponíveis.`,
      });
      return;
    }

    const nextCreditsUsed = current.creditsUsed + 1;
    const nextUsedIds = [...current.usedForChampIds, championshipId];
    const isExhausted = nextCreditsUsed >= current.creditsTotal;

    const updated: ServerPaymentPass = {
      ...current,
      creditsUsed: nextCreditsUsed,
      usedForChampIds: nextUsedIds,
      usedForChampId: championshipId,
      status: isExhausted ? 'consumed' : 'paid',
      consumedAtIso: isExhausted ? new Date().toISOString() : current.consumedAtIso,
    };
    passes[idx] = updated;
    writePaymentPasses(passes);
    res.json({
      ok: true,
      pass: updated,
      remainingCredits: Math.max(0, updated.creditsTotal - updated.creditsUsed),
    });
  });

  app.get('/api/admin/payment-passes', requireAdminBearer, (_req: Request, res: Response) => {
    res.json({ passes: readPaymentPasses().slice(0, 200) });
  });

  // AURA Championship Management is globally restricted strictly to administrators
  app.get('/api/aura/status', (_req: Request, res: Response) => {
    res.json({
      restrictedToAdmins: true,
      envConfigured: false,
      claimed: true,
      needsFirstRunSetup: false,
    });
  });

  app.get('/api/aura/me', async (req: Request, res: Response) => {
    const verifiedUser = await verifyFirebaseBearer(req);
    if (!verifiedUser) {
      res.status(401).json({ error: 'Sessão Firebase inválida ou ausente.' });
      return;
    }
    const normalizedEmail = (verifiedUser.email || '').trim().toLowerCase();
    const isRoot =
      verifiedUser.emailVerified &&
      (normalizedEmail === '7caiquess@gmail.com' ||
        normalizedEmail === 'aurafutpro@gmail.com');
    res.json({ authorized: Boolean(isRoot) });
  });

  app.post('/api/aura/claim', requireAdminBearer, (_req: Request, res: Response) => {
    res.status(403).json({
      error: 'O acesso AURA é exclusivo para administradores.',
    });
  });

  app.post('/api/aura/unlock', requireAdminBearer, (_req: Request, res: Response) => {
    res.status(403).json({
      error: 'O acesso AURA é exclusivo para administradores.',
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`AURA FUT server listening on port ${PORT}`);
  });
}

startServer();
