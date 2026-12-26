import test,{mock} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {loadModule} from './support/load-typescript.mjs';
const booking=loadModule('../src/lib/booking-values.ts'),values=loadModule('../src/lib/agent-values.ts',{'@/lib/booking-values':booking});
class AgentError extends Error {constructor(message,status=400){super(message);this.status=status;}}
const day={open:'09:00',close:'17:00'};
const settings={...booking.noBookings,mode:'appointment',timezone:'Europe/London',hours:[null,day,day,day,day,day,null],services:[{id:'cut',name:'Haircut',minutes:45}],details:[{id:'d1',label:'Address',required:true},{id:'d2',label:'Notes',required:false}],capacity:1,interval:30,noticeHours:2,horizonDays:60};
const config={...values.agentTemplates[0].config,business:'Acme',bookings:settings};
const now=new Date('2027-01-04T08:00:00Z');// A Monday.
const flush=async()=>{for(let i=0;i<80;i++)await Promise.resolve();};

test('local times become the right moment, across clock changes',()=>{
  assert.equal(booking.zonedTime('2027-01-04','09:00','America/New_York').toISOString(),'2027-01-04T14:00:00.000Z');
  assert.equal(booking.zonedTime('2027-07-05','09:00','Europe/London').toISOString(),'2027-07-05T08:00:00.000Z');
  assert.equal(booking.zonedTime('2027-03-28','01:30','Europe/London'),null,'skipped when clocks go forward');
  assert.equal(booking.zonedTime('2027-03-28','03:00','Europe/London').toISOString(),'2027-03-28T02:00:00.000Z');
  assert.equal(booking.zonedTime('2027-10-31','01:30','Europe/London').toISOString(),'2027-10-31T00:30:00.000Z','the first of a repeated hour');
  assert.equal(booking.zonedTime('2027-01-05','09:00','Pacific/Auckland').toISOString(),'2027-01-04T20:00:00.000Z');
  for(const bad of ['2027-02-30','x','2027-1-1'])assert.equal(booking.zonedTime(bad,'09:00','Europe/London'),null);
});
test('free times respect hours, notice, length, capacity and how far ahead',()=>{
  const times=(date,busy=[],patch={},at=now)=>booking.freeTimes({...settings,...patch},45,date,busy,at).map(item=>item.time);
  assert.equal(times('2027-01-05')[0],'09:00');assert.equal(times('2027-01-05').at(-1),'16:00','must finish before closing');
  assert.equal(times('2027-01-04')[0],'10:00','two hours of notice');
  assert.deepEqual(times('2027-01-09'),[],'closed');assert.deepEqual(times('2027-01-01'),[],'past');assert.deepEqual(times('2027-06-01'),[],'too far ahead');
  const busy=[{start:new Date('2027-01-05T10:00:00Z'),end:new Date('2027-01-05T10:45:00Z')}];
  assert.equal(times('2027-01-05',busy).includes('09:30'),false);assert.equal(times('2027-01-05',busy).includes('10:30'),false);assert.equal(times('2027-01-05',busy).includes('09:00'),true);
  assert.equal(times('2027-01-05',busy,{capacity:2}).includes('10:00'),true);
  // Two short bookings one after the other only ever use one place.
  const pair=[['10:00','10:20'],['10:20','10:45']].map(([a,b])=>({start:new Date(`2027-01-05T${a}:00Z`),end:new Date(`2027-01-05T${b}:00Z`)}));
  assert.equal(booking.hasRoom(pair,new Date('2027-01-05T10:00:00Z'),new Date('2027-01-05T10:45:00Z'),2),true);
});
test('booking settings are validated, and agents saved before bookings still load',()=>{
  const old={...config};delete old.bookings;
  assert.deepEqual(values.parseAgentConfig(old).config.bookings,booking.noBookings);assert.deepEqual(values.completeConfig(old).bookings,booking.noBookings);assert.equal(values.publishProblem(old),null);
  assert.deepEqual(values.parseAgentConfig(config).config.bookings,settings);assert.equal(values.publishProblem(config),null);
  for(const patch of [{mode:'x'},{timezone:'Mars/Base'},{hours:[]},{hours:[null,{open:'17:00',close:'09:00'},null,null,null,null,null]},{services:[{id:'a',name:'',minutes:30}]},{services:[{id:'a',name:'A',minutes:3}]},
    {services:[{id:'a',name:'Cut',minutes:30},{id:'b',name:'cut',minutes:30}]},{details:[{id:'a',label:''}]},{capacity:0},{interval:7},{noticeHours:-1},{horizonDays:0}])assert.ok('error' in values.parseAgentConfig({...config,bookings:{...settings,...patch}}),JSON.stringify(patch));
  const problem=patch=>values.publishProblem({...config,bookings:{...settings,...patch}});
  assert.match(problem({services:[]}),/at least one service/);assert.match(problem({hours:Array(7).fill(null)}),/opening hours/);assert.match(problem({services:[{id:'a',name:'Long',minutes:600}]}),/longer than/);
});

