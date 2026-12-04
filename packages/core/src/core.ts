import type {
  DeepPartial,
  I18nConfig,
  I18nInstance,
  I18nPlugin,
  LocaleCode,
  Messages,
  TranslationFunction,
  TranslationKey,
  TranslationParams,
  TranslationValue,
} from './types';
import {
  createCache,
  deepMerge,
  getNestedValue,
  getPluralForm,
  interpolate,
  releaseBraces,
} from './utils';

export function createI18n<TMessages extends object = Messages>(
  config: I18nConfig<TMessages>
): I18nInstance<TMessages> {
  // Validate config
  if (!config) {
    throw new Error('[i18n] Configuration is required');
  }
  if (!config.locale || typeof config.locale !== 'string' || config.locale.trim() === '') {
    throw new Error('[i18n] Locale must be a non-empty string');
  }
  if (!config.messages) {
    throw new Error('[i18n] Messages are required');
  }
  if (
    typeof config.messages !== 'object' ||
    Array.isArray(config.messages) ||
    config.messages === null
  ) {
    throw new Error('[i18n] Messages must be an object');
  }
  // Warn if messages is empty but allow it for graceful degradation
  const hasMessages = Object.keys(config.messages).length > 0;
  if (!hasMessages) {
    if (typeof process !== 'undefined' && process.env?.NODE_ENV !== 'production') {
      console.warn('[i18n] Messages object is empty - all translations will return keys');
    }
  }
  const hasCatalog = (locale: LocaleCode): boolean =>
    localeChain(locale).some(candidate =>
      Object.prototype.hasOwnProperty.call(config.messages, candidate)
    );
  // Validate that the current locale (or a base language: en-US → en) exists in messages,
  // unless a fallback is provided or messages is empty
  if (hasMessages && !hasCatalog(config.locale) && !config.fallbackLocale) {
    const availableLocales = Object.keys(config.messages).join(', ');
    throw new Error(
      `[i18n] Locale '${config.locale}' not found in messages and no fallback locale provided. Available locales: ${availableLocales}`
    );
  }
  // Warn if current locale doesn't exist but fallback does
  if (!hasCatalog(config.locale) && config.fallbackLocale) {
    if (typeof process !== 'undefined' && process.env?.NODE_ENV !== 'production') {
      const availableLocales = Object.keys(config.messages).join(', ');
      console.warn(
        `[i18n] Locale '${config.locale}' not found in messages, will use fallback locale '${config.fallbackLocale}'. Available locales: ${availableLocales}`
      );
    }
  }
  // Validate fallback locale if provided
  if (config.fallbackLocale && !hasCatalog(config.fallbackLocale)) {
    const availableLocales = Object.keys(config.messages).join(', ');
    if (typeof process !== 'undefined' && process.env?.NODE_ENV !== 'production') {
      console.warn(
        `[i18n] Fallback locale '${config.fallbackLocale}' not found in messages. Available locales: ${availableLocales}`
      );
    }
  }

  let currentLocale = config.locale;
  const fallbackLocale = config.fallbackLocale;
  // Deep copy messages to prevent mutations to the original config
  const messages = structuredClone(config.messages);
  const plugins = [...(config.plugins || [])];
  const listeners = new Set<(locale: LocaleCode) => void>();
  const translationCache = createCache<string>();
  let revision = 0;

  const notify = (): void => {
    revision++;
    listeners.forEach(listener => {
      try {
        settle(listener(currentLocale), 'Locale change listener');
      } catch (error) {
        handleError(error, 'Locale change listener');
      }
    });
  };

  // Helper function for consistent error handling
  const handleError = (error: unknown, context: string): void => {
    const err = error instanceof Error ? error : new Error(String(error));
    // Call user-provided error handler in production
    if (config.onError) {
      try {
        config.onError(err, context);
      } catch (handlerError) {
        // Not fed back into the handler: it would fail again.
        console.error('[i18n] onError handler failed:', handlerError);
      }
    }
    // Logged when there is no onError handler, and in development
    if (
      !config.onError ||
      (typeof process !== 'undefined' && process.env?.NODE_ENV !== 'production')
    ) {
      console.error(`[i18n] ${context}:`, err);
    }
  };

  const isThenable = (value: unknown): value is PromiseLike<unknown> =>
    value !== null &&
    typeof value === 'object' &&
    typeof (value as PromiseLike<unknown>).then === 'function';

  // A listener or plugin hook may be async even where its type says void: its rejection is
  // reported like a thrown error instead of becoming an unhandled rejection.
  const settle = (result: unknown, context: string): void => {
    if (isThenable(result)) {
      result.then(undefined, (error: unknown) => handleError(error, context));
    }
  };

  const formatters = new Map<
    string,
    (value: TranslationValue, format?: string, locale?: string) => string
  >();

  // Options of a named format. `formatNumber(v, 'percent')` passes the name; placeholders pass
  // the formatter too (`{{v:number}}` → 'number' → `default`, `{{v:number:percent}}` →
  // 'number:percent' → `percent`). A format literally named like that still wins.
  function namedFormat<T extends object>(
    table: Record<string, T> | undefined,
    format: string | undefined,
    type: string
  ): T | undefined {
    if (!table) return undefined;
    const own = (name: string) =>
      Object.prototype.hasOwnProperty.call(table, name) ? table[name] : undefined;
    if (format && own(format)) return own(format);
    const parts = (format || '').split(':').map(part => part.trim());
    if (parts[0] === type) parts.shift();
    return own(parts.join(':') || 'default');
  }

  // Built-in formatters
  formatters.set('number', (value, format, locale) => {
    if (typeof value !== 'number') return String(value);
    const options = namedFormat(config.formats?.number, format, 'number') || {};
    return new Intl.NumberFormat(locale || currentLocale, options).format(value);
  });

  formatters.set('date', (value, format, locale) => {
    if (!(value instanceof Date)) return String(value);
    const options = namedFormat(config.formats?.date, format, 'date') || {};
    return new Intl.DateTimeFormat(locale || currentLocale, options).format(value);
  });

  formatters.set('currency', (value, format, locale) => {
    if (typeof value !== 'number') return String(value);
    const parts = (format || 'currency:USD').split(':');
    const currency = parts.length > 1 ? parts[1] || 'USD' : 'USD';
    try {
      return new Intl.NumberFormat(locale || currentLocale, {
        style: 'currency',
        currency,
      }).format(value);
    } catch (error) {
      handleError(error, `Currency formatter error for currency '${currency}'`);
      return `${currency} ${value}`;
    }
  });

  // Register plugin formatters
  plugins.forEach(plugin => {
    if (plugin.format) {
      formatters.set(plugin.name, (value, format, locale) =>
        plugin.format!(value, format ?? '', locale ?? currentLocale)
      );
    }
  });

  function getMessage(key: string, locale: LocaleCode): string | undefined {
    if (!Object.prototype.hasOwnProperty.call(messages, locale)) return undefined;
    const localeMessages = messages[locale] as Record<string, unknown> | undefined;
    if (!localeMessages || typeof localeMessages !== 'object') return undefined;

    // First try direct key access (for flat keys like 'user.role.admin'),
    // then nested access (for nested objects like { user: { role: { admin } } }).
    // Only own string values count: nested groups and Object.prototype members
    // ('constructor', 'toString', ...) are not translations.
    const value = Object.prototype.hasOwnProperty.call(localeMessages, key)
      ? localeMessages[key]
      : getNestedValue<unknown>(localeMessages, key);
    return typeof value === 'string' ? value : undefined;
  }

  function resolveMessage(
    key: string,
    params: TranslationParams | undefined,
    locale: LocaleCode
  ): { message: string; messageLocale: LocaleCode } | undefined {
    // BCP 47 lookup: the locale, its base languages (zh-Hant-TW → zh-Hant → zh), then the
    // fallback locale and its base languages.
    const locales = lookupChain(locale);
    const count =
      params && Object.prototype.hasOwnProperty.call(params, 'count') ? params.count : undefined;

    for (const candidate of locales) {
      if (typeof count === 'number') {
        // Explicit zero form first (a common convention), then the CLDR category of the
        // catalog's own language, then the mandatory "other" form.
        const forms = new Set<string>();
        if (count === 0) forms.add('zero');
        forms.add(getPluralForm(candidate, count, config.pluralizationRules));
        forms.add('other');
        for (const form of forms) {
          const pluralMessage = getMessage(`${key}.${form}`, candidate);
          if (pluralMessage) return { message: pluralMessage, messageLocale: candidate };
        }
      }
      const message = getMessage(key, candidate);
      if (message) return { message, messageLocale: candidate };
    }
    return undefined;
  }

  function lookupChain(locale: LocaleCode): LocaleCode[] {
    return [
      ...new Set([...localeChain(locale), ...(fallbackLocale ? localeChain(fallbackLocale) : [])]),
    ];
  }

  function translate(
    key: string,
    params?: TranslationParams,
    locale: LocaleCode = currentLocale
  ): string {
    try {
      // Params that cannot be encoded unambiguously are not cached.
      const paramKey = params ? paramsCacheKey(params) : '';
      const cacheKey = paramKey === undefined ? undefined : `${locale}:${key}:${paramKey}`;
      const cached = cacheKey === undefined ? undefined : translationCache.get(cacheKey);
      if (cached !== undefined) return cached;

      const resolved = resolveMessage(key, params, locale);
      if (!resolved) {
        if (
          config.warnOnMissingTranslations &&
          typeof process !== 'undefined' &&
          process.env?.NODE_ENV !== 'production'
        ) {
          console.warn(`[i18n] Missing translation: ${key} for locale: ${locale}`);
        }
        return key;
      }
      const { message, messageLocale } = resolved;

      // Apply plugins
      let result = message;
      for (const plugin of plugins) {
        if (plugin.transform) {
          try {
            const transformed = plugin.transform(key, result, params || {}, locale, messageLocale);
            settle(transformed, `Plugin ${plugin.name} transform`);
            // Validate plugin returns a string
            if (typeof transformed !== 'string') {
              handleError(
                new Error(`Plugin transform must return a string, got ${typeof transformed}`),
                `Plugin ${plugin.name} transform validation`
              );
              // Skip invalid transformation
              continue;
            }
            result = transformed;
          } catch (error) {
            handleError(error, `Plugin ${plugin.name} transform`);
          }
        }
      }

      // Always interpolate to handle empty parameters. Plugins that emit HTML escape the
      // inserted values (otherwise a parameter could inject markup into that HTML).
      const escapers = plugins.filter(plugin => typeof plugin.escapeValue === 'function');
      result = interpolate(
        result,
        params || {},
        formatters,
        currentLocale,
        escapers.length > 0
          ? value => escapers.reduce((escaped, plugin) => plugin.escapeValue!(escaped), value)
          : undefined
      );

      result = releaseBraces(result);

      if (cacheKey !== undefined) translationCache.set(cacheKey, result);
      return result;
    } catch (error) {
      handleError(error, `Translation error for key ${key}`);
      return key;
    }
  }

  const t = ((key: string, params?: TranslationParams) =>
    translate(String(key), params)) as TranslationFunction<TMessages>;

  function setLocale(locale: LocaleCode): void {
    if (!locale || typeof locale !== 'string') {
      throw new Error('[i18n] Invalid locale provided');
    }

    // Warn if neither the locale nor its base language exists in messages
    if (
      !localeChain(locale).some(candidate =>
        Object.prototype.hasOwnProperty.call(messages, candidate)
      )
    ) {
      if (typeof process !== 'undefined' && process.env?.NODE_ENV !== 'production') {
        console.warn(
          `[i18n] Locale '${locale}' not found in messages. Available locales: ${Object.keys(messages).join(', ')}`
        );
      }
    }

    if (locale !== currentLocale) {
      currentLocale = locale;
      translationCache.clear();
      notify();
    }
  }

  function addMessages(locale: LocaleCode, newMessages: DeepPartial<TMessages>): void {
    if (!locale || typeof locale !== 'string') {
      throw new Error('[i18n] Invalid locale provided');
    }

    if (!newMessages || typeof newMessages !== 'object') {
      throw new Error('[i18n] Invalid messages provided');
    }

    try {
      // Own catalogs only: locale codes such as `constructor` or `__proto__` must not resolve
      // to (or replace) Object.prototype members of the catalog map.
      const setCatalog = (catalog: TMessages): void => {
        Object.defineProperty(messages, locale, {
          value: catalog,
          writable: true,
          enumerable: true,
          configurable: true,
        });
      };
      if (!Object.prototype.hasOwnProperty.call(messages, locale)) {
        setCatalog({} as TMessages);
      }

      // Apply beforeLoad plugins
      let processedMessages = newMessages;
      for (const plugin of plugins) {
        if (plugin.beforeLoad) {
          try {
            const result: unknown = plugin.beforeLoad(locale, processedMessages as TMessages);
            settle(result, `Plugin ${plugin.name} beforeLoad`);
            // Validate plugin returns an object (a promise is not one: hooks are synchronous)
            if (
              !result ||
              typeof result !== 'object' ||
              Array.isArray(result) ||
              isThenable(result)
            ) {
              handleError(
                new Error(
                  `Plugin beforeLoad must return an object, got ${isThenable(result) ? 'a promise' : typeof result}`
                ),
                `Plugin ${plugin.name} beforeLoad validation`
              );
              // Skip invalid transformation
              continue;
            }
            processedMessages = result as DeepPartial<TMessages>;
          } catch (error) {
            handleError(error, `Plugin ${plugin.name} beforeLoad`);
          }
        }
      }

      setCatalog(
        deepMerge(
          messages[locale] as Record<string, unknown>,
          processedMessages as Record<string, unknown>
        ) as TMessages
      );

      // Apply afterLoad plugins
      for (const plugin of plugins) {
        if (plugin.afterLoad) {
          try {
            settle(plugin.afterLoad(locale, messages[locale]), `Plugin ${plugin.name} afterLoad`);
          } catch (error) {
            handleError(error, `Plugin ${plugin.name} afterLoad`);
          }
        }
      }

      translationCache.clear();
      // Lazily loaded catalogs must re-render subscribers (e.g. React) that show the
      // active locale; other locales do not change any visible text.
      if (lookupChain(currentLocale).includes(locale)) {
        notify();
      }
    } catch (error) {
      handleError(error, 'Error adding messages');
      throw error;
    }
  }

  function hasTranslation(
    key: TranslationKey<TMessages>,
    locale?: LocaleCode,
    options?: { exact?: boolean }
  ): boolean {
    const checkLocale = locale || currentLocale;
    // Same lookup as t(): the locale, its base languages, then the fallback locale chain.
    // `exact: true` checks only the given (or active) locale's own catalog.
    const locales = options?.exact ? [checkLocale] : lookupChain(checkLocale);
    return locales.some(candidate => getMessage(String(key), candidate) !== undefined);
  }

  function addPlugin(plugin: I18nPlugin<TMessages>): void {
    // Check for duplicate plugin names
    const existingIndex = plugins.findIndex(p => p.name === plugin.name);
    if (existingIndex !== -1) {
      if (typeof process !== 'undefined' && process.env?.NODE_ENV !== 'production') {
        console.warn(
          `[i18n] Plugin '${plugin.name}' already registered. Replacing existing plugin.`
        );
      }
      // Remove existing plugin first
      plugins.splice(existingIndex, 1);
    }

    plugins.push(plugin);
    if (plugin.format) {
      formatters.set(plugin.name, (value, format, locale) =>
        plugin.format!(value, format ?? '', locale ?? currentLocale)
      );
    }
    translationCache.clear();
    // Plugins change the visible text; UI bindings re-render on notifications.
    notify();
  }

  function removePlugin(pluginName: string): void {
    const index = plugins.findIndex(p => p.name === pluginName);
    if (index !== -1) {
      plugins.splice(index, 1);
      formatters.delete(pluginName);
      translationCache.clear();
      notify();
    }
  }

  function subscribe(listener: (locale: LocaleCode) => void): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
  }

  function formatNumber(value: number, format?: string): string {
    const formatter = formatters.get('number');
    if (!formatter) {
      throw new Error(
        '[i18n] Number formatter not available. Please add a plugin that provides number formatting.'
      );
    }
    return formatter(value, format, currentLocale);
  }

  function formatDate(value: Date, format?: string): string {
    const formatter = formatters.get('date');
    if (!formatter) {
      throw new Error(
        '[i18n] Date formatter not available. Please add a plugin that provides date formatting.'
      );
    }
    return formatter(value, format, currentLocale);
  }

  function formatRelativeTime(value: Date, baseDate: Date = new Date()): string {
    // Validate that value is a valid Date
    if (!(value instanceof Date) || isNaN(value.getTime())) {
      throw new Error('[i18n] Invalid date provided to formatRelativeTime');
    }
    // Validate that baseDate is a valid Date
    if (!(baseDate instanceof Date) || isNaN(baseDate.getTime())) {
      throw new Error('[i18n] Invalid base date provided to formatRelativeTime');
    }

    // Truncate and round the magnitude so a date d before the base reads like one d after it.
    const diffInSeconds = Math.trunc((value.getTime() - baseDate.getTime()) / 1000);
    const rtf = new Intl.RelativeTimeFormat(currentLocale, { numeric: 'auto' });

    // [unit, seconds in it, how many of it make the next larger unit (weeks do not add up to a month)]
    const units: Array<[Intl.RelativeTimeFormatUnit, number, number?]> = [
      ['year', 60 * 60 * 24 * 365],
      ['month', 60 * 60 * 24 * 30, 12],
      ['week', 60 * 60 * 24 * 7],
      ['day', 60 * 60 * 24, 7],
      ['hour', 60 * 60, 24],
      ['minute', 60, 60],
      ['second', 1],
    ];

    const sign = diffInSeconds < 0 ? -1 : 1;
    for (let i = 0; i < units.length; i++) {
      const [unit, secondsInUnit, perNextUnit] = units[i]!;
      if (Math.abs(diffInSeconds) >= secondsInUnit) {
        const amount = Math.round(Math.abs(diffInSeconds) / secondsInUnit);
        // Rounding up to a whole larger unit reads as that unit: "in 1 hour", not "in 60 minutes".
        if (perNextUnit !== undefined && amount >= perNextUnit) {
          return rtf.format(sign, units[i - 1]![0]);
        }
        return rtf.format(sign * amount, unit);
      }
    }

    return rtf.format(0, 'second');
  }

  return {
    get locale() {
      return currentLocale;
    },
    get fallbackLocale() {
      return fallbackLocale;
    },
    get messages() {
      return messages;
    },
    get revision() {
      return revision;
    },
    t,
    setLocale,
    getLocale: () => currentLocale,
    hasTranslation,
    addMessages,
    addPlugin,
    removePlugin,
    subscribe,
    formatNumber,
    formatDate,
    formatRelativeTime,
  };
}

