import type {
  DanmakuItem,
  RatingGrade,
  ShellMaterial,
  TwistMechanic,
} from '../types/game';

export type TwistDanmakuTrigger = Exclude<TwistMechanic, 'none'>;

export type BaseDanmakuTrigger =
  | 'welcome'
  | 'knock'
  | 'knock_hint'
  | 'crack_wax'
  | 'crack_sugar'
  | 'crack_ice'
  | 'crack_pastry'
  | 'crack_chocolate'
  | 'crack_ceramic'
  | 'multilayer'
  | 'snow_crunch'
  | 'fever_start'
  | 'fever_end'
  | 'squeegee'
  | 'stamp_hang'
  | 'stamp_top'
  | 'stamp_elite'
  | 'stamp_npc'
  | 'diy_smash';

export type DanmakuTrigger = BaseDanmakuTrigger | TwistDanmakuTrigger;

export type DanmakuTriggerInput =
  | DanmakuTrigger
  | `twist_${TwistDanmakuTrigger}`;

/**
 * High-contrast, cheerful dopamine colors readable on warm cream studio surfaces.
 */
export const DANMAKU_PALETTE: readonly string[] = [
  '#E62E7A',
  '#FF6B35',
  '#D97706',
  '#0CA678',
  '#7048E8',
  '#1C7ED6',
  '#AE3EC9',
  '#D6336C',
];

const ACCENT_TRIGGERS = new Set<DanmakuTrigger>([
  'multilayer',
  'fever_start',
  'stamp_hang',
  'stamp_top',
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
]);

