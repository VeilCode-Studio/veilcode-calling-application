import assert from 'node:assert/strict';
import test from 'node:test';
import twilio from 'twilio';
import {loadModule} from './support/load-typescript.mjs';
const sid='CA'+'a'.repeat(32),recordingSid='RE'+'b'.repeat(32);
const validation=loadModule('../src/lib/review-validation.ts');
const request=()=>new Request('https://app.test/api/voice/inbound/voicemail',{method:'POST'});

test('voicemail never records without a signed callback, digit 1 and a newly accepted session',async()=>{
  for(const [params,accepted,expected] of [[null,true,false],[{CallSid:sid,Digits:''},true,false],[{CallSid:sid,Digits:'2'},true,false],[{CallSid:sid,Digits:'1'},false,false],[{CallSid:sid,Digits:'1'},true,true]]){
    let acceptedCalls=0;
    const route=loadModule('../src/app/api/voice/inbound/voicemail/route.ts',{'twilio':twilio,'@/lib/voice-webhook':{verifiedVoiceWebhook:async()=>params},'@/lib/review-validation':validation,
      '@/lib/voicemail-store':{voicemailSeconds:60,acceptVoicemail:async value=>{assert.equal(value,sid);acceptedCalls++;return accepted;}},'@/lib/voice-service':{voiceWebhookUrl:path=>'https://app.test'+path}});
    const response=await route.POST(request()),xml=await response.text();assert.equal(xml.includes('<Record '),expected);
    if(expected){assert.match(xml,/maxLength="60"/);assert.match(xml,/finishOnKey="#"/);assert.match(xml,/voicemail\/callback/);}
    if(!params||params.Digits!=='1')assert.equal(acceptedCalls,0);
  }
});
test('unanswered callers hear the purpose, retention period and an explicit choice before any recording',async()=>{
  const prompt=loadModule('../src/lib/voicemail-prompt.ts',{'server-only':{},'@/lib/voicemail-store':{offerVoicemail:async()=>true},'@/lib/voice-service':{voiceWebhookUrl:path=>'https://app.test'+path},'@/lib/review-validation':{retentionDays:()=>30}});
  const route=loadModule('../src/app/api/voice/inbound/result/route.ts',{'@/lib/agent-calls':{connectAgent:async()=>false},'@/lib/voicemail-prompt':prompt,'twilio':twilio,'next/server':{after:()=>{}},'@/lib/voice-webhook':{verifiedVoiceWebhook:async()=>({CallSid:sid,DialCallStatus:'no-answer',DialCallDuration:'0'})},
    '@/lib/review-db':{reviewDatabase:()=>({query:async()=>({rowCount:1,rows:[{operatorId:'user_owner'}]})})},'@/lib/review-validation':validation,'@/lib/call-cost-service':{}});
  const xml=await (await route.POST(request())).text();assert.match(xml,/<Gather /);assert.match(xml,/private voicemail/);assert.match(xml,/30 days, press 1/);assert.doesNotMatch(xml,/<Record /);
});
test('voicemail callbacks ignore supplied media URLs and require canonical call, account, source and stored consent',async()=>{
  for(const patch of [{callSid:'CA'+'c'.repeat(32)},{accountSid:'ACforeign'},{source:'StartCallRecordingAPI'},{valid:false},{}]){
    let writes=0;
    const route=loadModule('../src/app/api/voice/inbound/voicemail/callback/route.ts',{'next/server':{after:()=>{}},'@/lib/voice-webhook':{verifiedVoiceWebhook:async()=>({CallSid:sid,RecordingSid:recordingSid,RecordingUrl:'https://malicious.invalid/audio'})},'@/lib/review-validation':validation,
      '@/lib/voice-service':{voiceService:()=>({recordings:value=>{assert.equal(value,recordingSid);return {fetch:async()=>({sid:recordingSid,callSid:sid,accountSid:process.env.TWILIO_ACCOUNT_SID,source:'RecordVerb',...patch})};}})},
      '@/lib/voicemail-store':{saveVoicemailRecording:async()=>{writes++;return patch.valid!==false;}},'@/lib/call-cost-service':{}});
    const response=await route.POST(request());
    if(patch.callSid||patch.accountSid||patch.source){assert.equal(response.status,403);assert.equal(writes,0);}
    else assert.equal(response.status,patch.valid===false?409:204);
  }
});
test('voicemail settings authenticate before reads or writes and reject account or routing overrides',async()=>{
  let writes=0,reads=0;
  const make=(operator,body)=>loadModule('../src/app/api/voice/inbound/preferences/route.ts',{'@/lib/review-auth':{reviewOperator:async()=>operator,reviewBody:async()=>body},'@/lib/voice-responses':{voiceJson:(v,status=200)=>Response.json(v,{status})},
    '@/lib/voicemail-store':{voicemailAvailable:()=>true,voicemailPreference:async user=>{assert.equal(user,'owner');reads++;return {enabled:false};},saveVoicemailPreference:async(user,enabled)=>{assert.equal(user,'owner');assert.equal(enabled,true);writes++;}}});
  for(const status of [401,403]){const route=make(Response.json({}, {status}),{enabled:true});assert.equal((await route.GET()).status,status);assert.equal((await route.PUT(request())).status,status);}
  assert.equal(reads,0);assert.equal(writes,0);
  for(const body of [null,{enabled:'true'},{enabled:true,operatorId:'other'},{enabled:true,forwardTo:'+123'}])assert.equal((await make({userId:'owner'},body).PUT(request())).status,400);
  assert.equal(writes,0);assert.equal((await make({userId:'owner'},{enabled:true}).PUT(request())).status,200);assert.equal(writes,1);
});
