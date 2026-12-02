import type {
  ExtractTranslationKeys,
  Messages,
  TranslationFunction,
  TranslationParams,
} from '@oxog/i18n';
import { useCallback, useMemo } from 'react';
import { useI18n, useI18nSnapshot } from './context';

export interface UseTranslationResult<TMessages extends object = Messages> {
  t: TranslationFunction<TMessages>;
  locale: string;
  setLocale: (locale: string) => void;
  formatNumber: (value: number, format?: string) => string;
  formatDate: (value: Date, format?: string) => string;
  formatRelativeTime: (value: Date, baseDate?: Date) => string;
}

export function useTranslation<TMessages extends object = Messages>(
  namespace?: string
): UseTranslationResult<TMessages> {
  const { i18n, snapshot } = useI18nSnapshot<TMessages>();

  // `snapshot` changes with the locale and with lazily added messages, so `t` gets a new
  // identity and memoized children/effects that depend on it re-render with new text.
  const t = useCallback(
    (key: string, ...args: [params?: TranslationParams]) => {
      const fullKey = namespace ? `${namespace}.${String(key)}` : String(key);
      return (i18n.t as (key: string, ...args: [params?: TranslationParams]) => string)(
        fullKey,
        ...args
      );
    },
    [i18n, namespace, snapshot]
  ) as unknown as TranslationFunction<TMessages>;

  const setLocale = useCallback(
    (locale: string) => {
      i18n.setLocale(locale);
    },
    [i18n]
  );

  // Formatting depends on the locale too, so these change identity with `snapshot` as well.
  const formatNumber = useCallback(
    (value: number, format?: string) => {
      return i18n.formatNumber(value, format);
    },
    [i18n, snapshot]
  );

  const formatDate = useCallback(
    (value: Date, format?: string) => {
      return i18n.formatDate(value, format);
    },
    [i18n, snapshot]
  );

  const formatRelativeTime = useCallback(
    (value: Date, baseDate?: Date) => {
      return i18n.formatRelativeTime(value, baseDate);
    },
    [i18n, snapshot]
  );

  return useMemo<UseTranslationResult<TMessages>>(
    () => ({
      t,
      locale: i18n.locale,
      setLocale,
      formatNumber,
      formatDate,
      formatRelativeTime,
    }),
    // `t as unknown` avoids an expensive structural comparison of the generic `t` type.
    [t as unknown, i18n.locale, setLocale, formatNumber, formatDate, formatRelativeTime]
  );
}

export function useLocale(): [string, (locale: string) => void] {
  const i18n = useI18n();
  const setLocale = useCallback(
    (locale: string) => {
      i18n.setLocale(locale);
    },
    [i18n]
  );
  return [i18n.locale, setLocale];
}

export function useHasTranslation<TMessages extends object = Messages>() {
  const i18n = useI18n<TMessages>();

  return useCallback(
    (key: ExtractTranslationKeys<TMessages>, locale?: string, options?: { exact?: boolean }) => {
      return i18n.hasTranslation(key, locale, options);
    },
    [i18n]
  );
}
