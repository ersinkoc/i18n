# @oxog/i18n-vite

## 0.2.4

### Patch Changes

- Updated dependencies [754657a]
  - @oxog/i18n@0.2.4

## 0.2.3

### Patch Changes

- Updated dependencies [324bd24]
- Updated dependencies [41cbb8a]
- Updated dependencies [26d6434]
  - @oxog/i18n@0.2.3

## 0.2.2

### Patch Changes

- 706301d: Documentation: the README's "Generated types" example did not compile. It used an `en`
  catalog it never imported, and a catalog from `virtual:i18n/locales/en` (typed as the
  generic `MessageTree`) is rejected by `createI18n<TranslationSchema>`. The example now
  imports the catalog as a JSON module and says why. Every README example of the four
  packages is now run or type-checked by the test suites.
  - @oxog/i18n@0.2.2

## 0.2.1

### Patch Changes

- Updated dependencies
  - @oxog/i18n@0.2.1

## 0.2.0 - 2026-11-30

Released together with `@oxog/i18n` 0.2.0.

### Fixed

- `include`/`exclude` globs never matched Vite's absolute module ids (and `**` and `{a,b}`
  were translated incorrectly), so the transform never ran. Ids are now matched relative to
  the Vite root with normalized separators (Windows paths included).
- HMR never fired: the changed file (absolute path) was compared with the raw `localesDir`
  option (`./src/locales`). `localesDir` is now resolved against the Vite root.
- Type generation searched relative to `process.cwd()` instead of the Vite root, broke on
  Windows separators, swallowed JSON errors, and wrote declarations that referenced an
  undefined `TranslationWithParams` type and augmented `@oxog/i18n-react` (a compile error
  when that package is not installed).
- The transform prepended a comment and returned an empty source map, shifting every line;
  it now appends the comment and keeps existing source maps (`map: null`).
- The README's `import i18n from '@oxog/i18n-vite'` failed: there was no default export.

### Added

- Virtual modules described in the README: `virtual:i18n/locales/<locale>`,
  `virtual:i18n/locales/<locale>/<namespace>`, `virtual:i18n/config` (`locales`,
  `defaultLocale`) and `virtual:i18n/utils` (`loadLocale`, `loadAllLocales`,
  `isLocaleLoaded`), with ambient types in `@oxog/i18n-vite/client`.
- Options `defaultLocale` and `localeDir` (alias of `localesDir`).

### Changed

- `optimize` now defaults to `false`: it strips keys that are not literal `t('…')` calls
  (dynamic keys, `useTranslation(namespace)` prefixes) from emitted locale assets. It was
  effectively inactive before because the transform never matched.
- Generated types are `export interface TranslationSchema` (alias `Messages`) with `string`
  values instead of per-value literal types, so other locales' catalogs fit the schema.
- `package.json` `exports` split `import`/`require` conditions with their own `types`.
