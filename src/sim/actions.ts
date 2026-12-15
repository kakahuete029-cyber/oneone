import type { MatchEvent } from '../engine/ProfessionalEngine';
import { clamp, dist, rnd } from './math';
import {
  buildPassPlan,
  getOffsideLimit,
  selectThrowReceiver,
  spaceAt,
} from './passing';
import type { PassPlan } from './passing';
import type {
  DribbleType,
  ImpactType,
  MatchSoundEvent,
  MatchSoundKind,
  MatchState,
  PassType,
  Player,
  ShotType,
  Vec2,
} from './types';

export function announce(state: MatchState, text: string, ms = 1500): void {
  state.noticeSeq += 1;
  state.lastNotice = { id: state.noticeSeq, text, ms };
}

export function emitMatchEvent(
  state: MatchState,
  type: string,
  p: Player,
  extra: Record<string, unknown> = {}
): MatchEvent {
  const entry: MatchEvent = {
    type,
    time: state.matchTime,
    realTime: state.simTime,
    team: p.team,
    player: p.id,
    x: p.x,
    y: p.y,
    ...(extra as Partial<MatchEvent>),
  };
  state.hooks?.onMatchEvent?.(entry);
  if (typeof window !== 'undefined' && !state.hooks?.onMatchEvent) {
    window.dispatchEvent(new CustomEvent('oco:match-event', { detail: entry }));
  }
  return entry;
}

export function emitSoundEvent(
  state: MatchState,
  kind: MatchSoundKind,
  power = 12
): MatchSoundEvent {
  const payload: MatchSoundEvent = {
    kind,
    power,
    x: state.ball.x,
    y: state.ball.y,
    z: state.ball.z,
    simTime: state.simTime,
    spin: state.ball.spin,
  };
  state.hooks?.onSoundEvent?.(payload);
  if (typeof window !== 'undefined' && !state.hooks?.onSoundEvent) {
    window.dispatchEvent(new CustomEvent('oco:sound-event', { detail: payload }));
  }
  return payload;
}

export function estimateShotXG(state: MatchState, p: Player, type: ShotType): number {
  const goalX = p.team === 0 ? 105 : 0;
  const dx = Math.abs(goalX - p.x);
  const dy = Math.abs(34 - p.y);
  const distance = Math.hypot(dx, dy);

  // Heurística inicial por distancia y ángulo a portería (ver sección 5).
  const distFactor = Math.exp(-distance / 15.5);
  const angleFactor = clamp(dx / Math.max(1, distance), 0.2, 1);

  let pressure = 10;
  for (const o of state.players) {
    if (o.team !== p.team) {
      pressure = Math.min(pressure, dist(p, o));
    }
  }
  const pressurePenalty = pressure < 1.8 ? 0.72 : pressure < 3.5 ? 0.88 : 1;
  const typeBonus = type === 'placed' || type === 'low' ? 1.08 : type === 'chip' ? 0.92 : 1;

  return clamp(0.02 + distFactor * angleFactor * 0.62 * pressurePenalty * typeBonus, 0.02, 0.78);
}

export function ballImpact(
  state: MatchState,
  type: ImpactType,
  power = 12,
  soundKind?: MatchSoundKind
): void {
  const colors: Record<ImpactType, string> = {
    pass: '#e5f6ff',
    long: '#60c8ff',
    shot: '#ff9b45',
    power: '#ffdf64',
    dribble: '#ffffff',
    save: '#55ffdd',
    control: '#c5eaff',
    post: '#ffce80',
  };

  const sizes: Record<ImpactType, number> = {
    pass: 13,
    long: 21,
    shot: 27,
    power: 38,
    dribble: 11,
    save: 26,
    control: 10,
    post: 31,
  };

  const color = colors[type] || colors.pass;
  const size = sizes[type] || 15;

  state.effects.push({
    x: state.ball.x,
    y: state.ball.y,
    z: state.ball.z,
    age: 0,
    duration: type === 'power' ? 0.48 : 0.31,
    size: size + Math.min(7, power * 0.12),
    color,
    type,
  });

  if (type === 'shot' || type === 'power' || type === 'save' || type === 'post') {
    for (let i = 0; i < 9; i++) {
      state.particles.push({
        x: state.ball.x,
        y: state.ball.y,
        z: state.ball.z,
        vx: rnd(-3.5, 3.5),
        vy: rnd(-3.5, 3.5),
        vz: rnd(0.3, 2.4),
        age: 0,
        life: rnd(0.16, 0.36),
        color,
      });
    }
  }

  const resolvedSound: MatchSoundKind = soundKind ?? (type === 'save' ? 'save-catch' : type);
  emitSoundEvent(state, resolvedSound, power);
}

