import { createI18n } from '@oxog/i18n';
import { act, render, screen } from '@testing-library/react';
import { StrictMode, memo } from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { T, Trans } from '../components';
import { I18nProvider } from '../context';
import { useTranslation, type UseTranslationResult } from '../hooks';

// Regression tests for bugs found while hardening 0.2.0. Each test failed on 0.1.2.

function makeI18n() {
  return createI18n({
    locale: 'en',
    messages: {
      en: {
        title: 'Hello',
        link: 'Read <0>the docs</0>',
        welcome: 'Welcome {{name}}',
        multi: 'Line\n<0>bold\ntext</0>',
      },
      es: {
        title: 'Hola',
        link: 'Lee <0>la documentación</0>',
        welcome: 'Bienvenido {{name}}',
        multi: 'Línea',
      },
    },
  });
}

const MemoTitle = memo(function MemoTitle({ t }: { t: UseTranslationResult['t'] }) {
  return <h1>{t('title')}</h1>;
});

function Page() {
  const { t } = useTranslation();
  return <MemoTitle t={t} />;
}

describe('useTranslation', () => {
  it('returns a new t function after a locale change so memoized children re-render', () => {
    const i18n = makeI18n();
    render(
      <I18nProvider i18n={i18n}>
        <Page />
      </I18nProvider>
    );
    expect(screen.getByRole('heading').textContent).toBe('Hello');
    act(() => i18n.setLocale('es'));
    expect(screen.getByRole('heading').textContent).toBe('Hola');
  });

  it('re-renders when messages for the active locale are loaded later (lazy loading)', () => {
    const i18n = createI18n({ locale: 'de', fallbackLocale: 'de', messages: { de: {} } });
    render(
      <StrictMode>
        <I18nProvider i18n={i18n}>
          <T id="lazy" />
        </I18nProvider>
      </StrictMode>
    );
    expect(screen.getByText('lazy')).toBeTruthy();
    act(() => i18n.addMessages('de', { lazy: 'Geladen' }));
    expect(screen.getByText('Geladen')).toBeTruthy();
  });

  it('renders the same markup on the server and the client', () => {
    const i18n = makeI18n();
    const html = renderToString(
      <I18nProvider i18n={i18n}>
        <T id="title" />
      </I18nProvider>
    );
    expect(html).toBe('<span>Hello</span>');
  });
});

const MemoAmount = memo(function MemoAmount({
  formatNumber,
}: {
  formatNumber: UseTranslationResult['formatNumber'];
}) {
  return <p data-testid="amount">{formatNumber(1234.5)}</p>;
});

function AmountPage() {
  const { t, formatNumber } = useTranslation();
  return (
    <>
      <h1>{t('title')}</h1>
      <MemoAmount formatNumber={formatNumber} />
    </>
  );
}

describe('useTranslation after 0.2.0', () => {
  it('returns new format functions after a locale change (memoized children kept the old locale)', () => {
    const i18n = createI18n({
      locale: 'en',
      messages: { en: { title: 'Hello' }, de: { title: 'Hallo' } },
    });
    render(
      <I18nProvider i18n={i18n}>
        <AmountPage />
      </I18nProvider>
    );
    expect(screen.getByTestId('amount').textContent).toBe('1,234.5');
    act(() => i18n.setLocale('de'));
    expect(screen.getByTestId('amount').textContent).toBe('1.234,5');
  });

  it('re-renders after addPlugin() and removePlugin() (they did not notify subscribers)', () => {
    const i18n = createI18n({ locale: 'en', messages: { en: { title: 'Hello' } } });
    render(
      <I18nProvider i18n={i18n}>
        <AmountPage />
      </I18nProvider>
    );
    act(() => i18n.addPlugin({ name: 'upper', transform: (_key, value) => value.toUpperCase() }));
    expect(screen.getByRole('heading').textContent).toBe('HELLO');
    act(() => i18n.removePlugin('upper'));
    expect(screen.getByRole('heading').textContent).toBe('Hello');
  });
});

describe('Trans', () => {
  it('does not turn component tags inside interpolated values into components', () => {
    const i18n = makeI18n();
    const { container } = render(
      <I18nProvider i18n={i18n}>
        <Trans
          id="welcome"
          values={{ name: '<0>admin</0>' }}
          components={{ 0: <a href="/admin" /> }}
        />
      </I18nProvider>
    );
    expect(container.querySelector('a')).toBeNull();
    expect(container.textContent).toBe('Welcome <0>admin</0>');
  });

  it('escapes HTML in values because it renders text nodes', () => {
    const i18n = makeI18n();
    const { container } = render(
      <I18nProvider i18n={i18n}>
        <Trans id="welcome" values={{ name: '<img src=x onerror=alert(1)>' }} />
      </I18nProvider>
    );
    expect(container.querySelector('img')).toBeNull();
    expect(container.textContent).toBe('Welcome <img src=x onerror=alert(1)>');
  });

  it('still renders component tags from the message itself, including multi-line content', () => {
    const i18n = makeI18n();
    const { container } = render(
      <I18nProvider i18n={i18n}>
        <Trans id="link" components={{ 0: <a href="/docs" /> }} />
        <Trans id="multi" components={{ 0: <strong /> }} />
      </I18nProvider>
    );
    expect(container.querySelector('a')?.textContent).toBe('the docs');
    expect(container.querySelector('strong')?.textContent).toBe('bold\ntext');
  });

  it('supports named tags and ignores tags without an own component', () => {
    const i18n = createI18n({
      locale: 'en',
      messages: { en: { named: 'Welcome to <bold>React</bold> <constructor>x</constructor>' } },
    });
    const { container } = render(
      <I18nProvider i18n={i18n}>
        <Trans id="named" components={{ bold: <strong /> }} />
      </I18nProvider>
    );
    expect(container.querySelector('strong')?.textContent).toBe('React');
    expect(container.textContent).toBe('Welcome to React <constructor>x</constructor>');
  });
});
