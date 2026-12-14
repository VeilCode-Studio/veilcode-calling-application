# Customer incoming calling

Legacy owner routes remain separate and retain their existing pilot treatment.
No historical call is backfilled into the paid queue. New customer routing is off
until an active provider-owned number is assigned, the owner verifies its setup
and cost, publishes a covered rate, and the customer explicitly accepts and enables
that version in My phone numbers. External verified caller IDs cannot receive.

The owner controls expand inside Number requests. Check Twilio setup reads the
canonical number SID, account, voice capability, direct webhook URL/method and exact
USD incoming tariff. Direct Voice URL must POST to /api/voice/inbound; custom
TwiML-app, trunk and fallback routing must be cleared. The initial customer pilot
supports ordinary US/Canada/UK/Australia provisioned landline/mobile numbers, not
premium, toll-free or special-number tariffs. These controls do not buy numbers or
change Twilio configuration. The UI describes the manual setup if a check fails.

The floor adds the existing conservative USD 0.007 per-minute browser, recording
and storage allowance to the exact incoming tariff. It is a supplier-cost floor,
not a margin or tax guarantee. The owner chooses and confirms the published USD
price. Rates and acceptance versions are immutable snapshots; new publication
requires fresh customer acceptance. A changed commercial offer also requires
publication against that offer. Existing policy editions are not rewritten.

## Admission and settlement

Before returning Dial, the signed incoming webhook fetches the canonical call and
owned number. Admission checks the current provider binding, approval, published
commercial offer and policy service readiness, live paid subscription, accepted
incoming rate, current cost coverage, available live credit, the existing shared
USD 10 UTC daily cap and one-active-or-unsettled-call rule. The call record, hold
and durable settlement job commit together. There is no browser-supplied duration
or caller-selected account. Invalid or unavailable admission returns Reject before
a browser leg is created. Outgoing Do Not Call suppression does not block incoming.

Each incoming call reserves up to five started minutes, limited by credit and the
daily cap. Conversation time is one minute shorter than the reservation (at most
four minutes), leaving a minute for provider final handling. At least two minutes
of credit is required. There is no separate attempt fee. Customer voicemail is not
included in this rate, so the paid result endpoint ends the call without prompts.

Canonical Twilio incoming phone-leg duration determines the final charge, including
provider-connected handling even if the browser was not answered. The customer
acceptance and incoming dialog explain this. Call history keeps the browser
conversation outcome/duration separate from billed phone-leg duration. Unused
holds release after reconciliation, and no charge exceeds the hold. Exceptional
provider overruns preserve evidence and pause the account for owner review using
the existing capped-ledger behavior. A completed root with a missing browser leg
is held for provider evidence/review; a canonical terminal unanswered root can
prove zero duration without guessing a free completed call.

Owner pause, customer pause, changed price, lost assignment, suspension, stale
provider checks or uncovered costs refuse new admission. Pausing does not prevent
already admitted calls from settling. Closing a browser is not a service pause;
customers use Pause incoming service to refuse future calls. The browser still
needs to remain open, registered and permitted to use its microphone to answer.
Recording has separate explicit consent and private-media controls.

The existing service-health scheduler refreshes up to four stale published number
checks per run. A successful check is valid for one hour; stale or failed checks
fail closed. The owner attention panel reports affected accepted numbers. No new
worker or dashboard route is introduced. Larger number fleets would need review
of this bounded refresh capacity before onboarding.

## Release and verification

Apply migrations through 020 before deploying. Existing incoming and live-billing
environment gates must be enabled; Stripe test/preview mode cannot admit paid
incoming calls. Do not auto-publish prices or accept charges for real customers as
a deployment step. No new environment variables are required.

Verify unit/provider fixtures, the isolated rollback SQL suite (price changes,
account and provider isolation, funds, shared limits, pause/revocation, one hold,
canonical duration and idempotent settlement), production build and responsive
browser controls. Provider fixtures and browser checks make no actual calls,
recordings, payments or Twilio configuration changes. A subsequent explicitly
arranged customer test call is appropriate after the owner/customer opt-ins.

References: [Twilio Dial](https://www.twilio.com/docs/voice/twiml/dial),
[canonical Call resource](https://www.twilio.com/docs/voice/api/call-resource),
[exact-number pricing](https://www.twilio.com/docs/voice/pricing-api/voicenumber-resource)
and [Reject behavior](https://www.twilio.com/docs/voice/twiml/reject).
