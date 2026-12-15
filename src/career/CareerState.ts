import type { CompetitionId } from '../data/competitions';
import type { PersistentCoach } from '../data/coaches';
import { normalizePlayer, type PersistentPlayer } from '../data/players';
import type { Club } from '../data/clubs';
import type { Difficulty, TacticalSettings } from '../engine/ai/TacticalCoach';
import type { IndividualTactic } from '../sim/types';

export type TrainingFocus =
  | 'balanced'
  | 'physical'
  | 'tactical'
  | 'technical'
  | 'attacking'
  | 'defending'
  | 'recovery';

export type TrainingIntensity = 'light' | 'medium' | 'intense';

export type StaffRole =
  | 'Segundo entrenador'
  | 'Preparador'
  | 'Preparador físico'
  | 'Ojeador'
  | 'Ojeador jefe'
  | 'Fisioterapeuta'
  | 'Jefe médico'
  | 'Analista'
  | 'Entrenador juvenil'
  | 'Director de cantera';

export interface StaffMember {
  id: string;
  clubId: string | null;
  name: string;
  role: StaffRole;
  rating: number; // 1..99
  weeklyWage: number;
  nationality?: string;
  specialty?: string;
  experience?: number; // years
  contractExpiresAt?: string;
  reputation?: number;
}

export interface TacticVariant {
  id: string;
  name: string;
  formation: string;
  tactics: TacticalSettings;
  individualTactics: Record<string, IndividualTactic>;
}

export interface SetPieceAssignments {
  captainId?: string;
  penaltyTakerId?: string;
  cornerTakerId?: string;
  freeKickTakerId?: string;
}

export interface WeeklyTrainingDay {
  day: 'Lun' | 'Mar' | 'Mié' | 'Jue' | 'Vie' | 'Sáb' | 'Dom';
  session: TrainingFocus | 'match' | 'rest';
  intensity: TrainingIntensity;
}

export interface CareerClub extends Club {
  balance: number;
  debt?: number;
  transferBudget: number;
  wageBudget: number;
  stadiumName: string;
  stadiumCapacity: number;
  reputation: number; // 1..100
  trainingFacility: number; // 1..5
  youthFacility: number; // 1..5
  scoutingNetwork: number; // 1..5
  formation: string;
  tactics: TacticalSettings;
  lineupPlayerIds: string[]; // 11 titulares en orden de slots
  benchPlayerIds: string[]; // hasta 7 suplentes
  individualTactics: Record<string, IndividualTactic>;
  tacticVariants?: TacticVariant[];
  activeTacticVariant?: number;
  setPieces?: SetPieceAssignments;
  weeklySchedule?: WeeklyTrainingDay[];
  trainingFocus: TrainingFocus;
  trainingIntensity: TrainingIntensity;
  boardConfidence: number; // 0..100
  objective: string;
  fanMood: number; // 0..100
  boardRequestsUsedSeason?: number;
}

export interface CareerMatchEventSummary {
  minute: number;
  type: 'goal' | 'yellow' | 'red' | 'injury' | 'sub';
  teamId: string;
  playerId: string;
  playerName: string;
  assistPlayerId?: string;
  assistPlayerName?: string;
}

export interface CareerMatch {
  id: string;
  competitionId: CompetitionId;
  season: number;
  round: number;
  roundLabel: string;
  date: string; // YYYY-MM-DD
  homeClubId: string;
  awayClubId: string;
  played: boolean;
  homeGoals: number;
  awayGoals: number;
  homeXG?: number;
  awayXG?: number;
  homePossession?: number;
  homeShots?: number;
  awayShots?: number;
  winnerClubId?: string | null;
  events: CareerMatchEventSummary[];
}

export interface LeagueTableRow {
  clubId: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  gf: number;
  ga: number;
  gd: number;
  points: number;
  form: ('W' | 'D' | 'L')[];
}

export interface TransferRecord {
  id: string;
  date: string;
  season: number;
  playerId: string;
  playerName: string;
  fromClubId: string | null;
  toClubId: string | null;
  fee: number;
  weeklyWage: number;
  kind?: 'transfer' | 'loan' | 'swap' | 'free';
  swapPlayerName?: string;
}

