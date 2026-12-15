import { OpponentMemory } from './ai/OpponentMemory';
import { TacticalCoach } from './ai/TacticalCoach';
import type { CoachProfile, Difficulty, TacticalDecision, TacticalSettings } from './ai/TacticalCoach';
import { TeamMovement } from './ai/TeamMovement';
import type { MovingPlayer } from './ai/TeamMovement';
import { MatchAnalytics } from './analysis/MatchAnalytics';
import { ReplayRecorder } from './replay/ReplayRecorder';

export interface EnginePlayer extends MovingPlayer {
  n: number;
  name: string;
  out?: boolean;
  pressRole?: string;
  stats: {
    possession: number;
    pressures: number;
    shots: number;
    goals: number;
  };
}

export interface EngineBall {
  x: number;
  y: number;
  z: number;
  owner?: EnginePlayer | null;
}

export interface EngineStep {
  dt: number;
  simTime: number;
  matchTime: number;
  players: EnginePlayer[];
  ball: EngineBall;
  score: [number, number];
  formations: [string, string];
  configurations: [TacticalSettings, TacticalSettings];
  possessionTeam: 0 | 1;
}

export interface TacticalStep {
  players: EnginePlayer[];
  ball: EngineBall;
  simulationTime: number;
  possessionTeam: 0 | 1;
  selected?: EnginePlayer | null;
  manual: boolean;
  restart: boolean;
  configurations: [TacticalSettings, TacticalSettings];
  lostAt: [number, number];
  wonAt: [number, number];
  offsideLines: [number, number];
}

export interface MatchEvent {
  type: string;
  time: number;
  realTime: number;
  team: number;
  player: number;
  x: number;
  y: number;
  quality?: number;
  assistId?: number | null;
  receiver?: number;
  originX?: number;
  originY?: number;
  destinationX?: number;
  destinationY?: number;
  variant?: string;
  scoringTeam?: 0 | 1;
}

export class ProfessionalEngine {
  analytics = new MatchAnalytics();
  readonly replays = new ReplayRecorder();
  readonly memory = new OpponentMemory();

  private movement = new TeamMovement();
  private coach: TacticalCoach;
  private lastReplaySample = -Infinity;
  private lastHeatPosSample = -Infinity;
  private lastCoachCheck = -Infinity;
  private prepared = false;
  private externalDirector = false;
  private externalDecisions: TacticalDecision[] = [];
  private lastStep?: EngineStep;
  private finished = false;
  private observedHomeSpeed = 0;
  private observedHomeSamples = 0;
  private initialHomeSpeed = 0;
  private goalLog: Array<{
    minute: number;
    team: 0 | 1;
    pitchPlayerId: number;
    assistPitchPlayerId?: number | null;
  }> = [];

  useExternalDirector(enabled: boolean): void {
    this.externalDirector = enabled;
  }

  recordExternalDecision(decision: TacticalDecision): void {
    this.externalDecisions.push(decision);
    if (this.externalDecisions.length > 100) {
      this.externalDecisions.shift();
    }
  }

  constructor(
    profile: CoachProfile,
    private homeClubId: string,
    private awayClubId: string,
    private setFormation: (team: number, formation: string) => boolean,
    difficulty: Difficulty = 'hard'
  ) {
    this.coach = new TacticalCoach(profile, difficulty);
  }

  setDifficulty(value: Difficulty): void {
    this.coach.setDifficulty(value);
  }

  getDifficulty(): Difficulty {
    return this.coach.getDifficulty();
  }

  getCoachProfile(): CoachProfile {
    return this.coach.profile;
  }

  connect(): void {
    window.addEventListener('oco:simulation-step', this.onSimulationStep);
    window.addEventListener('oco:tactical-step', this.onTacticalStep);
    window.addEventListener('oco:match-event', this.onMatchEvent);
    window.addEventListener('oco:match-finished', this.onFinished);
    window.addEventListener('oco:match-reset', this.onReset);
  }

  disconnect(): void {
    window.removeEventListener('oco:simulation-step', this.onSimulationStep);
    window.removeEventListener('oco:tactical-step', this.onTacticalStep);
    window.removeEventListener('oco:match-event', this.onMatchEvent);
    window.removeEventListener('oco:match-finished', this.onFinished);
    window.removeEventListener('oco:match-reset', this.onReset);
  }

