import { reviewOperator, reviewBody } from "@/lib/review-auth";
import { callSidPattern } from "@/lib/review-validation";
import { voiceJson } from "@/lib/voice-responses";
import { requestQuota } from "@/lib/request-quota";
import { ReviewError } from "@/lib/review-service";
import { transferCall } from "@/lib/call-transfer";
export const runtime = "nodejs";
export const maxDuration = 30;
type Context = { params:Promise<{ callSid:string }> };
export async function POST(request: Request, context: Context) {
  const operator = await reviewOperator(request);
  if (operator instanceof Response) return operator;
  const { callSid } = await context.params;
  if (!callSidPattern.test(callSid)) return voiceJson({ error:"Invalid call reference." },400);
  let input: { to?:unknown };
  try { input = await reviewBody(request) as { to?:unknown }; }
  catch { return voiceJson({ error:"Invalid transfer request." },400); }
  const limited = await requestQuota(operator.userId,"call-transfer");
  if (limited) return limited;
  try { return voiceJson(await transferCall(callSid,operator.userId,input?.to)); }
  catch (error) { return voiceJson({ error:error instanceof ReviewError ? error.message : "The transfer could not be started. The call is still connected." },error instanceof ReviewError ? error.status : 503); }
}
