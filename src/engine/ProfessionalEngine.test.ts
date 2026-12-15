import test from 'node:test';
import assert from 'node:assert/strict';
import { OpponentMemory } from './ai/OpponentMemory';
import { TacticalCoach } from './ai/TacticalCoach';
import type { TacticalSettings } from './ai/TacticalCoach';
import { TeamMovement } from './ai/TeamMovement';
import type { MovingPlayer } from './ai/TeamMovement';
import { MatchAnalytics } from './analysis/MatchAnalytics';
import { isValidMatchSave } from './persistence/matchSave';
import { ProfessionalEngine } from './ProfessionalEngine';
import { interpolateReplay, ReplayRecorder } from './replay/ReplayRecorder';
import { STEP } from '../sim/math';
import { createMatchState, setFormation, simulateStep } from '../sim/physics';

const baseConfig: TacticalSettings = {
  mentality: 0,
  tempo: 55,
  width: 55,
  height: 50,
  pressure: 58,
  defensiveLine: 50,
  possession: 55,
  crosses: 55,
  style: 'balanced',
  passing: 'mixed',
  marking: 'zonal',
  pressureZone: 'all',
  build: true,
  counter: true,
  wings: true,
  counterpress: true,
  doubleMark: true,
};

function createTestCoach() {
  return new TacticalCoach(
    {
      id: 'coach-1',
      name: 'Entrenador de prueba',
      philosophy: 'balanced',
      preferredFormation: '4-3-3',
      intelligence: 0.95,
      adaptability: 0.92,
      experience: 0.9,
      aggression: 0.7,
      patience: 0.7,
      motivation: 0.8,
    },
    'expert',
    () => 0.9
  );
}

function observation() {
  return {
    minute: 80,
    scoreFor: 0,
    scoreAgainst: 1,
    ownPossession: 48,
    ownXG: 0.9,
    opponentXG: 1.1,
    opponentLeftAttacks: 2,
    opponentCenterAttacks: 3,
    opponentRightAttacks: 2,
    opponentFormation: '4-3-3',
    ownFatigue: 0.2,
    opponentFatigue: 0.2,
    opponentPressures: 8,
    opponentRecoveries: 5,
    territorialControl: 0.48,
    momentum: -0.1,
    dangerousPlayers: [9],
    observedSeconds: 4800,
  };
}

test('TacticalCoach: busca el empate cuando pierde al final', () => {
  const coach = createTestCoach();
  const decision = coach.evaluate(observation(), baseConfig);
  assert.ok(decision !== null);
  assert.equal(decision.settings.mentality, 1);
  assert.equal(decision.formation, '3-4-3');
});

test('TacticalCoach: no cambia de táctica constantemente', () => {
  const coach = createTestCoach();
  coach.evaluate(observation(), baseConfig);
  const repeated = coach.evaluate({ ...observation(), minute: 80.2 }, baseConfig);
  assert.equal(repeated, null);
});

test('TacticalCoach: protege una ventaja en el tramo final', () => {
  const coach = createTestCoach();
  const decision = coach.evaluate(
    {
      ...observation(),
      scoreFor: 2,
      scoreAgainst: 0,
    },
    baseConfig
  );
  assert.ok(decision !== null);
  assert.equal(decision.settings.mentality, -1);
  assert.ok((decision.settings.tempo ?? 99) < baseConfig.tempo);
});

test('TacticalCoach: detecta ataques frecuentes por bandas', () => {
  const coach = createTestCoach();
  const decision = coach.evaluate(
    {
      ...observation(),
      minute: 35,
      scoreFor: 0,
      scoreAgainst: 0,
      opponentLeftAttacks: 8,
      opponentRightAttacks: 6,
      opponentCenterAttacks: 1,
    },
    baseConfig
  );
  assert.ok(decision !== null);
  assert.equal(decision.settings.pressureZone, 'wide');
});

test('OpponentMemory: no conoce a un rival sin observaciones', () => {
  const memory = new OpponentMemory();
  assert.equal(memory.get('BCN', 'MAD'), undefined);
});

