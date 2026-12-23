import type { CoatId, Genotype, MarkingId, TraitId } from './types';
import { ALL_TRAIT_IDS } from '../data/traits';
import { GENETICS_CONFIG } from '../data/balance';
import { clamp, round4 } from './helpers';

export type LocusKey = keyof Genotype;

/** 五个基因座（顺序固定，保证随机序列可复现） */
export const LOCUS_KEYS: LocusKey[] = ['e', 'a', 'cr', 'face', 'legs'];

/** 每个基因座的 [显性等位基因, 隐性等位基因] */
const LOCUS_ALLELES: Record<LocusKey, [string, string]> = {
  e: ['E', 'e'],
  a: ['A', 'a'],
  cr: ['Cr', 'cr'],
  face: ['F', 'f'],
  legs: ['L', 'l'],
};

/** 把基因型拆成两份等位基因（同态返回两个相同等位基因） */
export function splitGenotype(locus: LocusKey, genotype: string): [string, string] {
  const [dom, rec] = LOCUS_ALLELES[locus];
  const homoDom = dom + dom;
  const homoRec = rec + rec;
  const hetero = dom + rec;
  const heteroRev = rec + dom;
  if (genotype === homoDom) return [dom, dom];
  if (genotype === homoRec) return [rec, rec];
  if (genotype === hetero || genotype === heteroRev) return [dom, rec];
  throw new Error(`无效的基因型 ${locus}: ${genotype}`);
}

/** 由两个等位基因生成规范写法（显性在前） */
export function canonicalPair(locus: LocusKey, x: string, y: string): string {
  const [dom, rec] = LOCUS_ALLELES[locus];
  if (x === y) {
    if (x === dom || x === rec) return x + x;
    throw new Error(`无效的等位基因 ${locus}: ${x}`);
  }
  if ((x === dom && y === rec) || (x === rec && y === dom)) return dom + rec;
  throw new Error(`无效的等位基因组合 ${locus}: ${x}/${y}`);
}

export interface GenotypeProbability {
  genotype: string;
  probability: number;
}

/** 单个基因座的子代基因型分布（父母各 50% 传递一个等位基因） */
export function locusDistribution(locus: LocusKey, parentA: string, parentB: string): GenotypeProbability[] {
  const ga = splitGenotype(locus, parentA);
  const gb = splitGenotype(locus, parentB);
  const acc = new Map<string, number>();
  for (const x of ga) {
    for (const y of gb) {
      const key = canonicalPair(locus, x, y);
      acc.set(key, (acc.get(key) ?? 0) + 0.25);
    }
  }
  return [...acc.entries()].map(([genotype, probability]) => ({
    genotype,
    probability: round4(probability),
  }));
}

/** 由 e / a / cr 三个基因座推导毛色 */
export function coatFromParts(e: string, a: string, cr: string): CoatId {
  const hasE = e.includes('E');
  const hasA = a.includes('A');
  const crDose = cr === 'CrCr' ? 2 : cr === 'Crcr' ? 1 : 0;

  if (!hasE) {
    // 栗色底
    if (crDose === 0) return 'chestnut';
    if (crDose === 1) return 'palomino';
    return 'cremello';
  }
  if (!hasA) {
    // 黑色底
    if (crDose === 0) return 'black';
    // 一份或两份奶油稀释都表现为烟黑（黑底 + Cr）
    return 'smoky_black';
  }
  // 骝色底
  if (crDose === 0) return 'bay';
  if (crDose === 1) return 'buckskin';
  return 'perlino';
}

export function coatFromGenotype(g: Genotype): CoatId {
  return coatFromParts(g.e, g.a, g.cr);
}

/** 由 face / legs 基因座推导白斑（顺序：面部在前，腿部在后） */
export function markingsFromGenotype(g: Genotype): MarkingId[] {
  const result: MarkingId[] = [];
  if (g.face === 'FF') result.push('blaze');
  else if (g.face === 'Ff') result.push('star');
  if (g.legs === 'LL') result.push('stockings');
  else if (g.legs === 'Ll') result.push('socks');
  return result;
}

export interface CoatProbability {
  coat: CoatId;
  probability: number;
}

/** 子代毛色精确概率分布 */
export function computeCoatDistribution(dam: Genotype, sire: Genotype): CoatProbability[] {
  const eDist = locusDistribution('e', dam.e, sire.e);
  const aDist = locusDistribution('a', dam.a, sire.a);
  const crDist = locusDistribution('cr', dam.cr, sire.cr);
  const acc = new Map<CoatId, number>();
  for (const e of eDist) {
    for (const a of aDist) {
      for (const cr of crDist) {
        const coat = coatFromParts(e.genotype, a.genotype, cr.genotype);
        acc.set(coat, (acc.get(coat) ?? 0) + e.probability * a.probability * cr.probability);
      }
    }
  }
  return [...acc.entries()]
    .map(([coat, probability]) => ({ coat, probability: round4(probability) }))
    .sort((x, y) => y.probability - x.probability || x.coat.localeCompare(y.coat));
}

