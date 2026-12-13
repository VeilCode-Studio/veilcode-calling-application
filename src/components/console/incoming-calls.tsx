'use client';
import {useEffect,useRef,useState} from 'react';
import type {Device,Call} from '@twilio/voice-sdk';
import Link from 'next/link';
import {Button} from '@/components/ui/button';
import {Badge} from '@/components/ui/badge';
import {Dialog,DialogContent,DialogHeader,DialogTitle,DialogDescription} from '@/components/ui/dialog';
import {RecordingControls} from '@/components/console/recording-controls';
import {PhoneIncoming,Radio} from 'lucide-react';

export function IncomingCalls(){
  const audio=useRef<AudioContext|null>(null);
  const device=useRef<Device|null>(null),current=useRef<Call|null>(null),alive=useRef(true),outbound=useRef(false),release=useRef<(()=>void)|null>(null);
  const [enabled,setEnabled]=useState(false),[state,setState]=useState('offline'),[caller,setCaller]=useState(''),[rootSid,setRootSid]=useState(''),[error,setError]=useState(''),[muted,setMuted]=useState(false);
  useEffect(()=>{
    alive.current=true;
    void fetch('/api/voice/inbound/token',{cache:'no-store'}).then(r=>r.json()).then(data=>{if(alive.current)setEnabled(data.enabled===true);}).catch(()=>{});
    const activity=(event:Event)=>{outbound.current=(event as CustomEvent<boolean>).detail;};
    window.addEventListener('veilcall:outbound',activity);
    return()=>{alive.current=false;window.removeEventListener('veilcall:outbound',activity);current.current?.disconnect();device.current?.destroy();release.current?.();void audio.current?.close();audio.current=null;delete document.documentElement.dataset.incomingCall;};
  },[]);
  useEffect(()=>{
    if(state!=='ringing')return;
    const ring=()=>{const context=audio.current;if(!context||context.state!=='running')return;const tone=context.createOscillator(),gain=context.createGain();tone.frequency.value=480;gain.gain.setValueAtTime(0.06,context.currentTime);gain.gain.exponentialRampToValueAtTime(0.001,context.currentTime+0.5);tone.connect(gain);gain.connect(context.destination);tone.start();tone.stop(context.currentTime+0.5);};
    ring();const interval=window.setInterval(ring,1800);return()=>window.clearInterval(interval);
  },[state]);
  async function token(){
    const response=await fetch('/api/voice/inbound/token',{cache:'no-store'}),data=await response.json();
    if(!response.ok||!data.token)throw new Error(data.error||'Receiving calls is unavailable.');
    return data.token as string;
  }
  function clear(){current.current=null;delete document.documentElement.dataset.incomingCall;if(alive.current){setState(device.current?.state==='registered'?'available':'offline');setMuted(false);}}
  async function connect(){
    setState('connecting');setError('');
    try{
      try{audio.current??=new AudioContext();await audio.current.resume();}catch{/* Visual incoming controls remain available if sound is blocked. */}
      if(!navigator.locks)throw new Error('Use a current browser to receive calls.');
      void navigator.locks.request('veilcall-incoming',{ifAvailable:true},async lock=>{
        if(!lock){setState('offline');setError('Incoming calls are already enabled in another tab.');return;}
        try{
          const {Device}=await import('@twilio/voice-sdk');
          const next=new Device(await token(),{closeProtection:true,tokenRefreshMs:60000});
          if(!alive.current){next.destroy();return;}
          device.current=next;
          next.on('registered',()=>{if(alive.current)setState(current.current?'connected':'available');});
          next.on('unregistered',()=>{if(alive.current&&!current.current)setState('offline');});
          next.on('tokenWillExpire',()=>{void token().then(value=>next.updateToken(value)).catch(()=>{next.destroy();device.current=null;release.current?.();if(alive.current){setState('offline');setError('Session expired. Enable incoming calls again.');}});});
          next.on('error',()=>{if(alive.current)setError('Voice connection interrupted. Turn incoming calls off and enable them again.');});
          next.on('incoming',(call:Call)=>{
            if(outbound.current||current.current){call.reject();return;}
            current.current=call;document.documentElement.dataset.incomingCall='true';
            setCaller(call.parameters.From||'Unknown caller');setRootSid(call.customParameters.get('RootCallSid')??'');setState('ringing');
            call.on('accept',()=>{if(alive.current)setState('connected');});
            call.on('cancel',clear);call.on('disconnect',clear);call.on('reject',clear);call.on('error',()=>{clear();if(alive.current)setError('The incoming call could not connect.');});
          });
          // Hold the cross-tab lock until explicitly disabled or unmounted.
          await new Promise<void>((resolve,reject)=>{release.current=resolve;void next.register().catch(reject);});
        }catch(issue){if(alive.current){setState('offline');setError(issue instanceof Error?issue.message:'Unable to receive calls.');}}
        finally{device.current?.destroy();device.current=null;release.current=null;}
      }).catch(()=>{if(alive.current){setState('offline');setError('Unable to reserve this browser for calls.');}});
    }catch(issue){setState('offline');setError(issue instanceof Error?issue.message:'Unable to receive calls.');}
  }
  if(!enabled)return null;
  return <div className="incoming-call-bar" data-state={state} aria-live="polite">
    <span className="incoming-call-symbol"><PhoneIncoming size={18} aria-hidden="true"/></span>
    <Badge variant="outline"><Radio size={12} aria-hidden="true"/>{state==='available'?'Ready to receive calls':state==='connecting'?'Connecting…':state==='offline'?'Incoming calls off':'Incoming call'}</Badge>
    <span className="text-xs text-muted-foreground">Keep VeilCall open to receive calls.</span>
    <Button size="sm" variant="outline" disabled={state==='connecting'||state==='ringing'||state==='connected'} onClick={()=>{if(device.current){release.current?.();setState('offline');}else void connect();}}>{state==='offline'?'Enable incoming calls':'Turn off'}</Button>
    {error&&<span role="alert" className="text-sm text-destructive">{error}</span>}
    <Dialog open={state==='ringing'||state==='connected'}><DialogContent showCloseButton={false} onEscapeKeyDown={event=>event.preventDefault()} onPointerDownOutside={event=>event.preventDefault()}>
      <DialogHeader><DialogTitle>{state==='ringing'?'Incoming call':'Call connected'}</DialogTitle><DialogDescription>{caller}</DialogDescription></DialogHeader>
      <div className="flex flex-wrap gap-3">
        {state==='ringing'?<><Button onClick={()=>{setError('');try{current.current?.accept();}catch{setError('Allow microphone access and try answering again.');}}}>Answer</Button><Button variant="outline" onClick={()=>{current.current?.reject();clear();}}>Decline</Button></>:<><Button variant="outline" onClick={()=>{current.current?.mute(!muted);setMuted(!muted);}}>{muted?'Unmute':'Mute'}</Button><Button variant="destructive" onClick={()=>{current.current?.disconnect();clear();}}>Hang up</Button></>}
      </div>
      {state==='connected'&&rootSid&&<RecordingControls callSid={rootSid} enabled={true}/>}
      <p className="text-xs text-muted-foreground">Incoming calls appear in <Link href="/console/history" className="underline">Call history</Link>.</p>
    </DialogContent></Dialog>
  </div>;
}
