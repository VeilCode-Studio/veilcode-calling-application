# Private voicemail

My phone numbers contains an optional voicemail preference for accounts with
incoming routing and recording enabled. It is off by default. No new environment
variables are required; apply migration `015_voicemail.sql` before deployment.

An unanswered call keeps its missed-call outcome. If enabled, the caller hears
the purpose of recording and audio retention period, and must press 1. Silence,
other digits and a hung-up caller do not start recording. The choice is short-lived
and one-use, and is stored separately from live-call participant consent. A message
is limited to 60 seconds. Answered conversations do not enter this flow.

Signed callbacks fetch canonical recording metadata from Twilio and bind its
account, call, recording source and creation time to the accepted session. Callback
media URLs are never fetched. One session admits one recording. The retention
period announced to the caller is saved with the session; later setting changes
or duplicate callbacks cannot extend it. Live-call consent is never synthesized.

Voicemail appears in Call history with its matched caller, private player,
download, deletion and callback actions. Existing authenticated media delivery,
expiry checks, tombstones and the daily audio deletion worker apply. Deletion or
expiry cannot be reversed by a late callback. Turning voicemail off stops new
offers; existing messages retain their original expiry.

Provider incoming-call, recording and storage charges can apply. This release
uses the currently approved owner inbound route; customer inbound admission and
pricing remain a separate release. Browser availability is not needed for the
provider's voicemail flow. No transcription or SMS service is introduced.

Verification: `node --test tests/voicemail.test.mjs tests/inbound.test.mjs` and
`VOICEMAIL_TEST_HOST=<isolated validation hostname> node scripts/check-voicemail-storage.mjs`.
The storage check is restricted to the validation database and rolls back its
fixtures and schema changes. It checks opt-in, one-use acceptance, consent
separation, canonical binding, ownership, fixed expiry and deletion tombstones.
It places no calls or recordings and sends no email.
