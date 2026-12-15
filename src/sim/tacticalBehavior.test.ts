import test from 'node:test';
import assert from 'node:assert/strict';
import { TeamMovement } from '../engine/ai/TeamMovement';
import { advancedPass, advancedShot, takeBall } from './actions';
import { tryFirstTouchAction, updateAI } from './ai';
import { STEP } from './math';
import { createMatchState, simulateStep, updateBall } from './physics';
import { applyIndividualTactic, createIndividualTactic, tacticalRoleTarget } from './tacticalRoles';

test('El lateral del lado del balón cierra banda en defensa y el opuesto bascula hacia dentro', () => {
  const state = createMatchState();
  state.setPiece = null;
  state.restart = false;
  state.simTime = 15;
  state.possessionTeam = 1;

  // Equipo 1 ataca por la banda superior (y = 8), donde defiende el lateral #2 (índice 1)
  const opponentWinger = state.players[11 + 10]; // rival extremo
  opponentWinger.x = 34;
  opponentWinger.y = 8;
  state.ball.owner = opponentWinger;
  state.ball.x = 34;
  state.ball.y = 8;
  state.ball.vx = 0;
  state.ball.vy = 0;

  const nearFullback = state.players[1]; // Lateral superior (hy = 8)
  const farFullback = state.players[4];  // Lateral inferior (hy = 60)
  nearFullback.x = 24;
  nearFullback.y = 8;
  nearFullback.nextDecision = 0;
  farFullback.x = 24;
  farFullback.y = 60;
  farFullback.nextDecision = 0;

  // Otro compañero (e.g. mediocentro o extremo) puede estar presionando, o el lateral hace contención/cierre
  updateAI(state);

  assert.ok(
    nearFullback.pressRole === 'Presión' ||
      nearFullback.pressRole === 'Entrada' ||
      nearFullback.pressRole === 'Contención' ||
      nearFullback.tx > nearFullback.hx + 1.5,
    `El lateral del lado del balón debe salir a cerrar/entrar (tx=${nearFullback.tx}, hy=${nearFullback.hy}, role=${nearFullback.pressRole})`
  );

  // El lateral del lado débil (y = 60) no se queda pegado en y=60, sino que bascula hacia el carril interior
  assert.ok(
    Math.abs(farFullback.ty - 34) < Math.abs(farFullback.hy - 34) - 3,
    `El lateral alejado debe cerrar hacia dentro (ty=${farFullback.ty}, hy=${farFullback.hy})`
  );
});

test('La subida del lateral en ataque depende de las tácticas', () => {
  const state = createMatchState();
  state.setPiece = null;
  state.restart = false;
  state.simTime = 20;
  state.possessionTeam = 0;

  const carrier = state.players[6]; // MC lado superior (y=18)
  carrier.x = 68;
  carrier.y = 18;
  state.ball.owner = carrier;
  state.ball.x = 68;
  state.ball.y = 18;

  const fullback = state.players[1]; // Lateral superior (hy = 8)
  const baseTactic = createIndividualTactic(fullback);

  // Con función Defensa y pocos desmarques, el lateral guarda posición por detrás del balón
  state.configurations[0].mentality = 0;
  state.configurations[0].wings = false;
  applyIndividualTactic(fullback, {
    ...baseTactic,
    role: 'fullback',
    duty: 'defend',
    forwardRuns: 0.25,
  });
  const defensiveTarget = tacticalRoleTarget(state, fullback);

  // Con función Ataque, desmarques altos y bandas activadas, se proyecta mucho más arriba
  state.configurations[0].mentality = 1;
  state.configurations[0].wings = true;
  applyIndividualTactic(fullback, {
    ...baseTactic,
    role: 'fullback',
    duty: 'attack',
    forwardRuns: 0.85,
  });
  const attackingTarget = tacticalRoleTarget(state, fullback);

  assert.ok(
    defensiveTarget.x < carrier.x - 8,
    `El lateral en función Defensa debe guardar posición atrás (def=${defensiveTarget.x}, ball=${carrier.x})`
  );
  assert.ok(
    attackingTarget.x > defensiveTarget.x + 15,
    `El lateral con táctica ofensiva debe subir claramente más (att=${attackingTarget.x}, def=${defensiveTarget.x})`
  );
  assert.ok(attackingTarget.y < 14, `El lateral debe mantener amplitud en su banda (target.y=${attackingTarget.y})`);
});

