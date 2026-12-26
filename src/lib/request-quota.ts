import 'server-only';
import {reviewDatabase} from '@/lib/review-db';
import {voiceJson} from '@/lib/voice-responses';
export const requestLimits={
  'trial-start':{limit:10,seconds:3600},
  'incoming-admin':{limit:30,seconds:600},
  'incoming-settings':{limit:20,seconds:600},
  'data-request':{limit:10,seconds:3600},
  'data-review':{limit:60,seconds:3600},
  'voice-token':{limit:60,seconds:300},
  'incoming-token':{limit:60,seconds:300},
  'call-quote':{limit:30,seconds:60},
  'call-authorize':{limit:20,seconds:60},
  'number-verification':{limit:3,seconds:3600},
  'number-request':{limit:10,seconds:3600},
  'business-profile':{limit:30,seconds:3600},
  'checkout':{limit:10,seconds:600},
  'billing-portal':{limit:10,seconds:600},
  'contact-import':{limit:20,seconds:600},
  'do-not-call-change':{limit:60,seconds:600},
  'ai-insight':{limit:20,seconds:3600},
  'agent-practice':{limit:60,seconds:600},
  'agent-website':{limit:20,seconds:3600},
  'call-transfer':{limit:10,seconds:600},
  'sms-send':{limit:30,seconds:600},
} as const;
export type RequestAction=keyof typeof requestLimits;
export async function consumeRequestQuota(operatorId:string,action:RequestAction):Promise<{allowed:boolean;retryAfter:number}>{
  const rule=requestLimits[action];
  if(!rule||!operatorId||operatorId.length>256)throw new Error('Invalid quota identity.');
  // A single atomic upsert serializes requests across processes and serverless
  // instances. The database clock defines the fixed window, never the client.
  const result=await reviewDatabase().query<{allowed:boolean;retryAfter:number}>(`WITH clock AS (
    SELECT date_bin(make_interval(secs=>$4),now(),timestamptz '2000-01-01') AS start
  ), claimed AS (
    INSERT INTO veilcall_request_limits AS q(operator_id,action,window_start,attempts)
    SELECT $1,$2,start,1 FROM clock
    ON CONFLICT(operator_id,action) DO UPDATE SET
      window_start=EXCLUDED.window_start,
      attempts=CASE WHEN q.window_start<EXCLUDED.window_start THEN 1 ELSE q.attempts+1 END
    WHERE q.window_start<EXCLUDED.window_start OR (q.window_start=EXCLUDED.window_start AND q.attempts<$3)
    RETURNING 1
  ) SELECT EXISTS(SELECT 1 FROM claimed) AS allowed,
    GREATEST(1,ceil(extract(epoch FROM ((SELECT start FROM clock)+make_interval(secs=>$4)-now()))))::integer AS "retryAfter"`,[operatorId,action,rule.limit,rule.seconds]);
  if(!result.rows[0])throw new Error('Quota storage unavailable.');
  return result.rows[0];
}
export async function requestQuota(operatorId:string,action:RequestAction):Promise<Response|null>{
  try{
    const result=await consumeRequestQuota(operatorId,action);if(result.allowed)return null;
    const response=voiceJson({error:`Too many requests. Wait ${result.retryAfter} seconds, then try again.`,retryAfter:result.retryAfter},429);
    response.headers.set('Retry-After',String(result.retryAfter));return response;
  }catch{return voiceJson({error:'This action is temporarily unavailable. Please try again shortly.'},503);}
}
export async function cleanupRequestQuotas():Promise<number>{
  const result=await reviewDatabase().query(`DELETE FROM veilcall_request_limits WHERE (operator_id,action) IN
    (SELECT operator_id,action FROM veilcall_request_limits WHERE window_start<now()-interval '2 days' ORDER BY window_start LIMIT 1000)`);
  return result.rowCount??0;
}
