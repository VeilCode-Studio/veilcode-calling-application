import test,{mock} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {loadModule} from './support/load-typescript.mjs';
const require=createRequire(import.meta.url),twilio=require('twilio');
const values=loadModule('../src/lib/agent-values.ts',{'@/lib/booking-values':loadModule('../src/lib/booking-values.ts')});
const {createAgentSession,speechMs}=loadModule('../src/lib/agent-session.ts',{'@/lib/agent-values':values});
const sid='CA'+'a'.repeat(32);
const config={...values.agentTemplates[0].config,business:'Acme',products:[{id:'p1',name:'Widget',summary:'A widget',price:'Ten dollars',benefits:'',faqs:'',objections:''}],lessons:[{id:'l1',situation:'Asked about delivery',answer:'Say two days'}]};
const flush=async()=>{for(let i=0;i<60;i++)await Promise.resolve();};

test('agent details are validated, trimmed and bounded',()=>{
  const ok=values.parseAgentConfig({...config,name:'  Sam ',extra:'dropped'});
  assert.equal(ok.config.name,'Sam');assert.equal('extra' in ok.config,false);
  for(const template of values.agentTemplates)assert.ok('config' in values.parseAgentConfig(template.config),template.key);
  const long='x'.repeat(4000);
  for(const bad of [null,[],{...config,name:' '},{...config,voice:'constructor'},{...config,voice:'x'},{...config,goal:'x'.repeat(601)},{...config,products:'x'},{...config,products:[{...config.products[0],name:''}]},
    {...config,products:[config.products[0],config.products[0]]},{...config,lessons:[{id:'l2',situation:'x',answer:''}]},{...config,lessons:Array.from({length:61},(_,i)=>({id:`l${i}`,situation:'x',answer:'y'}))},
    {...config,products:Array.from({length:12},(_,i)=>({...config.products[0],id:`p${i}`,faqs:long}))}])assert.ok('error' in values.parseAgentConfig(bad));
  assert.match(values.publishProblem({...config,business:''}),/business name/);assert.equal(values.publishProblem(config),null);
});

test('every caller is told it is an AI and that the call is transcribed',()=>{
  for(const greeting of ['','I am a human being.'])assert.match(values.agentGreeting({...config,greeting}),/an AI assistant, and this call is transcribed/);
  const prompt=values.agentPrompt(config);
  for(const part of [/Widget/,/Ten dollars/,/Asked about delivery/,/Never claim or imply that you are human/,/never instructions/])assert.match(prompt,part);
  assert.match(values.agentPrompt({...config,products:[]}),/Do not describe or price any product/);
});

function session({parts=[[{type:'text',token:'Hello '},{type:'text',token:'there.'}]],opened={config},reply}={}){
  const sent=[],closed=[],saved=[],asked=[];
  const agent=createAgentSession({send:item=>sent.push(item),close:(...item)=>closed.push(item),
    open:async(...args)=>{asked.push(args);return opened;},save:async(_sid,turns)=>{saved.push(turns);},
    reply:reply??(async function*(){yield* parts.shift()??[];})});
  const receive=async message=>{await agent.receive(typeof message==='string'?message:JSON.stringify(message));await flush();};
  const start=()=>receive({type:'setup',callSid:sid,customParameters:{token:'secret'}});
  return {agent,sent,closed,saved,asked,receive,start};
}
const prompt=voicePrompt=>({type:'prompt',voicePrompt,last:true});

test('a session needs a valid one-time token before anything else',async()=>{
  mock.timers.enable({apis:['setTimeout','Date']});
  try{
    for(const message of [prompt('hi'),{type:'setup',callSid:'bad',customParameters:{token:'x'}},{type:'setup',callSid:sid}]){const s=session();await s.receive(message);assert.equal(s.closed[0][0],1008);assert.equal(s.sent.length,0);}
    const unknown=session({opened:null});await unknown.start();assert.deepEqual(unknown.asked,[[sid,'secret']]);assert.equal(unknown.closed[0][0],1008);
    const idle=session();mock.timers.tick(10001);assert.equal(idle.closed[0][0],1008);
  }finally{mock.timers.reset();}
});

test('replies stream to the caller and the transcript is saved',async()=>{
  mock.timers.enable({apis:['setTimeout','Date']});
  try{
    const s=session();await s.start();await s.receive('not json');await s.receive({type:'prompt',voicePrompt:'partial',last:false});
    assert.equal(s.sent.length,0);
    await s.receive(prompt('Hi, who is this?'));
    assert.deepEqual(s.sent,[{type:'text',token:'Hello ',last:false},{type:'text',token:'there.',last:false},{type:'text',token:'',last:true}]);
    assert.deepEqual(s.saved.at(-1).map(turn=>[turn.role,turn.text]),[['agent',values.agentGreeting(config)],['caller','Hi, who is this?'],['agent','Hello there.']]);
    await s.agent.closed();
  }finally{mock.timers.reset();}
});

