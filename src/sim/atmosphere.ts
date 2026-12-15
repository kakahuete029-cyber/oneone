import { getClub } from '../data/clubs';
import type { AdvancedStats } from '../engine/analysis/MatchAnalytics';
import { clamp, H, PI, project, W } from './math';
import type { MatchState, Player, Vec2 } from './types';

export type WeatherType = 'clear' | 'cloudy' | 'rain' | 'storm' | 'snow' | 'fog';

export interface ClimateBadge {
  icon: string;
  tempLabel: string;
  description: string;
  shortLabel: string;
}

export function climateBadgeForWeather(weather: WeatherType): ClimateBadge {
  switch (weather) {
    case 'snow':
      return {
        icon: '❄️',
        tempLabel: '-3°C',
        description: 'Nevada intensa',
        shortLabel: '-3°C · Nevada intensa',
      };
    case 'storm':
      return {
        icon: '⛈️',
        tempLabel: '9°C',
        description: 'Lluvia intensa',
        shortLabel: '9°C · Lluvia intensa',
      };
    case 'rain':
      return {
        icon: '🌧️',
        tempLabel: '11°C',
        description: 'Lluvia',
        shortLabel: '11°C · Lluvia',
      };
    case 'cloudy':
      return {
        icon: '⛅',
        tempLabel: '16°C',
        description: 'Nublado',
        shortLabel: '16°C · Nublado',
      };
    case 'fog':
      return {
        icon: '🌫️',
        tempLabel: '7°C',
        description: 'Niebla densa',
        shortLabel: '7°C · Niebla',
      };
    default:
      return {
        icon: '☀️',
        tempLabel: '22°C',
        description: 'Despejado',
        shortLabel: '22°C · Despejado',
      };
  }
}

export function computeLivePlayerRating(player: Player, ind?: AdvancedStats): string {
  const passes = ind?.completedPasses ?? 0;
  const defActions = (ind?.defensiveActions ?? 0) + (ind?.recoveries ?? 0);
  const saves = ind?.saves ?? 0;
  const xg = ind?.xg ?? 0;
  const errors = ind?.defensiveErrorsLeadingToShot ?? 0;
  const goals = player.stats.goals;
  const shots = player.stats.shots;
  const raw =
    6.5 +
    goals * 1.05 +
    (shots > 0 ? 0.12 : 0) +
    Math.min(1.1, passes * 0.032) +
    Math.min(0.9, defActions * 0.085) +
    Math.min(1.2, saves * 0.28) +
    Math.min(0.65, xg * 0.4) -
    errors * 0.45 -
    (1 - clamp(player.stamina, 0, 1)) * 0.35;
  return clamp(raw, 5.0, 9.9).toFixed(1);
}

export function buildOrganicPuddlePolygon(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  phase: number,
  segments = 40
): Vec2[] {
  const pts: Vec2[] = [];
  for (let j = 0; j < segments; j++) {
    const a = (j / segments) * PI * 2;
    const irregular =
      1 +
      Math.sin(a * 3 + phase) * 0.17 +
      Math.cos(a * 7 + phase) * 0.09 +
      Math.sin(a * 11 + phase * 0.5) * 0.05;
    pts.push({
      x: cx + Math.cos(a) * rx * irregular,
      y: cy + Math.sin(a) * ry * irregular,
    });
  }
  return pts;
}

export interface WeatherSettings {
  label: string;
  rain: number;
  snow: number;
  fog: number;
  darkness: number;
  groundDrag: number;
  control: number;
  movement: number;
  wind: number;
}

export const WEATHER: Record<WeatherType, WeatherSettings> = {
  clear: {
    label: 'Despejado',
    rain: 0,
    snow: 0,
    fog: 0,
    darkness: 0,
    groundDrag: 1,
    control: 1,
    movement: 1,
    wind: 0,
  },
  cloudy: {
    label: 'Nublado',
    rain: 0,
    snow: 0,
    fog: 0.025,
    darkness: 0.09,
    groundDrag: 1,
    control: 1,
    movement: 1,
    wind: 0.04,
  },
  rain: {
    label: 'Lluvia',
    rain: 0.68,
    snow: 0,
    fog: 0.03,
    darkness: 0.14,
    groundDrag: 0.91,
    control: 0.975,
    movement: 0.985,
    wind: 0.11,
  },
  storm: {
    label: 'Lluvia intensa',
    rain: 1,
    snow: 0,
    fog: 0.06,
    darkness: 0.22,
    groundDrag: 0.86,
    control: 0.95,
    movement: 0.965,
    wind: 0.2,
  },
  snow: {
    label: 'Nieve',
    rain: 0,
    snow: 1,
    fog: 0.045,
    darkness: 0.07,
    groundDrag: 1.15,
    control: 0.96,
    movement: 0.955,
    wind: 0.08,
  },
  fog: {
    label: 'Niebla',
    rain: 0,
    snow: 0,
    fog: 0.16,
    darkness: 0.05,
    groundDrag: 1,
    control: 1,
    movement: 1,
    wind: 0.02,
  },
};

export function pickRandomWeather(month?: number, rng: () => number = Math.random): WeatherType {
  const isWinter = month === 12 || month === 1 || month === 2;
  const pool: WeatherType[] = isWinter
    ? ['clear', 'clear', 'cloudy', 'cloudy', 'rain', 'rain', 'storm', 'snow', 'snow', 'fog']
    : ['clear', 'clear', 'clear', 'cloudy', 'cloudy', 'rain', 'rain', 'storm', 'snow', 'fog'];
  const idx = Math.floor(clamp(rng(), 0, 0.999999) * pool.length);
  return pool[idx];
}

