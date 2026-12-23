import { describe, it, expect } from 'vitest';
import {
  // API
  createNewGame,
  tickHour,
  advanceDay,
  careAction,
  trainHorse,
  enterCompetition,
  previewBreeding,
  breedHorses,
  buyUpgrade,
  hireStaff,
  buyHorse,
  sellHorse,
  serialize,
  deserialize,
  SaveError,
  // selectors / helpers
  getHorse,
  getDailyUpkeep,
  getUpkeepBreakdown,
  getStableCapacity,
  getUpgradeCost,
  getHorseSaleValue,
  getTrainingSessionsMax,
  getMarketOffers,
  getMedicalCost,
  getDiscoveredRoutes,
  getUnlockedLibraryEntries,
  isAdult,
  nextRandom,
  // genetics
  coatFromGenotype,
  markingsFromGenotype,
  computeCoatDistribution,
  computeMarkingsDistribution,
  computeMarkingPresence,
  computeTraitDistribution,
  computeTraitPresence,
  rollOffspringGenotype,
  rollInheritedTraits,
  rollPotential,
  rollBirthStat,
  expectedBirthStat,
  potentialRangeFor,
  sortTraits,
  // data / constants
  SAVE_VERSION,
  DEFAULT_SEED,
  STARTING_MONEY,
  BASE_STABLE_CAPACITY,
  FOAL_MATURE_DAYS,
  BREEDING_FEE,
  BREEDING_COOLDOWN_DAYS,
  NAME_POOL,
  COMPETITION_EVENTS,
  COATS,
  CONDITION_DEFS,
  TRAINING_ACTIVITIES,
  MARKINGS,
  TRAITS,
  TRAINING_ACTIVITY_LIST,
  COMPETITION_EVENT_LIST,
  UPGRADE_LIST,
  STAFF_LIST,
  MARKET_OFFERS,
  type GameState,
  type Horse,
  type Genotype,
} from '../src/sim/index';

// ────────────────────────────────────────────────────────────
// 测试辅助
// ────────────────────────────────────────────────────────────

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function expectNear(actual: number, expected: number, tolerance = 0.06): void {
  expect(Math.abs(actual - expected)).toBeLessThanOrEqual(tolerance);
}

/**
 * 把 state.rngState 调整到未来 count 次随机都大于 threshold 的序列，
 * 用于让低风险操作在测试中不触发随机伤病（阈值 0.32 高于测试场景的伤病概率）。
 */
function forceLuckyRng(state: GameState, count = 8, threshold = 0.32): void {
  for (let v = 1; v < 500000; v++) {
    const probe = { rngState: v };
    let ok = true;
    for (let i = 0; i < count; i++) {
      if (nextRandom(probe) <= threshold) {
        ok = false;
        break;
      }
    }
    if (ok) {
      state.rngState = v;
      return;
    }
  }
  throw new Error('未找到合适的测试随机种子');
}

function setupBreeding(options: { lab?: boolean; expand?: boolean; money?: number } = {}): GameState {
  const s = createNewGame(12345);
  s.money = options.money ?? 5000;
  expect(buyHorse(s, 'offer_songfeng').ok).toBe(true); // h2 松风（600）
  if (options.lab) expect(buyUpgrade(s, 'breeding_lab').ok).toBe(true); // 650
  if (options.expand) expect(buyUpgrade(s, 'stable_expand').ok).toBe(true); // 420
  return s;
}

function geno(
  e: Genotype['e'],
  a: Genotype['a'],
  cr: Genotype['cr'],
  face: Genotype['face'] = 'ff',
  legs: Genotype['legs'] = 'll',
): Genotype {
  return { e, a, cr, face, legs };
}

function makeRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ────────────────────────────────────────────────────────────
// 1. 初始状态与基础结构
// ────────────────────────────────────────────────────────────

