import type {
  CoreSpec,
  DessertShape,
  DiyRecipe,
  ShellLayerSpec,
  ShellMaterial,
  SquishyDef,
  SquishyRarity,
  ToppingStyle,
  TwistMechanic,
} from '../types/game';

export interface DiyShapeOption {
  shape: DessertShape;
  name: string;
  emoji: string;
  aspectRatio: number;
  kawaiiFace: boolean;
  hint: string;
}

export interface DiyCoreOption {
  id: string;
  name: string;
  emoji: string;
  subtitle: string;
  spec: CoreSpec;
}

export interface DiyGlazeColorOption {
  id: string;
  name: string;
  color: string;
  highlightColor: string;
  rimColor: string;
  glazeColor: string;
}

export interface DiyMaterialOption {
  material: ShellMaterial;
  name: string;
  emoji: string;
  soundTag: string;
  thickness: number;
  crackThreshold: number;
  description: string;
}

export interface DiyToppingOption {
  topping: ToppingStyle;
  name: string;
  emoji: string;
}

export interface DiySecretCombo {
  id: string;
  name: string;
  subtitle: string;
  rarity: SquishyRarity;
  twist: TwistMechanic;
  revealLine: string;
  knockHint: string;
  description: string;
  hint: string;
  matches: (recipe: DiyRecipe, resolvedColorIds: string[]) => boolean;
}

/** 10 high-beauty selectable DIY molds */
export const DIY_SHAPES: readonly DiyShapeOption[] = [
  {
    shape: 'butter_stick',
    name: '海盐黄油砖',
    emoji: '🧈',
    aspectRatio: 1.55,
    kawaiiFace: true,
    hint: '经典长条脆砖，一指爆浆最带感',
  },
  {
    shape: 'apple',
    name: '糖衣青苹果',
    emoji: '🍏',
    aspectRatio: 1.02,
    kawaiiFace: true,
    hint: '晶莹圆润果形，自带小嫩叶',
  },
  {
    shape: 'pineapple_bun',
    name: '菠萝包酥壳',
    emoji: '🥐',
    aspectRatio: 1.18,
    kawaiiFace: true,
    hint: '致敬菠萝包老师，饱满圆顶造型',
  },
  {
    shape: 'macaron',
    name: '马卡龙脆塔',
    emoji: '🩷',
    aspectRatio: 1.24,
    kawaiiFace: true,
    hint: '法式双壳裙边，叠多层颜色最美',
  },
  {
    shape: 'donut',
    name: '海盐甜甜圈',
    emoji: '🍩',
    aspectRatio: 1.05,
    kawaiiFace: true,
    hint: '经典中空圆环，配糖霜淋面绝了',
  },
  {
    shape: 'mochi',
    name: '软糯大福团',
    emoji: '🍡',
    aspectRatio: 1.15,
    kawaiiFace: true,
    hint: '胖乎乎治愈团子，回弹感十足',
  },
  {
    shape: 'peach',
    name: '琉璃水蜜桃',
    emoji: '🍑',
    aspectRatio: 1.0,
    kawaiiFace: true,
    hint: '心形尖尖蜜桃，粉嫩高颜值',
  },
  {
    shape: 'ice_brick',
    name: '液氮冰晶砖',
    emoji: '🧊',
    aspectRatio: 1.08,
    kawaiiFace: false,
    hint: '清冽切面晶体，冰壳反光超绝',
  },
  {
    shape: 'sakura_pastry',
    name: '五瓣樱花酥',
    emoji: '🌸',
    aspectRatio: 1.04,
    kawaiiFace: false,
    hint: '唯美五瓣花酥，和果子仙气拉满',
  },
  {
    shape: 'golden_pie',
    name: '黄金脆皮派',
    emoji: '🥧',
    aspectRatio: 1.15,
    kawaiiFace: true,
    hint: '波浪花边脆派，贴金箔直接起飞',
  },
];

