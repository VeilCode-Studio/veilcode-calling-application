import twilio from 'twilio';
import {customerInboundRoute,reserveIncomingCall} from '@/lib/customer-inbound-store';
import {parsePhoneNumberFromString} from 'libphonenumber-js';
import {verifiedVoiceWebhook} from '@/lib/voice-webhook';
import {inboundRoutes,inboundIdentity} from '@/lib/inbound-config';
import {voiceService,voiceWebhookUrl} from '@/lib/voice-service';
import {storeCall} from '@/lib/review-store';
import {connectAgent} from '@/lib/agent-calls';
import {callSidPattern} from '@/lib/review-validation';
export const runtime='nodejs';
export async function POST(request:Request){
  const params=await verifiedVoiceWebhook(request,'/api/voice/inbound');
  if(!params||!callSidPattern.test(params.CallSid??''))return new Response('Invalid signature or call',{status:403});
  try{
    const legacy=inboundRoutes().find(route=>route.number===params.To);
    const route=legacy??await customerInboundRoute(params.To);
    const response=new twilio.twiml.VoiceResponse();
    if(!route){response.reject();return xml(response);}
    const client=voiceService();
    const [call,numbers]=await Promise.all([client.calls(params.CallSid).fetch(),client.incomingPhoneNumbers.list({phoneNumber:route.number,limit:1})]);
    if(call.sid!==params.CallSid||call.accountSid!==process.env.TWILIO_ACCOUNT_SID||call.direction!=='inbound'||call.parentCallSid||call.to!==route.number||!numbers.some(n=>n.phoneNumber===route.number&&n.accountSid===process.env.TWILIO_ACCOUNT_SID&&n.capabilities.voice&&(!('providerSid' in route)||n.sid===route.providerSid)))return new Response('Invalid incoming call',{status:403});
    const reservation=legacy?null:await reserveIncomingCall(route.operatorId,route.number,call.from,call.sid,call.dateCreated);
    if(legacy)await storeCall({callSid:call.sid,operatorId:route.operatorId,to:call.to,from:call.from,country:parsePhoneNumberFromString(call.from)?.country??'',startedAt:call.dateCreated,status:'ringing',duration:0,direction:'inbound'});
    // An agent problem must never stop the call from ringing the browser.
    if(legacy)try{if(await connectAgent(response,call.sid,route.operatorId,'always'))return xml(response);}catch{console.error('AI agent could not answer.');}
    const dial=response.dial({timeout:25,timeLimit:reservation?.talkSeconds??3600,answerOnBridge:true,record:'do-not-record',action:voiceWebhookUrl(legacy?'/api/voice/inbound/result':'/api/voice/inbound/customer-result'),method:'POST'});
    const browser=dial.client({statusCallback:voiceWebhookUrl('/api/voice/calls/callback'),statusCallbackMethod:'POST',statusCallbackEvent:['initiated','ringing','answered','completed']},inboundIdentity(route.operatorId));
    browser.parameter({name:'RootCallSid',value:call.sid});
    if(reservation){browser.parameter({name:'IncomingRateMicro',value:String(reservation.rateMicro)});browser.parameter({name:'TalkSeconds',value:String(reservation.talkSeconds)});}
    return xml(response);
  }catch{const response=new twilio.twiml.VoiceResponse();response.reject();return xml(response);}
}
function xml(response:twilio.twiml.VoiceResponse){return new Response(response.toString(),{headers:{'Content-Type':'text/xml','Cache-Control':'no-store'}});}
