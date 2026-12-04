import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createI18n } from '../core';
import { icuPlugin, markdownPlugin } from '../plugins';
import type { I18nInstance, Messages } from '../types';
import { getPluralForm, interpolate } from '../utils';

// Regression tests for bugs found while hardening 0.2.0. Each test failed on 0.1.2.

describe('pluralization follows CLDR rules for every locale', () => {
  it('selects Russian one/few/many categories', () => {
    const i18n = createI18n({
      locale: 'ru',
      messages: {
        ru: {
          apples: {
            one: '{{count}} яблоко',
            few: '{{count}} яблока',
            many: '{{count}} яблок',
            other: '{{count}} яблока',
          },
        },
      },
    });
    expect(i18n.t('apples', { count: 1 })).toBe('1 яблоко');
    expect(i18n.t('apples', { count: 2 })).toBe('2 яблока');
    expect(i18n.t('apples', { count: 5 })).toBe('5 яблок');
    expect(i18n.t('apples', { count: 21 })).toBe('21 яблоко');
    expect(i18n.t('apples', { count: 1.5 })).toBe('1.5 яблока');
  });

  it('selects all six Arabic categories', () => {
    const i18n = createI18n({
      locale: 'ar',
      messages: { ar: { d: { zero: 'z', one: 'o', two: 't', few: 'f', many: 'm', other: 'x' } } },
    });
    expect([0, 1, 2, 3, 11, 100].map(count => i18n.t('d', { count }))).toEqual([
      'z',
      'o',
      't',
      'f',
      'm',
      'x',
    ]);
  });

  it('selects Polish and Welsh categories', () => {
    const pl = createI18n({
      locale: 'pl',
      messages: {
        pl: {
          f: {
            one: '1 plik',
            few: '{{count}} pliki',
            many: '{{count}} plików',
            other: '{{count}} pliku',
          },
        },
      },
    });
    expect([1, 3, 5, 22, 25].map(count => pl.t('f', { count }))).toEqual([
      '1 plik',
      '3 pliki',
      '5 plików',
      '22 pliki',
      '25 plików',
    ]);

    const cy = createI18n({
      locale: 'cy',
      messages: { cy: { c: { zero: 'z', one: 'o', two: 't', few: 'f', many: 'm', other: 'x' } } },
    });
    expect([0, 1, 2, 3, 6, 7].map(count => cy.t('c', { count }))).toEqual([
      'z',
      'o',
      't',
      'f',
      'm',
      'x',
    ]);
  });

  it('uses the language rules for region subtags and underscore tags', () => {
    const i18n = createI18n({
      locale: 'fr-CA',
      messages: {
        'fr-CA': { x: { one: '{{count}} élément', other: '{{count}} éléments' } },
        pt_BR: { y: { one: '{{count}} item', other: '{{count}} itens' } },
      },
    });
    expect(i18n.t('x', { count: 0 })).toBe('0 élément');
    expect(i18n.t('x', { count: 2 })).toBe('2 éléments');
    i18n.setLocale('pt_BR');
    expect(i18n.t('y', { count: 0 })).toBe('0 item');
  });

  it('falls back to the other form when a category is missing', () => {
    const i18n = createI18n({
      locale: 'en',
      messages: { en: { items: { one: 'One item', other: '{{count}} items' } } },
    });
    expect(i18n.t('items', { count: 0 })).toBe('0 items');
  });

  it('keeps an explicit zero form for count 0', () => {
    const i18n = createI18n({
      locale: 'en',
      messages: {
        en: { items: { count: { zero: 'No items', one: 'One item', other: '{{count}} items' } } },
      },
    });
    expect(i18n.t('items.count', { count: 0 })).toBe('No items');
    expect(i18n.t('items.count', { count: 1 })).toBe('One item');
    expect(i18n.t('items.count', { count: 7 })).toBe('7 items');
  });

  it('uses the fallback locale rules for fallback plural messages', () => {
    const i18n = createI18n({
      locale: 'ar',
      fallbackLocale: 'en',
      messages: { ar: {}, en: { n: { one: 'one file', other: '{{count}} files' } } },
    });
    expect(i18n.t('n', { count: 1 })).toBe('one file');
    expect(i18n.t('n', { count: 11 })).toBe('11 files');
  });

  it('prefers the active locale plain message over fallback plural forms', () => {
    const i18n = createI18n({
      locale: 'de',
      fallbackLocale: 'en',
      messages: {
        de: { n: '{{count}} Dateien' },
        en: { n: { one: 'one file', other: '{{count}} files' } },
      },
    });
    expect(i18n.t('n', { count: 3 })).toBe('3 Dateien');
  });

  it('merges custom pluralization rules with the built-in ones', () => {
    const i18n = createI18n({
      locale: 'de',
      pluralizationRules: { tr: () => 'other' },
      messages: {
        de: { x: { one: 'ein', other: 'viele' } },
        tr: { x: { one: 'bir', other: 'çok' } },
      },
    });
    expect(i18n.t('x', { count: 1 })).toBe('ein');
    i18n.setLocale('tr');
    expect(i18n.t('x', { count: 1 })).toBe('çok');
  });

  it('getPluralForm returns CLDR categories and honours custom rules by language', () => {
    expect(getPluralForm('ru', 3)).toBe('few');
    expect(getPluralForm('ar', 0)).toBe('zero');
    expect(getPluralForm('en', 0)).toBe('other');
    expect(getPluralForm('en-GB', 1)).toBe('one');
    expect(getPluralForm('not a locale!', 1)).toBe('one');
    expect(getPluralForm('pt-BR', 5, { pt: () => 'custom' })).toBe('custom');
  });
});

