---
'@oxog/i18n-vite': patch
---

Documentation: the README's "Generated types" example did not compile. It used an `en`
catalog it never imported, and a catalog from `virtual:i18n/locales/en` (typed as the
generic `MessageTree`) is rejected by `createI18n<TranslationSchema>`. The example now
imports the catalog as a JSON module and says why. Every README example of the four
packages is now run or type-checked by the test suites.
