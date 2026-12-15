import { advancedPass, advancedShot, announce, emitMatchEvent } from './actions';
import { clamp, dist, laneDanger } from './math';
import { selectThrowReceiver } from './passing';
import type { MatchState, Player, SetPiece, SetPieceKind } from './types';

const PREPARATION: Record<SetPieceKind, [number, number]> = {
  kickoff: [3.1, 5],
  throw: [2.7, 4.5],
  corner: [4.6, 7.2],
  goalKick: [3.2, 5.5],
  freeKick: [5.2, 8],
  penalty: [5, 7],
  indirect: [3.5, 5.5],
};

const LABELS: Record<SetPieceKind, string> = {
  kickoff: 'SAQUE DE CENTRO',
  throw: 'SAQUE DE BANDA',
  corner: 'CÓRNER',
  goalKick: 'SAQUE DE PUERTA',
  freeKick: 'FALTA',
  penalty: 'PENALTI',
  indirect: 'LIBRE INDIRECTO',
};

const PI_VALUE = Math.PI;

function direction(team: 0 | 1): number {
  return team === 0 ? 1 : -1;
}

function world(team: 0 | 1, x: number): number {
  return team === 0 ? x : 105 - x;
}

function relative(team: 0 | 1, x: number): number {
  return team === 0 ? x : 105 - x;
}

function chooseTaker(
  state: MatchState,
  team: 0 | 1,
  kind: SetPieceKind,
  x: number,
  y: number
): Player {
  const members = state.players.filter((p) => p.team === team);
  if (kind === 'goalKick') {
    return members.find((p) => p.keeper)!;
  }

  const field = members.filter((p) => !p.keeper);

  if (kind === 'kickoff') {
    return field.find((p) => p.n === 9) ?? field[0];
  }

  if (kind === 'freeKick' || kind === 'penalty') {
    return [...field].sort((a, b) => {
      const qualityA = a.personality.accuracy * 0.62 + a.personality.confidence * 0.38;
      const qualityB = b.personality.accuracy * 0.62 + b.personality.confidence * 0.38;
      return qualityB - qualityA;
    })[0];
  }

  if (kind === 'corner') {
    return [...field].sort((a, b) => {
      const qualityA = a.personality.accuracy + a.personality.vision - Math.abs(a.y - y) * 0.003;
      const qualityB = b.personality.accuracy + b.personality.vision - Math.abs(b.y - y) * 0.003;
      return qualityB - qualityA;
    })[0];
  }

  return [...field].sort(
    (a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y)
  )[0];
}

function addTarget(
  restart: SetPiece,
  player: Player,
  x: number,
  y: number,
  wall = false
): void {
  const old = restart.targets.find((target) => target.playerId === player.id);
  const position = {
    playerId: player.id,
    x: clamp(x, 0.6, 104.4),
    y: clamp(y, 0.6, 67.4),
    wall,
  };
  if (old) {
    Object.assign(old, position);
  } else {
    restart.targets.push(position);
  }
}

function organizeWall(state: MatchState, restart: SetPiece): void {
  const gx = world(restart.team, 105);
  const dx = gx - restart.x;
  const dy = 34 - restart.y;
  const distance = Math.hypot(dx, dy);
  if (distance > 34 || distance < 0.1) {
    return;
  }

  const nx = dx / distance;
  const ny = dy / distance;
  const count = distance < 21 ? 5 : distance < 26 ? 4 : distance < 31 ? 3 : 2;
  const centerX = restart.x + nx * 9.4;
  const centerY = restart.y + ny * 9.4;

  const defenders = state.players
    .filter((p) => p.team !== restart.team && !p.keeper)
    .sort(
      (a, b) => Math.hypot(a.x - centerX, a.y - centerY) - Math.hypot(b.x - centerX, b.y - centerY)
    )
    .slice(0, count);

  defenders.forEach((p, i) => {
    const offset = (i - (count - 1) / 2) * 1.67;
    addTarget(restart, p, centerX - ny * offset, centerY + nx * offset, true);
  });

  const keeper = state.players.find((p) => p.team !== restart.team && p.keeper);
  if (keeper) {
    addTarget(restart, keeper, world(restart.team, 103.7), restart.y < 34 ? 35.2 : 32.8);
  }
}

