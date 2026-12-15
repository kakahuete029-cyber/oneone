import { clamp, dist, STEP } from './math';

import { weatherOf } from './atmosphere';

import { integrateBallMotion } from './ballMotion';

import { estimateArrival } from './reception';

import type {
  MatchState,
  PassType,
  Player,
  Vec2,
} from './types';

export interface PassPlan {
  receiver: Player;

  target: Vec2;

  type: PassType;

  power: number;
  lift: number;
  spin: number;

  travelTime: number;

  interceptionMargin: number;

  receiverSpace: number;

  score: number;
}

export function spaceAt(
  state: MatchState,
  team: 0 | 1,
  point: Vec2
): number {
  let space = 18;

  for (const rival of state.players) {
    if (rival.team === team) continue;

    space = Math.min(
      space,
      dist(rival, point)
    );
  }

  return space;
}

export function getOffsideLimit(
  state: MatchState,
  team: 0 | 1
): number {
  const relative = (x: number) =>
    team === 0 ? x : 105 - x;

  let first = -Infinity;
  let second = -Infinity;

  for (const p of state.players) {
    if (p.team === team) continue;

    const x = relative(p.x);

    if (x > first) {
      second = first;
      first = x;
    } else if (x > second) {
      second = x;
    }
  }

  return Math.max(
    52.5,
    relative(state.ball.x),
    second
  );
}

