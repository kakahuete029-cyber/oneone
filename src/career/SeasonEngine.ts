import { createSeededRng } from '../data/players';
import { selectBestLineup } from '../engine/ai/SquadSelection';
import { initialBoardObjective } from './BoardEngine';
import type { CareerState, SeasonHistoryEntry } from './CareerState';
import {
  applyPromotionRelegation,
  computeLeagueTable,
  generateSeasonCalendar,
} from './CompetitionEngine';
import { releaseExpiredContracts } from './ContractEngine';
import { recordFinancialTransaction } from './FinanceEngine';
import { addInboxMessage, addNews } from './NewsEngine';
import { developWorldPlayers } from './PlayerDevelopment';
import { processRetirements } from './RetirementEngine';
import { returnExpiredLoans } from './TransferEngine';
import { runAnnualYouthIntake } from './YouthGenerator';

export function rollOverSeason(state: CareerState): SeasonHistoryEntry {
  const rng = createSeededRng(state.seed + state.season * 997);
  const finishedSeason = state.season;

  const pd1Table = computeLeagueTable(state.clubs, state.matches, 'PD1', finishedSeason);
  const pd2Table = computeLeagueTable(state.clubs, state.matches, 'PD2', finishedSeason);

  const pd1Champ = state.clubs.find((c) => c.id === pd1Table[0]?.clubId) ?? state.clubs[0];
  const pd2Champ = state.clubs.find((c) => c.id === pd2Table[0]?.clubId) ?? state.clubs[20];
  const copaChamp =
    state.clubs.find((c) => c.id === state.copaChampionId) ?? pd1Champ;

  const clubMap = new Map(state.clubs.map((c) => [c.id, c]));
  const topScorer = [...state.players].sort(
    (a, b) => b.seasonStats.goals - a.seasonStats.goals
  )[0];

  const userClub = clubMap.get(state.userClubId)!;
  const userTable = userClub.division === 1 ? pd1Table : pd2Table;
  const userPos = Math.max(1, userTable.findIndex((r) => r.clubId === userClub.id) + 1);

  // Premios económicos por clasificación
  pd1Table.forEach((row, idx) => {
    const club = clubMap.get(row.clubId);
    if (!club) return;
    const prize = Math.max(8_000_000, 42_000_000 - idx * 1_600_000);
    recordFinancialTransaction(
      state,
      club,
      'prize',
      `Premio de clasificación Primera División (${idx + 1}º)`,
      prize
    );
  });
  pd2Table.forEach((row, idx) => {
    const club = clubMap.get(row.clubId);
    if (!club) return;
    const prize = Math.max(1_800_000, 8_500_000 - idx * 280_000);
    recordFinancialTransaction(
      state,
      club,
      'prize',
      `Premio de clasificación Segunda División (${idx + 1}º)`,
      prize
    );
  });

  // Guardar historial de cada jugador y reiniciar estadísticas de temporada
  for (const player of state.players) {
    if (player.seasonStats.appearances > 0 && player.clubId) {
      const club = clubMap.get(player.clubId);
      player.history.push({
        season: finishedSeason,
        clubId: player.clubId,
        clubName: club?.name ?? player.clubId,
        appearances: player.seasonStats.appearances,
        goals: player.seasonStats.goals,
        assists: player.seasonStats.assists,
        minutes: player.seasonStats.minutes,
        avgRating: Number(
          (player.seasonStats.ratingSum / Math.max(1, player.seasonStats.appearances)).toFixed(2)
        ),
      });
    }
    player.seasonStats = {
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
    };
    player.yellowCards = 0;
    player.redCards = 0;
    player.suspendedMatches = 0;
    player.fitness = 0.96;
  }

  // Ascensos y descensos (3 bajan de 1ª, 3 suben de 2ª)
  const { promotedIds, relegatedIds } = applyPromotionRelegation(state, pd1Table, pd2Table);

  const euroChamp =
    state.euroChampionId ? state.clubs.find((c) => c.id === state.euroChampionId) : undefined;

  const historyEntry: SeasonHistoryEntry = {
    season: finishedSeason,
    label: `${finishedSeason} / ${finishedSeason + 1}`,
    pd1ChampionId: pd1Champ.id,
    pd1ChampionName: pd1Champ.name,
    pd2ChampionId: pd2Champ.id,
    pd2ChampionName: pd2Champ.name,
    copaChampionId: copaChamp.id,
    copaChampionName: copaChamp.name,
    euroChampionId: euroChamp?.id,
    euroChampionName: euroChamp?.name,
    topScorerName: topScorer ? topScorer.displayName : '—',
    topScorerGoals: topScorer?.seasonStats.goals ?? 0,
    promotedIds,
    relegatedIds,
    userClubId: userClub.id,
    userPosition: userPos,
    userDivision: userClub.division,
    managerName: state.managerName,
  };
  state.history.unshift(historyEntry);

  // Avance a nueva temporada
  const nextSeason = finishedSeason + 1;
  state.season = nextSeason;
  state.seasonLabel = `${nextSeason} / ${nextSeason + 1}`;
  state.currentDate = `${nextSeason}-07-01`;

  // Devolución de cesiones, evolución, retiradas, contratos expirados y nueva cantera
  returnExpiredLoans(state);
  developWorldPlayers(state, rng);
  processRetirements(state, rng);
  releaseExpiredContracts(state);
  runAnnualYouthIntake(state, rng);

  // Actualizar presupuestos, objetivos y once inicial para cada club
  for (const club of state.clubs) {
    club.transferBudget = Math.max(
      club.division === 1 ? 6_000_000 : 1_500_000,
      Math.round(club.balance * 0.42)
    );
    club.boardRequestsUsedSeason = 0;
    club.objective = initialBoardObjective(club);
    const roster = state.players.filter((p) => p.clubId === club.id);
    const picked = selectBestLineup(club, roster, state.currentDate);
    club.lineupPlayerIds = picked.starters;
    club.benchPlayerIds = picked.bench;
  }

  // Limpiar partidos viejos archivados dejando último resumen si se desea mantener memoria ligera en 50 temporadas
  state.matches = generateSeasonCalendar(state.clubs, nextSeason);
  state.copaRound = 1;
  state.copaChampionId = null;
  state.euroRound = 1;
  state.euroChampionId = null;

  addNews(
    state,
    'competicion',
    `Arranca la temporada ${state.seasonLabel}`,
    `${pd1Champ.name} defiende corona en Primera División mientras ${promotedIds.join(', ')} celebran el ascenso.`,
    state.userClubId
  );
  addInboxMessage(
    state,
    'Consejo de Administración',
    `Planificación ${state.seasonLabel}`,
    `Finalizaste ${userPos}º la campaña anterior. Nuevo objetivo: ${userClub.objective}. Presupuesto de fichajes fijado en ${(userClub.transferBudget / 1_000_000).toFixed(1)} M€.`,
    'finances'
  );

  return historyEntry;
}
