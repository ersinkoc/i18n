// Smoke test for the installed @oxog/i18n-react archive (ESM, server rendering).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createI18n } from '@oxog/i18n';
import { I18nProvider, T, Trans } from '@oxog/i18n-react';
import { createElement as h } from 'react';
import { renderToString } from 'react-dom/server';

const i18n = createI18n({
  locale: 'en',
  messages: { en: { title: 'Hello', welcome: 'Welcome {{name}}', link: 'Read <0>docs</0>' } },
});
const html = renderToString(
  h(
    I18nProvider,
    { i18n },
    h(T, { id: 'title' }),
    h(Trans, {
      id: 'welcome',
      values: { name: '<0>admin</0><img src=x>' },
      components: { 0: h('a', { href: '/admin' }) },
    }),
    h(Trans, { id: 'link', components: { 0: h('a', { href: '/docs' }) } })
  )
);
assert.equal(
  html,
  '<span>Hello</span><span>Welcome &lt;0&gt;admin&lt;/0&gt;&lt;img src=x&gt;</span><span>Read <a href="/docs">docs</a></span>'
);

// React Server Component frameworks need the client directive on the bundle.
const entry = createRequire(import.meta.url).resolve('@oxog/i18n-react');
assert.match(readFileSync(entry, 'utf8'), /^['"]use client['"];/);
console.log('react ESM smoke ok');
