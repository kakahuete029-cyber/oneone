import type { Player, ProjectedPoint, Vec2 } from './types';

export const W = 1440;
export const H = 840;
export const PITCH_W = 105;
export const PITCH_H = 68;
export const PI = Math.PI;
export const STEP = 1 / 120;

export function clamp(v: number, a: number, b: number): number {
  return Math.max(a, Math.min(b, v));
}

export function rnd(a: number, b: number, rng: () => number = Math.random): number {
  return a + rng() * (b - a);
}

export function dist(a: Vec2, b: Vec2): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function project(x: number, y: number, z = 0): ProjectedPoint {
  const t = y / PITCH_H;
  const width = 1040 + 220 * t;
  return {
    x: 720 + (x / PITCH_W - 0.5) * width,
    y: 158 + 528 * t - z * (11 + 3 * t),
    s: 0.88 + 0.24 * t,
  };
}

export function unproject(x: number, y: number): Vec2 {
  const t = clamp((y - 158) / 528, 0, 1);
  return {
    x: clamp(((x - 720) / (1040 + 220 * t) + 0.5) * PITCH_W, 0, PITCH_W),
    y: t * PITCH_H,
  };
}

export function laneDanger(p: Player, q: Vec2, players: Player[]): number {
  const dx = q.x - p.x;
  const dy = q.y - p.y;
  const den = dx * dx + dy * dy || 1;
  let risk = 0;
  for (const o of players) {
    if (o.team === p.team) continue;
    const t = clamp(((o.x - p.x) * dx + (o.y - p.y) * dy) / den, 0, 1);
    const d = Math.hypot(o.x - p.x - t * dx, o.y - p.y - t * dy);
    if (d < 3) risk += (3 - d) * 2.8;
  }
  return risk;
}
