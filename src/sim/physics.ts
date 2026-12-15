import type { TacticalSettings } from '../engine/ai/TacticalCoach';
import { announce, ballImpact, emitMatchEvent, emitSoundEvent, takeBall } from './actions';
import { offsideLine, tryFirstTouchAction, updateAI } from './ai';
import {
  createAtmosphere,
  isPointInRainPuddle,
  pickRandomWeather,
  updateAtmosphere,
  weatherOf,
} from './atmosphere';
import { integrateBallMotion } from './ballMotion';
import { clamp, dist, PI, rnd } from './math';
import { receptionTarget, updateReception } from './reception';
import { beginSetPiece, positionSetPiece, updateSetPiece } from './setPieces';
import type { EngineHooks, HudSnapshot, MatchState, Player, TeamColors } from './types';

export const TEAMS: readonly [TeamColors, TeamColors] = [
  { main: '#e52d49', dark: '#750e23', light: '#ff8291', text: '#fff' },
  { main: '#f0f5ff', dark: '#7794bb', light: '#fff', text: '#152a47' },
];

export const KEEPER_COLORS: readonly [TeamColors, TeamColors] = [
  { main: '#00bb96', dark: '#006b5a', light: '#78ffdc', text: '#fff' },
  { main: '#ffbb20', dark: '#a76100', light: '#fff49a', text: '#392300' },
];

// [x, y, shirtNumber, line] (line: 0=GK, 1=DEF, 2=MID, 3=ATT)
export const FORMATIONS: Record<string, readonly [number, number, number, number][]> = {
  '4-3-3': [
    [5, 34, 1, 0],
    [24, 8, 2, 1],
    [22, 25, 4, 1],
    [22, 43, 5, 1],
    [24, 60, 3, 1],
    [39, 34, 6, 2],
    [43, 18, 8, 2],
    [43, 50, 10, 2],
    [49, 9, 7, 3],
    [50, 34, 9, 3],
    [49, 59, 11, 3],
  ],
  '3-4-3': [
    [5, 34, 1, 0],
    [22, 17, 2, 1],
    [20, 34, 4, 1],
    [22, 51, 5, 1],
    [39, 8, 3, 2],
    [38, 25, 6, 2],
    [38, 43, 8, 2],
    [39, 60, 10, 2],
    [50, 12, 7, 3],
    [51, 34, 9, 3],
    [50, 56, 11, 3],
  ],
  '5-4-1': [
    [5, 34, 1, 0],
    [23, 8, 2, 1],
    [19, 21, 4, 1],
    [18, 34, 6, 1],
    [19, 47, 5, 1],
    [23, 60, 3, 1],
    [36, 12, 7, 2],
    [35, 27, 8, 2],
    [35, 41, 10, 2],
    [36, 56, 11, 2],
    [49, 34, 9, 3],
  ],
  '4-1-4-1': [
    [5, 34, 1, 0],
    [23, 8, 2, 1],
    [21, 25, 4, 1],
    [21, 43, 5, 1],
    [23, 60, 3, 1],
    [33, 34, 6, 2],
    [42, 10, 7, 2],
    [41, 26, 8, 2],
    [41, 42, 10, 2],
    [42, 58, 11, 2],
    [50, 34, 9, 3],
  ],
};

FORMATIONS['4-4-2'] = [
  [5, 34, 1, 0],
  [23, 8, 2, 1],
  [21, 25, 4, 1],
  [21, 43, 5, 1],
  [23, 60, 3, 1],
  [39, 9, 7, 2],
  [38, 26, 6, 2],
  [38, 42, 8, 2],
  [39, 59, 11, 2],
  [50, 25, 9, 3],
  [50, 43, 10, 3],
];

FORMATIONS['4-2-3-1'] = [
  [5, 34, 1, 0],
  [23, 8, 2, 1],
  [21, 25, 4, 1],
  [21, 43, 5, 1],
  [23, 60, 3, 1],
  [33, 25, 6, 2],
  [33, 43, 8, 2],
  [44, 10, 7, 2],
  [45, 34, 10, 2],
  [44, 58, 11, 2],
  [51, 34, 9, 3],
];

FORMATIONS['3-5-2'] = [
  [5, 34, 1, 0],
  [22, 17, 2, 1],
  [20, 34, 4, 1],
  [22, 51, 5, 1],
  [38, 7, 3, 2],
  [34, 34, 6, 2],
  [40, 22, 8, 2],
  [40, 46, 10, 2],
  [38, 61, 7, 2],
  [50, 25, 9, 3],
  [50, 43, 11, 3],
];

FORMATIONS['5-3-2'] = [
  [5, 34, 1, 0],
  [24, 7, 2, 1],
  [20, 21, 4, 1],
  [19, 34, 6, 1],
  [20, 47, 5, 1],
  [24, 61, 3, 1],
  [36, 19, 7, 2],
  [35, 34, 8, 2],
  [36, 49, 10, 2],
  [49, 25, 9, 3],
  [49, 43, 11, 3],
];

export const FORMATION = FORMATIONS['4-3-3'];

export const NAMES: readonly [string[], string[]] = [
  ['Santos', 'Ríos', 'Vidal', 'Costa', 'León', 'Pérez', 'Vega', 'Silva', 'Luna', 'Torres', 'Cruz'],
  ['Mora', 'López', 'Gil', 'Reyes', 'Soler', 'Díaz', 'Ortega', 'Navas', 'Paz', 'Bravo', 'Ruiz'],
];

export const ROLE_NAMES: readonly string[] = [
  'Portero',
  'Lateral derecho',
  'Central',
  'Central',
  'Lateral izquierdo',
  'Pivote',
  'Organizador',
  'Mediapunta',
  'Extremo derecho',
  'Delantero',
  'Extremo izquierdo',
];

