import 'server-only';
import {randomUUID} from 'node:crypto';
import {reviewDatabase} from '@/lib/review-db';
import {billingTransaction} from '@/lib/customer-access';
import {BillingError} from '@/lib/billing-config';
import {dataRequestTransition,type DataRequest,type DataRequestPage,type DataRequestStatus} from '@/lib/data-request-types';
const fields=`(SELECT business_name FROM veilcall_business_profiles p WHERE p.operator_id=veilcall_data_requests.operator_id) AS "businessName",id,operator_id AS "operatorId",kind,detail,status,revision,review_note AS "reviewNote",completion_reference AS "completionReference",created_at::text AS "createdAt",updated_at::text AS "updatedAt"`;
export async function listDataRequests(operatorId:string|null,cursor?:{date:string;id:string},openOnly=false):Promise<DataRequestPage>{
 const rows=(await reviewDatabase().query<DataRequest>(`SELECT ${fields} FROM veilcall_data_requests WHERE ($1::text IS NULL OR operator_id=$1) AND (NOT $2 OR status IN ('requested','processing')) AND ($3::timestamptz IS NULL OR (created_at,id)<($3::timestamptz,$4::uuid)) ORDER BY created_at DESC,id DESC LIMIT 26`,[operatorId,openOnly,cursor?.date??null,cursor?.id??null])).rows;
 const items=rows.slice(0,25),last=items.at(-1);return {items,nextCursor:rows.length>25&&last?Buffer.from(JSON.stringify({date:last.createdAt,id:last.id})).toString('base64url'):null};
}
export async function createDataRequest(operatorId:string,kind:'export'|'deletion',detail:string):Promise<void>{
 await billingTransaction(async client=>{
  const id=randomUUID();await client.query(`INSERT INTO veilcall_data_requests(id,operator_id,kind,detail,acknowledgement_version) VALUES($1,$2,$3,$4,'data-assistance-v1')`,[id,operatorId,kind,detail]);
  await client.query(`INSERT INTO veilcall_data_request_audit(id,request_id,actor_id,action,note) VALUES($1,$2,$3,'requested','Request submitted with data-assistance-v1 acknowledgement')`,[randomUUID(),id,operatorId]);
 });
}
export async function updateDataRequest(input:{id:string;revision:number;status:DataRequestStatus;note:string;reference:string;completedConfirmed?:boolean},actorId:string,owner=false):Promise<void>{
 await billingTransaction(async client=>{
  const row=(await client.query<DataRequest>(`SELECT ${fields} FROM veilcall_data_requests WHERE id=$1 AND ($2 OR operator_id=$3) FOR UPDATE`,[input.id,owner,actorId])).rows[0];
  if(!row)throw new BillingError('This data request is unavailable.',404);
  if(row.revision!==input.revision||!dataRequestTransition(row.status,input.status,owner))throw new BillingError('This request changed or the action is unavailable. Refresh and try again.',409);
  if(owner&&(!input.note.trim()||(input.status==='completed'&&(!input.reference.trim()||input.completedConfirmed!==true))))throw new BillingError('Record a decision note and, when completing, a secure delivery or retention reference.');
  await client.query(`UPDATE veilcall_data_requests SET status=$2,review_note=$3,completion_reference=$4,completed_confirmed_at=CASE WHEN $2='completed' THEN now() ELSE completed_confirmed_at END,revision=revision+1,updated_at=now() WHERE id=$1`,[row.id,input.status,owner?input.note:row.reviewNote,owner?input.reference:row.completionReference]);
  await client.query('INSERT INTO veilcall_data_request_audit(id,request_id,actor_id,action,note) VALUES($1,$2,$3,$4,$5)',[randomUUID(),row.id,actorId,input.status,input.note]);
 });
}
