import '../styles/main.css';
import type {
  CollectionRecord,
  DanmakuItem,
  DiyRecipe,
  GameMode,
  RatingGrade,
  SquishyDef,
  SquishyPhase,
  StudioTheme,
} from '../types/game';
import {
  RARITY_META,
  RATING_META,
  SQUISHY_CATALOG,
} from '../config/squishyCatalog';
import {
  DEFAULT_DIY_RECIPE,
  DIY_CORES,
  DIY_GLAZE_COLORS,
  DIY_MATERIALS,
  DIY_SHAPES,
  DIY_TOPPINGS,
  buildCustomSquishy,
  detectSecretCombo,
  resolveGlazeColor,
} from '../config/diyRecipes';
import { drawMiniPreview } from '../render/dessertShapes';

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

export interface StudioUiCallbacks {
  onSelectBlindBox(index: number): void;
  onNextSquishy(): void;
  onSqueegee(): void;
  onStampRating(grade: RatingGrade): void;
  onChangeMode(mode: GameMode): void;
  onPickFromCollection(id: string): void;
  onToggleMute(): void;
  onToggleDanmaku(): void;
  onToggleZen(): void;
  onToggleTheme(): void;
  onTriggerFever(): void;
  onDiySmash(recipe: DiyRecipe): void;
  onDiyDipPreviewSound(): void;
}

type CollectionFilter = 'all' | 'dessert' | 'twist';

interface TraySlotRefs {
  button: HTMLButtonElement;
  canvas: HTMLCanvasElement;
  nameEl: HTMLSpanElement;
  rarityDot: HTMLSpanElement;
  layerBadge: HTMLSpanElement;
  lastKey: string;
}

const STAMP_ORDER: readonly RatingGrade[] = ['hang', 'top', 'elite', 'npc'];
const LAYER_TAB_LABELS: readonly string[] = ['外层 ①', '中层 ②', '内层 ③'];
const MAX_DIY_LAYERS = 3;
const MAX_DANMAKU_NODES = 14;
const MAX_TOAST_NODES = 2;

function getSquishySignature(def: SquishyDef): string {
  const layerSig = def.layers
    .map((l) => `${l.color}:${l.material}:${l.topping}`)
    .join('|');
  return `${def.id}::${def.shape}::${def.rarity}::${def.spriteUrl ?? ''}::${layerSig}`;
}

type StudioIconName =
  | 'sun'
  | 'moon'
  | 'volumeOn'
  | 'volumeOff'
  | 'danmaku'
  | 'zen'
  | 'squeegee'
  | 'next';

const SVG_NS = 'http://www.w3.org/2000/svg';

function createStudioIcon(name: StudioIconName, size = 17): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.85');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');

  const add = (tag: string, attrs: Record<string, string>) => {
    const node = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) {
      node.setAttribute(k, v);
    }
    svg.appendChild(node);
  };

  switch (name) {
    case 'sun':
      add('circle', { cx: '12', cy: '12', r: '4.2' });
      add('path', {
        d: 'M12 2.5v2.2M12 19.3v2.2M4.93 4.93l1.55 1.55M17.52 17.52l1.55 1.55M2.5 12h2.2M19.3 12h2.2M4.93 19.07l1.55-1.55M17.52 6.48l1.55-1.55',
      });
      break;
    case 'moon':
      add('path', {
        d: 'M20.2 14.4A8.2 8.2 0 0 1 9.6 3.8a8.4 8.4 0 1 0 10.6 10.6Z',
      });
      break;
    case 'volumeOn':
      add('path', { d: 'M11 5.5 6.4 9.2H3.5v5.6h2.9L11 18.5V5.5Z' });
      add('path', { d: 'M15.4 8.8a4.5 4.5 0 0 1 0 6.4' });
      add('path', { d: 'M18.4 6.2a8.2 8.2 0 0 1 0 11.6' });
      break;
    case 'volumeOff':
      add('path', { d: 'M11 5.5 6.4 9.2H3.5v5.6h2.9L11 18.5V5.5Z' });
      add('path', { d: 'm16 9.5 5 5M21 9.5l-5 5' });
      break;
    case 'danmaku':
      add('path', {
        d: 'M5 6.5h14a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-7.8L7 20.5v-3H5a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2Z',
      });
      add('path', { d: 'M7.5 11.2h6M7.5 14.2h9' });
      break;
    case 'zen':
      add('path', {
        d: 'M19.5 4.5c-5.5.4-10.4 3.4-12.7 8.4-1 2.2-1.2 4.3-1.1 6.1 1.8.1 3.9-.1 6.1-1.1 5-2.3 8-7.2 7.7-13.4Z',
      });
      add('path', { d: 'M5.7 19c2.2-2.6 5.2-5.4 9.3-8.1' });
      break;
    case 'squeegee':
      // Clean minimalist silicone scraper blade + handle
      add('path', { d: 'M4 8.5h16a1.5 1.5 0 0 1 1.5 1.5v1.6a1.5 1.5 0 0 1-1.5 1.5H4A1.5 1.5 0 0 1 2.5 11.6V10A1.5 1.5 0 0 1 4 8.5Z' });
      add('path', { d: 'M5.5 8.5V6a1 1 0 0 1 1-1h11a1 1 0 0 1 1 1v2.5' });
      add('path', { d: 'M12 13.1V19a1.8 1.8 0 0 1-1.8 1.8h-.4' });
      break;
    case 'next':
      add('path', { d: 'M20 7v5h-5' });
      add('path', { d: 'M4 17v-5h5' });
      add('path', {
        d: 'M6.4 9.2A7 7 0 0 1 18.8 7.5L20 9M17.6 14.8A7 7 0 0 1 5.2 16.5L4 15',
      });
      break;
  }

  return svg;
}

function createEl<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined) el.textContent = text;
  return el;
}

function defaultPhaseHint(phase: SquishyPhase): string {
  switch (phase) {
    case 'intact':
      return '轻点敲壳听脆声 · 按压或划动把脆皮一片片捏碎';
    case 'cracking':
      return '脆壳开裂中 · 继续戳或划开剩余脆皮，越捏越碎！';
    case 'shattered':
    case 'kneading':
      return '继续揉捏听踩雪声与混色拉丝 · 盖章评级或换下一颗';
  }
}

export class StudioUI {
  private readonly root: HTMLElement;
  private readonly callbacks: StudioUiCallbacks;

  // Core DOM anchors
  private readonly shell: HTMLDivElement;
  private readonly canvas: HTMLCanvasElement;
  private readonly danmakuLayer: HTMLDivElement;
  private readonly toastStack: HTMLDivElement;

  // Top Bar refs
  private readonly scoreValueEl: HTMLSpanElement;
  private readonly comboChipEl: HTMLSpanElement;
  private readonly modeBtnBlindbox: HTMLButtonElement;
  private readonly modeBtnCollection: HTMLButtonElement;
  private readonly modeBtnDiy: HTMLButtonElement;
  private readonly modeCollectionCountEl: HTMLSpanElement;

  private readonly rarityPillEl: HTMLSpanElement;
  private readonly activeNameEl: HTMLSpanElement;
  private readonly brokenBadgeEl: HTMLSpanElement;
  private readonly layerPipsEl: HTMLDivElement;
  private readonly feverBtn: HTMLButtonElement;
  private readonly feverFillEl: HTMLSpanElement;
  private readonly feverTextEl: HTMLSpanElement;

  private readonly btnTheme: HTMLButtonElement;
  private readonly btnMute: HTMLButtonElement;
  private readonly btnDanmaku: HTMLButtonElement;
  private readonly btnZen: HTMLButtonElement;

  // Lower floating refs
  private readonly hintPillEl: HTMLDivElement;
  private readonly stampBarEl: HTMLDivElement;
  private readonly stampCrispTagEl: HTMLSpanElement;
  private readonly stampButtons = new Map<RatingGrade, HTMLButtonElement>();

  // Bottom dock refs
  private readonly traySlots: TraySlotRefs[] = [];
  private readonly btnSqueegee: HTMLButtonElement;
  private readonly btnNext: HTMLButtonElement;

  // Collection modal refs
  private readonly collectionBackdrop: HTMLDivElement;
  private readonly collectionProgressText: HTMLSpanElement;
  private readonly collectionProgressFill: HTMLDivElement;
  private readonly collectionGrid: HTMLDivElement;
  private readonly filterButtons = new Map<CollectionFilter, HTMLButtonElement>();
  private collectionFilter: CollectionFilter = 'all';
  private collectionRecords: Record<string, CollectionRecord> = {};
  private collectionUnlockedCount = 0;
  private collectionDirty = true;

