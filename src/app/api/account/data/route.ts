import {numberOperator,numberBody,numberApiError} from '@/lib/number-access';
import {billingApiError} from '@/lib/billing-auth';
import {voiceJson} from '@/lib/voice-responses';
import {requestQuota} from '@/lib/request-quota';
import {listDataRequests,createDataRequest,updateDataRequest} from '@/lib/data-request-store';
import {dataRequestUpdate} from '@/lib/data-request-validation';
import {parseContactCursor} from '@/lib/contact-validation';
export const runtime='nodejs';
// Session-only: suspended/unapproved users retain a request channel.
export async function GET(request:Request){
 const operator=await numberOperator();if(operator instanceof Response)return operator;
 let cursor;try{cursor=parseContactCursor(new URL(request.url).searchParams.get('cursor'));}catch{return voiceJson({error:'Invalid page reference.'},400);}
 try{return voiceJson(await listDataRequests(operator.userId,cursor));}catch(error){return billingApiError(error);}
}
export async function POST(request:Request){
 const operator=await numberOperator(request);if(operator instanceof Response)return operator;
 const limited=await requestQuota(operator.userId,'data-request');if(limited)return limited;
 try{const body=await numberBody(request) as Record<string,unknown>|null;if(!body||Object.keys(body).some(key=>!['kind','detail','acknowledged'].includes(key))||typeof body.kind!=='string'||!['export','deletion'].includes(body.kind)||typeof body.detail!=='string'||body.detail.length>1000||body.acknowledged!==true)return voiceJson({error:'Choose export or deletion, add up to 1,000 characters of context and acknowledge the processing details.'},400);
 await createDataRequest(operator.userId,body.kind as 'export'|'deletion',body.detail.trim());return voiceJson({saved:true},201);
 }catch(error){if((error as {code?:string})?.code==='23505')return voiceJson({error:'You already have an open request of this type. Review its progress below.'},409);return numberApiError(error);}
}
export async function PATCH(request:Request){
 const operator=await numberOperator(request);if(operator instanceof Response)return operator;
 const limited=await requestQuota(operator.userId,'data-request');if(limited)return limited;
 try{const input=dataRequestUpdate(await numberBody(request));if(!input)return voiceJson({error:'Choose a valid request to withdraw.'},400);await updateDataRequest(input,operator.userId);return voiceJson({saved:true});}catch(error){return billingApiError(error);}
}