export function beginSetPiece(
  state: MatchState,
  team: 0 | 1,
  kind: SetPieceKind,
  x: number,
  y: number,
  showNotice = true
): void {
  if (state.flight?.kind === 'pass') {
    emitMatchEvent(state, 'passFailed', state.flight.from, {
      originX: state.flight.startX,
      originY: state.flight.startY,
      destinationX: clamp(state.ball.x, 0, 105),
      destinationY: clamp(state.ball.y, 0, 68),
    });
  }

  const taker = chooseTaker(state, team, kind, x, y);
  const timing = PREPARATION[kind];

  const restart: SetPiece = {
    kind,
    team,
    playerId: taker.id,
    x,
    y,
    started: state.simTime,
    readyAt: state.simTime + timing[0],
    deadline: state.simTime + timing[1],
    targets: [],
  };

  state.setPiece = restart;
  state.restart = true;
  state.flight = null;
  state.reception = undefined;
  state.lastPassAssist = null;

  for (const player of state.players) {
    player.receiving = false;
    player.controlUntil = 0;
    player.nextDecision = 0;
  }

  state.freeze = 0;
  state.trail = [];
  state.lastTeam = team;
  state.possessionTeam = team;

  state.ball.owner = taker;
  state.ball.last = taker;
  state.ball.x = x;
  state.ball.y = y;
  state.ball.z = kind === 'throw' ? 1.65 : 0;

  state.ball.vx = 0;
  state.ball.vy = 0;
  state.ball.vz = 0;
  state.ball.spin = 0;
  state.ball.held = 0;
  state.ball.lock = 0.1;

  taker.x = x;
  taker.y = y;
  taker.tx = x;
  taker.ty = y;
  taker.vx = 0;
  taker.vy = 0;
  taker.dribbleUntil = 0;

  const attackers = state.players.filter((p) => p.team === team && !p.keeper && p !== taker);
  const defenders = state.players.filter((p) => p.team !== team && !p.keeper);

  for (const p of state.players) {
    if (p === taker) continue;
    p.dribbleUntil = 0;
    p.pressRole = undefined;

    let tx = p.hx;
    let ty = p.hy;

    if (kind !== 'kickoff') {
      const progress = relative(team, x) - 52.5;
      tx += direction(team) * progress * (p.keeper ? 0.04 : 0.48);
      ty += (y - 34) * (p.keeper ? 0.04 : 0.14);
    }

    if (kind === 'kickoff') {
      const relativeTarget = Math.min(relative(p.team, tx), 50);
      tx = world(p.team, relativeTarget);
      if (p.team !== team && Math.hypot(tx - 52.5, ty - 34) < 9.3) {
        tx = world(p.team, 42.5);
      }
    }

    addTarget(restart, p, tx, ty);
  }

  if (kind === 'throw') {
    const inward = y < 34 ? 1 : -1;
    const forward = direction(team);

    const supportPlayers = [...attackers]
      .sort((a, b) => {
        const roleA = a.customTactic?.role === 'playmaker' ? 2 : 0;
        const roleB = b.customTactic?.role === 'playmaker' ? 2 : 0;
        return dist(a, taker) - roleA - (dist(b, taker) - roleB);
      })
      .slice(0, 4);

    const positions = [
      { x: x + forward * 4.5, y: y + inward * 5.5 },
      { x: x - forward * 5.5, y: y + inward * 7 },
      { x: x + forward * 10, y: y + inward * 9 },
      { x: x - forward * 1.5, y: y + inward * 13 },
    ];

    for (let i = 0; i < supportPlayers.length; i++) {
      const player = supportPlayers[i];
      const position = positions[i];
      addTarget(restart, player, clamp(position.x, 2, 103), clamp(position.y, 2, 66));
    }
  }

  if (kind === 'corner') {
    const targetPositions = [
      [99, y < 34 ? 30 : 38],
      [96, 34],
      [98, y < 34 ? 39 : 29],
      [91, 34],
      [88, 26],
      [87, 43],
    ];
    [...attackers]
      .sort((a, b) => b.line - a.line || b.skill - a.skill)
      .slice(0, targetPositions.length)
      .forEach((p, i) => {
        addTarget(restart, p, world(team, targetPositions[i][0]), targetPositions[i][1]);
      });

    defenders.forEach((p, i) => {
      const relativeX = i < 5 ? 100 - (i % 2) * 2 : 91;
      addTarget(restart, p, world(team, relativeX), i < 5 ? 25 + i * 4.5 : 22 + (i - 5) * 6);
    });

    const keeper = state.players.find((p) => p.team !== team && p.keeper);
    if (keeper) {
      addTarget(restart, keeper, world(team, 103), y < 34 ? 32.8 : 35.2);
    }
  }

  if (kind === 'goalKick') {
    const defendersToReceive = attackers.filter((p) => p.line === 1);
    defendersToReceive.forEach((p, i) => {
      addTarget(
        restart,
        p,
        world(team, 17 + (i % 2) * 4),
        8 + i * (52 / Math.max(1, defendersToReceive.length - 1))
      );
    });

    defenders.forEach((p) => {
      const target = restart.targets.find((q) => q.playerId === p.id);
      if (!target) return;
      if (relative(team, target.x) < 18 && target.y > 13 && target.y < 55) {
        target.x = world(team, 19);
      }
    });
  }

  if (kind === 'penalty') {
    for (const p of state.players) {
      if (p === taker) continue;
      if (p.keeper && p.team !== team) {
        addTarget(restart, p, world(team, 104.4), 34);
        continue;
      }
      if (!p.keeper) {
        addTarget(restart, p, world(team, p.team === team ? 83 : 86), 10 + p.i * 4.3);
      }
    }
  }

  if (kind === 'freeKick' || kind === 'indirect') {
    organizeWall(state, restart);
  }

  for (const target of restart.targets) {
    const p = state.players.find((q) => q.id === target.playerId);
    if (!p || p.team === team || target.wall || kind === 'penalty' || kind === 'goalKick') {
      continue;
    }

    const required = kind === 'throw' ? 2.2 : 9.25;
    const dx = target.x - x;
    const dy = target.y - y;
    const d = Math.hypot(dx, dy);

    if (d < required) {
      const angle = d > 0.01 ? Math.atan2(dy, dx) : team === 0 ? 0 : PI_VALUE;
      target.x = clamp(x + Math.cos(angle) * required, 0.7, 104.3);
      target.y = clamp(y + Math.sin(angle) * required, 0.7, 67.3);
    }
  }

  if (state.manual && team === 0) {
    state.selected = taker;
    state.moveTarget = null;
  }

  if (showNotice) {
    announce(state, LABELS[kind], 1900);
  }

  emitMatchEvent(state, 'restart', taker, { variant: kind });
}