  // DIY modal refs
  private readonly diyBackdrop: HTMLDivElement;
  private readonly diyPreviewCanvas: HTMLCanvasElement;
  private readonly diyPreviewNameEl: HTMLDivElement;
  private readonly diyPreviewSubEl: HTMLDivElement;
  private readonly diyStackPipsEl: HTMLDivElement;
  private readonly diySecretBannerEl: HTMLDivElement;
  private readonly diyNameInput: HTMLInputElement;
  private readonly diyShapeGrid: HTMLDivElement;
  private readonly diyCoreGrid: HTMLDivElement;
  private readonly diyLayerBar: HTMLDivElement;
  private readonly diyColorGrid: HTMLDivElement;
  private readonly diyMaterialGrid: HTMLDivElement;
  private readonly diyToppingGrid: HTMLDivElement;
  private diyRecipe: DiyRecipe = {
    ...DEFAULT_DIY_RECIPE,
    layerColors: [...DEFAULT_DIY_RECIPE.layerColors],
  };
  private diySelectedLayerIndex = 0;

  // Cached HUD diff state (zero unnecessary DOM churn at 60fps)
  private currentMode: GameMode = 'blindbox';
  private zenMode = false;
  private danmakuEnabled = true;
  private lastTheme: StudioTheme | null = null;
  private lastScore = -1;
  private lastCombo = -1;
  private lastMuted: boolean | null = null;
  private lastDanmakuState: boolean | null = null;
  private lastZenState: boolean | null = null;
  private lastModeState: GameMode | null = null;
  private lastActiveHeaderKey = '';
  private lastBrokenBadgeKey = '';
  private lastLayerPipsKey = '';
  private lastFeverKey = '';
  private lastHintText = '';
  private lastStampVisible: boolean | null = null;
  private lastCrispnessText = '';
  private lastStampedGrade: RatingGrade | undefined | null = null;
  private lastCanCleanDesk: boolean | null = null;
  private lastSelectedTrayIndex = -1;
  private lastUnlockedHudKey = '';
  private lastScoreBumpAt = 0;
  private feverReadyToClick = false;
  private feverActive = false;

  // Danmaku lane scheduler & active timer tracking
  private laneLastUsedAt: number[] = [0, 0, 0];
  private readonly activeTimers = new Set<number>();
  private readonly handleKeyDown: (e: KeyboardEvent) => void;
  private destroyed = false;

