import { getClub } from '../data/clubs';
import type { MatchAnalytics } from '../engine/analysis/MatchAnalytics';
import {
  drawActionAnimation,
  drawLivingCrowd,
  drawPlayerHands,
  drawWeatherBackground,
  drawWeatherForeground,
  weatherOf,
} from './atmosphere';
import { clamp, H, PI, project, W } from './math';
import { KEEPER_COLORS, TEAMS } from './physics';
import { drawPitchOverlays } from './pitchOverlays';
import type { MatchOptions, MatchState, PitchOverlayMode, Player, TeamColors, Vec2 } from './types';

const clubColorCache = new Map<string, TeamColors>();

function clubColors(options: MatchOptions | undefined, team: 0 | 1): TeamColors {
  if (!options) {
    return TEAMS[team];
  }

  const cacheKey = `${options.homeId}|${options.awayId}|${team}`;
  const cached = clubColorCache.get(cacheKey);
  if (cached) return cached;

  const home = getClub(options.homeId);
  const away = getClub(options.awayId);
  const club = team === 0 ? home : away;
  let main = club.primary;

  const rgb = (hex: string) => [
    parseInt(hex.slice(1, 3), 16),
    parseInt(hex.slice(3, 5), 16),
    parseInt(hex.slice(5, 7), 16),
  ];

  const difference = (a: string, b: string) => {
    const first = rgb(a);
    const second = rgb(b);
    return Math.hypot(first[0] - second[0], first[1] - second[1], first[2] - second[2]);
  };

  if (team === 1 && difference(home.primary, away.primary) < 95) {
    main = away.secondary;
    if (difference(home.primary, main) < 95) {
      main = difference(home.primary, '#16243e') > 130 ? '#16243e' : '#f3f6ff';
    }
  }

  const [r, g, b] = rgb(main);
  const shade = (factor: number) =>
    `rgb(${Math.min(255, Math.round(r * factor))},${Math.min(255, Math.round(g * factor))},${Math.min(255, Math.round(b * factor))})`;
  const brightness = r * 0.299 + g * 0.587 + b * 0.114;

  const resolved: TeamColors = {
    main,
    dark: shade(0.56),
    light: shade(1.32),
    text: brightness > 160 ? '#142139' : '#ffffff',
  };
  clubColorCache.set(cacheKey, resolved);
  return resolved;
}

function circle(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  color: string | CanvasGradient
): void {
  c.beginPath();
  c.arc(x, y, r, 0, PI * 2);
  c.fillStyle = color;
  c.fill();
}

function polygon(c: CanvasRenderingContext2D, points: Vec2[], color: string): void {
  c.beginPath();
  points.forEach((p, i) => (i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y)));
  c.closePath();
  c.fillStyle = color;
  c.fill();
}

function goalSegment(
  ctx: CanvasRenderingContext2D,
  a: Vec2,
  b: Vec2,
  color: string,
  width: number
): void {
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.stroke();
}

function goalTube(ctx: CanvasRenderingContext2D, a: Vec2, b: Vec2, width = 3): void {
  goalSegment(ctx, { x: a.x + 1.4, y: a.y + 1.5 }, { x: b.x + 1.4, y: b.y + 1.5 }, '#14271e99', width + 1.1);
  goalSegment(ctx, a, b, '#87979f', width + 1);
  goalSegment(ctx, a, b, '#eef3f5', width);
  goalSegment(ctx, { x: a.x - 0.4, y: a.y - 0.5 }, { x: b.x - 0.4, y: b.y - 0.5 }, '#ffffff', width * 0.35);
}

const staticGoalCache = new Map<string, { canvas: HTMLCanvasElement; x: number; y: number }>();