export interface Atmosphere {
  weather: WeatherType;
  dynamic: boolean;
  nextChange: number;
  crowdEnergy: [number, number];
  flareUntil: [number, number];
  lastScore: [number, number];
  lastShots: [number, number];
  flashBurstUntil: number;
}

export function createAtmosphere(
  weather: WeatherType = pickRandomWeather(),
  dynamic = true
): Atmosphere {
  return {
    weather,
    dynamic,
    nextChange: 85 + Math.random() * 115,
    crowdEnergy: [0.42, 0.36],
    flareUntil: [-1, -1],
    lastScore: [0, 0],
    lastShots: [0, 0],
    flashBurstUntil: -1,
  };
}

export function weatherOf(state: MatchState): WeatherSettings {
  return WEATHER[state.atmosphere?.weather ?? 'clear'];
}

export function updateAtmosphere(state: MatchState, dt: number): void {
  const atmosphere = state.atmosphere;
  if (!atmosphere) return;

  for (const team of [0, 1] as const) {
    const scoring = state.score[team] > atmosphere.lastScore[team];
    const shooting = state.shots[team] > atmosphere.lastShots[team];
    if (scoring) {
      atmosphere.crowdEnergy[team] = 1;
      atmosphere.flareUntil[team] = state.simTime + 9.5;
      atmosphere.flashBurstUntil = state.simTime + 4.5;
    } else if (shooting) {
      atmosphere.crowdEnergy[team] = Math.max(atmosphere.crowdEnergy[team], 0.82);
      atmosphere.flashBurstUntil = Math.max(atmosphere.flashBurstUntil, state.simTime + 1.6);
    }
    atmosphere.lastScore[team] = state.score[team];
    atmosphere.lastShots[team] = state.shots[team];

    const progress = team === 0 ? state.ball.x : 105 - state.ball.x;
    const inBox = progress > 85 && Math.abs(state.ball.y - 34) < 20;
    const target = inBox
      ? 0.78
      : state.possessionTeam === team && progress > 72
        ? 0.65
        : team === 0
          ? 0.36
          : 0.28;
    atmosphere.crowdEnergy[team] +=
      (target - atmosphere.crowdEnergy[team]) * (1 - Math.exp(-dt * 0.55));
  }

  if (atmosphere.dynamic && state.simTime >= atmosphere.nextChange) {
    const transitions: Record<WeatherType, WeatherType[]> = {
      clear: ['clear', 'cloudy', 'rain'],
      cloudy: ['cloudy', 'clear', 'rain', 'fog', 'snow'],
      rain: ['rain', 'cloudy', 'storm', 'clear'],
      storm: ['storm', 'rain', 'cloudy'],
      snow: ['snow', 'cloudy', 'snow'],
      fog: ['fog', 'cloudy', 'clear'],
    };
    const options = transitions[atmosphere.weather];
    atmosphere.weather = options[Math.floor(Math.random() * options.length)];
    atmosphere.nextChange = state.simTime + 95 + Math.random() * 145;
  }
}

function hash(index: number): number {
  const n = Math.sin(index * 127.1 + 311.7) * 43758.5453;
  return n - Math.floor(n);
}

function modulo(value: number, maximum: number): number {
  return ((value % maximum) + maximum) % maximum;
}

function bowlBoundsAtY(screenY: number): { left: number; right: number } {
  const t = clamp((screenY - 158) / 528, 0, 1);
  return {
    left: 200 - 110 * t,
    right: 1240 + 110 * t,
  };
}

interface CrowdSeat {
  x: number;
  y: number;
  team: 0 | 1;
  speed: number;
  phase: number;
  waveX: number;
  colorIndex: number;
  scarf: boolean;
}

const CROWD_BUCKETS: CrowdSeat[][][] = [[[], [], [], []], [[], [], [], []]];
for (let i = 0; i < 1650; i++) {
  const sector = i % 10;
  let x = 0;
  let y = 0;
  let team: 0 | 1 = 0;

  if (sector < 4) {
    // North Stand (two tiers below roof truss overhang)
    x = 24 + hash(i * 3 + 1) * (W - 48);
    const tierTop = i % 2 === 0;
    y = tierTop ? 33 + hash(i * 5 + 20) * 20 : 68 + hash(i * 5 + 21) * 40;
    team = y <= 115 && x < 150 ? 1 : 0;
  } else if (sector < 6) {
    // South Stand
    x = 24 + hash(i * 3 + 2) * (W - 48);
    y = 746 + hash(i * 5 + 31) * 86;
    team = x < 92 && y < 765 ? 1 : 0;
  } else if (sector < 8) {
    // West Away Stand (behind left goal)
    y = 164 + hash(i * 5 + 41) * 530;
    const bounds = bowlBoundsAtY(y);
    x = 8 + hash(i * 3 + 4) * Math.max(24, bounds.left - 34);
    team = 1;
  } else {
    // East Home Stand (behind right goal)
    y = 164 + hash(i * 5 + 51) * 530;
    const bounds = bowlBoundsAtY(y);
    const startX = bounds.right + 28;
    x = startX + hash(i * 3 + 5) * Math.max(24, W - 8 - startX);
    team = 0;
  }

  const colorIndex = Math.min(3, Math.floor(hash(i + 9) * 4));
  CROWD_BUCKETS[team][colorIndex].push({
    x,
    y,
    team,
    speed: 3.4 + hash(i + 70) * 2.4,
    phase: hash(i + 33) * PI * 2,
    waveX: x * 0.014 + y * 0.008,
    colorIndex,
    scarf: hash(i + 99) > 0.74,
  });
}