  constructor(root: HTMLElement, callbacks: StudioUiCallbacks) {
    this.root = root;
    this.callbacks = callbacks;

    this.root.innerHTML = '';

    // 1. Shell & full-viewport stage canvas
    this.shell = createEl('div', 'studio-shell');
    this.shell.dataset.theme = 'slate';
    this.shell.dataset.zen = 'false';
    this.shell.dataset.modalOpen = 'false';

    this.canvas = createEl('canvas');
    this.canvas.id = 'stage-canvas';
    this.canvas.setAttribute('aria-label', '脆皮捏捏工坊互动台');
    this.shell.appendChild(this.canvas);

    // 2. Danmaku stream layer (upper safe band)
    this.danmakuLayer = createEl('div', 'danmaku-layer');
    this.danmakuLayer.id = 'danmaku-layer';
    this.danmakuLayer.setAttribute('aria-hidden', 'true');
    this.shell.appendChild(this.danmakuLayer);

    // 3. Toast notification stack
    this.toastStack = createEl('div', 'toast-stack');
    this.toastStack.id = 'toast-stack';
    this.toastStack.setAttribute('aria-live', 'polite');
    this.shell.appendChild(this.toastStack);

    // 4. Floating HUD Layer
    const hudLayer = createEl('div', 'hud-layer');

    // --- 4a. Top Floating Studio Bar ---
    const topBar = createEl('header', 'top-bar');

    // Top Left: Brand + Score + Mode Switch
    const topLeft = createEl('div', 'top-left');

    const brandPill = createEl('div', 'cream-capsule brand-pill');
    const brandMark = createEl('span', 'brand-mark');
    const brandDot = createEl('span', 'brand-candy', '✦');
    const brandText = createEl('span', 'brand-text-full', '爽捏之');
    brandMark.append(brandDot, brandText);

    const scoreDivider = createEl('span', 'score-divider');
    const scoreReadout = createEl('span', 'score-readout');
    this.scoreValueEl = createEl('span', 'score-value', '0');
    const scoreLabel = createEl('span', 'score-label', 'pts');
    scoreReadout.append(this.scoreValueEl, scoreLabel);

    this.comboChipEl = createEl('span', 'combo-chip', '×2');
    this.comboChipEl.hidden = true;

    brandPill.append(brandMark, scoreDivider, scoreReadout, this.comboChipEl);

    const modeSwitch = createEl('nav', 'cream-capsule mode-switch');
    modeSwitch.setAttribute('aria-label', '模式切换');

    this.modeBtnBlindbox = createEl('button', 'mode-btn is-active');
    this.modeBtnBlindbox.id = 'btn-mode-blindbox';
    this.modeBtnBlindbox.type = 'button';
    this.modeBtnBlindbox.append(createEl('span', undefined, '盲盒台'));
    this.modeBtnBlindbox.addEventListener('click', () => {
      this.callbacks.onChangeMode('blindbox');
    });

    this.modeBtnCollection = createEl('button', 'mode-btn');
    this.modeBtnCollection.id = 'btn-mode-collection';
    this.modeBtnCollection.type = 'button';
    this.modeCollectionCountEl = createEl(
      'span',
      'mode-count',
      `0/${SQUISHY_CATALOG.length}`
    );
    this.modeBtnCollection.append(
      createEl('span', undefined, '图鉴'),
      this.modeCollectionCountEl
    );
    this.modeBtnCollection.addEventListener('click', () => {
      this.callbacks.onChangeMode(
        this.currentMode === 'collection' ? 'blindbox' : 'collection'
      );
    });

    this.modeBtnDiy = createEl('button', 'mode-btn');
    this.modeBtnDiy.id = 'btn-mode-diy';
    this.modeBtnDiy.type = 'button';
    this.modeBtnDiy.append(createEl('span', undefined, 'DIY裹蜡'));
    this.modeBtnDiy.addEventListener('click', () => {
      this.callbacks.onChangeMode(
        this.currentMode === 'diy' ? 'blindbox' : 'diy'
      );
    });

    modeSwitch.append(
      this.modeBtnBlindbox,
      this.modeBtnCollection,
      this.modeBtnDiy
    );
    topLeft.append(brandPill, modeSwitch);

    // Top Center: Active Squishy Name + Rarity + Cracked Progress + Layer Pips + Fever Bar
    const topCenter = createEl('div', 'top-center');
    const centerCapsule = createEl('div', 'cream-capsule center-capsule');

    const activeMeta = createEl('div', 'active-meta');
    this.rarityPillEl = createEl('span', 'rarity-pill', '招牌款');
    this.activeNameEl = createEl('span', 'active-name', '巨型霜雾脆皮蓝莓');
    this.brokenBadgeEl = createEl('span', 'broken-badge', '已碎 0%');
    this.brokenBadgeEl.hidden = true;
    this.layerPipsEl = createEl('div', 'layer-pips');
    this.layerPipsEl.setAttribute('aria-label', '脆皮层数');
    activeMeta.append(
      this.rarityPillEl,
      this.activeNameEl,
      this.brokenBadgeEl,
      this.layerPipsEl
    );

    this.feverBtn = createEl('button', 'fever-btn');
    this.feverBtn.id = 'btn-fever';
    this.feverBtn.type = 'button';
    this.feverBtn.title = '攒满能量触发 10 秒糖豆暴走狂欢！';
    this.feverFillEl = createEl('span', 'fever-fill');
    this.feverTextEl = createEl('span', 'fever-text', '⚡ 狂欢 0%');
    this.feverBtn.append(this.feverFillEl, this.feverTextEl);
    this.feverBtn.addEventListener('click', () => {
      if (this.feverActive) {
        this.showToast('狂欢进行中！划屏连爆彩虹脆糖！', 'dopamine');
      } else if (this.feverReadyToClick) {
        this.callbacks.onTriggerFever();
      } else {
        this.showToast('继续捏脆或揉捏攒满狂欢条，解锁全屏糖豆扫荡！', 'info');
      }
    });

    centerCapsule.append(activeMeta, this.feverBtn);
    topCenter.appendChild(centerCapsule);

    // Top Right: Tabletop Theme, Audio Mute, Danmaku, Zen ASMR
    const topRight = createEl('div', 'top-right');

    this.btnTheme = createEl('button', 'icon-btn icon-btn-theme');
    this.btnTheme.id = 'btn-theme';
    this.btnTheme.type = 'button';
    this.btnTheme.title = '切换深石台 / 奶油微水泥桌面 (T)';
    this.btnTheme.setAttribute('aria-label', '切换桌面风格');
    this.btnTheme.appendChild(createStudioIcon('sun', 17));
    this.btnTheme.addEventListener('click', () =>
      this.callbacks.onToggleTheme()
    );

    this.btnMute = createEl('button', 'icon-btn');
    this.btnMute.id = 'btn-mute';
    this.btnMute.type = 'button';
    this.btnMute.title = '切换 ASMR 音效 (M)';
    this.btnMute.setAttribute('aria-label', '切换音效');
    this.btnMute.appendChild(createStudioIcon('volumeOn', 17));
    this.btnMute.addEventListener('click', () => this.callbacks.onToggleMute());

    this.btnDanmaku = createEl('button', 'icon-btn');
    this.btnDanmaku.id = 'btn-danmaku';
    this.btnDanmaku.type = 'button';
    this.btnDanmaku.title = '切换直播间弹幕';
    this.btnDanmaku.setAttribute('aria-label', '切换弹幕');
    this.btnDanmaku.appendChild(createStudioIcon('danmaku', 17));
    this.btnDanmaku.addEventListener('click', () =>
      this.callbacks.onToggleDanmaku()
    );

    this.btnZen = createEl('button', 'icon-btn');
    this.btnZen.id = 'btn-zen';
    this.btnZen.type = 'button';
    this.btnZen.title = '切换纯净 ASMR 禅意模式 (Z)';
    this.btnZen.setAttribute('aria-label', '切换禅意模式');
    this.btnZen.append(
      createStudioIcon('zen', 17),
      createEl('span', 'zen-btn-label', '退出纯净')
    );
    this.btnZen.addEventListener('click', () => this.callbacks.onToggleZen());

    topRight.append(this.btnTheme, this.btnMute, this.btnDanmaku, this.btnZen);

    topBar.append(topLeft, topCenter, topRight);
    hudLayer.appendChild(topBar);

    // --- 4b. Lower Floating Zone: Rating Stamp Bar + Subtle Hint Pill ---
    const lowerFloatZone = createEl('div', 'lower-float-zone');

    this.stampBarEl = createEl('div', 'stamp-bar');
    this.stampBarEl.id = 'stamp-bar';
    const stampHead = createEl('div', 'stamp-bar-head');
    stampHead.appendChild(createEl('span', 'stamp-bar-title', '给这颗盖章'));
    this.stampCrispTagEl = createEl('span', 'stamp-crisp-tag', '脆度 95%');
    stampHead.appendChild(this.stampCrispTagEl);

    const stampGroup = createEl('div', 'stamp-btn-group');
    for (const grade of STAMP_ORDER) {
      const meta = RATING_META[grade];
      const btn = createEl('button', 'stamp-btn');
      btn.id = `stamp-${grade}`;
      btn.type = 'button';
      btn.title = meta.caption;
      btn.style.setProperty('--stamp-color', meta.color);
      btn.style.setProperty('--stamp-bg', meta.bgColor);
      btn.style.setProperty('--stamp-border', meta.borderColor);
      btn.textContent = meta.label.replace(/!$/, '');
      btn.addEventListener('click', () => {
        this.triggerStampBounce(btn);
        this.callbacks.onStampRating(grade);
      });
      this.stampButtons.set(grade, btn);
      stampGroup.appendChild(btn);
    }

    this.stampBarEl.append(stampHead, stampGroup);

    this.hintPillEl = createEl(
      'div',
      'hint-pill',
      '轻点敲壳听脆声 · 按压或划动把脆皮一片片捏碎'
    );
    this.hintPillEl.id = 'hint-pill';

    lowerFloatZone.append(this.stampBarEl, this.hintPillEl);
    hudLayer.appendChild(lowerFloatZone);

    // --- 4c. Bottom Blind-Box Conveyor Dock ---
    const dock = createEl('section', 'blindbox-dock');
    dock.id = 'blindbox-dock';
    dock.setAttribute('aria-label', '盲盒托盘与桌面工具');

    const traySlotsWrap = createEl('div', 'tray-slots');
    for (let i = 0; i < 4; i++) {
      const slotIndex = i;
      const cardBtn = createEl('button', 'tray-card');
      cardBtn.id = `tray-slot-${slotIndex}`;
      cardBtn.type = 'button';
      cardBtn.dataset.trayIndex = String(slotIndex);

      const rarityDot = createEl('span', 'tray-rarity-dot rarity-common');
      const layerBadge = createEl('span', 'tray-layer-badge');
      layerBadge.hidden = true;

      const miniCanvas = createEl('canvas', 'tray-canvas');
      miniCanvas.width = 128;
      miniCanvas.height = 128;

      const nameEl = createEl('span', 'tray-name', '盲盒');

      cardBtn.append(rarityDot, layerBadge, miniCanvas, nameEl);
      cardBtn.addEventListener('click', () => {
        this.callbacks.onSelectBlindBox(slotIndex);
      });

      this.traySlots.push({
        button: cardBtn,
        canvas: miniCanvas,
        nameEl,
        rarityDot,
        layerBadge,
        lastKey: '',
      });
      traySlotsWrap.appendChild(cardBtn);
    }

    const dockActions = createEl('div', 'dock-actions');

    this.btnSqueegee = createEl('button', 'candy-action-btn btn-squeegee');
    this.btnSqueegee.id = 'btn-squeegee';
    this.btnSqueegee.type = 'button';
    this.btnSqueegee.title = '硅胶刮板一键清台 (快捷键 C)';
    const squeegeeIcon = createEl('span', 'candy-action-icon');
    squeegeeIcon.appendChild(createStudioIcon('squeegee', 19));
    this.btnSqueegee.append(
      squeegeeIcon,
      createEl('span', 'candy-action-label', '清台')
    );
    this.btnSqueegee.addEventListener('click', () =>
      this.callbacks.onSqueegee()
    );

    this.btnNext = createEl('button', 'candy-action-btn btn-next');
    this.btnNext.id = 'btn-next';
    this.btnNext.type = 'button';
    this.btnNext.title = '换下一颗新鲜脆皮盲盒 (快捷键 N)';
    const nextIcon = createEl('span', 'candy-action-icon');
    nextIcon.appendChild(createStudioIcon('next', 18));
    this.btnNext.append(
      nextIcon,
      createEl('span', 'candy-action-label', '换新')
    );
    this.btnNext.addEventListener('click', () =>
      this.callbacks.onNextSquishy()
    );

    dockActions.append(this.btnSqueegee, this.btnNext);
    dock.append(traySlotsWrap, dockActions);
    hudLayer.appendChild(dock);

    this.shell.appendChild(hudLayer);

    // 5. Collection & Free-Pick Modal
    const {
      backdrop: collBackdrop,
      progressText: collProgressText,
      progressFill: collProgressFill,
      grid: collGrid,
    } = this.buildCollectionModal();
    this.collectionBackdrop = collBackdrop;
    this.collectionProgressText = collProgressText;
    this.collectionProgressFill = collProgressFill;
    this.collectionGrid = collGrid;
    this.shell.appendChild(this.collectionBackdrop);

    // 6. DIY 裹蜡工坊 Modal
    const diyRefs = this.buildDiyModal();
    this.diyBackdrop = diyRefs.backdrop;
    this.diyPreviewCanvas = diyRefs.previewCanvas;
    this.diyPreviewNameEl = diyRefs.previewNameEl;
    this.diyPreviewSubEl = diyRefs.previewSubEl;
    this.diyStackPipsEl = diyRefs.stackPipsEl;
    this.diySecretBannerEl = diyRefs.secretBannerEl;
    this.diyNameInput = diyRefs.nameInput;
    this.diyShapeGrid = diyRefs.shapeGrid;
    this.diyCoreGrid = diyRefs.coreGrid;
    this.diyLayerBar = diyRefs.layerBar;
    this.diyColorGrid = diyRefs.colorGrid;
    this.diyMaterialGrid = diyRefs.materialGrid;
    this.diyToppingGrid = diyRefs.toppingGrid;
    this.shell.appendChild(this.diyBackdrop);

    this.root.appendChild(this.shell);

    // Render initial DIY controls & preview once
    this.renderDiyControls();
    this.refreshDiyPreview(false);

    // Close open modal cleanly on Escape (respecting IME composition)
    this.handleKeyDown = (event: KeyboardEvent) => {
      if (event.isComposing) return;
      if (event.key === 'Escape' && this.currentMode !== 'blindbox') {
        event.stopImmediatePropagation();
        this.callbacks.onChangeMode('blindbox');
      }
    };
    window.addEventListener('keydown', this.handleKeyDown);
  }

