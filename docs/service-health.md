# Owner service checks and alerts

The owner dashboard has a Service checks card, without a new navigation section.
Customer dashboards do not mount it; the API independently requires the configured
number-administrator role. It reports:

- Actual Twilio USD balance against the owner's notification threshold (default $5).
- Settlement exceptions, pending jobs older than 20 minutes, and worker health.
- Failed reminder requests within 24 hours, pending requests older than 15 minutes,
  and worker health. Provider acceptance is not proof of inbox delivery.
- Provider deletions pending for 15 minutes, audio expired over 36 hours ago,
  and the daily retention worker's health. Expired/deleted media remains blocked.
- Verified live Stripe events whose processing failed and which have not been
  fulfilled in the canonical billing event table. Invalid signatures create no
  operational records. Customers should not pay again to resolve a webhook delay.

Absent evidence is shown as Not yet verified; unavailable balance is never $0.
The retention heartbeat starts when the new daily worker first runs (normally
06:00 Africa/Kampala). Reminder/settlement checks become stale after 20 minutes;
daily retention becomes stale after 36 hours. Failures are also shown immediately
when their heartbeat is newer than their last successful check.

Owner emails are off by default. An owner may opt in and choose a $1–$1,000 USD
balance threshold. This threshold does not stop Twilio charges or replace paid-call
credit limits. Emails use only the owner's currently verified primary Clerk email
and contain aggregate service status, not contacts, call audio or payment details.
Existing Resend sender/key and site configuration are reused; no new variables
are required. Operational email is disabled outside Vercel Production.

The existing five-minute GitHub scheduler gains a separately authenticated service
health step. It uses the pinned workflow/repository identity and a distinct OIDC
audience. No extra scheduler service or cron subscription is introduced. Missing
deployment routes get a bounded retry; persistent/authentication failures remain
visible. Ordinary warning conditions do not fail the scheduled job.

Alert incidents have durable signatures/revisions. Unchanged incidents and counter
changes do not resend. Changed incidents have a one-hour cooldown. A lease prevents
concurrent sending; retries preserve the exact payload/key and stop within 23 hours
or eight attempts. Recipient changes cannot redirect a frozen message. A failed
delivery can be explicitly retried from the card after correcting configuration.
Preference-save errors remain visible during automatic report refreshes.

Apply `016_service_health.sql` before deployment. The new tables are operational
metadata only; no payment credit is granted, released or charged by these checks.
Verified webhook failures are recorded outside the existing payment transaction; successful fulfillment automatically removes them from the warning count.

Verification includes `tests/service-health.test.mjs`, browser fixtures at
320/390/768/1440px, and `scripts/check-service-health-storage.mjs` on the isolated
validation database. The SQL check rolls back fixtures/schema changes and tests
opt-in, leases, frozen retries, deduplication, cooldown, stale workers, retry expiry,
opt-out and payment-failure resolution. No real emails are sent in verification.
