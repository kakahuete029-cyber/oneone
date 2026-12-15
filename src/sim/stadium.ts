import { clamp, H, PI, project, rnd, W } from './math';
import type { WeatherType } from './atmosphere';
import type { Vec2 } from './types';

export interface StadiumPalette {
  homeId?: string;
  awayId?: string;
  homeName?: string;
  awayName?: string;
  homePrimary?: string;
  homeSecondary?: string;
  awayPrimary?: string;
  awaySecondary?: string;
  weather?: WeatherType;
}

function polygon(c: CanvasRenderingContext2D, points: Vec2[], color: string | CanvasGradient): void {
  c.beginPath();
  points.forEach((p, i) => (i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y)));
  c.closePath();
  c.fillStyle = color;
  c.fill();
}

function fieldRect(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string | CanvasGradient
): void {
  polygon(c, [project(x, y), project(x + w, y), project(x + w, y + h), project(x, y + h)], color);
}

function line(
  c: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color = '#eaffd9d8',
  width = 1.75
): void {
  const a = project(x1, y1);
  const b = project(x2, y2);
  c.strokeStyle = color;
  c.lineWidth = width;
  c.beginPath();
  c.moveTo(a.x, a.y);
  c.lineTo(b.x, b.y);
  c.stroke();
}

function box(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number): void {
  line(c, x, y, x + w, y);
  line(c, x + w, y, x + w, y + h);
  line(c, x + w, y + h, x, y + h);
  line(c, x, y + h, x, y);
}

function fieldCircle(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  a = 0,
  b = 2 * PI
): void {
  c.beginPath();
  for (let i = 0; i <= 90; i++) {
    const t = a + ((b - a) * i) / 90;
    const p = project(x + r * Math.cos(t), y + r * Math.sin(t));
    if (i) c.lineTo(p.x, p.y);
    else c.moveTo(p.x, p.y);
  }
  c.strokeStyle = '#ecffdfd4';
  c.lineWidth = 1.75;
  c.stroke();
}

function grassPatch(
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  rx: number,
  ry: number,
  color: string
): void {
  const pos = project(x, y);
  g.save();
  g.translate(pos.x, pos.y);
  g.scale(rx, ry);
  const grad = g.createRadialGradient(0, 0, 0, 0, 0, 1);
  grad.addColorStop(0, color);
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grad;
  g.beginPath();
  g.arc(0, 0, 1, 0, PI * 2);
  g.fill();
  g.restore();
}

