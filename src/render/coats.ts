/**
 * 毛色 / 白斑的统一配色与解析（Canvas 占位马与 UI 色块共用）。
 * 支持英文 key 与常见中文毛色名，未知值有稳定兜底。
 */

export interface CoatPalette {
  key: string;
  name: string;
  body: string;
  shade: string;
  highlight: string;
  mane: string;
  muzzle: string;
  hoof: string;
}

export const COAT_PALETTES: Record<string, CoatPalette> = {
  chestnut: {
    key: 'chestnut',
    name: '栗色',
    body: '#b8693f',
    shade: '#9a5330',
    highlight: '#d08a62',
    mane: '#7a4026',
    muzzle: '#d9a488',
    hoof: '#4a3830',
  },
  bay: {
    key: 'bay',
    name: '骝色',
    body: '#9a5a32',
    shade: '#7c4526',
    highlight: '#b97a52',
    mane: '#3b2a22',
    muzzle: '#c99778',
    hoof: '#4a3a32',
  },
  black: {
    key: 'black',
    name: '墨黑',
    body: '#3a3431',
    shade: '#2a2523',
    highlight: '#5a514c',
    mane: '#1f1b19',
    muzzle: '#6b5b52',
    hoof: '#3a332e',
  },
  smoky_black: {
    key: 'smoky_black',
    name: '烟黑',
    body: '#5a4a42',
    shade: '#43352f',
    highlight: '#7a665b',
    mane: '#2e2521',
    muzzle: '#8b7466',
    hoof: '#3f352f',
  },
  cremello: {
    key: 'cremello',
    name: '奶油白',
    body: '#f1e3c8',
    shade: '#dcc9a8',
    highlight: '#fff8ec',
    mane: '#fbf3e2',
    muzzle: '#e8cdb8',
    hoof: '#c9b08e',
  },
  perlino: {
    key: 'perlino',
    name: '珍珠白',
    body: '#f3e6d2',
    shade: '#dfceb2',
    highlight: '#fff5e4',
    mane: '#ead6ae',
    muzzle: '#e5c9b7',
    hoof: '#c2a98c',
  },
  grey: {
    key: 'grey',
    name: '灰色',
    body: '#c7c2ba',
    shade: '#a39d95',
    highlight: '#e2ded8',
    mane: '#8c8780',
    muzzle: '#b5aea6',
    hoof: '#4a403a',
  },
  palomino: {
    key: 'palomino',
    name: '淡金',
    body: '#e0b26b',
    shade: '#c89550',
    highlight: '#f2ce95',
    mane: '#f3dca8',
    muzzle: '#f0d2b4',
    hoof: '#8a6a44',
  },
  buckskin: {
    key: 'buckskin',
    name: '鹿皮金',
    body: '#c99a58',
    shade: '#a87f45',
    highlight: '#e2bc84',
    mane: '#3b2a22',
    muzzle: '#e0c3a4',
    hoof: '#5a4636',
  },
  roan: {
    key: 'roan',
    name: '青沙',
    body: '#bb8f7b',
    shade: '#9a7060',
    highlight: '#d9b3a0',
    mane: '#6e4a38',
    muzzle: '#d6ad97',
    hoof: '#4a3830',
  },
  dun: {
    key: 'dun',
    name: '沙褐',
    body: '#c9a778',
    shade: '#a9885a',
    highlight: '#e0c298',
    mane: '#5e4632',
    muzzle: '#d9bf9a',
    hoof: '#4a3830',
  },
  cream: {
    key: 'cream',
    name: '奶油',
    body: '#eed9ae',
    shade: '#d2b98a',
    highlight: '#f9ecd0',
    mane: '#c9a97a',
    muzzle: '#f3e2c2',
    hoof: '#8a6a44',
  },
  white: {
    key: 'white',
    name: '月白',
    body: '#efe8dc',
    shade: '#d2c8b8',
    highlight: '#fbf7ef',
    mane: '#d6ccba',
    muzzle: '#f3ded6',
    hoof: '#7a6a5a',
  },
  pinto: {
    key: 'pinto',
    name: '花斑',
    body: '#c98756',
    shade: '#a66a40',
    highlight: '#e3aa80',
    mane: '#6e4a32',
    muzzle: '#e6c1a4',
    hoof: '#4a3830',
  },
  appaloosa: {
    key: 'appaloosa',
    name: '斑点',
    body: '#d8be9e',
    shade: '#b99c7a',
    highlight: '#ecd8be',
    mane: '#6e523c',
    muzzle: '#e8d2b6',
    hoof: '#4a3830',
  },
};

