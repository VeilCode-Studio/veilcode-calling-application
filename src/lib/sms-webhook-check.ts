import "server-only";
import { voiceService, voiceWebhookUrl } from "@/lib/voice-service";
import { messagingEnabled } from "@/lib/premium-features";

export interface SmsWebhookStatus {state:"ok"|"elsewhere"|"missing"|"unknown";numbers:string[];currentHost:string|null;expected:string|null}
const e164=/^\+[1-9]\d{1,14}$/;

// Reads (never changes) where each texting number sends incoming texts, so the
// owner is reminded when replies would not reach VeilCall.
export async function smsWebhookStatus():Promise<SmsWebhookStatus|null>{
  if(!messagingEnabled())return null;
  const numbers=(process.env.TWILIO_SMS_NUMBERS?.trim()||process.env.TWILIO_PHONE_NUMBER?.trim()||"").split(",").map(item=>item.trim()).filter(item=>e164.test(item));
  if(!numbers.length)return {state:"missing",numbers:[],currentHost:null,expected:null};
  let expected:string|null=null;
  try{
    expected=voiceWebhookUrl("/api/messages/inbound");
    const client=voiceService(),wrong:string[]=[];let currentHost:string|null=null,missing=false;
    for(const number of numbers.slice(0,5)){
      const [record]=await client.incomingPhoneNumbers.list({phoneNumber:number,limit:1});
      if(!record){missing=true;continue;}
      if(record.smsUrl?.trim()!==expected){
        wrong.push(number);
        try{currentHost??=record.smsUrl?new URL(record.smsUrl).host:null;}catch{currentHost??=null;}
      }
    }
    if(wrong.length)return {state:"elsewhere",numbers:wrong,currentHost,expected};
    return {state:missing?"missing":"ok",numbers,currentHost:null,expected};
  }catch{return {state:"unknown",numbers,currentHost:null,expected};}
}
