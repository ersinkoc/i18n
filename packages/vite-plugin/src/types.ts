export interface I18nPluginOptions {
  /**
   * Glob patterns for files to include
   * @default ['src/**\/*.{ts,tsx,js,jsx}']
   */
  include?: string[];
  
  /**
   * Glob patterns for files to exclude
   * @default ['node_modules/**']
   */
  exclude?: string[];
  
  /**
   * Directory containing translation files (`<locale>.json` or `<locale>/<namespace>.json`),
   * resolved against the Vite root.
   * @default './src/locales'
   */
  localesDir?: string;

  /** Alias of `localesDir`. */
  localeDir?: string;

  /**
   * Value of `defaultLocale` exported by `virtual:i18n/config`.
   * @default 'en'
   */
  defaultLocale?: string;
  
  /**
   * TypeScript generation options
   */
  typescript?: {
    /**
     * Generate TypeScript types from translation files
     * @default true
     */
    generate?: boolean;
    
    /**
     * Output file for generated types
     * @default './src/types/i18n.d.ts'
     */
    outputFile?: string;
  };
  
  /**
   * Annotate modules with the translation keys they use and strip unused keys from
   * emitted locale JSON assets whose file name contains "locales". Only literal keys
   * (`t('a.b')`, `<T id="a.b" />`) are detected: keys built at runtime or prefixed by
   * `useTranslation(namespace)` are removed too, so this is opt-in.
   * @default false
   */
  optimize?: boolean;
  
  /**
   * Enable HMR for translation files
   * @default true
   */
  hmr?: boolean;
}

export interface TransformOptions {
  isProduction: boolean;
  optimize: boolean;
}

export interface OptimizeOptions {
  localesDir: string;
}