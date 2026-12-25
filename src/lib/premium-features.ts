import "server-only";
import { isApprovedOperator } from "@/lib/access";

// AI insights, call transfer and text messages create unbilled provider charges
// (OpenAI usage, an extra call leg, per-message fees). Until customer billing
// covers them they are limited to the workspace's own configured operators.
export function premiumFeatureAccess(userId:string|null|undefined):boolean {
  return isApprovedOperator(userId);
}
export function aiInsightsEnabled():boolean {
  return process.env.AI_INSIGHTS_ENABLED==="true" && Boolean(process.env.OPENAI_API_KEY?.trim());
}
export function aiInsightsAutomatic():boolean {
  return aiInsightsEnabled() && process.env.AI_INSIGHTS_AUTO==="true";
}
export function aiAgentsEnabled():boolean {
  return process.env.AI_AGENTS_ENABLED==="true" && Boolean(process.env.OPENAI_API_KEY?.trim());
}
export function callTransferEnabled():boolean {
  return process.env.CALL_TRANSFER_ENABLED==="true";
}
export function messagingEnabled():boolean {
  return process.env.SMS_ENABLED==="true";
}
