import { useCallback, useEffect, useState } from 'react';

export type ThemeMode = 'black' | 'light' | 'newyear2027';

function isThemeMode(value: unknown): value is ThemeMode {
  return value === 'black' || value === 'light' || value === 'newyear2027';
}

export interface ThemeOrigin {
  x: number;
  y: number;
}

const THEME_STORAGE_KEY = 'aurafut_theme';
const TRANSITION_CLASS = 'theme-transitioning';
const IRIS_DURATION_MS = 920;
const FALLBACK_DURATION_MS = 650;

let transitionTimer: number | null = null;
let shockwaveEl: HTMLDivElement | null = null;
let shockwaveTimer: number | null = null;
let activeViewTransition: { skipTransition?: () => void; finished: Promise<void> } | null = null;

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function getInitialTheme(): ThemeMode {
  if (typeof window === 'undefined') return 'black';
  const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
  return isThemeMode(saved) ? saved : 'black';
}

function writeThemeAttributes(mode: ThemeMode) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.dataset.theme = mode;
  if (mode === 'light') {
    root.classList.remove('dark');
  } else {
    root.classList.add('dark');
  }

  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute(
      'content',
      mode === 'light' ? '#F4F5F7' : mode === 'newyear2027' ? '#050507' : '#000000'
    );
  }
}

function spawnShockwaveRing(x: number, y: number, maxRadius: number, targetMode: ThemeMode) {
  if (typeof document === 'undefined') return;
  if (shockwaveTimer !== null) {
    window.clearTimeout(shockwaveTimer);
    shockwaveTimer = null;
  }
  if (shockwaveEl && shockwaveEl.parentNode) {
    shockwaveEl.parentNode.removeChild(shockwaveEl);
    shockwaveEl = null;
  }

  const ring = document.createElement('div');
  ring.setAttribute('aria-hidden', 'true');
  ring.className = 'aurafut-theme-shockwave';
  ring.dataset.target = targetMode;
  const diameter = Math.ceil(maxRadius * 2);
  ring.style.width = `${diameter}px`;
  ring.style.height = `${diameter}px`;
  ring.style.left = `${x - maxRadius}px`;
  ring.style.top = `${y - maxRadius}px`;

  document.body.appendChild(ring);
  shockwaveEl = ring;

  // Trigger GPU transform immediately on the next animation frame
  ring.animate(
    [
      { transform: 'scale(0.01)', opacity: 0.92 },
      { transform: 'scale(0.45)', opacity: 0.65, offset: 0.45 },
      { transform: 'scale(1.06)', opacity: 0 },
    ],
    {
      duration: IRIS_DURATION_MS,
      easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
      fill: 'forwards',
    }
  );

  shockwaveTimer = window.setTimeout(() => {
    if (ring.parentNode) {
      ring.parentNode.removeChild(ring);
    }
    if (shockwaveEl === ring) {
      shockwaveEl = null;
    }
    shockwaveTimer = null;
  }, IRIS_DURATION_MS + 40);
}

