import test from 'node:test';
import assert from 'node:assert/strict';
import {loadModule} from './support/load-typescript.mjs';
const validation=loadModule('../src/lib/do-not-call-validation.ts');
class BillingError extends Error{constructor(message,status=400){super(message);this.status=status;}}

test('Do Not Call normalizes international numbers and requires a recorded reason for block and restoration',()=>{
  assert.deepEqual(validation.validateDoNotCall({phone:'+44 20 7946 0123',blocked:true,reason:' Asked to stop '}),{phone:'+442079460123',blocked:true,reason:'Asked to stop'});
  for(const value of [{phone:'02079460123',blocked:true,reason:'test'},{phone:'+442079460123',blocked:false,reason:''},{phone:'+442079460123 ext. 3',blocked:true,reason:'test'},{phone:'+442079460123',blocked:true,reason:'x'.repeat(301)},{phone:'+442079460123',blocked:'false',reason:'test'},{phone:'+442079460123',blocked:false,reason:'test',operatorId:'other'}])assert.equal(validation.validateDoNotCall(value),null);
});

test('server admission binds the account and exact destination and fails closed on blocked or unavailable storage',async()=>{
  const queries=[];let blocked=false,unavailable=false;
  const database={query:async(sql,values)=>{queries.push({sql,values});if(unavailable)throw new Error('storage unavailable');return {rowCount:sql.startsWith('SELECT 1')&&blocked?1:0};}};
  const store=loadModule('../src/lib/do-not-call-store.ts',{'server-only':{},'@/lib/review-db':{reviewDatabase:()=>database},'@/lib/customer-access':{},'@/lib/billing-config':{BillingError}});
  await store.assertCanCall('operator-a','+442079460123',database);assert.deepEqual(queries.at(-1).values,['operator-a','+442079460123']);assert.match(queries[0].sql,/advisory_xact_lock/);
  blocked=true;await assert.rejects(store.assertCanCall('operator-a','+442079460123'),error=>error.status===403&&/Contacts/.test(error.message));
  unavailable=true;await assert.rejects(store.assertCanCall('operator-a','+442079460123'),/storage unavailable/);
});

test('Do Not Call API requires identity and same-origin authorization before reading or writing',async()=>{
  let denied=true,writes=0,reads=0;
  const route=loadModule('../src/app/api/contacts/do-not-call/route.ts',{'@/lib/request-quota':{requestQuota:async()=>null},'@/lib/review-auth':{reviewOperator:async()=>denied?Response.json({error:'denied'},{status:403}):{userId:'operator-a'},reviewBody:request=>request.json()},'@/lib/do-not-call-validation':validation,'@/lib/do-not-call-store':{listDoNotCall:async owner=>{assert.equal(owner,'operator-a');reads++;return {items:[],next:null};},setDoNotCall:async(...args)=>{assert.deepEqual(args,['operator-a','+442079460123',true,'Requested']);writes++;}},'@/lib/voice-responses':{voiceJson:(data,status=200)=>Response.json(data,{status})}});
  const request=()=>new Request('https://example.test/api/contacts/do-not-call',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({phone:'+442079460123',blocked:true,reason:'Requested'})});
  assert.equal((await route.PUT(request())).status,403);assert.equal((await route.GET(request())).status,403);assert.equal(reads+writes,0);
  denied=false;assert.equal((await route.PUT(request())).status,200);assert.equal(writes,1);assert.equal((await route.GET(request())).status,200);assert.equal(reads,1);
});