export function changePossession(state: MatchState, from: Player, to: Player): void {
  if (from.team !== to.team) {
    state.lastPassAssist = null;
    state.lostAt[from.team] = state.simTime;
    state.wonAt[to.team] = state.simTime;
    state.possessionTeam = to.team;
    emitMatchEvent(state, 'loss', from, {
      recoveredBy: to.id,
      lossX: state.ball.x,
      lossY: state.ball.y,
    });
    emitMatchEvent(state, 'recovery', to);
  }
}

export function releaseBall(
  state: MatchState,
  p: Player,
  dx: number,
  dy: number,
  power: number,
  lift: number,
  spin: number,
  impactType?: ImpactType
): void {
  const len = Math.hypot(dx, dy) || 1;
  const ndx = dx / len;
  const ndy = dy / len;

  state.ball.owner = null;
  state.ball.x = p.x + ndx * 0.95;
  state.ball.y = p.y + ndy * 0.95;
  state.ball.z = 0.12;
  state.ball.vx = ndx * power + p.vx * 0.17;
  state.ball.vy = ndy * power + p.vy * 0.17;
  state.ball.vz = lift;
  state.ball.spin = spin;
  state.ball.last = p;
  state.lastTeam = p.team;
  state.ball.held = 0;
  state.ball.lock = 0.07;
  p.cool = 0.3;

  let resolvedType: ImpactType | undefined = impactType;
  if (!resolvedType) {
    if (power > 30) resolvedType = 'power';
    else if (power > 23) resolvedType = 'shot';
    else if (lift > 3) resolvedType = 'long';
    else resolvedType = 'pass';
  }
  ballImpact(state, resolvedType, power);
}