export interface MarkingProbability {
  markings: MarkingId[];
  probability: number;
}

function faceMarking(genotype: string): MarkingId | null {
  if (genotype === 'FF') return 'blaze';
  if (genotype === 'Ff') return 'star';
  return null;
}

function legsMarking(genotype: string): MarkingId | null {
  if (genotype === 'LL') return 'stockings';
  if (genotype === 'Ll') return 'socks';
  return null;
}

/** 子代白斑组合的精确概率分布 */
export function computeMarkingsDistribution(dam: Genotype, sire: Genotype): MarkingProbability[] {
  const faceDist = locusDistribution('face', dam.face, sire.face);
  const legsDist = locusDistribution('legs', dam.legs, sire.legs);
  const acc = new Map<string, { markings: MarkingId[]; probability: number }>();
  for (const f of faceDist) {
    for (const l of legsDist) {
      const markings: MarkingId[] = [];
      const fm = faceMarking(f.genotype);
      const lm = legsMarking(l.genotype);
      if (fm) markings.push(fm);
      if (lm) markings.push(lm);
      const key = markings.join(',');
      const prob = f.probability * l.probability;
      const prev = acc.get(key);
      if (prev) prev.probability += prob;
      else acc.set(key, { markings, probability: prob });
    }
  }
  return [...acc.values()]
    .map((item) => ({ markings: item.markings, probability: round4(item.probability) }))
    .sort((x, y) => y.probability - x.probability || x.markings.join(',').localeCompare(y.markings.join(',')));
}

/** 每种白斑在子代身上出现的概率（0 表示不可能出现） */
export function computeMarkingPresence(dam: Genotype, sire: Genotype): { marking: MarkingId; probability: number }[] {
  const dist = computeMarkingsDistribution(dam, sire);
  const ids: MarkingId[] = ['star', 'blaze', 'socks', 'stockings'];
  return ids.map((marking) => {
    const probability = dist
      .filter((d) => d.markings.includes(marking))
      .reduce((sum, d) => sum + d.probability, 0);
    return { marking, probability: round4(probability) };
  });
}

/** 实际掷出子代基因型（依次消费 rng：e, a, cr, face, legs；每个基因座 2 次） */
export function rollOffspringGenotype(dam: Genotype, sire: Genotype, rng: () => number): Genotype {
  const rollLocus = (locus: LocusKey): string => {
    const a = splitGenotype(locus, dam[locus]);
    const b = splitGenotype(locus, sire[locus]);
    const x = a[rng() < 0.5 ? 0 : 1];
    const y = b[rng() < 0.5 ? 0 : 1];
    return canonicalPair(locus, x, y);
  };
  return {
    e: rollLocus('e') as Genotype['e'],
    a: rollLocus('a') as Genotype['a'],
    cr: rollLocus('cr') as Genotype['cr'],
    face: rollLocus('face') as Genotype['face'],
    legs: rollLocus('legs') as Genotype['legs'],
  };
}

export function sortTraits(traits: TraitId[]): TraitId[] {
  const uniq = new Set(traits);
  return ALL_TRAIT_IDS.filter((t) => uniq.has(t));
}

/** 实际掷出继承的性格（顺序：母 → 父 → 新变异 → 空集兜底，对齐 [SYS] §5.4 / §5.9） */
export function rollInheritedTraits(damTraits: TraitId[], sireTraits: TraitId[], rng: () => number): TraitId[] {
  const inheritChance = GENETICS_CONFIG.traitInheritChance;
  const newChance = GENETICS_CONFIG.newTraitChance;
  const inherited = new Set<TraitId>();

  for (const parentTraits of [damTraits, sireTraits]) {
    const uniq = sortTraits(parentTraits);
    if (uniq.length > 0 && rng() < inheritChance) {
      const picked = uniq[Math.floor(rng() * uniq.length)];
      inherited.add(picked);
    }
  }
  if (rng() < newChance) {
    const picked = ALL_TRAIT_IDS[Math.floor(rng() * ALL_TRAIT_IDS.length)];
    inherited.add(picked);
  }
  if (inherited.size === 0) {
    const union = sortTraits([...damTraits, ...sireTraits]);
    const pool = union.length > 0 ? union : ALL_TRAIT_IDS;
    inherited.add(pool[Math.floor(rng() * pool.length)]);
  }
  return sortTraits([...inherited]);
}

export interface TraitProbability {
  traits: TraitId[];
  probability: number;
}

