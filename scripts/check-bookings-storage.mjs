import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import pg from 'pg';
import {loadModule} from '../tests/support/load-typescript.mjs';
createRequire(import.meta.url)('@next/env').loadEnvConfig(process.cwd());
const host=process.env.BOOKINGS_TEST_HOST;
if(host!=='ep-noisy-waterfall-b9lcv5rb.c-7.eu-central-1.aws.neon.tech')throw new Error('Use only the isolated VeilCall validation database.');
const url=new URL(process.env.DIRECT_DATABASE_URL||process.env.DATABASE_URL);url.hostname=host;
// Two callers can only race on committed tables, so this uses a schema of its
// own and drops it afterwards.
const schema='bookings_check_'+randomBytes(6).toString('hex');
const pool=new pg.Pool({connectionString:url.toString(),max:6,connectionTimeoutMillis:15000,statement_timeout:10000});
const ready=new WeakSet(),connect=async()=>{const client=await pool.connect();if(!ready.has(client)){await client.query(`SET search_path TO ${schema}`);ready.add(client);}return client;};
const database={connect,query:async(...args)=>{const client=await connect();try{return await client.query(...args);}finally{client.release();}}};
const booking=loadModule('../src/lib/booking-values.ts'),values=loadModule('../src/lib/agent-values.ts',{'@/lib/booking-values':booking});
const deps={'server-only':{},'@/lib/review-db':{reviewDatabase:()=>database},'@/lib/agent-values':values,'@/lib/booking-values':booking,
  '@/lib/customer-access':{billingTransaction:async run=>{const client=await connect();try{await client.query('BEGIN');const result=await run(client);await client.query('COMMIT');return result;}catch(error){await client.query('ROLLBACK').catch(()=>{});throw error;}finally{client.release();}}}};
