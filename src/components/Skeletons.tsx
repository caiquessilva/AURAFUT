import React from 'react';

function Bone({ className = '' }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={`animate-pulse rounded-lg bg-[var(--app-surface-hover)] ${className}`}
    />
  );
}

export function MatchListSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div className="space-y-2.5" role="status" aria-label="Carregando partidas">
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="rounded-xl bg-[var(--app-bg)] border border-[var(--app-border)] p-3.5 sm:p-4 space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <Bone className="h-3.5 w-28" />
            <Bone className="h-3.5 w-20" />
          </div>
          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <Bone className="w-8 h-8 rounded-full shrink-0" />
              <Bone className="h-4 w-24 sm:w-32" />
            </div>
            <Bone className="h-7 w-12 rounded-lg" />
            <div className="flex items-center justify-end gap-2 min-w-0">
              <Bone className="h-4 w-24 sm:w-32" />
              <Bone className="w-8 h-8 rounded-full shrink-0" />
            </div>
          </div>
          <div className="flex items-center justify-between gap-2 pt-1">
            <Bone className="h-3 w-36" />
            <Bone className="h-7 w-20 rounded-lg" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function BracketSkeleton() {
  return (
    <div
      className="grid grid-cols-1 md:grid-cols-2 gap-4"
      role="status"
      aria-label="Carregando chaveamento"
    >
      {[0, 1].map((col) => (
        <div key={col} className="space-y-3">
          <Bone className="h-4 w-28" />
          {[0, 1].map((card) => (
            <div
              key={card}
              className="rounded-xl bg-[var(--app-bg)] border border-[var(--app-border)] p-3.5 space-y-2.5"
            >
              <div className="flex items-center justify-between">
                <Bone className="h-3 w-20" />
                <Bone className="h-3 w-12" />
              </div>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Bone className="w-7 h-7 rounded-full" />
                  <Bone className="h-3.5 w-28" />
                </div>
                <Bone className="h-5 w-6" />
              </div>
              <div className="h-px bg-[var(--app-border)]/70" />
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Bone className="w-7 h-7 rounded-full" />
                  <Bone className="h-3.5 w-24" />
                </div>
                <Bone className="h-5 w-6" />
              </div>
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

export function InviteRowSkeleton({ count = 2 }: { count?: number }) {
  return (
    <div className="space-y-2" role="status" aria-label="Carregando convites">
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="rounded-xl bg-[var(--app-bg)] border border-[var(--app-border)] px-3.5 py-3 flex items-center justify-between gap-3"
        >
          <div className="space-y-1.5 flex-1 min-w-0">
            <Bone className="h-3.5 w-40" />
            <Bone className="h-3 w-24" />
          </div>
          <Bone className="h-8 w-20 rounded-lg shrink-0" />
        </div>
      ))}
    </div>
  );
}

export function AuditLogsSkeleton({ count = 3 }: { count?: number }) {
  return (
    <div className="space-y-2.5" role="status" aria-label="Carregando histórico">
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="rounded-xl bg-[var(--app-bg)] border border-[var(--app-border)] p-4 space-y-2"
        >
          <div className="flex items-center justify-between gap-2">
            <Bone className="h-4 w-44" />
            <Bone className="h-3.5 w-24" />
          </div>
          <Bone className="h-3 w-3/4" />
        </div>
      ))}
    </div>
  );
}

export function RachaoCardSkeleton() {
  return (
    <div
      className="rounded-2xl bg-[var(--app-surface)] border border-[var(--app-border)] p-5 space-y-4"
      role="status"
      aria-label="Carregando Rachão"
    >
      <div className="space-y-2">
        <Bone className="h-6 w-48" />
        <Bone className="h-3.5 w-72 max-w-full" />
      </div>
      <div className="grid grid-cols-2 gap-2.5">
        <Bone className="h-12 rounded-xl" />
        <Bone className="h-12 rounded-xl" />
      </div>
      <Bone className="h-11 w-full rounded-xl" />
    </div>
  );
}

export function MapCanvasSkeleton() {
  return (
    <div
      className="relative w-full h-[380px] sm:h-[440px] bg-[var(--app-bg)] overflow-hidden flex items-center justify-center p-6"
      role="status"
      aria-label="Carregando mapa"
    >
      <div className="absolute inset-0 opacity-35">
        <div className="grid grid-cols-6 grid-rows-4 gap-px h-full w-full">
          {Array.from({ length: 24 }).map((_, i) => (
            <div key={i} className="bg-[var(--app-surface-hover)]/45 animate-pulse" />
          ))}
        </div>
      </div>
      <div className="relative z-10 rounded-xl bg-[var(--app-surface)]/95 border border-[var(--app-border)] px-4 py-3 text-center space-y-1 shadow-lg">
        <p className="text-xs font-semibold text-[var(--app-text)]">
          Carregando mapa de arenas...
        </p>
        <p className="text-[11px] text-[var(--app-muted)]">
          Buscando locais e quadras próximas
        </p>
      </div>
    </div>
  );
}

export function ChampionshipListSkeleton({ count = 3 }: { count?: number }) {
  return (
    <div
      className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4"
      role="status"
      aria-label="Carregando campeonatos"
    >
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="rounded-2xl bg-[var(--app-surface)] border border-[var(--app-border)] p-5 space-y-4"
        >
          <div className="flex items-center justify-between gap-2">
            <Bone className="h-3.5 w-28" />
            <Bone className="h-3.5 w-16" />
          </div>
          <div className="space-y-2">
            <Bone className="h-6 w-3/4" />
            <Bone className="h-3.5 w-2/3" />
          </div>
          <div className="space-y-1.5 pt-1">
            <div className="flex items-center justify-between">
              <Bone className="h-3 w-12" />
              <Bone className="h-3 w-10" />
            </div>
            <Bone className="h-1.5 w-full rounded-full" />
          </div>
          <div className="pt-3 border-t border-[var(--app-border)] flex items-center justify-between gap-2">
            <Bone className="h-3.5 w-28" />
            <Bone className="h-4 w-20" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function StandingsSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div className="space-y-2" role="status" aria-label="Carregando classificação">
      {Array.from({ length: rows }).map((_, idx) => (
        <div
          key={idx}
          className="flex items-center justify-between gap-3 py-2.5 border-b border-[var(--app-border)]/60 last:border-b-0"
        >
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <Bone className="h-4 w-5 shrink-0" />
            <Bone className="w-7 h-7 rounded-full shrink-0" />
            <Bone className="h-4 w-32 sm:w-44" />
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <Bone className="h-4 w-7" />
            <Bone className="h-3.5 w-6" />
            <Bone className="h-3.5 w-6" />
            <Bone className="h-3.5 w-6 hidden sm:block" />
          </div>
        </div>
      ))}
    </div>
  );
}

