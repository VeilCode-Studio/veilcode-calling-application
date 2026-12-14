import {numberOperator} from '@/lib/number-access';
import {billingApiError} from '@/lib/billing-auth';
import {voiceJson} from '@/lib/voice-responses';
import {launchSummary} from '@/lib/self-service';
export const runtime='nodejs';
export async function GET(){
 const operator=await numberOperator();if(operator instanceof Response)return operator;
 try{return voiceJson(await launchSummary(operator.userId));}catch(error){return billingApiError(error);}
}
