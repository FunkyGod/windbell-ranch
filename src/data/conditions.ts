import type { ConditionDef, ConditionId } from '../sim/types';

export const CONDITION_DEFS: Record<ConditionId, ConditionDef> = {
  saddle_sore: {
    id: 'saddle_sore',
    name: '鞍伤',
    description: '训练或负重磨伤了背部，需要上药并好好休息。',
    treatmentCost: 30,
    severity: 2,
  },
  hoof_abscess: {
    id: 'hoof_abscess',
    name: '蹄脓肿',
    description: '蹄部潮湿感染化脓，走路一瘸一拐，需要尽快处理。',
    treatmentCost: 40,
    severity: 3,
  },
  scrape: {
    id: 'scrape',
    name: '擦伤',
    description: '越野或训练时蹭破了皮，清理上药后很快就会好。',
    treatmentCost: 20,
    severity: 1,
  },
};

export const CONDITION_LIST: ConditionDef[] = [
  CONDITION_DEFS.hoof_abscess,
  CONDITION_DEFS.saddle_sore,
  CONDITION_DEFS.scrape,
];