const caller='+447700900123';
function actions({patch={},practice=false,phone=caller,fail=null}={}){
  const saved=[];
  const live=()=>saved.filter(item=>item.status!=='cancelled');
  const store={
    busyTimes:async(_agent,from,to,except)=>{if(fail)throw fail;return live().filter(item=>item.startsAt&&item.id!==except&&new Date(item.startsAt)<to&&new Date(item.endsAt)>from).map(item=>({start:new Date(item.startsAt),end:new Date(item.endsAt)}));},
    addBooking:async(input,time)=>{const item={...input,id:randomUUID(),revision:1,status:'confirmed',requestedFor:'',startsAt:time.start.toISOString(),endsAt:time.end.toISOString()};saved.push(item);return item;},
    addRequest:async(input,requestedFor)=>{const item={...input,id:randomUUID(),revision:1,status:'requested',requestedFor,startsAt:null,endsAt:null};saved.push(item);return item;},
    callerBookings:async(_owner,_agent,number)=>number?live().filter(item=>item.callerPhone===number):[],
    cancelBooking:async(_owner,id)=>{saved.find(item=>item.id===id).status='cancelled';},
    scheduleBooking:async(_owner,id,_revision,start)=>{const item=saved.find(entry=>entry.id===id);item.startsAt=start.toISOString();item.endsAt=new Date(start.getTime()+item.minutes*6e4).toISOString();},
  };
  const actionsModule=loadModule('../src/lib/agent-actions.ts',{'server-only':{},'@/lib/booking-values':booking,'@/lib/agent-store':{AgentError},'@/lib/booking-store':store});
  const full={...config,bookings:{...settings,...patch}};
  return {saved,tools:actionsModule.bookingTools(full).map(item=>item.function.name),run:actionsModule.agentActions({operatorId:'user_1',agentId:'agent',callSid:practice?null:'CA1',callerPhone:phone,config:full,practice,now:()=>now})};
}
const details={service:'Haircut',date:'2027-01-05',time:'10:00',customer_name:'Ana Silva',detail_1:'1 High Street',caller_confirmed:true};
test('a booking needs a listed service, a free time, the required details and a yes',async()=>{
  const a=actions();
  assert.match((await a.run('check_free_times',{service:'Haircut',date:'2027-01-05',part_of_day:'morning'})).result,/09:00, 09:30/);
  assert.match((await a.run('check_free_times',{service:'Haircut',date:'2027-01-09'})).result,/Next open: Monday 11 January 2027 \(2027-01-11\)/);
  for(const [patch,expected] of [[{service:'Massage'},/listed service/],[{date:'tomorrow'},/YYYY-MM-DD/],[{detail_1:''},/Address/],[{customer_name:' '},/name/],[{caller_confirmed:false},/clear yes/],[{caller_confirmed:'yes'},/clear yes/],[{time:'10:10'},/not open/],[{phone:'12'},/not valid/]]){
    const outcome=await a.run('book_appointment',{...details,...patch});assert.match(outcome.result,/^Not done/);assert.match(outcome.result,expected);
  }
  assert.equal(a.saved.length,0);
  assert.match((await a.run('book_appointment',details)).text,/^Booked: Haircut, Tuesday 5 January 2027 at 10:00 AM, for Ana Silva$/);
  assert.equal(a.saved[0].startsAt,'2027-01-05T10:00:00.000Z');assert.equal(a.saved[0].phone,caller);assert.deepEqual(a.saved[0].details,[{label:'Address',value:'1 High Street'}]);
  assert.match((await a.run('book_appointment',details)).result,/already booked/);assert.equal(a.saved.length,1);
  assert.match((await a.run('book_appointment',{...details,customer_name:'Bo'})).result,/not open/);
  assert.match((await actions({phone:''}).run('book_appointment',details)).result,/hidden/);
});
test('callers can only move or cancel bookings made from their number, in their name',async()=>{
  const a=actions();await a.run('book_appointment',details);const reference=a.saved[0].id.slice(0,8);
  assert.match((await a.run('find_my_bookings',{customer_name:'ana'})).result,new RegExp(reference));
  assert.match((await a.run('find_my_bookings',{customer_name:'Someone Else'})).result,/No booking/);
  const move={reference,customer_name:'Ana',date:'2027-01-05',time:'10:30',caller_confirmed:true};
  assert.match((await a.run('move_booking',{...move,customer_name:'Bo'})).result,/^Not done/);assert.match((await a.run('move_booking',{...move,caller_confirmed:false})).result,/clear yes/);
  assert.match((await a.run('move_booking',move)).result,/now Tuesday 5 January 2027 at 10:30 AM/,'its own old time does not block it');
  a.saved[0].callerPhone='+447700900999';assert.match((await a.run('cancel_booking',{reference,customer_name:'Ana',caller_confirmed:true})).result,/^Not done/);
  a.saved[0].callerPhone=caller;await a.run('cancel_booking',{reference,customer_name:'Ana',caller_confirmed:true});assert.equal(a.saved[0].status,'cancelled');
});
test('requests are never presented as confirmed, and each mode has only its own actions',async()=>{
  const a=actions({patch:{mode:'request'}});assert.deepEqual(a.tools,['take_request','find_my_bookings','cancel_booking']);
  assert.match((await a.run('take_request',{...details,when:'next weekend'})).result,/NOT confirmed/);assert.equal(a.saved[0].status,'requested');
  assert.match((await a.run('book_appointment',details)).result,/not available/);
  assert.deepEqual(actions({patch:{mode:'off'}}).tools,[]);
});
test('practice saves nothing, and a storage failure is never reported as booked',async()=>{
  const practice=actions({practice:true,phone:''});assert.match((await practice.run('book_appointment',details)).text,/^Booked/);assert.equal(practice.saved.length,0);
  const log=mock.method(console,'error',()=>{});
  assert.match((await actions({fail:new Error('db')}).run('book_appointment',details)).result,/^Not done.*Do not say it is booked/);log.mock.restore();
  assert.match((await actions({fail:new AgentError('That time has just been taken.')}).run('book_appointment',details)).result,/just been taken/);
});

