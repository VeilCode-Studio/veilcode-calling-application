import {requestQuota} from '@/lib/request-quota';
import {auth} from '@clerk/nextjs/server';
import twilio from 'twilio';
import {inboundRoutes,inboundIdentity} from '@/lib/inbound-config';
import {getVoiceConfig} from '@/lib/voice-config';
import {voiceJson} from '@/lib/voice-responses';
export const runtime='nodejs';
export async function GET(){
  const {userId}=await auth();
  if(!userId)return voiceJson({error:'Sign in to receive calls.'},401);
  const limited=await requestQuota(userId,'incoming-token');if(limited)return limited;
  try{
    const numbers=inboundRoutes().filter(route=>route.operatorId===userId).map(route=>route.number);
    if(!numbers.length)return voiceJson({enabled:false});
    const config=getVoiceConfig();
    const token=new twilio.jwt.AccessToken(config.accountSid,config.apiKeySid,config.apiKeySecret,{identity:inboundIdentity(userId),ttl:600});
    token.addGrant(new twilio.jwt.AccessToken.VoiceGrant({incomingAllow:true}));
    return voiceJson({enabled:true,numbers,identity:inboundIdentity(userId),token:token.toJwt()});
  }catch{return voiceJson({error:'Incoming calls are temporarily unavailable.'},503);}
}
