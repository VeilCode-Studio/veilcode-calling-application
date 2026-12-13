# Receiving calls

The initial release supports the existing owner pilot (CLERK_ALLOWED_USER_IDS).
Customer inbound calling stays disabled until inbound pricing and credit handling
are approved. Verified external caller IDs do not receive calls through Twilio.

1. Apply migrations/014_inbound_calls.sql before deploying the new application.
2. Set TWILIO_INBOUND_ENABLED=true in Production.
3. Set TWILIO_INBOUND_ROUTES to a JSON array of unique assignments:
   [{"number":"+442079460123","operatorId":"user_owner"}].
   Use actual Twilio-owned voice numbers and an explicitly approved Clerk owner.
4. Deploy, then set each assigned number's incoming Voice URL to
   https://call.veilcode.studio/api/voice/inbound (POST).
   Save the previous number configuration before changing it. Do not change the
   outbound TwiML application, messaging configuration or other number settings.
5. Sign in and click Enable incoming calls. The on/off preference is saved per
   account in this browser and automatically re-registers after refresh. Tokens
   are fetched again and never stored. Turning off syncs across tabs. Only one
   browser tab receives; other enabled tabs wait and take over when it closes.
   A browser may require clicking Enable ring sound after a refresh, even while
   the receiving connection is ready.
   Keep it open and allow microphone access. Answer, decline, mute and hang up
   in the incoming-call dialog. Recording requires the existing consent control.

Unanswered calls ring for 25 seconds, then hear an unavailable message. Voicemail
and telephone forwarding are not enabled in this release. Connected calls have
a one-hour cap. Mobile browsers cannot guarantee receiving calls in background.
History displays the external caller, incoming direction and missed outcomes;
recordings retain the existing access and retention policies. Provider costs are
captured with the telephone and browser legs classified for inbound direction.

Verify with an external phone: answer with two-way audio, decline, let it time
out, hang up while ringing, call while outbound is active, navigate between pages,
try a second tab, and check history, recording consent and costs. Mocked tests
cannot confirm carrier delivery, microphone permissions or real audio quality.

Rollback: restore the saved number Voice URL/application settings first, turn
TWILIO_INBOUND_ENABLED off and deploy. Retain the additive direction column and
call history. Do not erase call records to roll back routing.
