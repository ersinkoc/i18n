'use client';

import { useI18n, useTranslation } from '@oxog/i18n-react';
import { isValidLocale, loadMessages, supportedLocales, type Messages } from '../lib/i18n';

const localeNames = {
  en: 'English',
  es: 'Español',
} as const;

export function LanguageSelector() {
  const i18n = useI18n<Messages>();
  const { locale, setLocale, t } = useTranslation();

  // Messages for other locales are loaded on first use.
  async function changeLocale(next: string) {
    if (!isValidLocale(next)) return;
    if (!Object.prototype.hasOwnProperty.call(i18n.messages, next)) {
      i18n.addMessages(next, await loadMessages(next));
    }
    setLocale(next);
  }

  return (
    <div className="language-selector">
      <label htmlFor="language-select" className="sr-only">
        {t('navigation.language')}
      </label>
      <select
        id="language-select"
        value={locale}
        onChange={e => void changeLocale(e.target.value)}
        className="bg-transparent border border-gray-300 rounded px-2 py-1 text-sm"
        aria-label={t('navigation.language')}
      >
        {supportedLocales.map(loc => (
          <option key={loc} value={loc}>
            {localeNames[loc]}
          </option>
        ))}
      </select>
    </div>
  );
}
