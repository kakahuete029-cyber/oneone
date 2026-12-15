import test from 'node:test';
import assert from 'node:assert/strict';
import { computeSoundProfile, computeStereoPan } from './soundProfiles';
import { advancedPass, advancedShot, takeBall } from '../sim/actions';
import { createMatchState, updateBall } from '../sim/physics';
import type { MatchSoundEvent } from '../sim/types';

test('computeStereoPan maps pitch X coordinates smoothly across stereo field', () => {
  assert.ok(computeStereoPan(0) < -0.45);
  assert.equal(computeStereoPan(52.5), 0);
  assert.ok(computeStereoPan(105) > 0.45);
});

test('computeSoundProfile generates stronger leather thump and transient for power shots than soft passes', () => {
  const pass = computeSoundProfile(
    { kind: 'pass', power: 11, x: 50, y: 34, z: 0, simTime: 1 },
    1
  );
  const powerShot = computeSoundProfile(
    { kind: 'power', power: 33, x: 88, y: 34, z: 0.2, simTime: 1 },
    1
  );

  assert.ok(powerShot.thump && pass.thump);
  assert.ok(powerShot.transient && pass.transient);
  assert.ok(powerShot.thump.gain > pass.thump.gain);
  assert.ok(powerShot.transient.gain > pass.transient.gain);
  assert.ok(powerShot.thump.endHz < pass.thump.endHz);
  assert.ok(powerShot.stadiumSlapGain > pass.stadiumSlapGain);
});

test('computeSoundProfile differentiates goalkeeper catch and parry latex-glove profiles', () => {
  const catchSave = computeSoundProfile(
    { kind: 'save-catch', power: 18, x: 102, y: 34, z: 0.9, simTime: 5 },
    1
  );
  const parrySave = computeSoundProfile(
    { kind: 'save-parry', power: 24, x: 102, y: 34, z: 1.4, simTime: 5 },
    1
  );

  assert.ok(catchSave.secondarySnap && parrySave.secondarySnap);
  assert.ok(catchSave.transient && parrySave.transient);
  assert.ok(parrySave.transient.centerHz > catchSave.transient.centerHz);
  assert.ok(parrySave.stadiumSlapGain > catchSave.stadiumSlapGain);
});

test('simulation emits pass and shot sound events when players kick the ball', () => {
  const sounds: MatchSoundEvent[] = [];
  const state = createMatchState({
    onSoundEvent: (ev) => sounds.push(ev),
  });
  state.setPiece = null;
  state.freeze = 0;

  const shooter = state.players.find((p) => p.team === 0 && !p.keeper)!;
  const mate = state.players.find((p) => p.team === 0 && !p.keeper && p !== shooter)!;

  state.ball.owner = shooter;
  advancedPass(state, shooter, mate, 'normal');
  assert.ok(
    sounds.some((s) => s.kind === 'pass'),
    'expected pass sound event when executing advancedPass'
  );

  sounds.length = 0;
  state.ball.owner = shooter;
  shooter.x = 85;
  shooter.y = 34;
  advancedShot(state, shooter, 'power', 34);
  assert.ok(
    sounds.some((s) => s.kind === 'power'),
    'expected power shot sound event when executing advancedShot power'
  );
});

test('simulation emits save-catch and save-parry sound events on goalkeeper interventions', () => {
  const sounds: MatchSoundEvent[] = [];
  const state = createMatchState({
    onSoundEvent: (ev) => sounds.push(ev),
  });
  state.setPiece = null;
  state.freeze = 0;

  const attacker = state.players.find((p) => p.team === 0 && !p.keeper)!;
  const keeper = state.players.find((p) => p.team === 1 && p.keeper)!;

  // Clean catch of an incoming shot
  state.ball.owner = null;
  state.ball.x = keeper.x;
  state.ball.y = keeper.y;
  state.ball.z = 1.0;
  state.ball.vx = 18;
  state.ball.vy = 0;
  state.flight = {
    kind: 'shot',
    from: attacker,
    type: 'normal',
    startX: 84,
    startY: 34,
  };
  takeBall(state, keeper);
  assert.ok(
    sounds.some((s) => s.kind === 'save-catch'),
    'expected save-catch sound event when goalkeeper catches a shot'
  );

  // Deflection / parry when keeper cannot hold a fierce shot
  sounds.length = 0;
  const origRandom = Math.random;
  Math.random = () => 0.999; // Force deflection branch in updateBall
  try {
    state.ball.owner = null;
    state.ball.lock = 0;
    keeper.cool = 0;
    state.ball.x = keeper.x - 0.5;
    state.ball.y = keeper.y;
    state.ball.z = 1.1;
    state.ball.vx = 26;
    state.ball.vy = 0;
    state.ball.vz = 0;
    state.flight = {
      kind: 'shot',
      from: attacker,
      type: 'power',
      startX: 82,
      startY: 34,
    };
    updateBall(state, 1 / 120);
  } finally {
    Math.random = origRandom;
  }

  assert.ok(
    sounds.some((s) => s.kind === 'save-parry'),
    'expected save-parry sound event when goalkeeper deflects a shot'
  );
});
