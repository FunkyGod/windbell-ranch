import type { Horse } from '../sim/types';

/**
 * 开局母马模板：晚霞（栗色，星斑 + 白袜，性格温顺、好奇）
 * createNewGame 时会深拷贝该模板。
 * 初始马厩容量 3，马市中另有松风（种公马）/ 月光（母马）/ 小石头（幼驹）。
 */
export const STARTER_MARE: Horse = {
  id: 'h1',
  name: '晚霞',
  sex: 'mare',
  biologicalSex: 'mare',
  ageDays: 900,
  coat: 'chestnut',
  markings: ['star', 'socks'],
  genotype: { e: 'ee', a: 'Aa', cr: 'crcr', face: 'Ff', legs: 'Ll' },
  stats: {
    health: 82,
    cleanliness: 68,
    hoof: 60,
    mood: 76,
    muscle: 32,
    courage: 28,
    stamina: 34,
  },
  potential: { muscle: 78, courage: 80, stamina: 84 },
  conditions: [],
  pedigree: { sireId: null, damId: null, sireName: null, damName: null },
  traits: ['gentle', 'curious'],
  generation: 1,
  bornOnDay: 0,
  breedingCooldownUntilDay: 0,
  lastCompetedDay: 0,
  trainedToday: 0,
  careToday: { feed: 0, groom: 0, hoof: 0, medical: 0 },
};
