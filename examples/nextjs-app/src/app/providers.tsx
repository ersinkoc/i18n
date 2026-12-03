'use client';

import { useEffect, useState } from 'react';
import { I18nProvider } from '@oxog/i18n-react';
import { createAppI18n, localeCookie, type Messages, type SupportedLocale } from '../lib/i18n';

interface ProvidersProps {
  locale: SupportedLocale;
  /** Plain JSON catalogs: the active locale and the fallback locale. */
  messages: Partial<Record<SupportedLocale, Messages>>;
  children: React.ReactNode;
}

/**
 * Server components can only pass serializable props to client components, so the
 * layout passes the locale and the messages, and the i18n instance (which holds
 * functions) is created here, once per browser session.
 */
export function Providers({ locale, messages, children }: ProvidersProps) {
  const [i18n] = useState(() => createAppI18n(locale, messages));

  // Remember the chosen locale in a cookie so the next server render uses it.
  useEffect(
    () =>
      i18n.subscribe(newLocale => {
        document.cookie = `${localeCookie}=${newLocale}; path=/; max-age=31536000; samesite=lax`;
        document.documentElement.lang = newLocale;
      }),
    [i18n]
  );

  return <I18nProvider i18n={i18n}>{children}</I18nProvider>;
}
