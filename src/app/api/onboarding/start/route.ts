import {suspendedResponse} from '@/lib/account-status';
import {numberOperator,numberBody} from '@/lib/number-access';
import {billingApiError} from '@/lib/billing-auth';
import {voiceJson} from '@/lib/voice-responses';
import {startSelfService} from '@/lib/self-service';
import {requestQuota} from '@/lib/request-quota';
export const runtime='nodejs';
export async function POST(request:Request){
 const operator=await numberOperator(request);if(operator instanceof Response)return operator; const blocked=await suspendedResponse(operator.userId);if(blocked)return blocked;
 const limited=await requestQuota(operator.userId,'number-verification');if(limited)return limited;
 try{return voiceJson(await startSelfService(operator.userId,await numberBody(request)));}catch(error){return billingApiError(error);}
}
