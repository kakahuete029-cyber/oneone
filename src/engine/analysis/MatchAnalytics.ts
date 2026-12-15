export type AnalyticsTeam = 0 | 1;

interface EventBase {
  time: number;
  team: AnalyticsTeam;
  playerId: number;
  x: number;
  y: number;
}

export type AnalyticsEvent =
  | (EventBase & {
      type: 'shot';
      xg: number;
      assistId?: number;
      variant?: string;
    })
  | (EventBase & {
      type: 'pass';
      completed: boolean;
      toX: number;
      toY: number;
      receiverId?: number;
    })
  | (EventBase & {
      type:
        | 'recovery'
        | 'loss'
        | 'tackle'
        | 'interception'
        | 'foul'
        | 'attack'
        | 'pressure'
        | 'goal'
        | 'save'
        | 'offside'
        | 'corner';
    });

export interface XgTimelinePoint {
  minute: number;
  team: AnalyticsTeam;
  xg: number;
  cumHome: number;
  cumAway: number;
  isGoal: boolean;
}

export interface ShotMapEvent {
  minute: number;
  team: AnalyticsTeam;
  playerId: number;
  x: number;
  y: number;
  xg: number;
  isGoal: boolean;
  variant?: string;
}

export interface MomentumBucket {
  minute: number;
  home: number;
  away: number;
  goalTeam?: AnalyticsTeam;
}

export interface MatchFeedItem {
  id: number;
  minute: number;
  team: AnalyticsTeam;
  type: string;
  text: string;
}

export interface ZoneThirdStat {
  homeCount: number;
  awayCount: number;
  homePct: number;
  awayPct: number;
}

export interface ZonePressureSummary {
  thirds: [ZoneThirdStat, ZoneThirdStat, ZoneThirdStat]; // [OWN 3RD, MID 3RD, ATT 3RD] relative to pitch thirds (0..35, 35..70, 70..105)
  cells: Array<Array<ZoneThirdStat>>; // 3 lanes (top/mid/bot) x 3 thirds (left/mid/right)
}

function createStats() {
  return {
    xg: 0,
    xa: 0,
    shots: 0,
    shotsOnTarget: 0,
    saves: 0,
    corners: 0,
    fouls: 0,
    offsides: 0,
    attemptedPasses: 0,
    completedPasses: 0,
    progressivePasses: 0,
    recoveries: 0,
    highRecoveries: 0,
    dangerousAttacks: 0,
    defensiveActions: 0,
    allowedBuildUpPasses: 0,
    defensiveErrorsLeadingToShot: 0,
    goals: 0,
    leftAttacks: 0,
    centerAttacks: 0,
    rightAttacks: 0,
  };
}

export type AdvancedStats = ReturnType<typeof createStats>;

export const HEAT_COLS = 14;
export const HEAT_ROWS = 9;

function createHeatMatrix(): number[][] {
  return Array.from({ length: HEAT_ROWS }, () => Array.from({ length: HEAT_COLS }, () => 0));
}

export class MatchAnalytics {
  readonly teams: [AdvancedStats, AdvancedStats] = [createStats(), createStats()];
  readonly individual = new Map<number, AdvancedStats>();
  readonly passNetwork = new Map<string, number>();

  readonly xgTimeline: XgTimelinePoint[] = [];
  readonly shotEvents: ShotMapEvent[] = [];
  readonly momentumBuckets: MomentumBucket[] = Array.from({ length: 30 }, (_, idx) => ({
    minute: idx * 3,
    home: 0,
    away: 0,
  }));
  readonly heatGrid: [number[][], number[][]] = [createHeatMatrix(), createHeatMatrix()];
  readonly playerAvgPos = new Map<number, { x: number; y: number; samples: number }>();
  readonly matchFeed: MatchFeedItem[] = [];

