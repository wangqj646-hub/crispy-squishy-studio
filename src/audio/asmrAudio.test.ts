import { describe, expect, it, vi } from 'vitest';
import type { CoreTexture, RatingGrade, ShellMaterial } from '../types/game';
import { AsmrAudioEngine, asmrAudio } from './asmrAudio';

interface RecordedParamCall {
  method: 'setValueAtTime' | 'linearRampToValueAtTime' | 'exponentialRampToValueAtTime' | 'setTargetAtTime';
  value: number;
  time: number;
}

interface MockAudioParam {
  value: number;
  calls: RecordedParamCall[];
  setValueAtTime: (value: number, startTime: number) => MockAudioParam;
  linearRampToValueAtTime: (value: number, endTime: number) => MockAudioParam;
  exponentialRampToValueAtTime: (value: number, endTime: number) => MockAudioParam;
  setTargetAtTime: (target: number, startTime: number, timeConstant: number) => MockAudioParam;
}

interface MockNodeBase {
  connections: unknown[];
  connect: (dest: unknown) => unknown;
  disconnect: () => void;
}

interface MockGainNode extends MockNodeBase {
  gain: MockAudioParam;
}

interface MockBiquadFilterNode extends MockNodeBase {
  type: BiquadFilterType;
  frequency: MockAudioParam;
  Q: MockAudioParam;
  gain: MockAudioParam;
}

interface MockCompressorNode extends MockNodeBase {
  threshold: MockAudioParam;
  knee: MockAudioParam;
  ratio: MockAudioParam;
  attack: MockAudioParam;
  release: MockAudioParam;
}

interface MockStereoPannerNode extends MockNodeBase {
  pan: MockAudioParam;
}

interface MockOscillatorNode extends MockNodeBase {
  type: OscillatorType;
  frequency: MockAudioParam;
  startedAt: number | null;
  stoppedAt: number | null;
  start: (when?: number) => void;
  stop: (when?: number) => void;
}

interface MockBufferSourceNode extends MockNodeBase {
  buffer: MockAudioBuffer | null;
  startedArgs: Array<number | undefined>;
  stoppedAt: number | null;
  start: (when?: number, offset?: number, duration?: number) => void;
  stop: (when?: number) => void;
}

interface MockAudioBuffer {
  numberOfChannels: number;
  length: number;
  sampleRate: number;
  duration: number;
  channels: Float32Array[];
  getChannelData: (channel: number) => Float32Array;
}

interface MockAudioContextHarness {
  context: AudioContext;
  state: AudioContextState;
  setState: (next: AudioContextState) => void;
  setCurrentTime: (t: number) => void;
  oscillators: MockOscillatorNode[];
  bufferSources: MockBufferSourceNode[];
  gains: MockGainNode[];
  filters: MockBiquadFilterNode[];
  compressors: MockCompressorNode[];
  panners: MockStereoPannerNode[];
  buffers: MockAudioBuffer[];
  resumeMock: ReturnType<typeof vi.fn>;
  closeMock: ReturnType<typeof vi.fn>;
}

function createMockParam(initialValue = 0): MockAudioParam {
  const calls: RecordedParamCall[] = [];
  const param: MockAudioParam = {
    value: initialValue,
    calls,
    setValueAtTime(value: number, startTime: number) {
      if (!Number.isFinite(value) || !Number.isFinite(startTime)) {
        throw new TypeError(`Non-finite AudioParam setValueAtTime(${value}, ${startTime})`);
      }
      param.value = value;
      calls.push({ method: 'setValueAtTime', value, time: startTime });
      return param;
    },
    linearRampToValueAtTime(value: number, endTime: number) {
      if (!Number.isFinite(value) || !Number.isFinite(endTime)) {
        throw new TypeError(`Non-finite AudioParam linearRampToValueAtTime(${value}, ${endTime})`);
      }
      param.value = value;
      calls.push({ method: 'linearRampToValueAtTime', value, time: endTime });
      return param;
    },
    exponentialRampToValueAtTime(value: number, endTime: number) {
      if (!Number.isFinite(value) || !Number.isFinite(endTime) || value <= 0) {
        throw new RangeError(
          `Invalid exponentialRampToValueAtTime(${value}, ${endTime}): value must be > 0`,
        );
      }
      param.value = value;
      calls.push({ method: 'exponentialRampToValueAtTime', value, time: endTime });
      return param;
    },
    setTargetAtTime(target: number, startTime: number, timeConstant: number) {
      if (!Number.isFinite(target) || !Number.isFinite(startTime) || timeConstant <= 0) {
        throw new RangeError(`Invalid setTargetAtTime(${target}, ${startTime}, ${timeConstant})`);
      }
      param.value = target;
      calls.push({ method: 'setTargetAtTime', value: target, time: startTime });
      return param;
    },
  };
  return param;
}

