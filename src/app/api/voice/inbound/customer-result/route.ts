import twilio from 'twilio';
import {after} from 'next/server';
import {verifiedVoiceWebhook} from '@/lib/voice-webhook';
import {callSidPattern} from '@/lib/review-validation';
import {wakeTwilioSettlement} from '@/lib/twilio-settlement-store';
import {reconcileTwilioSettlements} from '@/lib/twilio-settlement-service';
export const runtime='nodejs';
export async function POST(request:Request){
 const params=await verifiedVoiceWebhook(request,'/api/voice/inbound/customer-result');if(!params||!callSidPattern.test(params.CallSid??''))return new Response('Invalid incoming callback',{status:403});
 try{await wakeTwilioSettlement(params.AccountSid,params.CallSid);after(async()=>{try{await reconcileTwilioSettlements(params.CallSid);}catch{console.error('Incoming settlement remains queued.');}});const response=new twilio.twiml.VoiceResponse();response.hangup();return new Response(response.toString(),{headers:{'Content-Type':'text/xml','Cache-Control':'no-store'}});}catch{return new Response('Settlement wake unavailable',{status:503});}
}
