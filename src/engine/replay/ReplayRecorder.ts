export interface ReplayPlayer {
  id: number;
  team: number;
  number: number;
  x: number;
  y: number;
  keeper: boolean;
}

export interface ReplayBall {
  x: number;
  y: number;
  z: number;
}

export interface ReplayFrame {
  time: number;
  matchTime: number;
  players: ReplayPlayer[];
  ball: ReplayBall;
  score: [number, number];
}

export interface ReplayClip {
  id: number;
  type: string;
  label: string;
  eventTime: number;
  matchTime: number;
  frames: ReplayFrame[];
}

interface PendingClip {
  clip: ReplayClip;
  endTime: number;
}

export class ReplayRecorder {
  private buffer: ReplayFrame[] = [];
  private pending: PendingClip[] = [];
  private clips: ReplayClip[] = [];
  private nextId = 1;
  private lastSample = -Infinity;

  constructor(
    private fps = 15,
    private secondsBefore = 7,
    private secondsAfter = 3,
    private maxClips = 100
  ) {}

  record(frame: ReplayFrame): void {
    if (frame.time - this.lastSample < 1 / this.fps - 0.000001) {
      return;
    }

    this.lastSample = frame.time;

    const snapshot: ReplayFrame = {
      time: frame.time,
      matchTime: frame.matchTime,
      score: [frame.score[0], frame.score[1]],
      ball: {
        x: frame.ball.x,
        y: frame.ball.y,
        z: frame.ball.z,
      },
      players: frame.players.map((p) => ({
        id: p.id,
        team: p.team,
        number: p.number,
        x: p.x,
        y: p.y,
        keeper: p.keeper,
      })),
    };

    this.buffer.push(snapshot);
    while (this.buffer.length && snapshot.time - this.buffer[0].time > this.secondsBefore) {
      this.buffer.shift();
    }

    for (const pending of this.pending) {
      if (snapshot.time <= pending.endTime) {
        pending.clip.frames.push(snapshot);
      }
    }

    const completed = this.pending.filter((item) => snapshot.time > item.endTime);
    for (const item of completed) {
      this.storeClip(item.clip);
    }

    this.pending = this.pending.filter((item) => snapshot.time <= item.endTime);
  }

  mark(type: string, label: string, time: number, matchTime: number): void {
    const clip: ReplayClip = {
      id: this.nextId++,
      type,
      label,
      eventTime: time,
      matchTime,
      frames: [...this.buffer],
    };

    this.pending.push({
      clip,
      endTime: time + this.secondsAfter,
    });
  }

  private storeClip(clip: ReplayClip): void {
    if (clip.frames.length < 2) {
      return;
    }

    this.clips.push(clip);
    while (this.clips.length > this.maxClips) {
      const removable = this.clips.findIndex(
        (item) => item.type !== 'goal' && item.type !== 'penalty'
      );
      this.clips.splice(removable >= 0 ? removable : 0, 1);
    }
  }

  finish(): void {
    for (const item of this.pending) {
      this.storeClip(item.clip);
    }
    this.pending = [];
  }

  getClips(): readonly ReplayClip[] {
    return this.clips;
  }

  reset(): void {
    this.buffer = [];
    this.pending = [];
    this.clips = [];
    this.nextId = 1;
    this.lastSample = -Infinity;
  }
}

export function interpolateReplay(clip: ReplayClip, time: number): ReplayFrame | null {
  const frames = clip.frames;
  if (!frames.length) return null;
  if (time <= frames[0].time) return frames[0];

  const last = frames[frames.length - 1];
  if (time >= last.time) return last;

  let low = 0;
  let high = frames.length - 1;
  while (low + 1 < high) {
    const middle = Math.floor((low + high) / 2);
    if (frames[middle].time <= time) {
      low = middle;
    } else {
      high = middle;
    }
  }

  const a = frames[low];
  const b = frames[high];
  const amount = (time - a.time) / Math.max(0.00001, b.time - a.time);
  const interpolate = (start: number, end: number) => start + (end - start) * amount;
  const nextPlayers = new Map(b.players.map((p) => [p.id, p]));

  return {
    time,
    matchTime: interpolate(a.matchTime, b.matchTime),
    score: [...a.score] as [number, number],
    ball: {
      x: interpolate(a.ball.x, b.ball.x),
      y: interpolate(a.ball.y, b.ball.y),
      z: interpolate(a.ball.z, b.ball.z),
    },
    players: a.players.map((p) => {
      const next = nextPlayers.get(p.id);
      if (!next) return p;

      // No interpolar desplazamientos de reanudación.
      if (Math.hypot(next.x - p.x, next.y - p.y) > 4) {
        return p;
      }

      return {
        ...p,
        x: interpolate(p.x, next.x),
        y: interpolate(p.y, next.y),
      };
    }),
  };
}
