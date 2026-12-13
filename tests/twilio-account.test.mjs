import assert from 'node:assert/strict';
import test from 'node:test';
import {loadModule} from './support/load-typescript.mjs';
const account='ACfixture';
const period=new Date().toISOString().slice(0,7);
function fixture({balance={accountSid:account,balance:'16.79075',currency:'USD'},rows=[],balanceFail=false,usageFail=false}={}){
 let calls=0,query;
 const service=loadModule('../src/lib/twilio-account-service.ts',{'server-only':{},'@/lib/voice-service':{voiceService:()=>({balance:{fetch:async()=>{calls++;if(balanceFail)throw new Error('provider secret');return balance;}},usage:{records:{list:async options=>{query=options;if(usageFail)throw new Error('provider secret');return rows;}}}})}});
 return {...service,calls:()=>calls,query:()=>query};
}
async function withAccount(run){const old=process.env.TWILIO_ACCOUNT_SID;process.env.TWILIO_ACCOUNT_SID=account;try{await run();}finally{if(old===undefined)delete process.env.TWILIO_ACCOUNT_SID;else process.env.TWILIO_ACCOUNT_SID=old;}}
const row=(category,price)=>({accountSid:account,category,description:category,price,priceUnit:'usd',usage:'1',usageUnit:'units'});
test('account usage months are bounded, calendar-valid and UTC based',()=>{
 const {accountUsageMonth}=fixture(),now=new Date('2026-12-13T00:00:00Z');
 assert.equal(accountUsageMonth(null,now),'2026-12');assert.equal(accountUsageMonth('2025-01',now),'2025-01');
 for(const value of ['2026-13','2026-00','2027-01','2024-12','26-12','2026-12-01'])assert.equal(accountUsageMonth(value,now),null);
});
test('account balance retains precision, total is authoritative and parent categories do not double count',()=>withAccount(async()=>{
 const f=fixture({rows:[row('phonenumbers','1.15'),row('phonenumbers-local','1.15'),row('recordingstorage','0.00205'),row('totalprice','1.15205')]});
 const report=await f.twilioAccountReport(period);assert.equal(report.balance.amount,'16.79075');assert.equal(report.usage.total,'1.15205');assert.deepEqual(report.usage.categories.map(r=>r.category),['phonenumbers','recordingstorage']);
 await f.twilioAccountReport(period);assert.equal(f.calls(),1);assert.equal(f.query().startDate.toISOString().slice(8,10),'01');
}));
test('missing provider data stays unavailable, never a zero balance',()=>withAccount(async()=>{
 const f=fixture({balance:{accountSid:account,balance:null,currency:'USD'},rows:[row('totalprice',null)]}),report=await f.twilioAccountReport(period);
 assert.equal(report.balance,null);assert.equal(report.usage.total,null);
}));
test('usage outages preserve independently available balance; both outages fail safely',()=>withAccount(async()=>{
 const report=await fixture({usageFail:true}).twilioAccountReport(period);assert.equal(report.balance.amount,'16.79075');assert.equal(report.usage,null);
 await assert.rejects(()=>fixture({usageFail:true,balanceFail:true}).twilioAccountReport(period),/Twilio account unavailable/);
}));
test('foreign account data is not exposed',()=>withAccount(async()=>{
 const report=await fixture({balance:{accountSid:'ACother',balance:'100',currency:'USD'},rows:[{...row('totalprice','100'),accountSid:'ACother'}]}).twilioAccountReport(period);
 assert.equal(report.balance,null);assert.equal(report.usage,null);
}));
test('account reporting authenticates owners before fetching provider data',async()=>{
 for(const status of [401,403]){
   let fetched=false;
   const route=loadModule('../src/app/api/admin/twilio-account/route.ts',{'@/lib/number-access':{numberOperator:async(_request,admin)=>{assert.equal(admin,true);return new Response(null,{status});}},'@/lib/twilio-account-service':{twilioAccountReport:async()=>{fetched=true;}},'@/lib/voice-responses':{}});
   assert.equal((await route.GET(new Request('https://example.com/api/admin/twilio-account'))).status,status);assert.equal(fetched,false);
 }
});