/**
 * `locale` followed by its truncations (RFC 4647 lookup): `zh-Hant-TW` → `zh-Hant` → `zh`.
 * A trailing single-letter subtag (extension or private-use singleton) is dropped too.
 */
function localeChain(locale: LocaleCode): LocaleCode[] {
  const chain = [locale];
  let current = locale;
  for (;;) {
    let cut = Math.max(current.lastIndexOf('-'), current.lastIndexOf('_'));
    if (cut <= 0) break;
    current = current.slice(0, cut);
    cut = Math.max(current.lastIndexOf('-'), current.lastIndexOf('_'));
    if (cut > 0 && current.length - cut - 1 === 1) current = current.slice(0, cut);
    chain.push(current);
  }
  return chain;
}

/**
 * Cache key for translation params: every value that renders differently gets a different key
 * (`NaN`, `Infinity`, `-0` and `null` all serialize to the same JSON). Returns undefined for
 * values without a faithful encoding (objects, bigint, ...), which are then not cached.
 */
function paramsCacheKey(params: TranslationParams): string | undefined {
  const parts: string[] = [];
  for (const name of Object.keys(params).sort()) {
    const value: unknown = params[name];
    let encoded: string;
    if (typeof value === 'string') encoded = JSON.stringify(value);
    else if (typeof value === 'number') encoded = Object.is(value, -0) ? 'n-0' : `n${value}`;
    else if (typeof value === 'boolean' || value === null || value === undefined)
      encoded = String(value);
    else if (value instanceof Date) encoded = `d${value.getTime()}`;
    else return undefined;
    parts.push(`${JSON.stringify(name)}=${encoded}`);
  }
  return parts.join(',');
}
