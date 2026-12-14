import twilio from 'twilio';
import {verifiedVoiceWebhook} from '@/lib/voice-webhook';
import {callSidPattern} from '@/lib/review-validation';
export const runtime='nodejs';
export async function POST(request:Request){
  const params=await verifiedVoiceWebhook(request,'/api/voice/inbound/voicemail/finish');
  if(!params||!callSidPattern.test(params.CallSid??''))return new Response('Invalid voicemail request',{status:403});
  const response=new twilio.twiml.VoiceResponse();response.say('Thank you. Goodbye.');response.hangup();
  return new Response(response.toString(),{headers:{'Content-Type':'text/xml','Cache-Control':'no-store'}});
}
