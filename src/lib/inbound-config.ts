import 'server-only';
import {isApprovedOperator} from '@/lib/access';

export interface InboundRoute {number:string;operatorId:string}
// Deliberately limited to the legacy pilot until inbound customer pricing exists.
export function inboundRoutes():InboundRoute[] {
  if(process.env.TWILIO_INBOUND_ENABLED!=='true')return [];
  const parsed:unknown=JSON.parse(process.env.TWILIO_INBOUND_ROUTES??'[]');
  if(!Array.isArray(parsed)||parsed.length>50)throw new Error('Invalid inbound routes');
  const numbers=new Set<string>();
  return parsed.map((item:InboundRoute)=>{
    if(!item||typeof item.number!=='string'||!/^\+[1-9]\d{6,14}$/.test(item.number)||typeof item.operatorId!=='string'||!isApprovedOperator(item.operatorId)||numbers.has(item.number))throw new Error('Invalid inbound route');
    numbers.add(item.number);return {number:item.number,operatorId:item.operatorId};
  });
}
export function inboundIdentity(userId:string){return `inbound_${userId}`;}
