import "server-only";
import { createHmac, randomUUID } from "node:crypto";
import { premiumFeatureAccess } from "@/lib/premium-features";
import { reviewDatabase } from "@/lib/review-db";

// Signed outgoing webhooks for a workflow tool such as a self-hosted n8n, Make or
// any HTTPS endpoint. Delivery is best effort and never blocks or fails a call.
export type AutomationEvent="call.ended"|"call.transferred"|"insight.ready"|"message.received"|"message.sent";

export function automationTarget():{url:string;secret:string}|null{
  const url=process.env.AUTOMATION_WEBHOOK_URL?.trim(),secret=process.env.AUTOMATION_WEBHOOK_SECRET?.trim()??"";
  if(!url||secret.length<32)return null;
  try{
    const parsed=new URL(url);
    // Plain HTTP is accepted only for a local n8n during development.
    if(parsed.protocol!=="https:"&&!(parsed.protocol==="http:"&&["localhost","127.0.0.1"].includes(parsed.hostname)))return null;
    return {url:parsed.toString(),secret};
  }catch{return null;}
}

export function signAutomationBody(body:string,secret:string,timestamp:string):string{
  return `sha256=${createHmac("sha256",secret).update(`${timestamp}.${body}`).digest("hex")}`;
}

export async function emitAutomationEvent(event:AutomationEvent,operatorId:string,data:Record<string,unknown>):Promise<boolean>{
  const target=automationTarget();
  if(!target||!premiumFeatureAccess(operatorId))return false;
  const timestamp=String(Math.floor(Date.now()/1000));
  const body=JSON.stringify({id:randomUUID(),event,occurredAt:new Date().toISOString(),data});
  try{
    const response=await fetch(target.url,{method:"POST",cache:"no-store",redirect:"error",signal:AbortSignal.timeout(5000),
      headers:{"Content-Type":"application/json","User-Agent":"VeilCall-Webhooks/1","X-VeilCall-Event":event,"X-VeilCall-Timestamp":timestamp,
        "X-VeilCall-Signature":signAutomationBody(body,target.secret,timestamp)},body});
    return response.ok;
  }catch{
    console.error("Automation webhook delivery failed.");
    return false;
  }
}

const finalStatuses=["completed","busy","failed","no-answer","canceled"];
export async function emitCallEnded(callSid:string){
  if(!automationTarget())return;
  const result=await reviewDatabase().query<{operatorId:string;direction:string;to:string;from:string;status:string;duration:number;startedAt:Date;contactName:string|null;transferredTo:string|null}>(
    `SELECT c.operator_id AS "operatorId",c.direction,c.to_number AS "to",c.from_number AS "from",c.status,c.duration_seconds AS duration,
      c.started_at AS "startedAt",c.transferred_to AS "transferredTo",
      (SELECT p.name FROM veilcall_contacts p WHERE p.operator_id=c.operator_id
        AND p.phone_number=CASE WHEN c.direction='inbound' THEN c.from_number ELSE c.to_number END LIMIT 1) AS "contactName"
    FROM veilcall_calls c WHERE c.call_sid=$1`,[callSid]);
  const call=result.rows[0];
  if(!call||!finalStatuses.includes(call.status))return;
  const {operatorId,...rest}=call;
  await emitAutomationEvent("call.ended",operatorId,{callSid,...rest,startedAt:new Date(call.startedAt).toISOString()});
}
