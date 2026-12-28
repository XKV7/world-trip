import { defineConfig } from '@playwright/test';
import base from './playwright.config';

/** 온라인 검사. Auth·Database Emulator가 떠 있어야 한다 (npm run e2e:online) */
export default defineConfig({
  ...base,
  testDir: 'e2e-online',
  workers: 2,
  // 두 검사에서 브라우저 창이 여섯 개까지 함께 뜬다
  use: { ...base.use, baseURL: 'http://localhost:4174' },
  webServer: { command: 'npx vite preview --outDir dist-emulator --port 4174 --strictPort --bypass-lock', url: 'http://localhost:4174', reuseExistingServer: true },
});
