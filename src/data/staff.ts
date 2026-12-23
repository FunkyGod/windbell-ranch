import type { StaffDef } from '../sim/types';

/**
 * 员工（每名最多雇佣一次；工资计入每日维护成本）
 * 对齐 DESIGN_SYSTEMS §6.4。
 */
export const STAFF_DEFS: Record<string, StaffDef> = {
  stablehand: {
    id: 'stablehand',
    name: '阿禾',
    role: 'stablehand',
    roleName: '马工',
    description: '手脚勤快的邻家姑娘，每天天不亮就把马厩收拾得干干净净。',
    hireFee: 100,
    wagePerDay: 18,
    effects: ['每天自动刷毛 +14、清蹄 +12、心情 +5、健康 +2', '降低蹄脓肿与脏垫料引发的鞍伤风险（×0.7）'],
  },
  trainer: {
    id: 'trainer',
    name: '青岚',
    role: 'trainer',
    roleName: '教练',
    description: '经验丰富的骑手，懂得因材施教，也懂得什么时候该让马儿休息。',
    hireFee: 180,
    wagePerDay: 30,
    effects: ['训练增益 ×1.20', '每日可多训练 1 次', '训练伤病风险 ×0.8', '比赛成绩 +2'],
  },
  vet: {
    id: 'vet',
    name: '白露',
    role: 'vet',
    roleName: '兽医',
    description: '温柔细心的乡村兽医，随身带着药箱，随叫随到。',
    hireFee: 220,
    wagePerDay: 38,
    effects: ['治疗费 ×0.6', '每日 45% 概率自动治好一匹马的伤病', '所有马匹每日健康 +1', '比赛擦伤风险 ×0.7'],
  },
};

export const STAFF_LIST: StaffDef[] = [STAFF_DEFS.stablehand, STAFF_DEFS.trainer, STAFF_DEFS.vet];
