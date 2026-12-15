import type { MatchSoundEvent, MatchSoundKind } from '../sim/types';
import { computeSoundProfile, type AcousticRecipe, type TransientLayer } from './soundProfiles';

const AUDIO_MUTE_STORAGE_KEY = 'oco:audio-muted:v1';

const CATEGORY_COOLDOWN_MS: Partial<Record<MatchSoundKind, number>> = {
  dribble: 70,
  bounce: 55,
  control: 45,
  pass: 40,
  long: 45,
  shot: 45,
  power: 45,
  'save-catch': 75,
  'save-parry': 65,
  post: 90,
  'whistle-start': 400,
  'whistle-foul': 500,
  'whistle-end': 1000,
  goal: 1200,
};

function createSoftClipCurve(drive: number): Float32Array<ArrayBuffer> {
  const samples = 512;
  const buffer = new ArrayBuffer(samples * 4);
  const curve = new Float32Array(buffer);
  for (let i = 0; i < samples; i++) {
    const x = (i * 2) / samples - 1;
    curve[i] = Math.tanh(x * drive);
  }
  return curve;
}

function createNoiseBuffer(ctx: AudioContext, seconds = 2): AudioBuffer {
  const length = Math.floor(ctx.sampleRate * seconds);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  // Pink-weighted noise for warmer, natural acoustic body
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  for (let i = 0; i < length; i++) {
    const white = Math.random() * 2 - 1;
    b0 = 0.99765 * b0 + white * 0.099046;
    b1 = 0.963 * b1 + white * 0.2965164;
    b2 = 0.57 * b2 + white * 1.0526913;
    const pink = (b0 + b1 + b2 + white * 0.1848) * 0.22;
    data[i] = Math.max(-1, Math.min(1, pink * 0.65 + white * 0.35));
  }
  return buffer;
}

