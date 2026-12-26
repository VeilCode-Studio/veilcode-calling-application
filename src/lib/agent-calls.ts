import 'server-only';
import twilio from 'twilio';
import type VoiceResponse from 'twilio/lib/twiml/VoiceResponse';
import {reserveAgentCall,agentTranscript,saveAgentSummary} from '@/lib/agent-store';
import {agentGreeting,agentVoices} from '@/lib/agent-values';
import {aiAgentsEnabled,premiumFeatureAccess} from '@/lib/premium-features';
import {summariseConversation} from '@/lib/ai-insights';
import {inboundIdentity} from '@/lib/inbound-config';
import {voiceWebhookUrl} from '@/lib/voice-service';

const socketPath='/api/voice/agent/socket';
export function agentSocketUrl():string{return voiceWebhookUrl(socketPath).replace(/^https:/,'wss:');}
// Twilio signs the WebSocket handshake like a webhook. Its docs do not say which
// form of the address is signed, so each equivalent form is accepted. All need
// the account's auth token to forge.
export function verifiedAgentSocket(signature:string|null):boolean{
  const token=process.env.TWILIO_AUTH_TOKEN;
  if(!token||!signature)return false;
  const secure=agentSocketUrl(),plain=voiceWebhookUrl(socketPath);
  return [secure,plain,`${secure}/`,`${plain}/`].some(url=>twilio.validateRequest(token,signature,url,{}));
}
// Adds the AI agent to a call response. Returns false, leaving the response
// untouched, when no agent should answer.
export async function connectAgent(response:VoiceResponse,callSid:string,operatorId:string,mode:'missed'|'always'):Promise<boolean>{
  if(!aiAgentsEnabled()||!premiumFeatureAccess(operatorId))return false;
  const reserved=await reserveAgentCall(callSid,operatorId,mode);
  if(!reserved)return false;
  const {config,token}=reserved,voice=agentVoices[config.voice]??agentVoices.aoede;
  const hints=[config.business,config.name,...config.products.map(product=>product.name)].map(item=>item.replaceAll(',',' ').trim()).filter(Boolean).join(',');
  const relay={url:agentSocketUrl(),language:'en-US',ttsProvider:voice.provider,voice:voice.voice,hints,
    welcomeGreeting:agentGreeting(config),
    // The AI and transcription notice must be heard in full.
    welcomeGreetingInterruptible:'none',interruptible:'speech',interruptSensitivity:'medium',
    // Waits while a caller pauses to think, and ignores a passing "yeah" or "okay".
    turnDetection:true,ignoreBackchannel:true};
  response.connect({action:voiceWebhookUrl('/api/voice/agent/result'),method:'POST'}).conversationRelay(relay).parameter({name:'token',value:token});
  return true;
}
export function ringBrowser(response:VoiceResponse,callSid:string,operatorId:string):void{
  const dial=response.dial({timeout:25,timeLimit:3600,answerOnBridge:true,record:'do-not-record',action:voiceWebhookUrl('/api/voice/inbound/result'),method:'POST'});
  dial.client({statusCallback:voiceWebhookUrl('/api/voice/calls/callback'),statusCallbackMethod:'POST',statusCallbackEvent:['initiated','ringing','answered','completed']},inboundIdentity(operatorId))
    .parameter({name:'RootCallSid',value:callSid});
}
export async function summariseAgentCall(callSid:string):Promise<void>{
  const turns=await agentTranscript(callSid);
  if(!turns.some(turn=>turn.role==='caller')){
    await saveAgentSummary(callSid,{summary:'The caller did not say anything.',outcome:'no_conversation',actionItems:[]});return;
  }
  await saveAgentSummary(callSid,await summariseConversation(turns.map(turn=>`${{agent:'AI agent',caller:'Caller',action:'System record'}[turn.role]}: ${turn.text}`).join('\n')));
}