describe('初始状态', () => {
  it('createNewGame 返回完整且一致的初始状态（[SYS] §6.1）', () => {
    const s = createNewGame();
    expect(s.version).toBe(SAVE_VERSION);
    expect(s.seed).toBe(DEFAULT_SEED);
    expect(s.rngState).toBe(DEFAULT_SEED);
    expect(s.day).toBe(1);
    expect(s.hour).toBe(8);
    expect(s.money).toBe(STARTING_MONEY);
    expect(STARTING_MONEY).toBe(1200);
    expect(s.staff).toEqual([]);
    expect(s.upgrades).toEqual({});
    expect(s.market.purchased).toEqual([]);
    expect(s.competitionLog).toEqual([]);
    expect(s.totals).toEqual({ earned: 0, spent: 0, competitions: 0, wins: 0, foals: 0 });
    expect(s.nextHorseId).toBe(2);

    expect(s.horses).toHaveLength(1);
    const mare = s.horses[0];
    expect(mare.id).toBe('h1');
    expect(mare.name).toBe('晚霞');
    expect(mare.sex).toBe('mare');
    expect(mare.biologicalSex).toBe('mare');
    expect(mare.ageDays).toBe(900);
    expect(mare.coat).toBe('chestnut');
    expect(mare.markings).toEqual(['star', 'socks']);
    expect(mare.conditions).toEqual([]);
    expect(mare.traits).toEqual(['gentle', 'curious']);
    expect(mare.genotype).toEqual({ e: 'ee', a: 'Aa', cr: 'crcr', face: 'Ff', legs: 'Ll' });
    expect(mare.potential).toEqual({ muscle: 78, courage: 80, stamina: 84 });
    expect(mare.pedigree).toEqual({ sireId: null, damId: null, sireName: null, damName: null });
    expect(Object.keys(mare.stats).sort()).toEqual(
      ['health', 'cleanliness', 'hoof', 'mood', 'muscle', 'courage', 'stamina'].sort(),
    );
    for (const value of Object.values(mare.stats)) {
      expect(Number.isFinite(value)).toBe(true);
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThanOrEqual(100);
    }
    expect(mare.careToday).toEqual({ feed: 0, groom: 0, hoof: 0, medical: 0 });
    expect(mare.trainedToday).toBe(0);
    expect(s.journal.length).toBe(1);

    expect(getStableCapacity(s)).toBe(BASE_STABLE_CAPACITY);
    expect(BASE_STABLE_CAPACITY).toBe(3);
    expect(getMarketOffers(s).length).toBe(3);
    expect(getUnlockedLibraryEntries(s).length).toBeGreaterThan(0);
  });

  it('同种子创建两次深度相等，不同种子 rngState 不同，非法 seed 回退默认', () => {
    expect(createNewGame(2024)).toEqual(createNewGame(2024));
    expect(createNewGame(2024).rngState).not.toBe(createNewGame(2025).rngState);
    expect(createNewGame().rngState).toBe(createNewGame(DEFAULT_SEED).rngState);
    expect(createNewGame(Number.NaN).rngState).toBe(DEFAULT_SEED);
  });

  it('初始马是成年的，id 唯一', () => {
    const s = createNewGame(1);
    expect(isAdult(s.horses[0])).toBe(true);
    const ids = s.horses.map((h) => h.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

// ────────────────────────────────────────────────────────────
// 2. 照料 careAction
// ────────────────────────────────────────────────────────────

describe('照料 careAction', () => {
  it('喂食：提升心情与健康、扣 5 金币，每日最多两次且第二次减半', () => {
    const s = createNewGame();
    const h = s.horses[0];
    const r1 = careAction(s, h.id, 'feed');
    expect(r1.ok).toBe(true);
    expect(r1.moneyDelta).toBe(-5);
    expect(s.money).toBe(STARTING_MONEY - 5);
    expect(h.stats.mood).toBe(86);
    expect(h.stats.health).toBe(86);
    expect(h.careToday.feed).toBe(1);

    const r2 = careAction(s, h.id, 'feed');
    expect(r2.ok).toBe(true);
    expect(s.money).toBe(STARTING_MONEY - 10);
    expect(h.stats.mood).toBe(91);
    expect(h.stats.health).toBe(88);
    expect(r2.statDeltas).toEqual({ mood: 5, health: 2 });

    const before = clone(s);
    const r3 = careAction(s, h.id, 'feed');
    expect(r3.ok).toBe(false);
    expect(r3.error).toBe('already_done');
    expect(s).toEqual(before);
  });

  it('喂食：金钱不足时失败且状态不变（喂食不适用零资金保底）', () => {
    const s = createNewGame();
    s.money = 2;
    const before = clone(s);
    const r = careAction(s, s.horses[0].id, 'feed');
    expect(r.ok).toBe(false);
    expect(r.error).toBe('insufficient_funds');
    expect(s).toEqual(before);
  });

  it('刷毛：提升洁净度与心情，同一天重复效果递减', () => {
    const s = createNewGame();
    const h = s.horses[0];
    h.stats.cleanliness = 20;
    h.stats.mood = 50;

    const r1 = careAction(s, h.id, 'groom');
    expect(r1.ok).toBe(true);
    expect(h.stats.cleanliness).toBe(52); // +32
    expect(h.stats.mood).toBe(56); // +6
    expect(h.careToday.groom).toBe(1);

    careAction(s, h.id, 'groom');
    expect(h.stats.cleanliness).toBe(68); // +16
    expect(h.stats.mood).toBe(59); // +3

    careAction(s, h.id, 'groom');
    expectNear(h.stats.cleanliness, 78.7); // +10.666 -> 78.7
    expect(h.stats.mood).toBe(61); // +2
    expect(s.money).toBe(STARTING_MONEY);
  });

  it('刷毛 quality 参数缩放效果，NaN / 越界值安全', () => {
    const s = createNewGame();
    const h = s.horses[0];
    h.stats.cleanliness = 20;
    h.stats.mood = 50;
    const r = careAction(s, h.id, 'groom', 0.5);
    expect(r.ok).toBe(true);
    expect(h.stats.cleanliness).toBe(36); // +16
    expect(h.stats.mood).toBe(53); // +3

    // 超界 quality 被夹到 1.5
    h.stats.cleanliness = 20;
    h.stats.mood = 50;
    h.careToday.groom = 0;
    careAction(s, h.id, 'groom', 999);
    expect(h.stats.cleanliness).toBe(68); // +48
    expect(h.stats.mood).toBe(59); // +9

    // NaN 视为 1，不写入 NaN
    h.stats.cleanliness = 20;
    h.stats.mood = 50;
    h.careToday.groom = 0;
    const rNan = careAction(s, h.id, 'groom', Number.NaN);
    expect(rNan.ok).toBe(true);
    expect(Number.isFinite(h.stats.cleanliness)).toBe(true);
    expect(Number.isFinite(h.stats.mood)).toBe(true);
    expect(h.stats.cleanliness).toBe(52);
  });

  it('清蹄：大幅提升蹄部并小幅提升心情', () => {
    const s = createNewGame();
    const h = s.horses[0];
    h.stats.hoof = 10;
    h.stats.mood = 40;
    const r = careAction(s, h.id, 'hoof');
    expect(r.ok).toBe(true);
    expect(h.stats.hoof).toBe(48);
    expect(h.stats.mood).toBe(43);
    expect(r.statDeltas).toEqual({ hoof: 38, mood: 3 });
  });

  it('属性不会超过 100', () => {
    const s = createNewGame();
    const h = s.horses[0];
    h.stats.cleanliness = 99;
    h.stats.mood = 99;
    careAction(s, h.id, 'groom');
    expect(h.stats.cleanliness).toBe(100);
    expect(h.stats.mood).toBe(100);
  });

  it('不存在的马 / 未知动作安全失败且状态不变', () => {
    const s = createNewGame();
    const before = clone(s);
    const r1 = careAction(s, 'nope', 'feed');
    expect(r1.ok).toBe(false);
    expect(r1.error).toBe('not_found');
    expect(s).toEqual(before);

    const r2 = careAction(s, s.horses[0].id, 'dance' as never);
    expect(r2.ok).toBe(false);
    expect(r2.error).toBe('unknown_action');
    expect(s).toEqual(before);
  });

  it('幼驹也可以被照料', () => {
    const s = createNewGame();
    const h = s.horses[0];
    h.sex = 'foal';
    h.stats.cleanliness = 20;
    expect(careAction(s, 'h1', 'groom').ok).toBe(true);
    expect(h.stats.cleanliness).toBe(52);
  });
});

// ────────────────────────────────────────────────────────────
// 3. 医疗与伤病
// ────────────────────────────────────────────────────────────

describe('医疗与伤病', () => {
  it('健康时执行医疗失败且不扣费', () => {
    const s = createNewGame();
    const before = clone(s);
    const r = careAction(s, 'h1', 'medical');
    expect(r.ok).toBe(false);
    expect(r.error).toBe('no_condition');
    expect(s).toEqual(before);
  });

  it('医疗按优先级依次治疗，扣除对应费用并恢复健康', () => {
    const s = createNewGame();
    const h = s.horses[0];
    h.conditions = ['scrape', 'saddle_sore', 'hoof_abscess'];

    const r1 = careAction(s, 'h1', 'medical');
    expect(r1.ok).toBe(true);
    expect(r1.conditionsRemoved).toEqual(['hoof_abscess']);
    expect(h.conditions).toEqual(['scrape', 'saddle_sore']);
    expect(s.money).toBe(1200 - 40);
    expect(h.stats.health).toBe(88); // 82 + 6

    const r2 = careAction(s, 'h1', 'medical');
    expect(r2.ok).toBe(true);
    expect(r2.conditionsRemoved).toEqual(['saddle_sore']);
    expect(s.money).toBe(1200 - 40 - 30);
    expect(h.stats.health).toBe(94);

    const r3 = careAction(s, 'h1', 'medical');
    expect(r3.ok).toBe(true);
    expect(r3.conditionsRemoved).toEqual(['scrape']);
    expect(s.money).toBe(1200 - 40 - 30 - 20);
    expect(h.stats.health).toBe(100);
    expect(h.conditions).toEqual([]);
    expect(h.stats.mood).toBe(88); // +4 ×3

    expect(careAction(s, 'h1', 'medical').error).toBe('no_condition');
  });

  it('兽医员工与医疗箱降低治疗费并增强恢复（兽医×0.6、医疗箱×0.7）', () => {
    const s = createNewGame();
    expect(hireStaff(s, 'vet').ok).toBe(true);
    expect(buyUpgrade(s, 'vet_kit').ok).toBe(true);
    s.horses[0].conditions = ['hoof_abscess'];
    s.horses[0].stats.health = 60;

    // 40 * 0.6 * 0.7 = 16.8 -> 17
    expect(getMedicalCost(s, 'hoof_abscess')).toBe(17);
    expect(getMedicalCost(s, 'saddle_sore')).toBe(13); // 30*0.42=12.6 -> 13
    expect(getMedicalCost(s, 'scrape')).toBe(8); // 20*0.42=8.4 -> 8
    const moneyBefore = s.money;
    const r = careAction(s, 'h1', 'medical');
    expect(r.ok).toBe(true);
    expect(s.money).toBe(moneyBefore - 17);
    expect(s.horses[0].conditions).toEqual([]);
    // 6 + 4（医疗箱）+ 2（兽医）= 12
    expect(s.horses[0].stats.health).toBe(72);
  });

  it('零资金保底：钱不够也能医疗，有多少扣多少（[SYS] §6.8）', () => {
    const s = createNewGame();
    s.horses[0].conditions = ['scrape'];
    s.money = 5;
    const r = careAction(s, 'h1', 'medical');
    expect(r.ok).toBe(true);
    expect(r.moneyDelta).toBe(-5);
    expect(s.money).toBe(0);
    expect(s.horses[0].conditions).toEqual([]);
    expect(s.totals.spent).toBe(5);

    // 身无分文时完全免费
    s.horses[0].conditions = ['saddle_sore'];
    const r0 = careAction(s, 'h1', 'medical');
    expect(r0.ok).toBe(true);
    expect(r0.moneyDelta).toBe(0);
    expect(s.money).toBe(0);
    expect(s.horses[0].conditions).toEqual([]);
  });

  it('高训练风险会触发鞍伤；有伤时训练被拒绝，治疗后恢复', () => {
    let found: GameState | null = null;
    for (let seed = 1; seed <= 120 && !found; seed++) {
      const s = createNewGame(seed);
      const h = s.horses[0];
      h.stats.cleanliness = 5;
      h.stats.hoof = 5;
      h.stats.health = 100;
      h.stats.mood = 100;
      const r = trainHorse(s, 'h1', 'strength');
      if (r.ok && r.conditionsAdded?.includes('saddle_sore')) found = s;
    }
    expect(found).not.toBeNull();
    const s = found as GameState;
    const h = s.horses[0];
    expect(h.conditions).toContain('saddle_sore');

    const before = clone(s);
    const blocked = trainHorse(s, 'h1', 'strength');
    expect(blocked.ok).toBe(false);
    expect(blocked.error).toBe('condition');
    expect(s).toEqual(before);

    const heal = careAction(s, 'h1', 'medical');
    expect(heal.ok).toBe(true);
    expect(heal.conditionsRemoved).toEqual(['saddle_sore']);
    expect(h.conditions).toEqual([]);
    expect(s.money).toBe(before.money - 30);
  });

  it('蹄部过低时跨日有概率自然引发蹄脓肿', () => {
    let found: GameState | null = null;
    for (let seed = 1; seed <= 80 && !found; seed++) {
      const s = createNewGame(seed);
      const h = s.horses[0];
      h.stats.hoof = 5;
      h.stats.cleanliness = 10;
      h.stats.health = 100;
      h.stats.mood = 100;
      advanceDay(s, 1);
      if (h.conditions.includes('hoof_abscess')) found = s;
    }
    expect(found).not.toBeNull();
    const s = found as GameState;
    const h = s.horses[0];
    expect(CONDITION_DEFS.hoof_abscess.treatmentCost).toBe(40);
    const moneyBefore = s.money;
    const r = careAction(s, 'h1', 'medical');
    expect(r.ok).toBe(true);
    expect(r.conditionsRemoved).toEqual(['hoof_abscess']);
    expect(s.money).toBe(moneyBefore - 40);
  });

  it('勇气训练有概率造成擦伤（次要伤病）', () => {
    let found = false;
    for (let seed = 1; seed <= 150 && !found; seed++) {
      const s = createNewGame(seed);
      const h = s.horses[0];
      h.stats.cleanliness = 30;
      h.stats.hoof = 20;
      h.stats.mood = 10;
      const r = trainHorse(s, 'h1', 'courage');
      if (r.ok && r.conditionsAdded?.includes('scrape')) found = true;
    }
    expect(found).toBe(true);
  });
});

// ────────────────────────────────────────────────────────────
// 4. 时间推进与衰减
// ────────────────────────────────────────────────────────────

describe('时间推进与属性衰减', () => {
  it('tickHour 推进小时并衰减洁净、蹄部、心情，健康缓慢恢复', () => {
    const s = createNewGame();
    const h = s.horses[0];
    tickHour(s, 1);
    expect(s.day).toBe(1);
    expect(s.hour).toBe(9);
    expectNear(h.stats.cleanliness, 67.55);
    expectNear(h.stats.hoof, 59.7);
    // 晚霞有「温顺」性格：心情衰减 0.28 * 0.9 = 0.252
    expectNear(h.stats.mood, 75.748);
    expectNear(h.stats.health, 82.1);
  });

  it('有伤病时健康持续下降，不再自然恢复', () => {
    const s = createNewGame();
    const h = s.horses[0];
    h.conditions = ['saddle_sore'];
    tickHour(s, 4);
    expectNear(h.stats.health, 82 - 0.35 * 4, 0.25);
    expect(h.stats.health).toBeLessThan(82);
  });

  it('又脏又难受时健康额外下降', () => {
    const s = createNewGame();
    const h = s.horses[0];
    h.stats.health = 80;
    h.stats.cleanliness = 10;
    h.stats.hoof = 10;
    h.stats.mood = 10;
    tickHour(s, 1);
    // -0.15（洁净）-0.15（蹄部）-0.10（心情）= -0.4
    expectNear(h.stats.health, 79.6);
  });

  it('属性不会降到负数，不会出现 NaN，健康最低为 0', () => {
    const s = createNewGame();
    const h = s.horses[0];
    h.stats.health = 0;
    h.stats.cleanliness = 0;
    h.stats.hoof = 0;
    h.stats.mood = 0;
    tickHour(s, 30);
    for (const value of Object.values(h.stats)) {
      expect(Number.isFinite(value)).toBe(true);
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThanOrEqual(100);
    }
  });

  it('跨日：日期递增、年龄 +1、每日计数重置、扣除维护费', () => {
    const s = createNewGame();
    const h = s.horses[0];
    careAction(s, 'h1', 'groom');
    h.trainedToday = 1;
    expect(getDailyUpkeep(s)).toBe(18); // 12 + 6

    tickHour(s, 16); // 08:00 -> 次日 00:00
    expect(s.day).toBe(2);
    expect(s.hour).toBe(0);
    expect(h.ageDays).toBe(901);
    expect(h.trainedToday).toBe(0);
    expect(h.careToday).toEqual({ feed: 0, groom: 0, hoof: 0, medical: 0 });
    expect(s.money).toBe(STARTING_MONEY - 18);
    expect(s.totals.spent).toBe(18);
    expect(s.journal[s.journal.length - 1].kind).toBe('economy');
  });

  it('advanceDay 推进整天并正确处理跨日', () => {
    const s = createNewGame();
    advanceDay(s, 2);
    expect(s.day).toBe(3);
    expect(s.hour).toBe(8);
    expect(s.horses[0].ageDays).toBe(902);
    expect(s.money).toBe(STARTING_MONEY - 18 * 2);
  });

  it('tickHour(0) / 负数 / NaN 不改变状态、不消费随机数', () => {
    const s = createNewGame();
    const before = clone(s);
    tickHour(s, 0);
    tickHour(s, -5);
    tickHour(s, Number.NaN);
    advanceDay(s, Number.NaN);
    expect(s).toEqual(before);
  });

  it('幼驹达到成年天数（14 天）后变为成年马并 +2/+2/+2、心情 +4', () => {
    const s = createNewGame();
    const foal = clone(s.horses[0]);
    foal.id = 'h9';
    foal.name = '小汤圆';
    foal.sex = 'foal';
    foal.biologicalSex = 'stallion';
    foal.ageDays = FOAL_MATURE_DAYS - 1;
    foal.stats.muscle = 5;
    foal.stats.courage = 5;
    foal.stats.stamina = 5;
    foal.stats.mood = 50;
    s.horses.push(foal);
    // 对照组：同状态但已成年（不会获得成年瞬间的 +2/+2/+2、心情 +4）
    const control = clone(foal);
    control.id = 'h10';
    control.name = '对照';
    control.sex = 'stallion';
    control.biologicalSex = 'stallion';
    s.horses.push(control);
    s.nextHorseId = 11;

    expect(isAdult(foal)).toBe(false);
    expect(trainHorse(s, 'h9', 'strength').ok).toBe(false);

    advanceDay(s, 1);
    expect(foal.ageDays).toBe(FOAL_MATURE_DAYS);
    expect(foal.sex).toBe('stallion');
    expect(isAdult(foal)).toBe(true);
    expect(foal.stats.muscle).toBe(7);
    expect(foal.stats.courage).toBe(7);
    expect(foal.stats.stamina).toBe(7);
    expect(foal.stats.mood - control.stats.mood).toBe(4);
    expect(control.stats.muscle).toBe(5);
  });
});

// ────────────────────────────────────────────────────────────
// 5. 经济、升级、员工、市场
// ────────────────────────────────────────────────────────────

describe('经济与员工', () => {
  it('每日维护明细：马厩基础 + 草料 + 员工，饲料仓打折（[SYS] §6.9）', () => {
    const s = createNewGame();
    expect(getUpkeepBreakdown(s)).toEqual({ stable: 12, horses: 6, staff: 0, discount: 0, total: 18 });

    expect(buyUpgrade(s, 'feed_store').ok).toBe(true); // -300
    expect(getUpkeepBreakdown(s)).toEqual({ stable: 12, horses: 6, staff: 0, discount: 4, total: 14 });

    expect(buyUpgrade(s, 'stable_expand').ok).toBe(true); // -420
    // stable 12+3=15, horses 6, discount round(21*0.2)=4
    expect(getUpkeepBreakdown(s)).toEqual({ stable: 15, horses: 6, staff: 0, discount: 4, total: 17 });

    expect(hireStaff(s, 'stablehand').ok).toBe(true); // -100
    expect(getUpkeepBreakdown(s)).toEqual({ stable: 15, horses: 6, staff: 18, discount: 4, total: 35 });

    const moneyBefore = s.money;
    advanceDay(s, 1);
    expect(s.money).toBe(moneyBefore - 35);
  });

  it('跨日扣费与明细 total 一致，金钱不会为负', () => {
    const s = createNewGame();
    s.money = 5;
    advanceDay(s, 1);
    expect(s.money).toBe(0);
    expect(s.totals.spent).toBe(5);
    advanceDay(s, 1);
    expect(s.money).toBe(0);
    expect(Number.isFinite(s.money)).toBe(true);
  });

  it('购买升级：扣款、等级、容量、满级与余额不足（[SYS] §6.5）', () => {
    const s = createNewGame();
    s.money = 5000;
    expect(getStableCapacity(s)).toBe(3);
    expect(getUpgradeCost(s, 'stable_expand')).toBe(420);

    const r1 = buyUpgrade(s, 'stable_expand');
    expect(r1.ok).toBe(true);
    expect(r1.upgradeLevel).toBe(1);
    expect(s.money).toBe(5000 - 420);
    expect(s.upgrades.stable_expand).toBe(1);
    expect(s.totals.spent).toBe(420);
    expect(getStableCapacity(s)).toBe(5);
    expect(getUpgradeCost(s, 'stable_expand')).toBe(760);

    expect(buyUpgrade(s, 'stable_expand').ok).toBe(true); // -760
    expect(getStableCapacity(s)).toBe(7);
    expect(buyUpgrade(s, 'stable_expand').ok).toBe(true); // -1300
    expect(getStableCapacity(s)).toBe(9);
    expect(getUpgradeCost(s, 'stable_expand')).toBeNull();

    const before = clone(s);
    const rMax = buyUpgrade(s, 'stable_expand');
    expect(rMax.ok).toBe(false);
    expect(rMax.error).toBe('max_level');
    expect(s).toEqual(before);

    const rUnknown = buyUpgrade(s, 'nope');
    expect(rUnknown.ok).toBe(false);
    expect(rUnknown.error).toBe('not_found');
    expect(s).toEqual(before);

    const poor = createNewGame();
    poor.money = 100;
    const beforePoor = clone(poor);
    const rPoor = buyUpgrade(poor, 'breeding_lab');
    expect(rPoor.ok).toBe(false);
    expect(rPoor.error).toBe('insufficient_funds');
    expect(poor).toEqual(beforePoor);
  });

  it('雇佣员工：扣雇佣费、不可重复、校验顺序', () => {
    const s = createNewGame();
    expect(hireStaff(s, 'trainer').ok).toBe(true); // -180
    expect(s.money).toBe(STARTING_MONEY - 180);
    expect(s.staff).toHaveLength(1);
    expect(s.staff[0]).toMatchObject({
      id: 'trainer',
      name: '青岚',
      role: 'trainer',
      roleName: '教练',
      wagePerDay: 30,
      hiredOnDay: 1,
    });

    const before = clone(s);
    const dup = hireStaff(s, 'trainer');
    expect(dup.ok).toBe(false);
    expect(dup.error).toBe('already_hired');
    expect(s).toEqual(before);

    const unknown = hireStaff(s, 'wizard');
    expect(unknown.ok).toBe(false);
    expect(unknown.error).toBe('not_found');
    expect(s).toEqual(before);

    const poor = createNewGame();
    poor.money = 50;
    const beforePoor = clone(poor);
    expect(hireStaff(poor, 'trainer').error).toBe('insufficient_funds');
    expect(poor).toEqual(beforePoor);
  });

  it('马工跨日自动照料：对照无员工组属性更高', () => {
    const control = createNewGame(7);
    const staffed = createNewGame(7);
    expect(hireStaff(staffed, 'stablehand').ok).toBe(true);
    expect(getDailyUpkeep(staffed)).toBe(18 + 18);

    advanceDay(control, 1);
    advanceDay(staffed, 1);

    const a = control.horses[0];
    const b = staffed.horses[0];
    expect(b.stats.cleanliness).toBeGreaterThan(a.stats.cleanliness + 10);
    expect(b.stats.hoof).toBeGreaterThan(a.stats.hoof + 8);
    expect(b.stats.mood).toBeGreaterThan(a.stats.mood);
    expect(control.money).toBe(STARTING_MONEY - 18);
    expect(staffed.money).toBe(STARTING_MONEY - 100 - 36);
  });

  it('教练：训练收益 ×1.2 且每日可多训练一次', () => {
    const plain = createNewGame(11);
    const coached = createNewGame(11);
    coached.money = 2000;
    expect(hireStaff(coached, 'trainer').ok).toBe(true);

    expect(getTrainingSessionsMax(plain)).toBe(2);
    expect(getTrainingSessionsMax(coached)).toBe(3);

    forceLuckyRng(plain, 10);
    forceLuckyRng(coached, 10);
    const beforePlain = plain.horses[0].stats.muscle;
    const beforeCoached = coached.horses[0].stats.muscle;
    expect(trainHorse(plain, 'h1', 'strength').ok).toBe(true);
    expect(trainHorse(coached, 'h1', 'strength').ok).toBe(true);
    const gainPlain = plain.horses[0].stats.muscle - beforePlain; // 3.0
    const gainCoached = coached.horses[0].stats.muscle - beforeCoached; // 3.0 * 1.2 = 3.6
    expect(gainPlain).toBeCloseTo(3, 6);
    expect(gainCoached).toBeCloseTo(3.6, 6);
    expect(gainCoached).toBeGreaterThan(gainPlain);

    // 教练允许第三次训练
    expect(trainHorse(plain, 'h1', 'courage').ok).toBe(true);
    expect(trainHorse(plain, 'h1', 'stamina').error).toBe('daily_limit');
    expect(trainHorse(coached, 'h1', 'courage').ok).toBe(true);
    expect(trainHorse(coached, 'h1', 'stamina').ok).toBe(true);
  });

  it('兽医：每日健康加成并概率自动治疗；医疗费 ×0.6', () => {
    const s = createNewGame(5);
    expect(hireStaff(s, 'vet').ok).toBe(true);
    expect(getMedicalCost(s, 'scrape')).toBe(12); // 20 * 0.6
    expect(getMedicalCost(s, 'saddle_sore')).toBe(18); // 30 * 0.6

    const control = createNewGame(5);
    const vet = createNewGame(5);
    expect(hireStaff(vet, 'vet').ok).toBe(true);
    control.horses[0].conditions = ['scrape'];
    vet.horses[0].conditions = ['scrape'];
    advanceDay(control, 1);
    advanceDay(vet, 1);
    expect(vet.horses[0].stats.health).toBeGreaterThan(control.horses[0].stats.health);

    // 自动治疗：找到一个当日被治愈的种子（45% 概率）
    let curedFound = false;
    for (let seed = 1; seed <= 40 && !curedFound; seed++) {
      const t = createNewGame(seed);
      t.money = 5000;
      hireStaff(t, 'vet');
      t.horses[0].conditions = ['saddle_sore'];
      advanceDay(t, 1);
      if (!t.horses[0].conditions.includes('saddle_sore')) curedFound = true;
    }
    expect(curedFound).toBe(true);
  });

  it('马市：价格 600/520/220，购买扣款、库存唯一、马位上限、id 不冲突（[SYS] §6.6）', () => {
    const s = createNewGame();
    const offers = getMarketOffers(s);
    expect(offers.map((o) => o.id)).toEqual(['offer_songfeng', 'offer_moonlight', 'offer_pebble']);
    expect(offers.map((o) => o.price)).toEqual([600, 520, 220]);
    expect(offers.every((o) => o.canBuy)).toBe(true);

    const r1 = buyHorse(s, 'offer_songfeng');
    expect(r1.ok).toBe(true);
    expect(r1.moneyDelta).toBe(-600);
    expect(s.money).toBe(1200 - 600);
    expect(s.horses).toHaveLength(2);
    expect(r1.newHorse?.id).toBe('h2');
    expect(r1.newHorse?.name).toBe('松风');
    expect(r1.newHorse?.sex).toBe('stallion');
    expect(s.market.purchased).toEqual(['offer_songfeng']);

    const before = clone(s);
    expect(buyHorse(s, 'offer_songfeng').error).toBe('already_purchased');
    expect(s).toEqual(before);
    expect(buyHorse(s, 'unknown').error).toBe('not_found');
    expect(s).toEqual(before);

    expect(buyHorse(s, 'offer_moonlight').ok).toBe(true); // -520 -> 80, 3 horses = capacity 3
    expect(s.money).toBe(80);
    expect(s.horses).toHaveLength(3);
    expect(s.horses[2].id).toBe('h3');
    expect(s.horses[2].sex).toBe('mare');

    const fullBefore = clone(s);
    const full = buyHorse(s, 'offer_pebble');
    expect(full.ok).toBe(false);
    expect(full.error).toBe('stable_full');
    expect(s).toEqual(fullBefore);

    s.money = 2000;
    expect(buyUpgrade(s, 'stable_expand').ok).toBe(true); // capacity 5
    expect(getStableCapacity(s)).toBe(5);
    expect(buyHorse(s, 'offer_pebble').ok).toBe(true);
    expect(s.horses).toHaveLength(4);
    expect(s.horses[3].id).toBe('h4');
    expect(s.horses[3].sex).toBe('foal');

    const poor = createNewGame();
    poor.money = 100;
    const beforePoor = clone(poor);
    expect(buyHorse(poor, 'offer_songfeng').error).toBe('insufficient_funds');
    expect(poor).toEqual(beforePoor);
  });

  it('卖马：估值 447 / 582 / 515 / 168，无买卖套利；不能卖最后一匹；伤病贬值', () => {
    const s = createNewGame();
    const before = clone(s);
    const last = sellHorse(s, 'h1');
    expect(last.ok).toBe(false);
    expect(last.error).toBe('last_horse');
    expect(s).toEqual(before);

    // 晚霞：base 120 + 94*2.2 + 242*0.6 = 472; * (0.7+0.3*0.82)=446.512 -> 447
    expect(getHorseSaleValue(s.horses[0])).toBe(447);

    const offerMap = Object.fromEntries(MARKET_OFFERS.map((o) => [o.id, o]));
    expect(getHorseSaleValue(offerMap.offer_songfeng.horse)).toBe(582);
    expect(getHorseSaleValue(offerMap.offer_moonlight.horse)).toBe(515);
    expect(getHorseSaleValue(offerMap.offer_pebble.horse)).toBe(168);
    // 价格 ≥ 卖价，无套利
    for (const o of MARKET_OFFERS) {
      expect(getHorseSaleValue(o.horse)).toBeLessThanOrEqual(o.price);
    }

    expect(buyHorse(s, 'offer_songfeng').ok).toBe(true);
    const stallion = getHorse(s, 'h2') as Horse;
    const value = getHorseSaleValue(stallion);
    expect(value).toBe(582);

    stallion.conditions = ['scrape'];
    expect(getHorseSaleValue(stallion)).toBe(value - 40);
    stallion.conditions = [];

    const moneyBefore = s.money;
    const r = sellHorse(s, 'h2');
    expect(r.ok).toBe(true);
    expect(r.moneyDelta).toBe(value);
    expect(s.money).toBe(moneyBefore + value);
    expect(s.horses.map((h) => h.id)).toEqual(['h1']);
    expect(s.totals.earned).toBe(value);

    const after = clone(s);
    expect(careAction(s, 'h2', 'feed').error).toBe('not_found');
    expect(sellHorse(s, 'h2').error).toBe('not_found');
    expect(s).toEqual(after);
  });

  it('路线发现与图书馆查询可用', () => {
    const s = createNewGame();
    expect(getDiscoveredRoutes(s).map((r) => r.id)).toEqual(['route_forest_path']);
    advanceDay(s, 18);
    expect(getDiscoveredRoutes(s).map((r) => r.id)).toEqual([
      'route_forest_path',
      'route_creek_valley',
      'route_windbell_ridge',
    ]);
    expect(getUnlockedLibraryEntries(s).length).toBeGreaterThan(0);
  });
});

// ────────────────────────────────────────────────────────────
// 6. 训练
// ────────────────────────────────────────────────────────────

describe('训练 trainHorse', () => {
  it('力量训练：按公式提升力量并扣除费用与状态', () => {
    const s = createNewGame();
    forceLuckyRng(s);
    const h = s.horses[0];
    const r = trainHorse(s, 'h1', 'strength');
    expect(r.ok).toBe(true);
    // 3.4 * dim(1) * (0.65+0.35*0.76) * (0.6+0.4*0.82) * 1.05 = 3.034… -> 3.0
    expect(h.stats.muscle).toBe(35);
    expect(r.statDeltas).toEqual({
      muscle: 3,
      mood: -7,
      cleanliness: -4,
      hoof: -2,
      health: -1.5,
    });
    expect(h.stats.mood).toBe(69);
    expect(h.stats.cleanliness).toBe(64);
    expect(h.stats.hoof).toBe(58);
    expect(h.stats.health).toBe(80.5);
    expect(s.money).toBe(STARTING_MONEY - 8);
    expect(h.trainedToday).toBe(1);
    expect(r.moneyDelta).toBe(-8);
    expect(s.totals.spent).toBe(8);
    // 训练不消耗时钟小时
    expect(s.hour).toBe(8);
  });

  it('勇气与耐力训练分别提升 courage / stamina', () => {
    const a = createNewGame();
    forceLuckyRng(a);
    const ra = trainHorse(a, 'h1', 'courage');
    expect(ra.ok).toBe(true);
    expect(a.horses[0].stats.courage).toBe(28 + 2.9);
    expect(a.horses[0].stats.courage).toBeLessThanOrEqual(100);
    expect(a.money).toBe(STARTING_MONEY - 9);

    const b = createNewGame();
    forceLuckyRng(b);
    const rb = trainHorse(b, 'h1', 'stamina');
    expect(rb.ok).toBe(true);
    expect(b.horses[0].stats.stamina).toBe(34 + 3);
  });

  it('每日训练次数上限，跨日重置', () => {
    const s = createNewGame();
    forceLuckyRng(s, 20);
    expect(trainHorse(s, 'h1', 'strength').ok).toBe(true);
    expect(trainHorse(s, 'h1', 'courage').ok).toBe(true);
    const before = clone(s);
    const third = trainHorse(s, 'h1', 'stamina');
    expect(third.ok).toBe(false);
    expect(third.error).toBe('daily_limit');
    expect(s).toEqual(before);

    advanceDay(s, 1);
    expect(s.horses[0].trainedToday).toBe(0);
    forceLuckyRng(s, 4);
    expect(trainHorse(s, 'h1', 'stamina').ok).toBe(true);
  });

  it('幼驹 / 有伤 / 未知活动 / 未知马安全失败且状态不变（不消费随机数）', () => {
    const s = createNewGame();
    const h = s.horses[0];

    h.sex = 'foal';
    const foalBefore = clone(s);
    expect(trainHorse(s, 'h1', 'strength').error).toBe('foal');
    expect(s).toEqual(foalBefore);
    h.sex = 'mare';

    h.conditions = ['scrape'];
    const condBefore = clone(s);
    expect(trainHorse(s, 'h1', 'strength').error).toBe('condition');
    expect(s).toEqual(condBefore);
    h.conditions = [];

    const before = clone(s);
    expect(trainHorse(s, 'h1', 'fly').error).toBe('unknown_activity');
    expect(s).toEqual(before);
    expect(trainHorse(s, 'nope', 'strength').error).toBe('not_found');
    expect(s).toEqual(before);
  });

  it('零资金保底：钱不够也能训练，有多少扣多少（[SYS] §6.8）', () => {
    const s = createNewGame();
    forceLuckyRng(s);
    s.money = 2;
    const r = trainHorse(s, 'h1', 'strength');
    expect(r.ok).toBe(true);
    expect(r.moneyDelta).toBe(-2);
    expect(s.money).toBe(0);
    expect(s.totals.spent).toBe(2);
    expect(s.horses[0].stats.muscle).toBe(35);

    // 身无分文也可继续训练（次日重置次数）
    advanceDay(s, 1);
    for (const x of s.horses) x.conditions = [];
    forceLuckyRng(s, 4);
    const r0 = trainHorse(s, 'h1', 'strength');
    expect(r0.ok).toBe(true);
    expect(r0.moneyDelta).toBe(0);
    expect(s.money).toBe(0);
  });

  it('潜力上限：剩余不足 0.25 时拒绝；超过潜力一半后边际递减', () => {
    const s = createNewGame();
    forceLuckyRng(s, 20);
    const h = s.horses[0];

    // 晚霞 muscle 60 / pot 78：dim = 18/39 = 0.4615，增益 3.4*0.4615*0.9825*0.98*1.05 = 1.586 -> 1.6
    h.stats.muscle = 60;
    h.stats.mood = 95;
    h.stats.health = 95;
    h.stats.cleanliness = 80;
    const rMid = trainHorse(s, 'h1', 'strength');
    expect(rMid.ok).toBe(true);
    expect(h.stats.muscle).toBe(61.6);

    // 剩余 1 点：dim 触底 0.10，增益 0.3
    h.trainedToday = 0;
    h.stats.muscle = 77;
    h.stats.mood = 95;
    h.stats.health = 95;
    h.stats.cleanliness = 80;
    const rNear = trainHorse(s, 'h1', 'strength');
    expect(rNear.ok).toBe(true);
    expect(h.stats.muscle).toBe(77.3);

    // 达到潜力上限后拒绝
    h.stats.muscle = h.potential.muscle;
    const before = clone(s);
    const cap = trainHorse(s, 'h1', 'strength');
    expect(cap.ok).toBe(false);
    expect(cap.error).toBe('potential_cap');
    expect(s).toEqual(before);
  });

  it('接近上限的松风（84/86）单次增益约 0.3', () => {
    const s = createNewGame();
    s.money = 2000;
    expect(buyHorse(s, 'offer_songfeng').ok).toBe(true);
    const sf = getHorse(s, 'h2') as Horse;
    sf.stats.muscle = 84;
    sf.stats.mood = 95;
    sf.stats.health = 95;
    sf.stats.cleanliness = 80;
    forceLuckyRng(s, 4);
    const r = trainHorse(s, 'h2', 'strength');
    expect(r.ok).toBe(true);
    expect(sf.stats.muscle).toBe(84.3);
  });

  it('心情 / 健康 / 洁净与训练场升级影响训练增益', () => {
    const low = createNewGame();
    forceLuckyRng(low, 20);
    const lh = low.horses[0];
    lh.stats.cleanliness = 10;
    lh.stats.mood = 20;
    const rl = trainHorse(low, 'h1', 'strength');
    expect(rl.ok).toBe(true);
    // 3.4 * 1 * (0.65+0.35*0.2) * 0.928 * 0.8 * 1.05 = 1.908 -> 1.9
    expect(lh.stats.muscle).toBe(32 + 1.9);

    const ring = createNewGame();
    ring.money = 2000;
    expect(buyUpgrade(ring, 'training_ring').ok).toBe(true);
    forceLuckyRng(ring);
    trainHorse(ring, 'h1', 'strength');
    // 3.0347 * 1.12 = 3.3988 -> 3.4
    expect(ring.horses[0].stats.muscle).toBe(32 + 3.4);
  });

  it('鞍具室降低训练伤病风险（同一种子对照）', () => {
    let compared = false;
    for (let seed = 1; seed <= 200 && !compared; seed++) {
      const plain = createNewGame(seed);
      const tack = createNewGame(seed);
      tack.money = 5000;
      buyUpgrade(tack, 'tack_room');
      for (const st of [plain, tack]) {
        const h = st.horses[0];
        h.stats.cleanliness = 35;
        h.stats.hoof = 25;
        h.stats.health = 100;
        h.stats.mood = 100;
      }
      const a = trainHorse(plain, 'h1', 'strength');
      const b = trainHorse(tack, 'h1', 'strength');
      if (a.conditionsAdded && b.ok && !b.conditionsAdded) {
        compared = true;
      }
    }
    expect(compared).toBe(true);
  });
});

// ────────────────────────────────────────────────────────────
// 7. 比赛
// ────────────────────────────────────────────────────────────

describe('比赛 enterCompetition', () => {
  it('参加场地障碍赛新秀杯：报名费、奖金、名次、记录与马匹消耗正确', () => {
    const s = createNewGame(12345);
    const before = clone(s);
    const r = enterCompetition(s, 'h1', 'sj_beginner');
    expect(r.ok).toBe(true);
    expect(r.eventId).toBe('sj_beginner');
    expect(r.eventName).toBe(COMPETITION_EVENTS.sj_beginner.name);
    expect(r.horseId).toBe('h1');
    expect(r.entryFee).toBe(20);
    expect(r.score).toBeGreaterThan(0);
    expect(Number.isFinite(r.score)).toBe(true);
    expect(r.rivals).toHaveLength(5);
    expect(r.totalEntrants).toBe(6);
    expect(r.placement).toBeGreaterThanOrEqual(1);
    expect(r.placement).toBeLessThanOrEqual(6);
    expect(r.rivals[0].score).toBeGreaterThanOrEqual(r.rivals[4].score);

    const prizes = COMPETITION_EVENTS.sj_beginner.prizes;
    expect(prizes).toEqual([110, 60, 30]);
    const expectedPrize = r.placement <= 3 ? prizes[r.placement - 1] : 0;
    expect(r.prize).toBe(expectedPrize);
    expect(r.net).toBe(expectedPrize - 20);
    expect(r.moneyDelta).toBe(expectedPrize - 20);
    expect(s.money).toBe(before.money - 20 + expectedPrize);
    expect(s.totals.competitions).toBe(1);
    expect(s.totals.wins).toBe(r.placement === 1 ? 1 : 0);
    expect(s.competitionLog).toHaveLength(1);
    expect(s.competitionLog[0]).toMatchObject({
      eventId: 'sj_beginner',
      horseId: 'h1',
      placement: r.placement,
      score: r.score,
    });

    const h = s.horses[0];
    expect(h.lastCompetedDay).toBe(1);
    expect(h.stats.cleanliness).toBe(60);
    expect(h.stats.hoof).toBe(56);
    expect(h.stats.health).toBe(80);
    if (r.addedCondition) {
      expect(r.addedCondition).toBe('scrape');
      expect(h.conditions).toContain('scrape');
    } else {
      expect(h.conditions).toEqual([]);
    }
  });

  it('同一天不能重复参赛；跨日恢复资格', () => {
    const s = createNewGame(77);
    forceLuckyRng(s, 16);
    expect(enterCompetition(s, 'h1', 'sj_beginner').ok).toBe(true);
    s.horses[0].conditions = [];
    const before = clone(s);
    const again = enterCompetition(s, 'h1', 'sj_beginner');
    expect(again.ok).toBe(false);
    expect(again.error).toBe('rest');
    expect(again.score).toBe(0);
    expect(again.placement).toBe(0);
    expect(again.prize).toBe(0);
    expect(again.rivals).toEqual([]);
    expect(s).toEqual(before);
    expect(s.money).toBe(before.money); // 报名费只扣一次

    advanceDay(s, 1);
    s.horses[0].conditions = [];
    forceLuckyRng(s, 16);
    const next = enterCompetition(s, 'h1', 'sj_beginner');
    expect(next.ok).toBe(true);
    expect(s.competitionLog).toHaveLength(2);
  });

  it('不满足资格时失败且状态完全不变（不扣费、不消费随机数）', () => {
    const cases: { name: string; mutate: (s: GameState) => void; eventId: string; error: string }[] = [
      { name: '幼驹', mutate: (s) => (s.horses[0].sex = 'foal'), eventId: 'sj_beginner', error: 'foal' },
      { name: '有伤病', mutate: (s) => s.horses[0].conditions.push('scrape'), eventId: 'sj_beginner', error: 'condition' },
      { name: '属性不足', mutate: (s) => (s.horses[0].stats.muscle = 5), eventId: 'sj_beginner', error: 'min_stats' },
      { name: '中级年龄不足', mutate: (s) => (s.horses[0].ageDays = 10), eventId: 'sj_intermediate', error: 'min_age' },
      { name: '未知赛事', mutate: () => undefined, eventId: 'nope', error: 'not_found' },
    ];
    for (const c of cases) {
      const s = createNewGame(3);
      c.mutate(s);
      const before = clone(s);
      const r = enterCompetition(s, 'h1', c.eventId);
      expect(r.ok, c.name).toBe(false);
      expect(r.error, c.name).toBe(c.error);
      expect(s, c.name).toEqual(before);
    }

    // 二级赛事报名费不足：严格校验（不适用零资金保底）
    const s = createNewGame(3);
    s.horses[0].stats.muscle = 40;
    s.horses[0].stats.courage = 40;
    s.horses[0].stats.stamina = 40;
    s.money = 10;
    const before = clone(s);
    const poor = enterCompetition(s, 'h1', 'sj_intermediate');
    expect(poor.ok).toBe(false);
    expect(poor.error).toBe('insufficient_funds');
    expect(s).toEqual(before);

    const missing = enterCompetition(createNewGame(3), 'nope', 'sj_beginner');
    expect(missing.ok).toBe(false);
    expect(missing.error).toBe('not_found');
  });

  it('零资金保底：1 级赛事 money=0 也可报名，有多少付多少（[SYS] §6.8）', () => {
    const s = createNewGame(31);
    const h = s.horses[0];
    h.stats.muscle = 100;
    h.stats.courage = 100;
    h.stats.stamina = 100;
    h.stats.health = 100;
    h.stats.mood = 100;
    s.money = 0;
    const r = enterCompetition(s, 'h1', 'sj_beginner');
    expect(r.ok).toBe(true);
    expect(r.placement).toBe(1);
    expect(r.entryFee).toBe(0);
    expect(r.prize).toBe(110);
    expect(r.net).toBe(110);
    expect(r.moneyDelta).toBe(110);
    expect(s.money).toBe(110);
    expect(s.totals.spent).toBe(0);
    expect(s.totals.earned).toBe(110);
  });

  it('同一种子克隆后比赛结果完全一致（可复现）', () => {
    const a = createNewGame(555);
    const b = clone(a);
    const ra = enterCompetition(a, 'h1', 'xc_beginner');
    const rb = enterCompetition(b, 'h1', 'xc_beginner');
    expect(ra.ok).toBe(true);
    expect(rb).toEqual(ra);
    expect(a).toEqual(b);
  });

  it('能力更强的马成绩更高、名次不差于弱马（同一随机序列）', () => {
    const strong = createNewGame(9);
    const weak = createNewGame(9);
    strong.horses[0].stats.muscle = 90;
    strong.horses[0].stats.courage = 90;
    strong.horses[0].stats.stamina = 90;
    strong.horses[0].stats.health = 95;
    strong.horses[0].stats.mood = 95;
    weak.horses[0].stats.muscle = 21;
    weak.horses[0].stats.courage = 21;
    weak.horses[0].stats.stamina = 21;
    weak.horses[0].stats.health = 95;
    weak.horses[0].stats.mood = 95;
    const sameRng = 987654;
    strong.rngState = sameRng;
    weak.rngState = sameRng;

    const rs = enterCompetition(strong, 'h1', 'sj_beginner');
    const rw = enterCompetition(weak, 'h1', 'sj_beginner');
    expect(rs.ok).toBe(true);
    expect(rw.ok).toBe(true);
    expect(rs.score).toBeGreaterThan(rw.score);
    expect(rs.placement).toBeLessThanOrEqual(rw.placement);
  });

  it('两种赛事按各自权重计分（场地障碍偏力量，越野偏耐力）', () => {
    const sj = createNewGame(42);
    const xc = createNewGame(42);
    sj.rngState = 1000;
    xc.rngState = 1000;
    const rsj = enterCompetition(sj, 'h1', 'sj_beginner');
    const rxc = enterCompetition(xc, 'h1', 'xc_beginner');
    // 晚霞 32/28/34：sj = .45*32 + .35*28 + .2*34 = 31.0；xc = .25*32 + .3*28 + .45*34 = 31.7
    expect(rsj.breakdown?.statScore).toBe(31);
    expect(rxc.breakdown?.statScore).toBe(31.7);
    // wellness = (0.6*82 + 0.4*76)/100 = 0.796；form = 0.8 + 0.2*0.796 = 0.9592 -> 0.959
    expect(rsj.breakdown?.wellness).toBe(0.796);
    expect(rsj.breakdown?.formMultiplier).toBe(0.959);
  });

  it('极强马匹稳定夺冠，奖金与状态结算正确', () => {
    const s = createNewGame(31);
    const h = s.horses[0];
    h.stats.muscle = 100;
    h.stats.courage = 100;
    h.stats.stamina = 100;
    h.stats.health = 100;
    h.stats.mood = 100;
    h.stats.cleanliness = 100;
    h.stats.hoof = 100;
    const moneyBefore = s.money;
    const r = enterCompetition(s, 'h1', 'sj_beginner');
    expect(r.ok).toBe(true);
    expect(r.placement).toBe(1);
    expect(r.prize).toBe(110);
    expect(r.net).toBe(110 - 20);
    expect(s.money).toBe(moneyBefore + 110 - 20);
    expect(s.totals.wins).toBe(1);
    // 晚霞 gentle+curious 没有障碍加分，教练无
    expect(r.breakdown?.traitBonus).toBe(0);
    expect(r.breakdown?.staffBonus).toBe(0);
    // 冠军心情 +12（截断到 100）、洁净 -8、蹄 -4、健康 -2
    expect(h.stats.mood).toBe(100);
    expect(h.stats.cleanliness).toBe(92);
    expect(h.stats.hoof).toBe(96);
    expect(h.stats.health).toBe(98);
    expect(r.message).toContain('冠军');
  });

  it('成绩不佳时没有奖金（最低属性马必垫底）', () => {
    const s = createNewGame(88);
    const h = s.horses[0];
    h.stats.muscle = 20;
    h.stats.courage = 18;
    h.stats.stamina = 20;
    h.stats.health = 60;
    h.stats.mood = 0;
    const r = enterCompetition(s, 'h1', 'sj_beginner');
    expect(r.ok).toBe(true);
    // 即使随机 +4，成绩也低于最低对手 30-9=21
    expect(r.placement).toBe(6);
    expect(r.prize).toBe(0);
    expect(r.net).toBe(-20);
    expect(h.stats.mood).toBe(0); // 已在下限
    expect(r.message).toContain('下次继续加油');
  });

  it('越野赛有概率造成擦伤（固定随机序列可控）', () => {
    // 随机消费顺序：randomDelta(1) + 5 名对手 ×2 = 11 次，第 12 次（下标 11）为擦伤判定
    const s = createNewGame(100);
    let state: number | null = null;
    for (let v = 1; v < 500000 && state === null; v++) {
      const probe = { rngState: v };
      const draws: number[] = [];
      for (let i = 0; i < 12; i++) draws.push(nextRandom(probe));
      if (draws[11] < 0.01) state = v;
    }
    expect(state).not.toBeNull();
    s.rngState = state as number;
    const r = enterCompetition(s, 'h1', 'xc_beginner');
    expect(r.ok).toBe(true);
    expect(r.addedCondition).toBe('scrape');
    expect(s.horses[0].conditions).toContain('scrape');

    // 多次采样确认擦伤确实会发生
    let scraped = false;
    for (let seed = 1; seed <= 100 && !scraped; seed++) {
      const t = createNewGame(seed);
      const h = t.horses[0];
      h.stats.cleanliness = 100;
      h.stats.hoof = 100;
      h.stats.health = 100;
      h.stats.mood = 100;
      const res = enterCompetition(t, 'h1', 'xc_beginner');
      if (res.ok && res.addedCondition === 'scrape') scraped = true;
    }
    expect(scraped).toBe(true);
  });

  it('教练提供比赛成绩 +2；沉稳 / 勇敢分别加成场地障碍 / 越野', () => {
    const plain = createNewGame(12);
    const coached = createNewGame(12);
    coached.money = 2000;
    expect(hireStaff(coached, 'trainer').ok).toBe(true);
    plain.rngState = 2222;
    coached.rngState = 2222;
    const a = enterCompetition(plain, 'h1', 'sj_beginner');
    const b = enterCompetition(coached, 'h1', 'sj_beginner');
    expect(b.breakdown?.staffBonus).toBe(2);
    expect(a.breakdown?.staffBonus).toBe(0);
    expect(b.score).toBeCloseTo(a.score + 2, 1);

    // 松风（brave + steady）：场地障碍 +3（steady）、越野 +3（brave）
    const sf = createNewGame(13);
    sf.money = 2000;
    expect(buyHorse(sf, 'offer_songfeng').ok).toBe(true);
    sf.rngState = 3333;
    const sj = enterCompetition(sf, 'h2', 'sj_beginner');
    expect(sj.breakdown?.traitBonus).toBe(3);
    sf.rngState = 3333;
    sf.horses[1].lastCompetedDay = 0;
    sf.horses[1].conditions = [];
    const xc = enterCompetition(sf, 'h2', 'xc_beginner');
    expect(xc.breakdown?.traitBonus).toBe(3);
  });

  it('比赛成绩不产生 NaN / 负奖金 / 越界状态', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const s = createNewGame(seed);
      const r = enterCompetition(s, 'h1', seed % 2 === 0 ? 'sj_beginner' : 'xc_beginner');
      expect(r.ok).toBe(true);
      expect(Number.isFinite(r.score)).toBe(true);
      expect(r.score).toBeGreaterThanOrEqual(0);
      expect(r.placement).toBeGreaterThanOrEqual(1);
      expect(r.placement).toBeLessThanOrEqual(6);
      expect(r.prize).toBeGreaterThanOrEqual(0);
      for (const value of Object.values(s.horses[0].stats)) {
        expect(Number.isFinite(value)).toBe(true);
        expect(value).toBeGreaterThanOrEqual(0);
        expect(value).toBeLessThanOrEqual(100);
      }
      expect(s.money).toBeGreaterThanOrEqual(0);
    }
  });
});

// ────────────────────────────────────────────────────────────
// 8. 繁育与遗传
// ────────────────────────────────────────────────────────────

describe('繁育预览与繁育', () => {
  it('未建繁育实验室时只显示可能范围，且预览无副作用', () => {
    const s = setupBreeding({ lab: false });
    const before = clone(s);
    const p = previewBreeding(s, 'h1', 'h2');
    expect(p.ok).toBe(true);
    expect(p.canBreed).toBe(true);
    expect(p.detailed).toBe(false);
    expect(p.fee).toBe(BREEDING_FEE);
    expect(p.fee).toBe(90);
    expect(p.damName).toBe('晚霞');
    expect(p.sireName).toBe('松风');
    // 晚霞 ee Aa crcr × 松风 Ee Aa crcr：栗色 50%、骝色 37.5%、墨黑 12.5%
    expect(p.possibleCoats).toEqual(['chestnut', 'bay', 'black']);
    expect(p.possibleMarkings).toEqual(['star', 'blaze', 'socks', 'stockings']);
    expect(p.possibleTraits).toContain('gentle');
    expect(p.possibleTraits).toContain('brave');
    expect(p.possibleTraits).toContain('hardy');
    expect(p.coatProbabilities).toEqual([]);
    expect(p.markingProbabilities).toEqual([]);
    expect(p.traitProbabilities).toEqual([]);
    expect(p.potentialRange).toBeNull();
    expect(p.expectedStats).toBeNull();
    expect(p.sampleOutcomes).toEqual([]);
    expect(p.blockers).toEqual([]);
    expect(s).toEqual(before);
    expect(s.rngState).toBe(before.rngState);
  });

  it('建造繁育实验室后显示精确概率、潜力范围与示例组合（[SYS] §5.8）', () => {
    const s = setupBreeding({ lab: true });
    const before = clone(s);
    const p = previewBreeding(s, 'h1', 'h2');
    expect(p.ok).toBe(true);
    expect(p.detailed).toBe(true);

    const sumCoat = p.coatProbabilities.reduce((sum, c) => sum + c.probability, 0);
    expect(sumCoat).toBeCloseTo(1, 2);
    const coatMap = Object.fromEntries(p.coatProbabilities.map((c) => [c.coat, c.probability]));
    expect(coatMap.chestnut).toBeCloseTo(0.5, 4);
    expect(coatMap.bay).toBeCloseTo(0.375, 4);
    expect(coatMap.black).toBeCloseTo(0.125, 4);
    expect(p.coatProbabilities.map((c) => c.coat)).toEqual(p.possibleCoats);

    // 父本 face FF × 母本 Ff → 星斑 50% / 流星 50%；母本 Ll × 父本 LL → 白袜 50% / 长白袜 50%
    const markMap = Object.fromEntries(p.markingProbabilities.map((m) => [m.marking, m.probability]));
    expect(markMap.star).toBeCloseTo(0.5, 4);
    expect(markMap.blaze).toBeCloseTo(0.5, 4);
    expect(markMap.socks).toBeCloseTo(0.5, 4);
    expect(markMap.stockings).toBeCloseTo(0.5, 4);

    // 性格：父母各 65% 传 1 个、12% 新变异；hardy/spirited 仅能靠变异（约 2%）
    expect(p.possibleTraits).toEqual(['gentle', 'spirited', 'brave', 'steady', 'curious', 'hardy']);
    const traitMap = Object.fromEntries(p.traitProbabilities.map((t) => [t.trait, t.probability]));
    for (const t of ['gentle', 'curious', 'brave', 'steady']) {
      expect(traitMap[t]).toBeGreaterThan(0.25);
      expect(traitMap[t]).toBeLessThanOrEqual(1);
    }
    for (const t of ['spirited', 'hardy']) {
      expect(traitMap[t]).toBeGreaterThan(0);
      expect(traitMap[t]).toBeLessThan(0.1);
    }
    const traitDist = computeTraitDistribution(s.horses[0].traits, s.horses[1].traits);
    expect(traitDist.reduce((sum, d) => sum + d.probability, 0)).toBeCloseTo(1, 2);

    // 潜力范围：muscle mean 80.5 -> [72, 89]；courage 83.05 -> [75, 92]；stamina 81.35 -> [73, 90]
    expect(p.potentialRange).toEqual({
      muscle: [72, 89],
      courage: [75, 92],
      stamina: [73, 90],
    });
    expect(p.expectedStats).toEqual({ muscle: 9, courage: 9, stamina: 9 });
    expect(p.sampleOutcomes.length).toBeGreaterThan(0);
    expect(p.sampleOutcomes.length).toBeLessThanOrEqual(8);
    const sumSample = p.sampleOutcomes.reduce((sum, o) => sum + o.probability, 0);
    expect(sumSample).toBeLessThanOrEqual(1.001);
    for (const o of p.sampleOutcomes) {
      expect(p.possibleCoats).toContain(o.coat);
      for (const m of o.markings) expect(p.possibleMarkings).toContain(m);
    }

    expect(s).toEqual(before);
    expect(s.rngState).toBe(before.rngState);
  });

  it('亲本不存在时返回完整结构、兜底毛色为 chestnut', () => {
    const s = setupBreeding({ lab: false });
    const p = previewBreeding(s, 'nope', 'h2');
    expect(p.ok).toBe(false);
    expect(p.canBreed).toBe(false);
    expect(p.blockers.length).toBeGreaterThan(0);
    expect(p.damId).toBe('nope');
    expect(p.damCoat).toBe('chestnut');
    expect(p.sireCoat).toBe('bay');
    expect(p.possibleCoats).toEqual([]);
    expect(p.potentialRange).toBeNull();
    expect(p.fee).toBe(90);
  });

  it('繁育成功：扣费、幼驹入厩、字段与遗传约束正确', () => {
    const s = setupBreeding({ lab: true });
    s.day = 5;
    const preview = previewBreeding(s, 'h1', 'h2');
    const moneyBefore = s.money;
    const r = breedHorses(s, 'h1', 'h2');
    expect(r.ok).toBe(true);
    expect(r.moneyDelta).toBe(-BREEDING_FEE);
    expect(s.money).toBe(moneyBefore - BREEDING_FEE);
    expect(s.totals.foals).toBe(1);
    expect(s.horses).toHaveLength(3);
    expect(s.horses.map((h) => h.id)).toEqual(['h1', 'h2', 'h3']);

    const foal = r.newHorse as Horse;
    expect(foal).toBeDefined();
    expect(s.horses[2]).toEqual(foal);
    expect(foal.id).toBe('h3');
    expect(foal.name).not.toBe('晚霞');
    expect(foal.name).not.toBe('松风');
    expect(NAME_POOL).toContain(foal.name);
    expect(foal.sex).toBe('foal');
    expect(['mare', 'stallion']).toContain(foal.biologicalSex);
    expect(foal.ageDays).toBe(0);
    expect(foal.generation).toBe(2);
    expect(foal.bornOnDay).toBe(5);
    expect(foal.conditions).toEqual([]);
    expect(foal.pedigree).toEqual({ sireId: 'h2', damId: 'h1', sireName: '松风', damName: '晚霞' });
    expect(preview.possibleCoats).toContain(foal.coat);
    for (const m of foal.markings) expect(preview.possibleMarkings).toContain(m);
    expect(foal.traits.length).toBeGreaterThan(0);
    expect(foal.traits.length).toBeLessThanOrEqual(3);
    for (const t of foal.traits) expect(preview.possibleTraits).toContain(t);
    expect(foal.stats.health).toBe(88);
    expect(foal.stats.cleanliness).toBe(85);
    expect(foal.stats.hoof).toBe(82);
    expect(foal.stats.mood).toBe(74);
    for (const key of ['muscle', 'courage', 'stamina'] as const) {
      expect(Number.isFinite(foal.stats[key])).toBe(true);
      expect(foal.stats[key]).toBeGreaterThanOrEqual(0);
      expect(foal.stats[key]).toBeLessThanOrEqual(20);
      expect(Math.abs(foal.stats[key] - preview.expectedStats![key])).toBeLessThanOrEqual(2);
      const range = preview.potentialRange![key];
      expect(foal.potential[key]).toBeGreaterThanOrEqual(range[0]);
      expect(foal.potential[key]).toBeLessThanOrEqual(range[1]);
      expect(foal.potential[key]).toBeGreaterThanOrEqual(50);
      expect(foal.potential[key]).toBeLessThanOrEqual(100);
    }
    // 毛色 / 白斑由基因型决定
    expect(foal.coat).toBe(coatFromGenotype(foal.genotype));
    expect(foal.markings).toEqual(markingsFromGenotype(foal.genotype));
    // 母马进入休养期
    expect(s.horses[0].breedingCooldownUntilDay).toBe(5 + BREEDING_COOLDOWN_DAYS);
    expect(s.journal[s.journal.length - 1].kind).toBe('breeding');
  });

  it('同一种子克隆后繁育结果完全一致；不同种子允许不同', () => {
    const a = setupBreeding({ lab: true });
    const b = clone(a);
    const ra = breedHorses(a, 'h1', 'h2');
    const rb = breedHorses(b, 'h1', 'h2');
    expect(ra.ok).toBe(true);
    expect(rb).toEqual(ra);
    expect(a).toEqual(b);

    const signatures = new Set<string>();
    for (let seed = 1; seed <= 8; seed++) {
      const t = setupBreeding({ lab: true, money: 5000 });
      t.rngState = seed;
      t.seed = seed;
      const r = breedHorses(t, 'h1', 'h2');
      expect(r.ok).toBe(true);
      const f = r.newHorse as Horse;
      signatures.add(
        `${f.coat}|${f.markings.join(',')}|${f.traits.join(',')}|${f.biologicalSex}|${f.potential.muscle}/${f.potential.courage}/${f.potential.stamina}`,
      );
    }
    expect(signatures.size).toBeGreaterThan(1);
  });

  it('母马休养期冷却、马厩满员、资金不足均拒绝且不扣费', () => {
    const s = setupBreeding({ lab: false, money: 5000 }); // capacity 3
    const r1 = breedHorses(s, 'h1', 'h2');
    expect(r1.ok).toBe(true);
    expect(s.horses).toHaveLength(3);
    expect(s.horses[0].breedingCooldownUntilDay).toBe(1 + BREEDING_COOLDOWN_DAYS);

    // 冷却中（同时马厩已满，但冷却先报）
    const before = clone(s);
    const pCooldown = previewBreeding(s, 'h1', 'h2');
    expect(pCooldown.ok).toBe(false);
    expect(pCooldown.blockers.some((b) => b.includes('休养'))).toBe(true);
    expect(pCooldown.blockers.some((b) => b.includes('马厩已满'))).toBe(true);
    const rCooldown = breedHorses(s, 'h1', 'h2');
    expect(rCooldown.ok).toBe(false);
    expect(rCooldown.error).toBe('cooldown');
    expect(s).toEqual(before);

    // 清除冷却但马厩已满
    s.horses[0].breedingCooldownUntilDay = 0;
    const fullBefore = clone(s);
    const rFull = breedHorses(s, 'h1', 'h2');
    expect(rFull.ok).toBe(false);
    expect(rFull.error).toBe('stable_full');
    expect(s).toEqual(fullBefore);

    // 资金不足（零资金保底不适用于繁育）
    const poor = setupBreeding({ lab: false, money: 5000 });
    poor.money = BREEDING_FEE - 1;
    const poorBefore = clone(poor);
    const rPoor = breedHorses(poor, 'h1', 'h2');
    expect(rPoor.ok).toBe(false);
    expect(rPoor.error).toBe('insufficient_funds');
    expect(poor).toEqual(poorBefore);
    expect(previewBreeding(poor, 'h1', 'h2').ok).toBe(false);
  });

  it('冷却结束后可以再次繁育（扩建马厩后）', () => {
    const s = setupBreeding({ lab: false, expand: true, money: 5000 }); // capacity 5
    expect(breedHorses(s, 'h1', 'h2').ok).toBe(true);
    expect(s.horses[0].breedingCooldownUntilDay).toBe(1 + BREEDING_COOLDOWN_DAYS);

    advanceDay(s, BREEDING_COOLDOWN_DAYS - 1);
    for (const h of s.horses) h.conditions = [];
    s.horses[0].stats.health = 90;
    s.horses[1].stats.health = 90;
    const stillCooldown = breedHorses(s, 'h1', 'h2');
    expect(stillCooldown.ok).toBe(false);
    expect(stillCooldown.error).toBe('cooldown');

    advanceDay(s, 1);
    for (const h of s.horses) h.conditions = [];
    s.horses[0].stats.health = 90;
    s.horses[1].stats.health = 90;
    const ok = breedHorses(s, 'h1', 'h2');
    expect(ok.ok).toBe(true);
    expect(s.horses).toHaveLength(4);
  });

  it('非法配对：存在性 / 同性 / 同一匹 / 幼驹 / 有伤 / 体弱均失败且状态不变', () => {
    const s = setupBreeding({ lab: true, money: 5000 });
    const before = clone(s);

    expect(previewBreeding(s, 'nope', 'h2').ok).toBe(false);
    expect(breedHorses(s, 'nope', 'h2').ok).toBe(false);
    expect(previewBreeding(s, 'h1', 'nope').ok).toBe(false);
    expect(breedHorses(s, 'h1', 'nope').ok).toBe(false);
    expect(s).toEqual(before);

    const same = breedHorses(s, 'h1', 'h1');
    expect(same.ok).toBe(false);
    expect(same.error).toBe('same_horse');
    expect(previewBreeding(s, 'h1', 'h1').blockers.some((b) => b.includes('同一匹马'))).toBe(true);
    expect(s).toEqual(before);

    const wrongDam = breedHorses(s, 'h2', 'h1');
    expect(wrongDam.ok).toBe(false);
    expect(wrongDam.error).toBe('not_mare');
    expect(s).toEqual(before);

    s.horses[0].conditions = ['scrape'];
    const condBefore = clone(s);
    expect(previewBreeding(s, 'h1', 'h2').ok).toBe(false);
    const condRes = breedHorses(s, 'h1', 'h2');
    expect(condRes.ok).toBe(false);
    expect(condRes.error).toBe('condition');
    expect(s).toEqual(condBefore);
    s.horses[0].conditions = [];

    s.horses[0].stats.health = 20;
    const weakBefore = clone(s);
    const weak = breedHorses(s, 'h1', 'h2');
    expect(weak.ok).toBe(false);
    expect(weak.error).toBe('unhealthy');
    expect(s).toEqual(weakBefore);
    s.horses[0].stats.health = 90;

    const foal = clone(s.horses[0]);
    foal.id = 'h9';
    foal.name = '小马驹';
    foal.sex = 'foal';
    foal.biologicalSex = 'mare';
    foal.breedingCooldownUntilDay = 0;
    s.horses.push(foal);
    const foalBefore = clone(s);
    const foalRes = breedHorses(s, 'h9', 'h2');
    expect(foalRes.ok).toBe(false);
    expect(foalRes.error).toBe('not_mare');
    expect(s).toEqual(foalBefore);
  });

  it('近亲规则：直系与全同胞禁止（inbred），半同胞允许但幼驹潜力 -4', () => {
    // 直系：父女（松风 h2 × 其幼驹 h3）
    const s = setupBreeding({ lab: true, expand: true, money: 5000 }); // capacity 5
    const born = breedHorses(s, 'h1', 'h2');
    expect(born.ok).toBe(true);
    const foal = born.newHorse as Horse; // h3，pedigree sireId h2, damId h1
    s.horses[0].breedingCooldownUntilDay = 0; // 清掉母马冷却，专测近亲
    foal.sex = 'stallion';
    foal.biologicalSex = 'stallion';
    foal.ageDays = 30;
    foal.conditions = [];
    foal.stats.health = 90;
    s.horses[0].conditions = [];
    s.horses[0].stats.health = 90;
    s.horses[1].conditions = [];
    s.horses[1].stats.health = 90;

    const directPreview = previewBreeding(s, 'h1', foal.id);
    expect(directPreview.ok).toBe(false);
    expect(directPreview.blockers.some((b) => b.includes('直系'))).toBe(true);
    const directBefore = clone(s);
    const directRes = breedHorses(s, 'h1', foal.id);
    expect(directRes.ok).toBe(false);
    expect(directRes.error).toBe('inbred');
    expect(s).toEqual(directBefore);
    // 反向：女儿做母本 × 父亲 h2
    const foalMare = clone(foal);
    foalMare.id = 'h9';
    foalMare.name = '小闺女';
    foalMare.sex = 'mare';
    foalMare.biologicalSex = 'mare';
    s.horses.push(foalMare);
    const revBefore = clone(s);
    const revRes = breedHorses(s, 'h9', 'h2');
    expect(revRes.ok).toBe(false);
    expect(revRes.error).toBe('inbred');
    expect(s).toEqual(revBefore);

    // 全同胞：手工构造同父同母的一母一公
    const t = setupBreeding({ lab: true, expand: true, money: 5000 }); // capacity 5, 已有 h1 h2
    const sis = clone(t.horses[0]);
    sis.id = 'h10';
    sis.name = '甲';
    sis.pedigree = { sireId: 'p1', damId: 'm1', sireName: '父', damName: '母' };
    const bro = clone(t.horses[0]);
    bro.id = 'h11';
    bro.name = '乙';
    bro.sex = 'stallion';
    bro.biologicalSex = 'stallion';
    bro.pedigree = { sireId: 'p1', damId: 'm1', sireName: '父', damName: '母' };
    t.horses.push(sis, bro);
    expect(t.horses.length).toBeLessThanOrEqual(getStableCapacity(t));
    const fullPreview = previewBreeding(t, 'h10', 'h11');
    expect(fullPreview.ok).toBe(false);
    expect(fullPreview.blockers.some((b) => b.includes('同胞'))).toBe(true);
    const fullBefore = clone(t);
    const fullRes = breedHorses(t, 'h10', 'h11');
    expect(fullRes.ok).toBe(false);
    expect(fullRes.error).toBe('inbred');
    expect(t).toEqual(fullBefore);
  });

  it('半同胞：允许繁育，潜力区间与实际潜力各 -4（下限 50）', () => {
    const s = setupBreeding({ lab: true, expand: true, money: 5000 }); // capacity 5，已有 h1 h2
    const mare = clone(s.horses[0]); // 晚霞模板：pot 78/80/84
    mare.id = 'h10';
    mare.name = '甲';
    mare.pedigree = { sireId: 'p1', damId: 'm1', sireName: '父', damName: '母一' };
    const stallion = clone(s.horses[1]); // 松风模板：pot 86/90/82
    stallion.id = 'h11';
    stallion.name = '乙';
    stallion.sex = 'stallion';
    stallion.biologicalSex = 'stallion';
    stallion.pedigree = { sireId: 'p1', damId: 'm2', sireName: '父', damName: '母二' };
    s.horses.push(mare, stallion);
    expect(s.horses.length).toBe(4);
    expect(getStableCapacity(s)).toBe(5);

    const p = previewBreeding(s, 'h10', 'h11');
    expect(p.ok).toBe(true);
    expect(p.canBreed).toBe(true);
    expect(p.blockers).toEqual([]);
    expect(p.message).toContain('血缘较近');
    expect(p.message).toContain('4 点');
    // 正常范围 [72,89]/[75,92]/[73,90] 各 -4
    expect(p.potentialRange).toEqual({
      muscle: [68, 85],
      courage: [71, 88],
      stamina: [69, 86],
    });

    const moneyBefore = s.money;
    const r = breedHorses(s, 'h10', 'h11');
    expect(r.ok).toBe(true);
    expect(r.message).toContain('血缘较近');
    expect(s.money).toBe(moneyBefore - BREEDING_FEE);
    const foal = r.newHorse as Horse;
    for (const key of ['muscle', 'courage', 'stamina'] as const) {
      const range = p.potentialRange![key];
      expect(foal.potential[key]).toBeGreaterThanOrEqual(range[0]);
      expect(foal.potential[key]).toBeLessThanOrEqual(range[1]);
      expect(foal.potential[key]).toBeGreaterThanOrEqual(50);
    }
    // 血缘减益后仍保留父母潜力信息
    expect(foal.pedigree).toEqual({ sireId: 'h11', damId: 'h10', sireName: '乙', damName: '甲' });
  });
});

// ────────────────────────────────────────────────────────────
// 9. 遗传规则单元测试
// ────────────────────────────────────────────────────────────

describe('遗传规则', () => {
  it('基因型 → 毛色映射覆盖全部 8 种毛色', () => {
    expect(coatFromGenotype(geno('ee', 'Aa', 'crcr'))).toBe('chestnut');
    expect(coatFromGenotype(geno('Ee', 'Aa', 'crcr'))).toBe('bay');
    expect(coatFromGenotype(geno('EE', 'AA', 'crcr'))).toBe('bay');
    expect(coatFromGenotype(geno('Ee', 'aa', 'crcr'))).toBe('black');
    expect(coatFromGenotype(geno('ee', 'aa', 'Crcr'))).toBe('palomino');
    expect(coatFromGenotype(geno('Ee', 'Aa', 'Crcr'))).toBe('buckskin');
    expect(coatFromGenotype(geno('ee', 'aa', 'CrCr'))).toBe('cremello');
    expect(coatFromGenotype(geno('Ee', 'Aa', 'CrCr'))).toBe('perlino');
    expect(coatFromGenotype(geno('Ee', 'aa', 'Crcr'))).toBe('smoky_black');
    expect(coatFromGenotype(geno('ee', 'aa', 'CrCr'))).toBe('cremello');
    expect(Object.keys(COATS).length).toBe(8);
  });

  it('基因型 → 白斑映射：面部与腿部独立、顺序固定', () => {
    expect(markingsFromGenotype(geno('ee', 'aa', 'crcr', 'ff', 'll'))).toEqual([]);
    expect(markingsFromGenotype(geno('ee', 'aa', 'crcr', 'Ff', 'll'))).toEqual(['star']);
    expect(markingsFromGenotype(geno('ee', 'aa', 'crcr', 'FF', 'll'))).toEqual(['blaze']);
    expect(markingsFromGenotype(geno('ee', 'aa', 'crcr', 'ff', 'Ll'))).toEqual(['socks']);
    expect(markingsFromGenotype(geno('ee', 'aa', 'crcr', 'ff', 'LL'))).toEqual(['stockings']);
    expect(markingsFromGenotype(geno('ee', 'aa', 'crcr', 'Ff', 'LL'))).toEqual(['star', 'stockings']);
  });

  it('毛色分布：纯合亲本、单基因分离、奶油稀释不完全显性', () => {
    expect(computeCoatDistribution(geno('ee', 'aa', 'crcr'), geno('ee', 'aa', 'crcr'))).toEqual([
      { coat: 'chestnut', probability: 1 },
    ]);

    const bayBlack = computeCoatDistribution(geno('EE', 'Aa', 'crcr'), geno('EE', 'aa', 'crcr'));
    const map1 = Object.fromEntries(bayBlack.map((c) => [c.coat, c.probability]));
    expect(map1.bay).toBeCloseTo(0.5, 6);
    expect(map1.black).toBeCloseTo(0.5, 6);
    expect(bayBlack.reduce((s, c) => s + c.probability, 0)).toBeCloseTo(1, 6);

    const paloChest = computeCoatDistribution(geno('ee', 'aa', 'Crcr'), geno('ee', 'aa', 'crcr'));
    const map2 = Object.fromEntries(paloChest.map((c) => [c.coat, c.probability]));
    expect(map2.palomino).toBeCloseTo(0.5, 6);
    expect(map2.chestnut).toBeCloseTo(0.5, 6);

    const creamCross = computeCoatDistribution(geno('ee', 'aa', 'Crcr'), geno('ee', 'aa', 'Crcr'));
    const map3 = Object.fromEntries(creamCross.map((c) => [c.coat, c.probability]));
    expect(map3.chestnut).toBeCloseTo(0.25, 6);
    expect(map3.palomino).toBeCloseTo(0.5, 6);
    expect(map3.cremello).toBeCloseTo(0.25, 6);

    // 晚霞 × 松风：chestnut 0.50 / bay 0.375 / black 0.125
    const mix = computeCoatDistribution(
      geno('ee', 'Aa', 'crcr', 'Ff', 'Ll'),
      geno('Ee', 'Aa', 'crcr', 'FF', 'LL'),
    );
    const mapMix = Object.fromEntries(mix.map((c) => [c.coat, c.probability]));
    expect(mapMix.chestnut).toBeCloseTo(0.5, 4);
    expect(mapMix.bay).toBeCloseTo(0.375, 4);
    expect(mapMix.black).toBeCloseTo(0.125, 4);
    expect(mix.reduce((s, c) => s + c.probability, 0)).toBeCloseTo(1, 3);
  });

  it('白斑分布：不完全显性 + 独立分配', () => {
    const face = computeMarkingPresence(
      geno('ee', 'aa', 'crcr', 'Ff', 'll'),
      geno('ee', 'aa', 'crcr', 'Ff', 'll'),
    );
    const fm = Object.fromEntries(face.map((m) => [m.marking, m.probability]));
    expect(fm.star).toBeCloseTo(0.5, 6);
    expect(fm.blaze).toBeCloseTo(0.25, 6);
    expect(fm.socks).toBe(0);

    const legs = computeMarkingPresence(
      geno('ee', 'aa', 'crcr', 'ff', 'Ll'),
      geno('ee', 'aa', 'crcr', 'ff', 'Ll'),
    );
    const lm = Object.fromEntries(legs.map((m) => [m.marking, m.probability]));
    expect(lm.socks).toBeCloseTo(0.5, 6);
    expect(lm.stockings).toBeCloseTo(0.25, 6);
    expect(lm.star).toBe(0);

    const dist = computeMarkingsDistribution(
      geno('ee', 'aa', 'crcr', 'Ff', 'Ll'),
      geno('ee', 'aa', 'crcr', 'Ff', 'Ll'),
    );
    expect(dist.reduce((s, d) => s + d.probability, 0)).toBeCloseTo(1, 3);
    const none = dist.find((d) => d.markings.length === 0);
    expect(none?.probability).toBeCloseTo(1 / 16, 3);
    const starSocks = dist.find((d) => d.markings.join(',') === 'star,socks');
    expect(starSocks?.probability).toBeCloseTo(0.25, 3);
  });

  it('性格分布：父母遗传 + 12% 新变异，概率和为 1', () => {
    const dist = computeTraitDistribution(['gentle', 'curious'], ['brave', 'steady']);
    const sum = dist.reduce((s, d) => s + d.probability, 0);
    expect(sum).toBeCloseTo(1, 2);
    for (const d of dist) {
      expect(d.traits.length).toBeGreaterThan(0);
      expect(d.traits.length).toBeLessThanOrEqual(3);
      expect(d.traits).toEqual(sortTraits(d.traits));
    }
    const presence = Object.fromEntries(
      computeTraitPresence(['gentle', 'curious'], ['brave', 'steady']).map((p) => [p.trait, p.probability]),
    );
    // 继承概率 0.65×0.5=0.325 起，叠加兜底/变异后超过 0.3；hardy/spirited 仅靠变异，约 0.02
    for (const t of ['gentle', 'curious', 'brave', 'steady']) {
      expect(presence[t]).toBeGreaterThan(0.3);
      expect(presence[t]).toBeLessThanOrEqual(1);
    }
    for (const t of ['hardy', 'spirited']) {
      expect(presence[t]).toBeGreaterThan(0);
      expect(presence[t]).toBeLessThan(0.1);
    }

    // 双亲无性格时也能从全池抽到一个
    const emptyDist = computeTraitDistribution([], []);
    expect(emptyDist.reduce((s, d) => s + d.probability, 0)).toBeCloseTo(1, 2);
    expect(emptyDist.every((d) => d.traits.length === 1)).toBe(true);
  });

  it('实际掷骰：子代等位基因来自双亲，且分布与理论一致', () => {
    const dam = geno('ee', 'Aa', 'crcr', 'Ff', 'Ll');
    const sire = geno('Ee', 'Aa', 'Crcr', 'FF', 'LL');
    const rng = makeRng(42);
    const counts: Record<string, number> = {};
    for (let i = 0; i < 400; i++) {
      const child = rollOffspringGenotype(dam, sire, rng);
      expect(['Ee', 'ee']).toContain(child.e);
      expect(['AA', 'Aa', 'aa']).toContain(child.a);
      expect(['Crcr', 'crcr']).toContain(child.cr);
      expect(['FF', 'Ff']).toContain(child.face);
      expect(['LL', 'Ll']).toContain(child.legs);
      const key = `${child.e}/${child.a}/${child.cr}/${child.face}/${child.legs}`;
      counts[key] = (counts[key] ?? 0) + 1;
      expect(COATS[coatFromGenotype(child)]).toBeDefined();
      expect(Array.isArray(markingsFromGenotype(child))).toBe(true);
    }
    const eEe = Object.entries(counts)
      .filter(([k]) => k.startsWith('Ee/'))
      .reduce((s, [, n]) => s + n, 0);
    expect(eEe / 400).toBeGreaterThan(0.4);
    expect(eEe / 400).toBeLessThan(0.6);
  });

  it('实际性格掷骰：结果非空、不重复、按固定顺序排序', () => {
    const rng = makeRng(7);
    const counts: Record<string, number> = {};
    for (let i = 0; i < 300; i++) {
      const traits = rollInheritedTraits(['gentle', 'curious'], ['brave', 'steady'], rng);
      expect(traits.length).toBeGreaterThan(0);
      expect(traits.length).toBeLessThanOrEqual(3);
      expect(new Set(traits).size).toBe(traits.length);
      expect(traits).toEqual(sortTraits(traits));
      const key = traits.join(',');
      counts[key] = (counts[key] ?? 0) + 1;
    }
    expect(Object.keys(counts).length).toBeGreaterThan(1);
  });

  it('潜力与出生能力：区间可预测、数值有限且不越界', () => {
    expect(potentialRangeFor(78, 86)).toEqual([72, 89]);
    expect(potentialRangeFor(50, 50)).toEqual([50, 62]);
    expect(potentialRangeFor(100, 100)).toEqual([87, 100]);
    const rng = makeRng(99);
    for (let i = 0; i < 100; i++) {
      const p = rollPotential(78, 86, rng);
      expect(Number.isInteger(p)).toBe(true);
      expect(p).toBeGreaterThanOrEqual(72);
      expect(p).toBeLessThanOrEqual(89);
      const b = rollBirthStat(32, 46, rng);
      expect(Number.isInteger(b)).toBe(true);
      expect(b).toBeGreaterThanOrEqual(8);
      expect(b).toBeLessThanOrEqual(10);
    }
    expect(expectedBirthStat(32, 46)).toBe(9);
    expect(expectedBirthStat(28, 54)).toBe(9);
    expect(expectedBirthStat(34, 42)).toBe(9);
  });

  it('概率分布是纯函数（重复调用结果一致）', () => {
    const a = computeCoatDistribution(geno('ee', 'Aa', 'crcr'), geno('Ee', 'Aa', 'Crcr'));
    const b = computeCoatDistribution(geno('ee', 'Aa', 'crcr'), geno('Ee', 'Aa', 'Crcr'));
    expect(a).toEqual(b);
  });
});

// ────────────────────────────────────────────────────────────
// 10. 存档序列化 / 反序列化
// ────────────────────────────────────────────────────────────

function playSampleSequence(s: GameState): void {
  careAction(s, 'h1', 'feed');
  careAction(s, 'h1', 'groom');
  careAction(s, 'h1', 'hoof');
  forceLuckyRng(s, 20);
  expect(trainHorse(s, 'h1', 'strength').ok).toBe(true);
  expect(buyHorse(s, 'offer_songfeng').ok).toBe(true);
  expect(buyUpgrade(s, 'training_ring').ok).toBe(true);
  expect(hireStaff(s, 'stablehand').ok).toBe(true);
  tickHour(s, 3);
  advanceDay(s, 1);
}

describe('存档 serialize / deserialize', () => {
  it('序列化后反序列化与原文深度相等，并可继续游玩', () => {
    const s = createNewGame(2024);
    playSampleSequence(s);
    const raw = serialize(s);
    const parsed = JSON.parse(raw) as { version: number; state: GameState };
    expect(parsed.version).toBe(SAVE_VERSION);
    expect(parsed.state).toEqual(s);

    const loaded = deserialize(raw);
    expect(loaded).toEqual(s);
    expect(loaded).not.toBe(s);
    expect(loaded.horses[0]).not.toBe(s.horses[0]);

    const a = clone(s);
    const b = clone(loaded);
    for (const st of [a, b]) {
      careAction(st, 'h1', 'hoof');
      forceLuckyRng(st, 6);
      expect(trainHorse(st, 'h2', 'strength').ok).toBe(true);
      advanceDay(st, 2);
    }
    expect(serialize(a)).toBe(serialize(b));
  });

  it('确定性：同一种子 + 同一操作序列，序列化结果完全一致', () => {
    const a = createNewGame(777);
    const b = createNewGame(777);
    playSampleSequence(a);
    playSampleSequence(b);
    expect(serialize(a)).toBe(serialize(b));

    const c = createNewGame(778);
    playSampleSequence(c);
    expect(serialize(c)).not.toBe(serialize(a));
  });

  it('损坏 / 版本不兼容 / 结构缺失的存档抛出对应 SaveError', () => {
    const s = createNewGame();

    const expectCode = (raw: string, code: string) => {
      try {
        deserialize(raw);
        throw new Error('应当抛出 SaveError');
      } catch (error) {
        expect(error).toBeInstanceOf(SaveError);
        expect((error as SaveError).code).toBe(code);
      }
    };

    expectCode('', 'parse');
    expectCode('not-json', 'parse');
    expectCode('[]', 'invalid');
    expectCode('null', 'invalid');
    expectCode(JSON.stringify({ version: 2, state: s }), 'version');
    expectCode(JSON.stringify({ state: s }), 'version');
    expectCode(JSON.stringify({ version: SAVE_VERSION, state: { ...s, version: 99 } }), 'version');
    expectCode(JSON.stringify({ version: SAVE_VERSION, state: { ...s, horses: 'oops' } }), 'invalid');
    expectCode(JSON.stringify({ version: SAVE_VERSION, state: { ...s, money: 'a lot' } }), 'invalid');
    expectCode(JSON.stringify({ version: SAVE_VERSION, state: { ...s, money: -5 } }), 'invalid');
    expectCode(JSON.stringify({ version: SAVE_VERSION, state: { ...s, hour: 24 } }), 'invalid');
    expectCode(
      JSON.stringify({ version: SAVE_VERSION, state: { ...s, horses: [{ id: 'x', name: 'y' }] } }),
      'invalid',
    );
    expectCode(JSON.stringify({ version: SAVE_VERSION }), 'invalid');

    try {
      deserialize('{bad');
    } catch (error) {
      expect((error as SaveError).message.length).toBeGreaterThan(0);
      expect((error as SaveError).name).toBe('SaveError');
    }
  });
});

// ────────────────────────────────────────────────────────────
// 11. 内容数据完整性
// ────────────────────────────────────────────────────────────

describe('内容数据完整性', () => {
  it('毛色、白斑、性格、训练、赛事、升级、员工、市场数据字段完整', () => {
    expect(Object.keys(COATS)).toHaveLength(8);
    for (const coat of Object.values(COATS)) {
      expect(coat.name.length).toBeGreaterThan(0);
      expect(coat.palette.body).toMatch(/^#[0-9A-Fa-f]{6}$/);
      expect(Object.keys(coat.palette).length).toBeGreaterThanOrEqual(5);
    }
    expect(Object.keys(MARKINGS)).toEqual(['star', 'blaze', 'socks', 'stockings']);
    expect(Object.keys(TRAITS)).toEqual(['gentle', 'spirited', 'brave', 'steady', 'curious', 'hardy']);

    expect(Object.keys(TRAINING_ACTIVITIES)).toEqual(['strength', 'courage', 'stamina']);
    expect(TRAINING_ACTIVITY_LIST).toHaveLength(3);
    for (const act of Object.values(TRAINING_ACTIVITIES)) {
      expect(act.baseGain).toBeGreaterThan(0);
      expect(['muscle', 'courage', 'stamina']).toContain(act.stat);
    }

    expect(Object.keys(COMPETITION_EVENTS)).toHaveLength(6);
    expect(COMPETITION_EVENT_LIST).toHaveLength(6);
    for (const ev of Object.values(COMPETITION_EVENTS)) {
      expect(ev.weights.muscle + ev.weights.courage + ev.weights.stamina).toBeCloseTo(1, 6);
      expect(ev.prizes[0]).toBeGreaterThan(ev.prizes[1]);
      expect(ev.prizes[1]).toBeGreaterThan(ev.prizes[2]);
      expect(ev.entryFee).toBeGreaterThan(0);
      expect(ev.rivalCount).toBeGreaterThanOrEqual(5);
      expect(ev.rivalSpread).toBeGreaterThan(0);
    }

    expect(UPGRADE_LIST).toHaveLength(6);
    expect(STAFF_LIST).toHaveLength(3);
    expect(MARKET_OFFERS).toHaveLength(3);
    expect(NAME_POOL.length).toBeGreaterThanOrEqual(30);
    expect(new Set(NAME_POOL).size).toBe(NAME_POOL.length);
    expect(MARKET_OFFERS.find((o) => o.id === 'offer_songfeng')?.price).toBe(600);
    expect(MARKET_OFFERS.find((o) => o.id === 'offer_moonlight')?.price).toBe(520);
    expect(MARKET_OFFERS.find((o) => o.id === 'offer_pebble')?.price).toBe(220);
  });
});
