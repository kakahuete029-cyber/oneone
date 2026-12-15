import { advancedPass, advancedShot, dribblePlayer, emitMatchEvent } from './actions';
import { clamp, dist, laneDanger, rnd } from './math';
import { buildPassPlan, getOffsideLimit, selectBestPass } from './passing';
import type { PassPlan } from './passing';
import { tacticalRoleTarget } from './tacticalRoles';
import type { DribbleType, MatchState, Player, ShotType, Vec2 } from './types';

export function nearestEnemy(state: MatchState, p: Player): { player: Player | null; distance: number } {
  let nearest: Player | null = null;
  let distance = Infinity;
  for (const q of state.players) {
    if (q.team === p.team) continue;
    const d = dist(q, p);
    if (d < distance) {
      distance = d;
      nearest = q;
    }
  }
  return { player: nearest, distance };
}

export function freeSpace(state: MatchState, p: Player): number {
  let result = 20;
  for (const q of state.players) {
    if (q.team !== p.team) {
      result = Math.min(result, dist(q, p));
    }
  }
  return result;
}

export function offsideLine(state: MatchState, team: 0 | 1): number {
  return getOffsideLimit(state, team);
}

function forwardSpace(state: MatchState, p: Player): number {
  const dir = p.team === 0 ? 1 : -1;
  let available = Math.min(15, p.team === 0 ? 105 - p.x : p.x);

  for (const rival of state.players) {
    if (rival.team === p.team || rival.keeper) continue;
    const forward = (rival.x - p.x) * dir;
    if (forward <= 0 || forward > 15) continue;
    const futureY = rival.y + rival.vy * 0.22;
    if (Math.abs(futureY - p.y) < 3.6) {
      available = Math.min(available, forward);
    }
  }
  return available;
}

function shootingLane(state: MatchState, p: Player) {
  const goalX = p.team === 0 ? 105 : 0;
  const keeper = state.players.find((q) => q.team !== p.team && q.keeper);

  let bestValue = -Infinity;
  let bestY = 34;
  let bestObstruction = Infinity;

  for (const y of [31.05, 31.9, 33.1, 34.9, 36.1, 36.95]) {
    const dx = goalX - p.x;
    const dy = y - p.y;
    const length = dx * dx + dy * dy || 1;
    let obstruction = 0;

    for (const q of state.players) {
      if (q.team === p.team || q.keeper) continue;
      const u = ((q.x - p.x) * dx + (q.y - p.y) * dy) / length;
      if (u <= 0 || u >= 1) continue;

      const predictedTime = (Math.sqrt(length) * u) / 26;
      const futureX = q.x + q.vx * Math.min(0.24, predictedTime);
      const futureY = q.y + q.vy * Math.min(0.24, predictedTime);
      const separation = Math.hypot(futureX - (p.x + dx * u), futureY - (p.y + dy * u));

      if (separation < 1.55) {
        obstruction += (1.55 - separation) * 5.6;
      }
    }

    const goalkeeperDistance = keeper ? Math.abs(keeper.y - y) : 5;
    const value = goalkeeperDistance * 1.3 - obstruction - Math.abs(y - 34) * 0.09;

    if (value > bestValue) {
      bestValue = value;
      bestY = y;
      bestObstruction = obstruction;
    }
  }

  return {
    y: bestY,
    obstruction: bestObstruction,
    keeper,
  };
}

function distributeKeeper(state: MatchState, p: Player): void {
  const pressure = nearestEnemy(state, p).distance;
  const cfg = state.configurations[p.team];
  const teammates = state.players.filter((q) => q.team === p.team && !q.keeper);
  const dir = p.team === 0 ? 1 : -1;

  const shortOptions = teammates
    .filter(
      (q) =>
        dist(p, q) > 7 &&
        dist(p, q) < 29 &&
        freeSpace(state, q) > 4.5 &&
        laneDanger(p, q, state.players) < 3
    )
    .sort((a, b) => {
      const valueA = freeSpace(state, a) - dist(p, a) * 0.13;
      const valueB = freeSpace(state, b) - dist(p, b) * 0.13;
      return valueB - valueA;
    });

  if (pressure > 5.5 && cfg.build && shortOptions.length && state.ball.held > 0.55) {
    advancedPass(state, p, shortOptions[0], 'normal');
    return;
  }

  if (pressure < 5.5 || !cfg.build || state.ball.held > 1.55) {
    const longOptions = teammates
      .filter((q) => (q.x - p.x) * dir > 18 && dist(p, q) < 58)
      .sort((a, b) => {
        const valueA = (a.x - p.x) * dir * 0.44 + freeSpace(state, a) * 1.35;
        const valueB = (b.x - p.x) * dir * 0.44 + freeSpace(state, b) * 1.35;
        return valueB - valueA;
      });

    const target = longOptions[0] ?? {
      x: clamp(p.x + dir * 43, 3, 102),
      y: p.y < 34 ? 18 : 50,
    };

    advancedPass(state, p, target, 'long');
  }
}

