type Tone='success'|'info'|'pending'|'warning'|'destructive'|'neutral';
const tones:Record<string,Tone>={
 active:'success',approved:'success',verified:'success',fulfilled:'success',complete:'success',completed:'success',settled:'success',paid:'success',ready:'success',
 untracked:'info',processing:'info',verifying:'info',ringing:'info','in-progress':'info',initiated:'info',connecting:'info',
 pending:'pending',requested:'pending',queued:'pending',reserved:'pending',creating:'pending',incomplete:'pending',unknown:'pending',
 stale:'warning',past_due:'warning',unpaid:'warning',busy:'warning','no-answer':'warning',
 declined:'destructive',failed:'destructive',error:'destructive',blocked:'destructive',rejected:'destructive',revoked:'destructive',suspended:'destructive',
};
export function statusPillVariant(status:string|undefined):Tone{return status?tones[status]??'neutral':'neutral';}
