import { describe, expect, it } from 'vitest';
import { createI18n } from '../core';
import { markdownPlugin, icuPlugin } from '../plugins';
import type { Messages } from '../types';

interface TestMessages extends Messages {
  'markdown.text': '**Bold** and *italic* and `code`';
  'icu.plural': '{count, plural, =0 {no items} =1 {one item} other {# items}}';
  'icu.select': '{gender, select, male {He} female {She} other {They}} is here';
}

describe('Markdown Plugin', () => {
  it('should transform markdown syntax', () => {
    const i18n = createI18n<TestMessages>({
      locale: 'en',
      messages: {
        en: {
          'markdown.text': '**Bold** and *italic* and `code`',
        },
      },
      plugins: [markdownPlugin],
    });

    const result = i18n.t('markdown.text');
    expect(result).toBe('<strong>Bold</strong> and <em>italic</em> and <code>code</code>');
  });

  it('should handle links', () => {
    const i18n = createI18n({
      locale: 'en',
      messages: {
        en: {
          link: 'Visit [Google](https://google.com) for search',
        },
      },
      plugins: [markdownPlugin],
    });

    const result = i18n.t('link');
    // Note: The secure markdown plugin escapes forward slashes for XSS protection
    expect(result).toBe('Visit <a href="https:&#x2F;&#x2F;google.com">Google</a> for search');
  });
});

describe('ICU Plugin', () => {
  const format = (
    pattern: string,
    params: Parameters<NonNullable<typeof icuPlugin.transform>>[2],
    locale = 'en'
  ) => icuPlugin.transform?.('fixture', pattern, params, locale);

  it('uses the language plural categories for any argument name', () => {
    const polish =
      '{files, plural, =2 {exact} one {# plik} few {# pliki} many {# plików} other {# pliku}}';
    expect(format(polish, { files: 1 }, 'pl-PL')).toBe('1 plik');
    expect(format(polish, { files: 2 }, 'pl-PL')).toBe('exact');
    expect(format(polish, { files: 3 }, 'pl-PL')).toBe('3 pliki');
    expect(format(polish, { files: 5 }, 'pl-PL')).toBe('5 plików');
    expect(format(polish, { files: 1.5 }, 'pl-PL')).toBe('1,5 pliku');
    expect(format('{pages, plural, two {Two pages} other {Other}}', { pages: 2 }, 'ar')).toBe(
      'Two pages'
    );
  });

  it('formats nested branches, exact selections, offsets, and adjacent arguments', () => {
    const message =
      '{role, select, owner {{guests, plural, offset:1 =1 {Alone} one {{name} and # guest} other {{name} and # guests}}} coowner {Co-owner} other {Visitor}} {location}';
    expect(format(message, { role: 'owner', guests: 1, name: 'Ada', location: 'here' })).toBe(
      'Alone here'
    );
    expect(format(message, { role: 'owner', guests: 2, name: 'Ada', location: 'here' })).toBe(
      'Ada and 1 guest here'
    );
    expect(format(message, { role: 'owner', guests: 3, name: 'Ada', location: 'here' })).toBe(
      'Ada and 2 guests here'
    );
    expect(format(message, { role: 'coowner', location: 'here' })).toBe('Co-owner here');
    expect(format(message, { role: 'unknown', location: 'here' })).toBe('Visitor here');
    const ordinal = '{rank, selectordinal, one {#st} two {#nd} few {#rd} other {#th}}';
    expect(format(ordinal, { rank: 22 })).toBe('22nd');
  });

  it('recognizes escaped syntax, leaves legacy interpolation intact, and keeps missing values visible', () => {
    const pattern = "{items, plural, other {'#' # '{x}' isn''t {missing}}} {{account}}";
    expect(format(pattern, { items: 5, account: 'Ada' })).toBe(
      "# 5 {x} isn't {missing} {{account}}"
    );
    const missingChoice = '{items, plural, other {# things}}';
    expect(format(missingChoice, {})).toBe(missingChoice);
    const malformed = '{role, select, owner {Owner}';
    expect(format(malformed, { role: 'owner' })).toBe(malformed);
  });

  it('uses the fallback message language and the original interpolation syntax together', () => {
    const i18n = createI18n({
      locale: 'pl',
      fallbackLocale: 'en',
      messages: {
        pl: {},
        en: { files: '{files, plural, one {One} few {Wrong} other {# files}} for {{name}}' },
      },
      plugins: [icuPlugin],
    });
    expect(i18n.t('files', { files: 2, name: 'Ada' })).toBe('2 files for Ada');
  });

  it('never interpolates placeholders that arrive inside a parameter value', () => {
    const i18n = createI18n({
      locale: 'en',
      messages: { en: { hi: 'Hi {name}', both: 'Hi {name}, {{greeting}}' } },
      plugins: [icuPlugin],
    });
    // A user-supplied value must not be able to pull in another parameter
    expect(i18n.t('hi', { name: '{{secret}}', secret: 'LEAK' })).toBe('Hi {{secret}}');
    expect(i18n.t('hi', { name: '{{{secret}}}', secret: 'LEAK' })).toBe('Hi {{{secret}}}');
    expect(i18n.t('both', { name: '{x}', greeting: 'hello', x: 'LEAK' })).toBe('Hi {x}, hello');
  });

  it('should handle plural rules', () => {
    const i18n = createI18n<TestMessages>({
      locale: 'en',
      messages: {
        en: {
          'icu.plural': '{count, plural, =0 {no items} =1 {one item} other {# items}}',
        },
      },
      plugins: [icuPlugin],
    });

    expect(i18n.t('icu.plural', { count: 0 })).toBe('no items');
    expect(i18n.t('icu.plural', { count: 1 })).toBe('one item');
    expect(i18n.t('icu.plural', { count: 5 })).toBe('5 items');
  });

  it('should handle select rules', () => {
    const i18n = createI18n<TestMessages>({
      locale: 'en',
      messages: {
        en: {
          'icu.select': '{gender, select, male {He} female {She} other {They}} is here',
        },
      },
      plugins: [icuPlugin],
    });

    expect(i18n.t('icu.select', { gender: 'male' })).toBe('He is here');
    expect(i18n.t('icu.select', { gender: 'female' })).toBe('She is here');
    expect(i18n.t('icu.select', { gender: 'unknown' })).toBe('They is here');
  });

  it('should handle complex ICU patterns', () => {
    const i18n = createI18n({
      locale: 'en',
      messages: {
        en: {
          complex:
            '{name} has {count, plural, =0 {no messages} =1 {one message} other {# messages}}',
        },
      },
      plugins: [icuPlugin],
    });

    expect(i18n.t('complex', { name: 'John', count: 0 })).toBe('John has no messages');
    expect(i18n.t('complex', { name: 'John', count: 1 })).toBe('John has one message');
    expect(i18n.t('complex', { name: 'John', count: 5 })).toBe('John has 5 messages');
  });
});

