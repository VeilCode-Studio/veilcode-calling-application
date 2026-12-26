import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {readFile,readdir} from 'node:fs/promises';
import {createRequire} from 'node:module';
import pg from 'pg';
import {loadModule} from '../tests/support/load-typescript.mjs';
createRequire(import.meta.url)('@next/env').loadEnvConfig(process.cwd());
const host=process.env.AI_AGENTS_TEST_HOST;
if(host!=='ep-noisy-waterfall-b9lcv5rb.c-7.eu-central-1.aws.neon.tech')throw new Error('Use only the isolated VeilCall validation database.');
const url=new URL(process.env.DIRECT_DATABASE_URL||process.env.DATABASE_URL);url.hostname=host;
const client=new pg.Client({connectionString:url.toString(),connectionTimeoutMillis:15000,statement_timeout:10000});
const owner='fixture_agents_'+randomBytes(6).toString('hex'),call=()=>'CA'+randomBytes(16).toString('hex');
const from='+61412345678',to='+442079460123';
const values=loadModule('../src/lib/agent-values.ts',{'@/lib/booking-values':loadModule('../src/lib/booking-values.ts')}),deps={'server-only':{},'@/lib/review-db':{reviewDatabase:()=>client},'@/lib/agent-values':values,
  '@/lib/customer-access':{billingTransaction:async run=>{await client.query('SAVEPOINT s');try{const result=await run(client);await client.query('RELEASE s');return result;}catch(error){await client.query('ROLLBACK TO s');throw error;}}},
  '@/lib/review-validation':loadModule('../src/lib/review-validation.ts'),'@/lib/history-view':loadModule('../src/lib/history-view.ts'),
  '@/lib/call-participant':loadModule('../src/lib/call-participant.ts',{'@/lib/calling-countries':loadModule('../src/lib/calling-countries.ts')})};
