import { clamp } from '../sim/math';
import type { CareerClub, CareerState, LeagueTableRow } from './CareerState';
import { addInboxMessage } from './NewsEngine';

export function initialBoardObjective(club: CareerClub): string {
  if (club.division === 1) {
    if (club.reputation >= 84) return 'Luchar por el título de Primera División';
    if (club.reputation >= 74) return 'Clasificar a competiciones europeas (Top 6)';
    if (club.reputation >= 66) return 'Finalizar en mitad de tabla';
    return 'Evitar el descenso de Primera División';
  }
  if (club.reputation >= 63) return 'Pelear por el ascenso a Primera División';
  return 'Consolidar al club en Segunda División';
}

export function evaluateBoardProgress(
  state: CareerState,
  table: LeagueTableRow[]
): void {
  const userClub = state.clubs.find((c) => c.id === state.userClubId);
  if (!userClub) return;
  const pos = table.findIndex((r) => r.clubId === userClub.id) + 1;
  if (pos <= 0) return;

  let targetMaxPos = userClub.division === 1 ? 12 : 12;
  if (userClub.reputation >= 84 && userClub.division === 1) targetMaxPos = 2;
  else if (userClub.reputation >= 74 && userClub.division === 1) targetMaxPos = 6;
  else if (userClub.division === 1) targetMaxPos = 17;
  else if (userClub.reputation >= 63) targetMaxPos = 5;

  const delta = pos <= targetMaxPos ? 2 : pos <= targetMaxPos + 4 ? -1 : -3;
  userClub.boardConfidence = clamp(userClub.boardConfidence + delta, 10, 100);
  userClub.fanMood = clamp(userClub.fanMood + delta, 10, 100);
}

export function upgradeFacility(
  state: CareerState,
  club: CareerClub,
  facility: 'trainingFacility' | 'youthFacility' | 'scoutingNetwork'
): { ok: boolean; message: string } {
  const current = club[facility];
  if (current >= 5) {
    return { ok: false, message: 'Esta instalación ya está al nivel máximo (5/5).' };
  }
  const cost = current * 2_200_000;
  if (club.balance < cost) {
    return {
      ok: false,
      message: `Fondos insuficientes: necesitas ${(cost / 1_000_000).toFixed(1)} M€ en caja.`,
    };
  }
  club.balance -= cost;
  club[facility] = current + 1;
  state.finances.unshift({
    id: `FIN-FAC-${Date.now()}`,
    date: state.currentDate,
    clubId: club.id,
    category: 'facilities',
    description: `Mejora de infraestructura (${facility}) a nivel ${club[facility]}/5`,
    amount: -cost,
  });
  addInboxMessage(
    state,
    'Consejo de Administración',
    `Infraestructura ampliada al nivel ${club[facility]}`,
    `La directiva ha aprobado la obra solicitada por un importe de ${(cost / 1_000_000).toFixed(1)} M€.`
  );
  return { ok: true, message: `Instalación mejorada al nivel ${club[facility]}/5.` };
}

export type BoardRequestKind = 'transfer_budget' | 'wage_budget' | 'facilities' | 'contract_renewal';

