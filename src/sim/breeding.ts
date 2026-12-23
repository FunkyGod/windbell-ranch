import type {
  ActionResult,
  BiologicalSex,
  BreedingPreview,
  CoatId,
  GameState,
  Genotype,
  Horse,
  HorseStats,
  MarkingId,
  TraitId,
} from './types';
import { BREEDING_COOLDOWN_DAYS, BREEDING_FEE, GENETICS_CONFIG } from '../data/balance';
import { ALL_TRAIT_IDS } from '../data/traits';
import { COATS } from '../data/coats';
import { NAME_POOL } from '../data/names';
import {
  allocateHorseId,
  addJournal,
  createEmptyCareToday,
  ensureUniqueHorseName,
  getHorse,
  round4,
} from './helpers';
import {
  adjustRangeForHalfSibling,
  coatFromGenotype,
  computeCoatDistribution,
  computeMarkingPresence,
  computeTraitPresence,
  expectedBirthStat,
  locusDistribution,
  markingsFromGenotype,
  potentialRangeFor,
  rollBirthStat,
  rollInheritedTraits,
  rollOffspringGenotype,
  rollPotential,
} from './genetics';
import { getStableCapacity, getUpgradeLevel } from './selectors';
import { nextRandom } from './rng';

type KinRelation = 'none' | 'direct' | 'full_sibling' | 'half_sibling';

/** 基于 pedigree.sireId / damId 与 id 的简化近亲关系（[SYS] §5.6） */
function kinRelation(dam: Horse, sire: Horse): KinRelation {
  if (dam.id === sire.id) return 'none';
  const direct =
    dam.pedigree.sireId === sire.id ||
    dam.pedigree.damId === sire.id ||
    sire.pedigree.sireId === dam.id ||
    sire.pedigree.damId === dam.id;
  if (direct) return 'direct';
  const sameSire = !!dam.pedigree.sireId && dam.pedigree.sireId === sire.pedigree.sireId;
  const sameDam = !!dam.pedigree.damId && dam.pedigree.damId === sire.pedigree.damId;
  if (sameSire && sameDam) return 'full_sibling';
  if (sameSire || sameDam) return 'half_sibling';
  return 'none';
}

interface BreedingEvaluation {
  ok: boolean;
  error?: string;
  blockers: string[];
  message: string;
  dam?: Horse;
  sire?: Horse;
  relation: KinRelation;
}

function evaluateBreeding(state: GameState, damId: string, sireId: string): BreedingEvaluation {
  const dam = getHorse(state, damId);
  const sire = getHorse(state, sireId);
  if (!dam) {
    return { ok: false, error: 'not_found', blockers: ['没有找到这匹母马。'], message: '没有找到这匹母马。', dam, sire, relation: 'none' };
  }
  if (!sire) {
    return { ok: false, error: 'not_found', blockers: ['没有找到这匹种公马。'], message: '没有找到这匹种公马。', dam, sire, relation: 'none' };
  }
  const blockers: string[] = [];
  const errors: string[] = [];
  const relation: KinRelation = dam.id === sire.id ? 'none' : kinRelation(dam, sire);

  if (dam.id === sire.id) {
    blockers.push('不能和同一匹马繁育。');
    errors.push('same_horse');
  }
  if (dam.sex !== 'mare') {
    blockers.push(`${dam.name}不是成年母马，不能作为母本。`);
    errors.push('not_mare');
  }
  if (sire.sex !== 'stallion') {
    blockers.push(`${sire.name}不是成年种公马，不能作为父本。`);
    errors.push('not_stallion');
  }
  if (dam.conditions.length > 0) {
    blockers.push(`${dam.name}有伤在身，需要先治疗。`);
    errors.push('condition');
  }
  if (sire.conditions.length > 0) {
    blockers.push(`${sire.name}有伤在身，需要先治疗。`);
    errors.push('condition');
  }
  if (dam.stats.health < 40) {
    blockers.push(`${dam.name}身体太虚弱，不适合繁育。`);
    errors.push('unhealthy');
  }
  if (sire.stats.health < 40) {
    blockers.push(`${sire.name}身体太虚弱，不适合繁育。`);
    errors.push('unhealthy');
  }
  if (state.day < dam.breedingCooldownUntilDay) {
    blockers.push(`${dam.name}刚产过驹，需要休养到第 ${dam.breedingCooldownUntilDay} 天。`);
    errors.push('cooldown');
  }
  if (relation === 'direct') {
    blockers.push(`${dam.name}和${sire.name}有直系血缘，不能繁育。`);
    errors.push('inbred');
  } else if (relation === 'full_sibling') {
    blockers.push(`${dam.name}和${sire.name}是全同胞，近亲不能繁育。`);
    errors.push('inbred');
  }
  if (state.horses.length >= getStableCapacity(state)) {
    blockers.push('马厩已满，请先扩建马厩再来繁育。');
    errors.push('stable_full');
  }
  if (state.money < BREEDING_FEE) {
    blockers.push(`金钱不足，配种费需要 ${BREEDING_FEE} 金币。`);
    errors.push('insufficient_funds');
  }

  const ok = blockers.length === 0;
  let message = ok ? '可以繁育。' : blockers.join('；');
  if (ok && relation === 'half_sibling') {
    message += '这对组合血缘较近，幼驹潜力会下降 4 点。';
  }
  return {
    ok,
    error: errors[0],
    blockers,
    message,
    dam,
    sire,
    relation,
  };
}

