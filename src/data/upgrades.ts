import type { UpgradeDef } from '../sim/types';
import { BASE_STABLE_CAPACITY, STABLE_CAPACITY_PER_LEVEL } from './balance';

/**
 * 升级项（购买一次或多次，等级从 0 开始）
 * 价格与效果对齐 DESIGN_SYSTEMS §6.5。
 */
export const UPGRADES: Record<string, UpgradeDef> = {
  stable_expand: {
    id: 'stable_expand',
    name: '扩建马厩',
    description: `把破旧的小屋扩建成更宽敞的马厩，每级增加 ${STABLE_CAPACITY_PER_LEVEL} 个马位（初始 ${BASE_STABLE_CAPACITY} 个）。`,
    maxLevel: 3,
    costs: [420, 760, 1300],
    effects: [`容量 +${STABLE_CAPACITY_PER_LEVEL}`, '每日马厩基础维护 +3'],
  },
  breeding_lab: {
    id: 'breeding_lab',
    name: '繁育实验室',
    description: '添置血统档案与毛色基因图谱，繁育前可查看详细的遗传概率与潜力预测。',
    maxLevel: 1,
    costs: [650],
    effects: ['解锁繁育预览的详细遗传概率', '预测幼驹潜力范围与出生能力'],
  },
  training_ring: {
    id: 'training_ring',
    name: '训练场',
    description: '平整的沙地训练场与标准障碍器材，让每次训练都更有成效。',
    maxLevel: 2,
    costs: [380, 700],
    effects: ['每级训练增益 +12%'],
  },
  tack_room: {
    id: 'tack_room',
    name: '鞍具室',
    description: '合身的鞍具与柔软的护具，能减少训练和比赛中的擦伤与鞍伤。',
    maxLevel: 1,
    costs: [340],
    effects: ['训练伤病风险 -40%', '比赛擦伤风险 -25%'],
  },
  feed_store: {
    id: 'feed_store',
    name: '饲料仓',
    description: '干燥通风的草料仓，能囤放更多冬草，减少日常草料开销。',
    maxLevel: 1,
    costs: [300],
    effects: ['马厩基础与草料维护费用 -20%'],
  },
  vet_kit: {
    id: 'vet_kit',
    name: '医疗箱',
    description: '常备的外伤药、绷带与蹄部护理工具，让治疗更省心。',
    maxLevel: 1,
    costs: [280],
    effects: ['治疗费 -30%', '治疗时额外恢复健康 +4'],
  },
};

export const UPGRADE_LIST: UpgradeDef[] = [
  UPGRADES.stable_expand,
  UPGRADES.breeding_lab,
  UPGRADES.training_ring,
  UPGRADES.tack_room,
  UPGRADES.feed_store,
  UPGRADES.vet_kit,
];
