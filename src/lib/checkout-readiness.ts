import 'server-only';
import {reviewDatabase} from '@/lib/review-db';
import type {BillingSummary} from '@/lib/billing-types';
export async function checkoutReadiness(operatorId:string,offerId:string|null,blocked:boolean):Promise<NonNullable<BillingSummary['checkoutReadiness']>>{
  const result=await reviewDatabase().query<{offer:boolean;approved:boolean;number:boolean;policies:boolean;service:boolean}>(`SELECT
    (o.id IS NOT NULL AND NOT c.paused AND o.provider_account_sid=$3) AS offer,
    EXISTS(SELECT 1 FROM veilcall_operator_access a WHERE a.operator_id=$1 AND a.status='approved') AS approved,
    EXISTS(SELECT 1 FROM veilcall_caller_identities i WHERE i.operator_id=$1 AND i.status='active' AND i.account_sid=o.provider_account_sid AND (o.config->'rates' ? i.phone_number OR o.config->>'selfServe'='true')) AS number,
    EXISTS(SELECT 1 FROM veilcall_policy_acceptances p WHERE p.operator_id=$1 AND p.offer_id=o.id) AS policies,
    EXISTS(SELECT 1 FROM veilcall_policy_acceptances p WHERE p.operator_id=$1 AND p.offer_id=o.id AND (p.immediate_service_requested OR p.accepted_at<=now()-interval '14 days' OR EXISTS(SELECT 1 FROM veilcall_service_start_requests s WHERE s.operator_id=$1 AND s.offer_id=o.id))) AS service
    FROM veilcall_pilot_control c LEFT JOIN veilcall_pilot_offers o ON o.id=c.active_id AND o.id=$2 WHERE c.singleton=true`,[operatorId,offerId,process.env.TWILIO_ACCOUNT_SID?.trim()]);
  const flags=result.rows[0];
  const checks=[
    {key:'offer',label:'Published payment offer',ready:flags?.offer===true,detail:'An active offer must match the current calling provider.'},
    {key:'account',label:'Customer account access',ready:flags?.approved===true,detail:'Complete your account setup. Eligible verified-email accounts can get access automatically; restricted accounts need support.'},
    {key:'number',label:'Assigned number and published rates',ready:flags?.number===true,detail:'Verify a number you control so the published calling rates can apply to your account. Owner calling access is separate.'},
    {key:'policies',label:'Service policies accepted',ready:flags?.policies===true,detail:'Review and accept the current service agreement on this billing page.'},
    {key:'service',label:'Service start eligibility',ready:flags?.service===true,detail:'The agreed start date must be eligible. Without an immediate-service request, the waiting period is 14 days.'},
    {key:'billing',label:'Billing account available',ready:!blocked,detail:'Paused accounts need support review before a new payment.'},
  ];
  return {eligible:checks.every(check=>check.ready),checks};
}
