# @oxog/i18n

Lightweight, dependency-free i18n for TypeScript and JavaScript, published as four packages
that share one version:

| Package | Description |
| --- | --- |
| [`@oxog/i18n`](./packages/core) | Core: typed `t()`, CLDR plurals, fallback locale, ICU plugin. |
| [`@oxog/i18n-react`](./packages/react) | React provider, hooks, `<T>` and `<Trans>`. |
| [`@oxog/i18n-vite`](./packages/vite-plugin) | Vite plugin: virtual locale modules, HMR reload, generated types. |
| [`@oxog/i18n-cli`](./packages/cli) | `oxog-i18n` CLI: extract, validate, sync, stats, compile. |

## Quick start

```bash
npm install @oxog/i18n @oxog/i18n-react
```

```ts
import { createI18n } from '@oxog/i18n';

const i18n = createI18n({
  locale: 'en',
  messages: {
    en: {
      greeting: 'Hello {{name}}!',
      items: { count: { zero: 'No items', one: 'One item', other: '{{count}} items' } },
    },
    es: {
      greeting: '¡Hola {{name}}!',
      items: { count: { zero: 'Ningún artículo', one: 'Un artículo', other: '{{count}} artículos' } },
    },
  },
});

i18n.t('greeting', { name: 'World' }); // "Hello World!"
i18n.t('items.count', { count: 0 });   // "No items"
i18n.t('items.count', { count: 3 });   // "3 items"
```

```tsx
import { I18nProvider, T, useTranslation } from '@oxog/i18n-react';

function App() {
  return (
    <I18nProvider i18n={i18n}>
      <MyComponent />
    </I18nProvider>
  );
}

function MyComponent() {
  const { t, setLocale } = useTranslation();
  return (
    <div>
      <h1>{t('greeting', { name: 'React' })}</h1>
      <T id="items.count" values={{ count: 5 }} />
      <button onClick={() => setLocale('es')}>Español</button>
    </div>
  );
}
```

Bundle size (minified + gzip, 0.2.0): core about 4.8 KB including the ICU plugin, React
bindings about 1.7 KB.

## Development

```bash
pnpm install
pnpm run check          # lint, typecheck, tests with coverage thresholds
pnpm run build
pnpm run test:package   # pack, install and import every package (ESM, CJS, NodeNext types)
```

Releases: see [PUBLISH_GUIDE.md](./PUBLISH_GUIDE.md). Change history: `packages/*/CHANGELOG.md`.

## Documentation

- [API Reference](./docs/API.md)
- [Migration Guide](./docs/guides/MIGRATION.md)

## Examples

- [Next.js App](./examples/nextjs-app)
- [React + Vite](./examples/react-vite)

## License

MIT © Ersin Koç
