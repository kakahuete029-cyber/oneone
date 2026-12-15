import type { MatchPlan, DirectorDecision, AdaptiveMatchDirector } from '../ai/AdaptiveMatchDirector';
import type { Difficulty, TacticalMemory, TacticalSettings } from '../ai/TacticalCoach';
import type { AdvancedStats } from '../analysis/MatchAnalytics';
import type { ProfessionalEngine } from '../ProfessionalEngine';
import { createAtmosphere, type WeatherType } from '../../sim/atmosphere';
import { FORMATIONS, setFormation } from '../../sim/physics';
import { applyIndividualTactic, ROLE_LABELS } from '../../sim/tacticalRoles';
import type {
  IndividualTactic,
  MatchOptions,
  MatchState,
  PlayerPersonality,
  PlayerStats,
  SetPiece,
  SetPieceKind,
  TacticIndex,
} from '../../sim/types';
import { SaveRepository } from './SaveRepository';

export interface SavedPlayerSnapshot {
  id: number;
  playerId: string;
  team: 0 | 1;
  i: number;
  n: number;
  name: string;
  role: string;
  line: number;
  x: number;
  y: number;
  hx: number;
  hy: number;
  tx: number;
  ty: number;
  vx: number;
  vy: number;
  keeper: boolean;
  max: number;
  skill: number;
  cool: number;
  stamina: number;
  dir: number;
  experience?: number;
  attr: { intelligence: number; positioning: number; agility: number };
  stats: PlayerStats;
  personality: PlayerPersonality;
  customTactic?: IndividualTactic;
}

export interface SavedBallSnapshot {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  spin: number;
  rot: number;
  ownerId: number | null;
  lastId: number | null;
  held: number;
  lock: number;
}

export interface SavedFlightSnapshot {
  kind: 'pass' | 'shot';
  fromId: number;
  type: string;
  startX: number;
  startY: number;
  quality?: number;
  assistId?: number | null;
  offsideIds?: number[];
  restartOrigin?: SetPieceKind;
  intendedReceiverId?: number;
  targetX?: number;
  targetY?: number;
  releasedAt?: number;
}

export interface SavedDirectorSnapshot {
  decisions: DirectorDecision[];
  nextEvaluation: number;
  lastPlan?: MatchPlan;
}

export interface MatchSaveData {
  score: [number, number];
  matchTime: number;
  shots: [number, number];
  passes: [number, number];
  possession: [number, number];
  dribbles: [number, number];
  powerShots: [number, number];
  formations: [string, string];
  tactic: TacticIndex;
  manual: boolean;
  difficulty: Difficulty;
  configurations: [TacticalSettings, TacticalSettings];
  memory: Record<string, TacticalMemory>;
  savedAtLabel: string;
  individualTactics?: {
    playerId: number;
    tactic: IndividualTactic;
  }[];
  snapshotVersion?: number;
  simTime?: number;
  speed?: number;
  lastTeam?: 0 | 1;
  possessionTeam?: 0 | 1;
  lostAt?: [number, number];
  wonAt?: [number, number];
  restart?: boolean;
  freeze?: number;
  lastAttackEmit?: [number, number];
  lastPassAssist?: { team: 0 | 1; playerId: number; time: number } | null;
  weather?: WeatherType;
  dynamicWeather?: boolean;
  options?: MatchOptions;
  ball?: SavedBallSnapshot;
  flight?: SavedFlightSnapshot | null;
  setPiece?: SetPiece | null;
  players?: SavedPlayerSnapshot[];
  analyticsTeams?: [AdvancedStats, AdvancedStats];
  director?: SavedDirectorSnapshot;
}

const VALID_DIFFICULTIES = new Set<Difficulty>(['easy', 'normal', 'hard', 'expert']);
const VALID_WEATHERS = new Set<WeatherType>(['clear', 'cloudy', 'rain', 'storm', 'snow', 'fog']);

function validNumber(value: unknown, min: number, max: number): boolean {
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;
}

