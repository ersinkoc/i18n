import { readFileSync } from 'node:fs';

/**
 * Version of the installed package. Both `src/version.ts` and the bundled `dist/cli.js`
 * sit one directory below package.json.
 */
export function readVersion(): string {
  try {
    const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf-8')) as {
      version?: string;
    };
    return pkg.version ?? 'unknown';
  } catch {
    return 'unknown';
  }
}
