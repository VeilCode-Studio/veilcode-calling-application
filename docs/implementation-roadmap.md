# Focused reliability releases

Approved scope: implement the application review recommendations, push each
feature separately, and keep controls within existing workflows where possible.

| Release | Scope | Evidence / status |
| --- | --- | --- |
| 1 | Correct inbound participants across callbacks, contact matching, reminders, emails and dashboard | Pushed in `4aa4022`; 206 tests, lint/typecheck/build and read-only SQL regression passed |
| 2a | Missed-call history filters, contact matching and callback recovery actions | Pushed in `a238e26`; 209 tests, lint/typecheck/build, read-only SQL and browser checks at 320/390/768/1440px; published as a separate missed-call recovery commit |
| 2b | Optional private voicemail with explicit caller choice and retention | Pushed in `6a36922`; 213 tests, lint/typecheck/build, isolated rollback SQL and browser checks at 320/390/768/1440px; GitHub CI passed |
| 3 | Owner attention panel and deduplicated alerts for provider balance and operational failures | Pushed in `af20b68`; 219 tests, lint/typecheck/build, scheduler syntax, isolated rollback SQL and compiled-style browser checks; published separately with opt-in emails off by default |
| 4 | Microphone/speaker selection, microphone check and understandable call quality feedback | Pushed in `a6ad980`; 224 tests, lint/typecheck/build and compiled-style browser fixtures at 320/390/768/1440px; published separately |
| 5 | Customer inbound routing with account isolation and explicit inbound pricing/admission | Verified: 241 tests, lint/typecheck/build, isolated incoming/outgoing financial SQL, responsive owner/customer controls and active-call continuity fixtures; published separately |
| 6 | Account-scoped do-not-call controls enforced during outgoing call authorization | Pushed in `f48387a`; 228 tests, lint/build, isolated suppression and live-pilot SQL regressions, browser checks at 320/390/768/1440px; published separately |
| 7 | Pull-request tests, lint and type checking | Pushed in `fee3710` plus lockfile repair `c0f7a14`; clean Linux run [49151772063](https://github.com/VeilCode-Studio/veilcode-calling-application/actions/runs/49151772063) passed |
| 8 | Assisted, auditable account export/deletion requests preserving required billing evidence | Pushed in `5c1f212`; 232 tests, lint/typecheck/build, rollback SQL and browser checks at 320/390/768/1440px; published separately; processing remains assisted |
| 9 | Durable request throttling for sensitive calling/onboarding/payment endpoints | Pushed in `b300420`; 230 tests, lint/typecheck/build and rollback SQL for exhaustion, ownership/action isolation, reset and cleanup; published separately |

Preserve live/test separation, owner calling access, recording consent and private
media, accepted prices, credit holds, provider reconciliation and customer isolation.
Do not add campaigns, a CRM, team management, transcription or a native app.
No real test calls, charges, outbound emails or destructive cleanup are implied by
automated verification. Verify with isolated fixtures and read-only checks first.

## Review and rollout

All approved recommendations are implemented as separate feature commits on
`feat/pilot-reliability`, reviewed together in
[PR 7](https://github.com/VeilCode-Studio/veilcode-calling-application/pull/7).
This implementation work does not deploy production or persist database migrations.

Apply additive migrations 015 through 020 to the intended deployment database
before releasing this branch. The standard migration runner is `npm run db:migrate`;
verify the target environment/host before running it. SQL verification used the
isolated validation database with all schema and fixtures rolled back.

No new environment variables are required. Existing voicemail and owner-email
preferences remain opt-in. Customer incoming requires a provider-owned assigned
number, direct Twilio webhook configuration, a successful cost check, an owner
published price, explicit customer acceptance and normal paid-account admission.
Do not publish prices or accept charges for a real customer as an automated rollout
step. Assisted data requests require actual scoped support work before completion.

No actual calls, recordings, charges, reminder emails or customer deletions were
performed by automated verification. The previously deferred framework upgrade
is outside this feature release.
