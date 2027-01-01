import type {
  RatingGrade,
  SquishyDef,
  SquishyRarity,
} from '../types/game';

export interface RatingMeta {
  grade: RatingGrade;
  label: string;
  shortLabel: string;
  stampText: string;
  color: string;
  bgColor: string;
  borderColor: string;
  emoji: string;
  caption: string;
}

export interface RarityMeta {
  rarity: SquishyRarity;
  label: string;
  color: string;
  bgColor: string;
  borderColor: string;
}

export const RATING_META: Record<RatingGrade, RatingMeta> = {
  hang: {
    grade: 'hang',
    label: '夯爆了!',
    shortLabel: '夯',
    stampText: '夯爆了!',
    color: '#FF2E7E',
    bgColor: '#FFE4F0',
    borderColor: '#FF70A8',
    emoji: '🔥',
    caption: '年度脆皮天花板，闭眼回购一万个！',
  },
  top: {
    grade: 'top',
    label: '顶级!',
    shortLabel: '顶级',
    stampText: '顶级!',
    color: '#FF8A00',
    bgColor: '#FFF1D6',
    borderColor: '#FFB84D',
    emoji: '👑',
    caption: '声色俱佳，脆壳与流心都拿捏得死死的！',
  },
  elite: {
    grade: 'elite',
    label: '人上人',
    shortLabel: '人上人',
    stampText: '人上人',
    color: '#7C4DFF',
    bgColor: '#EFE8FF',
    borderColor: '#B599FF',
    emoji: '✨',
    caption: '精致耐捏，摆在甜品台就是颜值担当！',
  },
  npc: {
    grade: 'npc',
    label: 'NPC',
    shortLabel: 'NPC',
    stampText: 'NPC',
    color: '#4C6EF5',
    bgColor: '#E8EEFF',
    borderColor: '#91A7FF',
    emoji: '🫧',
    caption: '有点小抽象，但捏起来居然莫名上头？',
  },
};

export const RARITY_META: Record<SquishyRarity, RarityMeta> = {
  common: {
    rarity: 'common',
    label: '经典款',
    color: '#C25E7C',
    bgColor: '#FFF0F5',
    borderColor: '#FBC2D4',
  },
  rare: {
    rarity: 'rare',
    label: '稀有款',
    color: '#0CA678',
    bgColor: '#E6FCF5',
    borderColor: '#8CE9D4',
  },
  ssr: {
    rarity: 'ssr',
    label: 'SSR限定',
    color: '#7048E8',
    bgColor: '#F3EEFF',
    borderColor: '#C5B0FF',
  },
  secret: {
    rarity: 'secret',
    label: '隐藏款',
    color: '#D97706',
    bgColor: '#FFF7D6',
    borderColor: '#FFD43B',
  },
};

/**
 * 24 bespoke squishies — 16 high-beauty dopamine desserts + 8 delightful twist gems.
 * Every single DessertShape has its own signature star showcase.
 */
