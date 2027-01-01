import { describe, expect, it, vi } from 'vitest';
import { AsmrAudioEngine } from '../audio/asmrAudio';
import { DanmakuDirector } from '../config/danmaku';
import type { DanmakuItem, DiyRecipe } from '../types/game';
import {
  SAVE_STORAGE_KEY,
  SquishyGameEngine,
  type StorageLike,
} from './gameState';

class MemoryStorage implements StorageLike {
  private readonly map = new Map<string, string>();
  public getItem(key: string): string | null {
    return this.map.has(key) ? (this.map.get(key) ?? null) : null;
  }
  public setItem(key: string, value: string): void {
    this.map.set(key, value);
  }
}

function createSilentAudio(): AsmrAudioEngine {
  return new AsmrAudioEngine({
    createContext: () => null,
    random: () => 0.42,
  });
}

function createSeededRng(seed = 1337): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

function stepFrames(engine: SquishyGameEngine, totalSeconds: number, dt = 0.02): void {
  const steps = Math.ceil(totalSeconds / dt);
  for (let i = 0; i < steps; i++) {
    engine.update(dt);
  }
}

function holdCenterUntil(
  engine: SquishyGameEngine,
  predicate: () => boolean,
  maxSeconds = 3.5,
  dt = 0.02
): boolean {
  const center = engine.getActiveCenter();
  engine.onPointerDown(center.x, center.y);
  const steps = Math.ceil(maxSeconds / dt);
  let reached = false;
  for (let i = 0; i < steps; i++) {
    engine.update(dt);
    if (predicate()) {
      reached = true;
      break;
    }
  }
  const endCenter = engine.getActiveCenter();
  engine.onPointerUp(endCenter.x, endCenter.y);
  return reached;
}

