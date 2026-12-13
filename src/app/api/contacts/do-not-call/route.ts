import {requestQuota} from '@/lib/request-quota';
import {reviewOperator,reviewBody} from '@/lib/review-auth';
import {listDoNotCall,setDoNotCall} from '@/lib/do-not-call-store';
import {validateDoNotCall} from '@/lib/do-not-call-validation';
import {voiceJson} from '@/lib/voice-responses';
export const runtime='nodejs';
export async function GET(request:Request){
  const operator=await reviewOperator();if(operator instanceof Response)return operator;
  const after=new URL(request.url).searchParams.get('after')??'';
  if(after&&!/^\+[1-9]\d{7,14}$/.test(after))return voiceJson({error:'Invalid page reference.'},400);
  try{return voiceJson(await listDoNotCall(operator.userId,after));}catch{return voiceJson({error:'Your Do Not Call list could not be loaded. Try again.'},503);}
}
export async function PUT(request:Request){
  const operator=await reviewOperator(request);if(operator instanceof Response)return operator;
  const limited=await requestQuota(operator.userId,'do-not-call-change');if(limited)return limited;
  let input;try{input=validateDoNotCall(await reviewBody(request));}catch{input=null;}
  if(!input)return voiceJson({error:'Enter a valid international number and a reason (up to 300 characters).'},400);
  try{await setDoNotCall(operator.userId,input.phone,input.blocked,input.reason);return voiceJson({saved:true});}catch{return voiceJson({error:'The Do Not Call change could not be saved. Try again.'},503);}
}
