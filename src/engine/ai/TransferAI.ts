import type { CareerState } from '../../career/CareerState';
import { isTransferWindowOpen } from '../../career/CalendarEngine';
import { executeTransfer } from '../../career/TransferEngine';

export function runAITransfersTick(
  state: CareerState,
  rng: () => number,
  maxDeals = 3
): number {
  const window = isTransferWindowOpen(state.currentDate);
  if (!window.open) return 0;

  let completed = 0;
  const clubPlayersCount = new Map<string, number>();
  for (const c of state.clubs) clubPlayersCount.set(c.id, 0);
  for (const p of state.players) {
    if (p.clubId) {
      clubPlayersCount.set(p.clubId, (clubPlayersCount.get(p.clubId) ?? 0) + 1);
    }
  }

  const aiClubs = state.clubs.filter(
    (c) => c.id !== state.userClubId && c.transferBudget > 400_000
  );
  if (aiClubs.length === 0) return 0;

  const freeAgents = state.players.filter((p) => !p.clubId && !p.injuredUntil);
  const listed = state.players.filter(
    (p) => p.clubId && p.clubId !== state.userClubId && p.transferListed
  );

  for (let i = 0; i < aiClubs.length && completed < maxDeals; i++) {
    const buyer = aiClubs[Math.floor(rng() * aiClubs.length)];
    const count = clubPlayersCount.get(buyer.id) ?? 0;
    if (count >= 27) continue;

    if (count < 20 && freeAgents.length > 0) {
      const target = freeAgents.shift()!;
      const res = executeTransfer(
        state,
        target.id,
        buyer.id,
        0,
        Math.max(1500, Math.round(target.overall * 70)),
        2
      );
      if (res.ok) {
        clubPlayersCount.set(buyer.id, count + 1);
        completed++;
      }
      continue;
    }

    const affordable = listed.filter(
      (p) =>
        p.clubId !== buyer.id &&
        p.marketValue <= buyer.transferBudget * 0.65 &&
        (clubPlayersCount.get(p.clubId!) ?? 0) > 19
    );
    if (affordable.length > 0) {
      const target = affordable[Math.floor(rng() * affordable.length)];
      const sellerId = target.clubId!;
      const res = executeTransfer(
        state,
        target.id,
        buyer.id,
        Math.round(target.marketValue * 0.95),
        Math.max(2000, target.contract.weeklyWage),
        3
      );
      if (res.ok) {
        clubPlayersCount.set(buyer.id, count + 1);
        clubPlayersCount.set(sellerId, (clubPlayersCount.get(sellerId) ?? 1) - 1);
        completed++;
      }
    }
  }

  return completed;
}