/** 8 appetizing dopamine core fillings */
export const DIY_CORES: readonly DiyCoreOption[] = [
  {
    id: 'strawberry_jam',
    name: '电光草莓酱',
    emoji: '🍓',
    subtitle: '酸甜浓稠爆浆',
    spec: {
      color: '#FF3B7F',
      secondaryColor: '#FF85B3',
      highlightColor: '#FFD6E7',
      texture: 'jam',
      gooColor: '#FF4785',
      bounciness: 0.6,
      viscosity: 0.64,
      particleColors: ['#FF3B7F', '#FF9EC4', '#FFE169', '#FFFFFF'],
    },
  },
  {
    id: 'mango_lava',
    name: '落日芒芒流心',
    emoji: '🥭',
    subtitle: '丝滑金黄熔岩',
    spec: {
      color: '#FF9F1C',
      secondaryColor: '#FFD166',
      highlightColor: '#FFF3C4',
      texture: 'jam',
      gooColor: '#FF9505',
      bounciness: 0.58,
      viscosity: 0.66,
      particleColors: ['#FF9F1C', '#FFD166', '#FF6B35', '#FFF7D6'],
    },
  },
  {
    id: 'pistachio_cream',
    name: '开心果浓奶油',
    emoji: '🟢',
    subtitle: '绵密清新撞色',
    spec: {
      color: '#9BE564',
      secondaryColor: '#C5F598',
      highlightColor: '#F0FFE0',
      texture: 'cream',
      gooColor: '#A9EA78',
      bounciness: 0.72,
      viscosity: 0.56,
      particleColors: ['#9BE564', '#C5F598', '#FFE169', '#FFFFFF'],
    },
  },
  {
    id: 'boba_brown_sugar',
    name: '黑糖波霸爆珠',
    emoji: '🧋',
    subtitle: '奶茶琥珀珍珠',
    spec: {
      color: '#8C4A1C',
      secondaryColor: '#D9822B',
      highlightColor: '#FFE0B5',
      texture: 'pearls',
      gooColor: '#9E5520',
      bounciness: 0.78,
      viscosity: 0.54,
      particleColors: ['#4A2511', '#C87228', '#FFE0B5', '#D9B8FF'],
    },
  },
  {
    id: 'mint_ice_pearls',
    name: '冰爽薄巧爆珠',
    emoji: '🧊',
    subtitle: '湖蓝冰晶颗粒',
    spec: {
      color: '#34D8D2',
      secondaryColor: '#634133',
      highlightColor: '#D9FFFD',
      texture: 'pearls',
      gooColor: '#56E5E0',
      bounciness: 0.68,
      viscosity: 0.46,
      particleColors: ['#34D8D2', '#A8FFF9', '#5C3A28', '#FFFFFF'],
    },
  },
  {
    id: 'peach_crystal_jelly',
    name: '琉璃蜜桃果冻',
    emoji: '🍑',
    subtitle: '水润高弹桃肉',
    spec: {
      color: '#FF758F',
      secondaryColor: '#FFB3C1',
      highlightColor: '#FFF0F3',
      texture: 'jelly',
      gooColor: '#FF8FA3',
      bounciness: 0.9,
      viscosity: 0.36,
      particleColors: ['#FF758F', '#FFB3C1', '#FFE0E9', '#FFFFFF'],
    },
  },
  {
    id: 'rainbow_cloud_foam',
    name: '彩虹云朵泡沫',
    emoji: '🌈',
    subtitle: '蓬松空气云芯',
    spec: {
      color: '#FFF0FA',
      secondaryColor: '#A8E6FF',
      highlightColor: '#FFFFFF',
      texture: 'foam',
      gooColor: '#FFE3F4',
      bounciness: 0.86,
      viscosity: 0.32,
      particleColors: ['#FF7EB6', '#FFE659', '#64DFDF', '#B892FF', '#80ED99'],
    },
  },
  {
    id: 'starlight_confetti',
    name: '极光星尘彩屑',
    emoji: '✨',
    subtitle: '梦幻紫蓝碎钻',
    spec: {
      color: '#9D4EDD',
      secondaryColor: '#4CC9F0',
      highlightColor: '#FFF5FF',
      texture: 'confetti',
      gooColor: '#A66CFF',
      bounciness: 0.84,
      viscosity: 0.4,
      particleColors: ['#FF66C4', '#4CC9F0', '#FFE66D', '#B388FF', '#FFFFFF'],
    },
  },
];

