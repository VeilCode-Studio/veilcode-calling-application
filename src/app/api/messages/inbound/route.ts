import { verifiedVoiceWebhook } from "@/lib/voice-webhook";
import { receiveMessage } from "@/lib/message-service";
export const runtime = "nodejs";
const empty = () => new Response('<?xml version="1.0" encoding="UTF-8"?><Response/>',{headers:{"Content-Type":"text/xml; charset=utf-8","Cache-Control":"no-store"}});
export async function POST(request: Request) {
  try {
    const params = await verifiedVoiceWebhook(request,"/api/messages/inbound");
    if (!params) return new Response("Invalid message webhook",{status:403});
    await receiveMessage(params);
    // No automatic reply: Twilio's own opt-out handling answers STOP and HELP.
    return empty();
  } catch { return new Response("Message webhook unavailable",{status:503}); }
}
