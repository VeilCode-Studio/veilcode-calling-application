import {after} from 'next/server';
import twilio from 'twilio';
import {verifiedVoiceWebhook} from '@/lib/voice-webhook';
import {callSidPattern} from '@/lib/review-validation';
import {finishAgentCall} from '@/lib/agent-store';
import {ringBrowser,summariseAgentCall} from '@/lib/agent-calls';
import {offerVoicemailPrompt} from '@/lib/voicemail-prompt';
import {captureCallCost} from '@/lib/call-cost-service';
export const runtime='nodejs';
export const maxDuration=120;
// Twilio calls this when the AI part of a call is over, for any reason.
export async function POST(request:Request){
  const params=await verifiedVoiceWebhook(request,'/api/voice/agent/result');
  if(!params||!callSidPattern.test(params.CallSid??''))return new Response('Invalid callback',{status:403});
  const duration=Number(params.SessionDuration??0);
  if(!['completed','ended','failed'].includes(params.SessionStatus)||!Number.isInteger(duration)||duration<0||duration>86400)return new Response('Invalid outcome',{status:400});
  let reason='';try{reason=String((JSON.parse(params.HandoffData||'{}') as {reason?:unknown}).reason??'');}catch{/* Treated as a normal ending. */}
  const status=params.SessionStatus==='failed'?'failed':params.SessionStatus==='ended'&&['person','error'].includes(reason)?'handoff':'completed';
  if(status==='failed')console.error(`AI call session failed: ${/^\d{4,6}$/.test(params.ErrorCode??'')?params.ErrorCode:'unknown'}`);
  try{
    const call=await finishAgentCall(params.CallSid,status,duration);
    if(!call)return new Response('Unknown call',{status:404});
    if(call.first)after(async()=>{
      // The connection may still be writing its last turn.
      await new Promise(resolve=>setTimeout(resolve,2000));
      try{await summariseAgentCall(params.CallSid);}catch{console.error('AI call summary unavailable.');}
      if(status==='completed')try{await captureCallCost(params.CallSid);}catch{console.error('Incoming cost capture unavailable.');}
    });
    const response=new twilio.twiml.VoiceResponse();
    if(params.CallStatus==='in-progress'&&status!=='completed'){
      // Someone who missed the first ring still gets a chance to take a handoff;
      // a technical failure after a missed call goes to voicemail instead.
      if(status==='handoff'||call.answerMode==='always'){ringBrowser(response,params.CallSid,call.operatorId);return xml(response);}
      await offerVoicemailPrompt(response,params.CallSid);
    }
    response.hangup();
    return xml(response);
  }catch{return new Response('Outcome storage unavailable',{status:503});}
}
function xml(response:twilio.twiml.VoiceResponse){return new Response(response.toString(),{headers:{'Content-Type':'text/xml','Cache-Control':'no-store'}});}