  public getCanvas(): HTMLCanvasElement {
    return this.canvas;
  }

  public updateHud(state: UiHudSnapshot): void {
    if (this.destroyed) return;

    this.currentMode = state.mode;
    this.zenMode = state.zenMode;
    this.danmakuEnabled = state.danmakuEnabled;

    // 0. Studio Theme (slate / cream)
    if (state.studioTheme !== this.lastTheme) {
      this.lastTheme = state.studioTheme;
      this.shell.dataset.theme = state.studioTheme;
      document.body.style.background =
        state.studioTheme === 'cream' ? '#EFE9DF' : '#181A20';
      this.btnTheme.replaceChildren(
        createStudioIcon(state.studioTheme === 'slate' ? 'sun' : 'moon', 17)
      );
      this.btnTheme.title =
        state.studioTheme === 'slate'
          ? '切换至奶油微水泥桌面 (T)'
          : '切换至深灰石材桌面 (T)';
      this.btnTheme.setAttribute(
        'aria-pressed',
        String(state.studioTheme === 'cream')
      );
    }

    // 1. Score & Combo
    const roundedScore = Math.max(0, Math.floor(state.score));
    if (roundedScore !== this.lastScore) {
      const gained = this.lastScore >= 0 && roundedScore > this.lastScore;
      this.lastScore = roundedScore;
      this.scoreValueEl.textContent = roundedScore.toLocaleString('zh-CN');
      if (gained) {
        const now = performance.now();
        if (now - this.lastScoreBumpAt > 180) {
          this.lastScoreBumpAt = now;
          this.scoreValueEl.classList.remove('is-popping');
          void this.scoreValueEl.offsetWidth;
          this.scoreValueEl.classList.add('is-popping');
        }
      }
    }

    const comboVal = Math.max(0, Math.floor(state.combo));
    if (comboVal !== this.lastCombo) {
      this.lastCombo = comboVal;
      if (comboVal >= 2) {
        this.comboChipEl.hidden = false;
        this.comboChipEl.textContent = `×${comboVal}`;
      } else {
        this.comboChipEl.hidden = true;
      }
    }

    // 2. Mode & Modal Visibility
    if (state.mode !== this.lastModeState) {
      this.lastModeState = state.mode;
      this.modeBtnBlindbox.classList.toggle(
        'is-active',
        state.mode === 'blindbox'
      );
      this.modeBtnCollection.classList.toggle(
        'is-active',
        state.mode === 'collection'
      );
      this.modeBtnDiy.classList.toggle('is-active', state.mode === 'diy');

      const modalOpen = state.mode !== 'blindbox';
      this.shell.dataset.modalOpen = modalOpen ? 'true' : 'false';
      if (modalOpen) {
        this.toastStack.innerHTML = '';
      }

      const collOpen = state.mode === 'collection';
      this.collectionBackdrop.classList.toggle('is-open', collOpen);
      this.collectionBackdrop.setAttribute('aria-hidden', String(!collOpen));
      if (collOpen && this.collectionDirty) {
        this.renderCollectionGrid();
      }

      const diyOpen = state.mode === 'diy';
      this.diyBackdrop.classList.toggle('is-open', diyOpen);
      this.diyBackdrop.setAttribute('aria-hidden', String(!diyOpen));
      if (diyOpen) {
        this.refreshDiyPreview(false);
      }
    }

    // 3. Collection Count Pill
    const totalCatalog = state.totalCatalogCount || SQUISHY_CATALOG.length;
    const unlockedHudKey = `${state.unlockedCount}/${totalCatalog}`;
    if (unlockedHudKey !== this.lastUnlockedHudKey) {
      this.lastUnlockedHudKey = unlockedHudKey;
      this.modeCollectionCountEl.textContent = unlockedHudKey;
      this.updateCollectionProgressUi(state.unlockedCount, totalCatalog);
    }

    // 4. Right Icon Controls (Mute, Danmaku, Zen)
    if (state.muted !== this.lastMuted) {
      this.lastMuted = state.muted;
      this.btnMute.replaceChildren(
        createStudioIcon(state.muted ? 'volumeOff' : 'volumeOn', 17)
      );
      this.btnMute.classList.toggle('is-off', state.muted);
      this.btnMute.setAttribute('aria-pressed', String(state.muted));
    }

    if (state.danmakuEnabled !== this.lastDanmakuState) {
      this.lastDanmakuState = state.danmakuEnabled;
      this.btnDanmaku.classList.toggle('is-off', !state.danmakuEnabled);
      this.btnDanmaku.classList.toggle('is-highlighted', state.danmakuEnabled);
      this.btnDanmaku.setAttribute('aria-pressed', String(state.danmakuEnabled));
      this.danmakuLayer.classList.toggle('is-hidden', !state.danmakuEnabled);
    }

    if (state.zenMode !== this.lastZenState) {
      this.lastZenState = state.zenMode;
      this.shell.dataset.zen = state.zenMode ? 'true' : 'false';
      this.btnZen.classList.toggle('is-highlighted', state.zenMode);
      this.btnZen.setAttribute('aria-pressed', String(state.zenMode));
    }

    // 5. Center Capsule: Active Squishy Name + Rarity Badge + Live Broken %
    const def = state.activeDef;
    const activeHeaderKey = `${def.id}::${def.name}::${def.rarity}`;
    if (activeHeaderKey !== this.lastActiveHeaderKey) {
      this.lastActiveHeaderKey = activeHeaderKey;
      const rarityMeta = RARITY_META[def.rarity];
      this.rarityPillEl.textContent = rarityMeta.label;
      this.rarityPillEl.dataset.rarity = def.rarity;
      this.activeNameEl.textContent = def.name;
      this.activeNameEl.title = `${def.name} · ${def.subtitle}`;
    }

    const showBrokenBadge =
      state.phase === 'cracking' && state.brokenPercent > 0 && state.brokenPercent < 100;
    const brokenKey = showBrokenBadge ? `已碎 ${state.brokenPercent}%` : '';
    if (brokenKey !== this.lastBrokenBadgeKey) {
      this.lastBrokenBadgeKey = brokenKey;
      this.brokenBadgeEl.hidden = !showBrokenBadge;
      if (showBrokenBadge) {
        this.brokenBadgeEl.textContent = brokenKey;
      }
    }

    // 6. Multi-layer Crisp Pip Dots
    const layerCount = Math.max(1, state.totalLayers || def.layers.length);
    const layerColorsKey = def.layers.map((l) => l.color).join(',');
    const pipsKey = `${def.id}|${layerCount}|${state.activeLayerIndex}|${state.phase}|${layerColorsKey}`;
    if (pipsKey !== this.lastLayerPipsKey) {
      this.lastLayerPipsKey = pipsKey;
      this.renderLayerPips(def, layerCount, state.activeLayerIndex, state.phase);
    }

    // 7. Sleek Champagne-Rose Fever Bar
    this.feverActive = state.feverActive;
    const clampedGauge = Math.max(0, Math.min(100, state.feverGauge));
    const displayPct = Math.round(clampedGauge);
    const timeRounded = state.feverActive
      ? Math.max(0, state.feverTimeLeft).toFixed(1)
      : '';
    const feverKey = `${state.feverActive}|${displayPct}|${timeRounded}`;
    if (feverKey !== this.lastFeverKey) {
      this.lastFeverKey = feverKey;
      if (state.feverActive) {
        this.feverReadyToClick = false;
        const pctLeft = Math.max(
          0,
          Math.min(100, (state.feverTimeLeft / 10) * 100)
        );
        this.feverFillEl.style.width = `${pctLeft.toFixed(1)}%`;
        this.feverBtn.classList.add('is-active');
        this.feverBtn.classList.remove('is-ready');
        this.feverTextEl.textContent = `狂欢 ${timeRounded}s`;
      } else if (clampedGauge >= 100) {
        this.feverReadyToClick = true;
        this.feverFillEl.style.width = '100%';
        this.feverBtn.classList.add('is-ready');
        this.feverBtn.classList.remove('is-active');
        this.feverTextEl.textContent = '⚡ 开启狂欢';
      } else {
        this.feverReadyToClick = false;
        this.feverFillEl.style.width = `${displayPct}%`;
        this.feverBtn.classList.remove('is-ready', 'is-active');
        this.feverTextEl.textContent = `⚡ ${displayPct}%`;
      }
    }

    // 8. Contextual Interaction Hint Pill
    const resolvedHint = state.hintText?.trim() || defaultPhaseHint(state.phase);
    if (resolvedHint !== this.lastHintText) {
      this.lastHintText = resolvedHint;
      this.hintPillEl.textContent = resolvedHint;
      this.hintPillEl.classList.toggle('is-empty', resolvedHint.length === 0);
    }

    // 9. Floating Rating Stamp Bar
    const shouldShowStamp =
      state.canStamp &&
      state.mode === 'blindbox' &&
      !state.zenMode &&
      !state.feverActive;
    if (shouldShowStamp !== this.lastStampVisible) {
      this.lastStampVisible = shouldShowStamp;
      this.stampBarEl.classList.toggle('is-visible', shouldShowStamp);
      this.stampBarEl.setAttribute('aria-hidden', String(!shouldShowStamp));
    }

    const crispVal = Math.max(0, Math.min(100, Math.round(state.lastCrispness)));
    const crispText = crispVal > 0 ? `脆度 ${crispVal}%` : '已爆浆';
    if (crispText !== this.lastCrispnessText) {
      this.lastCrispnessText = crispText;
      this.stampCrispTagEl.textContent = crispText;
    }

    if (state.currentRating !== this.lastStampedGrade) {
      this.lastStampedGrade = state.currentRating;
      for (const [grade, btn] of this.stampButtons) {
        const isStamped = state.currentRating === grade;
        btn.classList.toggle('is-stamped', isStamped);
        btn.setAttribute('aria-pressed', String(isStamped));
      }
    }

    // 10. Squeegee Mess Pulse
    if (state.canCleanDesk !== this.lastCanCleanDesk) {
      this.lastCanCleanDesk = state.canCleanDesk;
      this.btnSqueegee.classList.toggle('has-mess', state.canCleanDesk);
    }

    // 11. Blind-Box Conveyor Dock (4 live mini-canvas slots)
    const trayCount = state.trayDefs.length;
    for (let i = 0; i < this.traySlots.length; i++) {
      const slot = this.traySlots[i];
      const itemDef = i < trayCount ? state.trayDefs[i] : undefined;
      if (!itemDef) {
        slot.button.hidden = true;
        continue;
      }
      slot.button.hidden = false;

      const sig = getSquishySignature(itemDef);
      if (sig !== slot.lastKey) {
        slot.lastKey = sig;
        drawMiniPreview(slot.canvas, itemDef);
        slot.nameEl.textContent = itemDef.name;
        slot.button.title = `${itemDef.name} — ${itemDef.subtitle}`;
        slot.rarityDot.className = `tray-rarity-dot rarity-${itemDef.rarity}`;
        if (itemDef.layers.length > 1) {
          slot.layerBadge.hidden = false;
          slot.layerBadge.textContent = `×${itemDef.layers.length}`;
        } else {
          slot.layerBadge.hidden = true;
        }
      }
    }

    if (state.selectedTrayIndex !== this.lastSelectedTrayIndex) {
      this.lastSelectedTrayIndex = state.selectedTrayIndex;
      for (let i = 0; i < this.traySlots.length; i++) {
        const selected = i === state.selectedTrayIndex;
        this.traySlots[i].button.classList.toggle('is-selected', selected);
        this.traySlots[i].button.setAttribute('aria-current', selected ? 'true' : 'false');
      }
    }
  }

