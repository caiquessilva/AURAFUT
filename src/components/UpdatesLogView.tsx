import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, Check, Loader2, RefreshCw, Send } from 'lucide-react';
import { APP_UPDATES_LOG } from '../data/updatesLog';

interface UpdatesLogViewProps {
  onBack: () => void;
  isAdmin?: boolean;
  getAuthToken?: () => Promise<string | null>;
  onToast?: (msg: string) => void;
}

interface DiscordSyncStatus {
  configured: boolean;
  totalCount: number;
  sentIds: string[];
  pendingCount: number;
  lastSentAtIso: string | null;
}

export function UpdatesLogView({
  onBack,
  isAdmin = false,
  getAuthToken,
  onToast,
}: UpdatesLogViewProps) {
  const [status, setStatus] = useState<DiscordSyncStatus | null>(null);
  const [loadingStatus, setLoadingStatus] = useState(false);
  const [sendingMode, setSendingMode] = useState<'pending' | 'all' | string | null>(null);
  const [confirmResendAll, setConfirmResendAll] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const authTokenGetterRef = useRef(getAuthToken);
  authTokenGetterRef.current = getAuthToken;

  const fetchStatus = useCallback(async () => {
    const getter = authTokenGetterRef.current;
    if (!isAdmin || !getter) return;
    setLoadingStatus(true);
    setSyncError(null);
    try {
      const token = await getter();
      if (!token) return;
      const resp = await fetch('/api/admin/discord/updates-status', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!resp.ok) {
        const data = await resp.json().catch(() => ({}));
        setSyncError(data.error || 'Não foi possível consultar o status do Discord.');
        return;
      }
      const data = (await resp.json()) as DiscordSyncStatus;
      setStatus(data);
    } catch {
      setSyncError('Sem conexão com o servidor para consultar o Discord.');
    } finally {
      setLoadingStatus(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    if (isAdmin && authTokenGetterRef.current) {
      void fetchStatus();
    }
  }, [isAdmin, fetchStatus]);

  async function handleSend(mode: 'pending' | 'all' | 'single', entryId?: string) {
    if (!getAuthToken || sendingMode) return;
    setSendingMode(mode === 'single' ? entryId || 'single' : mode);
    setSyncError(null);
    setConfirmResendAll(false);

    try {
      const token = await getAuthToken();
      if (!token) {
        setSyncError('Sessão expirada. Entre novamente para enviar ao Discord.');
        return;
      }
      const resp = await fetch('/api/admin/discord/send-updates', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(mode === 'single' ? { mode, entryId } : { mode }),
      });

      const data = await resp.json().catch(() => ({}));
      if (Array.isArray(data.sentIds)) {
        setStatus((prev) => ({
          configured: prev?.configured ?? true,
          totalCount: APP_UPDATES_LOG.length,
          sentIds: data.sentIds,
          pendingCount:
            typeof data.pendingCount === 'number'
              ? data.pendingCount
              : APP_UPDATES_LOG.filter((e) => !data.sentIds.includes(e.id)).length,
          lastSentAtIso: data.lastSentAtIso ?? prev?.lastSentAtIso ?? null,
        }));
      }

      if (!resp.ok) {
        const msg = data.error || 'Falha ao enviar atualização para o Discord.';
        setSyncError(msg);
        onToast?.(msg);
        return;
      }

      if (data.warning) {
        setSyncError(data.warning);
      }

      const count = Number(data.sentCount || 0);
      onToast?.(
        count === 0
          ? 'Nenhuma novidade pendente para enviar ao Discord.'
          : count === 1
          ? 'Atualização enviada para a sala do Discord!'
          : `${count} atualizações enviadas para a sala do Discord!`
      );
    } catch {
      const msg = 'Falha de rede ao enviar para o Discord.';
      setSyncError(msg);
      onToast?.(msg);
    } finally {
      setSendingMode(null);
    }
  }

  const sentSet = new Set(status?.sentIds || []);

  return (
    <div className="w-full max-w-4xl min-w-0 mx-auto space-y-3 sm:space-y-4 overflow-x-clip">
      <div>
        <button
          type="button"
          onClick={onBack}
          className="min-h-[36px] sm:min-h-[40px] px-3 sm:px-3.5 rounded-xl bg-[var(--app-surface)] border border-[var(--app-border)] text-xs sm:text-sm font-medium text-[var(--app-text)] inline-flex items-center gap-1.5 sm:gap-2 hover:border-[#F5B700]/60 transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#F5B700]" />
          Voltar
        </button>
      </div>

      <header className="space-y-1 pb-3 sm:pb-4 border-b border-[var(--app-border)] min-w-0">
        <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] sm:text-xs text-[var(--app-muted)]">
          <span className="font-semibold text-[#F5B700]">Novidades do app</span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums">{APP_UPDATES_LOG.length} registros</span>
          <span aria-hidden="true" className="hidden min-[380px]:inline">·</span>
          <span className="hidden min-[380px]:inline">Atualizado continuamente</span>
        </div>
        <h1 className="font-display text-[26px] sm:text-5xl font-extrabold tracking-wide leading-[1.04] text-[var(--app-text)] text-balance break-words">
          Log de atualizações
        </h1>
        <p className="text-xs sm:text-sm text-[var(--app-muted)] leading-snug sm:leading-relaxed max-w-[65ch]">
          Acompanhe cada melhoria que fazemos para deixar o aplicativo mais rápido, claro e seguro no celular e no computador.
        </p>
      </header>

      {/* Admin-only Discord Webhook Sync Bar */}
      {isAdmin && (
        <section
          aria-label="Sincronização com Discord"
          className="rounded-xl sm:rounded-2xl bg-[var(--app-surface)] border border-[var(--app-border)] p-3 sm:p-4 space-y-2.5 sm:space-y-3 min-w-0"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="min-w-0 space-y-0.5">
              <div className="flex items-center gap-2">
                <Send className="w-4 h-4 text-[#F5B700] shrink-0" />
                <h2 className="text-sm font-bold text-[var(--app-text)]">
                  Enviar este Log para o Discord
                </h2>
              </div>
              {loadingStatus && !status ? (
                <p className="text-xs text-[var(--app-muted)]">Consultando conexão...</p>
              ) : status && !status.configured ? (
                <p className="text-xs text-[var(--app-muted)] leading-relaxed">
                  Adicione a variável <span className="font-mono font-semibold text-[var(--app-text)]">DISCORD_WEBHOOK_URL</span> no painel de segredos do servidor para liberar o envio automático para a sua sala.
                </p>
              ) : status ? (
                <p className="text-xs text-[var(--app-muted)] tabular-nums">
                  {status.sentIds.length} de {status.totalCount} registros já enviados
                  {status.pendingCount > 0
                    ? ` · ${status.pendingCount} pendente${status.pendingCount > 1 ? 's' : ''}`
                    : ' · Tudo em dia'}
                </p>
              ) : (
                <p className="text-xs text-[var(--app-muted)]">
                  Publica cada registro no mesmo formato visual direto na sua sala do Discord.
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => void fetchStatus()}
                disabled={loadingStatus || Boolean(sendingMode)}
                aria-label="Atualizar status do Discord"
                title="Atualizar status"
                className="h-9 w-9 rounded-lg bg-[var(--app-bg)] border border-[var(--app-border)] flex items-center justify-center text-[var(--app-muted)] hover:text-[var(--app-text)] hover:border-[#F5B700]/45 transition-colors cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loadingStatus ? 'animate-spin' : ''}`} />
              </button>

              {status?.configured && (
                <>
                  {confirmResendAll ? (
                    <>
                      <button
                        type="button"
                        onClick={() => void handleSend('all')}
                        disabled={Boolean(sendingMode)}
                        className="min-h-[36px] px-3 rounded-lg bg-[#F5B700] text-[#0B0E14] text-xs font-bold whitespace-nowrap cursor-pointer disabled:opacity-50"
                      >
                        {sendingMode === 'all' ? 'Enviando...' : 'Confirmar reenvio'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmResendAll(false)}
                        className="min-h-[36px] px-3 rounded-lg bg-[var(--app-bg)] border border-[var(--app-border)] text-xs font-medium text-[var(--app-muted)] hover:text-[var(--app-text)] whitespace-nowrap cursor-pointer"
                      >
                        Cancelar
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => setConfirmResendAll(true)}
                        disabled={Boolean(sendingMode)}
                        className="min-h-[36px] px-3 rounded-lg bg-[var(--app-bg)] border border-[var(--app-border)] hover:border-[#F5B700]/45 text-xs font-semibold text-[var(--app-text)] whitespace-nowrap cursor-pointer disabled:opacity-50 transition-colors"
                      >
                        Reenviar tudo
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleSend('pending')}
                        disabled={Boolean(sendingMode) || status.pendingCount === 0}
                        className="min-h-[36px] px-3.5 rounded-lg bg-[#F5B700] hover:bg-[#E0A800] text-[#0B0E14] text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-50 transition-colors"
                      >
                        {sendingMode === 'pending' ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Send className="w-3.5 h-3.5" />
                        )}
                        <span>
                          {status.pendingCount === 0
                            ? 'Tudo enviado'
                            : 'Enviar novidades'}
                        </span>
                      </button>
                    </>
                  )}
                </>
              )}
            </div>
          </div>

          {syncError && (
            <p className="text-xs text-[#EF4444] bg-[#EF4444]/10 border border-[#EF4444]/30 rounded-lg px-3 py-2">
              {syncError}
            </p>
          )}
        </section>
      )}

      <section
        aria-label="Atualizações do aplicativo"
        className="aura-card rounded-xl sm:rounded-2xl bg-[var(--app-surface)] border border-[var(--app-border)] px-3 sm:px-6 py-3 sm:py-5 min-w-0"
      >
        <ol className="relative space-y-0 min-w-0">
          {APP_UPDATES_LOG.map((entry, idx) => {
            const isLatest = idx === 0;
            const isLast = idx === APP_UPDATES_LOG.length - 1;
            const numLabel = String(APP_UPDATES_LOG.length - idx).padStart(2, '0');
            const isSent = sentSet.has(entry.id);
            const isSendingThis = sendingMode === entry.id;

            return (
              <li
                key={entry.id}
                className={`relative grid grid-cols-[16px_1fr] sm:grid-cols-[24px_1fr] gap-2.5 sm:gap-4 min-w-0 ${
                  isLast ? '' : 'pb-3 sm:pb-4'
                }`}
              >
                {/* Vertical timeline rail & rotated diamond marker */}
                <div className="relative flex flex-col items-center">
                  <span
                    aria-hidden="true"
                    className={`mt-1.5 w-2.5 h-2.5 rotate-45 shrink-0 transition-colors ${
                      isLatest
                        ? 'bg-[#F5B700] shadow-[0_0_12px_rgba(245,183,0,0.65)]'
                        : 'bg-[var(--app-surface)] border border-[#F5B700]/55'
                    }`}
                  />
                  {!isLast && (
                    <span
                      aria-hidden="true"
                      className="w-px flex-1 mt-2 bg-gradient-to-b from-[var(--app-border)] to-[var(--app-border)]/45"
                    />
                  )}
                </div>

                {/* Editorial entry content */}
                <article
                  className={`min-w-0 space-y-1 ${
                    isLast ? '' : 'pb-4 border-b border-[var(--app-border)]/70'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                      <span className="font-mono tabular-nums text-[var(--app-muted)]">
                        {numLabel}
                      </span>
                      <span aria-hidden="true" className="text-[var(--app-muted)]/60">
                        ·
                      </span>
                      <span
                        className={
                          isLatest
                            ? 'font-semibold text-[#F5B700]'
                            : 'font-medium text-[var(--app-muted)]'
                        }
                      >
                        {entry.date}
                      </span>
                      {isAdmin && isSent && (
                        <>
                          <span aria-hidden="true" className="text-[var(--app-muted)]/60">
                            ·
                          </span>
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#10B981]">
                            <Check className="w-3 h-3" />
                            No Discord
                          </span>
                        </>
                      )}
                    </div>

                    {isAdmin && status?.configured && (
                      <button
                        type="button"
                        onClick={() => void handleSend('single', entry.id)}
                        disabled={Boolean(sendingMode)}
                        title={isSent ? 'Reenviar este registro ao Discord' : 'Enviar este registro ao Discord'}
                        aria-label={isSent ? `Reenviar ${entry.title} ao Discord` : `Enviar ${entry.title} ao Discord`}
                        className="h-7 px-2 rounded-lg text-[11px] font-semibold text-[var(--app-muted)] hover:text-[#F5B700] hover:bg-[var(--app-surface-hover)] inline-flex items-center gap-1 transition-colors shrink-0 cursor-pointer disabled:opacity-50"
                      >
                        {isSendingThis ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <Send className="w-3 h-3" />
                        )}
                        <span className="hidden sm:inline">{isSent ? 'Reenviar' : 'Enviar'}</span>
                      </button>
                    )}
                  </div>

                  <h2 className="font-display text-[17px] sm:text-2xl font-bold tracking-wide text-[var(--app-text)] leading-snug text-balance break-words">
                    {entry.title}
                  </h2>

                  <p className="text-[12px] sm:text-sm text-[var(--app-muted)] leading-snug sm:leading-relaxed max-w-[65ch] break-words">
                    {entry.summary}
                  </p>
                </article>
              </li>
            );
          })}
        </ol>
      </section>

      <p className="text-center text-xs text-[var(--app-muted)] pt-1 pb-2">
        Estamos sempre ajustando o aplicativo para melhorar sua experiência.
      </p>
    </div>
  );
}
