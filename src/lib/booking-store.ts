import 'server-only';
import {randomUUID} from 'node:crypto';
import type {PoolClient} from 'pg';
import {reviewDatabase} from '@/lib/review-db';
import {billingTransaction} from '@/lib/customer-access';
import {AgentError} from '@/lib/agent-store';
import {bookingLimits,hasRoom,type Booking,type BookingView,type BusyTime} from '@/lib/booking-values';

const fields=`id,agent_id AS "agentId",business,status,service,minutes,starts_at AS "startsAt",ends_at AS "endsAt",timezone,requested_for AS "requestedFor",
  customer_name AS "customerName",phone,details,source,demo,revision,created_at AS "createdAt"`;
type Row=Omit<Booking,'startsAt'|'endsAt'|'createdAt'>&{startsAt:Date|null;endsAt:Date|null;createdAt:Date};
const booking=(row:Row):Booking=>({...row,startsAt:row.startsAt?.toISOString()??null,endsAt:row.endsAt?.toISOString()??null,createdAt:row.createdAt.toISOString()});
export class SlotTakenError extends AgentError {constructor(){super('That time has just been taken. Choose another time.',409);}}
const changed=()=>new AgentError('This booking has changed. Refresh and try again.',409);

export async function listBookings(operatorId:string,view:BookingView):Promise<Booking[]>{
  const filter={upcoming:"status='confirmed' AND ends_at>=now()",requests:"status='requested'",past:"(status='cancelled' OR (status='confirmed' AND ends_at<now()))"}[view];
  const order=view==='upcoming'?'starts_at,id':view==='requests'?'created_at,id':'COALESCE(starts_at,updated_at) DESC,id';
  return (await reviewDatabase().query<Row>(`SELECT ${fields} FROM veilcall_bookings WHERE operator_id=$1 AND ${filter} ORDER BY ${order} LIMIT 100`,[operatorId])).rows.map(booking);
}
export async function busyTimes(agentId:string,from:Date,to:Date,except:string|null=null,client?:PoolClient):Promise<BusyTime[]>{
  return (await (client??reviewDatabase()).query<BusyTime>(`SELECT starts_at AS start,ends_at AS "end" FROM veilcall_bookings
    WHERE agent_id=$1 AND status='confirmed' AND starts_at<$3 AND ends_at>$2 AND id IS DISTINCT FROM $4::uuid`,[agentId,from,to,except])).rows;
}
// One agent's calendar changes one at a time, so two callers cannot take the last place.
async function holdCalendar(client:PoolClient,agentId:string|null):Promise<void>{
  await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',[`bookings:${agentId}`]);
}
export interface NewBooking {
  operatorId:string;agentId:string;business:string;callSid:string|null;service:string;minutes:number;timezone:string;customerName:string;phone:string;callerPhone:string;
  details:{label:string;value:string}[];source:'ai'|'manual';demo?:boolean;requestKey:string|null;
}
async function insert(client:PoolClient,input:NewBooking,time:{start:Date;end:Date;capacity:number}|null,requestedFor:string):Promise<Booking>{
  await holdCalendar(client,input.agentId);
  if(input.requestKey){
    const same=(await client.query<Row>(`SELECT ${fields} FROM veilcall_bookings WHERE operator_id=$1 AND request_key=$2 AND status<>'cancelled'`,[input.operatorId,input.requestKey])).rows[0];
    if(same)return booking(same);
  }
  if(input.callSid&&(await client.query<{n:number}>('SELECT count(*)::int AS n FROM veilcall_bookings WHERE call_sid=$1 AND agent_id=$2',[input.callSid,input.agentId])).rows[0].n>=bookingLimits.perCall)
    throw new AgentError('This call has reached its limit for new bookings.',429);
  if(time&&!hasRoom(await busyTimes(input.agentId,time.start,time.end,null,client),time.start,time.end,time.capacity))throw new SlotTakenError();
  return booking((await client.query<Row>(`INSERT INTO veilcall_bookings(id,operator_id,agent_id,business,call_sid,status,service,minutes,starts_at,ends_at,timezone,requested_for,customer_name,phone,caller_phone,details,source,request_key,demo)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16::jsonb,$17,$18,$19) RETURNING ${fields}`,
    [randomUUID(),input.operatorId,input.agentId,input.business,input.callSid,time?'confirmed':'requested',input.service,input.minutes,time?.start??null,time?.end??null,input.timezone,requestedFor,
      input.customerName,input.phone,input.callerPhone,JSON.stringify(input.details),input.source,input.requestKey,input.demo??false])).rows[0]);
}
export const addBooking=(input:NewBooking,time:{start:Date;end:Date;capacity:number})=>billingTransaction(client=>insert(client,input,time,''));
export const addRequest=(input:NewBooking,requestedFor:string)=>billingTransaction(client=>insert(client,input,null,requestedFor));

export async function getBooking(operatorId:string,id:string):Promise<Booking>{
  const row=(await reviewDatabase().query<Row>(`SELECT ${fields} FROM veilcall_bookings WHERE operator_id=$1 AND id=$2`,[operatorId,id])).rows[0];
  if(!row)throw new AgentError('Booking not found.',404);
  return booking(row);
}
// Sets the time of a booking, or confirms a request at that time.
export async function scheduleBooking(operatorId:string,id:string,revision:number,start:Date,capacity:number):Promise<Booking>{
  const current=await getBooking(operatorId,id),end=new Date(start.getTime()+current.minutes*6e4);
  return billingTransaction(async client=>{
    await holdCalendar(client,current.agentId);
    if(current.agentId&&!hasRoom(await busyTimes(current.agentId,start,end,id,client),start,end,capacity))throw new SlotTakenError();
    const row=(await client.query<Row>(`UPDATE veilcall_bookings SET status='confirmed',starts_at=$4,ends_at=$5,request_key=NULL,revision=revision+1,updated_at=now()
      WHERE operator_id=$1 AND id=$2 AND revision=$3 AND status<>'cancelled' RETURNING ${fields}`,[operatorId,id,revision,start,end])).rows[0];
    if(!row)throw changed();
    return booking(row);
  });
}
export async function cancelBooking(operatorId:string,id:string,revision:number):Promise<Booking>{
  const row=(await reviewDatabase().query<Row>(`UPDATE veilcall_bookings SET status='cancelled',revision=revision+1,updated_at=now()
    WHERE operator_id=$1 AND id=$2 AND revision=$3 AND status<>'cancelled' RETURNING ${fields}`,[operatorId,id,revision])).rows[0];
  if(!row){await getBooking(operatorId,id);throw changed();}
  return booking(row);
}
// Only bookings made from the number that is calling now.
export async function callerBookings(operatorId:string,agentId:string,callerPhone:string):Promise<Booking[]>{
  if(!/^\+[1-9]\d{6,14}$/.test(callerPhone))return [];
  return (await reviewDatabase().query<Row>(`SELECT ${fields} FROM veilcall_bookings WHERE operator_id=$1 AND agent_id=$2 AND caller_phone=$3
    AND (status='requested' OR (status='confirmed' AND starts_at>now())) ORDER BY starts_at NULLS LAST,created_at LIMIT 10`,[operatorId,agentId,callerPhone])).rows.map(booking);
}
