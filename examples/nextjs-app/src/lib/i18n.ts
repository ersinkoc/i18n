import { createI18n, type I18nInstance } from '@oxog/i18n';
import type enMessages from '../locales/en.json';

// Shared by the server layout and the client provider. It has no side effects and
// creates no instance at import time: the server only reads the locale and loads
// plain JSON messages, and the client creates the i18n instance from them.

export type Messages = typeof enMessages;

export const supportedLocales = ['en', 'es'] as const;
export type SupportedLocale = (typeof supportedLocales)[number];

export const defaultLocale: SupportedLocale = 'en';

/** Cookie that remembers the chosen locale, so the server renders the same locale. */
export const localeCookie = 'locale';

export function isValidLocale(locale: string | undefined | null): locale is SupportedLocale {
  return supportedLocales.includes(locale as SupportedLocale);
}

/**
 * Picks the first supported language from an `Accept-Language` header
 * (`es-ES,es;q=0.9,en;q=0.8` -> `es`).
 */
export function matchAcceptLanguage(header: string | null): SupportedLocale | undefined {
  if (!header) return undefined;
  const languages = header
    .split(',')
    .map(part => {
      const [tag, ...params] = part.trim().split(';');
      const q = params.find(param => param.trim().startsWith('q='));
      return { language: tag.split('-')[0].toLowerCase(), q: q ? Number(q.split('=')[1]) : 1 };
    })
    .sort((a, b) => b.q - a.q);
  return languages.map(entry => entry.language).find(isValidLocale);
}

/** Loads one locale's messages; each locale becomes its own chunk on the client. */
export async function loadMessages(locale: SupportedLocale): Promise<Messages> {
  const messages = await import(`../locales/${locale}.json`);
  return messages.default as Messages;
}

/** Creates the i18n instance. Called on the client, from plain (serializable) data. */
export function createAppI18n(
  locale: SupportedLocale,
  messages: Partial<Record<SupportedLocale, Messages>>
): I18nInstance<Messages> {
  return createI18n<Messages>({
    locale,
    fallbackLocale: defaultLocale,
    messages: messages as Record<SupportedLocale, Messages>,
    warnOnMissingTranslations: process.env.NODE_ENV === 'development',
    formats: {
      number: {
        currency: {
          style: 'currency',
          currency: 'USD',
          minimumFractionDigits: 2,
        },
        compact: {
          notation: 'compact',
          maximumFractionDigits: 1,
        },
      },
      date: {
        short: {
          dateStyle: 'short',
        },
        long: {
          dateStyle: 'long',
        },
      },
    },
  });
}
