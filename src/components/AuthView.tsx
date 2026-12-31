import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  signInWithEmailAndPassword,
  signInWithPopup,
  updateProfile,
} from 'firebase/auth';
import { doc, getDoc, serverTimestamp, writeBatch } from 'firebase/firestore';
import {
  Mail,
  Lock,
  User,
  CheckSquare,
  Square,
  ArrowRight,
  ArrowLeft,
  ShieldCheck,
  AlertCircle,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../lib/firebase';
import { isValidEmail, LIMITS, sanitizeText } from '../lib/validation';
import { startUndergroundIntroAudio } from '../lib/authIntroAudio';
import { AppGlobalConfig } from '../types';
import { BRAND_LOGO_URL } from './BrandLogo';
import { SponsorMarquee } from './SponsorMarquee';
import { SponsorsView } from './SponsorsView';
import { ThemeToggle } from './ThemeToggle';
import { useTheme } from '../lib/theme';

import arenaBackdropImg from '../assets/images/aura_anime_stadium_gold_1797970986244.jpg';

const ARENA_BACKDROP_URL = arenaBackdropImg;

const AURA_EMBERS: Array<{
  left: string;
  size: string;
  color: string;
  glow: string;
  dur: string;
  delay: string;
  drift: string;
}> = [
  { left: '8%', size: '4px', color: '#F5B700', glow: '0 0 10px #F5B700', dur: '5.8s', delay: '0s', drift: '18px' },
  { left: '16%', size: '3px', color: '#FDE68A', glow: '0 0 10px #FDE68A', dur: '6.9s', delay: '1.1s', drift: '-14px' },
  { left: '24%', size: '5px', color: '#F5B700', glow: '0 0 12px #D9A300', dur: '5.2s', delay: '2.4s', drift: '22px' },
  { left: '34%', size: '3px', color: '#F8FAFC', glow: '0 0 10px #FDE68A', dur: '7.4s', delay: '0.6s', drift: '-18px' },
  { left: '44%', size: '4px', color: '#10B981', glow: '0 0 10px #10B981', dur: '6.5s', delay: '3.2s', drift: '12px' },
  { left: '53%', size: '5px', color: '#FDE68A', glow: '0 0 12px #F5B700', dur: '5.5s', delay: '1.7s', drift: '-20px' },
  { left: '62%', size: '3px', color: '#F5B700', glow: '0 0 10px #F5B700', dur: '7.2s', delay: '2.8s', drift: '16px' },
  { left: '71%', size: '4px', color: '#FDE68A', glow: '0 0 10px #F5B700', dur: '6.4s', delay: '0.9s', drift: '-12px' },
  { left: '80%', size: '4px', color: '#F5B700', glow: '0 0 12px #D9A300', dur: '5.9s', delay: '3.6s', drift: '14px' },
  { left: '90%', size: '3px', color: '#F8FAFC', glow: '0 0 10px #F5B700', dur: '6.7s', delay: '2.0s', drift: '-22px' },
];

interface AuthViewProps {
  appConfig: AppGlobalConfig;
  onAuthenticated: () => void;
  onOpenAdmin: () => void;
  onAdminAuthenticated: (token: string, username: string) => void;
  onOpenPublicChampionships?: () => void;
}

export function AuthView({
  appConfig,
  onAuthenticated,
  onOpenAdmin,
  onAdminAuthenticated,
  onOpenPublicChampionships,
}: AuthViewProps) {
  const [mode, setMode] = useState<'register' | 'login'>('register');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [loginIdentifier, setLoginIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [notifyGames, setNotifyGames] = useState(true);
  const [notifyNewsletter, setNotifyNewsletter] = useState(true);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [providerHelp, setProviderHelp] = useState(false);
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [logoImgFailed, setLogoImgFailed] = useState(false);
  const [showSponsors, setShowSponsors] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const isMutedRef = useRef(false);
  const introSessionRef = useRef<{
    stop: () => void;
    resume: () => void;
    setMuted: (muted: boolean) => void;
  } | null>(null);
  const { theme, setTheme } = useTheme();

  const emailReady = isValidEmail(email);

  const stopIntro = useCallback(() => {
    introSessionRef.current?.stop();
    introSessionRef.current = null;
  }, []);

  const ensureIntroPlaying = useCallback(() => {
    if (isMutedRef.current) return;
    if (!introSessionRef.current) {
      const session = startUndergroundIntroAudio();
      if (session) {
        introSessionRef.current = session;
      }
    } else {
      introSessionRef.current.resume();
    }
  }, []);

  const handleToggleSound = useCallback(() => {
    const nextMuted = !isMutedRef.current;
    isMutedRef.current = nextMuted;
    setIsMuted(nextMuted);

    if (nextMuted) {
      introSessionRef.current?.setMuted(true);
    } else {
      if (!introSessionRef.current) {
        const session = startUndergroundIntroAudio();
        if (session) {
          introSessionRef.current = session;
        }
      } else {
        introSessionRef.current.setMuted(false);
      }
    }
  }, []);

  // Automatically start the aura instrumental on entry (and unlock on first gesture
  // if the user hasn't muted it).
  useEffect(() => {
    ensureIntroPlaying();

    const unlockAudio = (ev: Event) => {
      const target = ev.target as HTMLElement | null;
      if (target?.closest?.('[data-google-auth="true"]')) return;
      ensureIntroPlaying();
    };

    window.addEventListener('pointerdown', unlockAudio, { passive: true });
    window.addEventListener('touchstart', unlockAudio, { passive: true });
    window.addEventListener('keydown', unlockAudio, { passive: true });
    window.addEventListener('click', unlockAudio, { passive: true });

    return () => {
      window.removeEventListener('pointerdown', unlockAudio);
      window.removeEventListener('touchstart', unlockAudio);
      window.removeEventListener('keydown', unlockAudio);
      window.removeEventListener('click', unlockAudio);
      introSessionRef.current?.stop();
      introSessionRef.current = null;
    };
  }, [ensureIntroPlaying]);

  async function ensureUserDocuments(
    uid: string,
    userDisplayName: string,
    userEmail: string,
    gamesOptIn: boolean,
    newsletterOptIn: boolean
  ) {
    const publicRef = doc(db, 'users', uid);
    const privateRef = doc(db, 'users', uid, 'private', 'info');

    try {
      const [existingPub, existingPriv] = await Promise.all([
        getDoc(publicRef),
        getDoc(privateRef),
      ]);
      if (!existingPub.exists() || !existingPriv.exists()) {
        const batch = writeBatch(db);
        const safeName = sanitizeText(userDisplayName || 'Capitao', LIMITS.USERNAME_MAX);
        const resolvedName = safeName.length >= LIMITS.USERNAME_MIN ? safeName : 'Capitao';
        const safeEmail = isValidEmail(userEmail)
          ? sanitizeText(userEmail, LIMITS.EMAIL_MAX)
          : 'capitao@aurafut.app';

        if (!existingPub.exists()) {
          batch.set(publicRef, {
            uid,
            username: resolvedName,
            teamId: '',
            profileMode: 'team_manager',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }

        if (!existingPriv.exists()) {
          batch.set(privateRef, {
            uid,
            email: safeEmail,
            notifyGames: gamesOptIn,
            notifyNewsletter: newsletterOptIn,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }

        try {
          await batch.commit();
        } catch (commitErr) {
          // Concurrent bootstrap from App.tsx may have created docs first; verify before failing
          const [checkPub, checkPriv] = await Promise.all([
            getDoc(publicRef).catch(() => null),
            getDoc(privateRef).catch(() => null),
          ]);
          if (!checkPub?.exists() || !checkPriv?.exists()) {
            throw commitErr;
          }
        }
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `users/${uid}`);
    }
  }

  async function syncUsernameMapping(idToken: string, cleanUsername: string) {
    try {
      await fetch('/api/auth/sync-username', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({ username: cleanUsername }),
      });
    } catch {
      // Non-blocking sync
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg('');
    setProviderHelp(false);

    if (mode === 'register') {
      if (!isValidEmail(email)) {
        setErrorMsg(
          'Informe um endereço de e-mail válido para receber avisos de jogos e newsletter.'
        );
        return;
      }
      if (username.trim().length < LIMITS.USERNAME_MIN) {
        setErrorMsg('Escolha um nome de usuário com pelo menos 2 caracteres.');
        return;
      }
    } else {
      if (loginIdentifier.trim().length < 2) {
        setErrorMsg('Informe seu e-mail ou nome de usuário cadastrado.');
        return;
      }
    }

    if (password.length < 6) {
      setErrorMsg('A senha precisa ter pelo menos 6 caracteres.');
      return;
    }

    setLoading(true);
    try {
      if (mode === 'register') {
        const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
        const cleanUser = sanitizeText(username, LIMITS.USERNAME_MAX);
        await updateProfile(cred.user, { displayName: cleanUser });
        try {
          await sendEmailVerification(cred.user);
        } catch {
          // Non-blocking if verification dispatch hits rate limit
        }
        await ensureUserDocuments(
          cred.user.uid,
          cleanUser,
          email.trim(),
          notifyGames,
          notifyNewsletter
        );
        const idToken = await cred.user.getIdToken();
        await syncUsernameMapping(idToken, cleanUser);
      } else {
        const identifier = loginIdentifier.trim();
        const looksLikeFullEmail = isValidEmail(identifier);
        let targetEmail = identifier;

        if (!looksLikeFullEmail) {
          const isAdminAlias =
            identifier.toLowerCase() === 'admin' ||
            identifier.toLowerCase() === 'admin@admin';

          if (!isAdminAlias) {
            const res = await fetch('/api/auth/login-by-username', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ username: identifier, password }),
            });
            if (res.ok) {
              const data = (await res.json()) as { email: string };
              targetEmail = data.email;
            } else if (res.status === 429) {
              const errData = (await res.json().catch(() => ({}))) as { error?: string };
              setErrorMsg(
                errData.error || 'Muitas tentativas de login. Aguarde alguns minutos.'
              );
              return;
            } else {
              const adminRes = await fetch('/api/admin/login', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ username: identifier, password }),
              });
              if (adminRes.ok) {
                const adminData = (await adminRes.json()) as {
                  token?: string;
                  username?: string;
                };
                if (adminData.token) {
                  stopIntro();
                  onAdminAuthenticated(adminData.token, adminData.username || identifier);
                  return;
                }
              }
              const adminErr = (await adminRes.json().catch(() => ({}))) as { error?: string };
              if (adminRes.status === 429) {
                setErrorMsg(
                  adminErr.error ||
                    'Muitas tentativas de acesso administrativo. Aguarde alguns minutos.'
                );
                return;
              }
              setErrorMsg('Usuário ou senha incorretos. Confira seus dados e tente novamente.');
              return;
            }
          } else {
            const adminRes = await fetch('/api/admin/login', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ username: identifier, password }),
            });
            if (adminRes.ok) {
              const adminData = (await adminRes.json()) as {
                token?: string;
                username?: string;
              };
              if (adminData.token) {
                stopIntro();
                onAdminAuthenticated(adminData.token, adminData.username || identifier);
                return;
              }
            }
            const adminErr = (await adminRes.json().catch(() => ({}))) as { error?: string };
            if (adminRes.status === 412) {
              stopIntro();
              onOpenAdmin();
              return;
            }
            if (adminRes.status === 429) {
              setErrorMsg(
                adminErr.error ||
                  'Muitas tentativas de acesso administrativo. Aguarde alguns minutos.'
              );
              return;
            }
            setErrorMsg(
              adminErr.error || 'Usuário ou senha de administrador inválidos.'
            );
            return;
          }
        }

        const cred = await signInWithEmailAndPassword(auth, targetEmail, password);
        const resolvedName = cred.user.displayName || targetEmail.split('@')[0];
        await ensureUserDocuments(
          cred.user.uid,
          resolvedName,
          cred.user.email || targetEmail,
          true,
          true
        );
        const idToken = await cred.user.getIdToken();
        await syncUsernameMapping(idToken, resolvedName);
      }
      stopIntro();
      onAuthenticated();
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';

      if (mode === 'login' && isValidEmail(loginIdentifier.trim())) {
        try {
          const adminRes = await fetch('/api/admin/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username: loginIdentifier.trim(), password }),
          });
          if (adminRes.ok) {
            const adminData = (await adminRes.json()) as { token?: string; username?: string };
            if (adminData.token) {
              stopIntro();
              onAdminAuthenticated(adminData.token, adminData.username || loginIdentifier.trim());
              return;
            }
          }
        } catch {
          // Fall through to standard Firebase error message
        }
      }

      if (code === 'auth/operation-not-allowed') {
        setProviderHelp(true);
        setErrorMsg(
          mode === 'register'
            ? 'O cadastro com e-mail e senha está temporariamente indisponível. Use sua conta Google para criar sua conta na hora.'
            : 'O acesso com e-mail e senha está temporariamente indisponível. Entre usando sua conta Google.'
        );
      } else if (code === 'auth/email-already-in-use') {
        setErrorMsg(
          'Este e-mail já está cadastrado. Troque para "Já tenho conta" para entrar.'
        );
      } else if (
        code === 'auth/invalid-credential' ||
        code === 'auth/wrong-password' ||
        code === 'auth/user-not-found'
      ) {
        setErrorMsg(
          'E-mail, usuário ou senha incorretos. Confira seus dados e tente novamente.'
        );
      } else {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : 'Não foi possível concluir o acesso. Tente novamente.'
        );
      }
    } finally {
      setLoading(false);
    }
  }

  async function handleGoogleSignIn() {
    setErrorMsg('');
    setProviderHelp(false);
    setLoading(true);
    try {
      const cred = await signInWithPopup(auth, googleProvider);

      const preferredName =
        mode === 'register' && username.trim().length >= LIMITS.USERNAME_MIN
          ? sanitizeText(username, LIMITS.USERNAME_MAX)
          : cred.user.displayName || cred.user.email?.split('@')[0] || 'Capitao';

      // Never disguise post-login profile sync errors as a Google Sign-In failure;
      // App.tsx also ensures user docs exist idempotently once auth state updates.
      try {
        await ensureUserDocuments(
          cred.user.uid,
          preferredName,
          cred.user.email || '',
          notifyGames,
          notifyNewsletter
        );
      } catch (syncErr) {
        console.error('[Google Sign-In] Falha ao sincronizar perfil inicial:', syncErr);
      }

      if (preferredName.length >= LIMITS.USERNAME_MIN) {
        try {
          const idToken = await cred.user.getIdToken();
          await syncUsernameMapping(idToken, preferredName);
        } catch {
          // Non-blocking mapping sync
        }
      }

      stopIntro();
      onAuthenticated();
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      console.error('[Google Sign-In]', code || 'unknown', err);

      if (code === 'auth/popup-blocked') {
        setErrorMsg(
          'O navegador bloqueou a janela do Google. Permita pop-ups para este site e toque novamente.'
        );
      } else if (code === 'auth/unauthorized-domain') {
        setErrorMsg(
          'Este endereço ainda não está autorizado para login Google. Avise o administrador.'
        );
      } else if (code === 'auth/operation-not-allowed') {
        setErrorMsg(
          'O login com Google está desativado no servidor neste momento. Avise o administrador ou use e-mail e senha.'
        );
      } else if (code === 'auth/account-exists-with-different-credential') {
        setErrorMsg(
          'Já existe uma conta cadastrada com este e-mail usando senha. Entre com e-mail e senha.'
        );
      } else if (code === 'auth/user-disabled') {
        setErrorMsg('Esta conta Google foi desativada no sistema.');
      } else if (code === 'auth/network-request-failed') {
        setErrorMsg(
          'Falha de conexão ao tentar abrir o Google. Verifique sua internet e tente novamente.'
        );
      } else if (code === 'auth/web-storage-unsupported') {
        setErrorMsg(
          'Seu navegador bloqueou cookies ou armazenamento necessário para entrar com Google. Desative o bloqueio de cookies ou abra em outro navegador.'
        );
      } else if (code === 'auth/internal-error') {
        setErrorMsg(
          'Erro interno ao abrir o login Google. Recarregue a página ou tente abrir o app fora do modo anônimo/embutido.'
        );
      } else if (code === 'auth/popup-closed-by-user') {
        setErrorMsg(
          'A janela do Google foi fechada antes de concluir o acesso. Toque novamente para escolher sua conta.'
        );
      } else if (code !== 'auth/cancelled-popup-request') {
        setErrorMsg(
          code
            ? `Não foi possível entrar com o Google (${code}). Tente novamente.`
            : 'Não foi possível entrar com o Google neste momento. Tente novamente.'
        );
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-dvh bg-[#0B0E14] text-[#F8FAFC] flex flex-col overflow-x-clip">
      {/* Standard Cross-Platform Top Bar (matches App.tsx across Android, iPhone & Web) */}
      <header className="aura-header-rim sticky top-0 z-30 pt-safe px-safe bg-[#0B0E14]/90 backdrop-blur-xl border-b border-[#232B3A]">
        <div className="max-w-6xl mx-auto h-[52px] sm:h-[64px] px-2.5 sm:px-6 flex items-center justify-between gap-2 sm:gap-4">
          <div className="aura-wordmark whitespace-nowrap shrink-0 select-none pointer-events-none">
            <span className="aura-wordmark-text text-[17px] min-[390px]:text-[21px] sm:text-[28px]">
              {appConfig.appName}
            </span>
            <span className="aura-wordmark-track" aria-hidden="true">
              <span className="aura-wordmark-beam" />
            </span>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={handleToggleSound}
              aria-label={isMuted ? 'Ativar som' : 'Silenciar som'}
              aria-pressed={!isMuted}
              title={isMuted ? 'Ativar som' : 'Silenciar som'}
              className={`min-h-[44px] min-w-[44px] sm:h-[40px] sm:w-[40px] rounded-xl border flex items-center justify-center transition-all cursor-pointer shrink-0 ${
                isMuted
                  ? 'bg-[#151B26] border-[#232B3A] text-[#94A3B8] hover:text-[#F8FAFC] hover:border-[#F5B700]/45'
                  : 'bg-[#151B26] border-[#F5B700]/55 text-[#F5B700] shadow-[0_0_16px_rgba(245,183,0,0.16)]'
              }`}
            >
              {isMuted ? (
                <VolumeX className="w-4 h-4 sm:w-[18px] sm:h-[18px] shrink-0" />
              ) : (
                <Volume2 className="w-4 h-4 sm:w-[18px] sm:h-[18px] shrink-0" />
              )}
            </button>
            <ThemeToggle theme={theme} onChange={setTheme} compact />
          </div>
        </div>
      </header>

      {/* Standard Main Content Container (compact across Android, iPhone & Web) */}
      <main className="flex-1 w-full max-w-6xl mx-auto px-page-safe pt-3 sm:pt-5 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] space-y-3.5 sm:space-y-5">
        {showSponsors ? (
          <SponsorsView
            appName={appConfig.appName}
            onBack={() => {
              setShowSponsors(false);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        ) : (
        <>
        <div className="aura-page-enter grid grid-cols-1 lg:grid-cols-12 gap-3 sm:gap-5 items-stretch">
          {/* Left Anime Key-Visual Arena Card (strictly official black, gold & emerald palette) */}
          <section className="relative lg:col-span-6 min-h-[172px] sm:min-h-[260px] lg:min-h-[520px] rounded-2xl overflow-hidden bg-black border border-[#F5B700]/35 shadow-[0_24px_60px_-20px_rgba(0,0,0,0.7)] flex flex-col justify-between p-3.5 sm:p-6 lg:p-8">
            {/* Anime-styled obsidian & blazing gold stadium artwork */}
            {!heroImgFailed && (
              <img
                src={ARENA_BACKDROP_URL}
                alt="Arena noturna em estilo anime iluminada por aura dourada"
                referrerPolicy="no-referrer"
                onError={() => setHeroImgFailed(true)}
                className="solo-stadium-img absolute inset-0 w-full h-full object-cover object-center select-none pointer-events-none"
              />
            )}

            {/* Measured dark contrast scrims (keeps text WCAG AA+ in both Black & White modes) */}
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-b from-black/75 via-black/35 to-black/92"
            />
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-r from-black/70 via-transparent to-black/55"
            />
            {/* Animated golden mist, anime speed-light sweep & scanline */}
            <div aria-hidden="true" className="solo-mist-layer absolute inset-0 pointer-events-none" />
            <div aria-hidden="true" className="solo-speed-beam" />
            <div aria-hidden="true" className="solo-system-scan" />

            {/* Subtle anime System Window corners around the hero poster */}
            <span aria-hidden="true" className="solo-corner top-3 left-3 border-t-2 border-l-2 rounded-tl-md" />
            <span aria-hidden="true" className="solo-corner top-3 right-3 border-t-2 border-r-2 rounded-tr-md" />
            <span aria-hidden="true" className="solo-corner bottom-3 left-3 border-b-2 border-l-2 rounded-bl-md" />
            <span aria-hidden="true" className="solo-corner bottom-3 right-3 border-b-2 border-r-2 rounded-br-md" />

            {/* Rising Golden & White Anime Embers (pure CSS GPU transform) */}
            <div aria-hidden="true" className="absolute inset-0 overflow-hidden pointer-events-none">
              {AURA_EMBERS.map((ember, idx) => (
                <span
                  key={idx}
                  className="solo-ember"
                  style={
                    {
                      left: ember.left,
                      width: ember.size,
                      height: ember.size,
                      backgroundColor: ember.color,
                      boxShadow: ember.glow,
                      '--ember-dur': ember.dur,
                      '--ember-delay': ember.delay,
                      '--ember-drift': ember.drift,
                    } as React.CSSProperties
                  }
                />
              ))}
            </div>

            {/* Quiet Top Kicker inside poster */}
            <div className="relative z-10 flex items-center gap-2 text-[11px] font-semibold tracking-[0.14em] uppercase text-[#FDE68A]">
              <span>Arena Oficial</span>
              <span aria-hidden="true">·</span>
              <span className="text-[#F5B700]">Futebol de raiz</span>
            </div>

            {/* Center Focal Anchor: Official Brand Crest with Golden Aura Halo */}
            <div className="relative z-10 my-2.5 sm:my-3.5 lg:my-0 flex flex-row sm:flex-col items-center sm:items-start gap-3 sm:gap-5 max-w-lg">
              {!logoImgFailed && (
                <div className="solo-crest-aura isolate shrink-0">
                  <div className="w-14 h-14 sm:w-28 sm:h-28 lg:w-32 lg:h-32 rounded-xl sm:rounded-2xl overflow-hidden bg-black/95 border border-[#F5B700]/75 shadow-[0_18px_48px_rgba(0,0,0,0.92)] ring-1 ring-[#FDE68A]/45">
                    <img
                      src={BRAND_LOGO_URL}
                      alt="Marca oficial AURA FUT"
                      referrerPolicy="no-referrer"
                      onError={() => setLogoImgFailed(true)}
                      className="w-full h-full object-cover scale-[1.06] select-none pointer-events-none"
                    />
                  </div>
                  <span aria-hidden="true" className="solo-corner -top-1.5 -left-1.5 border-t-2 border-l-2 rounded-tl-md" />
                  <span aria-hidden="true" className="solo-corner -bottom-1.5 -right-1.5 border-b-2 border-r-2 rounded-br-md" />
                </div>
              )}

              <div className="space-y-1 sm:space-y-2.5 min-w-0">
                <h1 className="solo-headline-aura font-display text-[23px] min-[390px]:text-[28px] sm:text-4xl lg:text-[54px] font-extrabold tracking-tight leading-[1.02] text-white text-balance">
                  O jogo de rua com aura de estádio.
                </h1>
                <p className="text-xs sm:text-sm text-zinc-100/95 leading-snug sm:leading-relaxed max-w-md">
                  Tabela, próximos jogos, classificação e inscrição do seu time em tempo real para várzea, society e futsal.
                </p>
              </div>
            </div>

            {/* First-fold Clear Dual CTAs (Public Guest vs Login/Create Team) */}
            <div className="relative z-10 flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-3 pb-2 max-w-md">
              {onOpenPublicChampionships && (
                <button
                  type="button"
                  onClick={onOpenPublicChampionships}
                  className="aura-btn-gold min-h-[44px] px-4 rounded-xl text-[#0B0E14] font-extrabold text-xs sm:text-sm flex items-center justify-center gap-2 transition-all cursor-pointer"
                >
                  <span>Ver Campeonatos</span>
                  <ArrowRight className="w-4 h-4 shrink-0" />
                </button>
              )}
              <a
                href="#acesso-conta"
                onClick={(e) => {
                  e.preventDefault();
                  document.getElementById('acesso-conta')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }}
                className="min-h-[44px] px-4 rounded-xl bg-black/65 hover:bg-black/80 border border-white/25 text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-2 backdrop-blur-sm transition-colors cursor-pointer"
              >
                <span>Entrar / Criar Time</span>
              </a>
            </div>

            {/* Bottom Quiet Unboxed Metadata */}
            <div className="relative z-10 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs tracking-wide text-zinc-200/90">
              <span>Várzea</span>
              <span aria-hidden="true">·</span>
              <span>Society</span>
              <span aria-hidden="true">·</span>
              <span>Futsal</span>
              <span aria-hidden="true">·</span>
              <span className="text-[#34D399] font-semibold">Leitura livre sem login</span>
            </div>
          </section>

          {/* Right Form Panel */}
          <section
            id="acesso-conta"
            className="relative lg:col-span-6 flex flex-col justify-center solo-system-frame rounded-2xl bg-[#151B26] p-3.5 sm:p-6 lg:p-8 min-w-0 scroll-mt-16"
          >
            <span aria-hidden="true" className="solo-corner top-0 left-0 border-t-2 border-l-2 rounded-tl-2xl" />
            <span aria-hidden="true" className="solo-corner top-0 right-0 border-t-2 border-r-2 rounded-tr-2xl" />
            <span aria-hidden="true" className="solo-corner bottom-0 left-0 border-b-2 border-l-2 rounded-bl-2xl" />
            <span aria-hidden="true" className="solo-corner bottom-0 right-0 border-b-2 border-r-2 rounded-br-2xl" />

            <div className="w-full max-w-md mx-auto space-y-3 sm:space-y-4">
              <div className="space-y-1">
                <h2 className="font-display text-2xl sm:text-4xl font-extrabold tracking-wide text-[#F8FAFC] text-balance leading-tight">
                  {mode === 'register' ? 'Crie sua conta' : 'Bem-vindo de volta'}
                </h2>
                <p className="text-xs sm:text-sm text-[#94A3B8]">
                  {mode === 'register'
                    ? 'Em menos de 1 minuto você cadastra o clube e acessa os campeonatos.'
                    : 'Entre com seu e-mail ou nome de usuário para acessar seu time.'}
                </p>
              </div>

              {/* Segmented Auth Mode Switch */}
              <div className="grid grid-cols-2 p-1 rounded-xl bg-[#0B0E14] border border-[#232B3A] gap-1">
                <button
                  type="button"
                  disabled={!appConfig.allowNewRegistrations}
                  onClick={() => {
                    setMode('register');
                    setErrorMsg('');
                  }}
                  className={`min-h-[42px] px-2 rounded-lg text-xs sm:text-sm font-bold transition-colors leading-tight disabled:opacity-40 cursor-pointer ${
                    mode === 'register'
                      ? 'bg-[#F5B700] text-[#0B0E14]'
                      : 'text-[#94A3B8] hover:text-[#F8FAFC]'
                  }`}
                >
                  {appConfig.allowNewRegistrations ? 'Criar conta' : 'Cadastros pausados'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setErrorMsg('');
                  }}
                  className={`min-h-[42px] px-2 rounded-lg text-xs sm:text-sm font-bold transition-colors leading-tight cursor-pointer ${
                    mode === 'login'
                      ? 'bg-[#F5B700] text-[#0B0E14]'
                      : 'text-[#94A3B8] hover:text-[#F8FAFC]'
                  }`}
                >
                  Já tenho conta
                </button>
              </div>

              {/* Primary Instant Access via Google (always active on Android, iOS & PC) */}
              <button
                type="button"
                data-google-auth="true"
                disabled={loading}
                onClick={handleGoogleSignIn}
                className="aura-btn-gold w-full min-h-[50px] rounded-xl text-[#0B0E14] font-extrabold text-sm tracking-wide flex items-center justify-center gap-2.5 disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <ShieldCheck className="w-4 h-4 shrink-0" />
                {loading
                  ? 'Conectando...'
                  : mode === 'register'
                  ? 'Criar conta com Google'
                  : 'Entrar com Google'}
              </button>

              <div className="relative flex items-center justify-center py-0.5">
                <div className="border-t border-[#232B3A] w-full" />
                <span className="px-3 text-xs text-[#94A3B8] bg-[#151B26] whitespace-nowrap">
                  ou use e-mail e senha
                </span>
                <div className="border-t border-[#232B3A] w-full" />
              </div>

              <form onSubmit={handleSubmit} className="space-y-4">
                {mode === 'register' ? (
                  <>
                    <div>
                      <label className="block text-xs font-medium text-[#94A3B8] mb-1.5">
                        Nome de usuário ou apelido
                      </label>
                      <div className="relative">
                        <User className="w-4 h-4 text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          required
                          maxLength={LIMITS.USERNAME_MAX}
                          value={username}
                          onChange={(e) => setUsername(e.target.value)}
                          placeholder="Ex.: Lucas_Capitao10"
                          className="w-full min-h-[48px] pl-10 pr-4 rounded-xl bg-[#0B0E14] border border-[#232B3A] text-sm text-[#F8FAFC] placeholder:text-[#94A3B8]/60 focus:outline-none focus:border-[#F5B700] transition-colors"
                        />
                      </div>
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <label className="text-xs font-medium text-[#94A3B8]">
                          E-mail para avisos de jogos
                        </label>
                        {email.length > 3 && (
                          <span
                            className={`text-xs font-medium ${
                              emailReady ? 'text-[#10B981]' : 'text-[#EF4444]'
                            }`}
                          >
                            {emailReady ? 'Válido' : 'Inválido'}
                          </span>
                        )}
                      </div>
                      <div className="relative">
                        <Mail className="w-4 h-4 text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          key="register-email"
                          type="email"
                          required
                          maxLength={LIMITS.EMAIL_MAX}
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="seuemail@dominio.com"
                          className="w-full min-h-[48px] pl-10 pr-4 rounded-xl bg-[#0B0E14] border border-[#232B3A] text-sm text-[#F8FAFC] placeholder:text-[#94A3B8]/60 focus:outline-none focus:border-[#F5B700] transition-colors"
                        />
                      </div>
                    </div>
                  </>
                ) : (
                  <div className="space-y-3">
                    {appConfig.allowNewRegistrations && (
                      <button
                        type="button"
                        onClick={() => {
                          setMode('register');
                          setErrorMsg('');
                        }}
                        className="text-xs font-medium text-[#94A3B8] hover:text-[#F5B700] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <ArrowLeft className="w-3.5 h-3.5" />
                        Voltar para criar conta
                      </button>
                    )}
                    <div>
                      <label className="block text-xs font-medium text-[#94A3B8] mb-1.5">
                        E-mail ou nome de usuário
                      </label>
                      <div className="relative">
                        <User className="w-4 h-4 text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          key="login-identifier"
                          type="text"
                          autoComplete="username"
                          required
                          maxLength={LIMITS.EMAIL_MAX}
                          value={loginIdentifier}
                          onChange={(e) => setLoginIdentifier(e.target.value)}
                          placeholder="seuemail@dominio.com ou seu usuário"
                          className="w-full min-h-[48px] pl-10 pr-4 rounded-xl bg-[#0B0E14] border border-[#232B3A] text-sm text-[#F8FAFC] placeholder:text-[#94A3B8]/60 focus:outline-none focus:border-[#F5B700] transition-colors"
                        />
                      </div>
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-medium text-[#94A3B8] mb-1.5">
                    Senha (mínimo 6 caracteres)
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full min-h-[48px] pl-10 pr-4 rounded-xl bg-[#0B0E14] border border-[#232B3A] text-sm text-[#F8FAFC] placeholder:text-[#94A3B8]/60 focus:outline-none focus:border-[#F5B700] transition-colors"
                    />
                  </div>
                </div>

                {mode === 'register' && (
                  <div className="pt-1 space-y-1">
                    <button
                      type="button"
                      onClick={() => setNotifyGames((v) => !v)}
                      className="w-full min-h-[44px] flex items-center gap-3 text-left text-xs text-[#CBD5E1] hover:text-[#F8FAFC] transition-colors cursor-pointer"
                    >
                      {notifyGames ? (
                        <CheckSquare className="w-[18px] h-[18px] text-[#10B981] shrink-0" />
                      ) : (
                        <Square className="w-[18px] h-[18px] text-[#94A3B8] shrink-0" />
                      )}
                      <span>Receber avisos de jogos, horários e placares</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setNotifyNewsletter((v) => !v)}
                      className="w-full min-h-[44px] flex items-center gap-3 text-left text-xs text-[#CBD5E1] hover:text-[#F8FAFC] transition-colors cursor-pointer"
                    >
                      {notifyNewsletter ? (
                        <CheckSquare className="w-[18px] h-[18px] text-[#10B981] shrink-0" />
                      ) : (
                        <Square className="w-[18px] h-[18px] text-[#94A3B8] shrink-0" />
                      )}
                      <span>Receber novidades de campeonatos da cidade</span>
                    </button>
                  </div>
                )}

                {errorMsg && (
                  <div
                    className={`rounded-xl border p-3.5 text-xs space-y-2.5 ${
                      providerHelp
                        ? 'bg-[#F5B700]/10 border-[#F5B700]/40 text-[#F8FAFC]'
                        : 'bg-[#EF4444]/10 border-[#EF4444]/35 text-[#EF4444]'
                    }`}
                  >
                    <div className="flex items-start gap-2">
                      <AlertCircle
                        className={`w-4 h-4 shrink-0 mt-0.5 ${
                          providerHelp ? 'text-[#F5B700]' : 'text-[#EF4444]'
                        }`}
                      />
                      <span className="leading-relaxed">{errorMsg}</span>
                    </div>
                    {providerHelp && (
                      <button
                        type="button"
                        data-google-auth="true"
                        disabled={loading}
                        onClick={handleGoogleSignIn}
                        className="w-full min-h-[42px] rounded-lg bg-[#F5B700] text-[#0B0E14] font-bold text-xs flex items-center justify-center gap-2 hover:bg-[#D9A300] transition-colors cursor-pointer disabled:opacity-60"
                      >
                        <ShieldCheck className="w-4 h-4 shrink-0" />
                        {mode === 'register'
                          ? 'Criar conta com Google agora'
                          : 'Entrar com Google agora'}
                      </button>
                    )}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full min-h-[48px] rounded-xl bg-[#0B0E14] border border-[#232B3A] text-sm font-bold text-[#F8FAFC] flex items-center justify-center gap-2 hover:border-[#F5B700]/75 hover:bg-[#F5B700]/10 active:scale-[0.99] transition-all disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {loading
                    ? 'Entrando...'
                    : mode === 'register'
                    ? 'Criar conta com e-mail'
                    : 'Entrar com e-mail'}
                  <ArrowRight className="w-4 h-4 text-[#F5B700]" />
                </button>
              </form>

              {onOpenPublicChampionships && (
                <div className="pt-3 border-t border-[#232B3A]/70">
                  <button
                    type="button"
                    onClick={onOpenPublicChampionships}
                    className="w-full min-h-[44px] rounded-xl bg-[#0B0E14]/70 border border-[#F5B700]/30 text-xs font-semibold text-[#F5B700] hover:bg-[#F5B700]/10 flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    Ver tabelas e jogos sem login
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          </section>
        </div>

        {/* Official Sponsors Card & Quiet Footer matching standard page rhythm */}
        <SponsorMarquee
          variant="auth"
          appName={appConfig.appName}
          onOpenSponsors={() => {
            setShowSponsors(true);
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
        />

        <footer className="text-center text-xs text-[#94A3B8] pt-4 mt-1 border-t border-[#232B3A]/70 pb-2">
          {appConfig.appName} · Futebol de raiz com gestão organizada
        </footer>
        </>
        )}
      </main>
    </div>
  );
}
