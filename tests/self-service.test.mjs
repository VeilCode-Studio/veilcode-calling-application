import assert from 'node:assert/strict';
import test from 'node:test';
import {loadModule} from './support/load-typescript.mjs';
const config=loadModule('../src/lib/billing-config.ts',{'server-only':{},'@/lib/stripe-config':{getStripeMode:()=>'live'}});
const values=loadModule('../src/lib/self-service-values.ts');
const base={'@/lib/launch-controls':{launchControls:async()=>({self_service:false,trials:false,new_numbers:false}),requireLaunchFeature:async()=>{}},'server-only':{},'@/lib/billing-config':config,'@/lib/review-db':{},'@/lib/pilot-store':{},'@/lib/customer-access':{},'@/lib/billing-store':{},'@/lib/number-store':{},'@/lib/access':{},'@/lib/number-validation':{},'@/lib/number-service':{},'@/lib/trial-credit':{},'@/lib/self-service-values':values};
test('self-service is opt-in and preserves exact published rates',()=>{
 const offer={rates:{'+442079460124':{GB_MOBILE:{rateMicro:90000,feeMicro:10000}},'+447512345678':{GB_MOBILE:{rateMicro:110000,feeMicro:4000}}}};
 assert.equal(values.selfServiceEnabled(offer),false);
 assert.equal(values.standardCallingPrice(offer,'+256750123456','GB_MOBILE'),undefined);
 offer.selfServe=true;
 assert.deepEqual(values.standardCallingPrice(offer,'+256750123456','GB_MOBILE'),{rateMicro:110000,feeMicro:10000});
 assert.deepEqual(values.standardCallingPrice(offer,'+442079460124','GB_MOBILE'),{rateMicro:90000,feeMicro:10000});
 assert.equal(values.standardCallingPrice(offer,'+256750123456','AU_MOBILE'),undefined);
});
test('unverified, locked and banned signups cannot use automatic activation',async()=>{
 for(const change of [{banned:true},{locked:true},{primaryEmailAddressId:'other'},{emailAddresses:[{id:'email',verification:{status:'unverified'}}]}]){
  const user={primaryEmailAddressId:'email',emailAddresses:[{id:'email',emailAddress:'test@example.invalid',verification:{status:'verified'}}],...change};
  const service=loadModule('../src/lib/self-service.ts',{...base,'@clerk/nextjs/server':{clerkClient:async()=>({users:{getUser:async()=>user}})}});
  await assert.rejects(service.verifiedSignupIdentity('fixture'),error=>error.status===403);
 }
});
test('a missing commercial release blocks trial credit before identity, database or provider side effects',async()=>{
 for(const active of [null,{config:{},providerAccountSid:'ACfixture'},{config:{selfServe:true},providerAccountSid:'other'}]){
  const service=loadModule('../src/lib/self-service.ts',{...base,'@clerk/nextjs/server':{},'@/lib/billing-config':{...config,liveBillingEnabled:()=>true},'@/lib/pilot-store':{pilotControl:async()=>({paused:false,active})}});
  await assert.rejects(service.startCreditTrial('fixture',{}),error=>error.status===409);
 }
});

test('the owner phone-setup switch blocks before identity and provider work',async()=>{
 const service=loadModule('../src/lib/self-service.ts',{...base,'@clerk/nextjs/server':{},'@/lib/launch-controls':{requireLaunchFeature:async feature=>{assert.equal(feature,'self_service');throw new config.BillingError('Phone setup paused',409);}}});
 await assert.rejects(service.startSelfService('fixture',{}),error=>error.status===409);
});