export const SQUISHY_CATALOG: SquishyDef[] = [
  // =========================================================================
  // 16 High-Beauty Dopamine Desserts (category: 'dessert')
  // =========================================================================
  {
    id: 'butter_stick',
    name: '爆浆黄油吐司',
    subtitle: '手作焦糖脆壳 · 落日咸蛋黄流心',
    category: 'dessert',
    rarity: 'common',
    shape: 'butter_stick',
    aspectRatio: 1.0,
    spriteUrl: './assets/squishies/butter_stick.webp',
    pouchStyle: 'cellophane',
    badgeText: '黄油吐司',
    layers: [
      {
        color: '#E6A85C',
        highlightColor: '#FFF5E0',
        rimColor: '#B86E2A',
        material: 'wax',
        thickness: 1.0,
        crackThreshold: 0.85,
        glazeColor: '#FBE8C8',
        topping: 'sugar_crystals',
      },
    ],
    core: {
      color: '#FF9A2E',
      secondaryColor: '#FFF2CC',
      highlightColor: '#FFFBE8',
      texture: 'jam',
      gooColor: '#FF8C1A',
      bounciness: 0.62,
      viscosity: 0.64,
      particleColors: ['#FF9A2E', '#FFC857', '#FFF3D1', '#FFFFFF'],
    },
    twist: 'none',
    kawaiiFace: false,
    knockHint: '笃笃！脆焦黄油表皮清脆回响，里面涌动着满满落日咸蛋黄流心~',
    revealLine: '咔嚓！焦糖奶油吐司壳逐块裂开，滚烫金橙黄油流心拉丝混色！',
    description:
      '小红书断货王同款手作黄油吐司！焦香金脆蜡壳配透明手作包装，捏碎后白奶皮与落日橙流心交融拉丝。',
  },
  {
    id: 'apple',
    name: '冰糖霜脆青苹果',
    subtitle: '翠玉琉璃糖衣 · 清脆果冻爆珠',
    category: 'dessert',
    rarity: 'common',
    shape: 'apple',
    aspectRatio: 1.0,
    spriteUrl: './assets/squishies/apple.webp',
    pouchStyle: 'cellophane',
    layers: [
      {
        color: '#6BBF3B',
        highlightColor: '#E4F7C5',
        rimColor: '#3A7D1E',
        material: 'sugar',
        thickness: 0.92,
        crackThreshold: 0.85,
        glazeColor: '#9BE36B',
        topping: 'sugar_crystals',
      },
    ],
    core: {
      color: '#D8F59B',
      secondaryColor: '#8ED95B',
      highlightColor: '#F5FFE3',
      texture: 'pearls',
      gooColor: '#B8EC72',
      bounciness: 0.8,
      viscosity: 0.36,
      particleColors: ['#D8F59B', '#8ED95B', '#F4FFE0', '#FFFFFF'],
    },
    twist: 'none',
    kawaiiFace: false,
    knockHint: '叮叮当！清透玻璃糖衣与边缘椰蓉脆粒敲起来格外响亮！',
    revealLine: '翡翠糖衣咔嚓崩裂，清透嫩绿果肉与晶莹爆珠倾泻而出！',
    description:
      '像现熬琉璃冰糖裹住的晨露青苹果，表层晶莹薄脆一敲叮当作响，捏开露出嫩绿清甜果冻芯。',
  },
  {
    id: 'goose_egg',
    name: '流心溏心脆皮鹅蛋',
    subtitle: '骨瓷白壳 · 落日咸蛋黄流心',
    category: 'dessert',
    rarity: 'common',
    shape: 'goose_egg',
    aspectRatio: 0.82,
    layers: [
      {
        color: '#FFFDF7',
        highlightColor: '#FFFFFF',
        rimColor: '#E5D9C8',
        material: 'ceramic',
        thickness: 1.05,
        crackThreshold: 0.92,
        topping: 'none',
      },
    ],
    core: {
      color: '#FF9F1C',
      secondaryColor: '#FFBF3F',
      highlightColor: '#FFF0B8',
      texture: 'jam',
      gooColor: '#FF9505',
      bounciness: 0.52,
      viscosity: 0.72,
      particleColors: ['#FF9F1C', '#FFD166', '#FF6B35', '#FFF7D6'],
    },
    twist: 'none',
    kawaiiFace: false,
    knockHint: '笃笃笃！清越骨瓷空鸣，蛋壳底下有沉甸甸的流心晃动！',
    revealLine: '白瓷壳脆裂！丝滑落日金溏心瞬间淌满大理石桌垫！',
    description:
      '极简奶油白瓷壳手感绝绝子，敲起来是清亮陶瓷音，一按爆出浓郁落日橘金溏心熔岩。',
  },
  {
    id: 'pineapple_bun',
    name: '菠萝包老师·酥皮流心',
    subtitle: '港式金格酥皮 · 牛奶云朵夹心',
    category: 'dessert',
    rarity: 'common',
    shape: 'pineapple_bun',
    aspectRatio: 1.18,
    layers: [
      {
        color: '#F4A940',
        highlightColor: '#FFE4A8',
        rimColor: '#C9781E',
        material: 'pastry',
        thickness: 1.1,
        crackThreshold: 0.84,
        glazeColor: '#FFD27A',
        topping: 'checkered_crust',
      },
    ],
    core: {
      color: '#FFF6E5',
      secondaryColor: '#FFE0B5',
      highlightColor: '#FFFFFF',
      texture: 'cream',
      gooColor: '#FFF1D6',
      bounciness: 0.68,
      viscosity: 0.55,
      particleColors: ['#FFF6E5', '#FF7EB6', '#56CFE1', '#FFD166', '#A8E6CF'],
    },
    twist: 'none',
    kawaiiFace: true,
    knockHint: '沙沙咔！厚实菱格酥皮都在簌簌掉渣，菠萝包老师申请出战！',
    revealLine: '黄金酥皮炸成酥脆雪花！云朵奶油配彩虹糖针直接夯爆！',
    description:
      '致敬顶流“菠萝包老师”！烘烤金黄菱格酥皮敲着沙沙脆响，捏爆瞬间喷涌厚乳云朵流心与糖针。',
  },
  {
    id: 'macaron',
    name: '三层多巴胺马卡龙塔',
    subtitle: '三层叠叠乐 · 粉→薄荷→柠檬→树莓',
    category: 'dessert',
    rarity: 'rare',
    shape: 'macaron',
    aspectRatio: 1.24,
    layers: [
      {
        color: '#FF7EB6',
        highlightColor: '#FFD6EA',
        rimColor: '#E0488B',
        material: 'sugar',
        thickness: 0.8,
        crackThreshold: 0.76,
        glazeColor: '#FFA6CE',
        topping: 'sprinkles',
      },
      {
        color: '#64DFC8',
        highlightColor: '#D4FFF6',
        rimColor: '#2EB39C',
        material: 'wax',
        thickness: 0.84,
        crackThreshold: 0.78,
        topping: 'sugar_crystals',
      },
      {
        color: '#FFE659',
        highlightColor: '#FFFBD1',
        rimColor: '#E2B91C',
        material: 'sugar',
        thickness: 0.82,
        crackThreshold: 0.8,
        topping: 'star_glitter',
      },
    ],
    core: {
      color: '#E61E6E',
      secondaryColor: '#FF5C9E',
      highlightColor: '#FFC2DC',
      texture: 'jam',
      gooColor: '#EE2A7B',
      bounciness: 0.64,
      viscosity: 0.62,
      particleColors: ['#E61E6E', '#FF7EB6', '#64DFC8', '#FFE659'],
    },
    twist: 'none',
    kawaiiFace: true,
    knockHint: '咦？回声有三层叠音！草莓粉、薄荷青、柠檬黄层层嵌套！',
    revealLine: '三连咔嚓！粉绿黄三层脆壳接连剥落，树莓果酱轰然涌出！',
    description:
      '高饱和多巴胺三层脆皮塔！每一层都有不同材质手感与递增清脆音高，直击酸甜树莓流心。',
  },
  {
    id: 'donut',
    name: '莓果脆皮海盐甜甜圈',
    subtitle: '莓果滴落糖霜 · 开心果奶油爆心',
    category: 'dessert',
    rarity: 'common',
    shape: 'donut',
    aspectRatio: 1.05,
    layers: [
      {
        color: '#FF6B9D',
        highlightColor: '#FFD6E6',
        rimColor: '#D63D73',
        material: 'sugar',
        thickness: 0.95,
        crackThreshold: 0.86,
        glazeColor: '#FF4785',
        topping: 'glaze_drip',
      },
    ],
    core: {
      color: '#9BE564',
      secondaryColor: '#C5F598',
      highlightColor: '#F0FFE0',
      texture: 'cream',
      gooColor: '#A9EA78',
      bounciness: 0.72,
      viscosity: 0.58,
      particleColors: ['#9BE564', '#FF6B9D', '#FFE169', '#64DFDF', '#FFFFFF'],
    },
    twist: 'none',
    kawaiiFace: true,
    knockHint: '哒哒脆！厚厚莓果糖釉硬邦邦的，里面藏着满满开心果绿！',
    revealLine: '粉绿撞色太绝了！莓果脆壳爆开，丝滑开心果奶油溢满圆环！',
    description:
      '甜酷粉绿撞色天花板！厚实亮面莓果糖衣淋面，脆壳碎裂瞬间露出浓香开心果奶油芯。',
  },
  {
    id: 'mochi',
    name: '宇治抹茶脆皮大福',
    subtitle: '绒面抹茶蜡壳 · 草莓奶红豆爆珠',
    category: 'dessert',
    rarity: 'common',
    shape: 'mochi',
    aspectRatio: 1.15,
    layers: [
      {
        color: '#7BB661',
        highlightColor: '#D3F0BE',
        rimColor: '#4E8238',
        material: 'wax',
        thickness: 1.0,
        crackThreshold: 0.88,
        topping: 'matcha_dust',
      },
    ],
    core: {
      color: '#FFA8C5',
      secondaryColor: '#B83B5E',
      highlightColor: '#FFE8F0',
      texture: 'pearls',
      gooColor: '#FFB7CF',
      bounciness: 0.86,
      viscosity: 0.45,
      particleColors: ['#FFA8C5', '#9E2A4B', '#FFF0F5', '#8FD175'],
    },
    twist: 'none',
    kawaiiFace: true,
    knockHint: '噗咚脆响！裹着细密宇治抹茶粉，手感圆润胖乎乎~',
    revealLine: '抹茶脆壳啪地散开，粉嫩草莓牛奶裹着红豆爆珠Q弹登场！',
    description:
      '日式甜品柜里的治愈担当！微苦宇治抹茶丝绒脆壳，内藏软糯回弹的草莓牛奶红豆爆珠芯。',
  },
  {
    id: 'peach',
    name: '冰糖琉璃水蜜桃',
    subtitle: '粉嫩琉璃糖壳 · 晶透桃汁爱心',
    category: 'dessert',
    rarity: 'rare',
    shape: 'peach',
    aspectRatio: 1.0,
    layers: [
      {
        color: '#FFA3B5',
        highlightColor: '#FFF0F3',
        rimColor: '#F26B8A',
        material: 'sugar',
        thickness: 0.88,
        crackThreshold: 0.84,
        glazeColor: '#FFC4B0',
        topping: 'sugar_crystals',
      },
    ],
    core: {
      color: '#FF758F',
      secondaryColor: '#FFB3C1',
      highlightColor: '#FFF0F3',
      texture: 'jelly',
      gooColor: '#FF8FA3',
      bounciness: 0.88,
      viscosity: 0.38,
      particleColors: ['#FF758F', '#FFB3C1', '#FFE0E9', '#FFCCD5', '#FFFFFF'],
    },
    twist: 'none',
    kawaiiFace: true,
    knockHint: '叮铃~ 冰糖葫芦般的琉璃脆感，清甜桃香快溢出来了！',
    revealLine: '琉璃糖壳碎成粉晶！晶莹水蜜桃果冻和桃心一起噗叽爆开！',
    description:
      '少女心狙击手！渐变蜜桃腮红琉璃糖衣，捏碎后露出水润Q弹的果冻桃肉与飞舞小爱心。',
  },
  {
    id: 'boba_ball',
    name: '黑糖芋泥爆爆丸',
    subtitle: '香芋奶紫蜡壳 · 虎纹黑糖波霸',
    category: 'dessert',
    rarity: 'common',
    shape: 'boba_ball',
    aspectRatio: 1.0,
    layers: [
      {
        color: '#C79EFF',
        highlightColor: '#F3E8FF',
        rimColor: '#8E5CE6',
        material: 'wax',
        thickness: 1.02,
        crackThreshold: 0.9,
        glazeColor: '#DFC7FF',
        topping: 'pearls',
      },
    ],
    core: {
      color: '#8C4A1C',
      secondaryColor: '#D9822B',
      highlightColor: '#FFE0B5',
      texture: 'pearls',
      gooColor: '#9E5520',
      bounciness: 0.78,
      viscosity: 0.56,
      particleColors: ['#4A2511', '#C87228', '#D9B8FF', '#FFE6B8'],
    },
    twist: 'none',
    kawaiiFace: true,
    knockHint: '咕咚！轻敲仿佛能听见波霸在厚芋泥里滚来滚去！',
    revealLine: '香芋紫壳炸裂，琥珀黑糖浆和Q弹珍珠像奶茶喷泉一样爆开！',
    description:
      '奶茶脑袋狂喜！奶呼呼的香芋紫蜡壳点缀黑糖珍珠，捏爆瞬间黑糖虎纹波霸滚满桌垫。',
  },
  {
    id: 'ferrero',
    name: '黑金脆皮费列罗',
    subtitle: '榛果黑巧金箔 · 熔金榛仁流心',
    category: 'dessert',
    rarity: 'rare',
    shape: 'ferrero',
    aspectRatio: 1.0,
    layers: [
      {
        color: '#6B3E26',
        highlightColor: '#C48B5C',
        rimColor: '#3E2010',
        material: 'chocolate',
        thickness: 1.12,
        crackThreshold: 0.94,
        topping: 'gold_leaf',
      },
    ],
    core: {
      color: '#F5B731',
      secondaryColor: '#C97B2B',
      highlightColor: '#FFF3B0',
      texture: 'cream',
      gooColor: '#E8A825',
      bounciness: 0.56,
      viscosity: 0.68,
      particleColors: ['#FFD700', '#F5B731', '#8C4F2B', '#FFF5C2'],
    },
    twist: 'none',
    kawaiiFace: false,
    knockHint: '咔哒！厚重可可脂脆壳质感，镶满闪闪发光的24K食用金箔！',
    revealLine: '榛果黑巧咔嚓断裂，鎏金榛仁流心华丽流淌！',
    description:
      '贵气拉满的黑金甜品代表！酥脆巧克力威化外壳贴满金箔，一按绽放丝滑流金榛仁奶油。',
  },
  {
    id: 'cheesecake',
    name: '开心果脆塔塔',
    subtitle: '手作烤脆巧 · 浓郁西西里开心果酱',
    category: 'dessert',
    rarity: 'common',
    shape: 'cheesecake',
    aspectRatio: 1.0,
    spriteUrl: './assets/squishies/cheesecake.webp',
    pouchStyle: 'cellophane',
    badgeText: '开心果脆塔塔',
    layers: [
      {
        color: '#8EA646',
        highlightColor: '#E8F2B8',
        rimColor: '#566A22',
        material: 'pastry',
        thickness: 0.98,
        crackThreshold: 0.86,
        glazeColor: '#A8BE5C',
        topping: 'cocoa_dust',
      },
    ],
    core: {
      color: '#B5D66B',
      secondaryColor: '#5E3824',
      highlightColor: '#EDF7CC',
      texture: 'cream',
      gooColor: '#9DC44D',
      bounciness: 0.72,
      viscosity: 0.54,
      particleColors: ['#B5D66B', '#5E3824', '#F0F5D8', '#D9A760'],
    },
    twist: 'none',
    kawaiiFace: false,
    knockHint: '咔嗒酥脆！脆巧薄片与开心果碎在指尖发出厚实清脆的响声！',
    revealLine: '法式脆塔应声碎裂，翠绿开心果奶酱与黑巧薄脆交织溢出！',
    description:
      '小红书同款开心果脆塔塔！酥香花边绿蜡壳缀满烤开心果仁与法芙娜薄脆，一捏满手醇香流心。',
  },
  {
    id: 'pudding_brick',
    name: '炙烤焦糖布丁奶砖',
    subtitle: '琥珀焦糖脆盖 · 丝滑香草蛋奶',
    category: 'dessert',
    rarity: 'common',
    shape: 'pudding_brick',
    aspectRatio: 1.0,
    spriteUrl: './assets/squishies/pudding_brick.webp',
    layers: [
      {
        color: '#C7691E',
        highlightColor: '#FFE8B8',
        rimColor: '#8A3F0B',
        material: 'sugar',
        thickness: 1.0,
        crackThreshold: 0.88,
        glazeColor: '#D97B29',
        topping: 'glaze_drip',
      },
    ],
    core: {
      color: '#F5DFAA',
      secondaryColor: '#D97B29',
      highlightColor: '#FFF9E8',
      texture: 'jelly',
      gooColor: '#E8B86B',
      bounciness: 0.88,
      viscosity: 0.44,
      particleColors: ['#F5DFAA', '#D97B29', '#FFF6DC', '#A64B12'],
    },
    twist: 'none',
    kawaiiFace: false,
    knockHint: '叮哒！法式烤布蕾敲碎琥珀焦糖盖的经典脆响，内里超Q弹！',
    revealLine: '炙烤焦糖玻璃盖片片碎裂，香草籽蛋奶布丁嫩滑涌出！',
    description:
      '还原法式焦糖布蕾敲糖盖的顶级治愈感！薄脆炙烤焦糖壳下藏着香草籽嫩布丁。',
  },
  {
    id: 'marshmallow',
    name: '爆浆奶油芭乐',
    subtitle: '翠绿蜡壳 · 粉嫩芭乐奶霜爆浆混色',
    category: 'dessert',
    rarity: 'rare',
    shape: 'marshmallow',
    aspectRatio: 1.0,
    spriteUrl: './assets/squishies/marshmallow.webp',
    pouchStyle: 'frosted',
    badgeText: '奶油芭乐',
    layers: [
      {
        color: '#88B858',
        highlightColor: '#E4F5CC',
        rimColor: '#568030',
        material: 'wax',
        thickness: 0.9,
        crackThreshold: 0.82,
        glazeColor: '#A8D476',
        topping: 'none',
      },
      {
        color: '#F4A6B8',
        highlightColor: '#FFE8EE',
        rimColor: '#D66B86',
        material: 'wax',
        thickness: 0.84,
        crackThreshold: 0.8,
        topping: 'none',
      },
    ],
    core: {
      color: '#F58FA8',
      secondaryColor: '#FCE0E8',
      highlightColor: '#FFF5F8',
      texture: 'cream',
      gooColor: '#F26D8E',
      bounciness: 0.82,
      viscosity: 0.52,
      particleColors: ['#F58FA8', '#88B858', '#FFF0F5', '#E85D82'],
    },
    twist: 'none',
    kawaiiFace: false,
    knockHint: '笃笃清脆！翠绿薄蜡袋里若隐若现透着一抹粉嫩芭乐芯~',
    revealLine: '绿壳碎成片片翡翠马赛克，粉嫩奶油芭乐爆浆涌出、越揉越丝滑！',
    description:
      '全网爆火同款磨砂袋奶油芭乐！外层清脆嫩绿果蜡一捏碎裂，粉嫩芭乐奶霜从裂缝溢满手心。',
  },
  {
    id: 'ice_brick',
    name: '薄荷巧克力液氮冰砖',
    subtitle: '冰晶薄荷脆冰 · 湖蓝爆珠冰淇淋',
    category: 'dessert',
    rarity: 'rare',
    shape: 'ice_brick',
    aspectRatio: 1.08,
    layers: [
      {
        color: '#7CE8E2',
        highlightColor: '#E8FFFE',
        rimColor: '#2BB3B0',
        material: 'ice',
        thickness: 1.15,
        crackThreshold: 0.94,
        glazeColor: '#B5FAF5',
        topping: 'cocoa_dust',
      },
    ],
    core: {
      color: '#34D8D2',
      secondaryColor: '#634133',
      highlightColor: '#D9FFFD',
      texture: 'pearls',
      gooColor: '#56E5E0',
      bounciness: 0.65,
      viscosity: 0.48,
      particleColors: ['#34D8D2', '#A8FFF9', '#5C3A28', '#FFFFFF'],
    },
    twist: 'none',
    kawaiiFace: false,
    knockHint: '咔棱棱！透心凉的冰块敲击音，还飘着浓郁可可碎香气！',
    revealLine: '液氮冰砖瞬间崩碎成清透冰凌，薄荷巧克力的爽脆直冲天灵盖！',
    description:
      '薄巧党一本满足！切面凌厉的液氮冰壳撒满可可碎，冰块碎裂声堪称夏日降温神器。',
  },
  {
    id: 'galaxy_orb',
    name: '银河极光水晶糖球',
    subtitle: 'SSR限定 · 极光琉璃星云爆发',
    category: 'dessert',
    rarity: 'ssr',
    shape: 'galaxy_orb',
    aspectRatio: 1.0,
    layers: [
      {
        color: '#7C6BFF',
        highlightColor: '#F5D0FF',
        rimColor: '#3E2CB8',
        material: 'sugar',
        thickness: 0.92,
        crackThreshold: 0.95,
        glazeColor: '#FF79C6',
        topping: 'star_glitter',
      },
    ],
    core: {
      color: '#FF66C4',
      secondaryColor: '#4CC9F0',
      highlightColor: '#FFF5FF',
      texture: 'confetti',
      gooColor: '#A66CFF',
      bounciness: 0.85,
      viscosity: 0.4,
      particleColors: ['#FF66C4', '#4CC9F0', '#FFE66D', '#B388FF', '#FFFFFF'],
    },
    twist: 'galaxy_nebula',
    kawaiiFace: false,
    knockHint: '叮咚——！这声音自带星河回响！绝对是SSR传说大货！',
    revealLine: '水晶糖球轰然绽放！一整片极光星云与碎钻星光铺满桌面！',
    description:
      '盲盒机传说级颜值担当！蓝紫玫瑰极光水晶糖壳环绕小星环，捏爆瞬间召唤流动星河特效。',
  },
  {
    id: 'sakura_pastry',
    name: '樱花花海琉璃酥',
    subtitle: 'SSR限定 · 五瓣春樱花瓣雨',
    category: 'dessert',
    rarity: 'ssr',
    shape: 'sakura_pastry',
    aspectRatio: 1.04,
    layers: [
      {
        color: '#FFB7CE',
        highlightColor: '#FFF5F8',
        rimColor: '#E86F98',
        material: 'pastry',
        thickness: 0.9,
        crackThreshold: 0.9,
        glazeColor: '#FFD9E6',
        topping: 'sakura_petals',
      },
    ],
    core: {
      color: '#FF85B3',
      secondaryColor: '#FFD1E3',
      highlightColor: '#FFFFFF',
      texture: 'confetti',
      gooColor: '#FFA6C9',
      bounciness: 0.78,
      viscosity: 0.42,
      particleColors: ['#FF85B3', '#FFB7CE', '#FFE3ED', '#FFF5F8', '#FFDE7D'],
    },
    twist: 'sakura_bloom',
    kawaiiFace: false,
    knockHint: '酥脆清甜的铃兰花瓣声~ 轻轻一敲就有春樱香气散出来！',
    revealLine: '樱花酥瓣瓣绽裂，漫天粉白樱吹雪温柔洒满整个工作台！',
    description:
      '春日限定梦幻和果子！五瓣琉璃花酥薄如蝉翼，捏破的瞬间漫天花雨治愈一切不开心。',
  },

  // =========================================================================
  // 8 Unexpected Twist Gems (category: 'twist')
  // =========================================================================
  {
    id: 'custard_bun',
    name: '爆浆奶黄包·出逃鸭鸭',
    subtitle: '整活惊喜 · 嘎嘎奶黄鸭军团',
    category: 'twist',
    rarity: 'rare',
    shape: 'custard_bun',
    aspectRatio: 1.12,
    layers: [
      {
        color: '#FFF2CC',
        highlightColor: '#FFFFFF',
        rimColor: '#E6BD6A',
        material: 'wax',
        thickness: 0.95,
        crackThreshold: 0.86,
        topping: 'sesame',
      },
    ],
    core: {
      color: '#FFD43B',
      secondaryColor: '#FFA94D',
      highlightColor: '#FFF8D6',
      texture: 'cream',
      gooColor: '#FFCC29',
      bounciness: 0.84,
      viscosity: 0.5,
      particleColors: ['#FFD43B', '#FFA94D', '#FFF3BF', '#FF8787'],
    },
    twist: 'ducklings',
    kawaiiFace: true,
    knockHint: '咚咚……等等？！刚才里面是不是回了一声“嘎”？！',
    revealLine: '奶黄包炸窝啦！8只圆滚滚奶黄鸭鸭蹦出来满桌乱跑，快戳它们！',
    description:
      '以为是乖巧奶黄包？敲两下居然会嘎嘎回应！捏爆瞬间8只Q弹奶黄小鸭出逃，点一下还会委屈尖叫。',
  },
  {
    id: 'matryoshka',
    name: '五层彩虹脆皮套娃',
    subtitle: 'SSR惊喜 · 蜡→糖→冰→巧→金糖五连爆',
    category: 'twist',
    rarity: 'ssr',
    shape: 'matryoshka',
    aspectRatio: 0.78,
    layers: [
      {
        color: '#FF6B6B',
        highlightColor: '#FFD6D6',
        rimColor: '#D63B3B',
        material: 'wax',
        thickness: 0.85,
        crackThreshold: 0.68,
        topping: 'sprinkles',
      },
      {
        color: '#FF85C0',
        highlightColor: '#FFE0F0',
        rimColor: '#D94A8F',
        material: 'sugar',
        thickness: 0.82,
        crackThreshold: 0.7,
        topping: 'sugar_crystals',
      },
      {
        color: '#5CE1E6',
        highlightColor: '#E0FCFD',
        rimColor: '#1EA8B0',
        material: 'ice',
        thickness: 0.8,
        crackThreshold: 0.72,
        topping: 'star_glitter',
      },
      {
        color: '#9B6BFF',
        highlightColor: '#E5D9FF',
        rimColor: '#6538C7',
        material: 'chocolate',
        thickness: 0.82,
        crackThreshold: 0.74,
        topping: 'cocoa_dust',
      },
      {
        color: '#FFD43B',
        highlightColor: '#FFF9D6',
        rimColor: '#D99B00',
        material: 'sugar',
        thickness: 0.85,
        crackThreshold: 0.76,
        topping: 'gold_leaf',
      },
    ],
    core: {
      color: '#FF5CA8',
      secondaryColor: '#4CC9F0',
      highlightColor: '#FFF6FF',
      texture: 'confetti',
      gooColor: '#FF80BF',
      bounciness: 0.9,
      viscosity: 0.36,
      particleColors: ['#FF6B6B', '#FF85C0', '#5CE1E6', '#9B6BFF', '#FFD43B'],
    },
    twist: 'matryoshka',
    kawaiiFace: true,
    knockHint: '咚叮咔哒叮！这清脆回音叠了足足五层，绝不是普通娃！',
    revealLine: '五连套娃全通关！音阶一路飙升到云端，彩虹惊喜芯终于露脸！',
    description:
      '脆皮界俄罗斯套娃！一次集齐蜡、糖、冰、巧、金糖五种材质，一层比一层音高上扬，爽感五倍叠加。',
  },
  {
    id: 'gummy_bear',
    name: '会逃跑的脆皮小熊',
    subtitle: '整活惊喜 · 长腿狂奔小熊软糖',
    category: 'twist',
    rarity: 'rare',
    shape: 'gummy_bear',
    aspectRatio: 0.86,
    layers: [
      {
        color: '#FFB732',
        highlightColor: '#FFF0BA',
        rimColor: '#D97B12',
        material: 'sugar',
        thickness: 0.94,
        crackThreshold: 0.88,
        glazeColor: '#FFD166',
        topping: 'sugar_crystals',
      },
    ],
    core: {
      color: '#FF922B',
      secondaryColor: '#FFD43B',
      highlightColor: '#FFF4D1',
      texture: 'jelly',
      gooColor: '#FFA94D',
      bounciness: 0.92,
      viscosity: 0.32,
      particleColors: ['#FFB732', '#FF6B6B', '#FFF0BA', '#69DB7C'],
    },
    twist: 'runaway_bear',
    kawaiiFace: true,
    knockHint: '叮！等等，这只蜂蜜小熊好像偷偷往旁边挪了一毫米？！',
    revealLine: '小熊长出两条小短腿满桌狂奔！终于按住捏爆成超弹蜂蜜果冻！',
    description:
      '求生欲最强的脆皮小熊！刚按出第一道裂纹就长出小短腿全桌溜达，追着按爆成就感翻倍。',
  },
  {
    id: 'bubblegum',
    name: '反重力氦气脆皮泡泡糖',
    subtitle: '整活惊喜 · 飘浮彩虹泡泡连戳',
    category: 'twist',
    rarity: 'rare',
    shape: 'bubblegum',
    aspectRatio: 1.18,
    layers: [
      {
        color: '#FF4DA6',
        highlightColor: '#FFD6EE',
        rimColor: '#CC1F75',
        material: 'sugar',
        thickness: 0.86,
        crackThreshold: 0.84,
        glazeColor: '#FF85C2',
        topping: 'sprinkles',
      },
    ],
    core: {
      color: '#FF70C0',
      secondaryColor: '#72EFDD',
      highlightColor: '#FFF0FA',
      texture: 'foam',
      gooColor: '#FF85CB',
      bounciness: 0.92,
      viscosity: 0.28,
      particleColors: ['#FF4DA6', '#72EFDD', '#FFE66D', '#B892FF', '#FFFFFF'],
    },
    twist: 'helium_bubbles',
    kawaiiFace: true,
    knockHint: '啵啵轻响！拿在手里轻飘飘的，好像灌了满满氦气！',
    revealLine: '啪！一群反重力彩虹泡泡飘向天花板，快趁没飞走全戳爆！',
    description:
      '芭比粉亮面糖球内藏反重力泡泡糖！炸壳后飘出一大波七彩泡泡，每戳破一颗都叮咚解压。',
  },
  {
    id: 'blueberry_mousse',
    name: '巨型霜雾脆皮蓝莓',
    subtitle: '小红书爆款 · 霜雾脆皮 × 嫩绿果肉爆浆',
    category: 'twist',
    rarity: 'ssr',
    shape: 'blueberry_mousse',
    aspectRatio: 1.0,
    spriteUrl: './assets/squishies/blueberry_mousse.webp',
    layers: [
      {
        color: '#3D4C6E',
        highlightColor: '#A9B8D8',
        rimColor: '#1E273D',
        material: 'wax',
        thickness: 1.08,
        crackThreshold: 0.9,
        glazeColor: '#66789E',
        topping: 'none',
      },
    ],
    core: {
      color: '#D5E8AE',
      secondaryColor: '#9BBF6B',
      highlightColor: '#F3FAE3',
      texture: 'jam',
      gooColor: '#C4DE96',
      bounciness: 0.72,
      viscosity: 0.62,
      particleColors: ['#D5E8AE', '#9BBF6B', '#3D4C6E', '#7488B2', '#F3FAE3'],
    },
    twist: 'black_hole',
    kawaiiFace: false,
    knockHint: '笃笃——！自带一层哑光白霜果蜡的巨型蓝莓，敲起来厚实清脆！',
    revealLine: '深蓝果蜡片片崩裂，青绿软糯蓝莓果肉挤出，最后引发黑洞星尘爆发！',
    description:
      '全网百万播放同款巨型霜雾脆皮蓝莓！逼真果蒂与白霜蓝蜡外壳一捏即裂，露出淡青嫩滑果肉芯。',
  },
  {
    id: 'golden_pie',
    name: '老板的24K黄金大饼',
    subtitle: '隐藏款 · 暴富金签糖币狂喷',
    category: 'twist',
    rarity: 'secret',
    shape: 'golden_pie',
    aspectRatio: 1.0,
    spriteUrl: './assets/squishies/golden_pie.webp',
    layers: [
      {
        color: '#D4942A',
        highlightColor: '#FFF3C4',
        rimColor: '#8C580A',
        material: 'pastry',
        thickness: 1.08,
        crackThreshold: 0.92,
        glazeColor: '#F2C14E',
        topping: 'gold_leaf',
      },
    ],
    core: {
      color: '#FFB703',
      secondaryColor: '#FFE169',
      highlightColor: '#FFFBEB',
      texture: 'confetti',
      gooColor: '#F4A200',
      bounciness: 0.72,
      viscosity: 0.48,
      particleColors: ['#FFD700', '#FFF1A8', '#FF9F1C', '#D4942A'],
    },
    twist: 'gold_slips',
    kawaiiFace: false,
    knockHint: '酥脆金响！24K金箔国王饼隐约散发着“年底翻倍”的香气？',
    revealLine: '把老板的大饼捏得粉碎！金箔酥屑与暴富糖签喷满整桌！',
    description:
      '法式国王饼同款24K金箔酥皮大饼！一口气捏碎，爆出“明年涨薪”“早点下班”糖签与金币雨。',
  },
  {
    id: 'alarm_clock',
    name: '周一早八陶瓷闹钟',
    subtitle: '隐藏款 · 敲响双铃再一拳静音',
    category: 'twist',
    rarity: 'secret',
    shape: 'alarm_clock',
    aspectRatio: 1.0,
    spriteUrl: './assets/squishies/alarm_clock.webp',
    layers: [
      {
        color: '#D8DDD0',
        highlightColor: '#FAFBF6',
        rimColor: '#9AA38E',
        material: 'ceramic',
        thickness: 1.06,
        crackThreshold: 0.94,
        glazeColor: '#C9B07A',
        topping: 'none',
      },
    ],
    core: {
      color: '#F2E5C6',
      secondaryColor: '#C9A86A',
      highlightColor: '#FFFDF5',
      texture: 'confetti',
      gooColor: '#E5D3A8',
      bounciness: 0.8,
      viscosity: 0.4,
      particleColors: ['#E5D3A8', '#C9A86A', '#9AA38E', '#FFFDF5'],
    },
    twist: 'alarm_clock',
    kawaiiFace: false,
    knockHint: '叮铃铃铃——！只是轻敲一下，早八闹钟就疯狂震动响铃啦！',
    revealLine: '一巴掌拍碎周一早八！铃声永久静音，爆出周末回笼觉彩带雨！',
    description:
      '北欧设计师风陶瓷香槟金双铃闹钟，一敲就叮铃铃催你早八——狠狠捏碎它，把周一彻底静音！',
  },
  {
    id: 'retro_brick',
    name: '青瓷糖霜复古砖机',
    subtitle: '隐藏款 · 假裂屏恶作剧→棱镜宝石',
    category: 'twist',
    rarity: 'secret',
    shape: 'retro_brick',
    aspectRatio: 1.0,
    spriteUrl: './assets/squishies/retro_brick.webp',
    layers: [
      {
        color: '#93B4B8',
        highlightColor: '#E4F2F4',
        rimColor: '#5B7F84',
        material: 'ice',
        thickness: 1.25,
        crackThreshold: 1.02,
        glazeColor: '#B8D4D8',
        topping: 'sugar_crystals',
      },
    ],
    core: {
      color: '#7DD4D8',
      secondaryColor: '#D6ECED',
      highlightColor: '#FFFFFF',
      texture: 'confetti',
      gooColor: '#88C9CC',
      bounciness: 0.75,
      viscosity: 0.38,
      particleColors: ['#7DD4D8', '#C9A86A', '#E8D5B5', '#FFFFFF'],
    },
    twist: 'fake_screen_crack',
    kawaiiFace: false,
    knockHint: '梆梆硬！敲起来像传说中的防弹青瓷神机，屏幕反光怪怪的……',
    revealLine: '哈哈骗你的！假裂屏瞬间反转，青瓷砖机碎成璀璨棱镜宝石！',
    description:
      '传说中能砸核桃的青瓷复古糖砖！第一次按满竟触发整蛊“屏幕裂开”，再捏一次直接爆成绚丽棱镜碎钻。',
  },
];