export class MatchAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private shaperCurves = new Map<number, Float32Array<ArrayBuffer>>();
  private lastPlayedAt = new Map<MatchSoundKind, number>();
  private muted: boolean;
  private volume = 0.82;
  private musicEnabled = false;

  constructor() {
    this.muted = this.readStoredMute();
  }

  private readStoredMute(): boolean {
    try {
      if (typeof localStorage !== 'undefined') {
        return localStorage.getItem(AUDIO_MUTE_STORAGE_KEY) === '1';
      }
    } catch {
      // Ignore storage access errors
    }
    return false;
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      const ctx = new AudioCtx();
      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.setValueAtTime(-14, ctx.currentTime);
      compressor.knee.setValueAtTime(16, ctx.currentTime);
      compressor.ratio.setValueAtTime(6, ctx.currentTime);
      compressor.attack.setValueAtTime(0.002, ctx.currentTime);
      compressor.release.setValueAtTime(0.14, ctx.currentTime);

      const masterGain = ctx.createGain();
      masterGain.gain.setValueAtTime(this.muted ? 0 : this.volume, ctx.currentTime);

      compressor.connect(masterGain);
      masterGain.connect(ctx.destination);

      this.ctx = ctx;
      this.compressor = compressor;
      this.masterGain = masterGain;
      this.noiseBuffer = createNoiseBuffer(ctx, 2);
    }
    return this.ctx;
  }

  unlock(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {
        // Ignore autoplay rejection until user interacts directly
      });
    }
  }

  isMuted(): boolean {
    return this.muted;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(AUDIO_MUTE_STORAGE_KEY, muted ? '1' : '0');
      }
    } catch {
      // Ignore storage errors
    }
    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(muted ? 0 : this.volume, now, 0.015);
    }
    if (!muted) {
      this.unlock();
    }
  }

  getVolume(): number {
    return this.volume;
  }

  setVolume(nextVolume: number): void {
    this.volume = Math.max(0, Math.min(1, nextVolume));
    if (this.ctx && this.masterGain && !this.muted) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(this.volume, now, 0.02);
    }
  }

  isMusicEnabled(): boolean {
    return this.musicEnabled;
  }

  setMusicEnabled(enabled: boolean): void {
    this.musicEnabled = enabled;
  }

  private getShaperCurve(drive: number): Float32Array<ArrayBuffer> {
    const key = Math.round(drive * 10);
    let curve = this.shaperCurves.get(key);
    if (!curve) {
      curve = createSoftClipCurve(drive);
      this.shaperCurves.set(key, curve);
    }
    return curve;
  }

  play(event: MatchSoundEvent, simSpeed = 1): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.compressor || !this.noiseBuffer) return;

    if (ctx.state === 'suspended') {
      // Do not queue stale sounds before user interaction
      return;
    }

    const nowMs = performance.now();
    const baseCooldown = CATEGORY_COOLDOWN_MS[event.kind] ?? 45;
    const effectiveCooldown = simSpeed > 1.5 ? baseCooldown * 1.4 : baseCooldown;
    const last = this.lastPlayedAt.get(event.kind) ?? -Infinity;
    if (nowMs - last < effectiveCooldown) {
      return;
    }
    this.lastPlayedAt.set(event.kind, nowMs);

    const speedAttenuation = simSpeed > 2 ? 0.65 : simSpeed > 1.2 ? 0.85 : 1;

    if (
      event.kind === 'whistle-start' ||
      event.kind === 'whistle-foul' ||
      event.kind === 'whistle-end'
    ) {
      this.playWhistle(ctx, event.kind, speedAttenuation);
      return;
    }

    if (event.kind === 'goal') {
      this.playGoalCrowd(ctx, speedAttenuation);
      return;
    }

    const jitter = 0.94 + Math.random() * 0.12;
    const recipe = computeSoundProfile(event, jitter);
    this.playAcousticRecipe(ctx, recipe, speedAttenuation);
  }

  private createPanNode(ctx: AudioContext, pan: number): AudioNode {
    if (typeof ctx.createStereoPanner === 'function') {
      const panner = ctx.createStereoPanner();
      panner.pan.setValueAtTime(pan, ctx.currentTime);
      panner.connect(this.compressor!);
      return panner;
    }
    return this.compressor!;
  }

  private playTransient(
    ctx: AudioContext,
    dest: AudioNode,
    layer: TransientLayer,
    startTime: number,
    attenuation: number
  ): void {
    if (!this.noiseBuffer) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const maxOffset = Math.max(0.05, this.noiseBuffer.duration - layer.duration - 0.05);
    const offset = Math.random() * maxOffset;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(layer.centerHz, startTime);
    filter.Q.setValueAtTime(layer.q, startTime);

    const shaper = ctx.createWaveShaper();
    shaper.curve = this.getShaperCurve(layer.drive);

    const gain = ctx.createGain();
    const peak = layer.gain * attenuation;
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(peak, startTime + 0.0018);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + layer.duration);

    src.connect(filter);
    filter.connect(shaper);
    shaper.connect(gain);
    gain.connect(dest);

    src.start(startTime, offset, layer.duration + 0.02);
  }

  private playAcousticRecipe(
    ctx: AudioContext,
    recipe: AcousticRecipe,
    attenuation: number
  ): void {
    const now = ctx.currentTime;
    const bus = ctx.createGain();
    bus.gain.setValueAtTime(1, now);
    const dest = this.createPanNode(ctx, recipe.pan);
    bus.connect(dest);

    // Optional subtle open-air stadium reflection
    if (recipe.stadiumSlapGain > 0.01) {
      const delay = ctx.createDelay(0.25);
      delay.delayTime.setValueAtTime(recipe.stadiumSlapDelay, now);
      const slapFilter = ctx.createBiquadFilter();
      slapFilter.type = 'lowpass';
      slapFilter.frequency.setValueAtTime(1150, now);
      const slapGain = ctx.createGain();
      slapGain.gain.setValueAtTime(recipe.stadiumSlapGain, now);
      bus.connect(delay);
      delay.connect(slapFilter);
      slapFilter.connect(slapGain);
      slapGain.connect(dest);
    }

    // 1. Pressurized leather bladder / glove membrane thump
    if (recipe.thump) {
      const osc = ctx.createOscillator();
      osc.type = recipe.thump.wave;
      osc.frequency.setValueAtTime(recipe.thump.startHz, now);
      osc.frequency.exponentialRampToValueAtTime(
        Math.max(28, recipe.thump.endHz),
        now + recipe.thump.duration
      );

      const thumpFilter = ctx.createBiquadFilter();
      thumpFilter.type = 'lowpass';
      thumpFilter.frequency.setValueAtTime(420, now);

      const gain = ctx.createGain();
      const peak = recipe.thump.gain * attenuation;
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(peak, now + 0.0022);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + recipe.thump.duration);

      osc.connect(thumpFilter);
      thumpFilter.connect(gain);
      gain.connect(bus);

      osc.start(now);
      osc.stop(now + recipe.thump.duration + 0.015);
    }

    // 2. Boot-on-leather or glove-on-leather contact transient
    if (recipe.transient) {
      this.playTransient(ctx, bus, recipe.transient, now, attenuation);
    }

    // 3. Secondary snap (double palm catch or goalkeeper parry deflection)
    if (recipe.secondarySnap) {
      this.playTransient(
        ctx,
        bus,
        recipe.secondarySnap,
        now + recipe.secondarySnap.delay,
        attenuation
      );
    }

    // 4. Low-mid acoustic body / turf / air tail
    if (recipe.body && this.noiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const offset = Math.random() * Math.max(0.05, this.noiseBuffer.duration - recipe.body.duration - 0.05);

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(recipe.body.cutoffHz, now);
      filter.frequency.exponentialRampToValueAtTime(120, now + recipe.body.duration);

      const gain = ctx.createGain();
      const peak = recipe.body.gain * attenuation;
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(peak, now + 0.004);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + recipe.body.duration);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(bus);

      src.start(now, offset, recipe.body.duration + 0.02);
    }

    // 5. Hollow aluminum goalpost ring
    if (recipe.metallic) {
      recipe.metallic.freqs.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        osc.type = idx === 0 ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(freq, now);

        const gain = ctx.createGain();
        const partialAmp = (recipe.metallic!.gain / (idx + 1.15)) * attenuation;
        const partialDur = recipe.metallic!.duration / (1 + idx * 0.28);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(partialAmp, now + 0.002);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + partialDur);

        osc.connect(gain);
        gain.connect(bus);

        osc.start(now);
        osc.stop(now + partialDur + 0.02);
      });
    }
  }

  private playWhistle(
    ctx: AudioContext,
    kind: 'whistle-start' | 'whistle-foul' | 'whistle-end',
    attenuation: number
  ): void {
    const now = ctx.currentTime;
    const bursts =
      kind === 'whistle-end'
        ? [
            { offset: 0, dur: 0.17 },
            { offset: 0.24, dur: 0.17 },
            { offset: 0.49, dur: 0.42 },
          ]
        : kind === 'whistle-foul'
          ? [{ offset: 0, dur: 0.28 }]
          : [{ offset: 0, dur: 0.34 }];

    for (const b of bursts) {
      const t0 = now + b.offset;
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      osc1.type = 'sine';
      osc2.type = 'sine';
      osc1.frequency.setValueAtTime(2740, t0);
      osc2.frequency.setValueAtTime(2835, t0);

      // Pea-whistle trill LFO
      const lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.setValueAtTime(38, t0);
      const lfoGain = ctx.createGain();
      lfoGain.gain.setValueAtTime(48, t0);
      lfo.connect(lfoGain);
      lfoGain.connect(osc1.frequency);

      const gain = ctx.createGain();
      const peak = 0.085 * attenuation;
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.linearRampToValueAtTime(peak, t0 + 0.018);
      gain.gain.setValueAtTime(peak * 0.9, t0 + b.dur - 0.035);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + b.dur);

      osc1.connect(gain);
      osc2.connect(gain);
      gain.connect(this.compressor!);

      lfo.start(t0);
      osc1.start(t0);
      osc2.start(t0);
      lfo.stop(t0 + b.dur + 0.02);
      osc1.stop(t0 + b.dur + 0.02);
      osc2.stop(t0 + b.dur + 0.02);
    }
  }

  private playGoalCrowd(ctx: AudioContext, attenuation: number): void {
    if (!this.noiseBuffer) return;
    const now = ctx.currentTime;
    const dur = 1.9;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const f1 = ctx.createBiquadFilter();
    f1.type = 'bandpass';
    f1.frequency.setValueAtTime(420, now);
    f1.frequency.linearRampToValueAtTime(680, now + 0.45);
    f1.frequency.linearRampToValueAtTime(380, now + dur);
    f1.Q.setValueAtTime(0.85, now);

    const gain = ctx.createGain();
    const peak = 0.24 * attenuation;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peak, now + 0.22);
    gain.gain.setValueAtTime(peak * 0.85, now + 0.8);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    src.connect(f1);
    f1.connect(gain);
    gain.connect(this.compressor!);

    src.start(now, 0, dur);
  }

  dispose(): void {
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
      this.masterGain = null;
      this.compressor = null;
      this.noiseBuffer = null;
    }
  }
}

export const matchAudio = new MatchAudioEngine();
