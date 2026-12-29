export type Modality = 'campo' | 'society' | 'futsal';
export type ChampionshipFormat = 'league' | 'knockout';
export type ChampionshipStatus = 'open' | 'ongoing' | 'finished';
export type MatchStatus = 'scheduled' | 'finished';
export type ChallengeStatus = 'pending' | 'accepted' | 'declined';
export type CrestShape = 'shield' | 'crest' | 'hexagon' | 'circle';
export type CrestIcon = 'ball' | 'star' | 'crown' | 'bolt' | 'flame' | 'shield';
export type NotificationType = 'match_alert' | 'newsletter' | 'champ_invite';

export interface CrestBuilderConfig {
  shape: CrestShape;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  icon: CrestIcon;
  initials: string;
}

export type UserProfileMode = 'player_underground' | 'team_manager' | 'championship_pro';
export type UndergroundCardTheme =
  | 'ouro_idolo'
  | 'esmeralda_especial'
  | 'obsidiana_icone';
export type UndergroundPosition = 'GOL' | 'ZAG' | 'LAT' | 'VOL' | 'MEI' | 'ATA';

export interface UndergroundCardConfig {
  nickname: string;
  position: UndergroundPosition;
  age: number;
  city: string;
  bio: string;
  photoUrl: string;
  style: UndergroundCardTheme;
  instagram?: string;
  facebook?: string;
  twitter?: string;
}