test('Centrales y laterales salen a entrar al atacante cuando viene hacia ellos en vez de recular', () => {
  const state = createMatchState();
  state.setPiece = null;
  state.restart = false;
  state.simTime = 18;
  state.possessionTeam = 1;

  // Escenario 1: atacante rival conduce directo hacia el central (#4, índice 2, hy=25)
  const attacker = state.players[11 + 9];
  attacker.x = 31;
  attacker.y = 25;
  attacker.vx = -5.5;
  attacker.vy = 0;
  state.ball.owner = attacker;
  state.ball.x = 30.2;
  state.ball.y = 25;
  state.ball.vx = -5.5;

  const cb = state.players[2];
  cb.x = 22;
  cb.y = 25;
  cb.nextDecision = 0;

  // Alejamos a los centrocampistas para aislar el duelo atacante vs defensa
  for (const p of state.players) {
    if (p.team === 0 && p.line >= 2) {
      p.x = 70;
    }
  }

  updateAI(state);

  assert.ok(
    cb.pressRole === 'Presión' || cb.pressRole === 'Entrada',
    `El central debe activar entrada/presión sobre el atacante (pressRole=${cb.pressRole})`
  );
  assert.ok(
    cb.tx > cb.x + 3,
    `El central debe salir hacia delante a entrarle y no recular (cb.x=${cb.x}, cb.tx=${cb.tx})`
  );

  // Escenario 2: atacante conduce por banda hacia el lateral (#2, índice 1, hy=8)
  attacker.x = 32;
  attacker.y = 8;
  state.ball.x = 31.2;
  state.ball.y = 8;

  const fullback = state.players[1];
  fullback.x = 23;
  fullback.y = 8;
  fullback.nextDecision = 0;
  cb.x = 22;
  cb.y = 25;

  updateAI(state);

  assert.ok(
    fullback.pressRole === 'Presión' || fullback.pressRole === 'Entrada',
    `El lateral debe salir a entrar al extremo rival (pressRole=${fullback.pressRole})`
  );
  assert.ok(
    fullback.tx > fullback.x + 3,
    `El lateral debe avanzar hacia el atacante para robar (fb.x=${fullback.x}, fb.tx=${fullback.tx})`
  );
});

test('Defensas y laterales no salen a presionar al mediocampo fuera de su zona', () => {
  const state = createMatchState();
  state.setPiece = null;
  state.restart = false;
  state.simTime = 16;
  state.possessionTeam = 1;

  // El rival tiene el balón en el mediocampo (x = 50, banda superior y = 14)
  const midCarrier = state.players[11 + 6];
  midCarrier.x = 50;
  midCarrier.y = 14;
  state.ball.owner = midCarrier;
  state.ball.x = 49.2;
  state.ball.y = 14;
  state.ball.vx = 0;
  state.ball.vy = 0;

  for (const p of state.players) {
    if (p.team === 0 && p.line === 1) {
      p.x = p.hx;
      p.y = p.hy;
      p.nextDecision = 0;
    }
  }

  updateAI(state);

  const defenders = state.players.filter((p) => p.team === 0 && p.line === 1);
  for (const d of defenders) {
    assert.notEqual(
      d.pressRole,
      'Presión',
      `El defensa #${d.n} no debe salir a presionar al mediocampo`
    );
    assert.notEqual(
      d.pressRole,
      'Entrada',
      `El defensa #${d.n} no debe salir de su zona al mediocampo`
    );
    assert.ok(
      d.tx <= 45,
      `El defensa #${d.n} debe mantener su zona defensiva sin subir al centro del campo (tx=${d.tx})`
    );
  }
});