function emptyRanges(): { muscle: [number, number]; courage: [number, number]; stamina: [number, number] } {
  return { muscle: [0, 0], courage: [0, 0], stamina: [0, 0] };
}

function computeSampleOutcomes(
  dam: Genotype,
  sire: Genotype,
): { coat: CoatId; markings: MarkingId[]; probability: number }[] {
  const coatDist = computeCoatDistribution(dam, sire);
  const faceDist = locusDistribution('face', dam.face, sire.face);
  const legsDist = locusDistribution('legs', dam.legs, sire.legs);
  const acc = new Map<string, { coat: CoatId; markings: MarkingId[]; probability: number }>();

  for (const coat of coatDist) {
    for (const f of faceDist) {
      for (const l of legsDist) {
        const markings: MarkingId[] = [];
        if (f.genotype === 'FF') markings.push('blaze');
        else if (f.genotype === 'Ff') markings.push('star');
        if (l.genotype === 'LL') markings.push('stockings');
        else if (l.genotype === 'Ll') markings.push('socks');
        const key = `${coat.coat}|${markings.join(',')}`;
        const probability = coat.probability * f.probability * l.probability;
        const prev = acc.get(key);
        if (prev) prev.probability += probability;
        else acc.set(key, { coat: coat.coat, markings, probability });
      }
    }
  }
  return [...acc.values()]
    .map((item) => ({ ...item, probability: round4(item.probability) }))
    .sort(
      (a, b) =>
        b.probability - a.probability ||
        `${a.coat}|${a.markings.join(',')}`.localeCompare(`${b.coat}|${b.markings.join(',')}`),
    )
    .slice(0, 8);
}

/**
 * 繁育预览（[SYS] §5.8）：不修改 state、不消费随机数。
 * - 总是返回：可行性 / 原因、可能毛色 / 白斑 / 性格候选、费用；
 * - 已建繁育实验室（breeding_lab）时 detailed=true，额外返回精确概率、潜力范围、出生三维期望与示例组合。
 */
