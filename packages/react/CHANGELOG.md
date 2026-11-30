# @oxog/i18n-react

## 0.2.0 - 2026-11-30

Released together with `@oxog/i18n` 0.2.0. Includes the unpublished 0.1.3 changes (React 19
compatible declarations). Requires `@oxog/i18n` ^0.2.0 (peer dependency, was pinned to the
exact core version).

### Fixed

- `useTranslation().t` kept the same identity after a locale change, so `memo` children and
  effects that received or depended on `t` kept showing the old language. `t` now changes
  whenever the visible text changes.
- Components did not re-render when messages for the active locale were added later with
  `i18n.addMessages()` (lazy loading); they kept rendering the keys.
- `<Trans>` turned component tags inside interpolated values into components: a user name
  like `<0>admin</0>` was rendered with the developer's `components[0]` (e.g. a link).
  Values are now always rendered as text.
- `<Trans>` did not match tags whose content spans several lines.
- Components referenced `process.env.NODE_ENV` unguarded and could throw a `ReferenceError` on
  their error paths where no `process` global exists (ESM loaded directly in a browser).
- Types: catalogs with nested objects or plain `interface`s are accepted; `<T>`, `<Trans>`
  and the format components accept forwarded HTML attributes (`title`, `role`, `aria-*`)
  that were already passed through at runtime.

### Added

- `<Trans>` supports named tags (`<bold>…</bold>` with `components={{ bold: <strong /> }}`)
  in addition to numeric ones; tags without an own component are rendered as text.
- The bundle starts with `'use client'` so it can be imported from React Server Component
  frameworks (Next.js App Router).

### Changed

- `package.json` `exports` split `import`/`require` conditions with their own `types`.
