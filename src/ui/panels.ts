/**
 * 弹窗面板：训练 / 比赛 / 比赛结果 / 繁育 / 商店(马市·升级·出售) / 员工 /
 * 图书馆 / 马匹名册 / 目标与引导 / 日结算 / 二次确认。
 * 每个面板返回 HTML 字符串 + bind()，由 App 挂载到 #modal-root。
 */
import {
  BREEDING_COOLDOWN_DAYS,
  BREEDING_FEE,
  COMPETITION_EVENT_LIST,
  CONDITION_DEFS,
  COATS,
  FOAL_MATURE_DAYS,
  STAFF_LIST,
  TRAINING_ACTIVITY_LIST,
  UPGRADE_LIST,
  getDiscoveredRoutes,
  getHorseSaleValue,
  getMarketOffers,
  getStableCapacity,
  getTrainingSessionsMax,
  getUnlockedLibraryEntries,
  getUpgradeCost,
  getUpgradeLevel,
  getUpkeepBreakdown,
  TRAITS,
  type ActionResult,
  type BreedingPreview,
  type CompetitionEvent,
  type CompetitionResult,
  type Horse,
  type MarketOfferView,
  type TrainingActivityDef,
  type TrainingActivityId,
} from '../sim/index.ts';
import { periodOf } from '../render/scene.ts';
import {
  GOAL_DEFS,
  type GoalFlags,
} from './save.ts';
import type { DaySummary, GameController } from './game.ts';
import {
  STAT_DEFS,
  ageLabel,
  coatEmoji,
  coatName,
  conditionName,
  deltaText,
  esc,
  fmtSigned,
  horseSwatchStyle,
  markingsLabel,
  pct,
  resultToastText,
  sexClass,
  sexLabel,
  traitName,
  trainingLeft,
} from './dom.ts';
import { getStatLabel } from './dom.ts';

export type PanelName =
  | 'train'
  | 'compete'
  | 'result'
  | 'breed'
  | 'shop'
  | 'staff'
  | 'library'
  | 'roster'
  | 'goals'
  | 'guide'
  | 'day'
  | 'confirm';

export type PanelParams = Record<string, unknown>;

export interface ConfirmOptions {
  title: string;
  icon?: string;
  message: string;
  detail?: string;
  confirmText?: string;
  cancelText?: string;
  danger?: boolean;
  onConfirm: () => void;
}

export interface PanelHost {
  readonly ctrl: GameController;
  openPanel(name: PanelName, params?: PanelParams): void;
  closePanel(): void;
  refreshPanel(): void;
  selectHorse(id: string): void;
  confirm(opts: ConfirmOptions): void;
  doTrain(activity: TrainingActivityId): void;
  doCompete(horseId: string, eventId: string): void;
  doBreed(damId: string, sireId: string): void;
  doUpgrade(id: string): void;
  doHire(id: string): void;
  doBuyHorse(id: string): void;
  doSell(id: string): void;
  doNextHour(): void;
  doRest(): void;
  enterGroom(): void;
  updateGuideSeen(): void;
  toast(message: string, kind?: 'good' | 'bad' | 'info', delta?: string): void;
}

export interface PanelRender {
  title: string;
  icon: string;
  subtitle?: string;
  narrow?: boolean;
  body: string;
  footer?: string;
  bind?: (root: HTMLElement) => void;
}

// ---------------- 共用小片段 ----------------
function statChips(deltas?: Partial<Record<string, number>>): string {
  if (!deltas) return '';
  const parts: string[] = [];
  for (const def of STAT_DEFS) {
    const v = deltas[def.key];
    if (v !== undefined && Math.abs(v) > 0.04) {
      const pos = v > 0;
      parts.push(
        `<span class="gain-chip${pos ? '' : ' cost-chip'}">${def.label} ${fmtSigned(Math.round(v * 10) / 10)}</span>`,
      );
    }
  }
  return parts.join('');
}

function miniBar(value: number, max: number, color: string): string {
  const w = Math.max(0, Math.min(100, max > 0 ? (value / max) * 100 : 0));
  return `<div class="stat-track" style="flex:1"><i class="stat-fill" style="width:${w}%;background:${color}"></i></div>`;
}

const UPGRADE_ICONS: Record<string, string> = {
  stable_expand: '🏡',
  breeding_lab: '🧬',
  training_ring: '🏟️',
  tack_room: '🎒',
  feed_store: '🌾',
  vet_kit: '🧰',
};

const STAFF_ICONS: Record<string, string> = {
  stablehand: '🧹',
  trainer: '🏇',
  vet: '🩺',
};

const DISCIPLINE_LABEL: Record<string, string> = {
  showjumping: '场地障碍赛',
  crosscountry: '越野赛',
};

const DISCIPLINE_ICON: Record<string, string> = {
  showjumping: '🚧',
  crosscountry: '🌲',
};

const LEVEL_LABEL: Record<number, string> = { 1: '入门', 2: '进阶', 3: '高级' };

// ============================================================
// 训练
// ============================================================
function renderTrain(host: PanelHost): PanelRender {
  const { state } = host.ctrl;
  const horse = host.ctrl.selected();
  const maxSessions = getTrainingSessionsMax(state);
  let body = '';

  if (!horse) {
    return {
      title: '训练',
      icon: '🏋️',
      subtitle: '马场里还没有马匹',
      body: `<div class="empty-state"><span class="big">🐴</span>去马市接一匹马回来吧。</div>`,
    };
  }

  const left = trainingLeft(state, horse);
  const isFoal = horse.sex === 'foal';
  const hasCondition = horse.conditions.length > 0;

  body += `<div class="intro-note">
    正在训练：<b>${esc(horse.name)}</b>（${esc(coatName(horse))}）
    · 今日剩余训练次数 <b>${left} / ${maxSessions}</b>
    · 当前心情 <b>${Math.round(horse.stats.mood)}</b> / 健康 <b>${Math.round(horse.stats.health)}</b>
  </div>`;

  if (isFoal) {
    const days = Math.max(0, FOAL_MATURE_DAYS - horse.ageDays);
    body += `<div class="intro-note">🐣 <b>${esc(horse.name)}</b>还是幼驹，还有 <b>${days}</b> 天长大成年；成年后就能训练和参赛了。先好好照料它吧。</div>`;
  } else if (hasCondition) {
    body += `<div class="intro-note">🩹 <b>${esc(horse.name)}</b>有伤在身（${esc(
      horse.conditions.map((c) => conditionName(c)).join('、'),
    )}），先治疗好再训练吧。</div>`;
  } else if (left <= 0) {
    body += `<div class="intro-note">😴 今天的训练次数已经用完了。点击「休息到清晨」或推进到明天即可恢复次数。</div>`;
  }

  body += `<div class="card-grid">`;
  for (const act of TRAINING_ACTIVITY_LIST) {
    const def = act as TrainingActivityDef;
    const statVal = horse.stats[def.stat];
    const cap = horse.potential[def.stat];
    let reason = '';
    if (isFoal) reason = '幼驹成年后才能训练';
    else if (hasCondition) reason = '有伤在身，请先医疗';
    else if (left <= 0) reason = '今日训练次数已用完';
    else if (statVal >= cap) reason = `${def.statName}已达潜力上限`;
    const disabled = reason !== '';
    const lowFunds = state.money < def.cost;
    const icon = def.id === 'strength' ? '💪' : def.id === 'courage' ? '🌟' : '🏃';
    const condName = CONDITION_DEFS[def.condition]?.name ?? def.condition;
    const risk = Math.round(def.conditionBaseChance * 100);
    body += `
      <div class="opt-card train-card${disabled ? ' disabled' : ''}">
        <div class="opt-head">
          <span class="opt-ico">${icon}</span>
          <div>
            <div class="opt-title">${esc(def.name)}</div>
            <div class="opt-sub">提升${esc(def.statName)} · 潜力上限 ${Math.round(cap)}</div>
          </div>
        </div>
        <p class="opt-desc">${esc(def.description)}</p>
        <div class="preview-stat" style="margin-bottom:2px">
          <span class="stat-label">${esc(def.statName)}</span>
          ${miniBar(statVal, 100, '#c4705a')}
          <b>${Math.round(statVal)}</b>
        </div>
        <div class="gain-row">
          <span class="gain-chip">预计 ${esc(def.statName)} +${def.baseGain.toFixed(1)}</span>
          <span class="gain-chip cost-chip">费用 ${def.cost} 金币</span>
          <span class="gain-chip cost-chip">心情 -${def.moodCost}</span>
          <span class="gain-chip cost-chip">洁净 -${def.cleanlinessCost}</span>
          <span class="gain-chip cost-chip">健康 -${def.healthCost}</span>
          <span class="gain-chip cost-chip">${esc(condName)}风险约 ${risk}%</span>
        </div>
        ${disabled ? `<div class="disabled-reason">⚠ ${esc(reason)}</div>` : ''}
        ${!disabled && lowFunds ? `<div class="disabled-reason" style="color:#8a6a2f">💰 金币不足 ${def.cost - state.money}：按零资金保底规则仍可训练，本次只扣现有 ${state.money} 金币。</div>` : ''}
        <button class="btn ${disabled ? '' : 'primary'} wide small" data-train="${def.id}" ${
          disabled ? 'disabled' : ''
        }>${disabled ? '暂不可训练' : `开始训练（${def.cost} 金币）`}</button>
      </div>`;
  }
  body += `</div>`;
  body += `<div class="intro-note" style="margin-top:12px;margin-bottom:0">训练效果会受心情、健康、洁净度、性格、训练场与教练加成影响；连续训练会增加伤病风险。</div>`;

  return {
    title: '训练',
    icon: '🏋️',
    subtitle: '选择训练项目，提升马儿的能力（每日有次数上限）',
    body,
    footer: `<span class="footer-note">今日剩余训练次数：<b>${left} / ${maxSessions}</b></span><button class="btn ghost" data-close>关闭</button>`,
    bind(root) {
      root.querySelectorAll<HTMLButtonElement>('[data-train]').forEach((btn) => {
        btn.addEventListener('click', () => host.doTrain(btn.dataset.train as TrainingActivityId));
      });
    },
  };
}