function renderRealGoalGeometry(
  ctx: CanvasRenderingContext2D,
  state: MatchState,
  side: 0 | 1,
  front: boolean
): void {
  const gx = side === 0 ? 0 : 105;
  const dir = side === 0 ? -1 : 1;
  const y1 = 30.34;
  const y2 = 37.66;
  const movement = state.nets[side];
  const wobble = Math.sin(movement * 29) * movement * 0.42;

  function netPoint(y: number, z: number, depth: number) {
    const impact = Math.exp(-Math.pow((y - state.netY[side]) / 2.2, 2));
    const bulge = movement * impact * 0.85 + wobble * impact;
    const baseDepth = 2.35 - z * 0.26;
    const x = gx + dir * depth * (baseDepth + bulge);
    return project(x, y, z);
  }

  const a = project(gx, y1, 0);
  const b = project(gx, y2, 0);
  const c = project(gx, y1, 2.44);
  const d = project(gx, y2, 2.44);

  const ba = netPoint(y1, 0, 1);
  const bb = netPoint(y2, 0, 1);
  const bc = netPoint(y1, 2.44, 1);
  const bd = netPoint(y2, 2.44, 1);

  ctx.save();
  if (!front) {
    polygon(ctx, [a, b, { x: bb.x + 4, y: bb.y + 9 }, { x: ba.x + 4, y: ba.y + 9 }], '#06170f65');
    polygon(ctx, [ba, bb, bd, bc], 'rgba(219,236,245,.15)');
    polygon(ctx, [c, d, bd, bc], 'rgba(240,249,255,.13)');
    polygon(ctx, [a, c, bc, ba], 'rgba(213,228,240,.12)');
    polygon(ctx, [b, d, bd, bb], 'rgba(213,228,240,.18)');

    ctx.lineCap = 'round';

    ctx.beginPath();
    for (let i = 0; i <= 16; i++) {
      const y = y1 + ((y2 - y1) * i) / 16;
      for (let j = 0; j < 7; j++) {
        const z1 = (2.44 * j) / 7;
        const z2 = (2.44 * (j + 1)) / 7;
        const p1 = netPoint(y, z1, 1);
        const p2 = netPoint(y, z2, 1);
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
      }
    }
    ctx.strokeStyle = '#e2f0fc88';
    ctx.lineWidth = 0.7;
    ctx.stroke();

    ctx.beginPath();
    for (let i = 0; i <= 16; i++) {
      const y = y1 + ((y2 - y1) * i) / 16;
      const p1 = project(gx, y, 2.44);
      const p2 = netPoint(y, 2.44, 1);
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
    }
    ctx.strokeStyle = '#f1f8ffaa';
    ctx.lineWidth = 0.7;
    ctx.stroke();

    ctx.beginPath();
    for (let j = 0; j <= 8; j++) {
      const z = (2.44 * j) / 8;
      for (let i = 0; i < 16; i++) {
        const ya = y1 + ((y2 - y1) * i) / 16;
        const yb = y1 + ((y2 - y1) * (i + 1)) / 16;
        const p1 = netPoint(ya, z, 1);
        const p2 = netPoint(yb, z, 1);
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
      }
    }
    ctx.strokeStyle = '#dfedfa8a';
    ctx.lineWidth = 0.65;
    ctx.stroke();

    ctx.beginPath();
    for (let j = 0; j <= 8; j++) {
      const z = (2.44 * j) / 8;
      for (const edge of [y1, y2]) {
        const p1 = project(gx, edge, z);
        const p2 = netPoint(edge, z, 1);
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
      }
    }
    ctx.strokeStyle = '#e9f5ff95';
    ctx.lineWidth = 0.65;
    ctx.stroke();

    ctx.beginPath();
    for (let i = 0; i <= 6; i++) {
      const depth = i / 6;
      const p1 = netPoint(y1, 2.44, depth);
      const p2 = netPoint(y2, 2.44, depth);
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
    }
    ctx.strokeStyle = '#f0f7ff70';
    ctx.lineWidth = 0.6;
    ctx.stroke();

    ctx.beginPath();
    for (let i = 0; i <= 6; i++) {
      const depth = i / 6;
      for (const edge of [y1, y2]) {
        const p1 = netPoint(edge, 0, depth);
        const p2 = netPoint(edge, 2.44, depth);
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
      }
    }
    ctx.strokeStyle = '#f0f7ff87';
    ctx.lineWidth = 0.65;
    ctx.stroke();

    goalTube(ctx, ba, bb, 1.25);
    goalTube(ctx, ba, bc, 1.15);
    goalTube(ctx, bb, bd, 1.15);
    goalTube(ctx, bc, bd, 1.1);
  } else {
    goalTube(ctx, a, c, 3.1);
    goalTube(ctx, b, d, 3.1);
    goalTube(ctx, c, d, 3.4);
    goalTube(ctx, c, bc, 1.6);
    goalTube(ctx, d, bd, 1.6);
  }
  ctx.restore();
}

