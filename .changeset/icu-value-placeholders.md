---
'@oxog/i18n': patch
---

With the ICU plugin, a parameter value inserted through `{name}` was scanned again by the
`{{name}}` interpolation that runs afterwards, so a user-supplied value such as `{{secret}}`
was replaced with another parameter's value. Text inside parameter values is now always
output as given.