export function choosePassTarget(
  state: MatchState,
  p: Player
): {
  target: Player | null;
  value: number;
  plan: PassPlan | null;
} {
  const plan = selectBestPass(state, p);

  if (!plan) {
    return {
      target: null,
      value: -Infinity,
      plan: null,
    };
  }

  const dir = p.team === 0 ? 1 : -1;
  const pressure = nearestEnemy(state, p).distance;
  const available = forwardSpace(state, p);
  const progress = (plan.target.x - p.x) * dir;

  let value = plan.score;

  if (available > 7 && pressure > 3.5) {
    if (progress < -2) {
      value -= 24;
    } else if (progress < 2.5) {
      value -= 11;
    }
  } else if (pressure > 2.2) {
    if (progress < -2) {
      value -= p.line >= 3 ? 16 : 11;
    } else if (progress < 0 && p.line >= 3) {
      value -= 5;
    }
  }

  if (plan.interceptionMargin < -0.15 && pressure > 2) {
    value -= 12;
  }

  return {
    target: plan.receiver,
    value,
    plan,
  };
}

export function tryFirstTouchAction(state: MatchState, p: Player): boolean {
  if (!p || p.keeper || state.ball.owner !== p || state.setPiece || state.finished || state.celebration) {
    return false;
  }
  if (state.manual && p.team === 0) return false;
  if (state.simTime > (p.firstTouchUntil ?? -1)) return false;

  const cfg = state.configurations[p.team];
  const personality = p.personality;
  const dir = p.team === 0 ? 1 : -1;
  const goalX = p.team === 0 ? 105 : 0;
  const goalDistance = Math.hypot(goalX - p.x, 34 - p.y);
  const lateral = Math.abs(p.y - 34);
  const pressure = nearestEnemy(state, p).distance;
  const openSpace = forwardSpace(state, p);
  const attackingProgress = p.team === 0 ? p.x : 105 - p.x;
  const lane = shootingLane(state, p);
  const keeperAdvance = lane.keeper ? Math.abs(lane.keeper.x - goalX) : 10;

  // 1) Tiro al primer toque si llega en posición clara o bajo presión en zona de remate
  const firstTouchShotReady =
    goalDistance < 25 &&
    lateral < 16 &&
    lane.obstruction < 2.6 &&
    (goalDistance < 16.5 ||
      (goalDistance < 22 && pressure < 3.8 && lane.obstruction < 1.9) ||
      (goalDistance < 24 && lane.obstruction < 1.2 && personality.accuracy + p.skill > 1.55));

  if (firstTouchShotReady) {
    let type: ShotType = 'normal';
    if (keeperAdvance > 5.3 && goalDistance > 10 && goalDistance < 24) {
      type = 'chip';
    } else if (goalDistance < 8.5) {
      type = 'low';
    } else if (lateral > 7.5) {
      type = 'curve';
    } else if (pressure < 3.0) {
      type = 'power';
    } else if (personality.accuracy > 0.8) {
      type = 'placed';
    }
    p.firstTouchUntil = 0;
    p.controlUntil = 0;
    advancedShot(state, p, type, lane.y);
    p.lastAction = 'Tiro al primer toque';
    return true;
  }

  // 2) Centro al primer toque desde banda si hay compañeros cargando el área
  if (
    attackingProgress > 68 &&
    lateral > 15.5 &&
    cfg.wings &&
    cfg.crosses > 12
  ) {
    const receivers = state.players
      .filter(
        (q) =>
          q.team === p.team &&
          q !== p &&
          !q.keeper &&
          (p.team === 0 ? q.x : 105 - q.x) > 74 &&
          Math.abs(q.y - 34) < 17
      )
      .sort((a, b) => {
        const valueA = freeSpace(state, a) + a.skill * 4 - Math.hypot(goalX - a.x, 34 - a.y) * 0.25;
        const valueB = freeSpace(state, b) + b.skill * 4 - Math.hypot(goalX - b.x, 34 - b.y) * 0.25;
        return valueB - valueA;
      });

    const limit = getOffsideLimit(state, p.team);
    let bestCross: PassPlan | null = null;
    for (const receiver of receivers) {
      const progress = p.team === 0 ? receiver.x : 105 - receiver.x;
      if (progress > limit + 0.05) continue;
      const cross = buildPassPlan(state, p, receiver, 'cross');
      if (!bestCross || cross.score > bestCross.score) {
        bestCross = cross;
      }
    }

    if (bestCross && bestCross.score > 2 && bestCross.interceptionMargin > -0.25) {
      p.firstTouchUntil = 0;
      p.controlUntil = 0;
      advancedPass(state, p, bestCross.receiver, 'cross', bestCross);
      p.lastAction = 'Centro al primer toque';
      return true;
    }
  }

  // 3) Pase al primer toque (pared, descarga o pase vertical rápido cuando conviene)
  const pass = choosePassTarget(state, p);
  const target = pass.target;
  if (target && pass.plan) {
    const targetProgress = (target.x - p.x) * dir;
    const pressuredOneTouch =
      pressure < 3.6 &&
      pass.plan.interceptionMargin > 0.05 &&
      pass.plan.receiverSpace > 2.2 &&
      pass.value > 3.5;

    const progressiveOneTouch =
      targetProgress > 5.5 &&
      pass.plan.interceptionMargin > 0.11 &&
      pass.plan.receiverSpace > 2.9 &&
      pass.value > 7.5;

    const wallLayoff =
      openSpace < 4.5 &&
      targetProgress > -2 &&
      pass.plan.interceptionMargin > 0.1 &&
      pass.value > 6;

    if (pressuredOneTouch || progressiveOneTouch || wallLayoff) {
      p.firstTouchUntil = 0;
      p.controlUntil = 0;
      const oneTouchType = pass.plan.type === 'normal' ? 'fast' : pass.plan.type;
      advancedPass(state, p, target, oneTouchType, pass.plan);
      p.lastAction = 'Pase al primer toque';
      return true;
    }
  }

  p.firstTouchUntil = 0;
  return false;
}

