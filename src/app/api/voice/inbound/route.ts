import twilio from 'twilio';
import {parsePhoneNumberFromString} from 'libphonenumber-js';
import {verifiedVoiceWebhook} from '@/lib/voice-webhook';
import {inboundRoutes,inboundIdentity} from '@/lib/inbound-config';
import {voiceService,voiceWebhookUrl} from '@/lib/voice-service';
import {storeCall} from '@/lib/review-store';
import {callSidPattern} from '@/lib/review-validation';
export const runtime='nodejs';
export async function POST(request:Request){
  const params=await verifiedVoiceWebhook(request,'/api/voice/inbound');
  if(!params||!callSidPattern.test(params.CallSid??''))return new Response('Invalid signature or call',{status:403});
  try{
    const route=inboundRoutes().find(route=>route.number===params.To);
    const response=new twilio.twiml.VoiceResponse();
    if(!route){response.reject();return xml(response);}
    const client=voiceService();
    const [call,numbers]=await Promise.all([client.calls(params.CallSid).fetch(),client.incomingPhoneNumbers.list({phoneNumber:route.number,limit:1})]);
    if(call.accountSid!==process.env.TWILIO_ACCOUNT_SID||call.direction!=='inbound'||call.parentCallSid||call.to!==route.number||!numbers.some(n=>n.phoneNumber===route.number&&n.capabilities.voice))return new Response('Invalid incoming call',{status:403});
    await storeCall({callSid:call.sid,operatorId:route.operatorId,to:call.to,from:call.from,country:parsePhoneNumberFromString(call.from)?.country??'',startedAt:call.dateCreated,status:'ringing',duration:0,direction:'inbound'});
    const dial=response.dial({timeout:25,timeLimit:3600,answerOnBridge:true,action:voiceWebhookUrl('/api/voice/inbound/result'),method:'POST'});
    dial.client({statusCallback:voiceWebhookUrl('/api/voice/calls/callback'),statusCallbackMethod:'POST',statusCallbackEvent:['initiated','ringing','answered','completed']},inboundIdentity(route.operatorId)).parameter({name:'RootCallSid',value:call.sid});
    return xml(response);
  }catch{return new Response('Incoming service unavailable',{status:503});}
}
function xml(response:twilio.twiml.VoiceResponse){return new Response(response.toString(),{headers:{'Content-Type':'text/xml','Cache-Control':'no-store'}});}