/** 12 high-saturation dopamine glaze/wax colors */
export const DIY_GLAZE_COLORS: readonly DiyGlazeColorOption[] = [
  {
    id: 'butter_yellow',
    name: '奶香鹅黄',
    color: '#FFE680',
    highlightColor: '#FFFBE0',
    rimColor: '#E8B84B',
    glazeColor: '#FFF3B0',
  },
  {
    id: 'berry_pink',
    name: '多巴胺莓粉',
    color: '#FF6B9D',
    highlightColor: '#FFD6E6',
    rimColor: '#D63D73',
    glazeColor: '#FF4785',
  },
  {
    id: 'mint_breeze',
    name: '冰川薄荷青',
    color: '#64DFC8',
    highlightColor: '#D4FFF6',
    rimColor: '#2EB39C',
    glazeColor: '#A8FAF0',
  },
  {
    id: 'taro_lavender',
    name: '香芋奶霜紫',
    color: '#C79EFF',
    highlightColor: '#F3E8FF',
    rimColor: '#8E5CE6',
    glazeColor: '#DFC7FF',
  },
  {
    id: 'peach_blush',
    name: '腮红水蜜桃',
    color: '#FFA3B5',
    highlightColor: '#FFF0F3',
    rimColor: '#F26B8A',
    glazeColor: '#FFC8D3',
  },
  {
    id: 'matcha_velvet',
    name: '宇治抹茶绿',
    color: '#7BB661',
    highlightColor: '#D3F0BE',
    rimColor: '#4E8238',
    glazeColor: '#A5DB8C',
  },
  {
    id: 'emerald_apple',
    name: '翡翠青苹果',
    color: '#7AE582',
    highlightColor: '#E4FFE6',
    rimColor: '#2DC653',
    glazeColor: '#A7F5AD',
  },
  {
    id: 'sunset_amber',
    name: '焦糖落日橘',
    color: '#FFA94D',
    highlightColor: '#FFF0CC',
    rimColor: '#D97214',
    glazeColor: '#FFD085',
  },
  {
    id: 'sky_soda',
    name: '晴空苏打蓝',
    color: '#74C0FC',
    highlightColor: '#E7F5FF',
    rimColor: '#339AF0',
    glazeColor: '#A5D8FF',
  },
  {
    id: 'hazelnut_cocoa',
    name: '丝绒黑巧棕',
    color: '#6B3E26',
    highlightColor: '#C48B5C',
    rimColor: '#3E2010',
    glazeColor: '#8F5738',
  },
  {
    id: 'aurora_violet',
    name: '极光蓝莓紫',
    color: '#7C6BFF',
    highlightColor: '#E8E3FF',
    rimColor: '#4736C9',
    glazeColor: '#B0A3FF',
  },
  {
    id: 'royal_gold',
    name: '24K暴富鎏金',
    color: '#FFD13B',
    highlightColor: '#FFF9D6',
    rimColor: '#C98A00',
    glazeColor: '#FFE57F',
  },
];

/** 6 ASMR shell materials */
export const DIY_MATERIALS: readonly DiyMaterialOption[] = [
  {
    material: 'wax',
    name: '丝滑奶蜡',
    emoji: '🕯️',
    soundTag: '咚咚清脆蜡音',
    thickness: 1.0,
    crackThreshold: 0.86,
    description: '厚实丝滑、碎裂干脆，脆皮盲盒最经典手感',
  },
  {
    material: 'sugar',
    name: '冰糖琉璃',
    emoji: '🍬',
    soundTag: '叮当脆甜糖衣',
    thickness: 0.88,
    crackThreshold: 0.84,
    description: '晶莹通透糖壳，敲击如玻璃风铃清响',
  },
  {
    material: 'pastry',
    name: '掉渣酥皮',
    emoji: '🥐',
    soundTag: '沙沙酥脆落雪',
    thickness: 1.06,
    crackThreshold: 0.84,
    description: '层层酥皮簌簌掉渣，揉捏踩雪声最治愈',
  },
  {
    material: 'ice',
    name: '液氮脆冰',
    emoji: '🧊',
    soundTag: '咔棱清冽冰裂',
    thickness: 1.14,
    crackThreshold: 0.94,
    description: '透心凉冰凌爆碎，夏日降温ASMR神器',
  },
  {
    material: 'chocolate',
    name: '厚壳黑巧',
    emoji: '🍫',
    soundTag: '咔哒浓郁脆响',
    thickness: 1.1,
    crackThreshold: 0.92,
    description: '沉稳醇厚的可可脆断音，贵气高阶质感',
  },
  {
    material: 'ceramic',
    name: '骨瓷糖壳',
    emoji: '🥚',
    soundTag: '笃笃清越瓷鸣',
    thickness: 1.04,
    crackThreshold: 0.9,
    description: '敲击自带骨瓷空鸣，利落裂开不拖泥带水',
  },
];

