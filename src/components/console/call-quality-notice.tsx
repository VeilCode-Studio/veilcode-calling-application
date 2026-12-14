'use client';
import {useEffect,useState} from 'react';
import type {Call} from '@twilio/voice-sdk';
import {AlertTriangle,CheckCircle2,Radio} from 'lucide-react';
import {Badge} from '@/components/ui/badge';
import {qualityWarningMessage} from '@/lib/call-quality';
export function CallQualityNotice({call}:{call:Call}){
  const [warnings,setWarnings]=useState<string[]>([]),[reconnecting,setReconnecting]=useState(false),[observed,setObserved]=useState(false);
  useEffect(()=>{
    const warn=(name:string)=>{if(['constant-audio-input-level','low-bytes-sent'].includes(name)&&call.isMuted())return;setObserved(true);setWarnings(previous=>previous.includes(name)?previous:[...previous,name]);};
    const cleared=(name:string)=>setWarnings(previous=>previous.filter(value=>value!==name));
    const lost=()=>{setObserved(true);setReconnecting(true);},restored=()=>setReconnecting(false);
    const muted=(value:boolean)=>{if(value)setWarnings(previous=>previous.filter(name=>!['constant-audio-input-level','low-bytes-sent'].includes(name)));};
    call.on('warning',warn);call.on('warning-cleared',cleared);call.on('reconnecting',lost);call.on('reconnected',restored);call.on('mute',muted);
    return()=>{call.removeListener('warning',warn);call.removeListener('warning-cleared',cleared);call.removeListener('reconnecting',lost);call.removeListener('reconnected',restored);call.removeListener('mute',muted);};
  },[call]);
  if(!observed&&!warnings.length&&!reconnecting)return null;
  return <div className="call-quality-notice" data-warning={reconnecting||warnings.length>0} role="status" aria-live="polite"><span>{reconnecting?<Radio size={19} aria-hidden="true"/>:warnings.length?<AlertTriangle size={19} aria-hidden="true"/>:<CheckCircle2 size={19} aria-hidden="true"/>}</span><div><Badge variant={reconnecting||warnings.length?'warning':'success'}>{reconnecting?'Reconnecting audio':warnings.length?'Quality needs attention':'No active quality warnings'}</Badge><p>{reconnecting?'The connection was interrupted. Keep the call open while Twilio tries to restore audio.':warnings.length?qualityWarningMessage(warnings):'The reported connection and audio warnings have cleared.'}</p></div></div>;
}