export function decidePlayerAction(state: MatchState, p: Player): void {
  if (!p || state.ball.owner !== p || state.setPiece || state.finished || state.celebration) return;
  if (state.manual && p.team === 0 && !p.keeper) return;
  if (state.simTime <= (p.firstTouchUntil ?? -1) && tryFirstTouchAction(state, p)) {
    return;
  }
  if (state.ball.held < 0.13 || state.simTime < p.actionTime || state.simTime < p.dribbleUntil) return;

  const cfg = state.configurations[p.team];
  const personality = p.personality;
  const tempo = clamp(cfg.tempo / 60, 0.7, 1.45);
  p.actionTime = state.simTime + (personality.reaction + rnd(0.055, 0.14)) / tempo;

  if (p.keeper) {
    distributeKeeper(state, p);
    return;
  }

  const dir = p.team === 0 ? 1 : -1;
  const goalX = p.team === 0 ? 105 : 0;
  const goalDistance = Math.hypot(goalX - p.x, 34 - p.y);
  const lateral = Math.abs(p.y - 34);
  const pressure = nearestEnemy(state, p).distance;
  const openSpace = forwardSpace(state, p);
  const pass = choosePassTarget(state, p);
  const target = pass.target;
  const lane = shootingLane(state, p);
  const keeperAdvance = lane.keeper ? Math.abs(lane.keeper.x - goalX) : 10;
  const attackingProgress = p.team === 0 ? p.x : 105 - p.x;

  const shootingAbility =
    personality.accuracy * 0.45 + personality.confidence * 0.32 + p.skill * 0.23;

  const attackingDuty =
    p.customTactic?.duty === 'attack' || (p.line === 2 && p.instructions.run);

  let shotValue =
    27 -
    goalDistance * 0.77 -
    lateral * 0.38 -
    lane.obstruction * 1.4 +
    shootingAbility * 6 +
    cfg.mentality * 1.5 +
    (attackingDuty ? 2.4 : 0);

  if (goalDistance < 18) shotValue += 3.5;
  if (goalDistance < 12) shotValue += 7;
  if (keeperAdvance > 5 && goalDistance < 25) shotValue += 4.5;
  if (pressure < 1.7) shotValue -= 3;

  let carryValue =
    Math.min(openSpace, 12) * 0.94 +
    personality.dribbling * 4.5 +
    p.stamina * 2 +
    (attackingDuty ? 1.8 : 0);
  if (pressure < 2.3) carryValue -= 5;
  if (goalDistance < 15) carryValue -= 4.5;

  const passingPreference =
    p.passPreference * 0.7 +
    (p.customTactic?.passingRisk ?? 0.5) * 0.3;

  const passValue =
    pass.value * 0.58 +
    passingPreference * 2.2 +
    (cfg.possession - 50) * 0.055 +
    (cfg.style === 'possession' ? 2.5 : 0) +
    Math.max(0, 4 - pressure) * 1.8;

  const clearShot = goalDistance < 31 && lateral < 18 && lane.obstruction < 3.8;

  if (
    clearShot &&
    (goalDistance < 11 ||
      shotValue > Math.max(carryValue, passValue) ||
      (goalDistance < 21 && pressure > 2.8 && lane.obstruction < 0.8 && state.ball.held > 0.38))
  ) {
    let type: ShotType = 'normal';
    if (keeperAdvance > 5.3 && goalDistance > 10 && goalDistance < 25) {
      type = 'chip';
    } else if (goalDistance > 24) {
      type = 'long';
    } else if (lateral > 7) {
      type = 'curve';
    } else if (goalDistance < 8) {
      type = 'low';
    } else if (pressure < 2.8) {
      type = 'power';
    } else if (personality.accuracy > 0.81) {
      type = 'placed';
    }

    advancedShot(state, p, type, lane.y);
    return;
  }

  if (openSpace > 8 && pressure > 3.7 && goalDistance > 15) {
    const targetProgress = target ? (target.x - p.x) * dir : -Infinity;
    const exceptionalPass = Boolean(
      target &&
      pass.plan &&
      targetProgress > 10 &&
      pass.plan.receiverSpace > 3.8 &&
      pass.plan.interceptionMargin > 0.12 &&
      passValue > carryValue - 1
    );

    if (!exceptionalPass) {
      p.lastAction = 'Conducción';
      return;
    }
  }

  if (
    attackingProgress > 76 &&
    lateral > 18 &&
    cfg.wings &&
    cfg.crosses > 10 &&
    (pressure < 4 || state.ball.held > 1.65 - cfg.crosses * 0.012)
  ) {
    const receivers = state.players
      .filter(
        (q) =>
          q.team === p.team &&
          q !== p &&
          !q.keeper &&
          (p.team === 0 ? q.x : 105 - q.x) > 78 &&
          Math.abs(q.y - 34) < 16
      )
      .sort((a, b) => {
        const valueA = freeSpace(state, a) + a.skill * 4 - Math.hypot(goalX - a.x, 34 - a.y) * 0.25;
        const valueB = freeSpace(state, b) + b.skill * 4 - Math.hypot(goalX - b.x, 34 - b.y) * 0.25;
        return valueB - valueA;
      });

    const limit = getOffsideLimit(state, p.team);
    let bestCross: PassPlan | null = null;

    for (const receiver of receivers) {
      const progress = p.team === 0 ? receiver.x : 105 - receiver.x;
      if (progress > limit + 0.05) {
        continue;
      }

      const cross = buildPassPlan(state, p, receiver, 'cross');
      if (!bestCross || cross.score > bestCross.score) {
        bestCross = cross;
      }
    }

    if (
      bestCross &&
      bestCross.score > 4 &&
      bestCross.interceptionMargin > -0.2
    ) {
      advancedPass(state, p, bestCross.receiver, 'cross', bestCross);
      return;
    }
  }

  if (
    pressure > 1.25 &&
    pressure < 4.5 &&
    openSpace < 5 &&
    state.simTime >= p.dribbleCooldown
  ) {
    const surrounding = state.players.filter((q) => q.team !== p.team && dist(q, p) < 5).length;
    const dribbleAbility =
      personality.dribbling * 0.5 + p.attr.agility * 0.25 + p.skill * 0.25;
    const probability = clamp(
      dribbleAbility * 0.76 - Math.max(0, surrounding - 1) * 0.19 - (p.line === 1 ? 0.23 : 0),
      0.06,
      0.77
    );

    if (Math.random() < probability && passValue < 18) {
      let type: DribbleType;
      if (surrounding >= 2) type = 'turn';
      else if (lateral > 22) type = 'cut';
      else if (personality.dribbling > 0.88) type = 'double';
      else if (Math.hypot(p.vx, p.vy) > 6) type = 'sprint';
      else type = 'feint';

      if (dribblePlayer(state, p, type)) {
        return;
      }
    }
  }

  if (!target || !pass.plan) {
    p.lastAction = 'Buscar apoyo';
    return;
  }

  const advance = (target.x - p.x) * dir;

  const safePass =
    pass.plan.interceptionMargin > 0.08 &&
    pass.plan.receiverSpace > 2.3;

  const underPressure = pressure < 2.7;

  const buildUp =
    cfg.passing === 'short' &&
    safePass &&
    advance > -1.5 &&
    (p.line <= 2 || attackingProgress < 62) &&
    state.ball.held > 0.55 &&
    dist(p, target) < 18;

  if (
    advance < 2 &&
    openSpace > (advance < -1.5 ? 4.2 : 6) &&
    pressure > (advance < -1.5 ? 2.4 : 3.4) &&
    !buildUp
  ) {
    p.lastAction = 'Conducción';
    return;
  }

  if (
    advance < -2 &&
    pressure > 2.3 &&
    pass.value < 12
  ) {
    p.lastAction = openSpace > 3.5 ? 'Conducción' : 'Proteger balón';
    return;
  }

  if (
    pass.plan.interceptionMargin < -0.2 &&
    pressure > 1.8
  ) {
    p.lastAction = 'Proteger balón';
    return;
  }

  const shouldPass =
    (underPressure && pass.value > -5) ||
    passValue > carryValue + 1.2 ||
    buildUp ||
    (
      state.ball.held > 2.2 &&
      openSpace < 5 &&
      pass.value > 2
    );

  if (!shouldPass) {
    p.lastAction = 'Conducción';
    return;
  }

  advancedPass(state, p, target, pass.plan.type, pass.plan);
}

