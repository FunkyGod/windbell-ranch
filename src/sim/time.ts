import type { ConditionId, GameState, Horse } from './types';
import {
  DAILY_CONDITION_CONFIG,
  DECAY_PER_HOUR,
  FOAL_MATURE_DAYS,
  MEDICAL_CONFIG,
  MEDICAL_PRIORITY,
  STABLEHAND_CONFIG,
} from '../data/balance';
import { CONDITION_DEFS } from '../data/conditions';
import {
  addJournal,
  applyStatChanges,
  createEmptyCareToday,
  hasStaff,
  traitHealthDecayMultiplier,
  traitMoodDecayMultiplier,
} from './helpers';
import { getDailyUpkeep } from './selectors';
import { nextRandom } from './rng';

/**
 * 推进时间（小时，[SYS] §1）。
 * 每经过 1 小时：
 * 1. 所有马匹的洁净、蹄部、心情衰减，健康按伤病 / 环境变化；
 * 2. 小时 +1，跨过 24 点时进入新的一天并执行每日结算（[SYS] §1.5 固定顺序）。
 */
export function tickHour(state: GameState, hours = 1): void {
  if (!Number.isFinite(hours)) return;
  const steps = Math.max(0, Math.floor(hours));
  for (let i = 0; i < steps; i++) {
    for (const horse of state.horses) {
      applyHourlyDecay(horse);
    }
    state.hour += 1;
    if (state.hour >= 24) {
      state.hour = 0;
      state.day += 1;
      runDailyTick(state);
    }
  }
}

/** 推进整天（默认 1 天 = 24 小时），等价于 tickHour(state, days * 24) */
export function advanceDay(state: GameState, days = 1): void {
  if (!Number.isFinite(days)) return;
  const n = Math.max(0, Math.floor(days));
  tickHour(state, n * 24);
}

/** 单匹马 1 小时的属性衰减 / 恢复（[SYS] §1.4） */
export function applyHourlyDecay(horse: Horse): void {
  const moodMult = traitMoodDecayMultiplier(horse.traits);
  const healthMult = traitHealthDecayMultiplier(horse.traits);

  let moodLoss = DECAY_PER_HOUR.mood * moodMult;
  if (horse.stats.cleanliness < DECAY_PER_HOUR.dirtyMoodThreshold) {
    moodLoss += DECAY_PER_HOUR.dirtyMoodExtra;
  }

  let healthDelta = 0;
  if (horse.conditions.length > 0) {
    healthDelta -= DECAY_PER_HOUR.conditionHealth * horse.conditions.length * healthMult;
  } else if (
    horse.stats.health < 100 &&
    horse.stats.cleanliness >= DECAY_PER_HOUR.recoveryCleanliness &&
    horse.stats.hoof >= DECAY_PER_HOUR.recoveryHoof &&
    horse.stats.mood >= DECAY_PER_HOUR.recoveryMood
  ) {
    healthDelta += DECAY_PER_HOUR.recoveryHealth;
  }

  if (horse.stats.cleanliness < DECAY_PER_HOUR.dirtyHealthThreshold) {
    healthDelta -= DECAY_PER_HOUR.dirtyHealth;
  }
  if (horse.stats.hoof < DECAY_PER_HOUR.dirtyHealthThreshold) {
    healthDelta -= DECAY_PER_HOUR.dirtyHealth;
  }
  if (horse.stats.mood < DECAY_PER_HOUR.lowMoodThreshold) {
    healthDelta -= DECAY_PER_HOUR.lowMoodHealth;
  }

  applyStatChanges(horse, {
    cleanliness: -DECAY_PER_HOUR.cleanliness,
    hoof: -DECAY_PER_HOUR.hoof,
    mood: -moodLoss,
    health: healthDelta,
  });
}

export function removeHighestPriorityCondition(horse: Horse): ConditionId | null {
  const target = MEDICAL_PRIORITY.find((id) => horse.conditions.includes(id));
  if (!target) return null;
  horse.conditions = horse.conditions.filter((c) => c !== target);
  return target;
}