test('an enabled setup switch allows phone verification without a paid commercial offer',async()=>{
 const writes=[];const phone='+256772123456';
 const service=loadModule('../src/lib/self-service.ts',{...base,'@clerk/nextjs/server':{clerkClient:async()=>({users:{getUser:async()=>({primaryEmailAddressId:'email',emailAddresses:[{id:'email',emailAddress:'fixture@example.invalid',verification:{status:'verified'}}]})}})},'@/lib/pilot-store':{pilotControl:()=>{throw Error('A paid offer must not be read during phone setup');}},'@/lib/number-validation':loadModule('../src/lib/number-validation.ts'),'@/lib/number-service':{numberVerificationEnabled:()=>true,assertNotConfiguredNumber:()=>{}},'@/lib/number-store':{getBusinessProfile:async()=>({}),listCallerIdentities:async()=>[{number:phone,status:'active'}]},'@/lib/customer-access':{billingTransaction:run=>run({query:async sql=>{writes.push(sql);return sql.startsWith('SELECT')?{rows:[{status:'approved'}]}:{rows:[]};}})}});
 assert.deepEqual(await service.startSelfService('fixture',{name:'Fixture',country:'UG',phone,consent:true}),{verified:true});assert.ok(writes.length);
});
test('automatic access never reopens rejected or suspended accounts',async()=>{
 for(const status of ['rejected','suspended']){
  const queries=[];
  const service=loadModule('../src/lib/self-service.ts',{...base,'@clerk/nextjs/server':{},'@/lib/customer-access':{billingTransaction:run=>run({query:async sql=>{queries.push(sql);return {rows:sql.startsWith('SELECT')?[{status}]:[]};}})}});
  await assert.rejects(service.activateEligibleAccount('fixture'),error=>error.status===403);
  assert.match(queries[0],/WHERE veilcall_operator_access.status='pending'/);
  assert.equal(queries.some(sql=>sql.includes('INSERT INTO veilcall_access_audit')),false);
 }
});
test('trial funding requires live unrestricted wallet and unexpired grant; paid subscription rules remain',async()=>{
 let valid=true;const trial=loadModule('../src/lib/trial-credit.ts',{'server-only':{},'@/lib/billing-config':config,'@/lib/review-db':{}});
 const client={query:async()=>({rows:[{valid,availableMicro:0}]})},wallet={id:'fixture',mode:'live',blocked:false,subscriptionStatus:'none'};
 await trial.assertCallFunding(client,wallet,'trial'); // All remaining credit may already be held.
 valid=false;await assert.rejects(trial.assertCallFunding(client,wallet,'trial'),error=>error.status===402);
 for(const changes of [{mode:'test'},{blocked:true}])await assert.rejects(trial.assertCallFunding(client,{...wallet,...changes},'trial'),error=>error.status===403);
 await assert.rejects(trial.assertCallFunding(client,wallet,'paid'),error=>error.status===402);
 await trial.assertCallFunding(client,{...wallet,subscriptionStatus:'active',paidUntil:new Date(Date.now()+86400000).toISOString()},'paid');
});
test('onboarding mutation APIs authenticate before quota, body or business logic',async()=>{
 for(const name of ['start','trial']){
  const route=loadModule(`../src/app/api/onboarding/${name}/route.ts`,{'@/lib/account-status':{suspendedResponse:async()=>null},'@/lib/number-access':{numberOperator:async()=>new Response(null,{status:401})},'@/lib/billing-auth':{},'@/lib/voice-responses':{},'@/lib/self-service':{},'@/lib/request-quota':{}});
  assert.equal((await route.POST(new Request('https://example.invalid',{method:'POST'}))).status,401);
 }
});

test('trial settlement releases only promotional holds once, including after grant expiry',async()=>{
 const account={id:'account',mode:'live',operatorId:'fixture',balanceMicro:4000000,heldMicro:0};
 const reservation={id:'reservation',accountId:'account',operatorId:'fixture',mode:'live',funding:'trial',direction:'outbound',callSid:'parent',route:'AU_MOBILE',rateMicro:180000,feeMicro:10000,heldMicro:550000};
 let settled=false,held=550000,used=0,entries=0;const queries=[];
 const client={query:async(sql,args)=>{queries.push(sql);
  if(sql.includes('JOIN veilcall_billing_accounts'))return {rows:[reservation]};
  if(sql.includes('FROM veilcall_billing_accounts'))return {rows:[account]};
  if(sql.startsWith('SELECT status'))return {rows:[{status:settled?'settled':'active'}]};
  if(sql.startsWith('UPDATE veilcall_calls'))return {rowCount:1};
  if(sql.startsWith('UPDATE veilcall_trial_grants')){held-=args[1];used+=args[2];return {rowCount:1};}
  if(sql.startsWith('INSERT INTO veilcall_trial_usage')){entries++;return {rowCount:1};}
  if(sql.startsWith("UPDATE veilcall_call_reservations SET status='settled'")){settled=true;return {rowCount:1};}
  throw Error('Unexpected mutation: '+sql.slice(0,70));
 }};
 const rates=loadModule('../src/lib/billing-rates.ts',{'server-only':{},'@/lib/billing-config':config});
 const store=loadModule('../src/lib/billing-store.ts',{'server-only':{},'@/lib/billing-config':config,'@/lib/billing-rates':rates,'@/lib/customer-inbound-proof':{},'@/lib/review-db':{reviewDatabase:()=>client},'@/lib/customer-access':{billingTransaction:run=>run(client)}});
 const proof={source:'twilio-api',child:{sid:'child',status:'completed',duration:'61'}};
 await store.settleBillingReservation('reservation','parent',61,'child',proof);
 await store.settleBillingReservation('reservation','parent',61,'child',proof);
 assert.equal(held,0);assert.equal(used,370000);assert.equal(entries,1);assert.equal(account.balanceMicro,4000000);assert.equal(account.heldMicro,0);
 assert.equal(queries.some(sql=>sql.includes('INSERT INTO veilcall_billing_ledger')),false);
 assert.equal(queries.some(sql=>sql.includes('UPDATE veilcall_billing_accounts')),false);
});

test('expired unused permits return funds to their original purchased or trial bucket',async()=>{
 const updates=[];const client={query:async(sql,args)=>{if(sql.startsWith('UPDATE veilcall_call_reservations'))return {rows:[{funding:'trial',heldMicro:550000},{funding:'paid',heldMicro:910000}]};updates.push({sql,args});return {rowCount:1};}};
 const store=loadModule('../src/lib/billing-store.ts',{'server-only':{},'@/lib/billing-config':config,'@/lib/billing-rates':{},'@/lib/customer-inbound-proof':{},'@/lib/review-db':{},'@/lib/customer-access':{}});
 await store.expireUnusedReservations(client,'account');
 assert.equal(updates.length,2);
 assert.match(updates[0].sql,/UPDATE veilcall_trial_grants/);assert.equal(updates[0].args[1],550000);
 assert.match(updates[1].sql,/UPDATE veilcall_billing_accounts/);assert.equal(updates[1].args[1],910000);
});
