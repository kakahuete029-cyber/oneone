import { CLUBS, type Club } from './clubs';

export type PlayerPosition =
  | 'POR'
  | 'LD'
  | 'DFC'
  | 'LI'
  | 'MCD'
  | 'MC'
  | 'MCO'
  | 'ED'
  | 'EI'
  | 'DC';

export type PositionGroup = 'GK' | 'DEF' | 'MID' | 'WING' | 'FWD';

export interface PlayerAttributes {
  pace: number;
  acceleration: number;
  stamina: number;
  strength: number;
  passing: number;
  vision: number;
  dribbling: number;
  firstTouch: number;
  finishing: number;
  longShots: number;
  tackling: number;
  marking: number;
  positioning: number;
  decisions: number;
  composure: number;
  workRate: number;
  goalkeeping: number;
}

export interface PlayerGenetics {
  peakStartAge: number;
  peakEndAge: number;
  longevity: number;
  injuryProneness: number;
  developmentSpeed: number;
}

export interface PlayerCareerSeasonRow {
  season: number;
  clubId: string;
  clubName: string;
  appearances: number;
  goals: number;
  assists: number;
  minutes: number;
  avgRating: number;
}

export interface PlayerContract {
  clubId: string | null;
  weeklyWage: number;
  expiresAt: string; // YYYY-MM-DD
  releaseClause: number;
}

export interface PlayerInjuryRecord {
  date: string;
  reason: string;
  days: number;
}

export type IndividualTrainingFocus =
  | 'balanced'
  | 'physical'
  | 'tactical'
  | 'technical'
  | 'attacking'
  | 'defending'
  | 'finishing'
  | 'passing';

export interface PersistentPlayer {
  id: string;
  firstName: string;
  lastName: string;
  displayName: string;
  nationality: string;
  birthDate: string; // YYYY-MM-DD (permanent)
  heightCm?: number;
  weightKg?: number;
  primaryPosition: PlayerPosition;
  secondaryPositions: PlayerPosition[];
  shirtNumber: number;
  clubId: string | null;
  loanFromClubId?: string | null;
  loanExpiresAt?: string | null;
  overall: number;
  potential: number;
  professionalism: number; // 0..100
  consistency: number; // 0..100
  ambition: number; // 0..100
  morale: number; // 0..100
  fitness: number; // 0..1
  sharpness: number; // 0..100
  marketValue: number;
  contract: PlayerContract;
  attributes: PlayerAttributes;
  genetics: PlayerGenetics;
  injuredUntil: string | null;
  injuryReason: string | null;
  injuryHistory?: PlayerInjuryRecord[];
  achievements?: string[];
  individualTraining?: IndividualTrainingFocus;
  developmentDelta?: number;
  suspendedMatches: number;
  yellowCards: number;
  redCards: number;
  seasonStats: {
    appearances: number;
    starts: number;
    minutes: number;
    goals: number;
    assists: number;
    shots: number;
    passesCompleted: number;
    passesAttempted: number;
    cleanSheets: number;
    ratingSum: number;
    xg?: number;
    xa?: number;
    tackles?: number;
    interceptions?: number;
  };
  careerStats: {
    appearances: number;
    goals: number;
    assists: number;
    minutes: number;
  };
  history: PlayerCareerSeasonRow[];
  transferListed: boolean;
  preferredFoot: 'Derecho' | 'Izquierdo' | 'Ambidiestro';
}

const FIRST_NAMES = [
  'Álvaro', 'Carlos', 'Diego', 'Pablo', 'Adrián', 'Lucas', 'Mateo', 'Hugo',
  'Martín', 'Javier', 'Sergio', 'Marco', 'Raúl', 'David', 'Iker', 'Unai',
  'Nicolás', 'Gabriel', 'Daniel', 'Alejandro', 'Óscar', 'Mario', 'Víctor', 'Iván',
  'Rubén', 'Gonzalo', 'Ferran', 'Arnau', 'Gorka', 'Aitor', 'Julen', 'Asier',
  'Enzo', 'Luka', 'Thiago', 'Bruno', 'Samuel', 'Joaquín', 'Rodrigo', 'Héctor',
];