test('El MC con función Ataque sube al último tercio y TeamMovement no lo frena atrás', () => {
  const state = createMatchState();
  state.setPiece = null;
  state.restart = false;
  state.simTime = 25;
  state.possessionTeam = 0;

  // Balón en tres cuartos con el otro MC o extremo
  const carrier = state.players[8];
  carrier.x = 76;
  carrier.y = 12;
  state.ball.owner = carrier;
  state.ball.x = 76;
  state.ball.y = 12;

  const mc = state.players[7]; // MC #10
  const baseTactic = createIndividualTactic(mc);

  applyIndividualTactic(mc, {
    ...baseTactic,
    role: 'playmaker',
    duty: 'defend',
    forwardRuns: 0.2,
  });
  const defendTarget = tacticalRoleTarget(state, mc);

  applyIndividualTactic(mc, {
    ...baseTactic,
    role: 'playmaker',
    duty: 'support',
    forwardRuns: 0.5,
  });
  const supportTarget = tacticalRoleTarget(state, mc);

  applyIndividualTactic(mc, {
    ...baseTactic,
    role: 'playmaker',
    duty: 'attack',
    forwardRuns: 0.85,
  });
  const attackTarget = tacticalRoleTarget(state, mc);

  assert.ok(
    attackTarget.x > supportTarget.x + 4 && attackTarget.x > defendTarget.x + 8,
    `El MC en Ataque debe subir claramente más que en Apoyo/Defensa (attack=${attackTarget.x}, support=${supportTarget.x}, defend=${defendTarget.x})`
  );
  assert.ok(
    attackTarget.x > 72,
    `El MC en Ataque debe pisar último tercio cuando el balón está en x=76 (attackTarget.x=${attackTarget.x})`
  );

  // Verificar que TeamMovement respeta el desmarque ofensivo del MC y no lo arrastra hacia atrás
  mc.tx = attackTarget.x;
  mc.ty = attackTarget.y;

  const movement = new TeamMovement();
  const teamPlayers = state.players
    .filter((p) => p.team === 0)
    .map((p) => ({
      id: p.team * 11 + p.i,
      team: p.team,
      role: p.role,
      x: p.x,
      y: p.y,
      tx: p === mc ? attackTarget.x : p.hx + 18,
      ty: p === mc ? attackTarget.y : p.hy,
      vx: p.vx,
      vy: p.vy,
      line: p.line,
      keeper: p.keeper,
      stamina: p.stamina,
      attr: p.attr,
      instructions: p.instructions,
      receiving: p.receiving,
    }));

  const rivals = state.players
    .filter((p) => p.team === 1)
    .map((p) => ({
      id: p.team * 11 + p.i,
      team: p.team,
      role: p.role,
      x: p.x + 25,
      y: p.y,
      tx: p.x + 25,
      ty: p.y,
      vx: p.vx,
      vy: p.vy,
      line: p.line,
      keeper: p.keeper,
      stamina: p.stamina,
      attr: p.attr,
      instructions: p.instructions,
      receiving: p.receiving,
    }));

  movement.coordinate(teamPlayers, rivals, {
    team: 0,
    attacking: true,
    afterLoss: false,
    counter: false,
    width: 55,
    pressure: 55,
    pressingIds: new Set<number>(),
    ball: { x: state.ball.x, y: state.ball.y },
    ownerId: carrier.team * 11 + carrier.i,
    offsideLine: 92,
  });

  const mcCoord = teamPlayers.find((p) => p.id === mc.team * 11 + mc.i)!;
  assert.ok(
    mcCoord.tx >= attackTarget.x - 1.5,
    `TeamMovement no debe retrasar al MC con función Ataque (before=${attackTarget.x}, after=${mcCoord.tx})`
  );
});

test('Simulación activa con laterales dinámicos y MC ofensivo sin NaNs', () => {
  const state = createMatchState();
  const mc = state.players[7];
  applyIndividualTactic(mc, {
    ...createIndividualTactic(mc),
    role: 'boxToBox',
    duty: 'attack',
    forwardRuns: 0.9,
  });

  const fullback = state.players[1];
  let maxFullbackTravel = 0;
  let maxMcX = mc.x;

  for (let i = 0; i < 2400; i++) {
    simulateStep(state, STEP);
    maxFullbackTravel = Math.max(
      maxFullbackTravel,
      Math.hypot(fullback.x - fullback.hx, fullback.y - fullback.hy)
    );
    maxMcX = Math.max(maxMcX, mc.x);
  }

  for (const p of state.players) {
    assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y));
    assert.ok(Number.isFinite(p.tx) && Number.isFinite(p.ty));
  }

  assert.ok(
    maxFullbackTravel > 6,
    `El lateral debe participar activamente en el juego (desplazamiento máximo=${maxFullbackTravel})`
  );
  assert.ok(
    maxMcX > mc.hx + 10,
    `El MC con rol ofensivo debe proyectarse por delante de su ancla (maxMcX=${maxMcX}, hx=${mc.hx})`
  );
});

