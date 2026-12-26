import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import {
  ArrowLeft,
  ArrowLeftRight,
  Check,
  ClipboardPaste,
  Clock,
  Copy,
  Crown,
  Dices,
  History,
  Lock,
  LockOpen,
  MessageCircle,
  Plus,
  RefreshCw,
  ShieldCheck,
  Shuffle,
  Sparkles,
  Trash2,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import { auth, db } from '../lib/firebase';
import {
  computeFreshnessScore,
  drawZeroEgoTeams,
  formatRemainingTrial,
  formatTeamsForWhatsapp,
  loadPairHistory,
  loadRachaoPlayers,
  makeRachaoPlayerId,
  PairHistoryMap,
  parseBulkRachaoPlayers,
  pickRandomWildcard,
  RACHAO_POSITION_META,
  RACHAO_POSITIONS,
  RACHAO_TRIAL_MS,
  RACHAO_VIBE_META,
  RACHAO_VIBES,
  rebalanceSwapBetweenTeams,
  recordDrawnTeamsHistory,
  savePairHistory,
  saveRachaoPlayers,
  timestampToMs,
} from '../lib/rachao';
import {
  RachaoAccess,
  RachaoPlayer,
  RachaoPosition,
  RachaoTeam,
  RachaoVibe,
  UserPublic,
} from '../types';

interface RachaoViewProps {
  uid: string;
  userPublic: UserPublic;
  isAdmin: boolean;
  onBack: () => void;
  onToast: (msg: string) => void;
}

export function RachaoView({ uid, userPublic, isAdmin, onBack, onToast }: RachaoViewProps) {
  const [accessDoc, setAccessDoc] = useState<RachaoAccess | null>(null);
  const [loadingAccess, setLoadingAccess] = useState(!isAdmin);
  const [startingTrial, setStartingTrial] = useState(false);
  const [checkingAccess, setCheckingAccess] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [copiedUid, setCopiedUid] = useState(false);

  // Zero-ego player & draw state
  const [players, setPlayers] = useState<RachaoPlayer[]>(() => loadRachaoPlayers(uid));
  const [pairHistory, setPairHistory] = useState<PairHistoryMap>(() => loadPairHistory(uid));
  const [inputMode, setInputMode] = useState<'single' | 'bulk'>('single');
  const [playerName, setPlayerName] = useState('');
  const [playerPos, setPlayerPos] = useState<RachaoPosition>('MEI');
  const [playerVibe, setPlayerVibe] = useState<RachaoVibe | undefined>(undefined);
  const [bulkText, setBulkText] = useState('');

  const [teamCount, setTeamCount] = useState<2 | 3 | 4>(2);
  const [balancePositions, setBalancePositions] = useState(true);
  const [antiPanelinha, setAntiPanelinha] = useState(true);
  const [showVests, setShowVests] = useState(true);
  const [wildcardEnabled, setWildcardEnabled] = useState(false);
  const [activeWildcard, setActiveWildcard] = useState<string | null>(null);

  const [drawnTeams, setDrawnTeams] = useState<RachaoTeam[]>([]);
  const [lockedByPlayerId, setLockedByPlayerId] = useState<Record<string, number>>({});
  const [swapSource, setSwapSource] = useState<{ teamIdx: number; playerId: string } | null>(null);
  const [isShuffling, setIsShuffling] = useState(false);
  const [copiedTeams, setCopiedTeams] = useState(false);
  const [historySavedThisDraw, setHistorySavedThisDraw] = useState(false);

  // Exciting blind reveal animation state
  const [revealedCount, setRevealedCount] = useState<number>(0);
  const revealTimerRef = useRef<number | null>(null);

  // Rei da Quadra rotation queue (team indices)
  const [queueOrder, setQueueOrder] = useState<number[]>([]);

  useEffect(() => {
    saveRachaoPlayers(uid, players);
  }, [uid, players]);

  useEffect(() => {
    savePairHistory(uid, pairHistory);
  }, [uid, pairHistory]);

  useEffect(() => {
    return () => {
      if (revealTimerRef.current !== null) window.clearInterval(revealTimerRef.current);
    };
  }, []);

  const fetchAccess = useCallback(async () => {
    if (isAdmin) {
      setLoadingAccess(false);
      return;
    }
    if (!auth.currentUser || !uid || uid === 'global_admin') {
      setLoadingAccess(false);
      return;
    }
    try {
      const snap = await getDoc(doc(db, 'rachaoAccess', uid));
      setAccessDoc(snap.exists() ? (snap.data() as RachaoAccess) : null);
    } catch {
      // Leave null on error; retry button available
    } finally {
      setLoadingAccess(false);
    }
  }, [isAdmin, uid]);

  useEffect(() => {
    fetchAccess();
  }, [fetchAccess]);

  const trialStartMs = timestampToMs(accessDoc?.trialStartedAt);
  const trialExpiresMs = trialStartMs !== null ? trialStartMs + RACHAO_TRIAL_MS : null;
  const trialMsLeft = trialExpiresMs !== null ? trialExpiresMs - nowMs : 0;
  const isPaidUnlocked = Boolean(accessDoc?.unlocked);
  const isTrialActive = trialExpiresMs !== null && trialMsLeft > 0;
  const isTrialExpired = trialExpiresMs !== null && trialMsLeft <= 0 && !isPaidUnlocked;
  const canUseTool = isAdmin || isPaidUnlocked || isTrialActive;

  useEffect(() => {
    if (!isTrialActive) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [isTrialActive]);

  const whatsappUnlockUrl = useMemo(() => {
    const msg = [
      'Olá! Quero saber o valor para liberar o acesso completo da aba RACHÃO no AURA FUT.',
      `Usuário: ${userPublic.username || 'jogador'}`,
      `Código de liberação: ${uid}`,
    ].join('\n');
    return `https://wa.me/?text=${encodeURIComponent(msg)}`;
  }, [uid, userPublic.username]);

  const positionCounts = useMemo(() => {
    const counts = { GOL: 0, DEF: 0, MEI: 0, ATA: 0 };
    for (const p of players) {
      if (p.position === 'GOL') counts.GOL += 1;
      else if (p.position === 'ZAG' || p.position === 'LAT') counts.DEF += 1;
      else if (p.position === 'MEI') counts.MEI += 1;
      else counts.ATA += 1;
    }
    return counts;
  }, [players]);

  const totalDrawnPlayers = useMemo(
    () => drawnTeams.reduce((sum, t) => sum + t.players.length, 0),
    [drawnTeams]
  );

  const freshness = useMemo(
    () => computeFreshnessScore(drawnTeams, pairHistory),
    [drawnTeams, pairHistory]
  );

  const historyPairsCount = Object.keys(pairHistory).length;
  const isRevealing = totalDrawnPlayers > 0 && revealedCount < totalDrawnPlayers;

  async function handleStartTrial() {
    if (!auth.currentUser) {
      onToast('Entre com sua conta Google para ativar o teste grátis de 24h.');
      return;
    }
    setStartingTrial(true);
    try {
      await setDoc(doc(db, 'rachaoAccess', uid), {
        uid,
        trialStartedAt: serverTimestamp(),
        unlocked: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await fetchAccess();
      setNowMs(Date.now());
      onToast('Teste grátis de 24h ativado! Bom rachão!');
    } catch {
      await fetchAccess();
      onToast('Não foi possível iniciar o teste agora. Tente novamente.');
    } finally {
      setStartingTrial(false);
    }
  }

  async function handleRecheckAccess() {
    setCheckingAccess(true);
    try {
      await fetchAccess();
      setNowMs(Date.now());
      const snap = auth.currentUser ? await getDoc(doc(db, 'rachaoAccess', uid)) : null;
      if (snap?.exists() && (snap.data() as RachaoAccess).unlocked) {
        onToast('Acesso completo confirmado! Bem-vindo ao Rachão.');
      } else {
        onToast('Ainda aguardando liberação. Se já pagou, aguarde a confirmação do admin.');
      }
    } catch {
      onToast('Erro ao verificar liberação. Tente novamente.');
    } finally {
      setCheckingAccess(false);
    }
  }

  async function handleCopyUid() {
    try {
      await navigator.clipboard.writeText(uid);
      setCopiedUid(true);
      onToast('Código de liberação copiado!');
      window.setTimeout(() => setCopiedUid(false), 2200);
    } catch {
      onToast('Não foi possível copiar o código.');
    }
  }

  function handleAddSinglePlayer(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = playerName.trim();
    if (trimmed.length < 2) {
      onToast('Digite o nome do jogador (mín. 2 letras).');
      return;
    }
    if (players.length >= 60) {
      onToast('Limite de 60 jogadores atingido.');
      return;
    }
    const next: RachaoPlayer = {
      id: makeRachaoPlayerId(),
      name: trimmed.slice(0, 32),
      position: playerPos,
      ...(playerVibe ? { vibe: playerVibe } : {}),
    };
    setPlayers((prev) => [...prev, next]);
    setPlayerName('');
  }

  function handleImportBulk() {
    const parsed = parseBulkRachaoPlayers(bulkText);
    if (parsed.length === 0) {
      onToast('Cole pelo menos um nome válido (um por linha).');
      return;
    }
    setPlayers((prev) => [...prev, ...parsed].slice(0, 60));
    setBulkText('');
    setInputMode('single');
    onToast(`${parsed.length} ${parsed.length === 1 ? 'jogador adicionado' : 'jogadores adicionados'}!`);
  }

  function handleRemovePlayer(id: string) {
    setPlayers((prev) => prev.filter((p) => p.id !== id));
    setLockedByPlayerId((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
    setDrawnTeams((prev) =>
      prev.map((team) => {
        const filtered = team.players.filter((p) => p.id !== id);
        return {
          ...team,
          players: filtered,
          hasKeeper: filtered.some((p) => p.position === 'GOL'),
        };
      })
    );
  }

  function handleCyclePosition(id: string) {
    setPlayers((prev) =>
      prev.map((p) => {
        if (p.id !== id) return p;
        const idx = RACHAO_POSITIONS.indexOf(p.position);
        return { ...p, position: RACHAO_POSITIONS[(idx + 1) % RACHAO_POSITIONS.length] };
      })
    );
  }

  function handleClearAll() {
    if (revealTimerRef.current !== null) window.clearInterval(revealTimerRef.current);
    setPlayers([]);
    setDrawnTeams([]);
    setLockedByPlayerId({});
    setSwapSource(null);
    setQueueOrder([]);
    setRevealedCount(0);
    setActiveWildcard(null);
    setHistorySavedThisDraw(false);
    onToast('Lista limpa.');
  }

  function startBlindReveal(totalCount: number) {
    if (revealTimerRef.current !== null) window.clearInterval(revealTimerRef.current);
    setRevealedCount(0);
    const stepMs = totalCount > 16 ? 150 : 230;
    let current = 0;
    revealTimerRef.current = window.setInterval(() => {
      current += 1;
      setRevealedCount(current);
      if (current >= totalCount) {
        if (revealTimerRef.current !== null) {
          window.clearInterval(revealTimerRef.current);
          revealTimerRef.current = null;
        }
      }
    }, stepMs);
  }

  function revealAllNow() {
    if (revealTimerRef.current !== null) {
      window.clearInterval(revealTimerRef.current);
      revealTimerRef.current = null;
    }
    setRevealedCount(totalDrawnPlayers);
  }

  function handleDrawTeams(blindReveal = true) {
    if (players.length < teamCount * 2) {
      onToast(`Adicione pelo menos ${teamCount * 2} jogadores para sortear ${teamCount} times.`);
      return;
    }
    setIsShuffling(true);
    setSwapSource(null);
    setHistorySavedThisDraw(false);
    window.setTimeout(() => {
      const result = drawZeroEgoTeams(players, teamCount, {
        lockedByPlayerId,
        pairHistory,
        antiPanelinha,
        balancePositions,
      });
      setDrawnTeams(result);
      setQueueOrder(result.map((_, idx) => idx));
      setActiveWildcard(wildcardEnabled ? pickRandomWildcard(activeWildcard || undefined) : null);
      setIsShuffling(false);

      const count = result.reduce((s, t) => s + t.players.length, 0);
      if (blindReveal) {
        startBlindReveal(count);
      } else {
        setRevealedCount(count);
      }
    }, 200);
  }

  function handleSaveDrawToMemory() {
    if (drawnTeams.length === 0 || historySavedThisDraw) return;
    setPairHistory((prev) => recordDrawnTeamsHistory(prev, drawnTeams));
    setHistorySavedThisDraw(true);
    onToast('Salvo! No próximo rachão o app evita repetir essas mesmas duplas.');
  }

  function handleResetMemory() {
    setPairHistory({});
    setHistorySavedThisDraw(false);
    onToast('Memória anti-panelinha zerada.');
  }

  function handleBlindRebalance() {
    if (drawnTeams.length < 2) return;
    const idxA = drawnTeams.length >= 3 && queueOrder.length >= 2 ? queueOrder[0] : 0;
    const idxB = drawnTeams.length >= 3 && queueOrder.length >= 2 ? queueOrder[1] : 1;
    const result = rebalanceSwapBetweenTeams(drawnTeams, idxA, idxB, lockedByPlayerId);
    if (!result) {
      onToast('Precisa ter jogadores destravados nos dois times para trocar.');
      return;
    }
    setDrawnTeams(result.teams);
    setHistorySavedThisDraw(false);
    onToast(`Troca justa na mesma posição: ${result.swapped[0]} ⇄ ${result.swapped[1]}!`);
  }

  function toggleLockPlayer(playerId: string, teamIdx: number) {
    setLockedByPlayerId((prev) => {
      const next = { ...prev };
      if (next[playerId] === teamIdx) delete next[playerId];
      else next[playerId] = teamIdx;
      return next;
    });
  }

  function handleSwapTap(teamIdx: number, playerId: string) {
    if (!swapSource) {
      setSwapSource({ teamIdx, playerId });
      return;
    }
    if (swapSource.playerId === playerId) {
      setSwapSource(null);
      return;
    }
    if (swapSource.teamIdx === teamIdx) {
      setSwapSource({ teamIdx, playerId });
      return;
    }

    setDrawnTeams((prev) => {
      const next = prev.map((t) => ({ ...t, players: [...t.players] }));
      const teamA = next[swapSource.teamIdx];
      const teamB = next[teamIdx];
      const idxA = teamA.players.findIndex((p) => p.id === swapSource.playerId);
      const idxB = teamB.players.findIndex((p) => p.id === playerId);
      if (idxA === -1 || idxB === -1) return prev;

      const playerA = teamA.players[idxA];
      const playerB = teamB.players[idxB];
      teamA.players[idxA] = playerB;
      teamB.players[idxB] = playerA;

      [teamA, teamB].forEach((team) => {
        team.players.sort(
          (a, b) =>
            RACHAO_POSITION_META[a.position].order - RACHAO_POSITION_META[b.position].order ||
            a.name.localeCompare(b.name, 'pt-BR')
        );
        team.hasKeeper = team.players.some((p) => p.position === 'GOL');
      });
      return next;
    });

    setLockedByPlayerId((prev) => {
      const next = { ...prev };
      if (next[swapSource.playerId] !== undefined) next[swapSource.playerId] = teamIdx;
      if (next[playerId] !== undefined) next[playerId] = swapSource.teamIdx;
      return next;
    });

    setSwapSource(null);
    setHistorySavedThisDraw(false);
    onToast('Jogadores trocados!');
  }

  function handleQueueWinner(winnerSlot: 0 | 1) {
    if (queueOrder.length < 3) return;
    setQueueOrder((prev) => {
      const next = [...prev];
      const loserIdx = winnerSlot === 0 ? 1 : 0;
      const [loser] = next.splice(loserIdx, 1);
      next.push(loser);
      return next;
    });
  }

  async function handleCopyTeams() {
    if (drawnTeams.length === 0) return;
    try {
      await navigator.clipboard.writeText(
        formatTeamsForWhatsapp(drawnTeams, showVests, activeWildcard)
      );
      setCopiedTeams(true);
      onToast('Times copiados! Cole no grupo do WhatsApp.');
      window.setTimeout(() => setCopiedTeams(false), 2200);
    } catch {
      onToast('Não foi possível copiar os times.');
    }
  }

  // Assign each drawn player a global reveal index (alternating across teams for dramatic draft feel!)
  const revealIndexMap = useMemo(() => {
    const map: Record<string, number> = {};
    const maxLen = Math.max(0, ...drawnTeams.map((t) => t.players.length));
    let seq = 0;
    for (let row = 0; row < maxLen; row++) {
      for (let tIdx = 0; tIdx < drawnTeams.length; tIdx++) {
        const p = drawnTeams[tIdx].players[row];
        if (p) {
          map[p.id] = seq;
          seq += 1;
        }
      }
    }
    return map;
  }, [drawnTeams]);

  return (
    <div className="space-y-4 max-w-4xl mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBack}
          className="min-h-[40px] px-3.5 rounded-xl bg-[#151B26] border border-[#232B3A] text-xs sm:text-sm font-medium text-[#F8FAFC] inline-flex items-center gap-2 hover:border-[#F5B700]/50 transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4 text-[#F5B700]" />
          Voltar
        </button>

        {canUseTool && (
          <div
            className={`min-h-[34px] px-3 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 tabular-nums ${
              isAdmin || isPaidUnlocked
                ? 'bg-[#10B981]/15 border-[#10B981]/40 text-[#10B981]'
                : 'bg-[#F5B700]/15 border-[#F5B700]/45 text-[#F5B700]'
            }`}
          >
            {isAdmin ? (
              <>
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                <span>Acesso Admin</span>
              </>
            ) : isPaidUnlocked ? (
              <>
                <LockOpen className="w-3.5 h-3.5 shrink-0" />
                <span>Acesso liberado</span>
              </>
            ) : (
              <>
                <Clock className="w-3.5 h-3.5 shrink-0" />
                <span>Teste grátis: {formatRemainingTrial(trialMsLeft)}</span>
              </>
            )}
          </div>
        )}
      </div>

      {/* Header */}
      <div className="space-y-1">
        <h1 className="font-display text-[30px] sm:text-4xl font-extrabold tracking-wide leading-tight text-[#F8FAFC] flex items-center gap-2.5">
          <span>RACHÃO</span>
          {!canUseTool && <Lock className="w-6 h-6 text-[#F5B700] shrink-0" />}
        </h1>
        <p className="text-xs sm:text-sm text-[#94A3B8]">
          Sem nota, sem julgar amigo e sem panelinha: sorteio às cegas que mistura posições, energia de jogo e histórico das últimas partidas.
        </p>
      </div>

      {loadingAccess ? (
        <div className="rounded-2xl bg-[#151B26] border border-[#232B3A] p-8 text-center">
          <p className="text-sm text-[#94A3B8]">Verificando acesso ao Rachão...</p>
        </div>
      ) : !canUseTool ? (
        /* PAYWALL / 24H FREE TRIAL GATE */
        <section className="relative rounded-2xl overflow-hidden bg-[#151B26] border border-[#F5B700]/45 p-5 sm:p-8 space-y-6">
          <div className="space-y-2.5 max-w-xl">
            <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#F5B700] flex items-center gap-1.5">
              {isTrialExpired ? (
                <>
                  <Lock className="w-3.5 h-3.5" />
                  Acesso bloqueado · Teste encerrado
                </>
              ) : (
                <>
                  <Sparkles className="w-3.5 h-3.5" />
                  Área exclusiva · Teste grátis 24h
                </>
              )}
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-[#F8FAFC] leading-tight">
              {isTrialExpired
                ? 'Seu teste grátis de 24h encerrou'
                : 'O primeiro sorteio sem nota e sem panelinha'}
            </h2>
            <p className="text-xs sm:text-sm text-[#CBD5E1] leading-relaxed">
              {isTrialExpired
                ? 'Para continuar usando o sorteador Anti-Panelinha do RACHÃO, solicite a liberação chamando no WhatsApp. O valor é informado diretamente no atendimento.'
                : 'Experimente gratuitamente por 24 horas completas. Ninguém dá nota para o amigo: o app equilibra posições, estilo de resenha e impede times repetidos. Depois do teste, a liberação é feita pelo WhatsApp.'}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div className="rounded-xl bg-[#0B0E14] border border-[#232B3A] p-3.5 space-y-1">
              <History className="w-4 h-4 text-[#F5B700]" />
              <p className="text-xs font-bold text-[#F8FAFC]">Memória Anti-Panelinha</p>
              <p className="text-[11px] text-[#94A3B8]">
                Aprende quem já jogou junto para evitar o mesmo time dominante toda semana.
              </p>
            </div>
            <div className="rounded-xl bg-[#0B0E14] border border-[#232B3A] p-3.5 space-y-1">
              <Users className="w-4 h-4 text-[#10B981]" />
              <p className="text-xs font-bold text-[#F8FAFC]">Zero nota, zero ego</p>
              <p className="text-[11px] text-[#94A3B8]">
                Ninguém é rotulado como fraco: todo mundo entra por posição e energia de jogo.
              </p>
            </div>
            <div className="rounded-xl bg-[#0B0E14] border border-[#232B3A] p-3.5 space-y-1">
              <Dices className="w-4 h-4 text-[#F5B700]" />
              <p className="text-xs font-bold text-[#F8FAFC]">Cartas às cegas + Curinga</p>
              <p className="text-[11px] text-[#94A3B8]">
                Revelação emocionante nome por nome, troca justa após o jogo e fila Rei da Quadra.
              </p>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5">
            {!isTrialExpired && (
              <button
                type="button"
                disabled={startingTrial}
                onClick={handleStartTrial}
                className="flex-1 min-h-[48px] px-5 rounded-xl bg-[#F5B700] hover:bg-[#D9A300] active:scale-[0.98] text-[#0B0E14] font-extrabold text-sm inline-flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-60"
              >
                <Shuffle className="w-4 h-4 shrink-0" />
                {startingTrial ? 'Ativando teste...' : 'Ativar teste grátis de 24h'}
              </button>
            )}

            <a
              href={whatsappUnlockUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex-1 min-h-[48px] px-5 rounded-xl bg-[#10B981] hover:bg-[#059669] active:scale-[0.98] text-[#0B0E14] font-extrabold text-sm inline-flex items-center justify-center gap-2 transition-all text-center"
            >
              <MessageCircle className="w-4 h-4 shrink-0" />
              {isTrialExpired
                ? 'Liberar acesso no WhatsApp'
                : 'Consultar valor no WhatsApp'}
            </a>
          </div>

          <div className="pt-3 border-t border-[#232B3A] flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-2 min-w-0 flex-1">
              <span className="text-[#94A3B8] shrink-0">Seu código:</span>
              <code className="font-mono text-[11px] px-2 py-1 rounded-lg bg-[#0B0E14] border border-[#232B3A] text-[#F5B700] truncate max-w-[160px] min-[400px]:max-w-[200px] sm:max-w-[260px]">
                {uid}
              </code>
              <button
                type="button"
                onClick={handleCopyUid}
                className="min-h-[34px] px-2.5 rounded-lg bg-[#0B0E14] border border-[#232B3A] hover:border-[#F5B700]/50 text-[#F8FAFC] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0"
              >
                {copiedUid ? <Check className="w-3.5 h-3.5 text-[#10B981]" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedUid ? 'Copiado' : 'Copiar'}
              </button>
            </div>

            {isTrialExpired && (
              <button
                type="button"
                disabled={checkingAccess}
                onClick={handleRecheckAccess}
                className="min-h-[34px] px-3 rounded-lg text-[11px] font-semibold text-[#F5B700] hover:underline inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${checkingAccess ? 'animate-spin' : ''}`} />
                Já fui liberado — verificar
              </button>
            )}
          </div>
        </section>
      ) : (
        /* UNLOCKED ZERO-EGO SMART RACHAO TOOL */
        <div className="space-y-4">
          {/* Input Card */}
          <section className="rounded-2xl bg-[#151B26] border border-[#232B3A] p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="grid grid-cols-2 p-1 rounded-xl bg-[#0B0E14] border border-[#232B3A]">
                <button
                  type="button"
                  onClick={() => setInputMode('single')}
                  className={`min-h-[36px] px-3 rounded-lg text-xs font-bold whitespace-nowrap transition-colors cursor-pointer ${
                    inputMode === 'single'
                      ? 'bg-[#F5B700] text-[#0B0E14]'
                      : 'text-[#94A3B8] hover:text-[#F8FAFC]'
                  }`}
                >
                  Adicionar um
                </button>
                <button
                  type="button"
                  onClick={() => setInputMode('bulk')}
                  className={`min-h-[36px] px-3 rounded-lg text-xs font-bold whitespace-nowrap transition-colors cursor-pointer ${
                    inputMode === 'bulk'
                      ? 'bg-[#F5B700] text-[#0B0E14]'
                      : 'text-[#94A3B8] hover:text-[#F8FAFC]'
                  }`}
                >
                  Colar lista
                </button>
              </div>

              <span className="text-xs font-mono tabular-nums text-[#94A3B8]">
                <strong className="text-[#F8FAFC]">{players.length}</strong> na resenha
              </span>
            </div>

            {inputMode === 'single' ? (
              <form onSubmit={handleAddSinglePlayer} className="space-y-3">
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    maxLength={32}
                    value={playerName}
                    onChange={(e) => setPlayerName(e.target.value)}
                    placeholder="Nome do amigo (ex.: Gabriel)"
                    className="flex-1 min-h-[46px] px-3.5 rounded-xl bg-[#0B0E14] border border-[#232B3A] text-[16px] sm:text-sm text-[#F8FAFC] placeholder:text-[#64748B] focus:outline-none focus:border-[#F5B700]"
                  />
                  <button
                    type="submit"
                    className="min-h-[46px] px-5 rounded-xl bg-[#F5B700] hover:bg-[#D9A300] text-[#0B0E14] font-extrabold text-sm inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    Adicionar
                  </button>
                </div>

                {/* Position selector */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-semibold text-[#94A3B8] mr-1">Posição:</span>
                  {RACHAO_POSITIONS.map((pos) => {
                    const active = playerPos === pos;
                    return (
                      <button
                        key={pos}
                        type="button"
                        onClick={() => setPlayerPos(pos)}
                        title={RACHAO_POSITION_META[pos].label}
                        className={`min-h-[38px] px-3 rounded-xl border text-xs font-extrabold tracking-wide transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#10B981] border-[#10B981] text-[#0B0E14]'
                            : 'bg-[#0B0E14] border-[#232B3A] text-[#CBD5E1] hover:border-[#F5B700]/50'
                        }`}
                      >
                        {pos}
                      </button>
                    );
                  })}
                </div>

                {/* Optional zero-ego game energy / vibe (NOT skill!) */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] text-[#94A3B8] mr-1">
                    Jeito de jogar (opcional, sem nota):
                  </span>
                  {RACHAO_VIBES.map((vibe) => {
                    const active = playerVibe === vibe;
                    return (
                      <button
                        key={vibe}
                        type="button"
                        onClick={() => setPlayerVibe(active ? undefined : vibe)}
                        title={RACHAO_VIBE_META[vibe].desc}
                        className={`min-h-[34px] px-2.5 rounded-xl border text-[11px] font-semibold transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#F5B700]/20 border-[#F5B700]/60 text-[#F5B700]'
                            : 'bg-[#0B0E14] border-[#232B3A] text-[#94A3B8] hover:text-[#F8FAFC]'
                        }`}
                      >
                        {RACHAO_VIBE_META[vibe].label}
                      </button>
                    );
                  })}
                </div>
              </form>
            ) : (
              <div className="space-y-2.5">
                <textarea
                  rows={5}
                  value={bulkText}
                  onChange={(e) => setBulkText(e.target.value)}
                  placeholder={`Cole a lista do WhatsApp (um amigo por linha):\n1. João - ATA\n2. Pedro GOL\n3. Lucas, ZAG\n4. Mateus MEI`}
                  className="w-full p-3.5 rounded-xl bg-[#0B0E14] border border-[#232B3A] text-[16px] sm:text-sm text-[#F8FAFC] placeholder:text-[#64748B] focus:outline-none focus:border-[#F5B700] resize-none"
                />
                <button
                  type="button"
                  onClick={handleImportBulk}
                  className="w-full sm:w-auto min-h-[44px] px-5 rounded-xl bg-[#10B981] hover:bg-[#059669] text-[#0B0E14] font-extrabold text-xs sm:text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <ClipboardPaste className="w-4 h-4" />
                  Importar jogadores
                </button>
              </div>
            )}

            {/* Roster preview */}
            {players.length > 0 && (
              <div className="pt-3 border-t border-[#232B3A] space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#94A3B8]">
                  <span className="tabular-nums">
                    {positionCounts.GOL} GOL · {positionCounts.DEF} DEF · {positionCounts.MEI} MEI ·{' '}
                    {positionCounts.ATA} ATA
                  </span>
                  <button
                    type="button"
                    onClick={handleClearAll}
                    className="text-[#EF4444] hover:underline font-semibold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                    Limpar lista
                  </button>
                </div>

                <div className="flex flex-wrap gap-1.5 max-h-[200px] overflow-y-auto scroll-touch pr-1">
                  {players.map((p) => (
                    <span
                      key={p.id}
                      className="inline-flex items-center gap-1.5 pl-2.5 pr-1 py-1 rounded-xl bg-[#0B0E14] border border-[#232B3A] text-xs"
                    >
                      <button
                        type="button"
                        onClick={() => handleCyclePosition(p.id)}
                        title="Toque para trocar posição"
                        className={`font-mono text-[10px] font-extrabold px-1.5 py-0.5 rounded-md cursor-pointer ${
                          p.position === 'GOL'
                            ? 'bg-[#F5B700]/20 text-[#F5B700]'
                            : 'bg-[#10B981]/15 text-[#10B981]'
                        }`}
                      >
                        {p.position}
                      </button>
                      <span className="font-medium text-[#F8FAFC] max-w-[120px] truncate">
                        {p.name}
                      </span>
                      {p.vibe && (
                        <span className="text-[10px] text-[#F5B700]/80 hidden sm:inline">
                          · {RACHAO_VIBE_META[p.vibe].label}
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => handleRemovePlayer(p.id)}
                        aria-label={`Remover ${p.name}`}
                        className="h-5 w-5 rounded-md inline-flex items-center justify-center text-[#94A3B8] hover:text-[#EF4444] cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                </div>
              </div>
            )}
          </section>

          {/* Draw Settings & Primary Action */}
          <section className="rounded-2xl bg-[#151B26] border border-[#232B3A] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-[#94A3B8]">Times:</span>
                {([2, 3, 4] as const).map((cnt) => (
                  <button
                    key={cnt}
                    type="button"
                    onClick={() => setTeamCount(cnt)}
                    className={`h-10 w-10 rounded-xl border text-sm font-extrabold cursor-pointer transition-colors ${
                      teamCount === cnt
                        ? 'bg-[#F5B700] border-[#F5B700] text-[#0B0E14]'
                        : 'bg-[#0B0E14] border-[#232B3A] text-[#F8FAFC] hover:border-[#F5B700]/50'
                    }`}
                  >
                    {cnt}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setAntiPanelinha((v) => !v)}
                  className={`min-h-[36px] px-2.5 rounded-xl border text-[11px] font-bold cursor-pointer transition-colors ${
                    antiPanelinha
                      ? 'bg-[#10B981]/15 border-[#10B981]/45 text-[#10B981]'
                      : 'bg-[#0B0E14] border-[#232B3A] text-[#94A3B8]'
                  }`}
                >
                  Anti-panelinha
                </button>
                <button
                  type="button"
                  onClick={() => setBalancePositions((v) => !v)}
                  className={`min-h-[36px] px-2.5 rounded-xl border text-[11px] font-bold cursor-pointer transition-colors ${
                    balancePositions
                      ? 'bg-[#10B981]/15 border-[#10B981]/45 text-[#10B981]'
                      : 'bg-[#0B0E14] border-[#232B3A] text-[#94A3B8]'
                  }`}
                >
                  Posições iguais
                </button>
                <button
                  type="button"
                  onClick={() => setShowVests((v) => !v)}
                  className={`min-h-[36px] px-2.5 rounded-xl border text-[11px] font-bold cursor-pointer transition-colors ${
                    showVests
                      ? 'bg-[#F5B700]/15 border-[#F5B700]/45 text-[#F5B700]'
                      : 'bg-[#0B0E14] border-[#232B3A] text-[#94A3B8]'
                  }`}
                >
                  Coletes
                </button>
                <button
                  type="button"
                  onClick={() => setWildcardEnabled((v) => !v)}
                  className={`min-h-[36px] px-2.5 rounded-xl border text-[11px] font-bold cursor-pointer transition-colors ${
                    wildcardEnabled
                      ? 'bg-[#F5B700]/15 border-[#F5B700]/45 text-[#F5B700]'
                      : 'bg-[#0B0E14] border-[#232B3A] text-[#94A3B8]'
                  }`}
                >
                  Carta Curinga
                </button>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <button
                type="button"
                onClick={() => handleDrawTeams(true)}
                className="flex-1 min-h-[50px] px-5 rounded-xl bg-gradient-to-r from-[#F5B700] via-[#FDE68A] to-[#F5B700] text-[#0B0E14] font-extrabold text-sm sm:text-base inline-flex items-center justify-center gap-2 active:scale-[0.99] transition-transform cursor-pointer shadow-[0_6px_22px_rgba(245,183,0,0.26)]"
              >
                <Shuffle className={`w-5 h-5 ${isShuffling ? 'animate-spin' : ''}`} />
                {drawnTeams.length > 0 ? 'Sortear no modo resenha' : 'Sortear times às cegas'}
              </button>
              {isRevealing && (
                <button
                  type="button"
                  onClick={revealAllNow}
                  className="min-h-[50px] px-4 rounded-xl bg-[#0B0E14] border border-[#F5B700]/50 text-[#F5B700] font-bold text-xs sm:text-sm whitespace-nowrap cursor-pointer"
                >
                  Mostrar tudo agora
                </button>
              )}
            </div>
          </section>

          {/* Drawn Teams Result */}
          {drawnTeams.length > 0 && (
            <section className="space-y-4">
              {/* Wildcard fun twist */}
              {activeWildcard && (
                <div className="rounded-2xl bg-[#151B26] border border-[#F5B700]/45 p-3.5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Dices className="w-5 h-5 text-[#F5B700] shrink-0" />
                    <div className="min-w-0">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-[#F5B700]">
                        Carta Curinga da Resenha
                      </p>
                      <p className="text-xs sm:text-sm font-bold text-[#F8FAFC]">
                        {activeWildcard}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveWildcard(pickRandomWildcard(activeWildcard))}
                    className="min-h-[34px] px-3 rounded-lg bg-[#0B0E14] border border-[#232B3A] text-[11px] font-semibold text-[#F5B700] shrink-0 cursor-pointer"
                  >
                    Outra
                  </button>
                </div>
              )}

              {/* Anti-Panelinha Freshness Bar + Actions */}
              <div className="rounded-2xl bg-[#151B26] border border-[#F5B700]/35 p-4 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-1.5 flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-bold text-[#F8FAFC] flex items-center gap-1.5">
                        <History className="w-3.5 h-3.5 text-[#10B981]" />
                        Combinação anti-panelinha
                      </span>
                      <span className="font-mono font-extrabold text-[#10B981] tabular-nums">
                        {freshness.percent}% inédita
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-[#0B0E14] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#F5B700] to-[#10B981] transition-all duration-500"
                        style={{ width: `${freshness.percent}%` }}
                      />
                    </div>
                    <p className="text-[11px] text-[#94A3B8]">
                      {swapSource
                        ? 'Toque em outro jogador de outro time para trocar de lugar.'
                        : historyPairsCount === 0
                        ? 'Confirme o jogo para o app aprender e evitar times repetidos na próxima.'
                        : `${freshness.repeatedPairs} de ${freshness.totalPairs} duplas já jogaram juntas antes.`}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={historySavedThisDraw}
                      onClick={handleSaveDrawToMemory}
                      className={`min-h-[40px] px-3.5 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                        historySavedThisDraw
                          ? 'bg-[#10B981]/15 border-[#10B981]/45 text-[#10B981] cursor-default'
                          : 'bg-[#F5B700] border-[#F5B700] text-[#0B0E14] hover:bg-[#D9A300] cursor-pointer'
                      }`}
                    >
                      <Check className="w-4 h-4" />
                      {historySavedThisDraw ? 'Salvo na memória' : 'Confirmar jogo'}
                    </button>

                    <button
                      type="button"
                      onClick={handleBlindRebalance}
                      title="Troca 1 dupla da mesma posição para equilibrar o próximo jogo sem julgar ninguém"
                      className="min-h-[40px] px-3.5 rounded-xl bg-[#0B0E14] border border-[#F5B700]/40 hover:bg-[#F5B700]/10 text-xs font-bold text-[#F5B700] inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                    >
                      <ArrowLeftRight className="w-3.5 h-3.5" />
                      Trocar 1 dupla justa
                    </button>
                  </div>
                </div>

                <div className="pt-2.5 border-t border-[#232B3A] flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <a
                      href={`https://wa.me/?text=${encodeURIComponent(
                        formatTeamsForWhatsapp(drawnTeams, showVests, activeWildcard)
                      )}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[38px] px-3.5 rounded-xl bg-[#10B981] hover:bg-[#059669] text-[#0B0E14] text-xs font-extrabold inline-flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      Enviar no WhatsApp
                    </a>
                    <button
                      type="button"
                      onClick={handleCopyTeams}
                      className="min-h-[38px] px-3 rounded-xl bg-[#0B0E14] border border-[#232B3A] hover:border-[#F5B700]/50 text-xs font-bold text-[#F8FAFC] inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                    >
                      {copiedTeams ? (
                        <Check className="w-3.5 h-3.5 text-[#10B981]" />
                      ) : (
                        <Copy className="w-3.5 h-3.5 text-[#F5B700]" />
                      )}
                      {copiedTeams ? 'Copiado!' : 'Copiar'}
                    </button>
                  </div>

                  {historyPairsCount > 0 && (
                    <button
                      type="button"
                      onClick={handleResetMemory}
                      className="text-[11px] font-semibold text-[#94A3B8] hover:text-[#EF4444] cursor-pointer"
                    >
                      Zerar memória
                    </button>
                  )}
                </div>
              </div>

              {/* Rei da Quadra live rotation when 3+ teams */}
              {drawnTeams.length >= 3 && queueOrder.length >= 3 && (
                <div className="rounded-2xl bg-[#151B26] border border-[#10B981]/35 p-4 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-bold uppercase tracking-wider text-[#10B981] flex items-center gap-1.5">
                      <Trophy className="w-3.5 h-3.5" />
                      Rei da Quadra · Fila ao vivo
                    </p>
                    <span className="text-[11px] text-[#94A3B8]">
                      Próximo:{' '}
                      <strong className="text-[#F8FAFC]">
                        {drawnTeams[queueOrder[2]]?.name}
                      </strong>
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => handleQueueWinner(0)}
                      className="min-h-[44px] px-3.5 rounded-xl bg-[#0B0E14] border border-[#F5B700]/40 hover:bg-[#F5B700]/10 text-xs font-bold text-[#F8FAFC] inline-flex items-center justify-between cursor-pointer"
                    >
                      <span>{drawnTeams[queueOrder[0]]?.name} venceu</span>
                      <span className="text-[#F5B700]">Fica →</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleQueueWinner(1)}
                      className="min-h-[44px] px-3.5 rounded-xl bg-[#0B0E14] border border-[#10B981]/40 hover:bg-[#10B981]/10 text-xs font-bold text-[#F8FAFC] inline-flex items-center justify-between cursor-pointer"
                    >
                      <span>{drawnTeams[queueOrder[1]]?.name} venceu</span>
                      <span className="text-[#10B981]">Fica →</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Team Cards Grid with Blind Reveal */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {drawnTeams.map((team, tIdx) => (
                  <div
                    key={team.id}
                    className="rounded-2xl bg-[#151B26] border border-[#232B3A] overflow-hidden"
                  >
                    <div className="px-4 py-3 border-b border-[#232B3A] flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-extrabold text-[#F8FAFC] flex items-center gap-2">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: team.vestColorHex }}
                          />
                          <span className="truncate">{team.name}</span>
                        </p>
                        {showVests && (
                          <p className="text-[11px] text-[#94A3B8] truncate">{team.vestLabel}</p>
                        )}
                      </div>
                      <span className="font-mono text-[11px] font-bold text-[#F5B700] tabular-nums shrink-0">
                        {team.players.length} jog.
                        {team.hasKeeper ? ' · GOL ok' : ''}
                      </span>
                    </div>

                    <div className="divide-y divide-[#232B3A]">
                      {team.players.map((p) => {
                        const isRevealed = (revealIndexMap[p.id] ?? 0) < revealedCount;
                        const isLocked = lockedByPlayerId[p.id] === tIdx;
                        const isSwapOrigin = swapSource?.playerId === p.id;
                        return (
                          <div
                            key={p.id}
                            className={`px-3.5 py-2.5 flex items-center justify-between gap-2 transition-all duration-300 ${
                              isSwapOrigin ? 'bg-[#F5B700]/15' : ''
                            }`}
                          >
                            {isRevealed ? (
                              <>
                                <div className="flex items-center gap-2 min-w-0">
                                  <span
                                    className={`font-mono text-[10px] font-extrabold px-1.5 py-0.5 rounded-md shrink-0 ${
                                      p.position === 'GOL'
                                        ? 'bg-[#F5B700]/20 text-[#F5B700]'
                                        : 'bg-[#10B981]/15 text-[#10B981]'
                                    }`}
                                  >
                                    {p.position}
                                  </span>
                                  <div className="min-w-0">
                                    <p className="text-xs sm:text-sm font-semibold text-[#F8FAFC] truncate">
                                      {p.name}
                                    </p>
                                    {p.vibe && (
                                      <p className="text-[10px] text-[#94A3B8] leading-tight">
                                        {RACHAO_VIBE_META[p.vibe].label}
                                      </p>
                                    )}
                                  </div>
                                </div>

                                <div className="flex items-center gap-1 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => handleSwapTap(tIdx, p.id)}
                                    title="Trocar de time"
                                    className={`h-9 w-9 rounded-lg inline-flex items-center justify-center cursor-pointer transition-colors ${
                                      isSwapOrigin
                                        ? 'bg-[#F5B700] text-[#0B0E14]'
                                        : 'bg-[#0B0E14] border border-[#232B3A] text-[#94A3B8] hover:text-[#F5B700]'
                                    }`}
                                  >
                                    <ArrowLeftRight className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => toggleLockPlayer(p.id, tIdx)}
                                    title={
                                      isLocked
                                        ? 'Destravar jogador'
                                        : 'Travar neste time no próximo sorteio'
                                    }
                                    className={`h-9 w-9 rounded-lg inline-flex items-center justify-center cursor-pointer transition-colors ${
                                      isLocked
                                        ? 'bg-[#10B981]/20 border border-[#10B981]/50 text-[#10B981]'
                                        : 'bg-[#0B0E14] border border-[#232B3A] text-[#94A3B8] hover:text-[#10B981]'
                                    }`}
                                  >
                                    {isLocked ? (
                                      <Lock className="w-3.5 h-3.5" />
                                    ) : (
                                      <LockOpen className="w-3.5 h-3.5" />
                                    )}
                                  </button>
                                </div>
                              </>
                            ) : (
                              <div className="flex items-center gap-2 py-0.5 w-full opacity-60">
                                <span className="h-4 w-8 rounded-md bg-[#0B0E14] border border-[#232B3A] animate-pulse" />
                                <span className="text-xs font-mono text-[#F5B700]/80 tracking-widest">
                                  SORTEANDO...
                                </span>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
