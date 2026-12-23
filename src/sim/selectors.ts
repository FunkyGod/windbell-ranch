import type {
  GameState,
  Horse,
  LibraryEntry,
  MarketOfferView,
  RouteDiscovery,
  UpkeepBreakdown,
} from './types';
import {
  BASE_STABLE_CAPACITY,
  BASE_TRAINING_SESSIONS_PER_DAY,
  ECONOMY_CONFIG,
  SALE_CONFIG,
  STABLE_CAPACITY_PER_LEVEL,
} from '../data/balance';
import { UPGRADES } from '../data/upgrades';
import { COATS } from '../data/coats';
import { MARKET_OFFERS } from '../data/market';
import { ROUTE_DISCOVERIES } from '../data/routes';
import { LIBRARY_ENTRIES } from '../data/library';
import { hasStaff } from './helpers';

/** 某项升级的当前等级（未购买为 0） */
export function getUpgradeLevel(state: GameState, upgradeId: string): number {
  return state.upgrades[upgradeId] ?? 0;
}

/** 下一级升级价格；已满级或不存在返回 null */
export function getUpgradeCost(state: GameState, upgradeId: string): number | null {
  const def = UPGRADES[upgradeId];
  if (!def) return null;
  const level = getUpgradeLevel(state, upgradeId);
  if (level >= def.maxLevel) return null;
  return def.costs[level] ?? null;
}

/** 当前马厩容量：3 + 2 × 扩建等级（3/5/7/9） */
export function getStableCapacity(state: GameState): number {
  return BASE_STABLE_CAPACITY + STABLE_CAPACITY_PER_LEVEL * getUpgradeLevel(state, 'stable_expand');
}

/** 每匹马每天可训练次数（教练 +1） */
export function getTrainingSessionsMax(state: GameState): number {
  return BASE_TRAINING_SESSIONS_PER_DAY + (hasStaff(state, 'trainer') ? 1 : 0);
}

/** 马匹卖出估值（整数金币，公式对齐 [SYS] §6.7） */
export function getHorseSaleValue(horse: Horse): number {
  const { stats, potential } = horse;
  const statSum = stats.muscle + stats.courage + stats.stamina;
  const potentialSum = potential.muscle + potential.courage + potential.stamina;
  const base =
    SALE_CONFIG.base +
    statSum * SALE_CONFIG.perStatPoint +
    potentialSum * SALE_CONFIG.perPotentialPoint +
    COATS[horse.coat].valueBonus;
  let value = base * (SALE_CONFIG.healthFloor + (SALE_CONFIG.healthWeight * stats.health) / 100);
  if (horse.sex === 'foal') value *= SALE_CONFIG.foalFactor;
  if (horse.ageDays > SALE_CONFIG.oldAgeDays) value *= SALE_CONFIG.oldAgeFactor;
  value -= SALE_CONFIG.conditionPenalty * horse.conditions.length;
  return Math.max(SALE_CONFIG.minValue, Math.round(value));
}

/** 每日维护成本明细（[SYS] §6.9） */
export function getUpkeepBreakdown(state: GameState): UpkeepBreakdown {
  const stableLevel = getUpgradeLevel(state, 'stable_expand');
  const stableBase = ECONOMY_CONFIG.baseStableUpkeep + ECONOMY_CONFIG.upkeepPerStableExpansion * stableLevel;
  const horses = ECONOMY_CONFIG.upkeepPerHorse * state.horses.length;
  const staff = state.staff.reduce((sum, s) => sum + s.wagePerDay, 0);
  const discountRate = getUpgradeLevel(state, 'feed_store') > 0 ? ECONOMY_CONFIG.feedStoreDiscount : 0;
  const discount = Math.round((stableBase + horses) * discountRate);
  const total = Math.max(0, stableBase + horses - discount) + staff;
  return { stable: stableBase, horses, staff, discount, total };
}

/** 每日维护总价 */
export function getDailyUpkeep(state: GameState): number {
  return getUpkeepBreakdown(state).total;
}

/** 市场报价视图（含是否已购、是否买得起、是否还有马位） */
export function getMarketOffers(state: GameState): MarketOfferView[] {
  const capacityOk = state.horses.length < getStableCapacity(state);
  return MARKET_OFFERS.map((offer) => {
    const purchased = state.market.purchased.includes(offer.id);
    const affordable = state.money >= offer.price;
    return {
      id: offer.id,
      horse: offer.horse,
      price: offer.price,
      blurb: offer.blurb,
      purchased,
      affordable,
      capacityOk,
      canBuy: !purchased && affordable && capacityOk,
    };
  });
}

/** 已发现的越野路线 */
export function getDiscoveredRoutes(state: GameState): RouteDiscovery[] {
  return ROUTE_DISCOVERIES.filter(
    (route) =>
      state.day >= route.unlockDay ||
      state.competitionLog.some((record) => record.eventId === route.eventId),
  );
}

/** 已解锁的图书馆条目 */
export function getUnlockedLibraryEntries(state: GameState): LibraryEntry[] {
  return LIBRARY_ENTRIES.filter((entry) => {
    if (entry.unlockDay !== undefined && state.day < entry.unlockDay) return false;
    if (entry.unlockUpgrade !== undefined && getUpgradeLevel(state, entry.unlockUpgrade) <= 0) return false;
    return true;
  });
}
