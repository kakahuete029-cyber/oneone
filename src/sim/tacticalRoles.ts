import { clamp, dist } from './math';

import type {
  IndividualTactic,
  MatchState,
  Player,
  TacticalRole,
  Vec2,
} from './types';

export const ROLE_LABELS: Record<TacticalRole, string> = {
  goalkeeper: 'Portero',
  sweeperKeeper: 'Portero líbero',
  central: 'Central',
  ballPlayingDefender: 'Central con salida',
  fullback: 'Lateral',
  wingback: 'Carrilero',
  anchor: 'Pivote',
  playmaker: 'Organizador',
  boxToBox: 'Todoterreno',
  attackingMidfielder: 'Mediapunta',
  winger: 'Extremo',
  insideForward: 'Extremo inverso',
  falseNine: 'Falso nueve',
  striker: 'Delantero',
  targetMan: 'Referencia',
};

export function defaultRole(p: Player): TacticalRole {
  if (p.keeper) return 'goalkeeper';

  if (p.line === 1) {
    return Math.abs(p.hy - 34) > 15 ? 'fullback' : 'central';
  }

  if (p.line === 2) {
    return p.i === 5 ? 'anchor' : 'playmaker';
  }

  return Math.abs(p.hy - 34) > 13 ? 'winger' : 'striker';
}

export function createIndividualTactic(p: Player): IndividualTactic {
  return {
    role: defaultRole(p),

    duty:
      p.line <= 1
        ? 'defend'
        : p.line === 2
          ? 'support'
          : 'attack',

    anchorX: p.hx,
    anchorY: p.hy,

    freedom: 0.5,
    passingRisk: 0.5,
    forwardRuns: p.line === 3 ? 0.8 : 0.35,
  };
}

export function applyIndividualTactic(
  p: Player,
  tactic: IndividualTactic
): void {
  p.customTactic = {
    ...tactic,
    anchorX: clamp(tactic.anchorX, 1, 104),
    anchorY: clamp(tactic.anchorY, 1, 67),
    freedom: clamp(tactic.freedom, 0, 1),
    passingRisk: clamp(tactic.passingRisk, 0, 1),
    forwardRuns: clamp(tactic.forwardRuns, 0, 1),
  };

  p.hx = p.customTactic.anchorX;
  p.hy = p.customTactic.anchorY;

  p.role = ROLE_LABELS[tactic.role];

  if (p.keeper) {
    p.line = 0;
  } else if (
    ['central', 'ballPlayingDefender', 'fullback', 'wingback'].includes(tactic.role)
  ) {
    p.line = 1;
  } else if (
    ['anchor', 'playmaker', 'boxToBox', 'attackingMidfielder'].includes(tactic.role)
  ) {
    p.line = 2;
  } else {
    p.line = 3;
  }

  const isWideDefender = tactic.role === 'fullback' || tactic.role === 'wingback';

  p.instructions.hold =
    (tactic.duty === 'defend' && !isWideDefender) ||
    (tactic.role === 'anchor' && tactic.duty === 'defend') ||
    (tactic.role === 'central' && tactic.duty !== 'attack');

  p.instructions.run =
    tactic.duty === 'attack' ||
    tactic.role === 'wingback' ||
    tactic.role === 'attackingMidfielder' ||
    (isWideDefender
      ? (tactic.duty === 'support' && tactic.forwardRuns > 0.55) || tactic.forwardRuns > 0.72
      : tactic.forwardRuns > 0.52);

  p.instructions.cover =
    tactic.duty === 'defend' ||
    tactic.role === 'anchor' ||
    tactic.role === 'central';

  p.instructions.space =
    tactic.duty === 'attack' ||
    tactic.role === 'playmaker' ||
    tactic.role === 'boxToBox' ||
    tactic.role === 'attackingMidfielder' ||
    tactic.role === 'winger' ||
    tactic.role === 'falseNine';

  p.nextDecision = 0;
  p.runUntil = 0;
  p.nextRun = 0;
}

