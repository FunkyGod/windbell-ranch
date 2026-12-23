/** 顶部/侧边 HUD 与 Toast 更新器（仅状态变化时写 DOM）。 */
import {
  CONDITION_DEFS,
  COATS,
  TRAITS,
  getTrainingSessionsMax,
  type HorseStats,
} from '../sim/index.ts';
import { periodOf } from '../render/scene.ts';
import {
  STAT_DEFS,
  ageLabel,
  coatEmoji,
  coatName,
  esc,
  horseSwatchStyle,
  markingsLabel,
  sexClass,
  sexLabel,
  statDef,
} from './dom.ts';
import type { GameController } from './game.ts';

const WEATHERS = ['微风', '晴朗', '薄云', '和风', '暖阳'];

export class Hud {
  private ctrl: GameController;
  private q: <T extends HTMLElement = HTMLElement>(sel: string) => T;
  private statRows = new Map<string, { row: HTMLElement; fill: HTMLElement; val: HTMLElement }>();
  private lastMoney: number | null = null;
  private lastDay = '';
  private flashTimer = 0;

  constructor(ctrl: GameController) {
    this.ctrl = ctrl;
    this.q = <T extends HTMLElement = HTMLElement>(sel: string) => {
      const el = document.querySelector(sel);
      if (!el) throw new Error(`缺少界面元素：${sel}`);
      return el as T;
    };
    this.buildStatRows();
  }

  private buildStatRows() {
    const list = this.q('#stats-list');
    list.innerHTML = '';
    this.statRows.clear();
    for (const def of STAT_DEFS) {
      const row = document.createElement('div');
      row.className = 'stat-row';
      row.dataset.stat = def.key;
      row.title = def.label;
      row.innerHTML = `<span class="stat-ico" aria-hidden="true"><img src="./assets/art/ui/${def.iconFile}.svg" alt="" draggable="false" data-fb="${def.icon}" onerror="this.outerHTML=this.dataset.fb"></span><span class="stat-label">${def.label}</span><div class="stat-track"><i class="stat-fill" style="background:${def.color}"></i></div><span class="stat-val">0</span>`;
      list.appendChild(row);
      const fill = row.querySelector<HTMLElement>('.stat-fill')!;
      const val = row.querySelector<HTMLElement>('.stat-val')!;
      this.statRows.set(def.key, { row, fill, val });
    }
  }

