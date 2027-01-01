import { AsmrAudioEngine, asmrAudio } from '../audio/asmrAudio';
import { DanmakuDirector, danmakuDirector } from '../config/danmaku';
import { buildCustomSquishy, detectSecretCombo } from '../config/diyRecipes';
import {
  getSquishyById,
  RATING_META,
  rollBlindBoxPack,
  SQUISHY_CATALOG,
} from '../config/squishyCatalog';
import {
  applyBlackHoleVortex,
  applySqueegeeSweep,
  createGooSplats,
  pokeDuckling,
  spawnCoreBurstParticles,
  spawnDucklings,
  stepDucklings,
  stepParticles,
  stepShards,
} from './particles';
import {
  applyImpulsePop,
  applyKneadDrag,
  applyPressForce,
  createSoftbody,
  stepSoftbody,
} from './softbody';
import {
  detachPlateAsShard,
  findPlatesNearPoint,
  generateCrackBranch,
  generateFakeScreenCracks,
  generateShatterShards,
  generateShellPlates,
  subdividePlate,
} from './voronoi';
import type {
  CollectionRecord,
  CrackSegment,
  DanmakuItem,
  DiyRecipe,
  DucklingEntity,
  FaceMood,
  FakeCrackOverlay,
  FeverCandy,
  FloatingCallout,
  GameMode,
  GooSplat,
  KnockRipple,
  Point2D,
  RatingGrade,
  RenderSceneSnapshot,
  RunawayBearState,
  ShardPolygon,
  ShellLayerSpec,
  ShellMaterial,
  ShellPlate,
  SoftbodyState,
  SparkleParticle,
  SqueegeeState,
  SquishyDef,
  SquishyPhase,
  StampImprint,
  StudioTheme,
} from '../types/game';

export const SAVE_STORAGE_KEY = 'crispy_squishy_save_v1';

const TRAY_SIZE = 4;
const FEVER_DURATION_SEC = 10;
const MAX_GOO_SPLATS = 28;
const MAX_PARTICLES = 240;
const MAX_DUCKLINGS = 14;
const MAX_CALLOUTS = 16;

export interface UiHudSnapshot {
  mode: GameMode;
  studioTheme: StudioTheme;
  zenMode: boolean;
  muted: boolean;
  danmakuEnabled: boolean;
  score: number;
  combo: number;
  feverGauge: number; // 0..100
  feverActive: boolean;
  feverTimeLeft: number; // seconds
  activeDef: SquishyDef;
  phase: SquishyPhase;
  activeLayerIndex: number;
  totalLayers: number;
  pressPressure: number; // 0..1
  brokenPercent: number; // 0..100
  knockPrimeCount: number;
  lastCrispness: number; // 0..100
  currentRating?: RatingGrade;
  canStamp: boolean;
  canCleanDesk: boolean;
  trayDefs: SquishyDef[];
  selectedTrayIndex: number;
  unlockedCount: number;
  totalCatalogCount: number;
  totalSmashed: number;
  hintText: string;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface SquishyEngineCallbacks {
  onDanmaku?: (item: DanmakuItem) => void;
  onToast?: (text: string, tone?: 'dopamine' | 'twist' | 'info') => void;
  onCollectionChange?: (
    records: Record<string, CollectionRecord>,
    unlockedCount: number
  ) => void;
}

export interface SquishyEngineOptions {
  width?: number;
  height?: number;
  audio?: AsmrAudioEngine;
  danmaku?: DanmakuDirector;
  storage?: StorageLike | null;
  rng?: () => number;
  now?: () => number;
  vibrate?: (pattern: number | number[]) => void;
  callbacks?: SquishyEngineCallbacks;
}

interface PersistedSaveData {
  version: number;
  records: Record<string, CollectionRecord>;
  totalSmashed: number;
  bestScore: number;
}

interface FeverCandyPaletteItem {
  color: string;
  coreColor: string;
  highlightColor: string;
  material: ShellMaterial;
  shape: FeverCandy['shape'];
}

const FEVER_CANDY_PALETTE: readonly FeverCandyPaletteItem[] = [
  {
    color: '#FF7EB6',
    coreColor: '#FFE066',
    highlightColor: '#FFE0F0',
    material: 'sugar',
    shape: 'pill',
  },
  {
    color: '#64DFC8',
    coreColor: '#FF5D9E',
    highlightColor: '#DCFFF8',
    material: 'ice',
    shape: 'gem',
  },
  {
    color: '#FFE066',
    coreColor: '#FF6B9D',
    highlightColor: '#FFFBE0',
    material: 'wax',
    shape: 'star',
  },
  {
    color: '#B892FF',
    coreColor: '#72EFDD',
    highlightColor: '#F1E8FF',
    material: 'sugar',
    shape: 'circle',
  },
  {
    color: '#FFA94D',
    coreColor: '#FFF3BF',
    highlightColor: '#FFEAD1',
    material: 'pastry',
    shape: 'pill',
  },
  {
    color: '#74C0FC',
    coreColor: '#FF85C0',
    highlightColor: '#E7F5FF',
    material: 'ice',
    shape: 'gem',
  },
];

const MATERIAL_KNOCK_CALLOUT: Record<ShellMaterial, string> = {
  wax: '哒哒! +脆度',
  sugar: '叮叮! +脆度',
  pastry: '沙沙! +脆度',
  ice: '咔棱! +脆度',
  chocolate: '咔哒! +脆度',
  ceramic: '笃笃! +脆度',
};

const MATERIAL_SHATTER_CALLOUT: Record<ShellMaterial, string> = {
  wax: '嘎嘣脆爆!!',
  sugar: '叮当琉璃爆!!',
  pastry: '酥皮炸裂!!',
  ice: '咔棱碎冰!!',
  chocolate: '黑巧脆断!!',
  ceramic: '骨瓷脆爆!!',
};

function clamp(v: number, min: number, max: number): number {
  if (!Number.isFinite(v)) return min;
  return v < min ? min : v > max ? max : v;
}

function getDefaultStorage(): StorageLike | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // Ignore storage access errors in restricted sandboxes.
  }
  return null;
}

function defaultVibrate(pattern: number | number[]): void {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(pattern);
    }
  } catch {
    // Ignore vibration errors on unsupported browsers.
  }
}

function distToSegmentSq(
  px: number,
  py: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number
): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq <= 1e-6) {
    const ex = px - x1;
    const ey = py - y1;
    return ex * ex + ey * ey;
  }
  const t = clamp(((px - x1) * dx + (py - y1) * dy) / lenSq, 0, 1);
  const projX = x1 + t * dx;
  const projY = y1 + t * dy;
  const ex = px - projX;
  const ey = py - projY;
  return ex * ex + ey * ey;
}

/**
 * Core gameplay state machine, multi-gesture tactile controller, multi-layer
 * shell shatter manager, 10 twist mechanics, Fever Rush, and persistence engine
 * for 《爽捏之！多巴胺脆皮盲盒》.
 */
export class SquishyGameEngine {
  // Dependencies
  private readonly audio: AsmrAudioEngine;
  private readonly danmaku: DanmakuDirector;
  private readonly storage: StorageLike | null;
  private readonly rng: () => number;
  private readonly now: () => number;
  private readonly vibrate: (pattern: number | number[]) => void;
  private readonly callbacks: SquishyEngineCallbacks;

  // Viewport & responsive stage geometry
  private width = 1024;
  private height = 768;
  private stageTop = 106;
  private stageBottom = 614;
  private cx = 512;
  private cy = 355;
  private rx = 136;
  private ry = 92;

  // Studio modes & preferences
  private mode: GameMode = 'blindbox';
  private studioTheme: StudioTheme = 'slate';
  private zenMode = false;
  private danmakuEnabled = true;

  // Score, combo & Fever Rush
  private score = 0;
  private bestScore = 0;
  private combo = 0;
  private totalSmashed = 0;
  private feverGauge = 0;
  private feverActive = false;
  private feverTimer = 0;
  private feverAutoLaunchTimer = 0;
  private feverCandies: FeverCandy[] = [];
  private feverCombo = 0;
  private feverPoppedTotal = 0;
  private feverSpawnAccum = 0;
  private nextFeverCandyId = 1;

  // Blind-box conveyor & collection
  private trayDefs: SquishyDef[] = [];
  private selectedTrayIndex = 0;
  private smashedTraySlots = new Set<number>();
  private recentIds: string[] = [];
  private collectionRecords: Record<string, CollectionRecord> = {};

  // Active squishy state
  private activeDef: SquishyDef;
  private phase: SquishyPhase = 'intact';
  private activeLayerIndex = 0;
  private pressPressure = 0;
  private knockPrimeCount = 0;
  private lastCrispness = 0;
  private currentRating: RatingGrade | undefined = undefined;
  private canStamp = false;
  private stampedThisSquishy = false;
  private layerCooldown = 0;
  private layerCrackBranches = 0;
  private nextCrackPressureThreshold = 0.16;
  private nextChipPressure = 0.22;
  private chipCooldown = 0;
  private dragChipAccum = 0;
  private brokenShellRatio = 0;
  private marbleMix = 0;
  private faceMood: FaceMood = 'happy';
  private blushTimer = 0;
  private alarmRingTimer = 0;
  private bubblePopStreak = 0;

  // Tactile spring wobble & camera juice
  private wobbleX = 0;
  private wobbleY = 0;
  private wobbleVx = 0;
  private wobbleVy = 0;
  private wobbleScaleX = 1;
  private wobbleScaleY = 1;
  private wobbleScaleVx = 0;
  private wobbleScaleVy = 0;
  private shakeIntensity = 0;
  private shakeX = 0;
  private shakeY = 0;
  private hitstopTimer = 0;
  private elapsedMs = 0;

  // Pointer & gesture state
  private pointerPos: Point2D | null = null;
  private pointerDown = false;
  private pointerDownPos: Point2D | null = null;
  private lastPointerPos: Point2D | null = null;
  private pointerMaxTravel = 0;
  private pointerVelX = 0;
  private pointerVelY = 0;
  private pointerStartedOnSquishy = false;
  private pointerConsumedByEntity = false;
  private shatteredDuringCurrentPress = false;
  private pressHoldElapsed = 0;
  private kneadScoreAccum = 0;
  private kneadDanmakuCooldown = 0;
  private knockDanmakuCooldown = 0;

  // Simulation entities
  private softbody: SoftbodyState;
  private cracks: CrackSegment[] = [];
  private shellPlates: ShellPlate[] = [];
  private shards: ShardPolygon[] = [];
  private gooSplats: GooSplat[] = [];
  private particles: SparkleParticle[] = [];
  private ducklings: DucklingEntity[] = [];
  private knockRipples: KnockRipple[] = [];
  private callouts: FloatingCallout[] = [];
  private stamp: StampImprint | null = null;
  private squeegee: SqueegeeState = { active: false, progress: 0 };

  // Twist states
  private runawayBear: RunawayBearState = {
    active: false,
    legsPhase: 0,
    offsetX: 0,
    offsetY: 0,
    vx: 0,
    vy: 0,
    caughtCount: 0,
  };
  private runawayBearTriggered = false;
  private fakeCrack: FakeCrackOverlay = {
    active: false,
    alpha: 0,
    originX: 0,
    originY: 0,
    segments: [],
  };
  private fakeCrackTriggered = false;
  private fakeCrackAge = 0;
  private blackHoleState: 'idle' | 'pull' | 'decay' = 'idle';
  private blackHoleTimer = 0;
  private blackHolePulse = 0;
  private blackHoleOrigin: Point2D = { x: 512, y: 355 };

  // ID counters
  private nextShardId = 1;
  private nextPlateId = 1000;
  private nextDuckId = 1;
  private nextCalloutId = 1;

  constructor(options: SquishyEngineOptions = {}) {
    this.audio = options.audio ?? asmrAudio;
    this.danmaku = options.danmaku ?? danmakuDirector;
    this.storage =
      options.storage === undefined ? getDefaultStorage() : options.storage;
    this.rng = options.rng ?? Math.random;
    this.now = options.now ?? (() => Date.now());
    this.vibrate = options.vibrate ?? defaultVibrate;
    this.callbacks = options.callbacks ?? {};

    this.width = Math.max(240, Math.round(options.width ?? 1024));
    this.height = Math.max(240, Math.round(options.height ?? 768));

    this.loadSaveData();

    // Build initial 4-slot blind-box tray with flagship Giant Blueberry & viral artisanal stars
    this.trayDefs = this.buildInitialTray();
    this.selectedTrayIndex = 0;
    this.activeDef = this.trayDefs[0];
    this.recordRecent(this.activeDef.id);

    this.recomputeLayout();
    this.softbody = createSoftbody(this.cx, this.cy, this.rx, this.ry, 24);
    this.initShellPlatesForActiveLayer();
    this.triggerPopEntrance();
  }

  // ---------------------------------------------------------------------------
  // Public Lifecycle & Viewport Geometry
  // ---------------------------------------------------------------------------

