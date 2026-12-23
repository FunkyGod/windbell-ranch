/**
 * 《风铃马场 Windbell Ranch》模拟层统一入口
 * 前端（src/render、src/ui、src/main.ts）只应通过本文件调用模拟层与读取数据。
 */

// 类型
export * from './types';

// 内容数据（毛色 / 白斑 / 性格 / 名字 / 训练 / 赛事 / 升级 / 员工 / 市场 / 图书馆 / 路线 / 平衡常量）
export * from '../data';

// 状态与时间
export { createNewGame } from './create';
export { tickHour, advanceDay, applyHourlyDecay, runDailyTick, removeHighestPriorityCondition } from './time';

// 照料
export { careAction, getMedicalCost } from './care';

// 训练
export { trainHorse } from './train';

// 比赛
export { enterCompetition } from './competition';

// 繁育
export { previewBreeding, breedHorses } from './breeding';

// 经营
export { buyUpgrade, hireStaff, buyHorse, sellHorse } from './economy';

// 查询与派生数据
export {
  getUpgradeLevel,
  getUpgradeCost,
  getStableCapacity,
  getTrainingSessionsMax,
  getHorseSaleValue,
  getUpkeepBreakdown,
  getDailyUpkeep,
  getMarketOffers,
  getDiscoveredRoutes,
  getUnlockedLibraryEntries,
} from './selectors';

// 存档
export { serialize, deserialize, validateState, SaveError } from './save';
export type { SaveEnvelope, SaveErrorCode } from './save';

// 工具与遗传（供测试 / 高级 UI 使用）
export { getHorse, isAdult, clamp, round1, applyStatChanges } from './helpers';
export { nextRandom, mulberry32, hashString } from './rng';
export {
  coatFromGenotype,
  markingsFromGenotype,
  computeCoatDistribution,
  computeMarkingsDistribution,
  computeMarkingPresence,
  computeTraitDistribution,
  computeTraitPresence,
  locusDistribution,
  rollOffspringGenotype,
  rollInheritedTraits,
  rollPotential,
  rollBirthStat,
  expectedBirthStat,
  potentialRangeFor,
  adjustRangeForHalfSibling,
  sortTraits,
} from './genetics';
