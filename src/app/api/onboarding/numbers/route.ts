import {suspendedResponse} from '@/lib/account-status';
import {requestQuota} from '@/lib/request-quota';
import {requireLaunchFeature} from '@/lib/launch-controls';
import {billingApiError} from '@/lib/billing-auth';
import { numberApiError, numberBody, numberOperator } from "@/lib/number-access";
import { createNumberRequest } from "@/lib/number-store";
import { validateNumberRequest } from "@/lib/number-validation";
import { assertNotConfiguredNumber } from "@/lib/number-service";
import { voiceJson } from "@/lib/voice-responses";
export const runtime="nodejs";
export async function POST(request:Request) {
  const operator=await numberOperator(request);if(operator instanceof Response)return operator; const blocked=await suspendedResponse(operator.userId);if(blocked)return blocked;
  const limited=await requestQuota(operator.userId,'number-request');if(limited)return limited;
  try {
    const input=validateNumberRequest(await numberBody(request));
    if(!input)return voiceJson({error:"Choose a number option, enter a label and confirm ownership for an existing international phone number."},400);
    if(input.phone)assertNotConfiguredNumber(input.phone);
    if(input.kind==='new'){try{await requireLaunchFeature('new_numbers');}catch(error){return billingApiError(error);}}
    const id=await createNumberRequest(operator.userId,input);return voiceJson({id},201);
  } catch(error){return numberApiError(error);}
}
