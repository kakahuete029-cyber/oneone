export type TeamId = 0 | 1;

export type Difficulty = 'easy' | 'normal' | 'hard' | 'expert';

export type Philosophy =
  | 'possession'
  | 'counter'
  | 'highPress'
  | 'lowBlock'
  | 'direct'
  | 'wide'
  | 'combination'
  | 'physical'
  | 'balanced';

export interface CoachProfile {
  id: string;
  name: string;
  philosophy: Philosophy;
  preferredFormation: string;
  intelligence: number;
  adaptability: number;
  experience: number;
  aggression: number;
  patience: number;
  motivation: number;
}

export interface TacticalSettings {
  mentality: number;
  tempo: number;
  width: number;
  height: number;
  pressure: number;
  defensiveLine: number;
  possession: number;
  crosses: number;
  style: 'balanced' | 'possession' | 'direct' | 'wide';
  passing: 'mixed' | 'short' | 'direct';
  marking: 'zonal' | 'individual';
  pressureZone: 'all' | 'own' | 'middle' | 'wide';
  build: boolean;
  counter: boolean;
  wings: boolean;
  counterpress: boolean;
  doubleMark: boolean;
}

export interface Observations {
  minute: number;
  scoreFor: number;
  scoreAgainst: number;
  ownPossession: number;
  ownXG: number;
  opponentXG: number;
  opponentLeftAttacks: number;
  opponentCenterAttacks: number;
  opponentRightAttacks: number;
  opponentFormation: string;
  ownFatigue: number;
  opponentFatigue: number;
  opponentPressures: number;
  opponentRecoveries: number;
  territorialControl: number;
  momentum: number;
  dangerousPlayers: number[];
  observedSeconds: number;
}

export interface TacticalDecision {
  formation?: string;
  settings: Partial<TacticalSettings>;
  reason: string;
  confidence: number;
  minute: number;
}

export interface TacticalMemory {
  matches: number;
  wins: number;
  draws: number;
  losses: number;
  averageOpponentXG: number;
  averagePossession: number;
  leftThreat: number;
  centerThreat: number;
  rightThreat: number;
  formations: Record<string, number>;
  dangerousPlayers: Record<string, number>;
  successfulPlans: Record<string, number>;
  unsuccessfulPlans: Record<string, number>;
}

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

const DIFFICULTY = {
  easy: {
    evaluationMinutes: 12,
    observationQuality: 0.58,
    error: 0.24,
  },
  normal: {
    evaluationMinutes: 8,
    observationQuality: 0.74,
    error: 0.15,
  },
  hard: {
    evaluationMinutes: 6,
    observationQuality: 0.88,
    error: 0.09,
  },
  expert: {
    evaluationMinutes: 5,
    observationQuality: 0.97,
    error: 0.05,
  },
};

export const PHILOSOPHIES: Record<Philosophy, Partial<TacticalSettings>> = {
  possession: {
    style: 'possession',
    passing: 'short',
    tempo: 48,
    possession: 87,
    width: 62,
    pressure: 65,
    build: true,
  },
  counter: {
    style: 'direct',
    passing: 'direct',
    tempo: 84,
    height: 39,
    defensiveLine: 38,
    counter: true,
    counterpress: false,
  },
  highPress: {
    pressure: 92,
    height: 83,
    defensiveLine: 78,
    tempo: 79,
    counterpress: true,
    doubleMark: true,
  },
  lowBlock: {
    mentality: -1,
    height: 20,
    pressure: 32,
    defensiveLine: 24,
    pressureZone: 'own',
    counterpress: false,
  },
  direct: {
    style: 'direct',
    passing: 'direct',
    tempo: 87,
    possession: 28,
    build: false,
  },
  wide: {
    style: 'wide',
    width: 92,
    wings: true,
    crosses: 88,
    tempo: 72,
  },
  combination: {
    style: 'possession',
    passing: 'short',
    possession: 82,
    tempo: 68,
    build: true,
    width: 53,
  },
  physical: {
    marking: 'individual',
    doubleMark: true,
    pressure: 76,
    height: 47,
    counterpress: true,
  },
  balanced: {
    style: 'balanced',
    passing: 'mixed',
    mentality: 0,
    tempo: 55,
    pressure: 58,
  },
};

export class TacticalCoach {
  private lastEvaluation = -Infinity;
  private lastFormationChange = -Infinity;
  private history: TacticalDecision[] = [];

  constructor(
    public readonly profile: CoachProfile,
    private difficulty: Difficulty = 'normal',
    private random: () => number = Math.random
  ) {}

  setDifficulty(value: Difficulty): void {
    this.difficulty = value;
  }

  getDifficulty(): Difficulty {
    return this.difficulty;
  }

  getHistory(): readonly TacticalDecision[] {
    return this.history;
  }

  resetMatch(): void {
    this.lastEvaluation = -Infinity;
    this.lastFormationChange = -Infinity;
    this.history = [];
  }