export const DANMAKU_POOLS: Record<DanmakuTrigger, readonly string[]> = {
  welcome: [
    '爽捏之！家人们先戴上耳机！！🎧',
    '多巴胺脆皮盲盒开播啦，前排占座！✨',
    '看这桌垫和打光，绝对是高颜值神仙局！',
    '主播快敲两下听听脆不脆！！',
    '今天手气一定能开出隐藏款！冲冲冲🔥',
    '菠萝包老师和黄油条都在后台候场了！',
    '晚间解压时间到，准备听嘎嘣咔嚓声~',
    '光是看着就想咬一口，快开始捏吧！',
  ],
  knock: [
    '咚咚咚！这壳子敲着好扎实！',
    '光听敲壳声我就起鸡皮疙瘩了🎧',
    '手速轻点，再敲两下多听听回音~',
    '这光泽感绝了，敲起来好清亮！',
    '听声辨脆皮：这个绝对够脆！',
    '咚哒咚哒，强迫症听得太舒服了',
    '别光敲了主播，我急着看爆浆！！',
    '敲壳预热拉满，下一秒准备按爆！',
  ],
  knock_hint: [
    '等等！！刚才敲出来的声音不对劲！！',
    '卧槽这回声好特别，绝对是大货或整活款！',
    '听出彩蛋音效了！快按爆看看里面装了啥！',
    '不对劲不对劲，这颗盲盒有秘密👀',
    '主播快别卖关子了，赶紧捏开揭秘！',
    '老粉一听就懂：这声音必出名场面！',
    '耳尖党狂喜，里面肯定藏了惊喜机关！',
    '全员屏息！高能预警拉满！！⚡',
  ],
  crack_wax: [
    '嘎嘣！！海盐蜡壳碎得太干净了！！',
    '这声清脆蜡裂我直接原地起飞🎧',
    '厚蜡壳炸裂瞬间爽感拉满，满分ASMR！',
    '咔嚓咔嚓！蜡片崩一桌好解压！',
    '爽捏之！这奶蜡脆度简直夯爆了🔥',
    '爆浆撞色太绝了，像艺术品炸开一样！',
    '耳朵怀孕了！主播把麦再凑近点！',
    '一指封神！这手感隔着屏幕都感受到了！',
  ],
  crack_sugar: [
    '叮铃咔嚓！冰糖琉璃碎成钻石啦💎',
    '这玻璃糖衣的脆音清甜到心坎里！',
    '好通透的糖片！听着就像在咬冰糖葫芦~',
    '叮当炸裂！高颜值多巴胺直接刷屏✨',
    '晶莹剔透的脆糖声，听一百遍都不腻！',
    '咔啦啦——这糖壳比水晶还闪！',
    '视觉听觉双重多巴胺暴击！！',
    '碎成满桌琉璃糖渣，太治愈了吧！',
  ],
  crack_ice: [
    '咔棱棱！！液氮冰砖碎得透心凉❄️',
    '这冰裂声瞬间降温十度，夏夜神曲！',
    '咯吱咔嚓！像踩碎一整个冻湖冰面！',
    '好清冽的冰晶声，耳朵直接过夏天🧊',
    '冰壳炸飞的感觉也太爽了吧！！',
    '薄脆冰棱满桌飞，ASMR天花板认证！',
    '这声冰裂回放十遍，鸡皮疙瘩起来了！',
    '冷感高颜值+爆裂脆音，顶级享受！',
  ],
  crack_pastry: [
    '沙沙咔嚓！酥皮掉渣声太香了吧🥐',
    '菠萝包老师申请出战！这酥脆度无敌！',
    '满桌黄金酥渣，看着就闻到黄油香了！',
    '簌簌酥裂！酥皮控直接原地沦陷~',
    '这烤酥皮的脆响简直绝杀，求返场！',
    '酥皮雪花配流心夹心，夯爆了夯爆了！',
    '隔着屏幕都想伸手接住那些金黄酥皮！',
    '咔哧咔哧，蓬松又酥脆，听着好饿🤤',
  ],
  crack_chocolate: [
    '咔哒！！厚壳黑巧掰断声太高级了🍫',
    '浓郁可可脆壳一按爆开，贵妇级享受！',
    '这声低沉清脆的巧克力断音绝了！',
    '黑金碎壳配丝滑流心，梦中情甜品！',
    '咔嚓！厚实巧克力片弹开太解压了！',
    '醇厚脆感拉满，听着就有可可香气~',
    '一按到底的脆断瞬间，爽到天灵盖！',
    '巧克力星人狂喜，这个必须给顶级！',
  ],
  crack_ceramic: [
    '笃咔！！骨瓷糖壳碎裂声好清越🥚',
    '清亮陶瓷空鸣+丝滑流心，极简美学封神！',
    '像敲开一颗艺术品蛋壳，听得太上头！',
    '哒咔嚓！瓷壳崩裂的质感独一份！',
    '这声音干脆利落，一点不拖泥带水！',
    '白瓷壳配爆浆撞色，高级感拉满✨',
    '清脆得像风铃砸开，耳朵爽翻了！',
    '蛋壳炸开那一下我直接循环播放！',
  ],
  multilayer: [
    '卧槽还有下一层？！音高还越裂越脆！！',
    '一层又一层！多巴胺配色叠叠乐太爽了！',
    '双倍三倍快乐！剥开居然换颜色了✨',
    '这音阶一路往上飙，解压到发抖！',
    '别停别停！里面还有脆壳接着按！！',
    '每一层材质都不一样，神仙设计！',
    '连环咔嚓暴击！这颗盲盒血赚不亏！',
    '套娃式脆皮，耳朵享受VIP待遇🎧',
  ],
  snow_crunch: [
    '踩雪声！！这沙沙嘎吱声我能听一宿❄️',
    '把脆皮渣全揉进流心里，太解压了！！',
    '咯吱咯吱像踩在北海道初雪上一样~',
    '揉捏踩雪ASMR上线！失眠星人有救了🎧',
    '黏糯果冻裹满脆糖渣，视觉舒适区拉满！',
    '这声踩雪细腻又酥脆，手别停啊主播！',
    '满桌碎渣混着揉，强迫症大满足✨',
    '沙沙沙咔咔咔，大脑已经开始分泌多巴胺了！',
  ],
  fever_start: [
    '⚡多巴胺狂欢时刻！！全屏糖豆划爆它！！',
    'FEVER TIME！！手速拉满一划一片咔嚓！',
    '天降脆皮糖雨！划屏幕连爆太爽了🌈',
    '音阶连击冲冲冲！把快乐条直接拉爆！',
    '狂欢模式开启！满屏彩虹糖脆到停不下来！',
    '划划划！这清脆连爆声简直像在放烟花🎆',
  ],
  fever_end: [
    '这波狂欢爽翻了！！满桌彩虹糖渣太壮观！',
    '手速满分！刚才那串连击音阶超好听✨',
    '呼——爽到冒泡泡，准备开启下一盒盲盒！',
    '多巴胺爆表！快拿刮板把桌面清干净继续！',
    '刚才那十秒钟简直是解压天堂🎉',
    '再来亿次！我已经彻底上头了！',
  ],
  squeegee: [
    '硅胶刮板一推到底！！强迫症原地升天✨',
    '滋溜——满桌脆皮和果酱瞬间清零！',
    '推刮板这一下比捏爆还治愈是怎么回事！',
    '丝滑收场！大理石桌垫又亮晶晶啦🧼',
    '强迫症最爱环节：丝滑一刮全带走！',
    '干干净净迎接下一颗神仙脆皮盲盒~',
  ],
  stamp_hang: [
    '盖章【夯爆了】！！年度脆皮封神之作🔥',
    '实至名归夯爆了！闭眼冲一万个！',
    '盖下夯字那一刻，全直播间起立鼓掌👏',
    '夯爆了夯爆了！这颜值这脆声没对手！',
    '直接列入传家宝图鉴，夯中之夯！',
    '今天这一发夯爆章盖得太痛快了🔥',
  ],
  stamp_top: [
    '盖章【顶级】👑 脆皮界优等生实锤！',
    '声色俱佳，顶级评级稳稳拿下✨',
    '顶级手感！这颗我愿称之为白月光！',
    '印章一落，顶级甜品认证达成👑',
    '脆度、流心、颜值全在线，必须顶级！',
    '顶级！请求主播明天继续返场这款！',
  ],
  stamp_elite: [
    '盖章【人上人】✨ 甜品柜常驻选手！',
    '人上人稳了！精致好看又耐捏~',
    '属于越看越顺眼的耐看型脆皮选手！',
    '人上人认证！下午茶解压小能手☕',
    '有颜有脆感，稳居人上人梯队！',
    '盖章成功，收进今日高颜值图鉴✨',
  ],
  stamp_npc: [
    '哈哈哈盖章【NPC】🫧 抽象但莫名上头！',
    '虽然给了NPC，但我居然还想再捏一个？',
    '笑死，NPC也有自己独特的乐子灵魂！',
    '好家伙一章定性NPC，礼貌但真诚😂',
    'NPC选手含泪退场，下一位请上台！',
    '嘴上给NPC，手上揉得比谁都欢哈哈！',
  ],
  diy_smash: [
    '主播亲手蘸蜡DIY的作品登场！太绝了吧🎨',
    '定制配色高颜值拉满，亲手捏爆自己的作品！',
    'DIY工坊出品必属精品，这撞色我直接抄作业！',
    '自己叠的脆壳自己按爆，双倍成就感✨',
    '神仙配方诞生！弹幕都在求同款教程！',
    '这DIY配色放甜品店绝对卖爆🔥',
  ],
  ducklings: [
    '哈哈哈哈奶黄包炸出一窝出逃小鸭子！！🦆',
    '快戳小鸭子！点一下还会委屈地“嘎”一声！',
    '救命怎么全桌都在跑嘎嘎鸭，可爱到犯规！',
    '这就是传说中的奶黄鸭大逃亡吗哈哈哈哈！',
    '满桌小黄鸭乱窜，主播快抓它们回来🦆',
    '嘎！嘎！嘎！被这群奶黄鸭萌化了💛',
  ],
  matryoshka: [
    '五层套娃连爆！！材质一路切换太离谱了！！',
    '蜡→糖→冰→巧→金糖！一口气听完五种ASMR🎧',
    '俄罗斯套娃脆皮，按爆一层又来一层爽翻天！',
    '这音阶越破越高，像在演奏多巴胺钢琴曲🎹',
    '五倍快乐五倍脆渣！抽到套娃直接赢麻了！',
    '终于开到最里面的彩虹芯了，仪式感满分✨',
  ],
  runaway_bear: [
    '救命！！蜂蜜小熊长出两条小短腿逃跑了！！🐻',
    '哈哈哈哈它跑得好努力，快追上去按住它！',
    '小熊：别捏我我还是个宝宝！！（拔腿狂奔）',
    '年度求生欲最强脆皮！满桌溜达太好笑了！',
    '抓到啦！！按住那只逃跑小熊直接捏爆🍯',
    '小短腿倒腾出火星子了，可爱到舍不得捏哈哈！',
  ],
  helium_bubbles: [
    '反重力氦气泡泡全飘上天啦！！快戳爆它们🫧',
    '啵！啵！啵！连戳彩虹泡泡好解压！！',
    '七彩肥皂泡飘满直播间，少女心大爆发💖',
    '手速跟上！别让氦气泡泡飞出屏幕外啦！',
    '每一颗泡泡戳破都叮咚脆响，强迫症狂喜！',
    '芭比粉泡泡糖炸成梦幻泡泡海，太浪漫了✨',
  ],
  black_hole: [
    '卧槽黑洞慕斯把全桌脆皮碎渣全吸进去了！！🌌',
    '引力漩涡启动！！下一秒要超新星爆发了！！',
    '宇宙级甜品特效！吸完碎屑直接炸成彩虹星雨🌈',
    '自带吸尘器功能的脆皮慕斯，我愿称你为神！',
    '先吞噬再爆裂，这视觉冲击力太炸裂了✨',
    'SSR排面拉满！整个工作台都在发光！！',
  ],
  gold_slips: [
    '哈哈哈哈把老板的24K黄金大饼直接捏爆！！🪙',
    '满屏“明年涨薪”“早点下班”糖签，打工人狂喜！',
    '暴富金币哗啦啦掉一桌，接住所有好运💰',
    '老板画的大饼终于变成真金箔脆皮啦！',
    '这一按直接把全年KPI按碎，爽得飞起🔥',
    '接“早点下班”金签！打工人今日份快乐达成！',
  ],
  alarm_clock: [
    '叮铃铃铃——一巴掌拍碎周一早八闹钟！！⏰',
    '太解压了！！终于把早八永久静音啦！！',
    '双铃震得我血压刚上来，啪一下世界清净了✨',
    '周一退退退！爆出满屏周末回笼觉彩带🎉',
    '这一按替全国早八人出了口恶气哈哈哈哈！',
    '马卡龙闹钟粉身碎骨，今天全员自然醒💤',
  ],
  fake_screen_crack: [
    '卧槽吓我一跳！！我真以为手机屏幕裂了！！📱',
    '哈哈哈哈祖传诺基亚糖砖居然搞假裂屏恶作剧！',
    '心脏停跳半秒！结果第二下爆成霓虹棱镜宝石💎',
    '好家伙防弹神机还有二阶段反转，节目效果炸裂！',
    '差点以为屏幕碎了，主播你赔我小心脏哈哈！',
    '假裂屏秒变彩虹棱镜碎钻，隐藏款太会整活了✨',
  ],
  galaxy_nebula: [
    '银河星云在桌面上流动起来了！！美哭了🌌',
    'SSR极光水晶球！每一颗碎糖都在发星光✨',
    '这是可以捏的微型宇宙吧，颜值封神了！！',
    '蓝紫玫瑰星云炸裂，截图当壁纸的程度！',
    '星光粒子闪得我睁不开眼，太梦幻了💫',
    '抽中银河糖球今天运势一定爆棚！！',
  ],
  sakura_bloom: [
    '漫天樱吹雪！！粉白花瓣雨飘满整个桌垫🌸',
    '这也太温柔太唯美了吧！春日限定直接封神！',
    '五瓣琉璃樱花酥炸成花海，彻底被治愈了💗',
    '每一片落樱都像日剧名场面，舍不得刮走！',
    '酥皮清脆+樱花花瓣雨，颜值天花板实锤🌸',
    '春天从指尖绽放！美到失语✨',
  ],
};

