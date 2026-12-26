import 'server-only';
import {createHash,randomBytes,randomUUID} from 'node:crypto';
import {reviewDatabase} from '@/lib/review-db';
import {billingTransaction} from '@/lib/customer-access';
import {agentLimits,completeConfig,publishProblem,type AgentCall,type AgentConfig,type AgentRecord,type AgentTurn,type AgentVersion,type AnswerMode,type DemoAgent} from '@/lib/agent-values';

export class AgentError extends Error {constructor(message:string,public readonly status=400){super(message);}}
const changed=()=>new AgentError('This agent was changed in another tab. Refresh to see the latest version.',409);
const missing=()=>new AgentError('Agent not found.',404);
const hash=(token:string)=>createHash('sha256').update(token).digest('hex');

const select=`SELECT a.id,a.draft,a.revision,a.published_version AS "publishedVersion",a.answer_mode AS "answerMode",a.demo,a.updated_at::text AS "updatedAt",
  COALESCE(v.config=a.draft,false) AS "publishedCurrent" FROM veilcall_ai_agents a
  LEFT JOIN veilcall_ai_agent_versions v ON v.agent_id=a.id AND v.version=a.published_version`;

export async function listAgents(operatorId:string):Promise<AgentRecord[]>{
  return (await reviewDatabase().query<AgentRecord>(`${select} WHERE a.operator_id=$1 ORDER BY a.created_at`,[operatorId])).rows.map(row=>({...row,draft:completeConfig(row.draft)}));
}
export async function getAgent(operatorId:string,id:string):Promise<AgentRecord>{
  const row=(await reviewDatabase().query<AgentRecord>(`${select} WHERE a.operator_id=$1 AND a.id=$2`,[operatorId,id])).rows[0];
  if(!row)throw missing();
  return {...row,draft:completeConfig(row.draft)};
}
export async function createAgent(operatorId:string,config:AgentConfig):Promise<AgentRecord>{
  const id=randomUUID();
  await billingTransaction(async client=>{
    await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',[`ai-agents:${operatorId}`]);
    const count=await client.query<{n:number}>('SELECT count(*)::int AS n FROM veilcall_ai_agents WHERE operator_id=$1',[operatorId]);
    if(count.rows[0].n>=agentLimits.agents)throw new AgentError(`You can have up to ${agentLimits.agents} agents. Delete one first.`,409);
    await client.query('INSERT INTO veilcall_ai_agents(id,operator_id,draft) VALUES($1,$2,$3::jsonb)',[id,operatorId,JSON.stringify(config)]);
  });
  return getAgent(operatorId,id);
}
export async function saveDraft(operatorId:string,id:string,revision:number,config:AgentConfig):Promise<AgentRecord>{
  const result=await reviewDatabase().query(`UPDATE veilcall_ai_agents SET draft=$4::jsonb,revision=revision+1,updated_at=now()
    WHERE operator_id=$1 AND id=$2 AND revision=$3`,[operatorId,id,revision,JSON.stringify(config)]);
  if(!result.rowCount){await getAgent(operatorId,id);throw changed();}
  return getAgent(operatorId,id);
}
export async function deleteAgent(operatorId:string,id:string):Promise<void>{
  const result=await reviewDatabase().query('DELETE FROM veilcall_ai_agents WHERE operator_id=$1 AND id=$2',[operatorId,id]);
  if(!result.rowCount)throw missing();
}
export async function publishAgent(operatorId:string,id:string,revision:number):Promise<AgentRecord>{
  await billingTransaction(async client=>{
    const row=(await client.query<{draft:AgentConfig;revision:number}>('SELECT draft,revision FROM veilcall_ai_agents WHERE operator_id=$1 AND id=$2 FOR UPDATE',[operatorId,id])).rows[0];
    if(!row)throw missing();
    if(row.revision!==revision)throw changed();
    const problem=publishProblem(row.draft);if(problem)throw new AgentError(problem);
    await client.query(`WITH next AS (SELECT COALESCE(max(version),0)+1 AS version FROM veilcall_ai_agent_versions WHERE agent_id=$1),
      saved AS (INSERT INTO veilcall_ai_agent_versions(agent_id,version,config) SELECT $1,version,$2::jsonb FROM next RETURNING version)
      UPDATE veilcall_ai_agents SET published_version=(SELECT version FROM saved),updated_at=now() WHERE id=$1`,[id,JSON.stringify(row.draft)]);
  });
  return getAgent(operatorId,id);
}
export async function setAnswerMode(operatorId:string,id:string,mode:AnswerMode):Promise<AgentRecord[]>{
  await billingTransaction(async client=>{
    await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',[`ai-agents:${operatorId}`]);
    const row=(await client.query<{version:number|null}>('SELECT published_version AS version FROM veilcall_ai_agents WHERE operator_id=$1 AND id=$2 FOR UPDATE',[operatorId,id])).rows[0];
    if(!row)throw missing();
    if(mode!=='off'){
      if(!row.version)throw new AgentError('Publish this agent before it answers calls.',409);
      await client.query("UPDATE veilcall_ai_agents SET answer_mode='off' WHERE operator_id=$1 AND id<>$2",[operatorId,id]);
    }
    await client.query('UPDATE veilcall_ai_agents SET answer_mode=$3 WHERE operator_id=$1 AND id=$2',[operatorId,id,mode]);
  });
  return listAgents(operatorId);
}
export async function setDemo(operatorId:string,id:string,demo:boolean):Promise<AgentRecord>{
  const current=await getAgent(operatorId,id);
  if(demo&&current.publishedVersion===null)throw new AgentError('Publish this agent before offering it as a demo.',409);
  await reviewDatabase().query('UPDATE veilcall_ai_agents SET demo=$3 WHERE operator_id=$1 AND id=$2',[operatorId,id,demo]);
  return {...current,demo};
}
// Published agents the owner lets the answering agent offer to callers.
export async function listDemos(operatorId:string,except:string|null):Promise<DemoAgent[]>{
  return (await reviewDatabase().query<DemoAgent>(`SELECT a.id,v.config FROM veilcall_ai_agents a JOIN veilcall_ai_agent_versions v ON v.agent_id=a.id AND v.version=a.published_version
    WHERE a.operator_id=$1 AND a.demo AND a.id IS DISTINCT FROM $2::uuid ORDER BY a.created_at`,[operatorId,except])).rows.map(row=>({...row,config:completeConfig(row.config)}));
}
export async function listVersions(operatorId:string,id:string):Promise<AgentVersion[]>{
  return (await reviewDatabase().query<AgentVersion>(`SELECT v.version,v.config,v.created_at::text AS "createdAt" FROM veilcall_ai_agent_versions v
    JOIN veilcall_ai_agents a ON a.id=v.agent_id WHERE a.operator_id=$1 AND a.id=$2 ORDER BY v.version DESC LIMIT 20`,[operatorId,id])).rows.map(row=>({...row,config:completeConfig(row.config)}));
}

