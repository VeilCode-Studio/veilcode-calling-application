'use client';
import {useEffect,useRef,useState} from 'react';
import {Headphones,Mic,RefreshCw,Save,Square,Volume2} from 'lucide-react';
import {Card,CardContent,CardHeader,CardTitle} from '@/components/ui/card';
import {Button} from '@/components/ui/button';
import {Label} from '@/components/ui/label';
import {Badge} from '@/components/ui/badge';
import {Progress} from '@/components/ui/progress';
import {Skeleton} from '@/components/ui/skeleton';
import {Select,SelectContent,SelectItem,SelectTrigger,SelectValue} from '@/components/ui/select';
import {applyToneSpeaker,audioConstraints,audioErrorMessage,defaultAudioPreferences,readAudioPreferences,saveAudioPreferences,supportsSpeakerSelection,type AudioPreferences} from '@/lib/audio-preferences';
import {browserVoiceActive} from '@/lib/browser-voice-state';

interface TestResources {stream?:MediaStream;context?:AudioContext;frame?:number;timer?:number}
function releaseTest(resources:TestResources){
  resources.stream?.getTracks().forEach(track=>track.stop());
  if(resources.frame!==undefined)cancelAnimationFrame(resources.frame);
  if(resources.timer!==undefined)window.clearTimeout(resources.timer);
  if(resources.context&&resources.context.state!=='closed')void resources.context.close().catch(()=>{});
}
export function AudioDeviceSettings(){
  const [preference,setPreference]=useState<AudioPreferences>({...defaultAudioPreferences}),[devices,setDevices]=useState<MediaDeviceInfo[]>([]);
  const [ready,setReady]=useState(false),[speakerSupported,setSpeakerSupported]=useState(false),[callActive,setCallActive]=useState(false);
  const [busy,setBusy]=useState(false),[testing,setTesting]=useState(false),[level,setLevel]=useState(0),[detected,setDetected]=useState(false),[dirty,setDirty]=useState(false);
  const [error,setError]=useState(''),[message,setMessage]=useState('');
  const mounted=useRef(true),operation=useRef(0),resources=useRef<TestResources>({}),errorNotice=useRef<HTMLDivElement>(null),statusNotice=useRef<HTMLParagraphElement>(null);
  useEffect(()=>{if(error)errorNotice.current?.scrollIntoView({block:'nearest'});else if(message)statusNotice.current?.scrollIntoView({block:'nearest'});},[error,message]);
  function stop(){operation.current++;releaseTest(resources.current);resources.current={};if(mounted.current){setTesting(false);setBusy(false);setLevel(0);}}
  useEffect(()=>{
    mounted.current=true;const generationCounter=operation;
    const activity=()=>{const active=browserVoiceActive();if(active){operation.current++;releaseTest(resources.current);resources.current={};setTesting(false);setBusy(false);setLevel(0);}setCallActive(active);};
    const observer=new MutationObserver(activity);observer.observe(document.documentElement,{attributes:true,attributeFilter:['data-incoming-call','data-outbound-call']});
    window.addEventListener('veilcall:outbound',activity);
    async function initialize(){
      try{const listed=await navigator.mediaDevices?.enumerateDevices()??[];if(mounted.current)setDevices(listed);}catch{/* Permission can be requested explicitly below. */}
      if(mounted.current){setPreference(readAudioPreferences());setSpeakerSupported(supportsSpeakerSelection());setCallActive(browserVoiceActive());setReady(true);}
    }
    const changed=()=>{void navigator.mediaDevices?.enumerateDevices().then(listed=>{if(mounted.current)setDevices(listed);}).catch(()=>{});};
    navigator.mediaDevices?.addEventListener('devicechange',changed);void initialize();
    return()=>{mounted.current=false;generationCounter.current++;releaseTest(resources.current);resources.current={};observer.disconnect();window.removeEventListener('veilcall:outbound',activity);navigator.mediaDevices?.removeEventListener('devicechange',changed);};
  },[]);
  const inputs=devices.filter(device=>device.kind==='audioinput'&&device.deviceId&&device.deviceId!=='default'),outputs=devices.filter(device=>device.kind==='audiooutput'&&device.deviceId&&device.deviceId!=='default');
  const disabled=busy||testing||callActive;
  function choose(next:AudioPreferences){setPreference(next);setDirty(true);setMessage('');setError('');}
  function save(next=preference){
    if(browserVoiceActive())return;
    if(saveAudioPreferences(next)){setPreference(next);setDirty(false);setError('');setMessage('Audio devices saved for this browser. They apply to your next call.');}
    else{setPreference(readAudioPreferences());setError('Your browser could not save these devices. Your previous saved settings remain in use. Check browser storage permissions and try again.');}
  }
  async function refresh(){
    if(browserVoiceActive())return;setBusy(true);setError('');setMessage('');const op=++operation.current;let stream:MediaStream|undefined;
    try{
      if(!navigator.mediaDevices?.getUserMedia)throw new Error('Media unavailable');
      stream=await navigator.mediaDevices.getUserMedia({audio:true,video:false});
      const listed=await navigator.mediaDevices.enumerateDevices();if(mounted.current&&op===operation.current){setDevices(listed);setSpeakerSupported(supportsSpeakerSelection());setMessage('Connected audio devices refreshed. Choose your devices and save.');}
    }catch(issue){if(mounted.current&&op===operation.current)setError(audioErrorMessage(issue));}
    finally{stream?.getTracks().forEach(track=>track.stop());if(mounted.current&&op===operation.current)setBusy(false);}
  }
  async function testMicrophone(){
    if(browserVoiceActive()||busy||testing)return;
    setBusy(true);setError('');setMessage('');setDetected(false);const op=++operation.current;let stream:MediaStream|undefined;
    try{
      if(!navigator.mediaDevices?.getUserMedia||typeof AudioContext==='undefined')throw new Error('Media unavailable');
      const context=new AudioContext();resources.current={context};await context.resume();
      stream=await navigator.mediaDevices.getUserMedia(audioConstraints(preference));
      if(!mounted.current||op!==operation.current||browserVoiceActive()){stream.getTracks().forEach(track=>track.stop());return;}
      resources.current.stream=stream;const source=context.createMediaStreamSource(stream),analyser=context.createAnalyser();analyser.fftSize=512;source.connect(analyser);
      const samples=new Uint8Array(analyser.fftSize);setTesting(true);setBusy(false);
      const update=()=>{
        if(!mounted.current||op!==operation.current)return;
        analyser.getByteTimeDomainData(samples);const rms=Math.sqrt(samples.reduce((sum,value)=>sum+((value-128)/128)**2,0)/samples.length);
        const value=Math.min(100,Math.round(rms*350));setLevel(value);if(value>2)setDetected(true);resources.current.frame=requestAnimationFrame(update);
      };
      update();resources.current.timer=window.setTimeout(()=>{if(mounted.current&&op===operation.current){stop();setMessage('Microphone check finished. Test audio was not recorded or uploaded.');}},10000);
    }catch(issue){stream?.getTracks().forEach(track=>track.stop());if(mounted.current&&op===operation.current){stop();setError(audioErrorMessage(issue));}}
  }
  async function testSpeaker(){
    if(browserVoiceActive()||busy||testing)return;
    setBusy(true);setError('');setMessage('');const op=++operation.current;
    try{
      const context=new AudioContext();resources.current={context};await context.resume();await applyToneSpeaker(context,preference.outputId);
      if(!mounted.current||op!==operation.current)return;
      const tone=context.createOscillator(),gain=context.createGain();tone.frequency.value=660;gain.gain.setValueAtTime(.035,context.currentTime);gain.gain.exponentialRampToValueAtTime(.001,context.currentTime+.6);tone.connect(gain);gain.connect(context.destination);
      tone.onended=()=>{if(mounted.current&&op===operation.current){stop();setMessage('Speaker test finished. If you heard no tone, check your selected speaker and system volume.');}};
      tone.start();tone.stop(context.currentTime+.6);
    }catch(issue){if(mounted.current&&op===operation.current){stop();setError(audioErrorMessage(issue));}}
  }
  if(!ready)return <div role="status" aria-label="Loading audio devices"><Skeleton className="h-16 w-full"/><Skeleton className="mt-4 h-24 w-full"/></div>;
  return <div className="audio-device-settings">
    <div className="audio-settings-intro"><Badge variant="info">Local checks</Badge><p>Choose your microphone and speaker before calling. Tests stay in your browser and do not place a Twilio call.</p></div>
    {callActive&&<div className="review-message" role="status">A call is active in this tab. End it before changing devices or running audio tests.</div>}
    {error&&<div ref={errorNotice} className="review-message" role="alert">{error}</div>}
    <Card><CardHeader><CardTitle role="heading" aria-level={3}><Mic size={18} aria-hidden="true"/>Microphone</CardTitle></CardHeader><CardContent className="audio-device-fields"><div><Label htmlFor="audio-microphone">Microphone for calls</Label><Select value={preference.inputId} disabled={disabled} onValueChange={inputId=>choose({...preference,inputId})}><SelectTrigger id="audio-microphone"><SelectValue/></SelectTrigger><SelectContent><SelectItem value="default">System default microphone</SelectItem>{preference.inputId!=='default'&&!inputs.some(device=>device.deviceId===preference.inputId)&&<SelectItem value={preference.inputId} disabled>Saved microphone is disconnected</SelectItem>}{inputs.map((device,index)=><SelectItem key={device.deviceId} value={device.deviceId}>{device.label||`Microphone ${index+1}`}</SelectItem>)}</SelectContent></Select></div>
      <div><div className="audio-meter-label"><Label>Microphone level</Label><Badge variant={testing?detected?'success':'info':'neutral'}>{testing?detected?'Input detected':'Speak to check':'Not testing'}</Badge></div><Progress value={level} aria-label="Microphone level"/><p className="text-xs text-muted-foreground mt-2">The meter runs for up to ten seconds. Nothing is recorded or uploaded.</p></div>
      {testing?<Button variant="destructive" onClick={()=>{stop();setMessage('Microphone test stopped.');}}><Square size={15} aria-hidden="true"/>Stop microphone test</Button>:<Button variant="info-soft" disabled={disabled} onClick={()=>void testMicrophone()}><Mic size={16} aria-hidden="true"/>Test microphone</Button>}
    </CardContent></Card>
    <Card><CardHeader><CardTitle role="heading" aria-level={3}><Headphones size={18} aria-hidden="true"/>Speaker</CardTitle></CardHeader><CardContent className="audio-device-fields"><div><Label htmlFor="audio-speaker">Speaker for calls and ring sound</Label><Select value={preference.outputId} disabled={disabled||!speakerSupported} onValueChange={outputId=>choose({...preference,outputId})}><SelectTrigger id="audio-speaker"><SelectValue/></SelectTrigger><SelectContent><SelectItem value="default">System default speaker</SelectItem>{preference.outputId!=='default'&&!outputs.some(device=>device.deviceId===preference.outputId)&&<SelectItem value={preference.outputId} disabled>Saved speaker is disconnected</SelectItem>}{outputs.map((device,index)=><SelectItem key={device.deviceId} value={device.deviceId}>{device.label||`Speaker ${index+1}`}</SelectItem>)}</SelectContent></Select></div>
      {!speakerSupported&&<p className="text-sm text-muted-foreground">This browser uses your system speaker. Change the output in your device settings.</p>}<Button variant="info-soft" disabled={disabled} onClick={()=>void testSpeaker()}><Volume2 size={16} aria-hidden="true"/>Play speaker test</Button>
    </CardContent></Card>
    <div className="audio-settings-actions"><Button variant="outline" disabled={disabled} onClick={()=>void refresh()}><RefreshCw size={15} aria-hidden="true"/>Refresh devices</Button><Button variant="outline" disabled={disabled} onClick={()=>save({...defaultAudioPreferences})}>Use system defaults</Button><Button variant="info" disabled={disabled||!dirty} onClick={()=>save()}><Save size={16} aria-hidden="true"/>{busy?'Preparing audio...':'Save audio settings'}</Button></div>
    {message&&<p ref={statusNotice} role="status" className="audio-settings-message">{message}</p>}
  </div>;
}
