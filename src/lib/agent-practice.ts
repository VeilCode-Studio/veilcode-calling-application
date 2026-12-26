import 'server-only';
import {agentReply,type AgentAction} from '@/lib/agent-brain';
import {agentActions} from '@/lib/agent-actions';
import {AgentError} from '@/lib/agent-store';
import type {AgentConfig,AgentTurn} from '@/lib/agent-values';
type Turn=Pick<AgentTurn,'role'|'text'|'result'>;
export function parsePracticeTurns(value:unknown):Turn[]|null{
  if(!Array.isArray(value)||!value.length||value.length>120)return null;
  const turns:Turn[]=[];
  for(const item of value){
    if(!item||typeof item!=='object'||!['agent','caller','action'].includes(item.role)||typeof item.text!=='string'||!item.text.trim()||item.text.length>2000)return null;
    if(item.role==='action'&&(typeof item.result!=='string'||item.result.length>2000))return null;
    turns.push({role:item.role,text:item.text.trim(),...(item.role==='action'?{result:item.result}:{})});
  }
  return turns.at(-1)!.role==='caller'?turns:null;
}
// Uses the same instructions, model and free times as a live call, so practice is
// a fair test. Nothing is saved.
export async function practiceReply(operatorId:string,agentId:string,config:AgentConfig,turns:Turn[]):Promise<{turns:Turn[];action:AgentAction|null}>{
  const said:Turn[]=[];let action:AgentAction|null=null;
  const run=agentActions({operatorId,agentId,callSid:null,callerPhone:'',config,practice:true});
  try{
    for await(const part of agentReply(config,turns,undefined,async(name,input)=>{const outcome=await run(name,input);said.push({role:'action',text:outcome.text,result:outcome.result});return outcome;})){
      if(part.type==='action'){action=part.action;continue;}
      if(part.type==='demo')continue;
      const last=said.at(-1);
      if(last?.role==='agent')last.text+=part.token;else said.push({role:'agent',text:part.token});
    }
  }catch{throw new AgentError('The AI could not reply. Try again in a moment.',502);}
  const spoken=said.map(turn=>({...turn,text:turn.text.trim()})).filter(turn=>turn.text);
  if(!spoken.some(turn=>turn.role==='agent'))spoken.push({role:'agent',text:action==='transfer_to_person'?'Of course. One moment while I connect you.':action==='end_call'?'Thanks for calling. Goodbye.':"Sorry, I didn't catch that. Could you say it again?"});
  return {turns:spoken,action};
}