// ============================================================
// 比赛
// ============================================================
interface EventCheck {
  event: CompetitionEvent;
  reasons: string[];
}

function eventBlockers(state: GameController['state'], horse: Horse, event: CompetitionEvent): string[] {
  const reasons: string[] = [];
  if (horse.sex === 'foal') reasons.push('幼驹成年后才能参赛');
  if (horse.conditions.length > 0) reasons.push('有伤在身，先治疗');
  if (horse.lastCompetedDay === state.day) reasons.push('今天已经参加过比赛，明天再来');
  if (horse.ageDays < event.minAgeDays) reasons.push(`日龄不足（需要 ${event.minAgeDays} 日龄）`);
  for (const stat of ['muscle', 'courage', 'stamina'] as const) {
    const req = event.minStats[stat];
    if (req !== undefined && horse.stats[stat] < req) {
      reasons.push(`${getStatLabel(stat)}不足（${Math.floor(horse.stats[stat])}/${req}）`);
    }
  }
  // 零资金保底（DESIGN_SYSTEMS §6.8）：1 级赛事（入门）金币不足时仍可报名，按 charged=min(money, entryFee) 扣费
  if (event.level > 1 && state.money < event.entryFee) reasons.push(`金币不足（报名费 ${event.entryFee}）`);
  return reasons;
}

function renderCompete(host: PanelHost): PanelRender {
  const { state } = host.ctrl;
  const horse = host.ctrl.selected();
  if (!horse) {
    return {
      title: '比赛',
      icon: '🏆',
      subtitle: '暂无可用马匹',
      body: `<div class="empty-state"><span class="big">🏇</span>先去马市接一匹马吧。</div>`,
    };
  }

  const checks: EventCheck[] = COMPETITION_EVENT_LIST.map((event) => ({
    event,
    reasons: eventBlockers(state, horse, event),
  }));
  const eligible = checks.filter((c) => c.reasons.length === 0).length;

  let body = `<div class="intro-note">
    参赛马匹：<b>${esc(horse.name)}</b>（${esc(sexLabel(horse.sex))}）
    · 力量 <b>${Math.round(horse.stats.muscle)}</b> · 勇气 <b>${Math.round(horse.stats.courage)}</b> · 耐力 <b>${Math.round(horse.stats.stamina)}</b>
    · 健康 <b>${Math.round(horse.stats.health)}</b> · 心情 <b>${Math.round(horse.stats.mood)}</b>
    <br>当前可报名 <b>${eligible}</b> 场；每匹马每天只能参加 1 场比赛，报名费从资金中扣除。
  </div>`;

  for (const disc of ['showjumping', 'crosscountry'] as const) {
    const list = checks.filter((c) => c.event.discipline === disc);
    body += `<div class="section-title"><span>${DISCIPLINE_ICON[disc]}</span> ${DISCIPLINE_LABEL[disc]}</div>`;
    body += `<div class="card-grid two">`;
    for (const { event, reasons } of list) {
      const ok = reasons.length === 0;
      const guaranteed = event.level === 1 && state.money < event.entryFee;
      const stars = '★'.repeat(event.level) + '☆'.repeat(3 - event.level);
      const reqChips = (['muscle', 'courage', 'stamina'] as const)
        .filter((s) => event.minStats[s] !== undefined)
        .map((s) => {
          const req = event.minStats[s]!;
          const good = horse.stats[s] >= req;
          return `<span class="gain-chip${good ? '' : ' cost-chip'}">${good ? '✓' : '✗'} ${getStatLabel(s)} ≥ ${req}</span>`;
        })
        .join('');
      const ageChip =
        event.minAgeDays > 0
          ? `<span class="gain-chip${horse.ageDays >= event.minAgeDays ? '' : ' cost-chip'}">${
              horse.ageDays >= event.minAgeDays ? '✓' : '✗'
            } ${event.minAgeDays} 日龄</span>`
          : '';
      body += `
        <div class="opt-card${ok ? '' : ' disabled'}">
          <div class="opt-head">
            <span class="opt-ico">${DISCIPLINE_ICON[disc]}</span>
            <div>
              <div class="opt-title">${esc(event.name)}</div>
              <div class="opt-sub">${LEVEL_LABEL[event.level] ?? ''} · <span style="color:#d9a933">${stars}</span> · ${event.rivalCount} 位对手</div>
            </div>
          </div>
          <p class="opt-desc">${esc(event.description)}</p>
          <div class="gain-row">
            <span class="gain-chip cost-chip">报名费 ${event.entryFee}</span>
            <span class="gain-chip">🥇 ${event.prizes[0]}</span>
            <span class="gain-chip">🥈 ${event.prizes[1]}</span>
            <span class="gain-chip">🥉 ${event.prizes[2]}</span>
          </div>
          <div class="gain-row">${reqChips}${ageChip}</div>
          <div class="opt-sub">评分权重：力量 ${Math.round(event.weights.muscle * 100)}% · 勇气 ${Math.round(
            event.weights.courage * 100,
          )}% · 耐力 ${Math.round(event.weights.stamina * 100)}%</div>
          ${event.level === 1 && state.money < event.entryFee ? `<div class="opt-sub" style="color:#8a6a2f">💰 金币不足：入门赛享受零资金保底，报名费只扣现有 ${state.money} 金币，余额不会为负。</div>` : ''}
          ${ok ? '' : `<div class="disabled-reason">⚠ ${esc(reasons.join('；'))}</div>`}
          <div class="opt-foot">
            <span class="cost${ok ? '' : ' lack'}">${ok ? (guaranteed ? `已达标，可以报名（保底扣 ${state.money} 金币）` : '已达标，可以报名') : '暂不可报名'}</span>
            <button class="btn ${ok ? 'primary' : ''} small" data-enter="${event.id}" ${ok ? '' : 'disabled'}>${
              ok ? (guaranteed ? `报名（按现有 ${state.money} 金币）` : `报名（${event.entryFee} 金币）`) : '未达标'
            }</button>
          </div>
        </div>`;
    }
    body += `</div>`;
  }

  // 已发现的越野路线
  const routes = getDiscoveredRoutes(state);
  if (routes.length > 0) {
    body += `<div class="section-title" style="margin-top:14px"><span>🗺️</span> 已发现的越野路线</div>`;
    body += `<ul class="detail-list">${routes
      .map(
        (r) =>
          `<li><span><b>${esc(r.name)}</b>（${esc(r.terrain)}）— ${esc(r.description)} <span style="opacity:.75">${esc(r.lore)}</span></span></li>`,
      )
      .join('')}</ul>`;
  }

  return {
    title: '比赛',
    icon: '🏆',
    subtitle: '选择赛事报名，按属性与临场发挥角逐前三名奖金',
    body,
    footer: `<span class="footer-note">当前资金：<b>${state.money}</b> 金币 · 今日已参赛：${
      horse.lastCompetedDay === state.day ? '<b>已参赛</b>' : '<b>未参赛</b>'
    }</span><button class="btn ghost" data-close>关闭</button>`,
    bind(root) {
      root.querySelectorAll<HTMLButtonElement>('[data-enter]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const eventId = btn.dataset.enter!;
          const event = COMPETITION_EVENT_LIST.find((e) => e.id === eventId);
          if (!event) return;
          const guaranteed = event.level === 1 && state.money < event.entryFee;
          host.confirm({
            title: `报名「${event.name}」？`,
            icon: '🏆',
            message: guaranteed
              ? `将为「${horse.name}」报名「${event.name}」：报名费 ${event.entryFee} 金币，当前资金不足，将按现有 ${state.money} 金币扣除（零资金保底，余额不会为负），比赛结束后结算名次与奖金。`
              : `将为「${horse.name}」缴纳报名费 ${event.entryFee} 金币，比赛结束后结算名次与奖金。`,
            detail: `第 1 名 ${event.prizes[0]} · 第 2 名 ${event.prizes[1]} · 第 3 名 ${event.prizes[2]} 金币，共 ${event.rivalCount} 位对手同场竞技。`,
            confirmText: `确认报名（${guaranteed ? Math.min(state.money, event.entryFee) : event.entryFee} 金币）`,
            onConfirm: () => host.doCompete(horse.id, event.id),
          });
        });
      });
    },
  };
}

