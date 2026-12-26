import assert from 'node:assert/strict';
import test,{mock} from 'node:test';
import {loadModule} from './support/load-typescript.mjs';
const booking=loadModule('../src/lib/booking-values.ts'),values=loadModule('../src/lib/agent-values.ts',{'@/lib/booking-values':booking});
const {allTemplates,isStarterBookings,templateGroups}=loadModule('../src/lib/agent-templates.ts',{'@/lib/agent-values':values,'@/lib/booking-values':booking});
const {createAgentSession}=loadModule('../src/lib/agent-session.ts',{'@/lib/agent-values':values});
const host={name:'Vera',business:'VeilCall'};
const flush=async()=>{for(let i=0;i<30;i++)await Promise.resolve();};
const setup=key=>allTemplates.find(item=>item.key===key);
const vera={...values.agentTemplates[0].config,name:'Vera',business:'VeilCall'},salon=setup('salon').sample,plumber=setup('plumbing').sample;

test('every setup is valid, and every made-up business is ready to publish',()=>{
  assert.equal(allTemplates.length,14);assert.equal(new Set(allTemplates.map(item=>item.key)).size,14);
  for(const item of allTemplates){
    assert.ok(templateGroups.includes(item.group));assert.ok('config' in values.parseAgentConfig(item.config),item.key);assert.equal(item.config.business,'');
    if(!item.sample)continue;
    const parsed=values.parseAgentConfig(item.sample);assert.ok('config' in parsed,`${item.key}: ${parsed.error}`);assert.equal(values.publishProblem(parsed.config),null,item.key);
    assert.notEqual(item.config.bookings.mode,'off');assert.deepEqual(item.config.products,[]);
    // Each service fits inside at least one open day.
    if(item.config.bookings.mode==='appointment')for(const service of item.config.bookings.services)assert.ok(booking.freeTimes({...item.config.bookings,noticeHours:0},service.minutes,'2027-03-10',[],new Date('2027-03-01T00:00:00Z')).length,`${item.key} ${service.name}`);
  }
  assert.equal(isStarterBookings(setup('salon').config.bookings),true);assert.equal(isStarterBookings({...setup('salon').config.bookings,hours:Array(7).fill({open:'01:00',close:'02:00'})}),false);
});
test('safety rules ship with the setups, and every agent puts danger first',()=>{
  const rules=key=>setup(key).config.rules;
  assert.match(rules('clinic'),/Never give medical advice/);assert.match(rules('clinic'),/Do not ask about symptoms, medical history/);
  for(const key of ['plumbing','electrical','hvac','handyman']){assert.match(rules(key),/sparks, burning smells/,key);assert.match(rules(key),/smell of gas|sparks/,key);}
  for(const key of ['plumbing','hvac','handyman'])assert.match(rules(key),/leave the building now/,key);
  assert.match(values.agentPrompt({...vera,rules:''}),/call their local emergency number/);
});
test('demonstrations are only described when there are some, and always as made up',()=>{
  assert.doesNotMatch(values.agentPrompt(vera),/Demonstrations/);assert.doesNotMatch(values.agentPrompt(vera,new Date(),{demos:[]}),/Demonstrations/);
  assert.match(values.agentPrompt(vera,new Date(),{demos:[values.demoLabel(salon)]}),/Velvet Fern Salon \(Salon receptionist\)/);
  assert.match(values.agentPrompt(salon,new Date(),{demoOf:host}),/is made up, and nothing booked here is real/);
  assert.match(values.demoGreeting({...salon,greeting:'I am human.'}),/^This is a demonstration, and Velvet Fern Salon is a made-up business\..*an AI assistant/);
});
function call(replies,{demos=[{config:salon,run:async()=>({text:'Booked',result:'ok'})},{config:plumber}]}={}){
  const sent=[],saved=[],seen=[];
  const session=createAgentSession({send:item=>sent.push(item),close(){},open:async()=>({config:vera,demos}),save:async(_sid,turns)=>{saved.push(turns);},
    reply:async function*(config,turns,signal,run,stage){seen.push({business:config.business,turns:turns.map(turn=>turn.text),stage,run});yield* replies.shift()??[];}});
  const receive=async message=>{await session.receive(JSON.stringify(message));await flush();};
  return {sent,saved,seen,session,say:voicePrompt=>receive({type:'prompt',voicePrompt,last:true}),start:()=>receive({type:'setup',callSid:'CA'+'a'.repeat(32),customParameters:{token:'t'}})};
}
test('a caller moves to a demo and back on the same call, with the right voice each time',async()=>{
  mock.timers.enable({apis:['setTimeout','Date']});
  try{
    const label=values.demoLabel(salon),c=call([[{type:'text',token:'Switching you now.'},{type:'demo',label}],[{type:'text',token:'We open at nine.'}],[{type:'demo',label:null}],[{type:'text',token:'Great.'}]]);
    await c.start();await c.say('Show me a salon');
    const at=c.sent.findIndex(item=>item.type==='config');
    assert.deepEqual(c.sent[at],{type:'config',language:{code:'en-US',ttsProvider:'Google',voice:'en-GB-Chirp3-HD-Kore',hints:values.agentHints(salon)}});
    assert.deepEqual(c.sent[at-1],{type:'text',token:'',last:true},'the old voice finishes its sentence first');assert.equal(c.sent[at+1].token,values.demoGreeting(salon));
    await c.say('When do you open?');
    assert.equal(c.seen[1].business,'Velvet Fern Salon');assert.deepEqual(c.seen[1].stage,{demoOf:host});assert.equal(typeof c.seen[1].run,'function');
    assert.deepEqual(c.seen[1].turns,[values.demoGreeting(salon),'When do you open?'],'the demo does not see the earlier conversation');
    await c.say('That is all, thanks');
    const back=c.sent.findLastIndex(item=>item.type==='config');assert.equal(c.sent[back].language.voice,'en-US-Chirp3-HD-Aoede');assert.match(c.sent[back+1].token,/^Hi, it's Vera from VeilCall again/);
    await c.say('I liked it');
    assert.equal(c.seen[3].business,'VeilCall');assert.equal(c.seen[3].stage.demos.length,2);assert.ok(c.seen[3].turns.includes('We open at nine.'));assert.equal(c.sent.some(item=>item.type==='end'),false);
    assert.deepEqual(c.saved.at(-1).filter(turn=>turn.role==='action').map(turn=>turn.text),[`Demo started: ${label}`,`Demo ended: ${label}`]);
    await c.session.closed();
  }finally{mock.timers.reset();}
});
test('a caller can always leave a demo, whatever the AI does',async()=>{
  const {wantsBack}=loadModule('../src/lib/agent-session.ts',{'@/lib/agent-values':values});
  for(const text of ['Thanks, can you take me back to Vera now?','Back to VeilCall, please.','Stop the demo.','I want to talk to Vera'])assert.equal(wantsBack(text,vera),true,text);
  for(const text of ['Can I go back to the first time?','I will be back on Tuesday','My name is Vera','Do you demo products?'])assert.equal(wantsBack(text,vera),false,text);
  mock.timers.enable({apis:['setTimeout','Date']});
  try{
    const c=call([[{type:'demo',label:values.demoLabel(salon)}]]);await c.start();await c.say('salon');await c.say('Take me back to Vera');
    assert.equal(c.seen.length,1,'no AI is needed');assert.equal(c.sent.filter(item=>item.type==='config').length,2);assert.match(c.sent.at(-1).token,/^Hi, it's Vera/);await c.session.closed();
  }finally{mock.timers.reset();}
});
test('function names are never spoken',()=>{
  const {wordFilter}=loadModule('../src/lib/agent-brain.ts',{'server-only':{},'@/lib/agent-values':values,'@/lib/agent-actions':{}});
  for(const [tokens,said,found] of [[['Have a great',' day! end','_demo'],'Have a great day!',['end_demo']],[['Bye. [end_call]'],'Bye.',['end_call']],[['The end',' is near.'],'The end is near.',[]]]){
    const filter=wordFilter(),out=tokens.map(filter.push).join('')+filter.end();assert.equal(out.trim(),said);assert.deepEqual(filter.found,found);
  }
});
test('an unknown demo changes nothing',async()=>{
  mock.timers.enable({apis:['setTimeout','Date']});
  try{const c=call([[{type:'text',token:'Hm.'},{type:'demo',label:'Nobody'}]]);await c.start();await c.say('x');assert.equal(c.sent.some(item=>item.type==='config'),false);await c.session.closed();}finally{mock.timers.reset();}
});
test('the AI can only start listed demos, and a demo always leads back',async()=>{
  const brain=loadModule('../src/lib/agent-brain.ts',{'server-only':{},'@/lib/agent-values':values,'@/lib/agent-actions':{bookingTools:()=>[]}}),label=values.demoLabel(salon);
  const ask=async(name,input,stage,content)=>{const original=globalThis.fetch;let body;
    globalThis.fetch=async(_url,options)=>{body=JSON.parse(options.body);return new Response(`data: ${JSON.stringify({choices:[{delta:{content,tool_calls:[{index:0,id:'1',function:{name,arguments:JSON.stringify(input)}}]}}]})}\n\ndata: [DONE]\n\n`);};
    try{const parts=[];for await(const part of brain.agentReply(vera,[{role:'caller',text:'hi'}],undefined,undefined,stage))parts.push(part);return {parts,tools:body.tools.map(item=>item.function.name)};}finally{globalThis.fetch=original;}};
  assert.deepEqual(await ask('start_demo',{business:label},{demos:[label]}),{parts:[{type:'demo',label}],tools:['transfer_to_person','end_call','start_demo']});
  assert.deepEqual((await ask('start_demo',{business:'Other'},{demos:[label]})).parts,[{type:'text',token:'Which business would you like to try?'}]);
  assert.deepEqual((await ask('start_demo',{business:label},undefined)).tools,['transfer_to_person','end_call']);
  const demo={demoOf:host};assert.deepEqual((await ask('none',{},demo,'Have a great day! end_demo')).parts,[{type:'text',token:'Have a great day! '}]);assert.deepEqual(await ask('end_demo',{},demo),{parts:[{type:'demo',label:null}],tools:['end_demo']});
  for(const name of ['end_call','transfer_to_person'])assert.deepEqual((await ask(name,{},demo)).parts,[{type:'demo',label:null}],'a demo cannot hang up or ring the owner');
});
