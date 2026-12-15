import test from 'node:test';
import assert from 'node:assert/strict';

import { createSeededRng, generatePlayer } from '../data/players';
import { AdaptiveMatchDirector } from '../engine/ai/AdaptiveMatchDirector';
import { ProfessionalEngine } from '../engine/ProfessionalEngine';
import {
  applyMatchSave,
  extractMatchSave,
  isValidMatchSave,
} from '../engine/persistence/matchSave';
import { createMatchState, setFormation } from '../sim/physics';
import { CareerEngine } from './CareerEngine';
import { isValidCareerState, normalizeCareerState } from './CareerState';
import { releaseExpiredContracts } from './ContractEngine';
import { applyCareerMatchReport, extractLiveMatchReport, simulateCareerMatchFast } from './MatchBridge';
import { ageGroupRate, calculateAge } from './PlayerAging';
import { processMonthlyDevelopment } from './PlayerDevelopment';
import { rollOverSeason } from './SeasonEngine';
import { executeTransfer, loanPlayer, returnExpiredLoans, submitNegotiatedTransferOffer, toggleShortlist } from './TransferEngine';

test('Genera 50.000 futbolistas con IDs únicos y atributos válidos', () => {
  const rng = createSeededRng(123456);
  const ids = new Set<string>();
  const start = performance.now();

  for (let i = 1; i <= 50_000; i++) {
    const p = generatePlayer({
      id: `PLR-${String(i).padStart(6, '0')}`,
      clubId: null,
      division: i % 2 === 0 ? 1 : 2,
      position: i % 10 === 0 ? 'POR' : 'MC',
      shirtNumber: (i % 99) + 1,
      baseRating: 58 + (i % 25),
      birthYear: 1990 + (i % 18),
      currentYear: 2026,
      rng,
    });
    assert.equal(ids.has(p.id), false);
    ids.add(p.id);
    assert.ok(p.overall >= 25 && p.overall <= 99);
    assert.ok(p.potential >= p.overall && p.potential <= 99);
  }

  const elapsedMs = performance.now() - start;
  assert.equal(ids.size, 50_000);
  assert.ok(elapsedMs < 10_000, `Generación demasiado lenta: ${elapsedMs.toFixed(1)} ms`);
});

test('Simula 50 temporadas con integridad competitiva, Copa única y cero duplicación de clubes', () => {
  const engine = new CareerEngine();
  const state = engine.createNewCareer('MAD', 'Tester', 'hard', 998877);
  const rng = createSeededRng(771122);

  let totalMatchesSimulated = 0;

  for (let s = 0; s < 50; s++) {
    // Simular todas las jornadas ligueras y rondas de Copa hasta coronar campeón de Copa
    let guard = 0;
    while (state.matches.some((m) => !m.played) && guard < 10) {
      guard++;
      const pending = state.matches.filter((m) => !m.played);
      for (const m of pending) {
        simulateCareerMatchFast(state, m, rng);
        totalMatchesSimulated++;
      }
    }

    assert.ok(state.copaChampionId, `Temporada ${state.season}: falta campeón de Copa`);
    assert.equal(state.clubs.length, 42);
    const clubIds = new Set(state.clubs.map((c) => c.id));
    assert.equal(clubIds.size, 42);
    assert.equal(state.clubs.filter((c) => c.division === 1).length, 20);
    assert.equal(state.clubs.filter((c) => c.division === 2).length, 22);

    rollOverSeason(state);
  }

  assert.equal(state.history.length, 50);
  assert.ok(totalMatchesSimulated > 35_000);
  assert.equal(state.clubs.filter((c) => c.division === 1).length, 20);
  assert.equal(state.clubs.filter((c) => c.division === 2).length, 22);
});

