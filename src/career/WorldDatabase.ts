import { CLUBS } from '../data/clubs';
import { buildInitialCoaches } from '../data/coaches';
import { buildInitialWorldPlayers, clubBaseTier, createSeededRng } from '../data/players';
import { createDefaultTacticalSettings } from '../sim/physics';
import { selectBestLineup } from '../engine/ai/SquadSelection';
import { PHILOSOPHIES, type Difficulty } from '../engine/ai/TacticalCoach';
import { initialBoardObjective } from './BoardEngine';
import {
  createDefaultWeeklySchedule,
  type CareerClub,
  type CareerState,
  type ManagerProfile,
  type StaffMember,
  type StaffRole,
} from './CareerState';
import { generateSeasonCalendar } from './CompetitionEngine';

const STAFF_ROLES: StaffRole[] = [
  'Segundo entrenador',
  'Preparador físico',
  'Preparador',
  'Ojeador jefe',
  'Ojeador',
  'Director de cantera',
  'Entrenador juvenil',
  'Jefe médico',
  'Fisioterapeuta',
  'Analista',
];

const STAFF_NAMES = [
  'Mateo Gallego', 'Santi Velasco', 'Raúl Benítez', 'Óscar Caballero', 'Luis Prieto',
  'Héctor Méndez', 'Javier Aguilera', 'Iván Paredes', 'Adrián Lozano', 'Carlos Roldán',
  'Pablo Serrano', 'David Navarro', 'Marcos Blanco', 'Sergio Cortés', 'Rubén Ortega',
  'Álvaro Vega', 'Diego Morales', 'Hugo Medina', 'Lucas Guerrero', 'Nicolás Ibáñez',
];

const SPECIALTIES = [
  'Juego posicional',
  'Prensa alta y transición',
  'Prevención muscular',
  'Detección de talento sub-21',
  'Análisis de vídeo y xG',
  'Desarrollo técnico juvenil',
];

