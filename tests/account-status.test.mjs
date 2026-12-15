import test from 'node:test';
import assert from 'node:assert/strict';
import {loadModule} from './support/load-typescript.mjs';

function status(access,{legacy=false,fail=false}={}){
  return loadModule('../src/lib/account-status.ts',{
    'server-only':{},
    '@/lib/access':{isApprovedOperator:()=>legacy},
    '@/lib/customer-access':{getOperatorAccess:async()=>{if(fail)throw new Error('database');return access;}},
    '@/lib/voice-responses':{voiceJson:(body,status)=>new Response(JSON.stringify(body),{status})},
  });
}

test('only a suspended customer is reported as suspended, with the review note',async()=>{
  assert.deepEqual(await status({status:'suspended',reviewNote:'Payment dispute'}).accountSuspension('user_a'),{suspended:true,note:'Payment dispute'});
  for(const value of ['approved','pending','rejected',null])assert.equal((await status(value&&{status:value,reviewNote:''}).accountSuspension('user_a')).suspended,false);
});

test('configured pilot operators and signed-out callers are never treated as suspended',async()=>{
  assert.equal((await status({status:'suspended',reviewNote:''},{legacy:true}).accountSuspension('user_a')).suspended,false);
  assert.equal((await status({status:'suspended',reviewNote:''}).accountSuspension(null)).suspended,false);
});

test('a storage failure does not lock out an account by itself',async()=>{
  assert.equal((await status(null,{fail:true}).accountSuspension('user_a')).suspended,false);
});

test('suspended accounts get a 403 from setup endpoints; others pass through',async()=>{
  const blocked=await status({status:'suspended',reviewNote:''}).suspendedResponse('user_a');
  assert.equal(blocked.status,403);assert.equal((await blocked.json()).suspended,true);
  assert.equal(await status({status:'approved',reviewNote:''}).suspendedResponse('user_a'),null);
});
