import type { IndividualTrainingFocus } from '../data/players';
import { clamp } from '../sim/math';
import { parseIsoDate } from './CalendarEngine';
import type { CareerClub, CareerState, TrainingFocus, TrainingIntensity, WeeklyTrainingDay } from './CareerState';
import { rollTrainingInjuries } from './InjuryEngine';

const DAY_INDEX_TO_WEEKDAY: Record<number, WeeklyTrainingDay['day']> = {
  0: 'Dom',
  1: 'Lun',
  2: 'Mar',
  3: 'Mié',
  4: 'Jue',
  5: 'Vie',
  6: 'Sáb',
};

export function getTodaysTrainingSession(club: CareerClub, currentDate: string): {
  focus: TrainingFocus | 'match' | 'rest';
  intensity: TrainingIntensity;
} {
  if (club.weeklySchedule && club.weeklySchedule.length === 7) {
    const dow = parseIsoDate(currentDate).getUTCDay();
    const label = DAY_INDEX_TO_WEEKDAY[dow];
    const entry = club.weeklySchedule.find((d) => d.day === label);
    if (entry) {
      return { focus: entry.session, intensity: entry.intensity };
    }
  }
  return { focus: club.trainingFocus, intensity: club.trainingIntensity };
}

export function processDailyTraining(state: CareerState, rng: () => number): void {
  const clubMap = new Map(state.clubs.map((c) => [c.id, c]));

  for (const p of state.players) {
    if (!p.clubId) continue;
    const club = clubMap.get(p.clubId);
    if (!club) continue;

    if (p.injuredUntil) {
      p.fitness = clamp(p.fitness + 0.015, 0.45, 0.85);
      p.sharpness = clamp(p.sharpness - 0.4, 30, 100);
      continue;
    }

    const session = getTodaysTrainingSession(club, state.currentDate);
    const recoveryBoost =
      session.focus === 'rest' || session.focus === 'recovery'
        ? 0.08
        : session.intensity === 'light'
          ? 0.055
          : session.intensity === 'intense'
            ? 0.025
            : 0.042;

    p.fitness = clamp(p.fitness + recoveryBoost, 0.45, 1);

    const sharpDelta =
      session.focus === 'rest'
        ? -0.2
        : session.intensity === 'intense'
          ? 1.1
          : session.intensity === 'medium'
            ? 0.65
            : 0.25;
    p.sharpness = clamp(p.sharpness + sharpDelta, 35, 100);
  }

  for (const club of state.clubs) {
    rollTrainingInjuries(state, club, rng);
  }
}

export function getClubTrainingReport(state: CareerState, club: CareerClub): {
  loadScore: number;
  avgFitnessPct: number;
  injuryRiskLabel: 'Bajo' | 'Moderado' | 'Alto';
  progressingCount: number;
  staffCoachRating: number;
} {
  const squad = state.players.filter((p) => p.clubId === club.id);
  const avgFitness = squad.length
    ? Math.round((squad.reduce((s, p) => s + p.fitness, 0) / squad.length) * 100)
    : 90;

  const schedule = club.weeklySchedule ?? [];
  const intenseDays = schedule.filter((d) => d.intensity === 'intense' && d.session !== 'rest').length;
  const restDays = schedule.filter((d) => d.session === 'rest' || d.session === 'recovery').length;
  const baseLoad = club.trainingIntensity === 'intense' ? 78 : club.trainingIntensity === 'medium' ? 56 : 36;
  const loadScore = clamp(Math.round(baseLoad + intenseDays * 6 - restDays * 5), 18, 98);
  const injuryRiskLabel = loadScore >= 76 ? 'Alto' : loadScore >= 52 ? 'Moderado' : 'Bajo';
  const progressingCount = squad.filter((p) => (p.developmentDelta ?? 0) > 0 || p.potential > p.overall + 3).length;

  const coaches = state.staff.filter(
    (s) => s.clubId === club.id && (s.role === 'Segundo entrenador' || s.role === 'Preparador físico' || s.role === 'Preparador')
  );
  const staffCoachRating = coaches.length
    ? Math.round(coaches.reduce((s, c) => s + c.rating, 0) / coaches.length)
    : 65;

  return { loadScore, avgFitnessPct: avgFitness, injuryRiskLabel, progressingCount, staffCoachRating };
}

export function setPlayerIndividualTraining(
  player: { individualTraining?: IndividualTrainingFocus },
  focus: IndividualTrainingFocus
): void {
  player.individualTraining = focus;
}