describe('SquishyGameEngine', () => {
  it('boots immediately with iconic blueberry_mousse ready to play on desktop and mobile layouts', () => {
    const storage = new MemoryStorage();
    const engine = new SquishyGameEngine({
      width: 1280,
      height: 800,
      audio: createSilentAudio(),
      danmaku: new DanmakuDirector(),
      storage,
      rng: createSeededRng(101),
    });

    const hud = engine.getHudSnapshot();
    const scene = engine.getRenderSnapshot();

    expect(hud.activeDef.id).toBe('blueberry_mousse');
    expect(hud.studioTheme).toBe('slate');
    expect(hud.phase).toBe('intact');
    expect(hud.trayDefs).toHaveLength(4);
    expect(hud.selectedTrayIndex).toBe(0);
    expect(hud.canStamp).toBe(false);
    expect(hud.unlockedCount).toBe(0);
    expect(hud.totalCatalogCount).toBe(24);
    expect(scene.softbody.nodes.length).toBeGreaterThanOrEqual(16);
    expect(scene.shellPlates.length).toBeGreaterThanOrEqual(12);

    // Responsive check on mobile portrait 390x844
    engine.resize(390, 844);
    const mobileCenter = engine.getActiveCenter();
    const mobileRadii = engine.getActiveRadii();
    expect(mobileCenter.x).toBeCloseTo(195, 1);
    expect(mobileCenter.y).toBeGreaterThan(150);
    expect(mobileCenter.y).toBeLessThan(660);
    expect(mobileRadii.rx).toBeGreaterThan(40);
    expect(mobileRadii.rx).toBeLessThan(185);
  });

  it('executes quick tap knock, increments knockPrimeCount up to 5, and emits twist clues on 2nd knock', () => {
    const audio = createSilentAudio();
    const playKnockSpy = vi.spyOn(audio, 'playKnock');
    const playAlarmSpy = vi.spyOn(audio, 'playAlarmRing');
    const danmakuFeed: DanmakuItem[] = [];

    const engine = new SquishyGameEngine({
      width: 1000,
      height: 750,
      audio,
      danmaku: new DanmakuDirector(),
      storage: new MemoryStorage(),
      rng: createSeededRng(202),
      callbacks: {
        onDanmaku: (item) => danmakuFeed.push(item),
      },
    });

    const center = engine.getActiveCenter();
    for (let i = 1; i <= 6; i++) {
      engine.onPointerDown(center.x, center.y);
      engine.onPointerUp(center.x, center.y);
      const hud = engine.getHudSnapshot();
      expect(hud.knockPrimeCount).toBe(Math.min(5, i));
    }

    expect(playKnockSpy).toHaveBeenCalledTimes(6);
    const sceneAfterKnock = engine.getRenderSnapshot();
    expect(sceneAfterKnock.knockRipples.length).toBeGreaterThan(0);
    expect(sceneAfterKnock.faceMood).toBe('blush');
    expect(engine.getHudSnapshot().score).toBeGreaterThan(0);

    // Switch to alarm_clock twist and knock twice -> alarm ring + knockHint clue
    engine.pickFromCollection('alarm_clock');
    danmakuFeed.length = 0;
    const clockCenter = engine.getActiveCenter();
    engine.onPointerDown(clockCenter.x, clockCenter.y);
    engine.onPointerUp(clockCenter.x, clockCenter.y);
    engine.onPointerDown(clockCenter.x, clockCenter.y);
    engine.onPointerUp(clockCenter.x, clockCenter.y);

    expect(playAlarmSpy).toHaveBeenCalledTimes(2);
    const clockHint = engine.getHudSnapshot().activeDef.knockHint;
    expect(danmakuFeed.some((d) => d.text === clockHint)).toBe(true);
  });

  it('builds pressure on sustained press, generates cracks, shatters single-layer squishy, and unlocks collection', () => {
    const audio = createSilentAudio();
    const microCrackSpy = vi.spyOn(audio, 'playMicroCrack');
    const shatterSpy = vi.spyOn(audio, 'playShatter');
    const coreBurstSpy = vi.spyOn(audio, 'playCoreBurst');
    const storage = new MemoryStorage();

    const engine = new SquishyGameEngine({
      width: 1024,
      height: 768,
      audio,
      danmaku: new DanmakuDirector(),
      storage,
      rng: createSeededRng(303),
    });

    const center = engine.getActiveCenter();
    // Prime with 2 knocks first
    engine.onPointerDown(center.x, center.y);
    engine.onPointerUp(center.x, center.y);
    engine.onPointerDown(center.x, center.y);
    engine.onPointerUp(center.x, center.y);

    // Press and hold until mid-cracking
    engine.onPointerDown(center.x, center.y);
    stepFrames(engine, 0.34, 0.02);

    const midScene = engine.getRenderSnapshot();
    expect(midScene.phase).toBe('cracking');
    expect(midScene.pressPressure).toBeGreaterThan(0.15);
    expect(midScene.cracks.length).toBeGreaterThan(0);
    expect(microCrackSpy).toHaveBeenCalled();

    // Continue holding until final shatter
    for (let i = 0; i < 80 && engine.getHudSnapshot().phase !== 'shattered'; i++) {
      engine.update(0.02);
    }
    engine.onPointerUp(center.x, center.y);

    const finalHud = engine.getHudSnapshot();
    const finalScene = engine.getRenderSnapshot();

    expect(finalHud.phase).toBe('shattered');
    expect(finalHud.canStamp).toBe(true);
    expect(finalHud.lastCrispness).toBeGreaterThanOrEqual(78);
    expect(finalHud.lastCrispness).toBeLessThanOrEqual(100);
    expect(finalHud.unlockedCount).toBe(1);
    expect(finalHud.totalSmashed).toBe(1);
    expect(finalHud.feverGauge).toBeGreaterThanOrEqual(18);
    expect(finalScene.shards.length).toBeGreaterThanOrEqual(16);
    expect(finalScene.gooSplats.length).toBeGreaterThanOrEqual(4);
    expect(finalScene.particles.length).toBeGreaterThan(10);
    expect(shatterSpy).toHaveBeenCalledWith('wax', expect.any(Number), 0);
    expect(coreBurstSpy).toHaveBeenCalledWith('jam');

    // Verify saved to storage
    const savedRaw = storage.getItem(SAVE_STORAGE_KEY);
    expect(savedRaw).toBeTruthy();
    const parsed = JSON.parse(savedRaw as string) as {
      records: Record<string, { count: number }>;
    };
    expect(parsed.records['blueberry_mousse']?.count).toBe(1);
  });

  it('peels multi-layer squishies (macaron 3 layers & matryoshka 5 layers) layer by layer before revealing core', () => {
    const audio = createSilentAudio();
    const shatterSpy = vi.spyOn(audio, 'playShatter');

    const engine = new SquishyGameEngine({
      width: 1024,
      height: 768,
      audio,
      danmaku: new DanmakuDirector(),
      storage: new MemoryStorage(),
      rng: createSeededRng(404),
    });

    // 1. 3-Layer Macaron
    engine.pickFromCollection('macaron');
    expect(engine.getHudSnapshot().totalLayers).toBe(3);

    expect(
      holdCenterUntil(engine, () => engine.getHudSnapshot().activeLayerIndex === 1)
    ).toBe(true);
    expect(engine.getHudSnapshot().phase).toBe('cracking');
    expect(engine.getRenderSnapshot().shards.length).toBeGreaterThan(0);
    expect(engine.getRenderSnapshot().gooSplats.length).toBe(0);

    expect(
      holdCenterUntil(engine, () => engine.getHudSnapshot().activeLayerIndex === 2)
    ).toBe(true);
    expect(engine.getHudSnapshot().phase).toBe('cracking');
    expect(engine.getRenderSnapshot().gooSplats.length).toBe(0);

    expect(
      holdCenterUntil(engine, () => engine.getHudSnapshot().phase === 'shattered')
    ).toBe(true);
    expect(engine.getRenderSnapshot().gooSplats.length).toBeGreaterThan(0);

    // 2. 5-Layer Matryoshka
    shatterSpy.mockClear();
    engine.pickFromCollection('matryoshka');
    expect(engine.getHudSnapshot().totalLayers).toBe(5);

    for (let nextLayer = 1; nextLayer <= 4; nextLayer++) {
      expect(
        holdCenterUntil(
          engine,
          () => engine.getHudSnapshot().activeLayerIndex === nextLayer
        )
      ).toBe(true);
      expect(engine.getHudSnapshot().phase).toBe('cracking');
    }

    expect(
      holdCenterUntil(engine, () => engine.getHudSnapshot().phase === 'shattered')
    ).toBe(true);

    // Should have fired shatter for depths 0, 1, 2, 3, 4
    expect(shatterSpy).toHaveBeenCalledTimes(5);
    expect(shatterSpy.mock.calls.map((c) => c[2])).toEqual([0, 1, 2, 3, 4]);
  });

  it('triggers fakeCrack on retro_brick first press and shatters into prism gems on second press', () => {
    const audio = createSilentAudio();
    const fakeGlassSpy = vi.spyOn(audio, 'playFakeGlassCrack');
    const shatterSpy = vi.spyOn(audio, 'playShatter');

    const engine = new SquishyGameEngine({
      width: 1024,
      height: 768,
      audio,
      danmaku: new DanmakuDirector(),
      storage: new MemoryStorage(),
      rng: createSeededRng(505),
    });

    engine.pickFromCollection('retro_brick');

    // First full press -> triggers fake tempered-glass screen crack, does NOT shatter yet
    expect(
      holdCenterUntil(engine, () => engine.getRenderSnapshot().fakeCrack.active)
    ).toBe(true);

    const afterFirst = engine.getRenderSnapshot();
    expect(afterFirst.fakeCrack.active).toBe(true);
    expect(afterFirst.fakeCrack.segments.length).toBeGreaterThan(15);
    expect(afterFirst.phase).not.toBe('shattered');
    expect(afterFirst.pressPressure).toBeGreaterThan(0.2);
    expect(fakeGlassSpy).toHaveBeenCalledTimes(1);
    expect(shatterSpy).not.toHaveBeenCalled();

    // Second full press -> shatters retro_brick cleanly & clears fake crack!
    expect(
      holdCenterUntil(engine, () => engine.getHudSnapshot().phase === 'shattered')
    ).toBe(true);

    const afterSecond = engine.getRenderSnapshot();
    expect(afterSecond.phase).toBe('shattered');
    expect(afterSecond.fakeCrack.active).toBe(false);
    expect(shatterSpy).toHaveBeenCalledTimes(1);
    expect(engine.getCollectionRecords()['retro_brick']?.count).toBe(1);
  });

  it('spawns scurrying ducklings on custard_bun burst and squeaks when poked', () => {
    const audio = createSilentAudio();
    const squeakSpy = vi.spyOn(audio, 'playDuckSqueak');

    const engine = new SquishyGameEngine({
      width: 1024,
      height: 768,
      audio,
      danmaku: new DanmakuDirector(),
      storage: new MemoryStorage(),
      rng: createSeededRng(606),
    });

    engine.pickFromCollection('custard_bun');
    expect(
      holdCenterUntil(engine, () => engine.getHudSnapshot().phase === 'shattered')
    ).toBe(true);

    const scene = engine.getRenderSnapshot();
    expect(scene.ducklings).toHaveLength(8);

    // Step briefly so hitstop clears and ducklings scatter
    stepFrames(engine, 0.2, 0.02);
    const targetDuck = engine.getRenderSnapshot().ducklings[0];
    const scoreBefore = engine.getHudSnapshot().score;
    squeakSpy.mockClear();

    engine.onPointerDown(targetDuck.x, targetDuck.y);
    engine.onPointerUp(targetDuck.x, targetDuck.y);

    expect(squeakSpy).toHaveBeenCalledTimes(1);
    expect(engine.getHudSnapshot().score).toBe(scoreBefore + 35);
    const pokedDuck = engine
      .getRenderSnapshot()
      .ducklings.find((d) => d.id === targetDuck.id);
    expect(pokedDuck?.squeakTimer).toBeGreaterThan(0.5);
  });

  it('activates runaway_bear at 0.55 pressure, scurries across mat, and shatters when caught', () => {
    const engine = new SquishyGameEngine({
      width: 1024,
      height: 768,
      audio: createSilentAudio(),
      danmaku: new DanmakuDirector(),
      storage: new MemoryStorage(),
      rng: createSeededRng(616),
    });

    engine.pickFromCollection('gummy_bear');
    expect(
      holdCenterUntil(engine, () => engine.getRenderSnapshot().runawayBear.active)
    ).toBe(true);

    const beforeMove = engine.getRenderSnapshot().runawayBear;
    stepFrames(engine, 0.25, 0.02);
    const afterMove = engine.getRenderSnapshot().runawayBear;
    expect(afterMove.active).toBe(true);
    expect(afterMove.legsPhase).toBeGreaterThan(beforeMove.legsPhase);
    expect(
      Math.hypot(afterMove.offsetX - beforeMove.offsetX, afterMove.offsetY - beforeMove.offsetY)
    ).toBeGreaterThan(10);

    // Chase & press right on the moving bear to catch and shatter it!
    const bearCenter = engine.getActiveCenter();
    engine.onPointerDown(bearCenter.x, bearCenter.y);
    for (let i = 0; i < 120 && engine.getHudSnapshot().phase !== 'shattered'; i++) {
      const live = engine.getActiveCenter();
      engine.onPointerMove(live.x, live.y);
      engine.update(0.02);
    }
    engine.onPointerUp();

    expect(engine.getHudSnapshot().phase).toBe('shattered');
    expect(engine.getRenderSnapshot().runawayBear.active).toBe(false);
  });

  it('pops floating helium bubbles from bubblegum and runs black_hole pull -> supernova sequence', () => {
    const audio = createSilentAudio();
    const bubblePopSpy = vi.spyOn(audio, 'playBubblePop');
    const blackHoleSpy = vi.spyOn(audio, 'playBlackHoleSwirl');

    const engine = new SquishyGameEngine({
      width: 1024,
      height: 768,
      audio,
      danmaku: new DanmakuDirector(),
      storage: new MemoryStorage(),
      rng: createSeededRng(626),
    });

    // Helium bubbles
    engine.pickFromCollection('bubblegum');
    expect(
      holdCenterUntil(engine, () => engine.getHudSnapshot().phase === 'shattered')
    ).toBe(true);
    stepFrames(engine, 0.1, 0.02);
    const bubble = engine.getRenderSnapshot().particles.find((p) => p.poppable);
    expect(bubble).toBeDefined();

    const beforePopScore = engine.getHudSnapshot().score;
    engine.onPointerDown(bubble!.x, bubble!.y);
    engine.onPointerUp(bubble!.x, bubble!.y);
    expect(bubblePopSpy).toHaveBeenCalledTimes(1);
    expect(engine.getHudSnapshot().score).toBe(beforePopScore + 50);

    // Black Hole vortex -> supernova -> decay
    engine.pickFromCollection('blueberry_mousse');
    expect(
      holdCenterUntil(engine, () => engine.getHudSnapshot().phase === 'shattered')
    ).toBe(true);
    expect(blackHoleSpy).toHaveBeenCalledTimes(1);
    expect(engine.getRenderSnapshot().blackHolePulse).toBeGreaterThan(0);

    stepFrames(engine, 1.35, 0.02);
    // Supernova exploded and aura is decaying
    expect(engine.getRenderSnapshot().blackHolePulse).toBeGreaterThan(0);
    stepFrames(engine, 1.2, 0.02);
    expect(engine.getRenderSnapshot().blackHolePulse).toBe(0);
  });

  it('increases kneadProgress and score with snow-crunch ASMR during Stage 3 kneading', () => {
    const audio = createSilentAudio();
    const snowCrunchSpy = vi.spyOn(audio, 'playSnowCrunch');

    const engine = new SquishyGameEngine({
      width: 1024,
      height: 768,
      audio,
      danmaku: new DanmakuDirector(),
      storage: new MemoryStorage(),
      rng: createSeededRng(707),
    });

    expect(
      holdCenterUntil(engine, () => engine.getHudSnapshot().phase === 'shattered')
    ).toBe(true);
    stepFrames(engine, 0.1, 0.02);

    const center = engine.getActiveCenter();
    const scoreBefore = engine.getHudSnapshot().score;
    const kneadBefore = engine.getRenderSnapshot().softbody.kneadProgress;

    engine.onPointerDown(center.x - 24, center.y);
    for (let i = 0; i < 16; i++) {
      const angle = (i / 16) * Math.PI * 2;
      engine.onPointerMove(
        center.x + Math.cos(angle) * 42,
        center.y + Math.sin(angle) * 32
      );
      engine.update(0.02);
    }
    engine.onPointerUp(center.x, center.y);

    expect(engine.getHudSnapshot().phase).toBe('kneading');
    expect(engine.getRenderSnapshot().softbody.kneadProgress).toBeGreaterThan(kneadBefore);
    expect(engine.getHudSnapshot().score).toBeGreaterThan(scoreBefore);
    expect(snowCrunchSpy).toHaveBeenCalled();
  });

  it('sweeps away shards, splats, ducklings, and stamp cleanly with the candy squeegee', () => {
    const audio = createSilentAudio();
    const squeegeeSpy = vi.spyOn(audio, 'playSqueegeeWipe');

    const engine = new SquishyGameEngine({
      width: 1024,
      height: 768,
      audio,
      danmaku: new DanmakuDirector(),
      storage: new MemoryStorage(),
      rng: createSeededRng(808),
    });

    engine.pickFromCollection('custard_bun');
    expect(
      holdCenterUntil(engine, () => engine.getHudSnapshot().phase === 'shattered')
    ).toBe(true);
    engine.stampRating('hang');

    expect(engine.getRenderSnapshot().shards.length).toBeGreaterThan(0);
    expect(engine.getRenderSnapshot().gooSplats.length).toBeGreaterThan(0);
    expect(engine.getRenderSnapshot().ducklings.length).toBeGreaterThan(0);
    expect(engine.getRenderSnapshot().stamp).not.toBeNull();
    expect(engine.getHudSnapshot().canCleanDesk).toBe(true);

    engine.triggerSqueegee();
    expect(squeegeeSpy).toHaveBeenCalledTimes(1);
    expect(engine.getRenderSnapshot().squeegee.active).toBe(true);

    stepFrames(engine, 0.9, 0.02);

    const cleanScene = engine.getRenderSnapshot();
    expect(cleanScene.squeegee.active).toBe(false);
    expect(cleanScene.shards).toHaveLength(0);
    expect(cleanScene.gooSplats).toHaveLength(0);
    expect(cleanScene.ducklings).toHaveLength(0);
    expect(cleanScene.stamp).toBeNull();
    expect(engine.getHudSnapshot().canCleanDesk).toBe(false);
  });

  it('runs 10-second Fever Rush: spawns bouncing candies, swipe pops boost combo/score, and exits cleanly', () => {
    const audio = createSilentAudio();
    const feverPopSpy = vi.spyOn(audio, 'playFeverPop');

    const engine = new SquishyGameEngine({
      width: 1024,
      height: 768,
      audio,
      danmaku: new DanmakuDirector(),
      storage: new MemoryStorage(),
      rng: createSeededRng(909),
    });

    // Cannot trigger before gauge reaches 100 without force
    expect(engine.triggerFever()).toBe(false);
    expect(engine.triggerFever(true)).toBe(true);

    const startHud = engine.getHudSnapshot();
    const startScene = engine.getRenderSnapshot();
    expect(startHud.feverActive).toBe(true);
    expect(startHud.feverTimeLeft).toBeGreaterThan(9);
    expect(startScene.feverCandies.length).toBeGreaterThanOrEqual(10);

    // Swipe right through the first 3 candies
    const targets = startScene.feverCandies.slice(0, 3);
    const scoreBefore = startHud.score;
    engine.onPointerDown(targets[0].x, targets[0].y);
    engine.onPointerMove(targets[1].x, targets[1].y);
    engine.onPointerMove(targets[2].x, targets[2].y);
    engine.onPointerUp(targets[2].x, targets[2].y);

    expect(engine.getRenderSnapshot().feverCombo).toBeGreaterThanOrEqual(3);
    expect(engine.getHudSnapshot().score).toBeGreaterThan(scoreBefore);
    expect(feverPopSpy).toHaveBeenCalledWith(0);
    expect(feverPopSpy).toHaveBeenCalledWith(1);
    expect(feverPopSpy).toHaveBeenCalledWith(2);

    // Advance past 10 seconds -> Fever finishes cleanly
    stepFrames(engine, 10.4, 0.05);
    expect(engine.getHudSnapshot().feverActive).toBe(false);
    expect(engine.getHudSnapshot().feverGauge).toBe(0);
    expect(engine.getRenderSnapshot().feverCandies).toHaveLength(0);
  });

  it('persists rating stamp to storage and spawns custom DIY creations including secret combo mutations', () => {
    const storage = new MemoryStorage();
    const audio = createSilentAudio();
    const stampSpy = vi.spyOn(audio, 'playStampSlam');
    const toasts: string[] = [];

    const engine = new SquishyGameEngine({
      width: 1024,
      height: 768,
      audio,
      danmaku: new DanmakuDirector(),
      storage,
      rng: createSeededRng(1010),
      callbacks: {
        onToast: (text) => toasts.push(text),
      },
    });

    // Cannot stamp before bursting
    expect(engine.stampRating('hang')).toBe(false);

    // Shatter butter_stick & stamp 'hang'
    expect(
      holdCenterUntil(engine, () => engine.getHudSnapshot().phase === 'shattered')
    ).toBe(true);
    const feverBeforeStamp = engine.getHudSnapshot().feverGauge;
    expect(engine.stampRating('hang')).toBe(true);
    expect(stampSpy).toHaveBeenCalledWith('hang');
    expect(engine.getHudSnapshot().currentRating).toBe('hang');
    expect(engine.getHudSnapshot().feverGauge).toBe(Math.min(100, feverBeforeStamp + 10));

    // Re-stamping changes rating without farming extra Fever gauge
    const feverAfterFirstStamp = engine.getHudSnapshot().feverGauge;
    expect(engine.stampRating('top')).toBe(true);
    expect(engine.getHudSnapshot().currentRating).toBe('top');
    expect(engine.getHudSnapshot().feverGauge).toBe(feverAfterFirstStamp);

    // Fresh engine booted from same storage restores collection & rating!
    const restored = new SquishyGameEngine({
      width: 1024,
      height: 768,
      audio: createSilentAudio(),
      danmaku: new DanmakuDirector(),
      storage,
      rng: createSeededRng(1011),
    });
    expect(restored.getUnlockedCount()).toBe(1);
    expect(restored.getHudSnapshot().totalSmashed).toBe(1);
    expect(restored.getCollectionRecords()['blueberry_mousse']?.rating).toBe('top');

    // DIY Smash with Golden Tycoon secret combo mutation!
    const secretRecipe: DiyRecipe = {
      shape: 'golden_pie',
      coreId: 'mango_lava',
      layerColors: ['#FFD13B'],
      material: 'pastry',
      topping: 'gold_leaf',
      customName: '',
    };
    engine.setMode('diy');
    const created = engine.smashCustomRecipe(secretRecipe);

    expect(created.isCustom).toBe(true);
    expect(created.twist).toBe('gold_slips');
    expect(engine.getHudSnapshot().mode).toBe('blindbox');
    expect(engine.getHudSnapshot().activeDef.id).toBe(created.id);
    expect(toasts.some((t) => t.includes('隐藏变异'))).toBe(true);

    // Player can immediately smash the custom DIY creation
    expect(
      holdCenterUntil(engine, () => engine.getHudSnapshot().phase === 'shattered')
    ).toBe(true);
    expect(engine.getRenderSnapshot().particles.some((p) => p.shape === 'slip')).toBe(true);
  });

  it('does not re-grab runaway_bear or skip fake_screen_crack on pointer jitter, and clears fakeCrack via squeegee', () => {
    const engine = new SquishyGameEngine({
      width: 1024,
      height: 768,
      audio: createSilentAudio(),
      danmaku: new DanmakuDirector(),
      storage: new MemoryStorage(),
      rng: createSeededRng(1111),
    });

    // 1. Runaway bear: keep physical mouse held & jitter 2px after escape -> must NOT re-grab!
    engine.pickFromCollection('gummy_bear');
    const c1 = engine.getActiveCenter();
    engine.onPointerDown(c1.x, c1.y);
    for (let i = 0; i < 60 && !engine.getRenderSnapshot().runawayBear.active; i++) {
      engine.update(0.02);
    }
    expect(engine.getRenderSnapshot().runawayBear.active).toBe(true);
    expect(engine.getRenderSnapshot().pointerDown).toBe(false);

    // Simulate 2px finger jitter while physically still pressing mouse button
    engine.onPointerMove(c1.x + 2, c1.y - 1);
    stepFrames(engine, 0.25, 0.02);
    const bearAfterJitter = engine.getRenderSnapshot();
    expect(bearAfterJitter.pointerDown).toBe(false);
    expect(bearAfterJitter.pressPressure).toBe(0);
    expect(
      Math.hypot(bearAfterJitter.runawayBear.offsetX, bearAfterJitter.runawayBear.offsetY)
    ).toBeGreaterThan(15);

    // 2. Retro brick: 1st breakthrough triggers fakeCrack & releases grip so jitter won't shatter it
    engine.pickFromCollection('retro_brick');
    const c2 = engine.getActiveCenter();
    engine.onPointerDown(c2.x, c2.y);
    for (let i = 0; i < 80 && !engine.getRenderSnapshot().fakeCrack.active; i++) {
      engine.update(0.02);
    }
    expect(engine.getRenderSnapshot().fakeCrack.active).toBe(true);
    expect(engine.getRenderSnapshot().pointerDown).toBe(false);
    expect(engine.getHudSnapshot().canCleanDesk).toBe(true);

    // Jitter & wait -> must remain unshattered and pressure relaxes cleanly
    engine.onPointerMove(c2.x + 3, c2.y + 2);
    stepFrames(engine, 0.5, 0.02);
    expect(engine.getHudSnapshot().phase).not.toBe('shattered');
    expect(engine.getRenderSnapshot().pressPressure).toBe(0);

    // Rescale fakeCrack cleanly on resize
    const origX = engine.getRenderSnapshot().fakeCrack.originX;
    engine.resize(512, 384);
    expect(engine.getRenderSnapshot().fakeCrack.originX).toBeCloseTo(origX * 0.5, 1);

    // Squeegee clears fakeCrack visually, while 2nd press still shatters retro_brick!
    engine.triggerSqueegee();
    stepFrames(engine, 0.9, 0.02);
    expect(engine.getRenderSnapshot().fakeCrack.active).toBe(false);

    expect(
      holdCenterUntil(engine, () => engine.getHudSnapshot().phase === 'shattered')
    ).toBe(true);
  });

  it('pauses simulation while modals are open and cleanly ends Fever when picking a squishy', () => {
    const engine = new SquishyGameEngine({
      width: 1024,
      height: 768,
      audio: createSilentAudio(),
      danmaku: new DanmakuDirector(),
      storage: new MemoryStorage(),
      rng: createSeededRng(1212),
    });

    engine.triggerFever(true);
    const timerBefore = engine.getHudSnapshot().feverTimeLeft;
    const targetCandy = engine.getRenderSnapshot().feverCandies[0];

    // Open Collection modal -> simulation & Fever timer pause, pointer moves do NOT pop candies
    engine.setMode('collection');
    stepFrames(engine, 2.0, 0.05);
    engine.onPointerMove(targetCandy.x, targetCandy.y);

    expect(engine.getHudSnapshot().feverTimeLeft).toBe(timerBefore);
    expect(engine.getRenderSnapshot().feverCombo).toBe(0);

    // Explicitly picking a squishy during Fever ends Fever cleanly
    engine.pickFromCollection('apple');
    expect(engine.getHudSnapshot().mode).toBe('blindbox');
    expect(engine.getHudSnapshot().feverActive).toBe(false);
    expect(engine.getRenderSnapshot().feverCandies).toHaveLength(0);
    expect(engine.getHudSnapshot().activeDef.id).toBe('apple');
  });

  it('cracks and detaches shell plates piece-by-piece on short press, tap, and drag, marbles core while kneading, and toggles studio theme', () => {
    const audio = createSilentAudio();
    const partialCrackSpy = vi.spyOn(audio, 'playPartialCrack');

    const engine = new SquishyGameEngine({
      width: 1280,
      height: 800,
      audio,
      danmaku: new DanmakuDirector(),
      storage: new MemoryStorage(),
      rng: createSeededRng(2027),
    });

    // 1. Toggle studio theme between slate and cream
    expect(engine.getHudSnapshot().studioTheme).toBe('slate');
    expect(engine.toggleTheme()).toBe('cream');
    expect(engine.getRenderSnapshot().studioTheme).toBe('cream');
    expect(engine.toggleTheme()).toBe('slate');

    const center = engine.getActiveCenter();

    // 2. Short press chips off first 2 Voronoi shell plates while leaving the rest partially intact!
    engine.onPointerDown(center.x - 15, center.y - 10);
    stepFrames(engine, 0.3, 0.02);
    engine.onPointerUp(center.x - 15, center.y - 10);

    const afterFirstChip = engine.getRenderSnapshot();
    expect(afterFirstChip.phase).toBe('cracking');
    expect(afterFirstChip.brokenShellRatio).toBeGreaterThan(0);
    expect(afterFirstChip.brokenShellRatio).toBeLessThan(1);
    expect(afterFirstChip.shards.length).toBeGreaterThanOrEqual(1);
    expect(afterFirstChip.shards[0].spriteUrl).toContain('blueberry_mousse.webp');
    expect(afterFirstChip.shellPlates.some((p) => p.broken)).toBe(true);
    expect(afterFirstChip.shellPlates.some((p) => !p.broken && p.cracked)).toBe(true);
    expect(partialCrackSpy).toHaveBeenCalled();

    // 3. Quick tap after first break immediately chips off more plates right where tapped!
    const ratioBeforeTap = afterFirstChip.brokenShellRatio;
    engine.onPointerDown(center.x + 28, center.y + 18);
    engine.onPointerUp(center.x + 28, center.y + 18);
    expect(engine.getRenderSnapshot().brokenShellRatio).toBeGreaterThan(ratioBeforeTap);

    // 4. Dragging across remaining shell peels more plates until final shatter
    engine.onPointerDown(center.x - 50, center.y);
    for (let step = 1; step <= 14 && engine.getHudSnapshot().phase !== 'shattered'; step++) {
      engine.onPointerMove(center.x - 50 + step * 10, center.y + Math.sin(step) * 28);
      engine.update(0.05);
    }
    engine.onPointerUp(center.x + 40, center.y);
    expect(['shattered', 'kneading']).toContain(engine.getHudSnapshot().phase);

    // 5. Kneading increases dough marbling (marbleMix)
    const mixBefore = engine.getRenderSnapshot().marbleMix;
    engine.onPointerDown(center.x, center.y);
    for (let i = 1; i <= 8; i++) {
      engine.onPointerMove(center.x + Math.cos(i) * 45, center.y + Math.sin(i) * 45);
      engine.update(0.02);
    }
    engine.onPointerUp(center.x, center.y);
    expect(engine.getRenderSnapshot().marbleMix).toBeGreaterThan(mixBefore);
  });
});
