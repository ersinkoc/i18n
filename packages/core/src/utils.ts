import type { TranslationParams, TranslationValue } from './types';

/**
 * Replaces `{{name}}` / `{{name:format}}` placeholders with `params`. When `escape` is given
 * (e.g. by a plugin that produces HTML), every inserted value is passed through it.
 */
export function interpolate(
  template: string,
  params: TranslationParams,
  formatters?: Map<string, (value: TranslationValue, format?: string, locale?: string) => string>,
  locale?: string,
  escape?: (value: string) => string
): string {
  if (typeof template !== 'string') {
    return String(template);
  }

  try {
    return template.replace(/\{\{([^}]+)\}\}/g, (match, key) => {
      const replacement = replacePlaceholder(key);
      if (replacement === undefined) return match;
      return escape ? escape(replacement) : replacement;
    });
  } catch (error) {
    if (typeof process !== 'undefined' && process.env?.NODE_ENV !== 'production') {
      console.error('[i18n] Template interpolation error:', error);
    }
    return template;
  }

  function replacePlaceholder(key: string): string | undefined {
    try {
      const [paramKey, format] = key
        .trim()
        .split(':')
        .map((s: string) => s.trim());

      if (!Object.prototype.hasOwnProperty.call(params, paramKey)) {
        if (typeof process !== 'undefined' && process.env?.NODE_ENV !== 'production') {
          console.warn(`[i18n] Missing translation parameter: ${paramKey}`);
        }
        return undefined; // Keep the original placeholder for missing parameters
      }

      const value = params[paramKey];

      if (format && formatters?.has(format)) {
        try {
          const formatter = formatters.get(format);
          if (!formatter) {
            return String(value);
          }
          const formatted = formatter(
            value,
            key.includes(':') ? key.split(':').slice(1).join(':') : undefined,
            locale
          );
          // Validate formatter returns a string
          if (typeof formatted !== 'string') {
            if (typeof process !== 'undefined' && process.env?.NODE_ENV !== 'production') {
              console.error(
                `[i18n] Formatter '${format}' must return a string, got ${typeof formatted}`
              );
            }
            return String(value);
          }
          return formatted;
        } catch (error) {
          if (typeof process !== 'undefined' && process.env?.NODE_ENV !== 'production') {
            console.error(`[i18n] Formatter error for ${format}:`, error);
          }
          return String(value);
        }
      }

      if (value === null || value === undefined) {
        return '';
      }

      if (value instanceof Date) {
        // Use the provided locale parameter for locale-aware formatting
        return value.toLocaleDateString(locale || 'en-US', {
          year: 'numeric',
          month: '2-digit',
          day: '2-digit',
        });
      }

      return String(value);
    } catch (error) {
      if (typeof process !== 'undefined' && process.env?.NODE_ENV !== 'production') {
        console.error('[i18n] Parameter interpolation error:', error);
      }
      return undefined;
    }
  }
}

export function deepMerge<T extends object>(target: T, source: Partial<T>): T {
  if (!target || typeof target !== 'object') {
    throw new Error('[i18n] Invalid target for deepMerge');
  }

  if (!source || typeof source !== 'object') {
    return target;
  }

  try {
    const result: Record<string, unknown> = { ...(target as Record<string, unknown>) };

    for (const key in source) {
      // SECURITY: Protect against prototype pollution. Only `__proto__` is dangerous here
      // (assigning it replaces the result's prototype); `constructor` and `prototype` are
      // ordinary message keys on the fresh result object.
      if (key === '__proto__') {
        if (typeof process !== 'undefined' && process.env?.NODE_ENV !== 'production') {
          console.warn(`[i18n] Blocked attempt to set dangerous property: ${key}`);
        }
        continue;
      }

      // Only process own properties (not inherited ones)
      if (!Object.prototype.hasOwnProperty.call(source, key)) {
        continue;
      }

      const value: unknown = source[key];
      if (value !== undefined) {
        if (
          typeof value === 'object' &&
          value !== null &&
          !Array.isArray(value) &&
          !(value instanceof Date)
        ) {
          // Never merge into an inherited member such as `constructor`.
          const existing = Object.prototype.hasOwnProperty.call(result, key)
            ? result[key]
            : undefined;
          result[key] = deepMerge(
            existing && typeof existing === 'object' ? (existing as object) : {},
            value as Partial<object>
          );
        } else {
          result[key] = value;
        }
      }
    }

    return result as T;
  } catch (error) {
    if (typeof process !== 'undefined' && process.env?.NODE_ENV !== 'production') {
      console.error('[i18n] DeepMerge error:', error);
    }
    return target;
  }
}

