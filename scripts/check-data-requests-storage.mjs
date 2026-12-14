import assert from 'node:assert/strict';
import {randomBytes,randomUUID} from 'node:crypto';
import {readFile,readdir} from 'node:fs/promises';
import {createRequire} from 'node:module';
import pg from 'pg';
import {loadModule} from '../tests/support/load-typescript.mjs';
createRequire(import.meta.url)('@next/env').loadEnvConfig(process.cwd());
const host=process.env.DATA_REQUEST_TEST_HOST;if(host!=='ep-noisy-waterfall-b9lcv5rb.c-7.eu-central-1.aws.neon.tech')throw new Error('Use only the isolated validation database.');
const url=new URL(process.env.DIRECT_DATABASE_URL||process.env.DATABASE_URL);url.hostname=host;
const client=new pg.Client({connectionString:url.toString(),connectionTimeoutMillis:15000,statement_timeout:15000});
let sequence=0;const database={query:(...args)=>client.query(...args),connect:async()=>{const savepoint='data_request_'+ ++sequence;return {query:(sql,...args)=>client.query(sql==='BEGIN'?`SAVEPOINT ${savepoint}`:sql==='COMMIT'?`RELEASE SAVEPOINT ${savepoint}`:sql==='ROLLBACK'?`ROLLBACK TO SAVEPOINT ${savepoint}`:sql,...args),release:()=>{}};}};
const config=loadModule('../src/lib/billing-config.ts',{'server-only':{},'@/lib/stripe-config':{}}),types=loadModule('../src/lib/data-request-types.ts');
const access=loadModule('../src/lib/customer-access.ts',{'server-only':{},'@/lib/review-db':{reviewDatabase:()=>database},'@/lib/billing-config':config,'@/lib/access':{}});
const store=loadModule('../src/lib/data-request-store.ts',{'server-only':{},'@/lib/review-db':{reviewDatabase:()=>database},'@/lib/customer-access':access,'@/lib/billing-config':config,'@/lib/data-request-types':types});
const owner='fixture_data_'+randomBytes(6).toString('hex'),other='foreign_'+owner,billingId=randomUUID();
await client.connect();
try{
 await client.query('BEGIN');for(const name of (await readdir(new URL('../migrations/',import.meta.url))).filter(name=>/^\d+_.*\.sql$/.test(name)).sort())await client.query(await readFile(new URL('../migrations/'+name,import.meta.url),'utf8'));
 await client.query("INSERT INTO veilcall_billing_accounts(id,operator_id,mode) VALUES($1,$2,'live')",[billingId,owner]);
 await store.createDataRequest(owner,'deletion','Synthetic request');await assert.rejects(store.createDataRequest(owner,'deletion','Duplicate'),error=>error.code==='23505');
 let row=(await store.listDataRequests(owner)).items[0];assert.equal(row.kind,'deletion');assert.equal((await store.listDataRequests(other)).items.length,0);
 await assert.rejects(store.updateDataRequest({id:row.id,revision:row.revision,status:'withdrawn',note:'',reference:''},other),error=>error.status===404);
 await assert.rejects(store.updateDataRequest({id:row.id,revision:row.revision,status:'completed',note:'No processing',reference:'case'},'admin',true),error=>error.status===409);
 await store.updateDataRequest({id:row.id,revision:row.revision,status:'processing',note:'Identity checked; reviewing retention',reference:''},'admin',true);
 await assert.rejects(store.updateDataRequest({id:row.id,revision:row.revision,status:'declined',note:'Stale review',reference:''},'admin',true),error=>error.status===409);
 row=(await store.listDataRequests(owner)).items[0];await assert.rejects(store.updateDataRequest({id:row.id,revision:row.revision,status:'withdrawn',note:'',reference:''},owner),error=>error.status===409);
 await assert.rejects(store.updateDataRequest({id:row.id,revision:row.revision,status:'completed',note:'Retention documented',reference:'case'},'admin',true),error=>error.status===400);
 await store.updateDataRequest({id:row.id,revision:row.revision,status:'completed',note:'Synthetic completion; financial evidence retained',reference:'fixture-case-only',completedConfirmed:true},'admin',true);
 assert.equal((await client.query('SELECT 1 FROM veilcall_billing_accounts WHERE id=$1',[billingId])).rowCount,1,'review completion cannot erase financial records');
 assert.equal((await client.query('SELECT action FROM veilcall_data_request_audit WHERE request_id=$1',[row.id])).rowCount,3);
 await store.createDataRequest(owner,'export','Synthetic export');const request=(await store.listDataRequests(owner)).items.find(item=>item.kind==='export');await store.updateDataRequest({id:request.id,revision:request.revision,status:'withdrawn',note:'',reference:''},owner);assert.equal((await store.listDataRequests(owner,undefined,true)).items.length,0);
 for(let index=0;index<27;index++){await client.query("INSERT INTO veilcall_data_requests(id,operator_id,kind,detail,status,acknowledgement_version) VALUES($1,$2,'export','','withdrawn','data-assistance-v1')",[randomUUID(),owner]);}
 const first=await store.listDataRequests(owner);assert.equal(first.items.length,25);assert.ok(first.nextCursor);const cursor=JSON.parse(Buffer.from(first.nextCursor,'base64url'));const second=await store.listDataRequests(owner,cursor);assert.equal(second.items.length,4);assert.equal(new Set([...first.items,...second.items].map(item=>item.id)).size,29);
 console.log('Data request SQL passed: ownership, duplicate prevention, transition/revision guards, attested completion, financial-record preservation, audit and complete pagination. All fixtures rolled back.');
}finally{await client.query('ROLLBACK').catch(()=>{});await client.end();}
