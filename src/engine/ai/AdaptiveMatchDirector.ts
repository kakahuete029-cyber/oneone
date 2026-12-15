import type {
  IndividualTactic,
  MatchState,
  Player,
  TacticalRole,
} from '../../sim/types';
import type {
  Difficulty,
  TacticalDecision,
  TacticalSettings,
} from './TacticalCoach';
import type { ProfessionalEngine } from '../ProfessionalEngine';
import { FORMATIONS, setFormation } from '../../sim/physics';
import { applyIndividualTactic } from '../../sim/tacticalRoles';
import { clamp } from '../../sim/math';
import { validateIndividualTactic, validateTacticalSettings } from './TacticalRegistry';

export type MatchPlan =
  | 'balanced'
  | 'control'
  | 'press'
  | 'counter'
  | 'protect'
  | 'attack'
  | 'allOut';

export interface DirectorDecision {
  minute: number;
  plan: MatchPlan;
  formation: string;
  reason: string;
  changes: number;
}

interface Context {
  minute: number;
  difference: number;
  fatigue: number;
  possession: number;
  xgDifference: number;
  momentum: number;
  wingThreat: number;
  centerThreat: number;
  leftThreat: number;
  rightThreat: number;
}

type Slot = readonly [number, number, number, number];

const intervals: Record<Difficulty, number> = {
  easy: 360,
  normal: 240,
  hard: 150,
  expert: 90,
};

export class AdaptiveMatchDirector {
  private nextEvaluation = 45;
  private lastFormationChange = -Infinity;
  private decisions: DirectorDecision[] = [];

  reset(): void {
    this.nextEvaluation = 45;
    this.lastFormationChange = -Infinity;
    this.decisions = [];
  }

  getHistory(): readonly DirectorDecision[] {
    return this.decisions;
  }

  restoreHistory(decisions: readonly DirectorDecision[], nextEvaluation = 45): void {
    this.decisions = decisions.map((d) => ({ ...d }));
    this.nextEvaluation = nextEvaluation;
  }

  getNextEvaluation(): number {
    return this.nextEvaluation;
  }

  private observe(state: MatchState, engine: ProfessionalEngine): Context {
    const own = state.players.filter((p) => p.team === 1);
    const fatigue =
      own.reduce((sum, p) => sum + 1 - p.stamina, 0) / Math.max(1, own.length);
    const total = state.possession[0] + state.possession[1];
    const opponent = engine.analytics.teams[0];
    const attacks =
      opponent.leftAttacks + opponent.centerAttacks + opponent.rightAttacks;
    const reliable = attacks >= 5;

    return {
      minute: state.matchTime / 60,
      difference: state.score[1] - state.score[0],
      fatigue,
      possession: total ? state.possession[1] / total : 0.5,
      xgDifference: engine.analytics.teams[1].xg - opponent.xg,
      momentum: engine.analytics.momentum(1, state.matchTime),
      wingThreat: reliable
        ? (opponent.leftAttacks + opponent.rightAttacks) / attacks
        : 0,
      centerThreat: reliable ? opponent.centerAttacks / attacks : 0,
      leftThreat: reliable ? opponent.leftAttacks / attacks : 0,
      rightThreat: reliable ? opponent.rightAttacks / attacks : 0,
    };
  }

  private choosePlan(c: Context): MatchPlan {
    if (c.difference < 0 && c.minute >= 80) {
      return 'allOut';
    }
    if (c.difference < 0 && c.minute >= 55) {
      return 'attack';
    }
    if (c.difference > 0 && c.minute >= 72) {
      return 'protect';
    }
    if (c.difference < 0 && c.xgDifference < -0.45 && c.fatigue < 0.32) {
      return 'press';
    }
    if (c.possession < 0.4 && c.momentum < -0.2) {
      return 'counter';
    }
    if (c.possession > 0.55 && c.difference >= 0) {
      return 'control';
    }
    if (
      c.minute >= 65 &&
      c.difference === 0 &&
      c.fatigue < 0.3 &&
      c.xgDifference > 0.25
    ) {
      return 'attack';
    }
    return 'balanced';
  }

