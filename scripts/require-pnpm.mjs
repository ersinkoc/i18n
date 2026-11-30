// prepublishOnly guard for the workspace packages: `npm publish` inside a package
// directory would ship the literal `workspace:^` dependency ranges and break installs.
// Publish with pnpm (`pnpm -r publish`, `pnpm release`) or publish the archives made by
// `pnpm pack` (as .github/workflows/publish.yml does).
const agent = process.env.npm_config_user_agent ?? '';
if (!agent.startsWith('pnpm/')) {
  console.error(
    'Refusing to publish with a package manager other than pnpm: workspace:^ ranges would be published verbatim.\n' +
      'Run `pnpm run prepublishOnly` at the repository root, then `pnpm -r publish --access public`.'
  );
  process.exit(1);
}