describe('Plugin System', () => {
  it('should allow adding plugins dynamically', () => {
    const i18n = createI18n({
      locale: 'en',
      messages: {
        en: {
          text: '**Bold text**',
        },
      },
    });

    // Without plugin
    expect(i18n.t('text')).toBe('**Bold text**');

    // Add plugin
    i18n.addPlugin(markdownPlugin);
    expect(i18n.t('text')).toBe('<strong>Bold text</strong>');
  });

  it('should allow removing plugins', () => {
    const i18n = createI18n({
      locale: 'en',
      messages: {
        en: {
          text: '**Bold text**',
        },
      },
      plugins: [markdownPlugin],
    });

    // With plugin
    expect(i18n.t('text')).toBe('<strong>Bold text</strong>');

    // Remove plugin
    i18n.removePlugin('markdown');
    expect(i18n.t('text')).toBe('**Bold text**');
  });

  it('should support custom plugins', () => {
    const upperCasePlugin = {
      name: 'uppercase',
      transform: (key: any, value: string) => value.toUpperCase(),
    };

    const i18n = createI18n({
      locale: 'en',
      messages: {
        en: {
          text: 'hello world',
        },
      },
      plugins: [upperCasePlugin],
    });

    expect(i18n.t('text')).toBe('HELLO WORLD');
  });

  it('should handle plugin load hooks', () => {
    let beforeLoadCalled = false;
    let afterLoadCalled = false;

    const hookPlugin = {
      name: 'hooks',
      beforeLoad: (locale: string, messages: any) => {
        beforeLoadCalled = true;
        return { ...messages, hooked: 'yes' };
      },
      afterLoad: () => {
        afterLoadCalled = true;
      },
    };

    const i18n = createI18n({
      locale: 'en',
      messages: {
        en: {},
      },
      plugins: [hookPlugin],
    });

    i18n.addMessages('en', { test: 'value' });

    expect(beforeLoadCalled).toBe(true);
    expect(afterLoadCalled).toBe(true);
    expect(i18n.t('hooked')).toBe('yes');
  });
});
