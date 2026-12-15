import { FORMATIONS } from '../../sim/physics';
import { positionGroupOf, type PersistentPlayer } from '../../data/players';
import type { CareerClub } from '../../career/CareerState';

function slotSubRole(line: number, y: number): 'GK' | 'LB' | 'CB' | 'RB' | 'MID' | 'LW' | 'RW' | 'FWD' {
  if (line === 0) return 'GK';
  if (line === 1) {
    if (y < 20) return 'LB';
    if (y > 48) return 'RB';
    return 'CB';
  }
  if (line === 2) {
    if (y < 16) return 'LW';
    if (y > 52) return 'RW';
    return 'MID';
  }
  if (y < 18) return 'LW';
  if (y > 50) return 'RW';
  return 'FWD';
}

export function scorePlayerForSlot(
  player: PersistentPlayer,
  line: number,
  y: number,
  currentDate: string
): number {
  if (player.injuredUntil && player.injuredUntil > currentDate) return -10000;
  if (player.suspendedMatches > 0) return -10000;

  const target = slotSubRole(line, y);
  const pos = player.primaryPosition;
  const group = positionGroupOf(pos);
  let fit = 0;

  if (target === 'GK') {
    fit = group === 'GK' ? 45 : -80;
  } else if (group === 'GK') {
    fit = -80;
  } else if (target === 'CB') {
    fit = pos === 'DFC' ? 28 : group === 'DEF' ? 12 : pos === 'MCD' ? 6 : -10;
  } else if (target === 'LB') {
    fit = pos === 'LI' ? 28 : pos === 'LD' ? 18 : group === 'DEF' ? 10 : 0;
  } else if (target === 'RB') {
    fit = pos === 'LD' ? 28 : pos === 'LI' ? 18 : group === 'DEF' ? 10 : 0;
  } else if (target === 'MID') {
    fit = group === 'MID' ? 24 : group === 'DEF' || group === 'WING' ? 8 : 2;
  } else if (target === 'LW') {
    fit = pos === 'EI' ? 26 : pos === 'ED' ? 19 : group === 'FWD' ? 10 : group === 'MID' ? 6 : 0;
  } else if (target === 'RW') {
    fit = pos === 'ED' ? 26 : pos === 'EI' ? 19 : group === 'FWD' ? 10 : group === 'MID' ? 6 : 0;
  } else if (target === 'FWD') {
    fit = pos === 'DC' ? 28 : group === 'WING' ? 14 : pos === 'MCO' ? 8 : -6;
  }

  return player.overall + fit + (player.fitness - 0.8) * 30 + (player.sharpness - 75) * 0.1;
}

export function selectBestLineup(
  club: CareerClub,
  clubPlayers: PersistentPlayer[],
  currentDate: string
): { starters: string[]; bench: string[] } {
  const slots = FORMATIONS[club.formation] ?? FORMATIONS['4-3-3'];
  const available = clubPlayers.filter(
    (p) => (!p.injuredUntil || p.injuredUntil <= currentDate) && p.suspendedMatches <= 0
  );
  const pool = available.length >= 11 ? available : clubPlayers;
  const used = new Set<string>();
  const starters: string[] = [];

  for (const slot of slots) {
    const line = slot[3];
    const y = slot[1];
    let best: PersistentPlayer | null = null;
    let bestScore = -Infinity;

    for (const candidate of pool) {
      if (used.has(candidate.id)) continue;
      const sc = scorePlayerForSlot(candidate, line, y, currentDate);
      if (sc > bestScore) {
        bestScore = sc;
        best = candidate;
      }
    }

    if (best) {
      starters.push(best.id);
      used.add(best.id);
    }
  }

  const bench = pool
    .filter((p) => !used.has(p.id))
    .sort((a, b) => b.overall - a.overall)
    .slice(0, 7)
    .map((p) => p.id);

  return { starters, bench };
}
