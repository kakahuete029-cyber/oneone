import { getClub } from '../data/clubs';
import type { MatchAnalytics } from '../engine/analysis/MatchAnalytics';
import { HEAT_COLS, HEAT_ROWS } from '../engine/analysis/MatchAnalytics';
import { clamp, PI, project } from './math';
import type { MatchState, PitchOverlayMode, Player } from './types';

export interface SpaceControlResult {
  cols: number;
  rows: number;
  // Vertex scalar field (rows+1) x (cols+1): negative = home (team 0), positive = away (team 1)
  field: number[][];
  homePct: number;
  awayPct: number;
}

const SPACE_COLS = 24;
const SPACE_ROWS = 16;

export function computeSpaceControl(players: readonly Player[]): SpaceControlResult {
  const cols = SPACE_COLS;
  const rows = SPACE_ROWS;
  const field: number[][] = [];
  let homeCells = 0;
  let awayCells = 0;

  const projectedPlayers = players.map((p) => ({
    team: p.team,
    px: p.x + clamp(p.vx * 0.28, -2.5, 2.5),
    py: p.y + clamp(p.vy * 0.28, -2.5, 2.5),
    weight: p.keeper ? 0.72 : 1.0,
  }));

  for (let r = 0; r <= rows; r++) {
    const py = (r / rows) * 68;
    const rowArr: number[] = [];
    for (let c = 0; c <= cols; c++) {
      const px = (c / cols) * 105;
      let inf0 = 0;
      let inf1 = 0;

      for (let i = 0; i < projectedPlayers.length; i++) {
        const pl = projectedPlayers[i];
        const dx = px - pl.px;
        const dy = py - pl.py;
        const w = pl.weight / (dx * dx + dy * dy + 16);
        if (pl.team === 0) {
          if (w > inf0) inf0 = w;
          inf0 += w * 0.25;
        } else {
          if (w > inf1) inf1 = w;
          inf1 += w * 0.25;
        }
      }

      const denom = inf0 + inf1 || 1;
      const val = (inf1 - inf0) / denom;
      rowArr.push(val);

      if (r < rows && c < cols) {
        if (val <= 0) homeCells++;
        else awayCells++;
      }
    }
    field.push(rowArr);
  }

  const total = homeCells + awayCells || 1;
  const homePct = Math.round((homeCells / total) * 100);
  return {
    cols,
    rows,
    field,
    homePct,
    awayPct: 100 - homePct,
  };
}

let hatchPatternCache: Map<string, CanvasPattern | null> | null = null;

function getDiagonalHatchPattern(
  ctx: CanvasRenderingContext2D,
  strokeStyle: string,
  spacing = 8
): CanvasPattern | null {
  if (typeof document === 'undefined') return null;
  if (!hatchPatternCache) hatchPatternCache = new Map();
  const key = `${strokeStyle}|${spacing}`;
  if (hatchPatternCache.has(key)) return hatchPatternCache.get(key)!;

  const pCanvas = document.createElement('canvas');
  pCanvas.width = spacing;
  pCanvas.height = spacing;
  const pCtx = pCanvas.getContext('2d');
  if (!pCtx) return null;

  pCtx.strokeStyle = strokeStyle;
  pCtx.lineWidth = 1.25;
  pCtx.beginPath();
  pCtx.moveTo(-spacing * 0.5, spacing * 0.5);
  pCtx.lineTo(spacing * 0.5, -spacing * 0.5);
  pCtx.moveTo(0, spacing);
  pCtx.lineTo(spacing, 0);
  pCtx.moveTo(spacing * 0.5, spacing * 1.5);
  pCtx.lineTo(spacing * 1.5, spacing * 0.5);
  pCtx.stroke();

  const pattern = ctx.createPattern(pCanvas, 'repeat');
  hatchPatternCache.set(key, pattern);
  return pattern;
}

function clipField(ctx: CanvasRenderingContext2D): void {
  const pts = [project(0, 0), project(105, 0), project(105, 68), project(0, 68)];
  ctx.beginPath();
  pts.forEach((p, idx) => {
    if (idx === 0) ctx.moveTo(p.x, p.y);
    else ctx.lineTo(p.x, p.y);
  });
  ctx.closePath();
  ctx.clip();
}