test('Ejecuta 10.000 traspasos sin duplicar jugadores y manteniendo balances exactos', () => {
  const engine = new CareerEngine();
  const state = engine.createNewCareer('MAD', 'Tester', 'hard', 2026);
  const rng = createSeededRng(424242);

  // Dotar de liquidez a todos los clubes para probar 10.000 operaciones reales
  const initialTotalCash = state.clubs.reduce((sum, c) => {
    c.balance = 500_000_000;
    c.transferBudget = 500_000_000;
    return sum + c.balance;
  }, 0);

  let completed = 0;
  let attempts = 0;
  while (completed < 10_000 && attempts < 30_000) {
    attempts++;
    const player = state.players[Math.floor(rng() * state.players.length)];
    const buyer = state.clubs[Math.floor(rng() * state.clubs.length)];
    if (player.clubId === buyer.id) continue;

    const fee = Math.min(2_500_000, Math.round(player.marketValue * 0.25));
    const res = executeTransfer(state, player.id, buyer.id, fee, 8_000, 3);
    if (res.ok) completed++;
  }

  assert.equal(completed, 10_000);

  // Verificar suma global conservada entre clubes (compra -fee, venta +fee; agente libre paga 0)
  const finalTotalCash = state.clubs.reduce((sum, c) => sum + c.balance, 0);
  assert.equal(finalTotalCash, initialTotalCash);

  // Verificar cero jugadores duplicados en alineaciones/banquillos ni IDs duplicados
  const allPlayerIds = new Set(state.players.map((p) => p.id));
  assert.equal(allPlayerIds.size, state.players.length);

  for (const club of state.clubs) {
    for (const sid of club.lineupPlayerIds) {
      const p = state.players.find((pl) => pl.id === sid);
      assert.equal(p?.clubId, club.id);
    }
    for (const bid of club.benchPlayerIds) {
      const p = state.players.find((pl) => pl.id === bid);
      assert.equal(p?.clubId, club.id);
    }
  }
});

test('La expiración de contratos libera jugadores sin club y limpia alineaciones', () => {
  const engine = new CareerEngine();
  const state = engine.createNewCareer('MAD', 'Tester', 'hard', 2026);
  const userClub = state.clubs.find((c) => c.id === state.userClubId)!;
  const userPlayer = state.players.find((p) => p.clubId === userClub.id)!;

  userPlayer.contract.expiresAt = '2026-06-30';
  state.currentDate = '2026-07-01';

  const released = releaseExpiredContracts(state);
  assert.ok(released.includes(userPlayer.id));
  assert.equal(userPlayer.clubId, null);
  assert.equal(userPlayer.contract.clubId, null);
  assert.equal(userPlayer.contract.weeklyWage, 0);
  assert.equal(userClub.lineupPlayerIds.includes(userPlayer.id), false);
  assert.equal(userClub.benchPlayerIds.includes(userPlayer.id), false);
});

test('Consistencia de goles y asistencias: sin goleadores ficticios ni autoasistencias', () => {
  const matchState = createMatchState();
  const engine = new ProfessionalEngine(
    {
      id: 'c',
      name: 'Coach',
      philosophy: 'balanced',
      preferredFormation: '4-3-3',
      intelligence: 0.8,
      adaptability: 0.8,
      aggression: 0.5,
      experience: 0.8,
      patience: 0.7,
      motivation: 0.8,
    },
    'MAD',
    'BCN',
    (team, f) => setFormation(matchState, team === 0 ? 0 : 1, f),
    'hard'
  );

  const homePl = matchState.players.filter((p) => p.team === 0);
  const awayPl = matchState.players.filter((p) => p.team === 1);
  // 2 goles propios + 1 autogol del rival -> marcador 3-1 pero solo 2 goles de autoría local
  homePl[9].stats.goals = 2;
  awayPl[8].stats.goals = 1;
  matchState.score = [3, 1];
  matchState.finished = true;

  const report = extractLiveMatchReport('M1', matchState, engine, 'MAD', 'BCN');
  assert.equal(report.homeGoals, 3);
  assert.equal(report.awayGoals, 1);
  // Solo debe atribuir los 2 goles reales locales y 1 visitante, sin inventar dorsal 9 falso
  const homeGoalEvents = report.events.filter((e) => e.teamId === 'MAD' && e.type === 'goal');
  assert.equal(homeGoalEvents.length, 2);
  assert.ok(homeGoalEvents.every((e) => e.playerId === homePl[9].playerId));
});

test('PlayerAging calcula edad exacta por fecha de nacimiento y diferencia curvas por posición', () => {
  assert.equal(calculateAge('2000-08-20', '2026-08-19'), 25);
  assert.equal(calculateAge('2000-08-20', '2026-08-20'), 26);

  const rng = createSeededRng(777);
  const gkVet = generatePlayer({
    id: 'GK-1',
    clubId: 'MAD',
    division: 1,
    position: 'POR',
    shirtNumber: 1,
    baseRating: 82,
    birthYear: 1994,
    currentYear: 2026,
    rng,
  });
  const wingVet = generatePlayer({
    id: 'W-1',
    clubId: 'MAD',
    division: 1,
    position: 'ED',
    shirtNumber: 7,
    baseRating: 82,
    birthYear: 1994,
    currentYear: 2026,
    rng,
  });

  const gkRate = ageGroupRate(gkVet, '2026-09-01');
  const wingRate = ageGroupRate(wingVet, '2026-09-01');
  assert.ok(gkRate.physicalDelta > wingRate.physicalDelta);
});