export function buildPassPlan(
  state: MatchState,
  passer: Player,
  receiver: Player,
  type: PassType,
  throwing = false
): PassPlan {
  const dir = passer.team === 0 ? 1 : -1;

  const initialDistance = dist(
    passer,
    receiver
  );

  const velocity = Math.hypot(
    receiver.vx,
    receiver.vy
  );

  const isLofted =
    type === 'long' ||
    type === 'cross' ||
    type === 'switch';

  const computePower = (d: number) => {
    if (throwing) {
      return clamp(6.5 + d * 0.4, 7.5, 16);
    }
    if (isLofted) {
      return clamp(16 + d * 0.27, 18, 29);
    }
    if (type === 'through') {
      return clamp(12 + d * 0.46, 14, 26);
    }
    if (type === 'fast') {
      return clamp(13 + d * 0.49, 14, 26);
    }
    if (type === 'short') {
      return clamp(7.8 + d * 0.53, 8, 19);
    }
    return clamp(10 + d * 0.48, 10, 24);
  };

  let power = computePower(initialDistance);

  let travelTime =
    (initialDistance / power) * (isLofted ? 1.08 : 1.24);

  let targetX = receiver.x;
  let targetY = receiver.y;

  const computeTargetForTime = (flightDuration: number) => {
    const through = type === 'through';

    const leadFactor = throwing
      ? 0.52
      : through
        ? 1.0
        : type === 'short'
          ? 0.85
          : isLofted
            ? 0.88
            : 0.9;

    const predictionTime = clamp(
      flightDuration * leadFactor,
      0,
      through ? 1.75 : isLofted ? 1.65 : 1.45
    );

    let leadX = receiver.vx * predictionTime;
    let leadY = receiver.vy * predictionTime;

    if (velocity < 1.2 && !through) {
      leadX *= 0.25;
      leadY *= 0.25;
    }

    // Evitar retrasar el punto de recepción por detrás de un compañero adelantado.
    if ((receiver.x - passer.x) * dir > 1.5 && leadX * dir < -0.4) {
      leadX = -dir * 0.4;
    }

    if (through) {
      const forwardVelocity = Math.max(0, receiver.vx * dir);

      const runBonus = clamp(
        forwardVelocity * flightDuration * 0.22 +
          (receiver.runUntil > state.simTime ? 1 : 0),
        0,
        3.5
      );

      leadX += dir * runBonus;
    }

    // Nunca anticipar una carrera hacia fuera.
    if (
      (receiver.y < 7 && leadY < 0) ||
      (receiver.y > 61 && leadY > 0)
    ) {
      leadY *= 0.12;
    }

    return {
      x: clamp(receiver.x + leadX, 1.2, 103.8),
      y: clamp(
        receiver.y + leadY,
        throwing ? 2.4 : 1.4,
        throwing ? 65.6 : 66.6
      ),
    };
  };

  for (let iteration = 0; iteration < 3; iteration++) {
    const next = computeTargetForTime(travelTime);
    targetX = next.x;
    targetY = next.y;

    const distance = Math.hypot(
      targetX - passer.x,
      targetY - passer.y
    );

    power = computePower(distance);

    const dragFactor = isLofted
      ? 1 + clamp(distance * 0.008, 0.02, 0.16)
      : 1 + clamp(distance * 0.017, 0.04, 0.36);

    travelTime =
      (Math.max(0.1, distance - 0.95) / power) * dragFactor;
  }

  const weather = weatherOf(state);
  const opponents = state.players.filter(
    (p) => p.team !== passer.team
  );

  const evaluateTrajectory = (destX: number, destY: number, estTravel: number) => {
    const d = Math.hypot(destX - passer.x, destY - passer.y);
    const dx = destX - passer.x;
    const dy = destY - passer.y;
    const length = Math.max(0.01, d);

    let l = type === 'fast' ? 0.16 : 0.28;
    let s = 0;

    if (isLofted) {
      l = clamp(
        4.905 * estTravel + 0.45 / Math.max(0.2, estTravel),
        3,
        12
      );
    }

    if (type === 'cross') {
      s = passer.y < 34 ? 2.2 : -2.2;
    }

    if (throwing) {
      const releaseHeight = 1.65;
      const receptionHeight = 0.65;

      l = clamp(
        (receptionHeight - releaseHeight + 4.905 * estTravel * estTravel) /
          Math.max(0.1, estTravel),
        0.25,
        7
      );

      s = 0;
    }

    const ball = {
      x: passer.x + (dx / length) * 0.95,
      y: passer.y + (dy / length) * 0.95,
      z: throwing ? 1.65 : 0.12,
      vx: (dx / length) * power,
      vy: (dy / length) * power,
      vz: l,
      spin: s,
    };

    const dest = { x: destX, y: destY };
    let minMargin = 4;
    let closest = Infinity;
    let actual = estTravel;
    let arrivalZ = Infinity;

    const duration = Math.min(4.5, estTravel * 1.75 + 0.6);
    const maxSteps = Math.ceil(duration / STEP);

    for (let i = 1; i <= maxSteps; i++) {
      const t = i * STEP;

      integrateBallMotion(ball, STEP, state.simTime + t, weather);

      const remaining = dist(ball, dest);

      if (remaining < closest) {
        closest = remaining;
        actual = t;
        arrivalZ = ball.z;
      }

      if (ball.x < 0 || ball.x > 105 || ball.y < 0 || ball.y > 68) {
        break;
      }

      if (t > actual + 0.12 && remaining > closest + 0.5) {
        break;
      }

      if (i % 8 !== 0 || t < 0.07) continue;

      for (const rival of opponents) {
        if (ball.z > (rival.keeper ? 2.45 : 1.25)) {
          continue;
        }

        const rd = dist(rival, ball);
        if (rd > rival.max * t + 3) {
          continue;
        }

        const rivalTime = estimateArrival(state, rival, ball);
        minMargin = Math.min(minMargin, rivalTime - t);
      }
    }

    return {
      lift: l,
      spin: s,
      minimumMargin: minMargin,
      closestTarget: closest,
      actualTravel: actual,
      arrivalHeight: arrivalZ,
      distance: d,
    };
  };

  let sim = evaluateTrajectory(targetX, targetY, travelTime);

  // Refinar una vez usando el tiempo físico real integrado para que el balón no quede atrás.
  if (
    velocity >= 1.2 &&
    !throwing &&
    Math.abs(sim.actualTravel - travelTime) > 0.08
  ) {
    const refined = computeTargetForTime(sim.actualTravel);
    targetX = refined.x;
    targetY = refined.y;
    const refinedDist = Math.hypot(targetX - passer.x, targetY - passer.y);
    power = computePower(refinedDist);
    const refinedDrag = isLofted
      ? 1 + clamp(refinedDist * 0.008, 0.02, 0.16)
      : 1 + clamp(refinedDist * 0.017, 0.04, 0.36);
    travelTime = (Math.max(0.1, refinedDist - 0.95) / power) * refinedDrag;
    sim = evaluateTrajectory(targetX, targetY, travelTime);
  }

  const target = {
    x: targetX,
    y: targetY,
  };

  const distance = sim.distance;
  const lift = sim.lift;
  const spin = sim.spin;
  const minimumMargin = sim.minimumMargin;
  const closestTarget = sim.closestTarget;
  const actualTravel = sim.actualTravel;
  const arrivalHeight = sim.arrivalHeight;

  const receiverArrival = estimateArrival(
    state,
    receiver,
    target
  );

  const receiverSpace = spaceAt(
    state,
    passer.team,
    target
  );

  const progress =
    (target.x - passer.x) * dir;

  const attackingZone =
    passer.team === 0 ? passer.x : 105 - passer.x;

  const passerPressure = spaceAt(
    state,
    passer.team,
    passer
  );

  const config =
    state.configurations[passer.team];

  const intelligence =
    passer.attr.intelligence * 0.35 +
    passer.personality.vision * 0.4 +
    (passer.experience ?? 0.65) * 0.25;

  const riskPreference =
    passer.customTactic?.passingRisk ?? 0.5;

  const progressWeight =
    config.passing === 'direct'
      ? 1.12
      : config.passing === 'short'
        ? 0.78
        : 0.96;

  const backwardSlope =
    config.passing === 'short' ? 1.05 : 1.32;

  const progressionScore =
    progress >= 0
      ? Math.min(progress, 32) * progressWeight
      : progress * backwardSlope;

  const roleBonus =
    receiver.customTactic?.role === 'playmaker'
      ? 2.5
      : receiver.customTactic?.role === 'targetMan' &&
          isLofted
        ? 3
        : 0;

  let score =
    8 +
    progressionScore +
    Math.min(receiverSpace, 7.2) * 0.88 +
    clamp(minimumMargin, -1, 1) * 6.5 +
    roleBonus;

  if (progress > 2.5 && minimumMargin > -0.05 && receiverSpace > 2.1) {
    score += 3.4;
  }

  if (progress < -1.5) {
    let backPenalty = passer.line >= 3 || attackingZone > 56 ? 8 : 4.8;
    if (attackingZone < 34 && passerPressure < 2.6) {
      backPenalty *= 0.4;
    }
    score -= backPenalty;
  }

  score -= distance *
    (config.passing === 'short' ? 0.34 : 0.18);

  score -= Math.max(
    0,
    receiverArrival - actualTravel
  ) * 18;

  score -= Math.max(
    0,
    closestTarget - 0.65
  ) * 4;

  score -= Math.max(
    0,
    arrivalHeight - 1.2
  ) * 8;

  if (minimumMargin < 0) {
    score -=
      13 +
      Math.min(1.5, -minimumMargin) *
      (17 - riskPreference * 5);
  }

  if (receiverSpace < 1.8) {
    score -= 12;
  }

  if (type === 'through') {
    score +=
      receiver.vx * dir > 2.5 ? 3 : -5;
  }

  if (type === 'short' && distance < 14) {
    score += 2;
  }

  if (throwing) {
    score -= distance * 0.42;

    if (receiverSpace > 3.5) {
      score += 5;
    }
  }

  if (
    state.lastPassAssist?.playerId === receiver.id &&
    state.simTime -
      state.lastPassAssist.time < 1.2
  ) {
    score -= 4;
  }

  if (
    receiver.y < 2.5 ||
    receiver.y > 65.5
  ) {
    score -= 4;
  }

  // Menor lectura del juego implica peor valoración,
  // no modificaciones artificiales de la física.
  score -= Math.max(
    0,
    distance - 18
  ) * (1 - intelligence) * 0.27;

  return {
    receiver,
    target,
    type,
    power,
    lift,
    spin,

    travelTime: actualTravel,

    interceptionMargin: minimumMargin,

    receiverSpace,

    score,
  };
}

