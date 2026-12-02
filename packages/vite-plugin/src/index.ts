import { promises as fs } from 'node:fs';
import path from 'node:path';
import type { Plugin } from 'vite';
import { generateTypes } from './generate-types.js';
import { optimizeBundle } from './optimize-bundle.js';
import { transformCode } from './transform.js';
import type { I18nPluginOptions } from './types.js';

const LOCALES_PREFIX = 'virtual:i18n/locales/';
const CONFIG_ID = 'virtual:i18n/config';
const UTILS_ID = 'virtual:i18n/utils';
const RESOLVED_PREFIX = '\0';
const SEGMENT = /^[A-Za-z0-9_][A-Za-z0-9_.-]*$/;

/** Converts Windows separators to `/`, like Vite's `normalizePath`. */
function toPosix(value: string): string {
  return value.replace(/\\/g, '/');
}

function globToRegExp(pattern: string): RegExp {
  let source = '';
  const normalized = toPosix(pattern).replace(/^\.\//, '');
  for (let i = 0; i < normalized.length; i++) {
    const char = normalized[i];
    if (char === '*') {
      if (normalized[i + 1] === '*') {
        // `**/` matches zero or more directories, a trailing `**` matches anything.
        if (normalized[i + 2] === '/') {
          source += '(?:.*/)?';
          i += 2;
        } else {
          source += '.*';
          i += 1;
        }
      } else {
        source += '[^/]*';
      }
    } else if (char === '?') {
      source += '[^/]';
    } else if (char === '{') {
      const end = normalized.indexOf('}', i);
      if (end === -1) {
        source += '\\{';
      } else {
        const options = normalized
          .slice(i + 1, end)
          .split(',')
          .map(option => option.replace(/[.+^$()|[\]\\]/g, '\\$&'));
        source += `(?:${options.join('|')})`;
        i = end;
      }
    } else {
      source += char.replace(/[.+^$()|[\]\\{}]/g, '\\$&');
    }
  }
  return new RegExp(`^${source}$`);
}

/**
 * Vite plugin for @oxog/i18n: virtual locale modules, HMR for locale files,
 * TypeScript schema generation and optional bundle annotations.
 */
export function i18nPlugin(options: I18nPluginOptions = {}): Plugin {
  const {
    include = ['src/**/*.{ts,tsx,js,jsx}'],
    exclude = ['node_modules/**'],
    typescript = { generate: true, outputFile: './src/types/i18n.d.ts' },
    optimize = false,
    hmr = true,
    defaultLocale = 'en',
  } = options;
  const localesDirOption = options.localesDir ?? options.localeDir ?? './src/locales';

  if (typeof localesDirOption !== 'string' || !localesDirOption.trim()) {
    throw new Error('[i18n-vite] localesDir must be a valid directory path');
  }

  const includePatterns = include.map(globToRegExp);
  const excludePatterns = exclude.map(globToRegExp);
  let root = process.cwd();
  let localesDir = path.resolve(root, localesDirOption);
  let isProduction = false;

  const typesOutputFile = () =>
    path.resolve(root, typescript?.outputFile ?? './src/types/i18n.d.ts');

  /** Path of `id` relative to the Vite root with `/` separators, or undefined outside it. */
  function relativeId(id: string): string | undefined {
    const file = toPosix(id.split('?')[0]);
    const base = toPosix(root).replace(/\/$/, '');
    if (file === base || !file.startsWith(base + '/')) {
      return file.startsWith('/') || /^[A-Za-z]:\//.test(file)
        ? undefined
        : file.replace(/^\.\//, '');
    }
    return file.slice(base.length + 1);
  }

  function isLocaleFile(file: string): boolean {
    const normalized = toPosix(file);
    const dir = toPosix(localesDir).replace(/\/$/, '');
    return normalized.startsWith(dir + '/') && normalized.endsWith('.json');
  }

  async function listLocales(): Promise<string[]> {
    const entries = await fs.readdir(localesDir, { withFileTypes: true }).catch(() => []);
    const locales = new Set<string>();
    for (const entry of entries) {
      if (entry.isFile() && entry.name.endsWith('.json')) locales.add(entry.name.slice(0, -5));
      else if (entry.isDirectory()) locales.add(entry.name);
    }
    return [...locales].filter(locale => SEGMENT.test(locale)).sort();
  }

  async function runTypeGeneration(): Promise<void> {
    await generateTypes({ localesDir, outputFile: typesOutputFile() });
  }

  return {
    name: 'vite-plugin-oxog-i18n',

    configResolved(config) {
      root = config.root ?? process.cwd();
      localesDir = path.resolve(root, localesDirOption);
      isProduction = config.command === 'build';
    },

    async buildStart() {
      if (typescript?.generate) {
        try {
          await runTypeGeneration();
        } catch (error) {
          this.error(`[i18n-vite] Failed to generate types: ${(error as Error).message}`);
        }
      }
    },

    resolveId(id) {
      if (id === CONFIG_ID || id === UTILS_ID || id.startsWith(LOCALES_PREFIX)) {
        return RESOLVED_PREFIX + id;
      }
      return null;
    },

    async load(id) {
      if (!id.startsWith(RESOLVED_PREFIX + 'virtual:i18n/')) return null;
      const virtualId = id.slice(RESOLVED_PREFIX.length);

      if (virtualId === CONFIG_ID) {
        const locales = await listLocales();
        return `export const locales = ${JSON.stringify(locales)};\nexport const defaultLocale = ${JSON.stringify(defaultLocale)};\nexport default { locales, defaultLocale };\n`;
      }

      if (virtualId === UTILS_ID) {
        const locales = await listLocales();
        const loaders = locales
          .map(
            locale =>
              `  ${JSON.stringify(locale)}: () => import(${JSON.stringify(LOCALES_PREFIX + locale)})`
          )
          .join(',\n');
        return [
          `const loaders = {\n${loaders}\n};`,
          'const loaded = new Map();',
          'export const locales = Object.keys(loaders);',
          'export async function loadLocale(locale) {',
          '  if (loaded.has(locale)) return loaded.get(locale);',
          '  const loader = Object.prototype.hasOwnProperty.call(loaders, locale) ? loaders[locale] : undefined;',
          '  if (!loader) throw new Error(`[i18n-vite] Unknown locale: ${locale}`);',
          '  const messages = (await loader()).default;',
          '  loaded.set(locale, messages);',
          '  return messages;',
          '}',
          'export async function loadAllLocales() {',
          '  const entries = await Promise.all(locales.map(async locale => [locale, await loadLocale(locale)]));',
          '  return Object.fromEntries(entries);',
          '}',
          'export function isLocaleLoaded(locale) {',
          '  return loaded.has(locale);',
          '}',
          '',
        ].join('\n');
      }

      const segments = virtualId.slice(LOCALES_PREFIX.length).split('/');
      if (
        segments.length < 1 ||
        segments.length > 2 ||
        !segments.every(segment => SEGMENT.test(segment) && segment !== '..')
      ) {
        this.error(`[i18n-vite] Invalid locale module id: ${virtualId}`);
      }
      const file = path.join(
        localesDir,
        ...segments.slice(0, -1),
        `${segments[segments.length - 1]}.json`
      );
      if (!isLocaleFile(file)) {
        this.error(`[i18n-vite] Invalid locale module id: ${virtualId}`);
      }
      this.addWatchFile(file);
      let content: string;
      try {
        content = await fs.readFile(file, 'utf-8');
      } catch {
        this.error(`[i18n-vite] Locale file not found for ${virtualId}: ${file}`);
      }
      let messages: unknown;
      try {
        messages = JSON.parse(content);
      } catch (error) {
        this.error(`[i18n-vite] Failed to parse JSON in ${file}: ${(error as Error).message}`);
      }
      return `export default ${JSON.stringify(messages)};\n`;
    },

    transform(code, id) {
      try {
        const relative = relativeId(id);
        if (relative === undefined) return null;
        if (!includePatterns.some(pattern => pattern.test(relative))) return null;
        if (excludePatterns.some(pattern => pattern.test(relative))) return null;

        return transformCode(code, id, { isProduction, optimize });
      } catch (error) {
        this.warn(`[i18n-vite] Transform failed for ${id}: ${(error as Error).message}`);
        return null;
      }
    },

    async handleHotUpdate({ file, server }) {
      if (!hmr || !isLocaleFile(file)) return;

      if (typescript?.generate) {
        try {
          await runTypeGeneration();
        } catch (error) {
          server.config?.logger?.error(
            `[i18n-vite] Failed to generate types: ${(error as Error).message}`
          );
        }
      }

      for (const virtualId of [CONFIG_ID, UTILS_ID]) {
        const mod = server.moduleGraph.getModuleById(RESOLVED_PREFIX + virtualId);
        if (mod) server.moduleGraph.invalidateModule(mod);
      }
      const relative = toPosix(path.relative(localesDir, file)).replace(/\.json$/, '');
      const localeModule = server.moduleGraph.getModuleById(
        RESOLVED_PREFIX + LOCALES_PREFIX + relative
      );
      if (localeModule) server.moduleGraph.invalidateModule(localeModule);

      // Translation catalogs are usually captured in an i18n instance at startup, so a
      // full reload is the only reliable way to show the new text.
      server.ws.send({ type: 'full-reload', path: '*' });
      return [];
    },

    generateBundle(_options, bundle) {
      if (!isProduction || !optimize) return;

      optimizeBundle(bundle, { localesDir });
    },
  };
}

export default i18nPlugin;

export type { I18nPluginOptions };
