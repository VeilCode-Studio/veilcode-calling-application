import assert from 'node:assert/strict';
import test from 'node:test';
import {loadModule} from './support/load-typescript.mjs';
const config=loadModule('../src/lib/inbound-config.ts',{'server-only':{},'@/lib/access':{isApprovedOperator:id=>id==='user_owner'}});
test('inbound routing fails closed and rejects ambiguous or unapproved assignments',()=>{
  const old={enabled:process.env.TWILIO_INBOUND_ENABLED,routes:process.env.TWILIO_INBOUND_ROUTES};
  try{
    process.env.TWILIO_INBOUND_ENABLED='false';process.env.TWILIO_INBOUND_ROUTES='invalid';assert.deepEqual(config.inboundRoutes(),[]);
    process.env.TWILIO_INBOUND_ENABLED='true';
    const route={number:'+442079460123',operatorId:'user_owner'};
    process.env.TWILIO_INBOUND_ROUTES=JSON.stringify([route]);assert.deepEqual(config.inboundRoutes(),[route]);
    for(const routes of [[route,route],[{...route,operatorId:'user_customer'}],[{...route,number:'123'}],{}]){
      process.env.TWILIO_INBOUND_ROUTES=JSON.stringify(routes);assert.throws(()=>config.inboundRoutes());
    }
  }finally{for(const [key,value] of [['TWILIO_INBOUND_ENABLED',old.enabled],['TWILIO_INBOUND_ROUTES',old.routes]]){if(value===undefined)delete process.env[key];else process.env[key]=value;}}
});
test('inbound endpoint rejects invalid signatures before accessing provider or storage',async()=>{
  const route=loadModule('../src/app/api/voice/inbound/route.ts',{'@/lib/agent-calls':{connectAgent:async()=>false},'@/lib/customer-inbound-store':{},'twilio':{},'@/lib/voice-webhook':{verifiedVoiceWebhook:async()=>null},'@/lib/inbound-config':{},'@/lib/voice-service':{},'@/lib/review-store':{},'@/lib/review-validation':{callSidPattern:/^CA[a-f0-9]{32}$/}});
  assert.equal((await route.POST(new Request('https://example.com'))).status,403);
});
test('incoming outcome rejects invalid status and duration before storage',async()=>{
  for(const patch of [{DialCallStatus:'in-progress'},{DialCallDuration:'-1'},{DialCallDuration:'NaN'}]){
    const route=loadModule('../src/app/api/voice/inbound/result/route.ts',{'@/lib/agent-calls':{connectAgent:async()=>false},'@/lib/voicemail-prompt':{},'twilio':{},'next/server':{},'@/lib/voicemail-store':{},'@/lib/voice-service':{},'@/lib/voice-webhook':{verifiedVoiceWebhook:async()=>({CallSid:'CA'+'a'.repeat(32),DialCallStatus:'completed',DialCallDuration:'30',...patch})},'@/lib/review-db':{},'@/lib/review-validation':{callSidPattern:/^CA[a-f0-9]{32}$/},'@/lib/call-cost-service':{}});
    assert.equal((await route.POST(new Request('https://example.com'))).status,400);
  }
});
test('verified incoming call records its owner and rings only the mapped receive identity',async()=>{
  const account=process.env.TWILIO_ACCOUNT_SID;
  process.env.TWILIO_ACCOUNT_SID='ACtest';
  try{
    const sid='CA'+'a'.repeat(32),number='+442079460123';let saved,target;
    class VoiceResponse{dial(){return {client:(_options,identity)=>{target=identity;return {parameter:()=>{}};}};}toString(){return '<Response/>';}}
    const route=loadModule('../src/app/api/voice/inbound/route.ts',{'@/lib/agent-calls':{connectAgent:async()=>false},'@/lib/customer-inbound-store':{},'twilio':{twiml:{VoiceResponse}},'@/lib/voice-webhook':{verifiedVoiceWebhook:async()=>({CallSid:sid,To:number})},'@/lib/inbound-config':{inboundRoutes:()=>[{number,operatorId:'user_owner'}],inboundIdentity:id=>'inbound_'+id},'@/lib/voice-service':{voiceWebhookUrl:path=>'https://example.com'+path,voiceService:()=>({calls:()=>({fetch:async()=>({sid,accountSid:'ACtest',direction:'inbound',to:number,from:'+12125550123',dateCreated:new Date()})}),incomingPhoneNumbers:{list:async()=>[{phoneNumber:number,accountSid:'ACtest',capabilities:{voice:true}}]}})},'@/lib/review-store':{storeCall:async value=>{saved=value;}},'@/lib/review-validation':{callSidPattern:/^CA[a-f0-9]{32}$/}});
    assert.equal((await route.POST(new Request('https://example.com'))).status,200);
    assert.equal(target,'inbound_user_owner');assert.equal(saved.operatorId,'user_owner');assert.equal(saved.direction,'inbound');assert.equal(saved.from,'+12125550123');assert.equal(saved.country,'US');
  }finally{if(account===undefined)delete process.env.TWILIO_ACCOUNT_SID;else process.env.TWILIO_ACCOUNT_SID=account;}
});

test('refreshing an unanswered incoming call cannot classify the parent announcement as an answered conversation',async()=>{
  let saved;
  const parent={direction:'inbound',from:'+61412345678',to:'+442079460123',status:'completed',parentCallSid:null,accountSid:process.env.TWILIO_ACCOUNT_SID,dateCreated:new Date()};
  const calls=Object.assign(()=>({fetch:async()=>parent}),{list:async()=>[]});
  const service=loadModule('../src/lib/review-service.ts',{'server-only':{},'@/lib/voice-service':{voiceService:()=>({calls})},'@/lib/review-store':{
    getReview:async()=>({...parent,direction:'inbound',status:'no-answer',duration:0}),storeCall:async call=>{saved=call;},
  }});
  await service.ownedProviderCall('CA'+'a'.repeat(32),'user_owner');
  assert.equal(saved.status,'no-answer');assert.equal(saved.country,'AU');assert.equal(saved.duration,0);
});

test('terminal incoming roots finish unresolved history without inventing an answered conversation',async()=>{
 for(const [status,expected] of [['ringing','no-answer'],['in-progress','completed']]){
  let saved;const parent={direction:'inbound',from:'+61412345678',to:'+442079460123',status:'completed',parentCallSid:null,accountSid:process.env.TWILIO_ACCOUNT_SID,dateCreated:new Date()};const calls=Object.assign(()=>({fetch:async()=>parent}),{list:async()=>[]});
  const service=loadModule('../src/lib/review-service.ts',{'server-only':{},'@/lib/voice-service':{voiceService:()=>({calls})},'@/lib/review-store':{getReview:async()=>({...parent,status,duration:0}),storeCall:async value=>{saved=value;}}});await service.ownedProviderCall('CA'+'a'.repeat(32),'user_owner');assert.equal(saved.status,expected);
 }
});
