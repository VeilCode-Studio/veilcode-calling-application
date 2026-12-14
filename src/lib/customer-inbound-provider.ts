import 'server-only';
import {parsePhoneNumberFromString} from 'libphonenumber-js/max';
import {reviewDatabase} from '@/lib/review-db';
import {voiceService,voiceWebhookUrl} from '@/lib/voice-service';
import {BillingError} from '@/lib/billing-config';
import {incomingCostFloor} from '@/lib/customer-inbound-pricing';
export async function checkIncomingProvider(number:string){
 const identity=(await reviewDatabase().query(`SELECT provider_sid,account_sid FROM veilcall_caller_identities WHERE phone_number=$1 AND source='provisioned' AND status='active' AND account_sid=$2`,[number,process.env.TWILIO_ACCOUNT_SID?.trim()])).rows[0];
 if(!identity)throw new BillingError('Choose an active provisioned number on this Twilio account.',409);
 const checkedAt=new Date().toISOString();
 try{
  const phone=parsePhoneNumberFromString(number);
  if(!phone?.isValid()||!['US','CA','GB','AU'].includes(phone.country??'')||!['FIXED_LINE','FIXED_LINE_OR_MOBILE','MOBILE'].includes(phone.getType()??''))throw new BillingError('The incoming pilot supports ordinary US, Canadian, UK and Australian provisioned numbers. Toll-free, premium and special numbers need a separate price review.',409);
  const client=voiceService();const [owned,pricing]=await Promise.all([client.incomingPhoneNumbers(identity.provider_sid).fetch(),client.pricing.v2.voice.numbers(number).fetch()]);
  if(owned.sid!==identity.provider_sid||owned.accountSid!==identity.account_sid||owned.phoneNumber!==number||!owned.capabilities.voice||owned.voiceUrl!==voiceWebhookUrl('/api/voice/inbound')||owned.voiceMethod!=='POST'||owned.voiceApplicationSid||owned.trunkSid||owned.voiceFallbackUrl)throw new BillingError('In Twilio, set this number to POST directly to the VeilCall incoming webhook. Clear any TwiML app, SIP trunk or custom voice fallback routing, then check again.',409);
  const floor=incomingCostFloor(pricing,number);
  await reviewDatabase().query(`INSERT INTO veilcall_inbound_costs(phone_number,provider_sid,account_sid,floor_micro,valid,checked_at) VALUES($1,$2,$3,$4,true,$5) ON CONFLICT(phone_number) DO UPDATE SET provider_sid=$2,account_sid=$3,floor_micro=$4,valid=true,checked_at=$5 WHERE veilcall_inbound_costs.checked_at<=$5::timestamptz`,[number,identity.provider_sid,identity.account_sid,floor,checkedAt]);return {floorMicro:floor};
 }catch(error){await reviewDatabase().query('UPDATE veilcall_inbound_costs SET valid=false,checked_at=$2 WHERE phone_number=$1 AND checked_at<=$2::timestamptz',[number,checkedAt]);if(error instanceof BillingError)throw error;throw new BillingError('Twilio setup or USD incoming pricing could not be verified. Incoming admission is paused until a successful check.',503);}
}
export async function refreshIncomingProviderChecks(){
 if(process.env.VERCEL_ENV!=='production'||process.env.TWILIO_INBOUND_ENABLED!=='true')return {checked:0};
 const numbers=(await reviewDatabase().query<{number:string}>(`SELECT c.phone_number AS number FROM veilcall_inbound_controls c JOIN veilcall_caller_identities i ON i.phone_number=c.phone_number LEFT JOIN veilcall_inbound_costs f ON f.phone_number=c.phone_number WHERE NOT c.paused AND i.status='active' AND i.source='provisioned' AND i.account_sid=$1 AND (f.checked_at IS NULL OR f.checked_at<now()-interval '15 minutes') ORDER BY f.checked_at NULLS FIRST LIMIT 4`,[process.env.TWILIO_ACCOUNT_SID?.trim()])).rows;
 const results=await Promise.allSettled(numbers.map(row=>checkIncomingProvider(row.number)));return {checked:results.length,failed:results.filter(row=>row.status==='rejected').length};
}