const MATERIAL_TRIGGER_MAP: Record<ShellMaterial, BaseDanmakuTrigger> = {
  wax: 'crack_wax',
  sugar: 'crack_sugar',
  ice: 'crack_ice',
  pastry: 'crack_pastry',
  chocolate: 'crack_chocolate',
  ceramic: 'crack_ceramic',
};

const STAMP_TRIGGER_MAP: Record<RatingGrade, BaseDanmakuTrigger> = {
  hang: 'stamp_hang',
  top: 'stamp_top',
  elite: 'stamp_elite',
  npc: 'stamp_npc',
};

function normalizeTrigger(input: DanmakuTriggerInput): DanmakuTrigger {
  if (input.startsWith('twist_')) {
    const stripped = input.slice('twist_'.length) as TwistDanmakuTrigger;
    if (stripped in DANMAKU_POOLS) {
      return stripped;
    }
  }
  return input as DanmakuTrigger;
}

export interface DanmakuEmitOptions {
  accent?: boolean;
  color?: string;
  now?: number;
  customText?: string;
  rng?: () => number;
}

/**
 * Manages live-stream ASMR danmaku selection with a sliding deduplication window
 * (default 16 recent messages) so chat always stays fresh and lively.
 */
export class DanmakuDirector {
  private readonly historyLimit: number;
  private readonly recentTexts: string[] = [];
  private nextId = 1;
  private colorIndex = 0;

