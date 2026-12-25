import 'server-only';
import {reviewOperator} from '@/lib/review-auth';
import {voiceJson} from '@/lib/voice-responses';
import {aiAgentsEnabled,premiumFeatureAccess} from '@/lib/premium-features';
import {AgentError} from '@/lib/agent-store';
export const agentIdPattern=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export async function agentAccess(request?:Request):Promise<{userId:string}|Response>{
  const operator=await reviewOperator(request);
  if(operator instanceof Response)return operator;
  if(!aiAgentsEnabled()||!premiumFeatureAccess(operator.userId))return voiceJson({error:'AI agents are not available on your plan yet.'},403);
  return operator;
}
export function agentFailure(error:unknown):Response{
  return error instanceof AgentError?voiceJson({error:error.message},error.status):voiceJson({error:'AI agents are temporarily unavailable. Please try again.'},503);
}