export function takeBall(state: MatchState, p: Player): void {
  const incoming = Math.hypot(state.ball.vx, state.ball.vy);
  const prevOwner = state.ball.owner;
  if (state.possessionTeam !== p.team || state.flight?.kind === 'shot') {
    state.lastPassAssist = null;
  }
  const flight = state.flight;

  const incomingVX = state.ball.vx;
  const incomingVY = state.ball.vy;

  const controlledPass =
    flight?.kind === 'pass' &&
    flight.from.team === p.team &&
    flight.from.id !== p.id;

  state.ball.owner = p;
  state.ball.last = p;
  state.ball.held = 0;
  state.ball.z = 0;
  state.ball.vz = 0;
  state.ball.vx = p.vx;
  state.ball.vy = p.vy;
  state.ball.spin = 0;
  state.lastTeam = p.team;
  state.possessionTeam = p.team;
  p.cool = 0.16;

  if (prevOwner && prevOwner.team !== p.team) {
    changePossession(state, prevOwner, p);
    emitMatchEvent(state, 'tackle', p);
  } else if (flight) {
    if (flight.kind === 'pass') {
      if (flight.from.team === p.team) {
        if (flight.from.id !== p.id) {
          emitMatchEvent(state, 'passCompleted', flight.from, {
            receiver: p.id,
            variant: flight.type,
            originX: flight.startX,
            originY: flight.startY,
            destinationX: state.ball.x,
            destinationY: state.ball.y,
          });
          state.lastPassAssist = {
            team: p.team,
            playerId: flight.from.id,
            time: state.simTime,
          };
        }
      } else {
        emitMatchEvent(state, 'passFailed', flight.from, {
          originX: flight.startX,
          originY: flight.startY,
          destinationX: state.ball.x,
          destinationY: state.ball.y,
        });
        state.lostAt[flight.from.team] = state.simTime;
        state.wonAt[p.team] = state.simTime;
        emitMatchEvent(state, 'loss', flight.from, {
          recoveredBy: p.id,
          lossX: state.ball.x,
          lossY: state.ball.y,
        });
        emitMatchEvent(state, 'interception', p);
        emitMatchEvent(state, 'recovery', p);
      }
    } else if (flight.kind === 'shot' && flight.from.team !== p.team) {
      if (p.keeper && incoming > 8) {
        emitMatchEvent(state, 'save', p, {
          shotPlayerId: flight.from.id,
          shotType: flight.type,
        });
      } else {
        emitMatchEvent(state, 'interception', p);
        emitMatchEvent(state, 'recovery', p);
      }
    }
    state.flight = null;
  }

  if (state.manual && p.team === 0 && !p.keeper) {
    state.selected = p;
    state.moveTarget = null;
  }

  if (
    p.keeper &&
    (incoming > 9 || (flight?.kind === 'shot' && flight.from.team !== p.team && incoming > 4))
  ) {
    ballImpact(state, 'save', incoming, 'save-catch');
  } else if (incoming > 5) {
    ballImpact(state, 'control', incoming);
  }

  state.reception = undefined;

  for (const player of state.players) {
    if (player.receiving) {
      player.receiving = false;
      player.nextDecision = 0;
    }
  }

  p.runUntil = 0;
  p.nextDecision = 0;

  if (controlledPass) {
    const controlQuality = clamp(
      p.skill * 0.35 +
      p.attr.agility * 0.20 +
      p.attr.intelligence * 0.15 +
      p.personality.accuracy * 0.15 +
      (p.experience ?? 0.65) * 0.15 -
      (1 - p.stamina) * 0.12,
      0.35,
      1
    );

    const duration = clamp(
      0.12 +
      incoming * 0.006 +
      (1 - controlQuality) * 0.28,
      0.14,
      0.42
    );

    const direction = p.team === 0 ? 1 : -1;

    let controlDX = direction * 0.9;
    let controlDY = 0;

    let nearestDistance = 6;

    for (const rival of state.players) {
      if (rival.team === p.team) continue;

      const distance = dist(p, rival);

      if (distance >= nearestDistance) {
        continue;
      }

      nearestDistance = distance;

      const dx = p.x - rival.x;
      const dy = p.y - rival.y;

      const len = Math.hypot(dx, dy) || 1;

      controlDX = (dx / len) * 1.25;
      controlDY = (dy / len) * 1.25;
    }

    const incomingSpeed = Math.max(
      0.01,
      Math.hypot(incomingVX, incomingVY)
    );

    p.controlX = clamp(
      p.x +
        controlDX +
        (incomingVX / incomingSpeed) *
        (1 - controlQuality) *
        0.65,
      1,
      104
    );

    p.controlY = clamp(
      p.y +
        controlDY +
        (incomingVY / incomingSpeed) *
        (1 - controlQuality) *
        0.65,
      1,
      67
    );

    p.controlUntil = state.simTime + duration;
    p.actionTime = state.simTime + duration;
    p.firstTouchUntil = !p.keeper ? state.simTime + 0.08 : 0;
    p.lastAction = 'Control orientado';
  } else {
    p.controlUntil = 0;
    p.firstTouchUntil = 0;
    p.actionTime = state.simTime + rnd(0.1, 0.3);
  }
}

function prepareAction(state: MatchState, p: Player): boolean {
  if (state.finished || state.paused || state.ball.owner !== p) {
    return false;
  }

  const restart = state.setPiece;
  if (restart) {
    if (restart.playerId !== p.id) {
      return false;
    }
    if (state.simTime < restart.readyAt) {
      return false;
    }
  }

  return true;
}

function clearRestart(state: MatchState): void {
  state.setPiece = null;
  state.restart = false;
}

