/**
 * 刷毛小游戏：对齐 DESIGN_SYSTEMS §2.4。
 * - 6 个身体区域：颈部 / 肩部 / 背部 / 腹部 / 臀部 / 四肢
 * - 覆盖率 C = 已刷区域数 / 6
 * - 有效度 M = 有效刷动次数 / max(1, 总刷动次数)
 *   （有效刷动 = 单次按住拖动且马身内轨迹长度 ≥ 30 CSS px）
 * - 节奏 R = 1 − min(1, |有效刷动频率(次/秒) − 3| / 3)
 * - q = clamp(0.30 + 0.45×C + 0.15×M + 0.10×R, 0.25, 1.0)
 * - 松手且马身内轨迹 ≥ 30px 才结算；仅单击/全程未命中不调用 careAction。
 */
import type { SceneRenderer } from '../render/scene.ts';

export interface GroomProgress {
  /** 本次按住在马身内的有效拖动距离（CSS px） */
  dist: number;
  /** 覆盖区域数 0..6 */
  cells: number;
  /** 覆盖率 C 0..1 */
  coverage: number;
  /** 有效度 M 0..1 */
  feel: number;
  /** 按规范公式预估的质量 q 0.25..1.0 */
  quality: number;
  /** 刷毛预估后的洁净度（0..100，仅视觉预览） */
  previewClean: number;
  /** 是否已达到可结算阈值（马身内有效轨迹 ≥ 30px） */
  ready: boolean;
}

export interface GroomHost {
  /** 当前选中马的洁净度（0..100） */
  baseCleanliness(): number;
  /** 每次指针移动/状态变化时刷新提示条 */
  onProgress(p: GroomProgress): void;
  /** 松手且有效轨迹达标：按 quality（0.25..1.0）结算 */
  onSettle(quality: number, progress: GroomProgress): void;
  /** 松手但轨迹太短：提示玩家再多刷几下 */
  onTooShort(): void;
}

/** 单次有效刷动的最小马身内轨迹（CSS px） */
const MIN_STROKE_DIST = 30;
/** 一个「刷动」段落的最长距离，避免长时间单向拖动被当成 1 次 */
const MAX_SEG_DIST = 200;
/** 理想刷动频率（次/秒） */
const IDEAL_RATE = 3;
/** 区域总数：颈、肩、背、腹、臀、四肢 */
const REGION_COUNT = 6;

export class GroomController {
  private scene: SceneRenderer;
  private canvas: HTMLCanvasElement;
  private host: GroomHost;
  active = false;

  private dragging = false;
  private pointerId: number | null = null;
  private lastX = 0;
  private lastY = 0;
  private lastT = 0;
  private lastMoveX = 0;
  private lastMoveY = 0;

  // 本次按住（一次 pointerdown→pointerup）的统计
  private dist = 0; // 马身内有效轨迹总长
  private cells = new Set<number>();
  private effectiveStrokes = 0;
  private totalStrokes = 0;
  private segDist = 0; // 当前段落（含马身外）累计移动
  private segOnHorse = 0; // 当前段落的马身内轨迹
  private lastDirX = 0; // 当前段落主方向
  private strokeStartT = 0;
  private baseClean = 0;

  constructor(scene: SceneRenderer, canvas: HTMLCanvasElement, host: GroomHost) {
    this.scene = scene;
    this.canvas = canvas;
    this.host = host;
    canvas.addEventListener('pointerdown', this.onDown);
    canvas.addEventListener('pointermove', this.onMove);
    canvas.addEventListener('pointerup', this.onUp);
    canvas.addEventListener('pointercancel', this.onUp);
    canvas.addEventListener('pointerleave', this.onLeave);
    window.addEventListener('blur', this.onBlur);
  }

  destroy() {
    this.canvas.removeEventListener('pointerdown', this.onDown);
    this.canvas.removeEventListener('pointermove', this.onMove);
    this.canvas.removeEventListener('pointerup', this.onUp);
    this.canvas.removeEventListener('pointercancel', this.onUp);
    this.canvas.removeEventListener('pointerleave', this.onLeave);
    window.removeEventListener('blur', this.onBlur);
  }