describe('message lookup ignores non-string and inherited values', () => {
  // Untyped catalog on purpose: these tests call keys that are not in the catalog.
  let i18n: I18nInstance<Messages>;
  beforeEach(() => {
    i18n = createI18n<Messages>({
      locale: 'en',
      messages: {
        en: { user: { name: 'Name' }, greeting: 'Hi {{constructor}} {{toString}} {{name}}' },
      },
    });
  });

  it('returns the key for a nested group instead of [object Object]', () => {
    expect(i18n.t('user')).toBe('user');
  });

  it('does not resolve Object.prototype members as translations', () => {
    expect(i18n.t('constructor')).toBe('constructor');
    expect(i18n.t('user.toString')).toBe('user.toString');
    expect(i18n.t('__proto__')).toBe('__proto__');
    expect(i18n.hasTranslation('toString')).toBe(false);
    expect(i18n.hasTranslation('user')).toBe(false);
    expect(i18n.hasTranslation('user.name')).toBe(true);
  });

  it('does not interpolate inherited properties of the params object', () => {
    expect(i18n.t('greeting', { name: 'Ada' })).toBe('Hi {{constructor}} {{toString}} Ada');
    expect(interpolate('{{hasOwnProperty}}', {})).toBe('{{hasOwnProperty}}');
  });

  it('does not let translation files pollute Object.prototype', () => {
    const messages = JSON.parse(
      '{"en":{"__proto__":{"polluted":"yes"},"a":{"constructor":{"prototype":{"polluted":"yes"}}}}}'
    );
    const instance = createI18n({ locale: 'en', messages });
    instance.addMessages('en', JSON.parse('{"__proto__":{"polluted":"yes"},"b":"B"}'));
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect(instance.t('b')).toBe('B');
  });

  it('keeps `constructor` and `prototype` message keys added with addMessages', () => {
    const instance = createI18n({ locale: 'en', messages: { en: {} } as Record<string, any> });
    instance.addMessages('en', { roles: { constructor: 'Builder' }, prototype: 'Prototype' });
    instance.addMessages('en', JSON.parse('{"constructor":{"prototype":{"polluted":"yes"}}}'));
    expect(instance.t('roles.constructor')).toBe('Builder');
    expect(instance.t('prototype')).toBe('Prototype');
    expect(instance.t('constructor.prototype.polluted')).toBe('yes');
    expect((Object as unknown as Record<string, any>).prototype.polluted).toBeUndefined();
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  it('adds catalogs for locale codes named like Object.prototype members', () => {
    for (const locale of ['constructor', 'toString', '__proto__']) {
      const instance = createI18n({ locale: 'en', messages: { en: { hello: 'Hi' } } });
      instance.addMessages(locale, { hello: `Hi ${locale}` });
      instance.setLocale(locale);
      expect(instance.t('hello')).toBe(`Hi ${locale}`);
      expect(Object.getPrototypeOf(instance.messages)).toBe(Object.prototype);
    }
  });

  it('treats an empty-string translation as missing and uses the fallback locale', () => {
    const i18nEmpty = createI18n({
      locale: 'en',
      fallbackLocale: 'de',
      messages: { en: { e: '' }, de: { e: 'leer' } },
    });
    expect(i18nEmpty.t('e')).toBe('leer');
  });
});

describe('subscribers are notified when messages change', () => {
  afterEach(() => vi.restoreAllMocks());

  it('notifies listeners and bumps the revision when messages for the active locale are added', () => {
    const i18n = createI18n<Messages>({ locale: 'en', fallbackLocale: 'en', messages: { en: {} } });
    const listener = vi.fn();
    i18n.subscribe(listener);
    const before = i18n.revision ?? -1;
    i18n.addMessages('en', { lazy: 'Loaded' });
    expect(listener).toHaveBeenCalledWith('en');
    expect(i18n.revision).toBeGreaterThan(before);
    expect(i18n.t('lazy')).toBe('Loaded');
  });

  it('does not notify listeners for messages of an inactive locale', () => {
    const i18n = createI18n<Messages>({ locale: 'en', messages: { en: {} } });
    const listener = vi.fn();
    i18n.subscribe(listener);
    i18n.addMessages('de', { lazy: 'Geladen' });
    expect(listener).not.toHaveBeenCalled();
  });
});

describe('ICU plugin plurals', () => {
  it('formats ICU plurals for Russian with the message locale', () => {
    const i18n = createI18n({
      locale: 'ru',
      plugins: [icuPlugin],
      messages: {
        ru: { n: '{count, plural, one {# файл} few {# файла} many {# файлов} other {# файла}}' },
      },
    });
    expect(i18n.t('n', { count: 5 })).toBe('5 файлов');
  });
});

describe('markdown plugin output is safe to insert as HTML', () => {
  it('escapes interpolated parameters', () => {
    const i18n = createI18n({
      locale: 'en',
      plugins: [markdownPlugin],
      messages: { en: { hi: '**Welcome** {{name}}' } },
    });
    expect(i18n.t('hi', { name: '<img src=x onerror=alert(1)>' })).toBe(
      '<strong>Welcome</strong> &lt;img src=x onerror=alert(1)&gt;'
    );
  });

  it('escapes formatted values and leaves plain-text translations unescaped without the plugin', () => {
    const i18n = createI18n({
      locale: 'en',
      plugins: [markdownPlugin],
      messages: { en: { n: '*{{n:number}}* <b>' } },
    });
    expect(i18n.t('n', { n: 1234 })).toBe('<em>1,234</em> &lt;b&gt;');
    const plain = createI18n({ locale: 'en', messages: { en: { hi: 'Hi {{name}}' } } });
    expect(plain.t('hi', { name: '<b>' })).toBe('Hi <b>');
  });
});

// Regression tests for bugs found after 0.2.0. Each test failed on 0.2.0.

describe('markdown links with parameters', () => {
  it('checks the URL after inserting parameters (a {{url}} parameter was a javascript: link)', () => {
    const i18n = createI18n({
      locale: 'en',
      plugins: [markdownPlugin],
      messages: { en: { site: 'Visit [my site]({{url}})' } },
    });
    for (const url of [
      'javascript:alert(document.cookie)',
      'java\tscript:alert(1)',
      ' data:text/html,x',
    ]) {
      expect(i18n.t('site', { url })).toBe('Visit <a href="#">my site</a>');
    }
    expect(i18n.t('site', { url: 'https://example.com/a' })).toBe(
      'Visit <a href="https:&#x2F;&#x2F;example.com&#x2F;a">my site</a>'
    );
  });
});

describe('placeholders use the configured formats', () => {
  it('applies formats.number.default and named formats ({{n:number}}, {{n:number:percent}}, {{d:date:iso}})', () => {
    const i18n = createI18n({
      locale: 'en',
      messages: {
        en: { total: '{{n:number}}', share: '{{n:number:percent}}', day: '{{d:date:iso}}' },
      },
      formats: {
        number: { default: { minimumFractionDigits: 2 }, percent: { style: 'percent' } },
        date: { iso: { year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'UTC' } },
      },
    });
    expect(i18n.t('total', { n: 5 })).toBe('5.00');
    expect(i18n.t('share', { n: 0.25 })).toBe('25%');
    expect(i18n.t('day', { d: new Date(Date.UTC(2024, 0, 15, 12)) })).toBe('01/15/2024');
    expect(i18n.formatNumber(0.25, 'percent')).toBe('25%');
  });
});

describe('translation cache keys', () => {
  it("does not return another call's text for values with the same JSON (null, NaN, Infinity)", () => {
    const i18n = createI18n({
      locale: 'en',
      messages: {
        en: { v: 'Value: {{n}}', items: { one: '{{count}} item', other: '{{count}} items' } },
      },
    });
    expect(i18n.t('v', { n: null })).toBe('Value: ');
    expect(i18n.t('v', { n: NaN })).toBe('Value: NaN');
    expect(i18n.t('v', { n: Infinity })).toBe('Value: Infinity');
    expect(i18n.t('items', { count: NaN })).toBe('NaN items');
    expect(i18n.t('items', { count: null as unknown as number })).toBe('items');
  });
});

describe('locale fallback chain', () => {
  it('falls back to the base language before the fallback locale (en-US → en, pt-BR → pt → en)', () => {
    expect(createI18n({ locale: 'en-US', messages: { en: { hi: 'Hi' } } }).t('hi')).toBe('Hi');
    const i18n = createI18n({
      locale: 'pt-BR',
      fallbackLocale: 'en',
      messages: { pt: { hi: 'Olá' }, en: { hi: 'Hi', only: 'EN' } },
    });
    expect([i18n.t('hi'), i18n.t('only')]).toEqual(['Olá', 'EN']);
    expect(createI18n({ locale: 'zh-Hant-TW', messages: { zh: { hi: '你好' } } }).t('hi')).toBe(
      '你好'
    );
  });
});

describe('markdown placeholder restoration', () => {
  it("keeps $$, $& and $' literal and restores links nested in bold", () => {
    const i18n = createI18n({
      locale: 'en',
      plugins: [markdownPlugin],
      messages: {
        en: {
          price: 'Only **$$5** today',
          amp: 'Use `$&` here',
          nested: 'See **[docs](https://x.y)**',
        },
      },
    });
    expect(i18n.t('price')).toBe('Only <strong>$$5</strong> today');
    expect(i18n.t('amp')).toBe('Use <code>$&amp;</code> here');
    expect(i18n.t('nested')).toBe('See <strong><a href="https:&#x2F;&#x2F;x.y">docs</a></strong>');
  });
});

describe('hasTranslation', () => {
  it('follows the lookup chain of t() (it checked only the exact locale), with an exact option', () => {
    const i18n = createI18n({
      locale: 'en-US',
      fallbackLocale: 'de',
      messages: { en: { hi: 'Hi' }, de: { bye: 'Tschüss' } },
    });
    expect([
      i18n.hasTranslation('hi'),
      i18n.hasTranslation('bye'),
      i18n.hasTranslation('none' as 'hi'),
    ]).toEqual([true, true, false]);
    expect(i18n.hasTranslation('hi', undefined, { exact: true })).toBe(false);
    expect(i18n.hasTranslation('hi', 'en', { exact: true })).toBe(true);
  });
});

describe('markdown code spans', () => {
  it('parses code inside bold and italic and keeps code content literal', () => {
    const i18n = createI18n({
      locale: 'en',
      plugins: [markdownPlugin],
      messages: { en: { a: 'Run **`npm i`** now', b: '*`x`*', lit: '`**not bold**`' } },
    });
    expect(i18n.t('a')).toBe('Run <strong><code>npm i</code></strong> now');
    expect(i18n.t('b')).toBe('<em><code>x</code></em>');
    expect(i18n.t('lit')).toBe('<code>**not bold**</code>');
  });
});

describe('formatRelativeTime', () => {
  it('reports the same amount before and after the base date', () => {
    const i18n = createI18n({ locale: 'en', messages: { en: { a: 'x' } } });
    const base = new Date(Date.UTC(2024, 0, 1));
    const at = (ms: number) => i18n.formatRelativeTime(new Date(base.getTime() + ms), base);
    expect([at(1), at(-1)]).toEqual(['now', 'now']);
    expect([at(1500), at(-1500)]).toEqual(['in 1 second', '1 second ago']);
    expect([at(3570e3), at(-3570e3)]).toEqual(['in 1 hour', '1 hour ago']);
    expect([at(3600e3), at(-3600e3)]).toEqual(['in 1 hour', '1 hour ago']);
  });

  it('rolls an amount that rounds up to a whole larger unit into that unit', () => {
    const i18n = createI18n({ locale: 'en', messages: { en: { a: 'x' } } });
    const base = new Date(Date.UTC(2024, 0, 1));
    const at = (ms: number) => i18n.formatRelativeTime(new Date(base.getTime() + ms), base);
    const minute = 60e3;
    const hour = 60 * minute;
    const day = 24 * hour;
    expect([at(59.5 * minute), at(-59.5 * minute)]).toEqual(['in 1 hour', '1 hour ago']);
    expect([at(23.5 * hour), at(-23.5 * hour)]).toEqual(['tomorrow', 'yesterday']);
    expect([at(6.5 * day), at(-6.5 * day)]).toEqual(['next week', 'last week']);
    expect([at(350 * day), at(-350 * day)]).toEqual(['next year', 'last year']);
    // Just below the rounding point the smaller unit stays
    expect([at(59.4 * minute), at(-23.4 * hour), at(6.4 * day), at(344 * day)]).toEqual([
      'in 59 minutes',
      '23 hours ago',
      'in 6 days',
      'in 11 months',
    ]);
    expect(at(29 * day)).toBe('in 4 weeks');
  });
});

// Errors from user callbacks (0.2.5): each test failed on 0.2.4.
describe('errors from listeners and plugin hooks are never dropped', () => {
  const messages = { en: { a: 'A' }, fr: { a: 'B' } };
  let errorSpy: ReturnType<typeof vi.spyOn>;
  let originalEnv: string | undefined;

  beforeEach(() => {
    originalEnv = process.env.NODE_ENV;
    errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => {
    process.env.NODE_ENV = originalEnv;
    errorSpy.mockRestore();
  });

  const drain = (): Promise<void> =>
    new Promise(resolve => setImmediate(() => setImmediate(resolve)));

  it('logs an error thrown by onError itself instead of swallowing it', () => {
    process.env.NODE_ENV = 'production';
    const i18n = createI18n({
      locale: 'en',
      messages,
      onError: () => {
        throw new Error('handler boom');
      },
    });
    i18n.subscribe(() => {
      throw new Error('listener boom');
    });
    expect(() => i18n.setLocale('fr')).not.toThrow();
    expect(errorSpy).toHaveBeenCalledWith(
      '[i18n] onError handler failed:',
      expect.objectContaining({ message: 'handler boom' })
    );
  });

  it('logs errors in production when no onError handler is set', () => {
    process.env.NODE_ENV = 'production';
    const i18n = createI18n({ locale: 'en', messages });
    i18n.subscribe(() => {
      throw new Error('listener boom');
    });
    i18n.setLocale('fr');
    expect(errorSpy).toHaveBeenCalledWith(
      '[i18n] Locale change listener:',
      expect.objectContaining({ message: 'listener boom' })
    );
  });

  it('does not log in production when onError handles the error (control)', () => {
    process.env.NODE_ENV = 'production';
    const onError = vi.fn();
    const i18n = createI18n({ locale: 'en', messages, onError });
    i18n.subscribe(() => {
      throw new Error('listener boom');
    });
    i18n.setLocale('fr');
    expect(onError).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'listener boom' }),
      'Locale change listener'
    );
    expect(errorSpy).not.toHaveBeenCalled();
  });

  it('reports rejections of async listeners and plugin hooks to onError', async () => {
    const rejects = async (): Promise<never> => {
      throw new Error('async boom');
    };
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown): void => {
      unhandled.push(reason);
    };
    process.on('unhandledRejection', onUnhandled);
    try {
      const reported: string[] = [];
      const i18n = createI18n({
        locale: 'en',
        messages,
        onError: (error, context) => reported.push(`${context}: ${error.message}`),
      });
      i18n.subscribe(rejects as unknown as () => void);
      // Hooks typed as synchronous may still be async functions.
      const plugin = {
        name: 'p',
        afterLoad: rejects,
        transform: rejects,
        beforeLoad: rejects,
      } as unknown as Parameters<typeof i18n.addPlugin>[0];
      i18n.addPlugin(plugin);
      i18n.addMessages('en', { b: 'B' } as unknown as Parameters<typeof i18n.addMessages>[1]);
      expect(i18n.t('a')).toBe('A');
      i18n.setLocale('fr');
      await drain();

      expect(unhandled).toEqual([]);
      expect(reported).toEqual(
        expect.arrayContaining([
          'Locale change listener: async boom',
          'Plugin p beforeLoad: async boom',
          'Plugin p afterLoad: async boom',
          'Plugin p transform: async boom',
          'Plugin p beforeLoad validation: Plugin beforeLoad must return an object, got a promise',
        ])
      );
      // As for any invalid beforeLoad result, the messages are added untransformed.
      expect(
        i18n.hasTranslation('b' as Parameters<typeof i18n.hasTranslation>[0], 'en', {
          exact: true,
        })
      ).toBe(true);
    } finally {
      process.off('unhandledRejection', onUnhandled);
    }
  });
});
