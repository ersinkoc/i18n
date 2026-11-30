import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json-summary', 'html'],
      include: ['src/**/*.ts'],
      exclude: ['src/__tests__/**', '**/*.d.ts'],
      thresholds: { lines: 74, functions: 82, branches: 64, statements: 74 },
    },
  },
});
