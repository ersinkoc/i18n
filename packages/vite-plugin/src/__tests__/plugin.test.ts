import { describe, expect, it, vi } from 'vitest';
import { i18nPlugin } from '../index';

describe('Vite I18n Plugin', () => {
  it('should create plugin with default options', () => {
    const plugin = i18nPlugin();

    expect(plugin).toBeDefined();
    expect(plugin.name).toBe('vite-plugin-oxog-i18n');
    expect(typeof plugin.configResolved).toBe('function');
  });

  it('should create plugin with custom options', () => {
    const plugin = i18nPlugin({
      localesDir: './custom/locales',
      typescript: {
        generate: true,
        outputFile: './custom/i18n.d.ts',
      },
    });

    expect(plugin).toBeDefined();
    expect(plugin.name).toBe('vite-plugin-oxog-i18n');
  });

  it('should handle configResolved', () => {
    const plugin = i18nPlugin();
    const mockConfig = {
      command: 'serve' as const,
      mode: 'development',
      root: '/test/root',
    };

    expect(() => {
      (plugin.configResolved as (config: unknown) => void)(mockConfig);
    }).not.toThrow();
  });

  it('should handle buildStart without locale files', async () => {
    const plugin = i18nPlugin({ localesDir: './does-not-exist' });
    const error = vi.fn();

    await (plugin.buildStart as (this: unknown, options: unknown) => Promise<void>).call(
      { error },
      {}
    );
    expect(error).not.toHaveBeenCalled();
  });

  it('ignores files outside the locales directory in handleHotUpdate', async () => {
    const plugin = i18nPlugin();
    const mockCtx = {
      file: '/test/locales/en.json',
      modules: [],
      server: {
        ws: {
          send: () => {},
        },
      },
    };

    await expect(
      (plugin.handleHotUpdate as (ctx: unknown) => Promise<unknown>)(mockCtx)
    ).resolves.toBeUndefined();
  });
});