// ============================================================
// 比赛结果
// ============================================================
function renderResult(host: PanelHost, params: PanelParams): PanelRender {
  const result = params.result as CompetitionResult | undefined;
  const { state } = host.ctrl;
  if (!result) {
    return { title: '比赛结果', icon: '🏆', body: `<div class="empty-state">没有比赛数据。</div>` };
  }

  if (!result.ok) {
    return {
      title: '比赛结果',
      icon: '🏆',
      narrow: true,
      subtitle: result.eventName || '报名未成功',
      body: `
        <div class="result-banner place-low">
          <span class="result-medal">😢</span>
          <h3>没能参赛</h3>
          <p>${esc(result.message)}</p>
        </div>
        <p class="intro-note" style="margin-bottom:0">这次没有扣除报名费，马匹状态也没有变化。调整好状态再来试试吧。</p>`,
      footer: `<button class="btn primary" data-close>知道了</button>`,
    };
  }

  const p = result.placement;
  const medal = p === 1 ? '🥇' : p === 2 ? '🥈' : p === 3 ? '🥉' : '🎽';
  const headline = p === 1 ? '冠军！' : p === 2 ? '亚军！' : p === 3 ? '季军！' : `第 ${p} 名`;
  const comment =
    p === 1
      ? `${result.horseName ?? '马儿'}和你的配合天衣无缝，全场为之欢呼！`
      : p <= 3
        ? `${result.horseName ?? '马儿'}站上了领奖台，真棒！`
        : `${result.horseName ?? '马儿'}顺利完赛，积累了宝贵经验，下次会更好。`;

  let body = `
    <div class="result-banner ${p === 1 ? 'place-1' : p <= 3 ? '' : 'place-low'}">
      <span class="result-medal">${medal}</span>
      <h3>${headline}</h3>
      <p>${esc(result.eventName)} · ${esc(result.horseName ?? '')}</p>
      <p style="margin-top:2px">${esc(comment)}</p>
    </div>
    <div class="result-lines">
      <div class="result-cell"><span>成绩</span><b>${result.score.toFixed(1)}</b></div>
      <div class="result-cell"><span>名次</span><b>${p} / ${result.totalEntrants}</b></div>
      <div class="result-cell"><span>奖金</span><b>+${result.prize}</b></div>
      <div class="result-cell"><span>报名费</span><b>-${result.entryFee}</b></div>
      <div class="result-cell"><span>净收入</span><b style="color:${result.net >= 0 ? '#4f6b32' : '#a4553f'}">${
        result.net >= 0 ? '+' : ''
      }${result.net}</b></div>
      <div class="result-cell"><span>赛后资金</span><b>${state.money}</b></div>
    </div>`;

  if (result.breakdown) {
    const b = result.breakdown;
    body += `<div class="section-title"><span>📊</span> 成绩构成</div>
      <div class="gain-row" style="margin-bottom:12px">
        <span class="gain-chip">属性加权 ${b.statScore.toFixed(1)}</span>
        <span class="gain-chip">状态系数 ×${b.wellness.toFixed(2)}</span>
        <span class="gain-chip">临场发挥 ×${b.formMultiplier.toFixed(2)}</span>
        <span class="gain-chip">性格加成 ${fmtSigned(b.traitBonus)}</span>
        <span class="gain-chip">员工加成 ${fmtSigned(b.staffBonus)}</span>
        <span class="gain-chip">随机浮动 ${fmtSigned(Math.round(b.randomDelta * 10) / 10)}</span>
      </div>`;
  }

  // 对手成绩
  if (result.rivals && result.rivals.length > 0) {
    const rows: Array<{ name: string; score: number; me?: boolean }> = result.rivals.map((r) => ({
      name: r.name,
      score: r.score,
    }));
    rows.push({ name: `${result.horseName ?? '你的马'}（你）`, score: result.score, me: true });
    // 成绩降序；同分时自己的马排前（与 sim 的名次规则一致）
    rows.sort((a, b) => b.score - a.score || (a.me ? -1 : b.me ? 1 : 0));
    body += `<div class="section-title"><span>🐎</span> 同场成绩</div>
      <ul class="detail-list">${rows
        .map(
          (r, i) =>
            `<li><span style="${r.me ? 'font-weight:700;color:#6b4a2f' : ''}">第 ${i + 1} 名 · ${
              r.me ? '' : '对手 '
            }${esc(r.name)} — ${r.score.toFixed(1)} 分</span></li>`,
        )
        .join('')}</ul>`;
  }

  // 状态变化
  const chips = statChips(result.statDeltas);
  if (chips || result.addedCondition) {
    body += `<div class="section-title"><span>🌿</span> 赛后状态</div><div class="gain-row" style="margin-bottom:8px">${chips}</div>`;
  }
  if (result.addedCondition) {
    body += `<div class="intro-note" style="border-color:#c4705a;background:#f9e2d8">🩹 比赛后 ${esc(
      result.horseName ?? '',
    )}不小心${esc(conditionName(result.addedCondition))}了，记得在右下角用「医疗」处理。</div>`;
  }

  return {
    title: '比赛结果',
    icon: '🏆',
    subtitle: `${result.eventName} · ${result.horseName ?? ''}`,
    narrow: true,
    body,
    footer: `<button class="btn ghost" data-more-events>查看赛事</button><button class="btn primary" data-close>收下奖金 · 返回马场</button>`,
    bind(root) {
      root.querySelector<HTMLElement>('[data-more-events]')?.addEventListener('click', () => {
        host.openPanel('compete');
      });
    },
  };
}

// ============================================================
// 繁育
// ============================================================
interface BreedParams {
  damId?: string;
  sireId?: string;
  bornId?: string;
  bornMsg?: string;
  [key: string]: unknown;
}

