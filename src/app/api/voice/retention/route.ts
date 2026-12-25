import {recordServiceHealth} from "@/lib/service-health-store";
import { timingSafeEqual } from "node:crypto";
import { purgeAgentCalls } from "@/lib/agent-store";
import { retentionDays } from "@/lib/review-validation";
import { expiredRecordings } from "@/lib/review-store";
import { deleteProviderRecording } from "@/lib/review-service";
import { voiceJson } from "@/lib/voice-responses";
export const runtime = "nodejs";
export const maxDuration = 60;
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  const expected = Buffer.from(`Bearer ${secret ?? ""}`);
  const actual = Buffer.from(request.headers.get("authorization") ?? "");
  if (!secret || actual.length !== expected.length || !timingSafeEqual(actual,expected)) return voiceJson({ error:"Unauthorized." },401);
  try {
    const started = Date.now();
    await purgeAgentCalls(retentionDays());
    const expired = await expiredRecordings();
    let deleted = 0;
    for (const sid of expired) {
      if (Date.now()-started > 45000) break;
      try { await deleteProviderRecording(sid); deleted += 1; } catch { /* Tombstones keep audio private until the next retry. */ }
    }
    await recordServiceHealth('retention',deleted===expired.length);
    return voiceJson({ deleted, remaining:expired.length-deleted });
  } catch { await recordServiceHealth('retention',false).catch(()=>{});return voiceJson({ error:"Retention processing unavailable." },503); }
}