export interface UserPublic {
  uid: string;
  username: string;
  teamId: string;
  profileMode?: UserProfileMode;
  undergroundCard?: UndergroundCardConfig;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface UserPrivate {
  uid: string;
  email: string;
  notifyGames: boolean;
  notifyNewsletter: boolean;
  reminderDaysBefore?: 1 | 2;
  whatsappPhone?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type RachaoPosition = 'GOL' | 'ZAG' | 'LAT' | 'MEI' | 'ATA';
export type RachaoVibe = 'motor' | 'cerebro' | 'finalizador' | 'resenha';

export interface RachaoPlayer {
  id: string;
  name: string;
  position: RachaoPosition;
  vibe?: RachaoVibe;
  /** @deprecated kept optional solely for reading legacy localStorage lists */
  skill?: 1 | 2 | 3 | 4 | 5;
}

export interface RachaoTeam {
  id: string;
  name: string;
  vestLabel: string;
  vestColorHex: string;
  players: RachaoPlayer[];
  hasKeeper: boolean;
  /** How many complementary vibes this team covers (0..4) */
  vibeMixCount: number;
}

export interface RachaoAccess {
  uid: string;
  trialStartedAt?: unknown;
  deviceHash?: string;
  unlocked: boolean;
  unlockedBy?: string;
  note?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface RachaoDeviceLock {
  deviceHash: string;
  ownerUid: string;
  firstTrialAt?: unknown;
  createdAt?: unknown;
}

export type TeamValidationStatus = 'pending' | 'approved' | 'rejected';

export interface Team {
  id: string;
  ownerId: string;
  name: string;
  city: string;
  bio: string;
  preferredFormat: Modality;
  crestType: 'upload' | 'builder';
  crestImageUrl: string;
  crestBuilder: CrestBuilderConfig;
  availability: string[];
  availabilityNote: string;
  instagram?: string;
  facebook?: string;
  twitter?: string;
  validationStatus?: TeamValidationStatus;
  validationNote?: string;
  validatedBy?: string;
  validatedAtLabel?: string;
  homeVenue?: string;
  homePlaceId?: string;
  homeLat?: number;
  homeLng?: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type TeamApplicationStatus = 'pending' | 'accepted' | 'rejected';

export interface TeamApplication {
  id: string;
  teamId: string;
  teamName: string;
  teamOwnerId: string;
  applicantUid: string;
  playerName: string;
  playerPosition: UndergroundPosition;
  playerAge: number;
  playerCity: string;
  playerPhotoUrl: string;
  status: TeamApplicationStatus;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface TeamMember {
  uid: string;
  teamId: string;
  playerName: string;
  position: UndergroundPosition;
  age: number;
  city: string;
  photoUrl: string;
  role: 'member';
  joinedAt?: unknown;
  updatedAt?: unknown;
}

export type ChampionshipCreationType = 'paid_organizer' | 'admin_managed';
export type ChampionshipAccessMode = 'public' | 'private_invite';
export type ChampionshipPaymentStatus = 'paid' | 'exempt_admin';
export type TeamInviteStatus = 'pending' | 'accepted' | 'revoked';

export interface Championship {
  id: string;
  organizerId: string;
  organizerTeamId: string;
  name: string;
  city: string;
  venueAddress?: string;
  venuePlaceId?: string;
  venueLat?: number;
  venueLng?: number;
  creationType?: ChampionshipCreationType;
  accessMode?: ChampionshipAccessMode;
  paymentStatus?: ChampionshipPaymentStatus;
  paymentPassId?: string;
  paymentReceiptCode?: string;
  paymentAmountCents?: number;
  organizerResponsibilityAccepted?: boolean;
  lastInviteCode?: string;
  format: ChampionshipFormat;
  modality: Modality;
  maxTeams: number;
  teamIds: string[];
  preferredDays: string[];
  maxMatchesPerDay?: number;
  description: string;
  status: ChampionshipStatus;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface TeamInvite {
  code: string;
  championshipId: string;
  targetTeamId: string;
  targetTeamName: string;
  targetOwnerId: string;
  createdBy: string;
  status: TeamInviteStatus;
  createdAt?: unknown;
  usedAt?: unknown;
}

export interface ChampionshipCreationPass {
  id: string;
  uid: string;
  amountCents: number;
  method: 'pix' | 'card';
  receiptCode: string;
  status: 'paid' | 'consumed';
  creditsTotal: number;
  creditsUsed: number;
  usedForChampIds: string[];
  usedForChampId: string | null;
  paidAtIso: string;
  consumedAtIso?: string;
}

export interface MatchItem {
  id: string;
  championshipId: string;
  organizerId: string;
  round: number;
  homeTeamId: string;
  awayTeamId: string;
  homeTeamName: string;
  awayTeamName: string;
  scheduledDay: string;
  scheduledTime: string;
  location: string;
  locationPlaceId?: string;
  locationLat?: number;
  locationLng?: number;
  homeScore: number;
  awayScore: number;
  woAbsentTeamId?: string;
  decidedByPenalties?: boolean;
  homePenalties?: number;
  awayPenalties?: number;
  penaltyWinnerTeamId?: string;
  penaltyFirstTeamId?: string;
  penaltyHomeSequence?: string;
  penaltyAwaySequence?: string;
  observation?: string;
  status: MatchStatus;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AuditLogEntry {
  id: string;
  action: 'reset_championship_schedule' | 'update_match_score' | 'remove_team_from_championship';
  championshipId: string;
  championshipName: string;
  actorUid: string;
  actorName: string;
  previousFormat?: ChampionshipFormat;
  newFormat?: ChampionshipFormat;
  deletedMatchesCount?: number;
  matchId?: string;
  previousScore?: string;
  newScore?: string;
  woAbsentTeamId?: string;
  removedTeamId?: string;
  removedTeamName?: string;
  reason: string;
  brasiliaTimestamp: string;
  createdAt?: unknown;
}

export interface AppNotification {
  id: string;
  recipientUid: string;
  senderUid: string;
  type: NotificationType;
  title: string;
  body: string;
  read: boolean;
  createdAt?: unknown;
}

export interface Challenge {
  id: string;
  challengerTeamId: string;
  challengerTeamName: string;
  challengerOwnerId: string;
  challengedTeamId: string;
  challengedTeamName: string;
  challengedOwnerId: string;
  proposedDate: string;
  proposedTime: string;
  location: string;
  locationPlaceId?: string;
  locationLat?: number;
  locationLng?: number;
  message: string;
  status: ChallengeStatus;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AppGlobalConfig {
  appName: string;
  heroEyebrow: string;
  heroHeadline: string;
  heroSubtitle: string;
  announcementBanner: string;
  allowNewRegistrations: boolean;
  defaultMaxTeams: number;
  championshipCreationFeeCents: number;
  championshipPixKey: string;
  championshipOrganizerDisclaimer: string;
}

export const DEFAULT_APP_CONFIG: AppGlobalConfig = {
  appName: 'AURA FUT',
  heroEyebrow: 'Gestão de Campeonatos',
  heroHeadline: 'Seu time em campo, seus campeonatos em ordem.',
  heroSubtitle:
    'Cadastre seu clube, defina dias e horários disponíveis e receba avisos automáticos de rodadas e resultados por e-mail.',
  announcementBanner: '',
  allowNewRegistrations: true,
  defaultMaxTeams: 8,
  championshipCreationFeeCents: 0,
  championshipPixKey: '',
  championshipOrganizerDisclaimer:
    'Os campeonatos criados no AURA FUT são gerenciados com total autonomia pelo organizador (Público ou Privado por convite exclusivo), sob sua responsabilidade desportiva.',
};

export interface TeamStanding {
  teamId: string;
  teamName: string;
  played: number;
  wins: number;
  draws: number;
  losses: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDiff: number;
  points: number;
}

export const DAYS_OF_WEEK = [
  { key: 'seg', label: 'Seg', full: 'Segunda-feira' },
  { key: 'ter', label: 'Ter', full: 'Terça-feira' },
  { key: 'qua', label: 'Qua', full: 'Quarta-feira' },
  { key: 'qui', label: 'Qui', full: 'Quinta-feira' },
  { key: 'sex', label: 'Sex', full: 'Sexta-feira' },
  { key: 'sab', label: 'Sáb', full: 'Sábado' },
  { key: 'dom', label: 'Dom', full: 'Domingo' },
] as const;

export const TIME_PERIODS = [
  { key: 'manha', label: 'Manhã', range: '08:00 - 12:00', defaultStart: '09:30' },
  { key: 'tarde', label: 'Tarde', range: '13:00 - 18:00', defaultStart: '15:30' },
  { key: 'noite', label: 'Noite', range: '19:00 - 22:30', defaultStart: '20:00' },
] as const;

export const MODALITY_LABELS: Record<Modality, string> = {
  campo: 'Futebol de Campo',
  society: 'Futebol Society',
  futsal: 'Futsal',
};

export const FORMAT_LABELS: Record<ChampionshipFormat, string> = {
  league: 'Pontos Corridos',
  knockout: 'Mata-Mata',
};

export const DEFAULT_CREST_BUILDER: CrestBuilderConfig = {
  shape: 'shield',
  primaryColor: '#10B981',
  secondaryColor: '#0B0E14',
  accentColor: '#F5B700',
  icon: 'ball',
  initials: 'CLB',
};
