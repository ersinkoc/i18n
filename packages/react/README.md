# @oxog/i18n-react

React bindings for [@oxog/i18n](https://www.npmjs.com/package/@oxog/i18n): a context provider,
hooks and components that re-render when the locale changes or when messages are loaded later.

## Installation

```bash
npm install @oxog/i18n @oxog/i18n-react
```

React 18 or newer is required. The bundle carries a `'use client'` directive, so it can be
imported from Next.js App Router client components and layouts.

## Quick start

```tsx
import { createI18n } from '@oxog/i18n';
import { I18nProvider, Trans, useTranslation } from '@oxog/i18n-react';

const i18n = createI18n({
  locale: 'en',
  messages: {
    en: { greeting: 'Hello, {{name}}!', description: 'Welcome to <bold>React</bold> i18n' },
    es: { greeting: '¡Hola, {{name}}!', description: 'Bienvenido a <bold>React</bold> i18n' },
  },
});

function App() {
  return (
    <I18nProvider i18n={i18n}>
      <MyComponent />
    </I18nProvider>
  );
}

function MyComponent() {
  const { t, locale, setLocale } = useTranslation();
  return (
    <div>
      <h1>{t('greeting', { name: 'World' })}</h1>
      <Trans id="description" components={{ bold: <strong /> }} />
      <button onClick={() => setLocale(locale === 'en' ? 'es' : 'en')}>Switch language</button>
    </div>
  );
}
```

## API

### `<I18nProvider i18n={instance}>`

Makes an instance created with `createI18n()` available to the hooks and components below.
Create the instance once, outside components.

### `useTranslation(namespace?)`

Returns `{ t, locale, setLocale, formatNumber, formatDate, formatRelativeTime }`.

- `t` gets a new identity whenever the visible text changes (locale switch or
  `i18n.addMessages()` for the active/fallback locale), so `memo` children and effects that
  depend on `t` update too.
- `useTranslation('feature')` prefixes keys: `t('title')` translates `feature.title`.
- Pass your catalog type for checked keys: `useTranslation<AppMessages>()`.

### `useI18n()`, `useLocale()`, `useHasTranslation()`, `useI18nContext()`

`useI18n()` returns the instance and subscribes the component to changes; `useLocale()`
returns `[locale, setLocale]`; `useHasTranslation()` returns `(key, locale?) => boolean`.

### `<T id values? as? className? />`

Renders a translated string inside a `<span>` (or the element given by `as`). Other HTML
attributes (`title`, `role`, `aria-*`, `data-*`) are forwarded.

### `<Trans id values? components? as? />`

Renders a translation that contains tags. Tags are matched to `components` by name or
index: `'Read <0>the docs</0>'` with `components={{ 0: <a href="/docs" /> }}`, or
`<bold>…</bold>` with `components={{ bold: <strong /> }}`. Tags without a matching component
are rendered as text.

Interpolated `values` are always rendered as text: a value such as `"<0>x</0>"` or
`"<img src=x>"` is neither turned into a component nor parsed as HTML.

### `<NumberFormat>`, `<DateFormat>`, `<RelativeTime>`

Format numbers, dates (Date, timestamp or ISO string) and relative times with the active
locale; the formats come from `createI18n({ formats })`.

## Loading messages later

```tsx
async function loadGerman() {
  const { default: de } = await import('./locales/de.json');
  i18n.addMessages('de', de);
  i18n.setLocale('de');
}
```

Components re-render after `addMessages()` for the active locale, so messages can also be
added after the first render. There is no Suspense integration: render a fallback yourself
while the import is pending.

## Server-side rendering

The provider reads the instance synchronously (`useSyncExternalStore` with the same server
and client snapshot), so the server markup matches the first client render as long as the
client instance is created with the same locale and messages as on the server.

## License

MIT © Ersin Koç
