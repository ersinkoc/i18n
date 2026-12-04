# @oxog/i18n

A small, dependency-free and framework-agnostic internationalization library with
TypeScript key checking, CLDR plural rules, fallback locales and an optional ICU
MessageFormat plugin.

## Installation

```bash
npm install @oxog/i18n
```

Ships ESM and CommonJS builds with matching type declarations. Node.js 18+ and modern
browsers (it relies on `Intl.PluralRules`, `Intl.NumberFormat` and `structuredClone`).

## Quick start

```ts
import { createI18n } from '@oxog/i18n';

const i18n = createI18n({
  locale: 'en',
  fallbackLocale: 'en',
  messages: {
    en: { greeting: 'Hello, {{name}}!', messages: { welcome: 'Welcome to our app' } },
    es: { greeting: '¡Hola, {{name}}!', messages: { welcome: 'Bienvenido a nuestra aplicación' } },
  },
});

i18n.t('greeting', { name: 'World' }); // "Hello, World!"
i18n.t('messages.welcome');            // "Welcome to our app"

i18n.setLocale('es');
i18n.t('greeting', { name: 'Mundo' }); // "¡Hola, Mundo!"
```

## Options

| Option | Description |
| --- | --- |
| `locale` | Active locale (required). |
| `fallbackLocale` | Catalog used when a key is missing in the active locale and its base languages. |
| `messages` | `{ [locale]: catalog }`; catalogs may nest objects (`user.profile.title`). |
| `plugins` | Plugins such as `icuPlugin` or `markdownPlugin`. |
| `pluralizationRules` | Custom rules per locale or language, e.g. `{ ar: count => ... }`. |
| `formats` | Named `Intl.NumberFormat` / `Intl.DateTimeFormat` options: `{{value:number}}` uses `default`, `{{value:number:percent}}` / `{{value:date:short}}` a named one. |
| `warnOnMissingTranslations` | Log missing keys outside production. |
| `onError` | Called with errors from plugins, formatters and listeners. |

Errors thrown by plugins, formatters and `subscribe` listeners (or promises they return that
reject) do not reach `t()` / `setLocale()`: they go to `onError`. Without an `onError` handler,
and for an error thrown by `onError` itself, they are logged with `console.error` (prefixed
`[i18n]`); with a handler they are also logged outside production.

Keys are looked up BCP 47 style: the active locale, then its base languages
(`zh-Hant-TW` → `zh-Hant` → `zh`, `en-US` → `en`), then `fallbackLocale` and its base
languages. So `locale: 'en-US'` works with an `en` catalog, and `pt-BR` uses `pt` before
the fallback. A missing key returns the key itself. Lookups only use own string values: nested groups,
`constructor`, `toString` and other `Object.prototype` members are never returned as
translations, and `__proto__` keys in loaded JSON cannot modify `Object.prototype`.

## Interpolation

`{{name}}` placeholders are replaced with the matching parameter; unknown placeholders are
left as they are. `t()` returns plain text and does not escape HTML: render it as text (React
does) or escape it before inserting it as HTML.

## Pluralization

Pass `count` and group the forms under the key. Categories follow the CLDR rules of the
catalog's language via `Intl.PluralRules` (`zero`, `one`, `two`, `few`, `many`, `other`), so
Russian, Polish, Arabic, Welsh and every other language select the right form. An explicit
`zero` form is used for `count: 0` when present, and `other` is the last resort.

```ts
const i18n = createI18n({
  locale: 'ru',
  messages: {
    ru: { apples: { one: '{{count}} яблоко', few: '{{count}} яблока', many: '{{count}} яблок', other: '{{count}} яблока' } },
  },
});
i18n.t('apples', { count: 21 }); // "21 яблоко"
i18n.t('apples', { count: 5 });  // "5 яблок"
```

When the text comes from the fallback catalog, the fallback language's rules are used.

## ICU MessageFormat plugin

```ts
import { createI18n, icuPlugin } from '@oxog/i18n';

const i18n = createI18n({
  locale: 'en',
  plugins: [icuPlugin],
  messages: {
    en: { inbox: 'Hello, {name}! You have {count, plural, =0 {no messages} one {# message} other {# messages}}.' },
  },
});

i18n.t('inbox', { name: 'Ada', count: 2 }); // "Hello, Ada! You have 2 messages."
```

Supports named arguments, `plural`/`selectordinal` with exact selectors and `offset`, and
nested `select`. `{{name}}` interpolation keeps working.

## Instance API

- `t(key, params?)` – translate.
- `setLocale(locale)`, `getLocale()`, `locale`, `fallbackLocale`.
- `hasTranslation(key, locale?, { exact }?)` – whether `t()` finds a string for the key in
  `locale` (default: the active locale), following the same lookup chain (base languages,
  then the fallback locale). `{ exact: true }` checks only that locale's own catalog.
- `addMessages(locale, messages)` – deep-merge messages (e.g. after a lazy `import()`).
- `subscribe(listener)` – called after a locale switch, after `addMessages()` for a locale
  in the lookup chain, and after `addPlugin()` / `removePlugin()`; returns an unsubscribe
  function. `revision` increments on each
  such change.
- `addPlugin(plugin)`, `removePlugin(name)`.
- `formatNumber(value, format?)`, `formatDate(date, format?)`, `formatRelativeTime(date, base?)`.

## TypeScript

Catalog types may be inferred, declared as `type`s or plain `interface`s, and nested:

```ts
interface MessageSchema {
  greeting: string;
  user: { profile: { title: string; description: string } };
}

const i18n = createI18n<MessageSchema>({ locale: 'en', messages: { en: { /* ... */ } as MessageSchema } });

i18n.t('greeting');           // ✅
i18n.t('user.profile.title'); // ✅
i18n.t('invalid.key');        // ❌ type error
```

With `as const` catalogs, placeholders become required parameters
(`'Hi {{name}}'` requires `{ name }`, `{{n:number}}` requires a number).

## License

MIT © Ersin Koç
