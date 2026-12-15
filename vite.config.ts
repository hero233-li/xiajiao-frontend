import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// 开发时把 /api 代理到真实后端，浏览器侧保持同源，无需后端开 CORS。
// 默认指向线上；要打本地后端就设 API_PROXY_TARGET=http://127.0.0.1:8080。
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const target = env.API_PROXY_TARGET || 'https://xiajiao.cloud';
  const dshTarget = env.DSH_PROXY_TARGET || 'https://xiajiao.cloud';
  // 线上经 Nginx 转发时路径要保留 /dsh；直连本机隧道里的 DSH 后端时才去掉前缀。
  const dshTargetIsLocal = /^https?:\/\/(?:127\.0\.0\.1|localhost|\[::1\])(?::\d+)?\/?$/.test(dshTarget);
  const dshOrigin = new URL(dshTarget).origin;
  return {
    plugins: [react(), tailwindcss()],
    server: {
      port: Number(env.PORT || 5173),
      strictPort: true,
      proxy: {
        '/api': { target, changeOrigin: true },
        // 实践演练的 AI 批改：本地开发也走线上同一条反代，不必在 Mac 上再起一套批改服务。
        '/lab-grade': { target, changeOrigin: true },
        // APK 专用 DSH 实例；必须在 /dsh 之前，避免被更短的前缀先匹配。
        '/dsh-apk': {
          target: dshTarget,
          changeOrigin: true,
          ws: true,
          configure: (proxy) => {
            proxy.on('proxyReq', (proxyReq) => proxyReq.setHeader('origin', dshOrigin));
            proxy.on('proxyReqWs', (proxyReq) => proxyReq.setHeader('origin', dshOrigin));
          },
          ...(dshTargetIsLocal
            ? { rewrite: (path: string) => path.replace(/^\/dsh-apk/, '') || '/' }
            : {}),
        },
        // DSH Web 与线上 Nginx 一样去掉 /dsh 前缀；保留 Host/Origin，DSH 才认得出同源会话。
        '/dsh': {
          target: dshTarget,
          changeOrigin: true,
          ws: true,
          // 浏览器地址是本地 Vite（127.0.0.1:5173），DSH 校验 Host/Origin 同源，
          // 转发时一起改成目标源，本地开发与线上 Nginx 的视角一致。
          configure: (proxy) => {
            proxy.on('proxyReq', (proxyReq) => proxyReq.setHeader('origin', dshOrigin));
            proxy.on('proxyReqWs', (proxyReq) => proxyReq.setHeader('origin', dshOrigin));
          },
          ...(dshTargetIsLocal
            ? { rewrite: (path: string) => path.replace(/^\/dsh/, '') || '/' }
            : {}),
        },
        '/exam-countdown-source': {
          target: 'https://ce.sjtu.edu.cn',
          changeOrigin: true,
          rewrite: () => '/',
        },
      },
    },
  };
});
