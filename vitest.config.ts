import { defineConfig } from 'vitest/config';

/**
 * Vitest 独立配置（与 vite.config.ts 的 test 段保持一致，避免覆盖 vite 构建配置）。
 * 背景：宿主机环境会注入 VITEST_MAX_FORKS / VITEST_MAX_THREADS=8；
 * 若未显式设置 minForks，Vitest 会按 CPU 核数推导 minForks(15) > maxForks(8) 并抛 RangeError，
 * 导致 `npm test` 在测试启动前就失败。这里显式约束 forks 池范围，保证任何机器都能稳定运行。
 */
export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    pool: 'forks',
    poolOptions: {
      forks: {
        minForks: 1,
        maxForks: 4,
      },
    },
  },
});
