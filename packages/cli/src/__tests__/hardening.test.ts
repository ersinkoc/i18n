import { promises as fs, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { generateIndex } from '../commands/compile.js';
import { buildTranslations, extract, extractKeysFromSource } from '../commands/extract.js';
import { generateJavaScriptConfig, generateTypes } from '../commands/init.js';
import { validate } from '../commands/validate.js';
import { createCommander } from '../utils/commander.js';
import { glob, globToRegex } from '../utils/glob.js';
import { readVersion } from '../version.js';

// Regression tests for bugs found while hardening 0.2.0. Each test failed on 0.1.2.

const packageRoot = fileURLToPath(new URL('../..', import.meta.url));

let dir: string;
let cwd: string;

beforeEach(async () => {
  cwd = process.cwd();
  dir = await fs.mkdtemp(path.join(tmpdir(), 'oxog-i18n-cli-'));
  await fs.mkdir(path.join(dir, 'src/components'), { recursive: true });
  await fs.mkdir(path.join(dir, 'src/locales'), { recursive: true });
  await fs.writeFile(
    path.join(dir, 'src/App.tsx'),
    [
      "const lazy = () => import('./Other');",
      "const parts = 'a,b'.split(',');",
      "const n = parseInt('10'); const m = new Map(); m.get('cache-key');",
      'export const App = () => <p title={t(\'app.title\')}>{t("user.greeting", { name: \'x\' })}<T id="footer.copyright" /></p>;',
    ].join('\n')
  );
  await fs.writeFile(
    path.join(dir, 'src/components/Nav.ts'),
    "export const x = (i18n: any) => [i18n.t('nav.home'), i18n.t('__proto__.polluted')];"
  );
  await fs.writeFile(
    path.join(dir, 'src/locales/en.json'),
    JSON.stringify({ app: { title: 'My App' }, legacy: { kept: 'Keep me' } })
  );
  process.chdir(dir);
  vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
});

afterEach(async () => {
  vi.restoreAllMocks();
  process.chdir(cwd);
  await fs.rm(dir, { recursive: true, force: true });
});

describe('glob', () => {
  it('matches files directly below a **/ segment and ignores a leading ./', async () => {
    expect(globToRegex('src/**/*.{ts,tsx}').test('src/App.tsx')).toBe(true);
    expect(globToRegex('./src/**/*.json').test('src/locales/en.json')).toBe(true);
    expect(globToRegex('src\\**\\*.ts').test('src/a/b.ts')).toBe(true);
    const files = (await glob('src/**/*.{ts,tsx,js,jsx}')).map(file =>
      path.relative(dir, file).split(path.sep).join('/')
    );
    expect(files).toEqual(['src/App.tsx', 'src/components/Nav.ts']);
  });
});

describe('extract', () => {
  it('only extracts real translation calls', () => {
    const keys = extractKeysFromSource(readFileSync(path.join(dir, 'src/App.tsx'), 'utf-8'));
    expect(keys.sort()).toEqual(['app.title', 'footer.copyright', 'user.greeting']);
  });

  it('finds keys with the default pattern and keeps existing translations', async () => {
    await extract({
      pattern: 'src/**/*.{ts,tsx,js,jsx}',
      output: './src/locales',
      locales: 'en,tr',
    });
    const en = JSON.parse(await fs.readFile(path.join(dir, 'src/locales/en.json'), 'utf-8'));
    expect(en).toEqual({
      app: { title: 'My App' },
      footer: { copyright: '[footer.copyright]' },
      legacy: { kept: 'Keep me' },
      nav: { home: '[nav.home]' },
      user: { greeting: '[user.greeting]' },
    });
    const tr = JSON.parse(await fs.readFile(path.join(dir, 'src/locales/tr.json'), 'utf-8'));
    expect(tr.app.title).toBe('[app.title]');
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  it('prunes unused keys only when asked', async () => {
    await extract({
      pattern: 'src/**/*.{ts,tsx}',
      output: './src/locales',
      locales: 'en',
      prune: true,
    });
    const en = JSON.parse(await fs.readFile(path.join(dir, 'src/locales/en.json'), 'utf-8'));
    expect(en.legacy).toBeUndefined();
    expect(en.app.title).toBe('My App');
  });

  it('does not crash on conflicting keys and never writes to Object.prototype', () => {
    const { translations, skipped } = buildTranslations(
      ['user', 'user.name', '__proto__.polluted', 'constructor.prototype.x'],
      {}
    );
    expect(translations).toEqual({ user: '[user]' });
    expect(skipped.sort()).toEqual(['__proto__.polluted', 'constructor.prototype.x', 'user.name']);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  it('keeps existing plural groups', () => {
    const { translations } = buildTranslations(
      ['items'],
      { items: { one: 'One', other: 'Many' } },
      true
    );
    expect(translations).toEqual({ items: { one: 'One', other: 'Many' } });
  });
});

describe('validate', () => {
  it('finds the source locale with the default ./src/locales/**/*.json pattern', async () => {
    await fs.writeFile(
      path.join(dir, 'src/locales/tr.json'),
      JSON.stringify({ app: { title: 'Uygulamam' } })
    );
    const exit = vi.spyOn(process, 'exit').mockImplementation(((code?: number) => {
      throw new Error(`exit ${code}`);
    }) as never);
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await validate({ pattern: './src/locales/**/*.json', source: 'en' });
    expect(exit).not.toHaveBeenCalled();
  });
});

describe('compile', () => {
  it('generates valid index modules for region locales and the json format', () => {
    const mjs = generateIndex(['/x/en.json', '/x/pt-BR.json'], 'mjs');
    expect(mjs).toContain(`"pt-BR": locale1`);
    expect(mjs).not.toMatch(/import pt-BR/);
    const json = generateIndex(['/x/en.json', '/x/pt-BR.json'], 'json');
    expect(json).toContain(`"pt-BR": require("./pt-BR.json")`);
  });
});

describe('init', () => {
  it('imports locale files relative to the generated config file', () => {
    const config = {
      framework: 'react',
      localesPath: './src/locales',
      defaultLocale: 'tr',
      additionalLocales: ['pt-BR'],
    };
    const js = generateJavaScriptConfig(config);
    expect(js).toContain(`import locale0 from './locales/tr.json';`);
    expect(js).toContain(`import locale1 from './locales/pt-BR.json';`);
    expect(js).toContain(`"pt-BR": locale1,`);
    expect(generateTypes(config)).toContain(`from '../locales/tr.json'`);
  });
});

describe('commander', () => {
  it('shows command-specific help with its options', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    const program = createCommander().name('oxog-i18n');
    program
      .command('extract')
      .description('Extract keys')
      .option('-p, --pattern <pattern>', 'Glob pattern', 'src/**/*.ts');
    await program.parse(['node', 'cli', 'extract', '--help']);
    const output = log.mock.calls.map(call => call.join(' ')).join('\n');
    expect(output).toContain('--pattern <pattern>');
    expect(output).toContain('src/**/*.ts');
  });
});

describe('version', () => {
  it('reports the package.json version instead of 0.0.0', () => {
    const version = JSON.parse(
      readFileSync(path.join(packageRoot, 'package.json'), 'utf-8')
    ).version;
    expect(readVersion()).toBe(version);
    expect(readFileSync(path.join(packageRoot, 'src/cli.ts'), 'utf-8')).toContain(
      '.version(readVersion())'
    );
  });
});
