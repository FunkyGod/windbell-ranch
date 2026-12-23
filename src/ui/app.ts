/**
 * 应用编排：Canvas 场景 + HUD + 弹窗 + 刷毛模式 + 自动推进 + 存档。
 */
import {
  COATS,
  FOAL_MATURE_DAYS,
  STARTING_MONEY,
  type CareAction,
  type Horse,
  type TrainingActivityId,
} from '../sim/index.ts';
import { assets, preloadCoats } from '../render/assets.ts';
import { normalizeCoat, parseMarkings } from '../render/coats.ts';
import { SceneRenderer } from '../render/scene.ts';
import { GameController, type ChangeEvent, type DaySummary } from './game.ts';
import { GroomController, type GroomProgress } from './groom.ts';
import { Hud } from './hud.ts';
import {
  renderPanel,
  type ConfirmOptions,
  type PanelHost,
  type PanelName,
  type PanelParams,
} from './panels.ts';
import { deltaText, esc, fmtSigned } from './dom.ts';

const AUTO_INTERVAL_MS = 4500;

function hashId(s: string): number {
  let h = 7;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 997;
  return h;
}

export class App implements PanelHost {
  readonly ctrl: GameController;
  private canvas: HTMLCanvasElement;
  private scene: SceneRenderer;
  private hud: Hud;
  private groom: GroomController;

  private modalRoot: HTMLElement;
  private groomBar: HTMLElement;
  private groomTip: HTMLElement;
  private groomFill: HTMLElement;
  private groomScore: HTMLElement;
  private autoBtn: HTMLButtonElement;

  private panel: { name: PanelName; params: PanelParams } | null = null;
  private confirmReturn: { name: PanelName; params: PanelParams } | null = null;
  private groomActive = false;
  private autoOn = false;
  private autoTimer = 0;
  private pendingDay: DaySummary | null = null;
  private goalTimers: number[] = [];
  private assetsAsked = new Set<string>();

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.ctrl = new GameController();
    this.scene = new SceneRenderer(canvas);
    this.hud = new Hud(this.ctrl);

    this.modalRoot = document.getElementById('modal-root')!;
    this.groomBar = document.getElementById('groom-bar')!;
    this.groomTip = document.getElementById('groom-tip')!;
    this.groomFill = document.getElementById('groom-fill')!;
    this.groomScore = document.getElementById('groom-score')!;
    this.autoBtn = document.getElementById('btn-auto') as HTMLButtonElement;

    this.groom = new GroomController(this.scene, this.canvas, {
      baseCleanliness: () => this.ctrl.selected()?.stats.cleanliness ?? 0,
      onProgress: (p) => this.onGroomProgress(p),
      onSettle: (quality, p) => this.onGroomSettle(quality, p),
      onTooShort: () => {
        this.groomTip.textContent = '再多刷几下～ 按住马身来回拖动，尽量刷遍马背与肚子';
      },
    });

