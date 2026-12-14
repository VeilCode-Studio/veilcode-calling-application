import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {readFile,readdir} from 'node:fs/promises';
import {createRequire} from 'node:module';
import pg from 'pg';
import {loadModule} from '../tests/support/load-typescript.mjs';
createRequire(import.meta.url)('@next/env').loadEnvConfig(process.cwd());
const host=process.env.QUOTA_TEST_HOST;
if(host!=='ep-noisy-waterfall-b9lcv5rb.c-7.eu-central-1.aws.neon.tech')throw new Error('Use only the isolated validation database.');
const url=new URL(process.env.DIRECT_DATABASE_URL||process.env.DATABASE_URL);url.hostname=host;
const client=new pg.Client({connectionString:url.toString(),connectionTimeoutMillis:15000,statement_timeout:15000});
const quota=loadModule('../src/lib/request-quota.ts',{'server-only':{},'@/lib/review-db':{reviewDatabase:()=>client},'@/lib/voice-responses':{voiceJson:(data,status=200)=>Response.json(data,{status})}}),owner='fixture_quota_'+randomBytes(6).toString('hex');
await client.connect();
try{
 await client.query('BEGIN');
 for(const name of (await readdir(new URL('../migrations/',import.meta.url))).filter(name=>/^\d+_.*\.sql$/.test(name)).sort())await client.query(await readFile(new URL('../migrations/'+name,import.meta.url),'utf8'));
 const results=[];for(let index=0;index<25;index++)results.push(await quota.consumeRequestQuota(owner,'call-authorize'));
 assert.equal(results.filter(result=>result.allowed).length,20);assert.equal(results.filter(result=>!result.allowed).length,5);
 assert.ok(results.every(result=>result.retryAfter>=1&&result.retryAfter<=60));
 assert.equal((await quota.consumeRequestQuota('other_'+owner,'call-authorize')).allowed,true);assert.equal((await quota.consumeRequestQuota(owner,'checkout')).allowed,true);
 assert.equal((await client.query('SELECT attempts FROM veilcall_request_limits WHERE operator_id=$1 AND action=$2',[owner,'call-authorize'])).rows[0].attempts,20,'rejected attempts do not grow counters');
 await client.query("UPDATE veilcall_request_limits SET window_start=window_start-interval '1 hour' WHERE operator_id=$1 AND action='call-authorize'",[owner]);
 assert.equal((await quota.consumeRequestQuota(owner,'call-authorize')).allowed,true);assert.equal((await client.query("SELECT attempts FROM veilcall_request_limits WHERE operator_id=$1 AND action='call-authorize'",[owner])).rows[0].attempts,1);
 await client.query("UPDATE veilcall_request_limits SET window_start=now()-interval '3 days' WHERE operator_id=$1",[owner]);
 await quota.cleanupRequestQuotas();assert.equal((await client.query('SELECT 1 FROM veilcall_request_limits WHERE operator_id=$1',[owner])).rowCount,0);assert.equal((await client.query('SELECT 1 FROM veilcall_request_limits WHERE operator_id=$1',['other_'+owner])).rowCount,1);
 console.log('Quota SQL passed: atomic upsert budget, exact exhaustion, account/action isolation, database-clock window reset, stable rejected counters and expired-only cleanup. Schema and fixtures rolled back.');
}finally{await client.query('ROLLBACK').catch(()=>{});await client.end();}
