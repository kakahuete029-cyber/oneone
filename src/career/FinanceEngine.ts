import type { CareerClub, CareerState, FinancialLedgerEntry } from './CareerState';

let txCounter = 1;

export function recordFinancialTransaction(
  state: CareerState,
  club: CareerClub,
  category: FinancialLedgerEntry['category'],
  description: string,
  amount: number
): FinancialLedgerEntry {
  const rounded = Math.round(amount);
  club.balance += rounded;
  if (category === 'transfer_in') {
    club.transferBudget = Math.max(0, club.transferBudget + rounded);
  } else if (category === 'transfer_out') {
    club.transferBudget = Math.max(0, club.transferBudget + rounded);
  }
  const entry: FinancialLedgerEntry = {
    id: `FIN-${state.season}-${txCounter++}`,
    date: state.currentDate,
    clubId: club.id,
    category,
    description,
    amount: rounded,
  };
  if (club.id === state.userClubId) {
    state.finances.unshift(entry);
    if (state.finances.length > 250) state.finances.pop();
  }
  return entry;
}

export function clubWeeklyWageBill(state: CareerState, clubId: string): number {
  const playerWages = state.players
    .filter((p) => p.clubId === clubId)
    .reduce((sum, p) => sum + p.contract.weeklyWage, 0);
  const staffWages = state.staff
    .filter((s) => s.clubId === clubId)
    .reduce((sum, s) => sum + s.weeklyWage, 0);
  return playerWages + staffWages;
}

export function processWeeklyFinances(state: CareerState): void {
  for (const club of state.clubs) {
    const wages = clubWeeklyWageBill(state, club.id);
    if (wages > 0) {
      recordFinancialTransaction(
        state,
        club,
        'wages',
        'Nómina semanal de plantilla y cuerpo técnico',
        -wages
      );
    }

    // Derechos TV y patrocinios semanales proporcionales a división y reputación
    const tvWeekly =
      club.division === 1
        ? 420_000 + club.reputation * 6_500
        : 115_000 + club.reputation * 1_800;
    recordFinancialTransaction(
      state,
      club,
      'tv',
      'Reparto semanal de derechos audiovisuales y patrocinio',
      tvWeekly
    );
  }
}

export function reconcileLedgerBalance(entries: readonly FinancialLedgerEntry[]): number {
  return entries.reduce((sum, item) => sum + item.amount, 0);
}
