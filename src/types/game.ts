/**
 * Canonical game types for 《爽捏之！多巴胺脆皮盲盒》 (Dopamine Crispy Squishy Studio).
 * Shared contract across catalog, audio, physics/engine, renderer, and UI modules.
 */

export type ShellMaterial =
  | 'wax'
  | 'sugar'
  | 'pastry'
  | 'ice'
  | 'chocolate'
  | 'ceramic';

export type CoreTexture =
  | 'jam'
  | 'jelly'
  | 'cream'
  | 'pearls'
  | 'foam'
  | 'confetti';

export type SquishyRarity = 'common' | 'rare' | 'ssr' | 'secret';

export type RatingGrade = 'hang' | 'top' | 'elite' | 'npc';

export type GameMode = 'blindbox' | 'collection' | 'diy';

export type SquishyPhase = 'intact' | 'cracking' | 'shattered' | 'kneading';

export type DessertShape =
  | 'butter_stick'
  | 'apple'
  | 'goose_egg'
  | 'pineapple_bun'
  | 'macaron'
  | 'donut'
  | 'mochi'
  | 'peach'
  | 'boba_ball'
  | 'ferrero'
  | 'cheesecake'
  | 'pudding_brick'
  | 'marshmallow'
  | 'ice_brick'
  | 'galaxy_orb'
  | 'sakura_pastry'
  | 'custard_bun'
  | 'matryoshka'
  | 'gummy_bear'
  | 'bubblegum'
  | 'blueberry_mousse'
  | 'golden_pie'
  | 'alarm_clock'
  | 'retro_brick';

export type TwistMechanic =
  | 'none'
  | 'ducklings'
  | 'matryoshka'
  | 'runaway_bear'
  | 'helium_bubbles'
  | 'black_hole'
  | 'gold_slips'
  | 'alarm_clock'
  | 'fake_screen_crack'
  | 'galaxy_nebula'
  | 'sakura_bloom';

export type ToppingStyle =
  | 'none'
  | 'sprinkles'
  | 'gold_leaf'
  | 'glaze_drip'
  | 'sugar_crystals'
  | 'cocoa_dust'
  | 'matcha_dust'
  | 'sesame'
  | 'pearls'
  | 'sakura_petals'
  | 'star_glitter'
  | 'checkered_crust';

export type FaceMood = 'happy' | 'blush' | 'nervous' | 'panic' | 'bliss';

export interface ShellLayerSpec {
  color: string;
  highlightColor: string;
  rimColor: string;
  material: ShellMaterial;
  thickness: number;
  crackThreshold: number;
  glazeColor?: string;
  topping: ToppingStyle;
}

export interface CoreSpec {
  color: string;
  secondaryColor: string;
  highlightColor: string;
  texture: CoreTexture;
  gooColor: string;
  bounciness: number;
  viscosity: number;
  particleColors: string[];
}

export interface SquishyDef {
  id: string;
  name: string;
  subtitle: string;
  category: 'dessert' | 'twist';
  rarity: SquishyRarity;
  shape: DessertShape;
  aspectRatio: number;
  layers: ShellLayerSpec[];
  core: CoreSpec;
  twist: TwistMechanic;
  kawaiiFace: boolean;
  knockHint: string;
  revealLine: string;
  description: string;
  isCustom?: boolean;
  /** Optional transparent photorealistic studio macro sprite (e.g. ./assets/squishies/apple.webp) */
  spriteUrl?: string;
  /** Optional translucent artisanal bakery wrap sheen (Video 2 aesthetic) */
  pouchStyle?: 'none' | 'frosted' | 'cellophane';
  /** Optional minimalist boutique bakery sticker label on wrapped squishies */
  badgeText?: string;
}

export type StudioTheme = 'slate' | 'cream';

export interface Point2D {
  x: number;
  y: number;
}

export interface CrackSegment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  width: number;
  alpha: number;
  layerIndex: number;
}

/**
 * A single real Voronoi shell plate on the active crispy shell layer.
 * Plates crack, shift apart under finger pressure to expose the contrasting core,
 * and detach piece-by-piece into flying 2.5D ShardPolygons right where you pinch!
 */
export interface ShellPlate {
  id: number;
  /** Convex polygon vertices in local squishy coordinates centered at (0, 0) */
  points: Point2D[];
  /** Local polygon centroid centered at (0, 0) */
  centroid: Point2D;
  /** Polygon area in local px^2 */
  area: number;
  /** Bounding radius from centroid */
  radius: number;
  /** True once hairline fracture stress reaches this plate */
  cracked: boolean;
  /** True once chipped off from the shell surface */
  broken: boolean;
  /** Outward mosaic separation offset as neighboring plates split open */
  shiftX: number;
  shiftY: number;
  /** Subtle plate tilt angle (radians) as crust shifts over soft core */
  shiftAngle: number;
  /** Optional subdivision depth (0 = original plate, 1 = sub-crumbled tile) */
  subLevel?: number;
}

