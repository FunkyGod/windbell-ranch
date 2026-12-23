import type { GameState } from './types';
import { SAVE_VERSION } from '../data/balance';

export interface SaveEnvelope {
  version: number;
  state: GameState;
}

export type SaveErrorCode = 'parse' | 'version' | 'invalid';

/** 读档 / 存档校验错误 */
export class SaveError extends Error {
  readonly code: SaveErrorCode;

  constructor(code: SaveErrorCode, message: string) {
    super(message);
    this.name = 'SaveError';
    this.code = code;
  }
}

/**
 * 序列化存档：固定输出 `{ version, state }` 的 JSON 字符串。
 * 不包含时间戳，保证同一状态序列化结果完全一致（可用于确定性比较）。
 */
export function serialize(state: GameState): string {
  const envelope: SaveEnvelope = { version: SAVE_VERSION, state };
  return JSON.stringify(envelope);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** 校验读入的状态对象结构，不合法时抛出 SaveError */
export function validateState(raw: unknown): GameState {
  if (!isRecord(raw)) {
    throw new SaveError('invalid', '存档数据损坏：状态不是对象。');
  }
  const s = raw;

  if (s.version !== SAVE_VERSION) {
    throw new SaveError(
      'version',
      `存档版本不兼容：需要版本 ${SAVE_VERSION}，实际为 ${String(s.version)}。`,
    );
  }
  if (!isFiniteNumber(s.seed) || !isFiniteNumber(s.rngState)) {
    throw new SaveError('invalid', '存档数据损坏：缺少随机种子信息。');
  }
  if (!isFiniteNumber(s.day) || !isFiniteNumber(s.hour) || !isFiniteNumber(s.money)) {
    throw new SaveError('invalid', '存档数据损坏：时间或金钱数据无效。');
  }
  if (!Number.isInteger(s.hour) || s.hour < 0 || s.hour > 23 || !Number.isInteger(s.day) || s.day < 1) {
    throw new SaveError('invalid', '存档数据损坏：时间数据超出范围。');
  }
  if (s.money < 0) {
    throw new SaveError('invalid', '存档数据损坏：金钱不能为负。');
  }
  if (!Array.isArray(s.horses)) {
    throw new SaveError('invalid', '存档数据损坏：缺少马匹列表。');
  }
  for (const horse of s.horses) {
    if (!isRecord(horse) || typeof horse.id !== 'string' || typeof horse.name !== 'string') {
      throw new SaveError('invalid', '存档数据损坏：马匹数据不完整。');
    }
    if (!isRecord(horse.stats) || !isRecord(horse.potential) || !isRecord(horse.genotype)) {
      throw new SaveError('invalid', '存档数据损坏：马匹属性数据不完整。');
    }
    if (!Array.isArray(horse.conditions) || !Array.isArray(horse.traits) || !Array.isArray(horse.markings)) {
      throw new SaveError('invalid', '存档数据损坏：马匹状态数据不完整。');
    }
  }
  if (!Array.isArray(s.staff)) {
    throw new SaveError('invalid', '存档数据损坏：员工数据无效。');
  }
  if (!isRecord(s.upgrades)) {
    throw new SaveError('invalid', '存档数据损坏：升级数据无效。');
  }
  if (!isRecord(s.market) || !Array.isArray(s.market.purchased)) {
    throw new SaveError('invalid', '存档数据损坏：市场数据无效。');
  }
  if (!Array.isArray(s.competitionLog) || !Array.isArray(s.journal)) {
    throw new SaveError('invalid', '存档数据损坏：日志数据无效。');
  }
  if (!isRecord(s.totals)) {
    throw new SaveError('invalid', '存档数据损坏：统计数据无效。');
  }
  if (!isFiniteNumber(s.nextHorseId)) {
    throw new SaveError('invalid', '存档数据损坏：缺少马匹编号信息。');
  }

  return raw as unknown as GameState;
}

/**
 * 反序列化存档。校验 JSON 格式、版本号与基本结构；
 * 失败时抛出 SaveError（error.code 为 'parse' | 'version' | 'invalid'）。
 */
export function deserialize(raw: string): GameState {
  if (typeof raw !== 'string' || raw.trim() === '') {
    throw new SaveError('parse', '存档数据损坏：内容为空。');
  }
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    throw new SaveError('parse', '存档数据损坏：无法解析存档内容。');
  }
  if (!isRecord(data)) {
    throw new SaveError('invalid', '存档数据损坏：格式不正确。');
  }
  if (data.version !== SAVE_VERSION) {
    throw new SaveError(
      'version',
      `存档版本不兼容：需要版本 ${SAVE_VERSION}，实际为 ${String(data.version)}。`,
    );
  }
  return validateState(data.state);
}
