import 'server-only';
import {agentReply,type AgentAction} from '@/lib/agent-brain';
import {AgentError} from '@/lib/agent-store';
import type {AgentConfig,AgentTurn} from '@/lib/agent-values';
type Turn=Pick<AgentTurn,'role'|'text'>;
export function parsePracticeTurns(value:unknown):Turn[]|null{
  if(!Array.isArray(value)||!value.length||value.length>60)return null;
  const turns:Turn[]=[];
  for(const item of value){
    if(!item||typeof item!=='object'||!['agent','caller'].includes(item.role)||typeof item.text!=='string'||!item.text.trim()||item.text.length>2000)return null;
    turns.push({role:item.role,text:item.text.trim()});
  }
  return turns.at(-1)!.role==='caller'?turns:null;
}
// Uses the same instructions and model as a live call, so practice is a fair test.
export async function practiceReply(config:AgentConfig,turns:Turn[]):Promise<{text:string;action:AgentAction|null}>{
  let text='',action:AgentAction|null=null;
  try{for await(const part of agentReply(config,turns)){if(part.type==='text')text+=part.token;else action=part.action;}}
  catch{throw new AgentError('The AI could not reply. Try again in a moment.',502);}
  return {text:text.trim()||(action==='transfer_to_person'?'Of course. One moment while I connect you.':action==='end_call'?'Thanks for calling. Goodbye.':"Sorry, I didn't catch that. Could you say it again?"),action};
}
