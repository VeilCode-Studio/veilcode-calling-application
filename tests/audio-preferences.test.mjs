import assert from 'node:assert/strict';
import test from 'node:test';
import {createRequire} from 'node:module';
import {loadModule} from './support/load-typescript.mjs';
const audio=loadModule('../src/lib/audio-preferences.ts'),quality=loadModule('../src/lib/call-quality.ts');

test('audio preferences default safely, persist only device IDs and reject malformed values',()=>{
  let saved=null;const storage={getItem:()=>saved,setItem:(_key,value)=>{saved=value;}};
  assert.deepEqual(audio.readAudioPreferences(storage),{inputId:'default',outputId:'default'});
  assert.equal(audio.saveAudioPreferences({inputId:'mic-a',outputId:'speaker-a',extra:'not persisted'},storage),true);
  assert.deepEqual(JSON.parse(saved),{inputId:'mic-a',outputId:'speaker-a'});
  assert.deepEqual(audio.readAudioPreferences(storage),{inputId:'mic-a',outputId:'speaker-a'});
  for(const input of ['bad JSON','{}','{"inputId":"","outputId":"default"}']){saved=input;assert.deepEqual(audio.readAudioPreferences(storage),{inputId:'default',outputId:'default'});}
  assert.equal(audio.saveAudioPreferences({inputId:'x'.repeat(513),outputId:'default'},storage),false);
  const blocked={getItem:()=>{throw new Error('blocked');},setItem:()=>{throw new Error('blocked');}};
  assert.deepEqual(audio.readAudioPreferences(blocked),{inputId:'default',outputId:'default'});assert.equal(audio.saveAudioPreferences({inputId:'mic',outputId:'default'},blocked),false);
});
test('selected microphones use exact constraints and never request a camera',()=>{
  assert.deepEqual(audio.audioConstraints({inputId:'mic-a',outputId:'speaker-a'}),{audio:{deviceId:{exact:'mic-a'}},video:false});
  assert.deepEqual(audio.audioConstraints({inputId:'default',outputId:'default'}),{audio:true,video:false});
});
test('permission/device checks always release temporary microphone tracks, including speaker failures',async()=>{
  const descriptor=Object.getOwnPropertyDescriptor(globalThis,'navigator');let stopped=0,requested;
  Object.defineProperty(globalThis,'navigator',{configurable:true,value:{mediaDevices:{getUserMedia:async constraints=>{requested=constraints;return {getTracks:()=>[{stop:()=>{stopped++;}}]};},enumerateDevices:async()=>[]}}});
  try{
    await audio.checkAudioDevices({inputId:'mic-a',outputId:'default'});assert.equal(stopped,1);assert.equal(requested.audio.deviceId.exact,'mic-a');
    await assert.rejects(audio.checkAudioDevices({inputId:'mic-a',outputId:'missing-speaker'}));assert.equal(stopped,2);
  }finally{if(descriptor)Object.defineProperty(globalThis,'navigator',descriptor);else delete globalThis.navigator;}
});
test('SDK speaker selection is explicit and does not create a persistent microphone stream',async()=>{
  const applied=[],device={audio:{isOutputSelectionSupported:true,availableOutputDevices:new Map([['speaker-a',{}],['default',{}]]),speakerDevices:{set:async id=>applied.push(id)},setInputDevice:()=>{throw new Error('Persistent capture is forbidden');}}};
  await audio.applyCallSpeaker({}, {inputId:'default',outputId:'default'});await audio.applyCallSpeaker(device,{inputId:'mic-a',outputId:'speaker-a'});await audio.applyCallSpeaker(device,{inputId:'default',outputId:'default'});assert.deepEqual(applied,['speaker-a','default']);
  await assert.rejects(audio.applyCallSpeaker({audio:{isOutputSelectionSupported:false}},{inputId:'default',outputId:'speaker-a'}),/system defaults/);
});
test('audio errors and call quality warnings give concrete actions without exposing internal IDs',()=>{
  assert.match(audio.audioErrorMessage({name:'NotAllowedError'}),/browser site settings/);
  assert.match(audio.audioErrorMessage({name:'OverconstrainedError'}),/choose another device/);
  assert.match(quality.qualityWarningMessage(['high-jitter']),/pause large downloads/);
  assert.match(quality.qualityWarningMessage(['constant-audio-input-level']),/microphone/);
  assert.doesNotMatch(quality.qualityWarningMessage(['unrecognized-internal-code']),/unrecognized-internal-code/);
});

test('system-default selection waits for real SDK output-device enumeration instead of rejecting the first call',async()=>{
  const Collection=createRequire(import.meta.url)('../node_modules/@twilio/voice-sdk/es5/twilio/outputdevicecollection.js').default;
  const devices=new Map(),speakerDevices=new Collection('speaker',devices,async()=>{},true);
  await assert.rejects(speakerDevices.set('default'),/Devices not found/);
  const output={deviceId:'default',kind:'audiooutput',label:'Default speaker'};
  const timer=setTimeout(()=>devices.set('default',output),20);
  try{await audio.applyCallSpeaker({audio:{isOutputSelectionSupported:true,availableOutputDevices:devices,speakerDevices}},{inputId:'default',outputId:'default'});assert.equal(speakerDevices.get().has(output),true);}finally{clearTimeout(timer);}
});
