import test from 'node:test';
import assert from 'node:assert/strict';
import {loadModule} from './support/load-typescript.mjs';
const types=loadModule('../src/lib/data-request-types.ts'),validation=loadModule('../src/lib/data-request-validation.ts');
const id='11111111-1111-4111-8111-111111111111';
test('data requests enforce owner processing, customer withdrawal and completed-work attestation',()=>{
 assert.equal(types.dataRequestTransition('requested','withdrawn',false),true);assert.equal(types.dataRequestTransition('processing','withdrawn',false),false);assert.equal(types.dataRequestTransition('requested','completed',true),false);assert.equal(types.dataRequestTransition('processing','completed',true),true);assert.equal(types.dataRequestTransition('completed','processing',true),false);
 const value={id,revision:1,status:'completed',note:'Secure export delivered',reference:'case-123'};
 assert.equal(validation.dataRequestUpdate(value,true),null);assert.equal(validation.dataRequestUpdate({...value,completedConfirmed:true},true).status,'completed');assert.equal(validation.dataRequestUpdate({...value,completedConfirmed:true}),null);
 assert.equal(validation.dataRequestUpdate({id,revision:1,status:'withdrawn',note:'',reference:''}).status,'withdrawn');assert.equal(validation.dataRequestUpdate({id,revision:1,status:'withdrawn',note:'',reference:'',operatorId:'other'}),null);
 assert.equal(validation.dataRequestUpdate({...value,id:'-'.repeat(36),completedConfirmed:true},true),null);
});
test('data requests scope users to their session and reject forged ownership and non-admin review before storage',async()=>{
 const json=(data,status=200)=>Response.json(data,{status});let reads=0,writes=0,denied=false;
 const deps={'@/lib/number-access':{numberOperator:async(_request,owner)=>owner||denied?json({error:'Denied'},403):{userId:'session-user'},numberBody:request=>request.json(),numberApiError:()=>json({error:'failed'},503)},'@/lib/billing-auth':{billingApiError:()=>json({error:'failed'},503)},'@/lib/request-quota':{requestQuota:async()=>null},'@/lib/data-request-store':{listDataRequests:async owner=>{assert.equal(owner,'session-user');reads++;return {items:[],nextCursor:null};},createDataRequest:async owner=>{assert.equal(owner,'session-user');writes++;}},'@/lib/data-request-validation':validation,'@/lib/contact-validation':{parseContactCursor:()=>undefined},'@/lib/voice-responses':{voiceJson:json}};
 const user=loadModule('../src/app/api/account/data/route.ts',deps),admin=loadModule('../src/app/api/admin/data-requests/route.ts',deps);
 assert.equal((await admin.GET(new Request('https://app.test/api/admin/data-requests'))).status,403);assert.equal(reads,0);
 await user.GET(new Request('https://app.test/api/account/data?operatorId=other'));assert.equal(reads,1);
 const post=body=>user.POST(new Request('https://app.test/api/account/data',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}));
 assert.equal((await post({kind:'deletion',detail:'',acknowledged:true,operatorId:'other'})).status,400);assert.equal(writes,0);
 assert.equal((await post({kind:'export',detail:'',acknowledged:false})).status,400);assert.equal(writes,0);
 assert.equal((await post({kind:'export',detail:'',acknowledged:true})).status,201);assert.equal(writes,1);
 denied=true;assert.equal((await post({kind:'export',detail:'',acknowledged:true})).status,403);assert.equal(writes,1);
});