test('OpponentMemory: registra enfrentamientos anteriores', () => {
  const memory = new OpponentMemory();
  memory.record('BCN', 'MAD', {
    ownGoals: 2,
    opponentGoals: 1,
    ownPossession: 54,
    opponentXG: 1.25,
    opponentFormation: '4-3-3',
    leftAttacks: 6,
    centerAttacks: 2,
    rightAttacks: 2,
    dangerousPlayers: ['9', '11'],
    appliedPlan: 'counter',
  });
  const report = memory.get('BCN', 'MAD');
  assert.ok(report);
  assert.equal(report.matches, 1);
  assert.equal(report.wins, 1);
  assert.ok(Math.abs(report.leftThreat - 0.6) < 0.001);
  assert.equal(report.successfulPlans.counter, 1);
});

test('OpponentMemory: conserva los datos tras serializar', () => {
  const memory = new OpponentMemory();
  memory.record('BCN', 'MAD', {
    ownGoals: 0,
    opponentGoals: 0,
    ownPossession: 50,
    opponentXG: 0.4,
    opponentFormation: '4-4-2',
    leftAttacks: 1,
    centerAttacks: 2,
    rightAttacks: 1,
    dangerousPlayers: [],
    appliedPlan: 'balanced',
  });
  const restored = new OpponentMemory();
  restored.restore(memory.serialize());
  assert.deepEqual(restored.get('BCN', 'MAD'), memory.get('BCN', 'MAD'));
});

test('MatchAnalytics: atribuye xG al tirador y xA al asistente', () => {
  const analysis = new MatchAnalytics();
  analysis.register({
    type: 'shot',
    team: 0,
    playerId: 9,
    assistId: 8,
    time: 300,
    x: 94,
    y: 34,
    xg: 0.46,
  });
  assert.ok(Math.abs(analysis.teams[0].xg - 0.46) < 0.0001);
  assert.ok(Math.abs((analysis.individual.get(8)?.xa ?? 0) - 0.46) < 0.0001);
  assert.ok(Math.abs((analysis.individual.get(9)?.xg ?? 0) - 0.46) < 0.0001);
});

test('MatchAnalytics: identifica pases progresivos', () => {
  const analysis = new MatchAnalytics();
  analysis.register({
    type: 'pass',
    team: 0,
    playerId: 4,
    receiverId: 8,
    time: 130,
    x: 25,
    y: 20,
    toX: 51,
    toY: 30,
    completed: true,
  });
  assert.equal(analysis.teams[0].progressivePasses, 1);
  assert.equal(analysis.passNetwork.get('0:4:8'), 1);
});

test('MatchAnalytics: no inventa un PPDA sin acciones defensivas', () => {
  const analysis = new MatchAnalytics();
  assert.equal(analysis.ppda(0), null);
});

test('MatchAnalytics: mantiene momentum neutral sin acontecimientos', () => {
  const analysis = new MatchAnalytics();
  assert.equal(analysis.momentum(0, 300), 0);
});

test('ReplayRecorder: conserva coordenadas originales sin mutación externa', () => {
  const recorder = new ReplayRecorder(10, 5, 1);
  const player = { id: 1, team: 0, number: 9, x: 12, y: 30, keeper: false };
  recorder.record({
    time: 0,
    matchTime: 0,
    score: [0, 0],
    ball: { x: 12, y: 30, z: 0 },
    players: [player],
  });
  player.x = 90;
  recorder.mark('shot', 'Disparo', 0, 0);
  recorder.record({
    time: 0.2,
    matchTime: 1.5,
    score: [0, 0],
    ball: { x: 14, y: 30, z: 0.5 },
    players: [player],
  });
  recorder.finish();
  const clip = recorder.getClips()[0];
  assert.equal(clip.frames[0].players[0].x, 12);
});

test('interpolateReplay: interpola la trayectoria sin recalcular la física', () => {
  const frame = interpolateReplay(
    {
      id: 1,
      type: 'shot',
      label: 'Disparo',
      eventTime: 0,
      matchTime: 0,
      frames: [
        { time: 0, matchTime: 0, score: [0, 0], ball: { x: 10, y: 20, z: 0 }, players: [] },
        { time: 1, matchTime: 7.5, score: [0, 0], ball: { x: 20, y: 30, z: 2 }, players: [] },
      ],
    },
    0.5
  );
  assert.equal(frame?.ball.x, 15);
  assert.equal(frame?.ball.y, 25);
  assert.equal(frame?.ball.z, 1);
});

