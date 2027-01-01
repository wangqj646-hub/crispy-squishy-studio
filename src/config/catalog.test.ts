import { describe, expect, it } from 'vitest';
import type {
  CoreTexture,
  DessertShape,
  DiyRecipe,
  RatingGrade,
  ShellMaterial,
  SquishyRarity,
  TwistMechanic,
} from '../types/game';
import {
  getSquishyById,
  RARITY_META,
  RATING_META,
  rollBlindBoxPack,
  SQUISHY_CATALOG,
} from './squishyCatalog';
import {
  DANMAKU_PALETTE,
  DANMAKU_POOLS,
  DanmakuDirector,
  type DanmakuTrigger,
} from './danmaku';
import {
  buildCustomSquishy,
  DEFAULT_DIY_RECIPE,
  detectSecretCombo,
  DIY_CORES,
  DIY_GLAZE_COLORS,
  DIY_MATERIALS,
  DIY_SECRET_COMBOS,
  DIY_SHAPES,
  DIY_TOPPINGS,
  resolveGlazeColor,
} from './diyRecipes';

const ALL_SHAPES: readonly DessertShape[] = [
  'butter_stick',
  'apple',
  'goose_egg',
  'pineapple_bun',
  'macaron',
  'donut',
  'mochi',
  'peach',
  'boba_ball',
  'ferrero',
  'cheesecake',
  'pudding_brick',
  'marshmallow',
  'ice_brick',
  'galaxy_orb',
  'sakura_pastry',
  'custard_bun',
  'matryoshka',
  'gummy_bear',
  'bubblegum',
  'blueberry_mousse',
  'golden_pie',
  'alarm_clock',
  'retro_brick',
];

const ALL_TWISTS: readonly TwistMechanic[] = [
  'none',
  'ducklings',
  'matryoshka',
  'runaway_bear',
  'helium_bubbles',
  'black_hole',
  'gold_slips',
  'alarm_clock',
  'fake_screen_crack',
  'galaxy_nebula',
  'sakura_bloom',
];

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

const ALL_RARITIES: readonly SquishyRarity[] = ['common', 'rare', 'ssr', 'secret'];
const ALL_RATINGS: readonly RatingGrade[] = ['hang', 'top', 'elite', 'npc'];

const HEX_COLOR_RE = /^#[0-9A-Fa-f]{6}$/;

function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

