# @oxog/i18n

## [Unreleased]

### Fixed

- `markdownPlugin` checked link URLs before `{{params}}` were inserted, so
  `'[my site]({{url}})'` with `url: 'javascript:alert(1)'` produced a `javascript:` link
  (XSS). Parameters in link URLs are now inserted (raw values, without formatters) before
  the URL is checked, and whitespace or control characters inside the scheme
  (`java\tscript:`) no longer bypass the check.
- Placeholders ignored the configured `formats`: `{{n:number}}` did not use
  `formats.number.default`, and named formats (`{{n:number:percent}}`,
  `{{d:date:short}}`) were never found. They now resolve like `formatNumber(n, 'percent')`.
- `t()` could return the text of an earlier call with other parameter values: the cache key
  was built with `JSON.stringify`, which writes `NaN`, `Infinity` and `null` the same way
  (`t('v', { n: null })` followed by `t('v', { n: NaN })` returned `"Value: "`). Parameters
  that cannot be keyed exactly are no longer cached.

## 0.2.0 - 2026-11-30

All four packages (`@oxog/i18n`, `@oxog/i18n-react`, `@oxog/i18n-vite`, `@oxog/i18n-cli`)
are now released together with one version. This release includes the unpublished 0.1.3
changes (ICU MessageFormat plugin rewrite).

### Fixed

- Plural forms are selected with the CLDR rules of each language (`Intl.PluralRules`).
  Before, only `en`, `es`, `fr`, `de`, `ja`, `ko` and `zh` had rules and every other locale
  (including `en-US`, `fr-CA`, `ru`, `pl`, `ar`, `cy`) used the English rules, so
  `ru` 5 → "5 яблока" instead of "5 яблок".
- `t('items', { count: 0 })` with only `one`/`other` forms returned `"[object Object]"`;
  it now falls back to `other`. A missing CLDR category also falls back to `other`.
- Plural messages taken from the fallback catalog use the fallback language's rules, and a
  plain message in the active locale wins over fallback plural forms.
- `pluralizationRules` for one locale no longer breaks all other locales (they lost the
  default rules and returned the key); custom rules also match by language (`pt` for `pt-BR`).
- A key that points to a nested group (`t('user')`) returned `"[object Object]"`; it is now
  treated as missing and returns the key.
- `t('constructor')`, `t('user.toString')`, `hasTranslation('toString')` and placeholders
  such as `{{constructor}}` resolved `Object.prototype` members (e.g. returned
  `"function Object() { [native code] }"`). Only own string values are used now.
- `markdownPlugin` output is HTML, but `{{params}}` were inserted unescaped, so a value like
  `<img src=x onerror=...>` was injected into that HTML (XSS). Values are now HTML-escaped
  through the new plugin hook `escapeValue`.
- TypeScript: nested catalogs, plain `interface` schemas and dotted keys
  (`t('user.profile.title')`) were rejected by the types, so the README examples did not
  compile. `Messages` is now a nested `MessageTree`, keys are checked as dotted paths, and
  ESM consumers get their own declaration file (`index.d.mts`).

### Added

- `subscribe()` listeners are also notified, and the new `revision` counter increments,
  when `addMessages()` adds messages for the active or fallback locale (lazy loading).
- Plugin hook `escapeValue(value)` for plugins that produce HTML.
- Exported types `MessageTree`, `TranslationKey`, `TranslationValueAt`, `DeepPartial`.
- ICU MessageFormat plugin (from 0.1.3): named arguments, `plural`/`selectordinal` with
  exact selectors and `offset`, nested `select`, plural categories of the message's
  language including fallback messages.

### Changed

- `getPluralForm()` returns CLDR categories: `getPluralForm('en', 0)` is now `'other'`
  (was `'zero'`). `t()` still uses an explicit `zero` form for `count: 0` when present.
  Unsupported locales use English rules.
- `defaultPluralRules` is deprecated and no longer used.
- The `I18nPlugin.transform` key parameter is typed as `string`.
- `package.json` `exports` split `import`/`require` conditions with their own `types`.
