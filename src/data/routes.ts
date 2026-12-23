import type { RouteDiscovery } from '../sim/types';

/**
 * 越野路线发现：到达一定天数或在对应越野赛中出赛过即视为发现。
 */
export const ROUTE_DISCOVERIES: RouteDiscovery[] = [
  {
    id: 'route_forest_path',
    name: '林间小径',
    eventId: 'xc_beginner',
    terrain: '松林 · 缓坡',
    description: '马场后山的松林小道，一路有倒木和浅沟，适合刚起步的越野新秀。',
    lore: '外婆以前每天清晨都牵着晚霞来这里散步，松针踩上去软软的。',
    unlockDay: 1,
  },
  {
    id: 'route_creek_valley',
    name: '溪谷穿越',
    eventId: 'xc_intermediate',
    terrain: '溪流 · 碎石坡',
    description: '穿过浅浅的溪谷与碎石坡，考验马匹的耐力与胆量。',
    lore: '夏天溪水最浅的时候，村里孩子会跟着马儿一起踩水。',
    unlockDay: 8,
  },
  {
    id: 'route_windbell_ridge',
    name: '风铃山径',
    eventId: 'xc_advanced',
    terrain: '山脊 · 长坡',
    description: '沿着山脊一路向上，风大的时候能听见远处风铃的回响。',
    lore: '传说风铃马场的名字就来自这条山径——站在山顶，风会把铃声带到很远。',
    unlockDay: 18,
  },
];

export const ROUTE_MAP: Record<string, RouteDiscovery> = Object.fromEntries(
  ROUTE_DISCOVERIES.map((r) => [r.id, r]),
);
