import { addDays } from './CalendarEngine';
import type { CareerClub, CareerState } from './CareerState';
import type { PersistentPlayer } from '../data/players';
import { addNews } from './NewsEngine';

const INJURIES = [
  { name: 'Sobrecarga muscular', minDays: 5, maxDays: 10 },
  { name: 'Esguince de tobillo', minDays: 10, maxDays: 21 },
  { name: 'Rotura fibrilar', minDays: 18, maxDays: 35 },
  { name: 'Distensión de rodilla', minDays: 21, maxDays: 45 },
  { name: 'Contusión costal', minDays: 6, maxDays: 14 },
];

export function healExpiredInjuries(state: CareerState): number {
  let healed = 0;
  for (const p of state.players) {
    if (p.injuredUntil && p.injuredUntil <= state.currentDate) {
      p.injuredUntil = null;
      p.injuryReason = null;
      p.fitness = Math.max(p.fitness, 0.84);
      healed++;
    }
  }
  return healed;
}

export function applyPlayerInjury(
  state: CareerState,
  player: PersistentPlayer,
  rng: () => number,
  source: 'match' | 'training'
): void {
  if (player.injuredUntil && player.injuredUntil > state.currentDate) return;
  const template = INJURIES[Math.floor(rng() * INJURIES.length)];
  const days =
    template.minDays + Math.floor(rng() * (template.maxDays - template.minDays + 1));
  player.injuredUntil = addDays(state.currentDate, days);
  player.injuryReason = template.name;
  player.fitness = Math.max(0.45, player.fitness - 0.18);
  if (!player.injuryHistory) player.injuryHistory = [];
  player.injuryHistory.unshift({
    date: state.currentDate,
    reason: template.name,
    days,
  });

  if (player.clubId === state.userClubId) {
    addNews(
      state,
      'lesion',
      `Parte médico: ${player.displayName}`,
      `${player.displayName} sufre ${template.name.toLowerCase()} durante el ${
        source === 'match' ? 'encuentro' : 'entrenamiento'
      } y estará de baja unos ${days} días.`,
      player.clubId
    );
  }
}

export function rollTrainingInjuries(
  state: CareerState,
  club: CareerClub,
  rng: () => number
): void {
  const intensityFactor =
    club.trainingIntensity === 'intense' ? 1.8 : club.trainingIntensity === 'light' ? 0.45 : 1;
  if (club.trainingFocus === 'recovery') return;

  const roster = state.players.filter((p) => p.clubId === club.id && !p.injuredUntil);
  for (const p of roster) {
    const risk = 0.0005 * intensityFactor * (0.7 + p.genetics.injuryProneness) * (1.25 - p.fitness);
    if (rng() < risk) {
      applyPlayerInjury(state, p, rng, 'training');
    }
  }
}
