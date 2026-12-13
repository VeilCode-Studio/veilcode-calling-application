import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {readFile,readdir} from 'node:fs/promises';
import {createRequire} from 'node:module';
import pg from 'pg';
import {loadModule} from '../tests/support/load-typescript.mjs';
createRequire(import.meta.url)('@next/env').loadEnvConfig(process.cwd());
const host=process.env.VOICEMAIL_TEST_HOST;
if(host!=='ep-noisy-waterfall-b9lcv5rb.c-7.eu-central-1.aws.neon.tech')throw new Error('Use only the isolated VeilCall validation database.');
const url=new URL(process.env.DIRECT_DATABASE_URL||process.env.DATABASE_URL);url.hostname=host;
const client=new pg.Client({connectionString:url.toString(),connectionTimeoutMillis:15000,statement_timeout:10000});
const owner='fixture_voicemail_'+randomBytes(6).toString('hex'),sid='CA'+randomBytes(16).toString('hex'),recordingSid='RE'+randomBytes(16).toString('hex');
const from='+61412345678',to='+442079460123';
process.env.VOICE_RECORDING_ENABLED='true';process.env.TWILIO_ACCOUNT_SID='ACfixture';process.env.RECORDING_RETENTION_DAYS='30';
const validation=loadModule('../src/lib/review-validation.ts'),deps={'server-only':{},'@/lib/review-db':{reviewDatabase:()=>client},'@/lib/review-validation':validation,
  '@/lib/inbound-config':{inboundRoutes:()=>[{number:to,operatorId:owner}]},'@/lib/history-view':loadModule('../src/lib/history-view.ts'),
  '@/lib/call-participant':loadModule('../src/lib/call-participant.ts',{'@/lib/calling-countries':loadModule('../src/lib/calling-countries.ts')})};
await client.connect();
try{
  await client.query('BEGIN');
  for(const file of (await readdir(new URL('../migrations/',import.meta.url))).filter(name=>/^\d+_.*\.sql$/.test(name)).sort())await client.query(await readFile(new URL('../migrations/'+file,import.meta.url),'utf8'));
  const store=loadModule('../src/lib/voicemail-store.ts',deps),reviews=loadModule('../src/lib/review-store.ts',deps);
  await reviews.storeCall({callSid:sid,operatorId:owner,from,to,country:'AU',direction:'inbound',status:'no-answer',duration:0,startedAt:new Date()});
  assert.equal((await store.voicemailPreference(owner)).enabled,false);assert.equal(await store.offerVoicemail(sid),false);
  await store.saveVoicemailPreference(owner,true);assert.equal(await store.offerVoicemail(sid),true);
  assert.equal(await store.acceptVoicemail(sid),true);assert.equal(await store.acceptVoicemail(sid),false,'caller choice is one-use');
  assert.equal((await client.query('SELECT consent_confirmed_at FROM veilcall_calls WHERE call_sid=$1',[sid])).rows[0].consent_confirmed_at,null,'voicemail never creates live-call consent');
  const record={sid:recordingSid,callSid:sid,accountSid:'ACfixture',source:'RecordVerb',status:'completed',duration:'12',dateCreated:new Date()};
  for(const patch of [{accountSid:'ACforeign'},{source:'StartCallRecordingAPI'},{duration:'66'},{callSid:'CA'+randomBytes(16).toString('hex')}])assert.equal(await store.saveVoicemailRecording({...record,...patch}),false);
  assert.equal(await store.saveVoicemailRecording(record),true);
  const saved=await reviews.getOwnedRecording(recordingSid,owner);assert.equal(saved.kind,'voicemail');assert.equal(saved.duration,12);
  assert.equal(await reviews.getOwnedRecording(recordingSid,'foreign'),null);
  process.env.RECORDING_RETENTION_DAYS='1';assert.equal(await store.saveVoicemailRecording(record),true);
  assert.equal((await reviews.getOwnedRecording(recordingSid,owner)).expiresAt,saved.expiresAt,'duplicate callbacks cannot extend or reprice retention');
  assert.equal(await store.saveVoicemailRecording({...record,sid:'RE'+randomBytes(16).toString('hex')}),false,'one session admits only one recording');
  await reviews.tombstoneRecording(recordingSid);assert.equal(await store.saveVoicemailRecording(record),false,'late callbacks cannot resurrect deletion');
  assert.ok((await reviews.getOwnedRecording(recordingSid,owner)).deletedAt);
  await store.saveVoicemailPreference(owner,false);assert.equal(await store.offerVoicemail(sid),false);
  console.log('Isolated voicemail SQL regression passed: opt-in, one-use choice, consent separation, canonical binding, ownership, fixed retention and deletion tombstones. All fixtures and schema changes rolled back.');
}finally{await client.query('ROLLBACK').catch(()=>{});await client.end();}
