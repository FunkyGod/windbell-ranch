/**
 * 可复现随机数（mulberry32）
 * 所有游戏内随机都通过 nextRandom(state) 推进 state.rngState。
 */

export function nextRandom(state: { rngState: number }): number {
  state.rngState = (state.rngState + 0x6d2b79f5) | 0;
  let t = state.rngState;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function randomRange(state: { rngState: number }, min: number, max: number): number {
  return min + nextRandom(state) * (max - min);
}

export function randomInt(state: { rngState: number }, maxExclusive: number): number {
  return Math.floor(nextRandom(state) * maxExclusive);
}

export function pick<T>(state: { rngState: number }, items: readonly T[]): T {
  return items[randomInt(state, items.length)];
}

/** 纯函数式随机数发生器（不触碰 GameState，用于离线模拟 / 采样） */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 将字符串哈希为无符号 32 位整数（FNV-1a） */
export function hashString(input: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}