function interpEdge(
  x1: number,
  y1: number,
  v1: number,
  x2: number,
  y2: number,
  v2: number
): { x: number; y: number } {
  const denom = v2 - v1;
  const t = Math.abs(denom) < 1e-6 ? 0.5 : clamp(-v1 / denom, 0, 1);
  return {
    x: x1 + (x2 - x1) * t,
    y: y1 + (y2 - y1) * t,
  };
}

function drawSpaceOverlay(ctx: CanvasRenderingContext2D, state: MatchState): void {
  const { cols, rows, field } = computeSpaceControl(state.players);
  const dx = 105 / cols;
  const dy = 68 / rows;

  const awayPattern = getDiagonalHatchPattern(ctx, 'rgba(226, 240, 255, 0.20)', 9);
  const homePattern = getDiagonalHatchPattern(ctx, 'rgba(250, 204, 21, 0.10)', 11);

  ctx.save();
  clipField(ctx);

  // Fill regions using cell corner signs
  for (let r = 0; r < rows; r++) {
    const y0 = r * dy;
    const y1 = (r + 1) * dy;
    for (let c = 0; c < cols; c++) {
      const x0 = c * dx;
      const x1 = (c + 1) * dx;
      const vTL = field[r][c];
      const vTR = field[r][c + 1];
      const vBR = field[r + 1][c + 1];
      const vBL = field[r + 1][c];
      const avg = (vTL + vTR + vBR + vBL) * 0.25;

      const pts: Array<{ x: number; y: number }> = [];
      const polyPos = (wantPositive: boolean) => {
        const corners = [
          { x: x0, y: y0, v: vTL },
          { x: x1, y: y0, v: vTR },
          { x: x1, y: y1, v: vBR },
          { x: x0, y: y1, v: vBL },
        ];
        pts.length = 0;
        for (let i = 0; i < 4; i++) {
          const cur = corners[i];
          const nxt = corners[(i + 1) % 4];
          const curIn = wantPositive ? cur.v > 0 : cur.v <= 0;
          const nxtIn = wantPositive ? nxt.v > 0 : nxt.v <= 0;
          if (curIn) pts.push({ x: cur.x, y: cur.y });
          if (curIn !== nxtIn) {
            pts.push(interpEdge(cur.x, cur.y, cur.v, nxt.x, nxt.y, nxt.v));
          }
        }
      };

      // Away-controlled hatched space (matches crisp white diagonal hatches in FM26)
      polyPos(true);
      if (pts.length >= 3) {
        ctx.beginPath();
        pts.forEach((pt, idx) => {
          const s = project(pt.x, pt.y);
          if (idx === 0) ctx.moveTo(s.x, s.y);
          else ctx.lineTo(s.x, s.y);
        });
        ctx.closePath();
        ctx.fillStyle = awayPattern ?? 'rgba(226, 240, 255, 0.14)';
        ctx.fill();
      } else if (avg > 0) {
        // Fallback already covered by pts.length >= 3
      }

      // Subtle home-controlled tint
      polyPos(false);
      if (pts.length >= 3) {
        ctx.beginPath();
        pts.forEach((pt, idx) => {
          const s = project(pt.x, pt.y);
          if (idx === 0) ctx.moveTo(s.x, s.y);
          else ctx.lineTo(s.x, s.y);
        });
        ctx.closePath();
        ctx.fillStyle = homePattern ?? 'rgba(250, 204, 21, 0.06)';
        ctx.fill();
      }
    }
  }

  // Smooth zero-contour boundary isoline via marching squares
  ctx.strokeStyle = 'rgba(235, 246, 255, 0.42)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();

  for (let r = 0; r < rows; r++) {
    const y0 = r * dy;
    const y1 = (r + 1) * dy;
    for (let c = 0; c < cols; c++) {
      const x0 = c * dx;
      const x1 = (c + 1) * dx;
      const vTL = field[r][c];
      const vTR = field[r][c + 1];
      const vBR = field[r + 1][c + 1];
      const vBL = field[r + 1][c];

      const crossings: Array<{ x: number; y: number }> = [];
      if ((vTL > 0) !== (vTR > 0)) crossings.push(interpEdge(x0, y0, vTL, x1, y0, vTR));
      if ((vTR > 0) !== (vBR > 0)) crossings.push(interpEdge(x1, y0, vTR, x1, y1, vBR));
      if ((vBR > 0) !== (vBL > 0)) crossings.push(interpEdge(x1, y1, vBR, x0, y1, vBL));
      if ((vBL > 0) !== (vTL > 0)) crossings.push(interpEdge(x0, y1, vBL, x0, y0, vTL));

      if (crossings.length >= 2) {
        const p1 = project(crossings[0].x, crossings[0].y);
        const p2 = project(crossings[1].x, crossings[1].y);
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        if (crossings.length === 4) {
          const p3 = project(crossings[2].x, crossings[2].y);
          const p4 = project(crossings[3].x, crossings[3].y);
          ctx.moveTo(p3.x, p3.y);
          ctx.lineTo(p4.x, p4.y);
        }
      }
    }
  }
  ctx.stroke();

  ctx.restore();
}

