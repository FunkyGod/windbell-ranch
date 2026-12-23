/** 前端小工具：HTML 转义、数字与属性文案格式化。 */
import type { ActionResult, CareAction, ConditionId, Horse, HorseStats, Sex, TraitId } from '../sim/index.ts';
import {
  CONDITION_DEFS,
  COATS,
  MARKINGS,
  STAT_LABELS,
  TRAITS,
  FOAL_MATURE_DAYS,
  getTrainingSessionsMax,
  type GameState,
} from '../sim/index.ts';

export function esc(s: unknown): string {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function fmtSigned(n: number): string {
  if (n > 0) return `+${n}`;
  return String(n);
}

export function sexLabel(sex: Sex): string {
  return sex === 'mare' ? '母马' : sex === 'stallion' ? '种公马' : '幼驹';
}

export function sexClass(sex: Sex): string {
  return sex === 'mare' ? 'sex-mare' : sex === 'stallion' ? 'sex-stallion' : 'sex-foal';
}

export function ageLabel(h: Horse): string {
  if (h.sex === 'foal') {
    const left = Math.max(0, FOAL_MATURE_DAYS - h.ageDays);
    return `${h.ageDays} 日龄 · 还有 ${left} 天成年`;
  }
  const months = Math.floor(h.ageDays / 30);
  return `${months} 月龄`;
}

export function coatName(h: Horse): string {
  return COATS[h.coat]?.name ?? String(h.coat);
}

export function markingsLabel(h: Horse): string {
  if (!h.markings || h.markings.length === 0) return '无白斑';
  return h.markings.map((m) => MARKINGS[m]?.name ?? m).join('·');
}

export function traitName(id: TraitId): string {
  return TRAITS[id]?.name ?? id;
}

export function conditionName(id: ConditionId): string {
  return CONDITION_DEFS[id]?.name ?? id;
}

export function coatEmoji(coat: string): string {
  switch (coat) {
    case 'chestnut':
    case 'bay':
    case 'buckskin':
      return '🐴';
    case 'black':
    case 'smoky_black':
      return '🐎';
    case 'palomino':
    case 'cremello':
    case 'perlino':
      return '🦄';
    default:
      return '🐴';
  }
}

export function horseSwatchStyle(coat: string): string {
  const p = COATS[coat as keyof typeof COATS]?.palette;
  if (!p) return 'background:#e9d5b0';
  return `background: radial-gradient(circle at 34% 28%, ${p.highlight}, ${p.body} 58%, ${p.shade})`;
}

/** 7 项状态条定义 */
export interface StatDef {
  key: keyof HorseStats;
  label: string;
  icon: string;
  iconFile: string;
  color: string;
  lowAt: number;
}

export const STAT_DEFS: StatDef[] = [
  { key: 'health', label: '健康', icon: '❤️', iconFile: 'stat_health', color: '#e58f7b', lowAt: 30 },
  { key: 'cleanliness', label: '洁净', icon: '🧼', iconFile: 'stat_clean', color: '#7fb4c4', lowAt: 25 },
  { key: 'hoof', label: '蹄部', icon: '🐾', iconFile: 'stat_hoof', color: '#b68b5e', lowAt: 25 },
  { key: 'mood', label: '心情', icon: '😊', iconFile: 'stat_mood', color: '#f2c94c', lowAt: 20 },
  { key: 'muscle', label: '力量', icon: '💪', iconFile: 'stat_muscle', color: '#c4705a', lowAt: -1 },
  { key: 'courage', label: '勇气', icon: '🌟', iconFile: 'stat_courage', color: '#d98e5a', lowAt: -1 },
  { key: 'stamina', label: '耐力', icon: '🏃', iconFile: 'stat_stamina', color: '#8fbf6a', lowAt: -1 },
];

export function statDef(key: keyof HorseStats): StatDef {
  return STAT_DEFS.find((s) => s.key === key) ?? STAT_DEFS[0];
}

/** 把 ActionResult.statDeltas 转成 "健康 +4 · 心情 +10" */
export function deltaText(deltas?: Partial<HorseStats>): string {
  if (!deltas) return '';
  const parts: string[] = [];
  for (const def of STAT_DEFS) {
    const v = deltas[def.key];
    if (v !== undefined && Math.abs(v) > 0.04) {
      const rounded = Math.round(v * 10) / 10;
      parts.push(`${def.label} ${fmtSigned(rounded)}`);
    }
  }
  return parts.join(' · ');
}

/** 把 ActionResult 拼成带数值变化的 toast 文案 */
export function resultToastText(result: ActionResult): string {
  const d = deltaText(result.statDeltas);
  return d ? `${result.message}（${d}）` : result.message;
}

export const CARE_LABEL: Record<CareAction, string> = {
  feed: '喂食',
  groom: '刷毛',
  hoof: '清蹄',
  medical: '医疗',
};

/** 某匹马当前可训练次数 / 上限 */
export function trainingLeft(state: GameState, horse: Horse): number {
  return Math.max(0, getTrainingSessionsMax(state) - horse.trainedToday);
}

export function getStatLabel(key: keyof HorseStats): string {
  return STAT_LABELS[key] ?? key;
}

export function pct(n: number): string {
  return `${Math.round(n * 100)}%`;
}
