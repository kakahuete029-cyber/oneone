import {
  positionGroupOf,
  createSeededRng,
  type PersistentPlayer,
} from '../data/players';
import { createAtmosphere, pickRandomWeather, type WeatherType } from '../sim/atmosphere';
import { clamp } from '../sim/math';
import {
  FORMATIONS,
  setFormation,
} from '../sim/physics';
import { applyIndividualTactic } from '../sim/tacticalRoles';
import type { MatchOptions, MatchState, Player } from '../sim/types';
import type { ProfessionalEngine } from '../engine/ProfessionalEngine';
import { selectBestLineup } from '../engine/ai/SquadSelection';
import type {
  CareerClub,
  CareerMatch,
  CareerMatchEventSummary,
  CareerState,
} from './CareerState';
import { recordFinancialTransaction } from './FinanceEngine';
import { applyPlayerInjury } from './InjuryEngine';
import { addNews } from './NewsEngine';
import { tryAdvanceCopaRound, tryAdvanceEuroRound } from './CompetitionEngine';

export interface ActiveCareerMatchConfig {
  careerMatchId: string;
  options: MatchOptions;
  homeClub: CareerClub;
  awayClub: CareerClub;
  homeLineup: PersistentPlayer[];
  awayLineup: PersistentPlayer[];
  homeBench: PersistentPlayer[];
  awayBench: PersistentPlayer[];
  subbedOffPlayers?: Player[];
  subbedInIds?: string[];
}

export interface PitchPlayerAnalytics {
  passesCompleted: number;
  passesAttempted: number;
  xg: number;
  xa: number;
  tackles: number;
  interceptions: number;
}

export interface CareerMatchPlaybackReport {
  matchId: string;
  homeGoals: number;
  awayGoals: number;
  homeXG: number;
  awayXG: number;
  homePossession: number;
  homeShots: number;
  awayShots: number;
  winnerClubId: string | null;
  events: CareerMatchEventSummary[];
  homePitchPlayers: Player[];
  awayPitchPlayers: Player[];
  subbedInPlayerIds: Set<string>;
  playerAnalytics?: Record<string, PitchPlayerAnalytics>;
}

function hydratePitchPlayerFromCareer(
  target: Player,
  cp: PersistentPlayer
): void {
  const attr = cp.attributes;
  target.playerId = cp.id;
  target.name = cp.displayName;
  target.n = cp.shirtNumber;
  target.skill = clamp(cp.overall / 100, 0.55, 0.99);
  target.max = target.keeper
    ? 7.4
    : clamp(7.2 + (attr.pace / 100) * 2.25, 7.2, 9.65);
  target.stamina = clamp(cp.fitness, 0.55, 1);
  target.attr.agility = clamp((attr.acceleration * 0.5 + attr.dribbling * 0.5) / 100, 0.5, 0.99);
  target.attr.intelligence = clamp((attr.decisions * 0.55 + attr.vision * 0.45) / 100, 0.5, 0.99);
  target.attr.positioning = clamp(attr.positioning / 100, 0.5, 0.99);
  target.experience = clamp((cp.composureFallback ?? attr.composure) / 100, 0.45, 0.98);
  target.personality = {
    creativity: clamp((attr.vision * 0.6 + attr.dribbling * 0.4) / 100, 0.4, 1),
    aggression: clamp((attr.tackling * 0.5 + attr.workRate * 0.5) / 100, 0.35, 0.98),
    accuracy: clamp((attr.finishing * 0.5 + attr.passing * 0.5) / 100, 0.5, 0.99),
    vision: clamp(attr.vision / 100, 0.45, 1),
    confidence: clamp((cp.morale / 100) * 0.5 + (attr.composure / 100) * 0.5, 0.45, 0.99),
    dribbling: clamp(attr.dribbling / 100, 0.45, 0.99),
    reaction: clamp(0.32 - (attr.decisions / 100) * 0.2, 0.09, 0.33),
    freedom: clamp(0.55 + (attr.vision / 100) * 0.85, 0.5, 1.45),
    positioning: clamp(attr.positioning / 100, 0.5, 0.99),
  };
}

