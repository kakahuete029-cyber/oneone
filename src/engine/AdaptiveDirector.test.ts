import test from 'node:test';
import assert from 'node:assert/strict';

import {
  FORMATIONS,
  createMatchState,
  setFormation,
  updateBall,
} from '../sim/physics';

import { STEP } from '../sim/math';

import { AdaptiveMatchDirector } from './ai/AdaptiveMatchDirector';

import { ProfessionalEngine } from './ProfessionalEngine';

import { extractMatchSave, isValidMatchSave } from './persistence/matchSave';

function scenario() {
  const state = createMatchState();

  state.setPiece = null;
  state.restart = false;
  state.freeze = 0;
  state.matchTime = 4900;

  const engine = new ProfessionalEngine(
    {
      id: 'test',
      name: 'Entrenador de prueba',
      philosophy: 'balanced',
      preferredFormation: '4-3-3',
      intelligence: 0.9,
      adaptability: 0.9,
      aggression: 0.8,
      experience: 0.9,
      patience: 0.7,
      motivation: 0.9,
    },
    'MAD',
    'BCN',
    (team, formation) => setFormation(state, team === 0 ? 0 : 1, formation),
    'expert'
  );

  return {
    state,
    engine,
    director: new AdaptiveMatchDirector(),
  };
}

test('Existen las ocho formaciones solicitadas', () => {
  const names = ['4-4-2', '4-3-3', '4-2-3-1', '4-1-4-1', '3-5-2', '3-4-3', '5-3-2', '5-4-1'];

  for (const name of names) {
    const slots = FORMATIONS[name];

    assert.equal(slots.length, 11);
    assert.equal(slots.filter((s) => s[3] === 0).length, 1);
    assert.equal(new Set(slots.map((s) => s[2])).size, 11);
  }
});

test('El rival modifica las tácticas individuales', () => {
  const { state, engine, director } = scenario();

  state.score = [2, 0];

  director.update(state, engine);

  const away = state.players.filter((p) => p.team === 1);

  assert.ok(away.every((p) => p.customTactic));
  assert.equal(state.configurations[1].mentality, 1);
});

test('El rival no teletransporta jugadores', () => {
  const { state, engine, director } = scenario();

  state.score = [2, 0];

  const original = state.players.map((p) => [p.x, p.y, p.vx, p.vy]);

  director.update(state, engine);

  const after = state.players.map((p) => [p.x, p.y, p.vx, p.vy]);

  assert.deepEqual(after, original);
});

test('La IA no modifica atributos para ganar', () => {
  const { state, engine, director } = scenario();

  state.score = [4, 0];

  const original = state.players.map((p) => [
    p.skill,
    p.max,
    p.stamina,
    p.attr.intelligence,
    p.attr.agility,
  ]);

  director.update(state, engine);

  const after = state.players.map((p) => [
    p.skill,
    p.max,
    p.stamina,
    p.attr.intelligence,
    p.attr.agility,
  ]);

  assert.deepEqual(original, after);
});

test('La IA protege una ventaja al final', () => {
  const { state, engine, director } = scenario();

  state.score = [0, 2];

  director.update(state, engine);

  assert.equal(state.configurations[1].mentality, -1);
  assert.equal(state.formations[1], '5-4-1');
});

test('La IA no modifica la pizarra del usuario', () => {
  const { state, engine, director } = scenario();

  state.score = [2, 0];

  const original = structuredClone(state.configurations[0]);

  director.update(state, engine);

  assert.deepEqual(state.configurations[0], original);

  assert.ok(state.players.filter((p) => p.team === 0).every((p) => !p.customTactic));
});

test('La IA respeta los tiempos entre decisiones', () => {
  const { state, engine, director } = scenario();

  state.score = [2, 0];
  director.update(state, engine);

  const count = director.getHistory().length;

  state.matchTime += 1;

  director.update(state, engine);

  assert.equal(director.getHistory().length, count);
});

test('Los guardados rechazan valores imposibles', () => {
  const { state, engine } = scenario();

  const save = extractMatchSave(state, engine);

  assert.equal(isValidMatchSave(save), true);

  save.score[0] = -1;

  assert.equal(isValidMatchSave(save), false);

  save.score[0] = 0;

  save.configurations[1].tempo = 500;

  assert.equal(isValidMatchSave(save), false);
});

test('No regalar goles al delantero número nueve', () => {
  const { state } = scenario();

  state.ball.owner = null;
  state.flight = null;
  state.ball.last = state.players[12];

  state.ball.x = 104.99;
  state.ball.y = 34;
  state.ball.z = 1;

  state.ball.vx = 25;
  state.ball.vy = 0;
  state.ball.vz = 0;

  state.ball.lock = 1;

  updateBall(state, STEP);

  const striker = state.players.find((p) => p.team === 0 && p.n === 9)!;

  assert.equal(state.score[0], 1);
  assert.equal(striker.stats.goals, 0);
});
