import type { PersistentPlayer } from '../data/players';
import { estimateWeeklyWage } from '../data/players';
import type { CareerClub, CareerState } from './CareerState';
import { addNews } from './NewsEngine';

export function renewPlayerContract(
  state: CareerState,
  player: PersistentPlayer,
  club: CareerClub,
  offeredWage: number,
  years: number
): { accepted: boolean; message: string } {
  if (player.clubId !== club.id) {
    return { accepted: false, message: 'El jugador no pertenece al club.' };
  }

  const desiredWage = Math.max(
    1400,
    estimateWeeklyWage(Math.max(player.overall, Math.round((player.overall + player.potential) / 2)), club.division)
  );

  if (offeredWage < desiredWage * 0.82) {
    return {
      accepted: false,
      message: `${player.displayName} considera insuficiente el salario (${Math.round(offeredWage)} €/sem; pide ~${desiredWage} €/sem).`,
    };
  }

  const currentYear = Number(state.currentDate.slice(0, 4));
  player.contract.weeklyWage = Math.round(offeredWage);
  player.contract.expiresAt = `${currentYear + Math.max(1, Math.min(5, years))}-06-30`;
  player.contract.releaseClause = Math.round(player.marketValue * 2.1);
  player.morale = Math.min(100, player.morale + 10);

  if (club.id === state.userClubId) {
    addNews(
      state,
      'fichaje',
      `Renovación cerrada: ${player.displayName}`,
      `${player.displayName} amplía su contrato con ${club.name} hasta ${player.contract.expiresAt}.`,
      club.id
    );
  }

  return {
    accepted: true,
    message: `${player.displayName} renovado hasta ${player.contract.expiresAt}.`,
  };
}

export function releaseExpiredContracts(state: CareerState): string[] {
  const releasedIds: string[] = [];
  const clubMap = new Map(state.clubs.map((c) => [c.id, c]));

  for (const player of state.players) {
    if (!player.clubId) continue;
    if (player.contract.expiresAt <= state.currentDate) {
      const club = clubMap.get(player.clubId);
      if (club && club.id !== state.userClubId) {
        // Los clubes IA renuevan automáticamente a titulares clave con contrato por expirar
        const isCore = club.lineupPlayerIds.includes(player.id) && player.overall >= 66;
        if (isCore) {
          const nextYear = Number(state.currentDate.slice(0, 4)) + 2;
          player.contract.expiresAt = `${nextYear}-06-30`;
          continue;
        }
      }

      if (club) {
        club.lineupPlayerIds = club.lineupPlayerIds.filter((id) => id !== player.id);
        club.benchPlayerIds = club.benchPlayerIds.filter((id) => id !== player.id);
      }

      player.clubId = null;
      player.contract.clubId = null;
      player.contract.weeklyWage = 0;
      player.transferListed = false;
      releasedIds.push(player.id);
    }
  }

  return releasedIds;
}
