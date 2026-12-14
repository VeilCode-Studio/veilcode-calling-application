import {numberOperator,numberBody} from '@/lib/number-access';
import {billingApiError} from '@/lib/billing-auth';
import {BillingError} from '@/lib/billing-config';
import {voiceJson} from '@/lib/voice-responses';
import {requestQuota} from '@/lib/request-quota';
import {listCustomerInbound,publishIncomingRate,pauseIncomingRate} from '@/lib/customer-inbound-store';
import {checkIncomingProvider} from '@/lib/customer-inbound-provider';
import {draftDollarMicro} from '@/lib/rate-draft-values';
export const runtime='nodejs';
export async function GET(request:Request){
 const operator=await numberOperator(undefined,true);if(operator instanceof Response)return operator;
 const after=new URL(request.url).searchParams.get('after')??'';if(after&&!/^\+[1-9]\d{7,14}$/.test(after))return voiceJson({error:'Invalid page reference.'},400);
 try{return voiceJson(await listCustomerInbound(null,after));}catch(error){return billingApiError(error);}
}
export async function POST(request:Request){
 const operator=await numberOperator(request,true);if(operator instanceof Response)return operator;
 const limited=await requestQuota(operator.userId,'incoming-admin');if(limited)return limited;
 try{
  const body=await numberBody(request) as Record<string,unknown>|null;
  if(!body||Object.keys(body).some(key=>!['number','action','perMinute','revision','confirmed'].includes(key))||typeof body.number!=='string'||!/^\+[1-9]\d{7,14}$/.test(body.number)||typeof body.action!=='string'||!['check','publish','pause'].includes(body.action))throw new BillingError('Choose a provisioned customer number and a valid incoming action.');
  if(body.action==='check')return voiceJson(await checkIncomingProvider(body.number));
  if(!Number.isSafeInteger(body.revision)||Number(body.revision)<0||Number(body.revision)>2147483646||body.confirmed!==true)throw new BillingError('Confirm the action using current incoming settings.');
  if(body.action==='publish'){let rate:number;try{rate=draftDollarMicro(body.perMinute);}catch{throw new BillingError('Enter a USD per-minute rate with up to six decimal places.');}await publishIncomingRate(body.number,operator.userId,rate,Number(body.revision));}
  else await pauseIncomingRate(body.number,operator.userId,Number(body.revision));
  return voiceJson({saved:true});
 }catch(error){return billingApiError(error);}
}
