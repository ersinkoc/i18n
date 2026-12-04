---
'@oxog/i18n': patch
---

Errors from `subscribe()` listeners and plugin hooks are no longer dropped: an error thrown by
the `onError` handler itself is logged with `console.error` instead of being swallowed, and
without an `onError` handler errors are logged in production too (they were only logged outside
production). A listener or plugin hook (`transform`, `beforeLoad`, `afterLoad`) that returns a
rejected promise is reported to `onError` instead of causing an unhandled rejection, and a
promise returned by `beforeLoad` is reported as an invalid result instead of being merged as a
catalog.
