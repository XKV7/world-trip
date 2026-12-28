import { defineConfig } from '@playwright/test';
import base from './playwright.config';

/** 온라인 검사. Auth·Database Emulator가 떠 있어야 한다 (npm run e2e:online) */
export default defineConfig({
  ...base,
  testDir: 'e2e-online',
  workers: 2,
  use: { ...base.use, baseURL: 'http://localhost:4174' },
  webServer: { command: 'npx vite preview --outDir dist-emulator --port 4174 --strictPort --bypass-lock', url: 'http://localhost:4174', reuseExistingServer: true },
});
