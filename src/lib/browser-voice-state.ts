export function notifyOutboundActivity(active:boolean){
  if(typeof window==='undefined')return;
  if(active)document.documentElement.dataset.outboundCall='true';else delete document.documentElement.dataset.outboundCall;
  window.dispatchEvent(new CustomEvent('veilcall:outbound',{detail:active}));
}
export function browserVoiceActive(){
  return typeof document!=='undefined'&&!!(document.documentElement.dataset.outboundCall||document.documentElement.dataset.incomingCall);
}
export function openAudioSettings(){
  if(typeof window!=='undefined')window.dispatchEvent(new Event('veilcall:open-audio-settings'));
}
