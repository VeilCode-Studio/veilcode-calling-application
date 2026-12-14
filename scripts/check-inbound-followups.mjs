// Executes the application's SELECTs against synthetic CTEs in a READ ONLY
// transaction. It neither reads customer rows nor creates/deletes fixtures.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import pg from 'pg';
import {loadModule} from '../tests/support/load-typescript.mjs';
createRequire(import.meta.url)('@next/env').loadEnvConfig(process.cwd());
const client=new pg.Client({connectionString:process.env.DATABASE_URL,connectionTimeoutMillis:15000});
const caller='+61412345678',own='+442079460123',sid='CA'+'a'.repeat(32);
const fixtures=`WITH veilcall_calls AS (
 SELECT '${sid}'::text AS call_sid,'fixture'::text AS operator_id,'${own}'::text AS to_number,'${caller}'::text AS from_number,
 'inbound'::text AS direction,''::text AS country,now()-interval '1 minute' AS started_at,'no-answer'::text AS status,0 AS duration_seconds,4 AS rating,''::text AS notes,'[]'::jsonb AS bookmarks
 UNION ALL SELECT 'CA${'b'.repeat(32)}','fixture','${caller}','${own}','outbound','AU',now()-interval '2 minutes','completed',30,NULL,'','[]'::jsonb
), veilcall_contacts AS (
 SELECT 'fixture'::text AS operator_id,'${caller}'::text AS phone_number,'Inbound caller'::text AS name,'Example'::text AS company
 UNION ALL SELECT 'foreign','${caller}','Foreign contact','Other'
), veilcall_call_followups AS (
 SELECT '${sid}'::text AS call_sid,'callback_needed'::text AS outcome,now()-interval '1 second' AS callback_at,
 'Return call'::text AS note,NULL::timestamptz AS completed_at,1 AS revision,NULL::int AS reminder_ack_revision
), veilcall_recordings AS (
 SELECT '${sid}'::text AS call_sid,'completed'::text AS status,NULL::timestamptz AS deleted_at,now()+interval '1 day' AS expires_at,
 'RE${'a'.repeat(32)}'::text AS recording_sid,30 AS duration_seconds,1 AS channels,now() AS created_at,'conversation'::text AS kind WHERE false
), veilcall_email_preferences AS (
 SELECT 'fixture'::text AS operator_id,'Africa/Kampala'::text AS timezone
), veilcall_callback_emails AS (
 SELECT '${sid}'::text AS call_sid,1 AS schedule_version,'fixture'::text AS operator_id,now() AS callback_at,
 'fixture-lease'::text AS lease_token,NULL::jsonb AS payload
)`;
const peer=loadModule('../src/lib/call-participant.ts',{'@/lib/calling-countries':loadModule('../src/lib/calling-countries.ts')});
const database={query:async(sql,params)=>{
  if(sql.startsWith('INSERT')||sql.startsWith('UPDATE'))return {rows:[],rowCount:0};
  if(sql.startsWith('WITH candidate')){
    // The claim/lease mutations are outside this regression's scope. Execute
    // the unchanged final email projection against a synthetic claimed row.
    const projection=sql.slice(sql.indexOf(') SELECT e.call_sid')+1);
    return client.query(`${fixtures}, claimed AS (SELECT * FROM veilcall_callback_emails) ${projection}`,[]);
  }
  return client.query(`${fixtures}${sql.startsWith('WITH ')?','+sql.slice(5):' '+sql}`,params);
}};
const deps={'server-only':{},'@/lib/review-db':{reviewDatabase:()=>database},'@/lib/call-participant':peer,
  '@/lib/history-view':loadModule('../src/lib/history-view.ts'),'@/lib/review-validation':loadModule('../src/lib/review-validation.ts')};
await client.connect();
try{
  await client.query('BEGIN READ ONLY');
  const followups=loadModule('../src/lib/followup-store.ts',deps);
  const reminders=loadModule('../src/lib/reminder-store.ts',deps);
  const wraps=loadModule('../src/lib/call-wrapup-store.ts',{...deps,'@/lib/followup-store':followups});
  const dashboard=loadModule('../src/lib/dashboard-store.ts',{...deps,'@/lib/dashboard-types':loadModule('../src/lib/dashboard-types.ts')});
  const email=loadModule('../src/lib/email-reminder-store.ts',deps);
  const history=loadModule('../src/lib/review-store.ts',deps);
  const missed=await history.listReviews('fixture',undefined,'missed');
  assert.equal(missed.items.length,1);assert.equal(missed.items[0].contactName,'Inbound caller');assert.equal(missed.items[0].from,caller);
  assert.equal((await history.listReviews('fixture',undefined,'outbound')).items.length,1);
  assert.equal((await history.listReviews('fixture',undefined,'all')).items.length,2);
  assert.equal((await history.listReviews('foreign',undefined,'missed')).items.length,0);
  const list=await followups.listFollowUps('fixture','open');
  assert.equal(list.items[0].phone,caller);assert.equal(list.items[0].name,'Inbound caller');
  assert.equal((await followups.listFollowUps('foreign','open')).items.length,0);
  const notices=await reminders.getReminders('fixture','Africa/Kampala');
  assert.equal(notices.items[0].phone,caller);assert.equal(notices.items[0].name,'Inbound caller');
  assert.equal((await wraps.getCallWrapUp(sid,'fixture')).phone,caller);
  const overview=await dashboard.getDashboard('fixture','7d','Africa/Kampala');
  assert.equal(overview.recent[0].phone,caller);assert.equal(overview.recent[0].name,'Inbound caller');
  assert.equal(overview.callbacks[0].phone,caller);
  const job=await email.claimEmailJob(['fixture']);assert.equal(job.phone,caller);assert.equal(job.name,'Inbound caller');
  console.log('Read-only inbound SQL regression passed: callbacks, reminders, dashboard, wrap-up, email projection and contact isolation.');
}finally{await client.query('ROLLBACK').catch(()=>{});await client.end();}
