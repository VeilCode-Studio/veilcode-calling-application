import assert from 'node:assert/strict';
import test from 'node:test';
import twilio from 'twilio';
import {loadModule} from './support/load-typescript.mjs';
const evidence=loadModule('../src/lib/twilio-settlement-proof.ts',{'server-only':{}}),proofs=loadModule('../src/lib/customer-inbound-proof.ts',{'server-only':{},'@/lib/twilio-settlement-proof':evidence});
const account='AC'+'a'.repeat(32),parent='CA'+'a'.repeat(32),child='CA'+'b'.repeat(32),number='+442079460123',caller='+61412345678';
const reservation={direction:'inbound',mode:'live',operatorId:'user_fixture',callSid:parent,to:number,from:caller};
const proof=()=>({source:'twilio-api',accountSid:account,parent:{sid:parent,accountSid:account,parentCallSid:null,from:caller,to:number,direction:'inbound',status:'completed',duration:'125'},child:{sid:child,accountSid:account,parentCallSid:parent,from:caller,to:'client:inbound_user_fixture',direction:'outbound-dial',status:'completed',duration:'120'}});
test('incoming settlement charges the canonical phone leg while binding the browser recipient and caller',()=>{
 assert.equal(proofs.incomingSettlementSeconds(reservation,account,proof()),125);
 for(const change of [p=>p.parent.to='+442079460124',p=>p.parent.from='+61412345679',p=>p.child.to='client:inbound_other',p=>p.child.accountSid='foreign',p=>p.child.parentCallSid=child,p=>p.parent.parentCallSid=child]){const value=proof();change(value);assert.throws(()=>proofs.incomingSettlementSeconds(reservation,account,value),error=>error.review&&error.reason==='provider-mismatch');}
 for(const value of [null,'','-1','1.5',125]){const row=proof();row.parent.duration=value;assert.throws(()=>proofs.incomingSettlementSeconds(reservation,account,row));}
 assert.throws(()=>proofs.incomingSettlementSeconds({...reservation,mode:'test'},account,proof()));
});
test('missing incoming browser legs never invent a free completed call; canonical unanswered roots can settle zero',()=>{
 const value=proof();value.child=null;assert.throws(()=>proofs.incomingSettlementSeconds(reservation,account,value),error=>error.reason==='provider-pending');
 value.parent.status='no-answer';value.parent.duration=null;assert.equal(proofs.incomingSettlementSeconds(reservation,account,value),0);
 value.parent.status='in-progress';assert.throws(()=>proofs.incomingSettlementSeconds(reservation,account,value));
 const impossible=proof();impossible.child.duration='126';assert.throws(()=>proofs.incomingSettlementSeconds(reservation,account,impossible),error=>error.reason==='duration-invalid');
});
test('incoming supplier floor requires an exact USD phone tariff and includes browser, recording and storage costs',()=>{
 class BillingError extends Error{}
 const values=loadModule('../src/lib/rate-draft-values.ts',{'@/lib/rate-draft-types':loadModule('../src/lib/rate-draft-types.ts')});
 const pricing=loadModule('../src/lib/customer-inbound-pricing.ts',{'server-only':{},'@/lib/billing-config':{BillingError},'@/lib/rate-draft-values':values});
 assert.equal(pricing.incomingCostFloor({destinationNumber:number,priceUnit:'USD',inboundCallPrice:{currentPrice:'0.01'}},number),17000);
 for(const snapshot of [{destinationNumber:number,priceUnit:'GBP',inboundCallPrice:{currentPrice:'0.01'}},{destinationNumber:caller,priceUnit:'USD',inboundCallPrice:{currentPrice:'0.01'}},{destinationNumber:number,priceUnit:'USD',inboundCallPrice:null},{destinationNumber:number,priceUnit:'USD',inboundCallPrice:{currentPrice:'NaN'}}])assert.throws(()=>pricing.incomingCostFloor(snapshot,number));
});
test('customer inbound route reserves before dialing and refuses unfunded attempts without a browser leg',async()=>{
 const old=process.env.TWILIO_ACCOUNT_SID;process.env.TWILIO_ACCOUNT_SID=account;
 try{for(const allowed of [true,false]){let reserved=0;const route=loadModule('../src/app/api/voice/inbound/route.ts',{'@/lib/agent-calls':{connectAgent:async()=>{throw new Error('Customer calls never reach an agent.');}},'twilio':twilio,'@/lib/customer-inbound-store':{customerInboundRoute:async()=>({number,operatorId:'user_fixture',providerSid:'PN'+'a'.repeat(32)}),reserveIncomingCall:async()=>{reserved++;if(!allowed)throw new Error('Unfunded');return {talkSeconds:240,maxSeconds:300,rateMicro:60000};}},'@/lib/voice-webhook':{verifiedVoiceWebhook:async()=>({CallSid:parent,To:number})},'@/lib/inbound-config':{inboundRoutes:()=>[],inboundIdentity:user=>'inbound_'+user},'@/lib/voice-service':{voiceWebhookUrl:path=>'https://app.test'+path,voiceService:()=>({calls:()=>({fetch:async()=>({...proof().parent,dateCreated:new Date()})}),incomingPhoneNumbers:{list:async()=>[{sid:'PN'+'a'.repeat(32),accountSid:account,phoneNumber:number,capabilities:{voice:true}}]}})},'@/lib/review-store':{storeCall:async()=>{throw new Error('Legacy storage must not be used');}},'@/lib/review-validation':{callSidPattern:/^CA[0-9a-f]{32}$/}});
 const response=await route.POST(new Request('https://app.test/api/voice/inbound',{method:'POST'})),xml=await response.text();assert.equal(reserved,1);assert.equal(xml.includes('<Dial'),allowed);if(allowed){assert.match(xml,/timeLimit="240"/);assert.match(xml,/inbound_user_fixture/);assert.match(xml,/IncomingRateMicro/);assert.match(xml,/customer-result/);assert.doesNotMatch(xml,/<Record /);}else assert.match(xml,/<Reject/);
 }}finally{if(old===undefined)delete process.env.TWILIO_ACCOUNT_SID;else process.env.TWILIO_ACCOUNT_SID=old;}
});
test('incoming settings cannot choose another account; owner provider checks reject ordinary sessions before network work',async()=>{
 const json=(data,status=200)=>Response.json(data,{status});let writes=0,provider=0;
 const deps={'@/lib/number-access':{numberOperator:async(_request,admin)=>admin?json({error:'Denied'},403):{userId:'session-user'},numberBody:request=>request.json()},'@/lib/access':{isApprovedOperator:()=>false},'@/lib/billing-auth':{billingApiError:()=>json({error:'failed'},503)},'@/lib/billing-config':{},'@/lib/voice-responses':{voiceJson:json},'@/lib/request-quota':{requestQuota:async()=>null},'@/lib/customer-inbound-types':loadModule('../src/lib/customer-inbound-types.ts'),'@/lib/customer-inbound-store':{acceptIncomingRate:async owner=>{assert.equal(owner,'session-user');writes++;}},'@/lib/customer-inbound-provider':{checkIncomingProvider:async()=>{provider++;}},'@/lib/rate-draft-values':{}};
 const user=loadModule('../src/app/api/voice/inbound/customer/route.ts',deps),admin=loadModule('../src/app/api/admin/inbound/route.ts',deps);
 const request=body=>new Request('https://app.test/api/incoming',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
 assert.equal((await user.PUT(request({number,rateId:'11111111-1111-4111-8111-111111111111',enabled:true,consent:true,operatorId:'other'}))).status,400);assert.equal(writes,0);
 assert.equal((await admin.POST(request({number,action:'check'}))).status,403);assert.equal(provider,0);
});

test('provider verification invalidates an unsafe cached setup and never trusts a different number binding',async()=>{
 class BillingError extends Error{constructor(message,status=400){super(message);this.status=status;}}
 const sid='PN'+'a'.repeat(32),queries=[];let mismatch=false;
 const store=loadModule('../src/lib/customer-inbound-provider.ts',{'server-only':{},'@/lib/review-db':{reviewDatabase:()=>({query:async(sql,args)=>{queries.push({sql,args});return {rows:sql.startsWith('SELECT provider_sid')?[{provider_sid:sid,account_sid:account}]:[]};}})},'@/lib/voice-service':{voiceWebhookUrl:path=>'https://app.test'+path,voiceService:()=>({incomingPhoneNumbers:()=>({fetch:async()=>({sid,accountSid:account,phoneNumber:mismatch?caller:number,capabilities:{voice:true},voiceUrl:'https://app.test/api/voice/inbound',voiceMethod:'POST',voiceFallbackUrl:''})}),pricing:{v2:{voice:{numbers:()=>({fetch:async()=>({})})}}}})},'@/lib/billing-config':{BillingError},'@/lib/customer-inbound-pricing':{incomingCostFloor:()=>17000}});
 assert.equal((await store.checkIncomingProvider(number)).floorMicro,17000);assert.ok(queries.some(row=>row.sql.startsWith('INSERT INTO veilcall_inbound_costs')));
 mismatch=true;await assert.rejects(store.checkIncomingProvider(number),error=>error.status===409);assert.ok(queries.at(-1).sql.startsWith('UPDATE veilcall_inbound_costs SET valid=false'));
});
test('incoming customer tokens include only current accepted ready numbers and cannot bypass subscription access',async()=>{
 let granted,paid=false,identity;class Token{constructor(_account,_key,_secret,options){identity=options.identity;}addGrant(grant){granted=grant;}toJwt(){return 'fixture';}}Token.VoiceGrant=class{constructor(options){Object.assign(this,options);}};
 const rows=[{number,enabled:true,offerCurrent:true,paused:false,rateId:'current',acceptedRateId:'current',costReady:true,rateMicro:60000,floorMicro:17000},{number:caller,enabled:true,offerCurrent:true,paused:true,rateId:'current',acceptedRateId:'current',costReady:true,rateMicro:60000,floorMicro:17000},{number:'+442079460124',enabled:true,offerCurrent:true,paused:false,rateId:'new',acceptedRateId:'old',costReady:true,rateMicro:60000,floorMicro:17000}];
 const route=loadModule('../src/app/api/voice/inbound/token/route.ts',{'@clerk/nextjs/server':{auth:async()=>({userId:'user_fixture'})},twilio:{jwt:{AccessToken:Token}},'@/lib/customer-inbound-store':{listCustomerInbound:async owner=>{assert.equal(owner,'user_fixture');return {items:rows};}},'@/lib/access':{isApprovedOperator:()=>false},'@/lib/billing-call-access':{requireRealCallingAccess:async()=>{if(!paid)throw new Error('Unpaid');}},'@/lib/request-quota':{requestQuota:async()=>null},'@/lib/inbound-config':{inboundRoutes:()=>[],inboundIdentity:id=>'inbound_'+id},'@/lib/voice-config':{getVoiceConfig:()=>({})},'@/lib/voice-responses':{voiceJson:(data,status=200)=>Response.json(data,{status})}});
 const old=process.env.TWILIO_INBOUND_ENABLED;process.env.TWILIO_INBOUND_ENABLED='true';try{assert.equal((await route.GET()).status,503);paid=true;const response=await route.GET();assert.equal(response.status,200);assert.deepEqual((await response.json()).numbers,[number]);assert.equal(identity,'inbound_user_fixture');assert.equal(granted.incomingAllow,true);assert.equal(granted.outgoingApplicationSid,undefined);}finally{if(old===undefined)delete process.env.TWILIO_INBOUND_ENABLED;else process.env.TWILIO_INBOUND_ENABLED=old;}
});