export function selectBestPass(
  state: MatchState,
  passer: Player
): PassPlan | null {
  const limit = getOffsideLimit(
    state,
    passer.team
  );

  const dir = passer.team === 0 ? 1 : -1;

  const config =
    state.configurations[passer.team];

  const pressure = spaceAt(
    state,
    passer.team,
    passer
  );

  const attackingZone =
    passer.team === 0 ? passer.x : 105 - passer.x;

  let best: PassPlan | null = null;

  for (const receiver of state.players) {
    if (
      receiver === passer ||
      receiver.team !== passer.team
    ) {
      continue;
    }

    const distance = dist(passer, receiver);

    if (distance < 3 || distance > 58) {
      continue;
    }

    if (receiver.keeper && (pressure > 3.1 || attackingZone > 48)) {
      continue;
    }

    const receiverX =
      passer.team === 0
        ? receiver.x
        : 105 - receiver.x;

    if (receiverX > limit + 0.05) {
      continue;
    }

    const progress =
      (receiver.x - passer.x) * dir;

    const options: PassType[] = [];

    if (distance < 13) {
      options.push('short');
    } else if (distance < 30) {
      options.push('normal');
    } else {
      options.push('long');
    }

    if (
      distance > 9 &&
      distance < 29 &&
      pressure < 4
    ) {
      options.push('fast');
    }

    if (
      progress > 5 &&
      distance < 34 &&
      receiver.vx * dir > (receiver.line >= 2 ? 0.9 : 2) &&
      !receiver.keeper
    ) {
      options.push('through');
    }

    if (
      Math.abs(receiver.y - passer.y) > 29 &&
      passer.personality.vision > 0.76
    ) {
      options.push('switch');
    }

    for (const type of options) {
      const plan = buildPassPlan(
        state,
        passer,
        receiver,
        type
      );

      if (
        config.passing === 'short' &&
        distance > 25 &&
        progress < 8
      ) {
        plan.score -= 5;
      }

      if (
        config.passing === 'direct' &&
        progress > 12
      ) {
        plan.score += 4.5;
      }

      if (
        config.wings &&
        progress > 0 &&
        (receiver.y < 16 || receiver.y > 52)
      ) {
        plan.score += 2.5;
      }

      if (
        config.style === 'possession' &&
        plan.interceptionMargin > 0.12 &&
        distance < 19 &&
        progress >= -1.5
      ) {
        plan.score += 3;
      }

      if (
        receiver.keeper &&
        pressure > 2.0
      ) {
        plan.score -= 10;
      }

      if (
        !best ||
        plan.score > best.score
      ) {
        best = plan;
      }
    }
  }

  return best;
}

export function selectThrowReceiver(
  state: MatchState,
  taker: Player,
  requested?: Vec2
): PassPlan | null {
  let best: PassPlan | null = null;

  for (const receiver of state.players) {
    if (
      receiver === taker ||
      receiver.team !== taker.team ||
      receiver.keeper
    ) {
      continue;
    }

    const distance = dist(taker, receiver);

    if (distance < 3 || distance > 22) {
      continue;
    }

    const inward =
      taker.y < 34
        ? receiver.y - taker.y
        : taker.y - receiver.y;

    if (inward < 1.5) continue;

    const plan = buildPassPlan(
      state,
      taker,
      receiver,
      'normal',
      true
    );

    if (requested) {
      plan.score -=
        dist(requested, receiver) * 1.8;
    }

    if (
      plan.interceptionMargin < -0.2
    ) {
      plan.score -= 12;
    }

    if (!best || plan.score > best.score) {
      best = plan;
    }
  }

  return best;
}
