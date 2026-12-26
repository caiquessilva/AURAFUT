import React, { useState } from 'react';
import { doc, serverTimestamp, updateDoc, writeBatch } from 'firebase/firestore';
import { Upload, Palette, CalendarClock, Check, ArrowLeft, Plus, X } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  generateSafeId,
  LIMITS,
  resizeCrestImageToDataUrl,
  sanitizeCrestBuilder,
  sanitizeSocialHandle,
  sanitizeText,
} from '../lib/validation';
import {
  CrestBuilderConfig,
  CrestIcon,
  CrestShape,
  DAYS_OF_WEEK,
  DEFAULT_CREST_BUILDER,
  Modality,
  MODALITY_LABELS,
  Team,
} from '../types';
import { CrestAvatar } from './CrestAvatar';
import { PlaceVenuePicker } from './PlaceVenuePicker';
import { BrazilCityPicker } from './BrazilCityPicker';

interface TeamSetupViewProps {
  uid: string;
  username: string;
  existingTeam?: Team | null;
  onSaved: (team: Team) => void | Promise<void>;
  onCancel?: () => void;
  cancelLabel?: string;
}

const COLOR_PRESETS = [
  '#10B981',
  '#0F172A',
  '#991B1B',
  '#1D4ED8',
  '#7C2D12',
  '#4C1D95',
  '#0B0E14',
  '#F5B700',
  '#F8FAFC',
];

const SHAPES: { key: CrestShape; label: string }[] = [
  { key: 'shield', label: 'Clássico' },
  { key: 'crest', label: 'Taça' },
  { key: 'hexagon', label: 'Hexágono' },
  { key: 'circle', label: 'Redondo' },
];

const ICONS: { key: CrestIcon; label: string }[] = [
  { key: 'ball', label: 'Bola' },
  { key: 'star', label: 'Estrela' },
  { key: 'crown', label: 'Coroa' },
  { key: 'bolt', label: 'Raio' },
  { key: 'flame', label: 'Chama' },
  { key: 'shield', label: 'Escudo' },
];

interface DayTimeEntry {
  id: string;
  dayKey: string;
  start: string;
  end: string;
}

const LEGACY_PERIOD_TIMES: Record<string, { start: string; end: string }> = {
  manha: { start: '08:00', end: '12:00' },
  tarde: { start: '13:00', end: '18:00' },
  noite: { start: '19:00', end: '22:00' },
};

function parseAvailabilityToEntries(slots: string[]): DayTimeEntry[] {
  const result: DayTimeEntry[] = [];
  slots.forEach((raw, idx) => {
    const sepIdx = raw.indexOf(':');
    if (sepIdx === -1) return;
    const dayKey = raw.slice(0, sepIdx);
    const rest = raw.slice(sepIdx + 1);
    if (!DAYS_OF_WEEK.some((d) => d.key === dayKey)) return;

    const legacy = LEGACY_PERIOD_TIMES[rest];
    if (legacy) {
      result.push({ id: `${dayKey}-${idx}-${rest}`, dayKey, start: legacy.start, end: legacy.end });
      return;
    }

    const matchRange = rest.match(/^(\d{2}:\d{2})-(\d{2}:\d{2})$/);
    if (matchRange) {
      result.push({ id: `${dayKey}-${idx}-${rest}`, dayKey, start: matchRange[1], end: matchRange[2] });
      return;
    }

    const matchSingle = rest.match(/^(\d{2}:\d{2})$/);
    if (matchSingle) {
      result.push({ id: `${dayKey}-${idx}-${rest}`, dayKey, start: matchSingle[1], end: '' });
    }
  });
  return result;
}

function serializeEntriesToAvailability(entries: DayTimeEntry[]): string[] {
  const unique = new Set<string>();
  const out: string[] = [];
  for (const e of entries) {
    const startOk = /^\d{2}:\d{2}$/.test(e.start);
    if (!startOk) continue;
    const endOk = /^\d{2}:\d{2}$/.test(e.end) && e.end > e.start;
    const slot = endOk ? `${e.dayKey}:${e.start}-${e.end}` : `${e.dayKey}:${e.start}`;
    if (!unique.has(slot)) {
      unique.add(slot);
      out.push(slot);
    }
    if (out.length >= LIMITS.AVAILABILITY_MAX) break;
  }
  return out;
}