const {createAgentSession}=loadModule('../src/lib/agent-session.ts',{'@/lib/agent-values':values});
function session(reply,run){
  const sent=[],saved=[];
  const agent=createAgentSession({send:item=>sent.push(item),close:()=>{},open:async()=>({config,run}),save:async(_sid,turns)=>{saved.push(turns);},reply});
  const receive=async message=>{void agent.receive(JSON.stringify(message));await flush();};
  return {agent,sent,saved,receive,start:()=>receive({type:'setup',callSid:'CA'+'a'.repeat(32),customParameters:{token:'t'}}),say:voicePrompt=>receive({type:'prompt',voicePrompt,last:true})};
}
test('a booking finishes and is remembered even when the caller interrupts or hangs up',async()=>{
  mock.timers.enable({apis:['setTimeout','Date']});
  try{
    for(const ending of ['interrupt','hang up']){
      let release,first=true,seen;const gate=new Promise(resolve=>{release=resolve;});
      const s=session(async function*(_config,turns,_signal,run){
        if(!first){seen=turns;yield {type:'text',token:'All done.'};return;}
        first=false;yield {type:'text',token:'One moment.'};await run('book_appointment',{});yield {type:'text',token:'You are booked.'};
      },async()=>{await gate;return {text:'Booked: Haircut',result:'Booked and saved.'};});
      await s.start();await s.say('Yes please');
      assert.deepEqual(s.sent.at(-1),{type:'text',token:'',last:true},'what was said so far is spoken while the caller waits');
      if(ending==='interrupt'){
        await s.receive({type:'interrupt',utteranceUntilInterrupt:'One'});await s.say('Hello?');assert.equal(seen,undefined,'waits for the booking');
        release();await flush();assert.ok(seen.some(turn=>turn.role==='action'&&turn.result==='Booked and saved.'));
        assert.equal(s.sent.some(item=>item.token==='You are booked.'),false);await s.agent.closed();
      }else{const closing=s.agent.closed();release();await closing;assert.ok(s.saved.at(-1).some(turn=>turn.text==='Booked: Haircut'));}
    }
  }finally{mock.timers.reset();}
});