  public resize(width: number, height: number): void {
    const safeW = Math.max(240, Math.round(Number.isFinite(width) ? width : this.width));
    const safeH = Math.max(240, Math.round(Number.isFinite(height) ? height : this.height));
    const prevW = this.width;
    const prevH = this.height;
    const prevCx = this.cx;
    const prevCy = this.cy;
    const prevRx = this.rx;
    const prevRy = this.ry;

    this.width = safeW;
    this.height = safeH;
    this.recomputeLayout();

    // Preserve knead progress & relative deformation across resize
    const prevKnead = this.softbody.kneadProgress;
    const prevEnergy = this.softbody.squishEnergy;
    const scaleRatioX = prevRx > 1 ? this.rx / prevRx : 1;
    const scaleRatioY = prevRy > 1 ? this.ry / prevRy : 1;
    const vpScaleX = prevW > 0 ? safeW / prevW : 1;
    const vpScaleY = prevH > 0 ? safeH / prevH : 1;
    const nextBody = createSoftbody(this.cx, this.cy, this.rx, this.ry, this.softbody.nodes.length || 24);
    if (nextBody.nodes.length === this.softbody.nodes.length) {
      for (let i = 0; i < nextBody.nodes.length; i++) {
        const oldN = this.softbody.nodes[i];
        const newN = nextBody.nodes[i];
        newN.x = newN.restX + (oldN.x - oldN.restX) * scaleRatioX;
        newN.y = newN.restY + (oldN.y - oldN.restY) * scaleRatioY;
        newN.vx = oldN.vx * scaleRatioX;
        newN.vy = oldN.vy * scaleRatioY;
      }
    }
    nextBody.kneadProgress = prevKnead;
    nextBody.squishEnergy = prevEnergy;
    this.softbody = nextBody;

    // Rescale local-space shell plates to match updated hero radii
    if (this.shellPlates.length > 0 && (scaleRatioX !== 1 || scaleRatioY !== 1)) {
      const avgScale = (scaleRatioX + scaleRatioY) * 0.5;
      for (let i = 0; i < this.shellPlates.length; i++) {
        const p = this.shellPlates[i];
        for (let k = 0; k < p.points.length; k++) {
          p.points[k].x *= scaleRatioX;
          p.points[k].y *= scaleRatioY;
        }
        p.centroid.x *= scaleRatioX;
        p.centroid.y *= scaleRatioY;
        p.shiftX *= scaleRatioX;
        p.shiftY *= scaleRatioY;
        p.radius *= avgScale;
        p.area *= scaleRatioX * scaleRatioY;
      }
    }

    // Rescale local-space shell cracks to match updated hero radii
    if (this.cracks.length > 0 && (scaleRatioX !== 1 || scaleRatioY !== 1)) {
      for (let i = 0; i < this.cracks.length; i++) {
        const c = this.cracks[i];
        c.x1 *= scaleRatioX;
        c.y1 *= scaleRatioY;
        c.x2 *= scaleRatioX;
        c.y2 *= scaleRatioY;
      }
    }

    // Rescale viewport-space fake tempered-glass crack overlay
    if (this.fakeCrack.active && (vpScaleX !== 1 || vpScaleY !== 1)) {
      this.fakeCrack.originX *= vpScaleX;
      this.fakeCrack.originY *= vpScaleY;
      for (let i = 0; i < this.fakeCrack.segments.length; i++) {
        const seg = this.fakeCrack.segments[i];
        seg.x1 *= vpScaleX;
        seg.y1 *= vpScaleY;
        seg.x2 *= vpScaleX;
        seg.y2 *= vpScaleY;
      }
    }

    // Clamp runaway bear inside updated safe studio mat zone
    if (this.runawayBear.active) {
      const maxOffX = Math.max(36, Math.min(this.width * 0.5 - this.rx - 28, 220));
      const maxOffY = Math.max(
        24,
        Math.min((this.stageBottom - this.stageTop) * 0.5 - this.ry - 16, 115)
      );
      this.runawayBear.offsetX = clamp(this.runawayBear.offsetX, -maxOffX, maxOffX);
      this.runawayBear.offsetY = clamp(this.runawayBear.offsetY, -maxOffY, maxOffY);
    }

    // Keep stamp comfortably anchored in the safe mat corner
    if (this.stamp) {
      const pos = this.computeStampPosition();
      this.stamp.x = pos.x;
      this.stamp.y = pos.y;
    }

    // Shift black hole origin if active
    if (this.blackHoleState !== 'idle') {
      this.blackHoleOrigin = {
        x: this.blackHoleOrigin.x + (this.cx - prevCx),
        y: this.blackHoleOrigin.y + (this.cy - prevCy),
      };
    }
  }

  public emitWelcomeDanmaku(): void {
    this.emitDanmaku('welcome');
  }

  public getActiveCenter(): Point2D {
    const bearOx = this.runawayBear.active ? this.runawayBear.offsetX : 0;
    const bearOy = this.runawayBear.active ? this.runawayBear.offsetY : 0;
    return {
      x: this.softbody.cx + this.wobbleX + bearOx,
      y: this.softbody.cy + this.wobbleY + bearOy,
    };
  }

  public getActiveRadii(): { rx: number; ry: number } {
    return { rx: this.rx, ry: this.ry };
  }

  public getCollectionRecords(): Record<string, CollectionRecord> {
    const copy: Record<string, CollectionRecord> = {};
    for (const key of Object.keys(this.collectionRecords)) {
      copy[key] = { ...this.collectionRecords[key] };
    }
    return copy;
  }

  public getUnlockedCount(): number {
    let count = 0;
    for (const item of SQUISHY_CATALOG) {
      if (this.collectionRecords[item.id]) {
        count++;
      }
    }
    return count;
  }

  // ---------------------------------------------------------------------------
  // Mode, Studio Controls & Tray Navigation
  // ---------------------------------------------------------------------------

  public setMode(mode: GameMode): void {
    if (this.mode === mode) return;
    this.mode = mode;
    if (mode !== 'blindbox') {
      this.cancelActivePointer();
    }
  }

  public toggleMute(): boolean {
    const next = !this.audio.isMuted();
    this.audio.setMuted(next);
    return next;
  }

  public toggleDanmaku(): boolean {
    this.danmakuEnabled = !this.danmakuEnabled;
    return this.danmakuEnabled;
  }

  public toggleZen(): boolean {
    this.zenMode = !this.zenMode;
    return this.zenMode;
  }

  public toggleTheme(): StudioTheme {
    this.studioTheme = this.studioTheme === 'slate' ? 'cream' : 'slate';
    return this.studioTheme;
  }

  public selectTraySlot(index: number): void {
    if (index < 0 || index >= this.trayDefs.length) return;
    this.audio.unlock();
    this.mode = 'blindbox';

    // If re-clicking an already-smashed active slot, roll a fresh copy of it / next item
    if (index === this.selectedTrayIndex && (this.phase === 'shattered' || this.phase === 'kneading')) {
      this.loadSquishy(this.trayDefs[index], index);
      this.audio.playBlindBoxPop();
      return;
    }

    this.loadSquishy(this.trayDefs[index], index);
    this.audio.playBlindBoxPop();
  }

  public nextBlindBox(): void {
    this.audio.unlock();
    this.mode = 'blindbox';

    // Replenish any smashed slot (or the current slot if we already played with it)
    if (
      this.selectedTrayIndex >= 0 &&
      this.selectedTrayIndex < this.trayDefs.length &&
      (this.phase === 'shattered' ||
        this.phase === 'kneading' ||
        this.smashedTraySlots.has(this.selectedTrayIndex))
    ) {
      this.replenishTraySlot(this.selectedTrayIndex);
      this.smashedTraySlots.delete(this.selectedTrayIndex);
    }

    // Pick next slot on the conveyor; if all 4 have been visited, roll fresh pack
    const nextIdx =
      this.selectedTrayIndex < 0
        ? 0
        : (this.selectedTrayIndex + 1) % this.trayDefs.length;

    if (nextIdx === 0 && this.selectedTrayIndex === this.trayDefs.length - 1) {
      this.replenishTraySlot(0);
      this.smashedTraySlots.delete(0);
    }

    this.loadSquishy(this.trayDefs[nextIdx], nextIdx);
    this.audio.playBlindBoxPop();
  }

  public pickFromCollection(id: string): void {
    this.audio.unlock();
    let target = getSquishyById(id);

    // Support rolling an unowned mystery blind box from the collection drawer
    if (!target) {
      const locked = SQUISHY_CATALOG.filter((item) => !this.collectionRecords[item.id]);
      const pool = locked.length > 0 ? locked : SQUISHY_CATALOG;
      target = pool[Math.floor(this.rng() * pool.length) % pool.length];
    }

    this.mode = 'blindbox';
    const existingIdx = this.trayDefs.findIndex((item) => item.id === target.id);
    if (existingIdx >= 0) {
      this.loadSquishy(this.trayDefs[existingIdx], existingIdx);
    } else {
      const slot = this.selectedTrayIndex >= 0 ? this.selectedTrayIndex : 0;
      this.trayDefs[slot] = target;
      this.smashedTraySlots.delete(slot);
      this.loadSquishy(target, slot);
    }
    this.audio.playBlindBoxPop();
  }

  public smashCustomRecipe(recipe: DiyRecipe): SquishyDef {
    this.audio.unlock();
    const secretCombo = detectSecretCombo(recipe);
    const customDef = buildCustomSquishy(recipe);

    this.mode = 'blindbox';
    this.loadSquishy(customDef, -1);
    this.audio.playBlindBoxPop();
    this.emitDanmaku('diy_smash');

    if (secretCombo) {
      this.spawnCallout(
        this.cx,
        this.cy - this.ry * 0.9,
        `✨ 隐藏变异: ${secretCombo.name}!`,
        '#FF2E7E',
        1.15
      );
      this.callbacks.onToast?.(
        `✨ 触发隐藏变异配方：《${secretCombo.name}》！`,
        'twist'
      );
      this.spawnMicroSparkles(this.cx, this.cy, customDef.core.particleColors, 16);
    } else {
      this.spawnCallout(
        this.cx,
        this.cy - this.ry * 0.85,
        `🎨 ${customDef.name} 出炉!`,
        '#FF6B9D',
        1.05
      );
      this.callbacks.onToast?.(
        `🎨 手作《${customDef.name}》出炉，快敲敲再捏爆！`,
        'dopamine'
      );
    }

    return customDef;
  }

  public playDiyDipPreviewSound(): void {
    this.audio.unlock();
    this.audio.playWaxDip();
  }

  // ---------------------------------------------------------------------------
  // Candy Squeegee, Rating Stamp & Fever Rush Triggers
  // ---------------------------------------------------------------------------

  public triggerSqueegee(): void {
    if (this.squeegee.active) return;
    this.audio.unlock();
    this.squeegee = { active: true, progress: 0 };
    this.audio.playSqueegeeWipe();
    this.emitDanmaku('squeegee');
    this.vibrate(15);
  }

  public stampRating(grade: RatingGrade): boolean {
    if (!this.canStamp) return false;
    this.audio.unlock();

    const meta = RATING_META[grade];
    const pos = this.computeStampPosition();
    this.stamp = {
      grade,
      label: meta.stampText,
      color: meta.color,
      x: pos.x,
      y: pos.y,
      rotation: -0.18 + (this.rng() - 0.5) * 0.14,
      scale: 1.65,
    };

    this.currentRating = grade;
    this.audio.playStampSlam(grade);
    this.addShake(5.5);
    this.vibrate(20);

    // Save rating into collection record for catalog items
    if (!this.activeDef.isCustom) {
      const existing = this.collectionRecords[this.activeDef.id];
      if (existing) {
        existing.rating = grade;
      } else {
        this.collectionRecords[this.activeDef.id] = {
          count: 1,
          bestCrispness: Math.max(78, this.lastCrispness),
          rating: grade,
          firstUnlockedAt: this.now(),
        };
      }
      this.saveData();
      this.notifyCollectionChanged();
    }

    // Grant +10% Fever bonus on first rating stamp for this squishy
    if (!this.stampedThisSquishy) {
      this.stampedThisSquishy = true;
      this.addFeverGauge(10);
      this.score += 50;
    }

    this.emitDanmakuForStamp(grade);
    this.spawnCallout(pos.x, pos.y - 34, `${meta.emoji} ${meta.label}`, meta.color, 1.1);
    return true;
  }

  public triggerFever(force = false): boolean {
    if (this.feverActive) return false;
    if (!force && this.feverGauge < 100) return false;

    this.audio.unlock();
    this.feverActive = true;
    this.feverTimer = FEVER_DURATION_SEC;
    this.feverGauge = 100;
    this.feverAutoLaunchTimer = 0;
    this.feverCombo = 0;
    this.feverPoppedTotal = 0;
    this.feverSpawnAccum = 0;
    this.feverCandies = [];
    this.cancelActivePointer();

    this.spawnFeverCandyWave(14);
    this.audio.playBlindBoxPop();
    this.emitDanmaku('fever_start');
    this.callbacks.onToast?.('⚡ 10秒多巴胺狂欢！疯狂划屏捏爆彩虹脆糖！', 'dopamine');
    this.spawnCallout(this.cx, this.stageTop + 56, '⚡ FEVER RUSH!! 划爆糖豆!', '#FF2E7E', 1.25);
    this.vibrate([20, 20, 35]);
    return true;
  }

  // ---------------------------------------------------------------------------
  // Tactile Multi-Gesture Input (Pointer / Touch / Keyboard)
  // ---------------------------------------------------------------------------

