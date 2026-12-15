import test from 'node:test';
import assert from 'node:assert/strict';
import { CLUBS } from '../data/clubs';
import { advancedPass, advancedShot } from './actions';
import { decidePlayerAction } from './ai';
import { createAtmosphere, weatherOf } from './atmosphere';
import { STEP } from './math';
import { createMatchState, simulateStep } from './physics';
import { beginSetPiece } from './setPieces';

test('Existen 20 clubes de Primera', () => {
  assert.equal(CLUBS.filter((c) => c.division === 1).length, 20);
});

test('Existen 22 clubes de Segunda', () => {
  assert.equal(CLUBS.filter((c) => c.division === 2).length, 22);
});

test('Todos los clubes tienen identidad única', () => {
  const identifiers = new Set(CLUBS.map((c) => c.id));
  assert.equal(identifiers.size, CLUBS.length);
});

test('El saque de centro no se ejecuta inmediatamente', () => {
  const state = createMatchState();
  for (let i = 0; i < 120; i++) {
    simulateStep(state, STEP);
  }
  assert.equal(state.passes[0] + state.passes[1], 0);
  assert.equal(state.setPiece?.kind, 'kickoff');
});

test('El saque de banda tiene preparación', () => {
  const state = createMatchState();
  beginSetPiece(state, 0, 'throw', 45, 0.6);
  for (let i = 0; i < 120; i++) {
    simulateStep(state, STEP);
  }
  assert.equal(state.setPiece?.kind, 'throw');
  assert.ok(state.ball.z > 1);
  assert.equal(state.passes[0], 0);
});

test('Una falta cercana genera barrera', () => {
  const state = createMatchState();
  beginSetPiece(state, 0, 'freeKick', 82, 34);
  const wall = state.setPiece?.targets.filter((t) => t.wall) ?? [];
  assert.ok(wall.length >= 3);
  for (const defender of wall) {
    const distance = Math.hypot(defender.x - 82, defender.y - 34);
    assert.ok(distance >= 9.15);
  }
});

test('La nieve modifica la rodadura', () => {
  const state = createMatchState();
  state.atmosphere = createAtmosphere('snow', false);
  const snowDrag = weatherOf(state).groundDrag;
  state.atmosphere = createAtmosphere('clear', false);
  const clearDrag = weatherOf(state).groundDrag;
  assert.ok(snowDrag > clearDrag);
});

test('La lluvia no concede ventajas a un equipo', () => {
  const state = createMatchState();
  state.atmosphere = createAtmosphere('rain', false);
  const weather = weatherOf(state);
  assert.equal(weather.movement, 0.985);
  assert.equal(weather.control, 0.975);
});

test('Un tiro de calidad genera un lanzamiento real', () => {
  const state = createMatchState();
  state.setPiece = null;
  state.restart = false;

  const player = state.ball.owner!;
  player.x = 87;
  player.y = 34;

  advancedShot(state, player, 'placed', 31.5);

  assert.equal(state.flight?.kind, 'shot');
  assert.equal(state.flight?.type, 'placed');
  assert.equal(state.ball.owner, null);
  assert.equal(state.shots[0], 1);
  assert.ok(state.ball.vx > 0);
});

test('Una vaselina introduce elevación', () => {
  const state = createMatchState();
  state.setPiece = null;
  state.restart = false;

  const player = state.ball.owner!;
  player.x = 87;
  player.y = 34;

  advancedShot(state, player, 'chip', 34);

  assert.ok(state.ball.vz >= 3.8);
  assert.equal(player.animation?.type, 'chip');
});

test('Un disparo de rosca genera efecto', () => {
  const state = createMatchState();
  state.setPiece = null;
  state.restart = false;

  const player = state.ball.owner!;
  player.x = 83;
  player.y = 28;

  advancedShot(state, player, 'curve', 36);

  assert.ok(Math.abs(state.ball.spin) > 7);
});

test('No se puede sacar antes del tiempo mínimo', () => {
  const state = createMatchState();
  beginSetPiece(state, 0, 'corner', 104.5, 0.6);

  const player = state.ball.owner!;
  advancedPass(state, player, { x: 96, y: 34 }, 'cross');

  assert.equal(state.ball.owner, player);
  assert.equal(state.passes[0], 0);
});

test('El delantero aprovecha una ocasión clara', () => {
  const state = createMatchState();
  state.setPiece = null;
  state.restart = false;

  const player = state.ball.owner!;
  player.x = 89;
  player.y = 34;
  player.actionTime = 0;
  player.dribbleUntil = 0;

  state.simTime = 10;
  state.ball.held = 1;

  for (const rival of state.players) {
    if (rival.team !== player.team && !rival.keeper) {
      rival.x = 55;
      rival.y = 10;
    }
  }

  decidePlayerAction(state, player);
  assert.equal(state.flight?.kind, 'shot');
});

test('El portero despeja bajo presión', () => {
  const state = createMatchState();
  state.setPiece = null;
  state.restart = false;

  const goalkeeper = state.players[0];
  const striker = state.players[20];

  goalkeeper.x = 5;
  goalkeeper.y = 34;
  striker.x = 7;
  striker.y = 34;

  state.ball.owner = goalkeeper;
  state.ball.held = 1;
  goalkeeper.actionTime = 0;
  state.simTime = 10;

  decidePlayerAction(state, goalkeeper);

  assert.equal(state.flight?.type, 'long');
  assert.ok(state.ball.vz > 3);
});

test('Partido completo sin estados numéricos inválidos', () => {
  const state = createMatchState();
  const maxSteps = 180000;

  for (let i = 0; i < maxSteps && !state.finished; i++) {
    simulateStep(state, STEP);

    if (i % 120 !== 0) continue;

    for (const player of state.players) {
      assert.ok(Number.isFinite(player.x));
      assert.ok(Number.isFinite(player.y));
      assert.ok(Number.isFinite(player.vx));
      assert.ok(Number.isFinite(player.vy));
    }

    assert.ok(Number.isFinite(state.ball.x));
    assert.ok(Number.isFinite(state.ball.y));
    assert.ok(Number.isFinite(state.ball.z));
  }

  assert.equal(state.finished, true);
  assert.equal(state.matchTime, 5400);
});
