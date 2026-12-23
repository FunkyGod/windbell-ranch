/**
 * 风铃马场 Windbell Ranch — 启动入口
 */
import { App } from './ui/app.ts';

function showFatal(message: string) {
  const text = document.getElementById('loading-text');
  const loading = document.getElementById('loading-screen');
  if (loading) loading.style.display = 'flex';
  if (text) text.textContent = message;
}

function start() {
  const canvas = document.getElementById('scene');
  if (!(canvas instanceof HTMLCanvasElement)) {
    showFatal('页面初始化失败：找不到主画布。');
    return;
  }
  try {
    const app = new App(canvas);
    app.boot().catch((err) => {
      console.error('[windbell] 启动失败', err);
      showFatal('马场启动时遇到了一点问题，请刷新页面重试。');
    });
    // 方便调试与自动化测试访问
    (window as unknown as { __windbell?: App }).__windbell = app;
  } catch (err) {
    console.error('[windbell] 初始化失败', err);
    showFatal('马场初始化失败，请刷新页面重试。');
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', start);
} else {
  start();
}
