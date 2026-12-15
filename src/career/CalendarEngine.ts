const MONTH_NAMES = [
  'ENE', 'FEB', 'MAR', 'ABR', 'MAY', 'JUN',
  'JUL', 'AGO', 'SEP', 'OCT', 'NOV', 'DIC',
];

export function parseIsoDate(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

export function toIsoDate(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDays(dateStr: string, days: number): string {
  const dt = parseIsoDate(dateStr);
  dt.setUTCDate(dt.getUTCDate() + days);
  return toIsoDate(dt);
}

export function daysBetween(a: string, b: string): number {
  const ms = parseIsoDate(b).getTime() - parseIsoDate(a).getTime();
  return Math.round(ms / 86_400_000);
}

export function compareDates(a: string, b: string): number {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

export function formatDateShortEs(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  return `${String(d).padStart(2, '0')} ${MONTH_NAMES[(m - 1) % 12]} ${y}`;
}

export function isTransferWindowOpen(dateStr: string): { open: boolean; windowName: string } {
  const [, m] = dateStr.split('-').map(Number);
  if (m === 7 || m === 8) return { open: true, windowName: 'Mercado de Verano' };
  if (m === 1) return { open: true, windowName: 'Mercado de Invierno' };
  return { open: false, windowName: 'Mercado cerrado' };
}

export function distributeSeasonDates(
  seasonStartYear: number,
  pd1Rounds: number,
  pd2Rounds: number
): {
  pd1Dates: string[];
  pd2Dates: string[];
  copaDates: string[];
  euroDates: string[];
} {
  const seasonStart = `${seasonStartYear}-08-15`;
  const pd1Dates: string[] = [];
  const pd2Dates: string[] = [];

  for (let r = 0; r < pd1Rounds; r++) {
    pd1Dates.push(addDays(seasonStart, r * 7 + (r >= 19 ? 14 : 0)));
  }

  for (let r = 0; r < pd2Rounds; r++) {
    pd2Dates.push(addDays(seasonStart, r * 7));
  }

  // 6 rondas coperas repartidas entre miércoles clave
  const copaOffsets = [47, 82, 117, 152, 194, 248];
  const copaDates = copaOffsets.map((offset) => addDays(seasonStart, offset));

  // 3 rondas continentales (Cuartos, Semifinales, Final)
  const euroOffsets = [68, 138, 232];
  const euroDates = euroOffsets.map((offset) => addDays(seasonStart, offset));

  return { pd1Dates, pd2Dates, copaDates, euroDates };
}
