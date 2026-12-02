# @oxog/i18n-vite

Vite plugin for [@oxog/i18n](https://www.npmjs.com/package/@oxog/i18n): virtual modules for
locale catalogs, a full reload when a catalog changes, and a generated TypeScript schema.

## Installation

```bash
npm install -D @oxog/i18n-vite
```

## Quick start

```ts
// vite.config.ts
import { defineConfig } from 'vite';
import i18n from '@oxog/i18n-vite'; // or: import { i18nPlugin } from '@oxog/i18n-vite'

export default defineConfig({
  plugins: [i18n({ localesDir: './src/locales', defaultLocale: 'en' })],
});
```

Catalogs live in `localesDir` as `<locale>.json` (and optionally `<locale>/<namespace>.json`).

## Options

| Option | Default | Description |
| --- | --- | --- |
| `localesDir` (alias `localeDir`) | `'./src/locales'` | Catalog directory, resolved against the Vite root. |
| `defaultLocale` | `'en'` | Exported by `virtual:i18n/config`. |
| `typescript.generate` | `true` | Write a schema type on start and when a catalog changes. |
| `typescript.outputFile` | `'./src/types/i18n.d.ts'` | Where the schema is written (relative to the root). |
| `hmr` | `true` | Reload the page when a catalog in `localesDir` changes. |
| `optimize` | `false` | Strip unused keys from emitted locale JSON assets (see below). |
| `include` / `exclude` | `['src/**/*.{ts,tsx,js,jsx}']` / `['node_modules/**']` | Modules scanned for keys when `optimize` is on (root-relative globs). |

## Virtual modules

```ts
import en from 'virtual:i18n/locales/en';             // src/locales/en.json
import authEn from 'virtual:i18n/locales/en/auth';    // src/locales/en/auth.json
import { locales, defaultLocale } from 'virtual:i18n/config';
import { loadLocale, loadAllLocales, isLocaleLoaded } from 'virtual:i18n/utils';

import { createI18n } from '@oxog/i18n';

const i18n = createI18n({ locale: defaultLocale, messages: { en } });

export async function changeLocale(locale: string) {
  i18n.addMessages(locale, await loadLocale(locale)); // lazy chunk per locale
  i18n.setLocale(locale);
}
```

`locales` lists the catalogs found in `localesDir`; `loadLocale()` imports a locale as a
separate chunk. Ids are limited to `<locale>` and `<locale>/<namespace>` (no `..`).

For TypeScript, reference the declarations once, e.g. in `src/vite-env.d.ts`:

```ts
/// <reference types="@oxog/i18n-vite/client" />
```

## Generated types

With `typescript.generate`, the plugin writes `TranslationSchema` (alias `Messages`) from the
`en` catalog (or the first catalog), with `string` values:

```ts
import { createI18n } from '@oxog/i18n';
import en from './locales/en.json';
import type { TranslationSchema } from './types/i18n';

const i18n = createI18n<TranslationSchema>({ locale: 'en', messages: { en } });
i18n.t('user.profile.title'); // keys are checked
```

The catalog is imported as a JSON module here (`resolveJsonModule`, on in Vite's TypeScript
templates): `virtual:i18n/locales/*` modules are typed as the generic `MessageTree`, which
`createI18n<TranslationSchema>` does not accept without `as unknown as TranslationSchema`.

Invalid JSON fails the build start with the file name and parser message.

## HMR

When a JSON file inside `localesDir` changes, the plugin regenerates the schema, invalidates
the virtual modules and triggers a full page reload (an i18n instance usually captures the
catalogs at startup). Catalogs imported directly as JSON modules use Vite's normal HMR.

## Bundle optimization (opt-in)

With `optimize: true`, production builds annotate each module with the literal keys it uses
(`t('a.b')`, `<T id="a.b" />`) and remove other keys from emitted JSON **assets** whose
file name contains `locales`. Keys built at runtime or prefixed with
`useTranslation('namespace')` are not detected and would be removed, so only enable it when
every key is a literal. Virtual and imported JSON modules are not modified.

## License

MIT © Ersin Koç
