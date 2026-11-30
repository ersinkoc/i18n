# @oxog/i18n-cli

Command-line tools for [@oxog/i18n](https://www.npmjs.com/package/@oxog/i18n): extract keys
from source code, validate and sync locale files, show statistics and compile catalogs.

## Installation

```bash
npm install -D @oxog/i18n-cli
npx oxog-i18n --help
npx oxog-i18n <command> --help   # options of one command
```

Patterns are globs relative to the current directory (`**/` also matches zero directories,
`{a,b}` alternatives are supported). `node_modules` is skipped unless the pattern names it.

## Commands

### `init`

```bash
npx oxog-i18n init [-f react|vue|svelte|vanilla] [-t]
```

Asks for the locales directory, default locale and additional locales, then writes the
locale files, `src/i18n.config.(ts|js)` (importing each catalog relative to the config
file) and, for TypeScript, `src/types/i18n.d.ts`.

### `extract`

```bash
npx oxog-i18n extract [options]

  -p, --pattern <pattern>   Source files (default: "src/**/*.{ts,tsx,js,jsx}")
  -o, --output <path>       Locale directory (default: "./src/locales")
  -l, --locales <locales>   Comma-separated locales (default: "en")
  --prune                   Remove keys that are no longer used in the source
```

Finds literal keys in `t('key')`, `i18n.t("key")`, `<T id="key">` and `<Trans id="key">`
(not `split(',')`, `import('./x')` and other calls that merely end in `t(`). Existing
translations are kept; new keys get a `[key]` placeholder. Keys that conflict with an
existing string (`user` vs `user.name`) or use `__proto__`/`constructor`/`prototype` are
skipped with a warning.

### `validate`

```bash
npx oxog-i18n validate [-p "./src/locales/**/*.json"] [-s en]
```

Compares every catalog with the source locale and lists missing and extra keys. Exits
with status 1 when issues are found, so it can gate CI and pre-commit hooks.

### `sync`

```bash
npx oxog-i18n sync [-s en] [-t es,fr] [-p ./src/locales]
```

Adds keys that are missing in the target catalogs (copied from the source), after asking
for confirmation per locale. Existing translations are not changed.

### `stats`

```bash
npx oxog-i18n stats [-p ./src/locales] [-f table|json]
```

Shows keys, words, characters and coverage per locale.

### `compile`

```bash
npx oxog-i18n compile [-i ./src/locales] [-o ./dist/locales] [-f json|js|mjs]
```

Writes minified catalogs (empty strings removed) and an `index` module that maps locale
names (including region tags such as `pt-BR`) to catalogs. `js` output is CommonJS.

## CI example

```json
{
  "scripts": {
    "i18n:extract": "oxog-i18n extract",
    "i18n:check": "oxog-i18n validate"
  }
}
```

```yaml
- run: npm ci
- run: npm run i18n:check
```

## License

MIT © Ersin Koç