export function createDefaultTacticalSettings(): TacticalSettings {
  return {
    mentality: 0,
    tempo: 55,
    width: 58,
    height: 50,
    pressure: 58,
    defensiveLine: 50,
    possession: 55,
    crosses: 55,
    style: 'balanced',
    passing: 'mixed',
    marking: 'zonal',
    pressureZone: 'all',
    build: true,
    counter: true,
    wings: true,
    counterpress: true,
    doubleMark: false,
  };
}

export function createPlayers(): Player[] {
  const players: Player[] = [];
  for (const team of [0, 1] as const) {
    FORMATION.forEach((f, i) => {
      const id = team * 11 + i + 1;
      const x = team ? 105 - f[0] : f[0];
      const y = team ? 68 - f[1] : f[1];
      const line = f[3];
      const agi = i === 0 ? 0.8 : rnd(0.65, 0.99);
      const intel = rnd(0.68, 0.98);
      const pos = rnd(0.7, 0.98);
      players.push({
        id,
        playerId: `${team === 0 ? 'MAD' : 'BCN'}-${f[2]}`,
        team,
        i,
        n: f[2],
        name: NAMES[team][i],
        role: ROLE_NAMES[i],
        line,
        x,
        y,
        hx: x,
        hy: y,
        tx: x,
        ty: y,
        vx: 0,
        vy: 0,
        keeper: i === 0,
        max: i === 0 ? 7.4 : rnd(7.5, 9),
        skill: rnd(0.78, 0.98),
        cool: 0,
        stamina: 1,
        dir: team ? PI : 0,
        instructions: {
          hold: line === 1 && Math.abs(f[1] - 34) < 15,
          run: line >= 3,
          cover: line === 1 || i === 5,
          space: line >= 2,
        },
        attr: {
          intelligence: intel,
          positioning: pos,
          agility: agi,
        },
        stats: {
          possession: 0,
          pressures: 0,
          shots: 0,
          goals: 0,
          distance: 0,
        },
        personality: {
          creativity: 0.7,
          aggression: 0.7,
          accuracy: 0.85,
          vision: 0.8,
          confidence: 0.8,
          dribbling: 0.75,
          reaction: 0.2,
          freedom: 1,
          positioning: pos,
        },
        phase: 0,
        frequency: 0.7,
        nextDecision: 0,
        nextRun: 2,
        runUntil: 0,
        runX: 0,
        runY: 0,
        dribbleUntil: 0,
        dribbleCooldown: 0,
        dribbleX: x,
        dribbleY: y,
        actionTime: 0,
        lastAction: 'Posición',
        passPreference: 0.7,
        attackPreference: 1,
        wanderX: 0,
        wanderY: 0,
        nextWander: 0,
        experience: rnd(0.45, 0.98),
      });
    });
  }
  initializeIndividuality(players);
  return players;
}

export function initializeIndividuality(players: Player[]): void {
  players.forEach((p) => {
    p.role = ROLE_NAMES[p.i];
    p.personality = {
      creativity: rnd(0.45, 1),
      aggression: rnd(0.35, 0.95),
      accuracy: rnd(0.72, 0.98),
      vision: rnd(0.65, 1),
      confidence: rnd(0.55, 0.98),
      dribbling: rnd(0.55, 0.97),
      reaction: rnd(0.09, 0.33),
      freedom: rnd(0.5, 1.5),
      positioning: p.attr.positioning,
    };

    if (p.i === 8 || p.i === 10) {
      p.personality.dribbling = rnd(0.86, 0.99);
      p.max = rnd(8.4, 9.5);
    }
    if (p.i === 9) {
      p.personality.accuracy = rnd(0.88, 0.99);
      p.personality.confidence = 0.96;
    }
    if (p.i === 5 || p.i === 6 || p.i === 7) {
      p.personality.vision = rnd(0.88, 0.99);
    }
    if (p.i === 2 || p.i === 3) {
      p.personality.aggression = rnd(0.72, 0.99);
    }

    p.phase = rnd(0, PI * 2);
    p.frequency = rnd(0.35, 1.15);
    p.nextDecision = 0;
    p.nextRun = rnd(1, 5);
    p.runUntil = 0;
    p.runX = 0;
    p.runY = 0;
    p.dribbleUntil = 0;
    p.dribbleCooldown = 0;
    p.dribbleX = p.x;
    p.dribbleY = p.y;
    p.actionTime = 0;
    p.lastAction = 'Posición';
    p.passPreference = rnd(0.4, 1);
    p.attackPreference = rnd(0.6, 1.3);
    p.wanderX = 0;
    p.wanderY = 0;
    p.nextWander = 0;
  });
}

export function setFormation(state: MatchState, team: 0 | 1, formationName: string): boolean {
  if (!Object.hasOwn(FORMATIONS, formationName)) {
    return false;
  }
  const layout = FORMATIONS[formationName];
  if (!layout) return false;
  state.formations[team] = formationName;

  const squad = state.players.filter((p) => p.team === team);
  layout.forEach((slot, idx) => {
    const p = squad[idx];
    if (!p) return;
    p.hx = team ? 105 - slot[0] : slot[0];
    p.hy = team ? 68 - slot[1] : slot[1];
    p.line = slot[3];
    p.customTactic = undefined;
    p.role = ROLE_NAMES[p.i];
    p.nextDecision = 0;
    p.runUntil = 0;
    p.instructions.hold = p.line === 1 && Math.abs(slot[1] - 34) < 15;
    p.instructions.run = p.line >= 3;
    p.instructions.cover = p.line === 1 || p.i === 5;
    p.instructions.space = p.line >= 2;
  });

  return true;
}

