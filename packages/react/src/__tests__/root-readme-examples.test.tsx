/**
 * Quick start of the repository README (README.md at the monorepo root), verbatim. It uses
 * both @oxog/i18n and @oxog/i18n-react, so it is tested here, where both resolve to their
 * sources. The two blocks are reproduced below between `README` markers (imports omitted:
 * they are hoisted to the top of this file) and run; the React block uses the `i18n`
 * instance of the first block, as in the README.
 *
 * The drift guard at the bottom fails when the README changes without this file, and
 * checks that every name a README block imports is exported by the package it names.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createI18n } from '@oxog/i18n';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { I18nProvider, T, useTranslation } from '../index';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const readme = readFileSync(resolve(__dirname, '../../../../README.md'), 'utf8');
const blocks = [...readme.matchAll(/```(?:typescript|ts|tsx|js|javascript)\n([\s\S]*?)```/g)].map(
  (m) => m[1]!
);

function quickStart() {
  // README:begin
  const i18n = createI18n({
    locale: 'en',
    messages: {
      en: {
        greeting: 'Hello {{name}}!',
        items: { count: { zero: 'No items', one: 'One item', other: '{{count}} items' } },
      },
      es: {
        greeting: '¡Hola {{name}}!',
        items: { count: { zero: 'Ningún artículo', one: 'Un artículo', other: '{{count}} artículos' } },
      },
    },
  });

  i18n.t('greeting', { name: 'World' }); // "Hello World!"
  i18n.t('items.count', { count: 0 });   // "No items"
  i18n.t('items.count', { count: 3 });   // "3 items"
  // README:end

  // README:begin
  function App() {
    return (
      <I18nProvider i18n={i18n}>
        <MyComponent />
      </I18nProvider>
    );
  }

  function MyComponent() {
    const { t, setLocale } = useTranslation();
    return (
      <div>
        <h1>{t('greeting', { name: 'React' })}</h1>
        <T id="items.count" values={{ count: 5 }} />
        <button onClick={() => setLocale('es')}>Español</button>
      </div>
    );
  }
  // README:end
  return { i18n, App };
}

describe('README examples (repository README)', () => {
  it('Quick start: core', () => {
    const { i18n } = quickStart();
    expect(i18n.t('greeting', { name: 'World' })).toBe('Hello World!');
    expect(i18n.t('items.count', { count: 0 })).toBe('No items');
    expect(i18n.t('items.count', { count: 1 })).toBe('One item');
    expect(i18n.t('items.count', { count: 3 })).toBe('3 items');
    i18n.setLocale('es');
    expect(i18n.t('items.count', { count: 0 })).toBe('Ningún artículo');
  });

  it('Quick start: React', () => {
    const warn = vi.spyOn(console, 'warn');
    const { i18n, App } = quickStart();
    render(<App />);
    expect(screen.getByRole('heading').textContent).toBe('Hello React!');
    expect(screen.getByText('5 items').tagName).toBe('SPAN');

    fireEvent.click(screen.getByText('Español'));
    expect(i18n.getLocale()).toBe('es');
    expect(screen.getByRole('heading').textContent).toBe('¡Hola React!');
    expect(screen.getByText('5 artículos').tagName).toBe('SPAN');
    // The README used to switch to 'es' without an 'es' catalog: raw keys and a warning
    expect(warn).not.toHaveBeenCalled();
  });
});

describe('README drift guard (repository README)', () => {
  /** `import ... from '...'` statements, also over several lines. */
  const IMPORT = /^import\b[^;]*?\bfrom '([^']+)';$/gm;
  const normalize = (text: string) => text.replace(IMPORT, '').replace(/\s+/g, ' ').trim();

  it('every README example is reproduced verbatim in this file', () => {
    const source = readFileSync(resolve(__dirname, 'root-readme-examples.test.tsx'), 'utf8');
    const reproduced = [...source.matchAll(/\/\/ README:begin\n([\s\S]*?)\/\/ README:end/g)].map(
      (m) => normalize(m[1]!)
    );
    // Quick start: core, React
    expect(blocks).toHaveLength(2);
    expect(blocks.map(normalize)).toEqual(reproduced);
  });

  it('every name a README block imports is exported by the package it names', async () => {
    const entries: Record<string, Record<string, unknown>> = {
      '@oxog/i18n': await import('@oxog/i18n'),
      '@oxog/i18n-react': await import('../index'),
    };
    const imports = blocks.flatMap((block) => [...block.matchAll(IMPORT)]);
    expect(imports.map((m) => m[1])).toEqual(['@oxog/i18n', '@oxog/i18n-react']);
    let checked = 0;
    for (const [statement, from] of imports) {
      const names = /\{([^}]*)\}/
        .exec(statement)![1]!
        .split(',')
        .map((name) => name.trim());
      for (const name of names) {
        expect(typeof entries[from!]![name], `${name} from ${from}`).toBe('function');
        checked++;
      }
    }
    expect(checked).toBe(4);
  });
});
