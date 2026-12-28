import { defineConfig } from '@playwright/test';

/** 소프트웨어 렌더러에서도 돌도록 낮은 품질과 빠른 연출로 검사한다. */
export default defineConfig({
  testDir: 'e2e',
  timeout: 240_000,
  fullyParallel: true,
  workers: 3,
  reporter: 'list',
  // GitHub Actions에는 GPU가 없어 화면 하나 뜨는 데도 오래 걸린다
  expect: { timeout: 20_000 },
  use: {
    baseURL: 'http://localhost:4173',
    launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] },
  },
  webServer: { command: 'npx vite preview --port 4173 --strictPort --bypass-lock', url: 'http://localhost:4173', reuseExistingServer: true },
});
