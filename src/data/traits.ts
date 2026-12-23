import type { TraitDef, TraitId } from '../sim/types';

/** 性格效果：由模拟层在训练、衰减、比赛中读取（数值对齐 DESIGN_SYSTEMS §5.4） */
export const TRAITS: Record<TraitId, TraitDef> = {
  gentle: {
    id: 'gentle',
    name: '温顺',
    description: '脾气软和，不容易受伤，心情也掉得慢。',
    effects: { conditionRiskMult: 0.8, moodDecayMult: 0.9 },
  },
  spirited: {
    id: 'spirited',
    name: '活泼',
    description: '精力旺盛，学什么都快一点，但心情需要更多陪伴。',
    effects: { trainMult: 1.06, moodDecayMult: 1.1 },
  },
  brave: {
    id: 'brave',
    name: '勇敢',
    description: '越障碍、过溪谷都冲在最前面，勇气训练事半功倍。',
    effects: { statTrainMult: { courage: 1.15 }, crossCountryBonus: 3 },
  },
  steady: {
    id: 'steady',
    name: '沉稳',
    description: '赛场上不慌不忙，场地障碍赛发挥更稳，受伤风险略低。',
    effects: { conditionRiskMult: 0.9, showJumpBonus: 3 },
  },
  curious: {
    id: 'curious',
    name: '好奇',
    description: '对新鲜事物充满兴趣，训练时吸收得更快。',
    effects: { trainMult: 1.05 },
  },
  hardy: {
    id: 'hardy',
    name: '耐劳',
    description: '身体底子好，耐力训练更出色，健康损耗更慢。',
    effects: { statTrainMult: { stamina: 1.15 }, healthDecayMult: 0.9 },
  },
};

export const TRAIT_LIST: TraitDef[] = [
  TRAITS.gentle,
  TRAITS.spirited,
  TRAITS.brave,
  TRAITS.steady,
  TRAITS.curious,
  TRAITS.hardy,
];

export const ALL_TRAIT_IDS: TraitId[] = TRAIT_LIST.map((t) => t.id);
