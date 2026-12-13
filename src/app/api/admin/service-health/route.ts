import {numberOperator,numberBody} from '@/lib/number-access';
import {voiceJson} from '@/lib/voice-responses';
import {ownerHealthReport,serviceAlertMailConfig} from '@/lib/service-health-service';
import {saveOwnerAlertPreference} from '@/lib/service-health-store';
import {verifiedOperatorEmail} from '@/lib/email-recipient';
export const runtime='nodejs';
export async function GET(){
  const owner=await numberOperator(undefined,true);if(owner instanceof Response)return owner;
  try{return voiceJson(await ownerHealthReport(owner.userId));}
  catch{return voiceJson({error:'Service checks could not be loaded. Review the scheduler and provider dashboards, then refresh.'},503);}
}
export async function PUT(request:Request){
  const owner=await numberOperator(request,true);if(owner instanceof Response)return owner;
  try{
    const value=await numberBody(request);
    if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).some(key=>!['emailEnabled','thresholdCents'].includes(key)))return voiceJson({error:'Choose valid alert preferences.'},400);
    const input=value as {emailEnabled:boolean;thresholdCents:number};
    if(typeof input.emailEnabled!=='boolean'||!Number.isSafeInteger(input.thresholdCents)||input.thresholdCents<100||input.thresholdCents>100000)return voiceJson({error:'Choose a USD balance threshold from $1 to $1,000.'},400);
    if(input.emailEnabled&&(!serviceAlertMailConfig()||!await verifiedOperatorEmail(owner.userId)))return voiceJson({error:'Service emails require production email configuration and a verified primary account email.'},409);
    await saveOwnerAlertPreference(owner.userId,input);
    return voiceJson(await ownerHealthReport(owner.userId));
  }catch{return voiceJson({error:'Alert preferences could not be saved. Refresh and try again.'},503);}
}
