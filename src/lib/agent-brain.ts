import 'server-only';
import {agentPrompt,type AgentConfig,type AgentTurn} from '@/lib/agent-values';
import {bookingTools,type RunAction} from '@/lib/agent-actions';

export type AgentAction='transfer_to_person'|'end_call';
export type AgentPart={type:'text';token:string}|{type:'action';action:AgentAction};
const model=()=>process.env.OPENAI_AGENT_MODEL?.trim()||'gpt-4.1-mini';
const tool=(name:AgentAction,description:string)=>({type:'function',function:{name,description,parameters:{type:'object',properties:{},additionalProperties:false}}});
const tools=[tool('transfer_to_person','Pass the caller to a person at the business.'),tool('end_call','Hang up after saying goodbye.')];
const isAction=(value:string):value is AgentAction=>value==='transfer_to_person'||value==='end_call';

type ToolCall={id:string;name:string;input:string};
type Message={role:'system'|'user'|'assistant'|'tool';content:string|null;tool_calls?:{id:string;type:'function';function:{name:string;arguments:string}}[];tool_call_id?:string};
type Delta={content?:string|null;tool_calls?:{index?:number;id?:string;function?:{name?:string;arguments?:string}}[]};
const history=(turn:Pick<AgentTurn,'role'|'text'|'result'>):Message=>turn.role==='action'
  ?{role:'system',content:`Action you already took in this conversation: ${turn.text}. ${turn.result??''}`}
  :{role:turn.role==='agent'?'assistant':'user',content:turn.text};
const maxSteps=5;

// Streams one reply. Text arrives as it is written so speech can start early.
// The AI may look things up or make a booking in between, through `run`; an
// action that ends the conversation, if any, comes last.
export async function* agentReply(config:AgentConfig,turns:Pick<AgentTurn,'role'|'text'|'result'>[],signal?:AbortSignal,run?:RunAction):AsyncGenerator<AgentPart>{
  const extra=run?bookingTools(config):[],names=new Set(extra.map(item=>item.function.name));
  const messages:Message[]=[{role:'system',content:agentPrompt(config)},...turns.slice(-60).map(history)];
  let unsaid='',spoken=false;
  for(let step=1;step<=maxSteps;step++){
    const calls:ToolCall[]=[];let text='';
    for await(const delta of stream({messages,tools:[...tools,...extra],...(step===maxSteps&&names.size?{tool_choice:'none'}:{})},signal)){
      if(delta.content){text+=delta.content;yield {type:'text',token:delta.content};}
      for(const part of delta.tool_calls??[]){
        const call=calls[part.index??0]??={id:'',name:'',input:''};
        call.id+=part.id??'';call.name+=part.function?.name??'';call.input+=part.function?.arguments??'';
      }
    }
    const actions=calls.filter(call=>call&&names.has(call.name)),ending=calls.find(call=>call&&isAction(call.name));
    if(text.trim()){unsaid='';spoken=true;}
    if(!actions.length||!run){
      // The AI sometimes ends a call without a word, so the caller still hears a goodbye.
      const last=unsaid||(ending?.name==='end_call'&&!spoken?'Thank you for calling. Goodbye.':'');
      if(ending&&last)yield {type:'text',token:last};if(ending)yield {type:'action',action:ending.name as AgentAction};return;
    }
    // Results go back to the AI, which then tells the caller what happened. It
    // decides again whether to hang up, knowing the outcome.
    messages.push({role:'assistant',content:text||null,tool_calls:actions.map(call=>({id:call.id,type:'function',function:{name:call.name,arguments:call.input}}))});
    for(const call of actions){
      // An interrupted reply starts nothing new.
      if(signal?.aborted)return;
      let input:unknown;try{input=JSON.parse(call.input);}catch{input=null;}
      const outcome=await run(call.name,input&&typeof input==='object'&&!Array.isArray(input)?input as Record<string,unknown>:{});
      if(outcome.say)unsaid=outcome.say;
      messages.push({role:'tool',tool_call_id:call.id,content:outcome.result});
    }
    if(signal?.aborted)return;
  }
}

async function* stream(body:Record<string,unknown>,signal?:AbortSignal):AsyncGenerator<Delta>{
  const timeout=AbortSignal.timeout(20000);
  const response=await fetch('https://api.openai.com/v1/chat/completions',{method:'POST',cache:'no-store',
    signal:signal?AbortSignal.any([signal,timeout]):timeout,
    headers:{Authorization:`Bearer ${process.env.OPENAI_API_KEY?.trim()}`,'Content-Type':'application/json'},
    body:JSON.stringify({model:model(),stream:true,temperature:0.4,max_tokens:300,...body})});
  // Provider error bodies can echo the conversation, so only the status is kept.
  if(!response.ok||!response.body)throw new Error(`AI provider returned ${response.status}.`);
  const decoder=new TextDecoder();let buffer='',finished=false;
  for await(const chunk of response.body as unknown as AsyncIterable<Uint8Array>){
    buffer+=decoder.decode(chunk,{stream:true});
    const lines=buffer.split('\n');buffer=lines.pop()??'';
    for(const line of lines){
      const data=line.startsWith('data:')?line.slice(5).trim():'';
      if(!data)continue;
      if(data==='[DONE]'){finished=true;continue;}
      const delta=(JSON.parse(data) as {choices?:{delta?:Delta}[]}).choices?.[0]?.delta;
      if(delta)yield delta;
    }
  }
  if(!finished)throw new Error('AI reply was cut short.');
}
