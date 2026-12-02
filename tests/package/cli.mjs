// Smoke test for the installed oxog-i18n binary: extract keys from a fixture project.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const bin = resolve(
  'node_modules/.bin',
  process.platform === 'win32' ? 'oxog-i18n.cmd' : 'oxog-i18n'
);
const project = mkdtempSync(join(tmpdir(), 'oxog-cli-smoke-'));
try {
  mkdirSync(join(project, 'src/components'), { recursive: true });
  mkdirSync(join(project, 'src/locales'), { recursive: true });
  writeFileSync(
    join(project, 'src/App.tsx'),
    "const a = 'x,y'.split(',');\nexport const App = () => <h1>{t('app.title')}<T id=\"footer.text\" /></h1>;\n"
  );
  writeFileSync(
    join(project, 'src/components/Nav.ts'),
    "export const n = (i18n) => i18n.t('nav.home');\n"
  );
  writeFileSync(
    join(project, 'src/locales/en.json'),
    JSON.stringify({ app: { title: 'My App' }, legacy: 'kept' })
  );
  execFileSync(bin, ['extract', '--locales', 'en,de'], {
    cwd: project,
    stdio: 'pipe',
    shell: process.platform === 'win32',
  });
  const en = JSON.parse(readFileSync(join(project, 'src/locales/en.json'), 'utf8'));
  assert.deepEqual(en, {
    app: { title: 'My App' },
    legacy: 'kept',
    footer: { text: '[footer.text]' },
    nav: { home: '[nav.home]' },
  });
  const de = JSON.parse(readFileSync(join(project, 'src/locales/de.json'), 'utf8'));
  assert.equal(de.app.title, '[app.title]');
  // `legacy` exists only in en.json, so validate must fail (exit 1) and name it.
  assert.throws(
    () =>
      execFileSync(bin, ['validate'], {
        cwd: project,
        stdio: 'pipe',
        encoding: 'utf8',
        shell: process.platform === 'win32',
      }),
    error => error.status === 1 && String(error.stdout).includes('legacy')
  );
} finally {
  rmSync(project, { recursive: true, force: true });
}
console.log('cli smoke ok');