export interface TransferOffer {
  id: string;
  date: string;
  playerId: string;
  fromClubId: string;
  toClubId: string;
  fee: number;
  weeklyWage: number;
  years: number;
  status: 'pending' | 'accepted' | 'rejected';
  direction: 'incoming' | 'outgoing';
  kind?: 'transfer' | 'loan' | 'swap';
  swapPlayerId?: string;
  signingBonus?: number;
  goalBonus?: number;
  agentFee?: number;
  sellOnPct?: number;
  releaseClause?: number;
}

export type ScoutRegion = 'España' | 'Europa' | 'Sudamérica' | 'Mundial';

export interface ScoutAssignment {
  id: string;
  scoutName: string;
  targetType: 'division' | 'player' | 'youth' | 'region';
  division?: 1 | 2;
  region?: ScoutRegion;
  playerId?: string;
  discoveredIds?: string[];
  progress: number; // 0..100
  active: boolean;
}

export interface NewsArticle {
  id: string;
  date: string;
  category:
    | 'partido'
    | 'fichaje'
    | 'lesion'
    | 'directiva'
    | 'cantera'
    | 'competicion'
    | 'contrato'
    | 'ojeador'
    | 'cuerpo_tecnico'
    | 'jugador';
  title: string;
  body: string;
  clubId?: string;
}

export interface InboxMessage {
  id: string;
  date: string;
  from: string;
  subject: string;
  body: string;
  read: boolean;
  archived?: boolean;
  actionScreen?: string;
}

export interface FinancialLedgerEntry {
  id: string;
  date: string;
  clubId: string;
  category: 'matchday' | 'tv' | 'prize' | 'transfer_in' | 'transfer_out' | 'wages' | 'facilities' | 'staff' | 'loan';
  description: string;
  amount: number; // + ingreso, - gasto
}

export interface SeasonHistoryEntry {
  season: number;
  label: string;
  pd1ChampionId: string;
  pd1ChampionName: string;
  pd2ChampionId: string;
  pd2ChampionName: string;
  copaChampionId: string;
  copaChampionName: string;
  euroChampionId?: string;
  euroChampionName?: string;
  topScorerName: string;
  topScorerGoals: number;
  promotedIds: string[];
  relegatedIds: string[];
  userClubId: string;
  userPosition: number;
  userDivision: 1 | 2;
  managerName?: string;
}

export interface ManagerProfile {
  nationality: string;
  avatarHue: number;
  tacticalStyle: 'balanced' | 'possession' | 'counter' | 'pressing' | 'direct';
  experience: 'Amateur' | 'Semi-profesional' | 'Profesional' | 'Élite internacional';
  reputation: number; // 1..100
}

export interface CareerSettings {
  autoSave: boolean;
  autosaveFrequency?: 'daily' | 'weekly' | 'monthly' | 'manual';
  currency: 'EUR';
  simSpeed: 'normal' | 'fast';
  uiScale?: 'compact' | 'normal' | 'large';
  soundEnabled?: boolean;
  musicEnabled?: boolean;
  volume?: number; // 0..100
  language?: 'es';
  pitchQuality?: 'low' | 'medium' | 'high';
  animationsEnabled?: boolean;
}

export interface CareerState {
  version: number;
  seed: number;
  careerId: string;
  managerName: string;
  managerProfile?: ManagerProfile;
  userClubId: string;
  difficulty: Difficulty;
  currentDate: string; // YYYY-MM-DD
  season: number; // e.g. 2026
  seasonLabel: string; // e.g. "2026 / 2027"
  nextPlayerSeq: number;
  clubs: CareerClub[];
  players: PersistentPlayer[];
  retiredPlayers: PersistentPlayer[];
  coaches: PersistentCoach[];
  staff: StaffMember[];
  youthCandidates: PersistentPlayer[];
  matches: CareerMatch[];
  copaRound: number;
  copaChampionId: string | null;
  euroRound?: number;
  euroChampionId?: string | null;
  transfers: TransferRecord[];
  offers: TransferOffer[];
  shortlistIds?: string[];
  scoutKnowledge: Record<string, number>; // playerId -> 0..100
  scoutAssignments: ScoutAssignment[];
  finances: FinancialLedgerEntry[];
  news: NewsArticle[];
  inbox: InboxMessage[];
  history: SeasonHistoryEntry[];
  settings: CareerSettings;
}