function drawHeatmapOverlay(
  ctx: CanvasRenderingContext2D,
  analytics: MatchAnalytics
): void {
  let maxVal = 0.05;
  for (let t = 0; t < 2; t++) {
    for (let r = 0; r < HEAT_ROWS; r++) {
      for (let c = 0; c < HEAT_COLS; c++) {
        const v = analytics.heatGrid[t][r][c];
        if (v > maxVal) maxVal = v;
      }
    }
  }

  ctx.save();
  clipField(ctx);

  const cellW = 105 / HEAT_COLS;
  const cellH = 68 / HEAT_ROWS;

  for (let r = 0; r < HEAT_ROWS; r++) {
    for (let c = 0; c < HEAT_COLS; c++) {
      const hVal = analytics.heatGrid[0][r][c];
      const aVal = analytics.heatGrid[1][r][c];
      const total = hVal + aVal;
      if (total < 0.03) continue;

      const intensity = clamp(total / maxVal, 0.08, 1);
      const cx = (c + 0.5) * cellW;
      const cy = (r + 0.5) * cellH;
      const center = project(cx, cy);
      const rx = 56 * center.s;
      const ry = 36 * center.s;

      const isHomeDom = hVal >= aVal;
      const rgb = isHomeDom ? '245, 158, 11' : '56, 189, 248';

      const grad = ctx.createRadialGradient(center.x, center.y, 0, center.x, center.y, rx);
      grad.addColorStop(0, `rgba(${rgb}, ${0.46 * intensity})`);
      grad.addColorStop(0.55, `rgba(${rgb}, ${0.22 * intensity})`);
      grad.addColorStop(1, `rgba(${rgb}, 0)`);

      ctx.save();
      ctx.translate(center.x, center.y);
      ctx.scale(1, ry / rx);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, rx, 0, PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  ctx.restore();
}

function drawPassNetworkOverlay(
  ctx: CanvasRenderingContext2D,
  state: MatchState,
  analytics: MatchAnalytics
): void {
  const homeClub = state.options ? getClub(state.options.homeId) : null;
  const awayClub = state.options ? getClub(state.options.awayId) : null;
  const teamColors: [string, string] = [
    homeClub?.primary ?? '#f59e0b',
    awayClub?.primary ?? '#38bdf8',
  ];

  const posById = new Map<number, { x: number; y: number; n: number; team: 0 | 1 }>();
  for (const p of state.players) {
    const avg = analytics.playerAvgPos.get(p.id);
    posById.set(p.id, {
      x: avg ? avg.x : p.x,
      y: avg ? avg.y : p.y,
      n: p.n,
      team: p.team,
    });
  }

  ctx.save();
  clipField(ctx);

  // Pass links
  for (const [key, count] of analytics.passNetwork.entries()) {
    if (count < 1) continue;
    const [teamStr, fromStr, toStr] = key.split(':');
    const team = Number(teamStr) as 0 | 1;
    const from = posById.get(Number(fromStr));
    const to = posById.get(Number(toStr));
    if (!from || !to) continue;

    const a = project(from.x, from.y);
    const b = project(to.x, to.y);
    ctx.strokeStyle = team === 0 ? 'rgba(251, 191, 36, 0.72)' : 'rgba(56, 189, 248, 0.72)';
    ctx.lineWidth = clamp(1.1 + count * 0.65, 1.1, 6.2);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }

  // Average tactical nodes
  for (const [id, node] of posById.entries()) {
    const stats = analytics.individual.get(id);
    if (!stats || stats.completedPasses === 0) continue;
    const p = project(node.x, node.y);
    const r = clamp(7 + Math.sqrt(stats.completedPasses) * 1.15, 7, 13) * p.s;

    ctx.fillStyle = teamColors[node.team];
    ctx.globalAlpha = 0.85;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    ctx.globalAlpha = 1;
    ctx.fillStyle = '#07111f';
    ctx.font = `800 ${Math.round(9 * p.s)}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(node.n), p.x, p.y + 0.5);
  }

  ctx.restore();
}

function drawShotsOverlay(
  ctx: CanvasRenderingContext2D,
  analytics: MatchAnalytics
): void {
  if (analytics.shotEvents.length === 0) return;

  ctx.save();
  clipField(ctx);

  for (const shot of analytics.shotEvents) {
    const targetGoalX = shot.team === 0 ? 105 : 0;
    const origin = project(shot.x, shot.y);
    const target = project(targetGoalX, 34);

    const color = shot.team === 0 ? '#fbbf24' : '#38bdf8';
    ctx.strokeStyle = shot.isGoal ? '#34d399' : color;
    ctx.globalAlpha = shot.isGoal ? 0.92 : 0.58;
    ctx.lineWidth = shot.isGoal ? 2.4 : 1.35;
    ctx.setLineDash(shot.isGoal ? [] : [4, 4]);
    ctx.beginPath();
    ctx.moveTo(origin.x, origin.y);
    ctx.lineTo(target.x, target.y);
    ctx.stroke();
    ctx.setLineDash([]);

    const r = clamp(5 + shot.xg * 16, 5, 16) * origin.s;
    ctx.fillStyle = shot.isGoal ? '#10b981' : color;
    ctx.globalAlpha = shot.isGoal ? 0.95 : 0.72;
    ctx.beginPath();
    ctx.arc(origin.x, origin.y, r, 0, PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = shot.isGoal ? 2.1 : 1.1;
    ctx.stroke();
  }

  ctx.restore();
}

function drawPressureZonesOverlay(
  ctx: CanvasRenderingContext2D,
  state: MatchState,
  analytics: MatchAnalytics
): void {
  const summary = analytics.zonePressure('full', state.matchTime);
  const thirdW = 105 / 3;
  const laneH = 68 / 3;

  ctx.save();
  clipField(ctx);

  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 3; col++) {
      const cell = summary.cells[row][col];
      const total = cell.homeCount + cell.awayCount;
      const x0 = col * thirdW;
      const y0 = row * laneH;
      const pts = [
        project(x0, y0),
        project(x0 + thirdW, y0),
        project(x0 + thirdW, y0 + laneH),
        project(x0, y0 + laneH),
      ];

      ctx.beginPath();
      pts.forEach((p, idx) => (idx ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
      ctx.closePath();

      if (total > 0) {
        const diff = (cell.homePct - cell.awayPct) / 100;
        ctx.fillStyle =
          diff >= 0
            ? `rgba(245, 158, 11, ${0.10 + Math.abs(diff) * 0.22})`
            : `rgba(56, 189, 248, ${0.10 + Math.abs(diff) * 0.22})`;
      } else {
        ctx.fillStyle = 'rgba(15, 23, 42, 0.10)';
      }
      ctx.fill();
      ctx.strokeStyle = 'rgba(226, 240, 255, 0.22)';
      ctx.lineWidth = 1;
      ctx.stroke();

      const center = project(x0 + thirdW * 0.5, y0 + laneH * 0.5);
      const label = total > 0 ? `${cell.homePct}% · ${cell.awayPct}%` : '—';
      ctx.font = `700 ${Math.round(11 * center.s)}px monospace`;
      const tw = ctx.measureText(label).width + 14;
      ctx.fillStyle = 'rgba(8, 15, 28, 0.72)';
      ctx.beginPath();
      ctx.roundRect(center.x - tw * 0.5, center.y - 10, tw, 20, 4);
      ctx.fill();

      ctx.fillStyle = '#e2e8f0';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, center.x, center.y + 0.5);
    }
  }

  ctx.restore();
}

export function drawPitchOverlays(
  ctx: CanvasRenderingContext2D,
  state: MatchState,
  analytics: MatchAnalytics | undefined,
  mode: PitchOverlayMode
): void {
  if (mode === 'none') return;

  if (mode === 'space' || mode === 'all') {
    drawSpaceOverlay(ctx, state);
  }
  if (!analytics) return;

  if (mode === 'heatmap') {
    drawHeatmapOverlay(ctx, analytics);
  }
  if (mode === 'passNetwork' || mode === 'all') {
    drawPassNetworkOverlay(ctx, state, analytics);
  }
  if (mode === 'shots' || mode === 'all') {
    drawShotsOverlay(ctx, analytics);
  }
  if (mode === 'pressureZones') {
    drawPressureZonesOverlay(ctx, state, analytics);
  }
}
