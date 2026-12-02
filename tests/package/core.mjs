// Smoke test for the installed @oxog/i18n archive (ESM).
import assert from 'node:assert/strict';
import { createI18n, icuPlugin, getPluralForm } from '@oxog/i18n';

const i18n = createI18n({
  locale: 'ru',
  fallbackLocale: 'en',
  plugins: [icuPlugin],
  messages: {
    ru: {
      apples: {
        one: '{{count}} яблоко',
        few: '{{count}} яблока',
        many: '{{count}} яблок',
        other: '{{count}} яблока',
      },
    },
    en: {
      greeting: 'Hello {{name}}!',
      user: { profile: { title: 'Profile' } },
      files: '{count, plural, one {# file} other {# files}}',
    },
  },
});

assert.deepEqual(
  [1, 2, 5, 21].map(count => i18n.t('apples', { count })),
  ['1 яблоко', '2 яблока', '5 яблок', '21 яблоко']
);
assert.equal(i18n.t('greeting', { name: 'World' }), 'Hello World!');
assert.equal(i18n.t('user.profile.title'), 'Profile');
assert.equal(i18n.t('files', { count: 3 }), '3 files');
assert.equal(i18n.t('user'), 'user');
assert.equal(i18n.t('constructor'), 'constructor');
assert.equal(getPluralForm('ar', 11), 'many');

let notified = 0;
i18n.subscribe(() => notified++);
i18n.addMessages('ru', { lazy: 'Загружено' });
assert.equal(i18n.t('lazy'), 'Загружено');
assert.equal(notified, 1);
console.log('core ESM smoke ok');
