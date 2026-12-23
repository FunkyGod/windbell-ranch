import { defineConfig } from 'vitest/config';

export default defineConfig({
  // 相对资源路径：构建产物放到任意子路径（如 B 站 Toy /toy/<slug>/）都能正常加载
  base: './',
  server: { port: 5173, strictPort: false },
  build: { target: ['es2017', 'chrome61'], outDir: 'dist' },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    poolOptions: { forks: { minForks: 1 } },
  },
});
