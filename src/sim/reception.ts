import { clamp, dist, STEP } from './math';

import { weatherOf } from './atmosphere';

import {
  integrateBallMotion,
  copyMotion,
} from './ballMotion';

import type {
  MatchState,
  Player,
  ReceptionOrder,
  Vec2,
} from './types';

export function estimateArrival(
  state: MatchState,
  p: Player,
  target: Vec2
): number {
  const dx = target.x - p.x;
  const dy = target.y - p.y;

  const distance = Math.hypot(dx, dy);

  const reach = p.keeper ? 1.75 : 0.88;

  if (distance <= reach) {
    return Math.max(0, p.cool);
  }

  const nx = dx / distance;
  const ny = dy / distance;

  const weather = weatherOf(state);

  const maxSpeed =
    p.max *
    (0.84 + 0.16 * p.stamina) *
    weather.movement;

  const acceleration =
    (p.keeper ? 17 : 12) *
    (0.84 + p.attr.agility * 0.2) *
    weather.movement;

  const projectedVelocity =
    p.vx * nx + p.vy * ny;

  const initialSpeed = clamp(
    projectedVelocity,
    -maxSpeed,
    maxSpeed
  );

  const lateralVelocity = Math.abs(
    p.vx * ny - p.vy * nx
  );

  const remaining = Math.max(
    0,
    distance - reach
  );

  const accelerationTime =
    (maxSpeed - initialSpeed) /
    Math.max(0.01, acceleration);

  const accelerationDistance =
    initialSpeed * accelerationTime +
    0.5 *
    acceleration *
    accelerationTime *
    accelerationTime;

  let travelTime: number;

  if (remaining <= accelerationDistance) {
    travelTime =
      (
        -initialSpeed +
        Math.sqrt(
          initialSpeed * initialSpeed +
          2 * acceleration * remaining
        )
      ) / acceleration;
  } else {
    travelTime =
      accelerationTime +
      (remaining - accelerationDistance) /
        Math.max(0.1, maxSpeed);
  }

  const intelligence =
    p.attr.intelligence * 0.45 +
    p.attr.positioning * 0.30 +
    (p.experience ?? 0.65) * 0.25;

  const reaction =
    p.personality.reaction *
    (1 - intelligence * 0.62);

  const turnPenalty =
    lateralVelocity /
    acceleration *
    0.33;

  return Math.max(
    p.cool,
    travelTime + reaction + turnPenalty
  );
}

function canKeeperChallenge(
  p: Player,
  point: Vec2
): boolean {
  if (!p.keeper) return true;

  const relativeX =
    p.team === 0 ? point.x : 105 - point.x;

  const sweeper =
    p.customTactic?.role === 'sweeperKeeper';

  return (
    relativeX < (sweeper ? 21 : 14) &&
    Math.abs(point.y - 34) < 19
  );
}

function isManualMovement(
  state: MatchState,
  p: Player
): boolean {
  return Boolean(
    state.manual &&
    p.team === 0 &&
    state.selected === p &&
    state.moveTarget
  );
}

