import type { ActionResult, GameState } from './types';
import { UPGRADES } from '../data/upgrades';
import { STAFF_DEFS } from '../data/staff';
import { MARKET_OFFERS } from '../data/market';
import {
  allocateHorseId,
  addJournal,
  cloneHorse,
  ensureUniqueHorseName,
  getHorseIndex,
  resetHorseTransientState,
} from './helpers';
import {
  getHorseSaleValue,
  getStableCapacity,
  getUpgradeCost,
  getUpgradeLevel,
} from './selectors';

/** 购买 / 升级一项设施（[SYS] §6.5：逐级购买） */
export function buyUpgrade(state: GameState, upgradeId: string): ActionResult {
  const def = UPGRADES[upgradeId];
  if (!def) {
    return { ok: false, error: 'not_found', message: '没有找到这个升级项。', upgradeId };
  }
  const level = getUpgradeLevel(state, upgradeId);
  if (level >= def.maxLevel) {
    return {
      ok: false,
      error: 'max_level',
      message: `${def.name}已经升到最高级了。`,
      upgradeId,
      upgradeLevel: level,
    };
  }
  const cost = getUpgradeCost(state, upgradeId);
  if (cost === null) {
    return { ok: false, error: 'max_level', message: `${def.name}已经升到最高级了。`, upgradeId };
  }
  if (state.money < cost) {
    return {
      ok: false,
      error: 'insufficient_funds',
      message: `金钱不足，${def.name}需要 ${cost} 金币。`,
      upgradeId,
    };
  }
  state.money -= cost;
  state.totals.spent += cost;
  state.upgrades[upgradeId] = level + 1;
  addJournal(state, `花费 ${cost} 金币，${def.name}升到了 ${level + 1} 级。`, 'economy');
  return {
    ok: true,
    message: `${def.name}已升级到 ${level + 1} 级！`,
    moneyDelta: -cost,
    upgradeId,
    upgradeLevel: level + 1,
  };
}

/** 雇佣一名员工（[SYS] §6.4，每种最多 1 人） */
export function hireStaff(state: GameState, staffId: string): ActionResult {
  const def = STAFF_DEFS[staffId];
  if (!def) {
    return { ok: false, error: 'not_found', message: '没有找到这位员工。', staffId };
  }
  if (state.staff.some((s) => s.id === staffId)) {
    return {
      ok: false,
      error: 'already_hired',
      message: `${def.roleName}${def.name}已经在马场工作了。`,
      staffId,
    };
  }
  if (state.money < def.hireFee) {
    return {
      ok: false,
      error: 'insufficient_funds',
      message: `金钱不足，雇佣${def.roleName}${def.name}需要 ${def.hireFee} 金币。`,
      staffId,
    };
  }
  state.money -= def.hireFee;
  state.totals.spent += def.hireFee;
  state.staff.push({
    id: def.id,
    name: def.name,
    role: def.role,
    roleName: def.roleName,
    wagePerDay: def.wagePerDay,
    hiredOnDay: state.day,
  });
  addJournal(state, `${def.roleName}${def.name}加入了风铃马场（日薪 ${def.wagePerDay} 金币）。`, 'economy');
  return {
    ok: true,
    message: `${def.roleName}${def.name}加入了风铃马场！`,
    moneyDelta: -def.hireFee,
    staffId,
  };
}

/** 从马市购买一匹马（[SYS] §6.6：校验顺序 存在 → 未购 → 空位 → 金钱） */
export function buyHorse(state: GameState, offerId: string): ActionResult {
  const offer = MARKET_OFFERS.find((o) => o.id === offerId);
  if (!offer) {
    return { ok: false, error: 'not_found', message: '没有找到这匹待售的马。' };
  }
  if (state.market.purchased.includes(offerId)) {
    return { ok: false, error: 'already_purchased', message: `${offer.horse.name}已经被你买回家了。` };
  }
  if (state.horses.length >= getStableCapacity(state)) {
    return {
      ok: false,
      error: 'stable_full',
      message: '马厩已经住满了，先扩建马厩再来接新伙伴吧。',
    };
  }
  if (state.money < offer.price) {
    return {
      ok: false,
      error: 'insufficient_funds',
      message: `金钱不足，买下${offer.horse.name}需要 ${offer.price} 金币。`,
    };
  }
  state.money -= offer.price;
  state.totals.spent += offer.price;
  const horse = cloneHorse(offer.horse);
  horse.id = allocateHorseId(state);
  horse.name = ensureUniqueHorseName(state, horse.name);
  resetHorseTransientState(horse);
  state.horses.push(horse);
  state.market.purchased.push(offerId);
  addJournal(state, `花费 ${offer.price} 金币，把${horse.name}接回了风铃马场。`, 'economy');
  return {
    ok: true,
    message: `${horse.name}来到了风铃马场！`,
    moneyDelta: -offer.price,
    horseId: horse.id,
    horseName: horse.name,
    newHorse: horse,
  };
}

/** 卖出一匹马（[SYS] §6.7：不能卖掉最后一匹） */
export function sellHorse(state: GameState, horseId: string): ActionResult {
  const index = getHorseIndex(state, horseId);
  if (index < 0) {
    return { ok: false, error: 'not_found', message: '没有找到这匹马。', horseId };
  }
  const horse = state.horses[index];
  if (state.horses.length <= 1) {
    return {
      ok: false,
      error: 'last_horse',
      message: '不能卖掉最后一匹马，风铃马场不能没有马儿。',
      horseId,
      horseName: horse.name,
    };
  }
  const value = getHorseSaleValue(horse);
  state.horses.splice(index, 1);
  state.money += value;
  state.totals.earned += value;
  addJournal(state, `你把${horse.name}卖给了邻村的马主，获得 ${value} 金币。`, 'economy');
  return {
    ok: true,
    message: `${horse.name}被新主人接走了，你获得了 ${value} 金币。`,
    horseId,
    horseName: horse.name,
    moneyDelta: value,
  };
}
