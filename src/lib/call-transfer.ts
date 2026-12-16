import "server-only";
import twilio from "twilio";
import { ownedProviderCall, ReviewError } from "@/lib/review-service";
import { validateCallingDestination } from "@/lib/destination";
import { assertCanCall } from "@/lib/do-not-call-store";
import { isApprovedCallerId } from "@/lib/caller-ids";
import { operatorCallerIds } from "@/lib/operator-caller-ids";
import { reviewDatabase } from "@/lib/review-db";
import { callTransferEnabled, premiumFeatureAccess } from "@/lib/premium-features";
import { emitAutomationEvent } from "@/lib/automation-webhooks";

export function transferTwiml(target:string,callerId:string):string{
  const response=new twilio.twiml.VoiceResponse();
  response.say("Please hold while we transfer your call.");
  const dial=response.dial({callerId,timeout:30,timeLimit:3600,answerOnBridge:true});
  dial.number(target);
  response.say("The transfer could not be completed. Goodbye.");
  return response.toString();
}

// Cold transfer: the telephone party leaves the operator's browser call and is
// connected to the target number. The operator's browser leg then ends.
export async function transferCall(callSid:string,operatorId:string,value:unknown):Promise<{to:string}>{
  if(!callTransferEnabled())throw new ReviewError("Call transfer is not enabled.",503);
  if(!premiumFeatureAccess(operatorId))throw new ReviewError("Call transfer is not available on your plan yet.",403);
  const target=validateCallingDestination(value);
  if(!target)throw new ReviewError("Enter a supported phone number in international format, for example +447700900123.",400);
  try{await assertCanCall(operatorId,target);}
  catch{throw new ReviewError("This number is on your Do Not Call list.",403);}
  const {client,parent,child}=await ownedProviderCall(callSid,operatorId);
  const inbound=parent.direction==="inbound";
  const telephoneLeg=inbound?parent:child;
  if(!telephoneLeg||telephoneLeg.status!=="in-progress"||(inbound&&child?.status!=="in-progress"))throw new ReviewError("Transfer is available only while the call is connected.",409);
  const callerId=inbound?parent.to:child!.from;
  if(!inbound&&!isApprovedCallerId(callerId,await operatorCallerIds(operatorId)))throw new ReviewError("Your calling number is not available for this transfer.",403);
  if(target===(inbound?parent.from:child!.to))throw new ReviewError("Choose a different number from the person you are speaking with.",400);
  await client.calls(telephoneLeg.sid).update({twiml:transferTwiml(target,callerId)});
  await reviewDatabase().query("UPDATE veilcall_calls SET transferred_to=$3,transferred_at=now(),updated_at=now() WHERE call_sid=$1 AND operator_id=$2",[callSid,operatorId,target]);
  await emitAutomationEvent("call.transferred",operatorId,{callSid,to:target,direction:inbound?"inbound":"outbound"});
  return {to:target};
}
