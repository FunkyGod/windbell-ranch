/**
 * 马匹绘制：优先使用 /assets/art/horse/*.svg，缺失时用内置手绘感矢量马兜底。
 * 本地坐标系：原点 = 马蹄着地点中心，y 向上为负，朝向右。
 */
import type { CoatPalette, MarkingSet } from './coats';
import { coatPalette } from './coats';

export const INK = '#3b2f2a';
export const HORSE_UNIT_HEIGHT = 252; // 单位坐标下马的总高度（含耳）

export interface HorseVisual {
  coatKey: string;
  markings: MarkingSet;
  isFoal: boolean;
  /** 0–100 */
  cleanliness: number;
  /** 0–100 */
  mood: number;
  name?: string;
}

export interface DrawHorseOptions {
  /** 屏幕 CSS 像素坐标（马蹄着地点） */
  x: number;
  y: number;
  /** 单位 → CSS 像素 */
  scale: number;
  /** 秒 */
  t: number;
  visual: HorseVisual;
  image: HTMLImageElement | null;
  /** 开心跳跃高度（单位，0 表示不跳） */
  hop?: number;
  /** 0–1 的开心程度，影响尾巴/耳朵 */
  happy?: number;
  /** 朝向，1 = 朝右 */
  facing?: 1 | -1;
  /** 眨眼偏移，默认随机由 t 驱动 */
  seed?: number;
}

function ell(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, rot = 0) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
}

