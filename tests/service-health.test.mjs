import assert from 'node:assert/strict';
import test from 'node:test';
import {loadModule} from './support/load-typescript.mjs';
const rules=loadModule('../src/lib/service-health-rules.ts'),now=Date.parse('2026-12-13T12:00:00Z'),stamp=new Date(now).toISOString();
const healthy={balance:20,currency:'USD',settlementReview:0,staleSettlements:0,settlementCheck:stamp,settlementFailure:null,reminderCheck:stamp,reminderFailure:null,reminderFailures:0,staleReminders:0,retentionCheck:stamp,retentionFailure:null,overdueDeletions:0,paymentFailures:0};

test('service checks distinguish healthy, unknown and failed jobs without inventing zero balances',()=>{
  assert.ok(rules.serviceChecks(healthy,500,now).every(check=>check.status==='ok'));
  assert.equal(rules.serviceChecks({...healthy,balance:5},500,now)[0].status,'warning');
  assert.equal(rules.serviceChecks({...healthy,balance:null},500,now)[0].status,'unknown');
  assert.equal(rules.serviceChecks({...healthy,currency:'GBP'},500,now)[0].status,'unknown');
  assert.equal(rules.serviceChecks({...healthy,staleReminders:1},500,now).find(check=>check.key==='reminders').status,'warning');
  const checks=rules.serviceChecks({...healthy,settlementReview:1,reminderCheck:new Date(now-21*60000).toISOString(),retentionCheck:new Date(now-37*3600000).toISOString(),paymentFailures:2},500,now);
  assert.ok(checks.slice(1).every(check=>check.status==='warning'));
  assert.match(checks.at(-1).detail,/do not ask customers to pay again/i);
});
test('unchanged incident signatures ignore counter changes, while recovery and new issues change the episode',()=>{
  const first=rules.serviceChecks({...healthy,paymentFailures:1},500,now),more=rules.serviceChecks({...healthy,paymentFailures:3},500,now);
  assert.equal(rules.serviceIssueSignature(first),rules.serviceIssueSignature(more));
  assert.equal(rules.serviceIssueSignature(rules.serviceChecks(healthy,500,now)),'');
  assert.notEqual(rules.serviceIssueSignature(first),rules.serviceIssueSignature(rules.serviceChecks({...healthy,paymentFailures:1,balance:2},500,now)));
});
test('service-health administration authenticates before provider reads and rejects recipient or account overrides',async()=>{
  let reads=0,writes=0;
  const make=(owner,body)=>loadModule('../src/app/api/admin/service-health/route.ts',{
    '@/lib/number-access':{numberOperator:async(_request,admin)=>{assert.equal(admin,true);return owner;},numberBody:async()=>body},
    '@/lib/voice-responses':{voiceJson:(v,status=200)=>Response.json(v,{status})},
    '@/lib/service-health-service':{ownerHealthReport:async id=>{assert.equal(id,'owner');reads++;return {checks:[]};},serviceAlertMailConfig:()=>null},
    '@/lib/service-health-store':{saveOwnerAlertPreference:async()=>{writes++;}},'@/lib/email-recipient':{verifiedOperatorEmail:async()=>null},
  });
  const request=new Request('https://app.test/api/admin/service-health',{method:'PUT'});
  for(const status of [401,403]){const route=make(Response.json({}, {status}),{});assert.equal((await route.GET()).status,status);assert.equal((await route.PUT(request)).status,status);}
  assert.equal(reads,0);assert.equal(writes,0);
  for(const body of [{emailEnabled:false,thresholdCents:99},{emailEnabled:false,thresholdCents:500,to:'foreign@example.invalid'},{emailEnabled:false,thresholdCents:500,operatorId:'other'}])assert.equal((await make({userId:'owner'},body).PUT(request)).status,400);
  assert.equal((await make({userId:'owner'},{emailEnabled:true,thresholdCents:500}).PUT(request)).status,409);assert.equal(writes,0);
  assert.equal((await make({userId:'owner'},{emailEnabled:false,thresholdCents:500}).PUT(request)).status,200);assert.equal(writes,1);
});
test('scheduled service-health checks authenticate before any check or alert work',async()=>{
  let runs=0;
  const route=loadModule('../src/app/api/internal/service-health/route.ts',{'@/lib/customer-inbound-provider':{refreshIncomingProviderChecks:async()=>({checked:0})},'@/lib/request-quota':{cleanupRequestQuotas:async()=>0},'@/lib/github-scheduler-auth':{githubSchedulerAuthorized:async()=>false},'@/lib/service-health-service':{runServiceHealthWorker:async()=>{runs++;}},'@/lib/voice-responses':{voiceJson:(v,status=200)=>Response.json(v,{status})}});
  assert.equal((await route.GET(new Request('https://app.test/api/internal/service-health'))).status,401);assert.equal(runs,0);
});

test('only verified payment-processing failures are tracked; invalid signatures never create operational records',async()=>{
  const writes=[];
  class BillingError extends Error{constructor(message,status=400){super(message);this.status=status;}}
  const make=valid=>loadModule('../src/app/api/billing/webhook/route.ts',{
    '@/lib/billing-auth':{billingApiError:error=>Response.json({error:'Request failed'},{status:error.status??503})},'@/lib/billing-config':{BillingError},
    '@/lib/billing-service':{webhookEvent:()=>{if(!valid)throw new BillingError('Invalid signature',400);return {id:'evt_fixture',type:'invoice.paid',livemode:true};},processBillingEvent:async()=>{throw new Error('Provider temporarily unavailable');}},
    '@/lib/service-health-store':{recordWebhookFailure:async(...args)=>writes.push(args)},
  });
  const request=()=>new Request('https://app.test/api/billing/webhook',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});
  assert.equal((await make(false).POST(request())).status,400);assert.equal(writes.length,0);
  assert.equal((await make(true).POST(request())).status,503);assert.deepEqual(writes,[['live','evt_fixture','invoice.paid']]);
});