export function requestBoardAction(
  state: CareerState,
  club: CareerClub,
  kind: BoardRequestKind
): { ok: boolean; message: string } {
  const used = club.boardRequestsUsedSeason ?? 0;
  if (used >= 3) {
    return { ok: false, message: 'Has alcanzado el límite de 3 peticiones a la directiva esta temporada.' };
  }
  if (club.boardConfidence < 55) {
    return { ok: false, message: 'La confianza de la directiva es demasiado baja (< 55%) para aprobar peticiones.' };
  }

  club.boardRequestsUsedSeason = used + 1;

  if (kind === 'transfer_budget') {
    if (club.balance < 4_000_000) {
      return { ok: false, message: 'El consejo rechaza ampliar fichajes por falta de liquidez en caja.' };
    }
    const boost = Math.round(Math.min(club.balance * 0.18, club.division === 1 ? 8_000_000 : 2_000_000));
    club.transferBudget += boost;
    addInboxMessage(
      state,
      'Consejo de Administración',
      'Ampliación de presupuesto aprobada',
      `La directiva aprueba una partida extra de ${(boost / 1_000_000).toFixed(2)} M€ para traspasos.`
    );
    return { ok: true, message: `Presupuesto de fichajes incrementado en ${(boost / 1_000_000).toFixed(2)} M€.` };
  }

  if (kind === 'wage_budget') {
    const boost = Math.round(club.wageBudget * 0.15);
    club.wageBudget += boost;
    return { ok: true, message: `Límite salarial semanal aumentado en +${boost.toLocaleString('es-ES')} €.` };
  }

  if (kind === 'facilities') {
    return upgradeFacility(state, club, 'trainingFacility');
  }

  // contract_renewal
  if (club.boardConfidence >= 70) {
    club.boardConfidence = clamp(club.boardConfidence + 6, 10, 100);
    if (state.managerProfile) {
      state.managerProfile.reputation = clamp(state.managerProfile.reputation + 2, 1, 99);
    }
    return { ok: true, message: 'La directiva ratifica tu continuidad y renueva tu contrato como mánager.' };
  }
  return { ok: false, message: 'La directiva prefiere esperar al cierre de temporada antes de renovar.' };
}

export function hireStaffMember(
  state: CareerState,
  staffId: string,
  club: CareerClub
): { ok: boolean; message: string } {
  const member = state.staff.find((s) => s.id === staffId);
  if (!member) return { ok: false, message: 'Técnico no encontrado.' };
  if (member.clubId === club.id) return { ok: false, message: 'Ya forma parte de tu cuerpo técnico.' };

  const signingCost = member.clubId ? member.weeklyWage * 12 : member.weeklyWage * 4;
  if (club.balance < signingCost) {
    return { ok: false, message: `Fondos insuficientes (${signingCost.toLocaleString('es-ES')} € necesarios).` };
  }
  club.balance -= signingCost;
  member.clubId = club.id;
  member.contractExpiresAt = `${state.season + 3}-06-30`;
  state.finances.unshift({
    id: `FIN-STF-${Date.now()}`,
    date: state.currentDate,
    clubId: club.id,
    category: 'staff',
    description: `Contratación de ${member.name} (${member.role})`,
    amount: -signingCost,
  });
  return { ok: true, message: `${member.name} se incorpora como ${member.role}.` };
}

export function fireStaffMember(
  state: CareerState,
  staffId: string,
  club: CareerClub
): { ok: boolean; message: string } {
  const member = state.staff.find((s) => s.id === staffId && s.clubId === club.id);
  if (!member) return { ok: false, message: 'Miembro del cuerpo técnico no encontrado.' };
  const severance = member.weeklyWage * 6;
  club.balance -= severance;
  member.clubId = null;
  state.finances.unshift({
    id: `FIN-STF-OUT-${Date.now()}`,
    date: state.currentDate,
    clubId: club.id,
    category: 'staff',
    description: `Finiquito de ${member.name} (${member.role})`,
    amount: -severance,
  });
  return { ok: true, message: `${member.name} ha rescindido su contrato (finiquito ${(severance / 1000).toFixed(0)} mil €).` };
}

export function renewStaffContract(
  state: CareerState,
  staffId: string,
  weeklyWage: number,
  years: number
): { ok: boolean; message: string } {
  const member = state.staff.find((s) => s.id === staffId);
  if (!member) return { ok: false, message: 'Técnico no encontrado.' };
  if (weeklyWage < member.weeklyWage * 0.9) {
    return { ok: false, message: `${member.name} no acepta una rebaja salarial superior al 10%.` };
  }
  member.weeklyWage = Math.round(weeklyWage);
  member.contractExpiresAt = `${state.season + Math.max(1, Math.min(5, years))}-06-30`;
  return { ok: true, message: `Contrato de ${member.name} ampliado hasta ${member.contractExpiresAt}.` };
}
