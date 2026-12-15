import test from 'node:test';

import assert from 'node:assert/strict';

import {
  createMatchState,
  movePlayers,
  simulateStep,
  updateBall,
} from './physics';

import {
  advancedPass,
} from './actions';

import {
  calculateReceptionOrders,
  updateReception,
} from './reception';

import {
  buildPassPlan,
  selectBestPass,
  selectThrowReceiver,
} from './passing';

import {
  applyIndividualTactic,
  createIndividualTactic,
  tacticalRoleTarget,
} from './tacticalRoles';

import {
  beginSetPiece,
} from './setPieces';

import {
  STEP,
  dist,
} from './math';

function scenario() {
  const state = createMatchState();

  state.freeze = 0;
  state.restart = false;
  state.setPiece = null;
  state.simTime = 10;
  state.matchTime = 100;

  for (const p of state.players) {
    p.x = p.team === 0 ? 5 : 100;
    p.y = 3 + p.i * 5.7;

    p.vx = 0;
    p.vy = 0;

    p.tx = p.x;
    p.ty = p.y;

    p.cool = 0;

    p.stamina = 1;
    p.nextDecision = 0;

    p.attr.intelligence = 0.9;
    p.attr.agility = 0.9;
    p.attr.positioning = 0.9;

    p.personality.reaction = 0.12;
    p.experience = 0.85;
  }

  state.ball.owner = null;

  state.ball.x = 45;
  state.ball.y = 34;
  state.ball.z = 0;

  state.ball.vx = 0;
  state.ball.vy = 0;
  state.ball.vz = 0;

  state.ball.lock = 0;
  state.ball.spin = 0;

  return state;
}

test(
  'El compañero cercano va a por un balón suelto',
  () => {
    const state = scenario();

    const near = state.players[6];
    const far = state.players[9];

    near.x = 43;
    near.y = 34;

    far.x = 59;
    far.y = 34;

    const orders =
      calculateReceptionOrders(state);

    assert.equal(
      orders[0]?.playerId,
      near.id
    );
  }
);

test(
  'El receptor no continúa hacia un destino táctico lejano',
  () => {
    const state = scenario();

    const receiver = state.players[7];

    receiver.x = 48;
    receiver.y = 34;

    receiver.tx = 90;
    receiver.ty = 34;

    const initial = dist(receiver, state.ball);

    for (let i = 0; i < 50; i++) {
      state.simTime += STEP;

      updateReception(state);
      movePlayers(state, STEP);
    }

    assert.ok(
      dist(receiver, state.ball) < initial
    );
  }
);

test(
  'Un compañero puede anticiparse al receptor inicial',
  () => {
    const state = scenario();

    const passer = state.players[5];
    const intended = state.players[9];
    const closer = state.players[6];

    passer.x = 30;
    passer.y = 34;

    intended.x = 65;
    intended.y = 34;

    closer.x = 47;
    closer.y = 34;

    state.ball.x = 45;
    state.ball.y = 34;
    state.ball.vx = 8;

    state.ball.last = passer;

    state.flight = {
      kind: 'pass',

      from: passer,
      type: 'normal',

      startX: 30,
      startY: 34,

      releasedAt: state.simTime - 0.7,

      intendedReceiverId: intended.id,
    };

    const orders =
      calculateReceptionOrders(state);

    assert.equal(
      orders[0]?.playerId,
      closer.id
    );
  }
);

test(
  'Ambos equipos pueden intentar recuperar el balón',
  () => {
    const state = scenario();

    state.players[6].x = 42;
    state.players[6].y = 34;

    state.players[16].x = 48;
    state.players[16].y = 34;

    const orders =
      calculateReceptionOrders(state);

    assert.ok(orders[0]);
    assert.ok(orders[1]);

    assert.equal(orders[0].team, 0);
    assert.equal(orders[1].team, 1);
  }
);

test(
  'Un pase conserva la identidad de su destinatario',
  () => {
    const state = scenario();

    const passer = state.players[6];
    const receiver = state.players[7];

    passer.x = 40;
    passer.y = 34;

    receiver.x = 51;
    receiver.y = 34;

    state.ball.owner = passer;

    advancedPass(
      state,
      passer,
      receiver,
      'short'
    );

    assert.equal(
      state.flight?.intendedReceiverId,
      receiver.id
    );

    assert.equal(state.ball.owner, null);
    assert.equal(state.passes[0], 1);
  }
);