  private recentEvents: AnalyticsEvent[] = [];
  private lastLoss: Array<AnalyticsEvent | undefined> = [undefined, undefined];
  private territory: [number, number] = [0, 0];
  private zoneEvents: Array<{
    time: number;
    team: AnalyticsTeam;
    col: 0 | 1 | 2;
    row: 0 | 1 | 2;
  }> = [];
  private feedSeq = 0;

  private getPlayer(id: number): AdvancedStats {
    if (!this.individual.has(id)) {
      this.individual.set(id, createStats());
    }
    return this.individual.get(id)!;
  }

  private relativeX(team: AnalyticsTeam, x: number): number {
    return team === 0 ? x : 105 - x;
  }

  private minuteOf(timeSeconds: number): number {
    return Math.min(90, Math.max(0, Math.floor(timeSeconds / 60)));
  }

  private bucketIndex(timeSeconds: number): number {
    return Math.min(29, Math.max(0, Math.floor(timeSeconds / 180)));
  }

  private recordZoneAction(time: number, team: AnalyticsTeam, x: number, y: number): void {
    const col = (x < 35 ? 0 : x < 70 ? 1 : 2) as 0 | 1 | 2;
    const row = (y < 68 / 3 ? 0 : y < (68 * 2) / 3 ? 1 : 2) as 0 | 1 | 2;
    this.zoneEvents.push({ time, team, col, row });
    if (this.zoneEvents.length > 2400) {
      this.zoneEvents.shift();
    }
  }

  pushFeed(minute: number, team: AnalyticsTeam, type: string, text: string): void {
    this.feedSeq += 1;
    this.matchFeed.unshift({
      id: this.feedSeq,
      minute: Math.min(90, Math.max(0, minute)),
      team,
      type,
      text,
    });
    if (this.matchFeed.length > 45) {
      this.matchFeed.pop();
    }
  }

  sampleHeat(team: AnalyticsTeam, x: number, y: number, seconds: number): void {
    const col = Math.min(HEAT_COLS - 1, Math.max(0, Math.floor((x / 105) * HEAT_COLS)));
    const row = Math.min(HEAT_ROWS - 1, Math.max(0, Math.floor((y / 68) * HEAT_ROWS)));
    this.heatGrid[team][row][col] += Math.max(0, seconds);
  }

  samplePlayerPositions(players: ReadonlyArray<{ id: number; x: number; y: number }>): void {
    for (const p of players) {
      const prev = this.playerAvgPos.get(p.id);
      if (!prev) {
        this.playerAvgPos.set(p.id, { x: p.x, y: p.y, samples: 1 });
      } else {
        const n = prev.samples + 1;
        prev.x += (p.x - prev.x) / n;
        prev.y += (p.y - prev.y) / n;
        prev.samples = n;
      }
    }
  }