  constructor(historyLimit = 16) {
    this.historyLimit = Math.max(1, Math.floor(historyLimit));
  }

  pickText(
    trigger: DanmakuTriggerInput,
    rng: () => number = Math.random
  ): string {
    const normalized = normalizeTrigger(trigger);
    const pool = DANMAKU_POOLS[normalized] ?? DANMAKU_POOLS.welcome;

    const recentSet = new Set(this.recentTexts);
    const fresh = pool.filter((line) => !recentSet.has(line));

    let chosen: string;
    if (fresh.length > 0) {
      chosen = fresh[Math.floor(rng() * fresh.length) % fresh.length];
    } else if (pool.length > 1) {
      // Every line in this pool appeared in the recent window; pick least-recently-used
      // while guaranteeing no immediate back-to-back repeat.
      const lastEmitted = this.recentTexts[this.recentTexts.length - 1];
      const ranked = [...pool]
        .filter((line) => line !== lastEmitted)
        .sort(
          (a, b) =>
            this.recentTexts.lastIndexOf(a) - this.recentTexts.lastIndexOf(b)
        );
      const topHalfCount = Math.max(1, Math.ceil(ranked.length / 2));
      chosen = ranked[Math.floor(rng() * topHalfCount) % topHalfCount];
    } else {
      chosen = pool[0];
    }

    this.record(chosen);
    return chosen;
  }

