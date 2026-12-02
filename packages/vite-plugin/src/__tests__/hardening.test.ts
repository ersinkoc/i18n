import { promises as fs } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { generateTypes } from '../generate-types';
import * as pluginModule from '../index';
import { i18nPlugin } from '../index';

// Regression tests for bugs found while hardening 0.2.0. Each test failed on 0.1.2.

type AnyHook = (...args: any[]) => any;
const hook = (plugin: ReturnType<typeof i18nPlugin>, name: string): AnyHook => {
  const value = (plugin as unknown as Record<string, unknown>)[name];
  return (typeof value === 'function' ? value : (value as { handler: AnyHook }).handler) as AnyHook;
};

let root: string;

beforeEach(async () => {
  root = await fs.mkdtemp(path.join(tmpdir(), 'oxog-i18n-vite-'));
  await fs.mkdir(path.join(root, 'src/locales/en'), { recursive: true });
  await fs.writeFile(
    path.join(root, 'src/locales/en.json'),
    JSON.stringify({ greeting: 'Hello {{name}}', "it's": 'quoted', user: { title: 'Title' } })
  );
  await fs.writeFile(
    path.join(root, 'src/locales/tr.json'),
    JSON.stringify({ greeting: 'Merhaba {{name}}' })
  );
  await fs.writeFile(
    path.join(root, 'src/locales/en/auth.json'),
    JSON.stringify({ login: 'Log in' })
  );
});

afterEach(async () => {
  await fs.rm(root, { recursive: true, force: true });
});

function setup(
  options: Parameters<typeof i18nPlugin>[0] = {},
  command: 'serve' | 'build' = 'serve'
) {
  const plugin = i18nPlugin({ typescript: { generate: false }, ...options });
  hook(plugin, 'configResolved')({ root, command });
  return plugin;
}

describe('package entry', () => {
  it('has a default export, as used in the README', () => {
    expect((pluginModule as Record<string, unknown>).default).toBe(i18nPlugin);
  });
});

