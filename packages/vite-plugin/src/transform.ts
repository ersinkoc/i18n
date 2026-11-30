import type { TransformOptions } from './types.js';

// `t('key')`, `i18n.t("key")`, `useTranslation().t('key')` — but not `split('x')` or `import('x')`.
const TRANSLATION_KEY_REGEX = /(?:^|[^\w$])t\s*\(\s*(['"`])([^'"`$\n]+)\1/g;
const COMPONENT_KEY_REGEX = /<(?:T|Trans)\s+id\s*=\s*(['"`])([^'"`$\n]+)\1/g;

/** Collects the literal translation keys used in a module. */
export function extractKeys(code: string): Set<string> {
  const usedKeys = new Set<string>();
  for (const regex of [TRANSLATION_KEY_REGEX, COMPONENT_KEY_REGEX]) {
    regex.lastIndex = 0;
    let match;
    while ((match = regex.exec(code)) !== null) {
      // A key containing "*/" would terminate the annotation comment early.
      if (!match[2].includes('*/')) usedKeys.add(match[2]);
    }
  }
  return usedKeys;
}

export function transformCode(
  code: string,
  _id: string,
  options: TransformOptions
): { code: string; map: null } | null {
  if (!options.optimize) return null;

  const usedKeys = extractKeys(code);
  if (usedKeys.size === 0) return null;

  // Append (not prepend) the annotation so no source position moves; `map: null` then
  // correctly tells Vite that existing source maps still apply.
  return {
    code: `${code}\n/* @__I18N_KEYS__ ${Array.from(usedKeys).join(',')} */\n`,
    map: null,
  };
}
