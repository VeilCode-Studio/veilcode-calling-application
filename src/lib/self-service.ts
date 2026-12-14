import 'server-only';
import {reviewDatabase} from '@/lib/review-db';
import {createHash,randomUUID} from 'node:crypto';
import {clerkClient} from '@clerk/nextjs/server';
import {BillingError,liveBillingEnabled} from '@/lib/billing-config';
import {pilotControl,acceptPolicies,policyServiceReady} from '@/lib/pilot-store';
import {billingTransaction,getOperatorAccess} from '@/lib/customer-access';
import {getBillingAccount,lockBillingAccount} from '@/lib/billing-store';
import {getBusinessProfile,listCallerIdentities,listNumberRequests,saveBusinessProfile} from '@/lib/number-store';
import {isApprovedOperator} from '@/lib/access';
import {normalizeCallerNumber,businessCountries} from '@/lib/number-validation';
import {startNumberVerification,assertNotConfiguredNumber,numberVerificationEnabled} from '@/lib/number-service';
import {trialState} from '@/lib/trial-credit';
import {dailyTrialLimit} from '@/lib/self-service-values';
import {launchControls,requireLaunchFeature} from '@/lib/launch-controls';
export async function verifiedSignupIdentity(operatorId:string){
 const user=await (await clerkClient()).users.getUser(operatorId);
 const email=user.emailAddresses.find(row=>row.id===user.primaryEmailAddressId);
 if(user.banned||user.locked||email?.verification?.status!=='verified')throw new BillingError('Verify your sign-in email before continuing. If your account is restricted, contact support.',403);
 return {email:email.emailAddress.trim().toLowerCase(),name:[user.firstName,user.lastName].filter(Boolean).join(' ')||user.username||''};
}
export async function selfServiceRelease(feature:'self_service'|'trials'='self_service'){
 const control=await pilotControl();
 if(!liveBillingEnabled()||control.paused||control.active?.config.selfServe!==true||control.active.providerAccountSid!==process.env.TWILIO_ACCOUNT_SID?.trim())throw new BillingError('The current trial offer is not published yet. You can verify your phone while the owner prepares it.',409);
 await requireLaunchFeature(feature);return control.active;
}
export async function activateEligibleAccount(operatorId:string){
 await billingTransaction(async client=>{
  const row=(await client.query(`INSERT INTO veilcall_operator_access(operator_id,status,review_note) VALUES($1,'approved','Verified-email self-service onboarding') ON CONFLICT(operator_id) DO UPDATE SET status='approved',revision=veilcall_operator_access.revision+1,review_note='Verified-email self-service onboarding',updated_at=now() WHERE veilcall_operator_access.status='pending' RETURNING operator_id`,[operatorId])).rows[0];
  if(row)await client.query(`INSERT INTO veilcall_access_audit(id,operator_id,actor_id,action,note) VALUES($1,$2,$2,'self_service_approved','Verified email; manual account approval not required')`,[randomUUID(),operatorId]);
  const access=(await client.query('SELECT status FROM veilcall_operator_access WHERE operator_id=$1 FOR SHARE',[operatorId])).rows[0];if(access?.status!=='approved')throw new BillingError('This account needs support review before calling can be enabled.',403);
 });
}
export async function launchSummary(operatorId:string){
 const control=await pilotControl(),profile=await getBusinessProfile(operatorId);
 let identity:{email:string;name:string}|null=null,emailError='';try{identity=await verifiedSignupIdentity(operatorId);}catch(error){emailError=error instanceof BillingError?error.message:'Your sign-in identity could not be checked. Try again.';}
 const gates=await launchControls();
 const ready=liveBillingEnabled()&&!control.paused&&control.active?.config.selfServe===true&&control.active.providerAccountSid===process.env.TWILIO_ACCOUNT_SID?.trim();
 const enabled=ready;
 const verificationEnabled=gates.self_service&&numberVerificationEnabled();
 const verificationIssue=!gates.self_service?'Automatic phone setup is paused by the app owner. Contact support if you need help.':!verificationEnabled?'Phone verification is temporarily unavailable. Contact support or try again shortly.':'';
 const trialIssue=!gates.trials?'New free trials are paused by the app owner.':!ready?'The current trial offer has not been published yet. You can verify your phone first.':'';
 const legacy=isApprovedOperator(operatorId);
 const access=legacy?null:await getOperatorAccess(operatorId);
 const accessError=access&&['rejected','suspended'].includes(access.status)?'This account needs support review before calling can be enabled.':'';
 const [requests,identities,trial]=await Promise.all([listNumberRequests(operatorId),listCallerIdentities(operatorId),trialState(operatorId)]);
 const paidRow=(await reviewDatabase().query("SELECT 1 FROM veilcall_billing_accounts WHERE operator_id=$1 AND mode='live' AND subscription_status='active' AND paid_until>now()",[operatorId])).rowCount;
 const offer=control.active;
 return {enabled,verificationIssue,trialIssue,trialEnabled:ready&&gates.trials,newNumberRequestsEnabled:gates.new_numbers,legacy,paid:!!paidRow,identity:{name:profile?.contactName||identity?.name||'',emailVerified:!!identity},profile,requests,identities,trial,emailError,accessError,verificationEnabled,
 offer:offer?{id:offer.id,monthlyCents:offer.config.monthlyCents,topups:offer.config.topups,policies:offer.config.policies,serviceReady:await policyServiceReady(operatorId,offer.id)}:null};
}
export async function startSelfService(operatorId:string,value:unknown){
 await requireLaunchFeature('self_service');
 if(!numberVerificationEnabled())throw new BillingError('Phone verification is temporarily unavailable. Contact support or try again shortly.',503);
 await verifiedSignupIdentity(operatorId);
 const input=value as Record<string,unknown>|null;
 if(!input||Object.keys(input).some(key=>!['name','country','phone','consent'].includes(key))||typeof input.name!=='string'||!input.name.trim()||input.name.trim().length>120||/[\u0000-\u001f]/.test(input.name)||typeof input.country!=='string'||!businessCountries.some(row=>row.code===input.country)||input.consent!==true)throw new BillingError('Enter your name, country and phone number, and agree to receive the verification call.');
 const phone=normalizeCallerNumber(input.phone);if(!phone)throw new BillingError('Enter your own phone number with its country code.');assertNotConfiguredNumber(phone);
 // Never overwrite an existing business profile just to reduce signup fields.
 if(!await getBusinessProfile(operatorId))await saveBusinessProfile(operatorId,{businessName:input.name.trim(),contactName:input.name.trim(),businessCountry:input.country,website:'',purpose:'Personal or business browser calling through VeilCall.'});
 await activateEligibleAccount(operatorId);
 const identities=await listCallerIdentities(operatorId);if(identities.some(row=>row.number===phone&&row.status==='active'))return {verified:true};
 let id='';await billingTransaction(async client=>{
  await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',['number-request:'+operatorId]);
  const assigned=await client.query('SELECT 1 FROM veilcall_caller_identities WHERE phone_number=$1 AND operator_id<>$2',[phone,operatorId]);if(assigned.rowCount)throw new BillingError('This phone number already belongs to another account. Use your own number or contact support.',409);
  const existing=(await client.query(`SELECT id,status FROM veilcall_number_requests WHERE operator_id=$1 AND phone_number=$2 AND kind='existing' ORDER BY created_at DESC LIMIT 1 FOR UPDATE`,[operatorId,phone])).rows[0];
  if(existing&&['rejected','revoked'].includes(existing.status))throw new BillingError('This number needs support review before it can be used again.',403);
  if(existing){id=existing.id;if(existing.status==='pending'){await client.query("UPDATE veilcall_number_requests SET status='approved',revision=revision+1,updated_at=now() WHERE id=$1",[id]);await client.query("INSERT INTO veilcall_number_audit(id,request_id,actor_id,action,note) VALUES($1,$2,$3,'self_service_approved','Verified-email user requested ownership verification')",[randomUUID(),id,operatorId]);}return;}
  const count=(await client.query("SELECT count(*)::int AS n FROM veilcall_number_requests WHERE operator_id=$1 AND created_at>now()-interval '24 hours'",[operatorId])).rows[0].n;if(count>=5)throw new BillingError('You have reached the daily phone setup limit. Try again tomorrow.',429);
  const profile=(await client.query('SELECT business_name AS "businessName",contact_name AS "contactName",business_country AS "businessCountry",website,purpose FROM veilcall_business_profiles WHERE operator_id=$1',[operatorId])).rows[0];
  id=randomUUID();await client.query(`INSERT INTO veilcall_number_requests(id,operator_id,kind,label,phone_number,number_country,details,business_snapshot,ownership_confirmed_at,status) VALUES($1,$2,'existing','My verified phone',$3,$4,'',$5::jsonb,now(),'approved')`,[id,operatorId,phone,normalizeCountry(phone),JSON.stringify(profile)]);
  await client.query("INSERT INTO veilcall_number_audit(id,request_id,actor_id,action,note) VALUES($1,$2,$3,'self_service_approved','Phone verification consent supplied')",[randomUUID(),id,operatorId]);
 });
 // The existing globally bounded verification admission remains authoritative.
 const request=(await listNumberRequests(operatorId)).find(row=>row.id===id);if(request?.verification)return {requestId:id,code:request.verification.code,expiresAt:request.verification.expiresAt};
 return {requestId:id,...await startNumberVerification(id,operatorId)};
}
import {parsePhoneNumberFromString} from 'libphonenumber-js';
function normalizeCountry(phone:string){return parsePhoneNumberFromString(phone)?.country??'';}
const hash=(value:string)=>createHash('sha256').update(value).digest('hex');
export async function startCreditTrial(operatorId:string,value:unknown){
 const release=await selfServiceRelease('trials'),identity=await verifiedSignupIdentity(operatorId);
 if(isApprovedOperator(operatorId))throw new BillingError('The free trial is for new customer accounts. Your owner calling access continues separately.',409);
 const input=value as Record<string,unknown>|null;if(!input||Object.keys(input).some(key=>!['offerId','accepted','immediate'].includes(key))||input.offerId!==release.id||input.accepted!==true||input.immediate!==true)throw new BillingError('Review the current policies and explicitly choose to start service now.');
 await activateEligibleAccount(operatorId);
 const callers=await listCallerIdentities(operatorId),caller=callers.find(row=>row.status==='active'&&row.source==='verified');if(!caller)throw new BillingError('Verify a phone number you control before starting the trial.',409);
 await acceptPolicies(operatorId,release.id,true);
 const account=await getBillingAccount(operatorId,'live');
 await billingTransaction(async client=>{
  const wallet=await lockBillingAccount(client,account.id);if(wallet.blocked||wallet.mode!=='live')throw new BillingError('This billing account is restricted.',403);
  await requireLaunchFeature('trials',client);
  const current=(await client.query('SELECT active_id,paused FROM veilcall_pilot_control WHERE singleton FOR SHARE')).rows[0];if(current?.paused||current?.active_id!==release.id)throw new BillingError('The offer changed. Review the new agreement.',409);
  if(!(await client.query("SELECT 1 FROM veilcall_operator_access WHERE operator_id=$1 AND status='approved' FOR SHARE",[operatorId])).rowCount)throw new BillingError('Account access is restricted.',403);
  if(!(await client.query("SELECT 1 FROM veilcall_caller_identities WHERE operator_id=$1 AND phone_number=$2 AND account_sid=$3 AND status='active' AND source='verified' FOR SHARE",[operatorId,caller.number,process.env.TWILIO_ACCOUNT_SID?.trim()])).rowCount)throw new BillingError('Verify your phone before activating credit.',409);
  await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',['veilcall:trial-grants']);
  const existing=(await client.query('SELECT 1 FROM veilcall_trial_grants WHERE account_id=$1',[account.id])).rowCount;
  if(!existing){
   if(wallet.subscriptionId||wallet.balanceMicro>0||(await client.query("SELECT 1 FROM veilcall_billing_orders WHERE account_id=$1 AND status='paid' LIMIT 1",[account.id])).rowCount)throw new BillingError('This account already has paid service. The introductory trial is for new customers.',409);
   const count=(await client.query("SELECT count(*)::int AS n FROM veilcall_trial_grants WHERE created_at>=date_trunc('day',now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC'")).rows[0].n;if(count>=dailyTrialLimit)throw new BillingError('Free trial capacity for today has been used. Try again tomorrow or choose the paid plan.',429);
   const granted=await client.query(`INSERT INTO veilcall_trial_grants(account_id,operator_id,email_hash,phone_hash) VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING RETURNING account_id`,[account.id,operatorId,hash(identity.email),hash(caller.number)]);if(!granted.rowCount)throw new BillingError('A trial has already been used with this email or phone number. Choose the paid plan to continue.',409);
  }
  await client.query(`INSERT INTO veilcall_service_start_requests(operator_id,offer_id,request_version) VALUES($1,$2,'self-service-start-v1') ON CONFLICT DO NOTHING`,[operatorId,release.id]);
 });return await trialState(operatorId);
}
