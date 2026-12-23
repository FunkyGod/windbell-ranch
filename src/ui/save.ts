/**
 * 存档适配层：localStorage + 损坏兜底 + 界面元数据（选中马、引导、目标清单）。
 * 存档键与结构：`windbell_ranch_save` → { version, savedAt, state, ui }。
 * GameState 的校验与反序列化交给 sim 层的 deserialize()。
 */
import { SAVE_VERSION, deserialize, type GameState } from '../sim/index.ts';

export const SAVE_KEY = 'windbell_ranch_save';
export const SAVE_BACKUP_KEY = 'windbell_ranch_save_backup';

export interface GoalFlags {
  care: boolean;
  train: boolean;
  compete: boolean;
  breed: boolean;
  build: boolean;
}

export interface UiMeta {
  selectedHorseId: string | null;
  guideSeen: boolean;
  goals: GoalFlags;
}

export const GOAL_DEFS: Array<{ key: keyof GoalFlags; label: string; icon: string; hint: string }> = [
  { key: 'care', label: '照料一匹马', icon: '🧽', hint: '喂食、刷毛、清蹄或医疗任意一次' },
  { key: 'train', label: '完成一次训练', icon: '🏋️', hint: '在训练面板完成力量 / 勇气 / 耐力训练' },
  { key: 'compete', label: '参加一场比赛', icon: '🏆', hint: '给成年且健康的马报名一场赛事' },
  { key: 'breed', label: '迎来一匹幼驹', icon: '🍼', hint: '母马 + 种公马 → 繁育（可先去马市选种公马）' },
  { key: 'build', label: '升级或雇佣一次', icon: '🏡', hint: '在商店升级设施，或雇佣一位员工' },
];

export function defaultGoals(): GoalFlags {
  return { care: false, train: false, compete: false, breed: false, build: false };
}

export function defaultMeta(): UiMeta {
  return { selectedHorseId: null, guideSeen: false, goals: defaultGoals() };
}

function sanitizeGoals(raw: unknown): GoalFlags {
  const g = defaultGoals();
  if (raw && typeof raw === 'object') {
    const r = raw as Record<string, unknown>;
    for (const k of Object.keys(g) as Array<keyof GoalFlags>) {
      if (r[k] === true) g[k] = true;
    }
  }
  return g;
}

function sanitizeMeta(raw: unknown, state: GameState): UiMeta {
  const meta = defaultMeta();
  const r = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  meta.selectedHorseId = typeof r.selectedHorseId === 'string' ? r.selectedHorseId : null;
  meta.guideSeen = r.guideSeen === true;
  meta.goals = sanitizeGoals(r.goals);

  // 旧存档 / 缺失元数据时，从游戏状态推断目标达成情况
  const j = state.journal ?? [];
  if (!meta.goals.care && j.some((e) => e.kind === 'care')) meta.goals.care = true;
  if (!meta.goals.train && j.some((e) => e.kind === 'train')) meta.goals.train = true;
  if (!meta.goals.compete && (state.totals?.competitions ?? 0) > 0) meta.goals.compete = true;
  if (!meta.goals.breed && (state.totals?.foals ?? 0) > 0) meta.goals.breed = true;
  if (!meta.goals.build && (state.staff.length > 0 || Object.values(state.upgrades).some((v) => v > 0))) {
    meta.goals.build = true;
  }
  if (meta.selectedHorseId && !state.horses.some((h) => h.id === meta.selectedHorseId)) {
    meta.selectedHorseId = state.horses[0]?.id ?? null;
  }
  return meta;
}

function getStorage(): Storage | null {
  try {
    const s = window.localStorage;
    // 触发一次访问以确认可用（隐私模式 / 策略禁用可能抛异常）
    const probe = '__windbell_probe__';
    s.setItem(probe, '1');
    s.removeItem(probe);
    return s;
  } catch {
    return null;
  }
}

export type SaveFailReason = 'unavailable' | 'quota' | 'unknown';

export interface LoadSaveResult {
  ok: boolean;
  state?: GameState;
  meta?: UiMeta;
  /** 无存档 */
  empty?: boolean;
  /** 存档损坏/版本不兼容，已备份原内容并回退新游戏 */
  corrupt?: boolean;
  /** localStorage 不可用 */
  unavailable?: boolean;
  message?: string;
}

export function loadSave(): LoadSaveResult {
  const storage = getStorage();
  if (!storage) {
    return { ok: false, unavailable: true, message: '浏览器本地存储不可用，本次游玩不会自动保存。' };
  }
  let raw: string | null = null;
  try {
    raw = storage.getItem(SAVE_KEY);
  } catch {
    return { ok: false, unavailable: true, message: '浏览器本地存储不可用，本次游玩不会自动保存。' };
  }
  if (raw === null || raw === '') return { ok: false, empty: true };

  try {
    const parsed = JSON.parse(raw) as { version?: unknown; ui?: unknown };
    if (!parsed || typeof parsed !== 'object') throw new Error('not object');
    if (parsed.version !== SAVE_VERSION) {
      backupCorrupt(storage, raw);
      return {
        ok: false,
        corrupt: true,
        message: `存档版本不兼容（需要 v${SAVE_VERSION}），已保留备份并开始新游戏。`,
      };
    }
    const state = deserialize(raw);
    const meta = sanitizeMeta(parsed.ui, state);
    return { ok: true, state, meta };
  } catch (err) {
    backupCorrupt(storage, raw);
    const detail =
      err instanceof SyntaxError
        ? '存档数据损坏：无法解析存档内容。'
        : err instanceof Error
          ? err.message
          : '存档无法读取';
    return {
      ok: false,
      corrupt: true,
      message: `${detail} 已把损坏存档备份到备份键（windbell_ranch_save_backup），并开始新游戏。`,
    };
  }
}

function backupCorrupt(storage: Storage, raw: string) {
  try {
    storage.setItem(SAVE_BACKUP_KEY, raw);
  } catch {
    /* 备份失败不阻塞 */
  }
  try {
    storage.removeItem(SAVE_KEY);
  } catch {
    /* ignore */
  }
}

export interface WriteSaveResult {
  ok: boolean;
  reason?: SaveFailReason;
  message?: string;
  savedAt?: number;
}

export function writeSave(state: GameState, meta: UiMeta): WriteSaveResult {
  const storage = getStorage();
  if (!storage) {
    return { ok: false, reason: 'unavailable', message: '存档暂不可用（浏览器本地存储被禁用）' };
  }
  const savedAt = Date.now();
  try {
    const payload = JSON.stringify({
      version: SAVE_VERSION,
      savedAt,
      state,
      ui: meta,
    });
    storage.setItem(SAVE_KEY, payload);
    return { ok: true, savedAt };
  } catch (err) {
    const quota =
      err instanceof DOMException &&
      (err.name === 'QuotaExceededError' || err.name === 'NS_ERROR_DOM_QUOTA_REACHED' || err.code === 22);
    return {
      ok: false,
      reason: quota ? 'quota' : 'unknown',
      message: quota ? '存档失败：本地存储空间不足' : '存档失败：无法写入本地存储',
    };
  }
}

export function clearSave(): void {
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.removeItem(SAVE_KEY);
  } catch {
    /* ignore */
  }
}
