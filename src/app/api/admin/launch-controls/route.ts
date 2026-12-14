import {numberOperator,numberBody} from '@/lib/number-access';
import {billingApiError} from '@/lib/billing-auth';
import {launchControls,changeLaunchControl} from '@/lib/launch-controls';
import {voiceJson} from '@/lib/voice-responses';
export const runtime='nodejs';
export async function GET(){const owner=await numberOperator(undefined,true);if(owner instanceof Response)return owner;try{return voiceJson(await launchControls());}catch(error){return billingApiError(error);}}
export async function POST(request:Request){const owner=await numberOperator(request,true);if(owner instanceof Response)return owner;try{return voiceJson(await changeLaunchControl(owner.userId,await numberBody(request)));}catch(error){return billingApiError(error);}}
