/**
 * Canvas 2D 主场景：晨昏天空、云、远山、谷仓与风铃、围栏、牧场、马匹、
 * 粒子与刷毛工具光标。全部程序化手绘绘制，SVG 背景可用时叠加其上。
 */
import { assets, type SceneBgKey, type TimeKey } from './assets';
import type { MarkingSet } from './coats';
import { drawHorse, hitHorse, sparkle, type HorseVisual, INK } from './horse';

export interface HorseView {
  name: string;
  coatKey: string;
  markings: MarkingSet;
  isFoal: boolean;
  cleanliness: number;
  mood: number;
  image: HTMLImageElement | null;
  seed: number;
}

export interface SceneLayout {
  w: number;
  h: number;
  compact: boolean;
  groundY: number;
  horizonY: number;
  horseX: number;
  horseY: number;
  scale: number;
  barnX: number;
  barnY: number;
  barnW: number;
}

type RGB = [number, number, number];

const SKY_KEYS: Array<{ h: number; top: RGB; mid: RGB; bot: RGB }> = [
  { h: 0, top: [38, 50, 84], mid: [58, 74, 112], bot: [93, 111, 146] },
  { h: 4.6, top: [48, 58, 92], mid: [96, 94, 128], bot: [176, 140, 140] },
  { h: 6.4, top: [226, 172, 148], mid: [246, 210, 176], bot: [252, 236, 210] },
  { h: 8.5, top: [164, 212, 230], mid: [202, 232, 236], bot: [240, 243, 220] },
  { h: 13, top: [150, 206, 228], mid: [194, 228, 234], bot: [238, 243, 216] },
  { h: 16.6, top: [162, 204, 224], mid: [214, 226, 210], bot: [246, 230, 196] },
  { h: 18.6, top: [214, 158, 128], mid: [242, 190, 148], bot: [250, 220, 184] },
  { h: 20.2, top: [70, 66, 108], mid: [110, 88, 120], bot: [160, 112, 122] },
  { h: 21.6, top: [38, 50, 84], mid: [58, 74, 112], bot: [93, 111, 146] },
  { h: 24, top: [38, 50, 84], mid: [58, 74, 112], bot: [93, 111, 146] },
];

function lerp(a: number, b: number, k: number) {
  return a + (b - a) * k;
}
function clamp(v: number, lo: number, hi: number) {
  return Math.max(lo, Math.min(hi, v));
}
function clamp01(v: number) {
  return clamp(v, 0, 1);
}
function smooth(v: number) {
  const x = clamp01(v);
  return x * x * (3 - 2 * x);
}
function mixRgb(a: RGB, b: RGB, k: number): RGB {
  return [Math.round(lerp(a[0], b[0], k)), Math.round(lerp(a[1], b[1], k)), Math.round(lerp(a[2], b[2], k))];
}
function rgb(c: RGB, a = 1) {
  return a >= 1 ? `rgb(${c[0]},${c[1]},${c[2]})` : `rgba(${c[0]},${c[1]},${c[2]},${a})`;
}

function skyAt(hour: number) {
  const h = ((hour % 24) + 24) % 24;
  let i = 0;
  while (i < SKY_KEYS.length - 2 && h >= SKY_KEYS[i + 1].h) i++;
  const a = SKY_KEYS[i];
  const b = SKY_KEYS[i + 1];
  const k = clamp01((h - a.h) / (b.h - a.h));
  return {
    top: mixRgb(a.top, b.top, k),
    mid: mixRgb(a.mid, b.mid, k),
    bot: mixRgb(a.bot, b.bot, k),
  };
}

export function nightAmount(hour: number): number {
  const h = ((hour % 24) + 24) % 24;
  if (h >= 20.5) return 1;
  if (h >= 18.3) return smooth((h - 18.3) / 2.2);
  if (h < 4.6) return 1;
  if (h < 6.6) return 1 - smooth((h - 4.6) / 2.0);
  return 0;
}

export function periodOf(hour: number): { key: TimeKey; label: string; icon: string } {
  const h = ((hour % 24) + 24) % 24;
  if (h >= 5 && h < 8) return { key: 'dawn', label: '清晨', icon: '🌅' };
  if (h >= 8 && h < 12) return { key: 'day', label: '上午', icon: '🌤️' };
  if (h >= 12 && h < 14) return { key: 'day', label: '正午', icon: '☀️' };
  if (h >= 14 && h < 17) return { key: 'day', label: '午后', icon: '🌤️' };
  if (h >= 17 && h < 19.5) return { key: 'dusk', label: '黄昏', icon: '🌇' };
  if (h >= 19.5 && h < 22.5) return { key: 'night', label: '夜晚', icon: '🌙' };
  return { key: 'night', label: '深夜', icon: '🌌' };
}

interface Cloud {
  x0: number;
  y: number;
  s: number;
  sp: number;
  puffs: Array<[number, number, number]>;
}
const CLOUDS: Cloud[] = [
  { x0: 0.08, y: 0.16, s: 1.0, sp: 0.005, puffs: [[0, 0, 34], [30, -12, 30], [62, 0, 34], [28, 10, 30], [-26, 8, 24]] },
  { x0: 0.42, y: 0.1, s: 0.75, sp: 0.008, puffs: [[0, 0, 26], [24, -10, 24], [48, 0, 26], [22, 8, 22]] },
  { x0: 0.7, y: 0.22, s: 0.9, sp: 0.004, puffs: [[0, 0, 30], [28, -12, 28], [58, 0, 30], [24, 10, 26], [-24, 8, 20]] },
  { x0: 0.93, y: 0.13, s: 0.62, sp: 0.007, puffs: [[0, 0, 22], [20, -8, 20], [40, 0, 22], [18, 7, 18]] },
  { x0: 0.26, y: 0.27, s: 0.55, sp: 0.006, puffs: [[0, 0, 20], [18, -7, 18], [36, 0, 20], [16, 6, 16]] },
];

// 确定性伪随机（场景装饰用）
function hash(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

const STARS = Array.from({ length: 64 }, (_, i) => ({
  x: hash(i * 1.31),
  y: hash(i * 2.17 + 9) * 0.5,
  r: 0.8 + hash(i * 3.7 + 2) * 1.8,
  p: hash(i * 5.1 + 5) * Math.PI * 2,
}));

const FLOWERS = Array.from({ length: 40 }, (_, i) => ({
  x: hash(i * 1.73 + 11),
  y: 0.62 + hash(i * 2.61 + 3) * 0.34,
  s: 0.7 + hash(i * 4.9 + 1) * 0.7,
  c: i % 4,
  p: hash(i * 7.3) * 6.28,
}));

const TUFTS = Array.from({ length: 46 }, (_, i) => ({
  x: hash(i * 2.33 + 17),
  h: 16 + hash(i * 3.91 + 2) * 26,
  p: hash(i * 6.7) * 6.28,
}));

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  size: number;
  kind: 'sparkle' | 'heart' | 'bubble' | 'tuft' | 'dust' | 'leaf' | 'firefly' | 'zzz' | 'drop';
  rot: number;
  vr: number;
  color: string;
  g: number;
}

export class SceneRenderer {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private w = 0;
  private h = 0;
  private dpr = 0;
  private raf = 0;
  private lastTs = 0;
  private t = 0;
  private running = false;

  private hour = 8;
  private hourDisplay = 8;
  private day = 1;
  private sceneBg: SceneBgKey = 'stable_yard';

  private horse: HorseView | null = null;
  private hopT = -1;
  private happy = 0;
  private cleanDisplay = 50;

  private particles: Particle[] = [];
  private ambient: Particle[] = [];
  private nextAmbient = 0;

  private brushActive = false;
  private brushDown = false;
  private brushX = 0;
  private brushY = 0;
  private brushVX = 0;
  private brushVY = 0;
  private brushOnHorse = false;
  private trailAcc = 0;