function seededNoise(seed: number): number {
  const n = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function normalizeStandColor(hex: string | undefined, fallback: string): string {
  if (!hex || !hex.startsWith('#')) return fallback;
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  const lum = r * 0.299 + g * 0.587 + b * 0.114;
  // Slightly tone pure white so stadium crowd retains contrast under floodlights
  if (lum > 235) return '#dde4ef';
  return hex;
}

function shadeHex(hex: string, factor: number): string {
  if (!hex.startsWith('#')) return hex;
  const r = clamp(Math.round(parseInt(hex.slice(1, 3), 16) * factor), 0, 255);
  const g = clamp(Math.round(parseInt(hex.slice(3, 5), 16) * factor), 0, 255);
  const b = clamp(Math.round(parseInt(hex.slice(5, 7), 16) * factor), 0, 255);
  return `rgb(${r},${g},${b})`;
}

/**
 * Perspective boundary X of the stadium pitch bowl at screen Y.
 * Matches `project()` where top sideline y=158 has left=200,right=1240 and bottom y=686 has left=90,right=1350.
 */
function bowlBoundsAtY(screenY: number): { left: number; right: number } {
  const t = clamp((screenY - 158) / 528, 0, 1);
  return {
    left: 200 - 110 * t,
    right: 1240 + 110 * t,
  };
}

function drawStandCrowdBlock(
  g: CanvasRenderingContext2D,
  palette: string[],
  seats: { x: number; y: number; w: number; h: number; c: number; a: number }[]
): void {
  const alphas = [0.46, 0.68, 0.88];
  const buckets: { x: number; y: number; w: number; h: number }[][][] = palette.map(() =>
    alphas.map(() => [])
  );
  for (const s of seats) {
    buckets[s.c % palette.length][s.a % alphas.length].push(s);
  }
  for (let c = 0; c < palette.length; c++) {
    g.fillStyle = palette[c];
    for (let a = 0; a < alphas.length; a++) {
      const list = buckets[c][a];
      if (!list.length) continue;
      g.globalAlpha = alphas[a];
      g.beginPath();
      for (let i = 0; i < list.length; i++) {
        const r = list[i];
        g.rect(r.x, r.y, r.w, r.h);
      }
      g.fill();
    }
  }
  g.globalAlpha = 1;
}

export function createStadiumCanvas(palette: StadiumPalette = {}): HTMLCanvasElement {
  const stadium = document.createElement('canvas');
  stadium.width = W;
  stadium.height = H;
  const g = stadium.getContext('2d')!;

  const homeP = normalizeStandColor(palette.homePrimary, '#e6b800');
  const homeS = normalizeStandColor(palette.homeSecondary, '#1d2738');
  const awayP = normalizeStandColor(palette.awayPrimary, '#d92638');
  const awayS = normalizeStandColor(palette.awaySecondary, '#f1f5f9');

  const homeCrowdColors = [
    homeP,
    shadeHex(homeP, 0.78),
    homeS,
    shadeHex(homeP, 1.1),
    '#202b3d',
    '#151e2c',
    '#d3dce8',
  ];
  const awayCrowdColors = [
    awayP,
    shadeHex(awayP, 0.76),
    awayS,
    '#f3f6fb',
    '#2a1a22',
    '#1b2434',
  ];

  const isSnow = palette.weather === 'snow';
  const isRain = palette.weather === 'rain' || palette.weather === 'storm';

  // Deep bowl & atmospheric horizon backdrop
  const skyGrad = g.createLinearGradient(0, 0, 0, H);
  skyGrad.addColorStop(0, isSnow ? '#2d3a4e' : isRain ? '#091220' : '#0b1526');
  skyGrad.addColorStop(0.16, isSnow ? '#5b6c80' : '#162536');
  skyGrad.addColorStop(1, '#0d131d');
  g.fillStyle = skyGrad;
  g.fillRect(0, 0, W, H);

  // Subtle concrete tier shading on all 4 stands
  g.fillStyle = '#141c29';
  g.fillRect(0, 30, W, 115);
  g.fillRect(0, 695, W, H - 695);
  polygon(g, [{ x: 0, y: 120 }, { x: 185, y: 120 }, { x: 70, y: 720 }, { x: 0, y: 720 }], '#121925');
  polygon(g, [{ x: 1255, y: 120 }, { x: W, y: 120 }, { x: W, y: 720 }, { x: 1370, y: 720 }], '#121925');

  // Distant city skyline silhouettes & lit apartment/office windows behind the North roof rim
  for (let i = 0; i < 64; i++) {
    const bx = (i / 64) * W + (seededNoise(i * 19 + 3) - 0.5) * 18;
    const bw = 18 + seededNoise(i * 23 + 7) * 46;
    const bh = 16 + seededNoise(i * 29 + 11) * 32;
    const baseY = 38;
    g.fillStyle = isSnow ? '#253346' : '#111b2a';
    g.fillRect(bx, baseY - bh, bw, bh);

    const winCount = 10 + Math.floor(seededNoise(i * 31 + 13) * 14);
    for (let w = 0; w < winCount; w++) {
      const wx = bx + 3 + seededNoise(i * 71 + w * 13) * Math.max(2, bw - 6);
      const wy = baseY - 4 - seededNoise(i * 83 + w * 17) * Math.max(2, bh - 7);
      g.fillStyle =
        seededNoise(i * 41 + w * 19) > 0.42
          ? 'rgba(255, 218, 145, 0.45)'
          : 'rgba(170, 210, 255, 0.24)';
      g.fillRect(wx, wy, 2, 2);
    }
  }

  // Populate dense crowd seats on ALL 4 STANDS (North, South, East = Home; West + NW corner = Away)
  const homeSeats: { x: number; y: number; w: number; h: number; c: number; a: number }[] = [];
  const awaySeats: { x: number; y: number; w: number; h: number; c: number; a: number }[] = [];

  let seatIdx = 1;
  for (let y = 31; y < H - 4; y += 4.5) {
    const bounds = bowlBoundsAtY(y);
    const inPitchVert = y > 134 && y < 704;
    for (let x = 3; x < W - 3; x += 4.5) {
      seatIdx++;
      // Leave stairways & aisle ribs crisp
      if (inPitchVert) {
        const margin = y < 400 ? 22 : 28;
        if (x > bounds.left - margin && x < bounds.right + margin) continue;
      }
      // Concrete tier walkways
      if ((y > 54 && y < 65) || (y > 110 && y < 126) || (y > 744 && y < 756) || (y > 798 && y < 807)) {
        continue;
      }
      // Vertical concrete stair aisles across North/South stands
      if (!inPitchVert && Math.abs(((x + 40) % 130) - 65) < 4) continue;
      // Diagonal stair aisles on West & East behind-goal stands
      if (inPitchVert && Math.abs(((y - 140) % 115) - 57) < 3.5) continue;

      const jx = x + (seededNoise(seatIdx * 3) - 0.5) * 2.2;
      const jy = y + (seededNoise(seatIdx * 5) - 0.5) * 1.8;
      const w = 1.9 + seededNoise(seatIdx * 7) * 2.1;
      const h = 1.8 + seededNoise(seatIdx * 11) * 1.9;
      const c = Math.floor(seededNoise(seatIdx * 13) * 7);
      const a = Math.floor(seededNoise(seatIdx * 17) * 3);

      // Away end: West behind-goal stand + bottom-left corner up to top-left segregation line
      const isAway =
        (x < bounds.left && y > 165 && y < 735) ||
        (y <= 165 && x < 175 && y > 68);

      if (isAway) {
        awaySeats.push({ x: jx, y: jy, w, h, c: c % awayCrowdColors.length, a });
      } else {
        homeSeats.push({ x: jx, y: jy, w, h, c: c % homeCrowdColors.length, a });
      }
    }
  }

  drawStandCrowdBlock(g, homeCrowdColors, homeSeats);
  drawStandCrowdBlock(g, awayCrowdColors, awaySeats);

  // North Stadium Roof Truss Overhang (frosted slate during snow)
  g.fillStyle = isSnow ? '#7e8fa3' : '#263447';
  g.fillRect(0, 17, W, 13);
  g.fillStyle = isSnow ? 'rgba(232, 244, 255, 0.35)' : 'rgba(255, 255, 255, 0.1)';
  g.fillRect(0, 17, W, 2);
  for (let rx = 18; rx < W; rx += 22) {
    g.fillStyle = 'rgba(255, 255, 255, 0.09)';
    g.fillRect(rx, 17, 2, 13);
  }

  // Away-end segregation diagonal barrier & stairs on NW corner (like reference image)
  g.strokeStyle = '#64748b';
  g.lineWidth = 2.5;
  g.beginPath();
  g.moveTo(118, 65);
  g.lineTo(175, 148);
  g.stroke();

  // NW Corner stadium entry tunnel (vomitory)
  polygon(
    g,
    [
      { x: 108, y: 112 },
      { x: 146, y: 112 },
      { x: 158, y: 148 },
      { x: 96, y: 148 },
    ],
    '#070b12'
  );
  g.strokeStyle = '#334155';
  g.lineWidth = 1.5;
  g.strokeRect(108, 112, 38, 36);

  // NE Corner stadium entry tunnel
  polygon(
    g,
    [
      { x: 1294, y: 112 },
      { x: 1332, y: 112 },
      { x: 1344, y: 148 },
      { x: 1282, y: 148 },
    ],
    '#070b12'
  );

  // North Stand Tier Structural Beams & Club Banners
  for (const ty of [55, 111]) {
    g.fillStyle = '#182232';
    g.fillRect(0, ty, W, 11);
    g.fillStyle = '#475569';
    g.fillRect(0, ty, W, 1.5);
    g.fillStyle = '#090f1a';
    g.fillRect(0, ty + 10, W, 1.5);
  }

  // Banner ribbons along North Stand tier beams
  const homeBannerText = (palette.homeName ?? 'ONCE CONTRA ONCE').toUpperCase();
  g.fillStyle = shadeHex(homeP, 0.85);
  g.fillRect(510, 56, 420, 9);
  g.fillStyle = '#0f172a';
  g.font = 'bold 7px Arial';
  g.textAlign = 'center';
  g.fillText(`${homeBannerText} · SIEMPRE FIELES`, 720, 63);

  g.fillStyle = '#0f172a';
  g.fillRect(240, 112, 960, 10);
  g.fillStyle = homeP;
  g.fillRect(545, 112, 350, 10);
  g.fillStyle = '#090f19';
  g.fillText(`SIEMPRE CON NUESTROS COLORES · ${homeBannerText}`, 720, 119.5);

  // North roof structural columns
  for (let x = 25; x < W; x += 145) {
    g.fillStyle = 'rgba(13, 20, 32, 0.72)';
    g.beginPath();
    g.moveTo(x, 0);
    g.lineTo(x + 10, 0);
    g.lineTo(x + 28, 126);
    g.lineTo(x + 19, 126);
    g.fill();
  }

  // South Stand fascia walls
  for (const ty of [744, 798]) {
    g.fillStyle = '#182232';
    g.fillRect(0, ty, W, 9);
    g.fillStyle = '#64748b';
    g.fillRect(0, ty, W, 1.5);
  }

  // Stadium Apron & Touchline Surround
  fieldRect(g, -7.2, -5.2, 119.4, 78.4, '#111824');
  fieldRect(g, -6.4, -4.4, 117.8, 76.8, '#232f39');
  fieldRect(g, -4.5, -2.8, 114, 73.6, '#143c24');

  // Mowed Pitch Turf
  g.save();
  const pitchPoints = [project(0, 0), project(105, 0), project(105, 68), project(0, 68)];
  g.beginPath();
  pitchPoints.forEach((p, i) => {
    if (i === 0) g.moveTo(p.x, p.y);
    else g.lineTo(p.x, p.y);
  });
  g.closePath();
  g.clip();

  g.fillStyle = '#256634';
  g.fillRect(0, 0, W, H);

  // Sharp broadcast mowed stripes + subtle cross-checkerboard
  const greens = ['#2f753a', '#357e40', '#3b8747', '#3f8c4c'];
  for (let i = 0; i < 14; i++) {
    for (let j = 0; j < 10; j++) {
      const index = (i % 2) * 2 + (j % 2);
      fieldRect(g, i * 7.5, j * 6.8, 7.53, 6.83, greens[index]);
    }
  }

  for (let i = 0; i < 360; i++) {
    grassPatch(
      g,
      rnd(0, 105),
      rnd(0, 68),
      rnd(8, 55),
      rnd(5, 26),
      Math.random() > 0.5 ? 'rgba(176,220,95,.045)' : 'rgba(8,45,19,.075)'
    );
  }

  const brightSpeckles: { x: number; y: number; w: number; h: number }[] = [];
  const darkSpeckles: { x: number; y: number; w: number; h: number }[] = [];
  for (let i = 0; i < 42000; i++) {
    const p = project(Math.random() * 105, Math.random() * 68);
    const rect = { x: p.x, y: p.y, w: rnd(0.4, 1.5), h: rnd(0.5, 1.9) };
    if (Math.random() > 0.48) brightSpeckles.push(rect);
    else darkSpeckles.push(rect);
  }
  g.fillStyle = 'rgba(182,231,123,.16)';
  g.beginPath();
  for (let i = 0; i < brightSpeckles.length; i++) {
    const r = brightSpeckles[i];
    g.rect(r.x, r.y, r.w, r.h);
  }
  g.fill();

  g.fillStyle = 'rgba(8,47,21,.19)';
  g.beginPath();
  for (let i = 0; i < darkSpeckles.length; i++) {
    const r = darkSpeckles[i];
    g.rect(r.x, r.y, r.w, r.h);
  }
  g.fill();

  g.fillStyle = 'rgba(193,232,134,.08)';
  g.beginPath();
  for (let i = 0; i < 4200; i++) {
    const p = project(rnd(0, 105), rnd(0, 68));
    g.rect(p.x, p.y, rnd(2, 6), 0.55);
  }
  g.fill();

  // Worn goalkeeper six-yard patches
  for (const gx of [2, 103]) {
    grassPatch(g, gx, 34, 40, 52, 'rgba(154,125,64,.27)');
    grassPatch(g, gx, 34, 65, 70, 'rgba(175,164,89,.11)');
    g.fillStyle = 'rgba(184,155,90,.18)';
    g.beginPath();
    for (let i = 0; i < 800; i++) {
      const x = clamp(gx + rnd(-3, 3), 0, 105);
      const y = 34 + rnd(-6, 6);
      const p = project(x, y);
      g.rect(p.x, p.y, rnd(0.5, 2.5), rnd(0.5, 1.5));
    }
    g.fill();
  }

  grassPatch(g, 52.5, 34, 100, 65, 'rgba(174,162,88,.10)');

  const light = g.createRadialGradient(720, 380, 70, 720, 395, 780);
  light.addColorStop(0, 'rgba(205,255,175,.09)');
  light.addColorStop(0.55, 'rgba(20,60,25,.015)');
  light.addColorStop(1, 'rgba(1,20,9,.36)');
  g.fillStyle = light;
  g.fillRect(0, 0, W, H);
  g.restore();

  // Regulation White Pitch Lines
  box(g, 0, 0, 105, 68);
  line(g, 52.5, 0, 52.5, 68);
  fieldCircle(g, 52.5, 34, 9.15);

  box(g, 0, 13.84, 16.5, 40.32);
  box(g, 0, 24.84, 5.5, 18.32);
  box(g, 88.5, 13.84, 16.5, 40.32);
  box(g, 99.5, 24.84, 5.5, 18.32);

  const arc = Math.acos(5.5 / 9.15);
  fieldCircle(g, 11, 34, 9.15, -arc, arc);
  fieldCircle(g, 94, 34, 9.15, PI - arc, PI + arc);

  for (const x of [11, 52.5, 94]) {
    const p = project(x, 34);
    g.beginPath();
    g.arc(p.x, p.y, 2.2, 0, PI * 2);
    g.fillStyle = '#edf8e8';
    g.fill();
  }

  // Corner Arcs
  fieldCircle(g, 0, 0, 1, 0, PI / 2);
  fieldCircle(g, 105, 0, 1, PI / 2, PI);
  fieldCircle(g, 0, 68, 1, -PI / 2, 0);
  fieldCircle(g, 105, 68, 1, PI, PI * 1.5);

  // Technical Areas (bottom touchline)
  line(g, 33, 68.7, 46, 68.7, 'rgba(226,232,240,0.45)', 1);
  line(g, 33, 72.1, 46, 72.1, 'rgba(226,232,240,0.45)', 1);
  line(g, 33, 68.7, 33, 72.1, 'rgba(226,232,240,0.45)', 1);
  line(g, 46, 68.7, 46, 72.1, 'rgba(226,232,240,0.45)', 1);

  line(g, 59, 68.7, 72, 68.7, 'rgba(226,232,240,0.45)', 1);
  line(g, 59, 72.1, 72, 72.1, 'rgba(226,232,240,0.45)', 1);
  line(g, 59, 68.7, 59, 72.1, 'rgba(226,232,240,0.45)', 1);
  line(g, 72, 68.7, 72, 72.1, 'rgba(226,232,240,0.45)', 1);

  // North LED Perimeter Boards
  const ads = [
    (palette.homeId ?? 'OCO').toUpperCase(),
    'ONCE CONTRA ONCE',
    'MATCHDAY LIVE',
    (palette.awayId ?? 'PRO').toUpperCase(),
    'LIGA 2D',
    'NOVA SPORT',
  ];
  for (let i = 0; i < 10; i++) {
    const x = 186 + i * 106.8;
    const isDark = i % 2 === 0;
    g.fillStyle = isDark ? '#0e1b36' : '#8b1e2f';
    g.fillRect(x, 129, 105, 13);
    g.fillStyle = isDark ? '#38bdf8' : '#fef08a';
    g.fillRect(x, 129, 105, 1.5);
    g.fillStyle = '#ffffff';
    g.font = 'bold 7.5px Arial';
    g.textAlign = 'center';
    g.fillText(ads[i % ads.length], x + 52.5, 138.5);
  }

  // West & East Angled LED Perimeter Boards behind goals
  for (const side of ['left', 'right'] as const) {
    const pTop = project(side === 'left' ? -3.4 : 108.4, 0);
    const pBot = project(side === 'left' ? -3.4 : 108.4, 68);
    const dx = side === 'left' ? -8 : 8;
    polygon(
      g,
      [
        pTop,
        { x: pTop.x + dx, y: pTop.y - 4 },
        { x: pBot.x + dx, y: pBot.y - 4 },
        pBot,
      ],
      side === 'left' ? '#7f1d2e' : '#10244a'
    );
    g.strokeStyle = side === 'left' ? '#fb7185' : '#38bdf8';
    g.lineWidth = 1.2;
    g.beginPath();
    g.moveTo(pTop.x, pTop.y);
    g.lineTo(pBot.x, pBot.y);
    g.stroke();
  }

  // Covered Team Dugouts (Banquillos) with bench seats & staff silhouettes
  for (const [idx, x] of [410, 815].entries()) {
    const benchGrad = g.createLinearGradient(0, 709, 0, 738);
    benchGrad.addColorStop(0, '#94a3b8');
    benchGrad.addColorStop(0.25, '#2b3949');
    benchGrad.addColorStop(1, '#0c131d');
    g.fillStyle = benchGrad;
    g.fillRect(x, 710, 195, 27);
    g.strokeStyle = 'rgba(255,255,255,0.22)';
    g.lineWidth = 1;
    g.strokeRect(x, 710, 195, 27);

    const seatColor = idx === 0 ? homeP : awayP;
    for (let j = 0; j < 11; j++) {
      const sx = x + 10 + j * 16.2;
      g.fillStyle = '#060c14';
      g.fillRect(sx, 714, 11, 18);
      // Team seat / substitute jersey dot
      g.fillStyle = seatColor;
      g.fillRect(sx + 2, 717, 7, 6);
    }
  }

  // Fourth official table between dugouts
  g.fillStyle = '#eab308';
  g.fillRect(686, 714, 68, 22);
  g.fillStyle = '#0f172a';
  g.fillRect(692, 718, 56, 14);

  // 9 Stadium Roof Floodlights with warm radial halos
  for (let i = 0; i < 9; i++) {
    const fx = 160 + i * 140;
    const fy = 31;
    const glow = g.createRadialGradient(fx, fy, 1, fx, fy, 78);
    glow.addColorStop(0, 'rgba(255, 255, 255, 0.88)');
    glow.addColorStop(0.18, 'rgba(210, 234, 255, 0.24)');
    glow.addColorStop(1, 'rgba(200, 224, 255, 0)');
    g.fillStyle = glow;
    g.fillRect(fx - 78, 0, 156, 112);

    g.fillStyle = '#ffffff';
    g.fillRect(fx - 5, fy - 3, 10, 5);
  }

  // Stadium surround frost dusting or rain sheen
  if (isSnow) {
    g.fillStyle = 'rgba(225, 238, 255, 0.16)';
    for (let i = 0; i < 4200; i++) {
      const sx = seededNoise(i * 19 + 5) * W;
      const sy = 140 + seededNoise(i * 23 + 9) * 580;
      g.fillRect(sx, sy, 1.5 + seededNoise(i * 7) * 2.5, 1.2);
    }
  } else if (isRain) {
    g.fillStyle = 'rgba(8, 20, 42, 0.14)';
    g.fillRect(0, 0, W, H);
  }

  const vignette = g.createRadialGradient(720, 420, 400, 720, 420, 890);
  vignette.addColorStop(0, '#00000000');
  vignette.addColorStop(1, '#020710aa');
  g.fillStyle = vignette;
  g.fillRect(0, 0, W, H);

  return stadium;
}