function isFinitePair(value: unknown): value is [number, number] {
  return (
    Array.isArray(value) &&
    value.length === 2 &&
    typeof value[0] === 'number' &&
    Number.isFinite(value[0]) &&
    typeof value[1] === 'number' &&
    Number.isFinite(value[1])
  );
}

function validCounterPair(value: unknown): boolean {
  return isFinitePair(value) && value.every((n) => Number.isSafeInteger(n) && n >= 0);
}

function isTacticalConfig(value: unknown): value is TacticalSettings {
  if (!value || typeof value !== 'object') return false;
  const v = value as Record<string, unknown>;
  return (
    validNumber(v.mentality, -1, 1) &&
    validNumber(v.tempo, 0, 100) &&
    validNumber(v.width, 0, 100) &&
    validNumber(v.height, 0, 100) &&
    validNumber(v.pressure, 0, 100) &&
    validNumber(v.defensiveLine, 0, 100) &&
    validNumber(v.possession, 0, 100) &&
    validNumber(v.crosses, 0, 100) &&
    ['balanced', 'possession', 'direct', 'wide'].includes(v.style as string) &&
    ['mixed', 'short', 'direct'].includes(v.passing as string) &&
    ['zonal', 'individual'].includes(v.marking as string) &&
    ['all', 'own', 'middle', 'wide'].includes(v.pressureZone as string) &&
    typeof v.build === 'boolean' &&
    typeof v.counter === 'boolean' &&
    typeof v.wings === 'boolean' &&
    typeof v.counterpress === 'boolean' &&
    typeof v.doubleMark === 'boolean'
  );
}

function validIndividualTactics(value: unknown): boolean {
  if (value === undefined) return true;
  if (!Array.isArray(value) || value.length > 22) return false;
  const ids = new Set<number>();

  return value.every((item) => {
    if (
      !item ||
      !Number.isInteger(item.playerId) ||
      item.playerId < 1 ||
      item.playerId > 22 ||
      ids.has(item.playerId)
    ) {
      return false;
    }
    ids.add(item.playerId);
    const t = item.tactic;
    if (!t || typeof t !== 'object') return false;
    const unit = (n: unknown) => typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= 1;

    return (
      typeof t.role === 'string' &&
      Object.prototype.hasOwnProperty.call(ROLE_LABELS, t.role) &&
      ['defend', 'support', 'attack'].includes(t.duty) &&
      Number.isFinite(t.anchorX) &&
      t.anchorX >= 0 &&
      t.anchorX <= 105 &&
      Number.isFinite(t.anchorY) &&
      t.anchorY >= 0 &&
      t.anchorY <= 68 &&
      unit(t.freedom) &&
      unit(t.passingRisk) &&
      unit(t.forwardRuns)
    );
  });
}

function validPlayersSnapshot(players: unknown): boolean {
  if (players === undefined) return true;
  if (!Array.isArray(players) || players.length !== 22) return false;
  return players.every((p) => {
    if (!p || typeof p !== 'object') return false;
    const pl = p as Record<string, unknown>;
    return (
      Number.isInteger(pl.id) &&
      (pl.team === 0 || pl.team === 1) &&
      validNumber(pl.x, -5, 110) &&
      validNumber(pl.y, -5, 73) &&
      validNumber(pl.vx, -30, 30) &&
      validNumber(pl.vy, -30, 30) &&
      validNumber(pl.stamina, 0, 1) &&
      validNumber(pl.skill, 0.05, 1.2)
    );
  });
}

function validBallSnapshot(ball: unknown): boolean {
  if (ball === undefined) return true;
  if (!ball || typeof ball !== 'object') return false;
  const b = ball as Record<string, unknown>;
  return (
    validNumber(b.x, -10, 115) &&
    validNumber(b.y, -10, 78) &&
    validNumber(b.z, -1, 40) &&
    validNumber(b.vx, -80, 80) &&
    validNumber(b.vy, -80, 80) &&
    validNumber(b.vz, -50, 50)
  );
}

