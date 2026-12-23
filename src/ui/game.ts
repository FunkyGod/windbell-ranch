/**
 * 游戏控制器：唯一与 src/sim/index.ts 交互的状态门面。
 * 负责：读写存档、执行模拟动作、目标清单、跨日结算摘要、选中马匹。
 */
import {
  createNewGame,
  tickHour,
  careAction,
  trainHorse,
  enterCompetition,
  previewBreeding,
  breedHorses,
  buyUpgrade,
  hireStaff,
  buyHorse,
  sellHorse,
  getUpkeepBreakdown,
  type ActionResult,
  type BreedingPreview,
  type CareAction,
  type CompetitionResult,
  type GameState,
  type JournalEntry,
  type TrainingActivityId,
  type UpkeepBreakdown,
} from '../sim/index.ts';
import {
  GOAL_DEFS,
  clearSave,
  defaultMeta,
  loadSave,
  writeSave,
  type GoalFlags,
  type UiMeta,
} from './save.ts';

export interface DaySummary {
  day: number;
  hour: number;
  daysCrossed: number;
  moneyBefore: number;
  moneyAfter: number;
  upkeep: UpkeepBreakdown | null;
  entries: JournalEntry[];
}

export interface ChangeEvent {
  kind: 'action' | 'tick' | 'switch' | 'meta' | 'reset';
  daySummaries: DaySummary[];
  achieved: Array<{ key: keyof GoalFlags; label: string; icon: string }>;
}

interface Snapshot {
  day: number;
  hour: number;
  money: number;
  journalLen: number;
  upkeep: UpkeepBreakdown;
}

export interface SaveInfo {
  status: 'saved' | 'unavailable' | 'error';
  message: string;
  savedAt: number;
}

export class GameController {
  state: GameState;
  meta: UiMeta;
  /** 本次启动是否为新游戏（无有效存档） */
  isNewGame = false;
  saveInfo: SaveInfo = { status: 'saved', message: '已自动保存', savedAt: 0 };
  /** 启动时的读档提示（损坏回退 / 存储不可用） */
  loadNotice: string | null = null;

  private listeners = new Set<(e: ChangeEvent) => void>();

  constructor() {
    this.state = createNewGame();
    this.meta = defaultMeta();
    this.boot();
  }

  private boot() {
    const loaded = loadSave();
    if (loaded.ok && loaded.state) {
      this.state = loaded.state;
      this.meta = loaded.meta ?? defaultMeta();
      this.isNewGame = false;
      this.saveInfo = { status: 'saved', message: '已读取上次存档', savedAt: Date.now() };
      this.ensureSelection();
      return;
    }
    // 新游戏（首次进入 / 存档损坏回退 / 存储不可用）
    this.state = createNewGame();
    this.meta = defaultMeta();
    this.isNewGame = true;
    this.ensureSelection();
    if (loaded.unavailable) {
      this.saveInfo = { status: 'unavailable', message: loaded.message ?? '存档暂不可用', savedAt: 0 };
      this.loadNotice = loaded.message ?? '浏览器本地存储不可用，本次游玩不会自动保存。';
    } else if (loaded.corrupt) {
      this.loadNotice = loaded.message ?? '存档损坏，已回退到新游戏。';
    } else {
      this.loadNotice = null;
    }
    this.persist();
  }