test('Tras marcar gol, el equipo goleador se reúne a celebrar antes del saque de centro', () => {
  const state = createMatchState();
  state.freeze = 0;
  state.setPiece = null;
  state.restart = false;

  const scorer = state.players[9];
  scorer.x = 92;
  scorer.y = 28;
  // Posiciones realistas de compañeros acompañando la jugada de ataque
  state.players[6].x = 76;
  state.players[6].y = 26;
  state.players[7].x = 79;
  state.players[7].y = 36;
  state.players[8].x = 88;
  state.players[8].y = 14;
  state.players[10].x = 86;
  state.players[10].y = 42;

  state.ball.owner = null;
  state.ball.last = scorer;
  state.ball.x = 104.9;
  state.ball.y = 33.5;
  state.ball.z = 0.8;
  state.ball.vx = 24;
  state.ball.vy = 0;
  state.flight = {
    kind: 'shot',
    from: scorer,
    type: 'placed',
    startX: 92,
    startY: 28,
  };

  updateBall(state, STEP);

  assert.equal(state.score[0], 1);
  assert.ok(state.celebration, 'Debe activarse la fase de celebración');
  assert.equal(state.celebration?.team, 0);

  // Avanza 3.0 segundos de celebración: los jugadores de campo del equipo 0 se juntan en la zona de celebración
  for (let i = 0; i < 360; i++) {
    simulateStep(state, STEP);
  }

  assert.ok(state.celebration, 'La celebración sigue activa antes de los 4.2s');
  const spot = state.celebration!.spot;
  const teammatesClose = state.players.filter(
    (p) => p.team === 0 && !p.keeper && Math.hypot(p.x - spot.x, p.y - spot.y) < 10
  );
  assert.ok(
    teammatesClose.length >= 4,
    `Varios compañeros deben acercarse juntos al punto de celebración (cercanos=${teammatesClose.length})`
  );
  assert.equal(state.players[9].animation?.type, 'celebrate');

  // Al terminar la celebración (~1.5s más), pasa al saque de centro del equipo encajador
  for (let i = 0; i < 190; i++) {
    simulateStep(state, STEP);
  }

  assert.equal(state.celebration, null);
  const restart = state.setPiece as { kind?: string; team?: number } | null | undefined;
  assert.equal(restart?.kind, 'kickoff');
  assert.equal(restart?.team, 1);
  assert.equal(state.ball.x, 52.5);
});

test('Remate, centro y pase al primer toque al recibir un pase', () => {
  // 1) Tiro al primer toque dentro del área
  const s1 = createMatchState();
  s1.freeze = 0;
  s1.setPiece = null;
  s1.restart = false;
  s1.simTime = 12;

  const passer1 = s1.players[8];
  const striker1 = s1.players[9];
  passer1.x = 80;
  passer1.y = 18;
  striker1.x = 92;
  striker1.y = 32;

  for (const r of s1.players) {
    if (r.team === 1 && !r.keeper) {
      r.x = 70;
      r.y = 55;
    }
  }

  s1.ball.owner = passer1;
  advancedPass(s1, passer1, striker1, 'short');
  s1.ball.x = striker1.x;
  s1.ball.y = striker1.y;
  takeBall(s1, striker1);

  const shotTaken = tryFirstTouchAction(s1, striker1);
  assert.equal(shotTaken, true, 'El delantero debe rematar al primer toque en posición clara');
  assert.equal(s1.flight?.kind, 'shot');
  assert.equal(striker1.lastAction, 'Tiro al primer toque');

  // 2) Centro al primer toque desde banda con compañeros en el área
  const s2 = createMatchState();
  s2.freeze = 0;
  s2.setPiece = null;
  s2.restart = false;
  s2.simTime = 14;

  const mid2 = s2.players[6];
  const winger2 = s2.players[8]; // Extremo banda superior
  const striker2 = s2.players[9];
  mid2.x = 68;
  mid2.y = 20;
  winger2.x = 88;
  winger2.y = 9;
  striker2.x = 92;
  striker2.y = 33;

  // Defensas rivales lejos de la zona del centro pero habilitando el fuera de juego
  s2.players[12].x = 95;
  s2.players[12].y = 45;
  for (const r of s2.players) {
    if (r.team === 1 && !r.keeper && r !== s2.players[12]) {
      r.x = 72;
      r.y = 58;
    }
  }

  s2.ball.owner = mid2;
  advancedPass(s2, mid2, winger2, 'normal');
  s2.ball.x = winger2.x;
  s2.ball.y = winger2.y;
  takeBall(s2, winger2);

  const crossTaken = tryFirstTouchAction(s2, winger2);
  assert.equal(crossTaken, true, 'El extremo debe centrar al primer toque si hay rematador en el área');
  assert.equal(s2.flight?.kind, 'pass');
  assert.equal(s2.flight?.type, 'cross');
  assert.equal(winger2.lastAction, 'Centro al primer toque');

  // 3) Pase al primer toque bajo presión hacia un compañero desmarcado
  const s3 = createMatchState();
  s3.freeze = 0;
  s3.setPiece = null;
  s3.restart = false;
  s3.simTime = 16;

  const cb3 = s3.players[2];
  const mc3 = s3.players[6];
  const striker3 = s3.players[9];
  cb3.x = 30;
  cb3.y = 26;
  mc3.x = 46;
  mc3.y = 26;
  striker3.x = 64;
  striker3.y = 24;

  // Rival encimando al MC (a 2.5m) para forzar descarga al primer toque
  s3.players[17].x = 48;
  s3.players[17].y = 27.5;
  for (const r of s3.players) {
    if (r.team === 1 && !r.keeper && r !== s3.players[17]) {
      r.x = 85;
      r.y = 55;
    }
  }

  s3.ball.owner = cb3;
  advancedPass(s3, cb3, mc3, 'normal');
  s3.ball.x = mc3.x;
  s3.ball.y = mc3.y;
  takeBall(s3, mc3);

  const passTaken = tryFirstTouchAction(s3, mc3);
  assert.equal(passTaken, true, 'El MC presionado debe soltar el pase al primer toque');
  assert.equal(s3.flight?.kind, 'pass');
  assert.equal(mc3.lastAction, 'Pase al primer toque');
});

