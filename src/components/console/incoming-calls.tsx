'use client';
import {useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {usePathname} from 'next/navigation';
import {applyCallSpeaker,applyToneSpeaker,audioConstraints,audioErrorMessage,checkAudioDevices,defaultAudioPreferences,readAudioPreferences} from '@/lib/audio-preferences';
import {CallQualityNotice} from '@/components/console/call-quality-notice';
import type {Device,Call} from '@twilio/voice-sdk';
import Link from 'next/link';
import {Button} from '@/components/ui/button';
import {Badge} from '@/components/ui/badge';
import {Dialog,DialogContent,DialogHeader,DialogTitle,DialogDescription} from '@/components/ui/dialog';
import {RecordingControls} from '@/components/console/recording-controls';
import {TransferControl} from '@/components/console/transfer-control';
import {PhoneIncoming,Radio} from 'lucide-react';

export function IncomingCalls(){
  const pathname=usePathname();
  const [displayHost,setDisplayHost]=useState<HTMLElement|null>(null);
  // Only move the presentation after the destination DOM is committed. SDK effects remain mounted.
  useEffect(()=>{const frame=requestAnimationFrame(()=>setDisplayHost(pathname==='/console/dashboard'?document.getElementById('dashboard-incoming-slot'):null));return()=>cancelAnimationFrame(frame);},[pathname]);
  const audio=useRef<AudioContext|null>(null),current=useRef<Call|null>(null),outbound=useRef(false),device=useRef<Device|null>(null);
  const [answerError,setAnswerError]=useState(''),[answering,setAnswering]=useState(false),[qualityCall,setQualityCall]=useState<Call|null>(null),[qualityEpoch,setQualityEpoch]=useState(0);
  const [recordingEnabled,setRecordingEnabled]=useState(false),[incomingPrice,setIncomingPrice]=useState<{rate:number;talkSeconds:number}|null>(null);
  const [enabled,setEnabled]=useState(false),[identity,setIdentity]=useState(''),[desired,setDesired]=useState(false),[retry,setRetry]=useState(0),[soundReady,setSoundReady]=useState(false);
  const [state,setState]=useState('offline'),[caller,setCaller]=useState(''),[rootSid,setRootSid]=useState(''),[error,setError]=useState(''),[muted,setMuted]=useState(false);
  const preferenceKey=identity?`veilcall:incoming:${identity}`:'';
  useEffect(()=>{
    const controller=new AbortController();let configVersion=0;
    const refreshConfig=()=>{const requested=++configVersion;void fetch('/api/voice/inbound/token',{cache:'no-store',signal:controller.signal}).then(async response=>{
      const data=await response.json();if(controller.signal.aborted||requested!==configVersion)return;
      if(!response.ok)return;
      if(!data.enabled||!data.identity){setEnabled(false);return;}
      setEnabled(true);setIdentity(data.identity);setRecordingEnabled(data.recordingEnabled===true);
      try{const saved=localStorage.getItem(`veilcall:incoming:${data.identity}`)==='on';setDesired(saved);if(saved&&(!device.current||device.current.state==='destroyed')&&!current.current)setRetry(value=>value+1);}catch{/* Receiving still works when storage is unavailable. */}
    }).catch(()=>{});};refreshConfig();
    window.addEventListener('veilcall:incoming-settings-changed',refreshConfig);
    const activity=(event:Event)=>{outbound.current=(event as CustomEvent<boolean>).detail;};
    window.addEventListener('veilcall:outbound',activity);
    return()=>{controller.abort();window.removeEventListener('veilcall:incoming-settings-changed',refreshConfig);window.removeEventListener('veilcall:outbound',activity);void audio.current?.close();audio.current=null;};
  },[]);
  useEffect(()=>{
    if(!preferenceKey)return;
    const change=(event:StorageEvent)=>{if(event.key===preferenceKey){setDesired(event.newValue==='on');if(event.newValue!=='on'){setState('offline');setError('');}}};
    window.addEventListener('storage',change);return()=>window.removeEventListener('storage',change);
  },[preferenceKey]);
  useEffect(()=>{
    if(!desired||!identity)return;
    let cancelled=false,next:Device|undefined,release:(()=>void)|undefined,phase:'ringing'|'connected'|null=null,renewalFailed=false;
    const controller=new AbortController();
    const finish=()=>{if(cancelled)return;current.current=null;phase=null;setQualityCall(null);setIncomingPrice(null);setAnswering(false);setAnswerError('');delete document.documentElement.dataset.incomingCall;if(renewalFailed){next?.destroy();release?.();setState('offline');setError('Reconnect to renew the incoming calling session.');}else setState(next?.state==='registered'?'available':'offline');setMuted(false);};
    async function token(){
      const response=await fetch('/api/voice/inbound/token',{cache:'no-store',signal:controller.signal}),data=await response.json();
      if(!response.ok||!data.enabled||data.identity!==identity||!data.token)throw new Error(data.error||'Receiving calls is unavailable.');
      return data.token as string;
    }
    async function start(){
      setState('connecting');setError('');
      try{
        if(!navigator.locks)throw new Error('Use a current browser to receive calls.');
        // Queue behind another tab. Refresh releases the old document's lock.
        await navigator.locks.request('veilcall-incoming',{signal:controller.signal},async()=>{
          if(cancelled)return;
          setState('connecting');
          const {Device}=await import('@twilio/voice-sdk'),value=await token();
          if(cancelled)return;
          const receiver=new Device(value,{closeProtection:true,tokenRefreshMs:60000});next=receiver;device.current=receiver;receiver.audio?.incoming(false);
          receiver.on('registered',()=>{if(!cancelled){setState(phase??'available');setError('');}});
          receiver.on('unregistered',()=>{if(!cancelled&&!phase)setState('offline');});
          receiver.on('tokenWillExpire',()=>{void token().then(value=>{if(!cancelled)receiver.updateToken(value);}).catch(()=>{if(cancelled)return;if(current.current){renewalFailed=true;setError('The receiving session could not be renewed. This call can continue; reconnect after it ends.');return;}receiver.destroy();finish();release?.();setError('Session expired. Reconnect to receive calls.');});});
          receiver.on('error',()=>{if(!cancelled){setError('Voice connection interrupted. Reconnect to receive calls.');if(!phase&&receiver.state!=='registered')setState('offline');}});
          receiver.on('incoming',(call:Call)=>{
            if(cancelled||outbound.current||current.current){call.reject();return;}
            current.current=call;phase='ringing';document.documentElement.dataset.incomingCall='true';setMuted(false);
            setCaller(call.parameters.From||'Unknown caller');setRootSid(call.customParameters.get('RootCallSid')??'');setState('ringing');setError('');setAnswerError('');setQualityEpoch(value=>value+1);setQualityCall(call);
            const rate=Number(call.customParameters.get('IncomingRateMicro')),seconds=Number(call.customParameters.get('TalkSeconds'));setIncomingPrice(Number.isSafeInteger(rate)&&rate>=1000&&rate<=5000000&&Number.isInteger(seconds)&&seconds>=60&&seconds<=240?{rate,talkSeconds:seconds}:null);
            call.on('accept',()=>{if(!cancelled){phase='connected';setState('connected');setAnswerError('');}});
            const finishCall=()=>{if(current.current===call)finish();};
            call.on('cancel',finishCall);call.on('disconnect',finishCall);call.on('reject',finishCall);
            call.on('error',()=>{if(cancelled||current.current!==call)return;finish();setError('The incoming call could not connect.');});
          });
          await new Promise<void>((resolve,reject)=>{release=resolve;void receiver.register().catch(reject);});
        });
      }catch(issue){if(!cancelled){setState('offline');setError(issue instanceof Error?issue.message:'Unable to receive calls.');}}
      finally{next?.destroy();if(device.current===next)device.current=null;}
    }
    // The status explains a queued tab without claiming that it is registered.
    const waiting=window.setTimeout(()=>{if(!cancelled&&!next)setState('waiting');},1500);
    void start();
    return()=>{cancelled=true;window.clearTimeout(waiting);controller.abort();current.current?.disconnect();current.current=null;next?.destroy();if(device.current===next)device.current=null;release?.();delete document.documentElement.dataset.incomingCall;};
  },[desired,identity,retry]);
  async function unlockSound(){
    try{audio.current??=new AudioContext();await audio.current.resume();await applyToneSpeaker(audio.current,readAudioPreferences().outputId);setSoundReady(audio.current.state==='running');}catch(issue){setSoundReady(false);setError(audioErrorMessage(issue));}
  }
  function changePreference(value:boolean){
    try{localStorage.setItem(preferenceKey,value?'on':'off');}catch{setError('Your browser could not save this preference.');}
    setDesired(value);if(!value){setState('offline');setError('');}
    else void unlockSound();
  }
  useEffect(()=>{
    if(state!=='ringing')return;
    let cancelled=false,inFlight=false,failed=false;
    const ring=async()=>{const context=audio.current;if(cancelled||failed||inFlight||!context||context.state!=='running')return;inFlight=true;try{await applyToneSpeaker(context,readAudioPreferences().outputId);if(cancelled)return;const tone=context.createOscillator(),gain=context.createGain();tone.frequency.value=480;gain.gain.setValueAtTime(.06,context.currentTime);gain.gain.exponentialRampToValueAtTime(.001,context.currentTime+.5);tone.connect(gain);gain.connect(context.destination);tone.start();tone.stop(context.currentTime+.5);}catch(issue){if(!cancelled){failed=true;setSoundReady(false);setError(audioErrorMessage(issue));}}finally{inFlight=false;}};
    void ring();const interval=window.setInterval(()=>void ring(),1800);return()=>{cancelled=true;window.clearInterval(interval);};
  },[state]);
  async function answer(useDefaults=false){
    const call=current.current,receiver=device.current;if(answering||!call||!receiver||state!=='ringing')return;
    setAnswering(true);setAnswerError('');const preference=useDefaults?{...defaultAudioPreferences}:readAudioPreferences();
    try{await checkAudioDevices(preference);if(current.current!==call)return;await applyCallSpeaker(receiver,preference);if(current.current!==call)return;call.accept({rtcConstraints:audioConstraints(preference)});}
    catch(issue){if(current.current===call)setAnswerError(audioErrorMessage(issue));}
    finally{if(current.current===call)setAnswering(false);}
  }
  if(!enabled&&state!=='ringing'&&state!=='connected')return null;
  const content=<div className="incoming-call-bar" data-state={state} aria-live="polite">
    <span className="incoming-call-symbol"><PhoneIncoming size={18} aria-hidden="true"/></span>
    <Badge variant={state==='available'?'success':state==='offline'?(desired?'warning':'neutral'):'info'}><Radio size={12} aria-hidden="true"/>{state==='available'?'Ready to receive calls':state==='connecting'?'Connecting…':state==='waiting'?'Waiting for calling connection':state==='offline'?(desired?'Incoming calls disconnected':'Incoming calls off'):'Incoming call'}</Badge>
    <span className="incoming-call-hint">Keep VeilCall open to receive calls.</span>
    <Button size="sm" variant="outline" disabled={state==='ringing'||state==='connected'} onClick={()=>changePreference(!desired)}>{desired?'Turn off':'Enable incoming calls'}</Button>
    {desired&&state==='offline'&&<Button size="sm" variant="info-soft" onClick={()=>setRetry(value=>value+1)}>Reconnect</Button>}
    {state==='available'&&!soundReady&&<Button size="sm" variant="info-soft" onClick={()=>void unlockSound()}>Enable ring sound</Button>}
    {error&&<span role="alert" className="text-sm text-destructive">{error}</span>}
    <Dialog open={state==='ringing'||state==='connected'}><DialogContent showCloseButton={false} onEscapeKeyDown={event=>event.preventDefault()} onPointerDownOutside={event=>event.preventDefault()}>
      <DialogHeader><DialogTitle>{state==='ringing'?'Incoming call':'Call connected'}</DialogTitle><DialogDescription>{caller}</DialogDescription></DialogHeader>
      {incomingPrice&&<div className="rounded-xl border border-blue-200 bg-blue-50 p-4 text-sm text-blue-950"><Badge variant="success">Accepted incoming rate</Badge><p className="mt-2 font-semibold">${(incomingPrice.rate/1000000).toFixed(6).replace(/0+$/,'').replace(/\.$/,'')} USD / started incoming minute</p><p>Conversation limit: {incomingPrice.talkSeconds/60} minutes. Final provider handling may also be billed. Maximum hold: ${(incomingPrice.rate*((incomingPrice.talkSeconds+60)/60)/1000000).toFixed(6).replace(/0+$/,'').replace(/\.$/,'')} USD.</p></div>}
      {(answerError||error)&&<p className="review-message" role="alert">{answerError||error}</p>}
      <div className="flex flex-wrap gap-3">
        {state==='ringing'?<><Button disabled={answering} onClick={()=>void answer()}>{answering?'Preparing audio...':'Answer'}</Button>{answerError&&<Button variant="info-soft" disabled={answering} onClick={()=>void answer(true)}>Answer with system defaults</Button>}<Button variant="outline" onClick={()=>current.current?.reject()}>Decline</Button></>:<><Button variant="outline" onClick={()=>{current.current?.mute(!muted);setMuted(!muted);}}>{muted?'Unmute':'Mute'}</Button><Button variant="destructive" onClick={()=>current.current?.disconnect()}>Hang up</Button></>}
      </div>
      {qualityCall&&<CallQualityNotice key={qualityEpoch} call={qualityCall}/>}
      {state==='connected'&&rootSid&&<TransferControl callSid={rootSid} className="incoming-transfer"/>}{state==='connected'&&rootSid&&<RecordingControls callSid={rootSid} enabled={recordingEnabled}/>}
      <p className="text-xs text-muted-foreground">Incoming calls appear in <Link href="/console/history" className="underline">Call history</Link>.</p>
    </DialogContent></Dialog>
  </div>;
  return displayHost?.isConnected?createPortal(content,displayHost):content;
}
