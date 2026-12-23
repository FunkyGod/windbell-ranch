import type { GameState } from './types';
import {
  DEFAULT_SEED,
  SAVE_VERSION,
  STARTING_DAY,
  STARTING_HOUR,
  STARTING_MONEY,
} from '../data/balance';
import { STARTER_MARE } from '../data/starters';
import { addJournal, cloneHorse, createEmptyCareToday } from './helpers';

/**
 * 创建新游戏（[SYS] §6.1）：一间破屋 + 母马晚霞 + 1200 铃铛币；初始马厩容量 3。
 * @param seed 随机种子；省略时使用固定的 DEFAULT_SEED（需要每局不同请传 Date.now()）
 */
export function createNewGame(seed?: number): GameState {
  const base = seed === undefined || !Number.isFinite(seed) ? DEFAULT_SEED : Math.floor(seed);
  const normalizedSeed = base >>> 0;

  const mare = cloneHorse(STARTER_MARE);
  mare.trainedToday = 0;
  mare.lastCompetedDay = 0;
  mare.breedingCooldownUntilDay = 0;
  mare.careToday = createEmptyCareToday();

  const state: GameState = {
    version: SAVE_VERSION,
    seed: normalizedSeed,
    rngState: normalizedSeed,
    day: STARTING_DAY,
    hour: STARTING_HOUR,
    money: STARTING_MONEY,
    horses: [mare],
    staff: [],
    upgrades: {},
    market: { purchased: [] },
    competitionLog: [],
    journal: [],
    totals: { earned: 0, spent: 0, competitions: 0, wins: 0, foals: 0 },
    nextHorseId: 2,
  };

  addJournal(state, '你回到了外婆留下的风铃马场，栗色母马晚霞正甩着尾巴等你。', 'system');
  return state;
}