declare module '../data/players' {
  interface PersistentPlayer {
    composureFallback?: number;
  }
}

export function buildMatchBridgeConfig(
  state: CareerState,
  match: CareerMatch,
  weather?: WeatherType
): ActiveCareerMatchConfig {
  const month = Number((match.date || state.currentDate).slice(5, 7)) || undefined;
  const resolvedWeather = weather ?? pickRandomWeather(month);
  const homeClub = state.clubs.find((c) => c.id === match.homeClubId)!;
  const awayClub = state.clubs.find((c) => c.id === match.awayClubId)!;
  const playerMap = new Map(state.players.map((p) => [p.id, p]));

  const resolveRoster = (club: CareerClub) => {
    const squad = state.players.filter((p) => p.clubId === club.id);
    const lineupValid =
      club.lineupPlayerIds.length === 11 &&
      club.lineupPlayerIds.every((id) => {
        const pl = playerMap.get(id);
        return pl && pl.clubId === club.id && (!pl.injuredUntil || pl.injuredUntil <= state.currentDate) && pl.suspendedMatches <= 0;
      });
    const picked = lineupValid
      ? { starters: club.lineupPlayerIds, bench: club.benchPlayerIds }
      : selectBestLineup(club, squad, state.currentDate);
    club.lineupPlayerIds = picked.starters;
    club.benchPlayerIds = picked.bench;
    return {
      lineup: picked.starters.map((id) => playerMap.get(id)!).filter(Boolean),
      bench: picked.bench.map((id) => playerMap.get(id)!).filter(Boolean),
    };
  };

  const home = resolveRoster(homeClub);
  const away = resolveRoster(awayClub);

  return {
    careerMatchId: match.id,
    options: {
      homeId: homeClub.id,
      awayId: awayClub.id,
      homeName: homeClub.name,
      awayName: awayClub.name,
      weather: resolvedWeather,
      dynamicWeather: true,
    },
    homeClub,
    awayClub,
    homeLineup: home.lineup,
    awayLineup: away.lineup,
    homeBench: home.bench,
    awayBench: away.bench,
  };
}

export function hydrateMatchStateFromCareer(
  matchState: MatchState,
  config: ActiveCareerMatchConfig
): void {
  matchState.options = { ...config.options };
  matchState.atmosphere = createAtmosphere(config.options.weather, config.options.dynamicWeather);
  Object.assign(matchState.configurations[0], config.homeClub.tactics);
  Object.assign(matchState.configurations[1], config.awayClub.tactics);
  setFormation(matchState, 0, config.homeClub.formation);
  setFormation(matchState, 1, config.awayClub.formation);

  const homePlayers = matchState.players.filter((p) => p.team === 0);
  const awayPlayers = matchState.players.filter((p) => p.team === 1);

  config.homeLineup.forEach((cp, idx) => {
    const pitchPlayer = homePlayers[idx];
    if (!pitchPlayer) return;
    hydratePitchPlayerFromCareer(pitchPlayer, cp);
    const custom = config.homeClub.individualTactics[cp.id];
    if (custom) applyIndividualTactic(pitchPlayer, custom);
  });

  config.awayLineup.forEach((cp, idx) => {
    const pitchPlayer = awayPlayers[idx];
    if (!pitchPlayer) return;
    hydratePitchPlayerFromCareer(pitchPlayer, cp);
    const custom = config.awayClub.individualTactics[cp.id];
    if (custom) applyIndividualTactic(pitchPlayer, custom);
  });
}

export function performLiveSubstitution(
  matchState: MatchState,
  team: 0 | 1,
  outPitchId: number,
  inCareerPlayer: PersistentPlayer,
  subbedOffArchive?: Player[],
  subbedInIds?: string[]
): boolean {
  const outPlayer = matchState.players.find(
    (p) => p.team === team && p.id === outPitchId && !p.keeper
  );
  if (!outPlayer || matchState.ball.owner === outPlayer) return false;

  if (subbedOffArchive) {
    subbedOffArchive.push(structuredClone(outPlayer));
  }
  if (subbedInIds && !subbedInIds.includes(inCareerPlayer.id)) {
    subbedInIds.push(inCareerPlayer.id);
  }

  hydratePitchPlayerFromCareer(outPlayer, inCareerPlayer);
  outPlayer.stats = {
    possession: 0,
    pressures: 0,
    shots: 0,
    goals: 0,
  };
  outPlayer.cool = 0;
  outPlayer.actionTime = 0;
  outPlayer.nextDecision = 0;
  return true;
}

