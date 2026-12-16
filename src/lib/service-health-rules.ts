import type {ServiceCheck,ServiceSnapshot} from '@/lib/service-health-types';
const stale=(value:string|null,minutes:number,now:number)=>!value||!Number.isFinite(Date.parse(value))||now-Date.parse(value)>minutes*60000;
const failed=(failure:string|null,success:string|null)=>!!failure&&(!success||Date.parse(failure)>Date.parse(success));
// Launch tasks before the Twilio hackathon submission (25 Jan 2027). Before the
// due date a task shows as pending; from the due date it needs attention.
export const launchDue={automation:'2027-01-14',smsWebhook:'2027-01-18'};
const dueStatus=(due:string,now:number)=>now>=Date.parse(`${due}T00:00:00Z`)?'warning' as const:'unknown' as const;
const automationDoc='https://github.com/VeilCode-Studio/veilcode-calling-application/blob/master/docs/automation-webhooks.md';
function automationCheck(configured:boolean,now:number):ServiceCheck{
  const title='n8n automation';
  if(configured)return {key:'automation',title,status:'ok',detail:'Call, transfer, AI summary and text events are sent to n8n.',href:automationDoc};
  return {key:'automation',title,status:dueStatus(launchDue.automation,now),due:launchDue.automation,detail:'Start the n8n Cloud trial on 12 Jan 2027, add a Webhook node (POST, path veilcall), activate the workflow, then set AUTOMATION_WEBHOOK_URL to its Production URL and AUTOMATION_WEBHOOK_SECRET in Vercel.',href:automationDoc};
}
const twilioNumbers='https://console.twilio.com/us1/develop/phone-numbers/manage/incoming';
function smsWebhookCheck(w:NonNullable<ServiceSnapshot['smsWebhook']>,now:number):ServiceCheck{
  const title='Incoming text replies',list=w.numbers.join(', ');
  if(w.state==='ok')return {key:'sms-webhook',title,status:'ok',detail:'Replies to your texts reach VeilCall Messages.',href:'/console/messages'};
  if(w.state==='elsewhere')return {key:'sms-webhook',title,status:dueStatus(launchDue.smsWebhook,now),due:launchDue.smsWebhook,detail:`Replies to ${list} go to ${w.currentHost??'no address'}, not VeilCall, so they will not appear in Messages and STOP replies will not reach your Do Not Call list. In Twilio, open the number and set "A message comes in" to ${w.expected??'your VeilCall address + /api/messages/inbound'} (HTTP POST).`,href:twilioNumbers};
  if(w.state==='missing')return {key:'sms-webhook',title,status:'warning',detail:w.numbers.length?`${list} was not found in this Twilio account. Check TWILIO_SMS_NUMBERS.`:'Texting is on but no texting number is configured. Set TWILIO_SMS_NUMBERS or TWILIO_PHONE_NUMBER.',href:twilioNumbers};
  return {key:'sms-webhook',title,status:'unknown',detail:'Twilio could not be asked where incoming texts are sent. Refresh to retry.',href:twilioNumbers};
}
export function serviceChecks(snapshot:ServiceSnapshot,thresholdCents:number,now=Date.now()):ServiceCheck[]{
  const s=snapshot;
  return [
    ...((s.incomingUnavailable??0)>0?[{key:'incoming',title:'Incoming customer routing',status:'warning' as const,detail:`${s.incomingUnavailable} enabled number(s) need a fresh provider check or an updated accepted rate. New calls are refused until the check passes.`,href:'/console/numbers/review'}]:[]),
    {key:'balance',title:'Twilio account balance',status:s.balance===null||s.currency!=='USD'?'unknown':s.balance*100<=thresholdCents?'warning':'ok',
      detail:s.balance===null?'The provider balance could not be checked. Refresh or review Twilio balance & costs.':s.currency!=='USD'?'The account currency differs from the USD alert threshold. Review the provider balance.':`$${s.balance.toFixed(2)} USD available. Your alert threshold is $${(thresholdCents/100).toFixed(2)}. An alert does not stop provider charges.`,href:'/console/costs'},
    {key:'settlements',title:'Calling credit reconciliation',status:s.settlementReview||s.staleSettlements||failed(s.settlementFailure,s.settlementCheck)?'warning':!s.settlementCheck?'unknown':stale(s.settlementCheck,20,now)?'warning':'ok',
      detail:s.settlementReview||s.staleSettlements?`${s.settlementReview} settlements need review; ${s.staleSettlements} have been pending for over 20 minutes.`:failed(s.settlementFailure,s.settlementCheck)?'The latest automatic settlement check failed. Review the scheduler.':!s.settlementCheck?'The automatic settlement worker has not reported a successful check yet.':stale(s.settlementCheck,20,now)?'No successful settlement check in the last 20 minutes. Review the scheduler.':'Automatic settlement checks are current.',href:'/console/billing'},
    {key:'reminders',title:'Callback email processing',status:s.reminderFailures||s.staleReminders||failed(s.reminderFailure,s.reminderCheck)?'warning':!s.reminderCheck?'unknown':stale(s.reminderCheck,20,now)?'warning':'ok',
      detail:s.reminderFailures||s.staleReminders?`${s.reminderFailures} failed requests in the last 24 hours; ${s.staleReminders} pending for over 15 minutes. Review delivery settings and the scheduler.`:failed(s.reminderFailure,s.reminderCheck)?'The latest reminder worker check failed.':!s.reminderCheck?'Waiting for the first successful reminder worker check.':stale(s.reminderCheck,20,now)?'No successful reminder check in the last 20 minutes.':'Reminder processing checks are current. Provider acceptance does not confirm inbox delivery.',href:'https://github.com/VeilCode-Studio/veilcode-calling-application/actions/workflows/callback-email-reminders.yml'},
    {key:'retention',title:'Expired recording cleanup',status:s.overdueDeletions||failed(s.retentionFailure,s.retentionCheck)?'warning':!s.retentionCheck?'unknown':stale(s.retentionCheck,36*60,now)?'warning':'ok',
      detail:s.overdueDeletions?`${s.overdueDeletions} provider audio deletions need attention. Expired/deleted audio remains blocked in VeilCall.`:failed(s.retentionFailure,s.retentionCheck)?'The latest recording cleanup reported a failure.':!s.retentionCheck?'Waiting for the first successful daily recording cleanup.':stale(s.retentionCheck,36*60,now)?'No successful recording cleanup in the last 36 hours.':'Daily recording cleanup is current.',href:'/console/history'},
    ...(s.smsWebhook?[smsWebhookCheck(s.smsWebhook,now)]:[]),
    ...(s.automationConfigured===undefined?[]:[automationCheck(s.automationConfigured,now)]),
    {key:'payments',title:'Payment confirmation',status:s.paymentFailures?'warning':'ok',
      detail:s.paymentFailures?`${s.paymentFailures} verified live Stripe events have not completed processing. Review webhook deliveries in Stripe; do not ask customers to pay again.`:'No tracked live payment-processing failures are outstanding.',href:'/console/billing'},
  ];
}
// Counts and provider error text never enter the signature. Rechecking the same
// incident cannot send another email just because a count changed.
export function serviceIssueSignature(checks:ServiceCheck[]) {
  return checks.filter(check=>check.status!=='ok').map(check=>`${check.key}:${check.status}`).sort().join(',');
}