export function getNestedValue<T>(obj: Record<string, unknown>, path: string): T | undefined {
  if (!obj || typeof obj !== 'object' || !path || typeof path !== 'string') {
    return undefined;
  }

  try {
    const keys = path.split('.');
    let current: unknown = obj;

    for (const key of keys) {
      if (
        current &&
        typeof current === 'object' &&
        Object.prototype.hasOwnProperty.call(current, key)
      ) {
        current = (current as Record<string, unknown>)[key];
      } else {
        return undefined;
      }
    }

    return current as T;
  } catch (error) {
    if (typeof process !== 'undefined' && process.env?.NODE_ENV !== 'production') {
      console.error('[i18n] getNestedValue error:', error);
    }
    return undefined;
  }
}

export interface CacheOptions {
  maxSize?: number;
}

export function createCache<T>(options?: CacheOptions): {
  get: (key: string) => T | undefined;
  set: (key: string, value: T) => void;
  clear: () => void;
  size: () => number;
} {
  const cache = new Map<string, T>();
  const maxSize = options?.maxSize ?? 1000; // Default to 1000 entries

  return {
    get: (key: string) => {
      const value = cache.get(key);
      if (value !== undefined) {
        // LRU: Move to end by deleting and re-adding
        cache.delete(key);
        cache.set(key, value);
      }
      return value;
    },
    set: (key: string, value: T) => {
      // If key exists, delete it first (will re-add at end)
      if (cache.has(key)) {
        cache.delete(key);
      } else if (cache.size >= maxSize) {
        // Remove oldest entry (first entry in Map)
        const firstKey = cache.keys().next().value;
        if (firstKey !== undefined) {
          cache.delete(firstKey);
        }
      }
      cache.set(key, value);
    },
    clear: () => cache.clear(),
    size: () => cache.size,
  };
}

/**
 * @deprecated Kept for backwards compatibility. Plural categories are now resolved with
 * `Intl.PluralRules` (CLDR), which covers every locale; these hand-written rules are no
 * longer used by `getPluralForm` or `createI18n`.
 */
export const defaultPluralRules: Record<string, (count: number) => string> = {
  en: (count: number) => {
    if (count === 0) return 'zero';
    if (count === 1) return 'one';
    return 'other';
  },
  es: (count: number) => {
    if (count === 0) return 'zero';
    if (count === 1) return 'one';
    return 'other';
  },
  fr: (count: number) => {
    if (count === 0 || count === 1) return 'one';
    return 'other';
  },
  de: (count: number) => {
    if (count === 1) return 'one';
    return 'other';
  },
  ja: () => 'other',
  ko: () => 'other',
  zh: () => 'other',
};

const pluralRulesCache = new Map<string, Intl.PluralRules>();

function pluralRulesFor(locale: string): Intl.PluralRules {
  let rules = pluralRulesCache.get(locale);
  if (!rules) {
    try {
      const tag = locale.replace(/_/g, '-');
      // Unsupported locales use English rules instead of the runtime's default locale,
      // so results do not depend on the machine the code runs on.
      rules = new Intl.PluralRules(
        Intl.PluralRules.supportedLocalesOf(tag).length > 0 ? tag : 'en'
      );
    } catch {
      rules = new Intl.PluralRules('en');
    }
    pluralRulesCache.set(locale, rules);
  }
  return rules;
}

/**
 * Returns the CLDR plural category (`zero`, `one`, `two`, `few`, `many` or `other`)
 * for `count` in `locale`.
 *
 * Custom rules are looked up by the exact locale first and then by its language
 * subtag (`pt-BR` → `pt`); otherwise `Intl.PluralRules` decides.
 */
export function getPluralForm(
  locale: string,
  count: number,
  customRules?: Record<string, (count: number) => string>
): string {
  if (customRules) {
    const language = locale.split(/[-_]/)[0];
    const rule = Object.prototype.hasOwnProperty.call(customRules, locale)
      ? customRules[locale]
      : Object.prototype.hasOwnProperty.call(customRules, language)
        ? customRules[language]
        : undefined;
    if (typeof rule === 'function') return rule(count);
  }
  return pluralRulesFor(locale).select(count);
}

/**
 * Marks the braces of a value a plugin inserts into a message, so the `{{name}}`
 * interpolation that runs afterwards never treats text from a parameter value as a
 * placeholder. {@link releaseBraces} removes the marks once interpolation is done.
 * @internal
 */
export function guardBraces(value: string): string {
  return value.replace(/\{/g, '{\uE000');
}

/** Removes the marks {@link guardBraces} added. @internal */
export function releaseBraces(text: string): string {
  return text.replace(/\{\uE000/g, '{');
}
