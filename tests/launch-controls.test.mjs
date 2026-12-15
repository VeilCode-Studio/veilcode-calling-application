import assert from 'node:assert/strict';
import test from 'node:test';
import {loadModule} from './support/load-typescript.mjs';
const config=loadModule('../src/lib/billing-config.ts',{'server-only':{},'@/lib/stripe-config':{getStripeMode:()=>'live'}});
const types=loadModule('../src/lib/launch-control-types.ts');
function store(client){return loadModule('../src/lib/launch-controls.ts',{'server-only':{},'@/lib/launch-control-types':types,'@/lib/billing-config':config,'@/lib/review-db':{reviewDatabase:()=>client},'@/lib/customer-access':{billingTransaction:run=>run(client)}});}
test('closed or missing launch controls fail closed for each new activity',async()=>{
 let state={revision:0,self_service:false,trials:false,new_numbers:false};const lib=store({query:async()=>({rows:state?[state]:[]})});
 for(const feature of types.launchFeatures)await assert.rejects(lib.requireLaunchFeature(feature),e=>e.status===409);
 state.trials=true;await lib.requireLaunchFeature('trials');await assert.rejects(lib.requireLaunchFeature('self_service'),e=>e.status===409);
 state=null;await assert.rejects(lib.launchControls(),e=>e.status===503);
});
test('only known flags and a current revision can be changed and every successful change is audited',async()=>{
 let state={revision:2,self_service:false,trials:false,new_numbers:false};const audit=[];
 const lib=store({query:async(sql,args)=>{
  if(sql.startsWith('UPDATE')){if(args[1]!==state.revision)return {rowCount:0,rows:[]};state={...state,revision:state.revision+1,trials:args[0]};return {rowCount:1,rows:[{revision:state.revision}]};}
  if(sql.startsWith('INSERT')){audit.push(args);return {rowCount:1};}
  return {rows:[state]};
 }});
 for(const body of [{feature:'trials=true;--',enabled:true,revision:2},{feature:'trials',enabled:'true',revision:2},{feature:'trials',enabled:true,revision:2,actor:'other'}])await assert.rejects(lib.changeLaunchControl('owner',body),e=>e.status===400);
 const saved=await lib.changeLaunchControl('owner',{feature:'trials',enabled:true,revision:2});assert.equal(saved.trials,true);assert.equal(saved.self_service,false);assert.equal(saved.new_numbers,false);assert.equal(audit.length,1);assert.equal(audit[0][1],'owner');
 await assert.rejects(lib.changeLaunchControl('owner',{feature:'trials',enabled:false,revision:2}),e=>e.status===409);assert.equal(audit.length,1);
});
test('launch administration requires owner authorization for reads and same-origin writes before parsing',async()=>{
 let touched=false;
 const route=loadModule('../src/app/api/admin/launch-controls/route.ts',{'@/lib/number-access':{numberOperator:async(req,admin)=>{assert.equal(admin,true);return new Response(null,{status:403});},numberBody:()=>{touched=true;}},'@/lib/billing-auth':{},'@/lib/launch-controls':{},'@/lib/voice-responses':{}});
 assert.equal((await route.GET()).status,403);assert.equal((await route.POST(new Request('https://app.invalid',{method:'POST'}))).status,403);assert.equal(touched,false);
});
test('a crafted new-number request cannot bypass the closed switch',async()=>{
 let writes=0;
 const route=loadModule('../src/app/api/onboarding/numbers/route.ts',{'@/lib/account-status':{suspendedResponse:async()=>null},'@/lib/request-quota':{requestQuota:async()=>null},'@/lib/number-access':{numberOperator:async()=>({userId:'customer'}),numberBody:req=>req.json(),numberApiError:()=>new Response(null,{status:503})},'@/lib/number-store':{createNumberRequest:async()=>{writes++;}},'@/lib/number-validation':loadModule('../src/lib/number-validation.ts'),'@/lib/number-service':{},'@/lib/voice-responses':{voiceJson:(body,status=200)=>Response.json(body,{status})},'@/lib/billing-auth':{billingApiError:error=>Response.json({error:error.message},{status:error.status})},'@/lib/launch-controls':{requireLaunchFeature:async feature=>{assert.equal(feature,'new_numbers');throw new config.BillingError('Requests paused',409);}}});
 const res=await route.POST(new Request('https://app.invalid',{method:'POST',body:JSON.stringify({kind:'new',label:'Sales',numberCountry:'GB',details:''})}));assert.equal(res.status,409);assert.equal(writes,0);
});