// Stadium flags positioned on North, South, West (away) and East (home) ends
interface StandFlag {
  x: number;
  y: number;
  team: 0 | 1;
  len: number;
  phase: number;
}
const STAND_FLAGS: StandFlag[] = [
  // North Home Stand
  ...Array.from({ length: 10 }, (_, i) => ({
    x: 225 + i * 112,
    y: i % 2 === 0 ? 52 : 106,
    team: 0 as const,
    len: 22 + (i % 3) * 4,
    phase: i * 0.9,
  })),
  // South Home Stand
  ...Array.from({ length: 8 }, (_, i) => ({
    x: 170 + i * 162,
    y: 794,
    team: 0 as const,
    len: 20 + (i % 2) * 5,
    phase: i * 1.1 + 2,
  })),
  // West Away Ultras Stand (dense waving flags!)
  ...Array.from({ length: 7 }, (_, i) => {
    const y = 215 + i * 74;
    const bounds = bowlBoundsAtY(y);
    return {
      x: Math.max(18, bounds.left - 58),
      y,
      team: 1 as const,
      len: 24 + (i % 2) * 5,
      phase: i * 0.7 + 1.4,
    };
  }),
  // East Home Ultras Stand
  ...Array.from({ length: 7 }, (_, i) => {
    const y = 215 + i * 74;
    const bounds = bowlBoundsAtY(y);
    return {
      x: Math.min(W - 34, bounds.right + 42),
      y,
      team: 0 as const,
      len: 24 + (i % 2) * 5,
      phase: i * 0.8 + 0.5,
    };
  }),
];

const CAMERA_FLASHES = Array.from({ length: 54 }, (_, i) => {
  const top = i % 3 !== 0;
  const x = 35 + hash(i * 19 + 7) * (W - 70);
  const y = top
    ? 22 + hash(i * 23 + 11) * 90
    : 748 + hash(i * 29 + 13) * 80;
  return {
    x,
    y,
    offset: hash(i * 37 + 3),
    freq: 1.4 + hash(i * 41 + 5) * 1.8,
  };
});

// Rain Puddles in field coordinates (meters) — placed in realistic worn/low pitch regions
export interface PitchPuddle {
  x: number;
  y: number;
  rx: number;
  ry: number;
  rot: number;
  lobeDx: number;
  lobeDy: number;
  seed: number;
}

export const RAIN_PUDDLES: readonly PitchPuddle[] = [
  { x: 14.5, y: 11.2, rx: 3.1, ry: 1.8, rot: 0.25, lobeDx: 1.4, lobeDy: 0.5, seed: 0.11 },
  { x: 18.8, y: 56.5, rx: 3.4, ry: 2.0, rot: -0.22, lobeDx: -1.3, lobeDy: 0.6, seed: 0.27 },
  { x: 29.0, y: 21.5, rx: 2.7, ry: 1.5, rot: 0.14, lobeDx: 1.1, lobeDy: -0.4, seed: 0.43 },
  { x: 33.4, y: 48.2, rx: 3.2, ry: 1.7, rot: -0.31, lobeDx: 1.2, lobeDy: 0.4, seed: 0.59 },
  { x: 41.2, y: 8.6, rx: 2.9, ry: 1.6, rot: 0.18, lobeDx: -1.1, lobeDy: 0.5, seed: 0.72 },
  { x: 46.8, y: 60.2, rx: 3.5, ry: 1.9, rot: -0.15, lobeDx: 1.3, lobeDy: -0.5, seed: 0.84 },
  { x: 52.0, y: 26.8, rx: 2.4, ry: 1.35, rot: 0.3, lobeDx: 0.9, lobeDy: 0.35, seed: 0.19 },
  { x: 58.6, y: 42.4, rx: 2.8, ry: 1.55, rot: -0.25, lobeDx: -1.0, lobeDy: 0.4, seed: 0.36 },
  { x: 65.4, y: 12.4, rx: 3.3, ry: 1.85, rot: 0.22, lobeDx: 1.2, lobeDy: -0.4, seed: 0.51 },
  { x: 71.5, y: 54.8, rx: 3.0, ry: 1.7, rot: -0.18, lobeDx: -1.1, lobeDy: -0.45, seed: 0.66 },
  { x: 78.2, y: 22.0, rx: 2.6, ry: 1.5, rot: 0.1, lobeDx: 1.0, lobeDy: 0.4, seed: 0.79 },
  { x: 85.8, y: 57.6, rx: 3.3, ry: 1.8, rot: -0.28, lobeDx: -1.2, lobeDy: 0.5, seed: 0.92 },
  { x: 90.4, y: 10.5, rx: 2.9, ry: 1.65, rot: 0.2, lobeDx: 1.1, lobeDy: 0.35, seed: 0.08 },
  { x: 7.2, y: 38.5, rx: 2.2, ry: 1.3, rot: -0.1, lobeDx: 0.8, lobeDy: -0.35, seed: 0.47 },
  { x: 97.8, y: 29.8, rx: 2.3, ry: 1.35, rot: 0.16, lobeDx: -0.8, lobeDy: 0.35, seed: 0.63 },
];