describe('squishyCatalog', () => {
  it('contains 24 unique squishies covering all 24 DessertShape values (16 desserts + 8 twists)', () => {
    expect(SQUISHY_CATALOG).toHaveLength(24);

    const ids = new Set(SQUISHY_CATALOG.map((s) => s.id));
    expect(ids.size).toBe(24);

    const shapes = new Set(SQUISHY_CATALOG.map((s) => s.shape));
    expect(shapes.size).toBe(24);
    for (const shape of ALL_SHAPES) {
      expect(shapes.has(shape)).toBe(true);
    }

    const desserts = SQUISHY_CATALOG.filter((s) => s.category === 'dessert');
    const twists = SQUISHY_CATALOG.filter((s) => s.category === 'twist');
    expect(desserts).toHaveLength(16);
    expect(twists).toHaveLength(8);
  });

  it('covers every TwistMechanic, ShellMaterial, CoreTexture, and SquishyRarity', () => {
    const twists = new Set(SQUISHY_CATALOG.map((s) => s.twist));
    for (const twist of ALL_TWISTS) {
      expect(twists.has(twist)).toBe(true);
    }

    const materials = new Set(
      SQUISHY_CATALOG.flatMap((s) => s.layers.map((l) => l.material))
    );
    for (const mat of ALL_MATERIALS) {
      expect(materials.has(mat)).toBe(true);
    }

    const textures = new Set(SQUISHY_CATALOG.map((s) => s.core.texture));
    for (const tex of ALL_CORE_TEXTURES) {
      expect(textures.has(tex)).toBe(true);
    }

    const rarities = new Set(SQUISHY_CATALOG.map((s) => s.rarity));
    for (const rarity of ALL_RARITIES) {
      expect(rarities.has(rarity)).toBe(true);
    }
  });

  it('defines multi-layer signature squishies accurately (macaron 3, marshmallow 2, matryoshka 5)', () => {
    const macaron = getSquishyById('macaron');
    expect(macaron?.layers.map((l) => l.material)).toEqual([
      'sugar',
      'wax',
      'sugar',
    ]);

    const marshmallow = getSquishyById('marshmallow');
    expect(marshmallow?.layers.map((l) => l.material)).toEqual(['wax', 'wax']);

    const matryoshka = getSquishyById('matryoshka');
    expect(matryoshka?.layers.map((l) => l.material)).toEqual([
      'wax',
      'sugar',
      'ice',
      'chocolate',
      'sugar',
    ]);
    expect(matryoshka?.twist).toBe('matryoshka');
  });

  it('validates visual & numeric specs for every squishy in catalog', () => {
    for (const item of SQUISHY_CATALOG) {
      expect(item.name.trim().length).toBeGreaterThan(0);
      expect(item.subtitle.trim().length).toBeGreaterThan(0);
      expect(item.knockHint.trim().length).toBeGreaterThan(0);
      expect(item.revealLine.trim().length).toBeGreaterThan(0);
      expect(item.description.trim().length).toBeGreaterThan(0);
      expect(item.kawaiiFace).toBe(false);
      expect(item.spriteUrl).toMatch(/^\.\/assets\/squishies\/.+\.webp$/);
      expect(item.aspectRatio).toBeGreaterThan(0.5);
      expect(item.aspectRatio).toBeLessThan(2.0);
      expect(item.layers.length).toBeGreaterThanOrEqual(1);

      for (const layer of item.layers) {
        expect(layer.color).toMatch(HEX_COLOR_RE);
        expect(layer.highlightColor).toMatch(HEX_COLOR_RE);
        expect(layer.rimColor).toMatch(HEX_COLOR_RE);
        if (layer.glazeColor) {
          expect(layer.glazeColor).toMatch(HEX_COLOR_RE);
        }
        expect(layer.thickness).toBeGreaterThan(0);
        expect(layer.crackThreshold).toBeGreaterThan(0);
      }

      expect(item.core.color).toMatch(HEX_COLOR_RE);
      expect(item.core.secondaryColor).toMatch(HEX_COLOR_RE);
      expect(item.core.highlightColor).toMatch(HEX_COLOR_RE);
      expect(item.core.gooColor).toMatch(HEX_COLOR_RE);
      expect(item.core.bounciness).toBeGreaterThan(0);
      expect(item.core.bounciness).toBeLessThanOrEqual(1);
      expect(item.core.viscosity).toBeGreaterThan(0);
      expect(item.core.viscosity).toBeLessThanOrEqual(1);
      expect(item.core.particleColors.length).toBeGreaterThanOrEqual(3);
      for (const c of item.core.particleColors) {
        expect(c).toMatch(HEX_COLOR_RE);
      }
    }
  });

  it('supports getSquishyById and exposes complete RATING_META and RARITY_META', () => {
    for (const item of SQUISHY_CATALOG) {
      expect(getSquishyById(item.id)).toBe(item);
    }
    expect(getSquishyById('nonexistent_squishy')).toBeUndefined();

    for (const grade of ALL_RATINGS) {
      const meta = RATING_META[grade];
      expect(meta.grade).toBe(grade);
      expect(meta.label.length).toBeGreaterThan(0);
      expect(meta.stampText.length).toBeGreaterThan(0);
      expect(meta.color).toMatch(HEX_COLOR_RE);
    }

    for (const rarity of ALL_RARITIES) {
      const meta = RARITY_META[rarity];
      expect(meta.rarity).toBe(rarity);
      expect(meta.label.length).toBeGreaterThan(0);
      expect(meta.color).toMatch(HEX_COLOR_RE);
    }
  });

  it('guarantees iconic starter desserts + 1 surprise twist on a fresh blind-box session', () => {
    const rng = createSeededRng(42);
    const pack = rollBlindBoxPack(5, [], [], rng);

    expect(pack).toHaveLength(5);
    const ids = pack.map((s) => s.id);
    expect(new Set(ids).size).toBe(5);
    expect(ids).toContain('blueberry_mousse');
    expect(ids).toContain('marshmallow');
    expect(ids).toContain('butter_stick');
    expect(ids).toContain('apple');

    const twists = pack.filter((s) => s.category === 'twist');
    expect(twists).toHaveLength(1);
  });

  it('handles subsequent blind-box rolls with uniqueness, twist inclusion, recent avoidance, and edge counts', () => {
    expect(rollBlindBoxPack(0, [], [])).toEqual([]);
    expect(rollBlindBoxPack(1, [], []).map((s) => s.id)).toEqual(['blueberry_mousse']);
    expect(rollBlindBoxPack(99, [], [], createSeededRng(7))).toHaveLength(24);

    const rng = createSeededRng(2027);
    const recentIds = ['butter_stick', 'apple', 'pineapple_bun', 'macaron', 'custard_bun'];
    const unlockedIds = [...recentIds];

    let recentHitCount = 0;
    const trials = 30;
    for (let i = 0; i < trials; i++) {
      const pack = rollBlindBoxPack(5, recentIds, unlockedIds, rng);
      expect(pack).toHaveLength(5);
      expect(new Set(pack.map((s) => s.id)).size).toBe(5);
      expect(pack.some((s) => s.category === 'twist')).toBe(true);
      expect(pack.filter((s) => s.category === 'dessert').length).toBeGreaterThanOrEqual(3);
      recentHitCount += pack.filter((s) => recentIds.includes(s.id)).length;
    }

    // Strongly avoids recent IDs compared to uniform random expectation (~31 hits across 150 draws)
    expect(recentHitCount).toBeLessThan(12);
  });
});

