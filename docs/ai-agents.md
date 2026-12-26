# AI agents

An agent answers phone calls as a persona you define, using product facts and lessons you teach it. Open it at `/console/agents`.

## How it works

1. A caller dials the workspace number. Twilio calls `/api/voice/inbound`.
2. The agent picks up at once (**Answers every call**) or after the browser goes unanswered (**Answers calls you miss**).
3. TwiML opens `<Connect><ConversationRelay>`. Twilio handles speech recognition and the voice, and exchanges text over a WebSocket at `/api/voice/agent/socket`.
4. The server streams replies from OpenAI. The agent can check free times, take a booking, end the call or pass the caller to the owner's browser.
5. The transcript is saved, summarised and shown under **Calls**.

If the agent cannot start, the call rings the browser as usual.

## Training

- **Persona:** name, business, role, goal, tone, opening line, rules and voice.
- **Products:** summary, price, benefits, common questions and objections.
- **Fill from website:** reads up to six public pages of a business's site and suggests its name, products, common questions, services and opening hours. You tick what to add. Existing text is kept unless you tick a replacement, and everything goes into the draft. If a site blocks automated readers or needs scripts to show its text, paste the text instead.
- **Practice:** a typed conversation using the current draft and the same model as a call.
- **Lessons:** press **Correct** on any reply, in practice or in a real transcript, to save what the agent should do instead.
- **Versions:** edits stay in a draft. Publishing creates a numbered version, and calls only use published versions.

## Business setups

**New agent** offers three general roles and 11 business setups: clinic, salon, barbershop, plumbing, electrical, heating and cooling, handyman, property, restaurant, hotel and tours. Each brings a role, rules, services, opening hours and the details to collect. Hotels and tours take requests; the rest book on the call. They live in `src/lib/agent-templates.ts`.

Clinics give no medical advice. The home repair setups deal with danger, such as a gas smell or sparks, before anything else. Every agent sends callers in danger to their local emergency number first.

## Demos on a call

1. In **New agent**, turn on **Create a made-up demo business**, pick one and publish it.
2. Turn on **Offer as a demo**.

The agent answering calls can then switch the caller to that business, with its own voice and bookings, on the same call. The demo opens by saying that the business is made up. The caller can ask to go back at any time, and a demo cannot hang up or transfer the call. Demo bookings are marked as demos and deleted with the transcripts.

## Bookings

Turn bookings on in the agent's **Bookings** tab, with services, opening hours, time zone and any details to collect.

- **Books on the call:** the agent checks free times, reads the booking back, and saves it after a yes.
- **Takes requests:** the agent notes what the caller wants. You confirm it at `/console/bookings`.
- Callers can move or cancel only bookings made from their own number, after giving the matching name.
- Capacity is checked under a lock, so two callers cannot take the last place. Repeating an action does not book twice.
- One call can make at most three new bookings.
- Practice uses the same actions but saves nothing.

VeilCall does not message the customer when you confirm, move or cancel a booking.

## Safeguards

- Every call opens by saying that the caller is speaking to an AI and that the call is transcribed. The owner cannot remove this.
- The agent only states facts it has been given, and never asks for card numbers, passwords or ID numbers.
- Socket connections need a valid Twilio signature and a one-time token.
- Website reading only connects to public internet addresses, checks every redirect, and limits size and time. Prices that do not appear on the pages are dropped.
- Transcripts are deleted on the same schedule as recordings.
- Calls wrap up at 12 minutes, inside the 800-second function limit.

## Setup

1. Accept Twilio's AI/ML addendum in the Console, under Voice > Settings.
2. Run `npm run db:migrate` (migrations `025_ai_agents.sql`, `026_bookings.sql` and `027_agent_demos.sql`).
3. Set `OPENAI_API_KEY` and `AI_AGENTS_ENABLED=true`. `OPENAI_AGENT_MODEL` is optional.
4. Deploy to Vercel. The WebSocket does not run under `next dev`.

Agents are available to the owner accounts in `CLERK_ALLOWED_USER_IDS` and to owner-routed numbers in `TWILIO_INBOUND_ROUTES`.

## Limits

English only. Agents do not make outbound calls. ConversationRelay and model charges are not included in the call-cost page.

## Checks

`npm test` covers the agent in `tests/ai-agents.test.mjs` bookings in `tests/bookings.test.mjs`, and setups and demos in `tests/agent-demos.test.mjs`. `scripts/check-ai-agents-storage.mjs` tests storage against an isolated database and rolls everything back. `scripts/check-bookings-storage.mjs` tests bookings there, including simultaneous callers, in a temporary schema that it drops.
