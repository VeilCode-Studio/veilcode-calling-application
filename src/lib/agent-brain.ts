import 'server-only';
import {agentPrompt,type AgentConfig,type AgentTurn} from '@/lib/agent-values';

export type AgentAction='transfer_to_person'|'end_call';
export type AgentPart={type:'text';token:string}|{type:'action';action:AgentAction};
const model=()=>process.env.OPENAI_AGENT_MODEL?.trim()||'gpt-4.1-mini';
const tool=(name:AgentAction,description:string)=>({type:'function',function:{name,description,parameters:{type:'object',properties:{},additionalProperties:false}}});
const tools=[tool('transfer_to_person','Pass the caller to a person at the business.'),tool('end_call','Hang up after saying goodbye.')];
const isAction=(value:string):value is AgentAction=>value==='transfer_to_person'||value==='end_call';

// Streams one reply. Text arrives as it is written so speech can start early;
// an action, if any, comes last.
export async function* agentReply(config:AgentConfig,turns:Pick<AgentTurn,'role'|'text'>[],signal?:AbortSignal):AsyncGenerator<AgentPart>{
  const timeout=AbortSignal.timeout(20000);
  const response=await fetch('https://api.openai.com/v1/chat/completions',{method:'POST',cache:'no-store',
    signal:signal?AbortSignal.any([signal,timeout]):timeout,
    headers:{Authorization:`Bearer ${process.env.OPENAI_API_KEY?.trim()}`,'Content-Type':'application/json'},
    body:JSON.stringify({model:model(),stream:true,temperature:0.4,max_tokens:220,tools,
      messages:[{role:'system',content:agentPrompt(config)},...turns.slice(-40).map(turn=>({role:turn.role==='agent'?'assistant':'user',content:turn.text}))]})});
  // Provider error bodies can echo the conversation, so only the status is kept.
  if(!response.ok||!response.body)throw new Error(`AI provider returned ${response.status}.`);
  const decoder=new TextDecoder();let buffer='',action='',finished=false;
  for await(const chunk of response.body as unknown as AsyncIterable<Uint8Array>){
    buffer+=decoder.decode(chunk,{stream:true});
    const lines=buffer.split('\n');buffer=lines.pop()??'';
    for(const line of lines){
      const data=line.startsWith('data:')?line.slice(5).trim():'';
      if(!data)continue;
      if(data==='[DONE]'){finished=true;continue;}
      const delta=(JSON.parse(data) as {choices?:{delta?:{content?:string|null;tool_calls?:{index?:number;function?:{name?:string}}[]}}[]}).choices?.[0]?.delta;
      if(delta?.content)yield {type:'text',token:delta.content};
      for(const call of delta?.tool_calls??[])if((call.index??0)===0)action+=call.function?.name??'';
    }
  }
  if(!finished)throw new Error('AI reply was cut short.');
  if(isAction(action))yield {type:'action',action};
}
