import 'server-only';
import {isApprovedOperator} from '@/lib/access';
import {inboundRoutes} from '@/lib/inbound-config';
import {parsePhoneNumberFromString} from 'libphonenumber-js';
import {randomUUID} from 'node:crypto';
import type {PoolClient} from 'pg';
import {reviewDatabase} from '@/lib/review-db';
import {billingTransaction} from '@/lib/customer-access';
import {BillingError,liveBillingEnabled} from '@/lib/billing-config';
import {getBillingAccount,lockBillingAccount,expireUnusedReservations} from '@/lib/billing-store';
import {assertLiveAdmission} from '@/lib/live-calling-store';
import {incomingTermsVersion,type CustomerInboundNumber} from '@/lib/customer-inbound-types';
const numberFields=`i.phone_number AS number,i.operator_id AS "operatorId",i.label,
 (SELECT business_name FROM veilcall_business_profiles p WHERE p.operator_id=i.operator_id) AS "businessName",
 r.id AS "rateId",r.rate_micro AS "rateMicro",COALESCE(c.paused,true) AS paused,COALESCE(c.revision,0) AS revision,
 COALESCE(r.offer_id=(SELECT active_id FROM veilcall_pilot_control WHERE singleton AND NOT paused),false) AS "offerCurrent",
 COALESCE(a.enabled,false) AS enabled,a.rate_id AS "acceptedRateId",f.floor_micro AS "floorMicro",f.checked_at::text AS "checkedAt",
 COALESCE(f.valid AND f.checked_at>now()-interval '1 hour' AND f.account_sid=i.account_sid AND f.provider_sid=i.provider_sid,false) AS "costReady"`;
const joins=`FROM veilcall_caller_identities i LEFT JOIN veilcall_inbound_controls c ON c.phone_number=i.phone_number
 LEFT JOIN veilcall_inbound_rates r ON r.id=c.active_rate_id AND r.operator_id=i.operator_id AND r.provider_sid=i.provider_sid AND r.account_sid=i.account_sid
 LEFT JOIN veilcall_customer_inbound a ON a.phone_number=i.phone_number AND a.operator_id=i.operator_id
 LEFT JOIN veilcall_inbound_costs f ON f.phone_number=i.phone_number`;