/** 8 selectable decorative toppings */
export const DIY_TOPPINGS: readonly DiyToppingOption[] = [
  { topping: 'none', name: '极简亮面', emoji: '🫧' },
  { topping: 'sprinkles', name: '彩虹糖针', emoji: '🌈' },
  { topping: 'gold_leaf', name: '24K金箔', emoji: '🪙' },
  { topping: 'glaze_drip', name: '亮面淋面', emoji: '🍯' },
  { topping: 'sugar_crystals', name: '冰晶糖粒', emoji: '💎' },
  { topping: 'pearls', name: '黑糖爆珠', emoji: '🧋' },
  { topping: 'sakura_petals', name: '落樱花瓣', emoji: '🌸' },
  { topping: 'star_glitter', name: '银河星粉', emoji: '⭐' },
];

export const DEFAULT_DIY_RECIPE: DiyRecipe = {
  shape: 'butter_stick',
  coreId: 'strawberry_jam',
  layerColors: ['#FFE680'],
  material: 'wax',
  topping: 'star_glitter',
  customName: '',
};

const SHAPE_BY_ID = new Map<DessertShape, DiyShapeOption>(
  DIY_SHAPES.map((s) => [s.shape, s])
);
const CORE_BY_ID = new Map<string, DiyCoreOption>(
  DIY_CORES.map((c) => [c.id, c])
);
const MATERIAL_BY_ID = new Map<ShellMaterial, DiyMaterialOption>(
  DIY_MATERIALS.map((m) => [m.material, m])
);
const COLOR_BY_ID = new Map<string, DiyGlazeColorOption>(
  DIY_GLAZE_COLORS.map((c) => [c.id, c])
);
const COLOR_BY_HEX = new Map<string, DiyGlazeColorOption>(
  DIY_GLAZE_COLORS.map((c) => [c.color.toUpperCase(), c])
);

export function resolveGlazeColor(input: string): DiyGlazeColorOption {
  const trimmed = input.trim();
  const byId = COLOR_BY_ID.get(trimmed);
  if (byId) return byId;

  const upper = trimmed.toUpperCase();
  const byHex = COLOR_BY_HEX.get(upper);
  if (byHex) return byHex;

  if (/^#[0-9A-F]{6}$/.test(upper)) {
    return {
      id: `custom_${upper.slice(1).toLowerCase()}`,
      name: '限定特调色',
      color: upper,
      highlightColor: '#FFFDF7',
      rimColor: upper,
      glazeColor: upper,
    };
  }

  return DIY_GLAZE_COLORS[0];
}

/**
 * 8 secret DIY combo-mutation Easter eggs!
 * Checked in priority order (themed specific recipes before general multi-layer).
 */
