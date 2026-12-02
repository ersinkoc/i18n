// Verifies the packed npm archives the way consumers use them:
// packs every published workspace package with pnpm (which rewrites `workspace:`
// ranges), installs all archives together with their peers into a scratch project,
// imports every export with ESM and CommonJS, type-checks both resolutions with
// `moduleResolution: NodeNext`, runs the CLI bin and the smoke tests in tests/package.
import { execFileSync } from 'node:child_process';
import {
  copyFileSync,
  existsSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const project = mkdtempSync(join(tmpdir(), 'oxog-package-'));
const archives = join(project, 'archives');
const isWindows = process.platform === 'win32';
const npm = isWindows ? 'npm.cmd' : 'npm';
const pnpm = isWindows ? 'pnpm.cmd' : 'pnpm';
// Drop npm settings inherited from the outer command: `allow-scripts` is rejected by
// project installs, and `dry-run` (from `npm publish --dry-run`) would skip packing.
const inherited = new Set(['npm_config_allow_scripts', 'npm_config_dry_run']);
const env = Object.fromEntries(
  Object.entries({ ...process.env, HUSKY: '0' }).filter(
    ([name]) => !inherited.has(name.toLowerCase())
  )
);
const run = (command, args, cwd) =>
  execFileSync(command, args, { cwd, stdio: 'inherit', env, shell: isWindows });
const output = (command, args, cwd) =>
  execFileSync(command, args, { cwd, env, encoding: 'utf8', shell: isWindows }).trim();

const packagesDir = join(root, 'packages');
const packages = readdirSync(packagesDir)
  .map(dir => ({
    dir: join(packagesDir, dir),
    manifest: JSON.parse(readFileSync(join(packagesDir, dir, 'package.json'), 'utf8')),
  }))
  .filter(({ manifest }) => !manifest.private);

// Peers needed to load every entry point (React adapter, Vite plugin) plus their types.
const extraInstalls = [
  'react@^19',
  'react-dom@^19',
  '@types/react@^19',
  '@types/react-dom@^19',
  'vite@^7',
  '@types/node@^20',
];

try {
  const versions = new Set(packages.map(({ manifest }) => manifest.version));
  if (versions.size !== 1)
    throw new Error(`Packages must share one version, found ${[...versions].join(', ')}`);

  for (const { dir } of packages) {
    run(pnpm, ['pack', '--pack-destination', archives], dir);
  }
  const tarballs = readdirSync(archives)
    .filter(name => name.endsWith('.tgz'))
    .map(name => join(archives, name));
  if (tarballs.length !== packages.length)
    throw new Error(`Expected ${packages.length} archives, got ${tarballs.length}`);

  for (const tarball of tarballs) {
    const manifest = JSON.parse(output('tar', ['-xOzf', tarball, 'package/package.json'], project));
    const ranges = JSON.stringify([manifest.dependencies, manifest.peerDependencies]);
    if (ranges.includes('workspace:'))
      throw new Error(`${manifest.name}: unresolved workspace: range in packed manifest`);
  }

  writeFileSync(join(project, 'package.json'), '{"private":true,"type":"commonjs"}');
  run(
    npm,
    [
      'install',
      '--ignore-scripts',
      '--no-audit',
      '--no-fund',
      '--no-package-lock',
      ...tarballs,
      ...extraInstalls,
    ],
    project
  );

  const specifiers = [];
  for (const { manifest } of packages) {
    const subpaths = Object.entries(manifest.exports ?? {}).filter(
      ([key, target]) =>
        key !== './package.json' &&
        !(typeof target === 'object' && Object.keys(target).every(k => k === 'types'))
    );
    specifiers.push(
      ...subpaths.map(([key]) => (key === '.' ? manifest.name : `${manifest.name}/${key.slice(2)}`))
    );
  }

  const esm = specifiers.map((s, i) => `import * as m${i} from '${s}';`).join('\n');
  const esmCheck = specifiers
    .map((s, i) => `if (Object.keys(m${i}).length === 0) throw new Error('${s}: no ESM exports');`)
    .join('\n');
  writeFileSync(
    join(project, 'check.mjs'),
    `${esm}\n${esmCheck}\nconsole.log('ESM ok: ${specifiers.join(', ')}');\n`
  );
  writeFileSync(
    join(project, 'check.cjs'),
    `${specifiers.map(s => `if (Object.keys(require('${s}')).length === 0) throw new Error('${s}: no CJS exports');`).join('\n')}\nconsole.log('CJS ok');\n`
  );
  run(process.execPath, ['check.mjs'], project);
  run(process.execPath, ['check.cjs'], project);

  writeFileSync(
    join(project, 'types.mts'),
    `/// <reference types="@oxog/i18n-vite/client" />\n${specifiers.map((s, i) => `import * as t${i} from '${s}';`).join('\n')}\n` +
      `import en from 'virtual:i18n/locales/en';\nexport { en, ${specifiers.map((_, i) => `t${i}`).join(', ')} };\n`
  );
  writeFileSync(
    join(project, 'types.cts'),
    `${specifiers.map((s, i) => `import t${i} = require('${s}');`).join('\n')}\nexport { ${specifiers.map((_, i) => `t${i}`).join(', ')} };\n`
  );
  run(
    process.execPath,
    [
      join(root, 'node_modules/typescript/bin/tsc'),
      '--noEmit',
      '--strict',
      '--module',
      'NodeNext',
      '--moduleResolution',
      'NodeNext',
      '--jsx',
      'react-jsx',
      '--types',
      'node',
      'types.mts',
      'types.cts',
    ],
    project
  );

  // Installed CLI binary.
  const cli = packages.find(({ manifest }) => manifest.bin);
  if (cli) {
    const bin = join(
      project,
      'node_modules/.bin',
      Object.keys(cli.manifest.bin)[0] + (isWindows ? '.cmd' : '')
    );
    const version = output(bin, ['--version'], project);
    if (version !== cli.manifest.version)
      throw new Error(`${cli.manifest.name} --version printed ${version}`);
    if (!output(bin, ['--help'], project).includes('extract'))
      throw new Error(`${cli.manifest.name} --help is missing commands`);
    if (!output(bin, ['extract', '--help'], project).includes('--pattern'))
      throw new Error(`${cli.manifest.name} extract --help is missing options`);
  }

  // Package-specific smoke tests run against the installed archives.
  const smokeDir = join(root, 'tests/package');
  const smokeTests = existsSync(smokeDir)
    ? readdirSync(smokeDir)
        .filter(name => /\.(mjs|cjs)$/.test(name))
        .sort()
    : [];
  for (const name of smokeTests) {
    copyFileSync(join(smokeDir, name), join(project, name));
    run(process.execPath, [name], project);
  }
  console.log(
    `Packages ${packages.map(({ manifest }) => manifest.name).join(', ')}@${[...versions][0]} verified ` +
      `(${specifiers.length} entry points, ${smokeTests.length} smoke tests)`
  );
} finally {
  rmSync(project, { recursive: true, force: true });
}