// Guarantee every catalog item has its photorealistic studio macro sprite & mature boutique styling
for (const item of SQUISHY_CATALOG) {
  item.spriteUrl = item.spriteUrl ?? `./assets/squishies/${item.id}.webp`;
  item.kawaiiFace = false;
  item.aspectRatio = 1.0;
}

const SQUISHY_BY_ID = new Map<string, SquishyDef>(
  SQUISHY_CATALOG.map((item) => [item.id, item])
);

const ICONIC_STARTER_IDS = [
  'blueberry_mousse',
  'marshmallow',
  'butter_stick',
  'apple',
] as const;

const FIRST_PACK_SURPRISE_IDS = [
  'cheesecake',
  'pineapple_bun',
  'custard_bun',
  'matryoshka',
  'golden_pie',
] as const;

const RARITY_WEIGHTS: Record<SquishyRarity, number> = {
  common: 1.0,
  rare: 0.88,
  ssr: 0.62,
  secret: 0.45,
};

export function getSquishyById(id: string): SquishyDef | undefined {
  return SQUISHY_BY_ID.get(id);
}

function weightedPick(
  pool: SquishyDef[],
  recentSet: Set<string>,
  unlockedSet: Set<string>,
  rng: () => number
): SquishyDef {
  let totalWeight = 0;
  const weights = pool.map((item) => {
    let w = RARITY_WEIGHTS[item.rarity];
    if (!unlockedSet.has(item.id)) {
      w *= 2.2;
    }
    if (recentSet.has(item.id)) {
      w *= 0.08;
    }
    totalWeight += w;
    return w;
  });

  let roll = rng() * totalWeight;
  for (let i = 0; i < pool.length; i++) {
    roll -= weights[i];
    if (roll <= 0) {
      return pool[i];
    }
  }
  return pool[pool.length - 1];
}