test('preview cannot send service emails, and production uses only approved owners and verified recipients',async()=>{
  const previous={...process.env},sent=[],finished=[];
  const mail=loadModule('../src/lib/resend-mail.ts',{'server-only':{}});
  const job={operatorId:'owner',revision:4,leaseToken:'fixture-lease',payload:null};
  const service=loadModule('../src/lib/service-health-service.ts',{'server-only':{},
    '@/lib/voice-service':{voiceService:()=>({balance:{fetch:async()=>({accountSid:'ACfixture',balance:'1.00',currency:'USD'})}})},
    '@/lib/sms-webhook-check':{smsWebhookStatus:async()=>null},'@/lib/automation-webhooks':{automationTarget:()=>null},'@/lib/number-access':{isNumberAdmin:id=>id==='owner'},'@/lib/email-recipient':{verifiedOperatorEmail:async id=>{assert.equal(id,'owner');return 'owner@example.invalid';}},
    '@/lib/resend-mail':{...mail,sendReminderEmail:async(_key,payload,key)=>{sent.push({payload,key});return 'fixture-provider-id';}},'@/lib/service-health-rules':rules,
    '@/lib/service-health-store':{serviceSnapshot:async()=>({...healthy,settlementCheck:new Date().toISOString(),reminderCheck:new Date().toISOString(),retentionCheck:new Date().toISOString()}),ownerAlertPreference:async()=>({emailEnabled:true,thresholdCents:500}),
      claimOwnerAlert:async id=>{assert.equal(id,'owner');return job;},freezeOwnerAlert:async()=>true,finishOwnerAlert:async(_job,result)=>finished.push(result)},
  });
  try{
    Object.assign(process.env,{VERCEL_ENV:'preview',VEILCALL_ADMIN_USER_IDS:'owner,foreign,owner',RESEND_API_KEY:'fixture',RESEND_FROM_EMAIL:'service@example.invalid',NEXT_PUBLIC_SITE_URL:'https://app.test',TWILIO_ACCOUNT_SID:'ACfixture'});
    assert.equal((await service.runServiceHealthWorker()).disabled,true);assert.equal(sent.length,0);
    process.env.VERCEL_ENV='production';assert.equal((await service.runServiceHealthWorker()).accepted,1);
    assert.deepEqual(sent[0].payload.to,['owner@example.invalid']);assert.equal(sent[0].key,'veilcall-service/owner/4');assert.match(sent[0].payload.text,/Twilio account balance/);assert.deepEqual(finished,[{providerId:'fixture-provider-id'}]);
  }finally{for(const key of ['VERCEL_ENV','VEILCALL_ADMIN_USER_IDS','RESEND_API_KEY','RESEND_FROM_EMAIL','NEXT_PUBLIC_SITE_URL','TWILIO_ACCOUNT_SID']){if(previous[key]===undefined)delete process.env[key];else process.env[key]=previous[key];}}
});

test('owners are reminded when incoming texts do not reach VeilCall',()=>{
  const base={...healthy,settlementCheck:stamp,reminderCheck:stamp,retentionCheck:stamp};
  const expected='https://call.example.test/api/messages/inbound';
  const check=webhook=>rules.serviceChecks({...base,smsWebhook:webhook},500,now).find(item=>item.key==='sms-webhook');
  assert.equal(check(null),undefined);
  assert.equal(check({state:'ok',numbers:['+447700900001'],currentHost:null,expected}).status,'ok');
  const elsewhere=check({state:'elsewhere',numbers:['+447700900001'],currentHost:'api.elevenlabs.io',expected});
  assert.equal(elsewhere.status,'unknown');assert.equal(elsewhere.due,'2027-01-18');
  const late=rules.serviceChecks({...base,smsWebhook:{state:'elsewhere',numbers:['+447700900001'],currentHost:'api.elevenlabs.io',expected}},500,Date.parse('2027-01-18T09:00:00Z')).find(item=>item.key==='sms-webhook');
  assert.equal(late.status,'warning');assert.match(elsewhere.detail,/api\.elevenlabs\.io/);assert.match(elsewhere.detail,/call\.example\.test\/api\/messages\/inbound/);
  assert.match(elsewhere.href,/^https:\/\/console\.twilio\.com\//);
  assert.equal(check({state:'unknown',numbers:['+447700900001'],currentHost:null,expected}).status,'unknown');
  assert.equal(check({state:'missing',numbers:[],currentHost:null,expected:null}).status,'warning');
});

test('the n8n launch task is due before the submission and done once configured',()=>{
  const base={...healthy,settlementCheck:stamp,reminderCheck:stamp,retentionCheck:stamp};
  const check=(configured,at=now)=>rules.serviceChecks({...base,automationConfigured:configured},500,at).find(item=>item.key==='automation');
  assert.equal(rules.serviceChecks(base,500,now).find(item=>item.key==='automation'),undefined);
  assert.equal(check(false).status,'unknown');assert.equal(check(false).due,'2027-01-14');
  assert.equal(check(false,Date.parse('2027-01-14T08:00:00Z')).status,'warning');
  assert.equal(check(true).status,'ok');assert.equal(check(true).due,undefined);
});
