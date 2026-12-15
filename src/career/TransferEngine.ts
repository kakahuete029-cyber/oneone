import { estimateWeeklyWage, type PersistentPlayer } from '../data/players';
import type { CareerClub, CareerState, TransferOffer, TransferRecord } from './CareerState';
import { recordFinancialTransaction } from './FinanceEngine';
import { addInboxMessage, addNews } from './NewsEngine';

let transferCounter = 1;

export interface ExecuteTransferResult {
  ok: boolean;
  reason?: string;
  record?: TransferRecord;
}

export function executeTransfer(
  state: CareerState,
  playerId: string,
  toClubId: string,
  fee: number,
  weeklyWage: number,
  years = 3
): ExecuteTransferResult {
  const player = state.players.find((p) => p.id === playerId);
  if (!player) {
    return { ok: false, reason: 'Jugador no encontrado.' };
  }

  const toClub = state.clubs.find((c) => c.id === toClubId);
  if (!toClub) {
    return { ok: false, reason: 'Club comprador no encontrado.' };
  }

  if (player.clubId === toClubId) {
    return { ok: false, reason: 'El jugador ya pertenece a este club.' };
  }

  const fromClub = player.clubId
    ? state.clubs.find((c) => c.id === player.clubId) ?? null
    : null;

  const cleanFee = fromClub ? Math.max(0, Math.round(fee)) : 0;
  if (toClub.transferBudget < cleanFee || toClub.balance < cleanFee) {
    return { ok: false, reason: 'Presupuesto insuficiente para completar el traspaso.' };
  }

  // Retirar de alineación y banquillo del club de origen si existía
  if (fromClub) {
    fromClub.lineupPlayerIds = fromClub.lineupPlayerIds.filter((id) => id !== player.id);
    fromClub.benchPlayerIds = fromClub.benchPlayerIds.filter((id) => id !== player.id);
  }

  // Asegurar ausencia de duplicados en cualquier otro club
  for (const club of state.clubs) {
    if (club.id !== fromClub?.id) {
      club.lineupPlayerIds = club.lineupPlayerIds.filter((id) => id !== player.id);
      club.benchPlayerIds = club.benchPlayerIds.filter((id) => id !== player.id);
    }
  }

  // Balance financiero equilibrado (compra -fee / venta +fee)
  if (cleanFee > 0) {
    recordFinancialTransaction(
      state,
      toClub,
      'transfer_out',
      `Fichaje de ${player.displayName}`,
      -cleanFee
    );
    if (fromClub) {
      recordFinancialTransaction(
        state,
        fromClub,
        'transfer_in',
        `Venta de ${player.displayName}`,
        cleanFee
      );
    }
  }

  const currentYear = Number(state.currentDate.slice(0, 4));
  const usedNumbers = new Set(
    state.players.filter((p) => p.clubId === toClub.id).map((p) => p.shirtNumber)
  );
  let shirt = player.shirtNumber;
  if (shirt < 1 || shirt > 99 || usedNumbers.has(shirt)) {
    shirt = 1;
    while (usedNumbers.has(shirt) && shirt < 99) shirt++;
  }

  player.clubId = toClub.id;
  player.shirtNumber = shirt;
  player.transferListed = false;
  player.morale = Math.min(100, Math.max(70, player.morale + 6));
  player.contract = {
    clubId: toClub.id,
    weeklyWage: Math.max(1200, Math.round(weeklyWage)),
    expiresAt: `${currentYear + Math.max(1, Math.min(5, years))}-06-30`,
    releaseClause: Math.round(Math.max(cleanFee, player.marketValue) * 2.2),
  };

  const record: TransferRecord = {
    id: `TRF-${state.season}-${transferCounter++}`,
    date: state.currentDate,
    season: state.season,
    playerId: player.id,
    playerName: `${player.firstName} ${player.lastName}`,
    fromClubId: fromClub?.id ?? null,
    toClubId: toClub.id,
    fee: cleanFee,
    weeklyWage: player.contract.weeklyWage,
  };
  state.transfers.unshift(record);
  if (state.transfers.length > 5000) state.transfers.length = 5000;

  if (toClub.id === state.userClubId || fromClub?.id === state.userClubId) {
    addNews(
      state,
      'fichaje',
      `${player.displayName} ficha por ${toClub.name}`,
      cleanFee > 0
        ? `Operación cerrada por ${(cleanFee / 1_000_000).toFixed(2)} M€ desde ${fromClub?.name ?? 'agente libre'}.`
        : `${player.displayName} llega libre a ${toClub.name}.`,
      toClub.id
    );
  }

  return { ok: true, record };
}