export function createDefaultWeeklySchedule(): WeeklyTrainingDay[] {
  return [
    { day: 'Lun', session: 'recovery', intensity: 'light' },
    { day: 'Mar', session: 'tactical', intensity: 'medium' },
    { day: 'Mié', session: 'technical', intensity: 'medium' },
    { day: 'Jue', session: 'physical', intensity: 'intense' },
    { day: 'Vie', session: 'tactical', intensity: 'light' },
    { day: 'Sáb', session: 'match', intensity: 'medium' },
    { day: 'Dom', session: 'rest', intensity: 'light' },
  ];
}

export function isValidCareerState(data: unknown): data is CareerState {
  if (!data || typeof data !== 'object') return false;
  const s = data as CareerState;
  return (
    typeof s.version === 'number' &&
    typeof s.userClubId === 'string' &&
    typeof s.currentDate === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(s.currentDate) &&
    Number.isInteger(s.season) &&
    Array.isArray(s.clubs) &&
    s.clubs.length === 42 &&
    Array.isArray(s.players) &&
    s.players.length > 0 &&
    Array.isArray(s.matches) &&
    Array.isArray(s.retiredPlayers) &&
    Array.isArray(s.history) &&
    Number.isInteger(s.nextPlayerSeq)
  );
}

export function normalizeCareerState(state: CareerState): CareerState {
  if (!state.managerProfile) {
    state.managerProfile = {
      nationality: 'España',
      avatarHue: 158,
      tacticalStyle: 'balanced',
      experience: 'Profesional',
      reputation: 68,
    };
  }
  if (!Array.isArray(state.shortlistIds)) state.shortlistIds = [];
  if (state.euroRound === undefined) state.euroRound = 1;
  if (state.euroChampionId === undefined) state.euroChampionId = null;

  state.settings = {
    autoSave: state.settings?.autoSave ?? true,
    autosaveFrequency: state.settings?.autosaveFrequency ?? 'weekly',
    currency: 'EUR',
    simSpeed: state.settings?.simSpeed ?? 'normal',
    uiScale: state.settings?.uiScale ?? 'normal',
    soundEnabled: state.settings?.soundEnabled ?? true,
    musicEnabled: state.settings?.musicEnabled ?? false,
    volume: state.settings?.volume ?? 80,
    language: 'es',
    pitchQuality: state.settings?.pitchQuality ?? 'high',
    animationsEnabled: state.settings?.animationsEnabled ?? true,
  };

  for (const club of state.clubs) {
    if (club.debt === undefined) club.debt = 0;
    if (club.boardRequestsUsedSeason === undefined) club.boardRequestsUsedSeason = 0;
    if (!club.weeklySchedule || club.weeklySchedule.length !== 7) {
      club.weeklySchedule = createDefaultWeeklySchedule();
    }
    if (!club.setPieces) {
      club.setPieces = {};
    }
    if (!club.tacticVariants) {
      club.tacticVariants = [
        {
          id: 'var-1',
          name: 'Plan Principal',
          formation: club.formation,
          tactics: { ...club.tactics },
          individualTactics: { ...club.individualTactics },
        },
        {
          id: 'var-2',
          name: 'Ofensivo',
          formation: '4-2-3-1',
          tactics: { ...club.tactics, mentality: 1, pressure: Math.min(92, club.tactics.pressure + 12) },
          individualTactics: {},
        },
        {
          id: 'var-3',
          name: 'Contragolpe',
          formation: '5-3-2',
          tactics: { ...club.tactics, mentality: -1, counter: true, defensiveLine: Math.max(25, club.tactics.defensiveLine - 15) },
          individualTactics: {},
        },
      ];
    }
  }

  for (const p of state.players) {
    normalizePlayer(p);
  }
  for (const p of state.youthCandidates) {
    normalizePlayer(p);
  }
  for (const s of state.staff) {
    if (!s.nationality) s.nationality = 'España';
    if (!s.specialty) s.specialty = 'Metodología moderna';
    if (s.experience === undefined) s.experience = 8;
    if (!s.contractExpiresAt) s.contractExpiresAt = `${state.season + 2}-06-30`;
    if (s.reputation === undefined) s.reputation = s.rating;
  }

  return state;
}
