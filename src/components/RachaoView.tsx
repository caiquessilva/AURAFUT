import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { doc, getDoc, serverTimestamp, writeBatch } from 'firebase/firestore';
import {
  ArrowLeft,
  ArrowLeftRight,
  Check,
  ChevronDown,
  ChevronUp,
  ClipboardPaste,
  Clock,
  Coins,
  Copy,
  Dices,
  History,
  Lock,
  LockOpen,
  MessageCircle,
  Plus,
  RefreshCw,
  ShieldCheck,
  Shuffle,
  SlidersHorizontal,
  Trash2,
  Trophy,
  X,
} from 'lucide-react';
import { auth, db } from '../lib/firebase';
import {
  computeDeviceHash,
  persistLocalDeviceTrialLock,
  readLocalDeviceTrialLock,
} from '../lib/deviceLock';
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

const POSITION_SHORT_LABEL: Record<RachaoPosition, string> = {
  GOL: 'Gol',
  ZAG: 'Zag',
  LAT: 'Lat',
  MEI: 'Mei',
  ATA: 'Ata',
};

export function RachaoView({ uid, userPublic, isAdmin, onBack, onToast }: RachaoViewProps) {
  const [accessDoc, setAccessDoc] = useState<RachaoAccess | null>(null);
  const [deviceLockedByOther, setDeviceLockedByOther] = useState(false);
  const [deviceHash, setDeviceHash] = useState<string>('');
  const [loadingAccess, setLoadingAccess] = useState(!isAdmin);
  const [startingTrial, setStartingTrial] = useState(false);
  const [checkingAccess, setCheckingAccess] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [copiedUid, setCopiedUid] = useState(false);

  // Ultra-simple player & draw state
  const [players, setPlayers] = useState<RachaoPlayer[]>(() => loadRachaoPlayers(uid));
  const [pairHistory, setPairHistory] = useState<PairHistoryMap>(() => loadPairHistory(uid));
  const [inputMode, setInputMode] = useState<'single' | 'bulk'>('single');
  const [playerName, setPlayerName] = useState('');
  const [playerPos, setPlayerPos] = useState<RachaoPosition>('MEI');
  const [playerVibe, setPlayerVibe] = useState<RachaoVibe | undefined>(undefined);
  const [bulkText, setBulkText] = useState('');
  const [showOptions, setShowOptions] = useState(false);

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

  // Fun coin toss: "Quem começa?"
  const [coinSpinning, setCoinSpinning] = useState(false);
  const [startingTeamName, setStartingTeamName] = useState<string | null>(null);

  // Card-by-card blind reveal state
  const [revealedCount, setRevealedCount] = useState<number>(0);
  const revealTimerRef = useRef<number | null>(null);

  // Rei da Quadra queue order (team indices)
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
      const [computedHash, localLock, accessSnap] = await Promise.all([
        computeDeviceHash(),
        readLocalDeviceTrialLock(),
        getDoc(doc(db, 'rachaoAccess', uid)),
      ]);

      setDeviceHash(computedHash);
      const accessData = accessSnap.exists() ? (accessSnap.data() as RachaoAccess) : null;
      setAccessDoc(accessData);

      if (accessData?.unlocked) {
        setDeviceLockedByOther(false);
        return;
      }

      // Check local browser vault (localStorage + cookie + IndexedDB)
      if (localLock && localLock.uid && localLock.uid !== uid) {
        setDeviceLockedByOther(true);
      }

      // Check Firestore immutable device lock doc
      try {
        const lockSnap = await getDoc(doc(db, 'rachaoDeviceLocks', computedHash));
        if (lockSnap.exists()) {
          const lockOwner = String(lockSnap.data()?.ownerUid || '');
          if (lockOwner && lockOwner !== uid) {
            setDeviceLockedByOther(true);
            await persistLocalDeviceTrialLock({
              deviceHash: computedHash,
              uid: lockOwner,
              startedAtMs: timestampToMs(lockSnap.data()?.firstTrialAt) || Date.now(),
            });
          } else if (lockOwner === uid && !localLock) {
            await persistLocalDeviceTrialLock({
              deviceHash: computedHash,
              uid,
              startedAtMs: timestampToMs(lockSnap.data()?.firstTrialAt) || Date.now(),
            });
          }
        }
      } catch {
        // Ignore single-doc lock lookup failure and rely on Firestore create rule enforcement
      }
    } catch {
      // Leave null on error; user can retry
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
  const isBlockedByDevice = deviceLockedByOther && !isPaidUnlocked && !isAdmin;
  const canUseTool = isAdmin || isPaidUnlocked || isTrialActive;

  useEffect(() => {
    if (!isTrialActive) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [isTrialActive]);

  const whatsappUnlockUrl = useMemo(() => {
    const msg = [
      'Olá! Quero negociar o acesso pago da aba Rachão no Aura Fut.',
      `Usuário: ${userPublic.username || 'jogador'}`,
      `Código: ${uid}`,
    ].join('\n');
    return `https://wa.me/?text=${encodeURIComponent(msg)}`;
  }, [uid, userPublic.username]);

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
    const user = auth.currentUser;
    if (!user) {
      onToast('Entre com sua conta Google para testar por 1 hora.');
      return;
    }
    if (!user.emailVerified) {
      onToast('Confirme seu e-mail (ou entre com Google) para ativar o teste de 1 hora.');
      return;
    }
    if (deviceLockedByOther) {
      onToast('Este aparelho já usou o teste grátis de 1 hora em outra conta.');
      return;
    }

    setStartingTrial(true);
    try {
      const hash = deviceHash || (await computeDeviceHash());
      setDeviceHash(hash);

      // Double-check local vault right before writing
      const localLock = await readLocalDeviceTrialLock();
      if (localLock && localLock.uid && localLock.uid !== uid) {
        setDeviceLockedByOther(true);
        onToast('Este aparelho já usou o teste grátis de 1 hora em outra conta.');
        return;
      }

      // Check Firestore immutable device lock first for a clear message
      const existingLock = await getDoc(doc(db, 'rachaoDeviceLocks', hash));
      if (existingLock.exists()) {
        const lockOwner = String(existingLock.data()?.ownerUid || '');
        if (lockOwner && lockOwner !== uid) {
          setDeviceLockedByOther(true);
          await persistLocalDeviceTrialLock({
            deviceHash: hash,
            uid: lockOwner,
            startedAtMs: timestampToMs(existingLock.data()?.firstTrialAt) || Date.now(),
          });
          onToast('Este aparelho já usou o teste grátis de 1 hora em outra conta.');
          return;
        }
      }

      // Atomic batch: create BOTH rachaoAccess/{uid} and immutable rachaoDeviceLocks/{deviceHash}
      const batch = writeBatch(db);
      batch.set(doc(db, 'rachaoAccess', uid), {
        uid,
        deviceHash: hash,
        trialStartedAt: serverTimestamp(),
        unlocked: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'rachaoDeviceLocks', hash), {
        deviceHash: hash,
        ownerUid: uid,
        firstTrialAt: serverTimestamp(),
        createdAt: serverTimestamp(),
      });
      await batch.commit();

      await persistLocalDeviceTrialLock({
        deviceHash: hash,
        uid,
        startedAtMs: Date.now(),
      });
      await fetchAccess();
      setNowMs(Date.now());
      onToast('Teste grátis de 1 hora ativado! Bom jogo.');
    } catch {
      await fetchAccess();
      onToast(
        'Não foi possível ativar o teste agora. Se este aparelho já testou em outra conta, libere pelo WhatsApp.'
      );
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
        onToast('Acesso completo liberado! Bom rachão.');
      } else {
        onToast('Aguardando liberação pelo administrador.');
      }
    } catch {
      onToast('Erro ao verificar acesso. Tente novamente.');
    } finally {
      setCheckingAccess(false);
    }
  }

  async function handleCopyUid() {
    try {
      await navigator.clipboard.writeText(uid);
      setCopiedUid(true);
      onToast('Código copiado!');
      window.setTimeout(() => setCopiedUid(false), 2200);
    } catch {
      onToast('Não foi possível copiar o código.');
    }
  }

  function handleAddSinglePlayer(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = playerName.trim();
    if (trimmed.length < 2) {
      onToast('Digite o nome do amigo (mínimo 2 letras).');
      return;
    }
    if (players.length >= 60) {
      onToast('Limite de 60 jogadores.');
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
      onToast('Cole um nome por linha.');
      return;
    }
    setPlayers((prev) => [...prev, ...parsed].slice(0, 60));
    setBulkText('');
    setInputMode('single');
    onToast(`${parsed.length} ${parsed.length === 1 ? 'amigo adicionado' : 'amigos adicionados'}!`);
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
    setStartingTeamName(null);
    setHistorySavedThisDraw(false);
    onToast('Lista limpa.');
  }

  function startBlindReveal(totalCount: number) {
    if (revealTimerRef.current !== null) window.clearInterval(revealTimerRef.current);
    setRevealedCount(0);
    const stepMs = totalCount > 16 ? 120 : 190;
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

  function handleDrawTeams() {
    if (players.length < teamCount * 2) {
      onToast(`Coloque pelo menos ${teamCount * 2} nomes para formar ${teamCount} times.`);
      return;
    }
    setIsShuffling(true);
    setSwapSource(null);
    setStartingTeamName(null);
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
      startBlindReveal(count);
    }, 180);
  }

  function handleCoinToss() {
    if (drawnTeams.length < 2 || coinSpinning) return;
    setCoinSpinning(true);
    setStartingTeamName(null);
    const firstPool =
      drawnTeams.length >= 3 && queueOrder.length >= 2
        ? [drawnTeams[queueOrder[0]], drawnTeams[queueOrder[1]]]
        : [drawnTeams[0], drawnTeams[1]];
    window.setTimeout(() => {
      const winner = firstPool[Math.floor(Math.random() * firstPool.length)];
      setStartingTeamName(winner.name);
      setCoinSpinning(false);
      onToast(`${winner.name} começa com a bola!`);
    }, 550);
  }

  function handleSaveDrawToMemory() {
    if (drawnTeams.length === 0 || historySavedThisDraw) return;
    setPairHistory((prev) => recordDrawnTeamsHistory(prev, drawnTeams));
    setHistorySavedThisDraw(true);
    onToast('Jogo salvo! Na próxima o app evita repetir as mesmas duplas.');
  }

  function handleResetMemory() {
    setPairHistory({});
    setHistorySavedThisDraw(false);
    onToast('Memória zerada.');
  }

  function handleBlindRebalance() {
    if (drawnTeams.length < 2) return;
    const idxA = drawnTeams.length >= 3 && queueOrder.length >= 2 ? queueOrder[0] : 0;
    const idxB = drawnTeams.length >= 3 && queueOrder.length >= 2 ? queueOrder[1] : 1;
    const result = rebalanceSwapBetweenTeams(drawnTeams, idxA, idxB, lockedByPlayerId);
    if (!result) {
      onToast('Destrave pelo menos um jogador em cada time.');
      return;
    }
    setDrawnTeams(result.teams);
    setHistorySavedThisDraw(false);
    onToast(`Trocados: ${result.swapped[0]} ⇄ ${result.swapped[1]}`);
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
    onToast('Troca feita!');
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
    setStartingTeamName(null);
  }

  async function handleCopyTeams() {
    if (drawnTeams.length === 0) return;
    try {
      await navigator.clipboard.writeText(
        formatTeamsForWhatsapp(drawnTeams, showVests, activeWildcard)
      );
      setCopiedTeams(true);
      onToast('Copiado! Agora é só colar no WhatsApp.');
      window.setTimeout(() => setCopiedTeams(false), 2200);
    } catch {
      onToast('Não foi possível copiar.');
    }
  }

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

  const minPlayersNeeded = teamCount * 2;

  return (
    <div className="space-y-3.5 max-w-4xl mx-auto">
      {/* Compact Top Bar */}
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
            className={`min-h-[34px] px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 tabular-nums ${
              isAdmin || isPaidUnlocked
                ? 'bg-[#10B981]/15 border-[#10B981]/40 text-[#10B981]'
                : 'bg-[#F5B700]/15 border-[#F5B700]/45 text-[#F5B700]'
            }`}
          >
            {isAdmin ? (
              <>
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                <span>Admin</span>
              </>
            ) : isPaidUnlocked ? (
              <>
                <LockOpen className="w-3.5 h-3.5 shrink-0" />
                <span>Liberado</span>
              </>
            ) : (
              <>
                <Clock className="w-3.5 h-3.5 shrink-0" />
                <span>Teste: {formatRemainingTrial(trialMsLeft)}</span>
              </>
            )}
          </div>
        )}
      </div>

      {/* Simple Sentence-Case Title */}
      <div className="space-y-0.5">
        <h1 className="font-display text-[30px] sm:text-4xl font-bold tracking-wide leading-tight text-[#F8FAFC] flex items-center gap-2">
          <span>Rachão</span>
          {!canUseTool && <Lock className="w-5 h-5 text-[#F5B700] shrink-0" />}
        </h1>
        <p className="text-xs sm:text-sm text-[#94A3B8]">
          Sem papel e sem confusão: coloque os nomes dos amigos e sorteie em segundos.
        </p>
      </div>

      {loadingAccess ? (
        <div className="rounded-2xl bg-[#151B26] border border-[#232B3A] p-6 text-center">
          <p className="text-sm text-[#94A3B8]">Carregando Rachão...</p>
        </div>
      ) : !canUseTool ? (
        /* COMPACT PAYWALL / 1-HOUR DEVICE-LOCKED TRIAL */
        <section className="rounded-2xl bg-[#151B26] border border-[#F5B700]/45 p-4 sm:p-6 space-y-4">
          <div className="space-y-1.5">
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#F8FAFC] leading-tight">
              {isBlockedByDevice
                ? 'Teste já usado neste aparelho'
                : isTrialExpired
                ? 'Seu teste de 1 hora acabou'
                : 'Sorteie o futebol do fim de semana'}
            </h2>
            <p className="text-xs sm:text-sm text-[#CBD5E1] leading-relaxed">
              {isBlockedByDevice
                ? 'Cada aparelho tem direito a 1 hora grátis uma única vez. Para liberar o acesso completo do Rachão, fale com a gente no WhatsApp.'
                : isTrialExpired
                ? 'Para continuar usando o Rachão nos próximos jogos, libere seu acesso pelo WhatsApp.'
                : 'Teste grátis por 1 hora (1 vez por aparelho). Depois, a liberação é feita diretamente pelo WhatsApp.'}
            </p>
          </div>

          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-xl bg-[#0B0E14] border border-[#232B3A] p-2.5 sm:p-3">
              <p className="text-xs sm:text-sm font-bold text-[#F5B700]">1. Nomes</p>
              <p className="text-[11px] text-[#94A3B8] mt-0.5 leading-snug">Digite ou cole</p>
            </div>
            <div className="rounded-xl bg-[#0B0E14] border border-[#232B3A] p-2.5 sm:p-3">
              <p className="text-xs sm:text-sm font-bold text-[#10B981]">2. Sortear</p>
              <p className="text-[11px] text-[#94A3B8] mt-0.5 leading-snug">Em 1 toque</p>
            </div>
            <div className="rounded-xl bg-[#0B0E14] border border-[#232B3A] p-2.5 sm:p-3">
              <p className="text-xs sm:text-sm font-bold text-[#F8FAFC]">3. Jogar</p>
              <p className="text-[11px] text-[#94A3B8] mt-0.5 leading-snug">Mande no grupo</p>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5">
            {!isTrialExpired && !isBlockedByDevice && (
              <button
                type="button"
                disabled={startingTrial}
                onClick={handleStartTrial}
                className="flex-1 min-h-[48px] px-5 rounded-xl bg-[#F5B700] hover:bg-[#D9A300] active:scale-[0.98] text-[#0B0E14] font-bold text-sm inline-flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-60"
              >
                <Shuffle className="w-4 h-4 shrink-0" />
                {startingTrial ? 'Ativando...' : 'Testar grátis por 1 hora'}
              </button>
            )}

            <a
              href={whatsappUnlockUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex-1 min-h-[48px] px-5 rounded-xl bg-[#10B981] hover:bg-[#059669] active:scale-[0.98] text-[#0B0E14] font-bold text-sm inline-flex items-center justify-center gap-2 transition-all text-center"
            >
              <MessageCircle className="w-4 h-4 shrink-0" />
              {isTrialExpired || isBlockedByDevice
                ? 'Liberar pelo WhatsApp'
                : 'Negociar pelo WhatsApp'}
            </a>
          </div>

          <div className="pt-3 border-t border-[#232B3A] flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-2 min-w-0 flex-1">
              <span className="text-[#94A3B8] shrink-0">Seu código:</span>
              <code className="font-mono text-[11px] px-2 py-1 rounded-lg bg-[#0B0E14] border border-[#232B3A] text-[#F5B700] truncate max-w-[155px] min-[400px]:max-w-[210px] sm:max-w-[260px]">
                {uid}
              </code>
              <button
                type="button"
                onClick={handleCopyUid}
                className="min-h-[34px] px-2.5 rounded-lg bg-[#0B0E14] border border-[#232B3A] hover:border-[#F5B700]/50 text-[#F8FAFC] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0"
              >
                {copiedUid ? (
                  <Check className="w-3.5 h-3.5 text-[#10B981]" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                {copiedUid ? 'Copiado' : 'Copiar'}
              </button>
            </div>

            {(isTrialExpired || isBlockedByDevice) && (
              <button
                type="button"
                disabled={checkingAccess}
                onClick={handleRecheckAccess}
                className="min-h-[34px] px-2.5 rounded-lg text-[11px] font-semibold text-[#F5B700] hover:underline inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${checkingAccess ? 'animate-spin' : ''}`} />
                Já liberei
              </button>
            )}
          </div>
        </section>
      ) : (
        /* ULTRA-SIMPLE 3-STEP RACHAO TOOL */
        <div className="space-y-3">
          {/* STEP 1: Add friends */}
          <section className="rounded-2xl bg-[#151B26] border border-[#232B3A] p-3.5 sm:p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="grid grid-cols-2 p-0.5 rounded-xl bg-[#0B0E14] border border-[#232B3A]">
                <button
                  type="button"
                  onClick={() => setInputMode('single')}
                  className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                    inputMode === 'single'
                      ? 'bg-[#F5B700] text-[#0B0E14]'
                      : 'text-[#94A3B8] hover:text-[#F8FAFC]'
                  }`}
                >
                  Adicionar
                </button>
                <button
                  type="button"
                  onClick={() => setInputMode('bulk')}
                  className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                    inputMode === 'bulk'
                      ? 'bg-[#F5B700] text-[#0B0E14]'
                      : 'text-[#94A3B8] hover:text-[#F8FAFC]'
                  }`}
                >
                  Colar lista
                </button>
              </div>

              <span className="text-xs font-mono tabular-nums text-[#94A3B8]">
                <strong className="text-[#F8FAFC]">{players.length}</strong>{' '}
                {players.length === 1 ? 'amigo' : 'amigos'}
              </span>
            </div>

            {inputMode === 'single' ? (
              <form onSubmit={handleAddSinglePlayer} className="space-y-2.5">
                <div className="flex gap-2">
                  <input
                    type="text"
                    maxLength={32}
                    value={playerName}
                    onChange={(e) => setPlayerName(e.target.value)}
                    placeholder="Nome do amigo"
                    className="flex-1 min-w-0 min-h-[46px] px-3.5 rounded-xl bg-[#0B0E14] border border-[#232B3A] text-[16px] sm:text-sm text-[#F8FAFC] placeholder:text-[#64748B] focus:outline-none focus:border-[#F5B700]"
                  />
                  <button
                    type="submit"
                    aria-label="Adicionar amigo"
                    className="min-h-[46px] px-4 sm:px-5 rounded-xl bg-[#F5B700] hover:bg-[#D9A300] text-[#0B0E14] font-bold text-sm inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer shrink-0"
                  >
                    <Plus className="w-4 h-4" />
                    <span className="hidden min-[380px]:inline">Colocar</span>
                  </button>
                </div>

                {/* 5 compact position buttons */}
                <div className="grid grid-cols-5 gap-1.5">
                  {RACHAO_POSITIONS.map((pos) => {
                    const active = playerPos === pos;
                    return (
                      <button
                        key={pos}
                        type="button"
                        onClick={() => setPlayerPos(pos)}
                        title={RACHAO_POSITION_META[pos].label}
                        className={`min-h-[38px] rounded-xl border text-xs font-bold transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#10B981] border-[#10B981] text-[#0B0E14]'
                            : 'bg-[#0B0E14] border-[#232B3A] text-[#CBD5E1] hover:border-[#F5B700]/50'
                        }`}
                      >
                        {POSITION_SHORT_LABEL[pos]}
                      </button>
                    );
                  })}
                </div>
              </form>
            ) : (
              <div className="space-y-2">
                <textarea
                  rows={4}
                  value={bulkText}
                  onChange={(e) => setBulkText(e.target.value)}
                  placeholder={'Um nome por linha:\nJoão Gol\nPedro Zag\nLucas Mei\nMateus Ata'}
                  className="w-full p-3 rounded-xl bg-[#0B0E14] border border-[#232B3A] text-[16px] sm:text-sm text-[#F8FAFC] placeholder:text-[#64748B] focus:outline-none focus:border-[#F5B700] resize-none"
                />
                <button
                  type="button"
                  onClick={handleImportBulk}
                  className="w-full sm:w-auto min-h-[44px] px-5 rounded-xl bg-[#10B981] hover:bg-[#059669] text-[#0B0E14] font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <ClipboardPaste className="w-4 h-4" />
                  Colocar todos na lista
                </button>
              </div>
            )}

            {/* Compact player list chips */}
            {players.length > 0 && (
              <div className="pt-2.5 border-t border-[#232B3A] space-y-2">
                <div className="flex flex-wrap gap-1.5 max-h-[168px] overflow-y-auto scroll-touch pr-0.5">
                  {players.map((p) => (
                    <span
                      key={p.id}
                      className="inline-flex items-center gap-1 pl-1.5 pr-1 py-1 rounded-xl bg-[#0B0E14] border border-[#232B3A] text-xs"
                    >
                      <button
                        type="button"
                        onClick={() => handleCyclePosition(p.id)}
                        title="Toque para mudar posição"
                        className={`text-[11px] font-bold px-1.5 py-0.5 rounded-md cursor-pointer ${
                          p.position === 'GOL'
                            ? 'bg-[#F5B700]/20 text-[#F5B700]'
                            : 'bg-[#10B981]/15 text-[#10B981]'
                        }`}
                      >
                        {POSITION_SHORT_LABEL[p.position]}
                      </button>
                      <span className="font-medium text-[#F8FAFC] max-w-[116px] truncate">
                        {p.name}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleRemovePlayer(p.id)}
                        aria-label={`Remover ${p.name}`}
                        className="h-6 w-6 rounded-md inline-flex items-center justify-center text-[#94A3B8] hover:text-[#EF4444] cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </span>
                  ))}
                </div>

                <div className="flex items-center justify-between text-[11px] text-[#94A3B8]">
                  <span>Toque na posição para trocar</span>
                  <button
                    type="button"
                    onClick={handleClearAll}
                    className="text-[#EF4444] hover:underline font-semibold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                    Limpar
                  </button>
                </div>
              </div>
            )}
          </section>

          {/* STEP 2: Teams count + BIG Draw button + optional drawer */}
          <section className="rounded-2xl bg-[#151B26] border border-[#232B3A] p-3.5 sm:p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-semibold text-[#94A3B8] mr-1">Times:</span>
                {([2, 3, 4] as const).map((cnt) => (
                  <button
                    key={cnt}
                    type="button"
                    onClick={() => setTeamCount(cnt)}
                    className={`h-10 w-10 rounded-xl border text-sm font-bold cursor-pointer transition-colors ${
                      teamCount === cnt
                        ? 'bg-[#F5B700] border-[#F5B700] text-[#0B0E14]'
                        : 'bg-[#0B0E14] border-[#232B3A] text-[#F8FAFC] hover:border-[#F5B700]/50'
                    }`}
                  >
                    {cnt}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => setShowOptions((v) => !v)}
                className="min-h-[38px] px-3 rounded-xl bg-[#0B0E14] border border-[#232B3A] hover:border-[#F5B700]/45 text-xs font-semibold text-[#CBD5E1] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <SlidersHorizontal className="w-3.5 h-3.5 text-[#F5B700]" />
                <span>Mais opções</span>
                {showOptions ? (
                  <ChevronUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
              </button>
            </div>

            {showOptions && (
              <div className="pt-2.5 border-t border-[#232B3A] space-y-2.5">
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setAntiPanelinha((v) => !v)}
                    className={`min-h-[36px] px-3 rounded-xl border text-xs font-semibold cursor-pointer transition-colors ${
                      antiPanelinha
                        ? 'bg-[#10B981]/15 border-[#10B981]/45 text-[#10B981]'
                        : 'bg-[#0B0E14] border-[#232B3A] text-[#94A3B8]'
                    }`}
                  >
                    Evitar times repetidos
                  </button>
                  <button
                    type="button"
                    onClick={() => setBalancePositions((v) => !v)}
                    className={`min-h-[36px] px-3 rounded-xl border text-xs font-semibold cursor-pointer transition-colors ${
                      balancePositions
                        ? 'bg-[#10B981]/15 border-[#10B981]/45 text-[#10B981]'
                        : 'bg-[#0B0E14] border-[#232B3A] text-[#94A3B8]'
                    }`}
                  >
                    Separar posições
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowVests((v) => !v)}
                    className={`min-h-[36px] px-3 rounded-xl border text-xs font-semibold cursor-pointer transition-colors ${
                      showVests
                        ? 'bg-[#F5B700]/15 border-[#F5B700]/45 text-[#F5B700]'
                        : 'bg-[#0B0E14] border-[#232B3A] text-[#94A3B8]'
                    }`}
                  >
                    Mostrar coletes
                  </button>
                  <button
                    type="button"
                    onClick={() => setWildcardEnabled((v) => !v)}
                    className={`min-h-[36px] px-3 rounded-xl border text-xs font-semibold cursor-pointer transition-colors ${
                      wildcardEnabled
                        ? 'bg-[#F5B700]/15 border-[#F5B700]/45 text-[#F5B700]'
                        : 'bg-[#0B0E14] border-[#232B3A] text-[#94A3B8]'
                    }`}
                  >
                    Desafio do dia
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] text-[#94A3B8] mr-1">Jeito de jogar (opcional):</span>
                  {RACHAO_VIBES.map((vibe) => {
                    const active = playerVibe === vibe;
                    return (
                      <button
                        key={vibe}
                        type="button"
                        onClick={() => setPlayerVibe(active ? undefined : vibe)}
                        title={RACHAO_VIBE_META[vibe].desc}
                        className={`min-h-[32px] px-2.5 rounded-lg border text-[11px] font-semibold transition-colors cursor-pointer ${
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
              </div>
            )}

            <div className="flex flex-col sm:flex-row gap-2">
              <button
                type="button"
                onClick={handleDrawTeams}
                className="flex-1 min-h-[50px] px-5 rounded-xl bg-gradient-to-r from-[#F5B700] via-[#FDE68A] to-[#F5B700] text-[#0B0E14] font-bold text-sm sm:text-base inline-flex items-center justify-center gap-2 active:scale-[0.99] transition-transform cursor-pointer shadow-[0_6px_22px_rgba(245,183,0,0.22)]"
              >
                <Shuffle className={`w-5 h-5 ${isShuffling ? 'animate-spin' : ''}`} />
                {players.length < minPlayersNeeded
                  ? `Faltam ${minPlayersNeeded - players.length} para sortear`
                  : drawnTeams.length > 0
                  ? 'Sortear de novo'
                  : 'Sortear times'}
              </button>
              {isRevealing && (
                <button
                  type="button"
                  onClick={revealAllNow}
                  className="min-h-[50px] px-4 rounded-xl bg-[#0B0E14] border border-[#F5B700]/50 text-[#F5B700] font-semibold text-xs sm:text-sm whitespace-nowrap cursor-pointer"
                >
                  Ver todos
                </button>
              )}
            </div>
          </section>

          {/* STEP 3: Drawn Teams Result */}
          {drawnTeams.length > 0 && (
            <section className="space-y-3">
              {/* Quick Actions Bar */}
              <div className="rounded-2xl bg-[#151B26] border border-[#F5B700]/35 p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <a
                    href={`https://wa.me/?text=${encodeURIComponent(
                      formatTeamsForWhatsapp(drawnTeams, showVests, activeWildcard)
                    )}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex-1 sm:flex-none min-h-[42px] px-4 rounded-xl bg-[#10B981] hover:bg-[#059669] text-[#0B0E14] text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                  >
                    <MessageCircle className="w-4 h-4 shrink-0" />
                    Enviar no WhatsApp
                  </a>

                  <button
                    type="button"
                    onClick={handleCopyTeams}
                    className="min-h-[42px] px-3.5 rounded-xl bg-[#0B0E14] border border-[#232B3A] hover:border-[#F5B700]/50 text-xs font-semibold text-[#F8FAFC] inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                  >
                    {copiedTeams ? (
                      <Check className="w-4 h-4 text-[#10B981]" />
                    ) : (
                      <Copy className="w-4 h-4 text-[#F5B700]" />
                    )}
                    {copiedTeams ? 'Copiado' : 'Copiar'}
                  </button>

                  <button
                    type="button"
                    onClick={handleCoinToss}
                    disabled={coinSpinning}
                    className="min-h-[42px] px-3.5 rounded-xl bg-[#0B0E14] border border-[#F5B700]/45 hover:bg-[#F5B700]/10 text-xs font-semibold text-[#F5B700] inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-60"
                  >
                    <Coins className={`w-4 h-4 ${coinSpinning ? 'animate-spin' : ''}`} />
                    Quem começa?
                  </button>

                  <button
                    type="button"
                    onClick={handleBlindRebalance}
                    className="min-h-[42px] px-3.5 rounded-xl bg-[#0B0E14] border border-[#232B3A] hover:border-[#F5B700]/50 text-xs font-semibold text-[#CBD5E1] inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                  >
                    <ArrowLeftRight className="w-4 h-4 text-[#F5B700]" />
                    Trocar 1 dupla
                  </button>
                </div>

                {startingTeamName && (
                  <div className="rounded-xl bg-[#F5B700]/15 border border-[#F5B700]/45 px-3 py-2 text-xs font-semibold text-[#F5B700] flex items-center gap-2">
                    <Coins className="w-4 h-4 shrink-0" />
                    <span>
                      Saída de bola: <strong className="text-[#F8FAFC]">{startingTeamName}</strong>
                    </span>
                  </div>
                )}

                {activeWildcard && (
                  <div className="rounded-xl bg-[#0B0E14] border border-[#F5B700]/35 px-3 py-2 flex items-center justify-between gap-2 text-xs">
                    <span className="flex items-center gap-2 min-w-0 text-[#F8FAFC]">
                      <Dices className="w-4 h-4 text-[#F5B700] shrink-0" />
                      <span className="truncate">{activeWildcard}</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setActiveWildcard(pickRandomWildcard(activeWildcard))}
                      className="text-[11px] font-semibold text-[#F5B700] hover:underline shrink-0 cursor-pointer"
                    >
                      Outro
                    </button>
                  </div>
                )}

                <div className="pt-2 border-t border-[#232B3A] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#94A3B8]">
                  <span className="inline-flex items-center gap-1.5">
                    <History className="w-3.5 h-3.5 text-[#10B981]" />
                    {swapSource
                      ? 'Toque em outro amigo para trocar.'
                      : `${freshness.percent}% diferente dos jogos salvos`}
                  </span>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      disabled={historySavedThisDraw}
                      onClick={handleSaveDrawToMemory}
                      className={`font-semibold cursor-pointer ${
                        historySavedThisDraw
                          ? 'text-[#10B981] cursor-default'
                          : 'text-[#F5B700] hover:underline'
                      }`}
                    >
                      {historySavedThisDraw ? 'Jogo salvo' : 'Salvar jogo'}
                    </button>
                    {historyPairsCount > 0 && (
                      <button
                        type="button"
                        onClick={handleResetMemory}
                        className="text-[#94A3B8] hover:text-[#EF4444] font-semibold cursor-pointer"
                      >
                        Zerar
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Live rotation queue for 3–4 teams */}
              {drawnTeams.length >= 3 && queueOrder.length >= 3 && (
                <div className="rounded-2xl bg-[#151B26] border border-[#10B981]/35 p-3.5 space-y-2">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-[#10B981] inline-flex items-center gap-1.5">
                      <Trophy className="w-3.5 h-3.5" />
                      Quem venceu fica
                    </span>
                    <span className="text-[11px] text-[#94A3B8]">
                      Próximo:{' '}
                      <strong className="text-[#F8FAFC]">
                        {drawnTeams[queueOrder[2]]?.name}
                      </strong>
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => handleQueueWinner(0)}
                      className="min-h-[42px] px-3 rounded-xl bg-[#0B0E14] border border-[#F5B700]/40 hover:bg-[#F5B700]/10 text-xs font-semibold text-[#F8FAFC] cursor-pointer truncate"
                    >
                      {drawnTeams[queueOrder[0]]?.name} venceu
                    </button>
                    <button
                      type="button"
                      onClick={() => handleQueueWinner(1)}
                      className="min-h-[42px] px-3 rounded-xl bg-[#0B0E14] border border-[#10B981]/40 hover:bg-[#10B981]/10 text-xs font-semibold text-[#F8FAFC] cursor-pointer truncate"
                    >
                      {drawnTeams[queueOrder[1]]?.name} venceu
                    </button>
                  </div>
                </div>
              )}

              {/* Compact Team Cards Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3">
                {drawnTeams.map((team, tIdx) => (
                  <div
                    key={team.id}
                    className={`rounded-2xl bg-[#151B26] border overflow-hidden ${
                      startingTeamName === team.name
                        ? 'border-[#F5B700]'
                        : 'border-[#232B3A]'
                    }`}
                  >
                    <div className="px-3.5 py-2.5 border-b border-[#232B3A] flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-[#F8FAFC] flex items-center gap-2">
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
                      <span className="font-mono text-[11px] font-semibold text-[#F5B700] tabular-nums shrink-0">
                        {team.players.length} jog.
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
                            className={`px-3 py-2 flex items-center justify-between gap-2 transition-colors ${
                              isSwapOrigin ? 'bg-[#F5B700]/15' : ''
                            }`}
                          >
                            {isRevealed ? (
                              <>
                                <div className="flex items-center gap-2 min-w-0">
                                  <span
                                    className={`text-[11px] font-bold px-1.5 py-0.5 rounded-md shrink-0 ${
                                      p.position === 'GOL'
                                        ? 'bg-[#F5B700]/20 text-[#F5B700]'
                                        : 'bg-[#10B981]/15 text-[#10B981]'
                                    }`}
                                  >
                                    {POSITION_SHORT_LABEL[p.position]}
                                  </span>
                                  <p className="text-xs sm:text-sm font-medium text-[#F8FAFC] truncate">
                                    {p.name}
                                  </p>
                                </div>

                                <div className="flex items-center gap-1 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => handleSwapTap(tIdx, p.id)}
                                    title="Trocar de time"
                                    aria-label={`Trocar ${p.name} de time`}
                                    className={`h-8 w-8 rounded-lg inline-flex items-center justify-center cursor-pointer transition-colors ${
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
                                    title={isLocked ? 'Destravar' : 'Fixar neste time'}
                                    aria-label={isLocked ? `Destravar ${p.name}` : `Fixar ${p.name}`}
                                    className={`h-8 w-8 rounded-lg inline-flex items-center justify-center cursor-pointer transition-colors ${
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
                                <span className="h-4 w-7 rounded-md bg-[#0B0E14] border border-[#232B3A] animate-pulse" />
                                <span className="text-xs text-[#F5B700]/80">Sorteando...</span>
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