function createMockNodeBase(): MockNodeBase {
  const connections: unknown[] = [];
  return {
    connections,
    connect(dest: unknown) {
      connections.push(dest);
      return dest;
    },
    disconnect() {
      // No-op in mock.
    },
  };
}

function createMockAudioContext(options?: {
  initialState?: AudioContextState;
  withStereoPanner?: boolean;
  withCompressor?: boolean;
  withBiquadFilter?: boolean;
  sampleRate?: number;
}): MockAudioContextHarness {
  const sampleRate = options?.sampleRate ?? 48000;
  let currentTime = 1.0;
  let state: AudioContextState = options?.initialState ?? 'suspended';

  const oscillators: MockOscillatorNode[] = [];
  const bufferSources: MockBufferSourceNode[] = [];
  const gains: MockGainNode[] = [];
  const filters: MockBiquadFilterNode[] = [];
  const compressors: MockCompressorNode[] = [];
  const panners: MockStereoPannerNode[] = [];
  const buffers: MockAudioBuffer[] = [];

  const destination = { ...createMockNodeBase(), maxChannelCount: 2 };

  const resumeMock = vi.fn(async () => {
    state = 'running';
  });
  const closeMock = vi.fn(async () => {
    state = 'closed';
  });

  const rawCtx: Record<string, unknown> = {
    sampleRate,
    destination,
    get currentTime() {
      return currentTime;
    },
    get state() {
      return state;
    },
    resume: resumeMock,
    close: closeMock,
    createGain(): MockGainNode {
      const node: MockGainNode = {
        ...createMockNodeBase(),
        gain: createMockParam(1),
      };
      gains.push(node);
      return node;
    },
    createOscillator(): MockOscillatorNode {
      const node: MockOscillatorNode = {
        ...createMockNodeBase(),
        type: 'sine',
        frequency: createMockParam(440),
        startedAt: null,
        stoppedAt: null,
        start(when = currentTime) {
          node.startedAt = when;
        },
        stop(when = currentTime) {
          node.stoppedAt = when;
        },
      };
      oscillators.push(node);
      return node;
    },
    createBuffer(channels: number, length: number, rate: number): MockAudioBuffer {
      const chs = Array.from({ length: channels }, () => new Float32Array(length));
      const buf: MockAudioBuffer = {
        numberOfChannels: channels,
        length,
        sampleRate: rate,
        duration: length / rate,
        channels: chs,
        getChannelData(index: number) {
          return chs[index];
        },
      };
      buffers.push(buf);
      return buf;
    },
    createBufferSource(): MockBufferSourceNode {
      const node: MockBufferSourceNode = {
        ...createMockNodeBase(),
        buffer: null,
        startedArgs: [],
        stoppedAt: null,
        start(when?: number, offset?: number, duration?: number) {
          node.startedArgs = [when, offset, duration];
        },
        stop(when = currentTime) {
          node.stoppedAt = when;
        },
      };
      bufferSources.push(node);
      return node;
    },
  };

  if (options?.withBiquadFilter !== false) {
    rawCtx.createBiquadFilter = (): MockBiquadFilterNode => {
      const node: MockBiquadFilterNode = {
        ...createMockNodeBase(),
        type: 'lowpass',
        frequency: createMockParam(350),
        Q: createMockParam(1),
        gain: createMockParam(0),
      };
      filters.push(node);
      return node;
    };
  }

  if (options?.withCompressor !== false) {
    rawCtx.createDynamicsCompressor = (): MockCompressorNode => {
      const node: MockCompressorNode = {
        ...createMockNodeBase(),
        threshold: createMockParam(-24),
        knee: createMockParam(30),
        ratio: createMockParam(12),
        attack: createMockParam(0.003),
        release: createMockParam(0.25),
      };
      compressors.push(node);
      return node;
    };
  }

  if (options?.withStereoPanner !== false) {
    rawCtx.createStereoPanner = (): MockStereoPannerNode => {
      const node: MockStereoPannerNode = {
        ...createMockNodeBase(),
        pan: createMockParam(0),
      };
      panners.push(node);
      return node;
    };
  }

  return {
    context: rawCtx as unknown as AudioContext,
    get state() {
      return state;
    },
    setState(next: AudioContextState) {
      state = next;
    },
    setCurrentTime(t: number) {
      currentTime = t;
    },
    oscillators,
    bufferSources,
    gains,
    filters,
    compressors,
    panners,
    buffers,
    resumeMock,
    closeMock,
  };
}