function renderBreed(host: PanelHost, params: PanelParams): PanelRender {
  const p = params as BreedParams;
  const { state } = host.ctrl;
  const mares = state.horses.filter((h) => h.sex === 'mare');
  const stallions = state.horses.filter((h) => h.sex === 'stallion');

  if (p.damId && !mares.some((h) => h.id === p.damId)) p.damId = undefined;
  if (p.sireId && !stallions.some((h) => h.id === p.sireId)) p.sireId = undefined;
  if (!p.damId) p.damId = mares[0]?.id;
  if (!p.sireId) p.sireId = stallions[0]?.id;

  let body = '';

  // 新生幼驹成功横幅
  if (p.bornId) {
    const foal = state.horses.find((h) => h.id === p.bornId);
    if (foal) {
      body += `
        <div class="result-banner place-1" style="display:flex;align-items:center;gap:14px;text-align:left">
          <div class="foal-swatch" style="${horseSwatchStyle(foal.coat)};font-size:34px">${coatEmoji(foal.coat)}</div>
          <div style="flex:1;min-width:0">
            <h3 style="font-size:21px;margin-bottom:2px">🍼 新生幼驹「${esc(foal.name)}」诞生了！</h3>
            <p>${esc(p.bornMsg ?? '')}</p>
            <div class="gain-row" style="margin-top:6px">
              <span class="gain-chip">${esc(coatName(foal))}</span>
              <span class="gain-chip">${esc(markingsLabel(foal))}</span>
              ${foal.traits.map((t) => `<span class="gain-chip">${esc(traitName(t))}</span>`).join('')}
            </div>
          </div>
        </div>
        <div class="confirm-strip" style="margin-top:0;margin-bottom:12px">
          <span>幼驹需要 <b>${FOAL_MATURE_DAYS}</b> 天长大成年，现在可以好好照料它，陪它一起长大。</span>
          <span style="display:flex;gap:6px">
            <button class="btn small ghost" data-continue-breed>继续繁育</button>
            <button class="btn small primary" data-view-foal="${esc(foal.id)}">看看${esc(foal.name)}</button>
          </span>
        </div>`;
    }
  }

  body += `<div class="intro-note">
    为马场的母马挑选一匹成年种公马：配种费 <b>${BREEDING_FEE} 金币</b>，幼驹出生后继承父母的毛色、白斑、性格与潜力；母马产后需休养 ${BREEDING_COOLDOWN_DAYS} 天，幼驹 ${FOAL_MATURE_DAYS} 天后成年。
    <br>当前马厩：<b>${state.horses.length} / ${getStableCapacity(state)}</b> 个马位 · 资金 <b>${state.money}</b> 金币。
  </div>`;

  if (mares.length === 0 || stallions.length === 0) {
    body += `<div class="empty-state">
      <span class="big">${stallions.length === 0 ? '🐎' : '🐴'}</span>
      ${mares.length === 0 ? '马场里还没有成年母马。' : '马场里还没有成年种公马，繁育需要一匹母马和一匹种公马。'}
      ${stallions.length === 0 ? '<br>去<b>马市</b>挑一匹合适的种公马吧（例如骝色的「松风」）。' : ''}
      <div style="margin-top:12px"><button class="btn primary" data-go-market>去马市看看</button></div>
    </div>`;
    return {
      title: '繁育实验室',
      icon: '🍼',
      subtitle: '母马 + 种公马 → 幼驹',
      body,
      footer: `<button class="btn ghost" data-close>关闭</button>`,
      bind(root) {
        root.querySelector<HTMLElement>('[data-go-market]')?.addEventListener('click', () => {
          host.openPanel('shop', { tab: 'market' });
        });
      },
    };
  }

  const options = (list: Horse[], selectedId: string | undefined) =>
    list
      .map(
        (h) =>
          `<option value="${esc(h.id)}" ${h.id === selectedId ? 'selected' : ''}>${esc(h.name)} · ${esc(
            coatName(h),
          )} · ${esc(ageLabel(h))}${h.conditions.length ? ' · 有伤' : ''}${
            h.breedingCooldownUntilDay > state.day ? ` · 休养至第${h.breedingCooldownUntilDay}天` : ''
          }</option>`,
      )
      .join('');

  body += `
    <div class="breed-pickers">
      <div class="picker-field">
        <label for="breed-dam">👩 母马（母本）</label>
        <select id="breed-dam">${options(mares, p.damId)}</select>
      </div>
      <div class="picker-field">
        <label for="breed-sire">🐎 种公马（父本）</label>
        <select id="breed-sire">${options(stallions, p.sireId)}</select>
      </div>
    </div>`;

  const preview: BreedingPreview = host.ctrl.breedingPreview(p.damId!, p.sireId!);
  body += `<div class="breed-preview">`;

  if (!preview.canBreed) {
    body += `<div class="intro-note" style="background:#f9e2d8;border-color:#c4705a;margin-bottom:10px">
      <b>暂时不能繁育：</b><br>${preview.blockers.map((b) => `⚠ ${esc(b)}`).join('<br>')}
    </div>`;
  } else {
    body += `<div class="intro-note" style="background:#e9f3d7;border-color:#6e9e4e;margin-bottom:10px">
      ✅ <b>可以繁育</b> · 配种费 ${preview.fee} 金币 · ${esc(preview.damName)} × ${esc(preview.sireName)}
    </div>`;
  }

  // 幼驹预览
  const coatSwatches = preview.possibleCoats
    .map(
      (c) =>
        `<span class="pill" title="${esc(COATS[c]?.description ?? '')}" style="background:${COATS[c]?.palette.body ?? '#e9d5b0'}22"><i style="display:inline-block;width:10px;height:10px;border-radius:50%;background:${
          COATS[c]?.palette.body ?? '#e9d5b0'
        };border:1px solid rgba(59,47,42,.5)"></i>${esc(COATS[c]?.name ?? c)}</span>`,
    )
    .join('');
  const firstCoat = preview.possibleCoats[0] ?? preview.damCoat;
  const markText =
    preview.possibleMarkings.length > 0
      ? preview.possibleMarkings
          .map((m) => (m === 'star' ? '星斑' : m === 'blaze' ? '流星' : m === 'socks' ? '白袜' : '长白袜'))
          .join(' / ')
      : '暂无';
  const traitText =
    preview.possibleTraits.length > 0 ? preview.possibleTraits.map((t) => TRAITS[t]?.name ?? t).join(' / ') : '暂无';

  body += `
    <div class="breed-foal">
      <div class="foal-swatch" style="${horseSwatchStyle(firstCoat)};font-size:30px">${coatEmoji(firstCoat)}</div>
      <div style="flex:1;min-width:0">
        <h3>预计幼驹</h3>
        <p>可能毛色：${esc(preview.possibleCoats.map((c) => COATS[c]?.name ?? c).join('、') || '—')}</p>
        <p>可能白斑：${esc(markText)}</p>
        <p>可能性格：${esc(traitText)}</p>
      </div>
    </div>
    <div class="gain-row" style="margin-bottom:6px">${coatSwatches}</div>`;

  if (preview.detailed) {
    body += `<div class="section-title" style="margin:10px 0 6px"><span>🧬</span> 繁育实验室 · 精确概率</div>`;
    body += `<div class="gain-row" style="margin-bottom:6px">${preview.coatProbabilities
      .map((cp) => `<span class="gain-chip">${esc(COATS[cp.coat]?.name ?? cp.coat)} ${pct(cp.probability)}</span>`)
      .join('')}</div>`;
    body += `<div class="gain-row" style="margin-bottom:6px">${preview.markingProbabilities
      .map(
        (mp) =>
          `<span class="gain-chip cost-chip">${mp.marking === 'star' ? '星斑' : mp.marking === 'blaze' ? '流星' : mp.marking === 'socks' ? '白袜' : '长白袜'} ${pct(
            mp.probability,
          )}</span>`,
      )
      .join('')}</div>`;
    body += `<div class="gain-row" style="margin-bottom:8px">${preview.traitProbabilities
      .map((tp) => `<span class="gain-chip">${esc(TRAITS[tp.trait]?.name ?? tp.trait)} ${pct(tp.probability)}</span>`)
      .join('')}</div>`;

    if (preview.potentialRange) {
      const pr = preview.potentialRange;
      body += `<div class="section-title" style="margin:8px 0 6px"><span>🌱</span> 潜力范围与预计出生能力</div>
        <div class="preview-stats">
          <div class="preview-stat"><span class="stat-label">力量</span><b>${Math.round(pr.muscle[0])}–${Math.round(
            pr.muscle[1],
          )}</b><span class="up">出生约 ${(preview.expectedStats?.muscle ?? 0).toFixed(1)}</span></div>
          <div class="preview-stat"><span class="stat-label">勇气</span><b>${Math.round(pr.courage[0])}–${Math.round(
            pr.courage[1],
          )}</b><span class="up">出生约 ${(preview.expectedStats?.courage ?? 0).toFixed(1)}</span></div>
          <div class="preview-stat"><span class="stat-label">耐力</span><b>${Math.round(pr.stamina[0])}–${Math.round(
            pr.stamina[1],
          )}</b><span class="up">出生约 ${(preview.expectedStats?.stamina ?? 0).toFixed(1)}</span></div>
        </div>`;
    }
    if (preview.sampleOutcomes.length > 0) {
      body += `<div class="section-title" style="margin:10px 0 6px"><span>🎲</span> 示例组合</div>
        <div class="gain-row">${preview.sampleOutcomes
          .slice(0, 8)
          .map(
            (so) =>
              `<span class="gain-chip">${esc(COATS[so.coat]?.name ?? so.coat)}${
                so.markings.length ? ` + ${esc(so.markings.map((m) => (m === 'star' ? '星斑' : m === 'blaze' ? '流星' : m === 'socks' ? '白袜' : '长白袜')).join('/'))}` : ''
              } ${pct(so.probability)}</span>`,
          )
          .join('')}</div>`;
    }
  } else {
    body += `<div class="intro-note" style="margin:10px 0 0;background:rgba(191,224,232,.28);border-color:rgba(59,47,42,.35)">
      🔬 还没有建造<b>繁育实验室</b>：目前只能看到可能的毛色、白斑与性格范围。建造后可查看精确遗传概率、潜力区间与出生能力预测。
    </div>`;
  }
  body += `</div>`;

  body += `
    <div class="confirm-strip">
      <span>配种费 <b>${preview.fee}</b> 金币${preview.canBreed ? '' : ' · 当前条件不满足'}</span>
      <button class="btn primary" data-breed-confirm ${preview.canBreed ? '' : 'disabled'}>确认繁育（${preview.fee} 金币）</button>
    </div>`;

  return {
    title: '繁育实验室',
    icon: '🍼',
    subtitle: '选择母马与种公马，预览后确认繁育',
    body,
    footer: `<span class="footer-note">繁育结果会立即揭晓，幼驹自动加入马场</span><button class="btn ghost" data-close>关闭</button>`,
    bind(root) {
      const damSel = root.querySelector<HTMLSelectElement>('#breed-dam');
      const sireSel = root.querySelector<HTMLSelectElement>('#breed-sire');
      damSel?.addEventListener('change', () => {
        p.damId = damSel.value;
        p.bornId = undefined;
        host.refreshPanel();
      });
      sireSel?.addEventListener('change', () => {
        p.sireId = sireSel.value;
        p.bornId = undefined;
        host.refreshPanel();
      });
      root.querySelector<HTMLElement>('[data-breed-confirm]')?.addEventListener('click', () => {
        if (!preview.canBreed) return;
        host.confirm({
          title: '确认繁育？',
          icon: '🍼',
          message: `将让「${preview.damName}」与「${preview.sireName}」繁育，并支付配种费 ${preview.fee} 金币。`,
          detail: `母马产后需要休养 ${BREEDING_COOLDOWN_DAYS} 天，幼驹出生后 ${FOAL_MATURE_DAYS} 天成年。`,
          confirmText: `确认繁育（${preview.fee} 金币）`,
          onConfirm: () => host.doBreed(p.damId!, p.sireId!),
        });
      });
      root.querySelector<HTMLElement>('[data-view-foal]')?.addEventListener('click', (e) => {
        const id = (e.currentTarget as HTMLElement).dataset.viewFoal!;
        host.selectHorse(id);
        host.closePanel();
      });
      root.querySelector<HTMLElement>('[data-continue-breed]')?.addEventListener('click', () => {
        p.bornId = undefined;
        p.bornMsg = undefined;
        host.refreshPanel();
      });
    },
  };
}

