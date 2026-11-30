# Publishing Guide for @oxog/i18n

The repository publishes four packages that always share one version:
`@oxog/i18n`, `@oxog/i18n-react`, `@oxog/i18n-vite` and `@oxog/i18n-cli`.

## 1. Version

```bash
pnpm changeset          # describe the change (choose patch/minor/major)
pnpm version-packages   # bumps all four packages, writes packages/*/CHANGELOG.md, updates the lockfile
```

The `fixed` group in `.changeset/config.json` keeps the versions and the internal
`workspace:^` ranges in step. Commit the result.

## 2. Verify

```bash
pnpm install --frozen-lockfile
pnpm run prepublishOnly   # lint, typecheck, tests with coverage, build, packed-archive check
```

`scripts/check-package.mjs` packs every package with `pnpm pack`, installs the archives
together with React and Vite into a scratch project, imports every entry point with ESM
and CommonJS, type-checks them with `moduleResolution: NodeNext`, runs the installed
`oxog-i18n` binary and the smoke tests in `tests/package/`.

## 3. Publish

Preferred: run the **Publish to npm** workflow (`.github/workflows/publish.yml`) manually
with the version. It repeats the checks, packs with pnpm and publishes the archives with
npm provenance (trusted publishing must be configured for each package on npmjs.com).

From a maintainer machine, publish with pnpm so `workspace:^` ranges are rewritten:

```bash
pnpm -r publish --access public
```

Never run `npm publish` inside `packages/*`: it would publish the literal `workspace:^`
ranges. A `prepublishOnly` guard (`scripts/require-pnpm.mjs`) refuses it.