export function kickoff(state: MatchState, team: 0 | 1 = 0): void {
  state.celebration = null;
  state.players.forEach((p) => {
    p.x = p.hx;
    p.y = p.hy;
    p.vx = 0;
    p.vy = 0;
    p.tx = p.x;
    p.ty = p.y;
    p.cool = 0;
    if (p.animation?.type === 'celebrate') {
      p.animation = undefined;
    }
  });

  const striker = state.players.find((p) => p.team === team && p.n === 9)!;
  striker.x = 52.5 + (team ? 0.8 : -0.8);
  striker.y = 34;

  state.ball = {
    x: 52.5,
    y: 34,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    spin: 0,
    rot: 0,
    owner: striker,
    last: striker,
    held: 0,
    lock: 0,
  };

  state.selected = state.players.find((p) => p.team === 0 && p.n === 9) || null;
  state.moveTarget = null;
  state.trail = [];
  state.flight = null;
  state.reception = undefined;
  state.lastTeam = team;
  state.possessionTeam = team;
  state.lastPassAssist = null;
  beginSetPiece(state, team, 'kickoff', 52.5, 34, false);
}

function startGoalCelebration(
  state: MatchState,
  scoringTeam: 0 | 1,
  scorer: Player | null
): void {
  const concedingTeam = (1 - scoringTeam) as 0 | 1;
  const cornerY = (scorer?.y ?? state.ball.y) < 34 ? 10 : 58;
  const cornerX = clamp(
    (scorer?.x ?? (scoringTeam === 0 ? 94 : 11)) + (scoringTeam === 0 ? 2.5 : -2.5),
    7,
    98
  );
  const duration = 4.2;

  state.ball.owner = null;
  state.ball.vx *= 0.22;
  state.ball.vy *= 0.22;
  state.ball.vz = 0;
  state.ball.x = clamp(state.ball.x, -1.2, 106.2);
  state.flight = null;
  state.reception = undefined;
  state.setPiece = null;
  state.moveTarget = null;
  state.lastPassAssist = null;
  state.trail = [];

  state.celebration = {
    team: scoringTeam,
    concedingTeam,
    scorerId: scorer?.id ?? null,
    spot: { x: cornerX, y: cornerY },
    startedAt: state.simTime,
    endsAt: state.simTime + duration,
  };

  for (const p of state.players) {
    p.receiving = false;
    p.controlUntil = 0;
    p.firstTouchUntil = 0;
    if (p.team === scoringTeam) {
      p.animation = {
        type: 'celebrate',
        start: state.simTime,
        duration,
      };
    }
  }
}

export function createMatchState(hooks?: EngineHooks): MatchState {
  const players = createPlayers();
  const striker = players.find((p) => p.team === 0 && p.n === 9)!;
  const state: MatchState = {
    players,
    ball: {
      x: 52.5,
      y: 34,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      spin: 0,
      rot: 0,
      owner: striker,
      last: striker,
      held: 0,
      lock: 0,
    },
    score: [0, 0],
    shots: [0, 0],
    passes: [0, 0],
    possession: [0, 0],
    matchTime: 0,
    paused: false,
    speed: 1,
    manual: false,
    tactic: 1,
    selected: striker,
    aiTimer: 0,
    freeze: 0.8,
    finished: false,
    lastTeam: 0,
    possessionTeam: 0,
    simTime: 0,
    mouse: { x: 70, y: 34 },
    moveTarget: null,
    trail: [],
    effects: [],
    nets: [0, 0],
    netY: [34, 34],
    particles: [],
    dribbles: [0, 0],
    powerShots: [0, 0],
    formations: ['4-3-3', '4-3-3'],
    configurations: [createDefaultTacticalSettings(), createDefaultTacticalSettings()],
    lostAt: [-100, -100],
    wonAt: [-100, -100],
    restart: false,
    flight: null,
    lastPassAssist: null,
    lastAttackEmit: [-10, -10],
    lastNotice: null,
    noticeSeq: 0,
    hooks,
    atmosphere: createAtmosphere(pickRandomWeather(), true),
    setPiece: null,
    celebration: null,
  };
  kickoff(state, 0);
  announce(state, 'ONCE CONTRA ONCE · 3.0', 2200);
  return state;
}

export function restartMatch(state: MatchState): void {
  state.score = [0, 0];
  state.shots = [0, 0];
  state.passes = [0, 0];
  state.possession = [0, 0];
  state.matchTime = 0;
  state.paused = false;
  state.finished = false;
  state.simTime = 0;
  state.effects = [];
  state.particles = [];
  state.nets = [0, 0];
  state.netY = [34, 34];
  state.dribbles = [0, 0];
  state.powerShots = [0, 0];
  state.formations = ['4-3-3', '4-3-3'];
  state.configurations = [createDefaultTacticalSettings(), createDefaultTacticalSettings()];
  state.lostAt = [-100, -100];
  state.wonAt = [-100, -100];
  state.restart = false;
  state.flight = null;
  state.reception = undefined;
  state.lastPassAssist = null;
  state.lastAttackEmit = [-10, -10];
  state.atmosphere = createAtmosphere(
    state.options?.weather ?? pickRandomWeather(),
    state.options?.dynamicWeather ?? true
  );
  state.setPiece = null;
  state.celebration = null;
  state.aiTimer = 0;
  state.players = createPlayers();
  kickoff(state, 0);

  state.hooks?.onMatchReset?.();
  if (typeof window !== 'undefined' && !state.hooks?.onMatchReset) {
    window.dispatchEvent(new CustomEvent('oco:match-reset'));
  }

  emitSoundEvent(state, 'whistle-start', 14);
  announce(state, 'COMIENZA EL PARTIDO');
}