  update() {
    const st = this.ctrl.state;
    const horse = this.ctrl.selected();

    // 时间
    const hour = ((Math.floor(st.hour) % 24) + 24) % 24;
    const period = periodOf(hour);
    this.q('#day-num').textContent = String(st.day);
    this.q('#hour-num').textContent = `${String(hour).padStart(2, '0')}:00`;
    this.q('#period-icon').textContent = period.icon;
    this.q('#period-label').textContent = period.label;
    this.q('#weather-label').textContent = WEATHERS[(st.day + (st.seed % 5)) % WEATHERS.length];

    // 金钱
    const moneyEl = this.q('#money-num');
    moneyEl.textContent = String(st.money);
    const card = this.q('.money-card');
    if (this.lastMoney !== null && this.lastMoney !== st.money) {
      card.classList.remove('flash-up', 'flash-down');
      void card.offsetWidth;
      card.classList.add(st.money > this.lastMoney ? 'flash-up' : 'flash-down');
      window.clearTimeout(this.flashTimer);
      this.flashTimer = window.setTimeout(() => card.classList.remove('flash-up', 'flash-down'), 750);
    }
    this.lastMoney = st.money;

    // 马匹标题
    const nameEl = this.q('#horse-name');
    const metaEl = this.q('#horse-meta');
    const prev = this.q<HTMLButtonElement>('#horse-prev');
    const next = this.q<HTMLButtonElement>('#horse-next');
    if (horse) {
      nameEl.textContent = horse.name;
      metaEl.textContent = `${sexLabel(horse.sex)} · ${coatName(horse)} · ${ageLabel(horse)}`;
      prev.disabled = st.horses.length <= 1;
      next.disabled = st.horses.length <= 1;
    } else {
      nameEl.textContent = '还没有马';
      metaEl.textContent = '去马市接一匹伙伴吧';
      prev.disabled = true;
      next.disabled = true;
    }

    // 状态面板
    const thisDay = `${st.day}`;
    if (horse) {
      this.q('#stats-name').textContent = horse.name;
      this.q('#stats-breed').textContent = `${coatName(horse)} · ${markingsLabel(horse)} · ${ageLabel(horse)}`.replace(
        ' · 还有',
        '（还有',
      );
      const badge = this.q('#stats-sex');
      badge.textContent = sexLabel(horse.sex);
      badge.className = `stats-badge ${sexClass(horse.sex)}`;
      const avatar = this.q('#stats-avatar');
      avatar.style.cssText = horseSwatchStyle(horse.coat);
      avatar.textContent = coatEmoji(horse.coat);

      for (const def of STAT_DEFS) {
        const row = this.statRows.get(def.key);
        if (!row) continue;
        const raw = horse.stats[def.key as keyof HorseStats];
        const v = Number.isFinite(raw) ? Math.max(0, Math.min(100, raw)) : 0;
        row.fill.style.width = `${v}%`;
        row.val.textContent = String(Math.round(v));
        row.row.classList.toggle('low', def.lowAt >= 0 && v < def.lowAt);
        row.row.title = `${def.label} ${Math.round(v)} / 100`;
      }

      // 伤病
      const cond = this.q('#conditions-row');
      if (horse.conditions.length > 0) {
        cond.innerHTML = horse.conditions
          .map((c) => {
            const def = CONDITION_DEFS[c];
            return `<span class="pill warn" title="${esc(def?.description ?? '')}">🩹 ${esc(def?.name ?? c)}</span>`;
          })
          .join('');
      } else {
        cond.innerHTML = '';
      }
      // 性格
      const traits = this.q('#traits-row');
      if (horse.traits.length > 0) {
        traits.innerHTML = horse.traits
          .map((t) => {
            const def = TRAITS[t];
            return `<span class="pill trait" title="${esc(def?.description ?? '')}">✦ ${esc(def?.name ?? t)}</span>`;
          })
          .join('');
      } else {
        traits.innerHTML = '';
      }
    }
    void thisDay;

    // 存档状态
    const saveLabel = this.q('#save-label');
    const info = this.ctrl.saveInfo;
    saveLabel.textContent =
      info.status === 'saved' ? '已自动保存' : info.status === 'unavailable' ? '存档暂不可用' : '存档失败';
    saveLabel.title = info.message;
    saveLabel.dataset.status = info.status;

    // 目标进度
    const done = this.ctrl.goalsDoneCount();
    const goalsEl = this.q('#goals-count');
    if (goalsEl) {
      goalsEl.textContent = `${done}/5`;
      goalsEl.classList.toggle('all-done', done >= 5);
    }

    // 操作菜单可用性（禁用时给出原因）
    const feedBtn = document.querySelector<HTMLButtonElement>('.menu-btn[data-action="feed"]');
    if (feedBtn && horse) {
      const fed = horse.careToday?.feed ?? 0;
      const full = fed >= 2;
      feedBtn.disabled = full;
      feedBtn.title = full ? `${horse.name}今天已经吃饱了（每天最多喂 2 次）` : '喂食：花费 5 金币，恢复心情与健康';
    }
    const medBtn = document.querySelector<HTMLButtonElement>('.menu-btn[data-action="medical"]');
    if (medBtn && horse) {
      const none = horse.conditions.length === 0;
      medBtn.disabled = none;
      medBtn.title = none
        ? `${horse.name}很健康，不需要治疗`
        : `医疗：处理${horse.conditions.map((c) => CONDITION_DEFS[c]?.name ?? c).join('、')}`;
    }
    const trainBtn = document.querySelector<HTMLButtonElement>('.menu-btn[data-action="train"]');
    if (trainBtn && horse) {
      const left = getTrainingSessionsMax(st) - horse.trainedToday;
      trainBtn.title =
        horse.sex === 'foal'
          ? '幼驹长大成年后才能训练'
          : left <= 0
            ? '今日训练次数已用完，休息后再来吧'
            : `训练：今日还可训练 ${left} 次`;
    }
  }

  toast(message: string, kind: 'good' | 'bad' | 'info' = 'info', delta = '', duration?: number) {
    const stack = this.q('#toast-stack');
    while (stack.children.length >= 4) stack.removeChild(stack.firstElementChild!);
    const el = document.createElement('div');
    el.className = `toast ${kind}`;
    el.innerHTML = `<span>${esc(message)}</span>${delta ? `<span class="toast-delta">${esc(delta)}</span>` : ''}`;
    stack.appendChild(el);
    const ms = duration ?? (kind === 'bad' ? 4200 : 3200);
    window.setTimeout(() => {
      el.classList.add('out');
      window.setTimeout(() => el.remove(), 380);
    }, ms);
  }
}

export { statDef };
