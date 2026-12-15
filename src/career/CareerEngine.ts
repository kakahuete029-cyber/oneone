import { createSeededRng } from '../data/players';
import { runAITransfersTick } from '../engine/ai/TransferAI';
import { SaveRepository } from '../engine/persistence/SaveRepository';
import { addDays, parseIsoDate } from './CalendarEngine';
import type { CareerMatch, CareerState, ManagerProfile } from './CareerState';
import { isValidCareerState, normalizeCareerState } from './CareerState';
import { computeLeagueTable } from './CompetitionEngine';
import { evaluateBoardProgress } from './BoardEngine';
import { processWeeklyFinances } from './FinanceEngine';
import { healExpiredInjuries } from './InjuryEngine';
import {
  applyCareerMatchReport,
  simulateCareerMatchFast,
  type CareerMatchPlaybackReport,
} from './MatchBridge';
import { processMonthlyDevelopment } from './PlayerDevelopment';
import { progressScouting } from './ScoutingEngine';
import { rollOverSeason } from './SeasonEngine';
import { processDailyTraining } from './TrainingEngine';
import { createWorldDatabase } from './WorldDatabase';

export const CAREER_SAVE_SLOT = 'career-main';

export interface CareerSaveSummary {
  slot: string;
  savedAt: number;
  clubId: string;
  clubName: string;
  managerName: string;
  seasonLabel: string;
  currentDate: string;
}

export function createCareerRepository(): SaveRepository<CareerState> {
  return new SaveRepository<CareerState>(
    'once-contra-once-career',
    1,
    {},
    isValidCareerState
  );
}

export function getNextUserMatch(state: CareerState): CareerMatch | null {
  return (
    state.matches.find(
      (m) =>
        !m.played &&
        (m.homeClubId === state.userClubId || m.awayClubId === state.userClubId)
    ) ?? null
  );
}

export function getTodaysUserMatch(state: CareerState): CareerMatch | null {
  return (
    state.matches.find(
      (m) =>
        !m.played &&
        m.date === state.currentDate &&
        (m.homeClubId === state.userClubId || m.awayClubId === state.userClubId)
    ) ?? null
  );
}

export class CareerEngine {
  private repo = createCareerRepository();

  createNewCareer(
    userClubId: string,
    managerName: string,
    difficulty: CareerState['difficulty'] = 'hard',
    seed = 20260815,
    managerProfile?: Partial<ManagerProfile>
  ): CareerState {
    return createWorldDatabase(userClubId, managerName, difficulty, seed, managerProfile);
  }

  advanceDay(state: CareerState): {
    userMatchToday: CareerMatch | null;
    seasonRolledOver: boolean;
  } {
    const rng = createSeededRng(
      state.seed + state.season * 31 + Number(state.currentDate.replace(/-/g, '')) % 99991
    );

    // 1. Si hoy hay partidos de IA pendientes, simularlos
    const todaysMatches = state.matches.filter(
      (m) => !m.played && m.date === state.currentDate
    );
    for (const m of todaysMatches) {
      if (m.homeClubId === state.userClubId || m.awayClubId === state.userClubId) {
        return { userMatchToday: m, seasonRolledOver: false };
      }
      simulateCareerMatchFast(state, m, rng);
    }

    // 2. Avanzar fecha +1 día
    state.currentDate = addDays(state.currentDate, 1);

    // 3. Procesos diarios (recuperación médica, entrenamiento, ojeo)
    healExpiredInjuries(state);
    processDailyTraining(state, rng);
    progressScouting(state);

    // 3b. Progresión mensual real (día 1 de cada mes excepto cierre de julio)
    if (state.currentDate.endsWith('-01') && !state.currentDate.endsWith('-07-01')) {
      processMonthlyDevelopment(state, rng);
    }

    // 4. Procesos semanales (lunes): nóminas/TV, fichajes IA, directiva
    const dayOfWeek = parseIsoDate(state.currentDate).getUTCDay();
    if (dayOfWeek === 1) {
      processWeeklyFinances(state);
      runAITransfersTick(state, rng, 2);

      const userClub = state.clubs.find((c) => c.id === state.userClubId);
      if (userClub) {
        const table = computeLeagueTable(
          state.clubs,
          state.matches,
          userClub.division === 1 ? 'PD1' : 'PD2',
          state.season
        );
        evaluateBoardProgress(state, table);
      }
    }

    // 5. Verificar partidos de hoy después del salto de fecha
    const userMatchNow = getTodaysUserMatch(state);
    if (userMatchNow) {
      return { userMatchToday: userMatchNow, seasonRolledOver: false };
    }

    // 6. Si ya no quedan partidos de temporada y superamos 30 junio, simular cambio de temporada
    const pendingMatches = state.matches.some((m) => !m.played);
    let seasonRolledOver = false;
    if (!pendingMatches && state.currentDate >= `${state.season + 1}-06-30`) {
      rollOverSeason(state);
      seasonRolledOver = true;
    }

    return { userMatchToday: null, seasonRolledOver };
  }

