import 'server-only';
import {voiceService} from '@/lib/voice-service';
import {isNumberAdmin} from '@/lib/number-access';
import {verifiedOperatorEmail} from '@/lib/email-recipient';
import {smsWebhookStatus} from '@/lib/sms-webhook-check';
import {automationTarget} from '@/lib/automation-webhooks';
import {sendReminderEmail,MailError} from '@/lib/resend-mail';
import {serviceChecks,serviceIssueSignature} from '@/lib/service-health-rules';
import {serviceSnapshot,ownerAlertPreference,claimOwnerAlert,freezeOwnerAlert,finishOwnerAlert} from '@/lib/service-health-store';
import type {ServiceHealthReport,ServiceSnapshot,ServiceCheck} from '@/lib/service-health-types';
import type {EmailPayload} from '@/lib/email-reminder-types';

export function serviceAlertMailConfig(){
  if(process.env.VERCEL_ENV!=='production')return null;
  const apiKey=process.env.RESEND_API_KEY,from=process.env.RESEND_FROM_EMAIL;
  try{
    const origin=new URL(process.env.NEXT_PUBLIC_SITE_URL??'');
    if(!apiKey||!from||/[\r\n]/.test(from)||!/^[^<>\s]+@[^<>\s]+\.[^<>\s]+$/.test(from.match(/<([^<>]+)>$/)?.[1]??from)||origin.protocol!=='https:'||origin.username||origin.password)return null;
    return {apiKey,from,origin:origin.origin};
  }catch{return null;}
}
export async function operationalSnapshot():Promise<ServiceSnapshot>{
  const [snapshot,balance,smsWebhook]=await Promise.all([serviceSnapshot(),Promise.resolve().then(()=>voiceService().balance.fetch()).catch(()=>null),smsWebhookStatus().catch(()=>null)]);
  const valid=balance?.accountSid===process.env.TWILIO_ACCOUNT_SID&&typeof balance?.balance==='string'&&/^-?\d+(\.\d+)?$/.test(balance.balance)&&Number.isFinite(Number(balance.balance))&&typeof balance.currency==='string'&&/^[a-z]{3}$/i.test(balance.currency);
  return {...snapshot,smsWebhook,automationConfigured:!!automationTarget(),balance:valid?Number(balance!.balance):null,currency:valid?balance!.currency.toUpperCase():null};
}
export async function ownerHealthReport(operatorId:string):Promise<ServiceHealthReport>{
  const [snapshot,preference,recipient]=await Promise.all([operationalSnapshot(),ownerAlertPreference(operatorId),verifiedOperatorEmail(operatorId).catch(()=>null)]);
  return {checkedAt:new Date().toISOString(),checks:serviceChecks(snapshot,preference.thresholdCents),preference,
    balance:snapshot.balance!==null&&snapshot.currency?{amount:snapshot.balance,currency:snapshot.currency}:null,
    emailConfigured:!!serviceAlertMailConfig(),recipient,deliveryStatus:preference.deliveryStatus};
}
const escape=(value:string)=>value.replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]!));
export function serviceAlertPayload(checks:ServiceCheck[],to:string,from:string,origin:string):EmailPayload{
  const active=checks.filter(check=>check.status!=='ok'),lines=active.map(check=>`${check.title}: ${check.detail}`),link=origin+'/console/dashboard';
  return {from,to:[to],subject:`VeilCall needs attention: ${active.length} service check${active.length===1?'':'s'}`,
    text:`VeilCall service check\n\n${lines.join('\n\n')}\n\nReview: ${link}\nManage service alert preferences on the workspace overview.`,
    html:`<h1>VeilCall needs attention</h1><p>Review these service checks before relying on the affected workflow.</p><ul>${lines.map(line=>`<li>${escape(line)}</li>`).join('')}</ul><p><a href="${escape(link)}">Open workspace overview</a></p><p>Manage service alert preferences on the workspace overview.</p>`};
}
export async function runServiceHealthWorker(budgetMs=35000){
  // A development/preview invocation can never send operational email.
  if(process.env.VERCEL_ENV!=='production')return {disabled:true,accepted:0,retry:0,failed:0,warnings:0};
  const owners=[...new Set((process.env.VEILCALL_ADMIN_USER_IDS??'').split(',').map(id=>id.trim()).filter(isNumberAdmin))];
  if(owners.length>20)throw new Error('Too many configured service-alert owners.');
  const snapshot=await operationalSnapshot(),config=serviceAlertMailConfig(),start=Date.now();
  const result={accepted:0,retry:0,failed:0,warnings:0,remaining:0};
  for(let index=0;index<owners.length;index++){
    if(Date.now()-start>Math.min(35000,Math.max(1000,budgetMs))){result.remaining=owners.length-index;break;}
    const owner=owners[index],preference=await ownerAlertPreference(owner),checks=serviceChecks(snapshot,preference.thresholdCents);
    result.warnings=Math.max(result.warnings,checks.filter(check=>check.status!=='ok').length);
    const job=await claimOwnerAlert(owner,serviceIssueSignature(checks));if(!job)continue;
    try{
      if(!config)throw new MailError('mail_not_configured',false);
      const recipient=await verifiedOperatorEmail(owner);
      if(!recipient||(job.payload&&job.payload.to[0]!==recipient))throw new MailError('recipient_unavailable',false);
      const payload=job.payload??serviceAlertPayload(checks,recipient,config.from,config.origin);
      if(!await freezeOwnerAlert(job,payload))continue;
      const providerId=await sendReminderEmail(config.apiKey,payload,`veilcall-service/${owner}/${job.revision}`);
      await finishOwnerAlert(job,{providerId});result.accepted++;
    }catch(issue){
      const error=issue instanceof MailError?issue:new MailError('delivery_unconfirmed',true);
      await finishOwnerAlert(job,{errorCode:error.code,retryable:error.retryable});
      if(error.retryable)result.retry++;else result.failed++;
    }
  }
  return result;
}
