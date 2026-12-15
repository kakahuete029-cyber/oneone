import { positionGroupOf } from '../data/players';
import { calculateAge, positionPeakProfile } from './PlayerAging';
import type { CareerState } from './CareerState';

export function processRetirements(state: CareerState, rng: () => number): string[] {
  const retiredIds: string[] = [];
  const remaining = [];

  for (const player of state.players) {
    const age = calculateAge(player.birthDate, state.currentDate);
    const group = positionGroupOf(player.primaryPosition);
    const profile = positionPeakProfile(group);
    const threshold = profile.retirementAge;

    let retireChance = 0;
    if (age >= 41) {
      retireChance = 0.85;
    } else if (age >= threshold) {
      retireChance = Math.min(0.7, 0.16 + (age - threshold) * 0.18 - (player.genetics.longevity - 1) * 0.15);
    } else if (age >= 34 && !player.clubId) {
      retireChance = 0.35;
    }

    if (retireChance > 0 && rng() < retireChance) {
      player.clubId = null;
      player.contract.clubId = null;
      player.contract.weeklyWage = 0;
      state.retiredPlayers.push(player);
      retiredIds.push(player.id);
    } else {
      remaining.push(player);
    }
  }

  state.players = remaining;

  if (retiredIds.length > 0) {
    const retiredSet = new Set(retiredIds);
    for (const club of state.clubs) {
      club.lineupPlayerIds = club.lineupPlayerIds.filter((id) => !retiredSet.has(id));
      club.benchPlayerIds = club.benchPlayerIds.filter((id) => !retiredSet.has(id));
    }
  }

  return retiredIds;
}