test('TeamMovement: coordina basculación, límite de fuera de juego y separación entre compañeros', () => {
  const movement = new TeamMovement();
  const makePlayer = (id: number, line: number, x: number, y: number, keeper = false): MovingPlayer => ({
    id,
    team: 0,
    role: keeper ? 'Portero' : 'Jugador',
    line,
    x,
    y,
    tx: x,
    ty: y,
    vx: 0,
    vy: 0,
    keeper,
    stamina: 1,
    instructions: { hold: false, run: line === 3, cover: line === 1, space: line >= 2 },
    attr: { intelligence: 0.85, positioning: 0.85, agility: 0.85 },
  });

  const teammates = [
    makePlayer(1, 0, 5, 34, true),
    makePlayer(2, 1, 30, 20),
    makePlayer(3, 1, 30, 48),
    makePlayer(4, 3, 72, 30),
    makePlayer(5, 3, 72, 31.2), // Muy cerca del #4 -> debe separarse
  ];
  const rivals = [makePlayer(12, 1, 65, 34)];

  movement.coordinate(teammates, rivals, {
    team: 0,
    attacking: true,
    ball: { x: 55, y: 50 },
    width: 60,
    pressure: 65,
    ownerId: 4,
    offsideLine: 66,
    pressingIds: new Set(),
    afterLoss: false,
    counter: false,
  });

  // El delantero sin balón (#5) queda por detrás de la línea de fuera de juego
  assert.ok(teammates[4].tx <= 65.5);
  // Todos mantienen coordenadas válidas dentro del terreno de juego
  for (const p of teammates) {
    assert.ok(p.tx >= 2 && p.tx <= 103);
    assert.ok(p.ty >= 2 && p.ty <= 66);
  }
});

test('ProfessionalEngine: conecta simulación 120Hz, registra analítica, capturas y memoria al terminar', () => {
  let stateRef: ReturnType<typeof createMatchState>;
  const engine = new ProfessionalEngine(
    {
      id: 'bcn-coach',
      name: 'X. Soler',
      philosophy: 'possession',
      preferredFormation: '4-3-3',
      intelligence: 0.9,
      adaptability: 0.9,
      experience: 0.9,
      aggression: 0.7,
      patience: 0.7,
      motivation: 0.8,
    },
    'MAD',
    'BCN',
    (team, formation) => setFormation(stateRef, team === 0 ? 0 : 1, formation),
    'hard'
  );

  stateRef = createMatchState({
    onSimulationStep: (step) => engine.handleSimulationStep(step),
    onTacticalStep: (step) => engine.handleTacticalStep(step),
    onMatchEvent: (event) => engine.handleMatchEvent(event),
    onMatchFinished: () => engine.handleFinished(),
    onMatchReset: () => engine.handleReset(),
  });

  for (let i = 0; i < 3600; i++) {
    simulateStep(stateRef, STEP);
  }

  assert.ok(
    engine.analytics.teams[0].attemptedPasses + engine.analytics.teams[1].attemptedPasses >= 1,
    'ProfessionalEngine debe registrar pases del partido'
  );
  assert.ok(
    engine.analytics.territorialControl(0) >= 0 && engine.analytics.territorialControl(0) <= 1
  );

  // Simular fin de partido y comprobar memoria rival persistida
  stateRef.freeze = 0;
  stateRef.matchTime = 5399.99;
  simulateStep(stateRef, STEP);
  assert.equal(stateRef.finished, true);
  const report = engine.memory.get('BCN', 'MAD');
  assert.ok(report, 'Debe guardar memoria rival al finalizar el partido');
  assert.equal(report.matches, 1);

  // Validar el guardián de persistencia IndexedDB
  assert.equal(
    isValidMatchSave({
      score: stateRef.score,
      matchTime: stateRef.matchTime,
      shots: stateRef.shots,
      passes: stateRef.passes,
      possession: stateRef.possession,
      dribbles: stateRef.dribbles,
      powerShots: stateRef.powerShots,
      formations: stateRef.formations,
      tactic: stateRef.tactic,
      manual: stateRef.manual,
      difficulty: engine.getDifficulty(),
      configurations: stateRef.configurations,
      memory: engine.memory.serialize(),
      savedAtLabel: '90:00',
    }),
    true
  );
  assert.equal(isValidMatchSave({ invalid: true }), false);
});
