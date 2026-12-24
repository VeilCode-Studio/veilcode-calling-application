export interface TextMessage {
  sid:string;direction:'inbound'|'outbound';peer:string;business:string;body:string;
  status:string;errorCode:string|null;createdAt:string;
}
export interface Conversation {peer:string;contactName:string|null;lastBody:string;lastDirection:'inbound'|'outbound';lastStatus:string;lastAt:string;unread:number}
export const isFailedMessage=(message:{direction:string;status:string})=>message.direction==='outbound'&&['failed','undelivered'].includes(message.status);
// Plain-language reasons for Twilio's messaging error codes.
const failureReasons:Record<string,string>={
  '21211':'The number is not valid.',
  '21408':'Texting to this country is not enabled on your Twilio account.',
  '21610':'This person has opted out of texts from your number.',
  '21612':'This number cannot be reached by text from your number.',
  '21614':'This number cannot receive texts. It may be a landline.',
  '30003':'The phone was unreachable. It may be switched off or out of signal.',
  '30004':'The recipient’s phone or carrier blocked the message.',
  '30005':'The number does not exist or is no longer in service.',
  '30006':'The number is a landline or cannot receive texts.',
  '30007':'The carrier filtered this message as possible spam.',
  '30008':'The carrier could not deliver the message.',
  '30032':'Your toll-free number is not verified for texting yet.',
  '30034':'Your US number is not registered for texting (A2P 10DLC) yet.',
};
export function failureReason(code:string|null|undefined):string{
  return (code&&failureReasons[code])||'The carrier did not deliver this message.';
}
export const maxMessageLength=1000;
// Texts can come from a full number, a short code ("12345") or a name ("AWS").
// Only full numbers can be texted or called back. Matches migration 024.
export const isPhonePeer=(value:string)=>/^\+[1-9]\d{1,14}$/.test(value);
export const isMessagePeer=(value:string)=>isPhonePeer(value)||/^[A-Za-z0-9][A-Za-z0-9 ._&-]{0,14}$/.test(value);
const optOutWords=new Set(['STOP','STOPALL','UNSUBSCRIBE','CANCEL','END','QUIT','OPTOUT','REVOKE']);
export function isOptOut(body:string):boolean{return optOutWords.has(body.trim().toUpperCase().replace(/[^A-Z]/g,''));}
export function validateMessageBody(value:unknown):string|null{
  if(typeof value!=='string')return null;
  const body=value.replace(/\r\n/g,'\n').trim();
  return body.length>=1&&body.length<=maxMessageLength?body:null;
}
// A single GSM-7 segment is 160 characters; Unicode drops it to 70.
export function messageSegments(body:string):number{
  if(!body)return 0;
  const unicode=/[^\x20-\x7E\n£¥èéùìòÇØøÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ¤¡ÄÖÑÜ§¿äöñüà€]/.test(body);
  const single=unicode?70:160,multi=unicode?67:153;
  return body.length<=single?1:Math.ceil(body.length/multi);
}
