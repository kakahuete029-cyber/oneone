import type { PersistentPlayer } from '../data/players';
import { calculateAge } from './PlayerAging';
import type { CareerState, ScoutRegion } from './CareerState';
import { addInboxMessage } from './NewsEngine';

export function getPlayerKnowledge(state: CareerState, player: PersistentPlayer): number {
  if (player.clubId === state.userClubId) return 100;
  return state.scoutKnowledge[player.id] ?? 30;
}

export function assignPlayerScout(state: CareerState, playerId: string, scoutName?: string): void {
  if (state.scoutAssignments.some((a) => a.playerId === playerId && a.active)) return;
  const userClub = state.clubs.find((c) => c.id === state.userClubId);
  const scoutStaff = state.staff.find(
    (s) => s.clubId === state.userClubId && (s.role === 'Ojeador jefe' || s.role === 'Ojeador')
  );
  state.scoutAssignments.push({
    id: `SCT-${Date.now()}-${state.scoutAssignments.length}`,
    scoutName: scoutName ?? scoutStaff?.name ?? 'Red de ojeo',
    targetType: 'player',
    playerId,
    division: userClub?.division,
    progress: state.scoutKnowledge[playerId] ?? 35,
    active: true,
  });
}

export function startRegionScoutMission(
  state: CareerState,
  scoutName: string,
  region: ScoutRegion,
  division?: 1 | 2
): void {
  state.scoutAssignments.unshift({
    id: `SCT-REG-${Date.now()}-${state.scoutAssignments.length}`,
    scoutName,
    targetType: 'region',
    region,
    division,
    discoveredIds: [],
    progress: 10,
    active: true,
  });
}

export function progressScouting(state: CareerState): void {
  const club = state.clubs.find((c) => c.id === state.userClubId);
  const speed = 5 + (club?.scoutingNetwork ?? 2) * 3;
  const playerMap = new Map(state.players.map((p) => [p.id, p]));

  for (const assignment of state.scoutAssignments) {
    if (!assignment.active) continue;
    assignment.progress = Math.min(100, assignment.progress + speed);

    if (assignment.playerId) {
      const current = state.scoutKnowledge[assignment.playerId] ?? 30;
      const next = Math.min(100, Math.max(current, assignment.progress));
      state.scoutKnowledge[assignment.playerId] = next;

      if (next >= 100) {
        assignment.active = false;
        const player = playerMap.get(assignment.playerId);
        if (player) {
          addInboxMessage(
            state,
            assignment.scoutName,
            `Informe completo: ${player.displayName}`,
            `Seguimiento completado sobre ${player.firstName} ${player.lastName} (${player.primaryPosition}). Media ${player.overall}, potencial ${player.potential} y valor de mercado ${(player.marketValue / 1_000_000).toFixed(2)} M€.`,
            'scouting'
          );
        }
      }
    } else if (assignment.targetType === 'region' && assignment.progress >= 100) {
      assignment.active = false;
      const clubDivMap = new Map(state.clubs.map((c) => [c.id, c.division]));
      const candidates = state.players
        .filter((p) => {
          if (p.clubId === state.userClubId) return false;
          if (assignment.division && p.clubId && clubDivMap.get(p.clubId) !== assignment.division) return false;
          if (assignment.region === 'España' && p.nationality !== 'España') return false;
          if (assignment.region === 'Sudamérica' && !['Argentina', 'Brasil', 'Uruguay', 'Colombia'].includes(p.nationality)) return false;
          return p.potential >= 76 || p.overall >= 74;
        })
        .sort((a, b) => b.potential - a.potential)
        .slice(0, 6);

      assignment.discoveredIds = candidates.map((c) => c.id);
      for (const c of candidates) {
        state.scoutKnowledge[c.id] = Math.max(state.scoutKnowledge[c.id] ?? 30, 88);
      }
      addInboxMessage(
        state,
        assignment.scoutName,
        `Misión completada: ${assignment.region ?? 'Ojeo general'}`,
        `Se han detectado ${candidates.length} objetivos recomendados listos para revisar en la red de ojeo.`,
        'scouting'
      );
    }
  }
}

export function buildScoutReport(state: CareerState, player: PersistentPlayer): {
  knowledge: number;
  grade: 'A+' | 'A' | 'B' | 'C';
  recommendation: string;
  strengths: string[];
  weaknesses: string[];
  estimatedPrice: number;
} {
  const knowledge = getPlayerKnowledge(state, player);
  const age = calculateAge(player.birthDate, state.currentDate);
  const a = player.attributes;
  const entries: Array<[string, number]> = [
    ['Velocidad', a.pace],
    ['Resistencia', a.stamina],
    ['Pase', a.passing],
    ['Visión', a.vision],
    ['Regate', a.dribbling],
    ['Definición', a.finishing],
    ['Entradas', a.tackling],
    ['Marcaje', a.marking],
    ['Decisiones', a.decisions],
    ['Colocación', a.positioning],
  ];
  const sorted = [...entries].sort((x, y) => y[1] - x[1]);
  const strengths = sorted.slice(0, 3).map(([k, v]) => `${k} (${v})`);
  const weaknesses = sorted.slice(-2).map(([k, v]) => `${k} (${v})`);

  const score = player.overall * 0.65 + player.potential * 0.35 - Math.max(0, age - 29) * 1.4;
  const grade: 'A+' | 'A' | 'B' | 'C' = score >= 82 ? 'A+' : score >= 75 ? 'A' : score >= 68 ? 'B' : 'C';
  const recommendation =
    grade === 'A+'
      ? 'Fichaje prioritario: impacto inmediato y revalorización asegurada.'
      : grade === 'A'
        ? 'Muy recomendable para elevar el nivel competitivo de la plantilla.'
        : grade === 'B'
          ? 'Opción válida como fondo de armario o cesión estratégica.'
          : 'Descartar salvo necesidad urgente de plantilla.';

  return {
    knowledge,
    grade,
    recommendation,
    strengths,
    weaknesses,
    estimatedPrice: Math.round(player.marketValue * (player.transferListed ? 0.85 : 1.15)),
  };
}