export function isPointInRainPuddle(x: number, y: number): boolean {
  for (const pd of RAIN_PUDDLES) {
    const dx = (x - pd.x) / pd.rx;
    const dy = (y - pd.y) / pd.ry;
    if (dx * dx + dy * dy <= 1) return true;
  }
  return false;
}

const SNOW_DRIFTS = Array.from({ length: 42 }, (_, i) => ({
  x: 4 + hash(i * 13 + 5) * 97,
  y: 3 + hash(i * 17 + 9) * 62,
  rx: 7 + hash(i * 29 + 3) * 14,
  ry: 4 + hash(i * 31 + 7) * 8,
  alpha: 0.2 + hash(i * 43 + 11) * 0.24,
}));

const TRAMPLED_PATCHES = [
  { x: 5.5, y: 34, rx: 6.5, ry: 8.5, alpha: 0.45 },
  { x: 99.5, y: 34, rx: 6.5, ry: 8.5, alpha: 0.45 },
  { x: 11, y: 34, rx: 2.2, ry: 2.2, alpha: 0.5 },
  { x: 94, y: 34, rx: 2.2, ry: 2.2, alpha: 0.5 },
  { x: 52.5, y: 34, rx: 8.5, ry: 7.5, alpha: 0.36 },
  { x: 32, y: 24, rx: 5.2, ry: 4.0, alpha: 0.25 },
  { x: 73, y: 44, rx: 5.2, ry: 4.0, alpha: 0.25 },
  { x: 46, y: 50, rx: 4.8, ry: 3.5, alpha: 0.22 },
  { x: 59, y: 18, rx: 4.8, ry: 3.5, alpha: 0.22 },
];

const RAIN_DROPS = Array.from({ length: 760 }, (_, i) => {
  const depth = hash(i + 91);
  return {
    x0: hash(i + 32) * W,
    y0: hash(i + 13) * H,
    depth,
    speed: 440 + depth * 540,
    length: 7 + depth * 15,
    width: 0.4 + depth * 0.85,
  };
});

const RAIN_SPLASHES = Array.from({ length: 64 }, (_, i) => {
  const point = project(hash(i + 140) * 105, hash(i + 251) * 68);
  return {
    x: point.x,
    y: point.y,
    offset: hash(i),
  };
});

const SNOW_BUCKETS: { x0: number; y0: number; depth: number; r: number; freqOffset: number }[][] = [
  [],
  [],
  [],
  [],
];
for (let i = 0; i < 420; i++) {
  const depth = hash(i + 143);
  const bucket = Math.min(3, Math.floor(depth * 4));
  SNOW_BUCKETS[bucket].push({
    x0: hash(i + 11) * W,
    y0: hash(i + 23) * H,
    depth,
    r: 0.7 + depth * 1.75,
    freqOffset: i,
  });
}

function hexToRgbTuple(hex: string): string {
  if (!hex || !hex.startsWith('#') || hex.length < 7) return '255,90,60';
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  if (r > 230 && g > 230 && b > 230) return '255,196,64';
  return `${r},${g},${b}`;
}

function resolveCrowdTeamPalettes(state: MatchState): [string[], string[]] {
  const home = state.options ? getClub(state.options.homeId) : null;
  const away = state.options ? getClub(state.options.awayId) : null;
  const normalize = (c: string | undefined, fb: string) => {
    if (!c) return fb;
    return c;
  };
  const h1 = normalize(home?.primary, '#f5c418');
  const h2 = normalize(home?.secondary, '#cbd5e1');
  const a1 = normalize(away?.primary, '#ef3b52');
  const a2 = normalize(away?.secondary, '#fca5a5');
  return [
    [h1, h2, '#f8fafc', '#cbd5e1'],
    [a1, a2, '#f8fafc', '#cbd5e1'],
  ];
}

function drawFlare(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  time: number,
  rgbTuple: string
): void {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  const flicker = 0.87 + Math.sin(time * 14) * 0.08 + Math.sin(time * 27) * 0.04;
  const radius = 56 * flicker;
  const glow = ctx.createRadialGradient(x, y, 0, x, y, radius);
  glow.addColorStop(0, `rgba(${rgbTuple},.92)`);
  glow.addColorStop(0.28, `rgba(${rgbTuple},.44)`);
  glow.addColorStop(1, `rgba(${rgbTuple},0)`);
  ctx.fillStyle = glow;
  ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);

  ctx.fillStyle = '#fff8dc';
  ctx.beginPath();
  ctx.arc(x, y, 3.4 * flicker, 0, PI * 2);
  ctx.fill();

  ctx.globalCompositeOperation = 'source-over';

  for (let i = 0; i < 11; i++) {
    const phase = modulo(time * 0.42 + i / 11, 1);
    const px = x + Math.sin(time * 1.9 + i * 4) * 10 + phase * 26;
    const py = y - phase * 68;
    const size = 6 + phase * 22;
    const smoke = ctx.createRadialGradient(px, py, 0, px, py, size);
    smoke.addColorStop(0, `rgba(${rgbTuple},${0.22 * (1 - phase)})`);
    smoke.addColorStop(0.6, `rgba(232,236,244,${0.14 * (1 - phase)})`);
    smoke.addColorStop(1, 'rgba(220,225,235,0)');
    ctx.fillStyle = smoke;
    ctx.fillRect(px - size, py - size, size * 2, size * 2);
  }

  ctx.restore();
}