describe('danmaku', () => {
  const REQUIRED_TRIGGERS: readonly DanmakuTrigger[] = [
    'welcome',
    'knock',
    'knock_hint',
    'crack_wax',
    'crack_sugar',
    'crack_ice',
    'crack_pastry',
    'crack_chocolate',
    'crack_ceramic',
    'multilayer',
    'snow_crunch',
    'fever_start',
    'fever_end',
    'squeegee',
    'stamp_hang',
    'stamp_top',
    'stamp_elite',
    'stamp_npc',
    'diy_smash',
    'ducklings',
    'matryoshka',
    'runaway_bear',
    'helium_bubbles',
    'black_hole',
    'gold_slips',
    'alarm_clock',
    'fake_screen_crack',
    'galaxy_nebula',
    'sakura_bloom',
  ];

  it('provides rich non-empty Chinese danmaku pools for every required trigger and TwistMechanic', () => {
    for (const trigger of REQUIRED_TRIGGERS) {
      const pool = DANMAKU_POOLS[trigger];
      expect(pool, `missing pool for ${trigger}`).toBeDefined();
      expect(pool.length).toBeGreaterThanOrEqual(6);
      expect(new Set(pool).size).toBe(pool.length);
      for (const line of pool) {
        expect(line.trim().length).toBeGreaterThan(2);
      }
    }

    for (const color of DANMAKU_PALETTE) {
      expect(color).toMatch(HEX_COLOR_RE);
    }
  });

  it('deduplicates across a recent-16 sliding window and avoids back-to-back repeats', () => {
    const director = new DanmakuDirector(16);
    const rng = createSeededRng(1001);

    // Drawing 16 messages across multiple pools must have 16 completely distinct texts
    const variedTriggers: DanmakuTrigger[] = [
      'welcome',
      'knock',
      'crack_wax',
      'crack_sugar',
      'crack_ice',
      'crack_pastry',
      'snow_crunch',
      'squeegee',
    ];
    const batch: string[] = [];
    for (let i = 0; i < 16; i++) {
      const item = director.emit(variedTriggers[i % variedTriggers.length], { rng });
      batch.push(item.text);
    }
    expect(new Set(batch).size).toBe(16);
    expect(director.getRecentHistory()).toHaveLength(16);

    // Exhausting a single 8-line pool must hit all 8 unique lines first, and never repeat back-to-back
    director.reset();
    const singlePoolSize = DANMAKU_POOLS.crack_wax.length;
    const emitted: string[] = [];
    for (let i = 0; i < singlePoolSize * 2; i++) {
      emitted.push(director.emit('crack_wax', { rng }).text);
    }
    expect(new Set(emitted.slice(0, singlePoolSize)).size).toBe(singlePoolSize);
    for (let i = 1; i < emitted.length; i++) {
      expect(emitted[i]).not.toBe(emitted[i - 1]);
    }
  });

  it('supports helper emitters (material, stamp, twist, twist_ alias, burst, customText)', () => {
    const director = new DanmakuDirector();
    const rng = createSeededRng(55);

    for (const mat of ALL_MATERIALS) {
      const msg = director.emitForMaterial(mat, { rng, now: 1234 });
      expect(msg.id).toBeGreaterThan(0);
      expect(msg.createdAt).toBe(1234);
      expect(DANMAKU_POOLS[`crack_${mat}`]).toContain(msg.text);
    }

    for (const grade of ALL_RATINGS) {
      const msg = director.emitForStamp(grade, { rng });
      expect(DANMAKU_POOLS[`stamp_${grade}`]).toContain(msg.text);
    }

    expect(director.emitForTwist('none')).toBeNull();
    for (const twist of ALL_TWISTS) {
      if (twist === 'none') continue;
      const msg = director.emitForTwist(twist, { rng });
      expect(msg).not.toBeNull();
      expect(msg?.accent).toBe(true);
      expect(DANMAKU_POOLS[twist]).toContain(msg?.text);
    }

    const aliased = director.emit('twist_ducklings', { rng });
    expect(DANMAKU_POOLS.ducklings).toContain(aliased.text);

    const burst = director.emitBurst('fever_start', 4, { rng });
    expect(burst).toHaveLength(4);
    expect(new Set(burst.map((b) => b.text)).size).toBe(4);

    const custom = director.emit('diy_smash', { customText: '手作甜品封神！' });
    expect(custom.text).toBe('手作甜品封神！');
  });
});