const agents=loadModule('../src/lib/agent-store.ts',deps),store=loadModule('../src/lib/booking-store.ts',{...deps,'@/lib/agent-store':agents});
const call=()=>'CA'+randomBytes(16).toString('hex');
try{
  const setup=await pool.connect();await setup.query(`CREATE SCHEMA ${schema}`);setup.release();
  for(const file of ['001_call_reviews.sql','014_inbound_calls.sql','025_ai_agents.sql','026_bookings.sql','026_bookings.sql','027_agent_demos.sql','027_agent_demos.sql'])await database.query(await readFile(new URL('../migrations/'+file,import.meta.url),'utf8'));
  const owner='owner',agent=await agents.createAgent(owner,{...values.agentTemplates[0].config,business:'Fixture'}),start=new Date(Date.now()+864e5),end=new Date(start.getTime()+36e5);
  const input=(patch={})=>({operatorId:owner,agentId:agent.id,business:'Fixture',callSid:null,service:'Cut',minutes:60,timezone:'Europe/London',customerName:'Ana',phone:'+447700900123',callerPhone:'+447700900123',details:[],source:'ai',requestKey:null,...patch});
  for(const capacity of [1,3]){
    const at=new Date(start.getTime()+capacity*7*864e5),time={start:at,end:new Date(at.getTime()+36e5),capacity};
    const race=await Promise.allSettled(Array.from({length:6},(_,i)=>store.addBooking(input({requestKey:`race-${capacity}-${i}`}),time)));
    assert.equal(race.filter(item=>item.status==='fulfilled').length,capacity,'exactly the capacity is booked in a race');
    assert.ok(race.filter(item=>item.status==='rejected').every(item=>item.reason instanceof store.SlotTakenError));
  }
  const repeated=await Promise.all([1,2,3].map(()=>store.addBooking(input({requestKey:'same'}),{start,end,capacity:9})));
  assert.equal(new Set(repeated.map(item=>item.id)).size,1,'the same action books once');
  let item=repeated[0];
  await assert.rejects(store.getBooking('foreign',item.id),/not found/);await assert.rejects(store.cancelBooking('foreign',item.id,1),/not found/);await assert.rejects(store.scheduleBooking('foreign',item.id,1,start,1),/not found/);
  item=await store.scheduleBooking(owner,item.id,item.revision,new Date(start.getTime()+18e5),1);assert.equal(item.revision,2,'its own old time does not block a move');
  await assert.rejects(store.scheduleBooking(owner,item.id,1,start,1),/changed/);
  const again=await store.addBooking(input({requestKey:'same'}),{start:new Date(start.getTime()+4*36e5),end:new Date(start.getTime()+5*36e5),capacity:1});assert.notEqual(again.id,item.id,'a moved booking does not answer for its old time');
  await assert.rejects(store.scheduleBooking(owner,again.id,1,new Date(item.startsAt),1),/just been taken/);
  assert.equal((await store.callerBookings(owner,agent.id,'+447700900123')).length>=2,true);assert.deepEqual(await store.callerBookings(owner,agent.id,'+447700900999'),[]);assert.deepEqual(await store.callerBookings(owner,agent.id,''),[]);
  await store.cancelBooking(owner,item.id,item.revision);await assert.rejects(store.cancelBooking(owner,item.id,item.revision+1),/changed/);
  await store.addBooking(input({requestKey:'freed'}),{start:new Date(item.startsAt),end:new Date(item.endsAt),capacity:1});
  const request=await store.addRequest(input({requestKey:'req'}),'next weekend');assert.deepEqual((await store.listBookings(owner,'requests')).map(entry=>entry.id),[request.id]);
  assert.equal((await store.scheduleBooking(owner,request.id,1,new Date(start.getTime()+30*864e5),1)).status,'confirmed');assert.equal((await store.listBookings(owner,'requests')).length,0);
  assert.equal((await store.listBookings(owner,'past')).length,1);assert.deepEqual(await store.listBookings('foreign','upcoming'),[]);
  const sid=call();await database.query("INSERT INTO veilcall_calls(call_sid,operator_id,from_number,direction) VALUES($1,$2,'+447700900123','inbound')",[sid,owner]);
  for(let i=0;i<booking.bookingLimits.perCall;i++)await store.addRequest(input({callSid:sid,requestKey:`limit-${i}`}),'soon');
  await assert.rejects(store.addRequest(input({callSid:sid,requestKey:'limit-x'}),'soon'),/limit/);
  await agents.publishAgent(owner,agent.id,1);await agents.setAnswerMode(owner,agent.id,'always');
  // A version published before bookings existed has no booking settings.
  await database.query("UPDATE veilcall_ai_agent_versions SET config=config-'bookings'");
  const reserved=await agents.reserveAgentCall(sid,owner,'always'),opened=await agents.openAgentCall(sid,reserved.token);
  assert.equal(reserved.config.bookings.mode,'off');assert.equal(opened.config.bookings.mode,'off');assert.deepEqual([opened.operatorId,opened.agentId,opened.callerPhone],[owner,agent.id,'+447700900123']);
  const guest=await agents.createAgent(owner,{...values.agentTemplates[0].config,business:'Demo'}),shown=await store.addRequest(input({agentId:guest.id,callSid:sid,demo:true,requestKey:'demo'}),'soon');
  assert.equal(shown.demo,true,'a demo booking is marked, and does not use up the real agent\'s limit');
  await database.query("UPDATE veilcall_bookings SET created_at=now()-interval '31 days'");await agents.purgeAgentCalls(30);
  await assert.rejects(store.getBooking(owner,shown.id),/not found/);assert.ok(await store.getBooking(owner,request.id),'real bookings are kept');
  const before=(await store.listBookings(owner,'upcoming')).length;await agents.deleteAgent(owner,agent.id);assert.equal((await store.listBookings(owner,'upcoming')).length,before,'bookings outlive a deleted agent');
  console.log('Bookings storage check passed: races, repeats, moves, cancellations, ownership, limits and older versions. The temporary schema was dropped.');
}finally{
  await pool.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`).catch(()=>{console.error(`Could not drop ${schema}.`);});await pool.end();
}