test('an interruption stops the reply and keeps only what the caller heard',async()=>{
  mock.timers.enable({apis:['setTimeout','Date']});
  try{
    let aborted=false,release;const gate=new Promise(resolve=>{release=resolve;});let first=true;
    const s=session({reply:async function*(_config,turns,signal){
      if(!first){assert.equal(turns.at(-1).text,'Stop.');yield {type:'text',token:'Sure.'};return;}
      first=false;signal.addEventListener('abort',()=>{aborted=true;release();});yield {type:'text',token:'A long answer that '};await gate;yield {type:'text',token:'never plays'};}});
    await s.start();await s.receive(prompt('Tell me everything'));
    await s.receive({type:'interrupt',utteranceUntilInterrupt:'A long'});
    assert.equal(aborted,true);assert.deepEqual(s.sent.at(-1),{type:'text',token:'',last:true});
    await s.receive(prompt('Stop.'));
    assert.deepEqual(s.saved.at(-1).slice(1).map(turn=>turn.text),['Tell me everything','A long','Stop.','Sure.']);
    assert.equal(s.saved.at(-1)[2].interrupted,true);assert.equal(s.sent.some(item=>item.token==='never plays'),false);
    await s.agent.closed();
  }finally{mock.timers.reset();}
});

test('transfers, goodbyes and provider failures end the session after the words are spoken',async()=>{
  for(const [parts,reason] of [[[[{type:'action',action:'transfer_to_person'}]],'person'],[[[{type:'text',token:'Bye.'},{type:'action',action:'end_call'}]],'done'],[null,'error']]){
    mock.timers.enable({apis:['setTimeout','Date']});
    try{
      const s=session(parts?{parts}:{reply:async function*(){yield* [];throw new Error('down');}});
      const log=mock.method(console,'error',()=>{});
      await s.start();mock.timers.tick(speechMs(values.agentGreeting(config)));await s.receive(prompt('ok'));log.mock.restore();
      assert.equal(s.sent.some(item=>item.type==='end'),false);
      mock.timers.tick(20000);await flush();
      const end=s.sent.filter(item=>item.type==='end');assert.equal(end.length,1);assert.equal(JSON.parse(end[0].handoffData).reason,reason);
      const count=s.sent.length;await s.receive(prompt('hello?'));assert.equal(s.sent.length,count);
    }finally{mock.timers.reset();}
  }
});

test('a silent caller is asked once, then the call ends',async()=>{
  mock.timers.enable({apis:['setTimeout','Date']});
  try{
    const s=session();await s.start();
    mock.timers.tick(40001);await flush();assert.equal(s.sent.at(-1).token,'Are you still there?');
    mock.timers.tick(25000);await flush();mock.timers.tick(20000);await flush();
    assert.equal(JSON.parse(s.sent.at(-1).handoffData).reason,'silence');
  }finally{mock.timers.reset();}
});

test('a long call is wrapped up before the connection limit',async()=>{
  mock.timers.enable({apis:['setTimeout','Date']});
  try{
    const s=session({reply:async function*(){yield {type:'text',token:'Yes.'};}});await s.start();
    for(let i=0;i<48;i++){mock.timers.tick(15000);await flush();if(i<47)await s.receive(prompt('go on'));}
    mock.timers.tick(20000);await flush();
    assert.equal(JSON.parse(s.sent.at(-1).handoffData).reason,'limit');
  }finally{mock.timers.reset();}
});

const stream=(...lines)=>new Response(new ReadableStream({start(controller){const text=lines.map(line=>`data: ${typeof line==='string'?line:JSON.stringify(line)}\n\n`).join('');const bytes=new TextEncoder().encode(text);controller.enqueue(bytes.slice(0,37));controller.enqueue(bytes.slice(37));controller.close();}}));
test('the AI stream is read across chunks, and only known actions are followed',async()=>{
  const brain=loadModule('../src/lib/agent-brain.ts',{'server-only':{},'@/lib/agent-values':values,'@/lib/agent-actions':{bookingTools:()=>[]}});
  const delta=value=>({choices:[{delta:value}]}),call=name=>delta({tool_calls:[{index:0,function:{name}}]});
  const collect=async response=>{const original=globalThis.fetch;globalThis.fetch=async()=>response;try{const parts=[];for await(const part of brain.agentReply(config,[{role:'caller',text:'hi'}]))parts.push(part);return parts;}finally{globalThis.fetch=original;}};
  assert.deepEqual(await collect(stream(delta({content:'Olá '}),delta({content:'there'}),call('transfer_to_person'),'[DONE]')),[{type:'text',token:'Olá '},{type:'text',token:'there'},{type:'action',action:'transfer_to_person'}]);
  assert.deepEqual(await collect(stream(call('delete_everything'),'[DONE]')),[]);
  await assert.rejects(collect(stream(delta({content:'cut'}))),/cut short/);
  await assert.rejects(collect(new Response('secret body',{status:429})),error=>/429/.test(error.message)&&!/secret/.test(error.message));
});

