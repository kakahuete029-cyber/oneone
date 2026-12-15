import type { TacticalSettings } from '../engine/ai/TacticalCoach';
import type { EngineStep, MatchEvent, TacticalStep } from '../engine/ProfessionalEngine';
import type { Atmosphere, WeatherType } from './atmosphere';

export interface Vec2 {
  x: number;
  y: number;
}

export type TacticalRole =
  | 'goalkeeper'
  | 'sweeperKeeper'
  | 'central'
  | 'ballPlayingDefender'
  | 'fullback'
  | 'wingback'
  | 'anchor'
  | 'playmaker'
  | 'boxToBox'
  | 'attackingMidfielder'
  | 'winger'
  | 'insideForward'
  | 'falseNine'
  | 'striker'
  | 'targetMan';

export type TacticalDuty = 'defend' | 'support' | 'attack';

export interface IndividualTactic {
  role: TacticalRole;
  duty: TacticalDuty;
  anchorX: number;
  anchorY: number;
  freedom: number;
  passingRisk: number;
  forwardRuns: number;
}

export interface ReceptionOrder {
  playerId: number;
  team: 0 | 1;
  x: number;
  y: number;
  arrivalTime: number;
  playerTime: number;
  mode: 'receive' | 'intercept' | 'recover';
}

export interface ReceptionState {
  nextUpdate: number;
  orders: [ReceptionOrder | null, ReceptionOrder | null];
  previousReceiver?: number;
}

export type SetPieceKind =
  | 'kickoff'
  | 'throw'
  | 'corner'
  | 'goalKick'
  | 'freeKick'
  | 'penalty'
  | 'indirect';

export interface SetPiece {
  kind: SetPieceKind;
  team: 0 | 1;
  playerId: number;
  x: number;
  y: number;
  started: number;
  readyAt: number;
  deadline: number;
  targets: {
    playerId: number;
    x: number;
    y: number;
    wall: boolean;
  }[];
}

export interface CelebrationState {
  team: 0 | 1;
  concedingTeam: 0 | 1;
  scorerId: number | null;
  spot: Vec2;
  startedAt: number;
  endsAt: number;
}

export interface PlayerAnimation {
  type: ShotType | DribbleType | 'celebrate';
  start: number;
  duration: number;
}

export interface MatchOptions {
  homeId: string;
  awayId: string;
  homeName: string;
  awayName: string;
  weather: WeatherType;
  dynamicWeather: boolean;
}

export interface ProjectedPoint {
  x: number;
  y: number;
  s: number;
}

export interface TeamColors {
  main: string;
  dark: string;
  light: string;
  text: string;
}

export interface PlayerPersonality {
  creativity: number;
  aggression: number;
  accuracy: number;
  vision: number;
  confidence: number;
  dribbling: number;
  reaction: number;
  freedom: number;
  positioning: number;
}

export interface PlayerStats {
  possession: number;
  pressures: number;
  shots: number;
  goals: number;
  distance?: number;
}

export interface Player {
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
  pressRole?: string;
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
  stats: PlayerStats;
  personality: PlayerPersonality;
  phase: number;
  frequency: number;
  nextDecision: number;
  nextRun: number;
  runUntil: number;
  runX: number;
  runY: number;
  dribbleUntil: number;
  dribbleCooldown: number;
  dribbleX: number;
  dribbleY: number;
  actionTime: number;
  lastAction: string;
  passPreference: number;
  attackPreference: number;
  wanderX: number;
  wanderY: number;
  nextWander: number;
  animation?: PlayerAnimation;
  nextPressureEvent?: number;
  experience?: number;
  customTactic?: IndividualTactic;
  receiving?: boolean;
  controlUntil?: number;
  controlX?: number;
  controlY?: number;
  firstTouchUntil?: number;
}

export interface Ball {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  spin: number;
  rot: number;
  owner: Player | null;
  last: Player | null;
  held: number;
  lock: number;
}

