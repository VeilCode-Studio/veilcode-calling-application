# Automation webhooks (n8n)

VeilCall can send events to a workflow tool. It works with a free, self-hosted
[n8n](https://n8n.io) (or Make, or any HTTPS endpoint). No Zapier subscription is needed.
Webhooks are sent only for the workspace's own operators (the users in `CLERK_ALLOWED_USER_IDS`).

## Setup

1. Create an n8n workspace: [n8n Cloud](https://n8n.io/pricing) (trial, then paid), or self-hosted n8n (free).
2. In n8n, add a **Webhook** node: method `POST`, path `veilcall`. Copy its production URL.
3. In Vercel (or `.env.local`), set:
   - `AUTOMATION_WEBHOOK_URL`: the n8n webhook URL (HTTPS; `http://localhost` only for local testing).
   - `AUTOMATION_WEBHOOK_SECRET`: at least 32 random characters, for example `openssl rand -hex 32`.
4. Redeploy, then activate the workflow in n8n.

## Events

Every request is a JSON `POST`:

```json
{ "id": "uuid", "event": "insight.ready", "occurredAt": "2026-12-16T10:00:00.000Z", "data": { } }
```

| Event | When | `data` |
| --- | --- | --- |
| `call.ended` | A call reaches a final status | `callSid`, `direction`, `to`, `from`, `status`, `duration`, `startedAt`, `contactName`, `transferredTo` |
| `call.transferred` | A call is transferred | `callSid`, `to`, `direction` |
| `insight.ready` | An AI summary finishes | `callSid`, `recordingSid`, `kind`, `summary`, `outcome`, `actionItems`, `callbackRequested` |
| `message.received` | A text arrives | `sid`, `from`, `to`, `body`, `optOut` |
| `message.sent` | A text is sent | `sid`, `to`, `from`, `body` |

Delivery is best effort: one attempt with a 5-second timeout. A failed webhook never affects a call or a text.

## Verifying the signature

Each request has these headers:

- `X-VeilCall-Event`: the event name.
- `X-VeilCall-Timestamp`: Unix seconds.
- `X-VeilCall-Signature`: `sha256=` + HMAC-SHA256 of `"<timestamp>.<raw body>"`, keyed with your secret.

In n8n, turn on the Webhook node's **Raw Body** option, then add a **Code** node after it:

```js
const crypto = require('crypto');
const item = $input.first();
const headers = item.json.headers;
const raw = Buffer.from(item.binary.data.data, 'base64').toString('utf8');
const SECRET = 'paste-your-AUTOMATION_WEBHOOK_SECRET-here'; // n8n Cloud cannot read env vars
const expected = 'sha256=' + crypto.createHmac('sha256', SECRET)
  .update(`${headers['x-veilcall-timestamp']}.${raw}`).digest('hex');
const fresh = Math.abs(Date.now() / 1000 - Number(headers['x-veilcall-timestamp'])) < 300;
if (!fresh || expected !== headers['x-veilcall-signature']) throw new Error('Invalid VeilCall signature');
return [{ json: JSON.parse(raw) }];
```

On n8n Cloud, paste the secret into the Code node and keep the workflow private to your workspace. Self-hosted n8n can read it from an environment variable instead, and needs `NODE_FUNCTION_ALLOW_BUILTIN=crypto` for `require('crypto')`.

## Example workflows

- `insight.ready` → create or update a HubSpot or Pipedrive contact with the summary and next steps.
- `message.received` → post to Slack or email you the text.
- `call.ended` with `status` `no-answer` → add a row to a Google Sheet for a callback list.
