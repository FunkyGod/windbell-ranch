/**
 * 美术资源加载器：按候选路径探测 SVG，全部失败时返回 null，
 * 由 Canvas 内置矢量占位兜底（绝不白屏）。
 */
import { COAT_KEYS } from './coats';

export type TimeKey = 'day' | 'dawn' | 'dusk' | 'night';

export interface BgImages {
  day: HTMLImageElement | null;
  dawn: HTMLImageElement | null;
  dusk: HTMLImageElement | null;
  night: HTMLImageElement | null;
}

/** 资源路径候选表（对齐 public/assets/art 实际交付文件）。 */
const BG_CANDIDATES: Record<TimeKey | 'shared', string[]> = {
  shared: ['./assets/art/bg/stable_yard.svg'],
  day: ['./assets/art/bg/stable_yard.svg'],
  // 时段专属场景图尚未交付时留空，避免 404；由程序化暖/冷色叠加表现晨昏与夜晚
  dawn: [],
  dusk: [],
  night: [],
};

/** 毛色 → 素材文件名（无专属素材的毛色返回 null，使用内置矢量占位）。 */
const HORSE_ASSET_KEYS: Record<string, string | null> = {
  chestnut: 'chestnut',
  bay: 'bay',
  black: 'black',
  palomino: 'palomino',
  buckskin: 'buckskin',
  cremello: 'cremello',
  perlino: 'perlino',
  smoky_black: 'smoky_black',
  grey: 'grey',
  pinto: 'pinto',
};

/** 毛色 → 幼驹立绘文件名（其余毛色用成年立绘缩小兜底，避免 404） */
const FOAL_ASSET_KEYS: Record<string, string> = {
  chestnut: 'chestnut',
  bay: 'bay',
  palomino: 'palomino',
  buckskin: 'buckskin',
  cremello: 'cream',
  perlino: 'cream',
  smoky_black: 'smoky_black',
  grey: 'grey',
  pinto: 'pinto',
};

/** 场景背景 key，对应 public/assets/art/bg/*.svg */
export type SceneBgKey = 'stable_yard' | 'pasture' | 'forest_trail' | 'beach_trail' | 'competition_jump';

function horseUrl(assetKey: string): string {
  return `./assets/art/horse/horse_${assetKey}.svg`;
}
function foalUrl(assetKey: string): string {
  return `./assets/art/horse/foal_${assetKey}.svg`;
}

function loadImage(url: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    let settled = false;
    const img = new Image();
    const done = (ok: boolean) => {
      if (settled) return;
      settled = true;
      resolve(ok ? img : null);
    };
    img.decoding = 'async';
    img.onload = () => done(true);
    img.onerror = () => done(false);
    img.src = url;
    // 兜底超时，避免异常网络挂起加载
    window.setTimeout(() => done(false), 4000);
  });
}

async function probeFirst(urls: string[]): Promise<HTMLImageElement | null> {
  for (const url of urls) {
    const img = await loadImage(url);
    if (img) return img;
  }
  return null;
}

export class AssetStore {
  bg: BgImages = { day: null, dawn: null, dusk: null, night: null };
  bgShared: HTMLImageElement | null = null;
  scenes = new Map<SceneBgKey, HTMLImageElement>();
  horses = new Map<string, HTMLImageElement>();
  foals = new Map<string, HTMLImageElement>();
  /** 已成功加载的资源数，用于调试 */
  loaded = 0;

  private requestedAdult = new Set<string>();
  private requestedFoal = new Set<string>();
  private foalFailures = new Set<string>();

  getHorse(coatKey: string, isFoal: boolean): HTMLImageElement | null {
    if (isFoal) {
      const f = this.foals.get(coatKey);
      if (f) return f;
      // 幼驹缺少专属立绘时退回成年立绘（由绘制层缩小）
      return this.horses.get(coatKey) ?? null;
    }
    return this.horses.get(coatKey) ?? null;
  }

  hasDedicatedFoal(coatKey: string): boolean {
    return this.foals.has(coatKey);
  }

