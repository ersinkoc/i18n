import { promises as fs } from 'fs';
import path from 'path';
import { colors } from '../utils/colors.js';
import { glob } from '../utils/glob.js';
import { createSpinner } from '../utils/spinner.js';

interface ExtractOptions {
  pattern: string;
  output: string;
  locales: string;
  /** Drop keys that are no longer found in the source code (default: keep them). */
  prune?: boolean;
}

// `t('key')`, `i18n.t("key")`, `<T id="key">`, `<Trans id='key'>` — but not
// `split(',')`, `import('./x')`, `parseInt('1')` or `map.get('x')`.
const KEY_PATTERNS = [
  /(?:^|[^\w$])t\s*\(\s*(['"`])([^'"`$\n]+)\1/g,
  /<(?:T|Trans)\s+id\s*=\s*(['"`])([^'"`$\n]+)\1/g,
];

const UNSAFE_SEGMENTS = new Set(['__proto__', 'constructor', 'prototype']);

/** Returns the literal translation keys used in a source file. */
export function extractKeysFromSource(content: string): string[] {
  const keys = new Set<string>();
  for (const pattern of KEY_PATTERNS) {
    pattern.lastIndex = 0;
    let match;
    while ((match = pattern.exec(content)) !== null) {
      keys.add(match[2]);
    }
  }
  return [...keys];
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Builds the nested catalog for `keys`, reusing existing translations. Existing entries
 * that are not in `keys` are kept unless `prune` is set. Keys whose path conflicts with a
 * string (e.g. `user` and `user.name`) or contains `__proto__`/`constructor`/`prototype`
 * are skipped and reported.
 */
export function buildTranslations(
  keys: Iterable<string>,
  existing: unknown,
  prune = false
): { translations: Record<string, unknown>; skipped: string[] } {
  const translations: Record<string, unknown> =
    prune || !isPlainObject(existing) ? {} : structuredClone(existing);
  const skipped: string[] = [];

  for (const key of [...keys].sort()) {
    const parts = key.split('.');
    if (parts.some(part => part === '' || UNSAFE_SEGMENTS.has(part))) {
      skipped.push(key);
      continue;
    }
    let current: Record<string, unknown> = translations;
    let conflict = false;
    for (const part of parts.slice(0, -1)) {
      if (!Object.prototype.hasOwnProperty.call(current, part)) {
        current[part] = {};
      }
      const next = current[part];
      if (!isPlainObject(next)) {
        conflict = true;
        break;
      }
      current = next;
    }
    if (conflict) {
      skipped.push(key);
      continue;
    }
    const finalKey = parts[parts.length - 1];
    const present = Object.prototype.hasOwnProperty.call(current, finalKey)
      ? current[finalKey]
      : undefined;
    if (typeof present === 'string' || isPlainObject(present)) {
      // Already translated (or a plural group such as { one, other }): keep it.
      continue;
    }
    const previous = getNestedValue(existing, key);
    current[finalKey] =
      typeof previous === 'string'
        ? previous
        : isPlainObject(previous)
          ? structuredClone(previous)
          : `[${key}]`;
  }

  return { translations, skipped };
}

export async function extract(options: ExtractOptions) {
  const spinner = createSpinner('Extracting translation keys').start();

  try {
    const files = await glob(options.pattern);
    const keys = new Set<string>();

    for (const file of files) {
      const content = await fs.readFile(file, 'utf-8');
      for (const key of extractKeysFromSource(content)) {
        keys.add(key);
      }
    }

    spinner.set(`Found ${keys.size} translation keys`);

    // Create output directory
    await fs.mkdir(options.output, { recursive: true });

    // Process each locale
    const locales = options.locales.split(',').map(l => l.trim());

    for (const locale of locales) {
      const filePath = path.join(options.output, `${locale}.json`);
      let existingTranslations = {};

      // Load existing translations if file exists
      try {
        const content = await fs.readFile(filePath, 'utf-8');
        try {
          existingTranslations = JSON.parse(content);
        } catch (parseError) {
          spinner.fail(`Failed to parse existing file: ${filePath}`);
          console.error(
            colors.red(
              `  JSON parse error: ${parseError instanceof Error ? parseError.message : String(parseError)}`
            )
          );
          process.exit(1);
        }
      } catch (readError) {
        // File doesn't exist, start fresh
        // This is expected for new extractions
      }

      const { translations, skipped } = buildTranslations(
        keys,
        existingTranslations,
        options.prune
      );
      for (const key of skipped) {
        console.warn(
          colors.yellow(
            `  Skipped key "${key}": it conflicts with another key or uses a reserved name`
          )
        );
      }

      // Write translations file
      await fs.writeFile(filePath, JSON.stringify(translations, null, 2) + '\n');
    }

    spinner.succeed(`Extracted ${keys.size} keys to ${locales.length} locale files`);

    // Show summary
    console.log('\n' + colors.green('✨ Extraction complete!'));
    console.log(colors.gray(`Keys extracted: ${keys.size}`));
    console.log(colors.gray(`Files scanned: ${files.length}`));
    console.log(colors.gray(`Output: ${options.output}`));
  } catch (error) {
    spinner.fail('Extraction failed');
    console.error(error);
    process.exit(1);
  }
}

function getNestedValue(obj: unknown, path: string): unknown {
  const parts = path.split('.');
  let current = obj as Record<string, unknown> | undefined;

  for (const part of parts) {
    if (
      current &&
      typeof current === 'object' &&
      Object.prototype.hasOwnProperty.call(current, part)
    ) {
      current = current[part] as Record<string, unknown> | undefined;
    } else {
      return undefined;
    }
  }

  return current;
}