  onChange(fn: (e: ChangeEvent) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emit(e: ChangeEvent) {
    for (const fn of this.listeners) fn(e);
  }

  // ---------------- 选中马匹 ----------------
  private ensureSelection() {
    const id = this.meta.selectedHorseId;
    if (!id || !this.state.horses.some((h) => h.id === id)) {
      this.meta.selectedHorseId = this.state.horses[0]?.id ?? null;
    }
  }

  selectedId(): string {
    this.ensureSelection();
    return this.meta.selectedHorseId ?? this.state.horses[0]?.id ?? '';
  }

  selected() {
    return this.state.horses.find((h) => h.id === this.selectedId()) ?? this.state.horses[0] ?? null;
  }

  switchHorse(id: string, silent = false) {
    if (!this.state.horses.some((h) => h.id === id)) return;
    if (this.meta.selectedHorseId === id) return;
    this.meta.selectedHorseId = id;
    this.persist();
    if (!silent) this.emit({ kind: 'switch', daySummaries: [], achieved: [] });
  }

  stepHorse(delta: number) {
    const horses = this.state.horses;
    if (horses.length === 0) return;
    const idx = Math.max(0, horses.findIndex((h) => h.id === this.selectedId()));
    const next = horses[(idx + delta + horses.length) % horses.length];
    if (next) this.switchHorse(next.id);
  }

  // ---------------- 存档 ----------------
  persist() {
    const res = writeSave(this.state, this.meta);
    if (res.ok) {
      this.saveInfo = { status: 'saved', message: '已自动保存', savedAt: res.savedAt ?? Date.now() };
    } else {
      this.saveInfo = {
        status: res.reason === 'unavailable' ? 'unavailable' : 'error',
        message: res.message ?? '存档失败',
        savedAt: 0,
      };
    }
    return res;
  }

  manualSave(): SaveInfo {
    this.persist();
    return this.saveInfo;
  }

  markGuideSeen() {
    if (this.meta.guideSeen) return;
    this.meta.guideSeen = true;
    this.persist();
  }

  restart() {
    clearSave();
    this.state = createNewGame((Date.now() ^ (Math.random() * 0x7fffffff)) >>> 0);
    this.meta = defaultMeta();
    this.isNewGame = true;
    this.loadNotice = null;
    this.ensureSelection();
    this.persist();
    this.emit({ kind: 'reset', daySummaries: [], achieved: [] });
  }

  // ---------------- 内部：快照 / 提交 ----------------
  private snapshot(): Snapshot {
    return {
      day: this.state.day,
      hour: this.state.hour,
      money: this.state.money,
      journalLen: this.state.journal.length,
      upkeep: getUpkeepBreakdown(this.state),
    };
  }

  private buildSummaries(before: Snapshot): DaySummary[] {
    const daysCrossed = this.state.day - before.day;
    if (daysCrossed <= 0) return [];
    const entries = this.state.journal.slice(Math.min(before.journalLen, this.state.journal.length));
    const upkeep: UpkeepBreakdown | null = before.upkeep
      ? {
          stable: before.upkeep.stable * daysCrossed,
          horses: before.upkeep.horses * daysCrossed,
          staff: before.upkeep.staff * daysCrossed,
          discount: before.upkeep.discount * daysCrossed,
          total: before.upkeep.total * daysCrossed,
        }
      : null;
    return [
      {
        day: this.state.day,
        hour: this.state.hour,
        daysCrossed,
        moneyBefore: before.money,
        moneyAfter: this.state.money,
        upkeep,
        entries,
      },
    ];
  }

  private commit(before: Snapshot, kind: ChangeEvent['kind'] = 'action'): ChangeEvent {
    // 目标达成检测
    const g = this.meta.goals;
    const achieved: ChangeEvent['achieved'] = [];
    const mark = (key: keyof GoalFlags) => {
      if (!g[key]) {
        g[key] = true;
        const def = GOAL_DEFS.find((d) => d.key === key);
        if (def) achieved.push({ key, label: def.label, icon: def.icon });
      }
    };
    // 从状态推断（例如读了旧存档后第一次操作）
    if (this.state.totals.competitions > 0) mark('compete');
    if (this.state.totals.foals > 0) mark('breed');
    if (this.state.staff.length > 0 || Object.values(this.state.upgrades).some((v) => v > 0)) mark('build');
    const j = this.state.journal;
    if (j.some((e) => e.kind === 'care')) mark('care');
    if (j.some((e) => e.kind === 'train')) mark('train');

    this.ensureSelection();
    this.persist();
    const event: ChangeEvent = { kind, daySummaries: this.buildSummaries(before), achieved };
    this.emit(event);
    return event;
  }

  // ---------------- 照料 ----------------
  care(action: CareAction, horseId: string, quality?: number): { result: ActionResult; event: ChangeEvent } {
    const before = this.snapshot();
    const result = careAction(this.state, horseId, action, quality);
    if (result.ok) {
      if (!this.meta.goals.care) this.meta.goals.care = true;
    }
    const event = this.commit(before, 'action');
    return { result, event };
  }

  // ---------------- 训练 ----------------
  train(activity: TrainingActivityId, horseId: string): { result: ActionResult; event: ChangeEvent } {
    const before = this.snapshot();
    const result = trainHorse(this.state, horseId, activity);
    if (result.ok && !this.meta.goals.train) this.meta.goals.train = true;
    const event = this.commit(before, 'action');
    return { result, event };
  }

  // ---------------- 比赛 ----------------
  compete(horseId: string, eventId: string): { result: CompetitionResult; event: ChangeEvent } {
    const before = this.snapshot();
    const result = enterCompetition(this.state, horseId, eventId);
    if (result.ok && !this.meta.goals.compete) this.meta.goals.compete = true;
    const event = this.commit(before, 'action');
    return { result, event };
  }

  // ---------------- 繁育 ----------------
  breedingPreview(damId: string, sireId: string): BreedingPreview {
    return previewBreeding(this.state, damId, sireId);
  }

  breed(damId: string, sireId: string): { result: ActionResult; event: ChangeEvent } {
    const before = this.snapshot();
    const result = breedHorses(this.state, damId, sireId);
    if (result.ok && !this.meta.goals.breed) this.meta.goals.breed = true;
    const event = this.commit(before, 'action');
    return { result, event };
  }

  // ---------------- 经营 ----------------
  buyUpgrade(upgradeId: string): { result: ActionResult; event: ChangeEvent } {
    const before = this.snapshot();
    const result = buyUpgrade(this.state, upgradeId);
    if (result.ok && !this.meta.goals.build) this.meta.goals.build = true;
    const event = this.commit(before, 'action');
    return { result, event };
  }

  hireStaff(staffId: string): { result: ActionResult; event: ChangeEvent } {
    const before = this.snapshot();
    const result = hireStaff(this.state, staffId);
    if (result.ok && !this.meta.goals.build) this.meta.goals.build = true;
    const event = this.commit(before, 'action');
    return { result, event };
  }

  buyHorse(offerId: string): { result: ActionResult; event: ChangeEvent } {
    const before = this.snapshot();
    const result = buyHorse(this.state, offerId);
    const event = this.commit(before, 'action');
    return { result, event };
  }

  sellHorse(horseId: string): { result: ActionResult; event: ChangeEvent } {
    const before = this.snapshot();
    const result = sellHorse(this.state, horseId);
    if (result.ok && this.meta.selectedHorseId === horseId) {
      this.meta.selectedHorseId = this.state.horses[0]?.id ?? null;
    }
    const event = this.commit(before, 'action');
    return { result, event };
  }

  // ---------------- 时间 ----------------
  tick(hours = 1): { event: ChangeEvent; summaries: DaySummary[] } {
    const before = this.snapshot();
    tickHour(this.state, hours);
    const event = this.commit(before, 'tick');
    return { event, summaries: event.daySummaries };
  }

  restToMorning(): { event: ChangeEvent; summaries: DaySummary[]; hours: number } {
    const h = this.state.hour;
    const hours = h < 6 ? 6 - h : 24 - h + 6;
    const r = this.tick(hours);
    return { ...r, hours };
  }

  goalsDoneCount(): number {
    return GOAL_DEFS.reduce((n, g) => n + (this.meta.goals[g.key] ? 1 : 0), 0);
  }
}
