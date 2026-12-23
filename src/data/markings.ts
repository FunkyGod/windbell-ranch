import type { MarkingDef, MarkingId } from '../sim/types';

export const MARKINGS: Record<MarkingId, MarkingDef> = {
  star: {
    id: 'star',
    name: '星斑',
    description: '额头上一小块星形白斑。',
    placement: 'face',
  },
  blaze: {
    id: 'blaze',
    name: '流星',
    description: '从额头一直延伸到鼻梁的白色条纹。',
    placement: 'face',
  },
  socks: {
    id: 'socks',
    name: '白袜',
    description: '四肢下半截像穿了白袜子。',
    placement: 'legs',
  },
  stockings: {
    id: 'stockings',
    name: '长白袜',
    description: '四肢一直到膝盖都是白色的，非常神气。',
    placement: 'legs',
  },
};

export const MARKING_LIST: MarkingDef[] = [
  MARKINGS.star,
  MARKINGS.blaze,
  MARKINGS.socks,
  MARKINGS.stockings,
];

export const MARKING_IDS: MarkingId[] = MARKING_LIST.map((m) => m.id);
