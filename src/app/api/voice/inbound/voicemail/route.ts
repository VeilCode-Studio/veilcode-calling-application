import twilio from 'twilio';
import {verifiedVoiceWebhook} from '@/lib/voice-webhook';
import {callSidPattern} from '@/lib/review-validation';
import {acceptVoicemail,voicemailSeconds} from '@/lib/voicemail-store';
import {voiceWebhookUrl} from '@/lib/voice-service';
export const runtime='nodejs';
export async function POST(request:Request){
  const params=await verifiedVoiceWebhook(request,'/api/voice/inbound/voicemail');
  if(!params||!callSidPattern.test(params.CallSid??''))return new Response('Invalid voicemail request',{status:403});
  const response=new twilio.twiml.VoiceResponse();
  try{
    if(params.Digits==='1'&&await acceptVoicemail(params.CallSid)){
      response.say('Please leave your message after the beep. Press the pound key when you are finished.');
      response.record({maxLength:voicemailSeconds,timeout:5,finishOnKey:'#',playBeep:true,trim:'trim-silence',
        action:voiceWebhookUrl('/api/voice/inbound/voicemail/finish'),method:'POST',
        recordingStatusCallback:voiceWebhookUrl('/api/voice/inbound/voicemail/callback'),recordingStatusCallbackMethod:'POST',recordingStatusCallbackEvent:['completed','absent']});
    }
    response.hangup();
    return new Response(response.toString(),{headers:{'Content-Type':'text/xml','Cache-Control':'no-store'}});
  }catch{return new Response('Voicemail is temporarily unavailable',{status:503});}
}