export function positionSetPiece(state: MatchState): void {
  const restart = state.setPiece;
  if (!restart) return;

  for (const target of restart.targets) {
    const p = state.players.find((player) => player.id === target.playerId);
    if (!p) continue;
    p.tx = target.x;
    p.ty = target.y;
    if (target.wall) {
      p.pressRole = 'Barrera';
    }
  }

  const taker = state.players.find((p) => p.id === restart.playerId);
  if (taker) {
    taker.tx = restart.x;
    taker.ty = restart.y;
  }
}

export function updateSetPiece(state: MatchState): void {
  const restart = state.setPiece;
  if (!restart) return;

  const taker = state.players.find((p) => p.id === restart.playerId);
  if (!taker) {
    state.setPiece = null;
    state.restart = false;
    return;
  }

  taker.x = restart.x;
  taker.y = restart.y;
  taker.tx = restart.x;
  taker.ty = restart.y;
  taker.vx = 0;
  taker.vy = 0;

  state.ball.owner = taker;
  state.ball.x = restart.x;
  state.ball.y = restart.y;
  state.ball.z = restart.kind === 'throw' ? 1.65 + Math.sin(state.simTime * 4) * 0.08 : 0;
  state.ball.vx = 0;
  state.ball.vy = 0;
  state.ball.vz = 0;

  if (state.simTime < restart.readyAt) {
    return;
  }

  const placed = restart.targets.filter((target) => {
    const p = state.players.find((q) => q.id === target.playerId);
    return p && dist(p, target) < 2.6;
  }).length;

  const ready = placed >= restart.targets.length * 0.74;
  if (!ready && state.simTime < restart.deadline) {
    return;
  }

  if (state.manual && restart.team === 0 && !taker.keeper && state.simTime < restart.deadline + 8) {
    return;
  }

  const kind = restart.kind;

  if (kind === 'throw') {
    const plan = selectThrowReceiver(state, taker);

    if (!plan) {
      // No lanzar a una zona vacía. Acercar al compañero disponible.
      const nearest = state.players
        .filter((p) => p.team === taker.team && p !== taker && !p.keeper)
        .sort((a, b) => dist(a, taker) - dist(b, taker))[0];

      if (nearest) {
        const inward = taker.y < 34 ? 1 : -1;
        addTarget(
          restart,
          nearest,
          clamp(taker.x + direction(taker.team) * 4, 2, 103),
          clamp(taker.y + inward * 6, 2, 66)
        );
      }

      return;
    }

    const acceptable =
      plan.receiverSpace > 2.2 &&
      plan.interceptionMargin > -0.1;

    if (!acceptable && state.simTime < restart.deadline + 1.5) {
      return;
    }

    advancedPass(state, taker, plan.receiver, 'normal', plan);
    return;
  }

  const teammates = state.players.filter((p) => p.team === taker.team && p !== taker && !p.keeper);
  const goalX = world(taker.team, 105);
  const distanceToGoal = Math.hypot(goalX - taker.x, 34 - taker.y);

  if (kind === 'penalty') {
    advancedShot(state, taker, 'placed', Math.random() < 0.5 ? 31.3 : 36.7);
    return;
  }

  if (kind === 'freeKick' && distanceToGoal < 31 && Math.abs(taker.y - 34) < 20) {
    advancedShot(state, taker, distanceToGoal > 25 ? 'power' : 'curve');
    return;
  }

  if (kind === 'corner') {
    const targets = teammates
      .filter((p) => relative(taker.team, p.x) > 84 && Math.abs(p.y - 34) < 16)
      .sort((a, b) => b.skill - a.skill);

    if (targets.length) {
      advancedPass(state, taker, targets[0], 'cross');
      return;
    }
  }

  const ranked = teammates.map((p) => {
    const distance = dist(p, taker);
    const nearest = Math.min(
      20,
      ...state.players.filter((q) => q.team !== p.team).map((q) => dist(p, q))
    );
    const progress = (p.x - taker.x) * direction(taker.team);
    const progressBias =
      kind === 'kickoff'
        ? progress * 0.25
        : progress > 0
          ? progress * 0.55
          : progress * 0.85 - (progress < -3 ? 6 : 0);
    const value =
      nearest * 1.3 + progressBias - distance * 0.32 - laneDanger(taker, p, state.players) * 0.8;
    return { p, value, distance };
  });

  const candidates = ranked
    .filter((item) => item.distance > 3)
    .sort((a, b) => b.value - a.value);

  const receiver =
    candidates[0]?.p ?? teammates.sort((a, b) => dist(a, taker) - dist(b, taker))[0];
  if (!receiver) return;

  const distance = dist(taker, receiver);
  advancedPass(
    state,
    taker,
    receiver,
    distance > 28 ? 'long' : distance < 14 ? 'short' : 'normal'
  );
}