export function isValidMatchSave(data: unknown): data is MatchSaveData {
  if (!data || typeof data !== 'object') return false;
  const d = data as Record<string, unknown>;
  return (
    validCounterPair(d.score) &&
    typeof d.matchTime === 'number' &&
    Number.isFinite(d.matchTime) &&
    d.matchTime >= 0 &&
    d.matchTime <= 5400 &&
    validCounterPair(d.shots) &&
    validCounterPair(d.passes) &&
    isFinitePair(d.possession) &&
    d.possession.every((n) => n >= 0) &&
    validCounterPair(d.dribbles) &&
    validCounterPair(d.powerShots) &&
    Array.isArray(d.formations) &&
    d.formations.length === 2 &&
    typeof d.formations[0] === 'string' &&
    typeof d.formations[1] === 'string' &&
    Object.hasOwn(FORMATIONS, d.formations[0]) &&
    Object.hasOwn(FORMATIONS, d.formations[1]) &&
    (d.tactic === 0 || d.tactic === 1 || d.tactic === 2) &&
    typeof d.manual === 'boolean' &&
    typeof d.difficulty === 'string' &&
    VALID_DIFFICULTIES.has(d.difficulty as Difficulty) &&
    Array.isArray(d.configurations) &&
    d.configurations.length === 2 &&
    isTacticalConfig(d.configurations[0]) &&
    isTacticalConfig(d.configurations[1]) &&
    !!d.memory &&
    typeof d.memory === 'object' &&
    typeof d.savedAtLabel === 'string' &&
    validIndividualTactics(d.individualTactics) &&
    validPlayersSnapshot(d.players) &&
    validBallSnapshot(d.ball) &&
    (d.weather === undefined || VALID_WEATHERS.has(d.weather as WeatherType))
  );
}

export function createMatchSaveRepository(): SaveRepository<MatchSaveData> {
  return new SaveRepository<MatchSaveData>('once-contra-once-saves', 1, {}, isValidMatchSave);
}

export function extractMatchSave(
  state: MatchState,
  engine: ProfessionalEngine,
  director?: AdaptiveMatchDirector | null
): MatchSaveData {
  const mins = Math.floor(state.matchTime / 60);
  const secs = Math.floor(state.matchTime % 60);
  const clock = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  return {
    snapshotVersion: 2,
    score: [state.score[0], state.score[1]],
    matchTime: state.matchTime,
    simTime: state.simTime,
    speed: state.speed,
    shots: [state.shots[0], state.shots[1]],
    passes: [state.passes[0], state.passes[1]],
    possession: [state.possession[0], state.possession[1]],
    dribbles: [state.dribbles[0], state.dribbles[1]],
    powerShots: [state.powerShots[0], state.powerShots[1]],
    formations: [state.formations[0], state.formations[1]],
    tactic: state.tactic,
    manual: state.manual,
    difficulty: engine.getDifficulty(),
    configurations: [
      structuredClone(state.configurations[0]),
      structuredClone(state.configurations[1]),
    ],
    memory: engine.memory.serialize(),
    savedAtLabel: `${clock} · ${state.options?.homeId ?? 'MAD'} ${state.score[0]} - ${state.score[1]} ${state.options?.awayId ?? 'BCN'}`,
    individualTactics: state.players
      .filter((p) => Boolean(p.customTactic))
      .map((p) => ({
        playerId: p.id,
        tactic: structuredClone(p.customTactic!),
      })),
    lastTeam: state.lastTeam,
    possessionTeam: state.possessionTeam,
    lostAt: [state.lostAt[0], state.lostAt[1]],
    wonAt: [state.wonAt[0], state.wonAt[1]],
    restart: state.restart,
    freeze: state.freeze,
    lastAttackEmit: [state.lastAttackEmit[0], state.lastAttackEmit[1]],
    lastPassAssist: state.lastPassAssist ? { ...state.lastPassAssist } : null,
    weather: state.atmosphere?.weather ?? state.options?.weather ?? 'clear',
    dynamicWeather: state.atmosphere?.dynamic ?? state.options?.dynamicWeather ?? true,
    options: state.options ? structuredClone(state.options) : undefined,
    ball: {
      x: state.ball.x,
      y: state.ball.y,
      z: state.ball.z,
      vx: state.ball.vx,
      vy: state.ball.vy,
      vz: state.ball.vz,
      spin: state.ball.spin,
      rot: state.ball.rot,
      ownerId: state.ball.owner?.id ?? null,
      lastId: state.ball.last?.id ?? null,
      held: state.ball.held,
      lock: state.ball.lock,
    },
    flight: state.flight
      ? {
          kind: state.flight.kind,
          fromId: state.flight.from.id,
          type: state.flight.type,
          startX: state.flight.startX,
          startY: state.flight.startY,
          quality: state.flight.quality,
          assistId: state.flight.assistId,
          offsideIds: state.flight.offsideIds ? [...state.flight.offsideIds] : undefined,
          restartOrigin: state.flight.restartOrigin,
          intendedReceiverId: state.flight.intendedReceiverId,
          targetX: state.flight.targetX,
          targetY: state.flight.targetY,
          releasedAt: state.flight.releasedAt,
        }
      : null,
    setPiece: state.setPiece ? structuredClone(state.setPiece) : null,
    players: state.players.map((p) => ({
      id: p.id,
      playerId: p.playerId,
      team: p.team,
      i: p.i,
      n: p.n,
      name: p.name,
      role: p.role,
      line: p.line,
      x: p.x,
      y: p.y,
      hx: p.hx,
      hy: p.hy,
      tx: p.tx,
      ty: p.ty,
      vx: p.vx,
      vy: p.vy,
      keeper: p.keeper,
      max: p.max,
      skill: p.skill,
      cool: p.cool,
      stamina: p.stamina,
      dir: p.dir,
      experience: p.experience,
      attr: structuredClone(p.attr),
      stats: structuredClone(p.stats),
      personality: structuredClone(p.personality),
      customTactic: p.customTactic ? structuredClone(p.customTactic) : undefined,
    })),
    analyticsTeams: [
      structuredClone(engine.analytics.teams[0]),
      structuredClone(engine.analytics.teams[1]),
    ],
    director: director
      ? {
          decisions: [...director.getHistory()],
          nextEvaluation: state.matchTime + 150,
        }
      : undefined,
  };
}

