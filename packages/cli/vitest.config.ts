import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json-summary', 'html'],
      // The bin entry (src/cli.ts) is exercised through the packed package in scripts/check-package.mjs.
      exclude: ['src/__tests__/**', '**/*.d.ts'],
      thresholds: { lines: 84, functions: 89, branches: 71, statements: 84 },
    },
  },
});
