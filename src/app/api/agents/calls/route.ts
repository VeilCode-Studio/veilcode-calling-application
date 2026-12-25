import {agentAccess,agentFailure} from '@/lib/agent-access';
import {voiceJson} from '@/lib/voice-responses';
import {listAgentCalls} from '@/lib/agent-store';
export const runtime='nodejs';
export async function GET(){
  const operator=await agentAccess();if(operator instanceof Response)return operator;
  try{return voiceJson({calls:await listAgentCalls(operator.userId)});}catch(error){return agentFailure(error);}
}