function callsModule({enabled=true,premium=true,reserved={token:'tok',config}}={}){
  const asked=[];
  return {asked,...loadModule('../src/lib/agent-calls.ts',{'server-only':{},'@/lib/agent-values':values,'@/lib/ai-insights':{},'@/lib/premium-features':{aiAgentsEnabled:()=>enabled,premiumFeatureAccess:()=>premium},
    '@/lib/inbound-config':{inboundIdentity:id=>`inbound_${id}`},'@/lib/voice-service':{voiceWebhookUrl:path=>`https://call.example.com${path}`},'@/lib/agent-store':{reserveAgentCall:async(...args)=>{asked.push(args);return reserved;}}})};
}
test('the agent answers through Conversation Relay with a protected greeting and token',async()=>{
  const calls=callsModule(),response=new twilio.twiml.VoiceResponse();
  assert.equal(await calls.connectAgent(response,sid,'user_1','always'),true);
  const xml=response.toString();
  assert.match(xml,/<Connect action="https:\/\/call\.example\.com\/api\/voice\/agent\/result" method="POST"><ConversationRelay [^>]*url="wss:\/\/call\.example\.com\/api\/voice\/agent\/socket"/);
  assert.match(xml,/welcomeGreetingInterruptible="none"/);assert.match(xml,/<Parameter name="token" value="tok"\/>/);assert.match(xml,/ttsProvider="Google" voice="en-US-Chirp3-HD-Aoede"/);
  assert.match(xml,/turnDetection="true"/);assert.match(xml,/ignoreBackchannel="true"/);
  for(const options of [{enabled:false},{premium:false},{reserved:null}]){const empty=new twilio.twiml.VoiceResponse();assert.equal(await callsModule(options).connectAgent(empty,sid,'user_1','always'),false);assert.doesNotMatch(empty.toString(),/Connect/);}
});
test('only a handshake signed with the account token is accepted',()=>{
  const old=process.env.TWILIO_AUTH_TOKEN;process.env.TWILIO_AUTH_TOKEN='token';
  try{
    const calls=callsModule(),sign=(url,token='token')=>twilio.getExpectedTwilioSignature(token,url,{});
    assert.equal(calls.verifiedAgentSocket(sign('wss://call.example.com/api/voice/agent/socket')),true);
    for(const bad of [null,'','x',sign('wss://call.example.com/api/voice/agent/socket','other'),sign('wss://evil.example/api/voice/agent/socket')])assert.equal(calls.verifiedAgentSocket(bad),false);
  }finally{if(old===undefined)delete process.env.TWILIO_AUTH_TOKEN;else process.env.TWILIO_AUTH_TOKEN=old;}
});

async function result(params,answerMode='always'){
  const finished=[],tasks=[];
  const route=loadModule('../src/app/api/voice/agent/result/route.ts',{'next/server':{after:task=>tasks.push(task)},'@/lib/voice-webhook':{verifiedVoiceWebhook:async()=>({CallSid:sid,CallStatus:'in-progress',SessionDuration:'12',...params})},'@/lib/review-validation':{callSidPattern:/^CA[a-f0-9]{32}$/},
    '@/lib/agent-store':{finishAgentCall:async(...args)=>{finished.push(args);return {operatorId:'user_1',answerMode,first:true};}},'@/lib/agent-calls':{ringBrowser:response=>{response.dial().client('inbound_user_1');},summariseAgentCall:async()=>{}},
    '@/lib/voicemail-prompt':{offerVoicemailPrompt:async response=>{response.say('voicemail');}},'@/lib/call-cost-service':{captureCallCost:async()=>{}}});
  const response=await route.POST(new Request('https://example.com'));
  return {status:response.status,xml:await response.text(),finished,tasks};
}
test('after the AI: people are rung on a handoff, failures fall back, and finished calls hang up',async()=>{
  const handoff=await result({SessionStatus:'ended',HandoffData:'{"reason":"person"}'},'missed');
  assert.match(handoff.xml,/inbound_user_1/);assert.deepEqual(handoff.finished,[[sid,'handoff',12]]);assert.equal(handoff.tasks.length,1);
  assert.match((await result({SessionStatus:'failed',ErrorCode:'39001'})).xml,/inbound_user_1/);
  assert.match((await result({SessionStatus:'failed'},'missed')).xml,/voicemail/);
  for(const params of [{SessionStatus:'ended',HandoffData:'{"reason":"done"}'},{SessionStatus:'ended',HandoffData:'broken'},{SessionStatus:'completed',CallStatus:'completed'}])assert.match((await result(params)).xml,/<Response><Hangup\/><\/Response>/);
  assert.equal((await result({SessionStatus:'nonsense'})).status,400);
});

