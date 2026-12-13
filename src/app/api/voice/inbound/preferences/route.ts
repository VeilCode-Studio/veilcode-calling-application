import {reviewOperator,reviewBody} from '@/lib/review-auth';
import {voiceJson} from '@/lib/voice-responses';
import {voicemailPreference,saveVoicemailPreference,voicemailAvailable} from '@/lib/voicemail-store';
export const runtime='nodejs';
export async function GET(){
  const operator=await reviewOperator();if(operator instanceof Response)return operator;
  try{return voiceJson(await voicemailPreference(operator.userId));}
  catch{return voiceJson({error:'Incoming call settings are temporarily unavailable.'},503);}
}
export async function PUT(request:Request){
  const operator=await reviewOperator(request);if(operator instanceof Response)return operator;
  try{
    const body=await reviewBody(request);
    if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).some(key=>key!=='enabled')||typeof (body as {enabled?:unknown}).enabled!=='boolean')return voiceJson({error:'Choose whether voicemail should be enabled.'},400);
    const enabled=(body as {enabled:boolean}).enabled;
    if(enabled&&!voicemailAvailable(operator.userId))return voiceJson({error:'Incoming calling and recording must be available before enabling voicemail.'},409);
    await saveVoicemailPreference(operator.userId,enabled);
    return voiceJson(await voicemailPreference(operator.userId));
  }catch{return voiceJson({error:'Voicemail settings could not be saved. Refresh and try again.'},503);}
}
