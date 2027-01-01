import type { CoreTexture, RatingGrade, ShellMaterial } from '../types/game';

/**
 * Configuration options for AsmrAudioEngine (supports dependency injection for unit tests).
 */
export interface AsmrAudioOptions {
  /** Pre-created AudioContext (or mock AudioContext in tests). */
  context?: AudioContext;
  /** Custom factory for lazily creating an AudioContext. */
  createContext?: () => AudioContext | null;
  /** Monotonic clock in milliseconds (defaults to performance.now / Date.now). */
  nowMs?: () => number;
  /** Random number generator returning [0, 1) (defaults to Math.random). */
  random?: () => number;
  /** Initial master volume in [0, 1]. Defaults to 0.85. */
  initialVolume?: number;
  /** Initial mute state. Defaults to false. */
  initialMuted?: boolean;
  /** Minimum spacing in ms between snow-crunch granular clusters. Defaults to 45ms. */
  snowCrunchCooldownMs?: number;
}

type NoiseBufferKind = 'white' | 'pink' | 'crackle' | 'click';

interface MaterialAcousticProfile {
  /** Low-mid body snap center frequency in Hz (180–420Hz range for shatter). */
  bodySnapHz: number;
  /** Primary crack / shard bandpass range [minHz, maxHz]. */
  shardBandMinHz: number;
  shardBandMaxHz: number;
  shardQ: number;
  /** High brittle clink partial frequencies [lowHz, highHz]. */
  clinkFreqs: readonly [number, number];
  /** Micro-crack primary bandpass frequency. */
  microCrackHz: number;
  microCrackQ: number;
  /** Snow-crunch granular bandpass range [minHz, maxHz]. */
  snowBandMinHz: number;
  snowBandMaxHz: number;
  snowQ: number;
  /** Noise texture preference for shard bursts. */
  shardNoise: NoiseBufferKind;
}

interface NoiseBurstParams {
  kind: NoiseBufferKind;
  startTime: number;
  duration: number;
  peakGain: number;
  attack?: number;
  filterType?: BiquadFilterType;
  freqStart?: number;
  freqEnd?: number;
  q?: number;
  pan?: number;
}

interface ToneParams {
  type: OscillatorType;
  startTime: number;
  duration: number;
  peakGain: number;
  attack?: number;
  freqStart: number;
  freqEnd?: number;
  pan?: number;
  filterType?: BiquadFilterType;
  filterFreq?: number;
  filterQ?: number;
}

interface AudioBuffersCache {
  white: AudioBuffer;
  pink: AudioBuffer;
  crackle: AudioBuffer;
  click: AudioBuffer;
}

const EPS = 0.0001;
const DEFAULT_VOLUME = 0.94;
const DEFAULT_SNOW_COOLDOWN_MS = 45;

/** C-major pentatonic frequencies spanning C5 to E7 for joyful Fever combo pops. */
const FEVER_PENTATONIC_HZ: readonly number[] = [
  523.25, // C5
  587.33, // D5
  659.25, // E5
  783.99, // G5
  880.0, // A5
  1046.5, // C6
  1174.66, // D6
  1318.51, // E6
  1567.98, // G6
  1760.0, // A6
  2093.0, // C7
  2349.32, // D7
  2637.02, // E7
];

const MATERIAL_PROFILES: Record<ShellMaterial, MaterialAcousticProfile> = {
  wax: {
    bodySnapHz: 270,
    shardBandMinHz: 1850,
    shardBandMaxHz: 5100,
    shardQ: 2.3,
    clinkFreqs: [2150, 3450],
    microCrackHz: 3200,
    microCrackQ: 3.1,
    snowBandMinHz: 2600,
    snowBandMaxHz: 5400,
    snowQ: 2.8,
    shardNoise: 'crackle',
  },
  sugar: {
    bodySnapHz: 360,
    shardBandMinHz: 3200,
    shardBandMaxHz: 8400,
    shardQ: 3.2,
    clinkFreqs: [3150, 5200],
    microCrackHz: 5100,
    microCrackQ: 4.0,
    snowBandMinHz: 3800,
    snowBandMaxHz: 7600,
    snowQ: 3.4,
    shardNoise: 'white',
  },
  pastry: {
    bodySnapHz: 210,
    shardBandMinHz: 1300,
    shardBandMaxHz: 4300,
    shardQ: 1.5,
    clinkFreqs: [1650, 2600],
    microCrackHz: 2450,
    microCrackQ: 2.0,
    snowBandMinHz: 1900,
    snowBandMaxHz: 4200,
    snowQ: 2.0,
    shardNoise: 'pink',
  },
  ice: {
    bodySnapHz: 395,
    shardBandMinHz: 3600,
    shardBandMaxHz: 9200,
    shardQ: 3.6,
    clinkFreqs: [4100, 6600],
    microCrackHz: 5800,
    microCrackQ: 4.5,
    snowBandMinHz: 4100,
    snowBandMaxHz: 8200,
    snowQ: 3.8,
    shardNoise: 'crackle',
  },
  chocolate: {
    bodySnapHz: 295,
    shardBandMinHz: 1450,
    shardBandMaxHz: 4100,
    shardQ: 2.4,
    clinkFreqs: [1750, 2850],
    microCrackHz: 2700,
    microCrackQ: 2.9,
    snowBandMinHz: 2200,
    snowBandMaxHz: 4500,
    snowQ: 2.6,
    shardNoise: 'crackle',
  },
  ceramic: {
    bodySnapHz: 340,
    shardBandMinHz: 2500,
    shardBandMaxHz: 7400,
    shardQ: 3.4,
    clinkFreqs: [2450, 4250],
    microCrackHz: 4500,
    microCrackQ: 3.8,
    snowBandMinHz: 3300,
    snowBandMaxHz: 6800,
    snowQ: 3.2,
    shardNoise: 'white',
  },
};

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, value));
}

function clamp01(value: number): number {
  return clamp(value, 0, 1);
}

function defaultNowMs(): number {
  if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
    return performance.now();
  }
  return Date.now();
}

function isIosWebKit(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  if (/iPad|iPhone|iPod/i.test(ua)) return true;
  const platform = navigator.platform || '';
  const maxTouchPoints = typeof navigator.maxTouchPoints === 'number' ? navigator.maxTouchPoints : 0;
  return platform === 'MacIntel' && maxTouchPoints > 1;
}

let cachedSilentWavDataUri: string | null = null;

/**
 * Generates a valid 0.1s 22050Hz 16-bit mono PCM silent WAV data URI for waking
 * iOS WKWebView's AVAudioSession playback route when navigator.audioSession is unavailable.
 */
function getSilentWavDataUri(): string | null {
  if (cachedSilentWavDataUri) return cachedSilentWavDataUri;
  if (typeof btoa !== 'function') return null;

  const sampleRate = 22050;
  const numSamples = 2205;
  const numChannels = 1;
  const bitsPerSample = 16;
  const blockAlign = numChannels * (bitsPerSample / 8);
  const byteRate = sampleRate * blockAlign;
  const dataSize = numSamples * blockAlign;
  const buffer = new Uint8Array(44 + dataSize);
  const view = new DataView(buffer.buffer);

  // "RIFF"
  view.setUint32(0, 0x52494646, false);
  view.setUint32(4, 36 + dataSize, true);
  // "WAVE"
  view.setUint32(8, 0x57415645, false);
  // "fmt "
  view.setUint32(12, 0x666d7420, false);
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitsPerSample, true);
  // "data"
  view.setUint32(36, 0x64617461, false);
  view.setUint32(40, dataSize, true);

  let binary = '';
  const chunkSize = 0x1000;
  for (let i = 0; i < buffer.length; i += chunkSize) {
    const slice = buffer.subarray(i, Math.min(buffer.length, i + chunkSize));
    binary += String.fromCharCode(...slice);
  }
  cachedSilentWavDataUri = `data:audio/wav;base64,${btoa(binary)}`;
  return cachedSilentWavDataUri;
}

function createDefaultBrowserContext(): AudioContext | null {
  if (typeof globalThis === 'undefined') return null;
  const g = globalThis as unknown as {
    AudioContext?: new () => AudioContext;
    webkitAudioContext?: new () => AudioContext;
  };
  const Ctor = g.AudioContext ?? g.webkitAudioContext;
  if (typeof Ctor !== 'function') return null;
  try {
    return new Ctor();
  } catch {
    return null;
  }
}

/**
 * 100% Procedural Web Audio ASMR Engine for 《爽捏之！多巴胺脆皮盲盒》.
 * Synthesizes tactile shell knocks, hairline micro-cracks, piece-by-piece partial cracks,
 * staggered stereo shatters, gooey core bursts, rate-limited snow-crunch kneading, and twist
 * sound effects with zero external audio assets and robust iOS/Android mobile browser unlock.
 */
export class AsmrAudioEngine {
  private ctx: AudioContext | null = null;
  private initialized = false;
  private disposed = false;
  private contextKicked = false;
  private pageHidden = false;
  private iosSilentAudio: HTMLAudioElement | null = null;

  private inputBus: GainNode | null = null;
  private masterGain: GainNode | null = null;
  private buffers: AudioBuffersCache | null = null;

  private muted: boolean;
  private volume: number;
  private lastSnowCrunchMs = -Infinity;

  private readonly externalContext: AudioContext | null;
  private readonly createContextFn: () => AudioContext | null;
  private readonly nowMs: () => number;
  private readonly random: () => number;
  private readonly snowCrunchCooldownMs: number;

