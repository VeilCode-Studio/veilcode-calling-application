# Assisted account data requests

Your data is available from the account menu and /account/data. This page and
its API require a Clerk session but do not require calling approval, so suspended
or not-yet-approved users retain a request channel. Onboarding and blocked access
screens also link to it. Contact support@veilcode.studio if you cannot sign in.

Users can request an export or a deletion review, acknowledge the processing
scope, supply optional context, track the response and withdraw a request while
it is awaiting review. One open request per account/type prevents duplicates.
Lists paginate completely; they do not silently truncate to the first page.

Owners open Account data requests within Customer access. They can start work,
record why a request cannot be fulfilled, and mark completed work only with a
response, secure delivery/retention reference and explicit completion attestation.
The API and database enforce this evidence. Revision checks prevent stale reviews
from overwriting a newer decision. State changes append an actor audit.

This is an assisted workflow, not an automated export or erasure tool. No request
or review action deletes contacts, recordings, financial evidence, a Clerk account,
Stripe subscriptions or Twilio numbers. Completion means the owner has actually
performed and documented the stated work through the appropriate scoped tools.
Never mark a request complete merely because its review was saved.

## Processing checklist

Verify the requester and scope before disclosing or erasing data. For exports,
include the requested account-owned contacts, call/review/follow-up data, relevant
consent records and billing records. Deliver privately to the verified requester;
record a case/receipt reference, not a public file URL or credential. Existing
recording downloads remain authenticated and subject to expiry.

For deletion, explain which data can be erased and which billing, payment, fraud,
dispute or required audit evidence must remain and why. Coordinate cancellation,
number release and provider media/identity actions separately with appropriate
confirmation. Do not delete ledgers, active holds, settlement evidence or required
acceptances through ad-hoc account cascades. Apply retention and preserve recording
tombstones so a late webhook cannot resurrect deleted audio. Record the work and
retained scope in the requester-visible response before attesting completion.

No sensitive documents or attachments are accepted in this workflow. Notes and
completion references are visible to the requester. Published legal editions are
unchanged. Migration 019 must precede deployment.

Validation: unit/API ownership and transition guards, isolated rollback SQL for
revision conflicts, duplicate requests, audits, complete pagination and retention
of financial records; browser fixtures at 320/390/768/1440px; lint/types/build.
Automated checks never carry out an actual customer export or deletion.