function drawCornerFlag(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  simTime: number
): void {
  const base = project(x, y, 0);
  const tip = project(x, y, 1.55);
  const mid = project(x, y, 1.15);
  const shadow = project(x + 0.65, y + 0.45, 0);

  ctx.save();
  // Sombra sobre el césped
  ctx.strokeStyle = 'rgba(4, 22, 10, 0.45)';
  ctx.lineWidth = Math.max(1.4, 2.1 * base.s);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(base.x, base.y);
  ctx.lineTo(shadow.x, shadow.y);
  ctx.stroke();

  // Base de goma en el vértice del córner
  circle(ctx, base.x, base.y, Math.max(1.3, 1.8 * base.s), '#1e2c24');

  // Mástil blanco
  ctx.strokeStyle = '#9aa8b4';
  ctx.lineWidth = Math.max(1.7, 2.4 * base.s);
  ctx.beginPath();
  ctx.moveTo(base.x, base.y);
  ctx.lineTo(tip.x, tip.y);
  ctx.stroke();

  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = Math.max(1.0, 1.5 * base.s);
  ctx.beginPath();
  ctx.moveTo(base.x, base.y);
  ctx.lineTo(tip.x, tip.y);
  ctx.stroke();

  // Banderín ondeando al viento
  const flutter = Math.sin(simTime * 4.4 + x * 0.19 + y * 0.13) * 2.1 * tip.s;
  const flagLen = (x === 0 ? 1 : -1) * 11.5 * tip.s;
  const topY = tip.y + 0.8 * tip.s;
  const botY = mid.y;
  const midY = (topY + botY) * 0.5 + flutter * 0.45;
  const tipFlagX = tip.x + flagLen;
  const tipFlagY = midY + flutter * 0.35;

  ctx.fillStyle = '#e63946';
  ctx.beginPath();
  ctx.moveTo(tip.x, topY);
  ctx.quadraticCurveTo(tip.x + flagLen * 0.55, topY + flutter * 0.35, tipFlagX, tipFlagY);
  ctx.quadraticCurveTo(tip.x + flagLen * 0.5, botY + flutter * 0.25, tip.x, botY);
  ctx.closePath();
  ctx.fill();

  // Franja superior dorada del banderín
  ctx.fillStyle = '#ffbe0b';
  ctx.beginPath();
  ctx.moveTo(tip.x, topY);
  ctx.quadraticCurveTo(tip.x + flagLen * 0.55, topY + flutter * 0.35, tipFlagX, tipFlagY);
  ctx.lineTo(tip.x, (topY + botY) * 0.5);
  ctx.closePath();
  ctx.fill();

  // Remate superior del mástil
  circle(ctx, tip.x, tip.y, Math.max(1.1, 1.45 * tip.s), '#f8fafc');
  ctx.restore();
}

function drawCornerFlags(
  ctx: CanvasRenderingContext2D,
  simTime: number,
  edge: 'top' | 'bottom'
): void {
  const y = edge === 'top' ? 0 : 68;
  drawCornerFlag(ctx, 0, y, simTime);
  drawCornerFlag(ctx, 105, y, simTime);
}

