import type {
  CareAction,
  GameState,
  Horse,
  HorseStats,
  JournalKind,
  StaffRole,
  TrainingStat,
  TraitId,
} from './types';
import { JOURNAL_LIMIT } from '../data/balance';
import { TRAITS } from '../data/traits';

export function clamp(value: number, min: number, max: number): number {
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

export function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

export function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

export function round4(value: number): number {
  return Math.round(value * 10000) / 10000;
}

export function getHorse(state: GameState, horseId: string): Horse | undefined {
  return state.horses.find((h) => h.id === horseId);
}

export function getHorseIndex(state: GameState, horseId: string): number {
  return state.horses.findIndex((h) => h.id === horseId);
}

export function hasStaff(state: GameState, staffId: string): boolean {
  return state.staff.some((s) => s.id === staffId);
}

export function hasStaffRole(state: GameState, role: StaffRole): boolean {
  return state.staff.some((s) => s.role === role);
}

export function createEmptyCareToday(): Record<CareAction, number> {
  return { feed: 0, groom: 0, hoof: 0, medical: 0 };
}

export function cloneHorse(horse: Horse): Horse {
  return {
    ...horse,
    markings: [...horse.markings],
    genotype: { ...horse.genotype },
    stats: { ...horse.stats },
    potential: { ...horse.potential },
    conditions: [...horse.conditions],
    pedigree: { ...horse.pedigree },
    traits: [...horse.traits],
    careToday: { ...horse.careToday },
  };
}

/** 为新增 / 购买的马来重置每日计数与冷却 */
export function resetHorseTransientState(horse: Horse): void {
  horse.trainedToday = 0;
  horse.lastCompetedDay = 0;
  horse.breedingCooldownUntilDay = 0;
  horse.careToday = createEmptyCareToday();
}

/** 分配一个未被占用的马匹 id（h2, h3, ...；跳过已占用 / 历史空缺不回收） */
export function allocateHorseId(state: GameState): string {
  let id = `h${state.nextHorseId}`;
  while (state.horses.some((h) => h.id === id)) {
    state.nextHorseId += 1;
    id = `h${state.nextHorseId}`;
  }
  state.nextHorseId += 1;
  return id;
}

/** 若名字已被占用则追加序号，保证马名唯一 */
export function ensureUniqueHorseName(state: GameState, baseName: string): string {
  const used = new Set(state.horses.map((h) => h.name));
  if (!used.has(baseName)) return baseName;
  let n = 2;
  while (used.has(`${baseName}${n}`)) n += 1;
  return `${baseName}${n}`;
}

export function addJournal(state: GameState, text: string, kind: JournalKind): void {
  state.journal.push({ day: state.day, hour: state.hour, text, kind });
  if (state.journal.length > JOURNAL_LIMIT) {
    state.journal.splice(0, state.journal.length - JOURNAL_LIMIT);
  }
}

/**
 * 应用属性变化：自动 clamp 到 0..100 并保留 1 位小数，返回实际生效的增量（只含非零项）。
 */
export function applyStatChanges(horse: Horse, changes: Partial<HorseStats>): Partial<HorseStats> {
  const deltas: Partial<HorseStats> = {};
  for (const key of Object.keys(changes) as (keyof HorseStats)[]) {
    const raw = changes[key];
    if (raw === undefined) continue;
    const before = horse.stats[key];
    const after = round1(clamp(before + raw, 0, 100));
    horse.stats[key] = after;
    const delta = round1(after - before);
    if (delta !== 0) deltas[key] = delta;
  }
  return deltas;
}

/** 性格对某一项训练的总增益倍率 */
export function traitTrainingMultiplier(traits: TraitId[], stat: TrainingStat): number {
  let mult = 1;
  for (const id of traits) {
    const fx = TRAITS[id].effects;
    if (fx.trainMult) mult *= fx.trainMult;
    if (fx.statTrainMult && fx.statTrainMult[stat]) mult *= fx.statTrainMult[stat] as number;
  }
  return mult;
}

/** 性格对伤病风险的总倍率（gentle 0.8 × steady 0.9，可叠乘） */
export function traitConditionRiskMultiplier(traits: TraitId[]): number {
  let mult = 1;
  for (const id of traits) {
    const fx = TRAITS[id].effects;
    if (fx.conditionRiskMult) mult *= fx.conditionRiskMult;
  }
  return mult;
}

/** 性格对心情衰减的倍率（gentle 0.9 / spirited 1.1） */
export function traitMoodDecayMultiplier(traits: TraitId[]): number {
  let mult = 1;
  for (const id of traits) {
    const fx = TRAITS[id].effects;
    if (fx.moodDecayMult) mult *= fx.moodDecayMult;
  }
  return mult;
}

/** 性格对健康衰减的倍率（hardy 0.9） */
export function traitHealthDecayMultiplier(traits: TraitId[]): number {
  let mult = 1;
  for (const id of traits) {
    const fx = TRAITS[id].effects;
    if (fx.healthDecayMult) mult *= fx.healthDecayMult;
  }
  return mult;
}

/** 性格的比赛成绩加成（brave：越野 +3；steady：场地障碍 +3） */
export function traitCompetitionBonus(traits: TraitId[], discipline: 'showjumping' | 'crosscountry'): number {
  let bonus = 0;
  for (const id of traits) {
    const fx = TRAITS[id].effects;
    if (discipline === 'showjumping') bonus += fx.showJumpBonus ?? 0;
    else bonus += fx.crossCountryBonus ?? 0;
  }
  return bonus;
}

/** 马匹当前是否成年（可训练 / 参赛 / 繁育） */
export function isAdult(horse: Horse): boolean {
  return horse.sex !== 'foal';
}