  constructor(options: AsmrAudioOptions = {}) {
    this.externalContext = options.context ?? null;
    this.createContextFn = options.createContext ?? createDefaultBrowserContext;
    this.nowMs = options.nowMs ?? defaultNowMs;
    this.random = options.random ?? Math.random;
    this.volume = clamp01(options.initialVolume ?? DEFAULT_VOLUME);
    this.muted = Boolean(options.initialMuted ?? false);
    this.snowCrunchCooldownMs = Math.max(
      15,
      options.snowCrunchCooldownMs ?? DEFAULT_SNOW_COOLDOWN_MS,
    );
  }

  /**
   * Lazily creates the AudioContext + master studio bus and resumes suspended/interrupted contexts
   * after a user gesture. Sets iOS Safari's 'playback' AudioSession (to bypass the physical silent
   * switch), runs a synchronous 1-sample silent-buffer wake-up, and starts the iOS WKWebView
   * fallback silent <audio> route when navigator.audioSession is unavailable.
   */
  public unlock(): boolean {
    if (this.disposed) return false;

    // Declare 'playback' audio session BEFORE creating/resuming AudioContext (iOS 16.4+/17+ Safari)
    if (!this.muted) {
      this.ensurePlaybackAudioSession();
    }

    const ctx = this.ensureReady();
    if (!ctx) {
      this.syncIosSilentChannel(true);
      return false;
    }

    const state = ctx.state as string;
    if (state !== 'running' && state !== 'closed') {
      this.kickAudioContext(ctx);
      if (typeof ctx.resume === 'function') {
        try {
          const res = ctx.resume();
          if (res && typeof (res as Promise<void>).catch === 'function') {
            (res as Promise<void>).catch(() => {
              // Ignore autoplay rejection until next user gesture.
            });
          }
        } catch {
          // Ignore synchronous resume errors.
        }
      }
    } else if (state === 'running' && !this.contextKicked) {
      this.kickAudioContext(ctx);
    }

    // Wake iOS WKWebView playback audio route for browsers without navigator.audioSession
    this.syncIosSilentChannel(true);
    return true;
  }

  /**
   * Handles mobile browser tab-switch / lock-screen visibility transitions cleanly.
   */
  public handleVisibilityChange(hidden: boolean): void {
    if (this.disposed) return;
    this.pageHidden = Boolean(hidden);

    if (this.pageHidden) {
      this.pauseIosSilentChannel();
      return;
    }

    if (!this.muted) {
      this.ensurePlaybackAudioSession();
      if (this.ctx) {
        const state = this.ctx.state as string;
        if (state !== 'running' && state !== 'closed' && typeof this.ctx.resume === 'function') {
          try {
            const res = this.ctx.resume();
            if (res && typeof (res as Promise<void>).catch === 'function') {
              (res as Promise<void>).catch(() => {});
            }
          } catch {
            // Safe ignore.
          }
        }
      }
      this.syncIosSilentChannel(false);
    }
  }

  /**
   * Returns true if Web Audio is available (or injected) in this environment.
   */
  public isSupported(): boolean {
    if (this.disposed) return false;
    if (this.ctx || this.externalContext) return true;
    if (this.createContextFn !== createDefaultBrowserContext) return true;
    if (typeof globalThis === 'undefined') return false;
    const g = globalThis as unknown as {
      AudioContext?: unknown;
      webkitAudioContext?: unknown;
    };
    return typeof g.AudioContext === 'function' || typeof g.webkitAudioContext === 'function';
  }

