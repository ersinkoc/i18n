import type { I18nPlugin } from './types';
import { createMarkdownPlugin } from './plugins/markdown';

/**
 * Markdown plugin for basic markdown syntax transformation
 * This version uses proper XSS protection
 */
export const markdownPlugin: I18nPlugin = createMarkdownPlugin();

/**
 * ICU plugin for basic ICU message format support
 */
function parseICUBalanced(text: string, startPattern: RegExp): { match: string; content: string } | null {
  const match = text.match(startPattern);
  if (!match) return null;
  
  const start = match.index! + match[0].length;
  let braceCount = 1;
  let i = start;
  
  while (i < text.length && braceCount > 0) {
    if (text[i] === '{') braceCount++;
    else if (text[i] === '}') braceCount--;
    i++;
  }
  
  if (braceCount === 0) {
    const fullMatch = text.substring(match.index!, i);
    const content = text.substring(start, i - 1);
    return { match: fullMatch, content };
  }
  
  return null;
}

export const icuPlugin: I18nPlugin = {
  name: 'icu',
  transform: (_key, value, _params, _locale) => {
    let result = value;
    
    // Handle basic ICU plural patterns
    if (_params && 'count' in _params) {
      const count = _params.count as number;
      
      // Pattern: {count, plural, =0 {no items} =1 {one item} other {# items}}
      const pluralInfo = parseICUBalanced(result, /\{count,\s*plural,\s*/);
      if (pluralInfo) {
        const rules = pluralInfo.content;
        
        // Parse rules - handle =0, =1, one, other
        const zeroMatch = rules.match(/=0\s*\{([^}]+)\}/);
        const oneMatch = rules.match(/=1\s*\{([^}]+)\}/) || rules.match(/one\s*\{([^}]+)\}/);
        const otherMatch = rules.match(/other\s*\{([^}]+)\}/);
        
        let replacement = pluralInfo.match;
        if (count === 0 && zeroMatch) {
          replacement = zeroMatch[1];
        } else if (count === 1 && oneMatch) {
          replacement = oneMatch[1];
        } else if (otherMatch) {
          replacement = otherMatch[1].replace(/#/g, String(count));
        }
        
        result = result.replace(pluralInfo.match, replacement);
      }
    }
    
    // BUG-040 FIX: Handle ICU select patterns for any parameter (not just 'gender')
    if (_params) {
      // Find all select patterns like {paramName, select, ...}
      const selectPattern = /\{(\w+),\s*select,\s*/g;
      let selectMatch;
      while ((selectMatch = selectPattern.exec(result)) !== null) {
        const paramName = selectMatch[1];
        if (paramName in _params) {
          const paramValue = String(_params[paramName]);
          const selectInfo = parseICUBalanced(result, new RegExp(`\\{${paramName},\\s*select,\\s*`));
          if (selectInfo) {
            const rules = selectInfo.content;
            // Escape special regex characters to prevent ReDoS
            const escapeRegex = (str: string) => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            const safeValue = escapeRegex(paramValue);
            const valueMatch = rules.match(new RegExp(`${safeValue}\\s*\\{([^}]+)\\}`));
            const otherMatch = rules.match(/other\s*\{([^}]+)\}/);

            let replacement = selectInfo.match;
            if (valueMatch) {
              replacement = valueMatch[1];
            } else if (otherMatch) {
              replacement = otherMatch[1];
            }

            result = result.replace(selectInfo.match, replacement);
            selectPattern.lastIndex = 0; // Reset after modification
          }
        }
      }

      // BUG-040 FIX: Handle simple parameter replacement for all parameters (not just 'name')
      for (const [key, value] of Object.entries(_params)) {
        const simplePattern = new RegExp(`\\{${key}\\}`, 'g');
        result = result.replace(simplePattern, String(value));
      }
    }
    
    return result;
  },
};