// Creates the call row and its one-time connection token. Returns null when no
// agent is set to answer, or when an agent already took this call.
export async function reserveAgentCall(callSid:string,operatorId:string,mode:'missed'|'always'):Promise<{token:string;config:AgentConfig}|null>{
  const token=randomBytes(32).toString('base64url');
  const result=await reviewDatabase().query<{config:AgentConfig}>(`INSERT INTO veilcall_ai_calls(call_sid,operator_id,agent_id,agent_name,agent_version,config,answer_mode,token_hash)
    SELECT c.call_sid,a.operator_id,a.id,v.config->>'name',v.version,v.config,a.answer_mode,$4 FROM veilcall_ai_agents a
    JOIN veilcall_ai_agent_versions v ON v.agent_id=a.id AND v.version=a.published_version
    JOIN veilcall_calls c ON c.call_sid=$1 AND c.operator_id=a.operator_id AND c.direction='inbound'
    WHERE a.operator_id=$2 AND a.answer_mode=$3 ON CONFLICT(call_sid) DO NOTHING RETURNING config`,[callSid,operatorId,mode,hash(token)]);
  return result.rows[0]?{token,config:completeConfig(result.rows[0].config)}:null;
}
// The token works once, for its own call, within a minute of being issued.
export interface OpenedCall {config:AgentConfig;operatorId:string;agentId:string|null;callerPhone:string}
export async function openAgentCall(callSid:string,token:string):Promise<OpenedCall|null>{
  const result=await reviewDatabase().query<OpenedCall>(`UPDATE veilcall_ai_calls SET status='active'
    WHERE call_sid=$1 AND token_hash=$2 AND status='connecting' AND created_at>now()-interval '1 minute'
    RETURNING config,operator_id AS "operatorId",agent_id AS "agentId",(SELECT c.from_number FROM veilcall_calls c WHERE c.call_sid=veilcall_ai_calls.call_sid) AS "callerPhone"`,[callSid,hash(token)]);
  if(!result.rows[0])return null;
  await reviewDatabase().query("UPDATE veilcall_calls SET status='in-progress',updated_at=now() WHERE call_sid=$1 AND direction='inbound'",[callSid]);
  return {...result.rows[0],config:completeConfig(result.rows[0].config)};
}
export async function saveAgentTranscript(callSid:string,transcript:AgentTurn[]):Promise<void>{
  await reviewDatabase().query('UPDATE veilcall_ai_calls SET transcript=$2::jsonb WHERE call_sid=$1',[callSid,JSON.stringify(transcript)]);
}
export async function finishAgentCall(callSid:string,status:'completed'|'handoff'|'failed',duration:number):Promise<{operatorId:string;answerMode:'missed'|'always';first:boolean}|null>{
  const db=reviewDatabase();
  const done=await db.query<{operatorId:string;answerMode:'missed'|'always'}>(`UPDATE veilcall_ai_calls SET status=$2,duration_seconds=$3,ended_at=now()
    WHERE call_sid=$1 AND ended_at IS NULL RETURNING operator_id AS "operatorId",answer_mode AS "answerMode"`,[callSid,status,duration]);
  // A handed-off or failed call stays unanswered until a person picks up.
  await db.query("UPDATE veilcall_calls SET status=$2,duration_seconds=GREATEST(duration_seconds,$3),updated_at=now() WHERE call_sid=$1 AND direction='inbound' AND $4",
    [callSid,status==='completed'?'completed':'no-answer',duration,done.rowCount===1]);
  if(done.rows[0])return {...done.rows[0],first:true};
  const row=(await db.query<{operatorId:string;answerMode:'missed'|'always'}>('SELECT operator_id AS "operatorId",answer_mode AS "answerMode" FROM veilcall_ai_calls WHERE call_sid=$1',[callSid])).rows[0];
  return row?{...row,first:false}:null;
}
export async function agentTranscript(callSid:string):Promise<AgentTurn[]>{
  return (await reviewDatabase().query<{transcript:AgentTurn[]}>('SELECT transcript FROM veilcall_ai_calls WHERE call_sid=$1',[callSid])).rows[0]?.transcript??[];
}
export async function saveAgentSummary(callSid:string,content:{summary:string;outcome:string;actionItems:string[]}):Promise<void>{
  await reviewDatabase().query('UPDATE veilcall_ai_calls SET summary=$2,outcome=$3,action_items=$4::jsonb WHERE call_sid=$1',[callSid,content.summary,content.outcome,JSON.stringify(content.actionItems)]);
}
export async function listAgentCalls(operatorId:string):Promise<AgentCall[]>{
  return (await reviewDatabase().query<AgentCall>(`SELECT i.call_sid AS "callSid",i.agent_id AS "agentId",i.agent_name AS "agentName",i.agent_version AS "agentVersion",i.status,
    c.from_number AS "from",(SELECT p.name FROM veilcall_contacts p WHERE p.operator_id=i.operator_id AND p.phone_number=c.from_number LIMIT 1) AS "contactName",
    i.transcript,i.summary,i.outcome,i.action_items AS "actionItems",i.duration_seconds AS duration,i.created_at::text AS "createdAt"
    FROM veilcall_ai_calls i JOIN veilcall_calls c ON c.call_sid=i.call_sid WHERE i.operator_id=$1 ORDER BY i.created_at DESC LIMIT 20`,[operatorId])).rows;
}
export async function purgeAgentCalls(days:number):Promise<number>{
  await reviewDatabase().query("DELETE FROM veilcall_bookings WHERE demo AND created_at<now()-$1*interval '1 day'",[days]);
  return (await reviewDatabase().query("DELETE FROM veilcall_ai_calls WHERE created_at<now()-$1*interval '1 day'",[days])).rowCount??0;
}
