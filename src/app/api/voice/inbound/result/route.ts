import twilio from 'twilio';
import {offerVoicemail} from '@/lib/voicemail-store';
import {voiceWebhookUrl} from '@/lib/voice-service';
import {retentionDays} from '@/lib/review-validation';
import {verifiedVoiceWebhook} from '@/lib/voice-webhook';
import {reviewDatabase} from '@/lib/review-db';
import {callSidPattern} from '@/lib/review-validation';
import {captureCallCost} from '@/lib/call-cost-service';
import {after} from 'next/server';
export const runtime='nodejs';
export async function POST(request:Request){
  const params=await verifiedVoiceWebhook(request,'/api/voice/inbound/result');
  if(!params||!callSidPattern.test(params.CallSid??''))return new Response('Invalid callback',{status:403});
  const status=params.DialCallStatus;
  const duration=Number(params.DialCallDuration??0);
  if(!['completed','busy','no-answer','failed','canceled'].includes(status)||!Number.isInteger(duration)||duration<0||duration>86400)return new Response('Invalid outcome',{status:400});
  try{
    await reviewDatabase().query("UPDATE veilcall_calls SET status=$2,duration_seconds=GREATEST(duration_seconds,$3),updated_at=now() WHERE call_sid=$1 AND direction='inbound'",[params.CallSid,status,duration]);
    after(async()=>{try{await captureCallCost(params.CallSid);}catch{console.error('Incoming cost capture unavailable.');}});
    const response=new twilio.twiml.VoiceResponse();
    if(status!=='completed'){
      let offered=false;try{offered=await offerVoicemail(params.CallSid);}catch{console.error('Voicemail offer unavailable.');}
      if(offered){const gather=response.gather({input:['dtmf'],numDigits:1,timeout:5,actionOnEmptyResult:true,action:voiceWebhookUrl('/api/voice/inbound/voicemail'),method:'POST'});gather.say(`Sorry, nobody is available. To leave a private voicemail recorded for a callback and kept for up to ${retentionDays()} days, press 1. Otherwise, hang up.`);}
      else response.say('Sorry, nobody is available to take your call. Please try again later.');
    }
    response.hangup();
    return new Response(response.toString(),{headers:{'Content-Type':'text/xml','Cache-Control':'no-store'}});
  }catch{return new Response('Outcome storage unavailable',{status:503});}
}
