/**
 * 《风铃马场 Windbell Ranch》模拟层类型定义（M0）
 *
 * 所有公共类型均从 src/sim/index.ts 重新导出。
 * 模拟层为纯 TypeScript：不依赖 DOM、不引第三方库、不使用 Math.random / Date.now，
 * 所有随机均来自 GameState.rngState，保证同种子 + 同操作序列得到完全一致的结果。
 *
 * 规则与数值以 docs/DESIGN_SYSTEMS.md（[SYS]）为准；[SYS] 未覆盖的展示文案参考 DESIGN_CONTENT。
 */

/** 对外展示的性别：幼驹统一为 'foal'，成年后变为 biologicalSex */
export type Sex = 'mare' | 'stallion' | 'foal';

/** 生理性别（幼驹成年后成为 mare / stallion） */
export type BiologicalSex = 'mare' | 'stallion';

/** 照料动作 */
export type CareAction = 'feed' | 'groom' | 'hoof' | 'medical';

/** 伤病 / 异常状态 */
export type ConditionId = 'saddle_sore' | 'hoof_abscess' | 'scrape';

/** 训练活动 id */
export type TrainingActivityId = 'strength' | 'courage' | 'stamina';

/** 可通过训练提升的三项能力 */
export type TrainingStat = 'muscle' | 'courage' | 'stamina';

/** 性格特质 */
export type TraitId = 'gentle' | 'spirited' | 'brave' | 'steady' | 'curious' | 'hardy';

/** 毛色（由 E / A / Cr 三个基因座共同决定，共 8 种） */
export type CoatId =
  | 'chestnut'
  | 'bay'
  | 'black'
  | 'palomino'
  | 'buckskin'
  | 'cremello'
  | 'perlino'
  | 'smoky_black';

/** 白斑 */
export type MarkingId = 'star' | 'blaze' | 'socks' | 'stockings';

/** 马匹基础属性（全部 0..100，保留 1 位小数） */
export interface HorseStats {
  /** 健康 */
  health: number;
  /** 洁净度（刷毛） */
  cleanliness: number;
  /** 蹄部状态（清蹄 / 预防蹄脓肿） */
  hoof: number;
  /** 心情 */
  mood: number;
  /** 力量（strength 训练提升） */
  muscle: number;
  /** 勇气（courage 训练提升） */
  courage: number;
  /** 耐力（stamina 训练提升） */
  stamina: number;
}

/** 三项能力的潜力上限（50..100 整数） */
export interface HorsePotential {
  muscle: number;
  courage: number;
  stamina: number;
}

/**
 * 基因型（均为规范写法：显性在前）。
 * - e:   EE / Ee / ee        黑色素（E_ 允许黑/骝，ee 为栗色底）
 * - a:   AA / Aa / aa        刺鼠基因（E_ A_ 为骝色，E_ aa 为黑色）
 * - cr:  CrCr / Crcr / crcr  奶油稀释（不完全显性）
 * - face: FF / Ff / ff       面部白斑（FF=流星 blaze，Ff=星斑 star）
 * - legs: LL / Ll / ll       腿部白斑（LL=长白袜 stockings，Ll=白袜 socks）
 */
export interface Genotype {
  e: 'EE' | 'Ee' | 'ee';
  a: 'AA' | 'Aa' | 'aa';
  cr: 'CrCr' | 'Crcr' | 'crcr';
  face: 'FF' | 'Ff' | 'ff';
  legs: 'LL' | 'Ll' | 'll';
}

/** 血统（初始马与市场马没有记录的父母，字段为 null） */
export interface Pedigree {
  sireId: string | null;
  damId: string | null;
  sireName: string | null;
  damName: string | null;
}

/** 单匹马 */
export interface Horse {
  id: string;
  name: string;
  /** 对外性别：幼驹为 'foal' */
  sex: Sex;
  /** 生理性别：幼驹成年后 sex 会变为该值 */
  biologicalSex: BiologicalSex;
  ageDays: number;
  coat: CoatId;
  markings: MarkingId[];
  /** 隐藏基因型，用于繁育遗传 */
  genotype: Genotype;
  stats: HorseStats;
  /** 训练潜力上限（50..100） */
  potential: HorsePotential;
  conditions: ConditionId[];
  pedigree: Pedigree;
  traits: TraitId[];
  /** 世代：初始马为 1，子代为父母较大世代 + 1 */
  generation: number;
  /** 出生日（初始马 / 市场马为 0） */
  bornOnDay: number;
  /** 母马产驹后的休养截止日（state.day 小于该值时不可再次繁育） */
  breedingCooldownUntilDay: number;
  /** 最近一次参赛的 day（同一天不可重复参赛） */
  lastCompetedDay: number;
  /** 今日已训练次数（每日重置） */
  trainedToday: number;
  /** 今日各照料动作已执行次数（每日重置） */
  careToday: Record<CareAction, number>;
}

/** 员工角色 */
export type StaffRole = 'stablehand' | 'trainer' | 'vet';

