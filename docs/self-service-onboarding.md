# Self-service onboarding and introductory credit

This release prepares signup for launch after Twilio compliance paperwork. It does not open signup automatically, purchase numbers or change the active published offer. No new environment variables are required.

## Customer journey

1. Sign up through Clerk and verify the primary email. Enter only a name, country and phone number you control. Existing business profiles remain intact.
2. Consent to a verification call. Twilio calls that phone; enter the six-digit code displayed in VeilCall on the telephone keypad. Only Twilio's authenticated verification callback can activate the outgoing identity. Account access and eligible existing-number requests no longer require manual owner approval when self-service is released. Rejected/suspended accounts remain restricted.
3. Accept the current published agreement and expressly request immediate service. A qualifying new account receives $1 USD promotional calling credit for seven days, without a card or subscription. Open the dialer, review the destination quote and choose when to start the call.
4. Voluntarily choose the $19.99 monthly plan. Purchased $10/$25/$50 credit remains separate. Stripe's signed webhooks continue to establish paid entitlement; a checkout redirect is not proof of payment. The trial never converts automatically.

An external verified phone remains with its existing carrier. It is an outgoing caller ID, not a newly provisioned VeilCall incoming number. Dedicated numbers remain unavailable pending paperwork and provider provisioning. The trial covers supported outgoing UK/Australia routes, not incoming calls or number rental.

## Funding and abuse limits

Promotional funds live in `veilcall_trial_grants`, separate from purchased balances and the cash ledger. Quotes/reservations bind the funding source. Trial calls are limited to three minutes and available credit; one outstanding call and the shared $10 UTC daily usage cap still apply. Unused holds return to the original allowance without extending expiry. Calls started before expiry can settle afterward using canonical provider evidence. Repeated settlement is idempotent. Expired promotional credit cannot be refunded or converted to cash. Paid credit and existing refunds retain their original behavior.

One grant is allowed per account, verified email digest and verified phone digest, with ten grants globally per UTC day. Existing verification limits and durable endpoint quotas remain in force. Owners, restricted accounts and accounts with prior paid service cannot claim a new trial. Duplicate activation cannot reset expiry or usage. These controls reduce abuse but are not proof that two independent email/phone pairs belong to different people; monitor the finite daily liability before increasing limits.

Existing caller-specific published rates remain exact. For other verified callers, each supported route uses the highest published standard route price or 150% of the exact matched supplier tariff plus the browser/recording/storage allowance, whichever is higher, rounded upward to a thousandth of a dollar per minute. The most expensive matching origin prefix wins. Currency or identity mismatch, unavailable pricing and unsupported routes fail closed. The customer sees and accepts the immutable quote before any hold or call.

## Release sequence

Apply additive migrations through `021_self_service_trial.sql` before deploying this code. Migration 021 was not applied persistently by implementation checks. Test in the isolated validation database with rollback fixtures and stubbed provider responses; never run signup/verification/trial automation against production.

Keep the active offer unchanged while paperwork is pending. After compliance is ready, review the new `2026-12-self-service-v1` policy edition and standard route prices, enable the owner offer's **Self-service launch** checkbox, stage it and explicitly publish it through the existing release controls. The existing live-commerce switch, matching Twilio account and pause controls also apply. An older offer without `selfServe: true` keeps the new trial/automatic setup closed. Pausing admission must not prevent existing calls from settling.

Use `npm test`, `npm run lint`, `npm run typecheck`, `npm run build`, and `node scripts/check-self-service-storage.mjs`. The storage script pins the isolated validation hostname, substitutes deterministic provider/Clerk fixtures and rolls back schema changes and records. Browser fixtures under ignored `artifacts/ui-qa` intercept all APIs; they make no real verification calls, grants or payments.

Implementation verification passed the rollback storage script: minimal automatic setup; an idempotent $1 grant and unchanged seven-day expiry; duplicate-email and owner exclusions; three-minute trial quotes; one outstanding hold; canonical settlement after expiry exactly once; no purchased-balance debit; paid upgrade behavior; and unused holds returning to their original bucket. Responsive browser fixtures passed at 320, 390, 768 and 1440 pixels, including explicit consent, telephone verification code instructions, trial activation, persistent payment feedback and disabled prelaunch actions. All verification providers were stubbed.

The final local suite passed 250 tests, lint and type checks. Production compilation, generated-route type checks and static generation succeeded; the final build command exited on the pre-existing Next.js `SecurityFatalError` upgrade advisory, including on retry. The framework upgrade remains deferred by the owner's instruction. These changes have not been deployed and self-service remains unpublished.
