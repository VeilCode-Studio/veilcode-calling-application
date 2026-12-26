import 'server-only';
import {agentPrompt,type AgentConfig,type AgentStage,type AgentTurn} from '@/lib/agent-values';
import {bookingTools,type RunAction} from '@/lib/agent-actions';

export type AgentAction='transfer_to_person'|'end_call';
export type AgentPart={type:'text';token:string}|{type:'action';action:AgentAction}|{type:'demo';label:string|null};
const model=()=>process.env.OPENAI_AGENT_MODEL?.trim()||'gpt-4.1-mini';
const tool=(name:AgentAction,description:string)=>({type:'function',function:{name,description,parameters:{type:'object',properties:{},additionalProperties:false}}});
const tools=[tool('transfer_to_person','Pass the caller to a person at the business.'),tool('end_call','Hang up after saying goodbye.')];
const startDemo=(labels:readonly string[])=>({type:'function',function:{name:'start_demo',description:'Switch this call to a demonstration business the caller has chosen.',
  parameters:{type:'object',properties:{business:{type:'string',enum:labels}},required:['business'],additionalProperties:false}}});
const endDemo={type:'function',function:{name:'end_demo',description:'Finish the demonstration and go back to the agent who answered the call.',parameters:{type:'object',properties:{},additionalProperties:false}}};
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
// The AI occasionally writes a function's name instead of calling it. The name is
// never spoken, and counts as the call. Text is held back only while it could
// still turn into one of the names.
const functionNames=['transfer_to_person','end_call','start_demo','end_demo','check_free_times','book_appointment','take_request','find_my_bookings','move_booking','cancel_booking'];
const spokenNames=new RegExp(`[\\s\\[(*\`]*\\b(${functionNames.join('|')})\\b[^\\w\\s]*`,'g');
export function wordFilter(){
  let held='';const found:string[]=[];
  const clean=(value:string)=>value.replace(spokenNames,(_whole,name:string)=>{found.push(name);return '';});
  return {found,
    push(token:string){held+=token;const [tail,word]=/[\[(*`]*(\w*)$/.exec(held)!,at=tail&&functionNames.some(name=>name.startsWith(word))?held.length-tail.length:held.length,ready=held.slice(0,at);held=held.slice(at);return clean(ready);},
    end(){const rest=clean(held);held='';return rest;}};
}
export async function* agentReply(config:AgentConfig,turns:Pick<AgentTurn,'role'|'text'|'result'>[],signal?:AbortSignal,run?:RunAction,stage?:AgentStage):AsyncGenerator<AgentPart>{
  const extra=run?bookingTools(config):[],names=new Set(extra.map(item=>item.function.name));
  const base=stage?.demoOf?[endDemo]:stage?.demos?.length?[...tools,startDemo(stage.demos)]:tools;
  const messages:Message[]=[{role:'system',content:agentPrompt(config,new Date(),stage)},...turns.slice(-60).map(history)];
  let unsaid='',spoken=false;
  for(let step=1;step<=maxSteps;step++){
    const calls:ToolCall[]=[],filter=wordFilter();let text='';
    for await(const delta of stream({messages,tools:[...base,...extra],...(step===maxSteps&&names.size?{tool_choice:'none'}:{})},signal)){
      const words=delta.content?filter.push(delta.content):'';
      if(words){text+=words;yield {type:'text',token:words};}
      for(const part of delta.tool_calls??[]){
        const call=calls[part.index??0]??={id:'',name:'',input:''};
        call.id+=part.id??'';call.name+=part.function?.name??'';call.input+=part.function?.arguments??'';
      }
    }
    const rest=filter.end();if(rest){text+=rest;yield {type:'text',token:rest};}
    if(!calls.length)for(const name of filter.found)if(name==='end_demo'||isAction(name))calls.push({id:name,name,input:'{}'});
    const actions=calls.filter(call=>call&&names.has(call.name)),ending=calls.find(call=>call&&isAction(call.name)&&!stage?.demoOf);
    if(text.trim()){unsaid='';spoken=true;}
    const move=calls.find(call=>call&&(stage?.demoOf?call.name==='end_demo'||isAction(call.name):call.name==='start_demo'));
    if((!actions.length||!run)&&move&&!ending){
      if(stage?.demoOf){if(unsaid)yield {type:'text',token:unsaid};yield {type:'demo',label:null};return;}
      const label=stage?.demos?.find(item=>{try{return item===(JSON.parse(move.input) as {business?:unknown}).business;}catch{return false;}});
      if(label)yield {type:'demo',label};else if(!text.trim())yield {type:'text',token:'Which business would you like to try?'};
      return;
    }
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