  register(event: AnalyticsEvent): void {
    const team = this.teams[event.team];
    const opponent = this.teams[1 - event.team];
    const player = this.getPlayer(event.playerId);
    const minute = this.minuteOf(event.time);
    const bIdx = this.bucketIndex(event.time);

    this.recentEvents.push(event);
    while (this.recentEvents.length && event.time - this.recentEvents[0].time > 600) {
      this.recentEvents.shift();
    }

    if (
      event.type === 'pass' ||
      event.type === 'recovery' ||
      event.type === 'tackle' ||
      event.type === 'interception' ||
      event.type === 'pressure' ||
      event.type === 'attack' ||
      event.type === 'shot'
    ) {
      this.recordZoneAction(event.time, event.team, event.x, event.y);
      this.sampleHeat(event.team, event.x, event.y, 0.35);
    }

    let momentumGain = 0;

    if (event.type === 'shot') {
      const xg = Math.max(0, Math.min(1, event.xg));
      team.xg += xg;
      player.xg += xg;
      team.shots++;
      player.shots++;
      momentumGain = 1.1 + xg * 5;

      this.xgTimeline.push({
        minute: Math.max(1, minute),
        team: event.team,
        xg,
        cumHome: Number(this.teams[0].xg.toFixed(3)),
        cumAway: Number(this.teams[1].xg.toFixed(3)),
        isGoal: false,
      });

      this.shotEvents.push({
        minute: Math.max(1, minute),
        team: event.team,
        playerId: event.playerId,
        x: event.x,
        y: event.y,
        xg,
        isGoal: false,
        variant: event.variant,
      });

      if (event.assistId !== undefined && event.assistId !== event.playerId) {
        team.xa += xg;
        this.getPlayer(event.assistId).xa += xg;
      }

      const error = this.lastLoss[1 - event.team];
      if (
        error &&
        event.time - error.time <= 75 &&
        this.relativeX(error.team, error.x) < 42
      ) {
        opponent.defensiveErrorsLeadingToShot++;
        this.getPlayer(error.playerId).defensiveErrorsLeadingToShot++;
        this.lastLoss[1 - event.team] = undefined;
      }
    }

    if (event.type === 'pass') {
      team.attemptedPasses++;
      player.attemptedPasses++;

      if (this.relativeX(event.team, event.x) <= 63) {
        opponent.allowedBuildUpPasses++;
      }

      if (event.completed) {
        team.completedPasses++;
        player.completedPasses++;
        momentumGain = 0.14;

        const start = this.relativeX(event.team, event.x);
        const end = this.relativeX(event.team, event.toX);
        const minimumProgress = start < 52.5 ? 15 : 10;

        if (end - start >= minimumProgress) {
          team.progressivePasses++;
          player.progressivePasses++;
          momentumGain += 0.2;
        }

        if (event.receiverId !== undefined) {
          const key = `${event.team}:${event.playerId}:${event.receiverId}`;
          this.passNetwork.set(key, (this.passNetwork.get(key) ?? 0) + 1);
        }
      }
    }

    if (event.type === 'recovery') {
      team.recoveries++;
      player.recoveries++;
      momentumGain = 0.34;
      this.lastLoss[event.team] = undefined;
      if (this.relativeX(event.team, event.x) > 52.5) {
        team.highRecoveries++;
        player.highRecoveries++;
        momentumGain += 0.15;
      }
    }

    if (event.type === 'loss') {
      this.lastLoss[event.team] = event;
    }

    if (event.type === 'interception' || event.type === 'tackle' || event.type === 'foul') {
      if (event.type === 'foul') {
        team.fouls++;
        player.fouls++;
      }
      if (event.type === 'interception') {
        momentumGain = 0.25;
      }
      if (this.relativeX(event.team, event.x) >= 42) {
        team.defensiveActions++;
        player.defensiveActions++;
      }
    }

    if (event.type === 'save') {
      team.saves++;
      player.saves++;
      opponent.shotsOnTarget++;
      momentumGain = 0.5;
    }

    if (event.type === 'offside') {
      team.offsides++;
      player.offsides++;
    }

    if (event.type === 'corner') {
      team.corners++;
      momentumGain = 0.45;
    }

    if (event.type === 'pressure') {
      momentumGain = 0.12;
    }

    if (event.type === 'attack') {
      momentumGain = 0.65;
      if (this.relativeX(event.team, event.x) >= 70) {
        team.dangerousAttacks++;
        player.dangerousAttacks++;
      }
      if (event.y < 68 / 3) {
        team.leftAttacks++;
      } else if (event.y > (68 * 2) / 3) {
        team.rightAttacks++;
      } else {
        team.centerAttacks++;
      }
    }

    if (event.type === 'goal') {
      team.goals++;
      player.goals++;
      team.shotsOnTarget = Math.min(Math.max(team.shots, team.goals), team.shotsOnTarget + 1);
      momentumGain = 1.65;

      this.momentumBuckets[bIdx].goalTeam = event.team;
      for (let i = this.shotEvents.length - 1; i >= 0; i--) {
        if (this.shotEvents[i].team === event.team && !this.shotEvents[i].isGoal) {
          this.shotEvents[i].isGoal = true;
          break;
        }
      }
      for (let i = this.xgTimeline.length - 1; i >= 0; i--) {
        if (this.xgTimeline[i].team === event.team && !this.xgTimeline[i].isGoal) {
          this.xgTimeline[i].isGoal = true;
          break;
        }
      }
    }

    if (momentumGain > 0) {
      if (event.team === 0) {
        this.momentumBuckets[bIdx].home += momentumGain;
      } else {
        this.momentumBuckets[bIdx].away += momentumGain;
      }
    }
  }

