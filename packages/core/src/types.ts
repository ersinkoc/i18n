export type LocaleCode = string;

export type TranslationValue = string | number | boolean | Date | null | undefined;

export type TranslationParams = Record<string, TranslationValue>;

export type ParseKeys<T> = T extends `${infer _Start}{{${infer Param}}}${infer Rest}`
  ? Param extends `${infer Key}:${infer Type}`
    ? {
        [K in Key]: Type extends 'number'
          ? number
          : Type extends 'boolean'
            ? boolean
            : Type extends 'date'
              ? Date
              : string;
      } & ParseKeys<Rest>
    : { [K in Param]: TranslationValue } & ParseKeys<Rest>
  : object;

/**
 * Shape of a translation catalog: string messages, optionally grouped in nested objects
 * (`{ user: { profile: { title: '...' } } }`) or plural groups (`{ items: { one, other } }`).
 */
export interface MessageTree {
  [key: string]: string | MessageTree;
}

/**
 * Default (untyped) message catalog type. Typed catalogs may be any object type,
 * including plain `interface`s without an index signature.
 */
export type Messages = MessageTree;

type PrevDepth = [never, 0, 1, 2, 3, 4, 5, 6, 7, 8];

type JoinKey<K extends string, P> = P extends string ? `${K}.${P}` : never;

/**
 * Dotted translation keys of a catalog: leaf keys (`'user.profile.title'`) and the keys
 * of nested groups (`'items'`, used for plural groups such as `{ items: { one, other } }`).
 * Catalogs with a string index signature accept any string key.
 */
export type TranslationKey<T, Depth extends number = 8> = [Depth] extends [never]
  ? never
  : T extends string
    ? never
    : string extends keyof T
      ? string
      : {
          [K in keyof T & string]: NonNullable<T[K]> extends string
            ? K
            : NonNullable<T[K]> extends object
              ? K | JoinKey<K, TranslationKey<NonNullable<T[K]>, PrevDepth[Depth]>>
              : never;
        }[keyof T & string];

/** Type of the catalog entry at a dotted key. */
export type TranslationValueAt<T, P extends string> = P extends keyof T
  ? T[P]
  : P extends `${infer Head}.${infer Rest}`
    ? Head extends keyof T
      ? TranslationValueAt<NonNullable<T[Head]>, Rest>
      : unknown
    : unknown;

type TranslationArgs<V> = V extends string
  ? keyof ParseKeys<V> extends never
    ? [params?: TranslationParams]
    : [params: ParseKeys<V> & TranslationParams]
  : [params?: TranslationParams];

export type TranslationFunction<TMessages extends object = Messages> = <
  TKey extends TranslationKey<TMessages>,
>(
  key: TKey,
  ...args: TranslationArgs<TranslationValueAt<TMessages, TKey>>
) => string;

export type LocaleMessages<TMessages extends object = Messages> = Record<LocaleCode, TMessages>;

/** Recursive `Partial`, used for incremental catalogs passed to `addMessages`. */
export type DeepPartial<T> = T extends string ? T : { [K in keyof T]?: DeepPartial<T[K]> };

export interface I18nPlugin<TMessages extends object = Messages> {
  name: string;
  /** The optional message locale identifies the catalog that supplied the text after fallback. */
  transform?: (
    key: string,
    value: string,
    params: TranslationParams,
    locale: LocaleCode,
    messageLocale?: LocaleCode
  ) => string;
  beforeLoad?: (locale: LocaleCode, messages: TMessages) => TMessages;
  afterLoad?: (locale: LocaleCode, messages: TMessages) => void;
  format?: (value: TranslationValue, format: string, locale: LocaleCode) => string;
  /**
   * Escapes every value inserted by `{{placeholder}}` interpolation. Plugins whose
   * `transform` produces HTML (such as `markdownPlugin`) set it so parameters cannot inject
   * markup into that HTML.
   */
  escapeValue?: (value: string) => string;
}

export interface I18nConfig<TMessages extends object = Messages> {
  locale: LocaleCode;
  fallbackLocale?: LocaleCode;
  messages: LocaleMessages<TMessages>;
  plugins?: I18nPlugin<TMessages>[];
  warnOnMissingTranslations?: boolean;
  /**
   * Custom plural rules keyed by locale or language (`'pt-BR'` or `'pt'`). They take
   * precedence over the built-in CLDR rules (`Intl.PluralRules`) for those locales only.
   */
  pluralizationRules?: Record<LocaleCode, (count: number) => string>;
  formats?: {
    number?: Record<string, Intl.NumberFormatOptions>;
    date?: Record<string, Intl.DateTimeFormatOptions>;
  };
  onError?: (error: Error, context: string) => void;
}

export interface I18nInstance<TMessages extends object = Messages> {
  readonly locale: LocaleCode;
  readonly fallbackLocale?: LocaleCode;
  readonly messages: LocaleMessages<TMessages>;
  readonly t: TranslationFunction<TMessages>;
  /**
   * Incremented whenever the visible translations change (locale switch, messages added
   * for a locale in the lookup chain, plugin added or removed). Useful as a snapshot for UI
   * bindings.
   */
  readonly revision?: number;

  setLocale(locale: LocaleCode): void;
  getLocale(): LocaleCode;
  /**
   * Whether `t()` finds a string for `key` in `locale` (default: the active locale), following
   * the same lookup chain: the locale, its base languages (`en-US` → `en`), then
   * `fallbackLocale` and its base languages. Pass `{ exact: true }` to check only that
   * locale's own catalog (e.g. to list keys still missing from a translation).
   */
  hasTranslation(
    key: TranslationKey<TMessages>,
    locale?: LocaleCode,
    options?: { exact?: boolean }
  ): boolean;
  addMessages(locale: LocaleCode, messages: DeepPartial<TMessages>): void;
  addPlugin(plugin: I18nPlugin<TMessages>): void;
  removePlugin(pluginName: string): void;

  formatNumber(value: number, format?: string): string;
  formatDate(value: Date, format?: string): string;
  formatRelativeTime(value: Date, baseDate?: Date): string;

  /**
   * Subscribes to translation changes: called with the active locale after `setLocale`
   * switches locale, after `addMessages` adds messages for a locale in the lookup chain
   * (the active locale, its base languages, the fallback locale and its base languages) and
   * after `addPlugin` / `removePlugin`.
   */
  subscribe(listener: (locale: LocaleCode) => void): () => void;
}

export type ExtractTranslationKeys<T> = TranslationKey<T>;

export type ExtractTranslationParams<TMessages extends object, TKey extends string> =
  TranslationValueAt<TMessages, TKey> extends infer V
    ? V extends string
      ? ParseKeys<V> & TranslationParams
      : TranslationParams
    : TranslationParams;
