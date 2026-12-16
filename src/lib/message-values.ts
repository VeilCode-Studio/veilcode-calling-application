export interface TextMessage {
  sid:string;direction:'inbound'|'outbound';peer:string;business:string;body:string;
  status:string;errorCode:string|null;createdAt:string;
}
export interface Conversation {peer:string;contactName:string|null;lastBody:string;lastDirection:'inbound'|'outbound';lastAt:string;unread:number}
export const maxMessageLength=1000;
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