export function advancedPass(
  state: MatchState,
  p: Player,
  q: Vec2 & { vx?: number; vy?: number },
  type: PassType = 'normal',
  selectedPlan?: PassPlan
): void {
  if (!p || !q || !prepareAction(state, p)) {
    return;
  }

  const restartKind = state.setPiece?.kind;
  const throwing = restartKind === 'throw';

  let receiver = state.players.find(
    (player) =>
      player === q &&
      player !== p &&
      player.team === p.team
  );

  let plan = selectedPlan;

  if (throwing) {
    const throwPlan =
      plan ??
      selectThrowReceiver(
        state,
        p,
        state.manual && p.team === 0 ? q : undefined
      );

    if (!throwPlan) return;

    plan = throwPlan;
    receiver = throwPlan.receiver;
    type = 'normal';
  }

  if (plan) {
    receiver = plan.receiver;
    type = plan.type;
  }

  if (!plan && receiver) {
    plan = buildPassPlan(
      state,
      p,
      receiver,
      type,
      throwing
    );
  }

  const distance = dist(p, plan?.target ?? q);

  const lofted =
    type === 'long' ||
    type === 'cross' ||
    type === 'switch';

  const power =
    plan?.power ??
    (
      lofted
        ? clamp(16 + distance * 0.27, 18, 29)
        : type === 'fast'
          ? clamp(14 + distance * 0.48, 15, 25)
          : type === 'short'
            ? clamp(8 + distance * 0.5, 8, 16)
            : clamp(10 + distance * 0.48, 10, 24)
    );

  const travel =
    (Math.max(0.1, distance - 0.95) / power) *
    (1 + distance * 0.006);

  const lift =
    plan?.lift ??
    (
      lofted
        ? clamp(4.905 * travel, 3, 12)
        : 0.28
    );

  const spin =
    plan?.spin ??
    (
      type === 'cross'
        ? p.y < 34 ? 2.2 : -2.2
        : 0
    );

  let targetX = plan?.target.x ?? q.x;
  let targetY = plan?.target.y ?? q.y;

  const pressure = spaceAt(state, p.team, p);

  const accuracy = clamp(
    p.personality.accuracy * 0.44 +
    p.skill * 0.22 +
    p.personality.vision * 0.13 +
    p.attr.intelligence * 0.11 +
    (p.experience ?? 0.65) * 0.10 -
    (1 - p.stamina) * 0.10 -
    Math.max(0, 3 - pressure) * 0.024,
    0.4,
    0.995
  );

  const errorCoefficient =
    throwing
      ? 0.065
      : type === 'short'
        ? 0.075
        : type === 'through'
          ? 0.16
          : lofted
            ? 0.20
            : 0.11;

  const error =
    (1 - accuracy) *
    distance *
    errorCoefficient;

  targetX += rnd(-error, error);
  targetY += rnd(-error, error);

  targetX = clamp(targetX, 0.9, 104.1);
  targetY = clamp(
    targetY,
    throwing ? 2 : 0.9,
    throwing ? 66 : 67.1
  );

  const startX = p.x;
  const startY = p.y;

  const offsideExempt =
    restartKind === 'throw' ||
    restartKind === 'corner' ||
    restartKind === 'goalKick';

  const limit = getOffsideLimit(state, p.team);

  const offsideIds = offsideExempt
    ? []
    : state.players
        .filter((player) => {
          if (player.team !== p.team || player === p) {
            return false;
          }

          const progress =
            p.team === 0 ? player.x : 105 - player.x;

          return progress > limit + 0.05;
        })
        .map((player) => player.id);

  clearRestart(state);
  p.controlUntil = 0;
  p.firstTouchUntil = 0;

  releaseBall(
    state,
    p,
    targetX - p.x,
    targetY - p.y,
    power,
    lift,
    spin,
    lofted ? 'long' : 'pass'
  );

  // Compensar la velocidad heredada de releaseBall.
  // El cálculo previo utiliza la velocidad final deseada.
  state.ball.vx -= p.vx * 0.17;
  state.ball.vy -= p.vy * 0.17;

  if (throwing) {
    state.ball.z = 1.65;
  }

  state.flight = {
    kind: 'pass',
    from: p,
    type,
    startX,
    startY,
    intendedReceiverId: receiver?.id,
    targetX,
    targetY,
    releasedAt: state.simTime,
    restartOrigin: restartKind,
    offsideIds,
  };

  state.reception = undefined;
  state.aiTimer = 0;

  state.passes[p.team]++;

  p.lastAction = throwing ? 'Saque de banda' : type;

  if (state.manual && state.selected === p) {
    state.moveTarget = null;
  }
}

