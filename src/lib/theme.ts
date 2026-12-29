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
const FALLBACK_DURATION_MS = 680;

let transitionTimer: number | null = null;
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

function clearWaveClasses(root: HTMLElement) {
  root.classList.remove('theme-wave-active', 'theme-wave-down', 'theme-wave-up');
}

function applyThemeWithIris(mode: ThemeMode, _origin?: ThemeOrigin) {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;
  const root = document.documentElement;

  if (prefersReducedMotion()) {
    writeThemeAttributes(mode);
    return;
  }

  // Dark -> Light pours down from the top (like sunrise/glass wave); Light -> Dark rises from the bottom.
  const direction: 'down' | 'up' = mode === 'light' ? 'down' : 'up';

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

    clearWaveClasses(root);
    root.classList.add(
      'theme-wave-active',
      direction === 'down' ? 'theme-wave-down' : 'theme-wave-up'
    );

    const transition = docWithVT.startViewTransition(() => {
      writeThemeAttributes(mode);
    });
    activeViewTransition = transition;

    transition.finished
      .catch(() => {})
      .finally(() => {
        if (activeViewTransition === transition) {
          activeViewTransition = null;
          clearWaveClasses(root);
        }
      });
    return;
  }

  // Zero-delay fallback for browsers without View Transitions API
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
