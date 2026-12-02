// Compile-time tests (checked by `tsc -p tsconfig.test.json`, not executed).
import { createI18n } from '@oxog/i18n';
import { useEffect } from 'react';
import { I18nProvider, T, Trans, useTranslation } from '../index';

const i18n = createI18n({
  locale: 'en',
  messages: {
    en: {
      greeting: 'Hello {{name}}!',
      items: { count: { zero: 'No items', one: 'One item', other: '{{count}} items' } },
    },
  },
});

interface AppMessages {
  greeting: string;
  nav: { home: string };
}

export function Page() {
  const { t, setLocale } = useTranslation<AppMessages>();
  useEffect(() => {
    document.title = t('nav.home');
  }, [t, setLocale]);
  // @ts-expect-error unknown keys are rejected
  t('nav.missing');
  return (
    <I18nProvider i18n={i18n}>
      <h1>{t('greeting', { name: 'React' })}</h1>
      <T id="items.count" values={{ count: 5 }} title="tooltip" role="status" />
      <Trans
        id="greeting"
        values={{ name: 'x' }}
        components={{ 0: <strong /> }}
        aria-live="polite"
      />
    </I18nProvider>
  );
}