function drawRealGoal(
  ctx: CanvasRenderingContext2D,
  state: MatchState,
  side: 0 | 1,
  front = false
): void {
  if (Math.abs(state.nets[side]) >= 0.0005) {
    renderRealGoalGeometry(ctx, state, side, front);
    return;
  }

  const key = `${side}|${front ? 1 : 0}`;
  let cached = staticGoalCache.get(key);
  if (!cached) {
    const gx = side === 0 ? 0 : 105;
    const dir = side === 0 ? -1 : 1;
    const corners = [
      project(gx, 30.34, 0),
      project(gx, 37.66, 0),
      project(gx, 30.34, 2.44),
      project(gx, 37.66, 2.44),
      project(gx + dir * 2.35, 30.34, 0),
      project(gx + dir * 2.35, 37.66, 0),
      project(gx + dir * (2.35 - 2.44 * 0.26), 30.34, 2.44),
      project(gx + dir * (2.35 - 2.44 * 0.26), 37.66, 2.44),
    ];
    const minX = Math.floor(Math.min(...corners.map((p) => p.x))) - 16;
    const minY = Math.floor(Math.min(...corners.map((p) => p.y))) - 16;
    const maxX = Math.ceil(Math.max(...corners.map((p) => p.x))) + 16;
    const maxY = Math.ceil(Math.max(...corners.map((p) => p.y))) + 16;

    const canvas = document.createElement('canvas');
    canvas.width = maxX - minX;
    canvas.height = maxY - minY;
    const gctx = canvas.getContext('2d')!;
    gctx.translate(-minX, -minY);
    renderRealGoalGeometry(gctx, state, side, front);
    cached = { canvas, x: minX, y: minY };
    staticGoalCache.set(key, cached);
  }
  ctx.drawImage(cached.canvas, cached.x, cached.y);
}

const chapaSpriteCache = new Map<string, HTMLCanvasElement>();

function getChapaSprite(color: { main: string; dark: string; light: string }): HTMLCanvasElement {
  const key = `${color.main}|${color.dark}|${color.light}`;
  const cached = chapaSpriteCache.get(key);
  if (cached) return cached;

  const size = 64;
  const half = size / 2;
  const r = 26;
  const sprite = document.createElement('canvas');
  sprite.width = size;
  sprite.height = size;
  const sctx = sprite.getContext('2d')!;
  sctx.translate(half, half);

  circle(sctx, 0, 5, r, color.dark);
  circle(sctx, 0, 0, r + 1, '#111a26');

  const bevel = sctx.createLinearGradient(0, -r, 0, r);
  bevel.addColorStop(0, '#ffffff');
  bevel.addColorStop(0.28, color.light);
  bevel.addColorStop(0.7, color.main);
  bevel.addColorStop(1, color.dark);
  circle(sctx, 0, 0, r, bevel);

  const face = sctx.createRadialGradient(-r * 0.3, -r * 0.4, 0, 0, 0, r);
  face.addColorStop(0, color.light);
  face.addColorStop(0.4, color.main);
  face.addColorStop(1, color.dark);
  circle(sctx, 0, 0, r - 4, face);

  sctx.beginPath();
  sctx.arc(0, 0, r - 6.2, 0, PI * 2);
  sctx.strokeStyle = '#ffffff48';
  sctx.lineWidth = 1.8;
  sctx.stroke();

  sctx.beginPath();
  sctx.ellipse(-r * 0.17, -r * 0.5, r * 0.58, r * 0.19, -0.12, 0, PI * 2);
  sctx.fillStyle = '#ffffff30';
  sctx.fill();

  chapaSpriteCache.set(key, sprite);
  return sprite;
}