export function createWorldDatabase(
  userClubId: string,
  managerName = 'Míster',
  difficulty: Difficulty = 'hard',
  seed = 20260815,
  managerProfile?: Partial<ManagerProfile>
): CareerState {
  const startYear = 2026;
  const startDate = `${startYear}-08-15`;
  const rng = createSeededRng(seed);

  const { players, nextSeq } = buildInitialWorldPlayers(seed, startYear);
  const coaches = buildInitialCoaches(seed, startYear);

  const staff: StaffMember[] = [];
  const clubs: CareerClub[] = CLUBS.map((base, idx) => {
    const tier = clubBaseTier(base);
    const balance =
      base.division === 1
        ? (tier >= 80 ? 95_000_000 : tier >= 75 ? 42_000_000 : 18_000_000)
        : 6_500_000;
    const transferBudget = Math.round(balance * 0.48);
    const wageBudget = Math.round(balance * 0.012);
    const tactics = {
      ...createDefaultTacticalSettings(),
      ...PHILOSOPHIES[base.style],
    };

    const club: CareerClub = {
      ...base,
      balance,
      debt: 0,
      transferBudget,
      wageBudget,
      stadiumName: `Estadio ${base.name}`,
      stadiumCapacity: base.division === 1 ? (tier >= 80 ? 68000 : 34000) : 18500,
      reputation: Math.min(95, tier + (base.division === 1 ? 6 : 0)),
      trainingFacility: base.division === 1 ? (tier >= 78 ? 4 : 3) : 2,
      youthFacility: base.division === 1 ? (tier >= 78 ? 4 : 3) : 2,
      scoutingNetwork: base.division === 1 ? 3 : 2,
      tactics,
      lineupPlayerIds: [],
      benchPlayerIds: [],
      individualTactics: {},
      tacticVariants: [
        { id: 'var-1', name: 'Plan Principal', formation: base.formation, tactics: { ...tactics }, individualTactics: {} },
        { id: 'var-2', name: 'Ofensivo', formation: '4-2-3-1', tactics: { ...tactics, mentality: 1, pressure: Math.min(95, tactics.pressure + 12) }, individualTactics: {} },
        { id: 'var-3', name: 'Contragolpe', formation: '5-3-2', tactics: { ...tactics, mentality: -1, counter: true, defensiveLine: Math.max(25, tactics.defensiveLine - 14) }, individualTactics: {} },
      ],
      activeTacticVariant: 0,
      setPieces: {},
      weeklySchedule: createDefaultWeeklySchedule(),
      trainingFocus: 'balanced',
      trainingIntensity: 'medium',
      boardConfidence: 76,
      objective: '',
      fanMood: 75,
      boardRequestsUsedSeason: 0,
    };
    club.objective = initialBoardObjective(club);

    const roster = players.filter((p) => p.clubId === club.id);
    const picked = selectBestLineup(club, roster, startDate);
    club.lineupPlayerIds = picked.starters;
    club.benchPlayerIds = picked.bench;
    club.setPieces = {
      captainId: roster.find((p) => p.id === picked.starters[2])?.id ?? picked.starters[0],
      penaltyTakerId: picked.starters[9] ?? picked.starters[10],
      cornerTakerId: picked.starters[7] ?? picked.starters[6],
      freeKickTakerId: picked.starters[7] ?? picked.starters[9],
    };

    const clubRoles = idx === CLUBS.findIndex((c) => c.id === userClubId) ? STAFF_ROLES : STAFF_ROLES.slice(0, 6);
    clubRoles.forEach((role, rIdx) => {
      const rating = Math.min(95, Math.max(55, tier + Math.floor((rng() - 0.5) * 14)));
      staff.push({
        id: `STF-${club.id}-${rIdx + 1}`,
        clubId: club.id,
        name: STAFF_NAMES[(idx + rIdx * 3) % STAFF_NAMES.length],
        role,
        rating,
        weeklyWage: base.division === 1 ? 4800 + rIdx * 650 : 1900 + rIdx * 300,
        nationality: 'España',
        specialty: SPECIALTIES[(idx + rIdx) % SPECIALTIES.length],
        experience: 4 + Math.floor(rng() * 14),
        contractExpiresAt: `${startYear + 1 + Math.floor(rng() * 3)}-06-30`,
        reputation: rating,
      });
    });

    return club;
  });

  // Mercado libre de cuerpo técnico disponible para contratar
  for (let i = 0; i < 24; i++) {
    const role = STAFF_ROLES[i % STAFF_ROLES.length];
    const rating = 62 + Math.floor(rng() * 28);
    staff.push({
      id: `STF-FREE-${i + 1}`,
      clubId: null,
      name: STAFF_NAMES[(i * 7 + 3) % STAFF_NAMES.length],
      role,
      rating,
      weeklyWage: Math.round(1600 + (rating - 55) * 180),
      nationality: i % 4 === 0 ? 'Argentina' : i % 5 === 0 ? 'Portugal' : 'España',
      specialty: SPECIALTIES[i % SPECIALTIES.length],
      experience: 3 + Math.floor(rng() * 18),
      contractExpiresAt: `${startYear + 2}-06-30`,
      reputation: rating,
    });
  }

  // Asegurar que la plantilla tiene algunos jugadores transferibles al inicio para mercado vivo
  for (const p of players) {
    if (p.clubId && p.clubId !== userClubId && rng() < 0.08) {
      p.transferListed = true;
    }
  }

  const userClub = clubs.find((c) => c.id === userClubId) ?? clubs[0];
  const matches = generateSeasonCalendar(clubs, startYear);

  const state: CareerState = {
    version: 1,
    seed,
    careerId: `career-${Date.now()}-${Math.floor(rng() * 10000)}`,
    managerName,
    managerProfile: {
      nationality: managerProfile?.nationality ?? 'España',
      avatarHue: managerProfile?.avatarHue ?? 158,
      tacticalStyle: managerProfile?.tacticalStyle ?? 'balanced',
      experience: managerProfile?.experience ?? 'Profesional',
      reputation: managerProfile?.reputation ?? 68,
    },
    userClubId: userClub.id,
    difficulty,
    currentDate: startDate,
    season: startYear,
    seasonLabel: `${startYear} / ${startYear + 1}`,
    nextPlayerSeq: nextSeq,
    clubs,
    players,
    retiredPlayers: [],
    coaches,
    staff,
    youthCandidates: [],
    matches,
    copaRound: 1,
    copaChampionId: null,
    euroRound: 1,
    euroChampionId: null,
    transfers: [],
    offers: [],
    shortlistIds: [],
    scoutKnowledge: {},
    scoutAssignments: [],
    finances: [],
    news: [
      {
        id: `NWS-INIT-1`,
        date: startDate,
        category: 'directiva',
        title: `${managerName} asume el mando de ${userClub.name}`,
        body: `La directiva presenta el proyecto deportivo para la temporada ${startYear}/${startYear + 1} con el objetivo: ${userClub.objective}.`,
        clubId: userClub.id,
      },
    ],
    inbox: [
      {
        id: `MSG-INIT-1`,
        date: startDate,
        from: 'Presidencia',
        subject: `Bienvenido a ${userClub.name}`,
        body: `Te deseamos éxito al frente del primer equipo. Objetivo marcado para este curso: ${userClub.objective}. Presupuesto para fichajes: ${(userClub.transferBudget / 1_000_000).toFixed(1)} M€.`,
        read: false,
        archived: false,
        actionScreen: 'squad',
      },
    ],
    history: [],
    settings: {
      autoSave: true,
      autosaveFrequency: 'weekly',
      currency: 'EUR',
      simSpeed: 'normal',
      uiScale: 'normal',
      soundEnabled: true,
      musicEnabled: false,
      volume: 80,
      language: 'es',
      pitchQuality: 'high',
      animationsEnabled: true,
    },
  };

  return state;
}

export function assertWorldIntegrity(state: CareerState): void {
  const playerIds = new Set<string>();
  for (const p of state.players) {
    if (playerIds.has(p.id)) {
      throw new Error(`Jugador duplicado detectado: ${p.id}`);
    }
    playerIds.add(p.id);
  }
  for (const r of state.retiredPlayers) {
    if (playerIds.has(r.id)) {
      throw new Error(`Jugador retirado duplicado en activos: ${r.id}`);
    }
    playerIds.add(r.id);
  }

  const div1 = state.clubs.filter((c) => c.division === 1);
  const div2 = state.clubs.filter((c) => c.division === 2);
  if (div1.length !== 20 || div2.length !== 22) {
    throw new Error(`Integridad de divisiones rota: 1ª=${div1.length}, 2ª=${div2.length}`);
  }
  const clubIds = new Set(state.clubs.map((c) => c.id));
  if (clubIds.size !== 42) {
    throw new Error(`Clubes duplicados detectados (${clubIds.size}/42)`);
  }
}