export function submitUserTransferOffer(
  state: CareerState,
  player: PersistentPlayer,
  userClub: CareerClub,
  fee: number,
  weeklyWage: number,
  years: number
): { accepted: boolean; message: string } {
  const fromClub = player.clubId ? state.clubs.find((c) => c.id === player.clubId) : null;
  const minimumExpected = player.clubId
    ? Math.round(player.marketValue * (player.transferListed ? 0.85 : 1.15))
    : 0;
  const minWage = estimateWeeklyWage(player.overall, userClub.division);

  if (userClub.transferBudget < fee) {
    return { accepted: false, message: 'No dispones de presupuesto de fichajes suficiente.' };
  }

  if (player.clubId && fee < minimumExpected && fee < player.contract.releaseClause) {
    const offer: TransferOffer = {
      id: `OFF-${Date.now()}`,
      date: state.currentDate,
      playerId: player.id,
      fromClubId: player.clubId,
      toClubId: userClub.id,
      fee,
      weeklyWage,
      years,
      status: 'rejected',
      direction: 'outgoing',
    };
    state.offers.unshift(offer);
    return {
      accepted: false,
      message: `${fromClub?.name ?? 'El club'} rechaza ${(fee / 1_000_000).toFixed(2)} M€ (valoración ~${(minimumExpected / 1_000_000).toFixed(2)} M€).`,
    };
  }

  if (weeklyWage < minWage * 0.85) {
    return {
      accepted: false,
      message: `${player.displayName} solicita al menos ${Math.round(minWage * 0.85)} €/sem.`,
    };
  }

  const res = executeTransfer(state, player.id, userClub.id, player.clubId ? fee : 0, weeklyWage, years);
  if (!res.ok) {
    return { accepted: false, message: res.reason ?? 'No se pudo completar el fichaje.' };
  }

  return {
    accepted: true,
    message: `¡Fichaje oficial! ${player.displayName} ya forma parte de ${userClub.name}.`,
  };
}

export function respondToIncomingOffer(
  state: CareerState,
  offerId: string,
  accept: boolean
): { ok: boolean; message: string } {
  const offer = state.offers.find((o) => o.id === offerId && o.status === 'pending');
  if (!offer) return { ok: false, message: 'Oferta no disponible.' };

  if (!accept) {
    offer.status = 'rejected';
    return { ok: true, message: 'Has rechazado la oferta de traspaso.' };
  }

  const res = executeTransfer(
    state,
    offer.playerId,
    offer.toClubId,
    offer.fee,
    offer.weeklyWage,
    offer.years
  );
  if (!res.ok) {
    offer.status = 'rejected';
    return { ok: false, message: res.reason ?? 'El club comprador retiró la oferta.' };
  }
  offer.status = 'accepted';
  return { ok: true, message: 'Venta completada y fondos ingresados en caja.' };
}

export function generateIncomingUserOffer(
  state: CareerState,
  rng: () => number
): void {
  const userPlayers = state.players.filter((p) => p.clubId === state.userClubId);
  if (userPlayers.length <= 18) return;
  const candidates = userPlayers.filter((p) => p.transferListed || p.overall >= 72);
  if (candidates.length === 0) return;
  const target = candidates[Math.floor(rng() * candidates.length)];

  const buyers = state.clubs.filter(
    (c) => c.id !== state.userClubId && c.transferBudget >= target.marketValue * 0.8
  );
  if (buyers.length === 0) return;
  const buyer = buyers[Math.floor(rng() * buyers.length)];
  const offerFee = Math.round(target.marketValue * (0.9 + rng() * 0.35));

  const offer: TransferOffer = {
    id: `OFF-${state.season}-${Date.now()}-${Math.floor(rng() * 1000)}`,
    date: state.currentDate,
    playerId: target.id,
    fromClubId: state.userClubId,
    toClubId: buyer.id,
    fee: offerFee,
    weeklyWage: Math.round(target.contract.weeklyWage * 1.15),
    years: 4,
    status: 'pending',
    direction: 'incoming',
  };
  state.offers.unshift(offer);
  addInboxMessage(
    state,
    buyer.name,
    `Oferta por ${target.displayName}: ${(offerFee / 1_000_000).toFixed(2)} M€`,
    `${buyer.name} ha presentado una oferta formal de ${(offerFee / 1_000_000).toFixed(2)} M€ por ${target.firstName} ${target.lastName}.`,
    'transfers'
  );
}

export function toggleShortlist(state: CareerState, playerId: string): boolean {
  if (!state.shortlistIds) state.shortlistIds = [];
  const idx = state.shortlistIds.indexOf(playerId);
  if (idx >= 0) {
    state.shortlistIds.splice(idx, 1);
    return false;
  }
  state.shortlistIds.push(playerId);
  return true;
}

