import 'server-only';
import {reviewDatabase} from '@/lib/review-db';
import {inboundRoutes} from '@/lib/inbound-config';
import {retentionDays} from '@/lib/review-validation';
import type {RecordingInstance} from 'twilio/lib/rest/api/v2010/account/recording';

export const voicemailSeconds=60;
export function voicemailAvailable(operatorId:string) {
  return process.env.VOICE_RECORDING_ENABLED==='true'&&inboundRoutes().some(route=>route.operatorId===operatorId);
}
export async function voicemailPreference(operatorId:string) {
  const result=await reviewDatabase().query('SELECT voicemail_enabled AS enabled FROM veilcall_inbound_preferences WHERE operator_id=$1',[operatorId]);
  return {available:voicemailAvailable(operatorId),enabled:result.rows[0]?.enabled===true,retentionDays:retentionDays(),maxSeconds:voicemailSeconds};
}
export async function saveVoicemailPreference(operatorId:string,enabled:boolean) {
  if(enabled&&!voicemailAvailable(operatorId))throw new Error('Voicemail is unavailable.');
  await reviewDatabase().query(`INSERT INTO veilcall_inbound_preferences(operator_id,voicemail_enabled) VALUES($1,$2)
    ON CONFLICT(operator_id) DO UPDATE SET voicemail_enabled=$2,updated_at=now()`,[operatorId,enabled]);
}
export async function offerVoicemail(callSid:string):Promise<boolean> {
  if(process.env.VOICE_RECORDING_ENABLED!=='true')return false;
  const routes=inboundRoutes();if(!routes.length)return false;
  const offered=await reviewDatabase().query(`INSERT INTO veilcall_voicemail_sessions(call_sid,retention_days)
    SELECT c.call_sid,$3 FROM veilcall_calls c JOIN veilcall_inbound_preferences p ON p.operator_id=c.operator_id
    WHERE c.call_sid=$1 AND c.direction='inbound' AND c.status IN ('busy','no-answer','failed','canceled') AND p.voicemail_enabled
      AND EXISTS(SELECT 1 FROM jsonb_to_recordset($2::jsonb) AS r(number text,"operatorId" text)
        WHERE r.number=c.to_number AND r."operatorId"=c.operator_id)
    ON CONFLICT(call_sid) DO UPDATE SET retention_days=EXCLUDED.retention_days
      WHERE veilcall_voicemail_sessions.consented_at IS NULL AND veilcall_voicemail_sessions.expires_at>now()
    RETURNING call_sid`,[callSid,JSON.stringify(routes),retentionDays()]);
  return offered.rowCount===1;
}
export async function acceptVoicemail(callSid:string):Promise<boolean> {
  if(process.env.VOICE_RECORDING_ENABLED!=='true')return false;
  const result=await reviewDatabase().query(`UPDATE veilcall_voicemail_sessions s
    SET consented_at=COALESCE(s.consented_at,now()),consent_version='voicemail-press-1-v1'
    FROM veilcall_calls c JOIN veilcall_inbound_preferences p ON p.operator_id=c.operator_id
    WHERE s.call_sid=$1 AND c.call_sid=s.call_sid AND c.direction='inbound' AND p.voicemail_enabled
      AND c.status IN ('busy','no-answer','failed','canceled') AND s.expires_at>now() AND s.recording_sid IS NULL AND s.consented_at IS NULL
    RETURNING s.call_sid`,[callSid]);
  return result.rowCount===1;
}
export async function saveVoicemailRecording(record:RecordingInstance):Promise<boolean> {
  if(record.accountSid!==process.env.TWILIO_ACCOUNT_SID||record.source!=='RecordVerb'||!['completed','absent'].includes(record.status))return false;
  const duration=Number(record.duration??0);
  if(!Number.isInteger(duration)||duration<0||duration>voicemailSeconds+5)return false;
  // One statement locks/binds the session and inserts private media metadata.
  // Late callbacks may finish a consented session, but never extend audio expiry
  // or resurrect a deleted recording. Existing live-call consent is untouched.
  const result=await reviewDatabase().query(`WITH bound AS (
    UPDATE veilcall_voicemail_sessions s SET recording_sid=COALESCE(s.recording_sid,$1)
    FROM veilcall_calls c WHERE s.call_sid=$2 AND c.call_sid=s.call_sid AND c.direction='inbound'
      AND s.consented_at IS NOT NULL AND s.consent_version='voicemail-press-1-v1'
      AND $4::timestamptz>=s.consented_at-interval '5 seconds' AND $4::timestamptz<=s.expires_at
      AND (s.recording_sid IS NULL OR s.recording_sid=$1)
    RETURNING s.call_sid,s.consented_at,s.retention_days
  ) INSERT INTO veilcall_recordings(recording_sid,call_sid,status,duration_seconds,channels,created_at,expires_at,consent_confirmed_at,kind)
    SELECT $1,b.call_sid,$3,$5,1,$4,$4::timestamptz+(b.retention_days*interval '1 day'),b.consented_at,'voicemail' FROM bound b
    ON CONFLICT(recording_sid) DO UPDATE SET status=EXCLUDED.status,duration_seconds=GREATEST(veilcall_recordings.duration_seconds,EXCLUDED.duration_seconds),updated_at=now()
      WHERE veilcall_recordings.call_sid=EXCLUDED.call_sid AND veilcall_recordings.kind='voicemail' AND veilcall_recordings.deleted_at IS NULL
    RETURNING recording_sid`,[record.sid,record.callSid,record.status,record.dateCreated,duration]);
  return result.rowCount===1;
}
