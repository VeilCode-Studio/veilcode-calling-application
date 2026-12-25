import 'server-only';
import type VoiceResponse from 'twilio/lib/twiml/VoiceResponse';
import {offerVoicemail} from '@/lib/voicemail-store';
import {voiceWebhookUrl} from '@/lib/voice-service';
import {retentionDays} from '@/lib/review-validation';
export async function offerVoicemailPrompt(response:VoiceResponse,callSid:string):Promise<void>{
  let offered=false;try{offered=await offerVoicemail(callSid);}catch{console.error('Voicemail offer unavailable.');}
  if(offered){const gather=response.gather({input:['dtmf'],numDigits:1,timeout:5,actionOnEmptyResult:true,action:voiceWebhookUrl('/api/voice/inbound/voicemail'),method:'POST'});gather.say(`Sorry, nobody is available. To leave a private voicemail recorded for a callback and kept for up to ${retentionDays()} days, press 1. Otherwise, hang up.`);}
  else response.say('Sorry, nobody is available to take your call. Please try again later.');
}
