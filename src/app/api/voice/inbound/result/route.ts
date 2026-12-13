import twilio from 'twilio';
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
    if(status!=='completed')response.say('Sorry, nobody is available to take your call. Please try again later.');
    response.hangup();
    return new Response(response.toString(),{headers:{'Content-Type':'text/xml','Cache-Control':'no-store'}});
  }catch{return new Response('Outcome storage unavailable',{status:503});}
}
