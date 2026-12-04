---
'@oxog/i18n': patch
---

`addMessages()` keeps message keys named `constructor` and `prototype` (for example
`roles.constructor`): they were dropped with a "dangerous property" warning, although the same
catalog passed to `createI18n()` translated them. Only `__proto__` is still skipped. Locale codes
named like `Object.prototype` members also get their own catalog: `addMessages('constructor', …)`
threw "Invalid target for deepMerge" and `addMessages('__proto__', …)` lost the messages.
