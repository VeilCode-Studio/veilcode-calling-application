import {agentAccess,agentFailure} from '@/lib/agent-access';
import {reviewBody} from '@/lib/review-auth';
import {voiceJson} from '@/lib/voice-responses';
import {createAgent,listAgents} from '@/lib/agent-store';
import {parseAgentConfig} from '@/lib/agent-values';
export const runtime='nodejs';
export async function GET(){
  const operator=await agentAccess();if(operator instanceof Response)return operator;
  try{return voiceJson({agents:await listAgents(operator.userId)});}catch(error){return agentFailure(error);}
}
export async function POST(request:Request){
  const operator=await agentAccess(request);if(operator instanceof Response)return operator;
  let input:{config?:unknown};try{input=await reviewBody(request) as typeof input;}catch{return voiceJson({error:'Invalid agent.'},400);}
  const parsed=parseAgentConfig(input?.config);if('error' in parsed)return voiceJson({error:parsed.error},400);
  try{return voiceJson({agent:await createAgent(operator.userId,parsed.config)},201);}catch(error){return agentFailure(error);}
}