await client.connect();
try{
  await client.query('BEGIN');
  const migrations=(await readdir(new URL('../migrations/',import.meta.url))).filter(name=>/^\d+_.*\.sql$/.test(name)).sort();
  // Migrations are reapplied on every release, so each must be safe to run twice.
  for(const file of [...migrations,'025_ai_agents.sql','026_bookings.sql','027_agent_demos.sql'])await client.query(await readFile(new URL('../migrations/'+file,import.meta.url),'utf8'));
  const store=loadModule('../src/lib/agent-store.ts',deps),reviews=loadModule('../src/lib/review-store.ts',deps);
  const incoming=async sid=>reviews.storeCall({callSid:sid,operatorId:owner,from,to,country:'AU',direction:'inbound',status:'ringing',duration:0,startedAt:new Date()});
  const config={...values.agentTemplates[0].config,business:'Fixture'};
  let agent=await store.createAgent(owner,{...config,business:''});
  assert.equal(agent.publishedVersion,null);assert.equal(agent.publishedCurrent,false);
  await assert.rejects(store.setAnswerMode(owner,agent.id,'always'),/Publish this agent/);
  await assert.rejects(store.publishAgent(owner,agent.id,1),/business name/);
  agent=await store.saveDraft(owner,agent.id,1,config);assert.equal(agent.revision,2);
  await assert.rejects(store.saveDraft(owner,agent.id,1,config),/another tab/);
  await assert.rejects(store.saveDraft('foreign',agent.id,2,config),/not found/);await assert.rejects(store.publishAgent('foreign',agent.id,2),/not found/);
  agent=await store.publishAgent(owner,agent.id,2);assert.equal(agent.publishedVersion,1);assert.equal(agent.publishedCurrent,true);
  agent=await store.saveDraft(owner,agent.id,2,{...config,name:'Draft only'});assert.equal(agent.publishedCurrent,false);
  const unready=await store.createAgent(owner,config);await assert.rejects(store.setDemo(owner,unready.id,true),/Publish this agent/);await store.deleteAgent(owner,unready.id);
  assert.equal(agent.demo,false);await assert.rejects(store.setDemo('foreign',agent.id,true),/not found/);assert.deepEqual(await store.listDemos(owner,null),[]);
  assert.equal((await store.setDemo(owner,agent.id,true)).demo,true);assert.equal((await store.getAgent(owner,agent.id)).demo,true);
  const [offered,...none]=await store.listDemos(owner,null);assert.equal(none.length,0);assert.equal(offered.config.name,'Sam','demos use the published version');assert.equal(offered.config.bookings.mode,'off');
  assert.deepEqual(await store.listDemos(owner,agent.id),[],'an agent does not offer itself');assert.deepEqual(await store.listDemos('foreign',null),[]);
  const second=await store.createAgent(owner,config);await store.publishAgent(owner,second.id,1);
  await store.setAnswerMode(owner,second.id,'always');
  assert.deepEqual((await store.setAnswerMode(owner,agent.id,'always')).filter(item=>item.answerMode!=='off').map(item=>item.id),[agent.id],'only one agent answers');
  const sid=call();await incoming(sid);
  assert.equal(await store.reserveAgentCall(sid,owner,'missed'),null,'mode must match');assert.equal(await store.reserveAgentCall(sid,'foreign','always'),null);
  const reserved=await store.reserveAgentCall(sid,owner,'always');assert.equal(reserved.config.name,'Sam','calls use the published version, not the draft');
  assert.equal(await store.reserveAgentCall(sid,owner,'always'),null,'an agent takes a call once');
  assert.equal(await store.openAgentCall(sid,'wrong'),null);assert.equal((await store.openAgentCall(sid,reserved.token)).config.business,'Fixture');assert.equal(await store.openAgentCall(sid,reserved.token),null,'token is one-use');
  assert.equal((await reviews.getReview(sid,owner)).status,'in-progress');
  await store.saveAgentTranscript(sid,[{role:'caller',text:'Hi',at:new Date().toISOString()}]);assert.equal((await store.agentTranscript(sid)).length,1);
  assert.deepEqual(await store.finishAgentCall(sid,'completed',42),{operatorId:owner,answerMode:'always',first:true});
  assert.equal((await store.finishAgentCall(sid,'failed',1)).first,false);
  const review=await reviews.getReview(sid,owner);assert.equal(review.status,'completed');assert.equal(review.duration,42);
  await store.saveAgentSummary(sid,{summary:'Said hi.',outcome:'other',actionItems:['Call back']});
  const [listed]=await store.listAgentCalls(owner);assert.equal(listed.summary,'Said hi.');assert.equal(listed.from,from);assert.deepEqual(listed.actionItems,['Call back']);assert.deepEqual(await store.listAgentCalls('foreign'),[]);
  const passed=call();await incoming(passed);await store.reserveAgentCall(passed,owner,'always');await store.finishAgentCall(passed,'handoff',5);
  assert.equal((await reviews.getReview(passed,owner)).status,'no-answer','an unanswered handoff shows as missed');
  assert.equal((await store.listVersions(owner,agent.id)).length,1);assert.deepEqual(await store.listVersions('foreign',agent.id),[]);
  await assert.rejects(store.deleteAgent('foreign',agent.id),/not found/);await store.deleteAgent(owner,agent.id);
  assert.equal((await store.listAgentCalls(owner)).find(item=>item.callSid===sid).agentId,null,'transcripts outlive a deleted agent');
  await client.query("UPDATE veilcall_ai_calls SET created_at=now()-interval '31 days' WHERE call_sid=$1",[sid]);
  await store.purgeAgentCalls(30);assert.equal((await store.listAgentCalls(owner)).some(item=>item.callSid===sid),false);
  console.log('Isolated AI agent SQL regression passed: ownership, revisions, publishing, single answering agent, one-use tokens, call outcomes and retention. All fixtures and schema changes rolled back.');
}finally{await client.query('ROLLBACK').catch(()=>{});await client.end();}