  handleReset(): void {
    this.onReset();
  }

  handleSimulationStep(step: EngineStep): void {
    this.lastStep = step;

    if (!this.prepared) {
      const report = this.memory.get(this.awayClubId, this.homeClubId);
      const preparation = this.coach.prepareMatch(report);
      Object.assign(step.configurations[1], preparation.settings);
      if (preparation.formation) {
        this.setFormation(1, preparation.formation);
      }
      this.prepared = true;
    }

    if (step.ball.owner) {
      this.analytics.sampleTerritory(step.possessionTeam, step.ball.x, step.dt);
    }
    this.analytics.sampleHeat(step.possessionTeam, step.ball.x, step.ball.y, step.dt);

    if (step.simTime - this.lastHeatPosSample >= 0.45) {
      this.lastHeatPosSample = step.simTime;
      this.analytics.samplePlayerPositions(step.players);
    }

    if (step.simTime - this.lastReplaySample >= 1 / 15 - 0.000001) {
      this.lastReplaySample = step.simTime;
      this.replays.record({
        time: step.simTime,
        matchTime: step.matchTime,
        score: [step.score[0], step.score[1]],
        ball: {
          x: step.ball.x,
          y: step.ball.y,
          z: step.ball.z,
        },
        players: step.players.map((p) => ({
          id: p.id,
          team: p.team,
          number: p.n,
          x: p.x,
          y: p.y,
          keeper: p.keeper,
        })),
      });
    }

    if (step.matchTime > 20 && step.ball.owner) {
      const runners = step.players.filter(
        (p) => p.team === 0 && !p.keeper && Math.hypot(p.tx - p.x, p.ty - p.y) > 6
      );

      if (runners.length >= 2) {
        const averageSpeed =
          runners.reduce((sum, p) => sum + Math.hypot(p.vx, p.vy), 0) / runners.length;
        const smoothing = 1 - Math.exp(-step.dt / 12);

        if (this.observedHomeSamples === 0) {
          this.observedHomeSpeed = averageSpeed;
        } else {
          this.observedHomeSpeed += (averageSpeed - this.observedHomeSpeed) * smoothing;
        }

        this.observedHomeSamples++;

        if (step.matchTime < 900) {
          this.initialHomeSpeed = Math.max(this.initialHomeSpeed, this.observedHomeSpeed);
        }
      }
    }

    if (this.externalDirector) {
      return;
    }

    if (step.matchTime - this.lastCoachCheck < 30) {
      return;
    }

    this.lastCoachCheck = step.matchTime;

    const home = step.players.filter((p) => p.team === 0);
    const away = step.players.filter((p) => p.team === 1);

    const fatigue = (players: EnginePlayer[]) => {
      if (!players.length) return 0;
      return players.reduce((sum, p) => sum + (1 - p.stamina), 0) / players.length;
    };

    const possession = (players: EnginePlayer[]) =>
      players.reduce((sum, p) => sum + p.stats.possession, 0);

    const homePossession = possession(home);
    const awayPossession = possession(away);
    const total = homePossession + awayPossession;
    const observedRival = this.analytics.teams[0];

    const dangerousPlayers = [...home]
      .sort((a, b) => b.stats.shots + b.stats.goals * 3 - (a.stats.shots + a.stats.goals * 3))
      .filter((p) => p.stats.shots > 0)
      .slice(0, 3)
      .map((p) => p.id);

    const decision = this.coach.evaluate(
      {
        minute: step.matchTime / 60,
        scoreFor: step.score[1],
        scoreAgainst: step.score[0],
        ownPossession: total > 0 ? (awayPossession / total) * 100 : 50,
        ownXG: this.analytics.teams[1].xg,
        opponentXG: observedRival.xg,
        opponentLeftAttacks: observedRival.leftAttacks,
        opponentCenterAttacks: observedRival.centerAttacks,
        opponentRightAttacks: observedRival.rightAttacks,
        opponentFormation: step.formations[0],
        ownFatigue: fatigue(away),
        opponentFatigue:
          this.initialHomeSpeed > 1 && step.matchTime > 900
            ? Math.max(0, Math.min(0.6, 1 - this.observedHomeSpeed / this.initialHomeSpeed))
            : 0,
        opponentPressures: home.reduce((sum, p) => sum + p.stats.pressures, 0),
        opponentRecoveries: observedRival.recoveries,
        territorialControl: this.analytics.territorialControl(1),
        momentum: this.analytics.momentum(1, step.matchTime),
        dangerousPlayers,
        observedSeconds: step.matchTime,
      },
      step.configurations[1]
    );

    if (!decision) {
      return;
    }

    Object.assign(step.configurations[1], decision.settings);
    if (decision.formation) {
      this.setFormation(1, decision.formation);
    }

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('oco:coach-decision', { detail: decision }));
    }
  }

  handleTacticalStep(step: TacticalStep): void {
    if (step.restart) {
      return;
    }

    for (const team of [0, 1] as const) {
      const players = step.players.filter((p) => p.team === team);
      const rivals = step.players.filter((p) => p.team !== team);
      const config = step.configurations[team];
      const attacking = step.possessionTeam === team;

      this.movement.coordinate(players, rivals, {
        team,
        attacking,
        ball: step.ball,
        width: config.width,
        pressure: config.pressure,
        ownerId: step.ball.owner?.id,
        controlledId: step.manual && team === 0 ? step.selected?.id : undefined,
        pressingIds: new Set(
          players
            .filter(
              (p) =>
                p.pressRole === 'Presión' ||
                p.pressRole === 'Entrada' ||
                p.pressRole === 'Contención'
            )
            .map((p) => p.id)
        ),
        offsideLine: step.offsideLines[team],
        afterLoss:
          !attacking && config.counterpress && step.simulationTime - step.lostAt[team] < 3.5,
        counter: attacking && config.counter && step.simulationTime - step.wonAt[team] < 5,
      });
    }
  }

  handleMatchEvent(e: MatchEvent): void {
    if (e.team !== 0 && e.team !== 1) {
      return;
    }

    if (
      (e.type === 'ownGoal' || e.type === 'unattributedGoal') &&
      (e.scoringTeam === 0 || e.scoringTeam === 1)
    ) {
      this.analytics.teams[e.scoringTeam].goals++;
      this.replays.mark(
        'goal',
        e.type === 'ownGoal' ? 'Gol en propia puerta' : 'Gol',
        e.realTime,
        e.time
      );
      return;
    }

    const base = {
      time: e.time,
      team: e.team as 0 | 1,
      playerId: e.player,
      x: e.originX ?? e.x,
      y: e.originY ?? e.y,
    };

    const playerName =
      this.lastStep?.players.find((pl) => pl.id === e.player)?.name ?? `#${e.player}`;
    const minute = Math.min(90, Math.max(1, Math.round(e.time / 60)));

    if (e.type === 'shotCreated') {
      this.analytics.register({
        ...base,
        type: 'shot',
        xg: e.quality ?? 0,
        assistId: e.assistId ?? undefined,
        variant: e.variant,
      });
      this.analytics.pushFeed(
        minute,
        base.team,
        'shot',
        `Disparo de ${playerName} (${(e.quality ?? 0).toFixed(2)} xG)`
      );
      this.replays.mark(
        'shot',
        (e.quality ?? 0) >= 0.3 ? 'Ocasión clara' : 'Disparo',
        e.realTime,
        e.time
      );
    }

    if (e.type === 'passCompleted') {
      this.analytics.register({
        ...base,
        type: 'pass',
        completed: true,
        toX: e.destinationX ?? e.x,
        toY: e.destinationY ?? e.y,
        receiverId: e.receiver,
      });
    }

    if (e.type === 'passFailed') {
      this.analytics.register({
        ...base,
        type: 'pass',
        completed: false,
        toX: e.destinationX ?? e.x,
        toY: e.destinationY ?? e.y,
      });
    }

    switch (e.type) {
      case 'recovery':
      case 'loss':
      case 'tackle':
      case 'interception':
      case 'foul':
      case 'attack':
      case 'pressure':
      case 'save':
      case 'offside':
      case 'goal':
        this.analytics.register({
          ...base,
          type: e.type,
        });
        if (e.type === 'goal') {
          this.goalLog.push({
            minute,
            team: e.team as 0 | 1,
            pitchPlayerId: e.player,
            assistPitchPlayerId: e.assistId ?? null,
          });
          this.analytics.pushFeed(minute, base.team, 'goal', `¡GOOOL de ${playerName}!`);
        } else if (e.type === 'save') {
          this.analytics.pushFeed(minute, base.team, 'save', `Parada de ${playerName}`);
        } else if (e.type === 'foul') {
          this.analytics.pushFeed(minute, base.team, 'foul', `Falta cometida por ${playerName}`);
        } else if (e.type === 'offside') {
          this.analytics.pushFeed(minute, base.team, 'offside', `Fuera de juego de ${playerName}`);
        }
        break;
    }

    const replayLabels: Record<string, string> = {
      goal: 'Gol',
      offside: 'Fuera de juego',
      interception: 'Intercepción',
      dribbleEnd: 'Regate',
      red: 'Expulsión',
      save: 'Parada del portero',
      penalty: 'Penalti',
    };

    const label = replayLabels[e.type];
    if (label) {
      this.replays.mark(e.type, label, e.realTime, e.time);
    }

    if (e.type === 'restart' && e.variant === 'corner') {
      this.analytics.register({
        ...base,
        type: 'corner',
      });
      this.analytics.pushFeed(minute, base.team, 'corner', `Córner a favor (${base.team === 0 ? this.homeClubId : this.awayClubId})`);
    }

    if (e.type === 'restart' && e.variant === 'penalty') {
      this.replays.mark('penalty', 'Lanzamiento de penalti', e.realTime, e.time);
      this.analytics.pushFeed(minute, base.team, 'penalty', `¡PENALTI señalado!`);
    }
  }

  handleFinished(): void {
    if (this.finished) {
      return;
    }
    this.finished = true;
    this.replays.finish();

    const step = this.lastStep;
    if (!step) return;

    const home = this.analytics.teams[0];
    const possessionByTeam = [0, 0];
    for (const p of step.players) {
      possessionByTeam[p.team] += p.stats.possession;
    }
    const total = possessionByTeam[0] + possessionByTeam[1];

    const threats = step.players
      .filter((p) => p.team === 0 && p.stats.shots > 0)
      .sort((a, b) => b.stats.shots - a.stats.shots)
      .slice(0, 3)
      .map((p) => String(p.id));

    this.memory.record(this.awayClubId, this.homeClubId, {
      ownGoals: step.score[1],
      opponentGoals: step.score[0],
      ownPossession: total > 0 ? (possessionByTeam[1] / total) * 100 : 50,
      opponentXG: home.xg,
      opponentFormation: step.formations[0],
      leftAttacks: home.leftAttacks,
      centerAttacks: home.centerAttacks,
      rightAttacks: home.rightAttacks,
      dangerousPlayers: threats,
      appliedPlan: this.coach.profile.philosophy,
    });
  }

  private onReset = (): void => {
    this.analytics = new MatchAnalytics();
    this.replays.reset();
    this.coach.resetMatch();
    this.lastCoachCheck = -Infinity;
    this.lastReplaySample = -Infinity;
    this.lastHeatPosSample = -Infinity;
    this.prepared = false;
    this.finished = false;
    this.lastStep = undefined;
    this.observedHomeSpeed = 0;
    this.observedHomeSamples = 0;
    this.initialHomeSpeed = 0;
    this.externalDecisions = [];
    this.goalLog = [];
  };

  private onSimulationStep = (event: Event): void => {
    this.handleSimulationStep((event as CustomEvent<EngineStep>).detail);
  };

  private onTacticalStep = (event: Event): void => {
    this.handleTacticalStep((event as CustomEvent<TacticalStep>).detail);
  };

  private onMatchEvent = (event: Event): void => {
    this.handleMatchEvent((event as CustomEvent<MatchEvent>).detail);
  };

  private onFinished = (): void => {
    this.handleFinished();
  };

  getCoachHistory(): readonly TacticalDecision[] {
    return this.externalDirector ? this.externalDecisions : this.coach.getHistory();
  }

  getGoalLog(): ReadonlyArray<{
    minute: number;
    team: 0 | 1;
    pitchPlayerId: number;
    assistPitchPlayerId?: number | null;
  }> {
    return this.goalLog;
  }
}
