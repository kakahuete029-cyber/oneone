import type { CareerState, SeasonHistoryEntry } from '../career/CareerState';
import { rollOverSeason } from '../career/SeasonEngine';

export async function runSeasonRolloverAsync(state: CareerState): Promise<SeasonHistoryEntry> {
  return Promise.resolve(rollOverSeason(state));
}