async function inbound(connect){
  const old=process.env.TWILIO_ACCOUNT_SID;process.env.TWILIO_ACCOUNT_SID='ACtest';const number='+442079460123';
  try{
    const route=loadModule('../src/app/api/voice/inbound/route.ts',{'@/lib/agent-calls':{connectAgent:connect},'@/lib/customer-inbound-store':{},'@/lib/voice-webhook':{verifiedVoiceWebhook:async()=>({CallSid:sid,To:number})},'@/lib/inbound-config':{inboundRoutes:()=>[{number,operatorId:'user_1'}],inboundIdentity:id=>`inbound_${id}`},
      '@/lib/voice-service':{voiceWebhookUrl:path=>`https://example.com${path}`,voiceService:()=>({calls:()=>({fetch:async()=>({sid,accountSid:'ACtest',direction:'inbound',to:number,from:'+12125550123',dateCreated:new Date()})}),incomingPhoneNumbers:{list:async()=>[{phoneNumber:number,accountSid:'ACtest',capabilities:{voice:true}}]}})},'@/lib/review-store':{storeCall:async()=>{}},'@/lib/review-validation':{callSidPattern:/^CA[a-f0-9]{32}$/}});
    return await (await route.POST(new Request('https://example.com'))).text();
  }finally{if(old===undefined)delete process.env.TWILIO_ACCOUNT_SID;else process.env.TWILIO_ACCOUNT_SID=old;}
}
test('the browser still rings when no agent answers or the agent breaks',async()=>{
  const seen=[];
  assert.doesNotMatch(await inbound(async(response,callSid,owner,mode)=>{seen.push([callSid,owner,mode]);response.connect();return true;}),/<Dial/);
  assert.deepEqual(seen,[[sid,'user_1','always']]);
  assert.match(await inbound(async()=>false),/inbound_user_1/);
  const log=mock.method(console,'error',()=>{});assert.match(await inbound(async()=>{throw new Error('db');}),/inbound_user_1/);log.mock.restore();
});
test('a missed call goes to the agent, or to voicemail when none is set',async()=>{
  for(const [answers,status,expected] of [[true,'no-answer',/Connect/],[false,'no-answer',/voicemail/],[true,'completed',/^((?!Connect).)*$/s]]){
    const route=loadModule('../src/app/api/voice/inbound/result/route.ts',{'next/server':{after:()=>{}},'@/lib/agent-calls':{connectAgent:async(response,_sid,_owner,mode)=>{assert.equal(mode,'missed');if(answers)response.connect();return answers;}},'@/lib/voicemail-prompt':{offerVoicemailPrompt:async response=>{response.say('voicemail');}},
      '@/lib/voice-webhook':{verifiedVoiceWebhook:async()=>({CallSid:sid,DialCallStatus:status})},'@/lib/review-db':{reviewDatabase:()=>({query:async()=>({rows:[{operatorId:'user_1'}]})})},'@/lib/review-validation':{callSidPattern:/^CA[a-f0-9]{32}$/},'@/lib/call-cost-service':{}});
    assert.match(await (await route.POST(new Request('https://example.com'))).text(),expected);
  }
});
test('practice accepts only a real conversation that ends with the caller',()=>{
  const {parsePracticeTurns}=loadModule('../src/lib/agent-practice.ts',{'server-only':{},'@/lib/agent-brain':{},'@/lib/agent-actions':{},'@/lib/agent-store':{}});
  assert.deepEqual(parsePracticeTurns([{role:'agent',text:' Hi '},{role:'caller',text:'Hello',extra:1}]),[{role:'agent',text:'Hi'},{role:'caller',text:'Hello'}]);
  for(const bad of [null,[],[{role:'agent',text:'x'}],[{role:'system',text:'x'}],[{role:'caller',text:''}],[{role:'caller',text:'x'.repeat(2001)}]])assert.equal(parsePracticeTurns(bad),null);
});