// ============================================================
// 商店（马市 / 升级与扩建 / 出售）
// ============================================================
interface ShopParams {
  tab?: 'market' | 'upgrades' | 'sell';
  [key: string]: unknown;
}

function renderShop(host: PanelHost, params: PanelParams): PanelRender {
  const p = params as ShopParams;
  const tab = p.tab ?? 'upgrades';
  const { state } = host.ctrl;
  const cap = getStableCapacity(state);
  const upkeep = getUpkeepBreakdown(state);

  let body = `
    <div class="lib-tabs" style="flex-direction:row;margin-bottom:12px;gap:6px;overflow-x:auto">
      <button class="lib-tab ${tab === 'upgrades' ? 'active' : ''}" data-shop-tab="upgrades">🏡 升级与扩建</button>
      <button class="lib-tab ${tab === 'market' ? 'active' : ''}" data-shop-tab="market">🐴 马市</button>
      <button class="lib-tab ${tab === 'sell' ? 'active' : ''}" data-shop-tab="sell">🪙 出售马匹</button>
    </div>`;

  if (tab === 'market') {
    const offers = getMarketOffers(state);
    body += `<div class="intro-note">
      马市里每匹马只能买一次。开局只有母马「晚霞」，想繁育的话可以先挑一匹种公马（推荐「松风」），再把新伙伴接回马场。
      <br>当前马位：<b>${state.horses.length} / ${cap}</b> · 资金 <b>${state.money}</b> 金币。
    </div><div class="card-grid">`;
    for (const o of offers) {
      body += marketCard(o, state.money);
    }
    body += `</div>`;
  } else if (tab === 'upgrades') {
    body += `<div class="intro-note">
      马厩容量：<b>${state.horses.length} / ${cap}</b> 个马位 · 每日维护：<b>${upkeep.total}</b> 金币
      <br><span style="opacity:.85">明细：马厩 ${upkeep.stable} + 草料 ${upkeep.horses}${
        upkeep.discount > 0 ? ` − 饲料仓折扣 ${upkeep.discount}` : ''
      }${upkeep.staff > 0 ? ` + 员工日薪 ${upkeep.staff}` : ''} = ${upkeep.total}</span>
    </div><div class="card-grid">`;
    for (const def of UPGRADE_LIST) {
      const level = getUpgradeLevel(state, def.id);
      const cost = getUpgradeCost(state, def.id);
      const maxed = cost === null;
      const lack = !maxed && state.money < cost;
      const pips = Array.from({ length: def.maxLevel }, (_, i) => (i < level ? '●' : '○')).join('');
      body += `
        <div class="opt-card ${maxed ? 'owned' : ''}">
          <div class="opt-head">
            <span class="opt-ico">${UPGRADE_ICONS[def.id] ?? '🧱'}</span>
            <div>
              <div class="opt-title">${esc(def.name)}</div>
              <div class="opt-sub">等级 <span style="letter-spacing:1px;color:#c4705a">${pips}</span> ${level} / ${def.maxLevel}</div>
            </div>
          </div>
          <p class="opt-desc">${esc(def.description)}</p>
          <div class="gain-row">${def.effects.map((e) => `<span class="gain-chip">${esc(e)}</span>`).join('')}</div>
          <div class="opt-foot">
            <span class="cost${maxed ? ' free' : lack ? ' lack' : ''}">${
              maxed ? '✓ 已达最高级' : `下一级 ${cost} 金币${lack ? '（金币不足）' : ''}`
            }</span>
            <button class="btn ${maxed || lack ? '' : 'primary'} small" data-upgrade="${def.id}" ${
              maxed || lack ? 'disabled' : ''
            }>${maxed ? '已满级' : lack ? '金币不足' : `升级（${cost}）`}</button>
          </div>
        </div>`;
    }
    body += `</div>`;
  } else {
    body += `<div class="intro-note">
      出售马匹可立刻获得金币，但<b>不可逆</b>；马场至少要保留一匹马。售价会参考能力、潜力、毛色稀有度与健康状况。当前资金 <b>${state.money}</b> 金币。
    </div><div class="card-grid">`;
    for (const h of state.horses) {
      const value = getHorseSaleValue(h);
      const last = state.horses.length <= 1;
      body += `
        <div class="opt-card">
          <div class="opt-head">
            <span class="opt-ico" style="${horseSwatchStyle(h.coat)}">${coatEmoji(h.coat)}</span>
            <div>
              <div class="opt-title">${esc(h.name)} <span class="stats-badge ${sexClass(h.sex)}" style="font-size:10px">${esc(
                sexLabel(h.sex),
              )}</span></div>
              <div class="opt-sub">${esc(coatName(h))} · ${esc(markingsLabel(h))} · ${esc(ageLabel(h))}</div>
            </div>
          </div>
          <div class="opt-sub">力 ${Math.round(h.stats.muscle)} · 勇 ${Math.round(h.stats.courage)} · 耐 ${Math.round(
            h.stats.stamina,
          )} · 健康 ${Math.round(h.stats.health)}${h.conditions.length ? ` · 🩹 ${h.conditions.map((c) => conditionName(c)).join('、')}` : ''}</div>
          <div class="opt-foot">
            <span class="cost">售价 ${value} 金币</span>
            <button class="btn danger small" data-sell="${esc(h.id)}" ${last ? 'disabled' : ''}>${
              last ? '不能卖最后一匹' : '出售'
            }</button>
          </div>
        </div>`;
    }
    body += `</div>`;
  }

  return {
    title: '商店 · 经营',
    icon: '🏡',
    subtitle: '升级设施、扩充马厩、从马市接新伙伴，或出售马匹周转资金',
    body,
    footer: `<span class="footer-note">资金：<b>${state.money}</b> 金币 · 马位 ${state.horses.length}/${cap} · 日维护 ${upkeep.total}</span><button class="btn ghost" data-close>关闭</button>`,
    bind(root) {
      root.querySelectorAll<HTMLElement>('[data-shop-tab]').forEach((btn) => {
        btn.addEventListener('click', () => {
          p.tab = btn.dataset.shopTab as ShopParams['tab'];
          host.refreshPanel();
        });
      });
      root.querySelectorAll<HTMLButtonElement>('[data-buy]').forEach((btn) => {
        btn.addEventListener('click', () => host.doBuyHorse(btn.dataset.buy!));
      });
      root.querySelectorAll<HTMLButtonElement>('[data-upgrade]').forEach((btn) => {
        btn.addEventListener('click', () => host.doUpgrade(btn.dataset.upgrade!));
      });
      root.querySelectorAll<HTMLButtonElement>('[data-sell]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const id = btn.dataset.sell!;
          const h = state.horses.find((x) => x.id === id);
          if (!h) return;
          const value = getHorseSaleValue(h);
          host.confirm({
            title: `出售「${h.name}」？`,
            icon: '🪙',
            message: `将以 ${value} 金币把「${h.name}」卖给邻村的马主。`,
            detail: '出售后这匹马会永久离开马场，无法找回；已有伤病、血统与训练成果都会一并离开。',
            confirmText: `确认出售（+${value} 金币）`,
            danger: true,
            onConfirm: () => host.doSell(id),
          });
        });
      });
    },
  };
}

