// Smoke test for the installed @oxog/i18n archive (CommonJS).
const assert = require('node:assert/strict');
const { createI18n } = require('@oxog/i18n');

const i18n = createI18n({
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
assert.deepEqual(
  [1, 3, 5].map(count => i18n.t('f', { count })),
  ['1 plik', '3 pliki', '5 plików']
);
assert.equal(require('@oxog/i18n/package.json').name, '@oxog/i18n');
console.log('core CJS smoke ok');