export function applyUserTacticPreset(state: MatchState, tacticIndex: 0 | 1 | 2): void {
  const cfg = state.configurations[0];
  if (tacticIndex === 0) {
    cfg.mentality = -1;
    cfg.tempo = 45;
    cfg.height = 35;
    cfg.defensiveLine = 34;
    cfg.pressure = 42;
    cfg.counterpress = false;
    cfg.counter = true;
  } else if (tacticIndex === 2) {
    cfg.mentality = 1;
    cfg.tempo = 78;
    cfg.height = 72;
    cfg.defensiveLine = 68;
    cfg.pressure = 80;
    cfg.counterpress = true;
    cfg.counter = true;
  } else {
    Object.assign(cfg, createDefaultTacticalSettings());
  }
}

export function movePlayers(state: MatchState, dt: number): void {
  const { players, ball } = state;
  for (const p of players) {
    p.cool = Math.max(0, p.cool - dt);
    const receive = receptionTarget(state, p);

    const controlling =
      state.ball.owner === p &&
      state.simTime < (p.controlUntil ?? 0) &&
      !(
        state.manual &&
        p.team === 0 &&
        state.selected === p &&
        state.moveTarget
      );

    const targetX = receive
      ? receive.x
      : controlling
        ? p.controlX ?? p.x
        : p.tx;

    const targetY = receive
      ? receive.y
      : controlling
        ? p.controlY ?? p.y
        : p.ty;

    const dx = targetX - p.x;
    const dy = targetY - p.y;
    const d = Math.hypot(dx, dy) || 0.001;
    let max = p.max * (0.84 + 0.16 * p.stamina) * weatherOf(state).movement;
    if (ball.owner === p) max *= 0.87;
    const closingDown =
      p.pressRole === 'Presión' || p.pressRole === 'Entrada' || p.pressRole === 'Contención';
    if (closingDown && p.stamina > 0.45 && ball.owner !== p) {
      max *= 1.07;
    }
    let desired = Math.min(max, Math.sqrt(17 * d));

    if (receive) {
      const order = state.reception?.orders[p.team];

      if (order) {
        const availableTime = Math.max(0.06, order.arrivalTime);
        const requiredSpeed = d / availableTime;
        const needsSprint = order.playerTime > order.arrivalTime - 0.16;

        if (needsSprint && d > 1.2) {
          desired = max;
        } else {
          desired = Math.min(max, Math.max(requiredSpeed, Math.sqrt(15 * d)));
        }

        // Frenar al llegar al lugar de recepción.
        if (d < 1.35) {
          desired = Math.min(desired, Math.sqrt(12 * d));
        }

        if (d < 0.18) {
          desired = 0;
        }
      }
    }

    if (controlling) {
      desired = Math.min(desired, 3.6);
    }

    let ax = (dx / d) * desired - p.vx;
    let ay = (dy / d) * desired - p.vy;

    const tacklingCarrier =
      p.pressRole === 'Presión' || p.pressRole === 'Entrada' || p.pressRole === 'Contención';
    for (const q of players) {
      if (p === q) continue;
      if (tacklingCarrier && ball.owner === q) continue;
      const sx = p.x - q.x;
      const sy = p.y - q.y;
      const squaredDistance = sx * sx + sy * sy;
      if (squaredDistance >= 5.29) continue;
      const sd = Math.sqrt(squaredDistance) || 0.01;
      if (sd < 2.3) {
        const sameTeam = p.team === q.team;
        const receivingPriority = Boolean(receive) && sameTeam;
        const strength =
          (2.3 - sd) *
          (receivingPriority ? 0.75 : sameTeam ? 2.4 : 1.25);
        ax += (sx / sd) * strength;
        ay += (sy / sd) * strength;
      }
    }

    const agilityFactor = 0.84 + p.attr.agility * 0.2;
    const maxChange = (p.keeper ? 17 : 12) * agilityFactor * weatherOf(state).movement * dt;
    const change = Math.hypot(ax, ay) || 0.001;
    const f = Math.min(1, maxChange / change);
    p.vx += ax * f;
    p.vy += ay * f;
    const v = Math.hypot(p.vx, p.vy);
    if (v > max) {
      p.vx *= max / v;
      p.vy *= max / v;
    }
    p.x = clamp(p.x + p.vx * dt, 0.25, 104.75);
    p.y = clamp(p.y + p.vy * dt, 0.25, 67.75);
    if (v > 0.3) p.dir = Math.atan2(p.vy, p.vx);
    p.stamina = clamp(p.stamina - v * dt * 0.00013, 0.4, 1);
    p.stats.distance = (p.stats.distance ?? 0) + v * dt;

    if (
      weatherOf(state).rain > 0 &&
      v > 3.6 &&
      state.particles.length < 180 &&
      isPointInRainPuddle(p.x, p.y) &&
      Math.random() < dt * 14
    ) {
      for (let s = 0; s < 2; s++) {
        const ang = Math.random() * PI * 2;
        const spd = rnd(0.8, 2.2);
        state.particles.push({
          x: p.x,
          y: p.y,
          z: 0.04,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          vz: rnd(1.0, 2.3),
          age: 0,
          life: rnd(0.18, 0.34),
          color: '#cdeeff',
        });
      }
    }
  }

  for (let i = 0; i < players.length; i++) {
    for (let j = i + 1; j < players.length; j++) {
      const p = players[i];
      const q = players[j];
      const dx = q.x - p.x;
      const dy = q.y - p.y;
      const squared = dx * dx + dy * dy;
      if (squared >= 1.48 * 1.48) continue;
      const d = Math.sqrt(squared);
      if (d < 1.48 && d > 0.001) {
        const push = (1.48 - d) * 0.5;
        p.x -= (dx / d) * push;
        p.y -= (dy / d) * push;
        q.x += (dx / d) * push;
        q.y += (dy / d) * push;

        p.x = clamp(p.x, 0.25, 104.75);
        q.x = clamp(q.x, 0.25, 104.75);
        p.y = clamp(p.y, 0.25, 67.75);
        q.y = clamp(q.y, 0.25, 67.75);
      }
    }
  }
}