export function previewBreeding(state: GameState, damId: string, sireId: string): BreedingPreview {
  const evaluation = evaluateBreeding(state, damId, sireId);
  const dam = evaluation.dam;
  const sire = evaluation.sire;
  const detailed = getUpgradeLevel(state, 'breeding_lab') > 0;
  const fee = BREEDING_FEE;

  if (!dam || !sire) {
    return {
      ok: false,
      canBreed: false,
      blockers: evaluation.blockers,
      message: evaluation.message,
      damId,
      sireId,
      damName: dam?.name ?? '',
      sireName: sire?.name ?? '',
      damCoat: dam?.coat ?? 'chestnut',
      sireCoat: sire?.coat ?? 'chestnut',
      fee,
      detailed,
      possibleCoats: [],
      possibleMarkings: [],
      possibleTraits: [],
      coatProbabilities: [],
      markingProbabilities: [],
      traitProbabilities: [],
      potentialRange: null,
      expectedStats: null,
      sampleOutcomes: [],
    };
  }

  const coatDist = computeCoatDistribution(dam.genotype, sire.genotype);
  const markingPresence = computeMarkingPresence(dam.genotype, sire.genotype);
  const traitPresence = computeTraitPresence(dam.traits, sire.traits);
  const possibleCoats = coatDist.map((c) => c.coat);
  const possibleMarkings = markingPresence.filter((m) => m.probability > 0).map((m) => m.marking);
  const possibleTraits = ALL_TRAIT_IDS.filter((id) =>
    traitPresence.some((tp) => tp.trait === id && tp.probability > 0),
  );

  const base: BreedingPreview = {
    ok: evaluation.ok,
    canBreed: evaluation.ok,
    blockers: evaluation.blockers,
    message: evaluation.ok
      ? detailed
        ? evaluation.relation === 'half_sibling'
          ? '繁育实验室分析完成，可以繁育。这对组合血缘较近，幼驹潜力会下降 4 点。'
          : '繁育实验室分析完成，可以繁育。'
        : evaluation.relation === 'half_sibling'
          ? '可以繁育。建造繁育实验室后可查看详细遗传概率。这对组合血缘较近，幼驹潜力会下降 4 点。'
          : '可以繁育。建造繁育实验室后可查看详细遗传概率。'
      : evaluation.message,
    damId,
    sireId,
    damName: dam.name,
    sireName: sire.name,
    damCoat: dam.coat,
    sireCoat: sire.coat,
    fee,
    detailed,
    possibleCoats,
    possibleMarkings,
    possibleTraits,
    coatProbabilities: [],
    markingProbabilities: [],
    traitProbabilities: [],
    potentialRange: null,
    expectedStats: null,
    sampleOutcomes: [],
  };

  if (!detailed) return base;

  const half = evaluation.relation === 'half_sibling';
  const range = (
    key: 'muscle' | 'courage' | 'stamina',
  ): [number, number] => {
    const r = potentialRangeFor(dam.potential[key], sire.potential[key]);
    return half ? adjustRangeForHalfSibling(r) : r;
  };

  return {
    ...base,
    coatProbabilities: coatDist,
    markingProbabilities: markingPresence,
    traitProbabilities: traitPresence.filter((tp) => tp.probability > 0),
    potentialRange: {
      muscle: range('muscle'),
      courage: range('courage'),
      stamina: range('stamina'),
    },
    expectedStats: {
      muscle: expectedBirthStat(dam.stats.muscle, sire.stats.muscle),
      courage: expectedBirthStat(dam.stats.courage, sire.stats.courage),
      stamina: expectedBirthStat(dam.stats.stamina, sire.stats.stamina),
    },
    sampleOutcomes: computeSampleOutcomes(dam.genotype, sire.genotype),
  };
}

function pickFoalName(state: GameState): string {
  const used = new Set(state.horses.map((h) => h.name));
  const available = NAME_POOL.filter((n) => !used.has(n));
  if (available.length > 0) {
    const idx = Math.floor(nextRandom(state) * available.length);
    return available[idx];
  }
  const base = NAME_POOL[Math.floor(nextRandom(state) * NAME_POOL.length)] ?? '小马驹';
  return ensureUniqueHorseName(state, base);
}

/**
 * 繁育（[SYS] §5.1 / §5.6 / §5.9）：母马 + 种公马 → 立即诞下幼驹。
 * 消耗配种费 90 金币，母马进入 10 天休养期；直系 / 全同胞禁止，半同胞三项潜力 -4。
 * 所有随机来自 state.rngState，消费顺序固定，可复现。
 */
