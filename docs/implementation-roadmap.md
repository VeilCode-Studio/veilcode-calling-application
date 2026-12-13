# Focused reliability releases

Approved scope: implement the application review recommendations, push each
feature separately, and keep controls within existing workflows where possible.

| Release | Scope | Evidence / status |
| --- | --- | --- |
| 1 | Correct inbound participants across callbacks, contact matching, reminders, emails and dashboard | Pushed in `4aa4022`; 206 tests, lint/typecheck/build and read-only SQL regression passed |
| 2a | Missed-call history filters, contact matching and callback recovery actions | Verified: 209 tests, lint/typecheck/build, read-only SQL and browser checks at 320/390/768/1440px; published as a separate missed-call recovery commit |
| 2b | Optional private voicemail with explicit caller choice and retention | Pending |
| 3 | Owner attention panel and deduplicated alerts for provider balance and operational failures | Pending |
| 4 | Microphone/speaker selection, microphone check and understandable call quality feedback | Pending |
| 5 | Customer inbound routing with account isolation and explicit inbound pricing/admission | Pending |
| 6 | Account-scoped do-not-call controls enforced during outgoing call authorization | Pending |
| 7 | Pull-request tests, lint and type checking | Implemented with pinned official actions, read-only checkout and no production secrets; awaiting first GitHub run |
| 8 | Assisted, auditable account export/deletion requests preserving required billing evidence | Pending |
| 9 | Durable request throttling for sensitive calling/onboarding/payment endpoints | Pending |

Preserve live/test separation, owner calling access, recording consent and private
media, accepted prices, credit holds, provider reconciliation and customer isolation.
Do not add campaigns, a CRM, team management, transcription or a native app.
No real test calls, charges, outbound emails or destructive cleanup are implied by
automated verification. Verify with isolated fixtures and read-only checks first.
