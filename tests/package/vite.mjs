// Smoke test for the installed @oxog/i18n-vite archive: a real Vite build using the
// default export and the virtual locale modules.
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import i18n, { i18nPlugin } from '@oxog/i18n-vite';
import { build } from 'vite';

assert.equal(i18n, i18nPlugin);
const root = mkdtempSync(join(tmpdir(), 'oxog-vite-smoke-'));
try {
  mkdirSync(join(root, 'src/locales'), { recursive: true });
  writeFileSync(join(root, 'src/locales/en.json'), JSON.stringify({ greeting: 'Hello {{name}}' }));
  writeFileSync(join(root, 'src/locales/de.json'), JSON.stringify({ greeting: 'Hallo {{name}}' }));
  writeFileSync(
    join(root, 'src/main.js'),
    "import en from 'virtual:i18n/locales/en';\nimport { locales } from 'virtual:i18n/config';\nimport { loadLocale } from 'virtual:i18n/utils';\nexport { en, locales, loadLocale };\n"
  );
  const result = await build({
    root,
    configFile: false,
    logLevel: 'silent',
    plugins: [i18n()],
    build: {
      write: false,
      lib: { entry: join(root, 'src/main.js'), formats: ['es'], fileName: 'main' },
    },
  });
  const code = [result]
    .flat()
    .flatMap(r => r.output)
    .map(chunk => chunk.code ?? '')
    .join('\n');
  assert.match(code, /Hello \{\{name\}\}/);
  assert.match(code, /Hallo \{\{name\}\}/);
  // Type generation runs relative to the Vite root.
  const types = readFileSync(join(root, 'src/types/i18n.d.ts'), 'utf8');
  assert.match(types, /export interface TranslationSchema/);
} finally {
  rmSync(root, { recursive: true, force: true });
}
console.log('vite ESM smoke ok');