export interface NegotiatedOfferInput {
  fee: number;
  weeklyWage: number;
  years: number;
  signingBonus?: number;
  goalBonus?: number;
  agentFee?: number;
  sellOnPct?: number;
  releaseClause?: number;
  swapPlayerId?: string;
}

export function submitNegotiatedTransferOffer(
  state: CareerState,
  player: PersistentPlayer,
  userClub: CareerClub,
  input: NegotiatedOfferInput
): { accepted: boolean; message: string } {
  const fromClub = player.clubId ? state.clubs.find((c) => c.id === player.clubId) ?? null : null;
  const swapPlayer = input.swapPlayerId
    ? state.players.find((p) => p.id === input.swapPlayerId && p.clubId === userClub.id)
    : undefined;

  const signingBonus = Math.max(0, Math.round(input.signingBonus ?? 0));
  const agentFee = Math.max(0, Math.round(input.agentFee ?? 0));
  const totalCashNeeded = (fromClub ? Math.max(0, Math.round(input.fee)) : 0) + signingBonus + agentFee;

  if (userClub.transferBudget < totalCashNeeded || userClub.balance < totalCashNeeded) {
    return {
      accepted: false,
      message: `Presupuesto insuficiente: la operación requiere ${(totalCashNeeded / 1_000_000).toFixed(2)} M€ entre traspaso, prima y agente.`,
    };
  }

  const swapCredit = swapPlayer ? Math.round(swapPlayer.marketValue * 0.85) : 0;
  const sellOnBoost = (input.sellOnPct ?? 0) * 0.008;
  const effectiveOfferValue = input.fee + swapCredit + Math.round(input.fee * sellOnBoost);

  const minimumExpected = fromClub
    ? Math.round(player.marketValue * (player.transferListed ? 0.84 : 1.12))
    : 0;

  if (fromClub && effectiveOfferValue < minimumExpected && input.fee < player.contract.releaseClause) {
    state.offers.unshift({
      id: `OFF-${Date.now()}`,
      date: state.currentDate,
      playerId: player.id,
      fromClubId: fromClub.id,
      toClubId: userClub.id,
      fee: input.fee,
      weeklyWage: input.weeklyWage,
      years: input.years,
      status: 'rejected',
      direction: 'outgoing',
      kind: swapPlayer ? 'swap' : 'transfer',
      swapPlayerId: swapPlayer?.id,
      signingBonus,
      goalBonus: input.goalBonus,
      agentFee,
      sellOnPct: input.sellOnPct,
      releaseClause: input.releaseClause,
    });
    return {
      accepted: false,
      message: `${fromClub.name} rechaza la propuesta (valoración total esperada ~${(minimumExpected / 1_000_000).toFixed(2)} M€).`,
    };
  }

  const baseWage = estimateWeeklyWage(player.overall, userClub.division);
  const incentiveRatio = 1 - Math.min(0.16, (signingBonus + (input.goalBonus ?? 0) * 20) / Math.max(1, baseWage * 120));
  const minWage = Math.round(baseWage * 0.85 * incentiveRatio);
  if (input.weeklyWage < minWage) {
    return {
      accepted: false,
      message: `${player.displayName} exige un salario mínimo de ${minWage.toLocaleString('es-ES')} €/sem con estas primas.`,
    };
  }

  const res = executeTransfer(state, player.id, userClub.id, fromClub ? input.fee : 0, input.weeklyWage, input.years);
  if (!res.ok) {
    return { accepted: false, message: res.reason ?? 'No se pudo completar la operación.' };
  }

  if (signingBonus + agentFee > 0) {
    recordFinancialTransaction(
      state,
      userClub,
      'transfer_out',
      `Primas y comisión de agente (${player.displayName})`,
      -(signingBonus + agentFee)
    );
  }
  if (input.releaseClause && input.releaseClause > 0) {
    player.contract.releaseClause = Math.round(input.releaseClause);
  }

  if (swapPlayer && fromClub) {
    const swapRes = executeTransfer(
      state,
      swapPlayer.id,
      fromClub.id,
      0,
      Math.max(1500, swapPlayer.contract.weeklyWage),
      3
    );
    if (swapRes.ok && res.record) {
      res.record.kind = 'swap';
      res.record.swapPlayerName = swapPlayer.displayName;
    }
  } else if (!fromClub && res.record) {
    res.record.kind = 'free';
  }

  if (state.shortlistIds) {
    state.shortlistIds = state.shortlistIds.filter((id) => id !== player.id);
  }

  return {
    accepted: true,
    message: swapPlayer
      ? `¡Intercambio cerrado! ${player.displayName} llega a ${userClub.name} y ${swapPlayer.displayName} pasa a ${fromClub?.name ?? 'su nuevo club'}.`
      : `¡Acuerdo oficial! ${player.displayName} firma por ${input.years} temporadas.`,
  };
}

