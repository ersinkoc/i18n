/**
 * README examples of @oxog/i18n-react (packages/react/README.md), verbatim. The blocks are
 * reproduced below between `README` markers (imports omitted: they are hoisted to the top
 * of this file and point at the package sources) and rendered in jsdom.
 *
 * "Loading messages later" imports `./locales/de.json`: the German catalog it loads is
 * src/__tests__/locales/de.json, next to this file.
 *
 * The drift guard at the bottom fails when the README changes without this file, and
 * checks that every name a README block imports is exported by the package it names.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createI18n } from '@oxog/i18n';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { I18nProvider, Trans, useTranslation } from '../index';

afterEach(() => {
  cleanup();
});

const readme = readFileSync(resolve(__dirname, '../../README.md'), 'utf8');
const blocks = [...readme.matchAll(/```(?:typescript|ts|tsx|js|javascript)\n([\s\S]*?)```/g)].map(
  (m) => m[1]!
);

/** The README's Quick start, returned so that each test gets a fresh instance. */
function quickStart() {
  // README:begin
  const i18n = createI18n({
    locale: 'en',
    messages: {
      en: { greeting: 'Hello, {{name}}!', description: 'Welcome to <bold>React</bold> i18n' },
      es: { greeting: '¡Hola, {{name}}!', description: 'Bienvenido a <bold>React</bold> i18n' },
    },
  });

  function App() {
    return (
      <I18nProvider i18n={i18n}>
        <MyComponent />
      </I18nProvider>
    );
  }

  function MyComponent() {
    const { t, locale, setLocale } = useTranslation();
    return (
      <div>
        <h1>{t('greeting', { name: 'World' })}</h1>
        <Trans id="description" components={{ bold: <strong /> }} />
        <button onClick={() => setLocale(locale === 'en' ? 'es' : 'en')}>Switch language</button>
      </div>
    );
  }
  // README:end
  return { i18n, App };
}

describe('README examples', () => {
  it('Quick start: renders the active locale and switches language on click', () => {
    const { i18n, App } = quickStart();
    const { container } = render(<App />);
    expect(screen.getByRole('heading').textContent).toBe('Hello, World!');
    expect(container.querySelector('strong')?.textContent).toBe('React');
    expect(container.textContent).toContain('Welcome to React i18n');

    fireEvent.click(screen.getByText('Switch language'));
    expect(i18n.getLocale()).toBe('es');
    expect(screen.getByRole('heading').textContent).toBe('¡Hola, World!');
    expect(container.querySelector('strong')?.textContent).toBe('React');
    expect(container.textContent).toContain('Bienvenido a React i18n');

    fireEvent.click(screen.getByText('Switch language'));
    expect(screen.getByRole('heading').textContent).toBe('Hello, World!');
  });

  it('Loading messages later: components re-render after addMessages()', async () => {
    const { i18n, App } = quickStart();
    // README:begin
    async function loadGerman() {
      const { default: de } = await import('./locales/de.json');
      i18n.addMessages('de', de);
      i18n.setLocale('de');
    }
    // README:end
    const { container } = render(<App />);
    expect(screen.getByRole('heading').textContent).toBe('Hello, World!');
    await act(loadGerman);
    expect(i18n.getLocale()).toBe('de');
    expect(screen.getByRole('heading').textContent).toBe('Hallo, World!');
    expect(container.querySelector('strong')?.textContent).toBe('React');
    expect(container.textContent).toContain('Willkommen bei React i18n');
  });
});

describe('README drift guard', () => {
  /** `import ... from '...'` statements, also over several lines. */
  const IMPORT = /^import\b[^;]*?\bfrom '([^']+)';$/gm;
  const normalize = (text: string) => text.replace(IMPORT, '').replace(/\s+/g, ' ').trim();

  it('every README example is reproduced verbatim in this file', () => {
    const source = readFileSync(resolve(__dirname, 'readme-examples.test.tsx'), 'utf8');
    const reproduced = [...source.matchAll(/\/\/ README:begin\n([\s\S]*?)\/\/ README:end/g)].map(
      (m) => normalize(m[1]!)
    );
    // Quick start, Loading messages later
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
