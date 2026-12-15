import test from 'node:test';
import assert from 'node:assert/strict';
import {loadModule} from './support/load-typescript.mjs';

function status({legacy=false,identities=[],access=null,trial=null,paid=0,fail=false}={}){
  return loadModule('../src/lib/onboarding-status.ts',{
    'server-only':{},
    '@/lib/access':{isApprovedOperator:()=>legacy},
    '@/lib/customer-access':{getOperatorAccess:async()=>access},
    '@/lib/number-store':{listCallerIdentities:async()=>{if(fail)throw new Error('database');return identities;}},
    '@/lib/trial-credit':{trialState:async()=>trial},
    '@/lib/review-db':{reviewDatabase:()=>({query:async()=>({rowCount:paid})})},
  }).onboardingComplete('user_a');
}
const active=[{status:'active'}];

test('configured owner operators never need onboarding',async()=>assert.equal(await status({legacy:true}),true));

test('setup stays open until a phone number is verified, whatever else exists',async()=>{
  assert.equal(await status(),false);
  assert.equal(await status({identities:[{status:'pending'}],access:{status:'approved'},trial:{},paid:1}),false);
});

test('a verified account is complete once approved, trialling or paid',async()=>{
  assert.equal(await status({identities:active,access:{status:'approved'}}),true);
  assert.equal(await status({identities:active,trial:{creditMicro:1}}),true);
  assert.equal(await status({identities:active,paid:1}),true);
});

test('a verified account with nothing activated still sees the remaining steps',async()=>{
  assert.equal(await status({identities:active,access:{status:'pending'}}),false);
});

test('a lookup failure leaves onboarding reachable',async()=>assert.equal(await status({fail:true}),false));
