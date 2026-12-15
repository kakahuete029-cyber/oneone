import { calculateAge } from '../career/PlayerAging';
import type { CareerState } from '../career/CareerState';
import type { ActiveCareerMatchConfig } from '../career/MatchBridge';
import type { Club } from '../data/clubs';
import { buildInitialWorldPlayers, type PersistentPlayer } from '../data/players';
import { clamp } from './math';
import type { MatchState, Player } from './types';

export type FormResult = 'V' | 'E' | 'D';

export interface PlayedMatchRecord {
  homeClubId: string;
  awayClubId: string;
  homeGoals: number;
  awayGoals: number;
  date?: string;
}

export const QUICK_MATCH_HISTORY_KEY = 'oco:quick-match-history:v1';

export function readQuickMatchHistory(): PlayedMatchRecord[] {
  try {
    if (typeof localStorage === 'undefined') return [];
    const raw = localStorage.getItem(QUICK_MATCH_HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as PlayedMatchRecord[]) : [];
  } catch {
    return [];
  }
}

export function recordQuickMatchResult(record: PlayedMatchRecord): void {
  try {
    if (typeof localStorage === 'undefined') return;
    const existing = readQuickMatchHistory();
    const next = [
      ...existing,
      {
        homeClubId: record.homeClubId,
        awayClubId: record.awayClubId,
        homeGoals: Math.max(0, Math.round(record.homeGoals)),
        awayGoals: Math.max(0, Math.round(record.awayGoals)),
        date: record.date ?? new Date().toISOString(),
      },
    ].slice(-120);
    localStorage.setItem(QUICK_MATCH_HISTORY_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
}

export interface BroadcastLineupPlayer {
  id: number;
  shirtNumber: number;
  displayName: string;
  shortName: string;
  line: number;
  keeper: boolean;
  isCaptain: boolean;
  /** Normalized 0..100 horizontal coordinate on vertical pitch (left -> right) */
  pitchX: number;
  /** Normalized 0..100 vertical coordinate on vertical pitch (0 = top/attack, 100 = bottom/GK) */
  pitchY: number;
}

export interface BroadcastBenchPlayer {
  id: string;
  shirtNumber: number;
  displayName: string;
  position: string;
}

export interface BroadcastTeamInfo {
  id: string;
  name: string;
  primary: string;
  secondary: string;
  formation: string;
  managerName: string;
  starters: BroadcastLineupPlayer[];
  bench: BroadcastBenchPlayer[];
  form: FormResult[];
  matchesPlayed: number;
  squadValueMillions: number;
  averageXiAge: number;
  goalsLast5: number;
  goalsPerMatch: number;
}

export interface PreMatchBroadcastData {
  competitionLabel: string;
  matchSubtitle: string;
  home: BroadcastTeamInfo;
  away: BroadcastTeamInfo;
}

let cachedWorldPlayers: PersistentPlayer[] | null = null;

function getWorldPlayers(): PersistentPlayer[] {
  if (!cachedWorldPlayers) {
    cachedWorldPlayers = buildInitialWorldPlayers().players;
  }
  return cachedWorldPlayers;
}

export function extractSurname(fullName: string): string {
  const cleaned = fullName.trim();
  if (!cleaned) return 'JUGADOR';
  const parts = cleaned.split(/\s+/);
  if (parts.length === 1) return parts[0].toUpperCase();
  return parts[parts.length - 1].toUpperCase();
}

export function mapPitchToVerticalDiagram(
  p: Pick<Player, 'team' | 'hx' | 'hy' | 'keeper'>,
  maxOutfieldDepth?: number
): { pitchX: number; pitchY: number } {
  if (p.keeper) {
    return { pitchX: 50, pitchY: 89.5 };
  }

  const relDepth = p.team === 0 ? p.hx : 105 - p.hx;
  const relWidth = p.team === 0 ? p.hy : 68 - p.hy;
  const spanMax = Math.max(50, maxOutfieldDepth ?? relDepth);

  // Kickoff formation anchors span [17 .. spanMax] -> bottom-to-top [72 .. 18]
  const t = clamp((relDepth - 17) / Math.max(10, spanMax - 17), 0, 1);
  const pitchY = clamp(72 - t * 54, 17, 74);
  const pitchX = clamp(12 + (relWidth / 68) * 76, 12, 88);

  return {
    pitchX: Number(pitchX.toFixed(1)),
    pitchY: Number(pitchY.toFixed(1)),
  };
}

function buildStarters(
  pitchPlayers: Player[],
  captainPitchNumber?: number
): BroadcastLineupPlayer[] {
  const sorted = [...pitchPlayers].sort((a, b) => {
    if (a.keeper !== b.keeper) return a.keeper ? -1 : 1;
    if (a.line !== b.line) return a.line - b.line;
    const ay = a.team === 0 ? a.hy : 68 - a.hy;
    const by = b.team === 0 ? b.hy : 68 - b.hy;
    return ay - by;
  });

  const maxOutfieldDepth = sorted
    .filter((p) => !p.keeper)
    .reduce(
      (max, p) => Math.max(max, p.team === 0 ? p.hx : 105 - p.hx),
      50
    );

  const captainId =
    sorted.find((p) => p.n === captainPitchNumber)?.id ??
    sorted.find((p) => !p.keeper && p.line === 1)?.id ??
    sorted[0]?.id;

  return sorted.map((p) => {
    const coords = mapPitchToVerticalDiagram(p, maxOutfieldDepth);
    return {
      id: p.id,
      shirtNumber: p.n,
      displayName: p.name,
      shortName: extractSurname(p.name),
      line: p.line,
      keeper: p.keeper,
      isCaptain: p.id === captainId,
      pitchX: coords.pitchX,
      pitchY: coords.pitchY,
    };
  });
}

function resolveClubFormAndGoals(
  clubId: string,
  careerState?: CareerState | null,
  quickHistory?: readonly PlayedMatchRecord[]
): { form: FormResult[]; goalsLast5: number; goalsPerMatch: number; matchesPlayed: number } {
  const rawPlayed: PlayedMatchRecord[] = careerState
    ? careerState.matches
        .filter((m) => m.played && (m.homeClubId === clubId || m.awayClubId === clubId))
        .slice()
        .sort((a, b) => a.date.localeCompare(b.date))
    : (quickHistory ?? []).filter((m) => m.homeClubId === clubId || m.awayClubId === clubId);

  if (rawPlayed.length === 0) {
    return {
      form: [],
      goalsLast5: 0,
      goalsPerMatch: 0,
      matchesPlayed: 0,
    };
  }

  const last5 = rawPlayed.slice(-5);
  const form: FormResult[] = last5.map((m) => {
    const gf = m.homeClubId === clubId ? m.homeGoals : m.awayGoals;
    const ga = m.homeClubId === clubId ? m.awayGoals : m.homeGoals;
    return gf > ga ? 'V' : gf === ga ? 'E' : 'D';
  });
  const goalsLast5 = last5.reduce(
    (sum, m) => sum + (m.homeClubId === clubId ? m.homeGoals : m.awayGoals),
    0
  );
  const totalGoals = rawPlayed.reduce(
    (sum, m) => sum + (m.homeClubId === clubId ? m.homeGoals : m.awayGoals),
    0
  );

  return {
    form,
    goalsLast5,
    goalsPerMatch: Number((totalGoals / rawPlayed.length).toFixed(1)),
    matchesPlayed: rawPlayed.length,
  };
}

export function buildPreMatchBroadcastData(params: {
  matchState: MatchState;
  homeClub: Club;
  awayClub: Club;
  homeManagerName?: string;
  awayManagerName?: string;
  careerConfig?: ActiveCareerMatchConfig | null;
  careerState?: CareerState | null;
  quickHistory?: readonly PlayedMatchRecord[];
}): PreMatchBroadcastData {
  const { matchState, homeClub, awayClub, careerConfig, careerState, quickHistory } = params;
  const worldPlayers = careerState ? careerState.players : getWorldPlayers();

  const buildTeam = (teamIndex: 0 | 1): BroadcastTeamInfo => {
    const club = teamIndex === 0 ? homeClub : awayClub;
    const careerClub =
      teamIndex === 0 ? careerConfig?.homeClub : careerConfig?.awayClub;
    const pitchPlayers = matchState.players.filter((p) => p.team === teamIndex);
    const clubSquad = worldPlayers.filter((p) => p.clubId === club.id);
    const starterPitchNumbers = new Set(pitchPlayers.map((p) => p.n));

    const captainId = careerClub?.setPieces?.captainId;
    const captainPlayer = captainId
      ? clubSquad.find((p) => p.id === captainId)
      : undefined;

    const starters = buildStarters(pitchPlayers, captainPlayer?.shirtNumber);

    const benchSource: PersistentPlayer[] = careerConfig
      ? teamIndex === 0
        ? careerConfig.homeBench
        : careerConfig.awayBench
      : clubSquad
          .filter((p) => !starterPitchNumbers.has(p.shirtNumber))
          .slice(0, 7);

    const bench: BroadcastBenchPlayer[] = benchSource.slice(0, 8).map((p) => ({
      id: p.id,
      shirtNumber: p.shirtNumber,
      displayName: p.displayName,
      position: p.primaryPosition,
    }));

    const totalMarketValue = clubSquad.reduce(
      (sum, p) => sum + (p.marketValue || 0),
      0
    );
    const squadValueMillions = Math.round(totalMarketValue / 1_000_000);

    const refDate = careerState?.currentDate ?? '2026-08-15';
    const matchedQuickStarters = pitchPlayers
      .map((sp) => clubSquad.find((p) => p.shirtNumber === sp.n))
      .filter((p): p is PersistentPlayer => Boolean(p));

    const xiReferencePlayers = careerConfig
      ? teamIndex === 0
        ? careerConfig.homeLineup
        : careerConfig.awayLineup
      : matchedQuickStarters.length >= 8
        ? matchedQuickStarters
        : clubSquad.slice(0, 11);

    const averageXiAge =
      xiReferencePlayers.length > 0
        ? Number(
            (
              xiReferencePlayers.reduce(
                (sum, p) => sum + calculateAge(p.birthDate, refDate),
                0
              ) / xiReferencePlayers.length
            ).toFixed(1)
          )
        : 0;

    const formStats = resolveClubFormAndGoals(
      club.id,
      careerState,
      quickHistory
    );

    const clubCoachName = careerState?.coaches.find((c) => c.clubId === club.id)?.name;
    const managerName =
      teamIndex === 0
        ? params.homeManagerName ??
          (careerState?.userClubId === club.id ? careerState.managerName : clubCoachName) ??
          'Míster'
        : params.awayManagerName ??
          (careerState?.userClubId === club.id ? careerState.managerName : clubCoachName) ??
          `Entrenador ${club.name}`;

    return {
      id: club.id,
      name: club.name,
      primary: club.primary,
      secondary: club.secondary,
      formation: matchState.formations[teamIndex] || club.formation,
      managerName,
      starters,
      bench,
      form: formStats.form,
      matchesPlayed: formStats.matchesPlayed,
      squadValueMillions,
      averageXiAge,
      goalsLast5: formStats.goalsLast5,
      goalsPerMatch: formStats.goalsPerMatch,
    };
  };

  const competitionLabel = careerState
    ? careerConfig
      ? careerState.matches.find((m) => m.id === careerConfig.careerMatchId)
          ?.roundLabel ?? 'JORNADA DE LIGA'
      : 'JORNADA DE LIGA'
    : 'PARTIDO AMISTOSO · 2D';

  return {
    competitionLabel,
    matchSubtitle: `${homeClub.name.toUpperCase()} vs ${awayClub.name.toUpperCase()}`,
    home: buildTeam(0),
    away: buildTeam(1),
  };
}
