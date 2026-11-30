# Changesets

The four published packages (`@oxog/i18n`, `@oxog/i18n-react`, `@oxog/i18n-vite`,
`@oxog/i18n-cli`) are versioned together (`fixed` group in `config.json`).

1. Describe a change: `pnpm changeset`
2. Release: `pnpm version-packages` (bumps every package, writes the per-package
   CHANGELOG.md files, updates the lockfile), commit, then run the
   **Publish to npm** workflow (`.github/workflows/publish.yml`).
