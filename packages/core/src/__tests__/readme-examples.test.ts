/**
 * README examples of @oxog/i18n (packages/core/README.md), verbatim. The blocks are
 * reproduced below between `README` markers (imports omitted: they are hoisted to the top
 * of this file and point at the package source) and run, and the results the README
 * claims in `// "..."` comments are asserted.
 *
 * The "TypeScript" block shows a key that must not compile (`i18n.t('invalid.key')`), so
 * it is taken from README.md itself and type-checked in memory under `strict` against the
 * package source: it must report exactly that one error. Its behaviour is checked next to
 * it. The drift guard at the bottom fails when the README changes without this file, and
 * checks that every name a README block imports is exported by the package.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { createI18n, icuPlugin } from '../index';

const packageRoot = resolve(__dirname, '../..');
const readme = readFileSync(resolve(packageRoot, 'README.md'), 'utf8');
const blocks = [...readme.matchAll(/```(?:typescript|ts|tsx|js|javascript)\n([\s\S]*?)```/g)].map(
  (m) => m[1]!
);
const TYPESCRIPT_BLOCK = blocks.find((block) => block.startsWith('interface MessageSchema'))!;

/**
 * Type-checks `code` as a module next to the tests under `strict`, with `@oxog/i18n`
 * resolved to the package source. Nothing is written to disk.
 */
function typeCheck(code: string): { line: string; message: string }[] {
  // TypeScript names files with forward slashes on every platform (Windows too)
  const fileName = resolve(packageRoot, 'src/__tests__/readme-block.ts').replace(/\\/g, '/');
  const options: ts.CompilerOptions = {
    strict: true,
    noEmit: true,
    skipLibCheck: true,
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    lib: ['lib.es2022.d.ts', 'lib.dom.d.ts'],
    types: [],
    paths: { '@oxog/i18n': [resolve(packageRoot, 'src/index.ts')] },
  };
  const host = ts.createCompilerHost(options);
  const getSourceFile = host.getSourceFile.bind(host);
  host.getSourceFile = (name, version, ...rest) =>
    name === fileName
      ? ts.createSourceFile(name, code, version)
      : getSourceFile(name, version, ...rest);
  const fileExists = host.fileExists.bind(host);
  host.fileExists = (name) => name === fileName || fileExists(name);
  const program = ts.createProgram([fileName], options, host);
  const source = program.getSourceFile(fileName)!;
  return [
    ...program.getSyntacticDiagnostics(source),
    ...program.getSemanticDiagnostics(source),
  ].map((d) => ({
    line: code.split('\n')[source.getLineAndCharacterOfPosition(d.start ?? 0).line]!,
    message: ts.flattenDiagnosticMessageText(d.messageText, '\n'),
  }));
}