test(
  'Un saque de banda selecciona un compañero real',
  () => {
    const state = scenario();

    const support = state.players[6];

    support.x = 49;
    support.y = 7;

    state.players[1].x = 45;
    state.players[1].y = 1;

    beginSetPiece(
      state,
      0,
      'throw',
      45,
      0.6
    );

    const taker = state.ball.owner!;

    const plan = selectThrowReceiver(
      state,
      taker
    );

    assert.ok(plan);
    assert.equal(plan.receiver.team, 0);

    assert.notEqual(
      plan.receiver.id,
      taker.id
    );

    assert.ok(plan.target.y > 1.5);
  }
);

test(
  'El saque de banda no se ejecuta hacia un espacio vacío',
  () => {
    const state = scenario();

    state.players[1].x = 45;
    state.players[1].y = 1;

    beginSetPiece(
      state,
      0,
      'throw',
      45,
      0.6
    );

    const taker = state.ball.owner!;

    state.simTime = state.setPiece!.readyAt + 1;

    advancedPass(
      state,
      taker,
      { x: 100, y: 67 },
      'normal'
    );

    assert.equal(state.ball.owner, taker);
    assert.equal(state.passes[0], 0);
  }
);

test(
  'La IA prefiere una opción despejada a una bloqueada',
  () => {
    const state = scenario();

    const passer = state.players[6];

    passer.x = 40;
    passer.y = 34;

    state.ball.owner = passer;
    state.ball.x = 40;
    state.ball.y = 34;

    const blocked = state.players[7];

    blocked.x = 56;
    blocked.y = 34;

    const safe = state.players[8];

    safe.x = 52;
    safe.y = 23;

    const defender = state.players[14];

    defender.x = 48;
    defender.y = 34;

    const plan = selectBestPass(
      state,
      passer
    );

    assert.ok(plan);
    assert.notEqual(plan.receiver.id, blocked.id);
  }
);

test(
  'Una orden manual no es anulada por la recepción automática',
  () => {
    const state = scenario();

    const p = state.players[6];

    p.x = 44;
    p.y = 34;

    state.manual = true;
    state.selected = p;
    state.moveTarget = {
      x: 20,
      y: 20,
    };

    const orders =
      calculateReceptionOrders(state);

    assert.notEqual(
      orders[0]?.playerId,
      p.id
    );
  }
);

test(
  'Los roles modifican posiciones reales de destino',
  () => {
    const state = scenario();

    const p = state.players[9];

    state.possessionTeam = 0;

    const tactic = createIndividualTactic(p);

    tactic.anchorX = 60;
    tactic.anchorY = 34;
    tactic.role = 'striker';

    applyIndividualTactic(p, tactic);

    const striker = tacticalRoleTarget(
      state,
      p
    );

    applyIndividualTactic(p, {
      ...tactic,
      role: 'falseNine',
    });

    const falseNine = tacticalRoleTarget(
      state,
      p
    );

    assert.ok(striker.x > falseNine.x);
  }
);

test(
  'La altura del balón impide un control inmediato',
  () => {
    const state = scenario();

    const p = state.players[6];

    p.x = 45;
    p.y = 34;

    state.ball.z = 4;

    updateBall(state, STEP);

    assert.equal(state.ball.owner, null);
  }
);

test(
  'Una simulación prolongada no produce coordenadas inválidas',
  () => {
    const state = createMatchState();

    for (let i = 0; i < 7200; i++) {
      simulateStep(state, STEP);

      assert.ok(Number.isFinite(state.ball.x));
      assert.ok(Number.isFinite(state.ball.y));
      assert.ok(Number.isFinite(state.ball.z));

      for (const p of state.players) {
        assert.ok(Number.isFinite(p.x));
        assert.ok(Number.isFinite(p.y));
        assert.ok(Number.isFinite(p.vx));
        assert.ok(Number.isFinite(p.vy));
      }
    }
  }
);