function createDeterministicRng(seed = 1337): () => number {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

const ALL_MATERIALS: readonly ShellMaterial[] = [
  'wax',
  'sugar',
  'pastry',
  'ice',
  'chocolate',
  'ceramic',
];

const ALL_CORE_TEXTURES: readonly CoreTexture[] = [
  'jam',
  'jelly',
  'cream',
  'pearls',
  'foam',
  'confetti',
];

const ALL_GRADES: readonly RatingGrade[] = ['hang', 'top', 'elite', 'npc'];

describe('AsmrAudioEngine', () => {
  it('gracefully no-ops in headless/Node environments without AudioContext', () => {
    const engine = new AsmrAudioEngine({
      createContext: () => null,
    });

    expect(engine.unlock()).toBe(false);
    expect(engine.isMuted()).toBe(false);

    expect(() => {
      for (const material of ALL_MATERIALS) {
        engine.playKnock(material, 2, true);
        engine.playMicroCrack(material, 0.7);
        engine.playShatter(material, 0.9, 1);
        engine.playSnowCrunch(0.8, material);
      }
      for (const texture of ALL_CORE_TEXTURES) {
        engine.playCoreBurst(texture);
      }
      for (const grade of ALL_GRADES) {
        engine.playStampSlam(grade);
      }
      engine.playBubblePop(1.5);
      engine.playDuckSqueak(0.2);
      engine.playSqueegeeWipe();
      engine.playBlindBoxPop();
      engine.playFeverPop(6);
      engine.playBlackHoleSwirl();
      engine.playFakeGlassCrack();
      engine.playAlarmRing();
      engine.playAlarmSilence();
      engine.playWaxDip();
    }).not.toThrow();

    // Global singleton should also be completely safe in Node
    expect(asmrAudio).toBeInstanceOf(AsmrAudioEngine);
    expect(() => asmrAudio.playBlindBoxPop()).not.toThrow();
  });

  it('lazily initializes the warm studio master chain and cached procedural buffers on unlock()', () => {
    const mock = createMockAudioContext({ initialState: 'suspended' });
    const factory = vi.fn(() => mock.context);
    const engine = new AsmrAudioEngine({
      createContext: factory,
      random: createDeterministicRng(42),
    });

    // Lazy: not created during construction
    expect(factory).not.toHaveBeenCalled();
    expect(mock.buffers.length).toBe(0);

    expect(engine.unlock()).toBe(true);
    expect(factory).toHaveBeenCalledTimes(1);
    expect(mock.resumeMock).toHaveBeenCalledTimes(1);

    // Warm studio shelf EQ (lowshelf + peaking + highshelf) + soft dynamics compressor
    expect(mock.filters.map((f) => f.type)).toEqual(['lowshelf', 'peaking', 'highshelf']);
    expect(mock.compressors.length).toBe(1);
    expect(mock.gains.length).toBe(2); // inputBus + masterGain

    // Cached procedural noise buffers (white, pink, crackle, click) + 1-sample silent hardware kick buffer
    const noiseBuffers = mock.buffers.filter((b) => b.length > 1);
    const kickBuffers = mock.buffers.filter((b) => b.length === 1);
    expect(noiseBuffers.length).toBe(4);
    expect(kickBuffers.length).toBe(1);
    for (const buf of noiseBuffers) {
      const data = buf.getChannelData(0);
      let energy = 0;
      for (let i = 0; i < Math.min(data.length, 512); i++) {
        energy += Math.abs(data[i]);
      }
      expect(energy).toBeGreaterThan(0);
    }

    // Calling unlock() repeatedly does not rebuild master chain or duplicate noise buffers
    expect(engine.unlock()).toBe(true);
    expect(factory).toHaveBeenCalledTimes(1);
    expect(mock.buffers.filter((b) => b.length > 1).length).toBe(4);
    expect(mock.compressors.length).toBe(1);
  });

  it('respects mute and volume controls without scheduling nodes while muted', () => {
    const mock = createMockAudioContext({ initialState: 'running' });
    const engine = new AsmrAudioEngine({
      context: mock.context,
      initialVolume: 0.7,
      random: createDeterministicRng(7),
    });

    engine.unlock();
    const masterGain = mock.gains[1];
    expect(engine.getVolume()).toBeCloseTo(0.7);
    expect(masterGain.gain.value).toBeCloseTo(0.7);

    // Volume clamping
    engine.setVolume(1.5);
    expect(engine.getVolume()).toBe(1);
    expect(masterGain.gain.value).toBe(1);

    engine.setVolume(-0.4);
    expect(engine.getVolume()).toBe(0);
    expect(masterGain.gain.value).toBe(0);

    engine.setVolume(0.8);
    expect(engine.getVolume()).toBeCloseTo(0.8);
    expect(masterGain.gain.value).toBeCloseTo(0.8);

    // Mute zeroes master gain and blocks all node scheduling
    engine.setMuted(true);
    expect(engine.isMuted()).toBe(true);
    expect(masterGain.gain.value).toBe(0);

    const oscBefore = mock.oscillators.length;
    const srcBefore = mock.bufferSources.length;

    engine.playKnock('wax', 2, true);
    engine.playMicroCrack('sugar', 0.9);
    engine.playShatter('ice', 1.0, 2);
    engine.playCoreBurst('jam');
    engine.playSnowCrunch(1.0, 'wax');
    engine.playFeverPop(3);

    expect(mock.oscillators.length).toBe(oscBefore);
    expect(mock.bufferSources.length).toBe(srcBefore);

    // Unmuting restores gain and re-enables sound scheduling
    engine.setMuted(false);
    expect(engine.isMuted()).toBe(false);
    expect(masterGain.gain.value).toBeCloseTo(0.8);

    engine.playKnock('sugar', 1, false);
    expect(mock.oscillators.length).toBeGreaterThan(oscBefore);
    expect(mock.bufferSources.length).toBeGreaterThan(srcBefore);
  });

  it('plays material-specific knocks across all 6 materials, lifts pitch with primeLevel, and adds surprise hint', () => {
    const mock = createMockAudioContext({ initialState: 'running' });
    const engine = new AsmrAudioEngine({
      context: mock.context,
      random: () => 0.5, // zero jitter for exact comparison
    });

    for (const material of ALL_MATERIALS) {
      const beforeOsc = mock.oscillators.length;
      const beforeSrc = mock.bufferSources.length;
      engine.playKnock(material, 0, false);
      expect(mock.oscillators.length + mock.bufferSources.length).toBeGreaterThan(
        beforeOsc + beforeSrc,
      );
    }

    // Verify primeLevel shifts knock pitch upward
    const idxLow = mock.oscillators.length;
    engine.playKnock('wax', 0, false);
    const freqLow = mock.oscillators[idxLow].frequency.calls[0].value;

    const idxHigh = mock.oscillators.length;
    engine.playKnock('wax', 3, false);
    const freqHigh = mock.oscillators[idxHigh].frequency.calls[0].value;
    expect(freqHigh).toBeGreaterThan(freqLow);

    // Verify isSurpriseHint adds extra overtone oscillators
    const countPlainBefore = mock.oscillators.length;
    engine.playKnock('chocolate', 1, false);
    const plainOscCount = mock.oscillators.length - countPlainBefore;

    const countHintBefore = mock.oscillators.length;
    engine.playKnock('chocolate', 1, true);
    const hintOscCount = mock.oscillators.length - countHintBefore;
    expect(hintOscCount).toBeGreaterThan(plainOscCount);
  });

  it('scales micro-crack pitch and fracture density upward with pressure01 across all materials', () => {
    const mock = createMockAudioContext({ initialState: 'running' });
    const engine = new AsmrAudioEngine({
      context: mock.context,
      random: () => 0.5,
    });

    for (const material of ALL_MATERIALS) {
      const lowSrcBefore = mock.bufferSources.length;
      const lowOscBefore = mock.oscillators.length;
      engine.playMicroCrack(material, 0.1);
      const lowBurstCount = mock.bufferSources.length - lowSrcBefore;
      const lowPitch = mock.oscillators[lowOscBefore].frequency.calls[0].value;

      const highSrcBefore = mock.bufferSources.length;
      const highOscBefore = mock.oscillators.length;
      engine.playMicroCrack(material, 0.95);
      const highBurstCount = mock.bufferSources.length - highSrcBefore;
      const highPitch = mock.oscillators[highOscBefore].frequency.calls[0].value;

      expect(highBurstCount).toBeGreaterThan(lowBurstCount);
      expect(highPitch).toBeGreaterThan(lowPitch);
    }
  });

  it('fires 10-18 staggered stereo shard bursts across 0-55ms in playShatter and shifts pitch with layerDepth', () => {
    const mock = createMockAudioContext({ initialState: 'running' });
    const engine = new AsmrAudioEngine({
      context: mock.context,
      random: createDeterministicRng(2027),
    });

    for (const material of ALL_MATERIALS) {
      const srcBefore = mock.bufferSources.length;
      const panBefore = mock.panners.length;
      engine.playShatter(material, 0.9, 0);

      // 1 central snap click + 10..18 staggered shard bursts
      const newSources = mock.bufferSources.slice(srcBefore);
      expect(newSources.length).toBeGreaterThanOrEqual(11);
      expect(newSources.length).toBeLessThanOrEqual(19);

      // All shard burst start times lie within [now, now + 55ms]
      for (const s of newSources) {
        const startAt = s.startedArgs[0] ?? 0;
        expect(startAt).toBeGreaterThanOrEqual(mock.context.currentTime);
        expect(startAt).toBeLessThanOrEqual(mock.context.currentTime + 0.056);
      }

      // Randomized stereo panning spreads across left and right
      const newPans = mock.panners.slice(panBefore).map((p) => p.pan.value);
      expect(newPans.some((p) => p < -0.1)).toBe(true);
      expect(newPans.some((p) => p > 0.1)).toBe(true);
    }

    // Check layerDepth pitch progression (matryoshka / multi-layer macaron)
    const deterministic = createMockAudioContext({ initialState: 'running' });
    const layeredEngine = new AsmrAudioEngine({
      context: deterministic.context,
      random: () => 0.5,
    });

    const d0Idx = deterministic.oscillators.length;
    layeredEngine.playShatter('sugar', 0.8, 0);
    const bodyFreqLayer0 = deterministic.oscillators[d0Idx].frequency.calls[0].value;

    const d3Idx = deterministic.oscillators.length;
    layeredEngine.playShatter('sugar', 0.8, 3);
    const bodyFreqLayer3 = deterministic.oscillators[d3Idx].frequency.calls[0].value;

    expect(bodyFreqLayer3).toBeGreaterThan(bodyFreqLayer0);
  });

  it('falls back cleanly when StereoPannerNode or DynamicsCompressorNode are unavailable', () => {
    const legacyMock = createMockAudioContext({
      initialState: 'running',
      withStereoPanner: false,
      withCompressor: false,
      withBiquadFilter: false,
    });
    const engine = new AsmrAudioEngine({
      context: legacyMock.context,
      random: createDeterministicRng(99),
    });

    expect(() => {
      engine.unlock();
      engine.playKnock('ceramic', 2, true);
      engine.playShatter('wax', 1.0, 2);
      engine.playCoreBurst('jelly');
      engine.playDuckSqueak(0.1);
      engine.playSqueegeeWipe();
      engine.playBlackHoleSwirl();
    }).not.toThrow();

    expect(legacyMock.panners.length).toBe(0);
    expect(legacyMock.bufferSources.length).toBeGreaterThan(10);
  });

  it('synthesizes distinct bursts for all 6 core textures', () => {
    const mock = createMockAudioContext({ initialState: 'running' });
    const engine = new AsmrAudioEngine({
      context: mock.context,
      random: createDeterministicRng(55),
    });

    for (const texture of ALL_CORE_TEXTURES) {
      const oscBefore = mock.oscillators.length;
      const srcBefore = mock.bufferSources.length;
      engine.playCoreBurst(texture);
      expect(mock.oscillators.length + mock.bufferSources.length).toBeGreaterThan(
        oscBefore + srcBefore,
      );
    }
  });

  it('rate-limits playSnowCrunch so rapid pointer kneading stays organic and never buzzes', () => {
    let fakeClockMs = 1000;
    const mock = createMockAudioContext({ initialState: 'running' });
    const engine = new AsmrAudioEngine({
      context: mock.context,
      nowMs: () => fakeClockMs,
      random: createDeterministicRng(321),
      snowCrunchCooldownMs: 45,
    });

    // First crunch always triggers (2..5 noise grains + 1..2 clicks)
    engine.playSnowCrunch(0.85, 'wax');
    const afterFirst = mock.bufferSources.length;
    expect(afterFirst).toBeGreaterThanOrEqual(3);
    expect(afterFirst).toBeLessThanOrEqual(7);

    // Rapid pointer ticks inside cooldown window (10ms, 25ms, 44ms) must be rate-limited
    fakeClockMs = 1010;
    engine.playSnowCrunch(0.9, 'wax');
    fakeClockMs = 1025;
    engine.playSnowCrunch(0.9, 'sugar');
    fakeClockMs = 1044;
    engine.playSnowCrunch(1.0, 'ice');
    expect(mock.bufferSources.length).toBe(afterFirst);

    // Once >= 45ms passes, next snow-crunch cluster fires
    fakeClockMs = 1045;
    engine.playSnowCrunch(0.7, 'sugar');
    expect(mock.bufferSources.length).toBeGreaterThan(afterFirst);

    // Verify all 6 materials play cleanly when spaced outside cooldown
    for (const material of ALL_MATERIALS) {
      fakeClockMs += 60;
      const before = mock.bufferSources.length;
      engine.playSnowCrunch(0.6, material);
      expect(mock.bufferSources.length).toBeGreaterThan(before);
    }
  });

  it('executes all special twist and UI ASMR sounds cleanly with expected musical behaviors', () => {
    const mock = createMockAudioContext({ initialState: 'running' });
    const engine = new AsmrAudioEngine({
      context: mock.context,
      random: () => 0.5,
    });

    // Bubble pop pitchBoost
    const b0 = mock.oscillators.length;
    engine.playBubblePop(0);
    const bubbleLowHz = mock.oscillators[b0].frequency.calls[0].value;

    const b1 = mock.oscillators.length;
    engine.playBubblePop(4);
    const bubbleHighHz = mock.oscillators[b1].frequency.calls[0].value;
    expect(bubbleHighHz).toBeGreaterThan(bubbleLowHz);

    // Duck squeak
    const d0 = mock.oscillators.length;
    engine.playDuckSqueak(0.2);
    expect(mock.oscillators.length).toBeGreaterThan(d0);

    // Stamp slam across all 4 grades ('hang' produces the richest chime fanfare)
    const gradeOscCounts: Record<RatingGrade, number> = {
      hang: 0,
      top: 0,
      elite: 0,
      npc: 0,
    };
    for (const grade of ALL_GRADES) {
      const before = mock.oscillators.length;
      engine.playStampSlam(grade);
      gradeOscCounts[grade] = mock.oscillators.length - before;
      expect(gradeOscCounts[grade]).toBeGreaterThan(0);
    }
    expect(gradeOscCounts.hang).toBeGreaterThan(gradeOscCounts.top);
    expect(gradeOscCounts.top).toBeGreaterThan(gradeOscCounts.elite);

    // Fever combo climbs along pentatonic scale
    const feverFreqs: number[] = [];
    for (let combo = 0; combo < 8; combo++) {
      const before = mock.oscillators.length;
      engine.playFeverPop(combo);
      feverFreqs.push(mock.oscillators[before].frequency.calls[0].value);
    }
    for (let i = 1; i < feverFreqs.length; i++) {
      expect(feverFreqs[i]).toBeGreaterThan(feverFreqs[i - 1]);
    }
    // Handles extreme / negative combo indexes safely
    expect(() => {
      engine.playFeverPop(-5);
      engine.playFeverPop(999);
    }).not.toThrow();

    // Squeegee wipe pans left-to-right
    const panBefore = mock.panners.length;
    engine.playSqueegeeWipe();
    const wipePanner = mock.panners[panBefore];
    expect(wipePanner.pan.calls[0].value).toBeLessThan(0);
    expect(wipePanner.pan.value).toBeGreaterThan(0);

    // Remaining twist & UI methods
    const methods: Array<() => void> = [
      () => engine.playBlindBoxPop(),
      () => engine.playBlackHoleSwirl(),
      () => engine.playFakeGlassCrack(),
      () => engine.playAlarmRing(),
      () => engine.playAlarmSilence(),
      () => engine.playWaxDip(),
    ];
    for (const fn of methods) {
      const beforeNodes = mock.oscillators.length + mock.bufferSources.length;
      fn();
      expect(mock.oscillators.length + mock.bufferSources.length).toBeGreaterThan(beforeNodes);
    }
  });

  it('aligns playBlackHoleSwirl suction sweep (~1.06s) and supernova detonation with the 1.1s visual vortex', () => {
    const mock = createMockAudioContext({ initialState: 'running' });
    const engine = new AsmrAudioEngine({
      context: mock.context,
      random: () => 0.5,
    });

    const baseTime = mock.context.currentTime;
    const srcBefore = mock.bufferSources.length;
    const oscBefore = mock.oscillators.length;

    engine.playBlackHoleSwirl();

    const swirlSources = mock.bufferSources.slice(srcBefore);
    expect(swirlSources.length).toBe(2); // Stage 1 pink suction + Stage 2 white supernova release

    const suctionSrc = swirlSources[0];
    const suctionStart = suctionSrc.startedArgs[0] ?? 0;
    const suctionOffset = suctionSrc.startedArgs[1] ?? 0;
    const suctionDur = suctionSrc.startedArgs[2] ?? 0;
    expect(suctionStart).toBeCloseTo(baseTime, 4);
    expect(suctionDur).toBeGreaterThanOrEqual(1.0);
    expect(suctionDur).toBeLessThanOrEqual(1.15);
    expect(suctionOffset + suctionDur).toBeLessThanOrEqual(suctionSrc.buffer?.duration ?? 0);

    const supernovaNoiseStart = swirlSources[1].startedArgs[0] ?? 0;
    expect(supernovaNoiseStart - baseTime).toBeCloseTo(1.06, 2);

    const newOscs = mock.oscillators.slice(oscBefore);
    // Supernova sub-boom starts at ~1.06s (after 2 Stage-1 drones)
    const supernovaBoom = newOscs[2];
    expect((supernovaBoom.startedAt ?? 0) - baseTime).toBeCloseTo(1.06, 2);
  });

  it('safely stops scheduling after dispose()', () => {
    const mock = createMockAudioContext({ initialState: 'running' });
    const engine = new AsmrAudioEngine({
      createContext: () => mock.context,
    });

    engine.unlock();
    engine.dispose();
    expect(mock.closeMock).toHaveBeenCalledTimes(1);
    expect(engine.unlock()).toBe(false);

    const before = mock.oscillators.length + mock.bufferSources.length;
    engine.playShatter('wax', 1.0);
    engine.playSnowCrunch(1.0, 'wax');
    expect(mock.oscillators.length + mock.bufferSources.length).toBe(before);
  });

  it('declares playback audioSession, resumes iOS interrupted contexts, and handles visibility transitions', () => {
    const mock = createMockAudioContext({ initialState: 'interrupted' as AudioContextState });
    const originalNav = globalThis.navigator;
    const fakeSession = { type: 'ambient' };
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: { audioSession: fakeSession },
    });

    try {
      const engine = new AsmrAudioEngine({
        createContext: () => mock.context,
        random: () => 0.5,
      });

      expect(engine.unlock()).toBe(true);
      expect(fakeSession.type).toBe('playback');
      expect(mock.resumeMock).toHaveBeenCalledTimes(1);

      // Simulate iOS returning to foreground after lock-screen interruption
      mock.setState('interrupted' as AudioContextState);
      engine.handleVisibilityChange(true);
      engine.handleVisibilityChange(false);
      expect(mock.resumeMock).toHaveBeenCalledTimes(2);
    } finally {
      Object.defineProperty(globalThis, 'navigator', {
        configurable: true,
        value: originalNav,
      });
    }
  });

  it('plays multi-flake stereo partial cracks across all 6 materials', () => {
    const mock = createMockAudioContext({ initialState: 'running' });
    const engine = new AsmrAudioEngine({
      context: mock.context,
      random: createDeterministicRng(99),
    });

    for (const mat of ALL_MATERIALS) {
      const srcBefore = mock.bufferSources.length;
      const oscBefore = mock.oscillators.length;
      engine.playPartialCrack(mat, 0.35, 0);
      expect(mock.bufferSources.length - srcBefore).toBeGreaterThanOrEqual(3);
      expect(mock.oscillators.length - oscBefore).toBeGreaterThanOrEqual(1);
    }
  });
});
