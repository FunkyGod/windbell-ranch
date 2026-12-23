/**
 * 数值平衡基线（M0）——严格对齐 docs/DESIGN_SYSTEMS.md（[SYS]）
 * 所有模拟层使用的可调数值集中在此。
 */
import type { CareAction, ConditionId } from '../sim/types';

export const DEFAULT_SEED = 20250601;
export const SAVE_VERSION = 1;
export const STARTING_MONEY = 1200;
export const STARTING_DAY = 1;
export const STARTING_HOUR = 8;

/** 初始马厩容量（3 匹），每级扩建 +2 */
export const BASE_STABLE_CAPACITY = 3;
export const STABLE_CAPACITY_PER_LEVEL = 2;

/** 幼驹出生后经过多少天成年（sex 由 foal 变为 biologicalSex，+2/+2/+2、心情 +4） */
export const FOAL_MATURE_DAYS = 14;

export const BREEDING_FEE = 90;
/** 母马产驹后的休养天数 */
export const BREEDING_COOLDOWN_DAYS = 10;

/** 每天可训练次数（教练员工 +1） */
export const BASE_TRAINING_SESSIONS_PER_DAY = 2;
/** 性格自然上限（母 1 + 父 1 + 变异 1） */
export const MAX_TRAIT_COUNT = 3;

export const JOURNAL_LIMIT = 60;
export const COMPETITION_LOG_LIMIT = 80;

/** 照料动作数值 */
export interface CareConfigEntry {
  cost: number;
  mood: number;
  health?: number;
  cleanliness?: number;
  hoof?: number;
  maxPerDay?: number;
}

export const CARE_CONFIG: Record<CareAction, CareConfigEntry> = {
  feed: { cost: 5, mood: 10, health: 4, maxPerDay: 2 },
  groom: { cost: 0, cleanliness: 32, mood: 6 },
  hoof: { cost: 0, hoof: 38, mood: 3 },
  medical: { cost: 0, health: 6, mood: 4 },
};

/** 医疗相关调整 */
export const MEDICAL_CONFIG = {
  /** 兽医员工：治疗费 ×0.6 */
  vetStaffCostMult: 0.6,
  /** 医疗箱升级：治疗费 ×0.7，额外恢复健康 +4 */
  vetKitCostMult: 0.7,
  vetKitHealthBonus: 4,
  vetStaffHealthBonus: 2,
  /** 兽医员工每日自动治疗概率 */
  vetDailyCureChance: 0.45,
  vetDailyHealthBonus: 1,
};

/** 每小时属性衰减（§1.4） */
export const DECAY_PER_HOUR = {
  cleanliness: 0.45,
  hoof: 0.3,
  mood: 0.28,
  /** 洁净度 < 25 时心情额外衰减 */
  dirtyMoodExtra: 0.15,
  dirtyMoodThreshold: 25,
  /** 每个伤病每小时造成的健康损失 */
  conditionHealth: 0.35,
  /** 洁净度或蹄部 < 20 时每小时额外健康损失 */
  dirtyHealth: 0.15,
  dirtyHealthThreshold: 20,
  /** 心情 < 15 时每小时额外健康损失 */
  lowMoodThreshold: 15,
  lowMoodHealth: 0.1,
  /** 健康恢复条件 */
  recoveryHealth: 0.1,
  recoveryCleanliness: 30,
  recoveryHoof: 25,
  recoveryMood: 30,
};

/** 日常维护成本（§6.9） */
export const ECONOMY_CONFIG = {
  baseStableUpkeep: 12,
  upkeepPerHorse: 6,
  upkeepPerStableExpansion: 3,
  /** 饲料仓：马厩基础 + 草料 -20% */
  feedStoreDiscount: 0.2,
};

/** 每日自然发病概率（§1.5 步骤 5） */
export const DAILY_CONDITION_CONFIG = {
  /** 蹄部低于该值时会有蹄脓肿风险：p += (threshold - hoof) / 100 */
  abscessHoofThreshold: 28,
  /** 洁净度低于该值时增加蹄脓肿风险 */
  abscessDirtyThreshold: 25,
  abscessDirtyExtra: 0.03,
  /** 洁净度低于该值时可能因脏垫料引发鞍伤 */
  dirtySaddleThreshold: 20,
  dirtySaddleChance: 0.05,
  /** 马工员工降低发病概率系数 */
  stablehandRiskMult: 0.7,
};