export function calculateReceptionOrders(
  state: MatchState
): [
  ReceptionOrder | null,
  ReceptionOrder | null
] {
  const orders: [
    ReceptionOrder | null,
    ReceptionOrder | null
  ] = [null, null];

  if (
    state.ball.owner ||
    state.setPiece ||
    state.finished
  ) {
    return orders;
  }

  const ball = copyMotion(state.ball);

  const weather = weatherOf(state);

  const flight = state.flight;

  const previous =
    state.reception?.orders ?? [null, null];

  const candidates = state.players.filter((p) => {
    if (isManualMovement(state, p)) return false;

    if (
      flight?.kind === 'pass' &&
      flight.offsideIds?.includes(p.id)
    ) {
      return false;
    }

    return true;
  });

  const bestScores: [number, number] = [
    Infinity,
    Infinity,
  ];

  let intendedBestPoint: { x: number; y: number; time: number; playerTime: number; dist: number } | null = null;
  const intendedPlayer =
    flight?.kind === 'pass'
      ? candidates.find((p) => p.id === flight.intendedReceiverId && p.team === flight.from.team) ?? null
      : null;

  const horizon = 3.8;
  const maxSteps = Math.ceil(horizon / STEP);

  for (let i = 0; i <= maxSteps; i++) {
    const time = i * STEP;

    if (i > 0) {
      integrateBallMotion(
        ball,
        STEP,
        state.simTime + time,
        weather
      );
    }

    if (
      ball.x < 0 ||
      ball.x > 105 ||
      ball.y < 0 ||
      ball.y > 68
    ) {
      break;
    }

    // Evaluar contactos cada 1/30 s.
    if (i % 4 !== 0) continue;

    if (time < state.ball.lock) continue;

    if (
      orders[0] &&
      orders[1] &&
      time > Math.max(
        orders[0].arrivalTime,
        orders[1].arrivalTime
      ) + 0.16
    ) {
      break;
    }

    for (const p of candidates) {
      if (time < p.cool) continue;

      if (
        flight?.kind === 'pass' &&
        flight.from.id === p.id &&
        state.ball.last === p &&
        Math.hypot(ball.vx, ball.vy) > 2 &&
        state.simTime + time -
          (flight.releasedAt ?? state.simTime) < 0.5
      ) {
        continue;
      }

      if (ball.z > (p.keeper ? 2.45 : 1.25)) {
        continue;
      }

      if (!canKeeperChallenge(p, ball)) continue;

      const distance = dist(p, ball);

      const intended =
        flight?.intendedReceiverId === p.id;

      if (intended && !intendedBestPoint) {
        intendedBestPoint = {
          x: ball.x,
          y: ball.y,
          time,
          playerTime: estimateArrival(state, p, ball),
          dist: distance,
        };
      } else if (intended && intendedBestPoint) {
        const pt = estimateArrival(state, p, ball);
        const curGap = Math.max(0, pt - time) + distance * 0.04;
        const bestGap = Math.max(0, intendedBestPoint.playerTime - intendedBestPoint.time) + intendedBestPoint.dist * 0.04;
        if (curGap < bestGap) {
          intendedBestPoint = {
            x: ball.x,
            y: ball.y,
            time,
            playerTime: pt,
            dist: distance,
          };
        }
      }

      if (distance > p.max * time + (intended ? 4.2 : 2.1)) {
        continue;
      }

      const playerTime = estimateArrival(
        state,
        p,
        ball
      );

      const tolerance = intended ? 0.24 : 0.04;

      if (playerTime > time + tolerance) {
        continue;
      }

      const alreadyMoving =
        previous[p.team]?.playerId === p.id;

      const intendedBonus = intended ? 0.26 : 0;

      const stabilityBonus =
        alreadyMoving ? 0.045 : 0;

      const score =
        time +
        Math.max(0, playerTime - time) * 1.8 -
        intendedBonus -
        stabilityBonus;

      if (score >= bestScores[p.team]) {
        continue;
      }

      bestScores[p.team] = score;

      const mode: ReceptionOrder['mode'] =
        flight?.kind === 'pass'
          ? flight.from.team === p.team
            ? 'receive'
            : 'intercept'
          : 'recover';

      orders[p.team] = {
        playerId: p.id,
        team: p.team,

        x: ball.x,
        y: ball.y,

        arrivalTime: time,
        playerTime,

        mode,
      };
    }
  }

  // Si hay un pase dirigido y ningún compañero llegó antes sin frenar,
  // obligar al destinatario a frenar y volver al punto más cercano de la trayectoria.
  if (
    flight?.kind === 'pass' &&
    intendedPlayer &&
    !orders[flight.from.team] &&
    intendedBestPoint
  ) {
    orders[flight.from.team] = {
      playerId: intendedPlayer.id,
      team: flight.from.team,
      x: clamp(intendedBestPoint.x, 0.5, 104.5),
      y: clamp(intendedBestPoint.y, 0.5, 67.5),
      arrivalTime: intendedBestPoint.time,
      playerTime: intendedBestPoint.playerTime,
      mode: 'receive',
    };
  }

  // Balón suelto sin receptor alcanzable
  // dentro del horizonte de predicción.
  for (const team of [0, 1] as const) {
    if (orders[team]) continue;

    const point = {
      x: clamp(ball.x, 0.5, 104.5),
      y: clamp(ball.y, 0.5, 67.5),
    };

    let best: Player | null = null;
    let bestTime = Infinity;

    for (const p of candidates) {
      if (p.team !== team) continue;

      if (!canKeeperChallenge(p, point)) continue;

      if (
        flight?.kind === 'pass' &&
        flight.from.id === p.id &&
        state.ball.last === p &&
        state.simTime -
          (flight.releasedAt ?? state.simTime) < 0.5
      ) {
        continue;
      }

      const arrival = estimateArrival(
        state,
        p,
        point
      );

      if (arrival < bestTime) {
        bestTime = arrival;
        best = p;
      }
    }

    if (best) {
      orders[team] = {
        playerId: best.id,
        team,

        x: point.x,
        y: point.y,

        arrivalTime: bestTime,
        playerTime: bestTime,

        mode: 'recover',
      };
    }
  }

  return orders;
}

export function updateReception(
  state: MatchState
): void {
  if (
    state.ball.owner ||
    state.setPiece ||
    state.finished
  ) {
    if (state.reception) {
      for (const p of state.players) {
        if (p.receiving) {
          p.receiving = false;
          p.nextDecision = 0;
        }
      }

      state.reception = undefined;
    }

    return;
  }

  if (
    state.reception &&
    state.simTime < state.reception.nextUpdate
  ) {
    return;
  }

  const orders = calculateReceptionOrders(state);

  for (const p of state.players) {
    const receiving =
      orders[p.team]?.playerId === p.id;

    if (p.receiving && !receiving) {
      p.nextDecision = 0;
    }

    p.receiving = receiving;
  }

  state.reception = {
    nextUpdate: state.simTime + 0.05,
    orders,
    previousReceiver:
      state.flight?.intendedReceiverId,
  };
}

export function receptionTarget(
  state: MatchState,
  p: Player
): Vec2 | null {
  if (
    state.ball.owner ||
    state.setPiece ||
    isManualMovement(state, p)
  ) {
    return null;
  }

  const order =
    state.reception?.orders[p.team];

  if (!order || order.playerId !== p.id) {
    return null;
  }

  // No sobreescribir la respuesta específica
  // del portero ante un disparo.
  if (
    p.keeper &&
    state.flight?.kind === 'shot'
  ) {
    return null;
  }

  return {
    x: clamp(order.x, 0.25, 104.75),
    y: clamp(order.y, 0.25, 67.75),
  };
}