test('Los defensas salen a encimar y cerrar la línea de tiro desde media distancia en vez de quedarse mirando o reculando', () => {
  const state = createMatchState();
  state.freeze = 0;
  state.setPiece = null;
  state.restart = false;
  state.simTime = 22;
  state.possessionTeam = 1;

  // Delantero rival encara frontalmente desde x=36 con los centrales en x=18 (a 18m)
  const attacker = state.players[11 + 9];
  attacker.x = 36;
  attacker.y = 33;
  attacker.vx = -6.2;
  attacker.vy = 0;
  state.ball.owner = attacker;
  state.ball.x = 35.1;
  state.ball.y = 33;
  state.ball.vx = -6.2;
  state.ball.vy = 0;

  const cb1 = state.players[2];
  const cb2 = state.players[3];
  cb1.x = 18;
  cb1.y = 30;
  cb1.nextDecision = 0;
  cb2.x = 18;
  cb2.y = 39;
  cb2.nextDecision = 0;

  // Alejamos a los centrocampistas para verificar la respuesta de la línea defensiva
  for (const p of state.players) {
    if (p.team === 0 && p.line >= 2) {
      p.x = 75;
    }
  }

  updateAI(state);

  assert.ok(
    cb1.pressRole === 'Entrada' || cb1.pressRole === 'Presión',
    `El central cercano debe activar presión/entrada aunque esté a 18m (pressRole=${cb1.pressRole})`
  );
  assert.ok(
    cb1.tx > cb1.x + 8,
    `El central debe salir claramente hacia el atacante para presionarlo y cerrar el tiro (cb1.x=${cb1.x}, cb1.tx=${cb1.tx})`
  );
  assert.ok(
    cb2.pressRole === 'Contención' || cb2.pressRole === 'Entrada' || cb2.pressRole === 'Presión',
    `El segundo central debe cerrar la línea de tiro o apoyar la entrada (pressRole=${cb2.pressRole})`
  );
  assert.ok(
    cb2.tx > cb2.x + 5,
    `El segundo central tampoco debe recular hacia su portería mientras el delantero avanza (cb2.x=${cb2.x}, cb2.tx=${cb2.tx})`
  );
});

test('Un defensa situado en la línea de disparo tapona el tiro sin que el balón lo atraviese durante el lock inicial', () => {
  const state = createMatchState();
  state.freeze = 0;
  state.setPiece = null;
  state.restart = false;
  state.simTime = 30;
  state.possessionTeam = 1;

  const attacker = state.players[11 + 9];
  attacker.x = 24;
  attacker.y = 34;
  attacker.vx = 0;
  attacker.vy = 0;
  state.ball.owner = attacker;
  state.ball.x = 23.2;
  state.ball.y = 34;

  const blocker = state.players[2];
  blocker.x = 21.8;
  blocker.y = 34;
  blocker.vx = 0;
  blocker.vy = 0;
  blocker.cool = 0;
  blocker.pressRole = 'Entrada';

  // Alejamos al portero para comprobar que el bloqueo lo realiza el defensa
  state.players[0].x = 2;
  state.players[0].y = 10;

  advancedShot(state, attacker, 'power', 34);
  assert.equal(state.flight?.kind, 'shot');

  let blockedByDefender = false;
  for (let i = 0; i < 15; i++) {
    updateBall(state, STEP);
    if (state.ball.owner === blocker || state.ball.last === blocker) {
      blockedByDefender = true;
      break;
    }
  }

  assert.equal(
    blockedByDefender,
    true,
    `El defensa en la trayectoria debe bloquear/desviar el disparo (ball.x=${state.ball.x}, score=${state.score[1]})`
  );
  assert.equal(state.score[1], 0, 'El disparo bloqueado por el defensa no debe acabar en gol');
});