  private ro: ResizeObserver | null = null;
  private onResizeCb: ((l: SceneLayout) => void) | null = null;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('Canvas 2D 不可用');
    this.ctx = ctx;
    this.resize();
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(canvas);
    window.addEventListener('resize', this.handleWinResize);
  }

  private handleWinResize = () => this.resize();

  resize() {
    const rect = this.canvas.getBoundingClientRect();
    const w = Math.max(320, Math.round(rect.width || window.innerWidth));
    const h = Math.max(320, Math.round(rect.height || window.innerHeight));
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (this.w === w && this.h === h && this.dpr === dpr) return;
    this.w = w;
    this.h = h;
    this.dpr = dpr;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.onResizeCb?.(this.layout());
  }

  onResize(cb: (l: SceneLayout) => void) {
    this.onResizeCb = cb;
  }

  /** 切换场景背景（训练/比赛/繁育等对应不同牧场场景）。 */
  setBackground(key: SceneBgKey) {
    if (this.sceneBg === key) return;
    this.sceneBg = key;
  }

  /** 当前时段应使用的背景图（无专属时段图时退回白天图/通用图）。 */
  private currentBg(): HTMLImageElement | null {
    const scene = assets.getScene(this.sceneBg);
    if (scene) return scene;
    const k = periodOf(this.hourDisplay).key;
    return assets.bg[k] ?? assets.bg.day ?? assets.bgShared;
  }

  layout(): SceneLayout {
    const w = this.w;
    const h = this.h;
    const compact = w <= 780;
    const horizonY = h * (compact ? 0.5 : 0.58);
    let groundY = compact ? Math.max(h * 0.5, h - 222) : h * 0.82;
    let horseX = w * 0.5;
    let scale = compact
      ? clamp(Math.min(w / 520, (groundY - 190) / 252) * 0.98, 0.52, 1.1)
      : clamp(Math.min(w / 1000, h / 760) * 1.18, 0.7, 1.7);
    const barnW = compact ? clamp(w * 0.24, 96, 140) : clamp(w * 0.175, 160, 270);
    let barnX = compact ? w - barnW * 0.62 - 4 : w * 0.805;
    let barnY = horizonY + (compact ? 12 : 24);

    // 有 SVG 场景图时，按 cover 映射把马放在画面中央的沙地空场（图内约 83.5% 高度处）
    const bg = this.currentBg();
    if (bg) {
      const iw = bg.naturalWidth || 1280;
      const ih = bg.naturalHeight || 720;
      const k = Math.max(w / iw, h / ih);
      const dw = iw * k;
      const dh = ih * k;
      const ox = (w - dw) / 2;
      const oy = (h - dh) / 2;
      const bgGround = oy + dh * 0.835;
      if (compact) {
        groundY = Math.min(bgGround, h - 222);
        horseX = w * 0.5;
        scale = clamp(Math.min(w / 520, (groundY - 168) / 252) * 0.98, 0.5, 1.1);
      } else {
        groundY = bgGround;
        horseX = ox + dw * 0.5;
        scale = clamp((dh * 0.4) / 234, 0.62, 1.9);
      }
      barnX = ox + dw * 0.15;
      barnY = oy + dh * 0.66;
    }
    return { w, h, compact, groundY, horizonY, horseX, horseY: groundY, scale, barnX, barnY, barnW };
  }

  // ---------------- 状态接口 ----------------
  setTime(hour: number, day: number) {
    this.hour = hour;
    this.day = day;
    void this.day;
  }

  setHorse(v: HorseView | null) {
    if (!v) {
      this.horse = null;
      return;
    }
    const changed =
      !this.horse ||
      this.horse.name !== v.name ||
      this.horse.coatKey !== v.coatKey ||
      this.horse.isFoal !== v.isFoal;
    this.horse = v;
    if (changed) {
      this.cleanDisplay = v.cleanliness;
      this.resize();
    }
  }

  setCleanDisplay(c: number) {
    this.cleanDisplay = clamp(c, 0, 100);
  }

  /** 当前马的屏幕坐标与比例（供刷毛交互换算） */
  hitTest(px: number, py: number): boolean {
    if (!this.horse) return false;
    const l = this.layout();
    return hitHorse(l.horseX, l.horseY, l.scale, px, py, !!this.horse.image);
  }

  brushPos(): { x: number; y: number } {
    return { x: this.brushX, y: this.brushY };
  }

  setBrush(active: boolean, x = this.brushX, y = this.brushY, down = false) {
    this.brushActive = active;
    if (!active) {
      this.brushDown = false;
      this.trailAcc = 0;
      return;
    }
    this.brushVX = x - this.brushX;
    this.brushVY = y - this.brushY;
    this.brushX = x;
    this.brushY = y;
    this.brushDown = down;
    this.brushOnHorse = this.hitTest(x, y);
    if (down && this.brushOnHorse) {
      this.trailAcc += Math.hypot(this.brushVX, this.brushVY);
      if (this.trailAcc > 14) {
        this.trailAcc = 0;
        this.emit('bubble', x + (Math.random() - 0.5) * 26, y + (Math.random() - 0.5) * 20, 2);
      }
    }
  }

  pulse(hop = true) {
    if (hop) {
      this.hopT = 0;
      this.happy = 1;
    }
  }

  emit(kind: Particle['kind'], x: number, y: number, count = 6, color?: string) {
    for (let i = 0; i < count; i++) {
      if (this.particles.length > 190) break;
      const a = Math.random() * Math.PI * 2;
      const sp = kind === 'heart' ? 24 + Math.random() * 34 : kind === 'dust' ? 20 + Math.random() * 50 : 26 + Math.random() * 70;
      const p: Particle = {
        x: x + (Math.random() - 0.5) * 44,
        y: y + (Math.random() - 0.5) * 34,
        vx: Math.cos(a) * sp,
        vy: kind === 'dust' ? -Math.random() * 30 : Math.sin(a) * sp - (kind === 'bubble' ? 46 : 24),
        life: 0,
        max: kind === 'heart' ? 1.5 : kind === 'sparkle' ? 0.9 : kind === 'bubble' ? 1.1 : 0.75,
        size: kind === 'heart' ? 13 + Math.random() * 8 : kind === 'sparkle' ? 7 + Math.random() * 7 : kind === 'tuft' ? 6 + Math.random() * 5 : 4 + Math.random() * 5,
        kind,
        rot: Math.random() * 6.28,
        vr: (Math.random() - 0.5) * 4,
        color: color ?? (kind === 'tuft' ? '#d9b98a' : kind === 'dust' ? '#d9c4a2' : '#fff6d6'),
        g: kind === 'heart' ? -26 : kind === 'dust' ? -4 : kind === 'bubble' ? -12 : -10,
      };
      this.particles.push(p);
    }
  }

  /** 按效果类型在马上方喷出粒子 */
  careEffect(action: 'feed' | 'groom' | 'hoof' | 'medical' | 'train' | 'win' | 'breed') {
    const l = this.layout();
    const cx = l.horseX;
    const cy = l.horseY - 190 * l.scale;
    if (action === 'groom') {
      const bx = this.brushX || cx;
      const by = this.brushY || cy;
      this.emit('bubble', bx, by, 6);
      this.emit('sparkle', bx, by - 10, 7, '#fff6d6');
      this.emit('heart', cx + 60 * l.scale, cy - 20 * l.scale, 3);
    } else if (action === 'feed') {
      this.emit('heart', cx, cy, 4);
      this.emit('sparkle', cx + 60 * l.scale, l.horseY - 60 * l.scale, 5, '#f2c94c');
    } else if (action === 'hoof') {
      this.emit('dust', cx - 60 * l.scale, l.horseY - 8 * l.scale, 9);
      this.emit('sparkle', cx - 60 * l.scale, l.horseY - 30 * l.scale, 4, '#f2c94c');
    } else if (action === 'medical') {
      this.emit('heart', cx, cy, 5, '#f4a58e');
      this.emit('sparkle', cx, cy + 20, 6, '#bfe0e8');
    } else if (action === 'train') {
      this.emit('sparkle', cx, cy, 9, '#f2c94c');
      this.emit('dust', cx + 40 * l.scale, l.horseY - 6 * l.scale, 8);
    } else if (action === 'win') {
      this.emit('sparkle', cx, cy - 20, 16, '#f2c94c');
      this.emit('heart', cx, cy, 6);
    } else if (action === 'breed') {
      this.emit('heart', cx, cy, 8, '#f4a58e');
      this.emit('sparkle', cx, cy, 12, '#fff1b8');
    }
  }

  // ---------------- 主循环 ----------------
  start() {
    if (this.running) return;
    this.running = true;
    this.lastTs = performance.now();
    this.raf = requestAnimationFrame(this.frame);
  }

  stop() {
    this.running = false;
    cancelAnimationFrame(this.raf);
  }

  destroy() {
    this.stop();
    this.ro?.disconnect();
    window.removeEventListener('resize', this.handleWinResize);
  }

  private frame = (ts: number) => {
    if (!this.running) return;
    const dt = Math.min(0.05, Math.max(0.001, (ts - this.lastTs) / 1000));
    this.lastTs = ts;
    this.t += dt;
    this.update(dt);
    this.render();
    this.raf = requestAnimationFrame(this.frame);
  };

  private update(dt: number) {
    // 小时平滑过渡（处理跨午夜）
    let diff = this.hour - this.hourDisplay;
    while (diff > 12) diff -= 24;
    while (diff < -12) diff += 24;
    if (Math.abs(diff) > 0.01) {
      this.hourDisplay = ((this.hourDisplay + diff * Math.min(1, dt * 2.6)) % 24 + 24) % 24;
    } else {
      this.hourDisplay = ((this.hour + 24) % 24 + 24) % 24;
    }

    if (this.hopT >= 0) {
      this.hopT += dt / 0.62;
      if (this.hopT >= 1) this.hopT = -1;
    }
    if (this.happy > 0) this.happy = Math.max(0, this.happy - dt * 1.15);

    const targetClean = this.horse ? (this.brushActive ? this.cleanDisplay : this.horse.cleanliness) : 0;
    if (!this.brushActive) {
      this.cleanDisplay += (targetClean - this.cleanDisplay) * Math.min(1, dt * 5);
    }

    // 粒子
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.max) {
        this.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += p.g * dt;
      p.vx *= 1 - dt * 1.6;
      p.rot += p.vr * dt;
    }

    // 环境漂浮物（花粉/落叶/萤火虫）
    this.nextAmbient -= dt;
    if (this.nextAmbient <= 0) {
      this.nextAmbient = 0.55 + Math.random() * 0.6;
      const night = nightAmount(this.hourDisplay);
      if (this.ambient.length < 26) {
        const fire = night > 0.55 && Math.random() < 0.75;
        this.ambient.push({
          x: Math.random() * this.w,
          y: this.h * (0.45 + Math.random() * 0.42),
          vx: (Math.random() - 0.5) * 14,
          vy: fire ? (Math.random() - 0.5) * 10 : -4 - Math.random() * 8,
          life: 0,
          max: 6 + Math.random() * 6,
          size: fire ? 2 + Math.random() * 2 : 2 + Math.random() * 2.5,
          kind: fire ? 'firefly' : Math.random() < 0.35 ? 'leaf' : 'dust',
          rot: Math.random() * 6.28,
          vr: (Math.random() - 0.5) * 1.5,
          color: fire ? '#f6e58a' : Math.random() < 0.5 ? '#fff3d0' : '#d9c07a',
          g: 0,
        });
      }
    }
    for (let i = this.ambient.length - 1; i >= 0; i--) {
      const p = this.ambient[i];
      p.life += dt;
      if (p.life >= p.max) {
        this.ambient.splice(i, 1);
        continue;
      }
      p.x += (p.vx + Math.sin(this.t * 0.6 + p.rot) * 9) * dt;
      p.y += p.vy * dt;
      p.rot += p.vr * dt;
    }
  }

  private render() {
    const c = this.ctx;
    const { w, h } = this;
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    c.clearRect(0, 0, w, h);

    const hour = this.hourDisplay;
    const night = nightAmount(hour);
    const l = this.layout();

    // 1) 背景：优先使用 SVG 场景，否则程序化绘制；时间特定资源优先，没有则用通用+色调
    const bgImg = this.currentBg();
    const hasTimeBg = this.sceneBg !== 'stable_yard' || !!assets.bg[periodOf(hour).key];
    if (bgImg) {
      this.drawCoverImage(c, bgImg, 0, 0, w, h);
      // 时段氛围叠加：晨昏暖光 / 夜晚冷色
      if (!hasTimeBg) {
        const period = periodOf(hour).key;
        if (period === 'dawn') {
          c.fillStyle = 'rgba(255,178,128,0.16)';
          c.fillRect(0, 0, w, h);
        } else if (period === 'dusk') {
          c.fillStyle = 'rgba(240,140,96,0.22)';
          c.fillRect(0, 0, w, h);
        }
      }
      if (night > 0.02) {
        c.fillStyle = `rgba(34,44,86,${0.5 * night})`;
        c.fillRect(0, 0, w, h);
      }
      this.drawSunAtmosphere(c, l, hour, night);
    } else {
      this.drawProceduralBackdrop(c, l, hour, night);
    }

    // 2) 地面（没有专用背景时由程序化牧场负责；有背景图时只叠加落点阴影与草簇）
    if (!bgImg) {
      this.drawGround(c, l, hour, night);
    } else {
      // 背景图模式下补一层柔和的地平线色带与草簇，避免前景单调
      this.drawGroundTint(c, l, night);
    }
    this.drawButterflies(c, l, hour, night);

    // 3) 环境漂浮物（粒子层在主体后）
    this.drawAmbient(c, night);

    // 4) 马匹
    if (this.horse) {
      const hop = this.hopT >= 0 ? Math.sin(Math.PI * this.hopT) * 20 : 0;
      const visual: HorseVisual = {
        coatKey: this.horse.coatKey,
        markings: this.horse.markings,
        isFoal: this.horse.isFoal,
        cleanliness: this.brushActive ? this.cleanDisplay : this.horse.cleanliness,
        mood: this.horse.mood,
        name: this.horse.name,
      };
      // 脚下软阴影：让马匹稳稳站在草地上
      if (bgImg) {
        c.save();
        const shadow = c.createRadialGradient(
          l.horseX,
          l.horseY + 2,
          10 * l.scale,
          l.horseX,
          l.horseY + 2,
          190 * l.scale,
        );
        shadow.addColorStop(0, `rgba(74, 52, 32, ${0.26 * (1 - night * 0.55)})`);
        shadow.addColorStop(0.55, `rgba(74, 52, 32, ${0.12 * (1 - night * 0.55)})`);
        shadow.addColorStop(1, 'rgba(74, 52, 32, 0)');
        c.fillStyle = shadow;
        c.beginPath();
        c.ellipse(l.horseX, l.horseY + 2, 205 * l.scale, 34 * l.scale, 0, 0, Math.PI * 2);
        c.fill();
        c.restore();
      }
      // 选中光环：脚下柔和光圈
      c.save();
      const pulse = 0.5 + 0.5 * Math.sin(this.t * 1.8);
      c.strokeStyle = `rgba(255,244,200,${0.35 + pulse * 0.25})`;
      c.lineWidth = 3;
      c.beginPath();
      c.ellipse(l.horseX, l.horseY + 2, 158 * l.scale, 26 * l.scale, 0, 0, Math.PI * 2);
      c.stroke();
      c.restore();

      drawHorse(c, {
        x: l.horseX,
        y: l.horseY,
        scale: l.scale,
        t: this.t,
        visual,
        image: this.horse.image,
        hop,
        happy: this.happy,
        seed: this.horse.seed,
      });
    }

    // 5) 交互粒子
    this.drawParticles(c);

    // 6) 刷毛模式：提示轮廓 + 刷子光标
    if (this.brushActive) {
      this.drawBrush(c, l);
    }

    // 7) 前景草与纸感暗角
    if (!bgImg) this.drawForeground(c, l, hour, night);
    else this.drawForegroundGrass(c, l, night);
    this.drawVignette(c);
  }

  // 背景图模式下的暖阳、光束与前景草，增加场景纵深与呼吸感
  private drawSunAtmosphere(c: CanvasRenderingContext2D, l: SceneLayout, hour: number, night: number) {
    const { w, h } = this;
    const day = 1 - night;
    if (day < 0.08) return;
    c.save();
    // 右上角柔和暖光
    const sx = w * 0.78;
    const sy = l.horizonY * 0.18;
    const glow = c.createRadialGradient(sx, sy, 10, sx, sy, w * 0.55);
    glow.addColorStop(0, `rgba(255, 244, 206, ${0.30 * day})`);
    glow.addColorStop(0.45, `rgba(255, 226, 160, ${0.12 * day})`);
    glow.addColorStop(1, 'rgba(255, 226, 160, 0)');
    c.fillStyle = glow;
    c.fillRect(0, 0, w, h);
    // 斜向光束（缓慢呼吸）
    const breathe = 0.75 + 0.25 * Math.sin(this.t * 0.5);
    c.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 3; i++) {
      const x0 = w * (0.62 + i * 0.11);
      const beam = c.createLinearGradient(x0, 0, x0 - w * 0.28, h * 0.82);
      beam.addColorStop(0, `rgba(255, 240, 190, ${(0.10 - i * 0.022) * day * breathe})`);
      beam.addColorStop(1, 'rgba(255, 240, 190, 0)');
      c.fillStyle = beam;
      c.beginPath();
      c.moveTo(x0, 0);
      c.lineTo(x0 + w * 0.06, 0);
      c.lineTo(x0 - w * 0.22, h * 0.82);
      c.lineTo(x0 - w * 0.32, h * 0.82);
      c.closePath();
      c.fill();
    }
    c.restore();
  }

  private drawForegroundGrass(c: CanvasRenderingContext2D, l: SceneLayout, night: number) {
    const { w, h } = this;
    const tint = night > 0.5 ? '#2f4a34' : '#5e8a45';
    c.save();
    c.lineCap = 'round';
    const tuft = (bx: number, by: number, scale: number, phase: number, dark: boolean) => {
      const sway = Math.sin(this.t * 1.35 + phase) * 4.2 * scale;
      c.strokeStyle = dark ? tint : night > 0.5 ? '#446a47' : '#7dab56';
      c.globalAlpha = dark ? 0.78 : 0.62;
      for (let k = -3; k <= 3; k++) {
        const lean = k * 5.2 * scale + sway;
        const len = (24 + Math.abs(k === 0 ? 12 : 8 - Math.abs(k) * 1.5)) * scale;
        c.lineWidth = Math.max(1.5, 2.6 * scale);
        c.beginPath();
        c.moveTo(bx + k * 4.5 * scale, by);
        c.quadraticCurveTo(bx + k * 4.5 * scale + lean * 0.35, by - len * 0.55, bx + k * 4.5 * scale + lean, by - len);
        c.stroke();
      }
    };
    const baseY = h + 4;
    for (let i = 0; i < 8; i++) {
      tuft(w * (0.02 + i * 0.028), baseY, 1.15 + (i % 3) * 0.18, i * 0.7, true);
      tuft(w * (0.76 + i * 0.034), baseY, 1.1 + ((i + 1) % 3) * 0.16, i * 0.9 + 1.4, true);
    }
    for (let i = 0; i < 4; i++) {
      tuft(w * (0.36 + i * 0.085), baseY, 0.8 + (i % 2) * 0.14, i * 0.8 + 2.3, false);
    }
    // 底部薄雾柔化前景
    const haze = c.createLinearGradient(0, h * 0.86, 0, h);
    haze.addColorStop(0, 'rgba(246, 237, 219, 0)');
    haze.addColorStop(1, night > 0.5 ? 'rgba(20, 28, 48, 0.22)' : 'rgba(246, 237, 219, 0.26)');
    c.globalAlpha = 1;
    c.fillStyle = haze;
    c.fillRect(0, h * 0.86, w, h * 0.14);
    c.restore();
  }

  // ---------------- 天空与背景 ----------------
  private drawCoverImage(c: CanvasRenderingContext2D, img: HTMLImageElement, x: number, y: number, w: number, h: number) {
    const iw = img.naturalWidth || img.width || 16;
    const ih = img.naturalHeight || img.height || 9;
    const k = Math.max(w / iw, h / ih);
    const dw = iw * k;
    const dh = ih * k;
    c.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
  }

  private drawProceduralBackdrop(c: CanvasRenderingContext2D, l: SceneLayout, hour: number, night: number) {
    const { w, h } = this;
    const sky = skyAt(hour);
    const horizon = l.horizonY;

    // 天空渐变
    const g = c.createLinearGradient(0, 0, 0, horizon + 40);
    g.addColorStop(0, rgb(sky.top));
    g.addColorStop(0.55, rgb(sky.mid));
    g.addColorStop(1, rgb(sky.bot));
    c.fillStyle = g;
    c.fillRect(0, 0, w, horizon + 60);

    // 星星
    if (night > 0.03) {
      c.save();
      for (const s of STARS) {
        const tw = 0.55 + 0.45 * Math.sin(this.t * 1.7 + s.p);
        c.globalAlpha = night * tw * (0.5 + s.r * 0.24);
        c.fillStyle = '#fff8e0';
        c.beginPath();
        c.arc(s.x * w, s.y * horizon * 0.86, s.r, 0, Math.PI * 2);
        c.fill();
      }
      c.restore();
    }

    // 太阳 / 月亮
    const sunFrac = (hour - 5.6) / 13.2;
    if (sunFrac > 0 && sunFrac < 1) {
      const elev = Math.sin(sunFrac * Math.PI);
      const sx = w * (0.1 + 0.8 * sunFrac);
      const sy = horizon - elev * horizon * 0.68 - 12;
      const warm = 1 - elev; // 靠近地平线更暖
      const sunCol = mixRgb([255, 232, 160], [255, 178, 116], warm);
      const glow = c.createRadialGradient(sx, sy, 8, sx, sy, 150 + 60 * elev);
      glow.addColorStop(0, rgb(sunCol, 0.55));
      glow.addColorStop(0.4, rgb(sunCol, 0.18));
      glow.addColorStop(1, rgb(sunCol, 0));
      c.fillStyle = glow;
      c.beginPath();
      c.arc(sx, sy, 210, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = rgb(sunCol);
      c.beginPath();
      c.arc(sx, sy, 34 + elev * 8, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = 'rgba(255,255,240,0.65)';
      c.lineWidth = 3;
      c.beginPath();
      c.arc(sx, sy, 34 + elev * 8, 0, Math.PI * 2);
      c.stroke();
    }
    const moonFrac = hour >= 18.5 ? (hour - 18.5) / 12 : (hour + 5.5) / 12;
    if (night > 0.25 && moonFrac > 0 && moonFrac < 1) {
      const elev = Math.sin(moonFrac * Math.PI);
      const mx = w * (0.12 + 0.76 * moonFrac);
      const my = horizon - elev * horizon * 0.62 - 20;
      const halo = c.createRadialGradient(mx, my, 4, mx, my, 110);
      halo.addColorStop(0, `rgba(255,246,210,${0.32 * night})`);
      halo.addColorStop(1, 'rgba(255,246,210,0)');
      c.fillStyle = halo;
      c.beginPath();
      c.arc(mx, my, 110, 0, Math.PI * 2);
      c.fill();
      c.save();
      c.globalAlpha = night;
      c.fillStyle = '#fdf3d6';
      c.beginPath();
      c.arc(mx, my, 30, 0, Math.PI * 2);
      c.fill();
      // 月牙缺口
      c.fillStyle = rgb(sky.top);
      c.beginPath();
      c.arc(mx + 13, my - 8, 26, 0, Math.PI * 2);
      c.fill();
      c.restore();
    }

    // 云
    const cloudCol = mixRgb(
      mixRgb([255, 250, 238], [250, 214, 190], clamp01(1 - Math.abs(hour - 18.5) / 3)),
      [72, 84, 122],
      night,
    );
    for (const cl of CLOUDS) {
      const cw = (cl.x0 + this.t * cl.sp) % 1.28;
      const cx = (cw - 0.14) * w;
      const cy = cl.y * horizon + 14;
      const s = cl.s * (l.compact ? 0.7 : 1) * Math.max(0.75, w / 1280);
      c.save();
      c.globalAlpha = 0.9 - night * 0.35;
      c.fillStyle = rgb(cloudCol);
      for (const [px, py, pr] of cl.puffs) {
        c.beginPath();
        c.arc(cx + px * s, cy + py * s, pr * s, 0, Math.PI * 2);
        c.fill();
      }
      // 云底柔和阴影
      c.fillStyle = rgb(mixRgb(cloudCol, [150, 140, 160], 0.3), 0.35);
      c.beginPath();
      c.ellipse(cx + 12 * s, cy + 20 * s, 62 * s, 13 * s, 0, 0, Math.PI * 2);
      c.fill();
      c.restore();
    }

    // 远山（两层）
    const hillFar = mixRgb([178, 205, 160], [66, 82, 112], night * 0.72);
    const hillMid = mixRgb([150, 186, 122], [54, 74, 96], night * 0.7);
    c.fillStyle = rgb(hillFar);
    c.beginPath();
    c.moveTo(0, horizon + 30);
    for (let x = 0; x <= w; x += 24) {
      const y =
        horizon -
        28 -
        Math.sin(x * 0.0036 + 1.2) * 30 -
        Math.sin(x * 0.0101 + 0.4) * 12 -
        Math.cos(x * 0.0017 + 2.1) * 18;
      c.lineTo(x, y);
    }
    c.lineTo(w, horizon + 40);
    c.lineTo(0, horizon + 40);
    c.closePath();
    c.fill();

    c.fillStyle = rgb(hillMid);
    c.beginPath();
    c.moveTo(0, horizon + 40);
    for (let x = 0; x <= w; x += 24) {
      const y = horizon - 6 - Math.sin(x * 0.0052 + 3.1) * 18 - Math.sin(x * 0.014 + 1.4) * 7;
      c.lineTo(x, y);
    }
    c.lineTo(w, horizon + 50);
    c.lineTo(0, horizon + 50);
    c.closePath();
    c.fill();

    // 远树（山脊上的一排圆树）
    const treeCol = mixRgb([122, 164, 96], [44, 62, 82], night * 0.7);
    const treeDark = mixRgb([102, 144, 82], [36, 52, 72], night * 0.7);
    const treeCount = Math.max(4, Math.round(w / 230));
    for (let i = 0; i < treeCount; i++) {
      const tx = ((i + 0.35) * w) / treeCount + Math.sin(i * 2.3) * 28;
      const ty = horizon - 4 + Math.sin(tx * 0.0052 + 3.1) * 14;
      const ts = 0.75 + hash(i * 3.3) * 0.55;
      this.drawTree(c, tx, ty, 30 * ts, treeCol, treeDark);
    }

    // 谷仓 + 风铃
    this.drawBarn(c, l, night);
  }

  private drawTree(c: CanvasRenderingContext2D, x: number, y: number, r: number, col: RGB, darkCol: RGB) {
    const sway = Math.sin(this.t * 0.8 + x * 0.01) * 1.5;
    c.fillStyle = '#7a5a40';
    c.fillRect(x - r * 0.1, y - r * 0.9, r * 0.2, r * 0.95);
    c.fillStyle = rgb(darkCol);
    c.beginPath();
    c.arc(x + sway - r * 0.34, y - r * 1.05, r * 0.62, 0, Math.PI * 2);
    c.arc(x + sway + r * 0.36, y - r * 1.0, r * 0.56, 0, Math.PI * 2);
    c.arc(x + sway, y - r * 1.5, r * 0.74, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = rgb(col);
    c.beginPath();
    c.arc(x + sway - r * 0.22, y - r * 1.15, r * 0.5, 0, Math.PI * 2);
    c.arc(x + sway + r * 0.26, y - r * 1.1, r * 0.44, 0, Math.PI * 2);
    c.arc(x + sway - r * 0.02, y - r * 1.62, r * 0.52, 0, Math.PI * 2);
    c.fill();
  }

  private drawBarn(c: CanvasRenderingContext2D, l: SceneLayout, night: number) {
    const { w, h } = this;
    const bx = l.barnX;
    const by = l.barnY;
    const bw = l.barnW;
    const bh = bw * 0.78;
    const roofH = bw * 0.42;
    const x0 = bx - bw / 2;
    const yWall = by - bh;
    const compact = l.compact;
    const tint = (col: string, k = 0.62) => {
      // 夜间压暗
      const n = parseInt(col.slice(1), 16);
      return `rgb(${Math.round(((n >> 16) & 255) * (1 - night * k))},${Math.round(((n >> 8) & 255) * (1 - night * k))},${Math.round((n & 255) * (1 - night * k))})`;
    };

    // 谷仓后的草垛
    c.save();
    // 谷仓阴影
    c.fillStyle = 'rgba(59,47,42,0.16)';
    c.beginPath();
    c.ellipse(bx, by + 4, bw * 0.75, bw * 0.12, 0, 0, Math.PI * 2);
    c.fill();

    // 墙体
    c.fillStyle = tint('#c4705a');
    c.strokeStyle = INK;
    c.lineWidth = compact ? 2.2 : 3;
    c.beginPath();
    c.rect(x0, yWall, bw, bh);
    c.fill();
    c.stroke();

    // 木板纹（竖条）
    c.save();
    c.beginPath();
    c.rect(x0, yWall, bw, bh);
    c.clip();
    c.strokeStyle = 'rgba(59,47,42,0.16)';
    c.lineWidth = 1.6;
    const planks = 7;
    for (let i = 1; i < planks; i++) {
      const px = x0 + (bw * i) / planks;
      c.beginPath();
      c.moveTo(px, yWall);
      c.lineTo(px, by);
      c.stroke();
    }
    // 墙面下沿阴影
    c.fillStyle = 'rgba(59,47,42,0.14)';
    c.fillRect(x0, by - bh * 0.14, bw, bh * 0.14);
    c.restore();

    // 屋顶（复折式）
    const eave = bw * 0.08;
    c.fillStyle = tint('#8a4f3d');
    c.beginPath();
    c.moveTo(x0 - eave, yWall + 2);
    c.lineTo(x0 + bw * 0.16, yWall - roofH * 0.62);
    c.lineTo(x0 + bw * 0.3, yWall - roofH);
    c.lineTo(x0 + bw * 0.7, yWall - roofH);
    c.lineTo(x0 + bw * 0.84, yWall - roofH * 0.62);
    c.lineTo(x0 + bw + eave, yWall + 2);
    c.closePath();
    c.fill();
    c.strokeStyle = INK;
    c.lineWidth = compact ? 2.2 : 3;
    c.stroke();
    // 屋顶高光
    c.strokeStyle = 'rgba(255,236,210,0.4)';
    c.lineWidth = 3;
    c.beginPath();
    c.moveTo(x0 + bw * 0.2, yWall - roofH * 0.6);
    c.lineTo(x0 + bw * 0.32, yWall - roofH * 0.94);
    c.lineTo(x0 + bw * 0.68, yWall - roofH * 0.94);
    c.stroke();

    // 屋檐奶白边
    c.strokeStyle = tint('#f6e8cc');
    c.lineWidth = compact ? 3.5 : 5;
    c.beginPath();
    c.moveTo(x0 - eave + 2, yWall + 3);
    c.lineTo(x0 + bw + eave - 2, yWall + 3);
    c.stroke();
    c.strokeStyle = INK;
    c.lineWidth = 1.6;
    c.beginPath();
    c.moveTo(x0 - eave + 2, yWall + 6);
    c.lineTo(x0 + bw + eave - 2, yWall + 6);
    c.stroke();

    // 干草阁楼窗
    const loftW = bw * 0.24;
    const loftH = bw * 0.17;
    const loftX = bx - loftW / 2;
    const loftY = yWall - roofH * 0.44;
    c.fillStyle = tint('#5c3c2c');
    c.beginPath();
    c.rect(loftX, loftY, loftW, loftH);
    c.fill();
    c.strokeStyle = INK;
    c.lineWidth = 2.4;
    c.stroke();
    // 阁楼里的干草
    c.fillStyle = tint('#f2c94c');
    c.beginPath();
    c.ellipse(bx, loftY + loftH, loftW * 0.42, loftH * 0.36, 0, Math.PI, 0);
    c.fill();
    c.strokeStyle = tint('#d9a933');
    c.lineWidth = 1.8;
    for (let i = -1; i <= 1; i++) {
      c.beginPath();
      c.moveTo(bx + i * loftW * 0.16, loftY + loftH - 2);
      c.lineTo(bx + i * loftW * 0.2, loftY + loftH * 0.62);
      c.stroke();
    }

    // 双开大门
    const doorW = bw * 0.4;
    const doorH = bh * 0.62;
    const dx = bx - doorW / 2;
    const dy = by - doorH;
    c.fillStyle = tint('#8f5b3a');
    c.beginPath();
    c.moveTo(dx, by);
    c.lineTo(dx, dy + doorW * 0.2);
    c.quadraticCurveTo(dx, dy - 2, dx + doorW * 0.2, dy - 4);
    c.lineTo(dx + doorW * 0.8, dy - 4);
    c.quadraticCurveTo(dx + doorW, dy - 2, dx + doorW, dy + doorW * 0.2);
    c.lineTo(dx + doorW, by);
    c.closePath();
    c.fill();
    c.strokeStyle = INK;
    c.lineWidth = compact ? 2.2 : 3;
    c.stroke();
    // 白色 X 木条 + 中缝
    c.strokeStyle = tint('#f6e8cc');
    c.lineWidth = compact ? 3 : 4.5;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(dx + 5, dy + 6);
    c.lineTo(dx + doorW / 2 - 2, by - 4);
    c.moveTo(dx + doorW / 2 - 2, dy + 6);
    c.lineTo(dx + 5, by - 4);
    c.moveTo(dx + doorW / 2 + 2, dy + 6);
    c.lineTo(dx + doorW - 5, by - 4);
    c.moveTo(dx + doorW - 5, dy + 6);
    c.lineTo(dx + doorW / 2 + 2, by - 4);
    c.stroke();
    c.strokeStyle = INK;
    c.lineWidth = 2.2;
    c.beginPath();
    c.moveTo(bx, dy - 4);
    c.lineTo(bx, by);
    c.stroke();
    // 门把手
    c.fillStyle = tint('#f2c94c');
    c.beginPath();
    c.arc(bx - 5, by - doorH * 0.45, 2.6, 0, Math.PI * 2);
    c.arc(bx + 5, by - doorH * 0.45, 2.6, 0, Math.PI * 2);
    c.fill();

    // 侧窗（夜里暖光）
    if (!compact) {
      const winW = bw * 0.13;
      const winH = bw * 0.15;
      const wx = x0 + bw * 0.08;
      const wy = yWall + bh * 0.22;
      c.fillStyle = night > 0.3 ? '#ffe08a' : tint('#cfe6ea');
      c.beginPath();
      c.rect(wx, wy, winW, winH);
      c.fill();
      c.strokeStyle = INK;
      c.lineWidth = 2.6;
      c.stroke();
      c.beginPath();
      c.moveTo(wx + winW / 2, wy);
      c.lineTo(wx + winW / 2, wy + winH);
      c.moveTo(wx, wy + winH / 2);
      c.lineTo(wx + winW, wy + winH / 2);
      c.stroke();
      // 窗台花箱
      c.fillStyle = tint('#8f5b3a');
      c.fillRect(wx - 3, wy + winH, winW + 6, 6);
      c.fillStyle = tint('#e58f7b');
      c.beginPath();
      c.arc(wx + winW * 0.25, wy + winH - 1, 3.2, 0, Math.PI * 2);
      c.arc(wx + winW * 0.7, wy + winH - 2, 3, 0, Math.PI * 2);
      c.fill();
    }

    // 风向标（屋顶）
    const vx = bx;
    const vy = yWall - roofH;
    c.strokeStyle = INK;
    c.lineWidth = 2.6;
    c.beginPath();
    c.moveTo(vx, vy);
    c.lineTo(vx, vy - bw * 0.16);
    c.stroke();
    c.save();
    c.translate(vx, vy - bw * 0.14);
    c.rotate(Math.sin(this.t * 0.9) * 0.35 - 0.25);
    c.fillStyle = tint('#f2c94c');
    c.strokeStyle = INK;
    c.lineWidth = 2.2;
    c.beginPath();
    c.moveTo(-bw * 0.09, 0);
    c.lineTo(bw * 0.07, 0);
    c.lineTo(bw * 0.11, -bw * 0.035);
    c.lineTo(bw * 0.07, 0);
    c.lineTo(bw * 0.11, bw * 0.035);
    c.closePath();
    c.fill();
    c.stroke();
    c.restore();

    // 风铃：挂在右侧屋檐
    this.drawWindChime(c, x0 + bw + eave - 10, yWall + 8, bw, tint);

    // 干草捆（谷仓左侧）
    const hbW = bw * 0.3;
    const hbH = bw * 0.2;
    const hbx = x0 - hbW * 0.72;
    const hby = by - hbH;
    c.fillStyle = tint('#f2c94c');
    c.strokeStyle = INK;
    c.lineWidth = 2.4;
    this.roundRect(c, hbx, hby, hbW, hbH, 6);
    c.fill();
    c.stroke();
    c.strokeStyle = tint('#d9a933');
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(hbx + hbW * 0.3, hby + 2);
    c.lineTo(hbx + hbW * 0.3, hby + hbH - 2);
    c.moveTo(hbx + hbW * 0.68, hby + 2);
    c.lineTo(hbx + hbW * 0.68, hby + hbH - 2);
    c.stroke();
    // 第二层草捆
    c.fillStyle = tint('#f6d568');
    c.strokeStyle = INK;
    c.lineWidth = 2.4;
    this.roundRect(c, hbx + hbW * 0.18, hby - hbH * 0.85, hbW * 0.86, hbH * 0.86, 6);
    c.fill();
    c.stroke();
    c.restore();
  }

  private drawWindChime(
    c: CanvasRenderingContext2D,
    x: number,
    y: number,
    bw: number,
    tint: (col: string, k?: number) => string,
  ) {
    const len = bw * 0.2;
    const s = bw / 220;
    c.save();
    c.translate(x, y);
    c.strokeStyle = INK;
    c.lineWidth = 2.4;
    c.beginPath();
    c.moveTo(0, 0);
    c.lineTo(0, len * 0.3);
    c.stroke();
    // 摆动
    const swing = Math.sin(this.t * 1.25) * 0.14 + Math.sin(this.t * 2.1) * 0.04;
    c.translate(0, len * 0.3);
    c.rotate(swing);
    // 木顶盘
    c.fillStyle = tint('#b68b5e');
    c.strokeStyle = INK;
    c.lineWidth = 2.4;
    c.beginPath();
    c.ellipse(0, 0, 22 * s + 6, 7 * s + 2, 0, 0, Math.PI * 2);
    c.fill();
    c.stroke();
    // 四根金属管
    const tubeCols = ['#f2c94c', '#e8dcc0', '#e8dcc0', '#f2c94c'];
    const lens = [0.8, 1.05, 0.92, 0.7];
    for (let i = 0; i < 4; i++) {
      const tx = (-15 + i * 10) * (0.65 + s * 0.35);
      const tl = len * lens[i] * 1.15;
      c.strokeStyle = INK;
      c.lineWidth = 1.6;
      c.beginPath();
      c.moveTo(tx, 5);
      c.lineTo(tx, 16);
      c.stroke();
      c.fillStyle = tint(tubeCols[i]);
      c.strokeStyle = INK;
      c.lineWidth = 2;
      this.roundRect(c, tx - 4.2, 14, 8.4, tl, 4);
      c.fill();
      c.stroke();
      c.strokeStyle = 'rgba(255,255,255,0.55)';
      c.lineWidth = 1.4;
      c.beginPath();
      c.moveTo(tx - 1.6, 18);
      c.lineTo(tx - 1.6, 14 + tl - 6);
      c.stroke();
    }
    // 中间小铃铛 + 风叶
    c.fillStyle = tint('#f2c94c');
    c.strokeStyle = INK;
    c.lineWidth = 2.2;
    c.beginPath();
    c.arc(0, len * 0.42, 7.5 * (0.7 + s * 0.3), 0, Math.PI * 2);
    c.fill();
    c.stroke();
    c.beginPath();
    c.moveTo(-4, len * 0.42 + 6);
    c.lineTo(4, len * 0.42 + 6);
    c.stroke();
    // 风叶
    c.fillStyle = tint('#c4705a');
    c.beginPath();
    c.ellipse(0, len * 0.72, 8, 12, 0.15, 0, Math.PI * 2);
    c.fill();
    c.stroke();
    c.restore();
  }

  private roundRect(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
    const rr = Math.min(r, w / 2, h / 2);
    c.beginPath();
    c.moveTo(x + rr, y);
    c.lineTo(x + w - rr, y);
    c.quadraticCurveTo(x + w, y, x + w, y + rr);
    c.lineTo(x + w, y + h - rr);
    c.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
    c.lineTo(x + rr, y + h);
    c.quadraticCurveTo(x, y + h, x, y + h - rr);
    c.lineTo(x, y + rr);
    c.quadraticCurveTo(x, y, x + rr, y);
    c.closePath();
  }

  private drawGround(c: CanvasRenderingContext2D, l: SceneLayout, _hour: number, night: number) {
    const { w, h } = this;
    const horizon = l.horizonY;
    const dark = (col: string) => {
      const n = parseInt(col.slice(1), 16);
      return `rgb(${Math.round(((n >> 16) & 255) * (1 - night * 0.55))},${Math.round(((n >> 8) & 255) * (1 - night * 0.5))},${Math.round((n & 255) * (1 - night * 0.42))})`;
    };
    const g = c.createLinearGradient(0, horizon, 0, h);
    g.addColorStop(0, dark('#a9d183'));
    g.addColorStop(0.35, dark('#93c271'));
    g.addColorStop(0.72, dark('#7fae61'));
    g.addColorStop(1, dark('#6c9a52'));
    c.fillStyle = g;
    c.beginPath();
    c.moveTo(0, horizon + 6);
    c.quadraticCurveTo(w * 0.25, horizon - 6, w * 0.5, horizon + 4);
    c.quadraticCurveTo(w * 0.78, horizon + 12, w, horizon);
    c.lineTo(w, h);
    c.lineTo(0, h);
    c.closePath();
    c.fill();

    // 草地色带
    c.save();
    c.globalAlpha = 0.2;
    c.fillStyle = dark('#6e9e4e');
    for (let i = 0; i < 5; i++) {
      const yy = horizon + ((h - horizon) * (i + 0.6)) / 5.2;
      c.beginPath();
      c.ellipse(w * (0.2 + i * 0.17) % w, yy, w * 0.42, 12 + i * 5, -0.03, 0, Math.PI * 2);
      c.fill();
    }
    c.restore();

    // 围栏（在马的后面）
    this.drawFence(c, l, dark);

    // 马脚下的泥土/踩踏草地
    const py = l.groundY;
    c.save();
    c.globalAlpha = 0.4;
    c.fillStyle = dark('#dcc296');
    c.beginPath();
    c.ellipse(l.horseX, py + 6 * l.scale, 170 * l.scale, 30 * l.scale, 0, 0, Math.PI * 2);
    c.fill();
    c.globalAlpha = 0.24;
    c.fillStyle = dark('#c2a276');
    c.beginPath();
    c.ellipse(l.horseX - 20 * l.scale, py + 8 * l.scale, 110 * l.scale, 18 * l.scale, 0, 0, Math.PI * 2);
    c.fill();
    c.restore();

    // 水槽（左侧牧场）
    if (!l.compact) {
      const tx = Math.max(40, w * 0.29);
      const ty = py - 4 * l.scale;
      const tw = 76 * l.scale;
      const th = 24 * l.scale;
      c.fillStyle = dark('#8f6a48');
      c.strokeStyle = INK;
      c.lineWidth = 2.6;
      this.roundRect(c, tx, ty - th, tw, th, 6);
      c.fill();
      c.stroke();
      c.fillStyle = dark('#bfe0e8');
      c.beginPath();
      c.ellipse(tx + tw / 2, ty - th + 5, tw * 0.4, 4.5, 0, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = 'rgba(255,255,255,0.6)';
      c.lineWidth = 2;
      c.beginPath();
      c.ellipse(tx + tw / 2 - 6, ty - th + 4, tw * 0.16, 2, 0, 0, Math.PI * 2);
      c.stroke();
    }

    // 花
    for (const f of FLOWERS) {
      if (l.compact && f.y > 0.93) continue;
      const fx = f.x * w;
      const fy = horizon + (f.y - 0.58) * (h - horizon) * 1.05 + (f.y < 0.62 ? 10 : 0);
      if (fy < horizon + 12) continue;
      // 不画在泥地中心
      if (Math.abs(fx - l.horseX) < 130 * l.scale && Math.abs(fy - py) < 40 * l.scale) continue;
      const sway = Math.sin(this.t * 1.3 + f.p) * 2;
      const fs = f.s * 4.2 * (l.compact ? 0.8 : 1);
      c.strokeStyle = dark('#5f8a45');
      c.lineWidth = 1.6;
      c.beginPath();
      c.moveTo(fx, fy + 7);
      c.quadraticCurveTo(fx + sway * 0.4, fy + 2, fx + sway, fy - 2);
      c.stroke();
      const petal = dark(f.c === 0 ? '#fbf3e2' : f.c === 1 ? '#f6d06a' : f.c === 2 ? '#f4b3a0' : '#d7c3ea');
      c.fillStyle = petal;
      for (let k = 0; k < 5; k++) {
        const a = (k / 5) * Math.PI * 2 + f.p;
        c.beginPath();
        c.arc(fx + sway + Math.cos(a) * fs * 0.62, fy - 2 + Math.sin(a) * fs * 0.62, fs * 0.46, 0, Math.PI * 2);
        c.fill();
      }
      c.fillStyle = dark('#f2c94c');
      c.beginPath();
      c.arc(fx + sway, fy - 2, fs * 0.34, 0, Math.PI * 2);
      c.fill();
    }
  }

  private drawGroundTint(c: CanvasRenderingContext2D, l: SceneLayout, night: number) {
    // SVG 背景模式：轻微压暗底部，并在马脚下铺一层软阴影
    const { w, h } = this;
    const g = c.createLinearGradient(0, h * 0.72, 0, h);
    g.addColorStop(0, 'rgba(59,47,42,0)');
    g.addColorStop(1, `rgba(59,47,42,${0.16 + night * 0.08})`);
    c.fillStyle = g;
    c.fillRect(0, h * 0.72, w, h * 0.28);
  }

  private drawFence(c: CanvasRenderingContext2D, l: SceneLayout, dark: (hex: string) => string) {
    const { w } = this;
    const fy = l.compact ? l.groundY - 118 * l.scale : Math.min(l.horizonY + 150, l.groundY - 150 * l.scale);
    if (fy < l.horizonY + 20) return;
    const postGap = l.compact ? 104 : 148;
    const postH = l.compact ? 58 : 74;
    const col = dark('#c39a6b');
    const colDark = dark('#a57c52');
    c.save();
    // 横栏
    for (const dy of [postH * 0.36, postH * 0.72]) {
      c.strokeStyle = INK;
      c.lineWidth = l.compact ? 9 : 11;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(-10, fy - postH + dy);
      c.quadraticCurveTo(w * 0.5, fy - postH + dy + 3, w + 10, fy - postH + dy - 2);
      c.stroke();
      c.strokeStyle = col;
      c.lineWidth = l.compact ? 5 : 6.5;
      c.beginPath();
      c.moveTo(-10, fy - postH + dy);
      c.quadraticCurveTo(w * 0.5, fy - postH + dy + 3, w + 10, fy - postH + dy - 2);
      c.stroke();
    }
    // 立柱
    for (let x = (w % postGap) / 2 - postGap * 0.3; x < w + postGap; x += postGap) {
      const idx = Math.round(x / postGap);
      const tilt = (hash(idx * 3.17 + 1) - 0.5) * 0.05;
      c.save();
      c.translate(x, fy);
      c.rotate(tilt);
      c.fillStyle = colDark;
      c.strokeStyle = INK;
      c.lineWidth = 2.6;
      this.roundRect(c, -7, -postH - 4, 14, postH + 4, 4);
      c.fill();
      c.stroke();
      c.fillStyle = col;
      this.roundRect(c, -4.5, -postH - 2, 5, postH, 2.5);
      c.fill();
      // 柱顶
      c.fillStyle = col;
      c.strokeStyle = INK;
      c.lineWidth = 2.4;
      c.beginPath();
      c.arc(0, -postH - 4, 8, 0, Math.PI * 2);
      c.fill();
      c.stroke();
      c.restore();
    }
    c.restore();
  }

  private drawButterflies(c: CanvasRenderingContext2D, l: SceneLayout, _hour: number, night: number) {
    if (night > 0.45) return;
    const { w, h } = this;
    const count = l.compact ? 1 : 3;
    for (let i = 0; i < count; i++) {
      const bx = w * (0.2 + i * 0.27) + Math.sin(this.t * 0.5 + i * 2.1) * w * 0.08;
      const by = h * (0.62 + i * 0.05) + Math.sin(this.t * 1.1 + i * 1.3) * 26;
      const flap = Math.abs(Math.sin(this.t * 12 + i * 2));
      const s = (l.compact ? 0.65 : 1) * 0.9;
      c.save();
      c.translate(bx, by);
      c.rotate(Math.sin(this.t * 0.9 + i) * 0.4);
      c.fillStyle = i % 2 === 0 ? '#f7d77e' : '#f3b39c';
      c.strokeStyle = 'rgba(59,47,42,0.6)';
      c.lineWidth = 1.2;
      c.beginPath();
      c.ellipse(-7 * s, 0, 8 * s * (0.3 + flap * 0.7), 10 * s, -0.5, 0, Math.PI * 2);
      c.fill();
      c.stroke();
      c.beginPath();
      c.ellipse(7 * s, 0, 8 * s * (0.3 + flap * 0.7), 10 * s, 0.5, 0, Math.PI * 2);
      c.fill();
      c.stroke();
      c.fillStyle = INK;
      c.beginPath();
      c.ellipse(0, 0, 1.8 * s, 7 * s, 0, 0, Math.PI * 2);
      c.fill();
      c.restore();
    }
  }

  private drawForeground(c: CanvasRenderingContext2D, l: SceneLayout, _hour: number, night: number) {
    const { w, h } = this;
    const base = h + 4;
    c.save();
    const dark = (col: string) => {
      const n = parseInt(col.slice(1), 16);
      return `rgb(${Math.round(((n >> 16) & 255) * (1 - night * 0.5))},${Math.round(((n >> 8) & 255) * (1 - night * 0.45))},${Math.round((n & 255) * (1 - night * 0.4))})`;
    };
    for (let i = 0; i < TUFTS.length; i++) {
      const tf = TUFTS[i];
      const x = tf.x * w;
      const hh = tf.h * (l.compact ? 0.7 : 1) * (0.7 + hash(i * 2.1) * 0.7);
      if (l.compact && x > w * 0.05 && x < w * 0.95) {
        // 移动端只保留边缘草簇，避免遮挡底部菜单
        if (hh > 18) continue;
      }
      const sway = Math.sin(this.t * 1.4 + tf.p) * (4 + hh * 0.12);
      const lean = (hash(i * 5.3) - 0.5) * 18;
      c.fillStyle = dark(i % 3 === 0 ? '#6f9f55' : i % 3 === 1 ? '#82b262' : '#5f8c48');
      c.strokeStyle = dark('#4e7440');
      c.lineWidth = 1.5;
      c.beginPath();
      c.moveTo(x - 5, base);
      c.quadraticCurveTo(x - 2 + lean * 0.4, base - hh * 0.6, x + lean + sway, base - hh);
      c.quadraticCurveTo(x + 3 + lean * 0.5, base - hh * 0.5, x + 6, base);
      c.closePath();
      c.fill();
      c.stroke();
    }
    c.restore();
  }

  private drawVignette(c: CanvasRenderingContext2D) {
    const { w, h } = this;
    const g = c.createRadialGradient(w * 0.5, h * 0.46, Math.min(w, h) * 0.36, w * 0.5, h * 0.5, Math.max(w, h) * 0.78);
    g.addColorStop(0, 'rgba(59,47,42,0)');
    g.addColorStop(1, 'rgba(59,47,42,0.2)');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
  }

  // ---------------- 粒子与刷子 ----------------
  private drawAmbient(c: CanvasRenderingContext2D, night: number) {
    c.save();
    for (const p of this.ambient) {
      const k = p.life / p.max;
      const fade = Math.sin(Math.min(1, k) * Math.PI);
      if (p.kind === 'firefly') {
        c.globalAlpha = fade * (0.55 + 0.45 * Math.sin(this.t * 4 + p.rot));
        c.fillStyle = p.color;
        c.beginPath();
        c.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        c.fill();
        c.globalAlpha = fade * 0.22;
        c.beginPath();
        c.arc(p.x, p.y, p.size * 4, 0, Math.PI * 2);
        c.fill();
      } else if (p.kind === 'leaf') {
        c.globalAlpha = fade * 0.75;
        c.save();
        c.translate(p.x, p.y);
        c.rotate(p.rot);
        c.fillStyle = p.color;
        c.beginPath();
        c.ellipse(0, 0, p.size * 1.8, p.size * 0.8, 0, 0, Math.PI * 2);
        c.fill();
        c.restore();
      } else {
        c.globalAlpha = fade * (0.55 - night * 0.3);
        c.fillStyle = p.color;
        c.beginPath();
        c.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        c.fill();
      }
    }
    c.restore();
  }

  private drawParticles(c: CanvasRenderingContext2D) {
    c.save();
    for (const p of this.particles) {
      const k = p.life / p.max;
      const alpha = k < 0.15 ? k / 0.15 : 1 - Math.max(0, (k - 0.55) / 0.45);
      c.globalAlpha = clamp01(alpha);
      c.save();
      c.translate(p.x, p.y);
      c.rotate(p.rot);
      if (p.kind === 'sparkle') {
        c.fillStyle = p.color;
        sparkle(c, 0, 0, p.size * (1 - k * 0.4));
        c.fill();
      } else if (p.kind === 'heart') {
        c.fillStyle = p.color;
        const s = p.size * 0.5;
        c.beginPath();
        c.moveTo(0, s * 0.9);
        c.bezierCurveTo(-s * 1.3, -s * 0.1, -s * 0.7, -s * 1.1, 0, -s * 0.4);
        c.bezierCurveTo(s * 0.7, -s * 1.1, s * 1.3, -s * 0.1, 0, s * 0.9);
        c.closePath();
        c.fill();
        c.strokeStyle = 'rgba(59,47,42,0.55)';
        c.lineWidth = 1.6;
        c.stroke();
      } else if (p.kind === 'bubble') {
        c.strokeStyle = 'rgba(255,252,240,0.9)';
        c.fillStyle = 'rgba(255,252,240,0.28)';
        c.lineWidth = 1.6;
        c.beginPath();
        c.arc(0, 0, p.size, 0, Math.PI * 2);
        c.fill();
        c.stroke();
        c.fillStyle = 'rgba(255,255,255,0.85)';
        c.beginPath();
        c.arc(-p.size * 0.3, -p.size * 0.3, p.size * 0.26, 0, Math.PI * 2);
        c.fill();
      } else if (p.kind === 'tuft') {
        c.fillStyle = p.color;
        c.strokeStyle = 'rgba(59,47,42,0.35)';
        c.lineWidth = 1.2;
        c.beginPath();
        c.ellipse(0, 0, p.size * 1.4, p.size * 0.6, 0, 0, Math.PI * 2);
        c.fill();
        c.stroke();
      } else {
        c.fillStyle = p.color;
        c.globalAlpha *= 0.75;
        c.beginPath();
        c.arc(0, 0, p.size * (1 - k * 0.4), 0, Math.PI * 2);
        c.fill();
      }
      c.restore();
    }
    c.restore();
  }

  private drawBrush(c: CanvasRenderingContext2D, l: SceneLayout) {
    // 马身提示光晕
    if (!this.brushDown) {
      const pulse = 0.5 + 0.5 * Math.sin(this.t * 3);
      c.save();
      c.strokeStyle = `rgba(255,246,214,${0.35 + pulse * 0.3})`;
      c.setLineDash([10, 10]);
      c.lineDashOffset = -this.t * 22;
      c.lineWidth = 3;
      c.beginPath();
      c.ellipse(l.horseX - 6 * l.scale, l.horseY - 108 * l.scale, 152 * l.scale, 100 * l.scale, -0.05, 0, Math.PI * 2);
      c.stroke();
      c.restore();
    }
    // 刷子光标
    const x = this.brushX;
    const y = this.brushY;
    const moving = Math.hypot(this.brushVX, this.brushVY) > 2.5;
    const tilt = clamp(this.brushVX * 0.012, -0.5, 0.5) + (this.brushDown ? -0.35 : -0.15);
    c.save();
    c.translate(x, y);
    // 按下时的手感圈
    if (this.brushDown && this.brushOnHorse) {
      c.strokeStyle = `rgba(255,246,214,${0.55 + 0.3 * Math.sin(this.t * 12)})`;
      c.lineWidth = 3;
      c.beginPath();
      c.arc(0, 0, 34 + (moving ? 4 : 0), 0, Math.PI * 2);
      c.stroke();
    }
    c.rotate(tilt);
    c.translate(0, -26);
    // 刷柄
    c.fillStyle = '#b68b5e';
    c.strokeStyle = INK;
    c.lineWidth = 3;
    c.lineJoin = 'round';
    this.roundRect(c, -11, -26, 22, 40, 9);
    c.fill();
    c.stroke();
    // 刷柄高光
    c.fillStyle = 'rgba(255,246,224,0.5)';
    this.roundRect(c, -6, -22, 5, 28, 2.5);
    c.fill();
    // 刷毛底座
    c.fillStyle = '#e2c08c';
    c.strokeStyle = INK;
    c.lineWidth = 3;
    this.roundRect(c, -29, 8, 58, 20, 9);
    c.fill();
    c.stroke();
    // 刷毛
    c.fillStyle = '#f7e3b8';
    c.strokeStyle = INK;
    c.lineWidth = 2.2;
    c.beginPath();
    c.moveTo(-27, 26);
    for (let i = 0; i <= 8; i++) {
      const bx = -27 + (i * 54) / 8;
      const by = 46 + (i % 2 === 0 ? 2 : -1);
      c.lineTo(bx, by);
    }
    c.lineTo(27, 26);
    c.closePath();
    c.fill();
    c.stroke();
    c.strokeStyle = 'rgba(59,47,42,0.32)';
    c.lineWidth = 1.6;
    for (let i = 1; i < 8; i++) {
      const bx = -27 + (i * 54) / 8;
      c.beginPath();
      c.moveTo(bx, 30);
      c.lineTo(bx, 43);
      c.stroke();
    }
    c.restore();
  }
}
