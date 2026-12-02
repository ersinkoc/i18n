import { promises as fs } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const answers = vi.hoisted(() => ({
  select: 'react',
  confirm: true,
  text: [] as string[],
  list: [] as string[],
}));

vi.mock('../utils/prompts.js', () => ({
  createPrompts: () => ({
    select: async () => answers.select,
    confirm: async () => answers.confirm,
    text: async (options: { initial?: string }) =>
      answers.text.shift() ?? String(options.initial ?? ''),
    list: async () => answers.list,
    close: () => {},
  }),
}));

const { compile } = await import('../commands/compile.js');
const { init } = await import('../commands/init.js');
const { stats } = await import('../commands/stats.js');
const { sync } = await import('../commands/sync.js');
const { validate } = await import('../commands/validate.js');
const { globMultiple } = await import('../utils/glob.js');

let dir: string;
let cwd: string;
let logs: string[];

beforeEach(async () => {
  cwd = process.cwd();
  dir = await fs.mkdtemp(path.join(tmpdir(), 'oxog-i18n-cmd-'));
  await fs.mkdir(path.join(dir, 'src/locales'), { recursive: true });
  await fs.writeFile(
    path.join(dir, 'src/locales/en.json'),
    JSON.stringify({ app: { title: 'My App', empty: '' }, bye: 'Bye' })
  );
  await fs.writeFile(
    path.join(dir, 'src/locales/pt-BR.json'),
    JSON.stringify({ app: { title: 'Meu App' }, extra: 'x' })
  );
  process.chdir(dir);
  logs = [];
  vi.spyOn(console, 'log').mockImplementation((...args: unknown[]) => {
    logs.push(args.join(' '));
  });
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
  vi.spyOn(process, 'exit').mockImplementation(((code?: number) => {
    throw new Error(`process.exit(${code})`);
  }) as never);
  answers.select = 'react';
  answers.confirm = true;
  answers.text = [];
  answers.list = [];
});

afterEach(async () => {
  vi.restoreAllMocks();
  process.chdir(cwd);
  await fs.rm(dir, { recursive: true, force: true });
});

describe('compile', () => {
  it('writes loadable mjs, js and json outputs with an index', async () => {
    await compile({ input: './src/locales', output: './dist/mjs', format: 'mjs' });
    const mjs = await import(pathToFileURL(path.join(dir, 'dist/mjs/index.mjs')).href);
    expect(mjs.default['pt-BR']).toEqual({ app: { title: 'Meu App' }, extra: 'x' });
    // Empty strings are dropped from the compiled catalog.
    expect(mjs.default.en).toEqual({ app: { title: 'My App' }, bye: 'Bye' });

    await fs.writeFile(path.join(dir, 'package.json'), '{"type":"commonjs"}');
    const require = createRequire(path.join(dir, 'index.js'));
    await compile({ input: './src/locales', output: './dist/js', format: 'js' });
    expect(require('./dist/js/index.js').en.bye).toBe('Bye');
    await compile({ input: './src/locales', output: './dist/json', format: 'json' });
    expect(require('./dist/json/index.js')['pt-BR'].extra).toBe('x');
    expect(logs.join('\n')).toContain('Files compiled: 2');
  });

  it('fails with a parse error on invalid JSON', async () => {
    await fs.writeFile(path.join(dir, 'src/locales/en.json'), '{ nope');
    await expect(
      compile({ input: './src/locales', output: './dist', format: 'json' })
    ).rejects.toThrow('process.exit(1)');
  });
});

describe('validate', () => {
  it('reports missing and extra keys', async () => {
    await validate({ pattern: './src/locales/*.json', source: 'en' });
    expect(process.exitCode).toBe(1);
    process.exitCode = undefined;
    const output = logs.join('\n');
    expect(output).toContain('pt-BR');
    expect(output).toContain('app.empty');
    expect(output).toContain('bye');
    expect(output).toContain('extra');
  });

  it('fails when the source locale is missing', async () => {
    await expect(validate({ pattern: './src/locales/*.json', source: 'de' })).rejects.toThrow(
      'process.exit(1)'
    );
  });
});

describe('stats', () => {
  it('prints table and json statistics', async () => {
    await stats({ path: './src/locales', format: 'table' });
    expect(logs.join('\n')).toContain('pt-BR');
    logs.length = 0;
    await stats({ path: './src/locales', format: 'json' });
    const json = JSON.parse(
      logs.find(line => line.trim().startsWith('[') || line.trim().startsWith('{')) ?? 'null'
    );
    expect(json).toBeTruthy();
  });

  it('fails without translation files', async () => {
    await expect(stats({ path: './missing', format: 'table' })).rejects.toThrow('process.exit(1)');
  });
});

describe('sync', () => {
  it('adds missing keys to target locales after confirmation', async () => {
    await sync({ source: 'en', path: './src/locales' });
    const ptBR = JSON.parse(await fs.readFile(path.join(dir, 'src/locales/pt-BR.json'), 'utf-8'));
    expect(ptBR).toEqual({ app: { title: 'Meu App', empty: '' }, bye: 'Bye', extra: 'x' });
  });

  it('leaves files untouched when the change is declined', async () => {
    answers.confirm = false;
    await sync({ source: 'en', target: 'pt-BR', path: './src/locales' });
    const ptBR = JSON.parse(await fs.readFile(path.join(dir, 'src/locales/pt-BR.json'), 'utf-8'));
    expect(ptBR.bye).toBeUndefined();
  });
});

describe('init', () => {
  it('creates locale files, a config that imports them and types', async () => {
    answers.text = ['./src/locales', 'tr'];
    answers.list = ['pt-BR'];
    await init({ framework: 'react', typescript: true });
    const config = await fs.readFile(path.join(dir, 'src/i18n.config.ts'), 'utf-8');
    expect(config).toContain(`import locale0 from './locales/tr.json';`);
    expect(config).toContain(`import locale1 from './locales/pt-BR.json';`);
    await expect(fs.stat(path.join(dir, 'src/locales/tr.json'))).resolves.toBeTruthy();
    const types = await fs.readFile(path.join(dir, 'src/types/i18n.d.ts'), 'utf-8');
    expect(types).toContain(`from '../locales/tr.json'`);
  });

  it('asks for the framework and writes a JavaScript config', async () => {
    answers.select = 'vanilla';
    answers.confirm = false;
    await init({});
    const config = await fs.readFile(path.join(dir, 'src/i18n.config.js'), 'utf-8');
    expect(config).toContain(`import locale0 from './locales/en.json';`);
    expect(config).not.toContain('I18nProvider');
  });
});

describe('globMultiple', () => {
  it('merges and de-duplicates matches', async () => {
    const files = await globMultiple(['src/locales/*.json', 'src/**/en.json']);
    expect(files.map(file => path.basename(file))).toEqual(['en.json', 'pt-BR.json']);
  });
});
