import { defineConfig } from 'tsup';

export default defineConfig({
  entry: ['src/index.ts'],
  format: ['cjs', 'esm'],
  dts: true,
  splitting: false,
  sourcemap: true,
  clean: true,
  treeshake: false,
  minify: true,
  target: 'es2022',
  external: ['react', 'react/jsx-runtime', '@oxog/i18n'],
  // The bindings use context and hooks, so React Server Component frameworks (Next.js
  // App Router) must treat the module as a client module.
  banner: { js: "'use client';" },
});
