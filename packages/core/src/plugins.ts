import type { I18nPlugin } from './types';
import { createICUPlugin } from './plugins/icu';
import { createMarkdownPlugin } from './plugins/markdown';

/**
 * Markdown plugin for basic markdown syntax transformation.
 */
export const markdownPlugin: I18nPlugin = createMarkdownPlugin();

/**
 * ICU MessageFormat plugin for named arguments, plural forms and select branches.
 */
export const icuPlugin: I18nPlugin = createICUPlugin();