const LAST_NAMES = [
  'García', 'Martínez', 'López', 'Sánchez', 'Pérez', 'Gómez', 'Fernández', 'Ruiz',
  'Díaz', 'Moreno', 'Muñoz', 'Álvarez', 'Romero', 'Alonso', 'Gutiérrez', 'Navarro',
  'Torres', 'Domínguez', 'Vázquez', 'Ramos', 'Gil', 'Ramírez', 'Serrano', 'Blanco',
  'Molina', 'Morales', 'Suárez', 'Ortega', 'Delgado', 'Castro', 'Ortiz', 'Rubio',
  'Marín', 'Sanz', 'Núñez', 'Medina', 'Iglesias', 'Cortés', 'Garrido', 'Soler',
  'Vidal', 'Costa', 'León', 'Silva', 'Bravo', 'Mendoza', 'Cano', 'Reyes',
];

const NATIONALITIES = [
  'España', 'España', 'España', 'España', 'España', 'España',
  'Argentina', 'Brasil', 'Francia', 'Portugal', 'Uruguay', 'Colombia',
  'Croacia', 'Alemania', 'Marruecos', 'Inglaterra', 'Bélgica',
];

const BASE_SQUAD_TEMPLATE: readonly {
  pos: PlayerPosition;
  sec: PlayerPosition[];
  shirt: number;
}[] = [
  { pos: 'POR', sec: [], shirt: 1 },
  { pos: 'LD', sec: ['DFC'], shirt: 2 },
  { pos: 'DFC', sec: ['MCD'], shirt: 4 },
  { pos: 'DFC', sec: ['LI'], shirt: 5 },
  { pos: 'LI', sec: ['EI'], shirt: 3 },
  { pos: 'MCD', sec: ['MC'], shirt: 6 },
  { pos: 'MC', sec: ['MCO', 'MCD'], shirt: 8 },
  { pos: 'MCO', sec: ['MC', 'ED'], shirt: 10 },
  { pos: 'ED', sec: ['EI', 'DC'], shirt: 7 },
  { pos: 'DC', sec: ['MCO'], shirt: 9 },
  { pos: 'EI', sec: ['ED', 'DC'], shirt: 11 },
  // Suplentes clave (12..23)
  { pos: 'POR', sec: [], shirt: 13 },
  { pos: 'DFC', sec: ['LD'], shirt: 15 },
  { pos: 'DFC', sec: ['LI'], shirt: 18 },
  { pos: 'LD', sec: ['LI', 'ED'], shirt: 12 },
  { pos: 'MCD', sec: ['MC'], shirt: 14 },
  { pos: 'MC', sec: ['MCO'], shirt: 16 },
  { pos: 'MCO', sec: ['EI'], shirt: 20 },
  { pos: 'ED', sec: ['EI'], shirt: 17 },
  { pos: 'EI', sec: ['ED'], shirt: 21 },
  { pos: 'DC', sec: ['ED'], shirt: 19 },
  { pos: 'DC', sec: ['MCO'], shirt: 22 },
  { pos: 'MC', sec: ['DFC'], shirt: 23 },
];

export function positionGroupOf(pos: PlayerPosition): PositionGroup {
  if (pos === 'POR') return 'GK';
  if (pos === 'LD' || pos === 'DFC' || pos === 'LI') return 'DEF';
  if (pos === 'MCD' || pos === 'MC' || pos === 'MCO') return 'MID';
  if (pos === 'ED' || pos === 'EI') return 'WING';
  return 'FWD';
}

