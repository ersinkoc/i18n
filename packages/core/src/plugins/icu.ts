import type { I18nPlugin, TranslationParams } from '../types';

export function createICUPlugin(): I18nPlugin {
  return {
    name: 'icu',
    transform: (_key, value, params, _locale) => {
      // Simple ICU MessageFormat support
      return value.replace(
        /\{([^,}]+)(?:,\s*(plural|select)(?:,([^}]+))?)?\}/g,
        (match, param, type, options) => {
          if (!(param in params)) return match;
          
          const paramValue = params[param];
          
          if (type === 'plural' && typeof paramValue === 'number') {
            return handlePlural(paramValue, options || '', params);
          }
          
          if (type === 'select' && typeof paramValue === 'string') {
            return handleSelect(paramValue, options || '', params);
          }
          
          return String(paramValue);
        }
      );
    },
  };
}

// BUG-034 FIX: Updated regex to match =0, =1 etc. (not just word characters)
function handlePlural(
  count: number,
  options: string,
  _params: TranslationParams
): string {
  // Use regex that can match =0, =1, one, other, etc.
  const matches = options.match(/(=?\d+|\w+)\s*\{([^}]+)\}/g);
  if (!matches) return String(count);

  let otherText: string | null = null;

  for (const match of matches) {
    const [, key, text] = match.match(/(=?\d+|\w+)\s*\{([^}]+)\}/) || [];
    if (!key || !text) continue;

    // Check exact numeric matches first
    if (key === `=${count}`) {
      return text.replace(/#/g, String(count));
    }
    // Check named plural forms
    if (key === 'zero' && count === 0) {
      return text.replace(/#/g, String(count));
    }
    if ((key === 'one' || key === '=1') && count === 1) {
      return text.replace(/#/g, String(count));
    }
    // Store 'other' for fallback
    if (key === 'other') {
      otherText = text;
    }
  }

  // Use 'other' as fallback
  if (otherText !== null) {
    return otherText.replace(/#/g, String(count));
  }

  return String(count);
}

// BUG-035 FIX: Check exact match first, then use 'other' as fallback
function handleSelect(
  value: string,
  options: string,
  _params: TranslationParams
): string {
  const matches = options.match(/(\w+)\s*\{([^}]+)\}/g);
  if (!matches) return value;

  let otherText: string | null = null;

  for (const match of matches) {
    const [, key, text] = match.match(/(\w+)\s*\{([^}]+)\}/) || [];
    if (!key || !text) continue;

    // Check exact match first (priority over 'other')
    if (key === value) {
      return text;
    }
    // Store 'other' for fallback
    if (key === 'other') {
      otherText = text;
    }
  }

  // Use 'other' as fallback if no exact match found
  if (otherText !== null) {
    return otherText;
  }

  return value;
}