/** 子代性格组合的精确概率分布（小规模状态 DP） */
export function computeTraitDistribution(damTraits: TraitId[], sireTraits: TraitId[]): TraitProbability[] {
  const inheritChance = GENETICS_CONFIG.traitInheritChance;
  const newChance = GENETICS_CONFIG.newTraitChance;
  const keyOf = (traits: TraitId[]): string => sortTraits(traits).join(',');
  const addTo = (map: Map<string, number>, key: string, p: number): void => {
    map.set(key, (map.get(key) ?? 0) + p);
  };

  let dist = new Map<string, number>();
  dist.set('', 1);

  for (const parentTraits of [damTraits, sireTraits]) {
    const uniq = sortTraits(parentTraits);
    const next = new Map<string, number>();
    for (const [key, p] of dist) {
      const current = key ? (key.split(',') as TraitId[]) : [];
      if (uniq.length === 0) {
        // 该亲本没有性格可传：不消费继承判定，必然“未继承”
        addTo(next, key, p);
        continue;
      }
      addTo(next, key, p * (1 - inheritChance));
      for (const trait of uniq) {
        const merged = sortTraits([...current, trait]);
        addTo(next, keyOf(merged), (p * inheritChance) / uniq.length);
      }
    }
    dist = next;
  }

  // 新性格变异
  const withNew = new Map<string, number>();
  for (const [key, p] of dist) {
    const current = key ? (key.split(',') as TraitId[]) : [];
    addTo(withNew, key, p * (1 - newChance));
    for (const trait of ALL_TRAIT_IDS) {
      const merged = sortTraits([...current, trait]);
      addTo(withNew, keyOf(merged), (p * newChance) / ALL_TRAIT_IDS.length);
    }
  }

  // 若一个性格都没有，则从父母性格并集（或全部性格）中随机补一个
  const union = sortTraits([...damTraits, ...sireTraits]);
  const pool = union.length > 0 ? union : ALL_TRAIT_IDS;
  const final = new Map<string, number>();
  for (const [key, p] of withNew) {
    if (key === '') {
      for (const trait of pool) addTo(final, trait, p / pool.length);
    } else {
      addTo(final, key, p);
    }
  }

  return [...final.entries()]
    .filter(([, p]) => p > 1e-12)
    .map(([key, probability]) => ({
      traits: key ? sortTraits(key.split(',') as TraitId[]) : [],
      probability: round4(probability),
    }))
    .sort((x, y) => y.probability - x.probability || x.traits.join(',').localeCompare(y.traits.join(',')));
}

/** 每种性格在子代身上出现的概率 */
export function computeTraitPresence(damTraits: TraitId[], sireTraits: TraitId[]): { trait: TraitId; probability: number }[] {
  const dist = computeTraitDistribution(damTraits, sireTraits);
  return ALL_TRAIT_IDS.map((trait) => ({
    trait,
    probability: round4(dist.filter((d) => d.traits.includes(trait)).reduce((sum, d) => sum + d.probability, 0)),
  }));
}

export function potentialMean(damPotential: number, sirePotential: number): number {
  const mid = (damPotential + sirePotential) / 2;
  return GENETICS_CONFIG.potentialBase + (mid - GENETICS_CONFIG.potentialBase) * GENETICS_CONFIG.potentialRegression;
}

/** 实际掷出潜力（三角分布噪声 ±8，回归均值后取整并限制在 50..100；每次消费 2 次 rng） */
export function rollPotential(damPotential: number, sirePotential: number, rng: () => number): number {
  const noise = (rng() + rng() - 1) * GENETICS_CONFIG.potentialNoise;
  return clamp(
    Math.round(potentialMean(damPotential, sirePotential) + noise),
    GENETICS_CONFIG.potentialMin,
    GENETICS_CONFIG.potentialMax,
  );
}

export function potentialRangeFor(damPotential: number, sirePotential: number): [number, number] {
  const mean = potentialMean(damPotential, sirePotential);
  return [
    clamp(Math.floor(mean - GENETICS_CONFIG.potentialNoise), GENETICS_CONFIG.potentialMin, GENETICS_CONFIG.potentialMax),
    clamp(Math.ceil(mean + GENETICS_CONFIG.potentialNoise), GENETICS_CONFIG.potentialMin, GENETICS_CONFIG.potentialMax),
  ];
}

/** 半同胞潜力区间：各减 4，下限 50 */
export function adjustRangeForHalfSibling(range: [number, number]): [number, number] {
  const penalty = GENETICS_CONFIG.halfSiblingPotentialPenalty;
  return [
    Math.max(GENETICS_CONFIG.potentialMin, range[0] - penalty),
    Math.max(GENETICS_CONFIG.potentialMin, range[1] - penalty),
  ];
}

/** 实际掷出幼驹出生时的基础能力（使用父母当前能力，每次消费 1 次 rng） */
export function rollBirthStat(damStat: number, sireStat: number, rng: () => number): number {
  const base =
    GENETICS_CONFIG.birthStatBase +
    (damStat + sireStat) * GENETICS_CONFIG.birthStatParentFactor +
    rng() * GENETICS_CONFIG.birthStatRandom;
  return clamp(Math.round(base), 0, GENETICS_CONFIG.birthStatMax);
}

/** 幼驹出生能力的期望值（繁育实验室预览用） */
export function expectedBirthStat(damStat: number, sireStat: number): number {
  const base =
    GENETICS_CONFIG.birthStatBase +
    (damStat + sireStat) * GENETICS_CONFIG.birthStatParentFactor +
    GENETICS_CONFIG.birthStatRandom / 2;
  return clamp(Math.round(base), 0, GENETICS_CONFIG.birthStatMax);
}
