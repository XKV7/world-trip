import { defineConfig } from 'vitest/config';

/** 보안 규칙 테스트. Database Emulator가 떠 있어야 한다 (npm run test:rules) */
export default defineConfig({ test: { include: ['tests-rules/**/*.test.ts'], environment: 'node', fileParallelism: false, testTimeout: 15000 } });
