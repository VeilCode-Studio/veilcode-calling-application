import "server-only";
import { reviewDatabase } from "@/lib/review-db";
import type { CallInsight, InsightContent } from "@/lib/insight-values";

const fields=`i.recording_sid AS "recordingSid",i.status,i.transcript,i.summary,i.outcome,i.action_items AS "actionItems",
  i.callback_requested AS "callbackRequested",i.model,i.error,i.updated_at AS "updatedAt"`;
type Row=Omit<CallInsight,"updatedAt">&{updatedAt:Date};
const serialize=(row:Row):CallInsight=>({...row,updatedAt:new Date(row.updatedAt).toISOString()});

export async function getInsight(recordingSid:string,operatorId:string):Promise<CallInsight|null>{
  const result=await reviewDatabase().query<Row>(`SELECT ${fields} FROM veilcall_recording_insights i
    JOIN veilcall_recordings r ON r.recording_sid=i.recording_sid JOIN veilcall_calls c ON c.call_sid=r.call_sid
    WHERE i.recording_sid=$1 AND c.operator_id=$2 AND r.deleted_at IS NULL`,[recordingSid,operatorId]);
  return result.rows[0]?serialize(result.rows[0]):null;
}

// Claims a recording for processing. A ready insight or a live lease blocks a second run,
// so a double click or the automatic run never pays for the same audio twice.
export async function claimInsight(recordingSid:string,force=false):Promise<boolean>{
  const result=await reviewDatabase().query(`INSERT INTO veilcall_recording_insights(recording_sid,status,lease_until)
    SELECT r.recording_sid,'processing',now()+interval '3 minutes' FROM veilcall_recordings r
    WHERE r.recording_sid=$1 AND r.deleted_at IS NULL AND r.status='completed'
    ON CONFLICT(recording_sid) DO UPDATE SET status='processing',error='',lease_until=now()+interval '3 minutes',updated_at=now()
    WHERE (veilcall_recording_insights.status='failed' OR ($2 AND veilcall_recording_insights.status='ready'))
      OR (veilcall_recording_insights.status='processing' AND veilcall_recording_insights.lease_until<now())
    RETURNING recording_sid`,[recordingSid,force]);
  return result.rowCount===1;
}

export async function completeInsight(recordingSid:string,transcript:string,content:InsightContent,model:string){
  await reviewDatabase().query(`UPDATE veilcall_recording_insights SET status='ready',transcript=$2,summary=$3,outcome=$4,
    action_items=$5::jsonb,callback_requested=$6,model=$7,error='',lease_until=NULL,updated_at=now()
    WHERE recording_sid=$1 AND status='processing'
      AND EXISTS (SELECT 1 FROM veilcall_recordings r WHERE r.recording_sid=$1 AND r.deleted_at IS NULL)`,
  [recordingSid,transcript,content.summary,content.outcome,JSON.stringify(content.actionItems),content.callbackRequested,model.slice(0,120)]);
}

export async function failInsight(recordingSid:string,message:string){
  await reviewDatabase().query(`UPDATE veilcall_recording_insights SET status='failed',error=$2,lease_until=NULL,updated_at=now()
    WHERE recording_sid=$1 AND status='processing'`,[recordingSid,message.slice(0,300)]);
}

export async function recordingOwner(recordingSid:string):Promise<{operatorId:string;callSid:string;kind:'conversation'|'voicemail';duration:number}|null>{
  const result=await reviewDatabase().query<{operatorId:string;callSid:string;kind:'conversation'|'voicemail';duration:number}>(`SELECT c.operator_id AS "operatorId",c.call_sid AS "callSid",r.kind,r.duration_seconds AS duration
    FROM veilcall_recordings r JOIN veilcall_calls c ON c.call_sid=r.call_sid WHERE r.recording_sid=$1 AND r.deleted_at IS NULL`,[recordingSid]);
  return result.rows[0]??null;
}
