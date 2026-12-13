import type {Device} from '@twilio/voice-sdk';
export interface AudioPreferences {inputId:string;outputId:string}
export const defaultAudioPreferences:Readonly<AudioPreferences>={inputId:'default',outputId:'default'};
export const audioPreferenceKey='veilcall:audio-devices:v1';
type AudioStorage=Pick<Storage,'getItem'|'setItem'>;
const validId=(id:unknown):id is string=>typeof id==='string'&&id.length>0&&id.length<=512&&!/[\u0000-\u001f]/.test(id);
export function readAudioPreferences(storage?:AudioStorage):AudioPreferences {
  try{
    const source=storage??window.localStorage,value=JSON.parse(source.getItem(audioPreferenceKey)??'null');
    if(value&&validId(value.inputId)&&validId(value.outputId))return {inputId:value.inputId,outputId:value.outputId};
  }catch{/* Defaults remain usable when browser storage is unavailable. */}
  return {...defaultAudioPreferences};
}
export function saveAudioPreferences(value:AudioPreferences,storage?:AudioStorage):boolean {
  if(!validId(value.inputId)||!validId(value.outputId))return false;
  try{(storage??window.localStorage).setItem(audioPreferenceKey,JSON.stringify({inputId:value.inputId,outputId:value.outputId}));return true;}catch{return false;}
}
export function audioConstraints(value:AudioPreferences):MediaStreamConstraints {
  return {audio:value.inputId==='default'?true:{deviceId:{exact:value.inputId}},video:false};
}
export class AudioSetupError extends Error{}
export function audioErrorMessage(error:unknown):string {
  if(error instanceof AudioSetupError)return error.message;
  const name=error&&typeof error==='object'&&'name' in error?error.name:'';
  if(name==='NotAllowedError'||name==='SecurityError')return 'Microphone access is blocked. Allow it in your browser site settings, then try again.';
  if(['NotFoundError','DevicesNotFoundError','OverconstrainedError','ConstraintNotSatisfiedError'].includes(String(name)))return 'The selected audio device is unavailable. Reconnect it or choose another device in Audio settings.';
  if(name==='NotReadableError'||name==='TrackStartError')return 'Your microphone may be in use by another app. Close that app and try again.';
  return 'Audio could not be prepared. Check your microphone, speaker and browser permissions.';
}
export function supportsSpeakerSelection():boolean {
  return typeof HTMLMediaElement!=='undefined'&&typeof HTMLMediaElement.prototype.setSinkId==='function'&&typeof AudioContext!=='undefined'&&typeof (AudioContext.prototype as AudioContext&{setSinkId?:unknown}).setSinkId==='function';
}
export async function checkAudioDevices(preference:AudioPreferences):Promise<void>{
  if(!navigator.mediaDevices?.getUserMedia)throw new AudioSetupError('Audio requires HTTPS and a compatible browser with microphone access.');
  const stream=await navigator.mediaDevices.getUserMedia(audioConstraints(preference));
  try{
    if(preference.outputId!=='default'){
      if(!supportsSpeakerSelection())throw new AudioSetupError('Speaker selection is unavailable in this browser. Choose system defaults in Audio settings.');
      const devices=await navigator.mediaDevices.enumerateDevices();
      if(!devices.some(device=>device.kind==='audiooutput'&&device.deviceId===preference.outputId))throw new AudioSetupError('Your selected speaker is disconnected. Choose another speaker or system defaults in Audio settings.');
    }
  }finally{stream.getTracks().forEach(track=>track.stop());}
}
export async function applyCallSpeaker(device:Device,preference:AudioPreferences):Promise<void>{
  const audio=device.audio;
  if(preference.outputId==='default'){
    // Incoming receivers are reused across calls; reset a previously selected sink.
    if(audio?.isOutputSelectionSupported)try{await audio.speakerDevices.set('default');}catch{throw new AudioSetupError('Your system speaker could not be selected. Check your audio output and try again.');}
    return;
  }
  if(!audio?.isOutputSelectionSupported)throw new AudioSetupError('This browser cannot use the selected speaker. Choose system defaults in Audio settings.');
  // A newly created SDK device enumerates asynchronously. Allow that initial
  // enumeration to finish, without setting a persistent microphone stream.
  for(let attempt=0;attempt<10&&!audio.availableOutputDevices.has(preference.outputId);attempt++)await new Promise(resolve=>setTimeout(resolve,100));
  try{await audio.speakerDevices.set(preference.outputId);}catch{throw new AudioSetupError('The selected speaker could not be used. Reconnect it or choose another speaker in Audio settings.');}
}
export async function applyToneSpeaker(context:AudioContext,outputId:string):Promise<void>{
  const target=context as AudioContext&{setSinkId?:(id:string)=>Promise<void>};
  if(outputId!=='default'&&!target.setSinkId)throw new AudioSetupError('Use system defaults for ring sound in this browser.');
  if(target.setSinkId)try{await target.setSinkId(outputId==='default'?'':outputId);}catch{throw new AudioSetupError('The selected speaker is unavailable for ring sound. Choose another speaker in Audio settings.');}
}
