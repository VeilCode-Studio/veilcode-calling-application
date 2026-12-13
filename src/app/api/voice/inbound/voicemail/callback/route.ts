import {after} from 'next/server';
import {verifiedVoiceWebhook} from '@/lib/voice-webhook';
import {callSidPattern,recordingSidPattern} from '@/lib/review-validation';
import {voiceService} from '@/lib/voice-service';
import {saveVoicemailRecording} from '@/lib/voicemail-store';
import {captureCallCost} from '@/lib/call-cost-service';
export const runtime='nodejs';
export async function POST(request:Request){
  const params=await verifiedVoiceWebhook(request,'/api/voice/inbound/voicemail/callback');
  if(!params||!callSidPattern.test(params.CallSid??'')||!recordingSidPattern.test(params.RecordingSid??''))return new Response('Invalid voicemail callback',{status:403});
  try{
    const record=await voiceService().recordings(params.RecordingSid).fetch();
    if(record.callSid!==params.CallSid||record.accountSid!==process.env.TWILIO_ACCOUNT_SID||record.source!=='RecordVerb')return new Response('Invalid voicemail association',{status:403});
    if(!await saveVoicemailRecording(record))return new Response('Voicemail was not admitted',{status:409});
    after(async()=>{try{await captureCallCost(record.callSid);}catch{console.error('Voicemail cost capture unavailable.');}});
    return new Response(null,{status:204});
  }catch{return new Response('Voicemail processing unavailable',{status:503});}
}