test('Guardado completo de partido restaura física, balón y marcador; valida corrupción', () => {
  const state = createMatchState();
  const engine = new ProfessionalEngine(
    {
      id: 'c',
      name: 'Coach',
      philosophy: 'possession',
      preferredFormation: '4-3-3',
      intelligence: 0.85,
      adaptability: 0.8,
      aggression: 0.6,
      experience: 0.8,
      patience: 0.7,
      motivation: 0.8,
    },
    'MAD',
    'BCN',
    (t, f) => setFormation(state, t === 0 ? 0 : 1, f),
    'expert'
  );
  const director = new AdaptiveMatchDirector();

  state.score = [2, 1];
  state.matchTime = 2745;
  state.ball.x = 61.25;
  state.ball.y = 29.75;
  state.ball.vx = 11.5;
  state.players[4].x = 48.2;
  state.players[4].y = 19.4;
  state.players[4].stamina = 0.63;
  state.players[4].playerId = 'PLR-CUSTOM-05';

  const snapshot = extractMatchSave(state, engine, director);
  assert.equal(isValidMatchSave(snapshot), true);

  const restoredState = createMatchState();
  const restoredEngine = new ProfessionalEngine(
    engine.getCoachProfile(),
    'MAD',
    'BCN',
    (t, f) => setFormation(restoredState, t === 0 ? 0 : 1, f),
    'normal'
  );
  const restoredDirector = new AdaptiveMatchDirector();

  applyMatchSave(restoredState, restoredEngine, snapshot, restoredDirector);

  assert.deepEqual(restoredState.score, [2, 1]);
  assert.equal(restoredState.matchTime, 2745);
  assert.equal(restoredState.ball.x, 61.25);
  assert.equal(restoredState.ball.y, 29.75);
  assert.equal(restoredState.ball.vx, 11.5);
  assert.equal(restoredState.players[4].x, 48.2);
  assert.equal(restoredState.players[4].y, 19.4);
  assert.equal(restoredState.players[4].stamina, 0.63);
  assert.equal(restoredState.players[4].playerId, 'PLR-CUSTOM-05');
  assert.equal(restoredEngine.getDifficulty(), 'expert');

  // Validar rechazo de guardados corruptos
  assert.equal(isValidMatchSave({ score: [-1, 0] }), false);
  assert.equal(isValidCareerState({ version: 1, clubs: [] }), false);
});

test('Copa Continental, progresión mensual, cesiones, intercambios y migración retrocompatible funcionan', () => {
  const engine = new CareerEngine();
  const state = engine.createNewCareer('MAD', 'Tester', 'hard', 20260901);
  const rng = createSeededRng(5566);

  // 1. Verificar existencia de Copa Continental (EURO) y completar temporada
  assert.ok(state.matches.some((m) => m.competitionId === 'EURO'));
  let guard = 0;
  while (state.matches.some((m) => !m.played) && guard < 12) {
    guard++;
    for (const m of state.matches.filter((mt) => !mt.played)) {
      simulateCareerMatchFast(state, m, rng);
    }
  }
  assert.ok(state.copaChampionId);
  assert.ok(state.euroChampionId);

  // 2. Cesión y retorno automático al cambiar de temporada
  const buyer = state.clubs.find((c) => c.id === 'MAD')!;
  const seller = state.clubs.find((c) => c.id === 'BET')!;
  const target = state.players.find((p) => p.clubId === seller.id && p.overall >= 70)!;
  const loanRes = loanPlayer(state, target, buyer, Math.round(target.marketValue * 0.12));
  assert.equal(loanRes.accepted, true);
  assert.equal(target.clubId, buyer.id);
  assert.equal(target.loanFromClubId, seller.id);
  returnExpiredLoans(state);
  assert.equal(target.clubId, seller.id);
  assert.equal(target.loanFromClubId, null);

  // 3. Preselección (shortlist) e intercambio con cláusulas
  assert.equal(toggleShortlist(state, target.id), true);
  assert.ok(state.shortlistIds?.includes(target.id));
  const swapOut = state.players.find((p) => p.clubId === buyer.id && p.id !== target.id)!;
  buyer.balance = 200_000_000;
  buyer.transferBudget = 200_000_000;
  const negRes = submitNegotiatedTransferOffer(state, target, buyer, {
    fee: target.marketValue * 2,
    weeklyWage: Math.max(30_000, target.contract.weeklyWage * 2),
    years: 4,
    signingBonus: 100_000,
    agentFee: 50_000,
    swapPlayerId: swapOut.id,
  });
  assert.equal(negRes.accepted, true);
  assert.equal(target.clubId, buyer.id);
  assert.equal(swapOut.clubId, seller.id);
  assert.equal(state.shortlistIds?.includes(target.id), false);

  // 4. Desarrollo mensual y migración segura de guardado antiguo sin campos nuevos
  processMonthlyDevelopment(state, rng);
  delete (state as Partial<typeof state>).shortlistIds;
  delete (state as Partial<typeof state>).euroRound;
  const normalized = normalizeCareerState(state);
  assert.ok(Array.isArray(normalized.shortlistIds));
  assert.equal(typeof normalized.euroRound, 'number');
});