  private chooseFormation(plan: MatchPlan, current: string, c: Context): string {
    const target: Record<MatchPlan, [number, number, number]> = {
      balanced: [4, 4, 2],
      control: [4, 5, 1],
      press: [4, 3, 3],
      counter: [3, 5, 2],
      protect: [5, 4, 1],
      attack: [4, 3, 3],
      allOut: [3, 4, 3],
    };

    const desired = [...target[plan]];

    if (c.centerThreat > 0.55 && plan !== 'allOut') {
      desired[0] = 4;
      desired[1] = 5;
      desired[2] = 1;
    }

    let best = current;
    let bestScore = -Infinity;

    for (const [name, slots] of Object.entries(FORMATIONS)) {
      if (
        slots.length !== 11 ||
        slots[0][3] !== 0 ||
        slots.filter((s) => s[3] === 0).length !== 1
      ) {
        continue;
      }

      const counts = [1, 2, 3].map(
        (line) => slots.filter((s) => s[3] === line).length
      );

      let score = 0;
      for (let i = 0; i < 3; i++) {
        score -= Math.abs(counts[i] - desired[i]) * 4;
      }

      if (name === current) score += 1.2;

      const wideCount = slots.filter((s) => Math.abs(s[1] - 34) > 20).length;
      if (c.wingThreat > 0.67) {
        score += wideCount * 0.6;
      }
      if (name === '4-2-3-1' && plan === 'control') {
        score += 2;
      }
      if (name === '5-3-2' && plan === 'counter') {
        score += 1;
      }

      if (score > bestScore) {
        bestScore = score;
        best = name;
      }
    }

    return best;
  }

  private settings(
    current: TacticalSettings,
    plan: MatchPlan,
    c: Context
  ): TacticalSettings {
    const next: TacticalSettings = { ...current };

    const presets: Record<MatchPlan, Partial<TacticalSettings>> = {
      balanced: {
        mentality: 0,
        tempo: 58,
        width: 58,
        height: 50,
        pressure: 58,
        defensiveLine: 50,
        possession: 55,
        crosses: 52,
        style: 'balanced',
        passing: 'mixed',
        marking: 'zonal',
        pressureZone: 'all',
        build: true,
        counter: true,
        wings: true,
        counterpress: true,
        doubleMark: false,
      },
      control: {
        mentality: 0,
        tempo: 49,
        width: 65,
        height: 59,
        pressure: 64,
        defensiveLine: 58,
        possession: 85,
        crosses: 38,
        style: 'possession',
        passing: 'short',
        marking: 'zonal',
        pressureZone: 'middle',
        build: true,
        counter: false,
        wings: true,
        counterpress: true,
        doubleMark: false,
      },
      press: {
        mentality: 1,
        tempo: 80,
        width: 60,
        height: 80,
        pressure: 91,
        defensiveLine: 75,
        possession: 56,
        crosses: 58,
        style: 'balanced',
        passing: 'mixed',
        marking: 'individual',
        pressureZone: 'all',
        build: true,
        counter: true,
        wings: true,
        counterpress: true,
        doubleMark: true,
      },
      counter: {
        mentality: 0,
        tempo: 82,
        width: 70,
        height: 37,
        pressure: 48,
        defensiveLine: 37,
        possession: 35,
        crosses: 62,
        style: 'direct',
        passing: 'direct',
        marking: 'zonal',
        pressureZone: 'own',
        build: false,
        counter: true,
        wings: true,
        counterpress: false,
        doubleMark: false,
      },
      protect: {
        mentality: -1,
        tempo: 42,
        width: 48,
        height: 32,
        pressure: 44,
        defensiveLine: 32,
        possession: 60,
        crosses: 28,
        style: 'balanced',
        passing: 'short',
        marking: 'zonal',
        pressureZone: 'own',
        build: true,
        counter: true,
        wings: false,
        counterpress: false,
        doubleMark: true,
      },
      attack: {
        mentality: 1,
        tempo: 79,
        width: 76,
        height: 69,
        pressure: 76,
        defensiveLine: 65,
        possession: 52,
        crosses: 73,
        style: 'wide',
        passing: 'mixed',
        marking: 'zonal',
        pressureZone: 'all',
        build: true,
        counter: true,
        wings: true,
        counterpress: true,
        doubleMark: false,
      },
      allOut: {
        mentality: 1,
        tempo: 92,
        width: 85,
        height: 85,
        pressure: 93,
        defensiveLine: 82,
        possession: 37,
        crosses: 90,
        style: 'direct',
        passing: 'direct',
        marking: 'individual',
        pressureZone: 'all',
        build: false,
        counter: true,
        wings: true,
        counterpress: true,
        doubleMark: true,
      },
    };

    if (plan !== 'balanced') {
      Object.assign(next, presets[plan]);
    }

    if (c.wingThreat > 0.68) {
      next.pressureZone = 'wide';
      next.doubleMark = true;
      next.width = Math.max(next.width, 65);
    }

    if (c.centerThreat > 0.55) {
      next.width = Math.min(next.width, 46);
      next.doubleMark = true;
      next.pressureZone = 'middle';
    }

    if (c.fatigue > 0.36) {
      next.pressure = Math.min(next.pressure, plan === 'allOut' ? 75 : 54);
      next.counterpress = false;
    }

    return validateTacticalSettings(next);
  }

