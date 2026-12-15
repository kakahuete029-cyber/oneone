export interface Position {
  x: number;
  y: number;
}

export interface MovingPlayer extends Position {
  id: number;
  team: number;
  role: string;
  line: number;
  keeper: boolean;
  tx: number;
  ty: number;
  vx: number;
  vy: number;
  stamina: number;
  receiving?: boolean;
  instructions: {
    hold: boolean;
    run: boolean;
    cover: boolean;
    space: boolean;
  };
  attr: {
    intelligence: number;
    positioning: number;
    agility: number;
  };
}

export interface MovementContext {
  team: number;
  attacking: boolean;
  afterLoss: boolean;
  counter: boolean;
  width: number;
  pressure: number;
  ball: Position;
  ownerId?: number;
  controlledId?: number;
  pressingIds: Set<number>;
  offsideLine: number;
}

const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));
const distance = (a: Position, b: Position) => Math.hypot(a.x - b.x, a.y - b.y);

function pointSegmentDistance(point: Position, start: Position, end: Position): number {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const lengthSquared = dx * dx + dy * dy;

  if (lengthSquared < 0.001) {
    return distance(point, start);
  }

  const factor = clamp(((point.x - start.x) * dx + (point.y - start.y) * dy) / lengthSquared, 0, 1);
  return Math.hypot(point.x - (start.x + dx * factor), point.y - (start.y + dy * factor));
}

