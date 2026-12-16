import { verifiedVoiceWebhook } from "@/lib/voice-webhook";
import { updateMessageStatus } from "@/lib/message-store";
export const runtime = "nodejs";
export async function POST(request: Request) {
  try {
    const params = await verifiedVoiceWebhook(request,"/api/messages/status");
    if (!params || !/^(SM|MM)[0-9a-f]{32}$/i.test(params.MessageSid ?? "")) return new Response("Invalid message callback",{status:403});
    await updateMessageStatus(params.MessageSid,params.MessageStatus ?? "unknown",params.ErrorCode || null);
    return new Response(null,{status:204});
  } catch { return new Response("Message callback unavailable",{status:503}); }
}