  private role(
    p: Player,
    slot: Slot,
    plan: MatchPlan,
    cfg: TacticalSettings
  ): TacticalRole {
    const line = slot[3];
    const wide = Math.abs(slot[1] - 34) > 15;

    if (p.keeper) {
      return cfg.defensiveLine >= 65 ? 'sweeperKeeper' : 'goalkeeper';
    }

    if (line === 1) {
      if (wide) {
        return plan === 'attack' || plan === 'allOut' ? 'wingback' : 'fullback';
      }
      return cfg.build && p.personality.vision > 0.8
        ? 'ballPlayingDefender'
        : 'central';
    }

    if (line === 2) {
      if (slot[0] <= 35) return 'anchor';
      if (wide && cfg.wings) return 'winger';
      if (slot[0] >= 44 && plan !== 'protect') {
        return 'attackingMidfielder';
      }
      if (p.stamina > 0.72 && plan === 'press') {
        return 'boxToBox';
      }
      return 'playmaker';
    }

    if (wide) {
      return plan === 'attack' || plan === 'allOut'
        ? 'insideForward'
        : 'winger';
    }

    if (plan === 'control') return 'falseNine';
    if (cfg.passing === 'direct') return 'targetMan';
    return 'striker';
  }

  private reposition(
    state: MatchState,
    plan: MatchPlan,
    context: Context
  ): number {
    const formation = state.formations[1];
    const slots = FORMATIONS[formation];
    if (!slots || slots.length !== 11) {
      return 0;
    }

    const cfg = state.configurations[1];
    const squad = state.players.filter((p) => p.team === 1);
    let changes = 0;

    const risk =
      plan === 'allOut'
        ? 0.9
        : plan === 'attack'
          ? 0.73
          : plan === 'protect'
            ? 0.25
            : plan === 'control'
              ? 0.35
              : 0.52;

    const advance =
      plan === 'allOut'
        ? 7
        : plan === 'attack'
          ? 4
          : plan === 'press'
            ? 3
            : plan === 'protect'
              ? -4
              : plan === 'counter'
                ? -2
                : 0;

    for (let i = 0; i < squad.length; i++) {
      const p = squad[i];
      const slot = slots[i];
      if (!slot) continue;

      const role = this.role(p, slot, plan, cfg);
      const line = slot[3];
      const defensive = line === 1 || role === 'anchor';
      const attacking = line === 3 || role === 'attackingMidfielder';
      const forwardFactor = p.keeper
        ? 0
        : defensive
          ? 0.45
          : attacking
            ? 1
            : 0.72;

      const baseX = 105 - slot[0];
      const baseY = 68 - slot[1];
      let anchorX = baseX - advance * forwardFactor;
      let anchorY = baseY;

      const threat = context.rightThreat - context.leftThreat;
      if (defensive) {
        anchorY += clamp(threat * 7, -4, 4);
      }
      if (context.centerThreat > 0.55 && defensive) {
        anchorY = 34 + (anchorY - 34) * 0.87;
      }

      if (p.keeper) {
        anchorX = role === 'sweeperKeeper' ? 97 : 100;
        anchorY = 34;
      }

      const tactic: IndividualTactic = {
        role,
        duty:
          p.keeper || (defensive && role !== 'wingback')
            ? 'defend'
            : attacking
              ? 'attack'
              : 'support',
        anchorX: clamp(anchorX, 2, 103),
        anchorY: clamp(anchorY, 3, 65),
        passingRisk: clamp(risk - (defensive ? 0.15 : 0), 0.12, 0.95),
        freedom: defensive ? 0.25 : attacking ? 0.73 : 0.56,
        forwardRuns: clamp(
          (defensive ? 0.13 : attacking ? 0.75 : 0.46) +
            advance * 0.025 -
            (1 - p.stamina) * 0.25,
          0.05,
          0.95
        ),
      };

      if (role === 'wingback') {
        tactic.forwardRuns = 0.74;
        tactic.duty = 'support';
      }

      const previous = p.customTactic;
      if (
        previous &&
        previous.role === tactic.role &&
        previous.duty === tactic.duty &&
        Math.abs(previous.anchorX - tactic.anchorX) < 0.5 &&
        Math.abs(previous.anchorY - tactic.anchorY) < 0.5 &&
        Math.abs(previous.forwardRuns - tactic.forwardRuns) < 0.05 &&
        Math.abs(previous.passingRisk - tactic.passingRisk) < 0.05 &&
        Math.abs(previous.freedom - tactic.freedom) < 0.05
      ) {
        continue;
      }

      applyIndividualTactic(p, validateIndividualTactic(tactic));
      changes++;
    }

    return changes;
  }