function addCondition(horse: Horse, condition: ConditionId): boolean {
  if (horse.conditions.includes(condition)) return false;
  horse.conditions.push(condition);
  return true;
}

/** 每日结算（[SYS] §1.5 固定顺序） */
export function runDailyTick(state: GameState): void {
  // 1. 年龄与每日计数重置；幼驹成年
  for (const horse of state.horses) {
    horse.ageDays += 1;
    horse.trainedToday = 0;
    horse.careToday = createEmptyCareToday();
    if (horse.sex === 'foal' && horse.ageDays >= FOAL_MATURE_DAYS) {
      horse.sex = horse.biologicalSex;
      applyStatChanges(horse, { muscle: 2, courage: 2, stamina: 2, mood: 4 });
      addJournal(
        state,
        `${horse.name}长大了，成为一匹${horse.biologicalSex === 'mare' ? '母马' : '公马'}，可以训练和参赛了！`,
        'system',
      );
    }
  }

  // 2. 马工自动照料
  if (hasStaff(state, 'stablehand')) {
    for (const horse of state.horses) {
      applyStatChanges(horse, {
        cleanliness: STABLEHAND_CONFIG.cleanliness,
        hoof: STABLEHAND_CONFIG.hoof,
        mood: STABLEHAND_CONFIG.mood,
        health: STABLEHAND_CONFIG.health,
      });
    }
  }

  // 3. 兽医：每日健康 +1，45% 概率治愈最高优先级的 1 个伤病（+3 健康 +3 心情）
  if (hasStaff(state, 'vet')) {
    for (const horse of state.horses) {
      applyStatChanges(horse, { health: MEDICAL_CONFIG.vetDailyHealthBonus });
      if (horse.conditions.length > 0 && nextRandom(state) < MEDICAL_CONFIG.vetDailyCureChance) {
        const cured = removeHighestPriorityCondition(horse);
        if (cured) {
          applyStatChanges(horse, { health: 3, mood: 3 });
          addJournal(
            state,
            `兽医白露照料了${horse.name}，${CONDITION_DEFS[cured].name}已经痊愈了。`,
            'health',
          );
        }
      }
    }
  }

  // 4. 每日维护费（余额不足只扣到 0，不负债）
  const upkeep = getDailyUpkeep(state);
  const charged = Math.min(state.money, upkeep);
  state.money -= charged;
  state.totals.spent += charged;
  addJournal(state, `新的一天开始了。日常维护花费 ${charged} 金币。`, 'economy');

  // 5. 自然发病判定（蹄脓肿 / 脏垫料引发的鞍伤）
  const hasStablehand = hasStaff(state, 'stablehand');
  for (const horse of state.horses) {
    if (!horse.conditions.includes('hoof_abscess')) {
      let p = 0;
      if (horse.stats.hoof < DAILY_CONDITION_CONFIG.abscessHoofThreshold) {
        p += (DAILY_CONDITION_CONFIG.abscessHoofThreshold - horse.stats.hoof) / 100;
      }
      if (horse.stats.cleanliness < DAILY_CONDITION_CONFIG.abscessDirtyThreshold) {
        p += DAILY_CONDITION_CONFIG.abscessDirtyExtra;
      }
      if (p > 0) {
        p *= hasStablehand ? DAILY_CONDITION_CONFIG.stablehandRiskMult : 1;
        if (nextRandom(state) < p) {
          if (addCondition(horse, 'hoof_abscess')) {
            addJournal(state, `${horse.name}走路有些跛，检查发现得了蹄脓肿！`, 'health');
          }
        }
      }
    }
    if (!horse.conditions.includes('saddle_sore') && horse.stats.cleanliness < DAILY_CONDITION_CONFIG.dirtySaddleThreshold) {
      const p =
        DAILY_CONDITION_CONFIG.dirtySaddleChance * (hasStablehand ? DAILY_CONDITION_CONFIG.stablehandRiskMult : 1);
      if (nextRandom(state) < p) {
        if (addCondition(horse, 'saddle_sore')) {
          addJournal(state, `${horse.name}背上磨红了，脏垫料引发了鞍伤。`, 'health');
        }
      }
    }
  }
}
