import {agentGreeting,agentHints,agentVoices,demoGreeting,demoLabel,type AgentConfig,type AgentStage,type AgentTurn} from '@/lib/agent-values';
import type {AgentPart} from '@/lib/agent-brain';
import type {RunAction} from '@/lib/agent-actions';

interface Persona {config:AgentConfig;run?:RunAction}
// A caller can always leave a demonstration, even if the AI misses the request.
export function wantsBack(heard:string,host:AgentConfig):boolean{
  const plain=(value:string)=>value.toLowerCase().replace(/[^\p{L}\p{N} ]/gu,'').replace(/\s+/g,' ').trim(),text=` ${plain(heard)} `;
  return / (take|bring|put|send) me back /.test(text)||/ (stop|end|exit|leave|finish|quit) (the |this )?(demo|demonstration) /.test(text)
    ||[host.name,host.business].map(plain).filter(Boolean).some(name=>[`back to ${name}`,`speak to ${name}`,`talk to ${name}`,`speak with ${name}`,`talk with ${name}`].some(phrase=>text.includes(` ${phrase} `)));
}
export interface AgentSessionDeps {
  send:(message:Record<string,unknown>)=>void;
  close:(code:number,reason:string)=>void;
  open:(callSid:string,token:string)=>Promise<(Persona&{demos?:Persona[]})|null>;
  save:(callSid:string,transcript:AgentTurn[])=>Promise<void>;
  reply:(config:AgentConfig,turns:AgentTurn[],signal:AbortSignal,run?:RunAction,stage?:AgentStage)=>AsyncIterable<AgentPart>;
}
// Vercel closes the connection when the function reaches 800 seconds, so the
// agent says goodbye well before that.
export const maxCallMs=12*60*1000;
const setupMs=10000,silenceMs=20000,maxTurns=200;
// Twilio does not wait for queued speech when a session ends.
export const speechMs=(text:string)=>Math.min(20000,900+text.length*65);