export function restartPlay(
  state: MatchState,
  team: 0 | 1,
  x: number,
  y: number,
  text: string,
  keeper = false
): void {
  const kind = keeper
    ? 'goalKick'
    : text.includes('CÓRNER')
      ? 'corner'
      : text.includes('BANDA')
        ? 'throw'
        : text.includes('PENALTI')
          ? 'penalty'
          : text.includes('INDIRECTO')
            ? 'indirect'
            : 'freeKick';

  beginSetPiece(state, team, kind, x, y);
}

export function updateBall(state: MatchState, dt: number): void {
  const { ball, players } = state;
  const beforeScore0 = state.score[0];
  const beforeScore1 = state.score[1];
  const previousY = ball.y;
  const beforeVX = ball.vx;

  ball.lock = Math.max(0, ball.lock - dt);

  if (ball.owner) {
    const p = ball.owner;
    ball.held += dt;
    state.possession[p.team] += dt;
    p.stats.possession += dt;

    // Registrar ataques progresivos en campo rival cada >= 2.2s de posesión avanzada.
    const relX = p.team === 0 ? p.x : 105 - p.x;
    if (relX >= 68 && state.simTime - state.lastAttackEmit[p.team] >= 2.2) {
      state.lastAttackEmit[p.team] = state.simTime;
      emitMatchEvent(state, 'attack', p);
    }

    const v = Math.hypot(p.vx, p.vy);
    let a = v > 0.5 ? p.dir : p.team ? PI : 0;
    let touch = 0.82 + 0.23 * Math.sin(ball.held * 11);

    if (p.animation && p.dribbleUntil > state.simTime) {
      const u = clamp((state.simTime - p.animation.start) / p.animation.duration, 0, 1);
      switch (p.animation.type) {
        case 'double':
          a += Math.sin(u * PI * 4) * 0.92;
          touch *= 0.94;
          break;
        case 'feint':
          a += Math.sin(u * PI * 2) * 0.79;
          break;
        case 'cut':
          a += Math.sin(u * PI) * 0.63;
          touch *= 0.81;
          break;
        case 'turn':
          a += u * PI * 2;
          touch *= 0.78;
          break;
        case 'sprint':
          touch += Math.sin(u * PI) * 0.48;
          break;
      }
    }

    const tx = p.x + Math.cos(a) * touch;
    const ty = p.y + Math.sin(a) * touch;
    const factor = 1 - Math.exp(-19 * dt);
    ball.x += (tx - ball.x) * factor;
    ball.y += (ty - ball.y) * factor;
    ball.vx = p.vx;
    ball.vy = p.vy;
    ball.z = 0;
    ball.rot += v * dt * 2.7;

    for (const q of players) {
      const activeChallenger =
        q.keeper ||
        q.line === 1 ||
        q.pressRole === 'Presión' ||
        q.pressRole === 'Entrada' ||
        q.pressRole === 'Contención';
      const minHeld = activeChallenger ? 0.1 : 0.22;
      if (q.team === p.team || q.cool > 0 || ball.held < minHeld) continue;
      const d = dist(q, ball);
      const tackleReach = q.keeper
        ? 2
        : q.pressRole === 'Entrada' || q.pressRole === 'Presión'
          ? 1.62
          : activeChallenger
            ? 1.52
            : 1.3;
      const tackleRate = q.keeper
        ? 11
        : q.pressRole === 'Entrada' || q.pressRole === 'Presión'
          ? 7.2
          : activeChallenger
            ? 5.8
            : 3.4;
      if (d < tackleReach && Math.random() < dt * tackleRate * q.skill) {
        const approachAngle = Math.atan2(q.y - p.y, q.x - p.x);
        const fromBehind = Math.cos(approachAngle - p.dir) < -0.35;
        const relativeSpeed = Math.hypot(q.vx - p.vx, q.vy - p.vy);
        const foulRisk = clamp(
          0.025 +
            q.personality.aggression * 0.045 +
            (fromBehind ? 0.09 : 0) +
            Math.max(0, relativeSpeed - 7) * 0.009 -
            q.skill * 0.018,
          0.015,
          0.24
        );

        if (!q.keeper && Math.random() < foulRisk) {
          emitMatchEvent(state, 'foul', q, {
            victimId: p.id,
            fromBehind,
            relativeSpeed,
          });
          emitSoundEvent(state, 'whistle-foul', 16);
          const progress = p.team === 0 ? p.x : 105 - p.x;
          const penalty = progress > 88.5 && p.y > 13.84 && p.y < 54.16;
          beginSetPiece(
            state,
            p.team,
            penalty ? 'penalty' : 'freeKick',
            penalty ? (p.team === 0 ? 94 : 11) : p.x,
            penalty ? 34 : p.y
          );
          return;
        }

        p.cool = 0.45;
        takeBall(state, q);
        break;
      }
    }
  } else {
    const v = Math.hypot(ball.vx, ball.vy);
    const beforeVZ = ball.vz;
    integrateBallMotion(ball, dt, state.simTime, weatherOf(state));
    const rainWeather = weatherOf(state);
    const inPuddle = rainWeather.rain > 0 && isPointInRainPuddle(ball.x, ball.y);
    if (ball.z === 0 && beforeVZ < -1.8 && ball.vz > 0) {
      emitSoundEvent(state, 'bounce', Math.abs(beforeVZ) * 3.5);
      if (inPuddle && state.particles.length < 200) {
        for (let s = 0; s < 7; s++) {
          const ang = (s / 7) * PI * 2 + rnd(-0.2, 0.2);
          const spd = rnd(1.2, 3.4);
          state.particles.push({
            x: ball.x,
            y: ball.y,
            z: 0.05,
            vx: Math.cos(ang) * spd,
            vy: Math.sin(ang) * spd,
            vz: rnd(1.4, 3.3),
            age: 0,
            life: rnd(0.24, 0.44),
            color: '#d4f2ff',
          });
        }
      }
    }
    if (inPuddle && ball.z < 0.14 && v > 3.5) {
      const puddleDrag = Math.max(0.9, 1 - dt * 1.45 * rainWeather.rain);
      ball.vx *= puddleDrag;
      ball.vy *= puddleDrag;
      if (state.particles.length < 180 && Math.random() < dt * 26) {
        const ang = Math.atan2(-ball.vy, -ball.vx) + rnd(-0.9, 0.9);
        const spd = rnd(1.0, 2.8);
        state.particles.push({
          x: ball.x,
          y: ball.y,
          z: 0.04,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          vz: rnd(1.1, 2.4),
          age: 0,
          life: rnd(0.2, 0.36),
          color: '#bfe8ff',
        });
      }
    }

    ball.rot += v * dt * 2.2;

    const activeShotFlight = state.flight?.kind === 'shot' ? state.flight : null;
    if (ball.lock <= 0 || activeShotFlight) {
      let candidate: Player | null = null;
      let best = Infinity;
      for (const p of players) {
        if (p.cool > 0) continue;
        if (ball.lock > 0 && (!activeShotFlight || activeShotFlight.from.team === p.team)) {
          continue;
        }
        const d = dist(p, ball);
        const blockingShot =
          Boolean(activeShotFlight) &&
          activeShotFlight!.from.team !== p.team &&
          (p.line === 1 ||
            p.pressRole === 'Entrada' ||
            p.pressRole === 'Presión' ||
            p.pressRole === 'Contención');
        const reach = p.keeper ? 1.95 : blockingShot ? 1.32 : 1.02;
        const maxHeight = p.keeper ? 2.45 : blockingShot ? 1.85 : 1.25;
        if (d < reach && ball.z < maxHeight && d < best) {
          candidate = p;
          best = d;
        }
      }
      if (candidate) {
        const p = candidate;
        const currentFlight = state.flight;

        if (
          currentFlight?.kind === 'pass' &&
          currentFlight.from.team === p.team &&
          currentFlight.offsideIds?.includes(p.id)
        ) {
          emitMatchEvent(state, 'offside', p, {
            passerId: currentFlight.from.id,
          });

          beginSetPiece(
            state,
            p.team === 0 ? 1 : 0,
            'indirect',
            clamp(p.x, 1, 104),
            clamp(p.y, 1, 67)
          );

          return;
        }

        const weatherControl = weatherOf(state).control;
        const passReception =
          state.flight?.kind === 'pass' &&
          state.flight.from.team === p.team &&
          state.flight.from.id !== p.id;

        const relativeSpeed = Math.hypot(ball.vx - p.vx, ball.vy - p.vy);

        const technicalControl =
          p.skill * 0.38 +
          p.attr.agility * 0.20 +
          p.attr.intelligence * 0.16 +
          p.personality.accuracy * 0.16 +
          (p.experience ?? 0.65) * 0.10;

        const fatiguePenalty = (1 - p.stamina) * 0.11;

        const speedPenalty =
          Math.max(0, relativeSpeed - 8) *
          (passReception ? 0.008 : 0.014);

        const preparedControl = p.receiving ? 0.065 : 0;

        const chance = p.keeper
          ? clamp((0.89 - v * 0.0035) * weatherControl, 0.48, 0.96)
          : clamp(
              (
                technicalControl +
                (passReception ? 0.085 : 0.015) +
                preparedControl -
                fatiguePenalty -
                speedPenalty
              ) * weatherControl,
              0.25,
              0.988
            );
        if (Math.random() < chance) {
          if (p.keeper && v > 13) announce(state, '¡PARADÓN!', 950);
          takeBall(state, p);
        } else {
          if (p.keeper && v > 11 && state.flight?.kind === 'shot' && state.flight.from.team !== p.team) {
            emitMatchEvent(state, 'save', p, {
              shotPlayerId: state.flight.from.id,
              shotType: state.flight.type,
            });
          }
          if (p.keeper && v > 6) {
            ballImpact(state, 'save', v, 'save-parry');
          } else if (v > 9) {
            ballImpact(state, 'control', v * 0.85);
          }
          const dx = ball.x - p.x;
          const dy = ball.y - p.y;
          const d = Math.hypot(dx, dy) || 1;
          const ndx = dx / d;
          const ndy = dy / d;
          const dot = ball.vx * ndx + ball.vy * ndy;
          if (dot < 0) {
            ball.vx = (ball.vx - 1.55 * dot * ndx) * 0.67;
            ball.vy = (ball.vy - 1.55 * dot * ndy) * 0.67;
          }
          ball.vz = Math.max(ball.vz, rnd(0.5, 2.7));
          if (passReception && relativeSpeed < 17) {
            ball.vx *= 0.48;
            ball.vy *= 0.48;
            ball.vz = Math.min(ball.vz, 1.05);
          }

          state.reception = undefined;
          state.aiTimer = 0;

          ball.last = p;
          ball.lock = passReception && relativeSpeed < 14 ? 0.09 : 0.13;
          p.cool = passReception && relativeSpeed < 14 ? 0.14 : 0.28;
        }
      }
    }
  }

  let hitPostThisStep = false;
  // Colisiones con los postes y el larguero.
  for (const gx of [0, 105]) {
    for (const gy of [30.34, 37.66]) {
      const dx = ball.x - gx;
      const dy = ball.y - gy;
      const d = Math.hypot(dx, dy);
      if (d < 0.21 && d > 0.001 && ball.z < 2.5) {
        const nx = dx / d;
        const ny = dy / d;
        const dot = ball.vx * nx + ball.vy * ny;
        if (dot < 0) {
          ball.owner = null;
          ball.vx -= 1.78 * dot * nx;
          ball.vy -= 1.78 * dot * ny;
          ball.x = gx + nx * 0.22;
          ball.y = gy + ny * 0.22;
          ballImpact(state, 'post', Math.hypot(beforeVX, ball.vy));
          hitPostThisStep = true;
          announce(state, '¡AL POSTE!', 950);
        }
      }
    }
    if (Math.abs(ball.x - gx) < 0.18 && Math.abs(ball.y - 34) < 3.66 && Math.abs(ball.z - 2.44) < 0.18) {
      ball.owner = null;
      ball.vx = gx === 0 ? Math.abs(ball.vx) * 0.7 : -Math.abs(ball.vx) * 0.7;
      ball.vz = -Math.abs(ball.vz) * 0.65;
      ball.x = gx === 0 ? 0.2 : 104.8;
      ballImpact(state, 'post', Math.hypot(beforeVX, ball.vy));
      hitPostThisStep = true;
      announce(state, '¡AL LARGUERO!', 950);
    }
  }

  if (ball.x < 0 || ball.x > 105) {
    const attack: 0 | 1 = ball.x > 105 ? 0 : 1;
    if (Math.abs(ball.y - 34) < 3.66 && ball.z < 2.44) {
      state.score[attack] += 1;
      const shot = state.flight?.kind === 'shot' ? state.flight : null;

      const scorer =
        shot && shot.from.team === attack
          ? shot.from
          : ball.last?.team === attack
            ? ball.last
            : null;

      if (scorer) {
        scorer.stats.goals += 1;

        emitMatchEvent(state, 'goal', scorer, {
          assistId: shot?.assistId ?? null,
        });
      } else if (ball.last) {
        emitMatchEvent(state, 'ownGoal', ball.last, { scoringTeam: attack });
      } else {
        emitMatchEvent(state, 'unattributedGoal', players[attack * 11], {
          scoringTeam: attack,
          player: -1,
        });
      }
      emitSoundEvent(state, 'goal', 25);
      announce(
        state,
        '¡GOOOOOOL!  ' +
          (attack === 0
            ? state.options?.homeName ?? 'MADRID'
            : state.options?.awayName ?? 'BARCELONA'),
        3400
      );
      startGoalCelebration(state, attack, scorer);
    } else {
      if (state.flight?.kind === 'pass') {
        emitMatchEvent(state, 'passFailed', state.flight.from, {
          originX: state.flight.startX,
          originY: state.flight.startY,
          destinationX: clamp(ball.x, 0, 105),
          destinationY: clamp(ball.y, 0, 68),
        });
        state.flight = null;
      }
      const last = ball.last ? ball.last.team : state.lastTeam;
      if (last === attack) {
        restartPlay(state, (1 - attack) as 0 | 1, attack === 0 ? 99.5 : 5.5, 34, 'SAQUE DE PUERTA', true);
      } else {
        restartPlay(state, attack, attack === 0 ? 104.5 : 0.5, ball.y < 34 ? 0.6 : 67.4, 'CÓRNER');
      }
    }
  } else if (ball.y < 0 || ball.y > 68) {
    if (state.flight?.kind === 'pass') {
      emitMatchEvent(state, 'passFailed', state.flight.from, {
        originX: state.flight.startX,
        originY: state.flight.startY,
        destinationX: clamp(ball.x, 0, 105),
        destinationY: clamp(ball.y, 0, 68),
      });
      state.flight = null;
    }
    const team = (1 - (ball.last ? ball.last.team : state.lastTeam)) as 0 | 1;
    restartPlay(state, team, clamp(ball.x, 2, 103), ball.y < 0 ? 0.6 : 67.4, 'SAQUE DE BANDA');
  }

  if (state.score[0] > beforeScore0) {
    state.nets[1] = 1;
    state.netY[1] = previousY;
  }
  if (state.score[1] > beforeScore1) {
    state.nets[0] = 1;
    state.netY[0] = previousY;
  }
  if (!hitPostThisStep && !ball.owner && Math.abs(beforeVX) > 10 && beforeVX * ball.vx < 0 && (ball.x < 1 || ball.x > 104)) {
    ballImpact(state, 'post', Math.abs(beforeVX));
  }
}

