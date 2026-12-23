import type {
  CompetitionBreakdown,
  CompetitionEvent,
  CompetitionResult,
  ConditionId,
  GameState,
  Horse,
  RivalResult,
  TrainingStat,
} from './types';
import { COMPETITION_CONFIG, COMPETITION_LOG_LIMIT, STAT_LABELS } from '../data/balance';
import { COMPETITION_EVENTS } from '../data/competitions';
import { RIVAL_NAMES } from '../data/names';
import { CONDITION_DEFS } from '../data/conditions';
import {
  addJournal,
  applyStatChanges,
  clamp,
  getHorse,
  hasStaff,
  round1,
  round2,
  traitCompetitionBonus,
  traitConditionRiskMultiplier,
} from './helpers';
import { getUpgradeLevel } from './selectors';
import { nextRandom } from './rng';

const STAT_KEYS: TrainingStat[] = ['muscle', 'courage', 'stamina'];

function failResult(
  event: CompetitionEvent | undefined,
  eventId: string,
  horseId: string,
  error: string,
  message: string,
): CompetitionResult {
  return {
    ok: false,
    error,
    message,
    eventId,
    eventName: event?.name ?? eventId,
    discipline: event?.discipline,
    horseId,
    score: 0,
    placement: 0,
    totalEntrants: 0,
    prize: 0,
    entryFee: 0,
    net: 0,
    rivals: [],
    moneyDelta: 0,
  };
}

/**
 * 成绩公式（[SYS] §4.3）：
 * statScore = Σ weights[stat] * stats[stat]
 * wellness = (0.6*health + 0.4*mood) / 100
 * formMultiplier = 0.80 + 0.20 * wellness
 * score = round1(max(0, statScore * formMultiplier + traitBonus + staffBonus + randomDelta))
 * 只消费 1 次 nextRandom（随机浮动）。
 */
function computeScore(
  state: GameState,
  horse: Horse,
  event: CompetitionEvent,
): CompetitionBreakdown & { score: number } {
  const weights = event.weights;
  const statScore =
    horse.stats.muscle * weights.muscle +
    horse.stats.courage * weights.courage +
    horse.stats.stamina * weights.stamina;
  const wellness =
    (horse.stats.health * COMPETITION_CONFIG.wellnessHealthWeight +
      horse.stats.mood * COMPETITION_CONFIG.wellnessMoodWeight) /
    100;
  const formMultiplier = COMPETITION_CONFIG.formBase + COMPETITION_CONFIG.formRange * wellness;
  const traitBonus = traitCompetitionBonus(horse.traits, event.discipline);
  const staffBonus = hasStaff(state, 'trainer') ? COMPETITION_CONFIG.trainerScoreBonus : 0;
  const randomDelta = (nextRandom(state) * 2 - 1) * COMPETITION_CONFIG.randomSwing;
  const score = statScore * formMultiplier + traitBonus + staffBonus + randomDelta;
  return {
    statScore: round1(statScore),
    wellness: Math.round(wellness * 1000) / 1000,
    formMultiplier: Math.round(formMultiplier * 1000) / 1000,
    traitBonus,
    staffBonus,
    randomDelta: round1(randomDelta),
    score,
  };
}

/** 生成对手：每个对手消费 2 次 nextRandom（先名字后成绩），不放回抽名字 */
function generateRivals(state: GameState, event: CompetitionEvent): RivalResult[] {
  const rivals: RivalResult[] = [];
  const pool = [...RIVAL_NAMES];
  for (let i = 0; i < event.rivalCount; i++) {
    let name: string;
    if (pool.length > 0) {
      const idx = Math.floor(nextRandom(state) * pool.length);
      name = pool.splice(idx, 1)[0];
    } else {
      name = `${RIVAL_NAMES[Math.floor(nextRandom(state) * RIVAL_NAMES.length)]}${i + 1}`;
    }
    const score = round1(Math.max(0, event.rivalBase + (nextRandom(state) * 2 - 1) * event.rivalSpread));
    rivals.push({ name, score });
  }
  return rivals.sort((a, b) => b.score - a.score);
}

/**
 * 参加比赛（[SYS] §4）。
 * 失败时返回 ok:false 且不修改 state、不消费随机数；成功时扣报名费、结算名次与奖金。
 */