/**
 * Rolls a blind-box pack of unique squishies.
 * On a completely fresh session (no recentIds and no unlockedIds), guarantees
 * the iconic signature desserts (`butter_stick`, `apple`, `pineapple_bun`, `macaron`)
 * plus one exciting surprise twist so the first 60 seconds feel magical.
 */
export function rollBlindBoxPack(
  count = 5,
  recentIds: readonly string[] = [],
  unlockedIds: readonly string[] = [],
  rng: () => number = Math.random
): SquishyDef[] {
  const targetCount = Math.max(0, Math.min(Math.floor(count), SQUISHY_CATALOG.length));
  if (targetCount === 0) {
    return [];
  }

  const recentSet = new Set(recentIds);
  const unlockedSet = new Set(unlockedIds);
  const picked: SquishyDef[] = [];
  const pickedIds = new Set<string>();

  const addItem = (item: SquishyDef | undefined): void => {
    if (item && !pickedIds.has(item.id) && picked.length < targetCount) {
      picked.push(item);
      pickedIds.add(item.id);
    }
  };

  const isFreshSession = recentIds.length === 0 && unlockedIds.length === 0;

  if (isFreshSession) {
    const surpriseId =
      FIRST_PACK_SURPRISE_IDS[
        Math.floor(rng() * FIRST_PACK_SURPRISE_IDS.length) %
          FIRST_PACK_SURPRISE_IDS.length
      ];

    if (targetCount >= 5) {
      for (const id of ICONIC_STARTER_IDS) {
        addItem(getSquishyById(id));
      }
      addItem(getSquishyById(surpriseId));
    } else if (targetCount === 1) {
      addItem(getSquishyById(ICONIC_STARTER_IDS[0]));
    } else {
      const iconicSlots = targetCount - 1;
      for (let i = 0; i < iconicSlots && i < ICONIC_STARTER_IDS.length; i++) {
        addItem(getSquishyById(ICONIC_STARTER_IDS[i]));
      }
      addItem(getSquishyById(surpriseId));
    }
  } else {
    // Keep ~80% high-beauty desserts and ~20% delightful twists per pack
    const desiredTwists =
      targetCount >= 3 ? Math.max(1, Math.round(targetCount * 0.22)) : 0;
    const desiredDesserts = targetCount - desiredTwists;

    const pickFromCategory = (category: 'dessert' | 'twist', amount: number): void => {
      for (let i = 0; i < amount && picked.length < targetCount; i++) {
        const candidates = SQUISHY_CATALOG.filter(
          (item) => item.category === category && !pickedIds.has(item.id)
        );
        if (candidates.length === 0) break;
        addItem(weightedPick(candidates, recentSet, unlockedSet, rng));
      }
    };

    pickFromCategory('dessert', desiredDesserts);
    pickFromCategory('twist', desiredTwists);
  }

  // Fill any remaining slots if count exceeded category allocation or fresh 5
  while (picked.length < targetCount) {
    const remaining = SQUISHY_CATALOG.filter((item) => !pickedIds.has(item.id));
    if (remaining.length === 0) break;
    addItem(weightedPick(remaining, recentSet, unlockedSet, rng));
  }

  return picked;
}