  public pushDanmaku(item: DanmakuItem): void {
    if (
      this.destroyed ||
      !this.danmakuEnabled ||
      this.zenMode ||
      this.currentMode !== 'blindbox'
    ) {
      return;
    }

    // Trim oldest pill if hitting cap
    while (this.danmakuLayer.childElementCount >= MAX_DANMAKU_NODES) {
      this.danmakuLayer.firstElementChild?.remove();
    }

    const isNarrow = window.innerWidth <= 760;
    const laneCount = isNarrow ? 2 : 3;
    const laneSpacing = isNarrow ? 32 : 31;

    // Pick the lane that has rested the longest to avoid overlapping pills
    let bestLane = 0;
    let oldestTime = Infinity;
    for (let i = 0; i < laneCount; i++) {
      const t = this.laneLastUsedAt[i] ?? 0;
      if (t < oldestTime) {
        oldestTime = t;
        bestLane = i;
      }
    }
    this.laneLastUsedAt[bestLane] = performance.now();

    const pill = createEl(
      'div',
      item.accent ? 'danmaku-pill is-accent' : 'danmaku-pill'
    );
    pill.style.top = `${4 + bestLane * laneSpacing}px`;
    const durationSec = 6.8 + Math.random() * 2.1;
    pill.style.setProperty('--dm-duration', `${durationSec.toFixed(2)}s`);

    const dot = createEl('span', 'danmaku-dot');
    dot.style.background = item.color;

    const textSpan = createEl('span', 'danmaku-text', item.text);

    pill.append(dot, textSpan);
    this.danmakuLayer.appendChild(pill);

    let removed = false;
    const cleanup = () => {
      if (removed) return;
      removed = true;
      pill.remove();
    };

    pill.addEventListener('animationend', cleanup, { once: true });
    this.scheduleTimer(cleanup, Math.ceil((durationSec + 0.5) * 1000));
  }

  public syncCollection(
    records: Record<string, CollectionRecord>,
    unlockedCount: number
  ): void {
    if (this.destroyed) return;
    this.collectionRecords = { ...records };
    this.collectionUnlockedCount = unlockedCount;
    this.collectionDirty = true;

    const total = SQUISHY_CATALOG.length;
    const key = `${unlockedCount}/${total}`;
    if (key !== this.lastUnlockedHudKey) {
      this.lastUnlockedHudKey = key;
      this.modeCollectionCountEl.textContent = key;
    }
    this.updateCollectionProgressUi(unlockedCount, total);

    if (this.currentMode === 'collection') {
      this.renderCollectionGrid();
    }
  }

  public showToast(
    text: string,
    tone: 'dopamine' | 'twist' | 'info' = 'info'
  ): void {
    if (this.destroyed || !text.trim()) return;

    while (this.toastStack.childElementCount >= MAX_TOAST_NODES) {
      this.toastStack.firstElementChild?.remove();
    }

    const toast = createEl('div', `toast-pill tone-${tone}`, text);
    this.toastStack.appendChild(toast);

    this.scheduleTimer(() => {
      toast.classList.add('is-leaving');
      this.scheduleTimer(() => {
        toast.remove();
      }, 260);
    }, 2400);
  }