export function applyCareerMatchReport(
  state: CareerState,
  report: CareerMatchPlaybackReport
): void {
  const match = state.matches.find((m) => m.id === report.matchId);
  if (!match || match.played) return;

  match.played = true;
  match.homeGoals = report.homeGoals;
  match.awayGoals = report.awayGoals;
  match.homeXG = Number(report.homeXG.toFixed(2));
  match.awayXG = Number(report.awayXG.toFixed(2));
  match.homePossession = Math.round(report.homePossession);
  match.homeShots = report.homeShots;
  match.awayShots = report.awayShots;
  match.events = report.events;
  match.winnerClubId =
    report.homeGoals > report.awayGoals
      ? match.homeClubId
      : report.awayGoals > report.homeGoals
        ? match.awayClubId
        : report.winnerClubId;

  const playerMap = new Map(state.players.map((p) => [p.id, p]));
  const homeClub = state.clubs.find((c) => c.id === match.homeClubId);
  const awayClub = state.clubs.find((c) => c.id === match.awayClubId);

  const applyPitchStats = (
    pitchPlayers: Player[],
    goalsConceded: number,
    won: boolean
  ) => {
    for (const pp of pitchPlayers) {
      const cp = playerMap.get(pp.playerId);
      if (!cp) continue;
      const isSub = report.subbedInPlayerIds.has(pp.playerId);
      const mins = isSub ? 30 : 90;
      cp.seasonStats.appearances += 1;
      if (!isSub) cp.seasonStats.starts += 1;
      cp.seasonStats.minutes += mins;
      cp.seasonStats.shots += pp.stats.shots;
      const extra = report.playerAnalytics?.[pp.playerId];
      if (extra) {
        cp.seasonStats.passesCompleted += extra.passesCompleted;
        cp.seasonStats.passesAttempted += extra.passesAttempted;
        cp.seasonStats.xg = Number(((cp.seasonStats.xg ?? 0) + extra.xg).toFixed(2));
        cp.seasonStats.xa = Number(((cp.seasonStats.xa ?? 0) + extra.xa).toFixed(2));
        cp.seasonStats.tackles = (cp.seasonStats.tackles ?? 0) + extra.tackles;
        cp.seasonStats.interceptions = (cp.seasonStats.interceptions ?? 0) + extra.interceptions;
      }
      cp.careerStats.appearances += 1;
      cp.careerStats.minutes += mins;
      if (cp.primaryPosition === 'POR' && goalsConceded === 0) {
        cp.seasonStats.cleanSheets += 1;
      }
      cp.fitness = clamp(pp.stamina, 0.55, 0.99);
      cp.morale = clamp(cp.morale + (won ? 3 : -1), 25, 100);
      const baseRating = clamp(6.2 + pp.stats.goals * 0.9 + (extra?.xa ?? 0) * 0.5 + (won ? 0.5 : 0), 5, 9.8);
      cp.seasonStats.ratingSum += baseRating;
    }
  };

  applyPitchStats(
    report.homePitchPlayers,
    report.awayGoals,
    report.homeGoals > report.awayGoals
  );
  applyPitchStats(
    report.awayPitchPlayers,
    report.homeGoals,
    report.awayGoals > report.homeGoals
  );

  // Goles y asistencias por jugador real (exacto sin duplicar goles)
  for (const ev of report.events) {
    if (ev.type === 'goal') {
      const scorer = playerMap.get(ev.playerId);
      if (scorer) {
        scorer.seasonStats.goals += 1;
        scorer.careerStats.goals += 1;
      }
      if (ev.assistPlayerId && ev.assistPlayerId !== ev.playerId) {
        const assister = playerMap.get(ev.assistPlayerId);
        if (assister) {
          assister.seasonStats.assists += 1;
          assister.careerStats.assists += 1;
        }
      }
    } else if (ev.type === 'yellow') {
      const p = playerMap.get(ev.playerId);
      if (p) {
        p.yellowCards += 1;
        if (p.yellowCards % 5 === 0) p.suspendedMatches += 1;
      }
    } else if (ev.type === 'red') {
      const p = playerMap.get(ev.playerId);
      if (p) {
        p.redCards += 1;
        p.suspendedMatches += 1;
      }
    }
  }

  // Taquilla de partido para el club local
  if (homeClub) {
    const attendanceRatio = homeClub.division === 1 ? 0.82 : 0.68;
    const ticketPrice = homeClub.division === 1 ? 44 : 24;
    const gate = Math.round(homeClub.stadiumCapacity * attendanceRatio * ticketPrice);
    recordFinancialTransaction(
      state,
      homeClub,
      'matchday',
      `Taquilla ${homeClub.name} vs ${awayClub?.name ?? match.awayClubId}`,
      gate
    );
  }

  if (match.competitionId === 'COPA') {
    if (match.homeGoals === match.awayGoals && !match.winnerClubId) {
      match.winnerClubId = match.homeClubId;
    }
    tryAdvanceCopaRound(state);
  } else if (match.competitionId === 'EURO') {
    if (match.homeGoals === match.awayGoals && !match.winnerClubId) {
      match.winnerClubId = match.homeClubId;
    }
    tryAdvanceEuroRound(state);
  }

  if (
    match.homeClubId === state.userClubId ||
    match.awayClubId === state.userClubId
  ) {
    addNews(
      state,
      'partido',
      `Resultado: ${homeClub?.id ?? match.homeClubId} ${match.homeGoals} - ${match.awayGoals} ${awayClub?.id ?? match.awayClubId}`,
      `${match.roundLabel} finalizada en ${homeClub?.stadiumName ?? 'el estadio'}.`,
      state.userClubId
    );
  }
}