export function tacticalRoleTarget(
  state: MatchState,
  p: Player
): Vec2 {
  const tactic = p.customTactic ?? createIndividualTactic(p);
  const cfg = state.configurations[p.team];
  const dir = p.team === 0 ? 1 : -1;

  const attacking = state.ball.owner
    ? state.ball.owner.team === p.team
    : state.possessionTeam === p.team;

  const relativeBall = p.team === 0 ? state.ball.x : 105 - state.ball.x;
  const relAnchorX = p.team === 0 ? tactic.anchorX : 105 - tactic.anchorX;
  const progress = relativeBall - 52.5;
  const width = 0.75 + cfg.width * 0.005;

  const duty =
    tactic.duty === 'attack'
      ? 1
      : tactic.duty === 'support'
        ? 0.55
        : 0.12;

  let relX =
    relAnchorX +
    progress * (tactic.duty === 'attack' ? 0.52 : 0.36) +
    (cfg.height - 50) * 0.11 +
    cfg.mentality * 3.2;

  let y = 34 + (tactic.anchorY - 34) * width;
  y += (state.ball.y - 34) * (attacking ? 0.1 : 0.22);

  if (attacking) {
    relX += duty * 9;
  } else {
    relX -= (1 - duty) * 3.2;
  }

  const sameWing =
    (tactic.anchorY < 34 && state.ball.y < 34) ||
    (tactic.anchorY >= 34 && state.ball.y >= 34);

  switch (tactic.role) {
    case 'central':
      relX -= 2.5;
      if (!attacking) {
        y = 34 + (y - 34) * 0.72 + (state.ball.y - 34) * 0.18;
      }
      break;

    case 'ballPlayingDefender':
      if (attacking) {
        relX += 4 + duty * 4;
        y += Math.sign(tactic.anchorY - 34) * 2;
      } else {
        y = 34 + (y - 34) * 0.75 + (state.ball.y - 34) * 0.18;
      }
      break;

    case 'fullback':
      if (attacking) {
        const teamWingDrive =
          (cfg.wings ? 0.35 : -0.2) +
          cfg.mentality * 0.25 +
          (cfg.height - 50) * 0.008;
        const attackDrive = clamp(
          (tactic.duty === 'attack' ? 0.85 : tactic.duty === 'support' ? 0.45 : 0.08) +
            (tactic.forwardRuns - 0.35) * 0.6 +
            teamWingDrive * 0.35,
          0,
          1
        );
        if (sameWing) {
          if (tactic.duty === 'defend' && tactic.forwardRuns <= 0.58 && cfg.mentality <= 0) {
            // Lateral en función defensiva: guarda la espalda y ofrece apoyo seguro sin subir a lo loco
            relX = Math.min(relX + attackDrive * 5, Math.max(24, relativeBall - 10), 58);
          } else {
            const overlapBoost = 3 + attackDrive * 13;
            const maxOverlap = 62 + attackDrive * 24;
            relX = Math.max(
              relX + overlapBoost,
              Math.min(maxOverlap, relativeBall - 6 + attackDrive * 8)
            );
          }
          y = tactic.anchorY + Math.sign(tactic.anchorY - 34) * (attackDrive > 0.45 ? 1.5 : 0.6);
        } else {
          relX += attackDrive * 6;
          y = y * 0.68 + 34 * 0.32;
        }
      } else if (sameWing) {
        // Lateral del lado del balón: sale a cerrar banda y encarar al atacante sin recular de más
        relX = clamp(Math.min(relX, Math.max(12, relativeBall - 1.2)), 10, 56);
        y = y * 0.48 + (state.ball.y + Math.sign(34 - state.ball.y) * 2.2) * 0.52;
      } else {
        // Lateral alejado: cierra segundo palo / carril interior
        y = y * 0.58 + 34 * 0.42;
      }
      break;

    case 'wingback':
      if (attacking) {
        const wbPush = sameWing
          ? tactic.duty === 'attack'
            ? 20
            : 14
          : tactic.duty === 'attack'
            ? 11
            : 7;
        relX = Math.max(relX + wbPush, Math.min(92, relativeBall + (sameWing ? 4 : -2)));
        y = sameWing
          ? y * 0.25 + tactic.anchorY * 0.75
          : y * 0.62 + 34 * 0.38;
      } else if (sameWing) {
        relX = clamp(Math.min(relX, Math.max(13, relativeBall - 2.5)), 11, 58);
        y = y * 0.45 + (state.ball.y + Math.sign(34 - state.ball.y) * 2.0) * 0.55;
      } else {
        y = y * 0.6 + 34 * 0.4;
      }
      break;

    case 'anchor':
      if (tactic.duty === 'attack') {
        relX = Math.max(relX + 8, Math.min(80, relativeBall - 2));
      } else {
        relX -= 3.5;
        if (attacking) {
          relX = Math.min(relX, Math.max(26, relativeBall - 9));
        }
      }
      y += (state.ball.y - y) * 0.24;
      break;

    case 'playmaker':
      if (attacking) {
        if (tactic.duty === 'attack') {
          relX = Math.max(relX + 12 + tactic.forwardRuns * 5, Math.min(90, relativeBall + 2));
          y += (state.ball.y - y) * 0.18 + (34 - y) * 0.14;
        } else {
          relX += (relativeBall - relX) * 0.24;
          y += (state.ball.y - y) * 0.24;
        }
      }
      break;

    case 'boxToBox':
      if (attacking) {
        const surge = tactic.duty === 'attack' ? 14 : 7;
        relX = Math.max(
          relX + surge * p.stamina,
          tactic.duty === 'attack' ? Math.min(91, relativeBall + 3) : relX
        );
        y += (34 - y) * (tactic.duty === 'attack' ? 0.2 : 0.1);
      } else {
        relX -= 5 * p.stamina;
      }
      break;

    case 'attackingMidfielder':
      if (attacking) {
        const camPush = tactic.duty === 'attack' ? 14 : 8;
        relX = Math.max(relX + camPush, Math.min(93, relativeBall + 4));
        y += (34 - y) * 0.24;
      }
      break;

    case 'winger':
      y = y * 0.25 + tactic.anchorY * 0.75;
      if (attacking) {
        relX = Math.max(relX + 7, Math.min(95, relativeBall + 5));
      }
      break;

    case 'insideForward':
      if (attacking) {
        relX = Math.max(relX + 8, Math.min(95, relativeBall + 5));
        y += (34 - y) * 0.42;
      }
      break;

    case 'falseNine':
      if (attacking) {
        relX -= 7;
        y += (state.ball.y - y) * 0.25;
      }
      break;

    case 'striker':
      if (attacking) {
        relX = Math.max(relX + 9, Math.min(97, relativeBall + 7));
      }
      break;

    case 'targetMan':
      if (attacking) {
        relX += 4;
        y += (34 - y) * 0.22;
      }
      break;
  }

  // Impulso adicional para cualquier MC (línea 2) con función de Ataque
  if (p.line === 2 && attacking && tactic.duty === 'attack') {
    const attackFloor = Math.min(91, Math.max(62, relativeBall + 3 + tactic.forwardRuns * 5));
    relX = Math.max(relX, attackFloor);
  }

  // Seguimiento activo de rivales cercanos en zona defensiva sin salir al mediocampo
  if (!attacking && p.line === 1) {
    const opponents = state.players.filter((o) => o.team !== p.team && !o.keeper);
    const searchRadius = Math.abs(tactic.anchorY - 34) > 15 ? 17 : 15;
    let closestThreat: Player | null = null;
    let bestScore = Infinity;

    for (const o of opponents) {
      const oRelX = p.team === 0 ? o.x : 105 - o.x;
      if (oRelX >= 46) continue;
      if (oRelX >= 32 && Math.abs(oRelX - relAnchorX) >= 15) continue;
      const d = Math.hypot(relX - oRelX, y - o.y);
      const ballDist = dist(o, state.ball);
      const effectiveDist = d - (ballDist < 11 ? 3.0 : 0);
      if (d < searchRadius && effectiveDist < bestScore) {
        bestScore = effectiveDist;
        closestThreat = o;
      }
    }

    if (closestThreat) {
      const enemyRelX = p.team === 0 ? closestThreat.x : 105 - closestThreat.x;
      const threatWithBall =
        state.ball.owner === closestThreat || dist(closestThreat, state.ball) < 4.5;
      const isWideDef = tactic.role === 'fullback' || tactic.role === 'wingback';
      if (threatWithBall && dist(p, closestThreat) < 16.5) {
        // Si el atacante viene con el balón dentro de su zona, encimar y entrar en vez de recular
        relX = relX * 0.16 + (enemyRelX - 0.15) * 0.84;
        y = y * 0.16 + closestThreat.y * 0.84;
      } else {
        relX = relX * (isWideDef ? 0.35 : 0.42) + (enemyRelX - 1.0) * (isWideDef ? 0.65 : 0.58);
        y = y * (isWideDef ? 0.32 : 0.4) + closestThreat.y * (isWideDef ? 0.68 : 0.6);
      }
    }

    relX = Math.min(relX, Math.max(44, (cfg.defensiveLine - 50) * 0.25 + 42));
  }

  const freedom = tactic.freedom * p.personality.freedom;
  relX += (p.team === 0 ? p.wanderX : -p.wanderX) * freedom;
  y += p.wanderY * freedom;

  if (attacking && state.simTime < p.runUntil) {
    const runScale = Math.max(tactic.duty === 'attack' ? 0.75 : 0.3, tactic.forwardRuns);
    relX += p.runX * runScale;
    y += p.runY * runScale;
  }

  const worldX = p.team === 0 ? relX : 105 - relX;
  void dir;

  return {
    x: clamp(worldX, 1, 104),
    y: clamp(y, 1, 67),
  };
}