export function enterCompetition(state: GameState, horseId: string, eventId: string): CompetitionResult {
  const event = COMPETITION_EVENTS[eventId];
  if (!event) {
    return failResult(undefined, eventId, horseId, 'not_found', '没有找到这场比赛。');
  }
  const horse = getHorse(state, horseId);
  if (!horse) {
    return failResult(event, eventId, horseId, 'not_found', '没有找到这匹马。');
  }
  const horseName = horse.name;
  if (horse.sex === 'foal') {
    return failResult(event, eventId, horseId, 'foal', `${horseName}还是幼驹，长大成年后才能参赛。`);
  }
  if (horse.conditions.length > 0) {
    return failResult(event, eventId, horseId, 'condition', `${horseName}有伤在身，先治疗好再参赛吧。`);
  }
  if (horse.lastCompetedDay === state.day) {
    return failResult(event, eventId, horseId, 'rest', `${horseName}今天已经参加过比赛了，让它休息一天吧。`);
  }
  if (horse.ageDays < event.minAgeDays) {
    return failResult(event, eventId, horseId, 'min_age', `${horseName}年纪还太小，不能参加${event.name}。`);
  }
  for (const stat of STAT_KEYS) {
    const required = event.minStats[stat];
    if (required !== undefined && horse.stats[stat] < required) {
      return failResult(
        event,
        eventId,
        horseId,
        'min_stats',
        `${horseName}的${STAT_LABELS[stat]}还不足以参加${event.name}（需要 ${required}）。`,
      );
    }
  }
  if (state.money < event.entryFee) {
    // 零资金保底（[SYS] §6.8）：仅 1 级赛事允许“有多少付多少”报名
    if (event.level > 1) {
      return failResult(
        event,
        eventId,
        horseId,
        'insufficient_funds',
        `金钱不足，${event.name}的报名费需要 ${event.entryFee} 金币。`,
      );
    }
  }

  // 报名扣费（1 级赛事零资金保底：charged = min(money, entryFee)）
  const charged = Math.min(state.money, event.entryFee);
  state.money -= charged;
  state.totals.spent += charged;

  // 成绩与对手
  const breakdown = computeScore(state, horse, event);
  const score = round1(Math.max(0, breakdown.score));
  const rivals = generateRivals(state, event);
  const placement = 1 + rivals.filter((r) => r.score > score).length;
  const totalEntrants = rivals.length + 1;
  const prize = placement <= 3 ? event.prizes[placement - 1] : 0;

  // 结算奖金
  state.money += prize;
  state.totals.earned += prize;
  state.totals.competitions += 1;
  if (placement === 1) state.totals.wins += 1;

  // 马匹状态消耗
  const moodChange =
    placement === 1
      ? COMPETITION_CONFIG.moodWin
      : placement <= 3
        ? COMPETITION_CONFIG.moodPodium
        : COMPETITION_CONFIG.moodOther;
  const deltas = applyStatChanges(horse, {
    mood: moodChange,
    cleanliness: -COMPETITION_CONFIG.cleanlinessCost,
    hoof: -COMPETITION_CONFIG.hoofCost,
    health: -COMPETITION_CONFIG.healthCost,
  });

  // 擦伤判定（无论概率是否为 0 都消费 1 次随机数）
  let addedCondition: ConditionId | undefined;
  const scrapeChance = clamp(
    (COMPETITION_CONFIG.scrapeBase[event.discipline] ?? 0.08) *
      (getUpgradeLevel(state, 'tack_room') > 0 ? COMPETITION_CONFIG.tackRoomScrapeMult : 1) *
      (hasStaff(state, 'vet') ? COMPETITION_CONFIG.vetScrapeMult : 1) *
      traitConditionRiskMultiplier(horse.traits),
    0,
    1,
  );
  if (nextRandom(state) < scrapeChance) {
    addedCondition = 'scrape';
    if (!horse.conditions.includes('scrape')) {
      horse.conditions.push('scrape');
      addJournal(state, `${horseName}在${event.name}中蹭破了皮，得了擦伤。`, 'health');
    }
  }

  horse.lastCompetedDay = state.day;

  state.competitionLog.push({
    day: state.day,
    eventId: event.id,
    eventName: event.name,
    horseId: horse.id,
    horseName,
    placement,
    score,
    prize,
  });
  if (state.competitionLog.length > COMPETITION_LOG_LIMIT) {
    state.competitionLog.splice(0, state.competitionLog.length - COMPETITION_LOG_LIMIT);
  }

  let message: string;
  if (placement === 1) {
    message = `太棒了！${horseName}在${event.name}中夺得冠军，赢得 ${prize} 金币！`;
  } else if (placement <= 3) {
    message = `${horseName}在${event.name}中获得第 ${placement} 名，赢得 ${prize} 金币。`;
  } else {
    message = `${horseName}在${event.name}中位列第 ${placement} 名（共 ${totalEntrants} 位），下次继续加油。`;
  }
  if (addedCondition) {
    message += `赛后发现它有一点擦伤，记得处理。`;
  }
  addJournal(state, message, 'competition');

  return {
    ok: true,
    message,
    eventId: event.id,
    eventName: event.name,
    discipline: event.discipline,
    horseId,
    horseName,
    score,
    placement,
    totalEntrants,
    prize,
    entryFee: charged,
    net: prize - charged,
    rivals,
    breakdown: {
      statScore: breakdown.statScore,
      wellness: breakdown.wellness,
      formMultiplier: breakdown.formMultiplier,
      traitBonus: breakdown.traitBonus,
      staffBonus: breakdown.staffBonus,
      randomDelta: breakdown.randomDelta,
    },
    statDeltas: deltas,
    addedCondition,
    moneyDelta: prize - charged,
  };
}

export { round2 };
