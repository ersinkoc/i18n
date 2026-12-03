/**
 * README examples of @oxog/i18n-vite (packages/vite-plugin/README.md).
 *
 * - "Quick start" (vite.config.ts) is reproduced below between `README` markers (imports
 *   omitted: they are hoisted to the top of this file and point at the package source;
 *   `export default` becomes `return`, a test body cannot export) and its config drives a
 *   real Vite build.
 * - "Virtual modules" imports modules that only exist inside Vite, so it is taken from
 *   README.md itself: written verbatim as `src/main.ts` of a temporary project, bundled by
 *   that Vite build and run. The project's catalogs are `src/locales/{en,de}.json` and
 *   `src/locales/en/auth.json`.
 * - The `/// <reference types="@oxog/i18n-vite/client" />` block and "Generated types" are
 *   taken from README.md too and type-checked in memory under `strict`, against the
 *   schema that build generated (`src/types/i18n.d.ts`).
 *
 * The temporary project is removed afterwards. Its `node_modules/@oxog/i18n-vite` is a
 * symlink to this package, so the type reference resolves like an installed package;
 * `@oxog/i18n` resolves to the core sources. The drift guard at the bottom fails when the
 * README changes without this file.
 */
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import ts from 'typescript';
import { build, defineConfig } from 'vite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import i18n, { i18nPlugin } from '../index';

const packageRoot = resolve(__dirname, '../..');
const coreSource = resolve(packageRoot, '../core/src/index.ts');
const readme = readFileSync(resolve(packageRoot, 'README.md'), 'utf8');
const blocks = [...readme.matchAll(/```(?:typescript|ts|tsx|js|javascript)\n([\s\S]*?)```/g)].map(
  (m) => m[1]!
);
const find = (start: string) => blocks.find((block) => block.startsWith(start))!;
const VIRTUAL_MODULES_BLOCK = find("import en from 'virtual:i18n/locales/en'");
const REFERENCE_BLOCK = find('/// <reference types=');
const GENERATED_TYPES_BLOCK = find("import { createI18n } from '@oxog/i18n';\nimport en from './locales/en.json'");

function viteConfig() {
  // README:begin
  // vite.config.ts
  return defineConfig({
    plugins: [i18n({ localesDir: './src/locales', defaultLocale: 'en' })],
  });
  // README:end
}

let root: string;

beforeAll(() => {
  root = mkdtempSync(join(tmpdir(), 'oxog-i18n-vite-readme-'));
  const write = (file: string, content: string) => {
    mkdirSync(dirname(join(root, file)), { recursive: true });
    writeFileSync(join(root, file), content);
  };
  write(
    'src/locales/en.json',
    JSON.stringify({ greeting: 'Hello', user: { profile: { title: 'Profile' } } })
  );
  write('src/locales/en/auth.json', JSON.stringify({ login: 'Log in' }));
  write('src/locales/de.json', JSON.stringify({ greeting: 'Hallo' }));
  // The README block, plus an export of what the test inspects
  write(
    'src/main.ts',
    `${VIRTUAL_MODULES_BLOCK}\nexport { i18n, en, authEn, locales, defaultLocale, isLocaleLoaded, loadAllLocales };\n`
  );
  mkdirSync(join(root, 'node_modules/@oxog'), { recursive: true });
  symlinkSync(packageRoot, join(root, 'node_modules/@oxog/i18n-vite'), 'junction');
});

afterAll(() => {
  rmSync(root, { recursive: true, force: true });
});

/**
 * Type-checks `files` (path relative to the temporary project → code) under `strict`,
 * with `@oxog/i18n` and `@oxog/i18n-vite` resolved to the package sources and `vite` to
 * this package's dev dependency. The given
 * files are kept in memory; other files (the generated schema) are read from disk.
 */
function typeCheck(files: Record<string, string>): { file: string; line: string; message: string }[] {
  const options: ts.CompilerOptions = {
    strict: true,
    noEmit: true,
    skipLibCheck: true,
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    resolveJsonModule: true,
    lib: ['lib.es2022.d.ts', 'lib.dom.d.ts'],
    types: [],
    paths: {
      '@oxog/i18n': [coreSource],
      '@oxog/i18n-vite': [resolve(packageRoot, 'src/index.ts')],
      vite: [resolve(packageRoot, 'node_modules/vite')],
    },
  };
  // TypeScript names files with forward slashes on every platform (Windows too)
  const inMemory = new Map(
    Object.entries(files).map(([file, code]) => [join(root, file).replace(/\\/g, '/'), code])
  );
  const host = ts.createCompilerHost(options);
  const getSourceFile = host.getSourceFile.bind(host);
  host.getSourceFile = (name, version, ...rest) =>
    inMemory.has(name)
      ? ts.createSourceFile(name, inMemory.get(name)!, version)
      : getSourceFile(name, version, ...rest);
  const fileExists = host.fileExists.bind(host);
  host.fileExists = (name) => inMemory.has(name) || fileExists(name);
  const readFile = host.readFile.bind(host);
  host.readFile = (name) => inMemory.get(name) ?? readFile(name);
  const program = ts.createProgram([...inMemory.keys()], options, host);
  return ts
    .getPreEmitDiagnostics(program)
    .filter((d) => d.file === undefined || inMemory.has(d.file.fileName))
    .map((d) => ({
    file: d.file ? d.file.fileName.slice(root.length + 1) : '',
    line: d.file
      ? d.file.text.split('\n')[d.file.getLineAndCharacterOfPosition(d.start ?? 0).line]!
      : '',
    message: ts.flattenDiagnosticMessageText(d.messageText, '\n'),
  }));
}