export function individualTarget(state: MatchState, p: Player): Vec2 {
  const possessionTeam = state.ball.owner ? state.ball.owner.team : state.lastTeam;
  const attacking = possessionTeam === p.team;
  const personality = p.personality;
  const cfg = state.configurations[p.team];
  const teamBias = p.team === 0 ? (state.tactic - 1) * 5 : cfg.mentality * 4.5 + (cfg.height - 50) * 0.12;
  const relativeBall = p.team === 0 ? state.ball.x : 105 - state.ball.x;
  const home = p.team === 0 ? p.hx : 105 - p.hx;

  let baseX = home;
  let baseY = p.hy;

  if (state.simTime > p.nextWander) {
    p.nextWander = state.simTime + rnd(1.2, 3.8);
    p.wanderX = rnd(-2.8, 2.8) * personality.freedom;
    p.wanderY = rnd(-3.3, 3.3) * personality.freedom;
  }

  const motion = Math.sin(state.simTime * p.frequency + p.phase);
  const secondary = Math.cos(state.simTime * p.frequency * 0.63 + p.phase * 1.4);
  const progress = relativeBall - 52.5;
  const widthScale = clamp(0.78 + (cfg.width / 100) * 0.44, 0.75, 1.25);
  const relHy = 34 + (p.hy - 34) * widthScale;

  if (p.customTactic) {
    if (state.simTime >= p.nextWander) {
      p.nextWander = state.simTime + rnd(1.5, 3.5);
      p.wanderX = rnd(-3, 3);
      p.wanderY = rnd(-3, 3);
    }

    if (attacking && state.simTime >= p.nextRun) {
      const highRun = p.customTactic.duty === 'attack' || p.customTactic.forwardRuns > 0.55;
      p.nextRun = state.simTime + (highRun ? rnd(1.0, 2.8) : rnd(2.8, 6.5));

      const runProbability = clamp(
        (p.customTactic.duty === 'attack' ? 0.45 : 0.1) +
          p.customTactic.forwardRuns *
            (0.65 + p.personality.creativity * 0.25) *
            (0.7 + p.stamina * 0.3),
        0.1,
        0.96
      );

      if (Math.random() < runProbability && !p.instructions.hold) {
        p.runUntil = state.simTime + (highRun ? rnd(1.2, 2.8) : rnd(0.9, 2.2));
        p.runX = highRun ? rnd(7, 15) : rnd(4, 11);
        p.runY = rnd(-5, 5);
      }
    }

    return tacticalRoleTarget(state, p);
  }

  if (p.line === 1 && Math.abs(p.hy - 34) < 15) {
    const defShift = (cfg.defensiveLine - 50) * 0.16;
    baseX = home + progress * 0.44 + (attacking ? 8 : defShift);
    baseY = attacking
      ? relHy + (state.ball.y - 34) * 0.21 + motion * 1.1
      : 34 + (relHy - 34) * 0.74 + (state.ball.y - 34) * 0.24 + motion * 0.8;
  } else if (p.line === 1) {
    const sameWing = (p.hy < 34 && state.ball.y < 34) || (p.hy >= 34 && state.ball.y >= 34);
    if (attacking) {
      const offensiveTactic =
        cfg.wings && (cfg.mentality > 0 || cfg.height >= 62 || state.tactic === 2);
      const defensiveTactic =
        !cfg.wings || cfg.mentality < 0 || cfg.height < 42 || state.tactic === 0;
      if (defensiveTactic) {
        baseX = Math.min(home + progress * 0.34 + 4, Math.max(22, relativeBall - 11), 58);
        baseY = sameWing ? relHy : relHy * 0.72 + 34 * 0.28;
      } else if (offensiveTactic) {
        baseX = sameWing
          ? Math.max(home + progress * 0.54 + 14, Math.min(86, relativeBall - 1))
          : home + progress * 0.44 + 8;
        baseY = sameWing
          ? relHy + Math.sign(p.hy - 34) * 1.4 + motion * 1.4
          : relHy * 0.72 + 34 * 0.28 + motion * 1.2;
      } else {
        baseX = sameWing
          ? Math.max(home + progress * 0.44 + 6, Math.min(71, relativeBall - 6))
          : home + progress * 0.36 + 4;
        baseY = sameWing
          ? relHy + Math.sign(p.hy - 34) * 0.9 + motion * 1.2
          : relHy * 0.72 + 34 * 0.28 + motion * 1.1;
      }
    } else if (sameWing) {
      baseX = clamp(
        Math.min(
          home + progress * 0.52 + (cfg.defensiveLine - 50) * 0.12,
          Math.max(12, relativeBall - 1.2)
        ),
        10,
        56
      );
      baseY =
        relHy * 0.48 +
        (state.ball.y + Math.sign(34 - state.ball.y) * 2.2) * 0.52 +
        motion * 1.1;
    } else {
      baseX = home + progress * 0.48 + (cfg.defensiveLine - 50) * 0.12;
      baseY = relHy * 0.58 + 34 * 0.42 + motion * 1.1;
    }
  } else if (p.i === 5) {
    baseX = home + progress * 0.53 + (attacking ? 5 : -4);
    baseY = 34 + (state.ball.y - 34) * 0.4 + secondary * 4;
  } else if (p.line === 2) {
    baseX = home + progress * 0.65 + (attacking ? 12 : -2);
    if (attacking && relativeBall < 74) {
      baseX = Math.max(baseX, Math.min(86, relativeBall + (p.instructions.run ? 4 : 1)));
    }
    baseY = relHy + (state.ball.y - 34) * 0.3 + motion * 4.5;
  } else if (p.line === 3 && p.i !== 9) {
    baseX = home + progress * 0.64 + (attacking ? 17 : 1);
    if (attacking) {
      baseX = Math.max(baseX, Math.min(96, relativeBall + 5));
    }
    baseY = relHy + (state.ball.y - 34) * 0.1 + secondary * 3.2;
    if (attacking && relativeBall > 72) {
      baseY += (34 - baseY) * 0.29;
    }
  } else if (p.i === 9) {
    baseX = home + progress * 0.59 + (attacking ? 20 : 3);
    if (attacking) {
      baseX = Math.max(baseX, Math.min(97, relativeBall + 7));
    }
    baseY = 34 + Math.sin(state.simTime * 0.83 + p.phase) * 7 + (state.ball.y - 34) * 0.18;
  }

  baseX += teamBias + p.wanderX;
  baseY += p.wanderY;

  if (attacking && p.i >= 6 && state.simTime > p.nextRun) {
    p.nextRun = state.simTime + rnd(3, 8);
    if (Math.random() < personality.creativity) {
      p.runUntil = state.simTime + rnd(0.9, 2.8);
      p.runX = rnd(5, 13);
      p.runY = rnd(-7, 7);
    }
  }

  if (attacking && state.simTime < p.runUntil) {
    baseX += p.runX;
    baseY += p.runY;
  }

  if (!attacking && p.i <= 5) {
    const opponents = state.players.filter((o) => o.team !== p.team && !o.keeper);
    const virtualX = p.team === 0 ? baseX : 105 - baseX;
    const isWideDef = p.line === 1 && Math.abs(p.hy - 34) >= 15;
    const maxDefTrackX = Math.max(44, (cfg.defensiveLine - 50) * 0.25 + 42);
    let target: Player | null = null;
    let bestScore = cfg.doubleMark ? 18 : isWideDef ? 16 : 14;

    for (const o of opponents) {
      const oRelX = p.team === 0 ? o.x : 105 - o.x;
      if (oRelX >= 46) continue;
      if (oRelX >= 32 && Math.abs(oRelX - home) >= 15) continue;
      const d = Math.hypot(virtualX - o.x, baseY - o.y);
      const ballProximity = dist(o, state.ball) < 11 ? 3.0 : 0;
      const effective = d - ballProximity;
      if (d < 17 && effective < bestScore) {
        target = o;
        bestScore = effective;
      }
    }

    if (target) {
      const enemyPosition = p.team === 0 ? target.x : 105 - target.x;
      const targetWithBall = state.ball.owner === target || dist(target, state.ball) < 4.5;
      if (targetWithBall && dist(p, target) < 16.5) {
        baseX = baseX * 0.16 + (enemyPosition - 0.15) * 0.84;
        baseY = baseY * 0.16 + target.y * 0.84;
      } else {
        baseX = baseX * (isWideDef ? 0.35 : 0.42) + (enemyPosition - 1.0) * (isWideDef ? 0.65 : 0.58);
        baseY = baseY * (isWideDef ? 0.32 : 0.38) + target.y * (isWideDef ? 0.68 : 0.62);
      }
    }

    if (p.line === 1) {
      baseX = Math.min(baseX, maxDefTrackX);
    }
  }

  const tx = p.team === 0 ? baseX : 105 - baseX;
  const ty = baseY;

  return {
    x: clamp(tx, 2, 103),
    y: clamp(ty, 1.5, 66.5),
  };
}