export function breedHorses(state: GameState, damId: string, sireId: string): ActionResult {
  const evaluation = evaluateBreeding(state, damId, sireId);
  if (!evaluation.ok || !evaluation.dam || !evaluation.sire) {
    return {
      ok: false,
      error: evaluation.error,
      message: evaluation.message,
      horseId: evaluation.dam?.id,
      horseName: evaluation.dam?.name,
    };
  }
  const dam = evaluation.dam;
  const sire = evaluation.sire;
  const halfSibling = evaluation.relation === 'half_sibling';

  state.money -= BREEDING_FEE;
  state.totals.spent += BREEDING_FEE;

  // 随机数消费顺序（[SYS] §5.9）：基因型 → 性格 → 潜力 → 出生三维 → 性别 → 名字
  const rng = () => nextRandom(state);
  const genotype = rollOffspringGenotype(dam.genotype, sire.genotype, rng);
  const coat = coatFromGenotype(genotype);
  const markings = markingsFromGenotype(genotype);
  const traits = rollInheritedTraits(dam.traits, sire.traits, rng);

  let potentialMuscle = rollPotential(dam.potential.muscle, sire.potential.muscle, rng);
  let potentialCourage = rollPotential(dam.potential.courage, sire.potential.courage, rng);
  let potentialStamina = rollPotential(dam.potential.stamina, sire.potential.stamina, rng);
  if (halfSibling) {
    const clampPot = (v: number): number =>
      Math.max(GENETICS_CONFIG.potentialMin, v - GENETICS_CONFIG.halfSiblingPotentialPenalty);
    potentialMuscle = clampPot(potentialMuscle);
    potentialCourage = clampPot(potentialCourage);
    potentialStamina = clampPot(potentialStamina);
  }
  const potential = { muscle: potentialMuscle, courage: potentialCourage, stamina: potentialStamina };

  const stats: HorseStats = {
    health: GENETICS_CONFIG.foalHealth,
    cleanliness: GENETICS_CONFIG.foalCleanliness,
    hoof: GENETICS_CONFIG.foalHoof,
    mood: GENETICS_CONFIG.foalMood,
    muscle: rollBirthStat(dam.stats.muscle, sire.stats.muscle, rng),
    courage: rollBirthStat(dam.stats.courage, sire.stats.courage, rng),
    stamina: rollBirthStat(dam.stats.stamina, sire.stats.stamina, rng),
  };
  const biologicalSex: BiologicalSex = nextRandom(state) < 0.5 ? 'mare' : 'stallion';
  const name = pickFoalName(state);
  const id = allocateHorseId(state);

  const foal: Horse = {
    id,
    name,
    sex: 'foal',
    biologicalSex,
    ageDays: 0,
    coat,
    markings,
    genotype,
    stats,
    potential,
    conditions: [],
    pedigree: { sireId: sire.id, damId: dam.id, sireName: sire.name, damName: dam.name },
    traits,
    generation: Math.max(dam.generation, sire.generation) + 1,
    bornOnDay: state.day,
    breedingCooldownUntilDay: 0,
    lastCompetedDay: 0,
    trainedToday: 0,
    careToday: createEmptyCareToday(),
  };

  dam.breedingCooldownUntilDay = state.day + BREEDING_COOLDOWN_DAYS;
  state.horses.push(foal);
  state.totals.foals += 1;

  const sexText = biologicalSex === 'mare' ? '小母驹' : '小公驹';
  let message = `${dam.name}与${sire.name}迎来了${sexText}「${name}」，毛色是${COATS[coat].name}！`;
  if (halfSibling) message += '这对组合血缘较近，幼驹潜力会下降 4 点。';
  addJournal(state, message, 'breeding');

  return {
    ok: true,
    message,
    horseId: foal.id,
    horseName: foal.name,
    newHorse: foal,
    moneyDelta: -BREEDING_FEE,
  };
}
