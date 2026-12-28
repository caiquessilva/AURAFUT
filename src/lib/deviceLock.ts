/**
 * Device-bound anti-multi-account lock helpers for the 1-hour Rachão free trial.
 * Stores strictly a one-way SHA-256 hardware/browser signature hash (zero PII).
 */

const LOCAL_KEY = 'aura_fut_rachao_device_lock_v1';
const COOKIE_NAME = 'af_rlk_v1';
const IDB_NAME = 'aura_fut_locks';
const IDB_STORE = 'kv';
const IDB_KEY = 'rachao_trial_lock';

export interface LocalDeviceTrialRecord {
  deviceHash: string;
  uid: string;
  startedAtMs: number;
}

function bufferToHex(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i].toString(16).padStart(2, '0');
  }
  return out;
}

/** Fallback deterministic 64-char hex hash if Web Crypto is unavailable */
function fallbackHash64(input: string): string {
  const seeds = [0x811c9dc5, 0x9e3779b1, 0x85ebca6b, 0xc2b2ae35, 0x27d4eb2f, 0x165667b1, 0xd3a2646c, 0xfd7046c5];
  return seeds
    .map((seed) => {
      let h = seed >>> 0;
      for (let i = 0; i < input.length; i++) {
        h ^= input.charCodeAt(i);
        h = Math.imul(h, 0x01000193) >>> 0;
      }
      return h.toString(16).padStart(8, '0');
    })
    .join('')
    .toLowerCase();
}

function getWebGlSignature(): string {
  try {
    const canvas = document.createElement('canvas');
    const gl =
      canvas.getContext('webgl') ||
      (canvas.getContext('experimental-webgl') as WebGLRenderingContext | null);
    if (!gl) return 'no-webgl';
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    if (!ext) return String(gl.getParameter(gl.RENDERER) || 'webgl');
    const vendor = gl.getParameter(ext.UNMASKED_VENDOR_WEBGL) || '';
    const renderer = gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '';
    return `${vendor}|${renderer}`;
  } catch {
    return 'webgl-err';
  }
}

function getCanvasSignature(): string {
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 180;
    canvas.height = 40;
    const ctx = canvas.getContext('2d');
    if (!ctx) return 'no-2d';
    ctx.textBaseline = 'top';
    ctx.font = '14px sans-serif';
    ctx.fillStyle = '#f5b700';
    ctx.fillRect(2, 2, 120, 20);
    ctx.fillStyle = '#0b0e14';
    ctx.fillText('AuraFut:Rachao:27', 6, 6);
    const data = canvas.toDataURL();
    return data.slice(-64);
  } catch {
    return 'canvas-err';
  }
}

/**
 * Generates a stable, anonymous 64-char SHA-256 hex signature for the current device/browser.
 * Does NOT change when the user switches Google accounts or clears cookies.
 */
export async function computeDeviceHash(): Promise<string> {
  if (typeof window === 'undefined') return fallbackHash64('ssr-default');

  const nav = window.navigator;
  const scr = window.screen;
  const tz = (() => {
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone || '';
    } catch {
      return '';
    }
  })();

  const maxDim = Math.max(scr?.width || 0, scr?.height || 0);
  const minDim = Math.min(scr?.width || 0, scr?.height || 0);

  const rawParts = [
    'aurafut-rachao-v2',
    `${minDim}x${maxDim}`,
    String(scr?.colorDepth || 0),
    String(window.devicePixelRatio || 1),
    tz,
    nav.language || '',
    (nav.languages || []).slice(0, 3).join(','),
    String(nav.hardwareConcurrency || 0),
    String((nav as Navigator & { deviceMemory?: number }).deviceMemory || 0),
    String(nav.maxTouchPoints || 0),
    nav.platform || '',
    getWebGlSignature(),
    getCanvasSignature(),
  ];

  const payload = rawParts.join('||');
  try {
    if (window.crypto && window.crypto.subtle) {
      const encoded = new TextEncoder().encode(payload);
      const digest = await window.crypto.subtle.digest('SHA-256', encoded);
      return bufferToHex(digest);
    }
  } catch {
    // Fallback below
  }
  return fallbackHash64(payload);
}

function readCookieLock(): LocalDeviceTrialRecord | null {
  try {
    const match = document.cookie
      .split(';')
      .map((c) => c.trim())
      .find((c) => c.startsWith(`${COOKIE_NAME}=`));
    if (!match) return null;
    const raw = decodeURIComponent(match.slice(COOKIE_NAME.length + 1));
    const parsed = JSON.parse(raw) as LocalDeviceTrialRecord;
    if (parsed && typeof parsed.deviceHash === 'string' && typeof parsed.startedAtMs === 'number') {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

function writeCookieLock(record: LocalDeviceTrialRecord) {
  try {
    const val = encodeURIComponent(JSON.stringify(record));
    // Persist for 5 years
    document.cookie = `${COOKIE_NAME}=${val}; max-age=157680000; path=/; SameSite=Lax`;
  } catch {
    // Ignore
  }
}

function openLockDb(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    try {
      if (typeof indexedDB === 'undefined') {
        resolve(null);
        return;
      }
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function readIdbLock(): Promise<LocalDeviceTrialRecord | null> {
  const db = await openLockDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const store = tx.objectStore(IDB_STORE);
      const req = store.get(IDB_KEY);
      req.onsuccess = () => {
        const val = req.result as LocalDeviceTrialRecord | undefined;
        resolve(
          val && typeof val.deviceHash === 'string' && typeof val.startedAtMs === 'number'
            ? val
            : null
        );
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function writeIdbLock(record: LocalDeviceTrialRecord): Promise<void> {
  const db = await openLockDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(record, IDB_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function readLocalDeviceTrialLock(): Promise<LocalDeviceTrialRecord | null> {
  try {
    const raw = localStorage.getItem(LOCAL_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as LocalDeviceTrialRecord;
      if (parsed && typeof parsed.deviceHash === 'string' && typeof parsed.startedAtMs === 'number') {
        return parsed;
      }
    }
  } catch {
    // Try fallbacks
  }
  const fromCookie = readCookieLock();
  if (fromCookie) return fromCookie;
  return readIdbLock();
}

export async function persistLocalDeviceTrialLock(record: LocalDeviceTrialRecord): Promise<void> {
  try {
    localStorage.setItem(LOCAL_KEY, JSON.stringify(record));
  } catch {
    // Ignore
  }
  writeCookieLock(record);
  await writeIdbLock(record);
}
