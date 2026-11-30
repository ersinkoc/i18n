import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    // Test against the core sources so the React tests do not depend on a prior build.
    alias: { '@oxog/i18n': fileURLToPath(new URL('../core/src/index.ts', import.meta.url)) },
  },
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: ['./src/__tests__/setup.ts'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json-summary', 'html'],
      include: ['src/**/*.{ts,tsx}'],
      exclude: ['src/__tests__/**', '**/*.d.ts'],
      thresholds: { lines: 92, functions: 92, branches: 76, statements: 92 },
    },
  },
});
