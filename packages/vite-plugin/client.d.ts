// Ambient declarations for the virtual modules provided by @oxog/i18n-vite.
// Add `/// <reference types="@oxog/i18n-vite/client" />` to a .d.ts file in your project
// (or "@oxog/i18n-vite/client" to compilerOptions.types).

declare module 'virtual:i18n/locales/*' {
  const messages: import('@oxog/i18n').MessageTree;
  export default messages;
}

declare module 'virtual:i18n/config' {
  /** Locales found in `localesDir` (`<locale>.json` files and `<locale>/` directories). */
  export const locales: string[];
  export const defaultLocale: string;
  const config: { locales: string[]; defaultLocale: string };
  export default config;
}

declare module 'virtual:i18n/utils' {
  export const locales: string[];
  export function loadLocale(locale: string): Promise<import('@oxog/i18n').MessageTree>;
  export function loadAllLocales(): Promise<Record<string, import('@oxog/i18n').MessageTree>>;
  export function isLocaleLoaded(locale: string): boolean;
}