describe('transform include/exclude matching', () => {
  it('matches absolute module ids against root-relative globs', () => {
    const plugin = setup({ optimize: true });
    const code = "const x = i18n.t('user.title');";
    const result = hook(plugin, 'transform').call(
      { warn: vi.fn() },
      code,
      path.join(root, 'src/App.tsx')
    );
    expect(result?.code).toContain('@__I18N_KEYS__ user.title');
    expect(
      hook(plugin, 'transform').call(
        { warn: vi.fn() },
        code,
        path.join(root, 'node_modules/x/index.js')
      )
    ).toBeNull();
  });

  it('does not shift source positions (comment is appended, map is preserved)', () => {
    const plugin = setup({ optimize: true });
    const code = "const x = i18n.t('user.title');";
    const result = hook(plugin, 'transform').call(
      { warn: vi.fn() },
      code,
      path.join(root, 'src/deep/nested/App.ts')
    );
    expect(result.code.startsWith(code)).toBe(true);
    expect(result.map).toBeNull();
  });

  it('matches Windows-style ids', () => {
    const plugin = setup({ optimize: true, include: ['src/**/*.ts'] });
    const winId = path.join(root, 'src', 'a.ts').replace(/\//g, '\\');
    const result = hook(plugin, 'transform').call({ warn: vi.fn() }, "t('k')", winId);
    expect(result?.code).toContain('@__I18N_KEYS__ k');
  });
});

describe('HMR', () => {
  it('reloads when a locale file inside localesDir changes (absolute paths)', async () => {
    const plugin = setup();
    const send = vi.fn();
    const invalidateModule = vi.fn();
    const result = await hook(
      plugin,
      'handleHotUpdate'
    )({
      file: path.join(root, 'src/locales/en.json').replace(/\\/g, '/'),
      server: {
        ws: { send },
        moduleGraph: { getModuleById: () => ({ id: 'x' }), invalidateModule },
      },
    });
    expect(send).toHaveBeenCalledWith({ type: 'full-reload', path: '*' });
    expect(result).toEqual([]);
  });

  it('ignores JSON files outside localesDir', async () => {
    const plugin = setup();
    const send = vi.fn();
    const result = await hook(
      plugin,
      'handleHotUpdate'
    )({
      file: path.join(root, 'package.json'),
      server: {
        ws: { send },
        moduleGraph: { getModuleById: () => undefined, invalidateModule: vi.fn() },
      },
    });
    expect(send).not.toHaveBeenCalled();
    expect(result).toBeUndefined();
  });
});

describe('virtual modules', () => {
  it('resolves and loads locale and namespace modules', async () => {
    const plugin = setup();
    const resolved = hook(plugin, 'resolveId')('virtual:i18n/locales/en');
    expect(resolved).toBe('\0virtual:i18n/locales/en');
    const ctx = {
      addWatchFile: vi.fn(),
      error: (m: string) => {
        throw new Error(m);
      },
    };
    const en = await hook(plugin, 'load').call(ctx, resolved);
    expect(en).toContain('"greeting":"Hello {{name}}"');
    expect(ctx.addWatchFile).toHaveBeenCalledWith(path.join(root, 'src/locales/en.json'));
    const ns = await hook(plugin, 'load').call(
      ctx,
      hook(plugin, 'resolveId')('virtual:i18n/locales/en/auth')
    );
    expect(ns).toContain('"login":"Log in"');
  });

  it('exposes discovered locales and loaders', async () => {
    const plugin = setup({ defaultLocale: 'tr' });
    const ctx = {
      addWatchFile: vi.fn(),
      error: (m: string) => {
        throw new Error(m);
      },
    };
    const config = await hook(plugin, 'load').call(
      ctx,
      hook(plugin, 'resolveId')('virtual:i18n/config')
    );
    expect(config).toContain('export const locales = ["en","tr"]');
    expect(config).toContain('export const defaultLocale = "tr"');
    const utils = await hook(plugin, 'load').call(
      ctx,
      hook(plugin, 'resolveId')('virtual:i18n/utils')
    );
    expect(utils).toContain(`"en": () => import("virtual:i18n/locales/en")`);
  });

  it('rejects path traversal in virtual ids', async () => {
    const plugin = setup();
    const ctx = {
      addWatchFile: vi.fn(),
      error: (m: string) => {
        throw new Error(m);
      },
    };
    await expect(
      hook(plugin, 'load').call(ctx, '\0virtual:i18n/locales/../../package')
    ).rejects.toThrow(/Invalid locale module/);
  });
});

describe('type generation', () => {
  it('writes declarations that only reference defined types, relative to the Vite root', async () => {
    const outputFile = path.join(root, 'src/types/i18n.d.ts');
    await generateTypes({ localesDir: path.join(root, 'src/locales'), outputFile });
    const content = await fs.readFile(outputFile, 'utf-8');
    expect(content).not.toContain('TranslationWithParams');
    expect(content).not.toContain("declare module '@oxog/i18n-react'");
    expect(content).toContain(`"it's": string;`);
    expect(content).toContain('export interface TranslationSchema');
  });

  it('reports invalid JSON instead of swallowing it', async () => {
    await fs.writeFile(path.join(root, 'src/locales/en.json'), '{ broken');
    await expect(
      generateTypes({
        localesDir: path.join(root, 'src/locales'),
        outputFile: path.join(root, 'out.d.ts'),
      })
    ).rejects.toThrow(/Failed to parse JSON/);
  });

  it('runs on buildStart relative to the configured root', async () => {
    const plugin = i18nPlugin({
      typescript: { generate: true, outputFile: './src/types/i18n.d.ts' },
    });
    hook(plugin, 'configResolved')({ root, command: 'serve' });
    await hook(plugin, 'buildStart').call({
      error: (m: string) => {
        throw new Error(m);
      },
      warn: vi.fn(),
    });
    await expect(fs.stat(path.join(root, 'src/types/i18n.d.ts'))).resolves.toBeTruthy();
  });
});

describe('real Vite build', () => {
  it('bundles virtual locale modules and lazy loaders', async () => {
    const { build } = await import('vite');
    await fs.writeFile(
      path.join(root, 'src/main.js'),
      [
        "import en from 'virtual:i18n/locales/en';",
        "import auth from 'virtual:i18n/locales/en/auth';",
        "import { locales, defaultLocale } from 'virtual:i18n/config';",
        "import { loadLocale } from 'virtual:i18n/utils';",
        'export const result = { en, auth, locales, defaultLocale, loadLocale };',
      ].join('\n')
    );
    const output = await build({
      root,
      logLevel: 'silent',
      configFile: false,
      plugins: [i18nPlugin({ typescript: { generate: false } })],
      build: {
        write: false,
        lib: { entry: path.join(root, 'src/main.js'), formats: ['es'], fileName: 'main' },
      },
    });
    const outputs = (Array.isArray(output) ? output : [output]) as Array<{
      output: Array<{ type: string; code?: string }>;
    }>;
    const code = outputs
      .flatMap(o => o.output)
      .filter(chunk => chunk.type === 'chunk')
      .map(chunk => chunk.code)
      .join('\n');
    expect(code).toContain('Hello {{name}}');
    expect(code).toContain('Log in');
    expect(code).toContain('Merhaba {{name}}');
  }, 30000);
});