export class TeamMovement {
  coordinate(players: MovingPlayer[], rivals: MovingPlayer[], context: MovementContext): void {
    const direction = context.team === 0 ? 1 : -1;
    const relativeX = (x: number) => (context.team === 0 ? x : 105 - x);
    const worldX = (x: number) => (context.team === 0 ? x : 105 - x);

    const targets = new Map<number, Position>();
    const fieldPlayers = players.filter((p) => !p.keeper);

    for (const p of fieldPlayers) {
      targets.set(p.id, { x: p.tx, y: p.ty });
    }

    const protectedPlayer = (p: MovingPlayer) =>
      p.id === context.ownerId ||
      p.id === context.controlledId ||
      p.receiving === true ||
      context.pressingIds.has(p.id);

    const lines = new Map<number, MovingPlayer[]>();
    for (const p of fieldPlayers) {
      const members = lines.get(p.line) ?? [];
      members.push(p);
      lines.set(p.line, members);
    }

    const lineNumbers = [...lines.keys()].sort((a, b) => a - b);
    const averages = new Map<number, number>();

    for (const line of lineNumbers) {
      const members = lines.get(line)!;
      const average = members.reduce((sum, p) => sum + relativeX(p.tx), 0) / members.length;
      averages.set(line, average);
    }

    // Compactación entre defensa, centro y ataque.
    for (let i = 1; i < lineNumbers.length; i++) {
      const previous = lineNumbers[i - 1];
      const current = lineNumbers[i];
      const previousAverage = averages.get(previous)!;
      const currentAverage = averages.get(current)!;
      const maximumGap = context.attacking ? 22 : 13;
      const difference = currentAverage - previousAverage;

      if (difference > maximumGap) {
        averages.set(current, previousAverage + maximumGap);
      }
    }

    for (const p of fieldPlayers) {
      if (protectedPlayer(p)) {
        continue;
      }

      const target = targets.get(p.id)!;
      const intelligence = p.attr.intelligence * 0.55 + p.attr.positioning * 0.45;
      const lineCenter = averages.get(p.line) ?? relativeX(target.x);
      const currentRelative = relativeX(target.x);
      const lineOffset = currentRelative - lineCenter;
      const allowedOffset = context.attacking && p.instructions.run ? 22 : 8;

      if (
        !(context.attacking && p.instructions.run && lineOffset > 0 && lineOffset <= allowedOffset) &&
        Math.abs(lineOffset) > allowedOffset
      ) {
        const correction =
          (lineOffset - Math.sign(lineOffset) * allowedOffset) * intelligence * 0.55;
        target.x = worldX(currentRelative - correction);
      }

      // Basculación colectiva.
      if (!context.attacking) {
        const lateralShift = (context.ball.y - 34) * 0.14;
        target.y += lateralShift;

        if (context.afterLoss) {
          const d = distance(p, context.ball);
          if (d > 14) {
            target.x -= direction * 3.2;
          }
        }

        if (p.instructions.cover && p.line > 1) {
          target.x -= direction * 1.5;
        }
      }

      // Apertura de líneas de pase.
      if (context.attacking && !p.instructions.hold) {
        let bestPosition = { ...target };
        let bestScore = -Infinity;

        const candidates = [
          { x: 0, y: 0 },
          { x: 0, y: 3 },
          { x: 0, y: -3 },
          { x: direction * 2.5, y: 3 },
          { x: direction * 2.5, y: -3 },
          ...(p.line >= 2 || p.instructions.run
            ? [
                { x: direction * 5.0, y: 2.5 },
                { x: direction * 5.0, y: -2.5 },
              ]
            : []),
          ...(p.instructions.run
            ? [
                { x: direction * 8.0, y: 1.5 },
                { x: direction * 8.0, y: -1.5 },
              ]
            : []),
          { x: -direction * 2, y: 0 },
        ];

        for (const offset of candidates) {
          const candidate = {
            x: clamp(target.x + offset.x, 1, 104),
            y: clamp(target.y + offset.y, 1, 67),
          };

          const nearestOpponent = Math.min(20, ...rivals.map((q) => distance(candidate, q)));
          const laneObstruction = rivals.reduce((sum, q) => {
            const d = pointSegmentDistance(q, context.ball, candidate);
            return sum + Math.max(0, 2.3 - d);
          }, 0);

          const nearestTeammate = Math.min(
            20,
            ...fieldPlayers
              .filter((q) => q.id !== p.id)
              .map((q) => distance(candidate, targets.get(q.id)!))
          );

          const supportDistance = distance(candidate, context.ball);
          const usefulSupport = supportDistance >= 7 && supportDistance <= 20 ? 2.5 : 0;
          const aheadBonus =
            (p.line >= 2 || p.instructions.run) &&
            relativeX(candidate.x) > relativeX(context.ball.x) + 1.5
              ? p.instructions.run
                ? 3.6
                : 2.2
              : 0;

          const score =
            nearestOpponent * 0.75 +
            Math.min(nearestTeammate, 8) * 0.55 +
            usefulSupport +
            aheadBonus -
            laneObstruction * 1.6 -
            distance(candidate, target) * 0.42;

          if (score > bestScore) {
            bestScore = score;
            bestPosition = candidate;
          }
        }

        target.x += (bestPosition.x - target.x) * intelligence;
        target.y += (bestPosition.y - target.y) * intelligence;

        if (context.counter && p.line > 0 && p.stamina > 0.58) {
          target.x += direction * 2.3;
        }

        if (context.ownerId !== undefined && p.line > 0) {
          target.x = worldX(Math.min(relativeX(target.x), context.offsideLine - 0.6));
        }
      }

      if (p.instructions.hold) {
        target.x = target.x * 0.35 + p.tx * 0.65;
        target.y = target.y * 0.35 + p.ty * 0.65;
      }
    }

    // Separación de destinos tácticos: evita que varios compañeros busquen el mismo espacio.
    for (let i = 0; i < fieldPlayers.length; i++) {
      for (let j = i + 1; j < fieldPlayers.length; j++) {
        const a = fieldPlayers[i];
        const b = fieldPlayers[j];
        const ta = targets.get(a.id)!;
        const tb = targets.get(b.id)!;
        const spacing = context.attacking ? 4.5 : 3.2;

        const dx = tb.x - ta.x;
        const dy = tb.y - ta.y;
        const length = Math.hypot(dx, dy);

        if (length >= spacing) {
          continue;
        }

        const nx = length > 0.001 ? dx / length : 0;
        const ny = length > 0.001 ? dy / length : 1;
        const push = (spacing - length) * 0.5;

        if (!protectedPlayer(a)) {
          ta.x -= nx * push;
          ta.y -= ny * push;
        }
        if (!protectedPlayer(b)) {
          tb.x += nx * push;
          tb.y += ny * push;
        }
      }
    }

    for (const p of fieldPlayers) {
      if (protectedPlayer(p)) {
        continue;
      }

      const target = targets.get(p.id)!;
      p.tx = clamp(target.x, 0.7, 104.3);
      p.ty = clamp(target.y, 0.7, 67.3);

      if (context.attacking && context.ownerId !== undefined && p.line > 0) {
        p.tx = worldX(Math.min(relativeX(p.tx), context.offsideLine - 0.6));
      }
    }
  }
}