export function createSeededRng(seed: number): () => number {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function clampAttr(v: number): number {
  return Math.max(25, Math.min(99, Math.round(v)));
}

export function computeOverall(pos: PlayerPosition, attr: PlayerAttributes): number {
  const group = positionGroupOf(pos);
  if (group === 'GK') {
    return Math.round(
      attr.goalkeeping * 0.58 +
        attr.positioning * 0.14 +
        attr.decisions * 0.12 +
        attr.composure * 0.1 +
        attr.passing * 0.06
    );
  }
  if (group === 'DEF') {
    return Math.round(
      attr.tackling * 0.22 +
        attr.marking * 0.21 +
        attr.positioning * 0.17 +
        attr.strength * 0.12 +
        attr.pace * 0.1 +
        attr.passing * 0.09 +
        attr.decisions * 0.09
    );
  }
  if (group === 'MID') {
    return Math.round(
      attr.passing * 0.23 +
        attr.vision * 0.2 +
        attr.firstTouch * 0.14 +
        attr.dribbling * 0.12 +
        attr.decisions * 0.12 +
        attr.stamina * 0.1 +
        attr.tackling * 0.09
    );
  }
  if (group === 'WING') {
    return Math.round(
      attr.pace * 0.2 +
        attr.acceleration * 0.16 +
        attr.dribbling * 0.2 +
        attr.passing * 0.14 +
        attr.finishing * 0.14 +
        attr.firstTouch * 0.08 +
        attr.decisions * 0.08
    );
  }
  return Math.round(
    attr.finishing * 0.28 +
      attr.positioning * 0.16 +
      attr.pace * 0.13 +
      attr.firstTouch * 0.12 +
      attr.composure * 0.12 +
      attr.dribbling * 0.1 +
      attr.strength * 0.09
  );
}

export function estimateMarketValue(overall: number, potential: number, age: number): number {
  const base = Math.pow(Math.max(1, overall - 46), 2.55) * 420;
  const ageMultiplier =
    age <= 20 ? 1.38 : age <= 24 ? 1.25 : age <= 28 ? 1.05 : age <= 31 ? 0.72 : age <= 34 ? 0.36 : 0.14;
  const potBonus = Math.max(0, potential - overall) * 185000;
  return Math.max(50_000, Math.round((base * ageMultiplier + potBonus) / 10_000) * 10_000);
}

export function estimateWeeklyWage(overall: number, division: 1 | 2): number {
  const tierFactor = division === 1 ? 1.35 : 0.65;
  const raw = Math.pow(Math.max(1, overall - 48), 2.2) * 18 * tierFactor;
  return Math.max(1200, Math.round(raw / 100) * 100);
}

export function clubBaseTier(club: Club): number {
  const elite = new Set(['MAD', 'BCN', 'ATM']);
  const euro = new Set(['RSO', 'ATH', 'VIL', 'BET', 'SEV']);
  if (elite.has(club.id)) return 82;
  if (euro.has(club.id)) return 77;
  if (club.division === 1) return 72;
  const upperSecond = new Set(['GIR', 'ALM', 'LPA', 'VLL', 'MLL', 'EIB', 'GRA', 'LEG']);
  return upperSecond.has(club.id) ? 67 : 63;
}

export interface GeneratePlayerInput {
  id: string;
  clubId: string | null;
  division: 1 | 2;
  position: PlayerPosition;
  secondaryPositions?: PlayerPosition[];
  shirtNumber: number;
  baseRating: number;
  birthYear: number;
  currentYear: number;
  rng: () => number;
}

export function generatePlayer(input: GeneratePlayerInput): PersistentPlayer {
  const { id, clubId, division, position, secondaryPositions = [], shirtNumber, baseRating, birthYear, currentYear, rng } = input;
  const firstName = FIRST_NAMES[Math.floor(rng() * FIRST_NAMES.length)];
  const lastName = LAST_NAMES[Math.floor(rng() * LAST_NAMES.length)];
  const nationality = NATIONALITIES[Math.floor(rng() * NATIONALITIES.length)];
  const month = String(1 + Math.floor(rng() * 12)).padStart(2, '0');
  const day = String(1 + Math.floor(rng() * 28)).padStart(2, '0');
  const birthDate = `${birthYear}-${month}-${day}`;
  const age = currentYear - birthYear;

  const group = positionGroupOf(position);
  const spread = () => (rng() - 0.5) * 12;
  const b = baseRating;

  const attributes: PlayerAttributes = {
    pace: clampAttr(b + (group === 'WING' ? 9 : group === 'FWD' ? 4 : group === 'GK' ? -24 : 0) + spread()),
    acceleration: clampAttr(b + (group === 'WING' ? 8 : group === 'FWD' ? 3 : group === 'GK' ? -22 : 0) + spread()),
    stamina: clampAttr(b + (group === 'MID' ? 6 : group === 'GK' ? -18 : 2) + spread()),
    strength: clampAttr(b + (group === 'DEF' ? 7 : group === 'FWD' ? 4 : group === 'WING' ? -5 : 0) + spread()),
    passing: clampAttr(b + (group === 'MID' ? 8 : group === 'DEF' ? -2 : 0) + spread()),
    vision: clampAttr(b + (group === 'MID' ? 9 : group === 'WING' ? 2 : -4) + spread()),
    dribbling: clampAttr(b + (group === 'WING' ? 8 : group === 'MID' ? 4 : group === 'DEF' ? -10 : 1) + spread()),
    firstTouch: clampAttr(b + (group === 'MID' || group === 'WING' ? 5 : 0) + spread()),
    finishing: clampAttr(b + (group === 'FWD' ? 11 : group === 'WING' ? 5 : group === 'DEF' ? -22 : -8) + spread()),
    longShots: clampAttr(b + (group === 'MID' ? 4 : group === 'FWD' ? 3 : -10) + spread()),
    tackling: clampAttr(b + (group === 'DEF' ? 11 : group === 'MID' ? 2 : -22) + spread()),
    marking: clampAttr(b + (group === 'DEF' ? 11 : group === 'MID' ? 1 : -24) + spread()),
    positioning: clampAttr(b + (group === 'GK' || group === 'DEF' || group === 'FWD' ? 5 : 1) + spread()),
    decisions: clampAttr(b + (age >= 26 ? 4 : -2) + spread()),
    composure: clampAttr(b + (age >= 25 ? 4 : -3) + spread()),
    workRate: clampAttr(b + spread()),
    goalkeeping: clampAttr(group === 'GK' ? b + 3 + spread() * 0.6 : 16 + rng() * 14),
  };

  const overall = computeOverall(position, attributes);
  const upside = age <= 21 ? Math.round(6 + rng() * 16) : age <= 25 ? Math.round(2 + rng() * 8) : 0;
  const potential = Math.min(97, Math.max(overall, overall + upside));
  const contractYears = clubId ? 1 + Math.floor(rng() * 4) : 0;
  const wage = clubId ? estimateWeeklyWage(overall, division) : 0;
  const marketValue = estimateMarketValue(overall, potential, age);

  const heightBase = group === 'GK' ? 186 : group === 'DEF' ? 182 : group === 'FWD' ? 180 : 176;
  const heightCm = Math.round(heightBase + (rng() - 0.45) * 12);
  const weightKg = Math.round((heightCm - 104) + (rng() - 0.5) * 8);

  return {
    id,
    firstName,
    lastName,
    displayName: `${firstName.charAt(0)}. ${lastName}`,
    nationality,
    birthDate,
    heightCm,
    weightKg,
    primaryPosition: position,
    secondaryPositions,
    shirtNumber,
    clubId,
    loanFromClubId: null,
    loanExpiresAt: null,
    overall,
    potential,
    professionalism: clampAttr(58 + rng() * 38),
    consistency: clampAttr(55 + rng() * 38),
    ambition: clampAttr(50 + rng() * 45),
    morale: clampAttr(70 + rng() * 20),
    fitness: 0.94 + rng() * 0.06,
    sharpness: clampAttr(78 + rng() * 18),
    marketValue,
    contract: {
      clubId,
      weeklyWage: wage,
      expiresAt: `${currentYear + Math.max(1, contractYears)}-06-30`,
      releaseClause: Math.round(marketValue * (1.8 + rng() * 1.4)),
    },
    attributes,
    genetics: {
      peakStartAge: group === 'GK' ? 26 : group === 'WING' ? 22 : 24,
      peakEndAge: group === 'GK' ? 34 : group === 'WING' ? 29 : 31,
      longevity: Number((0.75 + rng() * 0.5).toFixed(2)),
      injuryProneness: Number((0.12 + rng() * 0.35).toFixed(2)),
      developmentSpeed: Number((0.8 + rng() * 0.45).toFixed(2)),
    },
    injuredUntil: null,
    injuryReason: null,
    injuryHistory: [],
    achievements: overall >= 82 ? ['Jugador clave del primer equipo'] : [],
    individualTraining: 'balanced',
    developmentDelta: 0,
    suspendedMatches: 0,
    yellowCards: 0,
    redCards: 0,
    seasonStats: {
      appearances: 0,
      starts: 0,
      minutes: 0,
      goals: 0,
      assists: 0,
      shots: 0,
      passesCompleted: 0,
      passesAttempted: 0,
      cleanSheets: 0,
      ratingSum: 0,
      xg: 0,
      xa: 0,
      tackles: 0,
      interceptions: 0,
    },
    careerStats: {
      appearances: Math.max(0, (age - 18) * 18),
      goals: group === 'FWD' ? Math.max(0, (age - 18) * 7) : Math.max(0, (age - 18) * 2),
      assists: group === 'MID' || group === 'WING' ? Math.max(0, (age - 18) * 4) : Math.max(0, age - 18),
      minutes: Math.max(0, (age - 18) * 1450),
    },
    history: [],
    transferListed: false,
    preferredFoot: rng() < 0.72 ? 'Derecho' : rng() < 0.92 ? 'Izquierdo' : 'Ambidiestro',
  };
}

export function normalizePlayer(p: PersistentPlayer): PersistentPlayer {
  const group = positionGroupOf(p.primaryPosition);
  if (!p.heightCm) p.heightCm = group === 'GK' ? 188 : group === 'DEF' ? 183 : 178;
  if (!p.weightKg) p.weightKg = Math.max(64, p.heightCm - 103);
  if (p.loanFromClubId === undefined) p.loanFromClubId = null;
  if (p.loanExpiresAt === undefined) p.loanExpiresAt = null;
  if (!p.injuryHistory) p.injuryHistory = [];
  if (!p.achievements) p.achievements = [];
  if (!p.individualTraining) p.individualTraining = 'balanced';
  if (p.developmentDelta === undefined) p.developmentDelta = 0;
  p.seasonStats = {
    xg: 0,
    xa: 0,
    tackles: 0,
    interceptions: 0,
    ...p.seasonStats,
  };
  return p;
}

export function buildInitialWorldPlayers(seed = 20260815, startYear = 2026): {
  players: PersistentPlayer[];
  nextSeq: number;
} {
  const rng = createSeededRng(seed);
  const players: PersistentPlayer[] = [];
  let seq = 1;

  for (const club of CLUBS) {
    const tier = clubBaseTier(club);
    BASE_SQUAD_TEMPLATE.forEach((slot, idx) => {
      const id = `PLR-${String(seq++).padStart(6, '0')}`;
      const isStarter = idx < 11;
      const age = 18 + Math.floor(rng() * 15);
      const birthYear = startYear - age;
      const ratingJitter = (rng() - 0.45) * 6 + (isStarter ? 2 : -3);
      players.push(
        generatePlayer({
          id,
          clubId: club.id,
          division: club.division,
          position: slot.pos,
          secondaryPositions: slot.sec,
          shirtNumber: slot.shirt,
          baseRating: tier + ratingJitter,
          birthYear,
          currentYear: startYear,
          rng,
        })
      );
    });
  }

  // Agentes libres iniciales
  const freePositions: PlayerPosition[] = ['POR', 'DFC', 'LD', 'LI', 'MCD', 'MC', 'MCO', 'ED', 'EI', 'DC'];
  for (let i = 0; i < 40; i++) {
    const id = `PLR-${String(seq++).padStart(6, '0')}`;
    const pos = freePositions[i % freePositions.length];
    const age = 20 + Math.floor(rng() * 14);
    players.push(
      generatePlayer({
        id,
        clubId: null,
        division: 2,
        position: pos,
        shirtNumber: 99,
        baseRating: 60 + rng() * 14,
        birthYear: startYear - age,
        currentYear: startYear,
        rng,
      })
    );
  }

  return { players, nextSeq: seq };
}
