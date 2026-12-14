import 'server-only';
import {randomUUID} from 'node:crypto';
import type {PoolClient} from 'pg';
import {reviewDatabase} from '@/lib/review-db';
import {billingTransaction} from '@/lib/customer-access';
import {BillingError} from '@/lib/billing-config';
import {launchFeatures,type LaunchFeature,type LaunchControls} from '@/lib/launch-control-types';

export async function launchControls(client?:PoolClient):Promise<LaunchControls>{
 const row=(await (client??reviewDatabase()).query<LaunchControls>('SELECT revision,self_service,trials,new_numbers FROM veilcall_launch_controls WHERE singleton=true'+(client?' FOR SHARE':''))).rows[0];
 if(!row)throw new BillingError('Service controls are temporarily unavailable.',503);
 return row;
}
export async function requireLaunchFeature(feature:LaunchFeature,client?:PoolClient){
 if(!(await launchControls(client))[feature])throw new BillingError(feature==='trials'?'New free trials are currently paused. You can review the paid plan in Billing & credit.':feature==='new_numbers'?'New phone-number requests are currently paused while provider paperwork is completed.':'Automatic phone setup is currently paused. Your account is saved; contact support if you need help.',409);
}
export async function changeLaunchControl(actor:string,value:unknown){
 const input=value as Record<string,unknown>|null;
 if(!input||Array.isArray(input)||Object.keys(input).some(key=>!['feature','enabled','revision'].includes(key))||!launchFeatures.includes(input.feature as LaunchFeature)||typeof input.enabled!=='boolean'||!Number.isSafeInteger(input.revision)||Number(input.revision)<0)throw new BillingError('Choose a service control and refresh its current state.');
 const feature=input.feature as LaunchFeature;
 return billingTransaction(async client=>{
  // Column identifiers are selected exclusively from the fixed allowlist above.
  const result=await client.query(`UPDATE veilcall_launch_controls SET ${feature}=$1,revision=revision+1,updated_at=now() WHERE singleton=true AND revision=$2 RETURNING revision`,[input.enabled,input.revision]);
  if(!result.rowCount)throw new BillingError('Service controls changed in another session. Refresh before saving.',409);
  await client.query('INSERT INTO veilcall_launch_audit(id,actor_id,feature,enabled,revision) VALUES($1,$2,$3,$4,$5)',[randomUUID(),actor,feature,input.enabled,result.rows[0].revision]);
  return launchControls(client);
 });
}