function drawPlayer(
  ctx: CanvasRenderingContext2D,
  state: MatchState,
  p: Player,
  showNumbers = true,
  inspectedPlayerId: number | null = null
): void {
  const pos = project(p.x, p.y);
  const x = pos.x;
  const y = pos.y;
  const r = 9.3 * pos.s;
  const color = p.keeper ? KEEPER_COLORS[p.team] : clubColors(state.options, p.team);
  const owner = state.ball.owner === p;
  const inspected = inspectedPlayerId === p.id;

  if (owner) {
    ctx.save();
    const halo = ctx.createRadialGradient(x, y, 6, x, y, 24);
    halo.addColorStop(0, 'rgba(255,220,105,.13)');
    halo.addColorStop(1, 'rgba(255,220,105,0)');
    circle(ctx, x, y, 24, halo);
    ctx.restore();
  }

  ctx.save();
  ctx.translate(x, y);
  drawPlayerHands(ctx, state, p, r);

  ctx.fillStyle = '#05180c70';
  ctx.beginPath();
  ctx.ellipse(2.5, 4, r + 1.5, r * 0.87, 0, 0, PI * 2);
  ctx.fill();

  if (inspected) {
    ctx.beginPath();
    ctx.arc(0, 0, r + 5.2, 0, PI * 2);
    ctx.strokeStyle = '#00e9a6';
    ctx.lineWidth = 2.1;
    ctx.stroke();
  }

  if (owner || (state.manual && state.selected === p)) {
    ctx.beginPath();
    ctx.arc(0, 0, r + 4 + Math.sin(state.simTime * 6) * 0.55, 0, PI * 2);
    ctx.strokeStyle = owner ? '#ffe478' : '#61e9ff';
    ctx.lineWidth = 1.8;
    ctx.stroke();
  }

  const v = Math.hypot(p.vx, p.vy);
  if (v > 2) {
    ctx.rotate(p.dir);
    ctx.scale(1 + v * 0.004, 1 - v * 0.003);
    ctx.rotate(-p.dir);
  }

  drawActionAnimation(ctx, state, p, r);
  const sprite = getChapaSprite(color);
  const drawSize = (r / 26) * 64;
  ctx.drawImage(sprite, -drawSize / 2, -drawSize / 2, drawSize, drawSize);

  if (showNumbers) {
    ctx.fillStyle = color.text;
    ctx.font = `900 ${r * (p.n >= 10 ? 0.98 : 1.15)}px Arial`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(p.n), 0, 0.6);
  }
  ctx.restore();

  if (owner) {
    ctx.font = 'bold 11px Arial';
    const w = ctx.measureText(p.name).width + 17;
    ctx.fillStyle = '#0a1425ec';
    ctx.beginPath();
    ctx.roundRect(x - w / 2, y - r - 23, w, 17, 5);
    ctx.fill();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fff';
    ctx.fillText(p.name, x, y - r - 14);
  }

  if (p.dribbleUntil > state.simTime && state.ball.owner === p) {
    ctx.save();
    ctx.translate(x, y);
    ctx.beginPath();
    ctx.arc(0, 0, 13, p.dir - 0.6, p.dir + 0.6);
    ctx.strokeStyle = '#ffffffbb';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }
}

