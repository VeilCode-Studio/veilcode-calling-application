import 'server-only';
import {randomUUID} from 'node:crypto';
import type {PoolClient} from 'pg';
import {reviewDatabase} from '@/lib/review-db';
import {billingTransaction} from '@/lib/customer-access';
import {BillingError} from '@/lib/billing-config';
export interface DoNotCallEntry {phone:string;reason:string;blockedAt:string}
export async function listDoNotCall(operatorId:string,after=''):Promise<{items:DoNotCallEntry[];next:string|null}>{
  const rows=(await reviewDatabase().query<DoNotCallEntry>(`SELECT phone_number AS phone,reason,blocked_at::text AS "blockedAt" FROM veilcall_do_not_call WHERE operator_id=$1 AND phone_number>$2 ORDER BY phone_number LIMIT 51`,[operatorId,after])).rows;
  const items=rows.slice(0,50);return {items,next:rows.length>50?items.at(-1)!.phone:null};
}
export async function assertCanCall(operatorId:string,phone:string,client?:PoolClient):Promise<void>{
  // In paid admission transactions serialize against a simultaneous block change.
  if(client)await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',[JSON.stringify([operatorId,phone])]);
  const result=await (client??reviewDatabase()).query('SELECT 1 FROM veilcall_do_not_call WHERE operator_id=$1 AND phone_number=$2',[operatorId,phone]);
  if(result.rowCount)throw new BillingError('This number is on your Do Not Call list. Review it in Contacts before calling.',403);
}
export async function setDoNotCall(operatorId:string,phone:string,blocked:boolean,reason:string):Promise<void>{
  await billingTransaction(async client=>{
    await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',[JSON.stringify([operatorId,phone])]);
    const result=blocked?await client.query(`INSERT INTO veilcall_do_not_call(operator_id,phone_number,reason) VALUES($1,$2,$3) ON CONFLICT(operator_id,phone_number) DO NOTHING RETURNING operator_id`,[operatorId,phone,reason]):await client.query('DELETE FROM veilcall_do_not_call WHERE operator_id=$1 AND phone_number=$2 RETURNING operator_id',[operatorId,phone]);
    if(result.rowCount)await client.query('INSERT INTO veilcall_do_not_call_audit(id,operator_id,phone_number,action,reason) VALUES($1,$2,$3,$4,$5)',[randomUUID(),operatorId,phone,blocked?'block':'unblock',reason]);
  });
}
