import test from 'node:test';
import assert from 'node:assert/strict';
import { advancedPass, advancedShot, dribblePlayer } from './actions';
import { project, STEP, unproject } from './math';
import { createMatchState, getHudSnapshot, restartMatch, simulateStep, updateBall } from './physics';

test('project and unproject invert accurately on ground plane', () => {
  const pts = [
    { x: 0, y: 0 },
    { x: 52.5, y: 34 },
    { x: 105, y: 68 },
    { x: 16.5, y: 20.5 },
  ];
  for (const pt of pts) {
    const screen = project(pt.x, pt.y, 0);
    const back = unproject(screen.x, screen.y);
    assert.ok(Math.abs(back.x - pt.x) < 0.01, `x mismatch for ${pt.x}: ${back.x}`);
    assert.ok(Math.abs(back.y - pt.y) < 0.01, `y mismatch for ${pt.y}: ${back.y}`);
  }
});

test('createMatchState initializes 22 players, 2 keepers, and center kickoff', () => {
  const state = createMatchState();
  assert.equal(state.players.length, 22);
  assert.equal(state.players.filter((p) => p.team === 0).length, 11);
  assert.equal(state.players.filter((p) => p.team === 1).length, 11);
  assert.equal(state.players.filter((p) => p.keeper).length, 2);
  assert.equal(state.ball.x, 52.5);
  assert.equal(state.ball.y, 34);
  assert.ok(state.ball.owner);
  assert.equal(state.ball.owner?.team, 0);
  assert.equal(state.ball.owner?.n, 9);
});

test('simulation runs smoothly over 10 seconds without NaNs or stalls', () => {
  const state = createMatchState();
  for (let i = 0; i < 1200; i++) {
    simulateStep(state, STEP);
  }
  assert.ok(state.matchTime > 35, 'match clock should advance past initial kickoff preparation');
  for (const p of state.players) {
    assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y));
    assert.ok(p.x >= 0 && p.x <= 105);
    assert.ok(p.y >= 0 && p.y <= 68);
  }
  assert.ok(Number.isFinite(state.ball.x) && Number.isFinite(state.ball.y) && Number.isFinite(state.ball.z));
  assert.ok(state.passes[0] + state.passes[1] >= 1, 'AI should execute at least one pass in 10s');
});

test('goal detection increments score, ripples target net, celebrates, and resets kickoff', () => {
  const state = createMatchState();
  state.freeze = 0;
  state.setPiece = null;
  state.restart = false;
  state.ball.owner = null;
  state.ball.x = 104.9;
  state.ball.y = 34;
  state.ball.z = 1.0;
  state.ball.vx = 25;
  state.ball.vy = 0;
  state.ball.vz = 0;

  updateBall(state, STEP);

  assert.equal(state.score[0], 1);
  assert.equal(state.score[1], 0);
  assert.equal(state.nets[1], 1);
  assert.ok(state.lastNotice?.text.includes('GOOOOOOL'));
  assert.ok(state.celebration !== null, 'Debe iniciar la celebración antes del saque de centro');
  assert.notEqual(state.ball.x, 52.5, 'No debe sacar instantáneamente desde el centro');

  for (let i = 0; i < 540; i++) {
    simulateStep(state, STEP);
  }

  assert.equal(state.celebration, null);
  assert.equal(state.ball.x, 52.5);
  assert.equal((state.ball.owner as { team: number } | null)?.team, 1);
});

test('sideline out-of-bounds restarts play with SAQUE DE BANDA', () => {
  const state = createMatchState();
  state.freeze = 0;
  state.ball.owner = null;
  state.ball.last = state.players[5];
  state.lastTeam = 0;
  state.ball.x = 50;
  state.ball.y = -0.2;
  state.ball.z = 0.2;

  updateBall(state, STEP);

  assert.equal((state.ball.owner as { team: number } | null)?.team, 1);
  assert.equal(state.lastNotice?.text, 'SAQUE DE BANDA');
});

test('advanced actions generate impact effects, particles, and update stats', () => {
  const state = createMatchState();
  state.freeze = 0;
  state.setPiece = null;
  state.restart = false;
  const striker = state.ball.owner!;
  striker.dribbleCooldown = 0;

  const dribbled = dribblePlayer(state, striker, 'feint');
  assert.equal(dribbled, true);
  assert.equal(state.dribbles[0], 1);
  assert.ok(state.effects.some((e) => e.type === 'dribble'));

  advancedShot(state, striker, 'power', 34);
  assert.equal(state.shots[0], 1);
  assert.equal(state.powerShots[0], 1);
  assert.ok(state.effects.some((e) => e.type === 'power'));
  assert.ok(state.particles.length > 0);

  // Give ball to teammate and pass
  const teammate = state.players.find((p) => p.team === 0 && p.i === 6)!;
  state.ball.owner = teammate;
  advancedPass(state, teammate, { x: 75, y: 34 }, 'through');
  assert.equal(state.passes[0], 1);
  assert.ok(state.effects.some((e) => e.type === 'pass'));
});

test('match ends cleanly at 90:00 and restartMatch resets state', () => {
  const state = createMatchState();
  state.freeze = 0;
  state.matchTime = 5399.99;
  simulateStep(state, STEP);

  assert.equal(state.finished, true);
  assert.equal(state.paused, true);
  assert.equal(state.matchTime, 5400);
  const hudEnd = getHudSnapshot(state);
  assert.equal(hudEnd.clock, '90:00');

  restartMatch(state);
  assert.equal(state.finished, false);
  assert.equal(state.paused, false);
  assert.equal(state.matchTime, 0);
  assert.deepEqual(state.score, [0, 0]);
});