function marketCard(o: MarketOfferView, money: number): string {
  const h = o.horse;
  let reason = '';
  if (o.purchased) reason = '已购入，正在马场生活';
  else if (!o.capacityOk) reason = '马厩已满，请先扩建马厩';
  else if (!o.affordable) reason = `金币不足（还差 ${o.price - money}）`;
  const disabled = !o.canBuy && !o.purchased;
  return `
    <div class="opt-card ${o.purchased ? 'owned' : ''}">
      <div class="opt-head">
        <span class="opt-ico" style="${horseSwatchStyle(h.coat)}">${coatEmoji(h.coat)}</span>
        <div>
          <div class="opt-title">${esc(h.name)} <span class="stats-badge ${sexClass(h.sex)}" style="font-size:10px">${esc(
            sexLabel(h.sex),
          )}</span></div>
          <div class="opt-sub">${esc(coatName(h))} · ${esc(markingsLabel(h))} · ${esc(ageLabel(h))}</div>
        </div>
      </div>
      <p class="opt-desc">${esc(o.blurb)}</p>
      <div class="gain-row">
        <span class="gain-chip">力量 ${Math.round(h.stats.muscle)}</span>
        <span class="gain-chip">勇气 ${Math.round(h.stats.courage)}</span>
        <span class="gain-chip">耐力 ${Math.round(h.stats.stamina)}</span>
        <span class="gain-chip">潜力 ${Math.round(h.potential.muscle)}/${Math.round(h.potential.courage)}/${Math.round(
          h.potential.stamina,
        )}</span>
        ${h.traits.map((t) => `<span class="gain-chip">${esc(traitName(t))}</span>`).join('')}
      </div>
      <div class="opt-foot">
        <span class="cost${o.affordable || o.purchased ? '' : ' lack'}">${o.purchased ? '✓ 已购入' : `价格 ${o.price} 金币`}</span>
        ${
          o.purchased
            ? `<button class="btn small" disabled>已入住</button>`
            : `<button class="btn ${disabled ? '' : 'primary'} small" data-buy="${esc(o.id)}" ${
                disabled ? 'disabled' : ''
              }>${disabled ? '暂不可购买' : `买下（${o.price}）`}</button>`
        }
      </div>
      ${reason && !o.purchased ? `<div class="disabled-reason">⚠ ${esc(reason)}</div>` : ''}
    </div>`;
}

// ============================================================
// 员工
// ============================================================
function renderStaff(host: PanelHost): PanelRender {
  const { state } = host.ctrl;
  const totalWage = state.staff.reduce((s, x) => s + x.wagePerDay, 0);
  const upkeep = getUpkeepBreakdown(state);

  let body = `<div class="intro-note">
    员工会每天自动帮忙照料马匹或提供训练、医疗加成；<b>雇佣费一次性支付</b>，日薪计入每日维护成本。
    <br>当前团队日薪合计：<b>${totalWage}</b> 金币 · 每日维护总计：<b>${upkeep.total}</b> 金币 · 资金 <b>${state.money}</b> 金币。
  </div><div class="card-grid">`;

  for (const def of STAFF_LIST) {
    const hired = state.staff.find((s) => s.id === def.id);
    const lack = !hired && state.money < def.hireFee;
    body += `
      <div class="opt-card ${hired ? 'owned' : ''}">
        <div class="opt-head">
          <span class="opt-ico">${STAFF_ICONS[def.role] ?? '🧑‍🌾'}</span>
          <div>
            <div class="opt-title">${esc(def.roleName)} · ${esc(def.name)}</div>
            <div class="opt-sub">${hired ? `已在马场工作（第 ${hired.hiredOnDay} 天加入）` : `雇佣费 ${def.hireFee} 金币 · 日薪 ${def.wagePerDay} 金币`}</div>
          </div>
        </div>
        <p class="opt-desc">${esc(def.description)}</p>
        <div class="gain-row">${def.effects.map((e) => `<span class="gain-chip">${esc(e)}</span>`).join('')}</div>
        <div class="opt-foot">
          <span class="cost${hired ? ' free' : lack ? ' lack' : ''}">${
            hired ? '✓ 已雇佣' : lack ? `金币不足（还差 ${def.hireFee - state.money}）` : `雇佣费 ${def.hireFee} 金币`
          }</span>
          <button class="btn ${hired || lack ? '' : 'primary'} small" data-hire="${esc(def.id)}" ${
            hired || lack ? 'disabled' : ''
          }>${hired ? '已雇佣' : lack ? '金币不足' : `雇佣（${def.hireFee}）`}</button>
        </div>
      </div>`;
  }
  body += `</div>`;

  if (state.staff.length === 0) {
    body += `<div class="intro-note" style="margin-top:12px;margin-bottom:0">还没有雇佣员工。建议先雇佣<b>马工·阿禾</b>（自动刷毛清蹄，省心）或<b>教练·青岚</b>（训练增益 +20%，每天多训练 1 次）。</div>`;
  }

  return {
    title: '员工',
    icon: '👩‍🌾',
    subtitle: '雇佣帮手，让马场日常运转更轻松',
    body,
    footer: `<span class="footer-note">已雇佣 ${state.staff.length} / ${STAFF_LIST.length} 人 · 日薪合计 ${totalWage} 金币</span><button class="btn ghost" data-close>关闭</button>`,
    bind(root) {
      root.querySelectorAll<HTMLButtonElement>('[data-hire]').forEach((btn) => {
        btn.addEventListener('click', () => host.doHire(btn.dataset.hire!));
      });
    },
  };
}

// ============================================================
// 图书馆
// ============================================================
const LIB_CATS: Array<{ key: string; label: string }> = [
  { key: 'all', label: '📚 全部' },
  { key: 'story', label: '🌾 风铃故事' },
  { key: 'care', label: '🧽 照料手记' },
  { key: 'training', label: '🏋️ 训练指南' },
  { key: 'competition', label: '🏆 赛场规则' },
  { key: 'breeding', label: '🧬 繁育知识' },
];

