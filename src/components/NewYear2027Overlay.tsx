import { useEffect, useRef } from 'react';
import { Sparkles } from 'lucide-react';

interface SparkParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
}

const FIREWORK_COLORS = [
  '#FDE68A', // Champagne gold
  '#F5B700', // Electric gold
  '#FFFDF5', // Warm white
  '#FBBF24', // Soft amber gold
  '#10B981', // Subtle pitch emerald accent
];

export function NewYear2027Banner({ active }: { active: boolean }) {
  if (!active) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="sticky top-0 z-40 w-full pt-safe bg-gradient-to-r from-[#050507] via-[#1C1606] to-[#050507] border-b border-[#F5B700]/35 px-3 text-center select-none"
    >
      <p className="h-[30px] inline-flex items-center justify-center gap-1.5 text-[11px] sm:text-xs font-semibold tracking-wide text-[#FDE68A] leading-none whitespace-nowrap">
        <Sparkles className="w-3.5 h-3.5 text-[#F5B700] shrink-0" aria-hidden="true" />
        <span>Seja bem-vindo a 2027</span>
        <span className="text-[#F5B700]/55" aria-hidden="true">
          ·
        </span>
        <span className="text-[#F8FAFC]/85 font-medium tabular-nums">
          <span className="sm:hidden">31/12 → 01/01</span>
          <span className="hidden sm:inline">Feliz Ano Novo · 31/12/2026 → 01/01/2027</span>
        </span>
        <Sparkles className="w-3.5 h-3.5 text-[#F5B700] shrink-0" aria-hidden="true" />
      </p>
    </div>
  );
}

export function NewYear2027Fireworks({ active }: { active: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!active) return;
    if (typeof window === 'undefined') return;

    const prefersReduced =
      window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let width = window.innerWidth;
    let height = window.innerHeight;
    let lastTime = performance.now();
    let spawnCooldown = 450;
    const particles: SparkParticle[] = [];
    const maxParticles = width < 640 ? 110 : 180;

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener('resize', resize, { passive: true });

    const spawnBurst = () => {
      if (particles.length >= maxParticles) return;
      const cx = width * (0.14 + Math.random() * 0.72);
      const cy = height * (0.1 + Math.random() * 0.56);
      const baseColor =
        FIREWORK_COLORS[Math.floor(Math.random() * (FIREWORK_COLORS.length - 1))];
      const useAccent = Math.random() < 0.16;
      const count = width < 640 ? 18 + Math.floor(Math.random() * 8) : 24 + Math.floor(Math.random() * 12);
      const baseSpeed = width < 640 ? 28 + Math.random() * 24 : 38 + Math.random() * 34;

      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.18;
        const speed = baseSpeed * (0.55 + Math.random() * 0.65);
        particles.push({
          x: cx,
          y: cy,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          life: 0,
          maxLife: 1.5 + Math.random() * 1.1,
          color: useAccent && i % 4 === 0 ? '#10B981' : i % 3 === 0 ? '#FFFDF5' : baseColor,
          size: 1.1 + Math.random() * 1.2,
        });
      }
    };

    // Launch two soft welcoming bursts quickly when entering 2027 mode
    spawnBurst();
    const initialTimer = window.setTimeout(() => {
      if (!document.hidden) spawnBurst();
    }, 650);

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      if (!document.hidden) {
        ctx.clearRect(0, 0, width, height);

        spawnCooldown -= dt * 1000;
        if (spawnCooldown <= 0) {
          spawnBurst();
          spawnCooldown = 1450 + Math.random() * 1350;
        }

        for (let i = particles.length - 1; i >= 0; i--) {
          const p = particles[i];
          p.life += dt;
          if (p.life >= p.maxLife) {
            particles.splice(i, 1);
            continue;
          }

          const progress = p.life / p.maxLife;
          p.vx *= 0.985;
          p.vy = p.vy * 0.985 + 22 * dt; // delicate gravity arc
          const prevX = p.x;
          const prevY = p.y;
          p.x += p.vx * dt;
          p.y += p.vy * dt;

          // Whisper-soft opacity fade ("bem fraquinho")
          const alpha = Math.pow(1 - progress, 1.55) * 0.48;

          ctx.globalAlpha = alpha * 0.6;
          ctx.strokeStyle = p.color;
          ctx.lineWidth = p.size * 0.9;
          ctx.beginPath();
          ctx.moveTo(prevX, prevY);
          ctx.lineTo(p.x, p.y);
          ctx.stroke();

          ctx.globalAlpha = alpha;
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.clearTimeout(initialTimer);
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      ctx.clearRect(0, 0, width, height);
    };
  }, [active]);

  if (!active) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="fixed inset-0 z-40 pointer-events-none select-none opacity-65 mix-blend-screen"
    />
  );
}
