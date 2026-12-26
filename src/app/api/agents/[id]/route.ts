import {agentAccess,agentFailure,agentIdPattern} from '@/lib/agent-access';
import {reviewBody} from '@/lib/review-auth';
import {voiceJson} from '@/lib/voice-responses';
import {requestQuota} from '@/lib/request-quota';
import {deleteAgent,getAgent,listVersions,publishAgent,saveDraft,setAnswerMode,setDemo} from '@/lib/agent-store';
import {isAnswerMode,parseAgentConfig} from '@/lib/agent-values';
import {parsePracticeTurns,practiceReply} from '@/lib/agent-practice';
export const runtime='nodejs';
export const maxDuration=60;
type Context={params:Promise<{id:string}>};
const revision=(value:unknown):value is number=>Number.isInteger(value)&&(value as number)>0;
const invalid=()=>voiceJson({error:'Invalid request.'},400);

export async function GET(_request:Request,{params}:Context){
  const operator=await agentAccess();if(operator instanceof Response)return operator;
  const {id}=await params;if(!agentIdPattern.test(id))return invalid();
  try{return voiceJson({versions:await listVersions(operator.userId,id)});}catch(error){return agentFailure(error);}
}
export async function PUT(request:Request,{params}:Context){
  const operator=await agentAccess(request);if(operator instanceof Response)return operator;
  const {id}=await params;if(!agentIdPattern.test(id))return invalid();
  let input:{config?:unknown;revision?:unknown};try{input=await reviewBody(request) as typeof input;}catch{return invalid();}
  if(!revision(input?.revision))return invalid();
  const parsed=parseAgentConfig(input.config);if('error' in parsed)return voiceJson({error:parsed.error},400);
  try{return voiceJson({agent:await saveDraft(operator.userId,id,input.revision,parsed.config)});}catch(error){return agentFailure(error);}
}
export async function POST(request:Request,{params}:Context){
  const operator=await agentAccess(request);if(operator instanceof Response)return operator;
  const {id}=await params;if(!agentIdPattern.test(id))return invalid();
  let input:{action?:unknown;revision?:unknown;mode?:unknown;demo?:unknown;turns?:unknown};try{input=await reviewBody(request) as typeof input;}catch{return invalid();}
  try{
    if(input?.action==='publish'&&revision(input.revision))return voiceJson({agent:await publishAgent(operator.userId,id,input.revision)});
    if(input?.action==='answer'&&isAnswerMode(input.mode))return voiceJson({agents:await setAnswerMode(operator.userId,id,input.mode)});
    if(input?.action==='demo'&&typeof input.demo==='boolean')return voiceJson({agent:await setDemo(operator.userId,id,input.demo)});
    if(input?.action==='practice'){
      const turns=parsePracticeTurns(input.turns);if(!turns)return voiceJson({error:'Start a new practice conversation.'},400);
      const limited=await requestQuota(operator.userId,'agent-practice');if(limited)return limited;
      return voiceJson(await practiceReply(operator.userId,id,(await getAgent(operator.userId,id)).draft,turns));
    }
    return invalid();
  }catch(error){return agentFailure(error);}
}
export async function DELETE(request:Request,{params}:Context){
  const operator=await agentAccess(request);if(operator instanceof Response)return operator;
  const {id}=await params;if(!agentIdPattern.test(id))return invalid();
  try{await deleteAgent(operator.userId,id);return voiceJson({deleted:true});}catch(error){return agentFailure(error);}
}