const stream=(...lines)=>new Response(lines.map(line=>`data: ${typeof line==='string'?line:JSON.stringify(line)}\n\n`).join(''));
const delta=value=>({choices:[{delta:value}]}),tool=(name,input,index=0)=>[delta({tool_calls:[{index,id:`call_${index}`,function:{name,arguments:input.slice(0,5)}}]}),delta({tool_calls:[{index,function:{arguments:input.slice(5)}}]})];
test('the AI is told what each action did, stops when interrupted, and cannot loop forever',async()=>{
  const {bookingTools}=loadModule('../src/lib/agent-actions.ts',{'server-only':{},'@/lib/booking-values':booking,'@/lib/agent-store':{},'@/lib/booking-store':{}});
  const brain=loadModule('../src/lib/agent-brain.ts',{'server-only':{},'@/lib/agent-values':values,'@/lib/agent-actions':{bookingTools}});
  const original=globalThis.fetch;
  const reply=async(responses,run,signal)=>{const bodies=[];globalThis.fetch=async(_url,init)=>{bodies.push(JSON.parse(init.body));return responses(bodies.length);};const parts=[];for await(const part of brain.agentReply(config,[{role:'caller',text:'hi'}],signal,run))parts.push(part);return {bodies,parts};};
  try{
    const ran=[];
    const {bodies,parts}=await reply(step=>step===1?stream(...tool('check_free_times','{"service":"Haircut"}'),'[DONE]'):stream(delta({content:'Ten is free.'}),'[DONE]'),async(name,input)=>{ran.push([name,input]);return {text:'Checked',result:'10:00'};});
    assert.deepEqual(ran,[['check_free_times',{service:'Haircut'}]]);assert.deepEqual(parts,[{type:'text',token:'Ten is free.'}]);
    assert.deepEqual(bodies[1].messages.at(-1),{role:'tool',tool_call_id:'call_0',content:'10:00'});assert.match(bodies[0].messages[0].content,/Haircut \(45 minutes\)/);
    const silent=await reply(step=>step===1?stream(...tool('book_appointment','{"a":"b"}'),'[DONE]'):stream(...tool('end_call','{}   '),'[DONE]'),async()=>({text:'Booked',result:'Booked',say:'You are booked.'}));
    assert.deepEqual(silent.parts,[{type:'text',token:'You are booked.'},{type:'action',action:'end_call'}],'never hangs up without saying what was saved');
    const wordless=await reply(()=>stream(...tool('end_call','{}   '),'[DONE]'),async()=>({text:'',result:''}));
    assert.deepEqual(wordless.parts,[{type:'text',token:'Thank you for calling. Goodbye.'},{type:'action',action:'end_call'}],'a call never ends in silence');
    const endless=await reply(()=>stream(...tool('check_free_times','{"a":"b"}'),'[DONE]'),async()=>({text:'x',result:'x'}));
    assert.equal(endless.bodies.length,5);assert.equal(endless.bodies.at(-1).tool_choice,'none');
    const stop=new AbortController();let count=0;
    await reply(()=>stream(...tool('cancel_booking','{"a":"b"}'),...tool('book_appointment','{"a":"b"}',1),'[DONE]'),async()=>{count++;stop.abort();return {text:'x',result:'x'};},stop.signal);
    assert.equal(count,1,'an interrupted reply starts nothing new');
    assert.equal((await reply(()=>stream(delta({content:'Hi'}),'[DONE]'))).bodies[0].tools.length,2,'no booking actions without a live call');
  }finally{globalThis.fetch=original;}
});