  public onPointerDown(x: number, y: number): void {
    this.audio.unlock();
    if (this.mode !== 'blindbox') return;
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;

    this.pointerDown = true;
    this.pointerPos = { x, y };
    this.pointerDownPos = { x, y };
    this.lastPointerPos = { x, y };
    this.pointerMaxTravel = 0;
    this.pointerVelX = 0;
    this.pointerVelY = 0;
    this.pointerStartedOnSquishy = false;
    this.pointerConsumedByEntity = false;
    this.shatteredDuringCurrentPress = false;
    this.pressHoldElapsed = 0;

    // 1. Fever Rush candy pop has highest priority!
    if (this.feverActive) {
      this.popFeverCandiesAlongSegment(x, y, x, y);
      this.pointerConsumedByEntity = true;
      return;
    }

    // 2. Poppable helium bubbles
    if (this.tryPopHeliumBubble(x, y)) {
      this.pointerConsumedByEntity = true;
      return;
    }

    // 3. Scurrying custard ducklings
    const hitDuck = pokeDuckling(this.ducklings, x, y);
    if (hitDuck) {
      this.onDuckPoked(hitDuck);
      this.pointerConsumedByEntity = true;
      return;
    }

    // 4. Hero squishy interaction
    if (this.isPointOnSquishy(x, y)) {
      this.pointerStartedOnSquishy = true;

      if (this.phase === 'intact' || this.phase === 'cracking') {
        // Immediate soft finger-touch feedback
        this.wobbleScaleVx += 1.2;
        this.wobbleScaleVy -= 1.4;

        if (this.runawayBear.active) {
          this.runawayBear.caughtCount += 1;
          if (this.runawayBear.caughtCount === 1) {
            const center = this.getActiveCenter();
            this.spawnCallout(center.x, center.y - this.ry - 16, '抓到小熊啦!!', '#FF8A00', 1.1);
          }
        }
      } else if (this.phase === 'shattered' || this.phase === 'kneading') {
        this.phase = 'kneading';
        applyPressForce(this.softbody, x, y, 0.72, 0.032);
        this.audio.playSnowCrunch(0.45, this.getOuterMaterial());
        this.spawnMicroSparkles(x, y, this.activeDef.core.particleColors, 3);
      }
    }
  }

  public onPointerMove(x: number, y: number): void {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;

    const prev = this.lastPointerPos ?? { x, y };
    const dx = x - prev.x;
    const dy = y - prev.y;
    const stepDist = Math.hypot(dx, dy);

    this.pointerPos = { x, y };
    this.pointerVelX = clamp(dx * 55, -1400, 1400);
    this.pointerVelY = clamp(dy * 55, -1400, 1400);

    if (this.pointerDown && this.pointerDownPos) {
      const distFromStart = Math.hypot(x - this.pointerDownPos.x, y - this.pointerDownPos.y);
      if (distFromStart > this.pointerMaxTravel) {
        this.pointerMaxTravel = distFromStart;
      }
    }

    if (this.mode !== 'blindbox') {
      this.lastPointerPos = { x, y };
      return;
    }

    // Fever Rush: swiping (even hovering rapidly while dragging) pops every candy in path!
    if (this.feverActive && this.pointerDown) {
      this.popFeverCandiesAlongSegment(prev.x, prev.y, x, y);
      this.lastPointerPos = { x, y };
      return;
    }

    if (!this.pointerDown) {
      this.lastPointerPos = { x, y };
      return;
    }

    // Allow swiping through floating helium bubbles while holding down
    if (this.tryPopHeliumBubble(x, y)) {
      this.lastPointerPos = { x, y };
      return;
    }

    if (this.pointerConsumedByEntity) {
      this.lastPointerPos = { x, y };
      return;
    }

    // Allow catching onto squishy mid-drag if starting near it
    if (!this.pointerStartedOnSquishy && this.isPointOnSquishy(x, y)) {
      this.pointerStartedOnSquishy = true;
    }

    // Stage 2: Drag-slicing across an intact/cracking shell peels off real Voronoi chunks right along finger!
    if (
      this.pointerStartedOnSquishy &&
      (this.phase === 'intact' || this.phase === 'cracking') &&
      this.layerCooldown <= 0 &&
      stepDist > 1.5
    ) {
      if (this.isPointOnSquishy(x, y)) {
        const layer = this.getActiveLayer();
        const sliceBoost = clamp(stepDist / 260, 0, 0.14) / Math.max(0.6, layer.crackThreshold);
        this.pressPressure = Math.min(1.05, this.pressPressure + sliceBoost);
        this.dragChipAccum += stepDist;
        if (this.phase === 'intact' && this.pressPressure >= 0.1) {
          this.phase = 'cracking';
        }
        if (this.dragChipAccum >= 30 && this.chipCooldown <= 0) {
          this.dragChipAccum = 0;
          this.chipShellAt(x, y, 2);
        }
        if (this.phase === 'intact' || this.phase === 'cracking') {
          this.evaluatePressureProgression(x, y, 0.016);
        }
      }
    }

    // Stage 3: Free Snow-Crunch Kneading across exposed core & scattered shards!
    if (
      (this.phase === 'shattered' || this.phase === 'kneading') &&
      stepDist > 0.8
    ) {
      if (this.shatteredDuringCurrentPress && stepDist > 4) {
        this.shatteredDuringCurrentPress = false;
      }
      if (!this.shatteredDuringCurrentPress) {
        const kneadRadius = Math.max(this.rx, this.ry) * 0.95;
        const kneadIntensity = applyKneadDrag(
          this.softbody,
          x,
          y,
          dx,
          dy,
          kneadRadius
        );
        if (kneadIntensity > 0.02) {
          this.phase = 'kneading';
          this.faceMood = 'bliss';
          this.onKneadMotion(x, y, kneadIntensity);
        }
      }
    }

    this.lastPointerPos = { x, y };
  }

  public onPointerUp(x?: number, y?: number): void {
    const upX = x !== undefined && Number.isFinite(x) ? x : this.pointerPos?.x ?? this.cx;
    const upY = y !== undefined && Number.isFinite(y) ? y : this.pointerPos?.y ?? this.cy;

    const wasDown = this.pointerDown;
    const wasOnSquishy = this.pointerStartedOnSquishy;
    const wasEntity = this.pointerConsumedByEntity;
    const holdTime = this.pressHoldElapsed;
    const maxTravel = this.pointerMaxTravel;
    const didShatter = this.shatteredDuringCurrentPress;

    this.pointerDown = false;
    this.pointerDownPos = null;
    this.pointerStartedOnSquishy = false;
    this.pointerConsumedByEntity = false;
    this.shatteredDuringCurrentPress = false;
    this.dragChipAccum = 0;
    this.pointerVelX = 0;
    this.pointerVelY = 0;

    if (!wasDown || this.mode !== 'blindbox' || this.feverActive || wasEntity) {
      return;
    }

    // Quick tap (< 180ms & < 14px travel):
    // - On an untouched shell (brokenShellRatio === 0): tactile hollow Knock!
    // - Once any chunk has already cracked off: tapping any spot chips off another 2 real shell plates right there!
    if (
      wasOnSquishy &&
      !didShatter &&
      (this.phase === 'intact' || this.phase === 'cracking') &&
      holdTime < 0.18 &&
      maxTravel < 14
    ) {
      if (this.brokenShellRatio > 0.001 && this.layerCooldown <= 0) {
        this.chipShellAt(upX, upY, 2);
      } else {
        this.performKnock(upX, upY);
      }
    }
  }

  public onPointerCancel(): void {
    this.cancelActivePointer();
  }

  /**
   * Keyboard accessibility helper (Space / Enter hold to squeeze, quick tap to knock).
   */
  public pressCenterDown(): void {
    if (this.mode !== 'blindbox') return;
    if (this.feverActive) {
      const target = this.feverCandies.find((c) => !c.popped);
      if (target) {
        this.popFeverCandy(target);
      }
      return;
    }
    const c = this.getActiveCenter();
    this.onPointerDown(c.x, c.y);
  }

  public pressCenterUp(): void {
    if (!this.pointerDown) return;
    const c = this.getActiveCenter();
    this.onPointerUp(c.x, c.y);
  }

  // ---------------------------------------------------------------------------
  // Fixed / Clamped Frame Simulation (`update(dtSeconds)`)
  // ---------------------------------------------------------------------------

  public update(dtSeconds: number): void {
    if (!Number.isFinite(dtSeconds) || dtSeconds <= 0) return;
    // Pause live desk simulation (Fever timer, pressure decay, black hole, bubbles) while modals are open
    if (this.mode !== 'blindbox') return;
    const dt = Math.min(dtSeconds, 0.05);
    this.elapsedMs += dt * 1000;

    // Cooldowns & timers
    if (this.layerCooldown > 0) {
      this.layerCooldown = Math.max(0, this.layerCooldown - dt);
    }
    if (this.chipCooldown > 0) {
      this.chipCooldown = Math.max(0, this.chipCooldown - dt);
    }
    if (this.blushTimer > 0) {
      this.blushTimer = Math.max(0, this.blushTimer - dt);
      if (this.blushTimer === 0 && this.faceMood === 'blush') {
        this.faceMood = 'happy';
      }
    }
    if (this.alarmRingTimer > 0) {
      this.alarmRingTimer = Math.max(0, this.alarmRingTimer - dt);
      this.wobbleX += Math.sin(this.elapsedMs * 0.09) * 3.5;
    }
    if (this.kneadDanmakuCooldown > 0) {
      this.kneadDanmakuCooldown = Math.max(0, this.kneadDanmakuCooldown - dt);
    }
    if (this.knockDanmakuCooldown > 0) {
      this.knockDanmakuCooldown = Math.max(0, this.knockDanmakuCooldown - dt);
    }

    // Camera micro-shake decay
    if (this.shakeIntensity > 0.05) {
      this.shakeX = (this.rng() * 2 - 1) * this.shakeIntensity;
      this.shakeY = (this.rng() * 2 - 1) * this.shakeIntensity;
      this.shakeIntensity *= Math.exp(-16 * dt);
    } else {
      this.shakeIntensity = 0;
      this.shakeX = 0;
      this.shakeY = 0;
    }

    // Auto-launch Fever Rush smoothly after 0.6s celebration when gauge hits 100%,
    // without interrupting an active squeeze or mid-peel multi-layer squishy!
    if (
      this.feverAutoLaunchTimer > 0 &&
      !this.feverActive &&
      this.phase !== 'cracking' &&
      !this.pointerDown
    ) {
      this.feverAutoLaunchTimer -= dt;
      if (this.feverAutoLaunchTimer <= 0) {
        this.feverAutoLaunchTimer = 0;
        if (this.feverGauge >= 100) {
          this.triggerFever();
        }
      }
    }

    // Brief arcade hitstop freeze-frame on dramatic shatter impact
    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      this.stepCalloutsAndRipples(dt);
      return;
    }

    // Active pointer press buildup (Stage 2)
    const activelySqueezingSquishy =
      this.pointerDown &&
      this.pointerStartedOnSquishy &&
      !this.feverActive &&
      !this.pointerConsumedByEntity;

    if (activelySqueezingSquishy) {
      this.pressHoldElapsed += dt;

      if (
        (this.phase === 'intact' || this.phase === 'cracking') &&
        this.layerCooldown <= 0
      ) {
        const ptr = this.pointerPos ?? this.getActiveCenter();
        // Grace window (0.09s) distinguishes crisp taps from sustained squeezing
        const engaged = this.pressHoldElapsed >= 0.09 || this.pointerMaxTravel >= 10;
        if (engaged) {
          const layer = this.getActiveLayer();
          const threshold = Math.max(0.5, layer.crackThreshold);
          const primeBonus = 1 + this.knockPrimeCount * 0.06;
          const chargeRate = (1.35 / threshold) * primeBonus;
          this.pressPressure = Math.min(1.05, this.pressPressure + chargeRate * dt);

          if (this.phase === 'intact' && this.pressPressure >= 0.12) {
            this.phase = 'cracking';
          }

          applyPressForce(
            this.softbody,
            ptr.x,
            ptr.y,
            clamp(this.pressPressure, 0, 1),
            dt
          );
          this.evaluatePressureProgression(ptr.x, ptr.y, dt);
        }
      }
    } else if (this.phase === 'intact' || this.phase === 'cracking') {
      // Smooth elastic pressure relaxation when player lets go mid-squeeze or loses grip
      // Keeps cracks permanently etched, only eases active thumb compression
      if (this.pressPressure > 0) {
        this.pressPressure = Math.max(0, this.pressPressure - dt * 1.45);
      }
      if (this.blushTimer <= 0) {
        this.faceMood = this.cracks.length > 0 ? 'nervous' : 'happy';
      }
    }

    // Decay pointer velocity smoothly when finger pauses
    this.pointerVelX *= Math.exp(-12 * dt);
    this.pointerVelY *= Math.exp(-12 * dt);

    // Elastic wobble & squash-stretch springs for the hero shell
    const targetScaleX =
      this.pointerDown && this.pointerStartedOnSquishy && (this.phase === 'intact' || this.phase === 'cracking')
        ? 1 + clamp(this.pressPressure, 0, 1) * 0.11
        : 1;
    const targetScaleY =
      this.pointerDown && this.pointerStartedOnSquishy && (this.phase === 'intact' || this.phase === 'cracking')
        ? 1 - clamp(this.pressPressure, 0, 1) * 0.12
        : 1;

    const kPos = 240;
    const dPos = Math.exp(-11 * dt);
    this.wobbleVx = (this.wobbleVx + -this.wobbleX * kPos * dt) * dPos;
    this.wobbleVy = (this.wobbleVy + -this.wobbleY * kPos * dt) * dPos;
    this.wobbleX += this.wobbleVx * dt;
    this.wobbleY += this.wobbleVy * dt;

    // Micro-tremor right before shell shatter
    if (
      this.pointerDown &&
      this.pointerStartedOnSquishy &&
      this.pressPressure > 0.35 &&
      (this.phase === 'intact' || this.phase === 'cracking')
    ) {
      const tremor = (this.pressPressure - 0.35) * 3.8;
      this.wobbleX += (this.rng() * 2 - 1) * tremor;
      this.wobbleY += (this.rng() * 2 - 1) * tremor;
    }