export function simulateCareerMatchFast(
  state: CareerState,
  match: CareerMatch,
  rng?: () => number
): CareerMatchPlaybackReport {
  const rand = rng ?? createSeededRng(state.seed + match.round * 131 + match.homeClubId.charCodeAt(0) * 37);
  const homeClub = state.clubs.find((c) => c.id === match.homeClubId)!;
  const awayClub = state.clubs.find((c) => c.id === match.awayClubId)!;
  const playerMap = new Map(state.players.map((p) => [p.id, p]));

  const ensureEleven = (club: CareerClub) => {
    const squad = state.players.filter((p) => p.clubId === club.id);
    if (club.lineupPlayerIds.length !== 11) {
      const picked = selectBestLineup(club, squad, state.currentDate);
      club.lineupPlayerIds = picked.starters;
      club.benchPlayerIds = picked.bench;
    }
    const list = club.lineupPlayerIds.map((id) => playerMap.get(id)).filter(Boolean) as PersistentPlayer[];
    return list.length === 11 ? list : squad.slice(0, 11);
  };

  const homeXI = ensureEleven(homeClub);
  const awayXI = ensureEleven(awayClub);

  const avgRating = (list: PersistentPlayer[]) =>
    list.reduce((s, p) => s + p.overall * p.fitness, 0) / Math.max(1, list.length);

  const homeStrength = avgRating(homeXI) + 2.4; // ventaja de campo
  const awayStrength = avgRating(awayXI);
  const diff = (homeStrength - awayStrength) / 14;

  const expectedHome = clamp(1.32 + diff * 0.48, 0.35, 3.8);
  const expectedAway = clamp(1.05 - diff * 0.42, 0.25, 3.4);

  const samplePoisson = (lambda: number) => {
    const l = Math.exp(-lambda);
    let k = 0;
    let p = 1;
    do {
      k++;
      p *= rand();
    } while (p > l && k < 8);
    return k - 1;
  };

  const homeGoals = samplePoisson(expectedHome);
  const awayGoals = samplePoisson(expectedAway);

  const pickGoalAndAssist = (xi: PersistentPlayer[]) => {
    const outfield = xi.filter((p) => positionGroupOf(p.primaryPosition) !== 'GK');
    const scorers = outfield.length ? outfield : xi;
    if (scorers.length === 0) return null;
    const weighted = scorers.map((p) => {
      const grp = positionGroupOf(p.primaryPosition);
      const w = grp === 'FWD' ? 5 : grp === 'WING' ? 3.2 : grp === 'MID' ? 1.8 : 0.5;
      return { p, w };
    });
    const totalW = weighted.reduce((s, item) => s + item.w, 0);
    let r = rand() * totalW;
    let scorer = weighted[0].p;
    for (const item of weighted) {
      r -= item.w;
      if (r <= 0) {
        scorer = item.p;
        break;
      }
    }
    const assistPool = scorers.filter((p) => p.id !== scorer.id);
    const assister =
      assistPool.length > 0 && rand() < 0.72
        ? assistPool[Math.floor(rand() * assistPool.length)]
        : undefined;
    return { scorer, assister };
  };

  const events: CareerMatchEventSummary[] = [];
  for (let i = 0; i < homeGoals; i++) {
    const picked = pickGoalAndAssist(homeXI);
    if (!picked) continue;
    const { scorer, assister } = picked;
    events.push({
      minute: 1 + Math.floor(rand() * 89),
      type: 'goal',
      teamId: homeClub.id,
      playerId: scorer.id,
      playerName: scorer.displayName,
      assistPlayerId: assister?.id,
      assistPlayerName: assister?.displayName,
    });
  }
  for (let i = 0; i < awayGoals; i++) {
    const picked = pickGoalAndAssist(awayXI);
    if (!picked) continue;
    const { scorer, assister } = picked;
    events.push({
      minute: 1 + Math.floor(rand() * 89),
      type: 'goal',
      teamId: awayClub.id,
      playerId: scorer.id,
      playerName: scorer.displayName,
      assistPlayerId: assister?.id,
      assistPlayerName: assister?.displayName,
    });
  }

  // Pequeña probabilidad de tarjeta / lesión real
  for (const [clubId, xi] of [
    [homeClub.id, homeXI] as const,
    [awayClub.id, awayXI] as const,
  ]) {
    for (const p of xi) {
      if (rand() < 0.09) {
        events.push({
          minute: 15 + Math.floor(rand() * 72),
          type: 'yellow',
          teamId: clubId,
          playerId: p.id,
          playerName: p.displayName,
        });
      }
      if (rand() < 0.004 * (0.7 + p.genetics.injuryProneness)) {
        applyPlayerInjury(state, p, rand, 'match');
      }
    }
  }

  events.sort((a, b) => a.minute - b.minute);

  // Actualizar minutos/goles/asistencias directamente sin necesidad de objetos Player completos de 2D
  const matchUpdated: CareerMatch = {
    ...match,
    played: true,
    homeGoals,
    awayGoals,
    homeXG: Number((expectedHome * 0.92).toFixed(2)),
    awayXG: Number((expectedAway * 0.92).toFixed(2)),
    homePossession: Math.round(clamp(50 + diff * 12, 30, 72)),
    homeShots: Math.max(homeGoals + 2, Math.round(expectedHome * 5.2)),
    awayShots: Math.max(awayGoals + 2, Math.round(expectedAway * 5.2)),
    winnerClubId:
      homeGoals > awayGoals
        ? homeClub.id
        : awayGoals > homeGoals
          ? awayClub.id
          : match.competitionId === 'COPA'
            ? rand() < 0.55
              ? homeClub.id
              : awayClub.id
            : null,
    events,
  };

  const target = state.matches.find((m) => m.id === match.id);
  if (target) {
    Object.assign(target, matchUpdated);
  }

  // Stats de jugadores sincronizadas con métricas reales del partido simulado
  for (const [xi, oppGoals, won, teamPoss, teamXG] of [
    [homeXI, awayGoals, homeGoals > awayGoals, matchUpdated.homePossession ?? 50, matchUpdated.homeXG ?? 1] as const,
    [awayXI, homeGoals, awayGoals > homeGoals, 100 - (matchUpdated.homePossession ?? 50), matchUpdated.awayXG ?? 1] as const,
  ]) {
    const teamPassesBase = Math.round(teamPoss * 6.8);
    for (const cp of xi) {
      const grp = positionGroupOf(cp.primaryPosition);
      cp.seasonStats.appearances += 1;
      cp.seasonStats.starts += 1;
      cp.seasonStats.minutes += 90;
      const attPasses = Math.round((teamPassesBase / 11) * (grp === 'MID' ? 1.35 : grp === 'DEF' ? 1.05 : grp === 'GK' ? 0.55 : 0.78));
      const acc = clamp(0.68 + (cp.attributes.passing - 55) * 0.004, 0.62, 0.93);
      cp.seasonStats.passesAttempted += attPasses;
      cp.seasonStats.passesCompleted += Math.round(attPasses * acc);
      if (grp === 'FWD' || grp === 'WING') {
        cp.seasonStats.shots += Math.max(0, Math.round(rand() * 2.5));
        cp.seasonStats.xg = Number(((cp.seasonStats.xg ?? 0) + (teamXG / 5) * (0.5 + rand())).toFixed(2));
      } else if (grp === 'DEF' || grp === 'MID') {
        cp.seasonStats.tackles = (cp.seasonStats.tackles ?? 0) + Math.floor(rand() * 3.5);
        cp.seasonStats.interceptions = (cp.seasonStats.interceptions ?? 0) + Math.floor(rand() * 3);
      }
      cp.careerStats.appearances += 1;
      cp.careerStats.minutes += 90;
      if (cp.primaryPosition === 'POR' && oppGoals === 0) cp.seasonStats.cleanSheets += 1;
      cp.fitness = clamp(cp.fitness - 0.11, 0.58, 0.98);
      cp.morale = clamp(cp.morale + (won ? 2 : -1), 25, 100);
      cp.seasonStats.ratingSum += won ? 7.1 : 6.4;
    }
  }

  for (const ev of events) {
    const scorer = playerMap.get(ev.playerId);
    if (ev.type === 'goal' && scorer) {
      scorer.seasonStats.goals += 1;
      scorer.careerStats.goals += 1;
      if (ev.assistPlayerId && ev.assistPlayerId !== ev.playerId) {
        const assister = playerMap.get(ev.assistPlayerId);
        if (assister) {
          assister.seasonStats.assists += 1;
          assister.careerStats.assists += 1;
          assister.seasonStats.xa = Number(((assister.seasonStats.xa ?? 0) + 0.28).toFixed(2));
        }
      }
    } else if (ev.type === 'yellow' && scorer) {
      scorer.yellowCards += 1;
      if (scorer.yellowCards % 5 === 0) scorer.suspendedMatches += 1;
    }
  }

  // Taquilla local
  const gate = Math.round(
    homeClub.stadiumCapacity * (homeClub.division === 1 ? 0.8 : 0.65) * (homeClub.division === 1 ? 42 : 22)
  );
  recordFinancialTransaction(
    state,
    homeClub,
    'matchday',
    `Taquilla ${homeClub.name} vs ${awayClub.name}`,
    gate
  );

  if (match.competitionId === 'COPA') {
    tryAdvanceCopaRound(state);
  } else if (match.competitionId === 'EURO') {
    tryAdvanceEuroRound(state);
  }

  return {
    matchId: match.id,
    homeGoals,
    awayGoals,
    homeXG: matchUpdated.homeXG ?? 1,
    awayXG: matchUpdated.awayXG ?? 1,
    homePossession: matchUpdated.homePossession ?? 50,
    homeShots: matchUpdated.homeShots ?? 6,
    awayShots: matchUpdated.awayShots ?? 6,
    winnerClubId: matchUpdated.winnerClubId ?? null,
    events,
    homePitchPlayers: [],
    awayPitchPlayers: [],
    subbedInPlayerIds: new Set(),
  };
}