  enter() {
    this.active = true;
    this.dragging = false;
    this.pointerId = null;
    this.baseClean = this.host.baseCleanliness();
    this.resetStroke();
    const l = this.scene.layout();
    // 初始把刷子光标放在马身中央偏上，方便看到工具
    const sx = l.horseX;
    const sy = l.horseY - 120 * l.scale;
    this.lastMoveX = sx;
    this.lastMoveY = sy;
    this.scene.setBrush(true, sx, sy, false);
    this.host.onProgress(this.progress());
  }

  exit() {
    this.active = false;
    this.dragging = false;
    if (this.pointerId !== null) {
      try {
        this.canvas.releasePointerCapture(this.pointerId);
      } catch {
        /* ignore */
      }
      this.pointerId = null;
    }
    this.resetStroke();
    this.scene.setBrush(false);
  }

  private resetStroke() {
    this.dist = 0;
    this.cells.clear();
    this.effectiveStrokes = 0;
    this.totalStrokes = 0;
    this.segDist = 0;
    this.segOnHorse = 0;
    this.lastDirX = 0;
    this.strokeStartT = 0;
  }

  private localPos(e: PointerEvent): { x: number; y: number } {
    const rect = this.canvas.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }

  /**
   * 把马身包围盒归一化到 u（0 左→1 右，马头在右）、v（0 上→1 下）。
   * 场景中的马朝右：左侧是臀部，右侧是肩颈，下方是四肢。
   */
  private regionOf(x: number, y: number): number {
    const l = this.scene.layout();
    const bw = 290 * l.scale;
    const bh = 255 * l.scale;
    const u = Math.max(0, Math.min(1, (x - (l.horseX - 145 * l.scale)) / bw));
    const v = Math.max(0, Math.min(1, (y - (l.horseY - 245 * l.scale)) / bh));
    if (v >= 0.6) return 5; // 四肢
    if (u >= 0.74) return 0; // 颈部（含头部）
    if (u >= 0.58) return 1; // 肩部
    if (u >= 0.32) return v < 0.4 ? 2 : 3; // 背部 / 腹部
    return 4; // 臀部
  }

  private finishSegment() {
    if (this.segDist >= MIN_STROKE_DIST) {
      this.totalStrokes += 1;
      if (this.segOnHorse >= MIN_STROKE_DIST) this.effectiveStrokes += 1;
    }
    this.segDist = 0;
    this.segOnHorse = 0;
  }

  /** 计入当前尚未结束的段落，供实时预览与最终结算使用 */
  private strokeStats(now: number): { total: number; effective: number; quality: number; rhythm: number; effRate: number } {
    let total = this.totalStrokes;
    let effective = this.effectiveStrokes;
    if (this.dragging && this.segDist >= MIN_STROKE_DIST) {
      total += 1;
      if (this.segOnHorse >= MIN_STROKE_DIST) effective += 1;
    }
    const elapsed = Math.max(0.25, (now - this.strokeStartT) / 1000);
    const effRate = effective / elapsed;
    const rhythm = 1 - Math.min(1, Math.abs(effRate - IDEAL_RATE) / IDEAL_RATE);
    const coverage = this.cells.size / REGION_COUNT;
    const m = total > 0 ? effective / Math.max(1, total) : 0;
    const q = Math.max(0.25, Math.min(1, 0.3 + 0.45 * coverage + 0.15 * m + 0.1 * rhythm));
    return { total, effective, quality: q, rhythm, effRate };
  }

  private progress(): GroomProgress {
    const now = this.strokeStartT > 0 ? performance.now() : this.strokeStartT;
    const stats = this.strokeStats(now);
    const coverage = this.cells.size / REGION_COUNT;
    const m = stats.total > 0 ? stats.effective / Math.max(1, stats.total) : 0;
    const ready = this.dist >= MIN_STROKE_DIST && this.cells.size >= 1;
    const previewClean = Math.max(0, Math.min(100, this.baseClean + 32 * stats.quality));
    return {
      dist: this.dist,
      cells: this.cells.size,
      coverage,
      feel: m,
      quality: stats.quality,
      previewClean,
      ready,
    };
  }

