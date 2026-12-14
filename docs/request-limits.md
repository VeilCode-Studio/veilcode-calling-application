# Sensitive request limits

Migration 018 adds one bounded counter per authenticated account and action.
Atomic PostgreSQL upserts share the limit across tabs and serverless instances.
The database clock defines fixed windows. There is no new cache service, IP
tracking, client-controlled limit or owner exemption.

| Action | Limit |
| --- | --- |
| Outgoing or incoming token (separate buckets) | 60 / 5 minutes |
| Call quotes | 30 / minute |
| Call authorization | 20 / minute |
| Number verification calls | 3 / hour |
| Number requests | 10 / hour |
| Business profile changes | 30 / hour |
| Checkout or billing portal (separate buckets) | 10 / 10 minutes |
| Contact import preview/import | 20 / 10 minutes |
| Owner incoming checks/publication | 30 / 10 minutes |
| Customer incoming settings | 20 / 10 minutes |
| Account data request changes | 10 / hour |
| Owner data request reviews | 60 / hour |
| Do Not Call changes | 60 / 10 minutes |

Limits run after session/origin checks and before request parsing or external
provider work. A rejected attempt returns HTTP 429, a visible wait duration and
Retry-After. Unavailable storage returns 503 and refuses the protected action.
Existing number ownership, accepted quote, billing and consent checks still run.

Signed Twilio and Stripe callbacks, reconciliation and retention are excluded so
normal provider retries cannot be accidentally throttled. Counters do not contain
numbers, payment details or audio. The existing authenticated service-health job
removes at most 1,000 counter rows older than two days per run. Apply migration
018 before deploying these endpoint changes.

Validation exercises actual SQL budgets, account/action isolation, fixed-window
reset and cleanup in an isolated rollback transaction. Route regressions prove
blocked requests never invoke number verification or Stripe checkout. Existing
unit tests, lint, typecheck and build also run. No provider calls or charges are
made during these checks.