function drawBall(ctx: CanvasRenderingContext2D, state: MatchState): void {
  const { ball } = state;
  const ground = project(ball.x, ball.y);
  const p = project(ball.x, ball.y, ball.z);
  const r = (4.45 + Math.min(ball.z, 10) * 0.23) * p.s;
  const speedBall = Math.hypot(ball.vx, ball.vy, ball.vz);

  if (!ball.owner && speedBall > 17) {
    ctx.save();
    const radius = 9 + speedBall * 0.25;
    const glow = ctx.createRadialGradient(p.x, p.y, 1, p.x, p.y, radius);
    glow.addColorStop(0, 'rgba(255,255,255,.22)');
    glow.addColorStop(1, 'rgba(255,255,255,0)');
    circle(ctx, p.x, p.y, radius, glow);
    ctx.restore();
  }

  ctx.save();
  ctx.globalAlpha = clamp(0.65 - ball.z * 0.055, 0.12, 0.65);
  ctx.fillStyle = '#041b0b';
  ctx.beginPath();
  ctx.ellipse(ground.x + 1.5, ground.y + 2, 5.3, 3.1, 0, 0, 2 * PI);
  ctx.fill();
  ctx.restore();

  const v = Math.hypot(ball.vx, ball.vy);
  if (!ball.owner && v > 12) {
    state.trail.push({ x: p.x, y: p.y });
    if (state.trail.length > 6) state.trail.shift();
    const trailColors: Record<string, string> = {
      normal: '255,255,255',
      power: '255,171,75',
      placed: '110,255,196',
      curve: '104,209,255',
      chip: '255,232,147',
      low: '235,245,255',
      long: '255,135,95',
    };
    const trailColor =
      state.flight?.kind === 'shot'
        ? (trailColors[state.flight.type] ?? '255,255,255')
        : '220,240,255';
    for (let i = 1; i < state.trail.length; i++) {
      ctx.strokeStyle = `rgba(${trailColor},${i * 0.055})`;
      ctx.lineWidth = i * 0.55;
      ctx.beginPath();
      ctx.moveTo(state.trail[i - 1].x, state.trail[i - 1].y);
      ctx.lineTo(state.trail[i].x, state.trail[i].y);
      ctx.stroke();
    }
  } else {
    state.trail = [];
  }

  const isSnow = weatherOf(state).snow > 0;

  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(ball.rot);

  const grad = ctx.createRadialGradient(-2, -2, 0.2, 0, 0, r);
  if (isSnow) {
    grad.addColorStop(0, '#ffd4a3');
    grad.addColorStop(0.55, '#ff751b');
    grad.addColorStop(1, '#b84404');
  } else {
    grad.addColorStop(0, '#fff');
    grad.addColorStop(0.65, '#f5f8ff');
    grad.addColorStop(1, '#939fad');
  }
  circle(ctx, 0, 0, r + 0.45, '#121c25');
  circle(ctx, 0, 0, r, grad);

  ctx.fillStyle = isSnow ? '#192333' : '#182032';
  ctx.beginPath();
  for (let i = 0; i < 5; i++) {
    const a = (i * PI * 2) / 5;
    const x = Math.cos(a) * r * 0.38;
    const y = Math.sin(a) * r * 0.38;
    if (i) ctx.lineTo(x, y);
    else ctx.moveTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
  for (let i = 0; i < 5; i++) {
    const a = (i * PI * 2) / 5;
    circle(ctx, Math.cos(a) * r * 0.79, Math.sin(a) * r * 0.79, r * 0.17, '#182032');
  }
  ctx.restore();

  ctx.save();
  circle(ctx, p.x - 1.6, p.y - 1.9, 0.85, isSnow ? '#ffe4c4ce' : '#ffffffce');
  ctx.restore();
}

function drawImpactEffects(ctx: CanvasRenderingContext2D, state: MatchState): void {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  for (const e of state.effects) {
    const t = e.age / e.duration;
    const p = project(e.x, e.y, e.z);
    const radius = e.size * (1 - Math.pow(1 - t, 3));
    if (radius < 0.1) continue;

    ctx.globalAlpha = (1 - t) * 0.8;
    const glow = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, radius);
    glow.addColorStop(0, e.color + '30');
    glow.addColorStop(0.6, e.color + '12');
    glow.addColorStop(0.88, e.color + '4a');
    glow.addColorStop(1, e.color + '00');
    circle(ctx, p.x, p.y, radius, glow);

    ctx.beginPath();
    ctx.arc(p.x, p.y, radius * 0.85, 0, PI * 2);
    ctx.strokeStyle = e.color;
    ctx.lineWidth = 1.75 * (1 - t) + 0.3;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(p.x - radius * 0.08, p.y - radius * 0.08, radius * 0.66, PI * 1.1, PI * 1.65);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 0.9;
    ctx.stroke();
  }

  for (const pt of state.particles) {
    const pos = project(pt.x, pt.y, pt.z);
    ctx.globalAlpha = Math.max(0, 1 - pt.age / pt.life);
    circle(ctx, pos.x, pos.y, 1.15, pt.color);
  }

  ctx.restore();
}

