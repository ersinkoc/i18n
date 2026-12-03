---
'@oxog/i18n': patch
---

`formatRelativeTime()` no longer reports an amount that rounds up to a whole larger unit in the
smaller one: 59.5 minutes ahead read "in 60 minutes" while 60 minutes read "in 1 hour", and
23.5 hours, 6.5 days and 350 days read "in 24 hours", "in 7 days" and "in 12 months". They now
read "in 1 hour", "tomorrow", "next week" and "next year" (and the same in the past).