  private onDown = (e: PointerEvent) => {
    if (!this.active) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const { x, y } = this.localPos(e);
    if (!this.scene.hitTest(x, y)) {
      this.scene.setBrush(true, x, y, false);
      return;
    }
    e.preventDefault();
    this.dragging = true;
    this.pointerId = e.pointerId;
    try {
      this.canvas.setPointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
    // 每次按住开始一次新的刷毛会话（松手结算）
    this.resetStroke();
    const now = performance.now();
    this.strokeStartT = now;
    this.lastX = x;
    this.lastY = y;
    this.lastT = now;
    this.lastMoveX = x;
    this.lastMoveY = y;
    this.baseClean = this.host.baseCleanliness();
    this.cells.add(this.regionOf(x, y));
    this.scene.setBrush(true, x, y, true);
    this.scene.setCleanDisplay(this.progress().previewClean);
    this.host.onProgress(this.progress());
  };

  private onMove = (e: PointerEvent) => {
    if (!this.active) return;
    const { x, y } = this.localPos(e);
    this.lastMoveX = x;
    this.lastMoveY = y;

    if (!this.dragging || this.pointerId !== e.pointerId) {
      this.scene.setBrush(true, x, y, false);
      return;
    }

    const now = performance.now();
    const dt = Math.max(1, now - this.lastT);
    const dx = x - this.lastX;
    const dy = y - this.lastY;
    const step = Math.hypot(dx, dy);
    this.lastX = x;
    this.lastY = y;
    this.lastT = now;
    void dt;

    if (step > 0.5) {
      const capped = Math.min(step, 60);
      const onHorse = this.scene.hitTest(x, y);

      // 方向反转（横向为主，或累计段落超过上限）→ 结算一次「刷动」
      const dirX = Math.sign(dx);
      if (dirX !== 0) {
        if (this.lastDirX !== 0 && dirX !== this.lastDirX && this.segDist >= MIN_STROKE_DIST) {
          this.finishSegment();
        }
        this.lastDirX = dirX;
      }
      this.segDist += capped;
      if (this.segDist >= MAX_SEG_DIST) this.finishSegment();

      if (onHorse) {
        this.dist += capped;
        this.segOnHorse += capped;
        this.cells.add(this.regionOf(x, y));
      }
    }
    const p = this.progress();
    this.scene.setBrush(true, x, y, true);
    this.scene.setCleanDisplay(p.previewClean);
    this.host.onProgress(p);
  };

  private finish(e: PointerEvent, cancelled: boolean) {
    if (!this.dragging || this.pointerId !== e.pointerId) return;
    this.dragging = false;
    try {
      this.canvas.releasePointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
    this.pointerId = null;
    const { x, y } = this.localPos(e);
    this.scene.setBrush(true, x, y, false);
    if (cancelled) {
      this.resetStroke();
      this.scene.setCleanDisplay(this.baseClean);
      this.host.onProgress(this.progress());
      return;
    }
    // 结算最后一段，再按规范公式计算 q
    this.finishSegment();
    const p = this.progress();
    if (p.ready) {
      this.host.onSettle(p.quality, p);
    } else if (this.dist > 0) {
      this.host.onTooShort();
      this.resetStroke();
      this.scene.setCleanDisplay(this.baseClean);
      this.host.onProgress(this.progress());
    } else {
      this.resetStroke();
    }
  }

  private onUp = (e: PointerEvent) => {
    if (!this.active) return;
    this.finish(e, e.type === 'pointercancel');
  };

  private onLeave = () => {
    if (!this.active || this.dragging) return;
    this.scene.setBrush(true, this.lastMoveX, this.lastMoveY, false);
  };

  private onBlur = () => {
    if (!this.active || !this.dragging) return;
    this.dragging = false;
    this.pointerId = null;
    this.resetStroke();
    this.scene.setBrush(true, this.lastMoveX, this.lastMoveY, false);
    this.host.onProgress(this.progress());
  };
}