describe('diyRecipes', () => {
  it('exports the exact expected option counts (10 shapes, 8 cores, 12 glaze colors, 6 materials, 8 toppings, 8 secret combos)', () => {
    expect(DIY_SHAPES).toHaveLength(10);
    expect(DIY_CORES).toHaveLength(8);
    expect(DIY_GLAZE_COLORS).toHaveLength(12);
    expect(DIY_MATERIALS).toHaveLength(6);
    expect(DIY_TOPPINGS).toHaveLength(8);
    expect(DIY_SECRET_COMBOS).toHaveLength(8);

    expect(new Set(DIY_SHAPES.map((s) => s.shape)).size).toBe(10);
    expect(new Set(DIY_CORES.map((c) => c.id)).size).toBe(8);
    expect(new Set(DIY_GLAZE_COLORS.map((c) => c.id)).size).toBe(12);
    expect(new Set(DIY_MATERIALS.map((m) => m.material)).size).toBe(6);
    expect(new Set(DIY_TOPPINGS.map((t) => t.topping)).size).toBe(8);
    expect(new Set(DIY_SECRET_COMBOS.map((c) => c.id)).size).toBe(8);
  });

  it('builds a valid custom squishy from normal recipes, supporting color IDs, hexes, custom hex, and layer clamping', () => {
    const def = buildCustomSquishy(DEFAULT_DIY_RECIPE);
    expect(def.isCustom).toBe(true);
    expect(def.twist).toBe('none');
    expect(def.shape).toBe('butter_stick');
    expect(def.layers).toHaveLength(1);
    expect(def.layers[0].color).toBe('#FFE680');

    // Accepts glaze color IDs and preserves custom name
    const named = buildCustomSquishy({
      shape: 'donut',
      coreId: 'pistachio_cream',
      layerColors: ['berry_pink', 'mint_breeze'],
      material: 'sugar',
      topping: 'glaze_drip',
      customName: '甜酷双拼甜甜圈',
    });
    expect(named.name).toBe('甜酷双拼甜甜圈');
    expect(named.rarity).toBe('rare');
    expect(named.layers).toHaveLength(2);
    expect(named.layers[0].color).toBe('#FF6B9D');
    expect(named.layers[1].color).toBe('#64DFC8');

    // Gracefully falls back on empty layerColors and clamps >5 layers
    const emptyLayers = buildCustomSquishy({
      ...DEFAULT_DIY_RECIPE,
      layerColors: [],
    });
    expect(emptyLayers.layers).toHaveLength(1);

    const tooManyLayers = buildCustomSquishy({
      ...DEFAULT_DIY_RECIPE,
      layerColors: [
        'butter_yellow',
        'berry_pink',
        'mint_breeze',
        'taro_lavender',
        'peach_blush',
        'sky_soda',
      ],
    });
    expect(tooManyLayers.layers).toHaveLength(5);

    // Custom hex color resolution
    const resolvedCustomHex = resolveGlazeColor('#ff00aa');
    expect(resolvedCustomHex.color).toBe('#FF00AA');
  });

  it('triggers all 8 secret combo-mutation Easter eggs accurately', () => {
    const secretCases: Array<{
      recipe: DiyRecipe;
      expectedName: string;
      expectedTwist: TwistMechanic;
      expectedRarity: SquishyRarity;
    }> = [
      {
        recipe: {
          shape: 'golden_pie',
          coreId: 'mango_lava',
          layerColors: ['royal_gold'],
          material: 'pastry',
          topping: 'gold_leaf',
          customName: '',
        },
        expectedName: '真·黄金富婆脆皮',
        expectedTwist: 'gold_slips',
        expectedRarity: 'secret',
      },
      {
        recipe: {
          shape: 'ice_brick',
          coreId: 'strawberry_jam',
          layerColors: ['#64DFC8'],
          material: 'ice',
          topping: 'pearls',
          customName: '',
        },
        expectedName: '液氮薄荷银河砖',
        expectedTwist: 'galaxy_nebula',
        expectedRarity: 'ssr',
      },
      {
        recipe: {
          shape: 'sakura_pastry',
          coreId: 'peach_crystal_jelly',
          layerColors: ['peach_blush'],
          material: 'pastry',
          topping: 'sakura_petals',
          customName: '',
        },
        expectedName: '樱吹雪琉璃仙酥',
        expectedTwist: 'sakura_bloom',
        expectedRarity: 'ssr',
      },
      {
        recipe: {
          shape: 'mochi',
          coreId: 'starlight_confetti',
          layerColors: ['aurora_violet'],
          material: 'chocolate',
          topping: 'star_glitter',
          customName: '',
        },
        expectedName: '星际吞噬黑洞球',
        expectedTwist: 'black_hole',
        expectedRarity: 'ssr',
      },
      {
        recipe: {
          shape: 'ice_brick',
          coreId: 'strawberry_jam',
          layerColors: ['sky_soda'],
          material: 'ceramic',
          topping: 'sugar_crystals',
          customName: '',
        },
        expectedName: '防弹复古糖砖Pro',
        expectedTwist: 'fake_screen_crack',
        expectedRarity: 'secret',
      },
      {
        recipe: {
          shape: 'donut',
          coreId: 'rainbow_cloud_foam',
          layerColors: ['berry_pink'],
          material: 'sugar',
          topping: 'sprinkles',
          customName: '',
        },
        expectedName: '芭比氦气泡泡弹',
        expectedTwist: 'helium_bubbles',
        expectedRarity: 'rare',
      },
      {
        recipe: {
          shape: 'pineapple_bun',
          coreId: 'mango_lava',
          layerColors: ['butter_yellow'],
          material: 'wax',
          topping: 'none',
          customName: '',
        },
        expectedName: '出逃奶黄小鸭包',
        expectedTwist: 'ducklings',
        expectedRarity: 'rare',
      },
      {
        recipe: {
          shape: 'macaron',
          coreId: 'pistachio_cream',
          layerColors: ['berry_pink', 'mint_breeze', 'butter_yellow'],
          material: 'wax',
          topping: 'sprinkles',
          customName: '',
        },
        expectedName: '彩虹叠叠乐套娃王',
        expectedTwist: 'matryoshka',
        expectedRarity: 'ssr',
      },
    ];

    const matchedIds = new Set<string>();
    for (const c of secretCases) {
      const detected = detectSecretCombo(c.recipe);
      expect(detected).not.toBeNull();
      matchedIds.add(detected!.id);

      const built = buildCustomSquishy(c.recipe);
      expect(built.isCustom).toBe(true);
      expect(built.category).toBe('twist');
      expect(built.name).toBe(c.expectedName);
      expect(built.twist).toBe(c.expectedTwist);
      expect(built.rarity).toBe(c.expectedRarity);
    }

    // Verified every single one of the 8 distinct secret combos was triggered
    expect(matchedIds.size).toBe(8);
  });

  it('preserves user customName even when a secret combo mutation triggers', () => {
    const built = buildCustomSquishy({
      shape: 'golden_pie',
      coreId: 'mango_lava',
      layerColors: ['royal_gold'],
      material: 'pastry',
      topping: 'gold_leaf',
      customName: '暴富大老板专属',
    });
    expect(built.name).toBe('暴富大老板专属');
    expect(built.twist).toBe('gold_slips');
    expect(built.rarity).toBe('secret');
    expect(built.subtitle).toContain('隐藏突变');
  });
});