export function extractLiveMatchReport(
  matchId: string,
  matchState: MatchState,
  engine: ProfessionalEngine,
  homeClubId: string,
  awayClubId: string,
  subbedOffPlayers: readonly Player[] = [],
  subbedInIds: readonly string[] = []
): CareerMatchPlaybackReport {
  const homePlayers = matchState.players.filter((p) => p.team === 0);
  const awayPlayers = matchState.players.filter((p) => p.team === 1);
  const allHome = [...homePlayers, ...subbedOffPlayers.filter((p) => p.team === 0)];
  const allAway = [...awayPlayers, ...subbedOffPlayers.filter((p) => p.team === 1)];
  const totalPoss = matchState.possession[0] + matchState.possession[1];
  const homePoss = totalPoss > 0 ? (matchState.possession[0] / totalPoss) * 100 : 50;

  const events: CareerMatchEventSummary[] = [];
  const allByPitchId = new Map<number, Player>();
  for (const p of [...allHome, ...allAway]) {
    allByPitchId.set(p.id, p);
  }

  const goalLog = engine.getGoalLog();
  if (goalLog.length > 0) {
    let countedHome = 0;
    let countedAway = 0;
    for (const g of goalLog) {
      if (g.team === 0 && countedHome >= matchState.score[0]) continue;
      if (g.team === 1 && countedAway >= matchState.score[1]) continue;
      const scorer = allByPitchId.get(g.pitchPlayerId);
      if (!scorer) continue;
      const assister = g.assistPitchPlayerId ? allByPitchId.get(g.assistPitchPlayerId) : undefined;
      if (g.team === 0) countedHome++;
      else countedAway++;
      events.push({
        minute: g.minute,
        type: 'goal',
        teamId: g.team === 0 ? homeClubId : awayClubId,
        playerId: scorer.playerId,
        playerName: scorer.name,
        assistPlayerId: assister && assister.playerId !== scorer.playerId ? assister.playerId : undefined,
        assistPlayerName: assister && assister.playerId !== scorer.playerId ? assister.name : undefined,
      });
    }
  } else {
    let countedHome = 0;
    let countedAway = 0;
    for (const p of allHome) {
      for (let g = 0; g < p.stats.goals && countedHome < matchState.score[0]; g++) {
        countedHome++;
        events.push({
          minute: Math.min(90, Math.max(1, Math.round(matchState.matchTime / 60))),
          type: 'goal',
          teamId: homeClubId,
          playerId: p.playerId,
          playerName: p.name,
        });
      }
    }
    for (const p of allAway) {
      for (let g = 0; g < p.stats.goals && countedAway < matchState.score[1]; g++) {
        countedAway++;
        events.push({
          minute: Math.min(90, Math.max(1, Math.round(matchState.matchTime / 60))),
          type: 'goal',
          teamId: awayClubId,
          playerId: p.playerId,
          playerName: p.name,
        });
      }
    }
  }

  const playerAnalytics: Record<string, PitchPlayerAnalytics> = {};
  for (const pp of [...allHome, ...allAway]) {
    const ind = engine.analytics.individual.get(pp.id);
    if (ind) {
      playerAnalytics[pp.playerId] = {
        passesCompleted: ind.completedPasses,
        passesAttempted: ind.attemptedPasses,
        xg: Number(ind.xg.toFixed(2)),
        xa: Number(ind.xa.toFixed(2)),
        tackles: ind.defensiveActions,
        interceptions: ind.recoveries,
      };
    }
  }

  // Si hubo gol en propia puerta / sin autor, no inventar dorsal 9; conservar el marcador del partido sin falsos goleadores
  const winnerClubId =
    matchState.score[0] > matchState.score[1]
      ? homeClubId
      : matchState.score[1] > matchState.score[0]
        ? awayClubId
        : homeClubId; // en eliminatorias empatadas avanza local tras tanda

  return {
    matchId,
    homeGoals: matchState.score[0],
    awayGoals: matchState.score[1],
    homeXG: engine.analytics.teams[0].xg,
    awayXG: engine.analytics.teams[1].xg,
    homePossession: homePoss,
    homeShots: matchState.shots[0],
    awayShots: matchState.shots[1],
    winnerClubId,
    events,
    homePitchPlayers: allHome,
    awayPitchPlayers: allAway,
    subbedInPlayerIds: new Set(subbedInIds),
    playerAnalytics,
  };
}