export const DIY_SECRET_COMBOS: readonly DiySecretCombo[] = [
  {
    id: 'diy_golden_tycoon',
    name: '真·黄金富婆脆皮',
    subtitle: '隐藏突变 · 24K暴富金签雨',
    rarity: 'secret',
    twist: 'gold_slips',
    knockHint: '叮当——这金光闪瞎眼睛！你居然炼出了真·黄金富婆秘方！',
    revealLine: '隐藏配方突变！真·黄金富婆脆皮炸出满屏暴富金签与金币雨！',
    description: '黄金脆皮派 + 24K鎏金 + 金箔触发的暴富隐藏突变，捏爆瞬间好运翻倍！',
    hint: '黄金脆皮派 + 24K暴富鎏金 + 24K金箔',
    matches: (recipe, colors) =>
      recipe.shape === 'golden_pie' &&
      recipe.topping === 'gold_leaf' &&
      colors.includes('royal_gold'),
  },
  {
    id: 'diy_liquid_nitrogen_galaxy',
    name: '液氮薄荷银河砖',
    subtitle: '隐藏突变 · 液氮星云爆发',
    rarity: 'ssr',
    twist: 'galaxy_nebula',
    knockHint: '咔棱嗡——液氮冰壳与薄荷爆珠共振，触发了银河星云突变！',
    revealLine: '隐藏配方突变！液氮薄荷银河砖碎成一片冰蓝色星河！',
    description: '液氮脆冰 + 冰川薄荷青 + 黑糖爆珠（或薄巧爆珠芯）触发的梦幻银河突变！',
    hint: '液氮脆冰 + 冰川薄荷青 + 黑糖爆珠',
    matches: (recipe, colors) =>
      recipe.material === 'ice' &&
      colors.includes('mint_breeze') &&
      (recipe.topping === 'pearls' || recipe.coreId === 'mint_ice_pearls'),
  },
  {
    id: 'diy_sakura_blizzard',
    name: '樱吹雪琉璃仙酥',
    subtitle: '隐藏突变 · 漫天春樱花海',
    rarity: 'ssr',
    twist: 'sakura_bloom',
    knockHint: '铃铃酥响！五瓣樱花模具与落樱花瓣共鸣，仙气值爆表！',
    revealLine: '隐藏配方突变！樱吹雪琉璃仙酥炸开漫天粉白花瓣雨！',
    description: '五瓣樱花酥 + 落樱花瓣 + 粉嫩釉色（或酥皮/琉璃糖）触发的春日花海突变！',
    hint: '五瓣樱花酥 + 落樱花瓣 + 腮红水蜜桃/多巴胺莓粉',
    matches: (recipe, colors) =>
      recipe.shape === 'sakura_pastry' &&
      recipe.topping === 'sakura_petals' &&
      (colors.includes('peach_blush') ||
        colors.includes('berry_pink') ||
        recipe.material === 'pastry' ||
        recipe.material === 'sugar'),
  },
  {
    id: 'diy_cosmic_black_hole',
    name: '星际吞噬黑洞球',
    subtitle: '隐藏突变 · 引力漩涡超新星',
    rarity: 'ssr',
    twist: 'black_hole',
    knockHint: '嗡鸣震颤！星尘彩屑在壳内形成微型黑洞，周围碎渣都在发抖！',
    revealLine: '隐藏配方突变！星际吞噬黑洞球吸卷全桌后超新星彩虹大爆发！',
    description: '极光星尘彩屑 + 银河星粉 + 厚壳黑巧（或极光蓝莓紫/香芋紫）触发的宇宙奇观！',
    hint: '厚壳黑巧/极光蓝莓紫 + 银河星粉 + 极光星尘彩屑',
    matches: (recipe, colors) =>
      recipe.topping === 'star_glitter' &&
      recipe.coreId === 'starlight_confetti' &&
      (recipe.material === 'chocolate' ||
        colors.includes('aurora_violet') ||
        colors.includes('taro_lavender')),
  },
  {
    id: 'diy_indestructible_brick',
    name: '防弹复古糖砖Pro',
    subtitle: '隐藏突变 · 假裂屏反差彩蛋',
    rarity: 'secret',
    twist: 'fake_screen_crack',
    knockHint: '梆梆硬！这硬度像极了祖传防弹神机，按下去小心屏幕哦~',
    revealLine: '隐藏配方突变！假裂屏整蛊反转，防弹糖砖炸成霓虹棱镜宝石！',
    description: '骨瓷/液氮冰壳 + 砖形模具 + 冰晶糖粒 + 晴空苏打蓝/极光紫触发的整蛊神砖！',
    hint: '骨瓷/液氮冰 + 冰晶奶砖/黄油砖 + 冰晶糖粒 + 晴空苏打蓝',
    matches: (recipe, colors) =>
      (recipe.material === 'ceramic' || recipe.material === 'ice') &&
      (recipe.shape === 'ice_brick' ||
        recipe.shape === 'butter_stick' ||
        recipe.shape === 'retro_brick') &&
      recipe.topping === 'sugar_crystals' &&
      (colors.includes('sky_soda') || colors.includes('aurora_violet')),
  },
  {
    id: 'diy_barbie_helium_pop',
    name: '芭比氦气泡泡弹',
    subtitle: '隐藏突变 · 反重力彩虹泡泡海',
    rarity: 'rare',
    twist: 'helium_bubbles',
    knockHint: '啵啵轻飘！多巴胺莓粉糖衣配云朵泡沫，居然飘起了氦气！',
    revealLine: '隐藏配方突变！芭比氦气泡泡弹炸出漫天可戳爆彩虹泡泡！',
    description: '冰糖琉璃 + 多巴胺莓粉 + 彩虹云朵泡沫触发的反重力泡泡突变！',
    hint: '冰糖琉璃 + 多巴胺莓粉 + 彩虹云朵泡沫',
    matches: (recipe, colors) =>
      recipe.material === 'sugar' &&
      colors.includes('berry_pink') &&
      recipe.coreId === 'rainbow_cloud_foam',
  },
  {
    id: 'diy_duckling_custard',
    name: '出逃奶黄小鸭包',
    subtitle: '隐藏突变 · 奶黄鸭鸭出逃军团',
    rarity: 'rare',
    twist: 'ducklings',
    knockHint: '嘎？鹅黄包体配落日流心，里面居然孵出了一窝奶黄鸭鸭！',
    revealLine: '隐藏配方突变！出逃奶黄小鸭包炸窝啦，快满桌抓嘎嘎鸭！',
    description: '菠萝包/大福团 + 奶香鹅黄/落日橘 + 落日芒芒流心触发的萌趣小鸭突变！',
    hint: '菠萝包/大福团 + 奶香鹅黄 + 落日芒芒流心',
    matches: (recipe, colors) =>
      (recipe.shape === 'pineapple_bun' ||
        recipe.shape === 'mochi' ||
        recipe.shape === 'custard_bun') &&
      (colors.includes('butter_yellow') || colors.includes('sunset_amber')) &&
      recipe.coreId === 'mango_lava',
  },
  {
    id: 'diy_rainbow_matryoshka',
    name: '彩虹叠叠乐套娃王',
    subtitle: '隐藏突变 · 多彩叠壳音阶连爆',
    rarity: 'ssr',
    twist: 'matryoshka',
    knockHint: '咚叮咔！足足蘸了三层以上不同多巴胺色，触发了套娃突变！',
    revealLine: '隐藏配方突变！彩虹叠叠乐套娃王连环爆裂，音阶直冲云霄！',
    description: '一次蘸涂 3 种及以上不同多巴胺釉色即可解锁的炫彩多层套娃突变！',
    hint: '蘸涂 3 层及以上不同颜色釉料',
    matches: (_recipe, colors) => new Set(colors).size >= 3,
  },
];