  emit(
    trigger: DanmakuTriggerInput,
    options: DanmakuEmitOptions = {}
  ): DanmakuItem {
    const normalized = normalizeTrigger(trigger);
    const rng = options.rng ?? Math.random;
    const text = options.customText?.trim()
      ? (this.record(options.customText.trim()), options.customText.trim())
      : this.pickText(normalized, rng);

    const color =
      options.color ??
      DANMAKU_PALETTE[this.colorIndex++ % DANMAKU_PALETTE.length];
    const accent =
      options.accent !== undefined
        ? options.accent
        : ACCENT_TRIGGERS.has(normalized);

    return {
      id: this.nextId++,
      text,
      color,
      accent,
      createdAt: options.now ?? Date.now(),
    };
  }

  emitBurst(
    trigger: DanmakuTriggerInput,
    count: number,
    options: Omit<DanmakuEmitOptions, 'customText'> = {}
  ): DanmakuItem[] {
    const safeCount = Math.max(0, Math.floor(count));
    const items: DanmakuItem[] = [];
    for (let i = 0; i < safeCount; i++) {
      items.push(this.emit(trigger, options));
    }
    return items;
  }

  emitForMaterial(
    material: ShellMaterial,
    options: DanmakuEmitOptions = {}
  ): DanmakuItem {
    return this.emit(MATERIAL_TRIGGER_MAP[material], options);
  }

  emitForStamp(
    grade: RatingGrade,
    options: DanmakuEmitOptions = {}
  ): DanmakuItem {
    return this.emit(STAMP_TRIGGER_MAP[grade], options);
  }

  emitForTwist(
    twist: TwistMechanic,
    options: DanmakuEmitOptions = {}
  ): DanmakuItem | null {
    if (twist === 'none') {
      return null;
    }
    return this.emit(twist, { accent: true, ...options });
  }

  getRecentHistory(): readonly string[] {
    return this.recentTexts;
  }

  reset(): void {
    this.recentTexts.length = 0;
    this.nextId = 1;
    this.colorIndex = 0;
  }

  private record(text: string): void {
    this.recentTexts.push(text);
    while (this.recentTexts.length > this.historyLimit) {
      this.recentTexts.shift();
    }
  }
}

export const danmakuDirector = new DanmakuDirector(16);
