import type { CareerState } from '../career/CareerState';
import { createCareerRepository, CAREER_SAVE_SLOT } from '../career/CareerEngine';

export async function persistCareerSnapshot(state: CareerState, slot = CAREER_SAVE_SLOT): Promise<void> {
  const repo = createCareerRepository();
  await repo.save(slot, state);
}

export async function restoreCareerSnapshot(slot = CAREER_SAVE_SLOT): Promise<CareerState | null> {
  const repo = createCareerRepository();
  try {
    return await repo.load(slot);
  } catch {
    return repo.recover(slot);
  }
}