export function loanPlayer(
  state: CareerState,
  player: PersistentPlayer,
  toClub: CareerClub,
  loanFee: number
): { accepted: boolean; message: string } {
  if (!player.clubId) {
    return { accepted: false, message: 'Los agentes libres no pueden cederse; deben ficharse.' };
  }
  if (player.clubId === toClub.id) {
    return { accepted: false, message: 'El jugador ya está en tu plantilla.' };
  }
  if (player.loanFromClubId) {
    return { accepted: false, message: 'Este jugador ya se encuentra cedido esta temporada.' };
  }

  const fromClub = state.clubs.find((c) => c.id === player.clubId);
  if (!fromClub) return { accepted: false, message: 'Club de origen no encontrado.' };
  const cleanFee = Math.max(0, Math.round(loanFee));
  if (toClub.transferBudget < cleanFee || toClub.balance < cleanFee) {
    return { accepted: false, message: 'Presupuesto insuficiente para abonar la cesión.' };
  }

  const minLoanFee = Math.round(player.marketValue * (player.transferListed ? 0.05 : 0.1));
  if (cleanFee < minLoanFee) {
    return {
      accepted: false,
      message: `${fromClub.name} solicita al menos ${(minLoanFee / 1_000_000).toFixed(2)} M€ por la cesión.`,
    };
  }

  fromClub.lineupPlayerIds = fromClub.lineupPlayerIds.filter((id) => id !== player.id);
  fromClub.benchPlayerIds = fromClub.benchPlayerIds.filter((id) => id !== player.id);

  if (cleanFee > 0) {
    recordFinancialTransaction(state, toClub, 'loan', `Cesión de ${player.displayName}`, -cleanFee);
    recordFinancialTransaction(state, fromClub, 'loan', `Cesión saliente de ${player.displayName}`, cleanFee);
  }

  const currentYear = Number(state.currentDate.slice(0, 4));
  const usedNumbers = new Set(state.players.filter((p) => p.clubId === toClub.id).map((p) => p.shirtNumber));
  let shirt = player.shirtNumber;
  if (shirt < 1 || shirt > 99 || usedNumbers.has(shirt)) {
    shirt = 1;
    while (usedNumbers.has(shirt) && shirt < 99) shirt++;
  }

  player.loanFromClubId = fromClub.id;
  player.loanExpiresAt = `${currentYear + 1}-06-30`;
  player.clubId = toClub.id;
  player.shirtNumber = shirt;
  player.transferListed = false;

  state.transfers.unshift({
    id: `LON-${state.season}-${transferCounter++}`,
    date: state.currentDate,
    season: state.season,
    playerId: player.id,
    playerName: `${player.firstName} ${player.lastName}`,
    fromClubId: fromClub.id,
    toClubId: toClub.id,
    fee: cleanFee,
    weeklyWage: player.contract.weeklyWage,
    kind: 'loan',
  });

  if (toClub.id === state.userClubId || fromClub.id === state.userClubId) {
    addNews(
      state,
      'fichaje',
      `Cesión cerrada: ${player.displayName} a ${toClub.name}`,
      `${player.displayName} jugará cedido en ${toClub.name} hasta el 30 de junio.`,
      toClub.id
    );
  }

  return { accepted: true, message: `Cesión oficial: ${player.displayName} llega hasta final de temporada.` };
}

export function returnExpiredLoans(state: CareerState): string[] {
  const returned: string[] = [];
  const clubMap = new Map(state.clubs.map((c) => [c.id, c]));
  for (const player of state.players) {
    if (!player.loanFromClubId) continue;
    const currentClub = player.clubId ? clubMap.get(player.clubId) : undefined;
    const parentClub = clubMap.get(player.loanFromClubId);
    if (currentClub) {
      currentClub.lineupPlayerIds = currentClub.lineupPlayerIds.filter((id) => id !== player.id);
      currentClub.benchPlayerIds = currentClub.benchPlayerIds.filter((id) => id !== player.id);
    }
    if (parentClub) {
      player.clubId = parentClub.id;
    } else {
      player.clubId = null;
    }
    player.loanFromClubId = null;
    player.loanExpiresAt = null;
    returned.push(player.id);
  }
  return returned;
}