test(
  'La IA prioriza el pase hacia delante sobre el pase atrás incluso en posesión',
  () => {
    const state = scenario();

    state.configurations[0].style = 'possession';
    state.configurations[0].passing = 'short';

    const passer = state.players[8]; // Extremo / línea 3
    passer.x = 64;
    passer.y = 22;

    state.ball.owner = passer;
    state.ball.x = 64;
    state.ball.y = 22;

    const backOption = state.players[5]; // Pivote atrás completamente libre
    backOption.x = 50;
    backOption.y = 28;

    const forwardOption = state.players[9]; // Delantero adelantado con espacio jugable
    forwardOption.x = 79;
    forwardOption.y = 30;

    // Rival delante del poseedor (a 5.5m) para simular situación real de ataque
    const frontDefender = state.players[14];
    frontDefender.x = 69.5;
    frontDefender.y = 22;

    // Rival cerca del delantero pero sin cerrar la línea diagonal
    const cb = state.players[13];
    cb.x = 83;
    cb.y = 33;

    const plan = selectBestPass(state, passer);

    assert.ok(plan);
    assert.equal(plan.receiver.id, forwardOption.id);
    assert.ok(plan.target.x > passer.x);
  }
);

test(
  'El ritmo de pases hacia delante domina sobre los pases atrás en partido simulado',
  () => {
    let forward = 0;
    let backward = 0;

    const state = createMatchState({
      onMatchEvent: (ev) => {
        if (ev.type === 'passCompleted' || ev.type === 'passFailed') {
          const dir = ev.team === 0 ? 1 : -1;
          const dx = ((ev.destinationX ?? ev.x) - (ev.originX ?? ev.x)) * dir;
          if (dx > 2) forward++;
          else if (dx < -2) backward++;
        }
      },
    });

    state.configurations[0].style = 'possession';
    state.configurations[0].passing = 'short';
    state.configurations[1].style = 'balanced';
    state.configurations[1].passing = 'mixed';

    for (let i = 0; i < 14400; i++) {
      simulateStep(state, STEP);
    }

    assert.ok(forward >= 24, `expected >= 24 forward passes, got ${forward}`);
    assert.ok(forward >= backward * 2.5, `forward (${forward}) should clearly exceed backward (${backward})`);
  }
);

test(
  'buildPassPlan anticipa la carrera del receptor para no pasarle por detrás',
  () => {
    const state = scenario();
    const passer = state.players[6];
    const runner = state.players[9];

    passer.x = 40;
    passer.y = 34;

    runner.x = 55;
    runner.y = 24;
    runner.vx = 8.2;
    runner.vy = 0;

    const plan = buildPassPlan(state, passer, runner, 'normal');
    const expectedTravelLead = runner.vx * plan.travelTime;

    assert.ok(
      plan.target.x >= runner.x + expectedTravelLead * 0.72,
      `target.x (${plan.target.x.toFixed(2)}) should lead runner (${runner.x}) by ~${expectedTravelLead.toFixed(2)}m`
    );
  }
);

test(
  'El destinatario frena y vuelve a por el pase en vez de seguir corriendo de largo',
  () => {
    const state = scenario();
    const passer = state.players[6];
    const runner = state.players[9];

    passer.x = 40;
    passer.y = 34;

    runner.x = 56;
    runner.y = 34;
    runner.vx = 8.0;
    runner.vy = 0;
    runner.tx = 92;
    runner.ty = 34;

    // Pase dirigido ligeramente por detrás de la carrera del compañero
    state.ball.x = 46;
    state.ball.y = 34;
    state.ball.vx = 14;
    state.ball.vy = 0;
    state.ball.last = passer;

    state.flight = {
      kind: 'pass',
      from: passer,
      type: 'short',
      startX: 40,
      startY: 34,
      targetX: 54,
      targetY: 34,
      releasedAt: state.simTime - 0.35,
      intendedReceiverId: runner.id,
    };

    const orders = calculateReceptionOrders(state);
    assert.equal(orders[0]?.playerId, runner.id);

    for (let i = 0; i < 45; i++) {
      state.simTime += STEP;
      updateReception(state);
      movePlayers(state, STEP);
    }

    assert.ok(
      runner.x < 59,
      `runner should brake/check back instead of sprinting away (runner.x=${runner.x.toFixed(2)})`
    );
  }
);