/** 训练相关系数（§3.3 / §3.4 / §5.4） */
export const TRAINING_CONFIG = {
  moodBase: 0.65,
  moodWeight: 0.35,
  healthBase: 0.6,
  healthWeight: 0.4,
  lowCleanlinessThreshold: 30,
  lowCleanlinessMult: 0.8,
  /** 边际递减：dim = clamp((pot-cur) / max(1, 0.5*pot), dimFloor, 1) */
  dimHalfPoint: 0.5,
  dimFloor: 0.1,
  /** 训练场每级增益 +12% */
  ringBonusPerLevel: 0.12,
  /** 教练员工训练增益 ×1.2 */
  trainerGainMult: 1.2,
  /** 教练员工降低伤病风险 ×0.8 */
  trainerRiskMult: 0.8,
  /** 鞍具室降低训练伤病风险 ×0.6 */
  tackRoomTrainRiskMult: 0.6,
  /** 洁净度低于 40 时鞍伤风险 ×1.6 */
  lowCleanlinessRiskThreshold: 40,
  lowCleanlinessRiskMult: 1.6,
  /** 蹄部低于 30 时鞍伤风险 ×1.1 */
  lowHoofRiskThreshold: 30,
  lowHoofRiskMult: 1.1,
  /** 当日第 n 次训练的伤病风险：1 + 0.6 * (n - 1) */
  repeatSessionRiskStep: 0.6,
  /** 勇气训练次伤病（擦伤）：训练后 mood < 40 时 ×1.4 */
  altLowMoodThreshold: 40,
  altLowMoodMult: 1.4,
};

/** 员工每日自动照料（马工，§1.5 步骤 2） */
export const STABLEHAND_CONFIG = {
  cleanliness: 14,
  hoof: 12,
  mood: 5,
  health: 2,
};

/** 比赛相关系数（§4.3 / §4.5） */
export const COMPETITION_CONFIG = {
  wellnessHealthWeight: 0.6,
  wellnessMoodWeight: 0.4,
  formBase: 0.8,
  formRange: 0.2,
  /** 随机浮动 ±4 */
  randomSwing: 4,
  /** 教练员工比赛加成 +2 */
  trainerScoreBonus: 2,
  /** 鞍具室降低比赛擦伤 ×0.75 */
  tackRoomScrapeMult: 0.75,
  /** 兽医员工降低比赛擦伤 ×0.7 */
  vetScrapeMult: 0.7,
  /** 比赛后的属性变化 */
  moodWin: 12,
  moodPodium: 6,
  moodOther: -6,
  cleanlinessCost: 8,
  hoofCost: 4,
  healthCost: 2,
  scrapeBase: {
    showjumping: 0.08,
    crosscountry: 0.18,
  } as Record<string, number>,
};

/** 遗传参数（§5.2 - §5.5） */
export const GENETICS_CONFIG = {
  /** 性格遗传：每个亲本 65% 传 1 个；12% 新变异；最多 3 个 */
  traitInheritChance: 0.65,
  newTraitChance: 0.12,
  /** 潜力：向 72 回归 15%，噪声 ±8（三角分布），范围 50..100 */
  potentialBase: 72,
  potentialRegression: 0.85,
  potentialNoise: 8,
  potentialMin: 50,
  potentialMax: 100,
  /** 半同胞惩罚：三项潜力各 -4（下限 50） */
  halfSiblingPotentialPenalty: 4,
  /** 出生三维：clamp(round(5 + 0.04*(母+父当前) + rng*2), 0, 20) */
  birthStatBase: 5,
  birthStatParentFactor: 0.04,
  birthStatRandom: 2,
  birthStatMax: 20,
  /** 出生其他属性（固定） */
  foalHealth: 88,
  foalCleanliness: 85,
  foalHoof: 82,
  foalMood: 74,
};

/** 卖马估值（§6.7） */
export const SALE_CONFIG = {
  base: 120,
  perStatPoint: 2.2,
  perPotentialPoint: 0.6,
  conditionPenalty: 40,
  healthFloor: 0.7,
  healthWeight: 0.3,
  foalFactor: 0.55,
  oldAgeDays: 2400,
  oldAgeFactor: 0.8,
  minValue: 40,
};

/** 伤病治疗优先级（高到低） */
export const MEDICAL_PRIORITY: ConditionId[] = ['hoof_abscess', 'saddle_sore', 'scrape'];

/** 训练活动顺序 */
export const TRAINING_ACTIVITY_ORDER = ['strength', 'courage', 'stamina'] as const;

/** 属性中文名 */
export const STAT_LABELS = {
  health: '健康',
  cleanliness: '洁净',
  hoof: '蹄部',
  mood: '心情',
  muscle: '力量',
  courage: '勇气',
  stamina: '耐力',
} as const;