/** 员工定义（数据层） */
export interface StaffDef {
  id: string;
  name: string;
  role: StaffRole;
  roleName: string;
  description: string;
  /** 雇佣时一次性支付的费用 */
  hireFee: number;
  /** 每日工资（计入每日维护成本） */
  wagePerDay: number;
  /** 效果说明（用于 UI 展示） */
  effects: string[];
}

/** 已雇佣的员工（存档内） */
export interface Staff {
  id: string;
  name: string;
  role: StaffRole;
  roleName: string;
  wagePerDay: number;
  hiredOnDay: number;
}

/** 升级项定义（数据层） */
export interface UpgradeDef {
  id: string;
  name: string;
  description: string;
  maxLevel: number;
  /** costs[i] 为从 i 级升到 i+1 级的价格 */
  costs: number[];
  effects: string[];
}

/** 训练活动定义（数据层） */
export interface TrainingActivityDef {
  id: TrainingActivityId;
  name: string;
  stat: TrainingStat;
  statName: string;
  description: string;
  /** 基础单次增益（受边际递减 / 心情 / 健康 / 洁净 / 升级 / 员工 / 性格影响） */
  baseGain: number;
  /** 单次训练费用 */
  cost: number;
  moodCost: number;
  cleanlinessCost: number;
  hoofCost: number;
  healthCost: number;
  /** 主要触发的伤病 */
  condition: ConditionId;
  conditionBaseChance: number;
  /** 次要伤病（如勇气训练的擦伤） */
  altCondition?: ConditionId;
  altConditionBaseChance?: number;
}

export type Discipline = 'showjumping' | 'crosscountry';

/** 赛事定义（数据层） */
export interface CompetitionEvent {
  id: string;
  name: string;
  discipline: Discipline;
  /** 级别 1=入门 2=进阶 3=高级 */
  level: number;
  description: string;
  entryFee: number;
  /** 第 1/2/3 名奖金 */
  prizes: [number, number, number];
  rivalCount: number;
  rivalBase: number;
  rivalSpread: number;
  /** 三项能力在成绩中的权重（和为 1） */
  weights: Record<TrainingStat, number>;
  minStats: Partial<Record<TrainingStat, number>>;
  minAgeDays: number;
  /** 越野赛关联的路线发现 id */
  routeId?: string;
}

/** 伤病定义（数据层） */
export interface ConditionDef {
  id: ConditionId;
  name: string;
  description: string;
  /** 基础治疗费 */
  treatmentCost: number;
  /** 严重度 1..3（治疗优先级与展示用） */
  severity: number;
}

export interface ActionResult {
  ok: boolean;
  /** 机器可读的错误码：not_found / insufficient_funds / ... */
  error?: string;
  /** 面向玩家的中文提示 */
  message: string;
  horseId?: string;
  horseName?: string;
  /** 金钱变化（正数为收入，负数为支出） */
  moneyDelta?: number;
  /** 实际生效的属性变化（仅包含非零项） */
  statDeltas?: Partial<HorseStats>;
  conditionsAdded?: ConditionId[];
  conditionsRemoved?: ConditionId[];
  /** 繁育 / 购买产生的新马 */
  newHorse?: Horse;
  upgradeId?: string;
  upgradeLevel?: number;
  staffId?: string;
}

export interface RivalResult {
  name: string;
  score: number;
}

export interface CompetitionBreakdown {
  statScore: number;
  wellness: number;
  formMultiplier: number;
  traitBonus: number;
  staffBonus: number;
  randomDelta: number;
}

export interface CompetitionResult {
  ok: boolean;
  error?: string;
  message: string;
  eventId: string;
  eventName: string;
  discipline?: Discipline;
  horseId: string;
  horseName?: string;
  /** 本次成绩（保留 1 位小数） */
  score: number;
  /** 名次（1 起，未参赛为 0） */
  placement: number;
  totalEntrants: number;
  prize: number;
  /** 实际扣缴的报名费（零资金保底时可能小于标价） */
  entryFee: number;
  /** prize - entryFee（未参赛为 0） */
  net: number;
  /** 同场对手及成绩（按成绩降序） */
  rivals: RivalResult[];
  breakdown?: CompetitionBreakdown;
  statDeltas?: Partial<HorseStats>;
  /** 比赛导致的伤病（如擦伤） */
  addedCondition?: ConditionId;
  /** 金钱实际变化（prize - entryFee） */
  moneyDelta: number;
}