export function detectSecretCombo(recipe: DiyRecipe): DiySecretCombo | null {
  const rawColors =
    recipe.layerColors.length > 0
      ? recipe.layerColors
      : [DIY_GLAZE_COLORS[0].color];
  const resolvedColorIds = rawColors
    .slice(0, 5)
    .map((c) => resolveGlazeColor(c).id);

  for (const combo of DIY_SECRET_COMBOS) {
    if (combo.matches(recipe, resolvedColorIds)) {
      return combo;
    }
  }
  return null;
}

const LAYER_MATERIALS_FOR_MATRYOSHKA: readonly ShellMaterial[] = [
  'wax',
  'sugar',
  'ice',
  'chocolate',
  'sugar',
];

/**
 * Compiles a user's DIY Workshop recipe into a fully playable SquishyDef,
 * automatically detecting and upgrading any of the 8 secret combo mutations!
 */
export function buildCustomSquishy(recipe: DiyRecipe): SquishyDef {
  const shapeMeta = SHAPE_BY_ID.get(recipe.shape);
  const coreMeta = CORE_BY_ID.get(recipe.coreId) ?? DIY_CORES[0];
  const materialMeta = MATERIAL_BY_ID.get(recipe.material) ?? DIY_MATERIALS[0];

  const rawColors =
    recipe.layerColors.length > 0
      ? recipe.layerColors.slice(0, 5)
      : [DIY_GLAZE_COLORS[0].color];
  const resolvedColors = rawColors.map((c) => resolveGlazeColor(c));
  const secretCombo = detectSecretCombo(recipe);

  const isMultiLayer = resolvedColors.length > 1;
  const layers: ShellLayerSpec[] = resolvedColors.map((colorSpec, index) => {
    const isOuter = index === 0;
    const layerMaterial: ShellMaterial =
      secretCombo?.twist === 'matryoshka' && index > 0
        ? LAYER_MATERIALS_FOR_MATRYOSHKA[
            index % LAYER_MATERIALS_FOR_MATRYOSHKA.length
          ]
        : materialMeta.material;
    const layerMatMeta = MATERIAL_BY_ID.get(layerMaterial) ?? materialMeta;

    return {
      color: colorSpec.color,
      highlightColor: colorSpec.highlightColor,
      rimColor: colorSpec.rimColor,
      material: layerMaterial,
      thickness: isMultiLayer
        ? Number((layerMatMeta.thickness * 0.84).toFixed(2))
        : layerMatMeta.thickness,
      crackThreshold: isMultiLayer
        ? Number((0.72 + index * 0.03).toFixed(2))
        : layerMatMeta.crackThreshold,
      glazeColor: colorSpec.glazeColor,
      topping: isOuter
        ? recipe.topping
        : index === resolvedColors.length - 1
          ? 'star_glitter'
          : 'sugar_crystals',
    };
  });

  const trimmedCustomName = recipe.customName.trim();
  const outerColorName = resolvedColors[0].name;
  const shapeName = shapeMeta?.name ?? '手作脆皮';

  const defaultGeneratedName = `${outerColorName}${shapeName}`;
  const finalName =
    trimmedCustomName ||
    (secretCombo ? secretCombo.name : defaultGeneratedName);

  const rarity: SquishyRarity = secretCombo
    ? secretCombo.rarity
    : resolvedColors.length >= 2
      ? 'rare'
      : 'common';

  const subtitle = secretCombo
    ? `✨ ${secretCombo.subtitle}`
    : `DIY特调 · ${materialMeta.name} × ${coreMeta.name}`;

  const slugHash = `${recipe.shape}_${coreMeta.id}_${materialMeta.material}_${resolvedColors
    .map((c) => c.id)
    .join('-')}_${recipe.topping}`;

  return {
    id: secretCombo ? `${secretCombo.id}_${slugHash}` : `diy_${slugHash}`,
    name: finalName,
    subtitle,
    category: secretCombo ? 'twist' : 'dessert',
    rarity,
    shape: recipe.shape,
    aspectRatio: shapeMeta?.aspectRatio ?? 1.08,
    layers,
    core: {
      ...coreMeta.spec,
      particleColors: [...coreMeta.spec.particleColors],
    },
    twist: secretCombo ? secretCombo.twist : 'none',
    kawaiiFace: shapeMeta?.kawaiiFace ?? true,
    knockHint:
      secretCombo?.knockHint ??
      `${materialMeta.soundTag}！你亲手调制的${finalName}手感超棒！`,
    revealLine:
      secretCombo?.revealLine ??
      `咔嚓！手作${finalName}瞬间炸裂，${coreMeta.name}爆浆溢满桌垫！`,
    description:
      secretCombo?.description ??
      `来自DIY蘸蜡工坊的独家定制：${resolvedColors.length}层${materialMeta.name}外壳，内藏${coreMeta.name}。`,
    isCustom: true,
  };
}
