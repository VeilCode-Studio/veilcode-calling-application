import 'server-only';
import type {CallReservation} from '@/lib/billing-types';
import {SettlementEvidenceError,type TwilioSettlementProof} from '@/lib/twilio-settlement-proof';
const terminal=['completed','busy','failed','no-answer','canceled'];
function incomingDuration(status:string,value:unknown):number{
 if(!terminal.includes(status))throw new SettlementEvidenceError('provider-pending');
 if(status!=='completed'&&(value===null||value===''))return 0;
 if(typeof value!=='string'||!/^\d{1,6}$/.test(value))throw new SettlementEvidenceError('provider-pending');
 const seconds=Number(value);if(seconds>86400||(status!=='completed'&&seconds!==0))throw new SettlementEvidenceError('duration-invalid',true);return seconds;
}
export function incomingSettlementSeconds(reservation:CallReservation,accountSid:string,proof:TwilioSettlementProof):number{
 const parent=proof?.parent,child=proof?.child;
 if(reservation.direction!=='inbound'||reservation.mode!=='live'||!/^AC[0-9a-f]{32}$/.test(accountSid)||accountSid==='AC'+'0'.repeat(32)||proof?.source!=='twilio-api'||proof.accountSid!==accountSid||!parent||!/^CA[0-9a-f]{32}$/.test(parent.sid)||parent.sid!==reservation.callSid||parent.accountSid!==accountSid||parent.parentCallSid!==null||parent.direction!=='inbound'||parent.to!==reservation.to||parent.from!==reservation.from)throw new SettlementEvidenceError('provider-mismatch',true);
 const seconds=incomingDuration(parent.status,parent.duration);
 if(child){
  if(!/^CA[0-9a-f]{32}$/.test(child.sid)||child.sid===parent.sid||child.parentCallSid!==parent.sid||child.accountSid!==accountSid||child.direction!=='outbound-dial'||child.to!==`client:inbound_${reservation.operatorId}`||child.from!==reservation.from)throw new SettlementEvidenceError('provider-mismatch',true);
  const childSeconds=incomingDuration(child.status,child.duration);if(childSeconds>seconds||(parent.status!=='completed'&&childSeconds>0))throw new SettlementEvidenceError('duration-invalid',true);
 }else if(parent.status==='completed')throw new SettlementEvidenceError('provider-pending');
 // Canonical terminal unanswered root permits zero settlement without inventing
 // a missing browser leg. A completed root with a missing child remains held.
 return seconds;
}
