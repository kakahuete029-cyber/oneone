import {
  clubBaseTier,
  generatePlayer,
  type PersistentPlayer,
  type PlayerPosition,
} from '../data/players';
import type { CareerClub, CareerState } from './CareerState';

const YOUTH_POSITIONS: PlayerPosition[] = [
  'POR', 'LD', 'DFC', 'LI', 'MCD', 'MC', 'MCO', 'ED', 'EI', 'DC',
];

export function allocateUniquePlayerId(state: CareerState): string {
  const seq = state.nextPlayerSeq;
  state.nextPlayerSeq += 1;
  return `PLR-${String(seq).padStart(6, '0')}`;
}

export function generateYouthBatch(
  state: CareerState,
  club: CareerClub,
  count: number,
  rng: () => number
): PersistentPlayer[] {
  const currentYear = Number(state.currentDate.slice(0, 4));
  const facilityBonus = (club.youthFacility - 2) * 3;
  const tier = clubBaseTier(club);
  const created: PersistentPlayer[] = [];

  for (let i = 0; i < count; i++) {
    const pos = YOUTH_POSITIONS[Math.floor(rng() * YOUTH_POSITIONS.length)];
    const age = 15 + Math.floor(rng() * 3); // 15..17
    const baseRating = Math.max(46, Math.min(72, tier - 18 + facilityBonus + rng() * 10));
    const player = generatePlayer({
      id: allocateUniquePlayerId(state),
      clubId: club.id,
      division: club.division,
      position: pos,
      shirtNumber: 30 + ((state.nextPlayerSeq + i) % 20),
      baseRating,
      birthYear: currentYear - age,
      currentYear,
      rng,
    });
    player.potential = Math.min(97, Math.max(player.overall + 8, Math.round(tier - 4 + facilityBonus + rng() * 20)));
    created.push(player);
  }

  return created;
}

export function runAnnualYouthIntake(state: CareerState, rng: () => number): number {
  let total = 0;
  for (const club of state.clubs) {
    const clubPlayersCount = state.players.filter((p) => p.clubId === club.id).length;
    const deficit = Math.max(0, 18 - clubPlayersCount);
    const desired = Math.max(deficit, clubPlayersCount < 21 ? 3 : 2);
    const intake = generateYouthBatch(state, club, desired, rng);

    if (club.id === state.userClubId) {
      // Garantizar mínimo de 16 futbolistas en plantilla y enviar resto a cantera elegible
      const urgentNeed = Math.max(0, 16 - clubPlayersCount);
      for (let i = 0; i < intake.length; i++) {
        const candidate = intake[i];
        candidate.clubId = club.id;
        if (i < urgentNeed) {
          state.players.push(candidate);
        } else {
          state.youthCandidates.push(candidate);
        }
      }
      if (state.youthCandidates.length > 24) {
        state.youthCandidates.splice(0, state.youthCandidates.length - 24);
      }
    } else {
      state.players.push(...intake);
    }
    total += intake.length;
  }
  return total;
}

export function promoteYouthCandidate(state: CareerState, candidateId: string): PersistentPlayer | null {
  const idx = state.youthCandidates.findIndex((p) => p.id === candidateId);
  if (idx === -1) return null;
  const [candidate] = state.youthCandidates.splice(idx, 1);
  candidate.clubId = state.userClubId;
  candidate.contract.clubId = state.userClubId;
  candidate.contract.weeklyWage = Math.max(1200, Math.round(candidate.overall * 40));
  const currentYear = Number(state.currentDate.slice(0, 4));
  candidate.contract.expiresAt = `${currentYear + 3}-06-30`;
  state.players.push(candidate);
  return candidate;
}

export function retrainYouthPosition(
  player: PersistentPlayer,
  newPosition: PlayerPosition
): void {
  if (player.primaryPosition === newPosition) return;
  if (!player.secondaryPositions.includes(newPosition)) {
    player.secondaryPositions.unshift(newPosition);
    if (player.secondaryPositions.length > 3) {
      player.secondaryPositions.length = 3;
    }
  }
}

export function loanYouthOut(
  state: CareerState,
  candidateId: string
): { ok: boolean; message: string } {
  const promoted = promoteYouthCandidate(state, candidateId);
  if (!promoted) {
    return { ok: false, message: 'Canterano no encontrado.' };
  }
  const dest = state.clubs.find((c) => c.id !== state.userClubId && c.division === 2);
  if (!dest) {
    return { ok: false, message: 'No hay clubes disponibles para cesión en este momento.' };
  }
  const currentYear = Number(state.currentDate.slice(0, 4));
  promoted.loanFromClubId = state.userClubId;
  promoted.loanExpiresAt = `${currentYear + 1}-06-30`;
  promoted.clubId = dest.id;
  return {
    ok: true,
    message: `${promoted.displayName} promovido y cedido a ${dest.name} hasta el 30 de junio.`,
  };
}
