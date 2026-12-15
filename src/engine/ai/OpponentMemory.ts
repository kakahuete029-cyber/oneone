import type { Philosophy, TacticalMemory } from './TacticalCoach';

export interface MatchReport {
  ownGoals: number;
  opponentGoals: number;
  ownPossession: number;
  opponentXG: number;
  opponentFormation: string;
  leftAttacks: number;
  centerAttacks: number;
  rightAttacks: number;
  dangerousPlayers: string[];
  appliedPlan: Philosophy;
}

function createMemory(): TacticalMemory {
  return {
    matches: 0,
    wins: 0,
    draws: 0,
    losses: 0,
    averageOpponentXG: 0,
    averagePossession: 0,
    leftThreat: 0,
    centerThreat: 0,
    rightThreat: 0,
    formations: {},
    dangerousPlayers: {},
    successfulPlans: {},
    unsuccessfulPlans: {},
  };
}

export class OpponentMemory {
  private records: Record<string, TacticalMemory> = {};

  private key(observerClub: string, opponentClub: string): string {
    return JSON.stringify([observerClub, opponentClub]);
  }

  get(observerClub: string, opponentClub: string): TacticalMemory | undefined {
    const record = this.records[this.key(observerClub, opponentClub)];
    return record ? structuredClone(record) : undefined;
  }

  record(observerClub: string, opponentClub: string, report: MatchReport): void {
    const key = this.key(observerClub, opponentClub);
    const memory = this.records[key] ?? createMemory();
    const previousMatches = memory.matches;
    const weight = previousMatches === 0 ? 1 : Math.max(0.2, 1 / (previousMatches + 1));

    const updateAverage = (current: number, observed: number) =>
      current + (observed - current) * weight;

    memory.matches++;

    if (report.ownGoals > report.opponentGoals) {
      memory.wins++;
    } else if (report.ownGoals < report.opponentGoals) {
      memory.losses++;
    } else {
      memory.draws++;
    }

    memory.averageOpponentXG = updateAverage(memory.averageOpponentXG, report.opponentXG);
    memory.averagePossession = updateAverage(memory.averagePossession, report.ownPossession);

    const total = report.leftAttacks + report.centerAttacks + report.rightAttacks;
    if (total > 0) {
      memory.leftThreat = updateAverage(memory.leftThreat, report.leftAttacks / total);
      memory.centerThreat = updateAverage(memory.centerThreat, report.centerAttacks / total);
      memory.rightThreat = updateAverage(memory.rightThreat, report.rightAttacks / total);
    }

    const formation = report.opponentFormation;
    memory.formations[formation] = (memory.formations[formation] ?? 0) + 1;

    for (const playerId of report.dangerousPlayers) {
      memory.dangerousPlayers[playerId] = (memory.dangerousPlayers[playerId] ?? 0) + 1;
    }

    if (report.ownGoals > report.opponentGoals) {
      memory.successfulPlans[report.appliedPlan] =
        (memory.successfulPlans[report.appliedPlan] ?? 0) + 1;
    }

    if (report.ownGoals < report.opponentGoals) {
      memory.unsuccessfulPlans[report.appliedPlan] =
        (memory.unsuccessfulPlans[report.appliedPlan] ?? 0) + 1;
    }

    this.records[key] = memory;
  }

  serialize(): Record<string, TacticalMemory> {
    return structuredClone(this.records);
  }

  restore(records: Record<string, TacticalMemory>): void {
    this.records = structuredClone(records);
  }
}