export function renderPitch(
  ctx: CanvasRenderingContext2D,
  stadium: HTMLCanvasElement,
  state: MatchState,
  overlay?: {
    mode: PitchOverlayMode;
    analytics?: MatchAnalytics;
    showNumbers?: boolean;
    inspectedPlayerId?: number | null;
  }
): void {
  ctx.drawImage(stadium, 0, 0);
  drawLivingCrowd(ctx, state);
  drawWeatherBackground(ctx, state);
  if (overlay && overlay.mode !== 'none') {
    drawPitchOverlays(ctx, state, overlay.analytics, overlay.mode);
  }

  drawRealGoal(ctx, state, 0, false);
  drawRealGoal(ctx, state, 1, false);
  drawCornerFlags(ctx, state.simTime, 'top');

  if (state.manual && state.moveTarget && state.selected) {
    const a = project(state.selected.x, state.selected.y);
    const b = project(state.moveTarget.x, state.moveTarget.y);
    ctx.save();
    ctx.setLineDash([4, 6]);
    ctx.strokeStyle = '#b6eeff91';
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(b.x, b.y, 6, 0, PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  const showNums = overlay?.showNumbers ?? true;
  const inspectedId = overlay?.inspectedPlayerId ?? null;
  [...state.players]
    .sort((a, b) => a.y - b.y)
    .forEach((p) => drawPlayer(ctx, state, p, showNums, inspectedId));
  drawBall(ctx, state);
  drawImpactEffects(ctx, state);
  drawCornerFlags(ctx, state.simTime, 'bottom');

  drawRealGoal(ctx, state, 0, true);
  drawRealGoal(ctx, state, 1, true);
  drawWeatherForeground(ctx, state);

  if (state.paused && !state.finished) {
    ctx.fillStyle = '#03102245';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#0a1425ee';
    ctx.beginPath();
    ctx.roundRect(620, 383, 200, 60, 10);
    ctx.fill();
    ctx.font = 'bold 23px Arial';
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Ⅱ PAUSA', 720, 413);
  }
}

export function renderReplayFrame(
  ctx: CanvasRenderingContext2D,
  stadium: HTMLCanvasElement,
  players: { id: number; team: number; number: number; x: number; y: number; keeper: boolean }[],
  ball: { x: number; y: number; z: number },
  options?: MatchOptions,
  showNumbers = true
): void {
  ctx.drawImage(stadium, 0, 0);

  const emptyState = { nets: [0, 0], netY: [34, 34] } as unknown as MatchState;
  drawRealGoal(ctx, emptyState, 0, false);
  drawRealGoal(ctx, emptyState, 1, false);
  drawCornerFlags(ctx, 0, 'top');

  const sorted = [...players].sort((a, b) => a.y - b.y);
  for (const p of sorted) {
    const pos = project(p.x, p.y);
    const r = 9.3 * pos.s;
    const teamIdx: 0 | 1 = p.team === 0 ? 0 : 1;
    const color = p.keeper ? KEEPER_COLORS[teamIdx] : clubColors(options, teamIdx);

    ctx.save();
    ctx.translate(pos.x, pos.y);
    ctx.fillStyle = '#05180c70';
    ctx.beginPath();
    ctx.ellipse(2.5, 4, r + 1.5, r * 0.87, 0, 0, PI * 2);
    ctx.fill();

    const sprite = getChapaSprite(color);
    const drawSize = (r / 26) * 64;
    ctx.drawImage(sprite, -drawSize / 2, -drawSize / 2, drawSize, drawSize);

    if (showNumbers) {
      ctx.fillStyle = color.text;
      ctx.font = `900 ${r * (p.number >= 10 ? 0.98 : 1.15)}px Arial`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(p.number), 0, 0.6);
    }
    ctx.restore();
  }

  const ground = project(ball.x, ball.y);
  const bp = project(ball.x, ball.y, ball.z);
  const br = (4.45 + Math.min(ball.z, 10) * 0.23) * bp.s;

  ctx.save();
  ctx.globalAlpha = clamp(0.65 - ball.z * 0.055, 0.12, 0.65);
  ctx.fillStyle = '#041b0b';
  ctx.beginPath();
  ctx.ellipse(ground.x + 1.5, ground.y + 2, 5.3, 3.1, 0, 0, 2 * PI);
  ctx.fill();
  ctx.restore();

  const replaySnow = options?.weather === 'snow';
  ctx.save();
  ctx.translate(bp.x, bp.y);
  const grad = ctx.createRadialGradient(-2, -2, 0.2, 0, 0, br);
  if (replaySnow) {
    grad.addColorStop(0, '#ffd4a3');
    grad.addColorStop(0.55, '#ff751b');
    grad.addColorStop(1, '#b84404');
  } else {
    grad.addColorStop(0, '#fff');
    grad.addColorStop(0.65, '#f5f8ff');
    grad.addColorStop(1, '#939fad');
  }
  circle(ctx, 0, 0, br + 0.45, '#121c25');
  circle(ctx, 0, 0, br, grad);
  ctx.fillStyle = '#182032';
  ctx.beginPath();
  for (let i = 0; i < 5; i++) {
    const a = (i * PI * 2) / 5;
    const vx = Math.cos(a) * br * 0.38;
    const vy = Math.sin(a) * br * 0.38;
    if (i) ctx.lineTo(vx, vy);
    else ctx.moveTo(vx, vy);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  drawCornerFlags(ctx, 0, 'bottom');
  drawRealGoal(ctx, emptyState, 0, true);
  drawRealGoal(ctx, emptyState, 1, true);
}