export async function listCustomerInbound(operatorId:string|null,after=''){
 const rows=(await reviewDatabase().query<CustomerInboundNumber>(`SELECT ${numberFields} ${joins} WHERE i.status='active' AND i.source='provisioned' AND i.account_sid=$1 AND ($2::text IS NULL OR i.operator_id=$2) AND NOT (i.operator_id=ANY($4::text[])) AND i.phone_number>$3 ORDER BY i.phone_number LIMIT 51`,[process.env.TWILIO_ACCOUNT_SID?.trim(),operatorId,after,(process.env.CLERK_ALLOWED_USER_IDS??'').split(',').map(id=>id.trim()).filter(Boolean)])).rows;
 const items=rows.slice(0,50);return {items,next:rows.length>50?items.at(-1)!.number:null};
}
export async function publishIncomingRate(number:string,actor:string,rateMicro:number,revision:number){
 if(!liveBillingEnabled()||process.env.TWILIO_INBOUND_ENABLED!=='true')throw new BillingError('Live billing and incoming calling must be enabled before publishing.',409);
 if(!Number.isSafeInteger(rateMicro)||rateMicro<1000||rateMicro>5000000)throw new BillingError('Choose a USD rate from 0.001 to 5.00 per minute.');
 await billingTransaction(async client=>{
  const identity=(await client.query(`SELECT operator_id FROM veilcall_caller_identities WHERE phone_number=$1 AND status='active' AND source='provisioned' AND account_sid=$2 FOR SHARE`,[number,process.env.TWILIO_ACCOUNT_SID?.trim()])).rows[0];
  if(!identity||isApprovedOperator(identity.operator_id)||inboundRoutes().some(route=>route.number===number))throw new BillingError('Choose an active provisioned customer number. Legacy owner routes remain separate.',409);
  const release=(await client.query(`SELECT active_id FROM veilcall_pilot_control WHERE singleton AND NOT paused FOR SHARE`)).rows[0];if(!release?.active_id)throw new BillingError('Activate the approved commercial offer first.',409);
  const cost=(await client.query(`SELECT provider_sid,account_sid,floor_micro FROM veilcall_inbound_costs WHERE phone_number=$1 AND valid AND checked_at>now()-interval '1 hour' FOR SHARE`,[number])).rows[0];
  const binding=(await client.query('SELECT provider_sid,account_sid FROM veilcall_caller_identities WHERE phone_number=$1',[number])).rows[0];
  if(!cost||cost.provider_sid!==binding.provider_sid||cost.account_sid!==binding.account_sid||rateMicro<cost.floor_micro)throw new BillingError('Check Twilio setup and choose a price that covers the current supplier cost floor.',409);
  const inserted=await client.query('INSERT INTO veilcall_inbound_controls(phone_number) VALUES($1) ON CONFLICT DO NOTHING RETURNING phone_number',[number]);
  const control=(await client.query('SELECT revision,active_rate_id FROM veilcall_inbound_controls WHERE phone_number=$1 FOR UPDATE',[number])).rows[0];
  if((inserted.rowCount?0:control.revision)!==revision)throw new BillingError('Incoming settings changed. Refresh before publishing.',409);
  const id=randomUUID();await client.query(`INSERT INTO veilcall_inbound_rates(id,operator_id,phone_number,provider_sid,account_sid,offer_id,rate_micro,floor_micro,terms_version,published_by) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,[id,identity.operator_id,number,cost.provider_sid,cost.account_sid,release.active_id,rateMicro,cost.floor_micro,incomingTermsVersion,actor]);
  await client.query('UPDATE veilcall_inbound_controls SET active_rate_id=$2,paused=false,revision=revision+1,updated_at=now() WHERE phone_number=$1',[number,id]);
  await audit(client,number,actor,'publish',id);
 });
}
async function audit(client:PoolClient,number:string,actor:string,action:string,rateId:string|null){await client.query('INSERT INTO veilcall_inbound_audit(id,phone_number,actor_id,action,rate_id) VALUES($1,$2,$3,$4,$5)',[randomUUID(),number,actor,action,rateId]);}
export async function pauseIncomingRate(number:string,actor:string,revision:number){
 await billingTransaction(async client=>{const row=(await client.query('UPDATE veilcall_inbound_controls SET paused=true,revision=revision+1,updated_at=now() WHERE phone_number=$1 AND revision=$2 RETURNING active_rate_id',[number,revision])).rows[0];if(!row)throw new BillingError('Incoming settings changed. Refresh first.',409);await audit(client,number,actor,'pause',row.active_rate_id);});
}
export async function acceptIncomingRate(operatorId:string,number:string,rateId:string,enabled:boolean,consent:boolean){
 await billingTransaction(async client=>{
  const identity=(await client.query(`SELECT 1 FROM veilcall_caller_identities WHERE phone_number=$1 AND operator_id=$2 AND source='provisioned' AND status='active' AND account_sid=$3 FOR SHARE`,[number,operatorId,process.env.TWILIO_ACCOUNT_SID?.trim()])).rowCount;
  if(!identity)throw new BillingError('This incoming number is not assigned to you.',403);
  if(!enabled){const row=(await client.query('UPDATE veilcall_customer_inbound SET enabled=false,updated_at=now() WHERE phone_number=$1 AND operator_id=$2 RETURNING rate_id',[number,operatorId])).rows[0];if(row)await audit(client,number,operatorId,'disable',row.rate_id);return;}
  if(process.env.TWILIO_INBOUND_ENABLED!=='true')throw new BillingError('Incoming service is paused.',409);
  if(consent!==true)throw new BillingError('Accept the incoming rate and automatic calling-credit charges.');
  await client.query('SELECT active_id FROM veilcall_pilot_control WHERE singleton FOR SHARE');
  const rate=await lockedIncomingRate(client,operatorId,number,rateId);await assertLiveAdmission(client,operatorId,number,rate.offer_id);
  const accepted=await client.query(`INSERT INTO veilcall_customer_inbound(phone_number,operator_id,rate_id,enabled,acceptance_version) VALUES($1,$2,$3,true,$4) ON CONFLICT(phone_number) DO UPDATE SET rate_id=$3,enabled=true,accepted_at=now(),acceptance_version=$4,updated_at=now() WHERE veilcall_customer_inbound.operator_id=$2 RETURNING phone_number`,[number,operatorId,rateId,incomingTermsVersion]);
  if(!accepted.rowCount)throw new BillingError('Incoming ownership changed. Refresh your numbers.',409);
  await audit(client,number,operatorId,'accept-enable',rateId);
 });
}
async function lockedIncomingRate(client:PoolClient,operatorId:string,number:string,rateId?:string){
 const row=(await client.query(`SELECT r.* FROM veilcall_inbound_controls c JOIN veilcall_inbound_rates r ON r.id=c.active_rate_id
 JOIN veilcall_inbound_costs f ON f.phone_number=r.phone_number JOIN veilcall_caller_identities i ON i.phone_number=r.phone_number
 WHERE c.phone_number=$1 AND NOT c.paused AND r.operator_id=$2 AND ($3::uuid IS NULL OR r.id=$3) AND i.operator_id=$2 AND i.status='active' AND i.source='provisioned'
 AND i.provider_sid=r.provider_sid AND i.account_sid=r.account_sid AND r.account_sid=$4 AND f.account_sid=r.account_sid AND f.provider_sid=r.provider_sid AND f.valid AND f.checked_at>now()-interval '1 hour' AND r.rate_micro>=f.floor_micro FOR SHARE OF c,i,f`,[number,operatorId,rateId??null,process.env.TWILIO_ACCOUNT_SID?.trim()])).rows[0];
 if(!row)throw new BillingError('Incoming service is paused, unpriced or awaiting a current provider check. Review My phone numbers.',409);return row;
}
export async function customerInboundRoute(number:string){
 if(process.env.TWILIO_INBOUND_ENABLED!=='true'||!liveBillingEnabled())return null;
 return (await reviewDatabase().query<{number:string;operatorId:string;providerSid:string}>(`SELECT i.phone_number AS number,i.operator_id AS "operatorId",i.provider_sid AS "providerSid" ${joins} WHERE i.phone_number=$1 AND i.status='active' AND i.source='provisioned' AND i.account_sid=$2 AND NOT c.paused AND a.enabled AND a.rate_id=r.id AND r.offer_id=(SELECT active_id FROM veilcall_pilot_control WHERE singleton AND NOT paused) AND r.rate_micro>=f.floor_micro AND f.valid AND f.checked_at>now()-interval '1 hour' AND r.account_sid=i.account_sid AND r.provider_sid=i.provider_sid AND f.account_sid=i.account_sid AND f.provider_sid=i.provider_sid`,[number,process.env.TWILIO_ACCOUNT_SID?.trim()])).rows[0]??null;
}
export async function reserveIncomingCall(operatorId:string,number:string,caller:string,parentSid:string,startedAt:Date=new Date()){
 if(process.env.TWILIO_INBOUND_ENABLED!=='true'||!liveBillingEnabled())throw new BillingError('Incoming service is paused.',402);
 if(!/^CA[0-9a-f]{32}$/.test(parentSid)||!caller||caller.length>120)throw new BillingError('Invalid incoming call.',403);
 const account=await getBillingAccount(operatorId,'live');
 return billingTransaction(async client=>{
  await lockBillingAccount(client,account.id);await expireUnusedReservations(client,account.id);const current=await lockBillingAccount(client,account.id);
  if(current.mode!=='live'||current.blocked||current.subscriptionStatus!=='active'||!current.paidUntil||Date.parse(current.paidUntil)<=Date.now())throw new BillingError('An active funded subscription is required.',402);
  await client.query('SELECT active_id FROM veilcall_pilot_control WHERE singleton FOR SHARE');
  const rate=await lockedIncomingRate(client,operatorId,number);await assertLiveAdmission(client,operatorId,number,rate.offer_id);
  const accepted=await client.query(`SELECT accepted_at::text AS "acceptedAt" FROM veilcall_customer_inbound WHERE phone_number=$1 AND operator_id=$2 AND rate_id=$3 AND enabled AND acceptance_version=$4 FOR SHARE`,[number,operatorId,rate.id,incomingTermsVersion]);if(!accepted.rowCount)throw new BillingError('Accept the current incoming rate first.',402);
  if((await client.query("SELECT 1 FROM veilcall_call_reservations WHERE account_id=$1 AND status IN ('reserved','active')",[account.id])).rowCount)throw new BillingError('A call is active or awaiting settlement.',409);
  const spent=Number((await client.query(`SELECT COALESCE(sum(charge_micro),0)::float8 AS spent FROM veilcall_call_reservations WHERE account_id=$1 AND status='settled' AND created_at>=date_trunc('day',now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC'`,[account.id])).rows[0].spent);
  const minutes=Math.min(5,Math.floor(Math.min(current.balanceMicro-current.heldMicro,10000000-spent)/Number(rate.rate_micro)));
  if(minutes<2)throw new BillingError('Credit for at least two incoming minutes is required (one for conversation, one for final handling).',402);
  const id=randomUUID(),heldMicro=minutes*Number(rate.rate_micro),maxSeconds=minutes*60;
  const tracked=await client.query(`INSERT INTO veilcall_calls(call_sid,operator_id,to_number,from_number,country,started_at,status,duration_seconds,direction) VALUES($1,$2,$3,$4,$5,$6,'ringing',0,'inbound') ON CONFLICT(call_sid) DO NOTHING RETURNING call_sid`,[parentSid,operatorId,number,caller,parsePhoneNumberFromString(caller)?.country??'',startedAt]);if(!tracked.rowCount)throw new BillingError('This incoming call was already admitted.',409);
  await client.query(`INSERT INTO veilcall_call_reservations(id,account_id,to_number,from_number,route,rate_micro,fee_micro,held_micro,max_seconds,status,call_sid,expires_at,rate_accepted_at,rate_acceptance_version,direction,inbound_rate_id) VALUES($1,$2,$3,$4,'Incoming connection',$5,0,$6,$7,'active',$8,now()+interval '10 minutes',$11,$9,'inbound',$10)`,[id,account.id,number,caller,rate.rate_micro,heldMicro,maxSeconds,parentSid,incomingTermsVersion,rate.id,accepted.rows[0].acceptedAt]);
  await client.query('UPDATE veilcall_billing_accounts SET held_micro=held_micro+$2,updated_at=now() WHERE id=$1',[account.id,heldMicro]);
  await client.query(`INSERT INTO veilcall_twilio_settlements(reservation_id,account_sid,parent_sid,next_attempt_at) VALUES($1,$2,$3,now()+make_interval(secs=>$4))`,[id,rate.account_sid,parentSid,maxSeconds+120]);
  return {id,maxSeconds,talkSeconds:maxSeconds-60,rateMicro:Number(rate.rate_micro),heldMicro};
 });
}
