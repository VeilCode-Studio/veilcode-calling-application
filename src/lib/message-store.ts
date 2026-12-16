import "server-only";
import { reviewDatabase } from "@/lib/review-db";
import type { Conversation, TextMessage } from "@/lib/message-values";

const fields=`m.message_sid AS sid,m.direction,m.peer_number AS peer,m.business_number AS business,m.body,m.status,m.error_code AS "errorCode",m.created_at AS "createdAt"`;
type Row=Omit<TextMessage,"createdAt">&{createdAt:Date};
const serialize=(row:Row):TextMessage=>({...row,createdAt:new Date(row.createdAt).toISOString()});

export async function saveMessage(input:{sid:string;operatorId:string;direction:'inbound'|'outbound';peer:string;business:string;body:string;status:string}){
  await reviewDatabase().query(`INSERT INTO veilcall_messages(message_sid,operator_id,direction,peer_number,business_number,body,status,read_at)
    VALUES($1,$2,$3,$4,$5,$6,$7,CASE WHEN $3='outbound' THEN now() ELSE NULL END)
    ON CONFLICT(message_sid) DO NOTHING`,[input.sid,input.operatorId,input.direction,input.peer,input.business,input.body.slice(0,1600),input.status.slice(0,30)]);
}
export async function updateMessageStatus(sid:string,status:string,errorCode:string|null){
  // Delivery callbacks can arrive out of order; a final state is never moved back.
  await reviewDatabase().query(`UPDATE veilcall_messages SET status=$2,error_code=$3,updated_at=now()
    WHERE message_sid=$1 AND status NOT IN ('delivered','undelivered','failed','received','read')`,[sid,status.slice(0,30),errorCode?.slice(0,20)??null]);
}
export async function listConversations(operatorId:string):Promise<Conversation[]>{
  const result=await reviewDatabase().query<Omit<Conversation,"lastAt">&{lastAt:Date}>(`SELECT DISTINCT ON (m.peer_number) m.peer_number AS peer,
      (SELECT p.name FROM veilcall_contacts p WHERE p.operator_id=m.operator_id AND p.phone_number=m.peer_number LIMIT 1) AS "contactName",
      m.body AS "lastBody",m.direction AS "lastDirection",m.status AS "lastStatus",m.created_at AS "lastAt",
      (SELECT count(*)::int FROM veilcall_messages u WHERE u.operator_id=m.operator_id AND u.peer_number=m.peer_number AND u.direction='inbound' AND u.read_at IS NULL) AS unread
    FROM veilcall_messages m WHERE m.operator_id=$1 ORDER BY m.peer_number,m.created_at DESC`,[operatorId]);
  return result.rows.map(row=>({...row,lastAt:new Date(row.lastAt).toISOString()})).sort((a,b)=>b.lastAt.localeCompare(a.lastAt)).slice(0,100);
}
export async function listThread(operatorId:string,peer:string):Promise<TextMessage[]>{
  const result=await reviewDatabase().query<Row>(`SELECT * FROM (SELECT ${fields} FROM veilcall_messages m
    WHERE m.operator_id=$1 AND m.peer_number=$2 ORDER BY m.created_at DESC LIMIT 200) recent ORDER BY "createdAt"`,[operatorId,peer]);
  return result.rows.map(serialize);
}
export async function markThreadRead(operatorId:string,peer:string){
  await reviewDatabase().query(`UPDATE veilcall_messages SET read_at=now() WHERE operator_id=$1 AND peer_number=$2 AND direction='inbound' AND read_at IS NULL`,[operatorId,peer]);
}