const LIB_CAT_LABEL: Record<string, string> = {
  story: '故事',
  care: '照料',
  training: '训练',
  competition: '比赛',
  breeding: '繁育',
};

function renderLibrary(host: PanelHost, params: PanelParams): PanelRender {
  const cat = typeof params.category === 'string' ? params.category : 'all';
  const { state } = host.ctrl;
  const all = getUnlockedLibraryEntries(state);
  const entries = cat === 'all' ? all : all.filter((e) => e.category === cat);
  const routes = getDiscoveredRoutes(state);

  let body = `<div class="lib-layout">
    <div class="lib-tabs">${LIB_CATS.map(
      (c) =>
        `<button class="lib-tab ${c.key === cat ? 'active' : ''}" data-lib-cat="${c.key}">${c.label} <span style="opacity:.6">${
          c.key === 'all' ? all.length : all.filter((e) => e.category === c.key).length
        }</span></button>`,
    ).join('')}</div>
    <div class="lib-entries">`;

  if (entries.length === 0) {
    body += `<div class="empty-state"><span class="big">📖</span>这个分类下暂时还没有解锁的条目，随着天数推进会有新内容。</div>`;
  } else {
    entries.forEach((e, i) => {
      body += `<details class="lib-entry" ${i === 0 ? 'open' : ''}>
        <summary>${esc(e.title)} <span class="lib-tag">${esc(LIB_CAT_LABEL[e.category] ?? e.category)}</span></summary>
        <div class="lib-body">
          <p style="margin:0 0 6px;color:#6b4a2f"><b>${esc(e.summary)}</b></p>
          ${e.paragraphs.map((p) => `<p style="margin:0 0 6px">${esc(p)}</p>`).join('')}
        </div>
      </details>`;
    });
  }
  body += `</div></div>`;

  if ((cat === 'all' || cat === 'competition' || cat === 'story') && routes.length > 0) {
    body += `<div class="section-title" style="margin-top:14px"><span>🗺️</span> 越野路线图鉴（已发现 ${routes.length} / 3）</div>
      <div class="card-grid">${routes
        .map(
          (r) => `<div class="opt-card">
            <div class="opt-head"><span class="opt-ico">🌲</span><div><div class="opt-title">${esc(r.name)}</div><div class="opt-sub">${esc(
              r.terrain,
            )} · 第 ${r.unlockDay} 天起发现</div></div></div>
            <p class="opt-desc">${esc(r.description)}</p>
            <p class="opt-desc" style="font-style:italic">「${esc(r.lore)}」</p>
          </div>`,
        )
        .join('')}</div>`;
  }

  return {
    title: '图书馆',
    icon: '📖',
    subtitle: '风铃马场的故事、照料手记与繁育知识',
    body,
    footer: `<span class="footer-note">已解锁 ${all.length} 条馆藏 · 陪马场度过更多日子会解锁新内容</span><button class="btn ghost" data-close>关闭</button>`,
    bind(root) {
      root.querySelectorAll<HTMLElement>('[data-lib-cat]').forEach((btn) => {
        btn.addEventListener('click', () => {
          params.category = btn.dataset.libCat;
          host.refreshPanel();
        });
      });
    },
  };
}

// ============================================================
// 马匹名册
// ============================================================
function renderRoster(host: PanelHost): PanelRender {
  const { state } = host.ctrl;
  const current = host.ctrl.selectedId();
  const cap = getStableCapacity(state);

  const body = `<div class="intro-note">
    马场共有 <b>${state.horses.length}</b> 匹马，马厩容量 <b>${state.horses.length} / ${cap}</b>。点击任意一匹切换当前照料的马；也可以在主界面用 ‹ › 快速切换。
  </div>` +
    state.horses
      .map((h) => {
        const isCur = h.id === current;
        return `<button class="roster-item ${isCur ? 'current' : ''}" data-pick="${esc(h.id)}">
          <span class="roster-swatch" style="${horseSwatchStyle(h.coat)}">${coatEmoji(h.coat)}</span>
          <span class="roster-info">
            <b>${esc(h.name)} ${isCur ? '· 当前' : ''} <span class="stats-badge ${sexClass(h.sex)}" style="font-size:10px">${esc(
              sexLabel(h.sex),
            )}</span></b>
            <span>${esc(coatName(h))} · ${esc(markingsLabel(h))} · ${esc(ageLabel(h))}</span>
            <span style="display:block;margin-top:2px">❤️ ${Math.round(h.stats.health)} · 🧼 ${Math.round(
              h.stats.cleanliness,
            )} · 🐾 ${Math.round(h.stats.hoof)} · 😊 ${Math.round(h.stats.mood)} · 力 ${Math.round(
              h.stats.muscle,
            )} 勇 ${Math.round(h.stats.courage)} 耐 ${Math.round(h.stats.stamina)}</span>
            ${
              h.conditions.length || h.traits.length
                ? `<span style="display:flex;gap:4px;flex-wrap:wrap;margin-top:4px">${h.conditions
                    .map((c) => `<span class="pill warn" style="font-size:10px">🩹 ${esc(conditionName(c))}</span>`)
                    .join('')}${h.traits
                    .map((t) => `<span class="pill trait" style="font-size:10px">✦ ${esc(traitName(t))}</span>`)
                    .join('')}</span>`
                : ''
            }
          </span>
        </button>`;
      })
      .join('');

  return {
    title: '马匹名册',
    icon: '🐴',
    subtitle: '点击切换当前照料的马匹',
    narrow: true,
    body,
    footer: `<span class="footer-note">当前：${esc(host.ctrl.selected()?.name ?? '—')}</span><button class="btn ghost" data-close>关闭</button>`,
    bind(root) {
      root.querySelectorAll<HTMLElement>('[data-pick]').forEach((btn) => {
        btn.addEventListener('click', () => {
          host.selectHorse(btn.dataset.pick!);
          host.closePanel();
        });
      });
    },
  };
}

// ============================================================
// 目标清单 / 新手引导
// ============================================================
function goalsHtml(host: PanelHost): string {
  const goals = host.ctrl.meta.goals;
  const aim: Record<keyof GoalFlags, PanelName> = {
    care: 'train',
    train: 'train',
    compete: 'compete',
    breed: 'breed',
    build: 'shop',
  };
  const done = host.ctrl.goalsDoneCount();
  let html = `<div class="groom-meter" style="height:13px;margin-bottom:12px"><i style="width:${(done / 5) * 100}%;display:block;height:100%;background:linear-gradient(90deg,#f2c94c,#8fbf6a);border-radius:6px;transition:width .3s ease"></i></div>`;
  html += `<div class="goal-list">`;
  for (const g of GOAL_DEFS) {
    const ok = goals[g.key];
    html += `<div class="goal-item ${ok ? 'done' : ''}">
      <span class="goal-check">${ok ? '✓' : '○'}</span>
      <span class="goal-txt"><b>${g.icon} ${esc(g.label)}</b><em>${esc(g.hint)}</em></span>
      ${ok ? '<span class="pill good">已完成</span>' : ''}
    </div>`;
  }
  html += `</div>`;

  // 下一步建议
  const next = GOAL_DEFS.find((g) => !goals[g.key]);
  if (next) {
    html += `<div class="confirm-strip">
      <span>下一步建议：<b>${next.icon} ${esc(next.label)}</b><br><span style="opacity:.8">${esc(next.hint)}</span></span>
      <button class="btn primary small" data-goal-action="${next.key}">${
        next.key === 'care' ? '去照料' : next.key === 'train' ? '去训练' : next.key === 'compete' ? '去比赛' : next.key === 'breed' ? '去繁育' : '去商店'
      }</button>
    </div>`;
  } else {
    html += `<div class="confirm-strip"><span>🎉 五个目标全部达成！继续经营马场，挑战更高级的赛事、繁育更出色的幼驹吧。</span></div>`;
  }
  void aim;
  return html;
}

