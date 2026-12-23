import type { TrainingActivityDef, TrainingActivityId } from '../sim/types';
import { TRAINING_ACTIVITY_ORDER } from './balance';

/**
 * 训练活动（M0 三项：力量 / 勇气 / 耐力），与 DESIGN_SYSTEMS §3.1 一致。
 * id 与 API trainHorse(state, horseId, activity) 的 activity 对应。
 */
export const TRAINING_ACTIVITIES: Record<TrainingActivityId, TrainingActivityDef> = {
  strength: {
    id: 'strength',
    name: '力量训练',
    stat: 'muscle',
    statName: '力量',
    description: '打圈、跨杆与负重练习，增强肌肉与爆发力。',
    baseGain: 3.4,
    cost: 8,
    moodCost: 7,
    cleanlinessCost: 4,
    hoofCost: 2,
    healthCost: 1.5,
    condition: 'saddle_sore',
    conditionBaseChance: 0.11,
  },
  courage: {
    id: 'courage',
    name: '勇气训练',
    stat: 'courage',
    statName: '勇气',
    description: '模拟赛场障碍与声响脱敏，让马儿更自信从容。',
    baseGain: 3.2,
    cost: 9,
    moodCost: 6,
    cleanlinessCost: 4,
    hoofCost: 2,
    healthCost: 1.5,
    condition: 'saddle_sore',
    conditionBaseChance: 0.07,
    altCondition: 'scrape',
    altConditionBaseChance: 0.06,
  },
  stamina: {
    id: 'stamina',
    name: '耐力训练',
    stat: 'stamina',
    statName: '耐力',
    description: '长距离慢跑与坡道练习，提升心肺与持久力。',
    baseGain: 3.4,
    cost: 8,
    moodCost: 7,
    cleanlinessCost: 4,
    hoofCost: 2,
    healthCost: 1.5,
    condition: 'saddle_sore',
    conditionBaseChance: 0.09,
  },
};

export const TRAINING_ACTIVITY_LIST: TrainingActivityDef[] = TRAINING_ACTIVITY_ORDER.map(
  (id) => TRAINING_ACTIVITIES[id],
);
