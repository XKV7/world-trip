import { defineConfig } from '@playwright/test';

/** 소프트웨어 렌더러에서도 돌도록 낮은 품질과 빠른 연출로 검사한다. */
export default defineConfig({
  testDir: 'e2e',
  timeout: 240_000,
  fullyParallel: true,
  workers: 3,
  reporter: 'list',
  // GPU 없는 컴퓨터에서는 화면이 늦게 뜰 수 있다
  expect: { timeout: 20_000 },
  use: {
    baseURL: 'http://localhost:4173',
    // --use-angle=swiftshader를 넣지 않는다. GitHub Actions에서 새로고침할 때마다 16~20초 멈춘다 (측정함).
    // 넣지 않아도 GPU가 없으면 알아서 소프트웨어로 그린다
  },
  webServer: { command: 'npx vite preview --port 4173 --strictPort --bypass-lock', url: 'http://localhost:4173', reuseExistingServer: true },
});
