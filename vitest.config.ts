import { defineConfig, mergeConfig } from 'vitest/config';
import viteConfig from './vite.config';

export default mergeConfig(
  viteConfig,
  defineConfig({
    test: {
      globals: true,
      environment: 'jsdom',
      include: ['src/**/*.test.{ts,tsx}'],
      setupFiles: ['src/test/setup.ts'],
      env: { TZ: 'Asia/Tehran' },
      coverage: { provider: 'v8', include: ['src/domain/**'], exclude: ['src/domain/**/*.test.ts'] },
    },
  }),
);