    const kScale = 260;
    const dScale = Math.exp(-12 * dt);
    this.wobbleScaleVx =
      (this.wobbleScaleVx + (targetScaleX - this.wobbleScaleX) * kScale * dt) * dScale;
    this.wobbleScaleVy =
      (this.wobbleScaleVy + (targetScaleY - this.wobbleScaleY) * kScale * dt) * dScale;
    this.wobbleScaleX = clamp(this.wobbleScaleX + this.wobbleScaleVx * dt, 0.7, 1.38);
    this.wobbleScaleY = clamp(this.wobbleScaleY + this.wobbleScaleVy * dt, 0.65, 1.35);

    // Runaway Bear scurry simulation
    if (this.runawayBear.active && this.phase !== 'shattered' && this.phase !== 'kneading') {
      this.stepRunawayBear(dt);
    }

    // Fake screen crack lingering shimmer (stays dramatic until 2nd press shatters it, then fades gently after 4.5s)
    if (this.fakeCrack.active) {
      this.fakeCrackAge += dt;
      if (this.fakeCrackAge > 4.5) {
        this.fakeCrack.alpha = Math.max(0.28, this.fakeCrack.alpha - dt * 0.25);
      }
    }

    // Black Hole vortex pull -> supernova explosion
    this.stepBlackHole(dt);

    // Softbody jelly core integration
    stepSoftbody(
      this.softbody,
      dt,
      this.activeDef.core.bounciness,
      this.activeDef.core.viscosity
    );

    // Physics shards integration + tactile kneading interaction
    const activeKneadPointer =
      this.pointerDown &&
      !this.shatteredDuringCurrentPress &&
      (this.phase === 'shattered' || this.phase === 'kneading') &&
      !this.pointerConsumedByEntity;
    const shardCrunch = stepShards(
      this.shards,
      dt,
      this.width,
      this.height,
      this.pointerPos && !this.feverActive
        ? {
            x: this.pointerPos.x,
            y: this.pointerPos.y,
            vx: this.pointerVelX,
            vy: this.pointerVelY,
            down: activeKneadPointer,
          }
        : undefined
    );
    if (
      shardCrunch > 0.12 &&
      activeKneadPointer &&
      Math.hypot(this.pointerVelX, this.pointerVelY) > 16 &&
      !this.feverActive
    ) {
      this.phase = 'kneading';
      this.audio.playSnowCrunch(shardCrunch, this.getOuterMaterial());
      this.kneadScoreAccum += shardCrunch * 6;
      if (this.kneadScoreAccum >= 1) {
        const pts = Math.floor(this.kneadScoreAccum);
        this.score += pts;
        this.kneadScoreAccum -= pts;
      }
    }

    // Particles & scurrying ducklings (bounded inside HUD-safe studio mat zone)
    this.particles = stepParticles(
      this.particles,
      dt,
      this.width,
      this.height,
      this.stageTop + 12
    );
    if (this.particles.length > MAX_PARTICLES) {
      // Preserve poppable helium bubbles while trimming oldest non-poppable sparkles
      const overflow = this.particles.length - MAX_PARTICLES;
      let removed = 0;
      for (let i = 0; i < this.particles.length && removed < overflow; i++) {
        if (!this.particles[i].poppable) {
          this.particles.splice(i, 1);
          i--;
          removed++;
        }
      }
    }
    stepDucklings(
      this.ducklings,
      dt,
      this.width,
      this.height,
      this.stageTop + 18,
      this.stageBottom - 18
    );

    // Stamp slam overshoot settle animation
    if (this.stamp && this.stamp.scale > 1.002) {
      this.stamp.scale += (1 - this.stamp.scale) * Math.min(1, dt * 16);
      if (Math.abs(this.stamp.scale - 1) < 0.005) {
        this.stamp.scale = 1;
      }
    }

    // Candy Squeegee sweep across studio mat
    if (this.squeegee.active) {
      this.stepSqueegee(dt);
    }

    // Fever Rush bouncing candies & countdown
    if (this.feverActive) {
      this.stepFever(dt);
    }

