// Smoke test for the installed @oxog/i18n-react archive (CommonJS).
const assert = require('node:assert/strict');
const { createI18n } = require('@oxog/i18n');
const { I18nProvider, T } = require('@oxog/i18n-react');
const { createElement: h } = require('react');
const { renderToString } = require('react-dom/server');

const i18n = createI18n({ locale: 'es', messages: { es: { title: 'Hola' } } });
assert.equal(
  renderToString(h(I18nProvider, { i18n }, h(T, { id: 'title', as: 'h1' }))),
  '<h1>Hola</h1>'
);
console.log('react CJS smoke ok');