export function TeamSetupView({
  uid,
  username,
  existingTeam,
  onSaved,
  onCancel,
  cancelLabel,
}: TeamSetupViewProps) {
  const isEditing = Boolean(existingTeam);

  const [name, setName] = useState(existingTeam?.name || '');
  const [city, setCity] = useState(existingTeam?.city || '');
  const [bio, setBio] = useState(existingTeam?.bio || '');
  const [preferredFormat, setPreferredFormat] = useState<Modality>(
    existingTeam?.preferredFormat || 'society'
  );
  const [crestType, setCrestType] = useState<'builder' | 'upload'>(
    existingTeam?.crestType || 'builder'
  );
  const [crestImageUrl, setCrestImageUrl] = useState(existingTeam?.crestImageUrl || '');
  const [crestBuilder, setCrestBuilder] = useState<CrestBuilderConfig>(
    existingTeam?.crestBuilder || DEFAULT_CREST_BUILDER
  );
  const [timeEntries, setTimeEntries] = useState<DayTimeEntry[]>(() =>
    parseAvailabilityToEntries(existingTeam?.availability || ['sab:15:00-18:00', 'dom:09:00-12:00'])
  );
  const [availabilityNote, setAvailabilityNote] = useState(
    existingTeam?.availabilityNote || ''
  );
  const [homeVenue, setHomeVenue] = useState(existingTeam?.homeVenue || '');
  const [homePlaceId, setHomePlaceId] = useState(existingTeam?.homePlaceId || '');
  const [homeLat, setHomeLat] = useState<number | undefined>(existingTeam?.homeLat);
  const [homeLng, setHomeLng] = useState<number | undefined>(existingTeam?.homeLng);
  const [instagram, setInstagram] = useState(existingTeam?.instagram || '');
  const [facebook, setFacebook] = useState(existingTeam?.facebook || '');
  const [twitter, setTwitter] = useState(existingTeam?.twitter || '');

  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  function makeEntryId(dayKey: string) {
    return `${dayKey}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  }

  function toggleDaySelection(dayKey: string) {
    setTimeEntries((prev) => {
      const hasDay = prev.some((e) => e.dayKey === dayKey);
      if (hasDay) {
        return prev.filter((e) => e.dayKey !== dayKey);
      }
      if (prev.length >= LIMITS.AVAILABILITY_MAX) return prev;
      const isWeekend = dayKey === 'sab' || dayKey === 'dom';
      return [
        ...prev,
        {
          id: makeEntryId(dayKey),
          dayKey,
          start: isWeekend ? '15:00' : '20:00',
          end: isWeekend ? '17:00' : '22:00',
        },
      ];
    });
  }

  function addTimeSlotForDay(dayKey: string) {
    setTimeEntries((prev) => {
      if (prev.length >= LIMITS.AVAILABILITY_MAX) return prev;
      return [
        ...prev,
        { id: makeEntryId(dayKey), dayKey, start: '09:00', end: '11:00' },
      ];
    });
  }

  function updateTimeEntry(id: string, field: 'start' | 'end', value: string) {
    setTimeEntries((prev) =>
      prev.map((e) => (e.id === id ? { ...e, [field]: value } : e))
    );
  }

  function removeTimeEntry(id: string) {
    setTimeEntries((prev) => prev.filter((e) => e.id !== id));
  }

  function applyPreset(preset: Array<{ dayKey: string; start: string; end: string }>) {
    setTimeEntries(
      preset.map((p, idx) => ({
        id: `${p.dayKey}-preset-${idx}-${Date.now().toString(36)}`,
        dayKey: p.dayKey,
        start: p.start,
        end: p.end,
      }))
    );
  }

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg('');
    try {
      const dataUrl = await resizeCrestImageToDataUrl(file);
      setCrestImageUrl(dataUrl);
      setCrestType('upload');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao processar logo.');
    }
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg('');

    const cleanName = sanitizeText(name, LIMITS.TEAM_NAME_MAX);
    const cleanCity = sanitizeText(city, LIMITS.CITY_MAX);
    const cleanBio = sanitizeText(bio, LIMITS.BIO_MAX);
    const cleanNote = sanitizeText(availabilityNote, LIMITS.AVAILABILITY_NOTE_MAX);

    if (cleanName.length < LIMITS.TEAM_NAME_MIN) {
      setErrorMsg('Digite o nome completo do seu time (mínimo 2 caracteres).');
      return;
    }
    if (cleanCity.length < LIMITS.CITY_MIN) {
      setErrorMsg('Informe a cidade-sede onde o time manda seus jogos.');
      return;
    }
    if (cleanBio.length < LIMITS.BIO_MIN) {
      setErrorMsg('Escreva uma biografia com pelo menos 10 caracteres apresentando o clube.');
      return;
    }
    if (crestType === 'upload' && crestImageUrl.length < 20) {
      setErrorMsg('Envie uma imagem para o brasão ou use o Estúdio de Brasão.');
      return;
    }
    const serializedAvailability = serializeEntriesToAvailability(timeEntries);
    if (serializedAvailability.length < LIMITS.AVAILABILITY_MIN) {
      setErrorMsg('Escolha pelo menos um dia e informe o horário disponível para jogar.');
      return;
    }

    const sanitizedBuilder = sanitizeCrestBuilder(crestBuilder, cleanName.slice(0, 3));
    const cleanHomeVenue = sanitizeText(homeVenue, 100);
    const cleanHomePlaceId = sanitizeText(homePlaceId, 160);
    const hasHomeCoords =
      typeof homeLat === 'number' &&
      Number.isFinite(homeLat) &&
      typeof homeLng === 'number' &&
      Number.isFinite(homeLng);
    const venueFields = {
      ...(cleanHomeVenue ? { homeVenue: cleanHomeVenue } : { homeVenue: '' }),
      ...(cleanHomePlaceId ? { homePlaceId: cleanHomePlaceId } : { homePlaceId: '' }),
      ...(hasHomeCoords ? { homeLat, homeLng } : {}),
    };
    const socialFields = {
      instagram: sanitizeSocialHandle(instagram),
      facebook: sanitizeSocialHandle(facebook),
      twitter: sanitizeSocialHandle(twitter),
    };

    setSaving(true);
    try {
      if (isEditing && existingTeam) {
        const teamRef = doc(db, 'teams', existingTeam.id);
        const updatedPayload = {
          name: cleanName,
          city: cleanCity,
          bio: cleanBio,
          preferredFormat,
          crestType,
          crestImageUrl: crestType === 'upload' ? crestImageUrl : '',
          crestBuilder: sanitizedBuilder,
          availability: serializedAvailability,
          availabilityNote: cleanNote,
          ...socialFields,
          ...venueFields,
        };
        await updateDoc(teamRef, {
          ...updatedPayload,
          updatedAt: serverTimestamp(),
        });
        await onSaved({
          ...existingTeam,
          ...updatedPayload,
        });
      } else {
        const newTeamId = generateSafeId('team');
        const batch = writeBatch(db);
        const teamRef = doc(db, 'teams', newTeamId);
        const userRef = doc(db, 'users', uid);

        const newTeamData = {
          ownerId: uid,
          name: cleanName,
          city: cleanCity,
          bio: cleanBio,
          preferredFormat,
          crestType,
          crestImageUrl: crestType === 'upload' ? crestImageUrl : '',
          crestBuilder: sanitizedBuilder,
          availability: serializedAvailability,
          availabilityNote: cleanNote,
          ...socialFields,
          ...venueFields,
        };

        batch.set(teamRef, {
          ...newTeamData,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        batch.update(userRef, {
          teamId: newTeamId,
          updatedAt: serverTimestamp(),
        });

        await batch.commit();
        await onSaved({
          id: newTeamId,
          ...newTeamData,
        });
      }
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Não foi possível salvar o time.';
      setErrorMsg(
        msg.includes('permission') || msg.includes('Missing or insufficient')
          ? 'Permissão recusada ao salvar o time. Verifique se os campos estão preenchidos corretamente e tente novamente.'
          : msg
      );
      try {
        handleFirestoreError(
          err,
          isEditing ? OperationType.UPDATE : OperationType.CREATE,
          isEditing && existingTeam ? `teams/${existingTeam.id}` : 'teams'
        );
      } catch {
        // Error already logged by handleFirestoreError and surfaced via setErrorMsg
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="min-h-dvh bg-[#0B0E14] text-[#F8FAFC] pb-[calc(7rem+env(safe-area-inset-bottom,0px))]">
      {onCancel && (
        <header className="sticky top-0 z-30 pt-safe px-safe bg-[#0B0E14]/90 backdrop-blur-md border-b border-[#232B3A]">
          <div className="max-w-4xl mx-auto h-[58px] sm:h-[64px] px-3.5 sm:px-6 flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={onCancel}
              className="min-h-[40px] px-3.5 rounded-xl bg-[#151B26] border border-[#232B3A] text-xs sm:text-sm font-semibold text-[#F8FAFC] flex items-center gap-2 hover:border-[#F5B700]/60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4 text-[#F5B700]" />
              {cancelLabel || (isEditing ? 'Voltar para Página Inicial' : 'Voltar')}
            </button>
            <div className="flex items-center gap-2 truncate">
              <span className="font-display text-lg font-bold text-[#F8FAFC] truncate">
                {isEditing ? 'Editar Clube' : 'Cadastro do Clube'}
              </span>
              <span className="px-2 py-0.5 rounded bg-[#F5B700]/15 border border-[#F5B700]/45 text-[11px] font-extrabold tracking-[0.12em] text-[#F5B700] whitespace-nowrap">
                AURA PRO
              </span>
            </div>
          </div>
        </header>
      )}

      <div className="max-w-4xl mx-auto px-page-safe pt-4 sm:pt-6">
        <div className="flex items-center justify-between gap-4 mb-6">
          <div>
            <div className="flex items-center gap-2">
              <p className="text-xs font-semibold text-[#F5B700]">
                {isEditing ? 'Editar Clube' : `Bem-vindo, ${username}`}
              </p>
              <span className="px-1.5 py-0.5 rounded bg-[#F5B700]/15 border border-[#F5B700]/45 text-[11px] font-extrabold tracking-wider text-[#F5B700] whitespace-nowrap">
                AURA PRO
              </span>
            </div>
            <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-wide text-[#F8FAFC] text-balance">
              {isEditing ? 'Atualizar Dados do Time' : 'Cadastre Seu Time'}
            </h1>
            <p className="text-sm text-[#94A3B8] mt-1">
              Monte a identidade oficial do clube para ativar seu card AURA PRO e participar de campeonatos.
            </p>
          </div>
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="hidden sm:flex min-h-[44px] px-4 rounded-xl bg-[#151B26] border border-[#232B3A] text-sm font-medium text-[#F8FAFC] items-center gap-2 hover:border-[#F5B700]/50 whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
              {cancelLabel || 'Voltar'}
            </button>
          )}
        </div>

        <form onSubmit={handleSave} className="space-y-6">
          {/* Crest / Logo Section */}
          <section className="rounded-2xl bg-[#151B26] border border-[#232B3A] p-5 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-xl font-bold text-[#F8FAFC]">
                  Brasão ou Logo do Time
                </h2>
                <p className="text-xs text-[#94A3B8]">
                  Envie uma imagem pronta ou crie seu escudo personalizado na hora.
                </p>
              </div>
              <div className="grid grid-cols-2 p-1 rounded-xl bg-[#0B0E14] border border-[#232B3A] shrink-0">
                <button
                  type="button"
                  onClick={() => setCrestType('builder')}
                  className={`min-h-[40px] px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 ${
                    crestType === 'builder'
                      ? 'bg-[#F5B700] text-[#0B0E14]'
                      : 'text-[#94A3B8] hover:text-[#F8FAFC]'
                  }`}
                >
                  <Palette className="w-3.5 h-3.5" />
                  Estúdio SVG
                </button>
                <button
                  type="button"
                  onClick={() => setCrestType('upload')}
                  className={`min-h-[40px] px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 ${
                    crestType === 'upload'
                      ? 'bg-[#F5B700] text-[#0B0E14]'
                      : 'text-[#94A3B8] hover:text-[#F8FAFC]'
                  }`}
                >
                  <Upload className="w-3.5 h-3.5" />
                  Enviar Logo
                </button>
              </div>
            </div>

            <div className="flex flex-col md:flex-row items-center gap-6">
              <div className="flex flex-col items-center gap-2 shrink-0">
                <CrestAvatar
                  crestType={crestType}
                  crestImageUrl={crestImageUrl}
                  crestBuilder={{
                    ...crestBuilder,
                    initials:
                      crestBuilder.initials ||
                      name.slice(0, 3).toUpperCase() ||
                      'AURA',
                  }}
                  teamName={name || 'Seu Time'}
                  size="xl"
                />
                <span className="text-xs text-[#94A3B8]">Prévia oficial</span>
              </div>

              {crestType === 'upload' ? (
                <div className="flex-1 w-full space-y-3">
                  <label className="w-full min-h-[112px] rounded-xl border border-dashed border-[#232B3A] bg-[#0B0E14]/70 flex flex-col items-center justify-center p-4 cursor-pointer hover:border-[#F5B700] transition-colors text-center">
                    <Upload className="w-6 h-6 text-[#F5B700] mb-2" />
                    <span className="text-sm font-medium text-[#F8FAFC]">
                      Toque para escolher o brasão (PNG, JPG ou WebP)
                    </span>
                    <span className="text-xs text-[#94A3B8] mt-1">
                      Ajustado automaticamente em formato quadrado
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleFileChange}
                      className="hidden"
                    />
                  </label>
                </div>
              ) : (
                <div className="flex-1 w-full space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs text-[#94A3B8] mb-1">
                        Sigla no escudo (até 4 letras)
                      </label>
                      <input
                        type="text"
                        maxLength={4}
                        value={crestBuilder.initials}
                        onChange={(e) =>
                          setCrestBuilder((prev) => ({
                            ...prev,
                            initials: e.target.value.toUpperCase().slice(0, 4),
                          }))
                        }
                        placeholder="Ex.: AURA"
                        className="w-full min-h-[44px] px-3 rounded-xl bg-[#0B0E14] border border-[#232B3A] text-sm font-mono uppercase text-[#F8FAFC] focus:outline-none focus:border-[#F5B700]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-[#94A3B8] mb-1">
                        Formato do escudo
                      </label>
                      <div className="grid grid-cols-4 gap-1.5">
                        {SHAPES.map((s) => (
                          <button
                            key={s.key}
                            type="button"
                            onClick={() =>
                              setCrestBuilder((prev) => ({ ...prev, shape: s.key }))
                            }
                            className={`min-h-[44px] rounded-lg text-[11px] font-semibold border transition-colors ${
                              crestBuilder.shape === s.key
                                ? 'bg-[#F5B700] border-[#F5B700] text-[#0B0E14]'
                                : 'bg-[#0B0E14] border-[#232B3A] text-[#94A3B8] hover:text-[#F8FAFC]'
                            }`}
                          >
                            {s.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs text-[#94A3B8] mb-1.5">Símbolo central</label>
                    <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                      {ICONS.map((ic) => (
                        <button
                          key={ic.key}
                          type="button"
                          onClick={() =>
                            setCrestBuilder((prev) => ({ ...prev, icon: ic.key }))
                          }
                          className={`min-h-[44px] rounded-lg text-xs font-semibold border transition-colors ${
                            crestBuilder.icon === ic.key
                              ? 'bg-[#F5B700] border-[#F5B700] text-[#0B0E14]'
                              : 'bg-[#0B0E14] border-[#232B3A] text-[#94A3B8] hover:text-[#F8FAFC]'
                          }`}
                        >
                          {ic.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-3">
                    <div>
                      <span className="block text-xs text-[#94A3B8] mb-1.5">Cor 1</span>
                      <div className="flex flex-wrap gap-1.5">
                        {COLOR_PRESETS.slice(0, 6).map((c) => (
                          <button
                            key={`p-${c}`}
                            type="button"
                            onClick={() =>
                              setCrestBuilder((prev) => ({ ...prev, primaryColor: c }))
                            }
                            style={{ backgroundColor: c }}
                            aria-label={`Cor primária ${c}`}
                            className={`w-7 h-7 rounded-lg border-2 ${
                              crestBuilder.primaryColor === c
                                ? 'border-[#F5B700] scale-105'
                                : 'border-[#232B3A]'
                            }`}
                          />
                        ))}
                      </div>
                    </div>
                    <div>
                      <span className="block text-xs text-[#94A3B8] mb-1.5">Cor 2</span>
                      <div className="flex flex-wrap gap-1.5">
                        {COLOR_PRESETS.slice(2, 8).map((c) => (
                          <button
                            key={`s-${c}`}
                            type="button"
                            onClick={() =>
                              setCrestBuilder((prev) => ({ ...prev, secondaryColor: c }))
                            }
                            style={{ backgroundColor: c }}
                            aria-label={`Cor secundária ${c}`}
                            className={`w-7 h-7 rounded-lg border-2 ${
                              crestBuilder.secondaryColor === c
                                ? 'border-[#F5B700] scale-105'
                                : 'border-[#232B3A]'
                            }`}
                          />
                        ))}
                      </div>
                    </div>
                    <div>
                      <span className="block text-xs text-[#94A3B8] mb-1.5">Detalhe</span>
                      <div className="flex flex-wrap gap-1.5">
                        {['#F5B700', '#10B981', '#F8FAFC', '#38BDF8', '#EF4444'].map((c) => (
                          <button
                            key={`a-${c}`}
                            type="button"
                            onClick={() =>
                              setCrestBuilder((prev) => ({ ...prev, accentColor: c }))
                            }
                            style={{ backgroundColor: c }}
                            aria-label={`Cor de destaque ${c}`}
                            className={`w-7 h-7 rounded-lg border-2 ${
                              crestBuilder.accentColor === c
                                ? 'border-[#F5B700] scale-105'
                                : 'border-[#232B3A]'
                            }`}
                          />
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </section>

          {/* Club Identity & Location */}
          <section className="rounded-2xl bg-[#151B26] border border-[#232B3A] p-5 space-y-4">
            <h2 className="font-display text-xl font-bold text-[#F8FAFC]">Identidade do Clube</h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#94A3B8] mb-1.5">
                  Nome do time
                </label>
                <input
                  type="text"
                  required
                  maxLength={LIMITS.TEAM_NAME_MAX}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ex.: Real Vila Nova FC"
                  className="w-full min-h-[48px] px-4 rounded-xl bg-[#0B0E14] border border-[#232B3A] text-sm text-[#F8FAFC] placeholder:text-[#94A3B8]/60 focus:outline-none focus:border-[#F5B700]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#94A3B8] mb-1.5">
                  Cidade-sede (filtre cidades do Brasil ou digite)
                </label>
                <BrazilCityPicker
                  required
                  maxLength={LIMITS.CITY_MAX}
                  value={city}
                  onChange={setCity}
                  placeholder="Ex.: São Paulo - SP"
                  inputClassName="w-full min-h-[48px] pl-9 pr-16 rounded-xl bg-[#0B0E14] border border-[#232B3A] text-sm text-[#F8FAFC] placeholder:text-[#94A3B8]/60 focus:outline-none focus:border-[#F5B700]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#94A3B8] mb-1.5">
                Campo ou Arena de Mando (opcional · Google Maps)
              </label>
              <PlaceVenuePicker
                mode="venue"
                maxLength={100}
                value={homeVenue}
                onChangeText={(next) => {
                  setHomeVenue(next);
                  if (!next.trim()) {
                    setHomePlaceId('');
                    setHomeLat(undefined);
                    setHomeLng(undefined);
                  }
                }}
                hasCoordinates={
                  typeof homeLat === 'number' && typeof homeLng === 'number'
                }
                onClearCoordinates={() => {
                  setHomePlaceId('');
                  setHomeLat(undefined);
                  setHomeLng(undefined);
                }}
                onSelectPlace={(v) => {
                  setHomeVenue(v.label.slice(0, 100));
                  setHomePlaceId(v.placeId);
                  setHomeLat(v.lat);
                  setHomeLng(v.lng);
                  if (!city.trim() && v.cityCandidate) {
                    setCity(v.cityCandidate.slice(0, LIMITS.CITY_MAX));
                  }
                }}
                placeholder="Ex.: Arena Palestra, Parque do Ibirapuera..."
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#94A3B8] mb-1.5">
                Modalidade principal
              </label>
              <div className="grid grid-cols-3 gap-2">
                {(['campo', 'society', 'futsal'] as Modality[]).map((mod) => (
                  <button
                    key={mod}
                    type="button"
                    onClick={() => setPreferredFormat(mod)}
                    className={`min-h-[44px] px-3 rounded-xl text-xs sm:text-sm font-bold border transition-colors whitespace-nowrap shrink-0 ${
                      preferredFormat === mod
                        ? 'bg-[#F5B700] text-[#0B0E14] border-[#F5B700]'
                        : 'bg-[#0B0E14] text-[#94A3B8] border-[#232B3A] hover:text-[#F8FAFC]'
                    }`}
                  >
                    {MODALITY_LABELS[mod].replace('Futebol ', '')}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-medium text-[#94A3B8]">
                  Biografia do time (mínimo 10 caracteres)
                </label>
                <span
                  className={`text-xs font-mono tabular-nums ${
                    bio.trim().length > 0 && bio.trim().length < LIMITS.BIO_MIN
                      ? 'text-[#F5B700]'
                      : 'text-[#94A3B8]'
                  }`}
                >
                  {bio.length}/{LIMITS.BIO_MAX}
                </span>
              </div>
              <textarea
                required
                minLength={LIMITS.BIO_MIN}
                rows={3}
                maxLength={LIMITS.BIO_MAX}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="Conte a história do clube, estilo de jogo, ano de fundação e mando de campo..."
                className="w-full p-3.5 rounded-xl bg-[#0B0E14] border border-[#232B3A] text-sm text-[#F8FAFC] placeholder:text-[#94A3B8]/60 focus:outline-none focus:border-[#F5B700] resize-none"
              />
            </div>

            <div className="pt-2 border-t border-[#232B3A] space-y-2.5">
              <label className="block text-xs font-medium text-[#94A3B8]">
                Redes Sociais do Time (opcional · @usuario ou link completo)
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <span className="block text-[10px] font-bold text-[#E1306C] mb-1">
                    Instagram
                  </span>
                  <input
                    type="text"
                    maxLength={LIMITS.SOCIAL_MAX}
                    value={instagram}
                    onChange={(e) => setInstagram(e.target.value)}
                    placeholder="@timedovale ou https://..."
                    className="w-full min-h-[42px] px-3 rounded-xl bg-[#0B0E14] border border-[#232B3A] text-xs text-[#F8FAFC] placeholder:text-[#94A3B8]/60 focus:outline-none focus:border-[#F5B700]"
                  />
                </div>
                <div>
                  <span className="block text-[10px] font-bold text-[#38BDF8] mb-1">
                    Facebook
                  </span>
                  <input
                    type="text"
                    maxLength={LIMITS.SOCIAL_MAX}
                    value={facebook}
                    onChange={(e) => setFacebook(e.target.value)}
                    placeholder="pagina.time ou https://..."
                    className="w-full min-h-[42px] px-3 rounded-xl bg-[#0B0E14] border border-[#232B3A] text-xs text-[#F8FAFC] placeholder:text-[#94A3B8]/60 focus:outline-none focus:border-[#F5B700]"
                  />
                </div>
                <div>
                  <span className="block text-[10px] font-bold text-[#F8FAFC] mb-1">
                    Twitter / X
                  </span>
                  <input
                    type="text"
                    maxLength={LIMITS.SOCIAL_MAX}
                    value={twitter}
                    onChange={(e) => setTwitter(e.target.value)}
                    placeholder="@timedovale ou https://..."
                    className="w-full min-h-[42px] px-3 rounded-xl bg-[#0B0E14] border border-[#232B3A] text-xs text-[#F8FAFC] placeholder:text-[#94A3B8]/60 focus:outline-none focus:border-[#F5B700]"
                  />
                </div>
              </div>
            </div>
          </section>

          {/* Easy Day Selector + Custom Time Picker */}
          <section className="rounded-2xl bg-[#151B26] border border-[#232B3A] p-5 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-lg sm:text-xl font-bold text-[#F8FAFC] flex items-center gap-2">
                  <CalendarClock className="w-4 h-4 text-[#10B981]" />
                  Dias e Horários Disponíveis
                </h2>
                <p className="text-[11px] text-[#94A3B8] mt-0.5">
                  Escolha o dia e digite ou selecione o horário exato em que seu time pode jogar.
                </p>
              </div>
              <span className="text-[11px] font-mono tabular-nums text-[#10B981] shrink-0">
                {timeEntries.length} {timeEntries.length === 1 ? 'horário' : 'horários'}
              </span>
            </div>

            {/* Quick Presets */}
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() =>
                  applyPreset([
                    { dayKey: 'sab', start: '15:00', end: '18:00' },
                    { dayKey: 'dom', start: '09:00', end: '12:00' },
                  ])
                }
                className="min-h-[32px] px-2.5 rounded-lg bg-[#0B0E14] border border-[#232B3A] hover:border-[#F5B700]/60 text-[11px] font-semibold text-[#CBD5E1] hover:text-[#F8FAFC] transition-colors"
              >
                Sáb e Dom
              </button>
              <button
                type="button"
                onClick={() =>
                  applyPreset([{ dayKey: 'sab', start: '14:00', end: '18:00' }])
                }
                className="min-h-[32px] px-2.5 rounded-lg bg-[#0B0E14] border border-[#232B3A] hover:border-[#F5B700]/60 text-[11px] font-semibold text-[#CBD5E1] hover:text-[#F8FAFC] transition-colors"
              >
                Só Sábados
              </button>
              <button
                type="button"
                onClick={() =>
                  applyPreset([{ dayKey: 'dom', start: '09:00', end: '13:00' }])
                }
                className="min-h-[32px] px-2.5 rounded-lg bg-[#0B0E14] border border-[#232B3A] hover:border-[#F5B700]/60 text-[11px] font-semibold text-[#CBD5E1] hover:text-[#F8FAFC] transition-colors"
              >
                Só Domingos
              </button>
              {timeEntries.length > 0 && (
                <button
                  type="button"
                  onClick={() => setTimeEntries([])}
                  className="min-h-[32px] px-2.5 rounded-lg text-[11px] font-semibold text-[#94A3B8] hover:text-[#EF4444] transition-colors ml-auto"
                >
                  Limpar
                </button>
              )}
            </div>

            {/* Day Pill Selector */}
            <div className="grid grid-cols-7 gap-1.5">
              {DAYS_OF_WEEK.map((day) => {
                const active = timeEntries.some((e) => e.dayKey === day.key);
                return (
                  <button
                    key={day.key}
                    type="button"
                    onClick={() => toggleDaySelection(day.key)}
                    aria-pressed={active}
                    className={`min-h-[40px] rounded-xl border text-xs font-bold transition-colors ${
                      active
                        ? 'bg-[#10B981]/20 border-[#10B981] text-[#10B981]'
                        : 'bg-[#0B0E14] border-[#232B3A] text-[#94A3B8] hover:text-[#F8FAFC]'
                    }`}
                  >
                    {day.label}
                  </button>
                );
              })}
            </div>

            {/* Custom Time Rows per Selected Day */}
            {timeEntries.length === 0 ? (
              <div className="rounded-xl bg-[#0B0E14] border border-dashed border-[#232B3A] p-4 text-center text-xs text-[#94A3B8]">
                Toque em um ou mais dias acima para definir os horários de jogo.
              </div>
            ) : (
              <div className="space-y-2">
                {DAYS_OF_WEEK.filter((d) =>
                  timeEntries.some((e) => e.dayKey === d.key)
                ).map((day) => {
                  const dayRows = timeEntries.filter((e) => e.dayKey === day.key);
                  return (
                    <div
                      key={day.key}
                      className="rounded-xl bg-[#0B0E14] border border-[#232B3A] p-3 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[#F8FAFC]">
                          {day.full}
                        </span>
                        {timeEntries.length < LIMITS.AVAILABILITY_MAX && (
                          <button
                            type="button"
                            onClick={() => addTimeSlotForDay(day.key)}
                            className="text-[11px] font-semibold text-[#F5B700] hover:underline inline-flex items-center gap-1"
                          >
                            <Plus className="w-3 h-3" />
                            Outro horário
                          </button>
                        )}
                      </div>

                      <div className="space-y-1.5">
                        {dayRows.map((entry) => (
                          <div
                            key={entry.id}
                            className="flex items-center gap-2"
                          >
                            <input
                              type="time"
                              value={entry.start}
                              onChange={(e) =>
                                updateTimeEntry(entry.id, 'start', e.target.value)
                              }
                              aria-label={`Horário inicial de ${day.full}`}
                              className="flex-1 min-w-0 min-h-[40px] px-2.5 rounded-lg bg-[#151B26] border border-[#232B3A] text-xs font-mono text-[#F8FAFC] focus:outline-none focus:border-[#F5B700]"
                            />
                            <span className="text-[11px] text-[#94A3B8] shrink-0">
                              até
                            </span>
                            <input
                              type="time"
                              value={entry.end}
                              onChange={(e) =>
                                updateTimeEntry(entry.id, 'end', e.target.value)
                              }
                              aria-label={`Horário final opcional de ${day.full}`}
                              className="flex-1 min-w-0 min-h-[40px] px-2.5 rounded-lg bg-[#151B26] border border-[#232B3A] text-xs font-mono text-[#F8FAFC] focus:outline-none focus:border-[#F5B700]"
                            />
                            <button
                              type="button"
                              onClick={() => removeTimeEntry(entry.id)}
                              aria-label={`Remover horário de ${day.full}`}
                              className="min-h-[38px] min-w-[38px] rounded-lg bg-[#151B26] border border-[#232B3A] hover:border-[#EF4444]/60 text-[#94A3B8] hover:text-[#EF4444] flex items-center justify-center shrink-0 transition-colors"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-[#94A3B8] mb-1.5">
                Observação de horário / campo (opcional)
              </label>
              <input
                type="text"
                maxLength={LIMITS.AVAILABILITY_NOTE_MAX}
                value={availabilityNote}
                onChange={(e) => setAvailabilityNote(e.target.value)}
                placeholder="Ex.: Preferência aos sábados às 15h30 na Arena Sul"
                className="w-full min-h-[44px] px-4 rounded-xl bg-[#0B0E14] border border-[#232B3A] text-sm text-[#F8FAFC] placeholder:text-[#94A3B8]/60 focus:outline-none focus:border-[#F5B700]"
              />
            </div>
          </section>

          {errorMsg && (
            <div className="rounded-xl bg-[#EF4444]/10 border border-[#EF4444]/35 p-3.5 text-sm text-[#EF4444]">
              {errorMsg}
            </div>
          )}

          <div className="flex flex-col sm:flex-row gap-3">
            {onCancel && (
              <button
                type="button"
                onClick={onCancel}
                className="sm:w-1/3 min-h-[52px] rounded-xl bg-[#151B26] border border-[#232B3A] text-[#F8FAFC] font-semibold text-sm flex items-center justify-center gap-2 hover:border-[#F5B700]/50 transition-colors"
              >
                <ArrowLeft className="w-4 h-4" />
                {cancelLabel || 'Voltar para Home'}
              </button>
            )}
            <button
              type="submit"
              disabled={saving}
              className="flex-1 min-h-[52px] rounded-xl bg-[#F5B700] text-[#0B0E14] font-bold text-base flex items-center justify-center gap-2 hover:bg-[#D9A300] active:scale-[0.99] transition-all disabled:opacity-60"
            >
              <Check className="w-5 h-5" />
              {saving
                ? 'Salvando dados do clube...'
                : isEditing
                ? 'Salvar Alterações do Time'
                : 'Concluir Cadastro e Ir para Home'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