export function updateEffects(state: MatchState, dt: number): void {
  state.effects.forEach((e) => {
    e.age += dt;
  });
  state.effects = state.effects.filter((e) => e.age < e.duration);

  for (const p of state.particles) {
    p.age += dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.z += p.vz * dt;
    p.vz -= 8 * dt;
  }
  state.particles = state.particles.filter((p) => p.age < p.life);

  state.nets[0] = Math.max(0, state.nets[0] - dt * 0.85);
  state.nets[1] = Math.max(0, state.nets[1] - dt * 0.85);

  for (const player of state.players) {
    const animation = player.animation;
    if (!animation) continue;
    if (state.simTime < animation.start + animation.duration) continue;

    if (['feint', 'cut', 'double', 'turn', 'sprint'].includes(animation.type)) {
      emitMatchEvent(state, 'dribbleEnd', player, {
        variant: animation.type,
        retained: state.ball.owner === player,
      });
    }
    player.animation = undefined;
  }
}

export function simulateStep(state: MatchState, dt: number): void {
  if (state.finished) {
    updateEffects(state, dt);
    return;
  }

  state.simTime += dt;
  updateEffects(state, dt);
  updateAtmosphere(state, dt);

  if (state.freeze > 0) {
    state.freeze = Math.max(0, state.freeze - dt);
    return;
  }

  if (state.celebration && state.matchTime < 5399.9) {
    const cel = state.celebration;
    integrateBallMotion(state.ball, dt, state.simTime, weatherOf(state));
    state.ball.vx *= 0.92;
    state.ball.vy *= 0.92;
    state.ball.x = clamp(state.ball.x, -1.6, 106.6);
    state.ball.y = clamp(state.ball.y, 30.6, 37.4);

    const teamMateCount = { n: 0 };
    for (const p of state.players) {
      if (p.team === cel.team) {
        if (p.keeper) {
          // El portero celebra saltando y animando desde su mitad de campo
          p.tx = p.team === 0 ? 32 : 73;
          p.ty = 34;
        } else if (p.id === cel.scorerId) {
          p.tx = cel.spot.x;
          p.ty = cel.spot.y;
        } else {
          const idx = teamMateCount.n++;
          const angle = (idx / 9) * PI * 2 + cel.startedAt * 0.5;
          const radius = 1.7 + (idx % 3) * 0.75;
          p.tx = clamp(cel.spot.x + Math.cos(angle) * radius, 2, 103);
          p.ty = clamp(cel.spot.y + Math.sin(angle) * radius, 2, 66);
        }
        p.lastAction = '¡Celebrando gol!';
      } else {
        p.tx = p.n === 9 ? 52.5 + (p.team ? 1.5 : -1.5) : p.hx;
        p.ty = p.n === 9 ? 34 : p.hy;
      }
    }

    movePlayers(state, dt);

    const stepPayload = {
      dt,
      simTime: state.simTime,
      matchTime: state.matchTime,
      score: state.score,
      players: state.players,
      ball: state.ball,
      possessionTeam: state.possessionTeam,
      configurations: state.configurations,
      formations: state.formations,
      offsideLines: [offsideLine(state, 0), offsideLine(state, 1)] as [number, number],
    };
    state.hooks?.onSimulationStep?.(stepPayload);
    if (typeof window !== 'undefined' && !state.hooks?.onSimulationStep) {
      window.dispatchEvent(new CustomEvent('oco:simulation-step', { detail: stepPayload }));
    }

    if (state.simTime >= cel.endsAt) {
      kickoff(state, cel.concedingTeam);
    }
    return;
  }

  if (state.setPiece && state.matchTime < 5399.9) {
    positionSetPiece(state);
    movePlayers(state, dt);
    updateSetPiece(state);
    state.matchTime = Math.min(5399.9, state.matchTime + dt);

    const stepPayload = {
      dt,
      simTime: state.simTime,
      matchTime: state.matchTime,
      score: state.score,
      players: state.players,
      ball: state.ball,
      possessionTeam: state.possessionTeam,
      configurations: state.configurations,
      formations: state.formations,
      offsideLines: [offsideLine(state, 0), offsideLine(state, 1)] as [number, number],
    };
    state.hooks?.onSimulationStep?.(stepPayload);
    if (typeof window !== 'undefined' && !state.hooks?.onSimulationStep) {
      window.dispatchEvent(new CustomEvent('oco:simulation-step', { detail: stepPayload }));
    }
    return;
  }

  state.restart = false;
  state.matchTime += dt * 7.5;
  if (state.matchTime >= 5400) {
    state.matchTime = 5400;
    state.finished = true;
    state.paused = true;
    emitSoundEvent(state, 'whistle-end', 18);

    state.hooks?.onMatchFinished?.();
    if (typeof window !== 'undefined' && !state.hooks?.onMatchFinished) {
      window.dispatchEvent(
        new CustomEvent('oco:match-finished', {
          detail: {
            matchTime: state.matchTime,
            simTime: state.simTime,
            score: [...state.score],
          },
        })
      );
    }

    announce(state, `FINAL · ${state.score[0]} — ${state.score[1]}`, 60000);
    return;
  }

  state.aiTimer -= dt;
  if (state.aiTimer <= 0) {
    updateAI(state);
    state.aiTimer = 0.12;
  }

  updateReception(state);

  movePlayers(state, dt);
  updateBall(state, dt);

  if (state.ball.owner && state.simTime <= (state.ball.owner.firstTouchUntil ?? -1)) {
    tryFirstTouchAction(state, state.ball.owner);
  }

  if (state.ball.owner) {
    updateReception(state);
  }

  const stepPayload = {
    dt,
    simTime: state.simTime,
    matchTime: state.matchTime,
    score: state.score,
    players: state.players,
    ball: state.ball,
    possessionTeam: state.possessionTeam,
    configurations: state.configurations,
    formations: state.formations,
    offsideLines: [offsideLine(state, 0), offsideLine(state, 1)] as [number, number],
  };

  state.hooks?.onSimulationStep?.(stepPayload);
  if (typeof window !== 'undefined' && !state.hooks?.onSimulationStep) {
    window.dispatchEvent(new CustomEvent('oco:simulation-step', { detail: stepPayload }));
  }
}

export function getHudSnapshot(state: MatchState): HudSnapshot {
  const mins = Math.floor(state.matchTime / 60);
  const secs = Math.floor(state.matchTime % 60);
  const clock = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  const total = state.possession[0] + state.possession[1];
  const possA = total ? Math.round((state.possession[0] / total) * 100) : 50;

  return {
    clock,
    scoreA: state.score[0],
    scoreB: state.score[1],
    possA,
    possB: 100 - possA,
    shotsA: state.shots[0],
    shotsB: state.shots[1],
    passesA: state.passes[0],
    passesB: state.passes[1],
    velocityKmh: Math.round(Math.hypot(state.ball.vx, state.ball.vy, state.ball.vz) * 3.6),
    heightMeters: state.ball.z.toFixed(2),
    paused: state.paused,
    finished: state.finished,
    manual: state.manual,
    tactic: state.tactic,
    speed: state.speed,
    dribblesA: state.dribbles[0],
    dribblesB: state.dribbles[1],
    formationA: state.formations[0],
    formationB: state.formations[1],
  };
}