function bindGoals(root: HTMLElement, host: PanelHost) {
  root.querySelectorAll<HTMLElement>('[data-goal-action]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const key = btn.dataset.goalAction as keyof GoalFlags;
      if (key === 'care') {
        host.closePanel();
        host.toast('点击右下角「喂食 / 刷毛 / 清蹄」照料马儿吧', 'info');
      } else if (key === 'train') {
        host.openPanel('train');
      } else if (key === 'compete') {
        host.openPanel('compete');
      } else if (key === 'breed') {
        host.openPanel('breed');
      } else {
        host.openPanel('shop', { tab: 'upgrades' });
      }
    });
  });
}

function renderGoals(host: PanelHost): PanelRender {
  return {
    title: '循环目标',
    icon: '🎯',
    subtitle: '完成这 5 件事，就能跑通风铃马场的主循环',
    body: goalsHtml(host),
    footer: `<span class="footer-note">目标进度会自动保存</span><button class="btn primary" data-close>继续经营</button>`,
    bind(root) {
      bindGoals(root, host);
    },
  };
}

function renderGuide(host: PanelHost): PanelRender {
  const body = `
    <div class="intro-note" style="background:rgba(242,201,76,.2);border-color:rgba(107,74,47,.45);font-size:13px">
      🔔 欢迎回到外婆留下的<b>风铃马场</b>！栗色母马「晚霞」正甩着尾巴等你。屋檐下的铜铃一响，马儿就知道有人回家了。
      <br>跟着下面这张目标卡，5 分钟就能跑通「照料 → 训练 → 比赛 → 繁育 → 扩建」的主循环：
    </div>
    <ol class="guide-steps">
      <li><b>照料</b>：右下角「喂食 / 刷毛 / 清蹄 / 医疗」。刷毛时按住马身来回拖动，刷得越匀越干净。</li>
      <li><b>训练</b>：打开「训练」选择力量 / 勇气 / 耐力，每日有次数上限。</li>
      <li><b>比赛</b>：属性达标后报名场地障碍赛或越野赛，争取前三名赢取奖金。</li>
      <li><b>繁育</b>：先去「商店 → 马市」选一匹种公马，再到「繁育」预览并迎接幼驹。</li>
      <li><b>经营</b>：在「商店」扩建马厩、升级设施，或在「员工」雇佣帮手。</li>
    </ol>
    <div class="section-title" style="margin:10px 0 8px"><span>🎯</span> 循环目标清单</div>
    ${goalsHtml(host)}`;
  return {
    title: '欢迎来到风铃马场',
    icon: '🔔',
    subtitle: 'Windbell Ranch · 温馨治愈的手绘马场经营',
    body,
    footer: `<button class="btn ghost" data-guide-skip>跳过引导</button><button class="btn primary" data-close>开始经营</button>`,
    bind(root) {
      bindGoals(root, host);
      root.querySelector<HTMLElement>('[data-guide-skip]')?.addEventListener('click', () => {
        host.updateGuideSeen();
        host.closePanel();
      });
    },
  };
}

// ============================================================
// 日结算摘要
// ============================================================
function renderDay(host: PanelHost, params: PanelParams): PanelRender {
  const summary = params.summary as DaySummary | undefined;
  if (!summary) {
    return { title: '新的一天', icon: '🌅', body: `<div class="empty-state">没有结算数据。</div>` };
  }
  const period = periodOf(summary.hour);
  const net = summary.moneyAfter - summary.moneyBefore;
  const u = summary.upkeep;

  let body = `
    <div class="result-banner" style="background:radial-gradient(circle at 50% 0%, #fff6d8, #f8e8bd 70%, #f0d79c)">
      <span class="result-medal">${period.icon}</span>
      <h3>第 ${summary.day} 天 · ${esc(period.label)}</h3>
      <p>风铃轻响，马场迎来了新的一天。</p>
    </div>
    <div class="result-lines">
      <div class="result-cell"><span>期初资金</span><b>${summary.moneyBefore}</b></div>
      <div class="result-cell"><span>今日净变化</span><b style="color:${net >= 0 ? '#4f6b32' : '#a4553f'}">${fmtSigned(net)}</b></div>
      <div class="result-cell"><span>期末资金</span><b>${summary.moneyAfter}</b></div>
    </div>`;

  if (u) {
    const charged = net < 0 ? Math.min(u.total, -net) : 0;
    const shortfall = Math.max(0, u.total - charged);
    body += `<div class="section-title"><span>🧾</span> 每日维护明细${summary.daysCrossed > 1 ? `（${summary.daysCrossed} 天）` : ''}</div>
      <ul class="detail-list">
        <li><span>🏡 马厩基础维护：<b>-${u.stable}</b> 金币</span></li>
        <li><span>🌾 马匹草料消耗：<b>-${u.horses}</b> 金币</span></li>
        ${u.staff > 0 ? `<li><span>👩‍🌾 员工日薪：<b>-${u.staff}</b> 金币</span></li>` : ''}
        ${
          u.discount > 0
            ? `<li><span>🌾 饲料仓折扣：<b style="color:#4f6b32">+${u.discount}</b> 金币</span></li>`
            : ''
        }
        <li><span>合计应缴维护：<b>-${u.total}</b> 金币${
          shortfall > 0 ? `（资金不足，实际扣款 <b>-${charged}</b> 金币，已扣至 0）` : ''
        }</span></li>
      </ul>`;
  }

  const entries = summary.entries.filter((e) => e.kind !== 'care' || true);
  body += `<div class="section-title"><span>📜</span> 马场晨报</div>`;
  if (entries.length > 0) {
    body += `<ul class="detail-list">${entries
      .slice(-8)
      .map((e) => `<li><span>${esc(e.text)}</span></li>`)
      .join('')}</ul>`;
  } else {
    body += `<p class="intro-note">马儿们安稳地度过了一天，马场一切如常。</p>`;
  }

  if (summary.moneyAfter <= 0) {
    body += `<div class="intro-note" style="background:#f9e2d8;border-color:#c4705a">💡 资金见底了……别担心：照料和基础训练花费很少，可以参加入门比赛赢取奖金，或在「商店 → 出售马匹」周转一下。</div>`;
  }

  return {
    title: `第 ${summary.day} 天`,
    icon: period.icon,
    subtitle: '日结算摘要',
    narrow: true,
    body,
    footer: `<span class="footer-note">已自动保存</span><button class="btn primary" data-close>开始新的一天</button>`,
    bind: undefined,
  };
}

// ============================================================
// 二次确认
// ============================================================
function renderConfirm(host: PanelHost, params: PanelParams): PanelRender {
  const opts = params.confirm as ConfirmOptions | undefined;
  if (!opts) {
    return { title: '确认', icon: '❓', body: '', footer: '' };
  }
  return {
    title: opts.title,
    icon: opts.icon ?? '❓',
    narrow: true,
    body: `<p style="margin:2px 0 8px;font-size:14px;line-height:1.65">${esc(opts.message)}</p>${
      opts.detail ? `<div class="intro-note" style="margin-bottom:0">${esc(opts.detail)}</div>` : ''
    }`,
    footer: `<button class="btn ghost" data-close>${esc(opts.cancelText ?? '再想想')}</button><button class="btn ${
      opts.danger ? 'danger' : 'primary'
    }" data-confirm>${esc(opts.confirmText ?? '确认')}</button>`,
    bind(root) {
      root.querySelector<HTMLElement>('[data-confirm]')?.addEventListener('click', () => {
        const fn = opts.onConfirm;
        host.closePanel();
        fn();
      });
    },
  };
}

// ============================================================
// 入口：渲染任意面板
// ============================================================
export function renderPanel(name: PanelName, params: PanelParams, host: PanelHost): PanelRender {
  switch (name) {
    case 'train':
      return renderTrain(host);
    case 'compete':
      return renderCompete(host);
    case 'result':
      return renderResult(host, params);
    case 'breed':
      return renderBreed(host, params);
    case 'shop':
      return renderShop(host, params);
    case 'staff':
      return renderStaff(host);
    case 'library':
      return renderLibrary(host, params);
    case 'roster':
      return renderRoster(host);
    case 'goals':
      return renderGoals(host);
    case 'guide':
      return renderGuide(host);
    case 'day':
      return renderDay(host, params);
    case 'confirm':
      return renderConfirm(host, params);
    default:
      return { title: '', icon: '🔔', body: '' };
  }
}

export { resultToastText, deltaText, sexClass, sexLabel };