export function passBall(
  state: MatchState,
  p: Player,
  target: Vec2 & { vx?: number; vy?: number },
  lob = false
): void {
  const passType: PassType = lob ? 'long' : dist(p, target) < 13 ? 'short' : 'normal';
  advancedPass(state, p, target, passType);
}

export function advancedShot(
  state: MatchState,
  p: Player,
  type: ShotType = 'normal',
  targetY: number | null = null
): void {
  if (!prepareAction(state, p)) return;

  const restartKind = state.setPiece?.kind;
  if (restartKind === 'throw' || restartKind === 'indirect') {
    return;
  }

  clearRestart(state);
  p.controlUntil = 0;
  p.firstTouchUntil = 0;

  p.animation = {
    type,
    start: state.simTime,
    duration: type === 'power' ? 0.35 : type === 'curve' ? 0.42 : type === 'chip' ? 0.38 : 0.26,
  };

  const goal = p.team === 0 ? 105 : 0;
  const goalkeeper = state.players.find((q) => q.team !== p.team && q.keeper)!;
  const distance = Math.hypot(goal - p.x, 34 - p.y);

  let target = targetY;
  if (target === null) {
    target = goalkeeper.y > 34 ? rnd(30.9, 33.15) : rnd(34.85, 37.1);
    if (Math.random() < 0.22) {
      target = rnd(31, 37);
    }
  }

  let power = 26;
  let spin = 0;
  let desiredHeight = 1.1;

  switch (type) {
    case 'power':
      power = rnd(30, 35);
      desiredHeight = rnd(0.5, 1.9);
      spin = rnd(-2.5, 2.5);
      state.powerShots[p.team] += 1;
      break;
    case 'placed':
      power = rnd(21.5, 25.5);
      desiredHeight = rnd(0.45, 1.55);
      spin = (target < 34 ? -1 : 1) * (p.team === 0 ? 1 : -1) * rnd(1.8, 3.2);
      if (targetY === null) {
        target = goalkeeper.y >= 34 ? rnd(30.95, 31.85) : rnd(36.15, 37.05);
      }
      break;
    case 'curve':
      power = rnd(23.5, 27.5);
      desiredHeight = rnd(0.9, 1.8);
      spin = (target < 34 ? -1 : 1) * (p.team === 0 ? 1 : -1) * rnd(7.5, 10.5);
      break;
    case 'low':
      power = rnd(24, 30);
      desiredHeight = 0.1;
      spin = rnd(-1, 1);
      break;
    case 'chip':
      power = clamp(distance * 0.63 + 4.5, 9.5, 20);
      desiredHeight = rnd(0.65, 1.4);
      spin = rnd(-0.8, 0.8);
      break;
    case 'long':
      power = rnd(28, 34);
      desiredHeight = rnd(0.6, 1.9);
      spin = rnd(-4, 4);
      break;
    default:
      power = rnd(23, 29);
      spin = rnd(-2, 2);
  }

  let pressure = 12;
  for (const defender of state.players) {
    if (defender.team === p.team || defender.keeper) continue;
    pressure = Math.min(pressure, dist(p, defender));
  }

  const bodyAngle = Math.atan2(34 - p.y, goal - p.x);
  const alignment = Math.cos(bodyAngle - p.dir);
  const running = Math.hypot(p.vx, p.vy);

  const accuracy = clamp(
    (p.personality?.accuracy ?? 0.85) * 0.65 +
      p.skill * 0.2 +
      (p.personality?.confidence ?? 0.75) * 0.15 -
      (1 - p.stamina) * 0.08 -
      Math.max(0, 3 - pressure) * 0.035 -
      (running > 2 ? (1 - alignment) * 0.045 : 0),
    0.38,
    0.995
  );

  const errorMultiplier =
    type === 'placed'
      ? 2.6
      : type === 'power'
        ? 7.1
        : type === 'long'
          ? 6.2
          : type === 'curve'
            ? 3.8
            : 4.1;

  const error = (1 - accuracy) * errorMultiplier * clamp(distance / 14, 0.55, 2.5);
  target += rnd(-error, error);

  let time = Math.hypot(goal - p.x, target - p.y) / power;
  time *= 1 + distance * 0.0048;

  let lift = (desiredHeight - 0.12 + 4.905 * time * time) / Math.max(0.1, time);
  if (type === 'low') lift = 0.28;
  if (type === 'chip') lift = clamp(lift, 3.8, 10.5);
  lift = clamp(lift, 0.2, 12);

  const direction = p.team === 0 ? 1 : -1;
  const compensation = 0.5 * direction * power * spin * 0.036 * time * time;
  const impactType: ImpactType = type === 'power' ? 'power' : 'shot';

  const quality = estimateShotXG(state, p, type);
  const assist =
    state.lastPassAssist &&
    state.lastPassAssist.team === p.team &&
    state.simTime - state.lastPassAssist.time <= 6 &&
    state.lastPassAssist.playerId !== p.id
      ? state.lastPassAssist.playerId
      : null;

  const startX = p.x;
  const startY = p.y;

  releaseBall(state, p, goal - p.x, target - p.y - compensation, power, lift, spin, impactType);
  state.flight = {
    kind: 'shot',
    from: p,
    type,
    startX,
    startY,
    quality,
    assistId: assist,
  };

  p.stats.shots += 1;
  state.shots[p.team] += 1;
  p.lastAction = type;

  emitMatchEvent(state, 'shotCreated', p, {
    shotType: type,
    quality,
    assistId: assist,
    originX: startX,
    originY: startY,
  });
}