function applyThemeWithIris(mode: ThemeMode, origin?: ThemeOrigin) {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;
  const root = document.documentElement;

  if (prefersReducedMotion()) {
    writeThemeAttributes(mode);
    return;
  }

  const vw = window.innerWidth || 1280;
  const vh = window.innerHeight || 720;
  const x = typeof origin?.x === 'number' ? origin.x : vw - 60;
  const y = typeof origin?.y === 'number' ? origin.y : 26;
  const maxRadius = Math.hypot(Math.max(x, vw - x), Math.max(y, vh - y));

  root.style.setProperty('--iris-x', `${x}px`);
  root.style.setProperty('--iris-y', `${y}px`);
  root.style.setProperty('--iris-r', `${Math.ceil(maxRadius)}px`);

  const docWithVT = document as Document & {
    startViewTransition?: (cb: () => void) => {
      skipTransition?: () => void;
      ready?: Promise<void>;
      finished: Promise<void>;
    };
  };

  if (typeof docWithVT.startViewTransition === 'function') {
    if (activeViewTransition?.skipTransition) {
      try {
        activeViewTransition.skipTransition();
      } catch {
        // Ignore already-finished transition
      }
    }

    root.classList.add('theme-iris-active');
    const transition = docWithVT.startViewTransition(() => {
      writeThemeAttributes(mode);
    });
    activeViewTransition = transition;

    // Launch GPU circle clip-path + gold shockwave immediately on ready (frame 0)
    const runReveal = () => {
      spawnShockwaveRing(x, y, maxRadius, mode);
      try {
        root.animate(
          {
            clipPath: [
              `circle(0px at ${x}px ${y}px)`,
              `circle(${Math.ceil(maxRadius)}px at ${x}px ${y}px)`,
            ],
          },
          {
            duration: IRIS_DURATION_MS,
            easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
            pseudoElement: '::view-transition-new(root)',
          }
        );
      } catch {
        // CSS fallback animation will still apply if pseudoElement animation is unsupported
      }
    };

    if (transition.ready) {
      transition.ready.then(runReveal).catch(() => {});
    } else {
      runReveal();
    }

    transition.finished
      .catch(() => {})
      .finally(() => {
        if (activeViewTransition === transition) {
          activeViewTransition = null;
          root.classList.remove('theme-iris-active');
        }
      });
    return;
  }

  // Zero-delay fallback: shockwave ring + smooth color cross-fade
  spawnShockwaveRing(x, y, maxRadius, mode);
  root.classList.add(TRANSITION_CLASS);
  if (transitionTimer !== null) {
    window.clearTimeout(transitionTimer);
  }
  transitionTimer = window.setTimeout(() => {
    root.classList.remove(TRANSITION_CLASS);
    transitionTimer = null;
  }, FALLBACK_DURATION_MS);
  writeThemeAttributes(mode);
}

export function useTheme() {
  const [theme, setThemeState] = useState<ThemeMode>(() => {
    if (typeof document !== 'undefined') {
      const current = document.documentElement.dataset.theme;
      if (isThemeMode(current)) return current;
    }
    return getInitialTheme();
  });

  useEffect(() => {
    writeThemeAttributes(theme);
  }, []);

  const setTheme = useCallback((nextMode: ThemeMode, origin?: ThemeOrigin) => {
    const current =
      typeof document !== 'undefined' && isThemeMode(document.documentElement.dataset.theme)
        ? document.documentElement.dataset.theme
        : getInitialTheme();
    if (current === nextMode) return;

    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, nextMode);
    } catch {
      // Ignore storage quota / privacy mode errors
    }
    applyThemeWithIris(nextMode, origin);
    setThemeState(nextMode);
    window.dispatchEvent(new CustomEvent('aurafut-theme-change', { detail: nextMode }));
  }, []);

  const toggleTheme = useCallback(
    (origin?: ThemeOrigin) => {
      const next: ThemeMode =
        theme === 'light' ? 'black' : theme === 'black' ? 'newyear2027' : 'light';
      setTheme(next, origin);
    },
    [setTheme, theme]
  );

  useEffect(() => {
    const syncHandler = (e: Event) => {
      const detail = (e as CustomEvent<ThemeMode>).detail;
      if (isThemeMode(detail)) {
        setThemeState((prev) => (prev === detail ? prev : detail));
      }
    };
    const storageHandler = (e: StorageEvent) => {
      if (e.key === THEME_STORAGE_KEY && isThemeMode(e.newValue)) {
        const nextMode = e.newValue;
        setThemeState((prev) => (prev === nextMode ? prev : nextMode));
        applyThemeWithIris(nextMode);
      }
    };
    window.addEventListener('aurafut-theme-change', syncHandler);
    window.addEventListener('storage', storageHandler);
    return () => {
      window.removeEventListener('aurafut-theme-change', syncHandler);
      window.removeEventListener('storage', storageHandler);
    };
  }, []);

  return { theme, setTheme, toggleTheme };
}