export function keeperAI(state: MatchState, k: Player): void {
  const side = k.team;
  const dir = side === 0 ? 1 : -1;
  const gx = side === 0 ? 0 : 105;
  const distanceToGoal = Math.abs(state.ball.x - gx);
  const sweeper = k.customTactic?.role === 'sweeperKeeper';
  const keeperAnchor = k.customTactic
    ? side === 0
      ? k.customTactic.anchorX
      : 105 - k.customTactic.anchorX
    : 5;

  const advance = clamp(
    distanceToGoal * (sweeper ? 0.18 : 0.12) + (keeperAnchor - 5) * 0.35,
    1.05,
    sweeper ? 13 : 6
  );

  k.tx = gx + dir * advance;
  k.ty = clamp(34 + (state.ball.y - 34) * 0.31, 29.7, 38.3);
  if (k.customTactic && distanceToGoal > 25) {
    k.ty = clamp(k.ty * 0.7 + k.customTactic.anchorY * 0.3, 25, 43);
  }

  const towardsGoal = state.ball.vx * dir < 0;
  if (!state.ball.owner && towardsGoal && distanceToGoal < 32 && Math.abs(state.ball.vx) > 0.01) {
    const predictedTime = (k.tx - state.ball.x) / state.ball.vx;
    if (predictedTime > 0 && predictedTime < 1.5) {
      const futureY = state.ball.y + state.ball.vy * predictedTime;
      k.ty = clamp(futureY + rnd(-0.18, 0.18), 29.4, 38.6);
      k.max = 9.1;
    }
  } else {
    k.max = 7.2;
  }

  if (
    distanceToGoal < 12 &&
    Math.abs(state.ball.y - 34) < 9 &&
    (!state.ball.owner || state.ball.owner.team !== side)
  ) {
    k.tx = side === 0 ? clamp(state.ball.x, 1, 8) : clamp(state.ball.x, 97, 104);
    k.ty = clamp(state.ball.y, 27, 41);
  }

  if (state.ball.owner === k) {
    k.tx = gx + dir * 5;
    k.ty = 34;
  }
}