  public destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    window.removeEventListener('keydown', this.handleKeyDown);
    for (const id of this.activeTimers) {
      window.clearTimeout(id);
    }
    this.activeTimers.clear();
    this.root.innerHTML = '';
  }

  // =========================================================================
  // Private UI Builders & Helpers
  // =========================================================================

  private scheduleTimer(fn: () => void, ms: number): void {
    const id = window.setTimeout(() => {
      this.activeTimers.delete(id);
      if (!this.destroyed) {
        fn();
      }
    }, ms);
    this.activeTimers.add(id);
  }

  private triggerStampBounce(btn: HTMLButtonElement): void {
    btn.classList.remove('is-bouncing');
    void btn.offsetWidth;
    btn.classList.add('is-bouncing');
    this.scheduleTimer(() => btn.classList.remove('is-bouncing'), 450);
  }

  private renderLayerPips(
    def: SquishyDef,
    totalLayers: number,
    activeLayerIndex: number,
    phase: SquishyPhase
  ): void {
    this.layerPipsEl.innerHTML = '';
    const allBroken = phase === 'shattered' || phase === 'kneading';

    for (let i = 0; i < totalLayers; i++) {
      const pip = createEl('span', 'layer-pip');
      const layerColor = def.layers[i]?.color ?? def.core.color;
      pip.style.background = layerColor;

      if (allBroken || i < activeLayerIndex) {
        pip.classList.add('is-broken');
      } else if (i === activeLayerIndex) {
        pip.classList.add('is-current');
      }
      this.layerPipsEl.appendChild(pip);
    }
  }

  private updateCollectionProgressUi(unlocked: number, total: number): void {
    const safeTotal = Math.max(1, total);
    const pct = Math.max(0, Math.min(100, (unlocked / safeTotal) * 100));
    this.collectionProgressText.textContent = `已收集 ${unlocked} / ${safeTotal}`;
    this.collectionProgressFill.style.width = `${pct.toFixed(1)}%`;
  }

  // =========================================================================
  // Collection & Free-Pick Sheet Modal
  // =========================================================================

  private buildCollectionModal(): {
    backdrop: HTMLDivElement;
    progressText: HTMLSpanElement;
    progressFill: HTMLDivElement;
    grid: HTMLDivElement;
  } {
    const backdrop = createEl('div', 'studio-modal-backdrop');
    backdrop.id = 'collection-modal';
    backdrop.setAttribute('role', 'dialog');
    backdrop.setAttribute('aria-modal', 'true');
    backdrop.setAttribute('aria-label', '脆皮盲盒图鉴');
    backdrop.setAttribute('aria-hidden', 'true');

    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) {
        this.callbacks.onChangeMode('blindbox');
      }
    });

    const sheet = createEl('div', 'studio-sheet');

    // Header
    const header = createEl('div', 'sheet-header');
    const titleGroup = createEl('div', 'sheet-title-group');
    const title = createEl('h2', 'sheet-title', '脆皮盲盒图鉴');

    const progressPill = createEl('div', 'collection-progress-pill');
    const progressText = createEl(
      'span',
      undefined,
      `已收集 0 / ${SQUISHY_CATALOG.length}`
    );
    const progressTrack = createEl('div', 'collection-progress-track');
    const progressFill = createEl('div', 'collection-progress-fill');
    progressTrack.appendChild(progressFill);
    progressPill.append(progressText, progressTrack);
    titleGroup.append(title, progressPill);

    const headerRight = createEl('div', 'sheet-header-right');
    const luckyBtn = createEl(
      'button',
      'lucky-draw-btn',
      '✦ 抽一颗新品'
    );
    luckyBtn.id = 'btn-collection-random';
    luckyBtn.type = 'button';
    luckyBtn.addEventListener('click', () => this.handleCollectionLuckyDraw());

    const closeBtn = createEl('button', 'sheet-close-btn', '✕');
    closeBtn.id = 'btn-collection-close';
    closeBtn.type = 'button';
    closeBtn.setAttribute('aria-label', '关闭图鉴');
    closeBtn.addEventListener('click', () =>
      this.callbacks.onChangeMode('blindbox')
    );

    headerRight.append(luckyBtn, closeBtn);
    header.append(titleGroup, headerRight);

    // Body
    const body = createEl('div', 'sheet-body');

    const toolbar = createEl('div', 'collection-toolbar');
    const filterTabs = createEl('div', 'filter-tabs');
    const dessertCount = SQUISHY_CATALOG.filter(
      (i) => i.category === 'dessert'
    ).length;
    const twistCount = SQUISHY_CATALOG.filter(
      (i) => i.category === 'twist'
    ).length;

    const filterDefs: Array<{ id: CollectionFilter; label: string }> = [
      { id: 'all', label: `全部 (${SQUISHY_CATALOG.length})` },
      { id: 'dessert', label: `手作甜品 (${dessertCount})` },
      { id: 'twist', label: `整活彩蛋 (${twistCount})` },
    ];

    for (const f of filterDefs) {
      const btn = createEl(
        'button',
        f.id === 'all' ? 'filter-tab is-active' : 'filter-tab',
        f.label
      );
      btn.id = `filter-${f.id}`;
      btn.type = 'button';
      btn.addEventListener('click', () => {
        if (this.collectionFilter === f.id) return;
        this.collectionFilter = f.id;
        for (const [fid, fbtn] of this.filterButtons) {
          fbtn.classList.toggle('is-active', fid === f.id);
        }
        this.renderCollectionGrid();
      });
      this.filterButtons.set(f.id, btn);
      filterTabs.appendChild(btn);
    }

    const tip = createEl(
      'span',
      'collection-tip',
      '点击已解锁款式即可立即摆上台开捏'
    );
    toolbar.append(filterTabs, tip);

    const grid = createEl('div', 'collection-grid');
    body.append(toolbar, grid);
    sheet.append(header, body);
    backdrop.appendChild(sheet);

    return { backdrop, progressText, progressFill, grid };
  }

  private handleCollectionLuckyDraw(): void {
    const locked = SQUISHY_CATALOG.filter(
      (item) => !this.collectionRecords[item.id]
    );
    const pool = locked.length > 0 ? locked : SQUISHY_CATALOG;
    const picked = pool[Math.floor(Math.random() * pool.length)];
    if (!picked) return;

    this.callbacks.onPickFromCollection(picked.id);
    if (locked.length > 0) {
      this.showToast(`抽中待解锁盲盒《${picked.name}》！`, 'dopamine');
    } else {
      this.showToast(`全图鉴翻牌：《${picked.name}》已摆上台面`, 'dopamine');
    }
  }

  private renderCollectionGrid(): void {
    this.collectionDirty = false;
    this.collectionGrid.innerHTML = '';

    const items = SQUISHY_CATALOG.filter((item) => {
      if (this.collectionFilter === 'all') return true;
      return item.category === this.collectionFilter;
    }).sort((a, b) => {
      const aUnlocked = this.collectionRecords[a.id] ? 0 : 1;
      const bUnlocked = this.collectionRecords[b.id] ? 0 : 1;
      return aUnlocked - bUnlocked;
    });

    for (const def of items) {
      const record = this.collectionRecords[def.id];
      const unlocked = Boolean(record);
      const rarityMeta = RARITY_META[def.rarity];

      const card = createEl(
        'button',
        unlocked ? 'coll-card is-unlocked' : 'coll-card is-locked'
      );
      card.type = 'button';
      card.dataset.squishyId = def.id;

      // Top row: Rarity pill + optional player rating stamp
      const topRow = createEl('div', 'coll-top-row');
      const rarityPill = createEl('span', 'rarity-pill', rarityMeta.label);
      rarityPill.dataset.rarity = def.rarity;
      topRow.appendChild(rarityPill);

      if (unlocked && record?.rating) {
        const ratingMeta = RATING_META[record.rating];
        const stampBadge = createEl(
          'span',
          'coll-stamp-badge',
          ratingMeta.shortLabel
        );
        stampBadge.style.color = ratingMeta.color;
        stampBadge.style.borderColor = ratingMeta.color;
        topRow.appendChild(stampBadge);
      } else if (def.layers.length > 1) {
        const multiBadge = createEl(
          'span',
          'coll-stamp-badge is-multi',
          `${def.layers.length}层壳`
        );
        topRow.appendChild(multiBadge);
      }
      card.appendChild(topRow);

      // Visual Preview or Mystery Box Silhouette
      const previewWrap = createEl('div', 'coll-preview-wrap');
      if (unlocked) {
        const miniCanvas = createEl('canvas', 'coll-canvas');
        miniCanvas.width = 180;
        miniCanvas.height = 180;
        drawMiniPreview(miniCanvas, def);
        previewWrap.appendChild(miniCanvas);
      } else {
        const mystery = createEl('div', 'coll-mystery-box', '?');
        previewWrap.appendChild(mystery);
      }
      card.appendChild(previewWrap);

      if (unlocked && record) {
        card.appendChild(createEl('div', 'coll-name', def.name));
        card.appendChild(createEl('div', 'coll-subtitle', def.subtitle));

        const stats = createEl(
          'div',
          'coll-stats',
          `捏碎 ${record.count} 次 · 脆度 ${Math.round(record.bestCrispness)}`
        );
        card.appendChild(stats);

        card.appendChild(createEl('span', 'coll-pick-pill', '摆上台开捏'));

        card.addEventListener('click', () => {
          this.callbacks.onPickFromCollection(def.id);
        });
      } else {
        card.appendChild(createEl('div', 'coll-name', '未解锁款式'));
        card.appendChild(
          createEl(
            'div',
            'coll-subtitle',
            def.category === 'twist'
              ? '整活彩蛋 · 盲盒待揭晓'
              : '手作限定 · 盲盒待揭晓'
          )
        );
        card.appendChild(createEl('span', 'coll-locked-pill', '盲盒随机解锁'));

        card.addEventListener('click', () => {
          this.showToast(
            '神秘款藏在盲盒机里，点右上角「抽一颗新品」可立刻召唤',
            'info'
          );
        });
      }

      this.collectionGrid.appendChild(card);
    }

    this.updateCollectionProgressUi(
      this.collectionUnlockedCount,
      SQUISHY_CATALOG.length
    );
  }

  // =========================================================================
  // DIY 裹蜡工坊 Modal
  // =========================================================================

  private buildDiyModal(): {
    backdrop: HTMLDivElement;
    previewCanvas: HTMLCanvasElement;
    previewNameEl: HTMLDivElement;
    previewSubEl: HTMLDivElement;
    stackPipsEl: HTMLDivElement;
    secretBannerEl: HTMLDivElement;
    nameInput: HTMLInputElement;
    shapeGrid: HTMLDivElement;
    coreGrid: HTMLDivElement;
    layerBar: HTMLDivElement;
    colorGrid: HTMLDivElement;
    materialGrid: HTMLDivElement;
    toppingGrid: HTMLDivElement;
  } {
    const backdrop = createEl('div', 'studio-modal-backdrop');
    backdrop.id = 'diy-modal';
    backdrop.setAttribute('role', 'dialog');
    backdrop.setAttribute('aria-modal', 'true');
    backdrop.setAttribute('aria-label', 'DIY 裹蜡工坊');
    backdrop.setAttribute('aria-hidden', 'true');

    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) {
        this.callbacks.onChangeMode('blindbox');
      }
    });

    const sheet = createEl('div', 'studio-sheet diy-sheet');

    // Header
    const header = createEl('div', 'sheet-header');
    const titleGroup = createEl('div', 'sheet-title-group');
    titleGroup.append(
      createEl('h2', 'sheet-title', 'DIY 裹蜡甜品工坊'),
      createEl(
        'span',
        'collection-progress-pill',
        '可叠 1~3 层脆壳 · 含 8 种隐藏变异'
      )
    );

    const headerRight = createEl('div', 'sheet-header-right');
    const randomBtn = createEl('button', 'lucky-draw-btn', '✦ 随机特调');
    randomBtn.id = 'btn-diy-random';
    randomBtn.type = 'button';
    randomBtn.addEventListener('click', () => this.randomizeDiyRecipe());

    const closeBtn = createEl('button', 'sheet-close-btn', '✕');
    closeBtn.id = 'btn-diy-close';
    closeBtn.type = 'button';
    closeBtn.setAttribute('aria-label', '关闭 DIY 工坊');
    closeBtn.addEventListener('click', () =>
      this.callbacks.onChangeMode('blindbox')
    );

    headerRight.append(randomBtn, closeBtn);
    header.append(titleGroup, headerRight);

    // Body
    const body = createEl('div', 'sheet-body');
    const layout = createEl('div', 'diy-layout');

    // Left: Live Glossy Preview Podium + Secret Banner + CTA
    const previewCol = createEl('div', 'diy-preview-col');
    const podium = createEl('div', 'diy-stage-podium');
    const previewCanvas = createEl('canvas', 'diy-preview-canvas');
    previewCanvas.id = 'diy-preview-canvas';
    previewCanvas.width = 260;
    previewCanvas.height = 260;
    podium.appendChild(previewCanvas);

    const previewInfo = createEl('div', 'diy-preview-info');
    const previewNameEl = createEl('div', 'diy-preview-name');
    const previewSubEl = createEl('div', 'diy-preview-sub');
    previewInfo.append(previewNameEl, previewSubEl);

    const stackPipsEl = createEl('div', 'diy-stack-pills');
    const secretBannerEl = createEl('div', 'diy-secret-banner is-hint');

    const nameInput = createEl('input', 'diy-name-input');
    nameInput.id = 'diy-name-input';
    nameInput.type = 'text';
    nameInput.maxLength = 18;
    nameInput.placeholder = '给你的手作脆皮起个名字（选填）';
    nameInput.addEventListener('input', () => {
      this.diyRecipe.customName = nameInput.value;
      this.refreshDiyPreview(false);
    });
    nameInput.addEventListener('keydown', (e) => {
      if (e.isComposing || e.key !== 'Escape') {
        e.stopPropagation();
      }
    });

    const smashBtn = createEl('button', 'diy-smash-btn', '裹好摆台开捏');
    smashBtn.id = 'btn-diy-smash';
    smashBtn.type = 'button';
    smashBtn.addEventListener('click', () => {
      const recipeCopy: DiyRecipe = {
        ...this.diyRecipe,
        layerColors: [...this.diyRecipe.layerColors],
      };
      this.callbacks.onDiySmash(recipeCopy);
    });

    previewCol.append(
      podium,
      previewInfo,
      stackPipsEl,
      secretBannerEl,
      nameInput,
      smashBtn
    );

    // Right: Craft Selectors
    const controlsCol = createEl('div', 'diy-controls-col');

    // Section 1: 造型 (10 shapes)
    const shapeSec = this.createDiySection('1. 选择甜品模具造型', '10 款高颜值轮廓');
    const shapeGrid = createEl('div', 'diy-chip-grid');
    shapeSec.appendChild(shapeGrid);

    // Section 2: 爆浆内馅 (8 cores)
    const coreSec = this.createDiySection('2. 注入爆浆内馅', '8 种流心质地');
    const coreGrid = createEl('div', 'diy-core-grid');
    coreSec.appendChild(coreGrid);

    // Section 3: 裹蜡涂层 (1~3 stacked layers + 12 colors)
    const glazeSec = this.createDiySection(
      '3. 蘸涂多巴胺裹蜡涂层',
      '支持叠涂 1~3 层，每层独立配色！'
    );
    const layerBar = createEl('div', 'diy-layer-bar');
    const colorGrid = createEl('div', 'diy-color-grid');
    glazeSec.append(layerBar, colorGrid);

    // Section 4: 外壳脆度材质 (6 materials)
    const matSec = this.createDiySection('4. 外壳脆度材质', '决定专属 ASMR 声效');
    const materialGrid = createEl('div', 'diy-material-grid');
    matSec.appendChild(materialGrid);

    // Section 5: 表面点缀 (8 toppings)
    const topSec = this.createDiySection('5. 撒上表面点缀', '精致甜品细节');
    const toppingGrid = createEl('div', 'diy-chip-grid');
    topSec.appendChild(toppingGrid);

    controlsCol.append(shapeSec, coreSec, glazeSec, matSec, topSec);
    layout.append(previewCol, controlsCol);
    body.appendChild(layout);
    sheet.append(header, body);
    backdrop.appendChild(sheet);

    return {
      backdrop,
      previewCanvas,
      previewNameEl,
      previewSubEl,
      stackPipsEl,
      secretBannerEl,
      nameInput,
      shapeGrid,
      coreGrid,
      layerBar,
      colorGrid,
      materialGrid,
      toppingGrid,
    };
  }

  private createDiySection(title: string, subtitle: string): HTMLDivElement {
    const sec = createEl('div', 'diy-section');
    const head = createEl('div', 'diy-section-head');
    head.append(
      createEl('span', 'diy-section-title', title),
      createEl('span', 'diy-section-sub', subtitle)
    );
    sec.appendChild(head);
    return sec;
  }

  private randomizeDiyRecipe(): void {
    const pick = <T,>(arr: readonly T[]): T =>
      arr[Math.floor(Math.random() * arr.length)];
    const layerCount = 1 + Math.floor(Math.random() * MAX_DIY_LAYERS);
    const shuffledColors = [...DIY_GLAZE_COLORS].sort(() => Math.random() - 0.5);
    const chosenColors = shuffledColors
      .slice(0, layerCount)
      .map((c) => c.color);

    this.diyRecipe = {
      shape: pick(DIY_SHAPES).shape,
      coreId: pick(DIY_CORES).id,
      layerColors: chosenColors,
      material: pick(DIY_MATERIALS).material,
      topping: pick(DIY_TOPPINGS).topping,
      customName: '',
    };
    this.diySelectedLayerIndex = 0;
    this.diyNameInput.value = '';
    this.renderDiyControls();
    this.refreshDiyPreview(true);
    this.callbacks.onDiyDipPreviewSound();
  }

  private renderDiyControls(): void {
    // 1. Shapes (10)
    this.diyShapeGrid.innerHTML = '';
    for (const opt of DIY_SHAPES) {
      const btn = createEl(
        'button',
        this.diyRecipe.shape === opt.shape ? 'diy-chip is-selected' : 'diy-chip',
        `${opt.emoji} ${opt.name}`
      );
      btn.type = 'button';
      btn.title = opt.hint;
      btn.addEventListener('click', () => {
        this.diyRecipe.shape = opt.shape;
        this.renderDiyControls();
        this.refreshDiyPreview(true);
        this.callbacks.onDiyDipPreviewSound();
      });
      this.diyShapeGrid.appendChild(btn);
    }

    // 2. Cores (8)
    this.diyCoreGrid.innerHTML = '';
    for (const opt of DIY_CORES) {
      const card = createEl(
        'button',
        this.diyRecipe.coreId === opt.id
          ? 'diy-core-card is-selected'
          : 'diy-core-card'
      );
      card.type = 'button';

      const orb = createEl('span', 'diy-core-orb');
      orb.style.background = `radial-gradient(circle at 32% 28%, ${opt.spec.highlightColor}, ${opt.spec.color} 60%, ${opt.spec.secondaryColor})`;

      const meta = createEl('div', 'diy-core-meta');
      meta.append(
        createEl('div', 'diy-core-name', `${opt.emoji} ${opt.name}`),
        createEl('div', 'diy-core-sub', opt.subtitle)
      );

      card.append(orb, meta);
      card.addEventListener('click', () => {
        this.diyRecipe.coreId = opt.id;
        this.renderDiyControls();
        this.refreshDiyPreview(true);
        this.callbacks.onDiyDipPreviewSound();
      });
      this.diyCoreGrid.appendChild(card);
    }

    // 3a. Stacked Layer Tabs + Add/Remove Layer Buttons (1..3 layers)
    this.diyLayerBar.innerHTML = '';
    const layers = this.diyRecipe.layerColors;
    if (this.diySelectedLayerIndex >= layers.length) {
      this.diySelectedLayerIndex = layers.length - 1;
    }

    for (let i = 0; i < layers.length; i++) {
      const layerIdx = i;
      const colorSpec = resolveGlazeColor(layers[layerIdx]);
      const tab = createEl(
        'button',
        layerIdx === this.diySelectedLayerIndex
          ? 'diy-layer-tab is-active'
          : 'diy-layer-tab'
      );
      tab.type = 'button';
      const dot = createEl('span', 'diy-stack-dot');
      dot.style.background = colorSpec.color;
      tab.append(
        dot,
        createEl('span', undefined, LAYER_TAB_LABELS[layerIdx] ?? `第${layerIdx + 1}层`)
      );
      tab.addEventListener('click', () => {
        this.diySelectedLayerIndex = layerIdx;
        this.renderDiyControls();
      });
      this.diyLayerBar.appendChild(tab);
    }

    const addBtn = createEl('button', 'diy-layer-op-btn is-add', '+ 叠一层蜡');
    addBtn.id = 'btn-diy-add-layer';
    addBtn.type = 'button';
    addBtn.disabled = layers.length >= MAX_DIY_LAYERS;
    addBtn.addEventListener('click', () => {
      if (this.diyRecipe.layerColors.length >= MAX_DIY_LAYERS) return;
      const usedIds = new Set(
        this.diyRecipe.layerColors.map((c) => resolveGlazeColor(c).id)
      );
      const nextColor =
        DIY_GLAZE_COLORS.find((c) => !usedIds.has(c.id)) ??
        DIY_GLAZE_COLORS[this.diyRecipe.layerColors.length % DIY_GLAZE_COLORS.length];
      this.diyRecipe.layerColors.push(nextColor.color);
      this.diySelectedLayerIndex = this.diyRecipe.layerColors.length - 1;
      this.renderDiyControls();
      this.refreshDiyPreview(true);
      this.callbacks.onDiyDipPreviewSound();
    });

    const removeBtn = createEl('button', 'diy-layer-op-btn is-remove', '− 减一层');
    removeBtn.id = 'btn-diy-remove-layer';
    removeBtn.type = 'button';
    removeBtn.disabled = layers.length <= 1;
    removeBtn.addEventListener('click', () => {
      if (this.diyRecipe.layerColors.length <= 1) return;
      this.diyRecipe.layerColors.splice(this.diySelectedLayerIndex, 1);
      this.diySelectedLayerIndex = Math.max(
        0,
        Math.min(this.diySelectedLayerIndex, this.diyRecipe.layerColors.length - 1)
      );
      this.renderDiyControls();
      this.refreshDiyPreview(true);
    });

    this.diyLayerBar.append(addBtn, removeBtn);

    // 3b. 12 Glossy Glaze Color Swatches for active layer
    this.diyColorGrid.innerHTML = '';
    const activeColorSpec = resolveGlazeColor(
      this.diyRecipe.layerColors[this.diySelectedLayerIndex] ??
        DIY_GLAZE_COLORS[0].color
    );

    for (const opt of DIY_GLAZE_COLORS) {
      const selected = activeColorSpec.id === opt.id;
      const swatch = createEl(
        'button',
        selected ? 'diy-color-swatch is-selected' : 'diy-color-swatch'
      );
      swatch.type = 'button';
      swatch.title = opt.name;

      const ball = createEl('span', 'diy-swatch-ball');
      ball.style.background = `radial-gradient(circle at 30% 26%, ${opt.highlightColor}, ${opt.color} 64%, ${opt.rimColor})`;

      const label = createEl('span', 'diy-swatch-name', opt.name);
      swatch.append(ball, label);

      swatch.addEventListener('click', () => {
        this.diyRecipe.layerColors[this.diySelectedLayerIndex] = opt.color;
        this.renderDiyControls();
        this.refreshDiyPreview(true);
        this.callbacks.onDiyDipPreviewSound();
      });
      this.diyColorGrid.appendChild(swatch);
    }

    // 4. Shell Materials (6)
    this.diyMaterialGrid.innerHTML = '';
    for (const opt of DIY_MATERIALS) {
      const card = createEl(
        'button',
        this.diyRecipe.material === opt.material
          ? 'diy-material-card is-selected'
          : 'diy-material-card'
      );
      card.type = 'button';
      card.title = opt.description;

      card.append(
        createEl('div', 'diy-mat-top', `${opt.emoji} ${opt.name}`),
        createEl('span', 'diy-mat-tag', opt.soundTag)
      );
      card.addEventListener('click', () => {
        this.diyRecipe.material = opt.material;
        this.renderDiyControls();
        this.refreshDiyPreview(true);
        this.callbacks.onDiyDipPreviewSound();
      });
      this.diyMaterialGrid.appendChild(card);
    }

    // 5. Toppings (8)
    this.diyToppingGrid.innerHTML = '';
    for (const opt of DIY_TOPPINGS) {
      const btn = createEl(
        'button',
        this.diyRecipe.topping === opt.topping
          ? 'diy-chip is-selected'
          : 'diy-chip',
        `${opt.emoji} ${opt.name}`
      );
      btn.type = 'button';
      btn.addEventListener('click', () => {
        this.diyRecipe.topping = opt.topping;
        this.renderDiyControls();
        this.refreshDiyPreview(true);
        this.callbacks.onDiyDipPreviewSound();
      });
      this.diyToppingGrid.appendChild(btn);
    }
  }

  private refreshDiyPreview(dipBounce: boolean): void {
    const compiled = buildCustomSquishy(this.diyRecipe);
    drawMiniPreview(this.diyPreviewCanvas, compiled);

    if (dipBounce) {
      this.diyPreviewCanvas.classList.remove('is-dipping');
      void this.diyPreviewCanvas.offsetWidth;
      this.diyPreviewCanvas.classList.add('is-dipping');
    }

    this.diyPreviewNameEl.textContent = compiled.name;
    this.diyPreviewSubEl.textContent = compiled.subtitle;

    // Render stacked layer chips + core chip
    this.diyStackPipsEl.innerHTML = '';
    this.diyRecipe.layerColors.forEach((rawColor, idx) => {
      const col = resolveGlazeColor(rawColor);
      const chip = createEl('span', 'diy-stack-chip');
      const dot = createEl('span', 'diy-stack-dot');
      dot.style.background = col.color;
      chip.append(
        dot,
        createEl('span', undefined, `${idx === 0 ? '外' : `L${idx + 1}`} ${col.name}`)
      );
      this.diyStackPipsEl.appendChild(chip);
    });

    const coreMeta =
      DIY_CORES.find((c) => c.id === this.diyRecipe.coreId) ?? DIY_CORES[0];
    const coreChip = createEl('span', 'diy-stack-chip');
    const coreDot = createEl('span', 'diy-stack-dot');
    coreDot.style.background = coreMeta.spec.color;
    coreChip.append(coreDot, createEl('span', undefined, `芯 ${coreMeta.emoji}`));
    this.diyStackPipsEl.appendChild(coreChip);

    // Live Secret Combo Mutation Preview Banner
    const secret = detectSecretCombo(this.diyRecipe);
    if (secret) {
      this.diySecretBannerEl.className = 'diy-secret-banner is-triggered';
      this.diySecretBannerEl.textContent = `✨ 触发隐藏变异配方：《${secret.name}》！${secret.subtitle}`;
    } else {
      this.diySecretBannerEl.className = 'diy-secret-banner is-hint';
      this.diySecretBannerEl.textContent =
        '💡 小彩蛋：试试叠涂 3 层不同色，或组合特殊模具+金箔/花瓣解锁隐藏变异！';
    }
  }
}