describe('README examples', () => {
  let main: {
    changeLocale(locale: string): Promise<void>;
    i18n: {
      getLocale(): string;
      t(key: string, params?: Record<string, unknown>): string;
    };
    en: unknown;
    authEn: unknown;
    locales: string[];
    defaultLocale: string;
    isLocaleLoaded(locale: string): boolean;
    loadAllLocales(): Promise<Record<string, unknown>>;
  };

  beforeAll(async () => {
    const config = viteConfig();
    await build({
      ...config,
      root,
      configFile: false,
      logLevel: 'silent',
      resolve: { alias: { '@oxog/i18n': coreSource } },
      build: {
        outDir: join(root, 'dist'),
        lib: { entry: join(root, 'src/main.ts'), formats: ['es'], fileName: 'main' },
      },
    });
    main = await import(/* @vite-ignore */ pathToFileURL(join(root, 'dist/main.mjs')).href);
  }, 60_000);

  it('Quick start: the default export is i18nPlugin', () => {
    expect(i18n).toBe(i18nPlugin);
    const [plugin] = viteConfig().plugins as [{ name: string }];
    expect(plugin.name).toBe('vite-plugin-oxog-i18n');
  });

  it('Virtual modules (bundled from README.md): catalogs, config and lazy loading', async () => {
    expect(main.en).toEqual({ greeting: 'Hello', user: { profile: { title: 'Profile' } } });
    expect(main.authEn).toEqual({ login: 'Log in' });
    expect([...main.locales].sort()).toEqual(['de', 'en']);
    expect(main.defaultLocale).toBe('en');
    expect(main.i18n.getLocale()).toBe('en');
    expect(main.i18n.t('greeting')).toBe('Hello');

    await main.changeLocale('de');
    expect(main.i18n.getLocale()).toBe('de');
    expect(main.i18n.t('greeting')).toBe('Hallo');
    expect(main.isLocaleLoaded('de')).toBe(true);
    expect(Object.keys(await main.loadAllLocales()).sort()).toEqual(['de', 'en']);
  });

  it('Virtual modules: `loadLocale()` imports each locale as a separate chunk', () => {
    const chunks = readFileSync(join(root, 'dist/main.mjs'), 'utf8');
    expect(chunks).toMatch(/import\(["']\.\/de-[^"']+\.mjs["']\)/);
    expect(chunks).not.toContain('Hallo');
  });

  it('Quick start, Virtual modules and the client reference type-check (from README.md)', () => {
    expect(
      typeCheck({
        'vite.config.ts': blocks[0]!,
        'src/vite-env.d.ts': REFERENCE_BLOCK,
        'src/main.ts': VIRTUAL_MODULES_BLOCK,
      })
    ).toEqual([]);
    // Without the reference, the virtual modules are unknown
    expect(typeCheck({ 'src/main.ts': VIRTUAL_MODULES_BLOCK }).map((error) => error.message)).toContain(
      "Cannot find module 'virtual:i18n/config' or its corresponding type declarations."
    );
  }, 120_000);

  it('Generated types: the build wrote TranslationSchema; keys are checked (from README.md)', () => {
    expect(readFileSync(join(root, 'src/types/i18n.d.ts'), 'utf8')).toContain(
      'export type Messages = TranslationSchema;'
    );
    expect(
      typeCheck({
        'src/vite-env.d.ts': REFERENCE_BLOCK,
        'src/app.ts': GENERATED_TYPES_BLOCK,
      })
    ).toEqual([]);
    expect(
      typeCheck({
        'src/vite-env.d.ts': REFERENCE_BLOCK,
        'src/app.ts': `${GENERATED_TYPES_BLOCK}i18n.t('user.profile.nope');\n`,
      }).map((error) => error.line)
    ).toEqual(["i18n.t('user.profile.nope');"]);
    // A catalog from a virtual module is a MessageTree, which the schema does not accept
    expect(
      typeCheck({
        'src/vite-env.d.ts': REFERENCE_BLOCK,
        'src/app.ts': GENERATED_TYPES_BLOCK.replace(
          "import en from './locales/en.json';",
          "import en from 'virtual:i18n/locales/en';"
        ),
      }).map((error) => error.message)
    ).toEqual([
      "Type 'MessageTree' is missing the following properties from type 'TranslationSchema': greeting, user",
    ]);
  }, 120_000);
});

describe('README drift guard', () => {
  const normalize = (text: string) =>
    text
      .replace(/^import\b[^;]*?\bfrom '([^']+)';(?: \/\/.*)?$/gm, '')
      .replace(/^export default /gm, 'return ')
      .replace(/\s+/g, ' ')
      .trim();

  it('every README example is reproduced in this file or checked from README.md', () => {
    const source = readFileSync(resolve(__dirname, 'readme-examples.test.ts'), 'utf8');
    const reproduced = [...source.matchAll(/\/\/ README:begin\n([\s\S]*?)\/\/ README:end/g)].map(
      (m) => normalize(m[1]!)
    );
    // Quick start (reproduced), Virtual modules, client reference, Generated types (from README.md)
    expect(blocks).toEqual([
      blocks[0],
      VIRTUAL_MODULES_BLOCK,
      REFERENCE_BLOCK,
      GENERATED_TYPES_BLOCK,
    ]);
    expect([normalize(blocks[0]!)]).toEqual(reproduced);
    expect(blocks[0]).toContain(
      "import i18n from '@oxog/i18n-vite'; // or: import { i18nPlugin } from '@oxog/i18n-vite'"
    );
  });
});