  public setMuted(muted: boolean): void {
    this.muted = Boolean(muted);
    this.syncMasterGain();
    if (this.muted) {
      this.pauseIosSilentChannel();
    } else if (!this.pageHidden) {
      this.ensurePlaybackAudioSession();
      this.syncIosSilentChannel(true);
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setVolume(v: number): void {
    this.volume = clamp01(v);
    this.syncMasterGain();
  }

  public getVolume(): number {
    return this.volume;
  }

  /**
   * Resets internal state and closes the underlying AudioContext if owned.
   */
  public dispose(): void {
    this.disposed = true;
    this.teardownIosSilentAudio();
    if (this.ctx && !this.externalContext && typeof this.ctx.close === 'function') {
      try {
        const res = this.ctx.close();
        if (res && typeof (res as Promise<void>).catch === 'function') {
          (res as Promise<void>).catch(() => {});
        }
      } catch {
        // Ignore close errors.
      }
    }
    this.ctx = null;
    this.inputBus = null;
    this.masterGain = null;
    this.buffers = null;
    this.initialized = false;
    this.contextKicked = false;
  }

  // ---------------------------------------------------------------------------
  // 1. Material-Specific Knock
  // ---------------------------------------------------------------------------

  public playKnock(
    material: ShellMaterial,
    primeLevel: number,
    isSurpriseHint = false,
  ): void {
    const ctx = this.preparePlayback();
    if (!ctx) return;

    const now = ctx.currentTime;
    const prime = clamp(primeLevel, 0, 5);
    const pitchLift = (1 + Math.min(prime, 4) * 0.045) * this.jitter(0.03);
    const pan = this.randRange(-0.14, 0.14);

    switch (material) {
      case 'wax': {
        // Crisp resonant hollow beeswax tap (1100Hz -> 650Hz) + soft fingernail click
        this.scheduleTone(ctx, {
          type: 'sine',
          startTime: now,
          duration: 0.048,
          attack: 0.0015,
          peakGain: 0.34,
          freqStart: 1100 * pitchLift,
          freqEnd: 650 * pitchLift,
          pan,
        });
        this.scheduleTone(ctx, {
          type: 'triangle',
          startTime: now,
          duration: 0.034,
          attack: 0.001,
          peakGain: 0.14,
          freqStart: 540 * pitchLift,
          freqEnd: 350 * pitchLift,
          pan,
        });
        this.scheduleNoiseBurst(ctx, {
          kind: 'click',
          startTime: now,
          duration: 0.012,
          attack: 0.0008,
          peakGain: 0.24,
          filterType: 'bandpass',
          freqStart: 4300 * pitchLift,
          q: 2.4,
          pan,
        });
        break;
      }

      case 'sugar': {
        // Crystalline glass-candy tink (2800Hz + 4200Hz short bell transient)
        this.scheduleTone(ctx, {
          type: 'sine',
          startTime: now,
          duration: 0.072,
          attack: 0.001,
          peakGain: 0.24,
          freqStart: 2800 * pitchLift,
          freqEnd: 2740 * pitchLift,
          pan,
        });
        this.scheduleTone(ctx, {
          type: 'sine',
          startTime: now + 0.001,
          duration: 0.055,
          attack: 0.001,
          peakGain: 0.17,
          freqStart: 4200 * pitchLift,
          freqEnd: 4120 * pitchLift,
          pan: clamp(pan + 0.08, -1, 1),
        });
        this.scheduleTone(ctx, {
          type: 'sine',
          startTime: now,
          duration: 0.028,
          attack: 0.0008,
          peakGain: 0.08,
          freqStart: 6400 * pitchLift,
          pan,
        });
        this.scheduleNoiseBurst(ctx, {
          kind: 'click',
          startTime: now,
          duration: 0.008,
          attack: 0.0005,
          peakGain: 0.2,
          filterType: 'highpass',
          freqStart: 5200,
          q: 1.1,
          pan,
        });
        break;
      }

      case 'pastry': {
        // Airy flaky thump + dry surface rustle
        this.scheduleTone(ctx, {
          type: 'sine',
          startTime: now,
          duration: 0.052,
          attack: 0.002,
          peakGain: 0.26,
          freqStart: 265 * pitchLift,
          freqEnd: 150 * pitchLift,
          pan,
        });
        this.scheduleNoiseBurst(ctx, {
          kind: 'pink',
          startTime: now,
          duration: 0.028,
          attack: 0.002,
          peakGain: 0.24,
          filterType: 'bandpass',
          freqStart: 2300 * pitchLift,
          freqEnd: 1800 * pitchLift,
          q: 1.3,
          pan,
        });
        this.scheduleNoiseBurst(ctx, {
          kind: 'crackle',
          startTime: now + 0.008,
          duration: 0.036,
          attack: 0.002,
          peakGain: 0.19,
          filterType: 'bandpass',
          freqStart: 4600 * pitchLift,
          q: 1.8,
          pan: clamp(pan - 0.08, -1, 1),
        });
        break;
      }

      case 'ice': {
        // Sharp cold click + high frosty shimmer
        this.scheduleTone(ctx, {
          type: 'triangle',
          startTime: now,
          duration: 0.022,
          attack: 0.0008,
          peakGain: 0.22,
          freqStart: 3250 * pitchLift,
          freqEnd: 1950 * pitchLift,
          pan,
        });
        this.scheduleTone(ctx, {
          type: 'sine',
          startTime: now + 0.002,
          duration: 0.075,
          attack: 0.001,
          peakGain: 0.13,
          freqStart: 5250 * pitchLift,
          freqEnd: 5150 * pitchLift,
          pan: clamp(pan + 0.12, -1, 1),
        });
        this.scheduleNoiseBurst(ctx, {
          kind: 'white',
          startTime: now + 0.003,
          duration: 0.042,
          attack: 0.0015,
          peakGain: 0.18,
          filterType: 'bandpass',
          freqStart: 7800,
          freqEnd: 6200,
          q: 3.4,
          pan,
        });
        break;
      }

      case 'chocolate': {
        // Dense crisp snap-tap (850Hz)
        this.scheduleTone(ctx, {
          type: 'triangle',
          startTime: now,
          duration: 0.034,
          attack: 0.001,
          peakGain: 0.34,
          freqStart: 850 * pitchLift,
          freqEnd: 510 * pitchLift,
          pan,
        });
        this.scheduleNoiseBurst(ctx, {
          kind: 'click',
          startTime: now,
          duration: 0.015,
          attack: 0.0008,
          peakGain: 0.26,
          filterType: 'bandpass',
          freqStart: 1900 * pitchLift,
          q: 2.6,
          pan,
        });
        this.scheduleNoiseBurst(ctx, {
          kind: 'white',
          startTime: now + 0.002,
          duration: 0.012,
          attack: 0.0008,
          peakGain: 0.13,
          filterType: 'bandpass',
          freqStart: 3700 * pitchLift,
          q: 2.2,
          pan,
        });
        break;
      }

      case 'ceramic': {
        // Porcelain hollow clink (1950Hz + 3400Hz)
        this.scheduleTone(ctx, {
          type: 'sine',
          startTime: now,
          duration: 0.1,
          attack: 0.001,
          peakGain: 0.26,
          freqStart: 1950 * pitchLift,
          freqEnd: 1930 * pitchLift,
          pan,
        });
        this.scheduleTone(ctx, {
          type: 'sine',
          startTime: now,
          duration: 0.078,
          attack: 0.001,
          peakGain: 0.19,
          freqStart: 3400 * pitchLift,
          freqEnd: 3360 * pitchLift,
          pan: clamp(pan - 0.1, -1, 1),
        });
        this.scheduleTone(ctx, {
          type: 'sine',
          startTime: now,
          duration: 0.04,
          attack: 0.001,
          peakGain: 0.1,
          freqStart: 980 * pitchLift,
          freqEnd: 940 * pitchLift,
          pan,
        });
        this.scheduleNoiseBurst(ctx, {
          kind: 'click',
          startTime: now,
          duration: 0.008,
          attack: 0.0005,
          peakGain: 0.18,
          filterType: 'highpass',
          freqStart: 4800,
          q: 1.0,
          pan,
        });
        break;
      }
    }

    if (isSurpriseHint) {
      // Subtle playful shimmering/squeak overtone hinting at a hidden surprise inside
      const hintStart = now + 0.02;
      this.scheduleTone(ctx, {
        type: 'sine',
        startTime: hintStart,
        duration: 0.095,
        attack: 0.004,
        peakGain: 0.09,
        freqStart: 3120 * pitchLift,
        freqEnd: 3340 * pitchLift,
        pan: clamp(pan + 0.22, -1, 1),
      });
      this.scheduleTone(ctx, {
        type: 'triangle',
        startTime: hintStart + 0.012,
        duration: 0.055,
        attack: 0.005,
        peakGain: 0.075,
        freqStart: 1480,
        freqEnd: 2040,
        pan: clamp(pan - 0.22, -1, 1),
        filterType: 'bandpass',
        filterFreq: 2100,
        filterQ: 3.5,
      });
    }
  }

  // ---------------------------------------------------------------------------
  // 2. Progressive Micro-Crack Tension
  // ---------------------------------------------------------------------------

  public playMicroCrack(material: ShellMaterial, pressure01: number): void {
    const ctx = this.preparePlayback();
    if (!ctx) return;

    const p = clamp01(pressure01);
    const profile = MATERIAL_PROFILES[material];
    const now = ctx.currentTime;

    // Pitch climbs steadily as thumb pressure nears shatter threshold
    const pitchScale = 0.88 + p * 0.44;
    const gainScale = 0.38 + p * 0.62;
    const spikeCount = p > 0.78 ? 3 : p > 0.42 ? 2 : 1;

    for (let i = 0; i < spikeCount; i++) {
      const offset = i * this.randRange(0.008, 0.017);
      const t = now + offset;
      // 15–35ms filtered fracture spike
      const dur = this.randRange(0.015, 0.035);
      const pan = this.randRange(-0.38, 0.38);
      const freq = profile.microCrackHz * pitchScale * this.jitter(0.12);

      this.scheduleNoiseBurst(ctx, {
        kind: i === 0 ? 'crackle' : 'white',
        startTime: t,
        duration: dur,
        attack: 0.0012,
        peakGain: 0.24 * gainScale * (1 - i * 0.14),
        filterType: 'bandpass',
        freqStart: freq,
        freqEnd: freq * 0.78,
        q: profile.microCrackQ,
        pan,
      });

      // Tiny crisp hairline click transient
      this.scheduleTone(ctx, {
        type: 'triangle',
        startTime: t,
        duration: 0.012,
        attack: 0.0007,
        peakGain: 0.14 * gainScale,
        freqStart: profile.clinkFreqs[0] * pitchScale * this.jitter(0.08),
        freqEnd: profile.clinkFreqs[0] * pitchScale * 0.62,
        pan,
      });
    }
  }

  // ---------------------------------------------------------------------------
  // 2b. Piece-by-Piece Partial Shell Flake ("咔嚓！碎掉一块")
  // ---------------------------------------------------------------------------

  public playPartialCrack(
    material: ShellMaterial,
    progress01: number,
    layerDepth = 0,
  ): void {
    const ctx = this.preparePlayback();
    if (!ctx) return;

    const p = clamp01(progress01);
    const depth = clamp(layerDepth, 0, 8);
    const layerPitchMult = Math.pow(2, (depth * 2.0) / 12);
    const pitchLift = (0.94 + p * 0.24) * layerPitchMult;
    const profile = MATERIAL_PROFILES[material];
    const now = ctx.currentTime;
    const energy = 0.72 + p * 0.28;

    // Punchy thumb-crunch hollow body snap
    const snapHz = clamp(profile.bodySnapHz * 1.12 * pitchLift * this.jitter(0.06), 190, 620);
    this.scheduleTone(ctx, {
      type: 'triangle',
      startTime: now,
      duration: 0.044,
      attack: 0.0012,
      peakGain: 0.34 * energy,
      freqStart: snapHz,
      freqEnd: Math.max(105, snapHz * 0.45),
      pan: this.randRange(-0.18, 0.18),
    });

    // Sharp brittle fracture impulse
    this.scheduleNoiseBurst(ctx, {
      kind: 'click',
      startTime: now,
      duration: 0.014,
      attack: 0.0007,
      peakGain: 0.34 * energy,
      filterType: 'bandpass',
      freqStart: clamp(profile.microCrackHz * 0.95 * pitchLift, 700, 12000),
      q: 1.8,
      pan: this.randRange(-0.22, 0.22),
    });

    // 4–6 staggered stereo flake bursts simulating 2–3 Voronoi shell plates snapping off
    const flakeCount = 4 + Math.round(p * 2);
    for (let i = 0; i < flakeCount; i++) {
      const stagger = (i * 0.0065 + this.randRange(0, 0.0045));
      const t = now + stagger;
      const bandFreq =
        this.randRange(profile.shardBandMinHz, profile.shardBandMaxHz) * pitchLift;
      this.scheduleNoiseBurst(ctx, {
        kind: i % 2 === 0 ? profile.shardNoise : 'white',
        startTime: t,
        duration: this.randRange(0.015, 0.032),
        attack: 0.0009,
        peakGain: 0.24 * energy * (1 - i * 0.1),
        filterType: 'bandpass',
        freqStart: bandFreq,
        freqEnd: bandFreq * 0.78,
        q: profile.shardQ,
        pan: this.randRange(-0.72, 0.72),
      });
    }

    // 2 brittle falling-shard clinks
    const [clinkLo, clinkHi] = profile.clinkFreqs;
    for (let i = 0; i < 2; i++) {
      const freq = this.randRange(clinkLo, clinkHi) * pitchLift;
      this.scheduleTone(ctx, {
        type: 'sine',
        startTime: now + 0.012 + i * 0.013,
        duration: 0.034,
        attack: 0.0008,
        peakGain: (material === 'pastry' ? 0.06 : 0.11) * energy,
        freqStart: freq,
        freqEnd: freq * 0.94,
        pan: this.randRange(-0.65, 0.65),
      });
    }
  }

  // ---------------------------------------------------------------------------
  // 3. Multi-Shard Staggered Shatter Chorus ("嘎嘣咔嚓" Climax)
  // ---------------------------------------------------------------------------

  public playShatter(
    material: ShellMaterial,
    intensity01: number,
    layerDepth = 0,
  ): void {
    const ctx = this.preparePlayback();
    if (!ctx) return;

    const intensity = clamp01(intensity01);
    const depth = clamp(layerDepth, 0, 8);
    // Pleasant musical upward pitch progression for multi-layer macarons / matryoshka
    const layerPitchMult = Math.pow(2, (depth * 2.2) / 12);
    const profile = MATERIAL_PROFILES[material];
    const now = ctx.currentTime;
    const energy = 0.55 + intensity * 0.45;

    // Layer A: Low-mid structural body snap (180–420Hz) for tactile chest-punch
    const bodyStartHz = clamp(profile.bodySnapHz * layerPitchMult * this.jitter(0.05), 180, 560);
    this.scheduleTone(ctx, {
      type: 'triangle',
      startTime: now,
      duration: 0.062,
      attack: 0.0015,
      peakGain: 0.42 * energy,
      freqStart: bodyStartHz,
      freqEnd: Math.max(95, bodyStartHz * 0.42),
      pan: this.randRange(-0.1, 0.1),
    });

    // Crisp central snap attack click
    this.scheduleNoiseBurst(ctx, {
      kind: 'click',
      startTime: now,
      duration: 0.016,
      attack: 0.0008,
      peakGain: 0.36 * energy,
      filterType: 'bandpass',
      freqStart: clamp(profile.microCrackHz * 0.85 * layerPitchMult, 600, 12000),
      q: 1.6,
      pan: 0,
    });

    // Layer B: 10–18 staggered micro-bursts across 0–55ms with randomized stereo pan
    const shardCount = Math.round(10 + intensity * 8);
    for (let i = 0; i < shardCount; i++) {
      const progress = i / Math.max(1, shardCount - 1);
      // Front-loaded cluster across 0..55ms for realistic explosive brittle crunch
      const staggerMs = (Math.pow(progress, 1.35) * 52 + this.randRange(0, 3)) * 0.001;
      const t = now + Math.min(0.055, staggerMs);
      const dur = this.randRange(0.014, 0.036);
      const pan = this.randRange(-0.88, 0.88);
      const bandFreq =
        this.randRange(profile.shardBandMinHz, profile.shardBandMaxHz) * layerPitchMult;
      const decayFactor = 1 - progress * 0.42;

      this.scheduleNoiseBurst(ctx, {
        kind: i % 3 === 0 ? 'white' : profile.shardNoise,
        startTime: t,
        duration: dur,
        attack: 0.001,
        peakGain: 0.22 * energy * decayFactor * this.randRange(0.75, 1.15),
        filterType: 'bandpass',
        freqStart: bandFreq,
        freqEnd: bandFreq * this.randRange(0.72, 0.92),
        q: profile.shardQ * this.randRange(0.8, 1.25),
        pan,
      });
    }

    // Layer C: High brittle shard clinks tumbling onto the studio marble mat
    const clinkCount = 4 + Math.round(intensity * 3);
    const [clinkLo, clinkHi] = profile.clinkFreqs;
    for (let i = 0; i < clinkCount; i++) {
      const t = now + 0.01 + i * this.randRange(0.01, 0.016);
      const freq = this.randRange(clinkLo, clinkHi) * layerPitchMult;
      const pan = this.randRange(-0.82, 0.82);
      const clinkGain =
        material === 'sugar' || material === 'ice' || material === 'ceramic'
          ? 0.13
          : material === 'pastry'
            ? 0.055
            : 0.095;

      this.scheduleTone(ctx, {
        type: 'sine',
        startTime: t,
        duration: this.randRange(0.028, 0.058),
        attack: 0.0009,
        peakGain: clinkGain * energy * (1 - i / (clinkCount + 2)),
        freqStart: freq,
        freqEnd: freq * 0.96,
        pan,
      });
    }
  }

  // ---------------------------------------------------------------------------
  // 4. Gooey Core Burst
  // ---------------------------------------------------------------------------

  public playCoreBurst(texture: CoreTexture): void {
    const ctx = this.preparePlayback();
    if (!ctx) return;

    const now = ctx.currentTime;

    switch (texture) {
      case 'jam': {
        // Wet luscious splat + descending bubble gloops
        this.scheduleNoiseBurst(ctx, {
          kind: 'pink',
          startTime: now,
          duration: 0.13,
          attack: 0.006,
          peakGain: 0.28,
          filterType: 'bandpass',
          freqStart: 1650,
          freqEnd: 410,
          q: 2.2,
          pan: 0,
        });
        const gloops: ReadonlyArray<[number, number, number, number]> = [
          [0.015, 520, 210, -0.25],
          [0.055, 670, 290, 0.28],
          [0.098, 420, 185, -0.1],
        ];
        for (const [offset, fStart, fEnd, pan] of gloops) {
          this.scheduleTone(ctx, {
            type: 'sine',
            startTime: now + offset,
            duration: 0.068,
            attack: 0.004,
            peakGain: 0.22,
            freqStart: fStart * this.jitter(0.06),
            freqEnd: fEnd * this.jitter(0.06),
            pan,
          });
        }
        break;
      }

      case 'jelly': {
        // Bouncy pitch-wobble boing using lightweight FM vibrato
        const osc = ctx.createOscillator();
        const lfo = ctx.createOscillator();
        const lfoGain = ctx.createGain();
        const env = ctx.createGain();
        const dest = this.createPannerOrTarget(ctx, this.randRange(-0.12, 0.12), now);

        osc.type = 'sine';
        lfo.type = 'sine';
        this.setParam(osc.frequency, 220, now);
        this.expRamp(osc.frequency, 390, now + 0.075);
        this.expRamp(osc.frequency, 275, now + 0.26);

        this.setParam(lfo.frequency, 15, now);
        this.setParam(lfoGain.gain, 58, now);
        this.expRamp(lfoGain.gain, 8, now + 0.26);

        this.setParam(env.gain, EPS, now);
        this.linRamp(env.gain, 0.32, now + 0.012);
        this.expRamp(env.gain, EPS, now + 0.28);

        lfo.connect(lfoGain);
        lfoGain.connect(osc.frequency);
        osc.connect(env);
        env.connect(dest);

        osc.start(now);
        lfo.start(now);
        osc.stop(now + 0.29);
        lfo.stop(now + 0.29);

        // Soft glossy squish transient underneath
        this.scheduleNoiseBurst(ctx, {
          kind: 'pink',
          startTime: now,
          duration: 0.055,
          attack: 0.004,
          peakGain: 0.14,
          filterType: 'bandpass',
          freqStart: 1200,
          freqEnd: 700,
          q: 1.5,
        });
        break;
      }

      case 'cream': {
        // Airy soft whipped-cream puff + silky squish
        this.scheduleNoiseBurst(ctx, {
          kind: 'pink',
          startTime: now,
          duration: 0.19,
          attack: 0.018,
          peakGain: 0.26,
          filterType: 'bandpass',
          freqStart: 850,
          freqEnd: 2100,
          q: 0.9,
          pan: -0.08,
        });
        this.scheduleNoiseBurst(ctx, {
          kind: 'white',
          startTime: now + 0.03,
          duration: 0.15,
          attack: 0.02,
          peakGain: 0.1,
          filterType: 'lowpass',
          freqStart: 2400,
          freqEnd: 800,
          q: 0.7,
          pan: 0.08,
        });
        this.scheduleTone(ctx, {
          type: 'sine',
          startTime: now,
          duration: 0.11,
          attack: 0.01,
          peakGain: 0.16,
          freqStart: 200,
          freqEnd: 118,
        });
        break;
      }

      case 'pearls': {
        // Cascading pop-pop-pop boba plinks
        const bobaScale = [410, 490, 560, 660, 760, 880];
        for (let i = 0; i < bobaScale.length; i++) {
          const t = now + i * 0.028 + this.randRange(0, 0.006);
          const base = bobaScale[i] * this.jitter(0.05);
          const pan = (i % 2 === 0 ? -1 : 1) * this.randRange(0.18, 0.68);
          this.scheduleTone(ctx, {
            type: 'sine',
            startTime: t,
            duration: 0.036,
            attack: 0.002,
            peakGain: 0.21 * (1 - i * 0.06),
            freqStart: base,
            freqEnd: base * 1.95,
            pan,
          });
          this.scheduleNoiseBurst(ctx, {
            kind: 'click',
            startTime: t,
            duration: 0.008,
            attack: 0.0008,
            peakGain: 0.08,
            filterType: 'bandpass',
            freqStart: 2800,
            q: 2.0,
            pan,
          });
        }
        break;
      }

      case 'foam': {
        // Fluffy crackly cloud squeeze
        this.scheduleNoiseBurst(ctx, {
          kind: 'pink',
          startTime: now,
          duration: 0.2,
          attack: 0.016,
          peakGain: 0.22,
          filterType: 'bandpass',
          freqStart: 1400,
          freqEnd: 2700,
          q: 1.2,
        });
        for (let i = 0; i < 7; i++) {
          const t = now + i * 0.024 + this.randRange(0, 0.01);
          this.scheduleNoiseBurst(ctx, {
            kind: 'crackle',
            startTime: t,
            duration: this.randRange(0.014, 0.026),
            attack: 0.001,
            peakGain: this.randRange(0.12, 0.2),
            filterType: 'bandpass',
            freqStart: this.randRange(4200, 7400),
            q: 2.6,
            pan: this.randRange(-0.65, 0.65),
          });
        }
        break;
      }

      case 'confetti': {
        // Sparkly celebratory party-popper chime-pop
        this.scheduleTone(ctx, {
          type: 'sine',
          startTime: now,
          duration: 0.055,
          attack: 0.0015,
          peakGain: 0.28,
          freqStart: 260,
          freqEnd: 110,
        });
        this.scheduleNoiseBurst(ctx, {
          kind: 'white',
          startTime: now,
          duration: 0.05,
          attack: 0.001,
          peakGain: 0.24,
          filterType: 'bandpass',
          freqStart: 3600,
          freqEnd: 6500,
          q: 1.3,
        });
        const chimes = [1046.5, 1174.66, 1318.51, 1567.98, 2093.0];
        for (let i = 0; i < chimes.length; i++) {
          const t = now + 0.015 + i * 0.034;
          const pan = -0.6 + (i / (chimes.length - 1)) * 1.2;
          this.scheduleTone(ctx, {
            type: 'sine',
            startTime: t,
            duration: 0.17,
            attack: 0.002,
            peakGain: 0.13,
            freqStart: chimes[i],
            pan,
          });
        }
        break;
      }
    }
  }

  // ---------------------------------------------------------------------------
  // 5. Snow-Crunch Kneading ("踩雪声" — Rate-Limited Granular Clusters)
  // ---------------------------------------------------------------------------

  public playSnowCrunch(intensity01: number, material: ShellMaterial): void {
    if (this.muted || this.disposed) return;

    const nowMs = this.nowMs();
    if (nowMs - this.lastSnowCrunchMs < this.snowCrunchCooldownMs) {
      return;
    }

    const ctx = this.preparePlayback();
    if (!ctx) return;

    this.lastSnowCrunchMs = nowMs;

    const intensity = clamp(intensity01, 0.15, 1);
    const profile = MATERIAL_PROFILES[material];
    const now = ctx.currentTime;

    // Granular cluster of 2–5 short (18–40ms) high-bandpass noise grains
    const grainCount = clamp(Math.round(2 + intensity * 3), 2, 5);
    for (let i = 0; i < grainCount; i++) {
      const t = now + i * this.randRange(0.006, 0.012);
      const dur = this.randRange(0.018, 0.04);
      const freq = this.randRange(profile.snowBandMinHz, profile.snowBandMaxHz);
      const pan = this.randRange(-0.7, 0.7);

      this.scheduleNoiseBurst(ctx, {
        kind: i % 2 === 0 ? 'crackle' : 'white',
        startTime: t,
        duration: dur,
        attack: 0.002,
        peakGain: (0.14 + intensity * 0.12) * this.randRange(0.7, 1.15),
        filterType: 'bandpass',
        freqStart: freq,
        freqEnd: freq * this.randRange(0.82, 1.12),
        q: profile.snowQ * this.randRange(0.85, 1.3),
        pan,
      });
    }

    // Tiny wax/candy shard micro-click embedded in the snow cluster
    const clickCount = intensity > 0.65 ? 2 : 1;
    for (let i = 0; i < clickCount; i++) {
      const t = now + this.randRange(0.003, 0.026);
      this.scheduleNoiseBurst(ctx, {
        kind: 'click',
        startTime: t,
        duration: 0.01,
        attack: 0.0007,
        peakGain: 0.14 * intensity,
        filterType: 'bandpass',
        freqStart: this.randRange(3800, 6600),
        q: 2.8,
        pan: this.randRange(-0.6, 0.6),
      });
    }

    // Occasional soft squishy bubble pop inside the kneaded paste
    if (this.random() < 0.28 + intensity * 0.22) {
      const popTime = now + this.randRange(0.01, 0.032);
      const baseHz = this.randRange(480, 740);
      this.scheduleTone(ctx, {
        type: 'sine',
        startTime: popTime,
        duration: 0.026,
        attack: 0.002,
        peakGain: 0.11 * intensity,
        freqStart: baseHz,
        freqEnd: baseHz * 1.85,
        pan: this.randRange(-0.45, 0.45),
      });
    }
  }

  // ---------------------------------------------------------------------------
  // 6. Special Twist & UI ASMR Sounds
  // ---------------------------------------------------------------------------

  public playBubblePop(pitchBoost = 0): void {
    const ctx = this.preparePlayback();
    if (!ctx) return;

    const now = ctx.currentTime;
    const mult = clamp(1 + clamp(pitchBoost, -0.5, 8) * 0.14, 0.65, 2.3) * this.jitter(0.04);
    const pan = this.randRange(-0.45, 0.45);

    this.scheduleTone(ctx, {
      type: 'sine',
      startTime: now,
      duration: 0.032,
      attack: 0.0015,
      peakGain: 0.28,
      freqStart: 440 * mult,
      freqEnd: 1320 * mult,
      pan,
    });
    this.scheduleTone(ctx, {
      type: 'sine',
      startTime: now + 0.006,
      duration: 0.024,
      attack: 0.001,
      peakGain: 0.1,
      freqStart: 2100 * mult,
      freqEnd: 2450 * mult,
      pan,
    });
    this.scheduleNoiseBurst(ctx, {
      kind: 'click',
      startTime: now + 0.002,
      duration: 0.008,
      attack: 0.0005,
      peakGain: 0.14,
      filterType: 'highpass',
      freqStart: 3600,
      pan,
    });
  }

  public playDuckSqueak(pitchVariance = 0): void {
    const ctx = this.preparePlayback();
    if (!ctx) return;

    const now = ctx.currentTime;
    const mult =
      clamp(1 + clamp(pitchVariance, -0.5, 0.6) * 0.35 + (this.random() - 0.5) * 0.08, 0.72, 1.45);
    const pan = this.randRange(-0.5, 0.5);

    // Two-stage adorable rubber-ducky reed squeak (squeeze up -> release chirp)
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    const dest = this.createPannerOrTarget(ctx, pan, now);

    osc.type = 'sawtooth';
    this.setParam(osc.frequency, 860 * mult, now);
    this.expRamp(osc.frequency, 1580 * mult, now + 0.055);
    this.expRamp(osc.frequency, 1140 * mult, now + 0.125);

    this.setParam(env.gain, EPS, now);
    this.linRamp(env.gain, 0.22, now + 0.012);
    this.linRamp(env.gain, 0.18, now + 0.068);
    this.expRamp(env.gain, EPS, now + 0.135);

    if (typeof ctx.createBiquadFilter === 'function') {
      const formant = ctx.createBiquadFilter();
      formant.type = 'bandpass';
      this.setParam(formant.frequency, 2150 * mult, now);
      this.setParam(formant.Q, 4.2, now);
      osc.connect(formant);
      formant.connect(env);
    } else {
      osc.connect(env);
    }

    env.connect(dest);
    osc.start(now);
    osc.stop(now + 0.145);

    // Cute tiny air puff through the squeaker valve
    this.scheduleNoiseBurst(ctx, {
      kind: 'pink',
      startTime: now + 0.005,
      duration: 0.05,
      attack: 0.005,
      peakGain: 0.07,
      filterType: 'bandpass',
      freqStart: 3200 * mult,
      q: 2.2,
      pan,
    });
  }

  public playStampSlam(grade: RatingGrade): void {
    const ctx = this.preparePlayback();
    if (!ctx) return;

    const now = ctx.currentTime;

    // Meaty rubber stamp thud + wooden handle clack + ink pad slap
    this.scheduleTone(ctx, {
      type: 'sine',
      startTime: now,
      duration: 0.105,
      attack: 0.002,
      peakGain: 0.44,
      freqStart: 155,
      freqEnd: 48,
    });
    this.scheduleNoiseBurst(ctx, {
      kind: 'pink',
      startTime: now,
      duration: 0.032,
      attack: 0.001,
      peakGain: 0.3,
      filterType: 'bandpass',
      freqStart: 920,
      freqEnd: 480,
      q: 1.8,
    });
    this.scheduleNoiseBurst(ctx, {
      kind: 'click',
      startTime: now + 0.002,
      duration: 0.016,
      attack: 0.0008,
      peakGain: 0.22,
      filterType: 'bandpass',
      freqStart: 2400,
      q: 2.0,
    });

    // Grade-specific celebratory / playful sting
    const stingStart = now + 0.058;
    switch (grade) {
      case 'hang': {
        // S+ jackpot sparkling major-9th arpeggio + crystalline shimmer
        const notes = [523.25, 659.25, 783.99, 987.77, 1174.66];
        for (let i = 0; i < notes.length; i++) {
          const t = stingStart + i * 0.042;
          const pan = -0.45 + (i / (notes.length - 1)) * 0.9;
          this.scheduleTone(ctx, {
            type: 'sine',
            startTime: t,
            duration: 0.28,
            attack: 0.003,
            peakGain: 0.17,
            freqStart: notes[i],
            pan,
          });
          this.scheduleTone(ctx, {
            type: 'triangle',
            startTime: t,
            duration: 0.14,
            attack: 0.002,
            peakGain: 0.06,
            freqStart: notes[i] * 2,
            pan,
          });
        }
        break;
      }

      case 'top': {
        // A+ uplifting 3-note chime
        const notes = [783.99, 987.77, 1174.66];
        for (let i = 0; i < notes.length; i++) {
          const t = stingStart + i * 0.048;
          this.scheduleTone(ctx, {
            type: 'sine',
            startTime: t,
            duration: 0.22,
            attack: 0.003,
            peakGain: 0.16,
            freqStart: notes[i],
            pan: -0.25 + i * 0.25,
          });
        }
        break;
      }

      case 'elite': {
        // Pleasant warm 2-note chime
        this.scheduleTone(ctx, {
          type: 'sine',
          startTime: stingStart,
          duration: 0.15,
          attack: 0.003,
          peakGain: 0.14,
          freqStart: 659.25,
          pan: -0.15,
        });
        this.scheduleTone(ctx, {
          type: 'sine',
          startTime: stingStart + 0.055,
          duration: 0.18,
          attack: 0.003,
          peakGain: 0.14,
          freqStart: 783.99,
          pan: 0.15,
        });
        break;
      }

      case 'npc': {
        // Playful dry comedic double-tock
        this.scheduleTone(ctx, {
          type: 'triangle',
          startTime: stingStart,
          duration: 0.055,
          attack: 0.002,
          peakGain: 0.14,
          freqStart: 340,
          freqEnd: 290,
        });
        this.scheduleTone(ctx, {
          type: 'triangle',
          startTime: stingStart + 0.068,
          duration: 0.07,
          attack: 0.002,
          peakGain: 0.12,
          freqStart: 270,
          freqEnd: 215,
        });
        break;
      }
    }
  }

  public playSqueegeeWipe(): void {
    const ctx = this.preparePlayback();
    if (!ctx || !this.buffers) return;

    const now = ctx.currentTime;
    const duration = 0.34;

    // Silky left-to-right stereo silicone scraper glide across smooth marble
    const src = ctx.createBufferSource();
    src.buffer = this.buffers.pink;

    const env = ctx.createGain();
    this.setParam(env.gain, EPS, now);
    this.linRamp(env.gain, 0.24, now + 0.05);
    this.linRamp(env.gain, 0.2, now + duration * 0.72);
    this.expRamp(env.gain, EPS, now + duration);

    let tail: AudioNode = env;
    if (typeof ctx.createStereoPanner === 'function') {
      const panner = ctx.createStereoPanner();
      this.setParam(panner.pan, -0.78, now);
      this.linRamp(panner.pan, 0.78, now + duration);
      env.connect(panner);
      tail = panner;
    }

    if (typeof ctx.createBiquadFilter === 'function') {
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      this.setParam(filter.frequency, 720, now);
      this.expRamp(filter.frequency, 2250, now + duration * 0.55);
      this.expRamp(filter.frequency, 960, now + duration);
      this.setParam(filter.Q, 1.5, now);
      src.connect(filter);
      filter.connect(env);
    } else {
      src.connect(env);
    }

    tail.connect(this.getBusTarget(ctx));
    this.startBufferSource(src, this.buffers.pink, now, duration);

    // Subtle glossy silicone-on-marble squeak whisper + clean finish sparkle
    this.scheduleTone(ctx, {
      type: 'sine',
      startTime: now + 0.06,
      duration: 0.19,
      attack: 0.035,
      peakGain: 0.042,
      freqStart: 1620,
      freqEnd: 2480,
      pan: 0.15,
    });
    this.scheduleTone(ctx, {
      type: 'sine',
      startTime: now + duration - 0.04,
      duration: 0.11,
      attack: 0.004,
      peakGain: 0.09,
      freqStart: 1567.98,
      pan: 0.65,
    });
  }

  public playBlindBoxPop(): void {
    const ctx = this.preparePlayback();
    if (!ctx) return;

    const now = ctx.currentTime;

    // 1. Crisp blind-box foil wrapper tear
    this.scheduleNoiseBurst(ctx, {
      kind: 'crackle',
      startTime: now,
      duration: 0.075,
      attack: 0.004,
      peakGain: 0.22,
      filterType: 'bandpass',
      freqStart: 2700,
      freqEnd: 5600,
      q: 1.9,
      pan: -0.2,
    });

    // 2. Bouncy pop-in whoosh
    this.scheduleNoiseBurst(ctx, {
      kind: 'pink',
      startTime: now + 0.045,
      duration: 0.125,
      attack: 0.015,
      peakGain: 0.18,
      filterType: 'bandpass',
      freqStart: 420,
      freqEnd: 1850,
      q: 1.2,
      pan: 0.15,
    });
    this.scheduleTone(ctx, {
      type: 'sine',
      startTime: now + 0.055,
      duration: 0.115,
      attack: 0.005,
      peakGain: 0.28,
      freqStart: 260,
      freqEnd: 690,
      pan: 0,
    });

    // 3. Bright arrival sparkle ping
    this.scheduleTone(ctx, {
      type: 'sine',
      startTime: now + 0.11,
      duration: 0.15,
      attack: 0.003,
      peakGain: 0.12,
      freqStart: 1046.5,
      pan: 0.25,
    });
    this.scheduleTone(ctx, {
      type: 'sine',
      startTime: now + 0.14,
      duration: 0.14,
      attack: 0.003,
      peakGain: 0.1,
      freqStart: 1567.98,
      pan: -0.25,
    });
  }

  public playFeverPop(comboIndex: number): void {
    const ctx = this.preparePlayback();
    if (!ctx) return;

    const now = ctx.currentTime;
    const safeIndex = Math.max(0, Math.floor(Number.isFinite(comboIndex) ? comboIndex : 0));
    const scaleIndex = Math.min(safeIndex, FEVER_PENTATONIC_HZ.length - 1);
    const freq = FEVER_PENTATONIC_HZ[scaleIndex];
    const pan = this.randRange(-0.55, 0.55);

    // Crisp candy shell mini-crunch
    this.scheduleNoiseBurst(ctx, {
      kind: 'crackle',
      startTime: now,
      duration: 0.022,
      attack: 0.001,
      peakGain: 0.22,
      filterType: 'bandpass',
      freqStart: 3800 + scaleIndex * 180,
      q: 2.6,
      pan,
    });

    // Climbing pentatonic candy bell chime
    this.scheduleTone(ctx, {
      type: 'sine',
      startTime: now,
      duration: 0.15,
      attack: 0.002,
      peakGain: 0.24,
      freqStart: freq,
      pan,
    });
    // Sparkling octave overtone (extra lush at higher combos)
    this.scheduleTone(ctx, {
      type: 'triangle',
      startTime: now + 0.004,
      duration: 0.09,
      attack: 0.002,
      peakGain: safeIndex >= 8 ? 0.11 : 0.065,
      freqStart: freq * 2,
      pan: clamp(-pan * 0.6, -1, 1),
    });
  }

  public playBlackHoleSwirl(): void {
    const ctx = this.preparePlayback();
    if (!ctx || !this.buffers) return;

    const now = ctx.currentTime;
    const pullDuration = 1.06;

    // Stage 1: Deep dreamy cosmic vortex suction sweep (0 -> 1.06s, synced to 1.1s visual pull)
    const swirlSrc = ctx.createBufferSource();
    swirlSrc.buffer = this.buffers.pink;

    const swirlEnv = ctx.createGain();
    this.setParam(swirlEnv.gain, EPS, now);
    this.linRamp(swirlEnv.gain, 0.12, now + 0.18);
    this.linRamp(swirlEnv.gain, 0.28, now + pullDuration - 0.04);
    this.expRamp(swirlEnv.gain, EPS, now + pullDuration + 0.02);

    let swirlTail: AudioNode = swirlEnv;
    if (typeof ctx.createStereoPanner === 'function') {
      const panner = ctx.createStereoPanner();
      this.setParam(panner.pan, -0.72, now);
      this.linRamp(panner.pan, 0.72, now + pullDuration * 0.52);
      this.linRamp(panner.pan, -0.45, now + pullDuration * 0.82);
      this.linRamp(panner.pan, 0, now + pullDuration);
      swirlEnv.connect(panner);
      swirlTail = panner;
    }

    if (typeof ctx.createBiquadFilter === 'function') {
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      this.setParam(filter.frequency, 180, now);
      this.expRamp(filter.frequency, 2100, now + pullDuration);
      this.setParam(filter.Q, 2.4, now);
      swirlSrc.connect(filter);
      filter.connect(swirlEnv);
    } else {
      swirlSrc.connect(swirlEnv);
    }

    swirlTail.connect(this.getBusTarget(ctx));
    this.startBufferSource(swirlSrc, this.buffers.pink, now, pullDuration + 0.03);

    // Deepening gravity well sub-drone + rising cosmic harmonic tension across pullDuration
    this.scheduleTone(ctx, {
      type: 'sine',
      startTime: now,
      duration: pullDuration,
      attack: 0.08,
      peakGain: 0.25,
      freqStart: 145,
      freqEnd: 58,
      pan: 0.18,
    });
    this.scheduleTone(ctx, {
      type: 'triangle',
      startTime: now + 0.08,
      duration: pullDuration - 0.08,
      attack: 0.12,
      peakGain: 0.12,
      freqStart: 210,
      freqEnd: 520,
      pan: -0.22,
      filterType: 'lowpass',
      filterFreq: 1400,
    });

    // Stage 2: Sparkling supernova pop right at the ~1.06s visual detonation climax
    const burst = now + pullDuration;
    this.scheduleTone(ctx, {
      type: 'sine',
      startTime: burst,
      duration: 0.14,
      attack: 0.002,
      peakGain: 0.36,
      freqStart: 195,
      freqEnd: 48,
    });
    this.scheduleNoiseBurst(ctx, {
      kind: 'white',
      startTime: burst,
      duration: 0.09,
      attack: 0.002,
      peakGain: 0.25,
      filterType: 'bandpass',
      freqStart: 4400,
      freqEnd: 1600,
      q: 1.4,
    });

    const stardust = [1046.5, 1318.51, 1567.98, 2093.0, 2637.02];
    for (let i = 0; i < stardust.length; i++) {
      this.scheduleTone(ctx, {
        type: 'sine',
        startTime: burst + 0.015 + i * 0.034,
        duration: 0.21,
        attack: 0.003,
        peakGain: 0.11,
        freqStart: stardust[i],
        pan: -0.7 + i * 0.35,
      });
    }
  }

  public playFakeGlassCrack(): void {
    const ctx = this.preparePlayback();
    if (!ctx) return;

    const now = ctx.currentTime;

    // Dramatic sharp impact ping
    this.scheduleTone(ctx, {
      type: 'sine',
      startTime: now,
      duration: 0.035,
      attack: 0.0008,
      peakGain: 0.26,
      freqStart: 3650,
      freqEnd: 2900,
    });
    this.scheduleTone(ctx, {
      type: 'sine',
      startTime: now,
      duration: 0.028,
      attack: 0.0008,
      peakGain: 0.18,
      freqStart: 5450,
      freqEnd: 4600,
    });

    // Rapid spiderweb glass fracture cascade
    for (let i = 0; i < 11; i++) {
      const t = now + i * this.randRange(0.007, 0.015);
      const pan = this.randRange(-0.85, 0.85);
      this.scheduleNoiseBurst(ctx, {
        kind: i % 2 === 0 ? 'crackle' : 'white',
        startTime: t,
        duration: this.randRange(0.012, 0.028),
        attack: 0.0008,
        peakGain: 0.24 * (1 - i * 0.055),
        filterType: 'bandpass',
        freqStart: this.randRange(3200, 8800),
        q: this.randRange(3.2, 5.5),
        pan,
      });
    }

    // Lingering dramatic crystalline stress-creaks
    const creaks: ReadonlyArray<[number, number, number]> = [
      [0.145, 4900, -0.45],
      [0.215, 6700, 0.5],
      [0.28, 7900, -0.2],
    ];
    for (const [offset, freq, pan] of creaks) {
      this.scheduleNoiseBurst(ctx, {
        kind: 'crackle',
        startTime: now + offset,
        duration: 0.02,
        attack: 0.001,
        peakGain: 0.12,
        filterType: 'bandpass',
        freqStart: freq,
        q: 4.8,
        pan,
      });
    }
  }

  public playAlarmRing(): void {
    const ctx = this.preparePlayback();
    if (!ctx) return;

    const now = ctx.currentTime;
    // Cute pastel twin-bell bedside alarm chime (6 quick dainty strikes)
    const freqs = [1567.98, 2093.0];
    for (let i = 0; i < 6; i++) {
      const t = now + i * 0.044;
      const f = freqs[i % 2];
      const pan = i % 2 === 0 ? -0.28 : 0.28;
      this.scheduleTone(ctx, {
        type: 'sine',
        startTime: t,
        duration: 0.075,
        attack: 0.0015,
        peakGain: 0.18,
        freqStart: f,
        pan,
      });
      this.scheduleTone(ctx, {
        type: 'triangle',
        startTime: t,
        duration: 0.045,
        attack: 0.001,
        peakGain: 0.06,
        freqStart: f * 2.01,
        pan,
      });
    }
  }

  public playAlarmSilence(): void {
    const ctx = this.preparePlayback();
    if (!ctx) return;

    const now = ctx.currentTime;

    // Crisp mechanical push-button off-click
    this.scheduleTone(ctx, {
      type: 'triangle',
      startTime: now,
      duration: 0.018,
      attack: 0.0008,
      peakGain: 0.28,
      freqStart: 1850,
      freqEnd: 620,
    });
    this.scheduleNoiseBurst(ctx, {
      kind: 'click',
      startTime: now,
      duration: 0.012,
      attack: 0.0006,
      peakGain: 0.24,
      filterType: 'bandpass',
      freqStart: 3200,
      q: 2.2,
    });

    // Blissful soft release chord (Monday silenced!)
    this.scheduleTone(ctx, {
      type: 'sine',
      startTime: now + 0.025,
      duration: 0.24,
      attack: 0.018,
      peakGain: 0.13,
      freqStart: 523.25,
      pan: -0.2,
    });
    this.scheduleTone(ctx, {
      type: 'sine',
      startTime: now + 0.035,
      duration: 0.24,
      attack: 0.02,
      peakGain: 0.11,
      freqStart: 783.99,
      pan: 0.2,
    });
  }

  public playWaxDip(): void {
    const ctx = this.preparePlayback();
    if (!ctx) return;

    const now = ctx.currentTime;

    // Warm syrupy dip-coat liquid swirl for DIY workshop
    this.scheduleNoiseBurst(ctx, {
      kind: 'pink',
      startTime: now,
      duration: 0.26,
      attack: 0.03,
      peakGain: 0.2,
      filterType: 'bandpass',
      freqStart: 960,
      freqEnd: 360,
      q: 1.7,
      pan: -0.15,
    });
    this.scheduleTone(ctx, {
      type: 'sine',
      startTime: now + 0.01,
      duration: 0.25,
      attack: 0.03,
      peakGain: 0.16,
      freqStart: 240,
      freqEnd: 350,
      pan: 0.12,
    });
    this.scheduleTone(ctx, {
      type: 'sine',
      startTime: now + 0.04,
      duration: 0.21,
      attack: 0.025,
      peakGain: 0.11,
      freqStart: 360,
      freqEnd: 290,
      pan: -0.12,
    });

    // Two cozy warm molten-wax gloop bubbles
    this.scheduleTone(ctx, {
      type: 'sine',
      startTime: now + 0.08,
      duration: 0.045,
      attack: 0.004,
      peakGain: 0.14,
      freqStart: 420,
      freqEnd: 630,
      pan: -0.25,
    });
    this.scheduleTone(ctx, {
      type: 'sine',
      startTime: now + 0.145,
      duration: 0.048,
      attack: 0.004,
      peakGain: 0.12,
      freqStart: 510,
      freqEnd: 760,
      pan: 0.25,
    });
  }

  // ---------------------------------------------------------------------------
  // Internal Master Chain & Synthesis Primitives
  // ---------------------------------------------------------------------------

  private preparePlayback(): AudioContext | null {
    if (this.muted || this.disposed) return null;
    this.ensurePlaybackAudioSession();
    const ctx = this.ensureReady();
    if (!ctx) return null;

    const state = ctx.state as string;
    if (state !== 'running' && state !== 'closed') {
      this.kickAudioContext(ctx);
      if (typeof ctx.resume === 'function') {
        try {
          const res = ctx.resume();
          if (res && typeof (res as Promise<void>).catch === 'function') {
            (res as Promise<void>).catch(() => {});
          }
        } catch {
          // Ignore resume errors.
        }
      }
      this.syncIosSilentChannel(true);
    }
    return ctx;
  }

  private ensureReady(): AudioContext | null {
    if (this.disposed) return null;
    if (this.initialized) return this.ctx;

    const ctx = this.externalContext ?? this.createContextFn();
    if (!ctx) {
      return null;
    }

    this.ctx = ctx;
    this.initialized = true;
    this.buildMasterChain(ctx);
    this.buffers = this.generateNoiseBuffers(ctx);
    return ctx;
  }

  /**
   * Declares iOS 16.4+/17+ Safari AudioSession type = 'playback' so Web Audio bypasses
   * the physical iPhone ring/silent switch.
   */
  private ensurePlaybackAudioSession(): boolean {
    if (typeof navigator === 'undefined') return false;
    const nav = navigator as Navigator & { audioSession?: { type?: string } };
    const session = nav.audioSession;
    if (!session) return false;
    try {
      if (session.type !== 'playback') {
        session.type = 'playback';
      }
      return session.type === 'playback';
    } catch {
      return false;
    }
  }

  /**
   * Plays a synchronous 1-sample silent buffer inside a user gesture to prime WebKit's
   * audio output hardware cleanly.
   */
  private kickAudioContext(ctx: AudioContext): void {
    try {
      const sr = Math.max(8000, Math.min(48000, ctx.sampleRate || 22050));
      const buf = ctx.createBuffer(1, 1, sr);
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.connect(ctx.destination);
      src.start(0);
      this.contextKicked = true;
    } catch {
      // Safe fallback in constrained environments.
    }
  }

  /**
   * Keeps an inline silent playsInline <audio loop> active on iOS WKWebView browsers
   * (Chrome iOS, WeChat iOS, older Safari) that lack navigator.audioSession, keeping
   * AVAudioSession in Playback category while the game tab is visible and unmuted.
   */
  private syncIosSilentChannel(fromUserGesture: boolean): void {
    if (this.disposed) return;

    const hasNativeSession = !this.muted && this.ensurePlaybackAudioSession();
    if (hasNativeSession || !isIosWebKit() || typeof Audio === 'undefined') {
      this.pauseIosSilentChannel();
      return;
    }

    const shouldPlay = !this.muted && !this.pageHidden && (fromUserGesture || this.iosSilentAudio !== null);
    if (!shouldPlay) {
      this.pauseIosSilentChannel();
      return;
    }

    if (!this.iosSilentAudio) {
      const silentUri = getSilentWavDataUri();
      if (!silentUri) return;
      try {
        const audio = new Audio();
        audio.loop = true;
        audio.preload = 'auto';
        audio.muted = false;
        audio.volume = 1;
        (audio as HTMLAudioElement & { playsInline?: boolean }).playsInline = true;
        audio.setAttribute?.('playsinline', '');
        audio.setAttribute?.('webkit-playsinline', '');
        audio.src = silentUri;
        this.iosSilentAudio = audio;
      } catch {
        this.iosSilentAudio = null;
        return;
      }
    }

    try {
      if (this.iosSilentAudio.paused) {
        const audio = this.iosSilentAudio;
        const playPromise = audio.play();
        if (playPromise && typeof playPromise.then === 'function') {
          playPromise
            .then(() => {
              if (this.disposed || this.muted || this.pageHidden) {
                try {
                  audio.pause();
                } catch {
                  // Safe ignore.
                }
              }
            })
            .catch(() => {
              // Autoplay blocked until next gesture; capture listeners will retry cleanly.
            });
        }
      }
    } catch {
      // Safe ignore.
    }
  }

  private pauseIosSilentChannel(): void {
    if (!this.iosSilentAudio) return;
    try {
      if (!this.iosSilentAudio.paused) {
        this.iosSilentAudio.pause();
      }
    } catch {
      // Safe ignore.
    }
  }

  private teardownIosSilentAudio(): void {
    if (!this.iosSilentAudio) return;
    const audio = this.iosSilentAudio;
    this.iosSilentAudio = null;
    try {
      audio.pause();
      audio.removeAttribute?.('src');
      audio.load?.();
    } catch {
      // Ignore teardown issues in headless environments.
    }
  }

  /**
   * Builds the Warm Studio ASMR Master Chain:
   * inputBus -> warmLowShelf (+2.2dB @ 180Hz) -> tactilePresence (+2.4dB @ 3.4kHz)
   *          -> studioAir (+1.4dB @ 8.5kHz) -> softDynamicsCompressor -> masterGain -> destination
   */
  private buildMasterChain(ctx: AudioContext): void {
    const inputBus = ctx.createGain();
    this.setParam(inputBus.gain, 1.08, ctx.currentTime);

    const masterGain = ctx.createGain();
    this.setParam(masterGain.gain, this.muted ? 0 : this.volume, ctx.currentTime);

    let chainTail: AudioNode = inputBus;

    if (typeof ctx.createBiquadFilter === 'function') {
      const warmLowShelf = ctx.createBiquadFilter();
      warmLowShelf.type = 'lowshelf';
      this.setParam(warmLowShelf.frequency, 180, ctx.currentTime);
      this.setParam(warmLowShelf.gain, 2.2, ctx.currentTime);

      const tactilePresence = ctx.createBiquadFilter();
      tactilePresence.type = 'peaking';
      this.setParam(tactilePresence.frequency, 3400, ctx.currentTime);
      this.setParam(tactilePresence.Q, 0.85, ctx.currentTime);
      this.setParam(tactilePresence.gain, 2.4, ctx.currentTime);

      const studioAir = ctx.createBiquadFilter();
      studioAir.type = 'highshelf';
      this.setParam(studioAir.frequency, 8500, ctx.currentTime);
      this.setParam(studioAir.gain, 1.4, ctx.currentTime);

      chainTail.connect(warmLowShelf);
      warmLowShelf.connect(tactilePresence);
      tactilePresence.connect(studioAir);
      chainTail = studioAir;
    }

    if (typeof ctx.createDynamicsCompressor === 'function') {
      const compressor = ctx.createDynamicsCompressor();
      this.setParam(compressor.threshold, -11, ctx.currentTime);
      this.setParam(compressor.knee, 14, ctx.currentTime);
      this.setParam(compressor.ratio, 4.0, ctx.currentTime);
      this.setParam(compressor.attack, 0.003, ctx.currentTime);
      this.setParam(compressor.release, 0.14, ctx.currentTime);

      chainTail.connect(compressor);
      chainTail = compressor;
    }

    chainTail.connect(masterGain);
    masterGain.connect(ctx.destination);

    this.inputBus = inputBus;
    this.masterGain = masterGain;
  }

  private syncMasterGain(): void {
    if (!this.ctx || !this.masterGain) return;
    const target = this.muted ? 0 : this.volume;
    const now = this.ctx.currentTime;
    const param = this.masterGain.gain;
    if (typeof param.setTargetAtTime === 'function') {
      param.setTargetAtTime(target, now, 0.015);
    } else {
      this.setParam(param, target, now);
    }
  }

  private getBusTarget(ctx: AudioContext): AudioNode {
    return this.inputBus ?? ctx.destination;
  }

  private createPannerOrTarget(ctx: AudioContext, pan: number, time: number): AudioNode {
    const target = this.getBusTarget(ctx);
    if (Math.abs(pan) > 0.001 && typeof ctx.createStereoPanner === 'function') {
      const panner = ctx.createStereoPanner();
      this.setParam(panner.pan, clamp(pan, -1, 1), time);
      panner.connect(target);
      return panner;
    }
    return target;
  }

  private generateNoiseBuffers(ctx: AudioContext): AudioBuffersCache {
    const sampleRate = Math.max(8000, ctx.sampleRate || 44100);
    const longFrames = Math.floor(sampleRate * 1.4);
    const clickFrames = Math.max(64, Math.floor(sampleRate * 0.025));

    // 1. White noise
    const white = ctx.createBuffer(1, longFrames, sampleRate);
    const whiteData = white.getChannelData(0);
    for (let i = 0; i < longFrames; i++) {
      whiteData[i] = this.random() * 2 - 1;
    }

    // 2. Paul Kellet 1/f Pink noise
    const pink = ctx.createBuffer(1, longFrames, sampleRate);
    const pinkData = pink.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    let b3 = 0;
    let b4 = 0;
    let b5 = 0;
    let b6 = 0;
    for (let i = 0; i < longFrames; i++) {
      const w = this.random() * 2 - 1;
      b0 = 0.99886 * b0 + w * 0.0555179;
      b1 = 0.99332 * b1 + w * 0.0750759;
      b2 = 0.969 * b2 + w * 0.153852;
      b3 = 0.8665 * b3 + w * 0.3104856;
      b4 = 0.55 * b4 + w * 0.5329522;
      b5 = -0.7616 * b5 - w * 0.016898;
      const sample = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
      b6 = w * 0.115926;
      pinkData[i] = clamp(sample, -1, 1);
    }

    // 3. Sparse impulsive ASMR crackle noise (wax fractures, snow crunch, foam fizz)
    const crackle = ctx.createBuffer(1, longFrames, sampleRate);
    const crackleData = crackle.getChannelData(0);
    let tail = 0;
    for (let i = 0; i < longFrames; i++) {
      const r = this.random();
      if (r < 0.045) {
        tail = (this.random() * 2 - 1) * (0.65 + this.random() * 0.35);
      } else {
        tail *= 0.62;
      }
      const bed = (this.random() * 2 - 1) * 0.16;
      crackleData[i] = clamp(tail + bed, -1, 1);
    }

    // 4. Ultra-sharp damped click impulse
    const click = ctx.createBuffer(1, clickFrames, sampleRate);
    const clickData = click.getChannelData(0);
    for (let i = 0; i < clickFrames; i++) {
      const env = Math.exp((-i / clickFrames) * 8.5);
      clickData[i] = (this.random() * 2 - 1) * env;
    }

    return { white, pink, crackle, click };
  }

  private scheduleNoiseBurst(ctx: AudioContext, params: NoiseBurstParams): void {
    if (!this.buffers) return;

    const buffer = this.buffers[params.kind];
    const startTime = Math.max(ctx.currentTime, params.startTime);
    const duration = Math.max(0.004, params.duration);
    const attack = clamp(params.attack ?? 0.0015, 0.0005, duration * 0.45);
    const peakGain = clamp(params.peakGain, EPS, 1.5);

    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const env = ctx.createGain();
    this.setParam(env.gain, EPS, startTime);
    this.linRamp(env.gain, peakGain, startTime + attack);
    this.expRamp(env.gain, EPS, startTime + duration);

    const dest = this.createPannerOrTarget(ctx, params.pan ?? 0, startTime);

    if (params.filterType && typeof ctx.createBiquadFilter === 'function') {
      const filter = ctx.createBiquadFilter();
      filter.type = params.filterType;
      const nyquist = this.safeNyquist(ctx);
      const fStart = clamp(params.freqStart ?? 2400, 40, nyquist);
      this.setParam(filter.frequency, fStart, startTime);
      if (params.freqEnd !== undefined) {
        this.expRamp(filter.frequency, clamp(params.freqEnd, 40, nyquist), startTime + duration);
      }
      if (params.q !== undefined) {
        this.setParam(filter.Q, clamp(params.q, 0.2, 18), startTime);
      }
      src.connect(filter);
      filter.connect(env);
    } else {
      src.connect(env);
    }

    env.connect(dest);
    this.startBufferSource(src, buffer, startTime, duration + 0.008, params.kind !== 'click');
  }

  private scheduleTone(ctx: AudioContext, params: ToneParams): void {
    const startTime = Math.max(ctx.currentTime, params.startTime);
    const duration = Math.max(0.006, params.duration);
    const attack = clamp(params.attack ?? 0.002, 0.0005, duration * 0.45);
    const peakGain = clamp(params.peakGain, EPS, 1.5);
    const nyquist = this.safeNyquist(ctx);

    const osc = ctx.createOscillator();
    osc.type = params.type;
    const fStart = clamp(params.freqStart, 24, nyquist);
    this.setParam(osc.frequency, fStart, startTime);
    if (params.freqEnd !== undefined) {
      this.expRamp(osc.frequency, clamp(params.freqEnd, 24, nyquist), startTime + duration);
    }

    const env = ctx.createGain();
    this.setParam(env.gain, EPS, startTime);
    this.linRamp(env.gain, peakGain, startTime + attack);
    this.expRamp(env.gain, EPS, startTime + duration);

    const dest = this.createPannerOrTarget(ctx, params.pan ?? 0, startTime);

    if (params.filterType && typeof ctx.createBiquadFilter === 'function') {
      const filter = ctx.createBiquadFilter();
      filter.type = params.filterType;
      this.setParam(filter.frequency, clamp(params.filterFreq ?? 2000, 40, nyquist), startTime);
      if (params.filterQ !== undefined) {
        this.setParam(filter.Q, clamp(params.filterQ, 0.2, 18), startTime);
      }
      osc.connect(filter);
      filter.connect(env);
    } else {
      osc.connect(env);
    }

    env.connect(dest);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.01);
  }

  private startBufferSource(
    src: AudioBufferSourceNode,
    buffer: AudioBuffer,
    startTime: number,
    duration: number,
    randomizeOffset = true,
  ): void {
    const bufDur = Number.isFinite(buffer.duration) ? buffer.duration : 0;
    if (randomizeOffset && bufDur > duration + 0.02) {
      const maxOffset = bufDur - duration - 0.01;
      const offset = this.random() * maxOffset;
      src.start(startTime, offset, duration);
    } else {
      src.start(startTime, 0, Math.max(0.004, Math.min(duration, bufDur || duration)));
    }
  }

  private safeNyquist(ctx: AudioContext): number {
    const sr = Number.isFinite(ctx.sampleRate) && ctx.sampleRate > 0 ? ctx.sampleRate : 44100;
    return Math.min(20000, sr * 0.45);
  }

  private setParam(param: AudioParam | undefined, value: number, time: number): void {
    if (!param) return;
    if (typeof param.setValueAtTime === 'function') {
      param.setValueAtTime(value, time);
    } else {
      param.value = value;
    }
  }

  private linRamp(param: AudioParam | undefined, value: number, endTime: number): void {
    if (!param) return;
    if (typeof param.linearRampToValueAtTime === 'function') {
      param.linearRampToValueAtTime(value, endTime);
    } else {
      param.value = value;
    }
  }

  private expRamp(param: AudioParam | undefined, value: number, endTime: number): void {
    if (!param) return;
    const safeVal = Math.max(EPS, value);
    if (typeof param.exponentialRampToValueAtTime === 'function') {
      param.exponentialRampToValueAtTime(safeVal, endTime);
    } else {
      param.value = safeVal;
    }
  }

  private randRange(min: number, max: number): number {
    return min + this.random() * (max - min);
  }

  private jitter(spread: number): number {
    return 1 + (this.random() * 2 - 1) * spread;
  }
}

/** Shared global ASMR audio engine singleton. */
export const asmrAudio = new AsmrAudioEngine();
