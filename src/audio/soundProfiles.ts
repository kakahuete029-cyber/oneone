import { clamp } from '../sim/math';
import type { MatchSoundEvent, MatchSoundKind } from '../sim/types';

export interface ThumpLayer {
  startHz: number;
  endHz: number;
  duration: number;
  gain: number;
  wave: 'sine' | 'triangle';
}

export interface TransientLayer {
  centerHz: number;
  q: number;
  duration: number;
  gain: number;
  drive: number;
}

export interface BodyLayer {
  cutoffHz: number;
  duration: number;
  gain: number;
}

export interface MetallicLayer {
  freqs: number[];
  duration: number;
  gain: number;
}

export interface AcousticRecipe {
  kind: MatchSoundKind;
  pan: number;
  intensity: number;
  thump?: ThumpLayer;
  transient?: TransientLayer;
  body?: BodyLayer;
  secondarySnap?: TransientLayer & { delay: number };
  metallic?: MetallicLayer;
  stadiumSlapGain: number;
  stadiumSlapDelay: number;
}

export function computeStereoPan(pitchX: number): number {
  return clamp((pitchX / 105 - 0.5) * 1.1, -0.65, 0.65);
}

export function computeSoundProfile(
  event: MatchSoundEvent,
  pitchJitter = 1
): AcousticRecipe {
  const jitter = clamp(pitchJitter, 0.88, 1.12);
  const pan = computeStereoPan(event.x);

  switch (event.kind) {
    case 'dribble': {
      const intensity = clamp(event.power / 14, 0.2, 0.55);
      return {
        kind: event.kind,
        pan,
        intensity,
        thump: {
          startHz: 185 * jitter,
          endHz: 78 * jitter,
          duration: 0.032,
          gain: 0.22 * intensity,
          wave: 'sine',
        },
        transient: {
          centerHz: 1100 * jitter,
          q: 1.5,
          duration: 0.014,
          gain: 0.16 * intensity,
          drive: 1.4,
        },
        body: {
          cutoffHz: 360,
          duration: 0.045,
          gain: 0.08 * intensity,
        },
        stadiumSlapGain: 0,
        stadiumSlapDelay: 0.07,
      };
    }

    case 'control': {
      const intensity = clamp(event.power / 22, 0.25, 0.85);
      return {
        kind: event.kind,
        pan,
        intensity,
        thump: {
          startHz: 145 * jitter,
          endHz: 60 * jitter,
          duration: 0.048,
          gain: 0.34 * intensity,
          wave: 'sine',
        },
        transient: {
          centerHz: 760 * jitter,
          q: 1.2,
          duration: 0.018,
          gain: 0.24 * intensity,
          drive: 1.6,
        },
        body: {
          cutoffHz: 320,
          duration: 0.065,
          gain: 0.14 * intensity,
        },
        stadiumSlapGain: 0,
        stadiumSlapDelay: 0.075,
      };
    }

    case 'pass': {
      const intensity = clamp((event.power - 4) / 22, 0.35, 0.95);
      return {
        kind: event.kind,
        pan,
        intensity,
        thump: {
          startHz: (195 + intensity * 25) * jitter,
          endHz: (64 - intensity * 8) * jitter,
          duration: 0.052 + intensity * 0.015,
          gain: 0.56 * intensity,
          wave: 'sine',
        },
        transient: {
          centerHz: (1080 + intensity * 260) * jitter,
          q: 1.55,
          duration: 0.02,
          gain: 0.45 * intensity,
          drive: 2.3,
        },
        body: {
          cutoffHz: 460 + intensity * 180,
          duration: 0.085,
          gain: 0.2 * intensity,
        },
        stadiumSlapGain: intensity > 0.65 ? 0.07 * intensity : 0,
        stadiumSlapDelay: 0.08,
      };
    }

    case 'long': {
      const intensity = clamp((event.power - 8) / 24, 0.5, 1);
      return {
        kind: event.kind,
        pan,
        intensity,
        thump: {
          startHz: (182 + intensity * 24) * jitter,
          endHz: 48 * jitter,
          duration: 0.078,
          gain: 0.72 * intensity,
          wave: 'triangle',
        },
        transient: {
          centerHz: (1250 + intensity * 300) * jitter,
          q: 1.4,
          duration: 0.024,
          gain: 0.56 * intensity,
          drive: 2.8,
        },
        body: {
          cutoffHz: 620,
          duration: 0.13,
          gain: 0.3 * intensity,
        },
        stadiumSlapGain: 0.14 * intensity,
        stadiumSlapDelay: 0.085,
      };
    }

    case 'shot': {
      const intensity = clamp((event.power - 10) / 24, 0.55, 1);
      return {
        kind: event.kind,
        pan,
        intensity,
        thump: {
          startHz: (208 + intensity * 32) * jitter,
          endHz: 46 * jitter,
          duration: 0.072,
          gain: 0.82 * intensity,
          wave: 'triangle',
        },
        transient: {
          centerHz: (1420 + intensity * 340) * jitter,
          q: 1.6,
          duration: 0.025,
          gain: 0.68 * intensity,
          drive: 3.4,
        },
        body: {
          cutoffHz: 700,
          duration: 0.14,
          gain: 0.34 * intensity,
        },
        stadiumSlapGain: 0.18 * intensity,
        stadiumSlapDelay: 0.088,
      };
    }

    case 'power': {
      const intensity = clamp((event.power - 12) / 24, 0.72, 1);
      return {
        kind: event.kind,
        pan,
        intensity,
        thump: {
          startHz: 235 * jitter,
          endHz: 42 * jitter,
          duration: 0.092,
          gain: 0.98 * intensity,
          wave: 'triangle',
        },
        transient: {
          centerHz: 1680 * jitter,
          q: 1.45,
          duration: 0.03,
          gain: 0.86 * intensity,
          drive: 4.2,
        },
        body: {
          cutoffHz: 860,
          duration: 0.18,
          gain: 0.44 * intensity,
        },
        stadiumSlapGain: 0.25 * intensity,
        stadiumSlapDelay: 0.092,
      };
    }

    case 'save-catch': {
      // Padded latex-glove palm clamp + damped chest/ball absorption
      const intensity = clamp(event.power / 26, 0.42, 1);
      return {
        kind: event.kind,
        pan,
        intensity,
        thump: {
          startHz: 132 * jitter,
          endHz: 50 * jitter,
          duration: 0.062,
          gain: 0.54 * intensity,
          wave: 'sine',
        },
        transient: {
          centerHz: 980 * jitter,
          q: 2.0,
          duration: 0.022,
          gain: 0.62 * intensity,
          drive: 2.2,
        },
        body: {
          cutoffHz: 340,
          duration: 0.095,
          gain: 0.28 * intensity,
        },
        secondarySnap: {
          centerHz: 620 * jitter,
          q: 1.4,
          duration: 0.02,
          gain: 0.26 * intensity,
          drive: 1.5,
          delay: 0.024,
        },
        stadiumSlapGain: 0.09 * intensity,
        stadiumSlapDelay: 0.082,
      };
    }

    case 'save-parry': {
      // Sharp latex-glove tip/punch deflection + leather rebound snap
      const intensity = clamp(event.power / 24, 0.5, 1);
      return {
        kind: event.kind,
        pan,
        intensity,
        thump: {
          startHz: 168 * jitter,
          endHz: 62 * jitter,
          duration: 0.058,
          gain: 0.66 * intensity,
          wave: 'triangle',
        },
        transient: {
          centerHz: 1520 * jitter,
          q: 1.85,
          duration: 0.024,
          gain: 0.78 * intensity,
          drive: 3.1,
        },
        body: {
          cutoffHz: 560,
          duration: 0.12,
          gain: 0.34 * intensity,
        },
        secondarySnap: {
          centerHz: 2150 * jitter,
          q: 1.5,
          duration: 0.016,
          gain: 0.42 * intensity,
          drive: 2.4,
          delay: 0.016,
        },
        stadiumSlapGain: 0.19 * intensity,
        stadiumSlapDelay: 0.088,
      };
    }

    case 'post': {
      const intensity = clamp(event.power / 28, 0.45, 1);
      return {
        kind: event.kind,
        pan,
        intensity,
        thump: {
          startHz: 190 * jitter,
          endHz: 75 * jitter,
          duration: 0.05,
          gain: 0.5 * intensity,
          wave: 'sine',
        },
        transient: {
          centerHz: 1950 * jitter,
          q: 2.4,
          duration: 0.018,
          gain: 0.58 * intensity,
          drive: 2.6,
        },
        metallic: {
          freqs: [338 * jitter, 692 * jitter, 1145 * jitter],
          duration: 0.34,
          gain: 0.48 * intensity,
        },
        stadiumSlapGain: 0.2 * intensity,
        stadiumSlapDelay: 0.09,
      };
    }

    case 'bounce': {
      const intensity = clamp(event.power / 20, 0.16, 0.65);
      return {
        kind: event.kind,
        pan,
        intensity,
        thump: {
          startHz: 112 * jitter,
          endHz: 52 * jitter,
          duration: 0.036,
          gain: 0.24 * intensity,
          wave: 'sine',
        },
        body: {
          cutoffHz: 280,
          duration: 0.042,
          gain: 0.16 * intensity,
        },
        stadiumSlapGain: 0,
        stadiumSlapDelay: 0.07,
      };
    }

    default:
      return {
        kind: event.kind,
        pan,
        intensity: 0.7,
        stadiumSlapGain: 0.15,
        stadiumSlapDelay: 0.09,
      };
  }
}
