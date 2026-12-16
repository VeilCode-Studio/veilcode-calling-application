import { after } from "next/server";
import { reviewOperator, reviewBody } from "@/lib/review-auth";
import { recordingSidPattern } from "@/lib/review-validation";
import { voiceJson } from "@/lib/voice-responses";
import { requestQuota } from "@/lib/request-quota";
import { getInsight } from "@/lib/insight-store";
import { InsightError, requestInsight } from "@/lib/ai-insights";
import { aiInsightsEnabled, premiumFeatureAccess } from "@/lib/premium-features";
export const runtime = "nodejs";
// Transcription and summary run after the response; allow time for long recordings.
export const maxDuration = 300;
type Context = { params:Promise<{ recordingSid:string }> };

export async function GET(_request: Request, context: Context) {
  const operator = await reviewOperator();
  if (operator instanceof Response) return operator;
  const { recordingSid } = await context.params;
  if (!recordingSidPattern.test(recordingSid)) return voiceJson({ error:"Invalid recording reference." },400);
  const enabled = aiInsightsEnabled() && premiumFeatureAccess(operator.userId);
  if (!enabled) return voiceJson({ enabled:false, insight:null });
  try { return voiceJson({ enabled:true, insight:await getInsight(recordingSid,operator.userId) }); }
  catch { return voiceJson({ error:"Insights are temporarily unavailable." },503); }
}

export async function POST(request: Request, context: Context) {
  const operator = await reviewOperator(request);
  if (operator instanceof Response) return operator;
  const { recordingSid } = await context.params;
  if (!recordingSidPattern.test(recordingSid)) return voiceJson({ error:"Invalid recording reference." },400);
  let force = false;
  try { const body = await reviewBody(request) as { force?:unknown }; force = body?.force === true; }
  catch { return voiceJson({ error:"Invalid insight request." },400); }
  const limited = await requestQuota(operator.userId,"ai-insight");
  if (limited) return limited;
  try {
    const job = await requestInsight(recordingSid,operator.userId,force);
    after(job);
    return voiceJson({ enabled:true, insight:await getInsight(recordingSid,operator.userId) },202);
  } catch (error) {
    return voiceJson({ error:error instanceof InsightError ? error.message : "Insights are temporarily unavailable." },error instanceof InsightError ? error.status : 503);
  }
}
