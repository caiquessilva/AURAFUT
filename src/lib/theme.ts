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
const WAVE_DURATION_MS = 980;
const FALLBACK_DURATION_MS = 680;
const WAVE_EASING = 'cubic-bezier(0.32, 0.02, 0.2, 1)';

let transitionTimer: number | null = null;
let waveEl: HTMLDivElement | null = null;
let waveTimer: number | null = null;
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

function cleanupWaveRibbon() {
  if (waveTimer !== null) {
    window.clearTimeout(waveTimer);
    waveTimer = null;
  }
  if (waveEl && waveEl.parentNode) {
    waveEl.parentNode.removeChild(waveEl);
    waveEl = null;
  }
}

function spawnWaveRibbon(
  direction: 'down' | 'up',
  targetMode: ThemeMode,
  animateDirectly: boolean
) {
  if (typeof document === 'undefined') return;
  cleanupWaveRibbon();

  const isLight = targetMode === 'light';
  const isNewYear = targetMode === 'newyear2027';

  // Frosted sapphire / ice-blue mist crest for dark <-> light transitions,
  // with a subtle warm champagne-gold crest when switching into New Year 2027.
  const cTop = isNewYear ? 'rgba(253, 230, 138, 0.08)' : isLight ? 'rgba(186, 230, 253, 0.06)' : 'rgba(96, 165, 250, 0.04)';
  const cMid = isNewYear ? 'rgba(245, 183, 0, 0.44)' : isLight ? 'rgba(59, 130, 246, 0.58)' : 'rgba(37, 99, 235, 0.54)';
  const cDeep = isNewYear ? 'rgba(180, 130, 10, 0.3)' : isLight ? 'rgba(30, 64, 175, 0.44)' : 'rgba(15, 23, 42, 0.48)';
  const cEdge = isNewYear ? 'rgba(254, 243, 199, 0.78)' : 'rgba(224, 242, 254, 0.76)';

  const wavePath =
    direction === 'down'
      ? 'M0,138 C180,174 340,116 560,148 C760,176 940,114 1140,138 C1280,152 1380,140 1440,132'
      : 'M0,142 C180,106 340,164 560,132 C760,104 940,166 1140,142 C1280,128 1380,140 1440,148';

  const bandPath =
    direction === 'down'
      ? `${wavePath} L1440,206 C1320,224 1180,192 1020,202 C820,216 640,182 440,208 C240,232 120,198 0,210 Z`
      : `${wavePath} L1440,74 C1320,56 1180,88 1020,78 C820,64 640,98 440,72 C240,48 120,82 0,70 Z`;

  const gradId = `auraWaveGrad_${direction}_${targetMode}`;
  const svgNS = 'http://www.w3.org/2000/svg';

  const container = document.createElement('div');
  container.setAttribute('aria-hidden', 'true');
  container.className = 'aurafut-theme-wave-ribbon';

  const svg = document.createElementNS(svgNS, 'svg');
  svg.setAttribute('viewBox', '0 0 1440 280');
  svg.setAttribute('preserveAspectRatio', 'none');

  const defs = document.createElementNS(svgNS, 'defs');
  const grad = document.createElementNS(svgNS, 'linearGradient');
  grad.setAttribute('id', gradId);
  grad.setAttribute('x1', '0');
  grad.setAttribute('y1', direction === 'down' ? '0' : '1');
  grad.setAttribute('x2', '0');
  grad.setAttribute('y2', direction === 'down' ? '1' : '0');

  const stops: Array<[string, string, string]> = [
    ['0%', cTop, '0'],
    ['32%', cMid, '0.82'],
    ['62%', cDeep, '0.7'],
    ['100%', cTop, '0'],
  ];
  for (const [offset, color, opacity] of stops) {
    const stop = document.createElementNS(svgNS, 'stop');
    stop.setAttribute('offset', offset);
    stop.setAttribute('stop-color', color);
    stop.setAttribute('stop-opacity', opacity);
    grad.appendChild(stop);
  }
  defs.appendChild(grad);
  svg.appendChild(defs);

  const glowBand = document.createElementNS(svgNS, 'path');
  glowBand.setAttribute('d', bandPath);
  glowBand.setAttribute('fill', `url(#${gradId})`);
  glowBand.setAttribute('class', 'aurafut-theme-wave-glow');
  svg.appendChild(glowBand);

  const coreBand = document.createElementNS(svgNS, 'path');
  coreBand.setAttribute('d', bandPath);
  coreBand.setAttribute('fill', `url(#${gradId})`);
  coreBand.setAttribute('opacity', '0.9');
  svg.appendChild(coreBand);

  const crestLine = document.createElementNS(svgNS, 'path');
  crestLine.setAttribute('d', wavePath);
  crestLine.setAttribute('fill', 'none');
  crestLine.setAttribute('stroke', cEdge);
  crestLine.setAttribute('stroke-width', '2.5');
  crestLine.setAttribute('opacity', '0.82');
  svg.appendChild(crestLine);

  container.appendChild(svg);
  document.body.appendChild(container);
  waveEl = container;

  if (animateDirectly) {
    const startY = direction === 'down' ? '-82vh' : '82vh';
    const midY = direction === 'down' ? '-2vh' : '2vh';
    const endY = direction === 'down' ? '78vh' : '-78vh';

    container.animate(
      [
        { transform: `translate3d(-3vw, ${startY}, 0)`, opacity: 0.25 },
        { transform: `translate3d(2vw, ${midY}, 0)`, opacity: 0.98, offset: 0.5 },
        { transform: `translate3d(-2vw, ${endY}, 0)`, opacity: 0.1 },
      ],
      {
        duration: WAVE_DURATION_MS,
        easing: WAVE_EASING,
        fill: 'forwards',
      }
    );

    waveTimer = window.setTimeout(() => {
      cleanupWaveRibbon();
    }, WAVE_DURATION_MS + 60);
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

    cleanupWaveRibbon();
    clearWaveClasses(root);
    root.classList.add(
      'theme-wave-active',
      direction === 'down' ? 'theme-wave-down' : 'theme-wave-up'
    );

    const transition = docWithVT.startViewTransition(() => {
      writeThemeAttributes(mode);
      spawnWaveRibbon(direction, mode, false);
    });
    activeViewTransition = transition;

    transition.finished
      .catch(() => {})
      .finally(() => {
        if (activeViewTransition === transition) {
          activeViewTransition = null;
          clearWaveClasses(root);
          cleanupWaveRibbon();
        }
      });
    return;
  }

  // Zero-delay fallback for browsers without View Transitions API
  spawnWaveRibbon(direction, mode, true);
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