describe('README examples', () => {
  it('Quick start', () => {
    const run = () => {
      // README:begin
      const i18n = createI18n({
        locale: 'en',
        fallbackLocale: 'en',
        messages: {
          en: { greeting: 'Hello, {{name}}!', messages: { welcome: 'Welcome to our app' } },
          es: { greeting: '¡Hola, {{name}}!', messages: { welcome: 'Bienvenido a nuestra aplicación' } },
        },
      });

      i18n.t('greeting', { name: 'World' }); // "Hello, World!"
      i18n.t('messages.welcome');            // "Welcome to our app"

      i18n.setLocale('es');
      i18n.t('greeting', { name: 'Mundo' }); // "¡Hola, Mundo!"
      // README:end
      return i18n;
    };
    const i18n = run();
    expect(i18n.getLocale()).toBe('es');
    expect(i18n.t('greeting', { name: 'Mundo' })).toBe('¡Hola, Mundo!');
    i18n.setLocale('en');
    expect(i18n.t('greeting', { name: 'World' })).toBe('Hello, World!');
    expect(i18n.t('messages.welcome')).toBe('Welcome to our app');
  });

  it('Pluralization', () => {
    // README:begin
    const i18n = createI18n({
      locale: 'ru',
      messages: {
        ru: { apples: { one: '{{count}} яблоко', few: '{{count}} яблока', many: '{{count}} яблок', other: '{{count}} яблока' } },
      },
    });
    i18n.t('apples', { count: 21 }); // "21 яблоко"
    i18n.t('apples', { count: 5 });  // "5 яблок"
    // README:end
    expect(i18n.t('apples', { count: 21 })).toBe('21 яблоко');
    expect(i18n.t('apples', { count: 5 })).toBe('5 яблок');
    expect(i18n.t('apples', { count: 3 })).toBe('3 яблока');
  });

  it('ICU MessageFormat plugin', () => {
    // README:begin
    const i18n = createI18n({
      locale: 'en',
      plugins: [icuPlugin],
      messages: {
        en: { inbox: 'Hello, {name}! You have {count, plural, =0 {no messages} one {# message} other {# messages}}.' },
      },
    });

    i18n.t('inbox', { name: 'Ada', count: 2 }); // "Hello, Ada! You have 2 messages."
    // README:end
    expect(i18n.t('inbox', { name: 'Ada', count: 2 })).toBe('Hello, Ada! You have 2 messages.');
    expect(i18n.t('inbox', { name: 'Ada', count: 1 })).toBe('Hello, Ada! You have 1 message.');
    expect(i18n.t('inbox', { name: 'Ada', count: 0 })).toBe('Hello, Ada! You have no messages.');
  });

  it('TypeScript (type-checked from README.md): only the invalid key is an error', () => {
    const errors = typeCheck(`import { createI18n } from '@oxog/i18n';\n${TYPESCRIPT_BLOCK}`);
    expect(errors).toHaveLength(1);
    expect(errors[0]!.line).toBe("i18n.t('invalid.key');        // ❌ type error");
  }, 30_000);

  it('TypeScript: keys of the declared schema are translated, others return the key', () => {
    interface MessageSchema {
      greeting: string;
      user: { profile: { title: string; description: string } };
    }
    const i18n = createI18n<MessageSchema>({
      locale: 'en',
      messages: {
        en: { greeting: 'Hi', user: { profile: { title: 'Profile', description: 'About' } } },
      },
    });
    expect(i18n.t('greeting')).toBe('Hi');
    expect(i18n.t('user.profile.title')).toBe('Profile');
    // @ts-expect-error -- not a key of MessageSchema
    expect(i18n.t('invalid.key')).toBe('invalid.key');
  });

  it('TypeScript: with `as const` catalogs placeholders become required parameters', () => {
    const errors = typeCheck(
      [
        "import { createI18n } from '@oxog/i18n';",
        "const i18n = createI18n({ locale: 'en', messages: { en: { hi: 'Hi {{name}}', n: '{{n:number}} items' } } as const });",
        "i18n.t('hi', { name: 'Ada' });",
        "i18n.t('n', { n: 2 });",
        "i18n.t('hi');",
        "i18n.t('n', { n: 'two' });",
      ].join('\n')
    );
    expect(errors.map((error) => error.line)).toEqual([
      "i18n.t('hi');",
      "i18n.t('n', { n: 'two' });",
    ]);
  }, 30_000);
});

describe('README drift guard', () => {
  /** `import ... from '...'` statements, also over several lines. */
  const IMPORT = /^import\b[^;]*?\bfrom '([^']+)';$/gm;
  const normalize = (text: string) => text.replace(IMPORT, '').replace(/\s+/g, ' ').trim();

  it('every README example is reproduced verbatim in this file', () => {
    const source = readFileSync(resolve(__dirname, 'readme-examples.test.ts'), 'utf8');
    const reproduced = [...source.matchAll(/\/\/ README:begin\n([\s\S]*?)\/\/ README:end/g)].map(
      (m) => normalize(m[1]!)
    );
    // Quick start, Pluralization, ICU, TypeScript (type-checked from README.md above)
    expect(blocks).toHaveLength(4);
    expect(blocks.map(normalize)).toEqual([...reproduced, normalize(TYPESCRIPT_BLOCK)]);
  });

  it('every name a README block imports is exported by the package', async () => {
    const entry: Record<string, unknown> = await import('../index');
    const imports = blocks.flatMap((block) => [...block.matchAll(IMPORT)]);
    expect(imports.map((m) => m[1])).toEqual(['@oxog/i18n', '@oxog/i18n']);
    const names = imports.flatMap((m) =>
      /\{([^}]*)\}/
        .exec(m[0])![1]!
        .split(',')
        .map((name) => name.trim())
    );
    expect(names).toEqual(['createI18n', 'createI18n', 'icuPlugin']);
    for (const name of names) expect(entry, name).toHaveProperty(name);
  });
});