export function updateAI(state: MatchState): void {
  for (const team of [0, 1] as const) {
    const squad = state.players.filter((p) => p.team === team && !p.keeper);
    const own = state.ball.owner
      ? state.ball.owner.team === team
      : state.possessionTeam === team;
    const cfg = state.configurations[team];

    const prediction = {
      x: clamp(state.ball.x + state.ball.vx * 0.3, 0, 105),
      y: clamp(state.ball.y + state.ball.vy * 0.3, 0, 68),
    };

    const dir = team === 0 ? 1 : -1;
    const relativePrediction =
      team === 0 ? prediction.x : 105 - prediction.x;

    const ordered = [...squad].sort((a, b) => {
      const defPenaltyA =
        !own && a.line === 1 && relativePrediction >= 44
          ? relativePrediction >= 46
            ? 18
            : 11
          : 0;
      const defPenaltyB =
        !own && b.line === 1 && relativePrediction >= 44
          ? relativePrediction >= 46
            ? 18
            : 11
          : 0;
      const da = dist(a, prediction) / (a.max * a.personality.aggression) + defPenaltyA;
      const db = dist(b, prediction) / (b.max * b.personality.aggression) + defPenaltyB;
      return da - db;
    });

    const ballAdvancingToGoal = state.ball.vx * dir < -0.5;
    const dangerZone = relativePrediction < 43;

    // Defensa (central o lateral) dentro de su zona para salir a encimar o taponar el tiro cuando el rival ataca
    const frontDefender =
      !own && dangerZone
        ? squad
            .filter((d) => {
              if (d.line !== 1 || (d.x - state.ball.x) * dir > 4.5) return false;
              const homeX = team === 0 ? d.hx : 105 - d.hx;
              return relativePrediction < 38 || Math.abs(relativePrediction - homeX) < 22;
            })
            .sort((a, b) => dist(a, prediction) - dist(b, prediction))[0]
        : undefined;

    const engagingDefender =
      frontDefender &&
      frontDefender !== ordered[0] &&
      (dist(frontDefender, state.ball) < 19.5 ||
        (ballAdvancingToGoal && dist(frontDefender, state.ball) < 24))
        ? frontDefender
        : undefined;

    const ballSideDefender =
      !own && dangerZone
        ? squad
            .filter((d) => d.line === 1 && d !== ordered[0] && d !== engagingDefender)
            .sort((a, b) => dist(a, prediction) - dist(b, prediction))[0]
        : undefined;

    const activeContainDefender =
      ballSideDefender &&
      (dist(ballSideDefender, prediction) < 18 ||
        (relativePrediction < 32 && dist(ballSideDefender, prediction) < 21))
        ? ballSideDefender
        : undefined;

    for (const p of squad) {
      p.pressRole = undefined;

      if (
        state.manual &&
        team === 0 &&
        state.selected === p &&
        state.moveTarget &&
        state.simTime >= p.dribbleUntil
      ) {
        p.tx = state.moveTarget.x;
        p.ty = state.moveTarget.y;
        continue;
      }

      if (state.ball.owner === p && state.simTime < p.dribbleUntil) {
        p.tx = p.dribbleX;
        p.ty = p.dribbleY;
        continue;
      }

      if (
        state.simTime < p.nextDecision &&
        state.ball.owner !== p &&
        ordered[0] !== p &&
        engagingDefender !== p &&
        activeContainDefender !== p
      ) {
        continue;
      }

      p.nextDecision = state.simTime + p.personality.reaction + rnd(0.03, 0.13);

      const position = individualTarget(state, p);
      let tx = position.x;
      let ty = position.y;

      if (state.ball.owner === p) {
        tx = p.x + dir * 10;
        ty = p.y + (34 - p.y) * 0.27 + Math.sin(state.simTime * 1.4 + p.phase) * 1.3;

        const enemy = nearestEnemy(state, p);
        if (enemy.player && enemy.distance < 5) {
          const q = enemy.player;
          if ((q.x - p.x) * dir > 0) {
            ty += Math.sign(p.y - q.y || 1) * (5 - enemy.distance) * 1.1;
          }
        }

        if (p.i === 8 || p.i === 10) {
          const advanced = team === 0 ? p.x > 75 : p.x < 30;
          if (!advanced) {
            ty = ty * 0.6 + p.hy * 0.4;
          }
        }
      } else if (!own && (ordered[0] === p || engagingDefender === p)) {
        const wideBall = prediction.y < 19 || prediction.y > 49;
        const inPressureZone =
          cfg.pressureZone === 'all' ||
          (cfg.pressureZone === 'own' && relativePrediction < 45) ||
          (cfg.pressureZone === 'middle' && relativePrediction < 72) ||
          (cfg.pressureZone === 'wide' && wideBall);

        const allowHighPress =
          p.line === 1
            ? relativePrediction < 43 &&
              (relativePrediction < 38 || dist(p, state.ball) < 19.5)
            : relativePrediction < 58 ||
              (inPressureZone && (cfg.pressure > 40 || relativePrediction < 64));

        if (allowHighPress) {
          // Salir al encuentro del balón y taponar la línea de tiro en vez de recular
          const ownGoalX = team === 0 ? 0 : 105;
          const ballDistance = dist(p, state.ball);
          if (p.line === 1 && ballDistance > 6.5) {
            const toGoalX = ownGoalX - prediction.x;
            const toGoalY = 34 - prediction.y;
            const toGoalLen = Math.hypot(toGoalX, toGoalY) || 1;
            const blockLead = clamp(ballDistance * 0.14, 0.8, 2.2);
            tx = prediction.x + (toGoalX / toGoalLen) * blockLead;
            ty = prediction.y + (toGoalY / toGoalLen) * blockLead;
          } else {
            tx = state.ball.x + state.ball.vx * 0.16;
            ty = state.ball.y + state.ball.vy * 0.16;
          }
          p.pressRole = engagingDefender === p && p.line === 1 ? 'Entrada' : 'Presión';
          if (
            state.ball.owner &&
            state.ball.owner.team !== p.team &&
            dist(p, state.ball) < 5 &&
            state.simTime >= (p.nextPressureEvent ?? 0)
          ) {
            p.nextPressureEvent = state.simTime + 1.8;
            p.stats.pressures += 1;
            emitMatchEvent(state, 'pressure', p);
          }
        }
      } else if (!own && activeContainDefender === p) {
        const ownGoalX = team === 0 ? 0 : 105;
        const toGoalX = ownGoalX - prediction.x;
        const toGoalY = 34 - prediction.y;
        const toGoalLen = Math.hypot(toGoalX, toGoalY) || 1;
        if (dist(p, state.ball) < 9.5) {
          // Si el atacante está cerca o perfilado para armar el tiro, encimar directo al balón
          tx = state.ball.x + state.ball.vx * 0.14;
          ty = state.ball.y + state.ball.vy * 0.14;
          p.pressRole = 'Entrada';
        } else {
          // Cierra la línea de tiro entre el delantero y la portería listo para taponar o doblar marca
          const blockLead = clamp(dist(p, prediction) * 0.18, 1.4, 3.2);
          tx = prediction.x + (toGoalX / toGoalLen) * blockLead;
          ty = prediction.y + (toGoalY / toGoalLen) * blockLead;
          p.pressRole = 'Contención';
        }
      } else if (!own && ordered[1] === p) {
        const doublePressure =
          cfg.doubleMark && cfg.pressure >= 60 && p.stamina > 0.52;
        tx = prediction.x - dir * (doublePressure ? 1.5 : 3.4);
        ty =
          prediction.y +
          (p.hy < 34 ? -1 : 1) * (doublePressure ? 2.0 : 3.4);
      } else if (!state.ball.owner && ordered[2] === p) {
        tx = prediction.x - dir * 4;
        ty = prediction.y + (p.hy - 34) * 0.22;
      }

      if (
        !own &&
        cfg.marking === 'individual' &&
        p.line <= 2 &&
        ordered[0] !== p &&
        ordered[1] !== p &&
        !p.receiving
      ) {
        let marked: Player | null = null;
        let bestDistance = 13;

        for (const rival of state.players) {
          if (
            rival.team === team ||
            rival.keeper ||
            rival === state.ball.owner
          ) {
            continue;
          }
          const d = Math.hypot(rival.x - tx, rival.y - ty);
          if (d < bestDistance) {
            bestDistance = d;
            marked = rival;
          }
        }

        if (marked) {
          tx = tx * 0.4 + (marked.x - dir * 1.8) * 0.6;
          ty = ty * 0.4 + marked.y * 0.6;
        }
      }

      if (
        state.ball.owner !== p &&
        ordered[0] !== p &&
        p.pressRole !== 'Entrada' &&
        p.pressRole !== 'Presión'
      ) {
        for (const q of squad) {
          if (q === p) continue;
          const dx = tx - q.x;
          const dy = ty - q.y;
          const distance = Math.hypot(dx, dy);
          if (distance < 4.5 && distance > 0.01) {
            const force = (4.5 - distance) * 0.4;
            tx += (dx / distance) * force;
            ty += (dy / distance) * force;
          }
        }
      }

      p.tx = clamp(tx, 0.8, 104.2);
      p.ty = clamp(ty, 0.8, 67.2);
    }

    keeperAI(state, state.players[team * 11]);
  }

  // Sección 9: Coordinación colectiva antes de decidir acciones individuales.
  const tacticalPayload = {
    players: state.players,
    ball: state.ball,
    possessionTeam: state.possessionTeam,
    simulationTime: state.simTime,
    manual: state.manual,
    selected: state.selected,
    restart: state.restart,
    configurations: state.configurations,
    lostAt: state.lostAt,
    wonAt: state.wonAt,
    offsideLines: [offsideLine(state, 0), offsideLine(state, 1)] as [number, number],
  };
  state.hooks?.onTacticalStep?.(tacticalPayload);
  if (typeof window !== 'undefined' && !state.hooks?.onTacticalStep) {
    window.dispatchEvent(new CustomEvent('oco:tactical-step', { detail: tacticalPayload }));
  }

  for (const team of [0, 1] as const) {
    if (state.possessionTeam === team) continue;

    const cfg = state.configurations[team];
    const relativeBall = team === 0 ? state.ball.x : 105 - state.ball.x;
    const defenders = state.players.filter((p) => p.team === team && p.line === 1 && !p.keeper);

    const reference = clamp(
      21 +
        (cfg.defensiveLine - 50) * 0.18 +
        (cfg.height - 50) * 0.09 +
        (relativeBall - 45) * 0.36,
      relativeBall < 14 ? 6.5 : 15,
      49
    );

    for (const p of defenders) {
      if (
        p.pressRole === 'Presión' ||
        p.pressRole === 'Entrada' ||
        p.pressRole === 'Contención' ||
        (state.manual && team === 0 && state.selected === p && state.moveTarget)
      ) {
        continue;
      }

      const dir = team === 0 ? 1 : -1;
      const ownGoalX = team === 0 ? 0 : 105;
      const ballApproaching =
        relativeBall < 43 &&
        state.ball.owner &&
        state.ball.owner.team !== team &&
        dist(p, state.ball) < 16.5 &&
        Math.abs(p.y - state.ball.y) < 11.5 &&
        (p.x - state.ball.x) * dir <= 4.0;

      if (ballApproaching) {
        // Atacante viene hacia este defensa: salir a taponar el disparo o encimar en vez de recular
        const dBall = dist(p, state.ball);
        if (dBall < 9) {
          p.tx = clamp(state.ball.x + state.ball.vx * 0.15, 1.5, 103.5);
          p.ty = clamp(state.ball.y + state.ball.vy * 0.15, 1.5, 66.5);
          p.pressRole = 'Entrada';
        } else {
          const toGoalX = ownGoalX - state.ball.x;
          const toGoalY = 34 - state.ball.y;
          const toGoalLen = Math.hypot(toGoalX, toGoalY) || 1;
          p.tx = clamp(state.ball.x + (toGoalX / toGoalLen) * 1.8, 1.5, 103.5);
          p.ty = clamp(state.ball.y + (toGoalY / toGoalLen) * 1.8, 1.5, 66.5);
          p.pressRole = 'Contención';
        }
        continue;
      }

      const current = team === 0 ? p.tx : 105 - p.tx;
      const immediateThreat = state.players.some((q) => {
        if (q.team === team || q.keeper) return false;
        const enemyProgress = team === 0 ? q.x : 105 - q.x;
        return enemyProgress < reference + 6 && Math.abs(q.y - p.y) < 9 && dist(p, q) < 12;
      });

      let adjusted = current * 0.45 + reference * 0.55;
      if (immediateThreat) {
        adjusted = current * 0.8 + reference * 0.2;
      } else {
        adjusted = Math.max(adjusted, reference - 3.5);
      }

      if (relativeBall > 18) {
        adjusted = Math.max(14, adjusted);
      }

      adjusted = clamp(adjusted, 4.5, 54);
      p.tx = team === 0 ? adjusted : 105 - adjusted;
      p.ty = clamp(p.ty * 0.92 + (p.hy + (state.ball.y - 34) * 0.25) * 0.08, 1.5, 66.5);
    }
  }

  if (state.ball.owner) {
    decidePlayerAction(state, state.ball.owner);
  }
}
