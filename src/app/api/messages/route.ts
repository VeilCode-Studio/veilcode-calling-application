import { reviewOperator, reviewBody } from "@/lib/review-auth";
import { voiceJson } from "@/lib/voice-responses";
import { requestQuota } from "@/lib/request-quota";
import { listConversations, listThread, markThreadRead } from "@/lib/message-store";
import { isMessagePeer } from "@/lib/message-values";
import { MessageError, messageSenders, sendMessage } from "@/lib/message-service";
import { messagingEnabled, premiumFeatureAccess } from "@/lib/premium-features";
export const runtime = "nodejs";

export async function GET(request: Request) {
  const operator = await reviewOperator();
  if (operator instanceof Response) return operator;
  if (!messagingEnabled() || !premiumFeatureAccess(operator.userId)) return voiceJson({ enabled:false, senders:[], conversations:[], messages:[] });
  const peer = new URL(request.url).searchParams.get("peer");
  if (peer !== null && !isMessagePeer(peer)) return voiceJson({ error:"Invalid conversation." },400);
  try {
    const [senders,conversations] = await Promise.all([messageSenders(operator.userId),listConversations(operator.userId)]);
    let messages:Awaited<ReturnType<typeof listThread>> = [];
    if (peer) { messages = await listThread(operator.userId,peer); await markThreadRead(operator.userId,peer); }
    return voiceJson({ enabled:true, senders, conversations, messages });
  } catch { return voiceJson({ error:"Messages are temporarily unavailable." },503); }
}

export async function POST(request: Request) {
  const operator = await reviewOperator(request);
  if (operator instanceof Response) return operator;
  let input: { to?:unknown; from?:unknown; body?:unknown };
  try { input = await reviewBody(request) as typeof input; }
  catch { return voiceJson({ error:"Invalid message." },400); }
  const limited = await requestQuota(operator.userId,"sms-send");
  if (limited) return limited;
  try { return voiceJson(await sendMessage(operator.userId,input ?? {}),201); }
  catch (error) { return voiceJson({ error:error instanceof MessageError ? error.message : "The message could not be sent." },error instanceof MessageError ? error.status : 503); }
}
