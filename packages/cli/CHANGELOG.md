# @oxog/i18n-cli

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

- @oxog/i18n@0.2.2

## 0.2.1

### Patch Changes

- Updated dependencies
  - @oxog/i18n@0.2.1

## 0.2.0 - 2026-11-30

Released together with `@oxog/i18n` 0.2.0.

### Fixed

- `oxog-i18n --version` printed `0.0.0`; it prints the installed version.
- `<command> --help` printed the global help without the command's options.
- Globs: `src/**/*.ts` did not match files directly in `src/`, and patterns starting with
  `./` (the `validate` default) never matched, so `validate` always failed with
  "Source locale file not found" and `extract` missed top-level files.
- `extract` rewrote every locale file with only the keys it found, deleting existing
  translations (with the glob bug above it could wipe a catalog to `{}`). Existing entries
  are now kept; pass `--prune` to drop unused keys.
- `extract` crashed with `TypeError: Cannot create property … on string` when both `user`
  and `user.name` were used, and wrote to `Object.prototype` for keys such as
  `__proto__.x`. Such keys are skipped with a warning.
- `extract` reported bogus keys from calls that merely end in `t(`: `split(',')`,
  `import('./x')`, `parseInt('1')`, `map.get('k')`.
- `validate` exited with status 0 when keys were missing, so CI checks never failed.
- `compile` generated invalid index modules for region locales (`import pt-BR from …`) and
  an index that required non-existent `.js` files for the `json` format.
- `init` wrote a config that imported `./src/locales/…` relative to `src/` (wrong path),
  always imported `en.json`, and used locale names as identifiers.
- `sync` treated `Object.prototype` names as existing keys.

### Changed

- `package.json` has `exports: { "./package.json": … }` (the package only provides the
  `oxog-i18n` binary).