export function shootBall(state: MatchState, p: Player, targetY?: number): void {
  advancedShot(state, p, 'normal', targetY ?? null);
}

export function dribblePlayer(state: MatchState, p: Player, type: DribbleType = 'feint'): boolean {
  if (state.setPiece || state.paused || state.finished) return false;
  if (!p || state.ball.owner !== p) return false;
  if (state.simTime < p.dribbleCooldown) return false;

  const direction = p.team === 0 ? 1 : -1;
  const opponent = state.players
    .filter((o) => o.team !== p.team)
    .sort((a, b) => dist(a, p) - dist(b, p))[0];

  let side = opponent && opponent.y > p.y ? -1 : 1;
  if (Math.random() < 0.22) side *= -1;

  let dx = 2.5;
  let dy = 2;
  let duration = 0.47;

  switch (type) {
    case 'sprint':
      dx = 5;
      dy = 0.8;
      duration = 0.62;
      break;
    case 'cut':
      dx = 0.8;
      dy = 3.7;
      duration = 0.54;
      break;
    case 'turn':
      dx = -1.7;
      dy = 2.3;
      duration = 0.51;
      break;
    case 'double':
      dx = 3.2;
      dy = 2.8;
      duration = 0.7;
      break;
    case 'feint':
      dx = 2.8;
      dy = 2.1;
      duration = 0.48;
      break;
  }

  p.animation = {
    type,
    start: state.simTime,
    duration,
  };

  if (p.y < 5) side = 1;
  if (p.y > 63) side = -1;

  p.dribbleX = clamp(p.x + dx * direction, 1, 104);
  p.dribbleY = clamp(p.y + dy * side, 1, 67);
  p.dribbleUntil = state.simTime + duration;
  p.dribbleCooldown = state.simTime + rnd(1.05, 2.1);
  p.lastAction = type;
  p.tx = p.dribbleX;
  p.ty = p.dribbleY;

  ballImpact(state, 'dribble', 6);
  state.dribbles[p.team] += 1;
  emitMatchEvent(state, 'dribbleStart', p, { variant: type });
  return true;
}