test('Estadísticas del partido 2D en vivo sincronizan goles, asistencias y pases a PersistentPlayer', () => {
  const engine = new CareerEngine();
  const state = engine.createNewCareer('MAD', 'Tester', 'hard', 2026);
  const match = state.matches.find((m) => m.homeClubId === 'MAD' || m.awayClubId === 'MAD')!;
  const matchState = createMatchState();
  const pro = new ProfessionalEngine(
    {
      id: 'c',
      name: 'Coach',
      philosophy: 'balanced',
      preferredFormation: '4-3-3',
      intelligence: 0.8,
      adaptability: 0.8,
      aggression: 0.5,
      experience: 0.8,
      patience: 0.7,
      motivation: 0.8,
    },
    match.homeClubId,
    match.awayClubId,
    (t, f) => setFormation(matchState, t === 0 ? 0 : 1, f),
    'hard'
  );
  const homeRoster = state.players.filter((p) => p.clubId === match.homeClubId).slice(0, 11);
  const awayRoster = state.players.filter((p) => p.clubId === match.awayClubId).slice(0, 11);
  const hp = matchState.players.filter((p) => p.team === 0);
  const ap = matchState.players.filter((p) => p.team === 1);
  hp.forEach((p, idx) => { p.playerId = homeRoster[idx].id; });
  ap.forEach((p, idx) => { p.playerId = awayRoster[idx].id; });

  pro.handleMatchEvent({
    type: 'passCompleted',
    time: 600,
    realTime: 10,
    team: 0,
    player: hp[7].id,
    x: 60,
    y: 34,
    destinationX: 85,
    destinationY: 34,
    receiver: hp[9].id,
  });
  matchState.score = [1, 0];
  hp[9].stats.goals = 1;
  pro.handleMatchEvent({
    type: 'goal',
    time: 720,
    realTime: 12,
    team: 0,
    player: hp[9].id,
    x: 92,
    y: 34,
    assistId: hp[7].id,
  });

  const report = extractLiveMatchReport(match.id, matchState, pro, match.homeClubId, match.awayClubId);
  assert.equal(report.events[0].assistPlayerId, homeRoster[7].id);
  applyCareerMatchReport(state, report);
  assert.equal(homeRoster[9].seasonStats.goals, 1);
  assert.equal(homeRoster[7].seasonStats.assists, 1);
  assert.equal(homeRoster[7].seasonStats.passesCompleted, 1);
});

test('advanceDay avanza el calendario estrictamente de 1 en 1 día tras jugar la jornada', () => {
  const engine = new CareerEngine();
  const state = engine.createNewCareer('MAD', 'Tester', 'hard', 20260815);
  assert.equal(state.currentDate, '2026-08-15');

  const opening = state.matches.find(
    (m) => m.date === state.currentDate && (m.homeClubId === 'MAD' || m.awayClubId === 'MAD')
  );
  assert.ok(opening, 'Debe existir partido inaugural el 2026-08-15');
  engine.simulateUserMatchNow(state, opening);

  const day1 = engine.advanceDay(state);
  assert.equal(day1.userMatchToday, null);
  assert.equal(state.currentDate, '2026-08-16');

  const day2 = engine.advanceDay(state);
  assert.equal(day2.userMatchToday, null);
  assert.equal(state.currentDate, '2026-08-17');

  const day3 = engine.advanceDay(state);
  assert.equal(day3.userMatchToday, null);
  assert.equal(state.currentDate, '2026-08-18');
});
