import 'server-only';
import {randomUUID} from 'node:crypto';
import {reviewDatabase} from '@/lib/review-db';
import type {OwnerAlertPreference,ServiceSnapshot} from '@/lib/service-health-types';
import type {EmailPayload} from '@/lib/email-reminder-types';

export async function recordServiceHealth(name:'reminders'|'retention',success:boolean) {
  await reviewDatabase().query(`INSERT INTO veilcall_service_health(name,last_success_at,last_failure_at)
    VALUES($1,CASE WHEN $2 THEN now() END,CASE WHEN NOT $2 THEN now() END)
    ON CONFLICT(name) DO UPDATE SET last_success_at=CASE WHEN $2 THEN now() ELSE veilcall_service_health.last_success_at END,
      last_failure_at=CASE WHEN NOT $2 THEN now() ELSE veilcall_service_health.last_failure_at END`,[name,success]);
}
export async function recordWebhookFailure(mode:'test'|'live',eventId:string,eventType:string) {
  await reviewDatabase().query(`INSERT INTO veilcall_webhook_failures(mode,event_id,event_type) VALUES($1,$2,$3)
    ON CONFLICT(mode,event_id) DO UPDATE SET last_failure_at=now(),attempts=veilcall_webhook_failures.attempts+1`,[mode,eventId,eventType]);
}
export async function serviceSnapshot():Promise<Omit<ServiceSnapshot,'balance'|'currency'>> {
  return (await reviewDatabase().query(`SELECT
    (SELECT count(*)::int FROM veilcall_inbound_controls c JOIN veilcall_inbound_rates r ON r.id=c.active_rate_id
      JOIN veilcall_customer_inbound a ON a.phone_number=c.phone_number AND a.rate_id=r.id AND a.enabled
      JOIN veilcall_caller_identities i ON i.phone_number=c.phone_number AND i.status='active'
      LEFT JOIN veilcall_inbound_costs f ON f.phone_number=c.phone_number
      WHERE NOT c.paused AND (r.offer_id IS DISTINCT FROM (SELECT active_id FROM veilcall_pilot_control WHERE singleton AND NOT paused) OR f.valid IS DISTINCT FROM true OR f.checked_at<=now()-interval '1 hour' OR r.rate_micro<f.floor_micro OR f.account_sid<>i.account_sid OR f.provider_sid<>i.provider_sid)) AS "incomingUnavailable",
    (SELECT count(*)::int FROM veilcall_twilio_settlements WHERE state='review') AS "settlementReview",
    (SELECT count(*)::int FROM veilcall_twilio_settlements WHERE state='pending' AND created_at<now()-interval '20 minutes') AS "staleSettlements",
    (SELECT last_success_at::text FROM veilcall_settlement_worker WHERE name='twilio') AS "settlementCheck",
    (SELECT last_failure_at::text FROM veilcall_settlement_worker WHERE name='twilio') AS "settlementFailure",
    (SELECT last_success_at::text FROM veilcall_service_health WHERE name='reminders') AS "reminderCheck",
    (SELECT last_failure_at::text FROM veilcall_service_health WHERE name='reminders') AS "reminderFailure",
    (SELECT count(*)::int FROM veilcall_callback_emails WHERE status='failed' AND created_at>now()-interval '24 hours') AS "reminderFailures",
    (SELECT count(*)::int FROM veilcall_callback_emails WHERE status='pending' AND callback_at<now()-interval '15 minutes') AS "staleReminders",
    (SELECT last_success_at::text FROM veilcall_service_health WHERE name='retention') AS "retentionCheck",
    (SELECT last_failure_at::text FROM veilcall_service_health WHERE name='retention') AS "retentionFailure",
    (SELECT count(*)::int FROM veilcall_recordings WHERE (deletion_pending AND updated_at<now()-interval '15 minutes') OR (deleted_at IS NULL AND expires_at<now()-interval '36 hours')) AS "overdueDeletions",
    (SELECT count(*)::int FROM veilcall_webhook_failures f WHERE f.mode='live' AND NOT EXISTS(
      SELECT 1 FROM veilcall_billing_events e WHERE e.mode=f.mode AND e.event_id=f.event_id)) AS "paymentFailures"`)).rows[0];
}
export async function ownerAlertPreference(operatorId:string):Promise<OwnerAlertPreference&{deliveryStatus:string|null}> {
  const row=(await reviewDatabase().query(`SELECT p.email_enabled AS "emailEnabled",p.balance_threshold_cents AS "thresholdCents",
    (SELECT status FROM veilcall_owner_alert_delivery WHERE operator_id=$1) AS "deliveryStatus"
    FROM veilcall_owner_alert_preferences p WHERE p.operator_id=$1`,[operatorId])).rows[0];
  return row??{emailEnabled:false,thresholdCents:500,deliveryStatus:null};
}
export async function saveOwnerAlertPreference(operatorId:string,input:OwnerAlertPreference) {
  await reviewDatabase().query(`WITH saved AS (
    INSERT INTO veilcall_owner_alert_preferences(operator_id,email_enabled,balance_threshold_cents) VALUES($1,$2,$3)
    ON CONFLICT(operator_id) DO UPDATE SET email_enabled=$2,balance_threshold_cents=$3,updated_at=now() RETURNING email_enabled
  ) UPDATE veilcall_owner_alert_delivery SET signature='',status='quiet',revision=revision+1,payload=NULL,
      first_attempt_at=NULL,attempts=0,error_code=NULL,lease_token=NULL,lease_until=NULL,updated_at=now()
    WHERE operator_id=$1 AND status='failed' AND (lease_until IS NULL OR lease_until<now()) AND EXISTS(SELECT 1 FROM saved WHERE email_enabled)`,[operatorId,input.emailEnabled,input.thresholdCents]);
}
export interface OwnerAlertJob {operatorId:string;revision:number;leaseToken:string;payload:EmailPayload|null}
export async function claimOwnerAlert(operatorId:string,signature:string):Promise<OwnerAlertJob|null> {
  // Changed incidents get a new revision; unchanged failures retain their frozen
  // payload and idempotency key. A one-hour cooldown also bounds changed alerts.
  await reviewDatabase().query(`INSERT INTO veilcall_owner_alert_delivery(operator_id,signature,status) VALUES($1,$2,CASE WHEN $2='' THEN 'quiet' ELSE 'pending' END)
    ON CONFLICT(operator_id) DO UPDATE SET signature=$2,revision=veilcall_owner_alert_delivery.revision+1,
      status=CASE WHEN $2='' THEN 'quiet' ELSE 'pending' END,payload=NULL,attempts=0,first_attempt_at=NULL,next_attempt_at=now(),
      lease_token=NULL,lease_until=NULL,error_code=NULL,updated_at=now()
    WHERE veilcall_owner_alert_delivery.signature<>$2 AND (veilcall_owner_alert_delivery.lease_until IS NULL OR veilcall_owner_alert_delivery.lease_until<now())`,[operatorId,signature]);
  await reviewDatabase().query(`UPDATE veilcall_owner_alert_delivery SET status='failed',error_code='retry_window_expired',lease_token=NULL,lease_until=NULL
    WHERE operator_id=$1 AND status='pending' AND (first_attempt_at<now()-interval '23 hours' OR attempts>=8) AND (lease_until IS NULL OR lease_until<now())`,[operatorId]);
  return (await reviewDatabase().query<OwnerAlertJob>(`UPDATE veilcall_owner_alert_delivery d SET lease_token=$3,lease_until=now()+interval '90 seconds',attempts=attempts+1
    WHERE d.operator_id=$1 AND d.signature=$2 AND d.status='pending' AND d.attempts<8 AND d.next_attempt_at<=now()
      AND (d.lease_until IS NULL OR d.lease_until<now()) AND (d.last_sent_at IS NULL OR d.last_sent_at<now()-interval '1 hour')
      AND EXISTS(SELECT 1 FROM veilcall_owner_alert_preferences p WHERE p.operator_id=d.operator_id AND p.email_enabled)
    RETURNING d.operator_id AS "operatorId",d.revision,d.lease_token AS "leaseToken",d.payload`,[operatorId,signature,randomUUID()])).rows[0]??null;
}
export async function freezeOwnerAlert(job:OwnerAlertJob,payload:EmailPayload):Promise<boolean> {
  return (await reviewDatabase().query(`UPDATE veilcall_owner_alert_delivery d SET payload=COALESCE(payload,$4::jsonb),first_attempt_at=COALESCE(first_attempt_at,now())
    WHERE operator_id=$1 AND revision=$2 AND lease_token=$3 AND lease_until>now() AND status='pending'
      AND EXISTS(SELECT 1 FROM veilcall_owner_alert_preferences p WHERE p.operator_id=d.operator_id AND p.email_enabled)
    RETURNING operator_id`,[job.operatorId,job.revision,job.leaseToken,JSON.stringify(payload)])).rowCount===1;
}
export async function finishOwnerAlert(job:OwnerAlertJob,result:{providerId:string}|{errorCode:string;retryable:boolean}) {
  const sent='providerId' in result;
  await reviewDatabase().query(`UPDATE veilcall_owner_alert_delivery SET status=CASE WHEN $4 THEN 'sent' WHEN $6 AND attempts<8 THEN 'pending' ELSE 'failed' END,
    last_sent_at=CASE WHEN $4 THEN now() ELSE last_sent_at END,provider_id=$5,error_code=$7,lease_token=NULL,lease_until=NULL,next_attempt_at=now()+interval '15 minutes',updated_at=now()
    WHERE operator_id=$1 AND revision=$2 AND lease_token=$3`,[job.operatorId,job.revision,job.leaseToken,sent,sent?result.providerId:null,!sent&&result.retryable,sent?null:result.errorCode]);
}