  update(state: MatchState, engine: ProfessionalEngine): void {
    if (
      state.finished ||
      state.paused ||
      state.setPiece ||
      state.matchTime < this.nextEvaluation
    ) {
      return;
    }

    const difficulty = engine.getDifficulty();
    this.nextEvaluation = state.matchTime + intervals[difficulty];

    const context = this.observe(state, engine);
    const plan = this.choosePlan(context);
    const currentFormation = state.formations[1];
    const requested =
      plan === 'balanced'
        ? currentFormation
        : this.chooseFormation(plan, currentFormation, context);

    const emergency = context.minute >= 80 && context.difference < 0;
    const cooldown = emergency ? 300 : 720;

    if (
      requested !== currentFormation &&
      state.matchTime - this.lastFormationChange >= cooldown
    ) {
      if (setFormation(state, 1, requested)) {
        this.lastFormationChange = state.matchTime;
      }
    }

    const previous = { ...state.configurations[1] };
    const next = this.settings(previous, plan, context);
    Object.assign(state.configurations[1], next);

    const changes = this.reposition(state, plan, context);

    const collectiveChanged = (
      Object.keys(next) as (keyof TacticalSettings)[]
    ).some((key) => next[key] !== previous[key]);

    if (
      !changes &&
      !collectiveChanged &&
      state.formations[1] === currentFormation
    ) {
      return;
    }

    state.aiTimer = 0;

    const labels: Record<MatchPlan, string> = {
      balanced: 'Mantener equilibrio táctico',
      control: 'Controlar el ritmo del encuentro',
      press: 'Presionar la salida rival',
      counter: 'Buscar transiciones rápidas',
      protect: 'Proteger el resultado',
      attack: 'Aumentar presencia ofensiva',
      allOut: 'Buscar el gol urgentemente',
    };

    const reasons = [labels[plan]];
    if (context.wingThreat > 0.68) {
      reasons.push('Reforzar los costados');
    }
    if (context.centerThreat > 0.55) {
      reasons.push('Cerrar el carril central');
    }
    if (context.fatigue > 0.36) {
      reasons.push('Gestionar el desgaste');
    }

    const decision: DirectorDecision = {
      minute: context.minute,
      formation: state.formations[1],
      plan,
      changes,
      reason: reasons.join(' · '),
    };

    this.decisions.push(decision);
    if (this.decisions.length > 100) {
      this.decisions.shift();
    }

    const tacticalDecision: TacticalDecision = {
      minute: decision.minute,
      formation: decision.formation,
      settings: { ...next },
      confidence: engine.getCoachProfile().intelligence,
      reason: decision.reason,
    };

    engine.recordExternalDecision(tacticalDecision);

    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('oco:coach-decision', {
          detail: tacticalDecision,
        })
      );
    }
  }
}
