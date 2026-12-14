import {numberOperator,numberBody} from '@/lib/number-access';
import {billingApiError} from '@/lib/billing-auth';
import {voiceJson} from '@/lib/voice-responses';
import {requestQuota} from '@/lib/request-quota';
import {listDataRequests,updateDataRequest} from '@/lib/data-request-store';
import {dataRequestUpdate} from '@/lib/data-request-validation';
import {parseContactCursor} from '@/lib/contact-validation';
export const runtime='nodejs';
export async function GET(request:Request){
 const operator=await numberOperator(undefined,true);if(operator instanceof Response)return operator;
 const params=new URL(request.url).searchParams;let cursor;try{cursor=parseContactCursor(params.get('cursor'));}catch{return voiceJson({error:'Invalid page reference.'},400);}
 try{return voiceJson(await listDataRequests(null,cursor,params.get('view')!=='all'));}catch(error){return billingApiError(error);}
}
export async function PATCH(request:Request){
 const operator=await numberOperator(request,true);if(operator instanceof Response)return operator;
 const limited=await requestQuota(operator.userId,'data-review');if(limited)return limited;
 try{const input=dataRequestUpdate(await numberBody(request),true);if(!input)return voiceJson({error:'Choose a valid action and record a decision note. Completion also requires a secure delivery or retention reference.'},400);await updateDataRequest(input,operator.userId,true);return voiceJson({saved:true});}catch(error){return billingApiError(error);}
}