    this.bindUi();
    this.ctrl.onChange((e) => {
      if (e.kind === 'switch' || e.kind === 'reset') this.refresh();
    });
  }

  // ============================================================
  // 启动
  // ============================================================
  async boot() {
    const fill = document.getElementById('loading-fill');
    const text = document.getElementById('loading-text');
    const minDelay = new Promise<void>((resolve) => window.setTimeout(resolve, 420));
    await Promise.all([
      minDelay,
      assets.preload(preloadCoats(), (p, label) => {
        if (fill) fill.style.width = `${Math.max(6, Math.round(p * 100))}%`;
        if (text) text.textContent = label;
      }),
    ]);

    this.refresh();
    this.scene.start();

    // 隐藏加载屏与 HUD 淡入
    const hudEl = document.getElementById('hud');
    const loading = document.getElementById('loading-screen');
    hudEl?.classList.remove('is-loading');
    loading?.classList.add('done');
    window.setTimeout(() => {
      if (loading) loading.style.display = 'none';
    }, 650);

    // 读档提示（损坏回退 / 存储不可用）。Toast 层级高于弹窗遮罩（见 style.css #toast-stack z-index），
    // 即使首启引导同时弹出，玩家也能立即看到存档损坏提示。
    if (this.ctrl.loadNotice) {
      const msg = this.ctrl.loadNotice;
      window.setTimeout(() => {
        this.hud.toast(msg, this.ctrl.saveInfo.status === 'unavailable' ? 'bad' : 'info', '', 5200);
      }, 700);
    }
    if (this.ctrl.saveInfo.status === 'unavailable') {
      window.setTimeout(() => {
        this.hud.toast('存档暂不可用：游戏仍可继续，但刷新页面后进度会丢失。', 'bad', '', 4600);
      }, 3400);
    }

    // 首次进入：新手引导 + 目标卡
    if (!this.ctrl.meta.guideSeen) {
      this.openPanel('guide');
    }
  }

  // ============================================================
  // 刷新
  // ============================================================
  private refresh() {
    const st = this.ctrl.state;
    this.scene.setTime(st.hour, st.day);
    this.syncSceneHorse();
    this.ensureSelectedAssets();
    this.hud.update();
  }

  private syncSceneHorse() {
    const h = this.ctrl.selected();
    if (!h) {
      this.scene.setHorse(null);
      return;
    }
    const coatKey = normalizeCoat(h.coat);
    const isFoal = h.sex === 'foal';
    const image = assets.getHorse(coatKey, isFoal);
    this.scene.setHorse({
      name: h.id,
      coatKey,
      markings: parseMarkings(h.markings),
      isFoal,
      cleanliness: h.stats.cleanliness,
      mood: h.stats.mood,
      image,
      seed: hashId(h.id),
    });
  }

  private async ensureHorseAssets(h: Horse | null) {
    if (!h) return;
    const key = normalizeCoat(h.coat);
    const isFoal = h.sex === 'foal';
    const tag = `${isFoal ? 'foal' : 'adult'}:${key}`;
    if (this.assetsAsked.has(tag)) return;
    this.assetsAsked.add(tag);
    await assets.ensureHorse(key, isFoal);
    if (this.ctrl.selected()?.coat === h.coat && (this.ctrl.selected()?.sex === 'foal') === isFoal) {
      this.syncSceneHorse();
    }
  }

  private ensureSelectedAssets() {
    void this.ensureHorseAssets(this.ctrl.selected());
  }

  // ============================================================
  // 事件绑定
  // ============================================================
  private bindUi() {
    // 右下操作菜单
    document.querySelectorAll<HTMLButtonElement>('.menu-btn').forEach((btn) => {
      btn.addEventListener('click', () => this.onMenu(btn.dataset.action ?? ''));
    });

    // 时间与系统按钮
    document.getElementById('btn-next-hour')?.addEventListener('click', () => this.doNextHour());
    document.getElementById('btn-rest')?.addEventListener('click', () => this.doRest());
    this.autoBtn.addEventListener('click', () => this.toggleAuto());
    document.getElementById('btn-save')?.addEventListener('click', () => this.manualSave());
    document.getElementById('btn-restart')?.addEventListener('click', () => this.askRestart());
    document.getElementById('btn-goals')?.addEventListener('click', () => this.openPanel('goals'));

    // 马匹切换
    document.getElementById('horse-prev')?.addEventListener('click', () => this.ctrl.stepHorse(-1));
    document.getElementById('horse-next')?.addEventListener('click', () => this.ctrl.stepHorse(1));
    document.getElementById('horse-title-btn')?.addEventListener('click', () => this.openPanel('roster'));

    // 刷毛快捷完成/取消（快捷刷毛 = 不拖动直接 q=0.6 结算一次）
    document.getElementById('groom-done')?.addEventListener('click', () => this.quickGroom());
    document.getElementById('groom-cancel')?.addEventListener('click', () => this.exitGroom(true));

    // 弹窗：遮罩点击与 [data-close]
    this.modalRoot.addEventListener('click', (e) => {
      const target = e.target as HTMLElement;
      if (target === this.modalRoot) {
        this.closePanel();
        return;
      }
      if (target.closest('[data-close]')) {
        this.closePanel();
      }
    });

    // 键盘
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (this.panel) {
          this.closePanel();
        } else if (this.groomActive) {
          this.exitGroom(true);
        }
        return;
      }
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
      if (!this.panel && !this.groomActive) {
        if (e.key === 'ArrowLeft') this.ctrl.stepHorse(-1);
        else if (e.key === 'ArrowRight') this.ctrl.stepHorse(1);
      }
    });

    // 场景交互：非刷毛模式下点马儿摸摸头
    this.canvas.addEventListener('pointerdown', (e) => {
      if (this.groomActive || this.panel) return;
      const rect = this.canvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      if (this.scene.hitTest(x, y) && this.ctrl.selected()) {
        this.scene.pulse(true);
        this.scene.emit('heart', x, y - 36, 2);
      }
    });
    this.canvas.addEventListener('pointermove', (e) => {
      if (this.groomActive) return;
      const rect = this.canvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      this.canvas.style.cursor = this.scene.hitTest(x, y) ? 'pointer' : 'default';
    });
  }

  private onMenu(action: string) {
    if (this.groomActive) return;
    switch (action) {
      case 'feed':
      case 'hoof':
      case 'medical':
        this.doCare(action);
        break;
      case 'groom':
        this.enterGroom();
        break;
      case 'train':
        this.openPanel('train');
        break;
      case 'compete':
        this.openPanel('compete');
        break;
      case 'breed':
        this.openPanel('breed', {});
        break;
      case 'shop':
        this.openPanel('shop', {});
        break;
      case 'staff':
        this.openPanel('staff');
        break;
      case 'library':
        this.openPanel('library', {});
        break;
      default:
        break;
    }
  }

  // ============================================================
  // 弹窗管理（PanelHost）
  // ============================================================
  openPanel(name: PanelName, params: PanelParams = {}) {
    this.panel = { name, params: { ...params } };
    this.renderPanel();
  }

  closePanel() {
    const prev = this.panel;
    // 二次确认取消 / 关闭时回到打开确认框之前的面板
    if (prev?.name === 'confirm' && this.confirmReturn) {
      const back = this.confirmReturn;
      this.confirmReturn = null;
      this.panel = back;
      this.renderPanel();
      return;
    }
    this.panel = null;
    this.scene.setBackground('stable_yard');
    this.modalRoot.classList.add('hidden');
    this.modalRoot.innerHTML = '';
    if (prev?.name === 'guide') {
      this.ctrl.markGuideSeen();
      this.refresh();
    }
    if (this.pendingDay) {
      const s = this.pendingDay;
      this.pendingDay = null;
      this.showDaySummary(s);
    }
  }

  refreshPanel() {
    if (this.panel) this.renderPanel();
  }

  private renderPanel() {
    if (!this.panel) return;
    const { name, params } = this.panel;
    if (name !== 'confirm') {
      const bg =
        name === 'compete' || name === 'result'
          ? 'competition_jump'
          : name === 'train'
            ? 'pasture'
            : name === 'breed' || name === 'roster'
              ? 'pasture'
              : 'stable_yard';
      this.scene.setBackground(bg);
    }
    const r = renderPanel(name, params, this);
    const prevBody = this.modalRoot.querySelector<HTMLElement>('.modal-body');
    const scrollTop = prevBody ? prevBody.scrollTop : 0;
    this.modalRoot.innerHTML = `
      <div class="modal paper${r.narrow ? ' narrow' : ''}" role="document">
        <div class="modal-head">
          <span class="m-ico" aria-hidden="true">${r.icon}</span>
          <div style="min-width:0">
            <h2>${esc(r.title)}</h2>
            ${r.subtitle ? `<p>${esc(r.subtitle)}</p>` : ''}
          </div>
          <button class="modal-close" type="button" data-close aria-label="关闭">✕</button>
        </div>
        <div class="modal-body">${r.body}</div>
        ${r.footer ? `<div class="modal-foot">${r.footer}</div>` : ''}
      </div>`;
    this.modalRoot.classList.remove('hidden');
    try {
      r.bind?.(this.modalRoot);
    } catch (err) {
      console.error('[panel] bind failed:', err);
    }
    const nextBody = this.modalRoot.querySelector<HTMLElement>('.modal-body');
    if (nextBody && scrollTop > 0) nextBody.scrollTop = scrollTop;
  }

  confirm(opts: ConfirmOptions) {
    if (this.panel && this.panel.name !== 'confirm') {
      this.confirmReturn = this.panel;
    }
    this.panel = { name: 'confirm', params: { confirm: opts } };
    this.renderPanel();
  }

  // ============================================================
  // 动作：照料 / 训练 / 比赛 / 繁育 / 经营 / 时间
  // ============================================================
  private doCare(action: CareAction) {
    if (action === 'groom') {
      this.enterGroom();
      return;
    }
    const horse = this.ctrl.selected();
    if (!horse) {
      this.hud.toast('马场里还没有马，先去马市接一匹伙伴吧。', 'bad');
      return;
    }
    const { result, event } = this.ctrl.care(action, horse.id);
    if (result.ok) {
      this.hud.toast(result.message, 'good', deltaText(result.statDeltas));
      this.scene.pulse(true);
      this.scene.careEffect(action);
      this.afterAction(event);
    } else {
      this.hud.toast(result.message, 'bad');
      this.refresh();
    }
  }

  doTrain(activity: TrainingActivityId) {
    const horse = this.ctrl.selected();
    if (!horse) return;
    const { result, event } = this.ctrl.train(activity, horse.id);
    if (result.ok) {
      this.hud.toast(result.message, 'good', deltaText(result.statDeltas));
      this.scene.pulse(true);
      this.scene.careEffect('train');
      this.afterAction(event);
    } else {
      this.hud.toast(result.message, 'bad');
      this.refreshPanel();
    }
  }

  doCompete(horseId: string, eventId: string) {
    const { result, event } = this.ctrl.compete(horseId, eventId);
    this.refresh();
    this.announceGoals(event);
    if (!result.ok) {
      this.hud.toast(result.message, 'bad');
      this.openPanel('compete');
      return;
    }
    this.hud.toast(
      result.message,
      result.placement <= 3 ? 'good' : 'info',
      `成绩 ${result.score.toFixed(1)} 分 · ${result.prize > 0 ? `奖金 +${result.prize}` : '未获奖金'}`,
    );
    this.scene.pulse(true);
    this.scene.careEffect(result.placement <= 3 ? 'win' : 'train');
    this.pendingDay = event.daySummaries[0] ?? null;
    this.openPanel('result', { result });
  }

  doBreed(damId: string, sireId: string) {
    const { result, event } = this.ctrl.breed(damId, sireId);
    this.refresh();
    this.announceGoals(event);
    if (!result.ok) {
      this.hud.toast(result.message, 'bad');
      this.refreshPanel();
      return;
    }
    const foal = result.newHorse;
    this.hud.toast(
      result.message,
      'good',
      foal ? `幼驹「${foal.name}」 · ${COATS[foal.coat]?.name ?? ''} · ${FOAL_MATURE_DAYS} 天后成年` : '',
    );
    this.scene.pulse(true);
    this.scene.careEffect('breed');
    if (foal) void this.ensureHorseAssets(foal);
    if (event.daySummaries.length > 0) {
      this.showDaySummary(event.daySummaries[0]);
      return;
    }
    if (this.panel?.name === 'breed') {
      this.panel.params.bornId = foal?.id;
      this.panel.params.bornMsg = result.message;
      this.refreshPanel();
    } else {
      this.openPanel('breed', { bornId: foal?.id, bornMsg: result.message });
    }
  }

  doUpgrade(id: string) {
    const { result, event } = this.ctrl.buyUpgrade(id);
    if (result.ok) {
      this.hud.toast(result.message, 'good', result.moneyDelta !== undefined ? `资金 ${fmtSigned(result.moneyDelta)}` : '');
      this.scene.emit('sparkle', this.scene.layout().w * 0.5, this.scene.layout().h * 0.35, 8, '#f2c94c');
      this.afterAction(event);
    } else {
      this.hud.toast(result.message, 'bad');
      this.refreshPanel();
    }
  }

  doHire(id: string) {
    const { result, event } = this.ctrl.hireStaff(id);
    if (result.ok) {
      this.hud.toast(result.message, 'good', result.moneyDelta !== undefined ? `资金 ${fmtSigned(result.moneyDelta)}` : '');
      this.afterAction(event);
    } else {
      this.hud.toast(result.message, 'bad');
      this.refreshPanel();
    }
  }

  doBuyHorse(offerId: string) {
    const { result, event } = this.ctrl.buyHorse(offerId);
    if (result.ok) {
      this.hud.toast(result.message, 'good', result.moneyDelta !== undefined ? `资金 ${fmtSigned(result.moneyDelta)}` : '');
      if (result.horseId) this.ctrl.switchHorse(result.horseId);
      this.scene.pulse(true);
      this.scene.careEffect('breed');
      this.refresh();
      this.announceGoals(event);
      if (this.panel?.name === 'shop') {
        this.panel.params.tab = this.panel.params.tab ?? 'market';
        this.refreshPanel();
      }
    } else {
      this.hud.toast(result.message, 'bad');
      this.refreshPanel();
    }
  }

  doSell(horseId: string) {
    const { result, event } = this.ctrl.sellHorse(horseId);
    if (result.ok) {
      this.hud.toast(result.message, 'good', `资金 +${result.moneyDelta ?? 0}`);
      this.refresh();
      this.announceGoals(event);
      if (this.panel) this.refreshPanel();
    } else {
      this.hud.toast(result.message, 'bad');
      this.refreshPanel();
    }
  }

  doNextHour() {
    const { summaries } = this.ctrl.tick(1);
    this.refresh();
    if (summaries.length > 0) {
      this.showDaySummary(summaries[0]);
    } else if (this.panel) {
      this.refreshPanel();
    }
  }

  doRest() {
    const { summaries, hours } = this.ctrl.restToMorning();
    this.refresh();
    if (summaries.length > 0) {
      this.showDaySummary(summaries[0]);
    } else {
      this.hud.toast(`休息了 ${hours} 小时，天亮了。`, 'info');
    }
  }

  private showDaySummary(summary: DaySummary) {
    this.pauseAuto();
    this.pendingDay = null;
    this.openPanel('day', { summary });
  }

  private afterAction(event: ChangeEvent) {
    this.refresh();
    this.announceGoals(event);
    if (event.daySummaries.length > 0) {
      this.showDaySummary(event.daySummaries[0]);
    } else if (
      this.panel &&
      this.panel.name !== 'day' &&
      this.panel.name !== 'confirm' &&
      this.panel.name !== 'result'
    ) {
      this.refreshPanel();
    }
  }

  private announceGoals(event: ChangeEvent) {
    event.achieved.forEach((g, i) => {
      const id = window.setTimeout(() => {
        this.hud.toast(`🎯 目标达成：${g.label}`, 'good', '', 3000);
      }, 450 + i * 650);
      this.goalTimers.push(id);
    });
  }

  private clearGoalTimers() {
    for (const id of this.goalTimers) window.clearTimeout(id);
    this.goalTimers = [];
  }

  private manualSave() {
    const info = this.ctrl.manualSave();
    this.refresh();
    if (info.status === 'saved') {
      const t = new Date(info.savedAt).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });
      this.hud.toast(`💾 进度已保存（${t}）`, 'good');
    } else {
      this.hud.toast(info.message, 'bad', '', 4200);
    }
  }

  private askRestart() {
    this.confirm({
      title: '重新开始游戏？',
      icon: '↺',
      message: `当前存档会被清空，风铃马场将回到第 1 天：一匹名叫「晚霞」的栗色母马和 ${STARTING_MONEY} 金币。`,
      detail: '重新开始后无法恢复当前进度，此操作不可撤销。',
      confirmText: '清空存档并重新开始',
      danger: true,
      onConfirm: () => this.restartGame(),
    });
  }

  private restartGame() {
    this.pauseAuto(true);
    this.exitGroom(false);
    this.panel = null;
    this.confirmReturn = null;
    this.modalRoot.classList.add('hidden');
    this.modalRoot.innerHTML = '';
    this.pendingDay = null;
    this.clearGoalTimers();
    this.assetsAsked.clear();
    this.ctrl.restart();
    this.refresh();
    this.openPanel('guide');
    this.hud.toast('已重新开始：风铃马场回到了第 1 天。', 'good');
  }

  // ============================================================
  // 自动推进时间（默认关闭）
  // ============================================================
  private toggleAuto() {
    if (this.autoOn) {
      this.pauseAuto();
      this.hud.toast('已暂停自动推进，时间由你掌控。', 'info');
    } else {
      this.startAuto();
      this.hud.toast('自动推进已开启：每 4.5 秒推进 1 小时（打开面板或跨日结算时自动暂停）。', 'info');
    }
  }

  private startAuto() {
    this.pauseAuto(true);
    this.autoOn = true;
    this.updateAutoBtn();
    this.autoTimer = window.setInterval(() => {
      if (this.panel || this.groomActive) return;
      this.doNextHour();
    }, AUTO_INTERVAL_MS);
  }

  private pauseAuto(silent = false) {
    if (this.autoTimer) {
      window.clearInterval(this.autoTimer);
      this.autoTimer = 0;
    }
    const wasOn = this.autoOn;
    this.autoOn = false;
    this.updateAutoBtn();
    void silent;
    void wasOn;
  }

  private updateAutoBtn() {
    this.autoBtn.setAttribute('aria-pressed', this.autoOn ? 'true' : 'false');
    this.autoBtn.innerHTML = this.autoOn
      ? '<span class="btn-ico">⏸</span><span>自动中</span>'
      : '<span class="btn-ico">▶</span><span>自动</span>';
  }

  // ============================================================
  // 刷毛模式
  // ============================================================
  enterGroom() {
    if (this.groomActive || this.panel) return;
    const horse = this.ctrl.selected();
    if (!horse) {
      this.hud.toast('马场里还没有马，先去马市接一匹伙伴吧。', 'bad');
      return;
    }
    this.groomActive = true;
    document.body.classList.add('grooming');
    this.groomBar.classList.remove('hidden');
    this.groomTip.textContent = '按住马身来回拖动，把毛毛刷得亮亮的';
    this.groomFill.style.width = '0%';
    this.groomScore.textContent = '按住拖动开始刷毛';
    this.groom.enter();
  }

  private exitGroom(showTip: boolean) {
    if (!this.groomActive) return;
    this.groomActive = false;
    document.body.classList.remove('grooming');
    this.groomBar.classList.add('hidden');
    this.groom.exit();
    this.scene.setCleanDisplay(this.ctrl.selected()?.stats.cleanliness ?? 0);
    if (showTip) this.hud.toast('刷毛结束，随时可以再来帮马儿打理毛发。', 'info');
  }

  private onGroomProgress(p: GroomProgress) {
    this.groomFill.style.width = `${Math.round(p.coverage * 100)}%`;
    if (p.ready) {
      this.groomScore.textContent = `覆盖 ${p.cells}/6 · 可以松手啦`;
      this.groomTip.textContent = `刷得真舒服！松开即可结算（预计质量 ×${p.quality.toFixed(2)}）。`;
    } else if (p.dist > 0) {
      this.groomScore.textContent = `手感 ${Math.round(p.feel * 100)}% · 覆盖 ${p.cells}/6`;
      this.groomTip.textContent = '按住马身来回拖动，尽量刷遍颈部、肩部、背部、腹部、臀部和四肢。';
    } else {
      this.groomScore.textContent = '按住拖动开始刷毛';
    }
  }

  /** 快捷刷毛：不拖动直接按规范 q=0.6 结算一次 */
  private quickGroom() {
    if (!this.groomActive) return;
    const horse = this.ctrl.selected();
    this.exitGroom(false);
    if (!horse) return;
    const { result, event } = this.ctrl.care('groom', horse.id, 0.6);
    this.refresh();
    if (result.ok) {
      const d = [deltaText(result.statDeltas), '快捷刷毛 · 质量 ×0.60'].filter(Boolean).join(' · ');
      this.hud.toast(result.message, 'good', d);
      this.scene.pulse(true);
      this.scene.careEffect('groom');
    } else {
      this.hud.toast(result.message, 'bad');
    }
    this.announceGoals(event);
    if (event.daySummaries.length > 0) this.showDaySummary(event.daySummaries[0]);
  }

  private onGroomSettle(quality: number, p: GroomProgress) {
    const horse = this.ctrl.selected();
    this.exitGroom(false);
    if (!horse) return;
    const { result, event } = this.ctrl.care('groom', horse.id, quality);
    this.refresh();
    if (result.ok) {
      const extra = `覆盖 ${p.cells}/6 · 质量 ×${quality.toFixed(2)}`;
      const d = [deltaText(result.statDeltas), extra].filter(Boolean).join(' · ');
      this.hud.toast(result.message, 'good', d);
      this.scene.pulse(true);
      this.scene.careEffect('groom');
    } else {
      this.hud.toast(result.message, 'bad');
    }
    this.announceGoals(event);
    if (event.daySummaries.length > 0) this.showDaySummary(event.daySummaries[0]);
  }

  // ============================================================
  // PanelHost 其余方法
  // ============================================================
  selectHorse(id: string) {
    this.ctrl.switchHorse(id);
    this.refresh();
  }

  updateGuideSeen() {
    this.ctrl.markGuideSeen();
    this.refresh();
  }

  toast(message: string, kind: 'good' | 'bad' | 'info' = 'info', delta = '') {
    this.hud.toast(message, kind, delta);
  }
}
