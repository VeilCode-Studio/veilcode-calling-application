import assert from 'node:assert/strict';
import test from 'node:test';
import {loadModule} from './support/load-typescript.mjs';
const json=(data,status=200)=>Response.json(data,{status});
test('quota responses provide a useful retry duration and never allow requests during storage failure',async()=>{
 let allowed=true,failed=false;const calls=[];
 const limits=loadModule('../src/lib/request-quota.ts',{'server-only':{},'@/lib/review-db':{reviewDatabase:()=>({query:async(sql,args)=>{calls.push(args);if(failed)throw new Error('database');return {rows:[{allowed,retryAfter:42}]};}})},'@/lib/voice-responses':{voiceJson:json}});
 assert.equal(await limits.requestQuota('operator-a','checkout'),null);assert.deepEqual(calls[0],['operator-a','checkout',10,600]);
 allowed=false;const denied=await limits.requestQuota('operator-a','checkout');assert.equal(denied.status,429);assert.equal(denied.headers.get('Retry-After'),'42');assert.match((await denied.json()).error,/42 seconds/);
 failed=true;assert.equal((await limits.requestQuota('operator-a','checkout')).status,503);
});
test('throttled checkout and number verification do not parse a body or call an external provider',async()=>{
 for(const [path,authName,serviceName,serviceMethod] of [['billing/checkout','billingOperator','@/lib/billing-service','startBillingCheckout'],['onboarding/numbers/[requestId]/verify','numberOperator','@/lib/number-service','startNumberVerification']]){
  let provider=0,bodies=0;const denied=Response.json({error:'Wait'},{status:429,headers:{'Retry-After':'60'}});
  const route=loadModule('../src/app/api/'+path+'/route.ts',{'@/lib/account-status':{suspendedResponse:async()=>null},'@/lib/request-quota':{requestQuota:async user=>{assert.equal(user,'operator-a');return denied;}},'@/lib/billing-auth':{[authName]:async()=>({userId:'operator-a'}),billingBody:async()=>{bodies++;},billingApiError:()=>{}},'@/lib/number-access':{[authName]:async()=>({userId:'operator-a'}),numberBody:async()=>{bodies++;},numberApiError:()=>{}},'@/lib/number-validation':{numberRequestIdPattern:/^[0-9a-f-]{36}$/},[serviceName]:{[serviceMethod]:async()=>{provider++;}},'@/lib/voice-responses':{voiceJson:json}});
  const response=await route.POST(new Request('https://example.test/api/'+path,{method:'POST'}),{params:Promise.resolve({requestId:'11111111-1111-4111-8111-111111111111'})});assert.equal(response.status,429);assert.equal(provider+bodies,0);
 }
});