  prepareMatch(memory?: TacticalMemory): TacticalDecision {
    const settings = { ...PHILOSOPHIES[this.profile.philosophy] };
    const reasons: string[] = ['Identidad táctica del entrenador'];

    if (memory && memory.matches > 0) {
      const confidence = Math.min(1, memory.matches / 5);
      const wingThreat = memory.leftThreat + memory.rightThreat;

      if (wingThreat > 0.68) {
        settings.pressureZone = 'wide';
        settings.doubleMark = true;
        reasons.push('El rival suele progresar por las bandas');
      }

      if (memory.averageOpponentXG > 1.8) {
        settings.defensiveLine = Math.round(50 - 12 * confidence);
        settings.height = Math.round(50 - 10 * confidence);
        reasons.push('Reducir espacios tras la defensa');
      }

      if (memory.averagePossession < 40) {
        settings.counter = true;
        reasons.push('Preparar transiciones ante un rival dominante');
      }

      const bestPlan = Object.entries(memory.successfulPlans).sort((a, b) => b[1] - a[1])[0];
      if (
        bestPlan &&
        bestPlan[1] >= 2 &&
        bestPlan[1] > (memory.unsuccessfulPlans[bestPlan[0]] ?? 0)
      ) {
        if (Object.prototype.hasOwnProperty.call(PHILOSOPHIES, bestPlan[0])) {
          Object.assign(settings, PHILOSOPHIES[bestPlan[0] as Philosophy]);
          reasons.push('Recuperar un plan eficaz de partidos anteriores');
        }
      }
    }

    return {
      minute: 0,
      formation: this.profile.preferredFormation,
      settings,
      confidence: this.profile.intelligence,
      reason: reasons.join(' · '),
    };
  }

  evaluate(observation: Observations, current: TacticalSettings): TacticalDecision | null {
    const config = DIFFICULTY[this.difficulty];
    const interval = config.evaluationMinutes * (1.25 - this.profile.adaptability * 0.4);

    if (observation.minute - this.lastEvaluation < interval) {
      return null;
    }
    if (observation.observedSeconds < 60) {
      return null;
    }

    this.lastEvaluation = observation.minute;

    const ability = clamp(
      this.profile.intelligence * 0.45 +
        this.profile.experience * 0.25 +
        this.profile.adaptability * 0.3,
      0,
      1
    );
    const confidence = ability * config.observationQuality;
    const noise = (this.random() - 0.5) * 2 * (1 - confidence);
    const perceivedMomentum = clamp(observation.momentum + noise * 0.25, -1, 1);

    const difference = observation.scoreFor - observation.scoreAgainst;
    const losing = difference < 0;
    const winning = difference > 0;

    const changes: Partial<TacticalSettings> = {};
    const reasons: string[] = [];
    let formation: string | undefined;

    if (losing && observation.minute >= 55) {
      changes.mentality = 1;
      changes.tempo = 78;
      changes.pressure = 76;
      changes.height = 68;
      changes.counterpress = true;
      reasons.push('Aumentar iniciativa para recuperar el resultado');
    }

    if (losing && observation.minute >= 76) {
      changes.tempo = 89;
      changes.pressure = 87;
      changes.defensiveLine = 72;
      changes.crosses = 78;
      formation = '3-4-3';
      reasons.push('Asumir riesgo ofensivo en los minutos finales');
    }

    if (winning && observation.minute >= 72) {
      changes.mentality = -1;
      changes.tempo = 41;
      changes.height = 38;
      changes.defensiveLine = 37;
      changes.passing = 'short';
      changes.counter = true;
      reasons.push('Proteger la ventaja sin renunciar a la salida');

      if (observation.opponentXG > observation.ownXG + 0.5) {
        formation = '5-4-1';
      }
    }

    const totalAttacks =
      observation.opponentLeftAttacks +
      observation.opponentRightAttacks +
      observation.opponentCenterAttacks;

    if (totalAttacks >= 6) {
      const wingRatio =
        (observation.opponentLeftAttacks + observation.opponentRightAttacks) / totalAttacks;

      if (wingRatio > 0.7) {
        changes.pressureZone = 'wide';
        changes.doubleMark = true;
        reasons.push('Cerrar la progresión rival por los costados');
      }

      if (observation.opponentCenterAttacks / totalAttacks > 0.55) {
        changes.width = 44;
        changes.doubleMark = true;
        if (!losing) {
          formation = '4-1-4-1';
        }
        reasons.push('Reforzar la protección del carril central');
      }
    }

    if (observation.ownPossession < 38 && observation.opponentPressures > 12) {
      changes.style = 'direct';
      changes.passing = 'direct';
      changes.build = false;
      reasons.push('Superar la primera línea de presión');
    }

    if (perceivedMomentum < -0.45 && !losing) {
      changes.height = 40;
      changes.defensiveLine = 39;
      changes.counter = true;
      reasons.push('Recuperar estabilidad durante una fase de sufrimiento');
    }

    if (observation.ownFatigue > 0.36) {
      changes.pressure = Math.min(changes.pressure ?? current.pressure, 54);
      changes.counterpress = false;
      reasons.push('Reducir desgaste físico del equipo');
    }

    if (observation.opponentFatigue > 0.35 && observation.ownFatigue < 0.25 && !winning) {
      changes.tempo = 81;
      changes.pressure = 78;
      reasons.push('Aprovechar el desgaste observado en el rival');
    }

    if (this.random() < config.error * (1.3 - ability * 0.6)) {
      return null;
    }

    if (formation && observation.minute - this.lastFormationChange < 18) {
      formation = undefined;
    }
    if (formation) {
      this.lastFormationChange = observation.minute;
    }

    for (const key of Object.keys(changes) as (keyof TacticalSettings)[]) {
      const before = current[key];
      const after = changes[key];
      if (before === after) {
        delete changes[key];
        continue;
      }
      if (
        typeof before === 'number' &&
        typeof after === 'number' &&
        key !== 'mentality' &&
        Math.abs(before - after) < 5
      ) {
        delete changes[key];
      }
    }

    if (!formation && Object.keys(changes).length === 0) {
      return null;
    }

    const decision: TacticalDecision = {
      minute: observation.minute,
      formation,
      settings: changes,
      confidence,
      reason: reasons.join(' · '),
    };

    this.history.push(decision);
    return decision;
  }
}
