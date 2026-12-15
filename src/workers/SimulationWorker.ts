import type { CareerMatch, CareerState } from '../career/CareerState';
import { simulateCareerMatchFast, type CareerMatchPlaybackReport } from '../career/MatchBridge';

export async function runFastMatchesBatch(
  state: CareerState,
  matches: CareerMatch[]
): Promise<CareerMatchPlaybackReport[]> {
  return Promise.resolve(matches.map((m) => simulateCareerMatchFast(state, m)));
}