export type ImpactType =
  | 'pass'
  | 'long'
  | 'shot'
  | 'power'
  | 'dribble'
  | 'save'
  | 'control'
  | 'post';

export type PassType =
  | 'normal'
  | 'short'
  | 'through'
  | 'long'
  | 'cross'
  | 'switch'
  | 'fast';

export type ShotType =
  | 'normal'
  | 'power'
  | 'placed'
  | 'curve'
  | 'low'
  | 'chip'
  | 'long';

export type DribbleType = 'feint' | 'cut' | 'turn' | 'double' | 'sprint';

export interface ImpactEffect {
  x: number;
  y: number;
  z: number;
  age: number;
  duration: number;
  size: number;
  color: string;
  type: ImpactType;
}

export interface Particle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  life: number;
  color: string;
}

export interface FlightInfo {
  kind: 'pass' | 'shot';
  from: Player;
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

export type MatchSoundKind =
  | 'pass'
  | 'long'
  | 'shot'
  | 'power'
  | 'dribble'
  | 'control'
  | 'save-catch'
  | 'save-parry'
  | 'post'
  | 'bounce'
  | 'whistle-start'
  | 'whistle-foul'
  | 'whistle-end'
  | 'goal';

export interface MatchSoundEvent {
  kind: MatchSoundKind;
  power: number;
  x: number;
  y: number;
  z: number;
  simTime: number;
  spin?: number;
}

export interface EngineHooks {
  onSimulationStep?: (step: EngineStep) => void;
  onTacticalStep?: (step: TacticalStep) => void;
  onMatchEvent?: (event: MatchEvent) => void;
  onSoundEvent?: (event: MatchSoundEvent) => void;
  onMatchFinished?: () => void;
  onMatchReset?: () => void;
}

export type TacticIndex = 0 | 1 | 2;

export type PitchOverlayMode =
  | 'none'
  | 'space'
  | 'heatmap'
  | 'passNetwork'
  | 'shots'
  | 'pressureZones'
  | 'all';

export interface MatchState {
  players: Player[];
  ball: Ball;
  score: [number, number];
  shots: [number, number];
  passes: [number, number];
  possession: [number, number];
  matchTime: number;
  paused: boolean;
  speed: number;
  manual: boolean;
  tactic: TacticIndex;
  selected: Player | null;
  aiTimer: number;
  freeze: number;
  finished: boolean;
  lastTeam: 0 | 1;
  possessionTeam: 0 | 1;
  simTime: number;
  mouse: Vec2;
  moveTarget: Vec2 | null;
  trail: Vec2[];
  effects: ImpactEffect[];
  nets: [number, number];
  netY: [number, number];
  particles: Particle[];
  dribbles: [number, number];
  powerShots: [number, number];
  formations: [string, string];
  configurations: [TacticalSettings, TacticalSettings];
  lostAt: [number, number];
  wonAt: [number, number];
  restart: boolean;
  flight: FlightInfo | null;
  lastPassAssist: { team: 0 | 1; playerId: number; time: number } | null;
  lastAttackEmit: [number, number];
  lastNotice: { id: number; text: string; ms: number } | null;
  noticeSeq: number;
  hooks?: EngineHooks;
  atmosphere?: Atmosphere;
  setPiece?: SetPiece | null;
  celebration?: CelebrationState | null;
  options?: MatchOptions;
  reception?: ReceptionState;
}

export interface HudSnapshot {
  clock: string;
  scoreA: number;
  scoreB: number;
  possA: number;
  possB: number;
  shotsA: number;
  shotsB: number;
  passesA: number;
  passesB: number;
  velocityKmh: number;
  heightMeters: string;
  paused: boolean;
  finished: boolean;
  manual: boolean;
  tactic: TacticIndex;
  speed: number;
  dribblesA: number;
  dribblesB: number;
  formationA: string;
  formationB: string;
}