const COAT_ALIASES: Array<[RegExp, string]> = [
  [/smoky[_ ]?black|烟黑/, 'smoky_black'],
  [/cremello|奶油白/, 'cremello'],
  [/perlino|珍珠白/, 'perlino'],
  [/chestnut|栗/, 'chestnut'],
  [/palomino|淡金|帕洛|金黄/, 'palomino'],
  [/buckskin|鹿皮|鹿褐/, 'buckskin'],
  [/bay|枣|骝/, 'bay'],
  [/black|黑/, 'black'],
  [/grey|gray|灰|青灰/, 'grey'],
  [/roan|青沙|沙色/, 'roan'],
  [/dun|沙褐/, 'dun'],
  [/cream|奶油|米白/, 'cremello'],
  [/pinto|paint|花斑/, 'pinto'],
  [/appaloosa|斑点/, 'appaloosa'],
  [/white|白/, 'white'],
];

export const COAT_KEYS = Object.keys(COAT_PALETTES);

/** 把 sim 中的毛色值规范为调色板 key。 */
export function normalizeCoat(raw: unknown): string {
  if (raw && typeof raw === 'object') {
    const rec = raw as Record<string, unknown>;
    const inner = rec.key ?? rec.id ?? rec.name ?? rec.coat;
    if (typeof inner === 'string') return normalizeCoat(inner);
  }
  const s = String(raw ?? '').trim().toLowerCase();
  if (!s) return 'chestnut';
  if (COAT_PALETTES[s]) return s;
  for (const [re, key] of COAT_ALIASES) {
    if (re.test(s)) return key;
  }
  // 稳定哈希兜底到暖色毛
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return COAT_KEYS[h % 3]; // chestnut / bay / black 中最稳的暖色
}

export function coatPalette(raw: unknown): CoatPalette {
  return COAT_PALETTES[normalizeCoat(raw)] ?? COAT_PALETTES.chestnut;
}

export function coatDisplayName(raw: unknown): string {
  return coatPalette(raw).name;
}

export interface MarkingSet {
  star: boolean;
  blaze: boolean;
  socks: boolean;
  stockings: boolean;
  spots: boolean;
}

/** 把 sim 的白斑值（字符串 / 数组 / 对象）解析成可绘制的白斑集合。 */
export function parseMarkings(raw: unknown): MarkingSet {
  const set: MarkingSet = { star: false, blaze: false, socks: false, stockings: false, spots: false };
  const push = (v: unknown) => {
    if (v == null) return;
    if (Array.isArray(v)) {
      v.forEach(push);
      return;
    }
    if (typeof v === 'object') {
      const rec = v as Record<string, unknown>;
      // 形如 { star: true, blaze: 0.5 } 或 { type: 'star' }
      let handled = false;
      for (const k of Object.keys(rec)) {
        const val = rec[k];
        if (k === 'type' || k === 'name' || k === 'id') {
          push(val);
          handled = true;
        } else if (val) {
          push(k);
          handled = true;
        }
      }
      if (!handled) push(rec.value ?? rec.label);
      return;
    }
    const s = String(v).trim().toLowerCase();
    if (!s || s === 'none' || s === '无' || s === 'null' || s === 'undefined') return;
    if (/star|星/.test(s)) set.star = true;
    if (/blaze|strip|snipe|流星|白鼻|鼻梁|条纹/.test(s)) set.blaze = true;
    if (/stocking|长袜/.test(s)) {
      set.stockings = true;
      set.socks = true;
    }
    if (/sock|白袜|短袜|蹄白/.test(s)) set.socks = true;
    if (/spot|flea|blanket|斑点|雪花|白斑/.test(s)) set.spots = true;
  };
  push(raw);
  return set;
}

export function markingsDisplayName(raw: unknown): string {
  const m = parseMarkings(raw);
  const labels: string[] = [];
  if (m.blaze) labels.push('流星');
  else if (m.star) labels.push('额星');
  if (m.stockings) labels.push('长白袜');
  else if (m.socks) labels.push('白袜');
  if (m.spots) labels.push('雪花斑');
  return labels.length ? labels.join('·') : '无白斑';
}