  advanceUntilEvent(state: CareerState, maxDays = 45): {
    stoppedForMatch: CareerMatch | null;
    seasonRolledOver: boolean;
    daysAdvanced: number;
  } {
    let daysAdvanced = 0;
    for (let i = 0; i < maxDays; i++) {
      const todayUser = getTodaysUserMatch(state);
      if (todayUser) {
        return { stoppedForMatch: todayUser, seasonRolledOver: false, daysAdvanced };
      }
      const res = this.advanceDay(state);
      daysAdvanced++;
      if (res.userMatchToday) {
        return { stoppedForMatch: res.userMatchToday, seasonRolledOver: false, daysAdvanced };
      }
      if (res.seasonRolledOver) {
        return { stoppedForMatch: null, seasonRolledOver: true, daysAdvanced };
      }
    }
    return { stoppedForMatch: getTodaysUserMatch(state), seasonRolledOver: false, daysAdvanced };
  }

  recordLiveUserMatch(state: CareerState, report: CareerMatchPlaybackReport): void {
    applyCareerMatchReport(state, report);
    for (const p of state.players) {
      if (p.clubId === state.userClubId && p.suspendedMatches > 0) {
        p.suspendedMatches = Math.max(0, p.suspendedMatches - 1);
      }
    }
    const rng = createSeededRng(state.seed + Date.now());
    const sameDayOthers = state.matches.filter(
      (m) => !m.played && m.date === state.currentDate
    );
    for (const m of sameDayOthers) {
      simulateCareerMatchFast(state, m, rng);
    }
  }

  simulateUserMatchNow(state: CareerState, match: CareerMatch): CareerMatchPlaybackReport {
    const rng = createSeededRng(state.seed + match.round * 97 + Date.now() % 10000);
    const report = simulateCareerMatchFast(state, match, rng);
    const sameDayOthers = state.matches.filter(
      (m) => !m.played && m.date === state.currentDate
    );
    for (const m of sameDayOthers) {
      simulateCareerMatchFast(state, m, rng);
    }
    return report;
  }

  async saveCareer(state: CareerState, slot = CAREER_SAVE_SLOT): Promise<void> {
    await this.repo.save(slot, state);
  }

  async loadCareer(slot = CAREER_SAVE_SLOT): Promise<CareerState | null> {
    const loaded = await this.repo.load(slot);
    return loaded ? normalizeCareerState(loaded) : null;
  }

  async recoverCareer(slot = CAREER_SAVE_SLOT): Promise<CareerState | null> {
    const recovered = await this.repo.recover(slot);
    return recovered ? normalizeCareerState(recovered) : null;
  }

  async hasBackup(slot = CAREER_SAVE_SLOT): Promise<boolean> {
    return this.repo.hasBackup(slot);
  }

  async listCareerSlots(): Promise<CareerSaveSummary[]> {
    const slots = await this.repo.listSlots();
    return slots.map((item) => {
      const club = item.data.clubs.find((c) => c.id === item.data.userClubId);
      return {
        slot: item.slot,
        savedAt: item.savedAt,
        clubId: item.data.userClubId,
        clubName: club?.name ?? item.data.userClubId,
        managerName: item.data.managerName,
        seasonLabel: item.data.seasonLabel,
        currentDate: item.data.currentDate,
      };
    });
  }

  async deleteCareerSlot(slot: string): Promise<void> {
    await this.repo.deleteSlot(slot);
  }

  async exportCareer(slot = CAREER_SAVE_SLOT): Promise<Blob> {
    return this.repo.exportSave(slot);
  }

  async importCareer(file: File, slot = CAREER_SAVE_SLOT): Promise<void> {
    await this.repo.importSave(slot, file);
  }
}