  getScene(key: SceneBgKey): HTMLImageElement | null {
    return this.scenes.get(key) ?? null;
  }

  /** 按需要懒加载某毛色的马匹 SVG（只探测一次）。 */
  async ensureHorse(coatKey: string, isFoal: boolean): Promise<void> {
    const assetKey = HORSE_ASSET_KEYS[coatKey];
    if (assetKey === undefined) return;
    if (isFoal) {
      if (this.foals.has(coatKey) || this.foalFailures.has(coatKey)) return;
      if (this.requestedFoal.has(coatKey)) return;
      this.requestedFoal.add(coatKey);
      const foalAssetKey = FOAL_ASSET_KEYS[coatKey];
      if (foalAssetKey) {
        const img = await probeFirst([foalUrl(foalAssetKey)]);
        if (img) {
          this.foals.set(coatKey, img);
          this.loaded++;
          return;
        }
      }
      this.foalFailures.add(coatKey);
      // 没幼驹素材就保证成年立绘已加载
      await this.ensureHorse(coatKey, false);
      return;
    }
    if (this.horses.has(coatKey) || !assetKey) return;
    if (this.requestedAdult.has(coatKey)) return;
    this.requestedAdult.add(coatKey);
    const img = await probeFirst([horseUrl(assetKey)]);
    if (img) {
      this.horses.set(coatKey, img);
      this.loaded++;
    } else if (assetKey !== coatKey) {
      // 共享素材（如 cream）失败时不再重复探测
      this.requestedAdult.add(assetKey);
    }
  }

  async preload(coatKeys: string[], onProgress?: (pct: number, label: string) => void): Promise<void> {
    const unique = Array.from(new Set(coatKeys));
    const steps = 5 + unique.length * 2;
    let done = 0;
    const tick = (label: string) => {
      done++;
      onProgress?.(Math.min(1, 0.04 + (done / steps) * 0.96), label);
    };

    onProgress?.(0.04, '正在铺开牧场的晨雾…');
    const sceneKeys: SceneBgKey[] = ['stable_yard', 'pasture', 'forest_trail', 'beach_trail', 'competition_jump'];
    await Promise.all(
      sceneKeys.map(async (key) => {
        const img = await probeFirst([`./assets/art/bg/${key}.svg`]);
        if (img) {
          this.scenes.set(key, img);
          this.loaded++;
        }
      }),
    );
    await Promise.all([
      (async () => {
        this.bg.day = await probeFirst(BG_CANDIDATES.day);
        if (this.bg.day) this.loaded++;
        tick('正在画下今日的天空…');
      })(),
      (async () => {
        this.bg.dawn = await probeFirst(BG_CANDIDATES.dawn);
        if (this.bg.dawn && this.bg.dawn !== this.bg.day) this.loaded++;
        tick('正在点亮晨光…');
      })(),
      (async () => {
        this.bg.dusk = await probeFirst(BG_CANDIDATES.dusk);
        if (this.bg.dusk && this.bg.dusk !== this.bg.day) this.loaded++;
        tick('正在描摹晚霞…');
      })(),
      (async () => {
        this.bg.night = await probeFirst(BG_CANDIDATES.night);
        if (this.bg.night && this.bg.night !== this.bg.day) this.loaded++;
        tick('正在挂上夜星…');
      })(),
    ]);
    if (!this.bg.day && !this.bg.dawn && !this.bg.dusk && !this.bg.night) {
      this.bgShared = this.getScene('stable_yard') ?? (await probeFirst(BG_CANDIDATES.shared));
      if (this.bgShared && this.scenes.has('stable_yard')) this.loaded++;
    }
    tick('正在搭起马厩…');

    await Promise.all(
      unique.map(async (key) => {
        await this.ensureHorse(key, false);
        tick('正在给马儿梳毛…');
        await this.ensureHorse(key, true);
        tick('正在唤醒小马驹…');
      }),
    );
    onProgress?.(1, '马场准备就绪');
  }
}

export const assets = new AssetStore();

export function preloadCoats(): string[] {
  return Array.from(new Set([...COAT_KEYS]));
}
