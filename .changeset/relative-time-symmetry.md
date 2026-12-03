---
'@oxog/i18n': patch
---

`formatRelativeTime()` reports the same amount for a date before the base date as for one
the same distance after it. Past differences were rounded away from zero, so a date taken a
moment ago read "1 second ago" instead of "now", and 1.5 seconds ago read "2 seconds ago"
while 1.5 seconds ahead read "in 1 second".
