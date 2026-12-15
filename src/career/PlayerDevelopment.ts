import {
  computeOverall,
  estimateMarketValue,
  positionGroupOf,
  type PersistentPlayer,
  type PlayerAttributes,
} from '../data/players';
import { ageGroupRate } from './PlayerAging';
import type { CareerClub, CareerState, StaffMember } from './CareerState';

const PHYSICAL_KEYS: (keyof PlayerAttributes)[] = ['pace', 'acceleration', 'stamina', 'strength'];
const MENTAL_KEYS: (keyof PlayerAttributes)[] = ['positioning', 'decisions', 'composure', 'vision'];
const TECH_KEYS: (keyof PlayerAttributes)[] = ['passing', 'dribbling', 'firstTouch', 'finishing', 'longShots', 'tackling', 'marking'];

function clamp99(v: number): number {
  return Math.max(25, Math.min(99, Math.round(v)));
}

export function evolvePlayerCycle(
  player: PersistentPlayer,
  club: CareerClub | undefined,
  currentDate: string,
  rng: () => number,
  cyclesPerSeason = 4,
  staffBonus = 1
): void {
  const beforeOverall = player.overall;
  const rate = ageGroupRate(player, currentDate);
  const group = positionGroupOf(player.primaryPosition);
  const minutesFactor = Math.min(1.4, 0.55 + player.seasonStats.minutes / 1800);
  const facilitiesFactor = club ? 0.85 + club.trainingFacility * 0.08 : 0.75;
  const focusBoost =
    player.individualTraining && player.individualTraining !== 'balanced'
      ? player.individualTraining
      : club?.trainingFocus ?? 'balanced';
  const injuredPenalty = player.injuredUntil && player.injuredUntil > currentDate ? 0.35 : 1;
  const potentialRoom = Math.max(0, player.potential - player.overall);
  const devSpeed = player.genetics.developmentSpeed * (player.consistency / 100 + 0.5);

  const scale = (1 / cyclesPerSeason) * minutesFactor * facilitiesFactor * injuredPenalty * devSpeed * staffBonus;

  for (const key of PHYSICAL_KEYS) {
    const base = rate.physicalDelta * scale * (focusBoost === 'physical' ? 1.35 : 1);
    const delta = base > 0 ? (potentialRoom > 0 ? base * (0.6 + rng() * 0.7) : base * 0.15) : base * (0.7 + rng() * 0.5);
    player.attributes[key] = clamp99(player.attributes[key] + delta);
  }

  for (const key of MENTAL_KEYS) {
    const base = rate.mentalDelta * scale * (focusBoost === 'tactical' ? 1.35 : 1);
    const delta = base * (0.5 + rng() * 0.7);
    player.attributes[key] = clamp99(player.attributes[key] + delta);
  }

  for (const key of TECH_KEYS) {
    if (group === 'GK') continue;
    let focusMul = 1;
    if (focusBoost === 'attacking' && (key === 'finishing' || key === 'longShots')) focusMul = 1.4;
    if (focusBoost === 'finishing' && (key === 'finishing' || key === 'longShots')) focusMul = 1.5;
    if (focusBoost === 'defending' && (key === 'tackling' || key === 'marking')) focusMul = 1.4;
    if (focusBoost === 'passing' && (key === 'passing' || key === 'firstTouch')) focusMul = 1.5;
    if (focusBoost === 'technical' && (key === 'passing' || key === 'dribbling' || key === 'firstTouch')) {
      focusMul = 1.4;
    }

    const canGrow = potentialRoom > 0 && rate.growthBias > 0;
    const raw = canGrow ? rate.growthBias * 0.55 * scale * focusMul * (0.4 + rng() * 0.9) : rate.growthBias < -0.5 ? rate.growthBias * 0.25 : 0;
    player.attributes[key] = clamp99(player.attributes[key] + raw);
  }

  if (group === 'GK') {
    const gkGrowth =
      potentialRoom > 0 && rate.growthBias > 0
        ? rate.growthBias * 0.8 * scale
        : rate.age >= 36
          ? -0.4 * scale
          : 0.15 * scale;
    player.attributes.goalkeeping = clamp99(player.attributes.goalkeeping + gkGrowth);
  }

  player.overall = computeOverall(player.primaryPosition, player.attributes);
  player.developmentDelta = player.overall - beforeOverall;
  player.marketValue = estimateMarketValue(player.overall, player.potential, rate.age);
}

function clubStaffDevFactor(staffList: StaffMember[]): number {
  if (!staffList.length) return 0.95;
  const relevant = staffList.filter(
    (s) => s.role === 'Segundo entrenador' || s.role === 'Preparador físico' || s.role === 'Preparador'
  );
  if (!relevant.length) return 0.98;
  const avg = relevant.reduce((sum, s) => sum + s.rating, 0) / relevant.length;
  return 0.88 + (avg / 100) * 0.28;
}

export function processMonthlyDevelopment(state: CareerState, rng: () => number): void {
  const clubMap = new Map(state.clubs.map((c) => [c.id, c]));
  const staffByClub = new Map<string, StaffMember[]>();
  for (const s of state.staff) {
    if (!s.clubId) continue;
    const arr = staffByClub.get(s.clubId) ?? [];
    arr.push(s);
    staffByClub.set(s.clubId, arr);
  }

  for (const p of state.players) {
    const club = p.clubId ? clubMap.get(p.clubId) : undefined;
    const staffBonus = p.clubId ? clubStaffDevFactor(staffByClub.get(p.clubId) ?? []) : 0.85;
    evolvePlayerCycle(p, club, state.currentDate, rng, 10, staffBonus);
  }
}

export function developWorldPlayers(state: CareerState, rng: () => number): void {
  const clubMap = new Map(state.clubs.map((c) => [c.id, c]));
  const staffByClub = new Map<string, StaffMember[]>();
  for (const s of state.staff) {
    if (!s.clubId) continue;
    const arr = staffByClub.get(s.clubId) ?? [];
    arr.push(s);
    staffByClub.set(s.clubId, arr);
  }
  for (const p of state.players) {
    const club = p.clubId ? clubMap.get(p.clubId) : undefined;
    const staffBonus = p.clubId ? clubStaffDevFactor(staffByClub.get(p.clubId) ?? []) : 0.85;
    evolvePlayerCycle(p, club, state.currentDate, rng, 2, staffBonus);
  }
}
