// Smoke test for the installed @oxog/i18n-vite archive (CommonJS).
const assert = require('node:assert/strict');
const plugin = require('@oxog/i18n-vite');

assert.equal(typeof plugin.i18nPlugin, 'function');
assert.equal(plugin.default, plugin.i18nPlugin);
assert.equal(plugin.i18nPlugin().name, 'vite-plugin-oxog-i18n');
console.log('vite CJS smoke ok');