export function applyMatchSave(
  state: MatchState,
  engine: ProfessionalEngine,
  save: MatchSaveData,
  director?: AdaptiveMatchDirector | null
): void {
  if (!isValidMatchSave(save)) {
    throw new Error('La partida contiene datos incompatibles.');
  }

  state.score = [save.score[0], save.score[1]];
  state.matchTime = save.matchTime;
  if (typeof save.simTime === 'number' && Number.isFinite(save.simTime)) {
    state.simTime = save.simTime;
  }
  if (typeof save.speed === 'number' && Number.isFinite(save.speed)) {
    state.speed = save.speed;
  }
  state.shots = [save.shots[0], save.shots[1]];
  state.passes = [save.passes[0], save.passes[1]];
  state.possession = [save.possession[0], save.possession[1]];
  state.dribbles = [save.dribbles[0], save.dribbles[1]];
  state.powerShots = [save.powerShots[0], save.powerShots[1]];
  state.tactic = save.tactic;
  state.manual = save.manual;
  state.finished = save.matchTime >= 5400;

  if (save.lastTeam === 0 || save.lastTeam === 1) state.lastTeam = save.lastTeam;
  if (save.possessionTeam === 0 || save.possessionTeam === 1) {
    state.possessionTeam = save.possessionTeam;
  }
  if (save.lostAt) state.lostAt = [save.lostAt[0], save.lostAt[1]];
  if (save.wonAt) state.wonAt = [save.wonAt[0], save.wonAt[1]];
  if (typeof save.restart === 'boolean') state.restart = save.restart;
  if (typeof save.freeze === 'number') state.freeze = save.freeze;
  if (save.lastAttackEmit) state.lastAttackEmit = [save.lastAttackEmit[0], save.lastAttackEmit[1]];
  if (save.lastPassAssist !== undefined) state.lastPassAssist = save.lastPassAssist;
  if (save.options) state.options = structuredClone(save.options);
  if (save.weather) {
    state.atmosphere = createAtmosphere(save.weather, save.dynamicWeather ?? true);
  }

  Object.assign(state.configurations[0], save.configurations[0]);
  Object.assign(state.configurations[1], save.configurations[1]);
  setFormation(state, 0, save.formations[0]);
  setFormation(state, 1, save.formations[1]);
  engine.setDifficulty(save.difficulty);
  engine.memory.restore(save.memory);

  if (save.players && save.players.length === 22) {
    for (const saved of save.players) {
      const target = state.players.find((pl) => pl.id === saved.id);
      if (!target) continue;
      target.playerId = saved.playerId;
      target.name = saved.name;
      target.n = saved.n;
      target.role = saved.role;
      target.line = saved.line;
      target.x = saved.x;
      target.y = saved.y;
      target.hx = saved.hx;
      target.hy = saved.hy;
      target.tx = saved.tx;
      target.ty = saved.ty;
      target.vx = saved.vx;
      target.vy = saved.vy;
      target.keeper = saved.keeper;
      target.max = saved.max;
      target.skill = saved.skill;
      target.cool = saved.cool;
      target.stamina = saved.stamina;
      target.dir = saved.dir;
      target.experience = saved.experience;
      target.attr = structuredClone(saved.attr);
      target.stats = structuredClone(saved.stats);
      target.personality = structuredClone(saved.personality);
      if (saved.customTactic) {
        applyIndividualTactic(target, saved.customTactic);
      } else {
        target.customTactic = undefined;
      }
    }
  } else if (save.individualTactics) {
    for (const item of save.individualTactics) {
      const p = state.players.find((player) => player.id === item.playerId);
      if (!p) continue;
      applyIndividualTactic(p, item.tactic);
    }
  }

  if (save.ball) {
    state.ball.x = save.ball.x;
    state.ball.y = save.ball.y;
    state.ball.z = save.ball.z;
    state.ball.vx = save.ball.vx;
    state.ball.vy = save.ball.vy;
    state.ball.vz = save.ball.vz;
    state.ball.spin = save.ball.spin;
    state.ball.rot = save.ball.rot;
    state.ball.held = save.ball.held;
    state.ball.lock = save.ball.lock;
    state.ball.owner =
      save.ball.ownerId !== null
        ? state.players.find((p) => p.id === save.ball!.ownerId) ?? null
        : null;
    state.ball.last =
      save.ball.lastId !== null
        ? state.players.find((p) => p.id === save.ball!.lastId) ?? null
        : null;
  }

  if (save.flight !== undefined) {
    if (save.flight) {
      const from = state.players.find((p) => p.id === save.flight!.fromId) ?? state.players[0];
      state.flight = {
        kind: save.flight.kind,
        from,
        type: save.flight.type,
        startX: save.flight.startX,
        startY: save.flight.startY,
        quality: save.flight.quality,
        assistId: save.flight.assistId,
        offsideIds: save.flight.offsideIds,
        restartOrigin: save.flight.restartOrigin,
        intendedReceiverId: save.flight.intendedReceiverId,
        targetX: save.flight.targetX,
        targetY: save.flight.targetY,
        releasedAt: save.flight.releasedAt,
      };
    } else {
      state.flight = null;
    }
  }

  if (save.setPiece !== undefined) {
    state.setPiece = save.setPiece ? structuredClone(save.setPiece) : null;
  }

  if (save.analyticsTeams) {
    Object.assign(engine.analytics.teams[0], save.analyticsTeams[0]);
    Object.assign(engine.analytics.teams[1], save.analyticsTeams[1]);
  }

  if (save.director && director) {
    director.reset();
    for (const dec of save.director.decisions) {
      engine.recordExternalDecision({
        minute: dec.minute,
        formation: dec.formation,
        settings: structuredClone(state.configurations[1]),
        confidence: engine.getCoachProfile().intelligence,
        reason: dec.reason,
      });
    }
  }

  state.reception = undefined;
  state.aiTimer = 0;
}