function star(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, inner = 0.42) {
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (Math.PI / 4) * i - Math.PI / 2;
    const rr = i % 2 === 0 ? r : r * inner;
    const px = x + Math.cos(a) * rr;
    const py = y + Math.sin(a) * rr;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

/** 四角闪光（用于干净度光泽与粒子） */
export function sparkle(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.quadraticCurveTo(x + r * 0.18, y - r * 0.18, x + r, y);
  ctx.quadraticCurveTo(x + r * 0.18, y + r * 0.18, x, y + r);
  ctx.quadraticCurveTo(x - r * 0.18, y + r * 0.18, x - r, y);
  ctx.quadraticCurveTo(x - r * 0.18, y - r * 0.18, x, y - r);
  ctx.closePath();
}

const DIRT_SPOTS: Array<[number, number, number]> = [
  [-40, -118, 13],
  [10, -86, 10],
  [36, -138, 9],
  [-86, -96, 11],
  [-10, -142, 8],
  [72, -104, 10],
  [-58, -74, 8],
  [22, -112, 7],
];

interface Ctx2D extends CanvasRenderingContext2D {}

function bodyPath(c: Ctx2D) {
  c.beginPath();
  c.moveTo(-108, -162);
  c.bezierCurveTo(-72, -192, -16, -188, 26, -168);
  c.bezierCurveTo(60, -178, 96, -156, 102, -122);
  c.bezierCurveTo(106, -94, 88, -66, 54, -56);
  c.bezierCurveTo(20, -42, -30, -40, -72, -52);
  c.bezierCurveTo(-114, -58, -142, -86, -140, -120);
  c.bezierCurveTo(-140, -140, -128, -152, -108, -162);
  c.closePath();
}

function neckPath(c: Ctx2D) {
  c.beginPath();
  c.moveTo(28, -158);
  c.bezierCurveTo(42, -198, 84, -234, 126, -244);
  c.bezierCurveTo(144, -246, 158, -238, 162, -224);
  c.bezierCurveTo(152, -202, 140, -180, 130, -158);
  c.bezierCurveTo(120, -134, 110, -114, 98, -96);
  c.bezierCurveTo(78, -88, 52, -108, 38, -132);
  c.closePath();
}

function blushColor(hex: string, factor: number): string {
  // factor < 1 变深，> 1 变浅（与纸色混合）
  const n = parseInt(hex.slice(1), 16);
  let r = (n >> 16) & 255;
  let g = (n >> 8) & 255;
  let b = n & 255;
  if (factor <= 1) {
    r = Math.round(r * factor);
    g = Math.round(g * factor);
    b = Math.round(b * factor);
  } else {
    const k = Math.min(1, factor - 1);
    r = Math.round(r + (255 - r) * k);
    g = Math.round(g + (250 - g) * k);
    b = Math.round(b + (240 - b) * k);
  }
  return `rgb(${r},${g},${b})`;
}

function drawLeg(
  c: Ctx2D,
  pts: Array<[number, number]>,
  upperW: number,
  lowerW: number,
  coat: string,
  inkW: number,
  sock: 'none' | 'sock' | 'stocking',
  hoof: string,
  far: boolean,
) {
  const seg = (from: [number, number], to: [number, number], w: number, color: string, extra: number) => {
    c.beginPath();
    c.moveTo(from[0], from[1]);
    c.lineTo(to[0], to[1]);
    c.lineCap = 'round';
    c.lineJoin = 'round';
    c.lineWidth = w + inkW + extra;
    c.strokeStyle = INK;
    c.stroke();
    c.lineWidth = w + extra;
    c.strokeStyle = color;
    c.stroke();
  };
  const coatShade = far ? blushColor(coat, 0.86) : coat;
  seg(pts[0], pts[1], upperW, coatShade, 0);
  seg(pts[1], pts[2], lowerW, coatShade, 0);
  // 白袜
  const sockColor = '#f8f1e4';
  if (sock === 'stocking') {
    const mx = (pts[0][0] + pts[1][0]) / 2;
    const my = (pts[0][1] + pts[1][1]) / 2;
    seg([mx, my], pts[1], lowerW + 1, sockColor, 0);
    seg(pts[1], pts[2], lowerW + 1, sockColor, 0);
  } else if (sock === 'sock') {
    const mx = (pts[1][0] + pts[2][0]) / 2;
    const my = (pts[1][1] + pts[2][1]) / 2;
    seg([mx, my], pts[2], lowerW + 1, sockColor, 0);
  }
  // 蹄
  const hx = pts[2][0];
  const hy = pts[2][1] + 2;
  c.beginPath();
  c.moveTo(hx - 11, hy - 10);
  c.quadraticCurveTo(hx, hy - 14, hx + 11, hy - 10);
  c.lineTo(hx + 13, hy + 1);
  c.quadraticCurveTo(hx, hy + 5, hx - 13, hy + 1);
  c.closePath();
  c.fillStyle = hoof;
  c.fill();
  c.lineWidth = inkW;
  c.strokeStyle = INK;
  c.lineJoin = 'round';
  c.stroke();
}

/** 程序化手绘马（兜底） */
function drawProceduralHorse(c: Ctx2D, o: DrawHorseOptions, pal: CoatPalette) {
  const t = o.t;
  const happy = o.happy ?? 0;
  const isFoal = o.visual.isFoal;
  const coat = pal.body;
  const shade = pal.shade;
  const inkW = 2.9;
  const img = 3.2;

  c.lineJoin = 'round';
  c.lineCap = 'round';

  // 呼吸
  const breath = Math.sin(t * 1.7) * 1.4;
  // 尾巴摆动
  const tailSway = Math.sin(t * 1.5) * 0.14 + happy * Math.sin(t * 5) * 0.12;

  // ---------- 远侧腿（先画，颜色更深） ----------
  const sockFor = (idx: number): 'none' | 'sock' | 'stocking' => {
    const m = o.visual.markings;
    if (m.stockings) return 'stocking';
    if (m.socks && idx % 2 === 0) return 'sock';
    return 'none';
  };
  drawLeg(c, [[88, -100], [94, -52], [92, -8]], 24, 14, coat, inkW, sockFor(3), pal.hoof, true);
  drawLeg(c, [[-64, -96], [-80, -52], [-70, -8]], 26, 15, coat, inkW, sockFor(2), pal.hoof, true);

  // ---------- 尾巴 ----------
  c.save();
  c.translate(-130, -140);
  c.rotate(tailSway * 0.55);
  c.beginPath();
  c.moveTo(10, -8);
  c.bezierCurveTo(-28, -34, -68, -24, -82, 12);
  c.bezierCurveTo(-94, 48, -78, 86, -52, 116 + Math.sin(t * 1.9) * 5);
  c.bezierCurveTo(-62, 80, -48, 52, -32, 36);
  c.bezierCurveTo(-16, 20, 0, 8, 10, -8);
  c.closePath();
  c.fillStyle = pal.mane;
  c.fill();
  c.lineWidth = inkW;
  c.strokeStyle = INK;
  c.stroke();
  // 尾巴高光
  c.beginPath();
  c.moveTo(-34, -10);
  c.bezierCurveTo(-60, 0, -74, 36, -64, 72);
  c.lineWidth = 4.5;
  c.strokeStyle = blushColor(pal.mane, 1.35);
  c.stroke();
  c.restore();

  // ---------- 身体 ----------
  bodyPath(c);
  c.fillStyle = coat;
  c.fill();
  c.lineWidth = img;
  c.strokeStyle = INK;
  c.stroke();

  // 身体内部阴影 / 高光（裁剪在身体内）
  c.save();
  bodyPath(c);
  c.clip();
  // 腹部柔和阴影
  ell(c, -6, -42, 118, 36);
  c.fillStyle = 'rgba(59,47,42,0.16)';
  c.fill();
  // 背部高光
  ell(c, -32, -164 - breath * 0.3, 78, 18, -0.12);
  c.fillStyle = 'rgba(255,250,235,0.24)';
  c.fill();
  // 臀部/胸口暖色块
  ell(c, -112, -112, 34, 44, 0.1);
  c.fillStyle = 'rgba(59,47,42,0.08)';
  c.fill();
  // 干净度光泽
  if (o.visual.cleanliness >= 82) {
    ell(c, -24, -150 - breath * 0.3, 52, 9, -0.16);
    c.fillStyle = `rgba(255,253,242,${0.28 + 0.16 * Math.sin(t * 2.2)})`;
    c.fill();
  }
  // 花斑 / 雪花斑
  if (o.visual.markings.spots) {
    c.fillStyle = 'rgba(252,247,236,0.9)';
    ell(c, -64, -132, 24, 19, 0.3);
    c.fill();
    ell(c, 14, -138, 17, 14, -0.2);
    c.fill();
    ell(c, -104, -92, 15, 11, 0.4);
    c.fill();
    ell(c, 48, -86, 13, 10, 0.1);
    c.fill();
  }
  if (pal.key === 'pinto') {
    c.fillStyle = '#fbf5e8';
    ell(c, -86, -124, 34, 42, 0.25);
    c.fill();
    ell(c, 36, -122, 28, 34, -0.3);
    c.fill();
    ell(c, -8, -70, 30, 20, 0.1);
    c.fill();
  }
  // 脏污斑点：随清洁度减少
  const dirtCount = Math.round((1 - Math.min(100, Math.max(0, o.visual.cleanliness)) / 100) * DIRT_SPOTS.length);
  for (let i = 0; i < dirtCount; i++) {
    const [dx, dy, dr] = DIRT_SPOTS[i % DIRT_SPOTS.length];
    c.fillStyle = 'rgba(96,70,44,0.34)';
    ell(c, dx, dy, dr, dr * 0.72, i * 0.7);
    c.fill();
    c.fillStyle = 'rgba(70,48,28,0.28)';
    ell(c, dx + dr * 0.35, dy - dr * 0.25, dr * 0.36, dr * 0.28, 0.3);
    c.fill();
  }
  c.restore();

  // 蓬松的毛边（背部与小腹的短毛簇）
  c.strokeStyle = INK;
  c.lineWidth = 2.2;
  c.beginPath();
  c.moveTo(-124, -146);
  c.quadraticCurveTo(-132, -150, -136, -142);
  c.stroke();
  c.beginPath();
  c.moveTo(-84, -174);
  c.quadraticCurveTo(-78, -181, -72, -175);
  c.stroke();

  // ---------- 近侧腿（覆盖在身体之上） ----------
  drawLeg(c, [[72, -104], [74, -52], [70, -8]], 27, 16, coat, inkW, sockFor(1), pal.hoof, false);
  drawLeg(c, [[-86, -98], [-102, -50], [-90, -8]], 30, 17, coat, inkW, sockFor(0), pal.hoof, false);

  // ---------- 脖子 ----------
  neckPath(c);
  c.fillStyle = coat;
  c.fill();
  c.lineWidth = img;
  c.strokeStyle = INK;
  c.stroke();
  c.save();
  neckPath(c);
  c.clip();
  ell(c, 112, -140, 34, 60, -0.5);
  c.fillStyle = 'rgba(59,47,42,0.12)';
  c.fill();
  c.restore();

  // ---------- 鬃毛 ----------
  const sway = Math.sin(t * 2) * 2 + happy * Math.sin(t * 7) * 2;
  c.save();
  c.beginPath();
  c.moveTo(132, -250);
  c.bezierCurveTo(118, -254 + sway * 0.4, 104, -246 + sway, 94, -232 + sway * 0.4);
  c.bezierCurveTo(88, -242, 72, -238 + sway, 64, -220 + sway * 0.5);
  c.bezierCurveTo(56, -228, 42, -218, 38, -202 + sway * 0.4);
  c.bezierCurveTo(28, -206, 18, -190, 24, -174);
  c.bezierCurveTo(34, -174, 38, -180, 42, -188);
  c.bezierCurveTo(50, -182, 60, -188, 64, -200);
  c.bezierCurveTo(74, -198, 84, -210, 86, -222);
  c.bezierCurveTo(98, -220, 110, -232, 114, -242);
  c.bezierCurveTo(122, -240, 130, -244, 132, -250);
  c.closePath();
  c.fillStyle = pal.mane;
  c.fill();
  c.lineWidth = inkW;
  c.strokeStyle = INK;
  c.stroke();
  // 鬃毛高光
  c.beginPath();
  c.moveTo(118, -242);
  c.bezierCurveTo(100, -234, 84, -216, 72, -196);
  c.lineWidth = 4;
  c.strokeStyle = blushColor(pal.mane, 1.32);
  c.stroke();
  c.restore();

  // ---------- 头部（局部坐标：原点在枕部，+x 朝口鼻） ----------
  const headScale = isFoal ? 1.14 : 1;
  c.save();
  c.translate(148, -232 + breath * 0.2);
  c.rotate(0.5 + Math.sin(t * 1.1) * 0.025 + happy * 0.08);
  c.scale(headScale * 0.92, headScale * 0.92);

  // 耳朵（远侧）
  c.save();
  c.translate(2, -24);
  c.rotate(-0.28 + happy * 0.12);
  c.beginPath();
  c.moveTo(-6, 4);
  c.quadraticCurveTo(-10, -18, 2, -30);
  c.quadraticCurveTo(10, -16, 12, 2);
  c.closePath();
  c.fillStyle = shade;
  c.fill();
  c.lineWidth = inkW;
  c.strokeStyle = INK;
  c.stroke();
  c.restore();

  // 耳朵（近侧）
  c.save();
  c.translate(-8, -22);
  c.rotate(-0.5 + happy * 0.18 + Math.sin(t * 1.3) * 0.03);
  c.beginPath();
  c.moveTo(-8, 4);
  c.quadraticCurveTo(-12, -20, 4, -34);
  c.quadraticCurveTo(14, -18, 14, 2);
  c.closePath();
  c.fillStyle = coat;
  c.fill();
  c.lineWidth = inkW;
  c.strokeStyle = INK;
  c.stroke();
  // 内耳
  c.beginPath();
  c.moveTo(-3, -2);
  c.quadraticCurveTo(-4, -18, 3, -26);
  c.quadraticCurveTo(9, -16, 9, -2);
  c.closePath();
  c.fillStyle = '#e7b3a0';
  c.fill();
  c.restore();

  // 头部外形
  c.beginPath();
  c.moveTo(-20, -8);
  c.bezierCurveTo(-16, -30, 8, -38, 30, -30);
  c.bezierCurveTo(48, -26, 70, -16, 80, -4);
  c.bezierCurveTo(92, 8, 86, 24, 72, 28);
  c.bezierCurveTo(58, 32, 42, 28, 28, 28);
  c.bezierCurveTo(10, 32, -10, 24, -18, 8);
  c.closePath();
  c.fillStyle = coat;
  c.fill();
  // 裁剪内画口鼻与阴影
  c.save();
  c.clip();
  ell(c, 68, 8, 22, 19, 0.1);
  c.fillStyle = pal.muzzle;
  c.fill();
  ell(c, 10, 22, 40, 14, 0);
  c.fillStyle = 'rgba(59,47,42,0.1)';
  c.fill();
  // 白斑：流星 / 额星
  if (o.visual.markings.blaze) {
    c.beginPath();
    c.moveTo(8, -36);
    c.bezierCurveTo(26, -30, 50, -20, 72, -8);
    c.bezierCurveTo(76, -2, 76, 4, 72, 8);
    c.bezierCurveTo(54, 2, 30, -10, 2, -20);
    c.bezierCurveTo(-2, -26, 2, -34, 8, -36);
    c.closePath();
    c.fillStyle = '#fbf4e6';
    c.fill();
  } else if (o.visual.markings.star) {
    c.save();
    c.translate(14, -20);
    c.rotate(0.2);
    star(c, 0, 0, 12, 0.5);
    c.fillStyle = '#fbf4e6';
    c.fill();
    c.restore();
  }
  c.restore();

  // 头部描线
  c.beginPath();
  c.moveTo(-20, -8);
  c.bezierCurveTo(-16, -30, 8, -38, 30, -30);
  c.bezierCurveTo(48, -26, 70, -16, 80, -4);
  c.bezierCurveTo(92, 8, 86, 24, 72, 28);
  c.bezierCurveTo(58, 32, 42, 28, 28, 28);
  c.bezierCurveTo(10, 32, -10, 24, -18, 8);
  c.closePath();
  c.lineWidth = img;
  c.strokeStyle = INK;
  c.stroke();

  // 鼻孔
  ell(c, 74, 5, 3.6, 4.6, 0.3);
  c.fillStyle = 'rgba(59,47,42,0.78)';
  c.fill();
  // 嘴线
  c.beginPath();
  c.moveTo(70, 21);
  c.quadraticCurveTo(62, 24, 55, 22);
  c.lineWidth = 2.2;
  c.strokeStyle = 'rgba(59,47,42,0.65)';
  c.stroke();

  // 眼睛
  const blinkCycle = (t * 0.23 + (o.seed ?? 0) * 0.37) % 1;
  const blinking = blinkCycle > 0.965;
  c.save();
  c.translate(22, -12);
  if (happy > 0.45) {
    // 开心眯眯眼
    c.beginPath();
    c.moveTo(-6, 2);
    c.quadraticCurveTo(0, -7, 6, 2);
    c.lineWidth = 3;
    c.strokeStyle = INK;
    c.stroke();
  } else if (blinking) {
    c.beginPath();
    c.moveTo(-5, 0);
    c.lineTo(5, 0);
    c.lineWidth = 2.8;
    c.strokeStyle = INK;
    c.stroke();
  } else {
    ell(c, 0, 0, 5, 6.2, 0);
    c.fillStyle = '#2f2521';
    c.fill();
    ell(c, 1.6, -2, 1.8, 2.1, 0);
    c.fillStyle = '#fffaf0';
    c.fill();
  }
  // 睫毛
  c.beginPath();
  c.moveTo(-5, -5);
  c.lineTo(-8, -8);
  c.moveTo(-3, -6.5);
  c.lineTo(-4.5, -10);
  c.lineWidth = 2;
  c.strokeStyle = INK;
  c.stroke();
  c.restore();

  // 额发
  c.beginPath();
  c.moveTo(-10, -28);
  c.bezierCurveTo(0, -44 + sway * 0.4, 22, -40, 24, -26);
  c.bezierCurveTo(16, -32, 12, -24, 10, -16);
  c.bezierCurveTo(2, -24, -4, -22, -10, -28);
  c.closePath();
  c.fillStyle = pal.mane;
  c.fill();
  c.lineWidth = 2.4;
  c.strokeStyle = INK;
  c.stroke();
  c.restore();

  // 清洁度光泽星星
  if (o.visual.cleanliness >= 82) {
    c.fillStyle = `rgba(255,252,235,${0.6 + 0.35 * Math.sin(t * 2.6)})`;
    sparkle(c, 60, -176, 10 + Math.sin(t * 2.6) * 2);
    c.fill();
    sparkle(c, -70, -158, 7);
    c.fill();
  }
  void shade;
}

/** 把 SVG 资源或程序化马画到屏幕指定落点。 */
export function drawHorse(c: CanvasRenderingContext2D, o: DrawHorseOptions) {
  const pal = coatPalette(o.visual.coatKey);
  const facing = o.facing ?? 1;
  const hop = o.hop ?? 0;

  // 地面阴影（不随跳跃移动太多）
  c.save();
  c.globalAlpha = 0.22;
  ell(c, o.x, o.y + 4 * o.scale, 132 * o.scale * (1 - Math.min(0.25, hop / 160)), 19 * o.scale);
  c.fillStyle = '#3b2f2a';
  c.fill();
  c.restore();

  c.save();
  c.translate(o.x, o.y - hop * o.scale);
  c.scale(o.scale * facing, o.scale);

  if (o.image) {
    // 美术 SVG 立绘（480x360，朝左、底部约 8% 留白）：水平翻转让马朝右，蹄底贴地
    const iw = o.image.naturalWidth || o.image.width || 480;
    const ih = o.image.naturalHeight || o.image.height || 360;
    const targetH = (o.visual.isFoal ? 222 : 300) * (1 + Math.sin(o.t * 1.7) * 0.006);
    const targetW = targetH * (iw / ih || 1.333);
    // 立绘中马蹄位于 330/360 高度处，底部留白按比例下移使其贴地
    const hoofAnchor = 330 / 360;
    const yTop = -targetH * hoofAnchor;
    c.save();
    c.scale(-1, 1); // 素材朝左，翻转后朝右
    c.drawImage(o.image, -targetW / 2, yTop, targetW, targetH);
    c.restore();
    // 低洁净度时在身体上叠加泥点（不依赖 SVG 内部结构）
    const dirtCount = Math.round((1 - Math.min(100, Math.max(0, o.visual.cleanliness)) / 100) * DIRT_SPOTS.length);
    if (dirtCount > 0) {
      c.save();
      for (let i = 0; i < dirtCount; i++) {
        const [dx, dy, dr] = DIRT_SPOTS[i % DIRT_SPOTS.length];
        c.fillStyle = 'rgba(96,70,44,0.34)';
        ell(c, dx * 0.86, -150 + (dy + 112) * 0.72, dr * 0.92, dr * 0.66, i * 0.7);
        c.fill();
      }
      c.restore();
    }
    // 刷得亮亮的：鬃毛/背部闪光
    if (o.visual.cleanliness >= 82) {
      const tw = 0.65 + 0.35 * Math.sin(o.t * 2.6);
      c.fillStyle = `rgba(255,252,235,${tw})`;
      sparkle(c, -66, -214, 11);
      c.fill();
      sparkle(c, 58, -196, 7.5);
      c.fill();
      sparkle(c, -4, -236, 6);
      c.fill();
    }
  } else {
    drawProceduralHorse(c, o, pal);
  }

  c.restore();
}

/** 刷毛/点击命中检测：屏幕坐标是否落在马身有效区域。 */
export function hitHorse(
  x: number,
  y: number,
  scale: number,
  px: number,
  py: number,
  hasImage = false,
): boolean {
  const dx = (px - x) / scale;
  const dy = (py - y) / scale;
  // 身体大椭圆
  const body = (dx + 8) / 150;
  const bodyY = (dy + 112) / 86;
  if (body * body + bodyY * bodyY <= 1) return true;
  // 脖子 + 头
  const headX = dx - 140;
  const headY = dy + 220;
  if (headX * headX + headY * headY <= 58 * 58) return true;
  const neck = (dx - 86) / 82;
  const neckY = (dy + 196) / 92;
  if (neck * neck + neckY * neckY <= 1) return true;
  if (hasImage) {
    // SVG 立绘的包围盒（翻转后头部在 +x 侧，但对称拖刷即可）
    if (dx > -135 && dx < 135 && dy > -232 && dy < 14) return true;
  }
  return false;
}
