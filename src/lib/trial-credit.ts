import 'server-only';
import type {PoolClient} from 'pg';
import type {BillingAccount} from '@/lib/billing-types';
import {BillingError} from '@/lib/billing-config';
import {reviewDatabase} from '@/lib/review-db';
export interface TrialState {creditMicro:number;usedMicro:number;heldMicro:number;availableMicro:number;expiresAt:string;active:boolean}
export const paidAccountReady=(a:BillingAccount)=>a.mode==='live'&&!a.blocked&&a.subscriptionStatus==='active'&&!!a.paidUntil&&Date.parse(a.paidUntil)>Date.now();
export async function trialState(operatorId:string):Promise<TrialState|null>{
 return (await reviewDatabase().query<TrialState>(`SELECT credit_micro AS "creditMicro",used_micro AS "usedMicro",held_micro AS "heldMicro",CASE WHEN expires_at>now() THEN credit_micro-used_micro-held_micro ELSE 0 END AS "availableMicro",expires_at::text AS "expiresAt",expires_at>now() AS active FROM veilcall_trial_grants WHERE operator_id=$1`,[operatorId])).rows[0]??null;
}
export async function trialFunds(client:PoolClient,accountId:string){
 const row=(await client.query<{availableMicro:number;valid:boolean;expiresAt:string}>(`SELECT credit_micro-used_micro-held_micro AS "availableMicro",expires_at>now() AS valid,expires_at::text AS "expiresAt" FROM veilcall_trial_grants WHERE account_id=$1 FOR UPDATE`,[accountId])).rows[0];return row??null;
}
export async function assertCallFunding(client:PoolClient,account:BillingAccount,funding:string){
 if(account.mode!=='live'||account.blocked)throw new BillingError('Calling access is paused.',403);
 if(funding==='trial'){const trial=await trialFunds(client,account.id);if(!trial?.valid)throw new BillingError('Your free trial has ended. Choose a plan and add calling credit.',402);return;}
 if(!paidAccountReady(account))throw new BillingError('Choose a plan and add calling credit to continue.',402);
}