// One live phone conversation over Twilio Conversation Relay.
export function createAgentSession(deps:AgentSessionDeps){
  let callSid='',config:AgentConfig|null=null,ended=false,nudged=false,ending=false,speaking=false;
  let current:AbortController|null=null,speakingUntil=0,run:RunAction|undefined;
  // The agent that answered, the demonstrations it can offer, and where the current one began.
  let main:Persona|null=null,demos:Persona[]=[],demoFrom:number|null=null;
  // Something being saved, such as a booking. It always finishes and is always
  // recorded, even if the caller interrupts or hangs up.
  let acting:Promise<void>=Promise.resolve();
  const turns:AgentTurn[]=[];
  const timers=new Set<ReturnType<typeof setTimeout>>();let silence:ReturnType<typeof setTimeout>|undefined;
  const later=(run:()=>void,ms:number)=>{const timer=setTimeout(()=>{timers.delete(timer);if(!ended)run();},ms);timers.add(timer);return timer;};
  const cancel=(timer?:ReturnType<typeof setTimeout>)=>{if(timer){clearTimeout(timer);timers.delete(timer);}};
  let saving:Promise<void>=Promise.resolve();
  const save=()=>{const snapshot=turns.map(turn=>({...turn}));saving=saving.then(()=>deps.save(callSid,snapshot)).catch(()=>{console.error('AI call transcript could not be saved.');});return saving;};
  const add=(role:AgentTurn['role'],text:string)=>{const turn:AgentTurn={role,text,at:new Date().toISOString()};turns.push(turn);return turn;};
  const spoke=(text:string,started=Date.now())=>{speakingUntil=Math.max(Date.now(),started+speechMs(text));};
  const watchSilence=()=>{
    cancel(silence);
    silence=later(()=>{
      if(nudged){say("I can't hear you, so I'll end the call here. Please call back any time. Goodbye.");finish('silence');return;}
      nudged=true;say('Are you still there?');watchSilence();
    },Math.max(0,speakingUntil-Date.now())+silenceMs);
  };
  // Ends a reply that was cut off, so the next one is not joined to it.
  function endSpeech(){if(speaking){speaking=false;deps.send({type:'text',token:'',last:true});}}
  function stopReply(){current?.abort();current=null;endSpeech();}
  function say(text:string){add('agent',text);deps.send({type:'text',token:text,last:true});spoke(text);void save();}
  function finish(reason:'person'|'done'|'silence'|'limit'|'error'){
    if(ending)return;
    ending=true;cancel(silence);
    const close=()=>{void save().then(()=>{if(ended)return;stop();deps.send({type:'end',handoffData:JSON.stringify({reason})});});};
    later(close,Math.max(0,speakingUntil-Date.now()));
  }
  // Moves the call to a demonstration, or back. Text sent after the new voice is
  // spoken with it, while anything already sent keeps the old one.
  function change(next:Persona,demo:boolean){
    const label=demo?demoLabel(next.config):demoLabel(config!);
    add('action',demo?`Demo started: ${label}`:`Demo ended: ${label}`).result=demo?'The caller is now talking to a made-up business.':'The demonstration is over. The caller is back with you. Nothing booked in it was real.';
    config=next.config;run=next.run;demoFrom=demo?turns.length:null;
    const voice=agentVoices[config.voice]??agentVoices.aoede;
    deps.send({type:'config',language:{code:'en-US',ttsProvider:voice.provider,voice:voice.voice,hints:agentHints(config)}});
    say(demo?demoGreeting(config):`Hi, it's ${config.name} from ${config.business} again. That was the demonstration. What did you think?`);
    watchSilence();
  }
  function stop(){ended=true;current?.abort();for(const timer of timers)clearTimeout(timer);timers.clear();}

  async function leaveDemo(){
    stopReply();
    const controller=current=new AbortController();
    // A booking in progress is recorded before the switch.
    await acting;
    if(controller.signal.aborted||ended||demoFrom===null)return;
    current=null;say('Of course. Taking you back now.');change(main!,false);
  }
  async function respond(){
    stopReply();
    const controller=current=new AbortController();
    let turn:AgentTurn|null=null,action:string|null=null,demo:{label:string|null}|null=null,started=0,words='';
    const act:RunAction|undefined=run&&((name,input)=>{
      const doing=run!(name,input);
      acting=acting.then(async()=>{
        const outcome=await doing;
        add('action',outcome.text).result=outcome.result.slice(0,800);turn=null;void save();
      }).catch(()=>{});
      // What was said so far is spoken now, while the caller waits.
      if(!controller.signal.aborted&&!ended)endSpeech();
      return acting.then(()=>doing);
    });
    const stage:AgentStage=demoFrom===null?{demos:[...new Set(demos.map(item=>demoLabel(item.config)))]}:{demoOf:{name:main!.config.name,business:main!.config.business}};
    try{
      // An action from an interrupted reply finishes first, so this reply knows about it.
      await acting;
      if(controller.signal.aborted||ended)return;
      for await(const part of deps.reply(config!,turns.slice(demoFrom??0),controller.signal,act,stage)){
        if(controller.signal.aborted||ended)return;
        if(part.type==='action'){action=part.action;continue;}
        if(part.type==='demo'){demo=part;continue;}
        if(!turn){turn=add('agent','');started||=Date.now();}
        speaking=true;turn.text+=part.token;words+=part.token;deps.send({type:'text',token:part.token,last:false});
      }
      if(controller.signal.aborted||ended)return;
      if(words){stopReply();spoke(words,started);void save();}
      if(demo){
        const next=demo.label===null?main!:demos.find(item=>demoLabel(item.config)===demo!.label);
        if(next){if(!words)say(demo.label===null?'Let me take you back.':'Sure, switching you over now.');change(next,demo.label!==null);return;}
      }
      if(action==='transfer_to_person'){if(!words)say('Of course. One moment while I connect you.');finish('person');return;}
      if(action==='end_call'){if(!words)say('Thanks for calling. Goodbye.');finish('done');return;}
      if(!words)say("Sorry, I didn't catch that. Could you say it again?");
      watchSilence();
    }catch{
      if(controller.signal.aborted||ended)return;
      console.error('AI call reply failed.');
      stopReply();
      say("I'm sorry, I'm having a technical problem. Let me try to connect you with someone.");finish('error');
    }finally{if(current===controller)current=null;}
  }

  const setupTimer=later(()=>{stop();deps.close(1008,'Setup required');},setupMs);
  async function setup(message:Record<string,unknown>){
    const token=(message.customParameters as Record<string,unknown>|undefined)?.token;
    const sid=message.callSid;
    if(config||typeof sid!=='string'||typeof token!=='string'||!/^CA[0-9a-f]{32}$/i.test(sid)||token.length>100){stop();deps.close(1008,'Invalid setup');return;}
    cancel(setupTimer);
    const call=await deps.open(sid,token);
    if(ended)return;
    if(!call){stop();deps.close(1008,'Unknown call');return;}
    callSid=sid;main=call;demos=call.demos??[];config=call.config;run=call.run;
    // Twilio speaks the greeting itself; it is recorded here so the AI knows it was said.
    const greeting=agentGreeting(config);add('agent',greeting);spoke(greeting);void save();watchSilence();
    later(()=>{stopReply();say("I'm sorry, we've reached the time limit for this call. Please call back and we'll carry on. Goodbye.");finish('limit');},maxCallMs);
  }

  let queue:Promise<void>=Promise.resolve();
  function handle(message:Record<string,unknown>):Promise<void>|void{
    if(message.type==='setup')return setup(message);
    if(!config){stop();deps.close(1008,'Setup required');return;}
    if(ending)return;
    if(message.type==='prompt'&&message.last!==false&&typeof message.voicePrompt==='string'){
      const heard=message.voicePrompt.trim().slice(0,2000);if(!heard)return;
      nudged=false;cancel(silence);
      if(turns.length>=maxTurns){stopReply();say('We have covered a lot, so I will end the call here. Please call back any time. Goodbye.');finish('limit');return;}
      const last=turns.at(-1);
      // A caller who pauses mid-sentence sends two prompts; treat them as one turn.
      if(last?.role==='caller')last.text+=` ${heard}`;else add('caller',heard);
      if(demoFrom!==null&&wantsBack(heard,main!.config)){void leaveDemo();return;}
      void save();void respond();
    }else if(message.type==='interrupt'){
      stopReply();
      const said=message.utteranceUntilInterrupt,last=turns.findLast(turn=>turn.role!=='action');
      if(last?.role==='agent'){if(typeof said==='string'&&said.trim())last.text=said.trim().slice(0,2000);last.interrupted=true;}
      speakingUntil=Date.now();watchSilence();void save();
    }else if(message.type==='error')console.error('Conversation Relay reported an error.');
  }
  return {
    receive(raw:string){
      queue=queue.then(async()=>{
        if(ended)return;
        let message:unknown;try{message=JSON.parse(raw);}catch{return;}
        if(message&&typeof message==='object')await handle(message as Record<string,unknown>);
      }).catch(()=>{if(!ended){console.error('AI call session failed.');stop();deps.close(1011,'Session failed');}});
      return queue;
    },
    async closed(){const active=!!config;stop();await acting;if(active)await save();},
  };
}
