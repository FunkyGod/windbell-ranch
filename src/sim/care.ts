import type { ActionResult, CareAction, ConditionId, GameState } from './types';
import { CARE_CONFIG, MEDICAL_CONFIG, MEDICAL_PRIORITY } from '../data/balance';
import { CONDITION_DEFS } from '../data/conditions';
import {
  addJournal,
  applyStatChanges,
  clamp,
  getHorse,
  hasStaff,
} from './helpers';
import { getUpgradeLevel } from './selectors';

/** 治疗某个伤病当前需要多少金币（兽医 ×0.6、医疗箱 ×0.7，可叠乘） */
export function getMedicalCost(state: GameState, condition: ConditionId): number {
  let cost = CONDITION_DEFS[condition].treatmentCost;
  if (hasStaff(state, 'vet')) cost *= MEDICAL_CONFIG.vetStaffCostMult;
  if (getUpgradeLevel(state, 'vet_kit') > 0) cost *= MEDICAL_CONFIG.vetKitCostMult;
  return Math.max(1, Math.round(cost));
}

function normalizeQuality(quality?: number): number {
  if (quality === undefined || !Number.isFinite(quality)) return 1;
  return clamp(quality, 0.25, 1.5);
}

/**
 * 照料动作：feed / groom / hoof / medical（[SYS] §2.3）
 * @param quality 操作质量倍率（例如刷毛拖动的完成度），默认 1，限制在 0.25..1.5
 */
export function careAction(
  state: GameState,
  horseId: string,
  action: CareAction,
  quality?: number,
): ActionResult {
  const horse = getHorse(state, horseId);
  if (!horse) {
    return { ok: false, error: 'not_found', message: '没有找到这匹马。', horseId };
  }
  const q = normalizeQuality(quality);
  const horseName = horse.name;

  switch (action) {
    case 'feed': {
      const cfg = CARE_CONFIG.feed;
      const maxPerDay = cfg.maxPerDay ?? 2;
      const count = horse.careToday.feed;
      if (count >= maxPerDay) {
        return {
          ok: false,
          error: 'already_done',
          message: `${horseName}已经吃饱了，晚些时候再喂吧。`,
          horseId,
          horseName,
        };
      }
      if (state.money < cfg.cost) {
        return {
          ok: false,
          error: 'insufficient_funds',
          message: `金钱不足，喂食需要 ${cfg.cost} 金币。`,
          horseId,
          horseName,
        };
      }
      // 当天第一次全额，第二次效果减半
      const multiplier = count === 0 ? 1 : 0.5;
      state.money -= cfg.cost;
      state.totals.spent += cfg.cost;
      horse.careToday.feed += 1;
      const deltas = applyStatChanges(horse, {
        mood: (cfg.mood ?? 0) * q * multiplier,
        health: (cfg.health ?? 0) * q * multiplier,
      });
      addJournal(state, `${horseName}吃到了新鲜的草料，看起来很满足。`, 'care');
      return {
        ok: true,
        message:
          count === 0
            ? `${horseName}慢慢嚼着新鲜的草料，尾巴轻轻摇晃。`
            : `${horseName}又吃了几口草料，已经心满意足了。`,
        horseId,
        horseName,
        moneyDelta: -cfg.cost,
        statDeltas: deltas,
      };
    }

    case 'groom': {
      const cfg = CARE_CONFIG.groom;
      const count = horse.careToday.groom;
      horse.careToday.groom += 1;
      const multiplier = 1 / (1 + count);
      const deltas = applyStatChanges(horse, {
        cleanliness: (cfg.cleanliness ?? 0) * q * multiplier,
        mood: (cfg.mood ?? 0) * q * multiplier,
      });
      addJournal(state, `你给${horseName}刷了刷毛，它舒服地眯起了眼睛。`, 'care');
      return {
        ok: true,
        message:
          count === 0
            ? `刷子顺着${horseName}的毛流打了几个圈，毛皮变得蓬松发亮。`
            : `${horseName}舒服地打了个响鼻，毛又干净了一些。`,
        horseId,
        horseName,
        moneyDelta: 0,
        statDeltas: deltas,
      };
    }

    case 'hoof': {
      const cfg = CARE_CONFIG.hoof;
      const count = horse.careToday.hoof;
      horse.careToday.hoof += 1;
      const multiplier = 1 / (1 + count);
      const deltas = applyStatChanges(horse, {
        hoof: (cfg.hoof ?? 0) * q * multiplier,
        mood: (cfg.mood ?? 0) * q * multiplier,
      });
      addJournal(state, `你给${horseName}清理了马蹄。`, 'care');
      return {
        ok: true,
        message:
          count === 0
            ? `你抬起${horseName}的蹄子，把泥污和碎石清理得干干净净。`
            : `${horseName}的蹄子又清爽了一些，走路都轻快了。`,
        horseId,
        horseName,
        moneyDelta: 0,
        statDeltas: deltas,
      };
    }

    case 'medical': {
      const condition = MEDICAL_PRIORITY.find((id) => horse.conditions.includes(id));
      if (!condition) {
        return {
          ok: false,
          error: 'no_condition',
          message: `${horseName}很健康，不需要治疗。`,
          horseId,
          horseName,
        };
      }
      const def = CONDITION_DEFS[condition];
      const cost = getMedicalCost(state, condition);
      // 零资金保底（[SYS] §6.8）：钱不够也允许治疗，有多少扣多少（可为 0）
      const charged = Math.min(state.money, cost);
      state.money -= charged;
      state.totals.spent += charged;
      horse.conditions = horse.conditions.filter((c) => c !== condition);
      horse.careToday.medical += 1;

      let healthGain = CARE_CONFIG.medical.health ?? 6;
      if (getUpgradeLevel(state, 'vet_kit') > 0) healthGain += MEDICAL_CONFIG.vetKitHealthBonus;
      if (hasStaff(state, 'vet')) healthGain += MEDICAL_CONFIG.vetStaffHealthBonus;
      const deltas = applyStatChanges(horse, {
        health: healthGain,
        mood: CARE_CONFIG.medical.mood ?? 4,
      });
      addJournal(state, `你处理了${horseName}的${def.name}，它看起来舒服多了。`, 'health');
      return {
        ok: true,
        message: `你仔细清理了${horseName}的${def.name}并上了药，它很快就会好起来。`,
        horseId,
        horseName,
        moneyDelta: 0 - charged,
        statDeltas: deltas,
        conditionsRemoved: [condition],
      };
    }

    default: {
      return { ok: false, error: 'unknown_action', message: '未知的照料动作。', horseId, horseName };
    }
  }
}
