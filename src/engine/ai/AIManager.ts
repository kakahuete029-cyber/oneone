import type { CareerClub, CareerState } from '../../career/CareerState';
import type { PersistentPlayer } from '../../data/players';
import { selectBestLineup } from './SquadSelection';
import { runAITransfersTick } from './TransferAI';
import { evaluateMatchSubstitution } from './SubstitutionAI';
import { evaluateRegisteredTactics } from './TacticalRegistry';

export const AIManager = {
  selectMatchSquad(club: CareerClub, roster: PersistentPlayer[], currentDate: string) {
    return selectBestLineup(club, roster, currentDate);
  },

  evaluateBenchSubstitution: evaluateMatchSubstitution,

  processTransfers(state: CareerState, rng: () => number, maxDeals = 3) {
    return runAITransfersTick(state, rng, maxDeals);
  },

  recommendTeamTactics: evaluateRegisteredTactics,
};
