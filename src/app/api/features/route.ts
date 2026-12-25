import { auth } from "@clerk/nextjs/server";
import { voiceJson } from "@/lib/voice-responses";
import { aiAgentsEnabled, aiInsightsEnabled, callTransferEnabled, messagingEnabled, premiumFeatureAccess } from "@/lib/premium-features";
export const runtime = "nodejs";
export async function GET() {
  const { userId } = await auth();
  if (!userId) return voiceJson({ error:"Sign in to continue." },401);
  const access = premiumFeatureAccess(userId);
  return voiceJson({ transfer:access && callTransferEnabled(), messages:access && messagingEnabled(), insights:access && aiInsightsEnabled(), agents:access && aiAgentsEnabled() });
}