export interface ShardPolygon {
  id: number;
  points: Point2D[];
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  vAngle: number;
  tilt: number;
  vTilt: number;
  color: string;
  highlightColor: string;
  rimColor: string;
  material: ShellMaterial;
  scale: number;
  settled: boolean;
  alpha: number;
  /** Optional photorealistic texture reference + local UV origin so shards display real crust art */
  spriteUrl?: string;
  sourceCentroid?: Point2D;
  sourceRx?: number;
  sourceRy?: number;
}

export interface GooSplat {
  x: number;
  y: number;
  radius: number;
  color: string;
  highlightColor: string;
  lobes: number[];
  rotation: number;
  alpha: number;
}

export interface SparkleParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  shape:
    | 'circle'
    | 'star'
    | 'heart'
    | 'pearl'
    | 'petal'
    | 'confetti'
    | 'bubble'
    | 'coin'
    | 'slip';
  rotation: number;
  vRotation: number;
  life: number;
  maxLife: number;
  gravity: number;
  drag: number;
  label?: string;
  poppable?: boolean;
}

export interface DucklingEntity {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  scale: number;
  hopPhase: number;
  squeakTimer: number;
  color: string;
}

export interface SoftbodyNode {
  restX: number;
  restY: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
}

export interface SoftbodyState {
  cx: number;
  cy: number;
  radiusX: number;
  radiusY: number;
  nodes: SoftbodyNode[];
  squishEnergy: number;
  kneadProgress: number;
}

export interface FeverCandy {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  color: string;
  coreColor: string;
  highlightColor: string;
  material: ShellMaterial;
  popped: boolean;
  popAnim: number;
  shape: 'pill' | 'circle' | 'gem' | 'star';
  rotation: number;
}

export interface SqueegeeState {
  active: boolean;
  progress: number;
}

export interface DanmakuItem {
  id: number;
  text: string;
  color: string;
  accent?: boolean;
  createdAt: number;
}

export interface StampImprint {
  grade: RatingGrade;
  label: string;
  color: string;
  x: number;
  y: number;
  rotation: number;
  scale: number;
}

export interface CollectionRecord {
  count: number;
  bestCrispness: number;
  rating?: RatingGrade;
  firstUnlockedAt: number;
}

export interface DiyRecipe {
  shape: DessertShape;
  coreId: string;
  layerColors: string[];
  material: ShellMaterial;
  topping: ToppingStyle;
  customName: string;
}

export interface KnockRipple {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  alpha: number;
  color: string;
}

export interface FloatingCallout {
  id: number;
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  scale: number;
  alpha: number;
  life: number;
  maxLife: number;
}

export interface RunawayBearState {
  active: boolean;
  legsPhase: number;
  offsetX: number;
  offsetY: number;
  vx: number;
  vy: number;
  caughtCount: number;
}

export interface FakeCrackOverlay {
  active: boolean;
  alpha: number;
  originX: number;
  originY: number;
  segments: CrackSegment[];
}

export interface RenderSceneSnapshot {
  squishyDef: SquishyDef;
  phase: SquishyPhase;
  activeLayerIndex: number;
  pressPressure: number;
  pointerPos: Point2D | null;
  pointerDown: boolean;
  knockPrimeCount: number;
  wobbleX: number;
  wobbleY: number;
  wobbleScaleX: number;
  wobbleScaleY: number;
  shakeX: number;
  shakeY: number;
  hitstopActive: boolean;
  softbody: SoftbodyState;
  cracks: CrackSegment[];
  shellPlates: ShellPlate[];
  brokenShellRatio: number;
  marbleMix: number;
  shards: ShardPolygon[];
  gooSplats: GooSplat[];
  particles: SparkleParticle[];
  ducklings: DucklingEntity[];
  knockRipples: KnockRipple[];
  callouts: FloatingCallout[];
  stamp: StampImprint | null;
  squeegee: SqueegeeState;
  feverActive: boolean;
  feverTimer: number;
  feverCandies: FeverCandy[];
  feverCombo: number;
  runawayBear: RunawayBearState;
  fakeCrack: FakeCrackOverlay;
  blackHolePulse: number;
  faceMood: FaceMood;
  studioTheme: StudioTheme;
  elapsedMs: number;
}