export interface BreedingPreview {
  /** 是否满足繁育条件（等同 canBreed） */
  ok: boolean;
  canBreed: boolean;
  /** 不满足条件的原因（中文） */
  blockers: string[];
  message: string;
  damId: string;
  sireId: string;
  damName: string;
  sireName: string;
  damCoat: CoatId;
  sireCoat: CoatId;
  /** 配种费（当前固定值） */
  fee: number;
  /** 是否已建造繁育实验室（解锁详细遗传概率） */
  detailed: boolean;
  /** 可能出现的毛色（总是返回，按概率降序） */
  possibleCoats: CoatId[];
  /** 可能出现的白斑（总是返回） */
  possibleMarkings: MarkingId[];
  /** 可能继承 / 出现的性格（总是返回） */
  possibleTraits: TraitId[];
  /** 以下详细字段仅 detailed=true 时有内容 */
  coatProbabilities: { coat: CoatId; probability: number }[];
  markingProbabilities: { marking: MarkingId; probability: number }[];
  traitProbabilities: { trait: TraitId; probability: number }[];
  potentialRange: { muscle: [number, number]; courage: [number, number]; stamina: [number, number] } | null;
  expectedStats: { muscle: number; courage: number; stamina: number } | null;
  sampleOutcomes: { coat: CoatId; markings: MarkingId[]; probability: number }[];
}

/** 存档中的日志条目 */
export type JournalKind =
  | 'care'
  | 'train'
  | 'competition'
  | 'breeding'
  | 'economy'
  | 'health'
  | 'system';

export interface JournalEntry {
  day: number;
  hour: number;
  text: string;
  kind: JournalKind;
}

export interface CompetitionRecord {
  day: number;
  eventId: string;
  eventName: string;
  horseId: string;
  horseName: string;
  placement: number;
  score: number;
  prize: number;
}

export interface GameTotals {
  /** 累计收入（奖金、卖马） */
  earned: number;
  /** 累计支出（维护、训练、医疗、配种、升级、雇佣、买马、报名费） */
  spent: number;
  competitions: number;
  wins: number;
  foals: number;
}

export interface MarketState {
  /** 已购买的市场报价 id */
  purchased: string[];
}

/** 完整游戏状态（可 JSON 序列化，无循环引用） */
export interface GameState {
  /** 存档结构版本 */
  version: number;
  /** 开局种子（只读参考，实际 RNG 状态在 rngState） */
  seed: number;
  /** 当前随机数状态（由 nextRandom 推进） */
  rngState: number;
  /** 天数（从 1 开始） */
  day: number;
  /** 小时（0..23，开局为 8） */
  hour: number;
  /** 金钱（非负整数） */
  money: number;
  horses: Horse[];
  staff: Staff[];
  /** 已购升级等级：upgradeId -> level（未购买视为 0） */
  upgrades: Record<string, number>;
  market: MarketState;
  competitionLog: CompetitionRecord[];
  /** 最近事件日志（最多保留 60 条） */
  journal: JournalEntry[];
  totals: GameTotals;
  /** 下一匹新马的 id 序号（生成 h{n}） */
  nextHorseId: number;
}

/** 市场报价（数据层） */
export interface MarketHorseOffer {
  id: string;
  /** 马匹模板（购买时会克隆并分配新的 id） */
  horse: Horse;
  price: number;
  blurb: string;
}

/** 市场报价格式化视图（供 UI 使用） */
export interface MarketOfferView {
  id: string;
  horse: Horse;
  price: number;
  blurb: string;
  purchased: boolean;
  affordable: boolean;
  capacityOk: boolean;
  canBuy: boolean;
}

/** 每日维护成本明细 */
export interface UpkeepBreakdown {
  /** 马厩基础维护（12 + 3 × 扩建等级） */
  stable: number;
  /** 马匹日常草料消耗（6 × 马匹数） */
  horses: number;
  /** 员工日工资 */
  staff: number;
  /** 饲料仓折扣金额（正数） */
  discount: number;
  /** 最终扣款（整数） */
  total: number;
}

/** 毛色展示定义（数据层） */
export interface CoatPalette {
  body: string;
  shade: string;
  mane: string;
  tail: string;
  muzzle: string;
  hoof: string;
  highlight: string;
}

export interface CoatDef {
  id: CoatId;
  name: string;
  /** 稀有度 0..4，影响卖马估值 */
  rarity: number;
  /** 卖马估值加成（金币） */
  valueBonus: number;
  palette: CoatPalette;
  description: string;
}

export interface MarkingDef {
  id: MarkingId;
  name: string;
  description: string;
  placement: 'face' | 'legs';
}

/** 性格效果 */
export interface TraitEffects {
  trainMult?: number;
  statTrainMult?: { muscle?: number; courage?: number; stamina?: number };
  conditionRiskMult?: number;
  moodDecayMult?: number;
  healthDecayMult?: number;
  showJumpBonus?: number;
  crossCountryBonus?: number;
}

export interface TraitDef {
  id: TraitId;
  name: string;
  description: string;
  effects: TraitEffects;
}

/** 图书馆条目（数据层） */
export interface LibraryEntry {
  id: string;
  title: string;
  category: 'care' | 'training' | 'competition' | 'breeding' | 'story';
  icon: string;
  summary: string;
  paragraphs: string[];
  unlockDay?: number;
  unlockUpgrade?: string;
}

/** 路线发现（数据层，越野赛相关） */
export interface RouteDiscovery {
  id: string;
  name: string;
  eventId: string;
  terrain: string;
  description: string;
  lore: string;
  unlockDay: number;
}
