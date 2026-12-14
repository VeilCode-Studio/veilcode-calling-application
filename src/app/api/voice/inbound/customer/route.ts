import {numberOperator,numberBody} from '@/lib/number-access';
import {isApprovedOperator} from '@/lib/access';
import {billingApiError} from '@/lib/billing-auth';
import {voiceJson} from '@/lib/voice-responses';
import {requestQuota} from '@/lib/request-quota';
import {listCustomerInbound,acceptIncomingRate} from '@/lib/customer-inbound-store';
import {incomingTerms,incomingTermsVersion} from '@/lib/customer-inbound-types';
export const runtime='nodejs';
export async function GET(request:Request){
 const operator=await numberOperator();if(operator instanceof Response)return operator;
 const base={legacy:isApprovedOperator(operator.userId),terms:incomingTerms,termsVersion:incomingTermsVersion,available:process.env.TWILIO_INBOUND_ENABLED==='true'};
 if(base.legacy)return voiceJson({...base,items:[],next:null});
 const after=new URL(request.url).searchParams.get('after')??'';if(after&&!/^\+[1-9]\d{7,14}$/.test(after))return voiceJson({error:'Invalid page reference.'},400);
 try{return voiceJson({...base,...await listCustomerInbound(operator.userId,after)});}catch(error){return billingApiError(error);}
}
export async function PUT(request:Request){
 const operator=await numberOperator(request);if(operator instanceof Response)return operator;
 const limited=await requestQuota(operator.userId,'incoming-settings');if(limited)return limited;
 try{
  const body=await numberBody(request) as Record<string,unknown>|null;
  if(!body||Object.keys(body).some(key=>!['number','rateId','enabled','consent'].includes(key))||typeof body.number!=='string'||!/^\+[1-9]\d{7,14}$/.test(body.number)||typeof body.enabled!=='boolean'||typeof body.rateId!=='string'||(body.enabled&&!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(body.rateId)))return voiceJson({error:'Choose your own incoming number and accept its current rate before enabling.'},400);
  await acceptIncomingRate(operator.userId,body.number,body.rateId,body.enabled,body.consent===true);return voiceJson({saved:true});
 }catch(error){return billingApiError(error);}
}
