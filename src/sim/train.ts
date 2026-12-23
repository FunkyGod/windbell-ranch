import type { ActionResult, ConditionId, GameState, HorseStats, TrainingActivityId } from './types';
import { TRAINING_ACTIVITIES } from '../data/training';
import { CONDITION_DEFS } from '../data/conditions';
import { TRAINING_CONFIG } from '../data/balance';
import {
  addJournal,
  applyStatChanges,
  clamp,
  getHorse,
  hasStaff,
  round1,
  traitConditionRiskMultiplier,
  traitTrainingMultiplier,
} from './helpers';
import { getTrainingSessionsMax, getUpgradeLevel } from './selectors';
import { nextRandom } from './rng';

/**
 * 训练一匹马：strength（力量）/ courage（勇气）/ stamina（耐力）
 * 规则严格对齐 DESIGN_SYSTEMS §3：
 * - 前置校验顺序：马匹 → 活动 → 成年 → 无伤病 → 每日次数 → 潜力上限（剩余 ≥ 0.25）；
 * - 增益 = baseGain × dim × moodFactor × healthFactor × cleanFactor × ringMult × trainerMult × traitMult；
 * - 零资金保底：钱不够时有多少扣多少并允许训练（moneyDelta = -charged）；
 * - 伤病：先掷鞍伤，未触发才掷擦伤；每次训练必定消费对应随机数；
 * - 训练不消耗时钟小时。
 */
export function trainHorse(state: GameState, horseId: string, activity: string): ActionResult {
  const horse = getHorse(state, horseId);
  if (!horse) {
    return { ok: false, error: 'not_found', message: '没有找到这匹马。', horseId };
  }
  const def = TRAINING_ACTIVITIES[activity as TrainingActivityId];
  if (!def) {
    return { ok: false, error: 'unknown_activity', message: '没有这种训练项目。', horseId, horseName: horse.name };
  }
  const horseName = horse.name;

  if (horse.sex === 'foal') {
    return {
      ok: false,
      error: 'foal',
      message: `${horseName}还太小，等长大一些再训练吧。`,
      horseId,
      horseName,
    };
  }
  if (horse.conditions.length > 0) {
    return {
      ok: false,
      error: 'condition',
      message: `${horseName}有伤在身，先治疗好再训练吧。`,
      horseId,
      horseName,
    };
  }
  const maxSessions = getTrainingSessionsMax(state);
  if (horse.trainedToday >= maxSessions) {
    return {
      ok: false,
      error: 'daily_limit',
      message: `${horseName}今天已经训练够了，让它好好休息一下吧。`,
      horseId,
      horseName,
    };
  }
  const room = round1(horse.potential[def.stat] - horse.stats[def.stat]);
  if (room < 0.25) {
    return {
      ok: false,
      error: 'potential_cap',
      message: `${horseName}的${def.statName}已经达到潜力上限了。`,
      horseId,
      horseName,
    };
  }

  // 训练前的状态快照（用于风险判定）
  const preCleanliness = horse.stats.cleanliness;
  const preHoof = horse.stats.hoof;
  const cur = horse.stats[def.stat];
  const pot = horse.potential[def.stat];

  // ── 增益计算（[SYS] §3.3）────────────────────────────────
  const moodFactor = TRAINING_CONFIG.moodBase + (TRAINING_CONFIG.moodWeight * horse.stats.mood) / 100;
  const healthFactor = TRAINING_CONFIG.healthBase + (TRAINING_CONFIG.healthWeight * horse.stats.health) / 100;
  const cleanFactor =
    preCleanliness < TRAINING_CONFIG.lowCleanlinessThreshold ? TRAINING_CONFIG.lowCleanlinessMult : 1;
  // 边际递减：超过潜力 50% 后线性衰减，接近上限时最低 0.10
  const dim = clamp(
    (pot - cur) / Math.max(1, TRAINING_CONFIG.dimHalfPoint * pot),
    TRAINING_CONFIG.dimFloor,
    1,
  );
  const ringMult = 1 + TRAINING_CONFIG.ringBonusPerLevel * getUpgradeLevel(state, 'training_ring');
  const trainerMult = hasStaff(state, 'trainer') ? TRAINING_CONFIG.trainerGainMult : 1;
  const traitMult = traitTrainingMultiplier(horse.traits, def.stat);
  const rawGain =
    def.baseGain * dim * moodFactor * healthFactor * cleanFactor * ringMult * trainerMult * traitMult;
  const gain = Math.max(0.1, Math.min(room, round1(rawGain)));

  // ── 扣费（零资金保底：钱不够时有多少扣多少，允许训练）──────
  const charged = Math.min(state.money, def.cost);
  state.money -= charged;
  state.totals.spent += charged;
  horse.trainedToday += 1;

  // ── 应用属性与消耗 ───────────────────────────────────────
  const changes: Partial<HorseStats> = {
    mood: -def.moodCost,
    cleanliness: -def.cleanlinessCost,
    hoof: -def.hoofCost,
    health: -def.healthCost,
  };
  changes[def.stat] = gain;
  const deltas = applyStatChanges(horse, changes);

  // ── 伤病风险（[SYS] §3.4）─────────────────────────────────
  let addedCondition: ConditionId | undefined;
  const riskMult =
    traitConditionRiskMultiplier(horse.traits) *
    (hasStaff(state, 'trainer') ? TRAINING_CONFIG.trainerRiskMult : 1) *
    (getUpgradeLevel(state, 'tack_room') > 0 ? TRAINING_CONFIG.tackRoomTrainRiskMult : 1);
  const sessionFactor = 1 + TRAINING_CONFIG.repeatSessionRiskStep * (horse.trainedToday - 1);
  const cleanlinessFactor =
    preCleanliness < TRAINING_CONFIG.lowCleanlinessRiskThreshold ? TRAINING_CONFIG.lowCleanlinessRiskMult : 1;
  const hoofFactor = preHoof < TRAINING_CONFIG.lowHoofRiskThreshold ? TRAINING_CONFIG.lowHoofRiskMult : 1;
  const soreChance = clamp(def.conditionBaseChance * cleanlinessFactor * hoofFactor * sessionFactor * riskMult, 0, 1);

  if (nextRandom(state) < soreChance) {
    addedCondition = def.condition;
  } else if (def.altCondition && def.altConditionBaseChance) {
    const altChance = clamp(
      def.altConditionBaseChance *
        (horse.stats.mood < TRAINING_CONFIG.altLowMoodThreshold ? TRAINING_CONFIG.altLowMoodMult : 1) *
        riskMult,
      0,
      1,
    );
    if (nextRandom(state) < altChance) {
      addedCondition = def.altCondition;
    }
  }

  if (addedCondition && !horse.conditions.includes(addedCondition)) {
    horse.conditions.push(addedCondition);
    addJournal(state, `${horseName}在${def.name}中不小心受了伤：${CONDITION_DEFS[addedCondition].name}。`, 'health');
  }

  addJournal(state, `${horseName}完成了${def.name}，${def.statName} +${gain}。`, 'train');
  const gainText = Number.isInteger(gain) ? String(gain) : gain.toFixed(1);
  let message = `${horseName}完成了${def.name}，${def.statName} +${gainText}。`;
  if (addedCondition) {
    message += `不过它不小心受了伤：${CONDITION_DEFS[addedCondition].name}，记得及时医疗处理。`;
  }

  return {
    ok: true,
    message,
    horseId,
    horseName,
    moneyDelta: 0 - charged,
    statDeltas: deltas,
    conditionsAdded: addedCondition ? [addedCondition] : undefined,
  };
}