  zonePressure(window: 'full' | 'last15', currentMatchSeconds: number): ZonePressureSummary {
    const cutoff = window === 'last15' ? Math.max(0, currentMatchSeconds - 900) : -1;
    const thirdCounts: [[number, number], [number, number], [number, number]] = [
      [0, 0],
      [0, 0],
      [0, 0],
    ];
    const cellCounts: Array<Array<[number, number]>> = Array.from({ length: 3 }, () => [
      [0, 0],
      [0, 0],
      [0, 0],
    ]);

    let totalActions = 0;
    for (const ev of this.zoneEvents) {
      if (ev.time < cutoff) continue;
      thirdCounts[ev.col][ev.team] += 1;
      cellCounts[ev.row][ev.col][ev.team] += 1;
      totalActions += 1;
    }

    const toStat = (h: number, a: number, denom: number): ZoneThirdStat => ({
      homeCount: h,
      awayCount: a,
      homePct: denom > 0 ? Math.round((h / denom) * 100) : 0,
      awayPct: denom > 0 ? Math.round((a / denom) * 100) : 0,
    });

    const thirds: [ZoneThirdStat, ZoneThirdStat, ZoneThirdStat] = [
      toStat(thirdCounts[0][0], thirdCounts[0][1], Math.max(1, totalActions)),
      toStat(thirdCounts[1][0], thirdCounts[1][1], Math.max(1, totalActions)),
      toStat(thirdCounts[2][0], thirdCounts[2][1], Math.max(1, totalActions)),
    ];

    const cells = cellCounts.map((row) =>
      row.map(([h, a]) => {
        const sum = h + a;
        return toStat(h, a, sum);
      })
    );

    return { thirds, cells };
  }

  sampleTerritory(team: AnalyticsTeam, x: number, seconds: number): void {
    const progress = this.relativeX(team, x) / 105;
    this.territory[team] += Math.max(0, progress) * seconds;
  }

  territorialControl(team: AnalyticsTeam): number {
    const total = this.territory[0] + this.territory[1];
    if (total === 0) return 0.5;
    return this.territory[team] / total;
  }

  ppda(team: AnalyticsTeam): number | null {
    const stats = this.teams[team];
    if (stats.defensiveActions === 0) return null;
    return stats.allowedBuildUpPasses / stats.defensiveActions;
  }

  momentum(team: AnalyticsTeam, currentTime: number): number {
    let own = 0;
    let rival = 0;

    for (const event of this.recentEvents) {
      const age = currentTime - event.time;
      if (age < 0 || age > 450) continue;

      const recency = Math.exp(-age / 180);
      let value = 0;

      switch (event.type) {
        case 'shot':
          value = 1.1 + event.xg * 5;
          break;
        case 'attack':
          value = 0.65;
          break;
        case 'recovery':
          value = 0.32;
          break;
        case 'pressure':
          value = 0.12;
          break;
        case 'interception':
          value = 0.22;
          break;
        case 'goal':
          value = 1.5;
          break;
        default:
          value = 0;
      }

      if (event.team === team) {
        own += value * recency;
      } else {
        rival += value * recency;
      }
    }

    const total = own + rival;
    return total > 0 ? (own - rival) / total : 0;
  }
}