    this.stepCalloutsAndRipples(dt);
  }

  // ---------------------------------------------------------------------------
  // Snapshots for CanvasRenderer & StudioUI
  // ---------------------------------------------------------------------------

  public getRenderSnapshot(): RenderSceneSnapshot {
    return {
      squishyDef: this.activeDef,
      phase: this.phase,
      activeLayerIndex: this.activeLayerIndex,
      pressPressure: clamp(this.pressPressure, 0, 1),
      pointerPos: this.pointerPos ? { ...this.pointerPos } : null,
      pointerDown: this.pointerDown,
      knockPrimeCount: this.knockPrimeCount,
      wobbleX: this.wobbleX,
      wobbleY: this.wobbleY,
      wobbleScaleX: this.wobbleScaleX,
      wobbleScaleY: this.wobbleScaleY,
      shakeX: this.shakeX,
      shakeY: this.shakeY,
      hitstopActive: this.hitstopTimer > 0,
      softbody: this.softbody,
      cracks: this.cracks,
      shellPlates: this.shellPlates,
      brokenShellRatio: clamp(this.brokenShellRatio, 0, 1),
      marbleMix: clamp(this.marbleMix, 0, 1),
      shards: this.shards,
      gooSplats: this.gooSplats,
      particles: this.particles,
      ducklings: this.ducklings,
      knockRipples: this.knockRipples,
      callouts: this.callouts,
      stamp: this.stamp,
      squeegee: { ...this.squeegee },
      feverActive: this.feverActive,
      feverTimer: this.feverTimer,
      feverCandies: this.feverCandies,
      feverCombo: this.feverCombo,
      runawayBear: { ...this.runawayBear },
      fakeCrack: { ...this.fakeCrack },
      blackHolePulse: this.blackHolePulse,
      faceMood: this.faceMood,
      studioTheme: this.studioTheme,
      elapsedMs: this.elapsedMs,
    };
  }

  public getHudSnapshot(): UiHudSnapshot {
    const canCleanDesk =
      !this.squeegee.active &&
      (this.shards.length > 0 ||
        this.gooSplats.length > 0 ||
        this.ducklings.length > 0 ||
        this.stamp !== null ||
        this.fakeCrack.active);

    return {
      mode: this.mode,
      studioTheme: this.studioTheme,
      zenMode: this.zenMode,
      muted: this.audio.isMuted(),
      danmakuEnabled: this.danmakuEnabled,
      score: Math.round(this.score),
      combo: this.combo,
      feverGauge: Math.round(clamp(this.feverGauge, 0, 100)),
      feverActive: this.feverActive,
      feverTimeLeft: Number(Math.max(0, this.feverTimer).toFixed(1)),
      activeDef: this.activeDef,
      phase: this.phase,
      activeLayerIndex: this.activeLayerIndex,
      totalLayers: this.activeDef.layers.length,
      pressPressure: clamp(this.pressPressure, 0, 1),
      brokenPercent: Math.round(clamp(this.brokenShellRatio, 0, 1) * 100),
      knockPrimeCount: this.knockPrimeCount,
      lastCrispness: this.lastCrispness,
      currentRating: this.currentRating,
      canStamp: this.canStamp,
      canCleanDesk,
      trayDefs: [...this.trayDefs],
      selectedTrayIndex: this.selectedTrayIndex,
      unlockedCount: this.getUnlockedCount(),
      totalCatalogCount: SQUISHY_CATALOG.length,
      totalSmashed: this.totalSmashed,
      hintText: this.buildHintText(),
    };
  }

  // ---------------------------------------------------------------------------
  // Internal Stage 1 / 2 / 3 Mechanics
  // ---------------------------------------------------------------------------

  private initShellPlatesForActiveLayer(): void {
    const layer = this.getActiveLayer();
    const isMulti = this.activeDef.layers.length > 1;
    const plateCount = isMulti ? 15 : 19;
    this.shellPlates = generateShellPlates(this.rx, this.ry, layer.material, plateCount);
    this.brokenShellRatio = 0;
    this.nextChipPressure = 0.22;
    this.chipCooldown = 0;
    this.dragChipAccum = 0;
  }

  private recomputeBrokenShellRatio(): number {
    if (this.shellPlates.length === 0) {
      this.brokenShellRatio = 0;
      return 0;
    }
    let totalArea = 0;
    let brokenArea = 0;
    for (let i = 0; i < this.shellPlates.length; i++) {
      const p = this.shellPlates[i];
      totalArea += p.area;
      if (p.broken) brokenArea += p.area;
    }
    this.brokenShellRatio = totalArea > 0 ? clamp(brokenArea / totalArea, 0, 1) : 0;
    return this.brokenShellRatio;
  }

  /**
   * Breaks off 1–3 real Voronoi shell plates right under `(worldX, worldY)`,
   * splits neighboring plates outward into an authentic cracked wax mosaic exposing
   * the vibrant soft core underneath, and launches matching 2.5D textured shards!
   */
  private chipShellAt(worldX: number, worldY: number, maxChunks = 2): boolean {
    if (this.phase !== 'intact' && this.phase !== 'cracking') return false;
    if (this.shellPlates.length === 0) return false;

    const def = this.activeDef;
    const layer = this.getActiveLayer();
    const isFinalLayer = this.activeLayerIndex >= def.layers.length - 1;

    // Indestructible retro phone triggers fake screen crack prank on FIRST crush attempt!
    if (def.twist === 'fake_screen_crack' && !this.fakeCrackTriggered && isFinalLayer) {
      return false;
    }

    const center = this.getActiveCenter();
    const scaleX = Math.max(0.5, this.wobbleScaleX);
    const scaleY = Math.max(0.5, this.wobbleScaleY);
    const localX = (worldX - center.x) / scaleX;
    const localY = (worldY - center.y) / scaleY;
    const chipRadius = Math.max(this.rx, this.ry) * 0.42;

    const targets = findPlatesNearPoint(
      this.shellPlates,
      localX,
      localY,
      chipRadius,
      maxChunks
    );
    if (targets.length === 0) return false;

    // Only apply photorealistic sprite UV on outer layer 0 (inner multi-layers use rich procedural shell)
    const activeSpriteUrl = this.activeLayerIndex === 0 ? def.spriteUrl : undefined;

    // 1. Detach hit plates into real flying 2.5D textured shards
    let detachedCount = 0;
    for (let i = 0; i < targets.length; i++) {
      const plate = targets[i];
      if (plate.broken) continue;
      plate.broken = true;
      plate.cracked = true;
      const shard = detachPlateAsShard(
        plate,
        { x: worldX, y: worldY },
        center.x,
        center.y,
        scaleX,
        scaleY,
        layer,
        this.nextShardId++,
        activeSpriteUrl,
        this.rx,
        this.ry,
        0.78 + this.brokenShellRatio * 0.35
      );
      this.shards.push(shard);
      detachedCount++;
    }
    if (detachedCount === 0) return false;

    // 2. Push & crack neighboring intact plates outward like real split wax mosaic!
    const spreadRadius = Math.max(this.rx, this.ry) * 0.85;
    const subdividedAdditions: ShellPlate[] = [];
    for (let i = this.shellPlates.length - 1; i >= 0; i--) {
      const p = this.shellPlates[i];
      if (p.broken) continue;
      const dx = p.centroid.x + p.shiftX - localX;
      const dy = p.centroid.y + p.shiftY - localY;
      const dist = Math.hypot(dx, dy);
      if (dist <= spreadRadius) {
        p.cracked = true;
        const ux = dist > 1 ? dx / dist : Math.cos(p.id * 1.7);
        const uy = dist > 1 ? dy / dist : Math.sin(p.id * 1.7);
        const pushMag = (1 - dist / spreadRadius) * 7.5 + 1.8;
        p.shiftX = clamp(p.shiftX + ux * pushMag, -this.rx * 0.22, this.rx * 0.22);
        p.shiftY = clamp(p.shiftY + uy * pushMag, -this.ry * 0.22, this.ry * 0.22);
        p.shiftAngle = clamp(p.shiftAngle + (this.rng() - 0.5) * 0.14, -0.35, 0.35);

        // Secondary crumbling ("越捏越碎"): occasionally split large cracked neighbor into 2 mosaic bits
        if (
          (p.subLevel ?? 0) === 0 &&
          p.area > 420 &&
          dist < spreadRadius * 0.58 &&
          subdividedAdditions.length < 2 &&
          this.shellPlates.length < 34
        ) {
          const split = subdividePlate(p, this.nextPlateId);
          if (split.length >= 2) {
            this.nextPlateId += split.length;
            this.shellPlates.splice(i, 1);
            subdividedAdditions.push(...split);
          }
        }
      }
    }
    if (subdividedAdditions.length > 0) {
      this.shellPlates.push(...subdividedAdditions);
    }

    // 3. Radiate jagged hairline cracks from exact pinch point
    const newSegs = generateCrackBranch(
      { x: localX, y: localY },
      this.rx,
      this.ry,
      this.layerCrackBranches,
      this.activeLayerIndex
    );
    this.cracks.push(...newSegs);
    this.layerCrackBranches += 1;

    // 4. Squish the exposed softbody core right underneath the broken hole + tiny ooze particles
    applyPressForce(this.softbody, worldX, worldY, 0.88, 0.042);
    this.phase = 'cracking';
    this.chipCooldown = 0.09;
    this.wobbleScaleX = 1.09;
    this.wobbleScaleY = 0.91;
    this.addShake(4.2);
    this.vibrate(14);

    const ratio = this.recomputeBrokenShellRatio();
    this.marbleMix = clamp(this.marbleMix + 0.07, 0, 1);

    // Crisp piece-by-piece ASMR crack sound!
    this.audio.playPartialCrack(layer.material, ratio, this.activeLayerIndex);

    // Tiny appetizing core-color speckles & ooze bead right where the crust snapped off
    this.spawnMicroSparkles(
      worldX,
      worldY,
      [layer.highlightColor, def.core.color, def.core.gooColor, '#FFFFFF'],
      6
    );

    const chipCallouts = ['咔嚓!', '啪嚓!', '嘎嘣!', '脆裂!'];
    const callout = chipCallouts[this.layerCrackBranches % chipCallouts.length];
    this.spawnCallout(worldX, worldY - 22, callout, def.core.color, 0.94);

    this.score += 35;
    this.addFeverGauge(1.2);

    // Runaway Bear panics & escapes with its real chipped bite!
    if (
      def.twist === 'runaway_bear' &&
      !this.runawayBearTriggered &&
      this.activeLayerIndex === 0 &&
      ratio >= 0.14
    ) {
      this.triggerRunawayBear();
      return true;
    }

    // Auto-trigger Grand Shatter once enough of the crispy shell has been peeled away!
    const shatterThreshold = def.layers.length > 1 ? 0.54 : 0.62;
    if (ratio >= shatterThreshold) {
      this.handlePressureBreakthrough(worldX, worldY);
    }

    return true;
  }

  private performKnock(tapX: number, tapY: number): void {
    const layer = this.getActiveLayer();
    const center = this.getActiveCenter();
    const isTwist = this.activeDef.twist !== 'none' || this.activeDef.category === 'twist';

    // Elastic recoil wobble away from knuckle tap
    const dx = center.x - tapX;
    const dy = center.y - tapY;
    const dist = Math.hypot(dx, dy);
    if (dist > 2) {
      this.wobbleVx += (dx / dist) * 95;
      this.wobbleVy += (dy / dist) * 95;
    }
    this.wobbleScaleX = 1.13;
    this.wobbleScaleY = 0.88;
    this.wobbleScaleVx = 0.8;
    this.wobbleScaleVy = -0.9;

    // Reset tiny tap pressure drift
    this.pressPressure = Math.max(0, this.pressPressure - 0.14);

    // Concentric acoustic knock ripple
    this.knockRipples.push({
      x: tapX,
      y: tapY,
      radius: 10,
      maxRadius: Math.max(this.rx, this.ry) * 0.95,
      alpha: 0.92,
      color: layer.highlightColor || '#E5C48B',
    });

    this.audio.playKnock(layer.material, this.knockPrimeCount, isTwist);
    this.knockPrimeCount = Math.min(5, this.knockPrimeCount + 1);
    this.faceMood = 'blush';
    this.blushTimer = 0.65;
    this.score += 15;
    this.addFeverGauge(2);
    this.addShake(2.2);
    this.vibrate(10);

    // Twist-specific knock delights
    if (this.activeDef.twist === 'alarm_clock') {
      this.audio.playAlarmRing();
      this.alarmRingTimer = 0.45;
      this.addShake(6.5);
      this.spawnCallout(tapX, tapY - 26, '⏰ 叮铃铃!! 好吵!', '#D95370', 1.04);
    } else if (this.activeDef.twist === 'runaway_bear' && this.knockPrimeCount === 2) {
      this.wobbleVx += (this.rng() < 0.5 ? -1 : 1) * 165;
      this.spawnCallout(tapX, tapY - 26, '咦? 它动了一下!', '#C98A3A', 1.0);
    } else {
      const label =
        this.knockPrimeCount === 1
          ? '哒哒! +脆度'
          : MATERIAL_KNOCK_CALLOUT[layer.material];
      this.spawnCallout(tapX, tapY - 24, label, '#C86D82', 0.94);
    }

    // 2nd knock of a twist squishy reveals its subtle knockHint clue in danmaku!
    if (isTwist && this.knockPrimeCount === 2 && this.activeDef.knockHint) {
      this.emitCustomDanmaku(this.activeDef.knockHint, true);
      this.knockDanmakuCooldown = 2.0;
    } else if (this.knockDanmakuCooldown <= 0 && (this.knockPrimeCount === 1 || this.knockPrimeCount === 3)) {
      this.emitDanmaku('knock');
      this.knockDanmakuCooldown = 2.4;
    }
  }

  private evaluatePressureProgression(ptrX: number, ptrY: number, dt: number): void {
    const layer = this.getActiveLayer();

    // Face mood escalates with pressure
    if (this.pressPressure > 0.72) {
      this.faceMood = 'panic';
    } else if (this.pressPressure > 0.35) {
      this.faceMood = 'nervous';
    }

    // Progressive jagged hairline cracks originating from exact pointer position
    while (
      this.pressPressure >= this.nextCrackPressureThreshold &&
      this.nextCrackPressureThreshold < 0.98
    ) {
      const center = this.getActiveCenter();
      const localOrigin: Point2D = {
        x: (ptrX - center.x) / Math.max(0.5, this.wobbleScaleX),
        y: (ptrY - center.y) / Math.max(0.5, this.wobbleScaleY),
      };
      const newSegs = generateCrackBranch(
        localOrigin,
        this.rx,
        this.ry,
        this.layerCrackBranches,
        this.activeLayerIndex
      );
      this.cracks.push(...newSegs);
      this.layerCrackBranches += 1;
      this.nextCrackPressureThreshold += 0.14;

      this.audio.playMicroCrack(layer.material, clamp(this.pressPressure, 0, 1));
      this.addShake(1.6 + this.pressPressure * 2.4);
      this.spawnMicroSparkles(ptrX, ptrY, [layer.highlightColor, layer.color, '#FFFFFF'], 3);
    }

    // Progressive piece-by-piece Voronoi shell flaking right under your thumb as you press!
    if (
      this.pressPressure >= this.nextChipPressure &&
      this.nextChipPressure < 0.96 &&
      this.chipCooldown <= 0
    ) {
      this.nextChipPressure += 0.22;
      const chipped = this.chipShellAt(ptrX, ptrY, 2);
      // If chipping triggered runaway bear or grand shatter, stop further progression this frame
      if (chipped && (this.phase === 'shattered' || this.runawayBear.active || this.layerCooldown > 0)) {
        return;
      }
    }

    // Special Twist: Runaway Bear sprouts legs and scoots away at 0.55 pressure!
    if (
      this.activeDef.twist === 'runaway_bear' &&
      !this.runawayBearTriggered &&
      this.pressPressure >= 0.55 &&
      this.activeLayerIndex === 0
    ) {
      this.triggerRunawayBear();
      return;
    }

    // Crossing 1.0 triggers layer fracture or final burst!
    if (this.pressPressure >= 1.0) {
      this.handlePressureBreakthrough(ptrX, ptrY);
    } else if (dt > 0 && this.pressPressure > 0.75) {
      // Subtle pre-burst tension vibration
      this.addShake(Math.max(this.shakeIntensity, 1.4));
    }
  }

  private triggerRunawayBear(): void {
    this.runawayBearTriggered = true;
    const dirX = this.rng() < 0.5 ? -1 : 1;
    const dirY = this.rng() < 0.5 ? -1 : 1;
    this.runawayBear = {
      active: true,
      legsPhase: 0,
      offsetX: 0,
      offsetY: 0,
      vx: dirX * (185 + this.rng() * 55),
      vy: dirY * (105 + this.rng() * 45),
      caughtCount: 0,
    };

    // Bear slips out from under your thumb! Release hold cleanly so pointer jitter cannot re-grab it.
    this.pressPressure = 0.24;
    this.cancelActivePointer();
    this.faceMood = 'panic';
    this.audio.playBubblePop(2.2);
    this.addShake(6);
    this.vibrate([15, 20, 15]);

    const center = this.getActiveCenter();
    this.spawnCallout(center.x, center.y - this.ry - 14, '🐻 休想捏我!', '#D47B1B', 1.12);
    this.emitDanmakuForTwist('runaway_bear');
  }

  private launchRemainingPlatesAsShards(
    impactX: number,
    impactY: number,
    center: Point2D,
    layer: ShellLayerSpec,
    minShards: number
  ): void {
    const activeSpriteUrl = this.activeLayerIndex === 0 ? this.activeDef.spriteUrl : undefined;
    const scaleX = Math.max(0.5, this.wobbleScaleX);
    const scaleY = Math.max(0.5, this.wobbleScaleY);
    let launched = 0;

    // Collect remaining unbroken plates; subdivide larger ones first if we need extra crumbs
    // so every detached shard inherits an authentic pixel-exact piece of the photorealistic crust!
    const remaining: ShellPlate[] = [];
    for (let i = 0; i < this.shellPlates.length; i++) {
      const plate = this.shellPlates[i];
      if (!plate.broken) {
        plate.broken = true;
        remaining.push(plate);
      }
    }

    if (activeSpriteUrl && remaining.length > 0 && remaining.length < minShards) {
      const expanded: ShellPlate[] = [];
      for (let i = 0; i < remaining.length; i++) {
        const plate = remaining[i];
        if (expanded.length + (remaining.length - i) < minShards && plate.area > 340) {
          const split = subdividePlate(plate, this.nextPlateId);
          if (split.length >= 2) {
            this.nextPlateId += split.length;
            expanded.push(...split);
            continue;
          }
        }
        expanded.push(plate);
      }
      remaining.length = 0;
      remaining.push(...expanded);
    }

    for (let i = 0; i < remaining.length; i++) {
      const plate = remaining[i];
      const shard = detachPlateAsShard(
        plate,
        { x: impactX, y: impactY },
        center.x,
        center.y,
        scaleX,
        scaleY,
        layer,
        this.nextShardId++,
        activeSpriteUrl,
        this.rx,
        this.ry,
        1.12
      );
      this.shards.push(shard);
      launched++;
    }

    // Top up fine crumbs if almost all plates were already chipped, keeping real crust sprite UVs!
    const deficit = Math.max(0, minShards - launched);
    if (deficit > 0) {
      const extra = generateShatterShards(
        { x: impactX, y: impactY },
        center.x,
        center.y,
        this.rx * 0.68,
        this.ry * 0.68,
        layer,
        Math.max(4, deficit),
        this.nextShardId
      );
      if (activeSpriteUrl) {
        for (let i = 0; i < extra.length; i++) {
          const s = extra[i];
          const a = (i / Math.max(1, extra.length)) * Math.PI * 2 + this.rng() * 0.5;
          const rad = 0.22 + this.rng() * 0.36;
          s.spriteUrl = activeSpriteUrl;
          s.sourceCentroid = {
            x: Math.cos(a) * this.rx * rad,
            y: Math.sin(a) * this.ry * rad,
          };
          s.sourceRx = this.rx;
          s.sourceRy = this.ry;
          s.scale = clamp(s.scale * 0.78, 0.55, 0.88);
        }
      }
      this.nextShardId += extra.length + 1;
      this.shards.push(...extra);
    }
    this.brokenShellRatio = 1;
  }

  private handlePressureBreakthrough(impactX: number, impactY: number): void {
    const def = this.activeDef;
    const layer = this.getActiveLayer();
    const isFinalLayer = this.activeLayerIndex >= def.layers.length - 1;

    // Special Twist: Retro Brick / Indestructible Brick Fake Screen Crack on FIRST 1.0!
    if (
      def.twist === 'fake_screen_crack' &&
      !this.fakeCrackTriggered &&
      isFinalLayer
    ) {
      this.fakeCrackTriggered = true;
      this.fakeCrackAge = 0;
      const segments = generateFakeScreenCracks(
        impactX,
        impactY,
        this.width,
        this.height
      );
      this.fakeCrack = {
        active: true,
        alpha: 1,
        originX: impactX,
        originY: impactY,
        segments,
      };
      this.audio.playFakeGlassCrack();
      this.pressPressure = 0.35;
      this.nextCrackPressureThreshold = 0.5;
      this.nextChipPressure = 0.48;
      this.cancelActivePointer();
      this.hitstopTimer = 0.045;
      this.addShake(16);
      this.wobbleScaleX = 0.84;
      this.wobbleScaleY = 1.18;
      this.vibrate([35, 25, 45]);

      this.spawnCallout(
        this.cx,
        Math.max(this.stageTop + 42, this.cy - this.ry - 24),
        '⚠ 手指微微发麻! 再加把劲!',
        '#C85A74',
        1.12
      );
      this.emitDanmakuForTwist('fake_screen_crack');
      return;
    }

    // Multi-Layer Outer Shell Shatter -> advance to next nested shell!
    if (!isFinalLayer) {
      const center = this.getActiveCenter();
      const intensity = clamp(0.68 + this.knockPrimeCount * 0.06, 0.68, 1);
      this.launchRemainingPlatesAsShards(impactX, impactY, center, layer, 12);

      this.audio.playShatter(layer.material, intensity, this.activeLayerIndex);
      this.hitstopTimer = 0.028;
      this.addShake(8 + this.activeLayerIndex * 1.4);
      this.vibrate(18);
      this.spawnMicroSparkles(
        center.x,
        center.y,
        [layer.color, layer.highlightColor, '#FFFFFF'],
        14
      );

      // Advance nested shell layer & generate fresh Voronoi plates for the next shell
      this.activeLayerIndex += 1;
      this.pressPressure = 0;
      this.layerCrackBranches = 0;
      this.nextCrackPressureThreshold = 0.16;
      this.cracks = [];
      this.initShellPlatesForActiveLayer();
      this.phase = 'cracking';
      this.layerCooldown = 0.1;
      this.wobbleScaleX = 1.2;
      this.wobbleScaleY = 0.82;
      this.faceMood = 'nervous';

      this.combo += 1;
      this.score += 80 + this.activeLayerIndex * 25;
      this.addFeverGauge(6);

      this.spawnCallout(
        center.x,
        center.y - this.ry * 0.85,
        `第 ${this.activeLayerIndex}/${def.layers.length} 层咔嚓!`,
        layer.rimColor || '#C86D82',
        1.1
      );

      if (def.twist === 'matryoshka' && this.activeLayerIndex >= 2) {
        this.emitDanmakuForTwist('matryoshka');
      } else {
        this.emitDanmaku('multilayer');
      }
      return;
    }

    // Final Shell Burst -> Core Reveal!
    this.shatterFinalShell(impactX, impactY);
  }

  private shatterFinalShell(impactX: number, impactY: number): void {
    const def = this.activeDef;
    const layer = this.getActiveLayer();
    const center = this.getActiveCenter();

    // If runaway bear was caught & burst off-center, anchor softbody right where it popped!
    if (this.runawayBear.active) {
      this.softbody = createSoftbody(center.x, center.y, this.rx, this.ry, 24);
      this.runawayBear.active = false;
      this.runawayBear.offsetX = 0;
      this.runawayBear.offsetY = 0;
      this.runawayBear.vx = 0;
      this.runawayBear.vy = 0;
    }

    // Shatter fake screen crack into dazzling retro prism gems on 2nd breakthrough!
    if (this.fakeCrack.active) {
      this.fakeCrack.active = false;
      this.fakeCrack.alpha = 0;
      this.spawnMicroSparkles(
        center.x,
        center.y,
        ['#7DD4D8', '#C9A86A', '#E8D5B5', '#FFFFFF'],
        26
      );
    }

    const intensity = clamp(0.75 + this.knockPrimeCount * 0.05, 0.75, 1);

    // 1. Launch all remaining unbroken Voronoi plates (preserving photorealistic sprite UVs!)
    this.launchRemainingPlatesAsShards(impactX, impactY, center, layer, 16);

    // 2. Persistent glossy jam/cream/syrup splats on the studio mat
    const newSplats = createGooSplats(
      center.x,
      center.y,
      this.rx,
      this.ry,
      def.core,
      6
    );
    this.gooSplats.push(...newSplats);
    if (this.gooSplats.length > MAX_GOO_SPLATS) {
      this.gooSplats.splice(0, this.gooSplats.length - MAX_GOO_SPLATS);
    }

    // 3. Core burst dopamine & twist particles
    const burstParticles = spawnCoreBurstParticles(
      center.x,
      center.y,
      def.core,
      def.twist
    );
    this.particles.push(...burstParticles);

    // 4. Lively jelly core pop-out jiggle
    applyImpulsePop(this.softbody, 1.15 + this.knockPrimeCount * 0.08);

    // 5. Phase & visual impact state
    this.phase = 'shattered';
    this.pressPressure = 0;
    this.cracks = [];
    this.faceMood = 'bliss';
    this.shatteredDuringCurrentPress = true;
    this.canStamp = true;
    this.hitstopTimer = 0.036;
    this.addShake(13);
    this.vibrate([22, 18, 35]);

    if (this.selectedTrayIndex >= 0) {
      this.smashedTraySlots.add(this.selectedTrayIndex);
    }

    // 6. Climax ASMR audio chorus
    this.audio.playShatter(layer.material, intensity, this.activeLayerIndex);
    this.audio.playCoreBurst(def.core.texture);

    // 7. Activate Signature Core Twist Effects
    this.activateCoreTwistEffect(def, center, layer);

    // 8. Calculate Crispness (78–100), Score, Fever Gauge & Unlock Collection
    this.lastCrispness = clamp(
      Math.round(78 + this.knockPrimeCount * 4 + this.rng() * 2),
      78,
      100
    );
    this.combo += 1;
    this.totalSmashed += 1;

    const rarityBonus =
      def.rarity === 'secret'
        ? 180
        : def.rarity === 'ssr'
          ? 120
          : def.rarity === 'rare'
            ? 50
            : 0;
    const comboMult = 1 + Math.min(this.combo, 12) * 0.08;
    const earned = Math.round(
      (200 + def.layers.length * 60 + this.knockPrimeCount * 25 + rarityBonus) * comboMult
    );
    this.score += earned;
    if (this.score > this.bestScore) {
      this.bestScore = this.score;
    }

    const feverGain = clamp(
      18 + def.layers.length * 2 + this.knockPrimeCount,
      18,
      26
    );
    this.addFeverGauge(feverGain);

    // Persist collection unlock for catalog items
    let isNewUnlock = false;
    if (!def.isCustom) {
      const existing = this.collectionRecords[def.id];
      if (!existing) {
        isNewUnlock = true;
        this.collectionRecords[def.id] = {
          count: 1,
          bestCrispness: this.lastCrispness,
          firstUnlockedAt: this.now(),
        };
      } else {
        existing.count += 1;
        existing.bestCrispness = Math.max(existing.bestCrispness, this.lastCrispness);
      }
      this.currentRating = this.collectionRecords[def.id].rating;
      this.saveData();
      this.notifyCollectionChanged();
    } else {
      this.saveData();
    }

    if (isNewUnlock) {
      this.callbacks.onToast?.(
        `✨ 图鉴解锁新盲盒：${def.name}！`,
        def.category === 'twist' ? 'twist' : 'dopamine'
      );
    }

    // 9. Danmaku celebration
    if (def.revealLine) {
      this.emitCustomDanmaku(def.revealLine, true);
    }
    if (def.twist !== 'none') {
      this.emitDanmakuForTwist(def.twist);
    } else {
      this.emitDanmakuForMaterial(layer.material);
    }
  }

  private activateCoreTwistEffect(
    def: SquishyDef,
    center: Point2D,
    layer: ShellLayerSpec
  ): void {
    switch (def.twist) {
      case 'ducklings': {
        const spawned = spawnDucklings(center.x, center.y, 8).map((d) => ({
          ...d,
          id: this.nextDuckId++,
        }));
        this.ducklings.push(...spawned);
        if (this.ducklings.length > MAX_DUCKLINGS) {
          this.ducklings.splice(0, this.ducklings.length - MAX_DUCKLINGS);
        }
        this.audio.playDuckSqueak(0.12);
        this.spawnCallout(center.x, center.y - this.ry * 0.85, '🦆 奶黄鸭大出逃!!', '#FF9F1C', 1.2);
        break;
      }

      case 'black_hole': {
        this.blackHoleState = 'pull';
        this.blackHoleTimer = 1.1;
        this.blackHolePulse = 0.35;
        this.blackHoleOrigin = { x: center.x, y: center.y };
        this.audio.playBlackHoleSwirl();
        this.spawnCallout(center.x, center.y - this.ry * 0.85, '🌌 引力漩涡启动!!', '#7048E8', 1.2);
        break;
      }

      case 'alarm_clock': {
        this.alarmRingTimer = 0;
        this.audio.playAlarmSilence();
        this.spawnMicroSparkles(
          center.x,
          center.y,
          ['#B892FF', '#8CE9D4', '#FFE66D', '#FF8FA3'],
          20
        );
        this.spawnCallout(center.x, center.y - this.ry * 0.85, '🎉 休假 +1 天!!', '#7048E8', 1.24);
        break;
      }

      case 'galaxy_nebula': {
        this.spawnMicroSparkles(
          center.x,
          center.y,
          ['#72EFDD', '#C77DFF', '#FF66C4', '#FFE66D', '#FFFFFF'],
          22
        );
        this.spawnCallout(center.x, center.y - this.ry * 0.85, '🌌 极光星云绽放!!', '#7C6BFF', 1.2);
        break;
      }

      case 'sakura_bloom': {
        this.spawnCallout(center.x, center.y - this.ry * 0.85, '🌸 漫天樱吹雪!!', '#FF5D9E', 1.2);
        break;
      }

      case 'gold_slips': {
        this.spawnCallout(center.x, center.y - this.ry * 0.85, '🪙 暴富大饼爆开!!', '#D97706', 1.22);
        break;
      }

      case 'helium_bubbles': {
        this.bubblePopStreak = 0;
        this.spawnCallout(center.x, center.y - this.ry * 0.85, '🫧 快戳爆彩虹泡泡!', '#FF4DA6', 1.18);
        break;
      }

      case 'fake_screen_crack': {
        this.spawnCallout(center.x, center.y - this.ry * 0.85, '💎 棱镜宝石大爆发!!', '#1C7ED6', 1.22);
        break;
      }

      case 'matryoshka': {
        this.spawnCallout(
          center.x,
          center.y - this.ry * 0.85,
          `🎉 ${def.layers.length}连套娃全通关!!`,
          '#FF2E7E',
          1.24
        );
        break;
      }

      case 'runaway_bear': {
        this.spawnCallout(center.x, center.y - this.ry * 0.85, '🍯 捉住蜂蜜小熊!!', '#FF8A00', 1.2);
        break;
      }

      case 'none':
      default: {
        this.spawnCallout(
          center.x,
          center.y - this.ry * 0.85,
          MATERIAL_SHATTER_CALLOUT[layer.material],
          '#FF2E7E',
          1.18
        );
        break;
      }
    }
  }

  private onKneadMotion(x: number, y: number, intensity: number): void {
    this.audio.playSnowCrunch(intensity, this.getOuterMaterial());
    this.marbleMix = clamp(this.marbleMix + intensity * 0.065, 0, 1);

    this.kneadScoreAccum += intensity * 14;
    if (this.kneadScoreAccum >= 1) {
      const pts = Math.floor(this.kneadScoreAccum);
      this.score += pts;
      this.kneadScoreAccum -= pts;
    }

    this.addFeverGauge(intensity * 0.55);

    if (this.rng() < 0.35 + intensity * 0.35) {
      this.spawnMicroSparkles(x, y, this.activeDef.core.particleColors, 2);
    }

    if (this.kneadDanmakuCooldown <= 0 && this.softbody.kneadProgress >= 0.18) {
      this.emitDanmaku('snow_crunch');
      this.kneadDanmakuCooldown = 4.6;
    }
  }

  private tryPopHeliumBubble(x: number, y: number): boolean {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      if (!p.poppable) continue;
      const hitR = Math.max(24, p.size + 12);
      if (Math.hypot(x - p.x, y - p.y) <= hitR) {
        this.particles.splice(i, 1);
        this.audio.playBubblePop(this.bubblePopStreak);
        this.bubblePopStreak = Math.min(8, this.bubblePopStreak + 1);
        this.score += 50;
        this.addFeverGauge(3);
        this.spawnMicroSparkles(
          p.x,
          p.y,
          [p.color, '#FFFFFF', '#A9DEF9', '#FF99C8'],
          9
        );
        this.spawnCallout(p.x, p.y - 12, '🫧 啵! +50', '#FF5D9E', 0.96);
        this.vibrate(8);
        return true;
      }
    }
    return false;
  }

  private onDuckPoked(duck: DucklingEntity): void {
    this.audio.playDuckSqueak((this.rng() - 0.5) * 0.6);
    this.score += 35;
    this.addFeverGauge(2);
    this.spawnMicroSparkles(duck.x, duck.y, ['#FFE066', '#FFA94D', '#FFFFFF'], 6);
    this.spawnCallout(duck.x, duck.y - 26, '嘎! +35', '#FF8A00', 0.95);
    this.vibrate(10);
  }

  // ---------------------------------------------------------------------------
  // Internal Simulation Steppers (Runaway Bear, Black Hole, Squeegee, Fever)
  // ---------------------------------------------------------------------------

  private stepRunawayBear(dt: number): void {
    const bear = this.runawayBear;
    const isHeld = this.pointerDown && this.pointerStartedOnSquishy;

    // Legs pump faster when running free, wriggle furiously when caught!
    bear.legsPhase += dt * (isHeld ? 24 : 16);

    if (isHeld) {
      // Gently dampen movement while held so catching feels responsive
      bear.vx *= Math.exp(-8 * dt);
      bear.vy *= Math.exp(-8 * dt);
      return;
    }

    // Playful evasion impulse if pointer hovers nearby without catching
    if (this.pointerPos) {
      const center = this.getActiveCenter();
      const dx = center.x - this.pointerPos.x;
      const dy = center.y - this.pointerPos.y;
      const d = Math.hypot(dx, dy);
      if (d > 4 && d < Math.max(this.rx, this.ry) * 1.55) {
        bear.vx += (dx / d) * 260 * dt;
        bear.vy += (dy / d) * 260 * dt;
      }
    }

    // Maintain lively cruise speed
    const speed = Math.hypot(bear.vx, bear.vy);
    const maxSpeed = 240;
    const minSpeed = 145;
    if (speed > maxSpeed) {
      bear.vx = (bear.vx / speed) * maxSpeed;
      bear.vy = (bear.vy / speed) * maxSpeed;
    } else if (speed < minSpeed) {
      const ang = speed > 1 ? Math.atan2(bear.vy, bear.vx) : this.rng() * Math.PI * 2;
      bear.vx = Math.cos(ang) * minSpeed;
      bear.vy = Math.sin(ang) * minSpeed;
    }

    bear.offsetX += bear.vx * dt;
    bear.offsetY += bear.vy * dt;

    // Bounce safely inside studio mat boundaries
    const maxOffX = Math.max(36, Math.min(this.width * 0.5 - this.rx - 28, 220));
    const maxOffY = Math.max(
      24,
      Math.min((this.stageBottom - this.stageTop) * 0.5 - this.ry - 16, 115)
    );

    if (bear.offsetX < -maxOffX) {
      bear.offsetX = -maxOffX;
      bear.vx = Math.abs(bear.vx);
    } else if (bear.offsetX > maxOffX) {
      bear.offsetX = maxOffX;
      bear.vx = -Math.abs(bear.vx);
    }

    if (bear.offsetY < -maxOffY) {
      bear.offsetY = -maxOffY;
      bear.vy = Math.abs(bear.vy);
    } else if (bear.offsetY > maxOffY) {
      bear.offsetY = maxOffY;
      bear.vy = -Math.abs(bear.vy);
    }
  }

  private stepBlackHole(dt: number): void {
    if (this.blackHoleState === 'idle') return;

    if (this.blackHoleState === 'pull') {
      this.blackHoleTimer -= dt;
      this.blackHolePulse = clamp(1.32 - this.blackHoleTimer * 0.88, 0.25, 1.32);
      applyBlackHoleVortex(
        this.blackHoleOrigin.x,
        this.blackHoleOrigin.y,
        this.shards,
        this.particles,
        this.gooSplats,
        dt,
        'pull'
      );

      if (this.blackHoleTimer <= 0) {
        this.blackHoleState = 'decay';
        this.blackHolePulse = 1.45;
        applyBlackHoleVortex(
          this.blackHoleOrigin.x,
          this.blackHoleOrigin.y,
          this.shards,
          this.particles,
          this.gooSplats,
          dt,
          'explode'
        );

        // Rainbow supernova confetti explosion!
        const supernovaColors = [
          '#FF5CA8',
          '#4CC9F0',
          '#FFE66D',
          '#9D4EDD',
          '#80ED99',
          '#FFFFFF',
        ];
        for (let i = 0; i < 32; i++) {
          const a = (i / 32) * Math.PI * 2 + (this.rng() - 0.5) * 0.2;
          const speed = 180 + this.rng() * 320;
          const maxLife = 1.4 + this.rng() * 1.1;
          this.particles.push({
            x: this.blackHoleOrigin.x,
            y: this.blackHoleOrigin.y,
            vx: Math.cos(a) * speed,
            vy: Math.sin(a) * speed - 40,
            size: 5 + this.rng() * 5.5,
            color: supernovaColors[i % supernovaColors.length],
            shape: i % 2 === 0 ? 'star' : 'confetti',
            rotation: this.rng() * Math.PI * 2,
            vRotation: (this.rng() - 0.5) * 11,
            life: maxLife,
            maxLife,
            gravity: 165,
            drag: 0.96,
          });
        }

        this.audio.playCoreBurst('confetti');
        this.addShake(14);
        this.vibrate([25, 18, 40]);
        this.spawnCallout(
          this.blackHoleOrigin.x,
          this.blackHoleOrigin.y - 36,
          '🌈 超新星大爆发!!',
          '#9D4EDD',
          1.28
        );
      }
      return;
    }

    // Decay aura smoothly after supernova
    this.blackHolePulse = Math.max(0, this.blackHolePulse - dt * 2.1);
    if (this.blackHolePulse <= 0.01) {
      this.blackHolePulse = 0;
      this.blackHoleState = 'idle';
    }
  }

  private stepSqueegee(dt: number): void {
    this.squeegee.progress += dt / 0.72;
    const sweepX = -56 + clamp(this.squeegee.progress, 0, 1.1) * (this.width + 112);

    const swept = applySqueegeeSweep(
      sweepX,
      92,
      this.shards,
      this.gooSplats,
      this.particles,
      this.ducklings
    );
    this.shards = swept.shards;
    this.gooSplats = swept.splats;
    this.particles = swept.particles;
    this.ducklings = swept.ducks;

    if (this.stamp && this.stamp.x <= sweepX + 18) {
      this.stamp = null;
    }

    if (this.fakeCrack.active && this.fakeCrack.originX <= sweepX + 18) {
      this.fakeCrack = {
        active: false,
        alpha: 0,
        originX: 0,
        originY: 0,
        segments: [],
      };
    }

    if (this.squeegee.progress >= 1) {
      // Guarantee spotless studio mat on completion
      this.shards = [];
      this.gooSplats = [];
      this.ducklings = [];
      this.stamp = null;
      this.fakeCrack = {
        active: false,
        alpha: 0,
        originX: 0,
        originY: 0,
        segments: [],
      };
      this.squeegee = { active: false, progress: 0 };
      this.spawnCallout(this.cx, this.stageTop + 56, '✨ 桌垫亮晶晶!', '#0CA678', 1.08);
    }
  }

  private stepFever(dt: number): void {
    this.feverTimer = Math.max(0, this.feverTimer - dt);
    this.feverGauge = clamp((this.feverTimer / FEVER_DURATION_SEC) * 100, 0, 100);

    // Spawn refill waves so there are always juicy bouncing candies to swipe!
    this.feverSpawnAccum += dt;
    const unpoppedCount = this.feverCandies.reduce((acc, c) => acc + (c.popped ? 0 : 1), 0);
    if (this.feverTimer > 1.1 && (unpoppedCount < 8 || (this.feverSpawnAccum >= 1.8 && unpoppedCount < 16))) {
      this.feverSpawnAccum = 0;
      this.spawnFeverCandyWave(Math.min(7, 22 - unpoppedCount));
    }

    const padX = 40;
    const minY = Math.max(padX, this.stageTop + 20);
    const maxY = Math.max(minY + 60, this.stageBottom - 20);

    for (let i = this.feverCandies.length - 1; i >= 0; i--) {
      const c = this.feverCandies[i];
      if (c.popped) {
        c.popAnim -= dt * 3.8;
        if (c.popAnim <= 0) {
          this.feverCandies.splice(i, 1);
        }
        continue;
      }

      c.x += c.vx * dt;
      c.y += c.vy * dt;
      c.rotation += (c.vx >= 0 ? 1 : -1) * dt * 1.4;

      if (c.x < padX + c.radius) {
        c.x = padX + c.radius;
        c.vx = Math.abs(c.vx);
      } else if (c.x > this.width - padX - c.radius) {
        c.x = this.width - padX - c.radius;
        c.vx = -Math.abs(c.vx);
      }

      if (c.y < minY + c.radius) {
        c.y = minY + c.radius;
        c.vy = Math.abs(c.vy);
      } else if (c.y > maxY - c.radius) {
        c.y = maxY - c.radius;
        c.vy = -Math.abs(c.vy);
      }
    }

    if (this.feverTimer <= 0) {
      this.feverActive = false;
      this.feverTimer = 0;
      this.feverGauge = 0;
      this.feverCandies = [];
      this.emitDanmaku('fever_end');
      const finishText =
        this.feverPoppedTotal > 0
          ? `🎉 狂欢达成 ${this.feverPoppedTotal} 连爆!!`
          : '🎉 多巴胺狂欢结束!!';
      this.spawnCallout(this.cx, this.stageTop + 62, finishText, '#FF2E7E', 1.24);
      this.callbacks.onToast?.(finishText, 'dopamine');
    }
  }

  private spawnFeverCandyWave(count: number): void {
    const padX = 52;
    const minY = Math.max(54, this.stageTop + 26);
    const maxY = Math.max(minY + 60, this.stageBottom - 26);
    const safeW = Math.max(120, this.width - padX * 2);
    const safeH = Math.max(80, maxY - minY);

    for (let i = 0; i < count; i++) {
      const style =
        FEVER_CANDY_PALETTE[
          Math.floor(this.rng() * FEVER_CANDY_PALETTE.length) % FEVER_CANDY_PALETTE.length
        ];
      const angle = this.rng() * Math.PI * 2;
      const speed = 75 + this.rng() * 115;
      this.feverCandies.push({
        id: this.nextFeverCandyId++,
        x: padX + this.rng() * safeW,
        y: minY + this.rng() * safeH,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        radius: 22 + this.rng() * 9,
        color: style.color,
        coreColor: style.coreColor,
        highlightColor: style.highlightColor,
        material: style.material,
        popped: false,
        popAnim: 0,
        shape: style.shape,
        rotation: this.rng() * Math.PI * 2,
      });
    }
  }

  private popFeverCandiesAlongSegment(
    x1: number,
    y1: number,
    x2: number,
    y2: number
  ): number {
    let poppedNow = 0;
    for (let i = 0; i < this.feverCandies.length; i++) {
      const c = this.feverCandies[i];
      if (c.popped) continue;
      const hitR = c.radius + 20;
      if (distToSegmentSq(c.x, c.y, x1, y1, x2, y2) <= hitR * hitR) {
        this.popFeverCandy(c);
        poppedNow++;
      }
    }
    return poppedNow;
  }

  private popFeverCandy(candy: FeverCandy): void {
    if (candy.popped) return;
    candy.popped = true;
    candy.popAnim = 1;

    this.feverCombo += 1;
    this.feverPoppedTotal += 1;
    this.combo += 1;
    this.score += 50 + Math.min(this.feverCombo, 24) * 10;
    if (this.score > this.bestScore) {
      this.bestScore = this.score;
    }

    this.audio.playFeverPop(this.feverCombo - 1);
    this.addShake(2.4);
    this.vibrate(8);

    // Mini candy Voronoi shards
    const miniLayer: ShellLayerSpec = {
      color: candy.color,
      highlightColor: candy.highlightColor,
      rimColor: candy.coreColor,
      material: candy.material,
      thickness: 0.7,
      crackThreshold: 0.5,
      topping: 'none',
    };
    const miniShards = generateShatterShards(
      { x: candy.x, y: candy.y },
      candy.x,
      candy.y,
      candy.radius,
      candy.radius,
      miniLayer,
      5,
      this.nextShardId
    );
    this.nextShardId += miniShards.length + 1;
    this.shards.push(...miniShards);

    this.spawnMicroSparkles(
      candy.x,
      candy.y,
      [candy.color, candy.coreColor, candy.highlightColor, '#FFFFFF'],
      7
    );

    const calloutText =
      this.feverCombo % 5 === 0
        ? `🌈 连爆 x${this.feverCombo}!`
        : `咔嚓 x${this.feverCombo}`;
    this.spawnCallout(candy.x, candy.y - 16, calloutText, candy.color, 0.98);
  }

  private stepCalloutsAndRipples(dt: number): void {
    // Expand and fade acoustic knock ripples
    for (let i = this.knockRipples.length - 1; i >= 0; i--) {
      const rp = this.knockRipples[i];
      rp.radius += (rp.maxRadius - rp.radius) * Math.min(1, dt * 8.5) + dt * 60;
      rp.alpha -= dt * 2.1;
      if (rp.alpha <= 0.02 || rp.radius >= rp.maxRadius) {
        this.knockRipples.splice(i, 1);
      }
    }

    // Float and fade dopamine callouts
    for (let i = this.callouts.length - 1; i >= 0; i--) {
      const c = this.callouts[i];
      c.life -= dt;
      if (c.life <= 0) {
        this.callouts.splice(i, 1);
        continue;
      }
      c.y += c.vy * dt;
      c.vy *= Math.exp(-2.8 * dt);
      const progress = 1 - c.life / c.maxLife;
      if (progress < 0.16) {
        c.scale = 0.72 + (progress / 0.16) * 0.36;
      } else {
        c.scale += (1.0 - c.scale) * Math.min(1, dt * 10);
      }
      c.alpha = c.life < 0.28 ? clamp(c.life / 0.28, 0, 1) : 1;
    }
  }

  // ---------------------------------------------------------------------------
  // Internal Helpers: Layout, Loading, Tray, Storage, Danmaku
  // ---------------------------------------------------------------------------

  private recomputeLayout(): void {
    const isPortrait = this.height > this.width * 1.08;
    const topClear = clamp(this.height * (isPortrait ? 0.145 : 0.135), 76, 126);
    const bottomClear = clamp(this.height * (isPortrait ? 0.215 : 0.205), 118, 178);

    this.stageTop = Math.min(topClear, this.height * 0.28);
    this.stageBottom = Math.max(this.stageTop + 120, this.height - bottomClear);

    this.cx = this.width * 0.5;
    this.cy = this.stageTop + (this.stageBottom - this.stageTop) * 0.49;

    const availW = Math.max(120, this.width - 40);
    const availH = Math.max(120, this.stageBottom - this.stageTop - 24);
    const baseR = clamp(Math.min(availW * 0.37, availH * 0.40), 66, 168);

    const ar = clamp(this.activeDef?.aspectRatio ?? 1.0, 0.65, 1.75);
    let rx = baseR * Math.sqrt(ar);
    let ry = baseR / Math.sqrt(ar);

    const maxRx = availW * 0.46;
    const maxRy = availH * 0.45;
    const fitScale = Math.min(1, maxRx / Math.max(1, rx), maxRy / Math.max(1, ry));
    rx *= fitScale;
    ry *= fitScale;

    this.rx = Math.max(40, Math.round(rx));
    this.ry = Math.max(40, Math.round(ry));
  }

  private loadSquishy(def: SquishyDef, trayIndex: number): void {
    this.activeDef = def;
    this.selectedTrayIndex = trayIndex;
    this.recordRecent(def.id);

    this.phase = 'intact';
    this.activeLayerIndex = 0;
    this.pressPressure = 0;
    this.knockPrimeCount = 0;
    this.lastCrispness = 0;
    this.currentRating = def.isCustom
      ? undefined
      : this.collectionRecords[def.id]?.rating;
    this.canStamp = false;
    this.stampedThisSquishy = false;
    this.layerCooldown = 0;
    this.layerCrackBranches = 0;
    this.nextCrackPressureThreshold = 0.16;
    this.faceMood = 'happy';
    this.blushTimer = 0;
    this.alarmRingTimer = 0;

    this.cracks = [];
    this.stamp = null;
    this.runawayBear = {
      active: false,
      legsPhase: 0,
      offsetX: 0,
      offsetY: 0,
      vx: 0,
      vy: 0,
      caughtCount: 0,
    };
    this.runawayBearTriggered = false;
    this.fakeCrack = {
      active: false,
      alpha: 0,
      originX: 0,
      originY: 0,
      segments: [],
    };
    this.fakeCrackTriggered = false;
    this.fakeCrackAge = 0;
    this.blackHoleState = 'idle';
    this.blackHoleTimer = 0;
    this.blackHolePulse = 0;

    // End active Fever cleanly if player explicitly switches, picks, or crafts a new squishy
    if (this.feverActive) {
      this.feverActive = false;
      this.feverTimer = 0;
      this.feverGauge = 0;
      this.feverCandies = [];
      this.feverCombo = 0;
      this.feverAutoLaunchTimer = 0;
    }

    this.cancelActivePointer();
    this.recomputeLayout();
    this.softbody = createSoftbody(this.cx, this.cy, this.rx, this.ry, 24);
    this.marbleMix = 0;
    this.initShellPlatesForActiveLayer();

    // Let transient helium bubbles from a previous box drift away, and gently shoo
    // any wandering ducklings off the center landing zone so the new dessert shines clearly.
    this.particles = this.particles.filter((p) => !p.poppable);
    const clearR = Math.max(this.rx, this.ry) * 1.25;
    const duckMinY = Math.min(this.stageTop + 24, this.height * 0.4);
    const duckMaxY = Math.max(duckMinY + 40, this.stageBottom - 24);
    for (let i = 0; i < this.ducklings.length; i++) {
      const d = this.ducklings[i];
      const dx = d.x - this.cx;
      const dy = d.y - this.cy;
      const dist = Math.hypot(dx, dy);
      if (dist < clearR) {
        const ang = dist > 2 ? Math.atan2(dy, dx) : (i / Math.max(1, this.ducklings.length)) * Math.PI * 2;
        d.x = clamp(this.cx + Math.cos(ang) * (clearR + 28), 36, this.width - 36);
        d.y = clamp(this.cy + Math.sin(ang) * (clearR + 28), duckMinY, duckMaxY);
      }
    }

    this.triggerPopEntrance();
  }

  private triggerPopEntrance(): void {
    this.wobbleX = 0;
    this.wobbleY = -26;
    this.wobbleVx = 0;
    this.wobbleVy = 90;
    this.wobbleScaleX = 1.24;
    this.wobbleScaleY = 0.78;
    this.wobbleScaleVx = -0.8;
    this.wobbleScaleVy = 1.1;
  }

  private cancelActivePointer(): void {
    this.pointerDown = false;
    this.pointerDownPos = null;
    this.pointerStartedOnSquishy = false;
    this.pointerConsumedByEntity = false;
    this.shatteredDuringCurrentPress = false;
    this.pressHoldElapsed = 0;
    this.pointerVelX = 0;
    this.pointerVelY = 0;
  }

  private buildInitialTray(): SquishyDef[] {
    const unlockedIds = Object.keys(this.collectionRecords);
    const rolled = rollBlindBoxPack(TRAY_SIZE, [], unlockedIds, this.rng);
    const hero = getSquishyById('blueberry_mousse') ?? SQUISHY_CATALOG[0];

    const tray: SquishyDef[] = [hero];
    const seen = new Set<string>([hero.id]);
    for (const item of rolled) {
      if (!seen.has(item.id) && tray.length < TRAY_SIZE) {
        tray.push(item);
        seen.add(item.id);
      }
    }
    for (const item of SQUISHY_CATALOG) {
      if (!seen.has(item.id) && tray.length < TRAY_SIZE) {
        tray.push(item);
        seen.add(item.id);
      }
    }
    return tray;
  }

  private replenishTraySlot(slotIndex: number): void {
    if (slotIndex < 0 || slotIndex >= this.trayDefs.length) return;
    const currentTrayIds = new Set(this.trayDefs.map((d) => d.id));
    const unlockedIds = Object.keys(this.collectionRecords);
    const recentWithTray = [...this.recentIds, ...Array.from(currentTrayIds)];
    const candidates = rollBlindBoxPack(6, recentWithTray, unlockedIds, this.rng);

    const replacement =
      candidates.find((c) => !currentTrayIds.has(c.id)) ??
      SQUISHY_CATALOG.find((c) => !currentTrayIds.has(c.id)) ??
      candidates[0] ??
      SQUISHY_CATALOG[0];

    this.trayDefs[slotIndex] = replacement;
  }

  private recordRecent(id: string): void {
    if (id.startsWith('diy_')) return;
    this.recentIds = this.recentIds.filter((item) => item !== id);
    this.recentIds.push(id);
    if (this.recentIds.length > 10) {
      this.recentIds.shift();
    }
  }

  private getActiveLayer(): ShellLayerSpec {
    const layers = this.activeDef.layers;
    const idx = clamp(this.activeLayerIndex, 0, Math.max(0, layers.length - 1));
    return layers[idx];
  }

  private getOuterMaterial(): ShellMaterial {
    return this.activeDef.layers[0]?.material ?? 'wax';
  }

  private isPointOnSquishy(x: number, y: number): boolean {
    const center = this.getActiveCenter();
    const generosity = this.runawayBear.active ? 1.32 : 1.18;
    const nx = (x - center.x) / Math.max(16, this.rx * generosity);
    const ny = (y - center.y) / Math.max(16, this.ry * generosity);
    return nx * nx + ny * ny <= 1;
  }

  private addFeverGauge(amount: number): void {
    if (this.feverActive || amount <= 0) return;
    const prev = this.feverGauge;
    this.feverGauge = clamp(this.feverGauge + amount, 0, 100);
    if (prev < 100 && this.feverGauge >= 100) {
      this.feverAutoLaunchTimer = 0.6;
      this.spawnCallout(
        this.cx,
        this.stageTop + 44,
        '⚡ 多巴胺条已满! 即将狂欢!',
        '#FF2E7E',
        1.14
      );
    }
  }

  private addShake(amount: number): void {
    this.shakeIntensity = Math.min(20, Math.max(this.shakeIntensity, amount));
  }

  private computeStampPosition(): Point2D {
    const x = clamp(this.width - Math.min(126, this.width * 0.2), 90, this.width - 82);
    const y = clamp(
      this.stageTop + 116,
      154,
      Math.max(170, this.cy - this.ry * 0.18)
    );
    return { x, y };
  }

  private spawnCallout(
    x: number,
    y: number,
    text: string,
    color: string,
    scale = 1
  ): void {
    const safeX = clamp(x, 76, this.width - 76);
    const safeY = clamp(y, this.stageTop + 26, this.stageBottom - 26);
    this.callouts.push({
      id: this.nextCalloutId++,
      x: safeX,
      y: safeY,
      vy: -46,
      text,
      color,
      scale,
      alpha: 1,
      life: 1.05,
      maxLife: 1.05,
    });
    if (this.callouts.length > MAX_CALLOUTS) {
      this.callouts.shift();
    }
  }

  private spawnMicroSparkles(
    x: number,
    y: number,
    colors: readonly string[],
    count: number
  ): void {
    const palette = colors.length > 0 ? colors : ['#FF6B9D', '#FFD166', '#FFFFFF'];
    for (let i = 0; i < count; i++) {
      const a = this.rng() * Math.PI * 2;
      const speed = 70 + this.rng() * 170;
      const maxLife = 0.42 + this.rng() * 0.42;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed - 45,
        size: 3.5 + this.rng() * 4,
        color: palette[i % palette.length],
        shape: i % 3 === 0 ? 'star' : 'circle',
        rotation: this.rng() * Math.PI * 2,
        vRotation: (this.rng() - 0.5) * 9,
        life: maxLife,
        maxLife,
        gravity: 240,
        drag: 0.94,
      });
    }
  }

  private buildHintText(): string {
    if (this.feverActive) {
      return '⚡ 狂欢扫荡中 · 划屏连爆彩虹脆糖';
    }
    if (this.squeegee.active) {
      return '正在清扫台面碎壳...';
    }
    if (this.fakeCrack.active) {
      return '骗你的！再按住继续把它彻底捏碎';
    }
    if (this.runawayBear.active) {
      return '蜂蜜小熊开溜了！追上去按住捏脆它';
    }
    if (this.phase === 'intact') {
      if (this.knockPrimeCount === 0) {
        return '轻点敲壳听脆声 · 按压或划动把脆皮一片片捏碎';
      }
      return `脆度预热 +${this.knockPrimeCount} · 按压或划动剥开外层脆皮`;
    }
    if (this.phase === 'cracking') {
      const brokenPct = Math.round(clamp(this.brokenShellRatio, 0, 1) * 100);
      const remaining = this.activeDef.layers.length - this.activeLayerIndex;
      if (this.activeDef.layers.length > 1) {
        return brokenPct > 0
          ? `已碎 ${brokenPct}% · 还剩 ${remaining} 层脆壳，继续戳/划剥碎！`
          : `还剩 ${remaining} 层脆壳 · 继续按压或划动连环咔嚓`;
      }
      if (brokenPct > 0) {
        return `已碎 ${brokenPct}% · 继续戳或划开剩余脆皮，越捏越碎！`;
      }
      return '裂纹蔓延中 · 继续按压或划动崩开第一块脆壳';
    }
    if (this.ducklings.length > 0) {
      return '戳戳出逃小鸭 · 揉捏混色踩雪声，或盖章换下一颗';
    }
    if (this.particles.some((p) => p.poppable)) {
      return '戳爆飘浮泡泡 · 揉捏混色听踩雪声，或盖章换新';
    }
    return '继续揉捏听踩雪声与混色拉丝 · 盖章评级或换下一颗';
  }

  private emitDanmaku(trigger: Parameters<DanmakuDirector['emit']>[0]): void {
    if (!this.danmakuEnabled || this.zenMode) return;
    const item = this.danmaku.emit(trigger, { now: this.now(), rng: this.rng });
    this.callbacks.onDanmaku?.(item);
  }

  private emitCustomDanmaku(text: string, accent = false): void {
    if (!this.danmakuEnabled || this.zenMode) return;
    const item = this.danmaku.emit('knock_hint', {
      customText: text,
      accent,
      now: this.now(),
      rng: this.rng,
    });
    this.callbacks.onDanmaku?.(item);
  }

  private emitDanmakuForMaterial(material: ShellMaterial): void {
    if (!this.danmakuEnabled || this.zenMode) return;
    const item = this.danmaku.emitForMaterial(material, {
      now: this.now(),
      rng: this.rng,
    });
    this.callbacks.onDanmaku?.(item);
  }

  private emitDanmakuForStamp(grade: RatingGrade): void {
    if (!this.danmakuEnabled || this.zenMode) return;
    const item = this.danmaku.emitForStamp(grade, {
      now: this.now(),
      rng: this.rng,
    });
    this.callbacks.onDanmaku?.(item);
  }

  private emitDanmakuForTwist(twist: SquishyDef['twist']): void {
    if (!this.danmakuEnabled || this.zenMode) return;
    const item = this.danmaku.emitForTwist(twist, {
      now: this.now(),
      rng: this.rng,
    });
    if (item) {
      this.callbacks.onDanmaku?.(item);
    }
  }

  private loadSaveData(): void {
    if (!this.storage) return;
    try {
      const raw = this.storage.getItem(SAVE_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as Partial<PersistedSaveData>;
      if (!parsed || typeof parsed !== 'object') return;

      if (parsed.records && typeof parsed.records === 'object') {
        const clean: Record<string, CollectionRecord> = {};
        for (const [id, rec] of Object.entries(parsed.records)) {
          if (!rec || typeof rec !== 'object') continue;
          const r = rec as Partial<CollectionRecord>;
          clean[id] = {
            count: Math.max(1, Math.floor(Number(r.count) || 1)),
            bestCrispness: clamp(Math.round(Number(r.bestCrispness) || 80), 0, 100),
            rating:
              r.rating === 'hang' ||
              r.rating === 'top' ||
              r.rating === 'elite' ||
              r.rating === 'npc'
                ? r.rating
                : undefined,
            firstUnlockedAt: Number(r.firstUnlockedAt) || this.now(),
          };
        }
        this.collectionRecords = clean;
      }

      if (Number.isFinite(parsed.totalSmashed) && (parsed.totalSmashed as number) >= 0) {
        this.totalSmashed = Math.floor(parsed.totalSmashed as number);
      }
      if (Number.isFinite(parsed.bestScore) && (parsed.bestScore as number) >= 0) {
        this.bestScore = Math.floor(parsed.bestScore as number);
      }
    } catch {
      // Gracefully ignore corrupt storage payloads.
    }
  }

  private saveData(): void {
    if (!this.storage) return;
    try {
      const payload: PersistedSaveData = {
        version: 1,
        records: this.collectionRecords,
        totalSmashed: this.totalSmashed,
        bestScore: this.bestScore,
      };
      this.storage.setItem(SAVE_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Gracefully ignore storage quota / sandbox write failures.
    }
  }

  private notifyCollectionChanged(): void {
    this.callbacks.onCollectionChange?.(
      this.getCollectionRecords(),
      this.getUnlockedCount()
    );
  }
}