export function drawLivingCrowd(ctx: CanvasRenderingContext2D, state: MatchState): void {
  const atmosphere = state.atmosphere;
  if (!atmosphere) return;
  const time = state.simTime;
  const colors = resolveCrowdTeamPalettes(state);

  ctx.save();

  // Animated fans across all 4 stands in team colors with raised scarves
  for (const team of [0, 1] as const) {
    const energy = atmosphere.crowdEnergy[team];
    ctx.globalAlpha = 0.56 + energy * 0.36;
    const amp = 1.6 + energy * 5.6;

    for (let c = 0; c < 4; c++) {
      ctx.fillStyle = colors[team][c];
      const seats = CROWD_BUCKETS[team][c];
      ctx.beginPath();
      for (let i = 0; i < seats.length; i++) {
        const s = seats[i];
        const wave = Math.sin(time * 2.4 - s.waveX) * 0.5 + 0.5;
        const raw = Math.sin(time * s.speed + s.phase);
        const jump = raw > 0 ? raw * (amp + wave * 1.8) : 0;
        const sy = s.y - jump;
        ctx.rect(s.x, sy, 2.7, 3.6);
        if (s.scarf && energy > 0.38) {
          const scarfWiggle = Math.sin(time * 7 + s.phase) * (energy > 0.65 ? 1.5 : 0.6);
          ctx.rect(s.x - 2.4, sy - 2.3 + scarfWiggle * 0.4, 7.2, 1.4);
        }
      }
      ctx.fill();
    }
  }

  ctx.globalAlpha = 1;

  // Giant waving flags around all 4 stands
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  for (const f of STAND_FLAGS) {
    ctx.moveTo(f.x, f.y);
    ctx.lineTo(f.x, f.y - 23);
  }
  ctx.stroke();

  for (const team of [0, 1] as const) {
    const energy = atmosphere.crowdEnergy[team];
    const teamFlags = STAND_FLAGS.filter((f) => f.team === team);

    ctx.fillStyle = colors[team][0];
    ctx.beginPath();
    for (const f of teamFlags) {
      for (let j = 0; j < f.len; j += 3) {
        const movement = Math.sin(time * (4.6 + energy * 2.4) + j * 0.25 + f.phase) * (2.0 + energy * 2.2);
        ctx.rect(f.x + j, f.y - 23 + movement, 3.3, 6.2);
      }
    }
    ctx.fill();

    ctx.fillStyle = colors[team][2];
    ctx.beginPath();
    for (const f of teamFlags) {
      for (let j = 0; j < f.len; j += 3) {
        const movement = Math.sin(time * (4.6 + energy * 2.4) + j * 0.25 + f.phase) * (2.0 + energy * 2.2);
        ctx.rect(f.x + j, f.y - 17 + movement, 3.3, 5.2);
      }
    }
    ctx.fill();
  }

  // Stadium camera flashes during exciting attacks, shots, and celebrations
  const flashIntensity =
    time < atmosphere.flashBurstUntil
      ? 0.95
      : Math.max(atmosphere.crowdEnergy[0], atmosphere.crowdEnergy[1]) > 0.6
        ? 0.55
        : 0.22;
  if (flashIntensity > 0.2) {
    ctx.fillStyle = '#ffffff';
    for (let i = 0; i < CAMERA_FLASHES.length; i++) {
      const fl = CAMERA_FLASHES[i];
      const pulse = modulo(time * fl.freq + fl.offset, 1);
      if (pulse < 0.085 * flashIntensity) {
        ctx.globalAlpha = (1 - pulse / (0.085 * flashIntensity)) * 0.9;
        ctx.beginPath();
        ctx.arc(fl.x, fl.y, 2.3, 0, PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }

  // Team-colored celebration flares in each supporter end
  const homeClub = state.options ? getClub(state.options.homeId) : null;
  const awayClub = state.options ? getClub(state.options.awayId) : null;
  const flareRgb: [string, string] = [
    hexToRgbTuple(homeClub?.primary ?? '#f59e0b'),
    hexToRgbTuple(awayClub?.primary ?? '#ef4444'),
  ];

  for (const team of [0, 1] as const) {
    if (state.simTime < atmosphere.flareUntil[team]) {
      const spots =
        team === 0
          ? [
              { x: 1370, y: 270 },
              { x: 1385, y: 420 },
              { x: 1365, y: 560 },
              { x: 760, y: 92 },
              { x: 990, y: 88 },
            ]
          : [
              { x: 52, y: 260 },
              { x: 44, y: 410 },
              { x: 56, y: 560 },
              { x: 96, y: 175 },
            ];
      spots.forEach((sp, i) => drawFlare(ctx, sp.x, sp.y, time + i * 0.7, flareRgb[team]));
    }
  }

  ctx.restore();
}

function clipPitchBoundary(ctx: CanvasRenderingContext2D): void {
  const pitchPoints = [project(0, 0), project(105, 0), project(105, 68), project(0, 68)];
  ctx.beginPath();
  pitchPoints.forEach((p, i) => {
    if (i === 0) ctx.moveTo(p.x, p.y);
    else ctx.lineTo(p.x, p.y);
  });
  ctx.closePath();
  ctx.clip();
}

function drawPitchLinesOverlay(ctx: CanvasRenderingContext2D, alpha: number): void {
  const strokeSeg = (x1: number, y1: number, x2: number, y2: number) => {
    const a = project(x1, y1);
    const b = project(x2, y2);
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
  };
  const strokeBox = (x: number, y: number, w: number, h: number) => {
    strokeSeg(x, y, x + w, y);
    strokeSeg(x + w, y, x + w, y + h);
    strokeSeg(x + w, y + h, x, y + h);
    strokeSeg(x, y + h, x, y);
  };

  ctx.save();
  ctx.strokeStyle = `rgba(255, 255, 255, ${alpha})`;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  strokeBox(0, 0, 105, 68);
  strokeSeg(52.5, 0, 52.5, 68);
  strokeBox(0, 13.84, 16.5, 40.32);
  strokeBox(0, 24.84, 5.5, 18.32);
  strokeBox(88.5, 13.84, 16.5, 40.32);
  strokeBox(99.5, 24.84, 5.5, 18.32);
  ctx.stroke();

  // Center circle
  ctx.beginPath();
  for (let i = 0; i <= 72; i++) {
    const t = (PI * 2 * i) / 72;
    const p = project(52.5 + 9.15 * Math.cos(t), 34 + 9.15 * Math.sin(t));
    if (i === 0) ctx.moveTo(p.x, p.y);
    else ctx.lineTo(p.x, p.y);
  }
  ctx.stroke();
  ctx.restore();
}

function tracePolygon(ctx: CanvasRenderingContext2D, pts: ReadonlyArray<Vec2>): void {
  if (pts.length === 0) return;
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) {
    ctx.lineTo(pts[i].x, pts[i].y);
  }
  ctx.closePath();
}

function drawRainPuddles(ctx: CanvasRenderingContext2D, rain: number, simTime: number): void {
  ctx.save();
  clipPitchBoundary(ctx);

  // Wet darkened turf glaze across pitch
  ctx.fillStyle = `rgba(6, 22, 18, ${0.15 * rain})`;
  ctx.fillRect(0, 0, W, H);

  for (let idx = 0; idx < RAIN_PUDDLES.length; idx++) {
    const pd = RAIN_PUDDLES[idx];
    const center = project(pd.x, pd.y);
    const edgeX = project(pd.x + pd.rx * rain, pd.y);
    const edgeY = project(pd.x, pd.y + pd.ry * rain);
    const pxRx = Math.max(8, Math.abs(edgeX.x - center.x));
    const pxRy = Math.max(3.6, Math.abs(edgeY.y - center.y) * 0.84);
    const phase = pd.seed * PI * 2;

    const outerPts = buildOrganicPuddlePolygon(
      center.x,
      center.y,
      pxRx * 1.18,
      pxRy * 1.18,
      phase,
      36
    );
    const puddlePts = buildOrganicPuddlePolygon(center.x, center.y, pxRx, pxRy, phase, 44);

    // 1. Soft damp grass margin around the irregular puddle
    tracePolygon(ctx, outerPts);
    ctx.fillStyle = `rgba(6, 24, 15, ${0.28 * rain})`;
    ctx.fill();

    // 2. Reflective sky/floodlight water surface inside the organic puddle contour
    const water = ctx.createLinearGradient(center.x, center.y - pxRy, center.x, center.y + pxRy);
    water.addColorStop(0, `rgba(155, 194, 220, ${0.42 * rain})`);
    water.addColorStop(0.36, `rgba(76, 132, 160, ${0.32 * rain})`);
    water.addColorStop(0.72, `rgba(24, 64, 78, ${0.46 * rain})`);
    water.addColorStop(1, `rgba(161, 205, 220, ${0.22 * rain})`);

    tracePolygon(ctx, puddlePts);
    ctx.fillStyle = water;
    ctx.fill();

    ctx.strokeStyle = `rgba(195, 230, 255, ${0.19 * rain})`;
    ctx.lineWidth = 0.75;
    ctx.stroke();

    // 3. Clipped stadium floodlight shimmer streaks & concentric raindrop ripples inside contour
    ctx.save();
    tracePolygon(ctx, puddlePts);
    ctx.clip();

    for (let s = 0; s < 10; s++) {
      const sx = center.x + (hash(idx * 31 + s * 7) - 0.5) * pxRx * 1.5;
      const sy = center.y + (hash(idx * 37 + s * 11) - 0.5) * pxRy * 1.3;
      const sw = 4 + hash(idx * 43 + s * 13) * 16;
      ctx.fillStyle = `rgba(210, 238, 255, ${(0.08 + hash(s + idx) * 0.14) * rain})`;
      ctx.fillRect(sx, sy, sw, 0.85);
    }

    for (let r = 0; r < 4; r++) {
      const rPhase = modulo(simTime * 1.45 + pd.seed + r * 0.25, 1);
      const ox = center.x + Math.sin(pd.seed * 6 + r * 4) * pxRx * 0.55;
      const oy = center.y + Math.cos(r * 5 + pd.seed * 6) * pxRy * 0.45;
      ctx.strokeStyle = `rgba(218, 242, 255, ${(1 - rPhase) * 0.58 * rain})`;
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.ellipse(ox, oy, 1.2 + rPhase * 10.5, 0.5 + rPhase * 3.2, 0, 0, PI * 2);
      ctx.stroke();
    }

    ctx.restore();
  }

  ctx.restore();
}

function drawSnowyPitch(ctx: CanvasRenderingContext2D): void {
  ctx.save();
  clipPitchBoundary(ctx);

  // Primary winter snow blanket across turf
  const baseSnow = ctx.createLinearGradient(0, 158, 0, 686);
  baseSnow.addColorStop(0, 'rgba(226, 240, 252, 0.62)');
  baseSnow.addColorStop(0.5, 'rgba(238, 247, 255, 0.54)');
  baseSnow.addColorStop(1, 'rgba(220, 236, 248, 0.64)');
  ctx.fillStyle = baseSnow;
  ctx.fillRect(0, 0, W, H);

  // Sideline & touchline frost gradient (heavier frost accumulation along edges)
  const frost = ctx.createLinearGradient(0, 158, 0, 686);
  frost.addColorStop(0, 'rgba(228, 240, 255, 0.54)');
  frost.addColorStop(0.11, 'rgba(228, 240, 255, 0.05)');
  frost.addColorStop(0.89, 'rgba(228, 240, 255, 0.03)');
  frost.addColorStop(1, 'rgba(228, 240, 255, 0.46)');
  ctx.fillStyle = frost;
  ctx.fillRect(0, 158, W, 528);

  // Wind-swept snowdrift pockets
  for (const d of SNOW_DRIFTS) {
    const center = project(d.x, d.y);
    const edge = project(d.x + d.rx, d.y + d.ry);
    const rx = Math.max(8, Math.abs(edge.x - center.x));
    const ry = Math.max(5, Math.abs(edge.y - center.y));
    const grad = ctx.createRadialGradient(center.x, center.y, 0, center.x, center.y, rx);
    grad.addColorStop(0, `rgba(248, 252, 255, ${d.alpha})`);
    grad.addColorStop(1, 'rgba(248, 252, 255, 0)');
    ctx.save();
    ctx.translate(center.x, center.y);
    ctx.scale(1, ry / rx);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Trampled darker turf patches in boxes, penalty spots, and center circle
  for (const tp of TRAMPLED_PATCHES) {
    const center = project(tp.x, tp.y);
    const edge = project(tp.x + tp.rx, tp.y + tp.ry);
    const rx = Math.max(6, Math.abs(edge.x - center.x));
    const ry = Math.max(4, Math.abs(edge.y - center.y));
    const grad = ctx.createRadialGradient(center.x, center.y, 0, center.x, center.y, rx);
    grad.addColorStop(0, `rgba(42, 86, 48, ${tp.alpha})`);
    grad.addColorStop(0.65, `rgba(54, 102, 58, ${tp.alpha * 0.45})`);
    grad.addColorStop(1, 'rgba(54, 102, 58, 0)');
    ctx.save();
    ctx.translate(center.x, center.y);
    ctx.scale(1, ry / rx);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, PI * 2);
    ctx.fill();
    ctx.restore();
  }

  ctx.restore();

  // Frost dusting on outer apron & dugout roofs
  ctx.save();
  ctx.fillStyle = 'rgba(230, 242, 252, 0.24)';
  ctx.fillRect(410, 710, 195, 5);
  ctx.fillRect(815, 710, 195, 5);
  ctx.restore();

  // Keep pitch markings high-contrast over the snow blanket
  drawPitchLinesOverlay(ctx, 0.88);
}

export function drawWeatherBackground(ctx: CanvasRenderingContext2D, state: MatchState): void {
  const weather = weatherOf(state);
  ctx.save();

  if (weather.darkness > 0) {
    ctx.fillStyle = `rgba(9,23,48,${weather.darkness})`;
    ctx.fillRect(0, 0, W, H);
  }

  if (weather.rain > 0) {
    drawRainPuddles(ctx, weather.rain, state.simTime);
  }

  if (weather.snow > 0) {
    drawSnowyPitch(ctx);
  }

  ctx.restore();
}

export function drawWeatherForeground(ctx: CanvasRenderingContext2D, state: MatchState): void {
  const weather = weatherOf(state);
  const t = state.simTime;
  ctx.save();

  if (weather.rain > 0) {
    const count = Math.floor(RAIN_DROPS.length * weather.rain);
    const windShift = t * (85 + weather.wind * 260);
    // Two depth layers for crisp atmospheric perspective
    for (const layer of [0, 1] as const) {
      ctx.lineWidth = layer === 0 ? 0.55 : 1.05;
      ctx.strokeStyle =
        layer === 0 ? 'rgba(186,216,248,0.18)' : 'rgba(208,234,255,0.40)';
      ctx.beginPath();
      for (let i = layer; i < count; i += 2) {
        const drop = RAIN_DROPS[i];
        const x = modulo(drop.x0 - windShift * (0.85 + drop.depth * 0.45), W + 40);
        const y = modulo(drop.y0 + t * drop.speed, H + 28);
        ctx.moveTo(x, y);
        ctx.lineTo(x - (2 + drop.depth * 2.2), y + drop.length);
      }
      ctx.stroke();
    }

    ctx.strokeStyle = '#d4f0ff';
    ctx.globalAlpha = 0.24 * weather.rain;
    ctx.beginPath();
    for (let i = 0; i < RAIN_SPLASHES.length; i++) {
      const sp = RAIN_SPLASHES[i];
      const phase = modulo(t * 2.9 + sp.offset, 1);
      const rx = 1 + phase * 3.4;
      const ry = 0.5 + phase * 1.1;
      ctx.moveTo(sp.x + rx, sp.y);
      ctx.ellipse(sp.x, sp.y, rx, ry, 0, 0, PI * 2);
    }
    ctx.stroke();
  }

  ctx.globalAlpha = 1;

  if (weather.snow > 0) {
    for (let b = 0; b < 4; b++) {
      ctx.fillStyle = `rgba(244,250,255,${0.44 + b * 0.14})`;
      ctx.beginPath();
      const flakes = SNOW_BUCKETS[b];
      for (let i = 0; i < flakes.length; i++) {
        const f = flakes[i];
        const x = modulo(f.x0 + Math.sin(t * 0.85 + f.freqOffset) * 21 + t * (9 + f.depth * 18), W);
        const y = modulo(f.y0 + t * (24 + f.depth * 56), H);
        ctx.moveTo(x + f.r, y);
        ctx.arc(x, y, f.r, 0, PI * 2);
      }
      ctx.fill();
    }
  }

  if (weather.fog > 0) {
    const fog = ctx.createLinearGradient(0, 0, 0, H);
    fog.addColorStop(0, `rgba(205,222,240,${weather.fog})`);
    fog.addColorStop(0.65, `rgba(205,222,240,${weather.fog * 0.43})`);
    fog.addColorStop(1, `rgba(205,222,240,${weather.fog * 0.7})`);
    ctx.fillStyle = fog;
    ctx.fillRect(0, 0, W, H);
  }

  ctx.restore();
}

export function drawPlayerHands(
  ctx: CanvasRenderingContext2D,
  state: MatchState,
  p: Player,
  radius: number
): void {
  const throwing = state.setPiece?.kind === 'throw' && state.setPiece.playerId === p.id;
  const celebrating = p.animation?.type === 'celebrate';
  if (!p.keeper && !throwing && !celebrating) return;

  if (celebrating) {
    const wave = Math.sin(state.simTime * 11 + p.phase) * 2.2;
    ctx.save();
    for (const side of [-1, 1]) {
      const handX = side * (radius * 0.85) + wave * 0.25 * side;
      const handY = -radius * 0.82 - Math.abs(wave) * 0.45;
      ctx.beginPath();
      ctx.arc(handX, handY, radius * 0.34, 0, PI * 2);
      ctx.fillStyle = '#142233';
      ctx.fill();

      ctx.beginPath();
      ctx.arc(handX, handY - 0.4, radius * 0.27, 0, PI * 2);
      ctx.fillStyle = p.keeper ? '#f3f8ff' : '#ffcfaa';
      ctx.fill();
    }
    ctx.restore();
    return;
  }

  const angle = throwing
    ? state.ball.y < 34
      ? PI / 2
      : -PI / 2
    : Math.atan2(state.ball.y - p.y, state.ball.x - p.x);

  const ballDistance = Math.hypot(state.ball.x - p.x, state.ball.y - p.y);
  const reaching = p.keeper && ballDistance < 4 ? 3.5 : 0;
  const breathing = Math.sin(state.simTime * 4 + p.phase) * 0.55;

  ctx.save();
  if (!throwing) ctx.rotate(angle);

  for (const side of [-1, 1]) {
    const handX = throwing ? side * radius * 0.61 : radius * 0.93 + reaching;
    const handY = throwing ? -radius - 3.8 + breathing : side * (radius * 0.75 + breathing);

    ctx.beginPath();
    ctx.arc(handX, handY, radius * 0.39, 0, PI * 2);
    ctx.fillStyle = '#142233';
    ctx.fill();

    ctx.beginPath();
    ctx.arc(handX, handY - 0.5, radius * 0.31, 0, PI * 2);
    ctx.fillStyle = p.keeper ? '#f3f8ff' : '#ffcfaa';
    ctx.fill();

    ctx.fillStyle = p.keeper ? '#88b8d5' : '#d99a72';
    ctx.fillRect(handX - 2.2, handY + 1.4, 4.4, 1.1);
  }

  ctx.restore();
}

export function drawActionAnimation(
  ctx: CanvasRenderingContext2D,
  state: MatchState,
  p: Player,
  radius: number
): void {
  const animation = p.animation;
  if (!animation) return;

  const elapsed = state.simTime - animation.start;
  const u = clamp(elapsed / animation.duration, 0, 1);
  if (u >= 1) return;

  const pulse = Math.sin(u * PI);
  const direction = p.team === 0 ? 1 : -1;

  switch (animation.type) {
    case 'double':
      ctx.translate(0, Math.sin(u * PI * 4) * 2.8);
      ctx.rotate(Math.sin(u * PI * 4) * 0.17);
      break;
    case 'feint':
      ctx.translate(0, Math.sin(u * PI * 2) * 3.3);
      break;
    case 'cut':
      ctx.rotate(Math.sin(u * PI) * 0.37);
      break;
    case 'turn':
      ctx.rotate(u * PI * 2);
      break;
    case 'sprint':
      ctx.translate(direction * pulse * 2.1, 0);
      break;
    case 'power':
      ctx.translate(-direction * pulse * 3.4, 0);
      break;
    case 'placed':
      ctx.rotate(direction * pulse * 0.21);
      break;
    case 'curve':
      ctx.rotate(direction * pulse * 0.42);
      break;
    case 'chip':
      ctx.translate(0, -pulse * radius * 0.35);
      break;
    case 'celebrate':
      ctx.translate(0, -Math.abs(Math.sin(elapsed * 8 + p.phase)) * 2.6);
      ctx.rotate(Math.sin(elapsed * 9 + p.phase) * 0.14);
      break;
    default:
      ctx.translate(-direction * pulse * 1.5, 0);
  }
}
